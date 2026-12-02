import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { type User } from 'firebase/auth';
import {
  ArrowLeft,
  ArrowUpRight,
  Blocks,
  BookOpen,
  Brain,
  Calendar,
  CalendarPlus,
  Camera,
  ChevronRight,
  Clock,
  FileSpreadsheet,
  FileText,
  Film,
  GraduationCap,
  HeartPulse,
  Landmark,
  Languages,
  LayoutGrid,
  Loader2,
  Lock,
  MapPin,
  Newspaper,
  PhoneCall,
  Pin,
  Presentation,
  Search,
  ShieldAlert,
  StickyNote,
  Telescope,
  Video,
  Wand2,
  WifiOff,
} from 'lucide-react';
import indiaLogo from '../assets/images/india_app_logo_1794727269228.jpg';
import { BandwidthMode, DialectTone, DirectGeneratedApp, LanguagePreference, VoicePreset } from '../types/aether';
import type { AiMemoryEntry, KnowledgeDocEntry } from '../utils/memoryKnowledgeStore';
import type { CustomExpertPersona } from '../types/aether';

const CalendarApp = lazy(() => import('./apps/ProductivityApps').then((m) => ({ default: m.CalendarApp })));
const DocsApp = lazy(() => import('./apps/ProductivityApps').then((m) => ({ default: m.DocsApp })));
const KeepTasksApp = lazy(() => import('./apps/ProductivityApps').then((m) => ({ default: m.KeepTasksApp })));
const SheetsApp = lazy(() => import('./apps/ProductivityApps').then((m) => ({ default: m.SheetsApp })));
const SlidesApp = lazy(() => import('./apps/ProductivityApps').then((m) => ({ default: m.SlidesApp })));
const LensApp = lazy(() => import('./apps/UtilityMediaApps').then((m) => ({ default: m.LensApp })));
const MapsApp = lazy(() => import('./apps/UtilityMediaApps').then((m) => ({ default: m.MapsApp })));
const NewsApp = lazy(() => import('./apps/UtilityMediaApps').then((m) => ({ default: m.NewsApp })));
const TranslateApp = lazy(() => import('./apps/UtilityMediaApps').then((m) => ({ default: m.TranslateApp })));
const YoutubeWebApp = lazy(() => import('./apps/UtilityMediaApps').then((m) => ({ default: m.YoutubeWebApp })));
const VideoAdStudio = lazy(() => import('./VideoAdStudio').then((m) => ({ default: m.VideoAdStudio })));
const GovUtilityHub = lazy(() => import('./apps/GovUtilityHub').then((m) => ({ default: m.GovUtilityHub })));
const LifeHealthArchitectView = lazy(() =>
  import('./apps/LifeHealthArchitectView').then((m) => ({ default: m.LifeHealthArchitectView }))
);
const EdgeAiPrivacyView = lazy(() => import('./apps/EdgeAiPrivacyView').then((m) => ({ default: m.EdgeAiPrivacyView })));
const OfflineBharatHub = lazy(() => import('./apps/OfflineBharatHub').then((m) => ({ default: m.OfflineBharatHub })));
const SurakshaKavachView = lazy(() =>
  import('./apps/SurakshaKavachView').then((m) => ({ default: m.SurakshaKavachView }))
);
const DukaanKhatabookView = lazy(() =>
  import('./apps/DukaanKhatabookView').then((m) => ({ default: m.DukaanKhatabookView }))
);
const StudentExamMentorView = lazy(() =>
  import('./apps/StudentExamMentorView').then((m) => ({ default: m.StudentExamMentorView }))
);
const EmergencySosView = lazy(() => import('./apps/EmergencySosView').then((m) => ({ default: m.EmergencySosView })));
const PanchangCardsView = lazy(() => import('./apps/PanchangCardsView').then((m) => ({ default: m.PanchangCardsView })));
const TelescopeView = lazy(() => import('./apps/TelescopeView').then((m) => ({ default: m.TelescopeView })));
const PhotoVideoStudio = lazy(() => import('./apps/PhotoVideoStudio').then((m) => ({ default: m.PhotoVideoStudio })));
const AppBuilderStudio = lazy(() => import('./apps/AppBuilderStudio').then((m) => ({ default: m.AppBuilderStudio })));
const MemoryKnowledgeVaultView = lazy(() =>
  import('./apps/MemoryKnowledgeVaultView').then((m) => ({ default: m.MemoryKnowledgeVaultView }))
);
const DocAnalyzerStudio = lazy(() => import('./apps/DocAnalyzerStudio').then((m) => ({ default: m.DocAnalyzerStudio })));
const AiExpertsStudio = lazy(() => import('./apps/AiExpertsStudio').then((m) => ({ default: m.AiExpertsStudio })));
const ResumeBiodataStudio = lazy(() =>
  import('./apps/ResumeBiodataStudio').then((m) => ({ default: m.ResumeBiodataStudio }))
);
const ViralCreatorKitStudio = lazy(() =>
  import('./apps/ViralCreatorKitStudio').then((m) => ({ default: m.ViralCreatorKitStudio }))
);
const TripSplitStudio = lazy(() => import('./apps/TripSplitStudio').then((m) => ({ default: m.TripSplitStudio })));
const ReceiptScannerStudio = lazy(() =>
  import('./apps/ReceiptScannerStudio').then((m) => ({ default: m.ReceiptScannerStudio }))
);
const KidsSafeZoneView = lazy(() => import('./apps/KidsSafeZoneView').then((m) => ({ default: m.KidsSafeZoneView })));
const CommunityAppsView = lazy(() => import('./apps/CommunityAppsView').then((m) => ({ default: m.CommunityAppsView })));
const FamilyRoomView = lazy(() => import('./apps/FamilyRoomView').then((m) => ({ default: m.FamilyRoomView })));
const DukaanPosterStudio = lazy(() =>
  import('./apps/DukaanPosterStudio').then((m) => ({ default: m.DukaanPosterStudio }))
);
const MockInterviewStudio = lazy(() =>
  import('./apps/MockInterviewStudio').then((m) => ({ default: m.MockInterviewStudio }))
);
const AudioSummarizerStudio = lazy(() =>
  import('./apps/AudioSummarizerStudio').then((m) => ({ default: m.AudioSummarizerStudio }))
);
const WealthTaxPlannerView = lazy(() =>
  import('./apps/WealthTaxPlannerView').then((m) => ({ default: m.WealthTaxPlannerView }))
);
const CityPulseView = lazy(() => import('./apps/CityPulseView').then((m) => ({ default: m.CityPulseView })));
const DesiMusicStudioView = lazy(() =>
  import('./apps/DesiMusicStudioView').then((m) => ({ default: m.DesiMusicStudioView }))
);
const KisanFasalView = lazy(() => import('./apps/KisanFasalView').then((m) => ({ default: m.KisanFasalView })));
const PujaChecklistView = lazy(() => import('./apps/PujaChecklistView').then((m) => ({ default: m.PujaChecklistView })));
const CodeLabStudio = lazy(() => import('./apps/CodeLabStudio').then((m) => ({ default: m.CodeLabStudio })));
const DietFitnessStudio = lazy(() => import('./apps/DietFitnessStudio').then((m) => ({ default: m.DietFitnessStudio })));
const PdfImageToolkitView = lazy(() =>
  import('./apps/PdfImageToolkitView').then((m) => ({ default: m.PdfImageToolkitView }))
);
const SmartWriterStudio = lazy(() => import('./apps/SmartWriterStudio').then((m) => ({ default: m.SmartWriterStudio })));
const UniversalLinkStudio = lazy(() =>
  import('./apps/UniversalLinkStudio').then((m) => ({ default: m.UniversalLinkStudio }))
);
const WatchLearnStudio = lazy(() =>
  import('./apps/WatchLearnStudio').then((m) => ({ default: m.WatchLearnStudio }))
);
const SmartPhotoVaultView = lazy(() =>
  import('./apps/SmartPhotoVaultView').then((m) => ({ default: m.SmartPhotoVaultView }))
);
const MeraDinDailyHub = lazy(() =>
  import('./apps/MeraDinDailyHub').then((m) => ({ default: m.MeraDinDailyHub }))
);
const RailYatraAlarmStudio = lazy(() =>
  import('./apps/RailYatraAlarmStudio').then((m) => ({ default: m.RailYatraAlarmStudio }))
);
const ExpiryVaultStudio = lazy(() =>
  import('./apps/ExpiryVaultStudio').then((m) => ({ default: m.ExpiryVaultStudio }))
);
const CreativeStudioPro = lazy(() =>
  import('./apps/CreativeStudioPro').then((m) => ({ default: m.CreativeStudioPro }))
);
const WritingStudioPro = lazy(() =>
  import('./apps/WritingStudioPro').then((m) => ({ default: m.WritingStudioPro }))
);
const VoiceAssistantSecurityView = lazy(() =>
  import('./apps/VoiceAssistantSecurityView').then((m) => ({
    default: m.VoiceAssistantSecurityView,
  }))
);
import {
  AudioLines,
  Baby,
  CalendarClock,
  Clapperboard,
  CloudSun,
  Code2,
  Dumbbell,
  FileBadge2,
  Fingerprint,
  Link2,
  ListChecks,
  Mail,
  Minimize2,
  Music,
  PiggyBank,
  PlaySquare,
  Palette,
  PenTool,
  Receipt,
  Rocket,
  ScanText,
  Sprout,
  Store,
  Sun,
  TrainFront,
  UserCheck,
  Users,
} from 'lucide-react';
import { resilientJsonFetch } from '../utils/resilientFetch';

