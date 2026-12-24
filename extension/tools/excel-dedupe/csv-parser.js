/**
 * Advance Toolkit — RFC-4180 CSV & Delimited Text Parser
 * Handles quoted commas, tabs, embedded newlines, escaped double quotes, UTF-8 BOM,
 * and preserves exact cell text (including leading zeros and phone formatting).
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

export function stripUtf8Bom(text) {
  const s = String(text ?? '');
  return s.charCodeAt(0) === 0xfeff ? s.slice(1) : s;
}

/**
 * Counts unquoted occurrences of a candidate delimiter on sample lines.
 */
function countUnquotedOutsideQuotes(sample, delimiter) {
  let inQuotes = false;
  let count = 0;
  for (let i = 0; i < sample.length; i++) {
    const ch = sample[i];
    if (ch === '"') {
      if (inQuotes && sample[i + 1] === '"') {
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes && ch === delimiter) {
      count++;
    }
  }
  return count;
}

export function detectDelimiter(text) {
  const clean = stripUtf8Bom(text);
  const sample = clean.slice(0, 8192);
  const tabCount = countUnquotedOutsideQuotes(sample, '\t');
  const commaCount = countUnquotedOutsideQuotes(sample, ',');
  const semiCount = countUnquotedOutsideQuotes(sample, ';');

  // Excel & Google Sheets clipboard pastes almost always use tabs
  if (tabCount > 0 && tabCount >= commaCount * 0.4) return '\t';
  if (commaCount >= semiCount && commaCount > 0) return ',';
  if (semiCount > 0) return ';';
  return '\t';
}

/**
 * Parses delimited tabular text into an array of string arrays (rows x cols),
 * faithfully handling quoted multi-line cells and ragged row widths.
 */
export function parseDelimitedText(rawText, delimiterOverride = null) {
  const text = stripUtf8Bom(rawText);
  if (!text || !text.replace(/\r?\n/g, '').length) {
    return { rows: [], delimiter: '\t', columnCount: 0 };
  }

  const delimiter = delimiterOverride || detectDelimiter(text);
  const rows = [];
  let row = [];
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
      // Only enter quote mode at start of a cell (RFC-4180)
      if (cell.length === 0) {
        inQuotes = true;
      } else {
        cell += ch;
      }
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

  // Flush final cell/row unless it's strictly a trailing empty newline artifact
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  // Drop completely empty trailing row if clipboard added trailing newline
  while (rows.length > 0 && rows[rows.length - 1].length === 1 && rows[rows.length - 1][0] === '') {
    rows.pop();
  }

  let maxCols = 0;
  for (const r of rows) {
    if (r.length > maxCols) maxCols = r.length;
  }

  const normalizedRows = rows.map((r) => {
    if (r.length === maxCols) return r;
    const padded = r.slice();
    while (padded.length < maxCols) padded.push('');
    return padded;
  });

  return {
    rows: normalizedRows,
    delimiter,
    columnCount: maxCols,
  };
}
