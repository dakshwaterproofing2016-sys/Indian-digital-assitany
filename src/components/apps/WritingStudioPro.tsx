import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bold,
  BookOpen,
  Check,
  Columns2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Heading1,
  Heading2,
  History,
  Italic,
  List,
  ListOrdered,
  Loader2,
  Plus,
  Redo2,
  Sparkles,
  Trash2,
  Underline,
  Undo2,
  Wand2,
} from 'lucide-react';
import { resilientJsonFetch } from '../../utils/resilientFetch';
import { MarkdownRenderer } from '../MarkdownRenderer';
import { exportWritingToDocx, exportWritingToPdfPrint } from '../../utils/writingExportUtils';
import type {
  WritingLengthId,
  WritingStyleId,
  WritingToolId,
  WritingWorkflowAction,
} from '../../../server/writingStudio';

interface WritingToolMeta {
  id: WritingToolId;
  label: string;
}

const WRITING_TOOLS: WritingToolMeta[] = [
  { id: 'essay', label: 'Essay Writer' },
  { id: 'story', label: 'Story Writer' },
  { id: 'email', label: 'Email Writer' },
  { id: 'blog', label: 'Blog Writer' },
  { id: 'resume', label: 'Resume Writer' },
  { id: 'cover_letter', label: 'Cover Letter' },
  { id: 'grammar_checker', label: 'Grammar Checker' },
  { id: 'paraphraser', label: 'Paraphraser' },
  { id: 'summarizer', label: 'Summarizer' },
  { id: 'translator', label: 'Translator & Hinglish' },
  { id: 'paragraph_expander', label: 'Expander' },
  { id: 'text_shortener', label: 'Shortener' },
  { id: 'headline_generator', label: 'Headlines' },
  { id: 'speech_writer', label: 'Speech Writer' },
  { id: 'research_assistant', label: 'Research Assistant' },
];

const WRITING_STYLES: WritingStyleId[] = [
  'Professional',
  'Academic',
  'Friendly',
  'Creative',
  'Formal',
  'Conversational',
  'Persuasive',
  'Simple and easy',
  'Technical',
  'Storytelling',
];

const LANGUAGES = [
  'English',
  'Hindi (Devanagari)',
  'Hinglish',
  'Hinglish -> Natural Hindi',
  'Hinglish -> Natural English',
  'Bengali',
  'Marathi',
  'Tamil',
  'Telugu',
  'Spanish',
  'French',
  'Arabic (RTL)',
  'Urdu (RTL)',
];

interface GeneratedVersion {
  label: string;
  angle: string;
  content: string;
}

interface SavedWritingDoc {
  id: string;
  title: string;
  content: string;
  tool: WritingToolId;
  style: WritingStyleId;
  language: string;
  updatedAt: number;
}

const DOCS_HISTORY_KEY = 'india_writing_studio_docs_v1';

