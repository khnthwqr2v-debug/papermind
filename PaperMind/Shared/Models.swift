import Foundation
import Combine
#if canImport(WidgetKit)
import WidgetKit
#endif

// MARK: - App Group Configuration

public enum AppGroupConfig {
    public static let suiteName = "group.com.papermind.shared"
    public static let widgetKind = "PaperMindWidget"
}

// MARK: - '~하기' 할 일 자동 감지 엔진

public enum TodoDetector {
    private static let explicitPrefixes = ["todo:", "할일:", "할 일:", "- [ ]", "[]", "☐"]
    private static let actionSuffixes = ["하기", "해두기", "챙기기", "보내기", "살피기", "읽기", "쓰기", "정리하기"]

    /// 입력된 메모 문장에서 '~하기' 형태의 할 일 여부를 자동으로 판별합니다.
    public static func isTodoText(_ text: String) -> Bool {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return false }

        let lower = trimmed.lowercased()
        if explicitPrefixes.contains(where: { lower.hasPrefix($0) }) {
            return true
        }

        // 줄바꿈이나 마침표/느낌표 등으로 끝나는 각 구절을 검사
        let lines = trimmed
            .components(separatedBy: .newlines)
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty }

        for line in lines {
            let cleaned = line.trimmingCharacters(in: CharacterSet(charactersIn: ".!?~… "))
            if cleaned.hasSuffix("하기") || actionSuffixes.contains(where: { cleaned.hasSuffix($0) }) {
                return true
            }
            // 문장 내부에 ' ~하기' 패턴이 포함된 경우
            let tokens = cleaned.components(separatedBy: .whitespaces)
            if tokens.contains(where: { $0.hasSuffix("하기") && $0.count >= 2 }) {
                return true
            }
        }

        return false
    }
}

// MARK: - 데이터 모델

public struct MemoItem: Identifiable, Codable, Hashable {
    public let id: UUID
    public var content: String
    public var createdAt: Date
    public var updatedAt: Date
    public var isTodo: Bool
    public var isCompleted: Bool
    public var completedAt: Date?
    public var clusterTopic: String?
    public var lastRemindedAt: Date?

    public init(
        id: UUID = UUID(),
        content: String,
        createdAt: Date = Date(),
        updatedAt: Date = Date(),
        isTodo: Bool? = nil,
        isCompleted: Bool = false,
        completedAt: Date? = nil,
        clusterTopic: String? = nil,
        lastRemindedAt: Date? = nil
    ) {
        self.id = id
        self.content = content
        self.createdAt = createdAt
        self.updatedAt = updatedAt
        self.isTodo = isTodo ?? TodoDetector.isTodoText(content)
        self.isCompleted = isCompleted
        self.completedAt = completedAt
        self.clusterTopic = clusterTopic
        self.lastRemindedAt = lastRemindedAt
    }
}

public struct MemoCluster: Identifiable, Codable, Hashable {
    public let id: UUID
    public var topic: String
    public var summary: String
    public var memoIDs: [UUID]
    public var createdAt: Date

    public init(
        id: UUID = UUID(),
        topic: String,
        summary: String,
        memoIDs: [UUID],
        createdAt: Date = Date()
    ) {
        self.id = id
        self.topic = topic
        self.summary = summary
        self.memoIDs = memoIDs
        self.createdAt = createdAt
    }
}

// MARK: - App Group 공유 저장소

public final class PaperMindStore: ObservableObject {
    public static let shared = PaperMindStore()

    @Published public var memos: [MemoItem] = []
    @Published public var clusters: [MemoCluster] = []
    @Published public var reminderHour: Int {
        didSet { saveSettings() }
    }
    @Published public var reminderMinute: Int {
        didSet { saveSettings() }
    }
    @Published public var geminiAPIKey: String {
        didSet { saveSettings() }
    }

    private let userDefaults: UserDefaults
    private let memosKey = "papermind.memos.v1"
    private let clustersKey = "papermind.clusters.v1"
    private let reminderHourKey = "papermind.reminder.hour"
    private let reminderMinuteKey = "papermind.reminder.minute"
    private let apiKeyStorageKey = "papermind.gemini.apikey"

    private let encoder: JSONEncoder = {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        return encoder
    }()

    private let decoder: JSONDecoder = {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        return decoder
    }()

    public init(userDefaults: UserDefaults? = nil) {
        let resolvedDefaults = userDefaults ?? UserDefaults(suiteName: AppGroupConfig.suiteName) ?? .standard
        self.userDefaults = resolvedDefaults
        self.reminderHour = resolvedDefaults.object(forKey: reminderHourKey) as? Int ?? 20
        self.reminderMinute = resolvedDefaults.object(forKey: reminderMinuteKey) as? Int ?? 0
        self.geminiAPIKey = resolvedDefaults.string(forKey: apiKeyStorageKey) ?? ""

        load()
        seedSampleDataIfNeeded()
    }

    // MARK: - Computed Filters

    public var todayMemos: [MemoItem] {
        let calendar = Calendar.current
        return memos
            .filter { calendar.isDateInToday($0.createdAt) }
            .sorted { $0.createdAt > $1.createdAt }
    }

    public var pendingTodos: [MemoItem] {
        memos
            .filter { $0.isTodo && !$0.isCompleted }
            .sorted { $0.createdAt > $1.createdAt }
    }

    public var todayTodos: [MemoItem] {
        let calendar = Calendar.current
        return memos
            .filter { $0.isTodo && (calendar.isDateInToday($0.createdAt) || !$0.isCompleted) }
            .sorted {
                if $0.isCompleted != $1.isCompleted {
                    return !$0.isCompleted
                }
                return $0.createdAt > $1.createdAt
            }
    }

