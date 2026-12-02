import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Laptop,
  Share,
  Share2,
  Smartphone,
  Tablet,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import indiaLogo from '../assets/images/india_app_logo_1794727269228.jpg';

type DeviceTab = 'laptop' | 'ipad' | 'phone';

export const UniversalAppLinkButton: React.FC<{
  compact?: boolean;
  variant?: 'sidebar' | 'hero';
}> = ({ compact = false, variant = 'sidebar' }) => {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isInIframe,
    isInAppBrowser,
    install,
  } = usePWAInstall();
  const [showModal, setShowModal] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [deviceTab, setDeviceTab] = useState<DeviceTab>(() => {
    if (typeof window === 'undefined') return 'phone';
    const w = window.innerWidth;
    if (w >= 1024) return 'laptop';
    if (w >= 768 || /iPad/i.test(navigator.userAgent)) return 'ipad';
    return 'phone';
  });

  const isDevPreview =
    typeof window !== 'undefined' && /^ais-dev-/i.test(window.location.hostname);

  const currentAppUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/` : '';

  const standaloneAppUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin.replace(/^(https?:\/\/)ais-dev-/i, '$1ais-pre-')}/`
      : '';

  const universalAppUrl = standaloneAppUrl || currentAppUrl;

  const handleCopyUrl = async () => {
    if (!universalAppUrl) return;
    try {
      await navigator.clipboard.writeText(universalAppUrl);
      setCopiedUrl(true);
      setShareNote('Link copy ho gaya! Ab Laptop, iPad ya Phone me paste karein.');
      window.setTimeout(() => setCopiedUrl(false), 2500);
    } catch {
      setShareNote('Link select karke copy karein.');
    }
  };

  const handleNativeShare = async () => {
    if (!universalAppUrl) return;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'INDIA — Intelligent Network Digital Indian Assistance',
          text: 'INDIA AI App ko Laptop, iPad aur Phone har jagah chalayein:',
          url: universalAppUrl,
        });
        setShareNote('Share sheet khul gaya.');
        return;
      } catch {
        // Fallback to copy
      }
    }
    await handleCopyUrl();
  };

  const handleOpenModalOrInstall = async () => {
    if (variant === 'sidebar' && isInstallable && !isInIframe && !isInAppBrowser && !isInstalled) {
      const ok = await install();
      if (ok) return;
    }
    setShowModal(true);
  };

  return (
    <>
      {variant === 'hero' ? (
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-[#101726]/90 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-blue-500/60 transition-colors min-h-[42px] whitespace-nowrap shrink-0"
        >
          <Share2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
          <span>Link · Laptop / iPad / Phone</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleOpenModalOrInstall()}
          className="w-full inline-flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
        >
          <span className="inline-flex items-center gap-2 truncate">
            {isInstalled ? (
              <Share2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            ) : isIOS ? (
              <Share className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            ) : (
              <Download className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            )}
            <span className="truncate">
              {compact
                ? isInstalled
                  ? 'Share Link'
                  : 'Install'
                : isInstalled
                ? 'App Link (Laptop · Pad · Phone)'
                : 'Install & Share App Link'}
            </span>
          </span>
          <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 shrink-0">
            All Devices
          </span>
        </button>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101726] p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl overflow-hidden shrink-0 border border-slate-200 dark:border-slate-700 bg-[#0B0F17]">
                  <img
                    src={indiaLogo}
                    alt="INDIA Logo"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover scale-[1.24]"
                  />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    INDIA Universal App Link
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Ek hi link se Laptop, iPad/Tablet aur Phone har jagah chalayein
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-2 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 min-w-[40px] min-h-[40px] flex items-center justify-center"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Universal Link Copy & Share Box */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Direct Universal Link (Save / Bookmark / Share)
                </span>
                <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                  Works Everywhere
                </span>
              </div>
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2">
                <span className="text-xs font-mono text-slate-800 dark:text-slate-200 truncate flex-1 select-all">
                  {universalAppUrl}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyUrl()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 px-3 py-2.5 text-xs font-semibold text-white transition-colors min-h-[42px]"
                >
                  {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedUrl ? 'Link Copied' : 'Copy Universal Link'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleNativeShare()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors min-h-[42px]"
                >
                  <Share2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Share Anywhere</span>
                </button>
              </div>
              {shareNote && (
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                  {shareNote}
                </p>
              )}
            </div>

            {(isInIframe || isDevPreview) && (
              <div className="rounded-xl border border-amber-300/70 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3 text-xs text-amber-800 dark:text-amber-200 space-y-1">
                <div className="font-semibold">Sirf INDIA Logo Ke Liye Zaroori Step:</div>
                <p>
                  Preview frame ke andar se browser shortcut banane par Google AI Studio aur Chrome ka logo dikh sakta hai. Sirf <strong>INDIA</strong> logo aur full-screen app ke liye neeche <strong>Open Standalone App</strong> dabayein, aur naye tab se <strong>Install App</strong> karein.
                </p>
              </div>
            )}

            {/* Device-Specific 1-Step Instructions */}
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900">
                {(
                  [
                    { id: 'laptop' as DeviceTab, label: 'Laptop / PC', Icon: Laptop },
                    { id: 'ipad' as DeviceTab, label: 'iPad / Tablet', Icon: Tablet },
                    { id: 'phone' as DeviceTab, label: 'Phone', Icon: Smartphone },
                  ]
                ).map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setDeviceTab(id)}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                      deviceTab === id
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              {deviceTab === 'laptop' && (
                <ol className="space-y-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  <li>1. Windows/Mac ke Chrome ya Edge browser me upar wala link kholein.</li>
                  <li>2. Address bar ke right me <strong>Install INDIA</strong> icon par click karein — desktop app ki tarah alag window me khulega!</li>
                  <li>3. Chahe toh bookmark bar par pin karke 1-click access rakhein.</li>
                </ol>
              )}

              {deviceTab === 'ipad' && (
                <ol className="space-y-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  <li>1. iPad / Android Tablet par <strong>Safari</strong> ya <strong>Chrome</strong> me upar wala link kholein.</li>
                  <li>2. iPad Safari me <strong>Share → Add to Home Screen</strong> chunein (Android Tablet par <strong>Install app</strong>).</li>
                  <li>3. Split-screen aur landscape/portrait dono modes me full-screen app chalega.</li>
                </ol>
              )}

              {deviceTab === 'phone' && (
                <ol className="space-y-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  <li>1. Phone browser (Chrome / Safari) me upar wala link kholein {isInAppBrowser ? '(⋮ → Open in Browser)' : ''}.</li>
                  <li>2. Chrome ke ⋮ menu me <strong>&ldquo;Install app&rdquo;</strong> ya iPhone Safari me <strong>Share → Add to Home Screen</strong> dabayein.</li>
                  <li>3. Home screen par sirf INDIA logo aayega — full-screen app bina Chrome bar ke khulega.</li>
                </ol>
              )}
            </div>

            {isInstallable && !isInIframe && !isInstalled && (
              <button
                type="button"
                onClick={() => void install()}
                className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors min-h-[44px]"
              >
                Install Standalone INDIA App
              </button>
            )}

            {(isInIframe || isDevPreview) && universalAppUrl && (
              <a
                href={universalAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full rounded-xl bg-slate-900 dark:bg-white py-2.5 text-sm font-semibold text-white dark:text-slate-900 hover:opacity-90 transition-opacity min-h-[44px] flex items-center justify-center"
              >
                Open Standalone App (No Preview Frame)
              </a>
            )}
          </div>
        </div>
      )}
    </>
  );
};

export const PWAInstallButton = UniversalAppLinkButton;
