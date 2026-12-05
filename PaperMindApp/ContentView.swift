import SwiftUI
import UIKit
import WidgetKit

// MARK: - ViewModel

@MainActor
final class PaperMindViewModel: ObservableObject {
    @Published var memos: [ThoughtMemo] = []
    @Published var clusterGroups: [AIClusterGroup] = []
    @Published var currentDay: Date = Calendar.current.startOfDay(for: Date())
    @Published var isClustering: Bool = false
    @Published var librarianStatusMessage: String?
    @Published var clusteringError: String?
    @Published var geminiAPIKey: String {
        didSet {
            SharedStore.defaults.set(geminiAPIKey, forKey: "GEMINI_API_KEY")
        }
    }
    @Published var systemFontChoice: String {
        didSet {
            SharedStore.defaults.set(systemFontChoice, forKey: "PAPERMIND_SYSTEM_FONT")
        }
    }
    @Published var systemFontSize: Double {
        didSet {
            SharedStore.defaults.set(systemFontSize, forKey: "PAPERMIND_SYSTEM_FONT_SIZE")
        }
    }
    @Published var writingFontChoice: String {
        didSet {
            SharedStore.defaults.set(writingFontChoice, forKey: "PAPERMIND_WRITING_FONT")
        }
    }
    @Published var writingFontSize: Double {
        didSet {
            SharedStore.defaults.set(writingFontSize, forKey: "PAPERMIND_WRITING_FONT_SIZE")
        }
    }

    private let clusteringService = GeminiClusteringService()

    init() {
        self.geminiAPIKey = SharedStore.defaults.string(forKey: "GEMINI_API_KEY") ?? ""
        self.systemFontChoice = SharedStore.defaults.string(forKey: "PAPERMIND_SYSTEM_FONT") ?? PaperTheme.FontPreset.systemDefault
        self.systemFontSize = SharedStore.defaults.object(forKey: "PAPERMIND_SYSTEM_FONT_SIZE") as? Double ?? 14.0
        self.writingFontChoice = SharedStore.defaults.string(forKey: "PAPERMIND_WRITING_FONT") ?? PaperTheme.FontPreset.systemRounded
        self.writingFontSize = SharedStore.defaults.object(forKey: "PAPERMIND_WRITING_FONT_SIZE") as? Double ?? 13.5
        self.memos = SharedStore.load()
        self.refreshAutomaticOrganization()
    }

    func refreshAutomaticOrganization() {
        let organized = clusteringService.organizeLocally(memos)
        self.clusterGroups = organized.groups
        for index in memos.indices {
            if let cat = organized.classifications[memos[index].id] {
                memos[index].internalCategory = cat
            }
        }
    }

    func systemFont(_ delta: CGFloat = 0, weight: UIFont.Weight = .regular) -> Font {
        let size = max(10, CGFloat(systemFontSize) + delta)
        return PaperTheme.resolvedFont(choice: systemFontChoice, size: size, weight: weight)
    }

    func systemUIFont(_ delta: CGFloat = 0, weight: UIFont.Weight = .regular) -> UIFont {
        let size = max(10, CGFloat(systemFontSize) + delta)
        return PaperTheme.resolvedUIFont(choice: systemFontChoice, size: size, weight: weight)
    }

    func writingFont(_ delta: CGFloat = 0, weight: UIFont.Weight = .regular) -> Font {
        let size = max(10, CGFloat(writingFontSize) + delta)
        return PaperTheme.resolvedFont(choice: writingFontChoice, size: size, weight: weight)
    }

    func writingUIFont(_ delta: CGFloat = 0, weight: UIFont.Weight = .regular) -> UIFont {
        let size = max(10, CGFloat(writingFontSize) + delta)
        return PaperTheme.resolvedUIFont(choice: writingFontChoice, size: size, weight: weight)
    }

    func resetTypography() {
        systemFontChoice = PaperTheme.FontPreset.systemDefault
        systemFontSize = 14.0
        writingFontChoice = PaperTheme.FontPreset.systemRounded
        writingFontSize = 13.5
    }

    /// 오늘 작성된 생각 조각들을 아침 -> 밤 시간순으로 반환 (하루 한 장의 종이 흐름)
    var todayEntriesChronological: [ThoughtMemo] {
        memos
            .filter { $0.isToday }
            .sorted { $0.createdAt < $1.createdAt }
    }

    /// 최근 7일 이내(오늘 제외)의 일자별 종이 묶음
    var recentDaySheets: [(date: Date, entries: [ThoughtMemo])] {
        let calendar = Calendar.current
        let activePast = memos.filter { !$0.isToday && !$0.isDormant }
        let grouped = Dictionary(grouping: activePast) { calendar.startOfDay(for: $0.createdAt) }
        return grouped
            .map { (date: $0.key, entries: $0.value.sorted { $0.createdAt < $1.createdAt }) }
            .sorted { $0.date > $1.date }
    }

    /// 7일 이상 조회하지 않아 침전된 일자별 종이 묶음
    var dormantDaySheets: [(date: Date, entries: [ThoughtMemo])] {
        let calendar = Calendar.current
        let dormant = memos.filter { $0.isDormant }
        let grouped = Dictionary(grouping: dormant) { calendar.startOfDay(for: $0.createdAt) }
        return grouped
            .map { (date: $0.key, entries: $0.value.sorted { $0.createdAt < $1.createdAt }) }
            .sorted { $0.date < $1.date }
    }

    var pendingChecklistCount: Int {
        memos.flatMap(\.checklistItems).filter { !$0.isCompleted }.count
    }

    func entries(on date: Date) -> [ThoughtMemo] {
        let calendar = Calendar.current
        return memos
            .filter { calendar.isDate($0.createdAt, inSameDayAs: date) }
            .sorted { $0.createdAt < $1.createdAt }
    }

    func allDaySheets() -> [(date: Date, entries: [ThoughtMemo])] {
        let calendar = Calendar.current
        let grouped = Dictionary(grouping: memos) { calendar.startOfDay(for: $0.createdAt) }
        return grouped
            .map { (date: $0.key, entries: $0.value.sorted { $0.createdAt < $1.createdAt }) }
            .sorted { $0.date > $1.date }
    }

    func reload() {
        memos = SharedStore.load()
        refreshDayIfNeeded()
        refreshAutomaticOrganization()
    }

    func refreshDayIfNeeded() {
        let todayStart = Calendar.current.startOfDay(for: Date())
        if todayStart != currentDay {
            currentDay = todayStart
            WidgetCenter.shared.reloadAllTimelines()
        }
    }

