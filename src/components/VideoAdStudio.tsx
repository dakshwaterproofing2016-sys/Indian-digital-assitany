import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Building2,
  Camera,
  Download,
  Film,
  ImagePlus,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import indiaLogo from '../assets/images/india_app_logo_1794727269228.jpg';
import promoBannerImg from '../assets/images/india_promo_banner_1795741673273.jpg';
import reelsPosterImg from '../assets/images/india_reels_poster_1795741673834.jpg';
import { VoicePreset } from '../types/aether';
import { resilientJsonFetch } from '../utils/resilientFetch';
import {
  CINEMA_GRADE_LABELS,
  CinemaColorGrade,
  CinemaTransition,
  drawAtmosphericVfx,
  drawAudioWaveformBars,
  drawDynamicSceneTransition,
  drawOpticalOverlay,
  MusicMood,
  startCinematicMusicBed,
} from '../utils/cinemaRenderer';

interface AdScene {
  badge: string;
  headline: string;
  subline: string;
  durationSec: number;
  accent: string;
  visualQuery?: string;
}

interface AdPreset {
  label: string;
  dialect: string;
  brandName: string;
  tagline: string;
  brandColorHex: string;
  ctaText: string;
  voiceoverFull: string;
  scenes: AdScene[];
}

interface AdChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

const AD_PRESETS: Record<string, AdPreset> = {
  hinglish: {
    label: 'Hinglish (Desi Dost)',
    dialect: 'hinglish',
    brandName: 'INDIA',
    tagline: 'INDIA · Smart. Fast. Made for Bharat.',
    brandColorHex: '#2563EB',
    ctaText: 'Install & Try INDIA Now',
    voiceoverFull:
      'Namaste dosto! Pesh hai INDIA — aapka apna super AI dost. Chahe IRCTC rail ya LPG gas booking karani ho, gaon mein bina internet math aur directory dekhni ho, ya Bhojpuri Marathi Tamil mein baat karni ho — INDIA har kadam par aapke saath hai!',
    scenes: [
      {
        badge: 'INDIA SUPER-APP',
        headline: 'Har Sawal Ka Jawab, Palak Jhapakte!',
        subline: 'Intelligent Network Digital Indian Assistance',
        durationSec: 4,
        accent: '#2563EB',
        visualQuery: 'new delhi modern skyline night lights',
      },
      {
        badge: 'SMART ACTION AGENT',
        headline: 'Bolte Hi Kaam — Rail, LPG & Forms',
        subline: 'IRCTC route planning, gas refill & DigiLocker helper',
        durationSec: 5,
        accent: '#059669',
        visualQuery: 'indian railways express train station',
      },
      {
        badge: '2G/3G & OFFLINE ENGINE',
        headline: 'Bina Internet Bhi Chale Rocket Fast!',
        subline: 'Gaon se sheher tak — unit solver, directory & study offline',
        durationSec: 5,
        accent: '#D97706',
        visualQuery: 'indian village agriculture green field',
      },
      {
        badge: 'APNA DOST VOICE',
        headline: 'Bhojpuri, Marathi, Tamil, Punjabi Mein Baat',
        subline: 'Bilkul apne dost jaisa apnapan aur desi andaaz',
        durationSec: 5,
        accent: '#7C3AED',
        visualQuery: 'indian friends smiling smartphone cafe',
      },
      {
        badge: 'TRY INDIA TODAY',
        headline: 'Smart. Fast. Made for Bharat.',
        subline: 'Install karein aur doston ke saath share karein',
        durationSec: 4,
        accent: '#2563EB',
        visualQuery: 'india gate new delhi evening lighting',
      },
    ],
  },
  hi: {
    label: 'Hindi (हिन्दी)',
    dialect: 'hi',
    brandName: 'INDIA',
    tagline: 'INDIA · स्मार्ट भारत का अपना साथी',
    brandColorHex: '#2563EB',
    ctaText: 'आज ही INDIA शुरू करें',
    voiceoverFull:
      'नमस्ते! मिलिए INDIA से — भारत का तेज़ और स्मार्ट डिजिटल साथी। अपने शहर के बाज़ार, मंडी भाव और ट्रैफिक की लाइव जानकारी पाएं, बिना इंटरनेट भी पढ़ाई और हिसाब करें, और अपनी भाषा में दोस्त की तरह बात करें।',
    scenes: [
      {
        badge: 'INDIA सुपर-ऐप',
        headline: 'हर सवाल का जवाब, सेकंडों में!',
        subline: 'स्मार्ट, तेज़ और आपका भरोसेमंद डिजिटल साथी',
        durationSec: 4,
        accent: '#2563EB',
        visualQuery: 'new delhi modern skyline night lights',
      },
      {
        badge: 'स्मार्ट एजेंट',
        headline: 'गैस बुकिंग, रेल प्लान और फॉर्म एक क्लिक में',
        subline: 'IRCTC यात्रा और सरकारी फॉर्म गाइड तुरंत तैयार',
        durationSec: 5,
        accent: '#059669',
        visualQuery: 'indian railways express train station',
      },
      {
        badge: 'ऑफलाइन और 2G इंजन',
        headline: 'कम नेटवर्क या बिना इंटरनेट भी चले',
        subline: 'गांव हो या शहर — गणित, अनुवाद और लोकल डायरेक्टरी हर वक्त',
        durationSec: 5,
        accent: '#D97706',
        visualQuery: 'indian farmer agriculture tractor field',
      },
      {
        badge: 'अपनी बोली, अपनी आवाज़',
        headline: 'भोजपुरी, मराठी, तमिल, पंजाबी में बात करें',
        subline: 'बिल्कुल अपने दोस्त जैसा अपनापन',
        durationSec: 5,
        accent: '#7C3AED',
        visualQuery: 'indian family happy smartphone home',
      },
      {
        badge: 'INDIA अभी शुरू करें',
        headline: 'स्मार्ट भारत का अपना साथी',
        subline: 'इंस्टॉल करें और परिवार के साथ शेयर करें',
        durationSec: 4,
        accent: '#2563EB',
        visualQuery: 'india gate new delhi evening lighting',
      },
    ],
  },
  bhojpuri: {
    label: 'Bhojpuri (भोजपुरी)',
    dialect: 'bhojpuri',
    brandName: 'INDIA',
    tagline: 'INDIA · भारत के हर घर का AI',
    brandColorHex: '#2563EB',
    ctaText: 'AAJ HI JUDEIN INDIA SE',
    voiceoverFull:
      'Pranam bhaiya! Pesh ba INDIA app — hamar desh ke sabse tez aur apna dost jaisan AI saathi. Apne shahar ke bazaar, mandi bhav aur traffic ke khabar turant paayi, bina internet ke hisaab-kitaab kari, aur Bhojpuri mein dil khol ke batiyai!',
    scenes: [
      {
        badge: 'INDIA — APNA SAATHI',
        headline: 'Har Sawal Ke Jawab Turant Paayi!',
        subline: 'Tez, smart aur ekdum apna desi andaaz',
        durationSec: 4,
        accent: '#2563EB',
        visualQuery: 'varanasi ghat india evening river',
      },
      {
        badge: 'GAON-SHAHAR LIVE KHABAR',
        headline: 'Bazaar, Mandi Bhav Aur Traffic Live',
        subline: 'Apne kshetra ke har bazaar aur event ke sahi jaankari',
        durationSec: 5,
        accent: '#059669',
        visualQuery: 'indian vegetable market colorful stall',
      },
      {
        badge: 'BINA INTERNET OFFLINE',
        headline: 'Network Kam Ho Ya Na Ho, Kaam Na Ruki!',
        subline: '2G/3G aur zero-internet mein hisaab aur padhai ready',
        durationSec: 5,
        accent: '#D97706',
        visualQuery: 'rural india road sunset countryside',
      },
      {
        badge: 'BHOJPURI VOICE DOST',
        headline: 'Bhojpuri, Maithili, Hindi Mein Seedha Baat',
        subline: 'Lagi jaise kono apne yaar se batiyawat bani',
        durationSec: 5,
        accent: '#7C3AED',
        visualQuery: 'indian friends laughing tea stall',
      },
      {
        badge: 'AAJ HI JUDEIN',
        headline: 'INDIA — Bharat Ke Har Ghar Ka AI',
        subline: 'Install kari aur sabke saath share kari',
        durationSec: 4,
        accent: '#2563EB',
        visualQuery: 'india gate new delhi evening lighting',
      },
    ],
  },
  en: {
    label: 'English',
    dialect: 'en',
    brandName: 'INDIA',
    tagline: 'INDIA · Smart. Fast. Unstoppable.',
    brandColorHex: '#2563EB',
    ctaText: 'Install & Try INDIA Now',
    voiceoverFull:
      'Meet INDIA — Intelligent Network Digital Indian Assistance. Plan IRCTC rail routes, LPG refills & citizen forms effortlessly. Solve math and search local directories even offline. Talk naturally in any regional Indian language!',
    scenes: [
      {
        badge: 'INDIA SUPER-APP',
        headline: 'Answers in Seconds, Built for Bharat',
        subline: 'Intelligent Network Digital Indian Assistance',
        durationSec: 4,
        accent: '#2563EB',
        visualQuery: 'mumbai skyline modern buildings twilight',
      },
      {
        badge: 'SMART ACTION AGENT',
        headline: 'Rail, LPG & Govt Forms in One Tap',
        subline: 'IRCTC journey helper, DigiLocker guide & instant reminders',
        durationSec: 5,
        accent: '#059669',
        visualQuery: 'indian railways express train station',
      },
      {
        badge: 'ULTRA-LOW BANDWIDTH',
        headline: 'Fast on 2G/3G & Works Offline',
        subline: 'Zero-internet math, unit converter & local directory',
        durationSec: 5,
        accent: '#D97706',
        visualQuery: 'indian rural landscape sunrise',
      },
      {
        badge: 'REGIONAL VOICE-TO-VOICE',
        headline: 'Speak in Your Dialect Like a Friend',
        subline: 'Bhojpuri, Marathi, Tamil, Punjabi, Hinglish & more',
        durationSec: 5,
        accent: '#7C3AED',
        visualQuery: 'young indian professionals collaborating office',
      },
      {
        badge: 'GET STARTED FREE',
        headline: 'Smart. Fast. Unstoppable.',
        subline: 'Install INDIA PWA & share with your circle',
        durationSec: 4,
        accent: '#2563EB',
        visualQuery: 'india gate new delhi evening lighting',
      },
    ],
  },
};

