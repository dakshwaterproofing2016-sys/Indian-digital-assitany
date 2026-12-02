import React, { useEffect, useMemo, useRef, useState } from 'react';
import { type User } from 'firebase/auth';
import {
  Brain,
  CheckCircle2,
  Cloud,
  FileText,
  FolderOpen,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  PhoneCall,
  Pin,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  addMemory,
  type AiMemoryEntry,
  type CallSummaryEntry,
  deleteCallSummary,
  deleteKnowledgeDoc,
  deleteMemory,
  type KnowledgeDocEntry,
  type MemoryCategory,
  addKnowledgeDoc,
  queryKnowledgeVault,
  readCallSummaries,
  readKnowledgeDocs,
  readMemories,
  syncUserStoresFromFirestore,
  togglePinMemory,
} from '../../utils/memoryKnowledgeStore';
import { resilientJsonFetch } from '../../utils/resilientFetch';

interface MemoryKnowledgeVaultViewProps {
  currentUser: User | null;
  lockInDevice?: boolean;
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onMemoriesChanged?: (items: AiMemoryEntry[]) => void;
  onDocsChanged?: (items: KnowledgeDocEntry[]) => void;
  onError?: (msg: string | null) => void;
}

const MEMORY_CATEGORIES: { id: MemoryCategory; label: string }[] = [
  { id: 'preference', label: 'Preference' },
  { id: 'goal', label: 'Goal' },
  { id: 'work', label: 'Work / Study' },
  { id: 'identity', label: 'Personal' },
  { id: 'context', label: 'General Context' },
];

