/**
 * Advance Toolkit — Centralized Dynamic Module Loader & Stale-Chunk Recovery
 * Fixes React.lazy() permanent rejection caching, provides bounded backoff retries,
 * evicts stale cached module entries on failure, and guards version reloads.
 * Strictly zero idle network calls (never polls or downloads in background).
 */

import React, { lazy } from 'react';
import { classifyError, recordDiagnostic, toolLoadingManager } from './toolStability';

const CHUNK_RELOAD_KEY = 'tk_chunk_reload_guard_v1';
const CHUNK_RELOAD_COOLDOWN_MS = 30_000;

export interface ModuleEntryState {
  key: string;
  label: string;
  status: 'IDLE' | 'LOADING' | 'READY' | 'FAILED';
  attempts: number;
  lastError: string;
  errorCategory: string;
  isStaleChunk: boolean;
  updatedAt: string;
}

const moduleFactories = new Map<string, () => Promise<{ default: React.ComponentType<any> }>>();
const moduleLazyMap = new Map<string, React.LazyExoticComponent<React.ComponentType<any>>>();
const moduleStateMap = new Map<string, ModuleEntryState>();
const moduleUrlHints = new Map<string, string>();

export function isStaleChunkError(err: unknown): boolean {
  const msg = String(err instanceof Error ? err.message : err || '').toLowerCase();
  return (
    /chunkloaderror|loading chunk|loading css chunk|failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|unexpected token '<'|expected a javascript/.test(
      msg
    )
  );
}

export function extractModuleUrlFromError(err: unknown): string {
  const msg = String(err instanceof Error ? err.message : err || '');
  const m = msg.match(/https?:\/\/[^\s"'<>]+|\/(?:src|assets)\/[^\s"'<>]+/i);
  return m ? m[0].replace(/[).,;]+$/, '') : '';
}

async function evictUrlFromSwCache(url: string, clearFullModuleCache = false): Promise<void> {
  if (typeof caches !== 'undefined') {
    try {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((n) => n.startsWith('advance-toolkit-'))
          .map(async (name) => {
            const cache = await caches.open(name);
            if (url) {
              await cache.delete(url, { ignoreSearch: true });
            }
            if (clearFullModuleCache && name.includes('-modules-')) {
              await caches.delete(name);
            }
          })
      );
    } catch {
      // ignore cache eviction errors
    }
  }
  try {
    if (typeof navigator !== 'undefined' && navigator.serviceWorker?.controller) {
      if (url) {
        navigator.serviceWorker.controller.postMessage({ type: 'EVICT_URL', url });
      }
      if (clearFullModuleCache) {
        navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_MODULE_CACHE' });
      }
    }
  } catch {
    // ignore postMessage errors
  }
}

export function getModuleState(key: string): ModuleEntryState {
  return (
    moduleStateMap.get(key) || {
      key,
      label: key,
      status: 'IDLE',
      attempts: 0,
      lastError: '',
      errorCategory: '',
      isStaleChunk: false,
      updatedAt: new Date().toISOString(),
    }
  );
}

function updateModuleState(key: string, patch: Partial<ModuleEntryState>) {
  const prev = getModuleState(key);
  moduleStateMap.set(key, {
    ...prev,
    ...patch,
    updatedAt: new Date().toISOString(),
  });
}

function buildLazyWrapper<T extends React.ComponentType<any>>(
  key: string,
  factory: () => Promise<{ default: T }>,
  label: string
): React.LazyExoticComponent<T> {
  return lazy(async () => {
    toolLoadingManager.setStatus(key, 'LOADING', { incrementAttempt: true });
    updateModuleState(key, { label, status: 'LOADING', lastError: '', isStaleChunk: false });

    let lastError: unknown = null;
    const maxAttempts = 3;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const mod = await factory();
        if (!mod || !mod.default) {
          throw new Error(`Module "${label}" loaded without a valid default export.`);
        }
        toolLoadingManager.markReady(key);
        updateModuleState(key, {
          status: 'READY',
          attempts: attempt + 1,
          lastError: '',
          errorCategory: '',
          isStaleChunk: false,
        });
        return mod;
      } catch (err) {
        lastError = err;
        const failedUrl = extractModuleUrlFromError(err) || moduleUrlHints.get(key) || '';
        if (failedUrl) {
          moduleUrlHints.set(key, failedUrl);
          // Evict only the failed URL from local SW cache so retry fetches a fresh copy
          await evictUrlFromSwCache(failedUrl);
        }
        if (attempt < maxAttempts - 1) {
          const delayMs = 350 * Math.pow(2, attempt); // 350ms, 700ms
          await new Promise((r) => setTimeout(r, delayMs));
        }
      }
    }

    const stale = isStaleChunkError(lastError);
    if (stale) {
      // Only wipe the module cache after all retries fail with a confirmed stale-chunk error
      await evictUrlFromSwCache(moduleUrlHints.get(key) || '', true);
    }
    const category = classifyError(lastError);
    const message =
      lastError instanceof Error
        ? lastError.message
        : `Failed to load module "${label}". Check connection and tap Retry Tool.`;

    recordDiagnostic(key, lastError || message, { category });
    toolLoadingManager.markFailed(key, lastError || message);
    updateModuleState(key, {
      status: 'FAILED',
      attempts: maxAttempts,
      lastError: message,
      errorCategory: category,
      isStaleChunk: stale,
    });

    throw lastError instanceof Error ? lastError : new Error(message);
  });
}

