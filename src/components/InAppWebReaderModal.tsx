import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  ExternalLink,
  Globe,
  Languages,
  Link2,
  Loader2,
  Rocket,
  Sparkles,
  X,
} from 'lucide-react';
import { MarkdownRenderer } from './MarkdownRenderer';
import { createUniversalShareLink } from '../utils/universalLinkClient';

interface ReaderArticle {
  url: string;
  domain: string;
  title: string;
  siteName: string;
  description: string;
  imageUrl: string | null;
  paragraphs: string[];
  textContent: string;
  links: Array<{ text: string; url: string }>;
  embedAllowed: boolean;
}

interface InAppWebReaderModalProps {
  initialUrl: string;
  initialTitle?: string;
  language?: string;
  onClose: () => void;
  onOpenAsAppRunner?: (url: string) => void;
}

const BOOKMARKS_KEY = 'india_web_bookmarks_v1';

function safeReadBookmarks(): Array<{ url: string; title: string; savedAt: number }> {
  try {
    const raw = localStorage.getItem(BOOKMARKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 30) : [];
  } catch {
    return [];
  }
}

export const InAppWebReaderModal: React.FC<InAppWebReaderModalProps> = ({
  initialUrl,
  initialTitle,
  language = 'hinglish',
  onClose,
  onOpenAsAppRunner,
}) => {
  const [urlInput, setUrlInput] = useState(initialUrl);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [article, setArticle] = useState<ReaderArticle | null>(null);
  const [tab, setTab] = useState<'reader' | 'live' | 'ai'>('reader');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiOutput, setAiOutput] = useState<string | null>(null);
  const [bookmarks, setBookmarks] = useState(safeReadBookmarks);
  const [shareUrl, setShareUrl] = useState<string | null>(null);

  const loadPage = async (target: string) => {
    const clean = target.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    setAiOutput(null);
    setShareUrl(null);
    try {
      const res = await fetch('/api/browser/fetch-page', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: clean }),
      });
      const data = (await res.json()) as ReaderArticle & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not load webpage safely.');
      }
      setArticle(data);
      setUrlInput(data.url || clean);
      setTab('reader');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read URL.');
      setArticle(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPage(initialUrl);
  }, [initialUrl]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const runAiBrief = async (mode: 'summary' | 'translate') => {
    if (!article) return;
    setAiLoading(true);
    setTab('ai');
    try {
      const res = await fetch('/api/browser/summarize-page', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: article.url,
          title: article.title,
          textContent: article.textContent,
          language: mode === 'translate' ? (language === 'en' ? 'hinglish' : language) : language,
          mode,
        }),
      });
      const data = (await res.json()) as { summary?: string; error?: string };
      if (!res.ok) throw new Error(data.error || 'AI brief failed.');
      setAiOutput(data.summary || '');
    } catch (err) {
      setAiOutput(err instanceof Error ? err.message : 'Could not summarize page.');
    } finally {
      setAiLoading(false);
    }
  };

  const isBookmarked = Boolean(article && bookmarks.some((b) => b.url === article.url));
  const toggleBookmark = () => {
    if (!article) return;
    const next = isBookmarked
      ? bookmarks.filter((b) => b.url !== article.url)
      : [{ url: article.url, title: article.title, savedAt: Date.now() }, ...bookmarks].slice(0, 30);
    setBookmarks(next);
    try {
      localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleMakeLink = async () => {
    if (!article) return;
    try {
      const created = await createUniversalShareLink({
        kind: 'url',
        title: article.title,
        description: article.description,
        payload: { url: article.url, text: article.textContent.slice(0, 1500) },
      });
      setShareUrl(created.shareUrl);
      await navigator.clipboard?.writeText(created.shareUrl).catch(() => {});
    } catch {
      // ignore
    }
  };

  const safeDisplayHref =
    article?.url && /^https?:\/\//i.test(article.url) ? article.url : initialUrl;

  return (
    <div className="fixed inset-0 z-[130] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-4xl h-[92dvh] rounded-2xl border border-slate-200 dark:border-sky-400/25 bg-white dark:bg-[#060E22] shadow-2xl flex flex-col overflow-hidden">
        <div className="india-sovereign-hairline h-[2px] w-full shrink-0" />

        {/* Browser Bar */}
        <header className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2 bg-slate-50 dark:bg-[#0A1532] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Globe className="w-4 h-4 text-sky-500 shrink-0" />
            <span className="text-xs font-bold tracking-wide text-slate-900 dark:text-white shrink-0">
              INDIA Reader
            </span>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadPage(urlInput);
            }}
            className="flex-1 min-w-[180px] flex items-center gap-1.5"
          >
            <input
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              className="flex-1 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-mono text-slate-800 dark:text-sky-100 focus:outline-none focus:ring-1 focus:ring-sky-500"
              aria-label="Page URL"
            />
            <button
              type="submit"
              className="h-9 px-3 rounded-lg bg-slate-900 dark:bg-sky-600 text-white text-xs font-semibold shrink-0"
            >
              Go
            </button>
          </form>

          <div className="flex items-center gap-1.5 shrink-0">
            {article && (
              <>
                <button
                  type="button"
                  onClick={toggleBookmark}
                  className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 text-xs"
                  title="Bookmark inside INDIA"
                >
                  {isBookmarked ? (
                    <BookmarkCheck className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Bookmark className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void handleMakeLink()}
                  className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 text-xs"
                  title="Create INDIA Share Link"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{shareUrl ? 'Copied' : 'Link'}</span>
                </button>
              </>
            )}
            {onOpenAsAppRunner && (
              <button
                type="button"
                onClick={() => onOpenAsAppRunner(safeDisplayHref)}
                className="h-9 px-2.5 rounded-lg border border-amber-400/50 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1"
                title="Run in App Runner"
              >
                <Rocket className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Run as App</span>
              </button>
            )}
            <a
              href={safeDisplayHref}
              target="_blank"
              rel="noopener noreferrer"
              className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center"
              title="Open external browser"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close reader"
              className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Sub-Toolbar */}
        <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#071128] shrink-0">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTab('reader')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                tab === 'reader'
                  ? 'bg-slate-900 dark:bg-sky-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Clean Reader
            </button>
            {article?.embedAllowed && (
              <button
                type="button"
                onClick={() => setTab('live')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  tab === 'live'
                    ? 'bg-slate-900 dark:bg-sky-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                Live Page Frame
              </button>
            )}
            <button
              type="button"
              onClick={() => (aiOutput ? setTab('ai') : void runAiBrief('summary'))}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
                tab === 'ai'
                  ? 'bg-emerald-600 text-white'
                  : 'border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Summary</span>
            </button>
            <button
              type="button"
              onClick={() => void runAiBrief('translate')}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
            >
              <Languages className="w-3.5 h-3.5 text-sky-500" />
              <span>Bhasha Translate</span>
            </button>
          </div>
          {article && (
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
              {article.siteName} · {article.domain}
            </span>
          )}
        </div>

        {/* Main Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
              <span className="text-xs font-medium">
                Reading {initialTitle || urlInput} safely inside INDIA...
              </span>
            </div>
          ) : error ? (
            <div className="max-w-lg mx-auto rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-5 space-y-3 text-center">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{error}</p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Kuch websites automated preview block karti hain. Aap isse AI Summary me padh sakte hain ya external browser me khol sakte hain.
              </p>
              <div className="flex justify-center gap-2">
                <a
                  href={safeDisplayHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-sky-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Website</span>
                </a>
              </div>
            </div>
          ) : tab === 'live' && article?.embedAllowed ? (
            <iframe
              title={article.title}
              src={article.url}
              sandbox="allow-scripts allow-forms allow-popups"
              className="w-full h-full min-h-[500px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white"
            />
          ) : tab === 'ai' ? (
            <div className="max-w-3xl mx-auto space-y-4">
              {aiLoading ? (
                <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-500">
                  <Loader2 className="w-5 h-5 animate-spin text-emerald-500" />
                  <span className="text-xs">Preparing clean {language} brief...</span>
                </div>
              ) : (
                <MarkdownRenderer content={aiOutput || ''} />
              )}
            </div>
          ) : article ? (
            <article className="max-w-3xl mx-auto space-y-4">
              <div className="space-y-2 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div className="text-[11px] font-mono text-sky-600 dark:text-sky-400">
                  {article.siteName} · Reader Mode
                </div>
                <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">
                  {article.title}
                </h1>
                {article.description && (
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {article.description}
                  </p>
                )}
              </div>

              {article.imageUrl && /^https?:\/\//i.test(article.imageUrl) && (
                <img
                  src={article.imageUrl}
                  alt={article.title}
                  className="w-full max-h-72 object-cover rounded-xl border border-slate-200 dark:border-slate-800"
                />
              )}

              <div className="space-y-3 text-sm sm:text-[15px] text-slate-800 dark:text-slate-200 leading-relaxed">
                {article.paragraphs.map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </div>

              {article.links.length > 0 && (
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Links Inside This Page
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {article.links.map((lk, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => void loadPage(lk.url)}
                        className="text-left rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs text-sky-700 dark:text-sky-300 hover:border-sky-500 truncate"
                      >
                        {lk.text}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </article>
          ) : null}
        </div>
      </div>
    </div>
  );
};
