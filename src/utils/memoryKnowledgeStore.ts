import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { auth, db, ensureUserProfileDoc, handleFirestoreError, OperationType } from '../firebase';
import type { KeepNoteItem } from '../types/aether';

export type MemoryCategory = 'preference' | 'goal' | 'context' | 'identity' | 'work';

export interface AiMemoryEntry {
  id: string;
  fact: string;
  category: MemoryCategory;
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface KnowledgeDocEntry {
  id: string;
  title: string;
  mimeType: string;
  summary: string;
  extractedText: string;
  charCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface CallSummaryEntry {
  id: string;
  title: string;
  summary: string;
  actionItems: string[];
  turnCount: number;
  createdAt: number;
  updatedAt: number;
}

export const MEMORIES_STORAGE_KEY = 'india_ai_memories_v1';
export const KNOWLEDGE_DOCS_STORAGE_KEY = 'india_knowledge_docs_v1';
export const CALL_SUMMARIES_STORAGE_KEY = 'india_call_summaries_v1';
export const KEEP_NOTES_STORAGE_KEY = 'aether_keep_notes_v1';

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export function makeSafeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const raw = `${prefix}_${Date.now().toString(36)}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
  return raw.slice(0, 120);
}

function toMillis(ts: unknown, fallback: number): number {
  if (typeof ts === 'number') return ts;
  if (ts && typeof ts === 'object' && 'toMillis' in ts && typeof (ts as Timestamp).toMillis === 'function') {
    return (ts as Timestamp).toMillis();
  }
  return fallback;
}

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

function getVerifiedUid(lockInDevice = false): string | null {
  if (lockInDevice) return null;
  const user = auth.currentUser;
  if (!user || !user.uid || !user.emailVerified || !VALID_ID_RE.test(user.uid)) return null;
  return user.uid;
}

/* -------------------------------------------------------------------------- */
/* 1. AI MEMORIES                                                             */
/* -------------------------------------------------------------------------- */

export function readMemories(): AiMemoryEntry[] {
  const items = readLocalJson<AiMemoryEntry[]>(MEMORIES_STORAGE_KEY, []);
  return Array.isArray(items) ? items : [];
}

export function writeMemoriesLocal(items: AiMemoryEntry[]): void {
  writeLocalJson(MEMORIES_STORAGE_KEY, items.slice(0, 80));
}

export async function addMemory(
  input: { fact: string; category?: MemoryCategory; pinned?: boolean },
  options?: { lockInDevice?: boolean }
): Promise<AiMemoryEntry | null> {
  const cleanFact = input.fact.trim().slice(0, 500);
  if (cleanFact.length < 2) return null;

  const existing = readMemories();
  const dup = existing.find((m) => m.fact.toLowerCase() === cleanFact.toLowerCase());
  if (dup) return dup;

  const now = Date.now();
  const category: MemoryCategory =
    input.category && ['preference', 'goal', 'context', 'identity', 'work'].includes(input.category)
      ? input.category
      : 'context';
  const entry: AiMemoryEntry = {
    id: makeSafeDocId('mem'),
    fact: cleanFact,
    category,
    pinned: Boolean(input.pinned),
    createdAt: now,
    updatedAt: now,
  };

  const next = [entry, ...existing].slice(0, 80);
  writeMemoriesLocal(next);

  const uid = getVerifiedUid(options?.lockInDevice);
  if (uid && auth.currentUser) {
    const path = `users/${uid}/memories/${entry.id}`;
    try {
      await ensureUserProfileDoc(auth.currentUser);
      await setDoc(doc(db, 'users', uid, 'memories', entry.id), {
        id: entry.id,
        ownerId: uid,
        fact: entry.fact,
        category: entry.category,
        pinned: entry.pinned,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  }

  return entry;
}

export async function togglePinMemory(
  id: string,
  options?: { lockInDevice?: boolean }
): Promise<AiMemoryEntry[]> {
  const items = readMemories();
  const target = items.find((m) => m.id === id);
  if (!target) return items;

  const nextPinned = !target.pinned;
  const now = Date.now();
  const updated = items.map((m) => (m.id === id ? { ...m, pinned: nextPinned, updatedAt: now } : m));
  writeMemoriesLocal(updated);

  const uid = getVerifiedUid(options?.lockInDevice);
  if (uid && auth.currentUser && VALID_ID_RE.test(id)) {
    const path = `users/${uid}/memories/${id}`;
    try {
      await ensureUserProfileDoc(auth.currentUser);
      await updateDoc(doc(db, 'users', uid, 'memories', id), {
        pinned: nextPinned,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }

  return updated;
}

export async function deleteMemory(
  id: string,
  options?: { lockInDevice?: boolean }
): Promise<AiMemoryEntry[]> {
  const updated = readMemories().filter((m) => m.id !== id);
  writeMemoriesLocal(updated);

  const uid = getVerifiedUid(options?.lockInDevice);
  if (uid && VALID_ID_RE.test(id)) {
    const path = `users/${uid}/memories/${id}`;
    try {
      await deleteDoc(doc(db, 'users', uid, 'memories', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }

  return updated;
}

/* -------------------------------------------------------------------------- */
/* 2. KNOWLEDGE DOCS VAULT (RAG)                                              */
/* -------------------------------------------------------------------------- */

export function readKnowledgeDocs(): KnowledgeDocEntry[] {
  const items = readLocalJson<KnowledgeDocEntry[]>(KNOWLEDGE_DOCS_STORAGE_KEY, []);
  return Array.isArray(items) ? items : [];
}

export function writeKnowledgeDocsLocal(items: KnowledgeDocEntry[]): void {
  writeLocalJson(KNOWLEDGE_DOCS_STORAGE_KEY, items.slice(0, 25));
}

export async function addKnowledgeDoc(
  input: { title: string; mimeType: string; summary: string; extractedText: string },
  options?: { lockInDevice?: boolean }
): Promise<KnowledgeDocEntry | null> {
  const cleanTitle = input.title.trim().slice(0, 200) || 'Untitled Document';
  const cleanMime = input.mimeType.trim().slice(0, 120) || 'text/plain';
  const cleanText = input.extractedText.trim().slice(0, 120000);
  if (!cleanText) return null;
  const cleanSummary = input.summary.trim().slice(0, 1200);
  const now = Date.now();

  const entry: KnowledgeDocEntry = {
    id: makeSafeDocId('doc'),
    title: cleanTitle,
    mimeType: cleanMime,
    summary: cleanSummary,
    extractedText: cleanText,
    charCount: cleanText.length,
    createdAt: now,
    updatedAt: now,
  };

  const next = [entry, ...readKnowledgeDocs()].slice(0, 25);
  writeKnowledgeDocsLocal(next);

  const uid = getVerifiedUid(options?.lockInDevice);
  if (uid && auth.currentUser) {
    const path = `users/${uid}/knowledgeDocs/${entry.id}`;
    try {
      await ensureUserProfileDoc(auth.currentUser);
      await setDoc(doc(db, 'users', uid, 'knowledgeDocs', entry.id), {
        id: entry.id,
        ownerId: uid,
        title: entry.title,
        mimeType: entry.mimeType,
        summary: entry.summary,
        extractedText: entry.extractedText,
        charCount: entry.charCount,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  }

  return entry;
}

export async function deleteKnowledgeDoc(
  id: string,
  options?: { lockInDevice?: boolean }
): Promise<KnowledgeDocEntry[]> {
  const updated = readKnowledgeDocs().filter((d) => d.id !== id);
  writeKnowledgeDocsLocal(updated);

  const uid = getVerifiedUid(options?.lockInDevice);
  if (uid && VALID_ID_RE.test(id)) {
    const path = `users/${uid}/knowledgeDocs/${id}`;
    try {
      await deleteDoc(doc(db, 'users', uid, 'knowledgeDocs', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }

  return updated;
}

export function queryKnowledgeVault(
  queryText: string,
  docs: KnowledgeDocEntry[],
  maxTotalChars = 3500
): Array<{ docTitle: string; excerpt: string }> {
  if (!docs || docs.length === 0) return [];
  const rawTokens = queryText
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  const tokens = Array.from(new Set(rawTokens)).slice(0, 18);

  interface ScoredChunk {
    docTitle: string;
    excerpt: string;
    score: number;
  }

  const candidates: ScoredChunk[] = [];
  const chunkSize = 700;
  const overlap = 120;

  for (const docItem of docs) {
    const text = (docItem.extractedText || '').trim();
    if (!text) continue;
    const titleLower = docItem.title.toLowerCase();
    const titleBoost = tokens.reduce((acc, t) => (titleLower.includes(t) ? acc + 3 : acc), 0);

    for (let start = 0; start < text.length; start += chunkSize - overlap) {
      const slice = text.slice(start, start + chunkSize).trim();
      if (!slice) break;
      const sliceLower = slice.toLowerCase();
      let score = titleBoost + (start === 0 ? 0.5 : 0);
      for (const tok of tokens) {
        let idx = 0;
        let matches = 0;
        while ((idx = sliceLower.indexOf(tok, idx)) !== -1 && matches < 6) {
          matches += 1;
          idx += tok.length;
        }
        score += matches * (1 + Math.min(tok.length, 8) / 8);
      }
      candidates.push({
        docTitle: docItem.title,
        excerpt: slice,
        score,
      });
      if (start + chunkSize >= text.length) break;
    }
  }

  candidates.sort((a, b) => b.score - a.score);

  const selected: Array<{ docTitle: string; excerpt: string }> = [];
  let totalChars = 0;
  for (const item of candidates) {
    if (tokens.length > 0 && item.score <= 0.5 && selected.length >= 2) break;
    if (totalChars + item.excerpt.length > maxTotalChars) {
      const remaining = maxTotalChars - totalChars;
      if (remaining > 180) {
        selected.push({ docTitle: item.docTitle, excerpt: `${item.excerpt.slice(0, remaining - 3)}...` });
      }
      break;
    }
    selected.push({ docTitle: item.docTitle, excerpt: item.excerpt });
    totalChars += item.excerpt.length;
    if (selected.length >= 6) break;
  }

  return selected;
}

/* -------------------------------------------------------------------------- */
/* 3. VOICE CALL SUMMARIES & KEEP NOTES INTEGRATION                           */
/* -------------------------------------------------------------------------- */

export function readCallSummaries(): CallSummaryEntry[] {
  const items = readLocalJson<CallSummaryEntry[]>(CALL_SUMMARIES_STORAGE_KEY, []);
  return Array.isArray(items) ? items : [];
}

export function writeCallSummariesLocal(items: CallSummaryEntry[]): void {
  writeLocalJson(CALL_SUMMARIES_STORAGE_KEY, items.slice(0, 40));
}

export function appendCallSummaryToKeepNotes(summary: CallSummaryEntry): void {
  const existing = readLocalJson<KeepNoteItem[]>(KEEP_NOTES_STORAGE_KEY, []);
  const actionBlock =
    summary.actionItems.length > 0
      ? `\n\nAction Items:\n${summary.actionItems.map((a) => `- ${a}`).join('\n')}`
      : '';
  const note: KeepNoteItem = {
    id: `note_${summary.id}`,
    title: `Voice Call: ${summary.title}`.slice(0, 120),
    body: `${summary.summary}${actionBlock}`.trim(),
    updatedAt: summary.updatedAt,
    pinned: false,
    color: 'sky',
  };
  writeLocalJson(KEEP_NOTES_STORAGE_KEY, [note, ...existing.filter((n) => n.id !== note.id)].slice(0, 80));
}

export async function addCallSummary(
  input: { title: string; summary: string; actionItems: string[]; turnCount: number },
  options?: { lockInDevice?: boolean; saveToKeepNotes?: boolean }
): Promise<CallSummaryEntry> {
  const now = Date.now();
  const cleanItems = (input.actionItems || [])
    .map((a) => String(a || '').trim().slice(0, 300))
    .filter(Boolean)
    .slice(0, 10);

  const entry: CallSummaryEntry = {
    id: makeSafeDocId('call'),
    title: (input.title || 'Voice Call Summary').trim().slice(0, 180) || 'Voice Call Summary',
    summary: (input.summary || 'Voice discussion summary').trim().slice(0, 4000) || 'Voice discussion summary',
    actionItems: cleanItems,
    turnCount: Math.max(0, Math.min(1000, Math.round(input.turnCount || 0))),
    createdAt: now,
    updatedAt: now,
  };

  const next = [entry, ...readCallSummaries()].slice(0, 40);
  writeCallSummariesLocal(next);

  if (options?.saveToKeepNotes !== false) {
    appendCallSummaryToKeepNotes(entry);
  }

  const uid = getVerifiedUid(options?.lockInDevice);
  if (uid && auth.currentUser) {
    const path = `users/${uid}/callSummaries/${entry.id}`;
    try {
      await ensureUserProfileDoc(auth.currentUser);
      await setDoc(doc(db, 'users', uid, 'callSummaries', entry.id), {
        id: entry.id,
        ownerId: uid,
        title: entry.title,
        summary: entry.summary,
        actionItems: entry.actionItems,
        turnCount: entry.turnCount,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  }

  return entry;
}

export async function deleteCallSummary(
  id: string,
  options?: { lockInDevice?: boolean }
): Promise<CallSummaryEntry[]> {
  const updated = readCallSummaries().filter((c) => c.id !== id);
  writeCallSummariesLocal(updated);

  const uid = getVerifiedUid(options?.lockInDevice);
  if (uid && VALID_ID_RE.test(id)) {
    const path = `users/${uid}/callSummaries/${id}`;
    try {
      await deleteDoc(doc(db, 'users', uid, 'callSummaries', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }

  return updated;
}

/* -------------------------------------------------------------------------- */
/* 4. FULL FIRESTORE SYNC & VAULT SNAPSHOT                                    */
/* -------------------------------------------------------------------------- */

export async function syncUserStoresFromFirestore(lockInDevice = false): Promise<{
  memories: AiMemoryEntry[];
  knowledgeDocs: KnowledgeDocEntry[];
  callSummaries: CallSummaryEntry[];
}> {
  const uid = getVerifiedUid(lockInDevice);
  if (!uid || !auth.currentUser) {
    return {
      memories: readMemories(),
      knowledgeDocs: readKnowledgeDocs(),
      callSummaries: readCallSummaries(),
    };
  }

  await ensureUserProfileDoc(auth.currentUser);

  const memPath = `users/${uid}/memories`;
  let remoteMems: AiMemoryEntry[] = [];
  try {
    const q = query(collection(db, 'users', uid, 'memories'), where('ownerId', '==', uid));
    const snap = await getDocs(q);
    remoteMems = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        fact: String(data.fact || ''),
        category: (data.category || 'context') as MemoryCategory,
        pinned: Boolean(data.pinned),
        createdAt: toMillis(data.createdAt, Date.now()),
        updatedAt: toMillis(data.updatedAt, Date.now()),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, memPath);
  }

  const docPath = `users/${uid}/knowledgeDocs`;
  let remoteDocs: KnowledgeDocEntry[] = [];
  try {
    const q = query(collection(db, 'users', uid, 'knowledgeDocs'), where('ownerId', '==', uid));
    const snap = await getDocs(q);
    remoteDocs = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        title: String(data.title || 'Untitled'),
        mimeType: String(data.mimeType || 'text/plain'),
        summary: String(data.summary || ''),
        extractedText: String(data.extractedText || ''),
        charCount: Number(data.charCount || 0),
        createdAt: toMillis(data.createdAt, Date.now()),
        updatedAt: toMillis(data.updatedAt, Date.now()),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, docPath);
  }

  const callPath = `users/${uid}/callSummaries`;
  let remoteCalls: CallSummaryEntry[] = [];
  try {
    const q = query(collection(db, 'users', uid, 'callSummaries'), where('ownerId', '==', uid));
    const snap = await getDocs(q);
    remoteCalls = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        title: String(data.title || 'Call Summary'),
        summary: String(data.summary || ''),
        actionItems: Array.isArray(data.actionItems) ? data.actionItems.map(String) : [],
        turnCount: Number(data.turnCount || 0),
        createdAt: toMillis(data.createdAt, Date.now()),
        updatedAt: toMillis(data.updatedAt, Date.now()),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, callPath);
  }

  const mergeById = <T extends { id: string; updatedAt: number }>(local: T[], remote: T[]): T[] => {
    const map = new Map<string, T>();
    for (const item of local) map.set(item.id, item);
    for (const item of remote) {
      const prev = map.get(item.id);
      if (!prev || item.updatedAt >= prev.updatedAt) {
        map.set(item.id, item);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.updatedAt - a.updatedAt);
  };

  const mergedMemories = mergeById(readMemories(), remoteMems);
  const mergedDocs = mergeById(readKnowledgeDocs(), remoteDocs);
  const mergedCalls = mergeById(readCallSummaries(), remoteCalls);

  writeMemoriesLocal(mergedMemories);
  writeKnowledgeDocsLocal(mergedDocs);
  writeCallSummariesLocal(mergedCalls);

  return {
    memories: mergedMemories,
    knowledgeDocs: mergedDocs,
    callSummaries: mergedCalls,
  };
}

export async function pushVaultSnapshotToFirestore(
  stores: Record<string, string>,
  lockInDevice = false
): Promise<boolean> {
  const uid = getVerifiedUid(lockInDevice);
  if (!uid || !auth.currentUser) return false;
  await ensureUserProfileDoc(auth.currentUser);

  const boundedStores: Record<string, string> = {};
  const entries = Object.entries(stores).slice(0, 28);
  let totalBytes = 0;
  for (const [k, v] of entries) {
    if (typeof k !== 'string' || typeof v !== 'string') continue;
    if (totalBytes + v.length > 750000) continue;
    boundedStores[k] = v;
    totalBytes += v.length;
  }

  const snapshotId = 'primary';
  const path = `users/${uid}/vaultSnapshots/${snapshotId}`;
  const ref = doc(db, 'users', uid, 'vaultSnapshots', snapshotId);

  let existsSnap = false;
  try {
    const existing = await getDoc(ref);
    existsSnap = existing.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  if (!existsSnap) {
    try {
      await setDoc(ref, {
        id: snapshotId,
        ownerId: uid,
        schemaVersion: 1,
        stores: boundedStores,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  } else {
    try {
      await updateDoc(ref, {
        schemaVersion: 1,
        stores: boundedStores,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }

  return true;
}

export async function pullVaultSnapshotFromFirestore(
  lockInDevice = false
): Promise<Record<string, string> | null> {
  const uid = getVerifiedUid(lockInDevice);
  if (!uid || !auth.currentUser) return null;

  await ensureUserProfileDoc(auth.currentUser);
  const path = `users/${uid}/vaultSnapshots/primary`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'vaultSnapshots', 'primary'));
    if (!snap.exists()) return null;
    const data = snap.data();
    if (data && data.stores && typeof data.stores === 'object') {
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(data.stores as Record<string, unknown>)) {
        if (typeof v === 'string') out[k] = v;
      }
      return out;
    }
    return null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}
