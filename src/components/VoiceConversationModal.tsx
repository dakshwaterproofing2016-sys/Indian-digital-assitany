import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Bell,
  Camera,
  Check,
  CheckCheck,
  ChevronDown,
  Copy,
  Eye,
  FileText,
  Image as ImageIcon,
  Loader2,
  Menu,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  Pause,
  PhoneOff,
  Play,
  Plus,
  RefreshCw,
  Share2,
  Sun,
  SwitchCamera,
  ThumbsDown,
  ThumbsUp,
  User,
  Volume2,
  VolumeX,
  Globe,
  X,
} from 'lucide-react';
import indiaLogo from '../assets/images/india_app_logo_1794727269228.jpg';
import { DialectTone, LanguagePreference, VoicePreset } from '../types/aether';
import { addCallSummary, type CallSummaryEntry } from '../utils/memoryKnowledgeStore';
import { resilientJsonFetch, streamSSE } from '../utils/resilientFetch';
import { isPermissionAllowed } from '../utils/permissionsStore';
import { compressPickedImageFile } from '../utils/indexedMediaVault';
import { extractWakeWordCommand } from '../utils/voiceBiometricsEngine';
import {
  getHeyIndiaRepeatPrompt,
  getHeyIndiaWakeGreeting,
  isTrivialVoiceNoise,
  limitSpokenSentences,
  sanitizeForVoiceTTS,
} from '../utils/voiceTtsSanitizer';

type ConversationPhase = 'connecting' | 'listening' | 'thinking' | 'speaking' | 'muted' | 'error';
type EngineMode = 'live' | 'adaptive';

interface VoiceTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
  durationSec?: number;
}

interface VoiceConversationModalProps {
  open: boolean;
  onClose: () => void;
  language: LanguagePreference;
  onChangeLanguage?: (lang: LanguagePreference) => void;
  dialectTone?: DialectTone;
  onChangeDialectTone?: (tone: DialectTone) => void;
  voice: VoicePreset;
  onChangeVoice: (voice: VoicePreset) => void;
  historySeed: { role: 'user' | 'assistant'; content: string }[];
  onSaveTurn: (userText: string, assistantText: string) => void;
  onAudioLevelChange?: (level: number) => void;
  lockInDevice?: boolean;
  onCallSummarySaved?: (entry: CallSummaryEntry) => void;
  pendingReminderCount?: number;
  onOpenReminders?: () => void;
}

const WAVE_HEIGHTS_LEFT = [14, 22, 34, 48, 62, 46, 30, 18, 12];
const WAVE_HEIGHTS_RIGHT = [12, 18, 30, 46, 62, 48, 34, 22, 14];
const MINI_PLAYER_BARS = [28, 48, 72, 42, 88, 64, 96, 54, 78, 44, 86, 60, 40, 74, 52, 32, 62, 38];

function formatTimeShort(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  } catch {
    return 'Now';
  }
}

