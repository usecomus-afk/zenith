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
const MAX_BODY_LEN = 4500;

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
    if (url.searchParams.has('share')) {
      url.searchParams.delete('share');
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
  const url = buildShareUrl(payload);
  const shareText = `${payload.title}${payload.subtitle ? ` — ${payload.subtitle}` : ''}`;

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      await navigator.share({
        title: `Zenith • ${payload.title}`,
        text: shareText,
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
