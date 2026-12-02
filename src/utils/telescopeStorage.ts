export interface TelescopeCaptureRecord {
  id: string;
  kind: 'photo' | 'video';
  mimeType: string;
  blob: Blob;
  createdAt: number;
  astronomyMode: string;
  magnificationLabel: string;
  width: number;
  height: number;
  durationSec?: number;
}

const DB_NAME = 'india_telescope_captures_db';
const DB_VERSION = 1;
const STORE_NAME = 'captures';

let memoryFallbackStore: TelescopeCaptureRecord[] = [];

function openTelescopeDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open captures database'));
  });
}

export async function listTelescopeCaptures(): Promise<TelescopeCaptureRecord[]> {
  try {
    const db = await openTelescopeDb();
    return await new Promise<TelescopeCaptureRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result as TelescopeCaptureRecord[]) || [];
        items.sort((a, b) => b.createdAt - a.createdAt);
        resolve(items);
      };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return [...memoryFallbackStore].sort((a, b) => b.createdAt - a.createdAt);
  }
}

export async function saveTelescopeCapture(record: TelescopeCaptureRecord): Promise<void> {
  memoryFallbackStore = [record, ...memoryFallbackStore.filter((r) => r.id !== record.id)].slice(0, 40);
  try {
    const db = await openTelescopeDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(record);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // Kept in memoryFallbackStore
  }
}

export async function deleteTelescopeCapture(id: string): Promise<void> {
  memoryFallbackStore = memoryFallbackStore.filter((r) => r.id !== id);
  try {
    const db = await openTelescopeDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // Removed from memoryFallbackStore
  }
}

export function downloadCaptureToDevice(record: TelescopeCaptureRecord): void {
  const ext = record.kind === 'photo'
    ? (record.mimeType.includes('jpeg') ? 'jpg' : 'png')
    : (record.mimeType.includes('mp4') ? 'mp4' : 'webm');
  const stamp = new Date(record.createdAt).toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const url = URL.createObjectURL(record.blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `india-telescope-${record.astronomyMode}-${stamp}.${ext}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function shareTelescopeCapture(
  record: TelescopeCaptureRecord
): Promise<{ shared: boolean; note: string }> {
  const ext = record.kind === 'photo'
    ? (record.mimeType.includes('jpeg') ? 'jpg' : 'png')
    : (record.mimeType.includes('mp4') ? 'mp4' : 'webm');
  const file = new File(
    [record.blob],
    `india-telescope-${record.id}.${ext}`,
    { type: record.mimeType }
  );

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const canShareFiles =
      typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
    try {
      if (canShareFiles) {
        await navigator.share({
          title: 'INDIA Telescope Observation',
          text: `Captured with INDIA TELESCOPE (${record.astronomyMode} · ${record.magnificationLabel})`,
          files: [file],
        });
        return { shared: true, note: 'Shared via device share sheet.' };
      }
      await navigator.share({
        title: 'INDIA Telescope Observation',
        text: `Captured with INDIA TELESCOPE (${record.astronomyMode} · ${record.magnificationLabel})`,
      });
      return { shared: true, note: 'Opened share sheet (file saved on device).' };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return { shared: false, note: 'Share cancelled.' };
      }
    }
  }

  downloadCaptureToDevice(record);
  return {
    shared: false,
    note: 'Direct file share unavailable on this browser — file downloaded to device instead.',
  };
}
