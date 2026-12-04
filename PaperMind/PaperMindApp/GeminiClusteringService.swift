import Foundation

// MARK: - AI 유사 메모 자동 묶음 및 요약 엔진

public enum GeminiClusteringError: LocalizedError {
    case emptyMemos
    case invalidURL
    case invalidResponse(statusCode: Int, message: String)
    case decodingFailed

    public var errorDescription: String? {
        switch self {
        case .emptyMemos:
            return "묶을 메모가 아직 없습니다."
        case .invalidURL:
            return "Gemini API 주소가 올바르지 않습니다."
        case .invalidResponse(let code, let message):
            return "Gemini API 오류 (\(code)): \(message)"
        case .decodingFailed:
            return "AI 응답을 해석하는 데 실패했습니다."
        }
    }
}

public final class GeminiClusteringService {
    public static let shared = GeminiClusteringService()

    private init() {}

    /// Gemini API를 사용해 유사한 메모들을 주제별로 묶고 요약합니다.
    /// API 키가 비어 있으면 오프라인 키워드 기반 묶음 엔진으로 자동 대체합니다.
    public func clusterMemos(_ memos: [MemoItem], apiKey: String) async throws -> (clusters: [MemoCluster], usedFallback: Bool) {
        guard !memos.isEmpty else {
            throw GeminiClusteringError.emptyMemos
        }

        let trimmedKey = apiKey.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmedKey.isEmpty else {
            return (fallbackCluster(memos: memos), true)
        }

        do {
            let clusters = try await requestGeminiClusters(memos: memos, apiKey: trimmedKey)
            if clusters.isEmpty {
                return (fallbackCluster(memos: memos), true)
            }
            return (clusters, false)
        } catch {
            // 네트워크/키 오류 시 사용자가 에러를 확인할 수 있도록 그대로 전달하되, 필요 시 호출부에서 fallback 선택 가능
            throw error
        }
    }

    /// API 키 없이도 동작하는 로컬 키워드 유사도 기반 묶음 엔진
    public func fallbackCluster(memos: [MemoItem]) -> [MemoCluster] {
        let categories: [(topic: String, summary: String, keywords: [String])] = [
            ("장보기 & 생활 할 일", "일상 생활과 장보기, 건강 관리를 위해 적어둔 메모 모음입니다.", ["사오기", "장보", "두부", "달걀", "치과", "예약", "선물", "생신", "집"]),
            ("작업 & 아이디어", "만들고 다듬고 싶은 프로젝트와 작업 아이디어 메모입니다.", ["위젯", "폰트", "앱", "작업", "코드", "디자인", "종이", "기획", "다듬기"]),
            ("읽을거리 & 감상", "책, 음악, 카페 등 영감을 준 기록들을 모았습니다.", ["책", "읽", "재즈", "카페", "플레이리스트", "생각", "정리", "메모"])
        ]

        var assignedIDs = Set<UUID>()
        var result: [MemoCluster] = []

        for category in categories {
            let matched = memos.filter { memo in
                guard !assignedIDs.contains(memo.id) else { return false }
                return category.keywords.contains { memo.content.localizedCaseInsensitiveContains($0) }
            }
            if !matched.isEmpty {
                matched.forEach { assignedIDs.insert($0.id) }
                result.append(
                    MemoCluster(
                        topic: category.topic,
                        summary: category.summary,
                        memoIDs: matched.map(\.id)
                    )
                )
            }
        }

        let remaining = memos.filter { !assignedIDs.contains($0.id) }
        if !remaining.isEmpty {
            result.append(
                MemoCluster(
                    topic: "일상의 조각 메모",
                    summary: "기타 스쳐 지나간 생각과 기록들을 한곳에 모았습니다.",
                    memoIDs: remaining.map(\.id)
                )
            )
        }

        return result
    }

    // MARK: - Gemini REST Call

    private func requestGeminiClusters(memos: [MemoItem], apiKey: String) async throws -> [MemoCluster] {
        guard let url = URL(string: "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=\(apiKey)") else {
            throw GeminiClusteringError.invalidURL
        }

        let memoLines = memos.map { memo in
            "- id: \(memo.id.uuidString) | todo: \(memo.isTodo) | text: \(memo.content.replacingOccurrences(of: "\n", with: " "))"
        }.joined(separator: "\n")

        let prompt = """
        다음은 사용자의 짧은 메모 목록입니다. 의미와 맥락이 비슷한 메모끼리 2~5개의 주제로 묶고, 각 주제의 제목(topic)과 1~2문장 요약(summary)을 한국어로 작성하세요.
        반드시 아래 JSON 스키마 배열 형태로만 응답하세요. 모든 메모의 id는 빠짐없이 최소 하나의 그룹에 포함되어야 합니다.

        [
          {
            "topic": "주제 이름",
            "summary": "이 묶음에 담긴 메모들의 핵심 요약",
            "memoIDs": ["UUID 문자열"]
          }
        ]

        메모 목록:
        \(memoLines)
        """

        let body: [String: Any] = [
            "contents": [
                [
                    "parts": [
                        ["text": prompt]
                    ]
                ]
            ],
            "generationConfig": [
                "responseMimeType": "application/json",
                "temperature": 0.3
            ]
        ]

        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONSerialization.data(withJSONObject: body)

        let (data, response) = try await URLSession.shared.data(for: request)
        guard let httpResponse = response as? HTTPURLResponse else {
            throw GeminiClusteringError.decodingFailed
        }

        guard (200...299).contains(httpResponse.statusCode) else {
            let errorText = String(data: data, encoding: .utf8) ?? "Unknown error"
            throw GeminiClusteringError.invalidResponse(statusCode: httpResponse.statusCode, message: errorText)
        }

        let apiResponse = try JSONDecoder().decode(GeminiGenerateResponse.self, from: data)
        guard let jsonText = apiResponse.candidates.first?.content.parts.first?.text,
              let jsonData = jsonText.data(using: .utf8) else {
            throw GeminiClusteringError.decodingFailed
        }

        let rawClusters = try JSONDecoder().decode([RawClusterDTO].self, from: jsonData)
        let validIDs = Set(memos.map(\.id))

        return rawClusters.compactMap { dto in
            let uuids = dto.memoIDs.compactMap(UUID.init(uuidString:)).filter { validIDs.contains($0) }
            guard !uuids.isEmpty else { return nil }
            return MemoCluster(topic: dto.topic, summary: dto.summary, memoIDs: uuids)
        }
    }
}

// MARK: - Gemini Response DTOs

private struct GeminiGenerateResponse: Decodable {
    struct Candidate: Decodable {
        struct Content: Decodable {
            struct Part: Decodable {
                let text: String?
            }
            let parts: [Part]
        }
        let content: Content
    }
    let candidates: [Candidate]
}

private struct RawClusterDTO: Decodable {
    let topic: String
    let summary: String
    let memoIDs: [String]
}
