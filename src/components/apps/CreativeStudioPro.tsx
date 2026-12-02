import React, { useEffect, useState } from 'react';
import {
  Brush,
  Camera,
  Check,
  Copy,
  Download,
  Eraser,
  Film,
  History,
  Image as ImageIcon,
  Layers,
  Loader2,
  Maximize2,
  Palette,
  PenTool,
  RefreshCw,
  Share2,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { resilientJsonFetch } from '../../utils/resilientFetch';
import {
  applyPhotoEditsReal,
  DEFAULT_PHOTO_EDIT_PARAMS,
  type PhotoEditParams,
  rasterizeSvgToPng,
  removeBackgroundSmartReal,
  restoreOldPhotoReal,
  upscaleImageReal,
} from '../../utils/creativePixelEngine';
import type {
  CreativeAspectRatio,
  CreativeModuleId,
  CreativeQuality,
} from '../../../server/creativeStudio';

interface CreativeModuleMeta {
  id: CreativeModuleId;
  label: string;
  shortDesc: string;
  badgeText: string;
  icon: React.ComponentType<{ className?: string }>;
}

const CREATIVE_MODULES: CreativeModuleMeta[] = [
  { id: 'poster_banner', label: 'Poster & Banner', shortDesc: 'Custom vector posters & social banners', badgeText: 'Live Vector + PNG', icon: Layers },
  { id: 'logo_designer', label: 'Logo Designer', shortDesc: 'Brand marks & wordmarks with SVG + PNG', badgeText: 'Live Vector + PNG', icon: Sparkles },
  { id: 'thumbnail_generator', label: 'Thumbnail Maker', shortDesc: 'High-CTR 16:9 video thumbnails', badgeText: 'Live Vector + PNG', icon: Film },
  { id: 'photo_edit', label: 'AI Photo Editing', shortDesc: 'Brightness, contrast, warmth & sharpen', badgeText: 'Real Pixel Engine', icon: Sliders },
  { id: 'background_removal', label: 'Bg Remover', shortDesc: 'Transparent PNG cutout with tolerance', badgeText: 'Real Pixel Cutout', icon: Eraser },
  { id: 'image_upscale', label: 'Image Upscaler', shortDesc: 'Real 2x & 4x high-res sharpen upscale', badgeText: 'Real 2x/4x PNG', icon: Maximize2 },
  { id: 'photo_restoration', label: 'Old Photo Restore', shortDesc: 'Auto-levels fade fix & detail clarity', badgeText: 'Real Pixel Restore', icon: History },
  { id: 'prompt_enhancer', label: 'Prompt Enhancer', shortDesc: 'Cinema-grade prompt + negative prompt', badgeText: 'Live AI Architect', icon: Wand2 },
  { id: 'text_to_image', label: 'Text-to-Image', shortDesc: 'Art direction blueprint (+Paid Diffusion)', badgeText: 'Requires Billing Key', icon: ImageIcon },
  { id: 'image_to_image', label: 'Image-to-Image', shortDesc: 'Reference transform blueprint', badgeText: 'Requires Billing Key', icon: RefreshCw },
  { id: '3d_image', label: '3D Image Gen', shortDesc: 'Isometric & 3D scene specification', badgeText: 'Requires Billing Key', icon: Palette },
  { id: 'anime_cartoon', label: 'Anime & Cartoon', shortDesc: 'Stylized character sheet blueprint', badgeText: 'Requires Billing Key', icon: Brush },
  { id: 'sketch_to_image', label: 'Sketch-to-Image', shortDesc: 'Sketch analysis & render blueprint', badgeText: 'Requires Billing Key', icon: PenTool },
  { id: 'product_photography', label: 'Product Photo', shortDesc: 'Studio packshot lighting blueprint', badgeText: 'Requires Billing Key', icon: Camera },
  { id: 'gallery', label: 'History & Gallery', shortDesc: 'Saved creations & one-tap reload', badgeText: 'Local Vault', icon: ImageIcon },
  { id: 'download_share', label: 'Download & Share', shortDesc: 'Export PNG/SVG or share to WhatsApp', badgeText: 'Export Hub', icon: Share2 },
];

const ARTISTIC_STYLES = [
  'Photorealistic',
  'Cinematic Editorial',
  'Minimalist Vector',
  '3D Studio Render',
  'Anime & Manga',
  'Bold YouTube Pop',
  'Royal Indian Heritage',
  'Luxury Brand Gold',
];

interface GalleryItem {
  id: string;
  title: string;
  moduleId: CreativeModuleId;
  prompt: string;
  aspectRatio: CreativeAspectRatio;
  pngDataUrl: string;
  svgMarkup?: string;
  notes?: string;
  createdAt: number;
}

interface BlueprintResult {
  enhancedPrompt?: string;
  negativePrompt?: string;
  composition?: string;
  lighting?: string;
  cameraAngle?: string;
  colorPalette?: string[];
  designNotes?: string;
}

const GALLERY_STORAGE_KEY = 'india_creative_studio_gallery_v1';

export const CreativeStudioPro: React.FC<{ onError?: (msg: string | null) => void }> = ({ onError }) => {
  const [activeModule, setActiveModule] = useState<CreativeModuleId>('poster_banner');
  const [prompt, setPrompt] = useState('');
  const [negativePrompt, setNegativePrompt] = useState('blurry, watermark, cluttered text, low contrast');
  const [aspectRatio, setAspectRatio] = useState<CreativeAspectRatio>('1:1');
  const [style, setStyle] = useState<string>('Minimalist Vector');
  const [quality, setQuality] = useState<CreativeQuality>('hd');
  const [imageCount, setImageCount] = useState<number>(2);

  const [refImageUrl, setRefImageUrl] = useState<string>('');
  const [refMimeType, setRefMimeType] = useState<string>('image/jpeg');

  // Pixel Editor state
  const [editParams, setEditParams] = useState<PhotoEditParams>(DEFAULT_PHOTO_EDIT_PARAMS);
  const [bgTolerance, setBgTolerance] = useState<number>(36);
  const [upscaleFactor, setUpscaleFactor] = useState<2 | 4>(2);
  const [processedImageUrl, setProcessedImageUrl] = useState<string>('');
  const [processedMeta, setProcessedMeta] = useState<string>('');

  // Generation & Results state
  const [busy, setBusy] = useState(false);
  const [enhancing, setEnhancing] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [quotaInfo, setQuotaInfo] = useState<{ remaining: number; limit: number } | null>(null);
  const [dependencyNotice, setDependencyNotice] = useState<string | null>(null);
  const [blueprint, setBlueprint] = useState<BlueprintResult | null>(null);
  const [enhancedInfo, setEnhancedInfo] = useState<{ composition?: string; lighting?: string; palette?: string[] } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [generatedResults, setGeneratedResults] = useState<GalleryItem[]>([]);
  const [gallery, setGallery] = useState<GalleryItem[]>(() => {
    try {
      const raw = localStorage.getItem(GALLERY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });

  useEffect(() => {
    try {
      const seeded = localStorage.getItem('india_brain_seed_creative_studio');
      if (seeded) {
        setPrompt(seeded);
        localStorage.removeItem('india_brain_seed_creative_studio');
      }
    } catch {
      // ignore
    }
  }, []);

  const persistGallery = (items: GalleryItem[]) => {
    setGallery(items);
    try {
      localStorage.setItem(GALLERY_STORAGE_KEY, JSON.stringify(items.slice(0, 18)));
    } catch {
      // Keep recent 8 if localStorage quota is tight
      try {
        localStorage.setItem(GALLERY_STORAGE_KEY, JSON.stringify(items.slice(0, 8)));
      } catch {
        // ignore
      }
    }
  };

  const addToGallery = (items: GalleryItem[]) => {
    const next = [...items, ...gallery].slice(0, 18);
    persistGallery(next);
  };

  const handleUploadReference = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      setLocalError('Reference image must be under 6 MB.');
      return;
    }
    setLocalError(null);
    setRefMimeType(file.type || 'image/jpeg');
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setRefImageUrl(dataUrl);
      setProcessedImageUrl(dataUrl);
      setProcessedMeta('Reference photo loaded — ready for pixel tools.');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleEnhancePrompt = async () => {
    if (!prompt.trim()) {
      setLocalError('Write a short visual idea first to enhance it.');
      return;
    }
    setEnhancing(true);
    setLocalError(null);
    try {
      const res = await resilientJsonFetch<{
        enhancedPrompt?: string;
        negativePrompt?: string;
        composition?: string;
        lighting?: string;
        colorPalette?: string[];
        quota?: { remaining: number; limit: number };
      }>('/api/creative-studio/enhance-prompt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          negativePrompt,
          moduleId: activeModule,
          style,
          aspectRatio,
          quality,
          referenceImageBase64: refImageUrl,
          referenceMimeType: refMimeType,
        }),
      });
      if (res.enhancedPrompt) setPrompt(res.enhancedPrompt);
      if (res.negativePrompt) setNegativePrompt(res.negativePrompt);
      setEnhancedInfo({
        composition: res.composition,
        lighting: res.lighting,
        palette: res.colorPalette,
      });
      if (res.quota) setQuotaInfo(res.quota);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Prompt enhancement failed.';
      setLocalError(msg);
      onError?.(msg);
    } finally {
      setEnhancing(false);
    }
  };

  const handleRunModule = async () => {
    setLocalError(null);
    setDependencyNotice(null);
    onError?.(null);

    if (activeModule === 'prompt_enhancer') {
      await handleEnhancePrompt();
      return;
    }

    // Real pixel transforms run locally + optional Gemini Vision preset
    if (
      activeModule === 'photo_edit' ||
      activeModule === 'background_removal' ||
      activeModule === 'image_upscale' ||
      activeModule === 'photo_restoration'
    ) {
      if (!refImageUrl) {
        setLocalError('Upload a photo first using "Reference Image Upload" to process pixels.');
        return;
      }
      setBusy(true);
      try {
        let outUrl = refImageUrl;
        let meta = '';
        if (activeModule === 'photo_edit') {
          const edited = await applyPhotoEditsReal(refImageUrl, editParams);
          outUrl = edited.dataUrl;
          meta = `Edited ${edited.width}×${edited.height}px PNG`;
        } else if (activeModule === 'background_removal') {
          const cutout = await removeBackgroundSmartReal(refImageUrl, bgTolerance);
          outUrl = cutout.dataUrl;
          meta = `Transparent PNG · ${cutout.removedPct}% border removed (${cutout.width}×${cutout.height}px)`;
        } else if (activeModule === 'image_upscale') {
          const up = await upscaleImageReal(refImageUrl, upscaleFactor);
          outUrl = up.dataUrl;
          meta = `Upscaled ${upscaleFactor}×: ${up.origWidth}×${up.origHeight} → ${up.width}×${up.height}px`;
        } else if (activeModule === 'photo_restoration') {
          const restored = await restoreOldPhotoReal(refImageUrl);
          outUrl = restored.dataUrl;
          meta = `Restored contrast & sharpness (${restored.width}×${restored.height}px)`;
        }

        setProcessedImageUrl(outUrl);
        setProcessedMeta(meta);
        const item: GalleryItem = {
          id: `pix-${Date.now()}`,
          title: CREATIVE_MODULES.find((m) => m.id === activeModule)?.label || 'Edited Image',
          moduleId: activeModule,
          prompt: prompt || meta,
          aspectRatio,
          pngDataUrl: outUrl,
          notes: meta,
          createdAt: Date.now(),
        };
        setGeneratedResults([item]);
        addToGallery([item]);
      } catch (err) {
        setLocalError(err instanceof Error ? err.message : 'Pixel processing failed.');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!prompt.trim() && !refImageUrl) {
      setLocalError('Please enter a prompt or upload a reference image.');
      return;
    }

    setBusy(true);
    try {
      const res = await resilientJsonFetch<{
        mode: string;
        requiresPaidImageModel?: boolean;
        dependencyNotice?: string;
        enhancedPrompt?: string;
        negativePrompt?: string;
        designs?: Array<{ id: string; title: string; palette?: string[]; svg: string; designNotes?: string }>;
        blueprint?: BlueprintResult;
        quota?: { remaining: number; limit: number };
      }>(
        '/api/creative-studio/generate',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            moduleId: activeModule,
            prompt,
            negativePrompt,
            aspectRatio,
            style,
            quality,
            count: imageCount,
            referenceImageBase64: refImageUrl,
            referenceMimeType: refMimeType,
          }),
        },
        0,
        40000
      );

      if (res.quota) setQuotaInfo(res.quota);

      if (res.mode === 'vector_design' && Array.isArray(res.designs)) {
        const rendered: GalleryItem[] = [];
        for (const d of res.designs) {
          const png = await rasterizeSvgToPng(d.svg, aspectRatio, quality);
          rendered.push({
            id: d.id,
            title: d.title,
            moduleId: activeModule,
            prompt,
            aspectRatio,
            pngDataUrl: png,
            svgMarkup: d.svg,
            notes: d.designNotes,
            createdAt: Date.now(),
          });
        }
        setGeneratedResults(rendered);
        addToGallery(rendered);
        setBlueprint(null);
      } else {
        setDependencyNotice(res.dependencyNotice || null);
        setBlueprint(res.blueprint || null);
        if (res.blueprint?.enhancedPrompt) setPrompt(res.blueprint.enhancedPrompt);
        if (res.blueprint?.negativePrompt) setNegativePrompt(res.blueprint.negativePrompt);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Generation failed.';
      setLocalError(msg);
      onError?.(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleAiPixelAutoPreset = async () => {
    if (!refImageUrl) {
      setLocalError('Upload a reference image first for AI Vision analysis.');
      return;
    }
    setBusy(true);
    setLocalError(null);
    try {
      const res = await resilientJsonFetch<{
        recommendations?: {
          brightness?: number;
          contrast?: number;
          saturation?: number;
          warmth?: number;
          sharpness?: number;
          vignette?: number;
          bgTolerance?: number;
          analysisSummary?: string;
        };
        quota?: { remaining: number; limit: number };
      }>('/api/creative-studio/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          moduleId: activeModule,
          prompt: prompt || 'Smart editorial color & clarity preset',
          referenceImageBase64: refImageUrl,
          referenceMimeType: refMimeType,
        }),
      });
      if (res.quota) setQuotaInfo(res.quota);
      const r = res.recommendations;
      if (r) {
        const nextParams: PhotoEditParams = {
          brightness: Number(r.brightness) || 0,
          contrast: Number(r.contrast) || 0,
          saturation: Number(r.saturation) || 0,
          warmth: Number(r.warmth) || 0,
          sharpness: Number(r.sharpness) || 20,
          vignette: Number(r.vignette) || 0,
          aspectRatio: editParams.aspectRatio,
        };
        setEditParams(nextParams);
        if (typeof r.bgTolerance === 'number') setBgTolerance(r.bgTolerance);
        const edited = await applyPhotoEditsReal(refImageUrl, nextParams);
        setProcessedImageUrl(edited.dataUrl);
        setProcessedMeta(r.analysisSummary || 'AI Vision calibration applied.');
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'AI Vision preset failed.');
    } finally {
      setBusy(false);
    }
  };

  const triggerDownload = (dataUrl: string, filename: string) => {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    a.click();
  };

  const triggerSvgDownload = (svg: string, filename: string) => {
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleShareItem = async (item: GalleryItem) => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: item.title,
          text: `${item.title} — created in INDIA AI Creative Studio`,
        });
        return;
      }
      await navigator.clipboard.writeText(`${item.title}\nPrompt: ${item.prompt}`);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore user cancel
    }
  };

  const sendImageToPixelModule = (dataUrl: string, targetMod: CreativeModuleId) => {
    setRefImageUrl(dataUrl);
    setRefMimeType('image/png');
    setProcessedImageUrl(dataUrl);
    setActiveModule(targetMod);
  };

  const activeMeta = CREATIVE_MODULES.find((m) => m.id === activeModule) || CREATIVE_MODULES[0];
  const isPixelMode =
    activeModule === 'photo_edit' ||
    activeModule === 'background_removal' ||
    activeModule === 'image_upscale' ||
    activeModule === 'photo_restoration';

  return (
    <div className="space-y-4">
      {/* Studio Header Bar */}
      <div className="india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/95 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            INDIA AI Creative Studio
          </h2>
          <p className="text-xs text-slate-500 dark:text-sky-200/75">
            16 modules · Vector Design (SVG + HD PNG), Real Pixel Editing, 2x/4x Upscaling, Restoration & Prompt Architecture
          </p>
        </div>
        {quotaInfo && (
          <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-sky-200">
            Quota: {quotaInfo.remaining}/{quotaInfo.limit} hourly ops
          </div>
        )}
      </div>

      {/* 16-Module Navigation Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
        {CREATIVE_MODULES.map((mod) => {
          const Icon = mod.icon;
          const selected = activeModule === mod.id;
          return (
            <button
              key={mod.id}
              type="button"
              onClick={() => {
                setActiveModule(mod.id);
                setLocalError(null);
              }}
              className={`text-left rounded-xl border p-2.5 transition-all flex flex-col gap-1 min-h-[68px] ${
                selected
                  ? 'border-cyan-400 bg-cyan-500/12 dark:bg-cyan-500/15 text-slate-900 dark:text-white'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#081534]/85 text-slate-700 dark:text-sky-100 hover:border-cyan-400/50'
              }`}
            >
              <div className="flex items-center gap-1.5">
                <Icon className={`w-3.5 h-3.5 shrink-0 ${selected ? 'text-cyan-500' : 'text-slate-400 dark:text-sky-300/70'}`} />
                <span className="text-xs font-semibold truncate">{mod.label}</span>
              </div>
              <span className="text-[10px] text-slate-500 dark:text-sky-200/70 truncate">
                {mod.badgeText}
              </span>
            </button>
          );
        })}
      </div>

      {localError && (
        <div className="rounded-xl border border-rose-400/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-300">
          {localError}
        </div>
      )}

      {dependencyNotice && (
        <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
          <strong className="font-semibold">Honest Model Dependency Notice: </strong>
          {dependencyNotice}
        </div>
      )}

      {/* Gallery or Export Hub Views */}
      {activeModule === 'gallery' || activeModule === 'download_share' ? (
        <div className="india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/95 p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {activeModule === 'gallery' ? 'Image History & Gallery' : 'Download & Sharing Hub'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-sky-200/75 tabular-nums">
                {gallery.length} saved asset(s)
              </p>
            </div>
            {gallery.length > 0 && (
              <button
                type="button"
                onClick={() => persistGallery([])}
                className="rounded-lg border border-rose-400/30 px-3 py-1.5 text-xs font-semibold text-rose-500 hover:bg-rose-500/10 inline-flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear History</span>
              </button>
            )}
          </div>

          {gallery.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500 dark:text-sky-200/70">
              No saved creations yet. Create a Logo, Poster, Thumbnail, or edit a photo to store it here.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {gallery.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#040E27] overflow-hidden flex flex-col"
                >
                  <div className="aspect-video bg-slate-200/60 dark:bg-slate-900 flex items-center justify-center p-2">
                    <img
                      src={item.pngDataUrl}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="max-h-48 w-auto object-contain rounded"
                    />
                  </div>
                  <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{item.title}</div>
                      <div className="text-[11px] text-slate-500 dark:text-sky-200/70 line-clamp-2 mt-0.5">
                        {item.prompt}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => triggerDownload(item.pngDataUrl, `${item.id}.png`)}
                        className="rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white px-2.5 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        <Download className="w-3 h-3" />
                        <span>PNG</span>
                      </button>
                      {item.svgMarkup && (
                        <button
                          type="button"
                          onClick={() => triggerSvgDownload(item.svgMarkup!, `${item.id}.svg`)}
                          className="rounded-lg border border-sky-400/30 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-sky-100"
                        >
                          SVG
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => sendImageToPixelModule(item.pngDataUrl, 'photo_edit')}
                        className="rounded-lg border border-sky-400/30 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-sky-100"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleShareItem(item)}
                        className="rounded-lg border border-sky-400/30 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-sky-100 inline-flex items-center gap-1"
                      >
                        {copiedId === item.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Share2 className="w-3 h-3" />}
                        <span>{copiedId === item.id ? 'Copied' : 'Share'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Main Two-Column Creative Workbench */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Controls Column */}
          <div className="lg:col-span-5 india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/95 p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">{activeMeta.label}</h3>
                <p className="text-[11px] text-slate-500 dark:text-sky-200/75">{activeMeta.shortDesc}</p>
              </div>
              <span className="text-[11px] font-medium text-cyan-600 dark:text-cyan-300 shrink-0">
                {activeMeta.badgeText}
              </span>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">Prompt</label>
                <button
                  type="button"
                  disabled={enhancing || !prompt.trim()}
                  onClick={() => void handleEnhancePrompt()}
                  className="text-[11px] font-semibold text-cyan-600 dark:text-cyan-300 hover:underline inline-flex items-center gap-1 disabled:opacity-40"
                >
                  {enhancing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Wand2 className="w-3 h-3" />}
                  <span>Enhance Prompt</span>
                </button>
              </div>
              <textarea
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Describe subject, headline text, mood, colors, lighting..."
                className="w-full p-2.5 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">Negative Prompt (Avoid)</label>
              <input
                type="text"
                value={negativePrompt}
                onChange={(e) => setNegativePrompt(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs text-slate-900 dark:text-white"
              />
            </div>

            {/* Aspect Ratio, Quality, Style, Count */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">Aspect Ratio</label>
                <div className="grid grid-cols-4 gap-1">
                  {(['1:1', '16:9', '9:16', '4:3'] as CreativeAspectRatio[]).map((ar) => (
                    <button
                      key={ar}
                      type="button"
                      onClick={() => {
                        setAspectRatio(ar);
                        setEditParams((prev) => ({ ...prev, aspectRatio: ar }));
                      }}
                      className={`h-8 rounded-lg border text-[11px] font-semibold tabular-nums ${
                        aspectRatio === ar
                          ? 'border-cyan-400 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                          : 'border-sky-400/20 bg-slate-50 dark:bg-[#040E27] text-slate-600 dark:text-sky-200/80'
                      }`}
                    >
                      {ar}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">Quality & Count</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={quality}
                    onChange={(e) => setQuality(e.target.value as CreativeQuality)}
                    className="h-8 px-2 rounded-lg border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-[11px] text-slate-900 dark:text-white"
                  >
                    <option value="standard">Standard</option>
                    <option value="hd">HD</option>
                    <option value="4k">Ultra 4K</option>
                  </select>
                  <select
                    value={imageCount}
                    onChange={(e) => setImageCount(Number(e.target.value))}
                    className="h-8 px-2 rounded-lg border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-[11px] text-slate-900 dark:text-white"
                  >
                    <option value={1}>1 Image</option>
                    <option value={2}>2 Images</option>
                    <option value={3}>3 Images</option>
                    <option value={4}>4 Images</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">Artistic Style</label>
              <select
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs text-slate-900 dark:text-white"
              >
                {ARTISTIC_STYLES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            {/* Reference Image Upload */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                  Reference Image {isPixelMode ? '(Required)' : '(Optional)'}
                </label>
                {refImageUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setRefImageUrl('');
                      setProcessedImageUrl('');
                      setProcessedMeta('');
                    }}
                    className="text-[11px] text-rose-400 hover:underline"
                  >
                    Remove
                  </button>
                )}
              </div>
              <label className="flex items-center justify-center gap-2 h-10 rounded-xl border border-dashed border-sky-400/40 bg-slate-50 dark:bg-[#040E27] text-xs font-medium text-slate-700 dark:text-sky-100 cursor-pointer hover:border-cyan-400">
                <Upload className="w-3.5 h-3.5 text-cyan-500" />
                <span>{refImageUrl ? 'Replace Reference Photo' : 'Upload Reference / Photo'}</span>
                <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleUploadReference} />
              </label>
            </div>

            {/* Module-specific Pixel Controls */}
            {activeModule === 'photo_edit' && (
              <div className="space-y-2 rounded-xl border border-sky-400/20 p-3 bg-slate-50/70 dark:bg-[#040E27]/80">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 dark:text-white">Color & Clarity Sliders</span>
                  <button
                    type="button"
                    disabled={busy || !refImageUrl}
                    onClick={() => void handleAiPixelAutoPreset()}
                    className="text-[11px] font-semibold text-cyan-600 dark:text-cyan-300 hover:underline disabled:opacity-40"
                  >
                    AI Vision Auto-Preset
                  </button>
                </div>
                {(
                  [
                    { key: 'brightness', label: 'Brightness', min: -50, max: 50 },
                    { key: 'contrast', label: 'Contrast', min: -50, max: 50 },
                    { key: 'saturation', label: 'Saturation', min: -80, max: 80 },
                    { key: 'warmth', label: 'Warmth', min: -40, max: 40 },
                    { key: 'sharpness', label: 'Sharpness', min: 0, max: 100 },
                    { key: 'vignette', label: 'Vignette', min: 0, max: 80 },
                  ] as const
                ).map((s) => (
                  <div key={s.key} className="flex items-center gap-2 text-[11px]">
                    <span className="w-20 text-slate-600 dark:text-sky-200/80">{s.label}</span>
                    <input
                      type="range"
                      min={s.min}
                      max={s.max}
                      value={editParams[s.key]}
                      onChange={(e) =>
                        setEditParams((prev) => ({ ...prev, [s.key]: Number(e.target.value) }))
                      }
                      className="flex-1 accent-cyan-500"
                    />
                    <span className="w-8 text-right font-mono tabular-nums text-slate-700 dark:text-sky-100">
                      {editParams[s.key]}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {activeModule === 'background_removal' && (
              <div className="space-y-1.5 rounded-xl border border-sky-400/20 p-3 bg-slate-50/70 dark:bg-[#040E27]/80">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700 dark:text-sky-100">Edge Cutout Tolerance</span>
                  <span className="font-mono tabular-nums text-cyan-500">{bgTolerance}</span>
                </div>
                <input
                  type="range"
                  min={12}
                  max={85}
                  value={bgTolerance}
                  onChange={(e) => setBgTolerance(Number(e.target.value))}
                  className="w-full accent-cyan-500"
                />
              </div>
            )}

            {activeModule === 'image_upscale' && (
              <div className="grid grid-cols-2 gap-2">
                {([2, 4] as const).map((factor) => (
                  <button
                    key={factor}
                    type="button"
                    onClick={() => setUpscaleFactor(factor)}
                    className={`h-9 rounded-xl border text-xs font-semibold ${
                      upscaleFactor === factor
                        ? 'border-cyan-400 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                        : 'border-sky-400/20 bg-slate-50 dark:bg-[#040E27] text-slate-600 dark:text-sky-200/80'
                    }`}
                  >
                    {factor}× Ultra Upscale
                  </button>
                ))}
              </div>
            )}

            {/* Primary Generate / Process Action */}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRunModule()}
                className="flex-1 h-11 rounded-xl india-glow-cta text-white text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>
                  {busy
                    ? 'Processing...'
                    : isPixelMode
                    ? `Apply ${activeMeta.label}`
                    : activeModule === 'prompt_enhancer'
                    ? 'Enhance Prompt'
                    : `Generate ${activeMeta.label}`}
                </span>
              </button>
              {generatedResults.length > 0 && !isPixelMode && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRunModule()}
                  title="Regenerate"
                  className="h-11 px-3.5 rounded-xl border border-sky-400/35 text-xs font-semibold text-slate-700 dark:text-sky-100 inline-flex items-center gap-1"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Regenerate</span>
                </button>
              )}
            </div>
          </div>

          {/* Output & Canvas Preview Column */}
          <div className="lg:col-span-7 india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/95 p-4 space-y-4">
            {enhancedInfo && (
              <div className="rounded-xl border border-cyan-500/25 bg-cyan-50/70 dark:bg-[#0A1E47]/70 p-3 text-xs space-y-1">
                <div className="font-semibold text-cyan-700 dark:text-cyan-300">Prompt Architect Notes</div>
                {enhancedInfo.composition && <div>Composition: {enhancedInfo.composition}</div>}
                {enhancedInfo.lighting && <div>Lighting: {enhancedInfo.lighting}</div>}
                {enhancedInfo.palette && enhancedInfo.palette.length > 0 && (
                  <div className="flex items-center gap-1.5 pt-1">
                    <span>Palette:</span>
                    {enhancedInfo.palette.map((hex) => (
                      <span
                        key={hex}
                        className="inline-block w-4 h-4 rounded border border-white/40"
                        style={{ backgroundColor: hex }}
                        title={hex}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {processedImageUrl && isPixelMode && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-cyan-500">Live Pixel Preview</span>
                  <button
                    type="button"
                    onClick={() => triggerDownload(processedImageUrl, `india-${activeModule}-${Date.now()}.png`)}
                    className="rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PNG</span>
                  </button>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[linear-gradient(45deg,#e2e8f0_25%,transparent_25%),linear-gradient(-45deg,#e2e8f0_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#e2e8f0_75%),linear-gradient(-45deg,transparent_75%,#e2e8f0_75%)] dark:bg-[linear-gradient(45deg,#0f172a_25%,transparent_25%),linear-gradient(-45deg,#0f172a_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#0f172a_75%),linear-gradient(-45deg,transparent_75%,#0f172a_75%)] bg-[length:16px_16px] p-3 flex items-center justify-center min-h-[280px]">
                  <img
                    src={processedImageUrl}
                    alt="Pixel preview"
                    referrerPolicy="no-referrer"
                    className="max-h-[380px] w-auto object-contain rounded-lg"
                  />
                </div>
                {processedMeta && (
                  <p className="text-xs text-slate-600 dark:text-sky-200/80 font-mono tabular-nums">{processedMeta}</p>
                )}
              </div>
            )}

            {generatedResults.length > 0 && !isPixelMode && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {generatedResults.map((resItem) => (
                  <div
                    key={resItem.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#040E27] overflow-hidden flex flex-col"
                  >
                    <div className="p-2 bg-slate-900/5 dark:bg-slate-950 flex items-center justify-center min-h-[200px]">
                      <img
                        src={resItem.pngDataUrl}
                        alt={resItem.title}
                        referrerPolicy="no-referrer"
                        className="max-h-64 w-auto object-contain rounded"
                      />
                    </div>
                    <div className="p-3 space-y-2">
                      <div className="text-xs font-bold text-slate-900 dark:text-white">{resItem.title}</div>
                      {resItem.notes && (
                        <p className="text-[11px] text-slate-500 dark:text-sky-200/75">{resItem.notes}</p>
                      )}
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => triggerDownload(resItem.pngDataUrl, `${resItem.id}.png`)}
                          className="rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white px-2.5 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1"
                        >
                          <Download className="w-3 h-3" />
                          <span>PNG</span>
                        </button>
                        {resItem.svgMarkup && (
                          <button
                            type="button"
                            onClick={() => triggerSvgDownload(resItem.svgMarkup!, `${resItem.id}.svg`)}
                            className="rounded-lg border border-sky-400/30 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-sky-100"
                          >
                            SVG
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => sendImageToPixelModule(resItem.pngDataUrl, 'photo_edit')}
                          className="rounded-lg border border-sky-400/30 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-sky-100"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => sendImageToPixelModule(resItem.pngDataUrl, 'image_upscale')}
                          className="rounded-lg border border-sky-400/30 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-sky-100"
                        >
                          Upscale
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {blueprint && (
              <div className="rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 dark:text-white">Art Direction Production Blueprint</span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(blueprint.enhancedPrompt || prompt);
                      setCopiedId('bp');
                      setTimeout(() => setCopiedId(null), 1500);
                    }}
                    className="inline-flex items-center gap-1 text-cyan-600 dark:text-cyan-300 font-semibold"
                  >
                    {copiedId === 'bp' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>Copy Prompt</span>
                  </button>
                </div>
                <p className="text-slate-700 dark:text-sky-100 leading-relaxed">{blueprint.enhancedPrompt}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[11px] text-slate-600 dark:text-sky-200/80">
                  <div><strong>Composition:</strong> {blueprint.composition}</div>
                  <div><strong>Lighting:</strong> {blueprint.lighting}</div>
                  <div><strong>Camera Angle:</strong> {blueprint.cameraAngle}</div>
                  <div><strong>Notes:</strong> {blueprint.designNotes}</div>
                </div>
              </div>
            )}

            {!processedImageUrl && generatedResults.length === 0 && !blueprint && (
              <div className="min-h-[320px] flex flex-col items-center justify-center text-center text-slate-500 dark:text-sky-200/75 gap-2 px-6">
                <ImageIcon className="w-10 h-10 text-cyan-400/75" />
                <p className="text-sm font-semibold">
                  Choose a module on top and run to create Vector Posters, Logos, Thumbnails, or edit uploaded photos
                </p>
                <p className="text-xs max-w-md">
                  Vector Design & Pixel Editor/Upscaler/BgRemover/Restorer work natively. Photorealistic pixel diffusion modules display full Art Direction Blueprints until a billing-enabled key is attached.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
