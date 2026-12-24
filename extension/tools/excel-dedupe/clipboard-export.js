/**
 * Advance Toolkit — Excel Clipboard Export Formatter
 * Outputs clean tab-separated TSV compatible with direct Excel and Google Sheets paste.
 * Preserves all columns, leading zeros, and row boundaries without HTML markup.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

function escapeTsvCell(rawVal) {
  const s = rawVal === undefined || rawVal === null ? '' : String(rawVal);
  // Quote only when cell contains literal tab, newline, or leading/trailing quote characters inside Excel TSV
  if (/[\t\r\n"]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildClipboardTsvFromRows(rows) {
  if (!Array.isArray(rows) || !rows.length) return '';
  return rows.map((row) => row.map(escapeTsvCell).join('\t')).join('\n');
}
