export type ReminderCategory = 'health' | 'task' | 'study' | 'bill' | 'general';
export type ReminderRepeat = 'none' | 'daily';

export interface IndiaReminder {
  id: string;
  title: string;
  dueAt: number;
  repeat: ReminderRepeat;
  category: ReminderCategory;
  completed: boolean;
  notifiedAt?: number;
  createdAt: number;
}

const STORAGE_KEY = 'india_reminders_v1';

export function readReminders(): IndiaReminder[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.id === 'string' && typeof item.title === 'string')
      .sort((a, b) => a.dueAt - b.dueAt);
  } catch {
    return [];
  }
}

export function syncRemindersWithServiceWorker(items: IndiaReminder[]): void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    if (navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({
        type: 'SYNC_REMINDERS',
        reminders: items,
      });
    } else {
      void navigator.serviceWorker.ready
        .then((reg) => {
          reg.active?.postMessage({
            type: 'SYNC_REMINDERS',
            reminders: items,
          });
        })
        .catch(() => {});
    }
  } catch {
    // ignore SW messaging errors
  }
}

const PUSH_ENDPOINT_KEY = 'india_webpush_endpoint_v1';

export function getSavedPushEndpoint(): string | null {
  try {
    return window.localStorage.getItem(PUSH_ENDPOINT_KEY);
  } catch {
    return null;
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function syncPushRemindersToServer(items: IndiaReminder[]): Promise<void> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
  const endpoint = getSavedPushEndpoint();
  if (!endpoint) return;
  try {
    await fetch('/api/push/sync-reminders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        endpoint,
        reminders: items.slice(0, 60),
      }),
    });
  } catch {
    // ignore offline sync error
  }
}

export async function registerAndSyncWebPush(
  items?: IndiaReminder[]
): Promise<{ ok: boolean; endpoint?: string }> {
  if (
    typeof window === 'undefined' ||
    typeof navigator === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window)
  ) {
    return { ok: false };
  }
  if (typeof Notification !== 'undefined' && Notification.permission !== 'granted') {
    return { ok: false };
  }
  try {
    const reg = await navigator.serviceWorker.ready;
    if (!reg?.pushManager) return { ok: false };

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const keyRes = await fetch('/api/push/vapid-public-key');
      if (!keyRes.ok) return { ok: false };
      const { publicKey } = (await keyRes.json()) as { publicKey?: string };
      if (!publicKey) return { ok: false };

      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey) as unknown as BufferSource,
      });
    }

    const subJson = sub.toJSON();
    if (!subJson?.endpoint) return { ok: false };

    try {
      window.localStorage.setItem(PUSH_ENDPOINT_KEY, subJson.endpoint);
    } catch {
      // ignore
    }

    await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: subJson,
        reminders: (items || readReminders()).slice(0, 60),
      }),
    });

    return { ok: true, endpoint: subJson.endpoint };
  } catch {
    return { ok: false };
  }
}

export function writeReminders(items: IndiaReminder[]): IndiaReminder[] {
  const sorted = [...items].sort((a, b) => a.dueAt - b.dueAt);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sorted));
  } catch {
    // ignore storage quota errors gracefully
  }
  syncRemindersWithServiceWorker(sorted);
  void syncPushRemindersToServer(sorted);
  return sorted;
}

export function addReminder(input: {
  title: string;
  dueAt: number;
  repeat?: ReminderRepeat;
  category?: ReminderCategory;
}): IndiaReminder[] {
  const now = Date.now();
  const item: IndiaReminder = {
    id: `rem-${now}-${Math.random().toString(36).slice(2, 6)}`,
    title: input.title.trim(),
    dueAt: input.dueAt,
    repeat: input.repeat || 'none',
    category: input.category || 'general',
    completed: false,
    createdAt: now,
  };
  return writeReminders([...readReminders(), item]);
}

export function toggleCompleteReminder(id: string): IndiaReminder[] {
  const next = readReminders().map((item) => {
    if (item.id !== id) return item;
    if (!item.completed && item.repeat === 'daily') {
      const nextDue = new Date(Math.max(item.dueAt, Date.now()));
      nextDue.setDate(nextDue.getDate() + 1);
      return {
        ...item,
        dueAt: nextDue.getTime(),
        notifiedAt: undefined,
        completed: false,
      };
    }
    return { ...item, completed: !item.completed };
  });
  return writeReminders(next);
}

export function snoozeReminder(id: string, minutes: number): IndiaReminder[] {
  const nextDue = Date.now() + minutes * 60_000;
  const next = readReminders().map((item) =>
    item.id === id
      ? {
          ...item,
          dueAt: nextDue,
          completed: false,
          notifiedAt: undefined,
        }
      : item
  );
  return writeReminders(next);
}

export function deleteReminder(id: string): IndiaReminder[] {
  return writeReminders(readReminders().filter((item) => item.id !== id));
}

export function markReminderNotified(id: string, timestamp = Date.now()): IndiaReminder[] {
  const next = readReminders().map((item) =>
    item.id === id ? { ...item, notifiedAt: timestamp } : item
  );
  return writeReminders(next);
}

export function getDueReminders(now = Date.now()): IndiaReminder[] {
  return readReminders().filter(
    (item) =>
      !item.completed &&
      item.dueAt <= now &&
      (!item.notifiedAt || item.notifiedAt < item.dueAt)
  );
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') {
    return 'granted';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function playGentleReminderChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.001, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.11 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.35);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1200);
  } catch {
    // ignore audio autoplay restrictions gracefully
  }
}

export async function dispatchLocalNotification(reminder: IndiaReminder): Promise<boolean> {
  playGentleReminderChime();
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  const title = `INDIA Reminder · ${reminder.title}`;
  const body =
    reminder.repeat === 'daily'
      ? 'Daily scheduled reminder from INDIA Assistant'
      : 'Scheduled reminder from INDIA Assistant';

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: reminder.id,
          data: { reminderId: reminder.id, url: '/?open=reminders' },
        });
        return true;
      }
    }
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag: reminder.id,
    });
    return true;
  } catch {
    return false;
  }
}
