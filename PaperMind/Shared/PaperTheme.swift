import SwiftUI

// MARK: - 따뜻한 아이보리 메모지 컬러 및 폰트 테마

public enum PaperTheme {
    // Colors
    public static let background = Color(hex: 0xFAF5EA)         // 따뜻한 아이보리 바탕
    public static let cardBackground = Color(hex: 0xFFFDF8)     // 밝은 한지/메모지 카드
    public static let cardSecondary = Color(hex: 0xF4EDE0)      // 살짝 톤다운된 메모지
    public static let cardBorder = Color(hex: 0xE7DDD0)         // 은은한 종이 테두리
    public static let ruledLine = Color(hex: 0xEFE7D8)          // 노트 줄무늬 색상

    public static let inkPrimary = Color(hex: 0x2E2720)         // 잉크 블랙(딥 에스프레소)
    public static let inkSecondary = Color(hex: 0x6D6256)       // 부드러운 갈색 보조 텍스트
    public static let inkMuted = Color(hex: 0x9E9284)           // 흐린 연필 색

    public static let accentTerracotta = Color(hex: 0xC96A4B)   // 따뜻한 테라코타 포인트
    public static let accentSage = Color(hex: 0x5E8568)         // 차분한 세이지 그린 (완료/할일)
    public static let accentAmber = Color(hex: 0xD2963E)        // 회상/강조용 앰버
    public static let highlightYellow = Color(hex: 0xFCEFB4)    // 형광펜 하이라이트

    // Typography
    public static func displayTitle(_ size: CGFloat = 26) -> Font {
        .system(size: size, weight: .bold, design: .serif)
    }

    public static func headline(_ size: CGFloat = 17) -> Font {
        .system(size: size, weight: .semibold, design: .serif)
    }

    public static func body(_ size: CGFloat = 15) -> Font {
        .system(size: size, weight: .regular, design: .default)
    }

    public static func caption(_ size: CGFloat = 12) -> Font {
        .system(size: size, weight: .medium, design: .rounded)
    }

    public static func tag(_ size: CGFloat = 11) -> Font {
        .system(size: size, weight: .semibold, design: .rounded)
    }
}

// MARK: - Color Hex Extension

public extension Color {
    init(hex: UInt, alpha: Double = 1.0) {
        let r = Double((hex >> 16) & 0xFF) / 255.0
        let g = Double((hex >> 8) & 0xFF) / 255.0
        let b = Double(hex & 0xFF) / 255.0
        self.init(.sRGB, red: r, green: g, blue: b, opacity: alpha)
    }
}

// MARK: - 메모지 카드 스타일 모디파이어

public struct PaperCardModifier: ViewModifier {
    public var backgroundColor: Color
    public var cornerRadius: CGFloat

    public init(
        backgroundColor: Color = PaperTheme.cardBackground,
        cornerRadius: CGFloat = 16
    ) {
        self.backgroundColor = backgroundColor
        self.cornerRadius = cornerRadius
    }

    public func body(content: Content) -> some View {
        content
            .background(
                RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                    .fill(backgroundColor)
                    .shadow(color: PaperTheme.inkPrimary.opacity(0.05), radius: 8, x: 0, y: 3)
            )
            .overlay(
                RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                    .stroke(PaperTheme.cardBorder, lineWidth: 1)
            )
    }
}

public extension View {
    func paperCard(
        backgroundColor: Color = PaperTheme.cardBackground,
        cornerRadius: CGFloat = 16
    ) -> some View {
        modifier(PaperCardModifier(backgroundColor: backgroundColor, cornerRadius: cornerRadius))
    }
}

// MARK: - 은은한 줄노트 배경

public struct RuledPaperBackground: View {
    public var lineSpacing: CGFloat

    public init(lineSpacing: CGFloat = 28) {
        self.lineSpacing = lineSpacing
    }

    public var body: some View {
        ZStack {
            PaperTheme.background.ignoresSafeArea()
            GeometryReader { geometry in
                Path { path in
                    var y: CGFloat = lineSpacing
                    while y < geometry.size.height {
                        path.move(to: CGPoint(x: 0, y: y))
                        path.addLine(to: CGPoint(x: geometry.size.width, y: y))
                        y += lineSpacing
                    }
                }
                .stroke(PaperTheme.ruledLine.opacity(0.65), lineWidth: 0.8)
            }
            .ignoresSafeArea()
        }
    }
}
