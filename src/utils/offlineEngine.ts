import {
  BandwidthMode,
  ChatThread,
  LocalDirectoryContact,
} from '../types/aether';

export interface OfflineAnswer {
  handled: boolean;
  category: 'math' | 'unit' | 'directory' | 'translate' | 'education' | 'cache' | 'fallback';
  title: string;
  answer: string;
}

const CUSTOM_DIRECTORY_KEY = 'india_local_directory_v1';
const OFFLINE_QA_CACHE_KEY = 'india_offline_qa_cache_v1';

export interface LearnedOfflineQa {
  question: string;
  answer: string;
  savedAt: number;
}

export function saveOfflineLearnedQa(question: string, answer: string): void {
  const cleanQ = question.trim();
  const cleanA = answer.trim();
  if (cleanQ.length < 4 || cleanA.length < 12) return;
  try {
    const raw = localStorage.getItem(OFFLINE_QA_CACHE_KEY);
    const list: LearnedOfflineQa[] = raw ? JSON.parse(raw) : [];
    const normalizedQ = cleanQ.toLowerCase();
    const filtered = Array.isArray(list)
      ? list.filter((item) => item && item.question.toLowerCase() !== normalizedQ)
      : [];
    const next = [
      {
        question: cleanQ.slice(0, 260),
        answer: cleanA.slice(0, 2200),
        savedAt: Date.now(),
      },
      ...filtered,
    ].slice(0, 120);
    localStorage.setItem(OFFLINE_QA_CACHE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function searchOfflineLearnedQa(query: string): LearnedOfflineQa | null {
  try {
    const raw = localStorage.getItem(OFFLINE_QA_CACHE_KEY);
    if (!raw) return null;
    const list = JSON.parse(raw) as LearnedOfflineQa[];
    if (!Array.isArray(list) || list.length === 0) return null;
    const lower = query.trim().toLowerCase();
    const tokens = lower.split(/\s+/).filter((t) => t.length >= 3);
    if (tokens.length === 0) return null;

    let best: { item: LearnedOfflineQa; score: number } | null = null;
    for (const item of list) {
      if (!item?.question || !item?.answer) continue;
      const qLower = item.question.toLowerCase();
      if (qLower === lower) return item;
      const hits = tokens.filter((t) => qLower.includes(t)).length;
      if (hits >= Math.min(2, tokens.length)) {
        const ratio = hits / Math.max(1, tokens.length);
        if (!best || ratio > best.score) {
          best = { item, score: ratio };
        }
      }
    }
    return best ? best.item : null;
  } catch {
    return null;
  }
}

export function detectNetworkProfile(bandwidthMode: BandwidthMode): {
  online: boolean;
  effectiveType: string;
  profile: 'offline' | 'lite' | 'normal' | 'edge';
} {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const online = nav ? nav.onLine !== false : true;
  const conn = (nav as unknown as { connection?: { effectiveType?: string; saveData?: boolean } })?.connection;
  const effectiveType = conn?.effectiveType || '4g';
  const saveData = Boolean(conn?.saveData);

  if (bandwidthMode === 'edge') {
    return { online, effectiveType, profile: 'edge' };
  }
  if (bandwidthMode === 'offline' || !online) {
    return { online, effectiveType, profile: 'offline' };
  }
  if (
    bandwidthMode === 'lite' ||
    saveData ||
    effectiveType === 'slow-2g' ||
    effectiveType === '2g' ||
    effectiveType === '3g'
  ) {
    return { online, effectiveType, profile: 'lite' };
  }
  return { online, effectiveType, profile: 'normal' };
}

/* -------------------------------------------------------------------------- */
/* 1. Safe Recursive-Descent Math & Formula Evaluator (NO eval / Function)    */
/* -------------------------------------------------------------------------- */

function safeEvalMath(expr: string): number | null {
  const cleaned = expr
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/\bpi\b/gi, String(Math.PI))
    .replace(/\bsqrt\s*\(/gi, 'Q(')
    .replace(/\s+/g, '');

  if (!/^[0-9+\-*/().%^Q]+$/.test(cleaned) || cleaned.length === 0 || cleaned.length > 120) {
    return null;
  }

  let pos = 0;

  const parseExpr = (): number => {
    let val = parseTerm();
    while (pos < cleaned.length) {
      const ch = cleaned[pos];
      if (ch === '+') {
        pos++;
        val += parseTerm();
      } else if (ch === '-') {
        pos++;
        val -= parseTerm();
      } else {
        break;
      }
    }
    return val;
  };

  const parseTerm = (): number => {
    let val = parsePower();
    while (pos < cleaned.length) {
      const ch = cleaned[pos];
      if (ch === '*') {
        pos++;
        val *= parsePower();
      } else if (ch === '/') {
        pos++;
        const d = parsePower();
        if (d === 0) throw new Error('Division by zero');
        val /= d;
      } else if (ch === '%') {
        pos++;
        const d = parsePower();
        if (d === 0) throw new Error('Modulo by zero');
        val %= d;
      } else {
        break;
      }
    }
    return val;
  };

  const parsePower = (): number => {
    let val = parseUnary();
    if (pos < cleaned.length && cleaned[pos] === '^') {
      pos++;
      val = Math.pow(val, parsePower());
    }
    return val;
  };

  const parseUnary = (): number => {
    if (cleaned[pos] === '+') {
      pos++;
      return parseUnary();
    }
    if (cleaned[pos] === '-') {
      pos++;
      return -parseUnary();
    }
    if (cleaned[pos] === 'Q' && cleaned[pos + 1] === '(') {
      pos += 2;
      const inner = parseExpr();
      if (cleaned[pos] !== ')') throw new Error('Unclosed sqrt');
      pos++;
      if (inner < 0) throw new Error('Negative sqrt');
      return Math.sqrt(inner);
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    if (cleaned[pos] === '(') {
      pos++;
      const inner = parseExpr();
      if (cleaned[pos] !== ')') throw new Error('Unclosed bracket');
      pos++;
      return inner;
    }
    const start = pos;
    let seenDot = false;
    while (pos < cleaned.length && (/[0-9]/.test(cleaned[pos]) || (cleaned[pos] === '.' && !seenDot))) {
      if (cleaned[pos] === '.') seenDot = true;
      pos++;
    }
    if (start === pos) throw new Error('Expected number');
    return Number(cleaned.slice(start, pos));
  };

  try {
    const result = parseExpr();
    if (pos !== cleaned.length || !Number.isFinite(result)) return null;
    return result;
  } catch {
    return null;
  }
}

function trySolveMathOrUnit(query: string): OfflineAnswer | null {
  const q = query.trim();

  // Offline GST Calculator: "gst 18% on 2500", "2500 + 18% gst", "18% gst 2500"
  const gstMatch =
    q.match(/gst\s*(?:@|at)?\s*(\d+(?:\.\d+)?)\s*%?\s*(?:on|of|for)?\s*(\d+(?:\.\d+)?)/i) ||
    q.match(/(\d+(?:\.\d+)?)\s*(?:\+|plus|with)?\s*(\d+(?:\.\d+)?)\s*%?\s*gst/i);
  if (gstMatch && /\bgst\b/i.test(q)) {
    const first = Number(gstMatch[1]);
    const second = Number(gstMatch[2]);
    // Heuristic: GST slabs are typically <= 40%
    const rate = first <= 40 ? first : second;
    const amount = first <= 40 ? second : first;
    if (amount > 0 && rate >= 0) {
      const gstAmt = (amount * rate) / 100;
      const cgst = gstAmt / 2;
      const totalWithGst = amount + gstAmt;
      const baseExcludingGst = amount / (1 + rate / 100);
      const includedGst = amount - baseExcludingGst;
      return {
        handled: true,
        category: 'math',
        title: `Offline GST Calculator (${rate}% GST)`,
        answer: [
          `For **₹${amount.toLocaleString('en-IN')}** at **${rate}% GST**:`,
          `- **Exclusive GST (+${rate}%):** GST = **₹${gstAmt.toFixed(2)}** (CGST ₹${cgst.toFixed(2)} + SGST ₹${cgst.toFixed(2)}) → Total = **₹${totalWithGst.toLocaleString('en-IN', { maximumFractionDigits: 2 })}**`,
          `- **Inclusive GST (if ₹${amount} already includes GST):** Base Price = **₹${baseExcludingGst.toFixed(2)}**, GST component = **₹${includedGst.toFixed(2)}**`,
        ].join('\n'),
      };
    }
  }

  // Offline EMI Loan Calculator: "emi 500000 9% 60", "emi 100000 at 10% for 12 months"
  if (/\bemi\b|\bloan\b/i.test(q)) {
    const nums = q.match(/\d+(?:\.\d+)?/g)?.map(Number) || [];
    if (nums.length >= 3) {
      const principal = nums[0];
      const annualRate = nums[1];
      const months = /\byear|yr|saal\b/i.test(q) ? Math.round(nums[2] * 12) : Math.round(nums[2]);
      if (principal > 0 && annualRate >= 0 && months > 0) {
        const monthlyRate = annualRate / 12 / 100;
        const emi =
          monthlyRate === 0
            ? principal / months
            : (principal * monthlyRate * Math.pow(1 + monthlyRate, months)) /
              (Math.pow(1 + monthlyRate, months) - 1);
        const totalPay = emi * months;
        const totalInterest = totalPay - principal;
        return {
          handled: true,
          category: 'math',
          title: 'Offline Loan EMI Calculator',
          answer: [
            `- **Loan Amount:** ₹${principal.toLocaleString('en-IN')} · **Rate:** ${annualRate}% p.a. · **Tenure:** ${months} months`,
            `- **Monthly EMI:** **₹${Math.round(emi).toLocaleString('en-IN')}/month**`,
            `- **Total Interest:** ₹${Math.round(totalInterest).toLocaleString('en-IN')}`,
            `- **Total Payment:** ₹${Math.round(totalPay).toLocaleString('en-IN')}`,
          ].join('\n'),
        };
      }
    }
  }

  // Offline Age Calculator: "age 08-04-2016" or "age 2000-05-14" or "age 14/05/2000"
  const ageDmy = q.match(/\bage\b[^\d]*(\d{1,2})[-/](\d{1,2})[-/](\d{4})/i);
  const ageYmd = q.match(/\bage\b[^\d]*(\d{4})[-/](\d{1,2})[-/](\d{1,2})/i);
  if (ageDmy || ageYmd) {
    const dob = ageYmd
      ? new Date(Number(ageYmd[1]), Number(ageYmd[2]) - 1, Number(ageYmd[3]))
      : new Date(Number(ageDmy![3]), Number(ageDmy![2]) - 1, Number(ageDmy![1]));
    if (!Number.isNaN(dob.getTime())) {
      const now = new Date();
      let years = now.getFullYear() - dob.getFullYear();
      let months = now.getMonth() - dob.getMonth();
      let days = now.getDate() - dob.getDate();
      if (days < 0) {
        months--;
        days += new Date(now.getFullYear(), now.getMonth(), 0).getDate();
      }
      if (months < 0) {
        years--;
        months += 12;
      }
      const totalDays = Math.floor((now.getTime() - dob.getTime()) / (1000 * 60 * 60 * 24));
      if (years >= 0) {
        return {
          handled: true,
          category: 'math',
          title: 'Offline Age Calculator',
          answer: `Exact Age: **${years} years, ${months} months, ${days} days** (${totalDays.toLocaleString('en-IN')} total days)`,
        };
      }
    }
  }

  // Percentage phrasing: "2500 ka 18%", "18% of 2500"
  const pctHindi = q.match(/(\d+(?:\.\d+)?)\s*(?:ka|ke|ki)\s*(\d+(?:\.\d+)?)\s*%/i);
  if (pctHindi) {
    const base = Number(pctHindi[1]);
    const pct = Number(pctHindi[2]);
    const res = (base * pct) / 100;
    return {
      handled: true,
      category: 'math',
      title: 'Offline Percentage Calculator',
      answer: `**${pct}% of ${base} = ${res.toLocaleString('en-IN', { maximumFractionDigits: 4 })}**\n\n- Subtracted (${base} - ${res}): **${(base - res).toLocaleString('en-IN', { maximumFractionDigits: 4 })}**\n- Added (${base} + ${res}): **${(base + res).toLocaleString('en-IN', { maximumFractionDigits: 4 })}**`,
    };
  }

  const pctEn = q.match(/(\d+(?:\.\d+)?)\s*%\s*(?:of|on)\s*(\d+(?:\.\d+)?)/i);
  if (pctEn) {
    const pct = Number(pctEn[1]);
    const base = Number(pctEn[2]);
    const res = (base * pct) / 100;
    return {
      handled: true,
      category: 'math',
      title: 'Offline Percentage Calculator',
      answer: `**${pct}% of ${base} = ${res.toLocaleString('en-IN', { maximumFractionDigits: 4 })}**\n\n- After subtracting ${pct}%: **${(base - res).toLocaleString('en-IN', { maximumFractionDigits: 4 })}**\n- After adding ${pct}%: **${(base + res).toLocaleString('en-IN', { maximumFractionDigits: 4 })}**`,
    };
  }

  // Unit conversions (longest unit names first + Indian rural land & mandi weight units)
  const unitNames =
    'quintals|quintal|hectares|hectare|maunds|maund|mann|miles|mile|km|cm|m|grams|gram|kg|g|lbs|lb|ton|tons|celsius|c|fahrenheit|f|sqft|sqm|acre|acres|bigha|kattha|katha|dhur|litres|liters|litre|liter|ml|l';
  const unitRegex = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(${unitNames})\\b\\s+(?:to|in|me|mein|=)\\s+(${unitNames})\\b`, 'i');
  const unitMatch = q.match(unitRegex);
  if (unitMatch) {
    const val = Number(unitMatch[1]);
    const norm = (u: string) => {
      const s = u.toLowerCase();
      if (s === 'katha') return 'kattha';
      if (s === 'acres') return 'acre';
      if (s === 'hectares') return 'hectare';
      if (s === 'quintals') return 'quintal';
      if (s === 'maund' || s === 'maunds') return 'mann';
      if (s === 'tons') return 'ton';
      if (s === 'grams' || s === 'gram') return 'g';
      if (s === 'lbs') return 'lb';
      if (s === 'mile') return 'miles';
      if (s === 'celsius') return 'c';
      if (s === 'fahrenheit') return 'f';
      if (s === 'liter' || s === 'liters' || s === 'litre' || s === 'litres') return 'l';
      return s;
    };
    const from = norm(unitMatch[2]);
    const to = norm(unitMatch[3]);
    let out: number | null = null;
    let note = '';

    // Area conversion via sqft hub
    const areaSqft: Record<string, number> = {
      sqft: 1,
      sqm: 10.7639,
      dhur: 68.0625,
      kattha: 1361.25,
      bigha: 27225,
      acre: 43560,
      hectare: 107639.104,
    };
    // Weight conversion via kg hub
    const weightKg: Record<string, number> = {
      g: 0.001,
      kg: 1,
      lb: 0.453592,
      mann: 40,
      quintal: 100,
      ton: 1000,
    };
    // Length conversion via m hub
    const lengthM: Record<string, number> = {
      cm: 0.01,
      m: 1,
      km: 1000,
      miles: 1609.344,
    };

    if (from in areaSqft && to in areaSqft) {
      out = (val * areaSqft[from]) / areaSqft[to];
      if (from === 'bigha' || to === 'bigha' || from === 'kattha' || to === 'kattha') {
        note = ' *(Standard North India / Bihar-UP pucca measurement: 1 Bigha = 20 Kattha = 27,225 sq.ft)*';
      }
    } else if (from in weightKg && to in weightKg) {
      out = (val * weightKg[from]) / weightKg[to];
      if (from === 'mann' || to === 'mann') {
        note = ' *(Standard Indian Mandi 1 Mann = 40 kg)*';
      }
    } else if (from in lengthM && to in lengthM) {
      out = (val * lengthM[from]) / lengthM[to];
    } else if (from === 'c' && to === 'f') {
      out = (val * 9) / 5 + 32;
    } else if (from === 'f' && to === 'c') {
      out = ((val - 32) * 5) / 9;
    } else if (from === 'l' && to === 'ml') {
      out = val * 1000;
    } else if (from === 'ml' && to === 'l') {
      out = val / 1000;
    }

    if (out !== null) {
      return {
        handled: true,
        category: 'unit',
        title: 'Offline Bharat Unit Converter',
        answer: `**${val} ${unitMatch[2]} = ${Number(out.toFixed(4))} ${unitMatch[3]}**${note}`,
      };
    }
  }

  // Strip natural wrapper around math: "2+2 kitna hota hai", "calculate 45 * 12"
  const extractedMath = q
    .replace(/^(what is|calculate|solve|eval|find|kitna hota hai|batao)\s+/i, '')
    .replace(/\s*(kitna hota hai|kitna hoga|kitna hai|hota hai|barabar|=|\?)+$/gi, '')
    .replace(/\s+plus\s+/gi, '+')
    .replace(/\s+minus\s+/gi, '-')
    .replace(/\s+(into|guna|times|x)\s+/gi, '*')
    .replace(/\s+(divided by|bhag|by)\s+/gi, '/');

  if (/[0-9]/.test(extractedMath) && /[+\-*/^%()]|sqrt/i.test(extractedMath)) {
    const val = safeEvalMath(extractedMath);
    if (val !== null) {
      return {
        handled: true,
        category: 'math',
        title: 'Offline Instant Calculator',
        answer: `**${extractedMath} = ${Number(val.toFixed(6))}**\n\n*(Solved locally with 0 KB internet)*`,
      };
    }
  }

  return null;
}

/* -------------------------------------------------------------------------- */
/* 2. Offline Regional & Multilingual Phrasebook / Dictionary                 */
/* -------------------------------------------------------------------------- */

interface PhraseEntry {
  key: string[];
  en: string;
  hi: string;
  hinglish: string;
  bhojpuri: string;
  marathi: string;
  tamil: string;
  punjabi: string;
  gujarati: string;
  bengali: string;
}

const OFFLINE_PHRASES: PhraseEntry[] = [
  {
    key: ['hello', 'hi', 'namaste', 'namaskar', 'pranam', 'greeting'],
    en: 'Hello! How are you?',
    hi: 'नमस्ते! आप कैसे हैं?',
    hinglish: 'Namaste! Kaise ho bhai?',
    bhojpuri: 'Pranam! Ka haal ba marda / bhaiya?',
    marathi: 'Namaskar! Kasa ahes re?',
    tamil: 'Vanakkam! Eppadi irukka nanba?',
    punjabi: 'Sat Sri Akal! Ki haal aa veere?',
    gujarati: 'Kem cho! Majama ne?',
    bengali: 'Nomoshkar! Kemon acho bondhu?',
  },
  {
    key: ['how are you', 'kaise ho', 'kaisa hai', 'ka haal', 'haal'],
    en: 'I am doing great, thank you!',
    hi: 'मैं बिल्कुल ठीक हूँ, धन्यवाद!',
    hinglish: 'Main ekdum mast hoon, shukriya!',
    bhojpuri: 'Ham ekdum chaka-chak bani, dhanyavaad!',
    marathi: 'Mi ekdum zakaas ahe, dhanyavaad!',
    tamil: 'Naan super-aa irukken, nandri!',
    punjabi: 'Main bilkul wadiya haan veere, shukriya!',
    gujarati: 'Hu ekdam majama chu, aabhar!',
    bengali: 'Ami ekdom bhalo achi, dhonnobad!',
  },
  {
    key: ['thank you', 'thanks', 'dhanyavad', 'shukriya', 'nandri'],
    en: 'Thank you very much',
    hi: 'बहुत-बहुत धन्यवाद',
    hinglish: 'Bahut bahut shukriya yaar',
    bhojpuri: 'Bahut bahut dhanyavaad bhaiya',
    marathi: 'Khoop khoop aabhar bhava',
    tamil: 'Romba nandri nanba',
    punjabi: 'Bahut meharbani / dhanwaad veere',
    gujarati: 'Khub khub aabhar',
    bengali: 'Onek onek dhonnobad',
  },
  {
    key: ['water', 'pani', 'paani', 'thirst'],
    en: 'Please give me a glass of water.',
    hi: 'कृपया मुझे एक गिलास पानी दीजिए।',
    hinglish: 'Bhai ek glass paani dena.',
    bhojpuri: 'Bhaiya ek gilaas paani dihi na.',
    marathi: 'Dada ek glass paani dya na.',
    tamil: 'Anna konjam thanni kudunga.',
    punjabi: 'Veere ik glass paani deyo.',
    gujarati: 'Ek glass paani aapjo ne.',
    bengali: 'Dada ek glass jol din na.',
  },
  {
    key: ['time', 'samay', 'baje', 'clock'],
    en: 'What time is it right now?',
    hi: 'अभी कितना समय हुआ है?',
    hinglish: 'Abhi kitne baje hain?',
    bhojpuri: 'Abhi ketna bajal ba?',
    marathi: 'Aata kiti wajle ahet?',
    tamil: 'Ippo mani enna aagudhu?',
    punjabi: 'Hun kinne waje ne?',
    gujarati: 'Atyare ketla vagya che?',
    bengali: 'Ekhon koyta baje?',
  },
  {
    key: ['help', 'madad', 'emergency', 'bachao', 'hospital', 'police'],
    en: 'Please help me! Call 112 for emergency.',
    hi: 'कृपया मेरी मदद करें! आपातकाल में 112 पर कॉल करें।',
    hinglish: 'Please madad karo! Emergency ke liye 112 dial karein.',
    bhojpuri: 'Kripya madad kari! Emergency khatir 112 par phone lagai.',
    marathi: 'Krupaya madat kara! Aapatkalin 112 war call kara.',
    tamil: 'Udhavi seiyungal! Avasarathuku 112 azhaikkavum.',
    punjabi: 'Kirpa karke madad karo! Emergency layi 112 milao.',
    gujarati: 'Kripa karine madad karo! Emergency mate 112 par call karo.',
    bengali: 'Doya kore sahajjo korun! Jori obosthay 112-e call korun.',
  },
  {
    key: ['where', 'station', 'market', 'bazaar', 'rasta', 'way', 'kahan'],
    en: 'Where is the main market / station?',
    hi: 'मुख्य बाज़ार / स्टेशन कहाँ है?',
    hinglish: 'Main bazaar / station kis taraf padega?',
    bhojpuri: 'Mukhya bazaar / station keher padi bhaiya?',
    marathi: 'Main market / station kuthe ahe?',
    tamil: 'Main market / station enge irukku?',
    punjabi: 'Main bazaar / station kithe painda hai?',
    gujarati: 'Main bazaar / station kya che?',
    bengali: 'Main bazaar / station kothay ache?',
  },
  {
    key: ['food', 'khana', 'hungry', 'bhookh', 'tea', 'chai'],
    en: 'I want good local food / tea.',
    hi: 'मुझे अच्छा स्थानीय खाना / चाय चाहिए।',
    hinglish: 'Yahan sabse badhiya khana / chai kahan milegi?',
    bhojpuri: 'Hiyan sabse badiya khana aur chai kahan mili?',
    marathi: 'Ithe changla jevan ani chaha kuthe milel?',
    tamil: 'Inge nalla saapadu / tea enge kidaikkum?',
    punjabi: 'Ethe wadiya khana te chah kithe milegi?',
    gujarati: 'Ahiya saru jamvanu ane cha kya malse?',
    bengali: 'Ekhane bhalo khabar aar cha kothay pawa jabe?',
  },
  {
    key: ['price', 'cost', 'kitna', 'rate', 'rupee', 'paisa', 'daam', 'bhav'],
    en: 'How much does this cost?',
    hi: 'इसकी कीमत कितनी है?',
    hinglish: 'Bhaiya iska daam kitna hua?',
    bhojpuri: 'Bhaiya eekar ketna paisa bhail?',
    marathi: 'Bhava yache kiti paise jhale?',
    tamil: 'Idhoda vilai evvalavu anna?',
    punjabi: 'Veere ehda ki rate aa?',
    gujarati: 'Aana ketla paisa thaya?',
    bengali: 'Dada etar daam koto holo?',
  },
  {
    key: ['medicine', 'dawai', 'doctor', 'fever', 'bukhar', 'pharmacy', 'chemist'],
    en: 'Where is the nearest doctor or medical store?',
    hi: 'सबसे नजदीकी डॉक्टर या मेडिकल स्टोर कहाँ है?',
    hinglish: 'Yahan paas me doctor ya dawai ki dukaan kahan hai?',
    bhojpuri: 'Hiyan najdik me dawai ke dukaan ya doctor kahan ba?',
    marathi: 'Ithe jawal medical store kiwa doctor kuthe ahet?',
    tamil: 'Pakkathula medical shop illa doctor enge irukkanga?',
    punjabi: 'Ethe nede dawai di dukaan ya doctor kithe miluga?',
    gujarati: 'Ahiya najik ma dawa ni dukan ya doctor kya che?',
    bengali: 'Ekhane kache oshudher dokan ba daktar kothay?',
  },
  {
    key: ['good morning', 'subah', 'suprabhat', 'morning'],
    en: 'Good morning! Have a wonderful day ahead.',
    hi: 'सुप्रभात! आपका दिन शुभ हो।',
    hinglish: 'Good morning bhai! Aaj ka din ekdum shandaar jaye.',
    bhojpuri: 'Subah ke pranam bhaiya! Din ekdum badhiya beeto.',
    marathi: 'Shubh sakal mitra! Tumcha diwas aanandi jawo.',
    tamil: 'Kaalai vanakkam nanba! Indha naal nalla irukkattum.',
    punjabi: 'Sat Sri Akal veere! Tuhada din wadiya guzre.',
    gujarati: 'Suprabhat mitro! Tamaro divas saras jay.',
    bengali: 'Shubho sokal bondhu! Tomar din-ta darun katuk.',
  },
  {
    key: ['train', 'bus', 'ticket', 'platform', 'gaadi'],
    en: 'Which platform will the train / bus arrive on?',
    hi: 'ट्रेन / बस किस प्लेटफॉर्म पर आएगी?',
    hinglish: 'Train / bus kaunse platform par aayegi?',
    bhojpuri: 'Train / bus kaun platform par aai bhaiya?',
    marathi: 'Gadi kontya platform war yenar ahe?',
    tamil: 'Train / bus entha platform-la varum?',
    punjabi: 'Gaddi kehde platform te aaugi veere?',
    gujarati: 'Gadi kya platform par aavse?',
    bengali: 'Train / bus kon platform-e asbe?',
  },
];

export function tryOfflineTranslate(text: string, targetLang?: string): OfflineAnswer | null {
  const lower = text.trim().toLowerCase();
  const isTranslateAsk =
    /\b(translate|meaning|matlab|anuvad|bhasha|bolo|bolte|bolenge|in hindi|in bhojpuri|in marathi|in tamil|in punjabi|in english|in gujarati|in bengali)\b/i.test(
      lower
    ) || Boolean(targetLang);

  for (const entry of OFFLINE_PHRASES) {
    const matched = entry.key.some((k) => lower.includes(k));
    if (matched && isTranslateAsk) {
      return {
        handled: true,
        category: 'translate',
        title: 'Offline Multilingual Dictionary',
        answer: [
          `**English:** ${entry.en}`,
          `**Hindi:** ${entry.hi}`,
          `**Hinglish:** ${entry.hinglish}`,
          `**Bhojpuri:** ${entry.bhojpuri}`,
          `**Marathi:** ${entry.marathi}`,
          `**Tamil:** ${entry.tamil}`,
          `**Punjabi:** ${entry.punjabi}`,
          `**Gujarati:** ${entry.gujarati}`,
          `**Bengali:** ${entry.bengali}`,
        ].join('\n'),
      };
    }
  }

  return null;
}

/* -------------------------------------------------------------------------- */
/* 3. Offline Educational, Science, GK & Rural Civic Knowledge Pack           */
/* -------------------------------------------------------------------------- */

interface EduTopic {
  keywords: string[];
  title: string;
  content: string;
}

const OFFLINE_EDU_TOPICS: EduTopic[] = [
  {
    keywords: ['founder', 'daksh', 'india app', 'who made', 'kisne banaya', 'owner', 'creator'],
    title: 'INDIA App & Founder',
    content:
      '**INDIA** (**Intelligent Network Digital Indian Assistance**) was founded by **Daksh Kumar Paswan** (DOB: April 8, 2016).\n- Father: Vikram Kumar Paswan\n- Mother: Gulshan Kumari\n- Sister: Diksha Kumari (Oct 27, 2018)\n- Brother: Laksh Kumar Paswan (Dec 25, 2022)',
  },
  {
    keywords: ['newton', 'laws of motion', 'gati ke niyam', 'force', 'f=ma'],
    title: "Newton's 3 Laws of Motion",
    content:
      '1. **1st Law (Inertia):** An object remains at rest or uniform motion unless acted on by an external force.\n2. **2nd Law ($F = ma$):** Force equals mass multiplied by acceleration.\n3. **3rd Law:** Every action has an equal and opposite reaction.',
  },
  {
    keywords: ['ohm', 'resistance', 'voltage', 'current', 'v=ir'],
    title: "Ohm's Law & Electrical Basics",
    content:
      '- **Formula:** $V = I \\times R$ (Voltage = Current × Resistance)\n- **Units:** Voltage in Volts (V), Current in Amperes (A), Resistance in Ohms (Ω)\n- **Power:** $P = V \\times I = I^2 R$',
  },
  {
    keywords: ['pythagoras', 'triangle', 'hypotenuse', 'geometry', 'area', 'circle', 'quadratic'],
    title: 'Key Math & Geometry Formulas',
    content:
      '- **Pythagoras Theorem:** $a^2 + b^2 = c^2$ (for right-angled triangle)\n- **Quadratic Formula:** $x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$\n- **Circle Area:** $\\pi r^2$ · **Circumference:** $2\\pi r$\n- **Rectangle Area:** $\\text{length} \\times \\text{breadth}$ · **Triangle Area:** $\\frac{1}{2} \\times \\text{base} \\times \\text{height}$',
  },
  {
    keywords: ['photosynthesis', 'prakash sanshleshan', 'chlorophyll', 'plants'],
    title: 'Photosynthesis (Biology)',
    content:
      'Plants convert sunlight, water ($H_2O$), and carbon dioxide ($CO_2$) into glucose ($C_6H_{12}O_6$) and oxygen ($O_2$) using chlorophyll:\n\n$$6CO_2 + 6H_2O + \\text{Sunlight} \\rightarrow C_6H_{12}O_6 + 6O_2$$',
  },
  {
    keywords: ['constitution', 'samvidhan', 'fundamental rights', 'ambedkar', 'article'],
    title: 'Indian Constitution & Fundamental Rights',
    content:
      'Adopted on **26 Nov 1949**, came into force on **26 Jan 1950** (Republic Day). Chairman of Drafting Committee: **Dr. B.R. Ambedkar**.\n\n**6 Fundamental Rights:**\n1. Right to Equality (Art. 14–18)\n2. Right to Freedom (Art. 19–22)\n3. Right against Exploitation (Art. 23–24)\n4. Right to Freedom of Religion (Art. 25–28)\n5. Cultural & Educational Rights (Art. 29–30)\n6. Right to Constitutional Remedies (Art. 32)',
  },
  {
    keywords: ['helpline', 'emergency', 'cyber', 'kisan', 'ambulance', 'police number', 'women helpline'],
    title: 'India National Emergency & Civic Helplines (Offline)',
    content:
      '- **All-in-One Emergency:** `112`\n- **Police:** `100` · **Fire:** `101` · **Ambulance:** `102` / `108`\n- **Women Helpline:** `1091` / `181` · **Child Helpline:** `1098`\n- **Cyber Fraud Helpline:** `1930`\n- **Kisan Call Centre (Agriculture):** `1800-180-1551`\n- **Railway Helpline:** `139`',
  },
  {
    keywords: ['kharif', 'rabi', 'zaid', 'crop', 'fasal', 'kheti', 'farming'],
    title: 'Indian Crop Seasons (Kharif, Rabi, Zaid)',
    content:
      '- **Kharif (Monsoon, Jun–Oct):** Rice (Paddy), Maize, Jowar, Bajra, Cotton, Soybean, Groundnut.\n- **Rabi (Winter, Oct–Mar):** Wheat, Mustard, Barley, Gram (Chana), Peas, Potato.\n- **Zaid (Summer, Mar–Jun):** Watermelon, Muskmelon, Cucumber, Moong, Fodder crops.',
  },
  {
    keywords: ['states', 'capitals', 'india capital', 'rajdhani', 'bihar', 'maharashtra', 'up', 'tamil nadu'],
    title: 'Major Indian States & Capitals (Offline Reference)',
    content:
      '- **Bihar:** Patna · **Uttar Pradesh:** Lucknow · **Maharashtra:** Mumbai\n- **Delhi (NCT):** New Delhi · **West Bengal:** Kolkata · **Tamil Nadu:** Chennai\n- **Karnataka:** Bengaluru · **Gujarat:** Gandhinagar · **Rajasthan:** Jaipur\n- **Punjab / Haryana:** Chandigarh · **Madhya Pradesh:** Bhopal · **Telangana:** Hyderabad\n- **Kerala:** Thiruvananthapuram · **Odisha:** Bhubaneswar · **Assam:** Dispur · **Jharkhand:** Ranchi',
  },
  {
    keywords: ['planet', 'solar system', 'saurmandal', 'sun', 'earth', 'mars'],
    title: 'Solar System Facts',
    content:
      '8 Planets in order from the Sun: **Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus, Neptune**.\n- Nearest to Sun: Mercury · Hottest: Venus · Largest: Jupiter · Red Planet: Mars · Ringed Planet: Saturn.',
  },
];

/* -------------------------------------------------------------------------- */
/* 4. Compressed Bharat Local Directory (Emergency, LPG IVRS, Rail, Banking)  */
/* -------------------------------------------------------------------------- */

export const OFFLINE_LOCAL_DIRECTORY: LocalDirectoryContact[] = [
  // Emergency & Safety
  { id: 'dir-112', name: 'National Emergency (Police/Fire/Medical)', category: 'emergency', numberOrCode: '112', detail: '24x7 pan-India integrated emergency response', region: 'All India', keywords: ['emergency', '112', 'police', 'help', 'sos'] },
  { id: 'dir-1930', name: 'Cyber Crime & Safety Helpline', category: 'emergency', numberOrCode: '1930', detail: 'Report online cyber crime or digital safety issues immediately', region: 'All India', keywords: ['cyber', 'safety', '1930', 'hack'] },
  { id: 'dir-108', name: 'Ambulance / Medical Emergency', category: 'emergency', numberOrCode: '108', detail: 'Free emergency ambulance & hospital transport', region: 'All India', keywords: ['ambulance', 'medical', 'hospital', '108', '102', 'doctor'] },
  { id: 'dir-1091', name: 'Women Helpline', category: 'emergency', numberOrCode: '1091 / 181', detail: '24x7 women safety & assistance desk', region: 'All India', keywords: ['women', 'mahila', '1091', '181', 'safety'] },
  { id: 'dir-1098', name: 'Childline India Helpline', category: 'emergency', numberOrCode: '1098', detail: 'Emergency child care & protection helpline', region: 'All India', keywords: ['child', '1098', 'baccha'] },
  { id: 'dir-101', name: 'Fire Brigade', category: 'emergency', numberOrCode: '101', detail: 'Immediate fire rescue services', region: 'All India', keywords: ['fire', 'aag', '101'] },

  // LPG Gas & Utilities
  { id: 'dir-indane', name: 'Indane Gas Booking IVRS (IndianOil)', category: 'lpg_utility', numberOrCode: '7718955555', detail: 'Missed call / IVRS cylinder refill booking from registered mobile', region: 'All India', keywords: ['indane', 'lpg', 'gas', 'cylinder', 'indianoil', 'ivrs'] },
  { id: 'dir-bharatgas', name: 'Bharatgas Booking IVRS (BPCL)', category: 'lpg_utility', numberOrCode: '7715012345', detail: '24x7 automated LPG refill booking (also 7718012345)', region: 'All India', keywords: ['bharatgas', 'bharat gas', 'bpcl', 'lpg', 'cylinder', 'gas'] },
  { id: 'dir-hpgas', name: 'HP Gas Booking IVRS (HPCL)', category: 'lpg_utility', numberOrCode: '8888823456', detail: '24x7 HP AnyTime LPG cylinder booking number', region: 'All India', keywords: ['hp gas', 'hpgas', 'hpcl', 'lpg', 'cylinder', 'gas'] },
  { id: 'dir-1906', name: 'LPG Gas Leakage Emergency Helpline', category: 'lpg_utility', numberOrCode: '1906', detail: '24x7 emergency gas leak response across India', region: 'All India', keywords: ['gas leak', 'leakage', '1906', 'lpg emergency'] },
  { id: 'dir-1912', name: 'Electricity Outage / Bijli Helpline', category: 'lpg_utility', numberOrCode: '1912', detail: 'National power outage & electricity supply complaint number', region: 'All India', keywords: ['bijli', 'electricity', 'power', '1912', 'light'] },

  // Rail Madad & Major Station Codes
  { id: 'dir-139', name: 'Indian Railways (Rail Madad / PNR)', category: 'rail_station', numberOrCode: '139', detail: 'Live PNR, train status, coach help & medical rail support', region: 'Indian Railways', keywords: ['rail', '139', 'irctc', 'pnr', 'train helpline'] },
  { id: 'dir-pnbe', name: 'Patna Junction (PNBE) · Bihar', category: 'rail_station', numberOrCode: 'PNBE', detail: 'East Central Railway HQ hub · Danapur Division', region: 'Bihar', keywords: ['patna', 'pnbe', 'station code', 'rail'] },
  { id: 'dir-ndls', name: 'New Delhi Railway Station (NDLS)', category: 'rail_station', numberOrCode: 'NDLS', detail: 'Northern Railway major terminal · Rajdhani/Vande Bharat hub', region: 'Delhi', keywords: ['new delhi', 'delhi', 'ndls', 'station code'] },
  { id: 'dir-csmt', name: 'Mumbai CSMT (CSMT) / Lokmanya Tilak (LTT)', category: 'rail_station', numberOrCode: 'CSMT / LTT', detail: 'Central Railway Mumbai main terminal', region: 'Maharashtra', keywords: ['mumbai', 'csmt', 'ltt', 'station code'] },
  { id: 'dir-hwh', name: 'Howrah Junction (HWH) · Kolkata', category: 'rail_station', numberOrCode: 'HWH', detail: 'Eastern & South Eastern Railway terminal', region: 'West Bengal', keywords: ['howrah', 'kolkata', 'hwh', 'station code'] },
  { id: 'dir-dbg', name: 'Darbhanga Junction (DBG) · Bihar', category: 'rail_station', numberOrCode: 'DBG', detail: 'Samastipur Division Mithila rail hub', region: 'Bihar', keywords: ['darbhanga', 'dbg', 'mithila', 'station code'] },
  { id: 'dir-lko', name: 'Lucknow Charbagh (LKO) / Jn (LJN)', category: 'rail_station', numberOrCode: 'LKO', detail: 'Uttar Pradesh capital rail junction', region: 'UP', keywords: ['lucknow', 'lko', 'ljn', 'station code'] },
  { id: 'dir-bsb', name: 'Varanasi Junction (BSB) · UP', category: 'rail_station', numberOrCode: 'BSB', detail: 'Kashi / Banaras major railway station', region: 'UP', keywords: ['varanasi', 'banaras', 'kashi', 'bsb', 'station code'] },
  { id: 'dir-jp', name: 'Jaipur Junction (JP) · Rajasthan', category: 'rail_station', numberOrCode: 'JP', detail: 'North Western Railway HQ junction', region: 'Rajasthan', keywords: ['jaipur', 'jp', 'station code'] },
  { id: 'dir-bpl', name: 'Bhopal Junction (BPL) / Rani Kamalapati (RKMP)', category: 'rail_station', numberOrCode: 'BPL / RKMP', detail: 'Central India Bhopal major rail hub', region: 'MP', keywords: ['bhopal', 'bpl', 'rkmp', 'station code'] },
  { id: 'dir-mas', name: 'Chennai Central (MAS) · Tamil Nadu', category: 'rail_station', numberOrCode: 'MAS', detail: 'Southern Railway terminal', region: 'Tamil Nadu', keywords: ['chennai', 'mas', 'station code'] },
  { id: 'dir-sbc', name: 'KSR Bengaluru (SBC) · Karnataka', category: 'rail_station', numberOrCode: 'SBC', detail: 'South Western Railway capital terminal', region: 'Karnataka', keywords: ['bengaluru', 'bangalore', 'sbc', 'station code'] },

  // Kisan & Govt Services
  { id: 'dir-kisan', name: 'Kisan Call Centre (Kheti Salah)', category: 'kisan_govt', numberOrCode: '1800-180-1551', detail: 'Free crop, seed, soil & weather advice (6 AM – 10 PM)', region: 'All India', keywords: ['kisan', 'farmer', 'fasal', 'krishi', 'kheti'] },
  { id: 'dir-pmkisan', name: 'PM-KISAN Farmer Helpline', category: 'kisan_govt', numberOrCode: '155261', detail: 'Farmer e-KYC & grievance verification support', region: 'All India', keywords: ['pm-kisan', 'pm kisan', '155261', 'kisan yojana'] },
  { id: 'dir-ayushman', name: 'Ayushman Bharat PM-JAY Health Help', category: 'kisan_govt', numberOrCode: '14555', detail: 'Hospital empanelment & Golden Health Card assistance', region: 'All India', keywords: ['ayushman', 'pmjay', '14555', 'hospital card'] },
  { id: 'dir-uidai', name: 'UIDAI Aadhaar Helpline', category: 'kisan_govt', numberOrCode: '1947', detail: 'Aadhaar update status, PVC card & lock/unlock info', region: 'All India', keywords: ['aadhaar', 'uidai', '1947'] },
  { id: 'dir-ration', name: 'One Nation One Ration (NFSA Food)', category: 'kisan_govt', numberOrCode: '1967', detail: 'Ration card & PDS dealer grievance helpline', region: 'All India', keywords: ['ration', 'nfsa', '1967', 'food'] },
];

export function readCustomDirectoryContacts(): LocalDirectoryContact[] {
  try {
    const raw = localStorage.getItem(CUSTOM_DIRECTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LocalDirectoryContact[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomDirectoryContact(
  entry: Omit<LocalDirectoryContact, 'id' | 'category' | 'keywords'>
): LocalDirectoryContact[] {
  const nextItem: LocalDirectoryContact = {
    id: `cust-${Date.now().toString(36)}`,
    category: 'saved',
    name: entry.name.trim(),
    numberOrCode: entry.numberOrCode.trim(),
    detail: entry.detail.trim() || 'Saved personal/local contact',
    region: entry.region?.trim() || 'Local Device',
    keywords: [entry.name, entry.numberOrCode, entry.detail, entry.region || '']
      .join(' ')
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean),
  };
  const existing = readCustomDirectoryContacts();
  const next = [nextItem, ...existing].slice(0, 60);
  try {
    localStorage.setItem(CUSTOM_DIRECTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function deleteCustomDirectoryContact(id: string): LocalDirectoryContact[] {
  const next = readCustomDirectoryContacts().filter((c) => c.id !== id);
  try {
    localStorage.setItem(CUSTOM_DIRECTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function getAllOfflineDirectoryEntries(): LocalDirectoryContact[] {
  return [
    ...readCustomDirectoryContacts(),
    ...OFFLINE_LOCAL_DIRECTORY,
  ];
}

export function searchOfflineDirectory(
  query: string,
  category: LocalDirectoryContact['category'] | 'all' = 'all'
): LocalDirectoryContact[] {
  const all = getAllOfflineDirectoryEntries();
  const filteredByCat = category === 'all' ? all : all.filter((e) => e.category === category);
  const q = query.trim().toLowerCase();
  if (!q) return filteredByCat;

  const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
  return filteredByCat
    .map((entry) => {
      const hay = `${entry.name} ${entry.numberOrCode} ${entry.detail} ${entry.region || ''} ${entry.keywords.join(' ')}`.toLowerCase();
      let score = 0;
      if (hay.includes(q)) score += 6;
      for (const tok of tokens) {
        if (hay.includes(tok)) score += 2;
      }
      return { entry, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((item) => item.entry);
}

export function getOfflineEngineMetrics(): {
  compressedFootprintKb: number;
  directoryCount: number;
  phraseCount: number;
  eduTopicsCount: number;
} {
  const payloadBytes = new Blob([
    JSON.stringify(OFFLINE_LOCAL_DIRECTORY),
    JSON.stringify(OFFLINE_PHRASES),
    JSON.stringify(OFFLINE_EDU_TOPICS),
  ]).size;
  return {
    compressedFootprintKb: Number((payloadBytes / 1024).toFixed(1)),
    directoryCount: getAllOfflineDirectoryEntries().length,
    phraseCount: OFFLINE_PHRASES.length,
    eduTopicsCount: OFFLINE_EDU_TOPICS.length,
  };
}

function trySearchOfflineDirectoryQuery(query: string): OfflineAnswer | null {
  const lower = query.trim().toLowerCase();
  const directoryCue =
    /\b(number|helpline|code|station|ivrs|directory|contact|call|toll\s*free|indane|bharatgas|hp\s*gas|cyber|1930|112|139|pnbe|ndls|csmt|hwh|kisan|ayushman|ration|aadhaar|uidai)\b/i.test(
      lower
    );

  if (!directoryCue) return null;
  const matches = searchOfflineDirectory(lower).slice(0, 5);
  if (matches.length === 0) return null;

  return {
    handled: true,
    category: 'directory',
    title: 'Offline Bharat Local Directory (0 KB Network)',
    answer: matches
      .map(
        (m) =>
          `- **${m.name}** — **\`${m.numberOrCode}\`**\n  ${m.detail}${m.region ? ` (${m.region})` : ''}`
      )
      .join('\n'),
  };
}

export function solveOfflineQuery(query: string, savedThreads: ChatThread[] = []): OfflineAnswer {
  const trimmed = query.trim();
  if (!trimmed) {
    return {
      handled: true,
      category: 'fallback',
      title: 'Offline Bharat Engine Ready',
      answer:
        'Type any calculation (`2500 ka 18%`, `sqrt(144) + 25`), rural unit conversion (`2 bigha in kattha`, `5 quintal in kg`), local directory lookup (`indane lpg number`, `patna station code`, `kisan helpline`), or translation (`translate thank you`).',
    };
  }

  const mathRes = trySolveMathOrUnit(trimmed);
  if (mathRes) return mathRes;

  const dirRes = trySearchOfflineDirectoryQuery(trimmed);
  if (dirRes) return dirRes;

  const translateRes = tryOfflineTranslate(trimmed);
  if (translateRes) return translateRes;

  const lower = trimmed.toLowerCase();
  for (const topic of OFFLINE_EDU_TOPICS) {
    if (topic.keywords.some((kw) => lower.includes(kw))) {
      return {
        handled: true,
        category: 'education',
        title: `Offline Knowledge: ${topic.title}`,
        answer: topic.content,
      };
    }
  }

  // Search local learned Q&A cache (auto-saved from online AI answers)
  const learnedQa = searchOfflineLearnedQa(trimmed);
  if (learnedQa) {
    return {
      handled: true,
      category: 'cache',
      title: 'Offline Learned Brain (Saved from Online AI)',
      answer: `*(Answered offline from your device's learned Q&A memory)*\n\n${learnedQa.answer}`,
    };
  }

  // Search previously cached chats in localStorage
  const words = lower.split(/\s+/).filter((w) => w.length > 3);
  if (words.length > 0 && savedThreads.length > 0) {
    for (const thread of savedThreads) {
      for (let i = 0; i < thread.messages.length - 1; i++) {
        const u = thread.messages[i];
        const a = thread.messages[i + 1];
        if (u.role === 'user' && a.role === 'assistant' && a.content) {
          const uLower = u.content.toLowerCase();
          const hitCount = words.filter((w) => uLower.includes(w)).length;
          if (hitCount >= Math.min(2, words.length)) {
            return {
              handled: true,
              category: 'cache',
              title: 'Found in Offline Chat Memory',
              answer: `*(Retrieved offline from your saved chat "${thread.title}")*\n\n${a.content}`,
            };
          }
        }
      }
    }
  }

  return {
    handled: false,
    category: 'fallback',
    title: 'Offline Bharat Engine (Lite Mode)',
    answer: `Abhi internet band hai ya Lite/Offline Mode chalu hai. Compressed On-Device Engine se bina internet ye sab turant chalega:\n- **Calculator, GST & EMI:** \`2500 ka 18%\`, \`gst 18% on 2500\`, \`emi 500000 9% 60\`, \`age 08-04-2016\`\n- **Bharat Unit Converter:** \`2 bigha in kattha\`, \`5 quintal in kg\`, \`10 km in miles\`, \`100 c in f\`\n- **Offline Local Directory:** \`indane lpg number\`, \`patna station code\`, \`kisan helpline\`, \`112\`\n- **Multilingual Dictionary & Learned Brain:** \`translate hello\`, \`translate price\`, plus har online AI answer automatic offline save hota hai!\n\nJaise hi network aayega, INDIA live search & cloud AI auto-resume ho jayega.`,
  };
}
