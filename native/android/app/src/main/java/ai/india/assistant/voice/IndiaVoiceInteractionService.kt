package ai.india.assistant.voice

import android.content.ComponentName
import android.content.Context
import android.os.Bundle
import android.provider.Settings
import android.service.voice.VoiceInteractionService

/**
 * Official Android VoiceInteractionService for INDIA AI.
 *
 * Allows the user to select INDIA AI as Android's Default Digital Assistant
 * (Settings -> Apps -> Default Apps -> Digital Assistant App).
 *
 * System restriction note:
 * - Screen-off/DSP AlwaysOnHotwordDetector requires system/privileged signature permissions
 *   (CAPTURE_AUDIO_HOTWORD / MANAGE_VOICE_KEYPHRASES) granted only to preinstalled OEM apps.
 * - On standard Android installs, INDIA activates when the user triggers Android's Assistant
 *   gesture/button (including on the lock screen via supportsLaunchVoiceAssistFromKeyguard=true)
 *   and supports user-enabled foreground SpeechRecognizer hands-free listening.
 */
class IndiaVoiceInteractionService : VoiceInteractionService() {

    companion object {
        fun isDefaultAssistant(context: Context): Boolean {
            val component = ComponentName(context, IndiaVoiceInteractionService::class.java)
            return isActiveService(context, component)
        }

        fun hasPrivilegedHotwordPermission(context: Context): Boolean {
            return context.checkSelfPermission("android.permission.CAPTURE_AUDIO_HOTWORD") ==
                android.content.pm.PackageManager.PERMISSION_GRANTED
        }
    }

    override fun onReady() {
        super.onReady()
        // AlwaysOnHotwordDetector is only invoked on OEM/privileged builds holding SoundTrigger enrollment.
        // Standard builds launch sessions cleanly via Android Assist trigger & Keyguard integration.
    }

    fun showAssistantOverlay(fromKeyguard: Boolean = false) {
        val args = Bundle().apply {
            putBoolean("from_keyguard", fromKeyguard)
            putLong("triggered_at", System.currentTimeMillis())
        }
        val flags = SHOW_WITH_ASSIST or SHOW_WITH_SCREENSHOT
        showSession(args, flags)
    }

    override fun onShutdown() {
        super.onShutdown()
    }
}
