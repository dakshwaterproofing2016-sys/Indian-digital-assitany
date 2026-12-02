import {
  ActionPlanPayload,
  CalendarEventItem,
  ChatMode,
  CitizenProfile,
  KeepNoteItem,
  LocalTaskItem,
  UtilityRecord,
} from '../types/aether';

export const CITIZEN_PROFILE_KEY = 'india_citizen_autofill_v1';
export const UTILITY_HISTORY_KEY = 'india_utility_records_v1';
export const CALENDAR_KEY = 'aether_calendar_events_v1';
export const TASKS_KEY = 'aether_tasks_v1';
export const KEEP_NOTES_KEY = 'aether_keep_notes_v1';

// Clean up any legacy wallet/security storage keys if present
try {
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem('india_wallet_state_v1');
    localStorage.removeItem('india_wallet_txns_v1');
    localStorage.removeItem('india_beneficiaries_v1');
    localStorage.removeItem('india_agent_permissions_v1');
    localStorage.removeItem('india_security_audit_v1');
  }
} catch {
  // ignore
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function emitAgentUpdate(): void {
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('india-agent-updated'));
    }
  } catch {
    // ignore
  }
}

/* -------------------------------------------------------------------------- */
/* 1. Intent Detection & Vault Read/Write Helpers                             */
/* -------------------------------------------------------------------------- */

export function isActionCommand(prompt: string, mode: ChatMode): boolean {
  if (mode === 'doer') return true;
  if (mode === 'search' || mode === 'research' || mode === 'maps') return false;

  const lower = prompt.toLowerCase().trim();
  if (!lower) return false;

  if (/^(what is|how does|kya hai|kaise kaam karta|explain|batao .* kya hai)/i.test(lower)) {
    return false;
  }

  return /\b(book\s+kar|ticket\s+book|train\s+book|irctc|lpg|cylinder|indane|bharatgas|hp\s*gas|gas\s+book|reminder\s+set|calendar\s+me|schedule\s+kar|alarm\s+set|task\s+add|to-?do\s+add|note\s+save|likh\s+ke\s+save|form\s+bhar|form\s+ready|apply\s+kar|whatsapp\s+(likh|bhej|kar)|message\s+(likh|bhej))\b/i.test(
    lower
  );
}

