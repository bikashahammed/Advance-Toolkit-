/**
 * Self-contained ISO/IEC 18004 QR Code Encoder (Byte Mode, Error Correction Level M, Versions 1-16)
 * Runs 100% locally in browser memory — zero external network requests.
 * © 2026 Bikash Ahammed.
 */

export interface QrMatrixResult {
  version: number;
  size: number;
  modules: boolean[][];
}

// GF(256) with primitive polynomial 0x11D (285)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(ecCount: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < ecCount; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEcc(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ res[0];
    res.copyWithin(0, 1);
    res[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j++) {
        res[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return res;
}

// ISO/IEC 18004 Table 9 — Level M specs for Versions 1..16
interface VersionSpec {
  version: number;
  ecPerBlock: number;
  blocks: Array<[number, number]>; // [count, dataCodewords]
  totalData: number;
  alignments: number[];
}

const VERSION_M_SPECS: VersionSpec[] = [
  { version: 1, ecPerBlock: 10, blocks: [[1, 16]], totalData: 16, alignments: [] },
  { version: 2, ecPerBlock: 16, blocks: [[1, 28]], totalData: 28, alignments: [6, 18] },
  { version: 3, ecPerBlock: 26, blocks: [[1, 44]], totalData: 44, alignments: [6, 22] },
  { version: 4, ecPerBlock: 18, blocks: [[2, 32]], totalData: 64, alignments: [6, 26] },
  { version: 5, ecPerBlock: 24, blocks: [[2, 43]], totalData: 86, alignments: [6, 30] },
  { version: 6, ecPerBlock: 16, blocks: [[4, 27]], totalData: 108, alignments: [6, 34] },
  { version: 7, ecPerBlock: 18, blocks: [[4, 31]], totalData: 124, alignments: [6, 22, 38] },
  { version: 8, ecPerBlock: 22, blocks: [[2, 38], [2, 39]], totalData: 154, alignments: [6, 24, 42] },
  { version: 9, ecPerBlock: 22, blocks: [[3, 36], [2, 37]], totalData: 182, alignments: [6, 26, 46] },
  { version: 10, ecPerBlock: 26, blocks: [[4, 43], [1, 44]], totalData: 216, alignments: [6, 28, 50] },
  { version: 11, ecPerBlock: 30, blocks: [[1, 50], [4, 51]], totalData: 254, alignments: [6, 30, 54] },
  { version: 12, ecPerBlock: 22, blocks: [[6, 36], [2, 37]], totalData: 290, alignments: [6, 32, 58] },
  { version: 13, ecPerBlock: 22, blocks: [[8, 37], [1, 38]], totalData: 334, alignments: [6, 34, 62] },
  { version: 14, ecPerBlock: 24, blocks: [[4, 40], [5, 41]], totalData: 365, alignments: [6, 26, 46, 66] },
  { version: 15, ecPerBlock: 24, blocks: [[5, 41], [5, 42]], totalData: 415, alignments: [6, 26, 48, 70] },
  { version: 16, ecPerBlock: 28, blocks: [[7, 45], [3, 46]], totalData: 453, alignments: [6, 26, 50, 74] },
];

class BitBuffer {
  bits: number[] = [];
  push(val: number, len: number) {
    for (let i = len - 1; i >= 0; i--) {
      this.bits.push((val >>> i) & 1);
    }
  }
}

function bchDigit(data: number): number {
  let d = 0;
  while (data !== 0) {
    d++;
    data >>>= 1;
  }
  return d;
}

const G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | 1;
const G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1);
const G18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | 1;

function getFormatInfoBits(maskPattern: number): number {
  // Error correction Level M indicator = 00
  const data = (0 << 3) | maskPattern;
  let d = data << 10;
  while (bchDigit(d) - bchDigit(G15) >= 0) {
    d ^= G15 << (bchDigit(d) - bchDigit(G15));
  }
  return ((data << 10) | d) ^ G15_MASK;
}

function getVersionInfoBits(version: number): number {
  let d = version << 12;
  while (bchDigit(d) - bchDigit(G18) >= 0) {
    d ^= G18 << (bchDigit(d) - bchDigit(G18));
  }
  return (version << 12) | d;
}

function placeFinder(grid: Int8Array, size: number, r0: number, c0: number) {
  for (let dr = -1; dr <= 7; dr++) {
    for (let dc = -1; dc <= 7; dc++) {
      const r = r0 + dr;
      const c = c0 + dc;
      if (r < 0 || r >= size || c < 0 || c >= size) continue;
      const inOuter = dr === 0 || dr === 6 || dc === 0 || dc === 6;
      const inInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
      const onBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
      grid[r * size + c] = onBox && (inOuter || inInner) ? 1 : 0;
    }
  }
}

