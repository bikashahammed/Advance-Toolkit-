/**
 * Advance Toolkit — Universal Cross-Browser Compatibility & API Abstraction Layer
 * Standards-based Chromium MV3 wrapper supporting Chrome, Brave, Edge, Opera, Vivaldi,
 * Quetta Android, and compatible Chromium browsers via live feature detection.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

export const COPYRIGHT_OWNER = 'Bikash Ahammed';
export const COPYRIGHT_TEXT = '© 2026 Bikash Ahammed. All Rights Reserved.';
export const COPYRIGHT_URL = 'https://www.linkedin.com/in/bikash-ahammed-b351b7443';

/**
 * Resolve the primary WebExtension API namespace (`browser` or `chrome`) safely.
 */
export function getRawExtensionApi() {
  const g = typeof globalThis !== 'undefined' ? globalThis : window;
  if (g && typeof g.chrome === 'object' && g.chrome !== null) {
    return g.chrome;
  }
  if (g && typeof g.browser === 'object' && g.browser !== null) {
    return g.browser;
  }
  return null;
}

/**
 * Detect OS platform, form factor, and browser family using feature hints + UA signals.
 * Note: Feature availability always takes precedence over browser name heuristics.
 */
export function detectRuntimeEnvironment() {
  const nav = typeof navigator !== 'undefined' ? navigator : {};
  const ua = String(nav.userAgent || '');
  const uach = nav.userAgentData || null;
  const brands = Array.isArray(uach?.brands) ? uach.brands.map((b) => String(b.brand || '').toLowerCase()) : [];

  const isAndroid = /Android/i.test(ua) || String(uach?.platform || '').toLowerCase() === 'android';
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
    (typeof nav.brave !== 'undefined' && nav.brave !== null) ||
    /Brave/i.test(ua) ||
    brands.some((b) => b.includes('brave'))
  ) {
    browserName = 'Brave Browser';
    browserId = 'brave';
  } else if (/Chrome|Chromium/i.test(ua) || brands.some((b) => b.includes('chrome') || b.includes('chromium'))) {
    browserName = 'Google Chrome';
    browserId = 'chrome';
  }

  const isMobileViewport =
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
    isMobile: Boolean(isMobileViewport),
    isTouchDevice: Boolean(isTouchDevice),
    userAgent: ua,
  };
}

/**
 * Genuine runtime feature detection for all Chromium MV3 Extension & Web APIs.
 */