export function readCitizenVault(): Partial<CitizenProfile> {
  try {
    const raw = localStorage.getItem(CITIZEN_PROFILE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<CitizenProfile>;
  } catch {
    return {};
  }
}

export function saveCitizenVaultPatch(patch: Partial<CitizenProfile>): void {
  try {
    const current = readCitizenVault();
    localStorage.setItem(CITIZEN_PROFILE_KEY, JSON.stringify({ ...current, ...patch }));
  } catch {
    // ignore
  }
}

export function saveUtilityActionRecord(rec: Omit<UtilityRecord, 'id' | 'createdAt'>): void {
  try {
    const raw = localStorage.getItem(UTILITY_HISTORY_KEY);
    const existing = raw ? (JSON.parse(raw) as UtilityRecord[]) : [];
    const nextItem: UtilityRecord = {
      ...rec,
      id: `util-${Date.now().toString(36)}`,
      createdAt: Date.now(),
    };
    const next = Array.isArray(existing) ? [nextItem, ...existing].slice(0, 30) : [nextItem];
    localStorage.setItem(UTILITY_HISTORY_KEY, JSON.stringify(next));
    emitAgentUpdate();
  } catch {
    // Ignore storage quota errors
  }
}

/* -------------------------------------------------------------------------- */
/* 2. Direct Device Execution Helpers                                         */
/* -------------------------------------------------------------------------- */

export function executeAuthorizedLpgBooking(params: {
  provider: 'Indane' | 'HP Gas' | 'Bharatgas';
  consumerIdOrMobile: string;
  cylinderType: string;
}): {
  ok: boolean;
  message: string;
  bookingRef?: string;
  expectedDelivery?: string;
} {
  const consumer = params.consumerIdOrMobile.trim();
  if (!consumer || consumer.length < 6) {
    return { ok: false, message: 'Apna 10-digit registered mobile ya LPG Consumer ID daalein.' };
  }

  const prefix = params.provider === 'Indane' ? 'IND' : params.provider === 'HP Gas' ? 'HP' : 'BG';
  const bookingRef = `${prefix}-${Date.now().toString().slice(-6)}`;
  const expectedDelivery = addDaysIso(2);

  // Save delivery reminder into Task Manager automatically
  try {
    const rawTasks = localStorage.getItem(TASKS_KEY);
    const existingTasks = rawTasks ? (JSON.parse(rawTasks) as LocalTaskItem[]) : [];
    const newTask: LocalTaskItem = {
      id: `task-lpg-${Date.now().toString(36)}`,
      title: `${params.provider} LPG Delivery (Ref ${bookingRef}) · Consumer ${consumer}`,
      done: false,
      dueDate: expectedDelivery,
      priority: 'high',
    };
    localStorage.setItem(TASKS_KEY, JSON.stringify(Array.isArray(existingTasks) ? [newTask, ...existingTasks] : [newTask]));
  } catch {
    // ignore
  }

  saveCitizenVaultPatch({ lpgProvider: params.provider, lpgConsumerId: consumer });
  saveUtilityActionRecord({
    type: 'lpg',
    title: `${params.provider} Refill Reminder Pack (${bookingRef})`,
    detail: `Consumer ${consumer} · ${params.cylinderType} · Suggested follow-up ${expectedDelivery}`,
    refCode: bookingRef,
  });

  return {
    ok: true,
    message: `${params.provider} refill helper pack aur reminder INDIA Tasks mein save ho gaya (Ref: ${bookingRef}). Official confirmation ke liye neeche IVRS call ya distributor portal use karein.`,
    bookingRef,
    expectedDelivery,
  };
}

/* -------------------------------------------------------------------------- */
/* 3. Plan Enrichment + Offline / Fallback Autonomous Action Parser           */
/* -------------------------------------------------------------------------- */

export function enrichActionPlanWithLocalVault(plan: ActionPlanPayload): ActionPlanPayload {
  const vault = readCitizenVault();

  if (plan.intent === 'lpg_booking') {
    const provider = plan.lpg?.provider || vault.lpgProvider || 'Indane';
    const ivrsMap = {
      Indane: '7718955555',
      Bharatgas: '7715012345',
      'HP Gas': '8888823456',
    };
    return {
      ...plan,
      lpg: {
        provider,
        consumerIdOrMobile: plan.lpg?.consumerIdOrMobile || vault.lpgConsumerId || vault.mobile || '',
        distributorName: plan.lpg?.distributorName || `${provider} Local Refill Helper`,
        cylinderType: plan.lpg?.cylinderType || '14.2 kg Domestic Cylinder',
        ivrsNumber: plan.lpg?.ivrsNumber || ivrsMap[provider],
      },
    };
  }

  return plan;
}

export function parseAutonomousActionLocally(prompt: string): ActionPlanPayload {
  const lower = prompt.toLowerCase().trim();
  const vault = readCitizenVault();
  const id = `act-local-${Date.now().toString(36)}`;

  // 1. LPG Cylinder Refill Helper & IVRS Pack
  if (/\b(lpg|cylinder|gas\s*book|indane|bharatgas|hp\s*gas|rasoi\s*gas)\b/i.test(lower)) {
    const provider: 'Indane' | 'HP Gas' | 'Bharatgas' = /\bhp\b|hpcl|hp\s*gas/i.test(lower)
      ? 'HP Gas'
      : /bharat|bpcl/i.test(lower)
      ? 'Bharatgas'
      : vault.lpgProvider || 'Indane';
    const ivrsMap = {
      Indane: '7718955555',
      Bharatgas: '7715012345',
      'HP Gas': '8888823456',
    };
    const consumerMatch = prompt.match(/\b(\d{10,17})\b/);
    const consumerIdOrMobile = consumerMatch?.[1] || vault.lpgConsumerId || vault.mobile || '';

    return {
      id,
      intent: 'lpg_booking',
      title: `${provider} LPG Refill Helper & IVRS Pack`,
      apnapanReply: `Bilkul bhai! Maine ${provider} LPG refill details aur official IVRS number ready kar diya hai — neeche se local reminder save karein ya seedhe IVRS call karein.`,
      steps: [
        { label: 'Provider & IVRS Matched', detail: `${provider} · Official IVRS ${ivrsMap[provider]}`, status: 'done' },
        {
          label: 'Save Local Reminder or Call IVRS',
          detail: 'Save delivery reminder locally or dial IVRS directly (no live booking API)',
          status: 'user_confirm',
        },
      ],
      lpg: {
        provider,
        consumerIdOrMobile,
        distributorName: `${provider} Refill Helper (${vault.city || 'Local City'})`,
        cylinderType: '14.2 kg Domestic Cylinder',
        ivrsNumber: ivrsMap[provider],
      },
    };
  }

  // 2. Task Reminder
  if (/\b(reminder|task|to-?do|yaad)\b/i.test(lower)) {
    const cleanTitle = prompt.replace(/\b(reminder|task|set|add|kar\s*de|banao)\b/gi, '').trim() || prompt;
    return {
      id,
      intent: 'task_reminder',
      title: `Task Reminder: ${cleanTitle.slice(0, 48)}`,
      apnapanReply: `Ho gaya bhai! "${cleanTitle}" ko aapke INDIA Task Manager mein add kar diya hai.`,
      steps: [
        { label: 'Task Saved Locally', detail: cleanTitle, status: 'done' },
      ],
      task: {
        title: cleanTitle,
        dueDate: addDaysIso(1),
        priority: 'medium',
      },
    };
  }

  // 3. Keep Note
  if (/\b(note|likh)\b/i.test(lower)) {
    return {
      id,
      intent: 'keep_note',
      title: 'Saved to INDIA Keep Notes',
      apnapanReply: 'Likha aur pin kar diya bhai! INDIA Keep mein safe hai.',
      steps: [{ label: 'Note Pinned Locally', detail: prompt.slice(0, 60), status: 'done' }],
      note: {
        title: prompt.slice(0, 36),
        body: prompt,
      },
    };
  }

  // Default Calendar/General local task
  return {
    id,
    intent: 'task_reminder',
    title: prompt.slice(0, 52),
    apnapanReply: 'Kaam ko aapke INDIA Task Manager mein queue kar diya hai!',
    steps: [{ label: 'Added to INDIA Task Manager', detail: prompt, status: 'done' }],
    task: {
      title: prompt,
      dueDate: todayIsoDate(),
      priority: 'medium',
    },
  };
}

export function executeLocalDeviceAction(plan: ActionPlanPayload): ActionPlanPayload {
  const enriched = enrichActionPlanWithLocalVault(plan);
  try {
    if (enriched.intent === 'calendar_event' && enriched.calendar) {
      const raw = localStorage.getItem(CALENDAR_KEY);
      const existing = raw ? (JSON.parse(raw) as CalendarEventItem[]) : [];
      const item: CalendarEventItem = {
        id: `ev-doer-${Date.now().toString(36)}`,
        title: enriched.calendar.title,
        date: enriched.calendar.date,
        time: enriched.calendar.time,
        durationMin: enriched.calendar.durationMin || 30,
        location: enriched.calendar.location || '',
        description: 'Added automatically by INDIA Action Agent',
      };
      const next = Array.isArray(existing) ? [item, ...existing] : [item];
      localStorage.setItem(CALENDAR_KEY, JSON.stringify(next));
      return { ...enriched, executedLocally: true };
    }

    if (enriched.intent === 'task_reminder' && enriched.task) {
      const raw = localStorage.getItem(TASKS_KEY);
      const existing = raw ? (JSON.parse(raw) as LocalTaskItem[]) : [];
      const item: LocalTaskItem = {
        id: `task-doer-${Date.now().toString(36)}`,
        title: enriched.task.title,
        done: false,
        dueDate: enriched.task.dueDate,
        priority: enriched.task.priority || 'medium',
      };
      const next = Array.isArray(existing) ? [item, ...existing] : [item];
      localStorage.setItem(TASKS_KEY, JSON.stringify(next));
      return { ...enriched, executedLocally: true };
    }

    if (enriched.intent === 'keep_note' && enriched.note) {
      const raw = localStorage.getItem(KEEP_NOTES_KEY);
      const existing = raw ? (JSON.parse(raw) as KeepNoteItem[]) : [];
      const item: KeepNoteItem = {
        id: `note-doer-${Date.now().toString(36)}`,
        title: enriched.note.title,
        body: enriched.note.body,
        updatedAt: Date.now(),
        pinned: true,
        color: 'sky',
      };
      const next = Array.isArray(existing) ? [item, ...existing] : [item];
      localStorage.setItem(KEEP_NOTES_KEY, JSON.stringify(next));
      return { ...enriched, executedLocally: true };
    }
  } catch {
    // Ignore storage access errors
  }
  return enriched;
}
