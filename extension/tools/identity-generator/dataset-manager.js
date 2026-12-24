/**
 * Advance Toolkit — Identity Generator IndexedDB Dataset & Storage Manager
 * Stores custom uploaded dataset packs, deduplication indices, favorites, and session history locally.
 * Includes safe in-memory fallback when running outside browser DOM/IndexedDB contexts.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import {
  cleanNameEntry,
  CORE_DATASET_VERSION,
  getDatabaseInventoryStats,
  REGION_CATALOG,
} from './name-database.js';

const DB_NAME = 'advance_toolkit_identity_db';
const DB_VERSION = 1;

const STORES = {
  PACKS: 'datasetPacks',
  USED_IDS: 'usedIdentifiers',
  FAVORITES: 'favorites',
  HISTORY: 'history',
};

const memoryFallback = {
  [STORES.PACKS]: new Map(),
  [STORES.USED_IDS]: new Map(),
  [STORES.FAVORITES]: new Map(),
  [STORES.HISTORY]: new Map(),
};

let dbPromise = null;

function hasIndexedDb() {
  return typeof indexedDB !== 'undefined';
}

export function openIdentityDb() {
  if (!hasIndexedDb()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORES.PACKS)) {
          db.createObjectStore(STORES.PACKS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORES.USED_IDS)) {
          db.createObjectStore(STORES.USED_IDS, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORES.FAVORITES)) {
          db.createObjectStore(STORES.FAVORITES, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORES.HISTORY)) {
          db.createObjectStore(STORES.HISTORY, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

export async function idbGetAll(storeName) {
  const db = await openIdentityDb();
  if (!db) {
    return Array.from(memoryFallback[storeName]?.values() || []);
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve(Array.from(memoryFallback[storeName]?.values() || []));
    } catch {
      resolve(Array.from(memoryFallback[storeName]?.values() || []));
    }
  });
}

export async function idbPut(storeName, item) {
  const key = item.id || item.key;
  if (memoryFallback[storeName] && key) {
    memoryFallback[storeName].set(key, item);
  }
  const db = await openIdentityDb();
  if (!db) return item;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(item);
      tx.oncomplete = () => resolve(item);
      tx.onerror = () => resolve(item);
    } catch {
      resolve(item);
    }
  });
}

export async function idbDelete(storeName, key) {
  if (memoryFallback[storeName]) {
    memoryFallback[storeName].delete(key);
  }
  const db = await openIdentityDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function idbClear(storeName) {
  if (memoryFallback[storeName]) {
    memoryFallback[storeName].clear();
  }
  const db = await openIdentityDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadCustomDatasetPacks() {
  const packs = await idbGetAll(STORES.PACKS);
  return packs.sort((a, b) => (b.installedAt || '').localeCompare(a.installedAt || ''));
}

export async function saveCustomDatasetPack(rawPack) {
  const normalized = parseAndValidateDatasetPack(rawPack);
  await idbPut(STORES.PACKS, normalized);
  return normalized;
}

export async function deleteCustomDatasetPack(packId) {
  await idbDelete(STORES.PACKS, packId);
}

export function parseAndValidateDatasetPack(input) {
  const obj = typeof input === 'string' ? JSON.parse(input) : input;
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    throw new Error('Dataset pack must be a JSON object with name arrays.');
  }

  const sanitizeArr = (arr) =>
    Array.isArray(arr)
      ? Array.from(
          new Set(
            arr
              .map((v) => cleanNameEntry(v))
              .filter((v) => v.length >= 2 && v.length <= 40)
          )
        )
      : [];

  const region = String(obj.region || 'INTL').toUpperCase();
  const validRegion = REGION_CATALOG.some((r) => r.code === region) ? region : 'INTL';

  const pack = {
    id:
      String(obj.id || '').trim() ||
      `pack_${validRegion.toLowerCase()}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: String(obj.name || `${validRegion} Community Test Name Pack`).trim().slice(0, 80),
    region: validRegion,
    version: String(obj.version || '1.0.0').trim().slice(0, 24),
    sourceAttribution: String(obj.sourceAttribution || 'User Imported Fictional Test Pack').trim().slice(0, 120),
    license: String(obj.license || 'MIT / Open Test Fixture').trim().slice(0, 60),
    maleFirst: sanitizeArr(obj.maleFirst),
    femaleFirst: sanitizeArr(obj.femaleFirst),
    neutralFirst: sanitizeArr(obj.neutralFirst),
    middle: sanitizeArr(obj.middle),
    last: sanitizeArr(obj.last),
    installedAt: new Date().toISOString(),
  };

  const totalEntries =
    pack.maleFirst.length +
    pack.femaleFirst.length +
    pack.neutralFirst.length +
    pack.middle.length +
    pack.last.length;

  if (totalEntries < 2) {
    throw new Error('Dataset pack must contain at least 2 valid names across maleFirst, femaleFirst, neutralFirst, middle, or last.');
  }

  return pack;
}

export function buildDatasetPackTemplate(regionCode = 'US') {
  const reg = REGION_CATALOG.find((r) => r.code === regionCode) || REGION_CATALOG[0];
  return {
    id: `sample_${reg.code.toLowerCase()}_pack_v1`,
    name: `${reg.name} Extended Test Fixture Pack`,
    region: reg.code,
    version: '1.0.0',
    sourceAttribution: 'Advance Toolkit Open Test Fixtures (Fictional Sample Pack)',
    license: 'Public Domain / MIT',
    maleFirst: reg.maleFirst.modern.slice(0, 6),
    femaleFirst: reg.femaleFirst.modern.slice(0, 6),
    neutralFirst: reg.neutralFirst.modern.slice(0, 6),
    middle: reg.middle.slice(0, 4),
    last: reg.last.slice(0, 6),
  };
}

export async function getDatasetStatusReport() {
  const packs = await loadCustomDatasetPacks();
  const stats = getDatabaseInventoryStats(packs);
  return {
    ...stats,
    coreVersion: CORE_DATASET_VERSION,
    offlineReady: true,
    customPacks: packs,
    updateStatus: `Core v${CORE_DATASET_VERSION} active offline (${stats.totalLoadedNameRecords.toLocaleString()} source entries loaded; ${stats.regionalUniqueCombinations.toLocaleString()}+ regional combinations).`,
  };
}

export { STORES };
