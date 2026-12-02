import React, { useMemo, useState } from 'react';
import {
  Braces,
  Check,
  Code2,
  Copy,
  KeyRound,
  Loader2,
  Play,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { MarkdownRenderer } from '../MarkdownRenderer';
import { resilientJsonFetch } from '../../utils/resilientFetch';

type LabTab = 'ai' | 'json' | 'regex' | 'tools';

interface CodeLabStudioProps {
  language?: string;
}

const REGEX_PRESETS = [
  { label: 'India Mobile', pattern: '(?:\\+91[-\\s]?)?[6-9]\\d{9}', sample: 'Call +91 9876543210 or 8123456789' },
  { label: 'PAN Card', pattern: '[A-Z]{5}[0-9]{4}[A-Z]', sample: 'PAN: ABCDE1234F verified, PQRST5678K valid' },
  { label: 'Email', pattern: '[\\w.+-]+@[\\w-]+\\.[\\w.-]+', sample: 'Contact team@india.org or hello@example.co.in' },
  { label: 'URL', pattern: 'https?:\\/\\/[^\\s]+', sample: 'Visit https://india.ai and http://localhost:3000/test' },
];

export const CodeLabStudio: React.FC<CodeLabStudioProps> = ({ language = 'hinglish' }) => {
  const [activeTab, setActiveTab] = useState<LabTab>('ai');

  // AI Code Assistant
  const [codeInput, setCodeInput] = useState(
    `function findDuplicates(arr) {\n  const seen = new Set();\n  return arr.filter(x => seen.has(x) ? true : (seen.add(x), false));\n}`
  );
  const [aiTask, setAiTask] = useState<'explain' | 'debug' | 'optimize' | 'convert'>('explain');
  const [targetLang, setTargetLang] = useState('Python');
  const [aiResult, setAiResult] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // JSON Formatter
  const [jsonInput, setJsonInput] = useState('{"app":"INDIA Super-OS","modules":["AI","Photo","MP4","Apps"],"live":true}');
  const [jsonMsg, setJsonMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);

  // Regex Tester
  const [regexPattern, setRegexPattern] = useState('(?:\\+91[-\\s]?)?[6-9]\\d{9}');
  const [regexFlags, setRegexFlags] = useState('g');
  const [regexSample, setRegexSample] = useState('Call +91 9876543210 or 8123456789 or 12345');

  // Dev Tools (Base64 / URL / JWT / UUID)
  const [utilInput, setUtilInput] = useState('Namaste INDIA Super-OS!');
  const [utilOutput, setUtilOutput] = useState('');
  const [jwtToken, setJwtToken] = useState('');
  const [uuidVal, setUuidVal] = useState(() => crypto.randomUUID?.() || '110e8400-e29b-41d4-a716-446655440000');

  const handleRunCodeAi = async () => {
    if (!codeInput.trim()) return;
    setAiBusy(true);
    setAiError(null);
    try {
      const data = await resilientJsonFetch<{ result: string }>(
        '/api/features/code-assist',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code: codeInput,
            task: aiTask,
            targetLang,
            language,
          }),
        },
        1,
        30000
      );
      setAiResult(data.result || '');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Code assistant busy right now.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleJsonAction = (mode: 'pretty' | 'minify') => {
    try {
      const parsed = JSON.parse(jsonInput);
      const formatted = mode === 'pretty' ? JSON.stringify(parsed, null, 2) : JSON.stringify(parsed);
      setJsonInput(formatted);
      const keys = Array.isArray(parsed)
        ? `${parsed.length} items`
        : typeof parsed === 'object' && parsed !== null
        ? `${Object.keys(parsed).length} top-level keys`
        : typeof parsed;
      setJsonMsg({ ok: true, text: `Valid JSON (${keys})` });
    } catch (err) {
      setJsonMsg({ ok: false, text: err instanceof Error ? err.message : 'Invalid JSON syntax' });
    }
  };

  const regexEval = useMemo(() => {
    if (!regexPattern) return { error: null as string | null, matches: [] as string[] };
    try {
      const safeFlags = regexFlags.includes('g') ? regexFlags : `${regexFlags}g`;
      const re = new RegExp(regexPattern, safeFlags);
      const matches: string[] = [];
      let m: RegExpExecArray | null;
      let guard = 0;
      while ((m = re.exec(regexSample)) !== null && guard < 100) {
        guard += 1;
        matches.push(m[0]);
        if (m[0] === '') re.lastIndex += 1;
      }
      return { error: null, matches };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid regex', matches: [] };
    }
  }, [regexPattern, regexFlags, regexSample]);

  const decodedJwt = useMemo(() => {
    const parts = jwtToken.trim().split('.');
    if (parts.length < 2) return null;
    try {
      const decodePart = (b64: string) => {
        const pad = b64.replace(/-/g, '+').replace(/_/g, '/');
        return JSON.parse(atob(pad));
      };
      return {
        header: decodePart(parts[0]),
        payload: decodePart(parts[1]),
      };
    } catch {
      return null;
    }
  }, [jwtToken]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'ai' as LabTab, label: 'AI Code Doctor', icon: Sparkles },
          { id: 'json' as LabTab, label: 'JSON Formatter', icon: Braces },
          { id: 'regex' as LabTab, label: 'Regex Lab', icon: Code2 },
          { id: 'tools' as LabTab, label: 'Base64 / JWT / UUID', icon: KeyRound },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-all min-h-[38px] ${
                activeTab === t.id
                  ? 'india-glow-cta text-white'
                  : 'india-cosmic-card bg-white dark:bg-[#081534]/90 text-slate-700 dark:text-sky-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'ai' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6 india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/90 p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'explain', label: 'Explain' },
                  { id: 'debug', label: 'Fix Bugs' },
                  { id: 'optimize', label: 'Optimize' },
                  { id: 'convert', label: 'Convert' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setAiTask(t.id)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                    aiTask === t.id
                      ? 'india-glow-cta text-white'
                      : 'bg-slate-100 dark:bg-[#0D1E49] text-slate-700 dark:text-sky-100'
                  }`}
                >
                  {t.label}
                </button>
              ))}
              {aiTask === 'convert' && (
                <select
                  value={targetLang}
                  onChange={(e) => setTargetLang(e.target.value)}
                  className="h-8 px-2.5 rounded-full border border-sky-400/30 bg-slate-50 dark:bg-[#040E27] text-xs text-slate-900 dark:text-white"
                >
                  {['Python', 'TypeScript', 'JavaScript', 'Java', 'C++', 'Go', 'SQL'].map((l) => (
                    <option key={l} value={l}>
                      To {l}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <textarea
              rows={11}
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="Paste any code, bug, SQL query, or stack trace..."
              className="w-full p-3 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#030B20] font-mono text-xs text-slate-900 dark:text-sky-100 focus:outline-none focus:ring-2 focus:ring-cyan-400/40"
            />

            <button
              type="button"
              disabled={aiBusy || !codeInput.trim()}
              onClick={() => void handleRunCodeAi()}
              className="w-full h-10 rounded-full india-glow-cta text-white text-xs font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-2"
            >
              {aiBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              <span>{aiBusy ? 'Analyzing Code...' : 'Run AI Code Lab'}</span>
            </button>
          </div>

          <div className="lg:col-span-6 india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/90 p-4 max-h-[460px] overflow-y-auto">
            {aiError && (
              <div className="rounded-xl border border-rose-400/40 bg-rose-500/10 p-3 text-xs text-rose-400 mb-3">
                {aiError}
              </div>
            )}
            {aiResult ? (
              <MarkdownRenderer content={aiResult} />
            ) : (
              <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center text-slate-500 dark:text-sky-200/75 gap-2">
                <Wrench className="w-8 h-8 text-cyan-400/75" />
                <p className="text-sm font-semibold">Paste code on the left & tap Run AI Code Lab</p>
                <p className="text-xs max-w-xs">Debug errors, explain complex logic, optimize performance, or convert between languages.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'json' && (
        <div className="india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/90 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleJsonAction('pretty')}
                className="rounded-full india-glow-cta px-4 py-1.5 text-xs font-semibold text-white"
              >
                Format & Validate
              </button>
              <button
                type="button"
                onClick={() => handleJsonAction('minify')}
                className="rounded-full border border-sky-400/35 px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-sky-100"
              >
                Minify
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(jsonInput);
                    setCopiedJson(true);
                    setTimeout(() => setCopiedJson(false), 1600);
                  } catch {
                    // ignore
                  }
                }}
                className="rounded-full border border-sky-400/35 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-sky-100 inline-flex items-center gap-1"
              >
                {copiedJson ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedJson ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            {jsonMsg && (
              <span
                className={`text-xs font-semibold ${
                  jsonMsg.ok ? 'text-emerald-500' : 'text-rose-400'
                }`}
              >
                {jsonMsg.text}
              </span>
            )}
          </div>
          <textarea
            rows={12}
            value={jsonInput}
            onChange={(e) => setJsonInput(e.target.value)}
            className="w-full p-3 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#030B20] font-mono text-xs text-slate-900 dark:text-sky-100"
          />
        </div>
      )}

      {activeTab === 'regex' && (
        <div className="india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/90 p-4 space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {REGEX_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setRegexPattern(p.pattern);
                  setRegexSample(p.sample);
                }}
                className="rounded-full bg-slate-100 dark:bg-[#0D1E49] px-3 py-1 text-xs font-semibold text-slate-700 dark:text-sky-100 hover:border-cyan-400 border border-transparent"
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={regexPattern}
              onChange={(e) => setRegexPattern(e.target.value)}
              placeholder="Regex pattern..."
              className="flex-1 h-10 px-3 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#030B20] font-mono text-xs text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={regexFlags}
              onChange={(e) => setRegexFlags(e.target.value.replace(/[^gimsuy]/g, ''))}
              placeholder="Flags"
              className="w-20 h-10 px-3 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#030B20] font-mono text-xs text-center text-slate-900 dark:text-white"
            />
          </div>

          <textarea
            rows={4}
            value={regexSample}
            onChange={(e) => setRegexSample(e.target.value)}
            placeholder="Test string..."
            className="w-full p-3 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#030B20] font-mono text-xs text-slate-900 dark:text-sky-100"
          />

          {regexEval.error ? (
            <div className="text-xs text-rose-400 font-semibold">{regexEval.error}</div>
          ) : (
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-cyan-500">
                Matches found: {regexEval.matches.length}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {regexEval.matches.map((m, idx) => (
                  <span
                    key={`${m}-${idx}`}
                    className="rounded-lg bg-emerald-500/15 border border-emerald-500/35 px-2.5 py-1 font-mono text-xs text-emerald-400"
                  >
                    {m}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'tools' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/90 p-4 space-y-3">
            <div className="text-xs font-bold text-slate-900 dark:text-white">Base64 & URL Encoder</div>
            <textarea
              rows={3}
              value={utilInput}
              onChange={(e) => setUtilInput(e.target.value)}
              className="w-full p-2.5 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#030B20] font-mono text-xs text-slate-900 dark:text-white"
            />
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  try {
                    setUtilOutput(btoa(unescape(encodeURIComponent(utilInput))));
                  } catch {
                    setUtilOutput('Encode failed');
                  }
                }}
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
              >
                Base64 Encode
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    setUtilOutput(decodeURIComponent(escape(atob(utilInput.trim()))));
                  } catch {
                    setUtilOutput('Invalid Base64 string');
                  }
                }}
                className="rounded-lg bg-slate-200 dark:bg-[#0D1E49] px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-sky-100"
              >
                Base64 Decode
              </button>
              <button
                type="button"
                onClick={() => setUtilOutput(encodeURIComponent(utilInput))}
                className="rounded-lg bg-slate-200 dark:bg-[#0D1E49] px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-sky-100"
              >
                URL Encode
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    setUtilOutput(decodeURIComponent(utilInput));
                  } catch {
                    setUtilOutput('Invalid URI sequence');
                  }
                }}
                className="rounded-lg bg-slate-200 dark:bg-[#0D1E49] px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-sky-100"
              >
                URL Decode
              </button>
            </div>
            {utilOutput && (
              <pre className="p-2.5 rounded-xl bg-slate-950 text-cyan-300 font-mono text-xs overflow-x-auto whitespace-pre-wrap break-all">
                {utilOutput}
              </pre>
            )}
          </div>

          <div className="india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/90 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900 dark:text-white">UUID v4 & JWT Inspector</span>
              <button
                type="button"
                onClick={() => setUuidVal(crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`)}
                className="rounded-full india-glow-cta px-3 py-1 text-[11px] font-semibold text-white"
              >
                New UUID
              </button>
            </div>
            <div className="rounded-xl bg-slate-950/85 px-3 py-2 font-mono text-xs text-emerald-400 select-all">
              {uuidVal}
            </div>
            <textarea
              rows={2}
              value={jwtToken}
              onChange={(e) => setJwtToken(e.target.value)}
              placeholder="Paste JWT token (header.payload.signature) to inspect claims locally..."
              className="w-full p-2.5 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#030B20] font-mono text-xs text-slate-900 dark:text-white"
            />
            {decodedJwt && (
              <pre className="p-2.5 rounded-xl bg-slate-950 text-sky-200 font-mono text-[11px] max-h-[150px] overflow-auto">
                {JSON.stringify(decodedJwt, null, 2)}
              </pre>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
