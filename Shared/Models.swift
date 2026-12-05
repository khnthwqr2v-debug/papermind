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

// AI 사서가 내부적으로 모든 글을 분류할 수 있는 전체 분류 체계
enum MemoCategory: String, CaseIterable, Codable {
    case todo = "투두리스트"
    case checklist = "체크리스트"
    case idea = "아이디어"
    case reflection = "성찰"
    case diary = "일기"
    case strayThought = "잡생각"
    case reference = "정보·기록"
    case relationship = "관계·약속"
}

struct ThoughtMemo: Identifiable, Codable, Equatable {
    var id: UUID = UUID()
    var content: String
    var createdAt: Date = Date()
    var lastViewedAt: Date = Date()
    var aiCategory: String = MemoCategory.strayThought.rawValue
    var internalCategory: String = MemoCategory.strayThought.rawValue
    var checklistItems: [ChecklistItem] = []
    
    var isToday: Bool {
        Calendar.current.isDateInToday(createdAt)
    }
    
    // 7일 이상 조회하지 않으면 하단 침전 대상
    var isDormant: Bool {
        let days = Calendar.current.dateComponents([.day], from: lastViewedAt, to: Date()).day ?? 0
        return days >= 7
    }

    init(
        id: UUID = UUID(),
        content: String,
        createdAt: Date = Date(),
        lastViewedAt: Date = Date(),
        aiCategory: String? = nil,
        internalCategory: String? = nil,
        checklistItems: [ChecklistItem] = []
    ) {
        self.id = id
        self.content = content
        self.createdAt = createdAt
        self.lastViewedAt = lastViewedAt
        let resolvedCategory = internalCategory ?? aiCategory ?? MemoClassifier.classify(content, checklists: checklistItems).rawValue
        self.aiCategory = aiCategory ?? resolvedCategory
        self.internalCategory = resolvedCategory
        self.checklistItems = checklistItems
    }

    enum CodingKeys: String, CodingKey {
        case id, content, createdAt, lastViewedAt, aiCategory, internalCategory, checklistItems
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decodeIfPresent(UUID.self, forKey: .id) ?? UUID()
        content = try container.decode(String.self, forKey: .content)
        createdAt = try container.decodeIfPresent(Date.self, forKey: .createdAt) ?? Date()
        lastViewedAt = try container.decodeIfPresent(Date.self, forKey: .lastViewedAt) ?? createdAt
        checklistItems = try container.decodeIfPresent([ChecklistItem].self, forKey: .checklistItems) ?? []
        let fallbackCat = MemoClassifier.classify(content, checklists: checklistItems).rawValue
        aiCategory = try container.decodeIfPresent(String.self, forKey: .aiCategory) ?? fallbackCat
        internalCategory = try container.decodeIfPresent(String.self, forKey: .internalCategory) ?? aiCategory
    }
}

struct ChecklistItem: Identifiable, Codable, Equatable {
    var id: UUID = UUID()
    var title: String
    var isCompleted: Bool = false
    var dueDate: Date = Calendar.current.date(byAdding: .day, value: 1, to: Date()) ?? Date()
}

// '~하기', '~사기', '~먹기', '~챙겨먹기' 등 할 일 패턴 자동 추출기
struct ActionParser {
    static let actionSuffixes = [
        // 기본 행동/동작 '~기' 패턴
        "하기", "해두기", "해보기", "사기", "사오기", "먹기", "챙겨먹기", "마시기",
        "챙기기", "보내기", "확인하기", "신청하기", "예약하기", "정리하기",
        "만들기", "쓰기", "적기", "읽기", "가기", "오기", "다녀오기", "들르기",
        "보기", "찾아보기", "알아보기", "물어보기", "살펴보기", "찾기", "받기",
        "내기", "넣기", "빼기", "두기", "놓기", "남기기", "고치기", "바꾸기",
        "씻기", "닦기", "치우기", "버리기", "빨기", "끄기", "켜기", "열기", "닫기",
        "주기", "갖다주기", "돌려주기", "찍기", "묻기", "말기",
        // 명사형/구어체 해야 할 일 패턴
        "확인", "신청", "예약", "정리", "주문", "결제", "이체", "송금",
        "연락", "전화", "준비", "제출", "반납", "검토", "체크", "구매", "구입",
        "청소", "운동", "산책",
        "해야함", "해야 함", "해야됨", "해야 됨", "해야해", "해야 해", "해야돼", "해야 돼",
        "해야지", "할 것", "할것", "할 일", "할일", "잊지 말기", "잊지말기", "까먹지 말기"
    ]

