import SwiftUI

@MainActor public final class DearbitSession: ObservableObject {
    @Published var state: Station = .sample
    @Published var paired = false
    @Published var current = false
    @Published var busy = false
    @Published var notice: String?
    @Published var pairing: Pairing?
    private var revision = 0
    private var retry: (text: String, event: String, id: String)?
    public var feedbackMessage: String? { notice }
    public func clearFeedback() { notice = nil }
    public init() {
        if let saved = Credentials.load() {
            pairing = saved
            paired = true
            state.messages = []
            state.letters = []
        }
    }

    func connect(_ address: String, _ token: String) async throws {
        guard !busy else { throw StationError("正在处理上一件事。") }
        let candidate = try Pairing(address: address, token: token)
        busy = true
        defer { busy = false }
        let snapshot = try await StationAPI.state(candidate)
        try Credentials.save(candidate)
        revision += 1
        retry = nil
        pairing = candidate
        state = snapshot
        paired = true
        current = true
        notice = nil
    }

    func disconnect() {
        do {
            try Credentials.clear()
            revision += 1
            pairing = nil
            paired = false
            current = false
            retry = nil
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
        } catch {
            guard serial == revision, p == pairing, !Task.isCancelled else { return }
            current = false
        }
    }

    func action(_ path: String, _ method: String = "POST", _ body: Data? = nil) async -> Bool {
        guard let p = pairing, !busy else { return false }
        busy = true
        defer { busy = false }
        do {
            _ = try await StationAPI.call(p,path,method:method,body:body)
            if p == pairing { await refresh() }
            return true
        } catch {
            if p == pairing { notice = error.localizedDescription; await refresh() }
            return false
        }
    }

    func submit(_ text: String, letter: Bool) async -> Bool {
        guard !busy, !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return false }
        let event = letter ? "letter" : "chat"
        let id: String
        if let retry, retry.text == text, retry.event == event { id = retry.id }
        else { id = UUID().uuidString }
        retry = (text,event,id)
        do {
            let body = try JSONEncoder().encode(["request_id":id,"text":text,"event":event])
            let success = await action("turn","POST",body)
            if success { retry = nil }
            return success
        } catch { notice = error.localizedDescription; return false }
    }

    func apply(_ profile: PetProfile) async -> Bool {
        if pairing == nil { state.profile = profile; return true }
        do { return await action("profile","PUT",try JSONEncoder().encode(profile)) }
        catch { notice = error.localizedDescription; return false }
    }
}
