import React, { useState } from 'react';
import { Award, Check, Copy, Flame, Gift, Share2, Sparkles, X } from 'lucide-react';
import { AccentTheme } from '../types/aether';
import { recordStreakAction, StreakState } from '../utils/superFeaturesStore';

interface StreakRewardsModalProps {
  open: boolean;
  onClose: () => void;
  streak: StreakState;
  currentAccent: AccentTheme;
  onSelectAccent: (theme: AccentTheme) => void;
  onStreakUpdated: (next: StreakState) => void;
  onOpenPromoteKit?: () => void;
}

const BADGE_META: Record<string, { title: string; desc: string }> = {
  first_step: { title: 'Shuruwat Badge', desc: 'INDIA par pehla kadam' },
  active_explorer: { title: 'Active Explorer', desc: '5+ smart actions completed' },
  power_creator: { title: 'Power Creator', desc: '15+ studios & AI tasks done' },
  streak_3: { title: '3-Day Streak', desc: 'Lagatar 3 din active' },
  streak_7: { title: '7-Day Champion', desc: 'Poore hafte ki lagatar streak' },
  ambassador: { title: 'INDIA Ambassador', desc: 'Apna app friends ko share kiya' },
  doc_analyst: { title: 'Doc Detective', desc: 'PDF/CSV deep analysis kiya' },
  creator_kit: { title: 'Viral Creator', desc: 'Reel/Shorts script banayi' },
};

const THEME_META: Array<{ id: AccentTheme; label: string; swatch: string }> = [
  { id: 'ocean', label: 'Obsidian Blue', swatch: 'bg-blue-600' },
  { id: 'saffron', label: 'Royal Saffron', swatch: 'bg-amber-500' },
  { id: 'emerald', label: 'Cosmic Emerald', swatch: 'bg-emerald-600' },
  { id: 'cyber', label: 'Neon Cyber', swatch: 'bg-violet-600' },
  { id: 'paper', label: 'Warm Paper', swatch: 'bg-stone-400' },
];

export const StreakRewardsModal: React.FC<StreakRewardsModalProps> = ({
  open,
  onClose,
  streak,
  currentAccent,
  onSelectAccent,
  onStreakUpdated,
  onOpenPromoteKit,
}) => {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const shareUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleShareReferral = async () => {
    const text = `Maine apna super-smart INDIA AI App banaya hai — Voice Call, 42 India Apps & Studios, Space Telescope, Khatabook aur App Builder sab ek jagah! Try karo: ${shareUrl}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'INDIA Super App', text, url: shareUrl });
      } catch {
        navigator.clipboard?.writeText(text).catch(() => {});
      }
    } else {
      navigator.clipboard?.writeText(text).catch(() => {});
    }
    const next = recordStreakAction('ambassador', true);
    onStreakUpdated(next);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-[80] bg-slate-950/60 flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-amber-500" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Daily Streak, Badges &amp; Theme Rewards
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 p-3">
            <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
              {streak.currentStreak}d
            </div>
            <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300">Active Streak</div>
          </div>
          <div className="rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50 p-3">
            <div className="text-2xl font-bold text-blue-600 dark:text-blue-400 tabular-nums">
              {streak.totalActions}
            </div>
            <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300">Smart Actions</div>
          </div>
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 p-3">
            <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {streak.unlockedBadges.length}
            </div>
            <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300">Badges Earned</div>
          </div>
        </div>

        {/* Share & Unlock */}
        <div className="rounded-2xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/60 dark:bg-blue-950/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-bold text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
              <Gift className="w-4 h-4" />
              <span>Share App &amp; Unlock Ambassador Badge</span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              Doston ke saath link share karke sabhi premium accent themes unlock rakhein.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleShareReferral}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 text-xs font-semibold"
            >
              {copied ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
              <span>{copied ? 'Link Shared!' : 'Share App Link'}</span>
            </button>
            {onOpenPromoteKit && (
              <button
                type="button"
                onClick={onOpenPromoteKit}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-400/50 bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-300 px-3 py-2.5 text-xs font-semibold"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Ad Posters Kit</span>
              </button>
            )}
          </div>
        </div>

        {/* Accent Theme Selector */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-blue-500" />
            <span>App Color Themes</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {THEME_META.map((t) => {
              const active = currentAccent === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectAccent(t.id)}
                  className={`rounded-xl border p-2.5 flex items-center gap-2 text-left text-xs font-medium transition-colors ${
                    active
                      ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30 text-slate-900 dark:text-white'
                      : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <span className={`w-4 h-4 rounded-full shrink-0 ${t.swatch}`} />
                  <span className="truncate">{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Badges */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
            <Award className="w-4 h-4 text-amber-500" />
            <span>Your Achievement Badges</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {Object.entries(BADGE_META).map(([id, meta]) => {
              const unlocked = streak.unlockedBadges.includes(id);
              return (
                <div
                  key={id}
                  className={`rounded-xl border p-2.5 text-xs ${
                    unlocked
                      ? 'border-amber-300/70 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20'
                      : 'border-slate-200 dark:border-slate-800 opacity-55'
                  }`}
                >
                  <div className="font-bold text-slate-900 dark:text-white">
                    {unlocked ? '✓ ' : '🔒 '}
                    {meta.title}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{meta.desc}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
