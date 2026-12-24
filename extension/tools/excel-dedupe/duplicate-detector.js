/**
 * Advance Toolkit — Website URL & Phone Number Duplicate Detector
 * Keeps first occurrence in original order, detects duplicate Website URLs & Phone Numbers, and preserves all columns untouched.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { buildCompositeKeyForRow } from './composite-key-generator.js';
import { detectWebsiteAndPhoneColumns } from './row-normalizer.js';

export function detectDuplicatesSync(rows, options = {}) {
  const allRows = Array.isArray(rows) ? rows : [];
  const includeHeaderRow = options.includeHeaderRow !== false;
  const mode = options.comparisonMode || 'url_or_phone';
  const comparisonColumns =
    Number.isInteger(options.comparisonColumns) && options.comparisonColumns > 0
      ? options.comparisonColumns
      : 2;

  const hasHeader = includeHeaderRow && allRows.length > 0;
  const headerRow = hasHeader ? allRows[0].slice() : null;
  const dataRows = hasHeader ? allRows.slice(1) : allRows.slice();
  const detected = detectWebsiteAndPhoneColumns(allRows, includeHeaderRow, options);
  const resolvedOpts = {
    ...options,
    comparisonMode: mode,
    comparisonColumns,
    urlColIndex: detected.urlColIndex,
    phoneColIndex: detected.phoneColIndex,
  };

  const seenComposite = new Map();
  const seenUrls = new Map();
  const seenPhones = new Map();
  const uniqueRows = [];
  const duplicateRows = [];

  for (let i = 0; i < dataRows.length; i++) {
    const row = dataRows[i];
    const sheetRowNumber = hasHeader ? i + 2 : i + 1;
    const keys = buildCompositeKeyForRow(row, resolvedOpts);

    let firstMatch = null;
    let matchedOn = '';

    if (mode === 'first_n_cols') {
      if (seenComposite.has(keys.key)) {
        firstMatch = seenComposite.get(keys.key);
        matchedOn = `First ${comparisonColumns} Columns`;
      } else {
        seenComposite.set(keys.key, { sheetRowNumber, uniqueIndex: uniqueRows.length });
      }
    } else if (mode === 'url_only') {
      if (keys.urlKey) {
        if (seenUrls.has(keys.urlKey)) {
          firstMatch = seenUrls.get(keys.urlKey);
          matchedOn = 'Website URL';
        } else {
          seenUrls.set(keys.urlKey, { sheetRowNumber, uniqueIndex: uniqueRows.length });
        }
      }
    } else if (mode === 'phone_only') {
      if (keys.phoneKey) {
        if (seenPhones.has(keys.phoneKey)) {
          firstMatch = seenPhones.get(keys.phoneKey);
          matchedOn = 'Phone Number';
        } else {
          seenPhones.set(keys.phoneKey, { sheetRowNumber, uniqueIndex: uniqueRows.length });
        }
      }
    } else if (mode === 'url_and_phone') {
      if (keys.urlKey || keys.phoneKey) {
        if (seenComposite.has(keys.key)) {
          firstMatch = seenComposite.get(keys.key);
          matchedOn =
            keys.urlKey && keys.phoneKey
              ? 'Website URL & Phone'
              : keys.urlKey
              ? 'Website URL'
              : 'Phone Number';
        } else {
          seenComposite.set(keys.key, { sheetRowNumber, uniqueIndex: uniqueRows.length });
        }
      }
    } else {
      // Default: 'url_or_phone' — removes if EITHER normalized Website URL OR normalized Phone Number already appeared
      const urlHit = keys.urlKey ? seenUrls.get(keys.urlKey) : null;
      const phoneHit = keys.phoneKey ? seenPhones.get(keys.phoneKey) : null;
      if (urlHit || phoneHit) {
        firstMatch = urlHit || phoneHit;
        matchedOn = urlHit && phoneHit ? 'Website URL & Phone' : urlHit ? 'Website URL' : 'Phone Number';
      } else {
        const entry = { sheetRowNumber, uniqueIndex: uniqueRows.length };
        if (keys.urlKey) seenUrls.set(keys.urlKey, entry);
        if (keys.phoneKey) seenPhones.set(keys.phoneKey, entry);
      }
    }

    if (firstMatch) {
      duplicateRows.push({
        removedRowNumber: sheetRowNumber,
        originalRowNumber: firstMatch.sheetRowNumber,
        matchedOn,
        keyColumnsPreview: keys.keyCells,
        row: row.slice(),
      });
    } else {
      uniqueRows.push(row.slice());
    }
  }

  const columnCount = allRows.reduce((m, r) => Math.max(m, r.length), 0);

  return {
    headerRow,
    uniqueRows,
    duplicateRows,
    stats: {
      totalInputRows: dataRows.length,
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
    },
  };
}
