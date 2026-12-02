import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Code2,
  Copy,
  FileText,
  Globe,
  Image as ImageIcon,
  Link2,
  Loader2,
  MapPin,
  PinOff,
  QrCode,
  Rocket,
  Share2,
  Upload,
  Video,
} from 'lucide-react';
import {
  createUniversalShareLink,
  readCreatedLinksHistory,
  readPinnedExternalApps,
  unpinExternalApp,
  type UniversalLinkKind,
} from '../../utils/universalLinkClient';

interface UniversalLinkStudioProps {
  onLaunchAppUrl?: (url: string) => void;
  onError?: (msg: string | null) => void;
}

const LINK_TYPES: Array<{
  id: UniversalLinkKind;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'text', label: 'Text / Note', icon: FileText },
  { id: 'url', label: 'Website Link', icon: Globe },
  { id: 'photo', label: 'Photo / Poster', icon: ImageIcon },
  { id: 'video', label: 'Video / Audio', icon: Video },
  { id: 'mini_app', label: 'Mini-App HTML', icon: Code2 },
  { id: 'location', label: 'Map Location', icon: MapPin },
];

export const UniversalLinkStudio: React.FC<UniversalLinkStudioProps> = ({
  onLaunchAppUrl,
  onError,
}) => {
  const [studioTab, setStudioTab] = useState<'make_link' | 'run_app'>('make_link');
  const [kind, setKind] = useState<UniversalLinkKind>('text');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [textBody, setTextBody] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [htmlCode, setHtmlCode] = useState('');
  const [latVal, setLatVal] = useState('25.5941');
  const [lonVal, setLonVal] = useState('85.1376');
  const [placeLabel, setPlaceLabel] = useState('Patna Junction, Bihar');
  const [mediaDataUrl, setMediaDataUrl] = useState('');
  const [mediaFileName, setMediaFileName] = useState('');

  const [creating, setCreating] = useState(false);
  const [createdUrl, setCreatedUrl] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [history, setHistory] = useState(readCreatedLinksHistory);

  const [runAppInput, setRunAppInput] = useState('');
  const [pinnedApps, setPinnedApps] = useState(readPinnedExternalApps);

  useEffect(() => {
    if (!createdUrl) {
      setQrDataUrl(null);
      return;
    }
    void QRCode.toDataURL(createdUrl, {
      width: 220,
      margin: 1,
      color: { dark: '#0B132B', light: '#FFFFFF' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(null));
  }, [createdUrl]);

  const handleFileUpload = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 3.5 * 1024 * 1024) {
      onError?.('File 3.5 MB se chhoti chunein taki share link fast bane.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      if (res) {
        setMediaDataUrl(res);
        setMediaFileName(file.name);
        if (!title.trim()) {
          setTitle(file.name.replace(/\.[^.]+$/, ''));
        }
        if (file.type.startsWith('audio/')) setKind('audio');
        else if (file.type.startsWith('video/')) setKind('video');
        else if (file.type.startsWith('image/')) setKind('photo');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateLink = async (e: React.FormEvent) => {
    e.preventDefault();
    onError?.(null);
    setCreating(true);
    try {
      const payload: Record<string, unknown> = {};
      if (kind === 'text' || kind === 'note') {
        payload.text = textBody.trim();
      } else if (kind === 'url') {
        payload.url = targetUrl.trim();
        if (textBody.trim()) payload.text = textBody.trim();
      } else if (kind === 'photo' || kind === 'video' || kind === 'audio') {
        if (mediaDataUrl) payload.dataUrl = mediaDataUrl;
        if (targetUrl.trim()) payload.url = targetUrl.trim();
        if (textBody.trim()) payload.text = textBody.trim();
      } else if (kind === 'mini_app') {
        payload.html = htmlCode.trim();
      } else if (kind === 'location') {
        payload.lat = Number(latVal) || 25.5941;
        payload.lon = Number(lonVal) || 85.1376;
        payload.placeLabel = placeLabel.trim() || 'Shared Pin';
      }

      const result = await createUniversalShareLink({
        kind,
        title: title.trim() || 'INDIA Shared Item',
        description: description.trim(),
        payload,
      });
      setCreatedUrl(result.shareUrl);
      setHistory(readCreatedLinksHistory());
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Link nahi ban paya.');
    } finally {
      setCreating(false);
    }
  };

  const handleRunAppSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = runAppInput.trim();
    if (!clean) return;
    onLaunchAppUrl?.(clean);
  };

  return (
    <div className="space-y-5">
      {/* Studio Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-sky-400/20 bg-white dark:bg-[#07132E] p-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setStudioTab('make_link')}
            className={`h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
              studioTab === 'make_link'
                ? 'bg-slate-900 dark:bg-blue-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Link2 className="w-4 h-4" />
            <span>Kisi Bhi Chij Ka Link Banao</span>
          </button>
          <button
            type="button"
            onClick={() => setStudioTab('run_app')}
            className={`h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
              studioTab === 'run_app'
                ? 'bg-slate-900 dark:bg-emerald-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Rocket className="w-4 h-4" />
            <span>Koi Bhi App Link Chalao</span>
          </button>
        </div>
        <span className="text-[11px] font-mono text-slate-500 dark:text-sky-200/70">
          QR + Instant Share · Sandboxed App Stage
        </span>
      </div>

      {studioTab === 'make_link' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={handleCreateLink}
            className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-sky-400/20 bg-white dark:bg-[#07132E] p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-wrap gap-1.5">
              {LINK_TYPES.map((lt) => {
                const Icon = lt.icon;
                const active = kind === lt.id || (kind === 'audio' && lt.id === 'video');
                return (
                  <button
                    key={lt.id}
                    type="button"
                    onClick={() => setKind(lt.id)}
                    className={`h-9 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                      active
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{lt.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Link Title
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Dukaan Rate List, Exam Notes, Party Photo..."
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs sm:text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Short Note (optional)
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Link preview caption..."
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs sm:text-sm"
                />
              </div>
            </div>

            {(kind === 'text' || kind === 'note') && (
              <textarea
                rows={6}
                value={textBody}
                onChange={(e) => setTextBody(e.target.value)}
                placeholder="Yahan koi bhi message, price list, biodata, code, ya note likhein — iska instant shareable link ban jayega..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs sm:text-sm"
              />
            )}

            {kind === 'url' && (
              <div className="space-y-2">
                <input
                  type="url"
                  value={targetUrl}
                  onChange={(e) => setTargetUrl(e.target.value)}
                  placeholder="https://example.com"
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs sm:text-sm"
                />
                <textarea
                  rows={3}
                  value={textBody}
                  onChange={(e) => setTextBody(e.target.value)}
                  placeholder="Extra explanation or Hinglish note for people opening this link (optional)..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs sm:text-sm"
                />
              </div>
            )}

            {(kind === 'photo' || kind === 'video' || kind === 'audio') && (
              <div className="space-y-3">
                <label className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-5 cursor-pointer hover:border-blue-500 transition-colors">
                  <Upload className="w-5 h-5 text-blue-500 mb-1.5" />
                  <span className="text-xs font-semibold text-slate-800 dark:text-white">
                    {mediaFileName || 'Photo, Video ya Audio file upload karein (max 3.5 MB)'}
                  </span>
                  <input
                    type="file"
                    accept="image/*,video/*,audio/*"
                    onChange={(e) => handleFileUpload(e.target.files?.[0])}
                    className="hidden"
                  />
                </label>
                <input
                  type="url"
                  value={targetUrl}
                  onChange={(e) => setTargetUrl(e.target.value)}
                  placeholder="Ya kisi video/photo ka direct URL paste karein (optional)..."
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs sm:text-sm"
                />
              </div>
            )}

            {kind === 'mini_app' && (
              <textarea
                rows={7}
                value={htmlCode}
                onChange={(e) => setHtmlCode(e.target.value)}
                placeholder="Paste interactive HTML/CSS/JS mini-app code here to turn it into a playable INDIA app link..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs font-mono"
              />
            )}

            {kind === 'location' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={placeLabel}
                  onChange={(e) => setPlaceLabel(e.target.value)}
                  placeholder="Place name"
                  className="sm:col-span-3 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs sm:text-sm"
                />
                <input
                  type="text"
                  value={latVal}
                  onChange={(e) => setLatVal(e.target.value)}
                  placeholder="Latitude"
                  className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs font-mono"
                />
                <input
                  type="text"
                  value={lonVal}
                  onChange={(e) => setLonVal(e.target.value)}
                  placeholder="Longitude"
                  className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs font-mono"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={creating}
              className="w-full h-11 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
              <span>{creating ? 'Generating Link...' : 'Instant Share Link & QR Banao'}</span>
            </button>
          </form>

          {/* Output QR + History */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-sky-400/20 bg-white dark:bg-[#07132E] p-5 space-y-4">
              {createdUrl ? (
                <>
                  <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                    <Check className="w-4 h-4" />
                    <span>Aapka Universal Link Taiyaar Hai</span>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 font-mono text-xs break-all text-slate-800 dark:text-sky-200">
                    {createdUrl}
                  </div>
                  {qrDataUrl && (
                    <div className="flex flex-col items-center gap-2 py-2">
                      <img
                        src={qrDataUrl}
                        alt="Universal Link QR Code"
                        className="w-44 h-44 rounded-xl border border-slate-200 bg-white p-2"
                      />
                      <span className="text-[11px] text-slate-500">Scan to open inside INDIA</span>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard?.writeText(createdUrl).catch(() => {});
                        setCopied(true);
                        window.setTimeout(() => setCopied(false), 1800);
                      }}
                      className="flex-1 h-10 rounded-xl bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? 'Copied!' : 'Copy Link'}</span>
                    </button>
                    {onLaunchAppUrl && (
                      <button
                        type="button"
                        onClick={() => onLaunchAppUrl(createdUrl)}
                        className="h-10 px-4 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Rocket className="w-3.5 h-3.5" />
                        <span>Open Link</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (typeof navigator.share === 'function') {
                          void navigator.share({ title: title || 'INDIA Link', url: createdUrl }).catch(() => {});
                        }
                      }}
                      className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </>
              ) : (
                <div className="py-10 text-center space-y-2">
                  <QrCode className="w-10 h-10 text-blue-500 mx-auto" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Instant Universal Link + QR
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Kisi bhi note, photo, video, map pin ya HTML mini-app ka direct INDIA share link aur QR code turant banayein.
                  </p>
                </div>
              )}
            </div>

            {history.length > 0 && (
              <div className="rounded-2xl border border-slate-200 dark:border-sky-400/20 bg-white dark:bg-[#07132E] p-4 space-y-2.5">
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Recent Generated Links
                </div>
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {history.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-white truncate">
                          {item.title}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 truncate">
                          {item.kind} · {item.id}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onLaunchAppUrl?.(item.shareUrl)}
                        className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-semibold shrink-0"
                      >
                        Open
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Run Any App Link Panel */
        <div className="space-y-4">
          <form
            onSubmit={handleRunAppSubmit}
            className="rounded-2xl border border-slate-200 dark:border-sky-400/20 bg-white dark:bg-[#07132E] p-4 sm:p-5 space-y-3"
          >
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Koi Bhi App Link Paste Karein Aur INDIA Ke Andar Chalayein
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              External web apps, PWAs, interactive tools, Play Store app links, ya INDIA <code>?app=...</code> / <code>?link=...</code> URLs seedha yahan launch karein.
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={runAppInput}
                onChange={(e) => setRunAppInput(e.target.value)}
                placeholder="Paste app link (e.g. https://excalidraw.com, https://photopea.com, /?app=...)..."
                className="flex-1 h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-xs sm:text-sm"
              />
              <button
                type="submit"
                disabled={!runAppInput.trim()}
                className="h-11 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0"
              >
                <Rocket className="w-4 h-4" />
                <span>Ye App Chalao</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {[
                { label: 'Excalidraw Whiteboard', url: 'https://excalidraw.com' },
                { label: 'Desmos Graphing Calc', url: 'https://www.desmos.com/calculator' },
                { label: 'Wikipedia Live', url: 'https://en.m.wikipedia.org' },
              ].map((preset) => (
                <button
                  key={preset.url}
                  type="button"
                  onClick={() => onLaunchAppUrl?.(preset.url)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </form>

          {pinnedApps.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-sky-400/20 bg-white dark:bg-[#07132E] p-4 sm:p-5 space-y-3">
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Pinned App Links ({pinnedApps.length})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {pinnedApps.map((app) => (
                  <div
                    key={app.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => onLaunchAppUrl?.(app.url)}
                      className="min-w-0 text-left flex-1"
                    >
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {app.title}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 truncate">
                        {app.domain}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPinnedApps(unpinExternalApp(app.url))}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
                      title="Unpin"
                    >
                      <PinOff className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