export type SuiteAppId =
  | 'memory_vault'
  | 'app_builder'
  | 'community_apps'
  | 'family_room'
  | 'dukaan_poster'
  | 'mock_interview'
  | 'audio_summary'
  | 'wealth_tax'
  | 'city_pulse'
  | 'desi_music'
  | 'kisan_fasal'
  | 'puja_checklist'
  | 'ai_experts'
  | 'doc_analyzer'
  | 'resume_maker'
  | 'creator_kit'
  | 'trip_split'
  | 'receipt_scanner'
  | 'kids_zone'
  | 'direct_video'
  | 'telescope'
  | 'photo_video'
  | 'gov_utility'
  | 'scam_shield'
  | 'khatabook'
  | 'exam_mentor'
  | 'sos_safety'
  | 'panchang_cards'
  | 'offline_bharat'
  | 'health_architect'
  | 'edge_ai'
  | 'video_ad'
  | 'translate'
  | 'maps'
  | 'lens'
  | 'news'
  | 'docs'
  | 'sheets'
  | 'slides'
  | 'keep_tasks'
  | 'calendar'
  | 'youtube'
  | 'pdf_image_studio'
  | 'code_lab'
  | 'smart_writer'
  | 'fitness_diet'
  | 'link_maker'
  | 'watch_learn'
  | 'photo_vault'
  | 'mera_din'
  | 'rail_yatra'
  | 'expiry_vault'
  | 'creative_studio'
  | 'writing_studio'
  | 'voice_security';

interface GoogleAppsSuiteViewProps {
  language: LanguagePreference;
  dialectTone?: DialectTone;
  voice: VoicePreset;
  savedCity?: string;
  bandwidthMode?: BandwidthMode;
  onChangeBandwidthMode?: (mode: BandwidthMode) => void;
  lockInDevice?: boolean;
  onToggleLockInDevice?: (enabled: boolean) => void;
  currentUser?: User | null;
  onSignInGoogle?: () => Promise<void>;
  onSignOut?: () => Promise<void>;
  onMemoriesChanged?: (items: AiMemoryEntry[]) => void;
  onDocsChanged?: (items: KnowledgeDocEntry[]) => void;
  onOpenInSearch: (query: string) => void;
  resetSignal?: number;
  initialApp?: SuiteAppId | null;
  initialCategory?: SuiteAppCategory | null;
  initialRoomId?: string | null;
  adStudioSeedPrompt?: string | null;
  appBuilderSeed?: DirectGeneratedApp | null;
  activeExpertId?: string | null;
  onActivateExpert?: (expert: CustomExpertPersona) => void;
  onLaunchBuilderSeed?: (app: DirectGeneratedApp) => void;
  onLaunchAppUrl?: (url: string) => void;
}

export type SuiteAppCategory = 'create' | 'india' | 'work' | 'explore';

export interface SuiteAppMeta {
  id: SuiteAppId;
  label: string;
  desc: string;
  category: SuiteAppCategory;
  icon: React.ComponentType<{ className?: string }>;
  tileBg: string;
  iconColor: string;
}

