import dns from 'node:dns/promises';
import net from 'node:net';

export function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.replace(/^\[|\]$/g, '').trim().toLowerCase();
  if (!clean) return true;

  if (clean.startsWith('::ffff:')) {
    const v4 = clean.slice(7);
    if (net.isIPv4(v4)) return isPrivateOrReservedIp(v4);
  }

  if (net.isIPv4(clean)) {
    const parts = clean.split('.').map((n) => Number(n));
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true; // Multicast / reserved
    return false;
  }

  if (net.isIPv6(clean)) {
    if (clean === '::' || clean === '::1') return true;
    if (clean.startsWith('fc') || clean.startsWith('fd')) return true; // ULA fc00::/7
    if (clean.startsWith('fe80:') || clean.startsWith('fe9') || clean.startsWith('fea') || clean.startsWith('feb')) {
      return true; // Link-local fe80::/10
    }
    if (clean.startsWith('ff')) return true; // Multicast
    return false;
  }

  return true;
}

export async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || trimmed.length > 2048) {
    throw new Error('Invalid or empty URL.');
  }
  let parsed: URL;
  try {
    parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    throw new Error('Malformed URL.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http and https URLs are allowed.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    throw new Error('Blocked private or local host URL.');
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error('Blocked private or loopback IP address.');
    }
    return parsed;
  }

  const resolved = await dns.lookup(host, { all: true }).catch(() => []);
  if (!resolved.length) {
    throw new Error('Could not resolve target domain.');
  }
  for (const entry of resolved) {
    if (isPrivateOrReservedIp(entry.address)) {
      throw new Error('Target domain resolved to a private or reserved network address.');
    }
  }
  return parsed;
}

export interface FetchedPageSnapshot {
  finalUrl: string;
  statusCode: number;
  contentType: string;
  embedAllowed: boolean;
  html: string;
}

export async function safeFetchRemoteHtml(
  rawUrl: string,
  maxBytes = 1_200_000,
  timeoutMs = 9000
): Promise<FetchedPageSnapshot> {
  let currentUrl = await assertSafeExternalUrl(rawUrl);

  for (let hop = 0; hop < 4; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let resp: Response;
    try {
      resp = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; INDIA-SuperApp/1.0)',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-IN,hi-IN,en;q=0.9',
        },
      });
    } finally {
      clearTimeout(timer);
    }

    if (resp.status >= 300 && resp.status < 400) {
      const loc = resp.headers.get('location');
      if (!loc) break;
      const next = new URL(loc, currentUrl);
      currentUrl = await assertSafeExternalUrl(next.toString());
      continue;
    }

    const contentType = resp.headers.get('content-type') || 'text/html';
    const xfo = (resp.headers.get('x-frame-options') || '').toLowerCase();
    const csp = (resp.headers.get('content-security-policy') || '').toLowerCase();

    let embedAllowed = true;
    if (xfo.includes('deny') || xfo.includes('sameorigin')) {
      embedAllowed = false;
    }
    const faMatch = csp.match(/frame-ancestors\s+([^;]+)/);
    if (faMatch) {
      const faVal = faMatch[1].trim();
      if (faVal === "'none'" || faVal === "'self'" || !faVal.includes('*')) {
        embedAllowed = false;
      }
    }

    let html = '';
    if (resp.body) {
      const reader = resp.body.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > maxBytes) {
            chunks.push(value.subarray(0, Math.max(0, value.byteLength - (total - maxBytes))));
            try {
              await reader.cancel();
            } catch {
              // ignore
            }
            break;
          }
          chunks.push(value);
        }
      }
      html = Buffer.concat(chunks).toString('utf8');
    }

    return {
      finalUrl: currentUrl.toString(),
      statusCode: resp.status,
      contentType,
      embedAllowed,
      html,
    };
  }

  throw new Error('Too many redirects while fetching URL.');
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : '';
    });
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
}

function safeResolveHttpUrl(candidate: string, baseUrl: string): string | null {
  try {
    const resolved = new URL(candidate, baseUrl);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return null;
    if (isPrivateOrReservedIp(resolved.hostname) && /^[\d.:]+$/.test(resolved.hostname)) return null;
    return resolved.toString();
  } catch {
    return null;
  }
}

export interface ExtractedReaderArticle {
  url: string;
  domain: string;
  title: string;
  siteName: string;
  description: string;
  imageUrl: string | null;
  paragraphs: string[];
  textContent: string;
  links: Array<{ text: string; url: string }>;
}

export function extractCleanArticleFromHtml(html: string, baseUrl: string): ExtractedReaderArticle {
  const safeBase = new URL(baseUrl);
  const domain = safeBase.hostname.replace(/^www\./, '');

  const metaVal = (attr: string, name: string): string => {
    const re = new RegExp(
      `<meta[^>]*${attr}\\s*=\\s*["']${name}["'][^>]*content\\s*=\\s*["']([^"']+)["'][^>]*>|<meta[^>]*content\\s*=\\s*["']([^"']+)["'][^>]*${attr}\\s*=\\s*["']${name}["'][^>]*>`,
      'i'
    );
    const m = html.match(re);
    return decodeHtmlEntities((m?.[1] || m?.[2] || '').trim());
  };

  const titleTagMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const ogTitle = metaVal('property', 'og:title');
  const title = (ogTitle || (titleTagMatch ? stripTags(titleTagMatch[1]) : '') || domain).slice(0, 180);
  const siteName = (metaVal('property', 'og:site_name') || domain).slice(0, 80);
  const description = (metaVal('property', 'og:description') || metaVal('name', 'description') || '').slice(0, 500);
  const rawImg = metaVal('property', 'og:image');
  const imageUrl = rawImg ? safeResolveHttpUrl(rawImg, baseUrl) : null;

  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ');

  const paraMatches = cleaned.match(/<(p|h1|h2|h3|li|blockquote)[^>]*>([\s\S]*?)<\/\1>/gi) || [];
  const paragraphs: string[] = [];
  const seen = new Set<string>();
  for (const block of paraMatches) {
    const text = stripTags(block);
    if (text.length < 28 || seen.has(text)) continue;
    seen.add(text);
    paragraphs.push(text.slice(0, 1200));
    if (paragraphs.length >= 45) break;
  }

  if (paragraphs.length === 0) {
    const fallbackText = stripTags(cleaned).slice(0, 6000);
    if (fallbackText) {
      paragraphs.push(fallbackText);
    }
  }

  const linkMatches = cleaned.matchAll(/<a[^>]+href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi);
  const links: Array<{ text: string; url: string }> = [];
  const seenLinks = new Set<string>();
  for (const m of linkMatches) {
    const resolved = safeResolveHttpUrl(m[1], baseUrl);
    if (!resolved || seenLinks.has(resolved)) continue;
    const text = stripTags(m[2]).slice(0, 100);
    if (text.length < 3) continue;
    seenLinks.add(resolved);
    links.push({ text, url: resolved });
    if (links.length >= 16) break;
  }

  return {
    url: baseUrl,
    domain,
    title,
    siteName,
    description,
    imageUrl,
    paragraphs,
    textContent: paragraphs.join('\n\n').slice(0, 16000),
    links,
  };
}
