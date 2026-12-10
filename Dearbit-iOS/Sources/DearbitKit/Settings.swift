import SwiftUI

@MainActor public struct DearbitSettings: View {
    @ObservedObject private var session: DearbitSession
    @State private var showPairing = false
    @State private var showProfile = false
    public init(session: DearbitSession) { self.session = session }
    public var body: some View {
        Form {
            Section("我的伙伴") {
                Button { showProfile = true } label: {
                    LabeledContent("名字与相处方式", value: session.state.profile.name)
                }
                LabeledContent("对话模式", value: !session.paired ? "样本" : !session.current ? "等待工位" : session.state.model.mode == "deepseek" ? "DeepSeek" : "本地基础模式")
                if session.paired {
                    NavigationLink("记忆本") {
                        List {
                            if session.state.memories.isEmpty { Text("试着说「记住：我喜欢短笺」。") }
                            ForEach(session.state.memories) { Text($0.text) }
                        }.navigationTitle("记忆本")
                    }
                    NavigationLink("待提醒") {
                        List {
                            if session.state.reminders.isEmpty { Text("试着说「十分钟后提醒我拿纸」。") }
                            ForEach(session.state.reminders) { item in
                                VStack(alignment: .leading) {
                                    Text(item.text)
                                    if let due = item.due {
                                        Text(Date(timeIntervalSince1970:due).formatted()).font(.caption).foregroundStyle(.secondary)
                                    }
                                }
                            }
                        }.navigationTitle("待提醒")
                    }
                }
            }
            Section("实体工位") {
                Button(session.paired ? "更换配对" : "配对工位") { showPairing = true }
                if session.paired {
                    LabeledContent("连接", value: session.current ? "在线" : "未连通")
                    if session.current {
                        LabeledContent("打印目标", value: session.state.device.ready ? "已配置" : "尚未配置")
                        LabeledContent("实体按钮", value: session.state.device.serial)
                    }
                    Button("解除配对", role: .destructive) { session.disconnect() }.disabled(session.busy)
                }
            }
        }
        .navigationTitle("设置")
        .sheet(isPresented: $showPairing) { PairStation(session:session) }
        .sheet(isPresented: $showProfile) { ProfileEditor(session:session, initial:session.state.profile) }
    }
}

@MainActor private struct PairStation: View {
    @ObservedObject var session: DearbitSession
    @Environment(\.dismiss) private var dismiss
    @State private var address = ""
    @State private var token = ""
    @State private var error = ""
    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("https://工位地址",text:$address)
                        .textInputAutocapitalization(.never).autocorrectionDisabled().keyboardType(.URL)
                    SecureField("本次配对口令",text:$token).textInputAutocapitalization(.never).autocorrectionDisabled()
                } footer: { Text("使用电脑手机网关的 HTTPS 地址和配对口令。电脑的模型密钥保留在工位。") }
                if !error.isEmpty { Text(error).foregroundStyle(.red) }
                Button(session.busy ? "连接中…" : "连接") {
                    Task {
                        do { try await session.connect(address,token); dismiss() }
                        catch { self.error = error.localizedDescription }
                    }
                }.disabled(session.busy || address.isEmpty || token.isEmpty)
            }
            .navigationTitle("配对工位").toolbar { Button("关闭") { dismiss() } }
        }
    }
}

@MainActor private struct ProfileEditor: View {
    @ObservedObject var session: DearbitSession
    @Environment(\.dismiss) private var dismiss
    @State private var draft: PetProfile
    @State private var chat: String
    @State private var paperTimes: String
    @State private var failure = ""
    init(session: DearbitSession, initial: PetProfile) {
        self.session = session
        _draft = State(initialValue: initial)
        _chat = State(initialValue: initial.chat_times.joined(separator: ", "))
        _paperTimes = State(initialValue: initial.paper_times.joined(separator: ", "))
    }
    private func validTime(_ s: String) -> Bool {
        s.range(of: #"^([01][0-9]|2[0-3]):[0-5][0-9]$"#, options: .regularExpression) != nil
    }
    private func splitTimes(_ s: String) -> [String] {
        s.split(whereSeparator: { $0 == "," || $0 == "，" || $0.isWhitespace }).map(String.init)
    }
    var body: some View {
        NavigationStack {
            Form {
                Section("我的伙伴") {
                    TextField("名字",text:$draft.name)
                    TextField("它怎么称呼你",text:$draft.address)
                    Picker("猫咪",selection:$draft.breed) {
                        ForEach(breeds.map { $0.0 }, id: \.self) { key in
                            Text(breeds.first(where: { $0.0 == key })?.1 ?? key).tag(key)
                        }
                    }
                    Picker("性格",selection:$draft.voice) {
                        ForEach(voices.map { $0.0 }, id: \.self) { key in
                            Text(voices.first(where: { $0.0 == key })?.1 ?? key).tag(key)
                        }
                    }
                }
                if session.paired {
                    Section {
                        LabeledContent("聊几句") { TextField("12:20, 17:30",text:$chat).multilineTextAlignment(.trailing) }
                        LabeledContent("递纸条") { TextField("17:45",text:$paperTimes).multilineTextAlignment(.trailing) }
                        Stepper("每日自动出纸最多 \(draft.paper_limit) 张",value:$draft.paper_limit,in:0...10)
                        LabeledContent("安静开始") { TextField("22:00",text:$draft.quiet_start).multilineTextAlignment(.trailing) }
                        LabeledContent("安静结束") { TextField("08:00",text:$draft.quiet_end).multilineTextAlignment(.trailing) }
                    } header: { Text("主动来找我") } footer: { Text("使用工位时区 " + draft.timezone + "。每项最多三个时刻，留空关闭。") }
                }
                if !failure.isEmpty { Text(failure).foregroundStyle(.red) }
            }
            .navigationTitle("相处方式")
            .toolbar {
                ToolbarItem(placement:.cancellationAction) { Button("取消") { dismiss() } }
                ToolbarItem(placement:.confirmationAction) { Button("保存") {
                    draft.chat_times = splitTimes(chat); draft.paper_times = splitTimes(paperTimes)
                    let groups = [draft.chat_times,draft.paper_times]
                    guard groups.allSatisfy({ $0.count <= 3 && Set($0).count == $0.count }),
                          (groups.flatMap { $0 } + [draft.quiet_start,draft.quiet_end]).allSatisfy(validTime),
                          (1...24).contains(draft.name.trimmingCharacters(in:.whitespacesAndNewlines).count),
                          draft.address.count <= 20 else { failure = "请检查名字、称呼和时刻（HH:mm），同一组时刻须各不相同。"; return }
                    Task { if await session.apply(draft) { dismiss() } else { failure = session.notice ?? "保存失败，可以重试。" } }
                }.disabled(session.busy || (session.paired && !session.current)) }
            }
        }
    }
}
