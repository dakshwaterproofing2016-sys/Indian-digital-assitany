import React, { useEffect, useRef, useState } from 'react';
import { Calendar, Check, Copy, Download, Share2, Sparkles } from 'lucide-react';

interface CardTheme {
  id: string;
  label: string;
  bgTop: string;
  bgBottom: string;
  accent: string;
  defaultWish: Record<string, string>;
}

const CARD_THEMES: CardTheme[] = [
  {
    id: 'diwali',
    label: 'Diwali / Deepawali',
    bgTop: '#240b36',
    bgBottom: '#c31432',
    accent: '#fbbf24',
    defaultWish: {
      hinglish: 'Aapko aur aapke poore parivaar ko Deepawali ki hardik shubhkamnayein! Ghar mein sukh, shanti aur samriddhi bani rahe.',
      hi: 'आपको और आपके पूरे परिवार को दीपावली की हार्दिक शुभकामनाएं! माँ लक्ष्मी की कृपा सदैव बनी रहे।',
      bhojpuri: 'Rauwa aur rauwa ke poora parivaar ke Deepawali ke gadh-gadh badhai! Sukh-samriddhi sada banal rahe.',
      en: 'Wishing you and your family a radiant Diwali filled with light, joy, and prosperity!',
    },
  },
  {
    id: 'chhath',
    label: 'Chhath Puja',
    bgTop: '#0f2027',
    bgBottom: '#b45309',
    accent: '#fde047',
    defaultWish: {
      hinglish: 'Chhath Maiya ki kripa se aapke parivaar mein sukh, swasthya aur khushiyan sada bani rahein. Jai Chhathi Maiya!',
      hi: 'छठ महापर्व की हार्दिक शुभकामनाएं! सूर्य देव और छठी मैया आपकी सभी मनोकामनाएं पूर्ण करें।',
      bhojpuri: 'Chhath Mahaparv ke hardik shubhkamnayein! Chhathi Maiya ke kripa se ghar mein anand aur barkat rahe.',
      en: 'Warm wishes on the auspicious occasion of Chhath Puja. May Lord Surya bless you with health and peace.',
    },
  },
  {
    id: 'holi',
    label: 'Holi Rangotsav',
    bgTop: '#3b0764',
    bgBottom: '#db2777',
    accent: '#38bdf8',
    defaultWish: {
      hinglish: 'Rangon ke is tyohar par aapki zindagi khushiyon, pyaar aur nayi umang se bhar jaye. Happy Holi!',
      hi: 'रंगों के पावन पर्व होली की अनंत शुभकामनाएं! आपका जीवन खुशियों के रंगों से सजा रहे।',
      bhojpuri: 'Holi ke dher saara badhaiya! Rang-gulaal jaisan khushi rauwa ke zindagi mein sada barse.',
      en: 'May your life bloom with vibrant colors of happiness, peace, and success. Happy Holi!',
    },
  },
  {
    id: 'birthday',
    label: 'Janmdin / Birthday',
    bgTop: '#0c1b47',
    bgBottom: '#1d4ed8',
    accent: '#f59e0b',
    defaultWish: {
      hinglish: 'Janmdin ki dher saari shubhkamnayein! Naya saal aapke liye sehat, tarakki aur khushiyan lekar aaye.',
      hi: 'जन्मदिन की हार्दिक बधाई! ईश्वर आपको दीर्घायु, उत्तम स्वास्थ्य और अपार सफलता प्रदान करे।',
      bhojpuri: 'Janmdin ke dher saara badhai! Bhagwan kare rauwa hamesha muskurat rahi aur khoob aage badhi.',
      en: 'Wishing you a wonderful birthday full of joy, good health, and great achievements ahead!',
    },
  },
  {
    id: 'anniversary',
    label: 'Wedding Anniversary',
    bgTop: '#4a044e',
    bgBottom: '#9d174d',
    accent: '#fde047',
    defaultWish: {
      hinglish: 'Shadi ki saalgirah ki dheron badhaiyan! Aap dono ka saath aur pyaar hamesha aise hi chamakta rahe.',
      hi: 'विवाह वर्षगांठ की हार्दिक शुभकामनाएं! आपका दांपत्य जीवन सुख, प्रेम और विश्वास से परिपूर्ण रहे।',
      bhojpuri: 'Saalgirah ke dher saara shubhkamnayein! Rauwa dono jodi sada khush aur saath rahi.',
      en: 'Happy Anniversary! Wishing you both a lifetime of love, laughter, and cherished togetherness.',
    },
  },
  {
    id: 'rakhi',
    label: 'Raksha Bandhan',
    bgTop: '#311042',
    bgBottom: '#b91c1c',
    accent: '#fcd34d',
    defaultWish: {
      hinglish: 'Raksha Bandhan ke paavan parv par bhai-behen ke pyaar aur vishwas ki dher saari shubhkamnayein!',
      hi: 'रक्षाबंधन के पावन पर्व की हार्दिक शुभकामनाएं! भाई-बहन का यह स्नेह बंधन सदैव अटूट रहे।',
      bhojpuri: 'Rakhi ke paavan tyohar ke dher badhai! Bhai-bahin ke pyaar hamesha atoot rahe.',
      en: 'Happy Raksha Bandhan! Celebrating the unbreakable bond of love, care, and protection.',
    },
  },
  {
    id: 'eid',
    label: 'Eid Mubarak',
    bgTop: '#064e3b',
    bgBottom: '#047857',
    accent: '#fde047',
    defaultWish: {
      hinglish: 'Eid Mubarak! Yeh pyara tyohar aapke ghar mein aman, khushiyan aur barkat lekar aaye.',
      hi: 'ईद मुबारक! यह पावन पर्व आपके जीवन में सुख, शांति, समृद्धि और खुशियां लेकर आए।',
      bhojpuri: 'Eid Mubarak! Khuda kare rauwa sab ke ghar mein aman, khushi aur barkat bani rahe.',
      en: 'Eid Mubarak! May this joyous day bring peace, prosperity, and endless blessings to your home.',
    },
  },
  {
    id: 'sankranti',
    label: 'Makar Sankranti / New Year',
    bgTop: '#082f49',
    bgBottom: '#ea580c',
    accent: '#fef08a',
    defaultWish: {
      hinglish: 'Makar Sankranti aur Naye Saal ki hardik shubhkamnayein! Til-gud ki mithaas aapki zindagi mein khushiyan laye.',
      hi: 'मकर संक्रांति और नववर्ष की हार्दिक शुभकामनाएं! सूर्य देव आपके जीवन में नई ऊर्जा और सफलता लाएं।',
      bhojpuri: 'Khichdi aur Naya Saal ke dher badhai! Suruj dev ke kripa se ghar mein ujala aur barkat rahi.',
      en: 'Warm wishes for Makar Sankranti and a bright New Year full of warmth, harvest, and happiness!',
    },
  },
];

