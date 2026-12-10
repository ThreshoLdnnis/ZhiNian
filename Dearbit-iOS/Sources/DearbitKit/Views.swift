import SwiftUI
import UIKit
import CoreTransferable
import UniformTypeIdentifiers

/// Optional tab container. Existing apps can put the three page views into their own tabs.
@MainActor public struct DearbitTabs: View {
    @StateObject private var session = DearbitSession()
    @Environment(\.scenePhase) private var phase
    @State private var selectedTab = 0
    @State private var linkedLetter: Letter?
    public init() {}
    public var body: some View {
        TabView(selection: $selectedTab) {
            NavigationStack { DearbitHome(session: session).toolbar(.hidden, for: .navigationBar) }.tabItem { Label("陪伴", systemImage: "house") }.tag(0)
            NavigationStack { DearbitInbox(session: session) }.tabItem { Label("信匣", systemImage: "envelope") }.tag(1)
            NavigationStack { DearbitSettings(session: session) }.tabItem { Label("设置", systemImage: "slider.horizontal.3") }.tag(2)
        }
        .onOpenURL { url in
            guard url.scheme == "dearbit", url.host == "letter", url.pathComponents.count == 2 else { return }
            let id = url.lastPathComponent
            selectedTab = 1
            Task {
                if let hit = session.widgetLetter(id) { linkedLetter = hit; return }
                await session.refresh()
                if let hit = session.widgetLetter(id) { linkedLetter = hit }
                else { session.notice = "这封信在当前工位中找不到。" }
            }
        }
        .sheet(item: $linkedLetter) { letter in
            NavigationStack {
                LetterDetail(session: session, letter: letter)
                    .toolbar { ToolbarItem(placement: .cancellationAction) { Button("完成") { linkedLetter = nil } } }
            }
        }
        .tint(Stationery.ink)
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

@MainActor public struct DearbitHome: View {
    @ObservedObject private var session: DearbitSession
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var text = ""
    @FocusState private var editing: Bool
    @State private var sendingLetter: Bool?
    @State private var composeLetter = false
    @State private var showChat = false
    @State private var showPairing = false
    @State private var deliveryID: String?
    @State private var editor: PaperInput?
    @State private var chatEditor: PaperInput?
    @State private var selectedLines = Set<Int>()
    @State private var choosingLines = false

    private var wordmark: some View {
        Text("dearbit.").font(.system(.largeTitle, design: .serif).weight(.semibold))
            .accessibilityAddTraits(.isHeader)
    }

    private var stationStatus: some View {
        Label(!session.paired ? "样本模式" : session.current ? "工位在线" : "正在重连",
              systemImage: !session.paired ? "book.closed" : session.current ? "link" : "arrow.triangle.2.circlepath")
            .font(.caption).foregroundStyle(.secondary)
    }

    private func sendDraft() {
        guard sendingLetter == nil else { return }
        let draft = text
        if composeLetter { editor=PaperInput(text:draft,source:"note");editing=false;return }
        let asLetter = composeLetter
        deliveryID = nil
        sendingLetter = asLetter
        editing = false
        Task {
            defer { sendingLetter = nil }
            let sent = await session.submit(draft, letter: asLetter)
            if sent {
                deliveryID = session.lastWrittenLetterID
                if text == draft { text = "" }
            }
        }
    }

    public init(session: DearbitSession) { self.session = session }

    public var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                ViewThatFits(in: .horizontal) {
                    HStack { wordmark; Spacer(); stationStatus }
                    VStack(alignment: .leading, spacing: 5) { wordmark; stationStatus }
                }
                CatAtDesk(profile: session.state.profile)
                if let last = session.state.messages.last(where: { $0.role == "assistant" }) {
                    Button { showChat = true } label: {
                        VStack(alignment: .leading, spacing: 6) {
                            HStack {
                                Text(session.state.profile.name).font(.caption.weight(.semibold))
                                Spacer()
                                Image(systemName: "text.bubble").font(.caption)
                            }.foregroundStyle(Stationery.ink)
                            Text(last.text).font(.body).lineLimit(3).multilineTextAlignment(.leading)
                        }
                        .padding(.vertical, 6).frame(maxWidth: .infinity, alignment: .leading)
                    }.buttonStyle(.plain).accessibilityHint("打开完整对话")
                    if let latest=session.state.messages.last(where:{$0.role=="user"}) {
                        Button("把刚才那句整理成便笺") {
                            editor=PaperInput(text:latest.text,source:(latest.voice_seconds ?? 0)>0 ? "voice" : "chat",seconds:latest.voice_seconds ?? 0)
                        }.font(.footnote)
                    }
                } else if !session.state.messages.isEmpty {
                    Button("查看对话") { showChat = true }
                }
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
            }
            .animation(reduceMotion ? nil : .easeOut(duration: 0.24), value: session.state.letters.first?.id)
            .padding(.horizontal, 22).padding(.vertical, 14)
            .frame(maxWidth: 560)
            .frame(maxWidth: .infinity)
        }
        .background(Stationery.desktop)
        .scrollDismissesKeyboard(.interactively)
        .safeAreaInset(edge: .bottom) {
            if session.paired {
                VStack(alignment: .leading, spacing: 4) {
                    if let writing = sendingLetter {
                        HStack(spacing: 8) {
                            ProgressView().controlSize(.small)
                            Text(writing ? "正在写这封信…" : "正在回你…")
                        }.font(.footnote).accessibilityElement(children: .combine)
                    } else if let id = deliveryID, let arrival = session.state.letters.first(where: { $0.id == id }) {
                        NavigationLink { LetterDetail(session: session, letter: arrival) } label: {
                            Label("拆开新信 · " + arrival.title, systemImage: "envelope.open")
                                .font(.subheadline.weight(.medium)).frame(minHeight: 44)
                        }
                    } else if composeLetter {
                        Text("写一张电子便笺").font(.footnote).foregroundStyle(.secondary)
                    }
                    HStack(spacing: 6) {
                        Button { composeLetter.toggle(); editing = true } label: {
                            Image(systemName: composeLetter ? "envelope.fill" : "envelope")
                                .frame(width: 44, height: 44)
                        }
                        .disabled(sendingLetter != nil)
                        .accessibilityLabel(composeLetter ? "切换到聊天" : "切换到写便笺")
                        TextField(composeLetter ? "纸条上写些什么？" : "和它说句话…", text: $text, axis: .vertical)
                            .focused($editing).lineLimit(1...4)
                        if text.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty {
                            Button { editor=PaperInput() } label: { Image(systemName:"mic").frame(width:44,height:44) }
                                .accessibilityLabel("语音输入")
                        } else {
                        Button { sendDraft() } label: {
                            Image(systemName: "arrow.up.circle.fill").font(.title2).frame(width: 44, height: 44)
                        }
                        .accessibilityLabel("发送")
                        .disabled(text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
                                  || text.count > 2000 || !session.current || session.busy || sendingLetter != nil)
                        }
                    }
                }.padding(.horizontal, 16).padding(.vertical, 6).background(.regularMaterial)
            } else {
                Button { showPairing = true } label: {
                    Label("配对工位，开始写信", systemImage: "link").frame(minHeight: 44)
                }.buttonStyle(.bordered).tint(Stationery.ink)
                .padding(.vertical, 6).frame(maxWidth: .infinity).background(Stationery.desktop)
            }
        }
        .navigationTitle("陪伴").navigationBarTitleDisplayMode(.inline)
        .onChange(of: session.pairing) { _ in deliveryID = nil; text = "" }
        .sheet(isPresented: $showPairing) { PairStation(session: session) }
        .sheet(item:$editor) { request in
            VoicePaperSheet(input:request,session:session){ id in
                if let id { deliveryID=id;if request.text==text {text=""} }
                editor=nil
            }
        }
        .sheet(isPresented: $showChat) {
            NavigationStack {
                ScrollViewReader { reader in
                    ScrollView {
                        LazyVStack(alignment: .leading, spacing: 18) {
                            ForEach(session.state.messages) { line in
                                VStack(alignment: .leading, spacing: 4) {
                                    Text(line.role == "user" ? "你" : session.state.profile.name)
                                        .font(.caption).foregroundStyle(.secondary)
                                    Text(line.text).textSelection(.enabled)
                                    if choosingLines {
                                        Button(selectedLines.contains(line.id) ? "已选中" : "选择这条"){
                                            if !selectedLines.insert(line.id).inserted {selectedLines.remove(line.id)}
                                        }.font(.caption)
                                    } else {
                                        Button(line.requestsDraft ? "打开便笺草稿" : "整理成便笺"){ chatEditor=PaperInput(text:line.text,source:(line.voice_seconds ?? 0)>0 ? "voice":"chat",seconds:line.voice_seconds ?? 0) }.font(.caption)
                                    }
                                }
                                .padding(12)
                                .background(line.role == "user" ? Stationery.ink.opacity(0.09) : Stationery.sheet,
                                            in: RoundedRectangle(cornerRadius: 14))
                                .frame(maxWidth: .infinity, alignment: line.role == "user" ? .trailing : .leading)
                                .id(line.id)
                            }
                        }.padding()
                    }
                    .background(Stationery.desktop)
                    .onAppear {
                        if let last = session.state.messages.last { reader.scrollTo(last.id, anchor: .bottom) }
                    }
                }.navigationTitle("对话").toolbar {
                    ToolbarItem(placement:.navigationBarLeading){Button(choosingLines ? "取消多选":"多选"){choosingLines.toggle();selectedLines.removeAll()}}
                    ToolbarItem(placement:.navigationBarTrailing){Button("完成"){showChat=false}}
                }.safeAreaInset(edge:.bottom){
                    if choosingLines {
                        Button("合并整理（\(selectedLines.count)）"){
                            let lines=session.state.messages.filter{selectedLines.contains($0.id)}
                            let seconds=lines.reduce(0){$0+($1.voice_seconds ?? 0)}
                            let combined=lines.map(\.text).joined(separator:"\n")
                            guard combined.utf16.count <= 4000 else {session.notice="单次整理限 4000 字，请减少选中的消息。";return}
                            chatEditor=PaperInput(text:combined,source:seconds>0 ? "voice":"chat",seconds:seconds)
                        }.disabled(selectedLines.isEmpty).padding()
                    }
                }.sheet(item:$chatEditor){ request in VoicePaperSheet(input:request,session:session){ id in
                    chatEditor=nil;if let id { deliveryID=id;showChat=false }
                } }
            }
        }
        .refreshable { await session.refresh() }
    }
}

