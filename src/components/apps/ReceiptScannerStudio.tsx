import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  Loader2,
  Plus,
  Receipt,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { resilientJsonFetch } from '../../utils/resilientFetch';
import {
  readScannedReceipts,
  recordStreakAction,
  saveScannedReceipts,
  ScannedReceipt,
} from '../../utils/superFeaturesStore';

const CATEGORIES: ScannedReceipt['category'][] = [
  'Grocery',
  'Medical',
  'Food',
  'Travel',
  'Bills',
  'Shopping',
  'Other',
];

export const ReceiptScannerStudio: React.FC = () => {
  const [receipts, setReceipts] = useState<ScannedReceipt[]>(() => readScannedReceipts());
  const [rawText, setRawText] = useState('');
  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState('');
  const [mimeType, setMimeType] = useState('image/jpeg');
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Quick manual entry state
  const [manualMerchant, setManualMerchant] = useState('');
  const [manualTotal, setManualTotal] = useState('');
  const [manualCat, setManualCat] = useState<ScannedReceipt['category']>('Grocery');

  const persistReceipts = (next: ScannedReceipt[]) => {
    setReceipts(next);
    saveScannedReceipts(next);
  };

  const handlePhotoPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setPreviewImg(dataUrl);
      const comma = dataUrl.indexOf(',');
      setImageBase64(comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl);
      setMimeType(file.type || 'image/jpeg');
    };
    reader.readAsDataURL(file);
  };

  const scanReceipt = async () => {
    if (!imageBase64 && !rawText.trim()) {
      setError('Bill ki photo upload karein ya receipt text paste karein.');
      return;
    }
    setScanning(true);
    setError(null);
    try {
      const data = await resilientJsonFetch<{
        merchant?: string;
        date?: string;
        category?: string;
        totalInr?: number;
        gstInr?: number;
        items?: string[];
        error?: string;
      }>('/api/features/scan-receipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageData: imageBase64,
          mimeType,
          rawText,
        }),
      });
      if (typeof data?.totalInr !== 'number') {
        throw new Error(data?.error || 'Receipt scan failed.');
      }
      const validCat = CATEGORIES.includes(data.category as ScannedReceipt['category'])
        ? (data.category as ScannedReceipt['category'])
        : 'Other';
      const entry: ScannedReceipt = {
        id: `rcpt-${Date.now()}`,
        merchant: data.merchant || 'Local Store',
        date: data.date || new Date().toISOString().slice(0, 10),
        category: validCat,
        totalInr: Number(data.totalInr || 0),
        gstInr: Number(data.gstInr || 0),
        items: Array.isArray(data.items) ? data.items : [],
        createdAt: Date.now(),
      };
      persistReceipts([entry, ...receipts]);
      setRawText('');
      setPreviewImg(null);
      setImageBase64('');
      recordStreakAction('receipt_scanner');
    } catch (err: any) {
      setError(err?.message || 'Bill scan nahi ho paya.');
    } finally {
      setScanning(false);
    }
  };

  const addManual = (e: React.FormEvent) => {
    e.preventDefault();
    const total = Number(manualTotal);
    if (!manualMerchant.trim() || !Number.isFinite(total) || total <= 0) return;
    persistReceipts([
      {
        id: `rcpt-${Date.now()}`,
        merchant: manualMerchant.trim(),
        date: new Date().toISOString().slice(0, 10),
        category: manualCat,
        totalInr: total,
        items: [],
        createdAt: Date.now(),
      },
      ...receipts,
    ]);
    setManualMerchant('');
    setManualTotal('');
  };

  const monthlyStats = useMemo(() => {
    const total = receipts.reduce((s, r) => s + r.totalInr, 0);
    const byCat: Record<string, number> = {};
    for (const r of receipts) {
      byCat[r.category] = (byCat[r.category] || 0) + r.totalInr;
    }
    const sortedCats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
    return { total, sortedCats };
  }, [receipts]);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Receipt className="w-5 h-5 text-amber-500" />
              <span>Smart Bill &amp; Receipt Scanner + Monthly Budget</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Kirana, medical ya restaurant bill ki photo upload karein — AI khud item aur total budget me jodega.
            </p>
          </div>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 text-xs font-semibold min-h-[42px] shrink-0"
          >
            <Camera className="w-4 h-4" />
            <span>Snap / Upload Bill Photo</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handlePhotoPick}
            className="hidden"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-3">
            {previewImg && (
              <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 max-h-52 flex justify-center bg-slate-950">
                <img src={previewImg} alt="Uploaded bill" className="max-h-52 object-contain" />
              </div>
            )}
            <textarea
              rows={3}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Ya bill ka SMS / text yahan paste karein (e.g., Apollo Pharmacy Rs 640 Paracetamol, Vitamin D...)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-xs text-slate-900 dark:text-white"
            />
            <button
              type="button"
              disabled={scanning}
              onClick={scanReceipt}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white h-11 text-sm font-semibold"
            >
              {scanning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>{scanning ? 'Reading Bill...' : 'Extract & Save To Budget'}</span>
            </button>
            {error && <div className="text-xs text-red-500">{error}</div>}
          </div>

          <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Total Logged Spend</span>
              <span className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                ₹{monthlyStats.total.toLocaleString('en-IN')}
              </span>
            </div>
            {monthlyStats.sortedCats.length > 0 ? (
              <div className="space-y-2">
                {monthlyStats.sortedCats.map(([cat, amt]) => {
                  const pct = monthlyStats.total > 0 ? Math.round((amt / monthlyStats.total) * 100) : 0;
                  return (
                    <div key={cat} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-200">{cat}</span>
                        <span className="tabular-nums text-slate-600 dark:text-slate-400">
                          ₹{amt.toLocaleString('en-IN')} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div className="h-full bg-blue-600 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Abhi koi bill scan nahi hua — pehla bill scan karein ya niche manually add karein.
              </div>
            )}

            <form onSubmit={addManual} className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <input
                value={manualMerchant}
                onChange={(e) => setManualMerchant(e.target.value)}
                placeholder="Shop / Note"
                className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="number"
                value={manualTotal}
                onChange={(e) => setManualTotal(e.target.value)}
                placeholder="₹ Amount"
                className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-white"
              />
              <div className="flex gap-1">
                <select
                  value={manualCat}
                  onChange={(e) => setManualCat(e.target.value as ScannedReceipt['category'])}
                  className="flex-1 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 text-[11px] text-slate-900 dark:text-white"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="px-2.5 h-9 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      {receipts.length > 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 space-y-2.5">
          <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
            Saved Receipts ({receipts.length})
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {receipts.map((r) => (
              <div
                key={r.id}
                className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3 flex items-start justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{r.merchant}</div>
                  <div className="text-[11px] text-slate-500">
                    {r.category} · {r.date}
                  </div>
                  {r.items.length > 0 && (
                    <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate mt-1">
                      {r.items.slice(0, 3).join(', ')}
                    </div>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    ₹{r.totalInr.toLocaleString('en-IN')}
                  </div>
                  <button
                    type="button"
                    onClick={() => persistReceipts(receipts.filter((x) => x.id !== r.id))}
                    className="mt-1 text-slate-400 hover:text-red-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