const UPCOMING_FESTIVALS = [
  { name: 'Chhath Mahaparv (Kartik)', note: 'Surya Arghya & Parivar Ekta' },
  { name: 'Makar Sankranti / Lohri / Pongal', note: '14–15 Jan · Til-Gud & Fasal Parv' },
  { name: 'Maha Shivratri & Holika Dahan', note: 'Phalgun Purnima · Rangotsav' },
  { name: 'Chaitra Navratri & Gudi Padwa', note: 'Vikram Samvat Nav Varsh Aarambh' },
];

export const PanchangCardsView: React.FC = () => {
  const [selectedThemeId, setSelectedThemeId] = useState('diwali');
  const [cardLang, setCardLang] = useState<'hinglish' | 'hi' | 'bhojpuri' | 'en'>('hinglish');
  const [toName, setToName] = useState('Priya Parivaar');
  const [fromName, setFromName] = useState('Aapka Parivaar');
  const [customWish, setCustomWish] = useState('');
  const [copied, setCopied] = useState(false);
  const [sharedMsg, setSharedMsg] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeTheme = CARD_THEMES.find((t) => t.id === selectedThemeId) || CARD_THEMES[0];
  const wishText = customWish.trim() || activeTheme.defaultWish[cardLang];

  // Dynamic calendar & Vikram Samvat helper
  const now = new Date();
  const vikramYear = now.getFullYear() + 57;
  const weekdays = ['Ravivar (Sunday)', 'Somvar (Monday)', 'Mangalvar (Tuesday)', 'Budhvar (Wednesday)', 'Guruvar (Thursday)', 'Shukravar (Friday)', 'Shanivar (Saturday)'];
  const choghadiyaTips = ['Amrit (10:30–12:00)', 'Shubh (13:30–15:00)', 'Labh (16:30–18:00)'];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;

    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, activeTheme.bgTop);
    grad.addColorStop(1, activeTheme.bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Decorative Mandala Rings
    ctx.save();
    ctx.strokeStyle = `${activeTheme.accent}44`;
    ctx.lineWidth = 2;
    for (let r = 80; r <= 320; r += 48) {
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Ornate Gold Frame
    ctx.strokeStyle = activeTheme.accent;
    ctx.lineWidth = 5;
    ctx.strokeRect(22, 22, W - 44, H - 44);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(32, 32, W - 64, H - 64);

    // Top badge
    ctx.textAlign = 'center';
    ctx.fillStyle = activeTheme.accent;
    ctx.font = '700 20px Inter, system-ui, sans-serif';
    ctx.fillText(`SHUBH ${activeTheme.label.toUpperCase()}`, W / 2, 92);

    // Recipient greeting
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 38px Inter, system-ui, sans-serif';
    ctx.fillText(`Namaste ${toName || 'Mitron'}!`, W / 2, 165);

    // Wrapped wish message
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '500 24px Inter, system-ui, sans-serif';
    const words = wishText.split(/\s+/);
    let line = '';
    let y = 235;
    for (let i = 0; i < words.length; i++) {
      const test = line ? `${line} ${words[i]}` : words[i];
      if (ctx.measureText(test).width > W - 150 && line) {
        ctx.fillText(line, W / 2, y);
        line = words[i];
        y += 36;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, W / 2, y);

    // Diya / Lotus decorative glow at bottom center
    ctx.fillStyle = activeTheme.accent;
    ctx.beginPath();
    ctx.arc(W / 2, H - 125, 16, 0, Math.PI * 2);
    ctx.fill();

    // Sender signature
    ctx.fillStyle = activeTheme.accent;
    ctx.font = '700 22px Inter, system-ui, sans-serif';
    ctx.fillText(`— ${fromName || 'INDIA Family'}`, W / 2, H - 72);
  }, [activeTheme, fromName, toName, wishText]);

  const handleDownloadCard = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeTheme.id}-greeting-card.png`;
    a.click();
  };

  const handleShareCard = async () => {
    const shareText = `Namaste ${toName || 'Mitron'}!\n\n${wishText}\n— ${fromName || 'Aapka Parivaar'}`;
    try {
      const canvas = canvasRef.current;
      if (canvas && navigator.share) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), 'image/png')
        );
        if (blob) {
          const file = new File([blob], `${activeTheme.id}-greeting-card.png`, { type: 'image/png' });
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: activeTheme.label,
              text: shareText,
              files: [file],
            });
            setSharedMsg(true);
            window.setTimeout(() => setSharedMsg(false), 1800);
            return;
          }
        }
        await navigator.share({ title: activeTheme.label, text: shareText });
        setSharedMsg(true);
        window.setTimeout(() => setSharedMsg(false), 1800);
        return;
      }
      await navigator.clipboard.writeText(shareText);
      setSharedMsg(true);
      window.setTimeout(() => setSharedMsg(false), 1800);
    } catch {
      try {
        await navigator.clipboard.writeText(shareText);
        setSharedMsg(true);
        window.setTimeout(() => setSharedMsg(false), 1800);
      } catch {
        // ignore
      }
    }
  };

  return (
    <div className="space-y-5">
      {/* Aaj Ka Panchang */}
      <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800/80 bg-white/90 dark:bg-[#0D1528]/82 p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <Calendar className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              Desi Panchang &amp; Tyohar Calendar
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {weekdays[now.getDay()]} · {now.toLocaleDateString('en-IN')} · Vikram Samvat {vikramYear}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
            <div className="text-slate-500">Shubh Choghadiya Windows</div>
            <div className="font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
              {choghadiyaTips[0]}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
            <div className="text-slate-500">Labh / Afternoon Muhurat</div>
            <div className="font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
              {choghadiyaTips[1]}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
            <div className="text-slate-500">Sandhya Shubh Samay</div>
            <div className="font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
              {choghadiyaTips[2]}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {UPCOMING_FESTIVALS.map((f) => (
            <div
              key={f.name}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs flex items-center justify-between gap-2"
            >
              <span className="font-semibold text-slate-900 dark:text-white">{f.name}</span>
              <span className="text-slate-500 dark:text-slate-400">{f.note}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Custom Card Studio */}
      <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800/80 bg-white/90 dark:bg-[#0D1528]/82 p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
          <Sparkles className="w-4 h-4 text-amber-500" />
          <span>Custom Festival Greeting Card Studio (Download PNG)</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <select
            value={selectedThemeId}
            onChange={(e) => setSelectedThemeId(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs font-medium text-slate-900 dark:text-white"
          >
            {CARD_THEMES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
          <select
            value={cardLang}
            onChange={(e) => setCardLang(e.target.value as 'hinglish' | 'hi' | 'bhojpuri' | 'en')}
            className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs font-medium text-slate-900 dark:text-white"
          >
            <option value="hinglish">Hinglish</option>
            <option value="hi">Hindi (हिन्दी)</option>
            <option value="bhojpuri">Bhojpuri (भोजपुरी)</option>
            <option value="en">English</option>
          </select>
          <input
            type="text"
            value={toName}
            onChange={(e) => setToName(e.target.value)}
            placeholder="To (e.g. Mummy-Papa)"
            className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
          />
          <input
            type="text"
            value={fromName}
            onChange={(e) => setFromName(e.target.value)}
            placeholder="From (Your Name)"
            className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
          />
        </div>

        <input
          type="text"
          value={customWish}
          onChange={(e) => setCustomWish(e.target.value)}
          placeholder="Optional: Apna khud ka sandesh likhein (khali chhodein toh auto wish aayega)..."
          className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
        />

        <div className="flex flex-col items-center gap-3">
          <canvas
            ref={canvasRef}
            width={900}
            height={520}
            className="w-full max-w-2xl rounded-2xl border border-slate-300 dark:border-slate-700 shadow-lg"
          />

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDownloadCard}
              className="h-10 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              <span>Download Card (PNG)</span>
            </button>
            <button
              type="button"
              onClick={handleShareCard}
              className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              {sharedMsg ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
              <span>{sharedMsg ? 'Ready to Share!' : 'Share Greeting Card'}</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(`${wishText}\n— ${fromName}`);
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1600);
                } catch {
                  // ignore
                }
              }}
              className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Wish Copied' : 'Copy Wish Text'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
