import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  CalendarClock,
  Check,
  CloudSun,
  ExternalLink,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Square,
  Trophy,
  Volume2,
  X,
} from 'lucide-react';
import { LanguagePreference } from '../../types/aether';
import type { SuiteAppId } from '../GoogleAppsSuiteView';
import {
  computeDaysUntilDate,
  isSafeHttpUrl,
  readExpiryVaultItems,
  readPinnedTrackers,
  writePinnedTrackers,
  type PinnedTrackersState,
} from '../../utils/dailySovereignHelpers';
import { readReminders } from '../../utils/remindersEngine';
import { createUniversalShareLink } from '../../utils/universalLinkClient';

interface MeraDinDailyHubProps {
  language: LanguagePreference;
  savedCity?: string;
  onLaunchAppUrl?: (url: string) => void;
  onOpenFeature?: (appId: SuiteAppId) => void;
  onError?: (msg: string | null) => void;
}

interface DailyBriefResponse {
  weather: {
    city: string;
    tempC: number;
    windKmh: number;
    condition: string;
  } | null;
  spokenScript: string;
  ratesSummary: string;
  headlines: Array<{ title: string; category: string; uri?: string }>;
  webSources: Array<{ title: string; uri: string }>;
}

interface TrackerResponse {
  cricketCards: Array<{
    team: string;
    statusLabel: string;
    headline: string;
    detail: string;
    uri?: string;
  }>;
  examCards: Array<{
    exam: string;
    statusLabel: string;
    headline: string;
    detail: string;
    uri?: string;
  }>;
  webSources: Array<{ title: string; uri: string }>;
}

function readKhataPersonalStats(): { dueCount: number; dueTotal: number } {
  try {
    const raw = localStorage.getItem('india_khata_customers_v1');
    if (!raw) return { dueCount: 0, dueTotal: 0 };
    const list = JSON.parse(raw) as Array<{ balanceDue?: number }>;
    if (!Array.isArray(list)) return { dueCount: 0, dueTotal: 0 };
    const dues = list.filter((c) => Number(c?.balanceDue) > 0);
    return {
      dueCount: dues.length,
      dueTotal: dues.reduce((acc, c) => acc + Math.max(0, Number(c.balanceDue) || 0), 0),
    };
  } catch {
    return { dueCount: 0, dueTotal: 0 };
  }
}

