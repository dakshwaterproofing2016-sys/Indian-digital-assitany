import React, { useMemo, useRef, useState } from 'react';
import {
  BellPlus,
  Check,
  Link2,
  Loader2,
  Plus,
  ScanText,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import {
  computeDaysUntilDate,
  readExpiryVaultItems,
  writeExpiryVaultItems,
  type ExpiryCategory,
  type ExpiryVaultItem,
} from '../../utils/dailySovereignHelpers';
import { addReminder } from '../../utils/remindersEngine';
import { createUniversalShareLink } from '../../utils/universalLinkClient';

interface ExpiryVaultStudioProps {
  onError?: (msg: string | null) => void;
}

const CATEGORIES: ExpiryCategory[] = ['Insurance', 'Warranty', 'Recharge', 'Bill', 'Document'];

function extractAmountHint(text: string): string {
  const m = text.match(/(?:rs\.?|inr|₹)\s*([0-9,]+(?:\.\d{1,2})?)/i);
  if (!m) return '';
  return m[1].replace(/,/g, '');
}

function extractDateHint(text: string): string {
  const iso = text.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (iso) return iso[0];
  const dmy = text.match(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2})\b/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return '';
}

export const ExpiryVaultStudio: React.FC<ExpiryVaultStudioProps> = ({ onError }) => {
  const [items, setItems] = useState<ExpiryVaultItem[]>(() => readExpiryVaultItems());
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExpiryCategory>('Insurance');
  const [provider, setProvider] = useState('');
  const [amountInr, setAmountInr] = useState('');
  const [expiryDate, setExpiryDate] = useState(() => {
    const d = new Date(Date.now() + 14 * 86_400_000);
    return d.toISOString().slice(0, 10);
  });
  const [note, setNote] = useState('');

  const [scanningOcr, setScanningOcr] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const persist = (next: ExpiryVaultItem[]) => {
    const sorted = [...next].sort(
      (a, b) => computeDaysUntilDate(a.expiryDate) - computeDaysUntilDate(b.expiryDate)
    );
    setItems(sorted);
    writeExpiryVaultItems(sorted);
  };

  const stats = useMemo(() => {
    let expired = 0;
    let dueSoon = 0;
    let safe = 0;
    let totalCovered = 0;
    for (const it of items) {
      const days = computeDaysUntilDate(it.expiryDate);
      if (days < 0) expired++;
      else if (days <= 7) dueSoon++;
      else safe++;
      totalCovered += Number(it.amountInr) || 0;
    }
    return { expired, dueSoon, safe, totalCovered };
  }, [items]);

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !expiryDate) return;
    const item: ExpiryVaultItem = {
      id: `exp-${Date.now()}`,
      title: title.trim(),
      category,
      provider: provider.trim() || undefined,
      amountInr: Number(amountInr) > 0 ? Number(amountInr) : undefined,
      expiryDate,
      note: note.trim() || undefined,
      createdAt: Date.now(),
    };
    persist([item, ...items]);
    setTitle('');
    setProvider('');
    setAmountInr('');
    setNote('');
    setFeedback(`"${item.title}" Expiry Vault me save ho gaya.`);
  };

  const handleOcrUpload = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      onError?.('Please select a bill/policy photo under 5 MB.');
      return;
    }
    setScanningOcr(true);
    onError?.(null);
    setFeedback(null);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const str = String(reader.result || '');
          resolve(str.split(',')[1] || '');
        };
        reader.onerror = () => reject(new Error('File read error'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/vault/ocr-index', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType: file.type || 'image/jpeg',
          fileName: file.name,
        }),
      });
      const data = (await res.json()) as {
        title?: string;
        summary?: string;
        extractedText?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Bill scan failed.');

      const combined = `${data.title || ''} ${data.summary || ''} ${data.extractedText || ''}`;
      if (data.title) setTitle(data.title);
      if (data.summary) setNote(data.summary);
      const amtHint = extractAmountHint(combined);
      if (amtHint) setAmountInr(amtHint);
      const dtHint = extractDateHint(combined);
      if (dtHint) setExpiryDate(dtHint);

      setFeedback('Bill photo OCR se details bhar di gayi — expiry date verify karke Save karein.');
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'OCR scan failed.');
    } finally {
      setScanningOcr(false);
    }
  };

  const handleSetSevenDayReminder = (item: ExpiryVaultItem) => {
    const [y, m, d] = item.expiryDate.split('-').map(Number);
    const expMs = new Date(y, (m || 1) - 1, d || 1, 9, 0, 0).getTime();
    const sevenDaysBefore = expMs - 7 * 86_400_000;
    const dueAt = Math.max(Date.now() + 60_000, sevenDaysBefore);
    addReminder({
      title: `Expiry Alert: ${item.title} (${item.expiryDate})`,
      dueAt,
      category: 'bill',
      repeat: 'none',
    });
    persist(
      items.map((x) => (x.id === item.id ? { ...x, reminderAddedAt: Date.now() } : x))
    );
    setFeedback(`"${item.title}" ke liye 7-day-before reminder lag gaya!`);
  };

  const handleShareItem = async (item: ExpiryVaultItem) => {
    try {
      const days = computeDaysUntilDate(item.expiryDate);
      const text = [
        `${item.title} (${item.category})`,
        item.provider ? `Provider: ${item.provider}` : '',
        item.amountInr ? `Amount: ₹${item.amountInr.toLocaleString('en-IN')}` : '',
        `Expiry Date: ${item.expiryDate} (${days < 0 ? 'Expired' : `${days} days left`})`,
        item.note ? `Note: ${item.note}` : '',
      ]
        .filter(Boolean)
        .join('\n');
      const { shareUrl } = await createUniversalShareLink({
        kind: 'note',
        title: `Expiry Record · ${item.title}`,
        description: `${item.category} expiring on ${item.expiryDate}`,
        payload: { text },
      });
      await navigator.clipboard?.writeText(shareUrl).catch(() => {});
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Could not generate link.');
    }
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl india-cosmic-card bg-white/95 dark:bg-[#071536]/90 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-amber-500" />
              <span>Expiry, Warranty, Insurance &amp; Bill Vault</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-sky-200/75 mt-0.5">
              Bike insurance, TV/fridge warranty, recharge ya document expiry track karein — 7 din pehle alert paayein.
            </p>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              void handleOcrUpload(f);
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={scanningOcr}
            className="h-11 px-4 rounded-xl border border-cyan-500/50 bg-cyan-50 dark:bg-cyan-950/40 text-xs font-semibold text-cyan-800 dark:text-cyan-200 inline-flex items-center gap-1.5"
          >
            {scanningOcr ? <Loader2 className="w-4 h-4 animate-spin" /> : <ScanText className="w-4 h-4" />}
            <span>{scanningOcr ? 'Scanning Bill...' : 'Auto-Fill from Bill Photo'}</span>
          </button>
        </div>

        {/* Unboxed Loss-Prevention Summary Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-200/80 dark:border-slate-800/80 text-xs">
          <div>
            <div className="text-slate-500 dark:text-sky-200/70">Expired</div>
            <div className="text-base font-bold text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">
              {stats.expired}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-sky-200/70">Due &lt;= 7 Days</div>
            <div className="text-base font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
              {stats.dueSoon}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-sky-200/70">Safe Tracked</div>
            <div className="text-base font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
              {stats.safe}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-sky-200/70">Total Value Tracked</div>
            <div className="text-base font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
              ₹{stats.totalCovered.toLocaleString('en-IN')}
            </div>
          </div>
        </div>

        <form onSubmit={handleAddItem} className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 pt-2 border-t border-slate-200/80 dark:border-slate-800/80">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title (e.g. Bike Insurance, AC Warranty)"
            className="sm:col-span-2 h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as ExpiryCategory)}
            className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <input
            type="text"
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            placeholder="Provider (e.g. LIC, Samsung)"
            className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
          />
          <input
            type="number"
            min={0}
            value={amountInr}
            onChange={(e) => setAmountInr(e.target.value)}
            placeholder="₹ Amount"
            className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white tabular-nums"
          />
          <input
            type="date"
            value={expiryDate}
            onChange={(e) => setExpiryDate(e.target.value)}
            className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
          />
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Policy / Serial / Note (optional)"
            className="sm:col-span-4 h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
          />
          <button
            type="submit"
            disabled={!title.trim() || !expiryDate}
            className="sm:col-span-2 h-11 rounded-xl india-glow-cta text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>Save to Expiry Vault</span>
          </button>
        </form>

        {feedback && (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 px-3.5 py-2 text-xs text-emerald-700 dark:text-emerald-300">
            {feedback}
          </div>
        )}

        {/* Tracked Items List */}
        {items.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400 border-t border-slate-200/70 dark:border-slate-800/70">
            Abhi koi policy, warranty ya bill save nahi hai. Upar form se add karein ya bill photo scan karein!
          </div>
        ) : (
          <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
            {items.map((item) => {
              const daysLeft = computeDaysUntilDate(item.expiryDate);
              const urgencyColor =
                daysLeft < 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : daysLeft <= 7
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-600 dark:text-emerald-400';
              const countdownText =
                daysLeft < 0
                  ? `Expired ${Math.abs(daysLeft)}d ago`
                  : daysLeft === 0
                  ? 'Expires Today!'
                  : `${daysLeft}d left`;

              return (
                <div
                  key={item.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-bold text-slate-900 dark:text-white text-sm">
                        {item.title}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-semibold text-blue-600 dark:text-cyan-400">{item.category}</span>
                      <span className="text-slate-400">·</span>
                      <span className={`font-bold tabular-nums ${urgencyColor}`}>{countdownText}</span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Expiry: <span className="font-mono">{item.expiryDate}</span>
                      {item.provider ? ` · ${item.provider}` : ''}
                      {item.amountInr ? ` · ₹${item.amountInr.toLocaleString('en-IN')}` : ''}
                      {item.note ? ` · ${item.note}` : ''}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleSetSevenDayReminder(item)}
                      className="h-9 px-3 rounded-lg bg-blue-600/10 text-blue-700 dark:text-cyan-300 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-blue-600/20"
                    >
                      <BellPlus className="w-3.5 h-3.5" />
                      <span>{item.reminderAddedAt ? 'Alert Set' : '7-Day Alert Lagao'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleShareItem(item)}
                      className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                    >
                      {copiedId === item.id ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Link2 className="w-3.5 h-3.5" />}
                      <span>{copiedId === item.id ? 'Link Copied' : 'Share Link'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => persist(items.filter((x) => x.id !== item.id))}
                      className="p-2 text-slate-400 hover:text-rose-500"
                      aria-label="Delete expiry item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
