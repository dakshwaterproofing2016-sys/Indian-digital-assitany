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

export interface UniversalLinkRecord {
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

export interface PinnedExternalApp {
  id: string;
  title: string;
  url: string;
  domain: string;
  description?: string;
  pinnedAt: number;
}

const CREATED_LINKS_HISTORY_KEY = 'india_created_universal_links_v1';
const PINNED_EXTERNAL_APPS_KEY = 'india_pinned_external_apps_v1';

export function buildAbsoluteShareUrl(sharePath: string): string {
  if (typeof window === 'undefined') return sharePath;
  return `${window.location.origin}${sharePath.startsWith('/') ? sharePath : `/${sharePath}`}`;
}

export function readCreatedLinksHistory(): Array<{
  id: string;
  kind: UniversalLinkKind;
  title: string;
  shareUrl: string;
  createdAt: number;
}> {
  try {
    const raw = localStorage.getItem(CREATED_LINKS_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 30) : [];
  } catch {
    return [];
  }
}

export async function createUniversalShareLink(input: {
  kind: UniversalLinkKind;
  title: string;
  description?: string;
  payload: UniversalLinkRecord['payload'];
}): Promise<{ link: UniversalLinkRecord; shareUrl: string }> {
  const res = await fetch('/api/links/create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = (await res.json()) as {
    link?: UniversalLinkRecord;
    sharePath?: string;
    error?: string;
  };
  if (!res.ok || !data.link || !data.sharePath) {
    throw new Error(data.error || 'Link creation failed.');
  }
  const shareUrl = buildAbsoluteShareUrl(data.sharePath);
  try {
    const prev = readCreatedLinksHistory().filter((x) => x.id !== data.link!.id);
    const next = [
      {
        id: data.link.id,
        kind: data.link.kind,
        title: data.link.title,
        shareUrl,
        createdAt: data.link.createdAt,
      },
      ...prev,
    ].slice(0, 30);
    localStorage.setItem(CREATED_LINKS_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return { link: data.link, shareUrl };
}

export function readPinnedExternalApps(): PinnedExternalApp[] {
  try {
    const raw = localStorage.getItem(PINNED_EXTERNAL_APPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 24) : [];
  } catch {
    return [];
  }
}

export function pinExternalApp(item: Omit<PinnedExternalApp, 'id' | 'pinnedAt'>): PinnedExternalApp[] {
  const existing = readPinnedExternalApps().filter((a) => a.url !== item.url);
  const next: PinnedExternalApp[] = [
    {
      ...item,
      id: `ext_${Date.now().toString(36)}`,
      pinnedAt: Date.now(),
    },
    ...existing,
  ].slice(0, 24);
  try {
    localStorage.setItem(PINNED_EXTERNAL_APPS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function unpinExternalApp(url: string): PinnedExternalApp[] {
  const next = readPinnedExternalApps().filter((a) => a.url !== url);
  try {
    localStorage.setItem(PINNED_EXTERNAL_APPS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function extractFirstUrlFromText(text: string): string | null {
  const m = text.match(/https?:\/\/[^\s)>\]"']+|\/?\?(?:app|link)=[a-zA-Z0-9_-]+/i);
  if (!m) return null;
  let candidate = m[0].replace(/[.,;!?]+$/, '');
  if (candidate.startsWith('?')) {
    candidate =
      typeof window !== 'undefined' ? `${window.location.origin}/${candidate}` : candidate;
  } else if (candidate.startsWith('/?')) {
    candidate =
      typeof window !== 'undefined' ? `${window.location.origin}${candidate}` : candidate;
  }
  return candidate;
}

export function detectRunAppLinkIntent(rawText: string): string | null {
  const text = rawText.trim();
  if (!text) return null;
  const foundUrl = extractFirstUrlFromText(text);
  if (!foundUrl) return null;

  // If user just pasted a standalone URL or explicitly asked to run/open the app link
  const stripped = text.replace(foundUrl, '').trim();
  const isStandaloneUrl = stripped.length <= 4;
  const hasRunVerb =
    /\b(ye\s+app\s+chalao|app\s+chalao|chalao|run\s+(?:this\s+)?app|open\s+(?:this\s+)?app|launch\s+(?:this\s+)?app|is\s+link\s+ko\s+(?:chalao|kholo)|play\s+(?:this\s+)?app|execute\s+app|kholo\s+ye\s+app)\b/i.test(
      text
    );
  const isInternalAppLink = /[?&](?:app|link)=/i.test(foundUrl);

  if (hasRunVerb || isStandaloneUrl || isInternalAppLink) {
    return foundUrl;
  }
  return null;
}

export function detectMakeLinkIntent(rawText: string): string | null {
  const text = rawText.trim();
  if (!text) return null;
  const m = text.match(
    /(?:^(?:iska|is\s+ka|ye|yeh|mere|is\s+message\s+ka)\s+)?(?:ek\s+)?(?:share\s+)?link\s+(?:bana\s*do|banao|bnado|banado|create\s*karo|generate\s*karo)\b[:\-\s]*(.*)$/i
  );
  if (m) {
    return (m[1] || '').trim();
  }
  const enMatch = text.match(
    /^(?:make|create|generate)\s+(?:a\s+)?(?:shareable\s+)?link\s*(?:for|:)?\s*(.*)$/i
  );
  if (enMatch) {
    return (enMatch[1] || '').trim();
  }
  return null;
}
