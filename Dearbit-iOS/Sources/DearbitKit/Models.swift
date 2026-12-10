import Foundation

struct PetProfile: Codable, Equatable {
    var name = "鱼鱼"
    var breed = "tuxedo"
    var voice = "observant"
    var address = ""
    var timezone = "Asia/Shanghai"
    var chat_times: [String] = []
    var paper_times: [String] = []
    var quiet_start = "22:00"
    var quiet_end = "08:00"
    var paper_limit = 2
}

struct ChatLine: Codable, Identifiable {
    var id: Int
    var requestsDraft: Bool {
        guard role == "user" else { return false }
        let declined = text.range(of: #"(不要|不用|别)\s*(帮我)?(整理|记成|打印|写成)"#,options:.regularExpression) != nil
        let asked = text.range(of: #"(整理成|写成|记成|记张)(一张|一份)?(纸条|便笺|便签|清单|纸)[吧啊呀。！!\s]*$"#,options:.regularExpression) != nil
        return asked && !declined
    }
    var voice_seconds: Int?
    var role: String
    var text: String
}

struct Item: Codable, Identifiable {
    var id: Int
    var text: String
    var due: Double?
}

struct Suggestion: Codable, Identifiable {
    var id: String
    var kind: String
    var text: String
    var due: String?
}

struct Letter: Codable, Identifiable {
    var id: String
    var title: String
    var created: Double
    var job: String?
    var state: String?
    var detail: String?
    var body: String?
    var favorite: Bool?
    var pinned: Bool?
    var source_seconds: Int?
    var attempt: Int?
    var status: String {
        switch state {
        case nil: return "电子原件"
        case "queued": return "等待发送"
        case "sending": return "正在发送"
        case "submitted": return "已送出"
        case "confirmed": return "已确认出纸"
        case "unknown": return "请检查实物"
        case "expired": return "已过发送时段"
        case "failed": return "发送失败"
        default: return "待核对"
        }
    }
}

struct Device: Codable { var ready: Bool; var serial: String }
struct AgentMode: Codable { var mode: String }
struct Station: Codable {
    var profile: PetProfile
    var messages: [ChatLine]
    var letters: [Letter]
    var memories: [Item]
    var reminders: [Item]
    var suggestions: [Suggestion]
    var device: Device
    var model: AgentMode

    static var sample: Station {
        Station(profile: PetProfile(), messages: [.init(id: 1, role: "assistant", text: "好，今天这句就够了。")],
                letters: [.init(id: "sample", title: "进度手记", created: 1796788800)],
                memories: [], reminders: [], suggestions: [], device: Device(ready: false, serial: "未配对"),
                model: AgentMode(mode: "sample"))
    }
}
let breeds = [("tuxedo","奶牛猫"),("ginger","橘猫"),("silver","银渐层"),("calico","三花猫"),("blue","蓝猫")]
let voices = [("observant","安静的观察者"),("playful","机灵的同桌"),("practical","可靠的搭档")]
