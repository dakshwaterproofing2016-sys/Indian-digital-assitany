import {
  CalendarEventItem,
  HealthWellnessLog,
  LocalTaskItem,
  ProactiveAdviceItem,
} from '../types/aether';

const HEALTH_STORAGE_KEY = 'india_health_architect_v1';
const CALENDAR_STORAGE_KEY = 'aether_calendar_events_v1';
const TASKS_STORAGE_KEY = 'aether_tasks_v1';

export function getTodayDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createDefaultHealthLog(): HealthWellnessLog {
  return {
    date: getTodayDateStr(),
    sleepHours: 7.0,
    waterGlasses: 4,
    steps: 4200,
    heartRateBpm: 72,
    workoutMins: 20,
    focusMins: 90,
    mood: 'balanced',
    wakeTime: '06:30',
    sleepTargetTime: '22:45',
  };
}

export function safeReadHealthLog(): HealthWellnessLog {
  const today = getTodayDateStr();
  try {
    const raw = localStorage.getItem(HEALTH_STORAGE_KEY);
    if (!raw) return createDefaultHealthLog();
    const parsed = JSON.parse(raw) as Partial<HealthWellnessLog>;
    if (parsed.date !== today) {
      // Carry forward routine schedule preferences for new day while resetting daily counters cleanly
      return {
        ...createDefaultHealthLog(),
        wakeTime: parsed.wakeTime || '06:30',
        sleepTargetTime: parsed.sleepTargetTime || '22:45',
        wearableDeviceName: parsed.wearableDeviceName,
      };
    }
    return {
      ...createDefaultHealthLog(),
      ...parsed,
    };
  } catch {
    return createDefaultHealthLog();
  }
}

export function safeWriteHealthLog(log: HealthWellnessLog): void {
  try {
    localStorage.setItem(HEALTH_STORAGE_KEY, JSON.stringify(log));
  } catch {
    // Ignore restricted storage errors
  }
}

