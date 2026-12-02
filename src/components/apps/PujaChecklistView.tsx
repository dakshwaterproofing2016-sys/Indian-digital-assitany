import React, { useEffect, useState } from 'react';
import { Check, Copy, ListChecks, Loader2, Plus, RotateCcw, Share2, Sparkles, Trash2 } from 'lucide-react';
import { resilientJsonFetch } from '../../utils/resilientFetch';

interface SamagriItem {
  id: string;
  name: string;
  qty: string;
  estInr: number;
  checked: boolean;
}

const STORAGE_KEY = 'india_puja_checklist_v1';

const PRESET_PUJAS: Record<
  string,
  { short: string; title: string; tip: string; items: Omit<SamagriItem, 'id' | 'checked'>[] }
> = {
  satyanarayan: {
    short: 'Satyanarayan',
    title: 'Shri Satyanarayan Katha Samagri',
    tip: 'Purnima, Ekadashi ya shubh guruvar ko subah/sandhya snan ke baad sthapana shubh rehti hai.',
    items: [
      { name: 'Kalash (Tamba/Pital) & Nariyal', qty: '1 + 1', estInr: 120 },
      { name: 'Aam ke Patte (Mango Leaves)', qty: '11 patte', estInr: 20 },
      { name: 'Panchamrit (Doodh, Dahi, Ghee, Shahad, Gangajal)', qty: '1 set', estInr: 180 },
      { name: 'Suji / Atta Panjiri & Kela Prasad', qty: '1 kg + 1 dozen', estInr: 160 },
      { name: 'Peela Vastra, Supari, Laung, Elaichi', qty: '1 packet', estInr: 90 },
      { name: 'Roli, Moli (Kalawa), Haldi, Akshat (Chawal)', qty: '1 packet', estInr: 60 },
      { name: 'Kapur, Dhoop, Agarbatti, Diya-Batti', qty: '1 pack', estInr: 110 },
      { name: 'Phool Mala & Tulsi Dal', qty: '2 mala', estInr: 100 },
    ],
  },
  grih_pravesh: {
    short: 'Grih Pravesh',
    title: 'Grih Pravesh Puja Samagri',
    tip: 'Choghadiya ke Amrit ya Shubh muhurat mein mukhya dwar par toran lagakar pravesh karein.',
    items: [
      { name: 'Genda Phool & Aam Toran (Main Gate)', qty: '3 ladi', estInr: 220 },
      { name: 'Kalash, Jata Nariyal, Lal Chunri', qty: '1 set', estInr: 150 },
      { name: 'Havan Samagri, Aam ki Lakdi & Shuddh Ghee', qty: '1 kg + 500g', estInr: 450 },
      { name: 'Gangajal, Gomutra, Navgrah Samidha', qty: '1 set', estInr: 180 },
      { name: 'Naya Bartan (Doodh ubalne ke liye)', qty: '1', estInr: 350 },
      { name: 'Mithai & Panchmeva Prasad', qty: '1 kg', estInr: 400 },
    ],
  },
  diwali: {
    short: 'Diwali Puja',
    title: 'Diwali Ganesh-Lakshmi Puja Samagri',
    tip: 'Pradosh Kaal (sandhya) mein sthir lagna mein Lakshmi-Ganesh poojan sarvottam hai.',
    items: [
      { name: 'Mitti ke Lakshmi-Ganesh Murti', qty: '1 joda', estInr: 250 },
      { name: 'Mitti ke Diye & Sarson Tel / Ghee', qty: '21 + 1L', estInr: 240 },
      { name: 'Kheel-Batashe & Kamal Gatta', qty: '500g + 11', estInr: 130 },
      { name: 'Chandi ka Sikka, Haldi Ganth, Supari', qty: '1 set', estInr: 80 },
      { name: 'Phool Mala, Kamal Phool, Roli-Chawal', qty: '1 set', estInr: 140 },
    ],
  },
  shivratri: {
    short: 'Rudrabhishek',
    title: 'Rudrabhishek & Shiv Puja Samagri',
    tip: 'Pradosh ya Somwar ko Belpatra, Gangajal aur kachche doodh se abhishek shubh hota hai.',
    items: [
      { name: 'Belpatra (3 patte wala) & Dhatura', qty: '108 + 5', estInr: 60 },
      { name: 'Kachcha Doodh, Dahi, Shahad, Ghee, Gangajal', qty: '1 set', estInr: 200 },
      { name: 'Safed Chandan, Bhasm, Janeu', qty: '1 set', estInr: 70 },
      { name: 'Kala Til, Jau, Akshat, Kapoor', qty: '1 packet', estInr: 90 },
    ],
  },
  hawan: {
    short: 'Hawan',
    title: 'Vedic Hawan & Shanti Path Samagri',
    tip: 'Aam ki sukhi samidha aur shuddh desi cow ghee se ahuti dene se vatavaran shuddh hota hai.',
    items: [
      { name: 'Hawan Kund & Aam ki Samidha Lakdi', qty: '1 + 2 kg', estInr: 320 },
      { name: 'Shuddh Desi Ghee & Hawan Samagri', qty: '500g + 1kg', estInr: 550 },
      { name: 'Navgrah Lakdi Set & Camphor (Kapur)', qty: '1 set', estInr: 120 },
      { name: 'Purnahuti Nariyal, Lal Kapda, Supari', qty: '1 set', estInr: 110 },
    ],
  },
};

