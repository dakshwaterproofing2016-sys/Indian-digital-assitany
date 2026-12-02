import { addReminder, type IndiaReminder, type ReminderCategory } from './remindersEngine';
import { executeLocalDeviceAction } from './actionDoerEngine';

export interface KhataCustomerRecord {
  id: string;
  name: string;
  phone?: string;
  balanceDue: number;
  entries: Array<{
    id: string;
    type: 'udhaar' | 'jama';
    amount: number;
    note: string;
    createdAt: number;
  }>;
  updatedAt: number;
}

export interface VoiceKhataPayload {
  customerName: string;
  txType: 'udhaar' | 'jama';
  amount: number;
  note: string;
}

export interface VoiceReminderPayload {
  title: string;
  dueAt: number;
  category: ReminderCategory;
  repeat: 'none' | 'daily';
}

export interface VoiceNoteTaskPayload {
  kind: 'note' | 'task';
  text: string;
}

const KHATA_CUSTOMERS_KEY = 'india_khata_customers_v1';

export function emitKhatabookUpdated(): void {
  try {
    window.dispatchEvent(new CustomEvent('india-khata-updated'));
  } catch {
    // ignore
  }
}

export function emitRemindersUpdated(next?: IndiaReminder[]): void {
  try {
    window.dispatchEvent(new CustomEvent('india-reminders-updated', { detail: next }));
  } catch {
    // ignore
  }
}

export function applyVoiceKhataEntry(payload: VoiceKhataPayload): {
  customerName: string;
  txType: 'udhaar' | 'jama';
  amount: number;
  newBalance: number;
} {
  const cleanName =
    payload.customerName
      .trim()
      .replace(/\b\w/g, (c) => c.toUpperCase()) || 'Customer';
  const amount = Math.max(1, Math.round(Number(payload.amount) || 0));
  const txType: 'udhaar' | 'jama' = payload.txType === 'jama' ? 'jama' : 'udhaar';
  const note = payload.note.trim() || `Voice entry (${txType})`;

  let existingList: KhataCustomerRecord[] = [];
  try {
    const raw = window.localStorage.getItem(KHATA_CUSTOMERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) existingList = parsed;
    }
  } catch {
    existingList = [];
  }

  const idx = existingList.findIndex(
    (c) =>
      c.name.toLowerCase() === cleanName.toLowerCase() ||
      c.name.toLowerCase().includes(cleanName.toLowerCase()) ||
      cleanName.toLowerCase().includes(c.name.toLowerCase())
  );

  const entry = {
    id: `kh-${Date.now()}`,
    type: txType,
    amount,
    note,
    createdAt: Date.now(),
  };

  let newBalance = txType === 'udhaar' ? amount : -amount;
  let nextList: KhataCustomerRecord[];

  if (idx >= 0) {
    const cur = existingList[idx];
    newBalance = txType === 'udhaar' ? cur.balanceDue + amount : cur.balanceDue - amount;
    const updated: KhataCustomerRecord = {
      ...cur,
      balanceDue: newBalance,
      updatedAt: Date.now(),
      entries: [entry, ...(Array.isArray(cur.entries) ? cur.entries : [])].slice(0, 30),
    };
    nextList = [updated, ...existingList.filter((_, i) => i !== idx)];
  } else {
    const fresh: KhataCustomerRecord = {
      id: `cust-${Date.now()}`,
      name: cleanName,
      balanceDue: newBalance,
      updatedAt: Date.now(),
      entries: [entry],
    };
    nextList = [fresh, ...existingList];
  }

  try {
    window.localStorage.setItem(KHATA_CUSTOMERS_KEY, JSON.stringify(nextList));
  } catch {
    // ignore
  }
  emitKhatabookUpdated();
  return { customerName: idx >= 0 ? existingList[idx].name : cleanName, txType, amount, newBalance };
}

export function applyVoiceReminder(payload: VoiceReminderPayload): {
  reminder: IndiaReminder | null;
  all: IndiaReminder[];
} {
  const all = addReminder({
    title: payload.title.trim() || 'INDIA Reminder',
    dueAt: payload.dueAt,
    category: payload.category || 'general',
    repeat: payload.repeat || 'none',
  });
  emitRemindersUpdated(all);
  const created =
    all.find((r) => r.title === (payload.title.trim() || 'INDIA Reminder') && r.dueAt === payload.dueAt) ||
    all[all.length - 1] ||
    null;
  return { reminder: created, all };
}

