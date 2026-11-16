import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import indiaLogo from '../assets/images/india_app_logo_1794727269228.jpg';
import { LanguagePreference, VoicePreset } from '../types/aether';
import { resilientJsonFetch, streamSSE } from '../utils/resilientFetch';

type ConversationPhase = 'connecting' | 'listening' | 'thinking' | 'speaking' | 'muted' | 'error';
type EngineMode = 'live' | 'adaptive';

interface VoiceTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface VoiceConversationModalProps {
  open: boolean;
  onClose: () => void;
  language: LanguagePreference;
  voice: VoicePreset;
  onChangeVoice: (voice: VoicePreset) => void;
  historySeed: { role: 'user' | 'assistant'; content: string }[];
  onSaveTurn: (userText: string, assistantText: string) => void;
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

export const VoiceConversationModal: React.FC<VoiceConversationModalProps> = ({
  open,
  onClose,
  language,
  voice,
  onChangeVoice,
  historySeed,
  onSaveTurn,
}) => {
  const [phase, setPhase] = useState<ConversationPhase>('connecting');
  const [engine, setEngine] = useState<EngineMode>('live');
  const [isMuted, setIsMuted] = useState(false);
  const [turns, setTurns] = useState<VoiceTurn[]>([]);
  const [liveUserDraft, setLiveUserDraft] = useState('');
  const [liveAssistantDraft, setLiveAssistantDraft] = useState('');
  const [statusNote, setStatusNote] = useState('Connecting to INDIA Voice...');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);

