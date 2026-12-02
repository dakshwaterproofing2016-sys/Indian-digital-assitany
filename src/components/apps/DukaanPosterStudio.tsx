import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Download, QrCode, Share2, Store } from 'lucide-react';

interface PosterTheme {
  id: string;
  label: string;
  bg1: string;
  bg2: string;
  accent: string;
}

const POSTER_THEMES: PosterTheme[] = [
  { id: 'diwali', label: 'Tyohar Dhamaka (Red/Gold)', bg1: '#450a0a', bg2: '#b91c1c', accent: '#fbbf24' },
  { id: 'kirana', label: 'Kirana & Grocery (Emerald)', bg1: '#064e3b', bg2: '#047857', accent: '#fde047' },
  { id: 'fashion', label: 'Tech & Fashion (Royal Blue)', bg1: '#0f172a', bg2: '#1d4ed8', accent: '#38bdf8' },
  { id: 'royal', label: 'Grand Opening (Plum/Pink)', bg1: '#3b0764', bg2: '#be185d', accent: '#fcd34d' },
];

const SHOP_PRESETS = [
  {
    label: 'Kirana Mart',
    themeId: 'kirana',
    shopName: 'Sharma Super Mart & Kirana',
    badgeText: 'FLAT 20% OFF',
    offerHeadline: 'Tyohar Maha Bachat Sale!',
    offerDetails: 'Sabhi rashan, dry fruits aur home items par vishesh chhoot. Home delivery free!',
  },
  {
    label: 'Coaching',
    themeId: 'fashion',
    shopName: 'Sankalp Academy & Coaching',
    badgeText: 'NEW BATCH OPEN',
    offerHeadline: 'SSC · Banking · 10th-12th Toppers Batch',
    offerDetails: 'Free demo classes, weekly mock test aur personal doubt clearing available.',
  },
  {
    label: 'Mobile Shop',
    themeId: 'fashion',
    shopName: 'Bharat Mobile & Electronics',
    badgeText: 'ZERO DOWN PAYMENT',
    offerHeadline: '5G Smartphones & TV Dhamaka Offer',
    offerDetails: 'Purana phone badlein naye 5G mobile par best exchange value + instant cashback!',
  },
  {
    label: 'Chai Cafe',
    themeId: 'diwali',
    shopName: 'Apna Kulhad Chai & Snacks',
    badgeText: 'BUY 2 GET 1 FREE',
    offerHeadline: 'Garam Samosa, Momos & Masala Chai',
    offerDetails: 'Doston ke saath aayein aur combo platter par special weekend discount paayein!',
  },
];

