/* Background Reminder Scheduler & Notification Action Handler for INDIA PWA */
const INDIA_REM_DB = 'india_sw_reminders_db_v1';
const INDIA_REM_STORE = 'reminders';
let swReminderTimer = null;

function openRemindersIdb() {
  return new Promise((resolve, reject) => {
    try {
      const req = indexedDB.open(INDIA_REM_DB, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(INDIA_REM_STORE)) {
          db.createObjectStore(INDIA_REM_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    } catch (err) {
      reject(err);
    }
  });
}

async function saveRemindersToIdb(items) {
  try {
    const db = await openRemindersIdb();
    const tx = db.transaction(INDIA_REM_STORE, 'readwrite');
    const store = tx.objectStore(INDIA_REM_STORE);
    store.clear();
    for (const item of items) {
      if (item && item.id) {
        store.put(item);
      }
    }
    await new Promise((res) => {
      tx.oncomplete = () => res();
      tx.onerror = () => res();
    });
    db.close();
  } catch {
    // ignore IndexedDB errors
  }
}

async function readRemindersFromIdb() {
  try {
    const db = await openRemindersIdb();
    const tx = db.transaction(INDIA_REM_STORE, 'readonly');
    const store = tx.objectStore(INDIA_REM_STORE);
    const allReq = store.getAll();
    const rows = await new Promise((res) => {
      allReq.onsuccess = () => res(Array.isArray(allReq.result) ? allReq.result : []);
      allReq.onerror = () => res([]);
    });
    db.close();
    return rows;
  } catch {
    return [];
  }
}

async function checkAndFireSwReminders() {
  try {
    const list = await readRemindersFromIdb();
    const now = Date.now();
    let changed = false;
    for (const item of list) {
      if (
        item &&
        !item.completed &&
        typeof item.dueAt === 'number' &&
        item.dueAt <= now &&
        (!item.notifiedAt || item.notifiedAt < item.dueAt)
      ) {
        item.notifiedAt = now;
        changed = true;
        if (self.registration && typeof self.registration.showNotification === 'function') {
          await self.registration.showNotification(`INDIA Reminder · ${item.title}`, {
            body:
              item.repeat === 'daily'
                ? 'Daily scheduled reminder from INDIA Super-OS'
                : 'Scheduled reminder from INDIA Super-OS',
            icon: '/pwa-192x192.png',
            badge: '/pwa-192x192.png',
            tag: `india-rem-${item.id}`,
            data: { reminderId: item.id, url: '/?open=reminders' },
            actions: [
              { action: 'done', title: 'Mark Done' },
              { action: 'snooze', title: 'Snooze 15m' },
            ],
          });
        }
      }
    }
    if (changed) {
      await saveRemindersToIdb(list);
    }
  } catch {
    // ignore background check error
  }
}

function scheduleSwReminderLoop() {
  if (swReminderTimer !== null) {
    clearInterval(swReminderTimer);
  }
  swReminderTimer = setInterval(() => {
    void checkAndFireSwReminders();
  }, 30000);
}

self.addEventListener('message', (event) => {
  const payload = event.data;
  if (!payload || typeof payload !== 'object') return;
  if (payload.type === 'SYNC_REMINDERS' && Array.isArray(payload.reminders)) {
    event.waitUntil(
      (async () => {
        await saveRemindersToIdb(payload.reminders);
        await checkAndFireSwReminders();
        scheduleSwReminderLoop();
      })()
    );
  }
});

self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'india-reminders-check') {
    event.waitUntil(checkAndFireSwReminders());
  }
});

self.addEventListener('push', (event) => {
  let title = 'INDIA Reminder';
  let body = 'Aapke liye ek naya reminder update hai.';
  let reminderId = '';
  let tag = 'india-web-push';
  let url = '/?open=reminders';
  try {
    const data = event.data ? event.data.json() : null;
    if (data && data.title) title = String(data.title);
    if (data && data.body) body = String(data.body);
    if (data && data.reminderId) reminderId = String(data.reminderId);
    if (data && data.tag) tag = String(data.tag);
    if (data && data.url) url = String(data.url);
  } catch {
    try {
      const txt = event.data ? event.data.text() : '';
      if (txt) body = txt;
    } catch {
      // ignore
    }
  }
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag,
      renotify: true,
      data: { reminderId: reminderId || undefined, url },
      actions: reminderId
        ? [
            { action: 'done', title: 'Mark Done' },
            { action: 'snooze', title: 'Snooze 15m' },
          ]
        : [],
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const reminderId = data.reminderId;
  const action = event.action || 'open';

  event.waitUntil(
    (async () => {
      const allClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      if (allClients.length > 0) {
        const client = allClients[0];
        if ('focus' in client) {
          await client.focus();
        }
        client.postMessage({
          type: 'REMINDER_NOTIFICATION_ACTION',
          action,
          reminderId,
        });
        return;
      }
      if (self.clients.openWindow) {
        const q = reminderId
          ? `/?open=reminders&remAction=${encodeURIComponent(action)}&remId=${encodeURIComponent(reminderId)}`
          : '/?open=reminders';
        await self.clients.openWindow(q);
      }
    })()
  );
});

scheduleSwReminderLoop();
