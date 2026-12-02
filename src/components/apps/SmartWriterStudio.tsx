import React, { useState } from 'react';
import { Check, Copy, Loader2, Mail, Send, Sparkles, Wand2 } from 'lucide-react';
import { resilientJsonFetch } from '../../utils/resilientFetch';

type WriterLength = 'short' | 'medium' | 'detailed';
type WriterAction = 'draft' | 'polish' | 'shorter' | 'richer' | 'hindi_flair';

interface WriterPreset {
  label: string;
  category: string;
  recipient: string;
  details: string;
  tone: string;
}

interface SmartWriterResponse {
  subject?: string;
  body?: string;
  alternateOpening?: string;
  tips?: string;
}

const WRITER_PRESETS: WriterPreset[] = [
  {
    label: 'Sick Leave Email',
    category: 'Office Leave Email',
    recipient: 'HR / Reporting Manager',
    details: 'Need 2 days sick leave due to viral fever, will stay reachable for urgent work.',
    tone: 'Polite Formal',
  },
  {
    label: 'Bank KYC Letter',
    category: 'Bank Formal Letter',
    recipient: 'Branch Manager',
    details: 'Request to update mobile number and complete re-KYC on savings account.',
    tone: 'Firm & Official',
  },
  {
    label: 'Consumer Complaint',
    category: 'Consumer / Refund Complaint',
    recipient: 'Customer Grievance Officer',
    details: 'Defective order delivered, refund delayed beyond 10 days despite multiple tickets.',
    tone: 'Firm & Official',
  },
  {
    label: 'WhatsApp Payment Follow-up',
    category: 'WhatsApp Business Message',
    recipient: 'Client / Customer',
    details: 'Polite reminder about pending invoice bill due this week with festival wishes.',
    tone: 'Warm Friendly',
  },
  {
    label: 'College Bonafide',
    category: 'School / College Application',
    recipient: 'Principal / Dean',
    details: 'Need Bonafide Student Certificate for scholarship / passport verification.',
    tone: 'Polite Formal',
  },
  {
    label: 'Speech / Story',
    category: 'Inspirational Speech / Story',
    recipient: 'Audience / Readers',
    details: 'Write an emotional, unforgettable 2-minute speech on self-belief and Indian youth.',
    tone: 'Storytelling & Vivid',
  },
];

