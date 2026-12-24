/**
 * LinkedIn in Android (Chrome Extension & Quetta Mobile UI)
 * Displays PC-copied LinkedIn URLs as real, clickable LinkedIn Profile Cards
 * with profile picture, name, headline, and direct Android App opening.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import {
  DEFAULT_LINKBRIDGE_SETTINGS,
  buildAndroidIntentUrl,
  buildLinkedInDeepLink,
  deriveDisplayNameFromUrl,
  detectBrowserEnvironment,
  extractHandleFromUrl,
  formatSingleColumnExcelText,
  processBulkLinkedInInputs,
  processSingleLinkedInInput,
  runEngineSelfTests,
} from '../tools/linkbridge-engine.js';
import { buildCsvString, buildXlsxBytes } from '../tools/xlsx-exporter.js';
import { getEffectiveBatchSize } from '../tools/registry.js';
import { createToolSvgElement } from './tool-icons.js';

const LB_SETTINGS_KEY = 'linkbridge_settings_v1';
const LB_ACTIVITY_KEY = 'linkbridge_activity_v1';

const DEFAULT_ACTIVITY_STATE = {
  totals: {
    processed: 0,
    valid: 0,
    invalid: 0,
    duplicatesRemoved: 0,
    launchAttempts: 0,
    observableSwitches: 0,
  },
  recent: [],
};

function mk(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}

function getInitials(name, fallback = 'LI') {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  if (parts.length === 1 && parts[0].length >= 2) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return fallback;
}

async function readLocalKV(key, fallback) {
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    try {
      const res = await chrome.storage.local.get(key);
      if (res && res[key] !== undefined) return res[key];
    } catch {
      // Fallback below
    }
  }
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw);
  } catch {
    // Ignore storage restriction
  }
  return fallback;
}

async function writeLocalKV(key, value) {
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    try {
      await chrome.storage.local.set({ [key]: value });
      return;
    } catch {
      // Fallback below
    }
  }
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota issues
  }
}

export async function mountLinkBridgeExtensionUI({
  container,
  executeToolWithGuard,
  recordToolExecution,
  sendBgMessage,
  copyTextToClipboard,
  downloadFile,
  downloadBinaryFile,
  showToast,
  getSettings,
  onBackToTools,
}) {
  container.innerHTML = '';
  const toolId = 'linkbridge-linkedin-launcher';
  const env = detectBrowserEnvironment();

  const [savedLbSettings, savedActivity] = await Promise.all([
    readLocalKV(LB_SETTINGS_KEY, {}),
    readLocalKV(LB_ACTIVITY_KEY, DEFAULT_ACTIVITY_STATE),
  ]);
  let lbSettings = {
    ...DEFAULT_LINKBRIDGE_SETTINGS,
    ...(savedLbSettings || {}),
  };
  let lbActivity = {
    totals: {
      ...DEFAULT_ACTIVITY_STATE.totals,
      ...((savedActivity && savedActivity.totals) || {}),
    },
    recent: Array.isArray(savedActivity && savedActivity.recent) ? savedActivity.recent : [],
  };

  let bulkResult = { rows: [], summary: null };
  let bulkFilter = 'all';
  let redirectTraceResult = null;
  let isFetchingProfiles = false;

  const persistSettings = async () => {
    await writeLocalKV(LB_SETTINGS_KEY, lbSettings);
  };

  const recordActivity = async ({ mode, summary, delta = {}, status = 'ok', target = '' }) => {
    lbActivity.totals.processed += delta.processed || 0;
    lbActivity.totals.valid += delta.valid || 0;
    lbActivity.totals.invalid += delta.invalid || 0;
    lbActivity.totals.duplicatesRemoved += delta.duplicatesRemoved || 0;
    lbActivity.totals.launchAttempts += delta.launchAttempts || 0;
    lbActivity.totals.observableSwitches += delta.observableSwitches || 0;

    lbActivity.recent.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      mode,
      summary,
      status,
      target: String(target || '').slice(0, 140),
    });
    lbActivity.recent = lbActivity.recent.slice(0, 60);
    await writeLocalKV(LB_ACTIVITY_KEY, lbActivity);
    renderActivityView();
  };

  const getPreferredCardHref = (row, modeOverride = null) => {
    if (!row || !row.cleanUrl) return '#';
    const method = modeOverride || lbSettings.preferredMethod || 'intent-fallback';
    if (!env.isAndroid) return row.cleanUrl;
    if (method === 'https-universal') return row.cleanUrl;
    if (method === 'deep-link') return row.deepLinkUrl || buildLinkedInDeepLink(row.cleanUrl) || row.cleanUrl;
    if (method === 'intent-primary') return buildAndroidIntentUrl(row.cleanUrl, { includeFallback: false }) || row.cleanUrl;
    return buildAndroidIntentUrl(row.cleanUrl, { includeFallback: true }) || row.cleanUrl;
  };

  const logProfileClick = (row, label = 'Opened Profile') => {
    void recordActivity({
      mode: env.isAndroid ? 'Android Profile Tap' : 'Desktop Profile Open',
      summary: `${label}: ${row.displayName || row.handle || row.cleanUrl}`,
      delta: { launchAttempts: 1, observableSwitches: env.isAndroid ? 1 : 0 },
      status: 'opened',
      target: row.cleanUrl,
    });
    void executeToolWithGuard(toolId, () =>
      recordToolExecution(toolId, `Opened LinkedIn profile ${row.displayName || row.cleanUrl}`)
    ).catch(() => {});
  };

  // Shell
  const shell = mk('div', 'lb-shell');

  // 1. Header Card
  const hero = mk('div', 'lb-header-card');
  const headTop = mk('div', 'lb-header-top');

  const brandGroup = mk('div', 'lb-brand-group');
  const iconBox = mk('div', 'lb-brand-icon');
  iconBox.appendChild(createToolSvgElement(toolId, 22));
  const titleGroup = mk('div', '');
  titleGroup.append(
    mk('h2', 'lb-title', 'LinkedIn in Android'),
    mk(
      'p',
      'lb-subtitle',
      'Paste any PC LinkedIn URL (1 or bulk) to display the real profile with profile picture and open it straight inside the LinkedIn Android app.'
    )
  );
  brandGroup.append(iconBox, titleGroup);

  const headerActions = mk('div', 'lb-header-actions');
  headTop.append(brandGroup, headerActions);

  const compatBar = mk('div', `lb-compat-bar ${env.isAndroid ? 'is-android' : 'is-desktop'}`);
  const compatDot = mk('span', 'lb-compat-dot');
  const compatText = mk(
    'span',
    '',
    env.isAndroid
      ? `Detected ${env.browserName} — Tap any profile card or the green Open Profile button below to jump straight into the LinkedIn app.`
      : `Detected ${env.browserName} — Converts PC LinkedIn links into live profile cards with photo so mobile devices never hit Page Not Found.`
  );
  compatBar.append(compatDot, compatText);

  hero.append(headTop, compatBar);

  // 2. Navigation Tabs
  const navTabs = mk('div', 'lb-tabs');
  navTabs.setAttribute('role', 'tablist');
  const tabDefs = [
    { id: 'converter', label: 'Profile Finder (1 – Bulk)' },
    { id: 'redirect', label: 'Redirect Unwrapper' },
    { id: 'activity', label: 'Activity' },
    { id: 'settings', label: 'Settings & Tests' },
  ];
  const tabButtons = new Map();
  const tabPanels = new Map();

  const switchLbTab = (id) => {
    tabButtons.forEach((btn, key) => {
      btn.classList.toggle('active', key === id);
      btn.setAttribute('aria-selected', String(key === id));
    });
    tabPanels.forEach((panel, key) => {
      panel.style.display = key === id ? 'flex' : 'none';
    });
    if (id === 'activity') renderActivityView();
    if (id === 'settings') syncSettingsControls();
  };

  tabDefs.forEach((t) => {
    const btn = mk('button', `lb-tab-btn${t.id === 'converter' ? ' active' : ''}`, t.label);
    btn.type = 'button';
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', String(t.id === 'converter'));
    btn.addEventListener('click', () => switchLbTab(t.id));
    tabButtons.set(t.id, btn);
    navTabs.appendChild(btn);
  });

  // Fetch profile metadata (photo, display name, headline, location) via background worker
  const enrichRowsWithProfileCards = async (rows, onChunkProgress) => {
    const candidates = rows.filter((r) => r.valid || r.needsNetworkRedirectResolution);
    if (!candidates.length || !sendBgMessage) return rows;

    const extSettings = typeof getSettings === 'function' ? getSettings() : null;
    const chunkSize = Math.max(5, Math.min(30, getEffectiveBatchSize(extSettings, toolId) || 20));
    const batchTargets = candidates.map((r) => (r.valid && r.cleanUrl ? r.cleanUrl : r.original));
    const chunks = [];
    for (let i = 0; i < batchTargets.length; i += chunkSize) {
      chunks.push(batchTargets.slice(i, i + chunkSize));
    }

    const metaMap = new Map();
    for (let cIdx = 0; cIdx < chunks.length; cIdx++) {
      const chunk = chunks[cIdx];
      try {
        const resp = await sendBgMessage({
          action: 'LINKBRIDGE_FETCH_PROFILE_CARD',
          urls: chunk,
        });
        if (resp && Array.isArray(resp.profiles)) {
          resp.profiles.forEach((p) => {
            if (p.inputUrl) metaMap.set(p.inputUrl, p);
            if (p.finalUrl) metaMap.set(p.finalUrl, p);
          });
        }
      } catch {
        // Ignore network errors and preserve normalized URL cards
      }
      if (typeof onChunkProgress === 'function') {
        onChunkProgress(Math.round(((cIdx + 1) / chunks.length) * 85 + 10), cIdx + 1, chunks.length);
      }
    }

    return rows.map((row) => {
      const hit = metaMap.get(row.cleanUrl) || metaMap.get(row.original);
      if (!hit) {
        return row.valid ? row : { ...row, verifyStatus: 'not_found' };
      }

      let updated = { ...row };
      if (hit.finalUrl && row.needsNetworkRedirectResolution) {
        const reParsed = processSingleLinkedInInput(hit.finalUrl, {
          autoCleanTracking: lbSettings.autoCleanTracking,
          includeFallbackInIntent: lbSettings.preferredMethod !== 'intent-primary',
        });
        if (reParsed.valid) {
          updated = {
            ...updated,
            ...reParsed,
            needsNetworkRedirectResolution: false,
          };
        }
      }

      if (hit.exists === 'not_found') {
        updated.valid = false;
        updated.verifyStatus = 'not_found';
        updated.status = 'Not Found';
        updated.statusKind = 'invalid';
        updated.cleanUrl = '';
        updated.profileLoaded = false;
        updated.avatarUrl = '';
        updated.reason = 'LinkedIn URL did not resolve to an active profile (Not Found).';
        return updated;
      }

      if (hit.profileLoaded || hit.exists === 'working') {
        updated.verifyStatus = 'working';
        updated.displayName = hit.displayName || updated.displayName || deriveDisplayNameFromUrl(updated.cleanUrl);
        updated.headline = hit.headline || updated.headline || '';
        updated.location = hit.location || updated.location || '';
        updated.avatarUrl = hit.avatarUrl || '';
        updated.profileLoaded = Boolean(hit.profileLoaded);
        updated.handle = extractHandleFromUrl(updated.cleanUrl);
      }
      return updated;
    });
  };

  // ==========================================================
  // TAB 1: UNIFIED 1-TO-BULK PROFILE FINDER & LAUNCHER
  // ==========================================================
  const converterPanel = mk('div', 'lb-panel');
  tabPanels.set('converter', converterPanel);

  const bCard = mk('div', 'lb-card');
  const bTop = mk('div', 'lb-row-between');
  const bLbl = mk(
    'label',
    'lb-field-label',
    `Paste 1 or Bulk PC LinkedIn URLs (1 to ${lbSettings.bulkLimit})`
  );
  bLbl.htmlFor = 'lbUnifiedTextarea';

  const bQuick = mk('div', 'lb-inline-actions');
  const bSampleBtn = mk('button', 'btn', 'Load Sample Profiles');
  bSampleBtn.type = 'button';
  const bUploadLbl = mk('label', 'btn lb-file-btn', 'Import TXT/CSV');
  const bFileInp = document.createElement('input');
  bFileInp.type = 'file';
  bFileInp.accept = '.txt,.csv';
  bFileInp.style.display = 'none';
  bUploadLbl.appendChild(bFileInp);
  const bClearBtn = mk('button', 'btn', 'Clear');
  bClearBtn.type = 'button';
  bQuick.append(bSampleBtn, bUploadLbl, bClearBtn);
  bTop.append(bLbl, bQuick);

  const bTextarea = mk('textarea', 'textarea lb-bulk-textarea');
  bTextarea.id = 'lbUnifiedTextarea';
  bTextarea.rows = 4;
  bTextarea.placeholder =
    'Paste 1 PC LinkedIn URL or a bulk list here...\nhttps://www.linkedin.com/in/satyanadella/\nhttps://bd.linkedin.com/in/bikash-ahammed/overlay/contact-info/\nhttps://www.linkedin.com/company/openai/about/';

  const bActionRow = mk('div', 'lb-btn-grid');
  const bProcessBtn = mk('button', 'lb-btn-gradient', 'Show Profile(s)');
  bProcessBtn.type = 'button';
  const bCopyExcelBtn = mk('button', 'btn btn-primary', 'Copy 1-Column (Excel)');
  bCopyExcelBtn.type = 'button';
  bCopyExcelBtn.title = 'Copies Working URL or Not Found one per line for single-column Excel paste';
  const bExportCsvBtn = mk('button', 'btn btn-cyan', 'Export CSV');
  bExportCsvBtn.type = 'button';
  const bExportXlsxBtn = mk('button', 'btn btn-success', 'Export XLSX');
  bExportXlsxBtn.type = 'button';
  bActionRow.append(bProcessBtn, bCopyExcelBtn, bExportCsvBtn, bExportXlsxBtn);

  const bStatusBar = mk('div', 'lb-launch-log is-info');
  bStatusBar.style.display = 'none';

  const bProgressWrap = mk('div', 'ext-progress-wrap');
  bProgressWrap.style.display = 'none';
  const bProgressHead = mk('div', 'ext-progress-head');
  const bProgressLbl = mk('span', '', 'Checking LinkedIn profiles...');
  const bProgressPct = mk('span', 'ext-progress-pct', '0%');
  bProgressHead.append(bProgressLbl, bProgressPct);
  const bProgressTrack = mk('div', 'progress-track');
  const bProgressFill = mk('div', 'progress-fill');
  bProgressFill.style.width = '0%';
  bProgressTrack.appendChild(bProgressFill);
  bProgressWrap.append(bProgressHead, bProgressTrack);

  const bSummaryStrip = mk('div', 'lb-meta-strip');
  const bFilterRow = mk('div', 'lb-filter-row');
  const bFilterSel = mk('select', 'select lb-compact-select');
  bFilterSel.setAttribute('aria-label', 'Filter profiles');
  [
    { v: 'all', l: 'All Results' },
    { v: 'profiles', l: 'Working People (/in/)' },
    { v: 'companies', l: 'Working Companies (/company/)' },
    { v: 'invalid', l: 'Not Found Only' },
  ].forEach((f) => {
    const o = document.createElement('option');
    o.value = f.v;
    o.textContent = f.l;
    bFilterSel.appendChild(o);
  });
  const bSearchInp = mk('input', 'input');
  bSearchInp.type = 'search';
  bSearchInp.placeholder = 'Search profile name, handle, or company...';
  bSearchInp.style.maxWidth = '280px';
  bFilterRow.append(bFilterSel, bSearchInp);

  const profilesHost = mk('div', '');

  bCard.append(bTop, bTextarea, bActionRow, bStatusBar, bProgressWrap, bSummaryStrip, bFilterRow, profilesHost);
  converterPanel.appendChild(bCard);

  const getFilteredRows = () => {
    const q = bSearchInp.value.trim().toLowerCase();
    return (bulkResult.rows || []).filter((r) => {
      const isBroken = !r.valid || r.verifyStatus === 'not_found';
      if (bulkFilter === 'profiles' && (isBroken || !r.isLinkedInProfile)) return false;
      if (bulkFilter === 'companies' && (isBroken || r.urlType !== 'Company Page')) return false;
      if (bulkFilter === 'invalid' && !isBroken) return false;
      if (q) {
        const hay = `${r.displayName || ''} ${r.headline || ''} ${r.handle || ''} ${r.cleanUrl} ${r.original}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  };

  const renderProfileCards = () => {
    bSummaryStrip.innerHTML = '';
    const sum = bulkResult.summary;
    const rowsAll = bulkResult.rows || [];
    if (sum) {
      [
        ['Total Inputs', String(sum.processedLines)],
        ['Working', String(rowsAll.filter((r) => r.valid && r.verifyStatus !== 'not_found').length)],
        ['People', String(rowsAll.filter((r) => r.valid && r.verifyStatus !== 'not_found' && r.isLinkedInProfile).length)],
        ['Companies', String(rowsAll.filter((r) => r.valid && r.verifyStatus !== 'not_found' && r.urlType === 'Company Page').length)],
        ['Dupes Removed', String(sum.duplicateCount)],
        ['Not Found', String(rowsAll.filter((r) => !r.valid || r.verifyStatus === 'not_found').length)],
      ].forEach(([k, v]) => {
        const box = mk('div', 'lb-stat-tag');
        box.append(mk('span', 'lb-stat-k', k), mk('span', 'lb-stat-v', v));
        bSummaryStrip.appendChild(box);
      });
    }

    profilesHost.innerHTML = '';
    const visibleRows = getFilteredRows();

    if (isFetchingProfiles) {
      bStatusBar.style.display = 'block';
      bStatusBar.textContent = 'Verifying LinkedIn URLs and fetching live profile pictures...';
    } else if (bulkResult.rows.length > 0 && visibleRows.length > 0) {
      bStatusBar.style.display = 'none';
    } else if (!bulkResult.rows.length) {
      bStatusBar.style.display = 'none';
    }

    if (!visibleRows.length) {
      const emptyBox = mk(
        'div',
        'lb-status-box',
        bulkResult.rows.length
          ? 'No profiles match the active filter.'
          : 'Paste 1 or more PC LinkedIn URLs above to verify live links, load profile pictures, and copy results for Excel.'
      );
      emptyBox.style.textAlign = 'center';
      emptyBox.style.padding = '24px';
      profilesHost.appendChild(emptyBox);
      return;
    }

    const grid = mk('div', `lb-profile-grid${visibleRows.length === 1 ? ' is-single' : ''}`);
    visibleRows.forEach((row) => {
      const isBroken = !row.valid || row.verifyStatus === 'not_found';
      if (isBroken) {
        const brokenCard = mk('div', 'lb-profile-card');
        brokenCard.style.borderColor = 'rgba(244, 63, 94, 0.4)';
        brokenCard.style.background = 'rgba(244, 63, 94, 0.06)';
        const head = mk('div', 'lb-profile-name-row');
        head.append(
          mk('span', 'lb-profile-name', 'Not Found'),
          mk('span', 'lb-pill-badge is-unsafe', 'Not Found')
        );
        const origUrlEl = mk('div', 'lb-td-url', row.original || 'Empty input');
        origUrlEl.style.wordBreak = 'break-all';
        origUrlEl.style.whiteSpace = 'normal';
        const reasonEl = mk('div', 'lb-profile-headline', row.reason || 'LinkedIn profile could not be found.');
        const brokenActions = mk('div', 'lb-profile-actions');
        const copyNfBtn = mk('button', 'btn lb-mini-btn', 'Copy "Not Found"');
        copyNfBtn.type = 'button';
        copyNfBtn.addEventListener('click', async () => {
          await copyTextToClipboard('Not Found');
          showToast('Copied "Not Found"');
        });
        brokenActions.appendChild(copyNfBtn);
        brokenCard.append(head, origUrlEl, reasonEl, brokenActions);
        grid.appendChild(brokenCard);
        return;
      }

      const card = mk('div', 'lb-profile-card');
      const launchHref = getPreferredCardHref(row);
      const displayName = row.displayName || deriveDisplayNameFromUrl(row.cleanUrl);
      const handle = row.handle || extractHandleFromUrl(row.cleanUrl);

      // Clickable profile top block (native <a> so Android browsers preserve user gesture 100%)
      const topLink = document.createElement('a');
      topLink.className = 'lb-profile-top';
      topLink.href = launchHref;
      if (!env.isAndroid || lbSettings.preferredMethod === 'https-universal') {
        topLink.target = '_blank';
        topLink.rel = 'noopener noreferrer';
      }
      topLink.addEventListener('click', () => logProfileClick(row, 'Profile Card Click'));

      const avatarWrap = mk('div', 'lb-avatar-wrap');
      if (row.avatarUrl) {
        const img = document.createElement('img');
        img.className = 'lb-avatar-img';
        img.src = row.avatarUrl;
        img.alt = `${displayName} profile picture`;
        img.referrerPolicy = 'no-referrer';
        img.loading = 'lazy';
        img.addEventListener('error', () => {
          avatarWrap.innerHTML = '';
          avatarWrap.appendChild(mk('div', 'lb-avatar-fallback', getInitials(displayName)));
        });
        avatarWrap.appendChild(img);
      } else {
        avatarWrap.appendChild(mk('div', 'lb-avatar-fallback', getInitials(displayName)));
      }

      const meta = mk('div', 'lb-profile-meta');
      const nameRow = mk('div', 'lb-profile-name-row');
      nameRow.append(
        mk('span', 'lb-profile-name', displayName),
        mk('span', 'lb-pill-badge is-valid', row.profileLoaded ? `${row.urlType} · Working` : row.urlType)
      );
      meta.appendChild(nameRow);

      if (row.headline) {
        meta.appendChild(mk('div', 'lb-profile-headline', row.headline));
      } else {
        meta.appendChild(mk('div', 'lb-profile-headline', `linkedin.com/${row.urlType === 'Company Page' ? 'company' : 'in'}/${handle}`));
      }

      const subInfo = mk('div', 'lb-profile-sub');
      if (handle) subInfo.appendChild(mk('span', '', `@${handle}`));
      if (row.location) subInfo.appendChild(mk('span', '', `· ${row.location}`));
      meta.appendChild(subInfo);

      topLink.append(avatarWrap, meta);

      // Action row right inside the profile card
      const actions = mk('div', 'lb-profile-actions');

      const openGreenLink = document.createElement('a');
      openGreenLink.className = 'lb-open-green-link';
      openGreenLink.href = launchHref;
      if (!env.isAndroid || lbSettings.preferredMethod === 'https-universal') {
        openGreenLink.target = '_blank';
        openGreenLink.rel = 'noopener noreferrer';
      }
      openGreenLink.textContent = env.isAndroid ? 'Open in LinkedIn App' : 'Open Profile';
      openGreenLink.addEventListener('click', () => logProfileClick(row, 'Open Profile Button'));
      actions.appendChild(openGreenLink);

      if (env.isAndroid) {
        const directWebLink = document.createElement('a');
        directWebLink.className = 'btn lb-mini-btn';
        directWebLink.href = row.cleanUrl;
        directWebLink.target = '_blank';
        directWebLink.rel = 'noopener noreferrer';
        directWebLink.textContent = 'Direct App Link';
        directWebLink.title = 'Open using clean LinkedIn universal URL';
        directWebLink.addEventListener('click', () => logProfileClick(row, 'Direct Universal Link'));
        actions.appendChild(directWebLink);
      }

      const copyBtn = mk('button', 'btn lb-mini-btn', 'Copy Profile URL');
      copyBtn.type = 'button';
      copyBtn.addEventListener('click', async () => {
        await copyTextToClipboard(row.cleanUrl);
        showToast(`Copied profile URL for ${displayName}`);
      });
      actions.appendChild(copyBtn);

      card.append(topLink, actions);
      grid.appendChild(card);
    });

    profilesHost.appendChild(grid);
  };

  const runLivePreviewOnly = () => {
    const raw = bTextarea.value.trim();
    if (!raw) {
      bulkResult = { rows: [], summary: null };
      renderProfileCards();
      return;
    }
    bulkResult = processBulkLinkedInInputs(raw, {
      autoCleanTracking: lbSettings.autoCleanTracking,
      removeDuplicates: lbSettings.removeDuplicates,
      bulkLimit: lbSettings.bulkLimit,
      includeFallbackInIntent: lbSettings.preferredMethod !== 'intent-primary',
    });
    renderProfileCards();
  };

  const setLbProgress = (visible, pct = 0, label = 'Checking LinkedIn profiles...') => {
    bProgressWrap.style.display = visible ? 'flex' : 'none';
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    bProgressLbl.textContent = label;
    bProgressPct.textContent = `${clamped}%`;
    bProgressFill.style.width = `${clamped}%`;
  };

  const runFindProfiles = async () => {
    const raw = bTextarea.value.trim();
    if (!raw) return showToast('Paste 1 or more LinkedIn URLs first.');
    const extSettings = typeof getSettings === 'function' ? getSettings() : null;
    const autoClean = extSettings?.automation?.autoCleanUrls ?? lbSettings.autoCleanTracking;
    bProcessBtn.disabled = true;
    bProcessBtn.textContent = 'Loading Profile(s)...';
    isFetchingProfiles = true;
    setLbProgress(true, 10, 'Parsing LinkedIn URLs...');
    try {
      await executeToolWithGuard(toolId, async () => {
        bulkResult = processBulkLinkedInInputs(raw, {
          autoCleanTracking: autoClean,
          removeDuplicates: extSettings?.automation?.autoRemoveDuplicates ?? lbSettings.removeDuplicates,
          bulkLimit: lbSettings.bulkLimit,
          includeFallbackInIntent: lbSettings.preferredMethod !== 'intent-primary',
        });
        renderProfileCards();

        const enriched = await enrichRowsWithProfileCards(bulkResult.rows, (pct, doneC, totC) => {
          setLbProgress(true, pct, `Fetching LinkedIn profiles (batch ${doneC}/${totC})...`);
        });
        setLbProgress(true, 100, 'Completed profile lookup.');
        bulkResult.rows = enriched;
        const validRows = enriched.filter((r) => r.valid && r.verifyStatus !== 'not_found');
        const notFoundCount = enriched.filter((r) => !r.valid || r.verifyStatus === 'not_found').length;
        if (bulkResult.summary) {
          bulkResult.summary.validCount = validRows.length;
          bulkResult.summary.invalidCount = notFoundCount;
          bulkResult.summary.profileCount = validRows.filter((r) => r.isLinkedInProfile).length;
          bulkResult.summary.companyCount = validRows.filter((r) => r.urlType === 'Company Page').length;
        }
        isFetchingProfiles = false;
        renderProfileCards();

        await recordActivity({
          mode: enriched.length === 1 ? 'Single Profile Check' : 'Bulk Profile Check',
          summary: `Verified ${validRows.length} working, ${notFoundCount} Not Found.`,
          delta: {
            processed: bulkResult.summary?.processedLines || enriched.length,
            valid: validRows.length,
            invalid: notFoundCount,
            duplicatesRemoved: bulkResult.summary?.duplicateCount || 0,
          },
          status: 'loaded',
          target: validRows[0]?.displayName || validRows[0]?.cleanUrl || `${enriched.length} URLs`,
        });
        await recordToolExecution(
          toolId,
          `LinkedIn in Android verified ${validRows.length} working, ${notFoundCount} Not Found`,
          bulkResult.summary?.duplicateCount || 0
        );
        showToast(`Verified: ${validRows.length} working, ${notFoundCount} Not Found.`);
      });
    } catch (err) {
      isFetchingProfiles = false;
      setLbProgress(false);
      renderProfileCards();
      showToast(err.message);
    } finally {
      isFetchingProfiles = false;
      bProcessBtn.disabled = false;
      bProcessBtn.textContent = 'Show Profile(s)';
      setTimeout(() => setLbProgress(false), 1200);
    }
  };

  let inputTimer = null;
  bTextarea.addEventListener('input', () => {
    if (inputTimer) clearTimeout(inputTimer);
    inputTimer = setTimeout(() => {
      inputTimer = null;
      runLivePreviewOnly();
    }, 180);
  });

  bProcessBtn.addEventListener('click', runFindProfiles);
  bFilterSel.addEventListener('change', () => {
    bulkFilter = bFilterSel.value;
    renderProfileCards();
  });
  bSearchInp.addEventListener('input', renderProfileCards);

  bCopyExcelBtn.addEventListener('click', async () => {
    const rows = getFilteredRows();
    if (!rows.length) return showToast('Load profiles first.');
    const oneColText = formatSingleColumnExcelText(rows);
    await copyTextToClipboard(oneColText);
    showToast(`Copied ${rows.length} row(s) as 1-Column for Excel (Working URLs + Not Found).`);
  });

  bSampleBtn.addEventListener('click', () => {
    bTextarea.value = [
      'https://www.linkedin.com/in/satyanadella/overlay/contact-info/?trk=public_profile',
      'https://www.linkedin.com/in/bikash-ahammed-b351b7443/',
      'https://in.linkedin.com/company/openai/about/?originalSubdomain=in',
    ].join('\n');
    runFindProfiles();
  });

  bFileInp.addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const text = await f.text();
    bTextarea.value = text
      .split(/[\r\n,]+/)
      .map((s) => s.trim().replace(/^["']|["']$/g, ''))
      .filter((s) => /linkedin\.com|lnkd\.in|http|\/in\/|\/company\//i.test(s))
      .join('\n');
    e.target.value = '';
    runFindProfiles();
  });

  bClearBtn.addEventListener('click', () => {
    bTextarea.value = '';
    bulkResult = { rows: [], summary: null };
    bStatusBar.style.display = 'none';
    renderProfileCards();
  });

  bExportCsvBtn.addEventListener('click', () => {
    const rows = getFilteredRows();
    if (!rows.length) return showToast('Load profiles first.');
    const csv = buildCsvString(
      ['Serial', 'Status', 'Name', 'Headline', 'Location', 'Type', 'Result URL / Not Found'],
      rows.map((r) => {
        const working = r.valid && r.verifyStatus !== 'not_found' && r.cleanUrl;
        return [
          r.serial,
          working ? 'Working' : 'Not Found',
          r.displayName || '',
          r.headline || '',
          r.location || '',
          r.urlType,
          working ? r.cleanUrl : 'Not Found',
        ];
      })
    );
    downloadFile('linkedin-profiles-android.csv', csv, 'text/csv;charset=utf-8');
    showToast('Exported CSV.');
  });

  bExportXlsxBtn.addEventListener('click', () => {
    const rows = getFilteredRows();
    if (!rows.length) return showToast('Load profiles first.');
    const bytes = buildXlsxBytes(
      'LinkedIn_Profiles',
      ['Serial', 'Status', 'Name', 'Headline', 'Location', 'Type', 'Result URL / Not Found'],
      rows.map((r) => {
        const working = r.valid && r.verifyStatus !== 'not_found' && r.cleanUrl;
        return [
          r.serial,
          working ? 'Working' : 'Not Found',
          r.displayName || '',
          r.headline || '',
          r.location || '',
          r.urlType,
          working ? r.cleanUrl : 'Not Found',
        ];
      })
    );
    downloadBinaryFile(
      'linkedin-profiles-android.xlsx',
      bytes,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    showToast('Exported Excel XLSX.');
  });

  // ==========================================================
  // TAB 2: REDIRECT UNWRAPPER
  // ==========================================================
  const redirectPanel = mk('div', 'lb-panel');
  redirectPanel.style.display = 'none';
  tabPanels.set('redirect', redirectPanel);

  const rCard = mk('div', 'lb-card');
  const rLbl = mk('label', 'lb-field-label', 'Shortlink or Redirect Wrapper URL (lnkd.in, /redir/, /authwall)');
  rLbl.htmlFor = 'lbRedirectInput';
  const rInput = mk('input', 'input lb-url-input');
  rInput.id = 'lbRedirectInput';
  rInput.type = 'url';
  rInput.placeholder = 'https://lnkd.in/... or https://www.linkedin.com/redir/redirect?url=...';

  const rBtns = mk('div', 'lb-btn-grid');
  const rRunBtn = mk('button', 'lb-btn-gradient', 'Load Profile Card');
  rRunBtn.type = 'button';
  rBtns.append(rRunBtn);

  const rOutput = mk('div', 'lb-redirect-output');
  rCard.append(rLbl, rInput, rBtns, rOutput);
  redirectPanel.appendChild(rCard);

  rRunBtn.addEventListener('click', async () => {
    const raw = rInput.value.trim();
    if (!raw) return showToast('Enter a LinkedIn redirect or shortlink URL.');
    rRunBtn.disabled = true;
    rRunBtn.textContent = 'Resolving...';
    try {
      await executeToolWithGuard(toolId, async () => {
        const localParsed = processSingleLinkedInInput(raw, {
          autoCleanTracking: lbSettings.autoCleanTracking,
          includeFallbackInIntent: lbSettings.preferredMethod !== 'intent-primary',
        });
        const enriched = await enrichRowsWithProfileCards([{ ...localParsed, serial: 1, inputIndex: 1, isDuplicate: false }]);
        redirectTraceResult = enriched[0];
        rOutput.innerHTML = '';
        if (!redirectTraceResult || !redirectTraceResult.valid) {
          rOutput.appendChild(mk('div', 'lb-status-box is-unsafe', redirectTraceResult?.reason || 'Could not resolve to a LinkedIn profile.'));
          return;
        }
        const card = mk('div', 'lb-profile-card');
        const href = getPreferredCardHref(redirectTraceResult);
        const top = document.createElement('a');
        top.className = 'lb-profile-top';
        top.href = href;
        if (!env.isAndroid) {
          top.target = '_blank';
          top.rel = 'noopener noreferrer';
        }
        const av = mk('div', 'lb-avatar-wrap');
        if (redirectTraceResult.avatarUrl) {
          const img = document.createElement('img');
          img.className = 'lb-avatar-img';
          img.src = redirectTraceResult.avatarUrl;
          img.referrerPolicy = 'no-referrer';
          av.appendChild(img);
        } else {
          av.appendChild(mk('div', 'lb-avatar-fallback', getInitials(redirectTraceResult.displayName)));
        }
        const m = mk('div', 'lb-profile-meta');
        m.append(
          mk('div', 'lb-profile-name', redirectTraceResult.displayName || redirectTraceResult.cleanUrl),
          mk('div', 'lb-profile-headline', redirectTraceResult.headline || redirectTraceResult.cleanUrl)
        );
        top.append(av, m);

        const acts = mk('div', 'lb-profile-actions');
        const openA = document.createElement('a');
        openA.className = 'lb-open-green-link';
        openA.href = href;
        if (!env.isAndroid) {
          openA.target = '_blank';
          openA.rel = 'noopener noreferrer';
        }
        openA.textContent = env.isAndroid ? 'Open in LinkedIn App' : 'Open Profile';
        acts.appendChild(openA);
        card.append(top, acts);
        rOutput.appendChild(card);
      });
    } finally {
      rRunBtn.disabled = false;
      rRunBtn.textContent = 'Load Profile Card';
    }
  });

  // ==========================================================
  // TAB 3: ACTIVITY
  // ==========================================================
  const activityPanel = mk('div', 'lb-panel');
  activityPanel.style.display = 'none';
  tabPanels.set('activity', activityPanel);

  const aCard = mk('div', 'lb-card');
  const aTop = mk('div', 'lb-row-between');
  aTop.appendChild(mk('div', 'lb-field-label', 'LinkedIn in Android Activity History'));
  const aClearBtn = mk('button', 'btn btn-danger', 'Clear History');
  aClearBtn.type = 'button';
  aTop.appendChild(aClearBtn);

  const aStatsGrid = mk('div', 'lb-kpi-grid');
  const aTableWrap = mk('div', 'table-wrap lb-table-wrap');
  aCard.append(aTop, aStatsGrid, aTableWrap);
  activityPanel.appendChild(aCard);

  function renderActivityView() {
    aStatsGrid.innerHTML = '';
    const t = lbActivity.totals;
    [
      ['Total URLs Processed', String(t.processed), 'var(--accent)'],
      ['Profiles Loaded', String(t.valid), 'var(--success)'],
      ['Unrecognized', String(t.invalid), 'var(--danger)'],
      ['Duplicates Removed', String(t.duplicatesRemoved), 'var(--warning)'],
      ['Profile Opens', String(t.launchAttempts), '#7c3aed'],
    ].forEach(([lbl, val, col]) => {
      const box = mk('div', 'lb-kpi-box');
      box.style.borderTop = `3px solid ${col}`;
      box.append(mk('div', 'lb-kpi-val', val), mk('div', 'lb-kpi-lbl', lbl));
      aStatsGrid.appendChild(box);
    });

    aTableWrap.innerHTML = '';
    const tbl = document.createElement('table');
    const thead = document.createElement('thead');
    const htr = document.createElement('tr');
    ['Time', 'Mode', 'Summary', 'Target', 'Status'].forEach((h) => htr.appendChild(mk('th', '', h)));
    thead.appendChild(htr);

    const tbody = document.createElement('tbody');
    if (!lbActivity.recent.length) {
      const tr = document.createElement('tr');
      const td = mk('td', '', 'No local activity recorded yet.');
      td.colSpan = 5;
      td.style.textAlign = 'center';
      td.style.padding = '18px';
      td.style.color = 'var(--text-muted)';
      tr.appendChild(td);
      tbody.appendChild(tr);
    } else {
      lbActivity.recent.slice(0, 30).forEach((entry) => {
        const tr = document.createElement('tr');
        const ts = new Date(entry.timestamp).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
        tr.append(
          mk('td', 'lb-td-mono', ts),
          mk('td', '', entry.mode),
          mk('td', '', entry.summary),
          mk('td', 'lb-td-url', entry.target || '—'),
          mk('td', 'lb-td-mono', entry.status)
        );
        tbody.appendChild(tr);
      });
    }
    tbl.append(thead, tbody);
    aTableWrap.appendChild(tbl);
  }

  aClearBtn.addEventListener('click', async () => {
    lbActivity = { totals: { ...DEFAULT_ACTIVITY_STATE.totals }, recent: [] };
    await writeLocalKV(LB_ACTIVITY_KEY, lbActivity);
    renderActivityView();
    showToast('Activity history cleared.');
  });

  // ==========================================================
  // TAB 4: SETTINGS & SELF-TESTS
  // ==========================================================
  const settingsPanel = mk('div', 'lb-panel');
  settingsPanel.style.display = 'none';
  tabPanels.set('settings', settingsPanel);

  const stCard = mk('div', 'lb-card');
  stCard.appendChild(mk('div', 'lb-field-label', 'LinkedIn in Android Settings'));
  const stGrid = mk('div', 'lb-settings-grid');

  const methodWrap = mk('div', 'lb-setting-row');
  methodWrap.append(
    mk('div', 'lb-setting-title', 'Android Profile Open Mode'),
    mk(
      'div',
      'lb-setting-desc',
      'Choose whether tapping a profile uses Android App Intent with fallback or direct HTTPS App Link.'
    )
  );
  const methodSel = mk('select', 'select');
  [
    { v: 'intent-fallback', l: 'Android App Intent + Safe Fallback (Recommended)' },
    { v: 'https-universal', l: 'Direct HTTPS LinkedIn App Link (Universal)' },
    { v: 'deep-link', l: 'Native Deep Link (linkedin://)' },
    { v: 'intent-primary', l: 'Android Intent Direct (com.linkedin.android)' },
  ].forEach((m) => {
    const o = document.createElement('option');
    o.value = m.v;
    o.textContent = m.l;
    methodSel.appendChild(o);
  });
  methodWrap.appendChild(methodSel);

  const limitWrap = mk('div', 'lb-setting-row');
  limitWrap.append(
    mk('div', 'lb-setting-title', 'Batch Limit'),
    mk('div', 'lb-setting-desc', 'Maximum URLs loaded per batch.')
  );
  const limitSel = mk('select', 'select');
  [100, 250, 500, 1000, 2000].forEach((n) => {
    const o = document.createElement('option');
    o.value = String(n);
    o.textContent = `${n} URLs`;
    limitSel.appendChild(o);
  });
  limitWrap.appendChild(limitSel);

  stGrid.append(methodWrap, limitWrap);
  stCard.appendChild(stGrid);

  const testCard = mk('div', 'lb-card');
  const testTop = mk('div', 'lb-row-between');
  testTop.appendChild(mk('div', 'lb-field-label', 'Parser Self-Tests'));
  const runTestsBtn = mk('button', 'btn btn-primary', 'Run Self-Test Scenarios');
  runTestsBtn.type = 'button';
  testTop.appendChild(runTestsBtn);

  const testResultsBox = mk('div', 'lb-test-results');
  runTestsBtn.addEventListener('click', () => {
    const results = runEngineSelfTests();
    testResultsBox.innerHTML = '';
    results.forEach((r) => {
      const row = mk('div', `lb-test-row is-${r.passed ? 'pass' : 'fail'}`);
      row.textContent = `${r.passed ? 'PASS' : 'FAIL'} — ${r.name}: ${r.cleanUrl || r.status}`;
      testResultsBox.appendChild(row);
    });
    const passCount = results.filter((x) => x.passed).length;
    showToast(`Self-Test: ${passCount}/${results.length} scenarios passed.`);
  });
  testCard.append(testTop, testResultsBox);
  settingsPanel.append(stCard, testCard);

  function syncSettingsControls() {
    methodSel.value = lbSettings.preferredMethod || 'intent-fallback';
    limitSel.value = String(lbSettings.bulkLimit || 500);
    bLbl.textContent = `Paste 1 or Bulk PC LinkedIn URLs (1 to ${lbSettings.bulkLimit})`;
  }

  methodSel.addEventListener('change', async () => {
    lbSettings.preferredMethod = methodSel.value;
    await persistSettings();
    renderProfileCards();
    showToast('Android profile open mode updated.');
  });
  limitSel.addEventListener('change', async () => {
    lbSettings.bulkLimit = Number(limitSel.value) || 500;
    await persistSettings();
    syncSettingsControls();
    runLivePreviewOnly();
    showToast(`Batch limit set to ${lbSettings.bulkLimit}.`);
  });

  const lbFooter = mk(
    'div',
    'lb-module-footer',
    'LinkedIn in Android · © 2026 Bikash Ahammed. All Rights Reserved.'
  );

  shell.append(hero, navTabs, converterPanel, redirectPanel, activityPanel, settingsPanel, lbFooter);
  container.appendChild(shell);

  syncSettingsControls();
  renderProfileCards();
  renderActivityView();
}
