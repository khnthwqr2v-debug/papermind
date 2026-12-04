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
    var entry: Provider.Entry
    
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack {
                Image(systemName: "pencil.and.outline")
                Text("오늘의 생각 (\(entry.todayMemos.count))")
                    .font(.caption2.bold())
            }
            
            if entry.todayMemos.isEmpty {
                Text("아직 오늘 적은 메모가 없어요. 터치해서 기록하기")
                    .font(.caption2)
                    .opacity(0.8)
            } else {
                ForEach(entry.todayMemos.prefix(2)) { memo in
                    Text("• \(memo.content)")
                        .font(.caption2)
                        .lineLimit(1)
                }
            }
        }
        .containerBackground(for: .widget) { Color.clear }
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
