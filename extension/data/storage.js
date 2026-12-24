/**
 * Bikash Ultimate Research Toolkit - Storage & IndexedDB Layer
 * Uses chrome.storage.local for lightweight settings/stats and IndexedDB for large datasets.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import {
  compatStorageGet,
  compatStorageSet,
  detectBrowserCapabilities,
} from '../core/browser-compat.js';

const DB_NAME = 'BikashResearchToolkitDB';
const DB_VERSION = 1;
const STORE_RECORDS = 'records';
const STORE_LOGS = 'activity_logs';

export const SETTINGS_KEY = 'toolkit_settings';
export const STATS_KEY = 'toolkit_stats';

export const SYNC_CHANNEL_NAME = 'advance_toolkit_sync';

export function notifyToolkitSync(reason = 'update') {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(SYNC_CHANNEL_NAME);
      ch.postMessage({ reason, ts: Date.now() });
      ch.close();
    }
  } catch {
    // ignore BroadcastChannel unavailability
  }
}

export async function getStorageItem(key, fallback = null) {
  const res = await compatStorageGet([key]);
  return res && res[key] !== undefined ? res[key] : fallback;
}

export async function setStorageItem(key, value) {
  await compatStorageSet({ [key]: value });
  notifyToolkitSync(`storage:${key}`);
}

let cachedDbPromise = null;

function openDatabase() {
  if (cachedDbPromise) return cachedDbPromise;
  cachedDbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (ev) => {
      const db = ev.target.result;
      if (!db.objectStoreNames.contains(STORE_RECORDS)) {
        const store = db.createObjectStore(STORE_RECORDS, { keyPath: 'id' });
        store.createIndex('category', 'category', { unique: false });
        store.createIndex('url', 'url', { unique: false });
        store.createIndex('collectedAt', 'collectedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_LOGS)) {
        const logStore = db.createObjectStore(STORE_LOGS, { keyPath: 'id' });
        logStore.createIndex('timestamp', 'timestamp', { unique: false });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        cachedDbPromise = null;
      };
      db.onclose = () => {
        cachedDbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      cachedDbPromise = null;
      reject(req.error);
    };
  });
  return cachedDbPromise;
}

export async function getAllRecords() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECORDS, 'readonly');
    const req = tx.objectStore(STORE_RECORDS).getAll();
    req.onsuccess = () => {
      const list = Array.isArray(req.result) ? req.result : [];
      list.sort((a, b) => new Date(b.collectedAt).getTime() - new Date(a.collectedAt).getTime());
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveRecords(records) {
  if (!Array.isArray(records) || records.length === 0) return [];
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECORDS, 'readwrite');
    const store = tx.objectStore(STORE_RECORDS);
    const saved = [];
    for (const r of records) {
      const item = {
        id: r.id || `rec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        title: r.title || r.name || r.url || 'Untitled Record',
        url: r.url || '',
        sourceUrl: r.sourceUrl || r.url || '',
        category: r.category || 'General',
        tags: Array.isArray(r.tags) ? r.tags : [],
        verificationStatus: r.verificationStatus || 'unverified',
        collectedAt: r.collectedAt || new Date().toISOString(),
        toolId: r.toolId || 'manual',
        details: r.details || {},
      };
      store.put(item);
      saved.push(item);
    }
    tx.oncomplete = () => {
      notifyToolkitSync('records:save');
      resolve(saved);
    };
    tx.onerror = () => reject(tx.error);
  });
}

export async function updateRecord(record) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECORDS, 'readwrite');
    tx.objectStore(STORE_RECORDS).put(record);
    tx.oncomplete = () => {
      notifyToolkitSync('records:update');
      resolve(record);
    };
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteRecords(ids) {
  if (!Array.isArray(ids) || ids.length === 0) return;
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECORDS, 'readwrite');
    const store = tx.objectStore(STORE_RECORDS);
    for (const id of ids) {
      store.delete(id);
    }
    tx.oncomplete = () => {
      notifyToolkitSync('records:delete');
      resolve();
    };
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllRecords() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECORDS, 'readwrite');
    tx.objectStore(STORE_RECORDS).clear();
    tx.oncomplete = () => {
      notifyToolkitSync('records:clear');
      resolve();
    };
    tx.onerror = () => reject(tx.error);
  });
}

export async function logActivity(entry) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_LOGS, 'readwrite');
    const logItem = {
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      toolId: entry.toolId,
      toolName: entry.toolName,
      activityType: entry.activityType || 'Tool Execution',
      recordsProcessed: Number(entry.recordsProcessed || 0),
      durationMs: Number(entry.durationMs || 0),
      error: entry.error || '',
      status: entry.status || 'success',
      summary: entry.summary || '',
      timestamp: new Date().toISOString(),
    };
    tx.objectStore(STORE_LOGS).put(logItem);
    tx.oncomplete = () => {
      notifyToolkitSync('activity:log');
      resolve(logItem);
    };
    tx.onerror = () => reject(tx.error);
  });
}

export async function getActivityLogs(limit = 100) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_LOGS, 'readonly');
    const req = tx.objectStore(STORE_LOGS).getAll();
    req.onsuccess = () => {
      const list = Array.isArray(req.result) ? req.result : [];
      list.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      resolve(limit > 0 ? list.slice(0, limit) : list);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function clearActivityLogs(toolId = null) {
  const db = await openDatabase();
  if (!toolId) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_LOGS, 'readwrite');
      tx.objectStore(STORE_LOGS).clear();
      tx.oncomplete = () => {
        notifyToolkitSync('activity:clear');
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    });
  }
  const all = await getActivityLogs(0);
  const toDelete = all.filter((l) => l.toolId === toolId).map((l) => l.id);
  if (!toDelete.length) return;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_LOGS, 'readwrite');
    const store = tx.objectStore(STORE_LOGS);
    toDelete.forEach((id) => store.delete(id));
    tx.oncomplete = () => {
      notifyToolkitSync('activity:clear');
      resolve();
    };
    tx.onerror = () => reject(tx.error);
  });
}

export async function getIndexedDbUsageStats() {
  const recs = await getAllRecords();
  const logs = await getActivityLogs(0);
  const recBytes = new TextEncoder().encode(JSON.stringify(recs)).length;
  const logBytes = new TextEncoder().encode(JSON.stringify(logs)).length;
  const caps = detectBrowserCapabilities();
  return {
    recordsCount: recs.length,
    logsCount: logs.length,
    approxBytes: recBytes + logBytes,
    indexedDbSupported: caps.apis.indexedDB.supported,
  };
}

