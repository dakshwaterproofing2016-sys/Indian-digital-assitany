import React, { useEffect, useRef, useState } from 'react';
import {
  Baby,
  BookOpen,
  Download,
  Eraser,
  HelpCircle,
  Loader2,
  Lock,
  Palette,
  RotateCcw,
  Sparkles,
  Star,
  Table2,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { resilientJsonFetch } from '../../utils/resilientFetch';
import { readKidsState, recordStreakAction, saveKidsState } from '../../utils/superFeaturesStore';

interface KidsStory {
  id: string;
  title: string;
  tag: string;
  text: string;
  moral: string;
}

const DEFAULT_KIDS_STORIES: KidsStory[] = [
  {
    id: 'moon-rabbit',
    title: 'Chandrayaan aur Nanha Khargosh',
    tag: 'Space Adventure',
    text: 'Ek din ek chhota khargosh Chandrama par gaya. Wahan usne dekha ki Bharat ka Vikram Lander suraj ki roshni se bijli bana raha tha. Khargosh ne seekha ki mehnat aur vigyan se hum taaron tak bhi pahunch sakte hain!',
    moral: 'Seekh: Hamesha sawal poochho aur naya seekhne se mat daro.',
  },
  {
    id: 'honest-sparrow',
    title: 'Chidiya aur Sone ka Dana',
    tag: 'Moral Kahani',
    text: 'Ek nanhi chidiya ko baag me ek chamakta sone ka dana mila. Usne laalach nahi kiya aur use kisan ko lauta diya. Kisan khush hua aur uske parivar ke liye rozana taaza paani aur bajra rakhne laga.',
    moral: 'Seekh: Imaandari sabse bada khazana hai.',
  },
  {
    id: 'solar-team',
    title: 'Surya Parivar ke 8 Dost',
    tag: 'Science Fun',
    text: 'Suraj dada sabse bade hain aur unke chaaro taraf 8 grah ghoomte hain. Budh sabse tez bhaagta hai, Prithvi par paani aur ped hain, aur Shani ke paas khoobsurat chhalle hain!',
    moral: 'Seekh: Prakriti aur grahon ki raksha karna humara farz hai.',
  },
];

const KIDS_QUIZZES = [
  {
    q: 'Hamare Solar System ka sabse bada grah (planet) kaunsa hai?',
    options: ['Mars (Mangal)', 'Jupiter (Brihaspati)', 'Venus (Shukra)', 'Mercury'],
    answer: 1,
  },
  {
    q: 'Bharat ka rashtriya pakshi (National Bird) kaun hai?',
    options: ['Tota', 'Kabootar', 'Mor (Peacock)', 'Baaz'],
    answer: 2,
  },
  {
    q: 'Ped humein saans lene ke liye kaunsi gas dete hain?',
    options: ['Oxygen', 'Nitrogen', 'Smoke', 'Helium'],
    answer: 0,
  },
  {
    q: '12 + 15 kitna hota hai?',
    options: ['25', '27', '29', '26'],
    answer: 1,
  },
  {
    q: 'Indradhanush (Rainbow) me kitne rang hote hain?',
    options: ['5 rang', '6 rang', '7 rang', '9 rang'],
    answer: 2,
  },
  {
    q: 'Chandrayaan-3 Chand ke kis hisse par land hua tha?',
    options: ['North Pole', 'South Pole', 'Equator', 'Center'],
    answer: 1,
  },
  {
    q: '8 × 7 kitna hota hai?',
    options: ['54', '56', '64', '49'],
    answer: 1,
  },
  {
    q: 'Hamare Tirange ke beech me bane Chakra me kitni teeliyan (spokes) hain?',
    options: ['12', '18', '24', '32'],
    answer: 2,
  },
];

const BRUSH_COLORS = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899', '#0f172a'];

export const KidsSafeZoneView: React.FC = () => {
  const [kidsState, setKidsState] = useState(() => readKidsState());
  const [tab, setTab] = useState<'stories' | 'quiz' | 'tables' | 'draw'>('stories');
  const [stories, setStories] = useState<KidsStory[]>(DEFAULT_KIDS_STORIES);
  const [selectedStory, setSelectedStory] = useState<KidsStory>(DEFAULT_KIDS_STORIES[0]);
  const [speaking, setSpeaking] = useState(false);

  // AI Custom Story Maker
  const [heroName, setHeroName] = useState('Aarav');
  const [storyTopic, setStoryTopic] = useState('Chand par picnic aur imaandar dost');
  const [makingStory, setMakingStory] = useState(false);
  const [storyError, setStoryError] = useState<string | null>(null);

  // Parental Exit Gate
  const [kidsLockActive, setKidsLockActive] = useState(false);
  const [gatePrompt, setGatePrompt] = useState<{ a: number; b: number }>({ a: 7, b: 6 });
  const [gateAnswer, setGateAnswer] = useState('');
  const [gateError, setGateError] = useState('');

  // Quiz state
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizFeedback, setQuizFeedback] = useState<string | null>(null);

  // Pahada (Tables) state
  const [tableNum, setTableNum] = useState(5);

  // Drawing canvas
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const undoStackRef = useRef<ImageData[]>([]);
  const quizTimerRef = useRef<number | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [brushColor, setBrushColor] = useState('#3b82f6');
  const [brushSize, setBrushSize] = useState(6);
  const [eraserOn, setEraserOn] = useState(false);
  const [activeStamp, setActiveStamp] = useState<string | null>(null);

  const awardStars = (count: number, field?: 'storiesRead' | 'quizzesSolved') => {
    const next = {
      ...kidsState,
      stars: kidsState.stars + count,
      ...(field ? { [field]: kidsState[field] + 1 } : {}),
    };
    setKidsState(next);
    saveKidsState(next);
    recordStreakAction('kids_zone');
  };

  const speakText = (txt: string, onDoneAward = false) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    if (speaking) {
      setSpeaking(false);
      return;
    }
    const utter = new SpeechSynthesisUtterance(txt);
    utter.lang = 'hi-IN';
    utter.rate = 0.92;
    utter.onend = () => {
      setSpeaking(false);
      if (onDoneAward) awardStars(2, 'storiesRead');
    };
    utter.onerror = () => {
      setSpeaking(false);
    };
    setSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  useEffect(() => {
    return () => {
      if (quizTimerRef.current !== null) {
        window.clearTimeout(quizTimerRef.current);
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const createMagicStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storyTopic.trim()) return;
    setMakingStory(true);
    setStoryError(null);
    try {
      const data = await resilientJsonFetch<{
        title?: string;
        tag?: string;
        text?: string;
        moral?: string;
      }>('/api/features/kids-story', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          childName: heroName.trim() || 'Aarav',
          topic: storyTopic.trim(),
          language: 'hinglish',
        }),
      });
      if (!data?.title || !data?.text) throw new Error('Story generate nahi ho paayi.');
      const newStory: KidsStory = {
        id: `ai-${Date.now()}`,
        title: data.title,
        tag: data.tag || 'AI Magic Story',
        text: data.text,
        moral: data.moral || 'Seekh: Hamesha khush raho aur seekhte raho.',
      };
      setStories((prev) => [newStory, ...prev]);
      setSelectedStory(newStory);
      awardStars(3, 'storiesRead');
    } catch (err: any) {
      setStoryError(err?.message || 'Nayi kahani banane me problem aayi.');
    } finally {
      setMakingStory(false);
    }
  };

  const pushUndoSnapshot = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
    undoStackRef.current = [...undoStackRef.current.slice(-14), snap];
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const prev = undoStackRef.current.pop();
    if (canvas && ctx && prev) {
      ctx.putImageData(prev, 0, 0);
    }
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    pushUndoSnapshot();
    const { x, y } = getCanvasPoint(e);

    if (activeStamp) {
      ctx.font = 'bold 40px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = brushColor;
      ctx.fillText(activeStamp, x, y);
      return;
    }

    ctx.strokeStyle = eraserOn ? '#ffffff' : brushColor;
    ctx.lineWidth = eraserOn ? brushSize * 2.5 : brushSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    setDrawing(true);
  };

  const moveDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing || activeStamp) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const { x, y } = getCanvasPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    pushUndoSnapshot();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  useEffect(() => {
    if (tab === 'draw') {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
    }
  }, [tab]);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-amber-300/70 dark:border-amber-800/60 bg-gradient-to-r from-amber-50 to-orange-50 dark:from-[#171B2E] dark:to-[#1E192D] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Baby className="w-5 h-5 text-amber-500" />
            <span>Kids Safe Zone · Kahani, Pahade, Quiz &amp; Art</span>
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
            Bacche ke naam se nayi AI kahaniyaan, bolne wale Pahade, GK quiz aur Pro Drawing board.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div className="inline-flex items-center gap-1.5 rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 px-3 py-1.5 text-xs font-bold text-amber-600 dark:text-amber-400">
            <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
            <span>{kidsState.stars} Stars</span>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!kidsLockActive) {
                setKidsLockActive(true);
                setGatePrompt({
                  a: 4 + Math.floor(Math.random() * 6),
                  b: 3 + Math.floor(Math.random() * 6),
                });
                setGateAnswer('');
                setGateError('');
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-amber-600 text-white px-3 py-2 text-xs font-semibold"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>{kidsLockActive ? 'Locked Here' : 'Lock Inside Kids Mode'}</span>
          </button>
        </div>
      </div>

      {kidsLockActive && (
        <div className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-white dark:bg-[#101828] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-700 dark:text-slate-200">
            <strong>Parental Gate Active:</strong> Unlock karne ke liye solve karein: {gatePrompt.a} × {gatePrompt.b} = ?
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              value={gateAnswer}
              onChange={(e) => setGateAnswer(e.target.value)}
              placeholder="Answer"
              className="w-24 h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={() => {
                if (Number(gateAnswer) === gatePrompt.a * gatePrompt.b) {
                  setKidsLockActive(false);
                  setGateError('');
                } else {
                  setGateError('Galat jawab, dobara try karein.');
                }
              }}
              className="rounded-lg bg-emerald-600 text-white px-3 h-9 text-xs font-semibold"
            >
              Unlock
            </button>
            {gateError && <span className="text-xs text-red-500">{gateError}</span>}
          </div>
        </div>
      )}

      <div className="inline-flex flex-wrap rounded-xl bg-slate-100 dark:bg-slate-900 p-1 gap-1">
        {[
          { id: 'stories', label: 'AI Kahani Zone', icon: BookOpen },
          { id: 'tables', label: '2–20 Pahade', icon: Table2 },
          { id: 'quiz', label: 'Fun GK Quiz', icon: HelpCircle },
          { id: 'draw', label: 'Drawing Studio', icon: Palette },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold min-h-[38px] ${
                tab === t.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {tab === 'stories' && (
        <div className="space-y-4">
          <form
            onSubmit={createMagicStory}
            className="rounded-2xl border border-amber-200 dark:border-amber-900/50 bg-white dark:bg-[#101828] p-4 flex flex-col sm:flex-row gap-2.5"
          >
            <input
              value={heroName}
              onChange={(e) => setHeroName(e.target.value)}
              placeholder="Bacche ka naam"
              className="sm:w-40 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white"
            />
            <input
              value={storyTopic}
              onChange={(e) => setStoryTopic(e.target.value)}
              placeholder="Kahani ka topic (e.g., Jungle me dosti, Space rocket)"
              className="flex-1 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={makingStory}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white px-4 h-10 text-xs font-semibold shrink-0"
            >
              {makingStory ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>{makingStory ? 'Creating...' : 'Make Magic Story'}</span>
            </button>
          </form>
          {storyError && <div className="text-xs text-red-500">{storyError}</div>}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="space-y-2">
              {stories.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setSelectedStory(s);
                    setSpeaking(false);
                    window.speechSynthesis?.cancel();
                  }}
                  className={`w-full text-left rounded-2xl border p-3.5 transition-colors ${
                    selectedStory.id === s.id
                      ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/30'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828]'
                  }`}
                >
                  <div className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">{s.tag}</div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">{s.title}</div>
                </button>
              ))}
            </div>
            <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">{selectedStory.title}</h3>
                <button
                  type="button"
                  onClick={() =>
                    speakText(`${selectedStory.title}. ${selectedStory.text} ${selectedStory.moral}`, true)
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white px-3.5 py-2 text-xs font-semibold shrink-0"
                >
                  {speaking ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  <span>{speaking ? 'Stop Voice' : 'Kahani Suno'}</span>
                </button>
              </div>
              <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-relaxed">
                {selectedStory.text}
              </p>
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 p-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                {selectedStory.moral}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'tables' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              {tableNum} ka Pahada (Table of {tableNum})
            </div>
            <button
              type="button"
              onClick={() => {
                const lines = Array.from({ length: 10 }, (_, i) => `${tableNum} into ${i + 1} is ${tableNum * (i + 1)}`).join('. ');
                speakText(lines);
                awardStars(1);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 text-white px-3.5 py-2 text-xs font-semibold"
            >
              <Volume2 className="w-4 h-4" />
              <span>Bolo &amp; Seekho</span>
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {Array.from({ length: 19 }, (_, idx) => idx + 2).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setTableNum(n)}
                className={`w-9 h-9 rounded-lg text-xs font-bold tabular-nums ${
                  tableNum === n
                    ? 'bg-amber-500 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {Array.from({ length: 10 }, (_, i) => i + 1).map((mult) => (
              <div
                key={mult}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3 text-center text-sm font-bold tabular-nums text-slate-900 dark:text-white"
              >
                {tableNum} × {mult} = <span className="text-amber-600 dark:text-amber-400">{tableNum * mult}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'quiz' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5 space-y-4 max-w-2xl">
          <div className="text-xs font-semibold text-blue-600 dark:text-blue-400">
            Question {quizIdx + 1} of {KIDS_QUIZZES.length}
          </div>
          <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            {KIDS_QUIZZES[quizIdx].q}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {KIDS_QUIZZES[quizIdx].options.map((opt, i) => (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  if (i === KIDS_QUIZZES[quizIdx].answer) {
                    setQuizFeedback('Shabaash! Sahi jawab (+2 Stars)');
                    awardStars(2, 'quizzesSolved');
                    if (quizTimerRef.current !== null) {
                      window.clearTimeout(quizTimerRef.current);
                    }
                    quizTimerRef.current = window.setTimeout(() => {
                      setQuizFeedback(null);
                      setQuizIdx((idx) => (idx + 1) % KIDS_QUIZZES.length);
                      quizTimerRef.current = null;
                    }, 1000);
                  } else {
                    setQuizFeedback('Arre waah, ek baar aur try karo!');
                  }
                }}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:border-blue-500 p-3 text-left text-sm font-medium text-slate-900 dark:text-white"
              >
                {opt}
              </button>
            ))}
          </div>
          {quizFeedback && (
            <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400">{quizFeedback}</div>
          )}
        </div>
      )}

      {tab === 'draw' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {BRUSH_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setBrushColor(c);
                    setEraserOn(false);
                    setActiveStamp(null);
                  }}
                  className={`w-7 h-7 rounded-full border-2 ${
                    !eraserOn && !activeStamp && brushColor === c
                      ? 'border-slate-900 dark:border-white scale-110'
                      : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
              <span className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1" />
              {[4, 8, 14].map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => {
                    setBrushSize(sz);
                    setActiveStamp(null);
                  }}
                  className={`px-2 py-1 rounded-lg text-[11px] font-semibold ${
                    brushSize === sz ? 'bg-slate-900 dark:bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {sz === 4 ? 'Thin' : sz === 8 ? 'Med' : 'Thick'}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setEraserOn((e) => !e);
                  setActiveStamp(null);
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                  eraserOn ? 'bg-amber-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>Eraser</span>
              </button>
              {['★', '♥', '☾', '☀'].map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => setActiveStamp((cur) => (cur === sym ? null : sym))}
                  className={`w-7 h-7 rounded-lg text-sm font-bold ${
                    activeStamp === sym
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                  title="Tap anywhere on canvas to stamp"
                >
                  {sym}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleUndo}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Undo</span>
              </button>
              <button
                type="button"
                onClick={clearCanvas}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const url = canvasRef.current?.toDataURL('image/png');
                  if (!url) return;
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'kids-drawing.png';
                  a.click();
                  awardStars(2);
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-blue-600 text-white px-3 py-1.5 text-xs font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Save PNG</span>
              </button>
            </div>
          </div>
          <canvas
            ref={canvasRef}
            width={720}
            height={360}
            onPointerDown={startDraw}
            onPointerMove={moveDraw}
            onPointerUp={() => setDrawing(false)}
            onPointerLeave={() => setDrawing(false)}
            className="w-full h-64 sm:h-80 rounded-xl border border-slate-200 dark:border-slate-700 touch-none cursor-crosshair bg-white"
          />
        </div>
      )}
    </div>
  );
};
