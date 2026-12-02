export const EXPIRY_VAULT_KEY = 'india_expiry_vault_v1';
export const RAIL_ALARMS_KEY = 'india_rail_alarms_v1';
export const PINNED_TRACKERS_KEY = 'india_pinned_trackers_v1';
export const KHATA_CUSTOMERS_KEY = 'india_khata_customers_v1';

export type ExpiryCategory = 'Insurance' | 'Warranty' | 'Recharge' | 'Bill' | 'Document';

export interface ExpiryVaultItem {
  id: string;
  title: string;
  category: ExpiryCategory;
  provider?: string;
  amountInr?: number;
  expiryDate: string; // YYYY-MM-DD
  note?: string;
  reminderAddedAt?: number;
  createdAt: number;
}

export interface RailAlarmTarget {
  stationName: string;
  lat: number;
  lon: number;
  radiusKm: number;
  active: boolean;
  updatedAt: number;
}

export interface PinnedTrackersState {
  cricketTeams: string[];
  exams: string[];
}

export function isSafeHttpUrl(url?: string | null): url is string {
  if (!url || typeof url !== 'string') return false;
  return /^https?:\/\/[^\s]+$/i.test(url.trim());
}

/**
 * Great-circle Haversine distance in kilometers between two WGS84 coordinates.
 */
export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

/**
 * Computes whole days remaining until a YYYY-MM-DD target date (negative = expired/overdue).
 */
export function computeDaysUntilDate(targetYmd: string, nowMs = Date.now()): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((targetYmd || '').trim());
  if (!match) return 0;
  const target = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 23, 59, 59, 999);
  const today = new Date(nowMs);
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  return Math.floor((target.getTime() - startOfToday) / 86_400_000);
}

export function readExpiryVaultItems(): ExpiryVaultItem[] {
  try {
    const raw = localStorage.getItem(EXPIRY_VAULT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeExpiryVaultItems(items: ExpiryVaultItem[]): void {
  try {
    localStorage.setItem(EXPIRY_VAULT_KEY, JSON.stringify(items.slice(0, 80)));
  } catch {
    // ignore storage quota
  }
}

export function readPinnedTrackers(): PinnedTrackersState {
  try {
    const raw = localStorage.getItem(PINNED_TRACKERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PinnedTrackersState>;
      return {
        cricketTeams: Array.isArray(parsed.cricketTeams) && parsed.cricketTeams.length > 0
          ? parsed.cricketTeams
          : ['India', 'CSK'],
        exams: Array.isArray(parsed.exams) && parsed.exams.length > 0
          ? parsed.exams
          : ['SSC CGL', 'RRB NTPC', 'CBSE Board'],
      };
    }
  } catch {
    // ignore
  }
  return {
    cricketTeams: ['India', 'CSK'],
    exams: ['SSC CGL', 'RRB NTPC', 'CBSE Board'],
  };
}

export function writePinnedTrackers(state: PinnedTrackersState): void {
  try {
    localStorage.setItem(PINNED_TRACKERS_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}
