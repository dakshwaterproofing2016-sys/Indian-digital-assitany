import React, { useState } from 'react';
import {
  Award,
  BookOpen,
  CalendarCheck,
  Camera,
  CheckCircle2,
  GraduationCap,
  Loader2,
  Send,
  XCircle,
} from 'lucide-react';
import { LanguagePreference } from '../../types/aether';
import { solveOfflineQuery } from '../../utils/offlineEngine';
import { addTaskToIndiaTasks } from '../../utils/healthArchitectEngine';
import { resilientJsonFetch } from '../../utils/resilientFetch';
import { MarkdownRenderer } from '../MarkdownRenderer';

interface StudentExamMentorViewProps {
  language: LanguagePreference;
  lockInDevice?: boolean;
}

interface QuizQuestion {
  q: string;
  options: string[];
  correctIdx: number;
  explanation: string;
}

type ExamCategory = 'board_10_12' | 'ssc_cgl' | 'railway_rrb' | 'upsc_pcs';

const QUIZZES: Record<ExamCategory, { title: string; questions: QuizQuestion[] }> = {
  board_10_12: {
    title: 'Class 10/12 NCERT Quick Quiz',
    questions: [
      {
        q: 'Ohm ke niyam (Ohm’s Law) ka sahi formula kya hai?',
        options: ['V = I / R', 'V = I × R', 'I = V × R', 'R = V × I'],
        correctIdx: 1,
        explanation: 'Voltage (V) = Current (I) × Resistance (R).',
      },
      {
        q: 'Photosynthesis ke dauran plants kaunsi gas chhodte (release) hain?',
        options: ['Carbon Dioxide', 'Nitrogen', 'Oxygen', 'Hydrogen'],
        correctIdx: 2,
        explanation: 'Sunlight aur chlorophyll ki madad se plants CO2 lete hain aur Oxygen (O2) release karte hain.',
      },
      {
        q: 'Agar x + 1/x = 5 hai, toh x² + 1/x² ka maan kya hoga?',
        options: ['25', '23', '27', '21'],
        correctIdx: 1,
        explanation: '(x + 1/x)² - 2 = 25 - 2 = 23.',
      },
    ],
  },
  ssc_cgl: {
    title: 'SSC CGL / CHSL Rapid Practice',
    questions: [
      {
        q: 'Bharat ke Constitution ka kaunsa Article "Right to Equality" se juda hai?',
        options: ['Article 14–18', 'Article 19–22', 'Article 25–28', 'Article 32'],
        correctIdx: 0,
        explanation: 'Article 14 se 18 tak Samanta ka Adhikar (Right to Equality) aata hai.',
      },
      {
        q: 'Ek train 72 km/h ki speed se chal rahi hai — m/s mein speed kya hogi?',
        options: ['15 m/s', '18 m/s', '20 m/s', '25 m/s'],
        correctIdx: 2,
        explanation: '72 × (5 / 18) = 20 m/s.',
      },
      {
        q: 'ISRO ka headquarters kis sheher mein hai?',
        options: ['Sriharikota', 'Bengaluru', 'Thiruvananthapuram', 'Hyderabad'],
        correctIdx: 1,
        explanation: 'ISRO ka Mukhyalaya Bengaluru (Karnataka) mein hai.',
      },
    ],
  },
  railway_rrb: {
    title: 'Railway RRB NTPC & Group D',
    questions: [
      {
        q: 'Bharat mein sabse pehli passenger train 1853 mein kahan se kahan chali thi?',
        options: ['Delhi to Agra', 'Howrah to Hooghly', 'Bombay (Bori Bunder) to Thane', 'Patna to Gaya'],
        correctIdx: 2,
        explanation: '16 April 1853 ko Bombay se Thane ke beech 34 km pehli passenger train chali thi.',
      },
      {
        q: 'SI unit of Electric Current kya hai?',
        options: ['Volt', 'Watt', 'Ampere', 'Joule'],
        correctIdx: 2,
        explanation: 'Electric Current ki SI unit Ampere (A) hoti hai.',
      },
      {
        q: 'Patna Junction ka station code kya hai?',
        options: ['PTN', 'PNBE', 'PAT', 'PNC'],
        correctIdx: 1,
        explanation: 'Patna Junction ka official Indian Railways code PNBE hai.',
      },
    ],
  },
  upsc_pcs: {
    title: 'UPSC / State PCS Foundation',
    questions: [
      {
        q: 'Panchayati Raj system ko kis Constitutional Amendment se darja mila?',
        options: ['42nd Amendment', '44th Amendment', '73rd Amendment', '86th Amendment'],
        correctIdx: 2,
        explanation: '73rd Constitutional Amendment Act (1992) ne Panchayati Raj ko constitutional status diya.',
      },
      {
        q: 'Finance Commission of India ka gathan kis Article ke tahat hota hai?',
        options: ['Article 280', 'Article 312', 'Article 356', 'Article 368'],
        correctIdx: 0,
        explanation: 'Article 280 ke tahat har 5 saal par President Finance Commission gathit karte hain.',
      },
      {
        q: 'RBI ki sthapna (establishment) kis saal hui thi?',
        options: ['1935', '1947', '1949', '1951'],
        correctIdx: 0,
        explanation: 'Reserve Bank of India ki sthapna 1 April 1935 ko RBI Act 1934 ke tahat hui thi.',
      },
    ],
  },
};

