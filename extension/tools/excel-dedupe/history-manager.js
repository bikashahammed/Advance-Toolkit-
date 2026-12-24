/**
 * Advance Toolkit — Local Session History Manager
 * Records concise metadata summaries of local deduplication runs without external telemetry.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

const HISTORY_KEY = 'atk_excel_dedupe_history_v1';
const MAX_ITEMS = 12;

export function loadDedupeHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveDedupeHistoryEntry(stats) {
  try {
    const list = loadDedupeHistory();
    const entry = {
      id: `dedupe_${Date.now()}`,
      timestamp: new Date().toISOString(),
      totalInputRows: stats.totalInputRows || 0,
      uniqueRows: stats.uniqueRows || 0,
      duplicateRowsRemoved: stats.duplicateRowsRemoved || 0,
      totalColumns: stats.totalColumns || 0,
      processingMs: stats.processingMs || 0,
    };
    const next = [entry, ...list].slice(0, MAX_ITEMS);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}

export function clearDedupeHistory() {
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch {
    // ignore
  }
  return [];
}