export function detectBrowserCapabilities() {
  const api = getRawExtensionApi();
  const env = detectRuntimeEnvironment();

  let manifestVersion = null;
  let extensionId = '';
  try {
    const manifest = api?.runtime?.getManifest?.();
    manifestVersion = manifest?.manifest_version ?? null;
    extensionId = api?.runtime?.id || '';
  } catch {
    manifestVersion = null;
  }

  const hasExtensionRuntime = Boolean(api && api.runtime && (manifestVersion !== null || extensionId));
  const hasStorageLocal = Boolean(api?.storage?.local?.get && api?.storage?.local?.set);
  const hasStorageOnChanged = Boolean(api?.storage?.onChanged?.addListener);
  const hasTabs = Boolean(api?.tabs?.query && api?.tabs?.create);
  const hasScripting = Boolean(api?.scripting?.executeScript);
  const hasDownloads = Boolean(api?.downloads?.download);
  const hasSidePanel = Boolean(api?.sidePanel?.open || api?.sidePanel?.setPanelBehavior);
  const hasNotifications = Boolean(api?.notifications?.create);
  const hasWebNotifications = typeof Notification !== 'undefined';
  const hasPermissionsApi = Boolean(api?.permissions?.getAll);
  const hasAlarms = Boolean(api?.alarms?.create);
  const hasIndexedDB = typeof indexedDB !== 'undefined';
  const hasBroadcastChannel = typeof BroadcastChannel !== 'undefined';
  const hasClipboard = Boolean(typeof navigator !== 'undefined' && navigator.clipboard?.writeText);
  const hasWebCrypto = Boolean(typeof crypto !== 'undefined' && crypto.subtle);

  const permissionsDeclared = (() => {
    try {
      const m = api?.runtime?.getManifest?.();
      return Array.isArray(m?.permissions) ? m.permissions : [];
    } catch {
      return [];
    }
  })();

  return {
    env,
    hasExtensionRuntime,
    manifestVersion,
    isMv3: manifestVersion === 3,
    extensionId,
    apis: {
      storageLocal: {
        supported: hasStorageLocal,
        fallback: typeof localStorage !== 'undefined' ? 'localStorage + IndexedDB' : 'In-memory',
        label: hasStorageLocal ? 'Supported (storage.local)' : 'Fallback (Web Storage)',
      },
      storageSyncEvents: {
        supported: hasStorageOnChanged,
        fallback: hasBroadcastChannel ? 'BroadcastChannel' : 'Polling',
        label: hasStorageOnChanged ? 'Supported (storage.onChanged)' : hasBroadcastChannel ? 'BroadcastChannel Fallback' : 'Polling Fallback',
      },
      tabs: {
        supported: hasTabs,
        fallback: 'window.open / active view URL',
        label: hasTabs ? 'Supported (tabs API)' : 'Unavailable in Web Preview',
      },
      scripting: {
        supported: hasScripting,
        fallback: 'Public URL fetch / paste input',
        label: hasScripting ? 'Supported (scripting.executeScript)' : 'Paste / URL Input Fallback',
      },
      downloads: {
        supported: hasDownloads,
        fallback: 'HTML5 Blob Anchor Download',
        label: hasDownloads ? 'Native Downloads API' : 'HTML5 Blob Download (Supported)',
      },
      sidePanel: {
        supported: hasSidePanel,
        fallback: 'Full-Tab Dashboard Workspace',
        label: hasSidePanel ? 'Supported (sidePanel)' : 'Not declared (Uses Full-Tab UI)',
      },
      notifications: {
        supported: hasNotifications || hasWebNotifications,
        fallback: 'In-App Toast Banners',
        label: hasNotifications
          ? 'Extension Notifications'
          : hasWebNotifications
          ? 'Web Notifications + In-App Toasts'
          : 'In-App Toasts Only',
      },
      backgroundExecution: {
        supported: hasExtensionRuntime,
        fallback: 'Foreground Event Queue',
        label: env.isAndroid
          ? 'Ephemeral Service Worker (Mobile Battery Constraints)'
          : hasExtensionRuntime
          ? 'MV3 Service Worker (Event-Driven)'
          : 'Main Thread Worker',
      },
      permissions: {
        supported: hasPermissionsApi,
        fallback: 'Manifest inspection',
        label: hasPermissionsApi ? 'Dynamic Permissions API' : 'Static Manifest Inspection',
      },
      alarms: {
        supported: hasAlarms,
        fallback: 'Session-based timestamp check',
        label: hasAlarms ? 'Supported (alarms)' : 'Session Timestamp Check (Lightweight)',
      },
      indexedDB: {
        supported: hasIndexedDB,
        fallback: 'None',
        label: hasIndexedDB ? 'Supported (BikashResearchToolkitDB)' : 'Unavailable',
      },
      clipboard: {
        supported: hasClipboard,
        fallback: 'execCommand copy fallback',
        label: hasClipboard ? 'Async Clipboard API' : 'Legacy Copy Fallback',
      },
      webCrypto: {
        supported: hasWebCrypto,
        fallback: 'Unavailable',
        label: hasWebCrypto ? 'Web Crypto SubtleCrypto (Local)' : 'Unavailable',
      },
    },
    permissionsDeclared,
  };
}

/**
 * Get live granted browser permissions safely.
 */
export async function getGrantedPermissionsInfo() {
  const api = getRawExtensionApi();
  const caps = detectBrowserCapabilities();
  if (api?.permissions?.getAll) {
    try {
      const granted = await new Promise((resolve) => {
        api.permissions.getAll((res) => resolve(res || { permissions: [], origins: [] }));
      });
      return {
        source: 'chrome.permissions.getAll',
        permissions: Array.isArray(granted.permissions) ? granted.permissions : caps.permissionsDeclared,
        origins: Array.isArray(granted.origins) ? granted.origins : [],
      };
    } catch {
      // fall through to manifest
    }
  }
  return {
    source: 'manifest',
    permissions: caps.permissionsDeclared,
    origins: [],
  };
}

/**
 * Standardized extension storage helpers (never rely solely on localStorage when storage.local exists).
 */
export async function compatStorageGet(keys) {
  const api = getRawExtensionApi();
  if (api?.storage?.local?.get) {
    return await new Promise((resolve) => {
      try {
        api.storage.local.get(keys, (res) => {
          resolve(res || {});
        });
      } catch {
        resolve({});
      }
    });
  }
  const out = {};
  const list = Array.isArray(keys) ? keys : [keys];
  for (const k of list) {
    try {
      const raw = localStorage.getItem(k);
      if (raw !== null) out[k] = JSON.parse(raw);
    } catch {
      // ignore parse failure
    }
  }
  return out;
}

