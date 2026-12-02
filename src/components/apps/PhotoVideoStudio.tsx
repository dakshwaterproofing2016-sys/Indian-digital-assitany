import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Clapperboard,
  Copy,
  Download,
  Film,
  Image as ImageIcon,
  Images,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Share2,
  Sparkles,
  Subtitles,
  Trash2,
  Upload,
  Video,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import { GenerativeSceneSpec, VoicePreset } from '../../types/aether';
import { resilientJsonFetch } from '../../utils/resilientFetch';
import {
  CINEMA_GRADE_LABELS,
  CinemaColorGrade,
  CinemaTransition,
  drawAtmosphericVfx,
  drawAudioWaveformBars,
  drawCinemaIntroAndOutro,
  drawCinemaSubtitlePill,
  drawCoverMedia,
  drawDynamicSceneTransition,
  drawOpticalOverlay,
  getGradeCanvasFilter,
  MusicMood,
  startCinematicMusicBed,
} from '../../utils/cinemaRenderer';
import {
  inferSceneSpecFromPrompt,
  renderSceneArtworkToCanvas,
} from '../../utils/generativePhotoRenderer';
import {
  clampVideoDurationSec,
  formatVideoDurationLabel,
  parseRequestedVideoDurationSec,
} from '../../utils/videoDurationParser';

type StudioTab = 'photo' | 'video' | 'director' | 'gallery';
type PhotoStyle = 'realistic' | 'art' | 'poster' | 'space' | 'sketch';
type AspectOption = '1:1' | '16:9' | '9:16';
type CameraMotionOption = 'zoom_in' | 'zoom_out' | 'pan_left' | 'pan_right' | 'crane_up' | 'orbit_drift';

interface VeoDirectorBlueprintClient {
  project_title: string;
  overall_visual_style: string;
  character_consistency_anchor: string;
  total_estimated_duration_seconds: number;
  scenes: Array<{
    scene_number: number;
    duration_seconds: number;
    continuity_mode: 'text_to_video' | 'image_and_text_to_video';
    reference_frame_instruction: string;
    camera_setup: {
      shot_type: string;
      camera_movement: string;
      angle: string;
    };
    veo_generation_prompt: string;
    audio_and_sfx_prompt: string;
    transition_to_next_scene: string;
  }>;
  post_processing_instructions: {
    stitching: string;
    audio_mix: string;
  };
}

interface PhotoResult {
  title: string;
  caption: string;
  accentColor: string;
  photoQueries: string[];
  realPhotoDataUrl: string | null;
  photoCandidates?: string[];
  enhancedPrompt?: string;
  renderModeHint?: 'photo' | 'art';
  sceneSpec?: GenerativeSceneSpec;
  artworkSvg: string;
  prompt: string;
  aspect: AspectOption;
}

interface VideoScene {
  caption: string;
  durationSec: number;
  visualQuery: string;
  cameraMotion: CameraMotionOption;
  atmosphere: 'none' | 'stars' | 'sunbeams' | 'rain' | 'embers' | 'snow' | 'bokeh';
  accent: string;
  photoDataUrl: string | null;
  sceneSpec?: GenerativeSceneSpec;
  fallbackSvg: string;
}

interface GalleryPhotoScene {
  id: string;
  dataUrl: string;
  caption: string;
  durationSec: number;
  cameraMotion: CameraMotionOption;
}

interface VideoPlanResult {
  title: string;
  voiceoverText: string;
  scenes: VideoScene[];
  aspect: AspectOption;
  suggestedGrade?: string;
  musicMood?: string;
  mp4Url?: string | null;
  mp4SizeBytes?: number | null;
}

interface PhotoVideoStudioProps {
  voice?: VoicePreset;
  language?: string;
  initialTab?: StudioTab;
  onError?: (msg: string) => void;
}

const PHOTO_IDEAS = [
  'Himalaya ke barf wale pahad par golden sunrise',
  'Futuristic Mumbai skyline neon lights at night',
  'Happy Diwali glowing diyas and warm lantern sky',
  'Astronaut floating near glowing ringed planet in deep space',
];

const VIDEO_IDEAS = [
  'Baarish me Taj Mahal aur sunheri shaam ka nazara',
  'Space rocket launching from Earth toward Mars & stars',
  'Mountain waterfall surrounded by misty green forest',
  'Jaipur royal palace heritage sunset tour',
];

function aspectDimensions(aspect: AspectOption): { w: number; h: number } {
  if (aspect === '16:9') return { w: 1280, h: 720 };
  if (aspect === '9:16') return { w: 720, h: 1280 };
  return { w: 1024, h: 1024 };
}

function loadImageFromSrc(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image load failed'));
    img.src = src;
  });
}

function resizeFileToJpegDataUrl(file: File, maxDim = 1280, quality = 0.85): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(160, Math.round((img.width || 800) * scale));
        const h = Math.max(160, Math.round((img.height || 600) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('Failed to read photo file'));
    reader.readAsDataURL(file);
  });
}

function svgToImage(svgMarkup: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('SVG render failed'));
    };
    img.src = url;
  });
}

