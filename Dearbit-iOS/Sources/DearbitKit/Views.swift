import SwiftUI
import UIKit

private let ink = Color(red: 0.30, green: 0.41, blue: 0.39)
private let canvas = Color(uiColor: .systemGroupedBackground)
private let paper = Color(uiColor: .secondarySystemGroupedBackground)

/// Optional tab container. Existing apps can put the three page views into their own tabs.
@MainActor public struct DearbitTabs: View {
    @StateObject private var session = DearbitSession()
    @Environment(\.scenePhase) private var phase
    public init() {}
    public var body: some View {
        TabView {
            NavigationStack { DearbitHome(session: session) }.tabItem { Label("陪伴", systemImage: "house") }
            NavigationStack { DearbitInbox(session: session) }.tabItem { Label("信匣", systemImage: "envelope") }
            NavigationStack { DearbitSettings(session: session) }.tabItem { Label("设置", systemImage: "slider.horizontal.3") }
        }
        .tint(ink)
        .task(id: phase) {
            guard phase == .active else { return }
            while !Task.isCancelled {
                await session.refresh()
                do { try await Task.sleep(nanoseconds: 4_000_000_000) } catch { return }
            }
        }
        .alert("工位消息", isPresented: Binding(get: { session.notice != nil }, set: { if !$0 { session.notice = nil } })) {
            Button("好") { session.notice = nil }
        } message: { Text(session.notice ?? "") }
    }
}

@MainActor private struct LetterThumbnail: View {
    @ObservedObject var session: DearbitSession
    let letter: Letter
    @State private var image: UIImage?
    var body: some View {
        Group {
            if let image { Image(uiImage:image).resizable().scaledToFit() }
            else { Image(systemName:"envelope.open") }
        }
        .frame(width:65,height:54)
        .accessibilityHidden(true)
        .task(id: letter.id + (session.pairing?.url.absoluteString ?? "")) {
            image = nil
            if letter.id == "sample", let url = Bundle.module.url(forResource:"SampleReceipt",withExtension:"png") {
                image = UIImage(contentsOfFile:url.path)
            } else if let p = session.pairing, let data = try? await StationAPI.call(p,"letters/" + letter.id + "/image"), !Task.isCancelled {
                image = UIImage(data:data)
            }
        }
    }
}

private struct Portrait: View {
    var breed: String
    var pose: String
    var body: some View {
        Group {
            if let url = Bundle.module.url(forResource: breed + "-" + pose, withExtension: "png", subdirectory: "Cats"),
               let image = UIImage(contentsOfFile: url.path) {
                Image(uiImage: image).resizable().scaledToFit()
            } else { Image(systemName: "pawprint").font(.largeTitle) }
        }
    }
}

@MainActor public struct DearbitHome: View {
    @ObservedObject private var session: DearbitSession
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var text = ""
    @State private var pose = "idle"
    @State private var motion = 0
    @State private var composeLetter = false
    @State private var showChat = false
    public init(session: DearbitSession) { self.session = session }

    public var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                HStack {
                    Text("dearbit.").font(.system(size: 36, weight: .semibold, design: .serif))
                    Spacer()
                    Text(!session.paired ? "样本模式" : session.current ? "工位在线" : "正在重连")
                        .font(.caption).foregroundStyle(.secondary)
                }
                VStack(spacing: 6) {
                    Button {
                        pose = pose == "greet" ? "stretch" : "greet"
                        motion += 1
                    } label: {
                        Portrait(breed: session.state.profile.breed, pose: pose)
                            .frame(maxWidth: 250).frame(height: 200)
                            .scaleEffect(!reduceMotion && pose == "greet" ? 1.025 : 1)
                            .animation(reduceMotion ? nil : .easeOut(duration: 0.20), value: pose)
                    }
                    .buttonStyle(.plain).accessibilityLabel("摸摸" + session.state.profile.name)
                    .contextMenu {
                        Button("伸个懒腰") { pose = "stretch"; motion += 1 }
                        Button("打个盹") { pose = "sleep"; motion += 1 }
                    }
                    Text(session.state.profile.name).font(.title2.weight(.semibold))
                    Text(pose == "greet" ? "向你抬了抬爪" : pose == "stretch" ? "伸了个懒腰" : pose == "sleep" ? "打个盹" : "在桌边陪你").font(.subheadline).foregroundStyle(.secondary)
                }.frame(maxWidth: .infinity)
                .task(id: motion) {
                    guard motion > 0 else { return }
                    do { try await Task.sleep(nanoseconds: 1_800_000_000); pose = "idle" } catch {}
                }
                if let last = session.state.messages.last(where: { $0.role == "assistant" }) {
                    Text(last.text).padding(14).background(paper, in: RoundedRectangle(cornerRadius: 17))
                }
                if !session.state.messages.isEmpty { Button("查看对话") { showChat = true }.font(.subheadline) }
                ForEach(session.state.suggestions) { suggestion in
                    VStack(alignment: .leading, spacing: 8) {
                        Text(suggestion.kind == "remind" ? "确认这项提醒？" : "记住这件事？").font(.headline)
                        Text(suggestion.text)
                        if let due = suggestion.due { Text(due).font(.caption) }
                        HStack {
                            Button("确认") { Task { _ = await session.action("suggestions/" + suggestion.id + "/accept") } }
                            Button("略过") { Task { _ = await session.action("suggestions/" + suggestion.id + "/dismiss") } }
                        }.disabled(session.busy || !session.current)
                    }
                }
                if let latest = session.state.letters.first {
                    NavigationLink { LetterDetail(session: session, letter: latest) } label: {
                        HStack {
                            LetterThumbnail(session: session, letter: latest)
                            VStack(alignment: .leading) {
                                Text("最近一封").font(.caption).foregroundStyle(.secondary)
                                Text(latest.title).font(.headline)
                            }
                            Spacer()
                            Image(systemName: "chevron.right").font(.caption)
                        }.padding().background(paper, in: RoundedRectangle(cornerRadius: 14))
                    }.buttonStyle(.plain)
                }
            }.padding()
        }
        .background(canvas)
        .safeAreaInset(edge: .bottom) {
            if session.paired {
                VStack(alignment: .leading, spacing: 7) {
                    if composeLetter { Text("写一张电子便笺").font(.caption).foregroundStyle(.secondary) }
                    HStack {
                        Button { composeLetter.toggle() } label: { Image(systemName: composeLetter ? "envelope.fill" : "envelope") }
                            .accessibilityLabel("切换聊天与写便笺")
                        TextField(composeLetter ? "纸条上写些什么？" : "和它说句话…", text: $text, axis: .vertical)
                            .lineLimit(1...4)
                        Button {
                            let draft = text
                            Task { if await session.submit(draft,letter:composeLetter), text == draft { text = "" } }
                        } label: { Image(systemName: "arrow.up.circle.fill").font(.title2) }
                        .accessibilityLabel("发送").disabled(text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || text.count > 2000 || !session.current || session.busy)
                    }
                }.padding().background(.regularMaterial)
            } else { Text("在「设置」配对工位后，就能聊天和写信。").font(.footnote).foregroundStyle(.secondary).padding(10) }
        }
        .navigationTitle("陪伴").navigationBarTitleDisplayMode(.inline)
        .sheet(isPresented: $showChat) {
            NavigationStack {
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 10) {
                        ForEach(session.state.messages) { m in
                            VStack(alignment: .leading) {
                                Text(m.role == "user" ? "你" : session.state.profile.name).font(.caption).foregroundStyle(.secondary)
                                Text(m.text).textSelection(.enabled)
                            }.frame(maxWidth: .infinity,alignment: m.role == "user" ? .trailing : .leading)
                        }
                    }.padding()
                }.navigationTitle("对话").toolbar { Button("完成") { showChat = false } }
            }
        }
        .refreshable { await session.refresh() }
    }
}

