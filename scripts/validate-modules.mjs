#!/usr/bin/env node
/**
 * Advance Toolkit — Build-Time & Post-Build Module Integrity Validator
 * Verifies:
 *  1. All registered tool IDs match between Web and Chrome Extension.
 *  2. Every dynamic import() in src/App.tsx and extension/dashboard/dashboard.js
 *     points to a real file with EXACT case-sensitive path matching.
 *  3. Every lazily imported module exports its expected named component.
 *  4. (With --check-dist) Production dist/index.html asset refs & chunks exist.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CHECK_DIST = process.argv.includes('--check-dist');

let errors = 0;
let warnings = 0;

function fail(msg) {
  errors += 1;
  console.error(`[FAIL] ${msg}`);
}
function warn(msg) {
  warnings += 1;
  console.warn(`[WARN] ${msg}`);
}
function ok(msg) {
  console.log(`[OK]   ${msg}`);
}

function resolveCaseExact(baseDir, relPath) {
  const normalized = relPath.replace(/\\/g, '/');
  const fullGuess = path.resolve(baseDir, normalized);
  const relFromRoot = path.relative(ROOT, fullGuess);
  if (relFromRoot.startsWith('..')) return { ok: false, reason: `Escapes root: ${relPath}` };
  const parts = relFromRoot.split(path.sep).filter(Boolean);
  let cur = ROOT;
  for (const part of parts) {
    if (!fs.existsSync(cur) || !fs.statSync(cur).isDirectory()) {
      return { ok: false, reason: `Missing parent directory: ${cur}` };
    }
    const entries = fs.readdirSync(cur);
    const exact = entries.find((e) => e === part);
    if (!exact) {
      const ci = entries.find((e) => e.toLowerCase() === part.toLowerCase());
      return {
        ok: false,
        reason: ci
          ? `Case mismatch: expected "${ci}", got "${part}"`
          : `Missing file/dir: "${part}" in ${path.relative(ROOT, cur)}`,
      };
    }
    cur = path.join(cur, exact);
  }
  return { ok: true, fullPath: cur };
}

// 1. Verify Tool ID parity across Web and Extension
const webRegPath = path.join(ROOT, 'src/lib/toolRegistry.ts');
const extRegPath = path.join(ROOT, 'extension/tools/registry.js');
const webIds = [...new Set([...fs.readFileSync(webRegPath, 'utf8').matchAll(/id:\s*'([a-z0-9-]+)'/g)].map((m) => m[1]))];
const extIds = [...new Set([...fs.readFileSync(extRegPath, 'utf8').matchAll(/id:\s*'([a-z0-9-]+)'/g)].map((m) => m[1]))];
const onlyWeb = webIds.filter((id) => !extIds.includes(id));
const onlyExt = extIds.filter((id) => !webIds.includes(id));
if (onlyWeb.length || onlyExt.length) {
  fail(`Tool ID mismatch — onlyWeb: [${onlyWeb.join(', ')}], onlyExt: [${onlyExt.join(', ')}]`);
} else {
  ok(`Tool ID parity verified (${webIds.length} Web / ${extIds.length} Extension)`);
}

// 2. Verify all dynamic imports in src/App.tsx
const appPath = path.join(ROOT, 'src/App.tsx');
const appSrc = fs.readFileSync(appPath, 'utf8');
const webImportRegex = /import\(\s*['"]([^'"]+)['"]\s*\)(?:\.then\(\s*\(m\)\s*=>\s*\(\{\s*default:\s*m\.([A-Za-z0-9_]+)\s*\}\)\s*\))?/g;
const webModuleNames = [];
let webCount = 0;
for (const m of appSrc.matchAll(webImportRegex)) {
  const specifier = m[1];
  const exportName = m[2];
  webCount += 1;
  let resolved = null;
  for (const ext of ['', '.tsx', '.ts', '.jsx', '.js']) {
    const check = resolveCaseExact(path.join(ROOT, 'src'), specifier + ext);
    if (check.ok && fs.statSync(check.fullPath).isFile()) {
      resolved = check;
      break;
    }
    if (!check.ok && check.reason.startsWith('Case mismatch')) {
      resolved = check;
      break;
    }
  }
  if (!resolved || !resolved.ok) {
    fail(`Web dynamic import "${specifier}" invalid: ${resolved ? resolved.reason : 'Not found'}`);
    continue;
  }
  const modSrc = fs.readFileSync(resolved.fullPath, 'utf8');
  if (exportName) {
    const hasExport = new RegExp(`export\\s+(?:async\\s+)?(?:function|const|class|default)\\s+${exportName}\\b|export\\s*\\{[^}]*\\b${exportName}\\b`).test(modSrc);
    if (!hasExport) {
      fail(`Web module "${specifier}" missing expected named export "${exportName}"`);
      continue;
    }
    webModuleNames.push(exportName);
  }
  ok(`Web module verified: ${specifier}${exportName ? ` (export ${exportName})` : ''}`);
}
if (webCount === 0) warn('No dynamic import() found in src/App.tsx');

// 3. Verify all dynamic imports in extension/dashboard/dashboard.js
const extDashPath = path.join(ROOT, 'extension/dashboard/dashboard.js');
const extDashSrc = fs.readFileSync(extDashPath, 'utf8');
const extSpecs = [...new Set([...extDashSrc.matchAll(/lazyImport\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]))];
for (const spec of extSpecs) {
  const check = resolveCaseExact(path.join(ROOT, 'extension/dashboard'), spec);
  if (!check.ok || !fs.statSync(check.fullPath).isFile()) {
    fail(`Extension dynamic import "${spec}" invalid: ${check.ok ? 'Not a file' : check.reason}`);
  } else {
    ok(`Extension module verified: ${spec}`);
  }
}

// 4. Optional post-build production dist/ check
if (CHECK_DIST) {
  const distDir = path.join(ROOT, 'dist');
  const distHtmlPath = path.join(distDir, 'index.html');
  if (!fs.existsSync(distHtmlPath)) {
    fail('dist/index.html is missing. Run "npm run build" first.');
  } else {
    const distHtml = fs.readFileSync(distHtmlPath, 'utf8');
    const assetRefs = [...distHtml.matchAll(/(?:src|href)=["'](\/assets\/[^"']+)["']/g)].map((m) => m[1]);
    if (assetRefs.length === 0) {
      fail('dist/index.html contains zero /assets/ references.');
    }
    for (const ref of assetRefs) {
      const full = path.join(distDir, ref.replace(/^\//, ''));
      if (!fs.existsSync(full)) {
        fail(`dist/index.html references missing asset: ${ref}`);
      } else {
        ok(`dist entry asset present: ${ref}`);
      }
    }

    const distAssetsDir = path.join(distDir, 'assets');
    const distJsFiles = fs.existsSync(distAssetsDir)
      ? fs.readdirSync(distAssetsDir).filter((f) => f.endsWith('.js'))
      : [];
    const mainBundle = distJsFiles.find((f) => /^index-.*\.js$/.test(f));
    const mainBundleText = mainBundle ? fs.readFileSync(path.join(distAssetsDir, mainBundle), 'utf8') : '';

    for (const name of webModuleNames) {
      const chunkExists = distJsFiles.some((f) => f.startsWith(`${name}-`) && f.endsWith('.js'));
      const inMain = mainBundleText.includes(name);
      if (!chunkExists && !inMain) {
        fail(`Production build missing chunk or reference for "${name}"`);
      } else {
        ok(`Production chunk verified for ${name}`);
      }
    }

    const distVersionPath = path.join(distDir, 'version.json');
    if (fs.existsSync(distVersionPath)) {
      ok(`Build version manifest present: ${fs.readFileSync(distVersionPath, 'utf8').trim()}`);
    } else {
      warn('dist/version.json missing.');
    }

    const distSwPath = path.join(distDir, 'sw.js');
    if (!fs.existsSync(distSwPath)) {
      fail('dist/sw.js is missing — offline module caching will not work in production.');
    } else {
      ok('dist/sw.js present for one-time offline module caching.');
    }
  }
}

if (errors === 0 && warnings === 0) {
  console.log('\nModule Validation Complete: All checks passed.');
} else {
  console.log(`\nModule Validation Complete: ${errors} error(s), ${warnings} warning(s).`);
}
if (errors > 0) process.exit(1);
