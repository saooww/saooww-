import SwiftUI
import WebKit
import WidgetKit

struct DashboardView: UIViewRepresentable {
    let bridge: DashboardBridge

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.userContentController.addScriptMessageHandler(bridge, contentWorld: .page, name: "ardessaVoice")
        config.userContentController.addScriptMessageHandler(bridge, contentWorld: .page, name: "ardessaWidgets")
        config.userContentController.addScriptMessageHandler(bridge, contentWorld: .page, name: "ardessaExport")
        config.userContentController.addScriptMessageHandler(bridge, contentWorld: .page, name: "ardessaReceipt")
        let view = WKWebView(frame: .zero, configuration: config)
        view.navigationDelegate = bridge
        view.isOpaque = false
        view.backgroundColor = .black
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.scrollView.bounces = false
        bridge.attach(view)
        return view
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}
    static func dismantleUIView(_ uiView: WKWebView, coordinator: ()) {
        uiView.configuration.userContentController.removeScriptMessageHandler(forName: "ardessaReceipt", contentWorld: .page)
        uiView.configuration.userContentController.removeScriptMessageHandler(forName: "ardessaVoice", contentWorld: .page)
        uiView.configuration.userContentController.removeScriptMessageHandler(forName: "ardessaWidgets", contentWorld: .page)
        uiView.configuration.userContentController.removeScriptMessageHandler(forName: "ardessaExport", contentWorld: .page)
    }
}

@MainActor
final class DashboardBridge: NSObject, ObservableObject, WKNavigationDelegate, WKScriptMessageHandlerWithReply {
    let voice = LocalDictation()
    @Published var showImport = false
    @Published var exportFile: LocalExport?
    private var completion: ((Any?, String?) -> Void)?

    func finishExport(_ result: String) {
        let reply = completion
        completion = nil
        if let file = exportFile { try? FileManager.default.removeItem(at: file.url.deletingLastPathComponent()) }
        exportFile = nil
        reply?(result, nil)
    }
    private weak var view: WKWebView?
    private let bundled = Bundle.main.url(forResource: "Ardessa", withExtension: "html")
    private var ready = false
    private var pendingRoute: QuickRoute?
    private var readingReceipt = false

    func attach(_ view: WKWebView) {
        voice.cancel()
        self.view = view
        ready = false
        QuickActions.shared.connect(self)
        if let bundled {
            view.loadFileURL(bundled, allowingReadAccessTo: bundled)
        }
    }

    private func local(_ url: URL?) -> Bool {
        guard let url, url.isFileURL, let bundled else { return false }
        return url.standardizedFileURL.path == bundled.standardizedFileURL.path
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard action.targetFrame?.isMainFrame == true, local(action.request.url) else {
            decisionHandler(.cancel)
            return
        }
        ready = false
        decisionHandler(.allow)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { attach(webView) }

    func requestExpense() { request(.expense) }

    func request(_ route: QuickRoute) {
        pendingRoute = route
        deliver()
    }

    func resume() {
        if ready { view?.evaluateJavaScript("window.dispatchEvent(new Event('ardessa-resume'))") }
        deliver()
    }

    private func deliver() {
        guard let route = pendingRoute, ready, let view, !showImport, exportFile == nil,
              UIApplication.shared.applicationState == .active else { return }
        pendingRoute = nil
        view.evaluateJavaScript("window.dispatchEvent(new Event('ardessa-\(route.rawValue)'))")
    }

    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame,
              let source = message.frameInfo.request.url, local(source), source.query == nil,
              let body = message.body as? [String:Any], let op = body["op"] as? String else {
            replyHandler(nil, "Unsupported document")
            return
        }
        if message.name == "ardessaReceipt" {
            guard op == "read", ready, !readingReceipt, !showImport, exportFile == nil,
                  UIApplication.shared.applicationState == .active else {
                replyHandler(nil, "Receipt unavailable")
                return
            }
            readingReceipt = true
            ReceiptVision.read(base64: body["base64"] as? String) { [weak self] value, error in
                self?.readingReceipt = false
                replyHandler(value, error)
            }
            return
        }
        if message.name == "ardessaVoice" {
            if op == "stop" { voice.cancel(); replyHandler("ok", nil) }
            else if op == "listen", ready, !showImport, exportFile == nil { voice.listen(replyHandler) }
            else { replyHandler(nil, "Voice unavailable") }
            return
        }
        if message.name == "ardessaExport" {
            guard completion == nil, op == "save", let data = body["text"] as? String,
                  let format = body["format"] as? String, ["ics","json","pdf","xlsx"].contains(format) else {
                replyHandler(nil, "Invalid export")
                return
            }
            do {
                let item = try LocalExport(text: data, format: format, proposed: body["name"] as? String)
                completion = replyHandler
                exportFile = item
            } catch { replyHandler(nil, "Export unavailable") }
            return
        }
        guard message.name == "ardessaWidgets" else { replyHandler(nil, "Unsupported message"); return }
        do {
            switch op {
            case "ready":
                ready = true
                deliver()
            case "manual":
                showImport = true
            case "clear":
                try GroupStore.clear()
                WidgetCenter.shared.reloadAllTimelines()
            case "sync":
                guard let payload = body["payload"] as? String,
                      let amounts = body["amounts"] as? Bool,
                      payload.utf8.count <= Summary.maxBytes * 7 else { throw Summary.Problem.invalid }
                try GroupStore.update(Data(payload.utf8), showAmounts: amounts)
                WidgetCenter.shared.reloadAllTimelines()
            default:
                throw Summary.Problem.invalid
            }
            replyHandler("ok", nil)
        } catch {
            if op == "sync" {
                try? GroupStore.clear()
                WidgetCenter.shared.reloadAllTimelines()
            }
            replyHandler(nil, "Widget update unavailable")
        }
    }
}
