export interface RuntimeEnvironment {
  browserId: string;
  browserName: string;
  os: string;
  isAndroid: boolean;
  isMobile: boolean;
  isTouchDevice: boolean;
  userAgent: string;
}

export interface ApiCapabilityItem {
  supported: boolean;
  fallback: string;
  label: string;
}

export interface BrowserCapabilitiesReport {
  env: RuntimeEnvironment;
  hasExtensionRuntime: boolean;
  manifestVersion: number | null;
  isMv3: boolean;
  apis: {
    storageLocal: ApiCapabilityItem;
    storageSyncEvents: ApiCapabilityItem;
    tabs: ApiCapabilityItem;
    scripting: ApiCapabilityItem;
    downloads: ApiCapabilityItem;
    sidePanel: ApiCapabilityItem;
    notifications: ApiCapabilityItem;
    backgroundExecution: ApiCapabilityItem;
    permissions: ApiCapabilityItem;
    alarms: ApiCapabilityItem;
    indexedDB: ApiCapabilityItem;
    clipboard: ApiCapabilityItem;
    webCrypto: ApiCapabilityItem;
  };
}

export function detectRuntimeEnvironment(): RuntimeEnvironment {
  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { userAgentData?: { brands?: Array<{ brand: string }>; platform?: string }; brave?: unknown }) : undefined;
  const ua = String(nav?.userAgent || '');
  const uach = nav?.userAgentData;
  const brands = Array.isArray(uach?.brands)
    ? uach.brands.map((b) => String(b.brand || '').toLowerCase())
    : [];

  const isAndroid =
    /Android/i.test(ua) || String(uach?.platform || '').toLowerCase() === 'android';

  let os = 'Unknown OS';
  if (isAndroid) os = 'Android';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/CrOS/i.test(ua)) os = 'ChromeOS';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Linux|X11/i.test(ua)) os = 'Linux';

  let browserName = 'Chromium Browser';
  let browserId = 'chromium';
  if (/Quetta/i.test(ua) || brands.some((b) => b.includes('quetta'))) {
    browserName = 'Quetta Browser';
    browserId = 'quetta';
  } else if (/EdgA?|EdgiOS/i.test(ua) || brands.some((b) => b.includes('edge'))) {
    browserName = 'Microsoft Edge';
    browserId = 'edge';
  } else if (/OPR\//i.test(ua) || brands.some((b) => b.includes('opera'))) {
    browserName = 'Opera';
    browserId = 'opera';
  } else if (/Vivaldi/i.test(ua) || brands.some((b) => b.includes('vivaldi'))) {
    browserName = 'Vivaldi';
    browserId = 'vivaldi';
  } else if (
    Boolean(nav?.brave) ||
    /Brave/i.test(ua) ||
    brands.some((b) => b.includes('brave'))
  ) {
    browserName = 'Brave Browser';
    browserId = 'brave';
  } else if (/Chrome|Chromium/i.test(ua) || brands.some((b) => b.includes('chrome') || b.includes('chromium'))) {
    browserName = 'Google Chrome';
    browserId = 'chrome';
  } else if (/Firefox/i.test(ua)) {
    browserName = 'Mozilla Firefox';
    browserId = 'firefox';
  } else if (/Safari/i.test(ua)) {
    browserName = 'Apple Safari';
    browserId = 'safari';
  }

  const isMobile =
    isAndroid ||
    (typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(max-width: 768px)').matches);
  const isTouchDevice =
    (typeof navigator !== 'undefined' && Number(navigator.maxTouchPoints || 0) > 0) ||
    (typeof window !== 'undefined' && 'ontouchstart' in window);

  return {
    browserId,
    browserName,
    os,
    isAndroid,
    isMobile: Boolean(isMobile),
    isTouchDevice: Boolean(isTouchDevice),
    userAgent: ua,
  };
}