export const WritingStudioPro: React.FC<{ onError?: (msg: string | null) => void }> = ({ onError }) => {
  const [tool, setTool] = useState<WritingToolId>('essay');
  const [style, setStyle] = useState<WritingStyleId>('Professional');
  const [length, setLength] = useState<WritingLengthId>('medium');
  const [language, setLanguage] = useState<string>('English');
  const [audience, setAudience] = useState<string>('');
  const [customInstructions, setCustomInstructions] = useState<string>('');
  const [versionsCount, setVersionsCount] = useState<number>(2);
  const [topic, setTopic] = useState<string>('');

  // Document Editor & History Stack
  const [docId, setDocId] = useState<string>(() => `doc-${Date.now()}`);
  const [docTitle, setDocTitle] = useState<string>('Untitled Draft');
  const [content, setContent] = useState<string>('');
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<'edit' | 'preview' | 'compare'>('edit');
  const [showHistory, setShowHistory] = useState(false);

  // Saved Docs
  const [savedDocs, setSavedDocs] = useState<SavedWritingDoc[]>(() => {
    try {
      const raw = localStorage.getItem(DOCS_HISTORY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  // AI State
  const [busy, setBusy] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [quotaInfo, setQuotaInfo] = useState<{ remaining: number; limit: number } | null>(null);
  const [clarifyingQuestions, setClarifyingQuestions] = useState<string[]>([]);
  const [clarificationAnswer, setClarificationAnswer] = useState<string>('');
  const [versions, setVersions] = useState<GeneratedVersion[]>([]);
  const [improvementsApplied, setImprovementsApplied] = useState<string[]>([]);
  const [webSources, setWebSources] = useState<Array<{ title: string; uri: string }>>([]);
  const [copied, setCopied] = useState(false);
  const [autoSaveLabel, setAutoSaveLabel] = useState<string>('');

  const editorRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    try {
      const seeded = localStorage.getItem('india_brain_seed_writing_studio');
      if (seeded) {
        setTopic(seeded);
        localStorage.removeItem('india_brain_seed_writing_studio');
      }
    } catch {
      // ignore
    }
  }, []);

  // Auto-save document to localStorage history
  useEffect(() => {
    if (!content.trim() && docTitle === 'Untitled Draft') return;
    const timer = setTimeout(() => {
      setSavedDocs((prev) => {
        const entry: SavedWritingDoc = {
          id: docId,
          title: docTitle.trim() || 'Untitled Draft',
          content,
          tool,
          style,
          language,
          updatedAt: Date.now(),
        };
        const next = [entry, ...prev.filter((d) => d.id !== docId)].slice(0, 25);
        try {
          localStorage.setItem(DOCS_HISTORY_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      setAutoSaveLabel('Auto-saved');
    }, 800);
    return () => clearTimeout(timer);
  }, [content, docId, docTitle, language, style, tool]);

  const updateContentWithHistory = (nextText: string) => {
    setUndoStack((prev) => [...prev.slice(-30), content]);
    setRedoStack([]);
    setContent(nextText);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev, content]);
    setContent(previous);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const restored = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev, content]);
    setContent(restored);
  };

  const applyFormat = (prefix: string, suffix = '') => {
    const el = editorRef.current;
    if (!el) {
      updateContentWithHistory(`${content}${content ? '\n' : ''}${prefix}${suffix}`);
      return;
    }
    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    const selected = content.slice(start, end);
    const updated = content.slice(0, start) + prefix + selected + suffix + content.slice(end);
    updateContentWithHistory(updated);
    setViewMode('edit');
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + prefix.length + selected.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const runWritingWorkflow = async (
    action: WritingWorkflowAction,
    opts?: { skipClarification?: boolean; overrideTopic?: string }
  ) => {
    setLocalError(null);
    onError?.(null);

    let selectedText = '';
    if (action === 'improve_selection') {
      const el = editorRef.current;
      if (el && el.selectionEnd > el.selectionStart) {
        selectedText = content.slice(el.selectionStart, el.selectionEnd);
      } else if (content.trim()) {
        const paragraphs = content.trim().split(/\n{2,}/);
        selectedText = paragraphs[paragraphs.length - 1] || content.trim();
      }
      if (!selectedText.trim()) {
        setLocalError('Write or select a paragraph in the editor first to improve it.');
        return;
      }
    }

    const effectiveTopic = (opts?.overrideTopic ?? topic).trim();
    if (action === 'generate' && !effectiveTopic && !content.trim()) {
      setLocalError('Enter a topic or paste existing text in the editor first.');
      return;
    }
    if ((action === 'continue_writing' || action === 'rewrite_full') && !content.trim()) {
      setLocalError('Editor is empty. Write or generate a draft first.');
      return;
    }

    setBusy(true);
    try {
      const res = await resilientJsonFetch<{
        needsClarification?: boolean;
        clarifyingQuestions?: string[];
        title?: string;
        versions?: GeneratedVersion[];
        improvementsApplied?: string[];
        clarifyingNotes?: string;
        webSources?: Array<{ title: string; uri: string }>;
        quota?: { remaining: number; limit: number };
      }>(
        '/api/writing-studio/generate',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tool,
            style,
            length,
            language,
            action,
            topic: effectiveTopic,
            existingText: content,
            selectedText,
            audience,
            customInstructions,
            versionsCount,
            skipClarification: Boolean(opts?.skipClarification),
          }),
        },
        0,
        45000
      );

      if (res.quota) setQuotaInfo(res.quota);

      if (res.needsClarification && Array.isArray(res.clarifyingQuestions)) {
        setClarifyingQuestions(res.clarifyingQuestions);
        return;
      }

      setClarifyingQuestions([]);
      const returnedVersions = Array.isArray(res.versions) ? res.versions : [];
      setVersions(returnedVersions);
      setImprovementsApplied(Array.isArray(res.improvementsApplied) ? res.improvementsApplied : []);
      setWebSources(Array.isArray(res.webSources) ? res.webSources : []);

      if (returnedVersions.length > 0) {
        const primary = returnedVersions[0].content || '';
        if (action === 'continue_writing') {
          updateContentWithHistory(`${content.trimEnd()}\n\n${primary.trim()}`);
        } else if (action === 'improve_selection' && selectedText) {
          updateContentWithHistory(content.replace(selectedText, primary.trim()));
        } else {
          if (res.title) setDocTitle(res.title);
          updateContentWithHistory(primary);
        }
        if (returnedVersions.length > 1) {
          setViewMode('compare');
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Writing Studio request failed.';
      setLocalError(msg);
      onError?.(msg);
    } finally {
      setBusy(false);
    }
  };

  const stats = useMemo(() => {
    const trimmed = content.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    const chars = content.length;
    return { words, chars };
  }, [content]);

  const isRtl = /\b(arabic|urdu)\b/i.test(language);

  const handleCopy = async () => {
    if (!content.trim()) return;
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleDownloadText = (ext: 'md' | 'txt') => {
    const blob = new Blob([`# ${docTitle}\n\n${content}`], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(docTitle || 'document').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.${ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleExportDocx = async () => {
    if (!content.trim()) return;
    setExportingDocx(true);
    try {
      await exportWritingToDocx(docTitle, content, isRtl);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'DOCX export failed.');
    } finally {
      setExportingDocx(false);
    }
  };

  const startNewDoc = () => {
    setDocId(`doc-${Date.now()}`);
    setDocTitle('Untitled Draft');
    setContent('');
    setUndoStack([]);
    setRedoStack([]);
    setVersions([]);
    setWebSources([]);
  };

  return (
    <div className="space-y-4">
      {/* Top Studio Header */}
      <div className="india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/95 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            INDIA AI Writing Studio
          </h2>
          <p className="text-xs text-slate-500 dark:text-sky-200/75">
            15 specialized tools · 10 styles · Hinglish converter · Multi-version compare · Real DOCX & PDF export
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          {autoSaveLabel && (
            <span className="text-emerald-600 dark:text-emerald-400 font-medium">{autoSaveLabel}</span>
          )}
          {quotaInfo && (
            <span className="font-mono tabular-nums text-slate-600 dark:text-sky-200">
              {quotaInfo.remaining}/{quotaInfo.limit} left
            </span>
          )}
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="rounded-lg border border-sky-400/30 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-sky-100 inline-flex items-center gap-1.5"
          >
            <History className="w-3.5 h-3.5" />
            <span>History ({savedDocs.length})</span>
          </button>
          <button
            type="button"
            onClick={startNewDoc}
            className="rounded-lg border border-sky-400/30 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-sky-100 inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New</span>
          </button>
        </div>
      </div>

      {/* 15 Special Writing Tools Selector */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {WRITING_TOOLS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTool(t.id)}
            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              tool === t.id
                ? 'border-cyan-400 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#081534]/85 text-slate-700 dark:text-sky-100 hover:border-cyan-400/50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Document History Drawer */}
      {showHistory && (
        <div className="india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/95 p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-900 dark:text-white">Saved Document History</span>
            <button
              type="button"
              onClick={() => setShowHistory(false)}
              className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
            >
              Close
            </button>
          </div>
          {savedDocs.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-sky-200/70">No auto-saved drafts yet.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {savedDocs.map((d) => (
                <div
                  key={d.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-2.5 flex items-center justify-between gap-2 bg-slate-50 dark:bg-[#040E27]"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setDocId(d.id);
                      setDocTitle(d.title);
                      setContent(d.content);
                      setTool(d.tool);
                      setStyle(d.style);
                      setLanguage(d.language);
                      setShowHistory(false);
                    }}
                    className="text-left min-w-0 flex-1"
                  >
                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{d.title}</div>
                    <div className="text-[11px] text-slate-500 dark:text-sky-200/70 truncate">
                      {d.tool} · {d.style}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = savedDocs.filter((x) => x.id !== d.id);
                      setSavedDocs(next);
                      try {
                        localStorage.setItem(DOCS_HISTORY_KEY, JSON.stringify(next));
                      } catch {
                        // ignore
                      }
                    }}
                    aria-label="Delete document"
                    className="p-1.5 text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {localError && (
        <div className="rounded-xl border border-rose-400/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-300">
          {localError}
        </div>
      )}

      {/* Clarification Banner when essential details are missing */}
      {clarifyingQuestions.length > 0 && (
        <div className="rounded-2xl border border-cyan-500/35 bg-cyan-50/70 dark:bg-[#0A1E47]/80 p-4 space-y-2.5">
          <div className="text-xs font-bold text-cyan-700 dark:text-cyan-300">
            Quick Clarification Needed (So INDIA AI Never Invents Fake Details)
          </div>
          <ul className="list-disc pl-5 text-xs text-slate-700 dark:text-sky-100 space-y-1">
            {clarifyingQuestions.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ul>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={clarificationAnswer}
              onChange={(e) => setClarificationAnswer(e.target.value)}
              placeholder="Add those details here..."
              className="flex-1 h-9 px-3 rounded-lg border border-sky-400/30 bg-white dark:bg-[#040E27] text-xs text-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={() => {
                const combined = `${topic}\n${clarificationAnswer}`.trim();
                setTopic(combined);
                void runWritingWorkflow('generate', { skipClarification: true, overrideTopic: combined });
              }}
              className="h-9 px-3.5 rounded-lg india-glow-cta text-white text-xs font-semibold"
            >
              Answer & Draft
            </button>
            <button
              type="button"
              onClick={() => void runWritingWorkflow('generate', { skipClarification: true })}
              className="h-9 px-3 rounded-lg border border-sky-400/30 text-xs font-semibold text-slate-700 dark:text-sky-100"
            >
              Draft Anyway
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Workflow Panel */}
        <div className="lg:col-span-4 india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/95 p-4 space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
              Topic, Prompt, or Instructions
            </label>
            <textarea
              rows={3}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Enter topic or leave blank if rewriting/improving text pasted in the editor..."
              className="w-full p-2.5 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">Writing Style</label>
              <select
                value={style}
                onChange={(e) => setStyle(e.target.value as WritingStyleId)}
                className="w-full h-9 px-2.5 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs text-slate-900 dark:text-white"
              >
                {WRITING_STYLES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">Language</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full h-9 px-2.5 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs text-slate-900 dark:text-white"
              >
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">Length</label>
              <select
                value={length}
                onChange={(e) => setLength(e.target.value as WritingLengthId)}
                className="w-full h-9 px-2.5 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs text-slate-900 dark:text-white"
              >
                <option value="short">Short (120–220w)</option>
                <option value="medium">Medium (300–500w)</option>
                <option value="long">Long (650–950w)</option>
                <option value="deep">Long-Form (1000w+)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">Versions</label>
              <select
                value={versionsCount}
                onChange={(e) => setVersionsCount(Number(e.target.value))}
                className="w-full h-9 px-2.5 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs text-slate-900 dark:text-white"
              >
                <option value={1}>1 Version</option>
                <option value={2}>2 Versions (Compare)</option>
                <option value={3}>3 Versions (Compare)</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">Intended Audience</label>
            <input
              type="text"
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
              placeholder="e.g. College Dean, Hiring Manager, Tech Founders"
              className="w-full h-9 px-3 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">Custom Instructions</label>
            <input
              type="text"
              value={customInstructions}
              onChange={(e) => setCustomInstructions(e.target.value)}
              placeholder="e.g. Avoid jargon, include Indian real-life example"
              className="w-full h-9 px-3 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs text-slate-900 dark:text-white"
            />
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void runWritingWorkflow('generate')}
            className="w-full h-11 rounded-xl india-glow-cta text-white text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>{busy ? 'Crafting Draft...' : 'Generate Draft'}</span>
          </button>

          {/* Smart Document Actions */}
          <div className="grid grid-cols-1 gap-1.5 pt-1">
            <button
              type="button"
              disabled={busy || !content.trim()}
              onClick={() => void runWritingWorkflow('rewrite_full')}
              className="h-9 px-3 rounded-xl border border-sky-400/30 text-xs font-semibold text-slate-700 dark:text-sky-100 hover:border-cyan-400 inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
            >
              <Wand2 className="w-3.5 h-3.5 text-cyan-500" />
              <span>Rewrite & Polish Entire Draft</span>
            </button>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={busy || !content.trim()}
                onClick={() => void runWritingWorkflow('improve_selection')}
                className="h-9 px-2.5 rounded-xl border border-sky-400/30 text-[11px] font-semibold text-slate-700 dark:text-sky-100 hover:border-cyan-400 disabled:opacity-40"
              >
                Improve Selected Text
              </button>
              <button
                type="button"
                disabled={busy || !content.trim()}
                onClick={() => void runWritingWorkflow('continue_writing')}
                className="h-9 px-2.5 rounded-xl border border-sky-400/30 text-[11px] font-semibold text-slate-700 dark:text-sky-100 hover:border-cyan-400 inline-flex items-center justify-center gap-1 disabled:opacity-40"
              >
                <span>Continue</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>

          {improvementsApplied.length > 0 && (
            <div className="rounded-xl bg-sky-50/70 dark:bg-[#040E27] border border-sky-400/20 p-3 space-y-1 text-[11px] text-slate-600 dark:text-sky-200/80">
              <div className="font-semibold text-cyan-600 dark:text-cyan-300">Editorial Notes</div>
              {improvementsApplied.map((note) => (
                <div key={note}>· {note}</div>
              ))}
            </div>
          )}

          {webSources.length > 0 && (
            <div className="rounded-xl bg-sky-50/70 dark:bg-[#040E27] border border-sky-400/20 p-3 space-y-1 text-[11px]">
              <div className="font-semibold text-cyan-600 dark:text-cyan-300 inline-flex items-center gap-1">
                <BookOpen className="w-3.5 h-3.5" />
                <span>Verified Research Sources</span>
              </div>
              {webSources.slice(0, 6).map((s) => (
                <a
                  key={s.uri}
                  href={s.uri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline truncate"
                >
                  <ExternalLink className="w-3 h-3 shrink-0" />
                  <span className="truncate">{s.title}</span>
                </a>
              ))}
            </div>
          )}
        </div>

        {/* Right Rich Document Workspace */}
        <div className="lg:col-span-8 india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/95 overflow-hidden flex flex-col">
          {/* Document Title & Export Bar */}
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <FileText className="w-4 h-4 text-cyan-500 shrink-0" />
              <input
                type="text"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                aria-label="Document Title"
                className="text-sm font-bold text-slate-900 dark:text-white bg-transparent border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-cyan-400 focus:outline-none rounded-lg px-2 py-1 w-full max-w-xs"
              />
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-sky-200/75 px-1.5">
                {stats.words}w · {stats.chars}c
              </span>
              <button
                type="button"
                onClick={() => void handleCopy()}
                disabled={!content.trim()}
                className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1 disabled:opacity-40"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleDownloadText('md')}
                disabled={!content.trim()}
                className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1 disabled:opacity-40"
              >
                <Download className="w-3.5 h-3.5" />
                <span>.MD</span>
              </button>
              <button
                type="button"
                onClick={() => exportWritingToPdfPrint(docTitle, content, isRtl)}
                disabled={!content.trim()}
                className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium disabled:opacity-40"
              >
                PDF
              </button>
              <button
                type="button"
                onClick={() => void handleExportDocx()}
                disabled={!content.trim() || exportingDocx}
                className="h-8 px-3 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-semibold disabled:opacity-40"
              >
                {exportingDocx ? '...' : 'DOCX'}
              </button>
            </div>
          </div>

          {/* Rich Formatting Toolbar + View Switcher */}
          <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-[#040E27]/60">
            <div className="flex items-center gap-1 overflow-x-auto">
              <button type="button" onClick={handleUndo} disabled={undoStack.length === 0} title="Undo" className="p-2 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-35">
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button type="button" onClick={handleRedo} disabled={redoStack.length === 0} title="Redo" className="p-2 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-35">
                <Redo2 className="w-3.5 h-3.5" />
              </button>
              <div className="h-4 w-px bg-slate-300 dark:bg-slate-700 mx-1" />
              <button type="button" onClick={() => applyFormat('# ')} title="Heading 1" className="p-2 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800">
                <Heading1 className="w-3.5 h-3.5" />
              </button>
              <button type="button" onClick={() => applyFormat('## ')} title="Heading 2" className="p-2 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800">
                <Heading2 className="w-3.5 h-3.5" />
              </button>
              <button type="button" onClick={() => applyFormat('**', '**')} title="Bold" className="p-2 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800">
                <Bold className="w-3.5 h-3.5" />
              </button>
              <button type="button" onClick={() => applyFormat('*', '*')} title="Italic" className="p-2 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800">
                <Italic className="w-3.5 h-3.5" />
              </button>
              <button type="button" onClick={() => applyFormat('__', '__')} title="Underline" className="p-2 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800">
                <Underline className="w-3.5 h-3.5" />
              </button>
              <button type="button" onClick={() => applyFormat('\n- ')} title="Bullet List" className="p-2 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800">
                <List className="w-3.5 h-3.5" />
              </button>
              <button type="button" onClick={() => applyFormat('\n1. ')} title="Numbered List" className="p-2 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800">
                <ListOrdered className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-white dark:bg-[#081534]">
              <button
                type="button"
                onClick={() => setViewMode('edit')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold ${
                  viewMode === 'edit' ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300' : 'text-slate-600 dark:text-sky-200/80'
                }`}
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => setViewMode('preview')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 ${
                  viewMode === 'preview' ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300' : 'text-slate-600 dark:text-sky-200/80'
                }`}
              >
                <Eye className="w-3 h-3" />
                <span>Read View</span>
              </button>
              {versions.length > 1 && (
                <button
                  type="button"
                  onClick={() => setViewMode('compare')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 ${
                    viewMode === 'compare' ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300' : 'text-slate-600 dark:text-sky-200/80'
                  }`}
                >
                  <Columns2 className="w-3 h-3" />
                  <span>Compare ({versions.length})</span>
                </button>
              )}
            </div>
          </div>

          {/* Editor / Preview / Compare Surface */}
          <div className="p-4 sm:p-6 flex-1 min-h-[440px]" dir={isRtl ? 'rtl' : 'ltr'}>
            {viewMode === 'compare' && versions.length > 1 ? (
              <div className={`grid grid-cols-1 ${versions.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'} gap-3`}>
                {versions.map((v, idx) => (
                  <div
                    key={`${v.label}-${idx}`}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#040E27] p-3.5 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-cyan-600 dark:text-cyan-300">{v.label}</span>
                        <button
                          type="button"
                          onClick={() => {
                            updateContentWithHistory(v.content);
                            setViewMode('edit');
                          }}
                          className="rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white px-2.5 py-1 text-[11px] font-semibold"
                        >
                          Use This
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-sky-200/75">{v.angle}</p>
                      <div className="max-h-[360px] overflow-y-auto text-xs leading-relaxed">
                        <MarkdownRenderer content={v.content} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : viewMode === 'preview' ? (
              content.trim() ? (
                <div className="max-w-3xl mx-auto">
                  <MarkdownRenderer content={content} />
                </div>
              ) : (
                <p className="text-xs text-slate-400">Document is empty. Switch to Edit or Generate a draft.</p>
              )
            ) : (
              <textarea
                ref={editorRef}
                rows={18}
                value={content}
                onChange={(e) => updateContentWithHistory(e.target.value)}
                placeholder="Start writing or paste any text here to rewrite, check grammar, translate, expand, shorten, or continue writing..."
                className="w-full min-h-[420px] bg-transparent text-sm sm:text-[15px] leading-[1.72] text-slate-900 dark:text-slate-100 focus:outline-none resize-y"
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
