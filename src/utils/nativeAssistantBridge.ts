export type RuntimeEnvironmentKind =
  | 'android_native_packaged'
  | 'ios_native_packaged'
  | 'web_pwa_browser';

export interface NativeAssistantCapabilities {
  environment: RuntimeEnvironmentKind;
  nativeBridgeDetected: boolean;
  isDefaultAndroidAssistant: boolean;
  hardwareHotwordSupported: boolean;
  lockScreenAssistSupported: boolean;
  appClosedAssistSupported: boolean;
  iosSiriShortcutsSupported: boolean;
  osRestrictionSummary: string;
}

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: {
    IndiaAssistantBridge?: {
      getAssistantStatus: () => Promise<Partial<NativeAssistantCapabilities>>;
      openDefaultAssistantSettings: () => Promise<{ opened: boolean }>;
      triggerNativeSession: (opts?: { fromKeyguard?: boolean }) => Promise<{ triggered: boolean }>;
      launchInstalledApp: (opts: { packageOrScheme: string }) => Promise<{ launched: boolean; reason?: string }>;
      openPhoneSetting: (opts: { settingKey: string }) => Promise<{ opened: boolean; reason?: string }>;
    };
  };
}

function getCapacitor(): CapacitorGlobal | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { Capacitor?: CapacitorGlobal };
  return w.Capacitor || null;
}

export async function inspectNativeAssistantCapabilities(): Promise<NativeAssistantCapabilities> {
  const cap = getCapacitor();
  const platform = cap?.getPlatform?.() || 'web';
  const plugin = cap?.Plugins?.IndiaAssistantBridge;

  if (cap?.isNativePlatform?.() && platform === 'android') {
    if (plugin?.getAssistantStatus) {
      try {
        const status = await plugin.getAssistantStatus();
        return {
          environment: 'android_native_packaged',
          nativeBridgeDetected: true,
          isDefaultAndroidAssistant: Boolean(status.isDefaultAndroidAssistant),
          hardwareHotwordSupported: Boolean(status.hardwareHotwordSupported),
          lockScreenAssistSupported: status.lockScreenAssistSupported !== false,
          appClosedAssistSupported: status.appClosedAssistSupported !== false,
          iosSiriShortcutsSupported: false,
          osRestrictionSummary: status.hardwareHotwordSupported
            ? 'Android VoiceInteractionService active with DSP AlwaysOnHotwordDetector support.'
            : 'Android VoiceInteractionService active. Standard non-OEM builds use Default Digital Assistant trigger (power/home assist) + foreground RecognitionService; hardware DSP hotword requires system-privileged OEM signing.',
        };
      } catch {
        // fall through
      }
    }
    return {
      environment: 'android_native_packaged',
      nativeBridgeDetected: Boolean(plugin),
      isDefaultAndroidAssistant: false,
      hardwareHotwordSupported: false,
      lockScreenAssistSupported: true,
      appClosedAssistSupported: true,
      iosSiriShortcutsSupported: false,
      osRestrictionSummary:
        'Packaged Android runtime detected. Open Default Digital Assistant settings to bind INDIA VoiceInteractionService.',
    };
  }

  if ((cap?.isNativePlatform?.() && platform === 'ios') || /iPhone|iPad|iPod/i.test(navigator.userAgent || '')) {
    const isNativeIos = Boolean(cap?.isNativePlatform?.() && platform === 'ios');
    return {
      environment: isNativeIos ? 'ios_native_packaged' : 'web_pwa_browser',
      nativeBridgeDetected: Boolean(plugin),
      isDefaultAndroidAssistant: false,
      hardwareHotwordSupported: false,
      lockScreenAssistSupported: isNativeIos, // only via Siri AppIntents / Action Button / Lock Widget
      appClosedAssistSupported: isNativeIos,  // via Siri AppIntents shortcut
      iosSiriShortcutsSupported: true,
      osRestrictionSummary:
        'Apple iOS restricts third-party apps from continuously listening for custom background/locked-screen wake words. Supported Apple paths: foreground AVAudioEngine + SFSpeechRecognizer, plus Siri AppIntents ("Hey Siri, ask INDIA") and Lock-Screen Widget/Action Button.',
    };
  }

  return {
    environment: 'web_pwa_browser',
    nativeBridgeDetected: false,
    isDefaultAndroidAssistant: false,
    hardwareHotwordSupported: false,
    lockScreenAssistSupported: false,
    appClosedAssistSupported: false,
    iosSiriShortcutsSupported: false,
    osRestrictionSummary:
      'Running inside web browser/PWA. "Hey INDIA" wake-word & owner speaker verification run live while this app tab is open. Background, minimized, app-closed, and locked-screen activation require packaging the included native Android (VoiceInteractionService) project into an APK.',
  };
}

export async function requestDefaultAssistantSettings(): Promise<{
  ok: boolean;
  message: string;
}> {
  const plugin = getCapacitor()?.Plugins?.IndiaAssistantBridge;
  if (plugin?.openDefaultAssistantSettings) {
    try {
      const res = await plugin.openDefaultAssistantSettings();
      return {
        ok: Boolean(res?.opened),
        message: res?.opened
          ? 'Opened Android Default Digital Assistant selector.'
          : 'Could not open Android Digital Assistant settings.',
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Native Android bridge call failed.',
      };
    }
  }
  return {
    ok: false,
    message:
      'Running in Web Preview: Android Default Assistant settings screen requires the packaged APK from /native/android (uses Settings.ACTION_VOICE_INPUT_SETTINGS).',
  };
}

