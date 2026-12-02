import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  Link2,
  Loader2,
  Play,
  Save,
  Search,
  Sparkles,
  Video,
} from 'lucide-react';
import { LanguagePreference } from '../../types/aether';
import { resilientJsonFetch } from '../../utils/resilientFetch';
import { MarkdownRenderer } from '../MarkdownRenderer';
import { createUniversalShareLink } from '../../utils/universalLinkClient';

interface WatchLearnStudioProps {
  language: LanguagePreference;
  onError?: (msg: string | null) => void;
}

interface HubVideoItem {
  title: string;
  creator: string;
  durationHint?: string;
  description: string;
  watchUrl?: string;
  category?: string;
}

const TOPICS = [
  'AI & Future Tech India',
  'UPSC & Govt Exam Revision',
  'Web Coding & App Building',
  'Small Business & Dukaan Growth',
  'Science & Space Discoveries',
  'Kisan Smart Farming',
];

function extractYtId(rawUrl: string): string | null {
  try {
    const u = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`);
    if (u.hostname.includes('youtu.be')) return u.pathname.replace(/^\/+/, '').split('/')[0] || null;
    if (u.hostname.includes('youtube.com')) {
      const v = u.searchParams.get('v');
      if (v) return v;
      const parts = u.pathname.split('/').filter(Boolean);
      if (['shorts', 'embed', 'live'].includes(parts[0] || '')) return parts[1] || null;
    }
    return null;
  } catch {
    return null;
  }
}

export const WatchLearnStudio: React.FC<WatchLearnStudioProps> = ({ language, onError }) => {
  const [tab, setTab] = useState<'hub' | 'summarizer'>('hub');
  const [topic, setTopic] = useState(TOPICS[0]);
  const [videos, setVideos] = useState<HubVideoItem[]>([]);
  const [hubLoading, setHubLoading] = useState(false);

  const [videoUrl, setVideoUrl] = useState('');
  const [question, setQuestion] = useState('');
  const [sumLoading, setSumLoading] = useState(false);
  const [sumResult, setSumResult] = useState<{
    title: string;
    author?: string;
    youtubeId?: string | null;
    summaryMarkdown: string;
  } | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [linkUrl, setLinkUrl] = useState<string | null>(null);

  const activeYtId = useMemo(
    () => sumResult?.youtubeId || extractYtId(videoUrl),
    [sumResult?.youtubeId, videoUrl]
  );

  const loadTopicVideos = async (targetTopic: string) => {
    setTopic(targetTopic);
    setHubLoading(true);
    onError?.(null);
    try {
      const data = await resilientJsonFetch<{ videos: HubVideoItem[] }>('/api/media/video-hub', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: targetTopic, language }),
      });
      setVideos(data.videos || []);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Video hub load failed.');
    } finally {
      setHubLoading(false);
    }
  };

  useEffect(() => {
    void loadTopicVideos(TOPICS[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const summarizeVideo = async (overrideUrl?: string) => {
    const clean = (overrideUrl ?? videoUrl).trim();
    if (!clean) return;
    setVideoUrl(clean);
    setTab('summarizer');
    setSumLoading(true);
    setLinkUrl(null);
    setSavedNotice(null);
    onError?.(null);
    try {
      const res = await resilientJsonFetch<{
        title: string;
        author?: string;
        youtubeId?: string | null;
        summaryMarkdown: string;
      }>('/api/media/summarize-video-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: clean, question: question.trim(), language }),
      });
      setSumResult(res);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Video summarize failed.');
    } finally {
      setSumLoading(false);
    }
  };

  const handleSaveToKeepNotes = () => {
    if (!sumResult) return;
    try {
      const key = 'india_keep_notes_v1';
      const raw = localStorage.getItem(key);
      const list = raw ? (JSON.parse(raw) as any[]) : [];
      list.unshift({
        id: `note_${Date.now()}`,
        title: `Video Notes: ${sumResult.title}`.slice(0, 100),
        body: sumResult.summaryMarkdown.slice(0, 6000),
        updatedAt: Date.now(),
        color: 'sky',
      });
      localStorage.setItem(key, JSON.stringify(list.slice(0, 40)));
      setSavedNotice('Keep Notes me save ho gaya!');
    } catch {
      setSavedNotice('Note save error.');
    }
  };

  const handleMakeShareLink = async () => {
    if (!sumResult) return;
    try {
      const created = await createUniversalShareLink({
        kind: 'note',
        title: sumResult.title,
        description: 'INDIA Watch & Learn Video Summary',
        payload: {
          text: sumResult.summaryMarkdown,
          url: videoUrl || undefined,
        },
      });
      setLinkUrl(created.shareUrl);
      await navigator.clipboard?.writeText(created.shareUrl).catch(() => {});
      setSavedNotice('Share link copied!');
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 dark:border-sky-400/20 bg-white dark:bg-[#07132E] p-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('hub')}
            className={`h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
              tab === 'hub'
                ? 'bg-slate-900 dark:bg-rose-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Video className="w-4 h-4" />
            <span>Watch & Learn Hub</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('summarizer')}
            className={`h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
              tab === 'summarizer'
                ? 'bg-slate-900 dark:bg-rose-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>Video URL Summarizer</span>
          </button>
        </div>
        {savedNotice && <span className="text-xs font-semibold text-emerald-500">{savedNotice}</span>}
      </div>

      {tab === 'hub' ? (
        <div className="space-y-4">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {TOPICS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => void loadTopicVideos(t)}
                className={`h-9 px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                  topic === t
                    ? 'border-rose-600 bg-rose-600 text-white'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#07132E] text-slate-700 dark:text-slate-200'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadTopicVideos(topic);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Search any video topic to study..."
              className="flex-1 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs sm:text-sm"
            />
            <button
              type="submit"
              disabled={hubLoading}
              className="h-10 px-4 rounded-xl bg-rose-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Find Videos</span>
            </button>
          </form>

          {hubLoading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin text-rose-500" />
              <span className="text-xs">Loading grounded educational videos...</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {videos.map((v, idx) => (
                <div
                  key={`${v.title}-${idx}`}
                  className="rounded-2xl border border-slate-200 dark:border-sky-400/20 bg-white dark:bg-[#07132E] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-rose-600 dark:text-rose-400">
                      <span className="truncate">{v.creator}</span>
                      {v.durationHint && <span>{v.durationHint}</span>}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2">
                      {v.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3">
                      {v.description}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    {v.watchUrl && /^https?:\/\//i.test(v.watchUrl) && (
                      <>
                        <button
                          type="button"
                          onClick={() => void summarizeVideo(v.watchUrl)}
                          className="flex-1 h-9 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>Study & Summarize</span>
                        </button>
                        <a
                          href={v.watchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void summarizeVideo();
            }}
            className="rounded-2xl border border-slate-200 dark:border-sky-400/20 bg-white dark:bg-[#07132E] p-4 space-y-3"
          >
            <input
              type="url"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="Paste YouTube, lecture, reel, or any video webpage URL..."
              className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-xs sm:text-sm"
            />
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Focus goal (e.g. 'Exam revision notes & chapters Hindi me')..."
                className="flex-1 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs sm:text-sm"
              />
              <button
                type="submit"
                disabled={sumLoading || !videoUrl.trim()}
                className="h-10 px-5 rounded-xl bg-rose-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {sumLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                <span>{sumLoading ? 'Summarizing...' : 'Summarize Video'}</span>
              </button>
            </div>
          </form>

          {(activeYtId || sumResult) && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {activeYtId && (
                <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-black aspect-video">
                  <iframe
                    title="Watch Video"
                    src={`https://www.youtube-nocookie.com/embed/${activeYtId}`}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="w-full h-full border-0"
                  />
                </div>
              )}

              <div
                className={`${
                  activeYtId ? 'lg:col-span-7' : 'lg:col-span-12'
                } rounded-2xl border border-slate-200 dark:border-sky-400/20 bg-white dark:bg-[#07132E] p-5 space-y-3`}
              >
                {sumLoading ? (
                  <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin text-rose-500" />
                    <span>Building Hinglish chapters & takeaways...</span>
                  </div>
                ) : sumResult ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          {sumResult.title}
                        </h3>
                        {sumResult.author && (
                          <div className="text-[11px] text-slate-500">{sumResult.author}</div>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleSaveToKeepNotes}
                          className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <Save className="w-3.5 h-3.5 text-emerald-500" />
                          <span>Save Notes</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleMakeShareLink()}
                          className="h-8 px-3 rounded-lg bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          <span>{linkUrl ? 'Link Copied' : 'Make Link'}</span>
                        </button>
                      </div>
                    </div>
                    <MarkdownRenderer content={sumResult.summaryMarkdown} />
                  </>
                ) : null}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
