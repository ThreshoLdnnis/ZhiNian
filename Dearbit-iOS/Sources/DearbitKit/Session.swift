import SwiftUI
import WidgetKit

@MainActor public final class DearbitSession: ObservableObject {
    @Published var state: Station = .sample
    @Published var paired = false
    @Published var current = false
    @Published var busy = false
    @Published var notice: String?
    @Published var pairing: Pairing?
    private(set) var lastWrittenLetterID: String?
    private var revision = 0
    private var retry: (text: String, event: String, seconds: Int, id: String)?
    public var feedbackMessage: String? { notice }
    public func clearFeedback() { notice = nil }
    private var cachedSlip = WidgetSlip.read()
    private var loadingSlip: UUID?
    private var fetchingID: String?
    private func writeWidget(_ slip: WidgetSlip?) {
        guard cachedSlip != slip, WidgetSlip.store(slip) else { return }
        cachedSlip = slip
        WidgetCenter.shared.reloadTimelines(ofKind: WidgetSlip.kind)
    }
    private func clearWidget() {
        fetchingID = nil
        loadingSlip = nil
        writeWidget(nil)
    }
    private var displayLetter: Letter? {
        state.letters.first(where: { $0.pinned == true }) ?? state.letters.first
    }
    private func syncWidget(_ station: Pairing) async {
        guard let l = displayLetter else { clearWidget(); return }
        var slip = WidgetSlip(id: l.id, title: l.title, body: String((l.body ?? "").prefix(220)),
                              created: l.created, pinned: l.pinned == true,
                              png: cachedSlip?.id == l.id ? cachedSlip?.png : nil)
        writeWidget(slip)
        guard slip.png == nil, fetchingID != l.id else { return }
        let taskID = UUID()
        loadingSlip = taskID
        fetchingID = l.id
        defer { if loadingSlip == taskID { fetchingID = nil; loadingSlip = nil } }
        guard let bytes = try? await StationAPI.call(station, "letters/" + l.id + "/image"),
              loadingSlip == taskID, pairing == station, displayLetter?.id == l.id,
              bytes.count <= 2_000_000, bytes.starts(with: [137,80,78,71,13,10,26,10]) else { return }
        slip = cachedSlip ?? slip
        slip.png = bytes
        writeWidget(slip)
    }
    func widgetLetter(_ id: String) -> Letter? {
        guard paired else { return nil }
        if let l = state.letters.first(where: { $0.id == id }) { return l }
        guard let s = cachedSlip, s.id == id else { return nil }
        return Letter(id: id, title: s.title, created: s.created, body: s.body, pinned: s.pinned)
    }
    func widgetImage(_ id: String) -> Data? { paired && cachedSlip?.id == id ? cachedSlip?.png : nil }
    func mark(_ letter: Letter, field: String, on: Bool) async {
        if paired {
            if let body = try? JSONEncoder().encode([field:on]) { _ = await action("letters/" + letter.id + "/archive", "PUT", body) }
        } else if let index = state.letters.firstIndex(where: { $0.id == letter.id }) {
            if field == "favorite" { state.letters[index].favorite = on }
            else {
                if on { for i in state.letters.indices { state.letters[i].pinned = false } }
                state.letters[index].pinned = on
            }
        }
    }
    public init() {
        if let saved = Credentials.load() {
            pairing = saved
            paired = true
            state.messages = []
            state.letters = []
        } else { clearWidget() }
    }

    #if DEBUG
    init(previewState: Station) { self.state = previewState }
    #endif

    func connect(_ address: String, _ token: String) async throws {
        guard !busy else { throw StationError("正在处理上一件事。") }
        let candidate = try Pairing(address: address, token: token)
        busy = true
        defer { busy = false }
        let snapshot = try await StationAPI.state(candidate)
        try Credentials.save(candidate)
        revision += 1
        retry = nil
        lastWrittenLetterID = nil
        if candidate != pairing { clearWidget() }
        pairing = candidate
        state = snapshot
        paired = true
        current = true
        notice = nil
        await syncWidget(candidate)
    }

    func disconnect() {
        do {
            try Credentials.clear()
            revision += 1
            clearWidget()
            pairing = nil
            paired = false
            current = false
            retry = nil
            lastWrittenLetterID = nil
            state = .sample
            notice = nil
        } catch { notice = error.localizedDescription }
    }

    public func refresh() async {
        guard let p = pairing else { return }
        revision += 1
        let serial = revision
        do {
            let updated = try await StationAPI.state(p)
            guard serial == revision, p == pairing else { return }
            state = updated
            current = true
            await syncWidget(p)
        } catch {
            guard serial == revision, p == pairing, !Task.isCancelled else { return }
            current = false
        }
    }

    func action(_ path: String, _ method: String = "POST", _ body: Data? = nil) async -> Bool {
        await perform(path, method, body) != nil
    }

    private func perform(_ path: String, _ method: String, _ body: Data?) async -> Data? {
        guard let p = pairing, !busy else { return nil }
        busy = true
        defer { busy = false }
        do {
            let data = try await StationAPI.call(p, path, method: method, body: body)
            guard p == pairing else { return nil }
            await refresh()
            return data
        } catch {
            if p == pairing { notice = error.localizedDescription; await refresh() }
            return nil
        }
    }

    private struct TurnResult: Decodable { var letter: String? }

    func submit(_ text: String, letter: Bool, voiceSeconds: Int = 0) async -> Bool {
        guard !busy, !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return false }
        let event = letter ? "letter" : "chat"
        let id: String
        if let retry, retry.text == text, retry.event == event, retry.seconds == voiceSeconds { id = retry.id }
        else { id = UUID().uuidString }
        retry = (text,event,voiceSeconds,id)
        do {
            let body = try JSONSerialization.data(withJSONObject:["request_id":id,"text":text,"event":event,"voice_seconds":voiceSeconds])
            guard let data = await perform("turn", "POST", body) else { return false }
            lastWrittenLetterID = (try? JSONDecoder().decode(TurnResult.self, from: data))?.letter
            retry = nil
            return true
        } catch { notice = error.localizedDescription; return false }
    }

    func apply(_ profile: PetProfile) async -> Bool {
        if pairing == nil { state.profile = profile; return true }
        do { return await action("profile","PUT",try JSONEncoder().encode(profile)) }
        catch { notice = error.localizedDescription; return false }
    }
}
