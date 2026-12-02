import type { AttachmentItem, ChatMode, ChatThread } from '../types/aether';

const IDB_NAME = 'india_media_vault_db_v1';
const IDB_VERSION = 2;
const MEDIA_STORE = 'media_blobs';
const PENDING_DRAFTS_STORE = 'pending_drafts';
const PENDING_BLOBS_STORE = 'pending_blobs';
const COMPOSER_DRAFT_SESSION_KEY = 'india_pending_composer_draft_v1';

interface StoredMediaRecord {
  id: string;
  mimeType: string;
  data: string;
  name?: string;
  updatedAt: number;
}

interface PendingDraftRecord {
  id: string;
  name: string;
  mimeType: string;
  data: string;
  hasBlob: boolean;
  createdAt: number;
}

interface PendingBlobRecord {
  id: string;
  blob: Blob;
  mimeType: string;
  name: string;
  createdAt: number;
}

export interface PendingComposerDraft {
  input: string;
  heroCommandInput: string;
  heroMode: ChatMode;
  activeThreadId: string;
  updatedAt: number;
}

function hasIdbSupport(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openVaultDb(): Promise<IDBDatabase | null> {
  if (!hasIdbSupport()) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(MEDIA_STORE)) {
          db.createObjectStore(MEDIA_STORE, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(PENDING_DRAFTS_STORE)) {
          db.createObjectStore(PENDING_DRAFTS_STORE, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(PENDING_BLOBS_STORE)) {
          db.createObjectStore(PENDING_BLOBS_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read media file'));
    reader.readAsDataURL(blob);
  });
}

export function base64ToBlobUrl(mimeType: string, base64: string): string | undefined {
  if (!base64 || base64 === '__idb_blob__') return undefined;
  try {
    if (mimeType.startsWith('image/') && base64.length <= 2_500_000) {
      return `data:${mimeType};base64,${base64}`;
    }
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mimeType || 'application/octet-stream' });
    return URL.createObjectURL(blob);
  } catch {
    return undefined;
  }
}

/**
 * Downscales oversized smartphone camera/gallery photos cleanly on an offscreen canvas
 * so 12MP–50MP photos (~8-15MB) shrink to ~180-380KB without crashing mobile Chrome RAM.
 */
export async function compressPickedImageFile(
  file: File,
  maxDimension = 1600,
  quality = 0.84
): Promise<{ mimeType: string; data: string; previewUrl: string }> {
  const mime = file.type || 'image/jpeg';
  // Keep animated GIFs, SVGs, or already-compact images untouched
  if (
    mime === 'image/gif' ||
    mime === 'image/svg+xml' ||
    file.size <= 450 * 1024 ||
    typeof document === 'undefined'
  ) {
    const data = await blobToBase64(file);
    return {
      mimeType: mime,
      data,
      previewUrl: `data:${mime};base64,${data}`,
    };
  }

  let bitmap: ImageBitmap | null = null;
  let tempUrl = '';
  try {
    let srcWidth = 0;
    let srcHeight = 0;
    let drawSource: CanvasImageSource | null = null;

    if (typeof createImageBitmap === 'function') {
      bitmap = await createImageBitmap(file);
      srcWidth = bitmap.width;
      srcHeight = bitmap.height;
      drawSource = bitmap;
    } else {
      tempUrl = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image decode failed'));
        el.src = tempUrl;
      });
      srcWidth = img.naturalWidth || img.width;
      srcHeight = img.naturalHeight || img.height;
      drawSource = img;
    }

    if (!drawSource || !srcWidth || !srcHeight) {
      throw new Error('Empty image dimensions');
    }

    const scale = Math.min(1, maxDimension / Math.max(srcWidth, srcHeight));
    const targetW = Math.max(1, Math.round(srcWidth * scale));
    const targetH = Math.max(1, Math.round(srcHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('2D canvas unavailable');
    }
    ctx.drawImage(drawSource, 0, 0, targetW, targetH);

    const outMime = mime === 'image/png' ? 'image/png' : 'image/jpeg';
    const outBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), outMime, outMime === 'image/jpeg' ? quality : undefined)
    );
    if (!outBlob) {
      throw new Error('Canvas export failed');
    }

    const compressedData = await blobToBase64(outBlob);
    return {
      mimeType: outMime,
      data: compressedData,
      previewUrl: `data:${outMime};base64,${compressedData}`,
    };
  } catch {
    const fallbackData = await blobToBase64(file);
    return {
      mimeType: mime,
      data: fallbackData,
      previewUrl: `data:${mime};base64,${fallbackData}`,
    };
  } finally {
    if (bitmap && typeof bitmap.close === 'function') {
      bitmap.close();
    }
    if (tempUrl) {
      URL.revokeObjectURL(tempUrl);
    }
  }
}

