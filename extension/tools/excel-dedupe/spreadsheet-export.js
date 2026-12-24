/**
 * Advance Toolkit — Spreadsheet Export Module
 * Exports cleaned worksheet data to XLSX (preserving leading zeros as inlineStr), CSV, TSV, TXT, and JSON.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { buildCsvString, buildXlsxBytes, escapeCsvCell } from '../xlsx-exporter.js';
import { buildClipboardTsvFromRows } from './clipboard-export.js';

export function buildDedupeXlsxExport(headerRow, uniqueRows, includeHeaderRow = true) {
  if (includeHeaderRow && headerRow && headerRow.length) {
    // Ensure every cell stays a string so OOXML writes inlineStr & keeps leading zeros!
    const strHeaders = headerRow.map((h) => String(h ?? ''));
    const strRows = uniqueRows.map((r) => r.map((c) => String(c ?? '')));
    return buildXlsxBytes('Cleaned Worksheet', strHeaders, strRows);
  }
  if (!uniqueRows.length) {
    return buildXlsxBytes('Cleaned Worksheet', [], []);
  }
  const firstAsHeaders = uniqueRows[0].map((c) => String(c ?? ''));
  const restRows = uniqueRows.slice(1).map((r) => r.map((c) => String(c ?? '')));
  return buildXlsxBytes('Cleaned Worksheet', firstAsHeaders, restRows);
}

export function buildDedupeCsvExport(headerRow, uniqueRows, includeHeaderRow = true) {
  if (includeHeaderRow && headerRow && headerRow.length) {
    return buildCsvString(
      headerRow.map((h) => String(h ?? '')),
      uniqueRows.map((r) => r.map((c) => String(c ?? '')))
    );
  }
  const lines = uniqueRows.map((r) => r.map((c) => escapeCsvCell(String(c ?? ''))).join(','));
  return '\uFEFF' + lines.join('\r\n');
}

export function buildDedupeTsvExport(allRows) {
  return buildClipboardTsvFromRows(allRows);
}

export function buildDedupeTxtExport(allRows) {
  return buildClipboardTsvFromRows(allRows);
}

export function buildDedupeJsonExport(headerRow, uniqueRows, includeHeaderRow = true) {
  if (includeHeaderRow && headerRow && headerRow.length) {
    const keys = headerRow.map((h, idx) => (String(h || '').trim() ? String(h) : `Column ${idx + 1}`));
    const objects = uniqueRows.map((r) => {
      const obj = {};
      keys.forEach((k, idx) => {
        obj[k] = r[idx] !== undefined ? String(r[idx]) : '';
      });
      return obj;
    });
    return JSON.stringify(objects, null, 2);
  }
  return JSON.stringify(uniqueRows, null, 2);
}
