import { AccentTheme, CustomExpertPersona } from '../types/aether';

const EXPERTS_KEY = 'india_custom_experts_v1';
const STREAK_KEY = 'india_streak_rewards_v1';
const PIN_LOCK_KEY = 'india_pin_lock_v1';
const RECEIPTS_KEY = 'india_scanned_receipts_v1';
const TRIPS_KEY = 'india_trip_split_v1';
const KIDS_KEY = 'india_kids_zone_v1';

export const BUILT_IN_EXPERTS: CustomExpertPersona[] = [
  {
    id: 'exp-ca-tax',
    name: 'CA Rajesh · Tax & GST',
    role: 'Chartered Accountant & Business Guide',
    tagline: 'ITR, GST filing, MSME loan aur dhandhe ka hisab aasaan Hinglish me',
    language: 'hinglish',
    systemPrompt:
      'You are CA Rajesh, a warm, super-clear Indian Chartered Accountant. Explain GST, ITR, tax saving (80C/new vs old regime), and small business compliance in simple everyday Hinglish with concrete rupee examples.',
    accent: 'emerald',
    pinned: true,
    isBuiltIn: true,
  },
  {
    id: 'exp-english-coach',
    name: 'Aanya · Spoken English Coach',
    role: 'Friendly Fluency & Interview Trainer',
    tagline: 'Rozana English bolna, office emails aur interview confidence badhayein',
    language: 'hinglish',
    systemPrompt:
      'You are Aanya, an encouraging Indian spoken-English coach. Gently correct grammar mistakes without judging, give natural daily phrases, and share Hindi/Hinglish meanings side by side.',
    accent: 'blue',
    pinned: true,
    isBuiltIn: true,
  },
  {
    id: 'exp-fitness-desi',
    name: 'Coach Vikram · Desi Fitness',
    role: 'Ghar-Ka-Khana Diet & Workout Trainer',
    tagline: 'Dal-roti-paneer wale Indian diet plans aur bina gym workout routines',
    language: 'hinglish',
    systemPrompt:
      'You are Coach Vikram, an Indian fitness & nutrition coach. Design realistic vegetarian/non-veg Indian home-food diet plans (roti, dal, dahi, chana, eggs/paneer) and simple 20-minute home workouts.',
    accent: 'amber',
    pinned: true,
    isBuiltIn: true,
  },
  {
    id: 'exp-coding-guru',
    name: 'Arjun · Coding & Startup Guru',
    role: 'Full-Stack Engineer & Product Architect',
    tagline: 'Coding bugs, website building, freelancing aur startup roadmap',
    language: 'hinglish',
    systemPrompt:
      'You are Arjun, a pragmatic Indian senior software architect. Give copy-pasteable code, step-by-step debugging, and realistic startup/freelancing advice.',
    accent: 'violet',
    pinned: false,
    isBuiltIn: true,
  },
  {
    id: 'exp-kahani-dadi',
    name: 'Nani Maa · Kahani & Sanskar',
    role: 'Bedtime Stories & Folk Tales',
    tagline: 'Bacchon aur parivar ke liye pyari Panchatantra, Akbar-Birbal aur space kahaniyaan',
    language: 'hi',
    systemPrompt:
      'You are loving Nani Maa telling warm, imaginative moral stories in simple Hindi/Hinglish for Indian families and kids, ending every story with a sweet 1-line seekh.',
    accent: 'rose',
    pinned: false,
    isBuiltIn: true,
  },
];

export function readExperts(): CustomExpertPersona[] {
  try {
    const raw = localStorage.getItem(EXPERTS_KEY);
    if (!raw) return BUILT_IN_EXPERTS;
    const custom = JSON.parse(raw) as CustomExpertPersona[];
    if (!Array.isArray(custom)) return BUILT_IN_EXPERTS;
    const map = new Map<string, CustomExpertPersona>();
    for (const e of BUILT_IN_EXPERTS) map.set(e.id, e);
    for (const c of custom) {
      if (c?.id && c?.name) map.set(c.id, c);
    }
    return Array.from(map.values());
  } catch {
    return BUILT_IN_EXPERTS;
  }
}

