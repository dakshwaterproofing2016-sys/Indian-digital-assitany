import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Camera,
  Check,
  Compass,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Layers,
  Loader2,
  LocateFixed,
  MapPin,
  Mic,
  MicOff,
  Navigation,
  Newspaper,
  Play,
  Pill,
  Radio,
  RefreshCw,
  Search,
  ShoppingBag,
  Sparkles,
  Sprout,
  Upload,
  Volume2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  DialectTone,
  LanguagePreference,
  MapSource,
  VoicePreset,
  WebSource,
} from '../../types/aether';
import { resilientJsonFetch } from '../../utils/resilientFetch';
import { tryOfflineTranslate } from '../../utils/offlineEngine';
import { MarkdownRenderer } from '../MarkdownRenderer';
import { InteractiveMapCanvas, MapLayerType } from './InteractiveMapCanvas';
import { isPermissionAllowed } from '../../utils/permissionsStore';

const ALL_LANGUAGES = [
  'English',
  'Hindi (हिन्दी)',
  'Hinglish (Roman Hindi)',
  'Marathi (मराठी)',
  'Gujarati (ગુજરાતી)',
  'Bengali (বাংলা)',
  'Tamil (தமிழ்)',
  'Telugu (తెలుగు)',
  'Kannada (ಕನ್ನಡ)',
  'Malayalam (മലയാളം)',
  'Punjabi (ਪੰਜਾਬੀ)',
  'Urdu (اردو)',
  'Bhojpuri',
  'Odia (ଓଡ଼ିଆ)',
  'Assamese',
  'Spanish (Español)',
  'French (Français)',
  'German (Deutsch)',
  'Arabic (العربية)',
  'Japanese (日本語)',
  'Korean (한국어)',
  'Chinese (中文)',
  'Portuguese (Português)',
  'Russian (Русский)',
  'Italian (Italiano)',
  'Turkish (Türkçe)',
  'Indonesian',
  'Thai',
  'Vietnamese',
];

/* -------------------------------------------------------------------------- */
/* 1. INDIA TRANSLATE                                                         */
/* -------------------------------------------------------------------------- */

interface TranslateAppProps {
  voice: VoicePreset;
  onError: (msg: string | null) => void;
}

