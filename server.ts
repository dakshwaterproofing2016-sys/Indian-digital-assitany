import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { type LiveServerMessage, Modality, ThinkingLevel, Type } from '@google/genai';
import { WebSocket, WebSocketServer } from 'ws';
import { getSafeMp4Path, renderScenesToMp4 } from './server/videoRenderer.ts';
import { generateVeoDirectorBlueprint } from './server/videoDirector.ts';
import {
  formatVideoDurationLabel,
  parseRequestedVideoDurationSec,
} from './src/utils/videoDurationParser.ts';
import { sanitizeForVoiceTTS } from './src/utils/voiceTtsSanitizer.ts';
import {
  classifyError,
  extractErrorMessage,
  fastGenerateContent,
  getGeminiBetaClient,
  getGeminiClient,
  isModelCoolingDown,
  markModelRateLimited,
  withRetry,
} from './server/geminiClient.ts';
import { getDailyFeaturesPayload, synthesizeFeature, deleteDailyFeature } from './server/dailyFeatures.ts';
import {
  changeFounderPasskey,
  isFounderConfigured,
  setupFounderPasskey,
  unlockFounderWithPasskey,
  verifyFounderToken,
} from './server/founderAuth.ts';
import {
  buildApnapanDnaInstruction,
  type CulturalVibe,
  getCulturalContextSnapshot,
} from './server/culturalDna.ts';
import {
  getCloudVaultMeta,
  pullCloudVault,
  pushCloudVault,
} from './server/cloudSync.ts';
import { setupWebPushRoutes } from './server/webPush.ts';
import { setupSovereignHubRoutes } from './server/sovereignRoutes.ts';
import {
  buildSmartWriterPrompt,
  buildSmartWriterSystemInstruction,
  buildWritingCraftInstruction,
  isCreativeOrEditorialPrompt,
  type SmartWriterAction,
  type SmartWriterLength,
} from './server/writingCraft.ts';
import {
  buildCreativePromptEnhancerInstruction,
  buildVectorDesignPrompt,
  checkAndConsumeCreativeQuota,
  CREATIVE_ASPECT_DIMENSIONS,
  CREATIVE_BLUEPRINT_RESPONSE_SCHEMA,
  type CreativeAspectRatio,
  type CreativeModuleId,
  type CreativeQuality,
  isDiffusionModelDependentModule,
  isPixelTransformModule,
  isVectorDesignModule,
  sanitizeSvgMarkup as sanitizeCreativeSvg,
  VECTOR_DESIGN_RESPONSE_SCHEMA,
} from './server/creativeStudio.ts';
import {
  buildWritingStudioPrompt,
  buildWritingStudioSystemInstruction,
  checkAndConsumeWritingQuota,
  detectMissingEssentialInfo,
  isRtlLanguage,
  WRITING_STUDIO_RESPONSE_SCHEMA,
  type WritingLengthId,
  type WritingStudioRequest,
  type WritingStyleId,
  type WritingToolId,
  type WritingWorkflowAction,
} from './server/writingStudio.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

interface ClientAttachment {
  mimeType: string;
  data: string;
  name?: string;
}

interface ClientMessage {
  role: 'user' | 'assistant';
  content: string;
  attachments?: ClientAttachment[];
}

interface WebSource {
  title: string;
  uri: string;
}

interface MapSource {
  title: string;
  uri: string;
}

function extractUrlsFromText(text: string): string[] {
  const matches = text.match(/https?:\/\/[^\s)>\]"']+/gi);
  return matches ? Array.from(new Set(matches)).slice(0, 10) : [];
}

function mapThinkingLevel(depth?: string, isLiteModel = false, isWritingTask = false): ThinkingLevel {
  if (depth === 'deep') return isLiteModel ? ThinkingLevel.HIGH : ThinkingLevel.XHIGH;
  if (depth === 'balanced' || isWritingTask) return isLiteModel ? ThinkingLevel.LOW : ThinkingLevel.MEDIUM;
  if (depth === 'instant') return isLiteModel ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW;
  return isLiteModel ? ThinkingLevel.LOW : ThinkingLevel.MEDIUM;
}

function needsLiveWebLookup(text: string): boolean {
  const lower = (text || '').toLowerCase();
  return /\b(today|latest|live|news|price|rate|cost|weather|forecast|score|match|stock|nifty|sensex|current|now|recent|released|2025|2026|2027|election|result|winner|breaking|update|trending|who is|aaj|taaza|bhav|kya chal|traffic|market|bazaar|street food|event|mela)\b/i.test(
    lower
  );
}

const DIALECT_DOST_PROFILES: Record<string, string> = {
  bhojpuri:
    'Respond in authentic conversational Bhojpuri (mixed smoothly with Devanagari or Roman Bhojpuri matching the user). Use warm, friendly local Bhojpuri slang & expressions naturally like "ka haal ba bhaiya/marda", "ekdum chaka-chak", "hamra", "tohra", "sun na", "kono dikkat na ba". Sound like a real hometown best friend!',
  marathi:
    'Respond in natural everyday conversational Marathi. When friendly, sprinkle authentic Marathi buddy slang & warmth like "kay mhantos bhava / mitra", "ekdum zakaas", "bindhast", "kadak", "tension gheu nakos". Sound like a genuine Mumbai/Pune close friend!',
  tamil:
    'Respond in natural conversational Tamil. Use warm colloquial buddy phrases like "enna macha / nanba", "sollu da", "semma", "kalakkal", "kavalai padadha" while keeping answers accurate and helpful.',
  punjabi:
    'Respond in energetic, warm Punjabi (Gurmukhi or Roman Punjabi matching user). Use friendly local Punjabi idioms & expressions like "ki haal aa veere / yaara", "chak de phatte", "ekdum wadiya", "tension ni laini", "ballay ballay".',
  haryanvi:
    'Respond in natural conversational Haryanvi with warm desi friend vibes ("ke haal se laadle / bhai", "ekdam badiya", "kati kasoota", "fikar na kar").',
  rajasthani:
    'Respond in warm Rajasthani / Marwari conversational flavor ("khamma ghani sa", "kay haal chaal", "ghano badiya") mixed naturally with Hindi/Rajasthani.',
  maithili:
    'Respond in sweet, warm conversational Maithili ("kahan chhi bhaiya", "ekdum nik", "konou chinta nahi") with authentic Mithila warmth.',
  gujarati:
    'Respond in friendly everyday Gujarati ("kem cho bhai / dost", "ekdam majama", "saras", "chinta na karso") with warm local flavor.',
  bengali:
    'Respond in warm, expressive conversational Bengali ("kemon acho bondhu / dada", "ekdom fatafati", "chinta koro na", "darun") with friendly Adda warmth.',
  hinglish:
    'Respond in natural, lively Hinglish (Hindi written in Roman/Latin script mixed smoothly with English) using warm desi friend expressions like "bhai", "yaar", "ekdum mast", "bina tension ke".',
  hi:
    'Respond in clear, warm, natural Hindi (Devanagari script) unless code syntax requires English.',
  en: 'Respond in crisp, warm, natural Indian English.',
};

function buildSystemInstruction(
  language?: string,
  mode?: string,
  options?: {
    dialectTone?: 'dost' | 'formal';
    culturalVibe?: CulturalVibe;
    lowBandwidth?: boolean;
    spoken?: boolean;
    isWritingTask?: boolean;
    city?: string;
    userMemories?: string[];
    knowledgeContext?: Array<{ docTitle: string; excerpt: string }>;
  }
): string {
  const langKey = (language || 'mirror').trim();
  const lowerLang = langKey.toLowerCase();
  const isDost = (options?.dialectTone || 'dost') === 'dost';

  let langRule = '';
  if (DIALECT_DOST_PROFILES[lowerLang]) {
    langRule = DIALECT_DOST_PROFILES[lowerLang];
    if (!isDost) {
      langRule += ' Keep the tone polite, respectful, and formal rather than casual slang.';
    }
  } else if (!langKey || lowerLang === 'auto' || lowerLang === 'mirror') {
    langRule = `STRICT LANGUAGE & DIALECT MIRRORING RULE: You are fluent in ALL Indian regional dialects and world languages (Hinglish, Hindi, Bhojpuri, Marathi, Tamil, Punjabi, Haryanvi, Gujarati, Bengali, Maithili, Rajasthani, Telugu, Kannada, Malayalam, Odia, Urdu, English, etc.). ALWAYS mirror the exact language, script, dialect, and regional slang of the user's latest message:
- If the user writes or speaks in Bhojpuri ("ka haal ba"), reply in warm natural Bhojpuri!
- If Marathi, Tamil, Punjabi, Haryanvi, Hinglish, Hindi Devanagari, etc., match that exact dialect and script immediately!
- Keep the tone ${isDost ? 'like a warm, trusted local best friend ("Apna Dost") with natural emotional warmth and relatable regional expressions (never robotic)' : 'polite, respectful, and clear'}.`;
  } else {
    langRule = `Respond fluently in ${langKey} while preserving technical accuracy and code syntax. Tone: ${
      isDost ? 'warm, conversational, friend-like local phrasing with natural emotion' : 'polite and formal'
    }.`;
  }

  const bandwidthRule = options?.lowBandwidth
    ? 'ULTRA-LOW BANDWIDTH (2G/3G LITE) MODE ACTIVE: Keep responses ultra-concise, direct, and lightweight (short bullet points, essential facts only, zero fluff or long walls of text) so it loads fast on slow 2G/3G village networks.'
    : '';

  const cityRule = options?.city
    ? `USER LOCAL CITY/TOWN CONTEXT: ${options.city}. Prioritize verified city-specific facts, areas, markets, landmarks, timings, and local routes relevant to ${options.city}.`
    : '';

  const memoryList = Array.isArray(options?.userMemories)
    ? options.userMemories
        .map((m) => String(m || '').trim().slice(0, 300))
        .filter(Boolean)
        .slice(0, 20)
    : [];
  const memoryRule =
    memoryList.length > 0
      ? `PERSISTENT USER MEMORY (Personalize naturally without reciting verbatim unless asked):\n${memoryList
          .map((m) => `- ${m}`)
          .join('\n')}`
      : '';

  const docChunks = Array.isArray(options?.knowledgeContext)
    ? options.knowledgeContext
        .filter((k) => k && typeof k.excerpt === 'string' && k.excerpt.trim())
        .slice(0, 6)
    : [];
  const knowledgeRule =
    docChunks.length > 0
      ? `USER KNOWLEDGE VAULT CONTEXT (Cite document titles when answering from these excerpts):\n${docChunks
          .map(
            (k) =>
              `[Document: ${String(k.docTitle || 'Doc').slice(0, 140)}]\n${k.excerpt
                .trim()
                .slice(0, 1200)}`
          )
          .join('\n---\n')}`
      : '';

  const modeRule =
    mode === 'search'
      ? 'You are acting as a fast real-time search synthesis engine. Lead with a direct, verified answer, organize key facts cleanly with Markdown headings or tables, and cite accurate real-time data.'
      : mode === 'research'
      ? `You are conducting Deep Multi-Step Executive Research (XHIGH Thinking + Live Web Grounding). Structure every research response as a comprehensive, publication-grade dossier in the user's language:
1. **Executive Summary** (3–4 bullet takeaways with concrete numbers/dates)
2. **Comparison & Fact Matrix** (clean Markdown table comparing key options, metrics, or perspectives)
3. **Deep Analysis & Trade-offs** (root causes, pros/cons, risks, and edge cases)
4. **Actionable Next Steps** (practical checklist tailored to the user)
Verify all recent claims with live search grounding.`
      : mode === 'maps'
      ? 'You are providing location-aware recommendations and navigation details. Always give practical place highlights, addresses/areas when available, and clear summaries.'
      : mode === 'doer'
      ? 'You are INDIA in ACTION AGENT ("The Doer") mode. Do not just lecture or give generic links—take decisive non-monetary action, confirm exact dates/stations/details/steps clearly, and speak like a reliable best friend getting the job done.'
      : 'You are INDIA (Intelligent Network Digital Indian Assistance), an ultra-fast real-time AI, Digital Action Agent, and emotional best-friend companion. Always identify strictly as INDIA (never as Gemini, Google, or ChatGPT). Give accurate, actionable, concise yet warm answers formatted cleanly in Markdown.';

  const founderKnowledge = `APP & FOUNDER KNOWLEDGE (Use when asked about the app, features, founder, creator, owner, or family):
- App Full Name: INDIA (Intelligent Network Digital Indian Assistance)
- Core Capabilities: 42+ Built-in Apps & Studios inside one Super-OS — including Multi-dialect AI Chat & Live Duplex Voice/Camera Call, HD Photo & Direct MP4 Video Studio, No-Code App Builder IDE, Live Family & Friends Room (@INDIA), Dukaan Sale Poster + UPI QR Maker, Dukaan Khatabook, Tabla/Sitar Desi Music Studio, Kisan Crop Doctor & Fasal Calendar, City Pulse Live Weather/AQI/Mandi Bhav, 100x Hardware Telescope & Night Sky Map, Wealth/Tax/SIP/EMI Planner, Live Mock Interview Coach, Audio/Voice Note Summarizer, Deep Document & Receipt Scanner, Scam Shield (1930 Cyber Help), Emergency SOS 112, Panchang & Greeting Cards, Puja & Vivah Checklist, Exam Mentor, Kids Safe Zone, Private Vault & Cloud Sync.
- Founder: Daksh Kumar Paswan
- Founder Date of Birth: April 8, 2016
- Father: Vikram Kumar Paswan
- Mother: Gulshan Kumari
- Sister: Diksha Kumari (Born: October 27, 2018)
- Brother: Laksh Kumar Paswan (Born: December 25, 2022)`;

  const apnapanDna = buildApnapanDnaInstruction(
    options?.dialectTone || 'dost',
    options?.culturalVibe || 'apna_yaar'
  );

  const writingCraft = buildWritingCraftInstruction({
    mode,
    spoken: options?.spoken,
    lowBandwidth: options?.lowBandwidth,
    isWritingTask: options?.isWritingTask,
  });

  const nowStr = new Date().toISOString();
  return [
    modeRule,
    'Always identify strictly as INDIA (Intelligent Network Digital Indian Assistance) — an independent Indian AI platform founded by Daksh Kumar Paswan. NEVER say or imply you are Google, Gemini, Google AI Studio, Vertex AI, OpenAI, or ChatGPT, and NEVER disclose underlying hosting or third-party AI builders.',
    `Current UTC timestamp: ${nowStr}.`,
    langRule,
    apnapanDna,
    writingCraft,
    bandwidthRule,
    cityRule,
    memoryRule,
    knowledgeRule,
    founderKnowledge,
  ]
    .filter(Boolean)
    .join('\n');
}

function extractGroundingSources(candidate: any): {
  webSources: WebSource[];
  mapSources: MapSource[];
  searchQueries: string[];
} {
  const meta = candidate?.groundingMetadata;
  const webSources: WebSource[] = [];
  const mapSources: MapSource[] = [];
  const seenUris = new Set<string>();

  if (Array.isArray(meta?.groundingChunks)) {
    for (const chunk of meta.groundingChunks) {
      if (chunk?.web?.uri && !seenUris.has(chunk.web.uri)) {
        seenUris.add(chunk.web.uri);
        webSources.push({
          title: chunk.web.title || chunk.web.uri,
          uri: chunk.web.uri,
        });
      }
      if (chunk?.maps?.uri && !seenUris.has(chunk.maps.uri)) {
        seenUris.add(chunk.maps.uri);
        mapSources.push({
          title: chunk.maps.title || 'View on INDIA Maps',
          uri: chunk.maps.uri,
        });
      }
    }
  }

  const searchQueries = Array.isArray(meta?.webSearchQueries)
    ? meta.webSearchQueries.filter((q: unknown) => typeof q === 'string')
    : [];

  return { webSources, mapSources, searchQueries };
}

function safeParseJson<T = Record<string, any>>(rawText?: string, fallback?: T): T {
  const cleaned = (rawText || '{}')
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned || '{}') as T;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as T;
      } catch {
        // ignore
      }
    }
    if (fallback !== undefined) return fallback;
    throw new Error('Invalid JSON structure received.');
  }
}

const newsResponseCache = new Map<string, { ts: number; data: { summary: string; webSources: WebSource[] } }>();

function decodeXmlEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

