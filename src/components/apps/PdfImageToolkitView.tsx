import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Download,
  FileImage,
  FileText,
  Layers,
  Minimize2,
  Printer,
  QrCode,
  RotateCw,
  Scissors,
  Trash2,
  Upload,
} from 'lucide-react';

type ToolkitTab = 'compress' | 'passport' | 'pdf' | 'qr';

interface LoadedPhoto {
  id: string;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readImageFile(file: File): Promise<LoadedPhoto> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        resolve({
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          name: file.name || 'photo.jpg',
          dataUrl,
          width: img.naturalWidth || img.width || 800,
          height: img.naturalHeight || img.height || 600,
          sizeBytes: file.size || Math.round((dataUrl.length * 3) / 4),
        });
      };
      img.onerror = () => reject(new Error('Could not decode image'));
      img.src = dataUrl;
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export const PdfImageToolkitView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ToolkitTab>('compress');

  // Tab 1: Compress / Resize / Watermark / Format Convert
  const [sourcePhoto, setSourcePhoto] = useState<LoadedPhoto | null>(null);
  const [targetFormat, setTargetFormat] = useState<'image/jpeg' | 'image/png' | 'image/webp'>('image/jpeg');
  const [qualityPct, setQualityPct] = useState(76);
  const [maxWidth, setMaxWidth] = useState(1280);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [watermarkText, setWatermarkText] = useState('');
  const [compressedUrl, setCompressedUrl] = useState<string | null>(null);
  const [compressedBytes, setCompressedBytes] = useState(0);
  const [compressedDims, setCompressedDims] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const compressInputRef = useRef<HTMLInputElement | null>(null);

  // Tab 2: Passport / Aspect Cropper & Printable Sheet
  const [passportPhoto, setPassportPhoto] = useState<LoadedPhoto | null>(null);
  const [cropPreset, setCropPreset] = useState<'passport' | 'square' | 'story' | 'wide'>('passport');
  const [passportBg, setPassportBg] = useState('#FFFFFF');
  const [passportUrl, setPassportUrl] = useState<string | null>(null);
  const passportInputRef = useRef<HTMLInputElement | null>(null);

  // Tab 3: Multi-Photo to PDF / Printable Album Sheet
  const [pdfPhotos, setPdfPhotos] = useState<LoadedPhoto[]>([]);
  const [pdfTitle, setPdfTitle] = useState('INDIA Document Scan Pack');
  const [pdfCols, setPdfCols] = useState<1 | 2>(1);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  // Tab 4: QR Code Studio
  const [qrMode, setQrMode] = useState<'url' | 'wifi' | 'upi' | 'text'>('url');
  const [qrUrlValue, setQrUrlValue] = useState('https://india-super-os.app');
  const [wifiSsid, setWifiSsid] = useState('');
  const [wifiPass, setWifiPass] = useState('');
  const [wifiSec, setWifiSec] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');
  const [upiId, setUpiId] = useState('');
  const [upiName, setUpiName] = useState('');
  const [upiAmount, setUpiAmount] = useState('');
  const [qrColor, setQrColor] = useState('#0B1D48');
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copiedQrPayload, setCopiedQrPayload] = useState(false);

  // Re-render compressed image automatically when controls change
  useEffect(() => {
    if (!sourcePhoto) {
      setCompressedUrl(null);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      const swapped = rotationDeg === 90 || rotationDeg === 270;
      const srcW = swapped ? img.height : img.width;
      const srcH = swapped ? img.width : img.height;
      const scale = Math.min(1, maxWidth / Math.max(1, srcW));
      const outW = Math.max(64, Math.round(srcW * scale));
      const outH = Math.max(64, Math.round(srcH * scale));

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      if (targetFormat === 'image/jpeg') {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, outW, outH);
      }

      ctx.save();
      ctx.translate(outW / 2, outH / 2);
      ctx.rotate((rotationDeg * Math.PI) / 180);
      const drawW = swapped ? outH : outW;
      const drawH = swapped ? outW : outH;
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      if (watermarkText.trim()) {
        ctx.save();
        const fontSize = Math.max(16, Math.round(outW * 0.032));
        ctx.font = `700 ${fontSize}px system-ui, sans-serif`;
        ctx.textAlign = 'right';
        ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
        const wm = watermarkText.trim().slice(0, 48);
        const pad = Math.round(outW * 0.03);
        const m = ctx.measureText(wm);
        ctx.fillRect(outW - m.width - pad - 14, outH - fontSize - pad - 10, m.width + 20, fontSize + 14);
        ctx.fillStyle = '#F8FAFC';
        ctx.fillText(wm, outW - pad - 4, outH - pad - 4);
        ctx.restore();
      }

      const outDataUrl = canvas.toDataURL(targetFormat, qualityPct / 100);
      const base64Len = outDataUrl.split(',')[1]?.length || 0;
      setCompressedUrl(outDataUrl);
      setCompressedBytes(Math.round((base64Len * 3) / 4));
      setCompressedDims({ w: outW, h: outH });
    };
    img.src = sourcePhoto.dataUrl;
    return () => {
      cancelled = true;
    };
  }, [sourcePhoto, targetFormat, qualityPct, maxWidth, rotationDeg, watermarkText]);

  // Re-render Passport / Aspect Crop
  useEffect(() => {
    if (!passportPhoto) {
      setPassportUrl(null);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      const dims =
        cropPreset === 'passport'
          ? { w: 413, h: 531 }
          : cropPreset === 'square'
          ? { w: 900, h: 900 }
          : cropPreset === 'story'
          ? { w: 720, h: 1280 }
          : { w: 1280, h: 720 };

      const canvas = document.createElement('canvas');
      canvas.width = dims.w;
      canvas.height = dims.h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = passportBg;
      ctx.fillRect(0, 0, dims.w, dims.h);

      const targetRatio = dims.w / dims.h;
      const imgRatio = img.width / Math.max(1, img.height);
      let drawW = dims.w;
      let drawH = dims.h;
      if (imgRatio > targetRatio) {
        drawH = dims.h;
        drawW = drawH * imgRatio;
      } else {
        drawW = dims.w;
        drawH = drawW / imgRatio;
      }
      ctx.drawImage(img, (dims.w - drawW) / 2, (dims.h - drawH) * 0.35, drawW, drawH);
      setPassportUrl(canvas.toDataURL('image/jpeg', 0.94));
    };
    img.src = passportPhoto.dataUrl;
    return () => {
      cancelled = true;
    };
  }, [passportPhoto, cropPreset, passportBg]);

  const qrPayload = (() => {
    if (qrMode === 'wifi') {
      return `WIFI:T:${wifiSec};S:${wifiSsid.trim() || 'MyWiFi'};P:${wifiSec === 'nopass' ? '' : wifiPass};;`;
    }
    if (qrMode === 'upi') {
      const pa = encodeURIComponent(upiId.trim() || 'shop@upi');
      const pn = encodeURIComponent(upiName.trim() || 'Merchant');
      const am = upiAmount.trim() ? `&am=${encodeURIComponent(upiAmount.trim())}` : '';
      return `upi://pay?pa=${pa}&pn=${pn}&cu=INR${am}`;
    }
    return qrUrlValue.trim() || 'https://india-super-os.app';
  })();

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(qrPayload, {
      width: 520,
      margin: 2,
      color: { dark: qrColor, light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [qrPayload, qrColor]);

  const handlePrintViaIframe = (htmlBody: string) => {
    const iframe = document.createElement('iframe');
    iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (!doc) {
      iframe.remove();
      return;
    }
    doc.open();
    doc.write(`<!doctype html><html><head><title>${pdfTitle.replace(/[<>&]/g, '')}</title>
      <style>
        body { font-family: system-ui, sans-serif; padding: 20px; color: #0f172a; }
        h1 { font-size: 18px; margin-bottom: 14px; }
        .grid1 { display: flex; flex-direction: column; gap: 18px; }
        .grid2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px; }
        .passport-grid { display: grid; grid-template-columns: repeat(4, 35mm); gap: 8mm; }
        img { max-width: 100%; height: auto; border: 1px solid #cbd5e1; border-radius: 6px; page-break-inside: avoid; }
        @media print { body { padding: 8mm; } }
      </style></head><body>${htmlBody}</body></html>`);
    doc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => iframe.remove(), 1200);
    }, 300);
  };

  const handleDownloadDataUrl = (dataUrl: string, filename: string) => {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const savingsPct =
    sourcePhoto && compressedBytes > 0
      ? Math.round(((sourcePhoto.sizeBytes - compressedBytes) / Math.max(1, sourcePhoto.sizeBytes)) * 100)
      : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'compress' as ToolkitTab, label: 'Compress & Convert', icon: Minimize2 },
          { id: 'passport' as ToolkitTab, label: 'Passport & Crop', icon: Scissors },
          { id: 'pdf' as ToolkitTab, label: 'Photos to PDF', icon: FileText },
          { id: 'qr' as ToolkitTab, label: 'QR Maker', icon: QrCode },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-all min-h-[38px] ${
                active
                  ? 'india-glow-cta text-white'
                  : 'india-cosmic-card bg-white dark:bg-[#081534]/90 text-slate-700 dark:text-sky-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Photo Compressor / Resizer / Format Converter / Watermark */}
      {activeTab === 'compress' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/90 p-4 space-y-4">
            <input
              ref={compressInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const photo = await readImageFile(file);
                setSourcePhoto(photo);
                setRotationDeg(0);
              }}
            />
            <button
              type="button"
              onClick={() => compressInputRef.current?.click()}
              className="w-full rounded-xl border border-dashed border-cyan-400/60 bg-sky-50/70 dark:bg-[#0B1D4A]/60 py-5 px-4 text-center hover:border-cyan-400 transition-colors"
            >
              <Upload className="w-6 h-6 text-cyan-500 mx-auto mb-1.5" />
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                {sourcePhoto ? sourcePhoto.name : 'Upload Photo (JPG, PNG, WebP)'}
              </div>
              <div className="text-xs text-slate-500 dark:text-sky-200/75 mt-0.5">
                {sourcePhoto
                  ? `Original: ${formatBytes(sourcePhoto.sizeBytes)} · ${sourcePhoto.width}×${sourcePhoto.height}`
                  : '100% offline processing — zero server upload needed'}
              </div>
            </button>

            <div className="space-y-3">
              <div>
                <div className="flex justify-between text-xs font-medium text-slate-700 dark:text-sky-100 mb-1">
                  <span>Quality</span>
                  <span className="tabular-nums font-bold text-cyan-500">{qualityPct}%</span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={100}
                  value={qualityPct}
                  onChange={(e) => setQualityPct(Number(e.target.value))}
                  className="w-full accent-cyan-400"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-medium text-slate-700 dark:text-sky-100 mb-1">
                  <span>Max Width</span>
                  <span className="tabular-nums font-bold text-cyan-500">{maxWidth}px</span>
                </div>
                <input
                  type="range"
                  min={320}
                  max={2560}
                  step={80}
                  value={maxWidth}
                  onChange={(e) => setMaxWidth(Number(e.target.value))}
                  className="w-full accent-cyan-400"
                />
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'image/jpeg', label: 'JPG (Small)' },
                    { id: 'image/webp', label: 'WebP (Ultra)' },
                    { id: 'image/png', label: 'PNG (Crisp)' },
                  ] as const
                ).map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setTargetFormat(fmt.id)}
                    className={`rounded-xl py-2 px-2 text-xs font-semibold transition-all ${
                      targetFormat === fmt.id
                        ? 'india-glow-cta text-white'
                        : 'bg-slate-100 dark:bg-[#0D1E49] text-slate-700 dark:text-sky-100'
                    }`}
                  >
                    {fmt.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={watermarkText}
                  onChange={(e) => setWatermarkText(e.target.value)}
                  placeholder="Optional watermark text (e.g. INDIA Studio)"
                  className="flex-1 h-10 px-3 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setRotationDeg((d) => (d + 90) % 360)}
                  className="h-10 px-3 rounded-xl border border-sky-400/30 bg-slate-100 dark:bg-[#0D1E49] text-slate-700 dark:text-sky-100 inline-flex items-center gap-1 text-xs font-semibold"
                  title="Rotate 90°"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>{rotationDeg}°</span>
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/90 p-4 flex flex-col justify-between gap-4">
            {compressedUrl ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                      Output: {formatBytes(compressedBytes)}
                    </span>
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-semibold text-emerald-500 tabular-nums">
                      {savingsPct >= 0 ? `-${savingsPct}% saved` : `+${Math.abs(savingsPct)}%`}
                    </span>
                    <span className="text-slate-500 dark:text-sky-200/75 tabular-nums">
                      {compressedDims.w}×{compressedDims.h}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleDownloadDataUrl(
                        compressedUrl,
                        `india-optimized.${targetFormat === 'image/png' ? 'png' : targetFormat === 'image/webp' ? 'webp' : 'jpg'}`
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-full india-glow-cta px-4 py-2 text-xs font-semibold text-white"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download File</span>
                  </button>
                </div>
                <div className="rounded-xl overflow-hidden bg-slate-950/80 border border-sky-400/20 flex items-center justify-center max-h-[340px]">
                  <img src={compressedUrl} alt="Compressed preview" className="max-h-[340px] object-contain" />
                </div>
              </>
            ) : (
              <div className="flex-1 min-h-[260px] flex flex-col items-center justify-center text-center text-slate-500 dark:text-sky-200/70 gap-2">
                <FileImage className="w-10 h-10 text-cyan-400/70" />
                <p className="text-sm font-semibold">Upload any image to compress, resize, rotate & convert</p>
                <p className="text-xs max-w-sm">Shrink 5 MB camera photos down to form-ready 50–150 KB JPG/WebP without losing sharpness.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Passport & ID Photo Cropper */}
      {activeTab === 'passport' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/90 p-4 space-y-4">
            <input
              ref={passportInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setPassportPhoto(await readImageFile(file));
              }}
            />
            <button
              type="button"
              onClick={() => passportInputRef.current?.click()}
              className="w-full rounded-xl border border-dashed border-cyan-400/60 bg-sky-50/70 dark:bg-[#0B1D4A]/60 py-4 px-4 text-center"
            >
              <Upload className="w-5 h-5 text-cyan-500 mx-auto mb-1" />
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                {passportPhoto ? passportPhoto.name : 'Select Portrait / Photo to Crop'}
              </div>
            </button>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-700 dark:text-sky-100">Frame Preset</div>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'passport' as const, label: 'Passport 35×45mm' },
                  { id: 'square' as const, label: 'Square DP (1:1)' },
                  { id: 'story' as const, label: 'Reels / Status (9:16)' },
                  { id: 'wide' as const, label: 'Thumbnail (16:9)' },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setCropPreset(p.id)}
                    className={`rounded-xl py-2 px-2.5 text-xs font-semibold ${
                      cropPreset === p.id
                        ? 'india-glow-cta text-white'
                        : 'bg-slate-100 dark:bg-[#0D1E49] text-slate-700 dark:text-sky-100'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-600 dark:text-sky-200">Backdrop:</span>
              {['#FFFFFF', '#E0F2FE', '#DBEAFE', '#0F172A'].map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setPassportBg(col)}
                  style={{ backgroundColor: col }}
                  className={`w-7 h-7 rounded-full border-2 ${
                    passportBg === col ? 'border-cyan-400 scale-110' : 'border-slate-300 dark:border-slate-600'
                  }`}
                  aria-label={`Color ${col}`}
                />
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/90 p-4 space-y-3">
            {passportUrl ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                    Ready-to-Print Crop
                  </span>
                  <div className="flex items-center gap-2">
                    {cropPreset === 'passport' && (
                      <button
                        type="button"
                        onClick={() =>
                          handlePrintViaIframe(
                            `<h1>INDIA Passport Photo Sheet (35×45mm × 8)</h1><div class="passport-grid">${Array.from({ length: 8 })
                              .map(() => `<img src="${passportUrl}" alt="Passport Photo" />`)
                              .join('')}</div>`
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/50 px-3 py-1.5 text-xs font-semibold text-sky-700 dark:text-cyan-300"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Print 8-Copy Sheet</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDownloadDataUrl(passportUrl, `india-${cropPreset}.jpg`)}
                      className="inline-flex items-center gap-1.5 rounded-full india-glow-cta px-4 py-1.5 text-xs font-semibold text-white"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download JPG</span>
                    </button>
                  </div>
                </div>
                <div className="rounded-xl bg-slate-950/80 p-3 flex items-center justify-center max-h-[340px]">
                  <img src={passportUrl} alt="Cropped ID preview" className="max-h-[310px] rounded-lg object-contain" />
                </div>
              </>
            ) : (
              <div className="min-h-[240px] flex flex-col items-center justify-center text-slate-500 dark:text-sky-200/70 gap-2 text-center">
                <Scissors className="w-9 h-9 text-cyan-400/70" />
                <p className="text-sm font-semibold">Upload a photo to auto-frame Passport 35×45mm, DP, or Reel</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Multi-Photo to PDF */}
      {activeTab === 'pdf' && (
        <div className="india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/90 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-1 min-w-[220px]">
              <input
                type="text"
                value={pdfTitle}
                onChange={(e) => setPdfTitle(e.target.value)}
                placeholder="PDF Document Title..."
                className="flex-1 h-10 px-3 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs font-medium text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={() => setPdfCols((c) => (c === 1 ? 2 : 1))}
                className="h-10 px-3 rounded-xl bg-slate-100 dark:bg-[#0D1E49] text-xs font-semibold text-slate-700 dark:text-sky-100 inline-flex items-center gap-1.5 shrink-0"
              >
                <Layers className="w-3.5 h-3.5 text-cyan-400" />
                <span>{pdfCols === 1 ? '1 / Row' : '2 / Row Grid'}</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <input
                ref={pdfInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={async (e) => {
                  const files = Array.from(e.target.files || []);
                  const loaded = await Promise.all(files.map((f) => readImageFile(f)));
                  setPdfPhotos((prev) => [...prev, ...loaded]);
                }}
              />
              <button
                type="button"
                onClick={() => pdfInputRef.current?.click()}
                className="h-10 px-3.5 rounded-full border border-cyan-400/60 text-xs font-semibold text-sky-700 dark:text-cyan-300 inline-flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Add Pages</span>
              </button>
              <button
                type="button"
                disabled={pdfPhotos.length === 0}
                onClick={() =>
                  handlePrintViaIframe(
                    `<h1>${pdfTitle.replace(/[<>&]/g, '')}</h1><div class="${pdfCols === 2 ? 'grid2' : 'grid1'}">${pdfPhotos
                      .map((p) => `<img src="${p.dataUrl}" alt="${p.name.replace(/[<>&"]/g, '')}" />`)
                      .join('')}</div>`
                  )
                }
                className="h-10 px-4 rounded-full india-glow-cta text-white text-xs font-semibold disabled:opacity-45 inline-flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Save / Print PDF</span>
              </button>
            </div>
          </div>

          {pdfPhotos.length === 0 ? (
            <div className="rounded-xl border border-dashed border-sky-400/35 py-10 text-center text-xs text-slate-500 dark:text-sky-200/75">
              Add notes, bills, certificates, or photos to combine them into a clean multi-page PDF.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {pdfPhotos.map((p, idx) => (
                <div key={p.id} className="relative rounded-xl border border-sky-400/25 overflow-hidden bg-slate-950/70">
                  <img src={p.dataUrl} alt={p.name} className="w-full h-36 object-cover" />
                  <div className="px-2 py-1.5 flex items-center justify-between gap-1 text-[11px] bg-slate-900/90 text-white">
                    <span className="truncate">Page {idx + 1}</span>
                    <button
                      type="button"
                      onClick={() => setPdfPhotos((prev) => prev.filter((item) => item.id !== p.id))}
                      className="text-rose-400 hover:text-rose-300"
                      aria-label="Remove page"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Instant QR Maker */}
      {activeTab === 'qr' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/90 p-4 space-y-4">
            <div className="grid grid-cols-4 gap-1.5">
              {[
                { id: 'url' as const, label: 'Link / URL' },
                { id: 'wifi' as const, label: 'Wi-Fi Share' },
                { id: 'upi' as const, label: 'UPI Pay' },
                { id: 'text' as const, label: 'Plain Text' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setQrMode(m.id)}
                  className={`rounded-xl py-2 text-xs font-semibold ${
                    qrMode === m.id
                      ? 'india-glow-cta text-white'
                      : 'bg-slate-100 dark:bg-[#0D1E49] text-slate-700 dark:text-sky-100'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {qrMode === 'wifi' ? (
              <div className="space-y-2.5">
                <input
                  type="text"
                  value={wifiSsid}
                  onChange={(e) => setWifiSsid(e.target.value)}
                  placeholder="Wi-Fi Name (SSID)"
                  className="w-full h-10 px-3 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={wifiPass}
                  onChange={(e) => setWifiPass(e.target.value)}
                  placeholder="Wi-Fi Password"
                  className="w-full h-10 px-3 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs text-slate-900 dark:text-white"
                />
                <select
                  value={wifiSec}
                  onChange={(e) => setWifiSec(e.target.value as 'WPA' | 'WEP' | 'nopass')}
                  className="w-full h-10 px-3 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs text-slate-900 dark:text-white"
                >
                  <option value="WPA">WPA / WPA2 / WPA3</option>
                  <option value="WEP">WEP</option>
                  <option value="nopass">Open (No Password)</option>
                </select>
              </div>
            ) : qrMode === 'upi' ? (
              <div className="space-y-2.5">
                <input
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="UPI ID (e.g. name@okaxis)"
                  className="w-full h-10 px-3 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs text-slate-900 dark:text-white"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={upiName}
                    onChange={(e) => setUpiName(e.target.value)}
                    placeholder="Payee Name"
                    className="h-10 px-3 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="number"
                    value={upiAmount}
                    onChange={(e) => setUpiAmount(e.target.value)}
                    placeholder="Fixed ₹ (optional)"
                    className="h-10 px-3 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            ) : (
              <textarea
                rows={3}
                value={qrUrlValue}
                onChange={(e) => setQrUrlValue(e.target.value)}
                placeholder={qrMode === 'url' ? 'https://example.com' : 'Enter any contact, note, or message...'}
                className="w-full p-3 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs text-slate-900 dark:text-white"
              />
            )}

            <div className="flex items-center gap-2.5">
              <span className="text-xs font-medium text-slate-600 dark:text-sky-200">QR Color:</span>
              {['#0B1D48', '#1D4ED8', '#047857', '#7C3AED', '#0F172A'].map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setQrColor(col)}
                  style={{ backgroundColor: col }}
                  className={`w-6 h-6 rounded-full border-2 ${
                    qrColor === col ? 'border-cyan-400 scale-110' : 'border-slate-300 dark:border-slate-600'
                  }`}
                  aria-label={`QR Color ${col}`}
                />
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/90 p-4 flex flex-col items-center justify-center gap-3">
            {qrDataUrl && (
              <img src={qrDataUrl} alt="Generated QR Code" className="w-48 h-48 rounded-xl bg-white p-2 shadow" />
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(qrPayload);
                    setCopiedQrPayload(true);
                    setTimeout(() => setCopiedQrPayload(false), 1800);
                  } catch {
                    // ignore
                  }
                }}
                className="rounded-full border border-sky-400/35 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-sky-100 inline-flex items-center gap-1"
              >
                {copiedQrPayload ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : null}
                <span>{copiedQrPayload ? 'Copied' : 'Copy Text'}</span>
              </button>
              {qrDataUrl && (
                <button
                  type="button"
                  onClick={() => handleDownloadDataUrl(qrDataUrl, `india-qr-${qrMode}.png`)}
                  className="rounded-full india-glow-cta px-4 py-1.5 text-xs font-semibold text-white inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PNG</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
