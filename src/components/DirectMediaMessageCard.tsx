import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Film,
  Image as ImageIcon,
  Link2,
  Loader2,
  Pause,
  Play,
  Share2,
  SlidersHorizontal,
  Video,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import { createUniversalShareLink } from '../utils/universalLinkClient';
import {
  DirectGeneratedMedia,
  DirectMediaAspect,
  VoicePreset,
} from '../types/aether';
import { resilientJsonFetch } from '../utils/resilientFetch';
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
} from '../utils/cinemaRenderer';
import {
  inferSceneSpecFromPrompt,
  renderSceneArtworkToCanvas,
} from '../utils/generativePhotoRenderer';
import { formatVideoDurationLabel } from '../utils/videoDurationParser';

interface DirectMediaMessageCardProps {
  media: DirectGeneratedMedia;
  voice?: VoicePreset;
  language?: string;
  onConvertPhotoToVideo?: (prompt: string) => void;
  onOpenStudio?: () => void;
}

function aspectDimensions(aspect: DirectMediaAspect): { w: number; h: number } {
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

const GRADES: CinemaColorGrade[] = [
  'vivid_hdr',
  'cinema_teal',
  'golden_hour',
  'cyber_neon',
  'royal_vintage',
  'studio_noir',
  'natural',
];

export const DirectMediaMessageCard: React.FC<DirectMediaMessageCardProps> = ({
  media,
  voice = 'Kore',
  language = 'hinglish',
  onConvertPhotoToVideo,
  onOpenStudio,
}) => {
  // Photo state
  const photo = media.kind === 'photo' ? media.photo : null;
  const [activePhotoData, setActivePhotoData] = useState(photo);
  useEffect(() => {
    setActivePhotoData(photo);
    setSelectedPhotoIdx(0);
    const hasStock = Boolean(photo?.realPhotoDataUrl || (photo?.photoCandidates && photo.photoCandidates.length > 0));
    setPhotoSourceMode(
      photo?.renderModeHint === 'art' || !hasStock ? 'art' : 'photo'
    );
  }, [photo]);

  const photoCandidates = useMemo(() => {
    if (!activePhotoData) return [] as string[];
    if (activePhotoData.photoCandidates && activePhotoData.photoCandidates.length > 0) {
      return activePhotoData.photoCandidates;
    }
    return activePhotoData.realPhotoDataUrl ? [activePhotoData.realPhotoDataUrl] : [];
  }, [activePhotoData]);

  const [photoSourceMode, setPhotoSourceMode] = useState<'photo' | 'art'>(
    photo?.realPhotoDataUrl || (photo?.photoCandidates && photo.photoCandidates.length > 0)
      ? 'photo'
      : 'art'
  );
  const [selectedPhotoIdx, setSelectedPhotoIdx] = useState(0);
  const [photoGrade, setPhotoGrade] = useState<CinemaColorGrade>('vivid_hdr');
  const [lensGlow, setLensGlow] = useState(true);
  const [studioDepth, setStudioDepth] = useState(true);
  const [hdCrisp, setHdCrisp] = useState(true);
  const [showCaption, setShowCaption] = useState(false);
  const [remixInput, setRemixInput] = useState('');
  const [isRemixingPhoto, setIsRemixingPhoto] = useState(false);
  const [renderedPhotoUrl, setRenderedPhotoUrl] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [makingLink, setMakingLink] = useState(false);
  const [generatedLinkUrl, setGeneratedLinkUrl] = useState<string | null>(null);
  const photoCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Video state
  const video = media.kind === 'video' ? media.video : null;
  const initialVideoGrade = (
    video?.suggestedGrade && video.suggestedGrade in CINEMA_GRADE_LABELS
      ? video.suggestedGrade
      : 'cinema_teal'
  ) as CinemaColorGrade;
  const initialMusicMood = (
    video?.musicMood && ['uplift', 'energetic', 'ambient', 'none'].includes(video.musicMood)
      ? video.musicMood
      : 'uplift'
  ) as MusicMood;

  const [videoGrade, setVideoGrade] = useState<CinemaColorGrade>(initialVideoGrade);
  const [videoTransition, setVideoTransition] = useState<CinemaTransition>('auto');
  const [scenesLoaded, setScenesLoaded] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [exportPct, setExportPct] = useState(0);
  const [exportedVideoUrl, setExportedVideoUrl] = useState<string | null>(
    video?.mp4Url || null
  );
  const [exportedVideoBlob, setExportedVideoBlob] = useState<Blob | null>(null);
  const [serverFileBytes, setServerFileBytes] = useState<number | null>(
    video?.mp4SizeBytes || null
  );
  const [exportedMime, setExportedMime] = useState(
    video?.mp4Url ? 'video/mp4' : 'video/webm'
  );
  const [exportError, setExportError] = useState<string | null>(null);
  const [showLiveCanvas, setShowLiveCanvas] = useState(false);

  const videoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneImagesRef = useRef<Record<number, HTMLImageElement>>({});
  const playRafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const ttsBufferRef = useRef<AudioBuffer | null>(null);
  const activeAudioSrcRef = useRef<AudioBufferSourceNode | null>(null);
  const musicHandleRef = useRef<{ stop: () => void; duck: (speaking: boolean) => void } | null>(null);
  const autoExportStartedRef = useRef(Boolean(video?.mp4Url));
  const cancelExportRef = useRef(false);
  const activeRecorderRef = useRef<MediaRecorder | null>(null);

  const totalVideoSec = useMemo(() => {
    if (!video || video.scenes.length === 0) return 12;
    return video.scenes.reduce((sum, s) => sum + Math.max(2, s.durationSec), 0);
  }, [video]);

  useEffect(() => {
    if (video?.mp4Url) {
      setExportedVideoUrl(video.mp4Url);
      setExportedMime('video/mp4');
      setServerFileBytes(video.mp4SizeBytes || null);
      autoExportStartedRef.current = true;
    }
  }, [video?.mp4Url, video?.mp4SizeBytes]);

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

  // --- PHOTO RENDERER ---
  const renderPhoto = useCallback(async () => {
    const canvas = photoCanvasRef.current;
    const targetPhoto = activePhotoData || photo;
    if (!canvas || !targetPhoto) return;
    const { w, h } = aspectDimensions(targetPhoto.aspectRatio || '1:1');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#060B16';
    ctx.fillRect(0, 0, w, h);

    const activePhotoUrl = photoCandidates[selectedPhotoIdx] || targetPhoto.realPhotoDataUrl;
    let img: HTMLImageElement | null = null;
    const useArt = photoSourceMode === 'art' || !activePhotoUrl;
    if (useArt) {
      const artCanvas = document.createElement('canvas');
      artCanvas.width = w;
      artCanvas.height = h;
      const spec =
        targetPhoto.sceneSpec ||
        inferSceneSpecFromPrompt(targetPhoto.prompt || targetPhoto.title, targetPhoto.accentColor);
      renderSceneArtworkToCanvas(artCanvas, spec, `${targetPhoto.prompt}-${targetPhoto.title}`);
      try {
        img = await loadImageFromSrc(artCanvas.toDataURL('image/png'));
      } catch {
        try {
          img = await svgToImage(targetPhoto.artworkSvg);
        } catch {
          img = null;
        }
      }
    } else if (activePhotoUrl) {
      try {
        img = await loadImageFromSrc(activePhotoUrl);
      } catch {
        try {
          img = await svgToImage(targetPhoto.artworkSvg);
        } catch {
          img = null;
        }
      }
    }

    if (img) {
      const gradeFilter = getGradeCanvasFilter(photoGrade);
      const crispFilter = hdCrisp ? ' contrast(1.06) saturate(1.08)' : '';
      if (studioDepth) {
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

    const accent = targetPhoto.accentColor || '#38BDF8';
    drawOpticalOverlay(ctx, w, h, {
      vignette: true,
      lensFlare: lensGlow,
      accent,
      timeSec: 0.75,
    });

    if (showCaption) {
      const grad = ctx.createLinearGradient(0, h * 0.58, 0, h);
      grad.addColorStop(0, 'rgba(2, 6, 23, 0)');
      grad.addColorStop(0.45, 'rgba(2, 6, 23, 0.58)');
      grad.addColorStop(1, 'rgba(2, 6, 23, 0.94)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, h * 0.58, w, h * 0.42);

      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = Math.max(2, w * 0.003);
      ctx.strokeRect(16, 16, w - 32, h - 32);

      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = 12;
      const titlePx = Math.round(w * 0.044);
      ctx.font = `800 ${titlePx}px Inter, system-ui, sans-serif`;
      ctx.fillText(targetPhoto.title.slice(0, 42), w / 2, h - titlePx * 2.1, w - 80);

      ctx.fillStyle = '#E2E8F0';
      const subPx = Math.round(w * 0.022);
      ctx.font = `500 ${subPx}px Inter, system-ui, sans-serif`;
      ctx.fillText(targetPhoto.caption.slice(0, 72), w / 2, h - subPx * 1.4, w - 80);
      ctx.restore();
    }

    setRenderedPhotoUrl(canvas.toDataURL('image/png'));
  }, [activePhotoData, hdCrisp, lensGlow, photo, photoCandidates, photoGrade, photoSourceMode, selectedPhotoIdx, showCaption, studioDepth]);

  useEffect(() => {
    if (media.kind === 'photo') {
      void renderPhoto();
    }
  }, [media.kind, renderPhoto]);

  const handleRemixPhoto = async () => {
    const targetPhoto = activePhotoData || photo;
    const cleanRemix = remixInput.trim();
    if (!targetPhoto || !cleanRemix || isRemixingPhoto) return;
    setIsRemixingPhoto(true);
    setStatusNote('Remixing...');
    try {
      const remixed = await resilientJsonFetch<Omit<typeof targetPhoto, 'prompt' | 'aspectRatio'>>(
        '/api/media/text-to-photo',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: targetPhoto.prompt,
            remixInstruction: cleanRemix,
            style: 'realistic',
            aspectRatio: targetPhoto.aspectRatio || '1:1',
          }),
        },
        0,
        25000
      );
      setActivePhotoData({
        ...targetPhoto,
        ...remixed,
        prompt: `${targetPhoto.prompt} (${cleanRemix})`,
      });
      setSelectedPhotoIdx(0);
      const hasStock = Boolean(
        remixed.realPhotoDataUrl || (remixed.photoCandidates && remixed.photoCandidates.length > 0)
      );
      setPhotoSourceMode(
        remixed.renderModeHint === 'art' || !hasStock ? 'art' : 'photo'
      );
      setRemixInput('');
      setStatusNote('Remixed!');
    } catch {
      setStatusNote('Remix failed');
    } finally {
      setIsRemixingPhoto(false);
    }
  };

  const handleDownloadPhoto = () => {
    if (!renderedPhotoUrl) return;
    const a = document.createElement('a');
    a.href = renderedPhotoUrl;
    a.download = `india-photo-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setStatusNote('Saved PNG');
  };

  const handleSharePhoto = async () => {
    if (!photoCanvasRef.current || !photo) return;
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        photoCanvasRef.current?.toBlob((b) => resolve(b), 'image/png')
      );
      if (!blob) return;
      const file = new File([blob], `india-photo-${Date.now()}.png`, { type: 'image/png' });
      if (typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: photo.title, text: photo.caption, files: [file] });
        setStatusNote('Shared!');
        return;
      }
    } catch {
      handleDownloadPhoto();
    }
  };

  const handleMakePhotoLink = async () => {
    if (!photo || !renderedPhotoUrl || makingLink) return;
    setMakingLink(true);
    try {
      const { shareUrl } = await createUniversalShareLink({
        kind: 'photo',
        title: photo.title || 'INDIA Photo',
        description: photo.caption || photo.prompt,
        payload: {
          dataUrl: renderedPhotoUrl,
          text: photo.prompt,
        },
      });
      setGeneratedLinkUrl(shareUrl);
      try {
        await navigator.clipboard.writeText(shareUrl);
        setStatusNote('Link Copied!');
      } catch {
        setStatusNote('Link Ready!');
      }
      window.setTimeout(() => setStatusNote(null), 3000);
    } catch {
      setStatusNote('Link failed');
    } finally {
      setMakingLink(false);
    }
  };

  // --- VIDEO RENDERER ---
  const drawVideoFrameAt = useCallback(
    (timeSec: number) => {
      const canvas = videoCanvasRef.current;
      if (!canvas || !video || video.scenes.length === 0) return;

      const { w: W, h: H } = aspectDimensions(video.aspectRatio || '16:9');
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const scenes = video.scenes;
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
      if (scene.cameraMotion === 'zoom_in') zoom = 1.02 + prog * 0.18;
      else if (scene.cameraMotion === 'zoom_out') zoom = 1.2 - prog * 0.16;
      else if (scene.cameraMotion === 'pan_left') {
        zoom = 1.15;
        panX = 0.55 - prog * 1.1;
      } else if (scene.cameraMotion === 'pan_right') {
        zoom = 1.15;
        panX = -0.55 + prog * 1.1;
      } else if (scene.cameraMotion === 'crane_up') {
        zoom = 1.16;
        panY = 0.5 - prog;
      } else if (scene.cameraMotion === 'orbit_drift') {
        zoom = 1.05 + prog * 0.14;
        panX = Math.sin(prog * Math.PI) * 0.32;
        panY = -0.25 + prog * 0.5;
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
        vignette: true,
        lensFlare: true,
        anamorphic: true,
        letterbox: video.aspectRatio !== '9:16',
        accent: scene.accent,
        timeSec,
      });

      drawCinemaIntroAndOutro(ctx, W, H, timeSec, totalVideoSec, video.title, scene.accent);

      drawCinemaSubtitlePill(
        ctx,
        W,
        H,
        scene.caption,
        sceneElapsed,
        sceneDur,
        scene.accent,
        video.aspectRatio === '9:16'
      );

      drawAudioWaveformBars(ctx, 20, H - 24, timeSec, scene.accent, isPlaying || isExporting);

      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(0, 0, W, 5);
      ctx.shadowColor = scene.accent;
      ctx.shadowBlur = 8;
      ctx.fillStyle = scene.accent;
      ctx.fillRect(0, 0, W * Math.min(1, timeSec / Math.max(1, totalVideoSec)), 5);
      ctx.restore();
    },
    [isExporting, isPlaying, totalVideoSec, video, videoGrade, videoTransition]
  );

  useEffect(() => {
    if (!video) return;
    let cancelled = false;
    setScenesLoaded(false);
    sceneImagesRef.current = {};

    void Promise.all(
      video.scenes.map(async (sc, idx) => {
        try {
          if (sc.photoDataUrl) {
            const img = await loadImageFromSrc(sc.photoDataUrl);
            if (!cancelled) {
              sceneImagesRef.current[idx] = img;
              if (idx === 0) drawVideoFrameAt(0);
            }
            return;
          }
          const { w, h } = aspectDimensions(video.aspectRatio || '16:9');
          const artCanvas = document.createElement('canvas');
          artCanvas.width = w;
          artCanvas.height = h;
          const spec = sc.sceneSpec || inferSceneSpecFromPrompt(`${video.prompt} ${sc.visualQuery} ${sc.caption}`, sc.accent);
          renderSceneArtworkToCanvas(artCanvas, spec, `${video.title}-sc-${idx}`);
          const img = await loadImageFromSrc(artCanvas.toDataURL('image/png'));
          if (!cancelled) {
            sceneImagesRef.current[idx] = img;
            if (idx === 0) drawVideoFrameAt(0);
          }
        } catch {
          try {
            const svgImg = await svgToImage(sc.fallbackSvg);
            if (!cancelled) {
              sceneImagesRef.current[idx] = svgImg;
              if (idx === 0) drawVideoFrameAt(0);
            }
          } catch {
            // keep gradient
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
  }, [drawVideoFrameAt, video]);

  useEffect(() => {
    if (!isPlaying && !isExporting && video) {
      drawVideoFrameAt(elapsedSec);
    }
  }, [drawVideoFrameAt, elapsedSec, isExporting, isPlaying, video]);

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

      const gain = actx.createGain();
      gain.gain.value = isMuted && !destinationNode ? 0 : 0.95;
      if (!destinationNode && !isMuted) gain.connect(actx.destination);
      if (destinationNode) gain.connect(destinationNode);

      musicHandleRef.current?.stop();
      const musicGain = actx.createGain();
      musicGain.gain.value = 0.58;
      musicGain.connect(gain);
      musicHandleRef.current = startCinematicMusicBed(actx, musicGain, initialMusicMood);

      if (!text.trim()) return;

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
          // fallback to speechSynthesis
        }
      }

      if (ttsBufferRef.current) {
        const src = actx.createBufferSource();
        src.buffer = ttsBufferRef.current;
        src.connect(gain);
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
    [initialMusicMood, isMuted, language, voice]
  );

  const handlePlayToggle = async () => {
    if (!video) return;
    if (isPlaying) {
      stopPlayback();
      return;
    }
    setShowLiveCanvas(true);
    const startOffset = elapsedSec >= totalVideoSec - 0.15 ? 0 : elapsedSec;
    if (startOffset === 0) {
      await prepareVoiceoverAudio(video.voiceoverText, null);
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
    a.download = `india-video-${Date.now()}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setStatusNote(`Saved .${ext.toUpperCase()}`);
  }, []);

  const handleExportVideo = useCallback(
    async (options?: { autoSilent?: boolean; forceRegenerate?: boolean }) => {
      const autoSilent = Boolean(options?.autoSilent);
      const forceRegenerate = Boolean(options?.forceRegenerate);

      if (!autoSilent && !forceRegenerate && exportedVideoUrl) {
        triggerDownloadUrl(exportedVideoUrl, exportedMime);
        return;
      }

      if (!video || isExporting) return;

      // Prefer fast server-side FFmpeg MP4 re-render when user requests re-render
      if (forceRegenerate) {
        stopPlayback();
        setIsExporting(true);
        setExportPct(35);
        setExportError(null);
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
                title: video.title,
                aspectRatio: video.aspectRatio || '16:9',
                scenes: video.scenes,
                voiceoverText: video.voiceoverText,
                voiceName: voice,
                language,
                grade: videoGrade,
                transitionMode: videoTransition,
                musicMood: initialMusicMood,
                includeVoiceover: true,
                includeSubtitles: true,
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
            setExportPct(100);
            setIsExporting(false);
            setStatusNote('MP4 Ready');
            return;
          }
        } catch {
          // Fall through cleanly to client canvas recorder
          setIsExporting(false);
        }
      }

      const canvas = videoCanvasRef.current;
      if (!canvas) return;
      if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
        if (!autoSilent) {
          setExportError('Video export requires Chrome, Edge, or iOS 14.5+ Safari.');
        }
        return;
      }

      stopPlayback();
      cancelExportRef.current = false;
      setIsExporting(true);
      setExportPct(0);
      setExportError(null);

      try {
        const stream = canvas.captureStream(30);
        try {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
            audioCtxRef.current = new AudioCtx();
          }
          const destNode = audioCtxRef.current.createMediaStreamDestination();
          await prepareVoiceoverAudio(video.voiceoverText, destNode);
          destNode.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
        } catch {
          // record silent video track cleanly
        }

        const preferredMime = [
          'video/webm;codecs=vp9',
          'video/webm;codecs=vp8',
          'video/webm',
          'video/mp4',
        ].find((m) => typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(m));

        let recorder: MediaRecorder;
        try {
          recorder = preferredMime
            ? new MediaRecorder(stream, { mimeType: preferredMime, videoBitsPerSecond: 4200000 })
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
              setStatusNote('HD Video File Ready');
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
            setExportPct(Math.min(99, Math.round((t / totalVideoSec) * 100)));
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
          setExportPct(100);
        }
      } catch (err) {
        if (!autoSilent) {
          setExportError(err instanceof Error ? err.message : 'Video export failed.');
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
        setIsExporting(false);
      }
    },
    [
      drawVideoFrameAt,
      exportedMime,
      exportedVideoUrl,
      initialMusicMood,
      isExporting,
      language,
      prepareVoiceoverAudio,
      stopPlayback,
      totalVideoSec,
      triggerDownloadUrl,
      video,
      videoGrade,
      voice,
    ]
  );

  // Automatically master a real playable/downloadable video file as soon as new scenes finish loading (only short clips <= 45s if server MP4 wasn't returned)
  useEffect(() => {
    if (
      video?.autoExportVideo &&
      !video?.mp4Url &&
      totalVideoSec <= 45 &&
      scenesLoaded &&
      !autoExportStartedRef.current &&
      !exportedVideoUrl &&
      !isExporting
    ) {
      autoExportStartedRef.current = true;
      void handleExportVideo({ autoSilent: true });
    }
  }, [exportedVideoUrl, handleExportVideo, isExporting, scenesLoaded, totalVideoSec, video?.autoExportVideo, video?.mp4Url]);

  const handleShareVideo = async () => {
    if (!video || (!exportedVideoBlob && !exportedVideoUrl)) return;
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
      const file = new File([blob], `india-video-${Date.now()}.${ext}`, {
        type: exportedMime,
      });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({
            title: video.title,
            text: video.voiceoverText,
            files: [file],
          });
          setStatusNote('Shared!');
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

  const blobToDataUrl = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Blob read failed'));
      reader.readAsDataURL(blob);
    });

  const handleMakeVideoLink = async () => {
    if (!video || makingLink) return;
    setMakingLink(true);
    try {
      let dataUrlPayload: string | undefined;
      let externalUrlPayload: string | undefined;
      if (exportedVideoUrl && (/^https?:\/\//i.test(exportedVideoUrl) || exportedVideoUrl.startsWith('/api/'))) {
        externalUrlPayload = exportedVideoUrl;
      } else if (exportedVideoBlob && exportedVideoBlob.size <= 3_500_000) {
        dataUrlPayload = await blobToDataUrl(exportedVideoBlob);
      }
      const { shareUrl } = await createUniversalShareLink({
        kind: 'video',
        title: video.title || 'INDIA Video',
        description: video.voiceoverText || 'Generated with INDIA Video Studio',
        payload: {
          url: externalUrlPayload,
          dataUrl: dataUrlPayload,
          mimeType: exportedMime,
          text: video.voiceoverText,
        },
      });
      setGeneratedLinkUrl(shareUrl);
      try {
        await navigator.clipboard.writeText(shareUrl);
        setStatusNote('Link Copied!');
      } catch {
        setStatusNote('Link Ready!');
      }
      window.setTimeout(() => setStatusNote(null), 3500);
    } catch {
      setStatusNote('Link failed');
    } finally {
      setMakingLink(false);
    }
  };

  if (media.kind === 'photo' && (activePhotoData || photo)) {
    const viewPhoto = activePhotoData || photo!;
    return (
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-3 shadow-sm">
        <canvas ref={photoCanvasRef} className="hidden" />
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white truncate">
            <ImageIcon className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <span className="truncate">{viewPhoto.title}</span>
          </div>
          {statusNote && <span className="text-emerald-500 font-medium shrink-0">{statusNote}</span>}
        </div>

        <div className="rounded-xl overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center max-h-[360px]">
          {renderedPhotoUrl ? (
            <img
              src={renderedPhotoUrl}
              alt={viewPhoto.title}
              className="max-h-[360px] w-auto object-contain"
            />
          ) : (
            <div className="h-56 w-full flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-blue-400" />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 flex-wrap">
            {photoCandidates.map((_: string, idx: number) => (
              <button
                key={`p-${idx}`}
                type="button"
                onClick={() => {
                  setSelectedPhotoIdx(idx);
                  setPhotoSourceMode('photo');
                }}
                className={`px-2.5 py-1.5 rounded-lg border font-medium ${
                  photoSourceMode === 'photo' && selectedPhotoIdx === idx
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                Photo {idx + 1}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPhotoSourceMode('art')}
              className={`px-2.5 py-1.5 rounded-lg border font-medium ${
                photoSourceMode === 'art'
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              AI Art
            </button>
            <button
              type="button"
              onClick={() =>
                setPhotoGrade((g) => GRADES[(GRADES.indexOf(g) + 1) % GRADES.length])
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span>{CINEMA_GRADE_LABELS[photoGrade]}</span>
            </button>
            <button
              type="button"
              onClick={() => setStudioDepth((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg border font-medium ${
                studioDepth
                  ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                  : 'border-slate-200 dark:border-slate-700'
              }`}
              title="DSLR Shallow Depth-of-Field Bokeh"
            >
              Depth {studioDepth ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => setHdCrisp((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg border font-medium ${
                hdCrisp
                  ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700'
              }`}
              title="Photorealism HD Clarity & Contrast"
            >
              HD Crisp
            </button>
            <button
              type="button"
              onClick={() => setLensGlow((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg border font-medium ${
                lensGlow
                  ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                  : 'border-slate-200 dark:border-slate-700'
              }`}
            >
              Glow {lensGlow ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => setShowCaption((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg border font-medium ${
                showCaption
                  ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                  : 'border-slate-200 dark:border-slate-700'
              }`}
            >
              Title {showCaption ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {onConvertPhotoToVideo && (
              <button
                type="button"
                onClick={() => onConvertPhotoToVideo(viewPhoto.prompt)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-indigo-300 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-semibold"
              >
                <Film className="w-3.5 h-3.5" />
                <span>Video Banao</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleMakePhotoLink()}
              disabled={!renderedPhotoUrl || makingLink}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 font-semibold disabled:opacity-50"
              title="Is photo ka permanent share link banayein"
            >
              {makingLink ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Link2 className="w-3.5 h-3.5" />}
              <span>{generatedLinkUrl ? 'Copy Link' : 'Make Link'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSharePhoto()}
              disabled={!renderedPhotoUrl}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-medium disabled:opacity-50"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPhoto}
              disabled={!renderedPhotoUrl}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download PNG</span>
            </button>
            {onOpenStudio && (
              <button
                type="button"
                onClick={onOpenStudio}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-medium"
                title="Open full Photo & Video Studio"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>Studio</span>
              </button>
            )}
          </div>
        </div>

        {generatedLinkUrl && (
          <div className="rounded-lg bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-900/60 px-2.5 py-1.5 text-[11px] text-sky-800 dark:text-sky-200 flex items-center justify-between gap-2">
            <span className="truncate font-mono">{generatedLinkUrl}</span>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(generatedLinkUrl);
                setStatusNote('Link Copied!');
              }}
              className="shrink-0 font-semibold text-sky-600 dark:text-cyan-300 hover:underline"
            >
              Copy
            </button>
          </div>
        )}

        {/* AI Photo Remix Bar */}
        <div className="flex items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
          <input
            type="text"
            value={remixInput}
            onChange={(e) => setRemixInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleRemixPhoto();
              }
            }}
            placeholder="Isi photo ko edit/remix karein (jaise: 'Golden sunset light aur rain add karo')..."
            className="flex-1 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-[11px] text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-600"
          />
          <button
            type="button"
            onClick={() => void handleRemixPhoto()}
            disabled={!remixInput.trim() || isRemixingPhoto}
            className="h-8 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
          >
            {isRemixingPhoto ? <Loader2 className="w-3 h-3 animate-spin" /> : <Wand2 className="w-3 h-3" />}
            <span>Remix</span>
          </button>
        </div>
      </div>
    );
  }

  if (media.kind === 'video' && video) {
    const activeBytes = exportedVideoBlob?.size || serverFileBytes;
    const fileSizeMb = activeBytes
      ? `${(activeBytes / (1024 * 1024)).toFixed(2)} MB`
      : null;

    return (
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-3 shadow-sm">
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white truncate">
            <Video className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span className="truncate">{video.title}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {exportedVideoUrl && !isExporting && (
              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                {exportedMime.includes('mp4') ? 'MP4 Video File Ready' : 'Video File Ready'}{' '}
                {fileSizeMb ? `(${fileSizeMb})` : ''}
              </span>
            )}
            <span className="text-[11px] tabular-nums text-slate-500">
              {formatVideoDurationLabel(Math.round(elapsedSec))} / {formatVideoDurationLabel(Math.round(totalVideoSec))}
            </span>
          </div>
        </div>

        <div className="relative rounded-xl overflow-hidden bg-slate-950 border border-slate-800">
          {exportedVideoUrl && !showLiveCanvas && !isExporting ? (
            <video
              src={exportedVideoUrl}
              controls
              playsInline
              preload="metadata"
              onError={() => setShowLiveCanvas(true)}
              className="w-full max-h-[340px] object-contain mx-auto block bg-black"
            />
          ) : null}
          <canvas
            ref={videoCanvasRef}
            className={`w-full max-h-[340px] object-contain mx-auto ${
              exportedVideoUrl && !showLiveCanvas && !isExporting ? 'hidden' : 'block'
            }`}
          />
          {isExporting && (
            <div className="px-3 py-2 bg-slate-900/95 border-t border-slate-800 flex items-center justify-between gap-2 text-[11px] text-slate-200">
              <div className="inline-flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400" />
                <span>Generating Direct Video File... {exportPct}%</span>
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

        {exportError && (
          <div className="rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 px-2.5 py-1.5 text-xs text-red-700 dark:text-red-300">
            {exportError}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => void handlePlayToggle()}
              disabled={isExporting}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold disabled:opacity-50"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? 'Pause' : 'Play Video'}</span>
            </button>
            <button
              type="button"
              onClick={() => setIsMuted((m) => !m)}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <select
              value={videoGrade}
              onChange={(e) => {
                setVideoGrade(e.target.value as CinemaColorGrade);
                setShowLiveCanvas(true);
              }}
              aria-label="Inline video cinema grade"
              className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 text-[11px] font-medium text-slate-800 dark:text-slate-200"
            >
              {Object.entries(CINEMA_GRADE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <select
              value={videoTransition}
              onChange={(e) => {
                setVideoTransition(e.target.value as CinemaTransition);
                setShowLiveCanvas(true);
              }}
              aria-label="Inline video transition"
              className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 text-[11px] font-medium text-slate-800 dark:text-slate-200"
            >
              <option value="auto">Transition: Auto Mix</option>
              <option value="cross_zoom">Cross Zoom</option>
              <option value="slide_wipe">Slide Wipe</option>
              <option value="flash_cut">Flash Cut</option>
              <option value="iris_reveal">Iris Reveal</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {exportedVideoUrl && !isExporting && (
              <button
                type="button"
                onClick={() => void handleExportVideo({ autoSilent: true, forceRegenerate: true })}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-medium"
                title="Re-encode MP4 file with selected Cinema Grade"
              >
                <span>Re-render MP4</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleMakeVideoLink()}
              disabled={makingLink}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 font-semibold disabled:opacity-50"
              title="Is video ka permanent share link banayein"
            >
              {makingLink ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Link2 className="w-3.5 h-3.5" />}
              <span>{generatedLinkUrl ? 'Copy Link' : 'Make Link'}</span>
            </button>
            {(exportedVideoBlob || exportedVideoUrl) && (
              <button
                type="button"
                onClick={() => void handleShareVideo()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-medium"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleExportVideo()}
              disabled={isExporting}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-60"
            >
              {isExporting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Mastering {exportPct}%</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5" />
                  <span>{exportedVideoUrl ? `Download ${exportedMime.includes('mp4') ? 'MP4' : 'Video'}` : 'Download Video'}</span>
                </>
              )}
            </button>
            {onOpenStudio && (
              <button
                type="button"
                onClick={onOpenStudio}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-medium"
                title="Open full Photo & Video Studio"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>Studio</span>
              </button>
            )}
          </div>
        </div>

        {(generatedLinkUrl || statusNote) && (
          <div className="rounded-lg bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-900/60 px-2.5 py-1.5 text-[11px] text-sky-800 dark:text-sky-200 flex items-center justify-between gap-2">
            <span className="truncate font-mono">{generatedLinkUrl || statusNote}</span>
            {generatedLinkUrl && (
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(generatedLinkUrl);
                  setStatusNote('Link Copied!');
                }}
                className="shrink-0 font-semibold text-sky-600 dark:text-cyan-300 hover:underline"
              >
                Copy
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  return null;
};
