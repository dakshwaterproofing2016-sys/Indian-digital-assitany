import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  ArrowLeft,
  ArrowUp,
  AudioLines,
  Bell,
  Blocks,
  BookOpen,
  Brain,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Cloud,
  CloudSun,
  Compass,
  Copy,
  Crown,
  Download,
  FileText,
  Film,
  FolderOpen,
  Globe,
  GraduationCap,
  HeartPulse,
  History,
  Home,
  Image as ImageIcon,
  ImagePlus,
  Images,
  Info,
  Landmark,
  LayoutGrid,
  Link2,
  ListChecks,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  Megaphone,
  Menu,
  MessageSquare,
  Mic,
  Moon,
  MoreVertical,
  Music,
  Orbit,
  Paperclip,
  Pencil,
  PhoneCall,
  PiggyBank,
  Play,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Send,
  Settings as SettingsIcon,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Award,
  Columns3,
  Flame,
  KeyRound,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sprout,
  Square,
  SquarePen,
  Store,
  Sun,
  Telescope,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Type as TypeIcon,
  Upload,
  UploadCloud,
  User,
  Users,
  Video,
  Volume2,
  Wand2,
  WifiOff,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  AccentTheme,
  ActionPlanPayload,
  AppSettings,
  AppView,
  AttachmentItem,
  BandwidthMode,
  CanvasArtifact,
  ChatMessage,
  ChatMode,
  ChatThread,
  CulturalVibe,
  CustomExpertPersona,
  DailyFeature,
  DialectTone,
  DirectGeneratedApp,
  DirectGeneratedPhoto,
  DirectGeneratedVideo,
  LanguagePreference,
  ReasoningDepth,
  SelfHealLogEntry,
  SpaceTheme,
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
import { detectNetworkProfile, saveOfflineLearnedQa, solveOfflineQuery } from './utils/offlineEngine';
import {
  clearPendingAttachmentsFromIdb,
  clearPendingComposerDraft,
  compressPickedImageFile,
  hydrateThreadsFromIdb,
  offloadThreadMediaToIdb,
  readPendingAttachmentsFromIdb,
  readPendingComposerDraft,
  removePendingAttachmentFromIdb,
  resolvePendingAttachmentData,
  saveMediaToIdb,
  savePendingAttachmentToIdb,
  savePendingComposerDraft,
} from './utils/indexedMediaVault';
import { solveEdgePrivateQuery } from './utils/edgeAiEngine';
import {
  executeLocalDeviceAction,
  isActionCommand,
  parseAutonomousActionLocally,
  readCitizenVault,
} from './utils/actionDoerEngine';
import {
  addEventToIndiaCalendar,
  buildProactiveAdvice,
  readPendingIndiaTasks,
  readTodayCalendarEvents,
  safeReadHealthLog,
  safeWriteHealthLog,
} from './utils/healthArchitectEngine';
import {
  auth,
  ensureUserProfileDoc,
  signInWithGoogle,
  signOutUser,
} from './firebase';
import {
  addMemory,
  pullVaultSnapshotFromFirestore,
  pushVaultSnapshotToFirestore,
  queryKnowledgeVault,
  readKnowledgeDocs,
  readMemories,
  syncUserStoresFromFirestore,
  type AiMemoryEntry,
  type CallSummaryEntry,
  type KnowledgeDocEntry,
} from './utils/memoryKnowledgeStore';
import { fetchPublishedMiniApp } from './utils/publishedAppsStore';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { MarkdownRenderer } from './components/MarkdownRenderer';
import { ActionDoerCard } from './components/ActionDoerCard';
import { DirectBuiltAppCard } from './components/DirectBuiltAppCard';
import { DirectMediaMessageCard } from './components/DirectMediaMessageCard';
import { CanvasPanel } from './components/CanvasPanel';
import type { SuiteAppCategory, SuiteAppId } from './components/GoogleAppsSuiteView';
import {
  ProIndiaFloatingBar,
  ProVoiceStage,
} from './components/ProIndiaModeOverlay';
import {
  isLikelyProNavigationOrCommand,
  ProVoiceAction,
  resolveProIndiaVoiceIntent,
  splitChainedProCommands,
} from './utils/proVoiceCommandRouter';
import {
  extractWakeWordCommand,
  readVoiceSecuritySettings,
} from './utils/voiceBiometricsEngine';
import {
  getHeyIndiaWakeGreeting,
  isTrivialVoiceNoise,
  sanitizeForVoiceTTS,
} from './utils/voiceTtsSanitizer';
import { SpaceWallpaper3D } from './components/SpaceWallpaper3D';
import { WelcomeQuickStartCard } from './components/WelcomeQuickStartCard';
import { PinLockOverlay } from './components/PinLockOverlay';

const SearchEngineView = lazy(() =>
  import('./components/SearchEngineView').then((m) => ({ default: m.SearchEngineView }))
);
const DailyToolsView = lazy(() =>
  import('./components/DailyToolsView').then((m) => ({ default: m.DailyToolsView }))
);
const DiagnosticsView = lazy(() =>
  import('./components/DiagnosticsView').then((m) => ({ default: m.DiagnosticsView }))
);
const GoogleAppsSuiteView = lazy(() =>
  import('./components/GoogleAppsSuiteView').then((m) => ({ default: m.GoogleAppsSuiteView }))
);
const VoiceAssistantSecurityView = lazy(() =>
  import('./components/apps/VoiceAssistantSecurityView').then((m) => ({
    default: m.VoiceAssistantSecurityView,
  }))
);
const VoiceConversationModal = lazy(() =>
  import('./components/VoiceConversationModal').then((m) => ({ default: m.VoiceConversationModal }))
);
const TelescopeView = lazy(() =>
  import('./components/apps/TelescopeView').then((m) => ({ default: m.TelescopeView }))
);
const CommandPaletteModal = lazy(() =>
  import('./components/CommandPaletteModal').then((m) => ({ default: m.CommandPaletteModal }))
);
const SmartRemindersModal = lazy(() =>
  import('./components/SmartRemindersModal').then((m) => ({ default: m.SmartRemindersModal }))
);
const StreakRewardsModal = lazy(() =>
  import('./components/StreakRewardsModal').then((m) => ({ default: m.StreakRewardsModal }))
);
import {
  createUniversalShareLink,
  detectMakeLinkIntent,
  detectRunAppLinkIntent,
} from './utils/universalLinkClient';
const PromoteAppKitModal = lazy(() =>
  import('./components/PromoteAppKitModal').then((m) => ({ default: m.PromoteAppKitModal }))
);
const UniversalAppRunnerModal = lazy(() =>
  import('./components/UniversalAppRunnerModal').then((m) => ({
    default: m.UniversalAppRunnerModal,
  }))
);
import {
  ShareChatModal,
  SharedChatSnapshot,
  SharedChatViewerModal,
} from './components/ShareChatModal';
import {
  PinLockConfig,
  readPinLockConfig,
  readStreakState,
  recordStreakAction,
  StreakState,
} from './utils/superFeaturesStore';
import { welcomeMusicEngine } from './utils/welcomeMusicEngine';
import {
  dispatchLocalNotification,
  getDueReminders,
  IndiaReminder,
  markReminderNotified,
  readReminders,
  snoozeReminder,
  syncRemindersWithServiceWorker,
  toggleCompleteReminder,
} from './utils/remindersEngine';
import {
  getLastAutoSyncTime,
  runAutoCloudPull,
  runAutoCloudPush,
} from './utils/cloudAutoSync';
import {
  applyVoiceKhataEntry,
  applyVoiceNoteOrTask,
  applyVoiceReminder,
  parseRelativeOrClockTime,
} from './utils/voiceFeatureActions';
import {
  disableAllAppPermissions,
  isPermissionAllowed,
  readAppPermissions,
  readSavedUserName,
  resolveUserProfileName,
  saveUserProfileName,
  setSingleAppPermission,
  type AppPermissionsState,
  type PermissionKey,
} from './utils/permissionsStore';
import { PermissionOnboardingModal } from './components/PermissionOnboardingModal';
import { MediaUploadChooserModal } from './components/MediaUploadChooserModal';
import {
  formatVideoDurationLabel,
  parseRequestedVideoDurationSec,
} from './utils/videoDurationParser';
import indiaLogo from './assets/images/india_app_logo_1794727269228.jpg';
import { IndiaHorizonHeroArt } from './components/IndiaHorizonHeroArt';

const QUICK_LANGUAGES: { id: LanguagePreference; label: string }[] = [
  { id: 'mirror', label: 'Auto Mirror' },
  { id: 'hinglish', label: 'Hinglish' },
  { id: 'hi', label: 'हिन्दी' },
  { id: 'bhojpuri', label: 'भोजपुरी' },
  { id: 'marathi', label: 'मराठी' },
  { id: 'tamil', label: 'தமிழ்' },
  { id: 'bengali', label: 'বাংলা' },
  { id: 'punjabi', label: 'ਪੰਜਾਬੀ' },
  { id: 'en', label: 'English' },
];

const STARTER_PROMPTS = [
  {
    label: 'Rail Helper · IRCTC Plan',
    prompt: 'Patna se New Delhi Sunday ki 3AC train check kar de',
    mode: 'doer' as ChatMode,
  },
  {
    label: 'Autonomous Agent · LPG Gas',
    prompt: 'Mere liye LPG cylinder book kar de',
    mode: 'doer' as ChatMode,
  },
  {
    label: 'Action Agent · Book Rail',
    prompt: 'Bhai, agle Sunday ki train ticket book kar de Patna se Delhi 3AC me',
    mode: 'doer' as ChatMode,
  },
  {
    label: 'Apna Best Friend · Dil ki Baat',
    prompt: 'Yaar aaj mann thoda bhaari hai aur kaam ki tension ho rahi hai, kisi apne best friend ki tarah baat kar',
    mode: 'chat' as ChatMode,
  },
];

