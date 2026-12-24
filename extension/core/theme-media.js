/**
 * Advance Toolkit — Extension IndexedDB Media Store for Custom Banner Images
 * Keeps large binary/data URLs OUT of chrome.storage.local so theme storage stays
 * ultra-compact (preferences only) and loads instantly offline.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

const MEDIA_DB_NAME = 'AdvanceToolkitMediaDB';
const MEDIA_DB_VERSION = 1;
const MEDIA_STORE = 'theme_media';
const BANNER_KEY = 'custom_hero_banner';
export const MAX_INLINE_BANNER_BYTES = 8192;

function openMediaDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(MEDIA_DB_NAME, MEDIA_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(MEDIA_STORE)) {
        db.createObjectStore(MEDIA_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveBannerImageToIDB(dataUrl) {
  try {
    const db = await openMediaDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(MEDIA_STORE, 'readwrite');
      const store = tx.objectStore(MEDIA_STORE);
      if (dataUrl) {
        store.put(String(dataUrl), BANNER_KEY);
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

export async function loadBannerImageFromIDB() {
  try {
    const db = await openMediaDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(MEDIA_STORE, 'readonly');
      const req = tx.objectStore(MEDIA_STORE).get(BANNER_KEY);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : '');
      req.onerror = () => resolve('');
    });
  } catch {
    return '';
  }
}

export function isRemoteBannerUrl(url) {
  return /^https?:\/\//i.test(String(url || '').trim());
}
