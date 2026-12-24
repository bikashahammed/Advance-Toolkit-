/**
 * Advance Toolkit — Chrome Extension Stability, Tool Loading Manager,
 * Route Persistence, Diagnostics, Chunk Processing Engine & IndexedDB Job Store.
 * Strictly offline-first (zero remote calls, zero background polling).
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

const ROUTE_STORAGE_KEY = 'tk_active_route_v1';
const DIAG_STORAGE_KEY = 'tk_diagnostics_log_v1';
const MAX_DIAG_ENTRIES = 100;

const JOB_DB_NAME = 'AdvanceToolkitJobsDB';
const JOB_DB_VERSION = 1;
const JOB_STORE = 'jobs';

export const TOOL_STATES = {
  NOT_STARTED: 'NOT_STARTED',
  INITIALIZING: 'INITIALIZING',
  LOADING: 'LOADING',
  READY: 'READY',
  PROCESSING: 'PROCESSING',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED',
};

const toolRuntimeMap = new Map();
const inFlightMounts = new Set();

export function classifyError(err, fallback = 'Unexpected Runtime Error') {
  const msg = String(err instanceof Error ? err.message : err || '').toLowerCase();
  if (/chunkloaderror|loading chunk|dynamically imported module|failed to fetch dynamically|module/.test(msg)) {
    return 'Module Loading Error';
  }
  if (/429|rate limit|too many requests|quota/.test(msg)) return 'Rate Limit Error';
  if (/401|403|unauthorized|forbidden|access denied|cors|captcha|blocked/.test(msg)) {
    return 'Source Access Error';
  }
  if (/network|failed to fetch|offline|timeout|aborted|err_internet/.test(msg)) return 'Network Error';
  if (/quotaexceeded|indexeddb|storage|localstorage/.test(msg)) return 'Storage Error';
  if (/out of memory|allocation failed|maximum call stack|heap/.test(msg)) return 'Memory Error';
  if (/export|xlsx|csv|workbook|blob/.test(msg)) return 'Export Error';
  if (/invalid|malformed|validation|required/.test(msg)) return 'Data Validation Error';
  if (/render|mount|component|initializ|undefined is not/.test(msg)) {
    return 'Component Initialization Error';
  }
  return fallback;
}

export function loadDiagnostics() {
  try {
    const raw = localStorage.getItem(DIAG_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function recordDiagnostic(toolId, err, opts = {}) {
  const category = classifyError(err, opts.category);
  const entry = {
    id: `diag_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    toolId: toolId || 'global',
    jobId: opts.jobId || '',
    category,
    message: String(err instanceof Error ? err.message : err || 'Unknown error').slice(0, 320),
    timestamp: new Date().toISOString(),
  };
  try {
    const next = [entry, ...loadDiagnostics()].slice(0, MAX_DIAG_ENTRIES);
    localStorage.setItem(DIAG_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return entry;
}

// Route Persistence (never auto-redirect back to Home on reload)
const VALID_VIEWS = new Set([
  'overview',
  'launcher',
  'workspace',
  'about',
  'business-extractor',
  'b2b-enrichment',
  'email-verifier',
  'advanced-email-finder',
  'excel-dedupe',
  'identity-generator',
  'linkbridge-launcher',
  'bulk-search',
  'tool-page',
]);

export function savePersistedRoute(viewName, toolId = null) {
  if (!VALID_VIEWS.has(viewName)) return;
  const payload = {
    view: viewName,
    toolId: viewName === 'tool-page' ? toolId : null,
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(ROUTE_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore
  }
  try {
    const hash =
      viewName === 'tool-page' && toolId
        ? `#view=tool-page&tool=${encodeURIComponent(toolId)}`
        : `#view=${encodeURIComponent(viewName)}`;
    if (typeof window !== 'undefined' && window.location.hash !== hash) {
      window.history.replaceState(null, '', hash);
    }
  } catch {
    // ignore
  }
}

export function loadPersistedRoute() {
  try {
    if (typeof window !== 'undefined' && window.location.hash) {
      const p = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const v = p.get('view');
      const t = p.get('tool');
      if (v && VALID_VIEWS.has(v)) {
        return { view: v, toolId: v === 'tool-page' ? t : null };
      }
    }
  } catch {
    // ignore
  }
  try {
    const raw = localStorage.getItem(ROUTE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && VALID_VIEWS.has(parsed.view)) return parsed;
  } catch {
    // ignore
  }
  return null;
}

// Per-Tool Loading State Machine
export function getToolRuntimeState(toolId) {
  return (
    toolRuntimeMap.get(toolId) || {
      toolId,
      status: TOOL_STATES.NOT_STARTED,
      attempts: 0,
      updatedAt: new Date().toISOString(),
    }
  );
}

export function setToolRuntimeState(toolId, status, extra = {}) {
  const prev = getToolRuntimeState(toolId);
  const next = {
    toolId,
    status,
    error: status === TOOL_STATES.FAILED ? extra.error || prev.error : '',
    errorCategory: status === TOOL_STATES.FAILED ? extra.errorCategory || prev.errorCategory : '',
    attempts: extra.incrementAttempt ? prev.attempts + 1 : prev.attempts,
    updatedAt: new Date().toISOString(),
  };
  toolRuntimeMap.set(toolId, next);
  if (status !== TOOL_STATES.INITIALIZING && status !== TOOL_STATES.LOADING) {
    inFlightMounts.delete(toolId);
  }
  return next;
}

export function beginToolMount(toolId) {
  if (inFlightMounts.has(toolId)) return false;
  inFlightMounts.add(toolId);
  setToolRuntimeState(toolId, TOOL_STATES.INITIALIZING, { incrementAttempt: true });
  return true;
}

// Chunk-based Processor (handles 3,000+ rows without blocking UI thread)
export async function processInChunks({
  items,
  batchSize = 250,
  concurrency = 1,
  startIndex = 0,
  signal,
  isPaused,
  onItem,
  onBatchComplete,
  yieldMs = 4,
}) {
  const total = items.length;
  const start = Math.max(0, Math.min(startIndex || 0, total));
  const safeBatch = Math.max(1, Math.floor(batchSize || 250));
  const safeConc = Math.max(1, Math.min(8, Math.floor(concurrency || 1)));
  const totalBatches = Math.max(1, Math.ceil((total - start) / safeBatch));

  const results = [];
  const failed = [];
  let completedCount = start;
  let lastIndex = start - 1;
  let cancelled = false;

  for (let offset = start, bIdx = 0; offset < total; offset += safeBatch, bIdx++) {
    if (signal?.aborted) {
      cancelled = true;
      break;
    }
    while (isPaused && isPaused()) {
      if (signal?.aborted) {
        cancelled = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 120));
    }
    if (cancelled) break;

    const end = Math.min(total, offset + safeBatch);
    const batchResults = [];

    if (safeConc <= 1) {
      for (let i = offset; i < end; i++) {
        if (signal?.aborted) {
          cancelled = true;
          break;
        }
        try {
          const val = await onItem(items[i], i);
          results.push(val);
          batchResults.push({ index: i, result: val });
          completedCount += 1;
          lastIndex = i;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          failed.push({ index: i, error: msg });
          batchResults.push({ index: i, error: msg });
          lastIndex = i;
        }
      }
    } else {
      let cursor = offset;
      const runWorker = async () => {
        while (cursor < end && !signal?.aborted) {
          const i = cursor++;
          try {
            const val = await onItem(items[i], i);
            results.push(val);
            batchResults.push({ index: i, result: val });
            completedCount += 1;
            if (i > lastIndex) lastIndex = i;
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            failed.push({ index: i, error: msg });
            batchResults.push({ index: i, error: msg });
            if (i > lastIndex) lastIndex = i;
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(safeConc, end - offset) }, () => runWorker()));
      if (signal?.aborted) cancelled = true;
    }

    if (onBatchComplete) {
      await onBatchComplete({
        batchIndex: bIdx + 1,
        totalBatches,
        completedCount,
        failedCount: failed.length,
        totalCount: total,
        lastIndex,
        batchResults,
      });
    }

    if (yieldMs > 0 && offset + safeBatch < total) {
      await new Promise((r) => setTimeout(r, yieldMs));
    }
  }

  return { results, failed, completedCount, lastIndex, cancelled };
}

// IndexedDB Job & Checkpoint Store
function openJobsDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(JOB_DB_NAME, JOB_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(JOB_STORE)) {
        const store = db.createObjectStore(JOB_STORE, { keyPath: 'jobId' });
        store.createIndex('toolId', 'toolId', { unique: false });
        store.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveTaskJob(job) {
  try {
    const db = await openJobsDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(JOB_STORE, 'readwrite');
      tx.objectStore(JOB_STORE).put({ ...job, updatedAt: new Date().toISOString() });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch (err) {
    recordDiagnostic(job?.toolId || 'global', err, { jobId: job?.jobId, category: 'Storage Error' });
    return false;
  }
}

export async function loadLatestJobForTool(toolId) {
  try {
    const db = await openJobsDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(JOB_STORE, 'readonly');
      const req = tx.objectStore(JOB_STORE).index('toolId').getAll(toolId);
      req.onsuccess = () => {
        const list = Array.isArray(req.result) ? req.result : [];
        if (!list.length) {
          resolve(null);
          return;
        }
        list.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
        resolve(list[0]);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function deleteTaskJob(jobId) {
  try {
    const db = await openJobsDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(JOB_STORE, 'readwrite');
      tx.objectStore(JOB_STORE).delete(jobId);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

// Chunked CSV Blob Export (memory-safe for 3,000+ rows)
function escCsv(val) {
  const s = String(val ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function buildCsvBlobChunked(headers, rows, chunkSize = 500) {
  const parts = ['\uFEFF' + headers.map(escCsv).join(',') + '\r\n'];
  for (let i = 0; i < rows.length; i += chunkSize) {
    const end = Math.min(rows.length, i + chunkSize);
    const lines = [];
    for (let j = i; j < end; j++) {
      lines.push((rows[j] || []).map(escCsv).join(','));
    }
    parts.push(lines.join('\r\n') + '\r\n');
    if (end < rows.length) await new Promise((r) => setTimeout(r, 0));
  }
  return new Blob(parts, { type: 'text/csv;charset=utf-8' });
}
