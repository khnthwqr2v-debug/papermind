import SwiftUI

// MARK: - ViewModel

@MainActor
final class PaperMindViewModel: ObservableObject {
    @Published var memos: [ThoughtMemo] = []
    @Published var clusterGroups: [AIClusterGroup] = []
    @Published var isClustering: Bool = false
    @Published var clusteringError: String?
    @Published var geminiAPIKey: String {
        didSet {
            SharedStore.defaults.set(geminiAPIKey, forKey: "GEMINI_API_KEY")
        }
    }

    private let clusteringService = GeminiClusteringService()

    init() {
        self.geminiAPIKey = SharedStore.defaults.string(forKey: "GEMINI_API_KEY") ?? ""
        self.memos = SharedStore.load()
    }

    var todayMemos: [ThoughtMemo] {
        memos
            .filter { $0.isToday }
            .sorted { $0.createdAt > $1.createdAt }
    }

    var activePastMemos: [ThoughtMemo] {
        memos
            .filter { !$0.isToday && !$0.isDormant }
            .sorted { $0.createdAt > $1.createdAt }
    }

    var dormantMemos: [ThoughtMemo] {
        memos
            .filter { $0.isDormant }
            .sorted { $0.lastViewedAt < $1.lastViewedAt }
    }

    var pendingChecklistCount: Int {
        memos.flatMap(\.checklistItems).filter { !$0.isCompleted }.count
    }

    func reload() {
        memos = SharedStore.load()
    }

    func addMemo(_ rawText: String) {
        let trimmed = rawText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }

        let extracted = ActionParser.extractChecklists(from: trimmed)
        let memo = ThoughtMemo(
            content: trimmed,
            createdAt: Date(),
            lastViewedAt: Date(),
            checklistItems: extracted
        )

        memos.insert(memo, at: 0)
        SharedStore.save(memos)

        for item in extracted {
            NotificationManager.shared.scheduleReminder(for: item)
        }
    }

    func toggleChecklistItem(memoID: UUID, itemID: UUID) {
        guard let memoIndex = memos.firstIndex(where: { $0.id == memoID }),
              let itemIndex = memos[memoIndex].checklistItems.firstIndex(where: { $0.id == itemID }) else {
            return
        }

        memos[memoIndex].checklistItems[itemIndex].isCompleted.toggle()
        memos[memoIndex].lastViewedAt = Date()

        let updatedItem = memos[memoIndex].checklistItems[itemIndex]
        if updatedItem.isCompleted {
            NotificationManager.shared.cancelReminder(for: updatedItem.id)
        } else {
            NotificationManager.shared.scheduleReminder(for: updatedItem)
        }

        SharedStore.save(memos)
    }

    func touchMemo(_ memoID: UUID) {
        guard let index = memos.firstIndex(where: { $0.id == memoID }) else { return }
        memos[index].lastViewedAt = Date()
        SharedStore.save(memos)
    }

    func deleteMemo(_ memoID: UUID) {
        if let target = memos.first(where: { $0.id == memoID }) {
            for item in target.checklistItems {
                NotificationManager.shared.cancelReminder(for: item.id)
            }
        }
        memos.removeAll { $0.id == memoID }
        clusterGroups = clusterGroups.map { group in
            AIClusterGroup(
                id: group.id,
                themeTitle: group.themeTitle,
                summary: group.summary,
                memoIDs: group.memoIDs.filter { $0 != memoID }
            )
        }.filter { !$0.memoIDs.isEmpty }
        SharedStore.save(memos)
    }

    func runClustering() async {
        clusteringError = nil
        guard !geminiAPIKey.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
            clusteringError = "설정 탭에서 Gemini API Key를 먼저 입력해 주세요."
            return
        }
        guard !memos.isEmpty else {
            clusteringError = "분류할 메모가 아직 없습니다."
            return
        }

        isClustering = true
        do {
            let groups = try await clusteringService.clusterMemos(memos)
            clusterGroups = groups

            for group in groups {
                for memoID in group.memoIDs {
                    if let index = memos.firstIndex(where: { $0.id == memoID }) {
                        memos[index].aiCategory = group.themeTitle
                    }
                }
            }
            SharedStore.save(memos)
        } catch {
            clusteringError = "AI 묶음 실패: \(error.localizedDescription)"
        }
        isClustering = false
    }

    func seedSampleMemos() {
        let now = Date()
        let tenDaysAgo = Calendar.current.date(byAdding: .day, value: -10, to: now) ?? now
        let twoDaysAgo = Calendar.current.date(byAdding: .day, value: -2, to: now) ?? now

        let sample1Text = "저녁 장보면서 두부 사기\n영양제 챙겨 먹기"
        let sample2Text = "카페에서 들은 재즈 플레이리스트 이름 확인"
        let sample3Text = "치과 스케일링 예약\n주말에 책 읽기"
        let sample4Text = "작은 아이디어: 종이 질감의 따뜻한 메모 앱 만들기"

        let samples = [
            ThoughtMemo(
                content: sample1Text,
                createdAt: now,
                lastViewedAt: now,
                checklistItems: ActionParser.extractChecklists(from: sample1Text)
            ),
            ThoughtMemo(
                content: sample2Text,
                createdAt: twoDaysAgo,
                lastViewedAt: twoDaysAgo,
                checklistItems: ActionParser.extractChecklists(from: sample2Text)
            ),
            ThoughtMemo(
                content: sample3Text,
                createdAt: tenDaysAgo,
                lastViewedAt: tenDaysAgo,
                checklistItems: ActionParser.extractChecklists(from: sample3Text)
            ),
            ThoughtMemo(
                content: sample4Text,
                createdAt: tenDaysAgo,
                lastViewedAt: tenDaysAgo,
                checklistItems: ActionParser.extractChecklists(from: sample4Text)
            )
        ]

        memos = samples
        SharedStore.save(memos)
    }

    func clearAllMemos() {
        for memo in memos {
            for item in memo.checklistItems {
                NotificationManager.shared.cancelReminder(for: item.id)
            }
        }
        memos.removeAll()
        clusterGroups.removeAll()
        SharedStore.save(memos)
    }
}

