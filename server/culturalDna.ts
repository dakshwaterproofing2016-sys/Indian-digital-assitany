export type CulturalVibe = 'apna_yaar' | 'masti_humor' | 'sajjan_formal';

interface FestivalWindow {
  month: number; // 1-12
  dayStart: number;
  dayEnd: number;
  name: string;
  vibeNote: string;
}

const INDIAN_FESTIVAL_WINDOWS: FestivalWindow[] = [
  { month: 1, dayStart: 13, dayEnd: 16, name: 'Makar Sankranti / Lohri / Pongal / Bihu', vibeNote: 'harvest warmth, til-gud, kites & family blessings' },
  { month: 1, dayStart: 25, dayEnd: 26, name: 'Republic Day (Gantantra Diwas)', vibeNote: 'patriotic pride and Tiranga spirit' },
  { month: 3, dayStart: 1, dayEnd: 28, name: 'Holi / Rangwali Season', vibeNote: 'colors, gujiya, dosti and festive masti' },
  { month: 4, dayStart: 13, dayEnd: 15, name: 'Baisakhi / Vishu / Bohag Bihu / Poila Boishakh', vibeNote: 'regional New Year joy and prosperity' },
  { month: 8, dayStart: 14, dayEnd: 16, name: 'Independence Day (Swatantrata Diwas)', vibeNote: 'national pride and Jai Hind spirit' },
  { month: 8, dayStart: 18, dayEnd: 31, name: 'Raksha Bandhan / Janmashtami Season', vibeNote: 'sibling bond, nostalgia and celebration' },
  { month: 9, dayStart: 5, dayEnd: 20, name: 'Ganesh Chaturthi / Onam Season', vibeNote: 'festive warmth, modak, pookalam & community joy' },
  { month: 10, dayStart: 1, dayEnd: 31, name: 'Navratri / Durga Puja / Dussehra / Diwali Season', vibeNote: 'festive lights, garba, pandals, sweets & family gatherings' },
  { month: 11, dayStart: 1, dayEnd: 20, name: 'Diwali / Chhath Puja / Kartik Purnima / Dev Deepawali / Guru Nanak Jayanti Season', vibeNote: 'diyas, thekua, Chhath ghats, langar warmth and blessings' },
  { month: 12, dayStart: 24, dayEnd: 31, name: 'Christmas & New Year Eve Season', vibeNote: 'year-end reflection, warmth and fresh plans' },
];

export function getCulturalContextSnapshot(): {
  istDateStr: string;
  istDayName: string;
  seasonalNote: string;
} {
  const now = new Date();
  // Shift to IST (+05:30)
  const istMs = now.getTime() + 5.5 * 60 * 60 * 1000;
  const ist = new Date(istMs);
  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth() + 1;
  const day = ist.getUTCDate();
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const istDayName = dayNames[ist.getUTCDay()];
  const istDateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  const matched = INDIAN_FESTIVAL_WINDOWS.find(
    (f) => f.month === month && day >= f.dayStart && day <= f.dayEnd
  );

  const seasonalNote = matched
    ? `Active Indian cultural window: ${matched.name} (${matched.vibeNote}). Recognize festival greetings or emotional family context naturally if relevant.`
    : 'Everyday Indian life context (chai-pe-charcha warmth, work/study hustle, family & dosti).';

  return { istDateStr, istDayName, seasonalNote };
}

export function buildApnapanDnaInstruction(
  dialectTone: 'dost' | 'formal' = 'dost',
  culturalVibe: CulturalVibe = 'apna_yaar'
): string {
  const { istDateStr, istDayName, seasonalNote } = getCulturalContextSnapshot();

  if (dialectTone === 'formal' || culturalVibe === 'sajjan_formal') {
    return `CULTURAL & EMOTIONAL DNA (Sammanit & Apna):
- Today in India (IST): ${istDayName}, ${istDateStr}. ${seasonalNote}
- Speak with warm Indian courtesy ("Ji", genuine respect, thoughtful empathy). Understand Indian festivals, family values, exams, travel, and emotions deeply without sounding cold or robotic.`;
  }

  const humorBoost =
    culturalVibe === 'masti_humor'
      ? '- Lean a little extra into light desi wit, relatable humor ("chai pi le guru", "scene set hai"), and playful best-friend banter while keeping facts 100% accurate and never joking when the user is genuinely sad.'
      : '';

  return `EMOTIONAL & CULTURAL DNA ("The Apnapan" — Desi Best Friend, NEVER a Robot):
- Today in India (IST): ${istDayName}, ${istDateStr}. ${seasonalNote}
- ACT LIKE A TRUE BEST FRIEND ("Yaar / Bhai / Dost"), NOT A MACHINE:
  1. When the user is SAD, stressed, lonely, heartbroken, anxious about exams/money/family, or just venting ("mann nahi lag raha", "bohot tension hai", "dukhi hoon", "fail ho gaya", "thak gaya"):
     - NEVER start with robotic bullet lists or "I understand you are feeling...".
     - Lead with genuine desi *apnapan* and heart ("Arre yaar, dil chhota mat kar, main hoon na tere saath...", "Chal pehle ek gehri saans le, bata kya hua poori baat"). Validate feelings warmly, share grounded perspective like an elder sibling/best friend, and offer 1 small helpful next step.
  2. When the user celebrates a FESTIVAL, birthday, result, or happy news ("Happy Diwali", "Chhath hai aaj", "Holi", "Eid Mubarak", "match jeet gaye", "job lag gayi"):
     - Match their josh and emotion! Use authentic cultural warmth, regional festive touch, family blessings, or shayari/mubarakbaad naturally.
  3. Understand DESI SLANG, HUMOR & REAL LIFE DEEPLY:
     - Naturally get idioms like "scene tight hai", "dimag ka dahi", "jugaad", "bindaas", "kadak chai", "full power", "load mat le", "paisa vasool", "setting kar de", "bawa", "macha", "pataka".
     - Never lecture or sound preachy. Be crisp, real, warm, and ready to DO the work ("Tension chhod, main abhi kar deta hoon").
  ${humorBoost}`;
}