export const PhotoVideoStudio: React.FC<PhotoVideoStudioProps> = ({
  voice = 'Kore',
  language = 'hinglish',
  initialTab = 'photo',
  onError,
}) => {
  const [activeTab, setActiveTab] = useState<StudioTab>(initialTab);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  useEffect(() => {
    const onVoiceCmd = (ev: Event) => {
      const detail = (ev as CustomEvent<{ command?: string; text?: string; tab?: string }>).detail;
      if (!detail) return;
      if (detail.command === 'photo_generate' && detail.text) {
        setActiveTab('photo');
        setPhotoPrompt(detail.text);
        void handleGeneratePhoto(detail.text);
      } else if (detail.command === 'video_generate' && detail.text) {
        setActiveTab('video');
        setVideoPrompt(detail.text);
        void handleGenerateVideoPlan(detail.text);
      } else if (
        detail.command === 'studio_tab' &&
        (detail.tab === 'photo' || detail.tab === 'video' || detail.tab === 'director' || detail.tab === 'gallery')
      ) {
        setActiveTab(detail.tab);
      }
    };
    window.addEventListener('india-studio-voice-cmd', onVoiceCmd);
    return () => window.removeEventListener('india-studio-voice-cmd', onVoiceCmd);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- TEXT TO PHOTO STATE ---
  const [photoPrompt, setPhotoPrompt] = useState('');
  const [photoStyle, setPhotoStyle] = useState<PhotoStyle>('realistic');
  const [photoAspect, setPhotoAspect] = useState<AspectOption>('1:1');
  const [photoGrade, setPhotoGrade] = useState<CinemaColorGrade>('vivid_hdr');
  const [photoShowCaption, setPhotoShowCaption] = useState(false);
  const [photoLensGlow, setPhotoLensGlow] = useState(true);
  const [photoVignette, setPhotoVignette] = useState(true);
  const [photoStudioDepth, setPhotoStudioDepth] = useState(true);
  const [photoHdCrisp, setPhotoHdCrisp] = useState(true);
  const [photoSourceMode, setPhotoSourceMode] = useState<'photo' | 'art'>('photo');
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState(0);
  const [remixInput, setRemixInput] = useState('');
  const [isRemixingPhoto, setIsRemixingPhoto] = useState(false);
  const [isGeneratingPhoto, setIsGeneratingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoResult, setPhotoResult] = useState<PhotoResult | null>(null);
  const [renderedPhotoUrl, setRenderedPhotoUrl] = useState<string | null>(null);
  const [photoHistory, setPhotoHistory] = useState<Array<{ id: string; url: string; title: string; prompt: string }>>([]);
  const photoCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // --- TEXT TO VIDEO STATE ---
  const [videoPrompt, setVideoPrompt] = useState('');
  const [videoDuration, setVideoDuration] = useState<number>(12);
  const [videoAspect, setVideoAspect] = useState<AspectOption>('16:9');
  const [videoGrade, setVideoGrade] = useState<CinemaColorGrade>('cinema_teal');
  const [videoTransition, setVideoTransition] = useState<CinemaTransition>('auto');
  const [musicMood, setMusicMood] = useState<MusicMood>('uplift');
  const [videoVignette, setVideoVignette] = useState(true);
  const [includeVoiceover, setIncludeVoiceover] = useState(true);
  const [includeSubtitles, setIncludeSubtitles] = useState(true);
  const [autoCreateVideoFile, setAutoCreateVideoFile] = useState(true);
  const [scenesLoaded, setScenesLoaded] = useState(false);
  const [showLiveCanvas, setShowLiveCanvas] = useState(false);
  const [selectedSceneIndex, setSelectedSceneIndex] = useState<number | null>(null);
  const [isGeneratingVideoPlan, setIsGeneratingVideoPlan] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [videoPlan, setVideoPlan] = useState<VideoPlanResult | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [isExportingVideo, setIsExportingVideo] = useState(false);
  const [exportProgressPct, setExportProgressPct] = useState(0);
  const [exportedVideoUrl, setExportedVideoUrl] = useState<string | null>(null);
  const [exportedVideoBlob, setExportedVideoBlob] = useState<Blob | null>(null);
  const [serverFileBytes, setServerFileBytes] = useState<number | null>(null);
  const [exportedMime, setExportedMime] = useState('video/mp4');
  const [shareNote, setShareNote] = useState<string | null>(null);

  const videoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneImagesRef = useRef<Record<number, HTMLImageElement>>({});
  const playRafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const ttsBufferRef = useRef<AudioBuffer | null>(null);
  const activeAudioSrcRef = useRef<AudioBufferSourceNode | null>(null);
  const musicHandleRef = useRef<{ stop: () => void; duck: (speaking: boolean) => void } | null>(null);
  const cancelExportRef = useRef(false);
  const activeRecorderRef = useRef<MediaRecorder | null>(null);
  const autoExportedPlanRef = useRef(false);

  // --- TAB 3: PERSONAL GALLERY TO MP4 REEL STATE ---
  const [galleryScenes, setGalleryScenes] = useState<GalleryPhotoScene[]>([]);
  const [galleryTitle, setGalleryTitle] = useState('Mera Photo Reel');
  const [galleryVoiceover, setGalleryVoiceover] = useState('');
  const [galleryAspect, setGalleryAspect] = useState<AspectOption>('9:16');
  const [galleryGrade, setGalleryGrade] = useState<CinemaColorGrade>('vivid_hdr');
  const [galleryTransition, setGalleryTransition] = useState<CinemaTransition>('auto');
  const [galleryMusicMood, setGalleryMusicMood] = useState<MusicMood>('uplift');
  const [isRenderingGallery, setIsRenderingGallery] = useState(false);
  const [galleryError, setGalleryError] = useState<string | null>(null);
  const [galleryMp4Url, setGalleryMp4Url] = useState<string | null>(null);
  const [galleryMp4Bytes, setGalleryMp4Bytes] = useState<number | null>(null);
  const galleryFileInputRef = useRef<HTMLInputElement | null>(null);

  // --- TAB 4: VEO FLOW AI VIDEO DIRECTOR & CONTINUITY ENGINE STATE ---
  const [directorIdea, setDirectorIdea] = useState('');
  const [directorSceneCount, setDirectorSceneCount] = useState<number>(4);
  const [directorAspect, setDirectorAspect] = useState<AspectOption>('16:9');
  const [isBuildingDirector, setIsBuildingDirector] = useState(false);
  const [directorError, setDirectorError] = useState<string | null>(null);
  const [directorBlueprint, setDirectorBlueprint] = useState<VeoDirectorBlueprintClient | null>(null);
  const [directorCopiedKey, setDirectorCopiedKey] = useState<string | null>(null);

  const totalVideoSec = useMemo(() => {
    if (!videoPlan || videoPlan.scenes.length === 0) return 12;
    return videoPlan.scenes.reduce((sum, s) => sum + Math.max(2, s.durationSec), 0);
  }, [videoPlan]);

  // Clean up object URLs and active recording on unmount
  useEffect(() => {
    return () => {
      cancelExportRef.current = true;
      if (playRafRef.current) cancelAnimationFrame(playRafRef.current);
      musicHandleRef.current?.stop();
      try {
        if (activeRecorderRef.current && activeRecorderRef.current.state !== 'inactive') {
          activeRecorderRef.current.stop();
        }
      } catch {
        // ignore
      }
      try {
        activeAudioSrcRef.current?.stop();
      } catch {
        // ignore
      }
      if (exportedVideoUrl && exportedVideoUrl.startsWith('blob:')) {
        URL.revokeObjectURL(exportedVideoUrl);
      }
    };
  }, [exportedVideoUrl]);

  // Render photo result onto HD canvas cleanly whenever options change
  const renderPhotoCanvas = useCallback(async () => {
    const canvas = photoCanvasRef.current;
    if (!canvas || !photoResult) return;

    const { w, h } = aspectDimensions(photoResult.aspect);
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#060B16';
    ctx.fillRect(0, 0, w, h);

    const candidates =
      photoResult.photoCandidates && photoResult.photoCandidates.length > 0
        ? photoResult.photoCandidates
        : photoResult.realPhotoDataUrl
        ? [photoResult.realPhotoDataUrl]
        : [];
    const activePhotoUrl = candidates[selectedPhotoIndex] || photoResult.realPhotoDataUrl;

    let img: HTMLImageElement | null = null;
    const preferArt = photoSourceMode === 'art' || !activePhotoUrl;

    if (preferArt) {
      const artCanvas = document.createElement('canvas');
      artCanvas.width = w;
      artCanvas.height = h;
      const spec =
        photoResult.sceneSpec ||
        inferSceneSpecFromPrompt(photoResult.prompt || photoResult.title, photoResult.accentColor);
      renderSceneArtworkToCanvas(artCanvas, spec, `${photoResult.prompt}-${photoResult.title}`);
      try {
        img = await loadImageFromSrc(artCanvas.toDataURL('image/png'));
      } catch {
        try {
          img = await svgToImage(photoResult.artworkSvg);
        } catch {
          img = null;
        }
      }
    } else if (activePhotoUrl) {
      try {
        img = await loadImageFromSrc(activePhotoUrl);
      } catch {
        try {
          img = await svgToImage(photoResult.artworkSvg);
        } catch {
          img = null;
        }
      }
    }

    if (img) {
      const gradeFilter = getGradeCanvasFilter(photoGrade);
      const crispFilter = photoHdCrisp ? ' contrast(1.06) saturate(1.08)' : '';
      if (photoStudioDepth) {
        ctx.save();
        ctx.filter = `${gradeFilter} blur(5px)`;
        drawCoverMedia(ctx, img, w, h, 1.03, 0, 0);
        ctx.restore();

        ctx.save();
        ctx.beginPath();
        ctx.ellipse(w / 2, h * 0.46, w * 0.43, h * 0.43, 0, 0, Math.PI * 2);
        ctx.clip();
        ctx.filter = `${gradeFilter}${crispFilter}`;
        drawCoverMedia(ctx, img, w, h, 1.0, 0, 0);
        ctx.restore();
      } else {
        ctx.save();
        ctx.filter = `${gradeFilter}${crispFilter}`;
        drawCoverMedia(ctx, img, w, h, 1, 0, 0);
        ctx.restore();
      }
    }

    const accent = photoResult.accentColor || '#38BDF8';
    drawOpticalOverlay(ctx, w, h, {
      vignette: photoVignette,
      lensFlare: photoLensGlow,
      accent,
      timeSec: 0.75,
    });

    if (photoShowCaption) {
      const grad = ctx.createLinearGradient(0, h * 0.58, 0, h);
      grad.addColorStop(0, 'rgba(2, 6, 23, 0)');
      grad.addColorStop(0.45, 'rgba(2, 6, 23, 0.58)');
      grad.addColorStop(1, 'rgba(2, 6, 23, 0.94)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, h * 0.58, w, h * 0.42);

      // Clean editorial frame border & top masthead
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = Math.max(2, w * 0.003);
      ctx.strokeRect(18, 18, w - 36, h - 36);

      ctx.fillStyle = accent;
      ctx.fillRect(w / 2 - 42, 34, 84, 3);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${Math.round(w * 0.014)}px Inter, system-ui, sans-serif`;
      ctx.fillText('INDIA STUDIO HD', w / 2, 50);

      ctx.fillStyle = '#FFFFFF';
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = 12;
      const titlePx = Math.round(w * 0.044);
      ctx.font = `800 ${titlePx}px Inter, system-ui, sans-serif`;
      ctx.fillText(photoResult.title.slice(0, 42), w / 2, h - titlePx * 2.1, w - 80);

      ctx.fillStyle = '#E2E8F0';
      const subPx = Math.round(w * 0.022);
      ctx.font = `500 ${subPx}px Inter, system-ui, sans-serif`;
      ctx.fillText(photoResult.caption.slice(0, 74), w / 2, h - subPx * 1.4, w - 80);
      ctx.restore();
    }

    const pngUrl = canvas.toDataURL('image/png');
    setRenderedPhotoUrl(pngUrl);
  }, [photoGrade, photoHdCrisp, photoLensGlow, photoResult, photoShowCaption, photoSourceMode, photoStudioDepth, photoVignette, selectedPhotoIndex]);

  useEffect(() => {
    void renderPhotoCanvas();
  }, [renderPhotoCanvas]);

  const handleGeneratePhoto = async (customPrompt?: string) => {
    const prompt = (customPrompt ?? photoPrompt).trim();
    if (!prompt || isGeneratingPhoto) return;
    if (customPrompt) setPhotoPrompt(customPrompt);

    setIsGeneratingPhoto(true);
    setPhotoError(null);
    setShareNote(null);

    try {
      const res = await resilientJsonFetch<{
        title: string;
        caption: string;
        accentColor: string;
        photoQueries: string[];
        realPhotoDataUrl: string | null;
        photoCandidates?: string[];
        enhancedPrompt?: string;
        renderModeHint?: 'photo' | 'art';
        sceneSpec?: GenerativeSceneSpec;
        artworkSvg: string;
      }>(
        '/api/media/text-to-photo',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt,
            style: photoStyle,
            aspectRatio: photoAspect,
          }),
        },
        1,
        28000
      );

      const hasPhotos =
        Boolean(res.realPhotoDataUrl) ||
        (Array.isArray(res.photoCandidates) && res.photoCandidates.length > 0);
      const useArtFirst =
        res.renderModeHint === 'art' || photoStyle === 'art' || photoStyle === 'sketch' || !hasPhotos;
      setSelectedPhotoIndex(0);
      setPhotoSourceMode(useArtFirst ? 'art' : 'photo');
      setPhotoShowCaption(photoStyle === 'poster');

      const nextResult: PhotoResult = {
        ...res,
        prompt,
        aspect: photoAspect,
      };
      setPhotoResult(nextResult);

      window.setTimeout(() => {
        if (photoCanvasRef.current) {
          const url = photoCanvasRef.current.toDataURL('image/png');
          setPhotoHistory((prev) => [
            { id: `pic-${Date.now()}`, url, title: nextResult.title, prompt },
            ...prev.slice(0, 7),
          ]);
        }
      }, 280);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Photo generation failed.';
      setPhotoError(msg);
      onError?.(msg);
    } finally {
      setIsGeneratingPhoto(false);
    }
  };

  const handleRemixPhoto = async () => {
    const cleanRemix = remixInput.trim();
    if (!photoResult || !cleanRemix || isRemixingPhoto) return;
    setIsRemixingPhoto(true);
    setPhotoError(null);
    setShareNote('Remixing...');
    try {
      const res = await resilientJsonFetch<{
        title: string;
        caption: string;
        accentColor: string;
        photoQueries: string[];
        realPhotoDataUrl: string | null;
        photoCandidates?: string[];
        enhancedPrompt?: string;
        renderModeHint?: 'photo' | 'art';
        sceneSpec?: GenerativeSceneSpec;
        artworkSvg: string;
      }>(
        '/api/media/text-to-photo',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: photoResult.prompt,
            remixInstruction: cleanRemix,
            style: photoStyle,
            aspectRatio: photoResult.aspect,
          }),
        },
        0,
        28000
      );

      const hasPhotos =
        Boolean(res.realPhotoDataUrl) ||
        (Array.isArray(res.photoCandidates) && res.photoCandidates.length > 0);
      const useArtFirst =
        res.renderModeHint === 'art' || photoStyle === 'art' || photoStyle === 'sketch' || !hasPhotos;
      const mergedPrompt = `${photoResult.prompt} (${cleanRemix})`;
      setSelectedPhotoIndex(0);
      setPhotoSourceMode(useArtFirst ? 'art' : 'photo');
      setPhotoPrompt(mergedPrompt);
      setRemixInput('');
      setShareNote('Remixed!');

      const nextResult: PhotoResult = {
        ...res,
        prompt: mergedPrompt,
        aspect: photoResult.aspect,
      };
      setPhotoResult(nextResult);

      window.setTimeout(() => {
        if (photoCanvasRef.current) {
          const url = photoCanvasRef.current.toDataURL('image/png');
          setPhotoHistory((prev) => [
            { id: `pic-${Date.now()}`, url, title: nextResult.title, prompt: mergedPrompt },
            ...prev.slice(0, 7),
          ]);
        }
      }, 280);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Photo remix failed.';
      setPhotoError(msg);
      setShareNote(null);
    } finally {
      setIsRemixingPhoto(false);
    }
  };

  const handleDownloadPhoto = () => {
    if (!renderedPhotoUrl) return;
    const a = document.createElement('a');
    a.href = renderedPhotoUrl;
    a.download = `india-ai-photo-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleSharePhoto = async () => {
    if (!photoCanvasRef.current) return;
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        photoCanvasRef.current?.toBlob((b) => resolve(b), 'image/png')
      );
      if (!blob) return;
      const file = new File([blob], `india-ai-photo-${Date.now()}.png`, { type: 'image/png' });
      if (typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          title: photoResult?.title || 'INDIA AI Photo',
          text: photoResult?.caption || '',
          files: [file],
        });
        setShareNote('Photo shared!');
        return;
      }
      handleDownloadPhoto();
      setShareNote('Photo downloaded to device.');
    } catch {
      handleDownloadPhoto();
    }
  };

  // --- TEXT TO VIDEO ENGINE ---
  const drawVideoFrameAt = useCallback(
    (timeSec: number) => {
      const canvas = videoCanvasRef.current;
      if (!canvas || !videoPlan || videoPlan.scenes.length === 0) return;

      const { w: W, h: H } = aspectDimensions(videoPlan.aspect);
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const scenes = videoPlan.scenes;
      let acc = 0;
      let sceneIdx = 0;
      let sceneElapsed = 0;
      for (let i = 0; i < scenes.length; i++) {
        const d = Math.max(2, scenes[i].durationSec);
        if (timeSec <= acc + d || i === scenes.length - 1) {
          sceneIdx = i;
          sceneElapsed = Math.max(0, timeSec - acc);
          break;
        }
        acc += d;
      }

      const scene = scenes[sceneIdx];
      const sceneDur = Math.max(2, scene.durationSec);
      const prog = Math.min(1, sceneElapsed / sceneDur);
      const currMedia = sceneImagesRef.current[sceneIdx] || null;
      const prevMedia = sceneIdx > 0 ? (sceneImagesRef.current[sceneIdx - 1] || null) : null;

      ctx.fillStyle = '#030712';
      ctx.fillRect(0, 0, W, H);

      let zoom = 1.06;
      let panX = 0;
      let panY = (sceneIdx % 2 === 0 ? 1 : -1) * (prog - 0.5) * 0.25;
      if (scene.cameraMotion === 'zoom_in') {
        zoom = 1.02 + prog * 0.16;
      } else if (scene.cameraMotion === 'zoom_out') {
        zoom = 1.18 - prog * 0.14;
      } else if (scene.cameraMotion === 'pan_left') {
        zoom = 1.14;
        panX = 0.5 - prog;
      } else if (scene.cameraMotion === 'pan_right') {
        zoom = 1.14;
        panX = prog - 0.5;
      } else if (scene.cameraMotion === 'crane_up') {
        zoom = 1.12;
        panY = 0.45 - prog * 0.9;
      } else if (scene.cameraMotion === 'orbit_drift') {
        zoom = 1.08 + Math.sin(prog * Math.PI) * 0.1;
        panX = Math.sin(prog * Math.PI) * 0.35;
        panY = Math.cos(prog * Math.PI) * 0.25;
      }

      const drew = drawDynamicSceneTransition(
        ctx,
        W,
        H,
        prevMedia,
        currMedia,
        sceneElapsed,
        sceneIdx,
        zoom,
        panX,
        panY,
        videoTransition,
        videoGrade,
        scene.accent
      );

      if (!drew) {
        const rad = ctx.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, Math.max(W, H) * 0.7);
        rad.addColorStop(0, `${scene.accent}66`);
        rad.addColorStop(1, '#020617');
        ctx.fillStyle = rad;
        ctx.fillRect(0, 0, W, H);
      }

      drawAtmosphericVfx(
        ctx,
        W,
        H,
        timeSec,
        scene.atmosphere === 'none' ? 'bokeh' : scene.atmosphere,
        scene.accent
      );

      drawOpticalOverlay(ctx, W, H, {
        vignette: videoVignette,
        lensFlare: true,
        anamorphic: true,
        letterbox: videoPlan.aspect !== '9:16',
        accent: scene.accent,
        timeSec,
      });

      drawCinemaIntroAndOutro(ctx, W, H, timeSec, totalVideoSec, videoPlan.title, scene.accent);

      // Top scene pill & branding
      ctx.save();
      ctx.fillStyle = 'rgba(2, 6, 23, 0.58)';
      ctx.beginPath();
      ctx.roundRect(18, 18, 175, 28, 8);
      ctx.fill();
      ctx.fillStyle = scene.accent;
      ctx.beginPath();
      ctx.arc(33, 32, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F8FAFC';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = `700 12px Inter, system-ui, sans-serif`;
      ctx.fillText(`INDIA AI · SCENE ${sceneIdx + 1}/${scenes.length}`, 45, 32);
      ctx.restore();

      if (includeSubtitles) {
        drawCinemaSubtitlePill(
          ctx,
          W,
          H,
          scene.caption,
          sceneElapsed,
          sceneDur,
          scene.accent,
          videoPlan.aspect === '9:16'
        );
      }

      drawAudioWaveformBars(ctx, 22, H - 22, timeSec, scene.accent, isPlaying || isExportingVideo);

      // Glowing progress bar
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(0, 0, W, 5);
      ctx.shadowColor = scene.accent;
      ctx.shadowBlur = 8;
      ctx.fillStyle = scene.accent;
      ctx.fillRect(0, 0, W * Math.min(1, timeSec / Math.max(1, totalVideoSec)), 5);
      ctx.restore();
    },
    [includeSubtitles, isExportingVideo, isPlaying, totalVideoSec, videoGrade, videoPlan, videoTransition, videoVignette]
  );

  // Preload all scene images (real photo or procedural AI artwork fallback) when plan updates
  useEffect(() => {
    if (!videoPlan) return;
    let cancelled = false;
    setScenesLoaded(false);
    sceneImagesRef.current = {};

    const { w, h } = aspectDimensions(videoPlan.aspect);

    void Promise.all(
      videoPlan.scenes.map(async (sc, idx) => {
        const loadProceduralArt = async (): Promise<HTMLImageElement> => {
          const artCanvas = document.createElement('canvas');
          artCanvas.width = w;
          artCanvas.height = h;
          const spec =
            sc.sceneSpec ||
            inferSceneSpecFromPrompt(sc.visualQuery || sc.caption, sc.accent);
          renderSceneArtworkToCanvas(artCanvas, spec, `${sc.caption}-${idx}`);
          return loadImageFromSrc(artCanvas.toDataURL('image/png'));
        };

        try {
          const img = sc.photoDataUrl
            ? await loadImageFromSrc(sc.photoDataUrl)
            : await loadProceduralArt();
          if (!cancelled) {
            sceneImagesRef.current[idx] = img;
            if (idx === 0) drawVideoFrameAt(0);
          }
        } catch {
          try {
            const artImg = await loadProceduralArt().catch(() => svgToImage(sc.fallbackSvg));
            if (!cancelled) {
              sceneImagesRef.current[idx] = artImg;
              if (idx === 0) drawVideoFrameAt(0);
            }
          } catch {
            // keep radiant backdrop
          }
        }
      })
    ).finally(() => {
      if (!cancelled) {
        drawVideoFrameAt(0);
        setScenesLoaded(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [drawVideoFrameAt, videoPlan]);

  useEffect(() => {
    if (!isPlaying && !isExportingVideo && videoPlan) {
      drawVideoFrameAt(elapsedSec);
    }
  }, [drawVideoFrameAt, elapsedSec, isExportingVideo, isPlaying, videoPlan]);

  const stopPlayback = useCallback(() => {
    if (playRafRef.current) {
      cancelAnimationFrame(playRafRef.current);
      playRafRef.current = null;
    }
    musicHandleRef.current?.stop();
    musicHandleRef.current = null;
    try {
      activeAudioSrcRef.current?.stop();
    } catch {
      // ignore
    }
    activeAudioSrcRef.current = null;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setIsPlaying(false);
  }, []);

  const prepareVoiceoverAudio = useCallback(
    async (
      text: string,
      destinationNode?: MediaStreamAudioDestinationNode | null
    ) => {
      if (!includeVoiceover && musicMood === 'none') return;
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioCtx();
      }
      const actx = audioCtxRef.current;
      if (actx.state === 'suspended') {
        await Promise.race([
          actx.resume().catch(() => {}),
          new Promise<void>((resolve) => setTimeout(resolve, 250)),
        ]);
      }

      const masterGain = actx.createGain();
      masterGain.gain.value = isMuted && !destinationNode ? 0 : 0.95;
      if (!destinationNode && !isMuted) masterGain.connect(actx.destination);
      if (destinationNode) masterGain.connect(destinationNode);

      if (musicMood !== 'none') {
        musicHandleRef.current?.stop();
        const musicGain = actx.createGain();
        musicGain.gain.value = includeVoiceover ? 0.55 : 0.95;
        musicGain.connect(masterGain);
        musicHandleRef.current = startCinematicMusicBed(actx, musicGain, musicMood);
      }

      if (!includeVoiceover || !text.trim()) return;

      if (!ttsBufferRef.current) {
        try {
          const ttsRes = await resilientJsonFetch<{ audioBase64: string }>(
            '/api/tts',
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                text,
                voiceName: voice,
                language,
                dialectTone: 'dost',
              }),
            },
            0,
            15000
          );
          if (ttsRes.audioBase64) {
            const bin = atob(ttsRes.audioBase64);
            const bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
            ttsBufferRef.current = await actx.decodeAudioData(bytes.buffer.slice(0));
          }
        } catch {
          // fallback to speechSynthesis on preview
        }
      }

      if (ttsBufferRef.current) {
        const src = actx.createBufferSource();
        src.buffer = ttsBufferRef.current;
        src.connect(masterGain);
        musicHandleRef.current?.duck(true);
        src.onended = () => {
          musicHandleRef.current?.duck(false);
        };
        src.start(actx.currentTime + 0.15);
        activeAudioSrcRef.current = src;
      } else if (!destinationNode && !isMuted && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(text);
          utter.lang = 'hi-IN';
          window.speechSynthesis.speak(utter);
        } catch {
          // ignore
        }
      }
    },
    [includeVoiceover, isMuted, language, musicMood, voice]
  );

  const handlePlayToggle = async () => {
    if (!videoPlan) return;
    if (isPlaying) {
      stopPlayback();
      return;
    }

    setShowLiveCanvas(true);
    const startOffset = elapsedSec >= totalVideoSec - 0.15 ? 0 : elapsedSec;
    if (startOffset === 0) {
      await prepareVoiceoverAudio(videoPlan.voiceoverText, null);
    }

    setIsPlaying(true);
    const startMs = performance.now() - startOffset * 1000;

    const tick = (now: number) => {
      const t = (now - startMs) / 1000;
      if (t >= totalVideoSec) {
        setElapsedSec(totalVideoSec);
        drawVideoFrameAt(totalVideoSec);
        stopPlayback();
        return;
      }
      setElapsedSec(t);
      drawVideoFrameAt(t);
      playRafRef.current = requestAnimationFrame(tick);
    };
    playRafRef.current = requestAnimationFrame(tick);
  };

  const triggerDownloadUrl = useCallback((url: string, mime: string) => {
    const ext = mime.includes('mp4') ? 'mp4' : 'webm';
    const a = document.createElement('a');
    a.href = url.startsWith('/api/media/video-file/') ? `${url}?download=1` : url;
    a.download = `india-ai-video-${Date.now()}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setShareNote(`Saved .${ext.toUpperCase()}`);
  }, []);

  const handleGenerateVideoPlan = async (customPrompt?: string) => {
    const prompt = (customPrompt ?? videoPrompt).trim();
    if (!prompt || isGeneratingVideoPlan) return;
    if (customPrompt) setVideoPrompt(customPrompt);

    stopPlayback();
    cancelExportRef.current = true;
    autoExportedPlanRef.current = false;
    setScenesLoaded(false);
    setShowLiveCanvas(false);
    setSelectedSceneIndex(null);
    setShareNote(null);
    setServerFileBytes(null);
    ttsBufferRef.current = null;
    if (exportedVideoUrl) {
      if (exportedVideoUrl.startsWith('blob:')) {
        URL.revokeObjectURL(exportedVideoUrl);
      }
      setExportedVideoUrl(null);
      setExportedVideoBlob(null);
    }
    setIsGeneratingVideoPlan(true);
    setVideoError(null);
    setElapsedSec(0);

    try {
      const resolvedDurationSec = parseRequestedVideoDurationSec(prompt, videoDuration);
      setVideoDuration(resolvedDurationSec);

      const res = await resilientJsonFetch<{
        title: string;
        voiceoverText: string;
        suggestedGrade?: string;
        musicMood?: string;
        mp4Url?: string | null;
        mp4SizeBytes?: number | null;
        scenes: VideoScene[];
      }>(
        '/api/media/text-to-video',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt,
            durationSec: resolvedDurationSec,
            aspectRatio: videoAspect,
            language,
            voiceName: voice,
            transitionMode: videoTransition,
            includeVoiceover,
            includeSubtitles,
            renderMp4: autoCreateVideoFile,
          }),
        },
        0,
        120000
      );

      if (res.suggestedGrade && res.suggestedGrade in CINEMA_GRADE_LABELS) {
        setVideoGrade(res.suggestedGrade as CinemaColorGrade);
      }
      if (res.musicMood && ['uplift', 'energetic', 'ambient', 'none'].includes(res.musicMood)) {
        setMusicMood(res.musicMood as MusicMood);
      }

      if (res.mp4Url) {
        autoExportedPlanRef.current = true;
        setExportedVideoUrl(res.mp4Url);
        setExportedMime('video/mp4');
        setServerFileBytes(res.mp4SizeBytes || null);
        setShareNote('MP4 Video File Ready');
      }

      setVideoPlan({
        ...res,
        aspect: videoAspect,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Video storyboard generation failed.';
      setVideoError(msg);
      onError?.(msg);
    } finally {
      setIsGeneratingVideoPlan(false);
    }
  };

  const handleExportVideo = useCallback(
    async (options?: { autoSilent?: boolean; forceRegenerate?: boolean }) => {
      const autoSilent = Boolean(options?.autoSilent);
      const forceRegenerate = Boolean(options?.forceRegenerate);

      if (!autoSilent && !forceRegenerate && exportedVideoUrl) {
        triggerDownloadUrl(exportedVideoUrl, exportedMime);
        return;
      }

      if (!videoPlan || isExportingVideo) return;

      // Fast server-side FFmpeg H.264 .MP4 mastering when regenerating or creating direct MP4
      if (forceRegenerate || (!exportedVideoUrl && !autoSilent)) {
        stopPlayback();
        setIsExportingVideo(true);
        setExportProgressPct(35);
        setVideoError(null);
        try {
          const mp4Res = await resilientJsonFetch<{
            mp4Url: string;
            sizeBytes: number;
            mimeType: string;
          }>(
            '/api/media/render-mp4',
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                title: videoPlan.title,
                aspectRatio: videoPlan.aspect,
                scenes: videoPlan.scenes,
                voiceoverText: videoPlan.voiceoverText,
                voiceName: voice,
                language,
                grade: videoGrade,
                transitionMode: videoTransition,
                musicMood,
                includeVoiceover,
                includeSubtitles,
              }),
            },
            0,
            120000
          );
          if (mp4Res.mp4Url) {
            if (exportedVideoUrl && exportedVideoUrl.startsWith('blob:')) {
              URL.revokeObjectURL(exportedVideoUrl);
            }
            setExportedVideoBlob(null);
            setServerFileBytes(mp4Res.sizeBytes || null);
            setExportedMime('video/mp4');
            setExportedVideoUrl(mp4Res.mp4Url);
            setShowLiveCanvas(false);
            setExportProgressPct(100);
            setIsExportingVideo(false);
            if (!autoSilent) {
              triggerDownloadUrl(mp4Res.mp4Url, 'video/mp4');
            } else {
              setShareNote('MP4 Video File Ready');
            }
            return;
          }
        } catch {
          // Fall back cleanly to client canvas recorder below
          setIsExportingVideo(false);
        }
      }

      const canvas = videoCanvasRef.current;
      if (!canvas) return;

      if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
        if (!autoSilent) {
          setVideoError('Video recording requires Chrome, Edge, or iOS 14.5+ Safari.');
        }
        return;
      }

      stopPlayback();
      cancelExportRef.current = false;
      setIsExportingVideo(true);
      setExportProgressPct(0);
      setVideoError(null);

      try {
        const stream = canvas.captureStream(30);
        let destNode: MediaStreamAudioDestinationNode | null = null;
        if (includeVoiceover || musicMood !== 'none') {
          try {
            const AudioCtx =
              window.AudioContext ||
              (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
              audioCtxRef.current = new AudioCtx();
            }
            destNode = audioCtxRef.current.createMediaStreamDestination();
            await prepareVoiceoverAudio(videoPlan.voiceoverText, destNode);
            destNode.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
          } catch {
            // record video track even if audio mixing unavailable
          }
        }

        const preferredMime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find(
          (m) => typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(m)
        );
        let recorder: MediaRecorder;
        try {
          recorder = preferredMime
            ? new MediaRecorder(stream, { mimeType: preferredMime, videoBitsPerSecond: 4500000 })
            : new MediaRecorder(stream);
        } catch {
          recorder = new MediaRecorder(stream);
        }
        activeRecorderRef.current = recorder;

        const cleanMime = (recorder.mimeType || preferredMime || 'video/webm').split(';')[0];
        const chunks: Blob[] = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };

        const donePromise = new Promise<void>((resolve) => {
          recorder.onstop = () => {
            if (cancelExportRef.current) {
              resolve();
              return;
            }
            const blob = new Blob(chunks, { type: cleanMime });
            if (exportedVideoUrl && exportedVideoUrl.startsWith('blob:')) {
              URL.revokeObjectURL(exportedVideoUrl);
            }
            const url = URL.createObjectURL(blob);
            setExportedVideoBlob(blob);
            setServerFileBytes(blob.size);
            setExportedMime(cleanMime);
            setExportedVideoUrl(url);
            setShowLiveCanvas(false);
            if (!autoSilent) {
              triggerDownloadUrl(url, cleanMime);
            } else {
              setShareNote('HD Video File Ready');
            }
            resolve();
          };
        });

        recorder.start(250);
        const exportStart = performance.now();

        await new Promise<void>((resolveLoop) => {
          const step = (now: number) => {
            if (cancelExportRef.current) {
              try {
                if (recorder.state !== 'inactive') recorder.stop();
              } catch {
                // ignore
              }
              resolveLoop();
              return;
            }
            const t = (now - exportStart) / 1000;
            setElapsedSec(Math.min(totalVideoSec, t));
            setExportProgressPct(Math.min(99, Math.round((t / totalVideoSec) * 100)));
            drawVideoFrameAt(Math.min(totalVideoSec, t));
            if (t >= totalVideoSec) {
              if (recorder.state !== 'inactive') recorder.stop();
              resolveLoop();
              return;
            }
            requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        });

        await donePromise;
        if (!cancelExportRef.current) {
          setExportProgressPct(100);
        }
      } catch (err) {
        if (!autoSilent) {
          setVideoError(err instanceof Error ? err.message : 'Failed to export video.');
        }
      } finally {
        activeRecorderRef.current = null;
        musicHandleRef.current?.stop();
        musicHandleRef.current = null;
        try {
          activeAudioSrcRef.current?.stop();
        } catch {
          // ignore
        }
        setIsExportingVideo(false);
      }
    },
    [
      drawVideoFrameAt,
      exportedMime,
      exportedVideoUrl,
      includeSubtitles,
      includeVoiceover,
      isExportingVideo,
      language,
      musicMood,
      prepareVoiceoverAudio,
      stopPlayback,
      totalVideoSec,
      triggerDownloadUrl,
      videoGrade,
      videoPlan,
      videoTransition,
      voice,
    ]
  );

  // Automatically master a direct downloadable video file once scenes load (client recorder only for <= 45s)
  useEffect(() => {
    if (
      videoPlan &&
      !videoPlan.mp4Url &&
      totalVideoSec <= 45 &&
      scenesLoaded &&
      autoCreateVideoFile &&
      !autoExportedPlanRef.current &&
      !exportedVideoUrl &&
      !isExportingVideo
    ) {
      autoExportedPlanRef.current = true;
      void handleExportVideo({ autoSilent: true });
    }
  }, [
    autoCreateVideoFile,
    exportedVideoUrl,
    handleExportVideo,
    isExportingVideo,
    scenesLoaded,
    totalVideoSec,
    videoPlan,
  ]);

  const handleTurnPhotoIntoVideo = () => {
    if (!photoResult) return;
    setActiveTab('video');
    setVideoPrompt(photoResult.prompt);
    void handleGenerateVideoPlan(photoResult.prompt);
  };

  const handleShareExportedVideo = async () => {
    if (!exportedVideoBlob && !exportedVideoUrl) return;
    let blob = exportedVideoBlob;
    if (!blob && exportedVideoUrl) {
      try {
        const resp = await fetch(exportedVideoUrl);
        if (resp.ok) blob = await resp.blob();
      } catch {
        blob = null;
      }
    }
    const ext = exportedMime.includes('mp4') ? 'mp4' : 'webm';
    if (blob && typeof navigator.share === 'function') {
      const file = new File([blob], `india-ai-video-${Date.now()}.${ext}`, {
        type: exportedMime,
      });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({
            title: videoPlan?.title || 'INDIA AI Video',
            text: videoPlan?.voiceoverText || '',
            files: [file],
          });
          setShareNote('Video shared!');
          return;
        } catch {
          // fallback below
        }
      }
    }
    if (exportedVideoUrl) {
      triggerDownloadUrl(exportedVideoUrl, exportedMime);
    }
  };

  const handleBuildDirectorBlueprint = async (overrideIdea?: string) => {
    const cleanIdea = (overrideIdea ?? directorIdea).trim();
    if (!cleanIdea || isBuildingDirector) return;
    if (overrideIdea) setDirectorIdea(overrideIdea);
    setIsBuildingDirector(true);
    setDirectorError(null);
    try {
      const bp = await resilientJsonFetch<VeoDirectorBlueprintClient>(
        '/api/media/video-director',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            idea: cleanIdea,
            sceneCountHint: directorSceneCount,
            aspectRatio: directorAspect,
          }),
        },
        0,
        45000
      );
      setDirectorBlueprint(bp);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to build Veo Flow blueprint.';
      setDirectorError(msg);
      onError?.(msg);
    } finally {
      setIsBuildingDirector(false);
    }
  };

  const copyDirectorText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setDirectorCopiedKey(key);
      window.setTimeout(() => setDirectorCopiedKey((curr) => (curr === key ? null : curr)), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleRenderBlueprintInVideoStudio = () => {
    if (!directorBlueprint) return;
    const summaryPrompt = `${directorBlueprint.project_title}: ${directorBlueprint.scenes
      .map((s) => `Scene ${s.scene_number} (${s.camera_setup.shot_type}): ${s.veo_generation_prompt}`)
      .join(' | ')
      .slice(0, 700)}`;
    setVideoAspect(directorAspect);
    setVideoDuration(directorBlueprint.total_estimated_duration_seconds || 18);
    setVideoPrompt(summaryPrompt);
    setActiveTab('video');
    void handleGenerateVideoPlan(summaryPrompt);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5 pb-20">
      {/* Studio Header */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0">
            <Wand2 className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              Text to Photo &amp; Video Studio
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Bas text likho — turant HD Photo (.png) aur Cinematic Video (.webm/.mp4) banayein
            </p>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('photo')}
            className={`h-9 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
              activeTab === 'photo'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Text → Photo</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('video')}
            className={`h-9 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
              activeTab === 'video'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Video className="w-3.5 h-3.5" />
            <span>Text → Video</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('director')}
            className={`h-9 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
              activeTab === 'director'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Clapperboard className="w-3.5 h-3.5" />
            <span>Veo Flow Director</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('gallery')}
            className={`h-9 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
              activeTab === 'gallery'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Images className="w-3.5 h-3.5" />
            <span>Gallery → MP4</span>
          </button>
        </div>
      </div>

      {/* ===================== TAB 1: TEXT TO PHOTO ===================== */}
      {activeTab === 'photo' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Aap kaisi Photo banana chahte hain? (Text likhein)
              </label>
              <textarea
                rows={3}
                value={photoPrompt}
                onChange={(e) => setPhotoPrompt(e.target.value)}
                placeholder="Jaise: Himalaya ke pahad par sunrise, ya Neon cyber city Mumbai night..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Quick Ideas
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PHOTO_IDEAS.map((idea) => (
                  <button
                    key={idea}
                    type="button"
                    onClick={() => void handleGeneratePhoto(idea)}
                    className="text-left text-[11px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-blue-500 transition-colors"
                  >
                    {idea}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <label className="font-medium text-slate-600 dark:text-slate-300">Style</label>
                <select
                  value={photoStyle}
                  onChange={(e) => setPhotoStyle(e.target.value as PhotoStyle)}
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 text-slate-900 dark:text-white"
                >
                  <option value="realistic">Realistic Photo</option>
                  <option value="art">AI Vector Artwork</option>
                  <option value="poster">Poster / Card</option>
                  <option value="space">3D Neon Space</option>
                  <option value="sketch">Artistic Illustration</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-medium text-slate-600 dark:text-slate-300">Size / Ratio</label>
                <select
                  value={photoAspect}
                  onChange={(e) => setPhotoAspect(e.target.value as AspectOption)}
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 text-slate-900 dark:text-white"
                >
                  <option value="1:1">1:1 Square</option>
                  <option value="16:9">16:9 Landscape</option>
                  <option value="9:16">9:16 Portrait / Story</option>
                </select>
              </div>
            </div>

            {photoError && (
              <div className="rounded-xl border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                {photoError}
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleGeneratePhoto()}
              disabled={isGeneratingPhoto || !photoPrompt.trim()}
              className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 transition-colors"
            >
              {isGeneratingPhoto ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Photo Ban Rahi Hai...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Photo Banao (Generate)</span>
                </>
              )}
            </button>
          </div>

          <div className="lg:col-span-7 space-y-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <canvas ref={photoCanvasRef} className="hidden" />

            {!photoResult ? (
              <div className="h-72 sm:h-96 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-center space-y-2">
                <ImageIcon className="w-10 h-10 text-blue-500/80" />
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Aapki Photo Yahan Dikhegi
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                  Left box me text likhein ya koi Quick Idea dabayein — turant HD PNG photo ban jayegi.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {((photoResult.photoCandidates && photoResult.photoCandidates.length > 0
                      ? photoResult.photoCandidates
                      : photoResult.realPhotoDataUrl
                      ? [photoResult.realPhotoDataUrl]
                      : []) as string[]
                    ).map((_, idx) => (
                      <button
                        key={`cand-${idx}`}
                        type="button"
                        onClick={() => {
                          setSelectedPhotoIndex(idx);
                          setPhotoSourceMode('photo');
                        }}
                        className={`px-2.5 py-1 rounded-lg border font-semibold ${
                          photoSourceMode === 'photo' && selectedPhotoIndex === idx
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Photo {idx + 1}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setPhotoSourceMode('art')}
                      className={`px-2.5 py-1 rounded-lg border font-semibold ${
                        photoSourceMode === 'art'
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      AI Artwork
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <select
                      value={photoGrade}
                      onChange={(e) => setPhotoGrade(e.target.value as CinemaColorGrade)}
                      aria-label="Photo color filter"
                      className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 text-xs text-slate-900 dark:text-white"
                    >
                      {Object.entries(CINEMA_GRADE_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setPhotoStudioDepth((v) => !v)}
                      className={`h-8 px-2.5 rounded-lg border text-xs font-medium ${
                        photoStudioDepth
                          ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Depth {photoStudioDepth ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhotoHdCrisp((v) => !v)}
                      className={`h-8 px-2.5 rounded-lg border text-xs font-medium ${
                        photoHdCrisp
                          ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      HD Crisp {photoHdCrisp ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhotoLensGlow((v) => !v)}
                      className={`h-8 px-2.5 rounded-lg border text-xs font-medium ${
                        photoLensGlow
                          ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Glow {photoLensGlow ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhotoVignette((v) => !v)}
                      className={`h-8 px-2.5 rounded-lg border text-xs font-medium ${
                        photoVignette
                          ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Vignette {photoVignette ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhotoShowCaption((v) => !v)}
                      className={`h-8 px-2.5 rounded-lg border text-xs font-medium ${
                        photoShowCaption
                          ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Poster {photoShowCaption ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>

                <div className="rounded-xl overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center max-h-[420px]">
                  {renderedPhotoUrl ? (
                    <img
                      src={renderedPhotoUrl}
                      alt={photoResult.title}
                      className="max-h-[420px] w-auto object-contain"
                    />
                  ) : (
                    <div className="h-64 flex items-center justify-center">
                      <Loader2 className="w-6 h-6 animate-spin text-blue-400" />
                    </div>
                  )}
                </div>

                {photoResult.enhancedPrompt && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                    Studio Visual Brief: {photoResult.enhancedPrompt}
                  </p>
                )}

                {/* AI Photo Remix / Edit Bar */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleRemixPhoto();
                  }}
                  className="flex items-center gap-2 pt-0.5"
                >
                  <input
                    type="text"
                    value={remixInput}
                    onChange={(e) => setRemixInput(e.target.value)}
                    placeholder="Photo me badlav karein (jaise: golden sunset, Diwali lights, night neon)..."
                    className="flex-1 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    type="submit"
                    disabled={isRemixingPhoto || !remixInput.trim()}
                    className="h-9 px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
                  >
                    {isRemixingPhoto ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Remixing...</span>
                      </>
                    ) : (
                      <>
                        <Wand2 className="w-3.5 h-3.5" />
                        <span>Remix Photo</span>
                      </>
                    )}
                  </button>
                </form>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="text-xs text-slate-600 dark:text-slate-300 truncate max-w-xs">
                    <strong className="text-slate-900 dark:text-white">{photoResult.title}</strong>
                    {shareNote && <span className="ml-2 text-emerald-500">· {shareNote}</span>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleTurnPhotoIntoVideo}
                      className="h-9 px-3 rounded-xl border border-indigo-300 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Film className="w-3.5 h-3.5" />
                      <span>Isse Video Banao</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSharePhoto()}
                      className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Share</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadPhoto}
                      className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download PNG</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {photoHistory.length > 0 && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500">Recent Photos</div>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {photoHistory.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setPhotoPrompt(item.prompt);
                        setRenderedPhotoUrl(item.url);
                      }}
                      className="shrink-0 w-16 h-16 rounded-lg overflow-hidden border border-slate-300 dark:border-slate-700"
                      title={item.title}
                    >
                      <img src={item.url} alt={item.title} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================== TAB: VEO FLOW DIRECTOR ===================== */}
      {activeTab === 'director' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="space-y-1">
              <div className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-cyan-400">
                Google Flow Continuity Engine
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Apna idea Hindi, Hinglish ya English me likhein — AI Director 3–5 Veo-ready scenes (5–8s har ek), character lock, camera/audio cues aur frame-to-frame stitching JSON banayega.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                User Video Idea (Hindi / Hinglish / English)
              </label>
              <textarea
                rows={4}
                value={directorIdea}
                onChange={(e) => setDirectorIdea(e.target.value)}
                placeholder="Jaise: Ek chhota ladka baarish me kagaz ki naav chala raha hai aur shaam ko sunheri dhoop nikal aati hai..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Quick Director Prompts
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  'Ek ladka baarish me kagaz ki naav chala raha hai aur shaam ko rainbow dikhta hai',
                  'Astronaut inside glowing Himalayan ice cave discovering an ancient brass astrolabe',
                  'Chai tapri morning mist in Varanasi transitioning into golden boat ride on Ganga',
                ].map((ideaSample) => (
                  <button
                    key={ideaSample}
                    type="button"
                    onClick={() => void handleBuildDirectorBlueprint(ideaSample)}
                    className="text-left text-[11px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-blue-500 transition-colors"
                  >
                    {ideaSample}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <label className="font-medium text-slate-600 dark:text-slate-300">Scenes (5–8s each)</label>
                <select
                  value={directorSceneCount}
                  onChange={(e) => setDirectorSceneCount(Number(e.target.value))}
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 text-slate-900 dark:text-white"
                >
                  <option value={3}>3 Scenes (~18s)</option>
                  <option value={4}>4 Scenes (~24s)</option>
                  <option value={5}>5 Scenes (~30s)</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-medium text-slate-600 dark:text-slate-300">Aspect Format</label>
                <select
                  value={directorAspect}
                  onChange={(e) => setDirectorAspect(e.target.value as AspectOption)}
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 text-slate-900 dark:text-white"
                >
                  <option value="16:9">16:9 Widescreen Cinema</option>
                  <option value="9:16">9:16 Vertical Reels</option>
                  <option value="1:1">1:1 Square Social</option>
                </select>
              </div>
            </div>

            {directorError && (
              <div className="rounded-xl border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                {directorError}
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleBuildDirectorBlueprint()}
              disabled={isBuildingDirector || !directorIdea.trim()}
              className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 transition-colors"
            >
              {isBuildingDirector ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Directing Veo Scenes...</span>
                </>
              ) : (
                <>
                  <Clapperboard className="w-4 h-4" />
                  <span>Build Veo Flow Blueprint</span>
                </>
              )}
            </button>
          </div>

          <div className="lg:col-span-7 space-y-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            {!directorBlueprint ? (
              <div className="h-80 sm:h-[460px] rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-center space-y-2">
                <Film className="w-10 h-10 text-blue-500/80" />
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Veo Flow Continuity Blueprint Yahan Banega
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">
                  Left side me koi bhi raw story likhein — AI Character Consistency Anchor, Camera Setup, Veo Prompts, SFX/Audio Cues aur Last-Frame Stitching JSON taiyaar karega.
                </p>
              </div>
            ) : (
              <div className="space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      {directorBlueprint.project_title}
                    </h2>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {directorBlueprint.scenes.length} Continuous Scenes · {directorBlueprint.total_estimated_duration_seconds}s total
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        void copyDirectorText('full-json', JSON.stringify(directorBlueprint, null, 2))
                      }
                      className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1 hover:border-blue-500"
                    >
                      {directorCopiedKey === 'full-json' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{directorCopiedKey === 'full-json' ? 'JSON Copied' : 'Copy JSON'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const blob = new Blob([JSON.stringify(directorBlueprint, null, 2)], {
                          type: 'application/json',
                        });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `veo-flow-${Date.now()}.json`;
                        document.body.appendChild(a);
                        a.click();
                        a.remove();
                        URL.revokeObjectURL(url);
                      }}
                      className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1 hover:border-blue-500"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>.json</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRenderBlueprintInVideoStudio}
                      className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>Render MP4 Video</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-1">
                    <div className="font-bold text-slate-800 dark:text-slate-200">Overall Visual Style</div>
                    <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                      {directorBlueprint.overall_visual_style}
                    </p>
                  </div>
                  <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/30 p-3 space-y-1">
                    <div className="font-bold text-blue-800 dark:text-cyan-300">Character Consistency Anchor</div>
                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                      {directorBlueprint.character_consistency_anchor}
                    </p>
                  </div>
                </div>

                <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
                  {directorBlueprint.scenes.map((scene) => (
                    <div
                      key={`director-scene-${scene.scene_number}`}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950 p-3.5 space-y-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-blue-600 dark:text-cyan-400">
                            SCENE {scene.scene_number} · {scene.duration_seconds}s
                          </span>
                          <span className="rounded-md border border-slate-300 dark:border-slate-700 px-2 py-0.5 font-mono text-[10px] text-slate-700 dark:text-slate-300">
                            {scene.continuity_mode}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void copyDirectorText(`scene-${scene.scene_number}`, scene.veo_generation_prompt)
                          }
                          className="h-7 px-2 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-medium inline-flex items-center gap-1 hover:border-blue-500"
                        >
                          {directorCopiedKey === `scene-${scene.scene_number}` ? (
                            <Check className="w-3 h-3 text-emerald-500" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>
                            {directorCopiedKey === `scene-${scene.scene_number}` ? 'Copied' : 'Copy Veo Prompt'}
                          </span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2 text-[11px]">
                        <div>
                          <span className="text-slate-400">Shot: </span>
                          <span className="font-medium text-slate-800 dark:text-slate-200">{scene.camera_setup.shot_type}</span>
                        </div>
                        <div>
                          <span className="text-slate-400">Move: </span>
                          <span className="font-medium text-slate-800 dark:text-slate-200">{scene.camera_setup.camera_movement}</span>
                        </div>
                        <div>
                          <span className="text-slate-400">Angle: </span>
                          <span className="font-medium text-slate-800 dark:text-slate-200">{scene.camera_setup.angle}</span>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          Veo Generation Prompt
                        </div>
                        <p className="text-slate-800 dark:text-slate-200 leading-relaxed bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-2.5">
                          {scene.veo_generation_prompt}
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">Audio &amp; SFX: </span>
                          <span className="text-slate-600 dark:text-slate-400">{scene.audio_and_sfx_prompt}</span>
                        </div>
                        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">Frame Continuity: </span>
                          <span className="text-slate-600 dark:text-slate-400">{scene.reference_frame_instruction}</span>
                        </div>
                      </div>

                      <div className="text-[11px] font-mono text-indigo-600 dark:text-indigo-300 pt-0.5">
                        → Next: {scene.transition_to_next_scene}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-xs space-y-1">
                  <div className="font-bold text-slate-800 dark:text-slate-200">Post-Processing &amp; Stitching</div>
                  <p className="text-slate-600 dark:text-slate-400">
                    <strong>Stitching:</strong> {directorBlueprint.post_processing_instructions.stitching}
                  </p>
                  <p className="text-slate-600 dark:text-slate-400">
                    <strong>Audio Mix:</strong> {directorBlueprint.post_processing_instructions.audio_mix}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================== TAB 2: TEXT TO VIDEO ===================== */}
      {activeTab === 'video' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Video ki kahani ya scene likhein (Text Prompt)
              </label>
              <textarea
                rows={3}
                value={videoPrompt}
                onChange={(e) => setVideoPrompt(e.target.value)}
                placeholder="Jaise: Space rocket Mars par ja raha hai aur taare chamak rahe hain..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Quick Video Ideas
              </div>
              <div className="flex flex-wrap gap-1.5">
                {VIDEO_IDEAS.map((idea) => (
                  <button
                    key={idea}
                    type="button"
                    onClick={() => void handleGenerateVideoPlan(idea)}
                    className="text-left text-[11px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-blue-500 transition-colors"
                  >
                    {idea}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <label className="font-semibold text-slate-700 dark:text-slate-200">
                  Exact Video Time (Sec / Min / Hr)
                </label>
                <span className="font-mono font-bold text-blue-600 dark:text-cyan-300">
                  {formatVideoDurationLabel(videoDuration)}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: '10s', sec: 10 },
                  { label: '20s', sec: 20 },
                  { label: '30s', sec: 30 },
                  { label: '1m', sec: 60 },
                  { label: '2m', sec: 120 },
                  { label: '5m', sec: 300 },
                  { label: '15m', sec: 900 },
                  { label: '30m', sec: 1800 },
                  { label: '1h', sec: 3600 },
                ].map((preset) => (
                  <button
                    key={preset.sec}
                    type="button"
                    onClick={() => setVideoDuration(preset.sec)}
                    className={`px-2 py-1 rounded-md border text-[11px] font-semibold transition-colors ${
                      videoDuration === preset.sec
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-blue-500'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1">
                <label className="space-y-0.5">
                  <span className="text-[10px] text-slate-500">Hours (0-3)</span>
                  <input
                    type="number"
                    min={0}
                    max={3}
                    value={Math.floor(videoDuration / 3600)}
                    onChange={(e) => {
                      const h = Math.max(0, Math.min(3, Number(e.target.value) || 0));
                      const m = Math.floor((videoDuration % 3600) / 60);
                      const s = Math.floor(videoDuration % 60);
                      setVideoDuration(clampVideoDurationSec(h * 3600 + m * 60 + s));
                    }}
                    className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs text-slate-900 dark:text-white"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-slate-500">Minutes (0-59)</span>
                  <input
                    type="number"
                    min={0}
                    max={59}
                    value={Math.floor((videoDuration % 3600) / 60)}
                    onChange={(e) => {
                      const h = Math.floor(videoDuration / 3600);
                      const m = Math.max(0, Math.min(59, Number(e.target.value) || 0));
                      const s = Math.floor(videoDuration % 60);
                      setVideoDuration(clampVideoDurationSec(h * 3600 + m * 60 + s));
                    }}
                    className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs text-slate-900 dark:text-white"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-slate-500">Seconds (0-59)</span>
                  <input
                    type="number"
                    min={0}
                    max={59}
                    value={Math.floor(videoDuration % 60)}
                    onChange={(e) => {
                      const h = Math.floor(videoDuration / 3600);
                      const m = Math.floor((videoDuration % 3600) / 60);
                      const s = Math.max(0, Math.min(59, Number(e.target.value) || 0));
                      setVideoDuration(clampVideoDurationSec(h * 3600 + m * 60 + s));
                    }}
                    className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs text-slate-900 dark:text-white"
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <label className="font-medium text-slate-600 dark:text-slate-300">Video Format</label>
                <select
                  value={videoAspect}
                  onChange={(e) => setVideoAspect(e.target.value as AspectOption)}
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 text-slate-900 dark:text-white"
                >
                  <option value="16:9">16:9 YouTube HD</option>
                  <option value="9:16">9:16 Reels / Shorts</option>
                  <option value="1:1">1:1 Square Feed</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-medium text-slate-600 dark:text-slate-300">Cinema Grade</label>
                <select
                  value={videoGrade}
                  onChange={(e) => setVideoGrade(e.target.value as CinemaColorGrade)}
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 text-slate-900 dark:text-white"
                >
                  {Object.entries(CINEMA_GRADE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-medium text-slate-600 dark:text-slate-300">Transition FX</label>
                <select
                  value={videoTransition}
                  onChange={(e) => setVideoTransition(e.target.value as CinemaTransition)}
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 text-slate-900 dark:text-white"
                >
                  <option value="auto">Dynamic Mix (Auto)</option>
                  <option value="cross_zoom">Cross Zoom Dissolve</option>
                  <option value="slide_wipe">Glowing Slide Wipe</option>
                  <option value="flash_cut">Cinema Flash Cut</option>
                  <option value="iris_reveal">Iris Circle Reveal</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={musicMood}
                onChange={(e) => setMusicMood(e.target.value as MusicMood)}
                aria-label="Background music mood"
                className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 text-xs font-medium text-slate-900 dark:text-white"
              >
                <option value="uplift">Music: Uplifting Pad</option>
                <option value="energetic">Music: Energetic Pulse</option>
                <option value="ambient">Music: Deep Ambient</option>
                <option value="none">Music: Off</option>
              </select>
              <button
                type="button"
                onClick={() => setIncludeVoiceover((v) => !v)}
                className={`px-3 py-1.5 rounded-lg border font-medium inline-flex items-center gap-1.5 ${
                  includeVoiceover
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>AI Voiceover {includeVoiceover ? 'ON' : 'OFF'}</span>
              </button>
              <button
                type="button"
                onClick={() => setIncludeSubtitles((v) => !v)}
                className={`px-3 py-1.5 rounded-lg border font-medium inline-flex items-center gap-1.5 ${
                  includeSubtitles
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                }`}
              >
                <Subtitles className="w-3.5 h-3.5" />
                <span>Subtitles {includeSubtitles ? 'ON' : 'OFF'}</span>
              </button>
              <button
                type="button"
                onClick={() => setVideoVignette((v) => !v)}
                className={`px-2.5 py-1.5 rounded-lg border font-medium ${
                  videoVignette
                    ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                }`}
              >
                Vignette {videoVignette ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                onClick={() => setAutoCreateVideoFile((v) => !v)}
                className={`px-2.5 py-1.5 rounded-lg border font-medium ${
                  autoCreateVideoFile
                    ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                }`}
              >
                Auto-Video File {autoCreateVideoFile ? 'ON' : 'OFF'}
              </button>
            </div>

            {videoError && (
              <div className="rounded-xl border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                {videoError}
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleGenerateVideoPlan()}
              disabled={isGeneratingVideoPlan || !videoPrompt.trim()}
              className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 transition-colors"
            >
              {isGeneratingVideoPlan ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Video Scenes Taiyar Ho Rahe Hain...</span>
                </>
              ) : (
                <>
                  <Clapperboard className="w-4 h-4" />
                  <span>Video Banao (Generate)</span>
                </>
              )}
            </button>
          </div>

          <div className="lg:col-span-7 space-y-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            {!videoPlan ? (
              <div className="h-72 sm:h-96 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-center space-y-2">
                <Video className="w-10 h-10 text-blue-500/80" />
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Aapki Video Yahan Play Hogi
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                  Left box me text likhein — AI 4-scene animated video + voiceover banakar seedha playable video file ready kar dega.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-bold text-slate-900 dark:text-white truncate">
                    {videoPlan.title}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {exportedVideoUrl && !isExportingVideo && (
                      <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                        {exportedMime.includes('mp4') ? 'MP4 Video File Ready' : 'Video File Ready'}
                        {(exportedVideoBlob?.size || serverFileBytes)
                          ? ` (${(((exportedVideoBlob?.size || serverFileBytes) || 0) / (1024 * 1024)).toFixed(2)} MB)`
                          : ''}
                      </span>
                    )}
                    <span className="font-mono text-slate-500">
                      {formatVideoDurationLabel(Math.round(elapsedSec))} / {formatVideoDurationLabel(Math.round(totalVideoSec))}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl overflow-hidden bg-black border border-slate-800">
                  {exportedVideoUrl && !showLiveCanvas && !isExportingVideo ? (
                    <video
                      src={exportedVideoUrl}
                      controls
                      playsInline
                      preload="metadata"
                      onError={() => setShowLiveCanvas(true)}
                      className="max-h-[380px] w-full object-contain mx-auto block bg-black"
                    />
                  ) : null}
                  <canvas
                    ref={videoCanvasRef}
                    className={`max-h-[380px] max-w-full w-auto h-auto object-contain mx-auto ${
                      exportedVideoUrl && !showLiveCanvas && !isExportingVideo ? 'hidden' : 'block'
                    }`}
                  />
                  {isExportingVideo && (
                    <div className="px-3 py-2 bg-slate-900/95 border-t border-slate-800 flex items-center justify-between gap-2 text-[11px] text-slate-200">
                      <div className="inline-flex items-center gap-2">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400" />
                        <span>Generating Direct Video File... {exportProgressPct}%</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          cancelExportRef.current = true;
                          setShowLiveCanvas(true);
                        }}
                        className="px-2 py-0.5 rounded border border-slate-700 text-slate-300 hover:bg-slate-800"
                      >
                        Skip to Live
                      </button>
                    </div>
                  )}
                </div>

                {/* Transport & Export Controls */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handlePlayToggle()}
                      disabled={isExportingVideo}
                      className="h-9 px-3.5 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>{isPlaying ? 'Pause' : 'Play Preview'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stopPlayback();
                        setShowLiveCanvas(true);
                        setElapsedSec(0);
                      }}
                      disabled={isExportingVideo}
                      className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs"
                      title="Restart video"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsMuted((m) => !m)}
                      className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs"
                      title={isMuted ? 'Unmute audio' : 'Mute audio'}
                    >
                      {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {exportedVideoUrl && !isExportingVideo && (
                      <button
                        type="button"
                        onClick={() => void handleExportVideo({ autoSilent: true, forceRegenerate: true })}
                        className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
                        title="Re-render MP4 video file with updated Grade/Transition/Music"
                      >
                        Re-render MP4
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleExportVideo()}
                      disabled={isExportingVideo}
                      className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                    >
                      {isExportingVideo ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Mastering {exportProgressPct}%...</span>
                        </>
                      ) : (
                        <>
                          <Download className="w-3.5 h-3.5" />
                          <span>
                            {exportedVideoUrl
                              ? `Download ${exportedMime.includes('mp4') ? 'MP4 File' : 'Video File'}`
                              : 'Export & Save MP4'}
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {exportedVideoUrl && !isExportingVideo && (
                  <div className="rounded-xl border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-emerald-800 dark:text-emerald-200">
                      MP4 Video File Ready ({exportedMime.includes('mp4') ? 'MP4' : 'WebM'})
                      {shareNote ? ` · ${shareNote}` : ''}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleShareExportedVideo()}
                        className="h-8 px-3 rounded-lg border border-emerald-500/40 font-semibold text-emerald-800 dark:text-emerald-200 inline-flex items-center gap-1"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>Share</span>
                      </button>
                      <a
                        href={
                          exportedVideoUrl.startsWith('/api/media/video-file/')
                            ? `${exportedVideoUrl}?download=1`
                            : exportedVideoUrl
                        }
                        download={`india-ai-video-${Date.now()}.${exportedMime.includes('mp4') ? 'mp4' : 'webm'}`}
                        className="h-8 px-3 rounded-lg bg-emerald-600 text-white font-semibold inline-flex items-center gap-1"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download {exportedMime.includes('mp4') ? 'MP4' : 'Video'}</span>
                      </a>
                    </div>
                  </div>
                )}

                {/* Interactive Editable Storyboard Timeline */}
                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-600 dark:text-slate-300">
                      Editable Scene Timeline (Scene par click karke edit karein)
                    </span>
                    <button
                      type="button"
                      disabled={isExportingVideo}
                      onClick={() => void handleExportVideo({ autoSilent: true, forceRegenerate: true })}
                      className="h-7 px-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold transition-colors"
                    >
                      Apply &amp; Re-render MP4
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {videoPlan.scenes.map((sc, idx) => (
                      <button
                        key={`scene-card-${idx}`}
                        type="button"
                        onClick={() => {
                          let start = 0;
                          for (let i = 0; i < idx; i++) start += videoPlan.scenes[i].durationSec;
                          setShowLiveCanvas(true);
                          setElapsedSec(start);
                          drawVideoFrameAt(start);
                          setSelectedSceneIndex((curr) => (curr === idx ? null : idx));
                        }}
                        className={`text-left rounded-lg border p-2 transition-colors ${
                          selectedSceneIndex === idx
                            ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-blue-500'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 text-[10px] font-mono text-blue-500 font-bold">
                          <span>SCENE {idx + 1}</span>
                          <span>{sc.durationSec}s</span>
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {sc.cameraMotion.replace('_', ' ')} · {sc.atmosphere}
                        </div>
                        <div className="text-[11px] text-slate-700 dark:text-slate-300 line-clamp-2 mt-0.5">
                          {sc.caption}
                        </div>
                      </button>
                    ))}
                  </div>

                  {selectedSceneIndex !== null && videoPlan.scenes[selectedSceneIndex] && (
                    <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-slate-50 dark:bg-slate-950 p-3 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900 dark:text-white">
                          Edit Scene {selectedSceneIndex + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedSceneIndex(null)}
                          className="text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white"
                        >
                          Done
                        </button>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          Subtitle / Caption
                        </label>
                        <input
                          type="text"
                          value={videoPlan.scenes[selectedSceneIndex].caption}
                          maxLength={90}
                          onChange={(e) => {
                            const val = e.target.value;
                            setVideoPlan((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    scenes: prev.scenes.map((item, i) =>
                                      i === selectedSceneIndex ? { ...item, caption: val } : item
                                    ),
                                  }
                                : prev
                            );
                          }}
                          className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div className="space-y-1">
                          <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                            Duration
                          </label>
                          <select
                            value={videoPlan.scenes[selectedSceneIndex].durationSec}
                            onChange={(e) => {
                              const sec = Number(e.target.value);
                              setVideoPlan((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      scenes: prev.scenes.map((item, i) =>
                                        i === selectedSceneIndex ? { ...item, durationSec: sec } : item
                                      ),
                                    }
                                  : prev
                              );
                            }}
                            className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs text-slate-900 dark:text-white"
                          >
                            {[2, 3, 4, 5, 6].map((sec) => (
                              <option key={sec} value={sec}>
                                {sec}s
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                            Camera Motion
                          </label>
                          <select
                            value={videoPlan.scenes[selectedSceneIndex].cameraMotion}
                            onChange={(e) => {
                              const motion = e.target.value as CameraMotionOption;
                              setVideoPlan((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      scenes: prev.scenes.map((item, i) =>
                                        i === selectedSceneIndex ? { ...item, cameraMotion: motion } : item
                                      ),
                                    }
                                  : prev
                              );
                            }}
                            className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs text-slate-900 dark:text-white"
                          >
                            <option value="zoom_in">Zoom In</option>
                            <option value="zoom_out">Zoom Out</option>
                            <option value="pan_left">Pan Left</option>
                            <option value="pan_right">Pan Right</option>
                            <option value="crane_up">Crane Up</option>
                            <option value="orbit_drift">Orbit Drift</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                            Atmosphere VFX
                          </label>
                          <select
                            value={videoPlan.scenes[selectedSceneIndex].atmosphere}
                            onChange={(e) => {
                              const atmo = e.target.value as VideoScene['atmosphere'];
                              setVideoPlan((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      scenes: prev.scenes.map((item, i) =>
                                        i === selectedSceneIndex ? { ...item, atmosphere: atmo } : item
                                      ),
                                    }
                                  : prev
                              );
                            }}
                            className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs text-slate-900 dark:text-white"
                          >
                            <option value="none">None</option>
                            <option value="bokeh">Bokeh Glow</option>
                            <option value="sunbeams">Sunbeams</option>
                            <option value="stars">Stars</option>
                            <option value="rain">Rain</option>
                            <option value="embers">Embers / Diyas</option>
                            <option value="snow">Snow</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================== TAB 3: PERSONAL GALLERY -> MP4 REEL ===================== */}
      {activeTab === 'gallery' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 space-y-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Apni Photos Se MP4 Reel Banayein (2–8 Photos)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Phone gallery ki photos upload karein, order set karein aur motion + color grade chunein.
                </p>
              </div>
              <input
                ref={galleryFileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={async (e) => {
                  const files = Array.from(e.target.files || []).slice(0, Math.max(0, 8 - galleryScenes.length));
                  e.target.value = '';
                  if (files.length === 0) return;
                  setGalleryError(null);
                  const motions: CameraMotionOption[] = ['zoom_in', 'pan_right', 'crane_up', 'orbit_drift', 'zoom_out', 'pan_left'];
                  const added: GalleryPhotoScene[] = [];
                  for (let i = 0; i < files.length; i++) {
                    try {
                      const dataUrl = await resizeFileToJpegDataUrl(files[i], 1280, 0.85);
                      const baseLabel = files[i].name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 48);
                      added.push({
                        id: `gal-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
                        dataUrl,
                        caption: baseLabel || `Memory ${galleryScenes.length + i + 1}`,
                        durationSec: 4,
                        cameraMotion: motions[(galleryScenes.length + i) % motions.length],
                      });
                    } catch {
                      // skip invalid photo
                    }
                  }
                  if (added.length > 0) {
                    setGalleryScenes((prev) => [...prev, ...added].slice(0, 8));
                  }
                }}
              />
              <button
                type="button"
                onClick={() => galleryFileInputRef.current?.click()}
                disabled={galleryScenes.length >= 8}
                className="h-10 px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Add Photos ({galleryScenes.length}/8)</span>
              </button>
            </div>

            {galleryScenes.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-6 text-center space-y-2">
                <Images className="w-8 h-8 text-indigo-500 mx-auto" />
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Kam se kam 2 photos select karein
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Family memories, trip reels, product showcase ya status video turant 30fps .MP4 mein ban jayega.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {galleryScenes.map((sc, idx) => (
                  <div
                    key={sc.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 flex items-start gap-2.5"
                  >
                    <img
                      src={sc.dataUrl}
                      alt={sc.caption}
                      className="w-16 h-16 rounded-lg object-cover shrink-0 border border-slate-200 dark:border-slate-800"
                    />
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <input
                        type="text"
                        value={sc.caption}
                        maxLength={80}
                        onChange={(e) =>
                          setGalleryScenes((prev) =>
                            prev.map((item) => (item.id === sc.id ? { ...item, caption: e.target.value } : item))
                          )
                        }
                        placeholder={`Scene ${idx + 1} caption...`}
                        className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs text-slate-900 dark:text-white"
                      />
                      <div className="grid grid-cols-2 gap-1.5">
                        <select
                          value={sc.cameraMotion}
                          onChange={(e) =>
                            setGalleryScenes((prev) =>
                              prev.map((item) =>
                                item.id === sc.id ? { ...item, cameraMotion: e.target.value as CameraMotionOption } : item
                              )
                            )
                          }
                          className="h-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 text-[11px] text-slate-800 dark:text-slate-200"
                        >
                          <option value="zoom_in">Zoom In</option>
                          <option value="zoom_out">Zoom Out</option>
                          <option value="pan_left">Pan Left</option>
                          <option value="pan_right">Pan Right</option>
                          <option value="crane_up">Crane Up</option>
                          <option value="orbit_drift">Orbit Drift</option>
                        </select>
                        <select
                          value={sc.durationSec}
                          onChange={(e) =>
                            setGalleryScenes((prev) =>
                              prev.map((item) =>
                                item.id === sc.id ? { ...item, durationSec: Number(e.target.value) } : item
                              )
                            )
                          }
                          className="h-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 text-[11px] text-slate-800 dark:text-slate-200"
                        >
                          {[2, 3, 4, 5, 6].map((sec) => (
                            <option key={sec} value={sec}>
                              {sec}s Scene
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="flex flex-col gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() =>
                          setGalleryScenes((prev) => {
                            if (idx === 0) return prev;
                            const next = [...prev];
                            [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                            return next;
                          })
                        }
                        className="w-7 h-7 rounded-md border border-slate-200 dark:border-slate-700 disabled:opacity-30 flex items-center justify-center text-slate-600 dark:text-slate-300"
                        title="Move up"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === galleryScenes.length - 1}
                        onClick={() =>
                          setGalleryScenes((prev) => {
                            if (idx >= prev.length - 1) return prev;
                            const next = [...prev];
                            [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                            return next;
                          })
                        }
                        className="w-7 h-7 rounded-md border border-slate-200 dark:border-slate-700 disabled:opacity-30 flex items-center justify-center text-slate-600 dark:text-slate-300"
                        title="Move down"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setGalleryScenes((prev) => prev.filter((item) => item.id !== sc.id))}
                        className="w-7 h-7 rounded-md border border-slate-200 dark:border-slate-700 text-red-500 flex items-center justify-center"
                        title="Remove photo"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="space-y-1">
                <label className="font-medium text-slate-600 dark:text-slate-300">Reel Title</label>
                <input
                  type="text"
                  value={galleryTitle}
                  onChange={(e) => setGalleryTitle(e.target.value)}
                  maxLength={80}
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-slate-900 dark:text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="font-medium text-slate-600 dark:text-slate-300">Format / Ratio</label>
                <select
                  value={galleryAspect}
                  onChange={(e) => setGalleryAspect(e.target.value as AspectOption)}
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 text-slate-900 dark:text-white"
                >
                  <option value="9:16">9:16 Reels / Shorts</option>
                  <option value="16:9">16:9 YouTube Widescreen</option>
                  <option value="1:1">1:1 Instagram Square</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-medium text-slate-600 dark:text-slate-300">Color Grade</label>
                <select
                  value={galleryGrade}
                  onChange={(e) => setGalleryGrade(e.target.value as CinemaColorGrade)}
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 text-slate-900 dark:text-white"
                >
                  {Object.entries(CINEMA_GRADE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-medium text-slate-600 dark:text-slate-300">Transition &amp; Music</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={galleryTransition}
                    onChange={(e) => setGalleryTransition(e.target.value as CinemaTransition)}
                    className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-1.5 text-slate-900 dark:text-white"
                  >
                    <option value="auto">Auto Mix</option>
                    <option value="fade">Crossfade</option>
                    <option value="zoom_punch">Zoom Punch</option>
                    <option value="slide">Slide</option>
                  </select>
                  <select
                    value={galleryMusicMood}
                    onChange={(e) => setGalleryMusicMood(e.target.value as MusicMood)}
                    className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-1.5 text-slate-900 dark:text-white"
                  >
                    <option value="uplift">Uplift</option>
                    <option value="energetic">Energetic</option>
                    <option value="ambient">Ambient</option>
                    <option value="none">No Music</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Optional AI Voiceover Narration Script
              </label>
              <input
                type="text"
                value={galleryVoiceover}
                onChange={(e) => setGalleryVoiceover(e.target.value)}
                placeholder="Jaise: Yeh hamare Ladakh trip ke sabse yaadgaar pal hain..."
                className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
              />
            </div>

            {galleryError && (
              <div className="rounded-xl border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                {galleryError}
              </div>
            )}

            <button
              type="button"
              disabled={isRenderingGallery || galleryScenes.length < 2}
              onClick={async () => {
                if (galleryScenes.length < 2 || isRenderingGallery) return;
                setIsRenderingGallery(true);
                setGalleryError(null);
                try {
                  const res = await resilientJsonFetch<{
                    mp4Url: string;
                    sizeBytes: number;
                  }>(
                    '/api/media/render-mp4',
                    {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        title: galleryTitle.trim() || 'INDIA Photo Reel',
                        aspectRatio: galleryAspect,
                        scenes: galleryScenes.map((s) => ({
                          caption: s.caption,
                          durationSec: s.durationSec,
                          cameraMotion: s.cameraMotion,
                          photoDataUrl: s.dataUrl,
                        })),
                        voiceoverText: galleryVoiceover.trim(),
                        voiceName: voice,
                        language,
                        grade: galleryGrade,
                        transitionMode: galleryTransition,
                        musicMood: galleryMusicMood,
                        includeVoiceover: Boolean(galleryVoiceover.trim()),
                        includeSubtitles: true,
                      }),
                    },
                    0,
                    60000
                  );
                  if (!res.mp4Url) throw new Error('MP4 rendering returned no file URL.');
                  setGalleryMp4Url(res.mp4Url);
                  setGalleryMp4Bytes(res.sizeBytes || null);
                } catch (err) {
                  const msg = err instanceof Error ? err.message : 'Failed to render Gallery MP4.';
                  setGalleryError(msg);
                  onError?.(msg);
                } finally {
                  setIsRenderingGallery(false);
                }
              }}
              className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isRenderingGallery ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Rendering 30fps MP4 Reel...</span>
                </>
              ) : (
                <>
                  <Film className="w-4 h-4" />
                  <span>Render MP4 Reel ({galleryScenes.length} Photos)</span>
                </>
              )}
            </button>
          </div>

          <div className="lg:col-span-6 space-y-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            {!galleryMp4Url ? (
              <div className="h-80 sm:h-[460px] rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-center space-y-2">
                <Video className="w-10 h-10 text-emerald-500/80" />
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Aapka Gallery MP4 Reel Yahan Play Hoga
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                  Left side me 2–8 photos upload karke &ldquo;Render MP4 Reel&rdquo; dabayein.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900 dark:text-white truncate">
                    {galleryTitle || 'Mera Photo Reel'}
                  </span>
                  {galleryMp4Bytes && (
                    <span className="font-mono text-emerald-600 dark:text-emerald-400">
                      {(galleryMp4Bytes / (1024 * 1024)).toFixed(2)} MB · MP4 Ready
                    </span>
                  )}
                </div>
                <div className="rounded-xl overflow-hidden bg-black border border-slate-800">
                  <video
                    src={galleryMp4Url}
                    controls
                    playsInline
                    className="max-h-[420px] w-full object-contain mx-auto block"
                  />
                </div>
                <div className="flex justify-end">
                  <a
                    href={`${galleryMp4Url}?download=1`}
                    download={`india-gallery-reel-${Date.now()}.mp4`}
                    className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download MP4 Reel</span>
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
