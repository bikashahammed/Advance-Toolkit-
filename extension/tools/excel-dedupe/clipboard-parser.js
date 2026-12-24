/**
 * Advance Toolkit — Excel / Google Sheets Clipboard Paste Parser
 * Preserves multi-line quoted spreadsheet cells, tabs, empty cells, and leading zeros.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { detectDelimiter, parseDelimitedText, stripUtf8Bom } from './csv-parser.js';

export function parseClipboardSpreadsheetText(rawText) {
  const clean = stripUtf8Bom(rawText);
  if (!clean.trim()) {
    return {
      rows: [],
      delimiter: '\t',
      format: 'empty',
      columnCount: 0,
    };
  }

  const delimiter = detectDelimiter(clean);
  const parsed = parseDelimitedText(clean, delimiter);
  const format = delimiter === '\t' ? 'tsv' : delimiter === ',' ? 'csv' : 'delimited';

  return {
    rows: parsed.rows,
    delimiter: parsed.delimiter,
    format,
    columnCount: parsed.columnCount,
  };
}
