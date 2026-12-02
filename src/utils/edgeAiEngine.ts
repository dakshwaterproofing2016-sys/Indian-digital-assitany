import {
  CalendarEventItem,
  ChatThread,
  KeepNoteItem,
  LocalTaskItem,
} from '../types/aether';
import { solveOfflineQuery } from './offlineEngine';

export interface PiiFinding {
  type: string;
  count: number;
  samples: string[];
}

export interface PiiScanResult {
  redactedText: string;
  findings: PiiFinding[];
  totalDetected: number;
  latencyMs: number;
}

export interface EdgeSummaryResult {
  bullets: string[];
  actionItems: string[];
  keywords: string[];
  wordCount: number;
  readingTimeMin: number;
  compressionRatioPct: number;
  latencyMs: number;
}

export interface EdgeMemoryHit {
  source: 'Note' | 'Task' | 'Calendar' | 'Chat';
  title: string;
  snippet: string;
  score: number;
}

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

/**
 * 100% On-Device Identity & Privacy Redactor
 * Detects Aadhaar, PAN, Indian mobile numbers, OTPs & Emails.
 */
export function scanAndRedactPII(rawText: string): PiiScanResult {
  const start = nowMs();
  let redacted = rawText;
  const buckets = new Map<string, Set<string>>();

  const addFinding = (type: string, masked: string) => {
    const existing = buckets.get(type) || new Set<string>();
    existing.add(masked);
    buckets.set(type, existing);
  };

  // 1. PAN Number (e.g., ABCDE1234F)
  redacted = redacted.replace(/\b([A-Z]{5}[0-9]{4}[A-Z])\b/g, (_m, pan: string) => {
    const masked = `XXXXX${pan.slice(5, 9)}X`;
    addFinding('PAN ID', masked);
    return `[PAN:${masked}]`;
  });

  // 2. Aadhaar Number (12 digits with optional spaces/hyphens)
  redacted = redacted.replace(/\b([2-9]\d{3})[\s-]?(\d{4})[\s-]?(\d{4})\b/g, (_m, _a, _b, last4: string) => {
    const masked = `XXXX-XXXX-${last4}`;
    addFinding('Aadhaar Number', masked);
    return `[AADHAAR:${masked}]`;
  });

  // 3. Email addresses
  redacted = redacted.replace(/\b([a-zA-Z0-9._%+-]+)@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/g, (_m, user: string, domain: string) => {
    const masked = `${user.slice(0, 2)}***@${domain}`;
    addFinding('Email', masked);
    return `[EMAIL:${masked}]`;
  });

  // 4. Indian Mobile Numbers (+91 or 10 digits starting 6-9)
  redacted = redacted.replace(/(?:\+91[\s-]?)?\b([6-9]\d{9})\b/g, (_m, num: string) => {
    const masked = `XXXXXX${num.slice(-4)}`;
    addFinding('Mobile Number', masked);
    return `[PHONE:${masked}]`;
  });

  // 5. OTP codes mentioned explicitly
  redacted = redacted.replace(/\b(OTP(?:\s+is|\s*[:=-])?\s*)(\d{4,8})\b/gi, (_m, prefix: string, code: string) => {
    addFinding('OTP Code', '*'.repeat(code.length));
    return `${prefix}[OTP_REDACTED]`;
  });

  const findings: PiiFinding[] = Array.from(buckets.entries()).map(([type, set]) => ({
    type,
    count: set.size,
    samples: Array.from(set).slice(0, 3),
  }));

  const totalDetected = findings.reduce((acc, f) => acc + f.count, 0);
  const latencyMs = Number(Math.max(0.1, nowMs() - start).toFixed(2));
  return { redactedText: redacted, findings, totalDetected, latencyMs };
}

const STOPWORDS = new Set([
  'the', 'is', 'at', 'which', 'on', 'and', 'a', 'an', 'in', 'to', 'of', 'for', 'with',
  'as', 'by', 'that', 'this', 'from', 'or', 'are', 'was', 'were', 'be', 'been', 'it',
  'its', 'into', 'will', 'can', 'has', 'have', 'had', 'not', 'but', 'if', 'so', 'we',
  'you', 'your', 'they', 'their', 'our', 'ka', 'ki', 'ke', 'ko', 'se', 'mein', 'me',
  'hai', 'hain', 'ho', 'tha', 'the', 'aur', 'par', 'bhi', 'nahi', 'kya', 'kar', 'karna',
  'yah', 'woh', 'ek', 'liye', 'ab', 'toh', 'hi',
]);

/**
 * On-Device Extractive TextRank / TF-IDF Sentence Summarizer + Action Extractor
 */
