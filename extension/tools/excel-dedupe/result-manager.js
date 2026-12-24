/**
 * Advance Toolkit — Excel Deduplication Result Manager
 * Stores cleaned rows, removed duplicates, detected URL/Phone keys, view tab, pagination, and search state.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

export class ExcelDedupeResultManager {
  constructor() {
    this.reset();
  }

  reset() {
    this.headerRow = null;
    this.uniqueRows = [];
    this.duplicateRows = [];
    this.columnCount = 0;
    this.includeHeaderRow = true;
    this.comparisonColumns = 2;
    this.comparisonMode = 'url_or_phone';
    this.urlColIndex = 0;
    this.phoneColIndex = 1;
    this.activeTab = 'cleaned'; // 'cleaned' | 'duplicates'
    this.searchQuery = '';
    this.page = 1;
    this.pageSize = 100;
    this.stats = {
      totalInputRows: 0,
      uniqueRows: 0,
      duplicateRowsRemoved: 0,
      totalColumns: 0,
      comparisonColumns: 2,
      comparisonMode: 'url_or_phone',
      urlColIndex: 0,
      phoneColIndex: 1,
      processingMs: 0,
      processingStatus: 'Ready',
    };
  }

  setResult(result, options = {}) {
    this.headerRow = result.headerRow || null;
    this.uniqueRows = Array.isArray(result.uniqueRows) ? result.uniqueRows : [];
    this.duplicateRows = Array.isArray(result.duplicateRows) ? result.duplicateRows : [];
    this.stats = { ...(result.stats || this.stats) };
    this.columnCount = this.stats.totalColumns || 0;
    this.includeHeaderRow = options.includeHeaderRow !== false;
    this.comparisonColumns = this.stats.comparisonColumns || 2;
    this.comparisonMode = this.stats.comparisonMode || options.comparisonMode || 'url_or_phone';
    this.urlColIndex = Number.isInteger(this.stats.urlColIndex) ? this.stats.urlColIndex : 0;
    this.phoneColIndex = Number.isInteger(this.stats.phoneColIndex) ? this.stats.phoneColIndex : 1;
    this.page = 1;
    this.searchQuery = '';
  }

  getDisplayHeaders() {
    if (this.headerRow && this.headerRow.length) {
      return this.headerRow.map((h, idx) => (String(h || '').trim() ? String(h) : `Column ${idx + 1}`));
    }
    const headers = [];
    for (let i = 0; i < this.columnCount; i++) {
      headers.push(`Column ${i + 1}`);
    }
    return headers;
  }

  getAllCleanedRowsWithHeader() {
    const out = [];
    if (this.headerRow && this.includeHeaderRow) {
      out.push(this.headerRow.slice());
    }
    for (const r of this.uniqueRows) {
      out.push(r.slice());
    }
    return out;
  }

  getFilteredRows() {
    const q = String(this.searchQuery || '').trim().toLowerCase();
    if (this.activeTab === 'duplicates') {
      if (!q) return this.duplicateRows;
      return this.duplicateRows.filter((d) =>
        d.row.some((cell) => String(cell ?? '').toLowerCase().includes(q)) ||
        String(d.matchedOn || '').toLowerCase().includes(q) ||
        String(d.removedRowNumber).includes(q) ||
        String(d.originalRowNumber).includes(q)
      );
    }
    if (!q) return this.uniqueRows;
    return this.uniqueRows.filter((r) =>
      r.some((cell) => String(cell ?? '').toLowerCase().includes(q))
    );
  }
}
