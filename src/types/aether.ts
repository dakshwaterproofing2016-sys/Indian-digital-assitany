export type AppView = 'chat' | 'search' | 'apps' | 'tools' | 'diagnostics' | 'telescope';
export type ChatMode = 'chat' | 'photo' | 'video' | 'build_app' | 'doer' | 'search' | 'research' | 'maps';
export type ReasoningDepth = 'instant' | 'balanced' | 'deep';
export type LanguagePreference = string;
export type VoicePreset = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
export type DialectTone = 'dost' | 'formal';
export type CulturalVibe = 'apna_yaar' | 'masti_humor' | 'sajjan_formal';
export type BandwidthMode = 'auto' | 'lite' | 'offline' | 'edge';
export type LocalCategory =
  | 'all'
  | 'kisan'
  | 'mandi'
  | 'shops'
  | 'regional_news'
  | 'govt_schemes'
  | 'markets'
  | 'street_food'
  | 'traffic'
  | 'events';

export type ActionIntent =
  | 'irctc_booking'
  | 'lpg_booking'
  | 'govt_form'
  | 'calendar_event'
  | 'task_reminder'
  | 'keep_note'
  | 'message_draft'
  | 'general_action';

export interface ActionStepItem {
  label: string;
  detail: string;
  status: 'done' | 'ready' | 'user_confirm';
}

export interface ActionPlanPayload {
  id: string;
  intent: ActionIntent;
  title: string;
  apnapanReply: string;
  steps: ActionStepItem[];
  executedLocally?: boolean;
  irctc?: {
    origin: string;
    originCode: string;
    destination: string;
    destinationCode: string;
    travelDate: string;
    travelClass: string;
    quota: string;
    suggestedTrains: string[];
    estimatedFareInr: number;
    savedPnr?: string;
  };
  lpg?: {
    provider: 'Indane' | 'HP Gas' | 'Bharatgas';
    consumerIdOrMobile: string;
    distributorName?: string;
    cylinderType: string;
    estimatedAmountInr?: number;
    ivrsNumber: string;
    bookingRef?: string;
    expectedDelivery?: string;
  };
  govt?: {
    portalName: string;
    portalUrl: string;
    serviceName: string;
    requiredDocs: string[];
    formDraftText: string;
  };
  calendar?: {
    title: string;
    date: string;
    time: string;
    durationMin: number;
    location?: string;
  };
  task?: {
    title: string;
    dueDate: string;
    priority: 'low' | 'medium' | 'high';
  };
  note?: {
    title: string;
    body: string;
  };
  message?: {
    recipient: string;
    channel: string;
    messageText: string;
  };
}

export interface CitizenProfile {
  fullName: string;
  fatherName: string;
  dob: string;
  mobile: string;
  email: string;
  address: string;
  city: string;
  state: string;
  pinCode: string;
  panMasked: string;
  aadhaarLast4: string;
  lpgProvider?: 'Indane' | 'HP Gas' | 'Bharatgas';
  lpgConsumerId?: string;
}

export interface LocalDirectoryContact {
  id: string;
  name: string;
  category: 'emergency' | 'lpg_utility' | 'banking_upi' | 'rail_station' | 'kisan_govt' | 'saved';
  numberOrCode: string;
  detail: string;
  region?: string;
  keywords: string[];
}

export interface UtilityRecord {
  id: string;
  type: 'irctc' | 'govt' | 'lpg';
  title: string;
  detail: string;
  amount?: number;
  refCode?: string;
  portalUrl?: string;
  createdAt: number;
}

export interface HealthWellnessLog {
  date: string;
  sleepHours: number;
  waterGlasses: number;
  steps: number;
  heartRateBpm: number | null;
  workoutMins: number;
  focusMins: number;
  mood: 'energized' | 'balanced' | 'tired' | 'stressed';
  wakeTime: string;
  sleepTargetTime: string;
  wearableDeviceName?: string;
  lastSyncedAt?: number;
}

export interface ProactiveAdviceItem {
  id: string;
  category: 'health' | 'productivity' | 'routine' | 'hydration' | 'sleep';
  urgency: 'now' | 'upcoming' | 'daily';
  title: string;
  advice: string;
  actionLabel?: string;
  actionType?: 'add_calendar' | 'add_task' | 'log_water' | 'start_breath' | 'log_steps';
  suggestedTime?: string;
}

export interface VerifiedLocalPlace {
  name: string;
  category: string;
  address?: string;
  lat: number;
  lon: number;
  mapUri: string;
}

export interface KeepNoteItem {
  id: string;
  title: string;
  body: string;
  updatedAt: number;
  pinned?: boolean;
  color?: 'default' | 'amber' | 'emerald' | 'sky' | 'rose' | 'violet';
}

export interface LocalTaskItem {
  id: string;
  title: string;
  done: boolean;
  dueDate?: string;
  priority?: 'low' | 'medium' | 'high';
}

export interface CalendarEventItem {
  id: string;
  title: string;
  date: string;
  time: string;
  durationMin: number;
  location?: string;
  description?: string;
}

export interface AttachmentItem {
  id: string;
  name: string;
  mimeType: string;
  data: string;
  previewUrl?: string;
}

export interface WebSource {
  title: string;
  uri: string;
}

