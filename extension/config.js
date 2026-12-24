/**
 * Advance Toolkit — Google Maps Business Data Extractor Config (No Secrets)
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

export const DEFAULT_CONFIG = {
  proxyBaseUrl: '',
  defaultMode: 'free',
  defaultTarget: 125,
  autoEnrichContacts: true,
  autoEnrichSocials: true,
  ownerLinkedIn: 'https://www.linkedin.com/in/bikash-ahammed-b351b7443',
};

const STORAGE_KEY = 'gmaps_extractor_config_v1';

export async function loadGmapsConfig() {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      const data = await chrome.storage.local.get([STORAGE_KEY]);
      return { ...DEFAULT_CONFIG, ...(data[STORAGE_KEY] || {}) };
    }
  } catch {
    // ignore outside extension
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...DEFAULT_CONFIG, ...JSON.parse(raw) } : { ...DEFAULT_CONFIG };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export async function saveGmapsConfig(patch) {
  const cur = await loadGmapsConfig();
  const next = { ...cur, ...(patch || {}) };
  try {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      await chrome.storage.local.set({ [STORAGE_KEY]: next });
    }
  } catch {
    // ignore outside extension
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function subscribeGmapsConfig(callback) {
  if (typeof callback !== 'function') return () => {};
  const cleanups = [];

  try {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
      const onChromeChange = (changes, area) => {
        if (area === 'local' && changes[STORAGE_KEY]) {
          callback({ ...DEFAULT_CONFIG, ...(changes[STORAGE_KEY].newValue || {}) });
        }
      };
      chrome.storage.onChanged.addListener(onChromeChange);
      cleanups.push(() => {
        try {
          chrome.storage.onChanged.removeListener(onChromeChange);
        } catch {
          // ignore
        }
      });
    }
  } catch {
    // ignore outside extension
  }

  try {
    if (typeof window !== 'undefined' && window.addEventListener) {
      const onStorage = (e) => {
        if (e.key === STORAGE_KEY && e.newValue) {
          try {
            callback({ ...DEFAULT_CONFIG, ...JSON.parse(e.newValue) });
          } catch {
            // ignore bad JSON
          }
        }
      };
      window.addEventListener('storage', onStorage);
      cleanups.push(() => window.removeEventListener('storage', onStorage));
    }
  } catch {
    // ignore
  }

  return () => cleanups.forEach((fn) => fn());
}
