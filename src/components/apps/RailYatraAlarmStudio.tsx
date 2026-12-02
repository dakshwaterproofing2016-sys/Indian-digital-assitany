import React, { useEffect, useRef, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MapPin,
  Navigation,
  Search,
  Square,
  TrainFront,
  Volume2,
} from 'lucide-react';
import { LanguagePreference } from '../../types/aether';
import {
  haversineDistanceKm,
  isSafeHttpUrl,
  RAIL_ALARMS_KEY,
  type RailAlarmTarget,
} from '../../utils/dailySovereignHelpers';

interface RailYatraAlarmStudioProps {
  language: LanguagePreference;
  onError?: (msg: string | null) => void;
}

interface TrainStatusData {
  trainNumber: string;
  trainName: string;
  statusBadge: string;
  statusSummary: string;
  stations: Array<{ name: string; time: string; note?: string }>;
  webSources: Array<{ title: string; uri: string }>;
}

const MAJOR_STATION_PRESETS: Array<{ name: string; lat: number; lon: number }> = [
  { name: 'New Delhi (NDLS)', lat: 28.642, lon: 77.22 },
  { name: 'Patna Jn (PNBE)', lat: 25.603, lon: 85.137 },
  { name: 'Mumbai CSMT', lat: 18.94, lon: 72.835 },
  { name: 'Howrah Jn (HWH)', lat: 22.583, lon: 88.342 },
  { name: 'KSR Bengaluru (SBC)', lat: 12.978, lon: 77.571 },
  { name: 'Chennai Central (MAS)', lat: 13.082, lon: 80.275 },
  { name: 'Varanasi Jn (BSB)', lat: 25.326, lon: 82.986 },
];

const QUICK_TRAINS = ['12302 Howrah Rajdhani', '22436 Varanasi Vande Bharat', '12951 Mumbai Rajdhani'];

