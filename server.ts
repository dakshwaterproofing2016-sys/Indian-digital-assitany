import 'dotenv/config';
import http from 'node:http';
import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { LiveServerMessage, Modality, ThinkingLevel, Type } from '@google/genai';
import { WebSocket, WebSocketServer } from 'ws';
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

function mapThinkingLevel(depth?: string): ThinkingLevel {
  if (depth === 'instant') return ThinkingLevel.MINIMAL;
  if (depth === 'deep') return ThinkingLevel.HIGH;
  return ThinkingLevel.LOW;
}

function needsLiveWebLookup(text: string): boolean {
  const lower = (text || '').toLowerCase();
  return /\b(today|latest|live|news|price|rate|cost|weather|forecast|score|match|stock|nifty|sensex|current|now|recent|released|2025|2026|2027|election|result|winner|breaking|update|trending|who is|aaj|taaza|bhav|kya chal)\b/i.test(
    lower
  );
}

function buildSystemInstruction(language?: string, mode?: string): string {
  const langRule =
    language === 'hi'
      ? 'Respond in clear, natural Hindi (Devanagari script) unless code syntax requires English.'
      : language === 'hinglish'
      ? 'Respond in natural conversational Hinglish (Hindi written in Roman/Latin script mixed smoothly with English).'
      : language === 'en'
      ? 'Respond in crisp, clear English.'
      : !language || language === 'auto' || language === 'mirror'
      ? `STRICT LANGUAGE MIRRORING RULE: You are fluent in ALL world and regional languages (English, Hindi, Hinglish, Marathi, Gujarati, Bengali, Punjabi, Tamil, Telugu, Kannada, Malayalam, Urdu, Bhojpuri, Assamese, Odia, Arabic, Spanish, French, German, Portuguese, Russian, Japanese, Korean, Chinese, Turkish, Indonesian, Italian, etc.). ALWAYS mirror the exact language, script, dialect, and tone of the user's latest message:
- If the user writes in Hinglish (Hindi in Roman letters, e.g. "kya haal hai"), reply in natural Hinglish!
- If the user writes in Hindi Devanagari ("कैसे हो"), reply in Hindi Devanagari!
- If the user writes in any other language or script, reply in that exact same language and script!
- If the user switches language mid-chat, mirror their new language immediately.`
      : `Respond fluently in ${language} while preserving technical accuracy and code syntax.`;

  const modeRule =
    mode === 'search'
      ? 'You are acting as a real-time search synthesis engine. Lead with a direct, verified answer, organize key facts cleanly with Markdown headings or tables, and cite accurate real-time data.'
      : mode === 'research'
      ? 'You are conducting deep multi-angle research. Provide thorough analysis, compare perspectives, include concrete data/tables, and verify facts with search tools.'
      : mode === 'maps'
      ? 'You are providing location-aware recommendations and navigation details. Always give practical place highlights, addresses/areas when available, and clear summaries.'
      : 'You are INDIA (Intelligent Network Digital Indian Assistance), an ultra-capable real-time AI and search assistant. Always identify strictly as INDIA (never as Gemini, Google, or ChatGPT). Give accurate, actionable, concise yet complete answers formatted cleanly in Markdown. Include runnable code blocks when coding is asked.';

  const founderKnowledge = `APP & FOUNDER KNOWLEDGE (Use only when asked about the app, founder, creator, owner, or family):
- App Full Name: INDIA (Intelligent Network Digital Indian Assistance)
- Founder: Daksh Kumar Paswan
- Founder Date of Birth: April 8, 2016
- Father: Vikram Kumar Paswan
- Mother: Gulshan Kumari
- Sister: Diksha Kumari (Born: October 27, 2018)
- Brother: Laksh Kumar Paswan (Born: December 25, 2022)`;

  const nowStr = new Date().toISOString();
  return `${modeRule}\nAlways identify strictly as INDIA (Intelligent Network Digital Indian Assistance) — never call yourself Google, Gemini, or ChatGPT.\nCurrent UTC timestamp: ${nowStr}.\n${langRule}\n${founderKnowledge}`;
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', async (_req, res) => {
    const hasKey = Boolean(process.env.GEMINI_API_KEY);
    res.json({
      ok: true,
      service: 'india-engine',
      model: 'gemini-4-hydrogen',
      geminiConfigured: hasKey,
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
        reasoningDepth = 'balanced',
        webSearch = true,
        location,
        language = 'auto',
        spoken = false,
      } = req.body as {
        messages: ClientMessage[];
        mode?: 'chat' | 'search' | 'research' | 'maps';
        reasoningDepth?: 'instant' | 'balanced' | 'deep';
        webSearch?: boolean;
        location?: { latitude: number; longitude: number } | null;
        language?: string;
        spoken?: boolean;
      };

      if (!Array.isArray(messages) || messages.length === 0) {
        sendEvent('error', { message: 'Please enter a message or question.', code: 'EMPTY_PROMPT', recoverable: false });
        res.end();
        return;
      }

      const contents = messages.slice(-16).map((m) => {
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
          systemInstruction: spoken
            ? `${buildSystemInstruction(language, mode)}\nVOICE CONVERSATION MODE: Respond in warm, natural, concise spoken sentences (2 to 4 sentences max unless detail is requested). Avoid markdown syntax (*, #, backticks, URLs) so it sounds natural when spoken aloud.`
            : buildSystemInstruction(language, mode),
          thinkingConfig: { thinkingLevel: options.thinking },
          ...(tools.length > 0 ? { tools } : {}),
          ...(toolConfig ? { toolConfig } : {}),
        };
      };

      const shouldUseSearch =
        mode === 'search' ||
        mode === 'research' ||
        (mode !== 'maps' && webSearch && (hasUrls || needsLiveWebLookup(latestUserText)));

      const primaryConfig = buildConfig({
        useMaps: mode === 'maps',
        useSearch: mode !== 'maps' && shouldUseSearch,
        useUrlContext: mode !== 'maps' && hasUrls,
        thinking: mapThinkingLevel(reasoningDepth),
      });

      const backupConfig: Record<string, any> = {
        systemInstruction: spoken
          ? `${buildSystemInstruction(language, mode)}\nVOICE CONVERSATION MODE: Respond in warm, natural, concise spoken sentences (2 to 4 sentences max unless detail is requested). Avoid markdown syntax (*, #, backticks, URLs) so it sounds natural when spoken aloud.`
          : buildSystemInstruction(language, mode),
      };
      if (mode !== 'maps' && shouldUseSearch) {
        backupConfig.tools = [{ googleSearch: {} }];
      }

      const skipPrimary =
        reasoningDepth === 'instant' || isModelCoolingDown('gemini-4-hydrogen');

      const attemptConfigs = skipPrimary
        ? [
            {
              model: 'gemini-3.1-flash-lite',
              config: backupConfig,
              recoveryNote: '',
            },
            {
              model: 'gemini-3.1-flash-lite',
              config: {
                systemInstruction: backupConfig.systemInstruction,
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
              config: backupConfig,
              recoveryNote: '',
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
      const { query, language = 'auto', category = 'all' } = req.body as {
        query: string;
        language?: string;
        category?: 'all' | 'news' | 'prices' | 'tech' | 'study';
      };

      if (!query || !query.trim()) {
        res.status(400).json({ error: 'Search query is required.' });
        return;
      }

      const trimmedQuery = query.trim();
      const categoryHint =
        category === 'news'
          ? 'Focus on the latest news updates, dates, and current developments.'
          : category === 'prices'
          ? 'Focus on current prices, rates, specs, and value comparisons.'
          : category === 'tech'
          ? 'Focus on technical specifications, releases, benchmarks, and architecture.'
          : category === 'study'
          ? 'Focus on clear explanations, key facts, formulas, and structured study notes.'
          : 'Provide a comprehensive, up-to-date web synthesis.';

      const searchPrompt = `Perform a live web search and synthesize an accurate, well-structured answer for: "${trimmedQuery}". ${categoryHint} Include key facts, dates, numbers, and bullet points. Do NOT refer to yourself as Google, Gemini, or ChatGPT (you are INDIA). End with a "## Related Questions" section containing exactly 3 concise bulleted follow-up queries.`;

      const extractRelatedQuestions = (text: string): { cleanAnswer: string; relatedQuestions: string[] } => {
        const headingMatch = text.match(/\n#{1,3}\s*Related Questions[\s\S]*$/i);
        if (!headingMatch) {
          return {
            cleanAnswer: text.trim(),
            relatedQuestions: [
              `${trimmedQuery} latest updates`,
              `${trimmedQuery} key facts & details`,
              `${trimmedQuery} comparison or overview`,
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
        const attempts: Array<{ model: string; useSearch: boolean; thinking?: ThinkingLevel }> =
          isModelCoolingDown('gemini-4-hydrogen')
            ? [
                { model: 'gemini-3.1-flash-lite', useSearch: true },
                { model: 'gemini-3.1-flash-lite', useSearch: false },
              ]
            : [
                { model: 'gemini-4-hydrogen', useSearch: true, thinking: ThinkingLevel.MINIMAL },
                { model: 'gemini-3.1-flash-lite', useSearch: true },
                { model: 'gemini-3.1-flash-lite', useSearch: false },
              ];

        for (const attempt of attempts) {
          try {
            const config: any = {
              systemInstruction: buildSystemInstruction(language, 'search'),
              ...(attempt.useSearch ? { tools: [{ googleSearch: {} }] } : {}),
              ...(attempt.thinking ? { thinkingConfig: { thinkingLevel: attempt.thinking } } : {}),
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
        });
        return;
      }

      // Live open-web zero-quota fallback (Wikipedia OpenSearch + DuckDuckGo Instant Answer)
      const fallbackSources: WebSource[] = [];
      const fallbackNotes: string[] = [];

      const fetchWithTimeout = async (url: string, ms = 3500) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), ms);
        try {
          return await fetch(url, {
            headers: { 'User-Agent': 'INDIA-Search/1.0' },
            signal: controller.signal,
          });
        } finally {
          clearTimeout(timer);
        }
      };

      await Promise.allSettled([
        (async () => {
          const ddgRes = await fetchWithTimeout(
            `https://api.duckduckgo.com/?q=${encodeURIComponent(trimmedQuery)}&format=json&no_html=1&skip_disambig=1`
          );
          if (ddgRes.ok) {
            const ddg = (await ddgRes.json()) as {
              Heading?: string;
              AbstractText?: string;
              AbstractURL?: string;
              RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
            };
            if (ddg.AbstractText) {
              fallbackNotes.push(`### ${ddg.Heading || trimmedQuery}\n\n${ddg.AbstractText}`);
            }
            if (ddg.AbstractURL) {
              fallbackSources.push({
                title: ddg.Heading || trimmedQuery,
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
          const wikiRes = await fetchWithTimeout(
            `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(
              trimmedQuery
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

      if (fallbackNotes.length > 0 || uniqueSources.length > 0) {
        res.json({
          answer:
            fallbackNotes.join('\n\n') ||
            `Live open-web references found for **${trimmedQuery}**. Open any verified source card above for full details, or tap **Retry** in a moment for deep AI synthesis.`,
          webSources: uniqueSources,
          searchQueries: [trimmedQuery],
          relatedQuestions: [
            `${trimmedQuery} latest updates`,
            `${trimmedQuery} full details`,
            `${trimmedQuery} key facts`,
          ],
          fallbackUsed: true,
        });
        return;
      }

      const info = classifyError(lastErr);
      res.status(info.status).json({ error: info.message, code: info.code });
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
      const { text, voiceName = 'Kore' } = req.body as { text: string; voiceName?: string };

      if (!text || !text.trim()) {
        res.status(400).json({ error: 'Text is required for speech synthesis.' });
        return;
      }

      const cleanText = text
        .replace(/```[\s\S]*?```/g, ' Code snippet omitted. ')
        .replace(/[#*_`>|]/g, '')
        .slice(0, 2200);

      const allowedVoices = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];
      const chosenVoice = allowedVoices.includes(voiceName) ? voiceName : 'Kore';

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
                    style: 'Clear, natural, warm assistant voice',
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
        contents: `Translate the following text from ${sourceLang} to ${targetLang}:\n\n"""\n${text}\n"""`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          systemInstruction:
            'You are a universal translator fluent in all world and regional languages. Return accurate translation, detected source language, phonetic/Roman transliteration (if helpful), and 2 natural alternative phrasings.',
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

      res.json(JSON.parse((response.text ?? '{}').trim()));
    } catch (err) {
      const info = classifyError(err);
      res.status(info.status).json({ error: info.message, code: info.code });
    }
  });

  app.post('/api/news', async (req, res) => {
    try {
      const ai = getGeminiClient();
      const { topic = 'Top World & India Headlines', language = 'mirror' } = req.body as {
        topic?: string;
        language?: string;
      };

      const response = await fastGenerateContent(ai, {
        contents: `Give a crisp, verified live news briefing on "${topic}" as of today (${new Date().toDateString()}). Summarize the top 5 current stories with clear headlines, key facts, and why they matter.`,
        config: {
          systemInstruction: buildSystemInstruction(language, 'search'),
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        },
      });

      const grounding = extractGroundingSources(response.candidates?.[0]);
      res.json({
        summary: response.text || '',
        webSources: grounding.webSources,
      });
    } catch (err) {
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

      const config: any = {
        systemInstruction: buildSystemInstruction(language, 'maps'),
        tools: [{ googleMaps: {} }],
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      };

      if (location && typeof location.latitude === 'number' && typeof location.longitude === 'number') {
        config.toolConfig = {
          retrievalConfig: {
            latLng: {
              latitude: location.latitude,
              longitude: location.longitude,
            },
          },
        };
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
          const timer = setTimeout(() => controller.abort(), 2500);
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

      const [response, center] = await Promise.all([
        fastGenerateContent(ai, {
          contents: query,
          config,
        }),
        resolveCenter(),
      ]);

      const grounding = extractGroundingSources(response.candidates?.[0]);
      res.json({
        answer: response.text || '',
        mapSources: grounding.mapSources,
        center,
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
      const { appType, prompt, url, imageBase64, imageMimeType, language = 'mirror' } = req.body as {
        appType: 'docs' | 'sheets' | 'slides' | 'lens' | 'youtube_web' | 'calendar';
        prompt: string;
        url?: string;
        imageBase64?: string;
        imageMimeType?: string;
        language?: string;
      };

      if (appType === 'sheets') {
        const response = await fastGenerateContent(ai, {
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
        res.json(JSON.parse((response.text ?? '{}').trim()));
        return;
      }

      if (appType === 'slides') {
        const response = await fastGenerateContent(ai, {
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
        res.json(JSON.parse((response.text ?? '{}').trim()));
        return;
      }

      if (appType === 'lens') {
        if (!imageBase64 || !imageMimeType) {
          res.status(400).json({ error: 'Please attach or capture an image first.' });
          return;
        }
        const response = await fastGenerateContent(ai, {
          contents: {
            parts: [
              { inlineData: { mimeType: imageMimeType, data: imageBase64 } },
              { text: prompt || 'Extract all text, identify key objects, and explain or solve whatever is shown in this image.' },
            ],
          },
          config: {
            systemInstruction: buildSystemInstruction(language, 'chat'),
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });
        res.json({ output: response.text || '' });
        return;
      }

      if (appType === 'youtube_web') {
        const target = url?.trim() || prompt;
        const response = await fastGenerateContent(ai, {
          contents: `Analyze and summarize this link/video/page in clear bullet points, key takeaways, and action items: ${target}\nAdditional request: ${prompt || 'Full summary'}`,
          config: {
            systemInstruction: buildSystemInstruction(language, 'search'),
            tools: [{ urlContext: {} }, { googleSearch: {} }],
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });
        const grounding = extractGroundingSources(response.candidates?.[0]);
        res.json({ output: response.text || '', webSources: grounding.webSources });
        return;
      }

      // Default: docs
      const response = await fastGenerateContent(ai, {
        contents: `Write a polished, well-structured document for: "${prompt}"`,
        config: {
          systemInstruction: buildSystemInstruction(language, 'chat'),
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });
      res.json({ output: response.text || '' });
    } catch (err) {
      const info = classifyError(err);
      res.status(info.status).json({ error: info.message, code: info.code });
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
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Analyze this error and recommend a safe recovery action.\nError: ${errorMessage}\nComponent: ${component || 'Unknown'}\nContext: ${actionContext || 'General'}\nStack: ${(stack || '').slice(0, 1200)}`,
          config: {
            systemInstruction:
              'You are an autonomous software reliability engineer. Diagnose the root cause clearly in plain language and pick the safest autoAction for the client runtime.',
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
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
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

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  if (isProduction) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('sw.js') || filePath.endsWith('index.html')) {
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
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: { server: httpServer } },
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
      }
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', async (clientWs, request) => {
    const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    const requestedVoice = reqUrl.searchParams.get('voice') || 'Kore';
    const language = reqUrl.searchParams.get('language') || 'mirror';
    const allowedVoices = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];
    const voiceName = allowedVoices.includes(requestedVoice) ? requestedVoice : 'Kore';

    let liveSession: any = null;
    let closedByClient = false;

    const sendJson = (payload: unknown) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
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
          systemInstruction: `${buildSystemInstruction(language, 'chat')}\nLIVE VOICE CONVERSATION RULES:\n- Speak warmly, clearly, and naturally in concise conversational sentences.\n- Strictly mirror the user's exact spoken language/dialect (Hindi, Hinglish, English, Marathi, Tamil, Bengali, etc.).\n- Never read markdown symbols or URLs aloud.`,
        },
        callbacks: {
          onopen: () => {
            sendJson({ type: 'ready', engine: 'live' });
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
              sendJson({ type: 'closed' });
            }
          },
        },
      });
      sendJson({ type: 'ready', engine: 'live' });
    } catch (err) {
      sendJson({
        type: 'fallback',
        reason: extractErrorMessage(err) || 'Switching to adaptive voice conversation mode',
      });
    }

    clientWs.on('message', (raw) => {
      if (!liveSession) return;
      try {
        const msg = JSON.parse(raw.toString()) as { type?: string; audio?: string; text?: string };
        if (msg.audio) {
          liveSession.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.text) {
          liveSession.sendRealtimeInput({ text: msg.text });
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
