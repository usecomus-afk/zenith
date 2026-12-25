/**
 * Lightweight Firebase Analytics / GA4 tracker for Zenith (comus-core).
 * Uses public Measurement ID G-JPD0NZKZXJ with an anonymous per-device ID.
 * Never logs personal birth dates, names, emails, or passwords.
 */

const FIREBASE_MEASUREMENT_ID = 'G-JPD0NZKZXJ';
const LS_DEVICE_ID_KEY = 'zenith_device_id_v1';
const LS_FIRST_OPEN_KEY = 'zenith_analytics_first_open_v1';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

let initialized = false;

function getOrCreateAnonymousDeviceId(): string {
  try {
    const existing = window.localStorage.getItem(LS_DEVICE_ID_KEY);
    if (existing) return existing;
    const id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `zd_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(LS_DEVICE_ID_KEY, id);
    return id;
  } catch {
    return `zd_anon_${Date.now()}`;
  }
}

export function detectAppPlatform(): 'ios_capacitor' | 'android_capacitor' | 'pwa_standalone' | 'web_browser' {
  try {
    const cap = (window as unknown as {
      Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string };
    }).Capacitor;
    if (cap?.getPlatform?.() === 'android') {
      return 'android_capacitor';
    }
    if (cap?.isNativePlatform?.() || window.location.protocol === 'capacitor:') {
      return 'ios_capacitor';
    }
    if (window.matchMedia?.('(display-mode: standalone)').matches) {
      return 'pwa_standalone';
    }
  } catch {
    // Ignore
  }
  return 'web_browser';
}

export function initZenithAnalytics(): void {
  if (initialized || typeof window === 'undefined' || typeof document === 'undefined') return;
  initialized = true;

  try {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer?.push(args);
    };

    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${FIREBASE_MEASUREMENT_ID}`;
    document.head.appendChild(script);

    const deviceId = getOrCreateAnonymousDeviceId();
    const platform = detectAppPlatform();

    window.gtag('js', new Date());
    window.gtag('config', FIREBASE_MEASUREMENT_ID, {
      send_page_view: false,
      client_id: deviceId,
      app_name: 'Zenith',
      app_version: '7.0.2',
      platform
    });

    window.gtag('set', 'user_properties', {
      app_platform: platform
    });

    let isFirstOpen = false;
    try {
      if (!window.localStorage.getItem(LS_FIRST_OPEN_KEY)) {
        window.localStorage.setItem(LS_FIRST_OPEN_KEY, String(Date.now()));
        isFirstOpen = true;
      }
    } catch {
      // Ignore
    }

    if (isFirstOpen) {
      window.gtag('event', 'zenith_first_open', {
        platform,
        app_version: '7.0.2'
      });
    }

    window.gtag('event', 'zenith_app_open', {
      platform,
      app_version: '7.0.2'
    });
  } catch {
    // Analytics must never break app execution
  }
}

export function trackScreenView(screenName: string): void {
  try {
    window.gtag?.('event', 'screen_view', {
      screen_name: screenName,
      platform: detectAppPlatform()
    });
  } catch {
    // Ignore
  }
}

export function trackAnalyticsEvent(
  eventName: string,
  params?: Record<string, string | number | boolean>
): void {
  try {
    window.gtag?.('event', eventName, {
      ...params,
      platform: detectAppPlatform()
    });
  } catch {
    // Ignore
  }
}