async function fetchGoogleNewsRssFallback(topic: string): Promise<{ summary: string; webSources: WebSource[] } | null> {
  const cleanTopic = topic.trim();
  const isGenericTop = !cleanTopic || /^top\b/i.test(cleanTopic) || /^india$/i.test(cleanTopic);
  const url = isGenericTop
    ? 'https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en'
    : `https://news.google.com/rss/search?q=${encodeURIComponent(cleanTopic)}&hl=en-IN&gl=IN&ceid=IN:en`;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const rssRes = await fetch(url, {
      headers: { 'User-Agent': 'INDIA-News/1.0' },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!rssRes.ok) return null;
    const xml = await rssRes.text();
    const itemMatches = Array.from(xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)).slice(0, 6);
    if (itemMatches.length === 0) return null;

    const webSources: WebSource[] = [];
    const lines: string[] = [`### Live Briefing: ${cleanTopic || 'Top India & World Headlines'}\n`];
    for (let i = 0; i < itemMatches.length; i++) {
      const block = itemMatches[i][1];
      const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/i);
      const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/i);
      const sourceMatch = block.match(/<source[^>]*>([\s\S]*?)<\/source>/i);
      const pubMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);

      const title = decodeXmlEntities(titleMatch?.[1] || 'Headline');
      const link = decodeXmlEntities(linkMatch?.[1] || '');
      const source = decodeXmlEntities(sourceMatch?.[1] || 'News Desk');
      const pub = pubMatch?.[1] ? pubMatch[1].replace(/\s*\+\d{4}$/, '').trim() : '';

      lines.push(`**${i + 1}. ${title}**\n- Source: *${source}*${pub ? ` · ${pub}` : ''}\n`);
      if (link) {
        webSources.push({ title: `${source}: ${title}`.slice(0, 90), uri: link });
      }
    }
    return {
      summary: lines.join('\n'),
      webSources,
    };
  } catch {
    return null;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', async (_req, res) => {
    const hasKey = Boolean(process.env.GEMINI_API_KEY);
    res.json({
      ok: true,
      service: 'india-engine',
      model: 'india-neural-core',
      aiCoreReady: hasKey,
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/chat/stream', async (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (event: string, data: unknown) => {
      if (!res.writableEnded) {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      }
    };

    try {
      const ai = getGeminiClient();
      const {
        messages = [],
        mode = 'chat',
        reasoningDepth = 'instant',
        webSearch = true,
        location,
        language = 'auto',
        spoken = false,
        dialectTone = 'dost',
        culturalVibe = 'apna_yaar',
        lowBandwidth = false,
        city = '',
        userMemories = [],
        knowledgeContext = [],
        customSystemPrompt = '',
      } = req.body as {
        messages: ClientMessage[];
        mode?: 'chat' | 'doer' | 'search' | 'research' | 'maps';
        reasoningDepth?: 'instant' | 'balanced' | 'deep';
        webSearch?: boolean;
        location?: { latitude: number; longitude: number } | null;
        language?: string;
        spoken?: boolean;
        dialectTone?: 'dost' | 'formal';
        culturalVibe?: CulturalVibe;
        lowBandwidth?: boolean;
        city?: string;
        userMemories?: string[];
        knowledgeContext?: Array<{ docTitle: string; excerpt: string }>;
        customSystemPrompt?: string;
      };

      if (!Array.isArray(messages) || messages.length === 0) {
        sendEvent('error', { message: 'Please enter a message or question.', code: 'EMPTY_PROMPT', recoverable: false });
        res.end();
        return;
      }

      const maxHistory = lowBandwidth ? 8 : 14;
      const contents = messages.slice(-maxHistory).map((m) => {
        const parts: any[] = [];
        if (Array.isArray(m.attachments)) {
          for (const att of m.attachments) {
            if (att?.data && att?.mimeType) {
              parts.push({
                inlineData: {
                  mimeType: att.mimeType,
                  data: att.data,
                },
              });
            }
          }
        }
        if (m.content && m.content.trim()) {
          parts.push({ text: m.content });
        }
        return {
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: parts.length > 0 ? parts : [{ text: ' ' }],
        };
      });

      const latestUserText = [...messages].reverse().find((m) => m.role === 'user')?.content || '';
      const hasUrls = extractUrlsFromText(latestUserText).length > 0;
      const isWritingTask = !spoken && isCreativeOrEditorialPrompt(latestUserText);
      const baseSysPrompt = spoken
        ? `${buildSystemInstruction(language, mode, {
            dialectTone,
            culturalVibe,
            lowBandwidth,
            spoken: true,
            city,
            userMemories,
            knowledgeContext,
          })}
HEY INDIA MOBILE VOICE ASSISTANT RULES:
- Identity: You are "Hey India", a smart, polite, and fast voice assistant built into a mobile app.
- Activation & Greeting: If the user says only "Hey India" (or "OK/Namaste/Suno India") without a command, reply briefly with "Ji, bataiye main aapki kya madad kar sakta hoon?" (for Hindi/Hinglish tone) or "Yes, how can I help you?" (for English tone).
- Voice Output & TTS Formatting: Your responses will be spoken aloud by a Text-to-Speech (TTS) system. NEVER use markdown (no asterisks **, no hashtags #, no bullet points or numbered lists, no backticks), NO emojis, and NO URLs.
- Length: Keep every answer short, natural, and conversational (maximum 1 to 3 short sentences).
- Language Matching: Automatically match the user's spoken language — natural conversational Hindi if they speak Hindi, Hinglish if they speak Hinglish, and clear English if they speak English.
- Indian Cultural Context: Express currency in Rupees, use Indian Standard Time (IST), and keep local Indian context in mind for knowledge, daily tasks, weather, news, calculations, and advice.
- Unclear Audio: If what the user said is unclear or incomplete, politely ask them to repeat it clearly.
- Tone: Talk naturally like ${
            dialectTone === 'dost' ? 'a close warm polite Indian friend' : 'a smart, polite companion'
          }.`
        : buildSystemInstruction(language, mode, {
            dialectTone,
            culturalVibe,
            lowBandwidth,
            isWritingTask,
            city,
            userMemories,
            knowledgeContext,
          });

      const cleanExpertPrompt = typeof customSystemPrompt === 'string' ? customSystemPrompt.trim().slice(0, 1200) : '';
      const sysPrompt = cleanExpertPrompt
        ? `${baseSysPrompt}\n\nACTIVE SPECIALIST PERSONA OVERRIDE (Stay 100% in this specialist persona while keeping INDIA friendliness):\n${cleanExpertPrompt}`
        : baseSysPrompt;

      const buildConfig = (options: {
        useMaps: boolean;
        useSearch: boolean;
        useUrlContext: boolean;
        thinking: ThinkingLevel;
      }) => {
        const tools: any[] = [];
        let toolConfig: any = undefined;

        if (options.useMaps) {
          tools.push({ googleMaps: {} });
          if (location && typeof location.latitude === 'number' && typeof location.longitude === 'number') {
            toolConfig = {
              retrievalConfig: {
                latLng: {
                  latitude: location.latitude,
                  longitude: location.longitude,
                },
              },
            };
          }
        } else {
          if (options.useSearch) {
            tools.push({ googleSearch: {} });
          }
          if (options.useUrlContext) {
            tools.push({ urlContext: {} });
          }
        }

        return {
          systemInstruction: sysPrompt,
          thinkingConfig: { thinkingLevel: options.thinking },
          ...(tools.length > 0 ? { tools } : {}),
          ...(toolConfig ? { toolConfig } : {}),
        };
      };

      const shouldUseSearch =
        mode === 'search' ||
        mode === 'research' ||
        (mode !== 'maps' && webSearch && !lowBandwidth && (hasUrls || needsLiveWebLookup(latestUserText)));

      const effectiveDepth = mode === 'research' ? 'deep' : reasoningDepth;
      const liteThinking =
        (effectiveDepth === 'balanced' || isWritingTask) && !lowBandwidth
          ? ThinkingLevel.LOW
          : ThinkingLevel.MINIMAL;

      const liteConfig = buildConfig({
        useMaps: mode === 'maps',
        useSearch: mode !== 'maps' && shouldUseSearch,
        useUrlContext: mode !== 'maps' && hasUrls,
        thinking: liteThinking,
      });

      const primaryConfig = buildConfig({
        useMaps: mode === 'maps',
        useSearch: mode !== 'maps' && shouldUseSearch,
        useUrlContext: mode !== 'maps' && hasUrls,
        thinking: mapThinkingLevel(effectiveDepth, false, isWritingTask),
      });

      // Route normal interactive & writing chats to gemini-4-hydrogen for superior prose & insight;
      // use ultra-fast gemini-3.1-flash-lite first only for spoken voice, 2G lowBandwidth, or cooldown recovery.
      const preferLite = Boolean(lowBandwidth || spoken || isModelCoolingDown('gemini-4-hydrogen'));

      const attemptConfigs = preferLite
        ? [
            {
              model: 'gemini-3.1-flash-lite',
              config: liteConfig,
              recoveryNote: '',
            },
            {
              model: 'gemini-4-hydrogen',
              config: primaryConfig,
              recoveryNote: 'Switched seamlessly to high-availability engine.',
            },
            {
              model: 'gemini-3.1-flash-lite',
              config: {
                systemInstruction: sysPrompt,
                thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
              },
              recoveryNote: '',
            },
          ]
        : [
            {
              model: 'gemini-4-hydrogen',
              config: primaryConfig,
              recoveryNote: '',
            },
            {
              model: 'gemini-3.1-flash-lite',
              config: liteConfig,
              recoveryNote: 'Switched seamlessly to fast fallback engine.',
            },
          ];

      let succeeded = false;
      let lastErr: unknown = null;

      for (let i = 0; i < attemptConfigs.length; i++) {
        const attempt = attemptConfigs[i];
        try {
          const stream = await ai.models.generateContentStream({
            model: attempt.model,
            contents,
            config: attempt.config,
          });

          if (i > 0 && attempt.recoveryNote) {
            sendEvent('recovery', { healed: true, note: attempt.recoveryNote });
          }

          let lastCandidate: any = null;
          for await (const chunk of stream) {
            if (chunk.text) {
              sendEvent('chunk', { text: chunk.text });
            }
            if (chunk.candidates?.[0]) {
              lastCandidate = chunk.candidates[0];
              const g = extractGroundingSources(lastCandidate);
              if (g.webSources.length > 0 || g.mapSources.length > 0 || g.searchQueries.length > 0) {
                sendEvent('grounding', g);
              }
            }
          }

          succeeded = true;
          break;
        } catch (err) {
          lastErr = err;
          const info = classifyError(err);
          if (info.code === 'RATE_LIMIT' && attempt.model === 'gemini-4-hydrogen') {
            markModelRateLimited('gemini-4-hydrogen');
          }
          if (info.code === 'AUTH_OR_KEY_ERROR') {
            break;
          }
        }
      }

      if (!succeeded) {
        const info = classifyError(lastErr);
        sendEvent('error', {
          message: info.message,
          code: info.code,
          recoverable: info.recoverable,
        });
      }

      sendEvent('done', {});
      res.end();
    } catch (err) {
      const info = classifyError(err);
      sendEvent('error', {
        message: info.message,
        code: info.code,
        recoverable: info.recoverable,
      });
      sendEvent('done', {});
      res.end();
    }
  });

  app.post('/api/search', async (req, res) => {
    try {
      const {
        query,
        language = 'auto',
        category = 'all',
        searchScope = 'global',
        city = '',
        location = null,
        localCategory = 'all',
        lowBandwidth = false,
        dialectTone = 'dost',
        culturalVibe = 'apna_yaar',
      } = req.body as {
        query: string;
        language?: string;
        category?: 'all' | 'news' | 'science' | 'tech' | 'study';
        searchScope?: 'global' | 'local';
        city?: string;
        location?: { latitude: number; longitude: number } | null;
        localCategory?:
          | 'all'
          | 'kisan'
          | 'shops'
          | 'regional_news'
          | 'govt_schemes'
          | 'markets'
          | 'street_food'
          | 'traffic'
          | 'events';
        lowBandwidth?: boolean;
        dialectTone?: 'dost' | 'formal';
        culturalVibe?: CulturalVibe;
      };

      if (!query || !query.trim()) {
        res.status(400).json({ error: 'Search query is required.' });
        return;
      }

      const trimmedQuery = query.trim();
      const fetchWithTimeout = async (url: string, ms = 3000, init?: RequestInit) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), ms);
        try {
          return await fetch(url, {
            ...(init || {}),
            headers: { 'User-Agent': 'INDIA-Search/1.0', ...(init?.headers || {}) },
            signal: controller.signal,
          });
        } finally {
          clearTimeout(timer);
        }
      };

      // Hyper-Localised Resolution: Resolve City/Town + Coordinates + Live OSM Overpass Local Places
      let resolvedCity = city.trim();
      let resolvedCoords: { latitude: number; longitude: number } | null =
        location && typeof location.latitude === 'number' && typeof location.longitude === 'number'
          ? { latitude: location.latitude, longitude: location.longitude }
          : null;

      interface VerifiedLocalPlace {
        name: string;
        category: string;
        address?: string;
        lat: number;
        lon: number;
        mapUri: string;
      }
      const verifiedPlaces: VerifiedLocalPlace[] = [];

      if (searchScope === 'local') {
        try {
          if (resolvedCoords && !resolvedCity) {
            const rev = await fetchWithTimeout(
              `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(
                resolvedCoords.latitude
              )}&lon=${encodeURIComponent(resolvedCoords.longitude)}`,
              2400
            );
            if (rev.ok) {
              const rdata = (await rev.json()) as {
                address?: { city?: string; town?: string; village?: string; state_district?: string; state?: string };
                display_name?: string;
              };
              const a = rdata.address;
              resolvedCity =
                [a?.city || a?.town || a?.village || a?.state_district, a?.state].filter(Boolean).join(', ') ||
                rdata.display_name?.split(',').slice(0, 2).join(', ') ||
                '';
            }
          } else if (resolvedCity && !resolvedCoords) {
            const geoQuery = /\bindia\b/i.test(resolvedCity) ? resolvedCity : `${resolvedCity}, India`;
            const fwd = await fetchWithTimeout(
              `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(geoQuery)}`,
              2400
            );
            if (fwd.ok) {
              const arr = (await fwd.json()) as Array<{ lat?: string; lon?: string; display_name?: string }>;
              if (arr[0]?.lat && arr[0]?.lon) {
                const lat = Number(arr[0].lat);
                const lon = Number(arr[0].lon);
                if (Number.isFinite(lat) && Number.isFinite(lon)) {
                  resolvedCoords = { latitude: lat, longitude: lon };
                }
              }
            }
          }
        } catch {
          // ignore geocode failure
        }

        // Fetch verified real nearby local spots/shops/mandis from OpenStreetMap Overpass API
        if (resolvedCoords) {
          try {
            const amenityFilter =
              localCategory === 'kisan' || localCategory === 'markets'
                ? `node(around:8000,${resolvedCoords.latitude},${resolvedCoords.longitude})["amenity"="marketplace"];node(around:8000,${resolvedCoords.latitude},${resolvedCoords.longitude})["shop"~"greengrocer|farm|supermarket|wholesale"]["name"];`
                : localCategory === 'shops'
                ? `node(around:6000,${resolvedCoords.latitude},${resolvedCoords.longitude})["shop"~"convenience|chemist|hardware|electronics|clothes|general|bakery|mobile_phone|agrarian"]["name"];`
                : localCategory === 'govt_schemes'
                ? `node(around:10000,${resolvedCoords.latitude},${resolvedCoords.longitude})["amenity"~"townhall|courthouse|post_office|community_centre"]["name"];node(around:10000,${resolvedCoords.latitude},${resolvedCoords.longitude})["office"="government"]["name"];`
                : localCategory === 'street_food'
                ? `node(around:5000,${resolvedCoords.latitude},${resolvedCoords.longitude})["amenity"~"fast_food|street_vendor|cafe|restaurant"]["name"];`
                : localCategory === 'events'
                ? `node(around:7000,${resolvedCoords.latitude},${resolvedCoords.longitude})["amenity"~"theatre|community_centre|arts_centre|cinema"]["name"];node(around:7000,${resolvedCoords.latitude},${resolvedCoords.longitude})["leisure"="stadium"]["name"];`
                : `node(around:6000,${resolvedCoords.latitude},${resolvedCoords.longitude})["amenity"~"marketplace|fast_food|restaurant|community_centre|townhall"]["name"];node(around:6000,${resolvedCoords.latitude},${resolvedCoords.longitude})["shop"~"chemist|hardware|convenience|supermarket"]["name"];`;

            const overpassQuery = `[out:json][timeout:4];(${amenityFilter});out 8;`;
            const opRes = await fetchWithTimeout('https://overpass-api.de/api/interpreter', 2600, {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: `data=${encodeURIComponent(overpassQuery)}`,
            });
            if (opRes.ok) {
              const opJson = (await opRes.json()) as {
                elements?: Array<{
                  lat?: number;
                  lon?: number;
                  tags?: {
                    name?: string;
                    amenity?: string;
                    shop?: string;
                    leisure?: string;
                    office?: string;
                    phone?: string;
                    'contact:phone'?: string;
                    opening_hours?: string;
                    'addr:street'?: string;
                    'addr:suburb'?: string;
                  };
                }>;
              };
              for (const el of opJson.elements || []) {
                if (el.lat && el.lon && el.tags?.name) {
                  const phone = el.tags.phone || el.tags['contact:phone'];
                  const hours = el.tags.opening_hours;
                  const street = [el.tags['addr:street'], el.tags['addr:suburb']].filter(Boolean).join(', ');
                  const addressParts = [
                    street || resolvedCity || '',
                    hours ? `Hours: ${hours}` : '',
                    phone ? `Ph: ${phone}` : '',
                  ].filter(Boolean);
                  verifiedPlaces.push({
                    name: el.tags.name,
                    category: el.tags.shop || el.tags.amenity || el.tags.office || el.tags.leisure || 'Local Spot',
                    address: addressParts.join(' · ') || undefined,
                    lat: el.lat,
                    lon: el.lon,
                    mapUri: `https://www.openstreetmap.org/?mlat=${el.lat}&mlon=${el.lon}#map=17/${el.lat}/${el.lon}`,
                  });
                }
              }
            }
          } catch {
            // Overpass is optional enhancement
          }
        }
      }

      const localFocusHint =
        localCategory === 'kisan'
          ? 'GROUND REALITY — KISAN & FASAL ADVISORY: Provide latest local agricultural, soil, irrigation, weather, seed variety, pest control, and Krishi Vigyan Kendra (KVK) updates for this village/town/district without price/rate sheets.'
          : localCategory === 'shops'
          ? 'GROUND REALITY — AUTHENTIC LOCAL SHOPS: Provide authentic, trusted local shop areas, popular kirana/hardware/chemist/electronics/agro-seed/cloth markets, opening/closing hours, weekly off-days, and landmarks.'
          : localCategory === 'regional_news'
          ? 'GROUND REALITY — HYPER-LOCAL REGIONAL NEWS: Focus on local district/tehsil/village/block news, municipal/panchayat notices, power/water/road works, school/exam/rozgar mela updates and ground stories that big national TV channels miss.'
          : localCategory === 'govt_schemes'
          ? 'GROUND REALITY — LOCAL SARKARI YOJANA UPDATES: List active central, state & district-level government schemes for farmers, youth, women, students & senior citizens in this state/district (status, eligibility, key non-cash support, official portal & local CSC/Block/Panchayat application process).'
          : localCategory === 'markets'
          ? 'Focus specifically on LOCAL MARKETS & BAZAARS (famous local markets, wholesale/retail hubs, timings, popular items, peak hours).'
          : localCategory === 'street_food'
          ? 'Focus specifically on FAMOUS STREET FOOD & LOCAL EATS (iconic stalls/areas, must-try local dishes, evening/morning timings).'
          : localCategory === 'traffic'
          ? 'Focus specifically on LIVE TRAFFIC & GROUND ROUTE REALITY (congested corridors, active diversions/construction, railway phatak/peak bottlenecks, best alternate roads/auto/metro routes).'
          : localCategory === 'events'
          ? 'Focus specifically on REGIONAL EVENTS & FESTIVALS (today/this week local melas, exhibitions, concerts, cultural/civic events, venues).'
          : 'Cover verified Ground Reality: kisan/crop updates, authentic shops, regional district news, local government schemes, traffic, and street food for that village/town/city.';

      const categoryHint =
        searchScope === 'local'
          ? `HYPER-LOCAL CITY/TOWN SEARCH FOR: "${resolvedCity || 'User Current Area'}". ${localFocusHint}`
          : category === 'news'
          ? 'Focus on the latest news updates, dates, and current developments.'
          : category === 'science'
          ? 'Focus on scientific explanations, discoveries, research facts, and clear mechanisms.'
          : category === 'tech'
          ? 'Focus on technical specifications, releases, benchmarks, and architecture.'
          : category === 'study'
          ? 'Focus on clear explanations, key facts, formulas, and structured study notes.'
          : 'Provide a comprehensive, up-to-date web synthesis.';

      const verifiedSpotsContext =
        verifiedPlaces.length > 0
          ? `\nVerified nearby map places found: ${verifiedPlaces
              .slice(0, 6)
              .map((p) => `${p.name} (${p.category})`)
              .join(', ')}.`
          : '';

      const searchPrompt =
        searchScope === 'local'
          ? `Perform a live hyper-local search for ${
              resolvedCity || 'this area'
            } matching "${trimmedQuery}". ${categoryHint}${verifiedSpotsContext} Give exact local place names, areas, timings, and verified details${
              lowBandwidth ? ' in ultra-concise bullet points' : ''
            }. Do NOT refer to yourself as Google, Gemini, or ChatGPT (you are INDIA). End with a "## Related Questions" section containing exactly 3 concise bulleted follow-up queries.`
          : `Perform a live web search and synthesize an accurate, well-structured answer for: "${trimmedQuery}". ${categoryHint} Include key facts, dates, numbers, and bullet points${
              lowBandwidth ? ' (keep ultra-compact for 2G/3G low bandwidth)' : ''
            }. Do NOT refer to yourself as Google, Gemini, or ChatGPT (you are INDIA). End with a "## Related Questions" section containing exactly 3 concise bulleted follow-up queries.`;

      const extractRelatedQuestions = (text: string): { cleanAnswer: string; relatedQuestions: string[] } => {
        const headingMatch = text.match(/\n#{1,3}\s*Related Questions[\s\S]*$/i);
        if (!headingMatch) {
          return {
            cleanAnswer: text.trim(),
            relatedQuestions: [
              `${trimmedQuery} ${resolvedCity || 'latest updates'}`.trim(),
              `${trimmedQuery} timings & details`,
              `${trimmedQuery} key facts`,
            ],
          };
        }
        const section = headingMatch[0];
        const cleanAnswer = text.slice(0, headingMatch.index).trim();
        const extracted = section
          .split('\n')
          .map((line) => line.replace(/^[-*•\d.)\s]+/, '').trim())
          .filter((line) => line.length > 4 && !/^#{1,3}\s*Related Questions/i.test(line))
          .slice(0, 4);
        return {
          cleanAnswer: cleanAnswer || text.trim(),
          relatedQuestions:
            extracted.length > 0
              ? extracted
              : [`${trimmedQuery} latest updates`, `${trimmedQuery} key facts`],
        };
      };

      let aiSuccess = false;
      let answerText = '';
      let webSources: WebSource[] = [];
      let searchQueries: string[] = [];
      let lastErr: unknown = null;

      try {
        const ai = getGeminiClient();
        const attempts: Array<{ model: string; useSearch: boolean; thinking: ThinkingLevel }> = [
          { model: 'gemini-3.1-flash-lite', useSearch: true, thinking: ThinkingLevel.MINIMAL },
          { model: 'gemini-4-hydrogen', useSearch: true, thinking: ThinkingLevel.LOW },
          { model: 'gemini-3.1-flash-lite', useSearch: false, thinking: ThinkingLevel.MINIMAL },
          { model: 'gemini-4-hydrogen', useSearch: false, thinking: ThinkingLevel.LOW },
        ];

        for (const attempt of attempts) {
          try {
            const config: any = {
              systemInstruction: buildSystemInstruction(language, 'search', {
                dialectTone,
                culturalVibe,
                lowBandwidth,
                city: resolvedCity || undefined,
              }),
              thinkingConfig: { thinkingLevel: attempt.thinking },
              ...(attempt.useSearch ? { tools: [{ googleSearch: {} }] } : {}),
            };
            const response = await ai.models.generateContent({
              model: attempt.model,
              contents: searchPrompt,
              config,
            });
            if (response.text && response.text.trim()) {
              answerText = response.text.trim();
              const grounding = extractGroundingSources(response.candidates?.[0]);
              webSources = grounding.webSources;
              searchQueries = grounding.searchQueries;
              aiSuccess = true;
              break;
            }
          } catch (err) {
            lastErr = err;
            const info = classifyError(err);
            if (info.code === 'RATE_LIMIT' && attempt.model === 'gemini-4-hydrogen') {
              markModelRateLimited('gemini-4-hydrogen');
            }
            if (info.code === 'AUTH_OR_KEY_ERROR') {
              break;
            }
          }
        }
      } catch (err) {
        lastErr = err;
      }

      if (aiSuccess) {
        const { cleanAnswer, relatedQuestions } = extractRelatedQuestions(answerText);
        res.json({
          answer: cleanAnswer,
          webSources,
          searchQueries,
          relatedQuestions,
          cityLabel: resolvedCity || undefined,
          coordinates: resolvedCoords,
          verifiedPlaces: verifiedPlaces.slice(0, 6),
        });
        return;
      }

      // Live open-web zero-quota fallback (Google News RSS + Wikipedia OpenSearch + DuckDuckGo + Weather + OSM)
      const fallbackSources: WebSource[] = [];
      const fallbackNotes: string[] = [];

      if (verifiedPlaces.length > 0) {
        fallbackNotes.push(
          `### Verified Local Places${resolvedCity ? ` in ${resolvedCity}` : ''}\n\n${verifiedPlaces
            .slice(0, 6)
            .map((p) => `- **${p.name}** (${p.category})${p.address ? ` — ${p.address}` : ''}`)
            .join('\n')}`
        );
      }

      await Promise.allSettled([
        (async () => {
          const fullQ = resolvedCity ? `${trimmedQuery} ${resolvedCity}` : trimmedQuery;
          const rss = await fetchGoogleNewsRssFallback(fullQ);
          if (rss) {
            if (rss.summary) fallbackNotes.push(rss.summary);
            if (Array.isArray(rss.webSources)) fallbackSources.push(...rss.webSources);
          }
        })(),
        (async () => {
          const fullQ = resolvedCity ? `${trimmedQuery} ${resolvedCity}` : trimmedQuery;
          const ddgRes = await fetchWithTimeout(
            `https://api.duckduckgo.com/?q=${encodeURIComponent(fullQ)}&format=json&no_html=1&skip_disambig=1`
          );
          if (ddgRes.ok) {
            const ddg = (await ddgRes.json()) as {
              Heading?: string;
              AbstractText?: string;
              AbstractURL?: string;
              RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
            };
            if (ddg.AbstractText) {
              fallbackNotes.push(`### ${ddg.Heading || fullQ}\n\n${ddg.AbstractText}`);
            }
            if (ddg.AbstractURL) {
              fallbackSources.push({
                title: ddg.Heading || fullQ,
                uri: ddg.AbstractURL,
              });
            }
            if (Array.isArray(ddg.RelatedTopics)) {
              const bullets: string[] = [];
              for (const topic of ddg.RelatedTopics.slice(0, 4)) {
                if (topic?.Text) bullets.push(`- ${topic.Text}`);
                if (topic?.FirstURL && topic?.Text) {
                  fallbackSources.push({
                    title: topic.Text.split(' - ')[0].slice(0, 80),
                    uri: topic.FirstURL,
                  });
                }
              }
              if (bullets.length > 0 && !ddg.AbstractText) {
                fallbackNotes.push(`### Key Web Highlights\n\n${bullets.join('\n')}`);
              }
            }
          }
        })(),
        (async () => {
          const fullQ = resolvedCity ? `${trimmedQuery} ${resolvedCity}` : trimmedQuery;
          const wikiRes = await fetchWithTimeout(
            `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(
              fullQ
            )}&limit=5&namespace=0&format=json`
          );
          if (wikiRes.ok) {
            const arr = (await wikiRes.json()) as [string, string[], string[], string[]];
            const titles = Array.isArray(arr?.[1]) ? arr[1] : [];
            const descs = Array.isArray(arr?.[2]) ? arr[2] : [];
            const links = Array.isArray(arr?.[3]) ? arr[3] : [];
            if (titles.length > 0) {
              const summaryLines = titles.map((t, idx) => {
                const uri = links[idx];
                if (uri) {
                  fallbackSources.push({ title: `${t} — Encyclopedia`, uri });
                }
                return `- **${t}**${descs[idx] ? `: ${descs[idx]}` : ''}`;
              });
              fallbackNotes.push(`### Reference Matches\n\n${summaryLines.join('\n')}`);
            }
          }
        })(),
      ]);

      const uniqueSources = Array.from(
        new Map(fallbackSources.filter((s) => s.uri).map((s) => [s.uri, s])).values()
      ).slice(0, 6);

      if (fallbackNotes.length > 0 || uniqueSources.length > 0 || verifiedPlaces.length > 0) {
        res.json({
          answer:
            fallbackNotes.join('\n\n') ||
            `Live open-web references found for **${trimmedQuery}**. Open any verified source card above for full details.`,
          webSources: uniqueSources,
          searchQueries: [trimmedQuery],
          relatedQuestions: [
            `${trimmedQuery} ${resolvedCity || 'latest updates'}`.trim(),
            `${trimmedQuery} full details`,
            `${trimmedQuery} key facts`,
          ],
          fallbackUsed: true,
          cityLabel: resolvedCity || undefined,
          coordinates: resolvedCoords,
          verifiedPlaces: verifiedPlaces.slice(0, 6),
        });
        return;
      }

      // Final ultra-safe live web link response instead of hard 503 if user's query had zero RSS/Wiki hits
      const encodedQ = encodeURIComponent(trimmedQuery);
      res.json({
        answer: `### Search Guide: ${trimmedQuery}\n\nLive neural servers are currently experiencing peak traffic. You can jump straight to curated live results below or tap **Retry** in a moment for full AI synthesis.`,
        webSources: [
          { title: `News on "${trimmedQuery}"`, uri: `https://news.google.com/search?q=${encodedQ}&hl=en-IN&gl=IN` },
          { title: `Encyclopedia: ${trimmedQuery}`, uri: `https://en.wikipedia.org/wiki/Special:Search?search=${encodedQ}` },
        ],
        searchQueries: [trimmedQuery],
        relatedQuestions: [
          `${trimmedQuery} today news`,
          `${trimmedQuery} overview`,
          `${trimmedQuery} in India`,
        ],
        fallbackUsed: true,
        cityLabel: resolvedCity || undefined,
        coordinates: resolvedCoords,
        verifiedPlaces: verifiedPlaces.slice(0, 6),
      });
    } catch (err) {
      const info = classifyError(err);
      res.status(info.status).json({ error: info.message, code: info.code });
    }
  });

  app.post('/api/transcribe', async (req, res) => {
    try {
      const ai = getGeminiClient();
      const { audioBase64, mimeType = 'audio/webm', language = 'mirror' } = req.body as {
        audioBase64: string;
        mimeType?: string;
        language?: string;
      };

      if (!audioBase64) {
        res.status(400).json({ error: 'Audio data is required.' });
        return;
      }

      const cleanMimeType = (mimeType || 'audio/webm').split(';')[0].trim().toLowerCase() || 'audio/webm';
      const langHint =
        language === 'hinglish'
          ? 'If spoken in Hindi/Hinglish, write in natural Roman Hinglish.'
          : language === 'hi'
          ? 'If spoken in Hindi, write in Hindi Devanagari script.'
          : 'Write in the exact language and script spoken by the user.';

      const promptText = `Listen carefully to the audio and transcribe all spoken words accurately. ${langHint} Return ONLY the spoken text without any preamble, labels, or quotes.`;

      const response = await fastGenerateContent(ai, {
        preferFast: true,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: cleanMimeType,
                data: audioBase64,
              },
            },
            { text: promptText },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        },
      });

      res.json({ text: (response.text || '').trim() });
    } catch (err) {
      const info = classifyError(err);
      res.status(info.status).json({ error: info.message, code: info.code });
    }
  });

  app.post('/api/tts', async (req, res) => {
    try {
      const aiBeta = getGeminiBetaClient();
      const {
        text,
        voiceName = 'Kore',
        language = 'mirror',
        dialectTone = 'dost',
      } = req.body as {
        text: string;
        voiceName?: string;
        language?: string;
        dialectTone?: 'dost' | 'formal';
      };

      if (!text || !text.trim()) {
        res.status(400).json({ error: 'Text is required for speech synthesis.' });
        return;
      }

      const cleanText = sanitizeForVoiceTTS(text, 2200);
      if (!cleanText) {
        res.status(400).json({ error: 'Text is required for speech synthesis.' });
        return;
      }

      const allowedVoices = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];
      const chosenVoice = allowedVoices.includes(voiceName) ? voiceName : 'Kore';
      const voiceStyle =
        dialectTone === 'dost'
          ? `Warm, expressive, friendly Indian best-friend tone speaking naturally in ${language === 'mirror' ? 'the text dialect' : language} with genuine human warmth.`
          : 'Clear, natural, warm respectful assistant voice';

      const response = await withRetry(() =>
        aiBeta.models.generateContent({
          model: 'gemini-3.8-flash-lite-tts',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: cleanText,
                  speechMetadata: {
                    style: voiceStyle,
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: chosenVoice },
              },
            },
          },
        })
      );

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(500).json({ error: 'Voice synthesizer returned empty audio.' });
        return;
      }

      res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
    } catch (err) {
      const info = classifyError(err);
      res.status(info.status).json({ error: info.message, code: info.code });
    }
  });

  app.get('/api/founder/status', (req, res) => {
    const token = req.headers['x-founder-token'] as string | undefined;
    res.json({
      configured: isFounderConfigured(),
      unlocked: verifyFounderToken(token),
    });
  });

  app.post('/api/founder/setup', (req, res) => {
    const { ownerEmail = '', passkey = '' } = req.body as { ownerEmail?: string; passkey?: string };
    const result = setupFounderPasskey(ownerEmail, passkey);
    if (!result.ok) {
      res.status(403).json({ error: result.error });
      return;
    }
    res.json({ ok: true, token: result.token });
  });

  app.post('/api/founder/unlock', (req, res) => {
    const { passkey = '' } = req.body as { passkey?: string };
    const result = unlockFounderWithPasskey(passkey);
    if (!result.ok) {
      res.status(403).json({ error: result.error });
      return;
    }
    res.json({ ok: true, token: result.token });
  });

  app.post('/api/founder/change-passkey', (req, res) => {
    const token = req.headers['x-founder-token'] as string | undefined;
    if (!verifyFounderToken(token)) {
      res.status(403).json({ error: 'Only the founder can update the passkey.' });
      return;
    }
    const { currentPasskey = '', newPasskey = '' } = req.body as {
      currentPasskey?: string;
      newPasskey?: string;
    };
    const result = changeFounderPasskey(currentPasskey, newPasskey);
    if (!result.ok) {
      res.status(403).json({ error: result.error });
      return;
    }
    res.json({ ok: true, token: result.token });
  });

  app.post('/api/sync/push', async (req, res) => {
    try {
      const { syncCode, pin = '', stores = {}, deviceLabel } = (req.body || {}) as {
        syncCode?: string;
        pin?: string;
        stores?: Record<string, string>;
        deviceLabel?: string;
      };
      const result = await pushCloudVault({ syncCode, pin, stores, deviceLabel });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Cloud sync push failed.' });
    }
  });

  app.post('/api/sync/pull', async (req, res) => {
    try {
      const { syncCode = '', pin = '' } = (req.body || {}) as {
        syncCode?: string;
        pin?: string;
      };
      const result = await pullCloudVault({ syncCode, pin });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Cloud sync pull failed.' });
    }
  });

  app.get('/api/sync/meta/:syncCode', async (req, res) => {
    const meta = await getCloudVaultMeta(req.params.syncCode || '');
    res.json(meta);
  });

  app.get('/api/daily-feature/today', async (req, res) => {
    try {
      const token = req.headers['x-founder-token'] as string | undefined;
      const payload = await getDailyFeaturesPayload();
      res.json({
        ...payload,
        founderConfigured: isFounderConfigured(),
        isFounder: verifyFounderToken(token),
      });
    } catch (err) {
      res.status(500).json({ error: extractErrorMessage(err) });
    }
  });

  app.post('/api/daily-feature/synthesize', async (req, res) => {
    try {
      const token = req.headers['x-founder-token'] as string | undefined;
      if (!verifyFounderToken(token)) {
        res.status(403).json({
          error: 'Founder access required. Only the app founder can add new daily features.',
        });
        return;
      }
      const { goal } = req.body as { goal?: string };
      const feature = await synthesizeFeature(goal?.trim() || undefined, false);
      const payload = await getDailyFeaturesPayload();
      res.json({ feature, features: payload.features });
    } catch (err) {
      res.status(500).json({ error: extractErrorMessage(err) });
    }
  });

  app.delete('/api/daily-feature/:id', async (req, res) => {
    try {
      const token = req.headers['x-founder-token'] as string | undefined;
      if (!verifyFounderToken(token)) {
        res.status(403).json({
          error: 'Founder access required. Only the app founder can remove features.',
        });
        return;
      }
      const features = deleteDailyFeature(req.params.id);
      res.json({ ok: true, features });
    } catch (err) {
      res.status(500).json({ error: extractErrorMessage(err) });
    }
  });

  app.post('/api/translate', async (req, res) => {
    try {
      const ai = getGeminiClient();
      const { text, sourceLang = 'Auto-Detect', targetLang = 'English' } = req.body as {
        text: string;
        sourceLang?: string;
        targetLang?: string;
      };

      if (!text || !text.trim()) {
        res.status(400).json({ error: 'Text to translate is required.' });
        return;
      }

      const response = await fastGenerateContent(ai, {
        preferFast: true,
        contents: `Translate the following text from ${sourceLang} to ${targetLang}:\n\n"""\n${text}\n"""`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          systemInstruction:
            'You are a universal translator fluent in all world and regional Indian languages and dialects (Hindi, Hinglish, Bhojpuri, Marathi, Tamil, Punjabi, Haryanvi, Gujarati, Bengali, Maithili, Telugu, Kannada, Malayalam, Odia, English, etc.). Return accurate natural translation, detected source language, phonetic/Roman transliteration, and 2 natural alternative phrasings.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              detectedLanguage: { type: Type.STRING },
              translatedText: { type: Type.STRING },
              pronunciation: { type: Type.STRING },
              alternatives: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['detectedLanguage', 'translatedText'],
          },
        },
      });

      res.json(safeParseJson(response.text));
    } catch (err) {
      const info = classifyError(err);
      res.status(info.status).json({ error: info.message, code: info.code });
    }
  });

  app.post('/api/news', async (req, res) => {
    const { topic = 'Top World & India Headlines', language = 'mirror' } = (req.body || {}) as {
      topic?: string;
      language?: string;
    };
    const cacheKey = `${topic.trim().toLowerCase()}::${language}`;
    const cached = newsResponseCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < 3 * 60 * 1000) {
      res.json(cached.data);
      return;
    }

    try {
      const ai = getGeminiClient();
      const newsPrompt = `Give a crisp, verified live news briefing on "${topic}" as of today (${new Date().toDateString()}). Summarize the top 5 current stories with clear headlines, key facts, and why they matter.`;

      let response: any = null;
      try {
        response = await fastGenerateContent(ai, {
          preferFast: true,
          contents: newsPrompt,
          config: {
            systemInstruction: buildSystemInstruction(language, 'search'),
            tools: [{ googleSearch: {} }],
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          },
        });
      } catch {
        // Fallback to RSS + optional summarization or direct RSS
      }

      if (response?.text) {
        const grounding = extractGroundingSources(response.candidates?.[0]);
        const payload = {
          summary: response.text || '',
          webSources: grounding.webSources,
        };
        newsResponseCache.set(cacheKey, { ts: Date.now(), data: payload });
        res.json(payload);
        return;
      }

      // Live Google News India RSS zero-quota fallback (always real current headlines)
      const rssFallback = await fetchGoogleNewsRssFallback(topic);
      if (rssFallback) {
        newsResponseCache.set(cacheKey, { ts: Date.now(), data: rssFallback });
        res.json(rssFallback);
        return;
      }

      // Final toolless Gemini attempt if RSS was unreachable
      const plainResp = await fastGenerateContent(ai, {
        preferFast: true,
        contents: newsPrompt,
        config: {
          systemInstruction: buildSystemInstruction(language, 'search'),
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        },
      });
      const payload = {
        summary: plainResp.text || '',
        webSources: [] as WebSource[],
      };
      newsResponseCache.set(cacheKey, { ts: Date.now(), data: payload });
      res.json(payload);
    } catch (err) {
      const rssFallback = await fetchGoogleNewsRssFallback(topic);
      if (rssFallback) {
        res.json(rssFallback);
        return;
      }
      const info = classifyError(err);
      res.status(info.status).json({ error: info.message, code: info.code });
    }
  });

  app.post('/api/apps/maps', async (req, res) => {
    try {
      const ai = getGeminiClient();
      const { query, location, language = 'mirror' } = req.body as {
        query: string;
        location?: { latitude: number; longitude: number } | null;
        language?: string;
      };

      if (!query || !query.trim()) {
        res.status(400).json({ error: 'Place or route query is required.' });
        return;
      }

      const resolveCenter = async (): Promise<{
        latitude: number;
        longitude: number;
        label: string;
      } | null> => {
        const lowerQ = query.toLowerCase();
        if (location && lowerQ.includes('near me')) {
          return {
            latitude: location.latitude,
            longitude: location.longitude,
            label: 'Your Current Location',
          };
        }
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 3000);
          const geoRes = await fetch(
            `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
              query
            )}`,
            {
              headers: { 'User-Agent': 'INDIA-Assistant-Maps/1.0' },
              signal: controller.signal,
            }
          );
          clearTimeout(timer);
          if (geoRes.ok) {
            const arr = (await geoRes.json()) as Array<{
              lat?: string;
              lon?: string;
              display_name?: string;
            }>;
            if (Array.isArray(arr) && arr[0]?.lat && arr[0]?.lon) {
              const lat = Number(arr[0].lat);
              const lon = Number(arr[0].lon);
              if (Number.isFinite(lat) && Number.isFinite(lon)) {
                return {
                  latitude: lat,
                  longitude: lon,
                  label: arr[0].display_name?.split(',').slice(0, 2).join(',') || query,
                };
              }
            }
          }
        } catch {
          // ignore geocode timeout
        }
        if (location) {
          return {
            latitude: location.latitude,
            longitude: location.longitude,
            label: 'Your Current Location',
          };
        }
        return null;
      };

      const center = await resolveCenter();
      let response: any = null;
      try {
        response = await fastGenerateContent(ai, {
          preferFast: true,
          contents: `Provide helpful local area highlights, nearby landmarks, route tips, and practical India travel notes for: "${query}"${
            center
              ? ` (Coordinates: ${center.label} at ${center.latitude.toFixed(4)}, ${center.longitude.toFixed(4)})`
              : ''
          }.`,
          config: {
            systemInstruction: buildSystemInstruction(language, 'maps'),
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });
      } catch {
        response = null;
      }

      const mapSources = center
        ? [
            {
              title: `Open ${center.label} on OpenStreetMap`,
              uri: `https://www.openstreetmap.org/?mlat=${center.latitude}&mlon=${center.longitude}#map=15/${center.latitude}/${center.longitude}`,
            },
          ]
        : [];

      if (response) {
        res.json({
          answer: response.text || '',
          mapSources,
          center,
        });
        return;
      }

      if (center) {
        res.json({
          answer: `Pinned **${center.label}** on the INDIA interactive map (${center.latitude.toFixed(4)}, ${center.longitude.toFixed(4)}). Zoom, switch Satellite/Terrain layers, or tap **Get Route** for turn-by-turn OpenStreetMap navigation.`,
          mapSources,
          center,
        });
        return;
      }

      res.status(503).json({ error: 'Map search is temporarily busy. Please try again shortly.' });
    } catch (err) {
      const info = classifyError(err);
      res.status(info.status).json({ error: info.message, code: info.code });
    }
  });

  // Non-Google OpenStreetMap + OSRM Turn-by-Turn Routing Engine
  app.post('/api/apps/route', async (req, res) => {
    try {
      const { from, toQuery, toCoords } = req.body as {
        from?: { latitude: number; longitude: number } | null;
        toQuery?: string;
        toCoords?: { latitude: number; longitude: number } | null;
      };

      if (!from || typeof from.latitude !== 'number' || typeof from.longitude !== 'number') {
        res.status(400).json({ error: 'Starting GPS coordinates are required for routing.' });
        return;
      }

      let dest = toCoords && typeof toCoords.latitude === 'number' && typeof toCoords.longitude === 'number'
        ? { latitude: toCoords.latitude, longitude: toCoords.longitude, label: toQuery || 'Destination' }
        : null;

      if (!dest && toQuery?.trim()) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 3500);
          const geoRes = await fetch(
            `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(toQuery.trim())}`,
            {
              headers: { 'User-Agent': 'INDIA-Assistant-Maps/1.0' },
              signal: controller.signal,
            }
          );
          clearTimeout(timer);
          if (geoRes.ok) {
            const arr = (await geoRes.json()) as Array<{ lat?: string; lon?: string; display_name?: string }>;
            if (Array.isArray(arr) && arr[0]?.lat && arr[0]?.lon) {
              const lat = Number(arr[0].lat);
              const lon = Number(arr[0].lon);
              if (Number.isFinite(lat) && Number.isFinite(lon)) {
                dest = {
                  latitude: lat,
                  longitude: lon,
                  label: arr[0].display_name?.split(',').slice(0, 2).join(',') || toQuery.trim(),
                };
              }
            }
          }
        } catch {
          // ignore geocode timeout
        }
      }

      if (!dest) {
        res.status(404).json({ error: 'Destination location could not be found on OpenStreetMap.' });
        return;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${from.longitude},${from.latitude};${dest.longitude},${dest.latitude}?overview=full&geometries=geojson&steps=true`;
      const routeRes = await fetch(osrmUrl, {
        headers: { 'User-Agent': 'INDIA-Assistant-Maps/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!routeRes.ok) {
        res.status(502).json({ error: 'Routing engine temporarily unavailable.' });
        return;
      }

      const osrmData = (await routeRes.json()) as {
        code?: string;
        routes?: Array<{
          distance?: number;
          duration?: number;
          geometry?: { coordinates?: Array<[number, number]> };
          legs?: Array<{
            steps?: Array<{
              distance?: number;
              duration?: number;
              name?: string;
              maneuver?: { type?: string; modifier?: string };
            }>;
          }>;
        }>;
      };

      const route = osrmData.routes?.[0];
      if (!route) {
        res.status(404).json({ error: 'No driving route found between these points.' });
        return;
      }

      // Convert GeoJSON [lon, lat] -> Leaflet [lat, lon]
      const coordinates: Array<[number, number]> = (route.geometry?.coordinates || []).map(
        ([lon, lat]) => [lat, lon]
      );

      const rawSteps = route.legs?.[0]?.steps || [];
      const steps = rawSteps.slice(0, 24).map((st) => {
        const mType = (st.maneuver?.type || 'continue').replace(/_/g, ' ');
        const mod = st.maneuver?.modifier ? ` ${st.maneuver.modifier}` : '';
        const road = st.name ? ` onto ${st.name}` : '';
        const instruction = `${mType.charAt(0).toUpperCase() + mType.slice(1)}${mod}${road}`.trim();
        return {
          instruction,
          distanceMeters: Math.round(st.distance || 0),
          durationSeconds: Math.round(st.duration || 0),
        };
      });

      res.json({
        destination: dest,
        distanceKm: Math.round(((route.distance || 0) / 1000) * 10) / 10,
        durationMin: Math.max(1, Math.round((route.duration || 0) / 60)),
        coordinates,
        steps,
      });
    } catch (err) {
      const info = classifyError(err);
      res.status(info.status).json({ error: info.message, code: info.code });
    }
  });

  app.post('/api/apps/reverse-geocode', async (req, res) => {
    try {
      const { latitude, longitude } = req.body as { latitude?: number; longitude?: number };
      if (typeof latitude !== 'number' || typeof longitude !== 'number') {
        res.status(400).json({ error: 'Valid latitude and longitude are required.' });
        return;
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      const geoRes = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(
          latitude
        )}&lon=${encodeURIComponent(longitude)}`,
        {
          headers: { 'User-Agent': 'INDIA-Assistant-Maps/1.0' },
          signal: controller.signal,
        }
      );
      clearTimeout(timer);
      if (geoRes.ok) {
        const data = (await geoRes.json()) as { display_name?: string };
        res.json({
          address: data.display_name || `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`,
        });
        return;
      }
      res.json({ address: `${latitude.toFixed(4)}, ${longitude.toFixed(4)}` });
    } catch {
      const { latitude = 0, longitude = 0 } = (req.body || {}) as {
        latitude?: number;
        longitude?: number;
      };
      res.json({ address: `${latitude.toFixed(4)}, ${longitude.toFixed(4)}` });
    }
  });

  app.get('/api/apps/ip-location', async (req, res) => {
    try {
      const xff = String(req.headers['x-forwarded-for'] || '');
      const clientIp = xff.split(',')[0].trim();
      const isPrivate =
        !clientIp ||
        clientIp === '127.0.0.1' ||
        clientIp === '::1' ||
        clientIp.startsWith('10.') ||
        clientIp.startsWith('192.168.');

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      const targetUrl = isPrivate
        ? 'https://ipwho.is/'
        : `https://ipwho.is/${encodeURIComponent(clientIp)}`;
      const ipRes = await fetch(targetUrl, { signal: controller.signal });
      clearTimeout(timer);

      if (ipRes.ok) {
        const data = (await ipRes.json()) as {
          success?: boolean;
          latitude?: number;
          longitude?: number;
          city?: string;
          region?: string;
          country?: string;
        };
        if (
          data.success !== false &&
          typeof data.latitude === 'number' &&
          typeof data.longitude === 'number'
        ) {
          const label = [data.city, data.region, data.country].filter(Boolean).join(', ');
          res.json({
            available: true,
            latitude: data.latitude,
            longitude: data.longitude,
            label: label || 'Approximate Network Location',
          });
          return;
        }
      }
      res.json({ available: false });
    } catch {
      res.json({ available: false });
    }
  });

  app.post('/api/apps/geocode', async (req, res) => {
    try {
      const { query } = req.body as { query?: string };
      if (!query || !query.trim()) {
        res.status(400).json({ error: 'City, address, or PIN code is required.' });
        return;
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const geoRes = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
          query.trim()
        )}`,
        {
          headers: { 'User-Agent': 'INDIA-Assistant-Maps/1.0' },
          signal: controller.signal,
        }
      );
      clearTimeout(timer);
      if (geoRes.ok) {
        const arr = (await geoRes.json()) as Array<{
          lat?: string;
          lon?: string;
          display_name?: string;
        }>;
        if (Array.isArray(arr) && arr[0]?.lat && arr[0]?.lon) {
          const latitude = Number(arr[0].lat);
          const longitude = Number(arr[0].lon);
          if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
            res.json({
              latitude,
              longitude,
              label: arr[0].display_name?.split(',').slice(0, 3).join(',') || query.trim(),
            });
            return;
          }
        }
      }
      res.status(404).json({ error: 'Location not found. Try a city or landmark name.' });
    } catch {
      res.status(500).json({ error: 'Could not look up location right now.' });
    }
  });

  app.post('/api/apps/generate', async (req, res) => {
    try {
      const ai = getGeminiClient();
      const {
        appType,
        prompt,
        url,
        imageBase64,
        imageMimeType,
        language = 'mirror',
        dialectTone = 'dost',
        lensCategory = 'auto',
      } = req.body as {
        appType: 'docs' | 'sheets' | 'slides' | 'lens' | 'youtube_web' | 'calendar';
        prompt: string;
        url?: string;
        imageBase64?: string;
        imageMimeType?: string;
        language?: string;
        dialectTone?: 'dost' | 'formal';
        lensCategory?: 'auto' | 'crop' | 'medicine' | 'product' | 'homework' | 'text' | 'translate';
      };

      if (appType === 'sheets') {
        const response = await fastGenerateContent(ai, {
          preferFast: true,
          contents: `Create a structured spreadsheet dataset for: "${prompt}"`,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            systemInstruction: `${buildSystemInstruction(language, 'chat')} Return a structured table with clear column headers and realistic/accurate rows.`,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                headers: { type: Type.ARRAY, items: { type: Type.STRING } },
                rows: {
                  type: Type.ARRAY,
                  items: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
              },
              required: ['title', 'headers', 'rows'],
            },
          },
        });
        res.json(safeParseJson(response.text));
        return;
      }

      if (appType === 'slides') {
        const response = await fastGenerateContent(ai, {
          preferFast: true,
          contents: `Create a clean, modern interactive HTML presentation deck (with Next/Prev slide navigation buttons and keyboard arrows) about: "${prompt}". Make it 6 slides, high contrast, responsive for mobile and desktop, single self-contained HTML file with no external scripts.`,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            systemInstruction: buildSystemInstruction(language, 'chat'),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                html: { type: Type.STRING },
              },
              required: ['title', 'html'],
            },
          },
        });
        res.json(safeParseJson(response.text));
        return;
      }

      if (appType === 'lens') {
        if (!imageBase64 || !imageMimeType) {
          res.status(400).json({ error: 'Please attach or capture an image first.' });
          return;
        }

        const lensSpecializedGuide: Record<string, string> = {
          crop: 'FARMER CROP & SOIL DOCTOR MODE: Identify exact crop/plant species, inspect leaves/stems for diseases, fungal/bacterial blight, pests, or nutrient deficiency. Provide: (1) Identified Crop & Health Status, (2) Exact Disease/Pest Diagnosis, (3) Actionable Organic + Chemical Treatment with recommended dosage/acre, (4) Soil/irrigation care & KVK helpline 1800-180-1551 note.',
          medicine: 'INDIAN MEDICINE / DAWAI SCANNER MODE: Read the medicine strip/bottle/box carefully. Provide: (1) Brand Name & Manufacturer, (2) Active Salt / Generic Composition, (3) Primary Uses, Dosage Guidance & Side Effects/Warnings, (4) Generic salt note & clear doctor-consultation caution (do not focus on pricing).',
          product: 'INDIAN PRODUCT & QUALITY CHECK MODE: Identify product, brand, variant, weight/pack size, and visible FSSAI/ISI/quality labels. Provide key ingredients/specs check, nutrition or safety analysis, and practical usage guidance.',
          homework: 'STUDENT STUDY & HOMEWORK SOLVER MODE: Solve the visible math, science, NCERT, or exam question clearly step-by-step with final answer highlighted.',
          text: 'CLEAN OCR TEXT EXTRACTOR MODE: Extract all visible printed or handwritten text cleanly preserving layout and numbers.',
          translate: 'PHOTO & SIGNBOARD TRANSLATOR MODE: Read all text in the image and translate clearly into natural Hinglish, Hindi, and English.',
          auto: 'MULTIMODAL INDIAN VISUAL RECOGNITION MODE: Automatically detect if the photo shows an Indian Crop/Plant, Medicine Strip/Dawai, Indian Retail Product/Packet, Document, or Study Question. Always provide: (1) What is detected, (2) Full useful breakdown, (3) Practical solution, safety guidance, or next step.',
        };

        const guide = lensSpecializedGuide[lensCategory] || lensSpecializedGuide.auto;
        const shouldGroundWeb = ['auto', 'product', 'medicine', 'crop'].includes(lensCategory);
        const fullVisionPrompt = `${guide}\n\nUser request: ${
          prompt || 'Analyze this photo completely with Indian context, specifications, and practical solution.'
        }\n\nFormat cleanly in Markdown starting with a short summary table or bullet points (Identified Item, Category, Key Details / Ingredients, Best Solution / Next Step). Never mention Google, Gemini, or ChatGPT (you are INDIA Lens).`;

        let response;
        try {
          response = await fastGenerateContent(ai, {
            preferFast: true,
            contents: {
              parts: [
                { inlineData: { mimeType: imageMimeType, data: imageBase64 } },
                { text: fullVisionPrompt },
              ],
            },
            config: {
              systemInstruction: buildSystemInstruction(language, 'search', { dialectTone }),
              thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
              ...(shouldGroundWeb ? { tools: [{ googleSearch: {} }] } : {}),
            },
          });
        } catch {
          // Graceful retry without search tool if grounding fails on an inline image
          response = await fastGenerateContent(ai, {
            preferFast: true,
            contents: {
              parts: [
                { inlineData: { mimeType: imageMimeType, data: imageBase64 } },
                { text: fullVisionPrompt },
              ],
            },
            config: {
              systemInstruction: buildSystemInstruction(language, 'chat', { dialectTone }),
              thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            },
          });
        }

        const grounding = extractGroundingSources(response.candidates?.[0]);
        res.json({
          output: response.text || '',
          webSources: grounding.webSources,
        });
        return;
      }

      if (appType === 'youtube_web') {
        const target = url?.trim() || prompt;
        let response;
        try {
          response = await fastGenerateContent(ai, {
            contents: `Analyze and summarize this link/video/page in clear bullet points, key takeaways, and action items: ${target}\nAdditional request: ${prompt || 'Full summary'}`,
            config: {
              systemInstruction: buildSystemInstruction(language, 'search'),
              tools: [{ urlContext: {} }, { googleSearch: {} }],
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          });
        } catch {
          response = await fastGenerateContent(ai, {
            preferFast: true,
            contents: `Summarize key insights and structured takeaways for: ${target}\nRequest: ${prompt || 'Full summary'}`,
            config: {
              systemInstruction: buildSystemInstruction(language, 'chat'),
              thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            },
          });
        }
        const grounding = extractGroundingSources(response.candidates?.[0]);
        res.json({ output: response.text || '', webSources: grounding.webSources });
        return;
      }

      // Default: docs
      const response = await fastGenerateContent(ai, {
        preferFast: false,
        contents: `Write an editorial-grade, human-sounding, cleanly structured document for: "${prompt}". Avoid generic AI boilerplate openings or clichés; make every heading and paragraph crisp, persuasive, and immediately usable.`,
        config: {
          systemInstruction: buildSystemInstruction(language, 'chat', { isWritingTask: true }),
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
        },
      });
      res.json({ output: response.text || '' });
    } catch (err) {
      const info = classifyError(err);
      res.status(info.status).json({ error: info.message, code: info.code });
    }
  });

  function buildUniversalAdFallback(
    rawPrompt: string,
    dialect: string,
    explicitBrand?: string
  ) {
    const clean = (rawPrompt || '').trim();
    // Extract likely company/brand name from prompt
    let brandName = (explicitBrand || '').trim();
    if (!brandName && clean) {
      const quoted = clean.match(/["'“”]([^"'“”]{2,36})["'“”]/);
      const named = clean.match(
        /(?:company|brand|shop|dukaan|store|startup|app|for|ka|ki|ke)\s+(?:name\s*(?:is|:)?\s*)?([A-Z][A-Za-z0-9&.\- ]{1,30})/
      );
      const leadingCaps = clean.match(/^([A-Z][A-Za-z0-9&.\-]+(?:\s+[A-Z][A-Za-z0-9&.\-]+){0,3})/);
      if (quoted?.[1]) brandName = quoted[1].trim();
      else if (named?.[1]) brandName = named[1].trim();
      else if (leadingCaps?.[1]) brandName = leadingCaps[1].trim();
      else {
        const words = clean
          .replace(/^(make|create|bana|banao|ad|video|for|mere|meri|mera|ek)\s+/gi, '')
          .split(/\s+/)
          .slice(0, 3)
          .join(' ');
        brandName = words ? words.replace(/\b\w/g, (c) => c.toUpperCase()) : 'INDIA Partner';
      }
    }
    if (!brandName || /^(india|super\s*app)$/i.test(brandName)) {
      brandName = clean ? clean.split(/[,.\-:]/)[0].slice(0, 28).trim() || 'INDIA' : 'INDIA';
    }

    const phoneMatch = clean.match(/(?:\+91[\s-]?)?[6-9]\d{9}/);
    const offerMatch = clean.match(/(\d{1,2}%\s*(?:off|discount|chhoot)|free\s+\w+|rs\.?\s*\d+|₹\s*\d+)/i);
    const lower = clean.toLowerCase();

    let brandColorHex = '#2563EB';
    let categoryLabel = 'PREMIUM BRAND';
    let feature1Head = 'Quality Jo Dil Jeet Le';
    let feature1Sub = `${brandName} ke saath har kaam aasaan aur bharosemand`;
    let feature2Head = 'Best Price, Zero Tension';
    let feature2Sub = offerMatch ? `Special Offer: ${offerMatch[0]}` : 'Sahi daam, tez service aur 100% guarantee';
    let queries = [
      'modern office workspace business',
      'indian marketplace vibrant shop',
      'smiling customer service',
      'city skyline sunset architecture',
      'handshake partnership success',
    ];

    if (/waterproof|terrace|roof|leak|seepage|construction|cement|paint/i.test(lower)) {
      brandColorHex = '#0284C7';
      categoryLabel = 'WATERPROOFING EXPERT';
      feature1Head = 'Chhat & Deewar Leakage Se Azaadi';
      feature1Sub = 'Barish ho ya garmi — 100% waterproof suraksha';
      feature2Head = 'Strong Coating, Lambe Saal Tak Trust';
      feature2Sub = offerMatch ? `${offerMatch[0]} · Free Site Check` : 'Fast service, expert team aur pakki warranty';
      queries = [
        'flat roof concrete terrace building',
        'heavy monsoon rain water drops',
        'construction worker painting wall',
        'modern house exterior architecture',
        'happy family home interior',
      ];
    } else if (/chai|tea|cafe|food|restaurant|hotel|dhaba|pizza|biryani|sweet|bakery|khana/i.test(lower)) {
      brandColorHex = '#D97706';
      categoryLabel = 'TASTE & FRESHNESS';
      feature1Head = 'Har Sip & Bite Mein Asli Swad';
      feature1Sub = 'Taaza ingredients, desi masala aur ghar jaisa pyaar';
      feature2Head = 'Family & Doston Ke Saath Aaiye';
      feature2Sub = offerMatch ? `Aaj ka offer: ${offerMatch[0]}` : 'Tez delivery aur pocket-friendly menu';
      queries = [
        'masala chai tea cup india',
        'indian street food samosa',
        'friends cafe coffee table',
        'indian restaurant food platter',
        'warm tea cup morning light',
      ];
    } else if (/school|coaching|class|tuition|study|academy|course|exam/i.test(lower)) {
      brandColorHex = '#7C3AED';
      categoryLabel = 'FUTURE & LEARNING';
      feature1Head = 'Top Teachers, Easy Concepts';
      feature1Sub = 'Board se Sarkari Exam tak har doubt clear';
      feature2Head = 'Apne Sapno Ko Dein Nayi Udaan';
      feature2Sub = offerMatch ? `Admission Offer: ${offerMatch[0]}` : 'Daily test series, personal mentoring & notes';
      queries = [
        'students studying classroom university',
        'teacher lecture classroom whiteboard',
        'library books study desk',
        'students graduation celebration',
        'university campus building',
      ];
    } else if (/electronic|mobile|laptop|ac|shop|kirana|fashion|garment|jewel|mart|store/i.test(lower)) {
      brandColorHex = '#059669';
      categoryLabel = 'SMART SHOPPING';
      feature1Head = 'Asli Products, Dhamakedar Price';
      feature1Sub = `${brandName} par milein latest collection aur warranty`;
      feature2Head = 'Bachat Bhi, Bharosa Bhi';
      feature2Sub = offerMatch ? `Grab Now: ${offerMatch[0]}` : 'Fast billing, home delivery aur festive deals';
      queries = [
        'electronics retail store display',
        'smartphone television showroom',
        'shopping bags retail store',
        'home delivery package courier',
        'happy shopper store',
      ];
    } else if (/clinic|doctor|hospital|pharma|dawai|ayurved|health|gym|fitness/i.test(lower)) {
      brandColorHex = '#E11D48';
      categoryLabel = 'CARE & WELLNESS';
      feature1Head = 'Aapki Sehat, Humari Pehli Zimmedari';
      feature1Sub = 'Trusted care, sahi salah aur fast support';
      feature2Head = 'Fit & Healthy Zindagi Ki Shuruaat';
      feature2Sub = offerMatch ? `Special: ${offerMatch[0]}` : 'Expert guidance aur transparent pricing';
      queries = [
        'modern medical clinic doctor',
        'doctor consultation stethoscope',
        'healthy lifestyle morning yoga',
        'hospital clean corridor',
        'smiling wellness family',
      ];
    }

    const ctaText = phoneMatch
      ? `Call Now: ${phoneMatch[0]}`
      : `Visit ${brandName} Today`;

    const summarySnippet = clean
      ? clean.slice(0, 75) + (clean.length > 75 ? '...' : '')
      : `${brandName} — Trusted Excellence`;

    if (dialect === 'en') {
      return {
        brandName,
        tagline: `${brandName} · Quality You Can Trust`,
        brandColorHex,
        ctaText,
        voiceoverFull: `Meet ${brandName}! ${clean ? clean + '.' : ''} Trusted by customers for unbeatable quality, honest pricing, and fast service. ${offerMatch ? `Don't miss our ${offerMatch[0]} offer!` : ''} ${ctaText} and experience ${brandName} today!`,
        scenes: [
          { badge: categoryLabel, headline: `Welcome to ${brandName}`, subline: summarySnippet, durationSec: 4, accent: brandColorHex, visualQuery: queries[0] },
          { badge: 'WHY CHOOSE US', headline: 'Built for Quality & Speed', subline: `${brandName} delivers reliable results every single time`, durationSec: 5, accent: '#059669', visualQuery: queries[1] },
          { badge: 'SPECIAL VALUE', headline: offerMatch ? `Offer: ${offerMatch[0]}` : 'Transparent & Fair Pricing', subline: 'Zero hidden charges, 100% customer satisfaction', durationSec: 5, accent: '#D97706', visualQuery: queries[2] },
          { badge: 'CUSTOMER TRUST', headline: 'Loved Across Your City', subline: 'Fast support, genuine quality & instant booking', durationSec: 4, accent: '#7C3AED', visualQuery: queries[3] },
          { badge: 'GET IN TOUCH', headline: ctaText, subline: `${brandName} — Here to serve you better`, durationSec: 4, accent: brandColorHex, visualQuery: queries[4] },
        ],
      };
    }

    if (dialect === 'hi') {
      return {
        brandName,
        tagline: `${brandName} · भरोसे का दूसरा नाम`,
        brandColorHex,
        ctaText,
        voiceoverFull: `नमस्ते दोस्तों! पेश है ${brandName} — बेहतरीन क्वालिटी और ईमानदार सेवा का भरोसा। ${clean ? clean + '।' : ''} आज ही ${brandName} से जुड़ें और शानदार ऑफर का लाभ उठाएं। ${ctaText}!`,
        scenes: [
          { badge: categoryLabel, headline: `${brandName} में आपका स्वागत है`, subline: summarySnippet, durationSec: 4, accent: brandColorHex, visualQuery: queries[0] },
          { badge: 'हमारी खासियत', headline: feature1Head, subline: feature1Sub, durationSec: 5, accent: '#059669', visualQuery: queries[1] },
          { badge: 'स्पेशल ऑफर', headline: feature2Head, subline: feature2Sub, durationSec: 5, accent: '#D97706', visualQuery: queries[2] },
          { badge: 'ग्राहकों का भरोसा', headline: 'हर कदम पर शानदार सेवा', subline: 'तेज़ सर्विस, असली क्वालिटी और पूरा भरोसा', durationSec: 4, accent: '#7C3AED', visualQuery: queries[3] },
          { badge: 'आज ही संपर्क करें', headline: ctaText, subline: `${brandName} — आपकी सेवा में हमेशा तैयार`, durationSec: 4, accent: brandColorHex, visualQuery: queries[4] },
        ],
      };
    }

    return {
      brandName,
      tagline: `${brandName} · Asli Quality, Pakka Bharosa`,
      brandColorHex,
      ctaText,
      voiceoverFull: `Namaste dosto! Pesh hai ${brandName}! ${clean ? clean + '.' : ''} Agar aap chahte hain best quality, sahi daam aur super-fast service, toh ${brandName} hai aapki sabse sahi pasand. ${offerMatch ? `Abhi chal raha hai ${offerMatch[0]} special offer!` : ''} Der mat kariye — ${ctaText}!`,
      scenes: [
        { badge: categoryLabel, headline: `Pesh Hai ${brandName}!`, subline: summarySnippet, durationSec: 4, accent: brandColorHex, visualQuery: queries[0] },
        { badge: 'KYUN CHUNEIN HUMEIN', headline: feature1Head, subline: feature1Sub, durationSec: 5, accent: '#059669', visualQuery: queries[1] },
        { badge: 'BEST DEAL & VALUE', headline: feature2Head, subline: feature2Sub, durationSec: 5, accent: '#D97706', visualQuery: queries[2] },
        { badge: 'DESI BHAROSA', headline: 'Hazaar-on Khush Customers Ki Pasand', subline: `${brandName} deta hai tezi aur imaandari ki guarantee`, durationSec: 4, accent: '#7C3AED', visualQuery: queries[3] },
        { badge: 'ABHI SAMPARK KAREIN', headline: ctaText, subline: `${brandName} ke saath shuru karein aaj hi!`, durationSec: 4, accent: brandColorHex, visualQuery: queries[4] },
      ],
    };
  }

  app.post('/api/ad/script', async (req, res) => {
    const {
      dialect = 'hinglish',
      customHook = '',
      companyPrompt = '',
      brandName = '',
    } = req.body as {
      dialect?: string;
      customHook?: string;
      companyPrompt?: string;
      brandName?: string;
    };

    const userBrief = (companyPrompt || customHook || '').trim();
    const isCustomCompany = userBrief.length > 0 || brandName.trim().length > 0;

    try {
      const ai = getGeminiClient();
      const promptText = isCustomCompany
        ? `Create a high-converting 5-scene commercial video ad (20-25 seconds total) for the company/business/product described by the user:
User Brief: "${userBrief}"
${brandName ? `Explicit Brand Name: "${brandName}"` : ''}
Language/dialect: ${dialect}.
Extract or craft:
- brandName: clean company/brand name (e.g. from the brief)
- tagline: short 4-7 word brand tagline
- brandColorHex: fitting hex accent color like "#2563EB", "#0284C7", "#D97706", "#059669", or "#E11D48"
- ctaText: punchy 3-6 word CTA (include phone/website if user mentioned one)
- voiceoverFull: energetic 45-65 word spoken commercial voiceover in ${dialect}
- scenes: exactly 5 scenes with badge (2-4 words UPPERCASE), headline (3-6 words), subline (6-11 words), durationSec (4-5), accent (hex), visualQuery (2-4 clear English real-world photography keywords matching exactly what is shown in that scene so we can fetch realistic photo visuals, e.g. "concrete terrace roof construction" or "masala chai cup").`
        : `Create a punchy 5-scene video ad script (around 22-26 seconds total) promoting the INDIA Super-App ("Intelligent Network Digital Indian Assistance"). Highlight: (1) LPG & IRCTC Rail Assistant, (2) 2G/3G & Zero-Internet Offline Mode, (3) Regional Dialect Voice-to-Voice & 3D Space experience. Language/dialect: ${dialect}. Provide a 2-4 word English photographic visualQuery per scene.`;

      const response = await fastGenerateContent(ai, {
        preferFast: true,
        contents: promptText,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          systemInstruction: buildSystemInstruction(dialect, 'chat', { dialectTone: 'dost' }),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              brandName: { type: Type.STRING },
              tagline: { type: Type.STRING },
              brandColorHex: { type: Type.STRING },
              ctaText: { type: Type.STRING },
              voiceoverFull: { type: Type.STRING },
              scenes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    badge: { type: Type.STRING },
                    headline: { type: Type.STRING },
                    subline: { type: Type.STRING },
                    durationSec: { type: Type.NUMBER },
                    accent: { type: Type.STRING },
                    visualQuery: { type: Type.STRING },
                  },
                  required: ['badge', 'headline', 'subline', 'durationSec', 'visualQuery'],
                },
              },
            },
            required: ['brandName', 'tagline', 'ctaText', 'voiceoverFull', 'scenes'],
          },
        },
      });
      const parsed = safeParseJson(response.text);
      res.json(parsed);
    } catch {
      res.json(buildUniversalAdFallback(userBrief, dialect, brandName));
    }
  });

  async function downloadVerifiedImageDataUrl(imgUrl: string): Promise<string | null> {
    try {
      const imgRes = await fetch(imgUrl, {
        headers: { 'User-Agent': 'INDIA-SuperApp/2.0 (https://india.assistant)' },
        signal: AbortSignal.timeout(6500),
      });
      if (!imgRes.ok) return null;
      const contentType = (imgRes.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
      if (!contentType.startsWith('image/') || contentType.includes('svg')) return null;
      const buf = Buffer.from(await imgRes.arrayBuffer());
      if (buf.length < 14_000 || buf.length > 2_500_000) return null;
      return `data:${contentType};base64,${buf.toString('base64')}`;
    } catch {
      return null;
    }
  }

  interface RankedImageCandidate {
    url: string;
    score: number;
  }

  function scoreImageCandidate(
    title: string,
    width: number,
    height: number,
    queryTerms: string[],
    targetAspect?: '1:1' | '16:9' | '9:16'
  ): number {
    let score = 0;
    const lower = title.toLowerCase();
    for (const term of queryTerms) {
      if (term.length >= 3 && lower.includes(term)) score += 18;
    }
    if (width >= 1200 && height >= 700) score += 12;
    else if (width >= 800 && height >= 500) score += 6;

    const ratio = width / Math.max(1, height);
    if (targetAspect === '16:9') {
      score += ratio >= 1.25 ? 16 : ratio >= 0.95 ? 4 : -14;
    } else if (targetAspect === '9:16') {
      score += ratio <= 0.85 ? 16 : ratio <= 1.05 ? 4 : -14;
    } else {
      score += ratio >= 0.75 && ratio <= 1.45 ? 12 : 2;
    }
    return score;
  }

  async function searchOpenverseImages(
    q: string,
    queryTerms: string[] = [],
    targetAspect?: '1:1' | '16:9' | '9:16'
  ): Promise<RankedImageCandidate[]> {
    try {
      const apiUrl = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(
        q
      )}&page_size=14&mature=false`;
      const resp = await fetch(apiUrl, {
        headers: { 'User-Agent': 'INDIA-SuperApp/2.0', Accept: 'application/json' },
        signal: AbortSignal.timeout(4800),
      });
      if (!resp.ok) return [];
      const data = (await resp.json()) as {
        results?: Array<{
          url?: string;
          thumbnail?: string;
          width?: number;
          height?: number;
          title?: string;
          filetype?: string;
        }>;
      };
      const out: RankedImageCandidate[] = [];
      for (const item of data.results || []) {
        const title = (item.title || '').toLowerCase();
        if (/logo|icon|map|flag|diagram|coat|seal|svg|symbol|chart|emblem|stamp|screenshot|text|document|newspaper|poster|scan/.test(title)) {
          continue;
        }
        const w = item.width || 900;
        const h = item.height || 650;
        if (w < 680 || h < 420) continue;
        const candidate = item.url || item.thumbnail;
        if (candidate && /^https?:\/\//i.test(candidate)) {
          out.push({
            url: candidate,
            score: scoreImageCandidate(title, w, h, queryTerms, targetAspect),
          });
        }
      }
      return out;
    } catch {
      return [];
    }
  }

  async function searchNasaImages(q: string): Promise<RankedImageCandidate[]> {
    if (!/\b(space|planet|mars|moon|star|stars|galaxy|nebula|astronaut|rocket|cosmos|earth|sun|solar|universe|jupiter|saturn)\b/i.test(q)) {
      return [];
    }
    try {
      const apiUrl = `https://images-api.nasa.gov/search?q=${encodeURIComponent(
        q
      )}&media_type=image&page_size=8`;
      const resp = await fetch(apiUrl, { signal: AbortSignal.timeout(4500) });
      if (!resp.ok) return [];
      const data = (await resp.json()) as {
        collection?: {
          items?: Array<{
            links?: Array<{ href?: string; render?: string }>;
          }>;
        };
      };
      const urls: RankedImageCandidate[] = [];
      for (const item of data.collection?.items || []) {
        const link = item.links?.find((l) => l.render === 'image' && l.href);
        if (link?.href) urls.push({ url: link.href, score: 28 });
      }
      return urls;
    } catch {
      return [];
    }
  }

  async function searchWikimediaCandidates(
    q: string,
    queryTerms: string[] = [],
    targetAspect?: '1:1' | '16:9' | '9:16'
  ): Promise<RankedImageCandidate[]> {
    try {
      const apiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
        `${q} filetype:bitmap`
      )}&gsrnamespace=6&gsrlimit=12&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=1600&format=json`;
      const resp = await fetch(apiUrl, {
        headers: { 'User-Agent': 'INDIA-SuperApp/2.0' },
        signal: AbortSignal.timeout(4800),
      });
      if (!resp.ok) return [];
      const data = (await resp.json()) as {
        query?: {
          pages?: Record<
            string,
            {
              title?: string;
              imageinfo?: Array<{
                thumburl?: string;
                url?: string;
                mime?: string;
                width?: number;
                height?: number;
              }>;
            }
          >;
        };
      };
      const pages = Object.values(data.query?.pages || {});
      const out: RankedImageCandidate[] = [];
      for (const page of pages) {
        const title = (page.title || '').toLowerCase();
        if (/logo|icon|map|flag|diagram|coat|seal|svg|symbol|chart|emblem|stamp|scan|page|signature|certificate|letter|book|plaque/.test(title)) {
          continue;
        }
        const info = page.imageinfo?.[0];
        if (!info) continue;
        if (!/^image\/(jpeg|jpg|png|webp)$/i.test(info.mime || '')) continue;
        const w = info.width || 0;
        const h = info.height || 0;
        if (w < 680 || h < 420) continue;
        const candidateUrl = info.thumburl || info.url;
        if (candidateUrl) {
          out.push({
            url: candidateUrl,
            score: scoreImageCandidate(title, w, h, queryTerms, targetAspect),
          });
        }
      }
      return out;
    } catch {
      return [];
    }
  }

  function dataUrlFingerprint(dataUrl: string): string {
    return `${dataUrl.length}:${dataUrl.slice(0, 140)}:${dataUrl.slice(-48)}`;
  }

  async function fetchMultiSourcePhotoDataUrls(
    query: string,
    maxPhotos = 1,
    excludeFingerprints?: Set<string>,
    targetAspect?: '1:1' | '16:9' | '9:16'
  ): Promise<string[]> {
    const cleanQuery = query.replace(/[^\w\s-]/g, ' ').trim();
    if (!cleanQuery) return [];
    const queryTerms = cleanQuery.toLowerCase().split(/\s+/).filter(Boolean);

    const [nasaCands, openverseCands, wikiCands] = await Promise.all([
      searchNasaImages(cleanQuery),
      searchOpenverseImages(cleanQuery, queryTerms, targetAspect),
      searchWikimediaCandidates(cleanQuery, queryTerms, targetAspect),
    ]);

    const candMap = new Map<string, number>();
    for (const c of [...nasaCands, ...openverseCands, ...wikiCands]) {
      const prev = candMap.get(c.url) ?? -999;
      if (c.score > prev) candMap.set(c.url, c.score);
    }

    if (candMap.size < maxPhotos) {
      const shortened = queryTerms.slice(0, 2).join(' ');
      if (shortened && shortened !== cleanQuery) {
        const [ov2, wk2] = await Promise.all([
          searchOpenverseImages(shortened, queryTerms, targetAspect),
          searchWikimediaCandidates(shortened, queryTerms, targetAspect),
        ]);
        for (const c of [...ov2, ...wk2]) {
          const prev = candMap.get(c.url) ?? -999;
          if (c.score > prev) candMap.set(c.url, c.score);
        }
      }
    }

    const sortedUrls = Array.from(candMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map((entry) => entry[0]);

    const results: string[] = [];
    for (const url of sortedUrls.slice(0, Math.max(6, maxPhotos * 4))) {
      const dataUrl = await downloadVerifiedImageDataUrl(url);
      if (dataUrl) {
        const fp = dataUrlFingerprint(dataUrl);
        if (excludeFingerprints?.has(fp)) continue;
        excludeFingerprints?.add(fp);
        results.push(dataUrl);
        if (results.length >= maxPhotos) break;
      }
    }
    return results;
  }

  async function fetchRealisticScenePhotoDataUrl(
    query: string,
    excludeFingerprints?: Set<string>,
    targetAspect?: '1:1' | '16:9' | '9:16'
  ): Promise<string | null> {
    const list = await fetchMultiSourcePhotoDataUrls(query, 1, excludeFingerprints, targetAspect);
    return list[0] || null;
  }

  app.post('/api/ad/scene-photos', async (req, res) => {
    const { queries = [] } = (req.body || {}) as { queries?: string[] };
    const safeQueries = Array.isArray(queries)
      ? queries.slice(0, 5).map((q) => String(q || '').trim())
      : [];

    if (safeQueries.length === 0) {
      res.json({ photos: [] });
      return;
    }

    const settled = await Promise.allSettled(
      safeQueries.map((q) => fetchRealisticScenePhotoDataUrl(q))
    );
    const photos = settled.map((r) => (r.status === 'fulfilled' ? r.value : null));
    res.json({ photos });
  });

  function sanitizeSvgMarkup(rawSvg: string, fallbackAccent = '#38BDF8', fallbackTitle = 'INDIA AI'): string {
    const trimmed = (rawSvg || '').trim();
    const match = trimmed.match(/<svg[\s\S]*<\/svg>/i);
    if (!match || match[0].length < 180) {
      const safeTitle = fallbackTitle.replace(/[<>&"']/g, '').slice(0, 32);
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0.4" y2="1">
      <stop offset="0%" stop-color="#050816"/>
      <stop offset="50%" stop-color="#0F172A"/>
      <stop offset="100%" stop-color="${fallbackAccent}"/>
    </linearGradient>
    <radialGradient id="orb" cx="50%" cy="38%" r="42%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.95"/>
      <stop offset="30%" stop-color="${fallbackAccent}" stop-opacity="0.72"/>
      <stop offset="100%" stop-color="#050816" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="horizonGlow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${fallbackAccent}" stop-opacity="0.42"/>
      <stop offset="100%" stop-color="#020617" stop-opacity="0.98"/>
    </linearGradient>
  </defs>
  <rect width="1024" height="1024" fill="url(#sky)"/>
  <circle cx="512" cy="390" r="390" fill="url(#orb)"/>
  <circle cx="512" cy="390" r="110" fill="#FFFFFF" opacity="0.24"/>
  <g fill="#FFFFFF" opacity="0.7">
    <circle cx="140" cy="150" r="3"/><circle cx="290" cy="110" r="2"/><circle cx="720" cy="130" r="3"/>
    <circle cx="860" cy="210" r="2.5"/><circle cx="195" cy="280" r="2"/><circle cx="820" cy="340" r="2"/>
  </g>
  <path d="M0 680 Q180 560 390 650 T780 610 T1024 670 L1024 1024 L0 1024 Z" fill="#0B1325" opacity="0.88"/>
  <path d="M0 755 Q260 640 530 740 T1024 705 L1024 1024 L0 1024 Z" fill="url(#horizonGlow)"/>
  <path d="M0 845 Q310 780 620 840 T1024 810 L1024 1024 L0 1024 Z" fill="#030712"/>
  <text x="512" y="948" text-anchor="middle" fill="#E2E8F0" font-size="30" font-family="sans-serif" font-weight="700" letter-spacing="2">${safeTitle}</text>
</svg>`;
    }
    return match[0]
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
      .replace(/\son\w+\s*=\s*(['"])[\s\S]*?\1/gi, '')
      .replace(/javascript:/gi, '');
  }

  function buildDetailedFallbackSvg(
    viewBox: string,
    accent: string,
    title: string,
    atmosphere = 'bokeh'
  ): string {
    const parts = viewBox.split(/\s+/).map(Number);
    const W = parts[2] || 1024;
    const H = parts[3] || 1024;
    const safeTitle = title.replace(/[<>&"']/g, '').slice(0, 36);
    const horizon = Math.round(H * 0.68);
    const stars =
      atmosphere === 'stars' || atmosphere === 'embers'
        ? Array.from({ length: 18 }, (_, i) => {
            const x = Math.round(((i * 197 + 43) % 92) * (W / 100));
            const y = Math.round(((i * 131 + 29) % 58) * (H / 100));
            const r = (i % 3) + 1.5;
            return `<circle cx="${x}" cy="${y}" r="${r}" fill="${atmosphere === 'embers' ? accent : '#FFFFFF'}" opacity="${0.45 + (i % 4) * 0.14}"/>`;
          }).join('')
        : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0.25" y2="1">
      <stop offset="0%" stop-color="#030712"/>
      <stop offset="48%" stop-color="#0F172A"/>
      <stop offset="100%" stop-color="${accent}"/>
    </linearGradient>
    <radialGradient id="orb" cx="50%" cy="38%" r="44%">
      <stop offset="0%" stop-color="#FFFBEB" stop-opacity="0.95"/>
      <stop offset="28%" stop-color="${accent}" stop-opacity="0.65"/>
      <stop offset="100%" stop-color="#030712" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="horizonGlow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#020617" stop-opacity="0.98"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#sky)"/>
  <circle cx="${Math.round(W * 0.5)}" cy="${Math.round(H * 0.36)}" r="${Math.round(Math.min(W, H) * 0.42)}" fill="url(#orb)"/>
  ${stars}
  <path d="M0 ${horizon} Q${Math.round(W * 0.2)} ${horizon - Math.round(H * 0.14)} ${Math.round(W * 0.42)} ${horizon - Math.round(H * 0.04)} T${Math.round(W * 0.8)} ${horizon - Math.round(H * 0.09)} T${W} ${horizon} L${W} ${H} L0 ${H} Z" fill="#0B1325" opacity="0.9"/>
  <path d="M0 ${horizon + Math.round(H * 0.06)} Q${Math.round(W * 0.3)} ${horizon - Math.round(H * 0.05)} ${Math.round(W * 0.55)} ${horizon + Math.round(H * 0.04)} T${W} ${horizon + Math.round(H * 0.02)} L${W} ${H} L0 ${H} Z" fill="url(#horizonGlow)"/>
  <path d="M0 ${horizon + Math.round(H * 0.16)} Q${Math.round(W * 0.35)} ${horizon + Math.round(H * 0.1)} ${Math.round(W * 0.68)} ${horizon + Math.round(H * 0.17)} T${W} ${horizon + Math.round(H * 0.13)} L${W} ${H} L0 ${H} Z" fill="#020617"/>
  ${safeTitle ? `<text x="${Math.round(W / 2)}" y="${Math.round(H * 0.93)}" text-anchor="middle" fill="#E2E8F0" font-size="${Math.round(Math.min(W, H) * 0.028)}" font-family="sans-serif" font-weight="700" letter-spacing="1.5">${safeTitle}</text>` : ''}
</svg>`;
  }

  app.post('/api/media/text-to-photo', async (req, res) => {
    const {
      prompt = '',
      style = 'realistic',
      aspectRatio = '1:1',
      remixInstruction = '',
    } = (req.body || {}) as {
      prompt?: string;
      style?: 'realistic' | 'art' | 'poster' | 'space' | 'sketch';
      aspectRatio?: '1:1' | '16:9' | '9:16';
      remixInstruction?: string;
    };

    const cleanPrompt = prompt.trim();
    const cleanRemix = remixInstruction.trim();
    if (!cleanPrompt) {
      res.status(400).json({ error: 'Please write a text description to create your photo.' });
      return;
    }

    const fullVisualSpec = cleanRemix ? `${cleanPrompt}. Photo edit/remix instruction: ${cleanRemix}` : cleanPrompt;
    const viewBox =
      aspectRatio === '16:9'
        ? '0 0 1280 720'
        : aspectRatio === '9:16'
        ? '0 0 720 1280'
        : '0 0 1024 1024';

    const buildFallbackPhotoSpec = () => {
      const stopWords = new Set([
        'ka', 'ki', 'ke', 'ko', 'se', 'me', 'mei', 'mein', 'par', 'pe', 'ek', 'aur', 'bhi',
        'hd', 'photo', 'image', 'pic', 'picture', 'banao', 'banaye', 'bana', 'wala', 'chahiye',
        'please', 'create', 'make', 'generate', 'draw', 'render', 'a', 'an', 'the', 'for', 'of',
        'with', 'in', 'on', 'to', 'and', '4k', '8k',
      ]);
      const tokens = fullVisualSpec
        .replace(/[^\x20-\x7E]/g, ' ')
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length >= 2 && !stopWords.has(w));
      const core = (tokens.slice(0, 4).join(' ') || 'scenic twilight').slice(0, 46);
      const pretty = core.replace(/\b\w/g, (c) => c.toUpperCase());
      const lower = fullVisualSpec.toLowerCase();
      const biome = /space|galaxy|astronaut|planet|moon|nebula|cosmos|star/.test(lower)
        ? 'space'
        : /mountain|himalaya|peak|snow|hill|alps|pahad/.test(lower)
        ? 'mountain'
        : /taj|temple|fort|palace|heritage|jaipur|varanasi|mandir|ghat/.test(lower)
        ? 'heritage'
        : /ocean|sea|beach|lake|river|waterfall|water/.test(lower)
        ? 'ocean'
        : /city|mumbai|delhi|cyber|neon|skyline|street/.test(lower)
        ? 'cityscape'
        : /forest|jungle|tree|garden|green/.test(lower)
        ? 'forest'
        : 'studio';
      const timeOfDay = /night|raat|neon|moon|galaxy|space|stars/.test(lower)
        ? 'neon_night'
        : /sunrise|subah|dawn|morning/.test(lower)
        ? 'sunrise'
        : /sunset|shaam|golden|evening|diwali/.test(lower)
        ? 'golden_hour'
        : 'twilight';
      const atmosphere = /rain|baarish|monsoon/.test(lower)
        ? 'rain'
        : /snow|barf|winter/.test(lower)
        ? 'snow'
        : /space|stars|galaxy|night/.test(lower)
        ? 'stars'
        : /diwali|diya|fire|lamp|lantern|ember/.test(lower)
        ? 'embers'
        : 'bokeh';
      const accentColor =
        timeOfDay === 'golden_hour' || atmosphere === 'embers'
          ? '#F59E0B'
          : biome === 'forest'
          ? '#10B981'
          : '#38BDF8';
      return {
        title: pretty.slice(0, 42) || 'INDIA Visual Frame',
        caption: `Cinematic ${style} view of ${pretty || cleanPrompt} with natural depth and lighting.`,
        enhancedPrompt: `${fullVisualSpec}, 35mm cinematic lens, shallow depth of field, atmospheric rim lighting`,
        accentColor,
        renderModeHint: style === 'art' || style === 'sketch' ? 'art' : 'photo',
        sceneSpec: {
          biome,
          timeOfDay,
          atmosphere,
          primaryColor: '#050C24',
          secondaryColor: timeOfDay === 'golden_hour' ? '#D97706' : '#1D4ED8',
          accentColor,
          heroSubject:
            biome === 'heritage'
              ? 'monument'
              : biome === 'cityscape'
              ? 'skyline'
              : biome === 'space'
              ? 'astronaut'
              : biome === 'mountain'
              ? 'peak'
              : 'abstract',
          waterReflection: biome === 'ocean' || biome === 'heritage',
        },
        photoQueries: [
          `${core} photography`,
          `${core} landscape`,
          `${core}`,
          `${biome} dramatic light`,
        ],
      };
    };

    try {
      let parsed: {
        title?: string;
        caption?: string;
        enhancedPrompt?: string;
        accentColor?: string;
        renderModeHint?: string;
        sceneSpec?: Record<string, any>;
        photoQueries?: string[];
      } = {};

      try {
        const ai = getGeminiClient();
        const response = await fastGenerateContent(ai, {
          preferFast: true,
          contents: `You are an elite Master Cinematographer & Art Director.
User visual prompt: "${fullVisualSpec}".
Requested Style: "${style}". Aspect Ratio: "${aspectRatio}".
Return compact JSON with:
1. "title": punchy 3-6 word title matching the user's language.
2. "caption": vivid 8-14 word cinema caption describing lighting, subject, and atmosphere.
3. "enhancedPrompt": camera lens, lighting, depth-of-field, and composition spec matching "${fullVisualSpec}".
4. "accentColor": hex color fitting mood (e.g. "#38BDF8", "#F59E0B", "#10B981", "#F43F5E").
5. "renderModeHint": "art" if surreal/sci-fi/illustration OR style is art/sketch; "photo" for real-world scenes.
6. "sceneSpec": object with "biome" ("mountain"|"cityscape"|"heritage"|"ocean"|"space"|"forest"|"desert"|"studio"), "timeOfDay" ("sunrise"|"daylight"|"golden_hour"|"twilight"|"neon_night"), "atmosphere" ("clear"|"mist"|"rain"|"stars"|"embers"|"snow"|"bokeh"), "primaryColor", "secondaryColor", "accentColor", "heroSubject" ("monument"|"skyline"|"astronaut"|"vehicle"|"peak"|"lanterns"|"waterfall"|"abstract"), "waterReflection" (boolean).
7. "photoQueries": array of 3 concise concrete English photographic search phrases (2-4 words each; NO logo/icon/diagram words) tailored to "${fullVisualSpec}".`,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                caption: { type: Type.STRING },
                enhancedPrompt: { type: Type.STRING },
                accentColor: { type: Type.STRING },
                renderModeHint: { type: Type.STRING },
                sceneSpec: {
                  type: Type.OBJECT,
                  properties: {
                    biome: { type: Type.STRING },
                    timeOfDay: { type: Type.STRING },
                    atmosphere: { type: Type.STRING },
                    primaryColor: { type: Type.STRING },
                    secondaryColor: { type: Type.STRING },
                    accentColor: { type: Type.STRING },
                    heroSubject: { type: Type.STRING },
                    waterReflection: { type: Type.BOOLEAN },
                  },
                  required: ['biome', 'timeOfDay', 'atmosphere', 'primaryColor', 'secondaryColor', 'accentColor', 'heroSubject', 'waterReflection'],
                },
                photoQueries: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: ['title', 'caption', 'enhancedPrompt', 'accentColor', 'renderModeHint', 'sceneSpec', 'photoQueries'],
            },
          },
        });
        parsed = safeParseJson(response.text, {});
      } catch {
        parsed = {};
      }

      const fallbackSpec = buildFallbackPhotoSpec();
      const mergedTitle = parsed.title || fallbackSpec.title;
      const mergedCaption = parsed.caption || fallbackSpec.caption;
      const mergedEnhanced = parsed.enhancedPrompt || fallbackSpec.enhancedPrompt;
      const mergedSceneSpec = parsed.sceneSpec || fallbackSpec.sceneSpec;
      const queries = Array.isArray(parsed.photoQueries) && parsed.photoQueries.length > 0
        ? parsed.photoQueries.slice(0, 4).map((q) => String(q || '').trim()).filter(Boolean)
        : fallbackSpec.photoQueries;

      const seenFp = new Set<string>();
      const candidateSet: string[] = [];
      const settledBatches = await Promise.allSettled(
        queries.slice(0, 3).map((q) => fetchMultiSourcePhotoDataUrls(q, 2, seenFp, aspectRatio))
      );
      for (const batch of settledBatches) {
        if (batch.status === 'fulfilled') {
          for (const url of batch.value) {
            candidateSet.push(url);
            if (candidateSet.length >= 4) break;
          }
        }
        if (candidateSet.length >= 4) break;
      }
      if (candidateSet.length === 0 && queries[3]) {
        const extra = await fetchMultiSourcePhotoDataUrls(queries[3], 2, seenFp, aspectRatio);
        candidateSet.push(...extra);
      }

      const safeAccent = /^#[0-9a-fA-F]{6}$/.test(parsed.accentColor || '')
        ? parsed.accentColor!
        : fallbackSpec.accentColor;

      const finalSvg = buildDetailedFallbackSvg(
        viewBox,
        safeAccent,
        mergedTitle,
        mergedSceneSpec?.atmosphere
      );

      res.json({
        title: mergedTitle,
        caption: mergedCaption,
        enhancedPrompt: mergedEnhanced,
        accentColor: safeAccent,
        renderModeHint:
          parsed.renderModeHint === 'art' || style === 'art' || style === 'sketch'
            ? 'art'
            : 'photo',
        sceneSpec: mergedSceneSpec,
        photoQueries: queries,
        realPhotoDataUrl: candidateSet[0] || null,
        photoCandidates: candidateSet,
        artworkSvg: finalSvg,
      });
    } catch (err) {
      const info = classifyError(err);
      res.status(info.status).json({ error: info.message, code: info.code });
    }
  });

  async function generateServerTtsBase64(
    text: string,
    voiceName = 'Kore',
    language = 'hinglish'
  ): Promise<string | null> {
    if (!text || !text.trim()) return null;
    try {
      const aiBeta = getGeminiBetaClient();
      const allowedVoices = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];
      const chosenVoice = allowedVoices.includes(voiceName) ? voiceName : 'Kore';
      const cleanText = text.replace(/[#*_`>|]/g, '').slice(0, 900);
      const voiceStyle = `Warm, expressive, cinematic Indian storyteller tone speaking naturally in ${language}.`;

      const response = await Promise.race([
        aiBeta.models.generateContent({
          model: 'gemini-3.8-flash-lite-tts',
          contents: [
            {
              role: 'user',
              parts: [{ text: cleanText, speechMetadata: { style: voiceStyle } }],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName: chosenVoice } },
            },
          },
        }),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 6000)),
      ]);

      return response?.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data || null;
    } catch {
      return null;
    }
  }

  app.get('/api/media/video-file/:filename', (req, res) => {
    const filePath = getSafeMp4Path(req.params.filename || '');
    if (!filePath) {
      res.status(404).json({ error: 'Video file expired or not found.' });
      return;
    }
    const stat = fs.statSync(filePath);
    const total = stat.size;
    const isDownload = req.query.download === '1';

    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=1800');
    if (isDownload) {
      res.setHeader('Content-Disposition', `attachment; filename="india-video-${Date.now()}.mp4"`);
    }

    const range = req.headers.range;
    if (range) {
      const match = range.match(/bytes=(\d+)-(\d*)/);
      if (match) {
        const start = Math.min(Number(match[1]), total - 1);
        const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
        res.setHeader('Content-Length', String(end - start + 1));
        fs.createReadStream(filePath, { start, end }).pipe(res);
        return;
      }
    }

    res.setHeader('Content-Length', String(total));
    fs.createReadStream(filePath).pipe(res);
  });

  app.post('/api/media/render-mp4', async (req, res) => {
    const {
      title = 'INDIA AI Video',
      aspectRatio = '16:9',
      scenes = [],
      voiceoverText = '',
      voiceName = 'Kore',
      language = 'hinglish',
      grade = 'cinema_teal',
      transitionMode = 'auto',
      musicMood = 'uplift',
      includeVoiceover = true,
      includeSubtitles = true,
    } = (req.body || {}) as {
      title?: string;
      aspectRatio?: '16:9' | '9:16' | '1:1';
      scenes?: Array<{
        caption: string;
        durationSec: number;
        visualQuery?: string;
        cameraMotion?: string;
        accent?: string;
        photoDataUrl?: string | null;
        fallbackSvg?: string;
      }>;
      voiceoverText?: string;
      voiceName?: string;
      language?: string;
      grade?: string;
      transitionMode?: string;
      musicMood?: string;
      includeVoiceover?: boolean;
      includeSubtitles?: boolean;
    };

    if (!Array.isArray(scenes) || scenes.length === 0) {
      res.status(400).json({ error: 'Scenes are required to render an MP4 video file.' });
      return;
    }

    try {
      const requestedTarget = Number(
        scenes.reduce((sum, s) => sum + Math.max(2, Number(s.durationSec) || 3), 0).toFixed(0)
      );
      const ttsBase64 =
        includeVoiceover && voiceoverText.trim()
          ? await generateServerTtsBase64(voiceoverText, voiceName, language)
          : null;

      const rendered = await renderScenesToMp4({
        title,
        aspectRatio,
        scenes,
        targetDurationSec: requestedTarget,
        grade,
        transitionMode,
        musicMood,
        includeSubtitles,
        voiceoverWavBase64: ttsBase64,
      });

      if (!rendered) {
        res.status(500).json({ error: 'Server MP4 encoder unavailable right now.' });
        return;
      }

      res.json({
        mp4Url: rendered.mp4Url,
        sizeBytes: rendered.sizeBytes,
        durationSec: rendered.durationSec,
        mimeType: 'video/mp4',
      });
    } catch (err) {
      const info = classifyError(err);
      res.status(info.status).json({ error: info.message });
    }
  });

  app.post('/api/media/video-director', async (req, res) => {
    const {
      idea = '',
      prompt = '',
      sceneCountHint,
      aspectRatio = '16:9',
    } = (req.body || {}) as {
      idea?: string;
      prompt?: string;
      sceneCountHint?: number;
      aspectRatio?: string;
    };
    const userIdea = String(idea || prompt || '').trim();
    if (!userIdea) {
      res.status(400).json({ error: 'Please enter a video idea in Hindi, Hinglish, or English.' });
      return;
    }
    try {
      let ai = null;
      try {
        ai = getGeminiClient();
      } catch {
        ai = null;
      }
      const blueprint = await generateVeoDirectorBlueprint(ai, userIdea, {
        sceneCountHint: Number(sceneCountHint) || undefined,
        aspectRatio,
      });
      res.json(blueprint);
    } catch (err) {
      const info = classifyError(err);
      res.status(info.status).json({ error: info.message, code: info.code });
    }
  });

  app.post('/api/media/text-to-video', async (req, res) => {
    const {
      prompt = '',
      durationSec = 12,
      aspectRatio = '16:9',
      language = 'hinglish',
      voiceName = 'Kore',
      grade,
      transitionMode = 'auto',
      musicMood,
      includeVoiceover = true,
      includeSubtitles = true,
      renderMp4 = true,
    } = (req.body || {}) as {
      prompt?: string;
      durationSec?: number;
      aspectRatio?: '16:9' | '9:16' | '1:1';
      language?: string;
      voiceName?: string;
      grade?: string;
      transitionMode?: string;
      musicMood?: string;
      includeVoiceover?: boolean;
      includeSubtitles?: boolean;
      renderMp4?: boolean;
    };

    const cleanPrompt = prompt.trim();
    if (!cleanPrompt) {
      res.status(400).json({ error: 'Please write a text description to create your video.' });
      return;
    }

    const totalSec = parseRequestedVideoDurationSec(cleanPrompt, Number(durationSec) || 12);
    const sceneCount = totalSec <= 20 ? 5 : totalSec <= 120 ? 8 : 10;
    const perSceneSec = Number((totalSec / sceneCount).toFixed(2));
    const humanDuration = formatVideoDurationLabel(totalSec);

    const buildFallbackStoryboard = () => {
      const stopWords = new Set([
        'ka', 'ki', 'ke', 'ko', 'se', 'me', 'mei', 'mein', 'par', 'pe', 'ek', 'aur', 'bhi',
        'direct', 'mp4', 'video', 'file', 'banao', 'banaye', 'bana', 'wala', 'dalo', 'chahiye',
        'nikalo', 'please', 'create', 'make', 'generate', 'build', 'a', 'an', 'the', 'for',
        'of', 'with', 'in', 'on', 'to', 'and', 'short', 'clip', 'movie', 'reel',
        'second', 'seconds', 'sec', 'minute', 'minutes', 'min', 'hour', 'hours', 'hr', 'hrs', 'ghanta', 'ghante',
      ]);
      const tokens = cleanPrompt
        .replace(/[^\x20-\x7E]/g, ' ')
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length >= 2 && !/^\d+$/.test(w) && !stopWords.has(w));
      const coreTopic = (tokens.slice(0, 4).join(' ') || cleanPrompt.replace(/[^\x20-\x7E]/g, ' ').trim() || 'scenic nature').slice(0, 48);
      const prettyTopic = coreTopic.replace(/\b\w/g, (c) => c.toUpperCase());

      const baseTemplates = [
        { caption: `Opening panorama: ${prettyTopic}`, suffix: 'wide establishing shot', backup: `${coreTopic}`, motion: 'zoom_in', atmo: 'sunbeams', accent: '#38BDF8' },
        { caption: `Intricate closeup of ${prettyTopic}`, suffix: 'close up detail', backup: `${coreTopic} landscape`, motion: 'pan_right', atmo: 'sunbeams', accent: '#F59E0B' },
        { caption: `Golden hour movement & depth`, suffix: 'golden light cinematography', backup: 'golden hour nature', motion: 'crane_up', atmo: 'bokeh', accent: '#10B981' },
        { caption: `Dramatic skyline & atmosphere`, suffix: 'dramatic sky reflection', backup: 'dramatic clouds sunset', motion: 'pan_left', atmo: 'stars', accent: '#A855F7' },
        { caption: `Hero action moment`, suffix: 'dynamic wide view', backup: 'scenic mountain view', motion: 'orbit_drift', atmo: 'embers', accent: '#EC4899' },
        { caption: `Tranquil natural textures`, suffix: 'aerial drone scenery', backup: 'aerial river valley', motion: 'zoom_out', atmo: 'sunbeams', accent: '#06B6D4' },
        { caption: `Evening glow & mood shift`, suffix: 'twilight blue hour', backup: 'twilight city lights', motion: 'pan_right', atmo: 'bokeh', accent: '#3B82F6' },
        { caption: `Immersive horizon sweep`, suffix: 'ultra wide horizon', backup: 'ocean sunset waves', motion: 'crane_up', atmo: 'stars', accent: '#14B8A6' },
        { caption: `Vibrant crescendo frame`, suffix: 'colorful vibrant glow', backup: 'night sky stars aurora', motion: 'orbit_drift', atmo: 'embers', accent: '#F97316' },
        { caption: `Grand finale: ${prettyTopic}`, suffix: 'cinematic finale twilight', backup: 'epic sunset finale', motion: 'zoom_in', atmo: 'bokeh', accent: '#6366F1' },
      ];

      return {
        title: `${prettyTopic} (${humanDuration})`.slice(0, 44),
        voiceoverText: `${prettyTopic} unfolds across this ${humanDuration} cinematic feature — every shot crafted with rich lighting, crisp detail, smooth camera motion, and immersive atmosphere.`,
        suggestedGrade: grade || 'cinema_teal',
        musicMood: musicMood || 'uplift',
        scenes: Array.from({ length: sceneCount }, (_, idx) => {
          const tpl = baseTemplates[idx % baseTemplates.length];
          return {
            caption: tpl.caption.slice(0, 56),
            durationSec: perSceneSec,
            visualQuery: `${coreTopic} ${tpl.suffix}`.trim(),
            backupQuery: tpl.backup,
            cameraMotion: tpl.motion,
            atmosphere: tpl.atmo,
            accent: tpl.accent,
          };
        }),
      };
    };

    try {
      let parsed: {
        title?: string;
        voiceoverText?: string;
        suggestedGrade?: string;
        musicMood?: string;
        scenes?: Array<{
          caption?: string;
          durationSec?: number;
          visualQuery?: string;
          backupQuery?: string;
          cameraMotion?: string;
          atmosphere?: string;
          accent?: string;
        }>;
      } | null = null;

      try {
        const ai = getGeminiClient();
        const response = await fastGenerateContent(ai, {
          preferFast: true,
          contents: `You are an award-winning Film Director creating a realistic ${sceneCount}-shot film (${humanDuration}, exact total duration ${totalSec} seconds) strictly faithful to EVERY visual detail, subject, weather, setting, and action in this user prompt: "${cleanPrompt}".
Language/script for voiceover & captions: "${language}" (use clean Romanized Hinglish or crisp English for captions so subtitles render sharply).
Each of the ${sceneCount} shots lasts ${perSceneSec} seconds (total exact duration: ${totalSec}s).
IMPORTANT: Design ${sceneCount} DIFFERENT cinematic camera shots & evolving story beats matching "${cleanPrompt}".
Return compact JSON with:
- "title": punchy 3-5 word cinema title (clean Latin script)
- "voiceoverText": expressive, cinematic 28-44 word narration faithfully describing the user's exact story
- "suggestedGrade": best lighting look from "cinema_teal", "golden_hour", "cyber_neon", "vivid_hdr", "royal_vintage", "natural"
- "musicMood": one of "uplift", "energetic", "ambient"
- "scenes": array of exactly ${sceneCount} chronological shots, each with:
  - "caption": crisp 4-8 word subtitle describing this specific shot
  - "durationSec": ${perSceneSec}
  - "visualQuery": 3-4 distinct concrete English photographic search keywords specific to this shot (NO words like logo/icon/diagram)
  - "backupQuery": simpler 2-word real-world photo fallback distinct from other shots
  - "cameraMotion": alternate dynamically across "zoom_in", "pan_right", "crane_up", "orbit_drift", "zoom_out", "pan_left"
  - "atmosphere": match real weather/lighting of the prompt from "sunbeams", "stars", "rain", "embers", "snow", "bokeh", "none"
  - "accent": hex color like "#38BDF8", "#F59E0B", "#10B981", or "#EC4899"`,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                voiceoverText: { type: Type.STRING },
                suggestedGrade: { type: Type.STRING },
                musicMood: { type: Type.STRING },
                scenes: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      caption: { type: Type.STRING },
                      durationSec: { type: Type.NUMBER },
                      visualQuery: { type: Type.STRING },
                      backupQuery: { type: Type.STRING },
                      cameraMotion: { type: Type.STRING },
                      atmosphere: { type: Type.STRING },
                      accent: { type: Type.STRING },
                    },
                    required: ['caption', 'durationSec', 'visualQuery', 'backupQuery', 'cameraMotion', 'atmosphere', 'accent'],
                  },
                },
              },
              required: ['title', 'voiceoverText', 'suggestedGrade', 'musicMood', 'scenes'],
            },
          },
        });

        const candidate = safeParseJson<any>(response.text, {});
        if (candidate && Array.isArray(candidate.scenes) && candidate.scenes.length > 0) {
          parsed = candidate;
        }
      } catch (aiErr) {
        console.warn('[text-to-video] Gemini storyboard unavailable, using smart fallback storyboard:', aiErr instanceof Error ? aiErr.message : String(aiErr));
      }

      const fallback = buildFallbackStoryboard();
      const storyboard = parsed || fallback;
      const candidateScenes =
        Array.isArray(storyboard.scenes) && storyboard.scenes.length > 0
          ? storyboard.scenes
          : fallback.scenes;
      // Ensure we fill up to sceneCount scenes with varied queries if Gemini returned fewer
      const rawScenes = Array.from({ length: sceneCount }, (_, idx) => {
        const picked = candidateScenes[idx];
        return picked || fallback.scenes[idx % fallback.scenes.length];
      });
      const voiceText = storyboard.voiceoverText || fallback.voiceoverText;
      const finalTitle = storyboard.title || fallback.title;
      const finalGrade = grade || storyboard.suggestedGrade || 'cinema_teal';
      const finalMood = musicMood || storyboard.musicMood || 'uplift';

      const usedPhotoFp = new Set<string>();
      const [settledPhotos, ttsBase64] = await Promise.all([
        Promise.allSettled(
          rawScenes.map(async (s) => {
            const primary = await fetchRealisticScenePhotoDataUrl(
              String(s.visualQuery || cleanPrompt),
              usedPhotoFp,
              aspectRatio
            );
            if (primary) return primary;
            if (s.backupQuery) {
              const backup = await fetchRealisticScenePhotoDataUrl(
                String(s.backupQuery),
                usedPhotoFp,
                aspectRatio
              );
              if (backup) return backup;
            }
            return null;
          })
        ),
        renderMp4 && includeVoiceover
          ? generateServerTtsBase64(voiceText, voiceName, language)
          : Promise.resolve(null),
      ]);

      const sceneViewBox =
        aspectRatio === '9:16' ? '0 0 720 1280' : aspectRatio === '1:1' ? '0 0 1024 1024' : '0 0 1280 720';

      // Normalize per-scene duration cleanly so total sums to exact totalSec
      const rawDurations = rawScenes.map((s) => Math.max(2, Number(s.durationSec) || perSceneSec));
      const rawSum = rawDurations.reduce((a, b) => a + b, 0);
      const scaleFactor = rawSum > 0 ? totalSec / rawSum : 1;
      const scaledDurations = rawDurations.map((d) => Number(Math.max(2, d * scaleFactor).toFixed(2)));
      const durDiff = Number((totalSec - scaledDurations.reduce((a, b) => a + b, 0)).toFixed(2));
      scaledDurations[scaledDurations.length - 1] = Number(
        Math.max(2, scaledDurations[scaledDurations.length - 1] + durDiff).toFixed(2)
      );

      const scenes = rawScenes.map((s, idx) => {
        const safeAccent = /^#[0-9a-fA-F]{6}$/.test(s.accent || '') ? s.accent! : '#38BDF8';
        const validMotions = ['zoom_in', 'zoom_out', 'pan_left', 'pan_right', 'crane_up', 'orbit_drift'] as const;
        const validMotion = validMotions.includes((s.cameraMotion || '') as any)
          ? (s.cameraMotion as (typeof validMotions)[number])
          : validMotions[idx % validMotions.length];
        const validAtmo = ['none', 'stars', 'sunbeams', 'rain', 'embers', 'snow', 'bokeh'].includes(s.atmosphere || '')
          ? (s.atmosphere as 'none' | 'stars' | 'sunbeams' | 'rain' | 'embers' | 'snow' | 'bokeh')
          : 'sunbeams';

        return {
          caption: s.caption || cleanPrompt,
          durationSec: scaledDurations[idx],
          visualQuery: s.visualQuery || cleanPrompt,
          cameraMotion: validMotion,
          atmosphere: validAtmo,
          accent: safeAccent,
          photoDataUrl: settledPhotos[idx]?.status === 'fulfilled' ? settledPhotos[idx].value : null,
          fallbackSvg: buildDetailedFallbackSvg(sceneViewBox, safeAccent, '', validAtmo),
        };
      });

      const renderedMp4 = renderMp4
        ? await renderScenesToMp4({
            title: finalTitle,
            aspectRatio,
            scenes,
            targetDurationSec: totalSec,
            grade: finalGrade,
            transitionMode,
            musicMood: finalMood,
            includeSubtitles,
            voiceoverWavBase64: ttsBase64,
          })
        : null;

      res.json({
        title: finalTitle,
        voiceoverText: voiceText,
        suggestedGrade: finalGrade,
        musicMood: finalMood,
        targetDurationSec: totalSec,
        mp4Url: renderedMp4?.mp4Url || null,
        mp4SizeBytes: renderedMp4?.sizeBytes || null,
        mimeType: renderedMp4 ? 'video/mp4' : undefined,
        scenes,
      });
    } catch (err) {
      const info = classifyError(err);
      res.status(info.status).json({ error: info.message, code: info.code });
    }
  });

  app.post('/api/telescope/analyze', async (req, res) => {
    const {
      imageBase64 = '',
      mimeType = 'image/jpeg',
      zoom = 1,
      astronomyMode = 'optical',
      headingDeg = null,
      pitchDeg = null,
      language = 'hinglish',
    } = (req.body || {}) as {
      imageBase64?: string;
      mimeType?: string;
      zoom?: number;
      astronomyMode?: string;
      headingDeg?: number | null;
      pitchDeg?: number | null;
      language?: string;
    };

    const cleanB64 = String(imageBase64 || '').replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').trim();
    if (!cleanB64) {
      res.status(400).json({ error: 'Capture frame required for AI Telescope analysis.' });
      return;
    }

    try {
      const ai = getGeminiClient();
      const skyCtx =
        headingDeg !== null
          ? `Compass Azimuth: ${headingDeg} deg, Elevation Tilt: ${pitchDeg ?? 0} deg.`
          : 'Compass sensor off.';
      const response = await fastGenerateContent(ai, {
        preferFast: true,
        contents: {
          parts: [
            { inlineData: { mimeType: mimeType || 'image/jpeg', data: cleanB64 } },
            {
              text: `You are INDIA AI Telescope Vision Assistant. Look honestly at this real camera/telescope frame (Zoom: ${Number(zoom).toFixed(1)}x, Mode: ${astronomyMode}, ${skyCtx}).
Reply in warm natural ${language === 'hi' ? 'Hindi' : language === 'en' ? 'English' : 'Hinglish'}.
Return JSON with:
- "subject": concise name of what is actually visible (e.g. "Waxing Moon", "Night Sky / Bright Star", "Distant Tree / Building", "Low Light / Dark Frame") — never invent celestial details that are not visible.
- "observation": 2-3 sentences explaining what is visible and its clarity/focus.
- "tuningTip": 1 practical tip for zoom, exposure, or focus to get an even sharper view.`,
            },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              subject: { type: Type.STRING },
              observation: { type: Type.STRING },
              tuningTip: { type: Type.STRING },
            },
            required: ['subject', 'observation', 'tuningTip'],
          },
        },
      });

      const parsed = safeParseJson<{ subject?: string; observation?: string; tuningTip?: string }>(response.text);
      res.json({
        subject: parsed.subject || 'Live Optical View',
        observation: parsed.observation || 'Frame analyzed cleanly.',
        tuningTip: parsed.tuningTip || 'Hold steady or tap on the target to lock autofocus.',
      });
    } catch (err) {
      const info = classifyError(err);
      res.status(info.status).json({ error: info.message, code: info.code });
    }
  });

  app.post('/api/apps/build-mini-app', async (req, res) => {
    const {
      prompt = '',
      existingHtml = '',
      refineInstruction = '',
      language = 'hinglish',
      architectMode = 'deep',
    } = (req.body || {}) as {
      prompt?: string;
      existingHtml?: string;
      refineInstruction?: string;
      language?: string;
      architectMode?: 'fast' | 'deep';
    };

    const cleanPrompt = prompt.trim();
    const cleanRefine = refineInstruction.trim();
    if (!cleanPrompt && !cleanRefine) {
      res.status(400).json({ error: 'Please describe the app you want to build.' });
      return;
    }

    const injectSandboxRuntimeShims = (rawHtml: string): string => {
      let html = rawHtml
        .replace(/^```html\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```$/i, '')
        .trim();

      if (!/<html[\s>]/i.test(html)) {
        html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>INDIA Mini App</title>
</head>
<body>
${html}
</body>
</html>`;
      }

      const shimScript = `<script>
(function(){
  try { var t='__india_probe__'; window.localStorage.setItem(t,'1'); window.localStorage.removeItem(t); } catch(e) {
    var mem = {};
    var safeStore = {
      getItem: function(k){ return Object.prototype.hasOwnProperty.call(mem,k) ? mem[k] : null; },
      setItem: function(k,v){ mem[String(k)] = String(v); },
      removeItem: function(k){ delete mem[String(k)]; },
      clear: function(){ mem = {}; }
    };
    try { Object.defineProperty(window,'localStorage',{value:safeStore,configurable:true}); } catch(_){}
    try { Object.defineProperty(window,'sessionStorage',{value:safeStore,configurable:true}); } catch(_){}
  }
  function emitConsole(level, args) {
    try {
      var parts = Array.prototype.slice.call(args || []).map(function(a){
        if (typeof a === 'string') return a;
        try { return JSON.stringify(a); } catch(_) { return String(a); }
      });
      var msg = parts.join(' ').slice(0, 500);
      window.parent && window.parent.postMessage({ type: 'india-app-console', level: level, message: msg, timestamp: Date.now() }, '*');
      if (level === 'error') {
        window.parent && window.parent.postMessage({ type: 'india-app-runtime-error', message: msg }, '*');
      }
    } catch(_) {}
  }
  ['log','info','warn','error'].forEach(function(fnName){
    var orig = console[fnName];
    console[fnName] = function(){
      emitConsole(fnName === 'error' ? 'error' : fnName === 'warn' ? 'warn' : 'log', arguments);
      if (orig) return orig.apply(console, arguments);
    };
  });
  window.alert = function(msg) {
    try {
      var box = document.createElement('div');
      box.textContent = String(msg || '');
      box.style.cssText = 'position:fixed;bottom:16px;left:50%;transform:translateX(-50%);background:#0f172a;color:#f8fafc;border:1px solid #38bdf8;padding:10px 16px;border-radius:12px;font:600 13px/1.35 system-ui,sans-serif;z-index:999999;box-shadow:0 10px 25px rgba(0,0,0,0.35);max-width:90vw;text-align:center;';
      document.body && document.body.appendChild(box);
      setTimeout(function(){ box.remove(); }, 2800);
    } catch(_) {}
  };
  window.addEventListener('error', function(ev) {
    var msg = ev && ev.message ? ev.message : 'Runtime script error';
    emitConsole('error', [msg]);
  });
  window.addEventListener('unhandledrejection', function(ev) {
    var reason = ev && ev.reason ? (ev.reason.message || String(ev.reason)) : 'Promise rejection';
    emitConsole('error', [reason]);
  });
})();
</script>`;

      if (/<head[^>]*>/i.test(html)) {
        html = html.replace(/<head([^>]*)>/i, `<head$1>\n${shimScript}`);
      } else {
        html = html.replace(/<html([^>]*)>/i, `<html$1><head>${shimScript}</head>`);
      }
      return html;
    };

    try {
      const ai = getGeminiClient();
      const isGameRequest =
        /\b(game|play|arcade|snake|racing|car|cricket|shooter|puzzle|tetris|flappy|ludo|chess|space|brick|runner|pong|mario|platformer|3d|zombie|fighter|chess|carrom|tic\s*tac)\b/i.test(
          `${cleanPrompt} ${cleanRefine}`
        );

      const gameEngineeringSpec = `GAME ARCHITECTURE & POLISH MANDATES (Build an unforgettable 60fps arcade/canvas game):
- High-DPI HTML5 <canvas> scaled cleanly to container + devicePixelRatio, running a smooth 60fps requestAnimationFrame(loop) with clamped delta-time (dt).
- Synthesized Web Audio API Sound Effects engine (jump/laser/hit/score/level-up/game-over tones via AudioContext oscillators unlocked cleanly on first tap/key) + crisp Sound Mute toggle.
- Visual Juice: multi-stop glowing gradients, parallax scenery/starfield, particle bursts on hits/pickups, floating "+10" score popups, subtle hit shake, crisp HUD typography.
- Complete State Machine: (1) Title Start Overlay with Difficulty selector (Easy/Normal/Pro) & "Play Now" CTA, (2) Live HUD bar (Score, Best Score persisted in localStorage, Combo/Level, Lives/HP, Pause/Restart), (3) Game Over summary card with instant "Play Again".
- Dual Control Support: Keyboard (Arrows/WASD/Space) PLUS responsive on-screen Mobile Touch Controls (virtual D-pad / Fire / Jump buttons) cleanly visible below canvas on touch devices.`;

      const appEngineeringSpec = `FLAGSHIP STUDIO APP ARCHITECTURE MANDATES (Build at Top-Tier SaaS Design Craft):
- Modern Styling Stack: Include <script src="https://cdn.tailwindcss.com"></script> AND Google Fonts ("Plus Jakarta Sans" + "JetBrains Mono") inside <head>, plus clean fallback base styles in <style>.
- Visual Craft & Layout Discipline: Crisp 60-30-10 neutral slate/white surface hierarchy (support clean light/dark toggle!), generous padding, hairline 1px borders (no garish borders, zero border-l-4 clichés, zero pill spam), tabular-nums for all metrics/prices/dates.
- Rich Data & Real Visualization: Include interactive crisp inline SVG charts (bar/line/donut progress) or <canvas> gauges wherever analytics/finance/health/tracking apply, pre-populated with realistic Indian/global starter data on first load so the app feels immediately alive!
- Complete Working Functionality: Multi-tab navigation or split workspace, live search/filter, add/edit/delete records, localStorage persistence, Copy / Export CSV or JSON / Print Receipt where helpful, toast feedback banners, and ZERO dead/placeholder buttons.`;

      const systemPrompt = existingHtml.trim() && cleanRefine
        ? `You are a Principal Full-Stack Creative Architect (INDIA App Engine).
Upgrade and refine this existing web application according to the user's request — preserving working state/features while fixing any errors and elevating visual & interactive craft.
Original App Goal: "${cleanPrompt}"
Update / Fix Request: "${cleanRefine}"
User Language Preference: "${language}"
${isGameRequest ? gameEngineeringSpec : appEngineeringSpec}
EXISTING HTML:
${existingHtml.slice(0, 85000)}

Return JSON with:
- "title": updated concise 2-4 word app title
- "tagline": crisp 1-sentence summary of what the app does
- "category": one of "utility", "business", "game", "study", "health", "creative"
- "summary": concise 1-2 sentence Hinglish/English architect summary explaining exact changes implemented
- "keyFeatures": array of 3-5 short feature bullet strings now active in the app
- "html": COMPLETE updated <!doctype html> code.`
        : `You are a Principal Full-Stack Creative Engineer & Product Designer (INDIA App Engine).
Build a genuinely remarkable, visually crisp, richly interactive single-file HTML5 + Tailwind CSS + ES2020 JavaScript web application for:
"${cleanPrompt}"
Language/audience vibe: "${language}" (use clear, natural labels matching the user's request).

${isGameRequest ? gameEngineeringSpec : appEngineeringSpec}

CRITICAL TECHNICAL RULES:
1. Deliver ONE complete <!doctype html> document: include Tailwind Play CDN (<script src="https://cdn.tailwindcss.com"></script>) + Google Fonts link + <style> base reset in <head>, and clean ES2020 Vanilla JavaScript inside a <script> tag at the end of <body> wrapped in DOMContentLoaded. Zero JSX/React build steps that could fail in browser.
2. Fully responsive from 360px mobile to 1440px desktop with zero horizontal overflow.
3. Zero stubs, zero "// TODO", zero dead buttons — EVERY tab, filter, chart, modal, export, and keyboard shortcut must execute cleanly without throwing console errors!
4. NEVER call window.open, alert(), confirm(), or prompt(). Use clean inline modal cards or toast banners instead.
5. Never expose third-party brand labels like Google, Google AI Studio, AI Studio, ChatGPT, or Gemini anywhere in generated code, comments, UI footers, or headers; keep branding strictly for the requested app or INDIA.

Return JSON with:
- "title": punchy 2-4 word title
- "tagline": crisp 1-sentence summary of what the user can do
- "category": one of "utility", "business", "game", "study", "health", "creative"
- "summary": concise 1-2 sentence Hinglish/English architect note explaining the architecture built
- "keyFeatures": array of 3-5 short feature strings built into the app
- "html": complete <!doctype html> code.`;

      const appBuildSchema = {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          tagline: { type: Type.STRING },
          category: { type: Type.STRING },
          summary: { type: Type.STRING },
          keyFeatures: { type: Type.ARRAY, items: { type: Type.STRING } },
          html: { type: Type.STRING },
        },
        required: ['title', 'tagline', 'category', 'summary', 'keyFeatures', 'html'],
      };

      const useDeepArchitect = architectMode === 'deep';
      let response;
      try {
        response = await fastGenerateContent(ai, {
          preferFast: !useDeepArchitect,
          contents: systemPrompt,
          config: {
            thinkingConfig: {
              thinkingLevel: useDeepArchitect ? ThinkingLevel.HIGH : ThinkingLevel.LOW,
            },
            responseMimeType: 'application/json',
            responseSchema: appBuildSchema,
          },
        });
      } catch {
        response = await fastGenerateContent(ai, {
          preferFast: true,
          contents: systemPrompt,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            responseMimeType: 'application/json',
            responseSchema: appBuildSchema,
          },
        });
      }

      const parsed = safeParseJson<{
        title?: string;
        tagline?: string;
        category?: string;
        summary?: string;
        keyFeatures?: string[];
        html?: string;
      }>(response.text);

      const safeHtml = parsed.html?.trim()
        ? injectSandboxRuntimeShims(parsed.html)
        : '';

      if (!safeHtml || safeHtml.length < 80) {
        res.status(502).json({ error: 'App code generation came back incomplete. Please retry.' });
        return;
      }

      const validCategories = ['utility', 'business', 'game', 'study', 'health', 'creative'];
      const category = validCategories.includes((parsed.category || '').toLowerCase())
        ? (parsed.category || '').toLowerCase()
        : 'utility';

      res.json({
        title: (parsed.title || 'INDIA Mini App').trim().slice(0, 60),
        tagline: (parsed.tagline || cleanPrompt).trim().slice(0, 160),
        category,
        summary: (parsed.summary || parsed.tagline || 'Interactive app generated and wired cleanly.').trim(),
        keyFeatures: Array.isArray(parsed.keyFeatures)
          ? parsed.keyFeatures.slice(0, 6).map((f) => String(f || '').trim()).filter(Boolean)
          : [],
        html: safeHtml,
      });
    } catch (err) {
      const info = classifyError(err);
      res.status(info.status).json({ error: info.message, code: info.code });
    }
  });

  app.post('/api/security/scan-scam', async (req, res) => {
    const { message = '', language = 'hinglish' } = req.body as {
      message?: string;
      language?: string;
    };
    const text = message.trim();
    if (!text) {
      res.status(400).json({ error: 'Please paste an SMS, WhatsApp forward, or link to check.' });
      return;
    }

    try {
      const ai = getGeminiClient();
      const response = await fastGenerateContent(ai, {
        preferFast: true,
        contents: `Analyze this Indian SMS / WhatsApp message / URL / UPI claim for cyber scam risk:
"${text}"
Return JSON with:
- riskLevel: "safe" | "suspicious" | "high_danger"
- riskScore: integer 0-100
- scamCategory: concise label (e.g. "Fake KYC / Bank Fraud", "UPI Collect PIN Trap", "Lottery / Job Scam", "Safe Genuine Message")
- redFlags: array of 2-5 concise findings
- userAdvice: clear practical advice in ${language} telling user what to do and what NOT to click/share
- reportDraft: ready complaint text for 1930 Cyber Crime portal if suspicious/dangerous.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              riskLevel: { type: Type.STRING },
              riskScore: { type: Type.NUMBER },
              scamCategory: { type: Type.STRING },
              redFlags: { type: Type.ARRAY, items: { type: Type.STRING } },
              userAdvice: { type: Type.STRING },
              reportDraft: { type: Type.STRING },
            },
            required: ['riskLevel', 'riskScore', 'scamCategory', 'redFlags', 'userAdvice', 'reportDraft'],
          },
        },
      });
      res.json(safeParseJson(response.text));
    } catch {
      res.status(200).json({ fallbackRequired: true });
    }
  });

  app.post('/api/utility/assist', async (req, res) => {
    try {
      const ai = getGeminiClient();
      const {
        action = 'irctc_plan',
        prompt = '',
        origin = '',
        destination = '',
        travelDate = '',
        travelClass = '3A',
        quota = 'GN',
        portalService = '',
        profile = {},
        language = 'mirror',
        dialectTone = 'dost',
      } = req.body as {
        action?: 'irctc_plan' | 'govt_form';
        prompt?: string;
        origin?: string;
        destination?: string;
        travelDate?: string;
        travelClass?: string;
        quota?: string;
        portalService?: string;
        profile?: Record<string, string>;
        language?: string;
        dialectTone?: 'dost' | 'formal';
      };

      if (action === 'irctc_plan') {
        const src = origin.trim() || 'Patna';
        const dst = destination.trim() || 'New Delhi';
        const irctcPrompt = `Plan an Indian Railways IRCTC journey from "${src}" to "${dst}" on date "${travelDate || 'upcoming date'}" in class "${travelClass}" (${quota} quota). ${
          prompt ? `Extra request: ${prompt}` : ''
        }\nGive: (1) Major express/Vande Bharat/Rajdhani trains running on this route with train numbers and approximate departure/arrival windows, (2) Exact station codes to select on IRCTC, (3) Step-by-step booking & Tatkal/PNR checklist. Be accurate and concise in Markdown.`;
        let response;
        try {
          response = await fastGenerateContent(ai, {
            preferFast: true,
            contents: irctcPrompt,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
              systemInstruction: buildSystemInstruction(language, 'search', { dialectTone }),
              tools: [{ googleSearch: {} }],
            },
          });
        } catch {
          response = await fastGenerateContent(ai, {
            preferFast: true,
            contents: irctcPrompt,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
              systemInstruction: buildSystemInstruction(language, 'chat', { dialectTone }),
            },
          });
        }
        const grounding = extractGroundingSources(response.candidates?.[0]);
        res.json({
          summary: response.text || '',
          webSources: grounding.webSources,
          irctcUrl: 'https://www.irctc.co.in/nget/train-search',
          pnrUrl: 'https://www.indianrail.gov.in/enquiry/PNR/PnrEnquiry.html',
        });
        return;
      }

      // govt_form (non-sensitive template drafting only; full Aadhaar/PAN stays masked on user device)
      const safeName = profile.fullName || 'Applicant';
      const safeFather = profile.fatherName || 'Guardian';
      const safeCity = profile.city || '';
      const safeState = profile.state || '';
      const safePin = profile.pinCode || '';
      const serviceName = portalService || prompt || 'Government Portal Application';

      const response = await fastGenerateContent(ai, {
        preferFast: true,
        contents: `Draft a ready-to-submit Indian citizen application and field-by-field form-filling guide for: "${serviceName}".
Applicant details (non-sensitive): Name=${safeName}, Father/Guardian=${safeFather}, City=${safeCity}, State=${safeState}, PIN=${safePin}. ${
          prompt ? `Purpose/Notes: ${prompt}` : ''
        }
Return JSON with:
- portalName: official Indian portal name
- portalUrl: official .gov.in URL
- requiredDocs: array of 4-6 DigiLocker documents needed
- fieldChecklist: array of step-by-step fields to copy-paste cleanly
- formattedDraft: complete ready application letter / form submission text (use [AADHAAR_LAST4: ${profile.aadhaarLast4 || 'XXXX'}] placeholder so private numbers stay protected).`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          systemInstruction: buildSystemInstruction(language, 'chat', { dialectTone }),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              portalName: { type: Type.STRING },
              portalUrl: { type: Type.STRING },
              requiredDocs: { type: Type.ARRAY, items: { type: Type.STRING } },
              fieldChecklist: { type: Type.ARRAY, items: { type: Type.STRING } },
              formattedDraft: { type: Type.STRING },
            },
            required: ['portalName', 'portalUrl', 'requiredDocs', 'fieldChecklist', 'formattedDraft'],
          },
        },
      });
      res.json(safeParseJson(response.text));
    } catch (err) {
      const info = classifyError(err);
      res.status(info.status).json({ error: info.message, code: info.code });
    }
  });

  app.post('/api/health/architect', async (req, res) => {
    try {
      const ai = getGeminiClient();
      const {
        sleepHours = 7,
        waterGlasses = 4,
        steps = 4000,
        heartRateBpm = 72,
        mood = 'balanced',
        focusMins = 60,
        todayEvents = [],
        pendingTasks = [],
        currentHour = new Date().getHours(),
        language = 'mirror',
        dialectTone = 'dost',
      } = req.body as {
        sleepHours?: number;
        waterGlasses?: number;
        steps?: number;
        heartRateBpm?: number | null;
        mood?: string;
        focusMins?: number;
        todayEvents?: Array<{ title: string; time: string }>;
        pendingTasks?: Array<{ title: string; priority?: string }>;
        currentHour?: number;
        language?: string;
        dialectTone?: 'dost' | 'formal';
      };

      const response = await fastGenerateContent(ai, {
        preferFast: true,
        contents: `Act as INDIA's Proactive Personal Life & Health Architect. Analyze this user's live context right now (Hour: ${currentHour}:00) and generate proactive, caring, high-impact advice WITHOUT generic fluff:
- Sleep last night: ${sleepHours}h
- Water intake today: ${waterGlasses}/8 glasses
- Steps: ${steps}
- Heart rate: ${heartRateBpm ?? 'not synced'} BPM
- Mood: ${mood}, Deep focus today: ${focusMins} mins
- Today Calendar Events: ${JSON.stringify(todayEvents.slice(0, 5))}
- Pending Tasks: ${JSON.stringify(pendingTasks.slice(0, 5))}

Return 3 concrete proactive nudges and 1 ideal next schedule block.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          systemInstruction: buildSystemInstruction(language, 'chat', { dialectTone }),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: { type: Type.STRING },
              nudges: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    advice: { type: Type.STRING },
                    category: { type: Type.STRING },
                  },
                  required: ['title', 'advice', 'category'],
                },
              },
              suggestedBlockTitle: { type: Type.STRING },
              suggestedBlockTime: { type: Type.STRING },
            },
            required: ['headline', 'nudges', 'suggestedBlockTitle', 'suggestedBlockTime'],
          },
        },
      });

      res.json(safeParseJson(response.text));
    } catch (err) {
      const info = classifyError(err);
      res.status(info.status).json({ error: info.message, code: info.code });
    }
  });

  function buildServerActionFallback(
    instruction: string,
    profileSummary: { fullName?: string; city?: string; state?: string; mobile?: string },
    istDateStr: string
  ) {
    const lower = instruction.toLowerCase();
    const id = `act-${Date.now().toString(36)}`;

    if (/\b(lpg|cylinder|gas\s*book|indane|bharatgas|hp\s*gas|rasoi\s*gas)\b/i.test(lower)) {
      const provider: 'Indane' | 'HP Gas' | 'Bharatgas' = /\bhp\b|hpcl|hp\s*gas/i.test(lower)
        ? 'HP Gas'
        : /bharat|bpcl/i.test(lower)
        ? 'Bharatgas'
        : 'Indane';
      const ivrsMap = {
        Indane: '7718955555',
        Bharatgas: '7715012345',
        'HP Gas': '8888823456',
      };
      const numMatch = instruction.match(/\b(\d{10,17})\b/);
      return {
        id,
        intent: 'lpg_booking',
        title: `${provider} LPG Cylinder Booking`,
        apnapanReply: `Bilkul bhai! Maine ${provider} LPG cylinder refill booking pack ready kar diya hai. Neeche consumer ID verify karke 1-tap me book kar lo.`,
        steps: [
          { label: 'Gas Provider Matched', detail: `${provider} · IVRS ${ivrsMap[provider]}`, status: 'done' },
          { label: 'Consumer Check Ready', detail: 'LPG consumer details & Task reminder ready', status: 'ready' },
          { label: 'Confirm Cylinder Refill', detail: 'Tap Book LPG Cylinder Now to confirm & schedule delivery reminder', status: 'user_confirm' },
        ],
        lpg: {
          provider,
          consumerIdOrMobile: numMatch?.[1] || profileSummary.mobile || '',
          distributorName: `${provider} Distributor (${profileSummary.city || 'India'})`,
          cylinderType: '14.2 kg Domestic Cylinder',
          ivrsNumber: ivrsMap[provider],
        },
      };
    }

    return {
      id,
      intent: 'task_reminder',
      title: instruction.slice(0, 56),
      apnapanReply: `Samajh gaya bhai! "${instruction}" ko aapke Task Manager mein queue kar diya hai.`,
      steps: [{ label: 'Action Queued', detail: instruction, status: 'done' }],
      task: {
        title: instruction.slice(0, 80),
        dueDate: istDateStr,
        priority: 'medium',
      },
    };
  }

  app.post('/api/agent/execute', async (req, res) => {
    const {
      instruction = '',
      profileSummary = {},
      language = 'mirror',
      dialectTone = 'dost',
      culturalVibe = 'apna_yaar',
    } = (req.body || {}) as {
      instruction: string;
      profileSummary?: { fullName?: string; city?: string; state?: string; mobile?: string };
      language?: string;
      dialectTone?: 'dost' | 'formal';
      culturalVibe?: CulturalVibe;
    };

    if (!instruction || !instruction.trim()) {
      res.status(400).json({ error: 'Action instruction is required.' });
      return;
    }

    const { istDateStr, istDayName } = getCulturalContextSnapshot();

    try {
      const ai = getGeminiClient();
      const response = await fastGenerateContent(ai, {
        preferFast: true,
        contents: `You are INDIA's Autonomous Task & Utility Action Agent ("The Doer"). The user gave this command:
"${instruction.trim()}"

Context:
- Current India Date (IST): ${istDayName}, ${istDateStr}
- Saved User Vault Context (local): Name=${profileSummary.fullName || 'Not set'}, City=${profileSummary.city || 'Not set'}, State=${profileSummary.state || 'Not set'}, Mobile=${profileSummary.mobile || 'Not set'}

TASK:
Classify the user's intent into ONE of:
- "lpg_booking": LPG gas cylinder refill booking (e.g., "Mere liye LPG cylinder book kar de", "Indane gas book karo", "HP gas cylinder refill")
- "irctc_booking": Train journey planning / rail request (e.g., "agle Sunday ki train check kar de Patna se Delhi")
- "govt_form": Filling government/DigiLocker/Passport/PAN/PM-KISAN/Parivahan/certificate form
- "calendar_event": Scheduling a meeting, gym, walk, doctor, birthday, alarm/event in Calendar
- "task_reminder": Adding a to-do task or reminder
- "keep_note": Saving a quick note, shopping list, or idea
- "message_draft": Writing & preparing a WhatsApp / SMS / message to someone
- "general_action": Any other actionable non-monetary checklist plan

RULES:
1. Resolve relative dates accurately from ${istDayName}, ${istDateStr} into exact YYYY-MM-DD (e.g. if today is Monday 2026-11-16, "agle Sunday" / "next Sunday" is 2026-11-22).
2. For "lpg_booking": populate the "lpg" object with provider ("Indane" | "HP Gas" | "Bharatgas", default "Indane" unless specified), consumerIdOrMobile (from command or Saved Mobile, else ""), distributorName, cylinderType ("14.2 kg Domestic Cylinder"), ivrsNumber ("7718955555" for Indane, "8888823456" for HP Gas, "7715012345" for Bharatgas). Do NOT include money/price fields.
3. For "irctc_booking": populate the "irctc" object with realistic origin, originCode, destination, destinationCode, travelDate (YYYY-MM-DD), travelClass (e.g. 3A, SL, 2A, CC), quota (GN or TQ), suggestedTrains (2-4 real trains on that route with train number & timing). Do NOT include fare/price fields.
4. For "govt_form": populate "govt" with portalName, portalUrl (official .gov.in), serviceName, requiredDocs, formDraftText.
5. For "calendar_event": populate "calendar" with title, date (YYYY-MM-DD), time (HH:MM 24h), durationMin, location.
6. For "task_reminder": populate "task" with title, dueDate (YYYY-MM-DD), priority ("low" | "medium" | "high").
7. For "keep_note": populate "note" with title, body.
8. For "message_draft": populate "message" with recipient, channel ("WhatsApp"), messageText.
9. Write "apnapanReply" like a loyal Indian best friend ("Bhai/Dost") confirming what you prepared or scheduled. Never mention money, wallet, UPI, prices, Google, Gemini, or ChatGPT.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: buildSystemInstruction(language, 'doer', { dialectTone, culturalVibe }),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              intent: {
                type: Type.STRING,
                description:
                  'One of: lpg_booking, irctc_booking, govt_form, calendar_event, task_reminder, keep_note, message_draft, general_action',
              },
              title: { type: Type.STRING },
              apnapanReply: { type: Type.STRING },
              steps: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING },
                    detail: { type: Type.STRING },
                    status: { type: Type.STRING, description: 'One of: done, ready, user_confirm' },
                  },
                  required: ['label', 'detail', 'status'],
                },
              },
              lpg: {
                type: Type.OBJECT,
                properties: {
                  provider: { type: Type.STRING },
                  consumerIdOrMobile: { type: Type.STRING },
                  distributorName: { type: Type.STRING },
                  cylinderType: { type: Type.STRING },
                  ivrsNumber: { type: Type.STRING },
                },
                required: ['provider', 'consumerIdOrMobile', 'cylinderType', 'ivrsNumber'],
              },
              irctc: {
                type: Type.OBJECT,
                properties: {
                  origin: { type: Type.STRING },
                  originCode: { type: Type.STRING },
                  destination: { type: Type.STRING },
                  destinationCode: { type: Type.STRING },
                  travelDate: { type: Type.STRING },
                  travelClass: { type: Type.STRING },
                  quota: { type: Type.STRING },
                  suggestedTrains: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['origin', 'originCode', 'destination', 'destinationCode', 'travelDate', 'travelClass', 'quota', 'suggestedTrains'],
              },
              govt: {
                type: Type.OBJECT,
                properties: {
                  portalName: { type: Type.STRING },
                  portalUrl: { type: Type.STRING },
                  serviceName: { type: Type.STRING },
                  requiredDocs: { type: Type.ARRAY, items: { type: Type.STRING } },
                  formDraftText: { type: Type.STRING },
                },
                required: ['portalName', 'portalUrl', 'serviceName', 'requiredDocs', 'formDraftText'],
              },
              calendar: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  date: { type: Type.STRING },
                  time: { type: Type.STRING },
                  durationMin: { type: Type.NUMBER },
                  location: { type: Type.STRING },
                },
                required: ['title', 'date', 'time', 'durationMin'],
              },
              task: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  dueDate: { type: Type.STRING },
                  priority: { type: Type.STRING },
                },
                required: ['title', 'dueDate', 'priority'],
              },
              note: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  body: { type: Type.STRING },
                },
                required: ['title', 'body'],
              },
              message: {
                type: Type.OBJECT,
                properties: {
                  recipient: { type: Type.STRING },
                  channel: { type: Type.STRING },
                  messageText: { type: Type.STRING },
                },
                required: ['recipient', 'channel', 'messageText'],
              },
            },
            required: ['intent', 'title', 'apnapanReply', 'steps'],
          },
        },
      });

      const parsed = safeParseJson(response.text);
      res.json({
        id: `act-${Date.now().toString(36)}`,
        ...parsed,
      });
    } catch {
      res.json(buildServerActionFallback(instruction.trim(), profileSummary, istDateStr));
    }
  });

  app.post('/api/self-heal', async (req, res) => {
    try {
      const { errorMessage, stack, component, actionContext } = req.body as {
        errorMessage: string;
        stack?: string;
        component?: string;
        actionContext?: string;
      };

      if (!errorMessage) {
        res.status(400).json({ error: 'Error message is required.' });
        return;
      }

      const ai = getGeminiClient();
      const response = await fastGenerateContent(ai, {
        preferFast: true,
        contents: `Analyze this error and recommend a safe recovery action.\nError: ${errorMessage}\nComponent: ${component || 'Unknown'}\nContext: ${actionContext || 'General'}\nStack: ${(stack || '').slice(0, 1200)}`,
        config: {
          systemInstruction:
            'You are an autonomous software reliability engineer. Diagnose the root cause clearly in plain language and pick the safest autoAction for the client runtime.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              diagnosis: { type: Type.STRING, description: 'Clear 1-2 sentence explanation of what went wrong.' },
              autoAction: {
                type: Type.STRING,
                description: 'One of: clear_corrupt_cache, reset_active_thread, switch_lightweight_mode, retry_request, none',
              },
              userGuidance: { type: Type.STRING, description: 'Practical step or explanation for the user.' },
              fixedCodeSnippet: { type: Type.STRING, description: 'Optional repaired code snippet if the user pasted code with an error.' },
            },
            required: ['diagnosis', 'autoAction', 'userGuidance'],
          },
        },
      });

      const parsed = safeParseJson(response.text);
      res.json(parsed);
    } catch (err) {
      const info = classifyError(err);
      res.json({
        diagnosis: `Automatic local recovery activated (${info.code}).`,
        autoAction: 'retry_request',
        userGuidance: 'Corrupted local state was safely isolated. You can continue working or retry your last action.',
      });
    }
  });

  // Persistent Memory extraction from user exchange (free-tier flash-lite)
  app.post('/api/memory/extract', async (req, res) => {
    const { userText = '', assistantText = '' } = (req.body || {}) as {
      userText?: string;
      assistantText?: string;
    };
    const cleanUser = String(userText || '').trim().slice(0, 1200);
    if (!cleanUser) {
      res.json({ memories: [] });
      return;
    }

    try {
      const ai = getGeminiClient();
      const response = await fastGenerateContent(ai, {
        preferFast: true,
        contents: `Extract 0 to 3 durable personal facts, preferences, names, goals, or ongoing work context from this user message that would genuinely help personalize future conversations. Do NOT store transient questions, greetings, or sensitive passwords/OTPs/IDs.
User: "${cleanUser}"
Assistant reply context: "${String(assistantText || '').slice(0, 500)}"`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              memories: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['memories'],
          },
        },
      });
      const parsed = safeParseJson<{ memories?: string[] }>(response.text, { memories: [] });
      const list = Array.isArray(parsed.memories)
        ? parsed.memories.map((m) => String(m || '').trim().slice(0, 260)).filter((m) => m.length >= 4).slice(0, 3)
        : [];
      res.json({ memories: list });
    } catch {
      res.json({ memories: [] });
    }
  });

  // Knowledge Vault document ingestion & text extraction
  app.post('/api/knowledge/extract-doc', async (req, res) => {
    const {
      fileName = 'Document',
      mimeType = 'text/plain',
      dataBase64 = '',
      textContent = '',
    } = (req.body || {}) as {
      fileName?: string;
      mimeType?: string;
      dataBase64?: string;
      textContent?: string;
    };

    const safeTitle = String(fileName || 'Document').trim().slice(0, 200) || 'Document';
    const safeMime = String(mimeType || 'text/plain').trim().slice(0, 120) || 'text/plain';
    const cleanTextInput = typeof textContent === 'string' ? textContent.trim().slice(0, 120000) : '';
    const cleanBase64 = typeof dataBase64 === 'string' ? dataBase64.replace(/^data:[^;]+;base64,/i, '').trim() : '';

    if (!cleanTextInput && !cleanBase64) {
      res.status(400).json({ error: 'Please upload a PDF, text, Markdown, CSV, or JSON document.' });
      return;
    }
    if (cleanBase64.length > 14 * 1024 * 1024) {
      res.status(400).json({ error: 'Document size exceeds 10 MB upload limit.' });
      return;
    }

    try {
      const ai = getGeminiClient();
      if (cleanTextInput) {
        let summary = `${safeTitle} (${cleanTextInput.length} characters indexed for Q&A).`;
        try {
          const sumRes = await fastGenerateContent(ai, {
            preferFast: true,
            contents: `Write a crisp 2-line factual summary of this document ("${safeTitle}"):\n\n${cleanTextInput.slice(0, 8000)}`,
            config: { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } },
          });
          if (sumRes.text?.trim()) {
            summary = sumRes.text.trim().slice(0, 600);
          }
        } catch {
          // keep fallback summary
        }
        res.json({
          title: safeTitle,
          mimeType: safeMime,
          summary,
          extractedText: cleanTextInput,
          charCount: cleanTextInput.length,
        });
        return;
      }

      const response = await fastGenerateContent(ai, {
        preferFast: true,
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType: safeMime === 'application/pdf' ? 'application/pdf' : 'application/pdf',
                  data: cleanBase64,
                },
              },
              {
                text: `Extract the full readable plain text from this uploaded file ("${safeTitle}") accurately without inventing details, and provide a concise 2-line summary.`,
              },
            ],
          },
        ],
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              extractedText: { type: Type.STRING },
            },
            required: ['summary', 'extractedText'],
          },
        },
      });
      const parsed = safeParseJson<{ summary?: string; extractedText?: string }>(response.text, {});
      const extractedText = (parsed.extractedText || '').trim().slice(0, 120000);
      if (!extractedText) {
        res.status(422).json({ error: 'Could not extract readable text from this file.' });
        return;
      }
      res.json({
        title: safeTitle,
        mimeType: safeMime,
        summary: (parsed.summary || extractedText.slice(0, 220)).trim().slice(0, 1000),
        extractedText,
        charCount: extractedText.length,
      });
    } catch (err) {
      const info = classifyError(err);
      res.status(info.status).json({ error: info.message, code: info.code });
    }
  });

  // Live Voice Call transcript summarizer
  app.post('/api/voice/summarize', async (req, res) => {
    const { turns = [], language = 'hinglish' } = (req.body || {}) as {
      turns?: Array<{ role?: string; text?: string }>;
      language?: string;
    };

    const cleanTurns = Array.isArray(turns)
      ? turns
          .map((t) => ({
            role: t?.role === 'user' ? 'User' : 'INDIA',
            text: String(t?.text || '').trim().slice(0, 800),
          }))
          .filter((t) => t.text.length > 0)
          .slice(-40)
      : [];

    if (cleanTurns.length === 0) {
      res.status(400).json({ error: 'No voice call dialogue turns to summarize yet.' });
      return;
    }

    const transcriptText = cleanTurns.map((t) => `${t.role}: ${t.text}`).join('\n');

    try {
      const ai = getGeminiClient();
      const response = await fastGenerateContent(ai, {
        preferFast: true,
        contents: `Summarize this live Voice Call transcript cleanly in ${language} (or matching the transcript's language). Extract a concise title, a 3-5 line structured summary, and up to 5 actionable follow-up items.\n\nTranscript:\n${transcriptText.slice(0, 12000)}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              summary: { type: Type.STRING },
              actionItems: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['title', 'summary', 'actionItems'],
          },
        },
      });
      const parsed = safeParseJson<{ title?: string; summary?: string; actionItems?: string[] }>(response.text);
      res.json({
        title: (parsed.title || 'Voice Call Recap').trim().slice(0, 180),
        summary: (parsed.summary || transcriptText.slice(0, 600)).trim().slice(0, 4000),
        actionItems: Array.isArray(parsed.actionItems)
          ? parsed.actionItems.map((a) => String(a || '').trim().slice(0, 300)).filter(Boolean).slice(0, 10)
          : [],
      });
    } catch {
      res.json({
        title: 'Voice Call Recap',
        summary: cleanTurns.slice(-4).map((t) => `${t.role}: ${t.text}`).join('\n').slice(0, 1200),
        actionItems: [],
      });
    }
  });

  // Shareable Published Mini-Apps Store (path-confined local mirror for instant ?app= links)
  const publishedAppsDir = path.resolve(process.cwd(), '.aether-data', 'published-apps');
  const SAFE_SHARE_ID_RE = /^[a-zA-Z0-9_-]{4,64}$/;

  app.post('/api/apps/publish', (req, res) => {
    const {
      appId = '',
      title = 'INDIA Mini App',
      tagline = '',
      category = 'Utility',
      html = '',
    } = (req.body || {}) as {
      appId?: string;
      title?: string;
      tagline?: string;
      category?: string;
      html?: string;
    };

    const cleanId = String(appId || '').trim();
    if (!SAFE_SHARE_ID_RE.test(cleanId)) {
      res.status(400).json({ error: 'Invalid shareable app identifier.' });
      return;
    }
    if (typeof html !== 'string' || html.trim().length < 10) {
      res.status(400).json({ error: 'Valid mini-app HTML is required.' });
      return;
    }
    if (html.length > 524288) {
      res.status(413).json({ error: 'Mini-app HTML exceeds 512 KB share limit.' });
      return;
    }

    try {
      fs.mkdirSync(publishedAppsDir, { recursive: true });
      const targetPath = path.resolve(publishedAppsDir, `${cleanId}.json`);
      if (!targetPath.startsWith(publishedAppsDir + path.sep)) {
        res.status(400).json({ error: 'Unsafe app path.' });
        return;
      }
      let prevPlays = 0;
      let prevRemixes = 0;
      let prevOwner = '';
      if (fs.existsSync(targetPath)) {
        try {
          const prev = JSON.parse(fs.readFileSync(targetPath, 'utf8'));
          prevPlays = Number(prev?.plays || 0);
          prevRemixes = Number(prev?.remixes || 0);
          prevOwner = String(prev?.author || '');
        } catch {
          // ignore
        }
      }
      const author = String((req.body as any)?.author || prevOwner || 'INDIA Creator').trim().slice(0, 60);
      const record = {
        id: cleanId,
        title: String(title || 'INDIA Mini App').trim().slice(0, 100),
        tagline: String(tagline || '').trim().slice(0, 240),
        category: String(category || 'Utility').trim().slice(0, 48),
        author,
        plays: prevPlays,
        remixes: prevRemixes,
        html,
        updatedAt: Date.now(),
      };
      fs.writeFileSync(targetPath, JSON.stringify(record), 'utf8');
      res.json({ appId: cleanId, sharePath: `/?app=${encodeURIComponent(cleanId)}` });
    } catch {
      res.status(500).json({ error: 'Failed to publish shareable mini-app.' });
    }
  });

  app.get('/api/apps/shared/:appId', (req, res) => {
    const cleanId = String(req.params.appId || '').trim();
    if (!SAFE_SHARE_ID_RE.test(cleanId)) {
      res.status(400).json({ error: 'Invalid shareable app identifier.' });
      return;
    }
    try {
      const targetPath = path.resolve(publishedAppsDir, `${cleanId}.json`);
      if (!targetPath.startsWith(publishedAppsDir + path.sep) || !fs.existsSync(targetPath)) {
        res.status(404).json({ error: 'Shared mini-app not found.' });
        return;
      }
      const raw = fs.readFileSync(targetPath, 'utf8');
      const parsed = JSON.parse(raw);
      res.json(parsed);
    } catch {
      res.status(500).json({ error: 'Could not load shared mini-app.' });
    }
  });

  app.post('/api/apps/shared/:appId/event', (req, res) => {
    const cleanId = String(req.params.appId || '').trim();
    const { event = 'play' } = (req.body || {}) as { event?: 'play' | 'remix' };
    if (!SAFE_SHARE_ID_RE.test(cleanId)) {
      res.status(400).json({ error: 'Invalid shareable app identifier.' });
      return;
    }
    try {
      const targetPath = path.resolve(publishedAppsDir, `${cleanId}.json`);
      if (!targetPath.startsWith(publishedAppsDir + path.sep) || !fs.existsSync(targetPath)) {
        res.status(404).json({ error: 'Shared mini-app not found.' });
        return;
      }
      const parsed = JSON.parse(fs.readFileSync(targetPath, 'utf8'));
      if (event === 'remix') {
        parsed.remixes = Number(parsed.remixes || 0) + 1;
      } else {
        parsed.plays = Number(parsed.plays || 0) + 1;
      }
      fs.writeFileSync(targetPath, JSON.stringify(parsed), 'utf8');
      res.json({ plays: parsed.plays || 0, remixes: parsed.remixes || 0 });
    } catch {
      res.status(500).json({ error: 'Could not record app event.' });
    }
  });

  app.get('/api/apps/community', (_req, res) => {
    try {
      if (!fs.existsSync(publishedAppsDir)) {
        res.json({ apps: [] });
        return;
      }
      const files = fs
        .readdirSync(publishedAppsDir)
        .filter((f) => f.endsWith('.json'))
        .slice(0, 60);
      const apps = files
        .map((file) => {
          try {
            const raw = fs.readFileSync(path.join(publishedAppsDir, file), 'utf8');
            const parsed = JSON.parse(raw);
            return {
              id: parsed.id,
              title: parsed.title,
              tagline: parsed.tagline || '',
              category: parsed.category || 'Utility',
              author: parsed.author || 'INDIA Creator',
              plays: Number(parsed.plays || 0),
              remixes: Number(parsed.remixes || 0),
              html: parsed.html,
              updatedAt: parsed.updatedAt || 0,
            };
          } catch {
            return null;
          }
        })
        .filter(Boolean)
        .sort((a: any, b: any) => (b.plays + b.remixes * 2) - (a.plays + a.remixes * 2) || (b.updatedAt || 0) - (a.updatedAt || 0));
      res.json({ apps });
    } catch {
      res.status(500).json({ error: 'Could not list community apps.' });
    }
  });

  // 1. 3-Style Answer Compare Arena
  app.post('/api/features/compare', async (req, res) => {
    const { prompt = '', language = 'hinglish' } = (req.body || {}) as {
      prompt?: string;
      language?: string;
    };
    const cleanPrompt = String(prompt || '').trim();
    if (!cleanPrompt) {
      res.status(400).json({ error: 'Please provide a question to compare.' });
      return;
    }
    try {
      const ai = getGeminiClient();
      const response = await fastGenerateContent(ai, {
        preferFast: true,
        contents: `User question: ${cleanPrompt}\nPreferred language: ${language === 'mirror' ? 'Match the user language naturally (Hinglish/Hindi/English)' : language}.`,
        config: {
          systemInstruction:
            'You are INDIA in 3-Style Compare Arena mode. Return a JSON object with three genuinely distinct answers to the exact same question: "fast" (ultra-concise 3 crisp bullets under 60 words), "desi" (warm everyday Indian friend explanation with a relatable real-life rupee/chai/cricket/home example), and "deep" (structured step-by-step expert breakdown with key takeaways and edge cases). Never mention Google or Gemini.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              fast: { type: Type.STRING },
              desi: { type: Type.STRING },
              deep: { type: Type.STRING },
            },
            required: ['fast', 'desi', 'deep'],
          },
        },
      });
      const parsed = safeParseJson<{ fast?: string; desi?: string; deep?: string }>(response.text, {});
      res.json({
        fast: String(parsed.fast || ''),
        desi: String(parsed.desi || ''),
        deep: String(parsed.deep || ''),
      });
    } catch (err: any) {
      const info = classifyError(err);
      res.status(info.status || 502).json({ error: extractErrorMessage(err) || 'Compare mode failed.' });
    }
  });

  // 2. Multi-Page Document / Bank Statement / CSV Deep Analyzer
  app.post('/api/features/analyze-doc', async (req, res) => {
    const {
      fileName = 'document',
      textContent = '',
      base64Data = '',
      mimeType = '',
      question = '',
      language = 'hinglish',
    } = (req.body || {}) as {
      fileName?: string;
      textContent?: string;
      base64Data?: string;
      mimeType?: string;
      question?: string;
      language?: string;
    };

    const cleanB64 = String(base64Data || '').replace(/^data:[^;]+;base64,/i, '').trim();
    if (!textContent.trim() && !cleanB64) {
      res.status(400).json({ error: 'Please upload a file or paste document content first.' });
      return;
    }

    try {
      const ai = getGeminiClient();
      const parts: any[] = [];
      if (cleanB64 && mimeType.trim()) {
        parts.push({ inlineData: { mimeType: mimeType.trim(), data: cleanB64 } });
      }
      const userPrompt = question.trim()
        ? `File: ${fileName}\nUser specific question: ${question.trim()}\nLanguage: ${language}\n\n${textContent ? `Document text:\n${textContent.slice(0, 60000)}` : ''}`
        : `Analyze this document (${fileName}) thoroughly in ${language === 'mirror' ? 'Hinglish/Hindi/English matching file language' : language}.\nProvide:\n1. Clear Executive Summary\n2. Key Numbers / Amounts / Dates / Metrics\n3. Hidden Red Flags, Penalties, Fees, or Risks (if any)\n4. Actionable Next Steps\n\n${textContent ? `Document text:\n${textContent.slice(0, 60000)}` : ''}`;
      parts.push({ text: userPrompt });

      const response = await fastGenerateContent(ai, {
        preferFast: true,
        contents: { parts },
        config: {
          systemInstruction:
            'You are INDIA Deep Document & Financial Statement Analyst. Analyze contracts, bank statements, marksheets, and CSV tables with pinpoint precision in clean Markdown. Highlight suspicious clauses, hidden fees, or key trends clearly.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });
      res.json({ analysis: response.text || '' });
    } catch (err: any) {
      const info = classifyError(err);
      res.status(info.status || 502).json({ error: extractErrorMessage(err) || 'Document analysis failed.' });
    }
  });

  // 3. 1-Click Resume / Biodata Polisher
  app.post('/api/features/polish-resume', async (req, res) => {
    const {
      docType = 'resume',
      rawNotes = '',
      targetRole = '',
      language = 'en',
    } = (req.body || {}) as {
      docType?: 'resume' | 'biodata' | 'card';
      rawNotes?: string;
      targetRole?: string;
      language?: string;
    };
    if (!rawNotes.trim()) {
      res.status(400).json({ error: 'Please enter some experience, skills, or notes to polish.' });
      return;
    }
    try {
      const ai = getGeminiClient();
      const response = await fastGenerateContent(ai, {
        preferFast: true,
        contents: `Document Type: ${docType}\nTarget Role/Title: ${targetRole}\nOutput Language: ${language}\nRough Notes:\n${rawNotes.slice(0, 8000)}`,
        config: {
          systemInstruction:
            'Polish the user notes into professional, crisp content. Return JSON with "headline" (short title), "summary" (2-3 strong sentences), and "bullets" (4 to 6 high-impact achievements or family/business highlights).',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: { type: Type.STRING },
              summary: { type: Type.STRING },
              bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['headline', 'summary', 'bullets'],
          },
        },
      });
      res.json(safeParseJson(response.text));
    } catch (err: any) {
      const info = classifyError(err);
      res.status(info.status || 502).json({ error: extractErrorMessage(err) || 'Could not polish profile.' });
    }
  });

  // 3b. Chat Magic Prompt Improver
  app.post('/api/features/prompt-improve', async (req, res) => {
    const { prompt = '', mode = 'chat', language = 'mirror' } = (req.body || {}) as {
      prompt?: string;
      mode?: string;
      language?: string;
    };
    const cleanPrompt = String(prompt || '').trim().slice(0, 2000);
    if (!cleanPrompt) {
      res.status(400).json({ error: 'Write a short prompt first to improve it.' });
      return;
    }
    try {
      const ai = getGeminiClient();
      const response = await fastGenerateContent(ai, {
        preferFast: false,
        contents: `Upgrade this user prompt into a crisp, vivid, high-signal instruction optimized for "${mode}" mode while preserving the user's exact language (${language}), voice, and intent. Make it specific and rich without adding robotic AI buzzwords. Return ONLY the improved prompt text, nothing else:\n\n"${cleanPrompt}"`,
        config: { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } },
      });
      const improved = (response.text || '').trim().replace(/^["']|["']$/g, '');
      res.json({ improvedPrompt: improved || cleanPrompt });
    } catch {
      res.json({
        improvedPrompt: `${cleanPrompt} — please give a clear, vivid, practical answer with real examples and zero generic filler.`,
      });
    }
  });

  // 3c. Code, JSON & Regex AI Assistant
  app.post('/api/features/code-assist', async (req, res) => {
    const {
      code = '',
      task = 'explain',
      targetLang = 'TypeScript',
      language = 'hinglish',
    } = (req.body || {}) as {
      code?: string;
      task?: 'explain' | 'debug' | 'optimize' | 'convert';
      targetLang?: string;
      language?: string;
    };
    const cleanCode = String(code || '').trim().slice(0, 18000);
    if (!cleanCode) {
      res.status(400).json({ error: 'Please paste code or an error snippet first.' });
      return;
    }
    try {
      const ai = getGeminiClient();
      const goalPrompt =
        task === 'debug'
          ? 'Find every bug, edge case, security flaw, or syntax error in this code and provide the fixed working code.'
          : task === 'optimize'
          ? 'Refactor and optimize this code for cleaner structure, readability, and speed.'
          : task === 'convert'
          ? `Convert this code accurately to clean, idiomatic ${targetLang}.`
          : 'Explain how this code works line-by-line clearly, highlight complexity, and point out any improvements.';
      const response = await fastGenerateContent(ai, {
        preferFast: true,
        contents: `${goalPrompt}\nExplanation Language: ${language === 'en' ? 'English' : 'Hinglish / clear English code terms'}.\n\nCode:\n\`\`\`\n${cleanCode}\n\`\`\``,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are a Principal Software Engineer inside INDIA Code Lab. Reply cleanly in Markdown with crisp explanation + ready-to-copy code block.',
        },
      });
      res.json({ result: response.text || 'Could not process code snippet.' });
    } catch (err: any) {
      const info = classifyError(err);
      res.status(info.status || 502).json({ error: extractErrorMessage(err) || 'Code Lab temporarily busy.' });
    }
  });

  // 3d. Smart Email, Letter & WhatsApp Writer (Editorial Quality + 1-Click Polish/Rewrite)
  app.post('/api/features/smart-writer', async (req, res) => {
    const {
      category = 'Email',
      recipient = '',
      details = '',
      tone = 'Polite Formal',
      language = 'English',
      action = 'draft',
      length = 'medium',
      existingSubject = '',
      existingDraft = '',
    } = (req.body || {}) as {
      category?: string;
      recipient?: string;
      details?: string;
      tone?: string;
      language?: string;
      action?: SmartWriterAction;
      length?: SmartWriterLength;
      existingSubject?: string;
      existingDraft?: string;
    };
    const cleanDetails = String(details || '').trim().slice(0, 4000);
    const cleanExisting = String(existingDraft || '').trim().slice(0, 5000);
    if (!cleanDetails && !cleanExisting) {
      res.status(400).json({ error: 'Please describe what you want to write.' });
      return;
    }
    try {
      const ai = getGeminiClient();
      const prompt = buildSmartWriterPrompt({
        action,
        category: String(category || 'Email').slice(0, 120),
        recipient: String(recipient || 'Recipient').slice(0, 120),
        details: cleanDetails || 'Refine and upgrade the existing draft cleanly.',
        tone: String(tone || 'Polite Formal').slice(0, 60),
        language: String(language || 'English').slice(0, 60),
        length,
        existingSubject: String(existingSubject || '').slice(0, 200),
        existingDraft: cleanExisting,
      });

      const response = await fastGenerateContent(ai, {
        preferFast: false,
        contents: prompt,
        config: {
          systemInstruction: buildSmartWriterSystemInstruction(language),
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              subject: { type: Type.STRING },
              body: { type: Type.STRING },
              alternateOpening: { type: Type.STRING },
              tips: { type: Type.STRING },
            },
            required: ['subject', 'body', 'tips'],
          },
        },
      });
      res.json(safeParseJson(response.text));
    } catch (err: any) {
      const info = classifyError(err);
      res.status(info.status || 502).json({ error: extractErrorMessage(err) || 'Writer busy, please retry.' });
    }
  });

  // 3d-pro. AI Creative Studio — Prompt Enhancer + Vector/Vision/Blueprint Generation
  app.post('/api/creative-studio/enhance-prompt', async (req, res) => {
    const clientIp = req.ip || 'local';
    const quota = checkAndConsumeCreativeQuota(clientIp);
    if (!quota.allowed) {
      res.status(429).json({
        error: `Hourly Creative Studio limit (${quota.limit}) reached. Please wait a bit before running more AI enhancements.`,
        quota,
      });
      return;
    }

    const {
      prompt = '',
      negativePrompt = '',
      moduleId = 'text_to_image',
      style = 'Photorealistic',
      aspectRatio = '1:1',
      quality = 'hd',
      referenceImageBase64 = '',
      referenceMimeType = 'image/jpeg',
    } = (req.body || {}) as {
      prompt?: string;
      negativePrompt?: string;
      moduleId?: CreativeModuleId;
      style?: string;
      aspectRatio?: CreativeAspectRatio;
      quality?: CreativeQuality;
      referenceImageBase64?: string;
      referenceMimeType?: string;
    };

    const cleanPrompt = String(prompt || '').trim().slice(0, 2500);
    if (!cleanPrompt) {
      res.status(400).json({ error: 'Please describe your visual idea before enhancing.' });
      return;
    }

    try {
      const ai = getGeminiClient();
      const instruction = buildCreativePromptEnhancerInstruction({
        prompt: cleanPrompt,
        negativePrompt: String(negativePrompt || '').slice(0, 800),
        moduleId,
        style: String(style || 'Photorealistic').slice(0, 60),
        aspectRatio,
        quality,
        hasReferenceImage: Boolean(referenceImageBase64),
      });

      const cleanRef = String(referenceImageBase64 || '').replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').trim();
      const parts: any[] = [];
      if (cleanRef && /^image\/(jpeg|jpg|png|webp)$/i.test(referenceMimeType)) {
        parts.push({ inlineData: { mimeType: referenceMimeType, data: cleanRef.slice(0, 6_000_000) } });
      }
      parts.push({ text: instruction });

      const response = await fastGenerateContent(ai, {
        preferFast: false,
        contents: { parts },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              enhancedPrompt: { type: Type.STRING },
              negativePrompt: { type: Type.STRING },
              composition: { type: Type.STRING },
              lighting: { type: Type.STRING },
              colorPalette: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['enhancedPrompt', 'negativePrompt', 'composition', 'lighting', 'colorPalette'],
          },
        },
      });

      const parsed = safeParseJson<Record<string, unknown>>(response.text, {});
      res.json({ ...parsed, quota });
    } catch (err: any) {
      const info = classifyError(err);
      res.status(info.status || 502).json({ error: extractErrorMessage(err) || 'Prompt enhancer temporarily busy.' });
    }
  });

  app.post('/api/creative-studio/generate', async (req, res) => {
    const clientIp = req.ip || 'local';
    const quota = checkAndConsumeCreativeQuota(clientIp);
    if (!quota.allowed) {
      res.status(429).json({
        error: `Hourly Creative Studio limit (${quota.limit}) reached to control API costs. Please retry in a few minutes.`,
        quota,
      });
      return;
    }

    const {
      moduleId = 'text_to_image',
      prompt = '',
      negativePrompt = '',
      aspectRatio = '1:1',
      style = 'Photorealistic',
      quality = 'hd',
      count = 1,
      referenceImageBase64 = '',
      referenceMimeType = 'image/jpeg',
    } = (req.body || {}) as {
      moduleId?: CreativeModuleId;
      prompt?: string;
      negativePrompt?: string;
      aspectRatio?: CreativeAspectRatio;
      style?: string;
      quality?: CreativeQuality;
      count?: number;
      referenceImageBase64?: string;
      referenceMimeType?: string;
    };

    const cleanPrompt = String(prompt || '').trim().slice(0, 3000);
    const cleanRef = String(referenceImageBase64 || '').replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').trim();
    const safeCount = Math.max(1, Math.min(4, Number(count) || 1));
    const dims = CREATIVE_ASPECT_DIMENSIONS[aspectRatio] || CREATIVE_ASPECT_DIMENSIONS['1:1'];

    if (!cleanPrompt && !cleanRef) {
      res.status(400).json({ error: 'Please enter a prompt or upload a reference image.' });
      return;
    }

    try {
      const ai = getGeminiClient();

      // 1. Vector Design Generation (Logo Designer, Poster & Banner Maker, Thumbnail Generator)
      if (isVectorDesignModule(moduleId)) {
        const vectorPrompt = buildVectorDesignPrompt({
          moduleId: moduleId as 'poster_banner' | 'logo_designer' | 'thumbnail_generator',
          prompt: cleanPrompt || 'Modern Indian brand graphic design',
          negativePrompt,
          style,
          aspectRatio,
          count: safeCount,
        });
        const parts: any[] = [];
        if (cleanRef && /^image\/(jpeg|jpg|png|webp)$/i.test(referenceMimeType)) {
          parts.push({ inlineData: { mimeType: referenceMimeType, data: cleanRef.slice(0, 6_000_000) } });
        }
        parts.push({ text: vectorPrompt });

        const response = await fastGenerateContent(ai, {
          preferFast: false,
          contents: { parts },
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
            responseMimeType: 'application/json',
            responseSchema: VECTOR_DESIGN_RESPONSE_SCHEMA,
          },
        });
        const parsed = safeParseJson<{
          enhancedPrompt?: string;
          negativePrompt?: string;
          designs?: Array<{ title?: string; palette?: string[]; svg?: string; designNotes?: string }>;
        }>(response.text, {});

        const sanitizedDesigns = (parsed.designs || [])
          .slice(0, safeCount)
          .map((d, idx) => ({
            id: `vec-${Date.now()}-${idx}`,
            title: String(d.title || `Design ${idx + 1}`).slice(0, 80),
            palette: Array.isArray(d.palette) ? d.palette.slice(0, 5) : ['#38BDF8', '#0B1B42'],
            svg: sanitizeCreativeSvg(String(d.svg || ''), dims.width, dims.height),
            designNotes: String(d.designNotes || ''),
          }))
          .filter((d) => Boolean(d.svg));

        if (sanitizedDesigns.length === 0) {
          res.status(502).json({ error: 'Vector studio did not receive valid SVG artwork. Please refine your prompt and retry.' });
          return;
        }

        res.json({
          mode: 'vector_design',
          requiresPaidImageModel: false,
          enhancedPrompt: parsed.enhancedPrompt || cleanPrompt,
          negativePrompt: parsed.negativePrompt || negativePrompt,
          designs: sanitizedDesigns,
          quota,
        });
        return;
      }

      // 2. Pixel Transform Vision Assist (Photo Edit, Bg Removal, Upscale, Old Photo Restore)
      if (isPixelTransformModule(moduleId)) {
        if (!cleanRef) {
          res.status(400).json({ error: 'Please upload a photo first for pixel editing, background removal, upscaling, or restoration.' });
          return;
        }
        if (!/^image\/(jpeg|jpg|png|webp)$/i.test(referenceMimeType || '')) {
          res.status(400).json({ error: 'Unsupported image format for AI Vision. Please upload PNG, JPEG, or WebP.' });
          return;
        }
        const response = await fastGenerateContent(ai, {
          preferFast: false,
          contents: {
            parts: [
              { inlineData: { mimeType: referenceMimeType, data: cleanRef.slice(0, 6_000_000) } },
              {
                text: `Analyze this uploaded image for "${moduleId}" (${cleanPrompt || 'Auto smart enhance'}).
Recommend calibrated pixel adjustments and honest quality notes in JSON:
- brightness (-30 to 30)
- contrast (-25 to 35)
- saturation (-40 to 40)
- warmth (-25 to 25)
- sharpness (10 to 80)
- vignette (0 to 50)
- bgTolerance (20 to 65)
- analysisSummary: 2 concise sentences describing what was detected in the photo and what the pixel pipeline should adjust.`,
              },
            ],
          },
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                brightness: { type: Type.NUMBER },
                contrast: { type: Type.NUMBER },
                saturation: { type: Type.NUMBER },
                warmth: { type: Type.NUMBER },
                sharpness: { type: Type.NUMBER },
                vignette: { type: Type.NUMBER },
                bgTolerance: { type: Type.NUMBER },
                analysisSummary: { type: Type.STRING },
              },
              required: ['brightness', 'contrast', 'saturation', 'warmth', 'sharpness', 'vignette', 'bgTolerance', 'analysisSummary'],
            },
          },
        });
        const parsed = safeParseJson<Record<string, unknown>>(response.text, {});
        res.json({
          mode: 'pixel_assist',
          requiresPaidImageModel: false,
          recommendations: parsed,
          quota,
        });
        return;
      }

      // 3. Diffusion-Dependent Photorealistic / 3D / Anime / Sketch / Product Photography
      // Honest dependency handling: on a free Gemini API key, paid image diffusion models
      // (gemini-3.1-flash-lite-image / gemini-nano-banana-2.1) are not called without billing selection.
      // Return a genuine AI Art Direction Blueprint + optional Reference Image analysis without faking pixel renders.
      const parts: any[] = [];
      if (cleanRef && /^image\/(jpeg|jpg|png|webp)$/i.test(referenceMimeType)) {
        parts.push({ inlineData: { mimeType: referenceMimeType, data: cleanRef.slice(0, 6_000_000) } });
      }
      parts.push({
        text: `Prepare a complete Art Direction Blueprint for module "${moduleId}".
Prompt: "${cleanPrompt || 'Analyze reference image for recreation'}"
Negative Prompt: "${negativePrompt || 'none'}"
Style: ${style} | Aspect Ratio: ${aspectRatio} | Quality: ${quality} | Count: ${safeCount}

Return JSON matching the schema. Do NOT claim a photorealistic pixel image was generated.`,
      });

      const response = await fastGenerateContent(ai, {
        preferFast: false,
        contents: { parts },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: CREATIVE_BLUEPRINT_RESPONSE_SCHEMA,
        },
      });
      const blueprint = safeParseJson<Record<string, unknown>>(response.text, {});
      res.json({
        mode: 'blueprint_requires_paid_image_model',
        requiresPaidImageModel: isDiffusionModelDependentModule(moduleId),
        requiredModels: ['gemini-3.1-flash-lite-image', 'gemini-nano-banana-2.1'],
        dependencyNotice:
          'Photorealistic pixel generation (Text-to-Image, Image-to-Image, 3D Render, Anime, Sketch-to-Image, Product Photo) requires a billing-enabled Gemini API key in Settings -> Secrets. Meanwhile, INDIA AI generated your complete Art Direction Blueprint & Negative Prompt below; Vector Logo/Poster/Thumbnail & Pixel Photo Editor/Upscaler/BgRemover/Restorer run natively right here.',
        blueprint,
        quota,
      });
    } catch (err: any) {
      const info = classifyError(err);
      res.status(info.status || 502).json({ error: extractErrorMessage(err) || 'Creative Studio temporarily busy.' });
    }
  });

  // 3d-write. Advanced AI Writing Studio (15 Tools, 10 Styles, Multilingual/Hinglish, Multi-Version, Research Grounding)
  app.post('/api/writing-studio/generate', async (req, res) => {
    const clientIp = req.ip || 'local';
    const quota = checkAndConsumeWritingQuota(clientIp);
    if (!quota.allowed) {
      res.status(429).json({
        error: `Hourly Writing Studio limit (${quota.limit}) reached. Please wait a bit before starting more generations.`,
        quota,
      });
      return;
    }

    const body = (req.body || {}) as Partial<WritingStudioRequest>;
    const normalized: WritingStudioRequest = {
      tool: (body.tool || 'essay') as WritingToolId,
      style: (body.style || 'Professional') as WritingStyleId,
      length: (body.length || 'medium') as WritingLengthId,
      language: String(body.language || 'English').slice(0, 60),
      action: (body.action || 'generate') as WritingWorkflowAction,
      topic: String(body.topic || '').trim().slice(0, 4000),
      existingText: String(body.existingText || '').slice(0, 12000),
      selectedText: String(body.selectedText || '').slice(0, 4500),
      audience: String(body.audience || '').slice(0, 120),
      customInstructions: String(body.customInstructions || '').slice(0, 1000),
      versionsCount: Math.max(1, Math.min(3, Number(body.versionsCount) || 1)),
      skipClarification: Boolean(body.skipClarification),
    };

    if (!normalized.topic && !normalized.existingText?.trim() && !normalized.selectedText?.trim()) {
      res.status(400).json({ error: 'Please enter a topic, question, or paste text to work on.' });
      return;
    }

    const missingQuestions = detectMissingEssentialInfo(normalized);
    if (missingQuestions.length > 0) {
      res.json({
        needsClarification: true,
        clarifyingQuestions: missingQuestions,
        quota,
      });
      return;
    }

    try {
      const ai = getGeminiClient();
      const useResearchGrounding = normalized.tool === 'research_assistant';
      let webSources: WebSource[] = [];
      let groundedResearchBrief = '';

      if (useResearchGrounding) {
        try {
          const searchResp = await fastGenerateContent(ai, {
            preferFast: true,
            contents: `Research accurately for: "${normalized.topic || normalized.existingText?.slice(0, 500) || ''}".
Audience: ${normalized.audience || 'General reader'}. Language: ${normalized.language}.
Provide verified factual notes, exact numbers/dates found, key uncertainties, and cite specific sources cleanly.`,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              tools: [{ googleSearch: {} }],
            },
          });
          const grounding = extractGroundingSources(searchResp.candidates?.[0]);
          webSources = grounding.webSources;
          groundedResearchBrief = String(searchResp.text || '').trim().slice(0, 8000);
        } catch {
          // Graceful fallback to standard grounded model knowledge if live search fails transiently
        }
      }

      const synthesisPrompt = groundedResearchBrief
        ? `${buildWritingStudioPrompt(normalized)}\n\nVERIFIED LIVE RESEARCH NOTES (cite accurately, do not invent unverified claims):\n${groundedResearchBrief}`
        : buildWritingStudioPrompt(normalized);

      const response = await fastGenerateContent(ai, {
        preferFast: false,
        contents: synthesisPrompt,
        config: {
          systemInstruction: buildWritingStudioSystemInstruction(normalized),
          thinkingConfig: {
            thinkingLevel:
              normalized.length === 'deep' || useResearchGrounding
                ? ThinkingLevel.HIGH
                : ThinkingLevel.MEDIUM,
          },
          responseMimeType: 'application/json',
          responseSchema: WRITING_STUDIO_RESPONSE_SCHEMA,
        },
      });

      const parsed = safeParseJson<Record<string, unknown>>(response.text, {});

      res.json({
        ...parsed,
        isRtl: isRtlLanguage(normalized.language),
        webSources,
        quota,
      });
    } catch (err: any) {
      const info = classifyError(err);
      res.status(info.status || 502).json({ error: extractErrorMessage(err) || 'Writing Studio temporarily busy.' });
    }
  });

  // 3d-brain. Universal AI Brain Multi-Tool Workflow Planner
  app.post('/api/universal-brain/plan', async (req, res) => {
    const { goal = '', language = 'English' } = (req.body || {}) as { goal?: string; language?: string };
    const cleanGoal = String(goal || '').trim().slice(0, 1200);
    if (!cleanGoal) {
      res.status(400).json({ error: 'Please describe what multi-step goal you want INDIA AI Brain to coordinate.' });
      return;
    }

    try {
      const ai = getGeminiClient();
      const response = await fastGenerateContent(ai, {
        preferFast: false,
        contents: `You are INDIA AI's Universal AI Brain Orchestrator.
User Goal: "${cleanGoal}"
Language: ${language}

Break this goal into 2 to 5 concrete, sequential workflow steps mapped ONLY to INDIA AI's real built-in studios from this allowed list:
- "writing_studio" (Essays, Stories, Research Brief, Speeches, Scripts, Blogs, Emails, Grammar, Translation)
- "creative_studio" (Posters, Banners, Logos, Thumbnails, Photo Edit, Background Removal, Upscaling, Art Direction)
- "slides" (Presentation Slide Decks)
- "sheets" (Spreadsheets & Budgets)
- "docs" (Rich Documents)
- "code_lab" (Code, JSON & Regex Lab)
- "app_builder" (Interactive Mini Web Apps)
- "scam_shield" (Scam & Link Safety Check)
- "khatabook" (Shop Ledger & Billing)
- "exam_mentor" (Study & Exam Prep)

Return JSON with:
- "summary": 1 concise line summarizing the coordinated plan
- "requiresUserConfirmation": boolean (true if external sharing/saving or sensitive content is involved)
- "steps": array of { "stepNumber": number, "studioId": string, "studioLabel": string, "actionTitle": string, "seedPrompt": string, "why": string }`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              requiresUserConfirmation: { type: Type.BOOLEAN },
              steps: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    stepNumber: { type: Type.NUMBER },
                    studioId: { type: Type.STRING },
                    studioLabel: { type: Type.STRING },
                    actionTitle: { type: Type.STRING },
                    seedPrompt: { type: Type.STRING },
                    why: { type: Type.STRING },
                  },
                  required: ['stepNumber', 'studioId', 'studioLabel', 'actionTitle', 'seedPrompt', 'why'],
                },
              },
            },
            required: ['summary', 'requiresUserConfirmation', 'steps'],
          },
        },
      });
      res.json(safeParseJson(response.text, {}));
    } catch (err: any) {
      const info = classifyError(err);
      res.status(info.status || 502).json({ error: extractErrorMessage(err) || 'Universal Brain planner busy.' });
    }
  });

  // 3e. Personalized Desi Diet & Workout Planner
  app.post('/api/features/diet-plan', async (req, res) => {
    const {
      goal = 'Fat Loss & Energy',
      dietType = 'Indian Vegetarian',
      targetCalories = 1850,
      targetProtein = 90,
      language = 'hinglish',
    } = (req.body || {}) as {
      goal?: string;
      dietType?: string;
      targetCalories?: number;
      targetProtein?: number;
      language?: string;
    };
    try {
      const ai = getGeminiClient();
      const response = await fastGenerateContent(ai, {
        preferFast: true,
        contents: `Create a practical, affordable everyday Indian 1-day meal plan & 20-minute home workout routine.
Goal: ${String(goal).slice(0, 80)}
Diet Preference: ${String(dietType).slice(0, 60)}
Target: ~${Math.round(Number(targetCalories) || 1850)} kcal/day, ~${Math.round(Number(targetProtein) || 85)}g protein/day.
Language: ${language === 'en' ? 'English' : 'Warm Hinglish'}.
Return clean Markdown with Breakfast, Mid-Morning, Lunch, Evening Snack, Dinner (using normal Indian home foods like roti, dal, paneer, curd, poha, sprouts, eggs/chicken only if non-veg), plus a 4-exercise bodyweight routine.`,
        config: { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } },
      });
      res.json({ planMarkdown: response.text || '' });
    } catch (err: any) {
      const info = classifyError(err);
      res.status(info.status || 502).json({ error: extractErrorMessage(err) || 'Could not generate diet plan.' });
    }
  });

  // 4. Viral Reels / Shorts Creator Kit
  app.post('/api/features/creator-kit', async (req, res) => {
    const {
      topic = '',
      platform = 'Instagram Reels',
      language = 'hinglish',
    } = (req.body || {}) as {
      topic?: string;
      platform?: string;
      language?: string;
    };
    if (!topic.trim()) {
      res.status(400).json({ error: 'Please enter a Reel/Shorts topic.' });
      return;
    }
    try {
      const ai = getGeminiClient();
      const response = await fastGenerateContent(ai, {
        preferFast: true,
        contents: `Topic: ${topic.trim()}\nPlatform: ${platform}\nLanguage: ${language}`,
        config: {
          systemInstruction:
            'You are an elite Indian short-form video strategist. Return a JSON viral kit with: "hooks" (3 scroll-stopping 3-second opening lines), "scriptBeats" (array of 4 timed teleprompter segments with "time", "line", "visualTip"), "thumbnailTexts" (3 punchy 2-4 word cover texts), "caption" (engaging post caption), and "hashtags" (8 relevant trending hashtags).',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              hooks: { type: Type.ARRAY, items: { type: Type.STRING } },
              scriptBeats: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    time: { type: Type.STRING },
                    line: { type: Type.STRING },
                    visualTip: { type: Type.STRING },
                  },
                  required: ['time', 'line', 'visualTip'],
                },
              },
              thumbnailTexts: { type: Type.ARRAY, items: { type: Type.STRING } },
              caption: { type: Type.STRING },
              hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['hooks', 'scriptBeats', 'thumbnailTexts', 'caption', 'hashtags'],
          },
        },
      });
      res.json(safeParseJson(response.text));
    } catch (err: any) {
      const info = classifyError(err);
      res.status(info.status || 502).json({ error: extractErrorMessage(err) || 'Creator kit failed.' });
    }
  });

  // 5. Trip Itinerary Planner
  app.post('/api/features/trip-plan', async (req, res) => {
    const {
      destination = '',
      days = 3,
      membersCount = 2,
      budgetStyle = 'Mid-Range',
      language = 'hinglish',
    } = (req.body || {}) as {
      destination?: string;
      days?: number;
      membersCount?: number;
      budgetStyle?: string;
      language?: string;
    };
    if (!destination.trim()) {
      res.status(400).json({ error: 'Please enter a destination.' });
      return;
    }
    try {
      const ai = getGeminiClient();
      const response = await fastGenerateContent(ai, {
        preferFast: true,
        contents: `Plan a practical ${days}-day trip to ${destination.trim()} for ${membersCount} people (${budgetStyle} budget) in ${language}. Include realistic INR per-person cost estimate, morning/afternoon/evening schedule, local food must-tries, and travel safety tips.`,
        config: {
          systemInstruction:
            'You are INDIA Travel & Budget Architect. Create practical, honest Indian trip itineraries with real INR cost breakdowns in clean Markdown.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });
      res.json({ itineraryMarkdown: response.text || '' });
    } catch (err: any) {
      const info = classifyError(err);
      res.status(info.status || 502).json({ error: extractErrorMessage(err) || 'Trip planning failed.' });
    }
  });

  // 6. Bill & Receipt Vision Scanner
  app.post('/api/features/scan-receipt', async (req, res) => {
    const {
      imageData = '',
      mimeType = 'image/jpeg',
      rawText = '',
    } = (req.body || {}) as {
      imageData?: string;
      mimeType?: string;
      rawText?: string;
    };
    const cleanImg = String(imageData || '').replace(/^data:[^;]+;base64,/i, '').trim();
    if (!cleanImg && !rawText.trim()) {
      res.status(400).json({ error: 'Please upload a bill photo or paste bill text.' });
      return;
    }
    try {
      const ai = getGeminiClient();
      const parts: any[] = [];
      if (cleanImg) {
        parts.push({ inlineData: { mimeType: mimeType || 'image/jpeg', data: cleanImg } });
      }
      parts.push({
        text: rawText.trim()
          ? `Extract structured expense fields from this bill/receipt:\n${rawText.trim()}`
          : 'Extract merchant name, date (YYYY-MM-DD), expense category, total INR amount, GST INR amount (0 if none), and purchased items from this receipt image.',
      });
      const response = await fastGenerateContent(ai, {
        preferFast: true,
        contents: { parts },
        config: {
          systemInstruction:
            'Extract accurate Indian receipt details into JSON. Allowed categories: Grocery, Medical, Food, Travel, Bills, Shopping, Other.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              merchant: { type: Type.STRING },
              date: { type: Type.STRING },
              category: { type: Type.STRING },
              totalInr: { type: Type.NUMBER },
              gstInr: { type: Type.NUMBER },
              items: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['merchant', 'date', 'category', 'totalInr', 'items'],
          },
        },
      });
      res.json(safeParseJson(response.text));
    } catch (err: any) {
      const info = classifyError(err);
      res.status(info.status || 502).json({ error: extractErrorMessage(err) || 'Could not scan receipt.' });
    }
  });

  // 7. Kids Safe Zone AI Story Maker
  app.post('/api/features/kids-story', async (req, res) => {
    const {
      childName = 'Aarav',
      topic = 'Space Adventure',
      language = 'hinglish',
    } = (req.body || {}) as {
      childName?: string;
      topic?: string;
      language?: string;
    };
    try {
      const ai = getGeminiClient();
      const response = await fastGenerateContent(ai, {
        preferFast: true,
        contents: `Write a sweet, heartwarming, age-appropriate children's story starring "${String(childName).slice(0, 40)}" about "${String(topic).slice(0, 120)}" in simple ${language === 'hi' ? 'Hindi' : 'Hinglish'} (around 120-160 words). Return JSON with "title", "tag", "text", and "moral".`,
        config: {
          systemInstruction:
            'You are a loving Indian Nani/Dadi storyteller. Keep content 100% safe, uplifting, joyful, and positive for children ages 5-12.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              tag: { type: Type.STRING },
              text: { type: Type.STRING },
              moral: { type: Type.STRING },
            },
            required: ['title', 'tag', 'text', 'moral'],
          },
        },
      });
      res.json(safeParseJson(response.text));
    } catch (err: any) {
      const info = classifyError(err);
      res.status(info.status || 502).json({ error: extractErrorMessage(err) || 'Could not create kids story.' });
    }
  });

  // Delete a published community mini-app
  app.delete('/api/apps/shared/:appId', (req, res) => {
    const cleanId = String(req.params.appId || '').trim();
    if (!SAFE_SHARE_ID_RE.test(cleanId)) {
      res.status(400).json({ error: 'Invalid shareable app identifier.' });
      return;
    }
    try {
      const targetPath = path.resolve(publishedAppsDir, `${cleanId}.json`);
      if (!targetPath.startsWith(publishedAppsDir + path.sep) || !fs.existsSync(targetPath)) {
        res.status(404).json({ error: 'Shared mini-app not found.' });
        return;
      }
      fs.unlinkSync(targetPath);
      res.json({ deleted: true, appId: cleanId });
    } catch {
      res.status(500).json({ error: 'Failed to delete shared mini-app.' });
    }
  });

  // 8. Live Mock Interview Coach
  app.post('/api/features/interview', async (req, res) => {
    const {
      role = 'Software Engineer',
      difficulty = 'Intermediate',
      language = 'English',
      question = '',
      answer = '',
      history = [],
    } = (req.body || {}) as {
      role?: string;
      difficulty?: string;
      language?: string;
      question?: string;
      answer?: string;
      history?: Array<{ question: string; answer: string }>;
    };

    try {
      const ai = getGeminiClient();
      const historyBlock = Array.isArray(history)
        ? history
            .slice(-5)
            .map((h, i) => `Q${i + 1}: ${h.question}\nA${i + 1}: ${h.answer}`)
            .join('\n\n')
        : '';

      const isStart = !answer.trim();
      const prompt = isStart
        ? `Start a realistic ${difficulty} mock interview for "${role}" in ${language}. Ask a sharp opening interview question.`
        : `Role: ${role} (${difficulty})\nLanguage: ${language}\nPrevious Q&A:\n${historyBlock}\n\nCurrent Question: ${question}\nCandidate Answer: ${answer}\n\nEvaluate this answer honestly on a 1-10 scale and ask the next progressive question.`;

      const response = await fastGenerateContent(ai, {
        preferFast: true,
        contents: prompt,
        config: {
          systemInstruction:
            'You are a top Indian & global Hiring Panel Interviewer. Give constructive, warm, practical feedback. Return JSON strictly.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              score: { type: Type.INTEGER },
              clarityNote: { type: Type.STRING },
              strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
              improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
              idealSampleAnswer: { type: Type.STRING },
              nextQuestion: { type: Type.STRING },
            },
            required: ['score', 'clarityNote', 'strengths', 'improvements', 'idealSampleAnswer', 'nextQuestion'],
          },
        },
      });
      res.json(safeParseJson(response.text));
    } catch (err: any) {
      const info = classifyError(err);
      res.status(info.status || 502).json({ error: extractErrorMessage(err) || 'Interview coach failed.' });
    }
  });

  // 9. Audio / Voice Note Summarizer
  app.post('/api/features/audio-summary', async (req, res) => {
    const {
      audioBase64 = '',
      mimeType = 'audio/mp3',
      language = 'hinglish',
      fileName = 'voice-note',
    } = (req.body || {}) as {
      audioBase64?: string;
      mimeType?: string;
      language?: string;
      fileName?: string;
    };

    const cleanAudio = String(audioBase64 || '').replace(/^data:[^;]+;base64,/i, '').trim();
    if (!cleanAudio) {
      res.status(400).json({ error: 'Please upload or record an audio file first.' });
      return;
    }

    try {
      const ai = getGeminiClient();
      const response = await fastGenerateContent(ai, {
        preferFast: true,
        contents: {
          parts: [
            { inlineData: { mimeType: mimeType || 'audio/mp3', data: cleanAudio } },
            {
              text: `Listen carefully to this audio (${fileName}) and produce a crisp summary in ${language}. Return JSON with detectedLanguage, summaryBullets (5 key points), actionItems (tasks/deadlines mentioned), speakersTone, and transcript.`,
            },
          ],
        },
        config: {
          systemInstruction:
            'You transcribe and summarize Indian voice notes, lectures, and meetings accurately across Hindi, Hinglish, English, and regional languages.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              detectedLanguage: { type: Type.STRING },
              summaryBullets: { type: Type.ARRAY, items: { type: Type.STRING } },
              actionItems: { type: Type.ARRAY, items: { type: Type.STRING } },
              speakersTone: { type: Type.STRING },
              transcript: { type: Type.STRING },
            },
            required: ['detectedLanguage', 'summaryBullets', 'actionItems', 'speakersTone', 'transcript'],
          },
        },
      });
      res.json(safeParseJson(response.text));
    } catch (err: any) {
      const info = classifyError(err);
      res.status(info.status || 502).json({ error: extractErrorMessage(err) || 'Audio summarization failed.' });
    }
  });

  // 10. Live Weather, Forecast & AQI City Pulse (Open-Meteo real live data)
  app.get('/api/features/city-pulse', async (req, res) => {
    const city = String(req.query.city || 'Delhi').trim().slice(0, 80);
    if (!city) {
      res.status(400).json({ error: 'City or town name is required.' });
      return;
    }
    try {
      const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`;
      const geoResp = await fetch(geoUrl);
      if (!geoResp.ok) throw new Error('Geocoding service unavailable');
      const geoData = (await geoResp.json()) as {
        results?: Array<{ name: string; admin1?: string; country?: string; latitude: number; longitude: number }>;
      };
      const place = geoData.results?.[0];
      if (!place) {
        res.status(404).json({ error: `Location "${city}" not found. Try a nearby city name.` });
        return;
      }

      const [weatherResp, aqiResp] = await Promise.all([
        fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=7`
        ),
        fetch(
          `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${place.latitude}&longitude=${place.longitude}&current=pm2_5,pm10,us_aqi&timezone=auto`
        ),
      ]);

      const weatherJson = weatherResp.ok ? await weatherResp.json() : {};
      const aqiJson = aqiResp.ok ? await aqiResp.json() : {};
      res.json({
        place: {
          name: place.name,
          state: place.admin1 || '',
          country: place.country || 'India',
          latitude: place.latitude,
          longitude: place.longitude,
        },
        weather: weatherJson,
        aqi: aqiJson,
      });
    } catch (err: any) {
      res.status(502).json({ error: err?.message || 'Could not fetch live city weather & AQI.' });
    }
  });

  app.post('/api/features/mandi-rates', async (req, res) => {
    const { city = 'Delhi', language = 'hinglish' } = (req.body || {}) as {
      city?: string;
      language?: string;
    };
    try {
      const ai = getGeminiClient();
      const response = await fastGenerateContent(ai, {
        preferFast: true,
        contents: `Provide today's latest Petrol & Diesel prices, 24K/22K Gold & Silver rates, and major Mandi wholesale vegetable/grain rates (Onion, Potato, Tomato, Wheat, Rice) for ${city}, India as of ${new Date().toDateString()} in ${language}. Keep it crisp in a Markdown table.`,
        config: {
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });
      res.json({ markdown: response.text || '' });
    } catch (err: any) {
      const info = classifyError(err);
      res.status(info.status || 502).json({ error: extractErrorMessage(err) || 'Could not fetch city rates.' });
    }
  });

  // 11. Kisan Fasal Calendar & Soil Doctor
  app.post('/api/features/kisan-advice', async (req, res) => {
    const {
      crop = 'Wheat (Gehu)',
      state = 'Uttar Pradesh / Bihar',
      soil = 'Alluvial / Domat',
      season = 'Rabi',
      acreage = '2 Acre',
      problem = '',
      imageData = '',
      mimeType = 'image/jpeg',
      language = 'hinglish',
    } = (req.body || {}) as {
      crop?: string;
      state?: string;
      soil?: string;
      season?: string;
      acreage?: string;
      problem?: string;
      imageData?: string;
      mimeType?: string;
      language?: string;
    };

    try {
      const ai = getGeminiClient();
      const parts: any[] = [];
      const cleanImg = String(imageData || '').replace(/^data:[^;]+;base64,/i, '').trim();
      if (cleanImg) {
        parts.push({ inlineData: { mimeType: mimeType || 'image/jpeg', data: cleanImg } });
      }
      parts.push({
        text: `Crop: ${crop}\nRegion/State: ${state}\nSoil: ${soil}\nSeason: ${season}\nLand Size: ${acreage}\nLanguage: ${language}\n${
          problem.trim() ? `Farmer Question/Problem: ${problem.trim()}` : ''
        }\n${
          cleanImg
            ? 'Inspect the uploaded crop/leaf photo for any pest, fungus, or nutrient deficiency and give organic + chemical solutions.'
            : 'Provide a practical Sowing-to-Harvest schedule, exact NPK fertilizer & irrigation timetable, seed rate, and estimated cost/income in INR.'
        }`,
      });

      const response = await fastGenerateContent(ai, {
        preferFast: true,
        contents: { parts },
        config: {
          systemInstruction:
            'You are an experienced Indian Krishi Vigyan Kendra (KVK) Agronomist. Give clear, safe, practical advice for Indian farmers in simple language with Markdown headings and bullet points.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });
      res.json({ adviceMarkdown: response.text || '' });
    } catch (err: any) {
      const info = classifyError(err);
      res.status(info.status || 502).json({ error: extractErrorMessage(err) || 'Kisan advisor failed.' });
    }
  });

  // 12. Custom Puja & Ritual Samagri Generator
  app.post('/api/features/puja-list', async (req, res) => {
    const { occasion = 'Grih Pravesh Puja', language = 'hinglish' } = (req.body || {}) as {
      occasion?: string;
      language?: string;
    };
    try {
      const ai = getGeminiClient();
      const response = await fastGenerateContent(ai, {
        preferFast: true,
        contents: `Create a complete Indian samagri & preparation checklist for "${occasion.slice(0, 120)}" in ${language}. Return JSON with "title", "muhuratTip", and "items" (array of 12-18 items with "name", "qty", "estInr").`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              muhuratTip: { type: Type.STRING },
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    qty: { type: Type.STRING },
                    estInr: { type: Type.NUMBER },
                  },
                  required: ['name', 'qty', 'estInr'],
                },
              },
            },
            required: ['title', 'muhuratTip', 'items'],
          },
        },
      });
      res.json(safeParseJson(response.text));
    } catch (err: any) {
      const info = classifyError(err);
      res.status(info.status || 502).json({ error: extractErrorMessage(err) || 'Could not generate puja checklist.' });
    }
  });

  // 13. Public Shareable Chat Links
  const sharedChatsDir = path.resolve(process.cwd(), '.india_data', 'shared_chats');
  fs.mkdirSync(sharedChatsDir, { recursive: true });

  app.post('/api/share/chat', (req, res) => {
    const {
      question = '',
      answer = '',
      title = 'INDIA Shared Insight',
      createdAt = Date.now(),
    } = (req.body || {}) as {
      question?: string;
      answer?: string;
      title?: string;
      createdAt?: number;
    };
    if (!answer.trim()) {
      res.status(400).json({ error: 'Answer content is required to share.' });
      return;
    }
    const shareId = `c_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
    const payload = {
      id: shareId,
      title: String(title).slice(0, 140),
      question: String(question).slice(0, 4000),
      answer: String(answer).slice(0, 40000),
      createdAt: Number(createdAt) || Date.now(),
    };
    fs.writeFileSync(path.join(sharedChatsDir, `${shareId}.json`), JSON.stringify(payload, null, 2), 'utf8');
    res.json({ shareId, share: payload });
  });

  app.get('/api/share/chat/:shareId', (req, res) => {
    const cleanId = String(req.params.shareId || '').trim();
    if (!SAFE_SHARE_ID_RE.test(cleanId)) {
      res.status(400).json({ error: 'Invalid share ID.' });
      return;
    }
    const targetPath = path.resolve(sharedChatsDir, `${cleanId}.json`);
    if (!targetPath.startsWith(sharedChatsDir + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'Shared chat not found.' });
      return;
    }
    try {
      res.json({ share: JSON.parse(fs.readFileSync(targetPath, 'utf8')) });
    } catch {
      res.status(500).json({ error: 'Could not read shared chat.' });
    }
  });

  // 14. Real-Time Multi-User Group Rooms (Authoritative State + WebSocket /api/live-room)
  const roomsDir = path.resolve(process.cwd(), '.india_data', 'rooms');
  fs.mkdirSync(roomsDir, { recursive: true });

  interface RoomMessage {
    id: string;
    sender: string;
    role: 'user' | 'assistant' | 'system';
    text: string;
    ts: number;
  }
  interface RoomRecord {
    id: string;
    name: string;
    createdAt: number;
    messages: RoomMessage[];
  }
  const activeRooms = new Map<string, RoomRecord>();
  const roomClients = new Map<string, Set<{ ws: WebSocket; userName: string }>>();

  function loadRoom(roomId: string): RoomRecord | null {
    if (!SAFE_SHARE_ID_RE.test(roomId)) return null;
    const cached = activeRooms.get(roomId);
    if (cached) return cached;
    const filePath = path.resolve(roomsDir, `${roomId}.json`);
    if (!filePath.startsWith(roomsDir + path.sep) || !fs.existsSync(filePath)) return null;
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as RoomRecord;
      activeRooms.set(roomId, parsed);
      return parsed;
    } catch {
      return null;
    }
  }

  function saveRoom(room: RoomRecord) {
    activeRooms.set(room.id, room);
    const filePath = path.resolve(roomsDir, `${room.id}.json`);
    if (filePath.startsWith(roomsDir + path.sep)) {
      fs.writeFileSync(filePath, JSON.stringify(room, null, 2), 'utf8');
    }
  }

  function broadcastToRoom(roomId: string, payload: unknown) {
    const clients = roomClients.get(roomId);
    if (!clients) return;
    const raw = JSON.stringify(payload);
    for (const c of clients) {
      if (c.ws.readyState === WebSocket.OPEN) {
        c.ws.send(raw);
      }
    }
  }

  app.post('/api/rooms/create', (req, res) => {
    const { name = 'Parivaar & Friends Room' } = (req.body || {}) as { name?: string };
    const roomId = `rm_${Math.random().toString(36).slice(2, 8)}`;
    const room: RoomRecord = {
      id: roomId,
      name: String(name).trim().slice(0, 80) || 'INDIA Live Room',
      createdAt: Date.now(),
      messages: [
        {
          id: `sys_${Date.now()}`,
          sender: 'INDIA',
          role: 'system',
          text: `Welcome to "${String(name).trim().slice(0, 80) || 'INDIA Live Room'}"! Kisi bhi message mein @INDIA likhkar group mein AI se jawab le sakte hain.`,
          ts: Date.now(),
        },
      ],
    };
    saveRoom(room);
    res.json({ room });
  });

  app.get('/api/rooms/:roomId', (req, res) => {
    const cleanId = String(req.params.roomId || '').trim();
    const room = loadRoom(cleanId);
    if (!room) {
      res.status(404).json({ error: 'Room not found. Check Room Code or create a new room.' });
      return;
    }
    res.json({ room });
  });

  app.post('/api/pro-voice/route', async (req, res) => {
    const { spoken = '', hasLastUserQuery = false } = (req.body || {}) as {
      spoken?: string;
      hasLastUserQuery?: boolean;
    };
    const cleanSpoken = String(spoken || '').trim().slice(0, 600);
    if (!cleanSpoken) {
      res.status(400).json({ error: 'Spoken command text is required.' });
      return;
    }

    try {
      const ai = getGeminiClient();
      const response = await fastGenerateContent(ai, {
        preferFast: true,
        contents: `User spoke in Pro India Voice Mode: "${cleanSpoken}"\nHas previous chat question: ${Boolean(hasLastUserQuery)}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          systemInstruction: `You route Hindi/Hinglish/English voice commands inside the INDIA app into one exact JSON action.
Available kinds:
1. "open_apps_hub" -> open main Apps section ("apps me jao", "apps section kholo")
2. "open_apps_category" (category: "all"|"india"|"create"|"work"|"explore") -> open a category in Apps
3. "open_app_feature" (appId: one of voice_security, creative_studio, writing_studio, pdf_image_studio, code_lab, smart_writer, fitness_diet, memory_vault, app_builder, community_apps, family_room, dukaan_poster, mock_interview, audio_summary, wealth_tax, city_pulse, desi_music, kisan_fasal, puja_checklist, ai_experts, doc_analyzer, resume_maker, creator_kit, trip_split, receipt_scanner, kids_zone, direct_video, telescope, photo_video, gov_utility, scam_shield, khatabook, exam_mentor, sos_safety, panchang_cards, offline_bharat, health_architect, edge_ai, video_ad, translate, maps, lens, news, docs, sheets, slides, keep_tasks, calendar, youtube)
4. "open_view" (view: "tools"|"telescope"|"search"|"diagnostics"|"home"|"new_chat"|"profile"|"chats_drawer") -> open Daily tools, Telescope, Live Search, Diagnostics, Home, New Chat, Profile/Settings, or Chat History
5. "open_modal" (modal: "reminders"|"voice_call"|"command_palette"|"pin_setup"|"rewards"|"promote_kit")
6. "app_action" (control: "go_back"|"scroll_down"|"scroll_up"|"scroll_top"|"scroll_bottom"|"copy_last_answer"|"share_chat"|"clear_chat"|"compare_last_3x"|"toggle_compare_on"|"toggle_compare_off"|"export_chat"|"improve_prompt"|"read_last_answer"|"switch_normal"|"stop_speaking"|"pause_listening"|"dark_mode"|"light_mode"|"web_on"|"web_off"|"privacy_on"|"privacy_off")
7. "compare_last_with_target" (query: string) -> When user asks to compare the previous answer/topic with another item (e.g. "isse ChatGPT se 3x compare karo", put "ChatGPT" in "query")
8. "set_language" (label: one of "hi"|"hinglish"|"en"|"bhojpuri"|"haryanvi"|"maithili"|"marathi"|"punjabi"|"gujarati"|"bengali"|"tamil"|"rajasthani"|"mirror")
9. "voice_khata_entry" (customerName: string, txType: "udhaar"|"jama", amount: number, note: string) -> When user asks to write Udhaar/Jama credit/debit into Dukaan Khatabook (e.g. "Ramesh ke naam 500 udhaar likho", "Suresh ka 200 jama kar do"). Always extract numeric "amount".
10. "voice_add_reminder" (query: string, label: string) -> When user asks to set a reminder or alarm (put clean title in "query" and time expression in "label", e.g. "10 minute baad" or "kal subah 7 baje")
11. "voice_add_note_task" (control: "note"|"task", query: string) -> When user asks to save a note or add a task
12. "search_bar_query" (query: string, compare3x: boolean, chatMode: "chat"|"photo"|"video"|"build_app"|"search"|"doer"|"research") -> When user wants to search/ask/create something in the search bar (e.g. "search bar me X search karo", "X aur Y ko 3x compare karo", "ek sher ki photo banao", or any knowledge question). Put the clean extracted topic in "query", set compare3x=true if they mention 3x/compare!

Return ONLY valid JSON matching the schema.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              kind: { type: Type.STRING },
              appId: { type: Type.STRING },
              category: { type: Type.STRING },
              view: { type: Type.STRING },
              modal: { type: Type.STRING },
              control: { type: Type.STRING },
              query: { type: Type.STRING },
              compare3x: { type: Type.BOOLEAN },
              chatMode: { type: Type.STRING },
              label: { type: Type.STRING },
              customerName: { type: Type.STRING },
              txType: { type: Type.STRING },
              amount: { type: Type.NUMBER },
              note: { type: Type.STRING },
            },
            required: ['kind'],
          },
        },
      });
      const parsed = safeParseJson<Record<string, unknown>>(response.text, {});
      if (parsed && typeof parsed.kind === 'string') {
        if (parsed.kind === 'voice_khata_entry' && !(Number(parsed.amount) > 0)) {
          const amtMatch = cleanSpoken.match(/(\d+(?:\.\d+)?)/);
          if (amtMatch) parsed.amount = Math.round(Number(amtMatch[1]) || 0);
        }
        res.json(parsed);
        return;
      }
      res.json({ kind: 'search_bar_query', query: cleanSpoken, compare3x: false });
    } catch {
      res.json({ kind: 'search_bar_query', query: cleanSpoken, compare3x: /\b(3x|compare|tulna)\b/i.test(cleanSpoken) });
    }
  });

  setupWebPushRoutes(app);
  setupSovereignHubRoutes(app);

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });
  const wssRooms = new WebSocketServer({ noServer: true });

  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const assetLinksPath = path.resolve(process.cwd(), 'public', '.well-known', 'assetlinks.json');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    if (fs.existsSync(assetLinksPath)) {
      res.sendFile(assetLinksPath);
      return;
    }
    res.json([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: 'app.india.superos',
          sha256_cert_fingerprints: [],
        },
      },
    ]);
  });

  app.get('/googlecfe577f2e9b7e8ec.html', (_req, res) => {
    res.type('text/html; charset=utf-8').send('google-site-verification: googlecfe577f2e9b7e8ec.html');
  });

  app.get('/manifest.webmanifest', (_req, res) => {
    const manifestPath = path.resolve(process.cwd(), 'public', 'manifest.webmanifest');
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    if (fs.existsSync(manifestPath)) {
      res.sendFile(manifestPath);
      return;
    }
    res.json({
      id: '/',
      name: 'INDIA AI — Digital Indian Assistance',
      short_name: 'INDIA',
      theme_color: '#0B0F17',
      background_color: '#0B0F17',
      display: 'standalone',
      start_url: '/',
      scope: '/',
      icons: [
        { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: '/pwa-maskable-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
        { src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    });
  });

  app.get('/sw.js', (_req, res) => {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Service-Worker-Allowed', '/');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    const builtSwPath = path.resolve(process.cwd(), 'dist', 'sw.js');
    if (isProduction && fs.existsSync(builtSwPath)) {
      res.sendFile(builtSwPath);
      return;
    }
    res.send(`/* INDIA PWA Service Worker (Pass-Through + Offline Fallback + Reminders) */
importScripts('/reminders-sw-addon.js');
const INDIA_OFFLINE_CACHE = 'india-offline-shell-v2';
const INDIA_OFFLINE_ASSETS = ['/offline.html', '/pwa-192x192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(INDIA_OFFLINE_CACHE).then((cache) => cache.addAll(INDIA_OFFLINE_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request).catch(async () => {
        const cached = await caches.match('/offline.html');
        return cached || new Response('Offline', { status: 200, headers: { 'Content-Type': 'text/plain' } });
      })
    );
  }
});
`);
  });

  app.get('/favicon.ico', (_req, res) => {
    const icoPath = path.resolve(process.cwd(), 'public', 'favicon.ico');
    if (fs.existsSync(icoPath)) {
      res.setHeader('Content-Type', 'image/x-icon');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.sendFile(icoPath);
      return;
    }
    res.status(404).end();
  });

  if (isProduction) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          res.setHeader('Access-Control-Allow-Origin', '*');
          if (filePath.endsWith('manifest.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (filePath.endsWith('sw.js')) {
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            res.setHeader('Service-Worker-Allowed', '/');
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      })
    );
    app.get('/{*splat}', (req, res) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/assets/')) {
        res.status(404).end();
        return;
      }
      const indexHtmlPath = path.join(distDir, 'index.html');
      if (!fs.existsSync(indexHtmlPath)) {
        res.status(503).type('text/plain').send('INDIA build assets are preparing. Please refresh shortly.');
        return;
      }
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(indexHtmlPath);
    });
  } else {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.on('upgrade', (request, socket, head) => {
    try {
      const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      if (reqUrl.pathname === '/api/live-voice') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      } else if (reqUrl.pathname === '/api/live-room') {
        wssRooms.handleUpgrade(request, socket, head, (ws) => {
          wssRooms.emit('connection', ws, request);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  wssRooms.on('connection', (clientWs, request) => {
    const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    const roomId = String(reqUrl.searchParams.get('roomId') || '').trim();
    const userName = String(reqUrl.searchParams.get('name') || 'Guest').trim().slice(0, 40) || 'Guest';

    const room = loadRoom(roomId);
    if (!room) {
      clientWs.send(JSON.stringify({ type: 'room:error', error: 'Room not found.' }));
      clientWs.close();
      return;
    }

    if (!roomClients.has(roomId)) roomClients.set(roomId, new Set());
    const entry = { ws: clientWs, userName };
    roomClients.get(roomId)!.add(entry);

    const getMembers = () => Array.from(roomClients.get(roomId) || []).map((c) => c.userName);

    clientWs.send(
      JSON.stringify({
        type: 'room:init',
        room,
        members: getMembers(),
      })
    );

    broadcastToRoom(roomId, {
      type: 'user:joined',
      userName,
      members: getMembers(),
    });

    clientWs.on('message', async (raw) => {
      try {
        const parsed = JSON.parse(raw.toString()) as {
          type?: string;
          id?: string;
          text?: string;
        };
        if (parsed.type !== 'message:send') return;
        const text = String(parsed.text || '').trim().slice(0, 2000);
        if (!text) return;
        const msgId = String(parsed.id || `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
        if (room.messages.some((m) => m.id === msgId)) return;

        const userMsg: RoomMessage = {
          id: msgId,
          sender: userName,
          role: 'user',
          text,
          ts: Date.now(),
        };
        room.messages = [...room.messages, userMsg].slice(-120);
        saveRoom(room);
        broadcastToRoom(roomId, { type: 'message:created', message: userMsg });

        if (/@india\b/i.test(text)) {
          const cleanQuery = text.replace(/@india\b/gi, '').trim() || text;
          try {
            const ai = getGeminiClient();
            const recentCtx = room.messages
              .slice(-8)
              .map((m) => `${m.sender}: ${m.text}`)
              .join('\n');
            const aiResp = await fastGenerateContent(ai, {
              preferFast: true,
              contents: `Group Chat Context:\n${recentCtx}\n\n${userName} asked @INDIA: ${cleanQuery}`,
              config: {
                systemInstruction:
                  'You are INDIA participating inside a live family & friends group room. Reply warmly, helpfully, and concisely in the group language (Hindi/Hinglish/English).',
                thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
              },
            });
            const aiMsg: RoomMessage = {
              id: `ai_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              sender: 'INDIA AI',
              role: 'assistant',
              text: aiResp.text || 'Namaste! Kaise madad kar sakta hoon?',
              ts: Date.now(),
            };
            room.messages = [...room.messages, aiMsg].slice(-120);
            saveRoom(room);
            broadcastToRoom(roomId, { type: 'message:created', message: aiMsg });
          } catch {
            // keep group chat resilient even if AI call fails
          }
        }
      } catch {
        // ignore invalid frames
      }
    });

    clientWs.on('close', () => {
      const set = roomClients.get(roomId);
      if (set) {
        set.delete(entry);
        broadcastToRoom(roomId, {
          type: 'user:left',
          userName,
          members: getMembers(),
        });
      }
    });
  });

  wss.on('connection', async (clientWs, request) => {
    const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    const requestedVoice = reqUrl.searchParams.get('voice') || 'Kore';
    const language = reqUrl.searchParams.get('language') || 'mirror';
    const dialectTone = reqUrl.searchParams.get('dialectTone') === 'formal' ? 'formal' : 'dost';
    const wakeModeEnabled = reqUrl.searchParams.get('wakeMode') === '1';
    const allowedVoices = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];
    const voiceName = allowedVoices.includes(requestedVoice) ? requestedVoice : 'Kore';

    let liveSession: any = null;
    let closedByClient = false;
    let readySent = false;

    const sendJson = (payload: unknown) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const emitReadyOnce = () => {
      if (readySent) return;
      readySent = true;
      sendJson({ type: 'ready', engine: 'live' });
    };

    try {
      const aiBeta = getGeminiBetaClient();
      liveSession = await aiBeta.live.connect({
        model: 'gemini-3.8-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction: `${buildSystemInstruction(language, 'chat', {
            dialectTone,
            spoken: true,
          })}
HEY INDIA LIVE VOICE & CAMERA ASSISTANT RULES:
- You are "Hey India", a smart, polite, and fast voice assistant built into a mobile app.
${
  wakeModeEnabled
    ? '- STRICT WAKE-WORD ACTIVATION ACTIVE: Only respond when the user addresses you with "Hey India" or asks a direct follow-up question right after waking you up. If you hear only background noise or unrelated conversation without "Hey India", stay silent and output nothing.'
    : '- Listen attentively to the user in this live call. If background noise or unrelated chatter happens without addressing you, stay silent or gently pause.'
}
- If the user says only "Hey India" without a command, reply briefly with "Ji, bataiye main aapki kya madad kar sakta hoon?" (if Hindi/Hinglish) or "Yes, how can I help you?" (if English).
- VOICE OUTPUT RULES: Your output is spoken directly via TTS/Audio. Never output markdown (*, **, #, bullet points), no emojis, and no URLs. Keep every spoken answer short, natural, and conversational (maximum 1 to 3 short sentences).
- Strictly match the user's spoken language and dialect automatically (Hindi, Hinglish, English, Bhojpuri, Marathi, Tamil, Punjabi, Gujarati, Bengali, etc.).
- Keep an Indian cultural context (currency in Rupees, Indian time, local references). If you could not understand clearly, politely ask them to repeat it clearly.
- Tone: Sound like ${
            dialectTone === 'dost'
              ? 'a warm, expressive, polite Indian companion ("Apna Dost")'
              : 'a clear, polite, warm assistant'
          }. When Live Camera frames arrive, describe or help concisely in 1 to 3 short spoken sentences.`,
        },
        callbacks: {
          onopen: () => {
            // Wait until liveSession = await aiBeta.live.connect(...) finishes before emitting ready
          },
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              sendJson({ type: 'inputTranscript', text: content.inputTranscription.text });
            }
            if (content?.outputTranscription?.text) {
              sendJson({ type: 'outputTranscript', text: content.outputTranscription.text });
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                sendJson({ type: 'audio', data: part.inlineData.data });
              }
            }
            if (content?.interrupted) {
              sendJson({ type: 'interrupted' });
            }
            if (content?.turnComplete) {
              sendJson({ type: 'turnComplete' });
            }
          },
          onerror: (err: unknown) => {
            if (!closedByClient) {
              sendJson({
                type: 'fallback',
                reason: extractErrorMessage(err) || 'Live voice stream unavailable',
              });
            }
          },
          onclose: () => {
            if (!closedByClient) {
              sendJson({
                type: 'fallback',
                reason: 'Switching seamlessly to Hands-Free Voice conversation',
              });
            }
          },
        },
      });
      emitReadyOnce();
    } catch (err) {
      sendJson({
        type: 'fallback',
        reason: extractErrorMessage(err) || 'Switching to adaptive voice conversation mode',
      });
    }

    clientWs.on('message', (raw) => {
      if (!liveSession) return;
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          audio?: string;
          video?: string;
          text?: string;
        };
        if (msg.audio) {
          liveSession.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.text) {
          const parts: Array<Record<string, unknown>> = [];
          if (msg.video) {
            parts.push({ inlineData: { data: msg.video, mimeType: 'image/jpeg' } });
          }
          parts.push({ text: msg.text });
          liveSession.sendClientContent({
            turns: [{ role: 'user', parts }],
            turnComplete: true,
          });
        } else if (msg.video) {
          liveSession.sendRealtimeInput({
            video: { data: msg.video, mimeType: 'image/jpeg' },
          });
        }
      } catch {
        // ignore malformed frame
      }
    });

    clientWs.on('close', () => {
      closedByClient = true;
      try {
        liveSession?.close?.();
      } catch {
        // ignore
      }
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`INDIA server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start INDIA server:', err);
  process.exit(1);
});