export async function compatStorageSet(items) {
  const api = getRawExtensionApi();
  if (api?.storage?.local?.set) {
    return await new Promise((resolve, reject) => {
      try {
        api.storage.local.set(items, () => {
          if (api.runtime?.lastError) {
            reject(new Error(api.runtime.lastError.message));
          } else {
            resolve(true);
          }
        });
      } catch (err) {
        reject(err);
      }
    });
  }
  for (const [k, v] of Object.entries(items || {})) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {
      // ignore quota error
    }
  }
  return true;
}

export async function compatGetStorageUsage(keys = null) {
  const api = getRawExtensionApi();
  if (api?.storage?.local?.getBytesInUse) {
    try {
      const bytes = await new Promise((resolve) => {
        api.storage.local.getBytesInUse(keys, (b) => resolve(Number(b || 0)));
      });
      return { bytes, exact: true, engine: 'storage.local' };
    } catch {
      // ignore
    }
  }
  let approxBytes = 0;
  try {
    const all = await compatStorageGet(keys);
    approxBytes = new TextEncoder().encode(JSON.stringify(all || {})).length;
  } catch {
    approxBytes = 0;
  }
  return { bytes: approxBytes, exact: false, engine: api?.storage?.local ? 'storage.local (estimated)' : 'localStorage' };
}

export function compatSubscribeStorageChanges(listener) {
  const api = getRawExtensionApi();
  const cleanups = [];
  if (api?.storage?.onChanged?.addListener) {
    const wrapped = (changes, areaName) => {
      if (areaName === 'local' || !areaName) {
        listener(changes, 'storage.onChanged');
      }
    };
    api.storage.onChanged.addListener(wrapped);
    cleanups.push(() => {
      try {
        api.storage.onChanged.removeListener(wrapped);
      } catch {
        // ignore
      }
    });
  }
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const ch = new BroadcastChannel('advance_toolkit_sync');
      const onMsg = (ev) => listener(ev.data || {}, 'BroadcastChannel');
      ch.addEventListener('message', onMsg);
      cleanups.push(() => {
        try {
          ch.removeEventListener('message', onMsg);
          ch.close();
        } catch {
          // ignore
        }
      });
    } catch {
      // ignore
    }
  }
  return () => {
    cleanups.forEach((fn) => fn());
  };
}

/**
 * Trigger an export download cleanly across desktop and Android Chromium browsers.
 */
export function compatDownloadBlob(filename, dataOrBytes, mimeType = 'application/octet-stream') {
  const blob = dataOrBytes instanceof Blob ? dataOrBytes : new Blob([dataOrBytes], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 1500);
}

/**
 * Safe notification dispatcher (respects user's global notification setting & capability limits).
 */
export function compatNotify(title, body, fallbackToastFn = null) {
  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    try {
      new Notification(title, { body });
      return true;
    } catch {
      // fall back to toast
    }
  }
  if (typeof fallbackToastFn === 'function') {
    fallbackToastFn(`${title}: ${body}`);
  }
  return false;
}

/**
 * Subtle opt-in Web Audio chime when Sound Effects setting is enabled.
 */
export function compatPlayChime(type = 'success') {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = type === 'error' ? 320 : 660;
    gain.gain.setValueAtTime(0.04, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
    setTimeout(() => ctx.close().catch(() => {}), 220);
  } catch {
    // ignore audio block
  }
}

/**
 * Cross-Browser Compatibility Matrix documenting exact verified capabilities vs browser targets.
 * Explicitly separates "Verified in Current Runtime" from static browser target notes.
 */
