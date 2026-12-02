import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bold,
  CalendarPlus,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Loader2,
  Maximize2,
  Minimize2,
  Pin,
  Plus,
  Presentation,
  Printer,
  Rows3,
  Search,
  Sparkles,
  StickyNote,
  Trash2,
} from 'lucide-react';
import {
  CalendarEventItem,
  KeepNoteItem,
  LanguagePreference,
  LocalTaskItem,
} from '../../types/aether';
import { resilientJsonFetch } from '../../utils/resilientFetch';
import { MarkdownRenderer } from '../MarkdownRenderer';

/* -------------------------------------------------------------------------- */
/* 1. INDIA DOCS                                                              */
/* -------------------------------------------------------------------------- */

interface DocsAppProps {
  language: LanguagePreference;
  onError: (msg: string | null) => void;
}

export const DocsApp: React.FC<DocsAppProps> = ({ language, onError }) => {
  const [docTitle, setDocTitle] = useState('Untitled Document');
  const [docsPrompt, setDocsPrompt] = useState('');
  const [docsContent, setDocsContent] = useState('');
  const [docsLoading, setDocsLoading] = useState(false);
  const [viewMode, setViewMode] = useState<'edit' | 'preview'>('edit');
  const [copied, setCopied] = useState(false);
  const editorRef = useRef<HTMLTextAreaElement | null>(null);

  const stats = useMemo(() => {
    const trimmed = docsContent.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    const chars = docsContent.length;
    return { words, chars };
  }, [docsContent]);

  const insertFormatting = (prefix: string, suffix = '') => {
    const el = editorRef.current;
    if (!el) {
      setDocsContent((prev) => `${prev}${prev ? '\n' : ''}${prefix}`);
      return;
    }
    const start = el.selectionStart ?? docsContent.length;
    const end = el.selectionEnd ?? docsContent.length;
    const selected = docsContent.slice(start, end);
    const next =
      docsContent.slice(0, start) + prefix + selected + suffix + docsContent.slice(end);
    setDocsContent(next);
    setViewMode('edit');
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + prefix.length + selected.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const runDocsAI = async (instruction: string) => {
    if (!instruction.trim()) return;
    setDocsLoading(true);
    onError(null);
    try {
      const fullPrompt = docsContent.trim()
        ? `${instruction}\n\nExisting document content:\n${docsContent}`
        : instruction;
      const res = await resilientJsonFetch<{ output: string }>('/api/apps/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appType: 'docs', prompt: fullPrompt, language }),
      });
      setDocsContent(res.output);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Document generation failed.');
    } finally {
      setDocsLoading(false);
    }
  };

  const handleGenerateDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    await runDocsAI(docsPrompt);
  };

  const handleCopyDoc = async () => {
    if (!docsContent) return;
    try {
      await navigator.clipboard.writeText(docsContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadDoc = () => {
    const blob = new Blob([`# ${docTitle}\n\n${docsContent}`], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(docTitle || 'india-document').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-hidden">
      {/* Document Header Bar */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="w-9 h-9 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <input
            type="text"
            value={docTitle}
            onChange={(e) => setDocTitle(e.target.value)}
            aria-label="Document title"
            className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white bg-transparent border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-blue-600 focus:outline-none rounded-lg px-2 py-1 min-w-0 w-full max-w-xs"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums px-2 whitespace-nowrap">
            {stats.words} words · {stats.chars} chars
          </span>
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-950">
            <button
              type="button"
              onClick={() => setViewMode('edit')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                viewMode === 'edit'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => setViewMode('preview')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap inline-flex items-center gap-1 transition-colors ${
                viewMode === 'preview'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview</span>
            </button>
          </div>
          <button
            type="button"
            onClick={handleCopyDoc}
            disabled={!docsContent}
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Print</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadDoc}
            disabled={!docsContent}
            className="h-9 px-3 rounded-lg bg-sky-600 text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-sky-700 disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>
        </div>
      </div>

      {/* Formatting Toolbar */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center gap-1 overflow-x-auto">
        <button
          type="button"
          onClick={() => insertFormatting('## ')}
          title="Heading"
          className="min-w-[36px] h-9 px-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
        >
          <Heading2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => insertFormatting('**', '**')}
          title="Bold"
          className="min-w-[36px] h-9 px-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
        >
          <Bold className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => insertFormatting('*', '*')}
          title="Italic"
          className="min-w-[36px] h-9 px-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
        >
          <Italic className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => insertFormatting('\n- ')}
          title="Bullet List"
          className="min-w-[36px] h-9 px-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
        >
          <List className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => insertFormatting('\n1. ')}
          title="Numbered List"
          className="min-w-[36px] h-9 px-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
        >
          <ListOrdered className="w-4 h-4" />
        </button>
        <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1 shrink-0" />
        {docsContent.trim() && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={docsLoading}
              onClick={() => void runDocsAI('Polish grammar, clarity, and structure cleanly while preserving all details.')}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Improve Writing
            </button>
            <button
              type="button"
              disabled={docsLoading}
              onClick={() => void runDocsAI('Create a crisp executive summary of this document at the top followed by concise bullet points.')}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Summarize
            </button>
          </div>
        )}
      </div>

      {/* AI Draft Bar */}
      <form
        onSubmit={handleGenerateDoc}
        className="px-4 py-3 bg-slate-100/80 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-2"
      >
        <input
          type="text"
          value={docsPrompt}
          onChange={(e) => setDocsPrompt(e.target.value)}
          placeholder="Ask INDIA to draft a leave application, business letter, resume, essay, or contract..."
          className="flex-1 h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
        />
        <button
          type="submit"
          disabled={docsLoading || !docsPrompt.trim()}
          className="h-10 px-4 rounded-xl bg-sky-600 text-white text-xs sm:text-sm font-medium hover:bg-sky-700 disabled:opacity-50 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
        >
          {docsLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          <span>{docsLoading ? 'Writing...' : 'Draft with INDIA'}</span>
        </button>
      </form>

      {/* Paper Page Canvas */}
      <div className="p-4 sm:p-8 bg-slate-100 dark:bg-slate-950">
        <div className="mx-auto max-w-3xl min-h-[460px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm p-6 sm:p-10">
          {viewMode === 'edit' ? (
            <textarea
              ref={editorRef}
              rows={16}
              value={docsContent}
              onChange={(e) => setDocsContent(e.target.value)}
              placeholder="Start typing your document here, or use the INDIA Draft bar above..."
              className="w-full min-h-[400px] bg-transparent text-sm sm:text-[15px] text-slate-900 dark:text-slate-100 leading-relaxed focus:outline-none resize-y"
            />
          ) : docsContent.trim() ? (
            <MarkdownRenderer content={docsContent} />
          ) : (
            <p className="text-sm text-slate-400">
              Document is empty. Switch to Edit or use Draft with INDIA above.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. INDIA SHEETS                                                            */
/* -------------------------------------------------------------------------- */

interface SheetsAppProps {
  language: LanguagePreference;
  onError: (msg: string | null) => void;
}

const DEFAULT_SHEET = {
  title: 'Monthly Budget Sheet',
  headers: ['Item', 'Category', 'Amount (INR)', 'Notes'],
  rows: [
    ['Groceries & Kitchen', 'Household', '8500', 'Monthly supplies'],
    ['Electricity & Wi-Fi', 'Utilities', '2400', 'Auto-pay'],
    ['Travel & Fuel', 'Transport', '3200', 'Commute'],
    ['Savings Goal', 'Savings', '10000', 'Emergency fund'],
  ],
};

function colIndexToLetter(index: number): string {
  let n = index;
  let s = '';
  while (n >= 0) {
    s = String.fromCharCode((n % 26) + 65) + s;
    n = Math.floor(n / 26) - 1;
  }
  return s;
}

export const SheetsApp: React.FC<SheetsAppProps> = ({ language, onError }) => {
  const [sheetsPrompt, setSheetsPrompt] = useState('');
  const [sheetsData, setSheetsData] = useState<{
    title: string;
    headers: string[];
    rows: string[][];
  }>(DEFAULT_SHEET);
  const [sheetsLoading, setSheetsLoading] = useState(false);
  const [selectedCell, setSelectedCell] = useState<{ r: number; c: number }>({ r: 0, c: 2 });

  const handleGenerateSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sheetsPrompt.trim()) return;
    setSheetsLoading(true);
    onError(null);
    try {
      const res = await resilientJsonFetch<{
        title: string;
        headers: string[];
        rows: string[][];
      }>('/api/apps/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appType: 'sheets', prompt: sheetsPrompt, language }),
      });
      if (Array.isArray(res.headers) && Array.isArray(res.rows)) {
        setSheetsData(res);
        setSelectedCell({ r: 0, c: 0 });
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Spreadsheet generation failed.');
    } finally {
      setSheetsLoading(false);
    }
  };

  const addRow = () => {
    setSheetsData((prev) => ({
      ...prev,
      rows: [...prev.rows, prev.headers.map(() => '')],
    }));
  };

  const addColumn = () => {
    setSheetsData((prev) => ({
      ...prev,
      headers: [...prev.headers, `Column ${colIndexToLetter(prev.headers.length)}`],
      rows: prev.rows.map((r) => [...r, '']),
    }));
  };

  const deleteRow = (rowIdx: number) => {
    setSheetsData((prev) => ({
      ...prev,
      rows: prev.rows.filter((_, idx) => idx !== rowIdx),
    }));
  };

  const handleDownloadCSV = () => {
    const escapeCell = (val: string) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const lines = [
      sheetsData.headers.map(escapeCell).join(','),
      ...sheetsData.rows.map((r) => r.map(escapeCell).join(',')),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(sheetsData.title || 'india-sheet').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeColStats = useMemo(() => {
    const nums = sheetsData.rows
      .map((r) => Number(String(r[selectedCell.c] ?? '').replace(/[^0-9.-]/g, '')))
      .filter((n) => Number.isFinite(n) && String(sheetsData.rows[0]?.[selectedCell.c] ?? '').trim() !== '');
    if (nums.length === 0) return null;
    const sum = nums.reduce((a, b) => a + b, 0);
    return { count: nums.length, sum, avg: sum / nums.length };
  }, [sheetsData.rows, selectedCell.c]);

  const activeCellValue =
    selectedCell.r === -1
      ? sheetsData.headers[selectedCell.c] ?? ''
      : sheetsData.rows[selectedCell.r]?.[selectedCell.c] ?? '';

  const updateActiveCellFromBar = (val: string) => {
    if (selectedCell.r === -1) {
      setSheetsData((prev) => ({
        ...prev,
        headers: prev.headers.map((h, i) => (i === selectedCell.c ? val : h)),
      }));
    } else {
      setSheetsData((prev) => ({
        ...prev,
        rows: prev.rows.map((row, ri) =>
          ri === selectedCell.r ? row.map((cell, ci) => (ci === selectedCell.c ? val : cell)) : row
        ),
      }));
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
      {/* Sheets Header Toolbar */}
      <div className="border-b border-slate-200 dark:border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="w-9 h-9 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <input
            type="text"
            value={sheetsData.title}
            onChange={(e) => setSheetsData((prev) => ({ ...prev, title: e.target.value }))}
            aria-label="Spreadsheet title"
            className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white bg-transparent border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-emerald-600 focus:outline-none rounded-lg px-2 py-1 min-w-0 w-full max-w-xs"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={addRow}
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Rows3 className="w-3.5 h-3.5" />
            <span>+ Row</span>
          </button>
          <button
            type="button"
            onClick={addColumn}
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Columns3 className="w-3.5 h-3.5" />
            <span>+ Column</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadCSV}
            className="h-9 px-3.5 rounded-lg bg-emerald-600 text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-emerald-700 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* AI Table Generator Bar */}
      <form
        onSubmit={handleGenerateSheet}
        className="px-4 py-2.5 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-2"
      >
        <input
          type="text"
          value={sheetsPrompt}
          onChange={(e) => setSheetsPrompt(e.target.value)}
          placeholder="Generate any spreadsheet with INDIA (e.g. Study timetable, weekly habit tracker, crop calendar)..."
          className="flex-1 h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
        />
        <button
          type="submit"
          disabled={sheetsLoading || !sheetsPrompt.trim()}
          className="h-10 px-4 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-medium hover:bg-emerald-700 disabled:opacity-50 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
        >
          {sheetsLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          <span>{sheetsLoading ? 'Building...' : 'Build Sheet'}</span>
        </button>
      </form>

      {/* Formula / Cell Edit Bar */}
      <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3 bg-white dark:bg-slate-900">
        <span className="text-xs font-mono font-semibold text-slate-500 dark:text-slate-400 w-12 text-center border-r border-slate-200 dark:border-slate-700 pr-2 tabular-nums">
          {colIndexToLetter(selectedCell.c)}
          {selectedCell.r === -1 ? 'H' : selectedCell.r + 1}
        </span>
        <span className="text-xs font-mono italic text-slate-400">fx</span>
        <input
          type="text"
          value={activeCellValue}
          onChange={(e) => updateActiveCellFromBar(e.target.value)}
          placeholder="Cell value..."
          className="flex-1 text-xs sm:text-sm text-slate-900 dark:text-white bg-transparent focus:outline-none"
        />
      </div>

      {/* Spreadsheet Grid */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-slate-100 dark:bg-slate-800/90 text-slate-500 dark:text-slate-400">
              <th className="w-10 border-b border-r border-slate-200 dark:border-slate-700 py-1.5 text-center font-mono text-[11px]" />
              {sheetsData.headers.map((_, cIdx) => (
                <th
                  key={cIdx}
                  className={`border-b border-r border-slate-200 dark:border-slate-700 py-1.5 px-2 text-center font-mono text-[11px] font-semibold ${
                    selectedCell.c === cIdx
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                      : ''
                  }`}
                >
                  {colIndexToLetter(cIdx)}
                </th>
              ))}
              <th className="w-9 border-b border-slate-200 dark:border-slate-700" />
            </tr>
            <tr className="bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100">
              <th className="border-b border-r border-slate-200 dark:border-slate-700 py-2 text-center font-mono text-[11px] text-slate-400">
                H
              </th>
              {sheetsData.headers.map((h, cIdx) => (
                <th
                  key={cIdx}
                  className="border-b border-r border-slate-200 dark:border-slate-700 p-0 min-w-[130px]"
                >
                  <input
                    type="text"
                    value={h}
                    onFocus={() => setSelectedCell({ r: -1, c: cIdx })}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSheetsData((prev) => ({
                        ...prev,
                        headers: prev.headers.map((col, i) => (i === cIdx ? val : col)),
                      }));
                    }}
                    className="w-full px-2.5 py-2 font-semibold bg-transparent focus:outline-none focus:bg-emerald-50/50 dark:focus:bg-emerald-950/30"
                  />
                </th>
              ))}
              <th className="border-b border-slate-200 dark:border-slate-700" />
            </tr>
          </thead>
          <tbody>
            {sheetsData.rows.map((row, rIdx) => (
              <tr
                key={rIdx}
                className="group hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
              >
                <td className="border-b border-r border-slate-200 dark:border-slate-800 text-center font-mono text-[11px] text-slate-400 bg-slate-50 dark:bg-slate-900/80 tabular-nums">
                  {rIdx + 1}
                </td>
                {sheetsData.headers.map((_, cIdx) => {
                  const isFocused = selectedCell.r === rIdx && selectedCell.c === cIdx;
                  return (
                    <td
                      key={cIdx}
                      className={`border-b border-r border-slate-200 dark:border-slate-800 p-0 ${
                        isFocused ? 'ring-2 ring-inset ring-emerald-600' : ''
                      }`}
                    >
                      <input
                        type="text"
                        value={row[cIdx] ?? ''}
                        onFocus={() => setSelectedCell({ r: rIdx, c: cIdx })}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSheetsData((prev) => ({
                            ...prev,
                            rows: prev.rows.map((r, ri) =>
                              ri === rIdx ? r.map((cell, ci) => (ci === cIdx ? val : cell)) : r
                            ),
                          }));
                        }}
                        className="w-full px-2.5 py-2 text-slate-900 dark:text-slate-100 bg-transparent focus:outline-none tabular-nums"
                      />
                    </td>
                  );
                })}
                <td className="border-b border-slate-200 dark:border-slate-800 text-center">
                  <button
                    type="button"
                    onClick={() => deleteRow(rIdx)}
                    aria-label="Delete row"
                    className="p-1.5 text-slate-400 hover:text-red-500 opacity-60 group-hover:opacity-100"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Bottom Summary Status Bar */}
      <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
        <span>
          {sheetsData.rows.length} rows · {sheetsData.headers.length} columns
        </span>
        {activeColStats && (
          <span>
            Col {colIndexToLetter(selectedCell.c)}: SUM ={' '}
            <strong className="text-slate-800 dark:text-slate-200">
              {activeColStats.sum.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
            </strong>{' '}
            · AVG ={' '}
            <strong className="text-slate-800 dark:text-slate-200">
              {activeColStats.avg.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
            </strong>
          </span>
        )}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. INDIA SLIDES                                                            */
/* -------------------------------------------------------------------------- */

interface SlidesAppProps {
  language: LanguagePreference;
  onError: (msg: string | null) => void;
}

export const SlidesApp: React.FC<SlidesAppProps> = ({ language, onError }) => {
  const [slidesPrompt, setSlidesPrompt] = useState('');
  const [slidesDeck, setSlidesDeck] = useState<{ title: string; html: string } | null>(null);
  const [slidesLoading, setSlidesLoading] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  const handleGenerateSlides = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slidesPrompt.trim()) return;
    setSlidesLoading(true);
    onError(null);
    try {
      const res = await resilientJsonFetch<{ title: string; html: string }>('/api/apps/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appType: 'slides', prompt: slidesPrompt, language }),
      });
      setSlidesDeck(res);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Slides generation failed.');
    } finally {
      setSlidesLoading(false);
    }
  };

  const handleDownloadDeck = () => {
    if (!slidesDeck) return;
    const blob = new Blob([slidesDeck.html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(slidesDeck.title || 'india-slides').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
      <div className="border-b border-slate-200 dark:border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Presentation className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
              {slidesDeck ? slidesDeck.title : 'Untitled Presentation'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Interactive 16:9 widescreen slide deck studio
            </p>
          </div>
        </div>

        {slidesDeck && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFullscreen(true)}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Present</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadDeck}
              className="h-9 px-3.5 rounded-lg bg-amber-600 text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-amber-700 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download HTML</span>
            </button>
          </div>
        )}
      </div>

      <form
        onSubmit={handleGenerateSlides}
        className="px-4 py-3 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-2"
      >
        <input
          type="text"
          value={slidesPrompt}
          onChange={(e) => setSlidesPrompt(e.target.value)}
          placeholder="Presentation topic (e.g. Startup Pitch Deck, Digital India Future, Solar Energy)..."
          className="flex-1 h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
        />
        <button
          type="submit"
          disabled={slidesLoading || !slidesPrompt.trim()}
          className="h-10 px-5 rounded-xl bg-amber-600 text-white text-xs sm:text-sm font-medium hover:bg-amber-700 disabled:opacity-50 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
        >
          {slidesLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          <span>{slidesLoading ? 'Designing Slides...' : 'Create 6-Slide Deck'}</span>
        </button>
      </form>

      <div className="p-4 sm:p-6 bg-slate-100 dark:bg-slate-950">
        {slidesDeck ? (
          <div className="mx-auto max-w-4xl aspect-video rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-950 shadow-sm">
            <iframe
              title={slidesDeck.title}
              sandbox="allow-scripts"
              srcDoc={slidesDeck.html}
              className="w-full h-full border-0"
            />
          </div>
        ) : (
          <div className="mx-auto max-w-4xl aspect-video rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 flex flex-col items-center justify-center p-6 text-center space-y-4">
            <div className="space-y-1 max-w-md">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Create a Presentation in Seconds
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Enter any topic above or click a quick preset to generate an interactive 6-slide presentation.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {[
                'Startup Pitch Deck',
                'Artificial Intelligence in Everyday Life',
                'Climate & Renewable Energy in India',
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setSlidesPrompt(preset)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {fullscreen && slidesDeck && (
        <div className="fixed inset-0 z-50 bg-slate-950 flex flex-col">
          <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between text-white">
            <span className="text-sm font-semibold truncate">{slidesDeck.title}</span>
            <button
              type="button"
              onClick={() => setFullscreen(false)}
              className="h-9 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span>Exit Present</span>
            </button>
          </div>
          <iframe
            title={`${slidesDeck.title} Fullscreen`}
            sandbox="allow-scripts"
            srcDoc={slidesDeck.html}
            className="flex-1 w-full border-0"
          />
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. INDIA KEEP & TASKS                                                      */
/* -------------------------------------------------------------------------- */

const NOTE_COLORS: {
  id: NonNullable<KeepNoteItem['color']>;
  label: string;
  cardClass: string;
  swatchClass: string;
}[] = [
  {
    id: 'default',
    label: 'Default',
    cardClass: 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800',
    swatchClass: 'bg-slate-200 dark:bg-slate-700',
  },
  {
    id: 'amber',
    label: 'Amber',
    cardClass: 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/60',
    swatchClass: 'bg-amber-400',
  },
  {
    id: 'emerald',
    label: 'Mint',
    cardClass: 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/60',
    swatchClass: 'bg-emerald-400',
  },
  {
    id: 'sky',
    label: 'Sky',
    cardClass: 'bg-sky-50 dark:bg-sky-950/30 border-sky-200 dark:border-sky-900/60',
    swatchClass: 'bg-sky-400',
  },
  {
    id: 'rose',
    label: 'Rose',
    cardClass: 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/60',
    swatchClass: 'bg-rose-400',
  },
  {
    id: 'violet',
    label: 'Lavender',
    cardClass: 'bg-violet-50 dark:bg-violet-950/30 border-violet-200 dark:border-violet-900/60',
    swatchClass: 'bg-violet-400',
  },
];

export const KeepTasksApp: React.FC = () => {
  const [notes, setNotes] = useState<KeepNoteItem[]>(() => {
    try {
      const raw = localStorage.getItem('aether_keep_notes_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [noteColor, setNoteColor] = useState<NonNullable<KeepNoteItem['color']>>('amber');
  const [notePinned, setNotePinned] = useState(false);
  const [noteSearch, setNoteSearch] = useState('');

  const [tasks, setTasks] = useState<LocalTaskItem[]>(() => {
    try {
      const raw = localStorage.getItem('aether_tasks_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [taskInput, setTaskInput] = useState('');
  const [taskFilter, setTaskFilter] = useState<'all' | 'active' | 'done'>('all');

  useEffect(() => {
    try {
      localStorage.setItem('aether_keep_notes_v1', JSON.stringify(notes));
    } catch {
      // ignore
    }
  }, [notes]);

  useEffect(() => {
    try {
      localStorage.setItem('aether_tasks_v1', JSON.stringify(tasks));
    } catch {
      // ignore
    }
  }, [tasks]);

  const filteredNotes = useMemo(() => {
    const q = noteSearch.trim().toLowerCase();
    const list = q
      ? notes.filter(
          (n) => n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q)
        )
      : notes;
    return [...list].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  }, [notes, noteSearch]);

  const filteredTasks = useMemo(() => {
    if (taskFilter === 'active') return tasks.filter((t) => !t.done);
    if (taskFilter === 'done') return tasks.filter((t) => t.done);
    return tasks;
  }, [tasks, taskFilter]);

  const doneCount = tasks.filter((t) => t.done).length;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Keep Notes Workspace */}
      <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <StickyNote className="w-5 h-5 text-amber-500" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Keep Notes
            </h2>
          </div>
          <div className="relative flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={noteSearch}
              onChange={(e) => setNoteSearch(e.target.value)}
              placeholder="Search notes..."
              className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
            />
          </div>
        </div>

        {/* Take a Note Box */}
        <div
          className={`rounded-xl border p-3.5 space-y-2.5 transition-colors ${
            NOTE_COLORS.find((c) => c.id === noteColor)?.cardClass || NOTE_COLORS[0].cardClass
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <input
              type="text"
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
              placeholder="Title"
              className="flex-1 bg-transparent text-sm font-semibold text-slate-900 dark:text-white focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setNotePinned((p) => !p)}
              title="Pin note"
              className={`p-1.5 rounded-lg transition-colors ${
                notePinned
                  ? 'text-amber-600 bg-amber-500/15'
                  : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              <Pin className="w-4 h-4" />
            </button>
          </div>
          <textarea
            rows={2}
            value={noteBody}
            onChange={(e) => setNoteBody(e.target.value)}
            placeholder="Take a note..."
            className="w-full bg-transparent text-xs sm:text-sm text-slate-700 dark:text-slate-200 resize-none focus:outline-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1.5">
              {NOTE_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setNoteColor(c.id)}
                  title={c.label}
                  aria-label={`Color ${c.label}`}
                  className={`w-5 h-5 rounded-full ${c.swatchClass} ${
                    noteColor === c.id ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white' : ''
                  }`}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                if (!noteTitle.trim() && !noteBody.trim()) return;
                setNotes((prev) => [
                  {
                    id: `n-${Date.now()}`,
                    title: noteTitle.trim() || 'Quick Note',
                    body: noteBody.trim(),
                    updatedAt: Date.now(),
                    pinned: notePinned,
                    color: noteColor,
                  },
                  ...prev,
                ]);
                setNoteTitle('');
                setNoteBody('');
                setNotePinned(false);
              }}
              className="h-9 px-4 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Save Note</span>
            </button>
          </div>
        </div>

        {/* Notes Masonry / Cards Grid */}
        {filteredNotes.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">
            Notes you add appear here with custom color tags and pins.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filteredNotes.map((n) => {
              const colorMeta = NOTE_COLORS.find((c) => c.id === n.color) || NOTE_COLORS[0];
              return (
                <div
                  key={n.id}
                  className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2.5 ${colorMeta.cardClass}`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-white break-words">
                        {n.title}
                      </h4>
                      <button
                        type="button"
                        onClick={() =>
                          setNotes((prev) =>
                            prev.map((item) =>
                              item.id === n.id ? { ...item, pinned: !item.pinned } : item
                            )
                          )
                        }
                        aria-label="Toggle pin"
                        className={`p-1 rounded-md shrink-0 ${
                          n.pinned ? 'text-amber-600' : 'text-slate-400 hover:text-slate-600'
                        }`}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {n.body && (
                      <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-words">
                        {n.body}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {new Date(n.updatedAt).toLocaleDateString()}
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotes((prev) => prev.filter((item) => item.id !== n.id))}
                      className="p-1 text-slate-400 hover:text-red-500"
                      aria-label="Delete note"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Tasks Checklist Workspace */}
      <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4 h-fit">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckSquare className="w-5 h-5 text-blue-600" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Tasks</h2>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {doneCount} / {tasks.length} done
          </span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!taskInput.trim()) return;
            setTasks((prev) => [
              { id: `t-${Date.now()}`, title: taskInput.trim(), done: false },
              ...prev,
            ]);
            setTaskInput('');
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={taskInput}
            onChange={(e) => setTaskInput(e.target.value)}
            placeholder="Add a task..."
            className="flex-1 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm"
          />
          <button
            type="submit"
            className="h-10 px-4 rounded-xl bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 whitespace-nowrap"
          >
            Add Task
          </button>
        </form>

        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-950">
          {(['all', 'active', 'done'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setTaskFilter(tab)}
              className={`px-3 py-1 rounded-md text-xs font-medium capitalize transition-colors ${
                taskFilter === tab
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="space-y-1.5">
          {filteredTasks.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">No tasks in this view.</div>
          ) : (
            filteredTasks.map((task) => (
              <div
                key={task.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 flex items-center justify-between gap-2 min-h-[44px]"
              >
                <button
                  type="button"
                  onClick={() =>
                    setTasks((prev) =>
                      prev.map((t) => (t.id === task.id ? { ...t, done: !t.done } : t))
                    )
                  }
                  className="flex items-center gap-2.5 text-left flex-1 min-w-0"
                >
                  <span
                    className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                      task.done
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'border-slate-300 dark:border-slate-600'
                    }`}
                  >
                    {task.done && <Check className="w-3 h-3" />}
                  </span>
                  <span
                    className={`text-xs sm:text-sm truncate ${
                      task.done ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {task.title}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setTasks((prev) => prev.filter((t) => t.id !== task.id))}
                  className="p-1.5 text-slate-400 hover:text-red-500"
                  aria-label="Delete task"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 5. INDIA CALENDAR                                                          */
/* -------------------------------------------------------------------------- */

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const CalendarApp: React.FC = () => {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [viewMonth, setViewMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [calDate, setCalDate] = useState(todayStr);
  const [calTitle, setCalTitle] = useState('');
  const [calTime, setCalTime] = useState('10:00');
  const [calDurationMin, setCalDurationMin] = useState(60);
  const [calLocation, setCalLocation] = useState('');
  const [calDesc, setCalDesc] = useState('');

  const [events, setEvents] = useState<CalendarEventItem[]>(() => {
    try {
      const raw = localStorage.getItem('aether_calendar_events_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('aether_calendar_events_v1', JSON.stringify(events));
    } catch {
      // ignore
    }
  }, [events]);

  const calendarCells = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDayIdx = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: { dateStr: string | null; dayNum: number | null }[] = [];
    for (let i = 0; i < firstDayIdx; i++) cells.push({ dateStr: null, dayNum: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(month + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      cells.push({ dateStr: `${year}-${mm}-${dd}`, dayNum: d });
    }
    return cells;
  }, [viewMonth]);

  const exportICS = (ev: {
    title: string;
    date: string;
    time: string;
    durationMin: number;
    location?: string;
    description?: string;
  }) => {
    const startLocal = new Date(`${ev.date}T${ev.time || '10:00'}:00`);
    const endLocal = new Date(startLocal.getTime() + ev.durationMin * 60000);
    const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//INDIA//Calendar//EN',
      'BEGIN:VEVENT',
      `UID:${Date.now()}@india-assistant.app`,
      `DTSTAMP:${fmt(new Date())}`,
      `DTSTART:${fmt(startLocal)}`,
      `DTEND:${fmt(endLocal)}`,
      `SUMMARY:${ev.title.trim()}`,
      ev.location ? `LOCATION:${ev.location.trim()}` : '',
      ev.description ? `DESCRIPTION:${ev.description.trim().replace(/\n/g, '\\n')}` : '',
      'END:VEVENT',
      'END:VCALENDAR',
    ]
      .filter(Boolean)
      .join('\r\n');

    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${ev.title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!calTitle.trim() || !calDate) return;
    const item: CalendarEventItem = {
      id: `ev-${Date.now()}`,
      title: calTitle.trim(),
      date: calDate,
      time: calTime || '10:00',
      durationMin: calDurationMin,
      location: calLocation.trim() || undefined,
      description: calDesc.trim() || undefined,
    };
    setEvents((prev) => [item, ...prev]);
    setCalTitle('');
    setCalLocation('');
    setCalDesc('');
  };

  const dayEvents = events
    .filter((ev) => ev.date === calDate)
    .sort((a, b) => a.time.localeCompare(b.time));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Month Grid */}
      <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            {viewMonth.toLocaleString('en-US', { month: 'long', year: 'numeric' })}
          </h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                setViewMonth(new Date(now.getFullYear(), now.getMonth(), 1));
                setCalDate(todayStr);
              }}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() =>
                setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))
              }
              aria-label="Previous month"
              className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))
              }
              aria-label="Next month"
              className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          {WEEKDAYS.map((d) => (
            <div key={d} className="py-1.5">
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {calendarCells.map((cell, idx) => {
            if (!cell.dateStr || !cell.dayNum) {
              return <div key={`empty-${idx}`} className="min-h-[60px] sm:min-h-[72px]" />;
            }
            const dateEvs = events.filter((e) => e.date === cell.dateStr);
            const isToday = cell.dateStr === todayStr;
            const isSelected = cell.dateStr === calDate;
            return (
              <button
                key={cell.dateStr}
                type="button"
                onClick={() => setCalDate(cell.dateStr!)}
                className={`min-h-[60px] sm:min-h-[72px] rounded-xl border p-1.5 text-left flex flex-col justify-between transition-colors ${
                  isSelected
                    ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                    : 'border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold tabular-nums ${
                    isToday
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-800 dark:text-slate-200'
                  }`}
                >
                  {cell.dayNum}
                </span>
                {dateEvs.length > 0 && (
                  <div className="space-y-0.5 w-full">
                    {dateEvs.slice(0, 2).map((ev) => (
                      <div
                        key={ev.id}
                        className="text-[10px] font-medium truncate rounded px-1 py-0.5 bg-blue-600/15 text-blue-700 dark:text-blue-300"
                      >
                        {ev.title}
                      </div>
                    ))}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Day Agenda & Event Creator */}
      <div className="lg:col-span-5 space-y-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
              Schedule for {calDate}
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {dayEvents.length} {dayEvents.length === 1 ? 'event' : 'events'}
            </span>
          </div>

          {dayEvents.length === 0 ? (
            <p className="text-xs text-slate-400 py-2">
              No events scheduled on this date. Create one below.
            </p>
          ) : (
            <div className="space-y-2">
              {dayEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {ev.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                      {ev.time} · {ev.durationMin} min{ev.location ? ` · ${ev.location}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => exportICS(ev)}
                      title="Download .ics invite"
                      className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 dark:hover:bg-slate-800"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEvents((prev) => prev.filter((x) => x.id !== ev.id))}
                      aria-label="Delete event"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <form
          onSubmit={handleSaveEvent}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3"
        >
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            New Event
          </h3>
          <input
            type="text"
            required
            value={calTitle}
            onChange={(e) => setCalTitle(e.target.value)}
            placeholder="Event title (e.g. Team Sync or Exam Revision)"
            className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
          />
          <div className="grid grid-cols-3 gap-2">
            <input
              type="date"
              value={calDate}
              onChange={(e) => setCalDate(e.target.value)}
              className="h-10 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
            />
            <input
              type="time"
              value={calTime}
              onChange={(e) => setCalTime(e.target.value)}
              className="h-10 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
            />
            <select
              value={calDurationMin}
              onChange={(e) => setCalDurationMin(Number(e.target.value))}
              className="h-10 px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
            >
              <option value={30}>30 min</option>
              <option value={60}>1 hour</option>
              <option value={120}>2 hours</option>
            </select>
          </div>
          <input
            type="text"
            value={calLocation}
            onChange={(e) => setCalLocation(e.target.value)}
            placeholder="Location or meeting link (optional)"
            className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              className="flex-1 h-10 px-4 rounded-xl bg-blue-600 text-white text-xs sm:text-sm font-medium hover:bg-blue-700 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <CalendarPlus className="w-4 h-4" />
              <span>Save Event</span>
            </button>
            <button
              type="button"
              disabled={!calTitle.trim()}
              onClick={() =>
                exportICS({
                  title: calTitle,
                  date: calDate,
                  time: calTime,
                  durationMin: calDurationMin,
                  location: calLocation,
                  description: calDesc,
                })
              }
              className="h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>.ics</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