    func addMemo(_ rawText: String) {
        let fixedText = KoreanSpellHelper.quickFix(rawText)
        guard !fixedText.isEmpty else { return }

        let extracted = ActionParser.extractChecklists(from: fixedText)
        let classified = MemoClassifier.classify(fixedText, checklists: extracted).rawValue
        let memo = ThoughtMemo(
            content: fixedText,
            createdAt: Date(),
            lastViewedAt: Date(),
            aiCategory: classified,
            internalCategory: classified,
            checklistItems: extracted
        )

        memos.append(memo)
        refreshAutomaticOrganization()
        SharedStore.save(memos)

        for item in extracted {
            NotificationManager.shared.scheduleReminder(for: item)
        }

        // Gemini API Key가 있을 때 백그라운드에서 문맥 맞춤법/띄어쓰기 자동 다듬기
        let memoID = memo.id
        Task {
            if let proofread = await clusteringService.proofreadKorean(fixedText), proofread != fixedText {
                applyProofreadText(memoID: memoID, corrected: proofread)
            }
        }
    }

    func updateMemo(_ memoID: UUID, newContent: String) {
        let fixedText = KoreanSpellHelper.quickFix(newContent)
        guard !fixedText.isEmpty,
              let index = memos.firstIndex(where: { $0.id == memoID }) else { return }

        for oldItem in memos[index].checklistItems {
            NotificationManager.shared.cancelReminder(for: oldItem.id)
        }

        let newChecklists = ActionParser.extractChecklists(from: fixedText)
        let classified = MemoClassifier.classify(fixedText, checklists: newChecklists).rawValue

        memos[index].content = fixedText
        memos[index].lastViewedAt = Date()
        memos[index].internalCategory = classified
        memos[index].aiCategory = classified
        memos[index].checklistItems = newChecklists

        refreshAutomaticOrganization()
        SharedStore.save(memos)

        for item in newChecklists {
            NotificationManager.shared.scheduleReminder(for: item)
        }

        Task {
            if let proofread = await clusteringService.proofreadKorean(fixedText), proofread != fixedText {
                applyProofreadText(memoID: memoID, corrected: proofread)
            }
        }
    }

    private func applyProofreadText(memoID: UUID, corrected: String) {
        guard let index = memos.firstIndex(where: { $0.id == memoID }) else { return }
        for oldItem in memos[index].checklistItems {
            NotificationManager.shared.cancelReminder(for: oldItem.id)
        }
        let newChecklists = ActionParser.extractChecklists(from: corrected)
        let classified = MemoClassifier.classify(corrected, checklists: newChecklists).rawValue
        memos[index].content = corrected
        memos[index].internalCategory = classified
        memos[index].aiCategory = classified
        memos[index].checklistItems = newChecklists
        refreshAutomaticOrganization()
        SharedStore.save(memos)
        for item in newChecklists {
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

    func touchDay(_ date: Date) {
        let calendar = Calendar.current
        var changed = false
        for index in memos.indices where calendar.isDate(memos[index].createdAt, inSameDayAs: date) {
            memos[index].lastViewedAt = Date()
            changed = true
        }
        if changed {
            SharedStore.save(memos)
        }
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
                categoryTag: group.categoryTag,
                memoIDs: group.memoIDs.filter { $0 != memoID }
            )
        }.filter { !$0.memoIDs.isEmpty }
        refreshAutomaticOrganization()
        SharedStore.save(memos)
    }

    func runLibrarian() async {
        clusteringError = nil
        librarianStatusMessage = nil

        guard !memos.isEmpty else {
            clusteringError = "정리할 메모가 아직 없습니다."
            return
        }

        isClustering = true
        do {
            let result = try await clusteringService.organizeLibrary(memos)
            clusterGroups = result.groups

            for index in memos.indices {
                let id = memos[index].id
                if let category = result.classifications[id] {
                    memos[index].internalCategory = category
                }
                if let group = result.groups.first(where: { $0.memoIDs.contains(id) }) {
                    memos[index].aiCategory = group.themeTitle
                }
            }
            SharedStore.save(memos)

            librarianStatusMessage = result.usedLocalLibrarian
                ? "AI 사서가 로컬 분류 엔진으로 모든 메모를 \(result.groups.count)개 서가로 정리했어요. (Gemini API Key를 넣으면 문맥까지 더 깊게 묶어줍니다)"
                : "Gemini AI 사서가 모든 메모를 분류하고 \(result.groups.count)개 주제로 정리했어요."
        } catch {
            let local = clusteringService.organizeLocally(memos)
            clusterGroups = local.groups
            for index in memos.indices {
                if let cat = local.classifications[memos[index].id] {
                    memos[index].internalCategory = cat
                }
            }
            SharedStore.save(memos)
            clusteringError = "Gemini API 연결 오류(\(error.localizedDescription))로 로컬 AI 사서 정리 결과를 대신 보여드립니다."
        }
        isClustering = false
    }

