import React, { useRef, useState } from 'react';
import { Camera, Check, Copy, Loader2, Sprout, X } from 'lucide-react';
import { resilientJsonFetch } from '../../utils/resilientFetch';
import { MarkdownRenderer } from '../MarkdownRenderer';

const COMMON_PROBLEMS = [
  'Patti peeli ho rahi hai (Nitrogen/Iron kami)',
  'Fasal me keeda / sundi lag rahi hai',
  'Patti par kale/bhure daag (Fungus)',
  'Poora NPK khaad aur sinchai time-table batayein',
];

export const KisanFasalView: React.FC<{ language?: string }> = ({ language = 'hinglish' }) => {
  const [crop, setCrop] = useState('Wheat (Gehu)');
  const [state, setState] = useState('Uttar Pradesh / Bihar');
  const [soil, setSoil] = useState('Domat / Alluvial');
  const [season, setSeason] = useState('Rabi');
  const [acreage, setAcreage] = useState('2 Acre');
  const [problem, setProblem] = useState('');
  const [imageData, setImageData] = useState('');
  const [mimeType, setMimeType] = useState('image/jpeg');
  const [previewUrl, setPreviewUrl] = useState('');
  const [adviceMd, setAdviceMd] = useState('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileRef = useRef<HTMLInputElement | null>(null);

  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setMimeType(f.type || 'image/jpeg');
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result || '');
      setPreviewUrl(url);
      setImageData(url.includes(',') ? url.split(',')[1] : url);
    };
    reader.readAsDataURL(f);
  };

  const clearPhoto = () => {
    setPreviewUrl('');
    setImageData('');
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleSubmit = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await resilientJsonFetch<{ adviceMarkdown: string }>('/api/features/kisan-advice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          crop,
          state,
          soil,
          season,
          acreage,
          problem,
          imageData,
          mimeType,
          language,
        }),
      });
      setAdviceMd(data.adviceMarkdown || '');
    } catch (err: any) {
      setError(err?.message || 'Kisan guidance generate nahi ho paya.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-600/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Sprout className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Kisan Fasal Calendar &amp; Crop Doctor
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Buvai, NPK khaad schedule, sinchai timetable aur patti photo se fasal bimari jaanch
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-xs">
          <select
            value={crop}
            onChange={(e) => setCrop(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-slate-900 dark:text-white"
          >
            <option>Wheat (Gehu)</option>
            <option>Paddy (Dhaan)</option>
            <option>Potato (Aaloo)</option>
            <option>Mustard (Sarso)</option>
            <option>Sugarcane (Ganna)</option>
            <option>Tomato / Sabzi</option>
            <option>Maize (Makka)</option>
            <option>Onion (Pyaaz)</option>
          </select>
          <input
            type="text"
            value={state}
            onChange={(e) => setState(e.target.value)}
            placeholder="Rajya / Jila"
            className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-slate-900 dark:text-white"
          />
          <select
            value={soil}
            onChange={(e) => setSoil(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-slate-900 dark:text-white"
          >
            <option>Domat / Alluvial</option>
            <option>Kali Mitti (Black Soil)</option>
            <option>Baluai (Sandy)</option>
            <option>Lal Mitti (Red Soil)</option>
          </select>
          <select
            value={season}
            onChange={(e) => setSeason(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-slate-900 dark:text-white"
          >
            <option>Rabi</option>
            <option>Kharif</option>
            <option>Zaid (Summer)</option>
          </select>
          <input
            type="text"
            value={acreage}
            onChange={(e) => setAcreage(e.target.value)}
            placeholder="Area (e.g. 2 Acre)"
            className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-slate-900 dark:text-white"
          />
        </div>

        <div className="flex flex-wrap gap-1.5 text-[11px]">
          {COMMON_PROBLEMS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setProblem(p)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-slate-700 dark:text-slate-200 font-medium"
            >
              {p}
            </button>
          ))}
        </div>

        <input
          type="text"
          value={problem}
          onChange={(e) => setProblem(e.target.value)}
          placeholder="Optional: Koi bimari ya keeda dikh raha ho toh likhein..."
          className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
        />

        <input ref={fileRef} type="file" accept="image/*" onChange={handlePhoto} className="hidden" />

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Camera className="w-4 h-4 text-emerald-600" />
            <span>{previewUrl ? 'Change Crop Photo' : 'Upload Leaf/Crop Photo (Optional)'}</span>
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => void handleSubmit()}
            className="h-11 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sprout className="w-4 h-4" />}
            <span>Generate Fasal Schedule &amp; Remedy</span>
          </button>
        </div>

        {previewUrl && (
          <div className="relative inline-block">
            <img
              src={previewUrl}
              alt="Crop preview"
              className="w-36 h-28 object-cover rounded-xl border border-slate-200 dark:border-slate-700"
            />
            <button
              type="button"
              onClick={clearPhoto}
              aria-label="Remove crop photo"
              className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-slate-900 text-white flex items-center justify-center shadow"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {adviceMd && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
              {crop} Advisory ({acreage})
            </span>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(adviceMd);
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1600);
                } catch {
                  // ignore
                }
              }}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy Advisory'}</span>
            </button>
          </div>
          <MarkdownRenderer content={adviceMd} />
        </div>
      )}
    </div>
  );
};