export function runEdgeSummarize(text: string, maxBullets = 4): EdgeSummaryResult {
  const start = nowMs();
  const cleaned = text.replace(/\s+/g, ' ').trim();
  const words = cleaned ? cleaned.split(/\s+/) : [];
  const wordCount = words.length;
  const readingTimeMin = Math.max(1, Math.ceil(wordCount / 200));

  const sentences = text
    .split(/(?<=[.!?।])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 18);

  if (sentences.length === 0) {
    return {
      bullets: cleaned ? [cleaned] : [],
      actionItems: [],
      keywords: [],
      wordCount,
      readingTimeMin,
      compressionRatioPct: 0,
      latencyMs: Number(Math.max(0.1, nowMs() - start).toFixed(2)),
    };
  }

  const freq = new Map<string, number>();
  for (const w of words) {
    const token = w.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]/gi, '');
    if (token.length >= 3 && !STOPWORDS.has(token)) {
      freq.set(token, (freq.get(token) || 0) + 1);
    }
  }

  const keywords = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 7)
    .map(([k]) => k);

  const scored = sentences.map((sent, idx) => {
    const tokens = sent
      .toLowerCase()
      .split(/\s+/)
      .map((t) => t.replace(/[^a-z0-9\u0900-\u097f]/gi, ''))
      .filter((t) => t.length >= 3 && !STOPWORDS.has(t));
    const unique = new Set(tokens);
    let score = 0;
    for (const t of unique) {
      score += freq.get(t) || 0;
    }
    const normalized = tokens.length > 0 ? score / Math.sqrt(tokens.length) : 0;
    const positionBoost = idx === 0 ? 1.25 : idx === sentences.length - 1 ? 1.1 : 1.0;
    const factBoost = /\d+|%/.test(sent) ? 1.15 : 1.0;
    return { idx, sent, score: normalized * positionBoost * factBoost };
  });

  const topCount = Math.min(maxBullets, sentences.length);
  const topBullets = scored
    .sort((a, b) => b.score - a.score)
    .slice(0, topCount)
    .sort((a, b) => a.idx - b.idx)
    .map((s) => s.sent);

  const actionPattern = /\b(must|need to|please|deadline|due|submit|book|call|complete|remind|schedule|baje|kal|karna|bhejna|check|verify|apply)\b/i;
  const actionItems = sentences
    .filter((s) => actionPattern.test(s))
    .slice(0, 4);

  const summaryChars = topBullets.join(' ').length;
  const compressionRatioPct =
    cleaned.length > 0 ? Math.max(0, Math.round((1 - summaryChars / cleaned.length) * 100)) : 0;

  return {
    bullets: topBullets,
    actionItems,
    keywords,
    wordCount,
    readingTimeMin,
    compressionRatioPct,
    latencyMs: Number(Math.max(0.1, nowMs() - start).toFixed(2)),
  };
}

function safeReadLocalArray<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

/**
 * Local Semantic Memory Search across Keep Notes, Tasks, Calendar Events, and Chat Threads
 */
export function runEdgeSemanticMemorySearch(
  query: string,
  threads: ChatThread[] = []
): EdgeMemoryHit[] {
  const tokens = query
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.replace(/[^a-z0-9\u0900-\u097f]/gi, ''))
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));

  if (tokens.length === 0) return [];

  const scoreText = (haystack: string): number => {
    const lower = haystack.toLowerCase();
    let score = 0;
    for (const tok of tokens) {
      if (lower.includes(tok)) {
        score += tok.length >= 5 ? 2 : 1;
      }
    }
    return score;
  };

  const hits: EdgeMemoryHit[] = [];

  const notes = safeReadLocalArray<KeepNoteItem>('aether_keep_notes_v1');
  for (const n of notes) {
    const combined = `${n.title} ${n.body}`;
    const score = scoreText(combined);
    if (score > 0) {
      hits.push({
        source: 'Note',
        title: n.title || 'Untitled Note',
        snippet: (n.body || n.title).slice(0, 140),
        score,
      });
    }
  }

  const tasks = safeReadLocalArray<LocalTaskItem>('aether_tasks_v1');
  for (const t of tasks) {
    const score = scoreText(t.title);
    if (score > 0) {
      hits.push({
        source: 'Task',
        title: t.done ? `Done: ${t.title}` : `Pending: ${t.title}`,
        snippet: t.dueDate ? `Due ${t.dueDate} · Priority ${t.priority || 'medium'}` : `Priority ${t.priority || 'medium'}`,
        score,
      });
    }
  }

  const events = safeReadLocalArray<CalendarEventItem>('aether_calendar_events_v1');
  for (const ev of events) {
    const combined = `${ev.title} ${ev.location || ''} ${ev.description || ''}`;
    const score = scoreText(combined);
    if (score > 0) {
      hits.push({
        source: 'Calendar',
        title: ev.title,
        snippet: `${ev.date} at ${ev.time}${ev.location ? ` · ${ev.location}` : ''}`,
        score,
      });
    }
  }

  for (const th of threads) {
    for (const m of th.messages) {
      const score = scoreText(m.content);
      if (score > 0) {
        hits.push({
          source: 'Chat',
          title: th.title,
          snippet: m.content.replace(/\s+/g, ' ').slice(0, 140),
          score,
        });
        break;
      }
    }
  }

  return hits.sort((a, b) => b.score - a.score).slice(0, 5);
}

