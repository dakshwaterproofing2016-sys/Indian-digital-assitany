import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Blocks,
  Compass,
  LayoutGrid,
  MessageSquareHeart,
  Music,
  Pause,
  Play,
  Sparkles,
  Telescope,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import { LanguagePreference } from '../types/aether';
import {
  WELCOME_MUSIC_VIBES,
  welcomeMusicEngine,
  WelcomeMusicVibe,
} from '../utils/welcomeMusicEngine';
import type { SuiteAppId } from './GoogleAppsSuiteView';

interface WelcomeQuickStartCardProps {
  language: LanguagePreference;
  onSelectLanguage: (lang: LanguagePreference) => void;
  onStartQuickChat: (prompt: string) => void;
  onOpenApp: (appId: SuiteAppId) => void;
  onOpenAppsHub: () => void;
  onOpenQuickFinder: () => void;
  onOpenTelescope: () => void;
  onDismiss: () => void;
}

const WELCOME_QUICK_LANGS: { id: LanguagePreference; label: string }[] = [
  { id: 'mirror', label: 'Auto Mirror' },
  { id: 'hinglish', label: 'Hinglish' },
  { id: 'hi', label: 'हिन्दी' },
  { id: 'bhojpuri', label: 'भोजपुरी' },
  { id: 'en', label: 'English' },
];

type OnboardingRole = 'student' | 'dukaandar' | 'creator' | 'family';

const ROLE_GUIDE: Record<
  OnboardingRole,
  { label: string; appId: SuiteAppId; appLabel: string; starterPrompt: string }
> = {
  student: {
    label: 'Student',
    appId: 'exam_mentor',
    appLabel: 'Exam Mentor',
    starterPrompt: 'Meri daily 2-hour exam revision timetable banao aur 5 important science questions pucho.',
  },
  dukaandar: {
    label: 'Dukaandar',
    appId: 'khatabook',
    appLabel: 'Dukaan Khatabook',
    starterPrompt: 'Meri kirana dukan ke liye aaj ke GST billing tips aur WhatsApp sale message likho.',
  },
  creator: {
    label: 'Creator',
    appId: 'creator_kit',
    appLabel: 'Viral Creator Kit',
    starterPrompt: 'Instagram Reels aur YouTube Shorts ke liye 3 trending Hinglish script ideas do.',
  },
  family: {
    label: 'Family',
    appId: 'family_room',
    appLabel: 'Family Room',
    starterPrompt: 'Aaj ghar ke budget, health tips aur weekend family plan ka quick summary banao.',
  },
};

