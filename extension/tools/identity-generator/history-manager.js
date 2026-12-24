/**
 * Advance Toolkit — Identity Generator Generation History Manager (IndexedDB)
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { idbClear, idbDelete, idbGetAll, idbPut, STORES } from './dataset-manager.js';

const MAX_HISTORY_BATCHES = 30;

export async function loadIdentityHistory() {
  const list = await idbGetAll(STORES.HISTORY);
  return list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export async function recordIdentityBatchHistory({ config, records }) {
  if (!Array.isArray(records) || !records.length) return null;
  const entry = {
    id: `hist_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
    count: records.length,
    mode: config.mode,
    region: config.region,
    gender: config.gender,
    nameStyle: config.nameStyle,
    providerDomain: config.providerDomain === 'custom' ? config.customDomain || 'custom' : config.providerDomain,
    sampleNames: records.slice(0, 3).map((r) => r.fullName),
    records: records.slice(0, 100), // cap stored snapshot to keep IDB lean
  };
  await idbPut(STORES.HISTORY, entry);

  const all = await loadIdentityHistory();
  if (all.length > MAX_HISTORY_BATCHES) {
    for (const old of all.slice(MAX_HISTORY_BATCHES)) {
      await idbDelete(STORES.HISTORY, old.id);
    }
  }
  return entry;
}

export async function deleteHistoryEntry(id) {
  await idbDelete(STORES.HISTORY, id);
}

export async function clearIdentityHistory() {
  await idbClear(STORES.HISTORY);
}