export function buildCrossBrowserMatrix() {
  const current = detectBrowserCapabilities();
  const runtimeLabel = current.hasExtensionRuntime
    ? `Live MV3 Runtime (${current.env.browserName} · ${current.env.os})`
    : `Web Workspace Mode (${current.env.browserName} · ${current.env.os})`;

  return {
    currentRuntimeLabel: runtimeLabel,
    detectedCapabilities: current,
    targets: [
      {
        id: 'chrome',
        browser: 'Google Chrome Desktop',
        platforms: 'Windows, macOS, Linux',
        status: current.env.browserId === 'chrome' && !current.env.isAndroid ? 'Active Runtime' : 'Supported Target (MV3 Standard)',
        features: {
          storageLocal: 'Full (chrome.storage.local + IndexedDB)',
          tabsScripting: 'Full (tabs + scripting.executeScript)',
          exports: 'CSV, XLSX, JSON, TXT (Blob / Downloads)',
          serviceWorker: 'MV3 Event-Driven Service Worker',
          uiLayout: 'Full Desktop Dashboard & Drawer',
        },
        limitations: 'Requires loading unpacked or store bundle in chrome://extensions.',
      },
      {
        id: 'brave',
        browser: 'Brave Browser Desktop',
        platforms: 'Windows, macOS, Linux',
        status: current.env.browserId === 'brave' ? 'Active Runtime' : 'Supported Target (MV3 Standard)',
        features: {
          storageLocal: 'Full (chrome.storage.local + IndexedDB)',
          tabsScripting: 'Full (tabs + scripting.executeScript)',
          exports: 'CSV, XLSX, JSON, TXT (Blob Downloads)',
          serviceWorker: 'MV3 Service Worker (Brave Shields Safe)',
          uiLayout: 'Full Desktop Dashboard & Drawer',
        },
        limitations: 'Brave Shields may block third-party page trackers when inspecting live external sites; direct fetch in background worker handles HTML research.',
      },
      {
        id: 'edge',
        browser: 'Microsoft Edge',
        platforms: 'Windows, macOS, Linux',
        status: current.env.browserId === 'edge' ? 'Active Runtime' : 'Supported Target (MV3 Standard)',
        features: {
          storageLocal: 'Full (chrome.storage.local + IndexedDB)',
          tabsScripting: 'Full (tabs + scripting.executeScript)',
          exports: 'CSV, XLSX, JSON, TXT',
          serviceWorker: 'MV3 Service Worker',
          uiLayout: 'Full Desktop Dashboard & Drawer',
        },
        limitations: 'Sleeping tabs on desktop may pause inactive tab DOM inspection until focused.',
      },
      {
        id: 'opera',
        browser: 'Opera Desktop',
        platforms: 'Windows, macOS, Linux',
        status: current.env.browserId === 'opera' ? 'Active Runtime' : 'Supported Target (Chromium MV3)',
        features: {
          storageLocal: 'Full (chrome.storage.local + IndexedDB)',
          tabsScripting: 'Supported (Search/Page access permission toggle)',
          exports: 'CSV, XLSX, JSON, TXT',
          serviceWorker: 'MV3 Service Worker',
          uiLayout: 'Full Desktop Dashboard & Drawer',
        },
        limitations: 'User must enable "Allow access to search page results" in Opera extensions if automating Google Search SERPs.',
      },
      {
        id: 'vivaldi',
        browser: 'Vivaldi Desktop',
        platforms: 'Windows, macOS, Linux',
        status: current.env.browserId === 'vivaldi' ? 'Active Runtime' : 'Supported Target (Chromium MV3)',
        features: {
          storageLocal: 'Full (chrome.storage.local + IndexedDB)',
          tabsScripting: 'Full (tabs + scripting)',
          exports: 'CSV, XLSX, JSON, TXT',
          serviceWorker: 'MV3 Service Worker',
          uiLayout: 'Full Desktop Dashboard & Drawer',
        },
        limitations: 'Opening full-tab dashboard works identically; sidePanel API intentionally not relied upon for universal parity.',
      },
      {
        id: 'quetta',
        browser: 'Quetta Browser (Android)',
        platforms: 'Android',
        status: current.env.browserId === 'quetta' || current.env.isAndroid ? 'Active Android Runtime' : 'Mobile-Ready Target (Capability-Dependent)',
        features: {
          storageLocal: 'Supported (chrome.storage.local + IndexedDB)',
          tabsScripting: 'Capability-dependent (tabs & activeTab supported; background tab spawns throttled)',
          exports: 'CSV, XLSX, JSON, TXT via Blob Anchor',
          serviceWorker: 'Short-lived Mobile SW (Battery Saver auto-throttle active)',
          uiLayout: 'Responsive Mobile Drawer & >=44px Touch Targets + Android LinkedIn Intent Launcher',
        },
        limitations: 'Mobile OS restricts long-running background crawls and multi-tab automation; LinkBridge Android Intent launch requires official LinkedIn app installed.',
      },
    ],
  };
}
