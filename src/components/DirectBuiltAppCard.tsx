import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { type User } from 'firebase/auth';
import {
  Blocks,
  Check,
  Copy,
  Download,
  Link2,
  Loader2,
  Maximize2,
  Minimize2,
  Play,
  Save,
  Share2,
  Wand2,
} from 'lucide-react';
import { DirectGeneratedApp } from '../types/aether';
import { publishMiniApp } from '../utils/publishedAppsStore';
import {
  downloadBuiltAppHtml,
  saveBuiltAppToLibrary,
} from './apps/AppBuilderStudio';

interface DirectBuiltAppCardProps {
  app: DirectGeneratedApp;
  currentUser?: User | null;
  lockInDevice?: boolean;
  onOpenInBuilder: (app: DirectGeneratedApp) => void;
}

export const DirectBuiltAppCard: React.FC<DirectBuiltAppCardProps> = ({
  app,
  currentUser = null,
  lockInDevice = false,
  onOpenInBuilder,
}) => {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [saved, setSaved] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreen]);

  const handleSave = () => {
    saveBuiltAppToLibrary(app);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2000);
  };

  const cardNode = (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-[120] bg-white dark:bg-slate-950 flex flex-col'
          : 'rounded-2xl border border-indigo-200 dark:border-indigo-900/70 bg-white dark:bg-[#0E1420] overflow-hidden shadow-md my-2'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/90 px-3.5 py-2.5 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <Blocks className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {app.title}
              </span>
              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                Live
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {app.tagline}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleSave}
            className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            {saved ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Save className="w-3.5 h-3.5" />}
            <span>{saved ? 'Saved' : 'Save'}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenInBuilder(app)}
            className="h-8 px-2.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>Open in Studio</span>
          </button>

          <button
            type="button"
            onClick={() => downloadBuiltAppHtml(app)}
            className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center"
            title="Download App HTML"
          >
            <Download className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={async () => {
              if (sharing) return;
              setSharing(true);
              try {
                const res = await publishMiniApp(app, currentUser, lockInDevice);
                setShareUrl(res.shareUrl);
                await navigator.clipboard.writeText(res.shareUrl).catch(() => {});
                setCopiedLink(true);
                window.setTimeout(() => setCopiedLink(false), 2000);
              } catch {
                // ignore
              } finally {
                setSharing(false);
              }
            }}
            disabled={sharing}
            className="h-8 px-2.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-xs font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1"
            title="Publish & copy shareable live link"
          >
            {sharing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Share2 className="w-3.5 h-3.5" />}
            <span>{copiedLink ? 'Copied!' : 'Share'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen((f) => !f)}
            className="h-8 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white inline-flex items-center gap-1"
            aria-label={isFullscreen ? 'Exit app fullscreen' : 'Open app fullscreen'}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span>{isFullscreen ? 'Exit' : 'Use Full'}</span>
          </button>
        </div>
      </div>

      {shareUrl && (
        <div className="border-b border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-emerald-800 dark:text-emerald-200">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <Link2 className="w-3.5 h-3.5 shrink-0" />
            <span className="font-mono truncate">{shareUrl}</span>
          </div>
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(shareUrl).catch(() => {});
              setCopiedLink(true);
              window.setTimeout(() => setCopiedLink(false), 1800);
            }}
            className="h-7 px-2 rounded-md bg-emerald-600 text-white font-semibold inline-flex items-center gap-1 shrink-0"
          >
            {copiedLink ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            <span>{copiedLink ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      )}

      <div className={isFullscreen ? 'flex-1 min-h-0 bg-white' : 'h-[420px] sm:h-[460px] w-full bg-white'}>
        <iframe
          title={app.title}
          sandbox="allow-scripts allow-forms allow-modals"
          srcDoc={app.html}
          className="w-full h-full border-0 bg-white"
        />
      </div>
    </div>
  );

  return isFullscreen && typeof document !== 'undefined'
    ? createPortal(cardNode, document.body)
    : cardNode;
};