    func seedSampleMemos() {
        let now = Date()
        let morningToday = Calendar.current.date(bySettingHour: 9, minute: 20, second: 0, of: now) ?? now.addingTimeInterval(-7200)
        let afternoonToday = now
        let twoDaysAgo = Calendar.current.date(byAdding: .day, value: -2, to: now) ?? now
        let fiveDaysAgo = Calendar.current.date(byAdding: .day, value: -5, to: now) ?? now
        let tenDaysAgo = Calendar.current.date(byAdding: .day, value: -10, to: now) ?? now

        let sampleTexts: [(String, Date)] = [
            ("저녁 장보면서 두부 사기\n영양제 챙겨 먹기", morningToday),
            ("아, 주말 전에 책상 위 영수증도 한 번에 정리하기", afternoonToday),
            ("주말 외출 준비물: 보조배터리, 우산, 차키 챙기기", afternoonToday),
            ("카페에서 들은 재즈 플레이리스트 기록: Chet Baker", twoDaysAgo),
            ("요즘 마음이 조급할수록 종이에 생각을 비워내는 게 큰 도움이 된다는 걸 깨달았다. 앞으로도 매일 기록하자.", fiveDaysAgo),
            ("치과 스케일링 예약\n주말에 책 읽기", tenDaysAgo),
            ("작은 아이디어: 종이 질감의 따뜻한 메모 앱 만들기", tenDaysAgo)
        ]

        memos = sampleTexts.map { text, date in
            let checklists = ActionParser.extractChecklists(from: text)
            let category = MemoClassifier.classify(text, checklists: checklists).rawValue
            return ThoughtMemo(
                content: text,
                createdAt: date,
                lastViewedAt: date,
                aiCategory: category,
                internalCategory: category,
                checklistItems: checklists
            )
        }
        SharedStore.save(memos)
        refreshAutomaticOrganization()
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

// MARK: - Main ContentView (하단 5탭 구성: 오늘 피드 - 전체 메모 - AI 사서 - 잊힌 메모 - 설정)

struct ContentView: View {
    @StateObject private var viewModel = PaperMindViewModel()
    @Environment(\.scenePhase) private var scenePhase
    @State private var selectedTab: AppTab = .today
    @State private var shouldFocusComposer: Bool = false
    @State private var archiveSelectedDate: Date? = Date()

    enum AppTab: Hashable {
        case today
        case allMemos
        case librarian
        case dormant
        case settings
    }

    var body: some View {
        TabView(selection: $selectedTab) {
            TodayFeedView(viewModel: viewModel, shouldFocusComposer: $shouldFocusComposer)
                .tabItem {
                    Label("오늘 피드", systemImage: "note.text")
                }
                .tag(AppTab.today)

            AllMemosCalendarView(viewModel: viewModel, selectedDate: $archiveSelectedDate)
                .tabItem {
                    Label("전체 기록", systemImage: "calendar")
                }
                .tag(AppTab.allMemos)

            AILibrarianView(viewModel: viewModel) { targetMemo in
                if targetMemo.isToday {
                    selectedTab = .today
                } else {
                    archiveSelectedDate = targetMemo.createdAt
                    selectedTab = .allMemos
                }
            }
            .tabItem {
                Label("AI 사서", systemImage: "books.vertical")
            }
            .tag(AppTab.librarian)

            DormantMemosView(viewModel: viewModel)
                .tabItem {
                    Label("놓친 기록", systemImage: "clock.arrow.circlepath")
                }
                .tag(AppTab.dormant)

            SettingsView(viewModel: viewModel)
                .tabItem {
                    Label("설정", systemImage: "gearshape")
                }
                .tag(AppTab.settings)
        }
        .tint(PaperTheme.accentTerracotta)
        .onChange(of: scenePhase) { _, newPhase in
            if newPhase == .active {
                viewModel.reload()
            }
        }
        .onReceive(NotificationCenter.default.publisher(for: .NSCalendarDayChanged)) { _ in
            viewModel.reload()
        }
        .onOpenURL { url in
            if url.scheme == "papermind" {
                selectedTab = .today
                shouldFocusComposer = true
            }
        }
    }
}

// MARK: - 1. 오늘 피드 (하루 한 장의 긴 종이)

private struct TodayFeedView: View {
    @ObservedObject var viewModel: PaperMindViewModel
    @Binding var shouldFocusComposer: Bool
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

                        if viewModel.todayEntriesChronological.isEmpty {
                            emptyCard(
                                title: "오늘의 종이가 아직 비어 있어요",
                                subtitle: "위에 한 줄 적고 '기록'을 누르면 오늘의 종이 한 장에 차례대로 이어집니다."
                            )
                        } else {
                            DailyPaperSheetCard(
                                date: Date(),
                                titleOverride: "오늘의 종이",
                                entries: viewModel.todayEntriesChronological,
                                viewModel: viewModel
                            )
                        }

                        if !viewModel.recentDaySheets.isEmpty {
                            sectionTitle("최근 종이 (7일 이내)", count: viewModel.recentDaySheets.count)
                            ForEach(viewModel.recentDaySheets, id: \.date) { sheet in
                                DailyPaperSheetCard(
                                    date: sheet.date,
                                    titleOverride: nil,
                                    entries: sheet.entries,
                                    viewModel: viewModel
                                )
                            }
                        }
                    }
                    .padding(16)
                }
            }
            .navigationTitle("오늘 한 장")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItemGroup(placement: .keyboard) {
                    Spacer()
                    Button("닫기") { isInputFocused = false }
                }
            }
            .onChange(of: shouldFocusComposer) { _, newValue in
                if newValue {
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) {
                        isInputFocused = true
                        shouldFocusComposer = false
                    }
                }
            }
            .onAppear {
                if shouldFocusComposer {
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) {
                        isInputFocused = true
                        shouldFocusComposer = false
                    }
                }
            }
        }
    }

    private var headerCard: some View {
        HStack {
            VStack(alignment: .leading, spacing: 4) {
                Text(KoreanDateFormatter.format(viewModel.currentDay))
                    .font(viewModel.systemFont(-2))
                    .foregroundStyle(PaperTheme.inkSecondary)
                Text("오늘의 종이 한 장")
                    .font(viewModel.systemFont(7, weight: .bold))
                    .foregroundStyle(PaperTheme.inkPrimary)
            }
            Spacer()
            VStack(alignment: .trailing, spacing: 2) {
                Text("남은 할 일")
                    .font(viewModel.systemFont(-3, weight: .bold))
                    .foregroundStyle(PaperTheme.inkSecondary)
                Text("\(viewModel.pendingChecklistCount)")
                    .font(viewModel.systemFont(6, weight: .bold))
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
            TextField("오늘의 종이에 이어서 적기...\n(아무 주제나 편하게)", text: $draftText, axis: .vertical)
                .font(viewModel.writingFont())
                .lineSpacing(3.5)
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
                Text("오늘의 종이 아래로 차곡차곡 이어집니다")
                    .font(viewModel.systemFont(-2.5))
                    .foregroundStyle(PaperTheme.inkSecondary)
                    .lineLimit(1)
                    .minimumScaleFactor(0.75)
                Spacer(minLength: 8)
                Button {
                    viewModel.addMemo(draftText)
                    draftText = ""
                    isInputFocused = false
                } label: {
                    Text("기록")
                        .font(viewModel.systemFont(-1.5, weight: .bold))
                        .padding(.horizontal, 16)
                        .padding(.vertical, 8)
                        .background(Capsule().fill(PaperTheme.accentTerracotta))
                        .foregroundStyle(.white)
                }
                .disabled(draftText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }
        }
        .padding(14)
        .paperSheetSurface(cornerRadius: 16)
    }
}

// MARK: - 하루 한 장 종이 카드 (시간순 이어쓰기 + 상단 체크리스트 통합 + 문단 직접 수정)

private struct DailyPaperSheetCard: View {
    let date: Date
    let titleOverride: String?
    let entries: [ThoughtMemo]
    @ObservedObject var viewModel: PaperMindViewModel