export interface MapSource {
  title: string;
  uri: string;
}

export type DirectMediaAspect = '1:1' | '16:9' | '9:16';

export interface GenerativeSceneSpec {
  biome: 'mountain' | 'cityscape' | 'heritage' | 'ocean' | 'space' | 'forest' | 'desert' | 'studio';
  timeOfDay: 'sunrise' | 'daylight' | 'golden_hour' | 'twilight' | 'neon_night';
  atmosphere: 'clear' | 'mist' | 'rain' | 'stars' | 'embers' | 'snow' | 'bokeh';
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  heroSubject: 'monument' | 'skyline' | 'astronaut' | 'vehicle' | 'peak' | 'lanterns' | 'waterfall' | 'abstract';
  moodLabel?: string;
  waterReflection?: boolean;
}

export interface DirectGeneratedPhoto {
  title: string;
  caption: string;
  accentColor: string;
  photoQueries: string[];
  realPhotoDataUrl: string | null;
  photoCandidates?: string[];
  enhancedPrompt?: string;
  artworkSvg: string;
  sceneSpec?: GenerativeSceneSpec;
  renderModeHint?: 'photo' | 'art';
  prompt: string;
  aspectRatio: DirectMediaAspect;
}

export interface DirectGeneratedVideoScene {
  caption: string;
  durationSec: number;
  visualQuery: string;
  cameraMotion: 'zoom_in' | 'zoom_out' | 'pan_left' | 'pan_right' | 'crane_up' | 'orbit_drift';
  atmosphere: 'none' | 'stars' | 'sunbeams' | 'rain' | 'embers' | 'snow' | 'bokeh';
  accent: string;
  photoDataUrl: string | null;
  fallbackSvg: string;
  sceneSpec?: GenerativeSceneSpec;
}

export interface DirectGeneratedVideo {
  title: string;
  voiceoverText: string;
  scenes: DirectGeneratedVideoScene[];
  prompt: string;
  aspectRatio: DirectMediaAspect;
  suggestedGrade?: string;
  musicMood?: string;
  mp4Url?: string | null;
  mp4SizeBytes?: number | null;
  mimeType?: string;
  autoExportVideo?: boolean;
}

export type DirectGeneratedMedia =
  | { kind: 'photo'; photo: DirectGeneratedPhoto }
  | { kind: 'video'; video: DirectGeneratedVideo };

export interface DirectGeneratedApp {
  id?: string;
  title: string;
  tagline: string;
  category: string;
  html: string;
  prompt: string;
  summary?: string;
  keyFeatures?: string[];
  createdAt?: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  attachments?: AttachmentItem[];
  webSources?: WebSource[];
  mapSources?: MapSource[];
  searchQueries?: string[];
  recoveryNote?: string;
  error?: string;
  actionPlan?: ActionPlanPayload;
  generatedMedia?: DirectGeneratedMedia;
  generatedApp?: DirectGeneratedApp;
  compareResults?: CompareAnswerPayload;
  expertName?: string;
}

export interface CompareAnswerPayload {
  fast: string;
  desi: string;
  deep: string;
  chosen?: 'fast' | 'desi' | 'deep';
}

export interface CustomExpertPersona {
  id: string;
  name: string;
  role: string;
  tagline: string;
  language: string;
  systemPrompt: string;
  accent: 'blue' | 'amber' | 'emerald' | 'violet' | 'rose';
  pinned?: boolean;
  isBuiltIn?: boolean;
}

export interface ChatThread {
  id: string;
  title: string;
  mode: ChatMode;
  messages: ChatMessage[];
  updatedAt: number;
}

export interface DailyFeatureInput {
  name: string;
  label: string;
  type: 'text' | 'number' | 'select';
  placeholder: string;
  options?: string[];
}

export interface DailyFeature {
  id: string;
  date: string;
  title: string;
  category: string;
  summary: string;
  howItHelps: string;
  mode: 'ai_workflow' | 'interactive_widget';
  inputs: DailyFeatureInput[];
  promptTemplate: string;
  htmlWidget?: string;
  createdAt: string;
  autoGenerated: boolean;
}

export interface SelfHealLogEntry {
  id: string;
  timestamp: number;
  source: string;
  errorMessage: string;
  actionTaken: string;
  resolved: boolean;
}

export type SpaceTheme = 'cosmic_space' | 'solar_system' | 'monsoon_night' | 'diwali_sky';
export type AccentTheme = 'ocean' | 'saffron' | 'emerald' | 'cyber' | 'paper';

export interface AppSettings {
  theme: 'light' | 'dark';
  reasoningDepth: ReasoningDepth;
  webSearchDefault: boolean;
  language: LanguagePreference;
  voice: VoicePreset;
  dialectTone: DialectTone;
  culturalVibe: CulturalVibe;
  bandwidthMode: BandwidthMode;
  lockInDevice: boolean;
  savedCity?: string;
  spaceWallpaper?: boolean;
  spaceTheme?: SpaceTheme;
  spaceSpeed?: 'calm' | 'warp';
  accentTheme?: AccentTheme;
  largeTextMode?: boolean;
}

export interface CanvasArtifact {
  id: string;
  title: string;
  language: string;
  code: string;
}