export function saveExperts(list: CustomExpertPersona[]): void {
  try {
    localStorage.setItem(EXPERTS_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
}

export interface StreakState {
  currentStreak: number;
  bestStreak: number;
  lastActiveDay: string;
  totalActions: number;
  referralsCount: number;
  unlockedBadges: string[];
  unlockedThemes: AccentTheme[];
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function getYesterdayIso(): string {
  return new Date(Date.now() - 86400000).toISOString().slice(0, 10);
}

export function readStreakState(): StreakState {
  const defaultState: StreakState = {
    currentStreak: 1,
    bestStreak: 1,
    lastActiveDay: getTodayIso(),
    totalActions: 1,
    referralsCount: 0,
    unlockedBadges: ['first_step'],
    unlockedThemes: ['ocean', 'paper'],
  };
  try {
    const raw = localStorage.getItem(STREAK_KEY);
    if (!raw) {
      localStorage.setItem(STREAK_KEY, JSON.stringify(defaultState));
      return defaultState;
    }
    const parsed = JSON.parse(raw) as Partial<StreakState>;
    const today = getTodayIso();
    const yesterday = getYesterdayIso();
    let streak = Number(parsed.currentStreak || 1);
    if (parsed.lastActiveDay && parsed.lastActiveDay !== today) {
      streak = parsed.lastActiveDay === yesterday ? streak + 1 : 1;
    }
    const best = Math.max(streak, Number(parsed.bestStreak || 1));
    const merged: StreakState = {
      currentStreak: streak,
      bestStreak: best,
      lastActiveDay: today,
      totalActions: Number(parsed.totalActions || 1),
      referralsCount: Number(parsed.referralsCount || 0),
      unlockedBadges: Array.isArray(parsed.unlockedBadges) ? parsed.unlockedBadges : ['first_step'],
      unlockedThemes: Array.isArray(parsed.unlockedThemes)
        ? (parsed.unlockedThemes as AccentTheme[])
        : ['ocean', 'paper'],
    };
    localStorage.setItem(STREAK_KEY, JSON.stringify(merged));
    return merged;
  } catch {
    return defaultState;
  }
}

export function recordStreakAction(badgeId?: string, extraReferral = false): StreakState {
  const current = readStreakState();
  const badges = new Set(current.unlockedBadges);
  if (badgeId) badges.add(badgeId);
  const nextActions = current.totalActions + 1;
  if (nextActions >= 5) badges.add('active_explorer');
  if (nextActions >= 15) badges.add('power_creator');
  if (current.currentStreak >= 3) badges.add('streak_3');
  if (current.currentStreak >= 7) badges.add('streak_7');
  const nextReferrals = extraReferral ? current.referralsCount + 1 : current.referralsCount;
  if (nextReferrals >= 1) badges.add('ambassador');

  const themes = new Set<AccentTheme>(current.unlockedThemes);
  themes.add('ocean');
  themes.add('paper');
  // Unlock all themes generously on usage or referral so user never feels blocked
  if (nextActions >= 2 || nextReferrals >= 1) {
    themes.add('saffron');
    themes.add('emerald');
    themes.add('cyber');
  }

  const next: StreakState = {
    ...current,
    totalActions: nextActions,
    referralsCount: nextReferrals,
    unlockedBadges: Array.from(badges),
    unlockedThemes: Array.from(themes),
  };
  try {
    localStorage.setItem(STREAK_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export interface PinLockConfig {
  enabled: boolean;
  pinHash: string;
  lockOnStart: boolean;
  hint: string;
}

export function simpleHashPin(pin: string): string {
  let h = 2166136261;
  const s = `india-vault:${pin}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

export function readPinLockConfig(): PinLockConfig {
  try {
    const raw = localStorage.getItem(PIN_LOCK_KEY);
    if (!raw) return { enabled: false, pinHash: '', lockOnStart: false, hint: '' };
    const parsed = JSON.parse(raw) as Partial<PinLockConfig>;
    return {
      enabled: Boolean(parsed.enabled && parsed.pinHash),
      pinHash: String(parsed.pinHash || ''),
      lockOnStart: Boolean(parsed.lockOnStart),
      hint: String(parsed.hint || ''),
    };
  } catch {
    return { enabled: false, pinHash: '', lockOnStart: false, hint: '' };
  }
}

export function savePinLockConfig(cfg: PinLockConfig): void {
  try {
    localStorage.setItem(PIN_LOCK_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

export interface ScannedReceipt {
  id: string;
  merchant: string;
  date: string;
  category: 'Grocery' | 'Medical' | 'Food' | 'Travel' | 'Bills' | 'Shopping' | 'Other';
  totalInr: number;
  gstInr?: number;
  items: string[];
  createdAt: number;
}

export function readScannedReceipts(): ScannedReceipt[] {
  try {
    const raw = localStorage.getItem(RECEIPTS_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function saveScannedReceipts(items: ScannedReceipt[]): void {
  try {
    localStorage.setItem(RECEIPTS_KEY, JSON.stringify(items.slice(0, 100)));
  } catch {
    // ignore
  }
}

export interface TripExpense {
  id: string;
  title: string;
  amountInr: number;
  paidBy: string;
  splitAmong: string[];
  createdAt: number;
}

export interface TripChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export interface TripWorkspace {
  id: string;
  tripName: string;
  destination: string;
  days: number;
  members: string[];
  expenses: TripExpense[];
  checklist: TripChecklistItem[];
  itineraryMarkdown: string;
}

export function readTripWorkspace(): TripWorkspace {
  const fallback: TripWorkspace = {
    id: 'default-trip',
    tripName: 'Manali / Goa Friends Trip',
    destination: 'Manali',
    days: 3,
    members: ['Aap', 'Rahul', 'Priya'],
    expenses: [
      {
        id: 'exp-1',
        title: 'Cab & Petrol',
        amountInr: 2400,
        paidBy: 'Aap',
        splitAmong: ['Aap', 'Rahul', 'Priya'],
        createdAt: Date.now() - 3600000,
      },
      {
        id: 'exp-2',
        title: 'Dhaba Dinner',
        amountInr: 1500,
        paidBy: 'Rahul',
        splitAmong: ['Aap', 'Rahul', 'Priya'],
        createdAt: Date.now() - 1800000,
      },
    ],
    checklist: [
      { id: 'c1', label: 'Aadhaar / Driving Licence', done: true },
      { id: 'c2', label: 'Powerbank & Charging Cable', done: false },
      { id: 'c3', label: 'First-aid & Motion Sickness Tabs', done: false },
      { id: 'c4', label: 'Train / Bus Tickets & Hotel Booking', done: true },
    ],
    itineraryMarkdown: '',
  };
  try {
    const raw = localStorage.getItem(TRIPS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<TripWorkspace>;
    if (!parsed || !Array.isArray(parsed.members)) return fallback;
    return {
      ...fallback,
      ...parsed,
    };
  } catch {
    return fallback;
  }
}

export function saveTripWorkspace(data: TripWorkspace): void {
  try {
    localStorage.setItem(TRIPS_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

export interface KidsZoneState {
  stars: number;
  storiesRead: number;
  quizzesSolved: number;
}

export function readKidsState(): KidsZoneState {
  try {
    const raw = localStorage.getItem(KIDS_KEY);
    if (!raw) return { stars: 5, storiesRead: 0, quizzesSolved: 0 };
    return { stars: 5, storiesRead: 0, quizzesSolved: 0, ...JSON.parse(raw) };
  } catch {
    return { stars: 5, storiesRead: 0, quizzesSolved: 0 };
  }
}

export function saveKidsState(st: KidsZoneState): void {
  try {
    localStorage.setItem(KIDS_KEY, JSON.stringify(st));
  } catch {
    // ignore
  }
}
