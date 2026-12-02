import React, { useMemo, useState } from 'react';
import {
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Link2,
  Loader2,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { createUniversalShareLink } from '../../utils/universalLinkClient';

type VaultFolder = 'All' | 'Bills & Receipts' | 'IDs & Docs' | 'Notes' | 'Personal';

interface IndexedVaultPhoto {
  id: string;
  title: string;
  category: Exclude<VaultFolder, 'All'>;
  summary: string;
  extractedText: string;
  tags: string[];
  thumbDataUrl: string;
  createdAt: number;
}

const VAULT_STORAGE_KEY = 'india_smart_photo_vault_v1';
const FOLDERS: VaultFolder[] = ['All', 'Bills & Receipts', 'IDs & Docs', 'Notes', 'Personal'];

function safeReadVault(): IndexedVaultPhoto[] {
  try {
    const raw = localStorage.getItem(VAULT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function makeThumbnailDataUrl(file: File): Promise<{ uploadB64: string; thumbUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const fullDataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const maxSide = 480;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * scale));
        c.height = Math.max(1, Math.round(img.height * scale));
        const ctx = c.getContext('2d');
        ctx?.drawImage(img, 0, 0, c.width, c.height);
        const thumbUrl = c.toDataURL('image/jpeg', 0.72);
        resolve({
          uploadB64: fullDataUrl.split(',')[1] || '',
          thumbUrl,
        });
      };
      img.onerror = () => reject(new Error('Image decode failed'));
      img.src = fullDataUrl;
    };
    reader.onerror = () => reject(new Error('File read failed'));
    reader.readAsDataURL(file);
  });
}

export const SmartPhotoVaultView: React.FC<{ onError?: (msg: string | null) => void }> = ({
  onError,
}) => {
  const [items, setItems] = useState<IndexedVaultPhoto[]>(safeReadVault);
  const [folder, setFolder] = useState<VaultFolder>('All');
  const [searchQ, setSearchQ] = useState('');
  const [indexing, setIndexing] = useState(false);
  const [selected, setSelected] = useState<IndexedVaultPhoto | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const persist = (next: IndexedVaultPhoto[]) => {
    setItems(next);
    try {
      localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(next.slice(0, 40)));
    } catch {
      onError?.('Browser storage full — purane items delete karein.');
    }
  };

  const handleUpload = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 5.5 * 1024 * 1024) {
      onError?.('Please select a photo under 5.5 MB.');
      return;
    }
    setIndexing(true);
    onError?.(null);
    try {
      const { uploadB64, thumbUrl } = await makeThumbnailDataUrl(file);
      const res = await fetch('/api/vault/ocr-index', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: uploadB64,
          mimeType: file.type || 'image/jpeg',
          fileName: file.name,
        }),
      });
      const data = (await res.json()) as {
        category?: string;
        title?: string;
        summary?: string;
        extractedText?: string;
        tags?: string[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'OCR failed.');

      const validCat = (['Bills & Receipts', 'IDs & Docs', 'Notes', 'Personal'].includes(
        data.category || ''
      )
        ? data.category
        : 'Personal') as Exclude<VaultFolder, 'All'>;

      const entry: IndexedVaultPhoto = {
        id: `v_${Date.now().toString(36)}`,
        title: data.title || file.name,
        category: validCat,
        summary: data.summary || '',
        extractedText: data.extractedText || '',
        tags: Array.isArray(data.tags) ? data.tags : [],
        thumbDataUrl: thumbUrl,
        createdAt: Date.now(),
      };
      persist([entry, ...items]);
      setSelected(entry);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Photo index failed.');
    } finally {
      setIndexing(false);
    }
  };

  const filtered = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return items.filter((item) => {
      if (folder !== 'All' && item.category !== folder) return false;
      if (!q) return true;
      const haystack = `${item.title} ${item.summary} ${item.extractedText} ${item.tags.join(' ')} ${item.category}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [folder, items, searchQ]);

  const handleMakePhotoLink = async (item: IndexedVaultPhoto) => {
    try {
      const created = await createUniversalShareLink({
        kind: 'photo',
        title: item.title,
        description: item.summary,
        payload: {
          dataUrl: item.thumbDataUrl,
          text: item.extractedText,
        },
      });
      await navigator.clipboard?.writeText(created.shareUrl).catch(() => {});
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Upload + OCR Search Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-sky-400/20 bg-white dark:bg-[#07132E] p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="Search inside photos (e.g. 'bijli bill', 'warranty', 'PAN', 'coaching notes')..."
              className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 text-xs sm:text-sm"
            />
          </div>

          <label className="h-11 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer shrink-0">
            {indexing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            <span>{indexing ? 'Scanning OCR...' : 'Add & OCR Photo'}</span>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => void handleUpload(e.target.files?.[0])}
              disabled={indexing}
              className="hidden"
            />
          </label>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {FOLDERS.map((f) => {
            const count =
              f === 'All' ? items.length : items.filter((i) => i.category === f).length;
            return (
              <button
                key={f}
                type="button"
                onClick={() => setFolder(f)}
                className={`h-9 px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 border ${
                  folder === f
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>
                  {f} ({count})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 py-14 px-6 text-center space-y-2">
          <ImageIcon className="w-10 h-10 text-blue-500 mx-auto" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Smart Photo & Document OCR Vault
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Koi bhi bill, receipt, handwritten note ya ID photo upload karein — INDIA automatically uske andar ka saara text padhkar folder me sort kar dega.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filtered.map((item) => (
              <div
                key={item.id}
                onClick={() => setSelected(item)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') setSelected(item);
                }}
                className={`cursor-pointer rounded-2xl border p-3 space-y-2 transition-colors ${
                  selected?.id === item.id
                    ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#07132E]'
                }`}
              >
                <img
                  src={item.thumbDataUrl}
                  alt={item.title}
                  className="w-full h-36 object-cover rounded-xl border border-slate-200 dark:border-slate-800"
                />
                <div className="space-y-1">
                  <div className="text-[10px] font-mono text-sky-600 dark:text-sky-400">
                    {item.category}
                  </div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {item.title}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                    {item.summary}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {selected && (
            <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-sky-400/20 bg-white dark:bg-[#07132E] p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-mono text-sky-500">{selected.category}</span>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {selected.title}
                  </h3>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleMakePhotoLink(selected)}
                    className="h-8 px-2.5 rounded-lg bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>{copiedId === selected.id ? 'Copied' : 'Make Link'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = items.filter((i) => i.id !== selected.id);
                      persist(next);
                      setSelected(null);
                    }}
                    className="h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-500 flex items-center justify-center"
                    title="Delete item"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <img
                src={selected.thumbDataUrl}
                alt={selected.title}
                className="w-full max-h-56 object-contain rounded-xl bg-slate-950"
              />

              <div className="space-y-1">
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                  <FileText className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Extracted OCR Text</span>
                </div>
                <pre className="whitespace-pre-wrap text-[11px] font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3 max-h-48 overflow-y-auto text-slate-700 dark:text-slate-200">
                  {selected.extractedText || 'No text detected'}
                </pre>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
