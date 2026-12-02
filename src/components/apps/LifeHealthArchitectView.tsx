import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bluetooth,
  CalendarPlus,
  Check,
  Clock,
  Droplets,
  Footprints,
  HeartPulse,
  Loader2,
  Moon,
  Plus,
  Sparkles,
  Upload,
  Wind,
} from 'lucide-react';
import {
  CalendarEventItem,
  DialectTone,
  HealthWellnessLog,
  LanguagePreference,
  LocalTaskItem,
  ProactiveAdviceItem,
} from '../../types/aether';
import {
  addEventToIndiaCalendar,
  addTaskToIndiaTasks,
  buildProactiveAdvice,
  connectBluetoothSmartwatch,
  parseWearableExportText,
  readPendingIndiaTasks,
  readTodayCalendarEvents,
  safeReadHealthLog,
  safeWriteHealthLog,
} from '../../utils/healthArchitectEngine';
import { resilientJsonFetch } from '../../utils/resilientFetch';

interface DailyHistoryPoint {
  date: string;
  label: string;
  steps: number;
  water: number;
}

const HEALTH_HISTORY_KEY = 'india_health_history_v1';

function readStoredHealthHistory(): Record<string, { steps: number; water: number }> {
  const stored: Record<string, { steps: number; water: number }> = {};
  try {
    const raw = window.localStorage.getItem(HEALTH_HISTORY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        Object.assign(stored, parsed);
      }
    }
  } catch {
    // ignore
  }
  return stored;
}

function buildSevenDayHistory(todaySteps: number, todayWater: number): DailyHistoryPoint[] {
  const stored = readStoredHealthHistory();
  const todayKey = new Date().toISOString().slice(0, 10);
  stored[todayKey] = { steps: todaySteps, water: todayWater };

  const days: DailyHistoryPoint[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(Date.now() - offset * 86400000);
    const key = d.toISOString().slice(0, 10);
    const pt = stored[key] || { steps: 0, water: 0 };
    days.push({
      date: key,
      label: d.toLocaleDateString('en-IN', { weekday: 'short' }),
      steps: pt.steps || 0,
      water: pt.water || 0,
    });
  }
  return days;
}

interface LifeHealthArchitectViewProps {
  language: LanguagePreference;
  dialectTone?: DialectTone;
  onError: (msg: string | null) => void;
}

