import SwiftUI

// These values represent the wall clock shown at the workstation. They carry no date or offset.
// Use a fixed calendar for the picker so travelling or crossing DST cannot change "09:30".
enum ClockTime {
    static let zone = TimeZone(secondsFromGMT: 0)!
    static func date(_ value: String) -> Date {
        let digits = value.split(separator: ":")
        guard digits.count == 2, let h = Int(digits[0]), let m = Int(digits[1]),
              (0..<24).contains(h), (0..<60).contains(m) else {
            return Date(timeIntervalSince1970: 0)
        }
        return Date(timeIntervalSince1970: Double(h * 3600 + m * 60))
    }

    static func string(_ date: Date) -> String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = zone
        return String(format: "%02d:%02d", calendar.component(.hour, from: date),
                      calendar.component(.minute, from: date))
    }
}

struct TimeSlot: Identifiable {
    let id = UUID()
    var value: String
    init(_ value: String) { self.value = value }
}

struct WallClockPicker: View {
    let label: String
    @Binding var value: String
    var body: some View {
        DatePicker(label, selection: Binding(
            get: { ClockTime.date(value) },
            set: { value = ClockTime.string($0) }
        ), displayedComponents: .hourAndMinute)
        .environment(\.timeZone, ClockTime.zone)
    }
}

struct DailySlots: View {
    let title: String
    let defaults: [String]
    @Binding var slots: [TimeSlot]
    var body: some View {
        Section {
            ForEach($slots) { $slot in
                HStack {
                    WallClockPicker(label: title, value: $slot.value)
                    Button(role: .destructive) {
                        let removedID = slot.id
                        slots.removeAll { $0.id == removedID }
                    } label: { Image(systemName: "minus.circle").frame(width: 44, height: 44) }
                    .buttonStyle(.borderless)
                    .accessibilityLabel("移除" + title + slot.value)
                }
            }
            if let next = defaults.first(where: { value in !slots.contains { $0.value == value } }), slots.count < 3 {
                Button { slots.append(TimeSlot(next)) } label: { Label("添加时刻", systemImage: "plus") }
                    .accessibilityLabel("添加" + title + "时刻")
            }
        } header: { Text(title) } footer: {
            if slots.isEmpty { Text("已关闭") }
        }
    }
}