export const SUITE_APPS: SuiteAppMeta[] = [
  {
    id: 'voice_security',
    label: 'Hey INDIA Voice & Biometrics',
    desc: 'Register My Voice (AES-256-GCM), Owner-Only Lock, Anti-Spoofing & 10-Case Test Center',
    category: 'work',
    icon: Fingerprint,
    tileBg: 'bg-cyan-500/15 dark:bg-cyan-500/20',
    iconColor: 'text-cyan-600 dark:text-cyan-400',
  },
  {
    id: 'creative_studio',
    label: 'AI Creative Studio',
    desc: '16 creative tools: Posters, Logos, Thumbnails, Photo Edit, Bg Remover, 2x/4x Upscale & Prompt Architect',
    category: 'create',
    icon: Palette,
    tileBg: 'bg-fuchsia-500/15 dark:bg-fuchsia-500/20',
    iconColor: 'text-fuchsia-600 dark:text-fuchsia-400',
  },
  {
    id: 'writing_studio',
    label: 'AI Writing Studio',
    desc: '15 writing tools, 10 styles, Hinglish converter, Multi-Version compare, DOCX & PDF export',
    category: 'work',
    icon: PenTool,
    tileBg: 'bg-cyan-500/15 dark:bg-cyan-500/20',
    iconColor: 'text-cyan-600 dark:text-cyan-400',
  },
  {
    id: 'mera_din',
    label: 'Mera Din Brief & Trackers',
    desc: '60s spoken morning brief, weather, gold/petrol + pinned Cricket & Exam tracker',
    category: 'india',
    icon: Sun,
    tileBg: 'bg-amber-500/15 dark:bg-amber-500/20',
    iconColor: 'text-amber-600 dark:text-amber-400',
  },
  {
    id: 'rail_yatra',
    label: 'Rail Yatra & Station Alarm',
    desc: 'Live train running status aur GPS station wake-up alarm',
    category: 'india',
    icon: TrainFront,
    tileBg: 'bg-cyan-600/15 dark:bg-cyan-500/20',
    iconColor: 'text-cyan-600 dark:text-cyan-400',
  },
  {
    id: 'expiry_vault',
    label: 'Expiry & Warranty Vault',
    desc: 'Insurance, AC/TV warranty & bill expiry tracker — 7-day alert + OCR autofill',
    category: 'work',
    icon: CalendarClock,
    tileBg: 'bg-rose-600/15 dark:bg-rose-500/20',
    iconColor: 'text-rose-600 dark:text-rose-400',
  },
  {
    id: 'link_maker',
    label: 'Universal Link & App Runner',
    desc: 'Text, Photo, Video, Note ya App ka QR link banayein aur koi bhi App link chalayein',
    category: 'create',
    icon: Link2,
    tileBg: 'bg-sky-600/15 dark:bg-sky-500/20',
    iconColor: 'text-sky-600 dark:text-cyan-400',
  },
  {
    id: 'watch_learn',
    label: 'Watch & Learn Video Hub',
    desc: 'Educational topic videos khojein aur kisi bhi video URL ka Hinglish summary banayein',
    category: 'explore',
    icon: PlaySquare,
    tileBg: 'bg-rose-600/15 dark:bg-rose-500/20',
    iconColor: 'text-rose-600 dark:text-rose-400',
  },
  {
    id: 'photo_vault',
    label: 'Smart Photo & OCR Vault',
    desc: 'Bills, IDs & Notes photo scan karein, auto-folder banayein aur text se search karein',
    category: 'work',
    icon: ScanText,
    tileBg: 'bg-indigo-600/15 dark:bg-indigo-500/20',
    iconColor: 'text-indigo-600 dark:text-indigo-400',
  },
  {
    id: 'pdf_image_studio',
    label: 'PDF, Photo Compress & QR',
    desc: 'Photo size kam karein (KB), Passport crop, Photos-to-PDF & QR Maker',
    category: 'work',
    icon: Minimize2,
    tileBg: 'bg-rose-600/15 dark:bg-rose-500/20',
    iconColor: 'text-rose-600 dark:text-rose-400',
  },
  {
    id: 'code_lab',
    label: 'Code, JSON & Regex Lab',
    desc: 'AI Code Doctor, JSON Formatter, Regex Tester & Base64/JWT tools',
    category: 'work',
    icon: Code2,
    tileBg: 'bg-cyan-600/15 dark:bg-cyan-500/20',
    iconColor: 'text-cyan-600 dark:text-cyan-400',
  },
  {
    id: 'smart_writer',
    label: 'Email, Letter & WA Writer',
    desc: 'Leave email, bank letter, complaint & WhatsApp reply 1-click mein',
    category: 'work',
    icon: Mail,
    tileBg: 'bg-blue-600/15 dark:bg-blue-500/20',
    iconColor: 'text-blue-600 dark:text-blue-400',
  },
  {
    id: 'fitness_diet',
    label: 'Desi Diet & Calorie Studio',
    desc: 'Roti-Dal-Paneer calorie counter, BMI calc & AI home workout plan',
    category: 'india',
    icon: Dumbbell,
    tileBg: 'bg-emerald-600/15 dark:bg-emerald-500/20',
    iconColor: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    id: 'memory_vault',
    label: 'AI Memory & Docs Vault',
    desc: 'Personal memory across chats, PDF RAG Q&A, call summaries & cloud sync',
    category: 'create',
    icon: Brain,
    tileBg: 'bg-purple-600/15 dark:bg-purple-500/20',
    iconColor: 'text-purple-600 dark:text-purple-400',
  },
  {
    id: 'app_builder',
    label: 'INDIA App Studio',
    desc: 'Split Preview, Code Editor & Live Console — koi bhi interactive app banayein',
    category: 'create',
    icon: Blocks,
    tileBg: 'bg-indigo-600/12 dark:bg-indigo-500/20',
    iconColor: 'text-indigo-600 dark:text-indigo-400',
  },
  {
    id: 'community_apps',
    label: 'Community App Store',
    desc: 'Public published mini-apps khelein, remix karein aur link share karein',
    category: 'create',
    icon: Rocket,
    tileBg: 'bg-blue-600/12 dark:bg-blue-500/20',
    iconColor: 'text-blue-600 dark:text-blue-400',
  },
  {
    id: 'family_room',
    label: 'Live Family & Friends Room',
    desc: 'QR invite se multi-device live group chat + @INDIA group AI',
    category: 'india',
    icon: Users,
    tileBg: 'bg-blue-600/15 dark:bg-blue-500/20',
    iconColor: 'text-blue-600 dark:text-blue-400',
  },
  {
    id: 'dukaan_poster',
    label: 'Dukaan Poster & UPI QR',
    desc: 'Festival sale poster PNG banayein scannable UPI QR code ke saath',
    category: 'india',
    icon: Store,
    tileBg: 'bg-amber-600/15 dark:bg-amber-500/20',
    iconColor: 'text-amber-600 dark:text-amber-400',
  },
  {
    id: 'mock_interview',
    label: 'Live Mock Interview Coach',
    desc: 'Webcam mirror, mic answer aur 1-10 AI score + ideal sample reply',
    category: 'work',
    icon: UserCheck,
    tileBg: 'bg-indigo-600/15 dark:bg-indigo-500/20',
    iconColor: 'text-indigo-600 dark:text-indigo-400',
  },
  {
    id: 'audio_summary',
    label: 'Audio & Voice Note Summary',
    desc: 'MP3/voice note upload ya record karke 5-point summary & transcript',
    category: 'work',
    icon: AudioLines,
    tileBg: 'bg-violet-600/15 dark:bg-violet-500/20',
    iconColor: 'text-violet-600 dark:text-violet-400',
  },
  {
    id: 'wealth_tax',
    label: 'Tax, SIP & EMI Planner',
    desc: 'Old vs New Tax slabs, SIP Step-Up curve & EMI prepayment savings',
    category: 'india',
    icon: PiggyBank,
    tileBg: 'bg-emerald-600/15 dark:bg-emerald-500/20',
    iconColor: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    id: 'city_pulse',
    label: 'Mausam, AQI & Mandi Pulse',
    desc: 'Live city weather, 7-day forecast, PM2.5 AQI & Petrol/Mandi bhav',
    category: 'explore',
    icon: CloudSun,
    tileBg: 'bg-sky-600/15 dark:bg-sky-500/20',
    iconColor: 'text-sky-600 dark:text-sky-400',
  },
  {
    id: 'desi_music',
    label: 'Desi Beat, Tabla & Tanpura',
    desc: 'Playable Tabla, Sitar, Tanpura riyaz drone & 16-step beat recorder',
    category: 'create',
    icon: Music,
    tileBg: 'bg-rose-600/15 dark:bg-rose-500/20',
    iconColor: 'text-rose-600 dark:text-rose-400',
  },
  {
    id: 'kisan_fasal',
    label: 'Kisan Fasal & Crop Doctor',
    desc: 'Buvai-NPK schedule, sinchai calendar aur leaf photo se bimari jaanch',
    category: 'india',
    icon: Sprout,
    tileBg: 'bg-emerald-600/15 dark:bg-emerald-500/20',
    iconColor: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    id: 'puja_checklist',
    label: 'Puja & Vivah Checklist',
    desc: 'Tickable Puja/Grih-Pravesh samagri list, budget ₹ & WhatsApp copy',
    category: 'india',
    icon: ListChecks,
    tileBg: 'bg-orange-600/15 dark:bg-orange-500/20',
    iconColor: 'text-orange-600 dark:text-orange-400',
  },
  {
    id: 'ai_experts',
    label: 'Custom AI Experts',
    desc: 'CA Tax, English Coach, Fitness Guru ya apna khud ka specialist bot banayein',
    category: 'india',
    icon: Users,
    tileBg: 'bg-emerald-600/12 dark:bg-emerald-500/20',
    iconColor: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    id: 'doc_analyzer',
    label: 'PDF & Statement Analyzer',
    desc: 'Bank CSV totals, contract red flags & 50-page PDF deep Q&A',
    category: 'work',
    icon: FileSpreadsheet,
    tileBg: 'bg-cyan-600/12 dark:bg-cyan-500/20',
    iconColor: 'text-cyan-600 dark:text-cyan-400',
  },
  {
    id: 'resume_maker',
    label: 'Resume, Biodata & Card',
    desc: '1-click ATS Job Resume, Shaadi Biodata PDF & PNG Visiting Card',
    category: 'work',
    icon: FileBadge2,
    tileBg: 'bg-sky-600/12 dark:bg-sky-500/20',
    iconColor: 'text-sky-600 dark:text-sky-400',
  },
  {
    id: 'creator_kit',
    label: 'Reels Viral Creator Kit',
    desc: '3-sec Hooks, auto-scroll camera Teleprompter, thumbnail & hashtags',
    category: 'create',
    icon: Clapperboard,
    tileBg: 'bg-rose-600/12 dark:bg-rose-500/20',
    iconColor: 'text-rose-600 dark:text-rose-400',
  },
  {
    id: 'trip_split',
    label: 'Trip Plan & Kharch Split',
    desc: 'Doston ke trip ka hisab barabar karein + AI itinerary & packing list',
    category: 'india',
    icon: MapPin,
    tileBg: 'bg-teal-600/12 dark:bg-teal-500/20',
    iconColor: 'text-teal-600 dark:text-teal-400',
  },
  {
    id: 'receipt_scanner',
    label: 'Bill & Receipt Scanner',
    desc: 'Bill photo scan karke automatic monthly budget & category breakdown',
    category: 'india',
    icon: Receipt,
    tileBg: 'bg-amber-600/12 dark:bg-amber-500/20',
    iconColor: 'text-amber-600 dark:text-amber-400',
  },
  {
    id: 'kids_zone',
    label: 'Kids Safe Zone',
    desc: 'Parental PIN gate, Hindi audio kahaniyaan, GK quiz & drawing board',
    category: 'india',
    icon: Baby,
    tileBg: 'bg-orange-500/15 dark:bg-orange-500/20',
    iconColor: 'text-orange-600 dark:text-orange-400',
  },
  {
    id: 'direct_video',
    label: 'Direct Video (.mp4)',
    desc: 'Prompt likh kar HD animated scenes aur editable MP4 video file banayein',
    category: 'create',
    icon: Video,
    tileBg: 'bg-rose-500/12 dark:bg-rose-500/20',
    iconColor: 'text-rose-600 dark:text-rose-400',
  },
  {
    id: 'telescope',
    label: 'Telescope & Optics',
    desc: 'Real rear camera optics, optical/digital zoom, astronomy & night sky',
    category: 'explore',
    icon: Telescope,
    tileBg: 'bg-sky-500/12 dark:bg-sky-500/20',
    iconColor: 'text-sky-600 dark:text-sky-400',
  },
  {
    id: 'photo_video',
    label: 'Text se Photo & Video',
    desc: 'Bas text likh kar HD Photo (.png) aur Cinematic Video (.mp4) banayein',
    category: 'create',
    icon: Wand2,
    tileBg: 'bg-indigo-500/15 dark:bg-indigo-500/20',
    iconColor: 'text-indigo-600 dark:text-indigo-400',
  },
  {
    id: 'video_ad',
    label: 'INDIA Ad Studio',
    desc: 'Chat any company name & generate HD Video Ad (.webm)',
    category: 'create',
    icon: Film,
    tileBg: 'bg-blue-600/15 dark:bg-blue-500/20',
    iconColor: 'text-blue-600 dark:text-blue-400',
  },
  {
    id: 'scam_shield',
    label: 'Suraksha Scam Shield',
    desc: 'Detect fake UPI/KYC links & draft 1930 Cyber complaint',
    category: 'india',
    icon: ShieldAlert,
    tileBg: 'bg-red-500/15 dark:bg-red-500/20',
    iconColor: 'text-red-600 dark:text-red-400',
  },
  {
    id: 'khatabook',
    label: 'Dukaan Khatabook',
    desc: 'Voice Udhaar/Jama ledger, GST Bill Maker & WhatsApp remind',
    category: 'india',
    icon: BookOpen,
    tileBg: 'bg-emerald-500/15 dark:bg-emerald-500/20',
    iconColor: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    id: 'exam_mentor',
    label: 'Student & Exam Mentor',
    desc: 'NCERT/SSC/Railway/UPSC doubt solver, quizzes & alerts',
    category: 'india',
    icon: GraduationCap,
    tileBg: 'bg-violet-500/15 dark:bg-violet-500/20',
    iconColor: 'text-violet-600 dark:text-violet-400',
  },
  {
    id: 'sos_safety',
    label: 'Emergency SOS (112)',
    desc: 'One-tap 112/108/1930 dial, GPS SMS SOS & trusted contacts',
    category: 'india',
    icon: PhoneCall,
    tileBg: 'bg-rose-500/15 dark:bg-rose-500/20',
    iconColor: 'text-rose-600 dark:text-rose-400',
  },
  {
    id: 'panchang_cards',
    label: 'Panchang & Cards',
    desc: 'Choghadiya, Vikram Samvat, festivals & PNG greeting studio',
    category: 'india',
    icon: Calendar,
    tileBg: 'bg-orange-500/15 dark:bg-orange-500/20',
    iconColor: 'text-orange-600 dark:text-orange-400',
  },
  {
    id: 'gov_utility',
    label: 'Govt, Rail & Forms Hub',
    desc: 'IRCTC Rail Journey, DigiLocker & Official Sarkari Forms',
    category: 'india',
    icon: Landmark,
    tileBg: 'bg-amber-500/15 dark:bg-amber-500/20',
    iconColor: 'text-amber-700 dark:text-amber-400',
  },
  {
    id: 'offline_bharat',
    label: 'Offline Bharat (Lite)',
    desc: 'Compressed offline local directory, calculator & desi units',
    category: 'india',
    icon: WifiOff,
    tileBg: 'bg-sky-500/15 dark:bg-sky-500/20',
    iconColor: 'text-sky-600 dark:text-sky-400',
  },
  {
    id: 'health_architect',
    label: 'Life & Health Architect',
    desc: 'Smartwatch sync, routine & proactive wellness',
    category: 'india',
    icon: HeartPulse,
    tileBg: 'bg-rose-500/15 dark:bg-rose-500/20',
    iconColor: 'text-rose-600 dark:text-rose-400',
  },
  {
    id: 'edge_ai',
    label: 'Swadeshi Lock-in-Device',
    desc: 'Zero-data privacy lock, 0ms local AI, vault audit & PII shield',
    category: 'explore',
    icon: Lock,
    tileBg: 'bg-emerald-500/15 dark:bg-emerald-500/20',
    iconColor: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    id: 'translate',
    label: 'INDIA Translate',
    desc: 'Dual-pane text, voice & 29+ languages',
    category: 'work',
    icon: Languages,
    tileBg: 'bg-blue-500/12 dark:bg-blue-500/15',
    iconColor: 'text-blue-600 dark:text-blue-400',
  },
  {
    id: 'maps',
    label: 'INDIA Maps',
    desc: 'Interactive map, nearby places & routes',
    category: 'explore',
    icon: MapPin,
    tileBg: 'bg-emerald-500/12 dark:bg-emerald-500/15',
    iconColor: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    id: 'lens',
    label: 'INDIA Lens',
    desc: 'Scan crops, medicines, products & homework',
    category: 'explore',
    icon: Camera,
    tileBg: 'bg-indigo-500/12 dark:bg-indigo-500/15',
    iconColor: 'text-indigo-600 dark:text-indigo-400',
  },
  {
    id: 'news',
    label: 'INDIA News',
    desc: 'Live briefing, headlines & sources',
    category: 'explore',
    icon: Newspaper,
    tileBg: 'bg-rose-500/12 dark:bg-rose-500/15',
    iconColor: 'text-rose-600 dark:text-rose-400',
  },
  {
    id: 'docs',
    label: 'INDIA Docs',
    desc: 'Rich document editor & writer',
    category: 'work',
    icon: FileText,
    tileBg: 'bg-sky-500/12 dark:bg-sky-500/15',
    iconColor: 'text-sky-600 dark:text-sky-400',
  },
  {
    id: 'sheets',
    label: 'INDIA Sheets',
    desc: 'Live spreadsheet grid & CSV export',
    category: 'work',
    icon: FileSpreadsheet,
    tileBg: 'bg-green-500/12 dark:bg-green-500/15',
    iconColor: 'text-green-600 dark:text-green-400',
  },
  {
    id: 'slides',
    label: 'INDIA Slides',
    desc: 'Widescreen decks & fullscreen present',
    category: 'work',
    icon: Presentation,
    tileBg: 'bg-amber-500/12 dark:bg-amber-500/15',
    iconColor: 'text-amber-600 dark:text-amber-400',
  },
  {
    id: 'keep_tasks',
    label: 'INDIA Keep & Tasks',
    desc: 'Color-coded notes, pins & checklists',
    category: 'work',
    icon: StickyNote,
    tileBg: 'bg-yellow-500/15 dark:bg-yellow-500/15',
    iconColor: 'text-yellow-600 dark:text-yellow-400',
  },
  {
    id: 'calendar',
    label: 'INDIA Calendar',
    desc: 'Monthly schedule grid & .ics invites',
    category: 'work',
    icon: CalendarPlus,
    tileBg: 'bg-blue-600/12 dark:bg-blue-600/15',
    iconColor: 'text-blue-700 dark:text-blue-400',
  },
  {
    id: 'youtube',
    label: 'INDIA Video & Web',
    desc: 'Play videos & summarize any link',
    category: 'explore',
    icon: Video,
    tileBg: 'bg-red-500/12 dark:bg-red-500/15',
    iconColor: 'text-red-600 dark:text-red-400',
  },
];