function readSavedAlarm(): RailAlarmTarget | null {
  try {
    const raw = localStorage.getItem(RAIL_ALARMS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RailAlarmTarget;
    return parsed && typeof parsed.lat === 'number' && typeof parsed.lon === 'number' ? parsed : null;
  } catch {
    return null;
  }
}

export const RailYatraAlarmStudio: React.FC<RailYatraAlarmStudioProps> = ({
  language,
  onError,
}) => {
  const [subTab, setSubTab] = useState<'status' | 'alarm'>('status');

  // Train Running Status state
  const [trainQuery, setTrainQuery] = useState('12302');
  const [loadingTrain, setLoadingTrain] = useState(false);
  const [trainData, setTrainData] = useState<TrainStatusData | null>(null);

  // GPS Wake-up Alarm state
  const [stationSearch, setStationSearch] = useState('');
  const [searchingStations, setSearchingStations] = useState(false);
  const [stationChoices, setStationChoices] = useState<Array<{ name: string; lat: number; lon: number }>>([]);
  const [selectedStation, setSelectedStation] = useState<{ name: string; lat: number; lon: number }>(() => {
    const saved = readSavedAlarm();
    return saved
      ? { name: saved.stationName, lat: saved.lat, lon: saved.lon }
      : MAJOR_STATION_PRESETS[1];
  });
  const [radiusKm, setRadiusKm] = useState<number>(() => readSavedAlarm()?.radiusKm || 10);
  const [watchingGps, setWatchingGps] = useState(false);
  const [currentDistanceKm, setCurrentDistanceKm] = useState<number | null>(null);
  const [alarmTriggered, setAlarmTriggered] = useState(false);
  const [gpsStatusMsg, setGpsStatusMsg] = useState<string | null>(null);

  const watchIdRef = useRef<number | null>(null);
  const alarmTriggeredRef = useRef(false);

  const playWakeUpAlarm = (stationLabel: string) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const now = ctx.currentTime;
        const freqs = [659.25, 880, 659.25, 880, 1046.5];
        freqs.forEach((f, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(f, now + idx * 0.22);
          gain.gain.setValueAtTime(0.01, now + idx * 0.22);
          gain.gain.exponentialRampToValueAtTime(0.2, now + idx * 0.22 + 0.05);
          gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.22 + 0.2);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + idx * 0.22);
          osc.stop(now + idx * 0.22 + 0.21);
        });
        window.setTimeout(() => void ctx.close().catch(() => {}), 1800);
      }
    } catch {
      // ignore audio context blocks
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(
        `Uth jaiye! Aapka destination station ${stationLabel} aa raha hai. Apna saaman taiyar rakhein!`
      );
      utter.lang = 'hi-IN';
      utter.rate = 0.98;
      window.speechSynthesis.speak(utter);
    }
  };

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const lookupTrain = async (overrideQuery?: string) => {
    const q = (overrideQuery ?? trainQuery).trim();
    if (!q) return;
    setTrainQuery(q);
    setLoadingTrain(true);
    onError?.(null);
    try {
      const res = await fetch('/api/travel/train-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trainQuery: q, language }),
      });
      const data = (await res.json()) as TrainStatusData & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Train status lookup failed.');
      setTrainData(data);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Train lookup failed.');
    } finally {
      setLoadingTrain(false);
    }
  };

  const searchStationCoords = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stationSearch.trim()) return;
    setSearchingStations(true);
    onError?.(null);
    try {
      const res = await fetch('/api/travel/geocode-station', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: stationSearch.trim() }),
      });
      const data = (await res.json()) as {
        results?: Array<{ name: string; lat: number; lon: number }>;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Station lookup failed.');
      setStationChoices(Array.isArray(data.results) ? data.results : []);
      if (!data.results?.length) {
        setGpsStatusMsg('Koi station coordinates nahi mile — shehar ka naam ya preset chunein.');
      }
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Geocoding failed.');
    } finally {
      setSearchingStations(false);
    }
  };

  const persistAlarmState = (active: boolean, target = selectedStation, rad = radiusKm) => {
    try {
      const rec: RailAlarmTarget = {
        stationName: target.name,
        lat: target.lat,
        lon: target.lon,
        radiusKm: rad,
        active,
        updatedAt: Date.now(),
      };
      localStorage.setItem(RAIL_ALARMS_KEY, JSON.stringify(rec));
    } catch {
      // ignore
    }
  };

  const stopGpsWatch = () => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setWatchingGps(false);
    setAlarmTriggered(false);
    alarmTriggeredRef.current = false;
    persistAlarmState(false);
    setGpsStatusMsg('GPS Wake-Up Watch stopped.');
  };

  const startGpsWatch = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      onError?.('Is device par Geolocation GPS उपलब्ध nahi hai.');
      return;
    }
    onError?.(null);
    setAlarmTriggered(false);
    alarmTriggeredRef.current = false;
    setWatchingGps(true);
    persistAlarmState(true);
    setGpsStatusMsg(`${selectedStation.name} (${radiusKm} km radius) monitor ho raha hai...`);

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const dist = haversineDistanceKm(
          pos.coords.latitude,
          pos.coords.longitude,
          selectedStation.lat,
          selectedStation.lon
        );
        setCurrentDistanceKm(dist);
        setGpsStatusMsg(`${selectedStation.name} se abhi aap ${dist} km door hain.`);
        if (dist <= radiusKm && !alarmTriggeredRef.current) {
          alarmTriggeredRef.current = true;
          setAlarmTriggered(true);
          playWakeUpAlarm(selectedStation.name);
        }
      },
      (err) => {
        setGpsStatusMsg(`GPS warning: ${err.message}`);
      },
      { enableHighAccuracy: true, maximumAge: 15000, timeout: 15000 }
    );
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl india-cosmic-card bg-white/95 dark:bg-[#071536]/90 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <TrainFront className="w-5 h-5 text-cyan-500" />
              <span>Rail Yatra &amp; Station Wake-Up Alarm</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-sky-200/75 mt-0.5">
              Live Train Running Status dekhein aur raat ke safar me station aane se pehle GPS alarm lagayein.
            </p>
          </div>

          <div className="flex gap-1.5 bg-slate-100 dark:bg-slate-900 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setSubTab('status')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                subTab === 'status'
                  ? 'india-glow-cta text-white'
                  : 'text-slate-600 dark:text-sky-200/80'
              }`}
            >
              Live Train Status
            </button>
            <button
              type="button"
              onClick={() => setSubTab('alarm')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                subTab === 'alarm'
                  ? 'india-glow-cta text-white'
                  : 'text-slate-600 dark:text-sky-200/80'
              }`}
            >
              <BellRing className="w-3.5 h-3.5" />
              <span>GPS Station Alarm</span>
            </button>
          </div>
        </div>

        {subTab === 'status' ? (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void lookupTrain();
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <input
                type="text"
                value={trainQuery}
                onChange={(e) => setTrainQuery(e.target.value)}
                placeholder="Train number ya naam (e.g. 12302 Rajdhani)"
                className="flex-1 h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-xs sm:text-sm text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={loadingTrain || !trainQuery.trim()}
                className="h-11 px-5 rounded-xl india-glow-cta text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-55"
              >
                {loadingTrain ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                <span>Check Status</span>
              </button>
            </form>

            <div className="flex flex-wrap gap-2">
              {QUICK_TRAINS.map((qt) => (
                <button
                  key={qt}
                  type="button"
                  onClick={() => void lookupTrain(qt)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-sky-100 hover:border-cyan-400"
                >
                  {qt}
                </button>
              ))}
            </div>

            {trainData && (
              <div className="border-t border-slate-200/80 dark:border-slate-800/80 pt-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                      {trainData.trainNumber} · {trainData.trainName}
                    </div>
                    <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
                      {trainData.statusBadge}
                    </div>
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                  {trainData.statusSummary}
                </p>

                {trainData.stations?.length > 0 && (
                  <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                    {trainData.stations.map((st, idx) => (
                      <div key={`${st.name}-${idx}`} className="py-2 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <span className="font-semibold text-slate-900 dark:text-white">{st.name}</span>
                          {st.note && <span className="text-slate-500 dark:text-slate-400"> · {st.note}</span>}
                        </div>
                        <span className="font-mono font-semibold text-cyan-600 dark:text-cyan-400 tabular-nums shrink-0">
                          {st.time}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {trainData.webSources?.length > 0 && (
                  <div className="flex flex-wrap gap-3 pt-1">
                    {trainData.webSources
                      .filter((s) => isSafeHttpUrl(s.uri))
                      .slice(0, 4)
                      .map((src, i) => (
                        <a
                          key={i}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] text-blue-600 dark:text-cyan-400 hover:underline inline-flex items-center gap-1"
                        >
                          <span>{src.title}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <form onSubmit={searchStationCoords} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={stationSearch}
                onChange={(e) => setStationSearch(e.target.value)}
                placeholder="Destination station ya city khojein (e.g. Kanpur, Jaipur, Surat)"
                className="flex-1 h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-xs sm:text-sm text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={searchingStations || !stationSearch.trim()}
                className="h-11 px-4 rounded-xl bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                {searchingStations ? <Loader2 className="w-4 h-4 animate-spin" /> : <MapPin className="w-4 h-4" />}
                <span>Find Station</span>
              </button>
            </form>

            {stationChoices.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {stationChoices.map((st, idx) => (
                  <button
                    key={`${st.name}-${idx}`}
                    type="button"
                    onClick={() => {
                      setSelectedStation(st);
                      setStationChoices([]);
                      persistAlarmState(watchingGps, st, radiusKm);
                    }}
                    className="rounded-lg border border-cyan-500/50 bg-cyan-50 dark:bg-cyan-950/40 px-3 py-1.5 text-xs font-semibold text-cyan-800 dark:text-cyan-200"
                  >
                    Select: {st.name}
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {MAJOR_STATION_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => {
                    setSelectedStation(preset);
                    persistAlarmState(watchingGps, preset, radiusKm);
                  }}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-medium border transition-colors ${
                    selectedStation.name === preset.name
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-sky-100'
                  }`}
                >
                  {preset.name}
                </button>
              ))}
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#050F28]/80 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs text-slate-500 dark:text-sky-200/70">Target Station</div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    {selectedStation.name}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-slate-600 dark:text-sky-200/80">Jagao Radius:</span>
                  {[5, 10, 20].map((km) => (
                    <button
                      key={km}
                      type="button"
                      onClick={() => {
                        setRadiusKm(km);
                        persistAlarmState(watchingGps, selectedStation, km);
                      }}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold tabular-nums ${
                        radiusKm === km
                          ? 'bg-blue-600 text-white'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {km} km
                    </button>
                  ))}
                </div>
              </div>

              {currentDistanceKm !== null && (
                <div className="text-xs font-semibold text-cyan-600 dark:text-cyan-400 tabular-nums">
                  Current GPS Distance: {currentDistanceKm} km remaining
                </div>
              )}

              {gpsStatusMsg && (
                <div className="text-xs text-slate-600 dark:text-slate-300">{gpsStatusMsg}</div>
              )}

              {alarmTriggered && (
                <div className="rounded-xl border border-emerald-500/60 bg-emerald-50 dark:bg-emerald-950/40 p-3 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Station {selectedStation.name} {radiusKm} km ke andar aa gaya! Uth jaiye!</span>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {watchingGps ? (
                  <button
                    type="button"
                    onClick={stopGpsWatch}
                    className="h-11 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>Stop GPS Watch</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startGpsWatch}
                    className="h-11 px-5 rounded-xl india-glow-cta text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Navigation className="w-4 h-4" />
                    <span>Start Live GPS Watch</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => playWakeUpAlarm(selectedStation.name)}
                  className="h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-sky-100 hover:bg-white dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>Test Alarm Sound</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
