package ai.india.assistant.voice

import android.content.Intent
import android.speech.RecognitionService

/**
 * RecognitionService bound by Android VoiceInteractionService declaration.
 * Delegates speech recognition lifecycle cleanly to the active assistant session.
 */
class IndiaVoiceRecognitionService : RecognitionService() {
    override fun onStartListening(recognizerIntent: Intent?, listener: Callback?) {
        listener?.readyForSpeech(android.os.Bundle())
    }

    override fun onCancel(listener: Callback?) {}

    override fun onStopListening(listener: Callback?) {}
}
