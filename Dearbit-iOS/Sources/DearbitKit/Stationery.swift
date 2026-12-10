import SwiftUI
import UIKit

// Graphite type on a warm desktop. The bitmap keeps its original paper white in both schemes.
enum Stationery {
    static let desktop = adaptive(0xF5F4EF, 0x1B1E1C)
    static let sheet = adaptive(0xFFFEF9, 0x282D29)
    static let ink = adaptive(0x395A4B, 0xA5CFB4)
    static let seal = adaptive(0x914633, 0xF0A38C)

    private static func adaptive(_ light: Int, _ dark: Int) -> Color {
        Color(uiColor: UIColor { traits in
            let rgb = traits.userInterfaceStyle == .dark ? dark : light
            return UIColor(red: CGFloat(rgb >> 16) / 255,
                           green: CGFloat((rgb >> 8) & 255) / 255,
                           blue: CGFloat(rgb & 255) / 255, alpha: 1)
        })
    }
}

struct SlipOutline: Shape {
    func path(in rect: CGRect) -> Path {
        let count = max(1, Int(rect.width / 9))
        let tooth = rect.width / CGFloat(count)
        var path = Path()
        path.move(to: .zero)
        path.addLine(to: CGPoint(x: rect.maxX, y: 0))
        path.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY - 3))
        for i in (0..<count).reversed() {
            path.addLine(to: CGPoint(x: (CGFloat(i) + 0.5) * tooth, y: rect.maxY))
            path.addLine(to: CGPoint(x: CGFloat(i) * tooth, y: rect.maxY - 3))
        }
        path.closeSubpath()
        return path
    }
}

@MainActor struct Portrait: View {
    let breed: String
    var pose = "idle"
    private static let cache = NSCache<NSString, UIImage>()

    private var portrait: UIImage? {
        let name = breed + "-" + pose
        if let hit = Self.cache.object(forKey: name as NSString) { return hit }
        guard let url = Bundle.module.url(forResource: name, withExtension: "png", subdirectory: "Cats"),
              let image = UIImage(contentsOfFile: url.path) else { return nil }
        Self.cache.setObject(image, forKey: name as NSString)
        return image
    }

    var body: some View {
        Group {
            if let portrait { Image(uiImage: portrait).resizable().scaledToFit() }
            else { Image(systemName: "pawprint").font(.title) }
        }
    }
}

enum CatPose: String {
    case idle, greet, stretch, sleep
    var caption: String {
        switch self {
        case .idle: return "在桌边陪你"
        case .greet: return "向你抬了抬爪"
        case .stretch: return "伸了个懒腰"
        case .sleep: return "打了个盹"
        }
    }
}

@MainActor struct CatAtDesk: View {
    let profile: PetProfile
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var pose = CatPose.idle
    @State private var touch = 0

    private func respond(_ next: CatPose) {
        UIImpactFeedbackGenerator(style: .soft).impactOccurred(intensity: 0.55)
        pose = next
        touch += 1
    }

    var body: some View {
        VStack(spacing: 4) {
            Button {
                respond(pose == .greet ? .stretch : .greet)
            } label: {
                ZStack(alignment: .bottom) {
                    Ellipse().fill(Color.primary.opacity(0.065))
                        .frame(width: 155, height: 11).padding(.bottom, 5)
                    Portrait(breed: profile.breed, pose: pose.rawValue)
                        .id(profile.breed + pose.rawValue)
                        .transition(.opacity)
                }
                .frame(maxWidth: .infinity).frame(height: 172)
                .contentShape(Rectangle())
                .animation(reduceMotion ? nil : .easeOut(duration: 0.18), value: pose)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("摸摸" + profile.name)
            .accessibilityValue(pose.caption)
            .accessibilityHint("轻点抬爪，更多动作可选择伸懒腰和打盹。")
            .accessibilityAction(named: Text("伸懒腰")) { respond(.stretch) }
            .accessibilityAction(named: Text("打盹")) { respond(.sleep) }
            .contextMenu {
                Button("伸个懒腰") { respond(.stretch) }
                Button("打个盹") { respond(.sleep) }
            }
            Text(profile.name).font(.system(.title2, design: .serif).weight(.semibold))
            Menu {
                Button("抬抬爪") { respond(.greet) }
                Button("伸个懒腰") { respond(.stretch) }
                Button("打个盹") { respond(.sleep) }
            } label: {
                HStack(spacing: 5) {
                    Text(pose.caption)
                    Image(systemName: "chevron.down").font(.caption2)
                }.font(.subheadline).foregroundStyle(.secondary).frame(minHeight: 44)
            }
            .accessibilityLabel("选择" + profile.name + "的动作")
            .accessibilityValue(pose.caption)
        }
        .task(id: touch) {
            guard touch > 0 else { return }
            do {
                try await Task.sleep(nanoseconds: 1_800_000_000)
                pose = .idle
            } catch { /* A new touch owns the next reset. */ }
        }
    }
}

enum InboxFilter: String, CaseIterable, Identifiable {
    case all = "全部", favorite = "收藏", digital = "未送出", paper = "已送出"
    var id: Self { self }
    func includes(_ letter: Letter) -> Bool {
        switch self {
        case .all: return true
        case .favorite: return letter.favorite == true
        case .digital: return !InboxFilter.paper.includes(letter)
        case .paper: return ["submitted","confirmed"].contains(letter.state ?? "")
        }
    }
}

extension Letter {
    var statusSymbol: String {
        switch state {
        case nil: return "doc.text"
        case "confirmed": return "checkmark.seal"
        case "queued", "sending": return "clock"
        case "submitted": return "printer"
        case "failed", "unknown": return "exclamationmark.circle"
        default: return "info.circle"
        }
    }
}
