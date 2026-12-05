import SwiftUI
import UIKit
import CoreText

enum PaperTheme {
    static let background = Color(red: 0.976, green: 0.965, blue: 0.941)     // #F9F6F0 따뜻한 크림 바탕
    static let cardBackground = Color(red: 1.0, green: 0.992, blue: 0.976)   // #FFFDF9 밝은 종이 카드
    static let border = Color(red: 0.878, green: 0.843, blue: 0.776)         // #E0D7C6 선명한 종이 테두리
    static let inkPrimary = Color(red: 0.173, green: 0.165, blue: 0.161)     // #2C2A29 눈이 편안한 차콜 잉크
    static let inkSecondary = Color(red: 0.450, green: 0.430, blue: 0.400)   // 연한 연필색
    static let accentTerracotta = Color(red: 0.851, green: 0.365, blue: 0.224) // #D95D39 포인트 오렌지레드
    static let highlightYellow = Color(red: 0.980, green: 0.925, blue: 0.720)  // 형광펜 강조

    // MARK: - 글자체 프리셋 & iOS 전체 내장 서체 지원

    enum FontPreset {
        static let systemDefault = "__system_default__"
        static let systemRounded = "__system_rounded__"
        static let systemSerif = "__system_serif__"
        static let systemMono = "__system_mono__"

        static let allPresets: [(id: String, title: String)] = [
            (systemDefault, "시스템 기본 (산세리프)"),
            (systemRounded, "부드러운 둥근체 (Rounded)"),
            (systemSerif, "시스템 명조 (Serif)"),
            (systemMono, "고정폭 (Monospaced)")
        ]
    }

    static var recommendedFontFamilies: [String] {
        let candidates = [
            "Apple SD Gothic Neo",
            "AppleMyungjo",
            "Avenir Next",
            "Helvetica Neue",
            "Georgia",
            "Palatino",
            "Menlo"
        ]
        let available = Set(UIFont.familyNames)
        return candidates.filter { available.contains($0) }
    }

    static var allIOSFontFamilies: [String] {
        UIFont.familyNames.sorted { $0.localizedCaseInsensitiveCompare($1) == .orderedAscending }
    }

    static func displayName(for choice: String) -> String {
        if let preset = FontPreset.allPresets.first(where: { $0.id == choice }) {
            return preset.title
        }
        return choice
    }

    static func resolvedUIFont(choice: String, size: CGFloat, weight: UIFont.Weight = .regular) -> UIFont {
        switch choice {
        case FontPreset.systemDefault:
            return UIFont.systemFont(ofSize: size, weight: weight)
        case FontPreset.systemRounded:
            let base = UIFont.systemFont(ofSize: size, weight: weight)
            if let descriptor = base.fontDescriptor.withDesign(.rounded) {
                return UIFont(descriptor: descriptor, size: size)
            }
            return base
        case FontPreset.systemSerif:
            let base = UIFont.systemFont(ofSize: size, weight: weight)
            if let descriptor = base.fontDescriptor.withDesign(.serif) {
                return UIFont(descriptor: descriptor, size: size)
            }
            return base
        case FontPreset.systemMono:
            return UIFont.monospacedSystemFont(ofSize: size, weight: weight)
        default:
            let names = UIFont.fontNames(forFamilyName: choice)
            let isBold = weight == .bold || weight == .semibold || weight == .heavy
            let pickedName: String? = {
                if isBold {
                    return names.first(where: {
                        $0.localizedCaseInsensitiveContains("Bold")
                        || $0.localizedCaseInsensitiveContains("SemiBold")
                        || $0.localizedCaseInsensitiveContains("Medium")
                    }) ?? names.first
                }
                return names.first(where: {
                    $0.localizedCaseInsensitiveContains("Regular")
                    || $0.localizedCaseInsensitiveContains("Book")
                    || $0.localizedCaseInsensitiveContains("Light")
                }) ?? names.first
            }()

            if let pickedName, let custom = UIFont(name: pickedName, size: size) {
                if isBold, !pickedName.localizedCaseInsensitiveContains("Bold"),
                   let boldDesc = custom.fontDescriptor.withSymbolicTraits(.traitBold) {
                    return UIFont(descriptor: boldDesc, size: size)
                }
                return custom
            }
            return UIFont.systemFont(ofSize: size, weight: weight)
        }
    }

    static func resolvedFont(choice: String, size: CGFloat, weight: UIFont.Weight = .regular) -> Font {
        let uiFont = resolvedUIFont(choice: choice, size: size, weight: weight)
        return Font(uiFont as CTFont)
    }
}

// MARK: - 선명하고 보송한 종이 질감 표면 (기록 칸 & 오늘의 종이 공용)

struct PaperSheetTextureBackground: View {
    var cornerRadius: CGFloat = 16

    var body: some View {
        ZStack {
            PaperTheme.cardBackground

            Canvas { context, size in
                var seed: UInt64 = 90217
                func nextUnit() -> Double {
                    seed = seed &* 6364136223846793005 &+ 1442695040888963407
                    return Double((seed >> 33) & 0xFFFF) / 65535.0
                }

                // 건조하고 선명하게 만져지는 미세 종이 입자 질감
                let area = size.width * size.height
                let speckCount = min(1400, max(360, Int(area / 95)))
                for _ in 0..<speckCount {
                    let x = nextUnit() * size.width
                    let y = nextUnit() * size.height
                    let isDark = nextUnit() > 0.42
                    let color = isDark
                        ? Color(red: 0.49, green: 0.42, blue: 0.32, opacity: 0.048)
                        : Color.white.opacity(0.60)
                    context.fill(
                        Path(CGRect(x: x, y: y, width: 0.85, height: 0.85)),
                        with: .color(color)
                    )
                }
            }
            .allowsHitTesting(false)
        }
        .clipShape(RoundedRectangle(cornerRadius: cornerRadius, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                .stroke(PaperTheme.border, lineWidth: 1)
        )
        .shadow(color: PaperTheme.inkPrimary.opacity(0.055), radius: 2, x: 0, y: 1)
        .shadow(color: PaperTheme.inkPrimary.opacity(0.045), radius: 9, x: 0, y: 4)
    }
}

extension View {
    func paperSheetSurface(cornerRadius: CGFloat = 16) -> some View {
        self.background(PaperSheetTextureBackground(cornerRadius: cornerRadius))
    }
}