  const isMountedRef = useRef(false);
  const isMutedRef = useRef(false);
  const engineRef = useRef<EngineMode>('live');
  const phaseRef = useRef<ConversationPhase>('connecting');

  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const adaptiveChunksRef = useRef<Blob[]>([]);
  const vadIntervalRef = useRef<number | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const chatAbortRef = useRef<AbortController | null>(null);
  const turnsHistoryRef = useRef<{ role: 'user' | 'assistant'; content: string }[]>([]);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  const liveUserAccRef = useRef('');
  const liveAssistantAccRef = useRef('');

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns.length, liveUserDraft, liveAssistantDraft]);

  const stopPlayback = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // ignore
      }
    }
    activeSourcesRef.current = [];
    if (outputCtxRef.current) {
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
  }, []);

  const cleanupAll = useCallback(() => {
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

    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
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
  }, [stopPlayback]);

  const play24kPCMChunk = useCallback((base64Data: string) => {
    try {
      if (!outputCtxRef.current || outputCtxRef.current.state === 'closed') {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        outputCtxRef.current = new AudioCtx({ sampleRate: 24000 });
        nextStartTimeRef.current = outputCtxRef.current.currentTime;
      }
      const ctx = outputCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }

      const floatData = base64PCMToFloat32(base64Data);
      const buffer = ctx.createBuffer(1, floatData.length, 24000);
      buffer.getChannelData(0).set(floatData);

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);

      const now = ctx.currentTime;
      if (nextStartTimeRef.current < now) {
        nextStartTimeRef.current = now + 0.02;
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
          setStatusNote(isMutedRef.current ? 'Microphone muted' : 'Listening — speak naturally');
        }
      };
    } catch {
      // ignore malformed audio chunk
    }
  }, []);

  const speakAdaptiveReply = useCallback(
    async (replyText: string, onDone: () => void) => {
      if (!isMountedRef.current) return;
      setPhase('speaking');
      setStatusNote('INDIA is speaking... (tap interrupt anytime)');

      try {
        const ttsData = await resilientJsonFetch<{ audioBase64: string; mimeType: string }>(
          '/api/tts',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: replyText, voiceName: voice }),
          },
          1,
          30000
        );
        if (!isMountedRef.current) return;
        const audio = new Audio(`data:${ttsData.mimeType || 'audio/wav'};base64,${ttsData.audioBase64}`);
        audioPlayerRef.current = audio;
        audio.onended = () => {
          audioPlayerRef.current = null;
          onDone();
        };
        audio.onerror = () => {
          audioPlayerRef.current = null;
          onDone();
        };
        await audio.play();
      } catch {
        if (!isMountedRef.current) return;
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          try {
            window.speechSynthesis.cancel();
            const utter = new SpeechSynthesisUtterance(
              replyText.replace(/```[\s\S]*?```/g, ' ').replace(/[#*_`>|]/g, '').slice(0, 1200)
            );
            utter.onend = onDone;
            utter.onerror = onDone;
            window.speechSynthesis.speak(utter);
            return;
          } catch {
            // ignore
          }
        }
        onDone();
      }
    },
    [voice]
  );

  const startAdaptiveListenTurn = useCallback(async () => {
    if (!isMountedRef.current || !open) return;
    if (isMutedRef.current) {
      setPhase('muted');
      setStatusNote('Microphone muted');
      return;
    }

    try {
      let stream = streamRef.current;
      if (!stream || stream.getAudioTracks().every((t) => t.readyState !== 'live')) {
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
        if (!isMountedRef.current || isMutedRef.current) return;

        const rawMime = recorder.mimeType || mimeType || 'audio/webm';
        const cleanMime = rawMime.split(';')[0].trim() || 'audio/webm';
        const blob = new Blob(adaptiveChunksRef.current, { type: cleanMime });

        if (blob.size < 180) {
          if (isMountedRef.current && !isMutedRef.current) {
            void startAdaptiveListenTurn();
          }
          return;
        }

        setPhase('thinking');
        setStatusNote('Listening complete — thinking...');

        try {
          const audioBase64 = await blobToBase64(blob);
          const tr = await resilientJsonFetch<{ text: string }>(
            '/api/transcribe',
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ audioBase64, mimeType: cleanMime, language }),
            },
            1,
            25000
          );

          const userText = (tr?.text || '').trim();
          if (!userText) {
            if (isMountedRef.current && !isMutedRef.current) {
              setPhase('listening');
              setStatusNote('Listening — speak clearly in any language');
              void startAdaptiveListenTurn();
            }
            return;
          }

          if (!isMountedRef.current) return;
          setTurns((prev) => [...prev, { id: `vt-${Date.now()}-u`, role: 'user', text: userText }]);
          turnsHistoryRef.current = [...turnsHistoryRef.current, { role: 'user', content: userText }];

          const controller = new AbortController();
          chatAbortRef.current = controller;
          let fullReply = '';
          setLiveAssistantDraft('');

          await streamSSE(
            '/api/chat/stream',
            {
              messages: turnsHistoryRef.current.slice(-12),
              mode: 'chat',
              reasoningDepth: 'instant',
              webSearch: true,
              language,
              spoken: true,
            },
            {
              onChunk: (chunk) => {
                fullReply += chunk;
                if (isMountedRef.current) {
                  setLiveAssistantDraft(fullReply);
                }
              },
              onError: (err) => {
                if (!fullReply) fullReply = err.message;
              },
            },
            controller.signal
          );

          chatAbortRef.current = null;
          if (!isMountedRef.current) return;
          const cleanReply = fullReply.trim() || 'Could you please repeat that?';
          setLiveAssistantDraft('');
          setTurns((prev) => [...prev, { id: `vt-${Date.now()}-a`, role: 'assistant', text: cleanReply }]);
          turnsHistoryRef.current = [...turnsHistoryRef.current, { role: 'assistant', content: cleanReply }];
          onSaveTurn(userText, cleanReply);

          await speakAdaptiveReply(cleanReply, () => {
            if (isMountedRef.current && !isMutedRef.current) {
              void startAdaptiveListenTurn();
            } else if (isMountedRef.current) {
              setPhase('muted');
              setStatusNote('Microphone muted');
            }
          });
        } catch (err) {
          if (!isMountedRef.current) return;
          const msg = err instanceof Error ? err.message : 'Voice turn failed';
          setErrorText(msg);
          setPhase('listening');
          setStatusNote('Tap Send or speak again');
        }
      };

      // Lightweight silence detection (VAD) safely wrapped
      try {
        if (!inputCtxRef.current || inputCtxRef.current.state === 'closed') {
          const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          inputCtxRef.current = new AudioCtx();
        }
        const ctx = inputCtxRef.current;
        if (ctx.state === 'suspended') {
          void ctx.resume();
        }
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        src.connect(analyser);
        const dataArray = new Uint8Array(analyser.fftSize);

        let speechDetected = false;
        let silenceMs = 0;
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
          setAudioLevel(Math.min(1, rms * 5));

          if (rms > 0.025) {
            speechDetected = true;
            silenceMs = 0;
          } else if (speechDetected) {
            silenceMs += 150;
            if (silenceMs >= 950 && Date.now() - startedAt > 900) {
              if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
                mediaRecorderRef.current.stop();
              }
            }
          }
        }, 150);
      } catch {
        // VAD optional — user can still tap Send button manually
      }

      recorder.start(250);
      setPhase('listening');
      setStatusNote('Listening — speak naturally (or tap Send when done)');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Microphone access blocked';
      setErrorText(msg);
      setPhase('error');
      setStatusNote('Microphone permission required');
    }
  }, [language, onSaveTurn, open, speakAdaptiveReply]);

  const switchToAdaptiveEngine = useCallback(() => {
    if (engineRef.current === 'adaptive') return;
    engineRef.current = 'adaptive';
    setEngine('adaptive');
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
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
  }, [startAdaptiveListenTurn]);

  const startLiveSession = useCallback(async () => {
    setErrorText(null);
    setPhase('connecting');
    setStatusNote('Starting INDIA Voice...');
    engineRef.current = 'live';
    setEngine('live');
    turnsHistoryRef.current = [...historySeed];
    setTurns([]);
    setLiveUserDraft('');
    setLiveAssistantDraft('');
    liveUserAccRef.current = '';
    liveAssistantAccRef.current = '';

    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorText('Microphone access is unavailable in this browser view. Open in Chrome or Safari tab.');
      setPhase('error');
      setStatusNote('Microphone unavailable');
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
      if (!isMountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/api/live-voice?voice=${encodeURIComponent(voice)}&language=${encodeURIComponent(language)}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      let liveReady = false;
      const connectTimeout = window.setTimeout(() => {
        if (!liveReady && isMountedRef.current && engineRef.current === 'live') {
          switchToAdaptiveEngine();
        }
      }, 4500);

      ws.onmessage = (event) => {
        if (!isMountedRef.current) return;
        try {
          const msg = JSON.parse(event.data as string) as {
            type?: string;
            data?: string;
            text?: string;
            reason?: string;
          };

          if (msg.type === 'ready') {
            liveReady = true;
            window.clearTimeout(connectTimeout);
            if (engineRef.current !== 'live') return;
            setPhase(isMutedRef.current ? 'muted' : 'listening');
            setStatusNote('Live voice connected — speak in any language');

            try {
              const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
              const inCtx = new AudioCtx({ sampleRate: 16000 });
              inputCtxRef.current = inCtx;
              const src = inCtx.createMediaStreamSource(stream);
              const proc = inCtx.createScriptProcessor(4096, 1, 1);
              processorRef.current = proc;

              proc.onaudioprocess = (e) => {
                if (isMutedRef.current || ws.readyState !== WebSocket.OPEN || engineRef.current !== 'live') return;
                const inputBuf = e.inputBuffer.getChannelData(0);
                let sum = 0;
                for (let i = 0; i < inputBuf.length; i += 8) {
                  sum += inputBuf[i] * inputBuf[i];
                }
                const rms = Math.sqrt(sum / Math.max(1, inputBuf.length / 8));
                setAudioLevel(Math.min(1, rms * 5));

                const base64 = downsampleTo16kPCMBase64(inputBuf, inCtx.sampleRate);
                ws.send(JSON.stringify({ audio: base64 }));
              };

              src.connect(proc);
              proc.connect(inCtx.destination);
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
            setStatusNote('INDIA is speaking...');
            play24kPCMChunk(msg.data);
          } else if (msg.type === 'interrupted') {
            stopPlayback();
            setPhase(isMutedRef.current ? 'muted' : 'listening');
            setStatusNote('Listening...');
          } else if (msg.type === 'turnComplete') {
            const uText = liveUserAccRef.current.trim();
            const aText = liveAssistantAccRef.current.trim();
            if (uText || aText) {
              setTurns((prev) => [
                ...prev,
                ...(uText ? [{ id: `lt-${Date.now()}-u`, role: 'user' as const, text: uText }] : []),
                ...(aText ? [{ id: `lt-${Date.now()}-a`, role: 'assistant' as const, text: aText }] : []),
              ]);
              if (uText && aText) {
                onSaveTurn(uText, aText);
              }
            }
            liveUserAccRef.current = '';
            liveAssistantAccRef.current = '';
            setLiveUserDraft('');
            setLiveAssistantDraft('');
            if (activeSourcesRef.current.length === 0) {
              setPhase(isMutedRef.current ? 'muted' : 'listening');
              setStatusNote(isMutedRef.current ? 'Microphone muted' : 'Listening — speak naturally');
            }
          }
        } catch {
          // ignore
        }
      };

      ws.onerror = () => {
        window.clearTimeout(connectTimeout);
        if (isMountedRef.current && engineRef.current === 'live') {
          switchToAdaptiveEngine();
        }
      };

      ws.onclose = () => {
        window.clearTimeout(connectTimeout);
        if (isMountedRef.current && !liveReady && engineRef.current === 'live') {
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
      setStatusNote('Microphone unavailable');
    }
  }, [historySeed, language, onSaveTurn, play24kPCMChunk, stopPlayback, switchToAdaptiveEngine, voice]);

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
        setStatusNote('Microphone muted');
      } else if (phaseRef.current === 'muted') {
        void startAdaptiveListenTurn();
      }
    } else {
      setPhase(nextMuted ? 'muted' : 'listening');
      setStatusNote(nextMuted ? 'Microphone muted' : 'Listening — speak naturally');
    }
  };

  const handlePrimaryAction = () => {
    if (phase === 'speaking') {
      stopPlayback();
      if (engineRef.current === 'adaptive') {
        void startAdaptiveListenTurn();
      } else {
        setPhase(isMuted ? 'muted' : 'listening');
        setStatusNote(isMuted ? 'Microphone muted' : 'Listening...');
      }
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

  const orbScale = 1 + Math.min(0.22, audioLevel * 0.24);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#0B0F17] text-white">
      {/* Top Bar */}
      <div className="shrink-0 h-14 px-4 sm:px-6 border-b border-slate-800/80 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Radio className="w-4 h-4 text-blue-400 shrink-0" />
          <span className="font-display font-bold text-base tracking-tight truncate">
            INDIA Voice
          </span>
          <span className="text-[11px] text-slate-400 hidden sm:inline">
            {engine === 'live' ? '· Real-Time Duplex' : '· Hands-Free Conversation'}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <select
            value={voice}
            onChange={(e) => onChangeVoice(e.target.value as VoicePreset)}
            aria-label="Voice preset"
            className="h-9 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="Kore">Kore</option>
            <option value="Puck">Puck</option>
            <option value="Charon">Charon</option>
            <option value="Fenrir">Fenrir</option>
            <option value="Zephyr">Zephyr</option>
          </select>
        </div>
      </div>

      {/* Center Animated Voice Orb + Live Transcript */}
      <div className="flex-1 min-h-0 flex flex-col items-center justify-between px-4 py-6 max-w-2xl w-full mx-auto gap-5">
        <div className="flex flex-col items-center gap-4 pt-2 shrink-0">
          <div className="relative flex items-center justify-center w-36 h-36 sm:w-44 sm:h-44">
            <div
              style={{ transform: `scale(${phase === 'listening' ? orbScale : phase === 'speaking' ? 1.12 : 1})` }}
              className={`absolute inset-0 rounded-full transition-transform duration-150 ${
                phase === 'speaking'
                  ? 'bg-emerald-500/20 ring-2 ring-emerald-400/60 animate-pulse'
                  : phase === 'thinking' || phase === 'connecting'
                  ? 'bg-blue-500/20 ring-2 ring-blue-400/60 animate-pulse'
                  : phase === 'listening'
                  ? 'bg-blue-600/25 ring-2 ring-blue-500/70'
                  : 'bg-slate-800/60 ring-1 ring-slate-700'
              }`}
            />
            <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden border-2 border-blue-500/50 bg-[#0B0F17] shadow-2xl">
              <img
                src={indiaLogo}
                alt="INDIA Voice"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover scale-[1.24]"
              />
            </div>
          </div>

          <div className="text-center space-y-1">
            <p className="text-sm sm:text-base font-medium text-slate-100 flex items-center justify-center gap-2">
              {(phase === 'connecting' || phase === 'thinking') && (
                <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
              )}
              {phase === 'speaking' && <Volume2 className="w-4 h-4 text-emerald-400" />}
              <span>{statusNote}</span>
            </p>
            {errorText && (
              <p className="text-xs text-red-400 max-w-md">{errorText}</p>
            )}
          </div>
        </div>

        {/* Live Scrolling Transcript */}
        <div className="w-full flex-1 min-h-0 overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
          {turns.length === 0 && !liveUserDraft && !liveAssistantDraft ? (
            <p className="text-xs sm:text-sm text-slate-400 text-center py-6">
              Speak naturally in Hindi, Hinglish, English, or any language — INDIA will listen, understand, and talk back with you in real time.
            </p>
          ) : (
            <>
              {turns.map((t) => (
                <div
                  key={t.id}
                  className={`flex ${t.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs sm:text-sm leading-relaxed ${
                      t.role === 'user'
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-800 text-slate-100'
                    }`}
                  >
                    {t.text}
                  </div>
                </div>
              ))}
              {liveUserDraft && (
                <div className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl bg-blue-600/70 text-white px-3.5 py-2 text-xs sm:text-sm">
                    {liveUserDraft}
                  </div>
                </div>
              )}
              {liveAssistantDraft && (
                <div className="flex justify-start">
                  <div className="max-w-[85%] rounded-2xl bg-slate-800/80 text-slate-200 px-3.5 py-2 text-xs sm:text-sm">
                    {liveAssistantDraft}
                  </div>
                </div>
              )}
              <div ref={transcriptEndRef} />
            </>
          )}
        </div>
      </div>

      {/* Bottom Controls */}
      <div className="shrink-0 border-t border-slate-800/80 bg-[#0E1420] px-4 py-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
        <div className="max-w-md mx-auto flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={handleToggleMute}
            className={`w-14 h-14 rounded-full flex items-center justify-center transition-colors ${
              isMuted
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50'
                : 'bg-slate-800 text-slate-100 hover:bg-slate-700'
            }`}
            aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
            title={isMuted ? 'Unmute Mic' : 'Mute Mic'}
          >
            {isMuted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
          </button>

          {(phase === 'speaking' || (engine === 'adaptive' && phase === 'listening') || phase === 'error') && (
            <button
              type="button"
              onClick={handlePrimaryAction}
              className="h-14 px-5 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              {phase === 'speaking' ? (
                <>
                  <VolumeX className="w-4 h-4" />
                  <span>Interrupt</span>
                </>
              ) : phase === 'error' ? (
                <span>Retry Mic</span>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>Send Turn</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              cleanupAll();
              onClose();
            }}
            className="w-14 h-14 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center transition-colors"
            aria-label="End voice conversation"
            title="End Voice Call"
          >
            <PhoneOff className="w-6 h-6" />
          </button>
        </div>
      </div>
    </div>
  );
};
