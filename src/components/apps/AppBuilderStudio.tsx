import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { type User } from 'firebase/auth';
import {
  Blocks,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Columns2,
  Copy,
  Download,
  ExternalLink,
  History,
  Link2,
  Loader2,
  Maximize2,
  Minimize2,
  Monitor,
  Play,
  Plus,
  RefreshCw,
  Rocket,
  RotateCcw,
  Save,
  Send,
  Share2,
  Smartphone,
  Sparkles,
  Tablet,
  Terminal,
  Trash2,
  Wand2,
  Wrench,
} from 'lucide-react';
import { DirectGeneratedApp } from '../../types/aether';
import { publishMiniApp } from '../../utils/publishedAppsStore';
import { resilientJsonFetch } from '../../utils/resilientFetch';

const BUILT_APPS_STORAGE_KEY = 'india_built_apps_v1';

export interface SavedBuiltApp extends DirectGeneratedApp {
  id: string;
  createdAt: number;
  updatedAt: number;
}

interface ArchitectTurn {
  id: string;
  role: 'user' | 'architect';
  text: string;
  summary?: string;
  keyFeatures?: string[];
  versionIndex?: number;
  snapshot?: DirectGeneratedApp;
  timestamp: number;
}

interface ConsoleEntry {
  id: string;
  level: 'log' | 'warn' | 'error';
  message: string;
  timestamp: number;
}