// MARK: - Main ContentView

struct ContentView: View {
    @StateObject private var viewModel = PaperMindViewModel()
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        TabView {
            TodayFeedView(viewModel: viewModel)
                .tabItem {
                    Label("오늘 피드", systemImage: "note.text")
                }

            AIClusteringView(viewModel: viewModel)
                .tabItem {
                    Label("AI 주제 묶음", systemImage: "sparkles.rectangle.stack")
                }

            DormantMemosView(viewModel: viewModel)
                .tabItem {
                    Label("잊힌 메모", systemImage: "clock.arrow.circlepath")
                }

            SettingsView(viewModel: viewModel)
                .tabItem {
                    Label("설정", systemImage: "gearshape")
                }
        }
        .tint(PaperTheme.accentTerracotta)
        .onChange(of: scenePhase) { _, newPhase in
            if newPhase == .active {
                viewModel.reload()
            }
        }
    }
}

// MARK: - 1. 오늘 피드

private struct TodayFeedView: View {
    @ObservedObject var viewModel: PaperMindViewModel
    @State private var draftText: String = ""
    @FocusState private var isInputFocused: Bool

    private var previewChecklists: [ChecklistItem] {
        ActionParser.extractChecklists(from: draftText)
    }

    var body: some View {
        NavigationStack {
            ZStack {
                PaperTheme.background.ignoresSafeArea()

                ScrollView {
                    VStack(alignment: .leading, spacing: 18) {
                        headerCard
                        composerCard

                        sectionTitle("오늘의 생각", count: viewModel.todayMemos.count)
                        if viewModel.todayMemos.isEmpty {
                            emptyCard(
                                title: "아직 오늘 적은 메모가 없어요",
                                subtitle: "스쳐 지나간 생각이나 '~하기', '~사기' 할 일을 가볍게 남겨보세요."
                            )
                        } else {
                            ForEach(viewModel.todayMemos) { memo in
                                ThoughtMemoCard(memo: memo, viewModel: viewModel)
                            }
                        }

                        if !viewModel.activePastMemos.isEmpty {
                            sectionTitle("최근 생각 (7일 이내)", count: viewModel.activePastMemos.count)
                            ForEach(viewModel.activePastMemos) { memo in
                                ThoughtMemoCard(memo: memo, viewModel: viewModel)
                            }
                        }
                    }
                    .padding(16)
                }
            }
            .navigationTitle("PaperMind")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItemGroup(placement: .keyboard) {
                    Spacer()
                    Button("닫기") { isInputFocused = false }
                }
            }
        }
    }

    private var headerCard: some View {
        HStack {
            VStack(alignment: .leading, spacing: 4) {
                Text(Date.now.formatted(.dateTime.month(.wide).day().weekday(.wide)))
                    .font(.caption)
                    .foregroundStyle(PaperTheme.inkSecondary)
                Text("오늘의 종이 메모")
                    .font(.system(.title2, design: .serif, weight: .bold))
                    .foregroundStyle(PaperTheme.inkPrimary)
            }
            Spacer()
            VStack(alignment: .trailing, spacing: 2) {
                Text("남은 할 일")
                    .font(.caption2.bold())
                    .foregroundStyle(PaperTheme.inkSecondary)
                Text("\(viewModel.pendingChecklistCount)")
                    .font(.system(.title2, design: .serif, weight: .bold))
                    .foregroundStyle(PaperTheme.accentTerracotta)
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 8)
            .background(
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .fill(PaperTheme.cardBackground)
                    .overlay(
                        RoundedRectangle(cornerRadius: 12, style: .continuous)
                            .stroke(PaperTheme.border, lineWidth: 1)
                    )
            )
        }
    }

    private var composerCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            TextField("예: 우유 사기. 내일 아침 치과 예약하기", text: $draftText, axis: .vertical)
                .font(.body)
                .foregroundStyle(PaperTheme.inkPrimary)
                .lineLimit(2...6)
                .focused($isInputFocused)

            if !previewChecklists.isEmpty {
                VStack(alignment: .leading, spacing: 6) {
                    Text("자동 감지된 할 일")
                        .font(.caption2.bold())
                        .foregroundStyle(PaperTheme.accentTerracotta)
                    ForEach(previewChecklists) { item in
                        HStack(spacing: 6) {
                            Image(systemName: "circle")
                                .font(.caption)
                                .foregroundStyle(PaperTheme.accentTerracotta)
                            Text(item.title)
                                .font(.caption)
                                .foregroundStyle(PaperTheme.inkPrimary)
                        }
                        .padding(.horizontal, 8)
                        .padding(.vertical, 4)
                        .background(
                            Capsule().fill(PaperTheme.highlightYellow)
                        )
                    }
                }
            }

            HStack {
                Text("'~하기', '~사기', '~예약' 등을 적으면 24시간 뒤 알려드려요")
                    .font(.caption2)
                    .foregroundStyle(PaperTheme.inkSecondary)
                Spacer()
                Button {
                    viewModel.addMemo(draftText)
                    draftText = ""
                    isInputFocused = false
                } label: {
                    Label("기록", systemImage: "pin.fill")
                        .font(.caption.bold())
                        .padding(.horizontal, 14)
                        .padding(.vertical, 8)
                        .background(Capsule().fill(PaperTheme.accentTerracotta))
                        .foregroundStyle(.white)
                }
                .disabled(draftText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }
        }
        .padding(14)
        .background(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .fill(PaperTheme.cardBackground)
                .overlay(
                    RoundedRectangle(cornerRadius: 16, style: .continuous)
                        .stroke(PaperTheme.border, lineWidth: 1)
                )
        )
    }
}

