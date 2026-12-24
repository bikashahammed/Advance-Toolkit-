import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';

const EXTENSION_DIR = path.resolve('extension');
const APK_PATH = path.resolve('android-build/advance-toolkit-v1.0.0.apk');
const OUT_ZIP = path.resolve('public/bikash-ultimate-research-toolkit-v1.0.0.zip');

const IGNORED_NAMES = new Set(['.DS_Store', 'Thumbs.db', '.gitkeep']);

function collectFiles(dir, baseDir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_NAMES.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectFiles(full, baseDir));
    } else if (entry.isFile()) {
      out.push({
        rel: path.relative(baseDir, full).replace(/\\/g, '/'),
        full,
      });
    }
  }
  return out;
}

async function main() {
  const zip = new JSZip();
  const files = collectFiles(EXTENSION_DIR, EXTENSION_DIR);
  for (const f of files) {
    zip.file(f.rel, fs.readFileSync(f.full));
  }
  let extraCount = 0;
  if (fs.existsSync(APK_PATH)) {
    zip.file('android-apk/advance-toolkit-v1.0.0.apk', fs.readFileSync(APK_PATH), {
      compression: 'STORE',
    });
    extraCount = 1;
  }
  const buf = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });
  fs.mkdirSync(path.dirname(OUT_ZIP), { recursive: true });
  fs.writeFileSync(OUT_ZIP, buf);
  console.log(
    `Built ${OUT_ZIP} (${buf.length} bytes, ${files.length + extraCount} files${extraCount ? ', includes android-apk/advance-toolkit-v1.0.0.apk' : ''}).`
  );
}

main();
