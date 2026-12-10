import XCTest
@testable import DearbitKit

final class ContractTests: XCTestCase {
    func testInboxPaperFilterIncludesDriverReceipt() {
        let states: [String?] = [nil, "submitted", "unknown", "queued", "confirmed", "expired", "failed", "sending"]
        for state in states {
            let letter = Letter(id: "test", title: "进度手记", created: 0, state: state)
            XCTAssertTrue(InboxFilter.all.includes(letter))
            XCTAssertEqual(InboxFilter.paper.includes(letter), ["confirmed","submitted"].contains(state ?? ""))
            XCTAssertEqual(InboxFilter.digital.includes(letter), !InboxFilter.paper.includes(letter))
        }
    }

    func testClockPickerPreservesEveryStationMinute() {
        for minute in 0..<1440 {
            let value = String(format: "%02d:%02d", minute / 60, minute % 60)
            XCTAssertEqual(ClockTime.string(ClockTime.date(value)), value)
        }
    }

    func testUnknownAndSubmittedAreNotConfirmed() {
        let letter = Letter(id:"1", title:"n", created:0, job:"j", state:"submitted")
        XCTAssertFalse(letter.status.contains("已确认"))
        XCTAssertFalse(Letter(id:"1",title:"n",created:0,state:"unknown").status.contains("已确认"))
    }
    func testPairingRejectsCredentialsInURL() {
        XCTAssertThrowsError(try Pairing(address:"https://user:password@station.example",token:String(repeating:"a",count:40)))
        XCTAssertThrowsError(try Pairing(address:"http://192.168.1.2",token:String(repeating:"a",count:40)))
    }
    func testActualServerShape() throws {
        let data = Data(#"{"profile":{"name":"鱼鱼","breed":"tuxedo","voice":"observant","address":"","timezone":"Asia/Shanghai","chat_times":[],"paper_times":[],"quiet_start":"22:00","quiet_end":"08:00","paper_limit":2},"pause_until":0,"messages":[{"id":1,"role":"user","text":"进度：外壳 30%、程序 70%","source":"letter","created":1796828970.0326304},{"id":2,"role":"assistant","text":"把你给的进度画在纸上了。","source":"letter","created":1796828970.0326304}],"memories":[],"reminders":[],"suggestions":[],"letters":[{"id":"b8a8270e171542f88a3fcc596de1b583","title":"进度手记","source":"letter","created":1796828970.0326304,"job":null,"state":null,"detail":null}],"model":{"mode":"local","model":"local"},"device":{"ready":false,"target":"","serial":"未启用"},"workers":{},"version":"0.2.0"}"#.utf8)
        let value = try JSONDecoder().decode(Station.self,from:data)
        XCTAssertEqual(value.profile.name, "鱼鱼"); XCTAssertEqual(value.letters.count, 1)
    }
}
