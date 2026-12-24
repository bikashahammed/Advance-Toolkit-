/**
 * Advance Toolkit — Advanced Excel Duplicate Remover (Web App TypeScript Engine)
 * 100% local in-browser processing. Deduplicates rows by Website URL & Phone Number (or exact Col A-B),
 * keeps first occurrence in original order, and preserves all columns & leading zeros untouched.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import JSZip from 'jszip';
import { buildCsvString, buildXlsxBytes, escapeCsvCell } from './xlsxExporter';

export type DedupeComparisonMode =
  | 'url_or_phone'
  | 'url_and_phone'
  | 'url_only'
  | 'phone_only'
  | 'first_n_cols';

export interface DuplicateRowEntry {
  removedRowNumber: number;
  originalRowNumber: number;
  matchedOn?: string;
  keyColumnsPreview: string[];
  row: string[];
}

export interface DedupeOptions {
  comparisonMode: DedupeComparisonMode;
  websiteColIndex: number; // -1 for Auto-Detect
  phoneColIndex: number;   // -1 for Auto-Detect
  comparisonColumns: number;
  matchRootDomain: boolean;
  caseSensitive: boolean;
  trimWhitespace: boolean;
  consistentEmptyCells: boolean;
  showRemovedDuplicates: boolean;
  preserveRowOrder: boolean;
  includeHeaderRow: boolean;
}

export interface DedupeResult {
  headerRow: string[] | null;
  uniqueRows: string[][];
  duplicateRows: DuplicateRowEntry[];
  stats: {
    totalInputRows: number;
    totalRawRowsWithHeader: number;
    uniqueRows: number;
    duplicateRowsRemoved: number;
    totalColumns: number;
    comparisonColumns: number;
    comparisonMode: DedupeComparisonMode;
    urlColIndex: number;
    phoneColIndex: number;
    urlHeader: string;
    phoneHeader: string;
    processingMs: number;
    processingStatus: string;
  };
}

export const DEFAULT_DEDUPE_OPTIONS: DedupeOptions = {
  comparisonMode: 'url_or_phone',
  websiteColIndex: -1,
  phoneColIndex: -1,
  comparisonColumns: 2,
  matchRootDomain: true,
  caseSensitive: false,
  trimWhitespace: true,
  consistentEmptyCells: true,
  showRemovedDuplicates: true,
  preserveRowOrder: true,
  includeHeaderRow: true,
};

const MULTI_TENANT_PATH_HOSTS = new Set([
  'facebook.com',
  'fb.com',
  'linkedin.com',
  'instagram.com',
  'twitter.com',
  'x.com',
  'youtube.com',
  'tiktok.com',
  'yelp.com',
  'pinterest.com',
  'plus.google.com',
  'maps.google.com',
  'google.com',
  'bbb.org',
  'yellowpages.com',
  'trustpilot.com',
  'glassdoor.com',
]);

export function stripUtf8Bom(text: string): string {
  const s = String(text ?? '');
  return s.charCodeAt(0) === 0xfeff ? s.slice(1) : s;
}

function countUnquoted(sample: string, delimiter: string): number {
  let inQuotes = false;
  let count = 0;
  for (let i = 0; i < sample.length; i++) {
    const ch = sample[i];
    if (ch === '"') {
      if (inQuotes && sample[i + 1] === '"') i++;
      else inQuotes = !inQuotes;
    } else if (!inQuotes && ch === delimiter) {
      count++;
    }
  }
  return count;
}

export function detectTabularDelimiter(text: string): string {
  const sample = stripUtf8Bom(text).slice(0, 8192);
  const tabCount = countUnquoted(sample, '\t');
  const commaCount = countUnquoted(sample, ',');
  const semiCount = countUnquoted(sample, ';');
  if (tabCount > 0 && tabCount >= commaCount * 0.4) return '\t';
  if (commaCount >= semiCount && commaCount > 0) return ',';
  if (semiCount > 0) return ';';
  return '\t';
}

export function parseTabularText(rawText: string, delimiterOverride?: string): { rows: string[][]; delimiter: string; columnCount: number } {
  const text = stripUtf8Bom(rawText);
  if (!text || !text.replace(/\r?\n/g, '').length) {
    return { rows: [], delimiter: '\t', columnCount: 0 };
  }
  const delimiter = delimiterOverride || detectTabularDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      if (cell.length === 0) inQuotes = true;
      else cell += ch;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  while (rows.length > 0 && rows[rows.length - 1].length === 1 && rows[rows.length - 1][0] === '') {
    rows.pop();
  }

  const maxCols = rows.reduce((m, r) => Math.max(m, r.length), 0);
  const normalizedRows = rows.map((r) => {
    if (r.length === maxCols) return r;
    const padded = r.slice();
    while (padded.length < maxCols) padded.push('');
    return padded;
  });
  return { rows: normalizedRows, delimiter, columnCount: maxCols };
}

function decodeXmlText(s: string): string {
  return String(s || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/g, '&');
}

function colRefToIndex(letters: string): number {
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

export async function parseSpreadsheetFile(file: File): Promise<{ rows: string[][]; columnCount: number; format: string }> {
  const name = file.name.toLowerCase();
  if (!name.endsWith('.xlsx')) {
    const text = await file.text();
    const parsed = parseTabularText(text, name.endsWith('.tsv') ? '\t' : undefined);
    return { rows: parsed.rows, columnCount: parsed.columnCount, format: name.endsWith('.tsv') ? 'tsv' : 'csv' };
  }

  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const sharedEntry = zip.file('xl/sharedStrings.xml');
  const sharedStrings: string[] = [];
  if (sharedEntry) {
    const xml = await sharedEntry.async('string');
    const siRe = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
    let siMatch: RegExpExecArray | null;
    while ((siMatch = siRe.exec(xml)) !== null) {
      const parts: string[] = [];
      const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
      let tm: RegExpExecArray | null;
      while ((tm = tRe.exec(siMatch[1])) !== null) parts.push(decodeXmlText(tm[1]));
      sharedStrings.push(parts.join(''));
    }
  }

  const sheetFiles = Object.keys(zip.files).filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k)).sort();
  if (!sheetFiles.length) throw new Error('No worksheets found inside .xlsx file.');
  const sheetXml = await zip.file(sheetFiles[0])!.async('string');

  const rows: string[][] = [];
  let maxCols = 0;
  const rowRe = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
  let rm: RegExpExecArray | null;
  while ((rm = rowRe.exec(sheetXml)) !== null) {
    const currentRow: string[] = [];
    const cellRe = /<c\b([^>]*)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cm: RegExpExecArray | null;
    let fallbackCol = 0;
    while ((cm = cellRe.exec(rm[1])) !== null) {
      const attrs = cm[1] || '';
      const body = cm[2] || '';
      const refM = attrs.match(/\br="([A-Z]+)\d+"/i);
      const colIdx = refM ? colRefToIndex(refM[1].toUpperCase()) : fallbackCol;
      fallbackCol = colIdx + 1;
      const typeM = attrs.match(/\bt="([^"]+)"/i);
      const cellType = typeM ? typeM[1] : '';
      let value = '';
      if (cellType === 'inlineStr') {
        const parts: string[] = [];
        const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
        let tm: RegExpExecArray | null;
        while ((tm = tRe.exec(body)) !== null) parts.push(decodeXmlText(tm[1]));
        value = parts.join('');
      } else {
        const vM = body.match(/<v\b[^>]*>([\s\S]*?)<\/v>/);
        const rawV = vM ? decodeXmlText(vM[1]) : '';
        if (cellType === 's') {
          const sIdx = Number(rawV);
          value = Number.isInteger(sIdx) && sharedStrings[sIdx] !== undefined ? sharedStrings[sIdx] : '';
        } else if (cellType === 'b') {
          value = rawV === '1' ? 'TRUE' : 'FALSE';
        } else {
          value = rawV;
        }
      }
      while (currentRow.length <= colIdx) currentRow.push('');
      currentRow[colIdx] = value;
      if (colIdx + 1 > maxCols) maxCols = colIdx + 1;
    }
    rows.push(currentRow);
  }
  const normalizedRows = rows.map((r) => {
    if (r.length === maxCols) return r;
    const padded = r.slice();
    while (padded.length < maxCols) padded.push('');
    return padded;
  });
  return { rows: normalizedRows, columnCount: maxCols, format: 'xlsx' };
}

export function normalizeCellForComparison(rawValue: unknown, opts: DedupeOptions): string {
  let val = rawValue === undefined || rawValue === null ? '' : String(rawValue);
  if (opts.consistentEmptyCells && !val.trim()) return '';
  if (opts.trimWhitespace) val = val.trim();
  if (!opts.caseSensitive) val = val.toLowerCase();
  return val;
}

export function normalizeWebsiteUrlForDedupe(rawValue: unknown, matchRootDomain = true): string {
  const raw = String(rawValue ?? '').trim();
  if (!raw || /^(-|n\/?a|none|null|not\s*found)$/i.test(raw)) return '';

  let cleaned = raw.replace(/^[\s"'<(\[]+|[\s"'>)\],;]+$/g, '');
  if (!cleaned || (cleaned.includes('@') && !/^https?:\/\//i.test(cleaned))) return '';

  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(cleaned) && !cleaned.startsWith('//')) {
    cleaned = 'https://' + cleaned;
  } else if (cleaned.startsWith('//')) {
    cleaned = 'https:' + cleaned;
  }

  try {
    const parsed = new URL(cleaned);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (!host || !host.includes('.')) return raw.toLowerCase();

    const isSocialOrDirectory =
      MULTI_TENANT_PATH_HOSTS.has(host) ||
      Array.from(MULTI_TENANT_PATH_HOSTS).some((d) => host.endsWith('.' + d));

    if (matchRootDomain && !isSocialOrDirectory) {
      return host;
    }

    const path = parsed.pathname.replace(/\/+$/, '').toLowerCase();
    const cleanParams = new URLSearchParams();
    parsed.searchParams.forEach((v, k) => {
      if (!/^(utm_|fbclid|gclid|mc_cid|mc_eid|ref|source)$/i.test(k)) {
        cleanParams.append(k, v);
      }
    });
    const qs = cleanParams.toString();
    return `${host}${path}${qs ? '?' + qs.toLowerCase() : ''}`;
  } catch {
    return raw
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .replace(/\/+$/, '');
  }
}

export function normalizePhoneNumberForDedupe(rawValue: unknown): string {
  const raw = String(rawValue ?? '').trim();
  if (!raw || /^(-|n\/?a|none|null|not\s*found)$/i.test(raw)) return '';

  let digits = raw.replace(/\D/g, '');
  if (digits.length < 7) {
    return raw.toLowerCase().replace(/\s+/g, '');
  }
  if (digits.startsWith('00') && digits.length > 10) {
    digits = digits.replace(/^00+/, '');
  }
  if (digits.length === 11 && digits.startsWith('1')) {
    digits = digits.slice(1);
  }
  if (digits.length === 13 && digits.startsWith('880')) {
    digits = '0' + digits.slice(3);
  }
  return digits;
}

export function detectWebsiteAndPhoneColumns(
  allRows: string[][],
  includeHeaderRow = true,
  websiteColOverride = -1,
  phoneColOverride = -1
): { urlColIndex: number; phoneColIndex: number; urlHeader: string; phoneHeader: string } {
  const header = includeHeaderRow && allRows.length > 0 ? allRows[0] : null;
  const dataSample = header ? allRows.slice(1, 30) : allRows.slice(0, 30);
  const maxCols = allRows.reduce((m, r) => Math.max(m, r.length), 0);

  let urlColIndex = websiteColOverride >= 0 ? websiteColOverride : -1;
  let phoneColIndex = phoneColOverride >= 0 ? phoneColOverride : -1;

  if (header) {
    if (urlColIndex < 0) {
      urlColIndex = header.findIndex((h) =>
        /^(web\s*site|website\s*url|website|site\s*url|url|domain|homepage|web)$/i.test(String(h || '').trim())
      );
      if (urlColIndex < 0) {
        urlColIndex = header.findIndex((h) => /website|web\s*url|domain|homepage|\burl\b/i.test(String(h || '')));
      }
    }
    if (phoneColIndex < 0) {
      phoneColIndex = header.findIndex(
        (h, idx) =>
          idx !== urlColIndex &&
          /^(phone|phone\s*number|tel|telephone|mobile|cell|contact\s*number|whatsapp)$/i.test(String(h || '').trim())
      );
      if (phoneColIndex < 0) {
        phoneColIndex = header.findIndex(
          (h, idx) => idx !== urlColIndex && /phone|\btel\b|mobile|cell|whatsapp/i.test(String(h || ''))
        );
      }
    }
  }

  if (urlColIndex < 0 || phoneColIndex < 0) {
    const urlScores = new Array(maxCols).fill(0);
    const phoneScores = new Array(maxCols).fill(0);

    for (const row of dataSample) {
      for (let c = 0; c < maxCols; c++) {
        const val = String(row[c] || '').trim();
        if (!val) continue;
        if (
          /^https?:\/\//i.test(val) ||
          /^www\./i.test(val) ||
          (!val.includes('@') && /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(\/|$)/i.test(val))
        ) {
          urlScores[c] += 2;
        }
        const digits = val.replace(/\D/g, '');
        if (/^[\s+()\-.\dx]+$/i.test(val) && digits.length >= 7 && digits.length <= 15) {
          phoneScores[c] += 2;
        }
      }
    }

    if (urlColIndex < 0) {
      let best = -1;
      let score = 0;
      for (let c = 0; c < maxCols; c++) {
        if (c === phoneColIndex) continue;
        if (urlScores[c] > score) {
          score = urlScores[c];
          best = c;
        }
      }
      if (best >= 0) urlColIndex = best;
    }

    if (phoneColIndex < 0) {
      let best = -1;
      let score = 0;
      for (let c = 0; c < maxCols; c++) {
        if (c === urlColIndex) continue;
        if (phoneScores[c] > score) {
          score = phoneScores[c];
          best = c;
        }
      }
      if (best >= 0) phoneColIndex = best;
    }
  }

  if (urlColIndex < 0) urlColIndex = phoneColIndex === 0 && maxCols > 1 ? 1 : 0;
  if (phoneColIndex < 0) phoneColIndex = urlColIndex === 1 && maxCols > 1 ? 0 : Math.min(1, Math.max(0, maxCols - 1));

  return {
    urlColIndex,
    phoneColIndex,
    urlHeader: header && header[urlColIndex] ? String(header[urlColIndex]) : `Column ${urlColIndex + 1}`,
    phoneHeader: header && header[phoneColIndex] ? String(header[phoneColIndex]) : `Column ${phoneColIndex + 1}`,
  };
}

export async function runExcelDuplicateRemovalAsync(
  allRows: string[][],
  options: DedupeOptions,
  onProgress?: (p: { processed: number; total: number; percent: number }) => void
): Promise<DedupeResult> {
  const startedAt = Date.now();
  const mode: DedupeComparisonMode = options.comparisonMode || 'url_or_phone';
  const comparisonColumns = options.comparisonColumns > 0 ? options.comparisonColumns : 2;
  const hasHeader = options.includeHeaderRow && allRows.length > 0;
  const headerRow = hasHeader ? allRows[0].slice() : null;
  const dataRows = hasHeader ? allRows.slice(1) : allRows.slice();
  const totalData = dataRows.length;
  const chunkSize = 1500;

  const detected = detectWebsiteAndPhoneColumns(
    allRows,
    options.includeHeaderRow,
    options.websiteColIndex,
    options.phoneColIndex
  );

  const seenComposite = new Map<string, { sheetRowNumber: number }>();
  const seenUrls = new Map<string, { sheetRowNumber: number }>();
  const seenPhones = new Map<string, { sheetRowNumber: number }>();
  const uniqueRows: string[][] = [];
  const duplicateRows: DuplicateRowEntry[] = [];

  for (let start = 0; start < totalData; start += chunkSize) {
    const end = Math.min(totalData, start + chunkSize);
    for (let i = start; i < end; i++) {
      const row = dataRows[i];
      const sheetRowNumber = hasHeader ? i + 2 : i + 1;

      let firstMatch: { sheetRowNumber: number } | undefined;
      let matchedOn = '';
      let previewCells: string[] = [];

      if (mode === 'first_n_cols') {
        for (let c = 0; c < comparisonColumns; c++) {
          previewCells.push(normalizeCellForComparison(c < row.length ? row[c] : '', options));
        }
        const key = JSON.stringify(previewCells);
        firstMatch = seenComposite.get(key);
        if (firstMatch) {
          matchedOn = `First ${comparisonColumns} Columns`;
        } else {
          seenComposite.set(key, { sheetRowNumber });
        }
      } else {
        const rawUrl = detected.urlColIndex < row.length ? row[detected.urlColIndex] : '';
        const rawPhone = detected.phoneColIndex < row.length ? row[detected.phoneColIndex] : '';
        const urlKey = normalizeWebsiteUrlForDedupe(rawUrl, options.matchRootDomain !== false);
        const phoneKey = normalizePhoneNumberForDedupe(rawPhone);
        previewCells = [urlKey, phoneKey];

        if (mode === 'url_only') {
          if (urlKey) {
            firstMatch = seenUrls.get(urlKey);
            if (firstMatch) matchedOn = 'Website URL';
            else seenUrls.set(urlKey, { sheetRowNumber });
          }
        } else if (mode === 'phone_only') {
          if (phoneKey) {
            firstMatch = seenPhones.get(phoneKey);
            if (firstMatch) matchedOn = 'Phone Number';
            else seenPhones.set(phoneKey, { sheetRowNumber });
          }
        } else if (mode === 'url_and_phone') {
          if (urlKey || phoneKey) {
            const pairKey = JSON.stringify([urlKey, phoneKey]);
            firstMatch = seenComposite.get(pairKey);
            if (firstMatch) {
              matchedOn = urlKey && phoneKey ? 'Website URL & Phone' : urlKey ? 'Website URL' : 'Phone Number';
            } else {
              seenComposite.set(pairKey, { sheetRowNumber });
            }
          }
        } else {
          const urlHit = urlKey ? seenUrls.get(urlKey) : undefined;
          const phoneHit = phoneKey ? seenPhones.get(phoneKey) : undefined;
          if (urlHit || phoneHit) {
            firstMatch = urlHit || phoneHit;
            matchedOn = urlHit && phoneHit ? 'Website URL & Phone' : urlHit ? 'Website URL' : 'Phone Number';
          } else {
            if (urlKey) seenUrls.set(urlKey, { sheetRowNumber });
            if (phoneKey) seenPhones.set(phoneKey, { sheetRowNumber });
          }
        }
      }

      if (firstMatch) {
        duplicateRows.push({
          removedRowNumber: sheetRowNumber,
          originalRowNumber: firstMatch.sheetRowNumber,
          matchedOn,
          keyColumnsPreview: previewCells,
          row: row.slice(),
        });
      } else {
        uniqueRows.push(row.slice());
      }
    }
    onProgress?.({
      processed: end,
      total: totalData,
      percent: totalData ? Math.round((end / totalData) * 100) : 100,
    });
    if (end < totalData) {
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  const columnCount = allRows.reduce((m, r) => Math.max(m, r.length), 0);
  return {
    headerRow,
    uniqueRows,
    duplicateRows,
    stats: {
      totalInputRows: totalData,
      totalRawRowsWithHeader: allRows.length,
      uniqueRows: uniqueRows.length,
      duplicateRowsRemoved: duplicateRows.length,
      totalColumns: columnCount,
      comparisonColumns,
      comparisonMode: mode,
      urlColIndex: detected.urlColIndex,
      phoneColIndex: detected.phoneColIndex,
      urlHeader: detected.urlHeader,
      phoneHeader: detected.phoneHeader,
      processingMs: Date.now() - startedAt,
      processingStatus: 'Completed',
    },
  };
}

export function buildExcelClipboardTsv(rows: string[][]): string {
  return rows
    .map((r) =>
      r
        .map((c) => {
          const s = String(c ?? '');
          return /[\t\r\n"]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join('\t')
    )
    .join('\n');
}

export function buildDedupeExportFile(
  result: DedupeResult,
  includeHeaderRow: boolean,
  format: 'xlsx' | 'csv' | 'tsv' | 'txt' | 'json'
) {
  const allRows: string[][] = [];
  if (includeHeaderRow && result.headerRow) allRows.push(result.headerRow);
  allRows.push(...result.uniqueRows);

  if (format === 'xlsx') {
    const hdr =
      includeHeaderRow && result.headerRow && result.headerRow.length
        ? result.headerRow.map((h) => String(h ?? ''))
        : result.uniqueRows[0]?.map((c) => String(c ?? '')) || [];
    const body =
      includeHeaderRow && result.headerRow && result.headerRow.length
        ? result.uniqueRows.map((r) => r.map((c) => String(c ?? '')))
        : result.uniqueRows.slice(1).map((r) => r.map((c) => String(c ?? '')));
    return {
      mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      ext: 'xlsx',
      bytes: buildXlsxBytes('Cleaned Worksheet', hdr, body),
    };
  }
  if (format === 'csv') {
    const data =
      includeHeaderRow && result.headerRow
        ? buildCsvString(result.headerRow, result.uniqueRows)
        : '\uFEFF' + result.uniqueRows.map((r) => r.map((c) => escapeCsvCell(c)).join(',')).join('\r\n');
    return { mime: 'text/csv;charset=utf-8', ext: 'csv', data };
  }
  if (format === 'json') {
    const jsonData =
      includeHeaderRow && result.headerRow
        ? result.uniqueRows.map((r) => {
            const obj: Record<string, string> = {};
            result.headerRow!.forEach((h, idx) => {
              const key = h.trim() ? h : `Column ${idx + 1}`;
              obj[key] = r[idx] ?? '';
            });
            return obj;
          })
        : result.uniqueRows;
    return { mime: 'application/json', ext: 'json', data: JSON.stringify(jsonData, null, 2) };
  }
  return {
    mime: 'text/plain;charset=utf-8',
    ext: format,
    data: buildExcelClipboardTsv(allRows),
  };
}
