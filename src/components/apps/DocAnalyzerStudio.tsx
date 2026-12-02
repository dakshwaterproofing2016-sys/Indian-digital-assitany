import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  FileSpreadsheet,
  FileText,
  Loader2,
  Sparkles,
  Upload,
} from 'lucide-react';
import { MarkdownRenderer } from '../MarkdownRenderer';
import { resilientJsonFetch } from '../../utils/resilientFetch';
import { recordStreakAction } from '../../utils/superFeaturesStore';

interface DocAnalyzerStudioProps {
  language: string;
}

interface ParsedCsvSummary {
  headers: string[];
  rows: string[][];
  numericTotals: Array<{ col: string; sum: number; max: number }>;
  netCashflow?: { credit: number; debit: number; net: number };
}

function parseCsvPreview(raw: string): ParsedCsvSummary | null {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 300);
  if (lines.length < 2) return null;
  const splitLine = (line: string) =>
    line.split(',').map((c) => c.replace(/^"|"$/g, '').trim());
  const headers = splitLine(lines[0]);
  if (headers.length < 2) return null;
  const rows = lines.slice(1).map(splitLine);
  const numericTotals: Array<{ col: string; sum: number; max: number }> = [];

  let creditSum = 0;
  let debitSum = 0;
  let hasBankCols = false;

  headers.forEach((col, colIdx) => {
    let sum = 0;
    let max = -Infinity;
    let numericCount = 0;
    for (const r of rows) {
      const rawVal = (r[colIdx] || '').replace(/[₹$,\s]/g, '');
      const num = Number(rawVal);
      if (rawVal && Number.isFinite(num)) {
        sum += num;
        if (num > max) max = num;
        numericCount += 1;
      }
    }
    if (numericCount >= Math.max(2, Math.floor(rows.length * 0.3))) {
      numericTotals.push({ col, sum, max });
      if (/credit|income|jama|deposit/i.test(col)) {
        creditSum += sum;
        hasBankCols = true;
      } else if (/debit|expense|kharch|withdraw/i.test(col)) {
        debitSum += sum;
        hasBankCols = true;
      }
    }
  });

  return {
    headers,
    rows: rows.slice(0, 12),
    numericTotals,
    ...(hasBankCols ? { netCashflow: { credit: creditSum, debit: debitSum, net: creditSum - debitSum } } : {}),
  };
}

interface QaTurn {
  id: string;
  question: string;
  answer: string;
}

