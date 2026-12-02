import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  Camera,
  Check,
  Clock,
  CloudSun,
  Copy,
  ExternalLink,
  Film,
  Globe,
  Image as ImageIcon,
  Landmark,
  Loader2,
  LocateFixed,
  Lock,
  MapPin,
  MessageSquare,
  Mic,
  Navigation,
  Newspaper,
  RefreshCw,
  Rocket,
  Search,
  ShoppingBag,
  Store,
  Trash2,
  TrendingUp,
  Utensils,
  Volume2,
  WifiOff,
  X,
} from 'lucide-react';
import { resilientJsonFetch } from '../utils/resilientFetch';
import { isPermissionAllowed } from '../utils/permissionsStore';
import { solveOfflineQuery } from '../utils/offlineEngine';
import {
  BandwidthMode,
  CulturalVibe,
  DialectTone,
  LanguagePreference,
  LocalCategory,
  VerifiedLocalPlace,
  VoicePreset,
  WebSource,
} from '../types/aether';
import { MarkdownRenderer } from './MarkdownRenderer';
import { InAppWebReaderModal } from './InAppWebReaderModal';

type SearchCategory = 'all' | 'news' | 'science' | 'tech' | 'study';
type SearchScope = 'local' | 'global';
type KhojLens = 'web' | 'images' | 'videos' | 'shopping' | 'pulse';

interface MultiLensItem {
  title: string;
  subtitle: string;
  metaBadge: string;
  uri?: string;
}

interface BharatPulsePayload {
  weather?: {
    city: string;
    tempC: number;
    windKmh: number;
    condition: string;
    forecast: Array<{ day: string; maxC: number; minC: number }>;
  } | null;
  pulse?: {
    sportsHeadline: string;
    gold24kInr: string;
    usdInr: string;
    fuelNote: string;
    headlines: Array<{ title: string; tag: string; summary: string }>;
  };
}

interface SearchEngineViewProps {
  language: LanguagePreference;
  voice?: VoicePreset;
  dialectTone?: DialectTone;
  culturalVibe?: CulturalVibe;
  bandwidthMode?: BandwidthMode;
  lockInDevice?: boolean;
  savedCity?: string;
  onSaveCity?: (city: string) => void;
  onOpenEdgeVault?: () => void;
  onOpenVisualLens?: () => void;
  onLaunchAppUrl?: (url: string) => void;
  onContinueInChat: (query: string, answer: string, sources: WebSource[]) => void;
}

interface SearchResultPayload {
  answer: string;
  webSources: WebSource[];
  searchQueries: string[];
  relatedQuestions?: string[];
  fallbackUsed?: boolean;
  cityLabel?: string;
  coordinates?: { latitude: number; longitude: number } | null;
  verifiedPlaces?: VerifiedLocalPlace[];
}

const RECENT_KEY = 'india_recent_searches_v1';

const GLOBAL_CATEGORY_TABS: Array<{ id: SearchCategory; label: string }> = [
  { id: 'all', label: 'All Web' },
  { id: 'news', label: 'Latest News' },
  { id: 'science', label: 'Science & Space' },
  { id: 'tech', label: 'Tech & AI' },
  { id: 'study', label: 'Study & Facts' },
];

const LOCAL_CATEGORY_TABS: Array<{
  id: LocalCategory;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'all', label: 'All Ground Reality', icon: MapPin },
  { id: 'kisan', label: 'Kisan & Fasal', icon: TrendingUp },
  { id: 'shops', label: 'Local Shops', icon: Store },
  { id: 'regional_news', label: 'Regional News', icon: Newspaper },
  { id: 'govt_schemes', label: 'Sarkari Yojana', icon: Landmark },
  { id: 'markets', label: 'Markets', icon: ShoppingBag },
  { id: 'street_food', label: 'Street Food', icon: Utensils },
  { id: 'traffic', label: 'Traffic & Routes', icon: Navigation },
  { id: 'events', label: 'Local Events', icon: CalendarDays },
];

const POPULAR_LOCATIONS = [
  'Patna',
  'Darbhanga',
  'Varanasi',
  'Gaya',
  'Indore',
  'Jaipur',
  'Delhi',
  'Mumbai',
  'Pune',
  'Kolkata',
];