export function loadSavedBuiltApps(): SavedBuiltApp[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(BUILT_APPS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveBuiltAppToLibrary(app: DirectGeneratedApp): SavedBuiltApp {
  const existing = loadSavedBuiltApps();
  const now = Date.now();
  const id = app.id || `app-${now}-${Math.random().toString(36).slice(2, 6)}`;
  const entry: SavedBuiltApp = {
    ...app,
    id,
    createdAt: app.createdAt || now,
    updatedAt: now,
  };
  const merged = [entry, ...existing.filter((item) => item.id !== id)].slice(0, 30);
  try {
    window.localStorage.setItem(BUILT_APPS_STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // ignore storage quota errors
  }
  return entry;
}

export function removeBuiltAppFromLibrary(id: string): SavedBuiltApp[] {
  const next = loadSavedBuiltApps().filter((item) => item.id !== id);
  try {
    window.localStorage.setItem(BUILT_APPS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function downloadBuiltAppHtml(app: DirectGeneratedApp): void {
  const slug =
    app.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'india-mini-app';
  const blob = new Blob([app.html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug}.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

const APP_BLUEPRINTS = [
  {
    label: 'GST Billing & Ledger Pro',
    tag: 'Business',
    prompt:
      'INDIA flagship Dukaan GST Billing & Inventory Studio banao jisme multiple invoice items, 5%/12%/18% GST auto calculation, discount, customer GSTIN, SVG monthly revenue chart, dark/light mode, localStorage save aur Print/CSV export ho.',
  },
  {
    label: 'Cricket Super Over 60fps',
    tag: 'Game',
    prompt:
      'Ek action-packed 6-ball Cricket Super Over HTML5 Canvas game banao jisme fast/spin bowler bowling kare, tap/Space se timing shots lagen (SIX, FOUR, WICKET particle bursts), stadium crowd lights, Web Audio cheer/bat sound FX aur chase scoreboard ho.',
  },
  {
    label: 'Kharcha & Chart Dashboard',
    tag: 'Finance',
    prompt:
      'Smart Daily Kharcha & Budget Studio banao jisme income/expense log hon, category filter (Food, Travel, Shopping, Bills), live interactive SVG Donut + Bar breakdown chart, CSV export aur localStorage save ho.',
  },
  {
    label: 'Neon Space Shooter Arcade',
    tag: 'Game',
    prompt:
      'High-speed Neon Galaxy Space Shooter arcade game banao HiDPI canvas par: laser firing, enemy waves, boss fight, particle explosions, starfield parallax, Web Audio laser/boom sound, pause/high-score aur mobile touch joystick + fire button.',
  },
  {
    label: 'Focus Pomodoro + Notes',
    tag: 'Productivity',
    prompt:
      'Ek minimal executive Focus Studio app banao jisme circular SVG Pomodoro timer (25m/50m/5m break), Web Audio completion bell, quick markdown task checklist, daily focus streak counter aur localStorage persistence ho.',
  },
  {
    label: 'Studio Beat Pad & Synth',
    tag: 'Creative',
    prompt:
      'Ek studio-grade Digital Piano + 8-Pad Drum Beat Sequencer web app banao Web Audio API se jo real notes, kick/snare/hihat loop steps, BPM slider aur live canvas audio waveform visualizer dikhaye.',
  },
];

const QUICK_UPGRADES = [
  'Add Dark / Light Theme Toggle',
  'Add Interactive SVG Chart & CSV Export',
  'Polish Mobile Layout & Shortcuts',
  'Add Sound Effects & Toast Feedback',
];

interface AppBuilderStudioProps {
  language?: string;
  seedApp?: DirectGeneratedApp | null;
  currentUser?: User | null;
  lockInDevice?: boolean;
  onError?: (msg: string) => void;
}

export const AppBuilderStudio: React.FC<AppBuilderStudioProps> = ({
  language = 'hinglish',
  seedApp = null,
  currentUser = null,
  lockInDevice = false,
  onError,
}) => {
  const [prompt, setPrompt] = useState(seedApp?.prompt || '');
  const [refineText, setRefineText] = useState('');
  const [currentApp, setCurrentApp] = useState<DirectGeneratedApp | null>(seedApp);
  const [savedApps, setSavedApps] = useState<SavedBuiltApp[]>(() => loadSavedBuiltApps());

  const [viewMode, setViewMode] = useState<'preview' | 'split' | 'code'>('preview');
  const [previewFrame, setPreviewFrame] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [codeLayer, setCodeLayer] = useState<'full' | 'css' | 'js'>('full');
  const [editableCode, setEditableCode] = useState(seedApp?.html || '');
  const [reloadNonce, setReloadNonce] = useState(0);

  const [isBuilding, setIsBuilding] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [architectMode, setArchitectMode] = useState<'deep' | 'fast'>('deep');

  const [turns, setTurns] = useState<ArchitectTurn[]>(() =>
    seedApp
      ? [
          {
            id: `turn-seed-${Date.now()}`,
            role: 'architect',
            text: seedApp.tagline,
            summary: seedApp.summary || seedApp.tagline,
            keyFeatures: seedApp.keyFeatures,
            versionIndex: 1,
            snapshot: seedApp,
            timestamp: Date.now(),
          },
        ]
      : []
  );

  const [consoleLogs, setConsoleLogs] = useState<ConsoleEntry[]>([]);
  const [consoleOpen, setConsoleOpen] = useState(false);

  const [libraryFilter, setLibraryFilter] = useState<string>('All');
  const [isPublishing, setIsPublishing] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [shareCopied, setShareCopied] = useState(false);

  const turnsEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (seedApp) {
      setCurrentApp(seedApp);
      setEditableCode(seedApp.html);
      setPrompt(seedApp.prompt || seedApp.title);
      setViewMode('preview');
      setConsoleLogs([]);
      setShareUrl(null);
      setTurns([
        {
          id: `turn-seed-${Date.now()}`,
          role: 'architect',
          text: seedApp.tagline,
          summary: seedApp.summary || seedApp.tagline,
          keyFeatures: seedApp.keyFeatures,
          versionIndex: 1,
          snapshot: seedApp,
          timestamp: Date.now(),
        },
      ]);
    }
  }, [seedApp]);

  useEffect(() => {
    if (currentApp) {
      setEditableCode(currentApp.html);
    }
  }, [currentApp?.html]);

  useEffect(() => {
    const onMsg = (ev: MessageEvent) => {
      if (!ev?.data) return;
      if (ev.data.type === 'india-app-console' && ev.data.message) {
        const lvl = ev.data.level === 'error' ? 'error' : ev.data.level === 'warn' ? 'warn' : 'log';
        setConsoleLogs((prev) => [
          ...prev.slice(-49),
          {
            id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            level: lvl,
            message: String(ev.data.message),
            timestamp: Number(ev.data.timestamp) || Date.now(),
          },
        ]);
        if (lvl === 'error') setConsoleOpen(true);
      } else if (ev.data.type === 'india-app-runtime-error' && ev.data.message) {
        setConsoleLogs((prev) => {
          const msgStr = String(ev.data.message);
          if (prev.length > 0 && prev[prev.length - 1].message === msgStr) return prev;
          return [
            ...prev.slice(-49),
            {
              id: `e-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              level: 'error',
              message: msgStr,
              timestamp: Date.now(),
            },
          ];
        });
        setConsoleOpen(true);
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreen]);

  useEffect(() => {
    turnsEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [turns.length]);

  const errorLogs = useMemo(() => consoleLogs.filter((c) => c.level === 'error'), [consoleLogs]);
  const latestRuntimeError = errorLogs.length > 0 ? errorLogs[errorLogs.length - 1].message : null;

  const codeByteKb = useMemo(() => {
    if (!currentApp?.html) return '0 KB';
    return `${(new Blob([currentApp.html]).size / 1024).toFixed(1)} KB`;
  }, [currentApp?.html]);

  const handleBuildNewApp = async (overridePrompt?: string) => {
    const clean = (overridePrompt ?? prompt).trim();
    if (!clean || isBuilding) return;
    if (overridePrompt) setPrompt(clean);

    setIsBuilding(true);
    setLocalError(null);
    setConsoleLogs([]);
    setShareUrl(null);

    try {
      const data = await resilientJsonFetch<{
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
            prompt: clean,
            language,
            architectMode,
          }),
        },
        0,
        95000
      );

      const built: DirectGeneratedApp = {
        id: `app-${Date.now()}`,
        title: data.title,
        tagline: data.tagline,
        category: data.category,
        summary: data.summary,
        keyFeatures: data.keyFeatures,
        html: data.html,
        prompt: clean,
        createdAt: Date.now(),
      };
      const saved = saveBuiltAppToLibrary(built);
      setCurrentApp(saved);
      setSavedApps(loadSavedBuiltApps());
      setViewMode((m) => (m === 'code' ? 'preview' : m));
      setTurns([
        {
          id: `u-${Date.now()}`,
          role: 'user',
          text: clean,
          timestamp: Date.now(),
        },
        {
          id: `a-${Date.now() + 1}`,
          role: 'architect',
          text: data.tagline,
          summary: data.summary || data.tagline,
          keyFeatures: data.keyFeatures,
          versionIndex: 1,
          snapshot: saved,
          timestamp: Date.now() + 1,
        },
      ]);
      setJustSaved(true);
      window.setTimeout(() => setJustSaved(false), 2000);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'App build failed. Please try again.';
      setLocalError(msg);
      onError?.(msg);
    } finally {
      setIsBuilding(false);
    }
  };

  const handleRefineApp = async (overrideInstruction?: string) => {
    const instruction = (overrideInstruction ?? refineText).trim();
    if (!currentApp || !instruction || isUpdating) return;
    setIsUpdating(true);
    setLocalError(null);

    const nextVer =
      turns.reduce((max, t) => (t.versionIndex && t.versionIndex > max ? t.versionIndex : max), 1) + 1;

    setTurns((prev) => [
      ...prev,
      {
        id: `u-${Date.now()}`,
        role: 'user',
        text: instruction,
        timestamp: Date.now(),
      },
    ]);
    if (!overrideInstruction) setRefineText('');

    try {
      const data = await resilientJsonFetch<{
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
            prompt: currentApp.prompt || currentApp.title,
            existingHtml: currentApp.html,
            refineInstruction: instruction,
            language,
            architectMode,
          }),
        },
        0,
        95000
      );

      const updated = saveBuiltAppToLibrary({
        ...currentApp,
        title: data.title || currentApp.title,
        tagline: data.tagline || currentApp.tagline,
        category: data.category || currentApp.category,
        summary: data.summary || currentApp.summary,
        keyFeatures: data.keyFeatures || currentApp.keyFeatures,
        html: data.html,
      });

      setCurrentApp(updated);
      setSavedApps(loadSavedBuiltApps());
      setConsoleLogs([]);
      setTurns((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'architect',
          text: updated.tagline,
          summary: data.summary || 'Updated cleanly with your changes.',
          keyFeatures: data.keyFeatures,
          versionIndex: nextVer,
          snapshot: updated,
          timestamp: Date.now(),
        },
      ]);
      setJustSaved(true);
      window.setTimeout(() => setJustSaved(false), 2000);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not update app.';
      setLocalError(msg);
      onError?.(msg);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleRestoreCheckpoint = (snapshot: DirectGeneratedApp) => {
    const restored = saveBuiltAppToLibrary({ ...snapshot });
    setCurrentApp(restored);
    setSavedApps(loadSavedBuiltApps());
    setConsoleLogs([]);
    setReloadNonce((n) => n + 1);
  };

  const handleApplyManualCode = () => {
    if (!currentApp || !editableCode.trim()) return;
    const saved = saveBuiltAppToLibrary({ ...currentApp, html: editableCode });
    setCurrentApp(saved);
    setSavedApps(loadSavedBuiltApps());
    setConsoleLogs([]);
    setReloadNonce((n) => n + 1);
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1800);
  };

  const handleCopyCode = async () => {
    if (!currentApp) return;
    try {
      await navigator.clipboard.writeText(currentApp.html);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleOpenInNewWindow = () => {
    if (!currentApp) return;
    const blob = new Blob([currentApp.html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handlePublishShareLink = async (targetApp: DirectGeneratedApp | null = currentApp) => {
    if (!targetApp || isPublishing) return;
    setIsPublishing(true);
    setLocalError(null);
    try {
      const published = await publishMiniApp(targetApp, currentUser, lockInDevice);
      const updated = saveBuiltAppToLibrary({ ...targetApp, id: published.appId });
      if (currentApp && currentApp.id === targetApp.id) {
        setCurrentApp(updated);
      }
      setSavedApps(loadSavedBuiltApps());
      setShareUrl(published.shareUrl);
      try {
        await navigator.clipboard.writeText(published.shareUrl);
        setShareCopied(true);
        window.setTimeout(() => setShareCopied(false), 2200);
      } catch {
        // clipboard optional
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to publish shareable link.';
      setLocalError(msg);
      onError?.(msg);
    } finally {
      setIsPublishing(false);
    }
  };

  const codePreviewContent = useMemo(() => {
    const src = editableCode || currentApp?.html || '';
    if (codeLayer === 'full') return src;
    if (codeLayer === 'css') {
      return (src.match(/<style[^>]*>([\s\S]*?)<\/style>/gi) || ['/* Tailwind CDN utilities + inline styles */']).join('\n\n');
    }
    return (src.match(/<script[^>]*>([\s\S]*?)<\/script>/gi) || ['// No script block']).slice(-1)[0];
  }, [codeLayer, currentApp?.html, editableCode]);

  return (
    <div className="space-y-6 pb-20">
      {/* Studio Top Bar & Architect Launcher (Shown full when creating new app, compact when inside IDE) */}
      {!currentApp ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D131F] p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white flex items-center justify-center shrink-0">
                <Blocks className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  INDIA App Studio
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  Full-stack interactive app &amp; 60fps game builder — live split preview, code editor, version checkpoints, and auto-debugging.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setArchitectMode('deep')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  architectMode === 'deep'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Pro Architect (Deep)
              </button>
              <button
                type="button"
                onClick={() => setArchitectMode('fast')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  architectMode === 'fast'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Fast Draft
              </button>
            </div>
          </div>

          {/* Prompt Composer */}
          <div className="space-y-3">
            <textarea
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  void handleBuildNewApp();
                }
              }}
              placeholder="Describe the app you want to build — e.g. 'GST Billing & Customer Udhaar Dashboard with dark mode and printable receipts' or 'Cricket Super Over Canvas Game'..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 py-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-600 resize-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Tailwind CSS + Interactive Charts + Web Audio + Local Persistence built automatically
              </span>
              <button
                type="button"
                onClick={() => void handleBuildNewApp()}
                disabled={isBuilding || !prompt.trim()}
                className="h-11 px-6 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap transition-colors"
              >
                {isBuilding ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Architecting App...</span>
                  </>
                ) : (
                  <>
                    <Rocket className="w-4 h-4" />
                    <span>Build &amp; Launch IDE</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {localError && (
            <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              {localError}
            </div>
          )}

          {/* Starter Blueprints Grid */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              1-Click Flagship Blueprints
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {APP_BLUEPRINTS.map((bp) => (
                <button
                  key={bp.label}
                  type="button"
                  disabled={isBuilding}
                  onClick={() => void handleBuildNewApp(bp.prompt)}
                  className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 p-3.5 hover:border-indigo-500 dark:hover:border-indigo-500 transition-colors disabled:opacity-50 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900 dark:text-white truncate">{bp.label}</span>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 shrink-0">{bp.tag}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                    {bp.prompt}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {/* ===================== SPLIT AI-STUDIO IDE WORKSPACE ===================== */}
      {currentApp &&
        (() => {
          const ideNode = (
            <div
              className={
                isFullscreen
                  ? 'fixed inset-0 z-[120] bg-white dark:bg-[#0B0F17] flex flex-col'
                  : 'rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F17] overflow-hidden flex flex-col'
              }
            >
              {/* Top Studio Workspace Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 px-4 py-2.5 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentApp(null);
                      setPrompt('');
                      setRefineText('');
                      setIsFullscreen(false);
                    }}
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New App</span>
                  </button>

                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {currentApp.title}
                    </h3>
                    <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      <span className="capitalize">{currentApp.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{codeByteKb}</span>
                      <span aria-hidden="true">·</span>
                      <span>INDIA App Studio</span>
                    </div>
                  </div>
                </div>

                {/* Right Controls: View Switcher + Device + Export */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="flex items-center rounded-lg bg-slate-200/75 dark:bg-slate-800 p-0.5">
                    {(
                      [
                        { id: 'preview', label: 'Preview', Icon: Play },
                        { id: 'split', label: 'Split', Icon: Columns2 },
                        { id: 'code', label: 'Code', Icon: Code2 },
                      ] as const
                    ).map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setViewMode(id)}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          viewMode === id
                            ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>

                  {viewMode !== 'code' && (
                    <div className="hidden md:flex items-center rounded-lg bg-slate-200/75 dark:bg-slate-800 p-0.5">
                      {(
                        [
                          { id: 'desktop', title: 'Desktop (100%)', Icon: Monitor },
                          { id: 'tablet', title: 'Tablet (768px)', Icon: Tablet },
                          { id: 'mobile', title: 'Mobile (390px)', Icon: Smartphone },
                        ] as const
                      ).map(({ id, title, Icon }) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setPreviewFrame(id)}
                          title={title}
                          aria-label={title}
                          className={`p-1.5 rounded-md transition-colors ${
                            previewFrame === id
                              ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </button>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setReloadNonce((n) => n + 1)}
                    className="h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center shrink-0"
                    title="Reload Preview"
                    aria-label="Reload Preview"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const saved = saveBuiltAppToLibrary(currentApp);
                      setCurrentApp(saved);
                      setSavedApps(loadSavedBuiltApps());
                      setJustSaved(true);
                      window.setTimeout(() => setJustSaved(false), 1800);
                    }}
                    className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    {justSaved ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Save className="w-3.5 h-3.5" />}
                    <span>{justSaved ? 'Saved' : 'Save'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => downloadBuiltAppHtml(currentApp)}
                    className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                    title="Download standalone HTML file"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">HTML</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleOpenInNewWindow}
                    className="h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center shrink-0"
                    title="Open in New Tab"
                    aria-label="Open in New Tab"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => void handlePublishShareLink(currentApp)}
                    disabled={isPublishing}
                    className="h-8 px-2.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1 whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    {isPublishing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Share2 className="w-3.5 h-3.5" />}
                    <span>Share</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsFullscreen((f) => !f)}
                    className="h-8 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                    <span>{isFullscreen ? 'Exit' : 'Fullscreen'}</span>
                  </button>
                </div>
              </div>

              {shareUrl && (
                <div className="border-b border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
                  <div className="flex items-center gap-2 min-w-0 flex-1 text-emerald-800 dark:text-emerald-200">
                    <Link2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="font-mono truncate">{shareUrl}</span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(shareUrl).catch(() => {});
                      setShareCopied(true);
                      window.setTimeout(() => setShareCopied(false), 1800);
                    }}
                    className="h-7 px-2.5 rounded-md bg-emerald-600 text-white font-semibold inline-flex items-center gap-1 shrink-0"
                  >
                    {shareCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{shareCopied ? 'Copied' : 'Copy Link'}</span>
                  </button>
                </div>
              )}

              {/* Split Body: Left Architect Chat + Checkpoints | Right Stage */}
              <div
                className={`grid grid-cols-1 lg:grid-cols-12 ${
                  isFullscreen ? 'flex-1 min-h-0' : 'lg:h-[680px]'
                }`}
              >
                {/* LEFT PANE: Conversational Architect & Checkpoints */}
                <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0E1420] flex flex-col min-h-[280px] lg:min-h-0">
                  <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs shrink-0">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      Architect Stream &amp; Versions
                    </span>
                    <button
                      type="button"
                      onClick={() => setArchitectMode((m) => (m === 'deep' ? 'fast' : 'deep'))}
                      className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap shrink-0"
                    >
                      Mode: {architectMode === 'deep' ? 'Deep (XHIGH)' : 'Fast'}
                    </button>
                  </div>

                  {/* Conversation & Checkpoint Timeline */}
                  <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
                    {turns.map((turn) => (
                      <div
                        key={turn.id}
                        className={`rounded-xl p-3 text-xs space-y-2 ${
                          turn.role === 'user'
                            ? 'bg-indigo-600 text-white ml-4'
                            : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 mr-2'
                        }`}
                      >
                        {turn.role === 'user' ? (
                          <p className="leading-relaxed whitespace-pre-wrap">{turn.text}</p>
                        ) : (
                          <>
                            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                              <span className="font-semibold text-slate-800 dark:text-slate-200">
                                Version {turn.versionIndex || 1}
                              </span>
                              {turn.snapshot && turn.snapshot.html !== currentApp.html && (
                                <button
                                  type="button"
                                  onClick={() => handleRestoreCheckpoint(turn.snapshot!)}
                                  className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap shrink-0"
                                >
                                  <History className="w-3 h-3" />
                                  <span>Restore v{turn.versionIndex}</span>
                                </button>
                              )}
                            </div>
                            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                              {turn.summary || turn.text}
                            </p>
                            {turn.keyFeatures && turn.keyFeatures.length > 0 && (
                              <ul className="space-y-1 text-[11px] text-slate-600 dark:text-slate-400 list-disc pl-4">
                                {turn.keyFeatures.map((feat, fi) => (
                                  <li key={fi}>{feat}</li>
                                ))}
                              </ul>
                            )}
                          </>
                        )}
                      </div>
                    ))}
                    {isUpdating && (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 text-xs text-slate-600 dark:text-slate-300 inline-flex items-center gap-2">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-500" />
                        <span>Applying architecture updates...</span>
                      </div>
                    )}
                    <div ref={turnsEndRef} />
                  </div>

                  {/* Quick Enhancements + Refine Input */}
                  <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 space-y-2 shrink-0">
                    {localError && (
                      <div className="rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 px-2.5 py-1.5 text-[11px] text-red-700 dark:text-red-300">
                        {localError}
                      </div>
                    )}
                    <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                      {QUICK_UPGRADES.map((up) => (
                        <button
                          key={up}
                          type="button"
                          disabled={isUpdating}
                          onClick={() => void handleRefineApp(up)}
                          className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:border-indigo-500 whitespace-nowrap shrink-0 disabled:opacity-50"
                        >
                          + {up}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-end gap-2">
                      <textarea
                        rows={2}
                        value={refineText}
                        onChange={(e) => setRefineText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            void handleRefineApp();
                          }
                        }}
                        placeholder="Request any feature, UI polish, chart, or bug fix..."
                        className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-600 resize-none"
                      />
                      <button
                        type="button"
                        onClick={() => void handleRefineApp()}
                        disabled={isUpdating || !refineText.trim()}
                        className="h-10 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap"
                        aria-label="Send refinement instruction"
                      >
                        {isUpdating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                        <span>Update</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* RIGHT STAGE: Preview / Split Code + Live Console */}
                <div className="lg:col-span-8 flex flex-col min-h-[460px] lg:min-h-0 bg-slate-100 dark:bg-slate-950">
                  <div
                    className={`flex-1 min-h-0 grid ${
                      viewMode === 'split' ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'
                    }`}
                  >
                    {/* Live App Iframe */}
                    {viewMode !== 'code' && (
                      <div className="h-full min-h-[380px] flex justify-center overflow-auto bg-slate-100 dark:bg-slate-950">
                        <iframe
                          key={`${currentApp.id}-${reloadNonce}-${currentApp.html.length}`}
                          title={currentApp.title}
                          sandbox="allow-scripts allow-forms allow-modals"
                          srcDoc={currentApp.html}
                          className={
                            previewFrame === 'mobile'
                              ? 'w-[390px] max-w-full h-full border-x border-slate-300 dark:border-slate-800 bg-white'
                              : previewFrame === 'tablet'
                              ? 'w-[768px] max-w-full h-full border-x border-slate-300 dark:border-slate-800 bg-white'
                              : 'w-full h-full border-0 bg-white'
                          }
                        />
                      </div>
                    )}

                    {/* Code Explorer */}
                    {viewMode !== 'preview' && (
                      <div
                        className={`h-full min-h-[340px] flex flex-col bg-[#090D16] ${
                          viewMode === 'split' ? 'border-t xl:border-t-0 xl:border-l border-slate-800' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-slate-800 bg-slate-900 shrink-0">
                          <div className="flex items-center gap-1">
                            {(
                              [
                                { id: 'full', label: 'index.html' },
                                { id: 'css', label: 'styles.css' },
                                { id: 'js', label: 'app.js' },
                              ] as const
                            ).map((layer) => (
                              <button
                                key={layer.id}
                                type="button"
                                onClick={() => setCodeLayer(layer.id)}
                                className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-medium transition-colors whitespace-nowrap shrink-0 ${
                                  codeLayer === layer.id
                                    ? 'bg-indigo-600 text-white'
                                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                                }`}
                              >
                                {layer.label}
                              </button>
                            ))}
                          </div>

                          <div className="flex items-center gap-1.5">
                            {codeLayer === 'full' && editableCode !== currentApp.html && (
                              <button
                                type="button"
                                onClick={handleApplyManualCode}
                                className="h-7 px-2.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-[11px] font-semibold text-white whitespace-nowrap shrink-0"
                              >
                                Apply &amp; Run
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleCopyCode()}
                              className="h-7 px-2.5 rounded-md bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                            >
                              {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                              <span>{copied ? 'Copied' : 'Copy'}</span>
                            </button>
                          </div>
                        </div>

                        {codeLayer === 'full' ? (
                          <textarea
                            value={editableCode}
                            onChange={(e) => setEditableCode(e.target.value)}
                            spellCheck={false}
                            className="w-full flex-1 resize-none bg-[#090D16] text-slate-100 p-4 font-mono text-xs leading-relaxed focus:outline-none"
                          />
                        ) : (
                          <pre className="w-full flex-1 overflow-auto bg-[#090D16] text-slate-100 p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap">
                            {codePreviewContent}
                          </pre>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Interactive Runtime Console Drawer */}
                  <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
                    <div className="flex items-center justify-between gap-2 px-3.5 py-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setConsoleOpen((o) => !o)}
                        className="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400"
                      >
                        <Terminal className="w-3.5 h-3.5" />
                        <span>Runtime Console</span>
                        <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {consoleLogs.length} logs
                          {errorLogs.length > 0 ? ` · ${errorLogs.length} errors` : ''}
                        </span>
                        {consoleOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
                      </button>

                      <div className="flex items-center gap-2">
                        {latestRuntimeError && (
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() =>
                              void handleRefineApp(
                                `Fix this JavaScript runtime error cleanly without breaking features: ${latestRuntimeError}`
                              )
                            }
                            className="h-7 px-2.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 disabled:opacity-50"
                          >
                            <Wrench className="w-3 h-3" />
                            <span>Auto-Fix Error</span>
                          </button>
                        )}
                        {consoleLogs.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setConsoleLogs([])}
                            className="text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>

                    {consoleOpen && (
                      <div className="max-h-36 overflow-y-auto border-t border-slate-200 dark:border-slate-800 bg-slate-950 p-2.5 font-mono text-[11px] space-y-1">
                        {consoleLogs.length === 0 ? (
                          <div className="text-slate-500">No console messages yet. Interact with the live app above.</div>
                        ) : (
                          consoleLogs.map((entry) => (
                            <div
                              key={entry.id}
                              className={`flex items-start gap-2 ${
                                entry.level === 'error'
                                  ? 'text-red-400'
                                  : entry.level === 'warn'
                                  ? 'text-amber-300'
                                  : 'text-slate-300'
                              }`}
                            >
                              <span className="text-slate-500 shrink-0 tabular-nums">
                                {new Date(entry.timestamp).toLocaleTimeString([], {
                                  hour12: false,
                                  hour: '2-digit',
                                  minute: '2-digit',
                                  second: '2-digit',
                                })}
                              </span>
                              <span className="uppercase shrink-0 font-bold">[{entry.level}]</span>
                              <span className="break-all">{entry.message}</span>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );

          return isFullscreen && typeof document !== 'undefined'
            ? createPortal(ideNode, document.body)
            : ideNode;
        })()}

      {/* My Saved Built Apps Library */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
            Saved Studio Projects ({savedApps.length})
          </h3>
          <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            {['All', 'Game', 'Business', 'Utility', 'Study', 'Creative'].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setLibraryFilter(cat)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  libraryFilter === cat
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {(() => {
          const filteredApps = savedApps.filter((item) => {
            if (libraryFilter === 'All') return true;
            const c = (item.category || '').toLowerCase();
            const target = libraryFilter.toLowerCase();
            if (target === 'game') return c.includes('game') || c.includes('arcade');
            if (target === 'business') return c.includes('business') || c.includes('bill') || c.includes('finance') || c.includes('shop');
            if (target === 'study') return c.includes('study') || c.includes('edu') || c.includes('quiz') || c.includes('learn');
            if (target === 'creative') return c.includes('creative') || c.includes('music') || c.includes('art') || c.includes('photo');
            return c.includes(target);
          });

          if (savedApps.length === 0) {
            return (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Upar koi bhi app prompt likhein ya Blueprint chunein — aapka app turant Studio IDE me launch aur save ho jayega.
              </div>
            );
          }

          if (filteredApps.length === 0) {
            return (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-5 text-center text-xs text-slate-500 dark:text-slate-400">
                Is category ({libraryFilter}) mein abhi koi saved project nahi hai.
              </div>
            );
          }

          return (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredApps.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {item.title}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 capitalize shrink-0">
                        {item.category}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                      {item.tagline}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setCurrentApp(item);
                        setEditableCode(item.html);
                        setPrompt(item.prompt || item.title);
                        setViewMode('preview');
                        setConsoleLogs([]);
                        setTurns([
                          {
                            id: `loaded-${Date.now()}`,
                            role: 'architect',
                            text: item.tagline,
                            summary: item.summary || item.tagline,
                            keyFeatures: item.keyFeatures,
                            versionIndex: 1,
                            snapshot: item,
                            timestamp: Date.now(),
                          },
                        ]);
                      }}
                      className="flex-1 h-9 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Open in Studio</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadBuiltAppHtml(item)}
                      className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center shrink-0"
                      aria-label="Download saved app"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = removeBuiltAppFromLibrary(item.id);
                        setSavedApps(next);
                      }}
                      className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center justify-center shrink-0"
                      aria-label="Delete saved app"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          );
        })()}
      </div>
    </div>
  );
};
