/**
 * Advance Toolkit — Local Zero-Dependency OOXML (.xlsx) Parser
 * Parses ZIP + XML spreadsheets 100% locally in Chrome MV3 / modern JS using DecompressionStream('deflate-raw').
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

async function inflateRawBytes(compressedBytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser runtime does not support native DEFLATE decompression for .xlsx files.');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  writer.write(compressedBytes);
  writer.close();
  const ab = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(ab);
}

function findEocdOffset(bytes) {
  const minOffset = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (
      bytes[i] === 0x50 &&
      bytes[i + 1] === 0x4b &&
      bytes[i + 2] === 0x05 &&
      bytes[i + 3] === 0x06
    ) {
      return i;
    }
  }
  return -1;
}

async function readZipEntries(arrayBuffer) {
  const bytes = arrayBuffer instanceof Uint8Array ? arrayBuffer : new Uint8Array(arrayBuffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocdOffset = findEocdOffset(bytes);
  if (eocdOffset === -1) {
    throw new Error('Invalid .xlsx archive: End of Central Directory not found.');
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  const decoder = new TextDecoder('utf-8');
  const entries = new Map();

  let cursor = cdOffset;
  for (let i = 0; i < totalEntries; i++) {
    if (view.getUint32(cursor, true) !== 0x02014b50) break;
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const localHeaderOffset = view.getUint32(cursor + 42, true);

    const nameBytes = bytes.subarray(cursor + 46, cursor + 46 + nameLen);
    const name = decoder.decode(nameBytes);
    cursor += 46 + nameLen + extraLen + commentLen;

    if (name.endsWith('/')) continue;

    // Read local header for exact payload start
    const lhNameLen = view.getUint16(localHeaderOffset + 26, true);
    const lhExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
    const compressedSlice = bytes.subarray(dataStart, dataStart + compressedSize);

    let fileBytes;
    if (method === 0) {
      fileBytes = compressedSlice;
    } else if (method === 8) {
      fileBytes = await inflateRawBytes(compressedSlice);
    } else {
      throw new Error(`Unsupported compression method (${method}) in .xlsx file.`);
    }
    entries.set(name, fileBytes);
  }

  return entries;
}

function decodeXmlText(s) {
  return String(s || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/g, '&');
}

function colRefToIndex(colLetters) {
  let idx = 0;
  for (let i = 0; i < colLetters.length; i++) {
    idx = idx * 26 + (colLetters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

function parseSharedStringsXml(xmlText) {
  const strings = [];
  const siRe = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let siMatch;
  while ((siMatch = siRe.exec(xmlText)) !== null) {
    const inner = siMatch[1];
    const tParts = [];
    const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
    let tm;
    while ((tm = tRe.exec(inner)) !== null) {
      tParts.push(decodeXmlText(tm[1]));
    }
    strings.push(tParts.join(''));
  }
  return strings;
}

function parseWorksheetXml(xmlText, sharedStrings) {
  const rows = [];
  let maxCols = 0;

  const rowRe = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
  let rm;
  while ((rm = rowRe.exec(xmlText)) !== null) {
    const rowBody = rm[1];
    const currentRow = [];

    const cellRe = /<c\b([^>]*)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cm;
    let fallbackColIdx = 0;
    while ((cm = cellRe.exec(rowBody)) !== null) {
      const attrs = cm[1] || '';
      const cellBody = cm[2] || '';

      const refMatch = attrs.match(/\br="([A-Z]+)\d+"/i);
      const colIdx = refMatch ? colRefToIndex(refMatch[1].toUpperCase()) : fallbackColIdx;
      fallbackColIdx = colIdx + 1;

      const typeMatch = attrs.match(/\bt="([^"]+)"/i);
      const cellType = typeMatch ? typeMatch[1] : '';

      let value = '';
      if (cellType === 'inlineStr') {
        const tParts = [];
        const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
        let tm;
        while ((tm = tRe.exec(cellBody)) !== null) {
          tParts.push(decodeXmlText(tm[1]));
        }
        value = tParts.join('');
      } else {
        const vMatch = cellBody.match(/<v\b[^>]*>([\s\S]*?)<\/v>/);
        const rawV = vMatch ? decodeXmlText(vMatch[1]) : '';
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

  return rows.map((r) => {
    if (r.length === maxCols) return r;
    const padded = r.slice();
    while (padded.length < maxCols) padded.push('');
    return padded;
  });
}

export async function parseXlsxArrayBuffer(arrayBuffer, preferredSheetIndex = 0) {
  const entries = await readZipEntries(arrayBuffer);
  const decoder = new TextDecoder('utf-8');

  const sharedBytes = entries.get('xl/sharedStrings.xml');
  const sharedStrings = sharedBytes ? parseSharedStringsXml(decoder.decode(sharedBytes)) : [];

  const wbBytes = entries.get('xl/workbook.xml');
  const relsBytes = entries.get('xl/_rels/workbook.xml.rels');
  const sheets = [];

  if (wbBytes && relsBytes) {
    const wbXml = decoder.decode(wbBytes);
    const relsXml = decoder.decode(relsBytes);

    const relMap = new Map();
    const relRe = /<Relationship\b[^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g;
    let relMatch;
    while ((relMatch = relRe.exec(relsXml)) !== null) {
      let target = relMatch[2].replace(/^\/+/, '');
      if (!target.startsWith('xl/')) target = `xl/${target}`;
      relMap.set(relMatch[1], target);
    }

    const sheetRe = /<sheet\b([^>]*)/g;
    let sm;
    while ((sm = sheetRe.exec(wbXml)) !== null) {
      const attrs = sm[1];
      const nameMatch = attrs.match(/\bname="([^"]+)"/);
      const ridMatch = attrs.match(/\br:id="([^"]+)"/);
      const name = nameMatch ? decodeXmlText(nameMatch[1]) : `Sheet${sheets.length + 1}`;
      const target = ridMatch ? relMap.get(ridMatch[1]) : null;
      if (target && entries.has(target)) {
        sheets.push({ name, path: target });
      }
    }
  }

  if (!sheets.length) {
    const fallbackSheets = Array.from(entries.keys())
      .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
      .sort();
    fallbackSheets.forEach((p, idx) => sheets.push({ name: `Sheet${idx + 1}`, path: p }));
  }

  if (!sheets.length) {
    throw new Error('No worksheets found inside the uploaded .xlsx file.');
  }

  const chosen = sheets[Math.min(Math.max(0, preferredSheetIndex), sheets.length - 1)];
  const sheetXml = decoder.decode(entries.get(chosen.path));
  const rows = parseWorksheetXml(sheetXml, sharedStrings);
  const columnCount = rows.reduce((m, r) => Math.max(m, r.length), 0);

  return {
    rows,
    columnCount,
    format: 'xlsx',
    sheetName: chosen.name,
    sheetNames: sheets.map((s) => s.name),
  };
}