export async function savePendingAttachmentToIdb(
  item: AttachmentItem,
  rawBlob?: Blob
): Promise<boolean> {
  if (!item?.id || !hasIdbSupport()) return false;
  const db = await openVaultDb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const hasBlob = Boolean(rawBlob);
      const tx = db.transaction([PENDING_DRAFTS_STORE, PENDING_BLOBS_STORE], 'readwrite');
      tx.objectStore(PENDING_DRAFTS_STORE).put({
        id: item.id,
        name: item.name,
        mimeType: item.mimeType,
        data: hasBlob ? '' : item.data,
        hasBlob,
        createdAt: Date.now(),
      } satisfies PendingDraftRecord);

      if (rawBlob) {
        tx.objectStore(PENDING_BLOBS_STORE).put({
          id: item.id,
          blob: rawBlob,
          mimeType: item.mimeType,
          name: item.name,
          createdAt: Date.now(),
        } satisfies PendingBlobRecord);
      }

      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function readPendingAttachmentsFromIdb(): Promise<AttachmentItem[]> {
  if (!hasIdbSupport()) return [];
  const db = await openVaultDb();
  if (!db) return [];

  try {
    const drafts = await new Promise<PendingDraftRecord[]>((resolve) => {
      try {
        const tx = db.transaction(PENDING_DRAFTS_STORE, 'readonly');
        const req = tx.objectStore(PENDING_DRAFTS_STORE).getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });

    if (drafts.length === 0) {
      db.close();
      return [];
    }

    const blobs = await new Promise<PendingBlobRecord[]>((resolve) => {
      try {
        const tx = db.transaction(PENDING_BLOBS_STORE, 'readonly');
        const req = tx.objectStore(PENDING_BLOBS_STORE).getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });

    db.close();

    const blobMap = new Map<string, Blob>();
    for (const row of blobs) {
      if (row?.id && row.blob) {
        blobMap.set(row.id, row.blob);
      }
    }

    drafts.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));

    return drafts.slice(0, 4).map((draft) => {
      const nativeBlob = blobMap.get(draft.id);
      if (nativeBlob) {
        const previewUrl =
          draft.mimeType.startsWith('image/') || draft.mimeType.startsWith('video/')
            ? URL.createObjectURL(nativeBlob)
            : undefined;
        return {
          id: draft.id,
          name: draft.name,
          mimeType: draft.mimeType,
          data: '__idb_blob__',
          previewUrl,
        };
      }
      const previewUrl =
        draft.data && (draft.mimeType.startsWith('image/') || draft.mimeType.startsWith('video/'))
          ? base64ToBlobUrl(draft.mimeType, draft.data)
          : undefined;
      return {
        id: draft.id,
        name: draft.name,
        mimeType: draft.mimeType,
        data: draft.data || '',
        previewUrl,
      };
    });
  } catch {
    db.close();
    return [];
  }
}

export async function removePendingAttachmentFromIdb(id: string): Promise<void> {
  if (!id || !hasIdbSupport()) return;
  const db = await openVaultDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction([PENDING_DRAFTS_STORE, PENDING_BLOBS_STORE], 'readwrite');
      tx.objectStore(PENDING_DRAFTS_STORE).delete(id);
      tx.objectStore(PENDING_BLOBS_STORE).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function clearPendingAttachmentsFromIdb(): Promise<void> {
  if (!hasIdbSupport()) return;
  const db = await openVaultDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction([PENDING_DRAFTS_STORE, PENDING_BLOBS_STORE], 'readwrite');
      tx.objectStore(PENDING_DRAFTS_STORE).clear();
      tx.objectStore(PENDING_BLOBS_STORE).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function resolvePendingAttachmentData(att: AttachmentItem): Promise<AttachmentItem> {
  if (att.data && att.data !== '__idb_blob__') {
    return att;
  }
  if (!hasIdbSupport()) return att;
  const db = await openVaultDb();
  if (!db) return att;

  try {
    const row = await new Promise<PendingBlobRecord | undefined>((resolve) => {
      try {
        const tx = db.transaction(PENDING_BLOBS_STORE, 'readonly');
        const req = tx.objectStore(PENDING_BLOBS_STORE).get(att.id);
        req.onsuccess = () => resolve(req.result as PendingBlobRecord | undefined);
        req.onerror = () => resolve(undefined);
      } catch {
        resolve(undefined);
      }
    });
    db.close();

    if (row?.blob) {
      const base64 = await blobToBase64(row.blob);
      return {
        ...att,
        data: base64,
      };
    }
  } catch {
    db.close();
  }
  return {
    ...att,
    data: att.data === '__idb_blob__' ? '' : att.data,
  };
}

export function savePendingComposerDraft(draft: Omit<PendingComposerDraft, 'updatedAt'>): void {
  const payload: PendingComposerDraft = {
    ...draft,
    updatedAt: Date.now(),
  };
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(COMPOSER_DRAFT_SESSION_KEY, JSON.stringify(payload));
    }
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(COMPOSER_DRAFT_SESSION_KEY, JSON.stringify(payload));
    }
  } catch {
    // ignore quota errors
  }
}