export const MemoryKnowledgeVaultView: React.FC<MemoryKnowledgeVaultViewProps> = ({
  currentUser,
  lockInDevice = false,
  onSignInGoogle,
  onSignOut,
  onMemoriesChanged,
  onDocsChanged,
  onError,
}) => {
  const [activeTab, setActiveTab] = useState<'memory' | 'docs' | 'calls'>('memory');
  const [memories, setMemories] = useState<AiMemoryEntry[]>(() => readMemories());
  const [docs, setDocs] = useState<KnowledgeDocEntry[]>(() => readKnowledgeDocs());
  const [callSummaries, setCallSummaries] = useState<CallSummaryEntry[]>(() => readCallSummaries());

  const [newFact, setNewFact] = useState('');
  const [newCat, setNewCat] = useState<MemoryCategory>('preference');
  const [savingMem, setSavingMem] = useState(false);

  const [docUploadBusy, setDocUploadBusy] = useState(false);
  const [docSearchQuery, setDocSearchQuery] = useState('');
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setMemories(readMemories());
    setDocs(readKnowledgeDocs());
    setCallSummaries(readCallSummaries());
  }, [currentUser]);

  const matchedDocChunks = useMemo(() => {
    const q = docSearchQuery.trim();
    if (!q) return [];
    return queryKnowledgeVault(q, docs, 2800);
  }, [docSearchQuery, docs]);

  const flashStatus = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(null), 3200);
  };

  const handleSyncCloud = async () => {
    if (lockInDevice) {
      flashStatus('Swadeshi Lock-in-Device ON hai — cloud sync blocked hai.');
      return;
    }
    if (!currentUser) {
      await onSignInGoogle();
      return;
    }
    setSyncingCloud(true);
    try {
      const synced = await syncUserStoresFromFirestore(lockInDevice);
      setMemories(synced.memories);
      setDocs(synced.knowledgeDocs);
      setCallSummaries(synced.callSummaries);
      onMemoriesChanged?.(synced.memories);
      onDocsChanged?.(synced.knowledgeDocs);
      flashStatus('Firestore cloud vault synced cleanly.');
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Cloud sync failed.');
    } finally {
      setSyncingCloud(false);
    }
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFact.trim() || savingMem) return;
    setSavingMem(true);
    onError?.(null);
    try {
      const entry = await addMemory(
        { fact: newFact, category: newCat, pinned: true },
        { lockInDevice }
      );
      if (entry) {
        const next = readMemories();
        setMemories(next);
        onMemoriesChanged?.(next);
        setNewFact('');
        flashStatus('Memory saved for all future chats.');
      }
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Could not save memory.');
    } finally {
      setSavingMem(false);
    }
  };

  const handleTogglePin = async (id: string) => {
    try {
      const next = await togglePinMemory(id, { lockInDevice });
      setMemories(next);
      onMemoriesChanged?.(next);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Could not update memory pin.');
    }
  };

  const handleDeleteMemory = async (id: string) => {
    try {
      const next = await deleteMemory(id, { lockInDevice });
      setMemories(next);
      onMemoriesChanged?.(next);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Could not delete memory.');
    }
  };

  const handleUploadDoc = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > 9 * 1024 * 1024) {
      onError?.('File too large (max 9 MB).');
      return;
    }

    setDocUploadBusy(true);
    onError?.(null);
    try {
      const isTextLike =
        file.type.startsWith('text/') ||
        /\.(txt|md|csv|json|log)$/i.test(file.name);

      if (isTextLike) {
        const rawText = (await file.text()).trim();
        if (!rawText) {
          throw new Error('Selected document is empty.');
        }

        if (lockInDevice) {
          await addKnowledgeDoc(
            {
              title: file.name,
              mimeType: file.type || 'text/plain',
              summary: `${file.name} (${rawText.length} chars indexed locally)`,
              extractedText: rawText,
            },
            { lockInDevice }
          );
        } else {
          const extracted = await resilientJsonFetch<{
            title: string;
            mimeType: string;
            summary: string;
            extractedText: string;
          }>('/api/knowledge/extract-doc', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              fileName: file.name,
              mimeType: file.type || 'text/plain',
              textContent: rawText,
            }),
          });
          await addKnowledgeDoc(extracted, { lockInDevice });
        }
      } else {
        if (lockInDevice) {
          throw new Error('Swadeshi Lock-in-Device ON hai — PDF server extraction blocked hai. Plain TXT/MD upload karein.');
        }
        const dataBase64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Failed to read file.'));
          reader.readAsDataURL(file);
        });
        const extracted = await resilientJsonFetch<{
          title: string;
          mimeType: string;
          summary: string;
          extractedText: string;
        }>(
          '/api/knowledge/extract-doc',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              fileName: file.name,
              mimeType: file.type || 'application/pdf',
              dataBase64,
            }),
          },
          0,
          60000
        );
        await addKnowledgeDoc(extracted, { lockInDevice });
      }

      const nextDocs = readKnowledgeDocs();
      setDocs(nextDocs);
      onDocsChanged?.(nextDocs);
      flashStatus(`"${file.name}" Knowledge Vault mein index ho gaya.`);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Document extraction failed.');
    } finally {
      setDocUploadBusy(false);
    }
  };

  const handleDeleteDoc = async (id: string) => {
    try {
      const next = await deleteKnowledgeDoc(id, { lockInDevice });
      setDocs(next);
      onDocsChanged?.(next);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Could not remove document.');
    }
  };

  const handleDeleteCallSummary = async (id: string) => {
    try {
      const next = await deleteCallSummary(id, { lockInDevice });
      setCallSummaries(next);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Could not delete call summary.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Cloud Identity & Sync Header */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-indigo-600/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <Brain className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
              AI Memory &amp; Knowledge Vault
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lockInDevice
                ? 'Device-Only Mode Active — data aapke phone/PC mein hi surakshit hai.'
                : currentUser
                ? `Signed in as ${currentUser.displayName || currentUser.email} — Firestore Cloud Sync Ready`
                : 'INDIA (Intelligent Network Digital Indian Assistance) Cloud Sign-In se apni AI Memories, PDF Docs aur Call Summaries har device par sync karein.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {lockInDevice && (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <Lock className="w-3.5 h-3.5" />
              <span>Local Lock Active</span>
            </span>
          )}

          {!lockInDevice && currentUser ? (
            <>
              <button
                type="button"
                onClick={() => void handleSyncCloud()}
                disabled={syncingCloud}
                className="h-9 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {syncingCloud ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                <span>Sync Cloud</span>
              </button>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </>
          ) : !lockInDevice ? (
            <button
              type="button"
              onClick={() => void onSignInGoogle()}
              className="h-9 px-3.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign in · INDIA (Intelligent Network Digital Indian Assistance)</span>
            </button>
          ) : null}
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Workspace Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('memory')}
          className={`h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
            activeTab === 'memory'
              ? 'bg-indigo-600 text-white'
              : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
          }`}
        >
          <Brain className="w-4 h-4" />
          <span>AI Memory ({memories.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('docs')}
          className={`h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
            activeTab === 'docs'
              ? 'bg-indigo-600 text-white'
              : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
          }`}
        >
          <FolderOpen className="w-4 h-4" />
          <span>Knowledge Docs RAG ({docs.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('calls')}
          className={`h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
            activeTab === 'calls'
              ? 'bg-indigo-600 text-white'
              : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
          }`}
        >
          <PhoneCall className="w-4 h-4" />
          <span>Voice Call Summaries ({callSummaries.length})</span>
        </button>
      </div>

      {/* TAB 1: PERSISTENT AI MEMORY */}
      {activeTab === 'memory' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddMemory}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
          >
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Nayi Personal Memory Add Karein (Har Chat me Automatically Recall Hogi)
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newFact}
                onChange={(e) => setNewFact(e.target.value)}
                maxLength={500}
                placeholder="Jaise: 'Mera naam Daksh hai, mujhe short Hinglish code explanations pasand hain'..."
                className="flex-1 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
              />
              <select
                value={newCat}
                onChange={(e) => setNewCat(e.target.value as MemoryCategory)}
                className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs font-medium text-slate-800 dark:text-slate-200"
              >
                {MEMORY_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={savingMem || !newFact.trim()}
                className="h-10 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {savingMem ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                <span>Remember</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Tip: Main Chat me bhi aap &ldquo;yaad rakhna...&rdquo; ya &ldquo;remember that...&rdquo; bolenge to INDIA automatically save kar lega.
            </p>
          </form>

          {memories.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Abhi koi personal memory saved nahi hai. Upar ek preference ya goal save karein.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {memories.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex items-start justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
                      {item.category} {item.pinned ? '· Pinned' : ''}
                    </div>
                    <p className="text-sm text-slate-800 dark:text-slate-100 break-words">
                      {item.fact}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleTogglePin(item.id)}
                      className={`w-8 h-8 rounded-lg border flex items-center justify-center ${
                        item.pinned
                          ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-600'
                          : 'border-slate-200 dark:border-slate-700 text-slate-400'
                      }`}
                      title={item.pinned ? 'Unpin memory' : 'Pin memory'}
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteMemory(item.id)}
                      className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center justify-center"
                      title="Delete memory"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: KNOWLEDGE DOCS VAULT */}
      {activeTab === 'docs' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                PDF / Notes / CSV Knowledge Vault
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Files upload karein — Chat me &ldquo;Docs Vault&rdquo; ON karke INDIA in documents ke andar se exact answer dega.
              </p>
            </div>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.txt,.md,.csv,.json,application/pdf,text/plain,text/markdown,text/csv,application/json"
                className="hidden"
                onChange={handleUploadDoc}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={docUploadBusy}
                className="h-10 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50"
              >
                {docUploadBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                <span>{docUploadBusy ? 'Indexing...' : 'Upload PDF / Doc'}</span>
              </button>
            </div>
          </div>

          {docs.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={docSearchQuery}
                  onChange={(e) => setDocSearchQuery(e.target.value)}
                  placeholder="Apne indexed documents mein search karein (instant RAG preview)..."
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                />
              </div>

              {matchedDocChunks.length > 0 && (
                <div className="space-y-2 pt-1">
                  {matchedDocChunks.map((chunk, i) => (
                    <div
                      key={`${chunk.docTitle}-${i}`}
                      className="rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/30 p-3 space-y-1"
                    >
                      <div className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                        {chunk.docTitle}
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                        {chunk.excerpt}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {docs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Koi document abhi indexed nahi hai. PDF, Study Notes, CSV ya TXT file upload karein.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {docs.map((docItem) => (
                <div
                  key={docItem.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {docItem.title}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteDoc(docItem.id)}
                      className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center justify-center shrink-0"
                      title="Delete document"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3">
                    {docItem.summary}
                  </p>
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>{docItem.charCount.toLocaleString()} chars</span>
                    <span className="inline-flex items-center gap-1">
                      <Cloud className="w-3 h-3" />
                      <span>{currentUser && !lockInDevice ? 'Synced' : 'Local'}</span>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: VOICE CALL SUMMARIES */}
      {activeTab === 'calls' && (
        <div className="space-y-3">
          {callSummaries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Live Voice Call ke dauran ya call end karne par &ldquo;Save Call Summary&rdquo; dabayein — saare key points aur action items yahan aur INDIA Keep Notes mein save honge.
            </div>
          ) : (
            callSummaries.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                      {item.title}
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {new Date(item.createdAt).toLocaleString()} · {item.turnCount} turns · Auto-saved to Keep Notes
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteCallSummary(item.id)}
                    className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center justify-center shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                  {item.summary}
                </p>
                {item.actionItems.length > 0 && (
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-1">
                    <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      Action Items
                    </div>
                    <ul className="list-disc pl-4 text-xs text-slate-700 dark:text-slate-300 space-y-0.5">
                      {item.actionItems.map((act, idx) => (
                        <li key={idx}>{act}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
