/**
 * Advance Toolkit — Unified Tabular Data Parser
 * Routes pasted spreadsheet text and local CSV/TSV/TXT/XLSX uploads into clean 2D string rows.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { parseClipboardSpreadsheetText } from './clipboard-parser.js';
import { parseDelimitedText } from './csv-parser.js';
import { parseXlsxArrayBuffer } from './xlsx-parser.js';

export function parseTabularTextInput(rawText) {
  const parsed = parseClipboardSpreadsheetText(rawText);
  return {
    rows: parsed.rows,
    columnCount: parsed.columnCount,
    format: parsed.format,
    delimiter: parsed.delimiter,
    sheetName: 'Worksheet',
    sheetNames: ['Worksheet'],
  };
}

export async function parseTabularFileUpload(file, sheetIndex = 0) {
  if (!file) throw new Error('No file provided.');
  const name = String(file.name || '').toLowerCase();
  if (name.endsWith('.xlsx')) {
    const ab = await file.arrayBuffer();
    return await parseXlsxArrayBuffer(ab, sheetIndex);
  }
  const text = await file.text();
  const forceDelimiter = name.endsWith('.tsv') ? '\t' : name.endsWith('.csv') ? null : null;
  const parsed = parseDelimitedText(text, forceDelimiter);
  return {
    rows: parsed.rows,
    columnCount: parsed.columnCount,
    format: name.endsWith('.tsv') ? 'tsv' : name.endsWith('.csv') ? 'csv' : 'txt',
    delimiter: parsed.delimiter,
    sheetName: file.name || 'Imported Sheet',
    sheetNames: [file.name || 'Imported Sheet'],
  };
}
