import { Type } from '@google/genai';

export type WritingToolId =
  | 'essay'
  | 'story'
  | 'email'
  | 'blog'
  | 'resume'
  | 'cover_letter'
  | 'grammar_checker'
  | 'paraphraser'
  | 'summarizer'
  | 'translator'
  | 'paragraph_expander'
  | 'text_shortener'
  | 'headline_generator'
  | 'speech_writer'
  | 'research_assistant';

export type WritingStyleId =
  | 'Professional'
  | 'Academic'
  | 'Friendly'
  | 'Creative'
  | 'Formal'
  | 'Conversational'
  | 'Persuasive'
  | 'Simple and easy'
  | 'Technical'
  | 'Storytelling';

export type WritingLengthId = 'short' | 'medium' | 'long' | 'deep';

export type WritingWorkflowAction =
  | 'generate'
  | 'improve_selection'
  | 'continue_writing'
  | 'rewrite_full';

export interface WritingStudioRequest {
  tool: WritingToolId;
  style: WritingStyleId;
  length: WritingLengthId;
  language: string;
  action: WritingWorkflowAction;
  topic: string;
  existingText?: string;
  selectedText?: string;
  audience?: string;
  customInstructions?: string;
  versionsCount?: number;
  skipClarification?: boolean;
}

const WRITING_HOURLY_LIMIT = 60;
const writingQuotaMap = new Map<string, { windowStart: number; count: number }>();

export function checkAndConsumeWritingQuota(clientKey: string): {
  allowed: boolean;
  remaining: number;
  limit: number;
} {
  const now = Date.now();
  const key = (clientKey || 'local').slice(0, 64);
  const existing = writingQuotaMap.get(key);
  if (!existing || now - existing.windowStart > 3600_000) {
    writingQuotaMap.set(key, { windowStart: now, count: 1 });
    return { allowed: true, remaining: WRITING_HOURLY_LIMIT - 1, limit: WRITING_HOURLY_LIMIT };
  }
  if (existing.count >= WRITING_HOURLY_LIMIT) {
    return { allowed: false, remaining: 0, limit: WRITING_HOURLY_LIMIT };
  }
  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, WRITING_HOURLY_LIMIT - existing.count),
    limit: WRITING_HOURLY_LIMIT,
  };
}

export function isRtlLanguage(language: string): boolean {
  return /\b(arabic|urdu|persian|farsi|hebrew)\b/i.test(language || '');
}

export function detectMissingEssentialInfo(req: WritingStudioRequest): string[] {
  if (req.skipClarification || req.action !== 'generate') return [];
  const combined = `${req.topic || ''} ${req.existingText || ''} ${req.customInstructions || ''}`.trim();
  if (combined.length >= 45) return [];

  if (req.tool === 'resume' || req.tool === 'cover_letter') {
    return [
      'Which target job role or company is this for?',
      'What are 2–3 key skills, degrees, or achievements you want highlighted?',
    ];
  }
  if (req.tool === 'email' && combined.length < 18) {
    return [
      'Who is the recipient (manager, client, bank, HR) and what exact action do you need from them?',
    ];
  }
  return [];
}

const TOOL_BLUEPRINTS: Record<WritingToolId, string> = {
  essay: 'Well-argued analytical or narrative essay with an unforgettable hook, clear thesis, cohesive body paragraphs, and resonant conclusion.',
  story: 'Immersive fiction/storytelling with vivid sensory grounding, authentic dialogue, emotional tension, and natural pacing.',
  email: 'Clear, zero-fluff email with crisp subject line, immediate purpose, scannable ask, and natural polite closing.',
  blog: 'Publication-grade blog article with magnetic title, engaging intro, clean H2 subheadings, concrete examples, and memorable takeaway.',
  resume: 'ATS-friendly, results-oriented resume/CV draft using strong action verbs and quantifiable placeholders only where metrics are user-supplied.',
  cover_letter: 'Tailored, persuasive cover letter connecting user background directly to the role without cliché openings.',
  grammar_checker: 'Meticulous grammar, spelling, punctuation, and sentence-flow correction preserving the author’s exact voice, plus a clear summary of key improvements.',
  paraphraser: 'Fresh, natural paraphrasing that preserves 100% of original meaning while eliminating repetition and awkward phrasing.',
  summarizer: 'Accurate, high-signal summary distilling core thesis, key facts, and takeaways without distorting or inventing details.',
  translator: 'Culturally fluent translation (including natural Hinglish-to-Hindi Devanagari or Hinglish-to-English conversion) preserving nuance, emotion, and idioms.',
  paragraph_expander: 'Thoughtful expansion adding concrete reasoning, illustrative examples, and smooth transitions while staying tightly on-topic.',
  text_shortener: 'Crisp compression removing redundancy and filler while keeping 100% of essential facts and tone.',
  headline_generator: '10 distinct, high-impact headlines/hooks/titles ordered by angle (Curiosity, Authority, Emotional, Direct) ready to use.',
  speech_writer: 'Speak-aloud speech written with rhythmic pauses, rhetorical punch, memorable lines, and warm audience connection.',
  research_assistant: 'Fact-checked research brief organized with Executive Takeaways, Verified Findings, Limitations/Uncertainty Notes, and cited sources. NEVER invent statistics or fake citations.',
};

