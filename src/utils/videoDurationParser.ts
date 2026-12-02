/**
 * Parses explicit or natural-language video durations in English, Hinglish, or Hindi
 * (seconds, minutes, hours) and clamps safely between 4 seconds and 3 hours (10,800s).
 */
export const MIN_VIDEO_DURATION_SEC = 4;
export const MAX_VIDEO_DURATION_SEC = 10800; // 3 hours

const HINDI_HALF_MIN_RE = /\b(aadha|adha|half)\s*(minute|min|mints?|मिनट)\b/i;
const HINDI_DEDH_MIN_RE = /\b(dedh|1\.5)\s*(minute|min|mints?|मिनट)\b/i;
const HINDI_HALF_HOUR_RE = /\b(aadha|adha|half)\s*(hour|hr|hrs|ghanta|ghante|घंटा|घंटे)\b/i;
const HINDI_DEDH_HOUR_RE = /\b(dedh|1\.5)\s*(hour|hr|hrs|ghanta|ghante|घंटा|घंटे)\b/i;

export function clampVideoDurationSec(sec: number): number {
  if (!Number.isFinite(sec) || sec <= 0) return 12;
  return Math.max(MIN_VIDEO_DURATION_SEC, Math.min(MAX_VIDEO_DURATION_SEC, Math.round(sec)));
}

export function parseRequestedVideoDurationSec(
  rawPrompt: string,
  explicitDurationSec?: number
): number {
  const text = String(rawPrompt || '').toLowerCase();
  let parsedTotal = 0;
  let foundInPrompt = false;

  if (HINDI_HALF_HOUR_RE.test(text)) {
    parsedTotal += 1800;
    foundInPrompt = true;
  } else if (HINDI_DEDH_HOUR_RE.test(text)) {
    parsedTotal += 5400;
    foundInPrompt = true;
  }

  if (HINDI_HALF_MIN_RE.test(text)) {
    parsedTotal += 30;
    foundInPrompt = true;
  } else if (HINDI_DEDH_MIN_RE.test(text)) {
    parsedTotal += 90;
    foundInPrompt = true;
  }

  // Match numeric hours: "1 hour", "2 hrs", "1.5 ghanta", "2 घंटे"
  const hourMatches = text.matchAll(
    /(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|hr|ghanta|ghante|ghanto|घंटा|घंटे|घंटों)\b/gi
  );
  for (const m of hourMatches) {
    const val = parseFloat(m[1]);
    if (Number.isFinite(val) && val > 0) {
      parsedTotal += val * 3600;
      foundInPrompt = true;
    }
  }

  // Match numeric minutes: "2 minute", "5 min", "10 mins", "3 मिनट"
  const minMatches = text.matchAll(
    /(\d+(?:\.\d+)?)\s*(?:minutes?|mints?|mins?|min|मिनट)\b/gi
  );
  for (const m of minMatches) {
    const val = parseFloat(m[1]);
    if (Number.isFinite(val) && val > 0) {
      parsedTotal += val * 60;
      foundInPrompt = true;
    }
  }

  // Match numeric seconds: "30 second", "45 sec", "15s", "20 सेकंड"
  const secMatches = text.matchAll(
    /(\d+(?:\.\d+)?)\s*(?:seconds?|secs?|sec|s|सेकंड|सेकेंड)\b/gi
  );
  for (const m of secMatches) {
    const val = parseFloat(m[1]);
    if (Number.isFinite(val) && val > 0) {
      parsedTotal += val;
      foundInPrompt = true;
    }
  }

  // Match HH:MM:SS or MM:SS patterns if explicitly written like "01:30 ka video"
  if (!foundInPrompt) {
    const clockMatch = text.match(/\b(\d{1,2}):(\d{2})(?::(\d{2}))?\b/);
    if (clockMatch) {
      if (clockMatch[3] !== undefined) {
        const h = Number(clockMatch[1]);
        const min = Number(clockMatch[2]);
        const s = Number(clockMatch[3]);
        parsedTotal = h * 3600 + min * 60 + s;
        foundInPrompt = true;
      } else {
        const min = Number(clockMatch[1]);
        const s = Number(clockMatch[2]);
        parsedTotal = min * 60 + s;
        foundInPrompt = true;
      }
    }
  }

  if (foundInPrompt && parsedTotal > 0) {
    return clampVideoDurationSec(parsedTotal);
  }

  if (typeof explicitDurationSec === 'number' && Number.isFinite(explicitDurationSec) && explicitDurationSec > 0) {
    return clampVideoDurationSec(explicitDurationSec);
  }

  return 12;
}

export function formatVideoDurationLabel(totalSec: number): string {
  const s = Math.max(1, Math.round(totalSec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
  }
  if (mins > 0) {
    return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
  }
  return `${secs}s`;
}
