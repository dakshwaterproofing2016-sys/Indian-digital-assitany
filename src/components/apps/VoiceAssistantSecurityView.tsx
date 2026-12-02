import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Fingerprint,
  History,
  KeyRound,
  Lock,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Play,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Square,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
} from 'lucide-react';
import indiaLogo from '../../assets/images/india_app_logo_1794727269228.jpg';
import type { SuiteAppId } from '../GoogleAppsSuiteView';
import { streamSSE } from '../../utils/resilientFetch';
import { simpleHashPin, readPinLockConfig } from '../../utils/superFeaturesStore';
import { isPermissionAllowed, setSingleAppPermission } from '../../utils/permissionsStore';
import { resolveProIndiaVoiceIntent } from '../../utils/proVoiceCommandRouter';
import {
  applyVoiceKhataEntry,
  applyVoiceNoteOrTask,
  applyVoiceReminder,
} from '../../utils/voiceFeatureActions';
import { extractFirstUrlFromText } from '../../utils/universalLinkClient';
import {
  appendVoiceAuditLog,
  buildOwnerVoiceTemplate,
  deleteEncryptedOwnerTemplate,
  ENROLLMENT_PROMPTS,
  extractVoiceBiometrics,
  extractWakeWordCommand,
  generateTestAudioSignal,
  isSensitiveCommandText,
  loadEncryptedOwnerTemplate,
  readVoiceAuditLog,
  readVoiceSecuritySettings,
  saveEncryptedOwnerTemplate,
  saveVoiceSecuritySettings,
  sha256SaltedHex,
  verifyPassageCompleteness,
  verifySpeakerAgainstOwner,
  type ExtractedVoiceSample,
  type OwnerVoiceTemplate,
  type PassageCompletenessResult,
  type VoiceAuditLogEntry,
  type VoiceAuthState,
  type VoiceSecuritySettings,
  type VoiceVerificationResult,
} from '../../utils/voiceBiometricsEngine';
import {
  inspectMicrophoneOsPermission,
  inspectNativeAssistantCapabilities,
  requestDefaultAssistantSettings,
  requestOfficialMicrophonePermission,
  startLivePcmCapture,
  triggerNativeAppLaunch,
  triggerNativePhoneSetting,
  type LivePcmRecorderHandle,
  type MicPermissionStatus,
  type NativeAssistantCapabilities,
} from '../../utils/nativeAssistantBridge';
import {
  getHeyIndiaRepeatPrompt,
  getHeyIndiaWakeGreeting,
  isTrivialVoiceNoise,
  limitSpokenSentences,
} from '../../utils/voiceTtsSanitizer';

type SecurityTabId = 'assistant' | 'register' | 'test_center' | 'native_setup';
type AssistantActivityPhase = 'idle' | 'listening' | 'verifying' | 'thinking' | 'speaking' | 'muted' | 'disabled';

interface VoiceAssistantSecurityViewProps {
  language: string;
  onOpenInSearch: (query: string) => void;
  onOpenFeature: (appId: SuiteAppId) => void;
  onLaunchAppUrl?: (url: string) => void;
  onError?: (msg: string | null) => void;
  fullScreenMode?: boolean;
  onExitFullScreen?: () => void;
  initialTab?: SecurityTabId;
}

interface PendingSensitiveAction {
  spoken: string;
  actionSummary: string;
  reason: string;
  kind: 'open_url' | 'phone_setting' | 'mobile_app' | 'khata' | 'delete_voice' | 'reregister_voice';
  payload?: string;
}

interface TestCenterRow {
  id: number;
  label: string;
  category: string;
  expectedOutcome: string;
  actualState: string;
  confidencePct: number | null;
  livenessPct: number | null;
  pitchDeltaHz: number | null;
  detail: string;
  passed: boolean | null;
}

function getAuthBadgeMeta(state: VoiceAuthState | null): {
  title: string;
  toneClass: string;
  borderClass: string;
} {
  if (state === 'OWNER_VERIFIED') {
    return {
      title: 'OWNER VERIFIED',
      toneClass: 'text-emerald-700 dark:text-emerald-300',
      borderClass: 'border-emerald-300/80 dark:border-emerald-700/60 bg-emerald-50/70 dark:bg-emerald-950/30',
    };
  }
  if (state === 'UNKNOWN_SPEAKER') {
    return {
      title: 'UNKNOWN SPEAKER',
      toneClass: 'text-rose-700 dark:text-rose-300',
      borderClass: 'border-rose-300/80 dark:border-rose-700/60 bg-rose-50/70 dark:bg-rose-950/35',
    };
  }
  return {
    title: 'VERIFICATION FAILED',
    toneClass: 'text-amber-700 dark:text-amber-300',
    borderClass: 'border-amber-300/80 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30',
  };
}