export const DocAnalyzerStudio: React.FC<DocAnalyzerStudioProps> = ({ language }) => {
  const [fileName, setFileName] = useState('');
  const [textContent, setTextContent] = useState('');
  const [base64Data, setBase64Data] = useState('');
  const [mimeType, setMimeType] = useState('');
  const [question, setQuestion] = useState('');
  const [turns, setTurns] = useState<QaTurn[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const csvStats = useMemo(() => parseCsvPreview(textContent), [textContent]);

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setFileName(file.name);
    setTurns([]);

    const isTextOrCsv =
      file.type.startsWith('text/') ||
      /\.(csv|tsv|txt|md|json|log)$/i.test(file.name);

    if (isTextOrCsv) {
      const reader = new FileReader();
      reader.onload = () => {
        setTextContent(String(reader.result || '').slice(0, 80000));
        setBase64Data('');
        setMimeType('');
      };
      reader.readAsText(file);
    } else {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        const comma = res.indexOf(',');
        setBase64Data(comma >= 0 ? res.slice(comma + 1) : res);
        setMimeType(file.type || 'application/pdf');
        setTextContent('');
      };
      reader.readAsDataURL(file);
    }
  };

  const runAnalysis = async (customQ?: string) => {
    if (!textContent.trim() && !base64Data.trim()) {
      setError('Pehle koi PDF, CSV/Excel export, ya text paste/upload karein.');
      return;
    }
    const asked = (customQ ?? question).trim();
    setLoading(true);
    setError(null);
    try {
      const data = await resilientJsonFetch<{ analysis?: string; error?: string }>(
        '/api/features/analyze-doc',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: fileName || 'Pasted Document',
            textContent,
            base64Data,
            mimeType,
            question: asked,
            language,
          }),
        }
      );
      if (!data?.analysis) {
        throw new Error(data?.error || 'Document analysis failed.');
      }
      setTurns((prev) => [
        {
          id: `qa-${Date.now()}`,
          question: asked || 'Full Executive Summary, Key Amounts & Red Flags',
          answer: data.analysis!,
        },
        ...prev,
      ]);
      if (!customQ) setQuestion('');
      recordStreakAction('doc_analyst');
    } catch (err: any) {
      setError(err?.message || 'Document analyze karne me dikkat aayi.');
    } finally {
      setLoading(false);
    }
  };

  const loadSampleBankCsv = () => {
    setFileName('sample-bank-statement.csv');
    setBase64Data('');
    setMimeType('');
    setTextContent(
      [
        'Date,Description,Category,Debit_INR,Credit_INR',
        '2026-11-01,Salary Credit TechCorp,Income,0,48000',
        '2026-11-02,UPI-House Rent Landlord,Rent,12500,0',
        '2026-11-03,UPI-BigBasket Groceries,Grocery,2340,0',
        '2026-11-05,Auto-Debit Unknown App Fee,Fee,799,0',
        '2026-11-08,Swiggy Dinner Order,Food,680,0',
        '2026-11-11,UPI-Petrol Pump,Travel,1450,0',
        '2026-11-15,Late Payment Penalty Charge,Penalty,590,0',
      ].join('\n')
    );
    setTurns([]);
    setError(null);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 sm:p-5 space-y-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <span>Multi-Page PDF, Bank Statement &amp; CSV Analyzer</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Contract red flags, bank statement net cashflow, marksheet summary aur multi-question Q&amp;A.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadSampleBankCsv}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
            >
              Try Sample Statement
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 text-xs font-semibold min-h-[40px]"
            >
              <Upload className="w-4 h-4" />
              <span>Upload PDF / CSV / TXT</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.csv,.tsv,.txt,.md,.json,application/pdf,text/csv,text/plain"
              onChange={handleFilePick}
              className="hidden"
            />
          </div>
        </div>

        {fileName && (
          <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="font-semibold text-slate-900 dark:text-white truncate">{fileName}</span>
            </div>
            <span className="text-slate-500 dark:text-slate-400 shrink-0">
              {base64Data ? 'PDF Binary Ready' : `${textContent.length.toLocaleString()} chars`}
            </span>
          </div>
        )}

        {!base64Data && (
          <textarea
            rows={5}
            value={textContent}
            onChange={(e) => setTextContent(e.target.value)}
            placeholder="Yahan koi bhi multi-page agreement, bank statement text, marksheet data, ya CSV paste karein..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 p-3 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
          />
        )}

        {csvStats && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 p-3.5 space-y-3">
            {csvStats.netCashflow && (
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/60 dark:bg-emerald-950/25 px-3 py-2">
                  <div className="text-[11px] text-emerald-700 dark:text-emerald-400">Income / Credit</div>
                  <div className="text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                    ₹{csvStats.netCashflow.credit.toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/60 dark:bg-rose-950/25 px-3 py-2">
                  <div className="text-[11px] text-rose-700 dark:text-rose-400">Expense / Debit</div>
                  <div className="text-sm font-bold tabular-nums text-rose-700 dark:text-rose-300">
                    ₹{csvStats.netCashflow.debit.toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="rounded-xl border border-blue-200 dark:border-blue-900/50 bg-blue-50/60 dark:bg-blue-950/25 px-3 py-2">
                  <div className="text-[11px] text-blue-700 dark:text-blue-400">Net Savings</div>
                  <div className="text-sm font-bold tabular-nums text-blue-700 dark:text-blue-300">
                    ₹{csvStats.netCashflow.net.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
            )}

            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Instant Table Preview ({csvStats.headers.length} columns)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                    {csvStats.headers.map((h, idx) => (
                      <th key={idx} className="py-1.5 pr-3 font-semibold whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {csvStats.rows.slice(0, 6).map((row, rIdx) => (
                    <tr key={rIdx} className="border-b border-slate-100 dark:border-slate-800/70">
                      {csvStats.headers.map((_, cIdx) => (
                        <td key={cIdx} className="py-1.5 pr-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {row[cIdx] || '—'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Is file se koi bhi sawal poochhein (follow-up Q&A history save rahegi)"
            className="flex-1 h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
          />
          <button
            type="button"
            disabled={loading}
            onClick={() => runAnalysis()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white px-5 h-11 text-sm font-semibold shrink-0"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>{loading ? 'Analyzing...' : 'Ask / Analyze'}</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            'Find hidden penalties, fees & red flags',
            'Summarize in 5 simple Hinglish points',
            'Extract all dates, deadlines & amounts',
          ].map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => runAnalysis(q)}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-300 hover:border-blue-500/60"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {turns.map((turn) => (
        <div
          key={turn.id}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 sm:p-5 space-y-3 shadow-xs"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
            <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
              Q: {turn.question}
            </span>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(turn.answer).catch(() => {});
                setCopiedId(turn.id);
                setTimeout(() => setCopiedId(null), 1600);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 shrink-0"
            >
              {copiedId === turn.id ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedId === turn.id ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          <MarkdownRenderer content={turn.answer} />
        </div>
      ))}
    </div>
  );
};