function placeAlignment(grid: Int8Array, size: number, r0: number, c0: number) {
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const r = r0 + dr;
      const c = c0 + dc;
      const dark = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
      grid[r * size + c] = dark ? 1 : 0;
    }
  }
}

function buildFunctionGrid(spec: VersionSpec): { grid: Int8Array; size: number } {
  const size = spec.version * 4 + 17;
  const grid = new Int8Array(size * size).fill(-1);

  placeFinder(grid, size, 0, 0);
  placeFinder(grid, size, 0, size - 7);
  placeFinder(grid, size, size - 7, 0);

  // Alignment patterns
  const pos = spec.alignments;
  for (let i = 0; i < pos.length; i++) {
    for (let j = 0; j < pos.length; j++) {
      const r = pos[i];
      const c = pos[j];
      if (grid[r * size + c] !== -1) continue;
      placeAlignment(grid, size, r, c);
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    if (grid[6 * size + i] === -1) grid[6 * size + i] = i % 2 === 0 ? 1 : 0;
    if (grid[i * size + 6] === -1) grid[i * size + 6] = i % 2 === 0 ? 1 : 0;
  }

  // Dark module
  grid[(size - 8) * size + 8] = 1;

  // Reserve format info (set placeholder 0 so data skips it)
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      grid[8 * size + i] = 0;
      grid[i * size + 8] = 0;
    }
  }
  for (let i = 0; i < 8; i++) {
    grid[8 * size + (size - 1 - i)] = 0;
    if (i < 7) grid[(size - 1 - i) * size + 8] = 0;
  }

  // Version info for v >= 7
  if (spec.version >= 7) {
    const vBits = getVersionInfoBits(spec.version);
    for (let i = 0; i < 18; i++) {
      const bit = (vBits >>> i) & 1;
      const a = Math.floor(i / 3);
      const b = (i % 3) + size - 11;
      grid[a * size + b] = bit;
      grid[b * size + a] = bit;
    }
  }

  return { grid, size };
}

function maskBit(pattern: number, r: number, c: number): boolean {
  switch (pattern) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return false;
  }
}

function writeFormatInfo(out: Uint8Array, size: number, maskPattern: number) {
  const bits = getFormatInfoBits(maskPattern);
  for (let i = 0; i < 15; i++) {
    const bit = (bits >>> i) & 1;
    // Vertical copy
    if (i < 6) out[i * size + 8] = bit;
    else if (i < 8) out[(i + 1) * size + 8] = bit;
    else out[(size - 15 + i) * size + 8] = bit;
    // Horizontal copy
    if (i < 8) out[8 * size + (size - 1 - i)] = bit;
    else if (i < 9) out[8 * size + 7] = bit;
    else out[8 * size + (14 - i)] = bit;
  }
}

function scorePenalty(mat: Uint8Array, size: number): number {
  let penalty = 0;
  // Rule 1: runs of 5+ same color
  for (let r = 0; r < size; r++) {
    let runLen = 1;
    for (let c = 1; c < size; c++) {
      if (mat[r * size + c] === mat[r * size + c - 1]) {
        runLen++;
        if (runLen === 5) penalty += 3;
        else if (runLen > 5) penalty += 1;
      } else {
        runLen = 1;
      }
    }
  }
  for (let c = 0; c < size; c++) {
    let runLen = 1;
    for (let r = 1; r < size; r++) {
      if (mat[r * size + c] === mat[(r - 1) * size + c]) {
        runLen++;
        if (runLen === 5) penalty += 3;
        else if (runLen > 5) penalty += 1;
      } else {
        runLen = 1;
      }
    }
  }
  // Rule 2: 2x2 blocks
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = mat[r * size + c];
      if (
        v === mat[r * size + c + 1] &&
        v === mat[(r + 1) * size + c] &&
        v === mat[(r + 1) * size + c + 1]
      ) {
        penalty += 3;
      }
    }
  }
  // Rule 3: finder-like patterns 10111010000 or 00001011101
  const p1 = 0b10111010000;
  const p2 = 0b00001011101;
  const mask11 = (1 << 11) - 1;
  for (let r = 0; r < size; r++) {
    let bits = 0;
    for (let c = 0; c < size; c++) {
      bits = ((bits << 1) | mat[r * size + c]) & mask11;
      if (c >= 10 && (bits === p1 || bits === p2)) penalty += 40;
    }
  }
  for (let c = 0; c < size; c++) {
    let bits = 0;
    for (let r = 0; r < size; r++) {
      bits = ((bits << 1) | mat[r * size + c]) & mask11;
      if (r >= 10 && (bits === p1 || bits === p2)) penalty += 40;
    }
  }
  // Rule 4: dark ratio
  let darkCount = 0;
  for (let i = 0; i < mat.length; i++) darkCount += mat[i];
  const pct = (darkCount * 100) / mat.length;
  const k = Math.floor(Math.abs(pct - 50) / 5);
  penalty += k * 10;
  return penalty;
}