export function applyVoiceNoteOrTask(payload: VoiceNoteTaskPayload): string {
  const cleanText = payload.text.trim();
  if (!cleanText) return 'Kuch text nahi mila.';

  if (payload.kind === 'task') {
    executeLocalDeviceAction({
      id: `voice-task-${Date.now()}`,
      intent: 'task_reminder',
      title: cleanText.slice(0, 48),
      apnapanReply: `Task add kar diya gaya: ${cleanText}`,
      steps: [{ label: 'Voice Task Saved', detail: cleanText, status: 'done' }],
      task: {
        title: cleanText,
        dueDate: new Date().toISOString().slice(0, 10),
        priority: 'medium',
      },
    });
    return `Task saved: "${cleanText}"`;
  }

  executeLocalDeviceAction({
    id: `voice-note-${Date.now()}`,
    intent: 'keep_note',
    title: cleanText.slice(0, 48),
    apnapanReply: `Note save kar diya gaya: ${cleanText}`,
    steps: [{ label: 'Voice Keep Note Saved', detail: cleanText, status: 'done' }],
    note: {
      title: cleanText.slice(0, 48),
      body: cleanText,
    },
  });
  return `Note saved: "${cleanText}"`;
}

export function parseRelativeOrClockTime(spoken: string, nowMs = Date.now()): number {
  const lower = spoken.toLowerCase();

  // 1. Relative minutes/hours: "10 minute baad", "2 ghante baad", "in 30 minutes"
  const relMin = lower.match(/\b(\d+)\s*(?:min|mins|minute|minutes|minta?)\s*(?:baad|later|mein|me|ke\s*baad)?\b/i);
  if (relMin) {
    const mins = Math.max(1, Math.min(720, Number(relMin[1]) || 10));
    return nowMs + mins * 60_000;
  }
  const relHr = lower.match(/\b(\d+)\s*(?:hr|hrs|hour|hours|ghante|ghanta)\s*(?:baad|later|mein|me)?\b/i);
  if (relHr) {
    const hrs = Math.max(1, Math.min(72, Number(relHr[1]) || 1));
    return nowMs + hrs * 3_600_000;
  }

  // 2. Clock time: "subah 7 baje", "shaam 6:30 baje", "at 9:15 pm"
  const clockMatch = lower.match(
    /\b(?:(subah|morning|dopahar|afternoon|shaam|sham|evening|raat|night)\s*)?(\d{1,2})(?::(\d{2}))?\s*(?:baje|am|pm)?\s*(subah|morning|dopahar|afternoon|shaam|sham|evening|raat|night|am|pm)?\b/i
  );

  const isTomorrow = /\b(kal|tomorrow|agle\s*din)\b/i.test(lower);
  const target = new Date(nowMs);
  if (isTomorrow) {
    target.setDate(target.getDate() + 1);
  }

  if (clockMatch && /\b(baje|am|pm|subah|shaam|sham|raat|morning|evening|night)\b/i.test(lower)) {
    let hour = Number(clockMatch[2]) || 9;
    const minute = Number(clockMatch[3]) || 0;
    const period = (clockMatch[4] || clockMatch[1] || '').toLowerCase();

    if (/pm|shaam|sham|evening|raat|night|dopahar|afternoon/.test(period)) {
      if (hour < 12) hour += 12;
    } else if (/am|subah|morning/.test(period)) {
      if (hour === 12) hour = 0;
    }
    target.setHours(hour % 24, minute % 60, 0, 0);
    if (!isTomorrow && target.getTime() <= nowMs) {
      target.setDate(target.getDate() + 1);
    }
    return target.getTime();
  }

  // Default: 15 minutes from now (or 9 AM tomorrow if "kal")
  if (isTomorrow) {
    target.setHours(9, 0, 0, 0);
    return target.getTime();
  }
  return nowMs + 15 * 60_000;
}

