import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Check,
  Copy,
  Loader2,
  Mic,
  MicOff,
  Play,
  Send,
  UserCheck,
  Volume2,
} from 'lucide-react';
import { resilientJsonFetch } from '../../utils/resilientFetch';
import { isPermissionAllowed } from '../../utils/permissionsStore';

interface InterviewTurn {
  question: string;
  answer: string;
  score: number;
  clarityNote: string;
  strengths: string[];
  improvements: string[];
  idealSampleAnswer: string;
}

const ROLES = [
  'Software Developer (React / Node)',
  'Bank PO / SSC CGL Interview',
  'UPSC Civil Services Personality Test',
  'Sales & Business Development Executive',
  'Customer Support / BPO Specialist',
  'Teacher / Lecturer Interview',
  'Custom Role...',
];

export const MockInterviewStudio: React.FC = () => {
  const [role, setRole] = useState(ROLES[0]);
  const [customRole, setCustomRole] = useState('');
  const [difficulty, setDifficulty] = useState('Intermediate');
  const [language, setLanguage] = useState('English');
  const [currentQuestion, setCurrentQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [turns, setTurns] = useState<InterviewTurn[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceOutput, setVoiceOutput] = useState(true);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recogRef = useRef<any>(null);

  const effectiveRole = role === 'Custom Role...' ? customRole.trim() || 'General Job Interview' : role;

  useEffect(() => {
    if (cameraOn && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [cameraOn]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      try {
        recogRef.current?.stop?.();
      } catch {
        // ignore
      }
      window.speechSynthesis?.cancel();
    };
  }, []);

  const speakText = (text: string) => {
    if (!voiceOutput || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = language === 'Hindi' ? 'hi-IN' : 'en-IN';
    u.rate = 0.96;
    window.speechSynthesis.speak(u);
  };

  const toggleCamera = async () => {
    if (cameraOn) {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      setCameraOn(false);
      return;
    }
    if (!isPermissionAllowed('camera')) {
      setError('Camera permission Profile me band hai. Istemal karne ke liye Profile -> App Permissions me Camera ON karein.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOn(true);
      setError(null);
    } catch {
      setError('Camera permission denied ya webcam available nahi hai.');
    }
  };

  const toggleMic = () => {
    if (listening) {
      try {
        recogRef.current?.stop?.();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }
    if (!isPermissionAllowed('microphone')) {
      setError('Microphone permission Profile me band hai. Bolne ke liye Profile -> App Permissions me Microphone ON karein.');
      return;
    }
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      setError('Is browser mein live voice typing supported nahi hai — aap neeche type karke answer de sakte hain.');
      return;
    }
    const rec = new SR();
    rec.lang = language === 'Hindi' ? 'hi-IN' : 'en-IN';
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (ev: any) => {
      const spoken = Array.from(ev.results || [])
        .map((r: any) => r[0]?.transcript || '')
        .join(' ')
        .trim();
      if (spoken) setAnswer((prev) => (prev ? `${prev} ${spoken}` : spoken));
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recogRef.current = rec;
    rec.start();
    setListening(true);
    setError(null);
  };

  const handleStart = async () => {
    setLoading(true);
    setError(null);
    setTurns([]);
    try {
      const data = await resilientJsonFetch<{ nextQuestion: string }>('/api/features/interview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: effectiveRole, difficulty, language }),
      });
      const q = data.nextQuestion || 'Please introduce yourself and your key strengths.';
      setCurrentQuestion(q);
      speakText(q);
    } catch (err: any) {
      setError(err?.message || 'Interview start nahi ho paya.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitAnswer = async () => {
    if (!answer.trim() || !currentQuestion) return;
    setLoading(true);
    setError(null);
    const submitted = answer.trim();
    try {
      const data = await resilientJsonFetch<{
        score: number;
        clarityNote: string;
        strengths: string[];
        improvements: string[];
        idealSampleAnswer: string;
        nextQuestion: string;
      }>('/api/features/interview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: effectiveRole,
          difficulty,
          language,
          question: currentQuestion,
          answer: submitted,
          history: turns.map((t) => ({ question: t.question, answer: t.answer })),
        }),
      });
      setTurns((prev) => [
        ...prev,
        {
          question: currentQuestion,
          answer: submitted,
          score: data.score || 7,
          clarityNote: data.clarityNote || '',
          strengths: data.strengths || [],
          improvements: data.improvements || [],
          idealSampleAnswer: data.idealSampleAnswer || '',
        },
      ]);
      setAnswer('');
      setCurrentQuestion(data.nextQuestion || '');
      if (data.nextQuestion) speakText(data.nextQuestion);
    } catch (err: any) {
      setError(err?.message || 'Evaluation fail hua.');
    } finally {
      setLoading(false);
    }
  };

  const avgScore =
    turns.length > 0
      ? (turns.reduce((sum, t) => sum + (t.score || 0), 0) / turns.length).toFixed(1)
      : null;

  const wordCount = answer.trim() ? answer.trim().split(/\s+/).length : 0;

  const handleCopySummary = async () => {
    if (turns.length === 0) return;
    const text = [
      `INDIA Mock Interview Report — ${effectiveRole} (${difficulty})`,
      `Average Score: ${avgScore}/10 (${turns.length} Questions)`,
      '',
      ...turns.map(
        (t, idx) =>
          `Q${idx + 1}: ${t.question}\nYour Answer: ${t.answer}\nScore: ${t.score}/10 — ${t.clarityNote}\nIdeal Sample: ${t.idealSampleAnswer}`
      ),
    ].join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Live Mock Interview Coach
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Camera confidence mirror, voice answer &amp; instant ideal answer scorecard
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setVoiceOutput((v) => !v)}
              className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border whitespace-nowrap ${
                voiceOutput
                  ? 'border-blue-500/40 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-500'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>{voiceOutput ? 'Voice ON' : 'Muted'}</span>
            </button>
            <button
              type="button"
              onClick={() => void toggleCamera()}
              className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border whitespace-nowrap ${
                cameraOn
                  ? 'border-emerald-500 bg-emerald-600 text-white'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              {cameraOn ? <CameraOff className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
              <span>{cameraOn ? 'Hide Camera' : 'Camera Mirror'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="sm:col-span-2 h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-slate-900 dark:text-white"
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
            className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-slate-900 dark:text-white"
          >
            <option value="Beginner">Fresher / Beginner</option>
            <option value="Intermediate">Intermediate</option>
            <option value="Hard">Senior / Tough Panel</option>
          </select>
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleStart()}
            className="h-11 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            {loading && !currentQuestion ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            <span>{currentQuestion ? 'Restart Interview' : 'Start Mock Interview'}</span>
          </button>
        </div>

        {role === 'Custom Role...' && (
          <input
            type="text"
            value={customRole}
            onChange={(e) => setCustomRole(e.target.value)}
            placeholder="Apna target role likhein (e.g. Data Analyst, Army GD, NEET Viva, MBA HR)..."
            className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
          />
        )}

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500">Language:</span>
          {['English', 'Hinglish', 'Hindi'].map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => setLanguage(lang)}
              className={`px-3 py-1.5 rounded-lg font-medium min-h-[34px] ${
                language === lang
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {lang}
            </button>
          ))}
          {avgScore && (
            <div className="ml-auto flex items-center gap-2">
              <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                Avg Score: {avgScore} / 10 ({turns.length} Answered)
              </span>
              <button
                type="button"
                onClick={() => void handleCopySummary()}
                className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {copiedSummary ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                <span>{copiedSummary ? 'Copied' : 'Copy Report'}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {cameraOn && (
        <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-black max-w-sm">
          <video ref={videoRef} autoPlay playsInline muted className="w-full h-52 object-cover -scale-x-100" />
        </div>
      )}

      {currentQuestion && (
        <div className="rounded-2xl border border-blue-200 dark:border-blue-900/60 bg-white dark:bg-[#101828] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-blue-600 dark:text-blue-400">
            <span>Interviewer Question #{turns.length + 1}</span>
            <button
              type="button"
              onClick={() => speakText(currentQuestion)}
              className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-blue-600"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Replay Question</span>
            </button>
          </div>
          <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-relaxed">
            {currentQuestion}
          </p>

          <textarea
            rows={4}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && answer.trim() && !loading) {
                e.preventDefault();
                void handleSubmitAnswer();
              }
            }}
            placeholder="Mic dabakar bolein ya apna answer yahan type karein... (Ctrl+Enter to submit)"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs sm:text-sm text-slate-900 dark:text-white"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={toggleMic}
                className={`h-11 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
                  listening
                    ? 'bg-red-600 text-white'
                    : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                <span>{listening ? 'Stop Mic' : 'Speak Answer'}</span>
              </button>
              <button
                type="button"
                disabled={loading || !answer.trim()}
                onClick={() => void handleSubmitAnswer()}
                className="h-11 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span>Evaluate &amp; Next Question</span>
              </button>
            </div>
            <span className="text-[11px] text-slate-500 tabular-nums">{wordCount} words</span>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {turns.length > 0 && (
        <div className="space-y-3">
          {[...turns].reverse().map((t, i) => (
            <div
              key={i}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 space-y-2.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-900 dark:text-white">Q: {t.question}</span>
                <span className="font-bold text-blue-600 dark:text-blue-400 tabular-nums shrink-0">
                  Score: {t.score}/10
                </span>
              </div>
              <p className="text-slate-600 dark:text-slate-300">{t.clarityNote}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 p-3 space-y-1">
                  <div className="font-semibold text-emerald-700 dark:text-emerald-300">Strengths</div>
                  <ul className="list-disc pl-4 space-y-0.5 text-slate-700 dark:text-slate-300">
                    {t.strengths.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/30 p-3 space-y-1">
                  <div className="font-semibold text-amber-700 dark:text-amber-300">Improvements</div>
                  <ul className="list-disc pl-4 space-y-0.5 text-slate-700 dark:text-slate-300">
                    {t.improvements.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ul>
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3">
                <span className="font-semibold text-slate-900 dark:text-white">Ideal Answer Example: </span>
                <span className="text-slate-600 dark:text-slate-300">{t.idealSampleAnswer}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
