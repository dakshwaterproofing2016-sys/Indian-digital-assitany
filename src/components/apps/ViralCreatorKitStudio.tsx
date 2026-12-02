import React, { useEffect, useState } from 'react';
import {
  Check,
  Clapperboard,
  Copy,
  Flame,
  Loader2,
  Play,
  Square,
  Sparkles,
} from 'lucide-react';
import { resilientJsonFetch } from '../../utils/resilientFetch';
import { recordStreakAction } from '../../utils/superFeaturesStore';

interface ScriptBeat {
  time: string;
  line: string;
  visualTip: string;
}

interface CreatorKitData {
  hooks: string[];
  scriptBeats: ScriptBeat[];
  thumbnailTexts: string[];
  caption: string;
  hashtags: string[];
}

export const ViralCreatorKitStudio: React.FC<{ language: string }> = ({ language }) => {
  const [topic, setTopic] = useState('');
  const [platform, setPlatform] = useState<'Instagram Reels' | 'YouTube Shorts' | 'LinkedIn'>('Instagram Reels');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [kit, setKit] = useState<CreatorKitData | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Auto-Scrolling Teleprompter state
  const [prompterActive, setPrompterActive] = useState(false);
  const [activeBeatIdx, setActiveBeatIdx] = useState(0);

  useEffect(() => {
    if (!prompterActive || !kit?.scriptBeats?.length) return;
    const timer = window.setInterval(() => {
      setActiveBeatIdx((idx) => {
        if (idx + 1 >= kit.scriptBeats.length) {
          setPrompterActive(false);
          return 0;
        }
        return idx + 1;
      });
    }, 4500);
    return () => window.clearInterval(timer);
  }, [prompterActive, kit]);

  const generateKit = async () => {
    if (!topic.trim()) {
      setError('Apni video ya Reel ka topic likhein.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await resilientJsonFetch<CreatorKitData & { error?: string }>(
        '/api/features/creator-kit',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topic: topic.trim(),
            platform,
            language: language === 'mirror' ? 'hinglish' : language,
          }),
        }
      );
      if (!Array.isArray(data?.hooks)) {
        throw new Error(data?.error || 'Could not generate creator kit.');
      }
      setKit(data);
      setActiveBeatIdx(0);
      setPrompterActive(false);
      recordStreakAction('creator_kit');
    } catch (err: any) {
      setError(err?.message || 'Creator kit banane me problem aayi.');
    } finally {
      setLoading(false);
    }
  };

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 sm:p-5 space-y-4">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Clapperboard className="w-5 h-5 text-rose-500" />
            <span>Reels &amp; Shorts Viral Creator Kit + Teleprompter</span>
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            3-second viral hook, timed camera teleprompter script, thumbnail text aur trending hashtags ek click me.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Topic likhein (e.g., 5000 rupaye me chhota business kaise shuru karein)"
            className="flex-1 h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white"
          />
          <select
            value={platform}
            onChange={(e) => setPlatform(e.target.value as typeof platform)}
            className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
          >
            <option value="Instagram Reels">Instagram Reels</option>
            <option value="YouTube Shorts">YouTube Shorts</option>
            <option value="LinkedIn">LinkedIn Video</option>
          </select>
          <button
            type="button"
            disabled={loading}
            onClick={generateKit}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white px-5 h-11 text-sm font-semibold shrink-0"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>{loading ? 'Writing Kit...' : 'Generate Viral Kit'}</span>
          </button>
        </div>

        {error && <div className="text-xs text-red-600 dark:text-red-400">{error}</div>}
      </div>

      {kit && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Hooks + Thumbnail + Caption */}
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 space-y-2.5">
              <div className="text-xs font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                <Flame className="w-4 h-4" />
                <span>3-Second Viral Opening Hooks</span>
              </div>
              {kit.hooks.map((hook, i) => (
                <div
                  key={i}
                  className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3 flex items-start justify-between gap-2 text-xs text-slate-800 dark:text-slate-100"
                >
                  <span>&ldquo;{hook}&rdquo;</span>
                  <button
                    type="button"
                    onClick={() => copyText(`hook-${i}`, hook)}
                    className="p-1 text-slate-400 hover:text-blue-500 shrink-0"
                  >
                    {copiedKey === `hook-${i}` ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 space-y-3">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Thumbnail Cover Texts &amp; Caption
              </div>
              <div className="flex flex-wrap gap-2">
                {kit.thumbnailTexts.map((t, i) => (
                  <span
                    key={i}
                    className="rounded-lg bg-slate-900 dark:bg-amber-500/20 text-white dark:text-amber-300 px-3 py-1.5 text-xs font-bold"
                  >
                    {t}
                  </span>
                ))}
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-3 text-xs text-slate-700 dark:text-slate-200 space-y-2">
                <p>{kit.caption}</p>
                <p className="text-blue-600 dark:text-blue-400 font-medium">{kit.hashtags.join(' ')}</p>
                <button
                  type="button"
                  onClick={() => copyText('cap', `${kit.caption}\n\n${kit.hashtags.join(' ')}`)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-blue-500"
                >
                  {copiedKey === 'cap' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'cap' ? 'Caption Copied' : 'Copy Caption + Hashtags'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Teleprompter Script */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-blue-600 dark:text-blue-400">
                Camera Teleprompter Script
              </div>
              <button
                type="button"
                onClick={() => {
                  if (prompterActive) {
                    setPrompterActive(false);
                  } else {
                    setActiveBeatIdx(0);
                    setPrompterActive(true);
                  }
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white ${
                  prompterActive ? 'bg-red-600' : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {prompterActive ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{prompterActive ? 'Stop Prompter' : 'Start Teleprompter'}</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {kit.scriptBeats.map((beat, idx) => {
                const active = prompterActive && activeBeatIdx === idx;
                return (
                  <div
                    key={idx}
                    onClick={() => setActiveBeatIdx(idx)}
                    className={`rounded-xl border p-3.5 transition-all cursor-pointer ${
                      active
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 scale-[1.01]'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                      <span>{beat.time}</span>
                      <span className="text-amber-600 dark:text-amber-400">Tip: {beat.visualTip}</span>
                    </div>
                    <div className="text-sm sm:text-base font-medium text-slate-900 dark:text-white leading-relaxed">
                      {beat.line}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