export async function triggerNativePhoneSetting(settingKey: string): Promise<{
  ok: boolean;
  message: string;
}> {
  const plugin = getCapacitor()?.Plugins?.IndiaAssistantBridge;
  if (plugin?.openPhoneSetting) {
    try {
      const res = await plugin.openPhoneSetting({ settingKey });
      return {
        ok: Boolean(res?.opened),
        message: res?.opened
          ? `Opened Android system ${settingKey} panel.`
          : res?.reason || `Unable to open ${settingKey} panel.`,
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Device setting bridge unavailable.',
      };
    }
  }
  return {
    ok: false,
    message: `Phone hardware setting "${settingKey}" requires native Android packaging (Settings.ACTION_* intent). In-app INDIA settings (theme, search, privacy lock, permissions) apply immediately.`,
  };
}

export async function triggerNativeAppLaunch(packageOrScheme: string): Promise<{
  ok: boolean;
  message: string;
}> {
  const plugin = getCapacitor()?.Plugins?.IndiaAssistantBridge;
  if (plugin?.launchInstalledApp) {
    try {
      const res = await plugin.launchInstalledApp({ packageOrScheme });
      return {
        ok: Boolean(res?.launched),
        message: res?.launched
          ? `Launched ${packageOrScheme}.`
          : res?.reason || `${packageOrScheme} not installed.`,
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'App launch failed.',
      };
    }
  }
  return {
    ok: false,
    message: `Native mobile app launch ("${packageOrScheme}") requires Android/iOS native packaging. Use Universal Link & App Runner inside INDIA AI for web apps now.`,
  };
}

export type MicPermissionStatus = 'granted' | 'denied' | 'prompt' | 'unavailable';

export async function inspectMicrophoneOsPermission(): Promise<MicPermissionStatus> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return 'unavailable';
  }
  if (navigator.permissions?.query) {
    try {
      const status = await navigator.permissions.query({ name: 'microphone' as PermissionName });
      if (status.state === 'granted' || status.state === 'denied' || status.state === 'prompt') {
        return status.state;
      }
    } catch {
      // Safari/WebKit may throw on microphone Permissions API; fall through to 'prompt'
    }
  }
  return 'prompt';
}

export async function requestOfficialMicrophonePermission(): Promise<{
  status: MicPermissionStatus;
  error?: string;
}> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return { status: 'unavailable', error: 'Microphone API is not supported in this browser.' };
  }
  try {
    // Trigger official OS / browser permission prompt, then immediately release the mic so we NEVER record secretly
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    return { status: 'granted' };
  } catch (err) {
    const name = err instanceof DOMException ? err.name : '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
      return {
        status: 'denied',
        error: 'Microphone permission was denied by browser or operating system settings.',
      };
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return {
        status: 'unavailable',
        error: 'No physical microphone input device detected.',
      };
    }
    return {
      status: 'denied',
      error: err instanceof Error ? err.message : 'Unable to obtain microphone permission.',
    };
  }
}

// ============================================================================
// Live PCM Audio Capture Helper (Web Audio API -> Float32Array + SampleRate)
// ============================================================================
export interface LivePcmRecorderHandle {
  stop: () => Promise<{ samples: Float32Array; sampleRate: number }>;
  cancel: () => void;
}

export async function startLivePcmCapture(
  onRmsLevel?: (rms0to1: number, spectrumBars?: number[]) => void
): Promise<LivePcmRecorderHandle> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Microphone hardware API unavailable in this browser.');
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: false, // preserve natural vocal acoustics for speaker biometrics
      noiseSuppression: false,
      autoGainControl: false,
    },
  });

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    stream.getTracks().forEach((t) => t.stop());
    throw new Error('Web Audio AudioContext unavailable.');
  }

  const ctx = new AudioCtx();
  if (ctx.state === 'suspended') {
    await ctx.resume().catch(() => {});
  }

  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 64;
  const freqBins = new Uint8Array(analyser.frequencyBinCount);
  const processor = ctx.createScriptProcessor(2048, 1, 1);
  const zeroSink = ctx.createGain();
  zeroSink.gain.value = 0; // prevent live mic playback loop through speakers
  const chunks: Float32Array[] = [];
  let closed = false;

  processor.onaudioprocess = (ev) => {
    if (closed) return;
    const ch = ev.inputBuffer.getChannelData(0);
    const copy = new Float32Array(ch.length);
    copy.set(ch);
    chunks.push(copy);

    if (onRmsLevel) {
      let sq = 0;
      for (let i = 0; i < copy.length; i += 4) sq += copy[i] * copy[i];
      const rms = Math.sqrt(sq / Math.max(1, copy.length / 4));
      analyser.getByteFrequencyData(freqBins);
      const bars: number[] = [];
      const count = Math.min(20, freqBins.length);
      for (let b = 0; b < count; b++) {
        bars.push(Number((freqBins[b] / 255).toFixed(2)));
      }
      onRmsLevel(Math.min(1, rms * 6), bars);
    }
  };

  source.connect(analyser);
  analyser.connect(processor);
  processor.connect(zeroSink);
  zeroSink.connect(ctx.destination);

  const teardown = () => {
    if (closed) return;
    closed = true;
    try {
      processor.disconnect();
      processor.onaudioprocess = null;
      analyser.disconnect();
      zeroSink.disconnect();
      source.disconnect();
    } catch {
      // ignore
    }
    stream.getTracks().forEach((t) => t.stop());
    void ctx.close().catch(() => {});
  };

  return {
    stop: async () => {
      const rate = ctx.sampleRate || 44100;
      teardown();
      const totalLen = chunks.reduce((sum, c) => sum + c.length, 0);
      const merged = new Float32Array(totalLen);
      let offset = 0;
      for (const c of chunks) {
        merged.set(c, offset);
        offset += c.length;
      }
      return { samples: merged, sampleRate: rate };
    },
    cancel: () => {
      teardown();
    },
  };
}
