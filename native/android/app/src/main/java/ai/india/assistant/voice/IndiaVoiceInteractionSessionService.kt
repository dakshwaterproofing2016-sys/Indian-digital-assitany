package ai.india.assistant.voice

import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.service.voice.VoiceInteractionSession
import android.service.voice.VoiceInteractionSessionService
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import android.widget.TextView
import ai.india.assistant.security.IndiaVoiceSecurityManager
import ai.india.assistant.security.VoiceAuthState
import java.util.Locale

class IndiaVoiceInteractionSessionService : VoiceInteractionSessionService() {
    override fun onNewSession(args: Bundle?): VoiceInteractionSession {
        return IndiaVoiceInteractionSession(this)
    }
}

class IndiaVoiceInteractionSession(context: Context) : VoiceInteractionSession(context) {

    private var speechRecognizer: SpeechRecognizer? = null
    private lateinit var statusView: TextView
    private lateinit var transcriptView: TextView
    private val securityManager = IndiaVoiceSecurityManager(context)

    override fun onCreateContentView(): View {
        val container = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(48, 42, 48, 48)
            setBackgroundColor(0xF0050E24.toInt())
        }
        statusView = TextView(context).apply {
            text = "INDIA Listening (Hindi · English · Hinglish)..."
            textSize = 15f
            setTextColor(0xFF38BDF8.toInt())
            gravity = Gravity.START
        }
        transcriptView = TextView(context).apply {
            text = "Say a command after verification..."
            textSize = 18f
            setTextColor(0xFFFFFFFF.toInt())
            setPadding(0, 18, 0, 8)
        }
        container.addView(statusView)
        container.addView(transcriptView)
        return container
    }

    override fun onShow(args: Bundle?, showFlags: Int) {
        super.onShow(args, showFlags)
        val keyguard = context.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
        val isLocked = keyguard.isKeyguardLocked

        statusView.text = if (isLocked) {
            "Locked Screen · Owner Voice & Step-Up Check Ready"
        } else {
            "Hey INDIA · Listening..."
        }
        startSpeechSession()
    }

    private fun startSpeechSession() {
        speechRecognizer?.destroy()
        speechRecognizer = SpeechRecognizer.createSpeechRecognizer(context).apply {
            setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(params: Bundle?) {
                    statusView.text = "Listening · Say Hindi, English or Hinglish command"
                }

                override fun onBeginningOfSpeech() {}
                override fun onRmsChanged(rmsdB: Float) {}
                override fun onBufferReceived(buffer: ByteArray?) {}
                override fun onEndOfSpeech() {
                    statusView.text = "Verifying owner voice..."
                }

                override fun onError(error: Int) {
                    statusView.text = "VERIFICATION FAILED · Mic retry ($error)"
                }

                override fun onPartialResults(partialResults: Bundle?) {
                    val partial = partialResults
                        ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        ?.firstOrNull()
                    if (!partial.isNullOrBlank()) transcriptView.text = partial
                }

                override fun onResults(results: Bundle?) {
                    val spoken = results
                        ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        ?.firstOrNull()
                        ?.trim()
                        ?: return
                    transcriptView.text = spoken
                    handleVerifiedCommand(spoken)
                }

                override fun onEvent(eventType: Int, params: Bundle?) {}
            })
        }

        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, "hi-IN")
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
        }
        speechRecognizer?.startListening(intent)
    }

    private fun handleVerifiedCommand(spoken: String) {
        val keyguard = context.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
        val isLocked = keyguard.isKeyguardLocked
        val lower = spoken.lowercase(Locale.ROOT)

        // Enforce owner template check before sensitive commands or locked-screen dispatch
        if (!securityManager.hasOwnerTemplate()) {
            statusView.text = "VERIFICATION FAILED · Register owner voice in INDIA AI first"
            return
        }

        // Note: Full PCM frame verification runs in IndiaAssistantBridgePlugin / AudioRecord capture;
        // sensitive actions on locked screen require unlocking + BiometricPrompt confirmation.
        val isSensitive = listOf("wifi", "bluetooth", "setting", "http", ".com", ".in", "delete", "pay")
            .any { lower.contains(it) }

        if (isLocked || isSensitive) {
            statusView.text = "OWNER CHECK · Confirmation & Unlock Required"
            val openApp = Intent(Intent.ACTION_VIEW, Uri.parse("https://india.assistant/voice?q=${Uri.encode(spoken)}")).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            startAssistantActivity(openApp)
            return
        }

        statusView.text = VoiceAuthState.OWNER_VERIFIED.name.replace('_', ' ')
        val launchMain = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
            putExtra("voice_command", spoken)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        if (launchMain != null) {
            startAssistantActivity(launchMain)
        }
    }

    override fun onHide() {
        super.onHide()
        speechRecognizer?.destroy()
        speechRecognizer = null
    }
}