export function registerLazyModule<T extends React.ComponentType<any>>(
  key: string,
  factory: () => Promise<{ default: T }>,
  label = key
): React.LazyExoticComponent<T> {
  moduleFactories.set(key, factory as () => Promise<{ default: React.ComponentType<any> }>);
  if (!moduleLazyMap.has(key)) {
    moduleLazyMap.set(key, buildLazyWrapper(key, factory, label));
  }
  return moduleLazyMap.get(key) as React.LazyExoticComponent<T>;
}

/**
 * Replaces a rejected React.lazy() instance with a fresh one so Retry Tool
 * actually re-executes dynamic import() instead of re-throwing React's cached rejection.
 */
export function resetLazyModule(key: string): void {
  const factory = moduleFactories.get(key);
  if (!factory) return;
  const prev = getModuleState(key);
  const urlHint = moduleUrlHints.get(key);
  if (urlHint) {
    void evictUrlFromSwCache(urlHint);
  }
  moduleLazyMap.set(key, buildLazyWrapper(key, factory, prev.label || key));
  toolLoadingManager.setStatus(key, 'INITIALIZING', { incrementAttempt: true });
}

export function getLazyModule<T extends React.ComponentType<any>>(
  key: string
): React.LazyExoticComponent<T> {
  const existing = moduleLazyMap.get(key);
  if (!existing) {
    throw new Error(`Lazy module "${key}" is not registered.`);
  }
  return existing as React.LazyExoticComponent<T>;
}

export function canAttemptVersionReload(): boolean {
  try {
    const raw = sessionStorage.getItem(CHUNK_RELOAD_KEY);
    if (!raw) return true;
    const ts = Number(raw);
    return !Number.isFinite(ts) || Date.now() - ts > CHUNK_RELOAD_COOLDOWN_MS;
  } catch {
    return true;
  }
}

const DATA_SAVER_STORAGE_KEY = 'tk_data_saver_v1';