const UPCOMING_ALERTS = [
  { name: 'SSC CGL & CHSL Notification Window', due: 'Check ssc.gov.in monthly calendar', tag: 'Central Govt' },
  { name: 'RRB NTPC / ALP Stage-1 Practice', due: 'Daily 30m Maths + Reasoning Revision', tag: 'Railways' },
  { name: 'NSP & PM Yasasvi Scholarship Portal', due: 'scholarships.gov.in KYC ready rakhein', tag: 'Scholarship' },
  { name: 'NCERT Class 10/12 Sample Papers', due: 'cbseacademic.nic.in / state board prep', tag: 'Board Exams' },
];

export const StudentExamMentorView: React.FC<StudentExamMentorViewProps> = ({
  language,
  lockInDevice = false,
}) => {
  const [tab, setTab] = useState<'doubt' | 'quiz' | 'alerts'>('doubt');
  const [question, setQuestion] = useState('');
  const [photoBase64, setPhotoBase64] = useState<string | null>(null);
  const [photoMime, setPhotoMime] = useState('image/jpeg');
  const [solving, setSolving] = useState(false);
  const [answerMd, setAnswerMd] = useState<string | null>(null);

  const [category, setCategory] = useState<ExamCategory>('board_10_12');
  const [qIndex, setQIndex] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const quiz = QUIZZES[category];
  const currentQ = quiz.questions[qIndex];

  const handleSolveDoubt = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (!q && !photoBase64) return;
    setSolving(true);
    setAnswerMd(null);

    // Check instant offline solver first for math/equations
    if (!photoBase64 && (lockInDevice || !navigator.onLine)) {
      const offline = solveOfflineQuery(q);
      if (offline) {
        setAnswerMd(`**Instant Offline Solver:**\n\n${offline}`);
        setSolving(false);
        return;
      }
      setAnswerMd(
        `### Step-by-Step Study Framework\n1. **Given:** "${q}"\n2. **Formula / Concept:** Is topic ka core formula note karein aur units check karein.\n3. **Tip:** Online mode mein aate hi poora detailed derivation aur photo scan chalega.`
      );
      setSolving(false);
      return;
    }

    try {
      const prompt = `You are a warm Indian teacher & exam mentor. Solve this student question step-by-step in simple ${
        language === 'mirror' ? 'Hinglish' : language
      }, explaining WHY each step happens and giving 1 memory trick at the end:\n\nQuestion: ${
        q || 'Solve the question shown in the attached notebook/textbook photo clearly step by step.'
      }`;

      const res = await resilientJsonFetch<{ output?: string; error?: string }>(
        '/api/apps/generate',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            appType: 'docs',
            prompt,
            language: language === 'mirror' ? 'hinglish' : language,
            imageBase64: photoBase64 || undefined,
            imageMimeType: photoBase64 ? photoMime : undefined,
          }),
        },
        0,
        20000
      );
      if (res.output) {
        setAnswerMd(res.output);
      } else {
        throw new Error('No output');
      }
    } catch {
      const offline = q ? solveOfflineQuery(q) : null;
      setAnswerMd(
        offline
          ? `**Calculated Answer:** ${offline}`
          : `### Step-by-Step Guide\n- **Question:** ${q || 'Uploaded Problem'}\n- Pehle given values alag likhein, phir standard NCERT/exam formula lagayein. Abhi offline fallback active hai.`
      );
    } finally {
      setSolving(false);
    }
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoMime(file.type || 'image/jpeg');
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      const comma = raw.indexOf(',');
      setPhotoBase64(comma >= 0 ? raw.slice(comma + 1) : raw);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800/80 bg-white/90 dark:bg-[#0D1528]/82 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                Student &amp; Sarkari Exam Mentor
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                NCERT / Maths photo doubt solver, SSC/Railway/UPSC mock quiz aur scholarship alerts.
              </p>
            </div>
          </div>

          <div className="flex gap-1.5">
            {(
              [
                { id: 'doubt', label: 'Doubt Solver' },
                { id: 'quiz', label: 'Mock Quiz' },
                { id: 'alerts', label: 'Exam & Alerts' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  tab === t.id
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {tab === 'doubt' && (
          <div className="space-y-3">
            <form onSubmit={handleSolveDoubt} className="space-y-2.5">
              <textarea
                rows={3}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Maths, Science, History ya Reasoning ka koi bhi sawal likhein (e.g. 'EMI or Simple Interest of 10000 at 8% for 2 yr')..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs sm:text-sm text-slate-900 dark:text-white"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer">
                  <Camera className="w-4 h-4 text-indigo-500" />
                  <span>{photoBase64 ? 'Question Photo Attached' : 'Upload Kitab Photo'}</span>
                  <input type="file" accept="image/*" onChange={handleImagePick} className="hidden" />
                </label>

                <button
                  type="submit"
                  disabled={(!question.trim() && !photoBase64) || solving}
                  className="h-10 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {solving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>{solving ? 'Solving...' : 'Solve Step-by-Step'}</span>
                </button>
              </div>
            </form>

            {answerMd && (
              <div className="rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-slate-50 dark:bg-slate-950 p-4 text-sm">
                <MarkdownRenderer content={answerMd} />
              </div>
            )}
          </div>
        )}

        {tab === 'quiz' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value as ExamCategory);
                  setQIndex(0);
                  setSelectedOpt(null);
                  setScore(0);
                }}
                className="h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs font-semibold text-slate-900 dark:text-white"
              >
                <option value="board_10_12">Class 10 / 12 NCERT</option>
                <option value="ssc_cgl">SSC CGL / CHSL</option>
                <option value="railway_rrb">Railway RRB NTPC</option>
                <option value="upsc_pcs">UPSC / State PCS</option>
              </select>

              <div className="inline-flex items-center gap-1.5 text-xs font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                <Award className="w-4 h-4" />
                <span>
                  Score: {score}/{quiz.questions.length} · Q{qIndex + 1}/{quiz.questions.length}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-3">
              <div className="text-sm font-bold text-slate-900 dark:text-white">{currentQ.q}</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {currentQ.options.map((opt, idx) => {
                  const answered = selectedOpt !== null;
                  const isCorrect = idx === currentQ.correctIdx;
                  const isChosen = idx === selectedOpt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={answered}
                      onClick={() => {
                        setSelectedOpt(idx);
                        if (isCorrect) setScore((s) => s + 1);
                      }}
                      className={`text-left rounded-xl border px-3.5 py-2.5 text-xs font-medium transition-colors flex items-center justify-between gap-2 ${
                        answered && isCorrect
                          ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                          : answered && isChosen && !isCorrect
                          ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-500'
                      }`}
                    >
                      <span>{opt}</span>
                      {answered && isCorrect && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />}
                      {answered && isChosen && !isCorrect && <XCircle className="w-4 h-4 text-red-500 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {selectedOpt !== null && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-600 dark:text-slate-300">
                  <span>
                    <strong>Concept:</strong> {currentQ.explanation}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedOpt(null);
                      if (qIndex + 1 < quiz.questions.length) {
                        setQIndex((i) => i + 1);
                      } else {
                        setQIndex(0);
                        setScore(0);
                      }
                    }}
                    className="h-8 px-3 rounded-lg bg-indigo-600 text-white font-semibold"
                  >
                    {qIndex + 1 < quiz.questions.length ? 'Next Question' : 'Restart Quiz'}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'alerts' && (
          <div className="space-y-2.5">
            {savedNotice && (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                {savedNotice}
              </div>
            )}
            {UPCOMING_ALERTS.map((item) => (
              <div
                key={item.name}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <BookOpen className="w-3.5 h-3.5 text-indigo-500" />
                    <span>{item.name}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {item.tag} · {item.due}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    addTaskToIndiaTasks(`${item.name} (${item.due})`, 'high');
                    setSavedNotice(`"${item.name}" INDIA Tasks mein save ho gaya!`);
                  }}
                  className="h-8 px-3 rounded-lg border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  <CalendarCheck className="w-3.5 h-3.5" />
                  <span>Add Reminder</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