export function readPendingComposerDraft(): PendingComposerDraft | null {
  try {
    const raw =
      (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(COMPOSER_DRAFT_SESSION_KEY) : null) ||
      (typeof localStorage !== 'undefined' ? localStorage.getItem(COMPOSER_DRAFT_SESSION_KEY) : null);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingComposerDraft>;
    // Expire stale drafts older than 12 hours
    if (parsed.updatedAt && Date.now() - parsed.updatedAt > 12 * 60 * 60 * 1000) {
      return null;
    }
    return {
      input: typeof parsed.input === 'string' ? parsed.input : '',
      heroCommandInput: typeof parsed.heroCommandInput === 'string' ? parsed.heroCommandInput : '',
      heroMode: parsed.heroMode || 'chat',
      activeThreadId: typeof parsed.activeThreadId === 'string' ? parsed.activeThreadId : '',
      updatedAt: Number(parsed.updatedAt) || Date.now(),
    };
  } catch {
    return null;
  }
}

export function clearPendingComposerDraft(): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(COMPOSER_DRAFT_SESSION_KEY);
    }
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(COMPOSER_DRAFT_SESSION_KEY);
    }
  } catch {
    // ignore
  }
}

export async function saveMediaToIdb(
  id: string,
  data: string,
  mimeType = 'application/octet-stream',
  name?: string
): Promise<boolean> {
  if (!id || !data || data === '__idb_blob__' || !hasIdbSupport()) return false;
  const db = await openVaultDb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(MEDIA_STORE, 'readwrite');
      const store = tx.objectStore(MEDIA_STORE);
      const record: StoredMediaRecord = {
        id,
        mimeType,
        data,
        name,
        updatedAt: Date.now(),
      };
      store.put(record);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function getMediaFromIdb(id: string): Promise<string | null> {
  if (!id || !hasIdbSupport()) return null;
  const db = await openVaultDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(MEDIA_STORE, 'readonly');
      const store = tx.objectStore(MEDIA_STORE);
      const req = store.get(id);
      req.onsuccess = () => {
        const row = req.result as StoredMediaRecord | undefined;
        db.close();
        resolve(row?.data || null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function offloadThreadMediaToIdb(threads: ChatThread[]): Promise<void> {
  if (!hasIdbSupport() || !Array.isArray(threads) || threads.length === 0) return;

  const jobs: Array<{ id: string; data: string; mimeType: string; name?: string }> = [];
  for (const thread of threads.slice(0, 30)) {
    for (const msg of thread.messages) {
      if (Array.isArray(msg.attachments)) {
        for (const att of msg.attachments) {
          if (att?.id && att.data && att.data !== '__idb_blob__' && att.data.length > 1000) {
            jobs.push({
              id: `att:${att.id}`,
              data: att.data,
              mimeType: att.mimeType || 'application/octet-stream',
              name: att.name,
            });
          }
        }
      }
      if (msg.generatedMedia?.kind === 'photo' && msg.generatedMedia.photo.realPhotoDataUrl) {
        const url = msg.generatedMedia.photo.realPhotoDataUrl;
        if (url.length > 1000) {
          jobs.push({
            id: `photo:${msg.id}`,
            data: url,
            mimeType: 'image/png',
            name: msg.generatedMedia.photo.title,
          });
        }
      }
      if (msg.generatedMedia?.kind === 'video') {
        msg.generatedMedia.video.scenes.forEach((sc, idx) => {
          if (sc.photoDataUrl && sc.photoDataUrl.length > 1000) {
            jobs.push({
              id: `vscene:${msg.id}:${idx}`,
              data: sc.photoDataUrl,
              mimeType: 'image/jpeg',
            });
          }
        });
      }
    }
  }

  if (jobs.length === 0) return;
  const db = await openVaultDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(MEDIA_STORE, 'readwrite');
      const store = tx.objectStore(MEDIA_STORE);
      for (const job of jobs.slice(0, 80)) {
        store.put({
          id: job.id,
          mimeType: job.mimeType,
          data: job.data,
          name: job.name,
          updatedAt: Date.now(),
        } satisfies StoredMediaRecord);
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function hydrateThreadsFromIdb(threads: ChatThread[]): Promise<{
  threads: ChatThread[];
  restoredCount: number;
}> {
  if (!hasIdbSupport() || !Array.isArray(threads) || threads.length === 0) {
    return { threads, restoredCount: 0 };
  }

  let restoredCount = 0;
  const updatedThreads = await Promise.all(
    threads.map(async (thread) => {
      let threadChanged = false;
      const nextMessages = await Promise.all(
        thread.messages.map(async (msg) => {
          let nextMsg = msg;

          if (Array.isArray(msg.attachments)) {
            let attChanged = false;
            const nextAtts = await Promise.all(
              msg.attachments.map(async (att) => {
                if (!att) return att;
                let resolvedData = att.data;
                if ((!resolvedData || resolvedData === '__idb_blob__') && att.id) {
                  const saved = await getMediaFromIdb(`att:${att.id}`);
                  if (saved) {
                    resolvedData = saved;
                    attChanged = true;
                    restoredCount++;
                  }
                }
                if (
                  resolvedData &&
                  resolvedData !== '__idb_blob__' &&
                  !att.previewUrl &&
                  (att.mimeType.startsWith('image/') || att.mimeType.startsWith('video/'))
                ) {
                  const previewUrl = base64ToBlobUrl(att.mimeType, resolvedData);
                  if (previewUrl) {
                    attChanged = true;
                    return { ...att, data: resolvedData, previewUrl };
                  }
                }
                if (resolvedData !== att.data) {
                  return { ...att, data: resolvedData };
                }
                return att;
              })
            );
            if (attChanged) {
              threadChanged = true;
              nextMsg = { ...nextMsg, attachments: nextAtts };
            }
          }

          if (nextMsg.generatedMedia?.kind === 'photo' && !nextMsg.generatedMedia.photo.realPhotoDataUrl) {
            const savedPhoto = await getMediaFromIdb(`photo:${nextMsg.id}`);
            if (savedPhoto) {
              threadChanged = true;
              restoredCount++;
              nextMsg = {
                ...nextMsg,
                generatedMedia: {
                  kind: 'photo',
                  photo: {
                    ...nextMsg.generatedMedia.photo,
                    realPhotoDataUrl: savedPhoto,
                  },
                },
              };
            }
          } else if (nextMsg.generatedMedia?.kind === 'video') {
            let scenesChanged = false;
            const nextScenes = await Promise.all(
              nextMsg.generatedMedia.video.scenes.map(async (sc, idx) => {
                if (!sc.photoDataUrl) {
                  const savedScene = await getMediaFromIdb(`vscene:${nextMsg.id}:${idx}`);
                  if (savedScene) {
                    scenesChanged = true;
                    restoredCount++;
                    return { ...sc, photoDataUrl: savedScene };
                  }
                }
                return sc;
              })
            );
            if (scenesChanged) {
              threadChanged = true;
              nextMsg = {
                ...nextMsg,
                generatedMedia: {
                  kind: 'video',
                  video: {
                    ...nextMsg.generatedMedia.video,
                    scenes: nextScenes,
                  },
                },
              };
            }
          }

          return nextMsg;
        })
      );

      return threadChanged ? { ...thread, messages: nextMessages } : thread;
    })
  );

  return { threads: updatedThreads, restoredCount };
}