export const SmartWriterStudio: React.FC = () => {
  const [category, setCategory] = useState('Official Email / Letter');
  const [recipient, setRecipient] = useState('HR / Reporting Manager');
  const [tone, setTone] = useState('Polite Formal');
  const [outLanguage, setOutLanguage] = useState('English');
  const [length, setLength] = useState<WriterLength>('medium');
  const [details, setDetails] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [alternateOpening, setAlternateOpening] = useState('');
  const [tips, setTips] = useState('');
  const [busy, setBusy] = useState(false);
  const [busyAction, setBusyAction] = useState<WriterAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const runWriterRequest = async (opts: {
    action: WriterAction;
    overrideDetails?: string;
  }) => {
    const promptDetails = (opts.overrideDetails ?? details).trim();
    if (!promptDetails && !body.trim()) return;

    setBusy(true);
    setBusyAction(opts.action);
    setError(null);
    try {
      const data = await resilientJsonFetch<SmartWriterResponse>(
        '/api/features/smart-writer',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: opts.action,
            category,
            recipient,
            details: promptDetails,
            tone,
            language: outLanguage,
            length,
            existingSubject: subject,
            existingDraft: opts.action !== 'draft' ? body : '',
          }),
        },
        1,
        30000
      );
      setSubject(data.subject || subject || '');
      setBody(data.body || '');
      setAlternateOpening(data.alternateOpening || '');
      setTips(data.tips || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate draft right now.');
    } finally {
      setBusy(false);
      setBusyAction(null);
    }
  };

  const handleGenerate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!details.trim()) return;
    await runWriterRequest({ action: 'draft' });
  };

  const fullText = subject ? `Subject: ${subject}\n\n${body}` : body;

  const generateWithTopic = async (topicText: string) => {
    setDetails(topicText);
    await runWriterRequest({ action: 'draft', overrideDetails: topicText });
  };

  React.useEffect(() => {
    const onVoiceCmd = (ev: Event) => {
      const detail = (ev as CustomEvent<{ command?: string; text?: string }>).detail;
      if (!detail) return;
      if (detail.command === 'writer_draft' && detail.text) {
        void generateWithTopic(detail.text);
      } else if (detail.command === 'writer_copy') {
        void handleCopyAll();
      }
    };
    window.addEventListener('india-studio-voice-cmd', onVoiceCmd);
    return () => window.removeEventListener('india-studio-voice-cmd', onVoiceCmd);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, recipient, tone, outLanguage, length, subject, body]);

  const handleCopyAll = async () => {
    if (!fullText) return;
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const applyAlternateOpening = () => {
    if (!alternateOpening.trim() || !body.trim()) return;
    const paragraphs = body.split(/\n{2,}/);
    if (paragraphs.length > 1) {
      paragraphs[0] = alternateOpening.trim();
      setBody(paragraphs.join('\n\n'));
    } else {
      setBody(`${alternateOpening.trim()}\n\n${body}`);
    }
    setAlternateOpening('');
  };

  const wordCount = body.trim() ? body.trim().split(/\s+/).length : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {WRITER_PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => {
              setCategory(p.category);
              setRecipient(p.recipient);
              setDetails(p.details);
              setTone(p.tone);
            }}
            className="rounded-lg india-cosmic-card bg-white dark:bg-[#081534]/90 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-sky-100 hover:border-cyan-400 transition-colors"
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-5 india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/90 p-4 space-y-3"
        >
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">Document / Message Type</label>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">Tone</label>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="w-full h-10 px-2.5 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs text-slate-900 dark:text-white"
              >
                <option>Polite Formal</option>
                <option>Firm & Official</option>
                <option>Warm Friendly</option>
                <option>Crisp Executive</option>
                <option>Sales / Persuasive</option>
                <option>Storytelling & Vivid</option>
                <option>Heartfelt Emotional</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">Language</label>
              <select
                value={outLanguage}
                onChange={(e) => setOutLanguage(e.target.value)}
                className="w-full h-10 px-2.5 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs text-slate-900 dark:text-white"
              >
                <option>English</option>
                <option>Hindi</option>
                <option>Hinglish</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">Depth & Length</label>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'short', label: 'Crisp' },
                  { id: 'medium', label: 'Balanced' },
                  { id: 'detailed', label: 'Detailed' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLength(opt.id)}
                  className={`h-9 rounded-xl border text-xs font-semibold transition-colors ${
                    length === opt.id
                      ? 'border-cyan-400 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                      : 'border-sky-400/20 bg-slate-50 dark:bg-[#040E27] text-slate-600 dark:text-sky-200/80 hover:border-sky-400/40'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">To (Recipient)</label>
            <input
              type="text"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">Key Points / Situation</label>
            <textarea
              rows={4}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Write 1-2 lines about what you want to say..."
              className="w-full p-3 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs text-slate-900 dark:text-white"
            />
          </div>

          <button
            type="submit"
            disabled={busy || !details.trim()}
            className="w-full h-10 rounded-full india-glow-cta text-white text-xs font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-2"
          >
            {busy && busyAction === 'draft' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>{busy && busyAction === 'draft' ? 'Crafting Editorial Draft...' : 'Write Editorial Draft'}</span>
          </button>
        </form>

        <div className="lg:col-span-7 india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/90 p-4 flex flex-col gap-3">
          {error && (
            <div className="rounded-xl border border-rose-400/40 bg-rose-500/10 p-3 text-xs text-rose-400">
              {error}
            </div>
          )}

          {body || subject ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-cyan-500">Editable Draft</span>
                  {wordCount > 0 && (
                    <span className="text-[11px] font-medium text-slate-500 dark:text-sky-200/70 tabular-nums">
                      · {wordCount} words
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyAll()}
                    className="rounded-lg border border-sky-400/35 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-sky-100 inline-flex items-center gap-1"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy All'}</span>
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(fullText)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-lg india-glow-cta px-3.5 py-1.5 text-xs font-semibold text-white inline-flex items-center gap-1"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </a>
                </div>
              </div>

              {/* 1-Click Editorial Refinement Bar */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { action: 'polish', label: 'Make Sharper' },
                    { action: 'shorter', label: 'Short & Punchy' },
                    { action: 'richer', label: 'Deeper & Persuasive' },
                    { action: 'hindi_flair', label: 'Desi Warmth' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.action}
                    type="button"
                    disabled={busy || !body.trim()}
                    onClick={() => void runWriterRequest({ action: item.action })}
                    className="h-8 px-2.5 rounded-lg border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] hover:border-cyan-400 text-[11px] font-semibold text-slate-700 dark:text-sky-100 inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors"
                  >
                    {busy && busyAction === item.action ? (
                      <Loader2 className="w-3 h-3 animate-spin text-cyan-400" />
                    ) : (
                      <Wand2 className="w-3 h-3 text-cyan-500" />
                    )}
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>

              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Subject"
                className="w-full h-10 px-3 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs font-semibold text-slate-900 dark:text-white"
              />

              <textarea
                rows={11}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Paste any draft here and click Make Sharper, or generate a new draft on the left..."
                className="w-full flex-1 p-3 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-[13px] leading-[1.68] text-slate-900 dark:text-white"
              />

              {alternateOpening && (
                <div className="flex items-start justify-between gap-2 rounded-xl border border-cyan-500/25 bg-cyan-50/70 dark:bg-[#0A1E47]/70 px-3 py-2 text-xs">
                  <div className="text-slate-700 dark:text-sky-100">
                    <span className="font-semibold text-cyan-600 dark:text-cyan-300">Alt Hook: </span>
                    {alternateOpening}
                  </div>
                  <button
                    type="button"
                    onClick={applyAlternateOpening}
                    className="shrink-0 rounded-lg border border-cyan-500/40 px-2.5 py-1 text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/15"
                  >
                    Swap Hook
                  </button>
                </div>
              )}

              {tips && (
                <div className="text-xs text-slate-600 dark:text-sky-200/80 bg-sky-50/70 dark:bg-[#0C1D4B]/70 rounded-xl px-3 py-2">
                  Tip: {tips}
                </div>
              )}
            </>
          ) : (
            <div className="flex-1 min-h-[280px] flex flex-col items-center justify-center text-center text-slate-500 dark:text-sky-200/75 gap-2.5 px-4">
              <Mail className="w-9 h-9 text-cyan-400/75" />
              <p className="text-sm font-semibold">Pick a template or enter key points for editorial-grade writing</p>
              <button
                type="button"
                onClick={() => setBody('Paste your rough email, message, or essay here and click Make Sharper above.')}
                className="rounded-lg border border-sky-400/30 px-3 py-1.5 text-xs font-semibold text-cyan-600 dark:text-cyan-300 hover:bg-sky-500/10"
              >
                Or paste existing text to rewrite
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
