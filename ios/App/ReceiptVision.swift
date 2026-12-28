import Foundation
import ImageIO
import Vision

/// One ephemeral JPEG per scan. No files, network, logs or photo-library access.
enum ReceiptVision {
    private static let queue = DispatchQueue(label: "ardessa.receipt.vision", qos: .userInitiated)
    private static let maxBytes = 4 * 1024 * 1024

    static func read(base64: String?, reply: @escaping (Any?, String?) -> Void) {
        guard let base64, base64.utf8.count <= ((maxBytes + 2) / 3) * 4 else {
            reply(nil, "Invalid receipt")
            return
        }
        queue.async {
            let text = autoreleasepool { recognize(base64) }
            DispatchQueue.main.async {
                if let text { reply(text, nil) }
                else { reply(nil, "Receipt unavailable") }
            }
        }
    }

    private static func recognize(_ base64: String) -> String? {
        guard let data = Data(base64Encoded: base64), data.count <= maxBytes,
              data.starts(with: [0xff, 0xd8, 0xff]),
              let source = CGImageSourceCreateWithData(data as CFData, nil),
              let properties = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
              let width = properties[kCGImagePropertyPixelWidth] as? Int,
              let height = properties[kCGImagePropertyPixelHeight] as? Int,
              (1...2048).contains(width), (1...2048).contains(height) else { return nil }

        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.usesLanguageCorrection = true
        if let supported = try? request.supportedRecognitionLanguages() {
            let preferred = ["ru-RU", "en-US"].filter { supported.contains($0) }
            if !preferred.isEmpty { request.recognitionLanguages = preferred }
        }
        do {
            try VNImageRequestHandler(data: data, options: [:]).perform([request])
            let lines = request.results?.compactMap { $0.topCandidates(1).first?.string } ?? []
            return String(lines.joined(separator: "\n").prefix(12_000))
        } catch {
            return nil
        }
    }
}