// MARK: - 2. AI 주제 묶음

private struct AIClusteringView: View {
    @ObservedObject var viewModel: PaperMindViewModel

    var body: some View {
        NavigationStack {
            ZStack {
                PaperTheme.background.ignoresSafeArea()

                ScrollView {
                    VStack(alignment: .leading, spacing: 16) {
                        VStack(alignment: .leading, spacing: 10) {
                            Text("AI 유사 메모 자동 묶음")
                                .font(.system(.headline, design: .serif, weight: .bold))
                                .foregroundStyle(PaperTheme.inkPrimary)
                            Text("두서없이 적은 \(viewModel.memos.count)개의 메모를 Gemini AI가 주제별로 정리해 줍니다.")
                                .font(.caption)
                                .foregroundStyle(PaperTheme.inkSecondary)

                            Button {
                                Task { await viewModel.runClustering() }
                            } label: {
                                HStack {
                                    if viewModel.isClustering {
                                        ProgressView().tint(.white)
                                    } else {
                                        Image(systemName: "sparkles")
                                    }
                                    Text(viewModel.isClustering ? "정리하는 중..." : "AI로 메모 묶기")
                                        .font(.subheadline.bold())
                                }
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 11)
                                .background(
                                    RoundedRectangle(cornerRadius: 12, style: .continuous)
                                        .fill(PaperTheme.accentTerracotta)
                                )
                                .foregroundStyle(.white)
                            }
                            .disabled(viewModel.isClustering)
                        }
                        .padding(14)
                        .background(
                            RoundedRectangle(cornerRadius: 16, style: .continuous)
                                .fill(PaperTheme.cardBackground)
                                .overlay(
                                    RoundedRectangle(cornerRadius: 16, style: .continuous)
                                        .stroke(PaperTheme.border, lineWidth: 1)
                                )
                        )

                        if let error = viewModel.clusteringError {
                            Text(error)
                                .font(.caption)
                                .foregroundStyle(PaperTheme.accentTerracotta)
                                .padding(12)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .background(
                                    RoundedRectangle(cornerRadius: 12, style: .continuous)
                                        .fill(PaperTheme.cardBackground)
                                        .overlay(
                                            RoundedRectangle(cornerRadius: 12, style: .continuous)
                                                .stroke(PaperTheme.border, lineWidth: 1)
                                        )
                                )
                        }

                        if viewModel.clusterGroups.isEmpty {
                            emptyCard(
                                title: "아직 묶인 주제가 없어요",
                                subtitle: "설정에서 Gemini API Key를 입력한 뒤 'AI로 메모 묶기'를 눌러보세요."
                            )
                        } else {
                            ForEach(viewModel.clusterGroups) { group in
                                clusterCard(group)
                            }
                        }
                    }
                    .padding(16)
                }
            }
            .navigationTitle("AI 주제 묶음")
            .navigationBarTitleDisplayMode(.inline)
        }
    }

    private func clusterCard(_ group: AIClusterGroup) -> some View {
        let matchedMemos = group.memoIDs.compactMap { id in
            viewModel.memos.first(where: { $0.id == id })
        }

        return VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text(group.themeTitle)
                    .font(.system(.headline, design: .serif, weight: .bold))
                    .foregroundStyle(PaperTheme.inkPrimary)
                Spacer()
                Text("\(matchedMemos.count)개")
                    .font(.caption2.bold())
                    .padding(.horizontal, 8)
                    .padding(.vertical, 4)
                    .background(Capsule().fill(PaperTheme.highlightYellow))
                    .foregroundStyle(PaperTheme.inkPrimary)
            }

            Text(group.summary)
                .font(.subheadline)
                .foregroundStyle(PaperTheme.inkSecondary)

            Divider().overlay(PaperTheme.border)

            ForEach(matchedMemos) { memo in
                Text("• \(memo.content)")
                    .font(.caption)
                    .foregroundStyle(PaperTheme.inkPrimary)
            }
        }
        .padding(14)
        .background(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .fill(PaperTheme.cardBackground)
                .overlay(
                    RoundedRectangle(cornerRadius: 16, style: .continuous)
                        .stroke(PaperTheme.border, lineWidth: 1)
                )
        )
    }
}

