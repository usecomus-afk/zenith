/**
 * Zenith PWA Share Link Engine
 * Generates shareable HTTPS PWA links (https://comus-core.web.app/zenith/?share=...)
 * so any info panel shared from Web or iOS TestFlight opens directly inside the Zenith PWA.
 */

export interface ShareableSection {
  heading?: string;
  text: string;
}

export interface ShareablePanelPayload {
  v: 1;
  kind: 'big-three' | 'planets' | 'transits' | 'personality' | 'royal-star' | 'live-sky' | 'calendar' | 'chatbot';
  title: string;
  subtitle?: string;
  badge?: string;
  body: string;
  sections?: ShareableSection[];
}

const SHARE_BASE_URL = 'https://comus-core.web.app/zenith/';
const RTDB_SHARES_BASE = 'https://comus-core-default-rtdb.firebaseio.com/zenith_shares';
const MAX_BODY_LEN = 4500;

function generateShortId(len = 8): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const arr = new Uint8Array(len);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < len; i++) arr[i] = Math.floor(Math.random() * 256);
  }
  let out = '';
  for (let i = 0; i < len; i++) {
    out += chars[arr[i] % chars.length];
  }
  return out;
}

async function createShortShareUrl(payload: ShareablePanelPayload): Promise<string | null> {
  try {
    const id = generateShortId(8);
    const body = JSON.stringify({
      ...payload,
      createdAt: Date.now()
    });
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`${RTDB_SHARES_BASE}/${id}.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body,
      signal: controller.signal
    });
    window.clearTimeout(timer);
    if (!res.ok) return null;
    return `${SHARE_BASE_URL}?s=${id}`;
  } catch {
    return null;
  }
}

export async function fetchShortSharePayload(id: string): Promise<ShareablePanelPayload | null> {
  if (!/^[A-Za-z0-9_-]{4,24}$/.test(id)) return null;
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${RTDB_SHARES_BASE}/${id}.json`, { signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) return null;
    const parsed = (await res.json()) as Partial<ShareablePanelPayload> | null;
    if (!parsed || typeof parsed.title !== 'string') return null;
    return {
      v: 1,
      kind: (parsed.kind as ShareablePanelPayload['kind']) || 'big-three',
      title: parsed.title.slice(0, 180),
      subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle.slice(0, 200) : undefined,
      badge: typeof parsed.badge === 'string' ? parsed.badge.slice(0, 100) : undefined,
      body: typeof parsed.body === 'string' ? parsed.body.slice(0, MAX_BODY_LEN + 200) : '',
      sections: Array.isArray(parsed.sections)
        ? parsed.sections.slice(0, 12).map((sec) => ({
            heading: typeof sec?.heading === 'string' ? sec.heading.slice(0, 160) : undefined,
            text: typeof sec?.text === 'string' ? sec.text.slice(0, 1400) : ''
          }))
        : undefined
    };
  } catch {
    return null;
  }
}

export function getShortShareIdFromUrl(search?: string): string | null {
  try {
    const query = search !== undefined ? search : window.location.search;
    const params = new URLSearchParams(query);
    const s = params.get('s');
    return s && /^[A-Za-z0-9_-]{4,24}$/.test(s) ? s : null;
  } catch {
    return null;
  }
}

async function compressStringToBase64Url(input: string): Promise<string | null> {
  try {
    if (typeof CompressionStream === 'undefined') return null;
    const stream = new Blob([input]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    const buffer = await new Response(stream).arrayBuffer();
    return bytesToBase64Url(new Uint8Array(buffer));
  } catch {
    return null;
  }
}

async function decompressBase64UrlToString(b64url: string): Promise<string | null> {
  try {
    if (typeof DecompressionStream === 'undefined') return null;
    const bytes = base64UrlToBytes(b64url);
    const stream = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer])
      .stream()
      .pipeThrough(new DecompressionStream('deflate-raw'));
    return await new Response(stream).text();
  } catch {
    return null;
  }
}

