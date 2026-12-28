import AVFoundation
import Speech
import UIKit

/// A one-shot local transcript. The JS caller can only open a draft.
@MainActor
final class LocalDictation {
    typealias Reply = (Any?, String?) -> Void
    private var completion: Reply?
    private var recognizer: SFSpeechRecognizer?
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var recognition: SFSpeechRecognitionTask?
    private var engine: AVAudioEngine?
    private var generation = UUID()
    private var quiet: Task<Void, Never>?
    private var limit: Task<Void, Never>?
    private var activeSession = false
    private var last = ""

    func listen(_ reply: @escaping Reply) {
        guard completion == nil, UIApplication.shared.applicationState == .active,
              let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "ru-RU")),
              recognizer.supportsOnDeviceRecognition else {
            reply(nil, "On-device dictation unavailable")
            return
        }
        let id = UUID()
        generation = id
        completion = reply
        self.recognizer = recognizer
        limit = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 24_000_000_000)
            guard !Task.isCancelled, self?.generation == id else { return }
            self?.cancel()
        }
        SFSpeechRecognizer.requestAuthorization { [weak self] status in
            DispatchQueue.main.async {
                guard let self, self.generation == id else { return }
                guard status == .authorized else { self.cancel(); return }
                AVAudioApplication.requestRecordPermission { [weak self] allowed in
                    DispatchQueue.main.async {
                        guard let self, self.generation == id else { return }
                        guard allowed else { self.cancel(); return }
                        self.startIfActive(id: id)
                    }
                }
            }
        }
    }

    private func startIfActive(id: UUID, retries: Int = 10) {
        guard id == generation else { return }
        // iOS may still be dismissing the permission prompt.
        if UIApplication.shared.applicationState == .inactive, retries > 0 {
            DispatchQueue.main.asyncAfter(deadline: .now()+0.1) { [weak self] in
                self?.startIfActive(id: id, retries: retries-1)
            }
            return
        }
        guard UIApplication.shared.applicationState == .active, let recognizer,
              recognizer.supportsOnDeviceRecognition, recognizer.isAvailable else {
            cancel()
            return
        }
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playAndRecord, mode: .measurement, options: [.defaultToSpeaker])
            try session.setActive(true)
            activeSession = true
            let engine = AVAudioEngine()
            let audio = engine.inputNode
            let format = audio.outputFormat(forBus: 0)
            guard format.sampleRate > 0, format.channelCount > 0 else { cancel(); return }
            let request = SFSpeechAudioBufferRecognitionRequest()
            request.requiresOnDeviceRecognition = true
            request.shouldReportPartialResults = true
            request.taskHint = .dictation
            self.request = request
            self.engine = engine
            audio.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
                request.append(buffer)
            }
            recognition = recognizer.recognitionTask(with: request) { [weak self] result, error in
                let text = result?.bestTranscription.formattedString ?? ""
                let final = result?.isFinal == true
                let failed = error != nil
                DispatchQueue.main.async {
                    guard let self, id == self.generation else { return }
                    if final && !text.isEmpty { self.finish(text); return }
                    if failed { self.cancel(); return }
                    if text.isEmpty || self.last == text { return }
                    self.last = text
                    self.quiet?.cancel()
                    self.quiet = Task { [weak self] in
                        try? await Task.sleep(nanoseconds: 1_750_000_000)
                        guard !Task.isCancelled, self?.generation == id else { return }
                        self?.finish(text)
                    }
                }
            }
            engine.prepare()
            try engine.start()
        } catch { cancel() }
    }

    func cancel() { finish(nil) }

    private func finish(_ transcript: String?) {
        generation = UUID()
        quiet?.cancel()
        limit?.cancel()
        let reply = completion
        completion = nil
        engine?.stop()
        engine?.inputNode.removeTap(onBus: 0)
        request?.endAudio()
        recognition?.cancel()
        request = nil
        recognition = nil
        recognizer = nil
        engine = nil
        last = ""
        if activeSession {
            let session = AVAudioSession.sharedInstance()
            try? session.setActive(false, options: .notifyOthersOnDeactivation)
            try? session.setCategory(.ambient, mode: .default)
            activeSession = false
        }
        if let text = transcript, text.count <= 240, UIApplication.shared.applicationState == .active {
            reply?(text, nil)
        } else {
            reply?(nil, "Dictation unavailable")
        }
    }
}
