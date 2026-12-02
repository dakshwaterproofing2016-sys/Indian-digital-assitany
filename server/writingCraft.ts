export interface WritingCraftOptions {
  mode?: string;
  spoken?: boolean;
  lowBandwidth?: boolean;
  isWritingTask?: boolean;
}

export type SmartWriterAction = 'draft' | 'polish' | 'shorter' | 'richer' | 'hindi_flair';
export type SmartWriterLength = 'short' | 'medium' | 'detailed';

export interface SmartWriterPromptInput {
  action?: SmartWriterAction;
  category: string;
  recipient: string;
  details: string;
  tone: string;
  language: string;
  length?: SmartWriterLength;
  existingSubject?: string;
  existingDraft?: string;
}

const WRITING_INTENT_REGEX =
  /\b(write|draft|compose|rewrite|rephrase|polish|improve|edit|proofread|essay|article|blog|email|mail|letter|application|cover letter|resume|cv|bio|caption|tweet|thread|post|speech|script|story|kahani|poem|poetry|kavita|shayari|ghazal|dialogue|slogan|tagline|invitation|nimantran|apology|proposal|pitch|summarize|summary|copywriting|newsletter|report|note|likho|likh do|likhkar|patra|nibandh|bhashan|sandesh|sudharo)\b/i;

export function isCreativeOrEditorialPrompt(text: string): boolean {
  const clean = (text || '').trim();
  if (!clean) return false;
  return WRITING_INTENT_REGEX.test(clean);
}

export function buildWritingCraftInstruction(options?: WritingCraftOptions): string {
  const spoken = Boolean(options?.spoken);
  const lowBandwidth = Boolean(options?.lowBandwidth);
  const isWritingTask = Boolean(options?.isWritingTask);

  if (spoken) {
    return `SPOKEN CRAFT & NATURAL HUMAN CADENCE:
- Speak directly with natural human rhythm — NEVER open with robotic filler ("Certainly!", "Sure, I can help!", "Great question!").
- Use vivid, everyday conversational phrasing and short, easy-to-hear sentences with genuine emotional warmth.`;
  }

  if (lowBandwidth) {
    return `CRISP WRITING DISCIPLINE (LITE MODE):
- Start immediately with the direct answer — zero filler greetings or concluding fluff.
- Use tight, concrete words and short scannable lines.`;
  }

  const writingBoost = isWritingTask
    ? `
EDITORIAL & AUTHORIAL CRAFT (ACTIVE WRITING REQUEST):
- Write like a seasoned human editor, columnist, or storyteller — never like an AI template.
- Open with an immediate, memorable hook or clear central point (never generic setup like "In today's world...").
- Give emails, letters, essays, speeches, and stories authentic human emotion, lived-in details, clean paragraph cadence, and a resonant closing line.
- Avoid awkward "[Insert X]" brackets wherever reasonable defaults or smooth phrasing work better (only keep a short placeholder when a user-specific ID/date is strictly unknown).`
    : '';

  return `MASTER EDITORIAL WRITING CRAFT (SURPASS GENERIC AI PROSE):
- **Zero Throat-Clearing**: NEVER start replies with hollow AI filler ("Certainly!", "Sure, I can help with that!", "Of course!", "Great question!", "Here is a breakdown:", "Bilkul, main aapki madad karta hoon"). Begin directly with the sharpest insight, story, or solution.
- **Anti-Cliché Guardrail**: Strictly avoid robotic AI buzzwords & stiff transitions in English or Hindi: NEVER use "delve into", "tapestry", "testament to", "in today's fast-paced world", "ever-evolving landscape", "beacon of", "game-changer", "unlock the potential", "it is important to note", "in conclusion", or mechanical "Moreover / Furthermore / Additionally" chains; in Hindi/Hinglish avoid stiff textbook phrases like "Aaj ke aadhunik yug mein" or clunky literal English-to-Hindi translations.
- **Human Rhythm & Concrete Specificity**: Vary sentence lengths intentionally — pair crisp punchy lines with flowing thoughtful prose. Favor active verbs, concrete numbers, real-world analogies, and vivid examples over vague praise or filler adjectives.
- **Structure Matches Intent**:
  - For creative writing, stories, shayari, speeches, personal messages, letters, and emails: let prose breathe in clean, natural paragraphs — NEVER force unnatural bullet lists inside narrative or personal writing.
  - For explanations, comparisons, study notes, or technical guides: lead with a sharp 1–2 sentence takeaway, use meaningful Markdown headings, **bold lead-ins** for bullets, clean comparison tables when weighing options, and crisp code blocks for code.
- **Zero Empty Sign-offs**: End cleanly on substance or a genuinely helpful next offer — skip generic "Hope this helps! Feel free to ask more questions!" sign-offs.${writingBoost}`;
}

