package ai.india.assistant.bridge

import android.content.Intent
import android.net.Uri
import android.provider.Settings
import ai.india.assistant.voice.IndiaVoiceInteractionService
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "IndiaAssistantBridge")
class IndiaAssistantBridgePlugin : Plugin() {

    @PluginMethod
    fun getAssistantStatus(call: PluginCall) {
        val ret = JSObject().apply {
            put("isDefaultAndroidAssistant", IndiaVoiceInteractionService.isDefaultAssistant(context))
            put("hardwareHotwordSupported", IndiaVoiceInteractionService.hasPrivilegedHotwordPermission(context))
            put("lockScreenAssistSupported", true)
            put("appClosedAssistSupported", true)
        }
        call.resolve(ret)
    }

    @PluginMethod
    fun openDefaultAssistantSettings(call: PluginCall) {
        val intent = Intent(Settings.ACTION_VOICE_INPUT_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        try {
            context.startActivity(intent)
            call.resolve(JSObject().put("opened", true))
        } catch (ex: Exception) {
            call.resolve(JSObject().put("opened", false).put("reason", ex.localizedMessage))
        }
    }

    @PluginMethod
    fun launchInstalledApp(call: PluginCall) {
        val pkg = call.getString("packageOrScheme") ?: ""
        val launchIntent = context.packageManager.getLaunchIntentForPackage(pkg)?.apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        if (launchIntent != null) {
            context.startActivity(launchIntent)
            call.resolve(JSObject().put("launched", true))
        } else {
            call.resolve(JSObject().put("launched", false).put("reason", "App not found: $pkg"))
        }
    }

    @PluginMethod
    fun openPhoneSetting(call: PluginCall) {
        val key = call.getString("settingKey") ?: ""
        val action = when (key.lowercase()) {
            "wifi" -> Settings.Panel.ACTION_WIFI
            "bluetooth" -> Settings.ACTION_BLUETOOTH_SETTINGS
            "sound", "dnd" -> Settings.Panel.ACTION_VOLUME
            "display", "brightness" -> Settings.ACTION_DISPLAY_SETTINGS
            "location", "gps" -> Settings.ACTION_LOCATION_SOURCE_SETTINGS
            else -> Settings.ACTION_SETTINGS
        }
        val intent = Intent(action).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
        try {
            context.startActivity(intent)
            call.resolve(JSObject().put("opened", true))
        } catch (ex: Exception) {
            call.resolve(JSObject().put("opened", false).put("reason", ex.localizedMessage))
        }
    }

    @PluginMethod
    fun openWebsiteSafely(call: PluginCall) {
        val rawUrl = call.getString("url") ?: ""
        val uri = Uri.parse(rawUrl)
        if (uri.scheme != "https" && uri.scheme != "http") {
            call.reject("Only http/https URLs permitted")
            return
        }
        val intent = Intent(Intent.ACTION_VIEW, uri).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
        context.startActivity(intent)
        call.resolve(JSObject().put("opened", true))
    }
}