@MainActor public struct DearbitInbox: View {
    @ObservedObject private var session: DearbitSession
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var filter = InboxFilter.all
    @State private var query = ""

    public init(session: DearbitSession) { self.session = session }

    private var matches: [Letter] {
        let term = query.trimmingCharacters(in: .whitespacesAndNewlines)
        return session.state.letters.filter {
            letter in
            let text = letter.title + " " + (letter.body ?? "")
            return filter.includes(letter) && term.split(whereSeparator: { $0.isWhitespace })
                .allSatisfy { text.localizedStandardContains(String($0)) }
        }.sorted { a,b in
            if (a.pinned == true) != (b.pinned == true) { return a.pinned == true }
            return a.created == b.created ? a.id > b.id : a.created > b.created
        }
    }

    private var filterPicker: some View {
        Picker("筛选信件", selection: $filter) {
            ForEach(InboxFilter.allCases) { Text($0.rawValue).tag($0) }
        }
    }

    public var body: some View {
        List {
            Section {
                if typeSize.isAccessibilitySize { filterPicker.pickerStyle(.menu) }
                else { filterPicker.pickerStyle(.segmented) }
            }.listRowBackground(Color.clear).listRowSeparator(.hidden)
            if matches.isEmpty {
                VStack(alignment: .leading, spacing: 8) {
                    Text(session.state.letters.isEmpty ? "信匣还是空的" : "这里暂时没有信").font(.headline)
                    if session.state.letters.isEmpty {
                        Text("在陪伴页点信封，写下第一张便笺。").foregroundStyle(.secondary)
                    } else {
                        Button("查看全部信件") { query = ""; filter = .all }
                    }
                }.padding(.vertical, 12).listRowBackground(Stationery.sheet)
            } else {
                Section {
                    ForEach(matches) { letter in
                        NavigationLink { LetterDetail(session: session, letter: letter) } label: {
                            VStack(alignment: .leading, spacing: 7) {
                                Text(Date(timeIntervalSince1970: letter.created), style: .date)
                                    .font(.caption).foregroundStyle(.secondary)
                                HStack {
                                    if letter.pinned == true { Image(systemName: "pin.fill").accessibilityLabel("置顶") }
                                    if letter.favorite == true { Image(systemName: "bookmark.fill").accessibilityLabel("已收藏") }
                                    Text(letter.title)
                                }.font(.system(.title3, design: .serif).weight(.semibold))
                                Label(letter.status, systemImage: letter.statusSymbol)
                                    .font(.footnote).foregroundStyle(.secondary)
                            }.padding(.vertical, 6)
                        }.listRowBackground(Stationery.sheet)
                    }
                } header: { if !session.paired { Text("样本信件") } }
            }
        }
        .scrollContentBackground(.hidden).background(Stationery.desktop)
        .navigationTitle("信匣")
        .searchable(text: $query, prompt: "搜索标题或正文")
        .refreshable { await session.refresh() }
    }
}

