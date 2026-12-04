import SwiftUI
import WidgetKit

// MARK: - Timeline Entry & Provider

struct PaperMindEntry: TimelineEntry {
    let date: Date
    let pendingTodos: [MemoItem]
    let todayMemos: [MemoItem]

    static var placeholder: PaperMindEntry {
        PaperMindEntry(
            date: Date(),
            pendingTodos: [
                MemoItem(content: "저녁 장보면서 두부 사오기", isTodo: true),
                MemoItem(content: "치과 정기검진 예약하기", isTodo: true)
            ],
            todayMemos: [
                MemoItem(content: "오늘 떠오른 아이디어를 종이 메모지에 적기", isTodo: true)
            ]
        )
    }
}

struct PaperMindProvider: TimelineProvider {
    func placeholder(in context: Context) -> PaperMindEntry {
        .placeholder
    }

    func getSnapshot(in context: Context, completion: @escaping (PaperMindEntry) -> Void) {
        completion(loadEntry())
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<PaperMindEntry>) -> Void) {
        let entry = loadEntry()
        let nextUpdate = Calendar.current.date(byAdding: .minute, value: 30, to: Date()) ?? Date().addingTimeInterval(1800)
        let timeline = Timeline(entries: [entry], policy: .after(nextUpdate))
        completion(timeline)
    }

    private func loadEntry() -> PaperMindEntry {
        let store = PaperMindStore(userDefaults: UserDefaults(suiteName: AppGroupConfig.suiteName))
        return PaperMindEntry(
            date: Date(),
            pendingTodos: store.pendingTodos,
            todayMemos: store.todayMemos
        )
    }
}

// MARK: - Widget View

struct PaperMindWidgetEntryView: View {
    @Environment(\.widgetFamily) private var family
    var entry: PaperMindEntry

    var body: some View {
        switch family {
        case .accessoryRectangular:
            lockScreenRectangularView
        case .accessoryCircular:
            lockScreenCircularView
        case .accessoryInline:
            lockScreenInlineView
        case .systemSmall:
            homeSmallView
        default:
            homeMediumView
        }
    }

    // MARK: - 잠금화면 위젯 뷰

    private var lockScreenRectangularView: some View {
        VStack(alignment: .leading, spacing: 3) {
            HStack(spacing: 4) {
                Image(systemName: "note.text")
                    .font(.system(size: 11, weight: .semibold))
                Text("오늘의 할 일 \(entry.pendingTodos.count)")
                    .font(.system(size: 12, weight: .bold))
            }

            if entry.pendingTodos.isEmpty && entry.todayMemos.isEmpty {
                Text("오늘 적은 메모가 없어요")
                    .font(.system(size: 11))
                    .foregroundStyle(.secondary)
            } else {
                let items = Array((entry.pendingTodos.isEmpty ? entry.todayMemos : entry.pendingTodos).prefix(2))
                ForEach(items) { item in
                    HStack(spacing: 4) {
                        Text(item.isTodo ? "○" : "•")
                            .font(.system(size: 10))
                        Text(item.content)
                            .font(.system(size: 11))
                            .lineLimit(1)
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }

    private var lockScreenCircularView: some View {
        ZStack {
            AccessoryWidgetBackground()
            VStack(spacing: 1) {
                Image(systemName: "checklist")
                    .font(.system(size: 13, weight: .semibold))
                Text("\(entry.pendingTodos.count)")
                    .font(.system(size: 15, weight: .bold, design: .rounded))
            }
        }
    }

    private var lockScreenInlineView: some View {
        if let firstTodo = entry.pendingTodos.first {
            Label("\(firstTodo.content) 외 \(max(0, entry.pendingTodos.count - 1))건", systemImage: "note.text")
        } else {
            Label("오늘 메모 \(entry.todayMemos.count)개", systemImage: "note.text")
        }
    }

    // MARK: - 홈화면 위젯 뷰

    private var homeSmallView: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text("PaperMind")
                    .font(PaperTheme.headline(13))
                    .foregroundStyle(PaperTheme.inkPrimary)
                Spacer()
                Text("\(entry.pendingTodos.count)")
                    .font(PaperTheme.tag(11))
                    .padding(.horizontal, 6)
                    .padding(.vertical, 2)
                    .background(Capsule().fill(PaperTheme.highlightYellow))
                    .foregroundStyle(PaperTheme.inkPrimary)
            }

            if let first = entry.pendingTodos.first ?? entry.todayMemos.first {
                Text(first.content)
                    .font(PaperTheme.body(13))
                    .foregroundStyle(PaperTheme.inkPrimary)
                    .lineLimit(4)
            } else {
                Text("오늘의 첫 메모를 남겨보세요.")
                    .font(PaperTheme.caption(12))
                    .foregroundStyle(PaperTheme.inkSecondary)
            }

            Spacer(minLength: 0)

            Text(entry.pendingTodos.isEmpty ? "오늘 메모 \(entry.todayMemos.count)개" : "미완료 '~하기' \(entry.pendingTodos.count)개")
                .font(PaperTheme.caption(10))
                .foregroundStyle(PaperTheme.accentTerracotta)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }

    private var homeMediumView: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Label("오늘의 메모 & '~하기'", systemImage: "note.text")
                    .font(PaperTheme.headline(14))
                    .foregroundStyle(PaperTheme.inkPrimary)
                Spacer()
                Text("할 일 \(entry.pendingTodos.count)개")
                    .font(PaperTheme.tag(11))
                    .padding(.horizontal, 8)
                    .padding(.vertical, 3)
                    .background(Capsule().fill(PaperTheme.highlightYellow))
                    .foregroundStyle(PaperTheme.inkPrimary)
            }

            let items = Array((entry.pendingTodos.isEmpty ? entry.todayMemos : entry.pendingTodos).prefix(3))
            if items.isEmpty {
                Spacer()
                Text("오늘 적힌 메모가 아직 없습니다.")
                    .font(PaperTheme.caption(12))
                    .foregroundStyle(PaperTheme.inkSecondary)
                Spacer()
            } else {
                ForEach(items) { item in
                    HStack(spacing: 6) {
                        Image(systemName: item.isTodo ? "circle" : "quote.opening")
                            .font(.system(size: 11))
                            .foregroundStyle(item.isTodo ? PaperTheme.accentTerracotta : PaperTheme.inkMuted)
                        Text(item.content)
                            .font(PaperTheme.body(13))
                            .foregroundStyle(PaperTheme.inkPrimary)
                            .lineLimit(1)
                    }
                }
            }

            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }
}

// MARK: - Widget Configuration

@main
struct PaperMindWidget: Widget {
    let kind: String = AppGroupConfig.widgetKind

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: PaperMindProvider()) { entry in
            PaperMindWidgetEntryView(entry: entry)
                .containerBackground(for: .widget) {
                    PaperTheme.background
                }
        }
        .configurationDisplayName("PaperMind 오늘 메모")
        .description("오늘 적은 메모와 미완료 '~하기' 할 일을 잠금화면과 홈화면에서 바로 확인하세요.")
        .supportedFamilies([
            .accessoryRectangular,
            .accessoryCircular,
            .accessoryInline,
            .systemSmall,
            .systemMedium
        ])
    }
}
