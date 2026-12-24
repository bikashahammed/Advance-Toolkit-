/**
 * Bikash Ultimate Research Toolkit - Social Profile Link Organizer UI (Chrome Extension)
 * Cosmic Midnight Design + Multi-page scanner, direct link organizer, dedupe, edit, and column/file export.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { parseCsvText, toExcelTsv } from '../tools/core-processors.js';
import { getEffectiveBatchSize, getEffectiveConcurrency } from '../tools/registry.js';
import {
  ALL_SOCIAL_PLATFORMS,
  detectSocialPlatformAndType,
  parseBulkSocialTargets,
  runSocialWebsiteScan,
  runBulkSocialWebsiteScan,
  buildSocialColumnarMatrix,
  deduplicateSocialProfiles,
  deriveWebsiteHost,
  exportSocialProfiles,
  importSocialProfilesFromText,
  isNotFoundSocialItem,
} from '../tools/social-scanner.js';
import { mountDualModeSwitcher } from './ai-mode-ui.js';

const TOP_FIVE_PLATFORMS = new Set([
  'Facebook',
  'YouTube',
  'LinkedIn',
  'X (Twitter)',
  'Instagram',
]);

const DIRECT_SOCIAL_HOSTS = new Set([
  'facebook.com', 'fb.com', 'fb.me',
  'linkedin.com', 'lnkd.in',
  'instagram.com', 'instagr.am',
  'youtube.com', 'youtu.be',
  'x.com', 'twitter.com',
  'tiktok.com',
  'pinterest.com', 'pinterest.co.uk', 'pinterest.ca', 'pin.it',
  'threads.net', 'threads.com',
  'bsky.app',
  'wa.me', 'whatsapp.com',
  't.me', 'telegram.me', 'telegram.org',
  'discord.gg', 'discord.com',
  'twitch.tv',
  'reddit.com',
  'snapchat.com',
  'behance.net',
  'dribbble.com',
  'linktr.ee',
  'open.spotify.com',
  'vimeo.com',
  'medium.com',
]);

function isDirectSocialInputUrl(rawLine) {
  const s = String(rawLine || '').trim();
  if (!s) return null;
  const candidate = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  try {
    const u = new URL(candidate);
    const host = u.hostname.toLowerCase().replace(/^(www\.|m\.|mobile\.|l\.|lm\.)/, '');
    if (!DIRECT_SOCIAL_HOSTS.has(host)) return null;
    const detected = detectSocialPlatformAndType(candidate);
    if (!detected) return null;
    return {
      id: `sp_dir_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      sourceWebsite: 'Direct Input',
      platform: detected.platform,
      profileUrl: detected.profileUrl,
      profileType: detected.profileType,
      sourcePageUrl: 'Direct Paste',
      sourceZone: 'User Input',
      verificationStatus: 'Organized (Direct Link)',
      dedupeKey: detected.dedupeKey,
      collectedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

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
  wrap.style.width = '36px';
  wrap.style.height = '36px';
  wrap.style.display = 'inline-flex';
  wrap.style.alignItems = 'center';
  wrap.style.justifyContent = 'center';
  wrap.style.flexShrink = '0';
  if (kind === 'Facebook') {
    wrap.style.borderRadius = '999px';
    wrap.style.background = '#1877F2';
    wrap.style.boxShadow = '0 4px 12px rgba(24,119,242,0.4)';
    wrap.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="white" aria-hidden="true"><path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.9.3-1.5 1.6-1.5h1.6V4.9c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.4-4 4.1V11H7.7v3h2.6v8h3.2z"/></svg>';
  } else if (kind === 'YouTube') {
    wrap.style.borderRadius = '11px';
    wrap.style.background = '#FF0000';
    wrap.style.boxShadow = '0 4px 12px rgba(255,0,0,0.4)';
    wrap.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="white" aria-hidden="true"><path d="M9.5 7.5v9l8-4.5-8-4.5z"/></svg>';
  } else if (kind === 'LinkedIn') {
    wrap.style.borderRadius = '11px';
    wrap.style.background = '#0A66C2';
    wrap.style.boxShadow = '0 4px 12px rgba(10,102,194,0.4)';
    wrap.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="white" aria-hidden="true"><path d="M6.9 8.5a1.8 1.8 0 1 1 0-3.6 1.8 1.8 0 0 1 0 3.6zM5.3 10h3.2v9H5.3v-9zm5.1 0h3v1.2h.1c.4-.8 1.5-1.6 3-1.6 3.2 0 3.8 2.1 3.8 4.8V19h-3.2v-4c0-1 0-2.2-1.4-2.2s-1.6 1.1-1.6 2.1V19h-3.2v-9z"/></svg>';
  } else if (kind === 'X (Twitter)') {
    wrap.style.borderRadius = '999px';
    wrap.style.background = '#090D16';
    wrap.style.border = '1px solid rgba(148,163,184,0.45)';
    wrap.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="white" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>';
  } else if (kind === 'Instagram') {
    wrap.style.borderRadius = '11px';
    wrap.style.background = 'linear-gradient(45deg, #F58529 0%, #DD2A7B 55%, #8134AF 100%)';
    wrap.style.boxShadow = '0 4px 12px rgba(221,42,123,0.45)';
    wrap.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="3.8"/><circle cx="17.2" cy="6.8" r="0.9" fill="white" stroke="none"/></svg>';
  } else {
    wrap.style.borderRadius = '999px';
    wrap.style.background = 'rgba(129, 140, 248, 0.9)';
    wrap.style.boxShadow = '0 4px 12px rgba(129,140,248,0.4)';
    wrap.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="white" aria-hidden="true"><circle cx="6.5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="17.5" cy="12" r="1.8"/></svg>';
  }
  return wrap;
}

export async function mountSocialOrganizerExtensionUI({
  body,
  tool,
  sendBgMessage,
  executeToolWithGuard,
  recordToolExecution,
  saveRecords,
  refreshData,
  showToast,
  copyTextToClipboard,
  downloadFile,
  getSettings,
}) {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      void chrome.storage.local.remove('bikash_social_scan_history_v1').catch(() => {});
    } else if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('bikash_social_scan_history_v1');
    }
  } catch {
    // ignore
  }

  let currentSession = {
    siteOrigin: '',
    domain: '',
    startUrl: '',
    status: 'idle',
    pagesScanned: 0,
    linksDiscovered: 0,
    duplicatesRemoved: 0,
    robotsFound: false,
    disallowedCount: 0,
    profiles: [],
    scanLogs: [],
    scannedAt: '',
  };

  let controlState = 'idle'; // 'idle' | 'scanning' | 'paused' | 'stopped'
  let editingId = null;
  let viewMode = 'website'; // 'website' | 'links'
  let showDetailedTable = false;
  const selectedExportPlatforms = new Set();

  const upsertActiveSession = async (sessionObj) => {
    const { unique, removed } = deduplicateSocialProfiles(sessionObj?.profiles || []);
    currentSession = {
      ...sessionObj,
      profiles: unique,
      duplicatesRemoved: (sessionObj?.duplicatesRemoved || 0) + removed,
    };
  };

  // --- Cosmic Midnight Shell ---
  const cosmicShell = document.createElement('div');
  cosmicShell.className = 'spo-cosmic-shell';

  // --- 1. Hero Header ---
  const heroHeader = document.createElement('div');
  heroHeader.className = 'spo-hero-header';

  const heroLeft = document.createElement('div');
  heroLeft.className = 'spo-hero-left';
  const chainLogo = makeStaticSvg(
    '<svg width="52" height="52" viewBox="0 0 64 64" fill="none" aria-hidden="true">' +
      '<defs>' +
      '<linearGradient id="extSpoBlue" x1="10" y1="54" x2="38" y2="26" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#38BDF8"/><stop offset="100%" stop-color="#2563EB"/></linearGradient>' +
      '<linearGradient id="extSpoGold" x1="26" y1="38" x2="54" y2="10" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#F97316"/><stop offset="100%" stop-color="#FACC15"/></linearGradient>' +
      '</defs>' +
      '<path d="M12 31L7 28M15 47L11 52M27 52L28 57" stroke="#38BDF8" stroke-width="2.4" stroke-linecap="round"/>' +
      '<path d="M36 11L35 6M48 15L53 11M52 29L58 30" stroke="#FACC15" stroke-width="2.4" stroke-linecap="round"/>' +
      '<rect x="33" y="10" width="19" height="28" rx="9.5" transform="rotate(45 33 10)" stroke="url(#extSpoGold)" stroke-width="6"/>' +
      '<rect x="24" y="21" width="19" height="28" rx="9.5" transform="rotate(45 24 21)" stroke="url(#extSpoBlue)" stroke-width="6"/>' +
      '</svg>'
  );

  const titleWrap = document.createElement('div');
  const titleEl = document.createElement('div');
  titleEl.className = 'spo-hero-title';
  const whitePart = document.createElement('span');
  whitePart.style.display = 'block';
  whitePart.textContent = 'Social Profile';
  const goldPart = document.createElement('span');
  goldPart.className = 'spo-hero-title-gold';
  goldPart.style.display = 'block';
  goldPart.textContent = 'Link Organizer';
  titleEl.append(whitePart, goldPart);

  const subEl = document.createElement('div');
  subEl.className = 'spo-hero-sub';
  subEl.textContent = 'Organize • Categorize • Export';
  titleWrap.append(titleEl, subEl);
  heroLeft.append(chainLogo, titleWrap);

  const proBadge = document.createElement('div');
  proBadge.className = 'spo-pro-badge';
  proBadge.append(
    makeStaticSvg('<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 16L3 5l5.5 5L12 4l3.5 6L21 5l-2 11H5zm14 3c0 .6-.4 1-1 1H6c-.6 0-1-.4-1-1v-1h14v1z"/></svg>'),
    document.createTextNode('Pro Tool')
  );
  heroHeader.append(heroLeft, proBadge);

  // --- 2. Glossy Mode Switcher Bar (Basic Mode / AI Mode) ---
  const modeBar = document.createElement('div');
  modeBar.className = 'spo-mode-bar';
  modeBar.setAttribute('role', 'tablist');

  const cosmicBasicBtn = document.createElement('button');
  cosmicBasicBtn.type = 'button';
  cosmicBasicBtn.className = 'spo-mode-btn is-basic-active';
  cosmicBasicBtn.append(
    makeStaticSvg('<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>'),
    document.createTextNode('Basic Mode')
  );

  const cosmicAiBtn = document.createElement('button');
  cosmicAiBtn.type = 'button';
  cosmicAiBtn.className = 'spo-mode-btn';
  cosmicAiBtn.append(
    makeStaticSvg('<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M15 2v2M15 20v2M2 15h2M2 9h2M20 15h2M20 9h2M9 2v2M9 20v2"/></svg>'),
    document.createTextNode('AI Mode')
  );
  modeBar.append(cosmicBasicBtn, cosmicAiBtn);

  const spoFooter = document.createElement('div');
  spoFooter.className = 'spo-footer';
  spoFooter.textContent = '🛡 Organize, deduplicate & export real social profile links • © Bikash Ahammed';

  const dualSwitcherHost = document.createElement('div');
  cosmicShell.append(heroHeader, modeBar, dualSwitcherHost, spoFooter);
  body.appendChild(cosmicShell);

  // --- 3. Basic Mode Content Container ---
  const basicHost = document.createElement('div');
  basicHost.style.display = 'flex';
  basicHost.style.flexDirection = 'column';
  basicHost.style.gap = '12px';

  // Top Action Row: Import JSON/CSV + Helpers + Clear Data
  const topActionRow = document.createElement('div');
  topActionRow.style.display = 'flex';
  topActionRow.style.justifyContent = 'space-between';
  topActionRow.style.alignItems = 'center';
  topActionRow.style.gap = '8px';
  topActionRow.style.flexWrap = 'wrap';

  const leftImportGroup = document.createElement('div');
  leftImportGroup.style.display = 'flex';
  leftImportGroup.style.alignItems = 'center';
  leftImportGroup.style.gap = '8px';
  leftImportGroup.style.flexWrap = 'wrap';

  const importLabel = document.createElement('label');
  importLabel.className = 'spo-pill-btn spo-pill-import';
  importLabel.append(
    makeStaticSvg('<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>'),
    document.createTextNode('Import JSON/CSV')
  );
  const importInput = document.createElement('input');
  importInput.type = 'file';
  importInput.accept = '.json,.csv,.txt';
  importInput.style.display = 'none';
  importLabel.appendChild(importInput);

  const tabPicker = document.createElement('select');
  tabPicker.className = 'spo-dark-select';
  tabPicker.style.maxWidth = '185px';
  tabPicker.style.borderRadius = '999px';
  const tabPlaceholder = document.createElement('option');
  tabPlaceholder.value = '';
  tabPlaceholder.textContent = 'Pick open tab...';
  tabPicker.appendChild(tabPlaceholder);
  sendBgMessage({ action: 'LIST_OPEN_TABS', toolId: tool.id })
    .then((resp) => {
      for (const t of resp?.tabs || []) {
        const opt = document.createElement('option');
        opt.value = t.url;
        opt.textContent = `${t.title.slice(0, 32)} — ${t.url}`;
        tabPicker.appendChild(opt);
      }
    })
    .catch(() => {
      // outside extension context
    });

  const loadSampleBulkBtn = document.createElement('button');
  loadSampleBulkBtn.type = 'button';
  loadSampleBulkBtn.style.padding = '4px 10px';
  loadSampleBulkBtn.style.borderRadius = '8px';
  loadSampleBulkBtn.style.border = '1px solid rgba(34,211,238,0.35)';
  loadSampleBulkBtn.style.background = '#070d2c';
  loadSampleBulkBtn.style.color = '#67e8f9';
  loadSampleBulkBtn.style.fontSize = '11px';
  loadSampleBulkBtn.style.fontWeight = '600';
  loadSampleBulkBtn.style.cursor = 'pointer';
  loadSampleBulkBtn.textContent = 'Load Sample';

  leftImportGroup.append(importLabel);

  const clearDataBtn = document.createElement('button');
  clearDataBtn.type = 'button';
  clearDataBtn.className = 'spo-pill-btn spo-pill-clear';
  clearDataBtn.append(
    makeStaticSvg('<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>'),
    document.createTextNode('Clear Data')
  );

  topActionRow.append(leftImportGroup, clearDataBtn);

  // --- 4. Dark Midnight Link Input Box ---
  const inputBox = document.createElement('div');
  inputBox.className = 'spo-input-box';

  const inputPromptRow = document.createElement('div');
  inputPromptRow.style.display = 'flex';
  inputPromptRow.style.alignItems = 'center';
  inputPromptRow.style.gap = '8px';
  inputPromptRow.style.fontSize = '13px';
  inputPromptRow.style.fontWeight = '700';
  inputPromptRow.style.color = '#ffffff';
  inputPromptRow.append(
    makeStaticSvg('<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#67e8f9" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>'),
    document.createTextNode('Paste Social Profile Links Here...')
  );

  const bulkTextarea = document.createElement('textarea');
  bulkTextarea.className = 'spo-textarea';
  bulkTextarea.rows = 4;
  bulkTextarea.placeholder = 'e.g. https://www.facebook.com/username\nhttps://www.gaf.com\nstripe.com\nOpenAI';

  tabPicker.addEventListener('change', () => {
    if (!tabPicker.value) return;
    const prev = bulkTextarea.value.trim();
    bulkTextarea.value = prev ? `${prev}\n${tabPicker.value}` : tabPicker.value;
    tabPicker.value = '';
  });

  loadSampleBulkBtn.addEventListener('click', () => {
    bulkTextarea.value = 'https://www.gaf.com\nhttps://stripe.com\nhttps://openai.com';
  });

  // Compact Crawl Options Strip inside Input Card (Max Pages directly Unlimited)
  const configRow = document.createElement('div');
  configRow.style.display = 'flex';
  configRow.style.justifyContent = 'space-between';
  configRow.style.alignItems = 'center';
  configRow.style.gap = '10px';
  configRow.style.flexWrap = 'wrap';
  configRow.style.paddingTop = '8px';
  configRow.style.borderTop = '1px solid rgba(96,165,250,0.16)';
  configRow.style.fontSize = '11px';
  configRow.style.color = '#cbd5e1';

  const configLeft = document.createElement('div');
  configLeft.style.display = 'flex';
  configLeft.style.alignItems = 'center';
  configLeft.style.gap = '12px';
  configLeft.style.flexWrap = 'wrap';

  const depthLbl = document.createElement('label');
  depthLbl.style.display = 'inline-flex';
  depthLbl.style.alignItems = 'center';
  depthLbl.style.gap = '6px';
  depthLbl.textContent = 'Depth:';
  const depthSelect = document.createElement('select');
  depthSelect.className = 'spo-dark-select';
  [
    ['0', '0 — Homepage Only'],
    ['1', '1 — Homepage + Key Pages'],
    ['2', '2 — Deep Crawl (2 Hops)'],
  ].forEach(([val, lbl]) => {
    const o = document.createElement('option');
    o.value = val;
    o.textContent = lbl;
    if (val === '1') o.selected = true;
    depthSelect.appendChild(o);
  });
  depthLbl.appendChild(depthSelect);

  const redirectCbLbl = document.createElement('label');
  redirectCbLbl.style.display = 'inline-flex';
  redirectCbLbl.style.alignItems = 'center';
  redirectCbLbl.style.gap = '5px';
  redirectCbLbl.style.cursor = 'pointer';
  const redirectCb = document.createElement('input');
  redirectCb.type = 'checkbox';
  redirectCb.checked = true;
  redirectCbLbl.append(redirectCb, document.createTextNode('Resolve Redirects'));

  const robotsCbLbl = document.createElement('label');
  robotsCbLbl.style.display = 'inline-flex';
  robotsCbLbl.style.alignItems = 'center';
  robotsCbLbl.style.gap = '5px';
  robotsCbLbl.style.cursor = 'pointer';
  const robotsCb = document.createElement('input');
  robotsCb.type = 'checkbox';
  robotsCb.checked = true;
  robotsCbLbl.append(robotsCb, document.createTextNode('Respect robots.txt'));

  configLeft.append(depthLbl, redirectCbLbl, robotsCbLbl);

  function classifyPickupUrl(rawUrl) {
    const s = String(rawUrl || '').trim();
    if (!s || !/^https?:\/\//i.test(s)) return null;
    if (/^https?:\/\/(www\.)?(google\.[a-z.]+\/maps|maps\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(s)) {
      return 'maps';
    }
    return 'website';
  }

  function closeAutoPickupModal() {
    document.querySelectorAll('.spo-autopickup-backdrop, .spo-autopickup-popover').forEach((el) => el.remove());
  }

  function applyPickupUrls(urls, appendMode, label) {
    if (!urls.length) return;
    const prev = bulkTextarea.value.trim();
    const merged = appendMode && prev
      ? Array.from(new Set([...prev.split(/\r?\n/).map((l) => l.trim()).filter(Boolean), ...urls]))
      : Array.from(new Set(urls));
    bulkTextarea.value = merged.join('\n');
    bulkTextarea.dispatchEvent(new Event('input', { bubbles: true }));
    closeAutoPickupModal();
    if (typeof statusLine !== 'undefined' && statusLine) {
      statusLine.textContent = `Loaded ${urls.length} ${label}.`;
    }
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
    title.style.cssText = 'font-size:14px;font-weight:900;color:#fff;display:flex;align-items:center;gap:7px;';
    title.append(
      makeStaticSvg('<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#22d3ee" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v4"/><path d="m16.2 7.8 2.9-2.9"/><path d="M18 12h4"/><path d="m16.2 16.2 2.9 2.9"/><path d="M12 18v4"/><path d="m4.9 19.1 2.9-2.9"/><path d="M2 12h4"/><path d="m4.9 4.9 2.9 2.9"/></svg>'),
      document.createTextNode('Auto Pickup Open Tabs')
    );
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
    appendCb.checked = Boolean(bulkTextarea.value.trim());
    appendCb.style.accentColor = '#22d3ee';
    modeRow.append(appendCb, document.createTextNode('Append to existing links (uncheck to replace)'));

    const body = document.createElement('div');
    body.style.cssText = 'display:flex;flex-direction:column;gap:8px;font-size:12px;color:#cbd5e1;';
    body.textContent = 'Detecting open browser tabs...';

    modal.append(head, modeRow, body);
    document.body.append(backdrop, modal);

    let tabs = [];
    try {
      const resp = await sendBgMessage({ action: 'LIST_OPEN_TABS', toolId: tool.id });
      tabs = Array.isArray(resp?.tabs) ? resp.tabs : [];
    } catch {
      tabs = [];
    }

    const seen = new Set();
    const mapsUrls = [];
    const webUrls = [];
    const allUrls = [];
    for (const t of tabs) {
      const u = String(t?.url || '').trim();
      const kind = classifyPickupUrl(u);
      if (!kind || seen.has(u)) continue;
      seen.add(u);
      allUrls.push(u);
      if (kind === 'maps') mapsUrls.push(u);
      else webUrls.push(u);
    }

    body.innerHTML = '';

    const makeGroup = (label, list, accentHex, btnBg) => {
      const box = document.createElement('div');
      box.style.cssText = `border-radius:12px;border:1px solid ${accentHex}55;background:rgba(11,20,54,0.85);padding:10px;display:flex;flex-direction:column;gap:7px;`;
      const top = document.createElement('div');
      top.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;';
      const lbl = document.createElement('div');
      lbl.style.cssText = `font-size:12px;font-weight:800;color:${accentHex};`;
      lbl.textContent = `${label} (${list.length})`;
      const loadBtn = document.createElement('button');
      loadBtn.type = 'button';
      loadBtn.disabled = list.length === 0;
      loadBtn.textContent = `Load ${label}`;
      loadBtn.style.cssText = `padding:5px 11px;border-radius:8px;border:none;background:${list.length ? btnBg : 'rgba(51,65,85,0.65)'};color:#fff;font-size:11px;font-weight:800;cursor:${list.length ? 'pointer' : 'not-allowed'};white-space:nowrap;`;
      loadBtn.addEventListener('click', () => applyPickupUrls(list, appendCb.checked, `${label} URL${list.length === 1 ? '' : 's'}`));
      top.append(lbl, loadBtn);
      box.appendChild(top);

      if (list.length > 0) {
        const listEl = document.createElement('div');
        listEl.style.cssText = 'max-height:92px;overflow:auto;display:flex;flex-direction:column;gap:3px;font-size:10.5px;color:#cbd5e1;font-family:monospace;';
        list.slice(0, 12).forEach((u) => {
          const item = document.createElement('div');
          item.style.cssText = 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:2px 6px;border-radius:5px;background:rgba(5,10,30,0.65);';
          item.textContent = u;
          item.title = u;
          listEl.appendChild(item);
        });
        if (list.length > 12) {
          const more = document.createElement('div');
          more.style.cssText = 'font-size:10px;color:#94a3b8;padding:1px 6px;';
          more.textContent = `+ ${list.length - 12} more URLs`;
          listEl.appendChild(more);
        }
        box.appendChild(listEl);
      } else {
        const empty = document.createElement('div');
        empty.style.cssText = 'font-size:10.5px;color:#94a3b8;';
        empty.textContent = 'No open tabs detected in this group.';
        box.appendChild(empty);
      }
      return box;
    };

    body.append(
      makeGroup('Google Maps', mapsUrls, '#34d399', 'linear-gradient(135deg,#059669,#10b981)'),
      makeGroup('Websites', webUrls, '#38bdf8', 'linear-gradient(135deg,#2563eb,#06b6d4)'),
      makeGroup('All URLs', allUrls, '#c084fc', 'linear-gradient(135deg,#7c3aed,#ec4899)')
    );
  }

  const autoPickupBtn = document.createElement('button');
  autoPickupBtn.type = 'button';
  autoPickupBtn.style.cssText = 'display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:8px;border:1px solid rgba(52,211,153,0.55);background:linear-gradient(135deg,rgba(16,185,129,0.22),rgba(6,182,212,0.22));color:#a7f3d0;font-size:11px;font-weight:800;cursor:pointer;white-space:nowrap;';
  autoPickupBtn.append(
    makeStaticSvg('<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v4"/><path d="M12 18v4"/><path d="M4.93 4.93l2.83 2.83"/><path d="M16.24 16.24l2.83 2.83"/><path d="M2 12h4"/><path d="M18 12h4"/><path d="M4.93 19.07l2.83-2.83"/><path d="M16.24 7.76l2.83-2.83"/></svg>'),
    document.createTextNode('Auto Pickup')
  );
  autoPickupBtn.addEventListener('click', openAutoPickupModal);

  const configRight = document.createElement('div');
  configRight.style.display = 'flex';
  configRight.style.alignItems = 'center';
  configRight.style.gap = '6px';
  configRight.style.flexWrap = 'wrap';
  tabPicker.style.maxWidth = '150px';
  tabPicker.style.borderRadius = '8px';
  configRight.append(loadSampleBulkBtn, autoPickupBtn, tabPicker);

  configRow.append(configLeft, configRight);
  inputBox.append(inputPromptRow, bulkTextarea, configRow);

  // --- 5. Full-Width Run Organizer CTA ---
  const runOrganizerBtn = document.createElement('button');
  runOrganizerBtn.type = 'button';
  runOrganizerBtn.className = 'spo-run-cta';
  const runIcon = makeStaticSvg('<svg width="18" height="18" viewBox="0 0 24 24" fill="white" aria-hidden="true"><polygon points="6 3 20 12 6 21 6 3"/></svg>');
  const runLabel = document.createElement('span');
  runLabel.textContent = 'Run Organizer';
  runOrganizerBtn.append(runIcon, runLabel);

  // Compact Live Controls Strip (Status + Pause/Resume/Stop/Scan Again)
  const liveControlsRow = document.createElement('div');
  liveControlsRow.style.display = 'none';
  liveControlsRow.style.justifyContent = 'space-between';
  liveControlsRow.style.alignItems = 'center';
  liveControlsRow.style.gap = '8px';
  liveControlsRow.style.flexWrap = 'wrap';
  liveControlsRow.style.fontSize = '12px';

  const statusText = document.createElement('span');
  statusText.style.fontWeight = '600';
  statusText.style.color = '#a5f3fc';
  statusText.textContent = 'Paste social profile URLs or website URLs and click Run Organizer.';

  const liveBtnsGroup = document.createElement('div');
  liveBtnsGroup.style.display = 'flex';
  liveBtnsGroup.style.gap = '6px';
  liveBtnsGroup.style.flexWrap = 'wrap';

  const pauseBtn = document.createElement('button');
  pauseBtn.type = 'button';
  pauseBtn.className = 'btn btn-warning';
  pauseBtn.style.padding = '4px 10px';
  pauseBtn.style.fontSize = '11px';
  pauseBtn.textContent = 'Pause';
  pauseBtn.disabled = true;

  const resumeBtn = document.createElement('button');
  resumeBtn.type = 'button';
  resumeBtn.className = 'btn btn-success';
  resumeBtn.style.padding = '4px 10px';
  resumeBtn.style.fontSize = '11px';
  resumeBtn.textContent = 'Resume';
  resumeBtn.disabled = true;

  const stopBtn = document.createElement('button');
  stopBtn.type = 'button';
  stopBtn.className = 'btn btn-danger';
  stopBtn.style.padding = '4px 10px';
  stopBtn.style.fontSize = '11px';
  stopBtn.textContent = 'Stop';
  stopBtn.disabled = true;

  const scanAgainBtn = document.createElement('button');
  scanAgainBtn.type = 'button';
  scanAgainBtn.className = 'spo-dark-select';
  scanAgainBtn.style.cursor = 'pointer';
  scanAgainBtn.textContent = 'Scan Again';

  liveBtnsGroup.append(pauseBtn, resumeBtn, stopBtn, scanAgainBtn);
  liveControlsRow.append(statusText, liveBtnsGroup);

  // --- 6. Organized Results Summary Card ---
  const summaryCard = document.createElement('div');
  summaryCard.className = 'spo-results-card';

  const summaryHead = document.createElement('div');
  summaryHead.style.display = 'flex';
  summaryHead.style.justifyContent = 'space-between';
  summaryHead.style.alignItems = 'center';
  summaryHead.style.gap = '8px';
  summaryHead.style.flexWrap = 'wrap';

  const summaryTitleRow = document.createElement('div');
  summaryTitleRow.style.display = 'flex';
  summaryTitleRow.style.alignItems = 'center';
  summaryTitleRow.style.gap = '9px';
  summaryTitleRow.append(
    makeStaticSvg('<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="13" width="4" height="8" rx="1.2" fill="#FACC15"/><rect x="10" y="9" width="4" height="12" rx="1.2" fill="#4ADE80"/><rect x="17" y="4" width="4" height="17" rx="1.2" fill="#38BDF8"/></svg>'),
    (() => {
      const s = document.createElement('span');
      s.style.fontSize = '15.5px';
      s.style.fontWeight = '800';
      s.style.color = '#ffffff';
      s.textContent = 'Organized Results';
      return s;
    })()
  );

  const summaryHeadRight = document.createElement('div');
  summaryHeadRight.style.display = 'flex';
  summaryHeadRight.style.alignItems = 'center';
  summaryHeadRight.style.gap = '10px';
  summaryHeadRight.style.flexWrap = 'wrap';

  const metricsSpan = document.createElement('span');
  metricsSpan.style.fontSize = '11px';
  metricsSpan.style.color = '#94a3b8';
  metricsSpan.style.fontFamily = 'ui-monospace, monospace';
  metricsSpan.style.fontVariantNumeric = 'tabular-nums';
  metricsSpan.textContent = 'Pages: 0 (Unlimited) · 0%';

  const viewResultsBtn = document.createElement('button');
  viewResultsBtn.type = 'button';
  viewResultsBtn.className = 'spo-pill-btn spo-pill-view';
  viewResultsBtn.textContent = 'View Results ›';

  summaryHeadRight.append(metricsSpan, viewResultsBtn);
  summaryHead.append(summaryTitleRow, summaryHeadRight);

  const progressTrack = document.createElement('div');
  progressTrack.style.width = '100%';
  progressTrack.style.height = '5px';
  progressTrack.style.borderRadius = '999px';
  progressTrack.style.background = '#0d1945';
  progressTrack.style.overflow = 'hidden';
  progressTrack.style.display = 'none';
  const progressFill = document.createElement('div');
  progressFill.style.height = '100%';
  progressFill.style.width = '0%';
  progressFill.style.background = 'linear-gradient(90deg, #22d3ee, #8b5cf6, #ec4899)';
  progressFill.style.transition = 'width 200ms ease';
  progressTrack.appendChild(progressFill);

  // 6 Platform Tiles Grid
  const platformGrid = document.createElement('div');
  platformGrid.className = 'spo-platform-grid';

  const TILE_SPECS = [
    { key: 'Facebook', label: 'Facebook', countColor: '#38bdf8' },
    { key: 'YouTube', label: 'YouTube', countColor: '#fb7185' },
    { key: 'LinkedIn', label: 'LinkedIn', countColor: '#38bdf8' },
    { key: 'X (Twitter)', label: 'X (Twitter)', countColor: '#ffffff' },
    { key: 'Instagram', label: 'Instagram', countColor: '#e879f9' },
    { key: 'Others', label: 'Others', countColor: '#a5b4fc' },
  ];

  const tileDomMap = new Map();
  TILE_SPECS.forEach((spec) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'spo-platform-tile';

    const icon = createPlatformBrandIcon(spec.key);
    const meta = document.createElement('div');
    meta.style.minWidth = '0';

    const lbl = document.createElement('div');
    lbl.style.fontSize = '11.5px';
    lbl.style.fontWeight = '600';
    lbl.style.color = '#e2e8f0';
    lbl.textContent = spec.label;

    const cnt = document.createElement('div');
    cnt.style.fontSize = '20px';
    cnt.style.fontWeight = '800';
    cnt.style.fontVariantNumeric = 'tabular-nums';
    cnt.style.lineHeight = '1.15';
    cnt.style.color = spec.countColor;
    cnt.textContent = '0';

    meta.append(lbl, cnt);
    btn.append(icon, meta);
    btn.addEventListener('click', () => {
      platformFilter.value = platformFilter.value === spec.key ? 'all' : spec.key;
      showDetailedTable = true;
      renderTable();
      detailedSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    tileDomMap.set(spec.key, { btn, cnt });
    platformGrid.appendChild(btn);
  });

  // Bottom 3 Vibrant Action Buttons (Copy All | Export CSV | Export Excel)
  const bottom3Row = document.createElement('div');
  bottom3Row.className = 'spo-bottom-actions-3';

  const copyAllBtn = document.createElement('button');
  copyAllBtn.type = 'button';
  copyAllBtn.className = 'spo-pill-btn spo-pill-copy';
  copyAllBtn.append(
    makeStaticSvg('<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>'),
    (() => {
      const s = document.createElement('span');
      s.textContent = 'Copy All (0)';
      return s;
    })()
  );

  const exportCsvBtn = document.createElement('button');
  exportCsvBtn.type = 'button';
  exportCsvBtn.className = 'spo-pill-btn spo-pill-csv ext-extra-export-btn';
  exportCsvBtn.append(
    makeStaticSvg('<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>'),
    document.createTextNode('Export CSV')
  );

  const exportExcelBtn = document.createElement('button');
  exportExcelBtn.type = 'button';
  exportExcelBtn.className = 'spo-pill-btn spo-pill-excel ext-extra-export-btn';
  exportExcelBtn.append(
    makeStaticSvg('<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/></svg>'),
    document.createTextNode('Export Excel')
  );

  bottom3Row.append(copyAllBtn, exportCsvBtn, exportExcelBtn);
  summaryCard.append(summaryHead, progressTrack, platformGrid, bottom3Row);

  // --- 7. Expandable Detailed Toolbar & Results Table ---
  const detailedSection = document.createElement('div');
  detailedSection.style.display = 'none';
  detailedSection.style.flexDirection = 'column';
  detailedSection.style.gap = '10px';

  const resultsToolbarCard = document.createElement('div');
  resultsToolbarCard.className = 'spo-dark-toolbar';

  const filterTopRow = document.createElement('div');
  filterTopRow.style.display = 'flex';
  filterTopRow.style.gap = '8px';
  filterTopRow.style.flexWrap = 'wrap';
  filterTopRow.style.alignItems = 'center';
  filterTopRow.style.justifyContent = 'space-between';

  const filterPillsBar = document.createElement('div');
  filterPillsBar.style.display = 'flex';
  filterPillsBar.style.gap = '6px';
  filterPillsBar.style.flexWrap = 'wrap';
  filterPillsBar.style.alignItems = 'center';

  const platformFilter = document.createElement('select');
  platformFilter.style.display = 'none';
  const allOpt = document.createElement('option');
  allOpt.value = 'all';
  allOpt.textContent = 'All Platforms';
  platformFilter.appendChild(allOpt);
  ALL_SOCIAL_PLATFORMS.forEach((p) => {
    const o = document.createElement('option');
    o.value = p;
    o.textContent = p;
    platformFilter.appendChild(o);
  });
  const othersOpt = document.createElement('option');
  othersOpt.value = 'Others';
  othersOpt.textContent = 'Others';
  platformFilter.appendChild(othersOpt);

  const viewRightGroup = document.createElement('div');
  viewRightGroup.style.display = 'flex';
  viewRightGroup.style.gap = '8px';
  viewRightGroup.style.flexWrap = 'wrap';
  viewRightGroup.style.alignItems = 'center';

  const filterCountBadge = document.createElement('span');
  filterCountBadge.style.fontSize = '11.5px';
  filterCountBadge.style.color = '#cbd5e1';
  filterCountBadge.style.fontWeight = '600';
  filterCountBadge.style.fontVariantNumeric = 'tabular-nums';
  filterCountBadge.textContent = '0 Website(s) · 0 Link(s)';

  const viewToggleWrap = document.createElement('div');
  viewToggleWrap.style.display = 'inline-flex';
  viewToggleWrap.style.gap = '2px';
  viewToggleWrap.style.padding = '2px';
  viewToggleWrap.style.borderRadius = '8px';
  viewToggleWrap.style.border = '1px solid rgba(96,165,250,0.3)';
  viewToggleWrap.style.background = '#060c26';

  const viewWebsiteBtn = document.createElement('button');
  viewWebsiteBtn.type = 'button';
  viewWebsiteBtn.textContent = 'By Website (0)';
  viewWebsiteBtn.addEventListener('click', () => {
    viewMode = 'website';
    renderTable();
  });

  const viewLinksBtn = document.createElement('button');
  viewLinksBtn.type = 'button';
  viewLinksBtn.textContent = 'All Links (0)';
  viewLinksBtn.addEventListener('click', () => {
    viewMode = 'links';
    renderTable();
  });
  viewToggleWrap.append(viewWebsiteBtn, viewLinksBtn);

  const clearFilterBtn = document.createElement('button');
  clearFilterBtn.type = 'button';
  clearFilterBtn.className = 'spo-dark-select';
  clearFilterBtn.style.color = '#fda4af';
  clearFilterBtn.style.cursor = 'pointer';
  clearFilterBtn.textContent = 'Clear Filter';

  viewRightGroup.append(filterCountBadge, viewToggleWrap, clearFilterBtn);
  filterTopRow.append(platformFilter, filterPillsBar, viewRightGroup);

  const exportButtonsRow = document.createElement('div');
  exportButtonsRow.style.display = 'flex';
  exportButtonsRow.style.gap = '8px';
  exportButtonsRow.style.flexWrap = 'wrap';
  exportButtonsRow.style.alignItems = 'center';
  exportButtonsRow.style.paddingTop = '6px';
  exportButtonsRow.style.borderTop = '1px solid rgba(96,165,250,0.16)';

  const copyExcelBtn = document.createElement('button');
  copyExcelBtn.type = 'button';
  copyExcelBtn.className = 'spo-pill-btn ext-extra-excel-btn';
  copyExcelBtn.style.borderRadius = '8px';
  copyExcelBtn.style.padding = '5px 11px';
  copyExcelBtn.style.fontSize = '11.5px';
  copyExcelBtn.style.background = 'linear-gradient(90deg, #6366f1 0%, #7c3aed 100%)';
  copyExcelBtn.textContent = 'Copy Columns (Excel)';

  const exportScopeSelect = document.createElement('select');
  exportScopeSelect.className = 'spo-dark-select';
  exportScopeSelect.style.width = '200px';
  [
    ['filtered', 'Export: Current Filtered View'],
    ['all', 'Export: All Results'],
    ['selected-platforms', 'Export: Selected Platforms Only'],
  ].forEach(([v, l]) => {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = l;
    exportScopeSelect.appendChild(o);
  });

  const exportTxtBtn = document.createElement('button');
  exportTxtBtn.type = 'button';
  exportTxtBtn.className = 'spo-dark-select ext-extra-export-btn';
  exportTxtBtn.style.cursor = 'pointer';
  exportTxtBtn.textContent = 'TXT';

  const saveWorkspaceBtn = document.createElement('button');
  saveWorkspaceBtn.type = 'button';
  saveWorkspaceBtn.className = 'spo-pill-btn ext-extra-save-btn';
  saveWorkspaceBtn.style.borderRadius = '8px';
  saveWorkspaceBtn.style.padding = '5px 12px';
  saveWorkspaceBtn.style.fontSize = '11.5px';
  saveWorkspaceBtn.style.background = '#059669';
  saveWorkspaceBtn.style.marginLeft = 'auto';
  saveWorkspaceBtn.textContent = 'Save to Workspace';

  exportButtonsRow.append(copyExcelBtn, exportScopeSelect, exportTxtBtn, saveWorkspaceBtn);

  const platformSelectPills = document.createElement('div');
  platformSelectPills.style.display = 'none';
  platformSelectPills.style.gap = '6px';
  platformSelectPills.style.flexWrap = 'wrap';
  platformSelectPills.style.alignItems = 'center';
  platformSelectPills.style.fontSize = '11.5px';

  const logDetails = document.createElement('details');
  logDetails.style.fontSize = '11px';
  logDetails.style.color = '#94a3b8';
  const logSummary = document.createElement('summary');
  logSummary.style.cursor = 'pointer';
  logSummary.textContent = 'Scanned Pages Log (0)';
  const logList = document.createElement('div');
  logList.style.maxHeight = '105px';
  logList.style.overflowY = 'auto';
  logList.style.marginTop = '5px';
  logList.style.fontFamily = 'ui-monospace, monospace';
  logDetails.append(logSummary, logList);

  resultsToolbarCard.append(filterTopRow, exportButtonsRow, platformSelectPills, logDetails);

  const tableWrap = document.createElement('div');
  tableWrap.className = 'spo-dark-table-wrap';
  const table = document.createElement('table');
  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  thead.appendChild(headRow);
  const tbody = document.createElement('tbody');
  table.append(thead, tbody);
  tableWrap.appendChild(table);

  detailedSection.append(resultsToolbarCard, tableWrap);

  basicHost.append(topActionRow, inputBox, runOrganizerBtn, liveControlsRow, summaryCard, detailedSection);

  // Mount dual mode switcher inside dualSwitcherHost with hidden default bar and proxy buttons
  const switcherHandle = await mountDualModeSwitcher({
    host: dualSwitcherHost,
    toolId: tool.id,
    basicContainer: basicHost,
    getSettings,
    getInitialInput: () => bulkTextarea.value.trim(),
    executeToolWithGuard,
    recordToolExecution,
    saveRecords,
    refreshData,
    showToast,
    copyTextToClipboard,
    downloadFile,
    hideDefaultBar: true,
  });

  if (switcherHandle && typeof switcherHandle.isAiEnabled === 'function') {
    const syncModeBar = () => {
      const enabled = switcherHandle.isAiEnabled();
      modeBar.style.display = enabled ? 'grid' : 'none';
      const isAi = switcherHandle.aiColBtn?.getAttribute('aria-selected') === 'true';
      cosmicBasicBtn.classList.toggle('is-basic-active', !isAi);
      cosmicAiBtn.classList.toggle('is-ai-active', isAi);
    };
    syncModeBar();
    cosmicBasicBtn.addEventListener('click', () => {
      switcherHandle.openBasic();
      syncModeBar();
    });
    cosmicAiBtn.addEventListener('click', () => {
      switcherHandle.openAi();
      syncModeBar();
    });
  } else {
    modeBar.style.display = 'none';
  }

  // --- Helpers & Rendering ---
  function matchesPlatformKey(itemOrPlat, targetKey) {
    if (!targetKey || targetKey === 'all') return true;
    if (typeof itemOrPlat === 'object' && itemOrPlat !== null) {
      if (targetKey === 'Not Found') return isNotFoundSocialItem(itemOrPlat);
      if (isNotFoundSocialItem(itemOrPlat)) return false;
      itemOrPlat = itemOrPlat.platform;
    } else if (targetKey === 'Not Found') {
      return itemOrPlat === 'Not Found';
    }
    if (targetKey === 'Others') {
      return !TOP_FIVE_PLATFORMS.has(itemOrPlat) && !/^(?:twitter|x)$/i.test(String(itemOrPlat || ''));
    }
    if (itemOrPlat === targetKey) return true;
    if (/^(?:x\s*\(\s*twitter\s*\)|twitter)$/i.test(targetKey)) {
      return /^(?:x\s*\(\s*twitter\s*\)|twitter|x)$/i.test(String(itemOrPlat || ''));
    }
    return false;
  }

  function formatPlatformLabel(plat) {
    if (/^x\s*\(\s*twitter\s*\)$/i.test(plat)) return 'X (Twitter)';
    return plat;
  }

  function ensurePlatformOption(plat) {
    if (!plat) return;
    if (!Array.from(platformFilter.options).some((o) => o.value === plat)) {
      const o = document.createElement('option');
      o.value = plat;
      o.textContent = formatPlatformLabel(plat);
      platformFilter.appendChild(o);
    }
  }

  function getFilteredProfiles() {
    const pFilter = platformFilter.value;
    return (currentSession.profiles || []).filter((r) => {
      if (pFilter !== 'all' && !matchesPlatformKey(r, pFilter)) return false;
      return true;
    });
  }

  function getExportTargets() {
    const scope = exportScopeSelect.value;
    const all = currentSession.profiles || [];
    if (scope === 'all') return all;
    if (scope === 'selected-platforms') {
      if (!selectedExportPlatforms.size) return all;
      return all.filter((r) => selectedExportPlatforms.has(r.platform));
    }
    return getFilteredProfiles();
  }

  const filterPillBtnMap = new Map();
  let filterAllBtnRef = null;
  let filterNotFoundBtnRef = null;
  let lastFilterPlatSig = '';
  let lastExportPlatSig = '';
  const exportCheckMap = new Map();

  function styleFilterPillBtn(btn, active, variant) {
    btn.style.padding = '5px 10px';
    btn.style.borderRadius = '8px';
    btn.style.fontSize = '11px';
    btn.style.fontWeight = '600';
    btn.style.cursor = 'pointer';
    if (active) {
      btn.style.background = variant === 'nf' ? '#e11d48' : '#22d3ee';
      btn.style.color = variant === 'nf' ? '#ffffff' : '#081133';
      btn.style.border = variant === 'nf' ? '1px solid #fb7185' : '1px solid #67e8f9';
    } else {
      btn.style.background = variant === 'nf' ? 'rgba(136,19,55,0.45)' : '#0b1642';
      btn.style.color = variant === 'nf' ? '#fda4af' : '#e2e8f0';
      btn.style.border = variant === 'nf' ? '1px solid rgba(251,113,133,0.4)' : '1px solid rgba(96,165,250,0.28)';
    }
  }

  function styleViewToggleBtn(btn, active) {
    btn.style.padding = '4px 10px';
    btn.style.borderRadius = '6px';
    btn.style.fontSize = '11px';
    btn.style.fontWeight = '600';
    btn.style.border = 'none';
    btn.style.cursor = 'pointer';
    btn.style.background = active ? '#2563eb' : 'transparent';
    btn.style.color = active ? '#ffffff' : '#cbd5e1';
  }

  function renderPlatformSelectionPills() {
    const all = currentSession.profiles || [];
    const realAll = all.filter((p) => !isNotFoundSocialItem(p));
    const nfCount = all.length - realAll.length;

    const tileCounts = {
      Facebook: 0,
      YouTube: 0,
      LinkedIn: 0,
      'X (Twitter)': 0,
      Instagram: 0,
      Others: 0,
    };
    const counts = new Map();
    const presentPlatforms = [];
    for (const p of realAll) {
      if (p.platform === 'Facebook') tileCounts.Facebook++;
      else if (p.platform === 'YouTube') tileCounts.YouTube++;
      else if (p.platform === 'LinkedIn') tileCounts.LinkedIn++;
      else if (/^(?:x\s*\(\s*twitter\s*\)|twitter|x)$/i.test(p.platform || '')) tileCounts['X (Twitter)']++;
      else if (p.platform === 'Instagram') tileCounts.Instagram++;
      else tileCounts.Others++;

      if (!p.platform) continue;
      if (!counts.has(p.platform)) {
        counts.set(p.platform, 0);
        presentPlatforms.push(p.platform);
      }
      counts.set(p.platform, counts.get(p.platform) + 1);
    }

    const activePlat = platformFilter.value;
    tileDomMap.forEach(({ btn, cnt }, key) => {
      cnt.textContent = String(tileCounts[key] || 0);
      btn.classList.toggle('is-selected', activePlat === key);
    });

    const displayPlatforms = presentPlatforms.length ? presentPlatforms : ALL_SOCIAL_PLATFORMS.slice(0, 6);
    displayPlatforms.forEach(ensurePlatformOption);
    if (nfCount > 0) ensurePlatformOption('Not Found');
    const platSig = `${displayPlatforms.join('||')}::nf:${nfCount > 0 ? 1 : 0}`;

    if (platSig !== lastFilterPlatSig || !filterAllBtnRef) {
      lastFilterPlatSig = platSig;
      filterPillsBar.innerHTML = '';
      filterPillBtnMap.clear();

      filterAllBtnRef = document.createElement('button');
      filterAllBtnRef.type = 'button';
      filterAllBtnRef.addEventListener('click', () => {
        platformFilter.value = 'all';
        renderTable();
      });
      filterPillsBar.appendChild(filterAllBtnRef);

      displayPlatforms.forEach((plat) => {
        const pb = document.createElement('button');
        pb.type = 'button';
        pb.addEventListener('click', () => {
          platformFilter.value = platformFilter.value === plat ? 'all' : plat;
          renderTable();
        });
        filterPillBtnMap.set(plat, pb);
        filterPillsBar.appendChild(pb);
      });

      filterNotFoundBtnRef = null;
      if (nfCount > 0) {
        filterNotFoundBtnRef = document.createElement('button');
        filterNotFoundBtnRef.type = 'button';
        filterNotFoundBtnRef.addEventListener('click', () => {
          platformFilter.value = platformFilter.value === 'Not Found' ? 'all' : 'Not Found';
          renderTable();
        });
        filterPillsBar.appendChild(filterNotFoundBtnRef);
      }
    }

    if (filterAllBtnRef) {
      styleFilterPillBtn(filterAllBtnRef, activePlat === 'all', 'default');
      filterAllBtnRef.textContent = `All Platforms (${realAll.length})`;
    }
    filterPillBtnMap.forEach((pb, plat) => {
      const cnt = counts.get(plat) || 0;
      const isAct = matchesPlatformKey(plat, activePlat) && activePlat !== 'all' && activePlat !== 'Not Found' && activePlat !== 'Others';
      styleFilterPillBtn(pb, isAct, 'default');
      pb.textContent = `${formatPlatformLabel(plat)} (${cnt})`;
    });
    if (filterNotFoundBtnRef) {
      styleFilterPillBtn(filterNotFoundBtnRef, activePlat === 'Not Found', 'nf');
      filterNotFoundBtnRef.textContent = `Not Found (${nfCount})`;
    }

    const filteredNow = getFilteredProfiles();
    const filteredRealCount = filteredNow.filter((p) => !isNotFoundSocialItem(p) && /^https?:\/\//i.test(p.profileUrl)).length;
    const filteredMatrix = buildSocialColumnarMatrix(filteredNow);
    const totalSites = new Set(all.map((p) => deriveWebsiteHost(p).toLowerCase())).size;

    const copySpan = copyAllBtn.querySelector('span:last-child');
    if (copySpan) copySpan.textContent = `Copy All (${filteredRealCount})`;

    viewWebsiteBtn.textContent = `By Website (${filteredMatrix.rows.length})`;
    viewLinksBtn.textContent = `All Links (${filteredNow.length})`;
    styleViewToggleBtn(viewWebsiteBtn, viewMode === 'website');
    styleViewToggleBtn(viewLinksBtn, viewMode === 'links');

    viewResultsBtn.textContent = showDetailedTable
      ? viewMode === 'website'
        ? 'Switch: All Links ›'
        : 'Switch: By Website ›'
      : 'View Results ›';

    filterCountBadge.textContent =
      viewMode === 'website'
        ? `${filteredMatrix.rows.length} / ${totalSites} Website(s) · ${filteredRealCount} Link(s)`
        : `Showing ${filteredNow.length} / ${all.length} Link(s)`;
    const hasFilter = activePlat !== 'all';
    clearFilterBtn.style.display = hasFilter ? 'inline-flex' : 'none';
    saveWorkspaceBtn.style.display = filteredRealCount > 0 ? 'inline-flex' : 'none';

    const expSig = presentPlatforms.join('||');
    platformSelectPills.style.display = presentPlatforms.length ? 'flex' : 'none';
    if (expSig !== lastExportPlatSig || !platformSelectPills.childNodes.length) {
      lastExportPlatSig = expSig;
      platformSelectPills.innerHTML = '';
      exportCheckMap.clear();
      if (presentPlatforms.length) {
        const lbl = document.createElement('span');
        lbl.style.color = '#94a3b8';
        lbl.style.fontWeight = '600';
        lbl.textContent = 'Select Platforms:';
        platformSelectPills.appendChild(lbl);

        presentPlatforms.forEach((plat) => {
          const chipLabel = document.createElement('label');
          chipLabel.style.display = 'inline-flex';
          chipLabel.style.alignItems = 'center';
          chipLabel.style.gap = '4px';
          chipLabel.style.padding = '2px 8px';
          chipLabel.style.borderRadius = '6px';
          chipLabel.style.border = '1px solid rgba(96,165,250,0.28)';
          chipLabel.style.background = '#0b1642';
          chipLabel.style.color = '#e2e8f0';
          chipLabel.style.cursor = 'pointer';

          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.checked = selectedExportPlatforms.has(plat);
          cb.addEventListener('change', () => {
            if (cb.checked) selectedExportPlatforms.add(plat);
            else selectedExportPlatforms.delete(plat);
          });
          const textNode = document.createTextNode('');
          chipLabel.append(cb, textNode);
          exportCheckMap.set(plat, { cb, textNode });
          platformSelectPills.appendChild(chipLabel);
        });
      }
    }
    exportCheckMap.forEach(({ cb, textNode }, plat) => {
      cb.checked = selectedExportPlatforms.has(plat);
      textNode.textContent = `${formatPlatformLabel(plat)} (${counts.get(plat) || 0})`;
    });
  }

  function renderProgressMetrics(prog) {
    const pages = prog ? prog.pagesScanned : (currentSession.pagesScanned || 0);
    const sessionProfiles = currentSession.profiles || [];
    const realCount = sessionProfiles.filter((p) => !isNotFoundSocialItem(p)).length;
    const nfCount = sessionProfiles.length - realCount;

    const pct =
      controlState === 'idle' && currentSession.status === 'completed'
        ? 100
        : controlState === 'scanning' || pages > 0
        ? 55
        : 0;

    metricsSpan.textContent = `Pages: ${pages} (Unlimited) · ${pct}%${nfCount > 0 ? ` · Not Found: ${nfCount}` : ''}`;
    progressTrack.style.display = pct > 0 ? 'block' : 'none';
    progressFill.style.width = `${pct}%`;

    const hasActivity = controlState !== 'idle' || sessionProfiles.length > 0;
    liveControlsRow.style.display = hasActivity ? 'flex' : 'none';

    const logs = prog ? prog.scanLogs : (currentSession.scanLogs || []);
    logSummary.textContent = `Scanned Pages Log (${logs.length})`;
    logList.innerHTML = '';
    logs.slice(-30).forEach((entry) => {
      const div = document.createElement('div');
      div.textContent = `[${entry.status}] ${entry.url} (+${entry.found} social)`;
      logList.appendChild(div);
    });
  }

  function renderTable() {
    detailedSection.style.display = showDetailedTable ? 'flex' : 'none';
    renderPlatformSelectionPills();
    renderProgressMetrics(null);

    if (!showDetailedTable) return;

    const filtered = getFilteredProfiles();
    headRow.innerHTML = '';
    tbody.innerHTML = '';

    if (viewMode === 'website') {
      const matrix = buildSocialColumnarMatrix(filtered);
      ['#', ...matrix.headers, 'Status'].forEach((h) => {
        const th = document.createElement('th');
        th.textContent = h;
        th.style.whiteSpace = 'nowrap';
        headRow.appendChild(th);
      });

      if (!matrix.rows.length) {
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.colSpan = matrix.headers.length + 2;
        td.style.textAlign = 'center';
        td.style.color = '#94a3b8';
        td.style.padding = '22px';
        td.textContent = (currentSession.profiles || []).length
          ? 'No websites match your active filter.'
          : 'No social links organized yet. Paste links or websites above and click Run Organizer.';
        tr.appendChild(td);
        tbody.appendChild(tr);
        return;
      }

      matrix.rows.forEach((row, rowIdx) => {
        const tr = document.createElement('tr');
        const tdIdx = document.createElement('td');
        tdIdx.textContent = String(rowIdx + 1);
        tdIdx.style.fontFamily = 'ui-monospace, monospace';
        tdIdx.style.color = '#94a3b8';
        tr.appendChild(tdIdx);

        const siteName = row[0] || 'Target';
        const tdSite = document.createElement('td');
        tdSite.textContent = siteName;
        tdSite.style.fontFamily = 'ui-monospace, monospace';
        tdSite.style.fontWeight = '700';
        tdSite.style.color = '#ffffff';
        tdSite.style.whiteSpace = 'nowrap';
        tr.appendChild(tdSite);

        const platformCells = row.slice(1);
        const isRowNotFound = platformCells.every((c) => !c || c === 'Not Found');
        let foundUrlsCount = 0;

        platformCells.forEach((cellVal) => {
          const td = document.createElement('td');
          td.style.maxWidth = '230px';
          td.style.fontFamily = 'ui-monospace, monospace';
          td.style.fontSize = '12px';

          if (!cellVal || cellVal === 'Not Found') {
            const sp = document.createElement('span');
            if (isRowNotFound) {
              sp.textContent = 'Not Found';
              sp.style.color = '#fb7185';
              sp.style.fontWeight = '600';
            } else {
              sp.textContent = '—';
              sp.style.color = '#64748b';
            }
            td.appendChild(sp);
          } else {
            const urls = cellVal.split(' | ').filter(Boolean);
            foundUrlsCount += urls.length;
            const wrap = document.createElement('div');
            wrap.style.display = 'flex';
            wrap.style.flexDirection = 'column';
            wrap.style.gap = '3px';
            urls.forEach((u) => {
              const a = document.createElement('a');
              a.href = u;
              a.target = '_blank';
              a.rel = 'noopener noreferrer';
              a.textContent = u;
              a.title = u;
              a.style.color = '#67e8f9';
              a.style.overflow = 'hidden';
              a.style.textOverflow = 'ellipsis';
              a.style.whiteSpace = 'nowrap';
              a.style.display = 'block';
              wrap.appendChild(a);
            });
            td.appendChild(wrap);
          }
          tr.appendChild(td);
        });

        const tdStatus = document.createElement('td');
        tdStatus.style.whiteSpace = 'nowrap';
        const stBadge = document.createElement('span');
        stBadge.style.padding = '2px 8px';
        stBadge.style.borderRadius = '6px';
        stBadge.style.fontSize = '11px';
        stBadge.style.fontWeight = '700';
        if (isRowNotFound) {
          stBadge.textContent = 'Not Found';
          stBadge.style.color = '#fda4af';
          stBadge.style.background = 'rgba(244, 63, 94, 0.2)';
        } else {
          stBadge.textContent = `${foundUrlsCount} Found`;
          stBadge.style.color = '#6ee7b7';
          stBadge.style.background = 'rgba(16, 185, 129, 0.2)';
        }
        tdStatus.appendChild(stBadge);
        tr.appendChild(tdStatus);
        tbody.appendChild(tr);
      });
      return;
    }

    ['Website', 'Platform Name', 'Profile URL', 'Profile Type', 'Source Page URL', 'Verification Status', 'Actions'].forEach((h) => {
      const th = document.createElement('th');
      th.textContent = h;
      headRow.appendChild(th);
    });

    if (!filtered.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 7;
      td.style.textAlign = 'center';
      td.style.color = '#94a3b8';
      td.style.padding = '22px';
      td.textContent = (currentSession.profiles || []).length
        ? 'No profiles match your active filter.'
        : 'No social links organized yet. Paste links or websites above and click Run Organizer.';
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    filtered.forEach((item) => {
      const tr = document.createElement('tr');

      if (editingId === item.id) {
        const tdSiteEdit = document.createElement('td');
        tdSiteEdit.textContent = deriveWebsiteHost(item);
        tdSiteEdit.style.fontFamily = 'ui-monospace, monospace';

        const tdPlat = document.createElement('td');
        const platIn = document.createElement('input');
        platIn.className = 'spo-dark-select';
        platIn.value = item.platform;
        tdPlat.appendChild(platIn);

        const tdUrl = document.createElement('td');
        const urlIn = document.createElement('input');
        urlIn.className = 'spo-dark-select';
        urlIn.value = item.profileUrl;
        tdUrl.appendChild(urlIn);

        const tdType = document.createElement('td');
        const typeIn = document.createElement('input');
        typeIn.className = 'spo-dark-select';
        typeIn.value = item.profileType;
        tdType.appendChild(typeIn);

        const tdSrc = document.createElement('td');
        tdSrc.textContent = item.sourcePageUrl;
        tdSrc.style.maxWidth = '180px';
        tdSrc.style.overflow = 'hidden';
        tdSrc.style.textOverflow = 'ellipsis';
        tdSrc.style.whiteSpace = 'nowrap';

        const tdVer = document.createElement('td');
        const verIn = document.createElement('input');
        verIn.className = 'spo-dark-select';
        verIn.value = item.verificationStatus;
        tdVer.appendChild(verIn);

        const tdAct = document.createElement('td');
        tdAct.style.display = 'flex';
        tdAct.style.gap = '4px';
        const saveEditBtn = document.createElement('button');
        saveEditBtn.className = 'btn btn-success';
        saveEditBtn.type = 'button';
        saveEditBtn.textContent = 'Save';
        saveEditBtn.addEventListener('click', async () => {
          item.platform = platIn.value.trim() || item.platform;
          item.profileUrl = urlIn.value.trim() || item.profileUrl;
          item.profileType = typeIn.value.trim() || item.profileType;
          item.verificationStatus = verIn.value.trim() || item.verificationStatus;
          editingId = null;
          await upsertActiveSession(currentSession);
          renderTable();
          showToast('Updated profile entry.');
        });
        const cancelEditBtn = document.createElement('button');
        cancelEditBtn.className = 'spo-dark-select';
        cancelEditBtn.type = 'button';
        cancelEditBtn.textContent = 'Cancel';
        cancelEditBtn.addEventListener('click', () => {
          editingId = null;
          renderTable();
        });
        tdAct.append(saveEditBtn, cancelEditBtn);
        tr.append(tdSiteEdit, tdPlat, tdUrl, tdType, tdSrc, tdVer, tdAct);
        tbody.appendChild(tr);
        return;
      }

      const tdSite = document.createElement('td');
      tdSite.textContent = deriveWebsiteHost(item);
      tdSite.style.maxWidth = '150px';
      tdSite.style.overflow = 'hidden';
      tdSite.style.textOverflow = 'ellipsis';
      tdSite.style.whiteSpace = 'nowrap';
      tdSite.style.fontFamily = 'ui-monospace, monospace';

      const isNf = isNotFoundSocialItem(item);

      const tdPlat = document.createElement('td');
      const badge = document.createElement('span');
      badge.style.padding = '2px 8px';
      badge.style.borderRadius = '6px';
      badge.style.fontSize = '11px';
      badge.style.fontWeight = '700';
      if (isNf) {
        badge.style.color = '#fda4af';
        badge.style.background = 'rgba(244, 63, 94, 0.2)';
      } else {
        badge.style.color = '#bae6fd';
        badge.style.background = 'rgba(59, 130, 246, 0.25)';
      }
      badge.textContent = isNf ? 'Not Found' : item.platform;
      tdPlat.appendChild(badge);

      const tdUrl = document.createElement('td');
      tdUrl.style.maxWidth = '270px';
      tdUrl.style.overflow = 'hidden';
      tdUrl.style.textOverflow = 'ellipsis';
      tdUrl.style.whiteSpace = 'nowrap';
      if (isNf) {
        const nfSpan = document.createElement('span');
        nfSpan.textContent = 'Not Found';
        nfSpan.style.color = '#fb7185';
        nfSpan.style.fontWeight = '600';
        tdUrl.appendChild(nfSpan);
      } else {
        const link = document.createElement('a');
        link.href = item.profileUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = item.profileUrl;
        link.style.color = '#67e8f9';
        link.style.fontFamily = 'ui-monospace, monospace';
        tdUrl.appendChild(link);
      }

      const tdType = document.createElement('td');
      tdType.textContent = isNf ? '—' : (item.profileType || 'Profile');

      const tdSrc = document.createElement('td');
      tdSrc.style.maxWidth = '210px';
      tdSrc.style.overflow = 'hidden';
      tdSrc.style.textOverflow = 'ellipsis';
      tdSrc.style.whiteSpace = 'nowrap';
      if (/^https?:\/\//i.test(item.sourcePageUrl)) {
        const srcLink = document.createElement('a');
        srcLink.href = item.sourcePageUrl;
        srcLink.target = '_blank';
        srcLink.rel = 'noopener noreferrer';
        srcLink.textContent = item.sourcePageUrl;
        srcLink.style.color = '#94a3b8';
        tdSrc.appendChild(srcLink);
      } else {
        tdSrc.textContent = item.sourcePageUrl || '—';
        tdSrc.style.color = '#94a3b8';
      }

      const tdVer = document.createElement('td');
      tdVer.textContent = item.verificationStatus;
      tdVer.style.color = isNf ? '#fb7185' : '#6ee7b7';
      tdVer.style.fontWeight = '600';

      const tdAct = document.createElement('td');
      tdAct.style.display = 'flex';
      tdAct.style.gap = '6px';
      const editBtn = document.createElement('button');
      editBtn.className = 'spo-dark-select';
      editBtn.type = 'button';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => {
        editingId = item.id;
        renderTable();
      });
      const delBtn = document.createElement('button');
      delBtn.className = 'spo-dark-select';
      delBtn.style.color = '#fda4af';
      delBtn.type = 'button';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', async () => {
        currentSession.profiles = currentSession.profiles.filter((p) => p.id !== item.id);
        await upsertActiveSession(currentSession);
        renderTable();
      });
      tdAct.append(editBtn, delBtn);

      tr.append(tdSite, tdPlat, tdUrl, tdType, tdSrc, tdVer, tdAct);
      tbody.appendChild(tr);
    });
  }

  function syncScanButtons() {
    const running = controlState === 'scanning';
    const paused = controlState === 'paused';
    runOrganizerBtn.disabled = running || paused;
    runLabel.textContent = running ? 'Scanning & Organizing...' : 'Run Organizer';
    scanAgainBtn.disabled = running || paused;
    pauseBtn.disabled = !running;
    resumeBtn.disabled = !paused;
    stopBtn.disabled = !running && !paused;
  }

  async function startScan() {
    try {
      await executeToolWithGuard(tool.id, async () => {
        const sNow = (typeof getSettings === 'function' ? getSettings() : null) || {};
        const effConc = getEffectiveConcurrency(sNow, tool.id);
        const effBatchCap = getEffectiveBatchSize(sNow, tool.id);
        const autoDedupe = sNow?.automation?.autoRemoveDuplicates !== false;
        const shouldAutoSave = Boolean(sNow?.automation?.autoSaveResults || sNow?.general?.autoSaveResults);

        const rawLines = String(bulkTextarea.value || '')
          .split(/[\r\n,;]+/)
          .map((s) => s.trim())
          .filter(Boolean);

        const directSocialProfiles = [];
        const remainingLines = [];
        for (const line of rawLines) {
          const direct = isDirectSocialInputUrl(line);
          if (direct) directSocialProfiles.push(direct);
          else remainingLines.push(line);
        }

        const { targets, blockedPrivateInputs } = parseBulkSocialTargets(remainingLines.join('\n'), Infinity);
        if (!targets.length && !directSocialProfiles.length) {
          throw new Error(
            blockedPrivateInputs[0]?.error || 'Please paste valid social profile links, website URLs, or company names.'
          );
        }

        showDetailedTable = true;

        if (!targets.length && directSocialProfiles.length > 0) {
          const { unique, removed } = deduplicateSocialProfiles(directSocialProfiles);
          const directSession = {
            siteOrigin: 'Direct Input',
            domain: 'direct-social-links',
            startUrl: 'Direct Input',
            status: 'completed',
            pagesScanned: 1,
            linksDiscovered: directSocialProfiles.length,
            duplicatesRemoved: removed,
            robotsFound: false,
            disallowedCount: 0,
            profiles: unique,
            scanLogs: [{ url: 'Direct Input', status: '200 OK', found: unique.length }],
            scannedAt: new Date().toISOString(),
          };
          controlState = 'idle';
          syncScanButtons();
          await upsertActiveSession(directSession);
          renderTable();
          statusText.textContent = `Organized ${unique.length} unique social profile(s) (${removed} duplicates removed).`;
          if (shouldAutoSave && unique.length && saveRecords) {
            await saveRecords(
              unique.slice(0, effBatchCap).map((p) => ({
                title: `${p.platform} (${deriveWebsiteHost(p)})`,
                url: p.profileUrl,
                sourceUrl: p.sourcePageUrl,
                category: 'Social Profiles',
                verificationStatus: p.verificationStatus || 'Verified',
                toolId: tool.id,
                details: p,
              }))
            );
          }
          await recordToolExecution(tool.id, `Organized ${unique.length} direct social link(s)`, removed);
          await refreshData();
          showToast(`Organized ${unique.length} unique social profile(s).`);
          return;
        }

        controlState = 'scanning';
        syncScanButtons();
        liveControlsRow.style.display = 'flex';
        statusText.style.color = '#a5f3fc';
        statusText.textContent = targets.length > 1
          ? `Running parallel organizer across ${targets.length} targets...`
          : 'Initializing scan & checking robots.txt...';

        const maxPages = Number.POSITIVE_INFINITY;
        const maxDepth = Math.max(0, Math.min(2, Number(depthSelect.value) || 1));

        const commonOpts = {
          maxPages,
          maxDepth,
          concurrency: effConc,
          autoRemoveDuplicates: autoDedupe,
          resolveRedirects: redirectCb.checked,
          respectRobots: robotsCb.checked,
          fetchRobots: async (u) => sendBgMessage({ action: 'CHECK_ROBOTS_TXT', url: u, toolId: tool.id }),
          fetchPageHtml: async (u) => sendBgMessage({ action: 'FETCH_PUBLIC_HTML', url: u, toolId: tool.id }),
          fetchDynamicHtml: async (u) => sendBgMessage({ action: 'HUNTER_CAPTURE_DYNAMIC_DOM', url: u, toolId: tool.id }),
          discoverFallback: async (t) => sendBgMessage({ action: 'SOCIAL_DISCOVER_FALLBACK', target: t, toolId: tool.id }),
          traceRedirect: async (u) => {
            const resp = await sendBgMessage({ action: 'TRACE_REDIRECT', url: u, toolId: tool.id });
            return resp.data;
          },
          getControlState: () => controlState,
        };

        let progressTableTimer = null;
        const scheduleProgressTableRender = () => {
          if (progressTableTimer) return;
          progressTableTimer = setTimeout(() => {
            progressTableTimer = null;
            renderTable();
          }, 220);
        };

        if (targets.length === 1) {
          const result = await runSocialWebsiteScan({
            ...commonOpts,
            startUrl: targets[0].url,
            onProgress: (prog) => {
              statusText.textContent =
                controlState === 'paused'
                  ? `Paused at ${prog.currentPageUrl}`
                  : `Scanning: ${prog.currentPageUrl}`;
              currentSession = {
                ...currentSession,
                profiles: [...directSocialProfiles, ...prog.profiles],
                pagesScanned: prog.pagesScanned,
                linksDiscovered: prog.linksDiscovered,
                duplicatesRemoved: prog.duplicatesRemoved,
                robotsFound: prog.robotsFound,
                disallowedCount: prog.disallowedCount,
                scanLogs: prog.scanLogs,
              };
              renderProgressMetrics(prog);
              scheduleProgressTableRender();
            },
          });

          if (progressTableTimer) {
            clearTimeout(progressTableTimer);
            progressTableTimer = null;
          }
          const mergedResult = {
            ...result,
            profiles: [...directSocialProfiles, ...(result.profiles || [])],
          };
          controlState = 'idle';
          syncScanButtons();
          await upsertActiveSession(mergedResult);
          renderTable();
          const realSingle = (mergedResult.profiles || []).filter((p) => !isNotFoundSocialItem(p));
          statusText.textContent =
            result.status === 'stopped'
              ? `Scan stopped on ${result.domain} (${realSingle.length} unique profiles collected).`
              : realSingle.length === 0
              ? `Completed for ${result.domain}: Not Found (0 verified social profiles).`
              : `Completed for ${result.domain}: ${realSingle.length} unique social profile(s) found.`;

          if (shouldAutoSave && realSingle.length && saveRecords) {
            await saveRecords(
              realSingle.slice(0, effBatchCap).map((p) => ({
                title: `${p.platform} (${deriveWebsiteHost(p)})`,
                url: p.profileUrl,
                sourceUrl: p.sourcePageUrl || result.domain,
                category: 'Social Profiles',
                verificationStatus: p.verificationStatus || 'Verified',
                toolId: tool.id,
                details: p,
              }))
            );
          }

          await recordToolExecution(
            tool.id,
            `Scanned ${result.domain} (${result.pagesScanned} pages, ${realSingle.length} profiles)`,
            result.duplicatesRemoved
          );
          await refreshData();
          showToast(
            realSingle.length === 0
              ? `Not Found: 0 social profiles discovered on ${result.domain}.`
              : `Found ${realSingle.length} unique social profile(s) on ${result.domain}.`
          );
        } else {
          const { combinedSession, siteSessions } = await runBulkSocialWebsiteScan({
            ...commonOpts,
            targetUrls: targets.map((t) => t.url),
            onProgress: (prog) => {
              const prefix = prog.totalSites
                ? `[Target ${prog.siteIndex}/${prog.totalSites}: ${prog.currentSiteDomain}] `
                : '';
              statusText.textContent =
                controlState === 'paused'
                  ? `${prefix}Paused at ${prog.currentPageUrl}`
                  : `${prefix}Scanning: ${prog.currentPageUrl}`;
              currentSession = {
                ...currentSession,
                domain: `Bulk Scan (${targets.length} targets)`,
                profiles: [...directSocialProfiles, ...prog.profiles],
                pagesScanned: prog.pagesScanned,
                linksDiscovered: prog.linksDiscovered,
                duplicatesRemoved: prog.duplicatesRemoved,
                robotsFound: prog.robotsFound,
                disallowedCount: prog.disallowedCount,
                scanLogs: prog.scanLogs,
              };
              renderProgressMetrics(prog);
              scheduleProgressTableRender();
            },
          });

          if (progressTableTimer) {
            clearTimeout(progressTableTimer);
            progressTableTimer = null;
          }
          const mergedBulk = {
            ...combinedSession,
            profiles: [...directSocialProfiles, ...(combinedSession.profiles || [])],
          };
          controlState = 'idle';
          syncScanButtons();
          for (const s of siteSessions) {
            await upsertActiveSession(s);
          }
          await upsertActiveSession(mergedBulk);
          renderTable();
          const realBulk = (mergedBulk.profiles || []).filter((p) => !isNotFoundSocialItem(p));
          const nfBulkCount = (mergedBulk.profiles || []).filter((p) => isNotFoundSocialItem(p)).length;
          statusText.textContent =
            combinedSession.status === 'stopped'
              ? `Bulk scan stopped (${realBulk.length} profiles across ${siteSessions.length} target(s)).`
              : `Completed: ${realBulk.length} unique social profile(s) across ${siteSessions.length} target(s)${nfBulkCount > 0 ? ` (${nfBulkCount} Not Found)` : ''}.`;

          if (shouldAutoSave && realBulk.length && saveRecords) {
            await saveRecords(
              realBulk.slice(0, effBatchCap).map((p) => ({
                title: `${p.platform} (${deriveWebsiteHost(p)})`,
                url: p.profileUrl,
                sourceUrl: p.sourcePageUrl || combinedSession.domain,
                category: 'Social Profiles',
                verificationStatus: p.verificationStatus || 'Verified',
                toolId: tool.id,
                details: p,
              }))
            );
          }

          await recordToolExecution(
            tool.id,
            `Bulk scanned ${siteSessions.length} targets (${combinedSession.pagesScanned} pages, ${realBulk.length} profiles, ${nfBulkCount} Not Found)`,
            combinedSession.duplicatesRemoved
          );
          await refreshData();
          showToast(
            `Bulk scan finished: ${realBulk.length} profile(s) across ${siteSessions.length} target(s)${nfBulkCount > 0 ? `, ${nfBulkCount} Not Found` : ''}.`
          );
        }
      });
    } catch (err) {
      controlState = 'idle';
      syncScanButtons();
      liveControlsRow.style.display = 'flex';
      statusText.style.color = '#fb7185';
      statusText.textContent = `Error: ${err.message}`;
      showToast(err.message);
    }
  }

  runOrganizerBtn.addEventListener('click', startScan);
  scanAgainBtn.addEventListener('click', startScan);

  viewResultsBtn.addEventListener('click', () => {
    if (!showDetailedTable) {
      showDetailedTable = true;
      renderTable();
      detailedSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else {
      viewMode = viewMode === 'website' ? 'links' : 'website';
      renderTable();
    }
  });

  pauseBtn.addEventListener('click', () => {
    if (controlState === 'scanning') {
      controlState = 'paused';
      syncScanButtons();
      statusText.textContent = 'Scan paused. Click Resume to continue.';
    }
  });

  resumeBtn.addEventListener('click', () => {
    if (controlState === 'paused') {
      controlState = 'scanning';
      syncScanButtons();
      statusText.textContent = 'Resuming scan...';
    }
  });

  stopBtn.addEventListener('click', () => {
    controlState = 'stopped';
    syncScanButtons();
    statusText.textContent = 'Stopping scan...';
  });

  clearDataBtn.addEventListener('click', async () => {
    bulkTextarea.value = '';
    platformFilter.value = 'all';
    selectedExportPlatforms.clear();
    showDetailedTable = false;
    await upsertActiveSession({
      siteOrigin: '',
      domain: '',
      startUrl: '',
      status: 'idle',
      pagesScanned: 0,
      linksDiscovered: 0,
      duplicatesRemoved: 0,
      robotsFound: false,
      disallowedCount: 0,
      profiles: [],
      scanLogs: [],
      scannedAt: '',
    });
    statusText.textContent = 'Cleared input and organized results.';
    progressFill.style.width = '0%';
    renderTable();
    showToast('Cleared input and results.');
  });

  saveWorkspaceBtn.addEventListener('click', async () => {
    const filtered = getFilteredProfiles().filter((p) => !isNotFoundSocialItem(p));
    if (!filtered.length) {
      showToast('No verified social profiles available to save.');
      return;
    }
    const recs = filtered.map((p) => ({
      title: `${p.platform} (${p.profileType}) — ${deriveWebsiteHost(p)}`,
      url: p.profileUrl,
      sourceUrl: p.sourcePageUrl,
      category: 'Business Research',
      tags: [p.platform, p.profileType],
      verificationStatus: 'organized',
      toolId: tool.id,
      details: p,
    }));
    await saveRecords(recs);
    await refreshData();
    showToast(`Saved ${recs.length} profile(s) to Data Workspace.`);
  });

  platformFilter.addEventListener('change', () => renderTable());
  clearFilterBtn.addEventListener('click', () => {
    platformFilter.value = 'all';
    renderTable();
  });

  importInput.addEventListener('change', async () => {
    const file = importInput.files && importInput.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = importSocialProfilesFromText(text, parseCsvText);
      if (!imported.length) {
        showToast('No recognizable social profile URLs found in file.');
        return;
      }
      if (!currentSession.profiles) currentSession.profiles = [];
      let added = 0;
      let dupes = 0;
      const existingKeys = new Set(currentSession.profiles.map((p) => p.dedupeKey));
      for (const item of imported) {
        if (existingKeys.has(item.dedupeKey)) {
          dupes++;
        } else {
          existingKeys.add(item.dedupeKey);
          currentSession.profiles.push(item);
          added++;
        }
      }
      currentSession.duplicatesRemoved = (currentSession.duplicatesRemoved || 0) + dupes;
      showDetailedTable = true;
      await upsertActiveSession(currentSession);
      renderTable();
      showToast(`Imported ${added} profile(s), skipped ${dupes} duplicate(s).`);
    } catch (err) {
      showToast(`Import failed: ${err.message}`);
    } finally {
      importInput.value = '';
    }
  });

  exportCsvBtn.addEventListener('click', () => {
    const targets = getExportTargets();
    if (!targets.length) return showToast('No results to export.');
    downloadFile(`${currentSession.domain || 'social-profiles'}.csv`, exportSocialProfiles(targets, 'csv'), 'text/csv');
    showToast(`Exported ${targets.length} profile(s) as CSV.`);
  });

  exportExcelBtn.addEventListener('click', () => {
    const targets = getExportTargets();
    if (!targets.length) return showToast('No results to export.');
    downloadFile(`${currentSession.domain || 'social-profiles'}-excel.csv`, exportSocialProfiles(targets, 'excel-csv'), 'text/csv;charset=utf-8');
    showToast(`Exported ${targets.length} profile(s) as Excel CSV.`);
  });

  exportTxtBtn.addEventListener('click', () => {
    const targets = getExportTargets();
    if (!targets.length) return showToast('No results to export.');
    downloadFile(`${currentSession.domain || 'social-profiles'}.txt`, exportSocialProfiles(targets, 'txt'), 'text/plain');
    showToast(`Exported ${targets.length} profile(s) as TXT.`);
  });

  copyAllBtn.addEventListener('click', async () => {
    const urls = getFilteredProfiles()
      .filter((r) => !isNotFoundSocialItem(r) && /^https?:\/\//i.test(r.profileUrl))
      .map((r) => r.profileUrl);
    if (!urls.length) return showToast('No profile URLs available to copy.');
    await copyTextToClipboard(urls.join('\n'));
    showToast(`Copied ${urls.length} profile URL(s).`);
  });

  copyExcelBtn.addEventListener('click', async () => {
    const targets = getExportTargets();
    if (!targets.length) return showToast('No rows to copy.');
    const { headers, rows } = buildSocialColumnarMatrix(targets);
    const tsv = toExcelTsv(headers, rows);
    await copyTextToClipboard(tsv);
    showToast(`Copied into Excel columns (${headers.join(', ')}) stacked vertically.`);
  });

  renderTable();
}
