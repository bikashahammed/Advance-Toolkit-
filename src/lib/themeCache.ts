/**
 * Advance Toolkit — Offline-First Theme Asset Cache & Compact Storage Guard
 * Keeps ONLY compact theme identifiers/preferences in localStorage/chrome.storage.local.
 * Large uploaded banner images are stored in IndexedDB instead of Base64 in settings.
 * Zero remote fonts, CDNs, background checks, or theme API calls.
 */

export const THEME_ASSET_VERSION = '1.0.0';
export const THEME_BOOT_CACHE_KEY = 'tk_theme_boot_v1';
export const MAX_INLINE_BANNER_BYTES = 8192; // 8 KB hard cap for settings JSON

export const LOCAL_THEME_ASSETS = {
  cosmicDots: `/themes/bg-cosmic-dots.svg?v=${THEME_ASSET_VERSION}`,
  techGrid: `/themes/bg-tech-grid.svg?v=${THEME_ASSET_VERSION}`,
  auroraWave: `/themes/bg-aurora-wave.svg?v=${THEME_ASSET_VERSION}`,
} as const;

export type GlowIntensity = 'off' | 'subtle' | 'balanced' | 'vivid';
export type BackgroundStyle = 'gradient' | 'cosmic' | 'grid' | 'solid';

export const DEFAULT_THEME_PREFS = {
  themeMode: 'dark' as const,
  uiTheme: 'neon-blue',
  recentActivityTheme: 'auto',
  accentColor: '#2563EB',
  primaryColor: '#1D4ED8',
  glowIntensity: 'balanced' as GlowIntensity,
  backgroundStyle: 'gradient' as BackgroundStyle,
  offlineAssetsOnly: true,
  fontSize: 'md' as const,
  fontFamily: 'dm-sans' as const,
  borderRadius: 12,
  compactMode: false,
  animationsEnabled: true,
};

const BANNER_DB_NAME = 'AdvanceToolkitMediaDB';
const BANNER_DB_VERSION = 1;
const BANNER_STORE = 'theme_media';
const BANNER_KEY = 'custom_hero_banner';

function openMediaDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(BANNER_DB_NAME, BANNER_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(BANNER_STORE)) {
        db.createObjectStore(BANNER_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveBannerImageToIndexedDB(dataUrl: string): Promise<boolean> {
  if (typeof indexedDB === 'undefined') return false;
  try {
    const db = await openMediaDB();
    return await new Promise<boolean>((resolve) => {
      const tx = db.transaction(BANNER_STORE, 'readwrite');
      const store = tx.objectStore(BANNER_STORE);
      if (dataUrl) {
        store.put(dataUrl, BANNER_KEY);
      } else {
        store.delete(BANNER_KEY);
      }
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

export async function loadBannerImageFromIndexedDB(): Promise<string> {
  if (typeof indexedDB === 'undefined') return '';
  try {
    const db = await openMediaDB();
    return await new Promise<string>((resolve) => {
      const tx = db.transaction(BANNER_STORE, 'readonly');
      const req = tx.objectStore(BANNER_STORE).get(BANNER_KEY);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : '');
      req.onerror = () => resolve('');
    });
  } catch {
    return '';
  }
}

export function isRemoteImageUrl(url: string): boolean {
  const s = String(url || '').trim();
  return /^https?:\/\//i.test(s);
}

/**
 * Prevents large Base64 images from bloating localStorage / chrome.storage.local.
 * If an oversized data URL is present, strips it from the serialized settings copy
 * (it lives safely in IndexedDB under custom_hero_banner).
 */
export function stripOversizedThemeImage(dataUrl?: string): {
  safeValue: string;
  wasStripped: boolean;
} {
  const s = String(dataUrl || '');
  if (!s) return { safeValue: '', wasStripped: false };
  if (s.startsWith('data:image/') && s.length > MAX_INLINE_BANNER_BYTES) {
    return { safeValue: '', wasStripped: true };
  }
  return { safeValue: s, wasStripped: false };
}

export function saveCompactThemeMirror(app: {
  uiTheme?: string;
  themeMode?: string;
  accentColor?: string;
  glowIntensity?: string;
  backgroundStyle?: string;
  recentActivityTheme?: string;
  borderRadius?: number;
  fontSize?: string;
  compactMode?: boolean;
  animationsEnabled?: boolean;
}): void {
  try {
    const compact = {
      v: THEME_ASSET_VERSION,
      uiTheme: app.uiTheme || 'neon-blue',
      themeMode: app.themeMode || 'dark',
      accentColor: /^#[0-9a-fA-F]{6}$/.test(app.accentColor || '') ? app.accentColor : '#2563EB',
      glowIntensity: ['off', 'subtle', 'balanced', 'vivid'].includes(String(app.glowIntensity))
        ? app.glowIntensity
        : 'balanced',
      backgroundStyle: ['gradient', 'cosmic', 'grid', 'solid'].includes(String(app.backgroundStyle))
        ? app.backgroundStyle
        : 'gradient',
      recentActivityTheme: app.recentActivityTheme || 'auto',
      borderRadius: Math.max(4, Math.min(20, Number(app.borderRadius) || 12)),
      fontSize: app.fontSize || 'md',
      compactMode: Boolean(app.compactMode),
      animationsEnabled: app.animationsEnabled !== false,
    };
    localStorage.setItem(THEME_BOOT_CACHE_KEY, JSON.stringify(compact));
  } catch {
    // ignore storage quota errors
  }
}

export function getThemeStorageDiagnostics(): {
  mirrorBytes: number;
  assetVersion: string;
  remoteFontCount: number;
  bundledAssets: number;
} {
  let mirrorBytes = 0;
  try {
    const raw = localStorage.getItem(THEME_BOOT_CACHE_KEY) || '';
    mirrorBytes = raw.length * 2;
  } catch {
    mirrorBytes = 0;
  }
  let remoteFontCount = 0;
  if (typeof document !== 'undefined') {
    const links = Array.from(document.querySelectorAll('link[rel="stylesheet"]'));
    remoteFontCount = links.filter((l) => /^https?:\/\//i.test(l.getAttribute('href') || '')).length;
  }
  return {
    mirrorBytes,
    assetVersion: THEME_ASSET_VERSION,
    remoteFontCount,
    bundledAssets: Object.keys(LOCAL_THEME_ASSETS).length,
  };
}
