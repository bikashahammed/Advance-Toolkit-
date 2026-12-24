/**
 * Bikash Ultimate Research Toolkit - Profile Name & Short URL Extractor UI (Chrome Extension)
 * Cosmic Midnight Design matching Social Profile Link Organizer with Excel-style result sheet,
 * 1-click copy, Auto Pickup open browser tabs, and live website/page name resolution.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import {
  PROFILE_EXCEL_HEADERS,
  buildProfileCsv,
  buildProfileExcelRows,
  buildProfileTsv,
  buildProfileTxt,
  detectFacebookEntityTypeFromHtml,
  extractLastPostDateFromHtml,
  extractSiteNameFromHtml,
  extractUrlsFromBulkInput,
  isLoginOrBlockTitle,
  isLoginWallHtml,
  isProfileOrPageType,
  parseBulkProfileUrls,
} from '../tools/profile-short-url.js';
import { exportToXlsxFile } from '../tools/xlsx-exporter.js';

const SAMPLE_URLS = [
  'https://www.facebook.com/bikashahammed.official?fbclid=IwAR3demo123',
  'https://www.facebook.com/groups/digitalmarketingbd/?mibextid=abc',
  'https://www.facebook.com/profile.php?id=100012345678901',
  'https://www.linkedin.com/in/bikash-ahammed-b351b7443?trk=public_profile',
  'https://www.linkedin.com/company/openai/?originalSubdomain=bd',
  'https://www.linkedin.com/groups/9876543/',
  'https://twitter.com/openai?s=20&t=demo',
  'https://www.instagram.com/nasa/?igsh=demo123',
  'https://stripe.com/pricing?utm_source=test',
  'https://www.github.com/features',
].join('\n');

function makeStaticSvg(markup) {
  const span = document.createElement('span');
  span.style.display = 'inline-flex';
  span.style.alignItems = 'center';
  span.style.justifyContent = 'center';
  span.style.flexShrink = '0';
  span.innerHTML = markup;
  return span;
}

function createPlatformBrandIcon(kind) {
  const wrap = document.createElement('span');
  wrap.style.cssText = 'width:34px;height:34px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;';
  if (kind === 'Facebook') {
    wrap.style.borderRadius = '999px';
    wrap.style.background = '#1877F2';
    wrap.style.boxShadow = '0 4px 12px rgba(24,119,242,0.45)';
    wrap.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="white" aria-hidden="true"><path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.9.3-1.5 1.6-1.5h1.6V4.9c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.4-4 4.1V11H7.7v3h2.6v8h3.2z"/></svg>';
  } else if (kind === 'LinkedIn') {
    wrap.style.borderRadius = '10px';
    wrap.style.background = '#0A66C2';
    wrap.style.boxShadow = '0 4px 12px rgba(10,102,194,0.45)';
    wrap.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="white" aria-hidden="true"><path d="M6.9 8.5a1.8 1.8 0 1 1 0-3.6 1.8 1.8 0 0 1 0 3.6zM5.3 10h3.2v9H5.3v-9zm5.1 0h3v1.2h.1c.4-.8 1.5-1.6 3-1.6 3.2 0 3.8 2.1 3.8 4.8V19h-3.2v-4c0-1 0-2.2-1.4-2.2s-1.6 1.1-1.6 2.1V19h-3.2v-9z"/></svg>';
  } else if (kind === 'X (Twitter)') {
    wrap.style.borderRadius = '999px';
    wrap.style.background = '#090D16';
    wrap.style.border = '1px solid rgba(148,163,184,0.45)';
    wrap.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="white" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>';
  } else if (kind === 'Instagram') {
    wrap.style.borderRadius = '10px';
    wrap.style.background = 'linear-gradient(45deg, #F58529 0%, #DD2A7B 55%, #8134AF 100%)';
    wrap.style.boxShadow = '0 4px 12px rgba(221,42,123,0.45)';
    wrap.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="3.8"/><circle cx="17.2" cy="6.8" r="0.9" fill="white" stroke="none"/></svg>';
  } else {
    wrap.style.borderRadius = '999px';
    wrap.style.background = 'linear-gradient(135deg, #34d399, #0891b2)';
    wrap.style.boxShadow = '0 4px 12px rgba(16,185,129,0.45)';
    wrap.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8M12 3a14.5 14.5 0 0 0 0 18M12 3a14.5 14.5 0 0 1 0 18"/></svg>';
  }
  return wrap;
}

function getPlatformPillStyle(platform) {
  if (platform === 'Facebook') return 'background:rgba(24,119,242,0.22);color:#bae6fd;border:1px solid rgba(24,119,242,0.5);';
  if (platform === 'LinkedIn') return 'background:rgba(10,102,194,0.26);color:#a5f3fc;border:1px solid rgba(10,102,194,0.55);';
  if (platform === 'X (Twitter)') return 'background:rgba(30,41,59,0.9);color:#f8fafc;border:1px solid rgba(148,163,184,0.45);';
  if (platform === 'Instagram') return 'background:rgba(236,72,153,0.22);color:#fbcfe8;border:1px solid rgba(244,114,182,0.5);';
  return 'background:rgba(16,185,129,0.2);color:#a7f3d0;border:1px solid rgba(52,211,153,0.48);';
}

function isSocialUrl(u) {
  return /(facebook\.com|fb\.com|fb\.me|linkedin\.com|lnkd\.in|twitter\.com|x\.com|instagram\.com|instagr\.am)/i.test(u);
}

function isMapsUrl(u) {
  return /^https?:\/\/(www\.)?(google\.[a-z.]+\/maps|maps\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(String(u || '').trim());
}

function isSafeHttpUrl(raw) {
  try {
    const u = new URL(String(raw || ''));
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

const META_CACHE_KEY = 'tk_psu_meta_cache_v1';
try {
  if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(META_CACHE_KEY);
} catch { /* ignore */ }

function getDataSaverConfig() {
  const cfg = typeof window !== 'undefined' && window.__tkDataSaverConfig ? window.__tkDataSaverConfig : null;
  if (cfg) return cfg;
  const enabled = typeof document === 'undefined' || document.documentElement?.dataset?.dataSaver !== 'false';
  return {
    enabled,
    maxHtmlKb: enabled ? 64 : 320,
    maxFbHeadKb: enabled ? 48 : 128,
    stopAfterHead: true,
    stopOnLoginWall: true,
    cacheTtlMinutes: 0,
    offlineFirstMode: false,
    profileShortUrlLiveFetch: true,
    maxParallelRequests: enabled ? 1 : 2,
    autoCacheSessionUrls: false,
    showKbUsageInTools: true,
  };
}

function isGlobalDataSaverOn() {
  return getDataSaverConfig().enabled !== false;
}

function getCachedMeta() {
  return null;
}

function setCachedMeta() {
  // Intentionally disabled: tools must not hold onto fetched data; only Workspace records persist.
}

async function readHeadStreamBounded(resp, maxBytes, isFacebook) {
  const cfg = getDataSaverConfig();
  if (!resp.body || typeof resp.body.getReader !== 'function') {
    const txt = (await resp.text()).slice(0, maxBytes);
    return { html: txt, bytes: txt.length };
  }
  const reader = resp.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: false });
  let html = '';
  let bytes = 0;
  try {
    while (bytes < maxBytes) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value && value.byteLength) {
        const remaining = maxBytes - bytes;
        const slice = value.byteLength > remaining ? value.subarray(0, remaining) : value;
        html += decoder.decode(slice, { stream: true });
        bytes += slice.byteLength;
        const hasHeadEnd = cfg.stopAfterHead !== false && /<\/head>/i.test(html);
        const hitLoginTitle =
          cfg.stopOnLoginWall !== false &&
          isFacebook &&
          /<title[^>]*>\s*(?:log\s*in(?:to|\s+to)?\s*facebook|facebook\s*[-|—–]\s*log\s*in)/i.test(html);
        if (bytes >= maxBytes || hitLoginTitle || hasHeadEnd) {
          try { await reader.cancel(); } catch { /* ignore */ }
          break;
        }
      }
    }
    html += decoder.decode();
  } catch {
    try { await reader.cancel(); } catch { /* ignore */ }
  }
  return { html, bytes };
}