    private static let explicitPrefixes = ["todo:", "할일:", "할 일:", "- [ ]", "[ ]", "☐", "□"]
    private static let nonTodoNouns = Set(["일기", "이야기", "분위기", "향기", "용기", "고기", "딸기", "아기", "감기", "청소기", "세탁기", "선풍기", "비행기", "전화기", "사진기", "무기", "유기", "인기", "경기", "시기", "위기", "정기", "장기", "단기"])
    
    static func extractChecklists(from text: String) -> [ChecklistItem] {
        // 줄바꿈, 마침표, 느낌표, 물음표뿐 아니라 쉼표(,), 가운뎃점(·), 슬래시(/), 세미콜론(;)으로도 구절 분리
        let rawSegments = text
            .components(separatedBy: CharacterSet(charactersIn: "\n.!?,;·"))
            .map { cleanLeadingMarker($0) }
            .filter { !$0.isEmpty }
        
        var items: [ChecklistItem] = []
        var seenTitles = Set<String>()

        for segment in rawSegments {
            let trimmed = segment.trimmingCharacters(in: CharacterSet(charactersIn: "~… "))
            guard !trimmed.isEmpty, !seenTitles.contains(trimmed) else { continue }

            if isActionClause(trimmed) {
                seenTitles.insert(trimmed)
                items.append(ChecklistItem(title: trimmed))
            }
        }
        return items
    }

    private static func cleanLeadingMarker(_ raw: String) -> String {
        var s = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        for prefix in ["- [ ]", "[ ]", "☐", "□", "- ", "• ", "* "] {
            if s.hasPrefix(prefix) {
                s = String(s.dropFirst(prefix.count)).trimmingCharacters(in: .whitespacesAndNewlines)
            }
        }
        return s
    }

    private static let nonTodoPrefixes = ["아이디어:", "작은 아이디어:", "성찰:", "일기:", "감상:", "생각:", "느낌:", "영감:", "메모:"]

    private static func isActionClause(_ clause: String) -> Bool {
        let lower = clause.lowercased()
        if explicitPrefixes.contains(where: { lower.hasPrefix($0) }) {
            return true
        }
        if nonTodoPrefixes.contains(where: { clause.hasPrefix($0) }) {
            return false
        }
        if clause.contains("아이디어:") || clause.contains("작은 아이디어") {
            return false
        }

        // 문장/구절을 공백으로 쪼개 마지막 어절 확인
        let words = clause.components(separatedBy: .whitespaces).filter { !$0.isEmpty }
        let lastWord = words.last ?? clause
        if nonTodoNouns.contains(lastWord) {
            return false
        }

        // 등록된 모든 행동 접미사/어미와 매칭 (띄어쓰기 유무 무관하게 끝부분 검사)
        if actionSuffixes.contains(where: { suffix in
            clause.hasSuffix(suffix) || clause.contains(suffix + " ")
        }) {
            return true
        }

        // '챙겨 먹기', '집어 오기' 등 보조용언 '먹기/오기/가기/보기/주기/두기' 패턴 일반화
        let auxiliaryEndings = ["먹기", "마시기", "오기", "가기", "보기", "주기", "두기", "놓기", "내기", "넣기", "하기"]
        if auxiliaryEndings.contains(where: { lastWord.hasSuffix($0) && lastWord.count >= 2 }) {
            return true
        }

        return false
    }
}

// MARK: - 내부 자동 분류기 (AI 사서 호출 전에도 즉시 모든 메모 분류)

