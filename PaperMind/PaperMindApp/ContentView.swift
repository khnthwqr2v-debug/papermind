import SwiftUI

struct ContentView: View {
    @EnvironmentObject private var store: PaperMindStore
    @State private var selectedTab: AppTab = .today

    enum AppTab: Hashable {
        case today
        case clusters
        case forgotten
        case settings
    }

    var body: some View {
        TabView(selection: $selectedTab) {
            TodayFeedView()
                .tabItem {
                    Label("오늘 피드", systemImage: "note.text")
                }
                .tag(AppTab.today)

            AIClusterView()
                .tabItem {
                    Label("AI 주제 묶음", systemImage: "sparkles.rectangle.stack")
                }
                .tag(AppTab.clusters)

            ForgottenMemosView()
                .tabItem {
                    Label("잊힌 메모", systemImage: "clock.arrow.circlepath")
                }
                .tag(AppTab.forgotten)

            SettingsView()
                .tabItem {
                    Label("설정", systemImage: "gearshape")
                }
                .tag(AppTab.settings)
        }
        .tint(PaperTheme.accentTerracotta)
    }
}

// MARK: - 1. 오늘 피드

private struct TodayFeedView: View {
    @EnvironmentObject private var store: PaperMindStore
    @State private var draftText: String = ""
    @State private var manualTodoOverride: Bool? = nil
    @FocusState private var isComposerFocused: Bool

    private var detectedTodo: Bool {
        manualTodoOverride ?? TodoDetector.isTodoText(draftText)
    }

    var body: some View {
        NavigationStack {
            ZStack {
                RuledPaperBackground()

                ScrollView {
                    VStack(alignment: .leading, spacing: 18) {
                        headerBanner
                        composerCard

                        if !store.pendingTodos.isEmpty {
                            sectionHeader(
                                title: "미완료 '~하기'",
                                badge: "\(store.pendingTodos.count)개",
                                accent: PaperTheme.accentTerracotta
                            )
                            ForEach(store.pendingTodos) { item in
                                MemoRowCard(item: item)
                            }
                        }

                        sectionHeader(
                            title: "오늘의 메모",
                            badge: "\(store.todayMemos.count)개",
                            accent: PaperTheme.accentSage
                        )

                        if store.todayMemos.isEmpty {
                            emptyPaperNote(
                                title: "오늘 적힌 메모가 아직 없어요",
                                subtitle: "위 메모지에 스쳐 지나간 생각이나 '~하기' 할 일을 가볍게 남겨보세요."
                            )
                        } else {
                            ForEach(store.todayMemos) { item in
                                MemoRowCard(item: item)
                            }
                        }
                    }
                    .padding(.horizontal, 16)
                    .padding(.vertical, 12)
                }
            }
            .navigationTitle("PaperMind")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItemGroup(placement: .keyboard) {
                    Spacer()
                    Button("완료") {
                        isComposerFocused = false
                    }
                }
            }
        }
    }

    private var headerBanner: some View {
        HStack(alignment: .center) {
            VStack(alignment: .leading, spacing: 4) {
                Text(Date.now.formatted(.dateTime.month(.wide).day().weekday(.wide)))
                    .font(PaperTheme.caption(12))
                    .foregroundStyle(PaperTheme.inkSecondary)
                Text("오늘의 종이 메모")
                    .font(PaperTheme.displayTitle(24))
                    .foregroundStyle(PaperTheme.inkPrimary)
            }
            Spacer()
            VStack(alignment: .trailing, spacing: 2) {
                Text("미완료")
                    .font(PaperTheme.tag(11))
                    .foregroundStyle(PaperTheme.inkSecondary)
                Text("\(store.pendingTodos.count)")
                    .font(PaperTheme.displayTitle(22))
                    .foregroundStyle(PaperTheme.accentTerracotta)
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 8)
            .paperCard(backgroundColor: PaperTheme.cardSecondary, cornerRadius: 12)
        }
    }

    private var composerCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("빠른 메모")
                    .font(PaperTheme.headline(15))
                    .foregroundStyle(PaperTheme.inkPrimary)
                Spacer()
                Button {
                    manualTodoOverride = !detectedTodo
                } label: {
                    HStack(spacing: 4) {
                        Image(systemName: detectedTodo ? "checkmark.circle.fill" : "circle")
                        Text(detectedTodo ? "'~하기' 할 일 감지됨" : "일반 메모")
                    }
                    .font(PaperTheme.tag(11))
                    .padding(.horizontal, 9)
                    .padding(.vertical, 5)
                    .background(
                        Capsule()
                            .fill(detectedTodo ? PaperTheme.highlightYellow : PaperTheme.cardSecondary)
                    )
                    .foregroundStyle(detectedTodo ? PaperTheme.inkPrimary : PaperTheme.inkSecondary)
                }
                .buttonStyle(.plain)
            }

            TextField("예: 저녁에 우유 사오기, 책 문장 기록...", text: $draftText, axis: .vertical)
                .font(PaperTheme.body(15))
                .foregroundStyle(PaperTheme.inkPrimary)
                .lineLimit(2...5)
                .focused($isComposerFocused)

            HStack {
                Text("문장 끝에 '~하기'를 붙이면 자동으로 할 일로 분류돼요")
                    .font(PaperTheme.caption(11))
                    .foregroundStyle(PaperTheme.inkMuted)
                Spacer()
                Button {
                    submitMemo()
                } label: {
                    Label("붙이기", systemImage: "pin.fill")
                        .font(PaperTheme.caption(13))
                        .padding(.horizontal, 14)
                        .padding(.vertical, 8)
                        .background(Capsule().fill(PaperTheme.accentTerracotta))
                        .foregroundStyle(Color.white)
                }
                .disabled(draftText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }
        }
        .padding(14)
        .paperCard()
    }

    private func submitMemo() {
        let added = store.addMemo(draftText, forceTodo: manualTodoOverride)
        if added != nil {
            draftText = ""
            manualTodoOverride = nil
            isComposerFocused = false
            Task {
                await NotificationManager.shared.scheduleReminders(
                    for: store.pendingTodos,
                    hour: store.reminderHour,
                    minute: store.reminderMinute
                )
            }
        }
    }
}