async function fetchLiveMetaInExtension(url, platform, sendBgMessage) {
  if (!isSafeHttpUrl(url)) {
    return { name: '', lastPostDate: '', detectedType: '', loginBlocked: false, bytesUsed: 0 };
  }
  const cfg = getDataSaverConfig();
  const cached = getCachedMeta(url);
  if (cached) {
    return { ...cached, bytesUsed: 0 };
  }
  if (cfg.offlineFirstMode) {
    return { name: '', lastPostDate: '', detectedType: '', loginBlocked: false, bytesUsed: 0 };
  }

  const isFacebook = platform === 'Facebook';
  const maxBytes = cfg.enabled
    ? Math.max(32, isFacebook ? (Number(cfg.maxFbHeadKb) || 64) : Math.min(Number(cfg.maxHtmlKb) || 64, 128)) * 1024
    : (isFacebook ? 128 * 1024 : 64 * 1024);
  let bytesUsed = 0;

  const parseResult = (html, finalUrl) => {
    const rawTitleMatch = html.match(/<title[^>]*>([\s\S]{1,300}?)<\/title>/i);
    const rawTitle = rawTitleMatch ? rawTitleMatch[1].replace(/<[^>]+>/g, ' ') : '';
    const ogMatch =
      html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']{1,300})["'][^>]*>/i) ||
      html.match(/<meta[^>]+content=["']([^"']{1,300})["'][^>]+property=["']og:title["'][^>]*>/i);
    const ogTitle = ogMatch ? ogMatch[1] : '';
    const rawName = extractSiteNameFromHtml(html, platform, finalUrl);
    const name = rawName && !isLoginOrBlockTitle(rawName) ? rawName : '';
    const loginBlocked = !name && isLoginWallHtml(html, platform, rawTitle, ogTitle);
    const lastPostDate = loginBlocked ? '' : extractLastPostDateFromHtml(html, platform);
    const detectedType = isFacebook ? detectFacebookEntityTypeFromHtml(html, loginBlocked) : '';
    return { name, lastPostDate, detectedType, loginBlocked };
  };

  // STRICT DATA SAVER: At most 1 direct request per URL (stops reading right after </head> or login wall).
  // No repeated mbasic/m retries and no duplicate background fetches once HTML is received.
  let gotHttpResponse = false;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const resp = await fetch(url, {
        method: 'GET',
        redirect: 'follow',
        credentials: isFacebook ? 'include' : 'omit',
        signal: controller.signal,
        headers: { Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1' },
      });
      gotHttpResponse = true;
      const cType = String(resp.headers.get('content-type') || '').toLowerCase();
      if (resp.ok && (!cType || cType.includes('text/html') || cType.includes('xhtml'))) {
        const read = await readHeadStreamBounded(resp, maxBytes, isFacebook);
        bytesUsed += read.bytes;
        const parsed = parseResult(read.html, resp.url || url);
        setCachedMeta(url, parsed);
        return { ...parsed, bytesUsed };
      }
      try { await resp.body?.cancel?.(); } catch { /* ignore */ }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // Only fall back to background fetch once if direct fetch threw a CORS/network error
  }

  if (!gotHttpResponse && typeof sendBgMessage === 'function') {
    try {
      const bg = await sendBgMessage({
        action: 'FETCH_PUBLIC_HTML',
        url,
        includeCookies: isFacebook,
        maxBytes,
        stopAfterHead: true,
      });
      if (bg?.blockedByDataSaver) {
        return { name: '', lastPostDate: '', detectedType: '', loginBlocked: false, blockedByDataSaver: true, bytesUsed: 0 };
      }
      const html = String(bg?.html || bg?.body || bg?.text || '').slice(0, maxBytes);
      bytesUsed += html.length;
      if (html) {
        const parsed = parseResult(html, bg?.finalUrl || bg?.url || url);
        setCachedMeta(url, parsed);
        return { ...parsed, bytesUsed };
      }
    } catch { /* ignore */ }
  }

  const empty = { name: '', lastPostDate: '', detectedType: '', loginBlocked: false };
  setCachedMeta(url, empty);
  return { ...empty, bytesUsed };
}

const PAGE_SIZE = 50;