@MainActor public struct DearbitInbox: View {
    @ObservedObject private var session: DearbitSession
    public init(session: DearbitSession) { self.session = session }
    public var body: some View {
        List {
            if !session.paired { Text("样本信件").font(.footnote).foregroundStyle(.secondary) }
            if session.state.letters.isEmpty { Text("收到的第一封信会放在这里。").foregroundStyle(.secondary) }
            ForEach(session.state.letters) { letter in
                NavigationLink { LetterDetail(session: session,letter:letter) } label: {
                    VStack(alignment: .leading, spacing: 5) {
                        Text(letter.title).font(.headline)
                        Text(letter.status).font(.subheadline).foregroundStyle(.secondary)
                        Text(Date(timeIntervalSince1970: letter.created),style:.date).font(.caption).foregroundStyle(.secondary)
                    }.padding(.vertical,4)
                }
            }
        }.navigationTitle("信匣").refreshable { await session.refresh() }
    }
}

@MainActor private struct LetterDetail: View {
    @ObservedObject var session: DearbitSession
    var letter: Letter
    @State private var image: UIImage?
    @State private var errorText: String?
    @State private var attempts = 0
    private var latest: Letter { session.state.letters.first(where: { $0.id == letter.id }) ?? letter }
    var body: some View {
        ScrollView {
            VStack(spacing: 16) {
                if let image {
                    Image(uiImage: image).resizable().interpolation(.none).scaledToFit().frame(maxWidth: 384)
                        .accessibilityLabel(latest.title + "的小票原图")
                } else if let errorText {
                    Text(errorText); Button("重新读取小票") { attempts += 1 }
                } else { ProgressView("读取小票") }
                Text(latest.status).foregroundStyle(.secondary)
                if session.paired && session.current {
                    if latest.state == nil && session.state.device.ready {
                        Button("交给打印机") { Task { _ = await session.action("letters/" + latest.id + "/print") } }.buttonStyle(.borderedProminent)
                    }
                    if let job = latest.job, ["unknown","submitted"].contains(latest.state ?? "") {
                        Button("我看到出纸了") { Task { _ = await session.action("jobs/" + job + "/confirm") } }.buttonStyle(.bordered)
                    }
                    if let detail = latest.detail { Text(detail).font(.footnote) }
                }
            }.padding().frame(maxWidth: .infinity)
        }
        .disabled(session.busy)
        .navigationTitle(latest.title).navigationBarTitleDisplayMode(.inline)
        .task(id: String(attempts) + letter.id + (session.pairing?.url.absoluteString ?? "")) {
            image = nil; errorText = nil
            do {
                if letter.id == "sample", let url = Bundle.module.url(forResource: "SampleReceipt", withExtension: "png") {
                    image = UIImage(contentsOfFile: url.path)
                } else if let p = session.pairing {
                    let data = try await StationAPI.call(p,"letters/" + letter.id + "/image")
                    try Task.checkCancellation()
                    image = UIImage(data: data)
                }
                if image == nil { errorText = "未能读取小票原图。" }
            } catch { if !Task.isCancelled { errorText = error.localizedDescription } }
        }
    }
}
