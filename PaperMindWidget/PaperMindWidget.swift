import WidgetKit
import SwiftUI

struct TodayEntry: TimelineEntry {
    let date: Date
    let todayMemos: [ThoughtMemo]
}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> TodayEntry {
        TodayEntry(date: Date(), todayMemos: [ThoughtMemo(content: "오늘 떠오른 아이디어를 여기에 기록합니다.")])
    }
    
    func getSnapshot(in context: Context, completion: @escaping (TodayEntry) -> Void) {
        let todays = SharedStore.load().filter { $0.isToday }
        completion(TodayEntry(date: Date(), todayMemos: todays))
    }
    
    func getTimeline(in context: Context, completion: @escaping (Timeline<TodayEntry>) -> Void) {
        let todays = SharedStore.load().filter { $0.isToday }
        let entry = TodayEntry(date: Date(), todayMemos: todays)
        // 자정에 자동 초기화되도록 다음 자정 갱신 예약
        let nextMidnight = Calendar.current.startOfDay(for: Date().addingTimeInterval(86400))
        completion(Timeline(entries: [entry], policy: .after(nextMidnight)))
    }
}

struct PaperMindWidgetEntryView: View {
    @Environment(\.widgetFamily) private var family
    var entry: Provider.Entry
    
    var body: some View {
        Group {
            if family == .accessoryRectangular {
                // 잠금화면 위젯: 프라이버시 보호 및 빠른 기록 유도를 위해 깔끔한 안내 문구만 표시
                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 4) {
                        Image(systemName: "pencil.and.outline")
                        Text("오늘 한 장")
                            .font(.caption2.bold())
                    }
                    Text("오늘의 생각을 기록해보세요!")
                        .font(.caption)
                        .lineLimit(2)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            } else {
                // 홈화면 위젯: 오늘 기록한 메모 미리보기 (자정 이후 새 종이일 때는 안내 문구)
                VStack(alignment: .leading, spacing: 4) {
                    HStack {
                        Image(systemName: "pencil.and.outline")
                        Text("오늘의 생각")
                            .font(.caption2.bold())
                    }
                    
                    if entry.todayMemos.isEmpty {
                        Text("오늘의 생각을 기록해보세요!")
                            .font(.caption2)
                            .opacity(0.85)
                    } else {
                        ForEach(entry.todayMemos.prefix(2)) { memo in
                            Text("• \(memo.content)")
                                .font(.caption2)
                                .lineLimit(1)
                        }
                    }
                }
            }
        }
        .containerBackground(for: .widget) { Color.clear }
        .widgetURL(URL(string: "papermind://compose"))
    }
}

@main
struct PaperMindWidget: Widget {
    let kind: String = "PaperMindWidget"
    
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: Provider()) { entry in
            PaperMindWidgetEntryView(entry: entry)
        }
        .configurationDisplayName("오늘의 생각 메모")
        .description("오늘 기록한 메모와 할 일을 잠금화면에서 계속 확인합니다.")
        .supportedFamilies([.accessoryRectangular, .systemMedium])
    }
}
