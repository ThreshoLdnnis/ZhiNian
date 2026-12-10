import SwiftUI
import WebKit
import Speech
import AVFoundation

struct PaperInput: Identifiable {
    let id = UUID()
    var text = ""
    var source = "voice"
    var seconds = 0
}

@MainActor private final class PaperDictation {
    private let engine = AVAudioEngine()
    private var recognition: SFSpeechRecognitionTask?
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var activeID: UUID?
    private var hasTap = false
    func stop() {
        activeID = nil
        if engine.isRunning { engine.stop() }
        if hasTap { engine.inputNode.removeTap(onBus: 0); hasTap = false }
        request?.endAudio()
        recognition?.cancel()
        recognition = nil
        request = nil
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }
    func start(update: @escaping (String, Bool) -> Void) async throws {
        stop()
        let id = UUID()
        activeID = id
        let allowed = await withCheckedContinuation { continuation in
            SFSpeechRecognizer.requestAuthorization { continuation.resume(returning: $0 == .authorized) }
        }
        guard allowed, activeID == id else { throw StationError("未获得语音识别权限，可输入原话或使用示例。") }
        let mic = await withCheckedContinuation { continuation in
            AVAudioSession.sharedInstance().requestRecordPermission { continuation.resume(returning: $0) }
        }
        guard mic, activeID == id, let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "zh-CN")),
              recognizer.isAvailable else { throw StationError("麦克风或语音识别暂不可用。") }
        let audio = AVAudioSession.sharedInstance()
        try audio.setCategory(.record, mode: .measurement)
        try audio.setActive(true)
        let req = SFSpeechAudioBufferRecognitionRequest()
        req.shouldReportPartialResults = true
        if recognizer.supportsOnDeviceRecognition { req.requiresOnDeviceRecognition = true }
        let input = engine.inputNode
        let format = input.outputFormat(forBus: 0)
        guard format.sampleRate > 0, format.channelCount > 0 else { stop(); throw StationError("未找到音频输入。") }
        request = req
        input.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer,_ in req.append(buffer) }
        hasTap = true
        recognition = recognizer.recognitionTask(with: req) { [weak self] result,error in
            let text = result?.bestTranscription.formattedString ?? ""
            let finished = result?.isFinal == true || error != nil
            Task { @MainActor in
                guard let self, self.activeID == id else { return }
                update(text, finished)
                if finished { self.stop() }
            }
        }
        do { engine.prepare(); try engine.start() }
        catch { stop(); throw error }
    }
}

struct VoicePaperSheet: UIViewRepresentable {
    let input: PaperInput
    let session: DearbitSession
    let completion: (String?) -> Void

    @MainActor final class Coordinator: NSObject, WKScriptMessageHandlerWithReply, WKNavigationDelegate {
        let parent: VoicePaperSheet
        let dictation = PaperDictation()
        weak var web: WKWebView?
        private let connection: Pairing?
        init(_ parent: VoicePaperSheet) {
            self.parent = parent
            connection = parent.session.pairing
        }
        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            let session=parent.session
            let setup: [String:Any] = ["text":parent.input.text,"source":parent.input.source,"seconds":parent.input.seconds,
                "name":session.state.profile.name,"printReady":session.current && session.state.device.ready,
                "model":session.state.model.mode]
            webView.callAsyncJavaScript("window.openNativePaper(setup)", arguments:["setup":setup], in:nil, in:.page, completionHandler:nil)
        }
        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            let resource=Bundle.module.url(forResource:"PaperEditor",withExtension:"html")
            decisionHandler(action.request.url == resource ? .allow : .cancel)
        }
        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
            guard message.frameInfo.isMainFrame, message.frameInfo.request.url?.isFileURL == true,
                  let body=message.body as? [String:Any], let action=body["action"] as? String else {
                replyHandler(nil,"无效编辑器请求"); return
            }
            Task { @MainActor in
                let session=parent.session
                do {
                    switch action {
                    case "close":
                        dictation.stop(); replyHandler(true,nil); parent.completion(nil)
                    case "record-stop":
                        dictation.stop(); replyHandler(true,nil)
                    case "record-start":
                        try await dictation.start { [weak self] text,ended in
                            self?.web?.callAsyncJavaScript("window.receiveDictation(text,ended)",arguments:["text":text,"ended":ended],in:nil,in:.page,completionHandler:nil)
                        }
                        replyHandler(true,nil)
                    case "chat":
                        guard connection != nil, connection == session.pairing, let text=body["text"] as? String,
                              await session.submit(text,letter:false,voiceSeconds:body["seconds"] as? Int ?? 0) else {
                            throw StationError(session.notice ?? "请先配对工位。原话仍在编辑器里。")
                        }
                        replyHandler(true,nil); parent.completion(nil)
                    case "distill","save":
                        guard let pairing=connection, pairing==session.pairing, let payload=body["payload"] as? [String:Any] else {
                            throw StationError("请先配对工位，再保存或调用模型。")
                        }
                        let data=try JSONSerialization.data(withJSONObject:payload)
                        let route=action=="save" ? "letters/compose" : "letters/distill"
                        let response=try await StationAPI.call(pairing,route,method:"POST",body:data)
                        guard pairing==session.pairing else { throw StationError("工位已切换。") }
                        let result=try JSONSerialization.jsonObject(with:response)
                        if action=="distill" { replyHandler(result,nil);return }
                        guard let obj=result as? [String:Any],let id=obj["letter"] as? String else { throw StationError("工位没有返回信件编号。") }
                        if body["andPrint"] as? Bool == true {
                            do { _ = try await StationAPI.call(pairing,"letters/"+id+"/print",method:"POST") }
                            catch { session.notice="电子原件已保存。请在信匣查看发送状态。" }
                        }
                        await session.refresh()
                        replyHandler(true,nil);parent.completion(id)
                    default: throw StationError("未知操作。")
                    }
                } catch { replyHandler(nil,error.localizedDescription) }
            }
        }
    }
    func makeCoordinator() -> Coordinator { Coordinator(self) }
    func makeUIView(context:Context) -> WKWebView {
        let config=WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.userContentController.addScriptMessageHandler(context.coordinator,contentWorld:.page,name:"paperDraft")
        let web=WKWebView(frame:.zero,configuration:config)
        web.navigationDelegate=context.coordinator
        context.coordinator.web=web
        if let url=Bundle.module.url(forResource:"PaperEditor",withExtension:"html"){
            web.loadFileURL(url,allowingReadAccessTo:url.deletingLastPathComponent())
        }
        return web
    }
    func updateUIView(_ webView:WKWebView,context:Context){}
    static func dismantleUIView(_ view:WKWebView,coordinator:Coordinator){
        coordinator.dictation.stop()
        view.configuration.userContentController.removeScriptMessageHandler(forName:"paperDraft",contentWorld:.page)
    }
}