// MARK: - 2. AI 주제 묶음

private struct AIClusterView: View {
    @EnvironmentObject private var store: PaperMindStore
    @State private var isClustering = false
    @State private var statusMessage: String?
    @State private var errorMessage: String?

    var body: some View {
        NavigationStack {
            ZStack {
                RuledPaperBackground()

                ScrollView {
                    VStack(alignment: .leading, spacing: 16) {
                        actionHeader

                        if let statusMessage {
                            Text(statusMessage)
                                .font(PaperTheme.caption(12))
                                .foregroundStyle(PaperTheme.accentSage)
                                .padding(.horizontal, 12)
                                .padding(.vertical, 8)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .paperCard(backgroundColor: PaperTheme.cardSecondary, cornerRadius: 12)
                        }

                        if let errorMessage {
                            Text(errorMessage)
                                .font(PaperTheme.caption(12))
                                .foregroundStyle(PaperTheme.accentTerracotta)
                                .padding(.horizontal, 12)
                                .padding(.vertical, 8)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .paperCard(backgroundColor: PaperTheme.cardSecondary, cornerRadius: 12)
                        }

                        if store.clusters.isEmpty {
                            emptyPaperNote(
                                title: "아직 AI 주제 묶음이 없어요",
                                subtitle: "상단의 'AI로 메모 묶기' 버튼을 누르면 흩어진 메모들을 비슷한 주제별로 정리해 드려요."
                            )
                        } else {
                            ForEach(store.clusters) { cluster in
                                ClusterCard(cluster: cluster)
                            }
                        }
                    }
                    .padding(.horizontal, 16)
                    .padding(.vertical, 12)
                }
            }
            .navigationTitle("AI 주제 묶음")
            .navigationBarTitleDisplayMode(.inline)
        }
    }

    private var actionHeader: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("흩어진 메모를 맥락으로 묶어보세요")
                .font(PaperTheme.headline(17))
                .foregroundStyle(PaperTheme.inkPrimary)
            Text("총 \(store.memos.count)개의 메모를 분석해 주제별 카드와 요약을 만듭니다.")
                .font(PaperTheme.caption(12))
                .foregroundStyle(PaperTheme.inkSecondary)