export const MeraDinDailyHub: React.FC<MeraDinDailyHubProps> = ({
  language,
  savedCity = 'Patna',
  onLaunchAppUrl,
  onOpenFeature,
  onError,
}) => {
  const [city, setCity] = useState(savedCity || 'Patna');
  const [brief, setBrief] = useState<DailyBriefResponse | null>(null);
  const [loadingBrief, setLoadingBrief] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [sharingBrief, setSharingBrief] = useState(false);

  const [trackers, setTrackers] = useState<PinnedTrackersState>(() => readPinnedTrackers());
  const [newTeam, setNewTeam] = useState('');
  const [newExam, setNewExam] = useState('');
  const [trackerData, setTrackerData] = useState<TrackerResponse | null>(null);
  const [loadingTrackers, setLoadingTrackers] = useState(false);

  const personalCounts = useMemo(() => {
    const khata = readKhataPersonalStats();
    const reminders = readReminders().filter((r) => !r.completed);
    const expirySoon = readExpiryVaultItems().filter((it) => computeDaysUntilDate(it.expiryDate) <= 7);
    return {
      khataCount: khata.dueCount,
      khataTotal: khata.dueTotal,
      remindersCount: reminders.length,
      expirySoonCount: expirySoon.length,
    };
  }, [brief, trackerData]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const stopSpeech = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  };

  const speakBrief = (scriptText?: string) => {
    const textToSpeak = (scriptText || brief?.spokenScript || '').trim();
    if (!textToSpeak) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onError?.('Is browser mein Speech Synthesis support nahi hai.');
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(textToSpeak);
    utter.lang = language === 'en' ? 'en-IN' : 'hi-IN';
    utter.rate = 1.02;
    utter.onstart = () => setSpeaking(true);
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const generateBrief = async (autoPlay = false) => {
    setLoadingBrief(true);
    onError?.(null);
    try {
      const res = await fetch('/api/daily/brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          city: city.trim() || 'Patna',
          language,
          pendingKhataTotal: personalCounts.khataTotal,
          pendingKhataCount: personalCounts.khataCount,
          dueRemindersCount: personalCounts.remindersCount,
          expiringVaultCount: personalCounts.expirySoonCount,
        }),
      });
      const data = (await res.json()) as DailyBriefResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Morning briefing fetch failed.');
      }
      setBrief(data);
      if (autoPlay && data.spokenScript) {
        speakBrief(data.spokenScript);
      }
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Morning brief error.');
    } finally {
      setLoadingBrief(false);
    }
  };

  const refreshTrackers = async (overrideState?: PinnedTrackersState) => {
    const active = overrideState || trackers;
    setLoadingTrackers(true);
    onError?.(null);
    try {
      const res = await fetch('/api/daily/trackers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cricketTeams: active.cricketTeams,
          exams: active.exams,
          language,
        }),
      });
      const data = (await res.json()) as TrackerResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Live tracker refresh failed.');
      }
      setTrackerData(data);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Tracker refresh failed.');
    } finally {
      setLoadingTrackers(false);
    }
  };

  useEffect(() => {
    void generateBrief(false);
    void refreshTrackers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleShareBrief = async () => {
    if (!brief) return;
    setSharingBrief(true);
    try {
      const summaryBody = [
        `Mera Din Briefing (${brief.weather?.city || city})`,
        brief.weather ? `Weather: ${brief.weather.tempC}°C · ${brief.weather.condition}` : '',
        `Rates: ${brief.ratesSummary}`,
        '',
        brief.spokenScript,
        '',
        ...(brief.headlines || []).map((h, i) => `${i + 1}. [${h.category}] ${h.title}`),
      ]
        .filter(Boolean)
        .join('\n');
      const { shareUrl } = await createUniversalShareLink({
        kind: 'note',
        title: `Mera Din Brief · ${brief.weather?.city || city}`,
        description: '60-Second Daily Morning Brief from INDIA',
        payload: { text: summaryBody },
      });
      await navigator.clipboard?.writeText(shareUrl).catch(() => {});
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 1800);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Could not create share link.');
    } finally {
      setSharingBrief(false);
    }
  };

  const addCricketTeam = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTeam.trim();
    if (!clean) return;
    if (trackers.cricketTeams.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setNewTeam('');
      return;
    }
    const next: PinnedTrackersState = {
      ...trackers,
      cricketTeams: [...trackers.cricketTeams, clean].slice(0, 4),
    };
    setTrackers(next);
    writePinnedTrackers(next);
    setNewTeam('');
  };

  const removeCricketTeam = (team: string) => {
    const next: PinnedTrackersState = {
      ...trackers,
      cricketTeams: trackers.cricketTeams.filter((t) => t !== team),
    };
    setTrackers(next);
    writePinnedTrackers(next);
  };

  const addExam = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newExam.trim();
    if (!clean) return;
    if (trackers.exams.some((ex) => ex.toLowerCase() === clean.toLowerCase())) {
      setNewExam('');
      return;
    }
    const next: PinnedTrackersState = {
      ...trackers,
      exams: [...trackers.exams, clean].slice(0, 5),
    };
    setTrackers(next);
    writePinnedTrackers(next);
    setNewExam('');
  };

  const removeExam = (exam: string) => {
    const next: PinnedTrackersState = {
      ...trackers,
      exams: trackers.exams.filter((ex) => ex !== exam),
    };
    setTrackers(next);
    writePinnedTrackers(next);
  };

  return (
    <div className="space-y-5">
      {/* Top Personal Habit Summary Bar */}
      <section className="rounded-2xl india-cosmic-card bg-white/95 dark:bg-[#071536]/90 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-cyan-500" />
              <span>Mera Din · 60-Second Morning Brief</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-sky-200/75 mt-0.5">
              Aaj ka mausam, Gold/Petrol bhav, top news aur aapke khata-reminders — ek tap me sunein.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="City (e.g. Patna)"
              className="h-11 w-32 sm:w-40 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={() => void generateBrief(false)}
              disabled={loadingBrief}
              className="h-11 px-4 rounded-xl india-glow-cta text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              {loadingBrief ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              <span>Refresh Brief</span>
            </button>
          </div>
        </div>

        {/* Unboxed Personal Snapshot Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 border-t border-slate-200/80 dark:border-slate-800/80">
          <button
            type="button"
            onClick={() => onOpenFeature?.('khatabook')}
            className="text-left py-2 px-1 hover:opacity-80 transition-opacity"
          >
            <div className="text-[11px] font-medium text-slate-500 dark:text-sky-200/70">Dukaan Vasooli</div>
            <div className="text-sm sm:text-base font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
              ₹{personalCounts.khataTotal.toLocaleString('en-IN')} · {personalCounts.khataCount} log
            </div>
          </button>

          <button
            type="button"
            onClick={() => onOpenFeature?.('expiry_vault')}
            className="text-left py-2 px-1 hover:opacity-80 transition-opacity"
          >
            <div className="text-[11px] font-medium text-slate-500 dark:text-sky-200/70">7-Day Expiries</div>
            <div className="text-sm sm:text-base font-bold text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">
              {personalCounts.expirySoonCount} alert(s)
            </div>
          </button>

          <button
            type="button"
            onClick={() => onOpenFeature?.('rail_yatra')}
            className="text-left py-2 px-1 hover:opacity-80 transition-opacity"
          >
            <div className="text-[11px] font-medium text-slate-500 dark:text-sky-200/70">Rail Yatra Alarm</div>
            <div className="text-sm sm:text-base font-bold text-sky-600 dark:text-cyan-400 mt-0.5 inline-flex items-center gap-1">
              <span>Live GPS Watch</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </div>
          </button>

          <div className="py-2 px-1">
            <div className="text-[11px] font-medium text-slate-500 dark:text-sky-200/70">Active Reminders</div>
            <div className="text-sm sm:text-base font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5 inline-flex items-center gap-1.5">
              <CalendarClock className="w-4 h-4" />
              <span>{personalCounts.remindersCount} pending</span>
            </div>
          </div>
        </div>

        {/* Spoken Script + Controls */}
        {loadingBrief && !brief ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-sky-200/75">
            <Loader2 className="w-4 h-4 animate-spin text-cyan-500" />
            <span>Aaj ka live morning brief taiyar ho raha hai...</span>
          </div>
        ) : brief ? (
          <div className="space-y-4 border-t border-slate-200/80 dark:border-slate-800/80 pt-4">
            {/* Weather + Rates Metadata Line */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 text-slate-700 dark:text-sky-100">
                {brief.weather && (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-sky-700 dark:text-cyan-300">
                    <CloudSun className="w-4 h-4" />
                    <span>
                      {brief.weather.city}: {brief.weather.tempC}°C · {brief.weather.condition}
                    </span>
                  </span>
                )}
                <span className="text-slate-400">·</span>
                <span className="text-slate-600 dark:text-sky-200/80">{brief.ratesSummary}</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => (speaking ? stopSpeech() : speakBrief())}
                  className={`h-11 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    speaking
                      ? 'bg-rose-600 hover:bg-rose-700 text-white'
                      : 'bg-blue-600 hover:bg-blue-700 text-white'
                  }`}
                >
                  {speaking ? <Square className="w-3.5 h-3.5" /> : <Volume2 className="w-4 h-4" />}
                  <span>{speaking ? 'Stop Audio' : 'Sunao (60s Audio)'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleShareBrief()}
                  disabled={sharingBrief}
                  className="h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-sky-100 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                >
                  {shareCopied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Link2 className="w-3.5 h-3.5" />}
                  <span>{shareCopied ? 'Link Copied' : 'Share Link'}</span>
                </button>
              </div>
            </div>

            <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-100 bg-slate-50/90 dark:bg-[#050F28]/80 rounded-xl p-3.5 border border-slate-200/70 dark:border-slate-800">
              {brief.spokenScript}
            </p>

            {brief.headlines?.length > 0 && (
              <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                {brief.headlines.slice(0, 3).map((item, idx) => (
                  <div key={`${item.title}-${idx}`} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-cyan-600 dark:text-cyan-400">
                        {item.category}
                      </span>
                      <div className="text-xs sm:text-sm font-medium text-slate-900 dark:text-white mt-0.5">
                        {item.title}
                      </div>
                    </div>
                    {isSafeHttpUrl(item.uri) && (
                      <div className="flex items-center gap-2 shrink-0">
                        {onLaunchAppUrl && (
                          <button
                            type="button"
                            onClick={() => onLaunchAppUrl(item.uri!)}
                            className="text-xs font-semibold text-blue-600 dark:text-cyan-400 hover:underline whitespace-nowrap"
                          >
                            Open inside INDIA
                          </button>
                        )}
                        <a
                          href={item.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1.5"
                          aria-label="Open external news source"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </section>

      {/* Pinned Live Cricket & Sarkari Exam / Result Trackers */}
      <section className="rounded-2xl india-cosmic-card bg-white/95 dark:bg-[#071536]/90 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-500" />
              <span>Pinned Cricket &amp; Sarkari Exam / Result Trackers</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-sky-200/75 mt-0.5">
              Apni favorite teams aur exams pin karein — bina 4 alag apps khole live update dekhein.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refreshTrackers()}
            disabled={loadingTrackers}
            className="h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-sky-100 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
          >
            {loadingTrackers ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            <span>Refresh Live</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Cricket Column */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                Cricket Teams ({trackers.cricketTeams.length}/4)
              </span>
            </div>
            <form onSubmit={addCricketTeam} className="flex gap-2">
              <input
                type="text"
                value={newTeam}
                onChange={(e) => setNewTeam(e.target.value)}
                placeholder="Add team (e.g. RCB, Mumbai Indians)"
                className="flex-1 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={!newTeam.trim()}
                className="h-10 px-3 rounded-xl bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Pin</span>
              </button>
            </form>
            <div className="flex flex-wrap gap-1.5">
              {trackers.cricketTeams.map((team) => (
                <button
                  key={team}
                  type="button"
                  onClick={() => removeCricketTeam(team)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-sky-100 hover:border-rose-400"
                  title="Remove pinned team"
                >
                  <span>{team}</span>
                  <X className="w-3 h-3 text-slate-400" />
                </button>
              ))}
            </div>

            <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
              {(trackerData?.cricketCards || []).map((c, idx) => (
                <div key={`${c.team}-${idx}`} className="py-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {c.team} · <span className="text-emerald-600 dark:text-emerald-400">{c.statusLabel}</span>
                    </span>
                    {isSafeHttpUrl(c.uri) && (
                      <a
                        href={c.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-medium text-blue-600 dark:text-cyan-400 hover:underline inline-flex items-center gap-1"
                      >
                        <span>Source</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <div className="text-xs font-semibold text-slate-800 dark:text-sky-100">{c.headline}</div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{c.detail}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Sarkari Exams Column */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wide text-blue-600 dark:text-cyan-400 inline-flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5" />
                <span>Sarkari &amp; Board Exams ({trackers.exams.length}/5)</span>
              </span>
            </div>
            <form onSubmit={addExam} className="flex gap-2">
              <input
                type="text"
                value={newExam}
                onChange={(e) => setNewExam(e.target.value)}
                placeholder="Add exam (e.g. UPSC Prelims, NEET, BPSC)"
                className="flex-1 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={!newExam.trim()}
                className="h-10 px-3 rounded-xl bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Pin</span>
              </button>
            </form>
            <div className="flex flex-wrap gap-1.5">
              {trackers.exams.map((exam) => (
                <button
                  key={exam}
                  type="button"
                  onClick={() => removeExam(exam)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-sky-100 hover:border-rose-400"
                  title="Remove pinned exam"
                >
                  <span>{exam}</span>
                  <X className="w-3 h-3 text-slate-400" />
                </button>
              ))}
            </div>

            <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
              {(trackerData?.examCards || []).map((ex, idx) => (
                <div key={`${ex.exam}-${idx}`} className="py-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {ex.exam} · <span className="text-amber-600 dark:text-amber-400">{ex.statusLabel}</span>
                    </span>
                    {isSafeHttpUrl(ex.uri) && (
                      <a
                        href={ex.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-medium text-blue-600 dark:text-cyan-400 hover:underline inline-flex items-center gap-1"
                      >
                        <span>Official/News</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <div className="text-xs font-semibold text-slate-800 dark:text-sky-100">{ex.headline}</div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{ex.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800/70 text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          <span>Live web grounding se verified — result verify karne ke liye hamesha official portal source link check karein.</span>
        </div>
      </section>
    </div>
  );
};