export function parseVoiceKhataFromText(rawText: string): VoiceKhataPayload | null {
  const text = rawText.trim();
  const lower = text.toLowerCase();
  const mentionsKhata =
    /\b(khata|khatabook|udhaar|udhar|jama|bakaya|hisab)\b/i.test(lower);
  if (!mentionsKhata) return null;

  const amtMatch = text.match(/(?:₹|rs\.?|rupaye|rupees?)?\s*(\d+(?:\.\d+)?)/i);
  if (!amtMatch) return null;
  const amount = Math.round(Number(amtMatch[1]) || 0);
  if (amount <= 0) return null;

  const txType: 'udhaar' | 'jama' = /\b(jama|mila|paid|diya|received|wapas|vaapas)\b/i.test(lower)
    ? 'jama'
    : 'udhaar';

  const cleanedForName = text
    .replace(/\b(khatabook|khata|me|mein|par|pe)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const nameMatch =
    cleanedForName.match(/^([A-Za-z][A-Za-z ]{1,24}?)\s+(?:ke\s+naam|ka|ki|ke|ne|ko)\b/i) ||
    cleanedForName.match(/\b([A-Za-z][A-Za-z ]{1,24}?)\s+(?:ka|ki|ke|ko)\s+\d+/i);

  const customerName = nameMatch?.[1]?.trim() || 'Customer';
  return {
    customerName,
    txType,
    amount,
    note: `Voice ${txType === 'udhaar' ? 'Udhaar' : 'Jama'} entry`,
  };
}

export function parseVoiceReminderFromText(rawText: string): VoiceReminderPayload | null {
  const text = rawText.trim();
  const lower = text.toLowerCase();
  if (!/\b(reminder|remind|alarm|yaad\s+dila)\b/i.test(lower)) return null;
  if (!/\b(set|lagao|laga\s+do|add|create|banao|karo|kar\s+do|rakh|rakho|dila)\b/i.test(lower)) {
    return null;
  }

  const dueAt = parseRelativeOrClockTime(text);
  const repeat: 'none' | 'daily' = /\b(roz|rozana|daily|har\s+din|every\s*day)\b/i.test(lower)
    ? 'daily'
    : 'none';

  const category: ReminderCategory = /\b(dawai|medicine|tablet|pani|water|gym|yoga|health)\b/i.test(lower)
    ? 'health'
    : /\b(bill|bijli|emi|rent|recharge|tax)\b/i.test(lower)
    ? 'bill'
    : /\b(padhai|study|exam|homework|revision)\b/i.test(lower)
    ? 'study'
    : 'task';

  const title = text
    .replace(/\b(kal|tomorrow|aaj|subah|shaam|sham|raat|dopahar|daily|roz|rozana)\b/gi, ' ')
    .replace(/\b\d+\s*(?:min|mins|minute|minutes|hr|hrs|hour|hours|ghante|ghanta)\s*(?:baad|later|mein|me|ke\s*baad)?\b/gi, ' ')
    .replace(/\b\d{1,2}(?::\d{2})?\s*(?:baje|am|pm)\b/gi, ' ')
    .replace(/\b(ka|ki|ke|ko|me|mein|pe|par)\s+(?:reminder|alarm)\b/gi, ' ')
    .replace(/\b(reminder|remind\s+me|alarm|yaad\s+dilana|yaad\s+dila\s+dena|set\s+karo|lagao|laga\s+do|kar\s+do|karo)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    title: title.length >= 2 ? title.replace(/^\w/, (c) => c.toUpperCase()) : 'Scheduled Reminder',
    dueAt,
    category,
    repeat,
  };
}

export function parseVoiceNoteOrTaskFromText(rawText: string): VoiceNoteTaskPayload | null {
  const text = rawText.trim();
  const lower = text.toLowerCase();

  const isNote = /\b(note\s+(?:save|likh|add|banao)|keep\s+note|likh\s+ke\s+save)\b/i.test(lower);
  const isTask = /\b(task\s+(?:add|likh|banao|save)|to-?do\s+add)\b/i.test(lower);
  if (!isNote && !isTask) return null;

  const cleaned = text
    .replace(/^.*?\b(?:note|task|to-?do)\s*(?:save|likh|add|banao)?\s*(?:karo|kar\s*do|ki)?\s*[:\-]?\s*/i, '')
    .trim();
  if (cleaned.length < 2) return null;

  return {
    kind: isTask ? 'task' : 'note',
    text: cleaned,
  };
}