export function readDataSaverFlag(): boolean {
  try {
    return localStorage.getItem(DATA_SAVER_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function syncDataSaverToSw(enabled: boolean, reg?: ServiceWorkerRegistration | null): void {
  try {
    localStorage.setItem(DATA_SAVER_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
  try {
    const target =
      (typeof navigator !== 'undefined' ? navigator.serviceWorker?.controller : null) ||
      reg?.active ||
      null;
    if (target) {
      target.postMessage({
        type: 'SET_DATA_SAVER',
        enabled: Boolean(enabled),
      });
    }
  } catch {
    // ignore postMessage errors
  }
}

export async function syncBuildIdToSw(reg?: ServiceWorkerRegistration | null): Promise<void> {
  try {
    const res = await fetch('/api/app-version', { cache: 'no-store' });
    if (!res.ok) return;
    const data = (await res.json()) as { buildId?: string };
    const buildId = typeof data?.buildId === 'string' ? data.buildId.trim() : '';
    if (!buildId) return;
    const prevBuild = localStorage.getItem('tk_last_build_id') || '';
    if (prevBuild && prevBuild !== buildId && typeof caches !== 'undefined') {
      const saver = readDataSaverFlag();
      await Promise.all([
        caches.delete('advance-toolkit-modules-v5').catch(() => undefined),
        caches.delete('advance-toolkit-shell-v4').catch(() => undefined),
      ]);
      syncDataSaverToSw(saver, reg);
    }
    localStorage.setItem('tk_last_build_id', buildId);
    const target =
      (typeof navigator !== 'undefined' ? navigator.serviceWorker?.controller : null) ||
      reg?.active ||
      null;
    if (target) {
      target.postMessage({ type: 'SYNC_BUILD_ID', buildId });
    }
  } catch {
    // offline — preserve locally cached modules
  }
}

export interface CacheStorageStats {
  shellEntries: number;
  moduleEntries: number;
  staticEntries: number;
  obsoleteCaches: number;
  totalEntries: number;
  estimatedKb: number;
}

export async function getCacheStorageStats(): Promise<CacheStorageStats> {
  if (typeof caches === 'undefined') {
    return {
      shellEntries: 0,
      moduleEntries: 0,
      staticEntries: 0,
      obsoleteCaches: 0,
      totalEntries: 0,
      estimatedKb: 0,
    };
  }
  let shellEntries = 0;
  let moduleEntries = 0;
  let staticEntries = 0;
  let obsoleteCaches = 0;
  try {
    const names = await caches.keys();
    for (const name of names) {
      if (!name.startsWith('advance-toolkit-')) continue;
      if (name === 'advance-toolkit-shell-v4') {
        const c = await caches.open(name);
        const ks = await c.keys();
        shellEntries += ks.filter(
          (r) => !r.url.endsWith('/__tk_data_saver__') && !r.url.endsWith('/__tk_build_id__')
        ).length;
      } else if (name === 'advance-toolkit-modules-v5') {
        const c = await caches.open(name);
        moduleEntries += (await c.keys()).length;
      } else if (name === 'advance-toolkit-static-v3') {
        const c = await caches.open(name);
        staticEntries += (await c.keys()).length;
      } else {
        obsoleteCaches += 1;
      }
    }
  } catch {
    // ignore
  }
  let estimatedKb = 0;
  try {
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      if (est?.usage) estimatedKb = Math.round(est.usage / 1024);
    }
  } catch {
    // ignore
  }
  return {
    shellEntries,
    moduleEntries,
    staticEntries,
    obsoleteCaches,
    totalEntries: shellEntries + moduleEntries + staticEntries,
    estimatedKb,
  };
}

export async function pruneObsoleteCaches(): Promise<number> {
  if (typeof caches === 'undefined') return 0;
  const keep = new Set([
    'advance-toolkit-shell-v4',
    'advance-toolkit-modules-v5',
    'advance-toolkit-static-v3',
  ]);
  try {
    const names = await caches.keys();
    const obsolete = names.filter((n) => n.startsWith('advance-toolkit-') && !keep.has(n));
    await Promise.all(obsolete.map((n) => caches.delete(n)));
    if (navigator.serviceWorker?.controller) {
      navigator.serviceWorker.controller.postMessage({ type: 'PRUNE_OBSOLETE_CACHES' });
    }
    return obsolete.length;
  } catch {
    return 0;
  }
}

export async function checkForAppUpdate(): Promise<'updated' | 'up-to-date' | 'offline'> {
  try {
    const res = await fetch('/api/app-version', { cache: 'no-store' });
    if (!res.ok) return 'offline';
    const data = (await res.json()) as { buildId?: string };
    const prevBuild = localStorage.getItem('tk_last_build_id') || '';
    const nextBuild = typeof data?.buildId === 'string' ? data.buildId.trim() : '';
    if (nextBuild) {
      localStorage.setItem('tk_last_build_id', nextBuild);
    }
    let reg: ServiceWorkerRegistration | undefined;
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      reg = await navigator.serviceWorker.getRegistration('/');
      if (reg) await reg.update().catch(() => undefined);
      const target = navigator.serviceWorker?.controller || reg?.active || null;
      if (target && nextBuild) {
        target.postMessage({ type: 'SYNC_BUILD_ID', buildId: nextBuild });
      }
    }
    if (prevBuild && nextBuild && prevBuild !== nextBuild) {
      if (typeof caches !== 'undefined') {
        const saver = readDataSaverFlag();
        await Promise.all([
          caches.delete('advance-toolkit-shell-v4'),
          caches.delete('advance-toolkit-modules-v5'),
        ]);
        syncDataSaverToSw(saver, reg);
        const target = navigator.serviceWorker?.controller || reg?.active || null;
        if (target) {
          target.postMessage({ type: 'SYNC_BUILD_ID', buildId: nextBuild });
        }
      }
      return 'updated';
    }
    return 'up-to-date';
  } catch {
    return 'offline';
  }
}

/**
 * Safe one-time version recovery: refreshes ONLY shell and module caches while
 * preserving unchanged static assets (icons, themes, logos) and all user data.
 * Guarded by sessionStorage cooldown so it can NEVER cause a reload loop.
 */
export async function performSafeVersionReload(): Promise<boolean> {
  if (!canAttemptVersionReload()) return false;
  try {
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
  } catch {
    // ignore
  }
  const saver = readDataSaverFlag();
  try {
    if (typeof caches !== 'undefined') {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter(
            (n) =>
              n.startsWith('advance-toolkit-') &&
              !n.includes('-static-v3')
          )
          .map((n) => caches.delete(n))
      );
    }
  } catch {
    // ignore
  }
  syncDataSaverToSw(saver);
  try {
    if (navigator.serviceWorker?.controller) {
      navigator.serviceWorker.controller.postMessage({ type: 'SKIP_WAITING' });
    }
  } catch {
    // ignore
  }
  window.location.reload();
  return true;
}

export async function clearModuleCacheAndReport(): Promise<number> {
  if (typeof caches === 'undefined') return 0;
  try {
    const names = await caches.keys();
    const targets = names.filter((n) => n.startsWith('advance-toolkit-') && n.includes('-modules-'));
    await Promise.all(targets.map((n) => caches.delete(n)));
    return targets.length;
  } catch {
    return 0;
  }
}