const QUICK_BRAND_EXAMPLES = [
  'Daksh Waterproofing — Chhat aur wall leakage ka 10 saal warranty solution, free checkup',
  'Apna Chai & Snacks — Patna ka sabse fresh kulhad chai aur samosa, 20% morning offer',
  'Sharma Electronics — Diwali Smart TV & AC Sale, 0% EMI aur same-day delivery',
  'Sankalp Coaching — Class 10, 12 & SSC Railway batch start, free demo class today',
];

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  startY: number,
  maxWidth: number,
  lineHeight: number
): number {
  const words = text.split(/\s+/);
  let line = '';
  let y = startY;
  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, y);
      line = words[i];
      y += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, y);
    y += lineHeight;
  }
  return y;
}

function getBrandInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'AD';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function getActiveVoiceoverSubtitle(voiceover: string, progress01: number): string {
  const words = voiceover.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  const chunkSize = 8;
  const chunks: string[] = [];
  for (let i = 0; i < words.length; i += chunkSize) {
    chunks.push(words.slice(i, i + chunkSize).join(' '));
  }
  const idx = Math.min(chunks.length - 1, Math.max(0, Math.floor(progress01 * chunks.length)));
  return chunks[idx];
}

interface VideoAdStudioProps {
  voice: VoicePreset;
  onError?: (msg: string | null) => void;
  initialPrompt?: string | null;
}