function formatDuration(sec: number): string {
  const s = Math.max(1, Math.round(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem < 10 ? `0${rem}` : rem}`;
}

function estimateSpeechDuration(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(3, Math.min(90, Math.round(words / 2.4)));
}

function downsampleTo16kPCMBase64(inputData: Float32Array, inputSampleRate: number): string {
  const targetRate = 16000;
  let samples = inputData;

  if (inputSampleRate > targetRate) {
    const ratio = inputSampleRate / targetRate;
    const newLength = Math.floor(inputData.length / ratio);
    const downsampled = new Float32Array(newLength);
    for (let i = 0; i < newLength; i++) {
      const start = Math.floor(i * ratio);
      const end = Math.min(Math.floor((i + 1) * ratio), inputData.length);
      let sum = 0;
      for (let j = start; j < end; j++) {
        sum += inputData[j];
      }
      downsampled[i] = sum / Math.max(1, end - start);
    }
    samples = downsampled;
  }

  const buffer = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64PCMToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768;
  }
  return float32;
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to encode audio'));
    reader.readAsDataURL(blob);
  });
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export const VoiceConversationModal: React.FC<VoiceConversationModalProps> = ({
  open,
  onClose,
  language,
  onChangeLanguage,
  dialectTone = 'dost',
  onChangeDialectTone,
  voice,
  onChangeVoice,
  historySeed,
  onSaveTurn,
  onAudioLevelChange,
  lockInDevice = false,
  onCallSummarySaved,
  pendingReminderCount = 0,
  onOpenReminders,
}) => {
  const [phase, setPhase] = useState<ConversationPhase>('connecting');
  const [engine, setEngine] = useState<EngineMode>('live');
  const [isMuted, setIsMuted] = useState(false);
  const [turns, setTurns] = useState<VoiceTurn[]>([]);
  const [liveUserDraft, setLiveUserDraft] = useState('');
  const [liveAssistantDraft, setLiveAssistantDraft] = useState('');
  const [statusNote, setStatusNote] = useState('Listening...');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);

  // Controls matching photo & enhanced features
  const [menuOpen, setMenuOpen] = useState(false);
  const [voiceWebSearch, setVoiceWebSearch] = useState(true);
  const [playingTurnId, setPlayingTurnId] = useState<string | null>(null);
  const [turnFeedback, setTurnFeedback] = useState<Record<string, 'up' | 'down'>>({});
  const [copiedTurnId, setCopiedTurnId] = useState<string | null>(null);
  const [expandedActionTurnId, setExpandedActionTurnId] = useState<string | null>(null);
  const [attachmentBusy, setAttachmentBusy] = useState<'image' | 'pdf' | null>(null);

  // Live Camera & Screen Share inside Voice Conversation
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<'environment' | 'user'>('environment');
  const [visionSource, setVisionSource] = useState<'camera' | 'screen'>('camera');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [autoVision, setAutoVision] = useState(true);
  const [savingSummary, setSavingSummary] = useState(false);
  const [summarySavedToast, setSummarySavedToast] = useState<string | null>(null);
  const [wakeWordOnly, setWakeWordOnly] = useState(false);

  // Refs for stable pipeline
  const languageRef = useRef(language);
  const dialectToneRef = useRef(dialectTone);
  const voiceRef = useRef(voice);
  const historySeedRef = useRef(historySeed);
  const onSaveTurnRef = useRef(onSaveTurn);
  const voiceWebSearchRef = useRef(voiceWebSearch);
  const wakeWordOnlyRef = useRef(wakeWordOnly);
  const followUpUntilRef = useRef(0);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);
  useEffect(() => {
    dialectToneRef.current = dialectTone;
  }, [dialectTone]);
  useEffect(() => {
    voiceRef.current = voice;
  }, [voice]);
  useEffect(() => {
    historySeedRef.current = historySeed;
  }, [historySeed]);
  useEffect(() => {
    onSaveTurnRef.current = onSaveTurn;
  }, [onSaveTurn]);
  useEffect(() => {
    voiceWebSearchRef.current = voiceWebSearch;
  }, [voiceWebSearch]);
  useEffect(() => {
    wakeWordOnlyRef.current = wakeWordOnly;
  }, [wakeWordOnly]);

  const isMountedRef = useRef(false);
  const manualClosingRef = useRef(false);
  const isMutedRef = useRef(false);
  const engineRef = useRef<EngineMode>('live');
  const phaseRef = useRef<ConversationPhase>('connecting');
  const livePipelineAttachedRef = useRef(false);

  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const inputSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const adaptiveChunksRef = useRef<Blob[]>([]);
  const vadIntervalRef = useRef<number | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const chatAbortRef = useRef<AbortController | null>(null);
  const turnsHistoryRef = useRef<{ role: 'user' | 'assistant'; content: string }[]>([]);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  // Hidden pickers for Image and PDF
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  // Camera refs
  const cameraActiveRef = useRef(false);
  const autoVisionRef = useRef(true);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraIntervalRef = useRef<number | null>(null);
  const latestCameraFrameRef = useRef<string | null>(null);

  const liveUserAccRef = useRef('');
  const liveAssistantAccRef = useRef('');

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    cameraActiveRef.current = cameraActive;
  }, [cameraActive]);
  useEffect(() => {
    autoVisionRef.current = autoVision;
  }, [autoVision]);

  useEffect(() => {
    if (!onAudioLevelChange) return;
    if (!open) {
      onAudioLevelChange(0);
      return;
    }
    const reactive = phase === 'speaking' ? Math.max(0.48, audioLevel) : audioLevel;
    onAudioLevelChange(Math.min(1, reactive));
  }, [audioLevel, onAudioLevelChange, open, phase]);

  useEffect(() => {
    return () => {
      onAudioLevelChange?.(0);
    };
  }, [onAudioLevelChange]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns.length, liveUserDraft, liveAssistantDraft]);

  const ensureOutputAudioCtx = useCallback(() => {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!outputCtxRef.current || outputCtxRef.current.state === 'closed') {
      outputCtxRef.current = new AudioCtx({ sampleRate: 24000 });
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    }
    if (outputCtxRef.current.state === 'suspended') {
      void outputCtxRef.current.resume().catch(() => {});
    }
    return outputCtxRef.current;
  }, []);

  const stopPlayback = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // ignore
      }
    }
    activeSourcesRef.current = [];
    if (outputCtxRef.current && outputCtxRef.current.state !== 'closed') {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }

    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setPlayingTurnId(null);
  }, []);

  const stopLiveCamera = useCallback(() => {
    if (cameraIntervalRef.current !== null) {
      window.clearInterval(cameraIntervalRef.current);
      cameraIntervalRef.current = null;
    }
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current = null;
    }
    if (cameraVideoRef.current) {
      cameraVideoRef.current.srcObject = null;
    }
    latestCameraFrameRef.current = null;
    cameraActiveRef.current = false;
    setCameraActive(false);
    setCameraLoading(false);
  }, []);

  const captureCameraJpegBase64 = useCallback((): string | null => {
    const video = cameraVideoRef.current;
    if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return null;
    if (!cameraCanvasRef.current) {
      cameraCanvasRef.current = document.createElement('canvas');
    }
    const canvas = cameraCanvasRef.current;
    const maxW = 640;
    const scale = video.videoWidth > maxW ? maxW / video.videoWidth : 1;
    const w = Math.max(160, Math.round(video.videoWidth * scale));
    const h = Math.max(120, Math.round(video.videoHeight * scale));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
    const comma = dataUrl.indexOf(',');
    const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : '';
    if (b64.length > 100) {
      latestCameraFrameRef.current = b64;
      return b64;
    }
    return null;
  }, []);

  const startLiveCamera = useCallback(
    async (facing: 'environment' | 'user' = cameraFacing) => {
      if (!isPermissionAllowed('camera')) {
        setCameraError('Camera permission Profile me band hai. Profile me jaakar Camera ON karein.');
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera unavailable in this browser.');
        return;
      }
      setCameraLoading(true);
      setCameraError(null);

      if (cameraIntervalRef.current !== null) {
        window.clearInterval(cameraIntervalRef.current);
        cameraIntervalRef.current = null;
      }
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach((t) => t.stop());
        cameraStreamRef.current = null;
      }

      try {
        let camStream: MediaStream;
        try {
          camStream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: {
              facingMode: { ideal: facing },
              width: { ideal: 640 },
              height: { ideal: 480 },
            },
          });
        } catch {
          camStream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
        }

        if (!isMountedRef.current) {
          camStream.getTracks().forEach((t) => t.stop());
          return;
        }

        cameraStreamRef.current = camStream;
        setVisionSource('camera');
        setCameraFacing(facing);
        setCameraActive(true);
        cameraActiveRef.current = true;
        setCameraLoading(false);

        window.requestAnimationFrame(() => {
          const vid = cameraVideoRef.current;
          if (vid && cameraStreamRef.current) {
            vid.srcObject = cameraStreamRef.current;
            void vid.play().catch(() => {});
          }
        });

        cameraIntervalRef.current = window.setInterval(() => {
          if (!isMountedRef.current || !cameraActiveRef.current || !autoVisionRef.current) return;
          const b64 = captureCameraJpegBase64();
          if (
            b64 &&
            engineRef.current === 'live' &&
            wsRef.current &&
            wsRef.current.readyState === WebSocket.OPEN
          ) {
            wsRef.current.send(JSON.stringify({ video: b64 }));
          }
        }, 1000);
      } catch (err) {
        setCameraLoading(false);
        setCameraActive(false);
        cameraActiveRef.current = false;
        const msg = err instanceof Error ? err.message : 'Camera permission denied';
        setCameraError(
          msg.toLowerCase().includes('denied') || msg.toLowerCase().includes('permission')
            ? 'Camera permission blocked. Allow camera access and retry.'
            : msg
        );
      }
    },
    [cameraFacing, captureCameraJpegBase64]
  );

  const startLiveScreenShare = useCallback(async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setCameraError('Screen Share is not supported in this browser tab.');
      return;
    }
    setCameraLoading(true);
    setCameraError(null);

    if (cameraIntervalRef.current !== null) {
      window.clearInterval(cameraIntervalRef.current);
      cameraIntervalRef.current = null;
    }
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current = null;
    }

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 2 },
        audio: false,
      });
      if (!isMountedRef.current) {
        displayStream.getTracks().forEach((t) => t.stop());
        return;
      }

      const [vTrack] = displayStream.getVideoTracks();
      if (vTrack) {
        vTrack.onended = () => stopLiveCamera();
      }

      cameraStreamRef.current = displayStream;
      setVisionSource('screen');
      setCameraActive(true);
      cameraActiveRef.current = true;
      setCameraLoading(false);

      window.requestAnimationFrame(() => {
        const vid = cameraVideoRef.current;
        if (vid && cameraStreamRef.current) {
          vid.srcObject = cameraStreamRef.current;
          void vid.play().catch(() => {});
        }
      });

      cameraIntervalRef.current = window.setInterval(() => {
        if (!isMountedRef.current || !cameraActiveRef.current || !autoVisionRef.current) return;
        const b64 = captureCameraJpegBase64();
        if (
          b64 &&
          engineRef.current === 'live' &&
          wsRef.current &&
          wsRef.current.readyState === WebSocket.OPEN
        ) {
          wsRef.current.send(JSON.stringify({ video: b64 }));
        }
      }, 1000);
    } catch (err) {
      setCameraLoading(false);
      setCameraActive(false);
      cameraActiveRef.current = false;
      const msg = err instanceof Error ? err.message : 'Screen share canceled';
      if (!msg.toLowerCase().includes('abort') && !msg.toLowerCase().includes('cancel')) {
        setCameraError(msg);
      }
    }
  }, [captureCameraJpegBase64, stopLiveCamera]);

  useEffect(() => {
    if (cameraActive && cameraVideoRef.current && cameraStreamRef.current) {
      if (cameraVideoRef.current.srcObject !== cameraStreamRef.current) {
        cameraVideoRef.current.srcObject = cameraStreamRef.current;
      }
      void cameraVideoRef.current.play().catch(() => {});
    }
  }, [cameraActive]);

  const cleanupAll = useCallback(() => {
    manualClosingRef.current = true;
    livePipelineAttachedRef.current = false;
    stopLiveCamera();

    if (vadIntervalRef.current !== null) {
      window.clearInterval(vadIntervalRef.current);
      vadIntervalRef.current = null;
    }
    if (chatAbortRef.current) {
      chatAbortRef.current.abort();
      chatAbortRef.current = null;
    }
    stopPlayback();

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;

    if (inputSourceRef.current) {
      try {
        inputSourceRef.current.disconnect();
      } catch {
        // ignore
      }
      inputSourceRef.current = null;
    }
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
        processorRef.current.onaudioprocess = null;
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    if (inputCtxRef.current) {
      try {
        void inputCtxRef.current.close();
      } catch {
        // ignore
      }
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      try {
        void outputCtxRef.current.close();
      } catch {
        // ignore
      }
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, [stopLiveCamera, stopPlayback]);

  const play24kPCMChunk = useCallback(
    (base64Data: string) => {
      try {
        const ctx = ensureOutputAudioCtx();
        const floatData = base64PCMToFloat32(base64Data);
        const buffer = ctx.createBuffer(1, floatData.length, 24000);
        buffer.getChannelData(0).set(floatData);

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);

        const now = ctx.currentTime;
        if (nextStartTimeRef.current < now) {
          nextStartTimeRef.current = now + 0.025;
        }
        source.start(nextStartTimeRef.current);
        nextStartTimeRef.current += buffer.duration;

        activeSourcesRef.current.push(source);
        source.onended = () => {
          activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== source);
          if (
            activeSourcesRef.current.length === 0 &&
            isMountedRef.current &&
            engineRef.current === 'live' &&
            phaseRef.current === 'speaking'
          ) {
            setPhase(isMutedRef.current ? 'muted' : 'listening');
            setStatusNote(isMutedRef.current ? 'Muted' : 'Listening...');
          }
        };
      } catch {
        // ignore malformed chunk
      }
    },
    [ensureOutputAudioCtx]
  );

  const speakAdaptiveReply = useCallback(
    async (replyText: string, onDone: () => void, turnId?: string) => {
      if (!isMountedRef.current) return;
      setPhase('speaking');
      setStatusNote('Speaking...');
      if (turnId) setPlayingTurnId(turnId);

      const finish = () => {
        setPlayingTurnId(null);
        onDone();
      };

      const cleanSpeechReply = sanitizeForVoiceTTS(replyText, 1800);
      if (!cleanSpeechReply) {
        finish();
        return;
      }

      try {
        const ttsData = await resilientJsonFetch<{ audioBase64: string; mimeType: string }>(
          '/api/tts',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: cleanSpeechReply,
              voiceName: voiceRef.current,
              language: languageRef.current,
              dialectTone: dialectToneRef.current,
            }),
          },
          1,
          25000
        );
        if (!isMountedRef.current) return;

        try {
          const ctx = ensureOutputAudioCtx();
          const rawBuf = base64ToArrayBuffer(ttsData.audioBase64);
          const decoded = await ctx.decodeAudioData(rawBuf.slice(0));
          if (!isMountedRef.current) return;
          const source = ctx.createBufferSource();
          source.buffer = decoded;
          source.connect(ctx.destination);
          activeSourcesRef.current.push(source);
          source.onended = () => {
            activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== source);
            finish();
          };
          source.start();
          return;
        } catch {
          const audio = new Audio(
            `data:${ttsData.mimeType || 'audio/wav'};base64,${ttsData.audioBase64}`
          );
          audioPlayerRef.current = audio;
          audio.onended = () => {
            audioPlayerRef.current = null;
            finish();
          };
          audio.onerror = () => {
            audioPlayerRef.current = null;
            finish();
          };
          await audio.play();
        }
      } catch {
        if (!isMountedRef.current) return;
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          try {
            window.speechSynthesis.cancel();
            const utter = new SpeechSynthesisUtterance(cleanSpeechReply.slice(0, 1200));
            utter.lang = /[\u0900-\u097F]/.test(cleanSpeechReply) ? 'hi-IN' : 'en-IN';
            utter.onend = finish;
            utter.onerror = finish;
            window.speechSynthesis.speak(utter);
            return;
          } catch {
            // ignore
          }
        }
        finish();
      }
    },
    [ensureOutputAudioCtx]
  );

  const runAdaptiveTextOrAudioTurn = useCallback(
    async (opts: {
      audioBlob?: Blob;
      explicitPrompt?: string;
      explicitAttachments?: { mimeType: string; data: string; name?: string }[];
    }) => {
      if (!isMountedRef.current) return;
      setPhase('thinking');
      setStatusNote(opts.explicitAttachments?.length ? 'Analyzing file...' : 'Thinking...');

      try {
        let userText = (opts.explicitPrompt || '').trim();
        if (!userText && opts.audioBlob) {
          const cleanMime = (opts.audioBlob.type || 'audio/webm').split(';')[0].trim() || 'audio/webm';
          const audioBase64 = await blobToBase64(opts.audioBlob);
          const tr = await resilientJsonFetch<{ text: string }>(
            '/api/transcribe',
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                audioBase64,
                mimeType: cleanMime,
                language: languageRef.current,
              }),
            },
            1,
            25000
          );
          userText = (tr?.text || '').trim();
        }

        if (!userText || isTrivialVoiceNoise(userText)) return false;
        if (!isMountedRef.current) return false;

        const wakeParsed = extractWakeWordCommand(userText);
        const inFollowUpWindow = Date.now() <= followUpUntilRef.current;

        // Activation rule: when Hey India Wake Mode is enabled, stay silent on unaddressed background speech
        if (
          !opts.explicitPrompt &&
          wakeWordOnlyRef.current &&
          !wakeParsed.wakeDetected &&
          !inFollowUpWindow
        ) {
          setPhase(isMutedRef.current ? 'muted' : 'listening');
          setStatusNote(isMutedRef.current ? 'Muted' : 'Say "Hey India"...');
          return false;
        }

        // Wake-only phrase ("Hey India" without command): respond with brief greeting and open follow-up window
        if (!opts.explicitPrompt && wakeParsed.wakeDetected && !wakeParsed.commandText) {
          const greeting = getHeyIndiaWakeGreeting(userText, languageRef.current);
          const now = Date.now();
          const uId = `vt-${now}-u`;
          const aId = `vt-${now + 1}-a`;
          followUpUntilRef.current = now + 25000;
          setTurns((prev) => [
            ...prev,
            { id: uId, role: 'user', text: userText, timestamp: now },
            {
              id: aId,
              role: 'assistant',
              text: greeting,
              timestamp: now + 1,
              durationSec: estimateSpeechDuration(greeting),
            },
          ]);
          turnsHistoryRef.current = [
            ...turnsHistoryRef.current,
            { role: 'user', content: userText },
            { role: 'assistant', content: greeting },
          ];
          await speakAdaptiveReply(
            greeting,
            () => {
              followUpUntilRef.current = Date.now() + 25000;
              if (isMountedRef.current && !manualClosingRef.current) {
                setPhase(isMutedRef.current ? 'muted' : 'listening');
                setStatusNote(isMutedRef.current ? 'Muted' : 'Listening...');
              }
            },
            aId
          );
          return true;
        }

        const effectiveUserText =
          !opts.explicitPrompt && wakeParsed.wakeDetected && wakeParsed.commandText
            ? wakeParsed.commandText
            : userText;

        const uId = `vt-${Date.now()}-u`;
        setTurns((prev) => [...prev, { id: uId, role: 'user', text: effectiveUserText, timestamp: Date.now() }]);

        const shouldAttachCam = Boolean(opts.explicitPrompt) || autoVisionRef.current;
        const freshCam =
          !opts.explicitAttachments?.length && cameraActiveRef.current && shouldAttachCam
            ? captureCameraJpegBase64() || latestCameraFrameRef.current
            : null;

        const finalAttachments = opts.explicitAttachments?.length
          ? opts.explicitAttachments
          : freshCam
          ? [{ mimeType: 'image/jpeg', data: freshCam, name: 'voice-live-camera.jpg' }]
          : undefined;

        const userMessagePayload: {
          role: 'user' | 'assistant';
          content: string;
          attachments?: { mimeType: string; data: string; name?: string }[];
        } = {
          role: 'user',
          content: effectiveUserText,
          ...(finalAttachments ? { attachments: finalAttachments } : {}),
        };

        turnsHistoryRef.current = [...turnsHistoryRef.current, { role: 'user', content: effectiveUserText }];
        const requestMessages = [
          ...turnsHistoryRef.current.slice(-11, -1),
          userMessagePayload,
        ];

        const controller = new AbortController();
        chatAbortRef.current = controller;
        let fullReply = '';
        setLiveAssistantDraft('');

        await streamSSE(
          '/api/chat/stream',
          {
            messages: requestMessages,
            mode: 'chat',
            reasoningDepth: 'instant',
            webSearch: voiceWebSearchRef.current,
            language: languageRef.current,
            dialectTone: dialectToneRef.current,
            spoken: true,
          },
          {
            onChunk: (chunk) => {
              fullReply += chunk;
              if (isMountedRef.current) {
                setLiveAssistantDraft(limitSpokenSentences(fullReply, 3) || fullReply);
              }
            },
            onError: (err) => {
              if (!fullReply) fullReply = err.message;
            },
          },
          controller.signal
        );

        chatAbortRef.current = null;
        if (!isMountedRef.current) return false;
        const cleanReply =
          limitSpokenSentences(fullReply.trim(), 3) ||
          getHeyIndiaRepeatPrompt(effectiveUserText, languageRef.current);
        const aId = `vt-${Date.now()}-a`;
        followUpUntilRef.current = Date.now() + 25000;
        setLiveAssistantDraft('');
        setTurns((prev) => [
          ...prev,
          {
            id: aId,
            role: 'assistant',
            text: cleanReply,
            timestamp: Date.now(),
            durationSec: estimateSpeechDuration(cleanReply),
          },
        ]);
        turnsHistoryRef.current = [...turnsHistoryRef.current, { role: 'assistant', content: cleanReply }];
        onSaveTurnRef.current(effectiveUserText, cleanReply);

        await speakAdaptiveReply(
          cleanReply,
          () => {
            followUpUntilRef.current = Date.now() + 25000;
            if (isMountedRef.current && !manualClosingRef.current) {
              setPhase(isMutedRef.current ? 'muted' : 'listening');
              setStatusNote(isMutedRef.current ? 'Muted' : 'Listening...');
            }
          },
          aId
        );
        return true;
      } catch (err) {
        if (!isMountedRef.current) return false;
        const msg = err instanceof Error ? err.message : 'Voice turn failed';
        setErrorText(msg);
        return false;
      }
    },
    [captureCameraJpegBase64, speakAdaptiveReply]
  );

  const startAdaptiveListenTurn = useCallback(async () => {
    if (!isMountedRef.current || manualClosingRef.current) return;
    if (isMutedRef.current) {
      setPhase('muted');
      setStatusNote('Muted');
      return;
    }

    if (vadIntervalRef.current !== null) {
      window.clearInterval(vadIntervalRef.current);
      vadIntervalRef.current = null;
    }
    if (inputSourceRef.current) {
      try {
        inputSourceRef.current.disconnect();
      } catch {
        // ignore
      }
      inputSourceRef.current = null;
    }

    try {
      let stream = streamRef.current;
      if (!stream || stream.getAudioTracks().every((t) => t.readyState !== 'live')) {
        if (!isPermissionAllowed('microphone')) {
          setErrorText('Microphone permission Profile me band hai. Profile me Microphone ON karein.');
          setPhase('error');
          return;
        }
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        streamRef.current = stream;
      }

      const candidateTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4;codecs=mp4a.40.2',
        'audio/mp4',
        'audio/ogg;codecs=opus',
        'audio/ogg',
      ];
      const mimeType = candidateTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      adaptiveChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          adaptiveChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        if (vadIntervalRef.current !== null) {
          window.clearInterval(vadIntervalRef.current);
          vadIntervalRef.current = null;
        }
        setAudioLevel(0);
        if (!isMountedRef.current || manualClosingRef.current || isMutedRef.current) return;

        const rawMime = recorder.mimeType || mimeType || 'audio/webm';
        const cleanMime = rawMime.split(';')[0].trim() || 'audio/webm';
        const blob = new Blob(adaptiveChunksRef.current, { type: cleanMime });

        if (blob.size < 250) {
          if (isMountedRef.current && !isMutedRef.current && !manualClosingRef.current) {
            void startAdaptiveListenTurn();
          }
          return;
        }

        const handled = await runAdaptiveTextOrAudioTurn({ audioBlob: blob });
        if (!isMountedRef.current || manualClosingRef.current) return;
        if (!handled) {
          if (!isMutedRef.current) {
            setPhase('listening');
            setStatusNote('Listening...');
            void startAdaptiveListenTurn();
          }
          return;
        }
        if (!isMutedRef.current) {
          void startAdaptiveListenTurn();
        } else {
          setPhase('muted');
          setStatusNote('Muted');
        }
      };

      try {
        if (!inputCtxRef.current || inputCtxRef.current.state === 'closed') {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          inputCtxRef.current = new AudioCtx();
        }
        const ctx = inputCtxRef.current;
        if (ctx.state === 'suspended') {
          await ctx.resume().catch(() => {});
        }
        const src = ctx.createMediaStreamSource(stream);
        inputSourceRef.current = src;
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        src.connect(analyser);
        const dataArray = new Uint8Array(analyser.fftSize);

        let speechDetected = false;
        let silenceMs = 0;
        let noiseSamples = 0;
        let noiseSum = 0;
        let threshold = 0.022;
        const startedAt = Date.now();

        vadIntervalRef.current = window.setInterval(() => {
          if (!mediaRecorderRef.current || mediaRecorderRef.current.state !== 'recording') return;
          analyser.getByteTimeDomainData(dataArray);
          let sumSq = 0;
          for (let i = 0; i < dataArray.length; i++) {
            const v = (dataArray[i] - 128) / 128;
            sumSq += v * v;
          }
          const rms = Math.sqrt(sumSq / dataArray.length);
          setAudioLevel(Math.min(1, rms * 5.5));

          if (noiseSamples < 3) {
            noiseSamples++;
            noiseSum += rms;
            threshold = Math.max(0.018, Math.min(0.06, (noiseSum / noiseSamples) * 2.1));
          }

          if (rms > threshold) {
            speechDetected = true;
            silenceMs = 0;
          } else if (speechDetected) {
            silenceMs += 150;
            if (silenceMs >= 950 && Date.now() - startedAt > 850) {
              if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
                mediaRecorderRef.current.stop();
              }
            }
          } else if (Date.now() - startedAt > 14000) {
            if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
              mediaRecorderRef.current.stop();
            }
          }
        }, 150);
      } catch {
        // VAD optional
      }

      recorder.start(250);
      setPhase('listening');
      setStatusNote('Listening...');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Microphone access blocked';
      setErrorText(msg);
      setPhase('error');
      setStatusNote('Tap Mic');
    }
  }, [runAdaptiveTextOrAudioTurn]);

  const switchToAdaptiveEngine = useCallback(
    () => {
      if (engineRef.current === 'adaptive' || manualClosingRef.current) return;
      engineRef.current = 'adaptive';
      livePipelineAttachedRef.current = false;
      setEngine('adaptive');
      if (inputSourceRef.current) {
        try {
          inputSourceRef.current.disconnect();
        } catch {
          // ignore
        }
        inputSourceRef.current = null;
      }
      if (processorRef.current) {
        try {
          processorRef.current.disconnect();
          processorRef.current.onaudioprocess = null;
        } catch {
          // ignore
        }
        processorRef.current = null;
      }
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // ignore
        }
        wsRef.current = null;
      }
      void startAdaptiveListenTurn();
    },
    [startAdaptiveListenTurn]
  );

  const startLiveSession = useCallback(async () => {
    manualClosingRef.current = false;
    livePipelineAttachedRef.current = false;
    setErrorText(null);
    setPhase('connecting');
    setStatusNote('Connecting...');
    engineRef.current = 'live';
    setEngine('live');
    turnsHistoryRef.current = [...historySeedRef.current];
    setTurns([]);
    setLiveUserDraft('');
    setLiveAssistantDraft('');
    liveUserAccRef.current = '';
    liveAssistantAccRef.current = '';

    try {
      ensureOutputAudioCtx();
    } catch {
      // ignore
    }

    if (!isPermissionAllowed('microphone')) {
      setErrorText('Microphone permission Profile me band hai. Profile me jaakar Microphone ON karein.');
      setPhase('error');
      setStatusNote('Mic band hai');
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorText('Microphone access unavailable in this browser view.');
      setPhase('error');
      setStatusNote('Mic unavailable');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (!isMountedRef.current || manualClosingRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/api/live-voice?voice=${encodeURIComponent(
        voiceRef.current
      )}&language=${encodeURIComponent(languageRef.current)}&dialectTone=${encodeURIComponent(
        dialectToneRef.current
      )}&wakeMode=${wakeWordOnlyRef.current ? '1' : '0'}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      let liveReady = false;
      const connectTimeout = window.setTimeout(() => {
        if (!liveReady && isMountedRef.current && !manualClosingRef.current && engineRef.current === 'live') {
          switchToAdaptiveEngine();
        }
      }, 4500);

      ws.onmessage = async (event) => {
        if (!isMountedRef.current || manualClosingRef.current) return;
        try {
          const msg = JSON.parse(event.data as string) as {
            type?: string;
            data?: string;
            text?: string;
          };

          if (msg.type === 'ready') {
            liveReady = true;
            window.clearTimeout(connectTimeout);
            if (engineRef.current !== 'live' || livePipelineAttachedRef.current) return;
            livePipelineAttachedRef.current = true;

            setPhase(isMutedRef.current ? 'muted' : 'listening');
            setStatusNote(isMutedRef.current ? 'Muted' : 'Listening...');

            try {
              const AudioCtx =
                window.AudioContext ||
                (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
              const inCtx = new AudioCtx({ sampleRate: 16000 });
              inputCtxRef.current = inCtx;
              if (inCtx.state === 'suspended') {
                await inCtx.resume().catch(() => {});
              }
              const src = inCtx.createMediaStreamSource(stream);
              inputSourceRef.current = src;
              const proc = inCtx.createScriptProcessor(4096, 1, 1);
              processorRef.current = proc;

              proc.onaudioprocess = (e) => {
                if (
                  isMutedRef.current ||
                  ws.readyState !== WebSocket.OPEN ||
                  engineRef.current !== 'live'
                ) {
                  return;
                }
                const inputBuf = e.inputBuffer.getChannelData(0);
                let sum = 0;
                for (let i = 0; i < inputBuf.length; i += 8) {
                  sum += inputBuf[i] * inputBuf[i];
                }
                const rms = Math.sqrt(sum / Math.max(1, inputBuf.length / 8));
                setAudioLevel(Math.min(1, rms * 5.5));

                const base64 = downsampleTo16kPCMBase64(inputBuf, inCtx.sampleRate);
                ws.send(JSON.stringify({ audio: base64 }));
              };

              const zeroGain = inCtx.createGain();
              zeroGain.gain.value = 0;
              src.connect(proc);
              proc.connect(zeroGain);
              zeroGain.connect(inCtx.destination);

              if (cameraActiveRef.current) {
                const snap = captureCameraJpegBase64();
                if (snap && ws.readyState === WebSocket.OPEN) {
                  ws.send(JSON.stringify({ video: snap }));
                }
              }
            } catch {
              switchToAdaptiveEngine();
            }
          } else if (msg.type === 'fallback') {
            window.clearTimeout(connectTimeout);
            switchToAdaptiveEngine();
          } else if (msg.type === 'inputTranscript' && msg.text) {
            liveUserAccRef.current += msg.text;
            setLiveUserDraft(liveUserAccRef.current);
          } else if (msg.type === 'outputTranscript' && msg.text) {
            liveAssistantAccRef.current += msg.text;
            setLiveAssistantDraft(liveAssistantAccRef.current);
          } else if (msg.type === 'audio' && msg.data) {
            setPhase('speaking');
            setStatusNote('Speaking...');
            play24kPCMChunk(msg.data);
          } else if (msg.type === 'interrupted') {
            stopPlayback();
            setPhase(isMutedRef.current ? 'muted' : 'listening');
            setStatusNote('Listening...');
          } else if (msg.type === 'turnComplete') {
            const uText = liveUserAccRef.current.trim();
            const aText = liveAssistantAccRef.current.trim();
            const now = Date.now();
            if (uText || aText) {
              setTurns((prev) => [
                ...prev,
                ...(uText ? [{ id: `lt-${now}-u`, role: 'user' as const, text: uText, timestamp: now }] : []),
                ...(aText
                  ? [
                      {
                        id: `lt-${now + 1}-a`,
                        role: 'assistant' as const,
                        text: aText,
                        timestamp: now + 1,
                        durationSec: estimateSpeechDuration(aText),
                      },
                    ]
                  : []),
              ]);
              if (uText && aText) {
                onSaveTurnRef.current(uText, aText);
              }
            }
            liveUserAccRef.current = '';
            liveAssistantAccRef.current = '';
            setLiveUserDraft('');
            setLiveAssistantDraft('');
            if (activeSourcesRef.current.length === 0) {
              setPhase(isMutedRef.current ? 'muted' : 'listening');
              setStatusNote(isMutedRef.current ? 'Muted' : 'Listening...');
            }
          }
        } catch {
          // ignore
        }
      };

      ws.onerror = () => {
        window.clearTimeout(connectTimeout);
        if (isMountedRef.current && !manualClosingRef.current && engineRef.current === 'live') {
          switchToAdaptiveEngine();
        }
      };

      ws.onclose = () => {
        window.clearTimeout(connectTimeout);
        if (isMountedRef.current && !manualClosingRef.current && engineRef.current === 'live') {
          switchToAdaptiveEngine();
        }
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Microphone permission denied';
      setErrorText(
        msg.toLowerCase().includes('denied') || msg.toLowerCase().includes('permission')
          ? 'Microphone permission blocked. Allow mic in browser site settings and retry.'
          : msg
      );
      setPhase('error');
      setStatusNote('Tap Mic');
    }
  }, [captureCameraJpegBase64, ensureOutputAudioCtx, play24kPCMChunk, stopPlayback, switchToAdaptiveEngine]);

  useEffect(() => {
    if (!open) {
      isMountedRef.current = false;
      cleanupAll();
      return;
    }
    isMountedRef.current = true;
    void startLiveSession();
    return () => {
      isMountedRef.current = false;
      cleanupAll();
    };
  }, [open, cleanupAll, startLiveSession]);

  if (!open) return null;

  const handleToggleMute = () => {
    ensureOutputAudioCtx();
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    isMutedRef.current = nextMuted;

    if (engineRef.current === 'adaptive') {
      if (nextMuted) {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
          try {
            mediaRecorderRef.current.onstop = null;
            mediaRecorderRef.current.stop();
          } catch {
            // ignore
          }
        }
        setPhase('muted');
        setStatusNote('Muted');
      } else if (phaseRef.current === 'muted') {
        void startAdaptiveListenTurn();
      }
    } else {
      setPhase(nextMuted ? 'muted' : 'listening');
      setStatusNote(nextMuted ? 'Muted' : 'Listening...');
    }
  };

  const handleToggleCamera = () => {
    ensureOutputAudioCtx();
    if (cameraActive && visionSource === 'camera') {
      stopLiveCamera();
    } else {
      void startLiveCamera(cameraFacing);
    }
  };

  const handleToggleScreenShare = () => {
    ensureOutputAudioCtx();
    if (cameraActive && visionSource === 'screen') {
      stopLiveCamera();
    } else {
      void startLiveScreenShare();
    }
  };

  const handleSaveCallSummary = async () => {
    if (turns.length === 0 || savingSummary) return;
    setSavingSummary(true);
    try {
      let summaryPayload: { title: string; summary: string; actionItems: string[] };
      if (lockInDevice) {
        summaryPayload = {
          title: `Local Voice Recap (${turns.length} turns)`,
          summary: turns
            .slice(-6)
            .map((t) => `${t.role === 'user' ? 'You' : 'INDIA'}: ${t.text}`)
            .join('\n'),
          actionItems: [],
        };
      } else {
        summaryPayload = await resilientJsonFetch<{
          title: string;
          summary: string;
          actionItems: string[];
        }>('/api/voice/summarize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            turns: turns.map((t) => ({ role: t.role, text: t.text })),
            language: languageRef.current,
          }),
        });
      }

      const saved = await addCallSummary(
        {
          title: summaryPayload.title,
          summary: summaryPayload.summary,
          actionItems: summaryPayload.actionItems,
          turnCount: turns.length,
        },
        { lockInDevice, saveToKeepNotes: true }
      );
      onCallSummarySaved?.(saved);
      setSummarySavedToast('Summary saved to Keep Notes & Vault!');
      window.setTimeout(() => setSummarySavedToast(null), 2600);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Failed to save call summary.');
    } finally {
      setSavingSummary(false);
    }
  };

  const handlePrimaryMicPress = () => {
    ensureOutputAudioCtx();
    if (phase === 'speaking') {
      stopPlayback();
      if (engineRef.current === 'adaptive') {
        void startAdaptiveListenTurn();
      } else {
        setPhase(isMuted ? 'muted' : 'listening');
        setStatusNote(isMuted ? 'Muted' : 'Listening...');
      }
      return;
    }

    if (isMuted) {
      handleToggleMute();
      return;
    }

    if (engineRef.current === 'adaptive' && phase === 'listening') {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
      return;
    }

    if (phase === 'error') {
      void startLiveSession();
    }
  };

  const handlePlayTurnAudio = async (turn: VoiceTurn) => {
    ensureOutputAudioCtx();
    if (playingTurnId === turn.id) {
      stopPlayback();
      setPhase(isMutedRef.current ? 'muted' : 'listening');
      setStatusNote(isMutedRef.current ? 'Muted' : 'Listening...');
      return;
    }
    stopPlayback();
    await speakAdaptiveReply(
      turn.text,
      () => {
        if (isMountedRef.current) {
          setPhase(isMutedRef.current ? 'muted' : 'listening');
          setStatusNote(isMutedRef.current ? 'Muted' : 'Listening...');
        }
      },
      turn.id
    );
  };

  const handleCopyTurn = async (turn: VoiceTurn) => {
    try {
      await navigator.clipboard.writeText(turn.text);
      setCopiedTurnId(turn.id);
      window.setTimeout(() => setCopiedTurnId(null), 1600);
    } catch {
      // ignore
    }
  };

  const handleShareTurn = async (turn: VoiceTurn) => {
    try {
      if (navigator.share) {
        await navigator.share({ title: 'INDIA AI Voice Reply', text: turn.text });
      } else {
        await navigator.clipboard.writeText(turn.text);
        setCopiedTurnId(turn.id);
        window.setTimeout(() => setCopiedTurnId(null), 1600);
      }
    } catch {
      // ignore
    }
  };

  const handleImagePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAttachmentBusy('image');
    try {
      const compressed = await compressPickedImageFile(file);
      const base64 = compressed.data;
      if (engineRef.current === 'live' && wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            video: base64,
            text: `Look at this uploaded photo (${file.name}) and explain what you see in clear natural language.`,
          })
        );
        setTurns((prev) => [
          ...prev,
          { id: `img-${Date.now()}`, role: 'user', text: `Photo shared: ${file.name}`, timestamp: Date.now() },
        ]);
        setPhase('thinking');
        setStatusNote('Analyzing photo...');
      } else {
        await runAdaptiveTextOrAudioTurn({
          explicitPrompt: `Iss photo (${file.name}) me kya dikh raha hai? Detail me batayein.`,
          explicitAttachments: [{ mimeType: compressed.mimeType || 'image/jpeg', data: base64, name: file.name }],
        });
      }
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Photo process nahi ho paya.');
    } finally {
      setAttachmentBusy(null);
    }
  };

  const handlePdfPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAttachmentBusy('pdf');
    try {
      const base64 = await fileToBase64(file);
      const res = await resilientJsonFetch<{ summary?: string; answer?: string }>(
        '/api/features/analyze-doc',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: file.name,
            mimeType: file.type || 'application/pdf',
            base64Data: base64,
            question: 'Summarize the key points clearly for voice reading.',
            language: languageRef.current,
          }),
        },
        0,
        30000
      );
      const reply = (res?.answer || res?.summary || 'Document analyzed successfully.').trim();
      const now = Date.now();
      const aId = `pdf-${now}-a`;
      setTurns((prev) => [
        ...prev,
        { id: `pdf-${now}-u`, role: 'user', text: `PDF attached: ${file.name}`, timestamp: now },
        {
          id: aId,
          role: 'assistant',
          text: reply,
          timestamp: now + 1,
          durationSec: estimateSpeechDuration(reply),
        },
      ]);
      onSaveTurnRef.current(`PDF attached: ${file.name}`, reply);
      await speakAdaptiveReply(
        reply,
        () => {
          if (isMountedRef.current) {
            setPhase(isMutedRef.current ? 'muted' : 'listening');
            setStatusNote(isMutedRef.current ? 'Muted' : 'Listening...');
          }
        },
        aId
      );
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'PDF analyze karne me dikkat aayi.');
    } finally {
      setAttachmentBusy(null);
    }
  };

  const handleNewVoiceChat = () => {
    stopPlayback();
    setTurns([]);
    turnsHistoryRef.current = [];
    setLiveUserDraft('');
    setLiveAssistantDraft('');
    liveUserAccRef.current = '';
    liveAssistantAccRef.current = '';
    setExpandedActionTurnId(null);
    setSummarySavedToast('Naya Voice Conversation shuru!');
    window.setTimeout(() => setSummarySavedToast(null), 1800);
  };

  const handleReconnectVoice = () => {
    cleanupAll();
    window.setTimeout(() => {
      if (isMountedRef.current) void startLiveSession();
    }, 150);
  };

  const waveBoost = phase === 'speaking' ? 0.8 : phase === 'listening' ? Math.max(0.25, audioLevel) : 0.14;
  const lastAssistantIdx = (() => {
    for (let i = turns.length - 1; i >= 0; i--) {
      if (turns[i].role === 'assistant') return i;
    }
    return -1;
  })();

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#020817] text-white overflow-hidden">
      {/* Starry Cosmic Backdrop + Glowing Blue Earth Horizon */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 18%, rgba(29, 78, 216, 0.24) 0%, rgba(2, 8, 23, 0.96) 62%), radial-gradient(1px 1px at 14% 22%, rgba(255,255,255,0.65) 0, transparent 100%), radial-gradient(1px 1px at 84% 16%, rgba(186,230,253,0.7) 0, transparent 100%), radial-gradient(1px 1px at 26% 58%, rgba(255,255,255,0.5) 0, transparent 100%), radial-gradient(1px 1px at 78% 48%, rgba(125,211,252,0.6) 0, transparent 100%), radial-gradient(1.5px 1.5px at 50% 10%, rgba(125,211,252,0.55) 0, transparent 100%)',
        }}
      />
      {/* Curved Glowing Blue Earth Horizon Behind Bottom Mic Orb */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-[-18%] bottom-[-210px] sm:bottom-[-240px] h-[420px] rounded-[100%] border-t-2 border-cyan-300/75 bg-[radial-gradient(ellipse_at_50%_0%,rgba(56,189,248,0.45)_0%,rgba(29,78,216,0.28)_34%,rgba(2,8,23,0.96)_76%)] shadow-[0_-18px_70px_rgba(34,211,238,0.45)]"
      />

      {/* Hidden Pickers */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void handleImagePicked(e)}
      />
      <input
        ref={pdfInputRef}
        type="file"
        accept=".pdf,.txt,.csv,.md,application/pdf"
        className="hidden"
        onChange={(e) => void handlePdfPicked(e)}
      />

      {/* 1. Top Header Bar Matching Reference Image */}
      <header className="relative z-20 shrink-0 h-14 px-3.5 sm:px-6 flex items-center justify-between gap-2 max-w-4xl w-full mx-auto">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Voice Settings & Controls"
            className="w-9 h-9 rounded-xl text-white/90 hover:bg-white/10 flex items-center justify-center transition-colors shrink-0"
          >
            {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={() => {
              cleanupAll();
              onClose();
            }}
            className="flex items-center gap-2 min-w-0"
            title="Back to Home"
          >
            <span className="w-9 h-9 rounded-full overflow-hidden ring-2 ring-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.65)] bg-[#030B22] shrink-0">
              <img
                src={indiaLogo}
                alt="INDIA"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover scale-[1.24]"
              />
            </span>
            <span className="font-display font-bold text-base sm:text-lg tracking-wide text-white truncate">
              INDIA
            </span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (onOpenReminders) {
                cleanupAll();
                onClose();
                onOpenReminders();
              } else {
                setMenuOpen((v) => !v);
              }
            }}
            aria-label="Reminders & Alerts"
            className="relative w-9 h-9 rounded-xl text-white/85 hover:bg-white/10 flex items-center justify-center transition-colors"
          >
            <Bell className="w-4.5 h-4.5" />
            {pendingReminderCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-cyan-400" />
            )}
          </button>

          <button
            type="button"
            onClick={handleToggleCamera}
            aria-label={cameraActive ? 'Turn Off Live Vision' : 'Turn On Live Vision Camera'}
            title={cameraActive ? 'Live Camera OFF' : 'Live Camera ON'}
            className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
              cameraActive ? 'bg-cyan-500/25 text-cyan-300 ring-1 ring-cyan-400/60' : 'text-white/85 hover:bg-white/10'
            }`}
          >
            {cameraLoading ? <Loader2 className="w-4.5 h-4.5 animate-spin" /> : <Sun className="w-4.5 h-4.5" />}
          </button>

          <button
            type="button"
            onClick={handleNewVoiceChat}
            className="h-9 px-3.5 rounded-full bg-gradient-to-r from-[#2563EB] to-[#0EA5E9] hover:brightness-110 text-white text-xs font-bold inline-flex items-center gap-1 shadow-[0_0_18px_rgba(37,99,235,0.55)] transition-all whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New</span>
          </button>
        </div>
      </header>

      {/* Collapsible Quick Settings Sheet (Language, Voice, Screen Share, Mute, Save Summary) */}
      {menuOpen && (
        <div className="relative z-30 max-w-4xl w-full mx-auto px-3.5 sm:px-6 pb-2">
          <div className="rounded-2xl border border-cyan-400/35 bg-[#061435]/95 backdrop-blur-xl p-3 flex flex-wrap items-center gap-2 shadow-xl">
            {onChangeLanguage && (
              <select
                value={language}
                onChange={(e) => onChangeLanguage(e.target.value as LanguagePreference)}
                aria-label="Language"
                className="h-9 rounded-xl border border-cyan-400/30 bg-[#0A1C47] px-2.5 text-xs text-white"
              >
                <option value="mirror">Auto-Mirror</option>
                <option value="hinglish">Hinglish</option>
                <option value="hi">Hindi</option>
                <option value="bhojpuri">Bhojpuri</option>
                <option value="marathi">Marathi</option>
                <option value="tamil">Tamil</option>
                <option value="punjabi">Punjabi</option>
                <option value="en">English</option>
              </select>
            )}
            <select
              value={voice}
              onChange={(e) => {
                onChangeVoice(e.target.value as VoicePreset);
                window.setTimeout(handleReconnectVoice, 50);
              }}
              aria-label="Voice"
              className="h-9 rounded-xl border border-cyan-400/30 bg-[#0A1C47] px-2.5 text-xs text-white"
            >
              <option value="Kore">Kore</option>
              <option value="Puck">Puck</option>
              <option value="Charon">Charon</option>
              <option value="Fenrir">Fenrir</option>
              <option value="Zephyr">Zephyr</option>
            </select>
            {onChangeDialectTone && (
              <button
                type="button"
                onClick={() => onChangeDialectTone(dialectTone === 'dost' ? 'formal' : 'dost')}
                className="h-9 px-3 rounded-xl border border-cyan-400/30 bg-[#0A1C47] text-xs font-medium text-cyan-200"
              >
                {dialectTone === 'dost' ? 'Dost Tone' : 'Formal'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setWakeWordOnly((v) => !v);
                window.setTimeout(handleReconnectVoice, 50);
              }}
              aria-pressed={wakeWordOnly}
              className={`h-9 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 ${
                wakeWordOnly
                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                  : 'border-cyan-400/30 bg-[#0A1C47] text-sky-100'
              }`}
              title='When ON, responds only when addressed with "Hey India" or immediate follow-up'
            >
              <span>{wakeWordOnly ? 'Hey India Wake: ON' : 'Hey India Wake: OFF'}</span>
            </button>
            <button
              type="button"
              onClick={handleToggleMute}
              className={`h-9 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 ${
                isMuted
                  ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                  : 'border-cyan-400/30 bg-[#0A1C47] text-white'
              }`}
            >
              {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              <span>{isMuted ? 'Unmute' : 'Mute'}</span>
            </button>
            <button
              type="button"
              onClick={handleToggleScreenShare}
              className="h-9 px-3 rounded-xl border border-cyan-400/30 bg-[#0A1C47] text-xs font-medium text-sky-100 inline-flex items-center gap-1.5"
            >
              {cameraActive && visionSource === 'screen' ? <Monitor className="w-3.5 h-3.5" /> : <MonitorOff className="w-3.5 h-3.5" />}
              <span>Screen</span>
            </button>
            {turns.length > 0 && (
              <button
                type="button"
                onClick={() => void handleSaveCallSummary()}
                disabled={savingSummary}
                className="h-9 px-3 rounded-xl border border-emerald-400/40 bg-emerald-500/20 text-xs font-semibold text-emerald-200 inline-flex items-center gap-1.5"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>{savingSummary ? 'Saving...' : 'Save Summary'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleReconnectVoice}
              className="h-9 px-2.5 rounded-xl border border-cyan-400/30 bg-[#0A1C47] text-sky-200 inline-flex items-center"
              title="Reconnect Voice"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col max-w-2xl w-full mx-auto px-3.5 sm:px-5 pt-1 pb-2 gap-3">
        {/* 2. Voice Conversation Banner Card */}
        <div className="shrink-0 rounded-2xl border border-cyan-400/35 bg-[#061433]/80 backdrop-blur-md px-4 py-3 flex items-center justify-center gap-3.5 shadow-[0_0_24px_rgba(34,211,238,0.14)]">
          <div className="w-9 h-9 rounded-xl bg-cyan-400/12 border border-cyan-400/35 flex items-center justify-center text-cyan-300 shrink-0">
            <AudioLines className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold text-white leading-tight">
              Voice Conversation
            </h2>
            <p className="text-xs text-sky-200/80 flex items-center gap-1.5 mt-0.5">
              <span>Talk with INDIA AI · Natural &amp; Fast</span>
              {phase !== 'error' && phase !== 'connecting' && (
                <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block shrink-0" />
              )}
            </p>
          </div>
        </div>

        {/* 3. Centered Listening / Phase Pill */}
        <div className="shrink-0 flex justify-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/65 bg-[#081C47]/85 px-5 py-1.5 shadow-[0_0_24px_rgba(34,211,238,0.28)]">
            {phase === 'thinking' || phase === 'connecting' ? (
              <Loader2 className="w-4 h-4 text-cyan-300 animate-spin" />
            ) : phase === 'muted' ? (
              <MicOff className="w-4 h-4 text-amber-300" />
            ) : (
              <AudioLines className="w-4 h-4 text-cyan-300" />
            )}
            <span className="text-sm font-semibold text-cyan-200">{statusNote}</span>
          </div>
        </div>

        {/* Optional Live Camera / Screen Share Feed */}
        {cameraActive && (
          <div className="shrink-0 relative w-full aspect-video max-h-48 rounded-2xl overflow-hidden border border-cyan-400/50 bg-black shadow-2xl">
            <video
              ref={cameraVideoRef}
              playsInline
              muted
              autoPlay
              className={`w-full h-full ${visionSource === 'screen' ? 'object-contain' : 'object-cover'} ${
                visionSource === 'camera' && cameraFacing === 'user' ? 'scale-x-[-1]' : ''
              }`}
            />
            <div className="absolute top-2 right-2 flex items-center gap-1.5">
              {visionSource === 'camera' && (
                <button
                  type="button"
                  onClick={() => void startLiveCamera(cameraFacing === 'environment' ? 'user' : 'environment')}
                  className="h-8 px-2.5 rounded-lg bg-black/70 border border-slate-700 text-xs text-white inline-flex items-center gap-1"
                >
                  <SwitchCamera className="w-3.5 h-3.5" />
                  <span>Flip</span>
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  void runAdaptiveTextOrAudioTurn({
                    explicitPrompt: 'Mere live camera me abhi kya dikh raha hai? Batayein.',
                  })
                }
                className="h-8 px-2.5 rounded-lg bg-blue-600 text-xs font-semibold text-white inline-flex items-center gap-1"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Look</span>
              </button>
              <button
                type="button"
                onClick={stopLiveCamera}
                className="h-8 px-2 rounded-lg bg-red-600/90 text-xs text-white"
                aria-label="Close Camera"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* 4. Scrollable Voice Chat Turns */}
        <div className="flex-1 min-h-0 overflow-y-auto smooth-scroll space-y-3.5 pr-1">
          {summarySavedToast && (
            <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-center text-xs font-semibold text-emerald-200">
              {summarySavedToast}
            </div>
          )}
          {errorText && (
            <div className="rounded-xl border border-red-400/40 bg-red-500/15 px-3 py-2 text-center text-xs text-red-200">
              {errorText}
            </div>
          )}
          {cameraError && (
            <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-center text-xs text-amber-200">
              {cameraError}
            </div>
          )}

          {turns.length === 0 && !liveUserDraft && !liveAssistantDraft && (
            <div className="py-4 text-center space-y-1">
              <p className="text-xs sm:text-sm text-sky-100/75">
                Hindi, Hinglish ya English me seedha bolein — INDIA sun raha hai.
              </p>
              <p className="text-[11px] text-sky-300/60">
                Aap neeche Image, PDF ya Live Web bhi jod sakte hain.
              </p>
            </div>
          )}

          {turns.map((turn, idx) => {
            const isUser = turn.role === 'user';
            const isLatestAssistant = !isUser && idx === lastAssistantIdx;
            const isPlayingThis = playingTurnId === turn.id;
            const feedback = turnFeedback[turn.id];
            const isCopied = copiedTurnId === turn.id;
            const isMoreOpen = expandedActionTurnId === turn.id;

            if (isUser) {
              return (
                <div key={turn.id} className="flex items-start justify-end gap-2.5">
                  <div className="max-w-[78%] rounded-2xl border border-cyan-400/45 bg-[#091E4B]/82 backdrop-blur-md px-3.5 py-2.5 shadow-[0_6px_24px_rgba(14,165,233,0.16)]">
                    <p className="text-sm text-white leading-relaxed">{turn.text}</p>
                    <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-sky-200/70">
                      <span>{formatTimeShort(turn.timestamp)}</span>
                      <CheckCheck className="w-3 h-3 text-cyan-300" />
                    </div>
                  </div>
                  <div className="flex flex-col items-center gap-1 shrink-0 pt-0.5">
                    <div className="w-9 h-9 rounded-full bg-gradient-to-br from-sky-300 to-blue-600 ring-2 ring-cyan-300/60 flex items-center justify-center text-white">
                      <User className="w-4.5 h-4.5" />
                    </div>
                    <Mic className="w-3.5 h-3.5 text-cyan-300" />
                  </div>
                </div>
              );
            }

            return (
              <div key={turn.id} className="space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <div className="w-9 h-9 rounded-full overflow-hidden ring-2 ring-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.6)] bg-[#030B22] shrink-0 mt-1">
                    <img
                      src={indiaLogo}
                      alt="INDIA"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover scale-[1.24]"
                    />
                  </div>

                  <div className="max-w-[84%] rounded-2xl border border-sky-400/30 bg-[#081739]/88 backdrop-blur-md p-3.5 space-y-3 shadow-[0_8px_28px_rgba(2,6,23,0.55)]">
                    <p className="text-sm text-slate-100 leading-relaxed whitespace-pre-wrap">
                      {turn.text}
                    </p>

                    {/* Built-in Audio Playback Card inside Assistant Bubble */}
                    <div className="rounded-xl border border-cyan-400/28 bg-[#06122E]/90 px-2.5 py-2 flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => void handlePlayTurnAudio(turn)}
                        aria-label={isPlayingThis ? 'Pause answer audio' : 'Play answer audio'}
                        className="w-8 h-8 rounded-full bg-gradient-to-r from-[#2563EB] to-[#0EA5E9] text-white flex items-center justify-center shrink-0 shadow-[0_0_12px_rgba(14,165,233,0.55)]"
                      >
                        {isPlayingThis ? (
                          <Pause className="w-3.5 h-3.5" />
                        ) : (
                          <Play className="w-3.5 h-3.5 ml-0.5 fill-current" />
                        )}
                      </button>

                      <div className="flex-1 flex items-center justify-center gap-[3px] h-6 overflow-hidden">
                        {MINI_PLAYER_BARS.map((pct, barIdx) => (
                          <span
                            key={barIdx}
                            style={{
                              height: `${isPlayingThis ? Math.max(22, (pct + (barIdx % 3) * 14) % 100) : pct}%`,
                            }}
                            className={`w-[2.5px] rounded-full transition-all duration-150 ${
                              isPlayingThis ? 'bg-cyan-300 animate-pulse' : 'bg-cyan-400/80'
                            }`}
                          />
                        ))}
                      </div>

                      <span className="text-[11px] font-mono text-sky-100/85 tabular-nums shrink-0">
                        {formatDuration(turn.durationSec || estimateSpeechDuration(turn.text))}
                      </span>

                      <button
                        type="button"
                        onClick={() => void handlePlayTurnAudio(turn)}
                        aria-label="Replay voice"
                        className="text-sky-200 hover:text-cyan-300 transition-colors shrink-0"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* 5 Circular Action Buttons Row matching Photo */}
                {isLatestAssistant && (
                  <div className="pl-11 space-y-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setTurnFeedback((prev) => ({
                            ...prev,
                            [turn.id]: prev[turn.id] === 'up' ? 'down' : 'up',
                          }))
                        }
                        aria-label="Thumbs Up"
                        className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors ${
                          feedback === 'up'
                            ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                            : 'border-sky-400/25 bg-[#09183B]/80 text-amber-300 hover:border-cyan-400/60'
                        }`}
                      >
                        <ThumbsUp className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setTurnFeedback((prev) => ({
                            ...prev,
                            [turn.id]: 'down',
                          }))
                        }
                        aria-label="Thumbs Down"
                        className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors ${
                          feedback === 'down'
                            ? 'border-rose-400 bg-rose-500/20 text-rose-300'
                            : 'border-sky-400/25 bg-[#09183B]/80 text-amber-300/90 hover:border-cyan-400/60'
                        }`}
                      >
                        <ThumbsDown className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleCopyTurn(turn)}
                        aria-label="Copy Answer"
                        className="w-9 h-9 rounded-full border border-sky-400/25 bg-[#09183B]/80 text-sky-100 hover:border-cyan-400/60 flex items-center justify-center transition-colors"
                      >
                        {isCopied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleShareTurn(turn)}
                        aria-label="Share Answer"
                        className="w-9 h-9 rounded-full border border-sky-400/25 bg-[#09183B]/80 text-sky-100 hover:border-cyan-400/60 flex items-center justify-center transition-colors"
                      >
                        <Share2 className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setExpandedActionTurnId(isMoreOpen ? null : turn.id)}
                        aria-label="More Options"
                        className="w-9 h-9 rounded-full border border-sky-400/25 bg-[#09183B]/80 text-sky-100 hover:border-cyan-400/60 flex items-center justify-center transition-colors"
                      >
                        <ChevronDown className={`w-4 h-4 transition-transform ${isMoreOpen ? 'rotate-180' : ''}`} />
                      </button>
                    </div>

                    {isMoreOpen && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleSaveCallSummary()}
                          className="rounded-xl border border-indigo-400/40 bg-indigo-500/20 px-3 py-1.5 text-xs font-medium text-indigo-200"
                        >
                          {savingSummary ? 'Saving...' : 'Save Call Summary'}
                        </button>
                        <button
                          type="button"
                          onClick={handleToggleCamera}
                          className="rounded-xl border border-cyan-400/35 bg-[#09183B] px-3 py-1.5 text-xs font-medium text-cyan-200"
                        >
                          {cameraActive ? 'Close Camera' : 'Open Live Camera'}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {liveUserDraft && (
            <div className="flex items-start justify-end gap-2.5">
              <div className="max-w-[78%] rounded-2xl border border-cyan-400/40 bg-[#091E4B]/70 px-3.5 py-2.5 text-sm text-white/95">
                {liveUserDraft}
              </div>
            </div>
          )}

          {liveAssistantDraft && (
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-full overflow-hidden ring-2 ring-cyan-400 bg-[#030B22] shrink-0">
                <img src={indiaLogo} alt="INDIA" referrerPolicy="no-referrer" className="w-full h-full object-cover scale-[1.24]" />
              </div>
              <div className="max-w-[84%] rounded-2xl border border-sky-400/30 bg-[#081739]/80 px-3.5 py-2.5 text-sm text-slate-200">
                {liveAssistantDraft}
              </div>
            </div>
          )}

          <div ref={transcriptEndRef} />
        </div>

        {/* 5. Bottom Glowing Mic Orb + Symmetrical Reactive Cyan Waveform */}
        <div className="shrink-0 pt-1 pb-1 flex flex-col items-center gap-2">
          <div className="flex items-center justify-center gap-2.5 sm:gap-4">
            {/* Left Waveform Bars */}
            <div className="flex items-center gap-1 h-16">
              {WAVE_HEIGHTS_LEFT.map((baseH, idx) => (
                <span
                  key={`wl-${idx}`}
                  style={{
                    height: `${Math.max(8, Math.round(baseH * (0.45 + waveBoost * 0.75)))}px`,
                  }}
                  className={`w-[3px] sm:w-[3.5px] rounded-full transition-all duration-100 ${
                    isMuted
                      ? 'bg-slate-600'
                      : 'bg-gradient-to-t from-blue-500 via-cyan-300 to-sky-200 shadow-[0_0_10px_rgba(34,211,238,0.65)]'
                  }`}
                />
              ))}
            </div>

            {/* Central Glowing Circular Mic Orb */}
            <button
              type="button"
              onClick={handlePrimaryMicPress}
              aria-label={
                phase === 'speaking'
                  ? 'Interrupt speaking'
                  : isMuted
                  ? 'Unmute microphone'
                  : 'Tap to Speak or Send'
              }
              className={`relative w-20 h-20 rounded-full flex items-center justify-center transition-all duration-150 shrink-0 ${
                phase === 'speaking'
                  ? 'bg-gradient-to-b from-emerald-400 to-teal-600 ring-4 ring-emerald-300/50 shadow-[0_0_38px_rgba(16,185,129,0.75)]'
                  : isMuted
                  ? 'bg-gradient-to-b from-slate-700 to-slate-900 ring-4 ring-slate-500/40'
                  : 'bg-gradient-to-b from-[#38BDF8] via-[#2563EB] to-[#1D4ED8] ring-4 ring-cyan-300/65 shadow-[0_0_42px_rgba(34,211,238,0.85)] hover:scale-105'
              }`}
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -inset-2 rounded-full border border-cyan-300/45"
              />
              {phase === 'speaking' ? (
                <VolumeX className="w-8 h-8 text-white" />
              ) : isMuted ? (
                <MicOff className="w-8 h-8 text-amber-200" />
              ) : (
                <Mic className="w-8 h-8 text-white drop-shadow-[0_0_10px_rgba(255,255,255,0.65)]" />
              )}
            </button>

            {/* Right Waveform Bars */}
            <div className="flex items-center gap-1 h-16">
              {WAVE_HEIGHTS_RIGHT.map((baseH, idx) => (
                <span
                  key={`wr-${idx}`}
                  style={{
                    height: `${Math.max(8, Math.round(baseH * (0.45 + waveBoost * 0.75)))}px`,
                  }}
                  className={`w-[3px] sm:w-[3.5px] rounded-full transition-all duration-100 ${
                    isMuted
                      ? 'bg-slate-600'
                      : 'bg-gradient-to-t from-blue-500 via-cyan-300 to-sky-200 shadow-[0_0_10px_rgba(34,211,238,0.65)]'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="text-center leading-tight">
            <div className="text-sm font-bold text-white">
              {phase === 'speaking'
                ? 'Tap to Interrupt'
                : isMuted
                ? 'Tap Mic to Unmute'
                : 'Tap to Speak'}
            </div>
            <div className="text-[11px] text-sky-200/75">
              {engine === 'adaptive' && phase === 'listening'
                ? 'Speak now or tap mic to send...'
                : 'or Speak Now...'}
            </div>
          </div>
        </div>

        {/* 6. Bottom Dock: Image | PDF | Web + Red End Button */}
        <div className="shrink-0 pb-[calc(0.4rem+env(safe-area-inset-bottom,0px))] flex items-center justify-between gap-3">
          <div className="flex-1 rounded-full border border-cyan-400/35 bg-[#061538]/90 backdrop-blur-xl px-2 py-1.5 flex items-center justify-around gap-1.5 shadow-[0_6px_26px_rgba(2,6,23,0.65)]">
            <button
              type="button"
              disabled={attachmentBusy === 'image'}
              onClick={() => imageInputRef.current?.click()}
              className="flex-1 h-10 rounded-full border border-sky-400/20 bg-[#0A1D47]/80 hover:border-cyan-400/60 px-2.5 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap"
            >
              {attachmentBusy === 'image' ? (
                <Loader2 className="w-4 h-4 animate-spin text-cyan-300" />
              ) : (
                <ImageIcon className="w-4 h-4 text-sky-300 shrink-0" />
              )}
              <span>Image</span>
            </button>

            <button
              type="button"
              disabled={attachmentBusy === 'pdf'}
              onClick={() => pdfInputRef.current?.click()}
              className="flex-1 h-10 rounded-full border border-sky-400/20 bg-[#0A1D47]/80 hover:border-cyan-400/60 px-2.5 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap"
            >
              {attachmentBusy === 'pdf' ? (
                <Loader2 className="w-4 h-4 animate-spin text-rose-300" />
              ) : (
                <span className="px-1 py-0.5 rounded bg-red-600 text-[9px] font-extrabold text-white leading-none shrink-0">
                  PDF
                </span>
              )}
              <span>PDF</span>
            </button>

            <button
              type="button"
              onClick={() => setVoiceWebSearch((v) => !v)}
              className={`flex-1 h-10 rounded-full border px-2.5 inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                voiceWebSearch
                  ? 'border-cyan-400/75 bg-cyan-500/20 text-cyan-200 shadow-[0_0_14px_rgba(34,211,238,0.25)]'
                  : 'border-sky-400/20 bg-[#0A1D47]/80 text-slate-300'
              }`}
            >
              <Globe className="w-4 h-4 shrink-0" />
              <span>Web</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              cleanupAll();
              onClose();
            }}
            aria-label="End Voice Conversation"
            className="flex flex-col items-center gap-0.5 shrink-0 group"
          >
            <span className="w-13 h-13 rounded-full bg-red-600 group-hover:bg-red-500 text-white flex items-center justify-center shadow-[0_0_24px_rgba(220,38,38,0.65)] transition-all">
              <PhoneOff className="w-5.5 h-5.5" />
            </span>
            <span className="text-[11px] font-semibold text-white/90">End</span>
          </button>
        </div>
      </div>
    </div>
  );
};
