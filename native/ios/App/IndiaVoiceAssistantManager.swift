import Foundation
import AVFoundation
import Speech
import Security
import LocalAuthentication
import AppIntents

/**
 * INDIA AI Native iOS Voice Assistant Manager
 *
 * Apple OS Capabilities & Honest System Boundaries:
 * - SUPPORTED:
 *   1. Foreground live speech listening via AVAudioEngine + SFSpeechRecognizer (hi-IN / en-IN).
 *   2. Siri AppIntents shortcut ("Hey Siri, ask INDIA") + iPhone Action Button + Lock-Screen Widget.
 *   3. Encrypted speaker template storage in iOS Keychain (kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly).
 *   4. Face ID / Touch ID / Passcode step-up verification via LAContext for sensitive actions.
 *
 * - RESTRICTED BY APPLE iOS:
 *   - Apple does NOT allow third-party apps to run continuous always-on custom wake-word ("Hey INDIA")
 *     microphone detection when the app is terminated, suspended in background, or screen-locked.
 */
@available(iOS 16.0, *)
final class IndiaVoiceAssistantManager: NSObject {

    private let audioEngine = AVAudioEngine()
    private var recognitionTask: SFSpeechRecognitionTask?
    private let keychainAccount = "ai.india.owner.voice.template.v1"

    func requestPermissions(completion: @escaping (Bool) -> Void) {
        SFSpeechRecognizer.requestAuthorization { speechStatus in
            AVAudioSession.sharedInstance().requestRecordPermission { micAllowed in
                DispatchQueue.main.async {
                    completion(speechStatus == .authorized && micAllowed)
                }
            }
        }
    }

    func startForegroundListening(localeId: String = "en-IN", onPartial: @escaping (String, Bool) -> Void, onError: @escaping (String) -> Void) {
        stopListening()
        guard let recognizer = SFSpeechRecognizer(locale: Locale(identifier: localeId)), recognizer.isAvailable else {
            onError("Speech recognition unavailable for \(localeId)")
            return
        }

        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playAndRecord, mode: .measurement, options: [.duckOthers, .defaultToSpeaker])
            try session.setActive(true, options: .notifyOthersOnDeactivation)

            let request = SFSpeechAudioBufferRecognitionRequest()
            request.shouldReportPartialResults = true
            request.requiresOnDeviceRecognition = recognizer.supportsOnDeviceRecognition

            let inputNode = audioEngine.inputNode
            let format = inputNode.outputFormat(forBus: 0)
            inputNode.removeTap(onBus: 0)
            inputNode.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
                request.append(buffer)
            }

            audioEngine.prepare()
            try audioEngine.start()

            recognitionTask = recognizer.recognitionTask(with: request) { result, err in
                if let result = result {
                    onPartial(result.bestTranscription.formattedString, result.isFinal)
                }
                if err != nil {
                    self.stopListening()
                }
            }
        } catch {
            onError(error.localizedDescription)
        }
    }

    func stopListening() {
        audioEngine.stop()
        audioEngine.inputNode.removeTap(onBus: 0)
        recognitionTask?.cancel()
        recognitionTask = nil
    }

    func saveEncryptedVoiceTemplateToKeychain(_ templateData: Data) -> Bool {
        deleteOwnerTemplateFromKeychain()
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrAccount as String: keychainAccount,
            kSecValueData as String: templateData,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        ]
        return SecItemAdd(query as CFDictionary, nil) == errSecSuccess
    }

    func deleteOwnerTemplateFromKeychain() {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrAccount as String: keychainAccount
        ]
        SecItemDelete(query as CFDictionary)
    }

    func authenticateSensitiveActionWithDeviceBiometrics(reason: String, completion: @escaping (Bool) -> Void) {
        let context = LAContext()
        var err: NSError?
        if context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &err) {
            context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason) { ok, _ in
                DispatchQueue.main.async { completion(ok) }
            }
        } else {
            DispatchQueue.main.async { completion(false) }
        }
    }
}

@available(iOS 16.0, *)
struct AskIndiaAssistantIntent: AppIntent {
    static var title: LocalizedStringResource = "Ask INDIA Assistant"
    static var description = IntentDescription("Opens INDIA AI voice assistant for owner-verified Hindi, English, and Hinglish commands.")
    static var openAppWhenRun: Bool = true

    func perform() async throws -> some IntentResult {
        return .result()
    }
}

@available(iOS 16.0, *)
struct IndiaAssistantShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: AskIndiaAssistantIntent(),
            phrases: [
                "Ask \(.applicationName)",
                "Hey \(.applicationName)",
                "Open \(.applicationName) voice assistant"
            ],
            shortTitle: "Ask INDIA",
            systemImageName: "waveform.circle.fill"
        )
    }
}