export const VideoAdStudio: React.FC<VideoAdStudioProps> = ({
  voice,
  onError,
  initialPrompt = null,
}) => {
  const [presetKey, setPresetKey] = useState<'hinglish' | 'hi' | 'bhojpuri' | 'en'>('hinglish');
  const [aspect, setAspect] = useState<'16:9' | '9:16'>('16:9');
  const [brandName, setBrandName] = useState(AD_PRESETS.hinglish.brandName);
  const [tagline, setTagline] = useState(AD_PRESETS.hinglish.tagline);
  const [brandColorHex, setBrandColorHex] = useState(AD_PRESETS.hinglish.brandColorHex);
  const [ctaText, setCtaText] = useState(AD_PRESETS.hinglish.ctaText);
  const [scenes, setScenes] = useState<AdScene[]>(AD_PRESETS.hinglish.scenes);
  const [voiceoverText, setVoiceoverText] = useState(AD_PRESETS.hinglish.voiceoverFull);

  const [chatInput, setChatInput] = useState('');
  const [chatHistory, setChatHistory] = useState<AdChatTurn[]>([
    {
      id: 'ad-welcome',
      role: 'assistant',
      text: 'Kisi bhi company, shop, ya product ka naam + detail chat mein likhein (jaise "Daksh Waterproofing - chhat leakage solution, 10 saal warranty"). Main turant us company ka realistic photo/video visuals + synced voiceover ad bana dunga!',
    },
  ]);
  const [generatingScript, setGeneratingScript] = useState(false);
  const [loadingVisuals, setLoadingVisuals] = useState(false);
  const [sceneThumbs, setSceneThumbs] = useState<(string | null)[]>([null, null, null, null, null]);
  const [sceneMediaKind, setSceneMediaKind] = useState<Array<'photo' | 'video' | null>>([
    null,
    null,
    null,
    null,
    null,
  ]);

  const [customLogoUrl, setCustomLogoUrl] = useState<string | null>(null);
  const [colorGrade, setColorGrade] = useState<CinemaColorGrade>('cinema_teal');
  const [transitionMode, setTransitionMode] = useState<CinemaTransition>('auto');
  const [musicMood, setMusicMood] = useState<MusicMood>('uplift');
  const [editingSceneIdx, setEditingSceneIdx] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exportingMp4, setExportingMp4] = useState(false);
  const [exportNote, setExportNote] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [mp4DownloadUrl, setMp4DownloadUrl] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const logoImgRef = useRef<HTMLImageElement | null>(null);
  const customLogoImgRef = useRef<HTMLImageElement | null>(null);
  const logoFileRef = useRef<HTMLInputElement | null>(null);
  const sceneMediaFileRef = useRef<HTMLInputElement | null>(null);
  const perScenePhotoRef = useRef<HTMLInputElement | null>(null);
  const perSceneUploadIdxRef = useRef<number>(0);
  const sceneImgsRef = useRef<Record<number, HTMLImageElement>>({});
  const sceneVideosRef = useRef<Record<number, HTMLVideoElement>>({});
  const sceneDataUrlsRef = useRef<Record<number, string>>({});
  const objectUrlsRef = useRef<string[]>([]);
  const visualFetchTokenRef = useRef(0);

  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const pausedAtRef = useRef<number>(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const ttsAudioBufferRef = useRef<AudioBuffer | null>(null);
  const activeVoiceSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const bgGainRef = useRef<GainNode | null>(null);
  const bgTimersRef = useRef<number[]>([]);
  const musicHandleRef = useRef<{ stop: () => void; duck: (speaking: boolean) => void } | null>(null);
  const seededPromptRef = useRef<string | null>(null);

  const totalDuration = scenes.reduce((acc, s) => acc + Math.max(2, s.durationSec), 0);

  const drawFrameRef = useRef<(t: number) => void>(() => {});

  const fetchRealisticSceneVisuals = useCallback(async (targetScenes: AdScene[]) => {
    const queries = targetScenes.slice(0, 5).map((s) => s.visualQuery || s.headline || s.badge);
    const token = ++visualFetchTokenRef.current;
    setLoadingVisuals(true);

    try {
      const resp = await resilientJsonFetch<{ photos?: (string | null)[] }>(
        '/api/ad/scene-photos',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ queries }),
        },
        0,
        15000
      );

      if (token !== visualFetchTokenRef.current) return;
      const photos = Array.isArray(resp.photos) ? resp.photos : [];

      photos.forEach((dataUrl, idx) => {
        if (!dataUrl || sceneVideosRef.current[idx] || sceneDataUrlsRef.current[idx]) return;
        const img = new Image();
        img.onload = () => {
          if (token !== visualFetchTokenRef.current) return;
          sceneImgsRef.current[idx] = img;
          setSceneThumbs((prev) => {
            const next = [...prev];
            next[idx] = dataUrl;
            return next;
          });
          setSceneMediaKind((prev) => {
            const next = [...prev];
            next[idx] = 'photo';
            return next;
          });
          drawFrameRef.current(pausedAtRef.current);
        };
        img.src = dataUrl;
      });
    } catch {
      // keep gradient fallback if photo fetch unavailable
    } finally {
      if (token === visualFetchTokenRef.current) {
        setLoadingVisuals(false);
      }
    }
  }, []);

  useEffect(() => {
    const img = new Image();
    img.src = indiaLogo;
    img.onload = () => {
      logoImgRef.current = img;
    };
  }, []);

  useEffect(() => {
    // Seed hero commercial artwork immediately for Scene 1 & Final CTA Scene of INDIA's Official Ad
    const preloadArt = (idx: number, src: string) => {
      const img = new Image();
      img.onload = () => {
        if (sceneImgsRef.current[idx]) return;
        sceneImgsRef.current[idx] = img;
        sceneDataUrlsRef.current[idx] = src;
        setSceneThumbs((prev) => {
          const next = [...prev];
          if (!next[idx]) next[idx] = src;
          return next;
        });
        setSceneMediaKind((prev) => {
          const next = [...prev];
          if (!next[idx]) next[idx] = 'photo';
          return next;
        });
        drawFrameRef.current(pausedAtRef.current);
      };
      img.src = src;
    };
    preloadArt(0, promoBannerImg);
    preloadArt(4, reelsPosterImg);
    void fetchRealisticSceneVisuals(AD_PRESETS.hinglish.scenes);
  }, [fetchRealisticSceneVisuals]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      bgTimersRef.current.forEach((id) => window.clearInterval(id));
      musicHandleRef.current?.stop();
      try {
        activeVoiceSourceRef.current?.stop();
      } catch {
        // ignore
      }
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close();
      }
      objectUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
      if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    };
  }, [downloadUrl]);

  const drawBrandMark = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      x: number,
      y: number,
      size: number,
      radius: number,
      accent: string
    ) => {
      const customImg = customLogoImgRef.current;
      const isIndia = /^india$/i.test(brandName.trim()) && !customImg;
      const activeImg = customImg || (isIndia ? logoImgRef.current : null);

      if (activeImg) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x, y, size, size, radius);
        ctx.clip();
        ctx.drawImage(activeImg, x, y, size, size);
        ctx.restore();
        return;
      }

      const g = ctx.createLinearGradient(x, y, x + size, y + size);
      g.addColorStop(0, brandColorHex || accent);
      g.addColorStop(1, '#0F172A');
      ctx.save();
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(x, y, size, size, radius);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = Math.max(2, size * 0.04);
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${Math.round(size * 0.42)}px Inter, system-ui, sans-serif`;
      ctx.fillText(getBrandInitials(brandName), x + size / 2, y + size / 2 + 1);
      ctx.restore();
    },
    [brandColorHex, brandName]
  );

  const drawFrameAt = useCallback(
    (timeSec: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const W = canvas.width;
      const H = canvas.height;
      const isPortrait = aspect === '9:16';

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
      const sceneProg = Math.min(1, sceneElapsed / sceneDur);
      const fadeIn = Math.min(1, sceneElapsed / 0.48);
      const activeAccent = scene.accent || brandColorHex || '#2563EB';

      // Base dark frame
      const grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, '#070B14');
      grad.addColorStop(0.55, '#0F172A');
      grad.addColorStop(1, '#09111E');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // Helper to resolve media element for scene index
      const getSceneMedia = (idx: number): HTMLImageElement | HTMLVideoElement | null => {
        const vid = sceneVideosRef.current[idx];
        if (vid && vid.readyState >= 2) return vid;
        const img = sceneImgsRef.current[idx];
        if (img && img.complete && img.naturalWidth > 0) return img;
        return null;
      };

      const currMedia = getSceneMedia(sceneIdx);
      const prevMedia = sceneIdx > 0 ? getSceneMedia(sceneIdx - 1) : null;

      // Subtle Ken Burns zoom & slow cinematic pan per scene
      const dirX = sceneIdx % 2 === 0 ? 1 : -1;
      const dirY = sceneIdx % 3 === 0 ? -0.45 : 0.45;
      const currZoom = 1.03 + sceneProg * 0.14;
      const currPanX = dirX * (sceneProg - 0.5);
      const currPanY = dirY * (sceneProg - 0.5);

      const drewRealisticMedia = drawDynamicSceneTransition(
        ctx,
        W,
        H,
        prevMedia,
        currMedia,
        sceneElapsed,
        sceneIdx,
        currZoom,
        currPanX,
        currPanY,
        transitionMode,
        colorGrade,
        activeAccent
      );

      if (!drewRealisticMedia) {
        // Fallback luminous motion grid while photo loads or offline
        const glowX = W * (0.25 + 0.5 * Math.sin(timeSec * 0.45));
        const glowY = H * (0.3 + 0.25 * Math.cos(timeSec * 0.35));
        const rad = ctx.createRadialGradient(glowX, glowY, 10, glowX, glowY, Math.max(W, H) * 0.58);
        rad.addColorStop(0, `${activeAccent}66`);
        rad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rad;
        ctx.fillRect(0, 0, W, H);
      }

      drawAtmosphericVfx(
        ctx,
        W,
        H,
        timeSec,
        sceneIdx % 2 === 0 ? 'sunbeams' : 'bokeh',
        activeAccent
      );

      drawOpticalOverlay(ctx, W, H, {
        vignette: true,
        lensFlare: true,
        anamorphic: true,
        letterbox: aspect === '16:9',
        accent: activeAccent,
        timeSec,
      });

      // Cinematic scrim: keeps upper realistic footage bright & vivid while lower text is ultra-readable
      const scrim = ctx.createLinearGradient(0, 0, 0, H);
      scrim.addColorStop(0, drewRealisticMedia ? 'rgba(4, 8, 20, 0.58)' : 'rgba(4, 8, 20, 0.25)');
      scrim.addColorStop(0.28, drewRealisticMedia ? 'rgba(4, 8, 20, 0.08)' : 'rgba(4, 8, 20, 0.08)');
      scrim.addColorStop(0.54, drewRealisticMedia ? 'rgba(4, 8, 20, 0.46)' : 'rgba(4, 8, 20, 0.28)');
      scrim.addColorStop(1, 'rgba(4, 8, 20, 0.94)');
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, W, H);

      // Glowing top progress timeline bar
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(0, 0, W, 6);
      ctx.shadowColor = activeAccent;
      ctx.shadowBlur = 10;
      ctx.fillStyle = activeAccent;
      ctx.fillRect(0, 0, W * Math.min(1, timeSec / Math.max(1, totalDuration)), 6);
      ctx.restore();

      // Top brand watermark corner
      const pad = isPortrait ? 36 : 56;
      drawBrandMark(ctx, pad, 28, 44, 11, activeAccent);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${isPortrait ? 20 : 23}px Inter, system-ui, sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.65)';
      ctx.shadowBlur = 8;
      ctx.fillText(brandName.slice(0, 26), pad + 56, 50);

      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(241, 245, 249, 0.92)';
      ctx.font = `600 ${isPortrait ? 13 : 14}px Inter, system-ui, sans-serif`;
      ctx.fillText(`SCENE ${sceneIdx + 1}/${scenes.length}`, W - pad, 50);
      ctx.shadowBlur = 0;

      // Centerpiece/Lower Commercial Motion Typography
      ctx.save();
      ctx.globalAlpha = fadeIn;
      const slideOffset = (1 - Math.min(1, sceneElapsed / 0.45)) * 22;
      const contentMaxW = W - pad * 2;
      const lowerAnchorY = isPortrait ? H * 0.62 : H * 0.59;

      // Scene badge pill with crisp tint
      ctx.textAlign = 'center';
      const badgeText = scene.badge.toUpperCase().slice(0, 28);
      ctx.font = `700 ${isPortrait ? 15 : 16}px Inter, system-ui, sans-serif`;
      const badgeW = Math.min(contentMaxW, ctx.measureText(badgeText).width + 32);
      ctx.fillStyle = activeAccent;
      ctx.beginPath();
      ctx.roundRect(W / 2 - badgeW / 2, lowerAnchorY - 46 + slideOffset, badgeW, 30, 999);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(badgeText, W / 2, lowerAnchorY - 31 + slideOffset);

      // Headline
      ctx.shadowColor = 'rgba(0,0,0,0.75)';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#FFFFFF';
      const titleFontSize = isPortrait ? 36 : 46;
      ctx.font = `800 ${titleFontSize}px Inter, system-ui, sans-serif`;
      const afterTitleY = wrapCanvasText(
        ctx,
        scene.headline,
        W / 2,
        lowerAnchorY + 12 + slideOffset,
        contentMaxW,
        titleFontSize * 1.14
      );

      // Subline
      ctx.fillStyle = '#E2E8F0';
      const subFontSize = isPortrait ? 20 : 22;
      ctx.font = `500 ${subFontSize}px Inter, system-ui, sans-serif`;
      const afterSubY = wrapCanvasText(
        ctx,
        scene.subline,
        W / 2,
        afterTitleY + 6,
        contentMaxW * 0.92,
        subFontSize * 1.28
      );
      ctx.shadowBlur = 0;

      // Final scene animated CTA button
      if (sceneIdx === scenes.length - 1) {
        const btnW = isPortrait ? 340 : 390;
        const btnH = 48;
        const by = Math.min(H - 120, afterSubY + 14);
        const pulse = 1 + Math.sin(sceneProg * Math.PI * 4) * 0.025;
        ctx.save();
        ctx.translate(W / 2, by + btnH / 2);
        ctx.scale(pulse, pulse);
        ctx.fillStyle = brandColorHex || activeAccent;
        ctx.beginPath();
        ctx.roundRect(-btnW / 2, -btnH / 2, btnW, btnH, 14);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `700 18px Inter, system-ui, sans-serif`;
        ctx.fillText(ctaText.slice(0, 32), 0, 1);
        ctx.restore();
      }
      ctx.restore();

      // Live Synced Voiceover Subtitle Strip at bottom
      const activeSub = getActiveVoiceoverSubtitle(
        voiceoverText,
        Math.min(0.999, timeSec / Math.max(1, totalDuration))
      );
      if (activeSub) {
        ctx.save();
        ctx.font = `600 ${isPortrait ? 16 : 18}px Inter, system-ui, sans-serif`;
        const subMetrics = ctx.measureText(activeSub);
        const pillW = Math.min(W - pad * 1.4, subMetrics.width + 36);
        const pillY = H - (isPortrait ? 86 : 74);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.68)';
        ctx.beginPath();
        ctx.roundRect(W / 2 - pillW / 2, pillY, pillW, 34, 10);
        ctx.fill();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#F8FAFC';
        ctx.fillText(activeSub, W / 2, pillY + 17, W - pad * 2);
        ctx.restore();
      }

      // Bottom tagline bar + live waveform
      drawAudioWaveformBars(
        ctx,
        pad,
        H - (isPortrait ? 44 : 32),
        timeSec,
        activeAccent,
        isPlaying || exporting
      );
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(203, 213, 225, 0.88)';
      ctx.font = `500 ${isPortrait ? 13 : 14}px Inter, system-ui, sans-serif`;
      ctx.fillText(tagline.slice(0, 64), W / 2, H - 22);
    },
    [
      aspect,
      brandColorHex,
      brandName,
      colorGrade,
      ctaText,
      drawBrandMark,
      exporting,
      isPlaying,
      scenes,
      tagline,
      totalDuration,
      transitionMode,
      voiceoverText,
    ]
  );

  useEffect(() => {
    drawFrameRef.current = drawFrameAt;
  }, [drawFrameAt]);

  useEffect(() => {
    if (!isPlaying) {
      drawFrameAt(elapsedSec);
    }
  }, [
    aspect,
    brandColorHex,
    brandName,
    colorGrade,
    ctaText,
    drawFrameAt,
    elapsedSec,
    isPlaying,
    scenes,
    tagline,
    transitionMode,
    customLogoUrl,
    sceneThumbs,
  ]);

  const stopAudioAndVideos = useCallback(() => {
    bgTimersRef.current.forEach((id) => window.clearInterval(id));
    bgTimersRef.current = [];
    musicHandleRef.current?.stop();
    musicHandleRef.current = null;
    try {
      activeVoiceSourceRef.current?.stop();
    } catch {
      // ignore
    }
    activeVoiceSourceRef.current = null;
    Object.values(sceneVideosRef.current).forEach((v) => {
      try {
        v.pause();
      } catch {
        // ignore
      }
    });
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }, []);

  const syncVideosForTime = useCallback(
    (timeSec: number, shouldPlay: boolean) => {
      let acc = 0;
      let activeIdx = 0;
      let localSec = 0;
      for (let i = 0; i < scenes.length; i++) {
        const d = Math.max(2, scenes[i].durationSec);
        if (timeSec <= acc + d || i === scenes.length - 1) {
          activeIdx = i;
          localSec = Math.max(0, timeSec - acc);
          break;
        }
        acc += d;
      }

      Object.entries(sceneVideosRef.current).forEach(([k, v]) => {
        const idx = Number(k);
        if (idx === activeIdx && shouldPlay) {
          if (v.paused) {
            if (Math.abs(v.currentTime - localSec) > 0.6 && v.duration) {
              v.currentTime = localSec % v.duration;
            }
            void v.play().catch(() => {});
          }
        } else if (!v.paused) {
          v.pause();
        }
      });
    },
    [scenes]
  );

  const prepareAudioAndPlay = async (destinationNode?: MediaStreamAudioDestinationNode | null) => {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new AudioCtx();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const masterGain = ctx.createGain();
    masterGain.gain.value = isMuted && !destinationNode ? 0 : 0.9;
    if (!isMuted || !destinationNode) {
      masterGain.connect(ctx.destination);
    }
    if (destinationNode) {
      masterGain.connect(destinationNode);
    }
    bgGainRef.current = masterGain;

    let gotServerTts = false;
    if (!ttsAudioBufferRef.current && voiceoverText.trim()) {
      try {
        const res = await resilientJsonFetch<{ audioBase64: string; mimeType: string }>(
          '/api/tts',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: voiceoverText,
              voiceName: voice,
              language: AD_PRESETS[presetKey]?.dialect || 'hinglish',
              dialectTone: 'dost',
            }),
          },
          0,
          15000
        );
        if (res.audioBase64) {
          const bin = atob(res.audioBase64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          ttsAudioBufferRef.current = await ctx.decodeAudioData(bytes.buffer.slice(0));
          gotServerTts = true;
        }
      } catch {
        // Device Speech fallback below
      }
    } else if (ttsAudioBufferRef.current) {
      gotServerTts = true;
    }

    if (musicMood !== 'none') {
      musicHandleRef.current?.stop();
      const musicGain = ctx.createGain();
      musicGain.gain.value = 0.6;
      musicGain.connect(masterGain);
      musicHandleRef.current = startCinematicMusicBed(ctx, musicGain, musicMood);
    }

    if (ttsAudioBufferRef.current) {
      const voiceSrc = ctx.createBufferSource();
      voiceSrc.buffer = ttsAudioBufferRef.current;
      const voiceGain = ctx.createGain();
      voiceGain.gain.value = 1.0;
      voiceSrc.connect(voiceGain);
      voiceGain.connect(masterGain);
      musicHandleRef.current?.duck(true);
      voiceSrc.onended = () => {
        musicHandleRef.current?.duck(false);
      };
      voiceSrc.start(ctx.currentTime + 0.15);
      activeVoiceSourceRef.current = voiceSrc;
    } else if (
      !gotServerTts &&
      !destinationNode &&
      !isMuted &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window
    ) {
      try {
        window.speechSynthesis.cancel();
        const utt = new SpeechSynthesisUtterance(voiceoverText);
        utt.rate = 1.0;
        window.speechSynthesis.speak(utt);
      } catch {
        // ignore
      }
    }

    return ctx;
  };

  const handleTogglePlay = async () => {
    if (isPlaying) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      stopAudioAndVideos();
      pausedAtRef.current = elapsedSec;
      setIsPlaying(false);
      return;
    }

    const startOffset = elapsedSec >= totalDuration - 0.1 ? 0 : pausedAtRef.current;
    setElapsedSec(startOffset);
    setIsPlaying(true);
    await prepareAudioAndPlay(null);
    startTimeRef.current = performance.now() - startOffset * 1000;

    const loop = (now: number) => {
      const sec = (now - startTimeRef.current) / 1000;
      if (sec >= totalDuration) {
        setElapsedSec(totalDuration);
        drawFrameAt(totalDuration);
        stopAudioAndVideos();
        pausedAtRef.current = 0;
        setIsPlaying(false);
        return;
      }
      syncVideosForTime(sec, true);
      setElapsedSec(sec);
      drawFrameAt(sec);
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
  };

  const handleExportVideo = async () => {
    const canvas = canvasRef.current;
    if (!canvas || exporting) return;
    if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
      onError?.('Video export requires Chrome, Edge, or Android WebView with MediaRecorder support.');
      return;
    }

    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    stopAudioAndVideos();
    setIsPlaying(false);
    setExporting(true);
    setExportNote(`Recording HD Video Ad for ${brandName}...`);
    onError?.(null);

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      const dest = ctx.createMediaStreamDestination();
      await prepareAudioAndPlay(dest);

      const canvasStream = canvas.captureStream(30);
      const combinedStream = new MediaStream([
        ...canvasStream.getVideoTracks(),
        ...dest.stream.getAudioTracks(),
      ]);

      const mimeType =
        ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find((t) =>
          MediaRecorder.isTypeSupported(t)
        ) || 'video/webm';

      const recorder = new MediaRecorder(combinedStream, {
        mimeType,
        videoBitsPerSecond: 2500000,
      });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: mimeType.split(';')[0] }));
        };
      });

      recorder.start(250);
      const recordStart = performance.now();

      await new Promise<void>((resolve) => {
        const tick = (now: number) => {
          const sec = (now - recordStart) / 1000;
          const clamped = Math.min(sec, totalDuration);
          syncVideosForTime(clamped, true);
          setElapsedSec(clamped);
          drawFrameAt(clamped);
          if (sec >= totalDuration) {
            resolve();
            return;
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      });

      stopAudioAndVideos();
      recorder.stop();
      const videoBlob = await donePromise;

      if (downloadUrl) URL.revokeObjectURL(downloadUrl);
      const url = URL.createObjectURL(videoBlob);
      setDownloadUrl(url);
      setExportNote(`Ready (${(videoBlob.size / (1024 * 1024)).toFixed(2)} MB WebM Video)`);

      const slug =
        brandName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '') || 'company';
      const a = document.createElement('a');
      a.href = url;
      a.download = `${slug}-ad-${presetKey}-${aspect.replace(':', 'x')}.webm`;
      a.click();
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Video export failed.');
      setExportNote(null);
    } finally {
      setExporting(false);
    }
  };

  const handleExportMp4 = async () => {
    if (exportingMp4 || exporting) return;
    setExportingMp4(true);
    setExportNote(`Rendering direct MP4 video for ${brandName}...`);
    onError?.(null);

    try {
      const adMotions = ['zoom_in', 'pan_right', 'crane_up', 'orbit_drift', 'zoom_out', 'pan_left'] as const;
      const mp4Scenes = scenes.slice(0, 6).map((sc, idx) => ({
        caption: `${sc.headline} — ${sc.subline}`,
        durationSec: Math.max(2, Math.min(8, Number(sc.durationSec) || 4)),
        visualQuery: sc.visualQuery || sc.headline,
        cameraMotion: adMotions[idx % adMotions.length],
        accent: sc.accent || brandColorHex,
        photoDataUrl: sceneDataUrlsRef.current[idx] || sceneThumbs[idx] || null,
      }));

      const mp4Res = await resilientJsonFetch<{
        mp4Url: string;
        sizeBytes: number;
      }>(
        '/api/media/render-mp4',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: brandName,
            aspectRatio: aspect,
            scenes: mp4Scenes,
            voiceoverText,
            voiceName: voice,
            language: AD_PRESETS[presetKey]?.dialect || 'hinglish',
            grade: colorGrade,
            transitionMode,
            musicMood,
            includeVoiceover: !isMuted,
            includeSubtitles: true,
          }),
        },
        0,
        45000
      );

      if (!mp4Res.mp4Url) {
        throw new Error('Could not render MP4 video file.');
      }

      setMp4DownloadUrl(mp4Res.mp4Url);
      const mb = mp4Res.sizeBytes ? (mp4Res.sizeBytes / (1024 * 1024)).toFixed(2) : 'HD';
      setExportNote(`MP4 Video Ready (${mb} MB Direct MP4)`);

      const slug =
        brandName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '') || 'company';
      const a = document.createElement('a');
      a.href = mp4Res.mp4Url;
      a.download = `${slug}-ad-${presetKey}.mp4`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'MP4 video export failed.');
      setExportNote(null);
    } finally {
      setExportingMp4(false);
    }
  };

  const handleSelectPreset = (key: 'hinglish' | 'hi' | 'bhojpuri' | 'en') => {
    if (isPlaying) void handleTogglePlay();
    setPresetKey(key);
    const p = AD_PRESETS[key];
    setBrandName(p.brandName);
    setTagline(p.tagline);
    setBrandColorHex(p.brandColorHex);
    setCtaText(p.ctaText);
    setScenes(p.scenes);
    setVoiceoverText(p.voiceoverFull);
    ttsAudioBufferRef.current = null;
    pausedAtRef.current = 0;
    setElapsedSec(0);
    sceneImgsRef.current = {};
    setSceneThumbs([null, null, null, null, null]);
    setSceneMediaKind([null, null, null, null, null]);
    void fetchRealisticSceneVisuals(p.scenes);
  };

  const handleGenerateCompanyAd = useCallback(
    async (promptToUse?: string) => {
      const brief = (promptToUse ?? chatInput).trim();
      if (!brief || generatingScript) return;

      if (isPlaying) {
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        stopAudioAndVideos();
        setIsPlaying(false);
      }

      setGeneratingScript(true);
      onError?.(null);
      setChatHistory((prev) => [
        ...prev,
        { id: `u-${Date.now()}`, role: 'user', text: brief },
      ]);
      if (!promptToUse) setChatInput('');

      const combinedContext =
        brandName && brandName !== 'INDIA' && !brief.toLowerCase().includes(brandName.toLowerCase())
          ? `Company: ${brandName}. Refinement / Instruction: ${brief}`
          : brief;

      try {
        const data = await resilientJsonFetch<{
          brandName?: string;
          tagline?: string;
          brandColorHex?: string;
          ctaText?: string;
          voiceoverFull?: string;
          scenes?: Array<{
            badge: string;
            headline: string;
            subline: string;
            durationSec: number;
            accent?: string;
            visualQuery?: string;
          }>;
        }>('/api/ad/script', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            dialect: presetKey,
            companyPrompt: combinedContext,
          }),
        });

        const nextBrand =
          data.brandName?.trim() || brief.split(/[,.\-:]/)[0].slice(0, 28) || 'Your Brand';
        const palette = [
          data.brandColorHex || '#2563EB',
          '#059669',
          '#D97706',
          '#7C3AED',
          data.brandColorHex || '#2563EB',
        ];

        setBrandName(nextBrand);
        if (data.tagline) setTagline(data.tagline);
        if (data.brandColorHex) setBrandColorHex(data.brandColorHex);
        if (data.ctaText) setCtaText(data.ctaText);

        let nextScenes: AdScene[] = scenes;
        if (Array.isArray(data.scenes) && data.scenes.length > 0) {
          nextScenes = data.scenes.slice(0, 5).map((s, idx) => ({
            badge: s.badge || `SCENE ${idx + 1}`,
            headline: s.headline || nextBrand,
            subline: s.subline || brief.slice(0, 60),
            durationSec: Math.min(7, Math.max(3, Number(s.durationSec) || 4)),
            accent: s.accent || palette[idx % palette.length],
            visualQuery: s.visualQuery || `${nextBrand} ${s.headline || 'business'}`.slice(0, 50),
          }));
          setScenes(nextScenes);
        }

        if (data.voiceoverFull) {
          setVoiceoverText(data.voiceoverFull);
          ttsAudioBufferRef.current = null;
        }
        pausedAtRef.current = 0;
        setElapsedSec(0);

        // Fetch realistic photos matching each scene
        sceneImgsRef.current = {};
        setSceneThumbs([null, null, null, null, null]);
        setSceneMediaKind((prev) => prev.map((k) => (k === 'video' ? 'video' : null)));
        void fetchRealisticSceneVisuals(nextScenes);

        setChatHistory((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: `"${nextBrand}" ke liye realistic photo scenes aur voiceover ke saath 5-scene HD Video Ad ready hai! Play dabakar synced voice + visuals dekhein, ya apni shop ke video clips/photos bhi upload karein.`,
          },
        ]);
      } catch (err) {
        onError?.(err instanceof Error ? err.message : 'Could not build company ad.');
      } finally {
        setGeneratingScript(false);
      }
    },
    [
      brandName,
      chatInput,
      fetchRealisticSceneVisuals,
      generatingScript,
      isPlaying,
      onError,
      presetKey,
      scenes,
      stopAudioAndVideos,
    ]
  );

  useEffect(() => {
    if (initialPrompt && initialPrompt.trim() && seededPromptRef.current !== initialPrompt) {
      seededPromptRef.current = initialPrompt;
      void handleGenerateCompanyAd(initialPrompt);
    }
  }, [initialPrompt, handleGenerateCompanyAd]);

  const handleUploadCustomLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.src = dataUrl;
      img.onload = () => {
        customLogoImgRef.current = img;
        setCustomLogoUrl(dataUrl);
      };
    };
    reader.readAsDataURL(file);
  };

  const handleUploadRealClipsOrPhotos = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 5);
    if (files.length === 0) return;

    files.forEach((file, idx) => {
      if (file.type.startsWith('video/')) {
        const blobUrl = URL.createObjectURL(file);
        objectUrlsRef.current.push(blobUrl);
        const video = document.createElement('video');
        video.src = blobUrl;
        video.muted = true;
        video.playsInline = true;
        video.loop = true;
        video.preload = 'auto';
        video.onloadeddata = () => {
          sceneVideosRef.current[idx] = video;
          setSceneMediaKind((prev) => {
            const next = [...prev];
            next[idx] = 'video';
            return next;
          });
          setSceneThumbs((prev) => {
            const next = [...prev];
            next[idx] = blobUrl;
            return next;
          });
          drawFrameRef.current(pausedAtRef.current);
        };
      } else if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = String(reader.result || '');
          const img = new Image();
          img.onload = () => {
            delete sceneVideosRef.current[idx];
            sceneImgsRef.current[idx] = img;
            sceneDataUrlsRef.current[idx] = dataUrl;
            setSceneMediaKind((prev) => {
              const next = [...prev];
              next[idx] = 'photo';
              return next;
            });
            setSceneThumbs((prev) => {
              const next = [...prev];
              next[idx] = dataUrl;
              return next;
            });
            drawFrameRef.current(pausedAtRef.current);
          };
          img.src = dataUrl;
        };
        reader.readAsDataURL(file);
      }
    });
    e.target.value = '';
  };

  const handlePerScenePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const idx = perSceneUploadIdxRef.current;
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        delete sceneVideosRef.current[idx];
        sceneImgsRef.current[idx] = img;
        sceneDataUrlsRef.current[idx] = dataUrl;
        setSceneMediaKind((prev) => {
          const next = [...prev];
          next[idx] = 'photo';
          return next;
        });
        setSceneThumbs((prev) => {
          const next = [...prev];
          next[idx] = dataUrl;
          return next;
        });
        drawFrameRef.current(pausedAtRef.current);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleAutofillBrandBrief = () => {
    try {
      const raw = window.localStorage.getItem('india_citizen_autofill_v1');
      if (!raw) return;
      const profile = JSON.parse(raw) as { fullName?: string; city?: string; mobile?: string };
      const parts = [
        profile.fullName ? `${profile.fullName} Services` : '',
        profile.city ? `Location: ${profile.city}` : '',
        profile.mobile ? `Call ${profile.mobile}` : '',
      ].filter(Boolean);
      if (parts.length > 0) {
        setChatInput(parts.join(' — '));
      }
    } catch {
      // ignore
    }
  };

  const loadedVisualCount = sceneThumbs.filter(Boolean).length;
  const canvasW = aspect === '16:9' ? 1280 : 720;
  const canvasH = aspect === '16:9' ? 720 : 1280;
  const slugName =
    brandName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'company';

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800/80 bg-white/90 dark:bg-[#0D1528]/82 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-blue-600/15 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Film className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                <span>AI Video Ad Studio</span>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-blue-600/15 text-blue-600 dark:text-blue-300">
                  {brandName}
                </span>
                <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  {loadingVisuals
                    ? 'Fetching realistic visual scenes...'
                    : `${loadedVisualCount}/${scenes.length} Realistic Visuals Ready`}
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Jo aap chat mein bolenge uske hisaab se realistic photo/video scenes + voiceover ke saath HD Video Ad banega!
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <input
              ref={sceneMediaFileRef}
              type="file"
              accept="image/*,video/*"
              multiple
              onChange={handleUploadRealClipsOrPhotos}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => sceneMediaFileRef.current?.click()}
              className="h-9 px-3 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-xs font-medium text-blue-700 dark:text-blue-300 inline-flex items-center gap-1.5 hover:bg-blue-100 dark:hover:bg-blue-900/40"
              title="Upload your own shop/product videos or photos"
            >
              <Video className="w-3.5 h-3.5" />
              <span>Add Real Clips / Photos</span>
            </button>

            <input
              ref={logoFileRef}
              type="file"
              accept="image/*"
              onChange={handleUploadCustomLogo}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => logoFileRef.current?.click()}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              <span>{customLogoUrl ? 'Change Logo' : 'Brand Logo'}</span>
            </button>

            <select
              value={presetKey}
              onChange={(e) =>
                handleSelectPreset(e.target.value as 'hinglish' | 'hi' | 'bhojpuri' | 'en')
              }
              aria-label="Ad language"
              className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-xs font-medium text-slate-900 dark:text-white"
            >
              {Object.entries(AD_PRESETS).map(([k, p]) => (
                <option key={k} value={k}>
                  {p.label}
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-950">
              {(['16:9', '9:16'] as const).map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => setAspect(ratio)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    aspect === ratio
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {ratio === '16:9' ? '16:9 Video' : '9:16 Reels'}
                </button>
              ))}
            </div>
          </div>

          {/* Cinema Mastering Bar */}
          <div className="w-full flex flex-wrap items-center gap-2 pt-1 text-xs">
            <select
              value={colorGrade}
              onChange={(e) => setColorGrade(e.target.value as CinemaColorGrade)}
              aria-label="Ad Color Grade"
              className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 font-medium text-slate-900 dark:text-white"
            >
              {Object.entries(CINEMA_GRADE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  Grade: {label}
                </option>
              ))}
            </select>

            <select
              value={transitionMode}
              onChange={(e) => setTransitionMode(e.target.value as CinemaTransition)}
              aria-label="Ad Scene Transition"
              className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 font-medium text-slate-900 dark:text-white"
            >
              <option value="auto">Transition: Dynamic Mix</option>
              <option value="cross_zoom">Transition: Cross Zoom</option>
              <option value="slide_wipe">Transition: Glowing Wipe</option>
              <option value="flash_cut">Transition: Flash Cut</option>
              <option value="iris_reveal">Transition: Iris Reveal</option>
            </select>

            <select
              value={musicMood}
              onChange={(e) => setMusicMood(e.target.value as MusicMood)}
              aria-label="Ad Background Music"
              className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 font-medium text-slate-900 dark:text-white"
            >
              <option value="uplift">Music: Uplifting Studio</option>
              <option value="energetic">Music: Energetic Commercial</option>
              <option value="ambient">Music: Deep Ambient</option>
              <option value="none">Music: Off</option>
            </select>
          </div>
        </div>

        {/* Chat-to-Ad Studio Generator */}
        <div className="rounded-xl border border-blue-200/80 dark:border-blue-900/60 bg-slate-50/90 dark:bg-slate-950/90 p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300">
              <Building2 className="w-3.5 h-3.5" />
              <span>Chat-to-Ad Generator (Kisi Bhi Company Ka Realistic Ad Banayein)</span>
            </div>
            <button
              type="button"
              onClick={handleAutofillBrandBrief}
              className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
            >
              <Sparkles className="w-3 h-3" />
              <span>Autofill Name &amp; Phone</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {QUICK_BRAND_EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => void handleGenerateCompanyAd(example)}
                disabled={generatingScript}
                className="text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] text-slate-700 dark:text-slate-300 hover:border-blue-500 transition-colors"
              >
                {example.split('—')[0].trim()}
              </button>
            ))}
          </div>

          <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
            {chatHistory.map((turn) => (
              <div
                key={turn.id}
                className={`rounded-lg px-3 py-2 text-xs ${
                  turn.role === 'user'
                    ? 'bg-blue-600 text-white ml-8'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 mr-8'
                }`}
              >
                {turn.text}
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleGenerateCompanyAd();
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Apni company/shop ka naam, offer & phone likhein (e.g. Daksh Waterproofing, 10yr warranty)..."
              className="flex-1 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs sm:text-sm text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={!chatInput.trim() || generatingScript}
              className="h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-50"
            >
              {generatingScript ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>{generatingScript ? 'Building Ad...' : 'Create Ad'}</span>
            </button>
          </form>
        </div>

        {/* Video Preview Stage */}
        <div className="flex flex-col items-center bg-slate-950 rounded-2xl p-3 sm:p-4 border border-slate-800">
          <canvas
            ref={canvasRef}
            width={canvasW}
            height={canvasH}
            className={`rounded-xl shadow-2xl bg-black ${
              aspect === '16:9' ? 'w-full max-w-3xl aspect-video' : 'w-full max-w-[320px] aspect-[9/16]'
            }`}
          />

          <div className="w-full max-w-3xl mt-4 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleTogglePlay()}
                disabled={exporting}
                className="h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{isPlaying ? 'Pause Ad' : 'Play Video Ad'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (isPlaying) void handleTogglePlay();
                  pausedAtRef.current = 0;
                  setElapsedSec(0);
                  drawFrameAt(0);
                }}
                disabled={exporting}
                className="h-10 w-10 rounded-xl border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 flex items-center justify-center"
                aria-label="Restart video"
                title="Restart"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = !isMuted;
                  setIsMuted(next);
                  if (bgGainRef.current) bgGainRef.current.gain.value = next ? 0 : 0.9;
                }}
                className="h-10 w-10 rounded-xl border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 flex items-center justify-center"
                aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
              >
                {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              <span className="text-xs text-slate-400 tabular-nums pl-1">
                {elapsedSec.toFixed(1)}s / {totalDuration}s
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleExportMp4()}
                disabled={exportingMp4 || exporting}
                className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {exportingMp4 ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                <span>{exportingMp4 ? 'Rendering MP4...' : 'Download Video (.mp4)'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleExportVideo()}
                disabled={exporting || exportingMp4}
                className="h-10 px-3.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                <span>{exporting ? 'Recording...' : '.webm'}</span>
              </button>
            </div>
          </div>

          {exportNote && (
            <div className="w-full max-w-3xl mt-2 flex items-center justify-between gap-2 flex-wrap text-xs text-emerald-400">
              <span>{exportNote}</span>
              <div className="flex items-center gap-3">
                {mp4DownloadUrl && (
                  <a
                    href={mp4DownloadUrl}
                    download={`${slugName}-ad-${presetKey}.mp4`}
                    className="underline hover:text-emerald-300"
                  >
                    Save MP4 again
                  </a>
                )}
                {downloadUrl && (
                  <a
                    href={downloadUrl}
                    download={`${slugName}-ad-${presetKey}.webm`}
                    className="underline hover:text-emerald-300"
                  >
                    Save WebM
                  </a>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Editable Script & Realistic Scene Visuals Storyboard */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/90 p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>Voiceover Script ({brandName})</span>
            </div>
            <button
              type="button"
              onClick={() => void fetchRealisticSceneVisuals(scenes)}
              disabled={loadingVisuals}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-50"
            >
              <Camera className="w-3 h-3" />
              <span>{loadingVisuals ? 'Refreshing Photos...' : 'Refresh Scene Photos'}</span>
            </button>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {voiceoverText}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 pt-1">
            {scenes.map((sc, i) => {
              const thumb = sceneThumbs[i];
              const kind = sceneMediaKind[i];
              const isEditing = editingSceneIdx === i;
              return (
                <div
                  key={`${sc.badge}-${i}`}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden text-[11px]"
                >
                  <div
                    className="h-16 bg-slate-900 relative overflow-hidden flex items-center justify-center cursor-pointer"
                    onClick={() => {
                      let startAt = 0;
                      for (let j = 0; j < i; j++) startAt += Math.max(2, scenes[j].durationSec);
                      pausedAtRef.current = startAt;
                      setElapsedSec(startAt);
                      drawFrameAt(startAt);
                    }}
                    title="Click to preview this scene"
                  >
                    {thumb && kind === 'video' ? (
                      <video src={thumb} muted className="w-full h-full object-cover" />
                    ) : thumb ? (
                      <img
                        src={thumb}
                        alt={sc.headline}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Loader2 className="w-4 h-4 text-slate-500 animate-spin" />
                    )}
                    <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-[9px] font-semibold text-white">
                      #{i + 1} {kind === 'video' ? 'CLIP' : 'PHOTO'}
                    </span>
                  </div>
                  <div className="p-2 space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <div className="font-bold truncate" style={{ color: sc.accent }}>
                        {sc.badge}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            perSceneUploadIdxRef.current = i;
                            perScenePhotoRef.current?.click();
                          }}
                          className="text-[10px] text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-0.5"
                          title={`Upload your own photo for Scene #${i + 1}`}
                        >
                          <ImagePlus className="w-2.5 h-2.5" />
                          <span>Photo</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingSceneIdx(isEditing ? null : i)}
                          className="text-[10px] text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          {isEditing ? 'Done' : 'Edit'}
                        </button>
                      </div>
                    </div>
                    {isEditing ? (
                      <div className="space-y-1">
                        <input
                          type="text"
                          value={sc.headline}
                          onChange={(e) => {
                            const val = e.target.value;
                            setScenes((prev) =>
                              prev.map((item, idx) => (idx === i ? { ...item, headline: val } : item))
                            );
                          }}
                          className="w-full rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-1.5 py-0.5 text-[11px] text-slate-900 dark:text-white"
                          aria-label={`Scene ${i + 1} headline`}
                        />
                        <input
                          type="text"
                          value={sc.subline}
                          onChange={(e) => {
                            const val = e.target.value;
                            setScenes((prev) =>
                              prev.map((item, idx) => (idx === i ? { ...item, subline: val } : item))
                            );
                          }}
                          className="w-full rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-1.5 py-0.5 text-[10px] text-slate-700 dark:text-slate-300"
                          aria-label={`Scene ${i + 1} subline`}
                        />
                      </div>
                    ) : (
                      <div className="font-semibold text-slate-900 dark:text-white line-clamp-1">
                        {sc.headline}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <input
            ref={perScenePhotoRef}
            type="file"
            accept="image/*"
            onChange={handlePerScenePhotoUpload}
            className="hidden"
          />
        </div>
      </div>
    </div>
  );
};