const APP_CATEGORIES: { id: 'all' | SuiteAppCategory; label: string }[] = [
  { id: 'all', label: 'All Apps' },
  { id: 'india', label: 'Daily India' },
  { id: 'create', label: 'AI & Create' },
  { id: 'work', label: 'Productivity' },
  { id: 'explore', label: 'Space & Explore' },
];

type RoleId = 'student' | 'dukaandar' | 'creator' | 'family';

const ROLE_PICKS: { id: RoleId; label: string; apps: SuiteAppId[] }[] = [
  { id: 'student', label: 'Student', apps: ['exam_mentor', 'mock_interview', 'pdf_image_studio', 'resume_maker'] },
  { id: 'dukaandar', label: 'Dukaandar', apps: ['khatabook', 'dukaan_poster', 'receipt_scanner', 'wealth_tax'] },
  { id: 'creator', label: 'Creator', apps: ['photo_video', 'creator_kit', 'video_ad', 'desi_music'] },
  { id: 'family', label: 'Family', apps: ['family_room', 'panchang_cards', 'sos_safety', 'kisan_fasal'] },
];

export const GoogleAppsSuiteView: React.FC<GoogleAppsSuiteViewProps> = ({
  language,
  dialectTone = 'dost',
  voice,
  savedCity = 'Patna',
  bandwidthMode = 'auto',
  onChangeBandwidthMode,
  lockInDevice = false,
  onToggleLockInDevice,
  currentUser = null,
  onSignInGoogle,
  onSignOut,
  onMemoriesChanged,
  onDocsChanged,
  onOpenInSearch,
  resetSignal = 0,
  initialApp = null,
  initialCategory = null,
  initialRoomId = null,
  adStudioSeedPrompt = null,
  appBuilderSeed = null,
  activeExpertId = null,
  onActivateExpert,
  onLaunchBuilderSeed,
  onLaunchAppUrl,
}) => {
  const [activeApp, setActiveApp] = useState<SuiteAppId | null>(initialApp);
  const [recentAppIds, setRecentAppIds] = useState<SuiteAppId[]>(() => {
    try {
      const raw = localStorage.getItem('india_recent_apps_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.slice(0, 5) as SuiteAppId[];
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [pinnedAppIds, setPinnedAppIds] = useState<SuiteAppId[]>(() => {
    try {
      const raw = localStorage.getItem('india_pinned_apps_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.slice(0, 6) as SuiteAppId[];
      }
    } catch {
      // ignore
    }
    return ['khatabook', 'pdf_image_studio', 'smart_writer', 'city_pulse'];
  });
  const [appSearch, setAppSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [allStudiosMode, setAllStudiosMode] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<'all' | SuiteAppCategory>('all');
  const [selectedRole, setSelectedRole] = useState<RoleId | null>(null);
  const [appError, setAppError] = useState<string | null>(null);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement | null>(null);

  // Universal AI Brain multi-studio planner state
  const [brainOpen, setBrainOpen] = useState(false);
  const [brainGoal, setBrainGoal] = useState('');
  const [brainBusy, setBrainBusy] = useState(false);
  const [brainPlan, setBrainPlan] = useState<{
    summary?: string;
    requiresUserConfirmation?: boolean;
    steps?: Array<{
      stepNumber: number;
      studioId: string;
      studioLabel: string;
      actionTitle: string;
      seedPrompt: string;
      why: string;
    }>;
  } | null>(null);

  const runBrainPlan = async () => {
    if (!brainGoal.trim()) return;
    setBrainBusy(true);
    setAppError(null);
    try {
      const plan = await resilientJsonFetch<{
        summary?: string;
        requiresUserConfirmation?: boolean;
        steps?: Array<{
          stepNumber: number;
          studioId: string;
          studioLabel: string;
          actionTitle: string;
          seedPrompt: string;
          why: string;
        }>;
      }>('/api/universal-brain/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ goal: brainGoal, language }),
      });
      setBrainPlan(plan);
    } catch (err) {
      setAppError(err instanceof Error ? err.message : 'Universal Brain planner unavailable.');
    } finally {
      setBrainBusy(false);
    }
  };

  const todayDayNum = new Date().getDate();

  const togglePinApp = (id: SuiteAppId, e: React.MouseEvent) => {
    e.stopPropagation();
    setPinnedAppIds((prev) => {
      const exists = prev.includes(id);
      const next = exists
        ? prev.filter((item) => item !== id)
        : [id, ...prev].slice(0, 6);
      try {
        localStorage.setItem('india_pinned_apps_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const recordRecentApp = (id: SuiteAppId) => {
    setRecentAppIds((prev) => {
      const next = [id, ...prev.filter((item) => item !== id)].slice(0, 5);
      try {
        localStorage.setItem('india_recent_apps_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  useEffect(() => {
    if (initialApp) {
      setActiveApp(initialApp);
      recordRecentApp(initialApp);
    }
  }, [initialApp]);

  useEffect(() => {
    if (initialCategory) {
      setSelectedCategory(initialCategory);
      setActiveApp(null);
      setAllStudiosMode(false);
    }
  }, [initialCategory]);

  useEffect(() => {
    if (resetSignal > 0) {
      setActiveApp(null);
      setAllStudiosMode(false);
      setSearchOpen(false);
      setAppError(null);
      setSwitcherOpen(false);
    }
  }, [resetSignal]);

  useEffect(() => {
    if (!switcherOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(e.target as Node)) {
        setSwitcherOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [switcherOpen]);

  const filteredApps = useMemo(() => {
    const q = appSearch.trim().toLowerCase();
    return SUITE_APPS.filter((a) => {
      const catMatch = selectedCategory === 'all' || a.category === selectedCategory;
      if (!catMatch) return false;
      if (!q) return true;
      return a.label.toLowerCase().includes(q) || a.desc.toLowerCase().includes(q);
    });
  }, [appSearch, selectedCategory]);

  const activeAppMeta = activeApp
    ? SUITE_APPS.find((a) => a.id === activeApp) || null
    : null;

  const openApp = (id: SuiteAppId) => {
    setActiveApp(id);
    setAppError(null);
    setSwitcherOpen(false);
    recordRecentApp(id);
  };

  const renderAppIcon = (item: SuiteAppMeta, sizeClass = 'w-6 h-6') => {
    if (item.id === 'calendar') {
      return (
        <span className="font-bold text-base tabular-nums leading-none">
          {todayDayNum}
        </span>
      );
    }
    const Icon = item.icon;
    return <Icon className={sizeClass} />;
  };

  const featuredIds: SuiteAppId[] = [
    'app_builder',
    'photo_video',
    'video_ad',
    'doc_analyzer',
    'telescope',
    'memory_vault',
  ];
  const featuredApps = useMemo(
    () => featuredIds.map((id) => SUITE_APPS.find((a) => a.id === id)).filter((x): x is SuiteAppMeta => Boolean(x)),
    []
  );
  const showFeaturedRow = selectedCategory === 'all' && !appSearch.trim();

  return (
    <div className="flex-1 overflow-y-auto smooth-scroll px-3.5 sm:px-6 lg:px-8 py-4 pb-8 md:pb-12">
      <div className="mx-auto max-w-6xl space-y-4">
        {!activeApp ? (
          <>
            {/* Screen 4 Top Bar when in All Studios mode */}
            {allStudiosMode && (
              <div className="flex items-center justify-between gap-2 pb-1">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      setAllStudiosMode(false);
                      setSearchOpen(false);
                      setAppSearch('');
                    }}
                    className="p-2 rounded-xl text-slate-700 dark:text-sky-100 hover:bg-sky-50 dark:hover:bg-sky-950/60 min-w-[38px] min-h-[38px] flex items-center justify-center shrink-0"
                    aria-label="Back to Apps"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <span className="w-8 h-8 rounded-full overflow-hidden shrink-0 ring-2 ring-cyan-400/80 india-logo-ring bg-[#040B1A] flex items-center justify-center">
                    <img
                      src={indiaLogo}
                      alt="INDIA"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover scale-[1.24]"
                    />
                  </span>
                  <h1 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                    All Studios
                  </h1>
                </div>

                <button
                  type="button"
                  onClick={() => setSearchOpen((v) => !v)}
                  className={`p-2 rounded-xl min-w-[38px] min-h-[38px] flex items-center justify-center shrink-0 transition-colors ${
                    searchOpen || appSearch
                      ? 'india-glow-cta text-white'
                      : 'text-slate-600 dark:text-sky-100 hover:bg-sky-50 dark:hover:bg-sky-950/60'
                  }`}
                  aria-label="Search All Studios"
                >
                  <Search className="w-4.5 h-4.5" />
                </button>
              </div>
            )}

            {/* Top Category Pills + Inline Search Toggle (Matches Screen 3 & Screen 4 Top Strip) */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 overflow-x-auto max-w-full pb-0.5 no-scrollbar flex-1">
                  {APP_CATEGORIES.map((cat) => {
                    const count =
                      cat.id === 'all'
                        ? SUITE_APPS.length
                        : SUITE_APPS.filter((a) => a.category === cat.id).length;
                    const active = selectedCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategory(cat.id)}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 min-h-[34px] tabular-nums ${
                          active
                            ? 'india-glow-cta text-white'
                            : 'india-cosmic-card bg-white/90 dark:bg-[#081534]/85 text-slate-700 dark:text-sky-100 hover:border-cyan-400/70'
                        }`}
                      >
                        {cat.id === 'all' ? `All (${count})` : cat.label}
                      </button>
                    );
                  })}
                </div>

                {!allStudiosMode && (
                  <button
                    type="button"
                    onClick={() => setSearchOpen((v) => !v)}
                    className={`p-2 rounded-full shrink-0 min-w-[34px] min-h-[34px] flex items-center justify-center transition-all ${
                      searchOpen || appSearch
                        ? 'india-glow-cta text-white'
                        : 'india-cosmic-card bg-white/90 dark:bg-[#081534]/85 text-slate-600 dark:text-sky-100'
                    }`}
                    aria-label="Search INDIA Apps"
                    title="Search INDIA Apps"
                  >
                    <Search className="w-4 h-4" />
                  </button>
                )}
              </div>

              {(searchOpen || appSearch.trim().length > 0) && (
                <div className="relative">
                  <Search className="w-4 h-4 text-sky-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={appSearch}
                    onChange={(e) => setAppSearch(e.target.value)}
                    placeholder={`Search ${SUITE_APPS.length}+ INDIA Apps & Studios...`}
                    className="w-full h-10 pl-10 pr-4 rounded-full border border-sky-400/40 bg-white dark:bg-[#081536] text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-sky-200/55 focus:outline-none focus:ring-2 focus:ring-cyan-400/40"
                  />
                </div>
              )}
            </section>

            {/* Screen 3: 3x2 Featured Studio Cards + Glowing Rocket Spotlight Banner */}
            {showFeaturedRow && !allStudiosMode && (
              <section className="space-y-3.5">
                <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                  {featuredApps.map((item) => (
                    <button
                      key={`feat-${item.id}`}
                      type="button"
                      onClick={() => openApp(item.id)}
                      className="group text-center rounded-2xl india-cosmic-card bg-white/95 dark:bg-[#061332]/88 p-2.5 sm:p-4 hover:border-cyan-400 hover:-translate-y-0.5 transition-all duration-150 flex flex-col items-center justify-center gap-2 min-h-[122px] sm:min-h-[140px]"
                    >
                      <div
                        className={`w-11 h-11 sm:w-12 sm:h-12 rounded-2xl ${item.tileBg} ${item.iconColor} flex items-center justify-center shrink-0 transition-transform group-hover:scale-105`}
                      >
                        {renderAppIcon(item, 'w-5 h-5 sm:w-6 sm:h-6')}
                      </div>
                      <div className="space-y-0.5 min-w-0 w-full">
                        <div className="font-display text-xs sm:text-sm font-bold text-slate-900 dark:text-white line-clamp-1">
                          {item.label}
                        </div>
                        <p className="text-[10px] sm:text-xs text-slate-500 dark:text-sky-200/75 line-clamp-2 leading-snug">
                          {item.desc}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>

                {/* Glowing Explore 42+ Studios Spotlight Banner */}
                <div className="india-cosmic-card rounded-2xl bg-gradient-to-r from-blue-50 via-sky-50 to-indigo-50 dark:from-[#081840]/95 dark:via-[#0D2359]/95 dark:to-[#09183F]/95 p-3.5 sm:p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-2xl india-glow-cta text-white flex items-center justify-center shrink-0">
                      <Rocket className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                        Explore {SUITE_APPS.length}+ Studios
                      </div>
                      <p className="text-[11px] sm:text-xs text-slate-600 dark:text-sky-200/80 truncate">
                        and more amazing tools!
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('all');
                      setAllStudiosMode(true);
                    }}
                    className="inline-flex items-center justify-center gap-1 rounded-full india-glow-cta px-3.5 sm:px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 min-h-[38px]"
                  >
                    <span>View All</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Universal AI Brain Multi-Tool Workflow Bar */}
                <div className="india-cosmic-card rounded-2xl bg-white/95 dark:bg-[#071536]/92 p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Brain className="w-4 h-4 text-cyan-500 shrink-0" />
                      <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        Universal AI Brain — Connect Multiple Studios in One Workflow
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setBrainOpen((v) => !v)}
                      className="text-xs font-semibold text-cyan-600 dark:text-cyan-300 hover:underline shrink-0"
                    >
                      {brainOpen ? 'Hide' : 'Open Brain'}
                    </button>
                  </div>

                  {brainOpen && (
                    <div className="space-y-3 pt-1">
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={brainGoal}
                          onChange={(e) => setBrainGoal(e.target.value)}
                          placeholder="e.g. Create a presentation about black holes with poster & speech..."
                          className="flex-1 h-10 px-3 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs text-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          disabled={brainBusy || !brainGoal.trim()}
                          onClick={() => void runBrainPlan()}
                          className="h-10 px-4 rounded-xl india-glow-cta text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                        >
                          {brainBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Brain className="w-3.5 h-3.5" />}
                          <span>Plan Workflow</span>
                        </button>
                      </div>

                      {brainPlan?.summary && (
                        <div className="space-y-2">
                          <p className="text-xs text-slate-700 dark:text-sky-100">{brainPlan.summary}</p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {(brainPlan.steps || []).map((st) => (
                              <div
                                key={`${st.stepNumber}-${st.studioId}`}
                                className="rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] p-3 flex flex-col justify-between gap-2"
                              >
                                <div className="space-y-1">
                                  <div className="text-xs font-bold text-cyan-600 dark:text-cyan-300">
                                    {st.stepNumber}. {st.actionTitle}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-sky-200/75">{st.why}</div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const validId = SUITE_APPS.some((a) => a.id === st.studioId)
                                      ? (st.studioId as SuiteAppId)
                                      : 'writing_studio';
                                    try {
                                      localStorage.setItem(`india_brain_seed_${validId}`, st.seedPrompt);
                                    } catch {
                                      // ignore
                                    }
                                    openApp(validId);
                                  }}
                                  className="self-start rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white px-2.5 py-1 text-[11px] font-semibold"
                                >
                                  Launch {st.studioLabel} →
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Role-Based Quick Picks Strip */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-sky-200/75 mr-0.5">
                    Top Picks by Role:
                  </span>
                  {ROLE_PICKS.map((role) => {
                    const active = selectedRole === role.id;
                    return (
                      <button
                        key={role.id}
                        type="button"
                        onClick={() => setSelectedRole((prev) => (prev === role.id ? null : role.id))}
                        className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-all ${
                          active
                            ? 'india-glow-cta text-white'
                            : 'india-cosmic-card bg-white/95 dark:bg-[#081534]/90 text-slate-700 dark:text-sky-100 hover:border-cyan-400'
                        }`}
                      >
                        {role.label}
                      </button>
                    );
                  })}
                </div>

                {selectedRole && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {(ROLE_PICKS.find((r) => r.id === selectedRole)?.apps || [])
                      .map((id) => SUITE_APPS.find((a) => a.id === id))
                      .filter((x): x is SuiteAppMeta => Boolean(x))
                      .map((item) => (
                        <button
                          key={`role-${item.id}`}
                          type="button"
                          onClick={() => openApp(item.id)}
                          className="group text-left rounded-2xl india-cosmic-card bg-white/95 dark:bg-[#071638]/92 p-3 hover:border-cyan-400 transition-all flex items-center gap-2.5 min-h-[62px]"
                        >
                          <div className={`w-9 h-9 rounded-xl ${item.tileBg} ${item.iconColor} flex items-center justify-center shrink-0`}>
                            {renderAppIcon(item, 'w-4 h-4')}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{item.label}</div>
                            <div className="text-[10px] text-slate-500 dark:text-sky-200/75 line-clamp-1">{item.desc}</div>
                          </div>
                        </button>
                      ))}
                  </div>
                )}

                {pinnedAppIds.length > 0 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-300 shrink-0 mr-1">
                      <Pin className="w-3 h-3" />
                      <span>Pinned:</span>
                    </span>
                    {pinnedAppIds
                      .map((id) => SUITE_APPS.find((a) => a.id === id))
                      .filter((x): x is SuiteAppMeta => Boolean(x))
                      .map((item) => (
                        <button
                          key={`pinned-${item.id}`}
                          type="button"
                          onClick={() => openApp(item.id)}
                          className="inline-flex items-center gap-1.5 rounded-full india-cosmic-card bg-white/95 dark:bg-[#081534]/90 px-3 py-1 text-[11px] font-semibold text-slate-800 dark:text-sky-100 hover:border-amber-400 transition-colors whitespace-nowrap shrink-0"
                        >
                          <span className={`w-4 h-4 rounded-full ${item.tileBg} ${item.iconColor} flex items-center justify-center shrink-0`}>
                            {renderAppIcon(item, 'w-2.5 h-2.5')}
                          </span>
                          <span>{item.label}</span>
                        </button>
                      ))}
                  </div>
                )}

                {recentAppIds.length > 0 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-sky-200/75 shrink-0 mr-1">
                      <Clock className="w-3 h-3 text-cyan-400" />
                      <span>Recent:</span>
                    </span>
                    {recentAppIds
                      .map((id) => SUITE_APPS.find((a) => a.id === id))
                      .filter((x): x is SuiteAppMeta => Boolean(x))
                      .map((item) => (
                        <button
                          key={`recent-${item.id}`}
                          type="button"
                          onClick={() => openApp(item.id)}
                          className="inline-flex items-center gap-1.5 rounded-full india-cosmic-card bg-white/95 dark:bg-[#081534]/90 px-3 py-1 text-[11px] font-semibold text-slate-800 dark:text-sky-100 hover:border-cyan-400 transition-colors whitespace-nowrap shrink-0"
                        >
                          <span className={`w-4 h-4 rounded-full ${item.tileBg} ${item.iconColor} flex items-center justify-center shrink-0`}>
                            {renderAppIcon(item, 'w-2.5 h-2.5')}
                          </span>
                          <span>{item.label}</span>
                        </button>
                      ))}
                  </div>
                )}
              </section>
            )}

            {/* Screen 4: All Studios Sleek List (Rendered cleanly on View All, Search, or Category Filter) */}
            {(allStudiosMode || !showFeaturedRow) && (
            <section id="all-india-studios-grid" className="space-y-2.5">
              {filteredApps.length === 0 ? (
                <div className="rounded-2xl india-cosmic-card bg-white dark:bg-[#081534] p-10 text-center space-y-2">
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    Koi app match nahi hua
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setAppSearch('');
                      setSelectedCategory('all');
                    }}
                    className="text-xs font-semibold text-sky-600 dark:text-cyan-400 hover:underline"
                  >
                    Show all {SUITE_APPS.length} apps
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {filteredApps.map((item) => {
                    const isPinned = pinnedAppIds.includes(item.id);
                    return (
                      <div
                        key={item.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => openApp(item.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openApp(item.id);
                          }
                        }}
                        className="group cursor-pointer text-left rounded-2xl india-cosmic-card bg-white/95 dark:bg-[#061332]/90 px-3.5 py-3 hover:border-cyan-400 hover:bg-sky-50/40 dark:hover:bg-[#0D1E49] transition-all flex items-center gap-3.5 min-h-[70px]"
                      >
                        <div
                          className={`w-11 h-11 rounded-xl ${item.tileBg} ${item.iconColor} flex items-center justify-center shrink-0 transition-transform group-hover:scale-105`}
                        >
                          {renderAppIcon(item, 'w-5 h-5')}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {item.label}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-sky-200/75 line-clamp-1 mt-0.5">
                            {item.desc}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => togglePinApp(item.id, e)}
                          aria-label={isPinned ? `Unpin ${item.label}` : `Pin ${item.label}`}
                          title={isPinned ? 'Pinned to Daily Shortcuts' : 'Pin to Daily Shortcuts'}
                          className={`p-1.5 rounded-lg transition-colors shrink-0 ${
                            isPinned
                              ? 'text-amber-500 bg-amber-500/15'
                              : 'text-slate-400 hover:text-amber-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                        <ChevronRight className="w-4 h-4 text-slate-400 dark:text-sky-300/60 group-hover:text-cyan-400 group-hover:translate-x-0.5 shrink-0 transition-all" />
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
            )}
          </>
        ) : (
          <>
            {/* Standalone App Header Bar with 9-dot App Switcher */}
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3.5">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    setActiveApp(null);
                    setAppError(null);
                    setSwitcherOpen(false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors min-h-[44px] shrink-0 whitespace-nowrap"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>All Apps</span>
                </button>

                {activeAppMeta && (
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl ${activeAppMeta.tileBg} ${activeAppMeta.iconColor} hidden sm:flex items-center justify-center shrink-0`}
                    >
                      {renderAppIcon(activeAppMeta, 'w-5 h-5')}
                    </div>
                    <div className="min-w-0">
                      <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white truncate">
                        {activeAppMeta.label}
                      </h1>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {activeAppMeta.desc}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* 9-Dot App Switcher Launcher */}
              <div ref={switcherRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setSwitcherOpen((o) => !o)}
                  aria-label="Switch INDIA App"
                  className="w-11 h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200"
                >
                  <LayoutGrid className="w-5 h-5" />
                </button>

                {switcherOpen && (
                  <div className="absolute right-0 mt-2 w-72 sm:w-80 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] shadow-2xl z-40 overflow-hidden">
                    <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
                      <span>Switch INDIA App</span>
                      <span className="text-[11px] font-mono text-slate-400 tabular-nums">{SUITE_APPS.length}</span>
                    </div>
                    <div className="max-h-[65dvh] overflow-y-auto p-2.5 grid grid-cols-3 gap-1.5">
                      {SUITE_APPS.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => openApp(item.id)}
                          className={`rounded-xl p-2 flex flex-col items-center gap-1.5 text-center transition-colors ${
                            item.id === activeApp
                              ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 ring-1 ring-blue-500/40'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          <div
                            className={`w-9 h-9 rounded-xl ${item.tileBg} ${item.iconColor} flex items-center justify-center shrink-0`}
                          >
                            {renderAppIcon(item, 'w-4 h-4')}
                          </div>
                          <span className="text-[11px] font-medium text-slate-800 dark:text-slate-200 line-clamp-1">
                            {item.label.replace('INDIA ', '')}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {appError && (
              <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300">
                {appError}
              </div>
            )}

            {/* Authentic Standalone App Workspaces (Lazy-Loaded for Instant 2G/3G Boot) */}
            <Suspense
              fallback={
                <div className="py-16 flex flex-col items-center justify-center gap-2.5 text-xs text-slate-500 dark:text-sky-200/75">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-600 dark:text-cyan-400" />
                  <span>Loading {activeAppMeta?.label || 'INDIA Studio'}...</span>
                </div>
              }
            >
              {activeApp === 'memory_vault' && (
                <MemoryKnowledgeVaultView
                  currentUser={currentUser}
                  lockInDevice={lockInDevice}
                  onSignInGoogle={onSignInGoogle || (async () => {})}
                  onSignOut={onSignOut || (async () => {})}
                  onMemoriesChanged={onMemoriesChanged}
                  onDocsChanged={onDocsChanged}
                  onError={setAppError}
                />
              )}
              {activeApp === 'app_builder' && (
                <AppBuilderStudio
                  language={language}
                  seedApp={appBuilderSeed}
                  currentUser={currentUser}
                  lockInDevice={lockInDevice}
                  onError={setAppError}
                />
              )}
              {activeApp === 'community_apps' && (
                <CommunityAppsView
                  onOpenInBuilder={(app) => {
                    onLaunchBuilderSeed?.(app);
                    setActiveApp('app_builder');
                  }}
                  onLaunchAppUrl={onLaunchAppUrl}
                />
              )}
              {activeApp === 'family_room' && <FamilyRoomView initialRoomId={initialRoomId} />}
              {activeApp === 'dukaan_poster' && <DukaanPosterStudio />}
              {activeApp === 'mock_interview' && <MockInterviewStudio />}
              {activeApp === 'audio_summary' && <AudioSummarizerStudio />}
              {activeApp === 'wealth_tax' && <WealthTaxPlannerView />}
              {activeApp === 'city_pulse' && <CityPulseView language={language} />}
              {activeApp === 'desi_music' && <DesiMusicStudioView />}
              {activeApp === 'kisan_fasal' && <KisanFasalView language={language} />}
              {activeApp === 'puja_checklist' && <PujaChecklistView language={language} />}
              {activeApp === 'ai_experts' && (
                <AiExpertsStudio
                  activeExpertId={activeExpertId}
                  onActivateExpert={(exp) => onActivateExpert?.(exp)}
                />
              )}
              {activeApp === 'doc_analyzer' && <DocAnalyzerStudio language={language} />}
              {activeApp === 'resume_maker' && <ResumeBiodataStudio language={language} />}
              {activeApp === 'creator_kit' && <ViralCreatorKitStudio language={language} />}
              {activeApp === 'trip_split' && <TripSplitStudio language={language} />}
              {activeApp === 'receipt_scanner' && <ReceiptScannerStudio />}
              {activeApp === 'kids_zone' && <KidsSafeZoneView />}
              {activeApp === 'direct_video' && (
                <PhotoVideoStudio
                  voice={voice}
                  language={language}
                  initialTab="video"
                  onError={setAppError}
                />
              )}
              {activeApp === 'telescope' && <TelescopeView />}
              {activeApp === 'photo_video' && (
                <PhotoVideoStudio
                  voice={voice}
                  language={language}
                  initialTab="photo"
                  onError={setAppError}
                />
              )}
              {activeApp === 'scam_shield' && (
                <SurakshaKavachView
                  language={language}
                  lockInDevice={lockInDevice}
                />
              )}
              {activeApp === 'khatabook' && <DukaanKhatabookView />}
              {activeApp === 'exam_mentor' && (
                <StudentExamMentorView
                  language={language}
                  lockInDevice={lockInDevice}
                />
              )}
              {activeApp === 'sos_safety' && <EmergencySosView />}
              {activeApp === 'panchang_cards' && <PanchangCardsView />}
              {activeApp === 'gov_utility' && (
                <GovUtilityHub
                  language={language}
                  dialectTone={dialectTone}
                  onError={setAppError}
                />
              )}
              {activeApp === 'offline_bharat' && (
                <OfflineBharatHub
                  bandwidthMode={bandwidthMode}
                  onChangeBandwidthMode={onChangeBandwidthMode}
                />
              )}
              {activeApp === 'health_architect' && (
                <LifeHealthArchitectView
                  language={language}
                  dialectTone={dialectTone}
                  onError={setAppError}
                />
              )}
              {activeApp === 'edge_ai' && (
                <EdgeAiPrivacyView
                  lockInDevice={lockInDevice}
                  onToggleLockInDevice={onToggleLockInDevice}
                />
              )}
              {activeApp === 'video_ad' && (
                <VideoAdStudio
                  voice={voice}
                  onError={setAppError}
                  initialPrompt={adStudioSeedPrompt}
                />
              )}
              {activeApp === 'translate' && (
                <TranslateApp voice={voice} onError={setAppError} />
              )}
              {activeApp === 'maps' && (
                <MapsApp language={language} onError={setAppError} />
              )}
              {activeApp === 'lens' && (
                <LensApp
                  language={language}
                  dialectTone={dialectTone}
                  voice={voice}
                  onError={setAppError}
                />
              )}
              {activeApp === 'news' && (
                <NewsApp language={language} onError={setAppError} />
              )}
              {activeApp === 'docs' && (
                <DocsApp language={language} onError={setAppError} />
              )}
              {activeApp === 'sheets' && (
                <SheetsApp language={language} onError={setAppError} />
              )}
              {activeApp === 'slides' && (
                <SlidesApp language={language} onError={setAppError} />
              )}
              {activeApp === 'keep_tasks' && <KeepTasksApp />}
              {activeApp === 'calendar' && <CalendarApp />}
              {activeApp === 'youtube' && (
                <YoutubeWebApp language={language} onError={setAppError} />
              )}
              {activeApp === 'pdf_image_studio' && <PdfImageToolkitView />}
              {activeApp === 'code_lab' && <CodeLabStudio language={language} />}
              {activeApp === 'smart_writer' && <SmartWriterStudio />}
              {activeApp === 'fitness_diet' && <DietFitnessStudio language={language} />}
              {activeApp === 'link_maker' && (
                <UniversalLinkStudio
                  onLaunchAppUrl={onLaunchAppUrl}
                  onError={setAppError}
                />
              )}
              {activeApp === 'watch_learn' && (
                <WatchLearnStudio
                  language={language}
                  onError={setAppError}
                />
              )}
              {activeApp === 'photo_vault' && <SmartPhotoVaultView />}
              {activeApp === 'mera_din' && (
                <MeraDinDailyHub
                  language={language}
                  savedCity={savedCity}
                  onLaunchAppUrl={onLaunchAppUrl}
                  onOpenFeature={(id) => openApp(id)}
                  onError={setAppError}
                />
              )}
              {activeApp === 'rail_yatra' && (
                <RailYatraAlarmStudio
                  language={language}
                  onError={setAppError}
                />
              )}
              {activeApp === 'expiry_vault' && (
                <ExpiryVaultStudio onError={setAppError} />
              )}
              {activeApp === 'creative_studio' && (
                <CreativeStudioPro onError={setAppError} />
              )}
              {activeApp === 'writing_studio' && (
                <WritingStudioPro onError={setAppError} />
              )}
              {activeApp === 'voice_security' && (
                <VoiceAssistantSecurityView
                  language={language}
                  onOpenInSearch={onOpenInSearch}
                  onOpenFeature={(id) => openApp(id)}
                  onLaunchAppUrl={onLaunchAppUrl}
                  onError={setAppError}
                />
              )}
            </Suspense>
          </>
        )}
      </div>
    </div>
  );
};