// MARK: - 3. 잊힌 메모 회상 (7일 침전)

private struct DormantMemosView: View {
    @ObservedObject var viewModel: PaperMindViewModel

    var body: some View {
        NavigationStack {
            ZStack {
                PaperTheme.background.ignoresSafeArea()

                ScrollView {
                    VStack(alignment: .leading, spacing: 16) {
                        VStack(alignment: .leading, spacing: 4) {
                            Text("가라앉은 생각 꺼내보기")
                                .font(.system(.title3, design: .serif, weight: .bold))
                                .foregroundStyle(PaperTheme.inkPrimary)
                            Text("7일 이상 열어보지 않은 메모가 이곳에 조용히 가라앉아 있어요.")
                                .font(.caption)
                                .foregroundStyle(PaperTheme.inkSecondary)
                        }
                        .padding(14)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(
                            RoundedRectangle(cornerRadius: 16, style: .continuous)
                                .fill(PaperTheme.cardBackground)
                                .overlay(
                                    RoundedRectangle(cornerRadius: 16, style: .continuous)
                                        .stroke(PaperTheme.border, lineWidth: 1)
                                )
                        )

                        if viewModel.dormantMemos.isEmpty {
                            emptyCard(
                                title: "가라앉은 메모가 없어요",
                                subtitle: "7일 이상 조회하지 않은 메모가 생기면 이곳에서 다시 만날 수 있어요."
                            )
                        } else {
                            ForEach(viewModel.dormantMemos) { memo in
                                VStack(alignment: .leading, spacing: 10) {
                                    ThoughtMemoCard(memo: memo, viewModel: viewModel)
                                    Button {
                                        viewModel.touchMemo(memo.id)
                                    } label: {
                                        Label("다시 수면 위로 꺼내기", systemImage: "arrow.up.circle.fill")
                                            .font(.caption.bold())
                                            .foregroundStyle(PaperTheme.accentTerracotta)
                                    }
                                    .padding(.leading, 6)
                                }
                            }
                        }
                    }
                    .padding(16)
                }
            }
            .navigationTitle("잊힌 메모 회상")
            .navigationBarTitleDisplayMode(.inline)
        }
    }
}

// MARK: - 4. 설정

private struct SettingsView: View {
    @ObservedObject var viewModel: PaperMindViewModel