    /// 작성 후 3일 이상 지난 메모 중 아직 완료되지 않았거나 다시 꺼내볼 가치가 있는 메모
    public var forgottenMemos: [MemoItem] {
        let threshold = Calendar.current.date(byAdding: .day, value: -3, to: Date()) ?? Date()
        return memos
            .filter { $0.createdAt <= threshold && !$0.isCompleted }
            .sorted { $0.createdAt < $1.createdAt }
    }

    // MARK: - CRUD Actions

    public func reload() {
        load()
    }

    @discardableResult
    public func addMemo(_ content: String, forceTodo: Bool? = nil) -> MemoItem? {
        let trimmed = content.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return nil }

        let item = MemoItem(
            content: trimmed,
            isTodo: forceTodo ?? TodoDetector.isTodoText(trimmed)
        )
        memos.insert(item, at: 0)
        persistMemos()
        return item
    }

    public func toggleTodo(_ id: UUID) {
        guard let index = memos.firstIndex(where: { $0.id == id }) else { return }
        memos[index].isCompleted.toggle()
        memos[index].completedAt = memos[index].isCompleted ? Date() : nil
        memos[index].updatedAt = Date()
        persistMemos()
    }

    public func convertToTodo(_ id: UUID, isTodo: Bool) {
        guard let index = memos.firstIndex(where: { $0.id == id }) else { return }
        memos[index].isTodo = isTodo
        memos[index].updatedAt = Date()
        persistMemos()
    }

    public func bringMemoToToday(_ id: UUID) {
        guard let index = memos.firstIndex(where: { $0.id == id }) else { return }
        memos[index].createdAt = Date()
        memos[index].updatedAt = Date()
        persistMemos()
    }

    public func deleteMemo(_ id: UUID) {
        memos.removeAll { $0.id == id }
        clusters = clusters.map { cluster in
            var updated = cluster
            updated.memoIDs.removeAll { $0 == id }
            return updated
        }.filter { !$0.memoIDs.isEmpty }
        persistMemos()
        persistClusters()
    }

    public func saveClusters(_ newClusters: [MemoCluster]) {
        self.clusters = newClusters
        // 각 메모에도 대표 주제 태그를 동기화
        for index in memos.indices {
            let memoID = memos[index].id
            memos[index].clusterTopic = newClusters.first(where: { $0.memoIDs.contains(memoID) })?.topic
        }
        persistMemos()
        persistClusters()
    }

    public func resetWithSampleData() {
        memos.removeAll()
        clusters.removeAll()
        insertSampleMemos()
        persistMemos()
        persistClusters()
    }

    // MARK: - Persistence

    private func load() {
        if let data = userDefaults.data(forKey: memosKey),
           let decoded = try? decoder.decode([MemoItem].self, from: data) {
            self.memos = decoded
        }
        if let data = userDefaults.data(forKey: clustersKey),
           let decoded = try? decoder.decode([MemoCluster].self, from: data) {
            self.clusters = decoded
        }
    }

    private func persistMemos() {
        if let encoded = try? encoder.encode(memos) {
            userDefaults.set(encoded, forKey: memosKey)
        }
        reloadWidgetTimelines()
    }

    private func persistClusters() {
        if let encoded = try? encoder.encode(clusters) {
            userDefaults.set(encoded, forKey: clustersKey)
        }
    }

    private func saveSettings() {
        userDefaults.set(reminderHour, forKey: reminderHourKey)
        userDefaults.set(reminderMinute, forKey: reminderMinuteKey)
        userDefaults.set(geminiAPIKey, forKey: apiKeyStorageKey)
    }

    private func reloadWidgetTimelines() {
        #if canImport(WidgetKit)
        WidgetCenter.shared.reloadTimelines(ofKind: AppGroupConfig.widgetKind)
        #endif
    }

    private func seedSampleDataIfNeeded() {
        guard userDefaults.data(forKey: memosKey) == nil else { return }
        insertSampleMemos()
        persistMemos()
    }

    private func insertSampleMemos() {
        let now = Date()
        let calendar = Calendar.current
        let fourDaysAgo = calendar.date(byAdding: .day, value: -4, to: now) ?? now
        let sevenDaysAgo = calendar.date(byAdding: .day, value: -7, to: now) ?? now
        let tenDaysAgo = calendar.date(byAdding: .day, value: -10, to: now) ?? now

        memos = [
            MemoItem(
                content: "저녁 장보면서 두부랑 달걀 사오기",
                createdAt: now,
                isTodo: true
            ),
            MemoItem(
                content: "잠금화면 위젯 폰트 크기 조금 더 읽기 좋게 다듬기 — 따뜻하고 종이 같은 느낌 유지하기",
                createdAt: now.addingTimeInterval(-1800),
                isTodo: true
            ),
            MemoItem(
                content: "카페 창가 자리에서 들은 재즈 플레이리스트가 좋았다. 비 오는 날 작업할 때 틀어놓으면 집중이 잘 될 듯.",
                createdAt: now.addingTimeInterval(-5400),
                isTodo: false
            ),
            MemoItem(
                content: "주말에 읽을 책: 《생각의 정리학》 — 메모를 쌓아두기만 하지 말고 주기적으로 묶어보기",
                createdAt: fourDaysAgo,
                isTodo: false
            ),
            MemoItem(
                content: "치과 정기검진 예약하기",
                createdAt: sevenDaysAgo,
                isTodo: true
            ),
            MemoItem(
                content: "엄마 생신 선물 후보: 캐시미어 머플러 또는 따뜻한 핸드크림 세트",
                createdAt: tenDaysAgo,
                isTodo: false
            )
        ]
    }
}
