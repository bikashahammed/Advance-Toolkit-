import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

const SIZES = [16, 32, 48, 128];

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, combined, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter none
    for (let x = 0; x < width; x++) {
      const srcIdx = (y * width + x) * 4;
      const dstIdx = y * stride + 1 + x * 4;
      raw[dstIdx] = rgba[srcIdx];
      raw[dstIdx + 1] = rgba[srcIdx + 1];
      raw[dstIdx + 2] = rgba[srcIdx + 2];
      raw[dstIdx + 3] = rgba[srcIdx + 3];
    }
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v, min = 0, max = 1) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function mixColor(c1, c2, t) {
  return [
    lerp(c1[0], c2[0], t),
    lerp(c1[1], c2[1], t),
    lerp(c1[2], c2[2], t),
    lerp(c1[3], c2[3], t),
  ];
}

function blendOver(dst, src) {
  const sa = src[3] / 255;
  const da = dst[3] / 255;
  const outA = sa + da * (1 - sa);
  if (outA <= 0) return [0, 0, 0, 0];
  return [
    (src[0] * sa + dst[0] * da * (1 - sa)) / outA,
    (src[1] * sa + dst[1] * da * (1 - sa)) / outA,
    (src[2] * sa + dst[2] * da * (1 - sa)) / outA,
    outA * 255,
  ];
}

function sdRoundedRect(px, py, cx, cy, hw, hh, r) {
  const dx = Math.abs(px - cx) - hw + r;
  const dy = Math.abs(py - cy) - hh + r;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
}

function sdSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = clamp((pax * bax + pay * bay) / (bax * bax + bay * bay), 0, 1);
  return Math.hypot(pax - bax * h, pay - bay * h);
}

function sdHexagon(px, py, cx, cy, r) {
  const kx = -0.866025404;
  const ky = 0.5;
  const kz = 0.577350269;
  let x = Math.abs(px - cx);
  let y = Math.abs(py - cy);
  const dot = 2 * Math.min(kx * x + ky * y, 0);
  x -= dot * kx;
  y -= dot * ky;
  x -= clamp(x, -kz * r, kz * r);
  y -= r;
  return Math.hypot(x, y) * Math.sign(y);
}

function sampleIconPixel(u, v) {
  // Normalized coordinates [-1, 1]
  const x = u * 2 - 1;
  const y = v * 2 - 1;

  let col = [0, 0, 0, 0];

  // Outer squircle badge
  const dBox = sdRoundedRect(x, y, 0, 0, 0.88, 0.88, 0.34);
  if (dBox < 0.02) {
    const alpha = clamp(1 - dBox / 0.02, 0, 1);
    const gradT = clamp((x * 0.4 + y * 0.6 + 1) * 0.5, 0, 1);
    const cTop = [15, 23, 42, 255];    // #0F172A
    const cMid = [29, 78, 216, 255];   // #1D4ED8
    const cBot = [14, 116, 144, 255];  // #0E7490
    const base =
      gradT < 0.55
        ? mixColor(cTop, cMid, gradT / 0.55)
        : mixColor(cMid, cBot, (gradT - 0.55) / 0.45);

    // Subtle radial highlight top-left
    const glow = Math.exp(-((x + 0.35) ** 2 + (y + 0.35) ** 2) * 2.2) * 0.25;
    base[0] = clamp(base[0] + glow * 110, 0, 255);
    base[1] = clamp(base[1] + glow * 165, 0, 255);
    base[2] = clamp(base[2] + glow * 255, 0, 255);

    // Subtle inner rim highlight
    const rim = Math.abs(dBox + 0.025) < 0.018 ? 0.22 : 0;
    base[0] = clamp(base[0] + rim * 200, 0, 255);
    base[1] = clamp(base[1] + rim * 225, 0, 255);
    base[2] = clamp(base[2] + rim * 255, 0, 255);
    base[3] = alpha * 255;
    col = blendOver(col, base);
  }

  // Geometric precision hexagon reticle (slightly offset left-up for lens look)
  const lx = -0.05;
  const ly = -0.05;
  const hexD = Math.abs(sdHexagon(x, y, lx, ly, 0.44));
  if (hexD < 0.055) {
    const a = clamp(1 - (hexD - 0.025) / 0.03, 0, 1);
    col = blendOver(col, [241, 245, 249, a * 235]);
  }

  // Inner optical core ring
  const coreDist = Math.abs(Math.hypot(x - lx, y - ly) - 0.21);
  if (coreDist < 0.045) {
    const a = clamp(1 - (coreDist - 0.02) / 0.025, 0, 1);
    col = blendOver(col, [56, 189, 248, a * 255]); // Sky cyan
  }

  // Magnifier / Research probe stem extending to bottom-right
  const stemD = sdSegment(x, y, 0.24, 0.24, 0.56, 0.56);
  if (stemD < 0.075) {
    const a = clamp(1 - (stemD - 0.048) / 0.027, 0, 1);
    col = blendOver(col, [255, 255, 255, a * 245]);
  }

  // Three research network nodes connected subtly
  const nodes = [
    { nx: -0.05, ny: -0.05, r: 0.09, color: [255, 255, 255, 255] },
    { nx: 0.56, ny: 0.56, r: 0.085, color: [52, 211, 153, 255] },  // Emerald node
    { nx: 0.44, ny: -0.34, r: 0.07, color: [56, 189, 248, 255] },  // Cyan node
  ];

  // Connector line to top-right node
  const connD = sdSegment(x, y, 0.14, -0.14, 0.44, -0.34);
  if (connD < 0.032) {
    const a = clamp(1 - (connD - 0.016) / 0.016, 0, 1);
    col = blendOver(col, [125, 211, 252, a * 210]);
  }

  for (const n of nodes) {
    const nd = Math.hypot(x - n.nx, y - n.ny) - n.r;
    if (nd < 0.02) {
      const a = clamp(1 - nd / 0.02, 0, 1);
      col = blendOver(col, [n.color[0], n.color[1], n.color[2], a * n.color[3]]);
    }
  }

  return col;
}