            Button {
                Task { await runClustering() }
            } label: {
                HStack {
                    if isClustering {
                        ProgressView()
                            .tint(.white)
                    } else {
                        Image(systemName: "sparkles")
                    }
                    Text(isClustering ? "분석하는 중..." : "AI로 메모 묶기")
                        .font(PaperTheme.caption(14))
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 11)
                .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(PaperTheme.accentTerracotta))
                .foregroundStyle(Color.white)
            }
            .disabled(isClustering || store.memos.isEmpty)
        }
        .padding(14)
        .paperCard()
    }

    @MainActor
    private func runClustering() async {
        isClustering = true
        errorMessage = nil
        statusMessage = nil

        do {
            let result = try await GeminiClusteringService.shared.clusterMemos(
                store.memos,
                apiKey: store.geminiAPIKey
            )
            store.saveClusters(result.clusters)
            statusMessage = result.usedFallback
                ? "Gemini API 키가 설정되지 않아 로컬 키워드 엔진으로 \(result.clusters.count)개 주제를 묶었어요."
                : "Gemini AI가 \(result.clusters.count)개의 주제로 메모를 정리했어요."
        } catch {
            // API 호출 실패 시 로컬 폴백 결과도 함께 제공
            let fallback = GeminiClusteringService.shared.fallbackCluster(memos: store.memos)
            store.saveClusters(fallback)
            errorMessage = "\(error.localizedDescription) (임시로 로컬 주제 묶음을 표시합니다.)"
        }

        isClustering = false
    }
}

private struct ClusterCard: View {
    @EnvironmentObject private var store: PaperMindStore
    let cluster: MemoCluster

    private var clusterMemos: [MemoItem] {
        cluster.memoIDs.compactMap { id in
            store.memos.first(where: { $0.id == id })
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text(cluster.topic)
                    .font(PaperTheme.headline(17))
                    .foregroundStyle(PaperTheme.inkPrimary)
                Spacer()
                Text("\(clusterMemos.count)개")
                    .font(PaperTheme.tag(11))
                    .padding(.horizontal, 8)
                    .padding(.vertical, 4)
                    .background(Capsule().fill(PaperTheme.highlightYellow))
                    .foregroundStyle(PaperTheme.inkPrimary)
            }

            Text(cluster.summary)
                .font(PaperTheme.body(14))
                .foregroundStyle(PaperTheme.inkSecondary)

            Divider()
                .overlay(PaperTheme.cardBorder)

            VStack(alignment: .leading, spacing: 8) {
                ForEach(clusterMemos) { memo in
                    HStack(alignment: .top, spacing: 8) {
                        Image(systemName: memo.isTodo ? (memo.isCompleted ? "checkmark.circle.fill" : "circle") : "doc.text")
                            .font(.system(size: 13))
                            .foregroundStyle(memo.isTodo ? PaperTheme.accentTerracotta : PaperTheme.inkMuted)
                            .padding(.top, 2)
                        Text(memo.content)
                            .font(PaperTheme.body(14))
                            .foregroundStyle(PaperTheme.inkPrimary)
                            .strikethrough(memo.isCompleted)
                    }
                }
            }
        }
        .padding(14)
        .paperCard()
    }
}

// MARK: - 3. 잊힌 메모 회상

private struct ForgottenMemosView: View {
    @EnvironmentObject private var store: PaperMindStore

    var body: some View {
        NavigationStack {
            ZStack {
                RuledPaperBackground()

                ScrollView {
                    VStack(alignment: .leading, spacing: 16) {
                        VStack(alignment: .leading, spacing: 6) {
                            Text("잠시 잊고 있던 메모")
                                .font(PaperTheme.displayTitle(22))
                                .foregroundStyle(PaperTheme.inkPrimary)
                            Text("작성한 지 3일 이상 지났지만 아직 완료되지 않았거나 다시 꺼내볼 만한 메모들입니다.")
                                .font(PaperTheme.caption(12))
                                .foregroundStyle(PaperTheme.inkSecondary)
                        }
                        .padding(14)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .paperCard(backgroundColor: PaperTheme.cardSecondary)

                        if store.forgottenMemos.isEmpty {
                            emptyPaperNote(
                                title: "잊힌 메모가 없어요",
                                subtitle: "오래된 미완료 메모가 생기면 이곳에서 조용히 다시 알려드릴게요."
                            )
                        } else {
                            ForEach(store.forgottenMemos) { memo in
                                ForgottenMemoCard(memo: memo)
                            }
                        }
                    }
                    .padding(.horizontal, 16)
                    .padding(.vertical, 12)
                }
            }
            .navigationTitle("잊힌 메모 회상")
            .navigationBarTitleDisplayMode(.inline)
        }
    }
}