export function encodeQrMatrix(text: string): QrMatrixResult {
  const bytes = new TextEncoder().encode(text);
  const spec = VERSION_M_SPECS.find((s) => {
    const countBits = s.version <= 9 ? 8 : 16;
    const totalBitsNeeded = 4 + countBits + bytes.length * 8;
    return totalBitsNeeded <= s.totalData * 8;
  });

  if (!spec) {
    throw new Error('URI exceeds maximum supported QR code length (450 bytes).');
  }

  const bb = new BitBuffer();
  bb.push(0b0100, 4); // Byte mode
  bb.push(bytes.length, spec.version <= 9 ? 8 : 16);
  for (let i = 0; i < bytes.length; i++) {
    bb.push(bytes[i], 8);
  }

  const maxBits = spec.totalData * 8;
  const termLen = Math.min(4, maxBits - bb.bits.length);
  for (let i = 0; i < termLen; i++) bb.bits.push(0);
  while (bb.bits.length % 8 !== 0) bb.bits.push(0);

  let padToggle = 0;
  while (bb.bits.length < maxBits) {
    bb.push(padToggle % 2 === 0 ? 0xec : 0x11, 8);
    padToggle++;
  }

  const dataBytes = new Uint8Array(spec.totalData);
  for (let i = 0; i < spec.totalData; i++) {
    let v = 0;
    for (let b = 0; b < 8; b++) v = (v << 1) | bb.bits[i * 8 + b];
    dataBytes[i] = v;
  }

  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (const [count, len] of spec.blocks) {
    for (let b = 0; b < count; b++) {
      const slice = dataBytes.slice(offset, offset + len);
      offset += len;
      dataBlocks.push(slice);
      ecBlocks.push(rsComputeEcc(slice, spec.ecPerBlock));
    }
  }

  const interleaved: number[] = [];
  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) {
      if (i < blk.length) interleaved.push(blk[i]);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (const blk of ecBlocks) {
      interleaved.push(blk[i]);
    }
  }

  const { grid: fnGrid, size } = buildFunctionGrid(spec);

  // Place data bits in zig-zag
  const dataGrid = new Uint8Array(size * size);
  let bitIdx = 0;
  const totalStreamBits = interleaved.length * 8;
  let dir = -1;
  for (let col = size - 1; col >= 0; col -= 2) {
    if (col === 6) col--;
    let row = dir === -1 ? size - 1 : 0;
    while (row >= 0 && row < size) {
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (fnGrid[row * size + c] === -1) {
          let bit = 0;
          if (bitIdx < totalStreamBits) {
            const byte = interleaved[bitIdx >>> 3];
            bit = (byte >>> (7 - (bitIdx & 7))) & 1;
            bitIdx++;
          }
          dataGrid[row * size + c] = bit;
        }
      }
      row += dir;
    }
    dir = -dir;
  }

  // Evaluate all 8 mask patterns
  let bestPenalty = Infinity;
  let bestMat: Uint8Array | null = null;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = new Uint8Array(size * size);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const idx = r * size + c;
        if (fnGrid[idx] !== -1) {
          candidate[idx] = fnGrid[idx] as number;
        } else {
          candidate[idx] = dataGrid[idx] ^ (maskBit(mask, r, c) ? 1 : 0);
        }
      }
    }
    writeFormatInfo(candidate, size, mask);
    const pen = scorePenalty(candidate, size);
    if (pen < bestPenalty) {
      bestPenalty = pen;
      bestMat = candidate;
    }
  }

  const finalMat = bestMat!;
  const modules: boolean[][] = [];
  for (let r = 0; r < size; r++) {
    const row: boolean[] = [];
    for (let c = 0; c < size; c++) {
      row.push(finalMat[r * size + c] === 1);
    }
    modules.push(row);
  }

  return { version: spec.version, size, modules };
}

export function renderQrToCanvas(
  canvas: HTMLCanvasElement,
  text: string,
  pixelSize = 240,
  marginModules = 3
): QrMatrixResult {
  const qr = encodeQrMatrix(text);
  const totalModules = qr.size + marginModules * 2;
  const scale = Math.max(4, Math.floor(pixelSize / totalModules));
  const exactDim = totalModules * scale;
  canvas.width = exactDim;
  canvas.height = exactDim;
  const ctx = canvas.getContext('2d');
  if (!ctx) return qr;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, exactDim, exactDim);
  ctx.fillStyle = '#0B1120';

  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (qr.modules[r][c]) {
        ctx.fillRect((c + marginModules) * scale, (r + marginModules) * scale, scale, scale);
      }
    }
  }
  return qr;
}
