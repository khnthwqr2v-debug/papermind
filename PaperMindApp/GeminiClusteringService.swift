import Foundation

struct AIClusterGroup: Identifiable, Codable {
    var id: UUID = UUID()
    var themeTitle: String
    var summary: String
    var categoryTag: String?
    var memoIDs: [UUID]

    enum CodingKeys: String, CodingKey {
        case themeTitle
        case summary
        case categoryTag
        case memoIDs
    }
}

struct LibrarianMemoClassification: Codable {
    var memoID: UUID
    var category: String
}

struct LibrarianResult {
    var groups: [AIClusterGroup]
    var classifications: [UUID: String]
    var usedLocalLibrarian: Bool
}

private struct LibrarianAPIResponseDTO: Decodable {
    let groups: [AIClusterGroup]
    let classifications: [LibrarianMemoClassification]?
}

class GeminiClusteringService {
    private var apiKey: String {
        SharedStore.defaults.string(forKey: "GEMINI_API_KEY") ?? ""
    }

    func clusterMemos(_ memos: [ThoughtMemo]) async throws -> [AIClusterGroup] {
        let result = try await organizeLibrary(memos)
        return result.groups
    }

    /// AI 사서: 모든 메모를 (1) 내부 분류 체계(투두리스트/체크리스트/아이디어/성찰/일기/잡생각/정보·기록/관계·약속)로 분류하고,
    /// (2) 맥락이 비슷한 메모끼리 주제 그룹으로 묶어 요약합니다.
    func organizeLibrary(_ memos: [ThoughtMemo]) async throws -> LibrarianResult {
        guard !memos.isEmpty else {
            return LibrarianResult(groups: [], classifications: [:], usedLocalLibrarian: true)
        }

        let trimmedKey = apiKey.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmedKey.isEmpty else {
            return organizeLocally(memos)
        }

        let categoryList = MemoCategory.allCases.map(\.rawValue).joined(separator: ", ")
        let memoListText = memos.map { "[\($0.id.uuidString)] \($0.content.replacingOccurrences(of: "\n", with: " "))" }.joined(separator: "\n")

        let prompt = """
        당신은 사용자의 종이 메모를 정리해 주는 똑똑한 'AI 사서'입니다.
        사용자가 두서없이 적은 모든 메모를 다음 두 가지 방식으로 정리해 주세요.

        1) classifications: 모든 메모를 빠짐없이 다음 분류 중 가장 어울리는 하나로 분류하세요.
           가능한 분류: [\(categoryList)]
           - '투두리스트'는 완료하면 끝나는 단발성 실행 과제/마감 할 일(예: 두부 사기, 치과 예약, 메일 보내기)이고,
             '체크리스트'는 빠뜨리지 않고 점검하는 준비물/목록 또는 반복 루틴(예: 여행 짐 목록, 외출 전 점검, 매일 영양제/물 마시기 루틴)으로 명확히 구분하세요.
           - '성찰'(깨달음·다짐·회고), '일기'(감정·하루 기록), '아이디어'(기획·창작)는 '매일'이나 '~만들기' 같은 단어가 들어가도 절대 체크리스트나 투두리스트로 오분류하지 마세요.
        2) groups: 내용과 맥락이 통하는 메모끼리 2~6개의 주제 그룹으로 묶고 제목과 한 줄 요약을 작성하세요.

        반드시 아래 JSON 객체 형식으로만 응답하세요. 다른 설명은 쓰지 마세요.
        {
          "groups": [
            {
              "themeTitle": "주제 이름",
              "summary": "핵심 요약 한 줄",
              "categoryTag": "대표 분류",
              "memoIDs": ["UUID1", "UUID2"]
            }
          ],
          "classifications": [
            {
              "memoID": "UUID1",
              "category": "투두리스트"
            }
          ]
        }

        메모 목록:
        \(memoListText)
        """

        let url = URL(string: "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=\(trimmedKey)")!
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.addValue("application/json", forHTTPHeaderField: "Content-Type")

        let body: [String: Any] = [
            "contents": [["parts": [["text": prompt]]]],
            "generationConfig": ["responseMimeType": "application/json"]
        ]
        request.httpBody = try JSONSerialization.data(withJSONObject: body)

        let (data, response) = try await URLSession.shared.data(for: request)
        if let httpResponse = response as? HTTPURLResponse, !(200...299).contains(httpResponse.statusCode) {
            let errText = String(data: data, encoding: .utf8) ?? "HTTP \(httpResponse.statusCode)"
            throw NSError(domain: "GeminiClusteringService", code: httpResponse.statusCode, userInfo: [NSLocalizedDescriptionKey: errText])
        }

        if let json = try JSONSerialization.jsonObject(with: data) as? [String: Any],
           let candidates = json["candidates"] as? [[String: Any]],
           let content = candidates.first?["content"] as? [String: Any],
           let parts = content["parts"] as? [[String: Any]],
           let text = parts.first?["text"] as? String,
           let jsonData = text.data(using: .utf8) {
            let decoded = try JSONDecoder().decode(LibrarianAPIResponseDTO.self, from: jsonData)
            var classMap: [UUID: String] = [:]
            for entry in decoded.classifications ?? [] {
                classMap[entry.memoID] = entry.category
            }
            // 누락된 메모는 로컬 분류기로 보완
            for memo in memos where classMap[memo.id] == nil {
                classMap[memo.id] = MemoClassifier.classify(memo.content, checklists: memo.checklistItems).rawValue
            }
            return LibrarianResult(groups: decoded.groups, classifications: classMap, usedLocalLibrarian: false)
        }

        return organizeLocally(memos)
    }