export function detectBrowserCapabilities(): BrowserCapabilitiesReport {
  const env = detectRuntimeEnvironment();
  const hasIndexedDB = typeof indexedDB !== 'undefined';
  const hasBroadcastChannel = typeof BroadcastChannel !== 'undefined';
  const hasWebNotifications = typeof Notification !== 'undefined';
  const hasClipboard = Boolean(typeof navigator !== 'undefined' && navigator.clipboard?.writeText);
  const hasWebCrypto = Boolean(typeof crypto !== 'undefined' && crypto.subtle);

  return {
    env,
    hasExtensionRuntime: false,
    manifestVersion: 3,
    isMv3: true,
    apis: {
      storageLocal: {
        supported: typeof localStorage !== 'undefined',
        fallback: 'localStorage + IndexedDB (Web Mode); chrome.storage.local in Extension ZIP',
        label: 'Web localStorage (chrome.storage.local in Extension)',
      },
      storageSyncEvents: {
        supported: hasBroadcastChannel || typeof window !== 'undefined',
        fallback: 'window storage events',
        label: hasBroadcastChannel ? 'BroadcastChannel + storage events' : 'window storage events',
      },
      tabs: {
        supported: false,
        fallback: 'URL Input / HTML Paste (Supported in Extension ZIP)',
        label: 'Web Preview (Native chrome.tabs in Extension)',
      },
      scripting: {
        supported: false,
        fallback: 'Server proxy / URL paste (Native scripting in Extension)',
        label: 'Web Preview (Native scripting.executeScript in Extension)',
      },
      downloads: {
        supported: true,
        fallback: 'HTML5 Blob Anchor Download',
        label: 'HTML5 Blob Download (Native downloads API in Extension)',
      },
      sidePanel: {
        supported: false,
        fallback: 'Responsive Drawer Navigation',
        label: 'Full-Tab Dashboard UI (No sidePanel dependency)',
      },
      notifications: {
        supported: hasWebNotifications,
        fallback: 'In-App Toast Banners',
        label: hasWebNotifications ? 'Web Notifications + In-App Toasts' : 'In-App Toasts',
      },
      backgroundExecution: {
        supported: true,
        fallback: 'MV3 Service Worker in Extension Package',
        label: 'Foreground Web Worker / MV3 Service Worker in ZIP',
      },
      permissions: {
        supported: false,
        fallback: 'Static Manifest Inspection',
        label: 'Static Manifest Schema (chrome.permissions in Extension)',
      },
      alarms: {
        supported: false,
        fallback: 'Session timestamp checks',
        label: 'Session Timestamp Check',
      },
      indexedDB: {
        supported: hasIndexedDB,
        fallback: 'None',
        label: hasIndexedDB ? 'Supported (BikashResearchToolkitDB)' : 'Unavailable',
      },
      clipboard: {
        supported: hasClipboard,
        fallback: 'execCommand fallback',
        label: hasClipboard ? 'Async Clipboard API' : 'Legacy Copy Fallback',
      },
      webCrypto: {
        supported: hasWebCrypto,
        fallback: 'Unavailable',
        label: hasWebCrypto ? 'Web Crypto SubtleCrypto' : 'Unavailable',
      },
    },
  };
}

export interface BrowserCompatibilityRow {
  browser: string;
  platform: string;
  storage: string;
  activeTab: string;
  downloads: string;
  notes: string;
}

export function buildCrossBrowserMatrix(caps: BrowserCapabilitiesReport): BrowserCompatibilityRow[] {
  const activeId = caps.env.browserId;
  const tag = (id: string, base: string) => (activeId === id ? `${base} (Active)` : base);
  return [
    {
      browser: tag('chrome', 'Google Chrome'),
      platform: 'Windows / macOS / Linux',
      storage: 'MV3 chrome.storage.local + IndexedDB',
      activeTab: 'Full activeTab + scripting',
      downloads: 'chrome.downloads + Blob',
      notes: 'Target primary desktop MV3 Chromium runtime (manual load-unpacked verification recommended).',
    },
    {
      browser: tag('brave', 'Brave Browser'),
      platform: 'Windows / macOS / Linux',
      storage: 'MV3 chrome.storage.local + IndexedDB',
      activeTab: 'Full activeTab + scripting',
      downloads: 'chrome.downloads + Blob',
      notes: 'Chromium MV3 compatible; shields remain intact with local storage.',
    },
    {
      browser: tag('edge', 'Microsoft Edge'),
      platform: 'Windows / macOS / Linux',
      storage: 'MV3 chrome.storage.local + IndexedDB',
      activeTab: 'Full activeTab + scripting',
      downloads: 'chrome.downloads + Blob',
      notes: 'Chromium MV3 compatible; verified via edge://extensions sideload instructions.',
    },
    {
      browser: tag('opera', 'Opera'),
      platform: 'Windows / macOS / Linux',
      storage: 'MV3 chrome.storage.local + IndexedDB',
      activeTab: 'Full activeTab + scripting',
      downloads: 'chrome.downloads + Blob',
      notes: 'Chromium MV3 compatible; no sidebar-only API dependency.',
    },
    {
      browser: tag('vivaldi', 'Vivaldi'),
      platform: 'Windows / macOS / Linux',
      storage: 'MV3 chrome.storage.local + IndexedDB',
      activeTab: 'Full activeTab + scripting',
      downloads: 'chrome.downloads + Blob',
      notes: 'Chromium MV3 compatible via standard unpacked extension loader.',
    },
    {
      browser: tag('quetta', 'Quetta Browser (Android)'),
      platform: 'Android Mobile',
      storage: 'storage.local + IndexedDB',
      activeTab: 'Tab/URL extraction + paste fallback',
      downloads: 'Blob HTML5 fallback supported',
      notes: 'Adaptive mobile batching, 44px touch targets, and com.linkedin.android Intent launcher.',
    },
  ];
}