/**
 * Full 0-Cloud On-Device Edge AI Assistant Query Pipeline
 */
export function solveEdgePrivateQuery(
  rawQuery: string,
  threads: ChatThread[] = []
): { title: string; answer: string; latencyMs: number; piiMasked: boolean } {
  const start = nowMs();
  const q = rawQuery.trim();
  const piiScan = scanAndRedactPII(q);

  if (piiScan.totalDetected > 0 && q.length < 300 && !/^(summarize|summary|tldr)/i.test(q)) {
    const ms = Number(Math.max(0.2, nowMs() - start).toFixed(2));
    return {
      title: `On-Device Edge AI (${ms}ms · 0 KB Cloud)`,
      latencyMs: ms,
      piiMasked: true,
      answer: `### Sensitive Data Protected Locally\n\nI detected **${piiScan.totalDetected} private identifier(s)** (${piiScan.findings
        .map((f) => f.type)
        .join(', ')}) and processed everything strictly inside your device memory:\n\n**Safe Redacted Version:**\n> ${piiScan.redactedText}\n\n*(Zero bytes sent to external servers · ${ms}ms)*`,
    };
  }

  // 2. Long text or explicit summary request
  if (/^(summarize|summary|tldr|extract|redact|sanchhep|saar)/i.test(q) || q.length > 260) {
    const sum = runEdgeSummarize(piiScan.redactedText, 4);
    const ms = Number(Math.max(0.2, nowMs() - start).toFixed(2));
    return {
      title: `Edge Local Summarizer (${ms}ms · 0 KB Cloud)`,
      latencyMs: ms,
      piiMasked: piiScan.totalDetected > 0,
      answer: `### On-Device Edge Summary\n\n${
        sum.bullets.length > 0
          ? sum.bullets.map((b) => `- ${b}`).join('\n')
          : piiScan.redactedText
      }\n${
        sum.actionItems.length > 0
          ? `\n**Action Items Detected:**\n${sum.actionItems.map((a) => `- ${a}`).join('\n')}`
          : ''
      }\n\n- **Keywords:** ${sum.keywords.join(', ') || 'General'}\n- **Stats:** ${sum.wordCount} words · ${sum.compressionRatioPct}% compact · Processed locally in **${ms}ms**${
        piiScan.totalDetected > 0 ? ` (${piiScan.totalDetected} PII items auto-masked)` : ''
      }`,
    };
  }

  // 3. Local Math, Unit Conversions, Translations, Knowledge
  const offlineRes = solveOfflineQuery(q, threads);
  const memoryHits = runEdgeSemanticMemorySearch(q, threads);
  const ms = Number(Math.max(0.2, nowMs() - start).toFixed(2));

  if (offlineRes.handled) {
    const memSection =
      memoryHits.length > 0
        ? `\n\n### Related Local Memory (${memoryHits.length})\n${memoryHits
            .map((h) => `- **[${h.source}] ${h.title}:** ${h.snippet}`)
            .join('\n')}`
        : '';
    return {
      title: `On-Device Edge AI · ${offlineRes.title} (${ms}ms)`,
      latencyMs: ms,
      piiMasked: false,
      answer: `${offlineRes.answer}${memSection}`,
    };
  }

  // 4. Pure local memory hits (Notes / Tasks / Calendar / Chats)
  if (memoryHits.length > 0) {
    return {
      title: `On-Device Semantic Vault (${ms}ms · 0 KB Cloud)`,
      latencyMs: ms,
      piiMasked: false,
      answer: `### Found On Your Device Memory\n\n${memoryHits
        .map((h) => `- **[${h.source}] ${h.title}** — ${h.snippet}`)
        .join('\n')}\n\n*(Matched privately on your phone in **${ms}ms**)*`,
    };
  }

  return {
    title: `On-Device Edge AI (${ms}ms · Privacy Lock On)`,
    latencyMs: ms,
    piiMasked: false,
    answer: `### Edge Privacy Mode Active (0 Bytes Sent to Cloud)\n\nTo keep 100% of your data on your device, I did not send **"${q.slice(
      0,
      80
    )}"** to any cloud server.\n\n**What I can run locally right now in <5ms:**\n- Math & Percentages (\`2500 ka 18%\`, \`sqrt(144) + 25\`)\n- Unit Conversions (\`10 km in miles\`, \`2 bigha in kattha\`)\n- Paste any long document/article to **Summarize locally** with auto Aadhaar/PAN/Phone redaction\n- Search across your private **INDIA Notes, Tasks, Calendar & Chats**\n\n*(Or switch the composer toggle back to **Fast Auto** when you want live cloud knowledge)*`,
  };
}