enum MemoClassifier {
    static func classify(_ text: String, checklists: [ChecklistItem]) -> MemoCategory {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        let lines = trimmed.components(separatedBy: .newlines).filter { !$0.trimmingCharacters(in: .whitespaces).isEmpty }

        // 1. 명시적 아이디어/성찰/일기 문맥은 할 일이나 체크리스트로 오분류하지 않음
        if trimmed.hasPrefix("아이디어") || trimmed.hasPrefix("작은 아이디어") || trimmed.contains("아이디어:") {
            return .idea
        }
        if checklists.isEmpty && containsAny(trimmed, keywords: ["성찰", "반성", "깨달", "느꼈", "돌아보", "다짐", "후회", "성장", "배웠", "의미"]) {
            return .reflection
        }

        // 2. 체크리스트: 준비물·점검 목록 또는 반복 루틴 (단순 '매일' 글귀가 아니라 실제 점검/항목 목록일 때만)
        let explicitListCues = ["체크리스트", "준비물", "챙길", "점검", "짐", "패킹", "외출 전", "자기 전", "- [ ]"]
        let routineCues = ["매일", "아침마다", "루틴"]
        let hasExplicitList = containsAny(trimmed, keywords: explicitListCues)
        let hasRoutineAction = !checklists.isEmpty && containsAny(trimmed, keywords: routineCues)
        let hasColonChecklist = trimmed.contains(":")
            && (trimmed.components(separatedBy: ",").count >= 2 || lines.count >= 2)
            && !containsAny(trimmed, keywords: ["아이디어", "성찰", "일기", "플레이리스트", "책", "노래"])

        if (hasExplicitList && (!checklists.isEmpty || hasColonChecklist)) || hasRoutineAction || hasColonChecklist || checklists.count >= 3 {
            return .checklist
        }

        // 3. 투두리스트: 완료하면 끝나는 단발성 실행 과제·마감 할 일
        if !checklists.isEmpty {
            return .todo
        }

        // 4. 비할일 영역 정밀 분류
        if containsAny(trimmed, keywords: ["아이디어", "기획", "만들면", "컨셉", "디자인", "기능", "서비스", "앱", "프로젝트", "영감", "떠오름"]) {
            return .idea
        }
        if containsAny(trimmed, keywords: ["성찰", "반성", "깨달", "느꼈", "돌아보", "다짐", "앞으로", "후회", "성장", "배웠", "의미"]) {
            return .reflection
        }
        if containsAny(trimmed, keywords: ["오늘", "기분", "행복", "피곤", "하루", "날씨", "아침", "저녁", "점심", "카페", "산책", "좋았다", "아쉬웠"]) {
            return .diary
        }
        if containsAny(trimmed, keywords: ["생신", "생일", "선물", "엄마", "아빠", "친구", "약속", "모임", "연락", "답장"]) {
            return .relationship
        }
        if containsAny(trimmed, keywords: ["책", "문장", "노래", "플레이리스트", "링크", "주소", "번호", "레시피", "비밀번호", "메모"]) {
            return .reference
        }
        return .strayThought
    }

    private static func containsAny(_ text: String, keywords: [String]) -> Bool {
        keywords.contains { text.localizedCaseInsensitiveContains($0) }
    }
}

// MARK: - 날짜 포맷터 (요일 괄호 표기: 12월 5일 (토))

enum KoreanDateFormatter {
    private static let monthDayFormatter: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "ko_KR")
        f.dateFormat = "M월 d일"
        return f
    }()

    private static let yearMonthDayFormatter: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "ko_KR")
        f.dateFormat = "yyyy년 M월 d일"
        return f
    }()

    private static let weekdayFormatter: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "ko_KR")
        f.dateFormat = "E"
        return f
    }()

    static func format(_ date: Date, includeYear: Bool = false) -> String {
        let base = includeYear ? yearMonthDayFormatter.string(from: date) : monthDayFormatter.string(from: date)
        let weekday = weekdayFormatter.string(from: date)
        return "\(base) (\(weekday))"
    }
}

// MARK: - 즉시 로컬 맞춤법 & 띄어쓰기 다듬기

enum KoreanSpellHelper {
    private static let replacements: [(String, String)] = [
        ("챙겨먹기", "챙겨 먹기"),
        ("사오 기", "사오기"),
        ("할수있", "할 수 있"),
        ("할수없", "할 수 없"),
        ("할수 ", "할 수 "),
        ("할꺼", "할 거"),
        ("될꺼", "될 거"),
        ("갈꺼", "갈 거"),
        ("볼꺼", "볼 거"),
        ("먹을꺼", "먹을 거"),
        ("안되 ", "안 돼 "),
        ("안돼요", "안 돼요"),
        ("안되요", "안 돼요"),
        ("됬", "됐"),
        ("몇일", "며칠"),
        ("어의없", "어이없"),
        ("금세", "금세"),
        ("금새", "금세"),
        ("오랜만에", "오랜만에"),
        ("오랫만에", "오랜만에"),
        ("어떻게 해", "어떻게 해"),
        ("어떡해 해야", "어떻게 해야"),
        ("왠지", "왠지"),
        ("웬지", "왠지"),
        ("틀림없이", "틀림없이"),
        ("부딪히", "부딪치"),
        ("바램", "바람")
    ]

    static func quickFix(_ text: String) -> String {
        let lines = text.components(separatedBy: .newlines).map { line -> String in
            var result = line.trimmingCharacters(in: .whitespaces)
            while result.contains("  ") {
                result = result.replacingOccurrences(of: "  ", with: " ")
            }
            for (wrong, right) in replacements {
                result = result.replacingOccurrences(of: wrong, with: right)
            }
            return result
        }
        return lines.joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
    }
}
