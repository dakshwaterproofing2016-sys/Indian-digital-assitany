import { auth } from '../firebase';
import {
  pullVaultSnapshotFromFirestore,
  pushVaultSnapshotToFirestore,
} from './memoryKnowledgeStore';

export const AUTO_SYNC_KEYS: readonly string[] = [
  'aether_threads_v1',
  'aether_settings_v1',
  'india_khata_customers_v1',
  'india_khata_bills_v1',
  'india_reminders_v1',
  'india_scanned_receipts_v1',
  'india_trip_split_v1',
  'india_kids_zone_v1',
  'india_custom_experts_v1',
  'india_streak_rewards_v1',
  'india_pin_lock_v1',
  'india_citizen_autofill_v1',
  'india_utility_records_v1',
  'aether_calendar_events_v1',
  'aether_tasks_v1',
  'aether_keep_notes_v1',
  'india_health_architect_v1',
  'india_health_history_v1',
  'india_offline_custom_dir_v1',
  'india_pinned_apps_v1',
  'india_recent_apps_v1',
  'india_pinned_trackers_v1',
  'india_expiry_vault_v1',
  'india_rail_alarms_v1',
];

const SYNC_META_KEY = 'india_cloud_autosync_meta_v1';

/**
 * Strips large inline base64 media payloads from threads so the Firestore snapshot
 * remains fast, light, and safely below the 750 KB cloud snapshot budget.
 */
function compactValueForCloud(key: string, rawValue: string): string {
  if (key !== 'aether_threads_v1') {
    return rawValue.length > 180_000 ? rawValue.slice(0, 180_000) : rawValue;
  }
  try {
    const parsed = JSON.parse(rawValue);
    if (!Array.isArray(parsed)) return rawValue;
    const trimmed = parsed.slice(0, 35).map((thread) => {
      if (!thread || typeof thread !== 'object') return thread;
      const msgs = Array.isArray(thread.messages)
        ? thread.messages.slice(-40).map((m: Record<string, unknown>) => {
            if (!m || typeof m !== 'object') return m;
            const copy = { ...m };
            if (Array.isArray(copy.attachments)) {
              copy.attachments = copy.attachments.map((att: Record<string, unknown>) => ({
                ...att,
                data:
                  typeof att?.data === 'string' && att.data.length > 12000
                    ? ''
                    : att?.data,
              }));
            }
            if (copy.generatedMedia && typeof copy.generatedMedia === 'object') {
              const gm = { ...(copy.generatedMedia as Record<string, unknown>) };
              if (typeof gm.dataUrl === 'string' && gm.dataUrl.startsWith('data:') && gm.dataUrl.length > 24000) {
                gm.dataUrl = '';
              }
              if (typeof gm.imageUrl === 'string' && gm.imageUrl.startsWith('data:') && gm.imageUrl.length > 24000) {
                gm.imageUrl = '';
              }
              copy.generatedMedia = gm;
            }
            return copy;
          })
        : [];
      return { ...thread, messages: msgs };
    });
    return JSON.stringify(trimmed);
  } catch {
    return rawValue.slice(0, 220_000);
  }
}

export function collectAllCloudStores(): Record<string, string> {
  const stores: Record<string, string> = {};
  if (typeof window === 'undefined') return stores;
  for (const key of AUTO_SYNC_KEYS) {
    try {
      const val = window.localStorage.getItem(key);
      if (val !== null) {
        stores[key] = compactValueForCloud(key, val);
      }
    } catch {
      // ignore storage access issues
    }
  }
  stores.__syncUpdatedAt = String(Date.now());
  return stores;
}

export function getLastAutoSyncTime(): number | null {
  try {
    const raw = window.localStorage.getItem(SYNC_META_KEY);
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

export function setLastAutoSyncTime(ts = Date.now()): void {
  try {
    window.localStorage.setItem(SYNC_META_KEY, String(ts));
  } catch {
    // ignore
  }
}

export async function runAutoCloudPush(lockInDevice = false): Promise<{
  ok: boolean;
  storeCount: number;
  syncedAt: number | null;
}> {
  if (lockInDevice || typeof window === 'undefined' || !navigator.onLine) {
    return { ok: false, storeCount: 0, syncedAt: null };
  }
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, storeCount: 0, syncedAt: null };
  }

  const stores = collectAllCloudStores();
  const ok = await pushVaultSnapshotToFirestore(stores, false);
  if (ok) {
    const now = Date.now();
    setLastAutoSyncTime(now);
    return { ok: true, storeCount: Object.keys(stores).length, syncedAt: now };
  }
  return { ok: false, storeCount: 0, syncedAt: null };
}

export async function runAutoCloudPull(lockInDevice = false): Promise<{
  restoredCount: number;
  syncedAt: number | null;
}> {
  if (lockInDevice || typeof window === 'undefined' || !navigator.onLine) {
    return { restoredCount: 0, syncedAt: null };
  }
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { restoredCount: 0, syncedAt: null };
  }

  const remote = await pullVaultSnapshotFromFirestore(false);
  if (!remote) return { restoredCount: 0, syncedAt: null };

  const remoteTs = Number(remote.__syncUpdatedAt || 0);
  const localTs = getLastAutoSyncTime() || 0;

  let restoredCount = 0;
  for (const [k, v] of Object.entries(remote)) {
    if (k === '__syncUpdatedAt') continue;
    if (!(k.startsWith('india_') || k.startsWith('aether_'))) continue;
    if (typeof v !== 'string') continue;

    const existing = window.localStorage.getItem(k);
    // Restore if key doesn't exist locally yet OR if remote snapshot is newer than last known local sync
    if (existing === null || (remoteTs > localTs && remoteTs > 0)) {
      window.localStorage.setItem(k, v);
      restoredCount++;
    }
  }

  const now = Date.now();
  setLastAutoSyncTime(Math.max(now, remoteTs || now));
  return { restoredCount, syncedAt: now };
}