export const DukaanPosterStudio: React.FC = () => {
  const [themeId, setThemeId] = useState('diwali');
  const [format, setFormat] = useState<'portrait' | 'square' | 'status'>('portrait');
  const [shopName, setShopName] = useState('Sharma Super Mart & Kirana');
  const [badgeText, setBadgeText] = useState('FLAT 20% OFF');
  const [offerHeadline, setOfferHeadline] = useState('Tyohar Maha Bachat Sale!');
  const [offerDetails, setOfferDetails] = useState(
    'Sabhi rashan, dry fruits aur home items par vishesh chhoot. Home delivery free!'
  );
  const [phone, setPhone] = useState('+91 98765 43210');
  const [address, setAddress] = useState('Main Market Road, Near Bus Stand');
  const [upiId, setUpiId] = useState('dukaan@upi');
  const [upiAmount, setUpiAmount] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeTheme = POSTER_THEMES.find((t) => t.id === themeId) || POSTER_THEMES[0];

  const dims =
    format === 'square'
      ? { w: 1080, h: 1080 }
      : format === 'status'
      ? { w: 1080, h: 1620 }
      : { w: 900, h: 1080 };

  useEffect(() => {
    let cancelled = false;
    const draw = async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const W = canvas.width;
      const H = canvas.height;
      const fontStack = '"Plus Jakarta Sans", "DM Sans", system-ui, sans-serif';

      const grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, activeTheme.bg1);
      grad.addColorStop(1, activeTheme.bg2);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(W * 0.62, 0);
      ctx.lineTo(W * 0.22, H);
      ctx.lineTo(0, H);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = activeTheme.accent;
      ctx.lineWidth = 8;
      ctx.strokeRect(26, 26, W - 52, H - 52);

      // Shop Header (bounded with maxWidth so long names never clip)
      ctx.textAlign = 'center';
      ctx.fillStyle = activeTheme.accent;
      ctx.font = `800 38px ${fontStack}`;
      ctx.fillText((shopName || 'MY SHOP').toUpperCase(), W / 2, 112, W - 110);

      // Offer Badge Ribbon
      if (badgeText.trim()) {
        const badgeLabel = badgeText.trim().toUpperCase();
        ctx.font = `900 36px ${fontStack}`;
        const measured = Math.min(W - 140, Math.max(360, ctx.measureText(badgeLabel).width + 90));
        ctx.fillStyle = activeTheme.accent;
        ctx.beginPath();
        ctx.roundRect(W / 2 - measured / 2, 152, measured, 78, 39);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.fillText(badgeLabel, W / 2, 204, measured - 44);
      }

      // Main Headline wrapped cleanly
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 52px ${fontStack}`;
      const headWords = offerHeadline.split(/\s+/);
      let hLine = '';
      let hy = 315;
      for (const w of headWords) {
        const test = hLine ? `${hLine} ${w}` : w;
        if (ctx.measureText(test).width > W - 130 && hLine) {
          ctx.fillText(hLine, W / 2, hy, W - 110);
          hLine = w;
          hy += 64;
        } else {
          hLine = test;
        }
      }
      if (hLine) ctx.fillText(hLine, W / 2, hy, W - 110);

      // Offer Description wrapped cleanly
      ctx.fillStyle = '#f1f5f9';
      ctx.font = `500 28px ${fontStack}`;
      const dWords = offerDetails.split(/\s+/);
      let dLine = '';
      let dy = hy + 68;
      for (const w of dWords) {
        const test = dLine ? `${dLine} ${w}` : w;
        if (ctx.measureText(test).width > W - 150 && dLine) {
          ctx.fillText(dLine, W / 2, dy, W - 130);
          dLine = w;
          dy += 40;
        } else {
          dLine = test;
        }
      }
      if (dLine) ctx.fillText(dLine, W / 2, dy, W - 130);

      // White QR Payment Card Box anchored neatly from bottom
      const boxH = 290;
      const boxY = H - boxH - 120;
      const boxX = 72;
      const boxW = W - 144;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxW, boxH, 24);
      ctx.fill();

      const cleanUpi = upiId.trim();
      if (cleanUpi) {
        const amtPart = upiAmount.trim() ? `&am=${encodeURIComponent(upiAmount.trim())}` : '';
        const upiUri = `upi://pay?pa=${encodeURIComponent(cleanUpi)}&pn=${encodeURIComponent(
          shopName || 'Merchant'
        )}${amtPart}&cu=INR`;
        try {
          const qrCanvas = document.createElement('canvas');
          await QRCode.toCanvas(qrCanvas, upiUri, { width: 220, margin: 1 });
          if (!cancelled) {
            ctx.drawImage(qrCanvas, boxX + 35, boxY + 35, 220, 220);
          }
        } catch {
          // ignore QR render error
        }
      }

      if (cancelled) return;

      const textX = boxX + 285;
      const maxCardTextW = boxW - 310;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#0f172a';
      ctx.font = `800 30px ${fontStack}`;
      ctx.fillText('SCAN & PAY VIA UPI', textX, boxY + 95, maxCardTextW);
      ctx.fillStyle = '#334155';
      ctx.font = '600 24px monospace';
      ctx.fillText(cleanUpi || 'dukaan@upi', textX, boxY + 145, maxCardTextW);
      ctx.font = `600 24px ${fontStack}`;
      ctx.fillStyle = '#059669';
      ctx.fillText(
        upiAmount.trim() ? `Amount: Rs. ${upiAmount.trim()}` : 'Any UPI App Accepted',
        textX,
        boxY + 195,
        maxCardTextW
      );
      ctx.fillStyle = '#475569';
      ctx.font = `500 22px ${fontStack}`;
      ctx.fillText(`Call: ${phone}`, textX, boxY + 245, maxCardTextW);

      // Bottom Address Footer bounded with maxWidth
      ctx.textAlign = 'center';
      ctx.fillStyle = activeTheme.accent;
      ctx.font = `700 26px ${fontStack}`;
      ctx.fillText(address, W / 2, H - 64, W - 100);
    };

    void draw();
    return () => {
      cancelled = true;
    };
  }, [themeId, format, dims.w, dims.h, shopName, badgeText, offerHeadline, offerDetails, phone, address, upiId, upiAmount, activeTheme]);

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `${(shopName || 'dukaan').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-poster.png`;
    a.click();
  };

  const handleSharePoster = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob(async (blob) => {
      if (!blob) {
        handleDownload();
        return;
      }
      const file = new File([blob], 'dukaan-poster.png', { type: 'image/png' });
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ title: shopName, text: `${shopName} — ${offerHeadline}`, files: [file] });
          return;
        } catch {
          // user cancelled or unsupported
        }
      }
      handleDownload();
    }, 'image/png');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Store className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Dukaan Sale Poster &amp; UPI QR Maker
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              1-Tap business presets + WhatsApp Status poster with scannable Pay QR
            </p>
          </div>
        </div>

        {/* 1-Tap Business Presets */}
        <div className="flex flex-wrap gap-1.5 text-xs">
          {SHOP_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setThemeId(p.themeId);
                setShopName(p.shopName);
                setBadgeText(p.badgeText);
                setOfferHeadline(p.offerHeadline);
                setOfferDetails(p.offerDetails);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-slate-700 dark:text-slate-200 font-medium"
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <select
            value={themeId}
            onChange={(e) => setThemeId(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 font-medium text-slate-900 dark:text-white"
          >
            {POSTER_THEMES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as 'portrait' | 'square' | 'status')}
            className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 font-medium text-slate-900 dark:text-white"
          >
            <option value="portrait">Size: Portrait (4:5 Feed)</option>
            <option value="square">Size: Square (1:1 Insta)</option>
            <option value="status">Size: WhatsApp Status (Tall)</option>
          </select>
          <input
            type="text"
            value={badgeText}
            onChange={(e) => setBadgeText(e.target.value)}
            placeholder="Offer Tag (e.g. FLAT 20% OFF)"
            className="sm:col-span-2 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-slate-900 dark:text-white"
          />
          <input
            type="text"
            value={shopName}
            onChange={(e) => setShopName(e.target.value)}
            placeholder="Dukaan Ka Naam"
            className="sm:col-span-2 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-slate-900 dark:text-white"
          />
          <input
            type="text"
            value={offerHeadline}
            onChange={(e) => setOfferHeadline(e.target.value)}
            placeholder="Main Sale Headline"
            className="sm:col-span-2 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-slate-900 dark:text-white"
          />
          <textarea
            rows={2}
            value={offerDetails}
            onChange={(e) => setOfferDetails(e.target.value)}
            placeholder="Offer details..."
            className="sm:col-span-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-slate-900 dark:text-white"
          />
          <input
            type="text"
            value={upiId}
            onChange={(e) => setUpiId(e.target.value)}
            placeholder="UPI ID (e.g. 9876543210@ybl)"
            className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 font-mono text-slate-900 dark:text-white"
          />
          <input
            type="number"
            value={upiAmount}
            onChange={(e) => setUpiAmount(e.target.value)}
            placeholder="Fixed Amount Rs. (Optional)"
            className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-slate-900 dark:text-white"
          />
          <input
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Phone Number"
            className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-slate-900 dark:text-white"
          />
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Shop Address"
            className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-slate-900 dark:text-white"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleDownload}
            className="h-11 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            <span>Download HD (.png)</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSharePoster()}
            className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <Share2 className="w-4 h-4 text-blue-600" />
            <span>Share on WhatsApp</span>
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 p-4 flex flex-col items-center justify-center gap-2">
        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
          <QrCode className="w-3.5 h-3.5 text-amber-500" />
          <span>Live Scannable Poster ({dims.w}×{dims.h})</span>
        </div>
        <canvas
          ref={canvasRef}
          width={dims.w}
          height={dims.h}
          className="w-full max-w-[380px] rounded-2xl shadow-lg border border-slate-300 dark:border-slate-700"
        />
      </div>
    </div>
  );
};