export const LifeHealthArchitectView: React.FC<LifeHealthArchitectViewProps> = ({
  language,
  dialectTone = 'dost',
  onError,
}) => {
  const [log, setLog] = useState<HealthWellnessLog>(() => safeReadHealthLog());
  const [todayEvents, setTodayEvents] = useState<CalendarEventItem[]>(() => readTodayCalendarEvents());
  const [pendingTasks, setPendingTasks] = useState<LocalTaskItem[]>(() => readPendingIndiaTasks());
  const [btStatus, setBtStatus] = useState<string | null>(null);
  const [btConnecting, setBtConnecting] = useState(false);
  const [wearableText, setWearableText] = useState('');
  const [showImport, setShowImport] = useState(false);

  // Guided 4-7-8 Breathing Timer
  const [breathOpen, setBreathOpen] = useState(false);
  const [breathSec, setBreathSec] = useState(0);

  // AI Coach personalized nudges
  const [aiCoachLoading, setAiCoachLoading] = useState(false);
  const [aiCoachData, setAiCoachData] = useState<{
    headline: string;
    nudges: Array<{ title: string; advice: string; category: string }>;
    suggestedBlockTitle: string;
    suggestedBlockTime: string;
  } | null>(null);
  const [actionToast, setActionToast] = useState<string | null>(null);

  useEffect(() => {
    safeWriteHealthLog(log);
    try {
      const stored = readStoredHealthHistory();
      const todayKey = new Date().toISOString().slice(0, 10);
      stored[todayKey] = { steps: log.steps, water: log.waterGlasses };
      window.localStorage.setItem(HEALTH_HISTORY_KEY, JSON.stringify(stored));
    } catch {
      // ignore
    }
  }, [log]);

  useEffect(() => {
    if (!breathOpen) {
      setBreathSec(0);
      return;
    }
    const timer = window.setInterval(() => {
      setBreathSec((s) => (s + 1) % 19);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [breathOpen]);

  const breathPhase = useMemo(() => {
    if (breathSec < 4) return `Inhale gently (${4 - breathSec}s)`;
    if (breathSec < 11) return `Hold breath (${11 - breathSec}s)`;
    return `Slow exhale (${19 - breathSec}s)`;
  }, [breathSec]);

  const proactiveAdvice = useMemo(
    () => buildProactiveAdvice(log, todayEvents, pendingTasks),
    [log, todayEvents, pendingTasks]
  );

  const weeklyHistory = useMemo(
    () => buildSevenDayHistory(log.steps, log.waterGlasses),
    [log.steps, log.waterGlasses]
  );
  const maxWeeklySteps = Math.max(8000, ...weeklyHistory.map((d) => d.steps));

  const showToast = (msg: string) => {
    setActionToast(msg);
    setTimeout(() => setActionToast(null), 2400);
  };

  const handleConnectWatch = async () => {
    setBtConnecting(true);
    setBtStatus(null);
    onError(null);
    const res = await connectBluetoothSmartwatch((bpm, deviceName) => {
      setLog((prev) => ({
        ...prev,
        heartRateBpm: bpm,
        wearableDeviceName: deviceName,
        lastSyncedAt: Date.now(),
      }));
    });
    setBtConnecting(false);
    if (res.ok) {
      setBtStatus(`Connected live to ${res.deviceName}`);
    } else {
      setBtStatus(res.error || 'Could not pair smartwatch.');
    }
  };

  const handleImportWearable = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseWearableExportText(wearableText);
    if (!parsed) {
      onError('Could not recognize JSON or CSV wearable format. Try: {"steps": 7800, "heartRate": 74, "sleepHours": 7.5}');
      return;
    }
    onError(null);
    setLog((prev) => ({
      ...prev,
      ...parsed,
      steps: parsed.steps ?? prev.steps,
      heartRateBpm: parsed.heartRateBpm ?? prev.heartRateBpm,
      sleepHours: parsed.sleepHours ?? prev.sleepHours,
      waterGlasses: parsed.waterGlasses ?? prev.waterGlasses,
    }));
    setWearableText('');
    setShowImport(false);
    showToast('Wearable vitals synced into your daily profile');
  };

  const handleAdviceAction = (item: ProactiveAdviceItem) => {
    if (item.actionType === 'log_water') {
      setLog((p) => ({ ...p, waterGlasses: Math.min(16, p.waterGlasses + 1) }));
      showToast('+1 glass water logged');
    } else if (item.actionType === 'log_steps') {
      setLog((p) => ({ ...p, steps: p.steps + 1500 }));
      showToast('+1,500 steps added');
    } else if (item.actionType === 'start_breath') {
      setBreathOpen(true);
    } else if (item.actionType === 'add_calendar') {
      addEventToIndiaCalendar(item.title, item.suggestedTime || '18:00', 30, item.advice);
      setTodayEvents(readTodayCalendarEvents());
      showToast(`Added "${item.title}" to INDIA Calendar`);
    } else if (item.actionType === 'add_task') {
      addTaskToIndiaTasks(item.title, 'high');
      setPendingTasks(readPendingIndiaTasks());
      showToast('Added priority task to INDIA Tasks');
    }
  };

  const handleAskAiArchitect = async () => {
    setAiCoachLoading(true);
    onError(null);
    try {
      const res = await resilientJsonFetch<{
        headline: string;
        nudges: Array<{ title: string; advice: string; category: string }>;
        suggestedBlockTitle: string;
        suggestedBlockTime: string;
      }>('/api/health/architect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sleepHours: log.sleepHours,
          waterGlasses: log.waterGlasses,
          steps: log.steps,
          heartRateBpm: log.heartRateBpm,
          mood: log.mood,
          focusMins: log.focusMins,
          todayEvents: todayEvents.map((e) => ({ title: e.title, time: e.time })),
          pendingTasks: pendingTasks.map((t) => ({ title: t.title, priority: t.priority })),
          currentHour: new Date().getHours(),
          language,
          dialectTone,
        }),
      });
      setAiCoachData(res);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not fetch personalized architect briefing.');
    } finally {
      setAiCoachLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="space-y-0.5">
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            Proactive Life, Routine &amp; Health Architect
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Synced directly with your INDIA Calendar, Tasks, and Smartwatch / Wearable vitals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleConnectWatch()}
            disabled={btConnecting}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            {btConnecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bluetooth className="w-3.5 h-3.5 text-blue-600" />}
            <span>Sync Bluetooth Watch</span>
          </button>
          <button
            type="button"
            onClick={() => setShowImport((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import Watch CSV/JSON</span>
          </button>
          <button
            type="button"
            onClick={() => void handleAskAiArchitect()}
            disabled={aiCoachLoading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {aiCoachLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            <span>Generate AI Day Architect</span>
          </button>
        </div>
      </div>

      {btStatus && (
        <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/30 px-3.5 py-2 text-xs text-blue-700 dark:text-blue-300">
          {btStatus}
        </div>
      )}

      {actionToast && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 px-3.5 py-2 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
          <Check className="w-3.5 h-3.5" />
          <span>{actionToast}</span>
        </div>
      )}

      {showImport && (
        <form
          onSubmit={handleImportWearable}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5"
        >
          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Paste Wearable Export (JSON or CSV)
          </div>
          <textarea
            rows={2}
            value={wearableText}
            onChange={(e) => setWearableText(e.target.value)}
            placeholder='{"steps": 8240, "heartRate": 74, "sleepHours": 7.5} or steps,bpm,sleep\n8240,74,7.5'
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs font-mono text-slate-900 dark:text-white"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowImport(false)}
              className="rounded-lg px-3 py-1.5 text-xs text-slate-500"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 dark:bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white"
            >
              Sync Vitals
            </button>
          </div>
        </form>
      )}

      {/* Daily Vitals & Quick Controls Grid (tabular-nums enforced) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Water Intake</span>
            <Droplets className="w-4 h-4 text-sky-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {log.waterGlasses} <span className="text-sm font-normal text-slate-400">/ 8 glasses</span>
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setLog((p) => ({ ...p, waterGlasses: Math.max(0, p.waterGlasses - 1) }))}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
            >
              -1
            </button>
            <button
              type="button"
              onClick={() => setLog((p) => ({ ...p, waterGlasses: Math.min(16, p.waterGlasses + 1) }))}
              className="flex-1 h-8 rounded-lg bg-sky-600/10 text-sky-700 dark:text-sky-300 text-xs font-semibold hover:bg-sky-600/20"
            >
              +1 Glass
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Daily Steps</span>
            <Footprints className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {log.steps.toLocaleString('en-IN')}
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setLog((p) => ({ ...p, steps: p.steps + 1000 }))}
              className="flex-1 h-8 rounded-lg bg-emerald-600/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-600/20"
            >
              +1,000 Steps
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Heart Rate</span>
            <HeartPulse className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {log.heartRateBpm ?? '--'} <span className="text-sm font-normal text-slate-400">BPM</span>
          </div>
          <input
            type="number"
            min="40"
            max="200"
            value={log.heartRateBpm ?? ''}
            onChange={(e) =>
              setLog((p) => ({
                ...p,
                heartRateBpm: e.target.value ? Number(e.target.value) : null,
              }))
            }
            placeholder="Update BPM"
            className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-xs tabular-nums text-slate-900 dark:text-white"
          />
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Sleep &amp; Mood</span>
            <Moon className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {log.sleepHours}h <span className="text-xs font-medium capitalize text-indigo-600 dark:text-indigo-400">· {log.mood}</span>
          </div>
          <div className="flex gap-1.5">
            <input
              type="number"
              step="0.5"
              min="2"
              max="14"
              value={log.sleepHours}
              onChange={(e) =>
                setLog((p) => ({ ...p, sleepHours: Number(e.target.value) || 0 }))
              }
              aria-label="Sleep hours"
              className="w-16 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 text-xs tabular-nums"
            />
            <select
              value={log.mood}
              onChange={(e) =>
                setLog((p) => ({ ...p, mood: e.target.value as HealthWellnessLog['mood'] }))
              }
              className="flex-1 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 text-xs"
            >
              <option value="energized">Energized</option>
              <option value="balanced">Balanced</option>
              <option value="tired">Tired</option>
              <option value="stressed">Stressed</option>
            </select>
          </div>
        </div>
      </div>

      {/* 7-Day Weekly Vitals Progress Chart */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
              7-Day Steps &amp; Hydration Progress
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Daily Goal: 8,000 steps · 8 glasses water · 7.5h sleep
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] tabular-nums">
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
              Steps: {Math.min(100, Math.round((log.steps / 8000) * 100))}%
            </span>
            <span className="text-sky-600 dark:text-sky-400 font-semibold">
              Water: {Math.min(100, Math.round((log.waterGlasses / 8) * 100))}%
            </span>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-2 items-end h-28 pt-2">
          {weeklyHistory.map((day, idx) => {
            const stepPct = Math.max(4, Math.round((day.steps / maxWeeklySteps) * 100));
            const waterPct = Math.min(100, Math.round((day.water / 8) * 100));
            const isToday = idx === weeklyHistory.length - 1;
            return (
              <div key={day.date} className="flex flex-col items-center gap-1 h-full justify-end">
                <div className="w-full max-w-[34px] flex items-end justify-center gap-1 flex-1">
                  <div
                    className={`w-3 rounded-t-md transition-all ${
                      isToday ? 'bg-emerald-500' : 'bg-emerald-500/45'
                    }`}
                    style={{ height: `${stepPct}%` }}
                    title={`${day.label}: ${day.steps.toLocaleString('en-IN')} steps`}
                  />
                  <div
                    className={`w-2 rounded-t-md transition-all ${
                      isToday ? 'bg-sky-500' : 'bg-sky-500/45'
                    }`}
                    style={{ height: `${Math.max(4, waterPct)}%` }}
                    title={`${day.label}: ${day.water} glasses`}
                  />
                </div>
                <span
                  className={`text-[10px] font-medium ${
                    isToday ? 'text-slate-900 dark:text-white font-bold' : 'text-slate-500'
                  }`}
                >
                  {isToday ? 'Today' : day.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Split: Proactive Auto-Advice + Calendar & Tasks Sync */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-blue-600" />
              <span>Proactive Advice (Generated Automatically)</span>
            </h3>
            <button
              type="button"
              onClick={() => setBreathOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Wind className="w-3.5 h-3.5 text-teal-600" />
              <span>{breathOpen ? 'Hide 4-7-8 Breath' : '2-Min Calm Breath'}</span>
            </button>
          </div>

          {breathOpen && (
            <div className="rounded-2xl border border-teal-200 dark:border-teal-900/60 bg-teal-50/70 dark:bg-teal-950/30 p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-teal-800 dark:text-teal-300">
                  4-7-8 Parasympathetic Calm Cycle
                </div>
                <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                  {breathPhase}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBreathOpen(false)}
                className="rounded-lg border border-teal-300 dark:border-teal-800 px-3 py-1.5 text-xs font-medium text-teal-800 dark:text-teal-200"
              >
                Done
              </button>
            </div>
          )}

          <div className="space-y-3">
            {proactiveAdvice.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="capitalize font-medium text-blue-600 dark:text-blue-400">
                      {item.category}
                    </span>
                    <span className="mx-1.5">·</span>
                    <span className="capitalize">{item.urgency}</span>
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {item.title}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {item.advice}
                  </p>
                </div>
                {item.actionLabel && (
                  <button
                    type="button"
                    onClick={() => handleAdviceAction(item)}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-blue-600 hover:text-white hover:border-blue-600 transition-colors whitespace-nowrap shrink-0"
                  >
                    {item.actionLabel}
                  </button>
                )}
              </div>
            ))}
          </div>

          {aiCoachData && (
            <div className="rounded-2xl border border-blue-200 dark:border-blue-900/60 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {aiCoachData.headline}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    addEventToIndiaCalendar(
                      aiCoachData.suggestedBlockTitle,
                      aiCoachData.suggestedBlockTime,
                      45
                    );
                    setTodayEvents(readTodayCalendarEvents());
                    showToast(`Scheduled "${aiCoachData.suggestedBlockTitle}" at ${aiCoachData.suggestedBlockTime}`);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0"
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                  <span>Add {aiCoachData.suggestedBlockTime} Block</span>
                </button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {aiCoachData.nudges.map((n, idx) => (
                  <div key={idx} className="py-2.5 text-xs space-y-0.5">
                    <div className="font-semibold text-slate-900 dark:text-white">{n.title}</div>
                    <p className="text-slate-600 dark:text-slate-400">{n.advice}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Live Synced Calendar & Pending Tasks */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-blue-600" />
                <span>Today’s Synced Calendar ({todayEvents.length})</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  addEventToIndiaCalendar('20-Min Evening Walk & Stretch', '18:30', 20);
                  setTodayEvents(readTodayCalendarEvents());
                  showToast('Evening walk added to Calendar');
                }}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                <Plus className="w-3 h-3" />
                <span>Add Health Slot</span>
              </button>
            </div>
            {todayEvents.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No events scheduled in INDIA Calendar for today yet. Your schedule is open for deep focus or wellness blocks.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {todayEvents.map((ev) => (
                  <div key={ev.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-900 dark:text-white truncate">{ev.title}</span>
                    <span className="text-slate-500 tabular-nums shrink-0">{ev.time}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Pending INDIA Tasks ({pendingTasks.length})
            </div>
            {pendingTasks.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                All tasks clear! Add daily priorities in INDIA Keep &amp; Tasks anytime.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
                {pendingTasks.slice(0, 8).map((t) => (
                  <div key={t.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-800 dark:text-slate-200 truncate">{t.title}</span>
                    <span className="text-[11px] capitalize text-slate-500 shrink-0">
                      {t.priority || 'medium'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
