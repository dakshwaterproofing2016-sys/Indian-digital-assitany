import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  AudioLines,
  Check,
  Compass,
  Copy,
  Globe,
  ImagePlus,
  LayoutGrid,
  Loader2,
  MapPin,
  Menu,
  MessageSquare,
  Mic,
  Moon,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Square,
  Sun,
  Trash2,
  User,
  Volume2,
  Wrench,
  X,
} from 'lucide-react';
import {
  AppSettings,
  AppView,
  AttachmentItem,
  CanvasArtifact,
  ChatMessage,
  ChatMode,
  ChatThread,
  DailyFeature,
  LanguagePreference,
  ReasoningDepth,
  SelfHealLogEntry,
  VoicePreset,
  WebSource,
} from './types/aether';
import {
  appendHealLog,
  createEmptyThread,
  safeReadHealLogs,
  safeReadSettings,
  safeReadThreads,
  safeWriteSettings,
  safeWriteThreads,
} from './utils/storage';
import { resilientJsonFetch, streamSSE } from './utils/resilientFetch';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { MarkdownRenderer } from './components/MarkdownRenderer';
import { CanvasPanel } from './components/CanvasPanel';
import { SearchEngineView } from './components/SearchEngineView';
import { DailyToolsView } from './components/DailyToolsView';
import { DiagnosticsView } from './components/DiagnosticsView';
import { GoogleAppsSuiteView } from './components/GoogleAppsSuiteView';
import { VoiceConversationModal } from './components/VoiceConversationModal';
import indiaLogo from './assets/images/india_app_logo_1794727269228.jpg';