    var body: some View {
        NavigationStack {
            Form {
                Section("Gemini AI 설정") {
                    SecureField("GEMINI_API_KEY 입력", text: $viewModel.geminiAPIKey)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    Text("입력한 API Key는 App Group 공유 저장소에 보관됩니다.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }

                Section("알림 & 위젯") {
                    Button("로컬 알림 권한 다시 요청하기") {
                        NotificationManager.shared.requestPermission()
                    }
                    LabeledContent("App Group", value: SharedStore.suiteName)
                    LabeledContent("저장된 메모", value: "\(viewModel.memos.count)개")
                }

                Section("테스트 데이터") {
                    Button("샘플 메모 채우기") {
                        viewModel.seedSampleMemos()
                    }
                    Button("모든 메모 지우기", role: .destructive) {
                        viewModel.clearAllMemos()
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .background(PaperTheme.background)
            .navigationTitle("설정")
            .navigationBarTitleDisplayMode(.inline)
        }
    }
}

// MARK: - 공통 컴포넌트

private struct ThoughtMemoCard: View {
    let memo: ThoughtMemo
    @ObservedObject var viewModel: PaperMindViewModel

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text(memo.aiCategory)
                    .font(.caption2.bold())
                    .padding(.horizontal, 8)
                    .padding(.vertical, 3)
                    .background(Capsule().fill(PaperTheme.highlightYellow))
                    .foregroundStyle(PaperTheme.inkPrimary)

                Spacer()

                Text(memo.createdAt.formatted(date: .abbreviated, time: .shortened))
                    .font(.caption2)
                    .foregroundStyle(PaperTheme.inkSecondary)

                Menu {
                    Button("방금 본 메모로 갱신") {
                        viewModel.touchMemo(memo.id)
                    }
                    Button("삭제", role: .destructive) {
                        viewModel.deleteMemo(memo.id)
                    }
                } label: {
                    Image(systemName: "ellipsis")
                        .foregroundStyle(PaperTheme.inkSecondary)
                        .padding(4)
                }
            }

            Text(memo.content)
                .font(.body)
                .foregroundStyle(PaperTheme.inkPrimary)

            if !memo.checklistItems.isEmpty {
                Divider().overlay(PaperTheme.border)
                VStack(alignment: .leading, spacing: 6) {
                    ForEach(memo.checklistItems) { item in
                        Button {
                            viewModel.toggleChecklistItem(memoID: memo.id, itemID: item.id)
                        } label: {
                            HStack(spacing: 8) {
                                Image(systemName: item.isCompleted ? "checkmark.circle.fill" : "circle")
                                    .foregroundStyle(item.isCompleted ? PaperTheme.inkSecondary : PaperTheme.accentTerracotta)
                                Text(item.title)
                                    .font(.subheadline)
                                    .foregroundStyle(item.isCompleted ? PaperTheme.inkSecondary : PaperTheme.inkPrimary)
                                    .strikethrough(item.isCompleted)
                                Spacer()
                            }
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        }
        .padding(14)
        .background(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .fill(PaperTheme.cardBackground)
                .overlay(
                    RoundedRectangle(cornerRadius: 16, style: .continuous)
                        .stroke(PaperTheme.border, lineWidth: 1)
                )
        )
    }
}

private func sectionTitle(_ title: String, count: Int) -> some View {
    HStack {
        Text(title)
            .font(.system(.headline, design: .serif, weight: .bold))
            .foregroundStyle(PaperTheme.inkPrimary)
        Text("\(count)")
            .font(.caption2.bold())
            .padding(.horizontal, 7)
            .padding(.vertical, 2)
            .background(Capsule().fill(PaperTheme.accentTerracotta.opacity(0.15)))
            .foregroundStyle(PaperTheme.accentTerracotta)
        Spacer()
    }
}

private func emptyCard(title: String, subtitle: String) -> some View {
    VStack(spacing: 6) {
        Text(title)
            .font(.system(.subheadline, design: .serif, weight: .semibold))
            .foregroundStyle(PaperTheme.inkPrimary)
        Text(subtitle)
            .font(.caption)
            .foregroundStyle(PaperTheme.inkSecondary)
            .multilineTextAlignment(.center)
    }
    .frame(maxWidth: .infinity)
    .padding(20)
    .background(
        RoundedRectangle(cornerRadius: 16, style: .continuous)
            .fill(PaperTheme.cardBackground)
            .overlay(
                RoundedRectangle(cornerRadius: 16, style: .continuous)
                    .stroke(PaperTheme.border, lineWidth: 1)
            )
    )
}