private struct ReceiptPNG: Transferable {
    let bytes: Data
    static var transferRepresentation: some TransferRepresentation {
        DataRepresentation(exportedContentType: .png) { (receipt: ReceiptPNG) in receipt.bytes }
    }
}

private struct LoadedSlip {
    let image: UIImage
    let file: ReceiptPNG
}

@MainActor private struct LetterDetail: View {
    @ObservedObject var session: DearbitSession
    var letter: Letter
    @State private var slip: LoadedSlip?
    @State private var errorText: String?
    @State private var attempts = 0
    @State private var original: String?
    @State private var showOriginal = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var actionBody: Data? { try? JSONEncoder().encode(["attempt":latest.attempt ?? 1]) }
    private var latest: Letter { session.state.letters.first(where: { $0.id == letter.id }) ?? letter }

    var body: some View {
        ScrollView {
            VStack(spacing: 18) {
                if let slip {
                    Image(uiImage: slip.image).resizable().interpolation(.none).scaledToFit()
                        .frame(maxWidth: 384)
                        .padding(.horizontal, 12).padding(.vertical, 18)
                        .background(Color.white, in: SlipOutline())
                        .shadow(color: .black.opacity(0.10), radius: 5, y: 3)
                        .transition(reduceMotion ? .identity : .offset(y: -8).combined(with: .opacity))
                        .accessibilityLabel(latest.title + "的小票原图")
                } else if let errorText {
                    Text(errorText)
                    Button("重新读取小票") { attempts += 1 }
                } else { ProgressView("读取小票") }

                HStack {
                    Button { Task { await session.mark(latest,field: "favorite",on: latest.favorite != true) } } label: {
                        Label(latest.favorite == true ? "取消收藏" : "收藏", systemImage: latest.favorite == true ? "bookmark.fill" : "bookmark")
                    }
                    Button { Task { await session.mark(latest,field: "pinned",on: latest.pinned != true) } } label: {
                        Label(latest.pinned == true ? "取消置顶" : "置顶", systemImage: latest.pinned == true ? "pin.fill" : "pin")
                    }
                }.buttonStyle(.bordered).disabled(session.busy || (session.paired && !session.current))
                if latest.source_seconds != nil {
                    DisclosureGroup("整理前的原话",isExpanded:$showOriginal) {
                        Text(original ?? "正在读取…").font(.footnote).textSelection(.enabled)
                            .task {
                                guard original==nil, let pairing=session.pairing else { return }
                                do{
                                    let data=try await StationAPI.call(pairing,"letters/"+latest.id+"/source")
                                    let map=try JSONSerialization.jsonObject(with:data) as? [String:Any]
                                    original=map?["raw"] as? String
                                }catch{original=error.localizedDescription}
                            }
                    }
                }
                Label(latest.status, systemImage: latest.statusSymbol)
                    .font(.subheadline).foregroundStyle(latest.state == "confirmed" ? Stationery.seal : Stationery.ink)
                if session.paired && !session.current {
                    Text("工位离线，重新连接后可以打印。")
                        .font(.footnote).foregroundStyle(.secondary)
                } else if session.paired {
                    if latest.state == nil && !session.state.device.ready {
                        Text("请先在工位配置打印机，这封信已经保存在信匣。")
                            .font(.footnote).foregroundStyle(.secondary)
                    }
                    if latest.state == nil && session.state.device.ready {
                        Button {
                            Task { _ = await session.action("letters/" + latest.id + "/print") }
                        } label: { Label("交给打印机", systemImage: "printer") }
                        .buttonStyle(.borderedProminent)
                        .disabled(session.busy || slip == nil)
                    }
                    if latest.state == "unknown", let job = latest.job {
                        Text("请检查实物，避免重印。").font(.subheadline.weight(.medium))
                        Button("纸已经出来了") {
                            Task { _ = await session.action("jobs/" + job + "/confirm", "POST", actionBody) }
                        }.disabled(session.busy)
                    }
                    if let detail = latest.detail, latest.state != "submitted" { Text(detail).font(.footnote).foregroundStyle(.secondary) }
                }
                if let slip {
                    ShareLink(item: slip.file, preview: SharePreview(latest.title, image: Image(uiImage: slip.image))) {
                        Label("分享小票原图", systemImage: "square.and.arrow.up")
                            .font(.subheadline).frame(minHeight: 44)
                    }
                }
                if session.paired, session.current, let job = latest.job,
                   ["submitted","confirmed","unknown","failed","expired"].contains(latest.state ?? "") {
                    Button(InboxFilter.paper.includes(latest) ? "没出纸？重新发送" :
                           latest.state == "unknown" ? "确认没出纸，重新发送" : "重新发送") {
                        Task { _ = await session.action("jobs/" + job + "/retry", "POST", actionBody) }
                    }.font(.footnote).disabled(session.busy || !session.state.device.ready)
                }
            }.frame(maxWidth: 500).padding(22).frame(maxWidth: .infinity)
            .animation(reduceMotion ? nil : .easeOut(duration: 0.22), value: slip != nil)
        }
        .background(Stationery.desktop)
        .navigationTitle(latest.title).navigationBarTitleDisplayMode(.inline)
        .toolbar(.visible, for: .navigationBar)
        .task(id: String(attempts) + letter.id + (session.pairing?.url.absoluteString ?? "")) {
            slip = nil
            errorText = nil
            do {
                let data: Data
                if letter.id == "sample" && !session.paired,
                   let url = Bundle.module.url(forResource: "SampleReceipt", withExtension: "png") {
                    data = try Data(contentsOf: url)
                } else if let cached = session.widgetImage(letter.id) {
                    data = cached
                } else if let pairing = session.pairing {
                    data = try await StationAPI.call(pairing, "letters/" + letter.id + "/image")
                } else {
                    throw StationError("请重新打开这封信。")
                }
                try Task.checkCancellation()
                guard let image = UIImage(data: data) else { throw StationError("未能读取小票原图。") }
                slip = LoadedSlip(image: image, file: ReceiptPNG(bytes: data))
            } catch {
                if !Task.isCancelled { errorText = error.localizedDescription }
            }
        }
    }
}
