import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, QrCode, Share2, X } from 'lucide-react';
import { MarkdownRenderer } from './MarkdownRenderer';

export interface SharedChatSnapshot {
  id: string;
  title: string;
  question: string;
  answer: string;
  createdAt: number;
}

export const ShareChatModal: React.FC<{
  share: SharedChatSnapshot | null;
  onClose: () => void;
}> = ({ share, onClose }) => {
  const [qrUrl, setQrUrl] = useState('');
  const [copied, setCopied] = useState(false);

  const link = share
    ? `${window.location.origin}/?share=${encodeURIComponent(share.id)}`
    : '';

  useEffect(() => {
    if (!link) {
      setQrUrl('');
      return;
    }
    void QRCode.toDataURL(link, { width: 220, margin: 1 })
      .then(setQrUrl)
      .catch(() => setQrUrl(''));
  }, [link]);

  if (!share) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1627] p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <Share2 className="w-4 h-4 text-blue-600" />
            <span>Shareable Public Link &amp; QR</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close share dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-400">
          Koi bhi bina login ke yeh QR scan karke ya link kholkar aapka yeh jawab padh sakta hai.
        </p>

        {qrUrl && (
          <div className="flex flex-col items-center gap-2 p-3 rounded-xl bg-white border border-slate-200">
            <img src={qrUrl} alt="Shared Chat QR" className="w-44 h-44" />
            <span className="text-[11px] font-medium text-slate-500 inline-flex items-center gap-1">
              <QrCode className="w-3.5 h-3.5" />
              <span>Scan to read on Phone / Laptop</span>
            </span>
          </div>
        )}

        <div className="flex gap-2">
          <input
            type="text"
            readOnly
            value={link}
            className="flex-1 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs font-mono text-slate-800 dark:text-slate-200"
          />
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1800);
              } catch {
                // ignore
              }
            }}
            className="h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export const SharedChatViewerModal: React.FC<{
  share: SharedChatSnapshot | null;
  onContinueInIndia: () => void;
}> = ({ share, onContinueInIndia }) => {
  if (!share) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 backdrop-blur-md p-4 overflow-y-auto">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-800 bg-[#0D1526] p-5 sm:p-6 shadow-2xl space-y-4 my-auto">
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <div className="text-[11px] font-semibold text-blue-400">INDIA Shared Insight</div>
            <h2 className="font-display text-lg font-bold text-white">{share.title}</h2>
          </div>
          <button
            type="button"
            onClick={onContinueInIndia}
            className="h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shrink-0"
          >
            Open in INDIA
          </button>
        </div>

        {share.question && (
          <div className="rounded-xl bg-blue-600/15 border border-blue-500/30 p-3.5 text-sm text-white">
            {share.question}
          </div>
        )}

        <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-4 max-h-[55vh] overflow-y-auto">
          <MarkdownRenderer content={share.answer} />
        </div>
      </div>
    </div>
  );
};