function renderIcon(size) {
  const samples = 4;
  const rgba = new Uint8Array(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const u = (px + (sx + 0.5) / samples) / size;
          const v = (py + (sy + 0.5) / samples) / size;
          const c = sampleIconPixel(u, v);
          r += c[0];
          g += c[1];
          b += c[2];
          a += c[3];
        }
      }
      const total = samples * samples;
      const idx = (py * size + px) * 4;
      rgba[idx] = Math.round(r / total);
      rgba[idx + 1] = Math.round(g / total);
      rgba[idx + 2] = Math.round(b / total);
      rgba[idx + 3] = Math.round(a / total);
    }
  }
  return encodePNG(size, size, rgba);
}

const outDirs = [
  path.resolve('extension/icons'),
  path.resolve('public/icons'),
];

for (const dir of outDirs) {
  fs.mkdirSync(dir, { recursive: true });
}

for (const size of SIZES) {
  const buf = renderIcon(size);
  for (const dir of outDirs) {
    fs.writeFileSync(path.join(dir, `icon${size}.png`), buf);
  }
}

const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none">
  <defs>
    <linearGradient id="bgGrad" x1="12" y1="8" x2="116" y2="120" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#0F172A"/>
      <stop offset="55%" stop-color="#1D4ED8"/>
      <stop offset="100%" stop-color="#0E7490"/>
    </linearGradient>
    <linearGradient id="prismGrad" x1="30" y1="24" x2="94" y2="96" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#F8FAFC"/>
      <stop offset="100%" stop-color="#BAE6FD"/>
    </linearGradient>
  </defs>
  <rect x="6" y="6" width="116" height="116" rx="30" fill="url(#bgGrad)"/>
  <rect x="8" y="8" width="112" height="112" rx="28" stroke="#FFFFFF" stroke-opacity="0.16" stroke-width="2"/>
  <polygon points="60,26 86,41 86,71 60,86 34,71 34,41" stroke="url(#prismGrad)" stroke-width="5.5" stroke-linejoin="round"/>
  <circle cx="60" cy="56" r="13.5" stroke="#38BDF8" stroke-width="4.5"/>
  <line x1="76" y1="72" x2="98" y2="94" stroke="#FFFFFF" stroke-width="7.5" stroke-linecap="round"/>
  <line x1="71" y1="47" x2="92" y2="34" stroke="#7DD3FC" stroke-width="3.5" stroke-linecap="round"/>
  <circle cx="60" cy="56" r="5.5" fill="#FFFFFF"/>
  <circle cx="98" cy="94" r="6" fill="#34D399"/>
  <circle cx="92" cy="34" r="4.5" fill="#38BDF8"/>
</svg>`;

for (const dir of outDirs) {
  fs.writeFileSync(path.join(dir, 'logo.svg'), svgContent, 'utf8');
}

console.log('Generated extension icons (16, 32, 48, 128 PNG + logo.svg).');