export const PujaChecklistView: React.FC<{ language?: string }> = ({ language = 'hinglish' }) => {
  const saved = (() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw) as { presetKey: string; title: string; tip: string; items: SamagriItem[] };
    } catch {
      // ignore
    }
    return null;
  })();

  const [presetKey, setPresetKey] = useState<string>(saved?.presetKey || 'satyanarayan');
  const [customOccasion, setCustomOccasion] = useState('');
  const [title, setTitle] = useState(saved?.title || PRESET_PUJAS.satyanarayan.title);
  const [tip, setTip] = useState(saved?.tip || PRESET_PUJAS.satyanarayan.tip);
  const [items, setItems] = useState<SamagriItem[]>(
    () =>
      saved?.items ||
      PRESET_PUJAS.satyanarayan.items.map((it, idx) => ({ ...it, id: `p_${idx}`, checked: false }))
  );
  const [newItemName, setNewItemName] = useState('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ presetKey, title, tip, items }));
    } catch {
      // ignore
    }
  }, [presetKey, title, tip, items]);

  const loadPreset = (key: string) => {
    setPresetKey(key);
    const p = PRESET_PUJAS[key];
    if (!p) return;
    setTitle(p.title);
    setTip(p.tip);
    setItems(p.items.map((it, idx) => ({ ...it, id: `${key}_${idx}`, checked: false })));
  };

  const handleGenerateCustom = async () => {
    if (!customOccasion.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const data = await resilientJsonFetch<{
        title: string;
        muhuratTip: string;
        items: Array<{ name: string; qty: string; estInr: number }>;
      }>('/api/features/puja-list', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ occasion: customOccasion.trim(), language }),
      });
      setPresetKey('custom');
      setTitle(data.title || customOccasion.trim());
      setTip(data.muhuratTip || '');
      setItems((data.items || []).map((it, idx) => ({ ...it, id: `ai_${idx}`, checked: false })));
    } catch (err: any) {
      setError(err?.message || 'Checklist ban nahi payi.');
    } finally {
      setLoading(false);
    }
  };

  const doneCount = items.filter((i) => i.checked).length;
  const totalInr = items.reduce((sum, i) => sum + (Number(i.estInr) || 0), 0);
  const shareText = `${title}\n${tip ? `${tip}\n` : ''}\n${items
    .map((it) => `${it.checked ? '[x]' : '[ ]'} ${it.name} (${it.qty}) - ₹${it.estInr}`)
    .join('\n')}\n\nTotal Est: ₹${totalInr.toLocaleString('en-IN')}`;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-500/15 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
              <ListChecks className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Puja Samagri, Vivah &amp; Sanskar Checklist
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Auto-saved tickable bazaar list, budget ₹ estimate aur 1-tap WhatsApp share
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {Object.entries(PRESET_PUJAS).map(([key, val]) => (
              <button
                key={key}
                type="button"
                onClick={() => loadPreset(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  presetKey === key
                    ? 'bg-orange-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                {val.short}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            value={customOccasion}
            onChange={(e) => setCustomOccasion(e.target.value)}
            placeholder="Koi aur Puja/Vivah likhein (e.g. Chhath Puja, Mundan, Haldi Ceremony)..."
            className="flex-1 min-w-[220px] h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
          />
          <button
            type="button"
            disabled={loading || !customOccasion.trim()}
            onClick={() => void handleGenerateCustom()}
            className="h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>Generate Checklist</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
            {tip && <p className="text-slate-500 dark:text-slate-400 mt-0.5">{tip}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {doneCount}/{items.length} Done · Est. ₹{totalInr.toLocaleString('en-IN')}
            </span>
            <button
              type="button"
              onClick={() => setItems((prev) => prev.map((it) => ({ ...it, checked: false })))}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
            {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
              <button
                type="button"
                onClick={() => void navigator.share({ title, text: shareText }).catch(() => {})}
                className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold inline-flex items-center gap-1"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share</span>
              </button>
            )}
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(shareText);
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1600);
                } catch {
                  // ignore
                }
              }}
              className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold inline-flex items-center gap-1"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied!' : 'Copy List'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {items.map((it) => (
            <div
              key={it.id}
              className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition-colors ${
                it.checked
                  ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 line-through text-slate-400'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white'
              }`}
            >
              <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={it.checked}
                  onChange={() =>
                    setItems((prev) =>
                      prev.map((row) => (row.id === it.id ? { ...row, checked: !row.checked } : row))
                    )
                  }
                />
                <span className="font-medium truncate">{it.name}</span>
              </label>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {it.qty} · ₹{it.estInr}
                </span>
                <button
                  type="button"
                  onClick={() => setItems((prev) => prev.filter((row) => row.id !== it.id))}
                  aria-label="Delete item"
                  className="p-1 text-slate-400 hover:text-red-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newItemName.trim()) return;
            setItems((prev) => [
              ...prev,
              { id: `u_${Date.now()}`, name: newItemName.trim(), qty: '1', estInr: 50, checked: false },
            ]);
            setNewItemName('');
          }}
          className="flex gap-2 pt-1"
        >
          <input
            type="text"
            value={newItemName}
            onChange={(e) => setNewItemName(e.target.value)}
            placeholder="Apna item add karein..."
            className="flex-1 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
          />
          <button
            type="submit"
            className="h-9 px-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
        </form>
      </div>
    </div>
  );
};