export async function decodeCompressedShareFromUrl(search?: string): Promise<ShareablePanelPayload | null> {
  try {
    const query = search !== undefined ? search : window.location.search;
    const params = new URLSearchParams(query);
    const z = params.get('z');
    if (!z || z.length > 20000) return null;
    const json = await decompressBase64UrlToString(z);
    if (!json) return null;
    const parsed = JSON.parse(json) as Partial<ShareablePanelPayload>;
    if (!parsed || typeof parsed.title !== 'string') return null;
    return {
      v: 1,
      kind: (parsed.kind as ShareablePanelPayload['kind']) || 'big-three',
      title: parsed.title.slice(0, 180),
      subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle.slice(0, 200) : undefined,
      badge: typeof parsed.badge === 'string' ? parsed.badge.slice(0, 100) : undefined,
      body: typeof parsed.body === 'string' ? parsed.body.slice(0, MAX_BODY_LEN + 200) : '',
      sections: Array.isArray(parsed.sections)
        ? parsed.sections.slice(0, 12).map((sec) => ({
            heading: typeof sec?.heading === 'string' ? sec.heading.slice(0, 160) : undefined,
            text: typeof sec?.text === 'string' ? sec.text.slice(0, 1400) : ''
          }))
        : undefined
    };
  } catch {
    return null;
  }
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodeSharePayload(payload: ShareablePanelPayload): string {
  const cleanText = (s: string, max: number) =>
    s
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
      .slice(0, max);

  const compact: ShareablePanelPayload = {
    v: 1,
    kind: payload.kind,
    title: payload.title.slice(0, 160),
    subtitle: payload.subtitle ? payload.subtitle.slice(0, 180) : undefined,
    badge: payload.badge ? payload.badge.slice(0, 80) : undefined,
    body: cleanText(payload.body, MAX_BODY_LEN),
    sections: payload.sections
      ?.slice(0, 12)
      .map((sec) => ({
        heading: sec.heading ? sec.heading.slice(0, 140) : undefined,
        text: cleanText(sec.text, 1200)
      }))
  };
  const json = JSON.stringify(compact);
  const bytes = new TextEncoder().encode(json);
  return bytesToBase64Url(bytes);
}

export function decodeSharePayloadFromUrl(search?: string): ShareablePanelPayload | null {
  try {
    const query = search !== undefined ? search : window.location.search;
    const params = new URLSearchParams(query);
    const encoded = params.get('share');
    if (!encoded || encoded.length > 20000) return null;
    const bytes = base64UrlToBytes(encoded);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as Partial<ShareablePanelPayload>;
    if (!parsed || typeof parsed.title !== 'string') {
      return null;
    }
    return {
      v: 1,
      kind: (parsed.kind as ShareablePanelPayload['kind']) || 'big-three',
      title: parsed.title.slice(0, 180),
      subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle.slice(0, 200) : undefined,
      badge: typeof parsed.badge === 'string' ? parsed.badge.slice(0, 100) : undefined,
      body: typeof parsed.body === 'string' ? parsed.body.slice(0, MAX_BODY_LEN + 200) : '',
      sections: Array.isArray(parsed.sections)
        ? parsed.sections.slice(0, 12).map((sec) => ({
            heading: typeof sec?.heading === 'string' ? sec.heading.slice(0, 160) : undefined,
            text: typeof sec?.text === 'string' ? sec.text.slice(0, 1400) : ''
          }))
        : undefined
    };
  } catch {
    return null;
  }
}

export function clearShareParamFromUrl(): void {
  try {
    const url = new URL(window.location.href);
    let changed = false;
    for (const key of ['share', 's', 'z']) {
      if (url.searchParams.has(key)) {
        url.searchParams.delete(key);
        changed = true;
      }
    }
    if (changed) {
      window.history.replaceState({}, '', url.pathname + (url.search || '') + (url.hash || ''));
    }
  } catch {
    // Ignore
  }
}

export function buildShareUrl(payload: ShareablePanelPayload): string {
  const encoded = encodeSharePayload(payload);
  return `${SHARE_BASE_URL}?share=${encoded}`;
}

export async function shareInfoPanel(payload: ShareablePanelPayload): Promise<{
  status: 'shared' | 'copied' | 'cancelled' | 'error';
  url: string;
}> {
  // 1. Preferred: ultra-short link stored in Firebase RTDB (?s=Ab3k9ZpQ)
  let url = await createShortShareUrl(payload);

  // 2. Fallback: deflate-raw compressed link (?z=...) — much shorter than raw base64
  if (!url) {
    const json = JSON.stringify({
      v: 1,
      kind: payload.kind,
      title: payload.title.slice(0, 160),
      subtitle: payload.subtitle ? payload.subtitle.slice(0, 180) : undefined,
      badge: payload.badge ? payload.badge.slice(0, 80) : undefined,
      body: payload.body.slice(0, MAX_BODY_LEN),
      sections: payload.sections?.slice(0, 12)
    });
    const compressed = await compressStringToBase64Url(json);
    url = compressed ? `${SHARE_BASE_URL}?z=${compressed}` : buildShareUrl(payload);
  }

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      // Pass ONLY short title + clean URL so WhatsApp doesn't prepend a huge multi-line message
      await navigator.share({
        title: `Zenith • ${payload.title}`,
        url
      });
      return { status: 'shared', url };
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { status: 'cancelled', url };
    }
    // Fallback to clipboard copy below
  }

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
      return { status: 'copied', url };
    }
  } catch {
    // Fallback below
  }

  try {
    const ta = document.createElement('textarea');
    ta.value = url;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return { status: ok ? 'copied' : 'error', url };
  } catch {
    return { status: 'error', url };
  }
}