function buildRelatedSuggestions(
  lastUserText: string,
  lastAssistantText: string,
  mode: ChatMode
): string[] {
  const combined = `${lastUserText} ${lastAssistantText}`.toLowerCase();
  if (mode === 'photo') {
    return [
      'Isse 4K cinematic lighting me aur sundar banao',
      'Iske saath ek Diwali festival version banao',
      'Iska MP4 video reel bhi bana do',
    ];
  }
  if (mode === 'video') {
    return [
      'Is video ke liye background music script likho',
      'Slow-motion sunset drone scene add karo',
      'Instagram Reel caption aur hashtags do',
    ];
  }
  if (mode === 'build_app') {
    return [
      'Is app me Dark Mode aur PDF export jodo',
      'Iska mobile layout aur responsive banao',
      'Isme sample demo data button add karo',
    ];
  }
  if (/(space|tare|star|galaxy|planet|chand|sun|universe|black hole|grah)/.test(combined)) {
    return [
      'Galaxy kya hoti hai?',
      'Black Hole kya hai?',
      'Space kitna bada hai?',
    ];
  }
  if (/(train|irctc|rail|ticket|flight|bus|trip|yatra|patna|delhi|mumbai)/.test(combined)) {
    return [
      'Best budget hotels aur stay options batao',
      'Station ke paas local food aur transport batao',
      'Packing checklist aur weather alert do',
    ];
  }
  if (/(dukaan|business|gst|bill|tax|sip|emi|paisa|khatabook|shop|loan)/.test(combined)) {
    return [
      'Iska simple Hinglish WhatsApp message likh do',
      'Profit aur GST calculation example do',
      'Customer offer poster ka idea batao',
    ];
  }
  return [
    'Isse aur simple example ke saath samjhao',
    'Iske important points bullet list me do',
    'Agla best step kya hona chahiye?',
  ];
}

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
    if (loaded.length === 0) return [createEmptyThread('chat')];
    return loaded.some((t) => t.messages.length === 0)
      ? loaded
      : [createEmptyThread('chat'), ...loaded];
  });
  const [activeThreadId, setActiveThreadId] = useState<string>(
    () => (threads.find((t) => t.messages.length === 0) || threads[0])?.id || ''
  );
  const [activeView, setActiveView] = useState<AppView>('chat');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'settings' | 'chats'>('settings');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const backupImportRef = useRef<HTMLInputElement | null>(null);
  const [syncCode, setSyncCode] = useState<string>(() => {
    try {
      return window.localStorage.getItem('india_sync_id_v1') || '';
    } catch {
      return '';
    }
  });
  const [syncPin, setSyncPin] = useState('');
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncCopied, setSyncCopied] = useState(false);
  const [lastAutoSyncAt, setLastAutoSyncAt] = useState<number | null>(() => getLastAutoSyncTime());
  const [cloudSyncStatus, setCloudSyncStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [founderOpen, setFounderOpen] = useState(false);
  const [voiceCallOpen, setVoiceCallOpen] = useState(false);
  const [indiaAssistantOpen, setIndiaAssistantOpen] = useState(false);
  const [appsResetSignal, setAppsResetSignal] = useState(0);
  const [requestedApp, setRequestedApp] = useState<SuiteAppId | null>(null);
  const [requestedAppCategory, setRequestedAppCategory] = useState<SuiteAppCategory | null>(null);
  const [adStudioSeedPrompt, setAdStudioSeedPrompt] = useState<string | null>(null);
  const [appBuilderSeed, setAppBuilderSeed] = useState<DirectGeneratedApp | null>(null);
  const [activeAppRunnerUrl, setActiveAppRunnerUrl] = useState<string | null>(null);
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
  const [modalVoiceLevel, setModalVoiceLevel] = useState(0);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [canvasArtifact, setCanvasArtifact] = useState<CanvasArtifact | null>(null);
  const [todayFeature, setTodayFeature] = useState<DailyFeature | null>(null);
  const [newlyAddedNotice, setNewlyAddedNotice] = useState(false);
  const [healthSnapshot, setHealthSnapshot] = useState(() => safeReadHealthLog());
  const [proactiveDoneNote, setProactiveDoneNote] = useState<string | null>(null);

  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authNotice, setAuthNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [aiMemories, setAiMemories] = useState<AiMemoryEntry[]>(() => readMemories());
  const [knowledgeDocs, setKnowledgeDocs] = useState<KnowledgeDocEntry[]>(() => readKnowledgeDocs());
  const [useKnowledgeVaultInChat, setUseKnowledgeVaultInChat] = useState(true);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [reminders, setReminders] = useState<IndiaReminder[]>(() => readReminders());
  const [dueReminderAlert, setDueReminderAlert] = useState<IndiaReminder | null>(null);
  const [homeAppTab, setHomeAppTab] = useState<'essentials' | 'business' | 'lifestyle' | 'safety'>('essentials');
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [shareChatModalData, setShareChatModalData] = useState<SharedChatSnapshot | null>(null);
  const [sharedChatViewer, setSharedChatViewer] = useState<SharedChatSnapshot | null>(null);
  const [sharingMsgId, setSharingMsgId] = useState<string | null>(null);
  const [sharedRoomIdFromUrl, setSharedRoomIdFromUrl] = useState<string | null>(() => {
    try {
      const param = new URLSearchParams(window.location.search).get('room');
      return param ? param.trim() : null;
    } catch {
      return null;
    }
  });
  const [heroCommandInput, setHeroCommandInput] = useState('');
  const [heroMode, setHeroMode] = useState<ChatMode>('chat');
  const [showQuickTour, setShowQuickTour] = useState(false);
  const [welcomeDismissed, setWelcomeDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('india_welcome_quickstart_dismissed_v1') === '1';
    } catch {
      return false;
    }
  });
  const [welcomeMusicPlaying, setWelcomeMusicPlaying] = useState<boolean>(
    () => welcomeMusicEngine.getStatus().isPlaying
  );
  const [pinConfig, setPinConfig] = useState<PinLockConfig>(() => readPinLockConfig());
  const [appLocked, setAppLocked] = useState<boolean>(() => {
    const cfg = readPinLockConfig();
    return Boolean(cfg.enabled && cfg.lockOnStart);
  });
  const [pinSetupOpen, setPinSetupOpen] = useState(false);
  const [streakState, setStreakState] = useState<StreakState>(() => readStreakState());
  const [rewardsOpen, setRewardsOpen] = useState(false);
  const [promoteKitOpen, setPromoteKitOpen] = useState(false);
  const [activeExpert, setActiveExpert] = useState<CustomExpertPersona | null>(null);
  const [compareMode, setCompareMode] = useState(false);
  const [composerOptionsOpen, setComposerOptionsOpen] = useState(false);
  const [isImprovingPrompt, setIsImprovingPrompt] = useState(false);
  const [homeMoreToolsOpen, setHomeMoreToolsOpen] = useState(false);
  const [proIndiaMode, setProIndiaMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('india_pro_india_mode_v1') === '1';
    } catch {
      return false;
    }
  });
  const [proAutoInterrupt, setProAutoInterrupt] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('india_pro_auto_interrupt_v1') !== '0';
    } catch {
      return true;
    }
  });
  const [normalAutoSendVoice, setNormalAutoSendVoice] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('india_normal_autosend_v1') !== '0';
    } catch {
      return true;
    }
  });
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<any>(null);
  const [proVoiceStage, setProVoiceStage] = useState<ProVoiceStage>('listening');
  const [proTranscriptPreview, setProTranscriptPreview] = useState('');
  const [proErrorMsg, setProErrorMsg] = useState<string | null>(null);
  const [proPaused, setProPaused] = useState(false);
  const [proWakeOnly, setProWakeOnly] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(() => {
    return readAppPermissions().notifications;
  });
  const [appPermissions, setAppPermissions] = useState<AppPermissionsState>(() =>
    readAppPermissions()
  );
  const [permissionOnboardingOpen, setPermissionOnboardingOpen] = useState<boolean>(
    () => !readAppPermissions().promptedOnce
  );
  const [mediaChooserOpen, setMediaChooserOpen] = useState(false);
  const [customProfileName, setCustomProfileName] = useState<string>(() => readSavedUserName());
  const [editingProfileName, setEditingProfileName] = useState(false);
  const [profileNameDraft, setProfileNameDraft] = useState('');
  const [msgFeedback, setMsgFeedback] = useState<Record<string, 'up' | 'down'>>({});
  const [expandedMsgActions, setExpandedMsgActions] = useState<Record<string, boolean>>({});

  const resolvedUserName = useMemo(
    () => resolveUserProfileName(customProfileName, currentUser),
    [customProfileName, currentUser]
  );

  useEffect(() => {
    const onPermsUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<AppPermissionsState | undefined>).detail;
      const latest = detail || readAppPermissions();
      setAppPermissions(latest);
      setNotificationsEnabled(latest.notifications);
      if (!latest.microphone && proIndiaModeRef.current) {
        setProPaused(true);
        stopProListening();
      }
    };
    window.addEventListener('india-permissions-updated', onPermsUpdated);
    return () => window.removeEventListener('india-permissions-updated', onPermsUpdated);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return welcomeMusicEngine.subscribe((status) => {
      setWelcomeMusicPlaying(status.isPlaying);
    });
  }, []);

  useEffect(() => {
    // Hydrate any full-resolution media or generated images offloaded to IndexedDB
    void hydrateThreadsFromIdb(threads).then(({ threads: hydrated, restoredCount }) => {
      if (restoredCount > 0) {
        setThreads(hydrated);
      }
    });

    // Restore pending camera/gallery uploads & composer draft if mobile OS reloaded tab during file pick
    void readPendingAttachmentsFromIdb().then((restoredAtts) => {
      if (restoredAtts.length > 0) {
        setAttachments((prev) => (prev.length > 0 ? prev : restoredAtts));
      }
    });
    const draft = readPendingComposerDraft();
    if (draft) {
      if (draft.heroCommandInput) setHeroCommandInput((prev) => prev || draft.heroCommandInput);
      if (draft.input) setInput((prev) => prev || draft.input);
      if (draft.heroMode && draft.heroMode !== 'chat') setHeroMode(draft.heroMode);
      if (draft.activeThreadId && threads.some((t) => t.id === draft.activeThreadId)) {
        setActiveThreadId(draft.activeThreadId);
      }
    }

    try {
      const params = new URLSearchParams(window.location.search);
      const roomParam = params.get('room');
      if (roomParam && roomParam.trim()) {
        setSharedRoomIdFromUrl(roomParam.trim());
        setRequestedApp('family_room');
        setActiveView('apps');
      }
      const openParam = params.get('open');
      if (openParam === 'reminders') {
        setRemindersOpen(true);
      } else if (openParam === 'voice') {
        setVoiceCallOpen(true);
      } else if (openParam === 'khatabook') {
        setRequestedApp('khatabook');
        setActiveView('apps');
      } else if (openParam === 'chat') {
        setActiveView('chat');
      }

      // Handle Android PWA Share Target (?shared_title, ?shared_text, ?shared_url)
      const sharedTitle = params.get('shared_title')?.trim() || '';
      const sharedText = params.get('shared_text')?.trim() || '';
      const sharedUrl = params.get('shared_url')?.trim() || '';
      const combinedShare = [sharedTitle, sharedText, sharedUrl].filter(Boolean).join('\n');
      if (combinedShare) {
        const sharePrompt = sharedUrl
          ? `Is shared link/content ko Hindi/Hinglish me summarize & explain karo:\n\n${combinedShare}`
          : combinedShare;
        setActiveView('chat');
        setHeroCommandInput(sharePrompt);
        setInput(sharePrompt);
        try {
          window.history.replaceState({}, document.title, window.location.pathname);
        } catch {
          // ignore history errors
        }
      }

      const shareParam = params.get('share');
      if (shareParam && shareParam.trim()) {
        void fetch(`/api/share/chat/${encodeURIComponent(shareParam.trim())}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (data?.share) {
              setSharedChatViewer(data.share as SharedChatSnapshot);
            }
          })
          .catch(() => {
            // ignore share fetch errors
          });
      }

      const linkParam = params.get('link')?.trim();
      const runParam = params.get('run')?.trim();
      if (linkParam) {
        setActiveAppRunnerUrl(
          `${window.location.origin}/?link=${encodeURIComponent(linkParam)}`
        );
      } else if (runParam) {
        setActiveAppRunnerUrl(runParam);
      }
    } catch {
      // ignore URL errors
    }
  }, []);

  const handleShareMessage = async (msg: ChatMessage) => {
    if (!msg.content || sharingMsgId === msg.id) return;
    setSharingMsgId(msg.id);
    try {
      const idx = activeThread.messages.findIndex((m) => m.id === msg.id);
      const prevUser =
        idx > 0
          ? [...activeThread.messages.slice(0, idx)].reverse().find((m) => m.role === 'user')
          : undefined;
      const res = await fetch('/api/share/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: activeThread.title || 'INDIA Insight',
          question: prevUser?.content || '',
          answer: msg.content,
        }),
      });
      const data = await res.json();
      if (res.ok && data?.share) {
        setShareChatModalData(data.share as SharedChatSnapshot);
      }
    } catch {
      // ignore network error
    } finally {
      setSharingMsgId(null);
    }
  };

  const handleDismissWelcomeCard = () => {
    setWelcomeDismissed(true);
    try {
      window.localStorage.setItem('india_welcome_quickstart_dismissed_v1', '1');
    } catch {
      // ignore storage errors
    }
  };

  const handleRestoreWelcomeCard = () => {
    setWelcomeDismissed(false);
    try {
      window.localStorage.removeItem('india_welcome_quickstart_dismissed_v1');
    } catch {
      // ignore storage errors
    }
  };

  const [sharedAppId, setSharedAppId] = useState<string | null>(() => {
    try {
      const param = new URLSearchParams(window.location.search).get('app');
      return param ? param.trim() : null;
    } catch {
      return null;
    }
  });
  const [sharedAppData, setSharedAppData] = useState<DirectGeneratedApp | null>(null);
  const [sharedAppLoading, setSharedAppLoading] = useState<boolean>(Boolean(sharedAppId));
  const [sharedAppError, setSharedAppError] = useState<string | null>(null);

  const detectAdCreationRequest = (text: string): boolean =>
    /(video ad|ad studio|ad bana|ad banao|ad banwa|commercial bana|promo video|company ka ad|shop ka ad|dukaan ka ad|brand ad|advertisement)/i.test(
      text
    );

  const detectDirectAppBuildRequest = (text: string, mode: ChatMode): boolean => {
    if (mode === 'build_app') return true;
    if (mode !== 'chat') return false;
    if (detectAdCreationRequest(text)) return false;
    const trimmed = text.trim();
    if (!trimmed) return false;
    return /\b(koi\s+bhi\s+app|app\s+ban[ao]|app\s+bn[ao]|app\s+maker|app\s+builder|mini\s*app|web\s*app|calculator\s+ban[ao]|game\s+ban[ao]|timer\s+ban[ao]|tracker\s+ban[ao]|billing\s+app|quiz\s+app|build\s+(?:an?\s+)?(?:app|game|tool|calculator|tracker|dashboard)|create\s+(?:an?\s+)?(?:app|game|tool|calculator|tracker|dashboard)|make\s+(?:an?\s+)?(?:app|game|tool|calculator|tracker|dashboard))\b/i.test(
      trimmed
    );
  };

  const detectDirectMediaRequest = (text: string, mode: ChatMode): 'photo' | 'video' | null => {
    if (mode === 'photo') return 'photo';
    if (mode === 'video') return 'video';
    if (mode !== 'chat') return null;
    if (detectAdCreationRequest(text)) return null;
    if (detectDirectAppBuildRequest(text, mode)) return null;
    const trimmed = text.trim();
    if (!trimmed) return null;
    if (
      /\b(scan|read|analyze|upload|search|find|kahan)\b/i.test(trimmed) &&
      !/\b(banao|bana|bnana|banane|generate|genrate|create|make|draw)\b/i.test(trimmed)
    ) {
      return null;
    }
    if (
      /\b(video|mp4|reel|short|clip|animation|movie)\b.*\b(banao|bana\s*do|banado|banane|bnana|banwa|create|generate|genrate|make|chahiye|nikalo)\b|\b(banao|bana\s*do|banado|banane|bnana|create|generate|genrate|make)\b.*\b(video|mp4|reel|short|clip|animation|movie)\b|\b(video\s*file|direct\s*video)\b/i.test(
        trimmed
      )
    ) {
      return 'video';
    }
    if (
      /\b(photo|image|pic|picture|tasveer|wallpaper|poster|drawing|painting|illustration|art)\b.*\b(banao|bana\s*do|banado|banane|bnana|banwa|create|generate|genrate|make|draw|dikhao|chahiye)\b|\b(banao|bana\s*do|banado|banane|bnana|create|generate|genrate|make|draw)\b.*\b(photo|image|pic|picture|tasveer|wallpaper|poster|drawing|painting|illustration)\b/i.test(
        trimmed
      )
    ) {
      return 'photo';
    }
    return null;
  };

  const openAdStudioWithPrompt = (seed?: string) => {
    if (seed && seed.trim()) {
      setAdStudioSeedPrompt(seed.trim());
    }
    setRequestedApp('video_ad');
    setActiveView('apps');
  };

  const abortControllerRef = useRef<AbortController | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const speechRecRef = useRef<any>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const proSpeechRecRef = useRef<any>(null);
  const proRestartTimerRef = useRef<number | null>(null);
  const proAutoSubmitTimerRef = useRef<number | null>(null);
  const proVadIntervalRef = useRef<number | null>(null);
  const proMediaRecorderRef = useRef<MediaRecorder | null>(null);
  const proMicStreamRef = useRef<MediaStream | null>(null);
  const proAudioCtxRef = useRef<AudioContext | null>(null);
  const proActivatedAtRef = useRef<number>(0);
  const proFollowUpUntilRef = useRef<number>(0);
  const lastProSpokenMsgIdRef = useRef<string>('');
  const proSubmittingRef = useRef<boolean>(false);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) || threads[0],
    [threads, activeThreadId]
  );

  const activeViewRef = useRef(activeView);
  activeViewRef.current = activeView;
  const activeThreadRef = useRef(activeThread);
  activeThreadRef.current = activeThread;
  const heroModeRef = useRef(heroMode);
  heroModeRef.current = heroMode;
  const isStreamingRef = useRef(isStreaming);
  isStreamingRef.current = isStreaming;
  const playingMessageIdRef = useRef(playingMessageId);
  playingMessageIdRef.current = playingMessageId;
  const voiceCallOpenRef = useRef(voiceCallOpen);
  voiceCallOpenRef.current = voiceCallOpen;
  const proIndiaModeRef = useRef(proIndiaMode);
  proIndiaModeRef.current = proIndiaMode;
  const proPausedRef = useRef(proPaused);
  proPausedRef.current = proPaused;
  const proWakeOnlyRef = useRef(proWakeOnly);
  proWakeOnlyRef.current = proWakeOnly;
  const proAutoInterruptRef = useRef(proAutoInterrupt);
  proAutoInterruptRef.current = proAutoInterrupt;
  const normalAutoSendVoiceRef = useRef(normalAutoSendVoice);
  normalAutoSendVoiceRef.current = normalAutoSendVoice;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const hasBrowserSpeechRec = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const win = window as unknown as {
      SpeechRecognition?: new () => any;
      webkitSpeechRecognition?: new () => any;
    };
    return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
  }, []);

  const topProactiveNudge = useMemo(() => {
    const advice = buildProactiveAdvice(
      healthSnapshot,
      readTodayCalendarEvents(),
      readPendingIndiaTasks()
    );
    return advice[0] || null;
  }, [healthSnapshot, activeView]);

  const pendingReminderCount = useMemo(
    () => reminders.filter((r) => !r.completed).length,
    [reminders]
  );

  // Global Cmd/Ctrl + K Quick Finder shortcut + Pro India Space/Escape barge-in
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
        return;
      }
      if (proIndiaModeRef.current && playingMessageIdRef.current) {
        const tag = (e.target as HTMLElement | null)?.tagName || '';
        const isEditable = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
        if (e.key === 'Escape' || (e.code === 'Space' && !isEditable)) {
          e.preventDefault();
          handleInterruptAndListen();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Periodic local reminder alert ticker + Service Worker sync & notification action listener
  useEffect(() => {
    syncRemindersWithServiceWorker(reminders);
    const checkDue = () => {
      const due = getDueReminders(Date.now());
      if (due.length === 0) return;
      let latest = readReminders();
      for (const item of due) {
        latest = markReminderNotified(item.id, Date.now());
        if (isPermissionAllowed('notifications')) {
          void dispatchLocalNotification(item);
        }
      }
      setReminders(latest);
      setDueReminderAlert(due[0]);
    };
    checkDue();
    const interval = window.setInterval(checkDue, 20_000);

    const onRemindersExternal = () => {
      setReminders(readReminders());
    };
    window.addEventListener('india-reminders-updated', onRemindersExternal);

    const onSwMessage = (event: MessageEvent) => {
      const data = event.data as {
        type?: string;
        action?: 'done' | 'snooze';
        reminderId?: string;
        prompt?: string;
      } | null;
      if (!data) return;
      if (data.type !== 'REMINDER_NOTIFICATION_ACTION' || !data.reminderId) return;
      if (data.action === 'done') {
        const next = toggleCompleteReminder(data.reminderId);
        setReminders(next);
        setDueReminderAlert((prev) => (prev?.id === data.reminderId ? null : prev));
      } else if (data.action === 'snooze') {
        const next = snoozeReminder(data.reminderId, 15);
        setReminders(next);
        setDueReminderAlert((prev) => (prev?.id === data.reminderId ? null : prev));
      }
    };
    navigator.serviceWorker?.addEventListener('message', onSwMessage);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('india-reminders-updated', onRemindersExternal);
      navigator.serviceWorker?.removeEventListener('message', onSwMessage);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync dark mode, accent theme, and Elder Large-Font class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.setAttribute('data-accent', settings.accentTheme || 'ocean');
    if (settings.largeTextMode) {
      root.classList.add('india-large-text');
    } else {
      root.classList.remove('india-large-text');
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
      void offloadThreadMediaToIdb(threads);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [threads, isStreaming]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      if (input.trim() || heroCommandInput.trim() || attachments.length > 0) {
        savePendingComposerDraft({
          input,
          heroCommandInput,
          heroMode,
          activeThreadId,
        });
      } else {
        clearPendingComposerDraft();
      }
    }, 200);
    return () => window.clearTimeout(t);
  }, [input, heroCommandInput, heroMode, activeThreadId, attachments.length]);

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

  // Load / auto-synthesize today's daily feature on startup (skipped when Lock-in-Device zero-cloud lock is ON)
  useEffect(() => {
    if (settings.lockInDevice) return;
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
  }, [settings.lockInDevice]);

  // Reset in-memory threads cleanly if user wipes phone data from Swadeshi Lock-in-Device Vault
  useEffect(() => {
    const handleStorageWiped = () => {
      const fresh = createEmptyThread('chat');
      setThreads([fresh]);
      setActiveThreadId(fresh.id);
      setHealthSnapshot(safeReadHealthLog());
      setAiMemories(readMemories());
      setKnowledgeDocs(readKnowledgeDocs());
    };
    window.addEventListener('india-storage-wiped', handleStorageWiped);
    return () => window.removeEventListener('india-storage-wiped', handleStorageWiped);
  }, []);

  // Load shared mini-app if ?app=<id> is present in URL
  useEffect(() => {
    if (!sharedAppId) {
      setSharedAppData(null);
      setSharedAppLoading(false);
      setSharedAppError(null);
      return;
    }
    let cancelled = false;
    setSharedAppLoading(true);
    setSharedAppError(null);
    void fetchPublishedMiniApp(sharedAppId)
      .then((app) => {
        if (cancelled) return;
        if (app) {
          setSharedAppData(app);
        } else {
          setSharedAppError('Shared app link invalid hai ya remove kar diya gaya hai.');
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setSharedAppError(err instanceof Error ? err.message : 'Shared app load nahi ho paaya.');
      })
      .finally(() => {
        if (!cancelled) setSharedAppLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sharedAppId]);

  const applyRestoredLocalStoresToState = () => {
    setSettings(safeReadSettings());
    setThreads(safeReadThreads());
    setHealthSnapshot(safeReadHealthLog());
    setReminders(readReminders());
    setPinConfig(readPinLockConfig());
    setStreakState(readStreakState());
    try {
      window.dispatchEvent(new CustomEvent('india-khata-updated'));
    } catch {
      // ignore
    }
  };

  // Subscribe to Firebase Authentication & auto-sync Memory/Knowledge + multi-device Vault stores
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      if (user && user.emailVerified && !settings.lockInDevice) {
        void (async () => {
          try {
            await ensureUserProfileDoc(user, {
              language: settings.language,
              savedCity: settings.savedCity,
            });
            const synced = await syncUserStoresFromFirestore(false);
            setAiMemories(synced.memories);
            setKnowledgeDocs(synced.knowledgeDocs);
            const pulled = await runAutoCloudPull(false);
            if (pulled.restoredCount > 0) {
              applyRestoredLocalStoresToState();
            }
            if (pulled.syncedAt) {
              setLastAutoSyncAt(pulled.syncedAt);
            }
          } catch {
            // Firestore errors are logged internally; keep local state functional
          }
        })();
      }
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.lockInDevice, settings.language, settings.savedCity]);

  // Automatic debounced background multi-device Cloud Sync whenever core stores change
  useEffect(() => {
    if (!currentUser?.emailVerified || settings.lockInDevice || isStreaming) return;
    let cancelled = false;
    let pushTimer: number | null = window.setTimeout(() => {
      void runAutoCloudPush(false).then((res) => {
        if (!cancelled && res.ok && res.syncedAt) {
          setLastAutoSyncAt(res.syncedAt);
        }
      });
    }, 10_000);

    const scheduleFastPush = () => {
      if (pushTimer) window.clearTimeout(pushTimer);
      pushTimer = window.setTimeout(() => {
        void runAutoCloudPush(false).then((res) => {
          if (!cancelled && res.ok && res.syncedAt) {
            setLastAutoSyncAt(res.syncedAt);
          }
        });
      }, 3_500);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void runAutoCloudPush(false).then((res) => {
          if (!cancelled && res.ok && res.syncedAt) {
            setLastAutoSyncAt(res.syncedAt);
          }
        });
      }
    };

    window.addEventListener('india-agent-updated', scheduleFastPush);
    window.addEventListener('india-khata-updated', scheduleFastPush);
    window.addEventListener('india-reminders-updated', scheduleFastPush);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      cancelled = true;
      if (pushTimer) window.clearTimeout(pushTimer);
      window.removeEventListener('india-agent-updated', scheduleFastPush);
      window.removeEventListener('india-khata-updated', scheduleFastPush);
      window.removeEventListener('india-reminders-updated', scheduleFastPush);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [
    currentUser?.emailVerified,
    currentUser?.uid,
    settings.lockInDevice,
    isStreaming,
    threads,
    settings,
    reminders,
    pinConfig,
    streakState,
  ]);

  const handleSignInGoogle = async () => {
    if (settings.lockInDevice) {
      setAuthNotice({
        type: 'err',
        text: 'Lock-in-Device (0-Cloud) ON hai. INDIA (Intelligent Network Digital Indian Assistance) Cloud Sign-In ke liye isko OFF karein.',
      });
      return;
    }
    setAuthBusy(true);
    setAuthNotice(null);
    try {
      const user = await signInWithGoogle();
      await ensureUserProfileDoc(user, {
        language: settings.language,
        savedCity: settings.savedCity,
      });
      const synced = await syncUserStoresFromFirestore(false);
      setAiMemories(synced.memories);
      setKnowledgeDocs(synced.knowledgeDocs);
      const pulled = await runAutoCloudPull(false);
      if (pulled.restoredCount > 0) {
        applyRestoredLocalStoresToState();
      }
      if (pulled.syncedAt) {
        setLastAutoSyncAt(pulled.syncedAt);
      }
      setAuthNotice({
        type: 'ok',
        text: `Signed in as ${user.displayName || user.email || 'INDIA User'} · Auto Cloud Sync active.`,
      });
    } catch (err) {
      setAuthNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'INDIA (Intelligent Network Digital Indian Assistance) Cloud Sign-In failed or popup blocked.',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    setAuthNotice(null);
    try {
      await signOutUser();
      setAuthNotice({ type: 'ok', text: 'Signed out. Local device data surakshit hai.' });
    } catch (err) {
      setAuthNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Sign-Out failed.',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleFirestoreVaultPush = async () => {
    if (settings.lockInDevice || !currentUser || syncBusy) return;
    setSyncBusy(true);
    setAuthNotice(null);
    try {
      const pushRes = await runAutoCloudPush(settings.lockInDevice);
      if (pushRes.syncedAt) setLastAutoSyncAt(pushRes.syncedAt);
      const synced = await syncUserStoresFromFirestore(settings.lockInDevice);
      setAiMemories(synced.memories);
      setKnowledgeDocs(synced.knowledgeDocs);
      setAuthNotice({
        type: 'ok',
        text: `Cloud Sync complete (${pushRes.storeCount} stores saved across devices).`,
      });
    } catch (err) {
      setAuthNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Firestore Vault Sync failed.',
      });
    } finally {
      setSyncBusy(false);
    }
  };

  const handleFirestoreVaultPull = async () => {
    if (settings.lockInDevice || !currentUser || syncBusy) return;
    setSyncBusy(true);
    setAuthNotice(null);
    try {
      const pulled = await runAutoCloudPull(settings.lockInDevice);
      if (pulled.restoredCount > 0) {
        applyRestoredLocalStoresToState();
      }
      if (pulled.syncedAt) setLastAutoSyncAt(pulled.syncedAt);
      const synced = await syncUserStoresFromFirestore(settings.lockInDevice);
      setAiMemories(synced.memories);
      setKnowledgeDocs(synced.knowledgeDocs);
      setAuthNotice({
        type: 'ok',
        text: pulled.restoredCount > 0
          ? `Restored ${pulled.restoredCount} stores & ${synced.memories.length} memories from INDIA Cloud.`
          : `Synced ${synced.memories.length} memories & ${synced.knowledgeDocs.length} docs from INDIA Cloud.`,
      });
    } catch (err) {
      setAuthNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Firestore Restore failed.',
      });
    } finally {
      setSyncBusy(false);
    }
  };

  // Auto-scroll chat only when a conversation has messages; keep Home screen pinned at top
  useEffect(() => {
    if (activeView !== 'chat') return;
    if (!activeThread || activeThread.messages.length === 0) {
      if (messagesContainerRef.current) {
        messagesContainerRef.current.scrollTop = 0;
      }
      return;
    }
    messagesEndRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth' });
  }, [activeView, activeThread?.id, activeThread?.messages.length, isStreaming]);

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

  const openHomeScreen = () => {
    stopAnyPlayingSpeech();
    if (isStreaming) {
      abortControllerRef.current?.abort();
      setIsStreaming(false);
    }
    const existingEmpty = threads.find((t) => t.messages.length === 0);
    if (existingEmpty) {
      setActiveThreadId(existingEmpty.id);
    } else {
      const fresh = createEmptyThread('chat');
      setThreads((prev) => [fresh, ...prev]);
      setActiveThreadId(fresh.id);
    }
    setActiveView('chat');
    setRequestedApp(null);
    setRequestedAppCategory(null);
    setSidebarOpen(false);
    setCanvasArtifact(null);
    window.requestAnimationFrame(() => {
      if (messagesContainerRef.current) {
        messagesContainerRef.current.scrollTop = 0;
      }
    });
  };

  const handleNewChat = (mode: ChatMode = 'chat') => {
    stopAnyPlayingSpeech();
    if (isStreaming) {
      abortControllerRef.current?.abort();
      setIsStreaming(false);
    }
    const existingEmpty = threads.find((t) => t.messages.length === 0);
    if (existingEmpty) {
      setThreads((prev) =>
        prev.map((t) => (t.id === existingEmpty.id ? { ...t, mode } : t))
      );
      setActiveThreadId(existingEmpty.id);
    } else {
      const fresh = createEmptyThread(mode);
      setThreads((prev) => [fresh, ...prev]);
      setActiveThreadId(fresh.id);
    }
    setActiveView('chat');
    setSidebarOpen(false);
    setCanvasArtifact(null);
    window.requestAnimationFrame(() => {
      if (messagesContainerRef.current) {
        messagesContainerRef.current.scrollTop = 0;
      }
    });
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
    if (!isPermissionAllowed('location') || !navigator.geolocation) return null;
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

  const sendMessage = async (
    overridePrompt?: string,
    overrideMode?: ChatMode,
    options?: { forceCompare?: boolean }
  ) => {
    const promptText = (overridePrompt ?? input).trim();
    if ((!promptText && attachments.length === 0) || isStreaming) return;

    if (detectAdCreationRequest(promptText)) {
      setAdStudioSeedPrompt(promptText);
    }

    const chosenMode = overrideMode || activeThread.mode;
    const directMediaKind = detectDirectMediaRequest(promptText, chosenMode);
    const isAppBuild = !directMediaKind && detectDirectAppBuildRequest(promptText, chosenMode);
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

    const netProfile = detectNetworkProfile(settings.bandwidthMode);
    const isDeviceLocked = settings.lockInDevice === true;

    // 0A. Universal App Link Runner ("ye app chalao <url>" or pasted standalone app URL)
    const runTargetUrl =
      attachments.length === 0 && chosenMode === 'chat'
        ? detectRunAppLinkIntent(promptText)
        : null;
    if (runTargetUrl) {
      const isInternalIndiaLink = /[?&](?:app|link)=/i.test(runTargetUrl);
      const replyText =
        isDeviceLocked && !isInternalIndiaLink
          ? 'Swadeshi Lock-in-Device (0 KB Cloud) ON hai, isliye external web app URL load nahi kiya gaya. External app chalane ke liye Lock-in-Device OFF karein.'
          : `INDIA App Runner Stage me launch ho raha hai:\n\n\`${runTargetUrl}\``;
      updateActiveThread((t) => ({
        ...t,
        mode: chosenMode,
        title: nextTitle,
        updatedAt: Date.now(),
        messages: [
          ...t.messages,
          userMsg,
          {
            id: assistantMsgId,
            role: 'assistant',
            content: replyText,
            timestamp: Date.now(),
            recoveryNote: 'Universal App Runner Stage',
          },
        ],
      }));
      if (!(isDeviceLocked && !isInternalIndiaLink)) {
        setActiveAppRunnerUrl(runTargetUrl);
      }
      if (!overridePrompt) {
        setInput('');
        setAttachments([]);
        clearPendingComposerDraft();
        void clearPendingAttachmentsFromIdb();
        if (textareaRef.current) {
          textareaRef.current.style.height = 'auto';
        }
      }
      return;
    }

    // 0B. Universal Link Maker ("iska link bana do" / "make link for ...")
    const makeLinkTarget =
      attachments.length === 0 && chosenMode === 'chat'
        ? detectMakeLinkIntent(promptText)
        : null;
    if (makeLinkTarget !== null) {
      if (isDeviceLocked || netProfile.profile === 'offline') {
        updateActiveThread((t) => ({
          ...t,
          mode: chosenMode,
          title: nextTitle,
          updatedAt: Date.now(),
          messages: [
            ...t.messages,
            userMsg,
            {
              id: assistantMsgId,
              role: 'assistant',
              content:
                'Universal Share Link banane ke liye internet connection aur Fast Auto mode zaroori hai (taaki koi bhi friend aapke link se ise khol sake).',
              timestamp: Date.now(),
              recoveryNote: 'Universal Link Maker',
            },
          ],
        }));
      } else {
        const lastAssistant = [...activeThread.messages]
          .reverse()
          .find((m) => m.role === 'assistant');

        if (!makeLinkTarget && !lastAssistant) {
          updateActiveThread((t) => ({
            ...t,
            mode: chosenMode,
            title: nextTitle,
            updatedAt: Date.now(),
            messages: [
              ...t.messages,
              userMsg,
              {
                id: assistantMsgId,
                role: 'assistant',
                content:
                  'Universal Link & QR Studio khol diya hai — wahan Text, Photo, Video, Note, Location ya Mini-App ka link 1-tap me bana sakte hain.',
                timestamp: Date.now(),
                recoveryNote: 'Universal Link Studio',
              },
            ],
          }));
          setRequestedApp('link_maker');
          setActiveView('apps');
        } else {
          updateActiveThread((t) => ({
            ...t,
            mode: chosenMode,
            title: nextTitle,
            updatedAt: Date.now(),
            messages: [
              ...t.messages,
              userMsg,
              {
                id: assistantMsgId,
                role: 'assistant',
                content: 'Universal share link banaya ja raha hai...',
                timestamp: Date.now(),
              },
            ],
          }));
          if (!overridePrompt) {
            setInput('');
            setAttachments([]);
            clearPendingComposerDraft();
            if (textareaRef.current) {
              textareaRef.current.style.height = 'auto';
            }
          }
          try {
            let created: { shareUrl: string };
            if (makeLinkTarget) {
              const isExternalUrl = /^https?:\/\//i.test(makeLinkTarget);
              created = await createUniversalShareLink({
                kind: isExternalUrl ? 'url' : 'text',
                title: makeLinkTarget.slice(0, 72),
                payload: isExternalUrl
                  ? { url: makeLinkTarget }
                  : { text: makeLinkTarget },
              });
            } else if (lastAssistant?.generatedApp?.html) {
              created = await createUniversalShareLink({
                kind: 'mini_app',
                title: lastAssistant.generatedApp.title,
                description: lastAssistant.generatedApp.tagline,
                payload: { html: lastAssistant.generatedApp.html },
              });
            } else if (lastAssistant?.generatedMedia?.kind === 'photo') {
              const p = lastAssistant.generatedMedia.photo;
              created = await createUniversalShareLink({
                kind: 'photo',
                title: p.title || 'INDIA Photo',
                description: p.caption,
                payload: {
                  dataUrl: p.realPhotoDataUrl || undefined,
                  text: p.prompt,
                },
              });
            } else if (lastAssistant?.generatedMedia?.kind === 'video') {
              const v = lastAssistant.generatedMedia.video;
              created = await createUniversalShareLink({
                kind: 'video',
                title: v.title || 'INDIA Video',
                description: v.voiceoverText,
                payload: {
                  url: v.mp4Url || undefined,
                  mimeType: v.mimeType || 'video/mp4',
                  text: v.voiceoverText,
                },
              });
            } else {
              created = await createUniversalShareLink({
                kind: 'chat',
                title: (activeThread.title || 'INDIA Shared Insight').slice(0, 72),
                payload: { text: lastAssistant?.content || promptText },
              });
            }
            try {
              await navigator.clipboard.writeText(created.shareUrl);
            } catch {
              // ignore clipboard errors
            }
            updateActiveThread((t) => ({
              ...t,
              messages: t.messages.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      content: `Aapka Universal Share Link taiyar hai (aur clipboard me copy ho gaya):\n\n[${created.shareUrl}](${created.shareUrl})\n\n\`${created.shareUrl}\``,
                      recoveryNote: 'Universal Link Created',
                    }
                  : m
              ),
            }));
          } catch (err) {
            updateActiveThread((t) => ({
              ...t,
              messages: t.messages.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      content: `Link banane me dikkat aayi: ${err instanceof Error ? err.message : 'Unknown error'}`,
                    }
                  : m
              ),
            }));
          }
          return;
        }
      }
      if (!overridePrompt) {
        setInput('');
        setAttachments([]);
        clearPendingComposerDraft();
        void clearPendingAttachmentsFromIdb();
        if (textareaRef.current) {
          textareaRef.current.style.height = 'auto';
        }
      }
      return;
    }

    if (isDeviceLocked || netProfile.profile === 'edge') {
      if (directMediaKind || isAppBuild) {
        updateActiveThread((t) => ({
          ...t,
          mode: chosenMode,
          title: nextTitle,
          updatedAt: Date.now(),
          messages: [
            ...t.messages,
            userMsg,
            {
              id: assistantMsgId,
              role: 'assistant',
              content: isDeviceLocked
                ? isAppBuild
                  ? 'Swadeshi Lock-in-Device (0 KB Cloud) ON hai, isliye AI App Builder paused hai. Turant naya interactive app banane ke liye composer bar me "Locked in Device" ko OFF karein.'
                  : 'Swadeshi Lock-in-Device (0 KB Cloud) ON hai, isliye online Photo/Video generation paused hai. Turant direct photo ya video banane ke liye composer bar me "Locked in Device" ko OFF karein.'
                : isAppBuild
                ? 'On-Device Edge AI (0 Cloud) mode ON hai. Naya app banane ke liye network mode ko "Fast Auto" par switch karein.'
                : 'On-Device Edge AI (0 Cloud) mode ON hai. Direct HD Photo/Video banane ke liye network mode ko "Fast Auto" par switch karein.',
              timestamp: Date.now(),
              recoveryNote: isDeviceLocked ? 'Locked in Device · Cloud Builder Paused' : 'Edge Mode · Cloud Builder Paused',
            },
          ],
        }));
      } else if (attachments.length === 0 && isActionCommand(promptText, chosenMode)) {
        const localPlan = executeLocalDeviceAction(parseAutonomousActionLocally(promptText));
        updateActiveThread((t) => ({
          ...t,
          mode: chosenMode,
          title: nextTitle,
          updatedAt: Date.now(),
          messages: [
            ...t.messages,
            userMsg,
            {
              id: assistantMsgId,
              role: 'assistant',
              content: localPlan.apnapanReply,
              actionPlan: localPlan,
              timestamp: Date.now(),
              recoveryNote: isDeviceLocked
                ? 'Locked in Device · Autonomous Local Execution (0 KB Cloud Upload)'
                : 'Edge AI Local Execution (0ms)',
            },
          ],
        }));
      } else {
        const solved = solveEdgePrivateQuery(promptText, threads);
        const lockedSuffix =
          isDeviceLocked && attachments.length > 0
            ? '\n\n*Note: Attached files were kept strictly on your phone (0 KB uploaded because Lock-in-Device is ON).*'
            : '';
        updateActiveThread((t) => ({
          ...t,
          mode: chosenMode,
          title: nextTitle,
          updatedAt: Date.now(),
          messages: [
            ...t.messages,
            userMsg,
            {
              id: assistantMsgId,
              role: 'assistant',
              content: `${solved.answer}${lockedSuffix}`,
              timestamp: Date.now(),
              recoveryNote: isDeviceLocked
                ? `Locked in Device · ${solved.title} (0 KB Cloud Upload)`
                : solved.title,
            },
          ],
        }));
      }
      if (!overridePrompt) {
        setInput('');
        setAttachments([]);
        clearPendingComposerDraft();
        void clearPendingAttachmentsFromIdb();
        if (textareaRef.current) {
          textareaRef.current.style.height = 'auto';
        }
      }
      return;
    }

    if (netProfile.profile === 'offline' && attachments.length === 0) {
      if (directMediaKind || isAppBuild) {
        updateActiveThread((t) => ({
          ...t,
          mode: chosenMode,
          title: nextTitle,
          updatedAt: Date.now(),
          messages: [
            ...t.messages,
            userMsg,
            {
              id: assistantMsgId,
              role: 'assistant',
              content: isAppBuild
                ? 'Zero-Internet Offline mode ON hai. Naya interactive app banane ke liye composer bar se "Fast Auto" chunein aur internet connect karein.'
                : 'Zero-Internet Offline mode ON hai. Direct AI Photo/Video banane ke liye composer bar se "Fast Auto" chunein aur internet connect karein.',
              timestamp: Date.now(),
              recoveryNote: 'Offline Mode · Cloud Builder Requires Connection',
            },
          ],
        }));
      } else if (isActionCommand(promptText, chosenMode)) {
        const localPlan = executeLocalDeviceAction(parseAutonomousActionLocally(promptText));
        updateActiveThread((t) => ({
          ...t,
          mode: chosenMode,
          title: nextTitle,
          updatedAt: Date.now(),
          messages: [
            ...t.messages,
            userMsg,
            {
              id: assistantMsgId,
              role: 'assistant',
              content: localPlan.apnapanReply,
              actionPlan: localPlan,
              timestamp: Date.now(),
              recoveryNote: 'Offline-First Autonomous Engine (0 KB Network)',
            },
          ],
        }));
      } else {
        const solved = solveOfflineQuery(promptText, threads);
        updateActiveThread((t) => ({
          ...t,
          mode: chosenMode,
          title: nextTitle,
          updatedAt: Date.now(),
          messages: [
            ...t.messages,
            userMsg,
            {
              id: assistantMsgId,
              role: 'assistant',
              content: solved.answer,
              timestamp: Date.now(),
              recoveryNote: `${solved.title} (0 KB Offline Engine)`,
            },
          ],
        }));
      }
      if (!overridePrompt) {
        setInput('');
        setAttachments([]);
        clearPendingComposerDraft();
        void clearPendingAttachmentsFromIdb();
        if (textareaRef.current) {
          textareaRef.current.style.height = 'auto';
        }
      }
      return;
    }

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
      clearPendingComposerDraft();
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
    }

    setIsStreaming(true);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      // 3-Style Answer Compare Arena right inside Chat
      const useCompare = options?.forceCompare ?? compareMode;
      if (attachments.length === 0 && useCompare && chosenMode === 'chat') {
        const cmp = await resilientJsonFetch<{ fast: string; desi: string; deep: string }>(
          '/api/features/compare',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt: promptText, language: settings.language }),
          },
          1,
          35000
        );
        updateActiveThread((t) => ({
          ...t,
          messages: t.messages.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content: '3-Style Compare Arena ready — neeche apna pasandida style chunein:',
                  compareResults: { fast: cmp.fast, desi: cmp.desi, deep: cmp.deep },
                  recoveryNote: '3-Style Answer Compare Arena',
                }
              : m
          ),
        }));
        setStreakState(recordStreakAction('compare_arena'));
        return;
      }

      // Direct Image & Video Generation right inside Chat
      if (attachments.length === 0 && directMediaKind === 'photo') {
        const photoData = await resilientJsonFetch<
          Omit<DirectGeneratedPhoto, 'prompt' | 'aspectRatio'>
        >(
          '/api/media/text-to-photo',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              prompt: promptText,
              style: 'realistic',
              aspectRatio: '1:1',
            }),
          },
          1,
          25000
        );
        updateActiveThread((t) => ({
          ...t,
          messages: t.messages.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content: photoData.caption || `Aapki HD photo "${photoData.title}" taiyaar hai!`,
                  generatedMedia: {
                    kind: 'photo',
                    photo: {
                      ...photoData,
                      prompt: promptText,
                      aspectRatio: '1:1',
                    },
                  },
                  recoveryNote: 'Direct Photo Generator · HD PNG Ready',
                }
              : m
          ),
        }));
        return;
      }

      if (attachments.length === 0 && directMediaKind === 'video') {
        const requestedDurationSec = parseRequestedVideoDurationSec(promptText, 12);
        const durationLabel = formatVideoDurationLabel(requestedDurationSec);
        const videoData = await resilientJsonFetch<
          Omit<DirectGeneratedVideo, 'prompt' | 'aspectRatio'>
        >(
          '/api/media/text-to-video',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              prompt: promptText,
              durationSec: requestedDurationSec,
              aspectRatio: '16:9',
              language: settings.language,
              voiceName: settings.voice,
              renderMp4: true,
            }),
          },
          0,
          requestedDurationSec > 45 ? 120000 : 75000
        );
        updateActiveThread((t) => ({
          ...t,
          messages: t.messages.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content:
                    videoData.voiceoverText ||
                    `Aapki ${durationLabel} direct MP4 video file "${videoData.title}" taiyaar hai!`,
                  generatedMedia: {
                    kind: 'video',
                    video: {
                      ...videoData,
                      prompt: promptText,
                      aspectRatio: '16:9',
                      autoExportVideo: !videoData.mp4Url && requestedDurationSec <= 45,
                    },
                  },
                  recoveryNote: videoData.mp4Url
                    ? `Direct MP4 Video (${durationLabel}) · H.264 File Ready`
                    : `Direct HD Video (${durationLabel}) Ready`,
                }
              : m
          ),
        }));
        return;
      }

      // Direct Interactive App Builder right inside Chat
      if (attachments.length === 0 && isAppBuild) {
        const useDeepArchitect = settings.reasoningDepth !== 'instant';
        const appData = await resilientJsonFetch<{
          title: string;
          tagline: string;
          category: string;
          summary?: string;
          keyFeatures?: string[];
          html: string;
        }>(
          '/api/apps/build-mini-app',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              prompt: promptText,
              language: settings.language,
              architectMode: useDeepArchitect ? 'deep' : 'fast',
            }),
          },
          1,
          90000
        );

        const generatedApp: DirectGeneratedApp = {
          id: `built-${Date.now()}`,
          title: appData.title || 'INDIA Mini App',
          tagline: appData.tagline || 'Interactive custom app built inside INDIA',
          category: appData.category || 'Utility',
          summary: appData.summary,
          keyFeatures: Array.isArray(appData.keyFeatures) ? appData.keyFeatures : undefined,
          html: appData.html,
          prompt: promptText,
          createdAt: Date.now(),
        };

        const summaryText = appData.summary
          ? `${appData.summary}\n\n`
          : '';

        updateActiveThread((t) => ({
          ...t,
          messages: t.messages.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content: `${summaryText}Aapka interactive app **${generatedApp.title}** ban kar taiyaar hai! Niche turant chala kar use karein, Save karein, ya **Open in Studio** dabakar code/preview edit karein.`,
                  generatedApp,
                  recoveryNote: useDeepArchitect
                    ? 'INDIA App Studio Pro (XHIGH) · Live Interactive App Ready'
                    : 'INDIA App Studio · Live Interactive App Ready',
                }
              : m
          ),
        }));
        return;
      }

      // Digital Action Agent ("The Doer"): shift from passive search links to actual task completion
      if (attachments.length === 0 && isActionCommand(promptText, chosenMode)) {
        const vault = readCitizenVault();
        let rawPlan: ActionPlanPayload;
        try {
          rawPlan = await resilientJsonFetch<ActionPlanPayload>(
            '/api/agent/execute',
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                instruction: promptText,
                profileSummary: {
                  fullName: vault.fullName,
                  city: vault.city || settings.savedCity,
                  state: vault.state,
                  mobile: vault.mobile,
                },
                language: settings.language,
                dialectTone: settings.dialectTone,
                culturalVibe: settings.culturalVibe,
              }),
            },
            1,
            25000
          );
        } catch {
          rawPlan = parseAutonomousActionLocally(promptText);
        }
        const executedPlan = executeLocalDeviceAction(rawPlan);
        updateActiveThread((t) => ({
          ...t,
          messages: t.messages.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content: executedPlan.apnapanReply || 'Kaam ready kar diya hai!',
                  actionPlan: executedPlan,
                  recoveryNote: executedPlan.executedLocally
                    ? 'Action completed automatically on your device'
                    : 'Autonomous Agent Execution Ready',
                }
              : m
          ),
        }));
        return;
      }

      const location = await getLocationIfNeeded(chosenMode);
      const effectiveDepth: ReasoningDepth =
        chosenMode === 'research' ? 'deep' : netProfile.profile === 'lite' ? 'instant' : settings.reasoningDepth;

      const sortedMemories = [...aiMemories].sort((a, b) => Number(b.pinned) - Number(a.pinned));
      const userMemoriesPayload = sortedMemories.slice(0, 15).map((m) => m.fact);
      const knowledgeContextPayload =
        useKnowledgeVaultInChat && knowledgeDocs.length > 0
          ? queryKnowledgeVault(promptText, knowledgeDocs, 3500)
          : [];

      const resolvedMessagesPayload = await Promise.all(
        historyForRequest.map(async (m) => {
          if (!m.attachments || m.attachments.length === 0) {
            return { role: m.role, content: m.content, attachments: undefined };
          }
          const resolvedAtts = await Promise.all(
            m.attachments.map(async (a) => {
              const resolved = await resolvePendingAttachmentData(a);
              if (resolved.data && resolved.data !== '__idb_blob__' && resolved.id) {
                void saveMediaToIdb(`att:${resolved.id}`, resolved.data, resolved.mimeType, resolved.name);
              }
              return {
                mimeType: resolved.mimeType,
                data: resolved.data,
                name: resolved.name,
              };
            })
          );
          return {
            role: m.role,
            content: m.content,
            attachments: resolvedAtts,
          };
        })
      );
      if (attachments.length === 0) {
        void clearPendingAttachmentsFromIdb();
      }

      let streamedAssistantReply = '';

      await streamSSE(
        '/api/chat/stream',
        {
          messages: resolvedMessagesPayload,
          mode: chosenMode,
          reasoningDepth: effectiveDepth,
          webSearch: webSearchEnabled || chosenMode === 'search' || chosenMode === 'research',
          location,
          language: settings.language,
          dialectTone: settings.dialectTone,
          culturalVibe: settings.culturalVibe,
          lowBandwidth: netProfile.profile === 'lite',
          city: settings.savedCity || '',
          userMemories: userMemoriesPayload,
          knowledgeContext: knowledgeContextPayload,
          customSystemPrompt: activeExpert?.systemPrompt || '',
        },
        {
          onChunk: (chunkText) => {
            streamedAssistantReply += chunkText;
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

      // Save verified Q&A into local Offline Learned Brain for instant offline recall later
      if (!settings.lockInDevice && streamedAssistantReply.trim().length > 15) {
        saveOfflineLearnedQa(promptText, streamedAssistantReply);
      }

      // Background auto-memory extraction when user shares durable personal preferences/facts
      if (
        !settings.lockInDevice &&
        streamedAssistantReply.trim().length > 0 &&
        /\b(yaad\s*rakh|remember|mera\s+naam|my\s+name|i\s+prefer|mujhe\s+pasand|my\s+goal|note\s+kar|i\s+live\s+in|i\s+work\s+as|mera\s+kaam)\b/i.test(
          promptText
        )
      ) {
        void fetch('/api/memory/extract', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userText: promptText,
            assistantText: streamedAssistantReply.slice(0, 600),
          }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .then(async (data: { memories?: string[] } | null) => {
            if (!data?.memories?.length) return;
            for (const fact of data.memories.slice(0, 2)) {
              await addMemory(
                { fact, category: 'context', pinned: false },
                { lockInDevice: settings.lockInDevice }
              );
            }
            setAiMemories(readMemories());
          })
          .catch(() => {
            // ignore silent memory extraction failures
          });
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        const offlineFallback = solveOfflineQuery(promptText, threads);
        const msg = err instanceof Error ? err.message : 'Connection interrupted';
        setHealLogs(
          appendHealLog({
            id: `heal-${Date.now()}`,
            timestamp: Date.now(),
            source: 'Network Stream',
            errorMessage: msg,
            actionTaken: offlineFallback.handled
              ? 'Solved seamlessly via local Offline Engine.'
              : 'Preserved user prompt and offered one-tap retry.',
            resolved: true,
          })
        );
        updateActiveThread((t) => ({
          ...t,
          messages: t.messages.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  error: offlineFallback.handled ? undefined : msg,
                  recoveryNote: offlineFallback.handled ? `${offlineFallback.title} (Offline Fallback)` : undefined,
                  content: m.content || offlineFallback.answer,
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

  const attachFiles = async (files: File[]) => {
    if (files.length === 0) return;
    if (!isPermissionAllowed('gallery') && !isPermissionAllowed('camera')) {
      setVoiceFeedback({
        type: 'error',
        message: 'Gallery/Files permission Profile me band hai. Profile me jaakar ON karein.',
      });
      return;
    }
    const newItems: AttachmentItem[] = [];
    for (const file of files.slice(0, 4)) {
      if (file.size > 24 * 1024 * 1024) {
        setVoiceFeedback({
          type: 'error',
          message: `"${file.name}" 24MB se bada hai — chhota video ya photo chunein.`,
        });
        continue;
      }
      try {
        const id = `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const isImage = file.type.startsWith('image/');
        const isVideo = file.type.startsWith('video/');

        if (isImage) {
          const compressed = await compressPickedImageFile(file);
          const item: AttachmentItem = {
            id,
            name: file.name,
            mimeType: compressed.mimeType,
            data: compressed.data,
            previewUrl: compressed.previewUrl,
          };
          await savePendingAttachmentToIdb(item);
          newItems.push(item);
        } else if (isVideo || file.size > 1_500_000) {
          // Store native Blob in IndexedDB so React state doesn't spike RAM with 24MB base64 strings
          const previewUrl = isVideo ? URL.createObjectURL(file) : undefined;
          const item: AttachmentItem = {
            id,
            name: file.name,
            mimeType: file.type || 'application/octet-stream',
            data: '__idb_blob__',
            previewUrl,
          };
          await savePendingAttachmentToIdb(item, file);
          newItems.push(item);
        } else {
          const base64 = await fileToBase64(file);
          const item: AttachmentItem = {
            id,
            name: file.name,
            mimeType: file.type || 'application/octet-stream',
            data: base64,
          };
          await savePendingAttachmentToIdb(item);
          newItems.push(item);
        }
      } catch {
        setVoiceFeedback({
          type: 'error',
          message: `"${file.name}" load nahi ho paya — kripya dubara chunein.`,
        });
      }
    }
    if (newItems.length > 0) {
      setAttachments((prev) => [...prev, ...newItems].slice(0, 4));
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    await attachFiles(files);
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
          if (activeThreadRef.current.messages.length === 0) {
            setHeroCommandInput(combined);
          } else {
            setInput(combined);
          }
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
        const spoken = finalTranscript.trim();
        if (spoken) {
          setVoiceFeedback(null);
          if (normalAutoSendVoiceRef.current && !proIndiaModeRef.current && !isStreamingRef.current) {
            const onHome = activeThreadRef.current.messages.length === 0;
            if (onHome) {
              setHeroCommandInput('');
              void sendMessage(spoken, heroModeRef.current);
            } else {
              setInput('');
              void sendMessage(spoken, activeThreadRef.current.mode);
            }
          }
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

    if (!isPermissionAllowed('microphone')) {
      setVoiceFeedback({
        type: 'error',
        message: 'Microphone permission Profile me band hai. Profile me jaakar Microphone ON karein.',
      });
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
            if (proIndiaModeRef.current) {
              executeProIndiaCommand(transcribed);
            } else if (activeThreadRef.current.messages.length === 0) {
              setHeroCommandInput((prev) => (prev ? `${prev} ${transcribed}` : transcribed));
            } else {
              setInput((prev) => (prev ? `${prev} ${transcribed}` : transcribed));
            }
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

  const stopAnyPlayingSpeech = () => {
    try {
      audioPlayerRef.current?.pause();
    } catch {
      // ignore
    }
    audioPlayerRef.current = null;
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // ignore
    }
    setPlayingMessageId(null);
  };

  const handleSpeakMessage = async (msg: ChatMessage, onFinished?: () => void) => {
    if (playingMessageId === msg.id && !onFinished) {
      stopAnyPlayingSpeech();
      return;
    }

    const rawSpeechSource = msg.compareResults
      ? `3x Compare result. Number 1, Seedha aur Fast: ${msg.compareResults.fast}. Number 2, Desi Simple Example: ${msg.compareResults.desi}. Number 3, Deep Pro Analysis: ${msg.compareResults.deep}`
      : msg.content;

    if (!rawSpeechSource.trim()) {
      onFinished?.();
      return;
    }

    stopAnyPlayingSpeech();
    setPlayingMessageId(msg.id);

    const cleanSpeechText = sanitizeForVoiceTTS(rawSpeechSource, 2400);

    if (!cleanSpeechText) {
      setPlayingMessageId(null);
      onFinished?.();
      return;
    }

    const finishSpeech = () => {
      setPlayingMessageId(null);
      onFinished?.();
    };

    const speakWithDeviceTts = (): boolean => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const utterance = new SpeechSynthesisUtterance(cleanSpeechText.slice(0, 1800));
          const hasDevanagari = /[\u0900-\u097F]/.test(cleanSpeechText);
          utterance.lang = hasDevanagari ? 'hi-IN' : 'en-IN';
          const voices = window.speechSynthesis.getVoices?.() || [];
          const preferredVoice =
            voices.find((v) =>
              hasDevanagari
                ? v.lang.toLowerCase().startsWith('hi')
                : v.lang.toLowerCase().includes('en-in') || v.lang.toLowerCase().startsWith('hi')
            ) || voices[0];
          if (preferredVoice) utterance.voice = preferredVoice;
          utterance.rate = 1.02;
          utterance.onend = finishSpeech;
          utterance.onerror = finishSpeech;
          window.speechSynthesis.speak(utterance);
          return true;
        } catch {
          return false;
        }
      }
      return false;
    };

    if (settings.lockInDevice) {
      if (!speakWithDeviceTts()) finishSpeech();
      return;
    }

    try {
      const data = await resilientJsonFetch<{ audioBase64: string; mimeType: string }>(
        '/api/tts',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: cleanSpeechText,
            voiceName: settings.voice,
            language: settings.language,
            dialectTone: settings.dialectTone,
          }),
        },
        1,
        35000
      );
      const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
      audioPlayerRef.current = audio;
      audio.onended = finishSpeech;
      audio.onerror = () => {
        if (!speakWithDeviceTts()) finishSpeech();
      };
      await audio.play();
    } catch {
      if (!speakWithDeviceTts()) finishSpeech();
    }
  };

  const stopProListening = () => {
    if (proRestartTimerRef.current) {
      window.clearTimeout(proRestartTimerRef.current);
      proRestartTimerRef.current = null;
    }
    if (proAutoSubmitTimerRef.current) {
      window.clearTimeout(proAutoSubmitTimerRef.current);
      proAutoSubmitTimerRef.current = null;
    }
    if (proVadIntervalRef.current) {
      window.clearInterval(proVadIntervalRef.current);
      proVadIntervalRef.current = null;
    }
    if (proMediaRecorderRef.current) {
      try {
        if (proMediaRecorderRef.current.state !== 'inactive') {
          proMediaRecorderRef.current.onstop = null;
          proMediaRecorderRef.current.stop();
        }
      } catch {
        // ignore
      }
      proMediaRecorderRef.current = null;
    }
    if (proMicStreamRef.current) {
      proMicStreamRef.current.getTracks().forEach((t) => t.stop());
      proMicStreamRef.current = null;
    }
    if (proAudioCtxRef.current) {
      void proAudioCtxRef.current.close().catch(() => {});
      proAudioCtxRef.current = null;
    }
    if (proSpeechRecRef.current) {
      try {
        proSpeechRecRef.current.onend = null;
        proSpeechRecRef.current.onerror = null;
        proSpeechRecRef.current.onresult = null;
        proSpeechRecRef.current.stop();
      } catch {
        // ignore
      }
      proSpeechRecRef.current = null;
    }
  };

  const speakProConfirmation = async (confirmText: string) => {
    const cleanText = sanitizeForVoiceTTS(confirmText, 600);
    if (!cleanText) return;
    proFollowUpUntilRef.current = Date.now() + 25000;
    stopProListening();
    setProVoiceStage('speaking');
    let settled = false;
    let watchdogTimer: number | null = null;
    const resumeAfterSpeech = () => {
      if (settled) return;
      settled = true;
      if (watchdogTimer) {
        window.clearTimeout(watchdogTimer);
        watchdogTimer = null;
      }
      setPlayingMessageId(null);
      proFollowUpUntilRef.current = Date.now() + 25000;
      if (proIndiaModeRef.current && !proPausedRef.current) {
        setProVoiceStage('listening');
        window.setTimeout(() => startProListening(), 360);
      } else if (proIndiaModeRef.current) {
        setProVoiceStage('paused');
      }
    };

    try {
      const synth = window.speechSynthesis;
      if (synth) {
        synth.cancel();
        const utter = new SpeechSynthesisUtterance(cleanText);
        utter.lang = settingsRef.current.language === 'hi' ? 'hi-IN' : 'en-IN';
        utter.rate = 1.04;
        utter.onend = resumeAfterSpeech;
        utter.onerror = resumeAfterSpeech;
        watchdogTimer = window.setTimeout(resumeAfterSpeech, 4500);
        setPlayingMessageId('pro-confirm');
        synth.speak(utter);
        return;
      }
    } catch {
      // fall through
    }
    resumeAfterSpeech();
  };

  const submitQueryFromProVoice = (
    queryText: string,
    opts?: { compare3x?: boolean; mode?: ChatMode }
  ) => {
    const cleanQuery = queryText.trim();
    if (!cleanQuery || proSubmittingRef.current) return;

    proSubmittingRef.current = true;
    stopProListening();
    setProErrorMsg(null);
    setProTranscriptPreview(
      opts?.compare3x ? `3x Compare: ${cleanQuery}` : cleanQuery
    );
    setProVoiceStage('typing');

    const onHomeScreen =
      activeViewRef.current === 'chat' && activeThreadRef.current.messages.length === 0;
    const targetMode: ChatMode =
      opts?.mode ||
      (/\b(photo|image|tasveer|wallpaper|pic)\b.*\b(banao|generate|create|make|draw)\b/i.test(
        cleanQuery
      )
        ? 'photo'
        : /\b(video|reel|mp4)\b.*\b(banao|generate|create|make)\b/i.test(cleanQuery)
        ? 'video'
        : onHomeScreen
        ? heroModeRef.current
        : activeThreadRef.current.mode === 'chat'
        ? 'chat'
        : activeThreadRef.current.mode);

    if (opts?.compare3x) {
      setCompareMode(true);
    }

    if (activeViewRef.current !== 'chat') {
      setActiveView('chat');
    }

    if (onHomeScreen) {
      setHeroCommandInput(cleanQuery);
    } else {
      setInput(cleanQuery);
    }

    proAutoSubmitTimerRef.current = window.setTimeout(() => {
      setProVoiceStage('searching');
      if (onHomeScreen) {
        setHeroCommandInput('');
      } else {
        setInput('');
      }
      proSubmittingRef.current = false;
      void sendMessage(cleanQuery, opts?.compare3x ? 'chat' : targetMode, {
        forceCompare: opts?.compare3x,
      });
    }, 620);
  };

  const scheduleProListenResume = (delayMs = 360) => {
    if (!proIndiaModeRef.current || proPausedRef.current || proSubmittingRef.current) return;
    if (proRestartTimerRef.current) {
      window.clearTimeout(proRestartTimerRef.current);
      proRestartTimerRef.current = null;
    }
    setProVoiceStage('listening');
    proRestartTimerRef.current = window.setTimeout(() => {
      proRestartTimerRef.current = null;
      startProListening();
    }, delayMs);
  };

  const handleInterruptAndListen = () => {
    stopAnyPlayingSpeech();
    setProPaused(false);
    proPausedRef.current = false;
    setProErrorMsg(null);
    setProTranscriptPreview('Boliye, main sun raha hoon...');
    setProVoiceStage('listening');
    if (proRestartTimerRef.current) {
      window.clearTimeout(proRestartTimerRef.current);
      proRestartTimerRef.current = null;
    }
    window.setTimeout(() => startProListening(), 140);
  };

  const scrollActiveScreen = (direction: 'up' | 'down' | 'top' | 'bottom') => {
    const container =
      messagesContainerRef.current ||
      (document.querySelector('main .overflow-y-auto') as HTMLElement | null) ||
      (document.querySelector('main') as HTMLElement | null);
    if (!container) return;
    const step = Math.max(260, Math.round(container.clientHeight * 0.65));
    if (direction === 'top') {
      container.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (direction === 'bottom') {
      container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
    } else if (direction === 'down') {
      container.scrollBy({ top: step, behavior: 'smooth' });
    } else {
      container.scrollBy({ top: -step, behavior: 'smooth' });
    }
  };

  const applyProVoiceAction = (intent: ProVoiceAction) => {
    setHeroCommandInput('');
    setInput('');
    setProErrorMsg(null);

    switch (intent.type) {
      case 'switch_normal':
        switchToNormalMode();
        return;
      case 'stop_speaking':
        stopAnyPlayingSpeech();
        if (proPausedRef.current) {
          setProVoiceStage('paused');
        } else {
          scheduleProListenResume(260);
        }
        return;
      case 'pause_listening':
        setProPaused(true);
        setProVoiceStage('paused');
        stopProListening();
        return;
      case 'open_home':
        setProTranscriptPreview('Opening Home...');
        openHomeScreen();
        void speakProConfirmation('Home screen khol diya hai.');
        return;
      case 'go_back': {
        if (promoteKitOpen) {
          setPromoteKitOpen(false);
          setProTranscriptPreview('Closed Ad Kit');
          void speakProConfirmation('Ad kit band kar diya.');
          return;
        }
        if (shareChatModalData) {
          setShareChatModalData(null);
          setProTranscriptPreview('Closed Share dialog');
          void speakProConfirmation('Share dialog band kar diya.');
          return;
        }
        if (sidebarOpen) {
          setSidebarOpen(false);
          setProTranscriptPreview('Closed menu');
          scheduleProListenResume(280);
          return;
        }
        if (remindersOpen) {
          setRemindersOpen(false);
          setProTranscriptPreview('Closed Reminders');
          scheduleProListenResume(280);
          return;
        }
        if (rewardsOpen) {
          setRewardsOpen(false);
          setProTranscriptPreview('Closed Rewards');
          scheduleProListenResume(280);
          return;
        }
        if (commandPaletteOpen) {
          setCommandPaletteOpen(false);
          setProTranscriptPreview('Closed Quick Finder');
          scheduleProListenResume(280);
          return;
        }
        if (activeViewRef.current === 'apps' && (requestedApp || requestedAppCategory)) {
          setRequestedApp(null);
          setRequestedAppCategory(null);
          setAppsResetSignal((n) => n + 1);
          setProTranscriptPreview('Back to Apps Hub');
          void speakProConfirmation('Apps hub par wapas aa gaye.');
          return;
        }
        setProTranscriptPreview('Back to Home');
        openHomeScreen();
        void speakProConfirmation('Home screen par wapas aa gaye.');
        return;
      }
      case 'new_chat':
        setProTranscriptPreview('Starting New Chat...');
        handleNewChat('chat');
        void speakProConfirmation('Naya chat shuru kar diya hai.');
        return;
      case 'clear_chat':
        setProTranscriptPreview('Clearing chat...');
        handleNewChat('chat');
        void speakProConfirmation('Chat saaf karke naya chat khol diya hai.');
        return;
      case 'open_profile':
        setProTranscriptPreview('Opening Profile & Settings...');
        setDrawerTab('settings');
        setSidebarOpen(true);
        void speakProConfirmation('Profile aur settings khol diye hain.');
        return;
      case 'open_chats_drawer':
        setProTranscriptPreview('Opening Saved Chats...');
        setDrawerTab('chats');
        setSidebarOpen(true);
        void speakProConfirmation('Saved chats khol diye hain.');
        return;
      case 'open_reminders':
        setProTranscriptPreview('Opening Reminders...');
        setRemindersOpen(true);
        void speakProConfirmation('Reminders khol diye hain.');
        return;
      case 'open_voice_call':
        setProTranscriptPreview('Opening Live Voice Call...');
        setVoiceCallOpen(true);
        return;
      case 'open_command_palette':
        setProTranscriptPreview('Opening Quick Finder...');
        setCommandPaletteOpen(true);
        scheduleProListenResume(320);
        return;
      case 'open_diagnostics':
        setProTranscriptPreview('Opening Diagnostics...');
        setSidebarOpen(false);
        setActiveView('diagnostics');
        void speakProConfirmation('Diagnostics view khol diya hai.');
        return;
      case 'open_pin_setup':
        setProTranscriptPreview('Opening PIN Lock Setup...');
        setPinSetupOpen(true);
        void speakProConfirmation('PIN lock setup khol diya hai.');
        return;
      case 'open_rewards':
        setProTranscriptPreview('Opening Rewards & Streaks...');
        setRewardsOpen(true);
        void speakProConfirmation('Rewards aur streaks khol diye hain.');
        return;
      case 'export_chat':
        setProTranscriptPreview('Exporting Chat...');
        handleExportFullChat();
        void speakProConfirmation('Chat file download kar di gayi hai.');
        return;
      case 'copy_last_answer': {
        const lastAssistant = [...activeThreadRef.current.messages]
          .reverse()
          .find((m) => m.role === 'assistant' && m.content.trim().length > 0);
        if (lastAssistant) {
          void navigator.clipboard?.writeText(lastAssistant.content).catch(() => {});
          setProTranscriptPreview('Last answer copied');
          void speakProConfirmation('Aakhri jawab copy kar diya hai.');
        } else {
          setProTranscriptPreview('Copy karne ke liye koi answer nahi hai.');
          void speakProConfirmation('Abhi copy karne ke liye koi jawab nahi hai.');
        }
        return;
      }
      case 'share_chat': {
        const lastAssistant = [...activeThreadRef.current.messages]
          .reverse()
          .find((m) => m.role === 'assistant' && m.content.trim().length > 0);
        if (lastAssistant) {
          setProTranscriptPreview('Creating share link...');
          void handleShareMessage(lastAssistant);
          void speakProConfirmation('Chat share karne ka link taiyaar kar diya hai.');
        } else {
          setPromoteKitOpen(true);
          setProTranscriptPreview('Opening Share & Ad Kit');
          void speakProConfirmation('App share karne ka kit khol diya hai.');
        }
        return;
      }
      case 'improve_prompt':
        setProTranscriptPreview('Improving Prompt...');
        void handleImprovePrompt();
        scheduleProListenResume(500);
        return;
      case 'read_last_answer': {
        const msgs = activeThreadRef.current.messages;
        const lastAssistant = [...msgs]
          .reverse()
          .find((m) => m.role === 'assistant' && (m.content.trim().length > 0 || m.compareResults));
        if (lastAssistant) {
          stopProListening();
          setProTranscriptPreview('Reading answer aloud...');
          setProVoiceStage('speaking');
          void handleSpeakMessage(lastAssistant, () => {
            if (proIndiaModeRef.current && !proPausedRef.current) {
              setProTranscriptPreview('');
              scheduleProListenResume(380);
            } else if (proIndiaModeRef.current) {
              setProVoiceStage('paused');
            }
          });
        } else {
          setProTranscriptPreview('Abhi koi answer read karne ke liye nahi hai.');
          void speakProConfirmation('Abhi padhne ke liye koi jawab nahi hai.');
        }
        return;
      }
      case 'scroll_page':
        setProTranscriptPreview(`Scrolling ${intent.direction}...`);
        scrollActiveScreen(intent.direction);
        scheduleProListenResume(320);
        return;
      case 'toggle_web_search':
        setWebSearchEnabled(intent.enabled);
        setProTranscriptPreview(intent.enabled ? 'Web Search ON' : 'Web Search OFF');
        void speakProConfirmation(intent.enabled ? 'Live web search on kar diya hai.' : 'Web search off kar diya hai.');
        return;
      case 'toggle_privacy_lock':
        setSettings((s) => ({ ...s, lockInDevice: intent.enabled }));
        setProTranscriptPreview(intent.enabled ? 'Privacy Lock ON (0 Cloud)' : 'Privacy Lock OFF');
        void speakProConfirmation(
          intent.enabled
            ? 'Privacy lock on kar diya hai. Ab data device me rahega.'
            : 'Privacy lock band kar diya hai.'
        );
        return;
      case 'toggle_compare':
        setCompareMode(intent.enabled);
        setProTranscriptPreview(intent.enabled ? '3x Compare Mode ON' : '3x Compare Mode OFF');
        void speakProConfirmation(intent.enabled ? '3x compare mode on kar diya hai.' : '3x compare mode band kar diya hai.');
        return;
      case 'compare_last_3x': {
        const lastUserMsg = [...activeThreadRef.current.messages]
          .reverse()
          .find((m) => m.role === 'user' && m.content.trim().length > 0);
        if (lastUserMsg) {
          submitQueryFromProVoice(lastUserMsg.content, { compare3x: true, mode: 'chat' });
        } else {
          setCompareMode(true);
          setProTranscriptPreview('3x Compare Mode ON — ab apna sawal boliye');
          void speakProConfirmation('3x compare mode on hai, ab apna sawal boliye.');
        }
        return;
      }
      case 'compare_last_with_target': {
        const lastUserMsg = [...activeThreadRef.current.messages]
          .reverse()
          .find((m) => m.role === 'user' && m.content.trim().length > 0);
        const combinedQuery = lastUserMsg
          ? `${lastUserMsg.content} vs ${intent.target}`
          : `${intent.target} comparison`;
        submitQueryFromProVoice(combinedQuery, { compare3x: true, mode: 'chat' });
        return;
      }
      case 'toggle_theme':
        setProTranscriptPreview(intent.theme === 'dark' ? 'Dark Mode ON' : 'Light Mode ON');
        setSettings((s) => ({ ...s, theme: intent.theme }));
        void speakProConfirmation(intent.theme === 'dark' ? 'Dark mode on kar diya hai.' : 'Light mode on kar diya hai.');
        return;
      case 'toggle_music':
        setProTranscriptPreview(intent.play ? 'Playing Welcome Music...' : 'Paused Welcome Music');
        if (intent.play) {
          welcomeMusicEngine.start('surya');
          scheduleProListenResume(320);
        } else {
          welcomeMusicEngine.stop();
          void speakProConfirmation('Music band kar diya hai.');
        }
        return;
      case 'set_language':
        setSettings((s) => ({ ...s, language: intent.language as LanguagePreference }));
        setProTranscriptPreview(`Language: ${intent.label}`);
        void speakProConfirmation(`Ab main ${intent.label} me baat karunga.`);
        return;
      case 'set_tone':
        setSettings((s) => ({ ...s, dialectTone: intent.tone }));
        setProTranscriptPreview(`Tone: ${intent.label}`);
        void speakProConfirmation(`${intent.label} tone set kar diya hai.`);
        return;
      case 'open_apps_hub':
        setProTranscriptPreview(`Opening ${intent.label}...`);
        setRequestedApp(null);
        setRequestedAppCategory(null);
        setAppsResetSignal((n) => n + 1);
        setSidebarOpen(false);
        setActiveView('apps');
        void speakProConfirmation('Apps section khol diya hai.');
        return;
      case 'open_apps_category':
        setProTranscriptPreview(`Opening ${intent.label}...`);
        setSidebarOpen(false);
        setRequestedApp(null);
        setRequestedAppCategory(null);
        window.setTimeout(() => {
          setRequestedAppCategory(intent.category);
          setActiveView('apps');
        }, 10);
        void speakProConfirmation(`${intent.label} khol diya hai.`);
        return;
      case 'open_app_feature':
        setProTranscriptPreview(`Opening ${intent.label}...`);
        setSidebarOpen(false);
        setRequestedAppCategory(null);
        setRequestedApp(null);
        window.setTimeout(() => {
          setRequestedApp(intent.appId);
          setActiveView('apps');
        }, 10);
        void speakProConfirmation(`${intent.label} khol diya hai.`);
        return;
      case 'open_app_url':
        setProTranscriptPreview('Launching App URL...');
        setSidebarOpen(false);
        setActiveAppRunnerUrl(intent.url);
        void speakProConfirmation('Diya gaya app link INDIA stage me chala raha hoon.');
        return;
      case 'open_view':
        setProTranscriptPreview(`Opening ${intent.label}...`);
        setSidebarOpen(false);
        setActiveView(intent.view);
        void speakProConfirmation(`${intent.label} khol diya hai.`);
        return;
      case 'set_hero_mode':
        setProTranscriptPreview(`Selected ${intent.label}`);
        setHeroMode(intent.mode);
        openHomeScreen();
        void speakProConfirmation(`${intent.label} select kar diya hai.`);
        return;
      case 'voice_khata_entry': {
        const res = applyVoiceKhataEntry(intent.payload);
        const msg = `${res.customerName} ke khaate me ₹${res.amount} ${
          res.txType === 'udhaar' ? 'udhaar' : 'jama'
        } likh diya gaya. Kul bakaya ₹${res.newBalance}.`;
        setProTranscriptPreview(msg);
        setRequestedApp('khatabook');
        setActiveView('apps');
        void speakProConfirmation(msg);
        return;
      }
      case 'voice_add_reminder': {
        const res = applyVoiceReminder(intent.payload);
        setReminders(res.all);
        const timeStr = new Date(intent.payload.dueAt).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        });
        const msg = `Reminder set: ${intent.payload.title} (${timeStr})`;
        setProTranscriptPreview(msg);
        void speakProConfirmation(`${intent.payload.title} ka reminder ${timeStr} ke liye set kar diya hai.`);
        return;
      }
      case 'voice_add_note_task': {
        const summary = applyVoiceNoteOrTask(intent.payload);
        setProTranscriptPreview(summary);
        void speakProConfirmation(summary);
        return;
      }
      case 'open_promote_kit': {
        setProTranscriptPreview('Opening INDIA Ad & Viral Promotion Kit...');
        setPromoteKitOpen(true);
        void speakProConfirmation('Aapke INDIA app ka official ad aur viral promotion kit khol diya hai.');
        return;
      }
      case 'toggle_auto_interrupt': {
        setProAutoInterrupt(intent.enabled);
        setProTranscriptPreview(intent.enabled ? 'Hands-Free Barge-In ON' : 'Hands-Free Barge-In OFF');
        void speakProConfirmation(
          intent.enabled
            ? 'Auto interrupt on hai — aapke bolte hi main turant sununga.'
            : 'Auto interrupt band hai — Speak Now ya Spacebar se rok sakte hain.'
        );
        return;
      }
      case 'open_camera': {
        setProTranscriptPreview('Opening Camera...');
        setMediaChooserOpen(true);
        window.setTimeout(() => {
          window.dispatchEvent(
            new CustomEvent('india-media-chooser-trigger', {
              detail: { mode: intent.mediaKind === 'video' ? 'camera-video' : 'camera-photo' },
            })
          );
        }, 120);
        void speakProConfirmation('Camera khol diya hai.');
        return;
      }
      case 'open_gallery': {
        setProTranscriptPreview('Opening Phone Gallery...');
        setMediaChooserOpen(true);
        window.setTimeout(() => {
          window.dispatchEvent(
            new CustomEvent('india-media-chooser-trigger', { detail: { mode: 'gallery' } })
          );
        }, 120);
        void speakProConfirmation('Phone ki gallery khol di hai.');
        return;
      }
      case 'open_upload_chooser': {
        setProTranscriptPreview('Opening Upload Options...');
        setMediaChooserOpen(true);
        void speakProConfirmation('Camera, Phone Gallery aur PDF upload options khol diye hain.');
        return;
      }
      case 'set_permission': {
        const updated = setSingleAppPermission(intent.permission, intent.enabled);
        setAppPermissions(updated);
        setNotificationsEnabled(updated.notifications);
        setProTranscriptPreview(
          `${intent.label} Permission ${intent.enabled ? 'ON' : 'OFF'}`
        );
        void speakProConfirmation(
          `${intent.label} permission ${intent.enabled ? 'chalu' : 'band'} kar di gayi hai.`
        );
        return;
      }
      case 'set_profile_name': {
        const saved = saveUserProfileName(intent.name);
        setCustomProfileName(saved);
        setProTranscriptPreview(`Profile Name: ${saved}`);
        void speakProConfirmation(`Aapka profile naam ${saved} save kar diya hai.`);
        return;
      }
      case 'studio_voice_command': {
        if (
          intent.command === 'timer_start' ||
          intent.command === 'timer_pause' ||
          intent.command === 'timer_reset' ||
          intent.command === 'gst_set'
        ) {
          setActiveView('tools');
        } else if (
          intent.command === 'translate_text' ||
          intent.command === 'translate_swap' ||
          intent.command === 'translate_speak'
        ) {
          setRequestedApp('translate');
          setActiveView('apps');
        } else if (intent.command === 'maps_route' || intent.command === 'maps_search') {
          setRequestedApp('maps');
          setActiveView('apps');
        } else if (
          intent.command === 'photo_generate' ||
          intent.command === 'video_generate' ||
          intent.command === 'studio_tab'
        ) {
          setRequestedApp('photo_video');
          setActiveView('apps');
        } else if (intent.command === 'writer_draft' || intent.command === 'writer_copy') {
          setRequestedApp('smart_writer');
          setActiveView('apps');
        } else if (intent.command === 'trip_add_expense' || intent.command === 'trip_tab') {
          setRequestedApp('trip_split');
          setActiveView('apps');
        } else if (intent.command === 'khata_tab') {
          setRequestedApp('khatabook');
          setActiveView('apps');
        }
        window.setTimeout(() => {
          window.dispatchEvent(
            new CustomEvent('india-studio-voice-cmd', {
              detail: {
                command: intent.command,
                amount: intent.amount,
                rate: intent.rate,
                text: intent.text,
                tab: intent.tab,
              },
            })
          );
        }, 120);
        setProTranscriptPreview(intent.label);
        void speakProConfirmation(`${intent.label}.`);
        return;
      }
      case 'search_bar_query':
        submitQueryFromProVoice(intent.query, {
          compare3x: intent.compare3x,
          mode: intent.mode,
        });
        return;
    }
  };

  const executeProIndiaCommand = async (rawText: string) => {
    const trimmedRaw = rawText.trim();
    if (trimmedRaw.length < 2 || isTrivialVoiceNoise(trimmedRaw) || proSubmittingRef.current) return;

    // Strip optional "Hey INDIA / OK INDIA / Namaste INDIA" wake-word prefix cleanly
    const wakeParsed = extractWakeWordCommand(trimmedRaw);
    const inFollowUpWindow = Date.now() <= proFollowUpUntilRef.current;

    if (proWakeOnlyRef.current && !wakeParsed.wakeDetected && !inFollowUpWindow) {
      // Background noise or unaddressed conversation without "Hey India": stay silent and output nothing
      return;
    }

    if (wakeParsed.wakeDetected && !wakeParsed.commandText) {
      const greeting = getHeyIndiaWakeGreeting(trimmedRaw, settingsRef.current.language);
      setProTranscriptPreview(greeting);
      proFollowUpUntilRef.current = Date.now() + 25000;
      void speakProConfirmation(greeting);
      return;
    }
    const spoken = wakeParsed.commandText || trimmedRaw;
    proFollowUpUntilRef.current = Date.now() + 25000;

    // Enforce owner voice lock & anti-overwrite protection if enabled or modifying voice profile
    const voiceLockCfg = readVoiceSecuritySettings();
    let hasVoiceVault = false;
    try {
      hasVoiceVault = Boolean(window.localStorage.getItem('india_encrypted_voice_vault_v1'));
    } catch {
      hasVoiceVault = false;
    }
    const touchesVoiceProfile =
      /\b(delete|wipe|erase|remove|reset|re-?register|disable|band\s+karo)\b.*\bvoice\b/i.test(spoken);
    if (touchesVoiceProfile || (hasVoiceVault && voiceLockCfg.voiceLockEnabled)) {
      stopProListening();
      setProErrorMsg(
        touchesVoiceProfile
          ? 'Owner verification & step-up confirmation required inside Hey INDIA Voice Security.'
          : 'Owner Voice Lock is ON — verify your voice inside Hey INDIA Assistant.'
      );
      setRequestedApp('voice_security');
      setActiveView('apps');
      setProVoiceStage('paused');
      return;
    }

    // 0. Chained Multi-Step Voice Commands (e.g. "dark mode on karo aur home screen kholo")
    const chainedSegments = splitChainedProCommands(spoken);
    if (chainedSegments.length > 1) {
      let ranSteps = 0;
      for (const seg of chainedSegments) {
        const subIntent = resolveProIndiaVoiceIntent(seg);
        if (subIntent && subIntent.type !== 'search_bar_query') {
          applyProVoiceAction(subIntent);
          ranSteps++;
        } else if (subIntent && subIntent.type === 'search_bar_query') {
          applyProVoiceAction(subIntent);
          return;
        } else {
          submitQueryFromProVoice(seg);
          return;
        }
      }
      if (ranSteps > 0) return;
    }

    // 1. Instant local router (<1ms) for sections, categories, 46 features, Search Bar + 3x Compare, Khata/Reminders/Notes, and playback controls
    const intent = resolveProIndiaVoiceIntent(spoken);
    if (intent) {
      applyProVoiceAction(intent);
      return;
    }

    // 2. Smart AI fallback for natural conversational navigation/commands
    if (isLikelyProNavigationOrCommand(spoken) && !settingsRef.current.lockInDevice && navigator.onLine) {
      proSubmittingRef.current = true;
      stopProListening();
      setProErrorMsg(null);
      setProTranscriptPreview(spoken);
      setProVoiceStage('searching');

      try {
        const hasLastUserQuery = activeThreadRef.current.messages.some((m) => m.role === 'user');
        const routed = await resilientJsonFetch<{
          kind?: string;
          appId?: string;
          category?: string;
          view?: string;
          modal?: string;
          control?: string;
          query?: string;
          compare3x?: boolean;
          chatMode?: ChatMode;
          label?: string;
          customerName?: string;
          txType?: 'udhaar' | 'jama';
          amount?: number;
          note?: string;
        }>(
          '/api/pro-voice/route',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ spoken, hasLastUserQuery }),
          },
          0,
          9000
        );

        let mapped: ProVoiceAction | null = null;
        if (routed?.kind === 'open_apps_hub') {
          mapped = { type: 'open_apps_hub', label: routed.label || 'Apps Section' };
        } else if (routed?.kind === 'open_apps_category' && routed.category) {
          if (routed.category === 'all') {
            mapped = { type: 'open_apps_hub', label: routed.label || 'All Apps' };
          } else {
            mapped = {
              type: 'open_apps_category',
              category: routed.category as SuiteAppCategory,
              label: routed.label || 'Apps Category',
            };
          }
        } else if (routed?.kind === 'open_app_feature' && routed.appId) {
          mapped = {
            type: 'open_app_feature',
            appId: routed.appId as SuiteAppId,
            label: routed.label || routed.appId,
          };
        } else if (routed?.kind === 'open_view' && routed.view) {
          if (routed.view === 'home') mapped = { type: 'open_home' };
          else if (routed.view === 'new_chat') mapped = { type: 'new_chat' };
          else if (routed.view === 'profile') mapped = { type: 'open_profile' };
          else if (routed.view === 'chats_drawer') mapped = { type: 'open_chats_drawer' };
          else if (
            routed.view === 'tools' ||
            routed.view === 'telescope' ||
            routed.view === 'search' ||
            routed.view === 'diagnostics'
          ) {
            mapped = {
              type: 'open_view',
              view: routed.view as AppView,
              label: routed.label || routed.view,
            };
          }
        } else if (routed?.kind === 'open_modal' && routed.modal) {
          if (routed.modal === 'reminders') mapped = { type: 'open_reminders' };
          else if (routed.modal === 'voice_call') mapped = { type: 'open_voice_call' };
          else if (routed.modal === 'command_palette') mapped = { type: 'open_command_palette' };
          else if (routed.modal === 'pin_setup') mapped = { type: 'open_pin_setup' };
          else if (routed.modal === 'rewards') mapped = { type: 'open_rewards' };
          else if (routed.modal === 'promote_kit') mapped = { type: 'open_promote_kit' };
        } else if (routed?.kind === 'app_action' && routed.control) {
          switch (routed.control) {
            case 'go_back':
              mapped = { type: 'go_back' };
              break;
            case 'scroll_down':
              mapped = { type: 'scroll_page', direction: 'down' };
              break;
            case 'scroll_up':
              mapped = { type: 'scroll_page', direction: 'up' };
              break;
            case 'scroll_top':
              mapped = { type: 'scroll_page', direction: 'top' };
              break;
            case 'scroll_bottom':
              mapped = { type: 'scroll_page', direction: 'bottom' };
              break;
            case 'copy_last_answer':
              mapped = { type: 'copy_last_answer' };
              break;
            case 'share_chat':
              mapped = { type: 'share_chat' };
              break;
            case 'clear_chat':
              mapped = { type: 'clear_chat' };
              break;
            case 'privacy_on':
              mapped = { type: 'toggle_privacy_lock', enabled: true };
              break;
            case 'privacy_off':
              mapped = { type: 'toggle_privacy_lock', enabled: false };
              break;
            case 'compare_last_3x':
              mapped = { type: 'compare_last_3x' };
              break;
            case 'toggle_compare_on':
              mapped = { type: 'toggle_compare', enabled: true };
              break;
            case 'toggle_compare_off':
              mapped = { type: 'toggle_compare', enabled: false };
              break;
            case 'export_chat':
              mapped = { type: 'export_chat' };
              break;
            case 'improve_prompt':
              mapped = { type: 'improve_prompt' };
              break;
            case 'read_last_answer':
              mapped = { type: 'read_last_answer' };
              break;
            case 'switch_normal':
              mapped = { type: 'switch_normal' };
              break;
            case 'stop_speaking':
              mapped = { type: 'stop_speaking' };
              break;
            case 'pause_listening':
              mapped = { type: 'pause_listening' };
              break;
            case 'dark_mode':
              mapped = { type: 'toggle_theme', theme: 'dark' };
              break;
            case 'light_mode':
              mapped = { type: 'toggle_theme', theme: 'light' };
              break;
            case 'web_on':
              mapped = { type: 'toggle_web_search', enabled: true };
              break;
            case 'web_off':
              mapped = { type: 'toggle_web_search', enabled: false };
              break;
          }
        } else if (routed?.kind === 'compare_last_with_target' && routed.query) {
          mapped = { type: 'compare_last_with_target', target: routed.query };
        } else if (routed?.kind === 'set_language' && routed.label) {
          mapped = { type: 'set_language', language: routed.label, label: routed.label };
        } else if (routed?.kind === 'voice_khata_entry' && Number(routed.amount) > 0) {
          mapped = {
            type: 'voice_khata_entry',
            payload: {
              customerName: routed.customerName || 'Customer',
              txType: routed.txType === 'jama' ? 'jama' : 'udhaar',
              amount: Number(routed.amount),
              note: routed.note || 'Voice entry',
            },
          };
        } else if (
          routed?.kind === 'voice_add_reminder' &&
          (routed.query || routed.note || routed.label)
        ) {
          mapped = {
            type: 'voice_add_reminder',
            payload: {
              title: (routed.query || routed.note || routed.label || 'Reminder').trim(),
              dueAt: parseRelativeOrClockTime(`${spoken} ${routed.label || ''}`),
              category: 'task',
              repeat: /\b(daily|roz|rozana)\b/i.test(spoken) ? 'daily' : 'none',
            },
          };
        } else if (
          routed?.kind === 'voice_add_note_task' &&
          (routed.query || routed.note || routed.label)
        ) {
          mapped = {
            type: 'voice_add_note_task',
            payload: {
              kind:
                routed.control === 'task' || /\btask|to-?do\b/i.test(spoken) ? 'task' : 'note',
              text: (routed.query || routed.note || routed.label || spoken).trim(),
            },
          };
        } else if (routed?.kind === 'search_bar_query' && routed.query) {
          mapped = {
            type: 'search_bar_query',
            query: routed.query,
            compare3x: Boolean(routed.compare3x),
            mode: routed.chatMode,
          };
        }

        proSubmittingRef.current = false;
        if (mapped) {
          applyProVoiceAction(mapped);
          return;
        }
      } catch {
        proSubmittingRef.current = false;
      }
    }

    // 3. Spoken Query / Search Execution: visibly type into Search Bar, then search & read answer aloud!
    submitQueryFromProVoice(spoken);
  };

  const startProVadAudioTurn = async () => {
    if (!proIndiaModeRef.current || proPausedRef.current) return;
    if (!isPermissionAllowed('microphone')) {
      setProPaused(true);
      setProVoiceStage('error');
      setProErrorMsg('Microphone permission Profile me band hai.');
      return;
    }
    if (proMediaRecorderRef.current || proMicStreamRef.current) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setProVoiceStage('error');
      setProErrorMsg('Microphone browser me available nahi hai.');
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
      if (!proIndiaModeRef.current || proPausedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      proMicStreamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks: BlobPart[] = [];
      proMediaRecorderRef.current = recorder;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      const ctx = AudioCtx ? new AudioCtx() : null;
      proAudioCtxRef.current = ctx;
      const analyser = ctx ? ctx.createAnalyser() : null;
      if (ctx && analyser) {
        analyser.fftSize = 512;
        ctx.createMediaStreamSource(stream).connect(analyser);
      }
      const freqData = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;

      let speechDetected = false;
      let silenceMs = 0;
      const turnStartedAt = Date.now();

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onstop = () => {
        if (proVadIntervalRef.current) {
          window.clearInterval(proVadIntervalRef.current);
          proVadIntervalRef.current = null;
        }
        proMediaRecorderRef.current = null;
        stream.getTracks().forEach((t) => t.stop());
        if (proMicStreamRef.current === stream) proMicStreamRef.current = null;
        if (ctx) {
          void ctx.close().catch(() => {});
          if (proAudioCtxRef.current === ctx) proAudioCtxRef.current = null;
        }

        const blob = new Blob(chunks, { type: mimeType || 'audio/webm' });
        if (
          !proIndiaModeRef.current ||
          proPausedRef.current ||
          !speechDetected ||
          blob.size < 1600
        ) {
          if (proIndiaModeRef.current && !proPausedRef.current && !proSubmittingRef.current) {
            proRestartTimerRef.current = window.setTimeout(() => {
              void startProVadAudioTurn();
            }, 350);
          }
          return;
        }

        setProVoiceStage('searching');
        void (async () => {
          try {
            const base64Audio = await blobToBase64(blob);
            const data = await resilientJsonFetch<{ text?: string }>(
              '/api/transcribe',
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  audioBase64: base64Audio,
                  mimeType: mimeType || 'audio/webm',
                  language: settingsRef.current.language,
                }),
              },
              0,
              15000
            );
            const text = (data?.text || '').trim();
            if (text.length >= 2) {
              await executeProIndiaCommand(text);
              return;
            }
          } catch {
            // fallback restart
          }
          if (proIndiaModeRef.current && !proPausedRef.current && !proSubmittingRef.current) {
            setProVoiceStage('listening');
            proRestartTimerRef.current = window.setTimeout(() => {
              void startProVadAudioTurn();
            }, 350);
          }
        })();
      };

      recorder.start(250);
      setProErrorMsg(null);
      setProVoiceStage('listening');

      proVadIntervalRef.current = window.setInterval(() => {
        if (!proIndiaModeRef.current || proPausedRef.current) {
          if (recorder.state !== 'inactive') recorder.stop();
          return;
        }
        const elapsed = Date.now() - turnStartedAt;
        if (analyser && freqData) {
          analyser.getByteFrequencyData(freqData);
          let sum = 0;
          for (let i = 0; i < freqData.length; i++) sum += freqData[i];
          const avg = sum / freqData.length;
          if (avg > 14) {
            speechDetected = true;
            silenceMs = 0;
          } else if (speechDetected) {
            silenceMs += 150;
            if (silenceMs >= 1350 && elapsed >= 900) {
              if (recorder.state !== 'inactive') recorder.stop();
            }
          }
        }
        if (elapsed >= 12_000) {
          if (recorder.state !== 'inactive') recorder.stop();
        }
      }, 150);
    } catch {
      setProPaused(true);
      setProVoiceStage('error');
      setProErrorMsg('Microphone permission allow karein, phir Listen dabaiye.');
    }
  };

  const startProListening = () => {
    if (!proIndiaModeRef.current || proPausedRef.current) return;
    if (!isPermissionAllowed('microphone')) {
      setProPaused(true);
      setProVoiceStage('error');
      setProErrorMsg('Microphone permission Profile me band hai. Profile me ON karein.');
      return;
    }
    if (isStreamingRef.current || playingMessageIdRef.current || voiceCallOpenRef.current) return;
    if (proSpeechRecRef.current || proMediaRecorderRef.current) return;

    const win = window as unknown as {
      SpeechRecognition?: new () => any;
      webkitSpeechRecognition?: new () => any;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      // Cross-browser hands-free VAD fallback (iOS Safari / Firefox / unsupported SpeechRecognition)
      void startProVadAudioTurn();
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      const curLang = settingsRef.current.language;
      rec.lang = curLang === 'hi' ? 'hi-IN' : 'en-IN';

      let finalBuffer = '';

      rec.onstart = () => {
        setProErrorMsg(null);
        setProVoiceStage('listening');
      };

      rec.onresult = (event: any) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const t = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) {
            finalBuffer += ` ${t}`;
          } else {
            interim += t;
          }
        }
        const combined = (finalBuffer || interim).trim();
        if (!combined) return;
        setProTranscriptPreview(combined);
        const onHome =
          activeViewRef.current === 'chat' && activeThreadRef.current.messages.length === 0;
        if (onHome) {
          setHeroCommandInput(combined);
        } else if (activeViewRef.current === 'chat') {
          setInput(combined);
        }

        if (finalBuffer.trim()) {
          const finalized = finalBuffer.trim();
          finalBuffer = '';
          void executeProIndiaCommand(finalized);
        }
      };

      rec.onerror = (event: any) => {
        const errCode = String(event?.error || '');
        if (errCode === 'no-speech' || errCode === 'aborted') {
          return;
        }
        if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
          setProPaused(true);
          setProVoiceStage('error');
          setProErrorMsg('Microphone permission allow karein, phir Listen dabaiye.');
          proSpeechRecRef.current = null;
          return;
        }
        setProErrorMsg(`Voice input: ${errCode || 'retry'}`);
      };

      rec.onend = () => {
        proSpeechRecRef.current = null;
        if (
          proIndiaModeRef.current &&
          !proPausedRef.current &&
          !proSubmittingRef.current &&
          !isStreamingRef.current &&
          !playingMessageIdRef.current &&
          !voiceCallOpenRef.current
        ) {
          proRestartTimerRef.current = window.setTimeout(() => {
            startProListening();
          }, 350);
        }
      };

      proSpeechRecRef.current = rec;
      rec.start();
    } catch {
      proSpeechRecRef.current = null;
      setProVoiceStage('error');
      setProErrorMsg('Mic start karne ke liye Listen button dabaiye.');
    }
  };

  const unlockVoicePlayback = () => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        gain.gain.value = 0.0001;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.02);
        window.setTimeout(() => {
          void ctx.close().catch(() => {});
        }, 120);
      }
    } catch {
      // ignore audio context unlock failures
    }
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // ignore
    }
  };

  const activateProIndiaMode = () => {
    unlockVoicePlayback();
    proActivatedAtRef.current = Date.now();
    const lastId = activeThreadRef.current.messages[activeThreadRef.current.messages.length - 1]?.id;
    if (lastId) lastProSpokenMsgIdRef.current = lastId;
    setProErrorMsg(null);
    setProTranscriptPreview('');
    setProPaused(false);
    setProIndiaMode(true);
    setProVoiceStage('listening');
    window.setTimeout(() => {
      startProListening();
    }, 120);
  };

  const switchToNormalMode = () => {
    stopProListening();
    stopAnyPlayingSpeech();
    setProIndiaMode(false);
    setProPaused(false);
    setProTranscriptPreview('');
    setProErrorMsg(null);
  };

  // Auto-read latest assistant response aloud in Pro India Mode, then resume listening
  useEffect(() => {
    if (!proIndiaMode) return;
    if (isStreaming) {
      setProVoiceStage('searching');
      return;
    }
    const msgs = activeThread.messages;
    const lastMsg = msgs[msgs.length - 1];
    if (
      lastMsg &&
      lastMsg.role === 'assistant' &&
      lastMsg.content.trim().length > 0 &&
      lastMsg.timestamp >= proActivatedAtRef.current &&
      lastMsg.id !== lastProSpokenMsgIdRef.current
    ) {
      lastProSpokenMsgIdRef.current = lastMsg.id;
      stopProListening();
      setProVoiceStage('speaking');
      void handleSpeakMessage(lastMsg, () => {
        if (proIndiaModeRef.current && !proPausedRef.current) {
          setProTranscriptPreview('');
          setProVoiceStage('listening');
          window.setTimeout(() => {
            startProListening();
          }, 380);
        } else if (proIndiaModeRef.current) {
          setProVoiceStage('paused');
        }
      });
    } else if (
      !playingMessageId &&
      !proPaused &&
      !proSubmittingRef.current &&
      !proSpeechRecRef.current &&
      !voiceCallOpen
    ) {
      window.setTimeout(() => {
        startProListening();
      }, 280);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proIndiaMode, isStreaming, activeThread.messages]);

  useEffect(() => {
    try {
      window.localStorage.setItem('india_pro_india_mode_v1', proIndiaMode ? '1' : '0');
    } catch {
      // ignore
    }
  }, [proIndiaMode]);

  useEffect(() => {
    try {
      window.localStorage.setItem('india_pro_auto_interrupt_v1', proAutoInterrupt ? '1' : '0');
    } catch {
      // ignore
    }
  }, [proAutoInterrupt]);

  useEffect(() => {
    try {
      window.localStorage.setItem('india_normal_autosend_v1', normalAutoSendVoice ? '1' : '0');
    } catch {
      // ignore
    }
  }, [normalAutoSendVoice]);

  // Capture browser PWA install prompt
  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e);
    };
    const onAppInstalled = () => {
      setDeferredInstallPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  // Hands-Free Auto-Interrupt / Barge-In while TTS is speaking in Pro India Mode
  useEffect(() => {
    if (
      !proIndiaMode ||
      !proAutoInterrupt ||
      !playingMessageId ||
      playingMessageId === 'pro-confirm' ||
      voiceCallOpen ||
      !isPermissionAllowed('microphone') ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      return;
    }

    let cancelled = false;
    let monitorStream: MediaStream | null = null;
    let monitorCtx: AudioContext | null = null;
    let pollTimer: number | null = null;

    const settleTimer = window.setTimeout(async () => {
      if (cancelled || !playingMessageIdRef.current) return;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        monitorStream = stream;
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        monitorCtx = ctx;
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        ctx.createMediaStreamSource(stream).connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        let loudFrames = 0;
        pollTimer = window.setInterval(() => {
          if (cancelled || !playingMessageIdRef.current || !proAutoInterruptRef.current) return;
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          const avg = sum / data.length;
          if (avg > 28) {
            loudFrames++;
            if (loudFrames >= 3) {
              cancelled = true;
              if (pollTimer) window.clearInterval(pollTimer);
              stream.getTracks().forEach((t) => t.stop());
              void ctx.close().catch(() => {});
              handleInterruptAndListen();
            }
          } else {
            loudFrames = Math.max(0, loudFrames - 1);
          }
        }, 120);
      } catch {
        // ignore mic monitor error during playback
      }
    }, 680);

    return () => {
      cancelled = true;
      window.clearTimeout(settleTimer);
      if (pollTimer) window.clearInterval(pollTimer);
      if (monitorStream) monitorStream.getTracks().forEach((t) => t.stop());
      if (monitorCtx) void monitorCtx.close().catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proIndiaMode, proAutoInterrupt, playingMessageId, voiceCallOpen]);

  useEffect(() => {
    if (proIndiaMode && !proActivatedAtRef.current) {
      proActivatedAtRef.current = Date.now();
      const lastId = activeThreadRef.current.messages[activeThreadRef.current.messages.length - 1]?.id;
      if (lastId) lastProSpokenMsgIdRef.current = lastId;
    }
    return () => {
      stopProListening();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCopyMessage = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedMsgId(msg.id);
      window.setTimeout(() => setCopiedMsgId(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleExportMarkdown = (msg: ChatMessage) => {
    try {
      const sourceLines = msg.webSources?.length
        ? `\n\n---\n### Sources\n${msg.webSources
            .map((s, idx) => `${idx + 1}. [${s.title || s.uri}](${s.uri})`)
            .join('\n')}`
        : '';
      const markdown = `# INDIA Research Dossier\n_Exported: ${new Date().toLocaleString()}_\n\n${msg.content}${sourceLines}\n`;
      const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `india-research-${new Date().toISOString().slice(0, 10)}.md`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch {
      // ignore download errors
    }
  };

  const handleImprovePrompt = async () => {
    const isHomeScreen = activeThread.messages.length === 0;
    const raw = (isHomeScreen ? heroCommandInput : input).trim();
    if (!raw || isImprovingPrompt) return;
    setIsImprovingPrompt(true);
    try {
      const data = await resilientJsonFetch<{ improvedPrompt?: string }>(
        '/api/features/prompt-improve',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: raw,
            mode: isHomeScreen ? heroMode : activeThread.mode,
            language: settings.language,
          }),
        },
        0,
        15000
      );
      if (data.improvedPrompt) {
        if (isHomeScreen) {
          setHeroCommandInput(data.improvedPrompt);
        } else {
          setInput(data.improvedPrompt);
          window.setTimeout(() => {
            if (textareaRef.current) {
              textareaRef.current.style.height = 'auto';
              textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 120)}px`;
            }
          }, 30);
        }
      }
    } catch {
      // keep existing text on transient error
    } finally {
      setIsImprovingPrompt(false);
    }
  };

  const handleExportFullChat = () => {
    if (!activeThread || activeThread.messages.length === 0) return;
    try {
      const lines = activeThread.messages.map((m) => {
        const who = m.role === 'user' ? '### You' : '### INDIA AI';
        return `${who}\n\n${m.content || ''}`;
      });
      const md = `# ${activeThread.title || 'INDIA Chat'}\n_Exported: ${new Date().toLocaleString()}_\n\n---\n\n${lines.join('\n\n---\n\n')}\n`;
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `india-chat-${new Date().toISOString().slice(0, 10)}.md`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch {
      // ignore download errors
    }
  };

  const handlePrintReportPdf = (msg: ChatMessage) => {
    try {
      const escapeHtml = (str: string) =>
        str
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');

      const lines = msg.content.split('\n').map((raw) => {
        const line = raw.trimEnd();
        if (line.startsWith('### ')) return `<h3>${escapeHtml(line.slice(4))}</h3>`;
        if (line.startsWith('## ')) return `<h2>${escapeHtml(line.slice(3))}</h2>`;
        if (line.startsWith('# ')) return `<h1>${escapeHtml(line.slice(2))}</h1>`;
        if (line.startsWith('- ') || line.startsWith('* ')) {
          return `<li>${escapeHtml(line.slice(2))}</li>`;
        }
        if (!line.trim()) return '<div class="spacer"></div>';
        return `<p>${escapeHtml(line)}</p>`;
      });

      const sourcesHtml = msg.webSources?.length
        ? `<hr/><h3>Verified Sources</h3><ul>${msg.webSources
            .map(
              (s) =>
                `<li><strong>${escapeHtml(s.title || 'Source')}</strong>: ${escapeHtml(s.uri)}</li>`
            )
            .join('')}</ul>`
        : '';

      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.style.opacity = '0';
      iframe.setAttribute('aria-hidden', 'true');
      document.body.appendChild(iframe);

      const doc = iframe.contentWindow?.document;
      if (!doc) {
        iframe.remove();
        return;
      }
      doc.open();
      doc.write(`<!doctype html><html><head><title>INDIA Research Dossier</title><style>
        body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; line-height: 1.55; padding: 28px; max-width: 780px; margin: 0 auto; }
        .hdr { border-bottom: 2px solid #2563eb; padding-bottom: 10px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: baseline; }
        .brand { font-size: 18px; font-weight: 800; color: #1d4ed8; letter-spacing: 0.04em; }
        .meta { font-size: 11px; color: #64748b; }
        h1 { font-size: 20px; margin: 16px 0 8px; }
        h2 { font-size: 16px; margin: 14px 0 6px; color: #1e293b; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
        h3 { font-size: 14px; margin: 12px 0 4px; color: #334155; }
        p { margin: 4px 0 8px; font-size: 13px; white-space: pre-wrap; }
        li { margin: 3px 0 4px 18px; font-size: 13px; }
        .spacer { height: 6px; }
        hr { border: 0; border-top: 1px solid #cbd5e1; margin: 18px 0; }
      </style></head><body>
        <div class="hdr"><span class="brand">INDIA · Research Dossier</span><span class="meta">${escapeHtml(
          new Date().toLocaleString()
        )}</span></div>
        ${lines.join('')}
        ${sourcesHtml}
      </body></html>`);
      doc.close();

      window.setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch {
          // ignore
        }
        window.setTimeout(() => {
          iframe.remove();
        }, 1500);
      }, 150);
    } catch {
      // ignore print errors
    }
  };

  const handleCloudPush = async () => {
    if (syncBusy) return;
    if (syncPin.trim().length < 4) {
      setCloudSyncStatus({ type: 'err', text: 'Kam se kam 4-character Secret PIN daalein.' });
      return;
    }
    setSyncBusy(true);
    setCloudSyncStatus(null);
    try {
      const stores: Record<string, string> = {};
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && (k.startsWith('india_') || k.startsWith('aether_')) && k !== 'india_sync_id_v1') {
          const v = window.localStorage.getItem(k);
          if (v !== null) stores[k] = v;
        }
      }
      const res = await fetch('/api/sync/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          syncCode: syncCode.trim() || undefined,
          pin: syncPin.trim(),
          deviceLabel: navigator.platform || 'Web Device',
          stores,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        syncCode?: string;
        storeCount?: number;
        error?: string;
      };
      if (!res.ok || !json.syncCode) {
        throw new Error(json.error || 'Cloud Vault Push failed.');
      }
      setSyncCode(json.syncCode);
      try {
        window.localStorage.setItem('india_sync_id_v1', json.syncCode);
      } catch {
        // ignore storage quota
      }
      setCloudSyncStatus({
        type: 'ok',
        text: `Encrypted & synced ${json.storeCount ?? Object.keys(stores).length} stores (${json.syncCode}).`,
      });
    } catch (err) {
      setCloudSyncStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Cloud Sync Push failed.',
      });
    } finally {
      setSyncBusy(false);
    }
  };

  const handleCloudPull = async () => {
    if (syncBusy) return;
    if (!syncCode.trim()) {
      setCloudSyncStatus({ type: 'err', text: 'Apna Sync ID (INDIA-XXXX-XXXX) daalein.' });
      return;
    }
    if (syncPin.trim().length < 4) {
      setCloudSyncStatus({ type: 'err', text: 'Apna 4+ char Secret PIN daalein.' });
      return;
    }
    setSyncBusy(true);
    setCloudSyncStatus(null);
    try {
      const res = await fetch('/api/sync/pull', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          syncCode: syncCode.trim(),
          pin: syncPin.trim(),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        syncCode?: string;
        data?: Record<string, string>;
        stores?: Record<string, string>;
        error?: string;
      };
      const restored = json.data || json.stores;
      if (!res.ok || !restored) {
        throw new Error(json.error || 'Could not restore from Cloud Vault.');
      }
      let count = 0;
      for (const [k, v] of Object.entries(restored)) {
        if ((k.startsWith('india_') || k.startsWith('aether_')) && typeof v === 'string') {
          window.localStorage.setItem(k, v);
          count++;
        }
      }
      const nextCode = json.syncCode || syncCode.trim().toUpperCase();
      setSyncCode(nextCode);
      try {
        window.localStorage.setItem('india_sync_id_v1', nextCode);
      } catch {
        // ignore
      }
      setSettings(safeReadSettings());
      setThreads(safeReadThreads());
      setHealthSnapshot(safeReadHealthLog());
      setCloudSyncStatus({
        type: 'ok',
        text: `Restored ${count} encrypted stores from ${nextCode}!`,
      });
    } catch (err) {
      setCloudSyncStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Cloud Sync Pull failed.',
      });
    } finally {
      setSyncBusy(false);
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

  const spaceEnabled = settings.spaceWallpaper !== false;
  const spaceSpeed = settings.spaceSpeed === 'warp' ? 'warp' : 'calm';
  const spaceTheme = settings.spaceTheme || 'cosmic_space';
  const voiceReactiveLevel = voiceCallOpen
    ? modalVoiceLevel
    : playingMessageId
    ? 0.55
    : 0;

  if (sharedAppId) {
    const exitSharedMode = (openInBuilder = false) => {
      try {
        const cleanUrl = `${window.location.pathname}`;
        window.history.replaceState({}, '', cleanUrl);
      } catch {
        // ignore history errors
      }
      if (openInBuilder && sharedAppData) {
        setAppBuilderSeed(sharedAppData);
        setRequestedApp('app_builder');
        setActiveView('apps');
      } else {
        setActiveView('chat');
      }
      setSharedAppId(null);
    };

    return (
      <div className="h-[100dvh] flex flex-col bg-slate-950 text-white">
        <header className="h-14 shrink-0 border-b border-slate-800 bg-slate-900/95 px-3 sm:px-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => exitSharedMode(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>INDIA Home</span>
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-bold truncate">
                  {sharedAppData?.title || 'Shared INDIA Mini-App'}
                </h1>
                {sharedAppData?.category && (
                  <span className="rounded bg-emerald-500/20 border border-emerald-500/40 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300 shrink-0">
                    {sharedAppData.category}
                  </span>
                )}
              </div>
              {sharedAppData?.tagline && (
                <p className="text-[11px] text-slate-400 truncate">{sharedAppData.tagline}</p>
              )}
            </div>
          </div>

          {sharedAppData && (
            <button
              type="button"
              onClick={() => exitSharedMode(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white shrink-0"
            >
              <Blocks className="w-3.5 h-3.5" />
              <span>Open in App Builder</span>
            </button>
          )}
        </header>

        <div className="flex-1 flex flex-col min-h-0 bg-white dark:bg-slate-950">
          {sharedAppLoading ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 text-slate-300">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
              <p className="text-sm font-medium">Loading shared mini-app...</p>
            </div>
          ) : sharedAppError || !sharedAppData ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <Link2 className="w-8 h-8 text-slate-500" />
              <p className="text-sm font-semibold text-slate-200">
                {sharedAppError || 'Shared mini-app nahi mila.'}
              </p>
              <button
                type="button"
                onClick={() => exitSharedMode(false)}
                className="rounded-xl bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-semibold text-white"
              >
                Open INDIA Workspace
              </button>
            </div>
          ) : (
            <iframe
              title={sharedAppData.title}
              srcDoc={sharedAppData.html}
              sandbox="allow-scripts allow-forms"
              className="flex-1 w-full border-0 bg-white"
            />
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative h-[100dvh] flex flex-col overflow-hidden text-slate-900 dark:text-slate-100 ${
        spaceEnabled ? 'bg-slate-100 dark:bg-[#010514]' : 'bg-[#FAFAFA] dark:bg-[#010514]'
      }`}
    >
      <SpaceWallpaper3D
        enabled={spaceEnabled && activeView === 'telescope'}
        theme={settings.theme}
        speed={spaceSpeed}
        spaceTheme={spaceTheme}
        voiceLevel={voiceReactiveLevel}
      />

      {/* Subtle Edge Cosmic Glow Across Full-Screen Laptop, Tablet & Phone */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 hidden dark:block shadow-[inset_0_0_95px_rgba(37,99,235,0.36)]"
      />

      {/* Full-Screen App Workspace (100% Edge-to-Edge on Laptop, iPad & Phone) */}
      <div className="relative z-10 w-full flex-1 min-h-0 flex flex-col overflow-hidden bg-white dark:bg-[#02081B]">

      {/* Compact Top Navigation Bar (1:1 Mockup Header Across All Viewports) */}
      <header
        className={`h-14 shrink-0 px-3.5 sm:px-6 flex items-center justify-between gap-2 z-30 max-w-full transition-colors ${
          activeView === 'chat' && activeThread.messages.length === 0
            ? 'absolute top-0 inset-x-0 border-b border-transparent bg-transparent'
            : spaceEnabled
            ? 'relative border-b border-sky-400/20 bg-white/92 dark:bg-[#020816]/88 backdrop-blur-md'
            : 'relative border-b border-sky-400/20 bg-white/96 dark:bg-[#030A1B]/96 backdrop-blur-md'
        }`}
      >
        {/* Zone 1: Drawer toggle / Back to Home + Glowing Circular INDIA Wordmark */}
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink-0">
          {activeView === 'chat' && activeThread.messages.length > 0 ? (
            <button
              type="button"
              onClick={openHomeScreen}
              className="p-1.5 rounded-xl text-slate-700 dark:text-sky-100 hover:bg-sky-50 dark:hover:bg-sky-950/60 min-w-[38px] min-h-[38px] flex items-center justify-center shrink-0"
              aria-label="Back to Home"
              title="Back to Home"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              className="p-1.5 rounded-xl text-slate-600 dark:text-white/95 hover:bg-sky-50 dark:hover:bg-sky-950/60 min-w-[38px] min-h-[38px] flex items-center justify-center shrink-0"
              aria-label="Open Settings & Chats Drawer"
              title="Settings & Chats"
            >
              <Menu className="w-5 h-5" />
            </button>
          )}
          <button
            type="button"
            onClick={openHomeScreen}
            title="INDIA Home Screen"
            className="inline-flex items-center gap-2.5 font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            <span className="w-8 h-8 rounded-full shrink-0 border-[2px] border-cyan-400 bg-[#030B22] shadow-[0_0_16px_rgba(34,211,238,0.75),inset_0_0_10px_rgba(56,189,248,0.35)] flex items-center justify-center">
              <span className="font-serif text-[17px] font-bold leading-none text-cyan-200 drop-shadow-[0_0_8px_rgba(103,232,249,0.9)]">
                I
              </span>
            </span>
            <span className="tracking-wide">INDIA</span>
          </button>
        </div>

        {/* Zone 3: 1-Tap Normal <-> Pro India Switch + Compact Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (proIndiaMode) switchToNormalMode();
              else activateProIndiaMode();
            }}
            title={
              proIndiaMode
                ? 'Pro India Voice Active — Tap to switch to Normal Mode'
                : 'Normal Mode — Tap to start Pro India Hands-Free Voice'
            }
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-semibold transition-all whitespace-nowrap shrink-0 min-h-[36px] ${
              proIndiaMode
                ? 'bg-gradient-to-r from-[#1D6BFF] to-[#06B6D4] text-white shadow-[0_0_14px_rgba(6,182,212,0.5)]'
                : 'border border-sky-400/35 bg-sky-50/80 dark:bg-[#08173B]/90 text-slate-700 dark:text-sky-100 hover:border-cyan-400'
            }`}
          >
            <AudioLines className="w-3.5 h-3.5 shrink-0" />
            <span>{proIndiaMode ? 'Pro' : 'Normal'}</span>
          </button>

          {activeView === 'chat' && activeThread.messages.length > 0 ? (
            <>
              <button
                type="button"
                onClick={() => handleNewChat('chat')}
                aria-label="Start New Chat"
                className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/65 bg-sky-50 dark:bg-[#061435]/90 px-3 py-1.5 text-xs font-semibold text-sky-700 dark:text-white shadow-[0_0_16px_rgba(56,189,248,0.28)] hover:border-cyan-300 transition-all whitespace-nowrap shrink-0 min-h-[38px]"
              >
                <SquarePen className="w-3.5 h-3.5 shrink-0" />
                <span>New Chat</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDrawerTab('chats');
                  setSidebarOpen((v) => !v);
                }}
                className="p-2 rounded-xl text-slate-600 dark:text-sky-100 hover:bg-sky-50 dark:hover:bg-sky-950/60 min-w-[38px] min-h-[38px] flex items-center justify-center shrink-0"
                aria-label="Open Settings & Chats Drawer"
                title="Settings & Chats"
              >
                <MoreVertical className="w-4.5 h-4.5" />
              </button>
            </>
          ) : (
            <>
              {welcomeMusicPlaying && (
                <button
                  type="button"
                  onClick={() => welcomeMusicEngine.stop()}
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-blue-50 dark:bg-blue-950/60 px-2.5 py-2 text-xs font-medium text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-950 transition-colors min-h-[38px] whitespace-nowrap shrink-0"
                  title="Pause Welcome Music"
                  aria-label="Pause Welcome Music"
                >
                  <Music className="w-3.5 h-3.5 shrink-0" />
                  <span>Pause Music</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setRemindersOpen(true)}
                className="relative inline-flex items-center gap-1 rounded-xl px-2 py-2 text-xs font-medium text-slate-600 dark:text-sky-100 hover:bg-sky-50 dark:hover:bg-sky-950/50 transition-colors min-w-[38px] min-h-[38px] justify-center shrink-0"
                title="Smart Reminders & Alerts"
                aria-label="Open Reminders"
              >
                <Bell className="w-4.5 h-4.5 shrink-0" />
                {pendingReminderCount > 0 && (
                  <span className="text-[11px] font-semibold text-sky-600 dark:text-cyan-400 tabular-nums">
                    {pendingReminderCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() =>
                  setSettings((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' }))
                }
                className="p-2 rounded-xl text-slate-600 dark:text-sky-100 hover:bg-sky-50 dark:hover:bg-sky-950/50 min-w-[38px] sm:min-w-[40px] min-h-[38px] sm:min-h-[40px] flex items-center justify-center shrink-0"
                aria-label="Toggle theme"
              >
                {settings.theme === 'dark' ? <Sun className="w-4.5 h-4.5" /> : <Moon className="w-4.5 h-4.5" />}
              </button>
              <button
                type="button"
                onClick={() => handleNewChat('chat')}
                aria-label="Start New Chat"
                className="inline-flex items-center gap-1 sm:gap-1.5 rounded-full bg-gradient-to-r from-[#1D6BFF] to-[#2979FF] shadow-[0_0_20px_rgba(37,99,235,0.68)] hover:shadow-[0_0_24px_rgba(56,189,248,0.75)] px-3.5 sm:px-4 py-1.5 sm:py-2 text-xs font-semibold text-white transition-all whitespace-nowrap shrink-0 min-h-[36px] sm:min-h-[38px]"
              >
                <Plus className="w-3.5 h-3.5 shrink-0 stroke-[2.5]" />
                <span>New</span>
              </button>
            </>
          )}
        </div>
      </header>

      {/* Main Workspace Area */}
      <div className="flex-1 flex min-h-0 relative z-10">
        {/* Slide-Out Drawer Backdrop */}
        {sidebarOpen && (
          <div
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 z-30 bg-black/55 backdrop-blur-[2px]"
          />
        )}

        {/* Slide-Out Screen 5 Settings, Profile, Chats & Cloud Sync Drawer */}
        <aside
          className={`fixed inset-y-0 left-0 z-40 w-full sm:w-[400px] border-r border-sky-400/25 flex flex-col transition-transform duration-200 shadow-2xl backdrop-blur-xl ${
            spaceEnabled
              ? 'bg-white/96 dark:bg-[#030A1D]/98'
              : 'bg-white dark:bg-[#050E24]'
          } ${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {/* Screen 5 Top Bar */}
          <div className="p-3 border-b border-sky-400/20 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="p-1.5 rounded-lg text-slate-600 dark:text-sky-200 hover:bg-sky-50 dark:hover:bg-sky-950/60"
                aria-label="Back"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <span className="w-7 h-7 rounded-full shrink-0 border-[2px] border-cyan-400 bg-[#030B22] shadow-[0_0_12px_rgba(34,211,238,0.75)] flex items-center justify-center">
                <span className="font-serif text-[14px] font-bold leading-none text-cyan-200">
                  I
                </span>
              </span>
              <span className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
                Settings
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSettingsOpen((v) => !v)}
                className={`p-2 rounded-lg min-w-[36px] min-h-[36px] flex items-center justify-center ${
                  settingsOpen
                    ? 'text-cyan-500 bg-sky-50 dark:bg-sky-950/60'
                    : 'text-slate-500 dark:text-sky-200'
                }`}
                title="Advanced Settings & Cloud Vault"
                aria-label="Advanced Settings"
              >
                <SettingsIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="p-2 rounded-lg text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-sky-950/60 min-w-[36px] min-h-[36px] flex items-center justify-center"
                aria-label="Close drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Settings | Chats Switcher */}
          <div className="px-3 pt-2.5 pb-1 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setDrawerTab('settings')}
              className={`h-8 rounded-full text-xs font-semibold transition-all ${
                drawerTab === 'settings'
                  ? 'india-glow-cta text-white'
                  : 'india-cosmic-card bg-slate-50 dark:bg-[#081534] text-slate-700 dark:text-sky-100'
              }`}
            >
              Settings
            </button>
            <button
              type="button"
              onClick={() => setDrawerTab('chats')}
              className={`h-8 rounded-full text-xs font-semibold transition-all ${
                drawerTab === 'chats'
                  ? 'india-glow-cta text-white'
                  : 'india-cosmic-card bg-slate-50 dark:bg-[#081534] text-slate-700 dark:text-sky-100'
              }`}
            >
              Chats ({threads.length})
            </button>
          </div>

          {/* Screen 5 Profile + 5 Clean Preference Rows */}
          {drawerTab === 'settings' ? (
            <div className="flex-1 overflow-y-auto p-3 space-y-3">
              {/* Glowing Profile Card + Profile Mode Chooser (Normal Mode vs Pro India Mode) */}
              <div className="india-cosmic-card rounded-2xl bg-slate-50/90 dark:bg-[#081534]/95 p-3 space-y-3">
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative shrink-0">
                      {currentUser?.photoURL ? (
                        <img
                          src={currentUser.photoURL}
                          alt={currentUser.displayName || 'User'}
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-full object-cover ring-2 ring-cyan-400/80"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-full india-glow-cta text-white flex items-center justify-center">
                          <Crown className="w-6 h-6" />
                        </div>
                      )}
                      <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-amber-400 text-[#040B1A] flex items-center justify-center ring-2 ring-white dark:ring-[#081534]">
                        <Crown className="w-2.5 h-2.5" />
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      {editingProfileName ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const saved = saveUserProfileName(profileNameDraft);
                            setCustomProfileName(saved);
                            setEditingProfileName(false);
                          }}
                          className="flex items-center gap-1.5"
                        >
                          <input
                            type="text"
                            value={profileNameDraft}
                            onChange={(e) => setProfileNameDraft(e.target.value)}
                            placeholder="Apna naam likhein..."
                            maxLength={60}
                            autoFocus
                            className="h-8 flex-1 min-w-0 rounded-lg border border-cyan-400/50 bg-white dark:bg-[#05102A] px-2 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="h-8 px-2.5 rounded-lg bg-sky-600 text-white text-[11px] font-semibold shrink-0"
                          >
                            Save
                          </button>
                        </form>
                      ) : (
                        <>
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {resolvedUserName}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setProfileNameDraft(customProfileName || resolvedUserName);
                                setEditingProfileName(true);
                              }}
                              aria-label="Edit your profile name"
                              title="Naam badlein"
                              className="p-1 rounded-md text-slate-400 hover:text-cyan-500 shrink-0"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                          </div>
                          <div className="text-[11px] text-sky-600 dark:text-sky-300 truncate">
                            {currentUser ? `${currentUser.email || 'Cloud Sync Active'}` : 'Local Profile · Tap pencil to rename'}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRewardsOpen(true)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-400 shrink-0"
                    title="Streak & Rewards"
                    aria-label="Streak & Rewards"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Normal Mode vs Pro India Mode Selector Inside Profile */}
                <div className="pt-2 border-t border-sky-400/15 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-sky-200/85">
                    <span>App Mode</span>
                    <span className={proIndiaMode ? 'text-cyan-500 dark:text-cyan-300' : 'text-slate-500 dark:text-sky-200/70'}>
                      {proIndiaMode ? 'Pro India Voice' : 'Normal Mode'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        switchToNormalMode();
                        setSidebarOpen(false);
                      }}
                      className={`h-9 rounded-xl px-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                        !proIndiaMode
                          ? 'india-glow-cta text-white shadow-sm'
                          : 'border border-sky-400/20 bg-white dark:bg-[#05102A] text-slate-700 dark:text-sky-100 hover:border-cyan-400/50'
                      }`}
                    >
                      <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                      <span>Normal Mode</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        activateProIndiaMode();
                        setSidebarOpen(false);
                      }}
                      className={`h-9 rounded-xl px-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                        proIndiaMode
                          ? 'bg-gradient-to-r from-[#1D6BFF] to-[#06B6D4] text-white shadow-[0_0_16px_rgba(6,182,212,0.45)]'
                          : 'border border-sky-400/20 bg-white dark:bg-[#05102A] text-slate-700 dark:text-sky-100 hover:border-cyan-400/50'
                      }`}
                    >
                      <AudioLines className="w-3.5 h-3.5 shrink-0" />
                      <span>Pro India Mode</span>
                    </button>
                  </div>
                  <p className="text-[10.5px] text-slate-500 dark:text-sky-200/70 leading-snug">
                    {proIndiaMode
                      ? 'Bolkar Apps, features aur search kholein — answers khud padhega.'
                      : 'Default tap & type mode — full voice hands-free ke liye Pro India chunein.'}
                  </p>
                </div>
              </div>

              {/* 5 Crisp Settings Rows matching Screen 5 */}
              <div className="india-cosmic-card rounded-2xl bg-white/95 dark:bg-[#07122E]/92 divide-y divide-sky-400/15 overflow-hidden">
                {/* 1. Appearance */}
                <button
                  type="button"
                  onClick={() =>
                    setSettings((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' }))
                  }
                  className="w-full px-3.5 py-3 flex items-center justify-between gap-2 text-left hover:bg-sky-50/50 dark:hover:bg-[#0C1B42]/70 transition-colors"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="w-8 h-8 rounded-full bg-indigo-500/15 text-indigo-500 dark:text-indigo-300 flex items-center justify-center shrink-0">
                      <Moon className="w-4 h-4" />
                    </span>
                    <span className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">Appearance</div>
                      <div className="text-[11px] text-slate-500 dark:text-sky-200/70">Dark / Light Mode</div>
                    </span>
                  </span>
                  <span
                    className={`w-10 h-5 rounded-full flex items-center px-0.5 transition-colors shrink-0 ${
                      settings.theme === 'dark' ? 'bg-sky-500 justify-end' : 'bg-slate-300 justify-start'
                    }`}
                  >
                    <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
                  </span>
                </button>

                {/* 2. Language */}
                <div className="px-3.5 py-3 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="w-8 h-8 rounded-full bg-sky-500/15 text-sky-500 dark:text-cyan-300 flex items-center justify-center shrink-0">
                      <Globe className="w-4 h-4" />
                    </span>
                    <span className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">Language</div>
                      <div className="text-[11px] text-slate-500 dark:text-sky-200/70">English / हिन्दी / Mirror</div>
                    </span>
                  </span>
                  <select
                    aria-label="App Language"
                    value={settings.language}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, language: e.target.value as LanguagePreference }))
                    }
                    className="h-8 rounded-lg border border-sky-400/25 bg-slate-50 dark:bg-[#0A183D] px-2 text-[11px] font-semibold text-slate-800 dark:text-sky-100 focus:outline-none max-w-[110px]"
                  >
                    {QUICK_LANGUAGES.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 3. Notifications */}
                <div className="w-full px-3.5 py-3 flex items-center justify-between gap-2 hover:bg-sky-50/50 dark:hover:bg-[#0C1B42]/70 transition-colors">
                  <button
                    type="button"
                    onClick={() => {
                      setRemindersOpen(true);
                      setSidebarOpen(false);
                    }}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left"
                  >
                    <span className="w-8 h-8 rounded-full bg-amber-500/15 text-amber-500 dark:text-amber-300 flex items-center justify-center shrink-0">
                      <Bell className="w-4 h-4" />
                    </span>
                    <span className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">Notifications</div>
                      <div className="text-[11px] text-slate-500 dark:text-sky-200/70">
                        App Alerts{pendingReminderCount > 0 ? ` (${pendingReminderCount})` : ''}
                      </div>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={notificationsEnabled}
                    aria-label="Toggle App Notifications"
                    onClick={() => {
                      const next = !notificationsEnabled;
                      setNotificationsEnabled(next);
                      const updated = setSingleAppPermission('notifications', next);
                      setAppPermissions(updated);
                    }}
                    className={`w-10 h-5 rounded-full flex items-center px-0.5 transition-colors shrink-0 ${
                      notificationsEnabled ? 'bg-sky-500 justify-end' : 'bg-slate-300 justify-start'
                    }`}
                  >
                    <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
                  </button>
                </div>

                {/* 4. Privacy & Security */}
                <button
                  type="button"
                  onClick={() => {
                    if (pinConfig.enabled) setAppLocked(true);
                    else setPinSetupOpen(true);
                  }}
                  className="w-full px-3.5 py-3 flex items-center justify-between gap-2 text-left hover:bg-sky-50/50 dark:hover:bg-[#0C1B42]/70 transition-colors"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="w-8 h-8 rounded-full bg-emerald-500/15 text-emerald-500 dark:text-emerald-300 flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-4 h-4" />
                    </span>
                    <span className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">Privacy &amp; Security</div>
                      <div className="text-[11px] text-slate-500 dark:text-sky-200/70">
                        {pinConfig.enabled ? 'PIN Lock Active · Safe' : 'Your Data is Safe'}
                      </div>
                    </span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400 dark:text-sky-300 shrink-0" />
                </button>

                {/* 4b. INDIA Assistant (3-Step Voice Auth & Full-Screen Assistant) */}
                <button
                  type="button"
                  onClick={() => {
                    setIndiaAssistantOpen(true);
                    setSidebarOpen(false);
                  }}
                  className="w-full px-3.5 py-3 flex items-center justify-between gap-2 text-left hover:bg-sky-50/50 dark:hover:bg-[#0C1B42]/70 transition-colors min-h-[52px]"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="relative w-9 h-9 rounded-full bg-indigo-500/15 flex items-center justify-center shrink-0">
                      <img
                        src={indiaLogo}
                        alt="INDIA Assistant Logo"
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 rounded-full object-cover"
                      />
                      <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-blue-600 text-white flex items-center justify-center ring-2 ring-white dark:ring-[#07122E]">
                        <Mic className="w-2.5 h-2.5" />
                      </span>
                    </span>
                    <span className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">INDIA Assistant</div>
                      <div className="text-[11px] text-slate-500 dark:text-sky-200/70">
                        Your Personal AI Voice Assistant
                      </div>
                    </span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400 dark:text-sky-300 shrink-0" />
                </button>

                {/* 5. About INDIA */}
                <button
                  type="button"
                  onClick={() => {
                    setFounderOpen(true);
                    setSidebarOpen(false);
                  }}
                  className="w-full px-3.5 py-3 flex items-center justify-between gap-2 text-left hover:bg-sky-50/50 dark:hover:bg-[#0C1B42]/70 transition-colors"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="w-8 h-8 rounded-full bg-cyan-500/15 text-cyan-500 dark:text-cyan-300 flex items-center justify-center shrink-0">
                      <Info className="w-4 h-4" />
                    </span>
                    <span className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">About INDIA</div>
                      <div className="text-[11px] text-slate-500 dark:text-sky-200/70">Version 2.0.0</div>
                    </span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400 dark:text-sky-300 shrink-0" />
                </button>
              </div>

              {/* App Permissions Control Center Inside Profile (Turn Any Permission ON/OFF Anytime) */}
              <div className="india-cosmic-card rounded-2xl bg-white/95 dark:bg-[#07122E]/92 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      App Permissions
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-sky-200/70">
                      Yahan se koi bhi permission band ya chalu karein
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAppPermissions(disableAllAppPermissions())}
                    className="text-[11px] font-semibold text-rose-600 dark:text-rose-300 hover:underline shrink-0"
                  >
                    Sab Band Karein
                  </button>
                </div>

                <div className="divide-y divide-sky-400/15">
                  {(
                    [
                      { key: 'microphone', label: 'Microphone (Voice)', icon: Mic },
                      { key: 'camera', label: 'Camera (Photo/Video)', icon: Camera },
                      { key: 'gallery', label: 'Phone Gallery & Files', icon: Images },
                      { key: 'location', label: 'Location (GPS)', icon: MapPin },
                      { key: 'notifications', label: 'Notifications', icon: Bell },
                    ] as { key: PermissionKey; label: string; icon: React.ComponentType<{ className?: string }> }[]
                  ).map((perm) => {
                    const PIcon = perm.icon;
                    const enabled = appPermissions[perm.key];
                    return (
                      <button
                        key={perm.key}
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        onClick={() => setAppPermissions(setSingleAppPermission(perm.key, !enabled))}
                        className="w-full py-2 flex items-center justify-between gap-2 text-left min-h-[44px]"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <PIcon className="w-4 h-4 text-sky-500 dark:text-cyan-300 shrink-0" />
                          <span className="text-xs font-medium text-slate-800 dark:text-sky-100 truncate">
                            {perm.label}
                          </span>
                        </span>
                        <span
                          className={`w-10 h-5 rounded-full flex items-center px-0.5 transition-colors shrink-0 ${
                            enabled ? 'bg-sky-500 justify-end' : 'bg-slate-300 dark:bg-slate-700 justify-start'
                          }`}
                        >
                          <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Screen 5 Gradient Action Pill (Sign In / Logout) */}
              {currentUser ? (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void handleSignOut()}
                  className="w-full h-11 rounded-full bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-[0_6px_22px_rgba(37,99,235,0.45)] hover:opacity-95"
                >
                  <span>Logout</span>
                  <LogOut className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={authBusy || settings.lockInDevice}
                  onClick={() => void handleSignInGoogle()}
                  className="w-full h-11 rounded-full bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-[0_6px_22px_rgba(37,99,235,0.45)] hover:opacity-95 disabled:opacity-50"
                >
                  {authBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
                  <span>Sign in · Cloud Sync</span>
                </button>
              )}

              {/* Subtle Advanced Settings & Utilities Trigger */}
              <button
                type="button"
                onClick={() => setSettingsOpen((v) => !v)}
                className="w-full flex items-center justify-between rounded-xl px-3 py-2 text-[11px] font-medium text-slate-500 dark:text-sky-200/75 hover:bg-sky-50/40 dark:hover:bg-[#081534]/70 transition-colors"
              >
                <span className="inline-flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{settingsOpen ? 'Hide Advanced Tools & Cloud Vault' : 'More Settings, Voice & Cloud Vault'}</span>
                </span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${settingsOpen ? 'rotate-180' : ''}`} />
              </button>
            </div>
          ) : (
            <div className="p-3 space-y-2 border-b border-sky-400/15">
              <button
                type="button"
                onClick={() => {
                  handleNewChat('chat');
                  setSidebarOpen(false);
                }}
                className="w-full h-10 rounded-full india-glow-cta text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all"
              >
                <Plus className="w-4 h-4" />
                <span>New Chat</span>
              </button>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={threadFilter}
                  onChange={(e) => setThreadFilter(e.target.value)}
                  placeholder="Filter chats..."
                  className="w-full h-9 pl-8 pr-3 rounded-full border border-sky-400/25 bg-slate-50 dark:bg-[#091532] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/35"
                />
              </div>
            </div>
          )}

          {drawerTab === 'chats' && (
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
                  className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-xs cursor-pointer transition-colors min-h-[42px] ${
                    isSelected
                      ? 'bg-blue-50/90 dark:bg-blue-950/45 text-blue-700 dark:text-blue-200 font-semibold'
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
          )}

          {settingsOpen && (
          <div className="p-3 border-t border-sky-400/20 space-y-2 max-h-[46vh] overflow-y-auto">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-3 text-xs">
                <div className="space-y-1">
                  <label className="text-slate-500 dark:text-slate-400">Dialect &amp; Language Mirroring</label>
                  <select
                    value={settings.language}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, language: e.target.value as LanguagePreference }))
                    }
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-slate-900 dark:text-white"
                  >
                    <option value="mirror">Mirror User (All Languages Auto)</option>
                    <option value="hinglish">Hinglish (Roman Hindi)</option>
                    <option value="bhojpuri">Bhojpuri (भोजपुरी)</option>
                    <option value="marathi">Marathi (मराठी)</option>
                    <option value="tamil">Tamil (தமிழ்)</option>
                    <option value="punjabi">Punjabi (ਪੰਜਾਬੀ)</option>
                    <option value="haryanvi">Haryanvi (हरियाणवी)</option>
                    <option value="gujarati">Gujarati (ગુજરાતી)</option>
                    <option value="bengali">Bengali (বাংলা)</option>
                    <option value="maithili">Maithili (मैथिली)</option>
                    <option value="rajasthani">Rajasthani (राजस्थानी)</option>
                    <option value="hi">Hindi (हिन्दी)</option>
                    <option value="en">English</option>
                    <option value="Telugu">Telugu (తెలుగు)</option>
                    <option value="Kannada">Kannada (ಕನ್ನಡ)</option>
                    <option value="Malayalam">Malayalam (മലയാളം)</option>
                    <option value="Odia">Odia (ଓଡ଼ିଆ)</option>
                    <option value="Urdu">Urdu (اردو)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-slate-500 dark:text-slate-400">Voice &amp; Chat Personality</label>
                  <select
                    value={settings.dialectTone}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, dialectTone: e.target.value as DialectTone }))
                    }
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-slate-900 dark:text-white"
                  >
                    <option value="dost">Apna Dost (Local Slang &amp; Warmth)</option>
                    <option value="formal">Formal &amp; Respectful</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-slate-500 dark:text-slate-400">Apnapan &amp; Cultural Vibe</label>
                  <select
                    value={settings.culturalVibe}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, culturalVibe: e.target.value as CulturalVibe }))
                    }
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-slate-900 dark:text-white"
                  >
                    <option value="apna_yaar">Apna Best Friend (Desi &amp; Emotional)</option>
                    <option value="masti_humor">Desi Masti (Humor, Slang &amp; Jokes)</option>
                    <option value="sajjan_formal">Sajjan Formal (Warm Respectful)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-slate-500 dark:text-slate-400">Speed &amp; Reasoning</label>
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
                    <option value="instant">Turbo Instant (Fastest ~1-2s)</option>
                    <option value="balanced">Balanced Smart (~2-3s)</option>
                    <option value="deep">Deep Research (XHIGH Max)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-slate-500 dark:text-slate-400">Network &amp; Edge Privacy</label>
                  <select
                    value={settings.bandwidthMode}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, bandwidthMode: e.target.value as BandwidthMode }))
                    }
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-slate-900 dark:text-white"
                  >
                    <option value="auto">Auto-Detect (2G/3G/4G/Offline)</option>
                    <option value="lite">2G/3G Ultra-Low Bandwidth Mode</option>
                    <option value="offline">Zero-Internet Offline Engine</option>
                    <option value="edge">On-Device Edge AI (0ms · 0 Cloud)</option>
                  </select>
                </div>

                <div className="pt-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      setSettings((s) => ({ ...s, lockInDevice: !s.lockInDevice }))
                    }
                    className={`w-full flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                      settings.lockInDevice
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5" />
                      <span>Swadeshi Lock-in-Device</span>
                    </span>
                    <span>{settings.lockInDevice ? 'ON (0 KB)' : 'OFF'}</span>
                  </button>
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

                <div className="space-y-1.5 pt-1 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <label className="text-slate-500 dark:text-slate-400">3D Live Space Wallpaper</label>
                    <button
                      type="button"
                      onClick={() =>
                        setSettings((s) => ({
                          ...s,
                          spaceWallpaper: s.spaceWallpaper === false,
                        }))
                      }
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                        spaceEnabled
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {spaceEnabled ? 'ON (Live)' : 'OFF'}
                    </button>
                  </div>
                  {spaceEnabled && (
                    <div className="space-y-2">
                      <select
                        value={spaceTheme}
                        onChange={(e) =>
                          setSettings((s) => ({
                            ...s,
                            spaceTheme: e.target.value as SpaceTheme,
                          }))
                        }
                        aria-label="3D Wallpaper Theme"
                        className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs text-slate-900 dark:text-white"
                      >
                        <option value="cosmic_space">3D Space Cosmos (Nebula)</option>
                        <option value="solar_system">Solar System Orbit (Sun &amp; Planets)</option>
                        <option value="monsoon_night">Monsoon Night Rain 3D</option>
                        <option value="diwali_sky">Diwali Sky Lanterns 3D</option>
                      </select>

                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setSettings((s) => ({ ...s, spaceSpeed: 'calm' }))
                          }
                          className={`h-8 rounded-lg border text-[11px] font-medium ${
                            spaceSpeed === 'calm'
                              ? 'border-sky-600 bg-sky-600 text-white'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          Cosmic Drift
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setSettings((s) => ({ ...s, spaceSpeed: 'warp' }))
                          }
                          className={`h-8 rounded-lg border text-[11px] font-medium ${
                            spaceSpeed === 'warp'
                              ? 'border-indigo-600 bg-indigo-600 text-white'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          Warp Drive
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Color Themes + Elder Large-Font + PIN Lock */}
                <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="space-y-1">
                    <label className="text-slate-500 dark:text-slate-400">App Color Theme</label>
                    <select
                      value={settings.accentTheme || 'ocean'}
                      onChange={(e) =>
                        setSettings((s) => ({ ...s, accentTheme: e.target.value as AccentTheme }))
                      }
                      className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="ocean">Obsidian Blue (Default)</option>
                      <option value="saffron">Royal Saffron</option>
                      <option value="emerald">Cosmic Emerald</option>
                      <option value="cyber">Neon Cyber</option>
                      <option value="paper">Warm Paper Reading</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setSettings((s) => ({ ...s, largeTextMode: !s.largeTextMode }))
                    }
                    className={`w-full flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                      settings.largeTextMode
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <TypeIcon className="w-3.5 h-3.5" />
                      <span>Bade Akshar (Elder Easy Mode)</span>
                    </span>
                    <span>{settings.largeTextMode ? 'ON' : 'OFF'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPinSetupOpen(true)}
                    className="w-full flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-emerald-500" />
                      <span>4-Digit App Privacy PIN</span>
                    </span>
                    <span className="text-[11px] text-slate-500">{pinConfig.enabled ? 'Active' : 'Setup'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setNormalAutoSendVoice((v) => !v)}
                    className={`w-full flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                      normalAutoSendVoice
                        ? 'border-sky-600 bg-sky-600 text-white'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Mic className="w-3.5 h-3.5" />
                      <span>Normal Mic Auto-Send</span>
                    </span>
                    <span>{normalAutoSendVoice ? 'ON' : 'OFF'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setProAutoInterrupt((v) => !v)}
                    className={`w-full flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                      proAutoInterrupt
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Pro Voice Barge-In</span>
                    </span>
                    <span>{proAutoInterrupt ? 'ON' : 'OFF'}</span>
                  </button>
                </div>

                {/* Android PWA / APK Install Readiness */}
                <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="text-slate-500 dark:text-slate-400">
                    Install Phone App (PWA / APK Ready)
                  </div>
                  {deferredInstallPrompt ? (
                    <button
                      type="button"
                      onClick={() => {
                        void deferredInstallPrompt.prompt?.();
                        setDeferredInstallPrompt(null);
                      }}
                      className="w-full h-9 rounded-lg bg-gradient-to-r from-sky-600 to-cyan-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Install INDIA on Home Screen</span>
                    </button>
                  ) : (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                      Chrome menu &rarr; <strong>Add to Home Screen / Install App</strong> se full offline PWA install karein. Android Play Store APK wrap karne ke liye Bubblewrap TWA manifest taiyaar hai.
                    </p>
                  )}
                </div>

                {/* 1-Click Full Backup & Restore (.json) */}
                <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="text-slate-500 dark:text-slate-400">
                    Full App Backup (.json)
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          const dump: Record<string, string> = {};
                          for (let i = 0; i < window.localStorage.length; i++) {
                            const k = window.localStorage.key(i);
                            if (k && (k.startsWith('india_') || k.startsWith('aether_'))) {
                              const v = window.localStorage.getItem(k);
                              if (v !== null) dump[k] = v;
                            }
                          }
                          const payload = JSON.stringify(
                            { app: 'INDIA', exportedAt: new Date().toISOString(), data: dump },
                            null,
                            2
                          );
                          const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `india-backup-${new Date().toISOString().slice(0, 10)}.json`;
                          document.body.appendChild(a);
                          a.click();
                          a.remove();
                          window.setTimeout(() => URL.revokeObjectURL(url), 1500);
                          setBackupNotice(`Backup saved (${Object.keys(dump).length} stores).`);
                        } catch {
                          setBackupNotice('Backup export failed.');
                        }
                      }}
                      className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-[11px] font-semibold inline-flex items-center justify-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Download className="w-3 h-3" />
                      <span>Export JSON</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => backupImportRef.current?.click()}
                      className="h-8 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-[11px] font-semibold inline-flex items-center justify-center gap-1 hover:bg-blue-100 dark:hover:bg-blue-900/40"
                    >
                      <Upload className="w-3 h-3" />
                      <span>Restore JSON</span>
                    </button>
                  </div>
                  <input
                    ref={backupImportRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        try {
                          const parsed = JSON.parse(String(reader.result || '{}')) as {
                            data?: Record<string, unknown>;
                          };
                          const map = parsed?.data;
                          if (!map || typeof map !== 'object') {
                            setBackupNotice('Invalid INDIA backup file.');
                            return;
                          }
                          let count = 0;
                          for (const [k, v] of Object.entries(map)) {
                            if (
                              (k.startsWith('india_') || k.startsWith('aether_')) &&
                              typeof v === 'string'
                            ) {
                              window.localStorage.setItem(k, v);
                              count++;
                            }
                          }
                          setSettings(safeReadSettings());
                          setThreads(safeReadThreads());
                          setBackupNotice(`Restored ${count} stores successfully.`);
                        } catch {
                          setBackupNotice('Could not read backup JSON file.');
                        }
                      };
                      reader.readAsText(file);
                    }}
                    className="hidden"
                  />
                  {backupNotice && (
                    <p className="text-[10px] text-emerald-600 dark:text-emerald-400">
                      {backupNotice}
                    </p>
                  )}
                </div>

                {/* Cross-Device Encrypted Cloud Sync Vault */}
                <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-200">
                      <Cloud className="w-3.5 h-3.5 text-sky-500" />
                      <span>Cloud Vault Sync (Phone ↔ PC)</span>
                    </span>
                    <span className="text-[10px] font-mono text-sky-600 dark:text-sky-400">
                      AES-256
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={syncCode}
                      onChange={(e) => setSyncCode(e.target.value.toUpperCase())}
                      placeholder="Sync ID (auto or INDIA-XXXX-XXXX)"
                      className="flex-1 min-w-0 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-[11px] font-mono text-slate-900 dark:text-white"
                    />
                    {syncCode && (
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(syncCode);
                          setSyncCopied(true);
                          window.setTimeout(() => setSyncCopied(false), 1500);
                        }}
                        className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 text-[10px] font-medium shrink-0"
                        title="Copy Sync ID"
                      >
                        {syncCopied ? 'Copied' : 'Copy'}
                      </button>
                    )}
                  </div>

                  <input
                    type="password"
                    value={syncPin}
                    onChange={(e) => setSyncPin(e.target.value)}
                    placeholder="Secret PIN (4+ chars, never stored)"
                    className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-[11px] text-slate-900 dark:text-white"
                  />

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={syncBusy}
                      onClick={() => void handleCloudPush()}
                      className="h-8 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1"
                    >
                      {syncBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                      <span>Push to Cloud</span>
                    </button>
                    <button
                      type="button"
                      disabled={syncBusy}
                      onClick={() => void handleCloudPull()}
                      className="h-8 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/40 disabled:opacity-50 text-[11px] font-semibold inline-flex items-center justify-center gap-1"
                    >
                      {syncBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
                      <span>Pull from Cloud</span>
                    </button>
                  </div>

                  {cloudSyncStatus && (
                    <p
                      className={`text-[10px] leading-snug ${
                        cloudSyncStatus.type === 'ok'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {cloudSyncStatus.text}
                    </p>
                  )}
                </div>
              </div>
            {/* INDIA (Intelligent Network Digital Indian Assistance) Cloud Account & Sync */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 p-2.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
                  <Brain className="w-3.5 h-3.5 text-violet-500" />
                  <span>{currentUser ? 'INDIA Cloud Active' : 'INDIA Cloud Sync'}</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setRequestedApp('memory_vault');
                    setActiveView('apps');
                    setSidebarOpen(false);
                  }}
                  className="text-[10px] font-semibold text-violet-600 dark:text-violet-400 hover:underline"
                >
                  Memory ({aiMemories.length}) · Docs ({knowledgeDocs.length})
                </button>
              </div>

              {currentUser ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {currentUser.photoURL ? (
                        <img
                          src={currentUser.photoURL}
                          alt={currentUser.displayName || 'User'}
                          referrerPolicy="no-referrer"
                          className="w-6 h-6 rounded-full object-cover shrink-0 border border-slate-300 dark:border-slate-700"
                        />
                      ) : (
                        <User className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-slate-900 dark:text-white truncate">
                          {resolvedUserName}
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {currentUser.email}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => void handleSignOut()}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-500 shrink-0"
                      title="Sign Out"
                      aria-label="Sign Out"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={syncBusy || settings.lockInDevice}
                      onClick={() => void handleFirestoreVaultPush()}
                      className="h-7 rounded-lg bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white text-[10px] font-semibold inline-flex items-center justify-center gap-1"
                    >
                      {syncBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                      <span>Sync Cloud</span>
                    </button>
                    <button
                      type="button"
                      disabled={syncBusy || settings.lockInDevice}
                      onClick={() => void handleFirestoreVaultPull()}
                      className="h-7 rounded-lg border border-violet-300 dark:border-violet-800 bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 disabled:opacity-50 text-[10px] font-semibold inline-flex items-center justify-center gap-1"
                    >
                      {syncBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
                      <span>Restore</span>
                    </button>
                  </div>

                  {!settings.lockInDevice && (
                    <p className="text-[10px] text-emerald-600 dark:text-emerald-400 flex items-center justify-between gap-1 pt-0.5">
                      <span>Auto Multi-Device Sync ON</span>
                      <span className="text-slate-400">
                        {lastAutoSyncAt
                          ? new Date(lastAutoSyncAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : 'Active'}
                      </span>
                    </p>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  disabled={authBusy || settings.lockInDevice}
                  onClick={() => void handleSignInGoogle()}
                  className="w-full h-9 rounded-full india-glow-cta text-white disabled:opacity-50 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  {authBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogIn className="w-3.5 h-3.5" />}
                  <span>Sign in · INDIA Cloud Sync</span>
                </button>
              )}

              {authNotice && (
                <p
                  className={`text-[10px] leading-snug ${
                    authNotice.type === 'ok'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {authNotice.text}
                </p>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setRequestedApp('sos_safety');
                  setActiveView('apps');
                  setSidebarOpen(false);
                }}
                className="flex items-center justify-center gap-1 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 px-2 py-2 text-[11px] font-semibold text-red-700 dark:text-red-300 hover:bg-red-100/70 dark:hover:bg-red-950/50 min-h-[38px] whitespace-nowrap"
                title="Emergency SOS & 112"
              >
                <PhoneCall className="w-3.5 h-3.5 shrink-0" />
                <span>SOS 112</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveView('diagnostics');
                  setSidebarOpen(false);
                }}
                className="flex items-center justify-center gap-1 rounded-xl border border-slate-200 dark:border-slate-800 px-2 py-2 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 min-h-[38px] whitespace-nowrap"
                title="System Self-Heal & Logs"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Heal</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setSettings((s) => {
                    if (s.spaceWallpaper === false) {
                      return { ...s, spaceWallpaper: true, spaceSpeed: 'calm' };
                    }
                    if ((s.spaceSpeed || 'calm') === 'calm') {
                      return { ...s, spaceWallpaper: true, spaceSpeed: 'warp' };
                    }
                    return { ...s, spaceWallpaper: false, spaceSpeed: 'calm' };
                  })
                }
                className={`flex items-center justify-center gap-1 rounded-xl border px-2 py-2 text-[11px] font-medium min-h-[38px] whitespace-nowrap ${
                  spaceEnabled
                    ? 'border-sky-200 dark:border-sky-800/70 bg-sky-50/80 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
                title="Cycle 3D Space Wallpaper"
              >
                <Orbit className="w-3.5 h-3.5 shrink-0" />
                <span>{!spaceEnabled ? 'Space' : spaceSpeed === 'warp' ? 'Warp' : '3D'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setPromoteKitOpen(true);
                setSidebarOpen(false);
              }}
              className="w-full flex items-center justify-between gap-2 rounded-xl border border-cyan-400/45 bg-gradient-to-r from-cyan-500/15 to-blue-600/20 px-3 py-2 text-xs font-bold text-cyan-700 dark:text-cyan-200 hover:border-cyan-400 transition-all min-h-[40px]"
            >
              <span className="inline-flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-cyan-500 dark:text-cyan-300 shrink-0" />
                <span>Promote INDIA · Ad &amp; Posters</span>
              </span>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-700 dark:text-cyan-200">
                Viral Kit
              </span>
            </button>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setRequestedApp('video_ad');
                  setActiveView('apps');
                  setSidebarOpen(false);
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-blue-200/80 dark:border-blue-900/50 bg-blue-50/60 dark:bg-blue-950/25 px-2.5 py-2 text-[11px] font-medium text-blue-700 dark:text-blue-300 hover:bg-blue-100/60 dark:hover:bg-blue-950/45 min-h-[38px] whitespace-nowrap"
              >
                <Film className="w-3.5 h-3.5 shrink-0" />
                <span>Ad Studio</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setFounderOpen(true);
                  setSidebarOpen(false);
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-2.5 py-2 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 min-h-[38px] whitespace-nowrap"
              >
                <User className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>Founder</span>
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setCommandPaletteOpen(true);
                  setSidebarOpen(false);
                }}
                className="flex-1 h-9 rounded-xl india-cosmic-card bg-slate-50/80 dark:bg-[#081534]/90 px-3 text-[11px] font-semibold text-slate-700 dark:text-sky-100 inline-flex items-center justify-between"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Compass className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Quick Finder</span>
                </span>
                <span className="font-mono text-[10px] text-slate-400">⌘K</span>
              </button>
              <PWAInstallButton />
            </div>
          </div>
          )}
        </aside>

        {/* Active Center Viewport */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0">
          <Suspense
            fallback={
              activeView !== 'chat' ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-2.5 text-xs text-slate-500 dark:text-sky-200/75">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-600 dark:text-cyan-400" />
                  <span>Loading workspace...</span>
                </div>
              ) : null
            }
          >
            {activeView === 'search' && (
              <SearchEngineView
                language={settings.language}
                voice={settings.voice}
                dialectTone={settings.dialectTone}
                culturalVibe={settings.culturalVibe}
                bandwidthMode={settings.bandwidthMode}
                lockInDevice={settings.lockInDevice}
                savedCity={settings.savedCity}
                onSaveCity={(city) => setSettings((s) => ({ ...s, savedCity: city }))}
                onOpenEdgeVault={() => {
                  setRequestedApp('edge_ai');
                  setActiveView('apps');
                }}
                onOpenVisualLens={() => {
                  setRequestedApp('lens');
                  setActiveView('apps');
                }}
                onLaunchAppUrl={(url) => setActiveAppRunnerUrl(url)}
                onContinueInChat={handleContinueSearchInChat}
              />
            )}

            {activeView === 'apps' && (
              <GoogleAppsSuiteView
                language={settings.language}
                dialectTone={settings.dialectTone}
                voice={settings.voice}
                savedCity={settings.savedCity}
                bandwidthMode={settings.bandwidthMode}
                onChangeBandwidthMode={(mode) =>
                  setSettings((s) => ({ ...s, bandwidthMode: mode }))
                }
                lockInDevice={settings.lockInDevice}
                onToggleLockInDevice={(enabled) =>
                  setSettings((s) => ({ ...s, lockInDevice: enabled }))
                }
                currentUser={currentUser}
                onSignInGoogle={handleSignInGoogle}
                onSignOut={handleSignOut}
                onMemoriesChanged={(items) => setAiMemories(items)}
                onDocsChanged={(items) => setKnowledgeDocs(items)}
                onOpenInSearch={() => setActiveView('search')}
                resetSignal={appsResetSignal}
                initialApp={requestedApp}
                initialCategory={requestedAppCategory}
                initialRoomId={sharedRoomIdFromUrl}
                adStudioSeedPrompt={adStudioSeedPrompt}
                appBuilderSeed={appBuilderSeed}
                activeExpertId={activeExpert?.id || null}
                onActivateExpert={(expert) => {
                  setActiveExpert(expert);
                  setActiveView('chat');
                }}
                onLaunchBuilderSeed={(app) => {
                  setAppBuilderSeed(app);
                }}
                onLaunchAppUrl={(url) => setActiveAppRunnerUrl(url)}
              />
            )}

            {activeView === 'tools' && (
              <DailyToolsView
                onRunToolInChat={handleRunDailyToolInChat}
                onOpenStudioApp={(id) => {
                  setRequestedApp(id);
                  setActiveView('apps');
                }}
              />
            )}

            {activeView === 'diagnostics' && (
              <DiagnosticsView
                logs={healLogs}
                onRefreshLogs={() => setHealLogs(safeReadHealLogs())}
                onAddLog={(entry) => setHealLogs(appendHealLog(entry))}
              />
            )}

            {activeView === 'telescope' && <TelescopeView />}
          </Suspense>

          {activeView === 'chat' && (
            <div
              className="relative flex-1 flex flex-col min-h-0"
              onDragOver={(e) => {
                e.preventDefault();
                if (!isDraggingFiles) setIsDraggingFiles(true);
              }}
              onDragLeave={(e) => {
                if (e.currentTarget === e.target || !e.currentTarget.contains(e.relatedTarget as Node)) {
                  setIsDraggingFiles(false);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingFiles(false);
                const dropped = Array.from(e.dataTransfer?.files || []);
                if (dropped.length > 0) {
                  void attachFiles(dropped);
                }
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*,video/*,application/pdf,text/*,.csv,.json,.md,.ts,.tsx,.js,.py"
                onChange={handleFileChange}
                className="hidden"
              />
              {isDraggingFiles && (
                <div className="pointer-events-none absolute inset-3 z-40 rounded-2xl border-2 border-dashed border-blue-500 bg-white/90 dark:bg-slate-950/90 backdrop-blur-sm flex flex-col items-center justify-center gap-2 text-center p-6">
                  <div className="w-12 h-12 rounded-2xl bg-blue-600/12 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                    <UploadCloud className="w-6 h-6" />
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    Drop photo, PDF, or file to attach
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    INDIA automatically reads images, documents, and code
                  </div>
                </div>
              )}

              {/* Messages Scroll Area */}
              <div
                ref={messagesContainerRef}
                className="flex-1 overflow-y-auto smooth-scroll"
              >
                {activeThread.messages.length === 0 ? (
                  <div className="min-h-full flex flex-col">
                    {/* Screen 1 Full-Bleed Cosmic Horizon Hero Viewport (1:1 Mockup Match) */}
                    <section className="relative flex-1 min-h-full flex flex-col justify-between overflow-hidden bg-transparent dark:bg-[radial-gradient(ellipse_at_50%_18%,rgba(14,165,233,0.16)_0%,rgba(2,10,36,0.92)_52%,#020616_100%)]">
                      <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden dark:block shadow-[inset_0_0_80px_rgba(37,99,235,0.42)]" />

                      <div className="relative flex-1 flex flex-col items-center justify-start pt-3">
                        {/* Full-Bleed Earth & India Luminous Horizon */}
                        <div className="w-full">
                          <IndiaHorizonHeroArt />
                        </div>

                        {/* Centered Hero Identity & Controls Tucked Right Below India Map Inside Earth Sphere */}
                        <div className="relative z-10 w-full max-w-[430px] sm:max-w-[520px] md:max-w-[560px] mx-auto px-3.5 sm:px-5 -mt-[94px] sm:-mt-[104px] lg:-mt-[110px] space-y-3 sm:space-y-3.5">
                          <div className="text-center space-y-0.5">
                            <p className="text-[13px] sm:text-sm font-medium text-slate-700 dark:text-white/95 drop-shadow-[0_2px_10px_rgba(2,8,23,0.95)]">
                              Welcome to
                            </p>
                            <h1 className="font-display text-[28px] min-[375px]:text-[31px] sm:text-[36px] font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.06] inline-flex items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap drop-shadow-[0_3px_18px_rgba(2,8,23,0.95)]">
                              <span>INDIA Super-OS</span>
                              <svg
                                aria-hidden="true"
                                viewBox="0 0 36 28"
                                className="w-7 h-6 shrink-0 drop-shadow-[0_0_12px_rgba(251,191,36,0.9)]"
                              >
                                <defs>
                                  <linearGradient id="indiaCrownGold" x1="0" y1="0" x2="36" y2="28" gradientUnits="userSpaceOnUse">
                                    <stop offset="0%" stopColor="#FEF08A" />
                                    <stop offset="50%" stopColor="#FBBF24" />
                                    <stop offset="100%" stopColor="#D97706" />
                                  </linearGradient>
                                </defs>
                                <path
                                  d="M3 22 L1.5 8.5 L10 15 L18 4 L26 15 L34.5 8.5 L33 22 Z"
                                  fill="url(#indiaCrownGold)"
                                  stroke="#FEF9C3"
                                  strokeWidth="1.2"
                                  strokeLinejoin="round"
                                />
                                <rect x="4" y="23.5" width="28" height="3.2" rx="1.5" fill="#F59E0B" />
                                <circle cx="18" cy="3.5" r="2" fill="#FEF08A" />
                                <circle cx="2" cy="8" r="1.7" fill="#FEF08A" />
                                <circle cx="34" cy="8" r="1.7" fill="#FEF08A" />
                                <circle cx="18" cy="17.5" r="2" fill="#EF4444" />
                                <circle cx="11" cy="18.5" r="1.4" fill="#38BDF8" />
                                <circle cx="25" cy="18.5" r="1.4" fill="#38BDF8" />
                              </svg>
                            </h1>
                            <p className="text-[12px] text-slate-600 dark:text-sky-100/90 font-normal tracking-tight">
                              Intelligent Network Digital Indian Assistant
                            </p>
                          </div>

                          {/* Home Screen Composer Matching User Screenshot (Type a message... Pill + Voice/Image/PDF/Web Row) */}
                          <div className="space-y-2">
                            {attachments.length > 0 && (
                              <div className="flex flex-wrap gap-2">
                                {attachments.map((att) => (
                                  <div
                                    key={att.id}
                                    className="relative inline-flex items-center gap-2 rounded-xl border border-sky-400/35 bg-white dark:bg-[#061333] px-2.5 py-1.5 text-xs text-slate-800 dark:text-sky-100"
                                  >
                                    {att.previewUrl ? (
                                      att.mimeType.startsWith('video/') ? (
                                        <video
                                          src={att.previewUrl}
                                          muted
                                          playsInline
                                          preload="metadata"
                                          className="h-7 w-9 rounded object-cover"
                                        />
                                      ) : (
                                        <img
                                          src={att.previewUrl}
                                          alt={att.name}
                                          referrerPolicy="no-referrer"
                                          className="h-7 w-7 rounded object-cover"
                                        />
                                      )
                                    ) : (
                                      <ImagePlus className="w-4 h-4 text-sky-400" />
                                    )}
                                    <span className="max-w-[140px] truncate">{att.name}</span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (att.previewUrl?.startsWith('blob:')) {
                                          URL.revokeObjectURL(att.previewUrl);
                                        }
                                        void removePendingAttachmentFromIdb(att.id);
                                        setAttachments((prev) => prev.filter((item) => item.id !== att.id));
                                      }}
                                      className="p-0.5 text-slate-400 hover:text-slate-900 dark:hover:text-white"
                                      aria-label="Remove attachment"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}

                            {voiceFeedback && (
                              <div
                                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                                  voiceFeedback.type === 'error'
                                    ? 'border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                                    : 'border-sky-400/40 bg-sky-50 dark:bg-[#071842] text-sky-800 dark:text-sky-200'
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

                            {composerOptionsOpen && (
                              <div className="rounded-2xl india-cosmic-card bg-white/95 dark:bg-[#071536]/95 p-2.5 space-y-2 text-left shadow-sm">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {(
                                    [
                                      { id: 'chat', label: 'Smart AI' },
                                      { id: 'photo', label: 'HD Photo' },
                                      { id: 'video', label: 'MP4 Video' },
                                      { id: 'build_app', label: 'Build App' },
                                      { id: 'doer', label: 'Auto Doer' },
                                      { id: 'search', label: 'Live Web' },
                                      { id: 'research', label: 'Deep Research' },
                                      { id: 'maps', label: 'Maps' },
                                    ] as { id: ChatMode; label: string }[]
                                  ).map((m) => (
                                    <button
                                      key={m.id}
                                      type="button"
                                      onClick={() => {
                                        setHeroMode(m.id);
                                        updateActiveThread((t) => ({ ...t, mode: m.id }));
                                      }}
                                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all ${
                                        heroMode === m.id
                                          ? 'india-glow-cta text-white'
                                          : 'bg-slate-100 dark:bg-[#0D1E49] text-slate-700 dark:text-sky-100'
                                      }`}
                                    >
                                      {m.label}
                                    </button>
                                  ))}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-sky-400/15">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSettings((s) => ({ ...s, lockInDevice: !s.lockInDevice }))
                                    }
                                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors min-h-[34px] ${
                                      settings.lockInDevice
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-slate-100 dark:bg-[#0D1E49] text-slate-700 dark:text-sky-100'
                                    }`}
                                  >
                                    <ShieldCheck className="w-3.5 h-3.5" />
                                    <span>{settings.lockInDevice ? 'Locked (0 Cloud)' : 'Privacy Lock'}</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => setCompareMode((v) => !v)}
                                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium min-h-[34px] ${
                                      compareMode
                                        ? 'bg-amber-600 text-white'
                                        : 'bg-slate-100 dark:bg-[#0D1E49] text-slate-700 dark:text-sky-100'
                                    }`}
                                  >
                                    <Columns3 className="w-3.5 h-3.5" />
                                    <span>Compare 3x</span>
                                  </button>

                                  <button
                                    type="button"
                                    disabled={!heroCommandInput.trim() || isImprovingPrompt}
                                    onClick={() => void handleImprovePrompt()}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500/15 border border-sky-400/35 px-3 py-1.5 text-xs font-medium text-sky-700 dark:text-cyan-300 disabled:opacity-45 min-h-[34px]"
                                  >
                                    {isImprovingPrompt ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <Wand2 className="w-3.5 h-3.5" />
                                    )}
                                    <span>{isImprovingPrompt ? 'Polishing...' : 'Improve Prompt'}</span>
                                  </button>
                                </div>
                              </div>
                            )}

                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                const q = heroCommandInput.trim();
                                if (!q && attachments.length === 0) return;
                                setHeroCommandInput('');
                                setInput('');
                                void sendMessage(q, heroMode);
                              }}
                            >
                              <div className="flex items-center gap-0.5 rounded-full border border-sky-400/65 bg-white dark:bg-[#05102B]/95 pl-1.5 pr-0 shadow-[0_0_24px_rgba(14,165,233,0.3)] focus-within:border-cyan-400 focus-within:ring-2 focus-within:ring-cyan-400/30 transition-all overflow-hidden min-h-[52px]">
                                <button
                                  type="button"
                                  onClick={toggleVoiceRecording}
                                  disabled={isTranscribing}
                                  className={`w-10 h-11 rounded-full transition-colors flex items-center justify-center shrink-0 ${
                                    isRecording
                                      ? 'bg-red-600 text-white'
                                      : 'text-slate-600 dark:text-sky-100 hover:bg-sky-50 dark:hover:bg-sky-950/60'
                                  }`}
                                  aria-label={isRecording ? 'Stop voice input' : 'Start voice input'}
                                  title="Voice input"
                                >
                                  {isTranscribing ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                  ) : (
                                    <Mic className="w-4.5 h-4.5" />
                                  )}
                                </button>

                                <input
                                  type="text"
                                  value={heroCommandInput}
                                  onChange={(e) => setHeroCommandInput(e.target.value)}
                                  placeholder={
                                    isTranscribing
                                      ? 'Transcribing your voice...'
                                      : isRecording
                                      ? 'Listening... tap mic to stop'
                                      : heroMode === 'photo'
                                      ? 'Photo ka description likhein...'
                                      : heroMode === 'video'
                                      ? 'MP4 reel scene likhein...'
                                      : heroMode === 'build_app'
                                      ? 'App idea likhein...'
                                      : heroMode === 'search'
                                      ? 'Live news, rail, weather search...'
                                      : heroMode === 'doer'
                                      ? 'Koi kaam bol dein...'
                                      : 'Type a message...'
                                  }
                                  className="flex-1 bg-transparent px-1 py-2.5 text-sm sm:text-[15px] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-sky-200/60 focus:outline-none min-h-[44px]"
                                />

                                <button
                                  type="button"
                                  onClick={() => setComposerOptionsOpen((v) => !v)}
                                  className={`w-10 h-11 rounded-full transition-colors flex items-center justify-center shrink-0 ${
                                    composerOptionsOpen || settings.lockInDevice || compareMode || heroMode !== 'chat'
                                      ? 'text-cyan-400 bg-sky-50 dark:bg-sky-950/60'
                                      : 'text-slate-500 dark:text-sky-200 hover:bg-sky-50 dark:hover:bg-sky-950/60'
                                  }`}
                                  aria-label="Toggle modes and AI tools"
                                  title="Modes, Compare & Privacy"
                                >
                                  <SlidersHorizontal className="w-4 h-4" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setMediaChooserOpen(true)}
                                  className="w-10 h-11 rounded-full text-slate-500 dark:text-sky-200 hover:text-slate-900 dark:hover:text-white hover:bg-sky-50 dark:hover:bg-sky-950/60 transition-colors flex items-center justify-center shrink-0"
                                  aria-label="Upload photo or video via Camera or Gallery"
                                  title="Camera ya Phone Gallery se Photo/Video upload karein"
                                >
                                  <ImageIcon className="w-4.5 h-4.5" />
                                </button>

                                <button
                                  type="submit"
                                  disabled={!heroCommandInput.trim() && attachments.length === 0}
                                  aria-label={
                                    heroMode === 'photo'
                                      ? 'Make Photo'
                                      : heroMode === 'video'
                                      ? 'Make Video'
                                      : heroMode === 'build_app'
                                      ? 'Build App'
                                      : 'Send message'
                                  }
                                  className="h-[52px] px-4 bg-gradient-to-r from-[#1D6BFF] to-[#2B82FF] shadow-[0_0_16px_rgba(37,99,235,0.55)] text-white disabled:opacity-45 transition-all flex items-center justify-center shrink-0"
                                >
                                  <Send className="w-4.5 h-4.5" />
                                </button>
                              </div>
                            </form>

                            {/* Exact 4-Pill Row (Voice | Image | PDF | Web) */}
                            <div className="grid grid-cols-4 gap-1.5 items-center">
                              <button
                                type="button"
                                onClick={() => setVoiceCallOpen(true)}
                                disabled={isStreaming}
                                className="inline-flex items-center justify-center gap-1.5 rounded-full india-cosmic-card bg-white/90 dark:bg-[#061333]/90 py-2 px-2 text-xs font-semibold text-slate-700 dark:text-sky-100 hover:border-cyan-400 transition-all min-h-[44px] whitespace-nowrap"
                              >
                                <Mic className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                                <span>Voice</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  const next: ChatMode = heroMode === 'photo' ? 'chat' : 'photo';
                                  setHeroMode(next);
                                  updateActiveThread((t) => ({ ...t, mode: next }));
                                }}
                                className={`inline-flex items-center justify-center gap-1.5 rounded-full py-2 px-2 text-xs font-semibold transition-all min-h-[44px] whitespace-nowrap ${
                                  heroMode === 'photo'
                                    ? 'india-glow-cta text-white'
                                    : 'india-cosmic-card bg-white/90 dark:bg-[#061333]/90 text-slate-700 dark:text-sky-100 hover:border-cyan-400'
                                }`}
                              >
                                <ImageIcon className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                                <span>Image</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="inline-flex items-center justify-center gap-1.5 rounded-full india-cosmic-card bg-white/90 dark:bg-[#061333]/90 py-2 px-2 text-xs font-semibold text-slate-700 dark:text-sky-100 hover:border-cyan-400 transition-all min-h-[44px] whitespace-nowrap"
                              >
                                <FileText className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                                <span>PDF</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setWebSearchEnabled((v) => !v)}
                                className={`inline-flex items-center justify-center gap-1.5 rounded-full py-2 px-2 text-xs font-semibold transition-all min-h-[44px] whitespace-nowrap ${
                                  webSearchEnabled
                                    ? 'india-glow-cta text-white'
                                    : 'india-cosmic-card bg-white/90 dark:bg-[#061333]/90 text-slate-700 dark:text-sky-100 hover:border-cyan-400'
                                }`}
                              >
                                <Globe className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                                <span>Web</span>
                              </button>
                            </div>
                          </div>

                          {/* Exact 3x2 Glowing Cosmic Mode Cards with Screenshot-Matched Icons */}
                          <div className="grid grid-cols-3 gap-2.5">
                            {(
                              [
                                { id: 'chat', label: 'Smart AI' },
                                { id: 'photo', label: 'HD Photo' },
                                { id: 'video', label: 'MP4 Video' },
                                { id: 'build_app', label: 'Build App' },
                                { id: 'search', label: 'Live Web' },
                                { id: 'doer', label: 'Auto Doer' },
                              ] as { id: ChatMode; label: string }[]
                            ).map((m) => {
                              const isActive = heroMode === m.id;
                              return (
                                <button
                                  key={m.id}
                                  type="button"
                                  onClick={() => setHeroMode(m.id)}
                                  className={`rounded-[18px] py-2.5 px-2 flex flex-col items-center justify-center gap-1.5 text-center transition-all min-h-[72px] sm:min-h-[78px] backdrop-blur-md ${
                                    isActive
                                      ? 'border border-sky-400/55 bg-sky-50/95 dark:bg-[#081A45]/82 shadow-[0_0_18px_rgba(56,189,248,0.22)] text-slate-900 dark:text-white'
                                      : 'border border-sky-400/32 bg-white/90 dark:bg-[#061334]/78 text-slate-700 dark:text-white hover:border-cyan-400/70'
                                  }`}
                                >
                                  {m.id === 'chat' && (
                                    <svg viewBox="0 0 32 32" className="w-7 h-7 shrink-0 drop-shadow-[0_0_10px_rgba(56,189,248,0.7)]" aria-hidden="true">
                                      <line x1="16" y1="3" x2="16" y2="7" stroke="#67E8F9" strokeWidth="2.2" strokeLinecap="round" />
                                      <circle cx="16" cy="2.8" r="1.8" fill="#A5F3FC" />
                                      <rect x="6" y="7" width="20" height="17" rx="6" fill="#0EA5E9" stroke="#BAE6FD" strokeWidth="1.2" />
                                      <rect x="9.5" y="12" width="13" height="6.5" rx="3" fill="#06122E" />
                                      <circle cx="13" cy="15.2" r="1.5" fill="#67E8F9" />
                                      <circle cx="19" cy="15.2" r="1.5" fill="#67E8F9" />
                                      <rect x="3.5" y="13" width="2.5" height="6" rx="1.2" fill="#38BDF8" />
                                      <rect x="26" y="13" width="2.5" height="6" rx="1.2" fill="#38BDF8" />
                                    </svg>
                                  )}
                                  {m.id === 'photo' && (
                                    <svg viewBox="0 0 32 32" className="w-7 h-7 shrink-0 drop-shadow-[0_0_10px_rgba(34,211,238,0.65)]" aria-hidden="true">
                                      <rect x="4" y="6" width="24" height="20" rx="4" fill="#082348" stroke="#22D3EE" strokeWidth="2.2" />
                                      <circle cx="11.5" cy="13" r="2.2" fill="#67E8F9" />
                                      <path d="M7 23 L13.5 16.5 L18 20.5 L21.5 17 L25.5 23 Z" fill="#22D3EE" />
                                    </svg>
                                  )}
                                  {m.id === 'video' && (
                                    <svg viewBox="0 0 32 32" className="w-7 h-7 shrink-0 drop-shadow-[0_0_10px_rgba(168,85,247,0.68)]" aria-hidden="true">
                                      <defs>
                                        <linearGradient id="mp4PurpleGrad" x1="4" y1="6" x2="28" y2="26" gradientUnits="userSpaceOnUse">
                                          <stop offset="0%" stopColor="#A855F7" />
                                          <stop offset="100%" stopColor="#6366F1" />
                                        </linearGradient>
                                      </defs>
                                      <rect x="4" y="6" width="24" height="20" rx="5" fill="url(#mp4PurpleGrad)" />
                                      <path d="M13.5 11.5 L21.5 16 L13.5 20.5 Z" fill="#FFFFFF" />
                                    </svg>
                                  )}
                                  {m.id === 'build_app' && (
                                    <svg viewBox="0 0 32 32" className="w-7 h-7 shrink-0 drop-shadow-[0_0_10px_rgba(56,189,248,0.65)]" aria-hidden="true">
                                      <rect x="6" y="6" width="8.5" height="8.5" rx="4.25" fill="#22D3EE" />
                                      <rect x="17.5" y="6" width="8.5" height="8.5" rx="4.25" fill="#3B82F6" />
                                      <rect x="6" y="17.5" width="8.5" height="8.5" rx="4.25" fill="#38BDF8" />
                                      <rect x="17.5" y="17.5" width="8.5" height="8.5" rx="4.25" fill="#2563EB" />
                                    </svg>
                                  )}
                                  {m.id === 'search' && (
                                    <Globe className="w-6.5 h-6.5 text-sky-500 dark:text-sky-200 shrink-0 drop-shadow-[0_0_8px_rgba(125,211,252,0.55)]" />
                                  )}
                                  {m.id === 'doer' && (
                                    <Zap className="w-6.5 h-6.5 text-amber-400 fill-amber-400 shrink-0 drop-shadow-[0_0_10px_rgba(251,191,36,0.65)]" />
                                  )}
                                  <span className="text-[11.5px] sm:text-xs font-semibold leading-tight tracking-tight">{m.label}</span>
                                </button>
                              );
                            })}
                          </div>

                          {/* Exact 2 Glowing Action Pills Side-by-Side */}
                          <div className="grid grid-cols-2 gap-2.5">
                            <button
                              type="button"
                              onClick={() => welcomeMusicEngine.toggle()}
                              className={`inline-flex items-center justify-center gap-2 rounded-full px-3 py-2 text-xs font-semibold transition-all min-h-[42px] ${
                                welcomeMusicPlaying
                                  ? 'india-glow-cta text-white'
                                  : 'border border-sky-400/35 bg-white/95 dark:bg-[#071538]/86 text-slate-800 dark:text-white hover:border-cyan-400/75 shadow-[0_0_16px_rgba(14,165,233,0.2)]'
                              }`}
                            >
                              <Music className={`w-4 h-4 shrink-0 ${welcomeMusicPlaying ? 'text-white' : 'text-sky-500 dark:text-sky-400'}`} />
                              <span className="truncate">{welcomeMusicPlaying ? 'Pause Music' : 'Welcome Music'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setShowQuickTour((v) => !v)}
                              className="inline-flex items-center justify-center gap-2 rounded-full border border-sky-400/35 bg-white/95 dark:bg-[#071538]/86 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-white hover:border-cyan-400/75 shadow-[0_0_16px_rgba(14,165,233,0.2)] transition-all min-h-[42px]"
                            >
                              <span className="w-4.5 h-4.5 rounded bg-gradient-to-br from-sky-400 to-blue-600 text-white flex items-center justify-center shrink-0">
                                <Play className="w-2.5 h-2.5 fill-white ml-0.5" />
                              </span>
                              <span className="truncate">{showQuickTour ? 'Hide Guide' : '1-Tap Guide'}</span>
                            </button>
                          </div>

                          {/* Optional Quick Tour When Tapped */}
                          {showQuickTour && (
                            <WelcomeQuickStartCard
                              language={settings.language}
                              onSelectLanguage={(lang) =>
                                setSettings((s) => ({ ...s, language: lang }))
                              }
                              onStartQuickChat={(promptText) => void sendMessage(promptText, 'chat')}
                              onOpenApp={(appId) => {
                                setRequestedApp(appId);
                                setActiveView('apps');
                              }}
                              onOpenAppsHub={() => {
                                setRequestedApp(null);
                                setActiveView('apps');
                              }}
                              onOpenQuickFinder={() => setCommandPaletteOpen(true)}
                              onOpenTelescope={() => setActiveView('telescope')}
                              onDismiss={() => {
                                setShowQuickTour(false);
                                handleDismissWelcomeCard();
                              }}
                            />
                          )}
                        </div>
                      </div>

                      {/* Sweeping Luminous Cyan Aurora Ribbon + Bottom Glow Flush Above Bottom Tab Bar */}
                      <div aria-hidden="true" className="pointer-events-none relative w-full h-11 sm:h-12 shrink-0 overflow-hidden">
                        <div className="absolute inset-x-0 bottom-0 h-10 bg-[radial-gradient(55%_100%_at_50%_100%,rgba(56,189,248,0.45)_0%,rgba(37,99,235,0.22)_45%,transparent_80%)]" />
                        <svg viewBox="0 0 800 56" preserveAspectRatio="none" className="relative z-10 w-full h-full">
                          <defs>
                            <linearGradient id="auroraBottomWave1" x1="0" y1="0" x2="800" y2="0" gradientUnits="userSpaceOnUse">
                              <stop offset="0%" stopColor="#0284C7" stopOpacity="0" />
                              <stop offset="16%" stopColor="#38BDF8" stopOpacity="0.92" />
                              <stop offset="50%" stopColor="#E0F2FE" stopOpacity="1" />
                              <stop offset="84%" stopColor="#2563EB" stopOpacity="0.92" />
                              <stop offset="100%" stopColor="#0284C7" stopOpacity="0" />
                            </linearGradient>
                            <filter id="auroraRibbonGlow" x="-10%" y="-80%" width="120%" height="260%">
                              <feGaussianBlur stdDeviation="4" result="blur" />
                              <feMerge>
                                <feMergeNode in="blur" />
                                <feMergeNode in="SourceGraphic" />
                              </feMerge>
                            </filter>
                          </defs>
                          <path
                            d="M 0 38 Q 200 12 400 32 T 800 26"
                            fill="none"
                            stroke="url(#auroraBottomWave1)"
                            strokeWidth="4"
                            filter="url(#auroraRibbonGlow)"
                            opacity="0.95"
                          />
                          <path
                            d="M 0 46 Q 220 22 440 40 T 800 38"
                            fill="none"
                            stroke="url(#auroraBottomWave1)"
                            strokeWidth="2.2"
                            opacity="0.72"
                          />
                        </svg>
                      </div>
                    </section>

                    {homeMoreToolsOpen && (
                    <div className="mx-auto max-w-4xl xl:max-w-5xl px-3.5 sm:px-6 lg:px-10 py-6 space-y-6">
                      <div className="space-y-2.5">
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="inline-flex items-center gap-1 rounded-full border border-sky-400/20 bg-white/75 dark:bg-[#081534]/75 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-sky-100 whitespace-nowrap shrink-0 min-h-[30px]"
                          >
                            <Paperclip className="w-3 h-3 text-sky-500" />
                            <span>Photo / PDF</span>
                          </button>
                          <button
                            type="button"
                            onClick={toggleVoiceRecording}
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 min-h-[30px] ${
                              isRecording
                                ? 'border-red-500 bg-red-600 text-white'
                                : 'border-sky-400/20 bg-white/75 dark:bg-[#081534]/75 text-slate-700 dark:text-sky-100'
                            }`}
                          >
                            <Mic className="w-3 h-3 text-emerald-500" />
                            <span>{isRecording ? 'Listening...' : 'Bolkar Likhein'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setVoiceCallOpen(true)}
                            className="inline-flex items-center gap-1 rounded-full border border-sky-400/20 bg-white/75 dark:bg-[#081534]/75 px-2.5 py-1 text-[11px] font-medium text-violet-600 dark:text-violet-300 whitespace-nowrap shrink-0 min-h-[30px]"
                          >
                            <AudioLines className="w-3 h-3" />
                            <span>Live Voice Call</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setWebSearchEnabled((v) => !v)}
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 min-h-[30px] ${
                              webSearchEnabled
                                ? 'border-sky-400/50 bg-sky-50 dark:bg-sky-900/50 text-sky-700 dark:text-cyan-300'
                                : 'border-sky-400/20 bg-white/75 dark:bg-[#081534]/75 text-slate-500 dark:text-slate-300'
                            }`}
                          >
                            <Globe className="w-3 h-3" />
                            <span>Web {webSearchEnabled ? 'On' : 'Off'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setSettings((s) => ({ ...s, lockInDevice: !s.lockInDevice }))
                            }
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 min-h-[30px] ${
                              settings.lockInDevice
                                ? 'border-emerald-500 bg-emerald-600 text-white'
                                : 'border-sky-400/20 bg-white/75 dark:bg-[#081534]/75 text-slate-500 dark:text-slate-300'
                            }`}
                          >
                            <ShieldCheck className="w-3 h-3" />
                            <span>{settings.lockInDevice ? 'Private' : 'Cloud'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setCommandPaletteOpen(true)}
                            className="inline-flex items-center gap-1 rounded-full border border-sky-400/20 bg-white/75 dark:bg-[#081534]/75 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-sky-100 whitespace-nowrap shrink-0 min-h-[30px]"
                          >
                            <Search className="w-3 h-3 text-cyan-400" />
                            <span>Quick Find</span>
                          </button>
                          <PWAInstallButton variant="hero" />
                        </div>

                        <div className="flex items-center gap-1 overflow-x-auto pb-0.5 no-scrollbar">
                          {QUICK_LANGUAGES.map((lang) => {
                            const active = settings.language === lang.id;
                            return (
                              <button
                                key={lang.id}
                                type="button"
                                onClick={() =>
                                  setSettings((s) => ({ ...s, language: lang.id }))
                                }
                                className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 min-h-[28px] ${
                                  active
                                    ? 'india-glow-cta text-white font-semibold'
                                    : 'text-slate-500 dark:text-sky-200/70 hover:text-slate-900 dark:hover:text-white'
                                }`}
                              >
                                {lang.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Optional Expandable 1-Tap Quick Start Guide */}
                      {showQuickTour && (
                        <WelcomeQuickStartCard
                          language={settings.language}
                          onSelectLanguage={(lang) =>
                            setSettings((s) => ({ ...s, language: lang }))
                          }
                          onStartQuickChat={(promptText) => void sendMessage(promptText, 'chat')}
                          onOpenApp={(appId) => {
                            setRequestedApp(appId);
                            setActiveView('apps');
                          }}
                          onOpenAppsHub={() => {
                            setRequestedApp(null);
                            setActiveView('apps');
                          }}
                          onOpenQuickFinder={() => setCommandPaletteOpen(true)}
                          onOpenTelescope={() => setActiveView('telescope')}
                          onDismiss={() => {
                            setShowQuickTour(false);
                            handleDismissWelcomeCard();
                          }}
                        />
                      )}

                      {/* Section 1: 6 Visual Flagship & Super-Studio Cards */}
                      <section className="space-y-3">
                        <div className="flex items-center justify-between gap-2 px-1">
                          <div>
                            <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                              Sabse Popular Studios
                            </h2>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Seedha tap karein aur turant shuru karein
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setRequestedApp(null);
                              setActiveView('apps');
                            }}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
                          >
                            <span>Sabhi 42 Apps</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                          {[
                            {
                              id: 'family_room' as SuiteAppId,
                              title: 'Family & Friends Live Room',
                              desc: 'QR invite se doston ko jodein — group me @INDIA se AI madad lein',
                              icon: Users,
                              cardBg: 'bg-gradient-to-br from-violet-500/[0.11] via-white/95 to-indigo-500/[0.06] dark:from-violet-600/[0.18] dark:via-[#0E1628]/90 dark:to-indigo-900/[0.14]',
                              borderHover: 'hover:border-violet-500/60',
                              iconBox: 'bg-violet-600 text-white shadow-xs',
                            },
                            {
                              id: 'dukaan_poster' as SuiteAppId,
                              title: 'Dukaan Poster + UPI QR',
                              desc: 'Shop sale offer poster banayein scannable Pay QR ke saath',
                              icon: Store,
                              cardBg: 'bg-gradient-to-br from-amber-500/[0.12] via-white/95 to-orange-500/[0.06] dark:from-amber-600/[0.18] dark:via-[#0E1628]/90 dark:to-orange-900/[0.14]',
                              borderHover: 'hover:border-amber-500/60',
                              iconBox: 'bg-amber-600 text-white shadow-xs',
                            },
                            {
                              id: 'desi_music' as SuiteAppId,
                              title: 'Tabla, Sitar & Beat Studio',
                              desc: 'Asli Tabla, Sitar aur Tanpura bajayein aur beat record karein',
                              icon: Music,
                              cardBg: 'bg-gradient-to-br from-rose-500/[0.11] via-white/95 to-pink-500/[0.06] dark:from-rose-600/[0.18] dark:via-[#0E1628]/90 dark:to-pink-900/[0.14]',
                              borderHover: 'hover:border-rose-500/60',
                              iconBox: 'bg-rose-600 text-white shadow-xs',
                            },
                            {
                              id: 'app_builder' as SuiteAppId,
                              title: 'INDIA App Builder IDE',
                              desc: 'Bina coding ke game, calculator ya billing app banakar chalayein',
                              icon: Blocks,
                              cardBg: 'bg-gradient-to-br from-emerald-500/[0.11] via-white/95 to-teal-500/[0.06] dark:from-emerald-600/[0.18] dark:via-[#0E1628]/90 dark:to-teal-900/[0.14]',
                              borderHover: 'hover:border-emerald-500/60',
                              iconBox: 'bg-emerald-600 text-white shadow-xs',
                            },
                            {
                              id: 'photo_video' as SuiteAppId,
                              title: 'Photo & MP4 Reel Studio',
                              desc: 'HD images create/edit karein aur turant MP4 video reel banayein',
                              icon: Video,
                              cardBg: 'bg-gradient-to-br from-sky-500/[0.11] via-white/95 to-blue-500/[0.06] dark:from-sky-600/[0.18] dark:via-[#0E1628]/90 dark:to-blue-900/[0.14]',
                              borderHover: 'hover:border-sky-500/60',
                              iconBox: 'bg-sky-600 text-white shadow-xs',
                            },
                            {
                              id: 'telescope' as SuiteAppId,
                              title: 'Telescope & Night Sky',
                              desc: 'Real camera super-zoom aur grahon/taaron ka sky map dekhein',
                              icon: Telescope,
                              cardBg: 'bg-gradient-to-br from-indigo-500/[0.12] via-white/95 to-cyan-500/[0.06] dark:from-indigo-600/[0.2] dark:via-[#0E1628]/90 dark:to-cyan-900/[0.14]',
                              borderHover: 'hover:border-indigo-500/60',
                              iconBox: 'bg-indigo-600 text-white shadow-xs',
                            },
                          ].map((studio) => {
                            const Icon = studio.icon;
                            return (
                              <button
                                key={studio.id}
                                type="button"
                                onClick={() => {
                                  if (studio.id === 'telescope') {
                                    setActiveView('telescope');
                                  } else {
                                    setRequestedApp(studio.id);
                                    setActiveView('apps');
                                  }
                                }}
                                className={`group smooth-card text-left rounded-2xl india-cosmic-card backdrop-blur-md p-4 hover:border-cyan-400 hover:-translate-y-0.5 flex flex-col justify-between gap-4 min-h-[132px] ${studio.cardBg} ${studio.borderHover}`}
                              >
                                <div className="flex items-center justify-between">
                                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${studio.iconBox}`}>
                                    <Icon className="w-5 h-5" />
                                  </div>
                                  <ChevronRight className="w-4 h-4 text-slate-400 dark:text-sky-300/70 group-hover:translate-x-0.5 transition-transform" />
                                </div>
                                <div>
                                  <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                                    {studio.title}
                                  </div>
                                  <p className="text-xs text-slate-600 dark:text-sky-200/80 mt-1 line-clamp-2 leading-relaxed">
                                    {studio.desc}
                                  </p>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </section>

                      {/* Daily India Quick Hub (Unnested Clean Layout) */}
                      <section className="space-y-3 pt-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="inline-flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                            {[
                              { id: 'essentials' as const, label: 'Essentials' },
                              { id: 'business' as const, label: 'Business & Study' },
                              { id: 'lifestyle' as const, label: 'Lifestyle & Bharat' },
                              { id: 'safety' as const, label: 'Safety & Privacy' },
                            ].map((tab) => (
                              <button
                                key={tab.id}
                                type="button"
                                onClick={() => setHomeAppTab(tab.id)}
                                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 min-h-[34px] ${
                                  homeAppTab === tab.id
                                    ? 'india-glow-cta text-white'
                                    : 'india-cosmic-card bg-white/85 dark:bg-[#081534]/85 text-slate-600 dark:text-sky-100 hover:border-cyan-400/70'
                                }`}
                              >
                                {tab.label}
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setRequestedApp(null);
                              setActiveView('apps');
                            }}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 dark:text-cyan-400 hover:underline whitespace-nowrap shrink-0"
                          >
                            <span>Explore all 46+ apps</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          {homeAppTab === 'essentials' && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setRequestedApp('gov_utility');
                                  setActiveView('apps');
                                }}
                                className="flex items-center gap-2.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-[#101726]/85 px-3.5 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-blue-500/50 transition-colors min-h-[46px]"
                              >
                                <Landmark className="w-4 h-4 text-amber-600 shrink-0" />
                                <span className="truncate">Govt · Rail</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRequestedApp('khatabook');
                                  setActiveView('apps');
                                }}
                                className="flex items-center gap-2.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-[#101726]/85 px-3.5 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-blue-500/50 transition-colors min-h-[46px]"
                              >
                                <BookOpen className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span className="truncate">Khatabook</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRequestedApp('memory_vault');
                                  setActiveView('apps');
                                }}
                                className="flex items-center gap-2.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-[#101726]/85 px-3.5 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-blue-500/50 transition-colors min-h-[46px]"
                              >
                                <Brain className="w-4 h-4 text-blue-500 shrink-0" />
                                <span className="truncate">Memory &amp; Docs</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRequestedApp('lens');
                                  setActiveView('apps');
                                }}
                                className="flex items-center gap-2.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-[#101726]/85 px-3.5 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-blue-500/50 transition-colors min-h-[46px]"
                              >
                                <Camera className="w-4 h-4 text-indigo-500 shrink-0" />
                                <span className="truncate">Scan Crop · Price</span>
                              </button>
                            </>
                          )}

                          {homeAppTab === 'business' && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setRequestedApp('video_ad');
                                  setActiveView('apps');
                                }}
                                className="flex items-center gap-2.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-[#101726]/85 px-3.5 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-blue-500/50 transition-colors min-h-[46px]"
                              >
                                <Film className="w-4 h-4 text-blue-500 shrink-0" />
                                <span className="truncate">AI Ad Studio</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRequestedApp('direct_video');
                                  setActiveView('apps');
                                }}
                                className="flex items-center gap-2.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-[#101726]/85 px-3.5 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-blue-500/50 transition-colors min-h-[46px]"
                              >
                                <Video className="w-4 h-4 text-rose-500 shrink-0" />
                                <span className="truncate">Direct MP4</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRequestedApp('exam_mentor');
                                  setActiveView('apps');
                                }}
                                className="flex items-center gap-2.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-[#101726]/85 px-3.5 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-blue-500/50 transition-colors min-h-[46px]"
                              >
                                <GraduationCap className="w-4 h-4 text-violet-600 shrink-0" />
                                <span className="truncate">Exam Mentor</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRequestedApp('panchang_cards');
                                  setActiveView('apps');
                                }}
                                className="flex items-center gap-2.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-[#101726]/85 px-3.5 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-blue-500/50 transition-colors min-h-[46px]"
                              >
                                <Calendar className="w-4 h-4 text-orange-500 shrink-0" />
                                <span className="truncate">Panchang · Cards</span>
                              </button>
                            </>
                          )}

                          {homeAppTab === 'lifestyle' && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setRequestedApp('kisan_fasal');
                                  setActiveView('apps');
                                }}
                                className="flex items-center gap-2.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-[#101726]/85 px-3.5 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-lime-500/60 transition-colors min-h-[46px]"
                              >
                                <Sprout className="w-4 h-4 text-lime-500 shrink-0" />
                                <span className="truncate">Kisan Crop Doctor</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRequestedApp('puja_checklist');
                                  setActiveView('apps');
                                }}
                                className="flex items-center gap-2.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-[#101726]/85 px-3.5 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-amber-500/60 transition-colors min-h-[46px]"
                              >
                                <ListChecks className="w-4 h-4 text-amber-500 shrink-0" />
                                <span className="truncate">Puja &amp; Vivah List</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRequestedApp('audio_summary');
                                  setActiveView('apps');
                                }}
                                className="flex items-center gap-2.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-[#101726]/85 px-3.5 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-fuchsia-500/60 transition-colors min-h-[46px]"
                              >
                                <AudioLines className="w-4 h-4 text-fuchsia-500 shrink-0" />
                                <span className="truncate">Audio Summarizer</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRequestedApp('wealth_tax');
                                  setActiveView('apps');
                                }}
                                className="flex items-center gap-2.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-[#101726]/85 px-3.5 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-teal-500/60 transition-colors min-h-[46px]"
                              >
                                <PiggyBank className="w-4 h-4 text-teal-500 shrink-0" />
                                <span className="truncate">Tax · SIP · EMI</span>
                              </button>
                            </>
                          )}

                          {homeAppTab === 'safety' && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setRequestedApp('sos_safety');
                                  setActiveView('apps');
                                }}
                                className="flex items-center gap-2.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300 hover:border-rose-500/70 transition-colors min-h-[46px]"
                              >
                                <PhoneCall className="w-4 h-4 shrink-0" />
                                <span className="truncate">SOS 112</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRequestedApp('scam_shield');
                                  setActiveView('apps');
                                }}
                                className="flex items-center gap-2.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300 hover:border-red-500/70 transition-colors min-h-[46px]"
                              >
                                <ShieldAlert className="w-4 h-4 shrink-0" />
                                <span className="truncate">Scam Shield</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRequestedApp('edge_ai');
                                  setActiveView('apps');
                                }}
                                className="flex items-center gap-2.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-[#101726]/85 px-3.5 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-emerald-500/60 transition-colors min-h-[46px]"
                              >
                                <Lock className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span className="truncate">
                                  {settings.lockInDevice ? 'Locked (0-Cloud)' : 'Lock-in-Device'}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRequestedApp('offline_bharat');
                                  setActiveView('apps');
                                }}
                                className="flex items-center gap-2.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-[#101726]/85 px-3.5 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-blue-500/50 transition-colors min-h-[46px]"
                              >
                                <WifiOff className="w-4 h-4 text-sky-600 shrink-0" />
                                <span className="truncate">Offline Bharat</span>
                              </button>
                            </>
                          )}
                        </div>
                      </section>

                      {/* Quiet Hairline Today's Snapshot + Starter Prompts */}
                      <section className="space-y-4 pt-2 border-t border-slate-200/80 dark:border-slate-800/80">
                        {(topProactiveNudge || todayFeature) && (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-1">
                            <div className="space-y-0.5 min-w-0">
                              <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                <span className="font-semibold text-slate-900 dark:text-white">
                                  {topProactiveNudge?.title || todayFeature?.title}
                                </span>
                                <span aria-hidden="true" className="mx-1.5">·</span>
                                <span>Water {healthSnapshot.waterGlasses}/8</span>
                                <span aria-hidden="true" className="mx-1.5">·</span>
                                <span>Steps {healthSnapshot.steps.toLocaleString('en-IN')}</span>
                                <span aria-hidden="true" className="mx-1.5">·</span>
                                <span>{pendingReminderCount} Reminders</span>
                              </div>
                              <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-1">
                                {proactiveDoneNote || topProactiveNudge?.advice || todayFeature?.summary}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {topProactiveNudge?.actionType === 'log_water' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const next = {
                                      ...healthSnapshot,
                                      waterGlasses: Math.min(16, healthSnapshot.waterGlasses + 1),
                                    };
                                    safeWriteHealthLog(next);
                                    setHealthSnapshot(next);
                                    setProactiveDoneNote('+1 glass water logged for today.');
                                  }}
                                  className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0 min-h-[34px]"
                                >
                                  +1 Water
                                </button>
                              )}
                              {topProactiveNudge?.actionType === 'add_calendar' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    addEventToIndiaCalendar(
                                      topProactiveNudge.title,
                                      topProactiveNudge.suggestedTime || '18:30',
                                      30
                                    );
                                    setProactiveDoneNote('Scheduled in INDIA Calendar.');
                                  }}
                                  className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap shrink-0 min-h-[34px]"
                                >
                                  {topProactiveNudge.actionLabel}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setRemindersOpen(true)}
                                className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 min-h-[34px]"
                              >
                                + Reminder
                              </button>
                              {todayFeature && (
                                <button
                                  type="button"
                                  onClick={() => setActiveView('tools')}
                                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 min-h-[34px]"
                                >
                                  Daily Tool
                                </button>
                              )}
                            </div>
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {STARTER_PROMPTS.map((item) => (
                            <button
                              key={item.label}
                              type="button"
                              onClick={() => void sendMessage(item.prompt, item.mode)}
                              className="text-left rounded-2xl india-cosmic-card bg-white/90 dark:bg-[#081534]/85 px-3.5 py-3 hover:border-cyan-400 hover:bg-sky-50/40 dark:hover:bg-[#0D1E49] transition-all space-y-0.5 min-h-[68px]"
                            >
                              <div className="text-[11px] font-semibold text-sky-600 dark:text-cyan-400">
                                {item.label}
                              </div>
                              <p className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 line-clamp-1">
                                {item.prompt}
                              </p>
                            </button>
                          ))}
                        </div>
                      </section>
                    </div>
                    )}
                  </div>
                  ) : (
                    <div className="mx-auto max-w-4xl xl:max-w-5xl px-3.5 sm:px-6 lg:px-10 py-5 sm:py-7 space-y-5">
                      {activeThread.messages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${
                          msg.role === 'user' ? 'items-end' : 'items-start'
                        }`}
                      >
                        {msg.role === 'user' ? (
                          <div className="india-msg-enter flex items-center justify-end gap-2.5 max-w-[92%] sm:max-w-[82%]">
                            <div className="relative rounded-2xl rounded-tr-sm bg-gradient-to-r from-[#1E64EC] to-[#2979FF] text-white px-4 py-2.5 text-[15px] leading-relaxed shadow-[0_6px_22px_rgba(37,99,235,0.42)] space-y-2">
                              {msg.attachments && msg.attachments.length > 0 && (
                                <div className="flex flex-wrap gap-2">
                                  {msg.attachments.map((att) =>
                                    att.previewUrl ? (
                                      att.mimeType.startsWith('video/') ? (
                                        <video
                                          key={att.id}
                                          src={att.previewUrl}
                                          controls
                                          playsInline
                                          preload="metadata"
                                          className="max-h-40 max-w-[220px] rounded-lg border border-white/30 bg-black"
                                        />
                                      ) : (
                                        <img
                                          key={att.id}
                                          src={att.previewUrl}
                                          alt={att.name}
                                          referrerPolicy="no-referrer"
                                          className="h-20 w-20 rounded-lg object-cover border border-white/30"
                                        />
                                      )
                                    ) : (
                                      <div
                                        key={att.id}
                                        className="rounded-lg bg-white/15 px-2.5 py-1.5 text-xs truncate max-w-[180px]"
                                      >
                                        {att.name}
                                      </div>
                                    )
                                  )}
                                </div>
                              )}
                              <p className="whitespace-pre-wrap break-words font-medium">{msg.content}</p>
                            </div>
                            {currentUser?.photoURL ? (
                              <img
                                src={currentUser.photoURL}
                                alt={currentUser.displayName || 'User'}
                                referrerPolicy="no-referrer"
                                className="w-8 h-8 rounded-full object-cover shrink-0 ring-2 ring-sky-400/70"
                              />
                            ) : (
                              <span className="w-8 h-8 rounded-full bg-gradient-to-br from-sky-400 to-blue-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                                <User className="w-4 h-4" />
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="india-msg-enter flex items-start gap-2.5 w-full">
                            <span className="w-8 h-8 rounded-full overflow-hidden shrink-0 ring-2 ring-cyan-400/85 india-logo-ring bg-[#040B1A] mt-0.5 flex items-center justify-center">
                              <img
                                src={indiaLogo}
                                alt="INDIA"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover scale-[1.24]"
                              />
                            </span>
                            <div className="india-cosmic-card relative overflow-hidden flex-1 min-w-0 rounded-2xl rounded-tl-sm bg-white/96 dark:bg-[#061332]/84 backdrop-blur-xl px-4 py-3.5 sm:px-5 sm:py-4 space-y-3">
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
                                <span>
                                    {activeThread.mode === 'photo'
                                      ? 'HD Photo bana raha hoon...'
                                      : activeThread.mode === 'video'
                                      ? 'Direct MP4 Video file render kar raha hoon...'
                                      : activeThread.mode === 'build_app'
                                      ? 'Aapka interactive app bana raha hoon (live run ke liye ready)...'
                                      : activeThread.mode === 'doer'
                                      ? 'Kaam prepare aur execute kar raha hoon...'
                                      : 'Thinking and checking live sources...'}
                                </span>
                              </div>
                            )}

                            {msg.compareResults && (
                              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 pt-1">
                                {(
                                  [
                                    { key: 'fast', title: '1. Seedha & Fast', accent: 'border-blue-500/40' },
                                    { key: 'desi', title: '2. Desi Simple Example', accent: 'border-amber-500/40' },
                                    { key: 'deep', title: '3. Deep Pro Analysis', accent: 'border-emerald-500/40' },
                                  ] as const
                                ).map((col) => {
                                  const isChosen = msg.compareResults?.chosen === col.key;
                                  return (
                                    <div
                                      key={col.key}
                                      className={`rounded-2xl border p-3.5 space-y-2.5 bg-white dark:bg-[#101828] ${
                                        isChosen
                                          ? 'border-blue-600 ring-2 ring-blue-500/20'
                                          : col.accent
                                      }`}
                                    >
                                      <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                                          {col.title}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            updateActiveThread((t) => ({
                                              ...t,
                                              messages: t.messages.map((item) =>
                                                item.id === msg.id && item.compareResults
                                                  ? {
                                                      ...item,
                                                      compareResults: {
                                                        ...item.compareResults,
                                                        chosen: col.key,
                                                      },
                                                    }
                                                  : item
                                              ),
                                            }));
                                          }}
                                          className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                                            isChosen
                                              ? 'bg-emerald-600 text-white'
                                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                                          }`}
                                        >
                                          {isChosen ? 'Best ✓' : 'Choose Best'}
                                        </button>
                                      </div>
                                      <MarkdownRenderer content={msg.compareResults?.[col.key] || ''} />
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {msg.actionPlan && (
                              <ActionDoerCard
                                plan={msg.actionPlan}
                                onOpenHub={(appId) => {
                                  setRequestedApp(appId);
                                  setActiveView('apps');
                                }}
                              />
                            )}

                            {msg.generatedMedia && (
                              <DirectMediaMessageCard
                                media={msg.generatedMedia}
                                voice={settings.voice}
                                language={settings.language}
                                onConvertPhotoToVideo={(seedPrompt) =>
                                  void sendMessage(seedPrompt, 'video')
                                }
                                onOpenStudio={() => {
                                  setRequestedApp(
                                    msg.generatedMedia?.kind === 'video' ? 'direct_video' : 'photo_video'
                                  );
                                  setActiveView('apps');
                                }}
                              />
                            )}

                            {msg.generatedApp && (
                              <DirectBuiltAppCard
                                app={msg.generatedApp}
                                currentUser={currentUser}
                                lockInDevice={settings.lockInDevice}
                                onOpenInBuilder={(app) => {
                                  setAppBuilderSeed(app);
                                  setRequestedApp('app_builder');
                                  setActiveView('apps');
                                }}
                              />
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
                              <div className="space-y-2 pt-1">
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setMsgFeedback((prev) => ({
                                        ...prev,
                                        [msg.id]: prev[msg.id] === 'up' ? (undefined as any) : 'up',
                                      }))
                                    }
                                    className={`w-8 h-8 rounded-full border flex items-center justify-center transition-colors ${
                                      msgFeedback[msg.id] === 'up'
                                        ? 'border-amber-400/70 bg-amber-500/20 text-amber-400'
                                        : 'border-sky-400/25 bg-slate-100/90 dark:bg-[#0D1E4A]/90 text-amber-500 dark:text-amber-300 hover:border-cyan-400/60'
                                    }`}
                                    aria-label="Helpful response"
                                    title="Good answer"
                                  >
                                    <ThumbsUp className="w-3.5 h-3.5" />
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      setMsgFeedback((prev) => ({
                                        ...prev,
                                        [msg.id]: prev[msg.id] === 'down' ? (undefined as any) : 'down',
                                      }))
                                    }
                                    className={`w-8 h-8 rounded-full border flex items-center justify-center transition-colors ${
                                      msgFeedback[msg.id] === 'down'
                                        ? 'border-rose-400/70 bg-rose-500/20 text-rose-400'
                                        : 'border-sky-400/25 bg-slate-100/90 dark:bg-[#0D1E4A]/90 text-amber-500/80 dark:text-amber-300/80 hover:border-cyan-400/60'
                                    }`}
                                    aria-label="Needs improvement"
                                    title="Needs improvement"
                                  >
                                    <ThumbsDown className="w-3.5 h-3.5" />
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleCopyMessage(msg)}
                                    className="w-8 h-8 rounded-full border border-sky-400/25 bg-slate-100/90 dark:bg-[#0D1E4A]/90 text-slate-600 dark:text-sky-100 hover:border-cyan-400/60 flex items-center justify-center transition-colors"
                                    aria-label="Copy response"
                                    title="Copy"
                                  >
                                    {copiedMsgId === msg.id ? (
                                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>

                                  <button
                                    type="button"
                                    disabled={sharingMsgId === msg.id}
                                    onClick={() => void handleShareMessage(msg)}
                                    className="w-8 h-8 rounded-full border border-sky-400/25 bg-slate-100/90 dark:bg-[#0D1E4A]/90 text-slate-600 dark:text-sky-100 hover:border-cyan-400/60 flex items-center justify-center transition-colors"
                                    aria-label="Share link & QR"
                                    title="Share link & QR"
                                  >
                                    {sharingMsgId === msg.id ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <Share2 className="w-3.5 h-3.5" />
                                    )}
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedMsgActions((prev) => ({
                                        ...prev,
                                        [msg.id]: !prev[msg.id],
                                      }))
                                    }
                                    className={`w-8 h-8 rounded-full border flex items-center justify-center transition-colors ${
                                      expandedMsgActions[msg.id]
                                        ? 'border-cyan-400 bg-blue-600 text-white'
                                        : 'border-sky-400/25 bg-slate-100/90 dark:bg-[#0D1E4A]/90 text-slate-600 dark:text-sky-100 hover:border-cyan-400/60'
                                    }`}
                                    aria-label="More message actions"
                                    title="Listen, Retry, Export"
                                  >
                                    <ChevronDown
                                      className={`w-3.5 h-3.5 transition-transform ${
                                        expandedMsgActions[msg.id] ? 'rotate-180' : ''
                                      }`}
                                    />
                                  </button>
                                </div>

                                {expandedMsgActions[msg.id] && (
                                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                    <button
                                      type="button"
                                      onClick={() => handleSpeakMessage(msg)}
                                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                                        playingMessageId === msg.id
                                          ? 'bg-blue-600 text-white'
                                          : 'border border-sky-400/25 bg-slate-100 dark:bg-[#0D1E4A] text-slate-700 dark:text-sky-100'
                                      }`}
                                    >
                                      <Volume2 className="w-3.5 h-3.5" />
                                      <span>{playingMessageId === msg.id ? 'Stop' : 'Listen'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleRegenerate(msg.id)}
                                      className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/25 bg-slate-100 dark:bg-[#0D1E4A] px-3 py-1 text-xs font-medium text-slate-700 dark:text-sky-100"
                                    >
                                      <RefreshCw className="w-3.5 h-3.5" />
                                      <span>Retry</span>
                                    </button>
                                    {(msg.content.length > 400 || activeThread.mode === 'research') && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => handleExportMarkdown(msg)}
                                          className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/25 bg-slate-100 dark:bg-[#0D1E4A] px-3 py-1 text-xs font-medium text-slate-700 dark:text-sky-100"
                                        >
                                          <FileText className="w-3.5 h-3.5" />
                                          <span>Export .md</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handlePrintReportPdf(msg)}
                                          className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/25 bg-slate-100 dark:bg-[#0D1E4A] px-3 py-1 text-xs font-medium text-slate-700 dark:text-sky-100"
                                        >
                                          <Printer className="w-3.5 h-3.5" />
                                          <span>Print PDF</span>
                                        </button>
                                      </>
                                    )}
                                    {(() => {
                                      const idx = activeThread.messages.findIndex((m) => m.id === msg.id);
                                      const prevUser =
                                        idx > 0
                                          ? [...activeThread.messages.slice(0, idx)]
                                              .reverse()
                                              .find((m) => m.role === 'user')
                                          : undefined;
                                      const seedText = prevUser?.content || '';
                                      if (!detectAdCreationRequest(seedText)) return null;
                                      return (
                                        <button
                                          type="button"
                                          onClick={() => openAdStudioWithPrompt(seedText)}
                                          className="inline-flex items-center gap-1.5 rounded-full bg-blue-600/20 border border-blue-500/40 px-3 py-1 text-xs font-semibold text-blue-700 dark:text-blue-300"
                                        >
                                          <Film className="w-3.5 h-3.5" />
                                          <span>Open in AI Ad Studio</span>
                                        </button>
                                      );
                                    })()}
                                  </div>
                                )}
                              </div>
                            )}
                            </div>
                          </div>
                        )}
                      </div>
                      ))}

                      {/* Related Suggestions Follow-up Chips */}
                      {!isStreaming &&
                        activeThread.messages.length > 0 &&
                        activeThread.messages[activeThread.messages.length - 1]?.role === 'assistant' &&
                        Boolean(activeThread.messages[activeThread.messages.length - 1]?.content) && (() => {
                          const lastAssistant = activeThread.messages[activeThread.messages.length - 1];
                          const lastUser = [...activeThread.messages].reverse().find((m) => m.role === 'user');
                          const suggestions = buildRelatedSuggestions(
                            lastUser?.content || '',
                            lastAssistant?.content || '',
                            activeThread.mode
                          );
                          return (
                            <div className="space-y-2 pt-1">
                              <div className="text-[11px] font-semibold text-slate-500 dark:text-sky-200/80 px-1">
                                Related Suggestions:
                              </div>
                              <div className="flex flex-wrap gap-2">
                                {suggestions.map((chip) => (
                                  <button
                                    key={chip}
                                    type="button"
                                    onClick={() => void sendMessage(chip, activeThread.mode)}
                                    className="rounded-full india-cosmic-card bg-white/90 dark:bg-[#071538]/90 px-3.5 py-1.5 text-xs font-medium text-slate-800 dark:text-sky-100 hover:border-cyan-400 transition-all text-left"
                                  >
                                    {chip}
                                  </button>
                                ))}
                              </div>
                            </div>
                          );
                        })()}
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>

              {/* Screen 2 Clean Composer Dock: Shown once conversation starts */}
              {activeThread.messages.length > 0 && (
              <div
                className={`shrink-0 border-t border-sky-400/20 px-3 sm:px-6 lg:px-10 py-2.5 sm:py-3.5 backdrop-blur-xl ${
                  spaceEnabled
                    ? 'bg-white/95 dark:bg-[#030A1D]/92'
                    : 'bg-[#FAFAFA] dark:bg-[#050E24]'
                }`}
              >
                <div className="mx-auto max-w-4xl xl:max-w-5xl space-y-2">
                  {/* Mode Selector & Tools live cleanly inside composerOptionsOpen (triggered via Tools icon) */}

                  {/* Attachment Preview Row */}
                  {attachments.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {attachments.map((att) => (
                        <div
                          key={att.id}
                          className="relative inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                        >
                          {att.previewUrl ? (
                            att.mimeType.startsWith('video/') ? (
                              <video
                                src={att.previewUrl}
                                muted
                                playsInline
                                preload="metadata"
                                className="h-7 w-9 rounded object-cover"
                              />
                            ) : (
                              <img
                                src={att.previewUrl}
                                alt={att.name}
                                referrerPolicy="no-referrer"
                                className="h-7 w-7 rounded object-cover"
                              />
                            )
                          ) : (
                            <ImagePlus className="w-4 h-4 text-slate-400" />
                          )}
                          <span className="max-w-[140px] truncate">{att.name}</span>
                          <button
                            type="button"
                            onClick={() => {
                              if (att.previewUrl?.startsWith('blob:')) {
                                URL.revokeObjectURL(att.previewUrl);
                              }
                              void removePendingAttachmentFromIdb(att.id);
                              setAttachments((prev) => prev.filter((item) => item.id !== att.id));
                            }}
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

                  {/* Active Custom AI Expert Banner */}
                  {activeExpert && (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/80 dark:bg-emerald-950/30 px-3 py-2 text-xs">
                      <span className="font-semibold text-emerald-800 dark:text-emerald-300 truncate">
                        Active Specialist: {activeExpert.name} ({activeExpert.role})
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveExpert(null)}
                        className="rounded-lg bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 shrink-0"
                      >
                        Switch Back
                      </button>
                    </div>
                  )}

                  {/* Expandable Composer Power Options & Mode Switcher */}
                  {composerOptionsOpen && (
                    <div className="rounded-2xl india-cosmic-card bg-white/95 dark:bg-[#071536]/95 p-2.5 space-y-2 shadow-sm">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(
                          [
                            { id: 'chat', label: 'Smart AI' },
                            { id: 'photo', label: 'HD Photo' },
                            { id: 'video', label: 'MP4 Video' },
                            { id: 'build_app', label: 'Build App' },
                            { id: 'doer', label: 'Auto Doer' },
                            { id: 'search', label: 'Live Web' },
                            { id: 'research', label: 'Deep Research' },
                            { id: 'maps', label: 'Maps' },
                          ] as { id: ChatMode; label: string }[]
                        ).map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => updateActiveThread((t) => ({ ...t, mode: m.id }))}
                            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all ${
                              activeThread.mode === m.id
                                ? 'india-glow-cta text-white'
                                : 'bg-slate-100 dark:bg-[#0D1E49] text-slate-700 dark:text-sky-100'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-sky-400/15">
                      <button
                        type="button"
                        onClick={() =>
                          setSettings((s) => ({ ...s, lockInDevice: !s.lockInDevice }))
                        }
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors min-h-[34px] ${
                          settings.lockInDevice
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-100 dark:bg-[#0D1E49] text-slate-700 dark:text-sky-100'
                        }`}
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>{settings.lockInDevice ? 'Locked (0 Cloud)' : 'Privacy Lock'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setSettings((s) => ({
                            ...s,
                            bandwidthMode:
                              s.bandwidthMode === 'auto'
                                ? 'lite'
                                : s.bandwidthMode === 'lite'
                                ? 'offline'
                                : s.bandwidthMode === 'offline'
                                ? 'edge'
                                : 'auto',
                          }))
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-[#0D1E49] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-sky-100 min-h-[34px]"
                      >
                        <Zap className="w-3.5 h-3.5 text-amber-500" />
                        <span>
                          {settings.bandwidthMode === 'edge'
                            ? 'Edge 0ms'
                            : settings.bandwidthMode === 'offline'
                            ? 'Offline'
                            : settings.bandwidthMode === 'lite'
                            ? '2G/3G Lite'
                            : 'Fast Auto'}
                        </span>
                      </button>

                      {activeThread.mode !== 'maps' && !settings.lockInDevice && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              if (knowledgeDocs.length === 0) {
                                setComposerOptionsOpen(false);
                                setRequestedApp('memory_vault');
                                setActiveView('apps');
                              } else {
                                setUseKnowledgeVaultInChat((v) => !v);
                              }
                            }}
                            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium min-h-[34px] ${
                              useKnowledgeVaultInChat && knowledgeDocs.length > 0
                                ? 'bg-violet-600 text-white'
                                : 'bg-slate-100 dark:bg-[#0D1E49] text-slate-700 dark:text-sky-100'
                            }`}
                          >
                            <FolderOpen className="w-3.5 h-3.5" />
                            <span>
                              {knowledgeDocs.length > 0 ? `Docs (${knowledgeDocs.length})` : 'Add Docs'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setCompareMode((v) => !v)}
                            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium min-h-[34px] ${
                              compareMode
                                ? 'bg-amber-600 text-white'
                                : 'bg-slate-100 dark:bg-[#0D1E49] text-slate-700 dark:text-sky-100'
                            }`}
                          >
                            <Columns3 className="w-3.5 h-3.5" />
                            <span>Compare 3x</span>
                          </button>

                          <button
                            type="button"
                            disabled={!input.trim() || isImprovingPrompt}
                            onClick={() => void handleImprovePrompt()}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500/15 border border-sky-400/35 px-3 py-1.5 text-xs font-medium text-sky-700 dark:text-cyan-300 disabled:opacity-45 min-h-[34px]"
                            title="Enhance typed prompt for sharper AI output"
                          >
                            {isImprovingPrompt ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Wand2 className="w-3.5 h-3.5" />
                            )}
                            <span>{isImprovingPrompt ? 'Polishing...' : 'Improve Prompt'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={handleExportFullChat}
                            disabled={activeThread.messages.length === 0}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-[#0D1E49] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-sky-100 disabled:opacity-45 min-h-[34px]"
                            title="Download entire conversation as Markdown"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Export Chat</span>
                          </button>
                        </>
                      )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-sky-400/15">
                        <span className="text-[10px] font-semibold text-slate-500 dark:text-sky-200/70 mr-1">
                          Boost:
                        </span>
                        {[
                          { label: 'Step-by-Step', add: 'Explain step-by-step clearly with practical examples: ' },
                          { label: 'Pros & Cons', add: 'Compare pros, cons, and best pick in a clean table for: ' },
                          { label: 'Hinglish Easy', add: 'Aasan Hinglish me samjhao real-life example ke saath: ' },
                          { label: 'Code Fix', add: 'Debug, optimize, and explain this code clearly: ' },
                        ].map((b) => (
                          <button
                            key={b.label}
                            type="button"
                            onClick={() => {
                              setInput((prev) => (prev.trim() ? `${b.add}${prev.trim()}` : b.add));
                              textareaRef.current?.focus();
                            }}
                            className="rounded-full border border-sky-400/25 bg-slate-50 dark:bg-[#0B1C45] px-2.5 py-0.5 text-[11px] font-medium text-slate-700 dark:text-sky-100 hover:border-cyan-400"
                          >
                            + {b.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Elevated Glowing Pill Composer (Matches Screen 2 Mockup) */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-1 rounded-full border border-sky-400/65 bg-white dark:bg-[#05102B]/95 pl-1.5 pr-0 shadow-[0_0_24px_rgba(14,165,233,0.3)] focus-within:border-cyan-400 focus-within:ring-2 focus-within:ring-cyan-400/30 transition-all overflow-hidden min-h-[48px]">
                      <button
                        type="button"
                        onClick={toggleVoiceRecording}
                        disabled={isTranscribing}
                        className={`w-9 h-9 rounded-full transition-colors flex items-center justify-center shrink-0 ${
                          isRecording
                            ? 'bg-red-600 text-white'
                            : 'text-slate-600 dark:text-sky-100 hover:bg-sky-50 dark:hover:bg-sky-950/60'
                        }`}
                        aria-label={isRecording ? 'Stop voice input' : 'Start voice input'}
                        title="Voice input"
                      >
                        {isTranscribing ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Mic className="w-4.5 h-4.5" />
                        )}
                      </button>

                      <textarea
                        ref={textareaRef}
                        rows={1}
                        value={input}
                        onChange={(e) => {
                          setInput(e.target.value);
                          e.target.style.height = 'auto';
                          e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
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
                            : activeThread.mode === 'photo'
                            ? 'Photo ka description likhein...'
                            : activeThread.mode === 'video'
                            ? 'MP4 video scene likhein...'
                            : activeThread.mode === 'build_app'
                            ? 'Koi bhi app batayein...'
                            : 'Type a message...'
                        }
                        className="flex-1 resize-none bg-transparent py-2.5 px-1 text-sm sm:text-[15px] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-sky-200/60 focus:outline-none max-h-[120px]"
                      />

                      <button
                        type="button"
                        onClick={() => setComposerOptionsOpen((v) => !v)}
                        className={`w-8 h-8 rounded-full transition-colors flex items-center justify-center shrink-0 ${
                          composerOptionsOpen || settings.lockInDevice || compareMode || activeThread.mode !== 'chat'
                            ? 'text-cyan-400 bg-sky-50 dark:bg-sky-950/60'
                            : 'text-slate-500 dark:text-sky-200 hover:bg-sky-50 dark:hover:bg-sky-950/60'
                        }`}
                        aria-label="Toggle modes and AI tools"
                        title="Modes, Compare & Privacy"
                      >
                        <SlidersHorizontal className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setMediaChooserOpen(true)}
                        className="w-9 h-9 rounded-full text-slate-500 dark:text-sky-200 hover:text-slate-900 dark:hover:text-white hover:bg-sky-50 dark:hover:bg-sky-950/60 transition-colors flex items-center justify-center shrink-0"
                        aria-label="Upload photo or video via Camera or Gallery"
                        title="Camera ya Phone Gallery se Photo/Video upload karein"
                      >
                        <ImageIcon className="w-4.5 h-4.5" />
                      </button>

                      {isStreaming ? (
                        <button
                          type="button"
                          onClick={handleStopStreaming}
                          className="h-12 px-4 bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 transition-opacity inline-flex items-center gap-1.5 text-xs font-semibold shrink-0"
                          aria-label="Stop generating"
                        >
                          <Square className="w-3.5 h-3.5" />
                          <span>Stop</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void sendMessage()}
                          disabled={!input.trim() && attachments.length === 0}
                          className="h-12 px-4 bg-gradient-to-r from-[#1D6BFF] to-[#2B82FF] shadow-[0_0_16px_rgba(37,99,235,0.55)] text-white disabled:opacity-45 transition-all flex items-center justify-center shrink-0"
                          aria-label="Send message"
                        >
                          <Send className="w-4.5 h-4.5" />
                        </button>
                      )}
                    </div>

                    {/* Screen 2 Exact 4-Pill Row (Voice | Image | PDF | Web) */}
                    <div className="grid grid-cols-4 gap-1.5 items-center">
                      <button
                        type="button"
                        onClick={() => setVoiceCallOpen(true)}
                        disabled={isStreaming}
                        className="inline-flex items-center justify-center gap-1.5 rounded-full india-cosmic-card bg-white/90 dark:bg-[#061333]/90 py-1.5 px-2 text-xs font-semibold text-slate-700 dark:text-sky-100 hover:border-cyan-400 transition-all min-h-[34px] whitespace-nowrap"
                      >
                        <Mic className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                        <span>Voice</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => updateActiveThread((t) => ({ ...t, mode: t.mode === 'photo' ? 'chat' : 'photo' }))}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-full py-1.5 px-2 text-xs font-semibold transition-all min-h-[34px] whitespace-nowrap ${
                          activeThread.mode === 'photo'
                            ? 'india-glow-cta text-white'
                            : 'india-cosmic-card bg-white/90 dark:bg-[#061333]/90 text-slate-700 dark:text-sky-100 hover:border-cyan-400'
                        }`}
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                        <span>Image</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center justify-center gap-1.5 rounded-full india-cosmic-card bg-white/90 dark:bg-[#061333]/90 py-1.5 px-2 text-xs font-semibold text-slate-700 dark:text-sky-100 hover:border-cyan-400 transition-all min-h-[34px] whitespace-nowrap"
                      >
                        <FileText className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                        <span>PDF</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setWebSearchEnabled((v) => !v)}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-full py-1.5 px-2 text-xs font-semibold transition-all min-h-[34px] whitespace-nowrap ${
                          webSearchEnabled
                            ? 'india-glow-cta text-white'
                            : 'india-cosmic-card bg-white/90 dark:bg-[#061333]/90 text-slate-700 dark:text-sky-100 hover:border-cyan-400'
                        }`}
                      >
                        <Globe className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                        <span>Web</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
              )}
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

      <ProIndiaFloatingBar
        active={proIndiaMode}
        stage={proVoiceStage}
        transcriptPreview={proTranscriptPreview}
        errorMessage={proErrorMsg}
        isPaused={proPaused}
        isSpeaking={Boolean(playingMessageId)}
        autoInterruptEnabled={proAutoInterrupt}
        wakeOnlyMode={proWakeOnly}
        hasSpeechRec={hasBrowserSpeechRec}
        isRecordingFallback={isRecording}
        onTogglePause={() => {
          if (proPaused) {
            setProPaused(false);
            setProVoiceStage('listening');
            window.setTimeout(() => startProListening(), 80);
          } else {
            setProPaused(true);
            setProVoiceStage('paused');
            stopProListening();
          }
        }}
        onToggleAutoInterrupt={() => setProAutoInterrupt((v) => !v)}
        onToggleWakeOnlyMode={() => setProWakeOnly((v) => !v)}
        onStopSpeaking={() => {
          stopAnyPlayingSpeech();
          if (!proPausedRef.current) {
            scheduleProListenResume(250);
          } else {
            setProVoiceStage('paused');
          }
        }}
        onInterruptAndSpeak={handleInterruptAndListen}
        onManualMicTrigger={() => {
          void toggleVoiceRecording();
        }}
        onRunQuickCommand={(cmd) => {
          void executeProIndiaCommand(cmd);
        }}
        onSwitchToNormal={switchToNormalMode}
      />

      {/* Persistent Curved Glass 5-Tab Bottom Bar Across All Viewports (Matches Photo Mockup) */}
      <nav
        className={`shrink-0 z-30 rounded-t-[24px] border-t border-sky-400/45 shadow-[0_-6px_26px_rgba(14,165,233,0.28)] pb-safe backdrop-blur-xl ${
          spaceEnabled
            ? 'bg-white/95 dark:bg-[#040B1F]/92'
            : 'bg-white dark:bg-[#060F24]'
        }`}
      >
        <div className="max-w-xl mx-auto grid grid-cols-5 h-15 items-center">
          <button
            type="button"
            onClick={openHomeScreen}
            className={`relative flex flex-col items-center justify-center gap-0.5 h-full transition-colors ${
              activeView === 'chat'
                ? 'text-sky-600 dark:text-[#22D3EE] font-semibold'
                : 'text-slate-500 dark:text-white/85'
            }`}
          >
            {activeView === 'chat' && (
              <span aria-hidden="true" className="pointer-events-none absolute inset-x-1 bottom-1 top-1 rounded-2xl bg-[radial-gradient(circle_at_50%_42%,rgba(37,99,235,0.45)_0%,transparent_72%)]" />
            )}
            <Home
              className={`relative w-5 h-5 ${
                activeView === 'chat'
                  ? 'fill-current drop-shadow-[0_0_10px_rgba(56,189,248,0.85)]'
                  : ''
              }`}
            />
            <span className="relative text-[10px] font-medium">Home</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView('search')}
            className={`relative flex flex-col items-center justify-center gap-0.5 h-full transition-colors ${
              activeView === 'search'
                ? 'text-sky-600 dark:text-[#22D3EE] font-semibold'
                : 'text-slate-500 dark:text-white/85'
            }`}
          >
            {activeView === 'search' && (
              <span aria-hidden="true" className="pointer-events-none absolute inset-x-1 bottom-1 top-1 rounded-2xl bg-[radial-gradient(circle_at_50%_42%,rgba(37,99,235,0.45)_0%,transparent_72%)]" />
            )}
            <Search
              className={`relative w-5 h-5 ${
                activeView === 'search' ? 'drop-shadow-[0_0_10px_rgba(56,189,248,0.85)]' : ''
              }`}
            />
            <span className="relative text-[10px] font-medium">Search</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setRequestedApp(null);
              if (activeView === 'apps') {
                setAppsResetSignal((n) => n + 1);
              }
              setActiveView('apps');
            }}
            className={`relative flex flex-col items-center justify-center gap-0.5 h-full transition-colors ${
              activeView === 'apps'
                ? 'text-sky-600 dark:text-[#22D3EE] font-semibold'
                : 'text-slate-500 dark:text-white/85'
            }`}
          >
            {activeView === 'apps' && (
              <span aria-hidden="true" className="pointer-events-none absolute inset-x-1 bottom-1 top-1 rounded-2xl bg-[radial-gradient(circle_at_50%_42%,rgba(37,99,235,0.45)_0%,transparent_72%)]" />
            )}
            <LayoutGrid
              className={`relative w-5 h-5 ${
                activeView === 'apps' ? 'drop-shadow-[0_0_10px_rgba(56,189,248,0.85)]' : ''
              }`}
            />
            <span className="relative text-[10px] font-medium">Apps</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView('telescope')}
            className={`relative flex flex-col items-center justify-center gap-0.5 h-full transition-colors ${
              activeView === 'telescope'
                ? 'text-sky-600 dark:text-[#22D3EE] font-semibold'
                : 'text-slate-500 dark:text-white/85'
            }`}
          >
            {activeView === 'telescope' && (
              <span aria-hidden="true" className="pointer-events-none absolute inset-x-1 bottom-1 top-1 rounded-2xl bg-[radial-gradient(circle_at_50%_42%,rgba(37,99,235,0.45)_0%,transparent_72%)]" />
            )}
            <Telescope
              className={`relative w-5 h-5 ${
                activeView === 'telescope' ? 'drop-shadow-[0_0_10px_rgba(56,189,248,0.85)]' : ''
              }`}
            />
            <span className="relative text-[10px] font-medium">Telescope</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveView('tools');
              setNewlyAddedNotice(false);
            }}
            className={`relative flex flex-col items-center justify-center gap-0.5 h-full transition-colors ${
              activeView === 'tools'
                ? 'text-sky-600 dark:text-[#22D3EE] font-semibold'
                : 'text-slate-500 dark:text-white/85'
            }`}
          >
            {activeView === 'tools' && (
              <span aria-hidden="true" className="pointer-events-none absolute inset-x-1 bottom-1 top-1 rounded-2xl bg-[radial-gradient(circle_at_50%_42%,rgba(37,99,235,0.45)_0%,transparent_72%)]" />
            )}
            <Calendar
              className={`relative w-5 h-5 ${
                activeView === 'tools' ? 'drop-shadow-[0_0_10px_rgba(56,189,248,0.85)]' : ''
              }`}
            />
            <span className="relative text-[10px] font-medium">Daily</span>
          </button>
        </div>
      </nav>
      </div>

      {founderOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-4">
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

      <Suspense fallback={null}>
        {voiceCallOpen && (
          <VoiceConversationModal
            open={voiceCallOpen}
            onClose={() => {
              setVoiceCallOpen(false);
              setModalVoiceLevel(0);
            }}
            language={settings.language}
            onChangeLanguage={(nextLang) => setSettings((s) => ({ ...s, language: nextLang }))}
            dialectTone={settings.dialectTone}
            onChangeDialectTone={(nextTone) => setSettings((s) => ({ ...s, dialectTone: nextTone }))}
            voice={settings.voice}
            onChangeVoice={(nextVoice) => setSettings((s) => ({ ...s, voice: nextVoice }))}
            onAudioLevelChange={setModalVoiceLevel}
            historySeed={activeThread.messages.slice(-10).map((m) => ({
              role: m.role,
              content: m.content,
            }))}
            lockInDevice={settings.lockInDevice}
            pendingReminderCount={pendingReminderCount}
            onOpenReminders={() => setRemindersOpen(true)}
            onCallSummarySaved={(entry: CallSummaryEntry) => {
              const now = Date.now();
              const actionsText =
                entry.actionItems.length > 0
                  ? `\n\n**Action Items:**\n${entry.actionItems.map((a) => `- ${a}`).join('\n')}`
                  : '';
              updateActiveThread((t) => ({
                ...t,
                updatedAt: now,
                messages: [
                  ...t.messages,
                  {
                    id: `msg-${now}-summary`,
                    role: 'assistant',
                    content: `### Voice Call Summary Saved to Keep Notes\n**${entry.title}**\n\n${entry.summary}${actionsText}`,
                    timestamp: now,
                    recoveryNote: 'Saved to Keep Notes & Memory Vault',
                  },
                ],
              }));
            }}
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
        )}
      </Suspense>

      {dueReminderAlert && (
        <div className="fixed bottom-20 md:bottom-6 right-4 left-4 sm:left-auto sm:w-96 z-50 rounded-2xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-slate-900 p-4 shadow-2xl space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                  INDIA Reminder Alert
                </div>
                <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {dueReminderAlert.title}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDueReminderAlert(null)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white"
              aria-label="Dismiss alert"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setReminders(toggleCompleteReminder(dueReminderAlert.id));
                setDueReminderAlert(null);
              }}
              className="flex-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 py-2 text-xs font-semibold text-white min-h-[38px]"
            >
              Mark Done
            </button>
            <button
              type="button"
              onClick={() => {
                setReminders(snoozeReminder(dueReminderAlert.id, 15));
                setDueReminderAlert(null);
              }}
              className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[38px]"
            >
              Snooze 15m
            </button>
          </div>
        </div>
      )}

      <Suspense fallback={null}>
        {commandPaletteOpen && (
          <CommandPaletteModal
            open={commandPaletteOpen}
            onClose={() => setCommandPaletteOpen(false)}
            threads={threads}
            pendingReminderCount={pendingReminderCount}
            onSelectApp={(appId) => {
              setRequestedApp(appId);
              setActiveView('apps');
            }}
            onSelectView={(view) => {
              if (view === 'tools') setNewlyAddedNotice(false);
              setActiveView(view);
            }}
            onSelectThread={(threadId) => {
              setActiveThreadId(threadId);
              setActiveView('chat');
            }}
            onNewChat={() => handleNewChat('chat')}
            onOpenVoiceCall={() => setVoiceCallOpen(true)}
            onOpenReminders={() => setRemindersOpen(true)}
            onOpenPinSetup={() => setPinSetupOpen(true)}
            onOpenRewards={() => setRewardsOpen(true)}
            onAskAi={(prompt) => {
              setActiveView('chat');
              void sendMessage(prompt, 'chat');
            }}
          />
        )}

        {remindersOpen && (
          <SmartRemindersModal
            open={remindersOpen}
            reminders={reminders}
            onChange={(next) => setReminders(next)}
            onClose={() => setRemindersOpen(false)}
          />
        )}
      </Suspense>

      <PinLockOverlay
        locked={appLocked}
        setupOpen={pinSetupOpen}
        config={pinConfig}
        currentUserEmail={currentUser?.email || null}
        onUnlockSuccess={() => setAppLocked(false)}
        onUpdateConfig={(next) => setPinConfig(next)}
        onCloseSetup={() => setPinSetupOpen(false)}
        onRecoverWithGoogle={async () => {
          if (auth.currentUser?.emailVerified) return true;
          try {
            const u = await signInWithGoogle();
            return Boolean(u?.emailVerified);
          } catch {
            return false;
          }
        }}
      />

      <Suspense fallback={null}>
        {rewardsOpen && (
          <StreakRewardsModal
            open={rewardsOpen}
            onClose={() => setRewardsOpen(false)}
            streak={streakState}
            currentAccent={settings.accentTheme || 'ocean'}
            onSelectAccent={(accentTheme) => setSettings((s) => ({ ...s, accentTheme }))}
            onStreakUpdated={(next) => setStreakState(next)}
            onOpenPromoteKit={() => {
              setRewardsOpen(false);
              setPromoteKitOpen(true);
            }}
          />
        )}

        {promoteKitOpen && (
          <PromoteAppKitModal
            open={promoteKitOpen}
            onClose={() => setPromoteKitOpen(false)}
            onLaunchVideoAdStudio={(seed) => {
              openAdStudioWithPrompt(seed);
            }}
          />
        )}

        {indiaAssistantOpen && (
          <VoiceAssistantSecurityView
            language={settings.language}
            fullScreenMode
            onExitFullScreen={() => setIndiaAssistantOpen(false)}
            onOpenInSearch={(query) => {
              setIndiaAssistantOpen(false);
              setActiveView('search');
              setHeroCommandInput(query);
            }}
            onOpenFeature={(appId) => {
              setIndiaAssistantOpen(false);
              setRequestedApp(appId);
              setActiveView('apps');
            }}
            onLaunchAppUrl={(url) => {
              setIndiaAssistantOpen(false);
              setActiveAppRunnerUrl(url);
            }}
          />
        )}

        {activeAppRunnerUrl && (
          <UniversalAppRunnerModal
            targetUrl={activeAppRunnerUrl}
            onClose={() => setActiveAppRunnerUrl(null)}
            onBuildCloneMiniApp={(prompt) => {
              setActiveAppRunnerUrl(null);
              setActiveView('chat');
              void sendMessage(prompt, 'build_app');
            }}
            onOpenMiniAppInBuilder={(builtApp) => {
              setActiveAppRunnerUrl(null);
              setAppBuilderSeed(builtApp);
              setRequestedApp('app_builder');
              setActiveView('apps');
            }}
          />
        )}
      </Suspense>

      <ShareChatModal
        share={shareChatModalData}
        onClose={() => setShareChatModalData(null)}
      />

      <SharedChatViewerModal
        share={sharedChatViewer}
        onContinueInIndia={() => setSharedChatViewer(null)}
      />

      <PermissionOnboardingModal
        open={permissionOnboardingOpen}
        initialName={customProfileName || currentUser?.displayName || ''}
        onComplete={(savedPermissions, savedName) => {
          setAppPermissions(savedPermissions);
          setNotificationsEnabled(savedPermissions.notifications);
          if (savedName) {
            const stored = saveUserProfileName(savedName);
            setCustomProfileName(stored);
          }
          setPermissionOnboardingOpen(false);
        }}
      />

      <MediaUploadChooserModal
        open={mediaChooserOpen}
        permissions={appPermissions}
        onClose={() => setMediaChooserOpen(false)}
        onFilesPicked={(picked) => attachFiles(picked)}
        onOpenProfilePermissions={() => {
          setDrawerTab('settings');
          setSidebarOpen(true);
        }}
      />

      <OfflineIndicator
        bandwidthMode={settings.bandwidthMode}
        lockInDevice={settings.lockInDevice}
      />
    </div>
  );
}
