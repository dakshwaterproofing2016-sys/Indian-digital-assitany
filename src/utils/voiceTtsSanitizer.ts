// Shared voice-assistant TTS sanitization & "Hey India" conversational helpers
// Compatible with both browser ESM and Node 22 native TypeScript execution.

export function sanitizeForVoiceTTS(raw: string, maxChars = 2200): string {
  if (!raw) return '';
  const cleaned = raw
    // Remove fenced code blocks completely
    .replace(/```[\s\S]*?```/g, ' Code snippet omitted. ')
    // Convert markdown links [label](url) -> label
    .replace(/\[([^\]]+)\]\((?:https?:\/\/|mailto:|tel:)[^\s)]+\)/gi, '$1')
    // Strip bare URLs and www links
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\bwww\.\S+/gi, ' ')
    // Strip leading bullet points & numbered list markers on lines
    .replace(/^\s*(?:[-*•+]+|\d+[.)])\s+/gm, '')
    // Strip markdown symbols & inline code ticks
    .replace(/[#*_`>|~]/g, ' ')
    // Strip emojis, pictographs, dingbats, variation selectors, ZWJ
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0E\uFE0F\u200D]/gu, '')
    // Convert multiple newlines/periods into clean speech pauses
    .replace(/\n+/g, '. ')
    .replace(/\.\s*\./g, '.')
    .replace(/\s+/g, ' ')
    .trim();

  return cleaned.slice(0, maxChars).trim();
}

export function limitSpokenSentences(raw: string, maxSentences = 3): string {
  const clean = sanitizeForVoiceTTS(raw);
  if (!clean) return '';
  // Split cleanly on Hindi danda (।), ?, !, or period not preceded by single digit/abbrev decimal
  const parts: string[] = [];
  let current = '';
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    current += ch;
    const next = clean[i + 1] || '';
    const prev = clean[i - 1] || '';
    const isSentencePunct = ch === '।' || ch === '?' || ch === '!';
    const isPeriodEnd =
      ch === '.' &&
      (!next || /\s/.test(next)) &&
      !/\d/.test(prev) &&
      !/\b(?:Rs|Mr|Mrs|Ms|Dr|St|vs|No|Sr|Jr)$/i.test(current.slice(0, -1));
    if (isSentencePunct || isPeriodEnd) {
      const trimmed = current.trim();
      if (trimmed) parts.push(trimmed);
      current = '';
      if (parts.length >= maxSentences) break;
    }
  }
  if (parts.length < maxSentences && current.trim()) {
    parts.push(current.trim());
  }
  return parts.join(' ').trim();
}

export function getHeyIndiaWakeGreeting(transcript: string, preferredLanguage?: string): string {
  const text = (transcript || '').trim();
  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  if (hasDevanagari || preferredLanguage === 'hi') {
    return 'जी, बताइए मैं आपकी क्या मदद कर सकता हूँ?';
  }
  if (
    preferredLanguage === 'hinglish' ||
    /\b(ji|namaste|suno|arey|bhai|yaar|bol|bolo|haan|hindi)\b/i.test(text)
  ) {
    return 'Ji, bataiye main aapki kya madad kar sakta hoon?';
  }
  return 'Yes, how can I help you?';
}

export function getHeyIndiaRepeatPrompt(transcript: string, preferredLanguage?: string): string {
  const text = (transcript || '').trim();
  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  if (hasDevanagari || preferredLanguage === 'hi') {
    return 'माफ कीजिए, मैं ठीक से समझ नहीं पाया। कृपया साफ शब्दों में दोबारा बोलिए।';
  }
  if (preferredLanguage === 'hinglish') {
    return 'Maaf kijiye, main clearly samajh nahi paya. Kripya dubara saaf boliye.';
  }
  return 'Sorry, I did not catch that clearly. Could you please repeat it?';
}

export function isTrivialVoiceNoise(transcript: string): boolean {
  const clean = (transcript || '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  if (!clean || clean.length < 2) return true;
  return /^(?:uh+|um+|hmm+|mhm+|ah+|oh+|er+|ha+|haan|ok|okay|hm)$/.test(clean);
}