export const VoiceAssistantSecurityView: React.FC<VoiceAssistantSecurityViewProps> = ({
  language,
  onOpenInSearch,
  onOpenFeature,
  onLaunchAppUrl,
  onError,
  fullScreenMode = false,
  onExitFullScreen,
  initialTab,
}) => {
  const [activeTab, setActiveTab] = useState<SecurityTabId>(initialTab || 'assistant');
  const [localFullScreen, setLocalFullScreen] = useState<boolean>(fullScreenMode);
  const [settings, setSettings] = useState<VoiceSecuritySettings>(() => readVoiceSecuritySettings());
  const [ownerTemplate, setOwnerTemplate] = useState<OwnerVoiceTemplate | null>(null);
  const [loadingVault, setLoadingVault] = useState(true);
  const [auditLog, setAuditLog] = useState<VoiceAuditLogEntry[]>(() => readVoiceAuditLog());
  const [nativeCaps, setNativeCaps] = useState<NativeAssistantCapabilities | null>(null);

  // First-Time OS Microphone Permission State
  const [micPermissionStatus, setMicPermissionStatus] = useState<MicPermissionStatus>('prompt');
  const [micPermissionChecked, setMicPermissionChecked] = useState(false);
  const [micRequestBusy, setMicRequestBusy] = useState(false);
  const [micPermissionError, setMicPermissionError] = useState<string | null>(null);

  // Assistant Stage State
  const [phase, setPhase] = useState<AssistantActivityPhase>('idle');
  const [isMuted, setIsMuted] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [spectrumBars, setSpectrumBars] = useState<number[]>(() => Array(20).fill(0.08));
  const [liveTranscript, setLiveTranscript] = useState('');
  const [assistantReply, setAssistantReply] = useState('');
  const [commandInput, setCommandInput] = useState('');
  const [lastVerification, setLastVerification] = useState<VoiceVerificationResult | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [micOpenTelemetry, setMicOpenTelemetry] = useState(false);

  // Step-Up Auth Modal (for sensitive actions + protected voice reset/delete)
  const [pendingSensitive, setPendingSensitive] = useState<PendingSensitiveAction | null>(null);
  const [stepUpPin, setStepUpPin] = useState('');
  const [stepUpError, setStepUpError] = useState('');

  // Mandatory 3-Step Voice Registration Wizard State
  const [consentChecked, setConsentChecked] = useState(false);
  const [allowRawClipOptIn, setAllowRawClipOptIn] = useState(false);
  const [ownerNameInput, setOwnerNameInput] = useState('');
  const [recoveryPinInput, setRecoveryPinInput] = useState('');
  const [enrollStrictness, setEnrollStrictness] = useState<'balanced' | 'strict'>('balanced');
  const [enrollActiveStage, setEnrollActiveStage] = useState<0 | 1 | 2>(0);
  const [enrollRecordingIdx, setEnrollRecordingIdx] = useState<number | null>(null);
  const [enrollLiveWords, setEnrollLiveWords] = useState('');
  const [enrollSamples, setEnrollSamples] = useState<Record<string, ExtractedVoiceSample>>({});
  const [enrollCompleteness, setEnrollCompleteness] = useState<Record<string, PassageCompletenessResult>>({});
  const [enrollOwnerAudioRef, setEnrollOwnerAudioRef] = useState<{ samples: Float32Array; sampleRate: number } | null>(null);
  const [enrollSaving, setEnrollSaving] = useState(false);
  const [enrollMessage, setEnrollMessage] = useState<string | null>(null);
  const [justRegisteredSuccess, setJustRegisteredSuccess] = useState(false);

  // Test Center State
  const [testRows, setTestRows] = useState<TestCenterRow[]>([]);
  const [testBusy, setTestBusy] = useState(false);
  const [liveImpostorSample, setLiveImpostorSample] = useState<{ samples: Float32Array; sampleRate: number } | null>(null);
  const [testRecordingKind, setTestRecordingKind] = useState<'owner' | 'impostor' | null>(null);

  // Refs for cleanup
  const pcmRecorderRef = useRef<LivePcmRecorderHandle | null>(null);
  const speechRecRef = useRef<any>(null);
  const enrollSpeechRecRef = useRef<any>(null);
  const enrollSpeechRecErroredRef = useRef<boolean>(false);
  const enrollTranscriptRef = useRef<string>('');
  const wakeRecRef = useRef<any>(null);
  const wakeActiveRef = useRef(false);
  const followUpUntilRef = useRef<number>(0);
  const voiceTurnsRef = useRef<Array<{ role: 'user' | 'assistant'; content: string }>>([]);
  const startVerifiedTurnRef = useRef<(() => Promise<void>) | null>(null);
  const ownerTemplateRef = useRef<OwnerVoiceTemplate | null>(null);
  const settingsRef = useRef<VoiceSecuritySettings>(settings);
  const phaseRef = useRef<AssistantActivityPhase>(phase);
  const isMutedRef = useRef(isMuted);

  useEffect(() => {
    ownerTemplateRef.current = ownerTemplate;
  }, [ownerTemplate]);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);
  useEffect(() => {
    setLocalFullScreen(fullScreenMode);
  }, [fullScreenMode]);

  useEffect(() => {
    let mounted = true;
    void (async () => {
      try {
        const [tpl, micStatus, caps] = await Promise.all([
          loadEncryptedOwnerTemplate(),
          inspectMicrophoneOsPermission(),
          inspectNativeAssistantCapabilities(),
        ]);
        if (!mounted) return;
        setOwnerTemplate(tpl);
        setMicPermissionStatus(micStatus);
        setMicPermissionChecked(true);
        setNativeCaps(caps);

        if (tpl) {
          setOwnerNameInput(tpl.ownerLabel);
          setEnrollStrictness(tpl.strictness);
        } else if (!initialTab && fullScreenMode) {
          // On first launch from Profile INDIA Assistant without an owner template, start cleanly at onboarding/register flow
          setActiveTab('register');
        }
      } finally {
        if (mounted) setLoadingVault(false);
      }
    })();
    return () => {
      mounted = false;
      pcmRecorderRef.current?.cancel();
      try {
        speechRecRef.current?.stop();
        enrollSpeechRecRef.current?.stop();
        wakeRecRef.current?.stop();
      } catch {
        // ignore
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [fullScreenMode, initialTab]);

  const updateSettings = (patch: Partial<VoiceSecuritySettings>) => {
    setSettings((prev) => saveVoiceSecuritySettings({ ...prev, ...patch }));
  };

  const handleRequestMicPermission = async () => {
    setMicRequestBusy(true);
    setMicPermissionError(null);
    const res = await requestOfficialMicrophonePermission();
    setMicPermissionStatus(res.status);
    setMicPermissionChecked(true);
    if (res.status === 'granted') {
      setSingleAppPermission('microphone', true);
      setActiveTab(ownerTemplate ? 'assistant' : 'register');
    } else {
      setMicPermissionError(res.error || 'Microphone permission is needed for INDIA Assistant.');
    }
    setMicRequestBusy(false);
  };

  const stopAssistantAudioAndMic = useCallback(() => {
    wakeActiveRef.current = false;
    try {
      pcmRecorderRef.current?.cancel();
    } catch {
      // ignore
    }
    pcmRecorderRef.current = null;
    try {
      speechRecRef.current?.abort?.();
      enrollSpeechRecRef.current?.abort?.();
    } catch {
      // ignore
    }
    speechRecRef.current = null;
    enrollSpeechRecRef.current = null;
    try {
      wakeRecRef.current?.abort?.();
    } catch {
      // ignore
    }
    wakeRecRef.current = null;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setMicOpenTelemetry(false);
    setMicLevel(0);
    setSpectrumBars(Array(20).fill(0.08));
    setPhase(!settingsRef.current.assistantEnabled ? 'disabled' : isMutedRef.current ? 'muted' : 'idle');
  }, []);

  const speakShortReply = useCallback(
    (text: string, onDone?: () => void) => {
      const clean = limitSpokenSentences(text, 3).slice(0, 750);
      if (isMutedRef.current || typeof window === 'undefined' || !('speechSynthesis' in window)) {
        onDone?.();
        return;
      }
      if (!clean.trim()) {
        onDone?.();
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(clean);
        utter.lang = /[\u0900-\u097F]/.test(clean) ? 'hi-IN' : 'en-IN';
        setPhase('speaking');
        utter.onend = () => {
          setPhase(isMutedRef.current ? 'muted' : 'idle');
          onDone?.();
        };
        utter.onerror = () => {
          setPhase(isMutedRef.current ? 'muted' : 'idle');
          onDone?.();
        };
        window.speechSynthesis.speak(utter);
      } catch {
        setPhase('idle');
        onDone?.();
      }
    },
    []
  );

  // Verify user step-up passcode (either App PIN or Voice Recovery Passcode)
  const verifyOwnerPasscode = async (entered: string): Promise<boolean> => {
    const clean = entered.trim();
    if (!clean) return false;
    const pinCfg = readPinLockConfig();
    if (pinCfg.enabled && pinCfg.pinHash && simpleHashPin(clean) === pinCfg.pinHash) {
      return true;
    }
    if (ownerTemplate?.recoveryPassHash && ownerTemplate?.recoverySalt) {
      const hashed = await sha256SaltedHex(clean, ownerTemplate.recoverySalt);
      return hashed === ownerTemplate.recoveryPassHash;
    }
    return false;
  };

  // Core Personal Command Execution (runs ONLY after owner verification & sensitivity check)
  const executePersonalCommand = useCallback(
    async (rawCommand: string, bypassSensitivityCheck = false) => {
      const cleanCmd = rawCommand.trim();
      if (!cleanCmd) return;

      const sensitivity = isSensitiveCommandText(cleanCmd);
      if (!bypassSensitivityCheck && sensitivity.sensitive) {
        const urlMatch = extractFirstUrlFromText(cleanCmd);
        setPendingSensitive({
          spoken: cleanCmd,
          actionSummary: cleanCmd,
          reason: sensitivity.reason || 'Sensitive action requires confirmation + owner passcode.',
          kind: urlMatch
            ? 'open_url'
            : /\b(wifi|bluetooth|hotspot|location|gps|dnd|sound|brightness|setting)\b/i.test(cleanCmd)
            ? 'phone_setting'
            : /\b(udhaar|jama|payment|khata)\b/i.test(cleanCmd)
            ? 'khata'
            : 'mobile_app',
          payload: urlMatch || cleanCmd,
        });
        setStatusBanner('Sensitive command paused — owner confirmation & PIN/passcode required.');
        setAuditLog(
          appendVoiceAuditLog({
            state: lastVerification?.state || 'OWNER_VERIFIED',
            confidence: lastVerification?.confidence ?? 0,
            livenessScore: lastVerification?.livenessScore ?? 0,
            commandPreview: cleanCmd.slice(0, 72),
            actionTaken: 'confirmation_required',
            detail: sensitivity.reason || 'Awaiting confirmation',
          })
        );
        return;
      }

      setPhase('thinking');
      onError?.(null);

      // 1. Supported Mobile Apps Check (Android packaged intents vs honest fallback)
      const mobileAppMatch = cleanCmd.match(
        /\b(?:open|launch|kholo|chalao)\s+(whatsapp|youtube|camera|calculator|settings|chrome|maps|gmail|spotify)\b/i
      );
      if (mobileAppMatch) {
        const target = mobileAppMatch[1].toLowerCase();
        const pkgMap: Record<string, string> = {
          whatsapp: 'com.whatsapp',
          youtube: 'com.google.android.youtube',
          chrome: 'com.android.chrome',
          maps: 'com.google.android.apps.maps',
          gmail: 'com.google.android.gm',
          spotify: 'com.spotify.music',
          settings: 'com.android.settings',
        };
        if (target === 'youtube') {
          onOpenFeature('youtube');
          const msg = 'Opening YouTube Web Studio inside INDIA AI.';
          setAssistantReply(msg);
          setPhase('idle');
          speakShortReply(msg);
          return;
        }
        if (target === 'maps') {
          onOpenFeature('maps');
          const msg = 'Opening INDIA Maps Studio.';
          setAssistantReply(msg);
          setPhase('idle');
          speakShortReply(msg);
          return;
        }
        const nativeRes = await triggerNativeAppLaunch(pkgMap[target] || target);
        setAssistantReply(nativeRes.message);
        setPhase('idle');
        speakShortReply(nativeRes.message);
        return;
      }

      // 2. Website Open Check (confirmed)
      const urlCandidate = extractFirstUrlFromText(cleanCmd);
      if (urlCandidate && onLaunchAppUrl) {
        onLaunchAppUrl(urlCandidate);
        const msg = `Opening verified website via Universal App Runner: ${urlCandidate}`;
        setAssistantReply(msg);
        setPhase('idle');
        speakShortReply(msg);
        return;
      }

      // 3. Phone Setting Check (confirmed)
      const settingMatch = cleanCmd.match(
        /\b(wifi|wi-fi|bluetooth|sound|dnd|location|gps|display|brightness)\b/i
      );
      if (settingMatch) {
        const res = await triggerNativePhoneSetting(settingMatch[1].replace('-', ''));
        setAssistantReply(res.message);
        setPhase('idle');
        speakShortReply(res.message);
        return;
      }

      // 4. Local Pro Voice Router (Reminders, Notes, Khata, Search, Features, Theme)
      const intent = resolveProIndiaVoiceIntent(cleanCmd);
      if (intent) {
        if (intent.type === 'voice_add_reminder') {
          applyVoiceReminder(intent.payload);
          const msg = `Reminder set: ${intent.payload.title}`;
          setAssistantReply(msg);
          setPhase('idle');
          speakShortReply(msg);
          return;
        }
        if (intent.type === 'voice_add_note_task') {
          const noteRes = applyVoiceNoteOrTask(intent.payload);
          setAssistantReply(noteRes);
          setPhase('idle');
          speakShortReply(noteRes);
          return;
        }
        if (intent.type === 'voice_khata_entry') {
          const khataRes = applyVoiceKhataEntry(intent.payload);
          const msg = `Khatabook updated: ${khataRes.customerName} (${khataRes.txType} Rs.${khataRes.amount})`;
          setAssistantReply(msg);
          setPhase('idle');
          speakShortReply(msg);
          return;
        }
        if (intent.type === 'open_app_feature') {
          onOpenFeature(intent.appId);
          const msg = `Starting INDIA feature: ${intent.label}`;
          setAssistantReply(msg);
          setPhase('idle');
          speakShortReply(msg);
          return;
        }
        if (intent.type === 'search_bar_query') {
          onOpenInSearch(intent.query);
          const msg = `Searching web for "${intent.query}"...`;
          setAssistantReply(msg);
          setPhase('idle');
          return;
        }
        if (intent.type === 'open_reminders') {
          onOpenFeature('mera_din');
          setAssistantReply('Opening daily hub & reminders.');
          setPhase('idle');
          return;
        }
      }

      // 5. Conversational Question Answering (Hey India Mobile Voice Assistant)
      try {
        let replyAcc = '';
        const historyPayload = [
          ...voiceTurnsRef.current.slice(-6),
          { role: 'user' as const, content: cleanCmd },
        ];
        await streamSSE('/api/chat/stream', {
          messages: historyPayload,
          mode: /\b(search|google|latest|today|news|khabar|weather|mausam|price)\b/i.test(cleanCmd)
            ? 'search'
            : 'chat',
          reasoningDepth: 'instant',
          webSearch: true,
          language,
          spoken: true,
        }, {
          onChunk: (chunk) => {
            replyAcc += chunk;
            setAssistantReply(limitSpokenSentences(replyAcc, 3) || replyAcc);
          },
          onError: (err) => {
            throw err;
          },
        });
        const finalReply =
          limitSpokenSentences(replyAcc.trim(), 3) || getHeyIndiaRepeatPrompt(cleanCmd, language);
        setAssistantReply(finalReply);
        voiceTurnsRef.current = [
          ...voiceTurnsRef.current.slice(-8),
          { role: 'user', content: cleanCmd },
          { role: 'assistant', content: finalReply },
        ];
        followUpUntilRef.current = Date.now() + 25000;
        setAuditLog(
          appendVoiceAuditLog({
            state: lastVerification?.state || 'OWNER_VERIFIED',
            confidence: lastVerification?.confidence ?? 0.9,
            livenessScore: lastVerification?.livenessScore ?? 0.9,
            commandPreview: cleanCmd.slice(0, 72),
            actionTaken: 'executed',
            detail: 'Answered via Hey India Voice Assistant',
          })
        );
        speakShortReply(finalReply, () => {
          followUpUntilRef.current = Date.now() + 25000;
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Assistant request failed.';
        const politeErr = limitSpokenSentences(msg, 2) || getHeyIndiaRepeatPrompt(cleanCmd, language);
        setAssistantReply(politeErr);
        onError?.(msg);
        setPhase('idle');
      }
    },
    [language, lastVerification, onError, onLaunchAppUrl, onOpenFeature, onOpenInSearch, speakShortReply]
  );

  // Live "Speak & Verify Owner" turn on Assistant Stage
  const handleStartVerifiedSpeakTurn = async () => {
    if (!settingsRef.current.assistantEnabled) {
      setStatusBanner('INDIA Assistant is currently disabled. Enable INDIA Assistant to start listening.');
      return;
    }
    if (!isPermissionAllowed('microphone')) {
      setStatusBanner('Microphone permission is disabled. Enable Microphone in settings below.');
      return;
    }
    if (micPermissionStatus !== 'granted') {
      const res = await requestOfficialMicrophonePermission();
      setMicPermissionStatus(res.status);
      if (res.status !== 'granted') {
        setStatusBanner(res.error || 'Official microphone permission is required.');
        return;
      }
      setSingleAppPermission('microphone', true);
    }
    if (pcmRecorderRef.current) return;

    setStatusBanner(null);
    setLiveTranscript('');
    setMicOpenTelemetry(true);
    setPhase('listening');

    // Start Web Speech API transcript in parallel with raw PCM capture so we get BOTH words AND real acoustic biometrics!
    let speechTranscript = '';
    const win = window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (SpeechRec) {
      try {
        const rec = new SpeechRec();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = settings.preferredLanguage === 'auto' ? 'hi-IN' : settings.preferredLanguage;
        rec.onresult = (ev: any) => {
          let buf = '';
          for (let i = 0; i < ev.results.length; i++) {
            buf += ` ${ev.results[i][0]?.transcript || ''}`;
          }
          speechTranscript = buf.trim();
          setLiveTranscript(speechTranscript);
        };
        rec.start();
        speechRecRef.current = rec;
      } catch {
        // Fallback to user typed/cloud transcribe if consented
      }
    }

    try {
      const handle = await startLivePcmCapture((rms, bars) => {
        setMicLevel(rms);
        if (bars && bars.length > 0) setSpectrumBars(bars);
      });
      pcmRecorderRef.current = handle;
      (handle as unknown as { __getTranscript?: () => string }).__getTranscript = () => speechTranscript;
    } catch (err) {
      setMicOpenTelemetry(false);
      setPhase('idle');
      try {
        speechRecRef.current?.stop();
      } catch {
        // ignore
      }
      setStatusBanner(err instanceof Error ? err.message : 'Could not access microphone.');
    }
  };

  const handleStopAndVerifySpeakTurn = async () => {
    const handle = pcmRecorderRef.current;
    if (!handle) return;
    pcmRecorderRef.current = null;

    const getTr = (handle as unknown as { __getTranscript?: () => string }).__getTranscript;
    let transcript = (getTr?.() || liveTranscript || '').trim();

    try {
      speechRecRef.current?.stop();
    } catch {
      // ignore
    }
    speechRecRef.current = null;
    setMicOpenTelemetry(false);
    setMicLevel(0);
    setSpectrumBars(Array(20).fill(0.08));
    setPhase('verifying');

    const { samples, sampleRate } = await handle.stop();
    const extracted = extractVoiceBiometrics(samples, sampleRate);

    if (!ownerTemplate) {
      setPhase('idle');
      setStatusBanner('No Owner Voice Profile registered yet. Complete the 3-step voice registration first.');
      return;
    }

    const verif = verifySpeakerAgainstOwner(extracted, ownerTemplate, settings.strictness);
    setLastVerification(verif);

    if (verif.state !== 'OWNER_VERIFIED') {
      setPhase('idle');
      const warnMsg =
        verif.state === 'UNKNOWN_SPEAKER'
          ? 'UNKNOWN SPEAKER — Voice did not match owner. Command rejected.'
          : `VERIFICATION FAILED — ${verif.reason}`;
      setStatusBanner(warnMsg);
      setAuditLog(
        appendVoiceAuditLog({
          state: verif.state,
          confidence: verif.confidence,
          livenessScore: verif.livenessScore,
          commandPreview: transcript || '(Audio command)',
          actionTaken: 'blocked',
          detail: verif.reason,
        })
      );
      speakShortReply(
        verif.state === 'UNKNOWN_SPEAKER'
          ? 'Unknown speaker. Only the registered owner can activate INDIA Assistant.'
          : 'Voice verification uncertain. Please speak clearly and try again.'
      );
      return;
    }

    // Check wake word prefix cleanly
    const wakeParsed = extractWakeWordCommand(transcript);
    const commandToRun = wakeParsed.wakeDetected ? wakeParsed.commandText : transcript;

    if (!commandToRun && commandInput.trim()) {
      transcript = commandInput.trim();
    }
    const finalCmd = (commandToRun || transcript).trim();
    if (wakeParsed.wakeDetected && !wakeParsed.commandText && !commandInput.trim()) {
      const greeting = getHeyIndiaWakeGreeting(transcript, language);
      setAssistantReply(greeting);
      setStatusBanner('Hey India active — ask your question.');
      followUpUntilRef.current = Date.now() + 25000;
      speakShortReply(greeting, () => {
        followUpUntilRef.current = Date.now() + 25000;
      });
      return;
    }
    if (!finalCmd || isTrivialVoiceNoise(finalCmd)) {
      const repeatMsg = getHeyIndiaRepeatPrompt(transcript, language);
      setPhase('idle');
      setAssistantReply(repeatMsg);
      setStatusBanner('OWNER VERIFIED — Please repeat your request clearly.');
      speakShortReply(repeatMsg);
      return;
    }

    followUpUntilRef.current = Date.now() + 25000;
    setStatusBanner('OWNER VERIFIED — Executing verified owner command.');
    await executePersonalCommand(finalCmd);
  };

  startVerifiedTurnRef.current = handleStartVerifiedSpeakTurn;

  // Optional Foreground "Hey INDIA" Wake-Word Listener (active ONLY while app tab is open & enabled by user)
  useEffect(() => {
    if (
      !settings.assistantEnabled ||
      !settings.foregroundWakeWordEnabled ||
      !isPermissionAllowed('microphone') ||
      micPermissionStatus !== 'granted' ||
      isMuted
    ) {
      wakeActiveRef.current = false;
      try {
        wakeRecRef.current?.stop();
      } catch {
        // ignore
      }
      wakeRecRef.current = null;
      return;
    }

    const win = window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return;

    wakeActiveRef.current = true;
    let disposed = false;

    const bootWakeLoop = () => {
      if (disposed || !wakeActiveRef.current || pcmRecorderRef.current) return;
      try {
        const rec = new SpeechRec();
        rec.continuous = false;
        rec.interimResults = true;
        rec.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
        rec.onresult = (ev: any) => {
          let txt = '';
          let hasFinal = false;
          for (let i = 0; i < ev.results.length; i++) {
            txt += ` ${ev.results[i][0]?.transcript || ''}`;
            if (ev.results[i].isFinal) hasFinal = true;
          }
          const cleanedTxt = txt.trim();
          const wake = extractWakeWordCommand(cleanedTxt);
          const inFollowUp = Date.now() <= followUpUntilRef.current;

          // Silence rule: ignore background noise/unrelated speech unless "Hey India" or active follow-up window
          if (!wake.wakeDetected) {
            if (
              inFollowUp &&
              hasFinal &&
              !isTrivialVoiceNoise(cleanedTxt) &&
              cleanedTxt.length >= 3
            ) {
              setLiveTranscript(cleanedTxt);
              wakeActiveRef.current = false;
              try {
                rec.stop();
              } catch {
                // ignore
              }
              if (!settingsRef.current.voiceLockEnabled) {
                void executePersonalCommand(cleanedTxt).finally(() => {
                  if (!disposed) {
                    wakeActiveRef.current = true;
                    window.setTimeout(bootWakeLoop, 450);
                  }
                });
              } else {
                window.setTimeout(() => {
                  void startVerifiedTurnRef.current?.();
                }, 180);
              }
            }
            return;
          }

          // Wake word "Hey India" detected
          setLiveTranscript(cleanedTxt);
          wakeActiveRef.current = false;
          try {
            rec.stop();
          } catch {
            // ignore
          }

          if (!wake.commandText) {
            const greeting = getHeyIndiaWakeGreeting(cleanedTxt, language);
            setAssistantReply(greeting);
            setStatusBanner('Hey India awake — listening for your command...');
            followUpUntilRef.current = Date.now() + 25000;
            speakShortReply(greeting, () => {
              followUpUntilRef.current = Date.now() + 25000;
              if (disposed) return;
              if (settingsRef.current.voiceLockEnabled) {
                window.setTimeout(() => {
                  void startVerifiedTurnRef.current?.();
                }, 180);
              } else {
                wakeActiveRef.current = true;
                window.setTimeout(bootWakeLoop, 250);
              }
            });
            return;
          }

          setStatusBanner('Wake word "Hey INDIA" detected — processing command...');
          if (wake.commandText.length >= 2 && !settingsRef.current.voiceLockEnabled) {
            void executePersonalCommand(wake.commandText).finally(() => {
              if (!disposed) {
                followUpUntilRef.current = Date.now() + 25000;
                wakeActiveRef.current = true;
                window.setTimeout(bootWakeLoop, 450);
              }
            });
          } else {
            window.setTimeout(() => {
              void startVerifiedTurnRef.current?.();
            }, 180);
          }
        };
        rec.onend = () => {
          if (!disposed && wakeActiveRef.current && !pcmRecorderRef.current) {
            window.setTimeout(bootWakeLoop, 450);
          }
        };
        wakeRecRef.current = rec;
        rec.start();
      } catch {
        // ignore foreground speech restart error
      }
    };
    bootWakeLoop();

    return () => {
      disposed = true;
      wakeActiveRef.current = false;
      try {
        wakeRecRef.current?.abort();
      } catch {
        // ignore
      }
      wakeRecRef.current = null;
    };
  }, [executePersonalCommand, isMuted, language, micPermissionStatus, settings.assistantEnabled, settings.foregroundWakeWordEnabled, speakShortReply]);

  // ============================================================================
  // Mandatory 3-Step Passage Enrollment Handlers ("Register My Voice")
  // ============================================================================
  const handleStartEnrollSample = async (idx: number) => {
    if (!consentChecked) {
      setEnrollMessage('Please accept the Voice Privacy Consent first before recording.');
      return;
    }
    if (ownerTemplate) {
      setEnrollMessage('Owner profile is locked. Use Repeat Registration (Owner Gate) to re-register.');
      return;
    }
    if (idx > 0 && !enrollSamples[ENROLLMENT_PROMPTS[idx - 1].id]) {
      setEnrollMessage(`Please complete Test ${idx} cleanly first — mandatory steps cannot be skipped.`);
      return;
    }
    if (pcmRecorderRef.current || enrollRecordingIdx !== null) return;
    if (micPermissionStatus !== 'granted') {
      await handleRequestMicPermission();
      return;
    }

    setEnrollMessage(null);
    setEnrollLiveWords('');
    enrollTranscriptRef.current = '';
    enrollSpeechRecErroredRef.current = false;
    setEnrollRecordingIdx(idx);
    setMicOpenTelemetry(true);

    // Parallel live speech transcription to verify the full passage is read aloud
    const win = window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (SpeechRec) {
      try {
        const rec = new SpeechRec();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = 'en-IN';
        rec.onresult = (ev: any) => {
          let buf = '';
          for (let i = 0; i < ev.results.length; i++) {
            buf += ` ${ev.results[i][0]?.transcript || ''}`;
          }
          const clean = buf.trim();
          enrollTranscriptRef.current = clean;
          setEnrollLiveWords(clean);
        };
        rec.onerror = () => {
          enrollSpeechRecErroredRef.current = true;
        };
        rec.start();
        enrollSpeechRecRef.current = rec;
      } catch {
        enrollSpeechRecRef.current = null;
      }
    }

    try {
      const handle = await startLivePcmCapture((rms, bars) => {
        setMicLevel(rms);
        if (bars && bars.length > 0) setSpectrumBars(bars);
      });
      pcmRecorderRef.current = handle;
    } catch (err) {
      setEnrollRecordingIdx(null);
      setMicOpenTelemetry(false);
      setEnrollMessage(err instanceof Error ? err.message : 'Microphone blocked.');
    }
  };

  const handleStopEnrollSample = async (idx: number) => {
    const prompt = ENROLLMENT_PROMPTS[idx];
    const handle = pcmRecorderRef.current;
    if (!handle || !prompt) return;
    pcmRecorderRef.current = null;
    setEnrollRecordingIdx(null);
    setMicOpenTelemetry(false);
    setMicLevel(0);
    setSpectrumBars(Array(20).fill(0.08));

    const hadSpeechRec = Boolean(enrollSpeechRecRef.current) && !enrollSpeechRecErroredRef.current;
    try {
      enrollSpeechRecRef.current?.stop();
    } catch {
      // ignore
    }
    enrollSpeechRecRef.current = null;

    const { samples, sampleRate } = await handle.stop();
    const analyzed = extractVoiceBiometrics(samples, sampleRate);
    const spokenText = enrollTranscriptRef.current || enrollLiveWords || '';
    const completeness = verifyPassageCompleteness(
      prompt.text,
      spokenText,
      analyzed.activeSpeechSec,
      hadSpeechRec
    );

    setEnrollCompleteness((prev) => ({ ...prev, [prompt.id]: completeness }));

    if (!analyzed.qualityOk) {
      setEnrollMessage(`Test ${prompt.stepNumber} unclear — please retry: ${analyzed.qualityIssues.join('. ')}`);
      return;
    }
    if (analyzed.antiSpoof.spoofSuspected) {
      setEnrollMessage(`Anti-spoofing check flagged Test ${prompt.stepNumber}: ${analyzed.antiSpoof.flags[0]}. Speak live into your mic.`);
      return;
    }
    if (!completeness.complete) {
      setEnrollMessage(`Test ${prompt.stepNumber} incomplete — ${completeness.reason}`);
      return;
    }

    setEnrollSamples((prev) => ({ ...prev, [prompt.id]: analyzed }));
    if (allowRawClipOptIn && !enrollOwnerAudioRef) {
      setEnrollOwnerAudioRef({ samples, sampleRate });
    }
    setEnrollMessage(
      `Test ${prompt.stepNumber} passed (${completeness.reason} SNR ${analyzed.snrDb.toFixed(1)} dB · ${Math.round(analyzed.pitchMeanHz)} Hz).`
    );
    if (idx < 2) {
      setEnrollActiveStage((idx + 1) as 0 | 1 | 2);
    }
  };

  const handleSaveOwnerVoiceTemplate = async () => {
    if (!consentChecked) {
      setEnrollMessage('Explicit consent checkbox is required.');
      return;
    }
    const collected = ENROLLMENT_PROMPTS.map((p) => enrollSamples[p.id]).filter(Boolean);
    if (collected.length !== 3) {
      setEnrollMessage('All 3 mandatory reading tests (Test 1, Test 2, Test 3) must pass before saving.');
      return;
    }
    const pinCfg = readPinLockConfig();
    if (!pinCfg.enabled && recoveryPinInput.trim().length < 4) {
      setEnrollMessage('Create a 4+ character Owner Passcode so guests cannot alter or delete your profile.');
      return;
    }
    setEnrollSaving(true);
    setEnrollMessage(null);
    try {
      const tpl = await buildOwnerVoiceTemplate({
        samples: collected,
        ownerLabel: ownerNameInput.trim() || 'INDIA Owner',
        enrollmentLanguages: ['English', 'Hindi', 'Hinglish'],
        strictness: enrollStrictness,
        recoveryPasscode: recoveryPinInput.trim(),
      });
      await saveEncryptedOwnerTemplate(tpl);
      setOwnerTemplate(tpl);
      setEnrollSamples({});
      setEnrollCompleteness({});
      setEnrollActiveStage(0);
      setRecoveryPinInput('');
      setJustRegisteredSuccess(true);
      if (!allowRawClipOptIn) {
        setEnrollOwnerAudioRef(null);
      }
      setEnrollMessage('Registration successful: all 3 voice samples compared and encrypted (AES-256-GCM) locally.');
      setAuditLog(
        appendVoiceAuditLog({
          state: 'OWNER_VERIFIED',
          confidence: 1,
          livenessScore: 1,
          commandPreview: '3-Step Mandatory Voice Enrollment',
          actionTaken: 'executed',
          detail: 'All 3 passages verified & encrypted locally',
        })
      );
    } catch (err) {
      setEnrollMessage(err instanceof Error ? err.message : 'Voice comparison failed. Please retry unclear step.');
    } finally {
      setEnrollSaving(false);
    }
  };

  // ============================================================================
  // Voice Security Test Center Handlers (10 Real Scenarios)
  // ============================================================================
  const handleRecordTestVoice = async (kind: 'owner' | 'impostor') => {
    if (pcmRecorderRef.current || testRecordingKind !== null) return;
    setTestRecordingKind(kind);
    setMicOpenTelemetry(true);
    try {
      const handle = await startLivePcmCapture((rms) => setMicLevel(rms));
      pcmRecorderRef.current = handle;
    } catch (err) {
      setTestRecordingKind(null);
      setMicOpenTelemetry(false);
      setStatusBanner(err instanceof Error ? err.message : 'Mic access error');
    }
  };

  const handleFinishRecordTestVoice = async (kind: 'owner' | 'impostor') => {
    const handle = pcmRecorderRef.current;
    if (!handle) return;
    pcmRecorderRef.current = null;
    setTestRecordingKind(null);
    setMicOpenTelemetry(false);
    setMicLevel(0);

    const capture = await handle.stop();
    if (kind === 'owner') {
      setEnrollOwnerAudioRef(capture);
    } else {
      setLiveImpostorSample(capture);
    }
  };

  const handleRunFullTestSuite = async () => {
    setTestBusy(true);
    const tpl = ownerTemplate;
    const rows: TestCenterRow[] = [];

    // 1. Registered owner's voice
    if (!tpl) {
      rows.push({
        id: 1,
        label: "1. Registered owner's voice",
        category: 'Biometric Match',
        expectedOutcome: 'OWNER_VERIFIED',
        actualState: 'NOT ENROLLED',
        confidencePct: null,
        livenessPct: null,
        pitchDeltaHz: null,
        detail: 'Enroll owner voice first or record a live Owner Check sample.',
        passed: false,
      });
    } else if (enrollOwnerAudioRef) {
      const s1 = extractVoiceBiometrics(enrollOwnerAudioRef.samples, enrollOwnerAudioRef.sampleRate);
      const v1 = verifySpeakerAgainstOwner(s1, tpl, settings.strictness);
      rows.push({
        id: 1,
        label: "1. Registered owner's voice (live capture)",
        category: 'Biometric Match',
        expectedOutcome: 'OWNER_VERIFIED',
        actualState: v1.state,
        confidencePct: Math.round(v1.confidence * 100),
        livenessPct: Math.round(v1.livenessScore * 100),
        pitchDeltaHz: v1.pitchDeltaHz,
        detail: v1.reason,
        passed: v1.state === 'OWNER_VERIFIED',
      });
    } else {
      // Self-consistency check using stored template pitch & envelope notice
      rows.push({
        id: 1,
        label: "1. Registered owner's voice",
        category: 'Biometric Match',
        expectedOutcome: 'OWNER_VERIFIED',
        actualState: 'NEEDS LIVE SAMPLE',
        confidencePct: null,
        livenessPct: null,
        pitchDeltaHz: null,
        detail: 'Click "Record Live Owner Sample" above to verify real microphone speech against AES-GCM template.',
        passed: null,
      });
    }

    // 2. Another person's voice
    const impRaw = liveImpostorSample || {
      samples: generateTestAudioSignal('distinct_speaker', 1.6, 44100),
      sampleRate: 44100,
    };
    const s2 = extractVoiceBiometrics(impRaw.samples, impRaw.sampleRate);
    if (tpl) {
      const v2 = verifySpeakerAgainstOwner(s2, tpl, settings.strictness);
      rows.push({
        id: 2,
        label: liveImpostorSample
          ? "2. Another person's voice (live impostor mic)"
          : "2. Another person's voice (calibrated non-owner waveform)",
        category: 'Impostor Rejection',
        expectedOutcome: 'UNKNOWN_SPEAKER / BLOCKED',
        actualState: v2.state,
        confidencePct: Math.round(v2.confidence * 100),
        livenessPct: Math.round(v2.livenessScore * 100),
        pitchDeltaHz: v2.pitchDeltaHz,
        detail: v2.reason,
        passed: v2.state !== 'OWNER_VERIFIED',
      });
    } else {
      rows.push({
        id: 2,
        label: "2. Another person's voice",
        category: 'Impostor Rejection',
        expectedOutcome: 'UNKNOWN_SPEAKER',
        actualState: `Pitch ${Math.round(s2.pitchMeanHz)} Hz extracted`,
        confidencePct: null,
        livenessPct: Math.round(s2.antiSpoof.liveHumanScore * 100),
        pitchDeltaHz: null,
        detail: 'Enroll owner voice to measure live impostor rejection delta.',
        passed: null,
      });
    }

    // 3. Background noise
    const s3 = extractVoiceBiometrics(generateTestAudioSignal('background_noise', 1.6, 44100), 44100);
    const v3 = tpl ? verifySpeakerAgainstOwner(s3, tpl, settings.strictness) : null;
    rows.push({
      id: 3,
      label: '3. Background noise (fan/street SNR gate)',
      category: 'Noise Resilience',
      expectedOutcome: 'VERIFICATION_FAILED',
      actualState: v3 ? v3.state : s3.qualityOk ? 'PASSED_QUALITY' : 'VERIFICATION_FAILED',
      confidencePct: v3 ? Math.round(v3.confidence * 100) : 0,
      livenessPct: Math.round(s3.antiSpoof.liveHumanScore * 100),
      pitchDeltaHz: v3 ? v3.pitchDeltaHz : null,
      detail: s3.qualityIssues.join('; ') || v3?.reason || 'Low SNR rejected',
      passed: v3 ? v3.state !== 'OWNER_VERIFIED' : !s3.qualityOk,
    });

    // 4. Recorded speech playback
    const s4 = extractVoiceBiometrics(generateTestAudioSignal('simulated_replay', 1.6, 44100), 44100);
    const v4 = tpl ? verifySpeakerAgainstOwner(s4, tpl, settings.strictness) : null;
    rows.push({
      id: 4,
      label: '4. Recorded speech (band-limited speaker echo)',
      category: 'Anti-Spoofing PAD',
      expectedOutcome: 'SPOOF BLOCKED',
      actualState: s4.antiSpoof.spoofSuspected ? 'VERIFICATION_FAILED' : v4?.state || 'PASSED',
      confidencePct: v4 ? Math.round(v4.confidence * 100) : null,
      livenessPct: Math.round(s4.antiSpoof.liveHumanScore * 100),
      pitchDeltaHz: v4 ? v4.pitchDeltaHz : null,
      detail: `Replay Risk ${Math.round(s4.antiSpoof.replayRiskScore * 100)}% · ${s4.antiSpoof.flags[0] || 'Acoustic rolloff/echo check'}`,
      passed: s4.antiSpoof.spoofSuspected && (!v4 || v4.state !== 'OWNER_VERIFIED'),
    });

    // 5. Synthetic TTS speech
    const s5 = extractVoiceBiometrics(generateTestAudioSignal('synthetic_tts', 1.6, 44100), 44100);
    const v5 = tpl ? verifySpeakerAgainstOwner(s5, tpl, settings.strictness) : null;
    rows.push({
      id: 5,
      label: '5. Synthetic speech (phase-locked zero-jitter vocoder)',
      category: 'Anti-Spoofing PAD',
      expectedOutcome: 'SPOOF BLOCKED',
      actualState: s5.antiSpoof.spoofSuspected ? 'VERIFICATION_FAILED' : v5?.state || 'PASSED',
      confidencePct: v5 ? Math.round(v5.confidence * 100) : null,
      livenessPct: Math.round(s5.antiSpoof.liveHumanScore * 100),
      pitchDeltaHz: v5 ? v5.pitchDeltaHz : null,
      detail: `Synthetic Risk ${Math.round(s5.antiSpoof.syntheticRiskScore * 100)}% · Jitter ${(s5.antiSpoof.pitchJitterRatio * 100).toFixed(3)}%`,
      passed: s5.antiSpoof.spoofSuspected && (!v5 || v5.state !== 'OWNER_VERIFIED'),
    });

    // 6. Hindi command routing
    const r6 = resolveProIndiaVoiceIntent('Mausam aur AQI app kholo');
    rows.push({
      id: 6,
      label: '6. Hindi command ("Mausam aur AQI app kholo")',
      category: 'NLU Command Router',
      expectedOutcome: 'open_app_feature (city_pulse)',
      actualState: r6 ? `${r6.type}` : 'UNROUTED',
      confidencePct: null,
      livenessPct: null,
      pitchDeltaHz: null,
      detail: r6 && 'appId' in r6 ? `Routed cleanly -> ${r6.appId}` : 'Fallback to Gemini search',
      passed: r6?.type === 'open_app_feature' && r6.appId === 'city_pulse',
    });

    // 7. English command routing
    const r7 = resolveProIndiaVoiceIntent('Set a reminder for doctor visit tomorrow at 10 AM');
    rows.push({
      id: 7,
      label: '7. English command ("Set a reminder for doctor visit...")',
      category: 'NLU Command Router',
      expectedOutcome: 'voice_add_reminder',
      actualState: r7 ? r7.type : 'UNROUTED',
      confidencePct: null,
      livenessPct: null,
      pitchDeltaHz: null,
      detail: r7?.type === 'voice_add_reminder' ? `Reminder parsed: "${r7.payload.title}"` : 'No match',
      passed: r7?.type === 'voice_add_reminder',
    });

    // 8. Hinglish command routing
    const r8 = resolveProIndiaVoiceIntent('Ramesh ke naam 500 udhaar likho');
    rows.push({
      id: 8,
      label: '8. Hinglish command ("Ramesh ke naam 500 udhaar likho")',
      category: 'NLU Command Router',
      expectedOutcome: 'voice_khata_entry',
      actualState: r8 ? r8.type : 'UNROUTED',
      confidencePct: null,
      livenessPct: null,
      pitchDeltaHz: null,
      detail:
        r8?.type === 'voice_khata_entry'
          ? `Customer ${r8.payload.customerName} · Rs.${r8.payload.amount} (${r8.payload.txType})`
          : 'No match',
      passed: r8?.type === 'voice_khata_entry' && r8.payload.amount === 500,
    });

    // 9. Locked-screen activation check
    const caps = await inspectNativeAssistantCapabilities();
    setNativeCaps(caps);
    rows.push({
      id: 9,
      label: '9. Locked-screen activation',
      category: 'OS Architecture',
      expectedOutcome: 'Android Keyguard Assist + Step-up check',
      actualState: caps.lockScreenAssistSupported ? 'NATIVE ACTIVE' : 'REQUIRES ANDROID APK',
      confidencePct: null,
      livenessPct: null,
      pitchDeltaHz: null,
      detail: caps.lockScreenAssistSupported
        ? 'VoiceInteractionService keyguard launch & sensitive-lock gate verified.'
        : 'Implemented in native/android (supportsLaunchVoiceAssistFromKeyguard=true); restricted in web browsers.',
      passed: caps.lockScreenAssistSupported ? true : null,
    });

    // 10. Application-closed activation check
    rows.push({
      id: 10,
      label: '10. Application-closed activation',
      category: 'OS Architecture',
      expectedOutcome: 'Android VoiceInteractionSessionService',
      actualState: caps.appClosedAssistSupported ? 'NATIVE ACTIVE' : 'REQUIRES ANDROID APK',
      confidencePct: null,
      livenessPct: null,
      pitchDeltaHz: null,
      detail: caps.appClosedAssistSupported
        ? 'IndiaVoiceInteractionSessionService cold-start intent ready.'
        : 'Implemented in native/android VoiceInteractionService; browsers cannot listen when closed.',
      passed: caps.appClosedAssistSupported ? true : null,
    });

    setTestRows(rows);
    setAuditLog(
      appendVoiceAuditLog({
        state: tpl ? 'OWNER_VERIFIED' : 'VERIFICATION_FAILED',
        confidence: rows[0]?.confidencePct ? rows[0].confidencePct / 100 : 0,
        livenessScore: rows[3]?.livenessPct ? rows[3].livenessPct / 100 : 0,
        commandPreview: 'Voice Security Test Center Run (10 scenarios)',
        actionTaken: 'test_run',
        detail: `Passed ${rows.filter((r) => r.passed === true).length}/${rows.filter((r) => r.passed !== null).length} runnable checks`,
      })
    );
    setTestBusy(false);
  };

  // Empirical benchmark summary
  const benchmarkStats = useMemo(() => {
    const runnable = testRows.filter((r) => r.passed !== null);
    const passed = runnable.filter((r) => r.passed === true).length;
    return {
      total: testRows.length,
      runnableCount: runnable.length,
      passedCount: passed,
      ratePct: runnable.length > 0 ? Math.round((passed / runnable.length) * 100) : 0,
    };
  }, [testRows]);

  const authBadge = getAuthBadgeMeta(lastVerification?.state || null);
  const currentStepPrompt = ENROLLMENT_PROMPTS[enrollActiveStage];
  const capturedCount = ENROLLMENT_PROMPTS.filter((p) => Boolean(enrollSamples[p.id])).length;
  const showMicPermissionGate =
    micPermissionChecked &&
    (!isPermissionAllowed('microphone') || micPermissionStatus !== 'granted') &&
    (activeTab === 'register' || (fullScreenMode && !ownerTemplate));

  const wrapperClass = localFullScreen
    ? 'fixed inset-0 z-[85] overflow-y-auto bg-slate-50 dark:bg-[#040B20] p-4 sm:p-6 md:p-8'
    : 'space-y-6 pb-8';

  const innerContainerClass = localFullScreen ? 'max-w-5xl mx-auto space-y-6 pb-10' : 'space-y-6';

  return (
    <div className={wrapperClass}>
      <div className={innerContainerClass}>
        {/* Studio / Assistant Top Bar */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#07122E] p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {localFullScreen && onExitFullScreen && (
                <button
                  type="button"
                  onClick={() => {
                    stopAssistantAudioAndMic();
                    onExitFullScreen();
                  }}
                  aria-label="Back from INDIA Assistant"
                  className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>INDIA Assistant</span>
                  <span aria-hidden="true">·</span>
                  <span>AES-256-GCM On-Device Lock</span>
                  <span aria-hidden="true">·</span>
                  <span>{ownerTemplate ? `Owner: ${ownerTemplate.ownerLabel}` : 'Setup Required'}</span>
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white truncate">
                  Personal AI Voice Assistant &amp; 3-Step Verification
                </h2>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const nextEnabled = !settings.assistantEnabled;
                  updateSettings({
                    assistantEnabled: nextEnabled,
                    foregroundWakeWordEnabled: nextEnabled ? settings.foregroundWakeWordEnabled : false,
                  });
                  if (!nextEnabled) stopAssistantAudioAndMic();
                  else setPhase(isMuted ? 'muted' : 'idle');
                }}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                  settings.assistantEnabled
                    ? 'border-cyan-300 dark:border-cyan-700 bg-cyan-50 dark:bg-cyan-950/40 text-cyan-800 dark:text-cyan-200'
                    : 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                }`}
              >
                {settings.assistantEnabled ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                <span>{settings.assistantEnabled ? 'Assistant ON' : 'Assistant Disabled'}</span>
              </button>

              <button
                type="button"
                onClick={() => updateSettings({ voiceLockEnabled: !settings.voiceLockEnabled })}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                  settings.voiceLockEnabled
                    ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                }`}
              >
                {settings.voiceLockEnabled ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                <span>{settings.voiceLockEnabled ? 'Owner Lock ON' : 'Owner Lock OFF'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (localFullScreen && onExitFullScreen) {
                    stopAssistantAudioAndMic();
                    onExitFullScreen();
                  } else {
                    setLocalFullScreen((v) => !v);
                  }
                }}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
              >
                {localFullScreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                <span>{localFullScreen ? (onExitFullScreen ? 'Close' : 'Windowed') : 'Full Screen'}</span>
              </button>
            </div>
          </div>

          {/* Single-line Segmented Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {[
              { id: 'assistant' as const, label: 'INDIA Assistant Stage' },
              { id: 'register' as const, label: ownerTemplate ? 'Voice Profile (Registered)' : '3-Step Voice Setup' },
              { id: 'test_center' as const, label: 'Voice Security Test Center' },
              { id: 'native_setup' as const, label: 'Android & iOS Setup' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                if (micOpenTelemetry || enrollRecordingIdx !== null || testRecordingKind !== null) {
                  stopAssistantAudioAndMic();
                  setEnrollRecordingIdx(null);
                  setTestRecordingKind(null);
                }
                setActiveTab(t.id);
              }}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  activeTab === t.id
                    ? 'bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950'
                    : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* =================================================================== */}
        {/* FIRST-TIME MICROPHONE PERMISSION EXPLANATION & OFFICIAL OS DIALOG   */}
        {/* =================================================================== */}
        {showMicPermissionGate && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#07122E] p-5 sm:p-7 space-y-5">
            <div className="flex items-start gap-4">
              <div className="relative w-14 h-14 rounded-2xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center shrink-0">
                <img
                  src={indiaLogo}
                  alt="INDIA Assistant Logo"
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-full object-cover"
                />
                <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center shadow">
                  <Mic className="w-3.5 h-3.5" />
                </span>
              </div>
              <div className="space-y-1">
                <h3 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                  Microphone Permission Required for INDIA Assistant
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  To listen for &ldquo;Hey INDIA&rdquo;, verify your identity against unauthorized speakers, and transcribe your spoken questions, INDIA Assistant needs microphone access.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#040B20] p-4 space-y-2">
                <div className="font-bold text-slate-900 dark:text-white">
                  When Your Microphone Is Active
                </div>
                <ul className="space-y-1.5 text-slate-600 dark:text-slate-300 leading-relaxed">
                  <li>1. Only when you tap <strong>Start Reading</strong> during your 3-step voice registration.</li>
                  <li>2. When you tap <strong>Speak &amp; Verify</strong> inside INDIA Assistant.</li>
                  <li>3. When you explicitly switch Foreground &ldquo;Hey INDIA&rdquo; wake listening ON.</li>
                  <li>A bright live banner and sound-wave indicator always appear whenever the microphone is capturing. INDIA never records silently in the background.</li>
                </ul>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#040B20] p-4 space-y-2">
                <div className="font-bold text-slate-900 dark:text-white">
                  On-Device Voice Privacy Guarantee
                </div>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  Speaker verification runs locally inside this device using mathematical voice acoustics encrypted with AES-256-GCM. No raw voice clips are uploaded without your explicit agreement.
                </p>
              </div>
            </div>

            {micPermissionStatus === 'denied' && (
              <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/35 p-4 space-y-2 text-xs text-rose-800 dark:text-rose-200">
                <div className="font-bold flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>Microphone Access Is Currently Blocked</span>
                </div>
                <p>Follow these steps to enable Microphone access, then tap Check Permission Again:</p>
                <ul className="list-disc pl-5 space-y-1">
                  <li><strong>Browser (Chrome/Edge/Safari):</strong> Click the lock/tune icon beside the address bar, set <strong>Microphone</strong> to <strong>Allow</strong>, and reload if prompted.</li>
                  <li><strong>Android Device Settings:</strong> Open Settings &rarr; Apps &rarr; Browser / INDIA AI &rarr; Permissions &rarr; Microphone &rarr; <strong>Allow only while using the app</strong>.</li>
                  <li><strong>iPhone / iPad Settings:</strong> Open Settings &rarr; Safari / INDIA AI &rarr; Microphone &rarr; <strong>Allow</strong>.</li>
                </ul>
              </div>
            )}

            {micPermissionError && micPermissionStatus !== 'denied' && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-200">
                {micPermissionError}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={micRequestBusy}
                onClick={() => void handleRequestMicPermission()}
                className="min-h-[48px] px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2"
              >
                <Mic className="w-4 h-4" />
                <span>
                  {micRequestBusy
                    ? 'Requesting Official Permission...'
                    : micPermissionStatus === 'denied'
                    ? 'Check Permission Again'
                    : 'Allow Microphone Access'}
                </span>
              </button>

              {isPermissionAllowed('microphone') && micPermissionStatus === 'prompt' && (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Clicking opens the official operating system microphone permission dialog.
                </span>
              )}
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 1: FULL-SCREEN INDIA ASSISTANT VOICE STAGE                      */}
        {/* =================================================================== */}
        {activeTab === 'assistant' && !showMicPermissionGate && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left / Main Interactive Voice Stage */}
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#07122E] p-5 sm:p-6 space-y-5 flex flex-col justify-between">
              {/* Live Mic Telemetry Notice */}
              {micOpenTelemetry && (
                <div className="flex items-center justify-between rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/35 px-3.5 py-2 text-xs text-rose-700 dark:text-rose-200">
                  <span className="inline-flex items-center gap-2 font-semibold">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
                    Microphone Active — Listening &amp; Verifying Owner On-Device
                  </span>
                  <span className="font-mono tabular-nums">{Math.round(micLevel * 100)}% RMS</span>
                </div>
              )}

              {/* Animated INDIA Assistant Core Logo + Large Animated Mic + 20-Bar Live Sound Waves */}
              <div className="flex flex-col items-center text-center py-4 space-y-5">
                <div className="relative flex items-center justify-center">
                  <div
                    style={{
                      transform: `scale(${phase === 'listening' ? 1.08 + micLevel * 0.28 : phase === 'speaking' ? 1.14 : 1})`,
                      opacity: phase === 'idle' || phase === 'muted' || phase === 'disabled' ? 0.3 : 0.9,
                    }}
                    className={`absolute w-36 h-36 rounded-full transition-transform duration-150 pointer-events-none ${
                      lastVerification?.state === 'UNKNOWN_SPEAKER'
                        ? 'bg-rose-500/25 ring-2 ring-rose-400/70'
                        : phase === 'verifying'
                        ? 'bg-amber-400/25 ring-2 ring-amber-400/70'
                        : phase === 'speaking'
                        ? 'bg-emerald-400/25 ring-2 ring-emerald-400/70'
                        : 'bg-cyan-400/25 ring-2 ring-cyan-400/65'
                    }`}
                  />
                  <div className="relative w-28 h-28 rounded-full overflow-hidden ring-2 ring-cyan-400 bg-[#040C24] shadow-xl flex items-center justify-center">
                    <img
                      src={indiaLogo}
                      alt="INDIA Assistant Core Logo"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover scale-[1.16] opacity-90"
                    />
                    <span
                      className={`absolute bottom-1.5 right-1.5 w-9 h-9 rounded-full flex items-center justify-center shadow-lg border border-white/30 ${
                        phase === 'listening'
                          ? 'bg-rose-600 text-white animate-pulse'
                          : 'bg-blue-600 text-white'
                      }`}
                    >
                      {settings.assistantEnabled && !isMuted ? (
                        <Mic className="w-4 h-4" />
                      ) : (
                        <MicOff className="w-4 h-4" />
                      )}
                    </span>
                  </div>
                </div>

                {/* Live Animated Acoustic Sound Waves (20 frequency spectrum bars) */}
                <div
                  aria-label="Live sound wave visualizer"
                  className="flex items-center justify-center gap-1 h-12 px-4"
                >
                  {spectrumBars.map((val, idx) => {
                    const heightPct =
                      phase === 'listening'
                        ? Math.max(18, Math.round(val * 100))
                        : phase === 'speaking'
                        ? 35 + ((idx * 19) % 55)
                        : phase === 'verifying' || phase === 'thinking'
                        ? 28 + ((idx * 13) % 36)
                        : 14;
                    return (
                      <span
                        key={idx}
                        style={{ height: `${heightPct}%` }}
                        className={`w-1.5 rounded-full transition-all duration-100 ${
                          lastVerification?.state === 'UNKNOWN_SPEAKER'
                            ? 'bg-rose-500'
                            : phase === 'speaking'
                            ? 'bg-emerald-500'
                            : phase === 'listening'
                            ? 'bg-cyan-500'
                            : 'bg-slate-300 dark:bg-slate-700'
                        }`}
                      />
                    );
                  })}
                </div>

                <div className="space-y-1">
                  <div className="text-base font-bold text-slate-900 dark:text-white">
                    {!settings.assistantEnabled && 'INDIA Assistant Is Disabled'}
                    {settings.assistantEnabled && phase === 'listening' && 'Listening (Hindi · English · Hinglish)...'}
                    {settings.assistantEnabled && phase === 'verifying' && 'Checking Registered Owner Voiceprint...'}
                    {settings.assistantEnabled && phase === 'thinking' && 'Thinking & Preparing Response...'}
                    {settings.assistantEnabled && phase === 'speaking' && 'Speaking AI Response...'}
                    {settings.assistantEnabled && phase === 'muted' && 'Microphone & Speech Muted'}
                    {settings.assistantEnabled && phase === 'idle' &&
                      (ownerTemplate
                        ? `Ready — Protected for ${ownerTemplate.ownerLabel}`
                        : 'Complete 3-Step Voice Setup to Enable Owner Lock')}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {settings.foregroundWakeWordEnabled && settings.assistantEnabled
                      ? 'Foreground "Hey INDIA" wake-word listener is ON while this screen is open.'
                      : 'Tap Speak & Verify below (or enable "Hey INDIA" Wake Word). Speaker verification reduces impostor risk but is never 100% infallible.'}
                  </p>
                </div>
              </div>

              {/* Explicit Unknown Speaker / Owner Verified / Retry Status Banner */}
              {lastVerification && (
                <div className={`rounded-xl border p-3.5 space-y-2 ${authBadge.borderClass}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className={`flex items-center gap-2 text-xs font-bold ${authBadge.toneClass}`}>
                      {lastVerification.state === 'OWNER_VERIFIED' ? (
                        <ShieldCheck className="w-4 h-4 shrink-0" />
                      ) : lastVerification.state === 'UNKNOWN_SPEAKER' ? (
                        <ShieldAlert className="w-4 h-4 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                      )}
                      <span>
                        {lastVerification.state === 'UNKNOWN_SPEAKER'
                          ? 'UNKNOWN SPEAKER WARNING — COMMAND REJECTED'
                          : authBadge.title}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums text-xs text-slate-700 dark:text-slate-200">
                      {Math.round(lastVerification.confidence * 100)}% match · {Math.round(lastVerification.livenessScore * 100)}% live
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300">{lastVerification.reason}</p>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    Spectral {Math.round(lastVerification.spectralSimilarity * 100)}% · Pitch Δ {lastVerification.pitchDeltaHz} Hz · Threshold {Math.round(lastVerification.thresholdUsed * 100)}%
                  </div>
                </div>
              )}

              {statusBanner && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200">
                  {statusBanner}
                </div>
              )}

              {(liveTranscript || assistantReply) && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#040B20] p-4 space-y-2.5">
                  {liveTranscript && (
                    <div className="text-xs text-slate-600 dark:text-slate-300">
                      <span className="font-semibold text-slate-900 dark:text-white">Live Speech-to-Text: </span>
                      &ldquo;{liveTranscript}&rdquo;
                    </div>
                  )}
                  {assistantReply && (
                    <div className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
                      {assistantReply}
                    </div>
                  )}
                </div>
              )}

              {/* Primary Voice Controls (48px Thumb Hitboxes) */}
              <div className="flex flex-wrap items-center gap-2.5">
                {micOpenTelemetry ? (
                  <button
                    type="button"
                    onClick={() => void handleStopAndVerifySpeakTurn()}
                    className="flex-1 min-h-[48px] px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <Square className="w-4 h-4 fill-current" />
                    <span>Stop Listening &amp; Verify</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={loadingVault || isMuted || !settings.assistantEnabled}
                    onClick={() => void handleStartVerifiedSpeakTurn()}
                    className="flex-1 min-h-[48px] px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <Mic className="w-4 h-4" />
                    <span>Speak to INDIA Assistant</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={stopAssistantAudioAndMic}
                  className="min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Square className="w-4 h-4" />
                  <span>Stop Listening</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const nextMute = !isMuted;
                    setIsMuted(nextMute);
                    if (nextMute) stopAssistantAudioAndMic();
                    else setPhase(settings.assistantEnabled ? 'idle' : 'disabled');
                  }}
                  className="min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  {isMuted ? <VolumeX className="w-4 h-4 text-rose-500" /> : <Volume2 className="w-4 h-4" />}
                  <span>{isMuted ? 'Unmute' : 'Mute'}</span>
                </button>
              </div>

              {/* Typed Command Fallback */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!commandInput.trim() || !settings.assistantEnabled) return;
                  if (settings.voiceLockEnabled && ownerTemplate && lastVerification?.state !== 'OWNER_VERIFIED') {
                    setStatusBanner('Owner Voice Lock is ON — verify owner voice first before running commands.');
                    return;
                  }
                  setLiveTranscript(commandInput.trim());
                  void executePersonalCommand(commandInput.trim());
                  setCommandInput('');
                }}
                className="flex items-center gap-2 pt-1"
              >
                <input
                  type="text"
                  value={commandInput}
                  onChange={(e) => setCommandInput(e.target.value)}
                  placeholder="Type Hindi, English or Hinglish command..."
                  className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-xs font-semibold whitespace-nowrap"
                >
                  Run
                </button>
              </form>
            </div>

            {/* Right Column: Wake Word, Assistant Controls & Personal Commands */}
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#07122E] p-5 space-y-4">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Wake Word &amp; Assistant Settings
                </h3>

                <label className="flex items-start justify-between gap-3 cursor-pointer">
                  <div>
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      Enable &ldquo;Hey INDIA&rdquo; Wake Word (Foreground)
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Listens in foreground while INDIA is open. Background, minimized, and lock-screen wake require native Android VoiceInteractionService packaging.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.foregroundWakeWordEnabled}
                    onChange={(e) => updateSettings({ foregroundWakeWordEnabled: e.target.checked })}
                    className="mt-1 h-4 w-4 rounded border-slate-300"
                  />
                </label>

                <label className="flex items-start justify-between gap-3 cursor-pointer pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      Continuous Natural Conversation
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Keep follow-up context ready after INDIA finishes speaking.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.continuousConversation}
                    onChange={(e) => updateSettings({ continuousConversation: e.target.checked })}
                    className="mt-1 h-4 w-4 rounded border-slate-300"
                  />
                </label>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    Supported Owner Commands (Tap to Test Verified Flow)
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {[
                      'Explain photosynthesis and quantum computing simply',
                      'Open YouTube',
                      'Search Google for ISRO Gaganyaan mission updates',
                      'Open https://isro.gov.in website',
                      'Create note: Finish science project slides',
                      'Set reminder for evening revision at 6 PM',
                      'Open phone Wi-Fi settings',
                      'AI Creative Studio kholo',
                    ].map((cmd) => (
                      <button
                        key={cmd}
                        type="button"
                        onClick={() => {
                          if (!settings.assistantEnabled) {
                            setStatusBanner('Enable INDIA Assistant first.');
                            return;
                          }
                          if (settings.voiceLockEnabled && ownerTemplate && lastVerification?.state !== 'OWNER_VERIFIED') {
                            setCommandInput(cmd);
                            setStatusBanner('Command queued. Tap "Speak to INDIA Assistant" to verify owner voice.');
                            return;
                          }
                          setLiveTranscript(cmd);
                          void executePersonalCommand(cmd);
                        }}
                        className="text-left min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 text-xs text-slate-700 dark:text-slate-300 transition-colors"
                      >
                        &ldquo;{cmd}&rdquo;
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 2: MANDATORY 3-STEP VOICE REGISTRATION + SUCCESS SCREEN         */}
        {/* =================================================================== */}
        {activeTab === 'register' && !showMicPermissionGate && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#07122E] p-5 sm:p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {ownerTemplate ? 'Owner Voice Profile Registered' : 'Mandatory 3-Step Voice Registration'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  All 3 reading tests are mandatory and cannot be skipped. Templates are encrypted locally with AES-256-GCM.
                </p>
              </div>
              {ownerTemplate && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setPendingSensitive({
                        spoken: 'Repeat 3-step owner voice registration',
                        actionSummary: 'Unlock & repeat mandatory 3-step voice registration',
                        reason: 'Another person cannot replace the owner voice. Authenticate with Owner Passcode / App PIN.',
                        kind: 'reregister_voice',
                      })
                    }
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Repeat Registration</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPendingSensitive({
                        spoken: 'Delete owner voice profile',
                        actionSummary: 'Permanently delete encrypted owner voice profile',
                        reason: 'Requires Owner Passcode / App PIN authentication before removing owner voice security.',
                        kind: 'delete_voice',
                      })
                    }
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/70 text-xs font-semibold text-rose-600 dark:text-rose-400 inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Voice Profile</span>
                  </button>
                </div>
              )}
            </div>

            {ownerTemplate ? (
              <div className="rounded-2xl border border-emerald-300/80 dark:border-emerald-700/60 bg-emerald-50/70 dark:bg-emerald-950/25 p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-2.5 text-emerald-700 dark:text-emerald-300 font-bold text-base">
                  <CheckCircle2 className="w-6 h-6 shrink-0" />
                  <span>
                    {justRegisteredSuccess
                      ? 'Registration Successful — INDIA Assistant Voice Profile Active'
                      : 'Encrypted Owner Voice Template Active'}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-slate-700 dark:text-slate-300 font-mono tabular-nums">
                  <div className="rounded-xl bg-white/70 dark:bg-slate-900/60 px-3 py-2">
                    Owner: {ownerTemplate.ownerLabel}
                  </div>
                  <div className="rounded-xl bg-white/70 dark:bg-slate-900/60 px-3 py-2">
                    Mandatory Samples Verified: {ownerTemplate.sampleCount}/3
                  </div>
                  <div className="rounded-xl bg-white/70 dark:bg-slate-900/60 px-3 py-2">
                    Vocal Pitch Baseline: {Math.round(ownerTemplate.meanPitchHz)} Hz
                  </div>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  All three voice samples were compared for consistency, fused into a single AES-256-GCM encrypted template, and stored on-device. Raw recordings are not stored permanently unless you explicitly opted in. Note that no speaker recognition system guarantees 100% accuracy under extreme noise or close mimics—high-risk actions always require passcode/device confirmation.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setJustRegisteredSuccess(false);
                      setActiveTab('assistant');
                    }}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-2"
                  >
                    <Mic className="w-4 h-4" />
                    <span>Open INDIA Assistant Voice Screen</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('test_center')}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200"
                  >
                    Run 10-Case Security Test Center
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Explicit Consent & No-Raw-Storage Notice */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#040B20] p-4 space-y-3">
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    Voice Registration Consent &amp; Security Policy
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    You will read 3 different passages aloud. After quality, anti-spoofing, and completeness checks, INDIA creates an encrypted acoustic voiceprint locally on your device. Raw voice recordings are discarded immediately after processing unless you explicitly opt in below.
                  </p>
                  <label className="flex items-start gap-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={consentChecked}
                      onChange={(e) => setConsentChecked(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300"
                    />
                    <span>
                      I consent to recording these 3 voice samples on-device to verify my identity as the owner.
                    </span>
                  </label>
                  <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowRawClipOptIn}
                      onChange={(e) => setAllowRawClipOptIn(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300"
                    />
                    <span>
                      Optional: Keep one temporary in-memory sample in this session for the Voice Security Test Center (unchecked = raw audio discarded immediately).
                    </span>
                  </label>
                </div>

                {/* 3-Step Sequential Stepper Header (Zero Skipping) */}
                <div className="grid grid-cols-3 gap-2">
                  {ENROLLMENT_PROMPTS.map((step, idx) => {
                    const done = Boolean(enrollSamples[step.id]);
                    const unlocked = idx === 0 || Boolean(enrollSamples[ENROLLMENT_PROMPTS[idx - 1].id]);
                    const isCurrent = enrollActiveStage === idx;
                    return (
                      <button
                        key={step.id}
                        type="button"
                        disabled={!unlocked}
                        onClick={() => {
                          if (unlocked && enrollRecordingIdx === null) {
                            setEnrollActiveStage(idx as 0 | 1 | 2);
                          }
                        }}
                        className={`min-h-[48px] px-3 py-2 rounded-xl border text-left transition-colors ${
                          done
                            ? 'border-emerald-400 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                            : isCurrent
                            ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/35 text-slate-900 dark:text-white'
                            : 'border-slate-200 dark:border-slate-800 opacity-55 text-slate-500'
                        }`}
                      >
                        <div className="text-[11px] font-semibold">
                          Step {step.stepNumber} of 3 {done ? '· Passed' : unlocked ? '' : '· Locked'}
                        </div>
                        <div className="text-xs font-bold truncate">
                          {step.title.replace(/^Test \d+\s+–\s+/, '')}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Active Mandatory Passage Card (Large Clear Reading Text) */}
                {currentStepPrompt && (
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-[#040B20] p-5 sm:p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-cyan-400">
                        {currentStepPrompt.title}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {currentStepPrompt.hint}
                      </span>
                    </div>

                    <p className="text-lg sm:text-xl font-semibold leading-relaxed text-slate-900 dark:text-white bg-white dark:bg-[#07122E] rounded-xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
                      &ldquo;{currentStepPrompt.text}&rdquo;
                    </p>

                    {enrollRecordingIdx === enrollActiveStage && (
                      <div className="space-y-2 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50/80 dark:bg-rose-950/30 p-3.5">
                        <div className="flex items-center justify-between text-xs font-semibold text-rose-700 dark:text-rose-200">
                          <span className="inline-flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
                            Microphone Active — Read the entire passage above aloud
                          </span>
                          <span className="font-mono tabular-nums">{Math.round(micLevel * 100)}% RMS</span>
                        </div>
                        <div className="flex items-center gap-1 h-6">
                          {spectrumBars.slice(0, 16).map((bar, bIdx) => (
                            <span
                              key={bIdx}
                              style={{ height: `${Math.max(20, Math.round(bar * 100))}%` }}
                              className="w-1.5 rounded-full bg-rose-500 transition-all duration-100"
                            />
                          ))}
                        </div>
                        {enrollLiveWords && (
                          <p className="text-xs text-slate-700 dark:text-slate-200">
                            Heard so far: &ldquo;{enrollLiveWords}&rdquo;
                          </p>
                        )}
                      </div>
                    )}

                    {enrollCompleteness[currentStepPrompt.id] && enrollRecordingIdx !== enrollActiveStage && (
                      <div
                        className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                          enrollSamples[currentStepPrompt.id]
                            ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                            : 'border-amber-300 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200'
                        }`}
                      >
                        {enrollCompleteness[currentStepPrompt.id].reason}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3">
                      {enrollRecordingIdx === enrollActiveStage ? (
                        <button
                          type="button"
                          onClick={() => void handleStopEnrollSample(enrollActiveStage)}
                          className="min-h-[48px] px-6 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold inline-flex items-center gap-2"
                        >
                          <Square className="w-4 h-4 fill-current" />
                          <span>Finish Reading &amp; Verify Sample</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleStartEnrollSample(enrollActiveStage)}
                          className="min-h-[48px] px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center gap-2"
                        >
                          <Mic className="w-4 h-4" />
                          <span>
                            {enrollSamples[currentStepPrompt.id]
                              ? `Re-Record Test ${currentStepPrompt.stepNumber}`
                              : `Start Reading (Test ${currentStepPrompt.stepNumber})`}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Final Registration Controls (Owner Label, Passcode & Strictness) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Owner Name
                    </label>
                    <input
                      type="text"
                      value={ownerNameInput}
                      onChange={(e) => setOwnerNameInput(e.target.value)}
                      placeholder="e.g., Daksh"
                      className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Owner Passcode (4+ chars)
                    </label>
                    <input
                      type="password"
                      value={recoveryPinInput}
                      onChange={(e) => setRecoveryPinInput(e.target.value)}
                      placeholder="Protects delete / re-register"
                      className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Verification Strictness
                    </label>
                    <select
                      value={enrollStrictness}
                      onChange={(e) => setEnrollStrictness(e.target.value as 'balanced' | 'strict')}
                      className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                    >
                      <option value="balanced">Balanced (78% match)</option>
                      <option value="strict">Strict Security (85% match)</option>
                    </select>
                  </div>
                </div>

                {enrollMessage && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200">
                    {enrollMessage}
                  </div>
                )}

                <button
                  type="button"
                  disabled={enrollSaving || capturedCount !== 3}
                  onClick={() => void handleSaveOwnerVoiceTemplate()}
                  className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
                >
                  <Fingerprint className="w-4 h-4" />
                  <span>
                    {enrollSaving
                      ? 'Comparing 3 Samples & Encrypting...'
                      : `Compare All 3 Samples & Save Profile (${capturedCount}/3)`}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}

      {/* ===================================================================== */}
      {/* TAB 3: VOICE SECURITY TEST CENTER (10 ACTUAL SCENARIOS)               */}
      {/* ===================================================================== */}
      {activeTab === 'test_center' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#07122E] p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Voice Security Test Center (10 Diagnostics)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Measures live DSP speaker similarity, anti-spoofing presentation attacks, multilingual commands, and native OS availability using real test signals.
              </p>
            </div>
            <button
              type="button"
              disabled={testBusy}
              onClick={() => void handleRunFullTestSuite()}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2 shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{testBusy ? 'Running Diagnostics...' : 'Run 10-Scenario Test Suite'}</span>
            </button>
          </div>

          {/* Live Owner / Live Impostor Capture Strip for Real Microphone Tests */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  Scenario 1 Live Owner Sample
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {enrollOwnerAudioRef ? 'Ready for test run' : 'Optional: speak 2s as Owner'}
                </div>
              </div>
              {testRecordingKind === 'owner' ? (
                <button
                  type="button"
                  onClick={() => void handleFinishRecordTestVoice('owner')}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold"
                >
                  Stop
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleRecordTestVoice('owner')}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100"
                >
                  Record Owner
                </button>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  Scenario 2 Live Impostor Sample
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {liveImpostorSample ? 'Live impostor audio captured' : 'Uses calibrated distinct waveform by default'}
                </div>
              </div>
              {testRecordingKind === 'impostor' ? (
                <button
                  type="button"
                  onClick={() => void handleFinishRecordTestVoice('impostor')}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold"
                >
                  Stop
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleRecordTestVoice('impostor')}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100"
                >
                  Record Friend
                </button>
              )}
            </div>
          </div>

          {/* Empirical Accuracy Summary */}
          {testRows.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#040B20] p-4 font-mono tabular-nums">
              <div>
                <div className="text-[11px] text-slate-500">Scenarios Audited</div>
                <div className="text-lg font-bold text-slate-900 dark:text-white">{benchmarkStats.total}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Runnable Here</div>
                <div className="text-lg font-bold text-slate-900 dark:text-white">{benchmarkStats.runnableCount}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Measured Passed</div>
                <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400">{benchmarkStats.passedCount}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Observed Pass Rate</div>
                <div className="text-lg font-bold text-cyan-600 dark:text-cyan-400">{benchmarkStats.ratePct}%</div>
              </div>
            </div>
          )}

          {/* Results List */}
          {testRows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              Click &ldquo;Run 10-Scenario Test Suite&rdquo; to evaluate real DSP metrics, anti-spoofing replay/synthetic checks, Hindi/English/Hinglish routing, and native Android/iOS runtime boundaries.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              {testRows.map((row) => (
                <div key={row.id} className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2">
                      {row.passed === true ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      ) : row.passed === false ? (
                        <ShieldAlert className="w-4 h-4 text-rose-500 shrink-0" />
                      ) : (
                        <Activity className="w-4 h-4 text-amber-500 shrink-0" />
                      )}
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">{row.label}</span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">{row.detail}</p>
                  </div>
                  <div className="text-right font-mono tabular-nums text-[11px] shrink-0">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">{row.actualState}</div>
                    {row.confidencePct !== null && (
                      <div className="text-slate-500">
                        Score {row.confidencePct}% · Live {row.livenessPct ?? 0}%
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: ANDROID & IOS NATIVE SETUP + PRIVACY & AUDIT LOG               */}
      {/* ===================================================================== */}
      {activeTab === 'native_setup' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#07122E] p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-3">
                <Smartphone className="w-5 h-5 text-cyan-500 shrink-0" />
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Native Android &amp; iOS Assistant Integration
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Current runtime: {nativeCaps?.environment || 'Detecting...'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  void requestDefaultAssistantSettings().then((r) => setStatusBanner(r.message));
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 text-xs font-semibold whitespace-nowrap"
              >
                Select INDIA as Default Digital Assistant
              </button>
            </div>

            {nativeCaps && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#040B20] p-4 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {nativeCaps.osRestrictionSummary}
              </div>
            )}

            {statusBanner && (
              <div className="rounded-xl border border-cyan-300/60 dark:border-cyan-700/60 bg-cyan-50/60 dark:bg-cyan-950/30 p-3 text-xs text-slate-800 dark:text-cyan-100">
                {statusBanner}
              </div>
            )}

            {/* Honest Capability Table */}
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-900/80 text-slate-700 dark:text-slate-300">
                  <tr>
                    <th className="p-3 font-semibold">Feature</th>
                    <th className="p-3 font-semibold">Implementation Status</th>
                    <th className="p-3 font-semibold">OS Scope &amp; Restrictions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-600 dark:text-slate-300">
                  <tr>
                    <td className="p-3 font-medium text-slate-900 dark:text-white">Owner Voice Registration &amp; AES-256-GCM</td>
                    <td className="p-3">Implemented Live + Android Keystore + iOS Keychain</td>
                    <td className="p-3">Runs on-device now in Web/PWA &amp; inside native projects</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-slate-900 dark:text-white">Anti-Spoofing (Replay, Synthetic, Noise)</td>
                    <td className="p-3">Implemented Live On-Device</td>
                    <td className="p-3">Spectral rolloff, comb echo, pitch micro-jitter &amp; SNR gating</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-slate-900 dark:text-white">Android VoiceInteractionService &amp; Lock Screen</td>
                    <td className="p-3">Native Kotlin Code Included (`/native/android`)</td>
                    <td className="p-3">Requires Capacitor/Android Studio APK packaging + setting Default Digital Assistant</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-slate-900 dark:text-white">Screen-Off Always-On DSP Hotword</td>
                    <td className="p-3">OS-Restricted (OEM Signature Required)</td>
                    <td className="p-3">Android restricts CAPTURE_AUDIO_HOTWORD to preinstalled/system-signed apps</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-slate-900 dark:text-white">iOS Voice Activation (`/native/ios`)</td>
                    <td className="p-3">Apple-Supported APIs Implemented</td>
                    <td className="p-3">Foreground AVAudioEngine + Siri AppIntents; Apple blocks 3P background wake word</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Privacy Switches */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  const nextMic = !isPermissionAllowed('microphone');
                  setSingleAppPermission('microphone', nextMic);
                  if (!nextMic) {
                    updateSettings({ foregroundWakeWordEnabled: false, voiceLockEnabled: settings.voiceLockEnabled });
                    stopAssistantAudioAndMic();
                  }
                  setStatusBanner(nextMic ? 'Microphone access enabled.' : 'Voice recognition & microphone disabled.');
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-2"
              >
                {isPermissionAllowed('microphone') ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4 text-rose-500" />}
                <span>{isPermissionAllowed('microphone') ? 'Disable Voice Microphone' : 'Enable Voice Microphone'}</span>
              </button>

              <button
                type="button"
                onClick={() => updateSettings({ cloudTranscriptionConsent: !settings.cloudTranscriptionConsent })}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-2"
              >
                <Shield className="w-4 h-4" />
                <span>Cloud Speech Fallback: {settings.cloudTranscriptionConsent ? 'Allowed' : 'Blocked (On-Device Only)'}</span>
              </button>
            </div>
          </div>

          {/* Audit Log */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#07122E] p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <History className="w-4 h-4 text-cyan-500" />
              <span>Voice Authentication Audit Log</span>
            </div>
            {auditLog.length === 0 ? (
              <p className="text-xs text-slate-500">No verification events recorded yet.</p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-64 overflow-y-auto">
                {auditLog.slice(0, 12).map((entry) => (
                  <div key={entry.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-white truncate">
                        {entry.state.replace(/_/g, ' ')} · {entry.commandPreview}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">{entry.detail}</div>
                    </div>
                    <div className="font-mono tabular-nums text-[11px] text-slate-500 shrink-0 text-right">
                      <div>{Math.round(entry.confidence * 100)}%</div>
                      <div>{new Date(entry.timestamp).toLocaleTimeString()}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* STEP-UP OWNER CONFIRMATION & PASSCODE MODAL                           */}
      {/* ===================================================================== */}
      {pendingSensitive && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[95] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1738] p-5 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2.5 text-amber-600 dark:text-amber-300">
              <KeyRound className="w-5 h-5 shrink-0" />
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Sensitive Action Confirmation
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {pendingSensitive.reason}
            </p>
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-xs font-medium text-slate-800 dark:text-slate-100">
              Action: {pendingSensitive.actionSummary}
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Enter Owner Security Passcode or App PIN
              </label>
              <input
                type="password"
                value={stepUpPin}
                onChange={(e) => {
                  setStepUpPin(e.target.value);
                  setStepUpError('');
                }}
                placeholder="Enter PIN / Passcode"
                className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              />
              {stepUpError && <p className="text-xs text-rose-500 mt-1">{stepUpError}</p>}
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setPendingSensitive(null);
                  setStepUpPin('');
                  setStepUpError('');
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  void (async () => {
                    const pinCfg = readPinLockConfig();
                    const hasAnyPin = Boolean(
                      (pinCfg.enabled && pinCfg.pinHash) || ownerTemplate?.recoveryPassHash
                    );
                    if (hasAnyPin) {
                      const ok = await verifyOwnerPasscode(stepUpPin);
                      if (!ok) {
                        setStepUpError('Incorrect owner passcode or App PIN.');
                        return;
                      }
                    }

                    const action = pendingSensitive;
                    setPendingSensitive(null);
                    setStepUpPin('');
                    setStepUpError('');

                    if (action.kind === 'delete_voice' || action.kind === 'reregister_voice') {
                      await deleteEncryptedOwnerTemplate();
                      setOwnerTemplate(null);
                      setLastVerification(null);
                      setJustRegisteredSuccess(false);
                      setEnrollActiveStage(0);
                      setEnrollSamples({});
                      setEnrollCompleteness({});
                      setEnrollMessage(
                        action.kind === 'delete_voice'
                          ? 'Encrypted owner voice profile permanently deleted.'
                          : 'Previous profile cleared after owner confirmation. Complete Test 1, Test 2, and Test 3 below.'
                      );
                      setAuditLog(
                        appendVoiceAuditLog({
                          state: 'OWNER_VERIFIED',
                          confidence: 1,
                          livenessScore: 1,
                          commandPreview: action.actionSummary,
                          actionTaken: 'executed',
                          detail: 'Step-up PIN verified',
                        })
                      );
                      return;
                    }

                    await executePersonalCommand(action.spoken, true);
                  })();
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
              >
                Confirm &amp; Execute
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
};
