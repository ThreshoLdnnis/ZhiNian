import Foundation

/// Only the single displayed slip enters the shared container.
struct WidgetSlip: Codable, Equatable {
    static let kind = "DearbitPaper"
    let id: String
    let title: String
    let body: String
    let created: Double
    let pinned: Bool
    var png: Data?
    var deepLink: URL? {
        URL(string: "dearbit://letter")?.appendingPathComponent(id)
    }
    private static var file: URL? {
        guard let group = Bundle.main.object(forInfoDictionaryKey: "DearbitGroup") as? String else { return nil }
        return FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)?
            .appendingPathComponent("widget-slip.json")
    }
    static func read() -> WidgetSlip? {
        guard let file, let data = try? Data(contentsOf: file) else { return nil }
        return try? JSONDecoder().decode(Self.self, from: data)
    }
    @discardableResult static func store(_ slip: WidgetSlip?) -> Bool {
        guard let file else { return false }
        do {
            if let slip {
                try JSONEncoder().encode(slip).write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
            } else if FileManager.default.fileExists(atPath: file.path) {
                try FileManager.default.removeItem(at: file)
            }
            return true
        } catch { return false }
    }
}