export const TranslateApp: React.FC<TranslateAppProps> = ({ voice, onError }) => {
  const [sourceLang, setSourceLang] = useState('Auto-Detect');
  const [targetLang, setTargetLang] = useState('Hindi (हिन्दी)');
  const [translateInput, setTranslateInput] = useState('');
  const [translateResult, setTranslateResult] = useState<{
    detectedLanguage: string;
    translatedText: string;
    pronunciation?: string;
    alternatives?: string[];
  } | null>(null);
  const [translating, setTranslating] = useState(false);
  const [speakingTranslation, setSpeakingTranslation] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [history, setHistory] = useState<
    { id: string; source: string; target: string; fromLang: string; toLang: string }[]
  >([]);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);

  const runTranslate = async (textOverride?: string) => {
    const text = (textOverride ?? translateInput).trim();
    if (!text) return;
    setTranslating(true);
    onError(null);
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const offline = tryOfflineTranslate(text, targetLang);
      if (offline) {
        setTranslateResult({
          detectedLanguage: 'Offline Phrasebook',
          translatedText: offline.answer,
        });
        setTranslating(false);
        return;
      }
      onError('Offline mode: basic everyday phrases (hello, thank you, water, how much, help, market, food) work locally. Full sentences sync when online.');
      setTranslating(false);
      return;
    }
    try {
      const data = await resilientJsonFetch<{
        detectedLanguage: string;
        translatedText: string;
        pronunciation?: string;
        alternatives?: string[];
      }>('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, sourceLang, targetLang }),
      });
      setTranslateResult(data);
      setHistory((prev) => [
        {
          id: `${Date.now()}`,
          source: text,
          target: data.translatedText,
          fromLang: data.detectedLanguage || sourceLang,
          toLang: targetLang,
        },
        ...prev.slice(0, 4),
      ]);
    } catch (err) {
      const offline = tryOfflineTranslate(text, targetLang);
      if (offline) {
        setTranslateResult({
          detectedLanguage: 'Offline Phrasebook',
          translatedText: offline.answer,
        });
      } else {
        onError(err instanceof Error ? err.message : 'Translation failed.');
      }
    } finally {
      setTranslating(false);
    }
  };

  const handleTranslate = async (e: React.FormEvent) => {
    e.preventDefault();
    await runTranslate();
  };

  useEffect(() => {
    const onVoiceCmd = (ev: Event) => {
      const detail = (ev as CustomEvent<{ command?: string; text?: string }>).detail;
      if (!detail) return;
      if (detail.command === 'translate_text' && detail.text) {
        setTranslateInput(detail.text);
        void runTranslate(detail.text);
      } else if (detail.command === 'translate_swap') {
        if (sourceLang !== 'Auto-Detect') {
          const prev = sourceLang;
          setSourceLang(targetLang);
          setTargetLang(prev);
        }
      } else if (detail.command === 'translate_speak') {
        void handleSpeakTranslation();
      }
    };
    window.addEventListener('india-studio-voice-cmd', onVoiceCmd);
    return () => window.removeEventListener('india-studio-voice-cmd', onVoiceCmd);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceLang, targetLang, translateResult]);

  const handleToggleMic = async () => {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }
    if (!isPermissionAllowed('microphone')) {
      onError('Microphone permission Profile me band hai. Profile -> App Permissions me jakar ON karein.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
      const mimeType = mimeTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (blob.size < 200) return;
        const reader = new FileReader();
        reader.onload = async () => {
          const resStr = String(reader.result || '');
          const base64 = resStr.split(',')[1] || '';
          if (!base64) return;
          try {
            const tr = await resilientJsonFetch<{ text: string }>('/api/transcribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ audioBase64: base64, mimeType: blob.type }),
            });
            if (tr.text?.trim()) {
              setTranslateInput(tr.text.trim());
              void runTranslate(tr.text.trim());
            }
          } catch (err) {
            onError(err instanceof Error ? err.message : 'Voice transcription failed.');
          }
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
    } catch {
      onError('Microphone permission is required for voice translation.');
    }
  };

  const handleSpeakTranslation = async () => {
    if (!translateResult?.translatedText || speakingTranslation) return;
    setSpeakingTranslation(true);
    try {
      const res = await resilientJsonFetch<{ audioBase64: string; mimeType: string }>('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: translateResult.translatedText, voiceName: voice }),
      });
      const audio = new Audio(`data:${res.mimeType || 'audio/wav'};base64,${res.audioBase64}`);
      audio.onended = () => setSpeakingTranslation(false);
      audio.onerror = () => setSpeakingTranslation(false);
      await audio.play();
    } catch {
      if ('speechSynthesis' in window) {
        const u = new SpeechSynthesisUtterance(translateResult.translatedText);
        u.onend = () => setSpeakingTranslation(false);
        u.onerror = () => setSpeakingTranslation(false);
        window.speechSynthesis.speak(u);
      } else {
        setSpeakingTranslation(false);
      }
    }
  };

  const handleCopy = async () => {
    if (!translateResult?.translatedText) return;
    try {
      await navigator.clipboard.writeText(translateResult.translatedText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {/* Language Header Strip */}
        <div className="border-b border-slate-200 dark:border-slate-800 px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2.5 bg-slate-50/70 dark:bg-slate-950/60">
          <select
            value={sourceLang}
            onChange={(e) => setSourceLang(e.target.value)}
            aria-label="Source language"
            className="flex-1 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-medium text-slate-900 dark:text-white"
          >
            <option value="Auto-Detect">Detect Language</option>
            {ALL_LANGUAGES.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              if (sourceLang !== 'Auto-Detect') {
                const prev = sourceLang;
                setSourceLang(targetLang);
                setTargetLang(prev);
                if (translateResult?.translatedText) {
                  setTranslateInput(translateResult.translatedText);
                }
              }
            }}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-w-[44px] min-h-[40px] flex items-center justify-center self-center"
            aria-label="Swap languages"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>

          <select
            value={targetLang}
            onChange={(e) => setTargetLang(e.target.value)}
            aria-label="Target language"
            className="flex-1 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-medium text-slate-900 dark:text-white"
          >
            {ALL_LANGUAGES.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>

        {/* Side-by-Side Dual Panes */}
        <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
          {/* Source Pane */}
          <form onSubmit={handleTranslate} className="p-4 sm:p-5 flex flex-col justify-between min-h-[240px] gap-3">
            <div className="relative flex-1">
              <textarea
                rows={6}
                maxLength={5000}
                value={translateInput}
                onChange={(e) => setTranslateInput(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault();
                    void runTranslate();
                  }
                }}
                placeholder="Type or speak in any language (Hindi, Hinglish, Marathi, Tamil, English, Arabic, Japanese...)..."
                className="w-full h-full bg-transparent pr-8 text-base text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none resize-none"
              />
              {translateInput && (
                <button
                  type="button"
                  onClick={() => {
                    setTranslateInput('');
                    setTranslateResult(null);
                  }}
                  aria-label="Clear text"
                  className="absolute top-0 right-0 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleToggleMic()}
                  className={`h-10 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                    isRecording
                      ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-600'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {isRecording ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  <span>{isRecording ? 'Stop' : 'Speak'}</span>
                </button>
                <span className="text-xs text-slate-400 tabular-nums">
                  {translateInput.length} / 5000
                </span>
              </div>

              <button
                type="submit"
                disabled={translating || !translateInput.trim()}
                className="h-10 px-5 rounded-xl bg-blue-600 text-white text-xs sm:text-sm font-medium hover:bg-blue-700 disabled:opacity-50 inline-flex items-center gap-2 whitespace-nowrap"
              >
                {translating && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{translating ? 'Translating...' : 'Translate'}</span>
              </button>
            </div>
          </form>

          {/* Target Pane */}
          <div className="p-4 sm:p-5 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col justify-between min-h-[240px] gap-3">
            {translateResult ? (
              <>
                <div className="space-y-3">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Detected: {translateResult.detectedLanguage}
                  </div>
                  <p className="text-lg font-medium text-slate-900 dark:text-white whitespace-pre-wrap leading-relaxed">
                    {translateResult.translatedText}
                  </p>
                  {translateResult.pronunciation && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Pronunciation: {translateResult.pronunciation}
                    </p>
                  )}
                  {translateResult.alternatives && translateResult.alternatives.length > 0 && (
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Alternative Phrasings
                      </div>
                      {translateResult.alternatives.map((alt, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() =>
                            setTranslateResult((prev) =>
                              prev ? { ...prev, translatedText: alt } : prev
                            )
                          }
                          className="block text-left text-xs text-slate-700 dark:text-slate-300 hover:text-blue-600"
                        >
                          · {alt}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => void handleSpeakTranslation()}
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-blue-600" />
                    <span>{speakingTranslation ? 'Playing...' : 'Listen'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-sm text-slate-400">
                Translation appears here
              </div>
            )}
          </div>
        </div>
      </div>

      {history.length > 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Recent Translations
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {history.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => {
                  setTranslateInput(h.source);
                  setTranslateResult({
                    detectedLanguage: h.fromLang,
                    translatedText: h.target,
                  });
                }}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 p-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/40"
              >
                <div className="text-xs font-medium text-slate-900 dark:text-white truncate">
                  {h.source}
                </div>
                <div className="text-xs text-blue-600 dark:text-blue-400 truncate mt-0.5">
                  {h.target}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. INDIA MAPS                                                              */
/* -------------------------------------------------------------------------- */

interface MapsAppProps {
  language: LanguagePreference;
  onError: (msg: string | null) => void;
}

const DEFAULT_MAP_CENTER = {
  latitude: 28.6139,
  longitude: 77.209,
  label: 'New Delhi, India',
};

export const MapsApp: React.FC<MapsAppProps> = ({ language, onError }) => {
  const [mapsQuery, setMapsQuery] = useState('');
  const [mapsMode, setMapsMode] = useState<'explore' | 'directions'>('explore');
  const [mapsLoading, setMapsLoading] = useState(false);
  const [mapsResult, setMapsResult] = useState<{
    answer: string;
    mapSources: MapSource[];
    center?: { latitude: number; longitude: number; label: string } | null;
  } | null>(null);
  const [routeData, setRouteData] = useState<{
    distanceKm: number;
    durationMin: number;
    coordinates: Array<[number, number]>;
    steps: Array<{ instruction: string; distanceMeters: number; durationSeconds: number }>;
    destinationLabel: string;
  } | null>(null);
  const [speakingRoute, setSpeakingRoute] = useState(false);
  const [mapCenter, setMapCenter] = useState(DEFAULT_MAP_CENTER);
  const [mapZoom, setMapZoom] = useState(14);
  const [mapLayer, setMapLayer] = useState<MapLayerType>('street');

  // Live GPS & Fallback State
  const [gpsLocation, setGpsLocation] = useState<{
    latitude: number;
    longitude: number;
    accuracy?: number;
    speed?: number | null;
    address?: string;
    source: 'gps' | 'wifi' | 'network' | 'manual';
    updatedAt: number;
  } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'locating' | 'locked' | 'fallback' | 'denied'>('idle');
  const [gpsNote, setGpsNote] = useState<string | null>(null);
  const [liveTracking, setLiveTracking] = useState(false);
  const [copiedCoords, setCopiedCoords] = useState(false);

  // Manual City / PIN Fallback
  const [showPinEditor, setShowPinEditor] = useState(false);
  const [manualCityQuery, setManualCityQuery] = useState('');
  const [pinLoading, setPinLoading] = useState(false);

  // Turn-by-Turn Voice Navigation + Offline Area Cache
  const [navActive, setNavActive] = useState(false);
  const [navStepIdx, setNavStepIdx] = useState(0);
  const [offlineAreas, setOfflineAreas] = useState<
    Array<{
      id: string;
      label: string;
      latitude: number;
      longitude: number;
      savedAt: number;
      routeSnapshot?: {
        distanceKm: number;
        durationMin: number;
        coordinates: Array<[number, number]>;
        steps: Array<{ instruction: string; distanceMeters: number; durationSeconds: number }>;
        destinationLabel: string;
      } | null;
    }>
  >(() => {
    try {
      const raw = localStorage.getItem('india_offline_maps_areas_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [offlineSavedFlash, setOfflineSavedFlash] = useState(false);

  const watchIdRef = useRef<number | null>(null);
  const lastGeocodedRef = useRef<string>('');
  const mountedRef = useRef(true);

  const fetchAddressForCoords = async (latitude: number, longitude: number) => {
    const key = `${latitude.toFixed(3)},${longitude.toFixed(3)}`;
    if (lastGeocodedRef.current === key) return;
    lastGeocodedRef.current = key;
    try {
      const res = await resilientJsonFetch<{ address: string }>('/api/apps/reverse-geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ latitude, longitude }),
      });
      if (!mountedRef.current) return;
      if (res.address) {
        setGpsLocation((prev) => (prev ? { ...prev, address: res.address } : prev));
        setMapCenter((prev) =>
          prev.label === 'Your GPS Location' ? { ...prev, label: res.address } : prev
        );
      }
    } catch {
      // keep coordinate fallback
    }
  };

  const applyGpsPosition = (
    pos: GeolocationPosition,
    source: 'gps' | 'wifi',
    centerMap = false
  ) => {
    if (!mountedRef.current) return;
    const { latitude, longitude, accuracy, speed } = pos.coords;
    setGpsLocation((prev) => ({
      latitude,
      longitude,
      accuracy: Number.isFinite(accuracy) ? Math.round(accuracy) : undefined,
      speed: speed !== null && Number.isFinite(speed) ? Math.round(speed * 3.6) : null,
      address: prev?.address,
      source,
      updatedAt: Date.now(),
    }));
    setGpsStatus('locked');
    setGpsNote(null);
    if (centerMap) {
      setMapCenter({
        latitude,
        longitude,
        label: 'Your GPS Location',
      });
      setMapZoom(16);
    }
    void fetchAddressForCoords(latitude, longitude);
  };

  const tryBrowserPosition = (options: PositionOptions): Promise<GeolocationPosition> =>
    new Promise((resolve, reject) => {
      if (!isPermissionAllowed('location')) {
        reject({ code: 1, message: 'Location permission Profile me band hai.' });
        return;
      }
      if (!navigator.geolocation) {
        reject({ code: 0, message: 'Geolocation API not supported' });
        return;
      }
      navigator.geolocation.getCurrentPosition(resolve, reject, options);
    });

  const applyNetworkOrSavedFallback = async (
    reasonMsg: string | null,
    centerMap: boolean
  ): Promise<{ latitude: number; longitude: number } | null> => {
    if (!mountedRef.current) return null;
    try {
      const savedRaw = localStorage.getItem('india_saved_gps_v1');
      if (savedRaw) {
        const saved = JSON.parse(savedRaw) as {
          latitude: number;
          longitude: number;
          label: string;
        };
        if (typeof saved.latitude === 'number' && typeof saved.longitude === 'number') {
          if (!mountedRef.current) return null;
          setGpsLocation({
            latitude: saved.latitude,
            longitude: saved.longitude,
            address: saved.label,
            source: 'manual',
            updatedAt: Date.now(),
          });
          setGpsStatus('fallback');
          setGpsNote(reasonMsg || 'Using your pinned city/GPS location.');
          if (centerMap) {
            setMapCenter({
              latitude: saved.latitude,
              longitude: saved.longitude,
              label: saved.label,
            });
            setMapZoom(14);
          }
          return { latitude: saved.latitude, longitude: saved.longitude };
        }
      }
    } catch {
      // ignore storage parse issue
    }

    try {
      const net = await resilientJsonFetch<{
        available: boolean;
        latitude?: number;
        longitude?: number;
        label?: string;
      }>('/api/apps/ip-location');
      if (!mountedRef.current) return null;
      if (net.available && typeof net.latitude === 'number' && typeof net.longitude === 'number') {
        setGpsLocation({
          latitude: net.latitude,
          longitude: net.longitude,
          address: net.label || 'Network Location',
          source: 'network',
          updatedAt: Date.now(),
        });
        setGpsStatus('fallback');
        setGpsNote(reasonMsg);
        if (centerMap) {
          setMapCenter({
            latitude: net.latitude,
            longitude: net.longitude,
            label: net.label || 'Approximate Location',
          });
          setMapZoom(12);
        }
        return { latitude: net.latitude, longitude: net.longitude };
      }
    } catch {
      // ignore
    }

    if (mountedRef.current) {
      setGpsStatus('denied');
      setGpsNote(reasonMsg || 'Device GPS unavailable. Tap Set City / PIN below.');
    }
    return null;
  };

  const getCurrentCoords = async (
    centerMap = false,
    userInitiated = false
  ): Promise<{ latitude: number; longitude: number } | null> => {
    if (mountedRef.current) {
      setGpsStatus((s) => (s === 'locked' ? 'locked' : 'locating'));
    }

    // Tier 1: High-accuracy GNSS / GPS
    try {
      const pos = await tryBrowserPosition({
        enableHighAccuracy: true,
        timeout: 7000,
        maximumAge: 15000,
      });
      applyGpsPosition(pos, 'gps', centerMap);
      return { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
    } catch (err1: any) {
      const code1 = err1?.code;
      const msg1 = String(err1?.message || '');

      // Tier 2: Wi-Fi / Cell Network Positioning (fixes indoor/laptop timeouts)
      if (code1 !== 1) {
        try {
          const pos2 = await tryBrowserPosition({
            enableHighAccuracy: false,
            timeout: 8000,
            maximumAge: 120000,
          });
          applyGpsPosition(pos2, 'wifi', centerMap);
          return { latitude: pos2.coords.latitude, longitude: pos2.coords.longitude };
        } catch {
          // fall through to Tier 3
        }
      }

      const isPolicyBlocked =
        msg1.toLowerCase().includes('permissions policy') ||
        msg1.toLowerCase().includes('origin does not have permission');
      const reason = isPolicyBlocked
        ? 'Preview window restricts hardware GPS — open in installed app/browser tab or tap Set City / PIN.'
        : code1 === 1
        ? 'Browser location permission denied — allow Location in site settings or tap Set City / PIN.'
        : 'Hardware GPS timed out — switched to network location. You can also Set City / PIN.';

      const fallbackCoords = await applyNetworkOrSavedFallback(reason, centerMap);
      if (mountedRef.current && userInitiated && !fallbackCoords) {
        onError(reason);
      }
      return fallbackCoords;
    }
  };

  // Auto-acquire GPS location when Maps opens
  useEffect(() => {
    mountedRef.current = true;
    void getCurrentCoords(true, false);
    return () => {
      mountedRef.current = false;
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  // Toggle live continuous GPS watchPosition with resilient accuracy fallback
  useEffect(() => {
    if (!liveTracking) {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      return;
    }
    if (!isPermissionAllowed('location')) {
      const msg = 'Location permission Profile me band hai. Live GPS ke liye Profile -> App Permissions me Location ON karein.';
      setGpsNote(msg);
      onError(msg);
      setLiveTracking(false);
      return;
    }
    if (!navigator.geolocation) {
      onError('GPS tracking is not supported by this browser.');
      setLiveTracking(false);
      return;
    }

    let downgraded = false;
    const startWatch = (highAccuracy: boolean) => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
      setGpsStatus('locating');
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => applyGpsPosition(pos, highAccuracy ? 'gps' : 'wifi', true),
        (err) => {
          if (err.code === 3 && highAccuracy && !downgraded) {
            downgraded = true;
            startWatch(false);
            return;
          }
          setLiveTracking(false);
          const msg = err.message.toLowerCase().includes('permissions policy')
            ? 'Live GPS is blocked inside this preview frame. Open the app in its own browser tab or installed PWA for live GPS.'
            : err.code === 1
            ? 'Location permission is blocked. Please allow Location permission in browser settings.'
            : 'Could not lock live GPS signal right now. Try Set City / PIN.';
          setGpsNote(msg);
          onError(msg);
        },
        { enableHighAccuracy: highAccuracy, maximumAge: 5000, timeout: 12000 }
      );
    };

    startWatch(true);
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [liveTracking]);

  const handleSaveManualPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCityQuery.trim()) return;
    setPinLoading(true);
    onError(null);
    try {
      const res = await resilientJsonFetch<{
        latitude: number;
        longitude: number;
        label: string;
      }>('/api/apps/geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: manualCityQuery.trim() }),
      });
      localStorage.setItem('india_saved_gps_v1', JSON.stringify(res));
      setGpsLocation({
        latitude: res.latitude,
        longitude: res.longitude,
        address: res.label,
        source: 'manual',
        updatedAt: Date.now(),
      });
      setGpsStatus('locked');
      setGpsNote(null);
      setMapCenter({
        latitude: res.latitude,
        longitude: res.longitude,
        label: res.label,
      });
      setMapZoom(15);
      setShowPinEditor(false);
      setManualCityQuery('');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not pin that location.');
    } finally {
      setPinLoading(false);
    }
  };

  const runMapsSearch = async (queryOverride?: string, forceDirections = false) => {
    const rawQ = (queryOverride ?? mapsQuery).trim();
    if (!rawQ) return;
    setMapsQuery(rawQ);
    if (forceDirections) setMapsMode('directions');
    setMapsLoading(true);
    setRouteData(null);
    onError(null);
    try {
      const location = gpsLocation
        ? { latitude: gpsLocation.latitude, longitude: gpsLocation.longitude }
        : await getCurrentCoords(false, false);

      const useDirections = forceDirections || mapsMode === 'directions';
      const effectiveQuery =
        useDirections && location
          ? `Give step-by-step route directions, distance, and travel time from coordinates (${location.latitude.toFixed(
              5
            )}, ${location.longitude.toFixed(5)})${
              gpsLocation?.address ? ` (${gpsLocation.address})` : ''
            } to "${rawQ}".`
          : rawQ;

      const [res, osrmRes] = await Promise.all([
        resilientJsonFetch<{
          answer: string;
          mapSources: MapSource[];
          center?: { latitude: number; longitude: number; label: string } | null;
        }>('/api/apps/maps', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: effectiveQuery, location, language }),
        }),
        useDirections && location
          ? resilientJsonFetch<{
              destination?: { latitude: number; longitude: number; label: string };
              distanceKm?: number;
              durationMin?: number;
              coordinates?: Array<[number, number]>;
              steps?: Array<{ instruction: string; distanceMeters: number; durationSeconds: number }>;
            }>('/api/apps/route', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ from: location, toQuery: rawQ }),
            }).catch(() => null)
          : Promise.resolve(null),
      ]);

      setMapsResult(res);
      if (osrmRes && Array.isArray(osrmRes.coordinates) && osrmRes.coordinates.length >= 2) {
        setRouteData({
          distanceKm: osrmRes.distanceKm || 0,
          durationMin: osrmRes.durationMin || 1,
          coordinates: osrmRes.coordinates,
          steps: osrmRes.steps || [],
          destinationLabel: osrmRes.destination?.label || rawQ,
        });
        if (osrmRes.destination) {
          setMapCenter(osrmRes.destination);
        }
      } else if (res.center) {
        setMapCenter(res.center);
        setMapZoom(14);
      } else if (location) {
        setMapCenter({ ...location, label: gpsLocation?.address || rawQ });
        setMapZoom(14);
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Maps search failed.');
    } finally {
      setMapsLoading(false);
    }
  };

  useEffect(() => {
    const onVoiceCmd = (ev: Event) => {
      const detail = (ev as CustomEvent<{ command?: string; text?: string }>).detail;
      if (!detail) return;
      if (detail.command === 'maps_route' && detail.text) {
        void runMapsSearch(detail.text, true);
      } else if (detail.command === 'maps_search' && detail.text) {
        void runMapsSearch(detail.text, false);
      }
    };
    window.addEventListener('india-studio-voice-cmd', onVoiceCmd);
    return () => window.removeEventListener('india-studio-voice-cmd', onVoiceCmd);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gpsLocation, mapsMode]);

  const speakInstructionText = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
      u.onend = () => setSpeakingRoute(false);
      u.onerror = () => setSpeakingRoute(false);
      setSpeakingRoute(true);
      window.speechSynthesis.speak(u);
    } catch {
      setSpeakingRoute(false);
    }
  };

  const handleSpeakRoute = () => {
    if (!routeData || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speakingRoute) {
      window.speechSynthesis.cancel();
      setSpeakingRoute(false);
      return;
    }
    const topSteps = routeData.steps
      .slice(0, 5)
      .map((s, i) => `Step ${i + 1}: ${s.instruction}`)
      .join('. ');
    const script = `Route to ${routeData.destinationLabel}. Distance ${routeData.distanceKm} kilometers, estimated time ${routeData.durationMin} minutes. ${topSteps}`;
    speakInstructionText(script);
  };

  const handleStartTurnByTurnNav = () => {
    if (!routeData || routeData.steps.length === 0) return;
    setNavActive(true);
    setNavStepIdx(0);
    setLiveTracking(true);
    const first = routeData.steps[0];
    const distNote = first.distanceMeters >= 1000 ? `${(first.distanceMeters / 1000).toFixed(1)} km` : `${first.distanceMeters} meter`;
    speakInstructionText(`Navigation shuru. ${distNote} baad: ${first.instruction}`);
  };

  const handleAdvanceNavStep = (delta: number) => {
    if (!routeData || routeData.steps.length === 0) return;
    const nextIdx = Math.max(0, Math.min(routeData.steps.length - 1, navStepIdx + delta));
    setNavStepIdx(nextIdx);
    const st = routeData.steps[nextIdx];
    const distNote = st.distanceMeters >= 1000 ? `${(st.distanceMeters / 1000).toFixed(1)} km` : `${st.distanceMeters} meter`;
    speakInstructionText(`${distNote} aage: ${st.instruction}`);
  };

  const handleSaveOfflineArea = () => {
    const entry = {
      id: `area_${Date.now().toString(36)}`,
      label: routeData?.destinationLabel || mapCenter.label || 'Saved Area',
      latitude: mapCenter.latitude,
      longitude: mapCenter.longitude,
      savedAt: Date.now(),
      routeSnapshot: routeData,
    };
    const next = [entry, ...offlineAreas.filter((a) => a.label !== entry.label)].slice(0, 8);
    setOfflineAreas(next);
    try {
      localStorage.setItem('india_offline_maps_areas_v1', JSON.stringify(next));
    } catch {
      // ignore
    }
    setOfflineSavedFlash(true);
    window.setTimeout(() => setOfflineSavedFlash(false), 1800);
  };

  const handleMapsSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    await runMapsSearch();
  };

  const handleLocateMe = async () => {
    onError(null);
    try {
      localStorage.removeItem('india_saved_gps_v1');
    } catch {
      // ignore
    }
    const loc = await getCurrentCoords(true, true);
    if (!loc) {
      setShowPinEditor(true);
    }
  };

  const handleCopyGps = async () => {
    const lat = gpsLocation?.latitude ?? mapCenter.latitude;
    const lon = gpsLocation?.longitude ?? mapCenter.longitude;
    const text = `${lat.toFixed(6)}, ${lon.toFixed(6)}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCoords(true);
      setTimeout(() => setCopiedCoords(false), 1600);
    } catch {
      // ignore
    }
  };

  const osmFullMapUrl = `https://www.openstreetmap.org/?mlat=${mapCenter.latitude.toFixed(
    5
  )}&mlon=${mapCenter.longitude.toFixed(5)}#map=${mapZoom}/${mapCenter.latitude.toFixed(
    5
  )}/${mapCenter.longitude.toFixed(5)}`;

  return (
    <div className="space-y-4">
      {/* Search + GPS Controls Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        {/* Live GPS Status Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <LocateFixed
              className={`w-4 h-4 shrink-0 ${
                gpsStatus === 'locked'
                  ? 'text-emerald-600'
                  : gpsStatus === 'fallback'
                  ? 'text-amber-600'
                  : gpsStatus === 'locating'
                  ? 'text-blue-600 animate-spin'
                  : 'text-slate-400'
              }`}
            />
            <div className="text-xs text-slate-700 dark:text-slate-200 min-w-0">
              {gpsLocation ? (
                <div className="truncate">
                  <strong>
                    {gpsLocation.source === 'gps'
                      ? 'GPS Active'
                      : gpsLocation.source === 'wifi'
                      ? 'Wi-Fi GPS Active'
                      : gpsLocation.source === 'manual'
                      ? 'Pinned Location'
                      : 'Approx. Network Location'}
                  </strong>
                  {gpsLocation.address ? ` · ${gpsLocation.address}` : ''}
                  {typeof gpsLocation.accuracy === 'number' ? ` (±${gpsLocation.accuracy}m)` : ''}
                  {typeof gpsLocation.speed === 'number' && gpsLocation.speed > 0
                    ? ` · ${gpsLocation.speed} km/h`
                    : ''}
                </div>
              ) : gpsStatus === 'locating' ? (
                <span>Detecting GPS & network location...</span>
              ) : (
                <span>GPS unavailable — tap Set City / PIN</span>
              )}
              {gpsNote && (
                <div className="text-[11px] text-amber-600 dark:text-amber-400 mt-0.5 truncate">
                  {gpsNote}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => setShowPinEditor((s) => !s)}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Set City / PIN
            </button>
            <button
              type="button"
              onClick={() => setLiveTracking((v) => !v)}
              className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                liveTracking
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              <span>{liveTracking ? 'Live GPS On' : 'Live GPS'}</span>
            </button>
            <button
              type="button"
              onClick={handleSaveOfflineArea}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 whitespace-nowrap"
              title="Save map pin & route for offline access"
            >
              {offlineSavedFlash ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Download className="w-3.5 h-3.5 text-sky-500" />}
              <span>{offlineSavedFlash ? 'Saved Offline' : 'Save Offline'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyGps()}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 whitespace-nowrap"
            >
              {copiedCoords ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCoords ? 'Copied' : 'Copy GPS'}</span>
            </button>
          </div>
        </div>

        {/* Manual City / PIN Location Setter */}
        {showPinEditor && (
          <form
            onSubmit={handleSaveManualPin}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              value={manualCityQuery}
              onChange={(e) => setManualCityQuery(e.target.value)}
              placeholder="Enter your city, area, or PIN code (e.g. Patna 800001, Sector 62 Noida)..."
              className="flex-1 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm"
            />
            <button
              type="submit"
              disabled={pinLoading || !manualCityQuery.trim()}
              className="h-9 px-4 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 disabled:opacity-50 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              {pinLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Pin My Location</span>
            </button>
          </form>
        )}

        {/* Explore vs Directions Mode */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-950">
            <button
              type="button"
              onClick={() => setMapsMode('explore')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                mapsMode === 'explore'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Search Place
            </button>
            <button
              type="button"
              onClick={() => setMapsMode('directions')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap inline-flex items-center gap-1 transition-colors ${
                mapsMode === 'directions'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Navigation className="w-3 h-3" />
              <span>Directions from My GPS</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleMapsSearch} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={mapsQuery}
            onChange={(e) => setMapsQuery(e.target.value)}
            placeholder={
              mapsMode === 'directions'
                ? 'Enter destination for GPS route directions...'
                : 'Search places, landmarks, restaurants, hospitals, or addresses...'
            }
            className="flex-1 h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void handleLocateMe()}
              title="Re-detect device GPS location"
              className="h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap"
            >
              <LocateFixed className="w-4 h-4 text-emerald-600" />
              <span>My GPS</span>
            </button>
            <button
              type="submit"
              disabled={mapsLoading || !mapsQuery.trim()}
              className="h-11 px-5 rounded-xl bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 disabled:opacity-50 inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              {mapsLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : mapsMode === 'directions' ? (
                <Navigation className="w-4 h-4" />
              ) : (
                <MapPin className="w-4 h-4" />
              )}
              <span>{mapsMode === 'directions' ? 'Get Route' : 'Search'}</span>
            </button>
          </div>
        </form>

        <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
          {[
            'Restaurants near me',
            'Hospitals near me',
            'Petrol pumps near me',
            'EV Charging near me',
            'ATMs near me',
            'Metro stations near me',
            'Pharmacies near me',
          ].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => void runMapsSearch(cat, false)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              {cat}
            </button>
          ))}
        </div>

        {offlineAreas.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pt-1 border-t border-slate-100 dark:border-slate-800">
            <span className="text-[11px] font-medium text-slate-500 shrink-0">Offline Saved:</span>
            {offlineAreas.map((area) => (
              <button
                key={area.id}
                type="button"
                onClick={() => {
                  setMapCenter({ latitude: area.latitude, longitude: area.longitude, label: area.label });
                  setMapZoom(14);
                  if (area.routeSnapshot) {
                    setRouteData(area.routeSnapshot);
                  }
                }}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 hover:bg-emerald-500/15"
              >
                {area.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Split Map View + Place Results */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Interactive Map Stage (Street / Satellite / Terrain) */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col min-h-[400px]">
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Compass className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                {mapCenter.label}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-950">
                {(['street', 'satellite', 'terrain'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setMapLayer(mode)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize whitespace-nowrap transition-colors ${
                      mapLayer === mode
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
              <a
                href={osmFullMapUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Open full interactive map"
                className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={() => setMapZoom((z) => Math.min(18, z + 1))}
                aria-label="Zoom in"
                className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setMapZoom((z) => Math.max(2, z - 1))}
                aria-label="Zoom out"
                className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="relative flex-1 flex flex-col min-h-[340px]">
            <InteractiveMapCanvas
              center={mapCenter}
              gpsPoint={
                gpsLocation
                  ? {
                      latitude: gpsLocation.latitude,
                      longitude: gpsLocation.longitude,
                      accuracy: gpsLocation.accuracy,
                      label: gpsLocation.address,
                    }
                  : null
              }
              routePath={routeData?.coordinates}
              zoom={mapZoom}
              layer={mapLayer}
              onZoomChange={setMapZoom}
            />

            {/* Floating Layer Quick-Toggle Pill inside Map Corner */}
            <button
              type="button"
              onClick={() =>
                setMapLayer((prev) => (prev === 'satellite' ? 'street' : 'satellite'))
              }
              className="absolute bottom-3 left-3 z-[400] h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm shadow-md text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 hover:bg-white dark:hover:bg-slate-800"
            >
              <Layers className="w-3.5 h-3.5 text-emerald-600" />
              <span>{mapLayer === 'satellite' ? 'Map View' : 'Satellite'}</span>
            </button>
          </div>
        </div>

        {/* Places & Route Panel */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4 overflow-y-auto max-h-[520px]">
          {mapsLoading ? (
            <div className="flex items-center gap-2 text-sm text-slate-500 py-8 justify-center">
              <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
              <span>Finding places & GPS routes...</span>
            </div>
          ) : mapsResult || routeData ? (
            <>
              {routeData && (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/35 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                        OpenStreetMap Turn-by-Turn Route
                      </div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                        {routeData.distanceKm} km · {routeData.durationMin} min
                        {typeof gpsLocation?.speed === 'number' && gpsLocation.speed > 0
                          ? ` · ${gpsLocation.speed} km/h`
                          : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={navActive ? () => setNavActive(false) : handleStartTurnByTurnNav}
                        className="h-9 px-3 rounded-lg bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        <span>{navActive ? 'Exit Nav' : 'Bolne Wala Nav'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleSpeakRoute}
                        className="h-9 px-3 rounded-lg bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>{speakingRoute ? 'Stop' : 'Speak All'}</span>
                      </button>
                    </div>
                  </div>

                  {navActive && routeData.steps[navStepIdx] && (
                    <div className="rounded-xl bg-slate-900 text-white p-3 space-y-2 border border-sky-500/40">
                      <div className="flex items-center justify-between text-[11px] font-mono text-cyan-300">
                        <span>
                          STEP {navStepIdx + 1} / {routeData.steps.length}
                        </span>
                        <span>
                          {routeData.steps[navStepIdx].distanceMeters >= 1000
                            ? `${(routeData.steps[navStepIdx].distanceMeters / 1000).toFixed(1)} km`
                            : `${routeData.steps[navStepIdx].distanceMeters} m`}
                        </span>
                      </div>
                      <div className="text-sm font-bold leading-snug">
                        {routeData.steps[navStepIdx].instruction}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleAdvanceNavStep(-1)}
                          disabled={navStepIdx === 0}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 text-xs disabled:opacity-40"
                        >
                          Prev
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            speakInstructionText(routeData.steps[navStepIdx].instruction)
                          }
                          className="px-3 py-1 rounded-lg bg-emerald-600 text-xs font-semibold"
                        >
                          Repeat Voice
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAdvanceNavStep(1)}
                          disabled={navStepIdx >= routeData.steps.length - 1}
                          className="px-3 py-1 rounded-lg bg-blue-600 text-xs font-semibold ml-auto disabled:opacity-40"
                        >
                          Next Turn →
                        </button>
                      </div>
                    </div>
                  )}

                  {routeData.steps.length > 0 && (
                    <ol className="space-y-1.5 max-h-44 overflow-y-auto pr-1 text-xs">
                      {routeData.steps.slice(0, 10).map((st, idx) => (
                        <li
                          key={`${st.instruction}-${idx}`}
                          onClick={() => {
                            setNavActive(true);
                            setNavStepIdx(idx);
                            speakInstructionText(st.instruction);
                          }}
                          className={`cursor-pointer flex items-start justify-between gap-2 rounded-lg px-2.5 py-1.5 ${
                            navActive && navStepIdx === idx
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white/80 dark:bg-slate-900/70'
                          }`}
                        >
                          <span className={navActive && navStepIdx === idx ? 'text-white font-semibold' : 'text-slate-800 dark:text-slate-100'}>
                            {idx + 1}. {st.instruction}
                          </span>
                          <span className={`text-[11px] tabular-nums shrink-0 ${navActive && navStepIdx === idx ? 'text-emerald-100' : 'text-slate-500'}`}>
                            {st.distanceMeters >= 1000
                              ? `${(st.distanceMeters / 1000).toFixed(1)} km`
                              : `${st.distanceMeters} m`}
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              )}

              {mapsResult?.mapSources && mapsResult.mapSources.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    OpenStreetMap Pin Links
                  </h3>
                  <div className="flex flex-col gap-2">
                    {mapsResult.mapSources.map((mp, idx) => (
                      <a
                        key={idx}
                        href={mp.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:border-emerald-500"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <MapPin className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{mp.title}</span>
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
              {mapsResult?.answer && <MarkdownRenderer content={mapsResult.answer} />}
            </>
          ) : (
            <div className="py-10 text-center space-y-2">
              <LocateFixed className="w-8 h-8 text-emerald-600 mx-auto" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                GPS Navigation & Local Search
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Use <strong>My GPS</strong> or <strong>Live GPS</strong> to track your coordinates, or switch to <strong>Directions from My GPS</strong> to navigate anywhere.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. INDIA LENS — MULTIMODAL INDIAN VISUAL RECOGNITION                       */
/* -------------------------------------------------------------------------- */

interface LensAppProps {
  language: LanguagePreference;
  dialectTone?: DialectTone;
  voice: VoicePreset;
  onError: (msg: string | null) => void;
}

const LENS_MODES = [
  {
    id: 'auto',
    label: 'Auto Smart Scan',
    prompt: 'Identify what is in this Indian photo (product, medicine, crop, or document), give full details, ingredients/specs, and useful solution.',
  },
  {
    id: 'crop',
    label: 'Khet & Fasal Doctor',
    prompt: 'Identify this Indian crop/plant, check leaf/stem for disease, pest, or deficiency, and suggest exact organic + chemical spray dosage and care steps.',
  },
  {
    id: 'medicine',
    label: 'Dawai & Salt Scan',
    prompt: 'Read this Indian medicine strip/bottle: give brand name, active salt/composition, primary uses, side effects, and generic salt note.',
  },
  {
    id: 'product',
    label: 'Product & Quality Check',
    prompt: 'Identify this Indian retail product, brand, net weight, ingredients/FSSAI info, quality check, and key pros/cons.',
  },
  {
    id: 'homework',
    label: 'Student Solver',
    prompt: 'Solve the math, science, NCERT, or exam question in this image step by step.',
  },
  {
    id: 'text',
    label: 'Scan Text (OCR)',
    prompt: 'Extract all text visible in this image cleanly line by line.',
  },
  {
    id: 'translate',
    label: 'Translate Photo',
    prompt: 'Detect and translate all text in this image into Hinglish, Hindi, and English.',
  },
];

export const LensApp: React.FC<LensAppProps> = ({
  language,
  dialectTone = 'dost',
  voice,
  onError,
}) => {
  const [lensImage, setLensImage] = useState<{
    base64: string;
    mimeType: string;
    preview: string;
  } | null>(null);
  const [lensMode, setLensMode] = useState('auto');
  const [lensPrompt, setLensPrompt] = useState('');
  const [lensLoading, setLensLoading] = useState(false);
  const [lensOutput, setLensOutput] = useState('');
  const [lensSources, setLensSources] = useState<WebSource[]>([]);
  const [copied, setCopied] = useState(false);
  const [liveCamOpen, setLiveCamOpen] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);

  const lensInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);

  const stopLiveCamera = () => {
    if (camStreamRef.current) {
      camStreamRef.current.getTracks().forEach((t) => t.stop());
      camStreamRef.current = null;
    }
    setLiveCamOpen(false);
  };

  useEffect(() => {
    return () => {
      if (camStreamRef.current) {
        camStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const startLiveCamera = async () => {
    setCamError(null);
    if (!isPermissionAllowed('camera')) {
      setCamError('Camera permission Profile me band hai. Profile -> App Permissions me Camera ON karein.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      lensInputRef.current?.click();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      camStreamRef.current = stream;
      setLiveCamOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      });
    } catch (err) {
      setCamError(
        err instanceof Error
          ? `Camera unavailable (${err.message}). Using Photo Upload instead.`
          : 'Camera unavailable. Use Upload Photo.'
      );
      lensInputRef.current?.click();
    }
  };

  const handleCaptureSnapshot = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    const comma = dataUrl.indexOf(',');
    setLensImage({
      base64: comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl,
      mimeType: 'image/jpeg',
      preview: dataUrl,
    });
    setLensOutput('');
    setLensSources([]);
    stopLiveCamera();
  };

  const handleFile = (file?: File) => {
    if (!file) return;
    stopLiveCamera();
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      const comma = res.indexOf(',');
      setLensImage({
        base64: comma >= 0 ? res.slice(comma + 1) : res,
        mimeType: file.type || 'image/jpeg',
        preview: res,
      });
      setLensOutput('');
      setLensSources([]);
    };
    reader.readAsDataURL(file);
  };

  const handleRunLens = async (e?: React.FormEvent, modeOverride?: string) => {
    e?.preventDefault();
    if (!lensImage) return;
    const activeModeId = modeOverride || lensMode;
    setLensLoading(true);
    onError(null);
    const activePreset = LENS_MODES.find((m) => m.id === activeModeId)?.prompt || LENS_MODES[0].prompt;
    const finalPrompt = lensPrompt.trim() || activePreset;
    try {
      const res = await resilientJsonFetch<{ output: string; webSources?: WebSource[] }>('/api/apps/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appType: 'lens',
          lensCategory: activeModeId,
          prompt: finalPrompt,
          imageBase64: lensImage.base64,
          imageMimeType: lensImage.mimeType,
          language,
          dialectTone,
        }),
      });
      setLensOutput(res.output);
      setLensSources(Array.isArray(res.webSources) ? res.webSources : []);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Lens visual recognition failed.');
    } finally {
      setLensLoading(false);
    }
  };

  const handleSpeakLens = async () => {
    if (!lensOutput) return;
    try {
      const res = await resilientJsonFetch<{ audioBase64: string; mimeType: string }>('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: lensOutput, voiceName: voice, language, dialectTone }),
      });
      const audio = new Audio(`data:${res.mimeType || 'audio/wav'};base64,${res.audioBase64}`);
      await audio.play();
    } catch {
      // ignore
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
      <input
        ref={lensInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => {
          handleFile(e.target.files?.[0]);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Lens Mode Bar */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-950/60">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {LENS_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setLensMode(m.id);
                if (lensImage) void handleRunLens(undefined, m.id);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                lensMode === m.id
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => (liveCamOpen ? stopLiveCamera() : void startLiveCamera())}
            className="h-9 px-3 rounded-lg border border-indigo-600/40 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>{liveCamOpen ? 'Close Cam' : 'Live Camera'}</span>
          </button>
          <button
            type="button"
            onClick={() => lensInputRef.current?.click()}
            className="h-9 px-3.5 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{lensImage ? 'Change Photo' : 'Upload Photo'}</span>
          </button>
        </div>
      </div>

      {camError && (
        <div className="px-4 py-2 text-xs bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 border-b border-amber-200 dark:border-amber-900/50">
          {camError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        {/* Visual Viewfinder */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFile(e.dataTransfer.files?.[0]);
          }}
          className="p-5 bg-slate-950 flex flex-col items-center justify-center min-h-[360px]"
        >
          {liveCamOpen ? (
            <div className="w-full max-w-md flex flex-col items-center gap-3">
              <div className="relative w-full rounded-xl overflow-hidden border border-slate-700 bg-black">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full max-h-[320px] object-cover"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCaptureSnapshot}
                  className="h-10 px-5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 inline-flex items-center gap-1.5"
                >
                  <Camera className="w-4 h-4" />
                  <span>Capture Photo</span>
                </button>
                <button
                  type="button"
                  onClick={stopLiveCamera}
                  className="h-10 px-4 rounded-xl border border-slate-700 text-xs text-slate-300 hover:bg-slate-900"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : lensImage ? (
            <div className="relative w-full max-w-md flex flex-col items-center gap-3">
              <div className="relative w-full rounded-xl overflow-hidden border border-slate-700">
                <img
                  src={lensImage.preview}
                  alt="Lens viewfinder preview"
                  referrerPolicy="no-referrer"
                  className="w-full max-h-[300px] object-contain bg-black"
                />
              </div>
              <form onSubmit={handleRunLens} className="w-full flex gap-2">
                <input
                  type="text"
                  value={lensPrompt}
                  onChange={(e) => setLensPrompt(e.target.value)}
                  placeholder="Optional: ask ingredients, dosage, crop spray, or summary..."
                  className="flex-1 h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder:text-slate-400"
                />
                <button
                  type="submit"
                  disabled={lensLoading}
                  className="h-10 px-4 rounded-xl bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  {lensLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Scan</span>
                </button>
              </form>
            </div>
          ) : (
            <div className="w-full max-w-md space-y-4">
              <button
                type="button"
                onClick={() => lensInputRef.current?.click()}
                className="w-full rounded-2xl border border-dashed border-slate-700 p-7 text-center space-y-3 hover:border-indigo-500 transition-colors"
              >
                <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 text-indigo-400 flex items-center justify-center mx-auto">
                  <Camera className="w-6 h-6" />
                </div>
                <div className="text-sm font-semibold text-white">
                  Snap or Upload Indian Product, Medicine or Crop Photo
                </div>
                <p className="text-xs text-slate-400">
                  Instant active salt &amp; medicine guide, fasal/leaf disease treatment, product ingredients, or study solutions
                </p>
              </button>

              <div className="grid grid-cols-3 gap-2 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setLensMode('crop');
                    lensInputRef.current?.click();
                  }}
                  className="rounded-xl border border-slate-800 bg-slate-900/90 p-2.5 text-xs text-slate-300 hover:border-emerald-500 flex flex-col items-center gap-1"
                >
                  <Sprout className="w-4 h-4 text-emerald-400" />
                  <span>Crop / Fasal</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLensMode('medicine');
                    lensInputRef.current?.click();
                  }}
                  className="rounded-xl border border-slate-800 bg-slate-900/90 p-2.5 text-xs text-slate-300 hover:border-rose-500 flex flex-col items-center gap-1"
                >
                  <Pill className="w-4 h-4 text-rose-400" />
                  <span>Dawai / Med</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLensMode('product');
                    lensInputRef.current?.click();
                  }}
                  className="rounded-xl border border-slate-800 bg-slate-900/90 p-2.5 text-xs text-slate-300 hover:border-amber-500 flex flex-col items-center gap-1"
                >
                  <ShoppingBag className="w-4 h-4 text-amber-400" />
                  <span>Product Scan</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Lens Output Pane */}
        <div className="p-5 space-y-3 min-h-[360px] max-h-[540px] overflow-y-auto">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Indian Visual Recognition Result
            </h3>
            {lensOutput && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleSpeakLens()}
                  className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1"
                >
                  <Volume2 className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Listen</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(lensOutput);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  }}
                  className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            )}
          </div>

          {lensLoading ? (
            <div className="flex items-center gap-2 text-sm text-slate-500 py-10 justify-center">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
              <span>Recognizing item, checking Indian details &amp; solutions...</span>
            </div>
          ) : lensOutput ? (
            <div className="space-y-4">
              {lensSources.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {lensSources.slice(0, 4).map((s, idx) => (
                    <a
                      key={idx}
                      href={s.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-[11px] text-blue-600 dark:text-blue-400 hover:border-blue-500 max-w-[210px]"
                    >
                      <Globe className="w-3 h-3 shrink-0" />
                      <span className="truncate">{s.title}</span>
                    </a>
                  ))}
                </div>
              )}
              <MarkdownRenderer content={lensOutput} />
            </div>
          ) : (
            <div className="py-10 text-center space-y-2">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Choose <strong>Crop / Fasal</strong>, <strong>Dawai / Med</strong>, <strong>Product Scan</strong>, or <strong>Student Solver</strong> — then take or upload a clear photo to get instant Indian details &amp; solutions.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. INDIA NEWS                                                              */
/* -------------------------------------------------------------------------- */

interface NewsAppProps {
  language: LanguagePreference;
  onError: (msg: string | null) => void;
}

const NEWS_CATEGORIES = [
  'Top Headlines',
  'India',
  'World',
  'Technology & AI',
  'Business & Markets',
  'Cricket & Sports',
  'Science & Space',
  'Entertainment',
];

export const NewsApp: React.FC<NewsAppProps> = ({ language, onError }) => {
  const [newsTopic, setNewsTopic] = useState('Top Headlines');
  const [customSearch, setCustomSearch] = useState('');
  const [newsLoading, setNewsLoading] = useState(false);
  const [newsResult, setNewsResult] = useState<{
    summary: string;
    webSources: WebSource[];
  } | null>(null);
  const autoLoadedRef = useRef(false);

  const handleFetchNews = async (topicOverride?: string) => {
    const topic = (topicOverride ?? newsTopic).trim() || 'Top Headlines';
    setNewsTopic(topic);
    setNewsLoading(true);
    onError(null);
    try {
      const res = await resilientJsonFetch<{ summary: string; webSources: WebSource[] }>(
        '/api/news',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ topic, language }),
        }
      );
      setNewsResult(res);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not fetch live news.');
    } finally {
      setNewsLoading(false);
    }
  };

  useEffect(() => {
    if (!autoLoadedRef.current && !newsResult && !newsLoading) {
      autoLoadedRef.current = true;
      void handleFetchNews('Top Headlines');
    }
  }, []);

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
      {/* Category Tabs + Search Header */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 space-y-3 bg-slate-50/70 dark:bg-slate-950/60">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <Newspaper className="w-5 h-5 text-rose-600" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Your Briefing · {newsTopic}
            </h2>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (customSearch.trim()) void handleFetchNews(customSearch.trim());
            }}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={customSearch}
                onChange={(e) => setCustomSearch(e.target.value)}
                placeholder="Search topic, city, or team..."
                className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
            </div>
            <button
              type="button"
              onClick={() => void handleFetchNews(newsTopic)}
              disabled={newsLoading}
              aria-label="Refresh headlines"
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${newsLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </form>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {NEWS_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => void handleFetchNews(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                newsTopic === cat
                  ? 'bg-rose-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* News Content */}
      <div className="p-5 sm:p-6">
        {newsLoading ? (
          <div className="flex items-center justify-center gap-2.5 py-14 text-sm text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin text-rose-600" />
            <span>Loading live headlines for {newsTopic}...</span>
          </div>
        ) : newsResult ? (
          <div className="space-y-5">
            <MarkdownRenderer content={newsResult.summary} />
            {newsResult.webSources.length > 0 && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Live News Sources
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {newsResult.webSources.slice(0, 6).map((s, idx) => (
                    <a
                      key={idx}
                      href={s.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex items-center justify-between gap-2 hover:border-rose-500 transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Globe className="w-4 h-4 text-rose-600 shrink-0" />
                        <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                          {s.title}
                        </span>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 5. INDIA VIDEO & WEB                                                       */
/* -------------------------------------------------------------------------- */

interface YoutubeWebAppProps {
  language: LanguagePreference;
  onError: (msg: string | null) => void;
}

function extractYouTubeId(rawUrl: string): string | null {
  try {
    const trimmed = rawUrl.trim();
    if (!trimmed) return null;
    const u = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    if (u.hostname.includes('youtu.be')) {
      return u.pathname.replace('/', '').split('/')[0] || null;
    }
    if (u.hostname.includes('youtube.com')) {
      if (u.searchParams.get('v')) return u.searchParams.get('v');
      const parts = u.pathname.split('/').filter(Boolean);
      if (parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') {
        return parts[1] || null;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export const YoutubeWebApp: React.FC<YoutubeWebAppProps> = ({ language, onError }) => {
  const [ytUrl, setYtUrl] = useState('');
  const [ytPrompt, setYtPrompt] = useState('');
  const [ytLoading, setYtLoading] = useState(false);
  const [ytResult, setYtResult] = useState<{
    output: string;
    webSources?: WebSource[];
  } | null>(null);

  const videoId = useMemo(() => extractYouTubeId(ytUrl), [ytUrl]);

  const runSummarize = async (promptOverride?: string) => {
    const p = promptOverride ?? ytPrompt;
    if (!ytUrl.trim() && !p.trim()) return;
    setYtLoading(true);
    onError(null);
    try {
      const res = await resilientJsonFetch<{ output: string; webSources?: WebSource[] }>(
        '/api/apps/generate',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            appType: 'youtube_web',
            url: ytUrl,
            prompt: p,
            language,
          }),
        }
      );
      setYtResult(res);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to summarize link.');
    } finally {
      setYtLoading(false);
    }
  };

  const handleRunYoutube = async (e: React.FormEvent) => {
    e.preventDefault();
    await runSummarize();
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleRunYoutube}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3"
      >
        <input
          type="url"
          value={ytUrl}
          onChange={(e) => setYtUrl(e.target.value)}
          placeholder="Paste any YouTube video URL or web article link..."
          className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
        />
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={ytPrompt}
            onChange={(e) => setYtPrompt(e.target.value)}
            placeholder="What do you want? (e.g. 5 bullet summary in Hindi, key code takeaways)"
            className="flex-1 h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
          />
          <button
            type="submit"
            disabled={ytLoading || (!ytUrl.trim() && !ytPrompt.trim())}
            className="h-11 px-5 rounded-xl bg-red-600 text-white text-sm font-medium hover:bg-red-700 disabled:opacity-50 inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
          >
            {ytLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            <span>{ytLoading ? 'Analyzing...' : 'Summarize'}</span>
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            '5-bullet crisp summary',
            'Explain simply in Hinglish',
            'List key action items & timestamps',
          ].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => {
                setYtPrompt(preset);
                if (ytUrl.trim()) void runSummarize(preset);
              }}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {preset}
            </button>
          ))}
        </div>
      </form>

      {(videoId || ytResult) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {videoId && (
            <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-black overflow-hidden aspect-video">
              <iframe
                title="Video Player"
                src={`https://www.youtube-nocookie.com/embed/${videoId}`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="w-full h-full border-0"
              />
            </div>
          )}

          <div
            className={`${
              videoId ? 'lg:col-span-6' : 'lg:col-span-12'
            } rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3`}
          >
            {ytLoading ? (
              <div className="flex items-center gap-2 text-sm text-slate-500 py-8 justify-center">
                <Loader2 className="w-4 h-4 animate-spin text-red-600" />
                <span>Generating key takeaways...</span>
              </div>
            ) : ytResult ? (
              <>
                <MarkdownRenderer content={ytResult.output} />
                {ytResult.webSources && ytResult.webSources.length > 0 && (
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-2">
                    {ytResult.webSources.slice(0, 4).map((s, idx) => (
                      <a
                        key={idx}
                        href={s.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs text-red-600 dark:text-red-400"
                      >
                        <Globe className="w-3 h-3" />
                        <span className="max-w-[180px] truncate">{s.title}</span>
                      </a>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="py-8 text-center text-xs text-slate-400">
                Video ready! Click Summarize above to get bullet notes and insights.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
