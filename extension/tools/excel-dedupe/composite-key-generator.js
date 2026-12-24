/**
 * Advance Toolkit — Composite Key Generator
 * Builds deterministic keys for Website URL & Phone Number matching or first N columns (Col A-B).
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import {
  normalizeCellForComparison,
  normalizePhoneNumberForDedupe,
  normalizeWebsiteUrlForDedupe,
} from './row-normalizer.js';

export function buildCompositeKeyForRow(row, options = {}) {
  const mode = options.comparisonMode || 'url_or_phone';

  if (mode === 'first_n_cols') {
    const comparisonColumns =
      Number.isInteger(options.comparisonColumns) && options.comparisonColumns > 0
        ? options.comparisonColumns
        : 2;
    const keyCells = [];
    for (let c = 0; c < comparisonColumns; c++) {
      const raw = Array.isArray(row) && c < row.length ? row[c] : '';
      keyCells.push(normalizeCellForComparison(raw, options));
    }
    return {
      mode,
      key: JSON.stringify(keyCells),
      keyCells,
      urlKey: '',
      phoneKey: '',
    };
  }

  const urlColIndex = Number.isInteger(options.urlColIndex) ? options.urlColIndex : 0;
  const phoneColIndex = Number.isInteger(options.phoneColIndex) ? options.phoneColIndex : 1;
  const rawUrl = Array.isArray(row) && urlColIndex >= 0 && urlColIndex < row.length ? row[urlColIndex] : '';
  const rawPhone = Array.isArray(row) && phoneColIndex >= 0 && phoneColIndex < row.length ? row[phoneColIndex] : '';

  const urlKey = normalizeWebsiteUrlForDedupe(rawUrl, options);
  const phoneKey = normalizePhoneNumberForDedupe(rawPhone);

  return {
    mode,
    urlKey,
    phoneKey,
    key: JSON.stringify([urlKey, phoneKey]),
    keyCells: [urlKey, phoneKey],
  };
}