private struct ForgottenMemoCard: View {
    @EnvironmentObject private var store: PaperMindStore
    let memo: MemoItem

    private var daysAgo: Int {
        Calendar.current.dateComponents([.day], from: memo.createdAt, to: Date()).day ?? 0
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Label("\(daysAgo)일 전 메모", systemImage: "hourglass")
                    .font(PaperTheme.tag(11))
                    .foregroundStyle(PaperTheme.accentAmber)
                Spacer()
                Text(memo.createdAt.formatted(date: .abbreviated, time: .omitted))
                    .font(PaperTheme.caption(11))
                    .foregroundStyle(PaperTheme.inkMuted)
            }

            Text(memo.content)
                .font(PaperTheme.body(15))
                .foregroundStyle(PaperTheme.inkPrimary)

            HStack(spacing: 10) {
                Button {
                    store.bringMemoToToday(memo.id)
                } label: {
                    Label("오늘로 끌어오기", systemImage: "arrow.uturn.up")
                        .font(PaperTheme.caption(12))
                        .padding(.horizontal, 10)
                        .padding(.vertical, 6)
                        .background(Capsule().fill(PaperTheme.cardSecondary))
                        .foregroundStyle(PaperTheme.inkPrimary)
                }
                .buttonStyle(.plain)

                if memo.isTodo {
                    Button {
                        store.toggleTodo(memo.id)
                    } label: {
                        Label("완료 처리", systemImage: "checkmark")
                            .font(PaperTheme.caption(12))
                            .padding(.horizontal, 10)
                            .padding(.vertical, 6)
                            .background(Capsule().fill(PaperTheme.accentSage))
                            .foregroundStyle(Color.white)
                    }
                    .buttonStyle(.plain)
                }

                Spacer()

                Button(role: .destructive) {
                    store.deleteMemo(memo.id)
                } label: {
                    Image(systemName: "trash")
                        .font(.system(size: 13))
                        .foregroundStyle(PaperTheme.inkMuted)
                }
                .buttonStyle(.plain)
            }
        }
        .padding(14)
        .paperCard()
    }
}

// MARK: - 4. 설정

private struct SettingsView: View {
    @EnvironmentObject private var store: PaperMindStore
    @State private var reminderTime: Date = Date()
    @State private var testFeedback: String?