    /// API 키 없이도 동작하는 로컬 AI 사서 분류 및 묶음 엔진
    func organizeLocally(_ memos: [ThoughtMemo]) -> LibrarianResult {
        var classMap: [UUID: String] = [:]
        var groupedByCategory: [MemoCategory: [ThoughtMemo]] = [:]

        for memo in memos {
            let category = MemoClassifier.classify(memo.content, checklists: memo.checklistItems)
            classMap[memo.id] = category.rawValue
            groupedByCategory[category, default: []].append(memo)
        }

        let summaryMap: [MemoCategory: (title: String, summary: String)] = [
            .todo: ("지금 챙길 투두리스트", "바로 실행해야 할 행동 메모를 모았어요."),
            .checklist: ("챙겨야 할 체크리스트", "여러 항목을 함께 확인해야 하는 목록입니다."),
            .idea: ("반짝이는 아이디어 서가", "만들고 싶거나 발전시켜 볼 영감 기록입니다."),
            .reflection: ("성찰 & 다짐의 기록", "스스로를 돌아보며 남긴 생각들입니다."),
            .diary: ("하루의 일기 조각", "그날의 기분과 장면을 담은 일상 기록입니다."),
            .relationship: ("사람 & 약속 메모", "소중한 사람과 일정에 관한 메모입니다."),
            .reference: ("꺼내 볼 정보·기록", "책, 음악, 참고 정보를 모아둔 서가입니다."),
            .strayThought: ("스쳐 간 잡생각 모음", "자유롭게 떠오른 단상들을 정리했어요.")
        ]

        let groups: [AIClusterGroup] = MemoCategory.allCases.compactMap { category in
            guard let items = groupedByCategory[category], !items.isEmpty else { return nil }
            let info = summaryMap[category] ?? (category.rawValue, "분류된 메모 모음입니다.")
            return AIClusterGroup(
                themeTitle: info.title,
                summary: info.summary,
                categoryTag: category.rawValue,
                memoIDs: items.map(\.id)
            )
        }

        return LibrarianResult(groups: groups, classifications: classMap, usedLocalLibrarian: true)
    }

    /// Gemini API Key가 설정되어 있을 때 저장된 메모의 한국어 맞춤법과 띄어쓰기를 자연스럽게 교정합니다.
    /// 말투, 어미('~하기', '~사기' 등), 줄바꿈 구조는 그대로 유지합니다.
    func proofreadKorean(_ text: String) async -> String? {
        let trimmedKey = apiKey.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmedKey.isEmpty else { return nil }

        let prompt = """
        다음 한국어 메모의 맞춤법과 띄어쓰기만 자연스럽게 고쳐 주세요.
        규칙:
        - 원래 의미, 말투(반말/존댓말), 끝맺음('~하기', '~사기' 등), 줄바꿈은 절대 바꾸지 마세요.
        - 고유명사나 의도적인 줄임말은 건드리지 마세요.
        - 설명이나 따옴표 없이 교정된 본문 텍스트만 출력하세요.

        원문:
        \(text)
        """

        guard let url = URL(string: "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=\(trimmedKey)") else {
            return nil
        }

        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.addValue("application/json", forHTTPHeaderField: "Content-Type")

        let body: [String: Any] = [
            "contents": [["parts": [["text": prompt]]]],
            "generationConfig": ["temperature": 0.1]
        ]

        guard let httpBody = try? JSONSerialization.data(withJSONObject: body) else { return nil }
        request.httpBody = httpBody

        guard let (data, response) = try? await URLSession.shared.data(for: request),
              let httpResponse = response as? HTTPURLResponse,
              (200...299).contains(httpResponse.statusCode),
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let candidates = json["candidates"] as? [[String: Any]],
              let content = candidates.first?["content"] as? [String: Any],
              let parts = content["parts"] as? [[String: Any]],
              let corrected = parts.first?["text"] as? String else {
            return nil
        }

        let cleaned = corrected.trimmingCharacters(in: .whitespacesAndNewlines)
        return cleaned.isEmpty ? nil : cleaned
    }
}
