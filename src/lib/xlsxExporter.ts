/**
 * Advance Toolkit — Zero-Dependency OOXML (.xlsx) & Export Generator (Web App)
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

const CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    tbl[n] = c >>> 0;
  }
  return tbl;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function escapeXml(str: unknown): string {
  return String(str ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colIndexToName(idx: number): string {
  let n = idx + 1;
  let name = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    name = String.fromCharCode(65 + rem) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

export interface XlsxExportOptions {
  autoWidth?: boolean;
  hyperlinkColumns?: number[];
  minColWidth?: number;
  maxColWidth?: number;
  colWidths?: number[];
  styledHeader?: boolean;
}

function isSafeHttpLink(val: unknown): string {
  const s = String(val ?? '').trim();
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) return '';
  try {
    const u = new URL(s);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return u.toString();
  } catch {
    return '';
  }
}

function buildWorksheetXml(
  headers: string[],
  rows: Array<Array<string | number>>,
  options?: XlsxExportOptions
): { sheetXml: string; sheetRelsXml: string | null } {
  const allRows: Array<Array<string | number>> = [headers, ...rows];
  const hyperlinkSet = new Set(options?.hyperlinkColumns || []);
  const hyperlinks: Array<{ ref: string; rId: string; url: string }> = [];
  const colMaxChars = new Array(headers.length).fill(8);

  const xmlRows = allRows.map((row, rIdx) => {
    const rowNum = rIdx + 1;
    const isHeader = rIdx === 0;
    const cells = row
      .map((val, cIdx) => {
        const ref = `${colIndexToName(cIdx)}${rowNum}`;
        const strVal = String(val ?? '');
        if (strVal.length > (colMaxChars[cIdx] || 0)) {
          colMaxChars[cIdx] = Math.min(80, strVal.length);
        }
        if (typeof val === 'number' && Number.isFinite(val)) {
          const styleAttr = isHeader ? ' s="1"' : '';
          return `<c r="${ref}"${styleAttr}><v>${val}</v></c>`;
        }
        if (!isHeader && hyperlinkSet.has(cIdx)) {
          const safeUrl = isSafeHttpLink(val);
          if (safeUrl) {
            const rId = `rId${hyperlinks.length + 1}`;
            hyperlinks.push({ ref, rId, url: safeUrl });
            return `<c r="${ref}" t="inlineStr" s="2"><is><t xml:space="preserve">${escapeXml(safeUrl)}</t></is></c>`;
          }
        }
        const styleAttr = isHeader ? (options?.styledHeader ? ' s="3"' : ' s="1"') : '';
        return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t xml:space="preserve">${escapeXml(val)}</t></is></c>`;
      })
      .join('');
    return `<row r="${rowNum}">${cells}</row>`;
  });

  let colsXml = '';
  if (options?.autoWidth || options?.colWidths?.length) {
    const minW = options.minColWidth ?? 12;
    const maxW = options.maxColWidth ?? 54;
    const cols = headers.map((_, idx) => {
      const explicit = options.colWidths?.[idx];
      const w = explicit
        ? explicit
        : Math.max(minW, Math.min(maxW, Math.ceil((colMaxChars[idx] || 10) * 1.15 + 3)));
      return `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`;
    });
    colsXml = `<cols>${cols.join('')}</cols>`;
  }

  let hyperlinksXml = '';
  let sheetRelsXml: string | null = null;
  if (hyperlinks.length > 0) {
    hyperlinksXml =
      `<hyperlinks>` +
      hyperlinks.map((h) => `<hyperlink ref="${h.ref}" r:id="${h.rId}"/>`).join('') +
      `</hyperlinks>`;
    sheetRelsXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      hyperlinks
        .map(
          (h) =>
            `<Relationship Id="${h.rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${escapeXml(h.url)}" TargetMode="External"/>`
        )
        .join('') +
      '</Relationships>';
  }

  const sheetXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    colsXml +
    `<sheetData>${xmlRows.join('')}</sheetData>` +
    hyperlinksXml +
    '</worksheet>';

  return { sheetXml, sheetRelsXml };
}

function buildZipStore(entries: Array<{ name: string; data: string | Uint8Array }>): Uint8Array {
  const encoder = new TextEncoder();
  const fileParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const dataBytes =
      typeof entry.data === 'string' ? encoder.encode(entry.data) : entry.data;
    const crc = crc32(dataBytes);
    const size = dataBytes.length;

    const localHdr = new Uint8Array(30 + nameBytes.length);
    const ldv = new DataView(localHdr.buffer);
    ldv.setUint32(0, 0x04034b50, true);
    ldv.setUint16(4, 20, true);
    ldv.setUint16(6, 0x0800, true);
    ldv.setUint16(8, 0, true);
    ldv.setUint16(10, 0, true);
    ldv.setUint16(12, 0x5421, true);
    ldv.setUint32(14, crc, true);
    ldv.setUint32(18, size, true);
    ldv.setUint32(22, size, true);
    ldv.setUint16(26, nameBytes.length, true);
    ldv.setUint16(28, 0, true);
    localHdr.set(nameBytes, 30);

    const centralHdr = new Uint8Array(46 + nameBytes.length);
    const cdv = new DataView(centralHdr.buffer);
    cdv.setUint32(0, 0x02014b50, true);
    cdv.setUint16(4, 20, true);
    cdv.setUint16(6, 20, true);
    cdv.setUint16(8, 0x0800, true);
    cdv.setUint16(10, 0, true);
    cdv.setUint16(12, 0, true);
    cdv.setUint16(14, 0x5421, true);
    cdv.setUint32(16, crc, true);
    cdv.setUint32(20, size, true);
    cdv.setUint32(24, size, true);
    cdv.setUint16(28, nameBytes.length, true);
    cdv.setUint16(30, 0, true);
    cdv.setUint16(32, 0, true);
    cdv.setUint16(34, 0, true);
    cdv.setUint16(36, 0, true);
    cdv.setUint32(38, 0, true);
    cdv.setUint32(42, offset, true);
    centralHdr.set(nameBytes, 46);

    fileParts.push(localHdr, dataBytes);
    centralParts.push(centralHdr);
    offset += localHdr.length + dataBytes.length;
  }

  let centralSize = 0;
  for (const cp of centralParts) centralSize += cp.length;

  const eocd = new Uint8Array(22);
  const edv = new DataView(eocd.buffer);
  edv.setUint32(0, 0x06054b50, true);
  edv.setUint16(4, 0, true);
  edv.setUint16(6, 0, true);
  edv.setUint16(8, entries.length, true);
  edv.setUint16(10, entries.length, true);
  edv.setUint32(12, centralSize, true);
  edv.setUint32(16, offset, true);
  edv.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalSize);
  let pos = 0;
  for (const fp of fileParts) {
    out.set(fp, pos);
    pos += fp.length;
  }
  for (const cp of centralParts) {
    out.set(cp, pos);
    pos += cp.length;
  }
  out.set(eocd, pos);
  return out;
}

export function buildXlsxBytes(
  sheetName: string,
  headers: string[],
  rows: Array<Array<string | number>>,
  options?: XlsxExportOptions
): Uint8Array {
  const cleanSheetName =
    String(sheetName || 'Export')
      .replace(/[\\/*?:[\]]/g, '')
      .slice(0, 31) || 'Export';

  const contentTypes =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    '</Types>';

  const rootRels =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '</Relationships>';

  const workbookXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    `<sheets><sheet name="${escapeXml(cleanSheetName)}" sheetId="1" r:id="rId1"/></sheets>` +
    '</workbook>';

  const workbookRels =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '</Relationships>';

  const stylesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="4">' +
    '<font><sz val="11"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="11"/><name val="Calibri"/></font>' +
    '<font><u/><sz val="11"/><color rgb="FF0563C1"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>' +
    '</fonts>' +
    '<fills count="3">' +
    '<fill><patternFill patternType="none"/></fill>' +
    '<fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FF0F172A"/></patternFill></fill>' +
    '</fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="4">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
    '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
    '<xf numFmtId="0" fontId="3" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
    '</cellXfs>' +
    '</styleSheet>';

  const { sheetXml, sheetRelsXml } = buildWorksheetXml(headers, rows, options);

  const zipEntries: Array<{ name: string; data: string | Uint8Array }> = [
    { name: '[Content_Types].xml', data: contentTypes },
    { name: '_rels/.rels', data: rootRels },
    { name: 'xl/workbook.xml', data: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', data: workbookRels },
    { name: 'xl/styles.xml', data: stylesXml },
    { name: 'xl/worksheets/sheet1.xml', data: sheetXml },
  ];
  if (sheetRelsXml) {
    zipEntries.push({ name: 'xl/worksheets/_rels/sheet1.xml.rels', data: sheetRelsXml });
  }
  return buildZipStore(zipEntries);
}

export function downloadXlsxFile(
  filename: string,
  sheetName: string,
  headers: string[],
  rows: Array<Array<string | number>>,
  options?: XlsxExportOptions
): void {
  const bytes = buildXlsxBytes(sheetName, headers, rows, options);
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function buildCsvString(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const r of rows) {
    lines.push(r.map(escapeCsvCell).join(','));
  }
  return '\uFEFF' + lines.join('\r\n');
}
