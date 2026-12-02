import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Film,
  Flame,
  Globe,
  Image as ImageIcon,
  Loader2,
  Megaphone,
  QrCode,
  Share2,
  Sparkles,
  Video,
  X,
} from 'lucide-react';
import promoBannerImg from '../assets/images/india_promo_banner_1795741673273.jpg';
import reelsPosterImg from '../assets/images/india_reels_poster_1795741673834.jpg';
import { resilientJsonFetch } from '../utils/resilientFetch';
import { recordStreakAction } from '../utils/superFeaturesStore';

const OFFICIAL_SHARED_URL = 'https://ais-pre-ddlfboh2gpzcx2mpo5gx2j-61431958947.asia-east1.run.app';

interface PromoteAppKitModalProps {
  open: boolean;
  onClose: () => void;
  onLaunchVideoAdStudio: (seedPrompt?: string) => void;
}

type PromoTab = 'posters' | 'campaigns' | 'video';

interface CreatorKitResponse {
  hooks?: string[];
  scriptBeats?: Array<{ time: string; line: string; visualTip: string }>;
  thumbnailTexts?: string[];
  caption?: string;
  hashtags?: string[];
}

export const PromoteAppKitModal: React.FC<PromoteAppKitModalProps> = ({
  open,
  onClose,
  onLaunchVideoAdStudio,
}) => {
  const [tab, setTab] = useState<PromoTab>('posters');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [bannerPngUrl, setBannerPngUrl] = useState<string>('');
  const [reelsPngUrl, setReelsPngUrl] = useState<string>('');
  const [audienceTopic, setAudienceTopic] = useState(
    'Bharat ka All-in-One AI Super App: Voice Call, Pro Mode, Dukaan Khatabook aur 45+ Tools'
  );
  const [aiPlatform, setAiPlatform] = useState<'Instagram Reels' | 'YouTube Shorts' | 'LinkedIn'>(
    'Instagram Reels'
  );
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiResult, setAiResult] = useState<CreatorKitResponse | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const shareUrl = useMemo(() => {
    if (typeof window === 'undefined') return OFFICIAL_SHARED_URL;
    const origin = window.location.origin;
    return origin.includes('localhost') || origin.includes('ais-dev-')
      ? OFFICIAL_SHARED_URL
      : origin;
  }, []);

  useEffect(() => {
    if (!open) return;
    let active = true;
    QRCode.toDataURL(shareUrl, {
      width: 320,
      margin: 1,
      color: { dark: '#020817', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, shareUrl]);

  // Composite real branded downloadable PNGs once base artworks + QR load
  useEffect(() => {
    if (!open || !qrDataUrl) return;
    let cancelled = false;

    const loadImg = (src: string) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
      });

    void (async () => {
      try {
        const [bannerBase, reelsBase, qrImg] = await Promise.all([
          loadImg(promoBannerImg),
          loadImg(reelsPosterImg),
          loadImg(qrDataUrl),
        ]);
        if (cancelled) return;

        // 1. Compose 16:9 YouTube / Banner Ad (1600x900)
        const c1 = document.createElement('canvas');
        c1.width = 1600;
        c1.height = 900;
        const g1 = c1.getContext('2d');
        if (g1) {
          g1.drawImage(bannerBase, 0, 0, 1600, 900);
          const shade1 = g1.createLinearGradient(0, 0, 1600, 0);
          shade1.addColorStop(0, 'rgba(2, 8, 23, 0.88)');
          shade1.addColorStop(0.5, 'rgba(2, 8, 23, 0.34)');
          shade1.addColorStop(1, 'rgba(2, 8, 23, 0.65)');
          g1.fillStyle = shade1;
          g1.fillRect(0, 0, 1600, 900);

          // Left editorial promo block
          g1.fillStyle = '#38BDF8';
          g1.font = '700 26px "Plus Jakarta Sans", sans-serif';
          g1.fillText('BHARAT KA APNA AI SUPER-APP', 80, 145);

          g1.fillStyle = '#FFFFFF';
          g1.font = '800 94px "Plus Jakarta Sans", sans-serif';
          g1.fillText('INDIA AI', 80, 250);

          g1.fillStyle = '#E2E8F0';
          g1.font = '600 34px "DM Sans", sans-serif';
          g1.fillText('Bolte Hi Kaam • Har Bhasha Mein', 80, 315);

          const pills = [
            'Live Voice Conversation',
            'Pro Hands-Free Mode',
            'Dukaan Khatabook & Bills',
            '45+ Daily Bharat Apps',
            'Works Offline 2G/3G',
          ];
          let py = 395;
          pills.forEach((p) => {
            g1.fillStyle = 'rgba(14, 165, 233, 0.22)';
            g1.beginPath();
            g1.roundRect(80, py - 34, 430, 48, 24);
            g1.fill();
            g1.strokeStyle = 'rgba(56, 189, 248, 0.55)';
            g1.lineWidth = 1.5;
            g1.stroke();
            g1.fillStyle = '#BAE6FD';
            g1.font = '600 22px "DM Sans", sans-serif';
            g1.fillText(`✦  ${p}`, 102, py - 2);
            py += 64;
          });

          // Bottom QR card on right
          g1.fillStyle = 'rgba(255,255,255,0.96)';
          g1.beginPath();
          g1.roundRect(1310, 610, 220, 240, 22);
          g1.fill();
          g1.drawImage(qrImg, 1330, 628, 180, 180);
          g1.fillStyle = '#020817';
          g1.font = '800 18px "Plus Jakarta Sans", sans-serif';
          g1.textAlign = 'center';
          g1.fillText('SCAN & TRY FREE', 1420, 834);
          g1.textAlign = 'left';

          g1.fillStyle = '#94A3B8';
          g1.font = '500 20px "JetBrains Mono", monospace';
          g1.fillText('Created by Daksh • Made in India', 80, 840);

          setBannerPngUrl(c1.toDataURL('image/png'));
        }

        // 2. Compose 9:16 Reels / WhatsApp Status Poster (1080x1920)
        const c2 = document.createElement('canvas');
        c2.width = 1080;
        c2.height = 1920;
        const g2 = c2.getContext('2d');
        if (g2) {
          g2.drawImage(reelsBase, 0, 0, 1080, 1920);
          const topShade = g2.createLinearGradient(0, 0, 0, 560);
          topShade.addColorStop(0, 'rgba(2, 8, 23, 0.92)');
          topShade.addColorStop(1, 'rgba(2, 8, 23, 0)');
          g2.fillStyle = topShade;
          g2.fillRect(0, 0, 1080, 560);

          const botShade = g2.createLinearGradient(0, 1340, 0, 1920);
          botShade.addColorStop(0, 'rgba(2, 8, 23, 0)');
          botShade.addColorStop(0.55, 'rgba(2, 8, 23, 0.88)');
          botShade.addColorStop(1, 'rgba(2, 8, 23, 0.96)');
          g2.fillStyle = botShade;
          g2.fillRect(0, 1340, 1080, 580);

          g2.textAlign = 'center';
          g2.fillStyle = '#38BDF8';
          g2.font = '700 28px "Plus Jakarta Sans", sans-serif';
          g2.fillText('INTRODUCING BHARAT’S NEXT-GEN AI', 540, 140);

          g2.fillStyle = '#FFFFFF';
          g2.font = '800 108px "Plus Jakarta Sans", sans-serif';
          g2.fillText('INDIA APP', 540, 260);

          g2.fillStyle = '#CBD5E1';
          g2.font = '600 34px "DM Sans", sans-serif';
          g2.fillText('Live Voice AI • Khatabook • 45+ Studios', 540, 326);

          // Bottom CTA card with QR
          g2.fillStyle = 'rgba(15, 23, 42, 0.88)';
          g2.beginPath();
          g2.roundRect(100, 1510, 880, 280, 34);
          g2.fill();
          g2.strokeStyle = 'rgba(56, 189, 248, 0.55)';
          g2.lineWidth = 2;
          g2.stroke();

          g2.fillStyle = '#FFFFFF';
          g2.beginPath();
          g2.roundRect(136, 1546, 208, 208, 22);
          g2.fill();
          g2.drawImage(qrImg, 148, 1558, 184, 184);

          g2.textAlign = 'left';
          g2.fillStyle = '#38BDF8';
          g2.font = '700 24px "Plus Jakarta Sans", sans-serif';
          g2.fillText('FREE ON PHONE, TABLET & PC', 382, 1595);

          g2.fillStyle = '#FFFFFF';
          g2.font = '800 44px "Plus Jakarta Sans", sans-serif';
          g2.fillText('Scan Karke Try Karein!', 382, 1656);

          g2.fillStyle = '#94A3B8';
          g2.font = '500 26px "DM Sans", sans-serif';
          g2.fillText('Hinglish, Hindi, Bhojpuri, Marathi, Tamil+', 382, 1710);
          g2.fillText('Made in India • By Daksh', 382, 1752);

          setReelsPngUrl(c2.toDataURL('image/png'));
        }
      } catch {
        // Fallback: raw artworks remain visible
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, qrDataUrl]);

  if (!open) return null;

  const copyText = (key: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedKey(key);
    recordStreakAction('ambassador', false);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleNativeShare = async () => {
    const shareText = `Bhai, ek kamal ka made-in-India AI Super App dekho — INDIA!\n\nIsme Live Voice Call, Bolne se chalne wala Pro Mode, Dukaan Khatabook, Smart Reminders, 3x AI Compare aur 45+ daily Bharat tools sab ek hi jagah hain!\n\nAbhi free try karo: ${shareUrl}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'INDIA — Bharat Ka Apna AI Super-App',
          text: shareText,
          url: shareUrl,
        });
        recordStreakAction('ambassador', true);
        return;
      } catch {
        // User cancelled or unsupported file/url; fall back to copy
      }
    }
    copyText('native-share', shareText);
  };

  const campaigns = [
    {
      id: 'whatsapp',
      channel: 'WhatsApp Groups & Family Status',
      badge: 'High Viral Reach',
      text: `🇮🇳 *INDIA AI Super-App aa gaya hai!* 🚀\n\nAb har kaam hoga sirf bolkar — apni Bhasha (Hinglish, Hindi, Bhojpuri, Marathi, Tamil, Punjabi) mein:\n✅ Live Voice Call AI & Voice Notes\n✅ Dukaan Khatabook (Udhaar/Jama hisaab)\n✅ Smart Reminders + Offline Engine\n✅ Photo/Video Studio & 45+ Daily Tools\n\nBilkul FREE try karein aur status par share karein 👇\n${shareUrl}`,
    },
    {
      id: 'reels',
      channel: 'Instagram Reels / YouTube Shorts Script (30s)',
      badge: 'Reels Hook + Caption',
      text: `🎬 HOOK (0–3s): "Kya aapke paas bhi alag-alag 10 apps hain? Khatabook, Reminders, AI Chat, PDF tool — aaj sab delete kar do!"\n\n🎥 BODY (3–22s): "Ye hai INDIA Super-App! Iske Pro India Mode me bas bolo 'Ramesh ke naam 500 udhaar likho' ya '10 minute baad chai ka reminder lagao' — aur ye khud kar deta hai! Plus Live Voice Call, 3x AI Compare aur 45+ Bharat tools!"\n\n📲 CTA (22–30s): "Link bio/description mein hai — abhi try karo aur comment me 'INDIA' likho!"\n\nLink: ${shareUrl}\n#INDIAApp #MakeInIndia #IndianAI #TechIndia #ReelsIndia`,
    },
    {
      id: 'twitter',
      channel: 'X (Twitter) & LinkedIn Launch Post',
      badge: 'Tech Community',
      text: `Built INDIA — an all-in-one voice-first AI super-app crafted for Bharat 🇮🇳✨\n\n• Natural Live Voice Conversation & hands-free Pro India Mode\n• Instant actions: voice-to-Khatabook, reminders, notes & 45+ daily utilities\n• Hinglish, Hindi, Bhojpuri, Marathi, Tamil, Bengali & English\n• Works smoothly even on low-network/offline mode\n\nTry the live app right here: ${shareUrl}\n\nFeedback & shares mean the world! 🙏 #BuildInPublic #AI #IndiaTech`,
    },
  ];

  const generateFreshAiCampaign = async () => {
    if (!audienceTopic.trim() || aiGenerating) return;
    setAiGenerating(true);
    setAiError(null);
    try {
      const data = await resilientJsonFetch<CreatorKitResponse & { error?: string }>(
        '/api/features/creator-kit',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topic: `Promote my app "INDIA — Bharat's AI Super App" (${shareUrl}) focusing on: ${audienceTopic.trim()}`,
            platform: aiPlatform,
            language: 'hinglish',
          }),
        },
        0,
        20000
      );
      if (!data || (!data.caption && !data.hooks?.length)) {
        throw new Error(data?.error || 'Could not generate ad campaign right now.');
      }
      setAiResult(data);
      recordStreakAction('creator_kit');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Ad campaign generate nahi ho paaya.');
    } finally {
      setAiGenerating(false);
    }
  };

  const whatsappShareHref = `https://wa.me/?text=${encodeURIComponent(campaigns[0].text)}`;
  const xShareHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(campaigns[2].text)}`;

  return (
    <div className="fixed inset-0 z-[90] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-4xl max-h-[94vh] rounded-3xl border border-cyan-500/30 bg-[#050E24] text-white shadow-[0_24px_80px_rgba(2,132,199,0.35)] flex flex-col overflow-hidden">
        {/* Top Modal Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-sky-400/20 bg-[#071535]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center shadow-[0_0_20px_rgba(34,211,238,0.45)] shrink-0">
              <Megaphone className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold tracking-tight truncate">
                Ad &amp; Viral Growth Kit · INDIA App ko Famous Karein
              </h2>
              <p className="text-xs text-sky-200/75 truncate">
                HD Ad Posters, Official Commercial Video, QR Code &amp; Viral Share Campaigns
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 transition-colors"
            aria-label="Close Promote Kit"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Shareable App Link + Instant Share Strip */}
        <div className="px-4 sm:px-6 py-3 bg-[#091A42] border-b border-sky-400/15 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Globe className="w-4 h-4 text-cyan-400 shrink-0" />
            <span className="text-xs font-mono text-cyan-200 truncate">{shareUrl}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => copyText('app-url', shareUrl)}
              className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/40 bg-cyan-500/15 hover:bg-cyan-500/25 px-3 py-1.5 text-xs font-semibold text-cyan-200"
            >
              {copiedKey === 'app-url' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'app-url' ? 'Link Copied!' : 'Copy App Link'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleNativeShare()}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-cyan-500 to-blue-600 hover:opacity-95 px-3.5 py-1.5 text-xs font-semibold text-white shadow-[0_0_16px_rgba(14,165,233,0.45)]"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share Now</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-4 sm:px-6 pt-3 flex items-center gap-2 border-b border-sky-400/15">
          {[
            { id: 'posters' as PromoTab, label: 'HD Ad Posters & QR', icon: ImageIcon },
            { id: 'video' as PromoTab, label: 'Official Video Ad', icon: Film },
            { id: 'campaigns' as PromoTab, label: 'Viral Posts & AI Ads', icon: Flame },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
                  active
                    ? 'border-cyan-400 text-cyan-300'
                    : 'border-transparent text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {tab === 'posters' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* 16:9 Landscape Banner */}
              <div className="lg:col-span-7 rounded-2xl border border-sky-400/25 bg-[#0A183A] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-white">16:9 Social &amp; YouTube Banner Ad</div>
                    <div className="text-[11px] text-sky-200/70">
                      Link preview (og:image), YouTube Thumbnail, aur Website Promo ke liye ready
                    </div>
                  </div>
                  <a
                    href={bannerPngUrl || promoBannerImg}
                    download="india-ad-banner-16x9.png"
                    onClick={() => recordStreakAction('ambassador', false)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 px-3 py-2 text-xs font-semibold text-white shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PNG</span>
                  </a>
                </div>
                <div className="overflow-hidden rounded-xl border border-cyan-400/25 bg-black">
                  <img
                    src={bannerPngUrl || promoBannerImg}
                    alt="INDIA AI Official 16:9 Promotional Ad Banner"
                    referrerPolicy="no-referrer"
                    className="w-full h-auto object-cover"
                  />
                </div>
              </div>

              {/* 9:16 Vertical Reels / WhatsApp Status Poster */}
              <div className="lg:col-span-5 rounded-2xl border border-sky-400/25 bg-[#0A183A] p-4 space-y-3 flex flex-col">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-white">9:16 Reels &amp; Status Poster</div>
                    <div className="text-[11px] text-sky-200/70">
                      WhatsApp Status, Instagram Story &amp; Shop Standee QR ke liye
                    </div>
                  </div>
                  <a
                    href={reelsPngUrl || reelsPosterImg}
                    download="india-reels-poster-9x16.png"
                    onClick={() => recordStreakAction('ambassador', false)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 px-3 py-2 text-xs font-semibold text-white shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PNG</span>
                  </a>
                </div>
                <div className="overflow-hidden rounded-xl border border-cyan-400/25 bg-black mx-auto max-w-[260px]">
                  <img
                    src={reelsPngUrl || reelsPosterImg}
                    alt="INDIA AI Official 9:16 Reels Promotional Poster"
                    referrerPolicy="no-referrer"
                    className="w-full h-auto object-cover"
                  />
                </div>
                {qrDataUrl && (
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-sky-400/15">
                    <span className="text-xs text-sky-200/80 inline-flex items-center gap-1.5">
                      <QrCode className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Direct App QR Code</span>
                    </span>
                    <a
                      href={qrDataUrl}
                      download="india-app-qr.png"
                      className="text-xs font-semibold text-cyan-300 hover:underline"
                    >
                      Save QR Only
                    </a>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'video' && (
            <div className="rounded-2xl border border-sky-400/25 bg-[#0A183A] p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <Video className="w-5 h-5 text-cyan-400" />
                    <span>Official INDIA AI Commercial Ad (5-Scene HD Video + Voiceover)</span>
                  </h3>
                  <p className="text-xs text-sky-200/75 mt-1">
                    Hinglish, Hindi, Bhojpuri aur English mein synced studio voiceover + background music ke saath MP4/WebM export karein.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onLaunchVideoAdStudio(
                      'INDIA — Bharat ka apna all-in-one AI Super App: Live Voice Conversation, Pro India hands-free mode, Dukaan Khatabook aur 45+ free tools'
                    );
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-cyan-500 hover:opacity-95 px-5 py-3 text-xs sm:text-sm font-bold text-white shadow-[0_0_24px_rgba(14,165,233,0.45)] shrink-0"
                >
                  <Film className="w-4 h-4" />
                  <span>Open Video Ad Studio &amp; Export MP4</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5">
                {[
                  { scene: 'Scene 1', title: 'Har Sawal Ka Jawab', desc: 'INDIA Super-App cosmic intro' },
                  { scene: 'Scene 2', title: 'Live Voice + Pro Mode', desc: 'Bolte hi search & action' },
                  { scene: 'Scene 3', title: 'Dukaan Khatabook & Bills', desc: 'Udhaar/Jama voice se likhein' },
                  { scene: 'Scene 4', title: 'Offline & 2G/3G Fast', desc: 'Gaon se sheher tak ready' },
                  { scene: 'Scene 5', title: 'Scan & Try INDIA', desc: 'Free on Mobile, Tab & PC' },
                ].map((s) => (
                  <div
                    key={s.scene}
                    className="rounded-xl border border-sky-400/20 bg-[#06112C] p-3 space-y-1"
                  >
                    <div className="text-[10px] font-bold text-cyan-400 uppercase">{s.scene}</div>
                    <div className="text-xs font-semibold text-white">{s.title}</div>
                    <div className="text-[11px] text-slate-300">{s.desc}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'campaigns' && (
            <div className="space-y-5">
              {/* Ready-to-post viral templates */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                {campaigns.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-2xl border border-sky-400/25 bg-[#0A183A] p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white">{c.channel}</span>
                        <span className="text-[10px] font-semibold text-cyan-300 bg-cyan-500/15 px-2 py-0.5 rounded-full">
                          {c.badge}
                        </span>
                      </div>
                      <pre className="whitespace-pre-wrap font-sans text-[11px] leading-relaxed text-slate-200 bg-[#050D22] rounded-xl p-3 border border-sky-400/15 max-h-56 overflow-y-auto">
                        {c.text}
                      </pre>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => copyText(c.id, c.text)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-400/35 bg-white/5 hover:bg-white/10 py-2 text-xs font-semibold text-white"
                      >
                        {copiedKey === c.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedKey === c.id ? 'Copied!' : 'Copy Text'}</span>
                      </button>
                      {c.id === 'whatsapp' && (
                        <a
                          href={whatsappShareHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => recordStreakAction('ambassador', true)}
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3 py-2 text-xs font-semibold text-white"
                        >
                          <span>WhatsApp</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {c.id === 'twitter' && (
                        <a
                          href={xShareHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => recordStreakAction('ambassador', true)}
                          className="inline-flex items-center gap-1 rounded-xl bg-sky-600 hover:bg-sky-700 px-3 py-2 text-xs font-semibold text-white"
                        >
                          <span>Post X</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Custom AI Campaign Generator */}
              <div className="rounded-2xl border border-cyan-400/30 bg-[#0A183A] p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-cyan-400" />
                  <h4 className="text-sm font-bold text-white">
                    Custom Audience Ke Liye AI Se Naya Viral Ad Likhwao
                  </h4>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    value={audienceTopic}
                    onChange={(e) => setAudienceTopic(e.target.value)}
                    placeholder="Target audience likhein (e.g. College Students, Dukaan Owners, Farmers...)"
                    className="flex-1 h-10 rounded-xl border border-sky-400/30 bg-[#050D22] px-3 text-xs text-white placeholder:text-slate-400"
                  />
                  <select
                    value={aiPlatform}
                    onChange={(e) => setAiPlatform(e.target.value as typeof aiPlatform)}
                    className="h-10 rounded-xl border border-sky-400/30 bg-[#050D22] px-3 text-xs text-white"
                  >
                    <option value="Instagram Reels">Instagram Reels</option>
                    <option value="YouTube Shorts">YouTube Shorts</option>
                    <option value="LinkedIn">LinkedIn</option>
                  </select>
                  <button
                    type="button"
                    disabled={aiGenerating}
                    onClick={() => void generateFreshAiCampaign()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-4 h-10 text-xs font-bold text-white shrink-0"
                  >
                    {aiGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    <span>{aiGenerating ? 'Generating...' : 'Generate Fresh Ad'}</span>
                  </button>
                </div>

                {aiError && <p className="text-xs text-red-400">{aiError}</p>}

                {aiResult && (
                  <div className="rounded-xl border border-sky-400/20 bg-[#050D22] p-3.5 space-y-2 text-xs">
                    {aiResult.hooks && aiResult.hooks.length > 0 && (
                      <div>
                        <span className="font-bold text-cyan-300">Viral Hook: </span>
                        <span className="text-slate-100">{aiResult.hooks[0]}</span>
                      </div>
                    )}
                    {aiResult.caption && (
                      <div className="text-slate-200 whitespace-pre-wrap">{aiResult.caption}</div>
                    )}
                    {aiResult.hashtags && aiResult.hashtags.length > 0 && (
                      <div className="text-cyan-300 font-medium">{aiResult.hashtags.join(' ')}</div>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        copyText(
                          'ai-ad',
                          `${aiResult.hooks?.[0] ? `${aiResult.hooks[0]}\n\n` : ''}${aiResult.caption || ''}\n\nTry INDIA App: ${shareUrl}\n${(aiResult.hashtags || []).join(' ')}`
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 px-3 py-1.5 text-[11px] font-semibold text-white"
                    >
                      {copiedKey === 'ai-ad' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedKey === 'ai-ad' ? 'Copied!' : 'Copy Generated Ad'}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
