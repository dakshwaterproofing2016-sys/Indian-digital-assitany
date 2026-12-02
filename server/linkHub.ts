import fs from 'node:fs';
import path from 'node:path';

export type UniversalLinkKind =
  | 'text'
  | 'note'
  | 'photo'
  | 'video'
  | 'audio'
  | 'mini_app'
  | 'url'
  | 'location'
  | 'chat';

export interface UniversalSharedLink {
  id: string;
  kind: UniversalLinkKind;
  title: string;
  description: string;
  createdAt: number;
  views: number;
  payload: {
    text?: string;
    url?: string;
    dataUrl?: string;
    mimeType?: string;
    html?: string;
    lat?: number;
    lon?: number;
    placeLabel?: string;
    author?: string;
  };
}

const SAFE_LINK_ID_RE = /^[a-zA-Z0-9_-]{4,24}$/;
const ALLOWED_KINDS = new Set<UniversalLinkKind>([
  'text',
  'note',
  'photo',
  'video',
  'audio',
  'mini_app',
  'url',
  'location',
  'chat',
]);

function getLinksDir(): string {
  const dir = path.resolve(process.cwd(), '.india_data', 'links');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getSafeLinkPath(linkId: string): string | null {
  if (!SAFE_LINK_ID_RE.test(linkId)) return null;
  const dir = getLinksDir();
  const target = path.resolve(dir, `${linkId}.json`);
  if (!target.startsWith(dir + path.sep)) return null;
  return target;
}

function sanitizeHttpOrRelativeUrl(raw: string): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/api/media/')) return trimmed;
  try {
    const parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function createUniversalLink(input: {
  kind?: string;
  title?: string;
  description?: string;
  payload?: Record<string, unknown>;
}): UniversalSharedLink {
  const kind = ALLOWED_KINDS.has(input.kind as UniversalLinkKind)
    ? (input.kind as UniversalLinkKind)
    : 'text';
  const title = String(input.title || 'INDIA Shared Link').trim().slice(0, 140) || 'INDIA Shared Link';
  const description = String(input.description || '').trim().slice(0, 1000);
  const rawPayload = input.payload || {};

  const cleanPayload: UniversalSharedLink['payload'] = {};
  if (typeof rawPayload.author === 'string') {
    cleanPayload.author = rawPayload.author.trim().slice(0, 80);
  }
  if (typeof rawPayload.text === 'string' && rawPayload.text.trim()) {
    cleanPayload.text = rawPayload.text.slice(0, 32000);
  }
  if (typeof rawPayload.url === 'string' && rawPayload.url.trim()) {
    const safeUrl = sanitizeHttpOrRelativeUrl(rawPayload.url);
    if (!safeUrl) {
      throw new Error('Link URL must be a valid http(s) URL.');
    }
    cleanPayload.url = safeUrl;
  }
  if (typeof rawPayload.dataUrl === 'string' && rawPayload.dataUrl.trim()) {
    const rawData = rawPayload.dataUrl.trim();
    if (rawData.startsWith('/api/media/')) {
      cleanPayload.dataUrl = rawData;
    } else if (/^data:(image|audio|video)\/[a-z0-9.+-]+;base64,/i.test(rawData)) {
      if (rawData.length > 6_000_000) {
        throw new Error('Media size too large for link generation (max ~4MB).');
      }
      cleanPayload.dataUrl = rawData;
    } else {
      throw new Error('Unsupported media format for link.');
    }
  }
  if (typeof rawPayload.mimeType === 'string') {
    cleanPayload.mimeType = rawPayload.mimeType.slice(0, 80);
  }
  if (typeof rawPayload.html === 'string' && rawPayload.html.trim()) {
    if (rawPayload.html.length > 260_000) {
      throw new Error('Mini-app HTML exceeds 250KB link limit.');
    }
    cleanPayload.html = rawPayload.html;
  }
  if (typeof rawPayload.lat === 'number' && typeof rawPayload.lon === 'number') {
    cleanPayload.lat = Number(rawPayload.lat.toFixed(6));
    cleanPayload.lon = Number(rawPayload.lon.toFixed(6));
    if (typeof rawPayload.placeLabel === 'string') {
      cleanPayload.placeLabel = rawPayload.placeLabel.trim().slice(0, 140);
    }
  }

  if (
    !cleanPayload.text &&
    !cleanPayload.url &&
    !cleanPayload.dataUrl &&
    !cleanPayload.html &&
    typeof cleanPayload.lat !== 'number'
  ) {
    throw new Error('Provide text, URL, media, location, or app HTML to generate a link.');
  }

  const rand = `${Math.random().toString(36).slice(2, 6)}${Date.now().toString(36).slice(-4)}`;
  const id = `lnk_${rand}`;
  const record: UniversalSharedLink = {
    id,
    kind,
    title,
    description,
    createdAt: Date.now(),
    views: 0,
    payload: cleanPayload,
  };

  const target = getSafeLinkPath(id);
  if (!target) throw new Error('Could not allocate link path.');
  fs.writeFileSync(target, JSON.stringify(record, null, 2), 'utf8');
  return record;
}

export function getUniversalLink(linkId: string): UniversalSharedLink | null {
  const target = getSafeLinkPath(linkId);
  if (!target || !fs.existsSync(target)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(target, 'utf8')) as UniversalSharedLink;
    parsed.views = (parsed.views || 0) + 1;
    fs.writeFileSync(target, JSON.stringify(parsed, null, 2), 'utf8');
    return parsed;
  } catch {
    return null;
  }
}
