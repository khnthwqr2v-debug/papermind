import Foundation

struct AIClusterGroup: Identifiable, Codable {
    var id: UUID = UUID()
    var themeTitle: String
    var summary: String
    var memoIDs: [UUID]

    enum CodingKeys: String, CodingKey {
        case themeTitle
        case summary
        case memoIDs
    }
}

class GeminiClusteringService {
    private var apiKey: String {
        SharedStore.defaults.string(forKey: "GEMINI_API_KEY") ?? ""
    }
    
    func clusterMemos(_ memos: [ThoughtMemo]) async throws -> [AIClusterGroup] {
        guard !apiKey.isEmpty, !memos.isEmpty else { return [] }
        
        let memoListText = memos.map { "[\($0.id.uuidString)] \($0.content)" }.joined(separator: "\n")
        let prompt = """
        다음은 사용자가 두서없이 적은 생각 메모들입니다.
        내용이 유사하거나 맥락이 통하는 메모들끼리 2~6개의 주제 그룹으로 묶어주세요.
        반드시 아래 JSON 배열 형식으로만 응답하세요. 다른 설명은 쓰지 마세요.
        [{"themeTitle": "주제 이름", "summary": "핵심 요약 한 줄", "memoIDs": ["UUID1", "UUID2"]}]
        
        메모 목록:
        \(memoListText)
        """
        
        let url = URL(string: "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=\(apiKey)")!
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.addValue("application/json", forHTTPHeaderField: "Content-Type")
        
        let body: [String: Any] = [
            "contents": [["parts": [["text": prompt]]]],
            "generationConfig": ["responseMimeType": "application/json"]
        ]
        request.httpBody = try JSONSerialization.data(withJSONObject: body)
        
        let (data, _) = try await URLSession.shared.data(for: request)
        
        if let json = try JSONSerialization.jsonObject(with: data) as? [String: Any],
           let candidates = json["candidates"] as? [[String: Any]],
           let content = candidates.first?["content"] as? [String: Any],
           let parts = content["parts"] as? [[String: Any]],
           let text = parts.first?["text"] as? String,
           let jsonData = text.data(using: .utf8) {
            return try JSONDecoder().decode([AIClusterGroup].self, from: jsonData)
        }
        return []
    }
}