const LENGTH_SPECS: Record<WritingLengthId, string> = {
  short: 'Concise & crisp (roughly 120–220 words)',
  medium: 'Balanced standard length (roughly 300–500 words)',
  long: 'In-depth comprehensive draft (roughly 650–950 words)',
  deep: 'Long-form publication depth (1000–1600 words with rich multi-section flow)',
};

export function buildWritingStudioSystemInstruction(req: WritingStudioRequest): string {
  return `You are INDIA AI's Senior Editorial Director, Linguist, and Master Writer.
Your mission is to deliver human-grade prose that surpasses generic AI tools in natural voice, accuracy, structure, and elegance.

NON-NEGOTIABLE QUALITY & INTEGRITY RULES:
1. **Zero AI Clichés**: Never open with "Certainly!", "Sure!", "In today's fast-paced world...", or stuff paragraphs with "delve", "tapestry", "testament", "game-changer", or mechanical "Moreover/Furthermore".
2. **Factual Honesty**: NEVER invent facts, dates, statistics, quotes, or academic references. If exact data isn't supplied or verified, state clearly what is missing or keep phrasing honest.
3. **Human Rhythm**: Mix crisp short sentences with flowing, expressive lines. Match structure strictly to the genre (clean prose for stories/letters/speeches; structured Markdown H2 headings & scannable lists for essays/blogs/reports).
4. **Target Style**: Write strictly in "${req.style}" voice tailored for ${req.audience || 'the intended reader'}.
5. **Multilingual Mastery**: Write naturally in ${req.language || 'English'}. If converting Hinglish to Hindi or English, produce effortless native phrasing—never awkward literal translation.
6. **Format**: Return clean Markdown/prose inside each version's "content" field so it renders crisply in our Rich Text Editor.`;
}

export function buildWritingStudioPrompt(req: WritingStudioRequest): string {
  const count = Math.max(1, Math.min(3, Number(req.versionsCount) || 1));
  const toolSpec = TOOL_BLUEPRINTS[req.tool] || TOOL_BLUEPRINTS.essay;
  const lengthSpec = LENGTH_SPECS[req.length] || LENGTH_SPECS.medium;

  if (req.action === 'improve_selection' && req.selectedText?.trim()) {
    return `Upgrade ONLY the selected excerpt below while preserving seamless continuity with the surrounding document context.
Tool Context: ${req.tool} (${req.style} style, ${req.language})
Custom Instructions: ${req.customInstructions || 'Improve clarity, sentence flow, vocabulary, and naturalness while keeping original meaning.'}

Selected Excerpt to Improve:
"""
${req.selectedText.trim().slice(0, 4000)}
"""

Surrounding Document Context (for tone & consistency):
"""
${(req.existingText || '').trim().slice(0, 4500)}
"""

Generate ${count} distinct improved version(s) of the selected excerpt in JSON.`;
  }

  if (req.action === 'continue_writing' && req.existingText?.trim()) {
    return `Continue writing seamlessly from the exact end of the current document below, matching its tone, style (${req.style}), language (${req.language}), and narrative/logical thread without repeating earlier sentences.
Target continuation length: ${lengthSpec}
Tool Goal: ${toolSpec}
Custom Instructions: ${req.customInstructions || 'Maintain exact voice and advance the piece naturally.'}

Current Document So Far:
"""
${req.existingText.trim().slice(0, 7000)}
"""

Generate ${count} seamless continuation(s) in JSON.`;
  }

  if (req.action === 'rewrite_full' && req.existingText?.trim()) {
    return `Professionally rewrite and elevate the existing draft below.
Tool Goal: ${toolSpec}
Style: ${req.style} | Target Length: ${lengthSpec} | Language: ${req.language}
Audience: ${req.audience || 'General thoughtful reader'}
Custom Instructions: ${req.customInstructions || 'Fix grammar, tighten flow, upgrade vocabulary, remove repetition, and keep original facts/meaning intact.'}

Original Text:
"""
${req.existingText.trim().slice(0, 8000)}
"""

Generate ${count} distinct upgraded version(s) in JSON.`;
  }

  return `Create ${count} distinct, high-craft version(s) for the request below.
Writing Tool: ${req.tool} — ${toolSpec}
Topic / Brief: "${(req.topic || '').trim().slice(0, 3500)}"
${req.existingText?.trim() ? `Reference / Pasted Text:\n"""\n${req.existingText.trim().slice(0, 6000)}\n"""` : ''}
Style: ${req.style}
Target Length: ${lengthSpec}
Output Language: ${req.language}
Intended Audience: ${req.audience || 'General reader'}
Custom Instructions: ${req.customInstructions || 'Deliver authentic, engaging, accurate human-grade writing.'}

Return JSON with:
- "title": clean document title
- "versions": array of ${count} item(s), each with "label" (e.g. "Version A — Balanced Authority"), "angle" (short focus note), and "content" (full clean Markdown text)
- "improvementsApplied": 2–4 short notes on grammar/flow/clarity choices made
- "clarifyingNotes": optional brief note if any facts/placeholders should be verified by the user.`;
}

export const WRITING_STUDIO_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    versions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          label: { type: Type.STRING },
          angle: { type: Type.STRING },
          content: { type: Type.STRING },
        },
        required: ['label', 'angle', 'content'],
      },
    },
    improvementsApplied: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    clarifyingNotes: { type: Type.STRING },
  },
  required: ['title', 'versions', 'improvementsApplied'],
};