export function readTodayCalendarEvents(): CalendarEventItem[] {
  const today = getTodayDateStr();
  try {
    const raw = localStorage.getItem(CALENDAR_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CalendarEventItem[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((ev) => ev && ev.date === today)
      .sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  } catch {
    return [];
  }
}

export function addEventToIndiaCalendar(
  title: string,
  time = '17:00',
  durationMin = 30,
  description = 'Added proactively by INDIA Life & Health Architect'
): CalendarEventItem {
  const nextEvent: CalendarEventItem = {
    id: `ev-arch-${Date.now()}`,
    title,
    date: getTodayDateStr(),
    time,
    durationMin,
    description,
  };
  try {
    const raw = localStorage.getItem(CALENDAR_STORAGE_KEY);
    const existing = raw ? (JSON.parse(raw) as CalendarEventItem[]) : [];
    const next = Array.isArray(existing) ? [...existing, nextEvent] : [nextEvent];
    localStorage.setItem(CALENDAR_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage failures
  }
  return nextEvent;
}

export function readPendingIndiaTasks(): LocalTaskItem[] {
  try {
    const raw = localStorage.getItem(TASKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LocalTaskItem[];
    return Array.isArray(parsed) ? parsed.filter((t) => t && !t.done) : [];
  } catch {
    return [];
  }
}

export function addTaskToIndiaTasks(title: string, priority: 'low' | 'medium' | 'high' = 'medium'): void {
  try {
    const raw = localStorage.getItem(TASKS_STORAGE_KEY);
    const existing = raw ? (JSON.parse(raw) as LocalTaskItem[]) : [];
    const nextTask: LocalTaskItem = {
      id: `task-arch-${Date.now()}`,
      title,
      done: false,
      dueDate: getTodayDateStr(),
      priority,
    };
    const next = Array.isArray(existing) ? [nextTask, ...existing] : [nextTask];
    localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage failures
  }
}

/**
 * Generates automatic, proactive advice based on time-of-day, wearable heart rate,
 * hydration pace, steps, sleep recovery, calendar load, and pending tasks.
 */
export function buildProactiveAdvice(
  log: HealthWellnessLog,
  todayEvents: CalendarEventItem[],
  pendingTasks: LocalTaskItem[]
): ProactiveAdviceItem[] {
  const now = new Date();
  const hour = now.getHours();
  const adviceList: ProactiveAdviceItem[] = [];

  // 1. Heart Rate / Stress wearable insight
  if (log.heartRateBpm !== null && log.heartRateBpm >= 98) {
    adviceList.push({
      id: 'hr-recovery',
      category: 'health',
      urgency: 'now',
      title: `Elevated Heart Rate (${log.heartRateBpm} BPM)`,
      advice:
        'Aapka resting pulse thoda high hai. 2 minute ka 4-7-8 breathing break aur ek glass paani lene se stress aur HR turant calm hoga.',
      actionLabel: 'Start 4-7-8 Breath',
      actionType: 'start_breath',
    });
  }

  // 2. Hydration pace relative to time of day
  const expectedGlasses = Math.min(8, Math.max(1, Math.floor((hour - 6) / 2)));
  if (hour >= 8 && log.waterGlasses < expectedGlasses) {
    adviceList.push({
      id: 'hydration-nudge',
      category: 'hydration',
      urgency: 'now',
      title: `Hydration Behind Pace (${log.waterGlasses}/8 glasses)`,
      advice: `Abhi ${expectedGlasses}+ glasses tak hona chahiye tha. Mild dehydration focus aur energy 20% kam kar deta hai.`,
      actionLabel: '+1 Glass Water',
      actionType: 'log_water',
    });
  }

  // 3. Sleep debt / recovery advice
  if (log.sleepHours < 6.5) {
    adviceList.push({
      id: 'sleep-debt',
      category: 'sleep',
      urgency: 'daily',
      title: `Low Sleep Recovery (${log.sleepHours}h logged)`,
      advice:
        'Aaj neend 6.5h se kam rahi. Dopahar mein 20-min power nap ya shaam 4 PM ke baad caffeine avoid karein, aur aaj 10:15 PM par wind-down block set karein.',
      actionLabel: 'Schedule Wind-Down',
      actionType: 'add_calendar',
      suggestedTime: '22:15',
    });
  }

  // 4. Calendar + High-Priority Task Productivity Synchronization
  const highTasks = pendingTasks.filter((t) => t.priority === 'high');
  if (highTasks.length > 0 && todayEvents.length < 4) {
    const nextHour = String(Math.min(21, hour + 1)).padStart(2, '0') + ':00';
    adviceList.push({
      id: 'deep-focus-sync',
      category: 'productivity',
      urgency: 'upcoming',
      title: `${highTasks.length} High-Priority Task${highTasks.length > 1 ? 's' : ''} Pending`,
      advice: `"${highTasks[0].title}" ke liye aapke Calendar mein abhi slot khali hai. Abhi 45-min distraction-free sprint block karein.`,
      actionLabel: 'Block Focus Slot',
      actionType: 'add_calendar',
      suggestedTime: nextHour,
    });
  } else if (todayEvents.length > 0) {
    const upcoming = todayEvents.find((ev) => {
      const [hStr] = (ev.time || '00:00').split(':');
      return Number(hStr) >= hour;
    });
    if (upcoming) {
      adviceList.push({
        id: 'upcoming-event-prep',
        category: 'routine',
        urgency: 'upcoming',
        title: `Upcoming: ${upcoming.title} at ${upcoming.time}`,
        advice:
          'Meeting ya schedule se 10 minute pehle paani pi lein, screen brightness check karein, aur 3 key points note kar lein.',
        actionLabel: 'Add Prep Task',
        actionType: 'add_task',
      });
    }
  }

  // 5. Movement & Step Goal
  if (log.steps < 7500 && hour >= 16) {
    adviceList.push({
      id: 'evening-walk',
      category: 'health',
      urgency: 'now',
      title: `${7500 - log.steps} Steps Remaining for Daily Goal`,
      advice:
        'Shaam ko 20-25 minute brisk walk se 2,500+ steps poore ho jayenge aur raat ki deep sleep quality improve hogi.',
      actionLabel: 'Schedule 18:30 Walk',
      actionType: 'add_calendar',
      suggestedTime: '18:30',
    });
  }

  // 6. Night Wind-Down
  if (hour >= 21) {
    adviceList.push({
      id: 'night-wind-down',
      category: 'sleep',
      urgency: 'now',
      title: `Evening Wind-Down Towards ${log.sleepTargetTime}`,
      advice:
        'Phone blue light kam karein, kal ke 2 sabse zaroori kaam Tasks mein likh kar dimag relax karein.',
      actionLabel: 'Log Sleep Prep',
      actionType: 'add_task',
    });
  }

  // Guarantee at least 2 crisp actionable nudges
  if (adviceList.length === 0) {
    adviceList.push({
      id: 'peak-flow',
      category: 'routine',
      urgency: 'daily',
      title: 'Steady Energy & Routine Flow',
      advice:
        'Aapka sleep, hydration aur schedule balanced chal raha hai. Har 50 minute kaam ke baad 3 minute walk aur eye-rest lena na bhulein.',
      actionLabel: '+1,500 Walk Steps',
      actionType: 'log_steps',
    });
  }

  return adviceList.slice(0, 4);
}

/**
 * Parses Google Fit / Apple Health / Fitbit CSV or JSON export on-device
 */
export function parseWearableExportText(raw: string): Partial<HealthWellnessLog> | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      const data = JSON.parse(trimmed);
      const item = Array.isArray(data) ? data[data.length - 1] : data;
      return {
        steps: typeof item?.steps === 'number' ? item.steps : undefined,
        heartRateBpm: typeof item?.heartRate === 'number' ? item.heartRate : typeof item?.bpm === 'number' ? item.bpm : undefined,
        sleepHours: typeof item?.sleepHours === 'number' ? item.sleepHours : undefined,
        waterGlasses: typeof item?.waterGlasses === 'number' ? item.waterGlasses : undefined,
        wearableDeviceName: typeof item?.device === 'string' ? item.device : 'Imported Wearable Data',
        lastSyncedAt: Date.now(),
      };
    }
    // Simple CSV row extraction (e.g. "steps,bpm,sleep\n8420,74,7.5")
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length >= 2) {
      const headers = lines[0].toLowerCase().split(',').map((h) => h.trim());
      const vals = lines[lines.length - 1].split(',').map((v) => v.trim());
      const getNum = (names: string[]) => {
        const idx = headers.findIndex((h) => names.some((n) => h.includes(n)));
        if (idx >= 0 && vals[idx] && Number.isFinite(Number(vals[idx]))) return Number(vals[idx]);
        return undefined;
      };
      return {
        steps: getNum(['step']),
        heartRateBpm: getNum(['heart', 'bpm', 'hr', 'pulse']),
        sleepHours: getNum(['sleep']),
        waterGlasses: getNum(['water']),
        wearableDeviceName: 'Imported Health CSV',
        lastSyncedAt: Date.now(),
      };
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Web Bluetooth Standard Heart Rate Service (0x180d -> 0x2a37) connector
 */
export async function connectBluetoothSmartwatch(
  onBpm: (bpm: number, deviceName: string) => void
): Promise<{ ok: boolean; deviceName?: string; error?: string }> {
  const nav = navigator as unknown as { bluetooth?: { requestDevice: (opts: any) => Promise<any> } };
  if (!nav?.bluetooth?.requestDevice) {
    return {
      ok: false,
      error:
        'Web Bluetooth is not supported in this browser view. Open in Chrome on Android/Desktop or import smartwatch CSV/JSON.',
    };
  }
  try {
    const device = await nav.bluetooth.requestDevice({
      filters: [{ services: [0x180d] }],
      optionalServices: [0x180f],
    });
    const server = await device.gatt?.connect();
    if (!server) {
      return { ok: false, error: 'Could not open GATT connection with watch.' };
    }
    const service = await server.getPrimaryService(0x180d);
    const char = await service.getCharacteristic(0x2a37);
    await char.startNotifications();
    const deviceName = device.name || 'Bluetooth Smartwatch';
    char.addEventListener('characteristicvaluechanged', (event: any) => {
      const value: DataView | undefined = event?.target?.value;
      if (!value) return;
      const flags = value.getUint8(0);
      const is16Bit = (flags & 0x01) !== 0;
      const bpm = is16Bit ? value.getUint16(1, true) : value.getUint8(1);
      if (bpm > 30 && bpm < 240) {
        onBpm(bpm, deviceName);
      }
    });
    return { ok: true, deviceName };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Bluetooth pairing cancelled or unavailable.',
    };
  }
}
