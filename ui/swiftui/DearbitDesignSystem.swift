import SwiftUI

// MARK: - 纸念 · Dearbit 0.3 Design System (DearbitKit Drop-in Reference)
// 调性：纸张的温度 / 墨的克制 / 灰绿的安静

public enum DearbitTheme {
    // 语义色彩（支持浅色 / 深色自动适配）
    public static let paperBackground = Color("PaperBg", bundle: .main)       // Light #F4F1EA / Dark #121210
    public static let groupedSurface  = Color("GroupedBg", bundle: .main)     // Light #ECE8DF / Dark #0B0B0A
    public static let cardSurface     = Color("CardSurface", bundle: .main)   // Light #FFFDF8 / Dark #1D1C1A
    public static let inkPrimary      = Color("InkPrimary", bundle: .main)    // Light #1E1D1A / Dark #F0EDE6
    public static let inkSecondary    = Color("InkSecondary", bundle: .main)  // Light #6B675F / Dark #A8A398
    public static let sageAccent      = Color("SageAccent", bundle: .main)    // Light #5F7D6A / Dark #8FAE98
    public static let sageSoft        = Color("SageSoft", bundle: .main)      // Light #E2E9E1 / Dark #23302A
    public static let receiptPaper    = Color(red: 0.988, green: 0.984, blue: 0.969) // #FCFBF7
    public static let receiptInk      = Color(red: 0.078, green: 0.078, blue: 0.078) // #141414

    // 排版：衬线用于品牌/猫名/信题，系统字体用于控件与时间
    public static func editorialTitle(_ size: CGFloat, weight: Font.Weight = .semibold) -> Font {
        .system(size: size, weight: weight, design: .serif)
    }

    public static func body(_ size: CGFloat = 16, weight: Font.Weight = .regular) -> Font {
        .system(size: size, weight: weight, design: .default)
    }
}

// MARK: - iOS 弹簧动效曲线
public enum DearbitMotion {
    /// Sheet / Zoom 读信转场（接近 UISpringTimingParameters 的顺滑无过冲阻尼）
    public static let sheet: Animation = .spring(response: 0.48, dampingFraction: 0.90)
    /// 抚摸回弹 / 徽章弹跳 / 灵动岛展开
    public static let tactile: Animation = .spring(response: 0.42, dampingFraction: 0.72)
    /// 静息呼吸微动（在 accessibilityReduceMotion 下自动停用）
    public static let breathe: Animation = .easeInOut(duration: 4.2).repeatForever(autoreverses: true)
}

// MARK: - 8 态信件与出纸状态机（对齐 MeowBot / DearbitKit）
public enum LetterPrintStatus: String, Codable, Equatable {
    case draft        // 电子原件
    case queued       // 等待发送
    case sending      // 正在发送
    case received     // 收到驱动回执，正常流程已结束
    case interrupted  // 发送中断，请检查实物（防重印）
    case confirmed    // 已确认出纸
    case failed       // 发送失败
    case expired      // 已过发送时段

    public var badgeText: String {
        switch self {
        case .draft:       return "电子原件"
        case .queued:      return "等待发送"
        case .sending:     return "正在发送"
        case .received:    return "已送出"
        case .interrupted: return "请检查实物"
        case .confirmed:   return "已出纸"
        case .failed:      return "发送失败"
        case .expired:     return "已过发送时段"
        }
    }

    public var isInFlight: Bool { self == .queued || self == .sending }
    public var isSent: Bool { self == .received || self == .confirmed }
    public var canSubmitToPrinter: Bool { self == .draft || self == .failed || self == .expired || isSent }
}

// MARK: - 减弱动态效果友好的小猫抚摸修饰器
public struct PettableCatModifier: ViewModifier {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let isPressed: Bool
    let poseScale: CGFloat

    public func body(content: Content) -> some View {
        content
            .scaleEffect(
                x: reduceMotion ? 1.0 : (isPressed ? 1.03 : poseScale),
                y: reduceMotion ? 1.0 : (isPressed ? 0.96 : poseScale),
                anchor: .bottom
            )
            .animation(reduceMotion ? nil : DearbitMotion.tactile, value: isPressed)
            .animation(reduceMotion ? nil : DearbitMotion.tactile, value: poseScale)
    }
}
