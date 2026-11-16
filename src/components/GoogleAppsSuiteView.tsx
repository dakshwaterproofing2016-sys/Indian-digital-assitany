import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarPlus,
  Camera,
  FileSpreadsheet,
  FileText,
  Languages,
  LayoutGrid,
  MapPin,
  Newspaper,
  Presentation,
  Search,
  StickyNote,
  Video,
} from 'lucide-react';
import { LanguagePreference, VoicePreset } from '../types/aether';
import {
  CalendarApp,
  DocsApp,
  KeepTasksApp,
  SheetsApp,
  SlidesApp,
} from './apps/ProductivityApps';
import {
  LensApp,
  MapsApp,
  NewsApp,
  TranslateApp,
  YoutubeWebApp,
} from './apps/UtilityMediaApps';

type SuiteAppId =
  | 'translate'
  | 'maps'
  | 'lens'
  | 'news'
  | 'docs'
  | 'sheets'
  | 'slides'
  | 'keep_tasks'
  | 'calendar'
  | 'youtube';

interface GoogleAppsSuiteViewProps {
  language: LanguagePreference;
  voice: VoicePreset;
  onOpenInSearch: (query: string) => void;
  resetSignal?: number;
}

interface SuiteAppMeta {
  id: SuiteAppId;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  tileBg: string;
  iconColor: string;
}

const SUITE_APPS: SuiteAppMeta[] = [
  {
    id: 'translate',
    label: 'INDIA Translate',
    desc: 'Dual-pane text, voice & 29+ languages',
    icon: Languages,
    tileBg: 'bg-blue-500/12 dark:bg-blue-500/15',
    iconColor: 'text-blue-600 dark:text-blue-400',
  },
  {
    id: 'maps',
    label: 'INDIA Maps',
    desc: 'Interactive map, nearby places & routes',
    icon: MapPin,
    tileBg: 'bg-emerald-500/12 dark:bg-emerald-500/15',
    iconColor: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    id: 'lens',
    label: 'INDIA Lens',
    desc: 'Camera OCR, translate & solve math',
    icon: Camera,
    tileBg: 'bg-indigo-500/12 dark:bg-indigo-500/15',
    iconColor: 'text-indigo-600 dark:text-indigo-400',
  },
  {
    id: 'news',
    label: 'INDIA News',
    desc: 'Live briefing, headlines & sources',
    icon: Newspaper,
    tileBg: 'bg-rose-500/12 dark:bg-rose-500/15',
    iconColor: 'text-rose-600 dark:text-rose-400',
  },
  {
    id: 'docs',
    label: 'INDIA Docs',
    desc: 'Rich document editor & writer',
    icon: FileText,
    tileBg: 'bg-sky-500/12 dark:bg-sky-500/15',
    iconColor: 'text-sky-600 dark:text-sky-400',
  },
  {
    id: 'sheets',
    label: 'INDIA Sheets',
    desc: 'Live spreadsheet grid & CSV export',
    icon: FileSpreadsheet,
    tileBg: 'bg-green-500/12 dark:bg-green-500/15',
    iconColor: 'text-green-600 dark:text-green-400',
  },
  {
    id: 'slides',
    label: 'INDIA Slides',
    desc: 'Widescreen decks & fullscreen present',
    icon: Presentation,
    tileBg: 'bg-amber-500/12 dark:bg-amber-500/15',
    iconColor: 'text-amber-600 dark:text-amber-400',
  },
  {
    id: 'keep_tasks',
    label: 'INDIA Keep & Tasks',
    desc: 'Color-coded notes, pins & checklists',
    icon: StickyNote,
    tileBg: 'bg-yellow-500/15 dark:bg-yellow-500/15',
    iconColor: 'text-yellow-600 dark:text-yellow-400',
  },
  {
    id: 'calendar',
    label: 'INDIA Calendar',
    desc: 'Monthly schedule grid & .ics invites',
    icon: CalendarPlus,
    tileBg: 'bg-blue-600/12 dark:bg-blue-600/15',
    iconColor: 'text-blue-700 dark:text-blue-400',
  },
  {
    id: 'youtube',
    label: 'INDIA Video & Web',
    desc: 'Play videos & summarize any link',
    icon: Video,
    tileBg: 'bg-red-500/12 dark:bg-red-500/15',
    iconColor: 'text-red-600 dark:text-red-400',
  },
];

export const GoogleAppsSuiteView: React.FC<GoogleAppsSuiteViewProps> = ({
  language,
  voice,
  resetSignal = 0,
}) => {
  const [activeApp, setActiveApp] = useState<SuiteAppId | null>(null);
  const [appSearch, setAppSearch] = useState('');
  const [appError, setAppError] = useState<string | null>(null);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement | null>(null);

  const todayDayNum = new Date().getDate();

  useEffect(() => {
    if (resetSignal > 0) {
      setActiveApp(null);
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
    if (!q) return SUITE_APPS;
    return SUITE_APPS.filter(
      (a) =>
        a.label.toLowerCase().includes(q) || a.desc.toLowerCase().includes(q)
    );
  }, [appSearch]);

  const activeAppMeta = activeApp
    ? SUITE_APPS.find((a) => a.id === activeApp) || null
    : null;

  const openApp = (id: SuiteAppId) => {
    setActiveApp(id);
    setAppError(null);
    setSwitcherOpen(false);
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

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6 pb-28 md:pb-10">
      <div className="mx-auto max-w-6xl space-y-6">
        {!activeApp ? (
          <>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-1">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                  INDIA Apps
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Open any app directly inside INDIA — no separate downloads or login required.
                </p>
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={appSearch}
                  onChange={(e) => setAppSearch(e.target.value)}
                  placeholder="Search INDIA Apps..."
                  className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
              {filteredApps.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openApp(item.id)}
                  className="group text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-blue-600/60 hover:bg-slate-50/70 dark:hover:bg-slate-800/60 transition-colors min-h-[126px] flex flex-col justify-between gap-3"
                >
                  <div
                    className={`w-12 h-12 rounded-2xl ${item.tileBg} ${item.iconColor} flex items-center justify-center transition-transform group-hover:scale-105`}
                  >
                    {renderAppIcon(item)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {item.label}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                      {item.desc}
                    </div>
                  </div>
                </button>
              ))}
            </div>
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
                  <div className="absolute right-0 mt-2 w-72 sm:w-80 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl p-3 z-40">
                    <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-1 pb-2">
                      Switch INDIA App
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {SUITE_APPS.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => openApp(item.id)}
                          className={`rounded-xl p-2 flex flex-col items-center gap-1.5 text-center transition-colors ${
                            item.id === activeApp
                              ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          <div
                            className={`w-9 h-9 rounded-xl ${item.tileBg} ${item.iconColor} flex items-center justify-center`}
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

            {/* Authentic Standalone App Workspaces */}
            {activeApp === 'translate' && (
              <TranslateApp voice={voice} onError={setAppError} />
            )}
            {activeApp === 'maps' && (
              <MapsApp language={language} onError={setAppError} />
            )}
            {activeApp === 'lens' && (
              <LensApp language={language} voice={voice} onError={setAppError} />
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
          </>
        )}
      </div>
    </div>
  );
};