const STARTER_PROMPTS = [
  {
    label: 'Live Web Answer',
    prompt: 'What are the biggest tech, science, and world news updates today?',
    mode: 'search' as ChatMode,
  },
  {
    label: 'Build in Live Canvas',
    prompt: 'Create a responsive single-file HTML compound interest and EMI calculator with clean sliders and instant results.',
    mode: 'chat' as ChatMode,
  },
  {
    label: 'Deep Research Report',
    prompt: 'Compare career paths in AI Engineering vs Cloud Architecture in 2026 with salary ranges, skills roadmap, and learning timeline.',
    mode: 'research' as ChatMode,
  },
  {
    label: 'Nearby Places',
    prompt: 'Find top-rated quiet cafes or coworking spots near me.',
    mode: 'maps' as ChatMode,
  },
];

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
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

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => safeReadSettings());
  const [healLogs, setHealLogs] = useState<SelfHealLogEntry[]>(() => safeReadHealLogs());
  const [threads, setThreads] = useState<ChatThread[]>(() => {
    const loaded = safeReadThreads((entry) => {
      setHealLogs((prev) => [entry, ...prev]);
      appendHealLog(entry);
    });
    return loaded.length > 0 ? loaded : [createEmptyThread('chat')];
  });
  const [activeThreadId, setActiveThreadId] = useState<string>(() => threads[0]?.id || '');
  const [activeView, setActiveView] = useState<AppView>('chat');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [founderOpen, setFounderOpen] = useState(false);
  const [voiceCallOpen, setVoiceCallOpen] = useState(false);
  const [appsResetSignal, setAppsResetSignal] = useState(0);
  const [threadFilter, setThreadFilter] = useState('');

  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [webSearchEnabled, setWebSearchEnabled] = useState(settings.webSearchDefault);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [voiceFeedback, setVoiceFeedback] = useState<{ type: 'info' | 'error'; message: string } | null>(null);
  const [playingMessageId, setPlayingMessageId] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [canvasArtifact, setCanvasArtifact] = useState<CanvasArtifact | null>(null);
  const [todayFeature, setTodayFeature] = useState<DailyFeature | null>(null);
  const [newlyAddedNotice, setNewlyAddedNotice] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const speechRecRef = useRef<any>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) || threads[0],
    [threads, activeThreadId]
  );

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    safeWriteSettings(settings);
  }, [settings]);

  // Persist threads safely (debounced during active streaming to prevent UI lag)
  useEffect(() => {
    if (isStreaming) return;
    const timer = window.setTimeout(() => {
      safeWriteThreads(threads, (entry) => {
        setHealLogs(appendHealLog(entry));
      });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [threads, isStreaming]);

  // Global self-healing error listener
  useEffect(() => {
    const handleGlobalError = (event: ErrorEvent) => {
      const msg = event.message || 'Unhandled runtime error';
      const nextLogs = appendHealLog({
        id: `heal-${Date.now()}`,
        timestamp: Date.now(),
        source: 'Global Guard',
        errorMessage: msg,
        actionTaken: 'Intercepted runtime fault cleanly without interrupting workspace.',
        resolved: true,
      });
      setHealLogs(nextLogs);
    };

    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason =
        event.reason instanceof Error ? event.reason.message : String(event.reason || 'Async error');
      const nextLogs = appendHealLog({
        id: `heal-${Date.now()}`,
        timestamp: Date.now(),
        source: 'Async Guard',
        errorMessage: reason,
        actionTaken: 'Recovered rejected promise safely and kept UI responsive.',
        resolved: true,
      });
      setHealLogs(nextLogs);
      event.preventDefault();
    };

    window.addEventListener('error', handleGlobalError);
    window.addEventListener('unhandledrejection', handleUnhandledRejection);
    return () => {
      window.removeEventListener('error', handleGlobalError);
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    };
  }, []);

  // Load / auto-synthesize today's daily feature on startup
  useEffect(() => {
    resilientJsonFetch<{
      todayFeature: DailyFeature;
      newlyAddedToday: boolean;
    }>('/api/daily-feature/today', {}, 1, 25000)
      .then((res) => {
        if (res?.todayFeature) {
          setTodayFeature(res.todayFeature);
          if (res.newlyAddedToday) {
            setNewlyAddedNotice(true);
          }
        }
      })
      .catch(() => {
        // Silent fallback when offline
      });
  }, []);

  // Auto-scroll chat
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth' });
  }, [activeThread?.messages.length, isStreaming]);

  // Live recording timer
  useEffect(() => {
    if (!isRecording) {
      setRecordingSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setRecordingSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isRecording]);

  const updateActiveThread = (updater: (thread: ChatThread) => ChatThread) => {
    setThreads((prev) =>
      prev.map((t) => (t.id === activeThread.id ? updater(t) : t))
    );
  };

  const handleNewChat = (mode: ChatMode = 'chat') => {
    if (isStreaming) {
      abortControllerRef.current?.abort();
      setIsStreaming(false);
    }
    const fresh = createEmptyThread(mode);
    setThreads((prev) => [fresh, ...prev]);
    setActiveThreadId(fresh.id);
    setActiveView('chat');
    setSidebarOpen(false);
    setCanvasArtifact(null);
  };

  const handleDeleteThread = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setThreads((prev) => {
      const remaining = prev.filter((t) => t.id !== id);
      if (remaining.length === 0) {
        const fresh = createEmptyThread('chat');
        setActiveThreadId(fresh.id);
        return [fresh];
      }
      if (id === activeThreadId) {
        setActiveThreadId(remaining[0].id);
      }
      return remaining;
    });
  };

  const getLocationIfNeeded = async (mode: ChatMode): Promise<{ latitude: number; longitude: number } | null> => {
    if (mode !== 'maps') return null;
    try {
      const saved = localStorage.getItem('india_saved_gps_v1');
      if (saved) {
        const parsed = JSON.parse(saved) as { latitude?: number; longitude?: number };
        if (typeof parsed.latitude === 'number' && typeof parsed.longitude === 'number') {
          return { latitude: parsed.latitude, longitude: parsed.longitude };
        }
      }
    } catch {
      // ignore
    }
    if (!navigator.geolocation) return null;
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
          }),
        () => resolve(null),
        { timeout: 1200, maximumAge: 120000 }
      );
    });
  };

  const sendMessage = async (overridePrompt?: string, overrideMode?: ChatMode) => {
    const promptText = (overridePrompt ?? input).trim();
    if ((!promptText && attachments.length === 0) || isStreaming) return;

    const chosenMode = overrideMode || activeThread.mode;
    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}-u`,
      role: 'user',
      content: promptText || 'Analyze the attached file(s).',
      timestamp: Date.now(),
      attachments: attachments.length > 0 ? [...attachments] : undefined,
    };

    const assistantMsgId = `msg-${Date.now()}-a`;
    const placeholderAssistant: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      timestamp: Date.now(),
    };

    const nextTitle =
      activeThread.messages.length === 0
        ? (promptText || attachments[0]?.name || 'New Conversation').slice(0, 46)
        : activeThread.title;

    const historyForRequest = [...activeThread.messages, userMsg];

    updateActiveThread((t) => ({
      ...t,
      mode: chosenMode,
      title: nextTitle,
      updatedAt: Date.now(),
      messages: [...t.messages, userMsg, placeholderAssistant],
    }));

    if (!overridePrompt) {
      setInput('');
      setAttachments([]);
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
    }

    setIsStreaming(true);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const location = await getLocationIfNeeded(chosenMode);
      const effectiveDepth: ReasoningDepth =
        chosenMode === 'research' ? 'deep' : settings.reasoningDepth;

      await streamSSE(
        '/api/chat/stream',
        {
          messages: historyForRequest.map((m) => ({
            role: m.role,
            content: m.content,
            attachments: m.attachments?.map((a) => ({
              mimeType: a.mimeType,
              data: a.data,
              name: a.name,
            })),
          })),
          mode: chosenMode,
          reasoningDepth: effectiveDepth,
          webSearch: webSearchEnabled || chosenMode === 'search' || chosenMode === 'research',
          location,
          language: settings.language,
        },
        {
          onChunk: (chunkText) => {
            updateActiveThread((t) => ({
              ...t,
              messages: t.messages.map((m) =>
                m.id === assistantMsgId ? { ...m, content: m.content + chunkText } : m
              ),
            }));
          },
          onGrounding: (grounding) => {
            updateActiveThread((t) => ({
              ...t,
              messages: t.messages.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      webSources: grounding.webSources?.length ? grounding.webSources : m.webSources,
                      mapSources: grounding.mapSources?.length ? grounding.mapSources : m.mapSources,
                      searchQueries: grounding.searchQueries?.length ? grounding.searchQueries : m.searchQueries,
                    }
                  : m
              ),
            }));
          },
          onRecovery: (note) => {
            setHealLogs(
              appendHealLog({
                id: `heal-${Date.now()}`,
                timestamp: Date.now(),
                source: 'Stream Self-Heal',
                errorMessage: 'Parameter or tool constraint detected',
                actionTaken: note,
                resolved: true,
              })
            );
            updateActiveThread((t) => ({
              ...t,
              messages: t.messages.map((m) =>
                m.id === assistantMsgId ? { ...m, recoveryNote: note } : m
              ),
            }));
          },
          onError: (err) => {
            setHealLogs(
              appendHealLog({
                id: `heal-${Date.now()}`,
                timestamp: Date.now(),
                source: 'AI Stream',
                errorMessage: err.message,
                actionTaken: 'Displayed actionable recovery prompt to user.',
                resolved: false,
              })
            );
            updateActiveThread((t) => ({
              ...t,
              messages: t.messages.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      error: err.message,
                      content: m.content || 'Unable to complete response.',
                    }
                  : m
              ),
            }));
          },
        },
        controller.signal
      );
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        const msg = err instanceof Error ? err.message : 'Connection interrupted';
        setHealLogs(
          appendHealLog({
            id: `heal-${Date.now()}`,
            timestamp: Date.now(),
            source: 'Network Stream',
            errorMessage: msg,
            actionTaken: 'Preserved user prompt and offered one-tap retry.',
            resolved: true,
          })
        );
        updateActiveThread((t) => ({
          ...t,
          messages: t.messages.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  error: msg,
                  content: m.content || 'Connection interrupted before completion.',
                }
              : m
          ),
        }));
      }
    } finally {
      setIsStreaming(false);
      abortControllerRef.current = null;
    }
  };

  const handleStopStreaming = () => {
    abortControllerRef.current?.abort();
    setIsStreaming(false);
  };

  const handleRegenerate = (assistantMsgId: string) => {
    const idx = activeThread.messages.findIndex((m) => m.id === assistantMsgId);
    if (idx <= 0) return;
    const prevUser = [...activeThread.messages.slice(0, idx)].reverse().find((m) => m.role === 'user');
    if (!prevUser) return;
    updateActiveThread((t) => ({
      ...t,
      messages: t.messages.slice(0, idx - 1),
    }));
    window.setTimeout(() => {
      void sendMessage(prevUser.content, activeThread.mode);
    }, 30);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const newItems: AttachmentItem[] = [];
    for (const file of files.slice(0, 4)) {
      try {
        const base64 = await fileToBase64(file);
        const isImage = file.type.startsWith('image/');
        newItems.push({
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          mimeType: file.type || 'application/octet-stream',
          data: base64,
          previewUrl: isImage ? URL.createObjectURL(file) : undefined,
        });
      } catch {
        // skip unreadable file
      }
    }
    setAttachments((prev) => [...prev, ...newItems].slice(0, 4));
    e.target.value = '';
  };

  const startBrowserSpeechFallback = (): boolean => {
    const win = window as unknown as {
      SpeechRecognition?: new () => any;
      webkitSpeechRecognition?: new () => any;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return false;

    try {
      const recognition = new SpeechRec();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang =
        settings.language === 'hi'
          ? 'hi-IN'
          : settings.language === 'en'
          ? 'en-IN'
          : navigator.language || 'en-IN';

      let finalTranscript = '';
      recognition.onstart = () => {
        setIsRecording(true);
        setVoiceFeedback({ type: 'info', message: 'Listening via device speech engine... tap mic to stop.' });
      };
      recognition.onresult = (event: any) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const t = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) {
            finalTranscript += t;
          } else {
            interim += t;
          }
        }
        const combined = (finalTranscript || interim).trim();
        if (combined) {
          setInput(combined);
        }
      };
      recognition.onerror = (event: any) => {
        setIsRecording(false);
        setVoiceFeedback({
          type: 'error',
          message:
            event?.error === 'not-allowed'
              ? 'Microphone permission denied. Please allow Mic in browser site settings.'
              : `Voice input error: ${event?.error || 'Could not capture speech'}`,
        });
      };
      recognition.onend = () => {
        setIsRecording(false);
        speechRecRef.current = null;
        if (finalTranscript.trim()) {
          setVoiceFeedback(null);
        }
      };

      speechRecRef.current = recognition;
      recognition.start();
      return true;
    } catch {
      return false;
    }
  };

  const toggleVoiceRecording = async () => {
    setVoiceFeedback(null);

    if (isRecording) {
      if (speechRecRef.current) {
        try {
          speechRecRef.current.stop();
        } catch {
          // ignore
        }
        speechRecRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.requestData?.();
        } catch {
          // ignore
        }
        mediaRecorderRef.current.stop();
      }
      setIsRecording(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      if (startBrowserSpeechFallback()) return;
      const msg = 'Microphone recording is not supported in this browser view. Open the app in a full Chrome or Safari tab.';
      setVoiceFeedback({ type: 'error', message: msg });
      setHealLogs(
        appendHealLog({
          id: `heal-${Date.now()}`,
          timestamp: Date.now(),
          source: 'Microphone',
          errorMessage: msg,
          actionTaken: 'Displayed browser compatibility guidance while keeping text input active.',
          resolved: true,
        })
      );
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
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onerror = () => {
        stream.getTracks().forEach((track) => track.stop());
        setIsRecording(false);
        setVoiceFeedback({ type: 'error', message: 'Microphone stream interrupted. Please try again.' });
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const rawMime = recorder.mimeType || mimeType || 'audio/webm';
        const cleanMime = rawMime.split(';')[0].trim() || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: cleanMime });

        if (blob.size < 100) {
          setVoiceFeedback({
            type: 'error',
            message: 'Recording was too short. Tap mic, speak for 1-2 seconds, then tap mic again.',
          });
          return;
        }

        setIsTranscribing(true);
        setVoiceFeedback({ type: 'info', message: 'Converting your voice to text...' });
        try {
          const audioBase64 = await blobToBase64(blob);
          const data = await resilientJsonFetch<{ text: string }>(
            '/api/transcribe',
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                audioBase64,
                mimeType: cleanMime,
                language: settings.language,
              }),
            },
            1,
            30000
          );
          const transcribed = (data?.text || '').trim();
          if (transcribed) {
            setInput((prev) => (prev ? `${prev} ${transcribed}` : transcribed));
            setVoiceFeedback(null);
            window.setTimeout(() => {
              if (textareaRef.current) {
                textareaRef.current.style.height = 'auto';
                textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 150)}px`;
                textareaRef.current.focus();
              }
            }, 30);
          } else {
            setVoiceFeedback({
              type: 'error',
              message: 'No clear speech detected. Please speak closer to the mic and try again.',
            });
          }
        } catch (err) {
          const errMsg = err instanceof Error ? err.message : 'Transcription error';
          setVoiceFeedback({
            type: 'error',
            message: `Voice transcription failed: ${errMsg}`,
          });
          setHealLogs(
            appendHealLog({
              id: `heal-${Date.now()}`,
              timestamp: Date.now(),
              source: 'Voice Transcription',
              errorMessage: errMsg,
              actionTaken: 'Displayed actionable feedback and kept typed draft intact.',
              resolved: true,
            })
          );
        } finally {
          setIsTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
      setVoiceFeedback({ type: 'info', message: 'Listening... speak now, then tap mic again to send to text.' });
    } catch (err) {
      setIsRecording(false);
      if (startBrowserSpeechFallback()) return;

      const rawMsg = err instanceof Error ? err.message : String(err || 'Permission denied');
      const isDenied =
        rawMsg.toLowerCase().includes('denied') ||
        rawMsg.toLowerCase().includes('notallowed') ||
        rawMsg.toLowerCase().includes('permission');
      const friendly = isDenied
        ? 'Microphone permission blocked. Allow mic in browser site settings (or open app in a direct browser tab).'
        : `Could not access microphone: ${rawMsg}`;

      setVoiceFeedback({ type: 'error', message: friendly });
      setHealLogs(
        appendHealLog({
          id: `heal-${Date.now()}`,
          timestamp: Date.now(),
          source: 'Microphone Access',
          errorMessage: rawMsg,
          actionTaken: 'Alerted user to enable browser microphone permission.',
          resolved: true,
        })
      );
    }
  };

  const handleSpeakMessage = async (msg: ChatMessage) => {
    if (playingMessageId === msg.id) {
      audioPlayerRef.current?.pause();
      window.speechSynthesis?.cancel();
      setPlayingMessageId(null);
      return;
    }
    if (!msg.content.trim()) return;

    setPlayingMessageId(msg.id);
    try {
      const data = await resilientJsonFetch<{ audioBase64: string; mimeType: string }>(
        '/api/tts',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: msg.content, voiceName: settings.voice }),
        },
        1,
        35000
      );
      const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
      audioPlayerRef.current = audio;
      audio.onended = () => setPlayingMessageId(null);
      audio.onerror = () => setPlayingMessageId(null);
      await audio.play();
    } catch {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const utterance = new SpeechSynthesisUtterance(
            msg.content.replace(/```[\s\S]*?```/g, ' ').replace(/[#*_`>|]/g, '').slice(0, 1200)
          );
          utterance.onend = () => setPlayingMessageId(null);
          utterance.onerror = () => setPlayingMessageId(null);
          window.speechSynthesis.speak(utterance);
          return;
        } catch {
          // ignore
        }
      }
      setPlayingMessageId(null);
    }
  };

  const handleCopyMessage = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedMsgId(msg.id);
      window.setTimeout(() => setCopiedMsgId(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleContinueSearchInChat = (query: string, answer: string, sources: WebSource[]) => {
    const fresh = createEmptyThread('search');
    fresh.title = query.slice(0, 46);
    fresh.messages = [
      { id: `msg-${Date.now()}-u`, role: 'user', content: query, timestamp: Date.now() },
      {
        id: `msg-${Date.now()}-a`,
        role: 'assistant',
        content: answer,
        timestamp: Date.now(),
        webSources: sources,
      },
    ];
    setThreads((prev) => [fresh, ...prev]);
    setActiveThreadId(fresh.id);
    setActiveView('chat');
  };

  const handleRunDailyToolInChat = (title: string, prompt: string) => {
    const fresh = createEmptyThread('search');
    fresh.title = title.slice(0, 46);
    setThreads((prev) => [fresh, ...prev]);
    setActiveThreadId(fresh.id);
    setActiveView('chat');
    window.setTimeout(() => {
      void sendMessage(prompt, 'search');
    }, 40);
  };

  const filteredThreads = useMemo(() => {
    const q = threadFilter.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter((t) => t.title.toLowerCase().includes(q));
  }, [threads, threadFilter]);

  return (
    <div className="h-[100dvh] flex flex-col bg-[#FAFAFA] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 overflow-hidden">
      {/* Compact 3-zone Top Navigation Bar */}
      <header className="h-14 shrink-0 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0E1420]/95 backdrop-blur-md px-3 sm:px-5 flex items-center justify-between gap-4 z-30">
        {/* Zone 1: Menu toggle + Single-line Wordmark */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-w-[44px] min-h-[44px] flex items-center justify-center"
            aria-label="Toggle sidebar"
          >
            <Menu className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setActiveView('chat')}
            className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            <span className="w-8 h-8 rounded-lg overflow-hidden shrink-0 border border-slate-200 dark:border-slate-700/80 bg-[#0B0F17] flex items-center justify-center">
              <img
                src={indiaLogo}
                alt="INDIA Logo"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover scale-[1.24]"
              />
            </span>
            <span>INDIA</span>
          </button>
        </div>

        {/* Zone 2: Clean single-line Desktop Nav Links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          <button
            type="button"
            onClick={() => setActiveView('chat')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
              activeView === 'chat'
                ? 'border-blue-600 text-slate-900 dark:text-white'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Assistant
          </button>
          <button
            type="button"
            onClick={() => setActiveView('search')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
              activeView === 'search'
                ? 'border-blue-600 text-slate-900 dark:text-white'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Live Search
          </button>
          <button
            type="button"
            onClick={() => {
              if (activeView === 'apps') {
                setAppsResetSignal((n) => n + 1);
              }
              setActiveView('apps');
            }}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
              activeView === 'apps'
                ? 'border-blue-600 text-slate-900 dark:text-white'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Apps
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveView('tools');
              setNewlyAddedNotice(false);
            }}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
              activeView === 'tools'
                ? 'border-blue-600 text-slate-900 dark:text-white'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Daily Tools{newlyAddedNotice ? ' (New)' : ''}
          </button>
          <button
            type="button"
            onClick={() => setActiveView('diagnostics')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
              activeView === 'diagnostics'
                ? 'border-blue-600 text-slate-900 dark:text-white'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Self-Heal
          </button>
        </nav>

        {/* Zone 3: Install + Theme + Primary New Chat Action */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:block">
            <PWAInstallButton compact />
          </div>
          <button
            type="button"
            onClick={() =>
              setSettings((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' }))
            }
            className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-w-[40px] min-h-[40px] flex items-center justify-center"
            aria-label="Toggle theme"
          >
            {settings.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => handleNewChat('chat')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Chat</span>
          </button>
        </div>
      </header>

      {/* Main Workspace Area */}
      <div className="flex-1 flex min-h-0 relative">
        {/* Mobile Backdrop */}
        {sidebarOpen && (
          <div
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 z-30 bg-black/40 backdrop-blur-xs lg:hidden"
          />
        )}

        {/* Left Sidebar (Desktop static + Mobile/Tablet slide-over) */}
        <aside
          className={`fixed inset-y-0 left-0 z-40 w-[272px] border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 lg:hidden">
            <span className="font-display font-bold text-base">Conversations</span>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="p-2 rounded-lg text-slate-500 min-w-[44px] min-h-[44px] flex items-center justify-center"
              aria-label="Close sidebar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-3 space-y-2 border-b border-slate-100 dark:border-slate-800/80">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={threadFilter}
                onChange={(e) => setThreadFilter(e.target.value)}
                placeholder="Filter chats..."
                className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div className="sm:hidden pt-1">
              <PWAInstallButton />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {filteredThreads.map((t) => {
              const isSelected = t.id === activeThread?.id && activeView === 'chat';
              return (
                <div
                  key={t.id}
                  onClick={() => {
                    setActiveThreadId(t.id);
                    setActiveView('chat');
                    setSidebarOpen(false);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      setActiveThreadId(t.id);
                      setActiveView('chat');
                      setSidebarOpen(false);
                    }
                  }}
                  className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-xs cursor-pointer transition-colors min-h-[44px] ${
                    isSelected
                      ? 'bg-slate-100 dark:bg-slate-800/90 text-slate-900 dark:text-white font-medium'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <span className="truncate flex-1">{t.title}</span>
                  <button
                    type="button"
                    onClick={(e) => handleDeleteThread(t.id, e)}
                    className="opacity-70 lg:opacity-0 lg:group-hover:opacity-100 p-1.5 rounded-md text-slate-400 hover:text-red-500 transition-opacity"
                    aria-label="Delete conversation"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <button
              type="button"
              onClick={() => setSettingsOpen((v) => !v)}
              className="w-full flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 min-h-[44px]"
            >
              <span className="inline-flex items-center gap-2">
                <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Preferences &amp; Voice</span>
              </span>
              <span className="text-[11px] text-slate-400">{settings.language.toUpperCase()}</span>
            </button>

            {settingsOpen && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-3 text-xs">
                <div className="space-y-1">
                  <label className="text-slate-500 dark:text-slate-400">Language &amp; Mirroring</label>
                  <select
                    value={settings.language}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, language: e.target.value as LanguagePreference }))
                    }
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-slate-900 dark:text-white"
                  >
                    <option value="mirror">Mirror User (All Languages Auto)</option>
                    <option value="hinglish">Hinglish (Roman Hindi)</option>
                    <option value="hi">Hindi (हिन्दी)</option>
                    <option value="en">English</option>
                    <option value="Marathi">Marathi (मराठी)</option>
                    <option value="Gujarati">Gujarati (ગુજરાતી)</option>
                    <option value="Bengali">Bengali (বাংলা)</option>
                    <option value="Tamil">Tamil (தமிழ்)</option>
                    <option value="Telugu">Telugu (తెలుగు)</option>
                    <option value="Kannada">Kannada (ಕನ್ನಡ)</option>
                    <option value="Malayalam">Malayalam (മലയാളം)</option>
                    <option value="Punjabi">Punjabi (ਪੰਜਾਬੀ)</option>
                    <option value="Urdu">Urdu (اردو)</option>
                    <option value="Spanish">Spanish (Español)</option>
                    <option value="French">French (Français)</option>
                    <option value="German">German (Deutsch)</option>
                    <option value="Arabic">Arabic (العربية)</option>
                    <option value="Japanese">Japanese (日本語)</option>
                    <option value="Korean">Korean (한국어)</option>
                    <option value="Chinese">Chinese (中文)</option>
                    <option value="Russian">Russian (Русский)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-slate-500 dark:text-slate-400">Reasoning Depth</label>
                  <select
                    value={settings.reasoningDepth}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        reasoningDepth: e.target.value as ReasoningDepth,
                      }))
                    }
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-slate-900 dark:text-white"
                  >
                    <option value="instant">Instant (Fastest)</option>
                    <option value="balanced">Balanced (Recommended)</option>
                    <option value="deep">Deep Research (Maximum)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-slate-500 dark:text-slate-400">AI Voice Preset</label>
                  <select
                    value={settings.voice}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, voice: e.target.value as VoicePreset }))
                    }
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-slate-900 dark:text-white"
                  >
                    <option value="Kore">Kore (Clear Warm)</option>
                    <option value="Puck">Puck (Bright Energetic)</option>
                    <option value="Charon">Charon (Deep Calm)</option>
                    <option value="Fenrir">Fenrir (Bold Direct)</option>
                    <option value="Zephyr">Zephyr (Soft Natural)</option>
                  </select>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setFounderOpen(true);
                setSidebarOpen(false);
              }}
              className="w-full flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 min-h-[44px]"
            >
              <span className="inline-flex items-center gap-2">
                <User className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>About Founder</span>
              </span>
              <span className="text-[11px] text-slate-400">INDIA</span>
            </button>
          </div>
        </aside>

        {/* Active Center Viewport */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0">
          {activeView === 'search' && (
            <SearchEngineView
              language={settings.language}
              voice={settings.voice}
              onContinueInChat={handleContinueSearchInChat}
            />
          )}

          {activeView === 'apps' && (
            <GoogleAppsSuiteView
              language={settings.language}
              voice={settings.voice}
              onOpenInSearch={() => setActiveView('search')}
              resetSignal={appsResetSignal}
            />
          )}

          {activeView === 'tools' && (
            <DailyToolsView onRunToolInChat={handleRunDailyToolInChat} />
          )}

          {activeView === 'diagnostics' && (
            <DiagnosticsView
              logs={healLogs}
              onRefreshLogs={() => setHealLogs(safeReadHealLogs())}
              onAddLog={(entry) => setHealLogs(appendHealLog(entry))}
            />
          )}

          {activeView === 'chat' && (
            <div className="flex-1 flex flex-col min-h-0">
              {/* Messages Scroll Area */}
              <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-6">
                <div className="mx-auto max-w-3xl space-y-6">
                  {activeThread.messages.length === 0 ? (
                    <div className="pt-4 sm:pt-10 space-y-8">
                      <div className="space-y-4">
                        <div className="flex items-center gap-3.5">
                          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl overflow-hidden shrink-0 border border-slate-200 dark:border-slate-700/80 bg-[#0B0F17] shadow-sm">
                            <img
                              src={indiaLogo}
                              alt="INDIA — Intelligent Network Digital Indian Assistance"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover scale-[1.24]"
                            />
                          </div>
                          <div>
                            <div className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                              INDIA
                            </div>
                            <p className="text-xs font-medium tracking-wide text-blue-600 dark:text-blue-400">
                              Intelligent Network Digital Indian Assistance
                            </p>
                          </div>
                        </div>
                        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
                          Real-time answers, INDIA Apps suite, and all-language mirroring.
                        </h1>
                        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-2xl">
                          Write or speak in any language — INDIA mirrors your exact language and script automatically. Explore Search, Translate, Maps, Lens, News, Docs, Sheets, Slides, Keep, Tasks, Calendar, and YouTube in one place.
                        </p>
                      </div>

                      {todayFeature && (
                        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="space-y-1">
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              <span className="font-medium text-blue-600 dark:text-blue-400">Today’s Added Feature</span>
                              <span aria-hidden="true" className="mx-1.5">·</span>
                              <span className="tabular-nums">{todayFeature.date}</span>
                            </div>
                            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                              {todayFeature.title}
                            </h2>
                            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                              {todayFeature.summary}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setActiveView('tools')}
                            className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 min-h-[44px]"
                          >
                            Open Daily Tool
                          </button>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {STARTER_PROMPTS.map((item) => (
                          <button
                            key={item.label}
                            type="button"
                            onClick={() => void sendMessage(item.prompt, item.mode)}
                            className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 hover:border-blue-500/60 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors space-y-1.5 min-h-[84px]"
                          >
                            <div className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                              {item.label}
                            </div>
                            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 line-clamp-2">
                              {item.prompt}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    activeThread.messages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${
                          msg.role === 'user' ? 'items-end' : 'items-start'
                        }`}
                      >
                        {msg.role === 'user' ? (
                          <div className="max-w-[88%] sm:max-w-[78%] rounded-2xl bg-slate-900 dark:bg-blue-600 text-white px-4 py-3 text-[15px] leading-relaxed space-y-2">
                            {msg.attachments && msg.attachments.length > 0 && (
                              <div className="flex flex-wrap gap-2">
                                {msg.attachments.map((att) =>
                                  att.previewUrl ? (
                                    <img
                                      key={att.id}
                                      src={att.previewUrl}
                                      alt={att.name}
                                      referrerPolicy="no-referrer"
                                      className="h-20 w-20 rounded-lg object-cover border border-white/20"
                                    />
                                  ) : (
                                    <div
                                      key={att.id}
                                      className="rounded-lg bg-white/10 px-2.5 py-1.5 text-xs truncate max-w-[180px]"
                                    >
                                      {att.name}
                                    </div>
                                  )
                                )}
                              </div>
                            )}
                            <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                          </div>
                        ) : (
                          <div className="w-full space-y-3">
                            {msg.recoveryNote && (
                              <div className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                                <span>{msg.recoveryNote}</span>
                              </div>
                            )}

                            {msg.webSources && msg.webSources.length > 0 && (
                              <div className="space-y-1.5">
                                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                  Sources ({msg.webSources.length})
                                </div>
                                <div className="flex gap-2 overflow-x-auto pb-1">
                                  {msg.webSources.slice(0, 6).map((src, idx) => {
                                    let host = src.uri;
                                    try {
                                      host = new URL(src.uri).hostname.replace(/^www\./, '');
                                    } catch {
                                      // ignore
                                    }
                                    return (
                                      <a
                                        key={`${src.uri}-${idx}`}
                                        href={src.uri}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="shrink-0 w-48 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 hover:border-blue-500/60 transition-colors"
                                      >
                                        <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                                          {src.title}
                                        </p>
                                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate flex items-center gap-1">
                                          <Globe className="w-3 h-3 shrink-0" />
                                          <span className="truncate">{host}</span>
                                        </p>
                                      </a>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {msg.mapSources && msg.mapSources.length > 0 && (
                              <div className="flex flex-wrap gap-2">
                                {msg.mapSources.map((mp, idx) => (
                                  <a
                                    key={`${mp.uri}-${idx}`}
                                    href={mp.uri}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-blue-600 dark:text-blue-400 hover:border-blue-500/60"
                                  >
                                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                                    <span>{mp.title}</span>
                                  </a>
                                ))}
                              </div>
                            )}

                            {msg.content ? (
                              <MarkdownRenderer
                                content={msg.content}
                                onOpenCanvas={(art) => setCanvasArtifact(art)}
                              />
                            ) : (
                              <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 py-1">
                                <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                                <span>Thinking and checking live sources...</span>
                              </div>
                            )}

                            {msg.error && (
                              <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-3 flex items-center justify-between gap-3">
                                <span className="text-xs text-red-700 dark:text-red-300">
                                  {msg.error}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleRegenerate(msg.id)}
                                  className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 whitespace-nowrap shrink-0"
                                >
                                  Auto-Retry
                                </button>
                              </div>
                            )}

                            {msg.content && !isStreaming && (
                              <div className="flex items-center gap-1 pt-1">
                                <button
                                  type="button"
                                  onClick={() => handleSpeakMessage(msg)}
                                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs transition-colors min-h-[36px] ${
                                    playingMessageId === msg.id
                                      ? 'bg-blue-600 text-white'
                                      : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                                  }`}
                                >
                                  <Volume2 className="w-3.5 h-3.5" />
                                  <span>{playingMessageId === msg.id ? 'Stop' : 'Listen'}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleCopyMessage(msg)}
                                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-[36px]"
                                >
                                  {copiedMsgId === msg.id ? (
                                    <>
                                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                                      <span>Copied</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3.5 h-3.5" />
                                      <span>Copy</span>
                                    </>
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleRegenerate(msg.id)}
                                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-[36px]"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                  <span>Retry</span>
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                  <div ref={messagesEndRef} />
                </div>
              </div>

              {/* Composer Dock */}
              <div className="shrink-0 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0E1420]/95 backdrop-blur-md px-3 sm:px-6 py-3 pb-[calc(4.25rem+env(safe-area-inset-bottom,0px))] md:pb-4">
                <div className="mx-auto max-w-3xl space-y-2.5">
                  {/* Mode Switcher + Web Grounding Toggle */}
                  <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
                    <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 p-1 shrink-0">
                      {(
                        [
                          { id: 'chat', label: 'Smart Chat' },
                          { id: 'search', label: 'Web Search' },
                          { id: 'research', label: 'Deep Research' },
                          { id: 'maps', label: 'Maps' },
                        ] as { id: ChatMode; label: string }[]
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => updateActiveThread((t) => ({ ...t, mode: m.id }))}
                          className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                            activeThread.mode === m.id
                              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>

                    {activeThread.mode !== 'maps' && (
                      <button
                        type="button"
                        onClick={() => setWebSearchEnabled((v) => !v)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          webSearchEnabled
                            ? 'border-blue-600/40 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        <Globe className="w-3.5 h-3.5" />
                        <span>Live Web {webSearchEnabled ? 'On' : 'Off'}</span>
                      </button>
                    )}
                  </div>

                  {/* Attachment Preview Row */}
                  {attachments.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {attachments.map((att) => (
                        <div
                          key={att.id}
                          className="relative inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                        >
                          {att.previewUrl ? (
                            <img
                              src={att.previewUrl}
                              alt={att.name}
                              referrerPolicy="no-referrer"
                              className="h-7 w-7 rounded object-cover"
                            />
                          ) : (
                            <ImagePlus className="w-4 h-4 text-slate-400" />
                          )}
                          <span className="max-w-[140px] truncate">{att.name}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setAttachments((prev) => prev.filter((item) => item.id !== att.id))
                            }
                            className="p-0.5 text-slate-400 hover:text-slate-900 dark:hover:text-white"
                            aria-label="Remove attachment"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Voice Status / Error Feedback */}
                  {voiceFeedback && (
                    <div
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                        voiceFeedback.type === 'error'
                          ? 'border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300'
                          : 'border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300'
                      }`}
                    >
                      <span>
                        {isRecording
                          ? `Listening (${recordingSeconds}s)... speak now, then tap mic again.`
                          : voiceFeedback.message}
                      </span>
                      <button
                        type="button"
                        onClick={() => setVoiceFeedback(null)}
                        className="p-1 rounded hover:opacity-75 shrink-0"
                        aria-label="Dismiss voice notice"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Input Box */}
                  <div className="flex items-end gap-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-2 focus-within:ring-2 focus-within:ring-blue-600">
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept="image/*,application/pdf,text/*,.csv,.json,.md,.ts,.tsx,.js,.py"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="p-2.5 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center shrink-0"
                      aria-label="Attach photo or file"
                      title="Attach photo, camera, PDF, or code"
                    >
                      <Paperclip className="w-4 h-4" />
                    </button>

                    <textarea
                      ref={textareaRef}
                      rows={1}
                      value={input}
                      onChange={(e) => {
                        setInput(e.target.value);
                        e.target.style.height = 'auto';
                        e.target.style.height = `${Math.min(e.target.scrollHeight, 150)}px`;
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          void sendMessage();
                        }
                      }}
                      placeholder={
                        isTranscribing
                          ? 'Transcribing your voice...'
                          : isRecording
                          ? 'Listening... tap mic to stop'
                          : 'Ask in any language (Hindi, Hinglish, English, Marathi, Tamil, Spanish...)...'
                      }
                      className="flex-1 resize-none bg-transparent py-2.5 text-sm sm:text-[15px] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none max-h-[150px]"
                    />

                    <button
                      type="button"
                      onClick={toggleVoiceRecording}
                      disabled={isTranscribing}
                      className={`p-2.5 rounded-xl transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center shrink-0 ${
                        isRecording
                          ? 'bg-red-600 text-white'
                          : 'text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800'
                      }`}
                      aria-label={isRecording ? 'Stop voice input' : 'Start voice input'}
                      title="Voice input"
                    >
                      {isTranscribing ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Mic className="w-4 h-4" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setVoiceCallOpen(true)}
                      disabled={isStreaming}
                      className="p-2.5 rounded-xl text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 disabled:opacity-40 transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center shrink-0"
                      aria-label="Start voice conversation"
                      title="Live Voice Conversation"
                    >
                      <AudioLines className="w-4 h-4" />
                    </button>

                    {isStreaming ? (
                      <button
                        type="button"
                        onClick={handleStopStreaming}
                        className="p-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 transition-opacity min-w-[44px] min-h-[44px] flex items-center justify-center shrink-0"
                        aria-label="Stop generating"
                      >
                        <Square className="w-4 h-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void sendMessage()}
                        disabled={!input.trim() && attachments.length === 0}
                        className="p-2.5 rounded-xl bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center shrink-0"
                        aria-label="Send message"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>

        {/* Live Interactive Canvas Split Panel */}
        {canvasArtifact && activeView === 'chat' && (
          <CanvasPanel
            artifact={canvasArtifact}
            onUpdate={setCanvasArtifact}
            onClose={() => setCanvasArtifact(null)}
          />
        )}
      </div>

      {/* Mobile Thumb-Zone Bottom Tab Bar (<768px) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0E1420]/95 backdrop-blur-md pb-safe">
        <div className="grid grid-cols-5 h-14 items-center">
          <button
            type="button"
            onClick={() => setActiveView('chat')}
            className={`flex flex-col items-center justify-center gap-0.5 h-full ${
              activeView === 'chat' ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <MessageSquare className="w-5 h-5" />
            <span className="text-[10px] font-medium">Chat</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView('search')}
            className={`flex flex-col items-center justify-center gap-0.5 h-full ${
              activeView === 'search' ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Compass className="w-5 h-5" />
            <span className="text-[10px] font-medium">Search</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (activeView === 'apps') {
                setAppsResetSignal((n) => n + 1);
              }
              setActiveView('apps');
            }}
            className={`flex flex-col items-center justify-center gap-0.5 h-full ${
              activeView === 'apps' ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <LayoutGrid className="w-5 h-5" />
            <span className="text-[10px] font-medium">Apps</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveView('tools');
              setNewlyAddedNotice(false);
            }}
            className={`flex flex-col items-center justify-center gap-0.5 h-full ${
              activeView === 'tools' ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Wrench className="w-5 h-5" />
            <span className="text-[10px] font-medium">Daily</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView('diagnostics')}
            className={`flex flex-col items-center justify-center gap-0.5 h-full ${
              activeView === 'diagnostics' ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <ShieldCheck className="w-5 h-5" />
            <span className="text-[10px] font-medium">Heal</span>
          </button>
        </div>
      </nav>

      {founderOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl overflow-hidden shrink-0 border border-slate-200 dark:border-slate-700 bg-[#0B0F17]">
                  <img
                    src={indiaLogo}
                    alt="INDIA Logo"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover scale-[1.24]"
                  />
                </div>
                <div>
                  <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
                    Intelligent Network Digital Indian Assistance
                  </p>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                    Founder Profile
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFounderOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white min-w-[44px] min-h-[44px] flex items-center justify-center"
                aria-label="Close founder profile"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs">
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <span className="text-slate-500 dark:text-slate-400">Founder</span>
                <span className="font-semibold text-slate-900 dark:text-white text-right">Daksh Kumar Paswan</span>
              </div>
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <span className="text-slate-500 dark:text-slate-400">Date of Birth</span>
                <span className="font-medium text-slate-800 dark:text-slate-200 tabular-nums">April 8, 2016</span>
              </div>
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <span className="text-slate-500 dark:text-slate-400">Father</span>
                <span className="font-medium text-slate-800 dark:text-slate-200 text-right">Vikram Kumar Paswan</span>
              </div>
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <span className="text-slate-500 dark:text-slate-400">Mother</span>
                <span className="font-medium text-slate-800 dark:text-slate-200 text-right">Gulshan Kumari</span>
              </div>
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <span className="text-slate-500 dark:text-slate-400">Sister</span>
                <span className="font-medium text-slate-800 dark:text-slate-200 text-right">
                  Diksha Kumari · Oct 27, 2018
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <span className="text-slate-500 dark:text-slate-400">Brother</span>
                <span className="font-medium text-slate-800 dark:text-slate-200 text-right">
                  Laksh Kumar Paswan · Dec 25, 2022
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setFounderOpen(false)}
              className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-medium text-white hover:bg-blue-700 transition-colors min-h-[44px]"
            >
              Close
            </button>
          </div>
        </div>
      )}

      <VoiceConversationModal
        open={voiceCallOpen}
        onClose={() => setVoiceCallOpen(false)}
        language={settings.language}
        voice={settings.voice}
        onChangeVoice={(nextVoice) => setSettings((s) => ({ ...s, voice: nextVoice }))}
        historySeed={activeThread.messages.slice(-10).map((m) => ({
          role: m.role,
          content: m.content,
        }))}
        onSaveTurn={(userText, assistantText) => {
          const now = Date.now();
          updateActiveThread((t) => ({
            ...t,
            title: t.messages.length === 0 ? userText.slice(0, 46) : t.title,
            updatedAt: now,
            messages: [
              ...t.messages,
              { id: `msg-${now}-vu`, role: 'user', content: userText, timestamp: now },
              { id: `msg-${now}-va`, role: 'assistant', content: assistantText, timestamp: now + 1 },
            ],
          }));
        }}
      />

      <OfflineIndicator />
    </div>
  );
}