export async function mountProfileShortUrlExtensionUI({
  body,
  tool,
  sendBgMessage,
  executeToolWithGuard,
  recordToolExecution,
  saveRecords,
  showToast,
  copyTextToClipboard,
  downloadFile,
}) {
  let items = [];
  let duplicatesRemoved = 0;
  let duplicatesByPlatform = { Facebook: 0, LinkedIn: 0, 'X (Twitter)': 0, Instagram: 0, Website: 0 };
  let platformFilter = 'all';
  let searchQuery = '';
  let currentPage = 1;
  let isBusy = false;

  const shell = document.createElement('div');
  shell.className = 'spo-cosmic-shell';

  // 1. Hero Header
  const hero = document.createElement('div');
  hero.className = 'spo-hero-header';
  const heroLeft = document.createElement('div');
  heroLeft.className = 'spo-hero-left';
  heroLeft.append(
    makeStaticSvg(
      '<svg width="52" height="52" viewBox="0 0 64 64" fill="none" aria-hidden="true">' +
        '<defs>' +
        '<linearGradient id="extPsuGradA" x1="6" y1="56" x2="40" y2="10" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#EC4899"/><stop offset="55%" stop-color="#8B5CF6"/><stop offset="100%" stop-color="#06B6D4"/></linearGradient>' +
        '<linearGradient id="extPsuGradB" x1="22" y1="52" x2="58" y2="14" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FACC15"/><stop offset="100%" stop-color="#F97316"/></linearGradient>' +
        '</defs>' +
        '<rect x="4" y="4" width="56" height="56" rx="16" fill="#0d1344" stroke="url(#extPsuGradA)" stroke-width="2.5"/>' +
        '<path d="M16 37L25 28C28.5 24.5 34 24.5 37.5 28" stroke="#38BDF8" stroke-width="4.2" stroke-linecap="round"/>' +
        '<path d="M48 27L39 36C35.5 39.5 30 39.5 26.5 36" stroke="#EC4899" stroke-width="4.2" stroke-linecap="round"/>' +
        '<circle cx="46" cy="18" r="5" fill="url(#extPsuGradB)"/>' +
        '<path d="M16 46H34" stroke="#A78BFA" stroke-width="3.2" stroke-linecap="round"/>' +
        '<circle cx="42" cy="46" r="2.6" fill="#22D3EE"/>' +
        '</svg>'
    ),
    (() => {
      const wrap = document.createElement('div');
      const title = document.createElement('div');
      title.className = 'spo-hero-title';
      const w = document.createElement('span');
      w.style.display = 'block';
      w.textContent = 'Profile Name &';
      const g = document.createElement('span');
      g.className = 'spo-hero-title-gold';
      g.style.display = 'block';
      g.textContent = 'Short URL Extractor';
      title.append(w, g);
      const sub = document.createElement('div');
      sub.className = 'spo-hero-sub';
      sub.textContent = 'Bulk Extract • Short URL • Excel Sheet • 1-Click Copy';
      wrap.append(title, sub);
      return wrap;
    })()
  );

  const proBadge = document.createElement('div');
  proBadge.className = 'spo-pro-badge';
  proBadge.append(
    makeStaticSvg('<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 16L3 5l5.5 5L12 4l3.5 6L21 5l-2 11H5zm14 3c0 .6-.4 1-1 1H6c-.6 0-1-.4-1-1v-1h14v1z"/></svg>'),
    document.createTextNode('Pro Tool')
  );
  hero.append(heroLeft, proBadge);

  // 2. Top Action Row
  const topRow = document.createElement('div');
  topRow.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;';

  const importLabel = document.createElement('label');
  importLabel.className = 'spo-pill-btn spo-pill-import';
  importLabel.append(
    makeStaticSvg('<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>'),
    document.createTextNode('Import TXT/CSV/JSON')
  );
  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = '.txt,.csv,.json';
  fileInput.style.display = 'none';
  importLabel.appendChild(fileInput);

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'spo-pill-btn spo-pill-clear';
  clearBtn.append(
    makeStaticSvg('<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>'),
    document.createTextNode('Clear Data')
  );
  topRow.append(importLabel, clearBtn);

  // 3. Bulk URL Input Card
  const inputBox = document.createElement('div');
  inputBox.className = 'spo-input-box';

  const inputHead = document.createElement('div');
  inputHead.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:13px;font-weight:700;color:#fff;';
  const inputPrompt = document.createElement('div');
  inputPrompt.style.cssText = 'display:flex;align-items:center;gap:7px;';
  inputPrompt.append(
    makeStaticSvg('<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#f472b6" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>'),
    document.createTextNode('Paste Bulk Facebook, LinkedIn, X, Instagram or Website URLs')
  );
  const lineCounter = document.createElement('span');
  lineCounter.style.cssText = 'font-size:11px;font-family:monospace;color:#a5f3fc;';
  lineCounter.textContent = '0 line(s)';
  inputHead.append(inputPrompt, lineCounter);

  const textarea = document.createElement('textarea');
  textarea.className = 'spo-textarea';
  textarea.rows = 5;
  textarea.placeholder =
    'https://www.facebook.com/bikashahammed.official\nhttps://www.facebook.com/groups/digitalmarketingbd\nhttps://www.linkedin.com/in/bikash-ahammed-b351b7443\nhttps://twitter.com/openai\nhttps://www.instagram.com/nasa\nhttps://stripe.com';

  const optsRow = document.createElement('div');
  optsRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding-top:8px;border-top:1px solid rgba(96,165,250,0.16);font-size:11px;color:#cbd5e1;';

  const optsLeft = document.createElement('label');
  optsLeft.style.cssText = 'display:inline-flex;align-items:center;gap:6px;cursor:pointer;font-size:11px;font-weight:700;color:#6ee7b7;';
  optsLeft.title = 'Turn OFF for 0 MB instant URL parsing, or keep ON for ultra-light 1-request name checks.';

  const liveCb = document.createElement('input');
  liveCb.type = 'checkbox';
  try {
    liveCb.checked = localStorage.getItem('tk_psu_live_fetch') !== '0';
  } catch {
    liveCb.checked = true;
  }
  liveCb.style.accentColor = '#10b981';
  liveCb.addEventListener('change', () => {
    try { localStorage.setItem('tk_psu_live_fetch', liveCb.checked ? '1' : '0'); } catch { /* ignore */ }
  });
  const liveLabelText = document.createElement('span');
  const syncLiveLabel = () => {
    const cfg = getDataSaverConfig();
    if (cfg.offlineFirstMode) {
      liveCb.disabled = true;
      liveLabelText.textContent = 'Strict Offline (0 MB)';
      optsLeft.style.color = '#fcd34d';
    } else if (cfg.enabled) {
      liveCb.disabled = false;
      liveLabelText.textContent = `Data Saver ON · Live Fetch (${cfg.maxFbHeadKb || 64}KB max)`;
      optsLeft.style.color = '#6ee7b7';
    } else {
      liveCb.disabled = false;
      liveLabelText.textContent = 'Live Fetch (Standard)';
      optsLeft.style.color = '#bae6fd';
    }
  };
  syncLiveLabel();
  window.addEventListener('tk:data-saver-changed', syncLiveLabel);

  const dedupeCb = document.createElement('input');
  dedupeCb.type = 'checkbox';
  dedupeCb.checked = true;
  dedupeCb.readOnly = true;
  dedupeCb.style.display = 'none';
  optsLeft.append(liveCb, liveLabelText, dedupeCb);

  const optsRight = document.createElement('div');
  optsRight.style.cssText = 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;';

  const sampleBtn = document.createElement('button');
  sampleBtn.type = 'button';
  sampleBtn.style.cssText = 'padding:4px 10px;border-radius:8px;border:1px solid rgba(34,211,238,0.35);background:#070d2c;color:#67e8f9;font-size:11px;font-weight:600;cursor:pointer;white-space:nowrap;';
  sampleBtn.textContent = 'Load Sample';

  const autoPickupBtn = document.createElement('button');
  autoPickupBtn.type = 'button';
  autoPickupBtn.style.cssText = 'display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:8px;border:1px solid rgba(52,211,153,0.55);background:linear-gradient(135deg,rgba(16,185,129,0.22),rgba(6,182,212,0.22));color:#a7f3d0;font-size:11px;font-weight:800;cursor:pointer;white-space:nowrap;';
  autoPickupBtn.append(
    makeStaticSvg('<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/></svg>'),
    document.createTextNode('Auto Pickup')
  );

  optsRight.append(sampleBtn, autoPickupBtn);
  optsRow.append(optsLeft, optsRight);
  inputBox.append(inputHead, textarea, optsRow);

  // 4. Primary Extract CTA
  const runBtn = document.createElement('button');
  runBtn.type = 'button';
  runBtn.className = 'spo-run-cta';
  runBtn.style.background = 'linear-gradient(90deg, #EC4899 0%, #8B5CF6 52%, #06B6D4 100%)';
  const runLabel = document.createElement('span');
  runLabel.textContent = 'Extract Names & Short URLs';
  runBtn.append(
    makeStaticSvg('<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.8L20 10.7l-6.1 1.9L12 18.5l-1.9-5.9L4 10.7l6.1-1.9L12 3z"/></svg>'),
    runLabel
  );

  // Glowing % Progress Bar directly below Extract CTA
  const progressWrap = document.createElement('div');
  progressWrap.style.cssText = 'display:none;flex-direction:column;gap:4px;';
  const progressMeta = document.createElement('div');
  progressMeta.style.cssText = 'display:flex;justify-content:space-between;align-items:center;font-size:11px;font-family:monospace;font-weight:700;color:#a5f3fc;padding:0 4px;';
  const progressLbl = document.createElement('span');
  progressLbl.textContent = 'Ready';
  const progressPctEl = document.createElement('span');
  progressPctEl.style.fontVariantNumeric = 'tabular-nums';
  progressPctEl.textContent = '0%';
  progressMeta.append(progressLbl, progressPctEl);
  const progressTrack = document.createElement('div');
  progressTrack.style.cssText = 'width:100%;height:10px;border-radius:999px;background:#060c26;border:1px solid rgba(34,211,238,0.38);overflow:hidden;padding:1px;';
  const progressFill = document.createElement('div');
  progressFill.style.cssText = 'height:100%;width:0%;border-radius:999px;background:linear-gradient(90deg,#EC4899 0%,#8B5CF6 52%,#06B6D4 100%);box-shadow:0 0 12px rgba(34,211,238,0.65);transition:width 0.25s ease;';
  progressTrack.appendChild(progressFill);
  progressWrap.append(progressMeta, progressTrack);

  function setProgress(pct, label = '') {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    if (clamped <= 0 && !isBusy) {
      progressWrap.style.display = 'none';
      return;
    }
    progressWrap.style.display = 'flex';
    progressFill.style.width = `${Math.max(2, clamped)}%`;
    progressPctEl.textContent = `${clamped}%`;
    progressLbl.textContent = label || (clamped >= 100 ? 'Complete' : 'Processing...');
  }

  // 5. KPI Summary Card
  const summaryCard = document.createElement('div');
  summaryCard.className = 'spo-results-card';

  const summaryHead = document.createElement('div');
  summaryHead.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;';
  const summaryTitle = document.createElement('div');
  summaryTitle.style.cssText = 'display:flex;align-items:center;gap:8px;font-size:15px;font-weight:800;color:#fff;';
  summaryTitle.append(
    makeStaticSvg('<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/></svg>'),
    document.createTextNode('Extracted Results Sheet')
  );
  const summaryRight = document.createElement('div');
  summaryRight.style.cssText = 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;';
  const summaryMeta = document.createElement('span');
  summaryMeta.style.cssText = 'font-size:11px;color:#cbd5e1;font-family:monospace;font-variant-numeric:tabular-nums;';
  summaryMeta.textContent = 'Unique: 0 · Total Lines: 0';
  const summaryDupBadge = document.createElement('span');
  summaryDupBadge.style.cssText = 'display:inline-flex;align-items:center;gap:4px;padding:2px 9px;border-radius:999px;font-size:11px;font-weight:800;font-variant-numeric:tabular-nums;background:rgba(30,41,59,0.82);color:#cbd5e1;border:1px solid rgba(100,116,139,0.45);';
  const summaryDupText = document.createElement('span');
  summaryDupText.textContent = 'Dupes Removed: 0';
  summaryDupBadge.append(
    makeStaticSvg('<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>'),
    summaryDupText
  );
  summaryRight.append(summaryMeta, summaryDupBadge);
  summaryHead.append(summaryTitle, summaryRight);

  const tilesGrid = document.createElement('div');
  tilesGrid.className = 'spo-platform-grid';
  const TILE_SPECS = [
    { key: 'Facebook', label: 'Facebook', color: '#38bdf8' },
    { key: 'LinkedIn', label: 'LinkedIn', color: '#22d3ee' },
    { key: 'X (Twitter)', label: 'X (Twitter)', color: '#ffffff' },
    { key: 'Instagram', label: 'Instagram', color: '#e879f9' },
    { key: 'Website', label: 'Website', color: '#34d399' },
  ];
  const tileEls = new Map();
  TILE_SPECS.forEach((spec) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'spo-platform-tile';
    const meta = document.createElement('div');
    meta.style.cssText = 'min-width:0;flex:1;';
    const lbl = document.createElement('div');
    lbl.style.cssText = 'font-size:11px;font-weight:600;color:#e2e8f0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
    lbl.textContent = spec.label;
    const countRow = document.createElement('div');
    countRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:2px;';
    const cnt = document.createElement('span');
    cnt.style.cssText = `font-size:19px;font-weight:800;font-variant-numeric:tabular-nums;line-height:1.15;color:${spec.color};`;
    cnt.textContent = '0';

    const dupBadge = document.createElement('span');
    dupBadge.style.cssText = 'display:inline-flex;align-items:center;gap:2px;padding:1px 5px;border-radius:999px;font-size:9.5px;font-weight:700;font-variant-numeric:tabular-nums;flex-shrink:0;background:rgba(30,41,59,0.8);color:#94a3b8;border:1px solid rgba(100,116,139,0.4);';
    const dupCnt = document.createElement('span');
    dupCnt.textContent = '0';
    dupBadge.append(
      makeStaticSvg('<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>'),
      dupCnt
    );
    countRow.append(cnt, dupBadge);
    meta.append(lbl, countRow);

    btn.append(createPlatformBrandIcon(spec.key), meta);
    btn.addEventListener('click', () => {
      platformFilter = platformFilter === spec.key ? 'all' : spec.key;
      currentPage = 1;
      render();
    });
    tileEls.set(spec.key, { btn, cnt, dupBadge, dupCnt });
    tilesGrid.appendChild(btn);
  });

  // One-click Copy Row (wired to Settings Copy Excel toggle)
  const copyRow = document.createElement('div');
  copyRow.className = 'ext-extra-excel-btn';
  copyRow.style.cssText = 'display:flex;gap:7px;flex-wrap:wrap;padding-top:4px;';
  const makeCopyBtn = (label, bg) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'spo-pill-btn';
    b.style.cssText = `flex:1 1 130px;padding:7px 11px;font-size:11.5px;border-radius:10px;background:${bg};`;
    b.textContent = label;
    return b;
  };
  const copyExcelBtn = makeCopyBtn('Copy Excel Sheet', 'linear-gradient(90deg,#6366f1,#8b5cf6)');
  const copyNamesBtn = makeCopyBtn('Copy Names', 'linear-gradient(90deg,#ec4899,#f43f5e)');
  const copyShortBtn = makeCopyBtn('Copy Short URLs', 'linear-gradient(90deg,#06b6d4,#2563eb)');
  const copyHandlesBtn = makeCopyBtn('Copy Handles', 'linear-gradient(90deg,#f59e0b,#f97316)');
  const copyOrigBtn = makeCopyBtn('Copy Original', '#334155');
  copyRow.append(copyExcelBtn, copyNamesBtn, copyShortBtn, copyHandlesBtn, copyOrigBtn);

  summaryCard.append(summaryHead, tilesGrid, copyRow);

  // 6. Toolbar + Excel Result Table
  const toolbar = document.createElement('div');
  toolbar.className = 'spo-dark-toolbar';
  toolbar.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;';

  const searchInput = document.createElement('input');
  searchInput.type = 'text';
  searchInput.placeholder = 'Search name, handle, short URL...';
  searchInput.className = 'spo-dark-select ext-extra-filter-bar';
  searchInput.style.cssText = 'flex:1 1 180px;min-width:160px;padding:6px 10px;';

  const exportGroup = document.createElement('div');
  exportGroup.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-left:auto;';

  const showAllBtn = document.createElement('button');
  showAllBtn.type = 'button';
  showAllBtn.className = 'spo-dark-select ext-extra-filter-bar';
  showAllBtn.style.cssText = 'display:none;color:#fda4af;cursor:pointer;font-weight:700;';
  showAllBtn.textContent = 'Show All';

  const exportExcelBtn = document.createElement('button');
  exportExcelBtn.type = 'button';
  exportExcelBtn.className = 'spo-pill-btn spo-pill-excel ext-extra-export-btn';
  exportExcelBtn.style.cssText = 'padding:6px 11px;font-size:11px;border-radius:9px;';
  exportExcelBtn.textContent = 'Export Excel';

  const exportCsvBtn = document.createElement('button');
  exportCsvBtn.type = 'button';
  exportCsvBtn.className = 'spo-pill-btn spo-pill-csv ext-extra-export-btn';
  exportCsvBtn.style.cssText = 'padding:6px 10px;font-size:11px;border-radius:9px;';
  exportCsvBtn.textContent = 'CSV';

  const exportJsonBtn = document.createElement('button');
  exportJsonBtn.type = 'button';
  exportJsonBtn.className = 'spo-dark-select ext-extra-export-btn';
  exportJsonBtn.style.cursor = 'pointer';
  exportJsonBtn.textContent = 'JSON';

  const exportTxtBtn = document.createElement('button');
  exportTxtBtn.type = 'button';
  exportTxtBtn.className = 'spo-dark-select ext-extra-export-btn';
  exportTxtBtn.style.cursor = 'pointer';
  exportTxtBtn.textContent = 'TXT';

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'spo-pill-btn ext-extra-save-btn';
  saveBtn.style.cssText = 'padding:6px 11px;font-size:11px;border-radius:9px;background:linear-gradient(90deg,#7c3aed,#db2777);';
  saveBtn.textContent = 'Save';

  exportGroup.append(showAllBtn, exportExcelBtn, exportCsvBtn, exportJsonBtn, exportTxtBtn, saveBtn);
  toolbar.append(searchInput, exportGroup);

  const tableWrap = document.createElement('div');
  tableWrap.className = 'spo-dark-table-wrap';
  const table = document.createElement('table');
  table.style.minWidth = '920px';
  const thead = document.createElement('thead');
  const headTr = document.createElement('tr');
  headTr.style.background = 'linear-gradient(90deg, #1d4ed8 0%, #7c3aed 55%, #db2777 100%)';
  [...PROFILE_EXCEL_HEADERS, 'Actions'].forEach((h) => {
    const th = document.createElement('th');
    th.textContent = h;
    th.style.cssText = 'color:#fff;font-weight:800;padding:9px 10px;white-space:nowrap;border-right:1px solid rgba(255,255,255,0.14);';
    headTr.appendChild(th);
  });
  thead.appendChild(headTr);
  const tbody = document.createElement('tbody');
  table.append(thead, tbody);
  tableWrap.appendChild(table);

  // Pagination Bar (50 rows per page; Copy/Export always uses all pages)
  const paginationBar = document.createElement('div');
  paginationBar.style.cssText = 'display:none;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:8px 12px;border-radius:12px;background:rgba(11,19,66,0.85);border:1px solid rgba(34,211,238,0.32);font-size:11.5px;';
  const pageInfo = document.createElement('span');
  pageInfo.style.cssText = 'font-family:monospace;color:#cbd5e1;font-variant-numeric:tabular-nums;';
  const pageBtns = document.createElement('div');
  pageBtns.style.cssText = 'display:inline-flex;align-items:center;gap:6px;';
  const prevPageBtn = document.createElement('button');
  prevPageBtn.type = 'button';
  prevPageBtn.textContent = 'Prev';
  prevPageBtn.style.cssText = 'padding:4px 10px;border-radius:8px;border:1px solid rgba(34,211,238,0.4);background:#060c26;color:#a5f3fc;font-weight:700;cursor:pointer;';
  const pageLabel = document.createElement('span');
  pageLabel.style.cssText = 'padding:0 6px;font-family:monospace;font-weight:800;color:#fff;font-variant-numeric:tabular-nums;';
  const nextPageBtn = document.createElement('button');
  nextPageBtn.type = 'button';
  nextPageBtn.textContent = 'Next';
  nextPageBtn.style.cssText = 'padding:4px 10px;border-radius:8px;border:1px solid rgba(34,211,238,0.4);background:#060c26;color:#a5f3fc;font-weight:700;cursor:pointer;';
  pageBtns.append(prevPageBtn, pageLabel, nextPageBtn);
  paginationBar.append(pageInfo, pageBtns);

  prevPageBtn.addEventListener('click', () => {
    if (currentPage > 1) {
      currentPage--;
      render();
    }
  });
  nextPageBtn.addEventListener('click', () => {
    const totalPages = Math.max(1, Math.ceil(getFiltered().length / PAGE_SIZE));
    if (currentPage < totalPages) {
      currentPage++;
      render();
    }
  });

  const footer = document.createElement('div');
  footer.className = 'spo-footer';
  footer.textContent = '© 2026 Bikash Ahammed. All Rights Reserved.';

  shell.append(hero, topRow, inputBox, runBtn, progressWrap, summaryCard, toolbar, tableWrap, paginationBar, footer);
  body.appendChild(shell);

  function getFiltered() {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (platformFilter !== 'all' && item.platform !== platformFilter) return false;
      if (!q) return true;
      if (item.isDuplicatePlaceholder) return false;
      return (
        item.name.toLowerCase().includes(q) ||
        item.handle.toLowerCase().includes(q) ||
        item.shortUrl.toLowerCase().includes(q) ||
        item.originalUrl.toLowerCase().includes(q) ||
        item.type.toLowerCase().includes(q) ||
        item.platform.toLowerCase().includes(q)
      );
    });
  }

  function render() {
    const counts = { Facebook: 0, LinkedIn: 0, 'X (Twitter)': 0, Instagram: 0, Website: 0 };
    let uniqueCount = 0;
    items.forEach((it) => {
      if (it.isDuplicatePlaceholder) return;
      uniqueCount++;
      counts[it.platform] = (counts[it.platform] || 0) + 1;
    });
    TILE_SPECS.forEach((spec) => {
      const ref = tileEls.get(spec.key);
      if (!ref) return;
      ref.cnt.textContent = String(counts[spec.key] || 0);
      const dCnt = duplicatesByPlatform[spec.key] || 0;
      ref.dupCnt.textContent = String(dCnt);
      ref.dupBadge.title = `${dCnt} duplicate(s) removed from ${spec.label}`;
      if (dCnt > 0) {
        ref.dupBadge.style.background = 'rgba(244,63,94,0.28)';
        ref.dupBadge.style.color = '#fecdd3';
        ref.dupBadge.style.borderColor = 'rgba(251,113,133,0.6)';
      } else {
        ref.dupBadge.style.background = 'rgba(30,41,59,0.8)';
        ref.dupBadge.style.color = '#94a3b8';
        ref.dupBadge.style.borderColor = 'rgba(100,116,139,0.4)';
      }
      ref.btn.classList.toggle('is-selected', platformFilter === spec.key);
    });

    const filtered = getFiltered();
    summaryMeta.textContent = `Unique: ${uniqueCount} · Total Lines: ${items.length}`;
    summaryDupText.textContent = `Dupes Removed: ${duplicatesRemoved}`;
    summaryDupBadge.title = `${duplicatesRemoved} duplicate row(s) removed and replaced with "-"`;
    if (duplicatesRemoved > 0) {
      summaryDupBadge.style.background = 'rgba(244,63,94,0.28)';
      summaryDupBadge.style.color = '#fecdd3';
      summaryDupBadge.style.borderColor = 'rgba(251,113,133,0.6)';
      summaryDupBadge.style.boxShadow = '0 0 12px rgba(244,63,94,0.35)';
    } else {
      summaryDupBadge.style.background = 'rgba(30,41,59,0.82)';
      summaryDupBadge.style.color = '#cbd5e1';
      summaryDupBadge.style.borderColor = 'rgba(100,116,139,0.45)';
      summaryDupBadge.style.boxShadow = 'none';
    }
    showAllBtn.style.display = platformFilter !== 'all' ? 'inline-flex' : 'none';
    showAllBtn.textContent = `Show All (${items.length})`;

    const hasRows = filtered.length > 0;
    [copyExcelBtn, copyNamesBtn, copyShortBtn, copyHandlesBtn, copyOrigBtn, exportExcelBtn, exportCsvBtn, exportJsonBtn, exportTxtBtn, saveBtn].forEach((b) => {
      b.disabled = !hasRows;
    });

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (currentPage > totalPages) currentPage = totalPages;
    const startIdx = (currentPage - 1) * PAGE_SIZE;
    const pageRows = filtered.slice(startIdx, startIdx + PAGE_SIZE);

    if (filtered.length > PAGE_SIZE) {
      paginationBar.style.display = 'flex';
      pageInfo.textContent = `Showing ${startIdx + 1}–${Math.min(startIdx + PAGE_SIZE, filtered.length)} of ${filtered.length} rows (Copy exports all pages)`;
      pageLabel.textContent = `Page ${currentPage} / ${totalPages}`;
      prevPageBtn.disabled = currentPage <= 1;
      prevPageBtn.style.opacity = currentPage <= 1 ? '0.4' : '1';
      nextPageBtn.disabled = currentPage >= totalPages;
      nextPageBtn.style.opacity = currentPage >= totalPages ? '0.4' : '1';
    } else {
      paginationBar.style.display = 'none';
    }

    tbody.textContent = '';
    if (!hasRows) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 10;
      td.style.cssText = 'text-align:center;padding:28px 14px;color:#94a3b8;';
      td.textContent =
        items.length === 0
          ? 'Paste URLs above and click "Extract Names & Short URLs" to generate the Excel-style result sheet.'
          : 'No rows match the current filter or search query.';
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    pageRows.forEach((item, idx) => {
      const rowNum = startIdx + idx + 1;
      if (item.isDuplicatePlaceholder) {
        const tr = document.createElement('tr');
        tr.style.cssText = 'background:rgba(136,19,55,0.18);color:#64748b;font-style:italic;';
        const tdIdx = document.createElement('td');
        tdIdx.style.cssText = 'text-align:center;font-family:monospace;color:rgba(253,164,175,0.8);padding:7px;';
        tdIdx.textContent = String(rowNum);
        tr.appendChild(tdIdx);
        for (let c = 0; c < 7; c++) {
          const td = document.createElement('td');
          td.style.cssText = 'text-align:center;padding:7px;color:#64748b;';
          td.textContent = '-';
          tr.appendChild(td);
        }
        const tdSt = document.createElement('td');
        tdSt.style.cssText = 'padding:7px 10px;white-space:nowrap;';
        const pill = document.createElement('span');
        pill.style.cssText = 'display:inline-flex;padding:2px 7px;border-radius:6px;font-size:10px;font-weight:700;background:rgba(244,63,94,0.18);color:#fda4af;border:1px solid rgba(251,113,133,0.4);font-style:normal;';
        pill.textContent = 'Duplicate Removed';
        tdSt.appendChild(pill);
        const tdA = document.createElement('td');
        tdA.style.cssText = 'text-align:center;padding:7px;color:#475569;';
        tdA.textContent = '-';
        tr.append(tdSt, tdA);
        tbody.appendChild(tr);
        return;
      }

      const tr = document.createElement('tr');
      tr.style.background = idx % 2 === 0 ? 'rgba(8,15,48,0.85)' : 'rgba(13,22,66,0.72)';

      const tdIdx = document.createElement('td');
      tdIdx.style.cssText = 'text-align:center;font-family:monospace;color:#94a3b8;padding:8px;';
      tdIdx.textContent = String(rowNum);

      const tdPlat = document.createElement('td');
      tdPlat.style.cssText = 'padding:8px 10px;white-space:nowrap;';
      const platPill = document.createElement('span');
      platPill.style.cssText = `display:inline-flex;padding:2px 8px;border-radius:999px;font-size:10.5px;font-weight:700;${getPlatformPillStyle(item.platform)}`;
      platPill.textContent = item.platform;
      tdPlat.appendChild(platPill);

      const tdType = document.createElement('td');
      tdType.style.cssText = 'padding:8px 10px;color:#e2e8f0;font-weight:600;white-space:nowrap;';
      tdType.textContent = item.type;

      const tdName = document.createElement('td');
      tdName.style.cssText = 'padding:8px 10px;color:#fde68a;font-weight:700;max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
      tdName.title = item.name;
      tdName.textContent = item.name;

      const tdHandle = document.createElement('td');
      tdHandle.style.cssText = 'padding:8px 10px;color:#a5f3fc;font-family:monospace;max-width:155px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
      tdHandle.title = item.handle;
      tdHandle.textContent = item.handle;

      const tdShort = document.createElement('td');
      tdShort.style.cssText = 'padding:8px 10px;max-width:210px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
      const shortA = document.createElement('a');
      shortA.href = isSafeHttpUrl(item.shortUrl) ? item.shortUrl : '#';
      shortA.target = '_blank';
      shortA.rel = 'noopener noreferrer';
      shortA.style.cssText = 'color:#7dd3fc;font-family:monospace;font-weight:600;text-decoration:none;';
      shortA.title = item.shortUrl;
      shortA.textContent = item.displayShortUrl;
      tdShort.appendChild(shortA);

      const tdOrig = document.createElement('td');
      tdOrig.style.cssText = 'padding:8px 10px;max-width:190px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
      const origA = document.createElement('a');
      origA.href = isSafeHttpUrl(item.originalUrl) ? item.originalUrl : '#';
      origA.target = '_blank';
      origA.rel = 'noopener noreferrer';
      origA.style.cssText = 'color:#94a3b8;font-family:monospace;font-size:11px;text-decoration:none;';
      origA.title = item.originalUrl;
      origA.textContent = item.originalUrl.replace(/^https?:\/\//i, '');
      tdOrig.appendChild(origA);

      const tdLastPost = document.createElement('td');
      tdLastPost.style.cssText = 'padding:8px 10px;text-align:center;font-family:monospace;font-size:11px;white-space:nowrap;';
      if (isProfileOrPageType(item.type) && item.lastPostDate) {
        const datePill = document.createElement('span');
        datePill.style.cssText = 'display:inline-flex;padding:2px 7px;border-radius:6px;font-size:10.5px;font-weight:700;background:rgba(245,158,11,0.2);color:#fde68a;border:1px solid rgba(251,191,36,0.45);';
        datePill.textContent = item.lastPostDate;
        tdLastPost.appendChild(datePill);
      } else {
        tdLastPost.style.color = '#64748b';
        tdLastPost.textContent = '—';
      }

      const tdStatus = document.createElement('td');
      tdStatus.style.cssText = 'padding:8px 10px;white-space:nowrap;';
      const stPill = document.createElement('span');
      stPill.style.cssText =
        item.nameSource === 'live'
          ? 'display:inline-flex;padding:2px 7px;border-radius:6px;font-size:10px;font-weight:700;background:rgba(16,185,129,0.22);color:#a7f3d0;border:1px solid rgba(52,211,153,0.45);'
          : item.status === 'Login Required'
            ? 'display:inline-flex;padding:2px 7px;border-radius:6px;font-size:10px;font-weight:700;background:rgba(245,158,11,0.22);color:#fde68a;border:1px solid rgba(251,191,36,0.48);'
            : 'display:inline-flex;padding:2px 7px;border-radius:6px;font-size:10px;font-weight:700;background:rgba(56,189,248,0.16);color:#bae6fd;border:1px solid rgba(56,189,248,0.35);';
      stPill.textContent = item.status;
      tdStatus.appendChild(stPill);

      const tdAct = document.createElement('td');
      tdAct.style.cssText = 'padding:6px 8px;white-space:nowrap;';
      const actWrap = document.createElement('div');
      actWrap.style.cssText = 'display:inline-flex;gap:5px;align-items:center;';

      const cNameBtn = document.createElement('button');
      cNameBtn.type = 'button';
      cNameBtn.style.cssText = 'padding:3px 7px;border-radius:6px;border:1px solid rgba(244,114,182,0.4);background:rgba(236,72,153,0.2);color:#fbcfe8;font-size:10px;font-weight:700;cursor:pointer;';
      cNameBtn.textContent = 'Name';
      cNameBtn.addEventListener('click', () => copyTextToClipboard(item.name, 'Name copied'));

      const cUrlBtn = document.createElement('button');
      cUrlBtn.type = 'button';
      cUrlBtn.style.cssText = 'padding:3px 7px;border-radius:6px;border:1px solid rgba(34,211,238,0.4);background:rgba(6,182,212,0.2);color:#a5f3fc;font-size:10px;font-weight:700;cursor:pointer;';
      cUrlBtn.textContent = 'URL';
      cUrlBtn.addEventListener('click', () => copyTextToClipboard(item.shortUrl, 'Short URL copied'));

      const openA = document.createElement('a');
      openA.href = isSafeHttpUrl(item.shortUrl) ? item.shortUrl : '#';
      openA.target = '_blank';
      openA.rel = 'noopener noreferrer';
      openA.style.cssText = 'padding:3px 6px;border-radius:6px;border:1px solid rgba(129,140,248,0.4);background:rgba(99,102,241,0.24);color:#e0e7ff;font-size:10px;font-weight:700;text-decoration:none;';
      openA.textContent = '↗';

      actWrap.append(cNameBtn, cUrlBtn, openA);
      tdAct.appendChild(actWrap);

      tr.append(tdIdx, tdPlat, tdType, tdName, tdHandle, tdShort, tdOrig, tdLastPost, tdStatus, tdAct);
      tbody.appendChild(tr);
    });
  }

  function closeAutoPickupModal() {
    document.querySelectorAll('.spo-autopickup-backdrop, .spo-autopickup-popover').forEach((el) => el.remove());
  }

  async function openAutoPickupModal() {
    closeAutoPickupModal();
    const backdrop = document.createElement('div');
    backdrop.className = 'spo-autopickup-backdrop';
    backdrop.addEventListener('click', closeAutoPickupModal);

    const modal = document.createElement('div');
    modal.className = 'spo-autopickup-popover';

    const head = document.createElement('div');
    head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;';
    const title = document.createElement('div');
    title.style.cssText = 'font-size:14px;font-weight:900;color:#fff;';
    title.textContent = 'Auto Pickup Open Tabs';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '✕';
    closeBtn.style.cssText = 'width:28px;height:28px;border-radius:8px;border:1px solid rgba(148,163,184,0.35);background:rgba(15,23,42,0.8);color:#e2e8f0;cursor:pointer;font-weight:800;';
    closeBtn.addEventListener('click', closeAutoPickupModal);
    head.append(title, closeBtn);

    const modeRow = document.createElement('label');
    modeRow.style.cssText = 'display:flex;align-items:center;gap:7px;font-size:11px;color:#cbd5e1;margin-bottom:10px;cursor:pointer;';
    const appendCb = document.createElement('input');
    appendCb.type = 'checkbox';
    appendCb.checked = Boolean(textarea.value.trim());
    appendCb.style.accentColor = '#22d3ee';
    modeRow.append(appendCb, document.createTextNode('Append to existing links (uncheck to replace)'));

    const bodyEl = document.createElement('div');
    bodyEl.style.cssText = 'display:flex;flex-direction:column;gap:8px;font-size:12px;color:#cbd5e1;';
    bodyEl.textContent = 'Detecting open browser tabs...';
    modal.append(head, modeRow, bodyEl);
    document.body.append(backdrop, modal);

    let tabs = [];
    try {
      const resp = await sendBgMessage({ action: 'LIST_OPEN_TABS', toolId: tool.id });
      tabs = Array.isArray(resp?.tabs) ? resp.tabs : [];
    } catch {
      tabs = [];
    }

    const seen = new Set();
    const socialUrls = [];
    const mapsUrls = [];
    const webUrls = [];
    const allUrls = [];
    for (const t of tabs) {
      const u = String(t?.url || '').trim();
      if (!isSafeHttpUrl(u) || seen.has(u)) continue;
      seen.add(u);
      allUrls.push(u);
      if (isSocialUrl(u)) socialUrls.push(u);
      else if (isMapsUrl(u)) mapsUrls.push(u);
      else webUrls.push(u);
    }

    const applyList = (list, label) => {
      if (!list.length) return;
      const prev = textarea.value.trim();
      const merged =
        appendCb.checked && prev
          ? Array.from(new Set([...prev.split(/\r?\n/).map((l) => l.trim()).filter(Boolean), ...list]))
          : Array.from(new Set(list));
      textarea.value = merged.join('\n');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      closeAutoPickupModal();
      setProgress(100, `Loaded ${list.length} ${label}`);
    };

    bodyEl.textContent = '';
    [
      { label: 'Social Profiles', list: socialUrls, hex: '#f472b6', bg: 'linear-gradient(135deg,#db2777,#7c3aed)' },
      { label: 'Websites', list: webUrls, hex: '#38bdf8', bg: 'linear-gradient(135deg,#2563eb,#06b6d4)' },
      { label: 'Google Maps', list: mapsUrls, hex: '#34d399', bg: 'linear-gradient(135deg,#059669,#10b981)' },
      { label: 'All URLs', list: allUrls, hex: '#c084fc', bg: 'linear-gradient(135deg,#7c3aed,#ec4899)' },
    ].forEach((grp) => {
      const box = document.createElement('div');
      box.style.cssText = `border-radius:12px;border:1px solid ${grp.hex}55;background:rgba(11,20,54,0.85);padding:10px;display:flex;align-items:center;justify-content:space-between;gap:8px;`;
      const lbl = document.createElement('div');
      lbl.style.cssText = `font-size:12px;font-weight:800;color:${grp.hex};`;
      lbl.textContent = `${grp.label} (${grp.list.length})`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.disabled = grp.list.length === 0;
      btn.textContent = `Load ${grp.label}`;
      btn.style.cssText = `padding:5px 11px;border-radius:8px;border:none;background:${grp.list.length ? grp.bg : 'rgba(51,65,85,0.65)'};color:#fff;font-size:11px;font-weight:800;cursor:${grp.list.length ? 'pointer' : 'not-allowed'};white-space:nowrap;`;
      btn.addEventListener('click', () => applyList(grp.list, `${grp.label} URL(s)`));
      box.append(lbl, btn);
      bodyEl.appendChild(box);
    });
  }

  // Events
  textarea.addEventListener('input', () => {
    const n = textarea.value.split(/\r?\n/).filter((l) => l.trim()).length;
    lineCounter.textContent = `${n} line(s)`;
  });

  sampleBtn.addEventListener('click', () => {
    textarea.value = SAMPLE_URLS;
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  });

  autoPickupBtn.addEventListener('click', openAutoPickupModal);

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const urls = extractUrlsFromBulkInput(text);
      if (!urls.length) {
        showToast('No URLs found in selected file.');
        return;
      }
      const prev = textarea.value.trim();
      const merged = prev ? Array.from(new Set([...prev.split(/\r?\n/), ...urls])) : urls;
      textarea.value = merged.join('\n');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      showToast(`Loaded ${urls.length} URL(s) from ${file.name}.`);
    } catch {
      showToast('Failed to read file.');
    } finally {
      fileInput.value = '';
    }
  });

  clearBtn.addEventListener('click', () => {
    textarea.value = '';
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    items = [];
    duplicatesRemoved = 0;
    duplicatesByPlatform = { Facebook: 0, LinkedIn: 0, 'X (Twitter)': 0, Instagram: 0, Website: 0 };
    platformFilter = 'all';
    searchQuery = '';
    searchInput.value = '';
    currentPage = 1;
    setProgress(0);
    render();
    showToast('Cleared input and results.');
  });

  runBtn.addEventListener('click', async () => {
    if (isBusy) return;
    await executeToolWithGuard(tool.id, async () => {
      const parsed = parseBulkProfileUrls(textarea.value, {
        deduplicate: true,
        keepDuplicatePlaceholders: true,
      });
      if (!parsed.items.length) {
        setProgress(0);
        showToast('Please paste at least one valid URL.');
        return;
      }
      items = parsed.items;
      duplicatesRemoved = parsed.duplicatesRemoved;
      duplicatesByPlatform = parsed.duplicatesByPlatform || { Facebook: 0, LinkedIn: 0, 'X (Twitter)': 0, Instagram: 0, Website: 0 };
      platformFilter = 'all';
      currentPage = 1;
      render();

      const dsCfg = getDataSaverConfig();
      const allowLive = liveCb.checked && !dsCfg.offlineFirstMode && dsCfg.profileShortUrlLiveFetch !== false;
      const targets = allowLive
        ? items.filter((it) => !it.isDuplicatePlaceholder && (it.needsLiveName || isProfileOrPageType(it.type)))
        : [];
      const uniqueCount = items.filter((it) => !it.isDuplicatePlaceholder).length;
      if (targets.length > 0) {
        isBusy = true;
        runBtn.disabled = true;
        runLabel.textContent = 'Fetching Names (Data Saver)...';
        setProgress(8, dsCfg.showKbUsageInTools !== false ? 'Data Saver mode: 1 light request per URL...' : 'Fetching profile names...');
        let verified = 0;
        let doneCount = 0;
        let totalBytes = 0;
        const concurrency = Math.max(1, Math.min(4, Number(dsCfg.maxParallelRequests) || 2));
        for (let i = 0; i < targets.length; i += concurrency) {
          const chunk = targets.slice(i, i + concurrency);
          await Promise.all(
            chunk.map(async (it) => {
              const meta = await fetchLiveMetaInExtension(it.originalUrl, it.platform, sendBgMessage);
              totalBytes += meta.bytesUsed || 0;
              if (meta.detectedType === 'Page' || meta.detectedType === 'Profile') {
                it.type = meta.detectedType;
              }
              if (meta.name) {
                it.name = meta.name;
                it.nameSource = 'live';
                it.status = 'Live Verified';
                it.fetchedAt = new Date().toISOString();
                verified++;
              } else if (meta.loginBlocked) {
                it.status = 'Login Required';
              }
              if (isProfileOrPageType(it.type) && meta.lastPostDate) {
                it.lastPostDate = meta.lastPostDate;
              }
              doneCount++;
            })
          );
          const kbUsed = Math.round(totalBytes / 1024);
          setProgress(
            Math.min(98, Math.max(10, Math.round((doneCount / targets.length) * 100))),
            dsCfg.showKbUsageInTools !== false
              ? `Data Saver: ${doneCount}/${targets.length} · ~${kbUsed} KB used`
              : `Checking: ${doneCount}/${targets.length}`
          );
          render();
          if (i + concurrency < targets.length) {
            await new Promise((r) => setTimeout(r, 80));
          }
        }
        isBusy = false;
        runBtn.disabled = false;
        runLabel.textContent = 'Extract Names & Short URLs';
        const kbFinal = Math.round(totalBytes / 1024);
        setProgress(100, dsCfg.showKbUsageInTools !== false ? `Complete · ~${kbFinal} KB used` : 'Complete');
        await recordToolExecution(tool.id, `Extracted ${uniqueCount} short URLs (${verified} live, ~${kbFinal} KB)`, duplicatesRemoved);
        showToast(
          dsCfg.showKbUsageInTools !== false
            ? `Extracted ${uniqueCount} link(s) (${verified} live, ~${kbFinal} KB used).`
            : `Extracted ${uniqueCount} link(s) (${verified} live).`
        );
      } else {
        setProgress(100, 'Complete · 0 KB used');
        await recordToolExecution(tool.id, `Extracted ${uniqueCount} short URLs (0 KB)`, duplicatesRemoved);
        showToast(`Extracted ${uniqueCount} link(s) (0 KB used).`);
      }
      tableWrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  });

  searchInput.addEventListener('input', () => {
    searchQuery = searchInput.value;
    currentPage = 1;
    render();
  });

  showAllBtn.addEventListener('click', () => {
    platformFilter = 'all';
    currentPage = 1;
    render();
  });

  copyExcelBtn.addEventListener('click', () => {
    const f = getFiltered();
    if (!f.length) return;
    copyTextToClipboard(buildProfileTsv(f), `Copied ${f.length} row(s) across all pages`);
  });
  copyNamesBtn.addEventListener('click', () => {
    const f = getFiltered();
    if (!f.length) return;
    copyTextToClipboard(f.map((i) => (i.isDuplicatePlaceholder ? '-' : i.name)).join('\n'), `Copied ${f.length} name(s) (all pages)`);
  });
  copyShortBtn.addEventListener('click', () => {
    const f = getFiltered();
    if (!f.length) return;
    copyTextToClipboard(f.map((i) => (i.isDuplicatePlaceholder ? '-' : i.shortUrl)).join('\n'), `Copied ${f.length} short URL(s) (all pages)`);
  });
  copyHandlesBtn.addEventListener('click', () => {
    const f = getFiltered();
    if (!f.length) return;
    copyTextToClipboard(f.map((i) => (i.isDuplicatePlaceholder ? '-' : i.handle)).join('\n'), `Copied ${f.length} handle(s) (all pages)`);
  });
  copyOrigBtn.addEventListener('click', () => {
    const f = getFiltered();
    if (!f.length) return;
    copyTextToClipboard(f.map((i) => (i.isDuplicatePlaceholder ? '-' : i.originalUrl)).join('\n'), `Copied ${f.length} original URL(s) (all pages)`);
  });

  exportExcelBtn.addEventListener('click', () => {
    const f = getFiltered();
    if (!f.length) return;
    exportToXlsxFile(
      `profile-names-short-urls-${Date.now()}.xlsx`,
      'Short URL Sheet',
      PROFILE_EXCEL_HEADERS,
      buildProfileExcelRows(f),
      { autoWidth: true, styledHeader: true, hyperlinkColumns: [5, 6] }
    );
    showToast(`Exported ${f.length} row(s) as Excel (.xlsx).`);
  });
  exportCsvBtn.addEventListener('click', () => {
    const f = getFiltered();
    if (!f.length) return;
    downloadFile(`profile-names-short-urls-${Date.now()}.csv`, buildProfileCsv(f, true), 'text/csv;charset=utf-8');
    showToast(`Exported ${f.length} row(s) as CSV.`);
  });
  exportJsonBtn.addEventListener('click', () => {
    const f = getFiltered();
    if (!f.length) return;
    downloadFile(`profile-names-short-urls-${Date.now()}.json`, JSON.stringify(f, null, 2), 'application/json');
    showToast(`Exported ${f.length} row(s) as JSON.`);
  });
  exportTxtBtn.addEventListener('click', () => {
    const f = getFiltered();
    if (!f.length) return;
    downloadFile(`profile-names-short-urls-${Date.now()}.txt`, buildProfileTxt(f), 'text/plain;charset=utf-8');
    showToast(`Exported ${f.length} row(s) as TXT.`);
  });
  saveBtn.addEventListener('click', async () => {
    const f = getFiltered().filter((i) => !i.isDuplicatePlaceholder);
    if (!f.length) return;
    await saveRecords(
      f.map((item) => ({
        title: `${item.name} (${item.platform} · ${item.type})`,
        url: item.shortUrl,
        sourceUrl: item.originalUrl,
        category: 'Link Research',
        tags: ['short-url', item.platform.toLowerCase().replace(/[^a-z0-9]+/g, '-'), item.type.toLowerCase()],
        verificationStatus: item.nameSource === 'live' ? 'verified' : 'unverified',
        toolId: tool.id,
      }))
    );
    showToast(`Saved ${f.length} item(s) to Workspace.`);
  });

  render();
}