export const WelcomeQuickStartCard: React.FC<WelcomeQuickStartCardProps> = ({
  language,
  onSelectLanguage,
  onStartQuickChat,
  onOpenApp,
  onOpenAppsHub,
  onOpenQuickFinder,
  onOpenTelescope,
  onDismiss,
}) => {
  const [musicStatus, setMusicStatus] = useState(() => welcomeMusicEngine.getStatus());
  const [selectedRole, setSelectedRole] = useState<OnboardingRole | null>(null);

  useEffect(() => {
    return welcomeMusicEngine.subscribe(setMusicStatus);
  }, []);

  const handleToggleMusic = () => {
    welcomeMusicEngine.toggle();
  };

  const handleChangeVibe = (vibe: WelcomeMusicVibe) => {
    welcomeMusicEngine.setVibe(vibe);
    if (!musicStatus.isPlaying) {
      welcomeMusicEngine.start(vibe);
    }
  };

  const handleActionTap = (action: () => void) => {
    welcomeMusicEngine.playTapChime();
    action();
  };

  return (
    <section
      aria-label="1-Tap Welcome Quick Start"
      className="relative overflow-hidden rounded-2xl border border-slate-200/95 dark:border-slate-800/90 bg-white/95 dark:bg-[#0D1526]/90 backdrop-blur-md shadow-sm dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_18px_40px_-22px_rgba(2,6,23,0.85)]"
    >
      {/* Subtle architectural gradient wash (60-30-10 restrained accent) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-blue-500/[0.08] via-sky-500/[0.03] to-transparent dark:from-blue-500/[0.15] dark:via-indigo-500/[0.05]"
      />

      <div className="relative p-4 sm:p-5 space-y-4">
        {/* Top Row: Kicker + Instrumental Music Control + Close */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1 max-w-2xl">
            <div className="flex items-center gap-2 text-[11px] font-medium text-blue-600 dark:text-blue-400">
              <span>Namaste</span>
              <span aria-hidden="true">·</span>
              <span>1-Tap Quick Start</span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-500 dark:text-slate-400">Made in India</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
              Ek tap me INDIA ke saath shuruwat karein.
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Naye user ke liye sabse aasan guide — apni pasand ka ek kaam chunein ya <strong>All 42 Apps &amp; Studios</strong> kholein.
            </p>
          </div>

          {/* Instrumental Ambient Music Bar + Dismiss */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleMusic}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 min-h-[40px] ${
                musicStatus.isPlaying
                  ? 'bg-blue-600 text-white shadow-xs hover:bg-blue-700'
                  : 'border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:border-blue-500/60'
              }`}
            >
              {musicStatus.isPlaying ? (
                <Pause className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Play className="w-3.5 h-3.5 shrink-0 fill-current" />
              )}
              <span>{musicStatus.isPlaying ? 'Pause Music' : 'Play Welcome Music'}</span>

              {/* Pure instrumental EQ bars (animates only when playing) */}
              <span className="inline-flex items-end gap-0.5 h-3.5 ml-0.5" aria-hidden="true">
                {[0, 1, 2, 3].map((bar) => (
                  <span
                    key={bar}
                    className={`w-[2.5px] rounded-full origin-bottom transition-transform ${
                      musicStatus.isPlaying
                        ? 'bg-white india-eq-bar'
                        : 'bg-slate-400 dark:bg-slate-500 h-1.5'
                    }`}
                    style={
                      musicStatus.isPlaying
                        ? {
                            height: '12px',
                            animationDelay: `${bar * 120}ms`,
                          }
                        : undefined
                    }
                  />
                ))}
              </span>
            </button>

            <button
              type="button"
              onClick={onDismiss}
              className="w-10 h-10 rounded-xl border border-slate-200/90 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70 flex items-center justify-center transition-colors shrink-0"
              title="Hide quick start card"
              aria-label="Hide welcome quick start card"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Instrumental Vibe Strip & Quick Language Strip */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 py-2.5 border-y border-slate-200/80 dark:border-slate-800/80">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 mr-1">
              <Music className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>Instrumental Only:</span>
            </span>
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900">
              {WELCOME_MUSIC_VIBES.map((vibe) => {
                const active = musicStatus.vibe === vibe.id;
                return (
                  <button
                    key={vibe.id}
                    type="button"
                    onClick={() => handleChangeVibe(vibe.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[28px] ${
                      active
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                    title={vibe.subtitle}
                  >
                    {vibe.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {WELCOME_QUICK_LANGS.map((item) => {
              const active = language === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    handleActionTap(() => {
                      onSelectLanguage(item.id);
                    })
                  }
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[28px] ${
                    active
                      ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-semibold'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick Role Guide (Student · Dukaandar · Creator · Family) */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
              Aap kaun hain:
            </span>
            {(Object.keys(ROLE_GUIDE) as OnboardingRole[]).map((rKey) => {
              const role = ROLE_GUIDE[rKey];
              const active = selectedRole === rKey;
              return (
                <button
                  key={rKey}
                  type="button"
                  onClick={() => setSelectedRole((prev) => (prev === rKey ? null : rKey))}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-blue-600 text-white'
                      : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-blue-500/50'
                  }`}
                >
                  {role.label}
                </button>
              );
            })}
          </div>
          {selectedRole && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleActionTap(() => onOpenApp(ROLE_GUIDE[selectedRole].appId))}
                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
              >
                Open {ROLE_GUIDE[selectedRole].appLabel}
              </button>
              <button
                type="button"
                onClick={() => handleActionTap(() => onStartQuickChat(ROLE_GUIDE[selectedRole].starterPrompt))}
                className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold"
              >
                Try {ROLE_GUIDE[selectedRole].label} Prompt
              </button>
            </div>
          )}
        </div>

        {/* 4 Flagship 1-Tap Quick Start Actions (4-Column Single Row on Laptop so Hero & Apps remain visible) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={() =>
              handleActionTap(() => {
                if (!musicStatus.isPlaying) {
                  welcomeMusicEngine.start();
                }
                onStartQuickChat(
                  'Namaste INDIA! Main naya user hoon — mujhe aasan shabdon me batao aap mere liye kya-kya kar sakte ho aur aaj ka ek helpful shortcut dikhao.'
                );
              })
            }
            className="group smooth-card text-left rounded-xl border border-slate-200/70 dark:border-slate-800/80 bg-slate-50/90 dark:bg-slate-900/75 hover:border-blue-500/50 hover:bg-blue-50/75 dark:hover:bg-blue-950/35 p-3.5 flex items-center justify-between gap-2.5 min-h-[68px]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-blue-600/12 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <MessageSquareHeart className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
                  01 · 1-Tap Intro
                </div>
                <div className="font-display text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                  Dost Ki Tarah Chat
                </div>
              </div>
            </div>
            <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-all shrink-0" />
          </button>

          <button
            type="button"
            onClick={() =>
              handleActionTap(() => {
                onOpenApp('app_builder');
              })
            }
            className="group smooth-card text-left rounded-xl border border-slate-200/70 dark:border-slate-800/80 bg-slate-50/90 dark:bg-slate-900/75 hover:border-emerald-500/50 hover:bg-emerald-50/75 dark:hover:bg-emerald-950/30 p-3.5 flex items-center justify-between gap-2.5 min-h-[68px]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Blocks className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  02 · App Builder
                </div>
                <div className="font-display text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                  Apna App Banayein
                </div>
              </div>
            </div>
            <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-all shrink-0" />
          </button>

          <button
            type="button"
            onClick={() =>
              handleActionTap(() => {
                onOpenApp('photo_video');
              })
            }
            className="group smooth-card text-left rounded-xl border border-slate-200/70 dark:border-slate-800/80 bg-slate-50/90 dark:bg-slate-900/75 hover:border-rose-500/50 hover:bg-rose-50/75 dark:hover:bg-rose-950/30 p-3.5 flex items-center justify-between gap-2.5 min-h-[68px]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-rose-500/12 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <Video className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                  03 · Media Studio
                </div>
                <div className="font-display text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                  HD Photo &amp; MP4
                </div>
              </div>
            </div>
            <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 group-hover:text-rose-600 dark:group-hover:text-rose-400 transition-all shrink-0" />
          </button>

          <button
            type="button"
            onClick={() =>
              handleActionTap(() => {
                onOpenTelescope();
              })
            }
            className="group smooth-card text-left rounded-xl border border-slate-200/70 dark:border-slate-800/80 bg-slate-50/90 dark:bg-slate-900/75 hover:border-sky-500/50 hover:bg-sky-50/75 dark:hover:bg-sky-950/30 p-3.5 flex items-center justify-between gap-2.5 min-h-[68px]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                <Telescope className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-semibold text-sky-600 dark:text-sky-400 tabular-nums">
                  04 · Smart Optics
                </div>
                <div className="font-display text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                  Telescope Camera
                </div>
              </div>
            </div>
            <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-all shrink-0" />
          </button>
        </div>

        {/* Bottom Footnote: All 25+ Features Shortcut + Quick Finder + 1-Tap Magic Start */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-0.5">
          <div className="flex items-center gap-2 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
            <Volume2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>
              Sirf shaant instrumental music (koi bolne ki aawaz nahi) · Independent Indian AI
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                handleActionTap(() => {
                  onOpenQuickFinder();
                })
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-blue-500/60 transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
            >
              <Compass className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>Find Any Feature (⌘K)</span>
            </button>

            <button
              type="button"
              onClick={() =>
                handleActionTap(() => {
                  onOpenAppsHub();
                })
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
            >
              <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
              <span>All 42 Apps</span>
            </button>

            <button
              type="button"
              onClick={() =>
                handleActionTap(() => {
                  welcomeMusicEngine.start();
                  onStartQuickChat(
                    'Namaste INDIA! Mujhe sabse pehle 3 aisi amazing cheezein karke dikhao jisse mera aaj ka din aasan ho jaye.'
                  );
                })
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 dark:bg-white px-3.5 py-2 text-xs font-semibold text-white dark:text-slate-900 hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 min-h-[38px]"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>1-Tap Start with Music</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
