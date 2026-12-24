/**
 * Advance Toolkit — Global Stability, Tool Loading Manager, Error Diagnostics,
 * Route Persistence, Chunk Processing Engine & IndexedDB Job Checkpoint Store.
 * Strictly offline-first (zero remote logging, zero background polling).
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

export type ToolLoadStatus =
  | 'NOT_STARTED'
  | 'INITIALIZING'
  | 'LOADING'
  | 'READY'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

export type ErrorCategory =
  | 'Component Initialization Error'
  | 'Module Loading Error'
  | 'Network Error'
  | 'Source Access Error'
  | 'Rate Limit Error'
  | 'Data Validation Error'
  | 'Storage Error'
  | 'Memory Error'
  | 'Export Error'
  | 'Unexpected Runtime Error';

export interface DiagnosticEntry {
  id: string;
  toolId: string;
  jobId?: string;
  category: ErrorCategory;
  message: string;
  timestamp: string;
}

export interface PersistedRoute {
  view: string;
  toolId: string | null;
  updatedAt: string;
}

export interface ToolRuntimeState {
  toolId: string;
  status: ToolLoadStatus;
  error?: string;
  errorCategory?: ErrorCategory;
  attempts: number;
  updatedAt: string;
}

export interface PersistentTaskJob<T = unknown> {
  jobId: string;
  toolId: string;
  createdAt: string;
  updatedAt: string;
  status: 'PENDING' | 'RUNNING' | 'PAUSED' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  totalCount: number;
  completedCount: number;
  failedCount: number;
  pendingCount: number;
  currentBatch: number;
  totalBatches: number;
  lastCheckpointIndex: number;
  query?: string;
  results: T[];
  failedItems?: Array<{ index: number; key: string; error: string }>;
  meta?: Record<string, unknown>;
}

const ROUTE_STORAGE_KEY = 'tk_active_route_v1';
const DIAG_STORAGE_KEY = 'tk_diagnostics_log_v1';
const MAX_DIAG_ENTRIES = 100;

const JOB_DB_NAME = 'AdvanceToolkitJobsDB';
const JOB_DB_VERSION = 1;
const JOB_STORE = 'jobs';

// ---------------------------------------------------------------------------
// 1. Error Classification & Local Diagnostic Log (Zero Network Upload)
// ---------------------------------------------------------------------------
export function classifyError(err: unknown, fallback?: ErrorCategory): ErrorCategory {
  const msg = String(err instanceof Error ? err.message : err || '').toLowerCase();
  if (/chunkloaderror|loading chunk|dynamically imported module|failed to fetch dynamically|module/.test(msg)) {
    return 'Module Loading Error';
  }
  if (/429|rate limit|too many requests|quota/.test(msg)) return 'Rate Limit Error';
  if (/401|403|unauthorized|forbidden|access denied|cors|captcha|blocked/.test(msg)) {
    return 'Source Access Error';
  }
  if (/network|failed to fetch|offline|timeout|aborted|econnrefused|err_internet/.test(msg)) {
    return 'Network Error';
  }
  if (/quotaexceeded|indexeddb|storage|localstorage/.test(msg)) return 'Storage Error';
  if (/out of memory|allocation failed|maximum call stack|heap/.test(msg)) return 'Memory Error';
  if (/export|xlsx|csv|workbook|blob/.test(msg)) return 'Export Error';
  if (/invalid|malformed|validation|required/.test(msg)) return 'Data Validation Error';
  if (/render|mount|hook|component|initializ|undefined is not/.test(msg)) {
    return 'Component Initialization Error';
  }
  return fallback || 'Unexpected Runtime Error';
}

export function loadDiagnostics(): DiagnosticEntry[] {
  try {
    const raw = localStorage.getItem(DIAG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DiagnosticEntry[]) : [];
  } catch {
    return [];
  }
}

export function recordDiagnostic(
  toolId: string,
  err: unknown,
  options?: { jobId?: string; category?: ErrorCategory }
): DiagnosticEntry {
  const category = classifyError(err, options?.category);
  const rawMsg = err instanceof Error ? err.message : String(err || 'Unknown error');
  const entry: DiagnosticEntry = {
    id: `diag_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    toolId: toolId || 'global',
    jobId: options?.jobId,
    category,
    message: rawMsg.slice(0, 320),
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

export function clearDiagnostics(): void {
  try {
    localStorage.removeItem(DIAG_STORAGE_KEY);
  } catch {
    // ignore
  }
}

// ---------------------------------------------------------------------------
// 2. Route Persistence Protection (Never Lose Active Tool on Refresh)
// ---------------------------------------------------------------------------
const VALID_VIEWS = new Set([
  'overview',
  'launcher',
  'workspace',
  'settings',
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

export function savePersistedRoute(view: string, toolId: string | null): void {
  if (!VALID_VIEWS.has(view)) return;
  const payload: PersistedRoute = {
    view,
    toolId: view === 'tool-page' ? toolId : null,
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(ROUTE_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore
  }
  try {
    const hash = view === 'tool-page' && toolId ? `#view=tool-page&tool=${encodeURIComponent(toolId)}` : `#view=${encodeURIComponent(view)}`;
    if (typeof window !== 'undefined' && window.location.hash !== hash) {
      window.history.replaceState(null, '', hash);
    }
  } catch {
    // ignore history errors inside sandboxed iframes
  }
}

export function loadPersistedRoute(): PersistedRoute | null {
  try {
    if (typeof window !== 'undefined' && window.location.hash) {
      const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const v = params.get('view');
      const t = params.get('tool');
      if (v && VALID_VIEWS.has(v)) {
        return {
          view: v,
          toolId: v === 'tool-page' ? t : null,
          updatedAt: new Date().toISOString(),
        };
      }
    }
  } catch {
    // ignore
  }
  try {
    const raw = localStorage.getItem(ROUTE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedRoute;
    if (parsed && typeof parsed.view === 'string' && VALID_VIEWS.has(parsed.view)) {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

// ---------------------------------------------------------------------------
// 3. Centralized Tool Loading Manager (Independent Per-Tool State Machine)
// ---------------------------------------------------------------------------
type Listener = (states: Record<string, ToolRuntimeState>) => void;

class ToolLoadingManagerImpl {
  private states = new Map<string, ToolRuntimeState>();
  private inFlight = new Set<string>();
  private listeners = new Set<Listener>();

  getState(toolId: string): ToolRuntimeState {
    return (
      this.states.get(toolId) || {
        toolId,
        status: 'NOT_STARTED',
        attempts: 0,
        updatedAt: new Date().toISOString(),
      }
    );
  }

  getAllStates(): Record<string, ToolRuntimeState> {
    const out: Record<string, ToolRuntimeState> = {};
    for (const [k, v] of this.states.entries()) out[k] = v;
    return out;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snap = this.getAllStates();
    for (const listener of this.listeners) {
      try {
        listener(snap);
      } catch {
        // never let a subscriber break others
      }
    }
  }

  setStatus(
    toolId: string,
    status: ToolLoadStatus,
    extra?: { error?: string; errorCategory?: ErrorCategory; incrementAttempt?: boolean }
  ): ToolRuntimeState {
    const prev = this.getState(toolId);
    const next: ToolRuntimeState = {
      toolId,
      status,
      error: status === 'FAILED' ? extra?.error || prev.error : undefined,
      errorCategory: status === 'FAILED' ? extra?.errorCategory || prev.errorCategory : undefined,
      attempts: extra?.incrementAttempt ? prev.attempts + 1 : prev.attempts,
      updatedAt: new Date().toISOString(),
    };
    this.states.set(toolId, next);
    if (status === 'READY' || status === 'FAILED' || status === 'CANCELLED' || status === 'COMPLETED') {
      this.inFlight.delete(toolId);
    }
    this.emit();
    return next;
  }

  beginMount(toolId: string): boolean {
    if (this.inFlight.has(toolId)) return false;
    this.inFlight.add(toolId);
    this.setStatus(toolId, 'INITIALIZING', { incrementAttempt: true });
    return true;
  }

  markReady(toolId: string): void {
    this.setStatus(toolId, 'READY');
  }

  markFailed(toolId: string, err: unknown): void {
    const entry = recordDiagnostic(toolId, err);
    this.setStatus(toolId, 'FAILED', { error: entry.message, errorCategory: entry.category });
  }
}

export const toolLoadingManager = new ToolLoadingManagerImpl();

// ---------------------------------------------------------------------------
// 4. Chunk-Based Processing Engine (Supports 3,000–5,000+ Records Smoothly)
// ---------------------------------------------------------------------------
export interface ChunkProcessorOptions<T, R> {
  items: T[];
  batchSize?: number;
  concurrency?: number;
  startIndex?: number;
  signal?: AbortSignal;
  isPaused?: () => boolean;
  onItem: (item: T, index: number) => Promise<R> | R;
  onBatchComplete?: (info: {
    batchIndex: number;
    totalBatches: number;
    completedCount: number;
    failedCount: number;
    totalCount: number;
    lastIndex: number;
    batchResults: Array<{ index: number; result?: R; error?: string }>;
  }) => Promise<void> | void;
  yieldMs?: number;
}

export interface ChunkProcessorResult<R> {
  results: R[];
  failed: Array<{ index: number; error: string }>;
  completedCount: number;
  lastIndex: number;
  cancelled: boolean;
}

export function getAdaptiveBatchConfig(taskType: 'local' | 'network' | 'export', totalItems: number) {
  const isMobile =
    typeof navigator !== 'undefined' && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '');
  const lowMem = typeof navigator !== 'undefined' && Number((navigator as Navigator & { deviceMemory?: number }).deviceMemory || 4) <= 2;

  if (taskType === 'local') {
    const batchSize = lowMem || isMobile ? 250 : totalItems >= 3000 ? 500 : 300;
    return { batchSize, concurrency: 1, yieldMs: 4 };
  }
  if (taskType === 'export') {
    return { batchSize: lowMem || isMobile ? 350 : 750, concurrency: 1, yieldMs: 2 };
  }
  return { batchSize: isMobile ? 8 : 15, concurrency: isMobile ? 2 : 4, yieldMs: 12 };
}

export async function processInChunks<T, R>(
  opts: ChunkProcessorOptions<T, R>
): Promise<ChunkProcessorResult<R>> {
  const total = opts.items.length;
  const start = Math.max(0, Math.min(opts.startIndex || 0, total));
  const batchSize = Math.max(1, Math.floor(opts.batchSize || 200));
  const concurrency = Math.max(1, Math.min(8, Math.floor(opts.concurrency || 1)));
  const yieldMs = opts.yieldMs ?? 4;

  const results: R[] = [];
  const failed: Array<{ index: number; error: string }> = [];
  let completedCount = start;
  let lastIndex = start - 1;
  let cancelled = false;
  const totalBatches = Math.max(1, Math.ceil((total - start) / batchSize));

  for (let offset = start, batchIndex = 0; offset < total; offset += batchSize, batchIndex++) {
    if (opts.signal?.aborted) {
      cancelled = true;
      break;
    }
    while (opts.isPaused?.()) {
      if (opts.signal?.aborted) {
        cancelled = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 120));
    }
    if (cancelled) break;

    const end = Math.min(total, offset + batchSize);
    const batchResults: Array<{ index: number; result?: R; error?: string }> = [];

    if (concurrency <= 1) {
      for (let i = offset; i < end; i++) {
        if (opts.signal?.aborted) {
          cancelled = true;
          break;
        }
        try {
          const val = await opts.onItem(opts.items[i], i);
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
      const worker = async () => {
        while (cursor < end && !opts.signal?.aborted) {
          const i = cursor++;
          try {
            const val = await opts.onItem(opts.items[i], i);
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
      await Promise.all(Array.from({ length: Math.min(concurrency, end - offset) }, () => worker()));
      if (opts.signal?.aborted) cancelled = true;
    }

    if (opts.onBatchComplete) {
      await opts.onBatchComplete({
        batchIndex: batchIndex + 1,
        totalBatches,
        completedCount,
        failedCount: failed.length,
        totalCount: total,
        lastIndex,
        batchResults,
      });
    }

    if (yieldMs > 0 && offset + batchSize < total) {
      await new Promise((r) => setTimeout(r, yieldMs));
    }
  }

  return { results, failed, completedCount, lastIndex, cancelled };
}

// ---------------------------------------------------------------------------
// 5. Persistent Task & Checkpoint Store (IndexedDB — NOT chrome.storage.local)
// ---------------------------------------------------------------------------
function openJobsDB(): Promise<IDBDatabase> {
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

export async function saveTaskJob<T = unknown>(job: PersistentTaskJob<T>): Promise<boolean> {
  try {
    const db = await openJobsDB();
    return await new Promise<boolean>((resolve) => {
      const tx = db.transaction(JOB_STORE, 'readwrite');
      tx.objectStore(JOB_STORE).put({ ...job, updatedAt: new Date().toISOString() });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch (err) {
    recordDiagnostic(job.toolId, err, { jobId: job.jobId, category: 'Storage Error' });
    return false;
  }
}

export async function loadTaskJob<T = unknown>(jobId: string): Promise<PersistentTaskJob<T> | null> {
  try {
    const db = await openJobsDB();
    return await new Promise<PersistentTaskJob<T> | null>((resolve) => {
      const tx = db.transaction(JOB_STORE, 'readonly');
      const req = tx.objectStore(JOB_STORE).get(jobId);
      req.onsuccess = () => resolve((req.result as PersistentTaskJob<T>) || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function loadLatestJobForTool<T = unknown>(
  toolId: string
): Promise<PersistentTaskJob<T> | null> {
  try {
    const db = await openJobsDB();
    return await new Promise<PersistentTaskJob<T> | null>((resolve) => {
      const tx = db.transaction(JOB_STORE, 'readonly');
      const idx = tx.objectStore(JOB_STORE).index('toolId');
      const req = idx.getAll(toolId);
      req.onsuccess = () => {
        const list = Array.isArray(req.result) ? (req.result as PersistentTaskJob<T>[]) : [];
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

export async function deleteTaskJob(jobId: string): Promise<boolean> {
  try {
    const db = await openJobsDB();
    return await new Promise<boolean>((resolve) => {
      const tx = db.transaction(JOB_STORE, 'readwrite');
      tx.objectStore(JOB_STORE).delete(jobId);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// 6. Safe Chunked Export (CSV / JSON Blob Parts — Preserves Leading Zeros)
// ---------------------------------------------------------------------------
function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export async function buildCsvBlobChunked(
  headers: string[],
  rows: unknown[][],
  options?: {
    chunkSize?: number;
    signal?: AbortSignal;
    onProgress?: (pct: number, done: number, total: number) => void;
  }
): Promise<{ blob: Blob; exportedCount: number; cancelled: boolean }> {
  const chunkSize = Math.max(100, options?.chunkSize || 500);
  const parts: string[] = ['\uFEFF' + headers.map(escapeCsvCell).join(',') + '\r\n'];
  const total = rows.length;
  let exportedCount = 0;

  for (let i = 0; i < total; i += chunkSize) {
    if (options?.signal?.aborted) {
      return { blob: new Blob([], { type: 'text/csv;charset=utf-8' }), exportedCount, cancelled: true };
    }
    const end = Math.min(total, i + chunkSize);
    const lines: string[] = [];
    for (let j = i; j < end; j++) {
      lines.push((rows[j] || []).map(escapeCsvCell).join(','));
    }
    parts.push(lines.join('\r\n') + '\r\n');
    exportedCount = end;
    options?.onProgress?.(total ? Math.round((end / total) * 100) : 100, end, total);
    if (end < total) await new Promise((r) => setTimeout(r, 0));
  }

  return {
    blob: new Blob(parts, { type: 'text/csv;charset=utf-8' }),
    exportedCount,
    cancelled: false,
  };
}

export async function buildJsonBlobChunked(
  items: unknown[],
  options?: {
    chunkSize?: number;
    signal?: AbortSignal;
    onProgress?: (pct: number, done: number, total: number) => void;
  }
): Promise<{ blob: Blob; exportedCount: number; cancelled: boolean }> {
  const chunkSize = Math.max(100, options?.chunkSize || 500);
  const parts: string[] = ['['];
  const total = items.length;
  let exportedCount = 0;

  for (let i = 0; i < total; i += chunkSize) {
    if (options?.signal?.aborted) {
      return { blob: new Blob([], { type: 'application/json;charset=utf-8' }), exportedCount, cancelled: true };
    }
    const end = Math.min(total, i + chunkSize);
    const serialized = items
      .slice(i, end)
      .map((item) => JSON.stringify(item))
      .join(',\n');
    parts.push((i > 0 ? ',\n' : '') + serialized);
    exportedCount = end;
    options?.onProgress?.(total ? Math.round((end / total) * 100) : 100, end, total);
    if (end < total) await new Promise((r) => setTimeout(r, 0));
  }
  parts.push(']');

  return {
    blob: new Blob(parts, { type: 'application/json;charset=utf-8' }),
    exportedCount,
    cancelled: false,
  };
}

export function downloadBlobSafely(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener noreferrer';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1800);
}
