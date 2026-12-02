# INDIA AI — Native Android & iOS Voice Assistant Packaging Guide

This directory contains the native Android (`VoiceInteractionService`) and iOS (`SFSpeechRecognizer` + `AppIntents`) integration layers for **INDIA AI**.

## Honest OS Capability Matrix

| Capability | Web / PWA Preview (Runs Live Today) | Packaged Android APK (`native/android`) | Packaged iOS App (`native/ios`) |
| --- | --- | --- | --- |
| **Owner Voice Registration (5-sentence Hindi/English calibration)** | Yes (Web Audio DSP + Web Crypto AES-256-GCM IndexedDB) | Yes (Android Keystore AES-256-GCM) | Yes (iOS Keychain) |
| **On-Device Speaker Verification & Anti-Spoofing (Replay/Synthetic/Noise)** | Yes | Yes | Yes |
| **"Hey INDIA" Wake Word (App Open / Foreground)** | Yes (while browser tab is active & mic permitted) | Yes | Yes (foreground `AVAudioEngine`) |
| **Default Digital Assistant Selection** | Not available in browser | Yes (`Settings.ACTION_VOICE_INPUT_SETTINGS` + `VoiceInteractionService`) | Uses Siri AppIntents (`"Hey Siri, ask INDIA"`) |
| **Activation When App Minimized / Closed / Screen Locked** | Restricted by browser sandboxes | Yes via Android Assist trigger (`supportsLaunchVoiceAssistFromKeyguard="true"`) + `VoiceInteractionSessionService` | Restricted by Apple OS for custom third-party wake words; supported via Siri Shortcut / Action Button / Lock-Screen Widget |
| **True Screen-Off Always-On DSP Wake Word (`AlwaysOnHotwordDetector`)** | Restricted by browser | Requires system-privileged OEM signing (`CAPTURE_AUDIO_HOTWORD` + `SoundTrigger`) | Disallowed by Apple iOS for third-party apps |

## Android Packaging Steps (Android Studio / Capacitor)
1. Build the INDIA AI web bundle at repository root:
   ```bash
   npm run build
   ```
2. Install Capacitor CLI/Android (`@capacitor/core`, `@capacitor/cli`, `@capacitor/android`) when packaging locally and sync:
   ```bash
   npx cap sync android
   ```
3. Copy or merge `native/android/app/src/main/` sources (`IndiaVoiceInteractionService.kt`, `IndiaVoiceInteractionSessionService.kt`, `IndiaVoiceRecognitionService.kt`, `IndiaVoiceSecurityManager.kt`, `IndiaAssistantBridgePlugin.kt`, `AndroidManifest.xml`, `res/xml/voice_interaction_service.xml`) into the synced Android project and register `IndiaAssistantBridgePlugin` in `MainActivity.kt`.
4. Open Android Settings -> Apps -> Default Apps -> **Digital Assistant App** -> select **INDIA AI**.

## iOS Packaging Steps (Xcode)
1. Sync `native/ios` with Xcode / Capacitor (`npx cap sync ios`), add `IndiaVoiceAssistantManager.swift` and `Info.plist` usage descriptions (`NSMicrophoneUsageDescription`, `NSSpeechRecognitionUsageDescription`, `NSFaceIDUsageDescription`).
2. Add the Shortcuts / App Intents phrasing (*"Hey Siri, ask INDIA"*) and Action Button / Lock-Screen Widget trigger cleanly within Apple's iOS sandbox guidelines.
