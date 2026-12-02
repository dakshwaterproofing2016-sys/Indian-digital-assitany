import type { Express, Request, Response } from 'express';
import { ThinkingLevel, Type } from '@google/genai';
import {
  classifyError,
  extractErrorMessage,
  fastGenerateContent,
  getGeminiClient,
} from './geminiClient.ts';
import { createUniversalLink, getUniversalLink } from './linkHub.ts';
import {
  assertSafeExternalUrl,
  extractCleanArticleFromHtml,
  safeFetchRemoteHtml,
} from './webSafety.ts';

function parseJsonObjectSafe<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(raw.slice(start, end + 1)) as T;
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

function extractGroundingSources(response: any): Array<{ title: string; uri: string }> {
  const chunks = response?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const seen = new Set<string>();
  const out: Array<{ title: string; uri: string }> = [];
  for (const ch of chunks) {
    const uri = ch?.web?.uri;
    const title = ch?.web?.title;
    if (typeof uri === 'string' && /^https?:\/\//i.test(uri) && !seen.has(uri)) {
      seen.add(uri);
      out.push({ title: String(title || uri).slice(0, 120), uri });
    }
    if (out.length >= 12) break;
  }
  return out;
}

function extractYouTubeIdServer(rawUrl: string): string | null {
  try {
    const u = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`);
    const host = u.hostname.toLowerCase();
    if (host === 'youtu.be' || host.endsWith('.youtu.be')) {
      return u.pathname.replace(/^\/+/, '').split('/')[0] || null;
    }
    if (host.includes('youtube.com')) {
      const v = u.searchParams.get('v');
      if (v) return v;
      const parts = u.pathname.split('/').filter(Boolean);
      if (parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') {
        return parts[1] || null;
      }
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchCityWeatherLive(city: string): Promise<{
  city: string;
  tempC: number;
  windKmh: number;
  condition: string;
  forecast: Array<{ day: string; maxC: number; minC: number }>;
} | null> {
  const cleanCity = String(city || 'Patna').trim().slice(0, 80) || 'Patna';
  try {
    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cleanCity)}&count=1&language=en&format=json`,
      { signal: AbortSignal.timeout(4500) }
    );
    if (!geoRes.ok) return null;
    const geo = (await geoRes.json()) as {
      results?: Array<{ latitude: number; longitude: number; name: string; admin1?: string }>;
    };
    const hit = geo.results?.[0];
    if (!hit) return null;

    const wxRes = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${hit.latitude}&longitude=${hit.longitude}&current=temperature_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=4`,
      { signal: AbortSignal.timeout(4500) }
    );
    if (!wxRes.ok) return null;
    const wx = (await wxRes.json()) as {
      current?: { temperature_2m?: number; weather_code?: number; wind_speed_10m?: number };
      daily?: { time?: string[]; temperature_2m_max?: number[]; temperature_2m_min?: number[] };
    };
    const code = wx.current?.weather_code ?? 0;
    const cond =
      code === 0
        ? 'Clear Sky'
        : code <= 3
        ? 'Partly Cloudy'
        : code <= 48
        ? 'Mist / Haze'
        : code <= 67
        ? 'Rain Showers'
        : code <= 82
        ? 'Heavy Rain'
        : 'Thunderstorm';

    const days = wx.daily?.time || [];
    const maxArr = wx.daily?.temperature_2m_max || [];
    const minArr = wx.daily?.temperature_2m_min || [];
    const forecast = days.slice(0, 4).map((d, i) => ({
      day: d,
      maxC: Math.round(maxArr[i] ?? 32),
      minC: Math.round(minArr[i] ?? 22),
    }));

    return {
      city: hit.admin1 ? `${hit.name}, ${hit.admin1}` : hit.name,
      tempC: Math.round(wx.current?.temperature_2m ?? 28),
      windKmh: Math.round(wx.current?.wind_speed_10m ?? 10),
      condition: cond,
      forecast,
    };
  } catch {
    return null;
  }
}

export function setupSovereignHubRoutes(app: Express): void {
  // A. Universal Link Maker ("Kisi Bhi Chij Ka Link Banao")
  app.post('/api/links/create', (req: Request, res: Response) => {
    try {
      const link = createUniversalLink((req.body || {}) as any);
      res.json({
        link,
        sharePath: `/?link=${encodeURIComponent(link.id)}`,
      });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Could not create shareable link.' });
    }
  });

  app.get('/api/links/:linkId', (req: Request, res: Response) => {
    const cleanId = String(req.params.linkId || '').trim();
    const link = getUniversalLink(cleanId);
    if (!link) {
      res.status(404).json({ error: 'Shared link not found or expired.' });
      return;
    }
    res.json({ link });
  });

  // B. SSRF-Safe In-App Web Reader & Mini-Browser
  app.post('/api/browser/fetch-page', async (req: Request, res: Response) => {
    const { url } = (req.body || {}) as { url?: string };
    if (!url || !String(url).trim()) {
      res.status(400).json({ error: 'URL is required.' });
      return;
    }
    try {
      const snap = await safeFetchRemoteHtml(String(url));
      const article = extractCleanArticleFromHtml(snap.html, snap.finalUrl);
      res.json({
        ...article,
        embedAllowed: snap.embedAllowed,
        statusCode: snap.statusCode,
      });
    } catch (err: any) {
      const msg = err?.message || 'Failed to read webpage safely.';
      const status = /blocked|invalid|malformed|only http|private|loopback/i.test(msg) ? 400 : 502;
      res.status(status).json({ error: msg });
    }
  });

  app.post('/api/browser/summarize-page', async (req: Request, res: Response) => {
    const {
      url = '',
      title = '',
      textContent = '',
      language = 'hinglish',
      mode = 'summary',
    } = (req.body || {}) as {
      url?: string;
      title?: string;
      textContent?: string;
      language?: string;
      mode?: 'summary' | 'translate';
    };

    let contentForAi = String(textContent || '').trim().slice(0, 14000);
    let pageTitle = String(title || '').trim().slice(0, 160);

    if (!contentForAi && url) {
      try {
        const snap = await safeFetchRemoteHtml(String(url));
        const extracted = extractCleanArticleFromHtml(snap.html, snap.finalUrl);
        contentForAi = extracted.textContent.slice(0, 14000);
        if (!pageTitle) pageTitle = extracted.title;
      } catch (err: any) {
        res.status(400).json({ error: err?.message || 'Could not fetch page for summary.' });
        return;
      }
    }

    if (!contentForAi) {
      res.status(400).json({ error: 'No readable page content found.' });
      return;
    }

    try {
      const ai = getGeminiClient();
      const targetLang = language === 'hi' ? 'Hindi (Devanagari)' : language === 'en' ? 'English' : 'Hinglish';
      const instruction =
        mode === 'translate'
          ? `Translate and clearly organize this webpage content into ${targetLang} with clean headings and bullet points.`
          : `Summarize this webpage in crisp ${targetLang}: give a 2-line TL;DR, 5 clear bullet takeaways, and practical conclusion.`;
      const response = await fastGenerateContent(ai, {
        preferFast: true,
        contents: `${instruction}\n\nTitle: ${pageTitle || 'Web Article'}\n\nContent:\n${contentForAi}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        },
      });
      res.json({ summary: response.text || '', title: pageTitle });
    } catch (err: any) {
      const info = classifyError(err);
      res.status(info.status || 502).json({ error: extractErrorMessage(err) || 'Summary failed.' });
    }
  });

  // C. Universal App Link Runner Inspector ("Ye App Chalao")
  app.post('/api/apps/inspect-url', async (req: Request, res: Response) => {
    const { url } = (req.body || {}) as { url?: string };
    const raw = String(url || '').trim();
    if (!raw) {
      res.status(400).json({ error: 'App URL is required.' });
      return;
    }

    // Check internal INDIA links first (?app= or ?link=)
    try {
      const maybeParsed = new URL(/^https?:\/\//i.test(raw) ? raw : `https://local.india/${raw.replace(/^\/+/, '')}`);
      const appIdParam = maybeParsed.searchParams.get('app');
      if (appIdParam && /^[a-zA-Z0-9_-]{3,40}$/.test(appIdParam)) {
        res.json({
          mode: 'india_mini_app',
          appId: appIdParam,
          finalUrl: raw,
          title: 'INDIA Interactive Mini-App',
          description: 'Directly running inside INDIA sandbox.',
          embedAllowed: true,
        });
        return;
      }
      const linkParam = maybeParsed.searchParams.get('link');
      if (linkParam && /^[a-zA-Z0-9_-]{4,24}$/.test(linkParam)) {
        res.json({
          mode: 'india_shared_link',
          linkId: linkParam,
          finalUrl: raw,
          title: 'INDIA Shared Item',
          description: 'Opening shared INDIA link.',
          embedAllowed: true,
        });
        return;
      }
    } catch {
      // continue to external check
    }

    let safeUrl: URL;
    try {
      safeUrl = await assertSafeExternalUrl(raw);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Blocked or invalid app URL.' });
      return;
    }

    const host = safeUrl.hostname.toLowerCase();
    const isPlayStore = host === 'play.google.com' && safeUrl.pathname.includes('/store/apps');
    const playPkgId = isPlayStore ? safeUrl.searchParams.get('id') || '' : '';

    try {
      const snap = await safeFetchRemoteHtml(safeUrl.toString(), 900_000, 7500);
      const article = extractCleanArticleFromHtml(snap.html, snap.finalUrl);
      const mode = isPlayStore
        ? 'store_cloneable'
        : snap.embedAllowed
        ? 'iframe_app'
        : 'proxy_reader';

      res.json({
        mode,
        finalUrl: snap.finalUrl,
        domain: article.domain,
        title: article.title || (playPkgId ? playPkgId : article.domain),
        description: article.description || article.paragraphs[0] || '',
        siteName: article.siteName,
        imageUrl: article.imageUrl,
        embedAllowed: isPlayStore ? false : snap.embedAllowed,
        playPackageId: playPkgId || undefined,
        paragraphs: article.paragraphs.slice(0, 18),
        links: article.links.slice(0, 10),
      });
    } catch {
      res.json({
        mode: isPlayStore ? 'store_cloneable' : 'proxy_reader',
        finalUrl: safeUrl.toString(),
        domain: host.replace(/^www\./, ''),
        title: playPkgId || host.replace(/^www\./, ''),
        description:
          'Site blocked direct preview probing — aap iska Instant Interactive INDIA App bana sakte hain ya safe reader/external tab me khol sakte hain.',
        embedAllowed: false,
        playPackageId: playPkgId || undefined,
        paragraphs: [],
        links: [],
      });
    }
  });

  // D. Khoj Hub Multi-Lens + Live Pulse Deck
  app.post('/api/search/multi-lens', async (req: Request, res: Response) => {
    const {
      query = '',
      lens = 'live_pulse',
      city = 'Patna',
      language = 'hinglish',
    } = (req.body || {}) as {
      query?: string;
      lens?: 'images' | 'videos' | 'shopping' | 'live_pulse';
      city?: string;
      language?: string;
    };

    try {
      if (lens === 'live_pulse') {
        const [weather, pulseAi] = await Promise.all([
          fetchCityWeatherLive(city),
          (async () => {
            try {
              const ai = getGeminiClient();
              const resp = await fastGenerateContent(ai, {
                preferFast: true,
                contents: `Give a crisp real-time Indian daily snapshot for ${city} today:
1) Top 3 India & local headlines
2) Latest Cricket / Sports score or fixture highlight
3) Today's approximate 24K Gold (per 10g INR), Petrol/Diesel trend, and USD to INR rate
4) 1 major exam/job/utility alert in India today
Return clean JSON matching the schema.`,
                config: {
                  tools: [{ googleSearch: {} }],
                  thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
                  responseMimeType: 'application/json',
                  responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                      sportsHeadline: { type: Type.STRING },
                      gold24kInr: { type: Type.STRING },
                      usdInr: { type: Type.STRING },
                      fuelNote: { type: Type.STRING },
                      headlines: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            title: { type: Type.STRING },
                            tag: { type: Type.STRING },
                            summary: { type: Type.STRING },
                          },
                          required: ['title', 'tag', 'summary'],
                        },
                      },
                    },
                    required: ['sportsHeadline', 'gold24kInr', 'usdInr', 'fuelNote', 'headlines'],
                  },
                },
              });
              return {
                data: parseJsonObjectSafe(resp.text, {
                  sportsHeadline: 'Live Cricket & Sports Pulse active',
                  gold24kInr: 'Check Live Khoj',
                  usdInr: '₹84+',
                  fuelNote: 'City fuel rates vary by state VAT',
                  headlines: [],
                }),
                sources: extractGroundingSources(resp),
              };
            } catch {
              return {
                data: {
                  sportsHeadline: 'Live Cricket & Sports updates ready in Khoj',
                  gold24kInr: 'Search "Gold rate today"',
                  usdInr: 'Live FX Converter ready',
                  fuelNote: `Fuel & Mandi pulse for ${city}`,
                  headlines: [],
                },
                sources: [],
              };
            }
          })(),
        ]);

        res.json({
          lens: 'live_pulse',
          weather,
          pulse: pulseAi.data,
          webSources: pulseAi.sources,
        });
        return;
      }

      const cleanQ = String(query || '').trim().slice(0, 240);
      if (!cleanQ) {
        res.status(400).json({ error: 'Query is required for this lens.' });
        return;
      }

      const ai = getGeminiClient();
      const lensPrompt =
        lens === 'shopping'
          ? `Compare real Indian shopping options, prices in INR, key specs, and platforms (Amazon India, Flipkart, Myntra, Croma, Jiomart, etc.) for "${cleanQ}". Reply in ${language}.`
          : lens === 'videos'
          ? `Find the best real helpful videos, tutorials, talks, and guides across the web for "${cleanQ}" with channel/platform names and key takeaways. Reply in ${language}.`
          : `Find rich visual references, real photography sources, galleries, and detailed visual descriptions for "${cleanQ}" with verified source links. Reply in ${language}.`;

      const resp = await fastGenerateContent(ai, {
        preferFast: true,
        contents: `${lensPrompt}\nReturn JSON with "summary" (short markdown overview) and "items" (4-8 structured cards with "title", "subtitle", "metaBadge", "uri").`,
        config: {
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    subtitle: { type: Type.STRING },
                    metaBadge: { type: Type.STRING },
                    uri: { type: Type.STRING },
                  },
                  required: ['title', 'subtitle', 'metaBadge'],
                },
              },
            },
            required: ['summary', 'items'],
          },
        },
      });

      const parsed = parseJsonObjectSafe<{
        summary: string;
        items: Array<{ title: string; subtitle: string; metaBadge: string; uri?: string }>;
      }>(resp.text, { summary: resp.text || '', items: [] });

      res.json({
        lens,
        summary: parsed.summary || '',
        items: Array.isArray(parsed.items) ? parsed.items : [],
        webSources: extractGroundingSources(resp),
      });
    } catch (err: any) {
      const info = classifyError(err);
      res.status(info.status || 502).json({ error: extractErrorMessage(err) || 'Multi-lens search failed.' });
    }
  });

  // E. Watch & Learn Video Hub + Any Video URL Summarizer
  app.post('/api/media/video-hub', async (req: Request, res: Response) => {
    const { topic = 'AI & Coding India', language = 'hinglish' } = (req.body || {}) as {
      topic?: string;
      language?: string;
    };
    try {
      const ai = getGeminiClient();
      const resp = await fastGenerateContent(ai, {
        preferFast: true,
        contents: `Find 6 genuinely popular, high-value educational or practical videos/lectures on "${String(topic).slice(0, 120)}" (include YouTube or open educational sources when grounded). For each item provide title, creator, durationHint, description, watchUrl, and category. Language: ${language}.`,
        config: {
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              videos: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    creator: { type: Type.STRING },
                    durationHint: { type: Type.STRING },
                    description: { type: Type.STRING },
                    watchUrl: { type: Type.STRING },
                    category: { type: Type.STRING },
                  },
                  required: ['title', 'creator', 'description'],
                },
              },
            },
            required: ['videos'],
          },
        },
      });
      const parsed = parseJsonObjectSafe<{ videos: any[] }>(resp.text, { videos: [] });
      res.json({
        videos: Array.isArray(parsed.videos) ? parsed.videos : [],
        webSources: extractGroundingSources(resp),
      });
    } catch (err: any) {
      const info = classifyError(err);
      res.status(info.status || 502).json({ error: extractErrorMessage(err) || 'Video feed failed.' });
    }
  });

  app.post('/api/media/summarize-video-url', async (req: Request, res: Response) => {
    const { url = '', question = '', language = 'hinglish' } = (req.body || {}) as {
      url?: string;
      question?: string;
      language?: string;
    };
    const rawUrl = String(url || '').trim();
    if (!rawUrl) {
      res.status(400).json({ error: 'Video URL is required.' });
      return;
    }

    let safeUrl: URL;
    try {
      safeUrl = await assertSafeExternalUrl(rawUrl);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Invalid video URL.' });
      return;
    }

    const ytId = extractYouTubeIdServer(safeUrl.toString());
    let videoMetaTitle = '';
    let authorName = '';
    let pageSnippet = '';

    if (ytId) {
      try {
        const oembed = await fetch(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${ytId}`)}&format=json`,
          { signal: AbortSignal.timeout(5000) }
        );
        if (oembed.ok) {
          const meta = (await oembed.json()) as { title?: string; author_name?: string };
          videoMetaTitle = meta.title || '';
          authorName = meta.author_name || '';
        }
      } catch {
        // ignore oembed timeout
      }
    } else {
      try {
        const snap = await safeFetchRemoteHtml(safeUrl.toString(), 600_000, 6000);
        const article = extractCleanArticleFromHtml(snap.html, snap.finalUrl);
        videoMetaTitle = article.title;
        pageSnippet = article.textContent.slice(0, 5000);
      } catch {
        // ignore
      }
    }

    try {
      const ai = getGeminiClient();
      const targetLang = language === 'hi' ? 'Hindi' : language === 'en' ? 'English' : 'Hinglish';
      const resp = await fastGenerateContent(ai, {
        preferFast: true,
        contents: `Analyze and summarize this video in ${targetLang}:
URL: ${safeUrl.toString()}
Title: ${videoMetaTitle || 'Unknown'}
Channel/Author: ${authorName || 'Unknown'}
Context Snippet: ${pageSnippet || 'Use Google Search to identify the exact video topic/talk if needed.'}
User Goal: ${question || 'Give complete breakdown: 2-line TL;DR, Key Chapters/Sections, 6 Actionable Takeaways, and 1 Study/Revision Tip.'}`,
        config: {
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });
      res.json({
        title: videoMetaTitle || safeUrl.hostname,
        author: authorName,
        youtubeId: ytId,
        summaryMarkdown: resp.text || '',
        webSources: extractGroundingSources(resp),
      });
    } catch (err: any) {
      const info = classifyError(err);
      res.status(info.status || 502).json({ error: extractErrorMessage(err) || 'Video summary failed.' });
    }
  });

  // F. Smart Photo & Document OCR Vault Indexer
  app.post('/api/vault/ocr-index', async (req: Request, res: Response) => {
    const { imageBase64 = '', mimeType = 'image/jpeg', fileName = 'photo.jpg' } = (req.body || {}) as {
      imageBase64?: string;
      mimeType?: string;
      fileName?: string;
    };
    const cleanB64 = String(imageBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
    if (!cleanB64 || cleanB64.length > 8_500_000) {
      res.status(400).json({ error: 'Valid image (under 6MB) is required for OCR vault indexing.' });
      return;
    }
    const cleanMime = /^image\/(jpeg|jpg|png|webp|gif)$/i.test(mimeType) ? mimeType : 'image/jpeg';

    try {
      const ai = getGeminiClient();
      const resp = await fastGenerateContent(ai, {
        preferFast: true,
        contents: {
          parts: [
            { inlineData: { data: cleanB64, mimeType: cleanMime } },
            {
              text: `Analyze this uploaded image (${String(fileName).slice(0, 80)}) for a personal Indian Smart Photo & Document Vault.
Classify it into ONE folder: "Bills & Receipts", "IDs & Docs", "Notes", or "Personal".
Extract ALL visible text (English/Hindi/numbers/amounts/dates) into "extractedText", create a crisp "title", 1-line "summary", and 4-6 searchable "tags". Return JSON only.`,
            },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              category: { type: Type.STRING },
              title: { type: Type.STRING },
              summary: { type: Type.STRING },
              extractedText: { type: Type.STRING },
              tags: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['category', 'title', 'summary', 'extractedText', 'tags'],
          },
        },
      });
      const parsed = parseJsonObjectSafe<{
        category: string;
        title: string;
        summary: string;
        extractedText: string;
        tags: string[];
      }>(resp.text, {
        category: 'Personal',
        title: fileName,
        summary: 'Saved photo in Vault',
        extractedText: '',
        tags: ['photo'],
      });
      res.json(parsed);
    } catch (err: any) {
      const info = classifyError(err);
      res.status(info.status || 502).json({ error: extractErrorMessage(err) || 'OCR indexing failed.' });
    }
  });

  // G. 60-Second "Mera Din" Spoken Morning Briefing
  app.post('/api/daily/brief', async (req: Request, res: Response) => {
    const {
      city = 'Patna',
      language = 'hinglish',
      pendingKhataTotal = 0,
      pendingKhataCount = 0,
      dueRemindersCount = 0,
      expiringVaultCount = 0,
    } = (req.body || {}) as {
      city?: string;
      language?: string;
      pendingKhataTotal?: number;
      pendingKhataCount?: number;
      dueRemindersCount?: number;
      expiringVaultCount?: number;
    };

    const weather = await fetchCityWeatherLive(city);
    try {
      const ai = getGeminiClient();
      const targetLang = language === 'hi' ? 'Hindi' : language === 'en' ? 'English' : 'Hinglish';
      const wxText = weather
        ? `${weather.city}: ${weather.tempC}°C, ${weather.condition}, Wind ${weather.windKmh} km/h`
        : String(city);

      const resp = await fastGenerateContent(ai, {
        preferFast: true,
        contents: `Generate a crisp, practical morning daily briefing for an Indian user in ${targetLang}.
City Weather: ${wxText}
Personal counts: ${Number(pendingKhataCount) || 0} khata dues totaling ₹${Number(pendingKhataTotal) || 0}, ${Number(dueRemindersCount) || 0} tasks/reminders today, ${Number(expiringVaultCount) || 0} bills/policies expiring soon.
Use Google Search to fetch today's real Petrol/Diesel/24K Gold rate hint for India and 3 concise top Indian headlines (tech, economy, public utility).
Return JSON with:
- "spokenScript": a warm 60-second spoken morning briefing script (around 90-130 words, natural conversational ${targetLang}, mentions weather, rates, personal reminders/khata/expiry if >0, and top news).
- "ratesSummary": crisp 1-line summary of today's Gold/Petrol/USD-INR rates.
- "headlines": array of 3 objects { "title", "category", "uri" }.`,
        config: {
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              spokenScript: { type: Type.STRING },
              ratesSummary: { type: Type.STRING },
              headlines: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    category: { type: Type.STRING },
                    uri: { type: Type.STRING },
                  },
                  required: ['title', 'category'],
                },
              },
            },
            required: ['spokenScript', 'ratesSummary', 'headlines'],
          },
        },
      });

      const parsed = parseJsonObjectSafe<{
        spokenScript: string;
        ratesSummary: string;
        headlines: Array<{ title: string; category: string; uri?: string }>;
      }>(resp.text, {
        spokenScript: `Good morning! Aaj ${wxText} hai. Aapke ${Number(dueRemindersCount) || 0} reminders aur ₹${Number(pendingKhataTotal) || 0} khata balance track par hain.`,
        ratesSummary: 'Live rates unavailable',
        headlines: [],
      });

      res.json({
        weather,
        spokenScript: parsed.spokenScript,
        ratesSummary: parsed.ratesSummary,
        headlines: Array.isArray(parsed.headlines) ? parsed.headlines : [],
        webSources: extractGroundingSources(resp),
      });
    } catch (err: any) {
      const info = classifyError(err);
      res.status(info.status || 502).json({
        error: extractErrorMessage(err) || 'Morning brief generation failed.',
        weather,
      });
    }
  });

  // H. Pinned Cricket & Sarkari Exam / Result Live Tracker
  app.post('/api/daily/trackers', async (req: Request, res: Response) => {
    const {
      cricketTeams = ['India'],
      exams = ['SSC CGL', 'RRB NTPC'],
      language = 'hinglish',
    } = (req.body || {}) as {
      cricketTeams?: string[];
      exams?: string[];
      language?: string;
    };

    const cleanCricket = (Array.isArray(cricketTeams) ? cricketTeams : [])
      .map((s) => String(s || '').trim().slice(0, 60))
      .filter(Boolean)
      .slice(0, 4);
    const cleanExams = (Array.isArray(exams) ? exams : [])
      .map((s) => String(s || '').trim().slice(0, 80))
      .filter(Boolean)
      .slice(0, 5);

    try {
      const ai = getGeminiClient();
      const targetLang = language === 'hi' ? 'Hindi' : language === 'en' ? 'English' : 'Hinglish';
      const resp = await fastGenerateContent(ai, {
        preferFast: true,
        contents: `Fetch live grounded status in ${targetLang} for:
1) Cricket teams/matches: ${cleanCricket.join(', ') || 'India'}
2) Indian Government / Board Exams & Results: ${cleanExams.join(', ') || 'SSC CGL, CBSE'}
Use Google Search for real current live scores/upcoming fixtures and latest official admit card/result/notification dates.
Return JSON with:
- "cricketCards": array of { "team", "statusLabel" ("LIVE" | "UPCOMING" | "RESULT"), "headline", "detail", "uri" }
- "examCards": array of { "exam", "statusLabel" ("OUT NOW" | "UPCOMING" | "CHECK"), "headline", "detail", "uri" }`,
        config: {
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              cricketCards: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    team: { type: Type.STRING },
                    statusLabel: { type: Type.STRING },
                    headline: { type: Type.STRING },
                    detail: { type: Type.STRING },
                    uri: { type: Type.STRING },
                  },
                  required: ['team', 'statusLabel', 'headline', 'detail'],
                },
              },
              examCards: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    exam: { type: Type.STRING },
                    statusLabel: { type: Type.STRING },
                    headline: { type: Type.STRING },
                    detail: { type: Type.STRING },
                    uri: { type: Type.STRING },
                  },
                  required: ['exam', 'statusLabel', 'headline', 'detail'],
                },
              },
            },
            required: ['cricketCards', 'examCards'],
          },
        },
      });

      const parsed = parseJsonObjectSafe<{
        cricketCards: any[];
        examCards: any[];
      }>(resp.text, { cricketCards: [], examCards: [] });

      res.json({
        cricketCards: Array.isArray(parsed.cricketCards) ? parsed.cricketCards : [],
        examCards: Array.isArray(parsed.examCards) ? parsed.examCards : [],
        webSources: extractGroundingSources(resp),
      });
    } catch (err: any) {
      const info = classifyError(err);
      res.status(info.status || 502).json({ error: extractErrorMessage(err) || 'Tracker refresh failed.' });
    }
  });

  // I. Live Train Running Status & Station Geocoder for GPS Wake-Up Alarm
  app.post('/api/travel/train-status', async (req: Request, res: Response) => {
    const { trainQuery = '', language = 'hinglish' } = (req.body || {}) as {
      trainQuery?: string;
      language?: string;
    };
    const cleanTrain = String(trainQuery || '').trim().slice(0, 90);
    if (!cleanTrain) {
      res.status(400).json({ error: 'Train number ya naam likhein (e.g. 12302 Rajdhani).' });
      return;
    }

    try {
      const ai = getGeminiClient();
      const targetLang = language === 'hi' ? 'Hindi' : language === 'en' ? 'English' : 'Hinglish';
      const resp = await fastGenerateContent(ai, {
        preferFast: true,
        contents: `Search current live Indian Railways information for train "${cleanTrain}" in ${targetLang}.
Provide accurate grounded route, current/typical running status, origin-destination, and up to 6 key stations along the route. If live delay is not directly visible in search snippets, clearly state the scheduled route and provide grounded tracking guidance without inventing fake live delays.
Return JSON with:
- "trainNumber": string
- "trainName": string
- "statusBadge": string (e.g., "Running / On Schedule" or "Check Live Tracker")
- "statusSummary": string (concise 2-3 sentence status & route summary in ${targetLang})
- "stations": array of { "name": string, "time": string, "note": string }`,
        config: {
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              trainNumber: { type: Type.STRING },
              trainName: { type: Type.STRING },
              statusBadge: { type: Type.STRING },
              statusSummary: { type: Type.STRING },
              stations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    time: { type: Type.STRING },
                    note: { type: Type.STRING },
                  },
                  required: ['name', 'time'],
                },
              },
            },
            required: ['trainNumber', 'trainName', 'statusBadge', 'statusSummary', 'stations'],
          },
        },
      });

      const parsed = parseJsonObjectSafe<{
        trainNumber: string;
        trainName: string;
        statusBadge: string;
        statusSummary: string;
        stations: Array<{ name: string; time: string; note?: string }>;
      }>(resp.text, {
        trainNumber: cleanTrain,
        trainName: cleanTrain,
        statusBadge: 'Schedule Info',
        statusSummary: resp.text || 'Route details fetched.',
        stations: [],
      });

      res.json({
        ...parsed,
        webSources: extractGroundingSources(resp),
      });
    } catch (err: any) {
      const info = classifyError(err);
      res.status(info.status || 502).json({ error: extractErrorMessage(err) || 'Train lookup failed.' });
    }
  });

  app.post('/api/travel/geocode-station', async (req: Request, res: Response) => {
    const { query = '' } = (req.body || {}) as { query?: string };
    const clean = String(query || '').trim().slice(0, 80);
    if (!clean) {
      res.status(400).json({ error: 'Station or city name is required.' });
      return;
    }
    try {
      const geoRes = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}&count=5&language=en&format=json`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (!geoRes.ok) {
        res.status(502).json({ error: 'Geocoding service unavailable.' });
        return;
      }
      const data = (await geoRes.json()) as {
        results?: Array<{ name: string; admin1?: string; country?: string; latitude: number; longitude: number }>;
      };
      const results = (data.results || [])
        .filter((r) => !r.country || r.country.toLowerCase().includes('india'))
        .concat((data.results || []).filter((r) => r.country && !r.country.toLowerCase().includes('india')))
        .slice(0, 5)
        .map((r) => ({
          name: r.admin1 ? `${r.name}, ${r.admin1}` : r.name,
          lat: r.latitude,
          lon: r.longitude,
        }));
      res.json({ results });
    } catch {
      res.status(502).json({ error: 'Failed to locate station coordinates.' });
    }
  });
}
