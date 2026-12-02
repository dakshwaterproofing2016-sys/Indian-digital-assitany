import { AppSettings, ChatThread, SelfHealLogEntry } from '../types/aether';

const KEYS = {
  THREADS: 'aether_threads_v1',
  SETTINGS: 'aether_settings_v1',
  HEAL_LOG: 'aether_heal_log_v1',
};

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  reasoningDepth: 'instant',
  webSearchDefault: true,
  language: 'mirror',
  voice: 'Kore',
  dialectTone: 'dost',
  culturalVibe: 'apna_yaar',
  bandwidthMode: 'auto',
  lockInDevice: false,
  savedCity: '',
  spaceWallpaper: true,
  spaceTheme: 'cosmic_space',
  spaceSpeed: 'calm',
};

export function createEmptyThread(mode: ChatThread['mode'] = 'chat'): ChatThread {
  return {
    id: `thread-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    title: 'New Conversation',
    mode,
    messages: [],
    updatedAt: Date.now(),
  };
}

function safeRemoveItem(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore storage access errors in restricted WebViews
  }
}

export function safeReadThreads(onAutoRepair?: (entry: SelfHealLogEntry) => void): ChatThread[] {
  try {
    const raw = localStorage.getItem(KEYS.THREADS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      throw new Error('Corrupted threads container format');
    }
    const sanitized: ChatThread[] = parsed
      .filter((t) => t && typeof t.id === 'string' && Array.isArray(t.messages))
      .map((t) => ({
        id: t.id,
        title: typeof t.title === 'string' ? t.title : 'Untitled Conversation',
        mode: ['chat', 'photo', 'video', 'doer', 'search', 'research', 'maps'].includes(t.mode)
          ? t.mode
          : 'chat',
        messages: t.messages.filter(
          (m: any) =>
            m &&
            typeof m.id === 'string' &&
            typeof m.content === 'string' &&
            !(m.role === 'assistant' && m.content.trim() === '' && !m.error && !m.generatedMedia)
        ),
        updatedAt: typeof t.updatedAt === 'number' ? t.updatedAt : Date.now(),
      }));
    return sanitized;
  } catch (err) {
    safeRemoveItem(KEYS.THREADS);
    onAutoRepair?.({
      id: `heal-${Date.now()}`,
      timestamp: Date.now(),
      source: 'Storage Integrity',
      errorMessage: err instanceof Error ? err.message : 'Corrupted conversation cache',
      actionTaken: 'Automatically cleared malformed local storage block and restored clean workspace.',
      resolved: true,
    });
    return [];
  }
}

export function safeWriteThreads(threads: ChatThread[], onAutoRepair?: (entry: SelfHealLogEntry) => void): void {
  const trimmed = threads.slice(0, 30).map((t) => ({
    ...t,
    messages: t.messages.map((m) => ({
      ...m,
      generatedMedia:
        m.generatedMedia?.kind === 'video'
          ? {
              ...m.generatedMedia,
              video: { ...m.generatedMedia.video, autoExportVideo: false },
            }
          : m.generatedMedia,
      // Keep base64 image payloads compact in storage to avoid QuotaExceededError
      attachments: m.attachments?.map((a) => ({
        ...a,
        data: a.data.length > 200000 ? '' : a.data,
        previewUrl: undefined,
      })),
    })),
  }));

  try {
    localStorage.setItem(KEYS.THREADS, JSON.stringify(trimmed));
  } catch {
    try {
      const compact = trimmed.slice(0, 10).map((t) => ({
        ...t,
        messages: t.messages.map((m) => ({
          ...m,
          generatedMedia: m.generatedMedia
            ? m.generatedMedia.kind === 'photo'
              ? {
                  ...m.generatedMedia,
                  photo: { ...m.generatedMedia.photo, realPhotoDataUrl: null, photoCandidates: undefined },
                }
              : {
                  ...m.generatedMedia,
                  video: {
                    ...m.generatedMedia.video,
                    scenes: m.generatedMedia.video.scenes.map((sc) => ({
                      ...sc,
                      photoDataUrl: null,
                    })),
                  },
                }
            : undefined,
        })),
      }));
      localStorage.setItem(KEYS.THREADS, JSON.stringify(compact));
      onAutoRepair?.({
        id: `heal-${Date.now()}`,
        timestamp: Date.now(),
        source: 'Storage Quota',
        errorMessage: 'Browser storage quota reached',
        actionTaken: 'Automatically trimmed older cached attachments to preserve recent conversations.',
        resolved: true,
      });
    } catch {
      safeRemoveItem(KEYS.THREADS);
    }
  }
}

export function safeReadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(KEYS.SETTINGS);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      theme: parsed?.theme === 'light' ? 'light' : 'dark',
      spaceWallpaper: parsed?.spaceWallpaper !== false,
      spaceTheme: ['cosmic_space', 'solar_system', 'monsoon_night', 'diwali_sky'].includes(parsed?.spaceTheme)
        ? parsed.spaceTheme
        : 'cosmic_space',
      spaceSpeed: parsed?.spaceSpeed === 'warp' ? 'warp' : 'calm',
    };
  } catch {
    safeRemoveItem(KEYS.SETTINGS);
    return DEFAULT_SETTINGS;
  }
}

export function safeWriteSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings));
  } catch {
    // Ignore storage write errors cleanly
  }
}

export function safeReadHealLogs(): SelfHealLogEntry[] {
  try {
    const raw = localStorage.getItem(KEYS.HEAL_LOG);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 30) : [];
  } catch {
    safeRemoveItem(KEYS.HEAL_LOG);
    return [];
  }
}

export function appendHealLog(entry: SelfHealLogEntry): SelfHealLogEntry[] {
  const existing = safeReadHealLogs();
  const next = [entry, ...existing].slice(0, 30);
  try {
    localStorage.setItem(KEYS.HEAL_LOG, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function clearHealLogs(): void {
  safeRemoveItem(KEYS.HEAL_LOG);
}
