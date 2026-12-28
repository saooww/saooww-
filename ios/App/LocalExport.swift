import SwiftUI
import UIKit

/// A user-requested export goes to Files, never to the widget container.
struct LocalExport {
    let url: URL

    init(text: String, format: String, proposed: String?) throws {
        let bytes: Data
        if format == "xlsx" || format == "pdf" {
            guard text.utf8.count <= 32 * 1024 * 1024, let data = Data(base64Encoded: text),
                  format == "pdf" ? data.starts(with: Data("%PDF-".utf8)) : data.starts(with: [80,75,3,4])
            else { throw Summary.Problem.invalid }
            bytes = data
        } else {
            bytes = Data(text.utf8)
        }
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent("ardessa-export-" + UUID().uuidString, isDirectory: true)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: false)
        var name = "ardessa-" + Summary.dayFormat().string(from: Date()) + "." + format
        if let proposed, proposed.range(of: #"^ardessa-[0-9-]{21}\.(pdf|xlsx)$"#, options: .regularExpression) != nil,
           proposed.hasSuffix("." + format) { name = proposed }
        url = folder.appendingPathComponent(name)
        do { try bytes.write(to: url, options: [.atomic, .completeFileProtection]) }
        catch { try? FileManager.default.removeItem(at: folder); throw error }
    }
}

struct ExportPicker: UIViewControllerRepresentable {
    let file: LocalExport
    let finish: (String) -> Void

    final class Coordinator: NSObject, UIDocumentPickerDelegate {
        let finish: (String) -> Void
        init(_ finish: @escaping (String) -> Void) { self.finish = finish }
        func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
            finish(urls.isEmpty ? "cancelled" : "saved")
        }
        func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) { finish("cancelled") }
    }
    func makeCoordinator() -> Coordinator { Coordinator(finish) }
    func makeUIViewController(context: Context) -> UIDocumentPickerViewController {
        let picker = UIDocumentPickerViewController(forExporting: [file.url], asCopy: true)
        picker.delegate = context.coordinator
        return picker
    }
    func updateUIViewController(_ controller: UIDocumentPickerViewController, context: Context) {}
}