    @State private var editingMemoID: UUID?
    @State private var editingText: String = ""

    private var allChecklists: [(memoID: UUID, item: ChecklistItem)] {
        entries.flatMap { memo in
            memo.checklistItems.map { (memoID: memo.id, item: $0) }
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            // 종이 상단 머리말
            HStack(alignment: .firstTextBaseline) {
                Text(titleOverride ?? KoreanDateFormatter.format(date, includeYear: true))
                    .font(viewModel.systemFont(2.5, weight: .bold))
                    .foregroundStyle(PaperTheme.inkPrimary)
                Spacer()
                Text("\(entries.count)개의 기록")
                    .font(viewModel.systemFont(-2.5))
                    .foregroundStyle(PaperTheme.inkSecondary)
            }

            // 오늘의 종이에서 추출된 체크리스트 모아보기
            if !allChecklists.isEmpty {
                VStack(alignment: .leading, spacing: 8) {
                    Text("이 종이에서 챙길 일")
                        .font(viewModel.systemFont(-2.5, weight: .bold))
                        .foregroundStyle(PaperTheme.accentTerracotta)

                    ForEach(allChecklists, id: \.item.id) { pair in
                        Button {
                            viewModel.toggleChecklistItem(memoID: pair.memoID, itemID: pair.item.id)
                        } label: {
                            HStack(spacing: 8) {
                                Image(systemName: pair.item.isCompleted ? "checkmark.circle.fill" : "circle")
                                    .foregroundStyle(pair.item.isCompleted ? PaperTheme.inkSecondary : PaperTheme.accentTerracotta)
                                KoreanWrapText(
                                    text: pair.item.title,
                                    font: viewModel.systemUIFont(-0.5),
                                    color: UIColor(pair.item.isCompleted ? PaperTheme.inkSecondary : PaperTheme.inkPrimary),
                                    isStrikethrough: pair.item.isCompleted
                                )
                                Spacer(minLength: 0)
                            }
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(12)
                .background(
                    RoundedRectangle(cornerRadius: 12, style: .continuous)
                        .fill(PaperTheme.background)
                )
            }

            // 종이 본문: 아침 -> 밤 시간순으로 쭉 이어지는 글
            VStack(alignment: .leading, spacing: 12) {
                ForEach(Array(entries.enumerated()), id: \.element.id) { index, entry in
                    if index > 0 {
                        Rectangle()
                            .fill(PaperTheme.border.opacity(0.65))
                            .frame(height: 1)
                    }

                    if editingMemoID == entry.id {
                        VStack(alignment: .leading, spacing: 8) {
                            TextField("내용 수정", text: $editingText, axis: .vertical)
                                .font(viewModel.writingFont())
                                .lineSpacing(3.5)
                                .foregroundStyle(PaperTheme.inkPrimary)
                                .padding(8)
                                .background(
                                    RoundedRectangle(cornerRadius: 8)
                                        .fill(PaperTheme.background)
                                )
                            HStack {
                                Spacer()
                                Button("취소") {
                                    editingMemoID = nil
                                }
                                .font(.caption)
                                .foregroundStyle(PaperTheme.inkSecondary)

                                Button("저장") {
                                    viewModel.updateMemo(entry.id, newContent: editingText)
                                    editingMemoID = nil
                                }
                                .font(.caption.bold())
                                .padding(.horizontal, 12)
                                .padding(.vertical, 5)
                                .background(Capsule().fill(PaperTheme.accentTerracotta))
                                .foregroundStyle(.white)
                            }
                        }
                    } else {
                        VStack(alignment: .leading, spacing: 4) {
                            HStack {
                                Text(entry.createdAt.formatted(date: .omitted, time: .shortened))
                                    .font(viewModel.systemFont(-2.5))
                                    .foregroundStyle(PaperTheme.inkSecondary)
                                Spacer()
                                Menu {
                                    Button("이 부분 고치기") {
                                        editingText = entry.content
                                        editingMemoID = entry.id
                                    }
                                    Button("지우기", role: .destructive) {
                                        viewModel.deleteMemo(entry.id)
                                    }
                                } label: {
                                    Image(systemName: "ellipsis")
                                        .font(.caption)
                                        .foregroundStyle(PaperTheme.inkSecondary)
                                        .padding(4)
                                }
                            }

                            KoreanWrapText(
                                text: entry.content,
                                font: viewModel.writingUIFont(),
                                color: UIColor(PaperTheme.inkPrimary),
                                lineSpacing: 3.5
                            )
                            .contentShape(Rectangle())
                            .onTapGesture {
                                editingText = entry.content
                                editingMemoID = entry.id
                            }
                        }
                    }
                }
            }
        }
        .padding(16)
        .paperSheetSurface()
    }
}

// MARK: - 2. 전체 기록 (캘린더 + 일자별 종이 한 장 보기)

private struct AllMemosCalendarView: View {
    @ObservedObject var viewModel: PaperMindViewModel
    @State private var displayedMonth: Date = Date()
    @Binding var selectedDate: Date?

    private let calendar = Calendar.current
    private let weekdays = ["일", "월", "화", "수", "목", "금", "토"]

    var body: some View {
        NavigationStack {
            ZStack {
                PaperTheme.background.ignoresSafeArea()

                ScrollView {
                    VStack(alignment: .leading, spacing: 16) {
                        calendarCard

                        if let selectedDate {
                            let dayEntries = viewModel.entries(on: selectedDate)
                            HStack {
                                Text(KoreanDateFormatter.format(selectedDate))
                                    .font(.system(.headline, design: .serif, weight: .bold))
                                    .foregroundStyle(PaperTheme.inkPrimary)
                                Spacer()
                                Button("전체 날짜 보기") {
                                    self.selectedDate = nil
                                }
                                .font(.caption.bold())
                                .foregroundStyle(PaperTheme.accentTerracotta)
                            }

                            if dayEntries.isEmpty {
                                emptyCard(
                                    title: "이 날짜의 종이가 비어 있어요",
                                    subtitle: "점이 찍힌 날짜를 누르거나 '전체 날짜 보기'로 모든 날의 종이를 펼쳐볼 수 있어요."
                                )
                            } else {
                                DailyPaperSheetCard(
                                    date: selectedDate,
                                    titleOverride: "그날의 종이 한 장",
                                    entries: dayEntries,
                                    viewModel: viewModel
                                )
                            }
                        } else {
                            let allSheets = viewModel.allDaySheets()
                            if allSheets.isEmpty {
                                emptyCard(
                                    title: "저장된 종이가 아직 없어요",
                                    subtitle: "오늘 피드에서 첫 기록을 남겨보세요."
                                )
                            } else {
                                ForEach(allSheets, id: \.date) { sheet in
                                    DailyPaperSheetCard(
                                        date: sheet.date,
                                        titleOverride: nil,
                                        entries: sheet.entries,
                                        viewModel: viewModel
                                    )
                                }
                            }
                        }
                    }
                    .padding(16)
                }
            }
            .navigationTitle("전체 기록")
            .navigationBarTitleDisplayMode(.inline)
            .onChange(of: selectedDate) { _, newDate in
                if let newDate {
                    displayedMonth = newDate
                }
            }
        }
    }

    private var calendarCard: some View {
        let days = generateDaysForMonth(displayedMonth)

        return VStack(spacing: 12) {
            HStack {
                Button {
                    moveMonth(by: -1)
                } label: {
                    Image(systemName: "chevron.left")
                        .foregroundStyle(PaperTheme.inkPrimary)
                        .padding(6)
                }

                Spacer()

                Text(displayedMonth.formatted(.dateTime.year().month(.wide)))
                    .font(.system(.headline, design: .serif, weight: .bold))
                    .foregroundStyle(PaperTheme.inkPrimary)

                Spacer()

                Button {
                    moveMonth(by: 1)
                } label: {
                    Image(systemName: "chevron.right")
                        .foregroundStyle(PaperTheme.inkPrimary)
                        .padding(6)
                }
            }

            LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: 7), spacing: 8) {
                ForEach(weekdays, id: \.self) { day in
                    Text(day)
                        .font(.caption2.bold())
                        .foregroundStyle(PaperTheme.inkSecondary)
                }

                ForEach(days.indices, id: \.self) { index in
                    if let day = days[index] {
                        let count = viewModel.entries(on: day).count
                        let isSelected = selectedDate.map { calendar.isDate($0, inSameDayAs: day) } ?? false
                        let isToday = calendar.isDateInToday(day)

                        Button {
                            selectedDate = day
                        } label: {
                            VStack(spacing: 3) {
                                Text("\(calendar.component(.day, from: day))")
                                    .font(.subheadline.weight(isSelected || isToday ? .bold : .regular))
                                    .foregroundStyle(
                                        isSelected ? .white : (isToday ? PaperTheme.accentTerracotta : PaperTheme.inkPrimary)
                                    )
                                Circle()
                                    .fill(count > 0 ? (isSelected ? Color.white : PaperTheme.accentTerracotta) : Color.clear)
                                    .frame(width: 5, height: 5)
                            }
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 6)
                            .background(
                                RoundedRectangle(cornerRadius: 10, style: .continuous)
                                    .fill(isSelected ? PaperTheme.accentTerracotta : (isToday ? PaperTheme.highlightYellow.opacity(0.6) : Color.clear))
                            )
                        }
                        .buttonStyle(.plain)
                    } else {
                        Color.clear.frame(height: 34)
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

    private func moveMonth(by offset: Int) {
        if let updated = calendar.date(byAdding: .month, value: offset, to: displayedMonth) {
            displayedMonth = updated
        }
    }

    private func generateDaysForMonth(_ month: Date) -> [Date?] {
        guard let monthInterval = calendar.dateInterval(of: .month, for: month),
              let firstWeekday = calendar.dateComponents([.weekday], from: monthInterval.start).weekday else {
            return []
        }

        let leadingEmptyDays = firstWeekday - 1
        var result: [Date?] = Array(repeating: nil, count: leadingEmptyDays)

        let range = calendar.range(of: .day, in: .month, for: month) ?? 1..<29
        for dayOffset in 0..<range.count {
            if let date = calendar.date(byAdding: .day, value: dayOffset, to: monthInterval.start) {
                result.append(date)
            }
        }
        return result
    }
}

// MARK: - 3. AI 사서 (옵시디언 마인드맵 분류 & 주제별 묶음)

private struct AILibrarianView: View {
    @ObservedObject var viewModel: PaperMindViewModel
    var onOpenMemo: (ThoughtMemo) -> Void
    @State private var viewMode: LibrarianMode = .mindMap
    @State private var selectedCategory: MemoCategory = .todo

    enum LibrarianMode: String, CaseIterable {
        case mindMap = "마인드맵"
        case themes = "주제별 묶음"
    }

    var body: some View {
        NavigationStack {
            ZStack {
                PaperTheme.background.ignoresSafeArea()

                ScrollView {
                    VStack(alignment: .leading, spacing: 16) {
                        VStack(alignment: .leading, spacing: 10) {
                            HStack {
                                Text("AI 사서의 메모 서가")
                                    .font(viewModel.systemFont(3, weight: .bold))
                                    .foregroundStyle(PaperTheme.inkPrimary)
                                Spacer()
                                Button {
                                    Task { await viewModel.runLibrarian() }
                                } label: {
                                    HStack(spacing: 4) {
                                        if viewModel.isClustering {
                                            ProgressView().scaleEffect(0.75)
                                        } else {
                                            Image(systemName: "sparkles")
                                        }
                                        Text(viewModel.isClustering ? "정리 중" : "AI 심화 정리")
                                    }
                                    .font(viewModel.systemFont(-2, weight: .bold))
                                    .padding(.horizontal, 10)
                                    .padding(.vertical, 6)
                                    .background(Capsule().fill(PaperTheme.accentTerracotta))
                                    .foregroundStyle(.white)
                                }
                                .disabled(viewModel.isClustering)
                            }

                            Text("적은 즉시 투두·체크리스트·아이디어·성찰·일기·잡생각 등으로 자동 정리됩니다. 노드를 눌러 내용을 확인하고 바로 해결해 보세요.")
                                .font(viewModel.systemFont(-1.5))
                                .foregroundStyle(PaperTheme.inkSecondary)

                            Picker("보기 방식", selection: $viewMode) {
                                ForEach(LibrarianMode.allCases, id: \.self) { mode in
                                    Text(mode.rawValue).tag(mode)
                                }
                            }
                            .pickerStyle(.segmented)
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

                        if let status = viewModel.librarianStatusMessage {
                            Text(status)
                                .font(viewModel.systemFont(-2))
                                .foregroundStyle(PaperTheme.inkSecondary)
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

                        if let error = viewModel.clusteringError {
                            Text(error)
                                .font(viewModel.systemFont(-2))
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

                        if viewMode == .mindMap {
                            ObsidianMindMapCard(
                                memos: viewModel.memos,
                                selectedCategory: $selectedCategory,
                                viewModel: viewModel
                            )

                            selectedCategoryDrawer
                        } else {
                            if viewModel.clusterGroups.isEmpty {
                                emptyCard(
                                    title: "아직 정리된 묶음이 없어요",
                                    subtitle: "오늘 피드에서 기록을 남기면 자동으로 주제별 묶음이 만들어집니다."
                                )
                            } else {
                                ForEach(viewModel.clusterGroups) { group in
                                    clusterCard(group)
                                }
                            }
                        }
                    }
                    .padding(16)
                }
            }
            .navigationTitle("AI 사서")
            .navigationBarTitleDisplayMode(.inline)
            .onAppear {
                if !viewModel.memos.contains(where: { $0.internalCategory == selectedCategory.rawValue }),
                   let firstActive = MemoCategory.allCases.first(where: { cat in
                       viewModel.memos.contains { $0.internalCategory == cat.rawValue }
                   }) {
                    selectedCategory = firstActive
                }
            }
        }
    }

    private var selectedCategoryDrawer: some View {
        let items = viewModel.memos
            .filter { $0.internalCategory == selectedCategory.rawValue }
            .sorted { $0.createdAt > $1.createdAt }

        return VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text(selectedCategory.rawValue)
                    .font(viewModel.systemFont(2.5, weight: .bold))
                    .foregroundStyle(PaperTheme.inkPrimary)
                Spacer()
                Text("\(items.count)개")
                    .font(viewModel.systemFont(-2.5, weight: .bold))
                    .padding(.horizontal, 8)
                    .padding(.vertical, 4)
                    .background(Capsule().fill(PaperTheme.highlightYellow))
                    .foregroundStyle(PaperTheme.inkPrimary)
            }

            if items.isEmpty {
                Text("이 분류에 담긴 기록이 아직 없어요.")
                    .font(viewModel.systemFont(-1))
                    .foregroundStyle(PaperTheme.inkSecondary)
                    .padding(.vertical, 8)
            } else {
                ForEach(items) { memo in
                    LibrarianInteractiveMemoRow(
                        memo: memo,
                        viewModel: viewModel,
                        onOpenMemo: { onOpenMemo(memo) }
                    )
                }
            }
        }
        .padding(14)
        .paperSheetSurface(cornerRadius: 16)
    }

    private func clusterCard(_ group: AIClusterGroup) -> some View {
        let matchedMemos = group.memoIDs.compactMap { id in
            viewModel.memos.first(where: { $0.id == id })
        }

        return VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text(group.themeTitle)
                    .font(viewModel.systemFont(2, weight: .bold))
                    .foregroundStyle(PaperTheme.inkPrimary)
                Spacer()
                if let tag = group.categoryTag {
                    Text(tag)
                        .font(viewModel.systemFont(-2.5, weight: .bold))
                        .padding(.horizontal, 7)
                        .padding(.vertical, 3)
                        .background(Capsule().fill(PaperTheme.background))
                        .foregroundStyle(PaperTheme.inkSecondary)
                }
                Text("\(matchedMemos.count)개")
                    .font(viewModel.systemFont(-2.5, weight: .bold))
                    .padding(.horizontal, 8)
                    .padding(.vertical, 4)
                    .background(Capsule().fill(PaperTheme.highlightYellow))
                    .foregroundStyle(PaperTheme.inkPrimary)
            }

            KoreanWrapText(
                text: group.summary,
                font: viewModel.systemUIFont(-0.5),
                color: UIColor(PaperTheme.inkSecondary)
            )

            Divider().overlay(PaperTheme.border)

            ForEach(matchedMemos) { memo in
                LibrarianInteractiveMemoRow(
                    memo: memo,
                    viewModel: viewModel,
                    onOpenMemo: { onOpenMemo(memo) }
                )
            }
        }
        .padding(14)
        .paperSheetSurface(cornerRadius: 16)
    }
}

// MARK: - AI 사서 내부 인터랙티브 메모 행 (바로 체크 & 해당 종이로 이동)

private struct LibrarianInteractiveMemoRow: View {
    let memo: ThoughtMemo
    @ObservedObject var viewModel: PaperMindViewModel
    var onOpenMemo: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Button {
                onOpenMemo()
            } label: {
                VStack(alignment: .leading, spacing: 4) {
                    HStack {
                        Text(KoreanDateFormatter.format(memo.createdAt))
                            .font(viewModel.systemFont(-3))
                            .foregroundStyle(PaperTheme.inkSecondary)
                        Spacer()
                        HStack(spacing: 3) {
                            Text("종이로 이동")
                            Image(systemName: "arrow.right")
                        }
                        .font(viewModel.systemFont(-3, weight: .bold))
                        .foregroundStyle(PaperTheme.accentTerracotta)
                    }

                    KoreanWrapText(
                        text: memo.content,
                        font: viewModel.writingUIFont(-0.5),
                        color: UIColor(PaperTheme.inkPrimary)
                    )
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)

            if !memo.checklistItems.isEmpty {
                VStack(alignment: .leading, spacing: 5) {
                    ForEach(memo.checklistItems) { item in
                        Button {
                            viewModel.toggleChecklistItem(memoID: memo.id, itemID: item.id)
                        } label: {
                            HStack(spacing: 8) {
                                Image(systemName: item.isCompleted ? "checkmark.circle.fill" : "circle")
                                    .font(.caption)
                                    .foregroundStyle(item.isCompleted ? PaperTheme.inkSecondary : PaperTheme.accentTerracotta)
                                KoreanWrapText(
                                    text: item.title,
                                    font: viewModel.systemUIFont(-1.5),
                                    color: UIColor(item.isCompleted ? PaperTheme.inkSecondary : PaperTheme.inkPrimary),
                                    isStrikethrough: item.isCompleted
                                )
                                Spacer(minLength: 0)
                            }
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.leading, 4)
            }
        }
        .padding(10)
        .background(
            RoundedRectangle(cornerRadius: 12, style: .continuous)
                .fill(PaperTheme.background.opacity(0.75))
        )
    }
}

// MARK: - 옵시디언 스타일 방사형 마인드맵 그래프

private struct ObsidianMindMapCard: View {
    let memos: [ThoughtMemo]
    @Binding var selectedCategory: MemoCategory
    @ObservedObject var viewModel: PaperMindViewModel

    private let categories = MemoCategory.allCases

    var body: some View {
        GeometryReader { geo in
            let width = geo.size.width
            let height = geo.size.height
            let center = CGPoint(x: width / 2, y: height / 2)
            let radiusX = width * 0.35
            let radiusY = height * 0.36

            ZStack {
                RoundedRectangle(cornerRadius: 20, style: .continuous)
                    .fill(Color(red: 0.125, green: 0.122, blue: 0.118))

                Canvas { context, size in
                    let step: CGFloat = 20
                    var x: CGFloat = step
                    while x < size.width {
                        var y: CGFloat = step
                        while y < size.height {
                            context.fill(
                                Path(ellipseIn: CGRect(x: x, y: y, width: 1.2, height: 1.2)),
                                with: .color(Color.white.opacity(0.08))
                            )
                            y += step
                        }
                        x += step
                    }

                    for (idx, category) in categories.enumerated() {
                        let pt = nodePosition(index: idx, total: categories.count, center: center, rx: radiusX, ry: radiusY)
                        let count = memos.filter { $0.internalCategory == category.rawValue }.count
                        let isSelected = category == selectedCategory
                        var edge = Path()
                        edge.move(to: center)
                        edge.addLine(to: pt)
                        context.stroke(
                            edge,
                            with: .color(
                                isSelected
                                ? PaperTheme.accentTerracotta.opacity(0.95)
                                : (count > 0 ? Color.white.opacity(0.28) : Color.white.opacity(0.09))
                            ),
                            lineWidth: isSelected ? 2.0 : 1.0
                        )
                    }
                }
                .allowsHitTesting(false)

                VStack(spacing: 2) {
                    Text("오늘 한 장")
                        .font(viewModel.systemFont(-2, weight: .bold))
                        .foregroundStyle(Color.white)
                    Text("\(memos.count)")
                        .font(viewModel.systemFont(-3, weight: .semibold))
                        .foregroundStyle(PaperTheme.highlightYellow)
                }
                .frame(width: 72, height: 72)
                .background(
                    Circle()
                        .fill(Color(red: 0.21, green: 0.19, blue: 0.17))
                        .overlay(Circle().stroke(PaperTheme.accentTerracotta, lineWidth: 2))
                )
                .shadow(color: PaperTheme.accentTerracotta.opacity(0.35), radius: 10)
                .position(center)

                ForEach(Array(categories.enumerated()), id: \.element) { idx, category in
                    let pt = nodePosition(index: idx, total: categories.count, center: center, rx: radiusX, ry: radiusY)
                    let count = memos.filter { $0.internalCategory == category.rawValue }.count
                    let isSelected = category == selectedCategory

                    Button {
                        withAnimation(.snappy) {
                            selectedCategory = category
                        }
                    } label: {
                        HStack(spacing: 4) {
                            Circle()
                                .fill(count > 0 ? (isSelected ? Color.white : PaperTheme.accentTerracotta) : Color.white.opacity(0.3))
                                .frame(width: 6, height: 6)
                            Text(category.rawValue)
                                .font(viewModel.systemFont(-2.5, weight: isSelected ? .bold : .medium))
                            if count > 0 {
                                Text("\(count)")
                                    .font(viewModel.systemFont(-3.5, weight: .bold))
                                    .opacity(0.85)
                            }
                        }
                        .padding(.horizontal, 10)
                        .padding(.vertical, 6)
                        .background(
                            Capsule()
                                .fill(
                                    isSelected
                                    ? PaperTheme.accentTerracotta
                                    : (count > 0 ? Color(red: 0.22, green: 0.21, blue: 0.20) : Color(red: 0.16, green: 0.155, blue: 0.15))
                                )
                                .overlay(
                                    Capsule()
                                        .stroke(isSelected ? PaperTheme.highlightYellow : Color.white.opacity(count > 0 ? 0.25 : 0.1), lineWidth: 1)
                                )
                        )
                        .foregroundStyle(count > 0 || isSelected ? Color.white : Color.white.opacity(0.45))
                    }
                    .buttonStyle(.plain)
                    .position(pt)
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
        }
        .frame(height: 300)
    }

    private func nodePosition(index: Int, total: Int, center: CGPoint, rx: CGFloat, ry: CGFloat) -> CGPoint {
        let angle = (Double(index) / Double(total)) * (2.0 * .pi) - (.pi / 2.0)
        return CGPoint(
            x: center.x + CGFloat(cos(angle)) * rx,
            y: center.y + CGFloat(sin(angle)) * ry
        )
    }
}

// MARK: - 4. 놓친 메모 (7일 침전)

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
                            Text("7일 이상 열어보지 않은 날의 종이들이 이곳에 조용히 가라앉아 있어요.")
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

                        if viewModel.dormantDaySheets.isEmpty {
                            emptyCard(
                                title: "가라앉은 종이가 없어요",
                                subtitle: "7일 이상 조회하지 않은 종이가 생기면 이곳에서 다시 만날 수 있어요."
                            )
                        } else {
                            ForEach(viewModel.dormantDaySheets, id: \.date) { sheet in
                                VStack(alignment: .leading, spacing: 10) {
                                    DailyPaperSheetCard(
                                        date: sheet.date,
                                        titleOverride: nil,
                                        entries: sheet.entries,
                                        viewModel: viewModel
                                    )
                                    Button {
                                        viewModel.touchDay(sheet.date)
                                    } label: {
                                        Label("이 날의 종이 다시 수면 위로 꺼내기", systemImage: "arrow.up.circle.fill")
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
            .navigationTitle("놓친 기록")
            .navigationBarTitleDisplayMode(.inline)
        }
    }
}

// MARK: - 5. 설정

private struct SettingsView: View {
    @ObservedObject var viewModel: PaperMindViewModel

    var body: some View {
        NavigationStack {
            Form {
                Section("글자체 & 크기 미리보기") {
                    VStack(alignment: .leading, spacing: 8) {
                        Text("오늘의 종이 · \(KoreanDateFormatter.format(Date()))")
                            .font(viewModel.systemFont(1, weight: .bold))
                            .foregroundStyle(PaperTheme.inkPrimary)
                        Text("이 종이에서 챙길 일 · 두부 사기")
                            .font(viewModel.systemFont(-0.5))
                            .foregroundStyle(PaperTheme.inkSecondary)
                        Divider().overlay(PaperTheme.border)
                        Text("오늘 적은 생각: 아무렇게나 적어도 AI 사서가 깔끔하게 정리해 줘서 마음이 편하다.")
                            .font(viewModel.writingFont())
                            .lineSpacing(3.5)
                            .foregroundStyle(PaperTheme.inkPrimary)
                    }
                    .padding(.vertical, 6)
                }

                Section("시스템 글자체 (메뉴 · 날짜 · 할 일)") {
                    NavigationLink {
                        FontPickerView(title: "시스템 글자체", selection: $viewModel.systemFontChoice)
                    } label: {
                        HStack {
                            Text("글자체")
                            Spacer()
                            Text(PaperTheme.displayName(for: viewModel.systemFontChoice))
                                .foregroundStyle(.secondary)
                                .lineLimit(1)
                        }
                    }

                    VStack(alignment: .leading, spacing: 6) {
                        HStack {
                            Text("글자 크기")
                            Spacer()
                            Text(String(format: "%.1fpt", viewModel.systemFontSize))
                                .foregroundStyle(PaperTheme.accentTerracotta)
                                .monospacedDigit()
                        }
                        Slider(value: $viewModel.systemFontSize, in: 11...20, step: 0.5)
                    }
                }

                Section("기록 글자체 (내가 적는 본문 · 입력창)") {
                    NavigationLink {
                        FontPickerView(title: "기록 글자체", selection: $viewModel.writingFontChoice)
                    } label: {
                        HStack {
                            Text("글자체")
                            Spacer()
                            Text(PaperTheme.displayName(for: viewModel.writingFontChoice))
                                .foregroundStyle(.secondary)
                                .lineLimit(1)
                        }
                    }

                    VStack(alignment: .leading, spacing: 6) {
                        HStack {
                            Text("글자 크기")
                            Spacer()
                            Text(String(format: "%.1fpt", viewModel.writingFontSize))
                                .foregroundStyle(PaperTheme.accentTerracotta)
                                .monospacedDigit()
                        }
                        Slider(value: $viewModel.writingFontSize, in: 11...22, step: 0.5)
                    }

                    Button("글꼴 설정 기본값으로 되돌리기") {
                        viewModel.resetTypography()
                    }
                }

                Section("Gemini AI 사서 설정") {
                    SecureField("GEMINI_API_KEY 입력", text: $viewModel.geminiAPIKey)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    Text("입력한 API Key는 App Group 공유 저장소에 보관됩니다. 미입력 시에도 로컬 AI 사서 분류가 동작합니다.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }

                Section("알림 & 위젯") {
                    Button("로컬 알림 권한 다시 요청하기") {
                        NotificationManager.shared.requestPermission()
                    }
                    LabeledContent("App Group", value: SharedStore.suiteName)
                    LabeledContent("저장된 생각 조각", value: "\(viewModel.memos.count)개")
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

// MARK: - iOS 전체 서체 선택 화면

private struct FontPickerView: View {
    let title: String
    @Binding var selection: String
    @Environment(\.dismiss) private var dismiss
    @State private var searchText: String = ""

    private var filteredAllFamilies: [String] {
        let all = PaperTheme.allIOSFontFamilies
        let query = searchText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !query.isEmpty else { return all }
        return all.filter { $0.localizedCaseInsensitiveContains(query) }
    }

    var body: some View {
        List {
            if searchText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                Section("시스템 기본 서체") {
                    ForEach(PaperTheme.FontPreset.allPresets, id: \.id) { preset in
                        fontRow(id: preset.id, label: preset.title)
                    }
                }

                if !PaperTheme.recommendedFontFamilies.isEmpty {
                    Section("추천 내장 서체") {
                        ForEach(PaperTheme.recommendedFontFamilies, id: \.self) { family in
                            fontRow(id: family, label: family)
                        }
                    }
                }
            }

            Section("iOS 제공 전체 서체 (\(filteredAllFamilies.count)종)") {
                ForEach(filteredAllFamilies, id: \.self) { family in
                    fontRow(id: family, label: family)
                }
            }
        }
        .searchable(text: $searchText, prompt: "글꼴 이름 검색 (예: Apple, Georgia, Avenir)")
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
    }

    private func fontRow(id: String, label: String) -> some View {
        Button {
            selection = id
            dismiss()
        } label: {
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(label)
                        .font(.subheadline)
                        .foregroundStyle(PaperTheme.inkPrimary)
                    Text("오늘의 생각 기록 Aa 가나다 123")
                        .font(PaperTheme.resolvedFont(choice: id, size: 14))
                        .foregroundStyle(PaperTheme.inkSecondary)
                }
                Spacer()
                if selection == id {
                    Image(systemName: "checkmark")
                        .font(.subheadline.bold())
                        .foregroundStyle(PaperTheme.accentTerracotta)
                }
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

// MARK: - 한글 어절 단위 줄바꿈 (글자 하나만 다음 줄로 떨어지는 현상 방지)

private struct KoreanWrapText: UIViewRepresentable {
    let text: String
    var font: UIFont = .preferredFont(forTextStyle: .body)
    var color: UIColor = UIColor(PaperTheme.inkPrimary)
    var isStrikethrough: Bool = false
    var lineSpacing: CGFloat = 3.0

    func makeUIView(context: Context) -> UILabel {
        let label = UILabel()
        label.numberOfLines = 0
        label.lineBreakMode = .byWordWrapping
        label.lineBreakStrategy = .hangulWordPriority
        label.isUserInteractionEnabled = false
        label.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        label.setContentHuggingPriority(.required, for: .vertical)
        return label
    }

    func updateUIView(_ uiView: UILabel, context: Context) {
        let paragraph = NSMutableParagraphStyle()
        paragraph.lineSpacing = lineSpacing
        paragraph.lineBreakMode = .byWordWrapping
        paragraph.lineBreakStrategy = .hangulWordPriority

        let attributes: [NSAttributedString.Key: Any] = [
            .font: font,
            .foregroundColor: color,
            .paragraphStyle: paragraph,
            .strikethroughStyle: isStrikethrough ? NSUnderlineStyle.single.rawValue : 0
        ]
        uiView.attributedText = NSAttributedString(string: text, attributes: attributes)
    }

    func sizeThatFits(_ proposal: ProposedViewSize, uiView: UILabel, context: Context) -> CGSize? {
        let proposedWidth = proposal.replacingUnspecifiedDimensions().width
        let targetWidth = proposedWidth > 0 ? proposedWidth : 320
        let size = uiView.sizeThatFits(CGSize(width: targetWidth, height: .greatestFiniteMagnitude))
        return CGSize(width: targetWidth, height: ceil(size.height))
    }
}

// MARK: - 공통 컴포넌트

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