const GLOBAL_SUGGESTIONS = [
  'Latest technology and AI breakthroughs today',
  'Live gold rate and USD to INR today',
  'India cricket team latest match update',
  'Best flagship smartphones comparison 2026',
];

function safeReadRecentSearches(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string').slice(0, 8) : [];
  } catch {
    return [];
  }
}

function safeSaveRecentSearches(items: string[]): void {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(items.slice(0, 8)));
  } catch {
    // Ignore storage errors in restricted browsers
  }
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

export const SearchEngineView: React.FC<SearchEngineViewProps> = ({
  language,
  voice = 'Kore',
  dialectTone = 'dost',
  culturalVibe = 'apna_yaar',
  bandwidthMode = 'auto',
  lockInDevice = false,
  savedCity = '',
  onSaveCity,
  onOpenEdgeVault,
  onOpenVisualLens,
  onLaunchAppUrl,
  onContinueInChat,
}) => {
  const [searchScope, setSearchScope] = useState<SearchScope>('local');
  const [khojLens, setKhojLens] = useState<KhojLens>('web');
  const [city, setCity] = useState(savedCity || 'Patna');
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<SearchCategory>('all');
  const [localCategory, setLocalCategory] = useState<LocalCategory>('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SearchResultPayload | null>(null);
  const [lensResult, setLensResult] = useState<{
    lens: KhojLens;
    summary: string;
    items: MultiLensItem[];
    webSources: WebSource[];
  } | null>(null);
  const [pulseData, setPulseData] = useState<BharatPulsePayload | null>(null);
  const [pulseLoading, setPulseLoading] = useState(false);
  const [readerModalTarget, setReaderModalTarget] = useState<{ url: string; title?: string } | null>(null);
  const [activeQuery, setActiveQuery] = useState('');
  const [recentSearches, setRecentSearches] = useState<string[]>(() => safeReadRecentSearches());
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);

  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const speechRecRef = useRef<any>(null);
  const chunksRef = useRef<Blob[]>([]);

  const loadBharatPulse = async (targetCity?: string) => {
    if (lockInDevice || bandwidthMode === 'offline' || bandwidthMode === 'edge') return;
    setPulseLoading(true);
    try {
      const data = await resilientJsonFetch<BharatPulsePayload>('/api/search/multi-lens', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lens: 'live_pulse',
          city: (targetCity ?? city) || 'Patna',
          language,
        }),
      });
      setPulseData(data);
    } catch {
      // keep silent fallback
    } finally {
      setPulseLoading(false);
    }
  };

  useEffect(() => {
    void loadBharatPulse(city);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      audioPlayerRef.current?.pause();
      window.speechSynthesis?.cancel();
      try {
        speechRecRef.current?.stop();
      } catch {
        // ignore
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const stopSpeech = () => {
    audioPlayerRef.current?.pause();
    window.speechSynthesis?.cancel();
    setSpeaking(false);
  };

  const detectMyCityGps = async () => {
    if (lockInDevice) return;
    if (!isPermissionAllowed('location')) {
      setError('Location permission Profile me band hai. Profile me jaakar Location ON karein.');
      return;
    }
    setLocatingGps(true);
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        if (!navigator.geolocation) {
          reject(new Error('No geolocation'));
          return;
        }
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: false,
          timeout: 5000,
          maximumAge: 120000,
        });
      });
      const loc = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
      setCoords(loc);
      const rev = await resilientJsonFetch<{ address: string }>('/api/apps/reverse-geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(loc),
      });
      if (rev?.address) {
        const shortCity = rev.address.split(',').slice(0, 2).join(', ').trim();
        setCity(shortCity);
        onSaveCity?.(shortCity);
      }
    } catch {
      try {
        const ip = await resilientJsonFetch<{
          available: boolean;
          latitude?: number;
          longitude?: number;
          label?: string;
        }>('/api/apps/ip-location');
        if (ip.available && ip.latitude && ip.longitude) {
          setCoords({ latitude: ip.latitude, longitude: ip.longitude });
          if (ip.label) {
            setCity(ip.label);
            onSaveCity?.(ip.label);
          }
        }
      } catch {
        // user can type village/town/city manually
      }
    } finally {
      setLocatingGps(false);
    }
  };

  const runSearch = async (
    targetQuery: string,
    options?: {
      cat?: SearchCategory;
      localCat?: LocalCategory;
      scope?: SearchScope;
      cityOverride?: string;
      lensOverride?: KhojLens;
    }
  ) => {
    const cleaned = targetQuery.trim();
    if (!cleaned) return;
    const targetScope = options?.scope ?? searchScope;
    const targetCategory = options?.cat ?? category;
    const targetLocalCat = options?.localCat ?? localCategory;
    const targetCity = (options?.cityOverride ?? city).trim();
    const targetLens = options?.lensOverride ?? khojLens;

    if (targetCity) {
      onSaveCity?.(targetCity);
    }

    // If user entered a direct URL in Khoj bar, offer instant In-App Reader
    if (/^https?:\/\/\S+$/i.test(cleaned)) {
      setReaderModalTarget({ url: cleaned, title: cleaned });
      return;
    }

    stopSpeech();
    setActiveQuery(cleaned);
    setQuery(cleaned);
    setError(null);

    const updatedHistory = [
      cleaned,
      ...recentSearches.filter((q) => q.toLowerCase() !== cleaned.toLowerCase()),
    ].slice(0, 8);
    setRecentSearches(updatedHistory);
    safeSaveRecentSearches(updatedHistory);

    // Zero-Cloud Lock-in-Device OR Offline Engine guard
    const isOffline =
      lockInDevice ||
      bandwidthMode === 'offline' ||
      bandwidthMode === 'edge' ||
      (typeof navigator !== 'undefined' && navigator.onLine === false);

    if (isOffline) {
      const localSolve = solveOfflineQuery(cleaned);
      const lockNote = lockInDevice
        ? '\n\n---\n*Swadeshi Lock-in-Device ON hai — koi bhi query cloud server par nahi bheji gayi (0 KB uploaded). Live Ground Reality ya News dekhne ke liye Lock-in-Device Vault se temporary unlock karein.*'
        : '';
      setLensResult(null);
      setResult({
        answer: `### ${localSolve.title}\n\n${localSolve.answer}${lockNote}`,
        webSources: [],
        searchQueries: [cleaned],
        relatedQuestions: ['2500 ka 18%', '10 km in miles', 'Emergency helpline'],
        fallbackUsed: true,
        cityLabel: targetScope === 'local' ? targetCity : undefined,
      });
      return;
    }

    setLoading(true);
    try {
      if (targetLens === 'images' || targetLens === 'videos' || targetLens === 'shopping') {
        const lensPayload = await resilientJsonFetch<{
          lens: KhojLens;
          summary: string;
          items: MultiLensItem[];
          webSources: WebSource[];
        }>('/api/search/multi-lens', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: cleaned,
            lens: targetLens,
            city: targetCity,
            language,
          }),
        });
        setLensResult(lensPayload);
        setResult(null);
        return;
      }

      setLensResult(null);
      const isLite =
        bandwidthMode === 'lite' ||
        ((navigator as unknown as { connection?: { effectiveType?: string } })?.connection
          ?.effectiveType || '')
          .includes('2g');

      const data = await resilientJsonFetch<SearchResultPayload>(
        '/api/search',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: cleaned,
            language,
            category: targetCategory,
            searchScope: targetScope,
            city: targetScope === 'local' ? targetCity : '',
            location: targetScope === 'local' ? coords : null,
            localCategory: targetLocalCat,
            lowBandwidth: isLite,
            dialectTone,
            culturalVibe,
          }),
        },
        1,
        35000
      );
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete live search.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(query);
  };

  const handleCopy = async () => {
    if (!result?.answer) return;
    try {
      await navigator.clipboard.writeText(result.answer);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleListen = async () => {
    if (speaking) {
      stopSpeech();
      return;
    }
    if (!result?.answer) return;
    setSpeaking(true);

    const speakOnDevice = () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const utt = new SpeechSynthesisUtterance(
            result.answer.replace(/```[\s\S]*?```/g, ' ').replace(/[#*_`>|]/g, '').slice(0, 1200)
          );
          utt.onend = () => setSpeaking(false);
          utt.onerror = () => setSpeaking(false);
          window.speechSynthesis.speak(utt);
          return true;
        } catch {
          return false;
        }
      }
      return false;
    };

    if (lockInDevice) {
      if (!speakOnDevice()) setSpeaking(false);
      return;
    }

    try {
      const data = await resilientJsonFetch<{ audioBase64: string; mimeType: string }>(
        '/api/tts',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: result.answer, voiceName: voice, language, dialectTone }),
        },
        0,
        25000
      );
      const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
      audioPlayerRef.current = audio;
      audio.onended = () => setSpeaking(false);
      audio.onerror = () => setSpeaking(false);
      await audio.play();
    } catch {
      if (!speakOnDevice()) setSpeaking(false);
    }
  };

  const startSpeechFallback = (): boolean => {
    const win = window as unknown as {
      SpeechRecognition?: new () => any;
      webkitSpeechRecognition?: new () => any;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return false;
    try {
      const rec = new SpeechRec();
      rec.continuous = false;
      rec.interimResults = true;
      rec.lang = language === 'hi' ? 'hi-IN' : language === 'en' ? 'en-IN' : navigator.language || 'en-IN';
      let finalText = '';
      rec.onstart = () => setListening(true);
      rec.onresult = (ev: any) => {
        let interim = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const t = ev.results[i][0]?.transcript || '';
          if (ev.results[i].isFinal) finalText += t;
          else interim += t;
        }
        const combined = (finalText || interim).trim();
        if (combined) setQuery(combined);
      };
      rec.onerror = () => setListening(false);
      rec.onend = () => {
        setListening(false);
        speechRecRef.current = null;
        if (finalText.trim()) {
          void runSearch(finalText.trim());
        }
      };
      speechRecRef.current = rec;
      rec.start();
      return true;
    } catch {
      return false;
    }
  };

  const toggleVoiceSearch = async () => {
    if (listening) {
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
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      setListening(false);
      return;
    }

    if (!isPermissionAllowed('microphone')) {
      setError('Microphone permission Profile me band hai. Profile me jaakar Microphone ON karein.');
      return;
    }

    if (lockInDevice || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      if (!startSpeechFallback()) {
        setError('Voice search is not supported in this browser tab. Type your query above.');
      }
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType =
        ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((t) => MediaRecorder.isTypeSupported(t)) || '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunksRef.current, { type: (recorder.mimeType || 'audio/webm').split(';')[0] });
        if (blob.size < 120) return;
        setTranscribing(true);
        try {
          const audioBase64 = await blobToBase64(blob);
          const data = await resilientJsonFetch<{ text: string }>(
            '/api/transcribe',
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                audioBase64,
                mimeType: blob.type || 'audio/webm',
                language,
              }),
            },
            1,
            25000
          );
          const spokenText = (data?.text || '').trim();
          if (spokenText) {
            setQuery(spokenText);
            void runSearch(spokenText);
          }
        } catch {
          setError('Could not transcribe voice query. Please type or try again.');
        } finally {
          setTranscribing(false);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setListening(true);
    } catch {
      if (!startSpeechFallback()) {
        setError('Microphone permission blocked. Allow mic access or type your search.');
      }
    }
  };

  const clearHistory = () => {
    setRecentSearches([]);
    safeSaveRecentSearches([]);
  };

  const areaLabel = city || 'Patna';
  const localSuggestions: Array<{ label: string; query: string; cat: LocalCategory }> = [
    {
      label: `Kisan & Fasal · Weather, Soil & Crop Care in ${areaLabel}`,
      query: `Today weather, soil moisture, seasonal crop advisory & KVK tips in ${areaLabel}`,
      cat: 'kisan',
    },
    {
      label: `Local Shops · Kirana, Chemist & Hardware in ${areaLabel}`,
      query: `Authentic local kirana, medical chemist, electronics & hardware shops with timings in ${areaLabel}`,
      cat: 'shops',
    },
    {
      label: `Regional News · Zila & Kasba ground updates in ${areaLabel}`,
      query: `Latest local district, block & kasba regional ground news today in ${areaLabel}`,
      cat: 'regional_news',
    },
    {
      label: `Sarkari Yojana · State & Local Govt schemes in ${areaLabel}`,
      query: `Real-time local Sarkari Yojana updates, eligibility & Block/CSC apply steps in ${areaLabel}`,
      cat: 'govt_schemes',
    },
    {
      label: `Street Food · Famous local food spots & timings in ${areaLabel}`,
      query: `Best iconic street food spots, specialties & timings in ${areaLabel}`,
      cat: 'street_food',
    },
    {
      label: `Ground Traffic · Road diversions & routes in ${areaLabel}`,
      query: `Live ground traffic, railway phatak jams & alternate routes in ${areaLabel}`,
      cat: 'traffic',
    },
  ];

  const isOffline =
    bandwidthMode === 'offline' ||
    bandwidthMode === 'edge' ||
    (typeof navigator !== 'undefined' && navigator.onLine === false);

  return (
    <div className="flex-1 overflow-y-auto smooth-scroll px-4 sm:px-6 lg:px-8 py-6 pb-8 md:pb-10">
      <div className="mx-auto max-w-5xl space-y-5">
        <div className="india-sovereign-hairline h-[2px] w-full rounded-full" />
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {searchScope === 'local' ? 'INDIA Khoj & Ground Reality' : 'INDIA Khoj Web & Multi-Lens'}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {searchScope === 'local'
                ? 'Hyper-local Ground Reality, Bharat Pulse, Bazaar price compare aur In-App Safe Reader.'
                : 'Multi-Lens web synthesis, Bazaar compare, Visual Lens aur seedhe In-App Reader.'}
            </p>
          </div>

          {/* Scope Toggle: Hyper-Local Ground Reality vs Global Web */}
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1 shrink-0 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setSearchScope('local')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                searchScope === 'local'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>Ground Reality</span>
            </button>
            <button
              type="button"
              onClick={() => setSearchScope('global')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                searchScope === 'global'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Global Web</span>
            </button>
          </div>
        </div>

        {/* Hyper-Local Village / Town / Block / City Bar */}
        {searchScope === 'local' && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="relative flex-1">
                <MapPin className="w-4 h-4 text-emerald-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={city}
                  onChange={(e) => {
                    setCity(e.target.value);
                    setCoords(null);
                  }}
                  placeholder="Village, Block, PIN Code, Town, or City (e.g. Patna, Darbhanga, 800001)..."
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm text-slate-900 dark:text-white"
                />
              </div>
              <button
                type="button"
                onClick={() => void detectMyCityGps()}
                disabled={locatingGps || lockInDevice}
                className="h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
              >
                {locatingGps ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                ) : (
                  <LocateFixed className="w-3.5 h-3.5 text-emerald-600" />
                )}
                <span>{locatingGps ? 'Detecting...' : 'Use My GPS'}</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {POPULAR_LOCATIONS.map((cName) => (
                <button
                  key={cName}
                  type="button"
                  onClick={() => {
                    setCity(cName);
                    setCoords(null);
                    onSaveCity?.(cName);
                    if (activeQuery && searchScope === 'local') {
                      void runSearch(activeQuery, { cityOverride: cName, scope: 'local' });
                    }
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 border transition-colors ${
                    city.toLowerCase().includes(cName.toLowerCase())
                      ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {cName}
                </button>
              ))}
            </div>
          </div>
        )}

        {lockInDevice ? (
          <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900 dark:text-emerald-200">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>
                <strong>Swadeshi Lock-in-Device Active</strong> — Live cloud search paused so 0 bytes leave your phone. Local math/solver still runs instantaneously.
              </span>
            </div>
            {onOpenEdgeVault && (
              <button
                type="button"
                onClick={onOpenEdgeVault}
                className="rounded-lg bg-emerald-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-800 whitespace-nowrap shrink-0"
              >
                Manage Lock Vault
              </button>
            )}
          </div>
        ) : (
          isOffline && (
            <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-4 py-2.5 flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>Offline Search Engine active — math, conversions, phrasebook translations, and study topics run with 0 KB data.</span>
            </div>
          )
        )}

        <div className="space-y-3">
          <form onSubmit={handleSubmit} className="relative flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1 flex items-center">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  transcribing
                    ? 'Converting voice to search...'
                    : listening
                    ? 'Listening... tap mic to search'
                    : searchScope === 'local'
                    ? `Search kisan updates, local shops, regional news, schemes in ${areaLabel}...`
                    : 'Search live news, science, cricket, facts, or anything...'
                }
                className="w-full h-12 pl-10 pr-28 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm sm:text-base text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <div className="absolute right-2 flex items-center gap-1">
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setError(null);
                    }}
                    className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 min-w-[36px] min-h-[36px] flex items-center justify-center"
                    aria-label="Clear search"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
                {onOpenVisualLens && (
                  <button
                    type="button"
                    onClick={onOpenVisualLens}
                    className="p-2 rounded-lg text-slate-500 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-w-[36px] min-h-[36px] flex items-center justify-center"
                    aria-label="Open Visual Camera Lens"
                    title="Camera Photo / Visual Scan"
                  >
                    <Camera className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void toggleVoiceSearch()}
                  disabled={transcribing}
                  className={`p-2 rounded-lg transition-colors min-w-[36px] min-h-[36px] flex items-center justify-center ${
                    listening
                      ? 'bg-red-600 text-white'
                      : 'text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                  aria-label={listening ? 'Stop voice search' : 'Voice search'}
                  title="Voice search"
                >
                  {transcribing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mic className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || !query.trim()}
              className={`h-12 px-5 rounded-xl text-white text-sm font-medium disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 min-h-[48px] ${
                searchScope === 'local'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              <span>{loading ? 'Searching...' : /^https?:\/\//i.test(query.trim()) ? 'Open in Reader' : 'Khoj Karein'}</span>
            </button>
          </form>

          {/* Sovereign Multi-Lens Selector (Web | Photos | Videos | Bazaar Compare | Bharat Pulse) */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(
              [
                { id: 'web' as const, label: 'Web & Ground', icon: Search },
                { id: 'images' as const, label: 'Photo Lens', icon: ImageIcon },
                { id: 'videos' as const, label: 'Video Lens', icon: Film },
                { id: 'shopping' as const, label: 'Bazaar Compare', icon: ShoppingBag },
                { id: 'pulse' as const, label: 'Bharat Pulse', icon: CloudSun },
              ]
            ).map((ln) => {
              const Icon = ln.icon;
              const active = khojLens === ln.id;
              return (
                <button
                  key={ln.id}
                  type="button"
                  onClick={() => {
                    setKhojLens(ln.id);
                    if (ln.id === 'pulse') {
                      void loadBharatPulse(city);
                    } else if ((activeQuery || query.trim()) && !loading) {
                      void runSearch(activeQuery || query.trim(), { lensOverride: ln.id });
                    }
                  }}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[38px] inline-flex items-center gap-1.5 border ${
                    active
                      ? 'border-sky-500 bg-slate-900 dark:bg-sky-600 text-white'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{ln.label}</span>
                </button>
              );
            })}
          </div>

          {/* Interactive Search Focus Tabs */}
          {searchScope === 'local' ? (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {LOCAL_CATEGORY_TABS.map((tab) => {
                const active = localCategory === tab.id;
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setLocalCategory(tab.id);
                      if (activeQuery && !loading) {
                        void runSearch(activeQuery, { localCat: tab.id, scope: 'local' });
                      }
                    }}
                    className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[38px] inline-flex items-center gap-1.5 ${
                      active
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {GLOBAL_CATEGORY_TABS.map((tab) => {
                const active = category === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setCategory(tab.id);
                      if (activeQuery && !loading) {
                        void runSearch(activeQuery, { cat: tab.id, scope: 'global' });
                      }
                    }}
                    className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {!result && !loading && !error && (
          <div className="space-y-6 pt-1">
            {recentSearches.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Recent Searches
                  </h2>
                  <button
                    type="button"
                    onClick={clearHistory}
                    className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-red-500 transition-colors min-h-[32px]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {recentSearches.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => void runSearch(item)}
                      className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 px-3.5 py-2.5 text-sm text-slate-700 dark:text-slate-200 hover:border-blue-500/60 transition-colors flex items-center justify-between gap-3 min-h-[44px]"
                    >
                      <span className="inline-flex items-center gap-2 truncate">
                        <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{item}</span>
                      </span>
                      <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              <h2 className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {searchScope === 'local'
                  ? `Ground Reality live updates in ${areaLabel}`
                  : 'Try a live search'}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {searchScope === 'local'
                  ? localSuggestions.map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => {
                          setLocalCategory(item.cat);
                          void runSearch(item.query, { localCat: item.cat, scope: 'local' });
                        }}
                        className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 px-4 py-3 text-sm text-slate-700 dark:text-slate-200 hover:border-emerald-500/60 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors flex items-center justify-between gap-3 min-h-[52px]"
                      >
                        <span className="line-clamp-2">{item.label}</span>
                        <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    ))
                  : GLOBAL_SUGGESTIONS.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => void runSearch(item, { scope: 'global' })}
                        className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 px-4 py-3 text-sm text-slate-700 dark:text-slate-200 hover:border-blue-500/60 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors flex items-center justify-between gap-3 min-h-[52px]"
                      >
                        <span className="truncate">{item}</span>
                        <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    ))}
              </div>
            </div>
          </div>
        )}

        {loading && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-200">
              <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
              <span>
                {searchScope === 'local'
                  ? `Fetching Ground Reality for ${city || 'your area'}: “${activeQuery}”...`
                  : `Searching live web sources for “${activeQuery}”...`}
              </span>
            </div>
            <div className="space-y-2.5 animate-pulse">
              <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-3/4" />
              <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-full" />
              <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-5/6" />
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
            <button
              type="button"
              onClick={() => void runSearch(activeQuery || query)}
              className="rounded-lg bg-red-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-700 whitespace-nowrap shrink-0 min-h-[40px]"
            >
              Retry Search
            </button>
          </div>
        )}

        {result && !loading && (
          <div className="space-y-5">
            {result.verifiedPlaces && result.verifiedPlaces.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  Verified Map Locations{result.cityLabel ? ` · ${result.cityLabel}` : ''} ({result.verifiedPlaces.length})
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {result.verifiedPlaces.map((pl, idx) => (
                    <a
                      key={`${pl.name}-${idx}`}
                      href={pl.mapUri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-white dark:bg-slate-900 p-3.5 hover:border-emerald-500 transition-colors flex flex-col justify-between gap-2"
                    >
                      <div className="space-y-1">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-1">
                          {pl.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                          {pl.category.replace(/_/g, ' ')}{pl.address ? ` · ${pl.address}` : ''}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                        <MapPin className="w-3 h-3" />
                        <span>Open Map Pin</span>
                        <ExternalLink className="w-3 h-3 ml-auto" />
                      </span>
                    </a>
                  ))}
                </div>
              </section>
            )}

            {result.webSources.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Verified Web Sources · Tap to open in INDIA Reader ({result.webSources.length})
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {result.webSources.map((src, idx) => {
                    let hostname = src.uri;
                    try {
                      hostname = new URL(src.uri).hostname.replace(/^www\./, '');
                    } catch {
                      // ignore
                    }
                    return (
                      <div
                        key={`${src.uri}-${idx}`}
                        className="group rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 hover:border-blue-500/60 transition-colors flex flex-col justify-between gap-2 min-h-[78px]"
                      >
                        <button
                          type="button"
                          onClick={() => setReaderModalTarget({ url: src.uri, title: src.title })}
                          className="text-left text-xs font-medium text-slate-900 dark:text-slate-100 line-clamp-2 group-hover:text-blue-600 dark:group-hover:text-blue-400"
                        >
                          {src.title}
                        </button>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1 truncate">
                            <Globe className="w-3 h-3 shrink-0" />
                            <span className="truncate">{hostname}</span>
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            {onLaunchAppUrl && (
                              <button
                                type="button"
                                onClick={() => onLaunchAppUrl(src.uri)}
                                className="text-amber-600 dark:text-amber-400 hover:underline font-medium"
                                title="Run inside App Stage"
                              >
                                Run
                              </button>
                            )}
                            <a
                              href={src.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label="Open external"
                            >
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-full sm:max-w-md">
                  <span>
                    {result.fallbackUsed
                      ? lockInDevice
                        ? 'Swadeshi Lock-in-Device (0 KB Cloud)'
                        : 'Open-Web / Offline Reference'
                      : result.cityLabel
                      ? `Ground Reality · ${result.cityLabel}`
                      : 'Live Synthesis'}
                  </span>
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  <span>{activeQuery}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleListen()}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${
                      speaking
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>{speaking ? 'Stop' : 'Listen'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void runSearch(activeQuery)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Refresh</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onContinueInChat(activeQuery, result.answer, result.webSources)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-white px-3 py-1.5 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 min-h-[38px]"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Continue in Chat</span>
                  </button>
                </div>
              </div>

              <MarkdownRenderer content={result.answer} />
            </section>

            {result.relatedQuestions && result.relatedQuestions.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Related Searches
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {result.relatedQuestions.map((rel) => (
                    <button
                      key={rel}
                      type="button"
                      onClick={() => void runSearch(rel)}
                      className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 text-xs sm:text-sm text-slate-700 dark:text-slate-200 hover:border-blue-500/60 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors flex items-center justify-between gap-2 min-h-[48px]"
                    >
                      <span className="line-clamp-2">{rel}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
        {lensResult && !loading && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
              <div className="text-xs font-mono text-sky-600 dark:text-sky-400">
                INDIA {lensResult.lens.toUpperCase()} LENS · {activeQuery}
              </div>
              {lensResult.summary && <MarkdownRenderer content={lensResult.summary} />}
            </div>
            {lensResult.items.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {lensResult.items.map((item, idx) => (
                  <div
                    key={`${item.title}-${idx}`}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-2.5"
                  >
                    <div className="space-y-1">
                      <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                        {item.metaBadge}
                      </span>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2">
                        {item.title}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3">
                        {item.subtitle}
                      </p>
                    </div>
                    {item.uri && /^https?:\/\//i.test(item.uri) && (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setReaderModalTarget({ url: item.uri!, title: item.title })}
                          className="h-8 px-3 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold"
                        >
                          Read Inside INDIA
                        </button>
                        {onLaunchAppUrl && (
                          <button
                            type="button"
                            onClick={() => onLaunchAppUrl(item.uri!)}
                            className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <Rocket className="w-3 h-3 text-amber-500" />
                            <span>Run</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Zero-Click Live Utility Deck + Bharat Pulse Feed */}
        {!loading && (!result || khojLens === 'pulse') && (
          <section className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Bharat Pulse · Live Daily Feed ({areaLabel})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Mausam, Sports, Gold/USD-INR aur Zila headlines — 1 tap me
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadBharatPulse(city)}
                disabled={pulseLoading}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${pulseLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* Weather Card */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                <div className="text-[11px] font-mono text-sky-600 dark:text-sky-400">
                  MAUSAM · {pulseData?.weather?.city || areaLabel}
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                    {pulseData?.weather ? `${pulseData.weather.tempC}°C` : '--°C'}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {pulseData?.weather?.condition || (pulseLoading ? 'Loading...' : 'Tap Refresh')}
                  </span>
                </div>
                {pulseData?.weather?.forecast && pulseData.weather.forecast.length > 0 && (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Wind {pulseData.weather.windKmh} km/h · High {pulseData.weather.forecast[0].maxC}° / Low {pulseData.weather.forecast[0].minC}°
                  </div>
                )}
              </div>

              {/* Markets & Fuel Card */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
                <div className="text-[11px] font-mono text-amber-600 dark:text-amber-400">
                  BAZAAR & RATES
                </div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  24K Gold: {pulseData?.pulse?.gold24kInr || 'Loading...'}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  USD/INR: {pulseData?.pulse?.usdInr || '₹84+'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                  {pulseData?.pulse?.fuelNote || `City fuel & mandi pulse`}
                </div>
              </div>

              {/* Sports Pulse Card */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 flex flex-col justify-between">
                <div className="space-y-1">
                  <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                    CRICKET & SPORTS
                  </div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-2">
                    {pulseData?.pulse?.sportsHeadline || 'Tap to check live match scores'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void runSearch('India cricket match live score schedule today', { scope: 'global', lensOverride: 'web' })}
                  className="text-left text-xs font-semibold text-blue-600 dark:text-cyan-400 hover:underline"
                >
                  Check Live Score →
                </button>
              </div>
            </div>

            {pulseData?.pulse?.headlines && pulseData.pulse.headlines.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {pulseData.pulse.headlines.map((hd, idx) => (
                  <button
                    key={`${hd.title}-${idx}`}
                    type="button"
                    onClick={() => void runSearch(hd.title, { lensOverride: 'web' })}
                    className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-sky-500 transition-colors space-y-1.5"
                  >
                    <div className="text-[10px] font-mono uppercase text-rose-600 dark:text-rose-400">
                      {hd.tag}
                    </div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2">
                      {hd.title}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                      {hd.summary}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {readerModalTarget && (
          <InAppWebReaderModal
            initialUrl={readerModalTarget.url}
            initialTitle={readerModalTarget.title}
            language={language}
            onClose={() => setReaderModalTarget(null)}
            onOpenAsAppRunner={
              onLaunchAppUrl
                ? (url) => {
                    setReaderModalTarget(null);
                    onLaunchAppUrl(url);
                  }
                : undefined
            }
          />
        )}
      </div>
    </div>
  );
};
