import Foundation
import SwiftUI
import WidgetKit

// 앱과 잠금화면 위젯이 데이터를 함께 읽고 쓰는 공유 저장소
enum SharedStore {
    static let suiteName = "group.com.papermind.app"
    static let memosKey = "saved_thought_memos_v1"
    
    static var defaults: UserDefaults {
        UserDefaults(suiteName: suiteName) ?? .standard
    }
    
    static func save(_ memos: [ThoughtMemo]) {
        if let encoded = try? JSONEncoder().encode(memos) {
            defaults.set(encoded, forKey: memosKey)
            WidgetCenter.shared.reloadAllTimelines() // 저장 즉시 잠금화면 위젯 갱신
        }
    }
    
    static func load() -> [ThoughtMemo] {
        guard let data = defaults.data(forKey: memosKey),
              let decoded = try? JSONDecoder().decode([ThoughtMemo].self, from: data) else {
            return []
        }
        return decoded
    }
}

struct ThoughtMemo: Identifiable, Codable, Equatable {
    var id: UUID = UUID()
    var content: String
    var createdAt: Date = Date()
    var lastViewedAt: Date = Date()
    var aiCategory: String = "미분류 생각"
    var checklistItems: [ChecklistItem] = []
    
    var isToday: Bool {
        Calendar.current.isDateInToday(createdAt)
    }
    
    // 7일 이상 조회하지 않으면 하단 침전 대상
    var isDormant: Bool {
        let days = Calendar.current.dateComponents([.day], from: lastViewedAt, to: Date()).day ?? 0
        return days >= 7
    }
}

struct ChecklistItem: Identifiable, Codable, Equatable {
    var id: UUID = UUID()
    var title: String
    var isCompleted: Bool = false
    var dueDate: Date = Calendar.current.date(byAdding: .day, value: 1, to: Date()) ?? Date()
}

// '~하기', '~사기' 등 할 일 패턴 자동 추출기
struct ActionParser {
    static let actionSuffixes = ["하기", "사기", "보내기", "확인", "신청", "예약", "정리", "만들기", "쓰기", "읽기", "가기", "해야함", "해야 됨", "할 것"]
    
    static func extractChecklists(from text: String) -> [ChecklistItem] {
        let sentences = text
            .components(separatedBy: CharacterSet(charactersIn: "\n.!?"))
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty }
        
        var items: [ChecklistItem] = []
        for sentence in sentences {
            if actionSuffixes.contains(where: { sentence.hasSuffix($0) || sentence.contains($0 + " ") }) {
                items.append(ChecklistItem(title: sentence))
            }
        }
        return items
    }
}