    var body: some View {
        NavigationStack {
            Form {
                Section("Gemini AI 설정") {
                    SecureField("Gemini API Key 입력", text: $store.geminiAPIKey)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    Text("API 키가 없어도 로컬 키워드 기반으로 메모 묶기 테스트가 가능합니다.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }

                Section("'~하기' 리마인드 알림") {
                    DatePicker("매일 알림 시각", selection: $reminderTime, displayedComponents: .hourAndMinute)
                        .onChange(of: reminderTime) { _, newValue in
                            let comps = Calendar.current.dateComponents([.hour, .minute], from: newValue)
                            store.reminderHour = comps.hour ?? 20
                            store.reminderMinute = comps.minute ?? 0
                            Task {
                                await NotificationManager.shared.scheduleReminders(
                                    for: store.pendingTodos,
                                    hour: store.reminderHour,
                                    minute: store.reminderMinute
                                )
                            }
                        }

                    Button("5초 뒤 테스트 알림 보내기") {
                        Task {
                            let ok = await NotificationManager.shared.scheduleTestNotification(for: store.pendingTodos)
                            testFeedback = ok
                                ? "5초 뒤에 알림이 울립니다. 앱을 백그라운드로 내려 확인해 보세요."
                                : "알림 권한이 허용되지 않았습니다. iOS 설정에서 알림을 허용해 주세요."
                        }
                    }

                    if let testFeedback {
                        Text(testFeedback)
                            .font(.caption)
                            .foregroundStyle(PaperTheme.accentTerracotta)
                    }
                }

                Section("App Group 및 위젯") {
                    LabeledContent("공유 그룹 ID", value: AppGroupConfig.suiteName)
                    LabeledContent("전체 메모", value: "\(store.memos.count)개")
                    LabeledContent("미완료 '~하기'", value: "\(store.pendingTodos.count)개")
                }

                Section("샘플 데이터") {
                    Button("샘플 메모 다시 채우기") {
                        store.resetWithSampleData()
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .background(PaperTheme.background)
            .navigationTitle("설정")
            .navigationBarTitleDisplayMode(.inline)
            .onAppear {
                var comps = DateComponents()
                comps.hour = store.reminderHour
                comps.minute = store.reminderMinute
                reminderTime = Calendar.current.date(from: comps) ?? Date()
            }
        }
    }
}

// MARK: - 공통 컴포넌트

private struct MemoRowCard: View {
    @EnvironmentObject private var store: PaperMindStore
    let item: MemoItem

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            if item.isTodo {
                Button {
                    withAnimation(.snappy) {
                        store.toggleTodo(item.id)
                    }
                    Task {
                        await NotificationManager.shared.scheduleReminders(
                            for: store.pendingTodos,
                            hour: store.reminderHour,
                            minute: store.reminderMinute
                        )
                    }
                } label: {
                    Image(systemName: item.isCompleted ? "checkmark.circle.fill" : "circle")
                        .font(.system(size: 20))
                        .foregroundStyle(item.isCompleted ? PaperTheme.accentSage : PaperTheme.accentTerracotta)
                }
                .buttonStyle(.plain)
                .padding(.top, 1)
            } else {
                Image(systemName: "quote.opening")
                    .font(.system(size: 14))
                    .foregroundStyle(PaperTheme.inkMuted)
                    .padding(.top, 3)
                    .frame(width: 22)
            }

            VStack(alignment: .leading, spacing: 6) {
                Text(item.content)
                    .font(PaperTheme.body(15))
                    .foregroundStyle(item.isCompleted ? PaperTheme.inkMuted : PaperTheme.inkPrimary)
                    .strikethrough(item.isCompleted)

                HStack(spacing: 8) {
                    Text(item.createdAt.formatted(date: .omitted, time: .shortened))
                        .font(PaperTheme.caption(11))
                        .foregroundStyle(PaperTheme.inkMuted)

                    if item.isTodo {
                        Text("~하기")
                            .font(PaperTheme.tag(10))
                            .padding(.horizontal, 6)
                            .padding(.vertical, 2)
                            .background(Capsule().fill(PaperTheme.highlightYellow))
                            .foregroundStyle(PaperTheme.inkPrimary)
                    }

                    if let topic = item.clusterTopic {
                        Text(topic)
                            .font(PaperTheme.tag(10))
                            .padding(.horizontal, 6)
                            .padding(.vertical, 2)
                            .background(Capsule().fill(PaperTheme.cardSecondary))
                            .foregroundStyle(PaperTheme.inkSecondary)
                    }
                }
            }

            Spacer()

            Menu {
                Button(item.isTodo ? "일반 메모로 전환" : "'~하기' 할 일로 전환") {
                    store.convertToTodo(item.id, isTodo: !item.isTodo)
                }
                Button("삭제", role: .destructive) {
                    store.deleteMemo(item.id)
                }
            } label: {
                Image(systemName: "ellipsis")
                    .foregroundStyle(PaperTheme.inkMuted)
                    .padding(6)
            }
        }
        .padding(14)
        .paperCard()
    }
}

private func sectionHeader(title: String, badge: String, accent: Color) -> some View {
    HStack {
        Text(title)
            .font(PaperTheme.headline(16))
            .foregroundStyle(PaperTheme.inkPrimary)
        Text(badge)
            .font(PaperTheme.tag(11))
            .padding(.horizontal, 8)
            .padding(.vertical, 3)
            .background(Capsule().fill(accent.opacity(0.15)))
            .foregroundStyle(accent)
        Spacer()
    }
    .padding(.top, 4)
}

private func emptyPaperNote(title: String, subtitle: String) -> some View {
    VStack(spacing: 6) {
        Text(title)
            .font(PaperTheme.headline(15))
            .foregroundStyle(PaperTheme.inkPrimary)
        Text(subtitle)
            .font(PaperTheme.caption(12))
            .foregroundStyle(PaperTheme.inkSecondary)
            .multilineTextAlignment(.center)
    }
    .frame(maxWidth: .infinity)
    .padding(20)
    .paperCard(backgroundColor: PaperTheme.cardSecondary)
}
