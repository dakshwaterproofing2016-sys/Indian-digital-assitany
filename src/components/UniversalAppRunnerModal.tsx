import React, { useEffect, useState } from 'react';
import {
  Blocks,
  Check,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  MapPin,
  Maximize2,
  Minimize2,
  Monitor,
  Pin,
  PinOff,
  Rocket,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { DirectGeneratedApp } from '../types/aether';
import { fetchPublishedMiniApp } from '../utils/publishedAppsStore';
import {
  pinExternalApp,
  readPinnedExternalApps,
  unpinExternalApp,
  type UniversalLinkRecord,
} from '../utils/universalLinkClient';
import { MarkdownRenderer } from './MarkdownRenderer';

interface InspectedAppMeta {
  mode: 'india_mini_app' | 'india_shared_link' | 'iframe_app' | 'proxy_reader' | 'store_cloneable';
  finalUrl: string;
  domain?: string;
  title: string;
  description: string;
  siteName?: string;
  imageUrl?: string | null;
  embedAllowed?: boolean;
  appId?: string;
  linkId?: string;
  playPackageId?: string;
  paragraphs?: string[];
  links?: Array<{ text: string; url: string }>;
}

interface UniversalAppRunnerModalProps {
  targetUrl: string;
  onClose: () => void;
  onBuildCloneMiniApp?: (prompt: string) => void;
  onOpenMiniAppInBuilder?: (app: DirectGeneratedApp) => void;
}

export const UniversalAppRunnerModal: React.FC<UniversalAppRunnerModalProps> = ({
  targetUrl,
  onClose,
  onBuildCloneMiniApp,
  onOpenMiniAppInBuilder,
}) => {
  const [urlInput, setUrlInput] = useState(targetUrl);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [meta, setMeta] = useState<InspectedAppMeta | null>(null);
  const [miniApp, setMiniApp] = useState<DirectGeneratedApp | null>(null);
  const [sharedLink, setSharedLink] = useState<UniversalLinkRecord | null>(null);
  const [viewportMode, setViewportMode] = useState<'desktop' | 'mobile'>('desktop');
  const [fullscreen, setFullscreen] = useState(false);
  const [pinnedApps, setPinnedApps] = useState(readPinnedExternalApps);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [aiGuide, setAiGuide] = useState<string | null>(null);
  const [aiGuideLoading, setAiGuideLoading] = useState(false);

  const inspectAndLaunch = async (rawTarget: string) => {
    const clean = rawTarget.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    setMeta(null);
    setMiniApp(null);
    setSharedLink(null);
    setAiGuide(null);

    try {
      const res = await fetch('/api/apps/inspect-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: clean }),
      });
      const data = (await res.json()) as InspectedAppMeta & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not inspect app URL.');
      }
      setMeta(data);
      setUrlInput(data.finalUrl || clean);

      if (data.mode === 'india_mini_app' && data.appId) {
        const fetched = await fetchPublishedMiniApp(data.appId);
        if (!fetched) throw new Error('Yeh INDIA Mini-App link invalid ya expired hai.');
        setMiniApp(fetched);
      } else if (data.mode === 'india_shared_link' && data.linkId) {
        const lkRes = await fetch(`/api/links/${encodeURIComponent(data.linkId)}`);
        const lkData = (await lkRes.json()) as { link?: UniversalLinkRecord; error?: string };
        if (!lkRes.ok || !lkData.link) {
          throw new Error(lkData.error || 'Shared link nahi mila.');
        }
        setSharedLink(lkData.link);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'App runner error.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void inspectAndLaunch(targetUrl);
  }, [targetUrl]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const activeUrl = meta?.finalUrl || urlInput;
  const isPinned = pinnedApps.some((a) => a.url === activeUrl);

  const handleTogglePin = () => {
    if (!meta) return;
    if (isPinned) {
      setPinnedApps(unpinExternalApp(activeUrl));
    } else {
      setPinnedApps(
        pinExternalApp({
          title: meta.title || meta.domain || 'Web App',
          url: activeUrl,
          domain: meta.domain || 'india.app',
          description: meta.description,
        })
      );
    }
  };

  const handleFetchAiGuide = async () => {
    if (!meta || aiGuideLoading) return;
    setAiGuideLoading(true);
    try {
      const res = await fetch('/api/browser/summarize-page', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: /^https?:\/\//i.test(activeUrl) ? activeUrl : '',
          title: meta.title,
          textContent: [meta.title, meta.description, ...(meta.paragraphs || [])].join('\n\n'),
          language: 'hinglish',
          mode: 'summary',
        }),
      });
      const data = (await res.json()) as { summary?: string };
      setAiGuide(data.summary || 'Is app ko use karne ke liye screen par controls follow karein.');
    } catch {
      setAiGuide('App guide load nahi ho payi.');
    } finally {
      setAiGuideLoading(false);
    }
  };

  const safeExternalHref = /^https?:\/\//i.test(activeUrl) ? activeUrl : '#';

  return (
    <div className="fixed inset-0 z-[135] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-0 sm:p-3">
      <div
        className={`${
          fullscreen ? 'w-full h-[100dvh] rounded-none' : 'w-full max-w-6xl h-[94dvh] sm:rounded-2xl'
        } border border-sky-400/30 bg-white dark:bg-[#050C1F] shadow-2xl flex flex-col overflow-hidden`}
      >
        <div className="india-sovereign-hairline h-[2px] w-full shrink-0" />

        {/* App Runner Top Stage Bar */}
        <header className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#08132E] flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-500 via-blue-600 to-emerald-600 text-white flex items-center justify-center">
              <Rocket className="w-4 h-4" />
            </div>
            <span className="text-xs font-bold text-slate-900 dark:text-white">
              INDIA App Stage
            </span>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void inspectAndLaunch(urlInput);
            }}
            className="flex-1 min-w-[180px] flex items-center gap-1.5"
          >
            <input
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Paste any app link, PWA URL, or /?app=... link..."
              className="flex-1 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-mono text-slate-800 dark:text-sky-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
            <button
              type="submit"
              className="h-9 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shrink-0"
            >
              Chalao
            </button>
          </form>

          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
            {(meta?.mode === 'iframe_app' || meta?.mode === 'india_mini_app') && (
              <div className="hidden sm:inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-white dark:bg-slate-950">
                <button
                  type="button"
                  onClick={() => setViewportMode('desktop')}
                  className={`p-1.5 rounded ${
                    viewportMode === 'desktop'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                  title="Desktop frame"
                >
                  <Monitor className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewportMode('mobile')}
                  className={`p-1.5 rounded ${
                    viewportMode === 'mobile'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                  title="Phone frame"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {meta && (
              <button
                type="button"
                onClick={handleTogglePin}
                className={`h-9 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 ${
                  isPinned
                    ? 'border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {isPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                <span className="hidden md:inline">{isPinned ? 'Pinned' : 'Pin App'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleFetchAiGuide()}
              disabled={!meta || aiGuideLoading}
              className="h-9 px-2.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-45"
            >
              {aiGuideLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span className="hidden md:inline">AI Guide</span>
            </button>

            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard?.writeText(activeUrl).catch(() => {});
                setCopiedUrl(true);
                window.setTimeout(() => setCopiedUrl(false), 1600);
              }}
              className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-center gap-1 text-xs"
              title="Copy App URL"
            >
              {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => setFullscreen((f) => !f)}
              className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300"
              aria-label="Toggle fullscreen"
            >
              {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-rose-500/10 hover:text-rose-500"
              aria-label="Close app stage"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Optional AI Guide Drawer */}
        {aiGuide && (
          <div className="border-b border-emerald-500/30 bg-emerald-50/90 dark:bg-emerald-950/35 px-4 py-3 flex items-start justify-between gap-3 max-h-48 overflow-y-auto shrink-0">
            <div className="text-xs flex-1">
              <MarkdownRenderer content={aiGuide} />
            </div>
            <button
              type="button"
              onClick={() => setAiGuide(null)}
              className="p-1 text-slate-500 hover:text-slate-800 dark:hover:text-white shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Stage Area */}
        <div className="flex-1 min-h-0 overflow-y-auto bg-slate-100 dark:bg-[#030712] flex flex-col">
          {loading ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 text-slate-500">
              <Loader2 className="w-7 h-7 animate-spin text-blue-500" />
              <span className="text-xs font-medium">Inspecting & launching app inside INDIA Stage...</span>
            </div>
          ) : error ? (
            <div className="m-auto max-w-md rounded-2xl border border-rose-300 dark:border-rose-900/60 bg-white dark:bg-slate-900 p-6 text-center space-y-3">
              <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">{error}</p>
              <button
                type="button"
                onClick={() => void inspectAndLaunch(urlInput)}
                className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold"
              >
                Retry
              </button>
            </div>
          ) : miniApp ? (
            <div className="flex-1 flex flex-col min-h-0 p-2 sm:p-4 items-center">
              <div className="w-full max-w-5xl flex items-center justify-between gap-2 pb-2 text-xs">
                <div className="font-semibold text-slate-800 dark:text-white truncate">
                  {miniApp.title} · {miniApp.category}
                </div>
                {onOpenMiniAppInBuilder && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenMiniAppInBuilder(miniApp);
                      onClose();
                    }}
                    className="px-3 py-1 rounded-lg bg-indigo-600 text-white font-semibold inline-flex items-center gap-1"
                  >
                    <Blocks className="w-3.5 h-3.5" />
                    <span>Edit in App Studio</span>
                  </button>
                )}
              </div>
              <iframe
                title={miniApp.title}
                srcDoc={miniApp.html}
                sandbox="allow-scripts allow-forms allow-modals"
                className={`${
                  viewportMode === 'mobile' ? 'w-[390px] max-w-full rounded-3xl border-4 border-slate-800' : 'w-full max-w-5xl rounded-xl border border-slate-200 dark:border-slate-800'
                } flex-1 min-h-[480px] bg-white shadow-lg`}
              />
            </div>
          ) : sharedLink ? (
            <div className="max-w-3xl w-full mx-auto my-6 p-4 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                <div>
                  <div className="text-[11px] font-mono text-sky-600 dark:text-sky-400">
                    INDIA Link · {sharedLink.kind.toUpperCase()} · {sharedLink.views} views
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                    {sharedLink.title}
                  </h2>
                </div>
              </div>
              {sharedLink.description && (
                <p className="text-xs text-slate-500 dark:text-slate-400">{sharedLink.description}</p>
              )}
              {sharedLink.payload.html && (
                <iframe
                  title={sharedLink.title}
                  srcDoc={sharedLink.payload.html}
                  sandbox="allow-scripts allow-forms allow-modals"
                  className="w-full h-[480px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white"
                />
              )}
              {sharedLink.payload.dataUrl && sharedLink.kind === 'photo' && (
                <img
                  src={sharedLink.payload.dataUrl}
                  alt={sharedLink.title}
                  className="max-h-[420px] rounded-xl mx-auto object-contain"
                />
              )}
              {sharedLink.payload.dataUrl && sharedLink.kind === 'video' && (
                <video
                  src={sharedLink.payload.dataUrl}
                  controls
                  playsInline
                  className="w-full max-h-[420px] rounded-xl bg-black"
                />
              )}
              {sharedLink.payload.dataUrl && sharedLink.kind === 'audio' && (
                <audio src={sharedLink.payload.dataUrl} controls className="w-full" />
              )}
              {sharedLink.payload.text && (
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-4 border border-slate-200 dark:border-slate-800">
                  <MarkdownRenderer content={sharedLink.payload.text} />
                </div>
              )}
              {typeof sharedLink.payload.lat === 'number' && typeof sharedLink.payload.lon === 'number' && (
                <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-slate-800 dark:text-slate-100">
                    <MapPin className="w-4 h-4 text-emerald-500" />
                    <span>
                      {sharedLink.payload.placeLabel || 'Pinned Location'} ({sharedLink.payload.lat}, {sharedLink.payload.lon})
                    </span>
                  </div>
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${sharedLink.payload.lat}&mlon=${sharedLink.payload.lon}#map=15/${sharedLink.payload.lat}/${sharedLink.payload.lon}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                  >
                    Open Map
                  </a>
                </div>
              )}
              {sharedLink.payload.url && /^https?:\/\//i.test(sharedLink.payload.url) && (
                <button
                  type="button"
                  onClick={() => void inspectAndLaunch(sharedLink.payload.url!)}
                  className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Rocket className="w-3.5 h-3.5" />
                  <span>Run Target URL Inside Stage</span>
                </button>
              )}
            </div>
          ) : meta?.mode === 'iframe_app' ? (
            <div className="flex-1 flex flex-col min-h-0 p-2 sm:p-4 items-center">
              <div className="w-full max-w-6xl flex items-center justify-between gap-2 pb-2 text-xs text-slate-600 dark:text-slate-300">
                <span className="truncate font-medium">
                  Running live: <strong>{meta.title}</strong> ({meta.domain})
                </span>
                <a
                  href={safeExternalHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-blue-600 dark:text-cyan-400 hover:underline shrink-0"
                >
                  <span>Pop Out</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <iframe
                title={meta.title}
                src={meta.finalUrl}
                sandbox="allow-scripts allow-forms allow-popups"
                className={`${
                  viewportMode === 'mobile'
                    ? 'w-[390px] max-w-full rounded-3xl border-4 border-slate-800'
                    : 'w-full max-w-6xl rounded-xl border border-slate-200 dark:border-slate-800'
                } flex-1 min-h-[500px] bg-white shadow-xl`}
              />
            </div>
          ) : meta ? (
            /* Proxy Reader & Instant Interactive INDIA Mini-App Clone Stage */
            <div className="max-w-3xl w-full mx-auto my-6 px-4 space-y-4">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="text-[11px] font-mono text-amber-600 dark:text-amber-400">
                      {meta.mode === 'store_cloneable'
                        ? `Play Store App (${meta.playPackageId || meta.domain})`
                        : `Embedded View Restricted by ${meta.domain} · Safe App Bridge`}
                    </div>
                    <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                      {meta.title}
                    </h2>
                    {meta.description && (
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {meta.description}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  {onBuildCloneMiniApp && (
                    <button
                      type="button"
                      onClick={() => {
                        onBuildCloneMiniApp(
                          `Build a clean interactive working web mini-app inspired by "${meta.title}" (${meta.domain || ''}). Purpose: ${meta.description || meta.title}. Include full working controls, responsive UI, and offline-friendly state.`
                        );
                        onClose();
                      }}
                      className="h-10 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
                    >
                      <Blocks className="w-4 h-4" />
                      <span>Run Interactive Version Inside INDIA</span>
                    </button>
                  )}

                  <a
                    href={safeExternalHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Launch Original External App</span>
                  </a>
                </div>
              </div>

              {meta.paragraphs && meta.paragraphs.length > 0 && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Live Extracted App Content
                  </div>
                  {meta.paragraphs.slice(0, 10).map((p, idx) => (
                    <p key={idx}>{p}</p>
                  ))}
                </div>
              )}

              {meta.links && meta.links.length > 0 && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Actions & Screens Found
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {meta.links.map((lk, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => void inspectAndLaunch(lk.url)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs text-blue-600 dark:text-cyan-400 hover:border-blue-500"
                      >
                        <Link2 className="w-3 h-3 inline mr-1" />
                        {lk.text}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