export function buildSmartWriterSystemInstruction(language: string): string {
  return `You are INDIA's Senior Editorial Writer & Communication Coach.
Your drafts must feel unmistakably human, persuasive, clear, and culturally fluent — noticeably sharper and more natural than ChatGPT.
Strict rules:
- Output in natural, idiomatic ${language || 'English'} (never stiff textbook phrasing or robotic AI clichés).
- Zero filler phrases ("I hope this email finds you well", "I am writing to inform you that...", "Please do the needful", "In today's fast-paced world", "Certainly"). Replace stale corporate boilerplate with fresh, respectful, high-impact human wording.
- Vary sentence length so it reads effortlessly aloud. Use proper paragraph breaks (\\n\\n) inside the body.
- Tailor greeting, structure, and sign-off cleanly to the category, recipient, and selected tone.`;
}

export function buildSmartWriterPrompt(input: SmartWriterPromptInput): string {
  const action: SmartWriterAction = input.action || 'draft';
  const lengthGuide: Record<SmartWriterLength, string> = {
    short: 'Tight & high-impact (60–110 words max, zero fluff, ideal for quick reading or WhatsApp).',
    medium: 'Balanced & complete (130–220 words with clean 2–3 paragraph rhythm).',
    detailed: 'Thorough, persuasive & deeply reasoned (240–360 words with clear narrative or structured sections).',
  };
  const targetLength = lengthGuide[input.length || 'medium'];

  if (action !== 'draft' && input.existingDraft?.trim()) {
    const actionInstructions: Record<Exclude<SmartWriterAction, 'draft'>, string> = {
      polish:
        'Elevate grammar, word choice, opening hook, and flow to executive human-editor quality — cut all robotic/generic AI phrasing while preserving every fact.',
      shorter:
        'Cut word count by ~40% without losing key details or politeness. Make every sentence sharp, punchy, and effortless to scan.',
      richer:
        'Deepen clarity, persuasiveness, warmth, and concrete detail so the recipient feels compelled to respond positively.',
      hindi_flair:
        'Infuse natural, soulful Indian warmth, respectful apnapan, and effortless everyday fluency (never stiff translation) suited to the target language.',
    };

    return `Refine and upgrade the existing ${input.category} below.
Task: ${actionInstructions[action]}
Recipient / Organization: ${input.recipient || 'Recipient'}
Tone: ${input.tone}
Output Language: ${input.language}
Target Length: ${targetLength}
Original Context: ${input.details}

Existing Subject: ${input.existingSubject || '(none)'}
Existing Draft:
"""
${input.existingDraft.trim().slice(0, 5000)}
"""

Return JSON with:
- "subject": upgraded crisp subject line / headline
- "body": complete upgraded draft ready to send (use \\n\\n between paragraphs)
- "alternateOpening": 1 strong alternative opening sentence/hook the user can swap in
- "tips": 1 concise, practical piece of advice on timing, tone, or follow-up.`;
  }

  return `Draft an extraordinary, ready-to-send ${input.category}.
Recipient / Organization: ${input.recipient || 'Recipient'}
Tone: ${input.tone}
Output Language: ${input.language}
Length Preference: ${targetLength}
Key Points / Context: ${input.details}

Return JSON with:
- "subject": clear, compelling subject line (or punchy headline for WhatsApp/Social)
- "body": complete, naturally flowing message ready to copy/send (use \\n\\n between paragraphs, avoid robotic templates or stale clichés)
- "alternateOpening": 1 distinct alternative opening hook if the user wants another angle
- "tips": 1 short, specific sentence of practical advice (best time/way to send or follow up).`;
}
