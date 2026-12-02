import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import type express from 'express';
import type webPushTypes from 'web-push';

const require = createRequire(import.meta.url);
const webpush = require('web-push') as typeof webPushTypes;

interface StoredPushSubscription {
  endpoint: string;
  expirationTime?: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
}

interface StoredReminderItem {
  id: string;
  title: string;
  dueAt: number;
  repeat?: 'none' | 'daily';
  completed?: boolean;
  notifiedAt?: number;
}

const PUSH_DATA_DIR = path.resolve(process.cwd(), '.india_data', 'push');
const VAPID_FILE = path.join(PUSH_DATA_DIR, 'vapid.json');
const SUBS_FILE = path.join(PUSH_DATA_DIR, 'subscriptions.json');
const REMINDERS_FILE = path.join(PUSH_DATA_DIR, 'reminders-by-endpoint.json');

function ensurePushDir(): void {
  if (!fs.existsSync(PUSH_DATA_DIR)) {
    fs.mkdirSync(PUSH_DATA_DIR, { recursive: true });
  }
}

function getOrCreateVapidKeys(): { publicKey: string; privateKey: string } {
  ensurePushDir();
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    return {
      publicKey: process.env.VAPID_PUBLIC_KEY,
      privateKey: process.env.VAPID_PRIVATE_KEY,
    };
  }
  try {
    if (fs.existsSync(VAPID_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(VAPID_FILE, 'utf-8')) as {
        publicKey?: string;
        privateKey?: string;
      };
      if (parsed.publicKey && parsed.privateKey) {
        return { publicKey: parsed.publicKey, privateKey: parsed.privateKey };
      }
    }
  } catch {
    // regenerate below if corrupted
  }
  const generated = webpush.generateVAPIDKeys();
  try {
    fs.writeFileSync(VAPID_FILE, JSON.stringify(generated, null, 2), 'utf-8');
  } catch {
    // ignore disk errors
  }
  return generated;
}

function readSubscriptions(): Record<string, StoredPushSubscription> {
  try {
    if (!fs.existsSync(SUBS_FILE)) return {};
    const parsed = JSON.parse(fs.readFileSync(SUBS_FILE, 'utf-8'));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, StoredPushSubscription>) : {};
  } catch {
    return {};
  }
}

function writeSubscriptions(map: Record<string, StoredPushSubscription>): void {
  ensurePushDir();
  try {
    fs.writeFileSync(SUBS_FILE, JSON.stringify(map), 'utf-8');
  } catch {
    // ignore disk errors
  }
}

function readRemindersByEndpoint(): Record<string, StoredReminderItem[]> {
  try {
    if (!fs.existsSync(REMINDERS_FILE)) return {};
    const parsed = JSON.parse(fs.readFileSync(REMINDERS_FILE, 'utf-8'));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, StoredReminderItem[]>) : {};
  } catch {
    return {};
  }
}

function writeRemindersByEndpoint(map: Record<string, StoredReminderItem[]>): void {
  ensurePushDir();
  try {
    fs.writeFileSync(REMINDERS_FILE, JSON.stringify(map), 'utf-8');
  } catch {
    // ignore disk errors
  }
}

let pushTimerStarted = false;

export function setupWebPushRoutes(app: express.Express): void {
  const vapidKeys = getOrCreateVapidKeys();
  const contactSubject = process.env.VAPID_SUBJECT || 'mailto:support@india-superos.local';

  try {
    webpush.setVapidDetails(contactSubject, vapidKeys.publicKey, vapidKeys.privateKey);
  } catch {
    // ignore invalid subject if env misconfigured
  }

  app.get('/api/push/vapid-public-key', (_req, res) => {
    res.json({ publicKey: vapidKeys.publicKey });
  });

  app.post('/api/push/subscribe', (req, res) => {
    const body = req.body as {
      subscription?: StoredPushSubscription;
      reminders?: StoredReminderItem[];
    };
    const sub = body?.subscription;
    if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) {
      res.status(400).json({ error: 'Invalid push subscription object.' });
      return;
    }

    const subs = readSubscriptions();
    subs[sub.endpoint] = sub;
    writeSubscriptions(subs);

    if (Array.isArray(body.reminders)) {
      const remMap = readRemindersByEndpoint();
      remMap[sub.endpoint] = body.reminders
        .filter((r) => r && typeof r.id === 'string' && typeof r.title === 'string')
        .slice(0, 60);
      writeRemindersByEndpoint(remMap);
    }

    res.json({ ok: true });
  });

  app.post('/api/push/sync-reminders', (req, res) => {
    const body = req.body as {
      endpoint?: string;
      reminders?: StoredReminderItem[];
    };
    if (!body?.endpoint || !Array.isArray(body.reminders)) {
      res.status(400).json({ error: 'Endpoint and reminders array are required.' });
      return;
    }

    const remMap = readRemindersByEndpoint();
    remMap[body.endpoint] = body.reminders
      .filter((r) => r && typeof r.id === 'string' && typeof r.title === 'string')
      .slice(0, 60);
    writeRemindersByEndpoint(remMap);
    res.json({ ok: true, count: remMap[body.endpoint].length });
  });

  app.post('/api/push/unsubscribe', (req, res) => {
    const endpoint = String((req.body as { endpoint?: string })?.endpoint || '').trim();
    if (!endpoint) {
      res.json({ ok: true });
      return;
    }
    const subs = readSubscriptions();
    delete subs[endpoint];
    writeSubscriptions(subs);

    const remMap = readRemindersByEndpoint();
    delete remMap[endpoint];
    writeRemindersByEndpoint(remMap);
    res.json({ ok: true });
  });

  if (!pushTimerStarted) {
    pushTimerStarted = true;
    setInterval(() => {
      void dispatchDuePushNotifications();
    }, 30_000);
  }
}

async function dispatchDuePushNotifications(): Promise<void> {
  const subs = readSubscriptions();
  const remMap = readRemindersByEndpoint();
  const endpoints = Object.keys(subs);
  if (endpoints.length === 0) return;

  const now = Date.now();
  let subsChanged = false;
  let remsChanged = false;

  for (const endpoint of endpoints) {
    const sub = subs[endpoint];
    const items = remMap[endpoint];
    if (!sub || !Array.isArray(items) || items.length === 0) continue;

    for (const item of items) {
      if (
        !item.completed &&
        typeof item.dueAt === 'number' &&
        item.dueAt <= now &&
        (!item.notifiedAt || item.notifiedAt < item.dueAt)
      ) {
        item.notifiedAt = now;
        remsChanged = true;

        const payload = JSON.stringify({
          title: `INDIA Reminder · ${item.title}`,
          body:
            item.repeat === 'daily'
              ? 'Daily scheduled reminder from INDIA Super-OS'
              : 'Scheduled reminder from INDIA Super-OS',
          reminderId: item.id,
          tag: `india-rem-${item.id}`,
          url: '/?open=reminders',
        });

        try {
          await webpush.sendNotification(sub, payload);
        } catch (err: unknown) {
          const statusCode = (err as { statusCode?: number })?.statusCode;
          if (statusCode === 404 || statusCode === 410) {
            delete subs[endpoint];
            delete remMap[endpoint];
            subsChanged = true;
            remsChanged = true;
            break;
          }
        }
      }
    }
  }

  if (subsChanged) writeSubscriptions(subs);
  if (remsChanged) writeRemindersByEndpoint(remMap);
}
