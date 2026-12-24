/**
 * Advance Toolkit - Extension Dashboard Controller
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import {
  DEFAULT_FEATURE_TOGGLES,
  TOOL_DEFINITIONS,
  loadSettings,
  saveSettings,
  loadStats,
  recordToolExecution,
  executeToolWithGuard,
  resolveToolFeatureToggles,
  getEffectiveConcurrency,
  getEffectiveBatchSize,
} from '../tools/registry.js';
import {
  getAllRecords,
  saveRecords,
  deleteRecords,
  getActivityLogs,
  SYNC_CHANNEL_NAME,
} from '../data/storage.js';
import {
  applyAppearanceToDocument,
  normalizeAndMigrateSettings,
  compatSubscribeStorageChanges,
  loadBackupHistory,
} from '../core/settings-store.js';
import { UI_THEME_PRESETS, resolveRecentActivityTheme, resolveUiThemePreset } from '../core/themes.js';
import { isRemoteBannerUrl, loadBannerImageFromIDB } from '../core/theme-media.js';
import {
  compatDownloadBlob,
  compatGetStorageUsage,
  compatPlayChime,
} from '../core/browser-compat.js';
import {
  cleanSingleUrl,
  deduplicateUrls,
  parseHtmlForResearch,
  parseCsvText,
  exportRowsToCsv,
  cleanSpreadsheetRows,
  formatDataValue,
  validateWorkspaceRecord,
  validateUrlList,
  normalizePhonesForCopy,
  CORE_SOCIAL_COLUMNS,
  EXTRA_SOCIAL_COLUMNS,
  CORE_DIRECTORY_COLUMNS,
  EXTRA_DIRECTORY_COLUMNS,
  groupSocialUrlsByColumn,
  groupWebsiteUrlsByColumn,
  detectSocialPlatformColumn,
  isInternalNavigationLink,
  toExcelTsv,
} from '../tools/core-processors.js';
import { applyGlowBadgeStyle, createGlowingToolBadge, createToolSvgElement } from './tool-icons.js';

function stripPlusPhone(val) {
  const s = String(val ?? '').trim();
  if (typeof document !== 'undefined' && document.documentElement?.dataset?.stripPlusPhone === 'false') {
    return s;
  }
  return s.replace(/\+/g, '').trim();
}

import {
  beginToolMount,
  loadPersistedRoute,
  recordDiagnostic,
  savePersistedRoute,
  setToolRuntimeState,
  TOOL_STATES,
} from '../core/stability-manager.js';

const lazyModuleCache = new Map();
function lazyImport(specifier) {
  if (!lazyModuleCache.has(specifier)) {
    const p = import(specifier).catch((err) => {
      // Evict rejected promise so subsequent Retry attempts can re-import cleanly
      lazyModuleCache.delete(specifier);
      recordDiagnostic(specifier, err, { category: 'Module Loading Error' });
      throw err;
    });
    lazyModuleCache.set(specifier, p);
  }
  return lazyModuleCache.get(specifier);
}
async function loadDualModeSwitcher() {
  const mod = await lazyImport('./ai-mode-ui.js');
  return mod.mountDualModeSwitcher;
}
function buildCsvString(headers, rows) {
  const esc = (v) => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.map(esc).join(',')];
  for (const r of rows) {
    lines.push(r.map(esc).join(','));
  }
  return '\uFEFF' + lines.join('\r\n');
}
import {
  resolveLanguagePreference,
  localizeCategory,
  localizeTool,
  HERO_BANNER_BN,
  translatePhrase,
  localizeDomTree,
} from '../core/i18n.js';

let settings = null;
let stats = null;
let records = [];
let activeCategory = 'All';
let selectedIds = new Set();
let bizExtractorMounted = false;
let b2bEnrichmentMounted = false;
let emailVerifierMounted = false;
let advancedEmailFinderMounted = false;
let excelDedupeMounted = false;
let identityGeneratorMounted = false;
let linkBridgeMounted = false;
let bulkSearchMounted = false;
let activeModalToolId = null;
let currentViewName = 'overview';
let dirtyViews = { overview: true, launcher: true, workspace: true, activity: true };
let lastAppliedLang = 'en';
let backups = [];
let latestLogs = [];

function getEffectiveLang() {
  return resolveLanguagePreference(settings?.general?.language);
}

const DASHBOARD_I18N = {
  en: {
    closeMenu: '← Close',
    workspaceGroup: 'Workspace',
    home: 'Home',
    toolLauncher: 'Tool Launcher',
    dataWorkspace: 'Data Workspace',
    businessResearch: 'Business Research',
    additionalTools: 'Additional Tools',
    resources: 'Resources',
    userManual: 'User Manual',
    settingsAndTools: 'Settings & Tools',
    byAuthor: 'By Bikash Ahammed',
    brandTitle: 'Advance Toolkit',
    syncBtn: 'Sync',
    recentlyUsedTools: 'Recently Used Tools',
    recentlyUsedDesc: 'Quick access to your 5 most recent research tools.',
    viewAllToolsBtn: 'View All Tools →',
    allTools: 'All Tools',
  },
  bn: {
    closeMenu: '← বন্ধ করুন',
    workspaceGroup: 'ওয়ার্কস্পেস',
    home: 'হোম',
    toolLauncher: 'টুল লঞ্চার',
    dataWorkspace: 'ডেটা ওয়ার্কস্পেস',
    businessResearch: 'বিজনেস রিসার্চ',
    additionalTools: 'অতিরিক্ত টুল',
    resources: 'রিসোর্স',
    userManual: 'ব্যবহার নির্দেশিকা',
    settingsAndTools: 'সেটিংস ও টুলস',
    byAuthor: 'বিকাশ আহমেদ',
    brandTitle: 'অ্যাডভান্স টুলকিট',
    syncBtn: 'সিঙ্ক',
    recentlyUsedTools: 'সাম্প্রতিক ব্যবহৃত টুলস',
    recentlyUsedDesc: 'সর্বশেষ ব্যবহৃত ৫টি টুলে দ্রুত প্রবেশ করুন।',
    viewAllToolsBtn: 'সব টুল দেখুন →',
    allTools: 'সব টুল',
  },
};

const localizedObservers = new WeakSet();
function ensureSectionLocalized(sectionEl) {
  if (!sectionEl) return;
  const effLang = getEffectiveLang();
  if (effLang !== 'en' || sectionEl.dataset.i18nLang === 'bn') {
    localizeDomTree(sectionEl, effLang);
    sectionEl.dataset.i18nLang = effLang;
  }
  if (typeof MutationObserver !== 'undefined' && !localizedObservers.has(sectionEl)) {
    localizedObservers.add(sectionEl);
    let timer = null;
    let isLocalizing = false;
    const obs = new MutationObserver(() => {
      if (isLocalizing) return;
      const langNow = getEffectiveLang();
      if (langNow === 'en' && sectionEl.dataset.i18nLang !== 'bn') return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        if (sectionEl.style.display !== 'none' && !isLocalizing) {
          isLocalizing = true;
          try {
            const l = getEffectiveLang();
            localizeDomTree(sectionEl, l);
            sectionEl.dataset.i18nLang = l;
          } finally {
            isLocalizing = false;
          }
        }
      }, 180);
    });
    obs.observe(sectionEl, { childList: true, subtree: true });
  }
}

function applyDashboardLanguage() {
  const effLang = getEffectiveLang();
  const dict = DASHBOARD_I18N[effLang] || DASHBOARD_I18N.en;
  document.querySelectorAll('[data-i18n]').forEach((node) => {
    const k = node.getAttribute('data-i18n');
    if (k && dict[k]) node.textContent = dict[k];
  });
  const searchInp = document.getElementById('globalToolSearch');
  if (searchInp) {
    searchInp.placeholder = effLang === 'bn'
      ? 'টুলস, ফিচার ও সেটিংস খুঁজুন...'
      : 'Search tools, features and settings...';
  }
  const brandSub = document.querySelector('.brand-sub');
  if (brandSub) {
    brandSub.textContent = effLang === 'bn' ? 'ক্রোম রিসার্চ স্যুট' : 'Chrome Research Suite';
  }
  document.querySelectorAll('#categoryFilters button').forEach((btn) => {
    const cat = btn.dataset.category || '';
    if (cat === 'All') {
      btn.textContent = effLang === 'bn' ? 'সব সক্রিয় টুল' : 'All Enabled';
    } else if (cat) {
      btn.textContent = localizeCategory(cat, effLang);
    }
  });
  const wsCatSel = document.getElementById('workspaceCategoryFilter');
  if (wsCatSel) {
    Array.from(wsCatSel.options).forEach((opt) => {
      if (opt.value === 'All') opt.textContent = effLang === 'bn' ? 'সব ক্যাটাগরি' : 'All Categories';
      else opt.textContent = localizeCategory(opt.value, effLang);
    });
  }
  if (effLang !== 'en' || lastAppliedLang !== 'en') {
    const sidebarEl = document.getElementById('sidebarDrawer');
    const overviewEl = document.getElementById('view-overview');
    const launcherEl = document.getElementById('view-launcher');
    const workspaceEl = document.getElementById('view-workspace');
    const footerEl = document.querySelector('footer.footer');
    if (sidebarEl) localizeDomTree(sidebarEl, effLang);
    if (overviewEl && currentViewName === 'overview') {
      localizeDomTree(overviewEl, effLang);
      overviewEl.dataset.i18nLang = effLang;
    }
    if (launcherEl && currentViewName === 'launcher') {
      localizeDomTree(launcherEl, effLang);
      launcherEl.dataset.i18nLang = effLang;
    }
    if (workspaceEl && currentViewName === 'workspace') {
      localizeDomTree(workspaceEl, effLang);
      workspaceEl.dataset.i18nLang = effLang;
    }
    if (footerEl) localizeDomTree(footerEl, effLang);
  }
  lastAppliedLang = effLang;
}

function getActiveScopeToolId() {
  if (activeModalToolId) return activeModalToolId;
  if (currentViewName === 'business-extractor') return 'business-info-extractor';
  if (currentViewName === 'b2b-enrichment') return 'b2b-lead-enrichment';
  if (currentViewName === 'email-verifier') return 'email-verification-tool';
  if (currentViewName === 'advanced-email-finder') return 'advanced-email-finder';
  if (currentViewName === 'excel-dedupe') return 'advanced-excel-duplicate-remover';
  if (currentViewName === 'identity-generator') return 'advanced-identity-generator';
  if (currentViewName === 'linkbridge-launcher') return 'linkbridge-linkedin-launcher';
  if (currentViewName === 'bulk-search') return 'bulk-search';
  return null;
}

function applyFeatureToggles(settingsOrToggles, scopeToolId = getActiveScopeToolId()) {
  const ft =
    settingsOrToggles && settingsOrToggles.featureToggles
      ? resolveToolFeatureToggles(settingsOrToggles, scopeToolId)
      : { ...DEFAULT_FEATURE_TOGGLES, ...(settingsOrToggles || {}) };
  const root = document.documentElement;
  root.classList.toggle('hide-extra-save', ft.showSaveToWorkspaceBtn === false);
  root.classList.toggle('hide-extra-excel', ft.showCopyExcelBtn === false);
  root.classList.toggle('hide-extra-export', ft.showExportFileBtns === false);
  root.classList.toggle('hide-extra-filters', ft.showResultFilterBars === false);
  root.dataset.stripPlusPhone = ft.stripPlusFromPhoneCopy === false ? 'false' : 'true';
  const insightsSection = document.getElementById('overviewInsightsSection');
  if (insightsSection) {
    insightsSection.style.display = ft.showHomeAnalytics === false ? 'none' : '';
  }
}

function makeEl(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}

function buildTable(headers, rows) {
  const wrap = makeEl('div', 'table-wrap');
  wrap.style.maxHeight = '340px';
  wrap.style.overflow = 'auto';
  const table = document.createElement('table');
  const thead = document.createElement('thead');
  const htr = document.createElement('tr');
  headers.forEach((h) => htr.appendChild(makeEl('th', '', h)));
  thead.appendChild(htr);
  const tbody = document.createElement('tbody');

  if (!rows.length) {
    const tr = document.createElement('tr');
    const td = makeEl('td', '', 'No matching rows.');
    td.colSpan = headers.length;
    td.style.textAlign = 'center';
    td.style.color = 'var(--text-muted)';
    td.style.padding = '22px';
    tr.appendChild(td);
    tbody.appendChild(tr);
  } else {
    rows.forEach((row) => {
      const tr = document.createElement('tr');
      row.forEach((cell) => {
        const td = document.createElement('td');
        if (cell instanceof HTMLElement) {
          td.appendChild(cell);
        } else {
          td.textContent = cell === undefined || cell === null ? '' : String(cell);
        }
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
  }

  table.append(thead, tbody);
  wrap.appendChild(table);
  return wrap;
}

function syncDataSaverButton(currentSettings) {
  const ds = currentSettings?.dataSaver && typeof currentSettings.dataSaver === 'object' ? currentSettings.dataSaver : null;
  const enabled = ds && typeof ds.enabled === 'boolean'
    ? ds.enabled
    : currentSettings?.general?.dataSaverMode !== false;
  if (typeof window !== 'undefined') {
    window.__tkDataSaverConfig = {
      enabled,
      profile: enabled ? 'balanced' : 'standard',
      maxHtmlKb: enabled ? 64 : 320,
      maxFbHeadKb: enabled ? 48 : 128,
      stopAfterHead: true,
      stopOnLoginWall: true,
      cacheTtlMinutes: 0,
      offlineFirstMode: false,
      skipDuplicateLiveChecks: true,
      profileShortUrlLiveFetch: true,
      keepToolsCached: true,
      maxParallelRequests: enabled ? 1 : 2,
      autoCacheSessionUrls: false,
      showKbUsageInTools: enabled,
      singleRequestOnly: true,
    };
  }
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.dataset.dataSaver = enabled ? 'true' : 'false';
  }
  const btn = document.getElementById('topbarDataSaverBtn');
  if (!btn) return;
  btn.classList.toggle('is-active', enabled);
  btn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
  btn.title = enabled ? 'Data Saver: On' : 'Data Saver: Off';
  const lbl = btn.querySelector('.datasaver-label');
  if (lbl) {
    lbl.textContent = enabled ? 'Data Saver On' : 'Data Saver Off';
  }
  try {
    window.dispatchEvent(new CustomEvent('tk:data-saver-changed', { detail: { enabled, config: window.__tkDataSaverConfig } }));
  } catch { /* ignore */ }
}

function applyTheme(themeOrSettings) {
  if (themeOrSettings && typeof themeOrSettings === 'object') {
    applyAppearanceToDocument(themeOrSettings);
    syncDataSaverButton(themeOrSettings);
    return;
  }
  document.documentElement.classList.add('dark');
  document.documentElement.dataset.theme = 'dark';
}

function showToast(msg, ms = 3500) {
  const c = document.getElementById('toastContainer');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  c.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

function downloadFile(filename, content, mime = 'text/plain') {
  compatDownloadBlob(filename, content, mime);
}

function downloadBinaryFile(filename, bytes, mime = 'application/octet-stream') {
  compatDownloadBlob(filename, bytes, mime);
}

function sendBgMessage(payload) {
  return new Promise((resolve, reject) => {
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) {
      reject(new Error('Chrome runtime API is unavailable outside the extension context.'));
      return;
    }
    chrome.runtime.sendMessage(payload, (resp) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      if (!resp || !resp.ok) {
        reject(new Error((resp && resp.error) || 'Background action failed'));
        return;
      }
      resolve(resp);
    });
  });
}

async function copyTextToClipboard(text) {
  if (!text) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

function renderInlineMountError(container, toolId, err, retryFn) {
  const diag = recordDiagnostic(toolId, err);
  container.innerHTML = '';
  const box = document.createElement('div');
  box.style.cssText =
    'margin:18px auto;max-width:560px;padding:18px;border-radius:14px;border:1px solid rgba(244,63,94,0.45);background:rgba(127,29,29,0.28);color:#ffe4e6;font-family:inherit;text-align:center;';
  const cat = document.createElement('div');
  cat.style.cssText = 'font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#fda4af;margin-bottom:6px;';
  cat.textContent = diag.category;
  const title = document.createElement('div');
  title.style.cssText = 'font-size:15px;font-weight:800;margin-bottom:6px;';
  title.textContent = 'This tool failed to load — you stayed on this page.';
  const msg = document.createElement('div');
  msg.style.cssText = 'font-size:12px;opacity:0.9;margin-bottom:14px;word-break:break-word;';
  msg.textContent = diag.message;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = 'Retry Tool';
  btn.style.cssText =
    'padding:8px 16px;border-radius:10px;border:1px solid rgba(251,113,133,0.6);background:#e11d48;color:#fff;font-size:12px;font-weight:700;cursor:pointer;';
  btn.addEventListener('click', () => {
    void retryFn();
  });
  box.append(cat, title, msg, btn);
  container.appendChild(box);
}

async function safeMountToolView(toolId, containerId, isMounted, setMounted, mountFn) {
  if (isMounted()) return;
  const container = document.getElementById(containerId);
  if (!container) return;
  if (!beginToolMount(toolId)) return;
  setToolRuntimeState(toolId, TOOL_STATES.LOADING);
  if (!container.children.length) {
    const loader = document.createElement('div');
    loader.style.cssText = 'padding:28px;text-align:center;font-size:13px;font-weight:700;opacity:0.8;';
    loader.textContent = 'Loading tool interface… you will remain on this tool page.';
    container.appendChild(loader);
  }
  try {
    await mountFn(container);
    setMounted(true);
    setToolRuntimeState(toolId, TOOL_STATES.READY);
  } catch (err) {
    setMounted(false);
    setToolRuntimeState(toolId, TOOL_STATES.FAILED, {
      error: err instanceof Error ? err.message : String(err),
    });
    renderInlineMountError(container, toolId, err, () =>
      safeMountToolView(toolId, containerId, isMounted, setMounted, mountFn)
    );
  }
}

async function ensureBizExtractorMounted() {
  return safeMountToolView(
    'business-info-extractor',
    'view-business-extractor',
    () => bizExtractorMounted,
    (v) => { bizExtractorMounted = v; },
    async (container) => {
      const { mountBusinessInfoExtractorExtension } = await lazyImport('./business-extractor-ui.js');
      await mountBusinessInfoExtractorExtension({
        container,
        executeToolWithGuard,
        recordToolExecution,
        sendBgMessage,
        saveRecords,
        refreshData,
        copyTextToClipboard,
        downloadFile,
        showToast,
        getSettings: () => settings,
        onClose: () => switchView('overview'),
      });
    }
  );
}

async function ensureB2BEnrichmentMounted() {
  return safeMountToolView(
    'b2b-lead-enrichment',
    'view-b2b-enrichment',
    () => b2bEnrichmentMounted,
    (v) => { b2bEnrichmentMounted = v; },
    async (container) => {
      const { mountB2BEnrichmentExtensionUI } = await lazyImport('./b2b-enrichment-ui.js');
      await mountB2BEnrichmentExtensionUI({
        container,
        executeToolWithGuard,
        recordToolExecution: async (...args) => {
          stats = await recordToolExecution(...args);
          return stats;
        },
        sendBgMessage,
        saveRecords,
        refreshData,
        copyTextToClipboard,
        downloadFile,
        downloadBinaryFile,
        showToast,
        getSettings: () => settings,
        onBackToTools: () => switchView('launcher'),
      });
    }
  );
}

async function ensureEmailVerifierMounted() {
  return safeMountToolView(
    'email-verification-tool',
    'view-email-verifier',
    () => emailVerifierMounted,
    (v) => { emailVerifierMounted = v; },
    async (container) => {
      const { mountEmailVerifierExtensionUI } = await lazyImport('./email-verifier-ui.js');
      await mountEmailVerifierExtensionUI({
        container,
        executeToolWithGuard,
        recordToolExecution: async (...args) => {
          stats = await recordToolExecution(...args);
          return stats;
        },
        sendBgMessage,
        saveRecords,
        refreshData,
        copyTextToClipboard,
        downloadFile,
        downloadBinaryFile,
        showToast,
        getSettings: () => settings,
        onBackToTools: () => switchView('launcher'),
      });
    }
  );
}

async function ensureAdvancedEmailFinderMounted() {
  return safeMountToolView(
    'advanced-email-finder',
    'view-advanced-email-finder',
    () => advancedEmailFinderMounted,
    (v) => { advancedEmailFinderMounted = v; },
    async (container) => {
      const { mountAdvancedEmailFinderExtensionUI } = await lazyImport('./advanced-email-finder-ui.js');
      await mountAdvancedEmailFinderExtensionUI({
        container,
        executeToolWithGuard,
        recordToolExecution: async (...args) => {
          stats = await recordToolExecution(...args);
          return stats;
        },
        sendBgMessage,
        saveRecords,
        refreshData,
        copyTextToClipboard,
        downloadFile,
        downloadBinaryFile,
        showToast,
        getSettings: () => settings,
        onBackToTools: () => switchView('launcher'),
      });
    }
  );
}

async function ensureExcelDedupeMounted() {
  return safeMountToolView(
    'advanced-excel-duplicate-remover',
    'view-excel-dedupe',
    () => excelDedupeMounted,
    (v) => { excelDedupeMounted = v; },
    async (container) => {
      const { mountExcelDuplicateRemoverExtensionUI } = await lazyImport('./excel-duplicate-remover-ui.js');
      await mountExcelDuplicateRemoverExtensionUI({
        container,
        executeToolWithGuard,
        recordToolExecution: async (...args) => {
          stats = await recordToolExecution(...args);
          return stats;
        },
        copyTextToClipboard,
        downloadFile,
        downloadBinaryFile,
        showToast,
        getSettings: () => settings,
        onBackToTools: () => switchView('launcher'),
      });
    }
  );
}

async function ensureIdentityGeneratorMounted() {
  return safeMountToolView(
    'advanced-identity-generator',
    'view-identity-generator',
    () => identityGeneratorMounted,
    (v) => { identityGeneratorMounted = v; },
    async (container) => {
      const { mountIdentityGeneratorExtensionUI } = await lazyImport('./identity-ui.js');
      await mountIdentityGeneratorExtensionUI({
        container,
        executeToolWithGuard,
        recordToolExecution: async (...args) => {
          stats = await recordToolExecution(...args);
          return stats;
        },
        copyTextToClipboard,
        downloadFile,
        downloadBinaryFile,
        showToast,
        onBackToTools: () => switchView('launcher'),
      });
    }
  );
}

async function ensureLinkBridgeMounted() {
  return safeMountToolView(
    'linkbridge-linkedin-launcher',
    'view-linkbridge-launcher',
    () => linkBridgeMounted,
    (v) => { linkBridgeMounted = v; },
    async (container) => {
      const { mountLinkBridgeExtensionUI } = await lazyImport('./linkbridge-ui.js');
      await mountLinkBridgeExtensionUI({
        container,
        executeToolWithGuard,
        recordToolExecution: async (...args) => {
          stats = await recordToolExecution(...args);
          return stats;
        },
        sendBgMessage,
        copyTextToClipboard,
        downloadFile,
        downloadBinaryFile,
        showToast,
        getSettings: () => settings,
        onBackToTools: () => switchView('launcher'),
      });
    }
  );
}

async function ensureBulkSearchMounted() {
  return safeMountToolView(
    'bulk-search',
    'view-bulk-search',
    () => bulkSearchMounted,
    (v) => { bulkSearchMounted = v; },
    async (container) => {
      const { mountBulkSearchExtensionUI } = await lazyImport('./bulk-search-ui.js');
      await mountBulkSearchExtensionUI({
        container,
        executeToolWithGuard,
        recordToolExecution: async (...args) => {
          stats = await recordToolExecution(...args);
          return stats;
        },
        sendBgMessage,
        saveRecords,
        refreshData,
        copyTextToClipboard,
        downloadFile,
        showToast,
        getSettings: () => settings,
      });
    }
  );
}

const DEFAULT_POPULAR_ORDER = [
  'business-info-extractor',
  'bulk-search',
  'linkbridge-linkedin-launcher',
  'email-verification-tool',
  'b2b-lead-enrichment',
];

function getTopMostUsedTools(limit = 3, excludeToolId = null) {
  const enabledTools = TOOL_DEFINITIONS.filter(
    (t) => !settings || settings.enabledTools[t.id] !== false
  );
  const usageCounts = (stats && stats.toolUsageCounts) || {};
  const recentList = (stats && Array.isArray(stats.recentlyUsed)) ? stats.recentlyUsed : [];
  const ranked = [...enabledTools].sort((a, b) => {
    const countDiff = (usageCounts[b.id] || 0) - (usageCounts[a.id] || 0);
    if (countDiff !== 0) return countDiff;
    const recA = recentList.indexOf(a.id);
    const recB = recentList.indexOf(b.id);
    if (recA !== -1 || recB !== -1) {
      if (recA === -1) return 1;
      if (recB === -1) return -1;
      return recA - recB;
    }
    const defA = DEFAULT_POPULAR_ORDER.indexOf(a.id);
    const defB = DEFAULT_POPULAR_ORDER.indexOf(b.id);
    if (defA !== -1 || defB !== -1) {
      if (defA === -1) return 1;
      if (defB === -1) return -1;
      return defA - defB;
    }
    return 0;
  });
  const filtered = excludeToolId
    ? ranked.filter((t) => t.id !== excludeToolId)
    : ranked;
  const pool = filtered.length ? filtered : ranked;
  return pool.slice(0, limit);
}

function createUniversalToolTopBar(currentToolId) {
  const effLang = getEffectiveLang();
  const bar = makeEl('div', 'tool-page-topbar');
  const navBtns = makeEl('div', 'tool-nav-btns');

  const backToolsBtn = makeEl(
    'button',
    'btn tool-back-tools-btn',
    effLang === 'bn' ? '← সব টুলে ফিরে যান' : '← Back to All Tools'
  );
  backToolsBtn.type = 'button';
  backToolsBtn.addEventListener('click', () => {
    activeModalToolId = null;
    switchView('launcher');
  });

  navBtns.appendChild(backToolsBtn);
  bar.appendChild(navBtns);

  const [topNext] = getTopMostUsedTools(1, currentToolId);
  if (topNext) {
    const locNext = localizeTool(topNext, effLang);
    const nextLabel = effLang === 'bn'
      ? `সর্বাধিক ব্যবহৃত: ${locNext.name} →`
      : `Most Used: ${locNext.name} →`;
    const nextBtn = makeEl('button', 'btn tool-most-used-btn', nextLabel);
    nextBtn.type = 'button';
    nextBtn.addEventListener('click', () => openToolPage(topNext));
    bar.appendChild(nextBtn);
  }

  return bar;
}

function attachUniversalToolTopBar(sectionEl, currentToolId) {
  if (!sectionEl) return;
  const existing = sectionEl.querySelector('.tool-page-topbar');
  if (existing) existing.remove();
  sectionEl.prepend(createUniversalToolTopBar(currentToolId));
  ensureSectionLocalized(sectionEl);
}

function renderAboutManual() {
  const container = document.getElementById('view-about');
  if (!container) return;
  container.innerHTML = '';
  const effLang = getEffectiveLang();

  const shell = makeEl('div', 'about-shell');

  const introCard = makeEl('div', 'card');
  const h2 = makeEl(
    'h2',
    '',
    effLang === 'bn'
      ? 'অ্যাডভান্স টুলকিট — ব্যবহার নির্দেশিকা ও ফিচার গাইড'
      : 'Advance Toolkit — User Manual & Feature Guide'
  );
  h2.style.fontSize = '18px';
  h2.style.fontWeight = '800';
  h2.style.marginBottom = '8px';

  const lead = makeEl(
    'p',
    '',
    effLang === 'bn'
      ? `অ্যাডভান্স টুলকিট হলো বিকাশ আহমেদ নির্মিত একটি আধুনিক Chrome এক্সটেনশন ও ওয়েব রিসার্চ স্যুট। এতে লিঙ্ক রিসার্চ, ওয়েবসাইট রিসার্চ, বিজনেস রিসার্চ, ডেটা ম্যানেজমেন্ট ও সিকিউরিটি মিলিয়ে মোট ${TOOL_DEFINITIONS.length}টি টুল রয়েছে — এক ক্লিকে এক্সেল কপি, CSV/XLSX/TXT/JSON এক্সপোর্ট, B2B লিড এনরিচমেন্ট এবং অফলাইন 2FA অ্যানালাইজার সহ।`
      : `Advance Toolkit is a modular Chrome Extension & web research suite created by Bikash Ahammed. It brings ${TOOL_DEFINITIONS.length} specialized research, verification, and security tools together across Link Research, Website Research, Business Research, Data Management, and Security & Auth — complete with one-click Excel TSV copy, CSV/XLSX/TXT/JSON exports, B2B lead enrichment, email deliverability verification, local 2FA TOTP/QR analysis, and a central Data Workspace.`
  );
  lead.style.fontSize = '13px';
  lead.style.color = 'var(--text-secondary)';
  lead.style.lineHeight = '1.6';

  const quickSteps = makeEl('div', 'summary-strip-4');
  quickSteps.style.marginTop = '14px';
  (effLang === 'bn'
    ? [
        ['১. টুল বেছে নিন', 'সব টুল মেনু অথবা উপরের সার্চ বার থেকে যেকোনো টুল খুলুন।', '#4f46e5'],
        ['২. ইনপুট বা ট্যাব দিন', 'বাল্ক URL পেস্ট করুন, খোলা ব্রাউজার ট্যাব বাছুন বা CSV আপলোড করুন।', '#0891b2'],
        ['৩. ফলাফল ও ফিল্টার দেখুন', 'পরিষ্কার টেবিল, কার্ড, স্কোর ও ফিল্টার ব্যবহার করে তথ্য যাচাই করুন।', '#059669'],
        ['৪. এক্সেল কপি / এক্সপোর্ট', 'Copy for Excel বাটনে ক্লিক করে সরাসরি Excel বা Sheets-এ পেস্ট করুন।', '#d97706'],
      ]
    : [
        ['1. Pick a Tool', 'Use Tool Launcher or Tools Menu in the header to open any module.', '#4f46e5'],
        ['2. Enter Input or Tab', 'Paste bulk URLs, pick an active browser tab, or upload CSV rows.', '#0891b2'],
        ['3. Review & Filter', 'Inspect structured tables, cards, scores, and evidence without raw code clutter.', '#059669'],
        ['4. Copy for Excel / Export', 'Click Copy for Excel on any tool to paste directly into Google Sheets or Excel.', '#d97706'],
      ]
  ).forEach(([t, d, col]) => {
    const chip = makeEl('div', 'summary-chip');
    chip.style.borderTop = `3px solid ${col}`;
    const lbl = makeEl('div', '', t);
    lbl.style.fontWeight = '700';
    lbl.style.fontSize = '13px';
    lbl.style.marginBottom = '4px';
    const desc = makeEl('div', '', d);
    desc.style.fontSize = '12px';
    desc.style.color = 'var(--text-secondary)';
    chip.append(lbl, desc);
    quickSteps.appendChild(chip);
  });

  introCard.append(h2, lead, quickSteps);
  shell.appendChild(introCard);

  const toolsCard = makeEl('div', 'card');
  const th = makeEl(
    'h3',
    '',
    effLang === 'bn'
      ? `সম্পূর্ণ টুল তালিকা (${TOOL_DEFINITIONS.length}টি টুল)`
      : `Complete Tool Reference (${TOOL_DEFINITIONS.length} Tools)`
  );
  th.style.fontSize = '15px';
  th.style.fontWeight = '700';
  th.style.marginBottom = '12px';
  toolsCard.appendChild(th);

  const grid = makeEl('div', 'about-tools-grid');
  TOOL_DEFINITIONS.forEach((tool) => {
    const loc = localizeTool(tool, effLang);
    const item = makeEl('div', 'ext-result-card');
    const hdr = makeEl('div', 'tool-card-header');
    const badge = makeEl('div', 'tool-icon-badge');
    applyGlowBadgeStyle(badge, tool.id, tool.accent || '#4f46e5');
    badge.appendChild(createToolSvgElement(tool.id, 17));
    const titleWrap = makeEl('div');
    const nameEl = makeEl('div', '', loc.name);
    nameEl.style.fontWeight = '700';
    nameEl.style.fontSize = '13px';
    const catEl = makeEl('div', '', localizeCategory(tool.category, effLang));
    catEl.style.fontSize = '11px';
    catEl.style.color = 'var(--text-muted)';
    titleWrap.append(nameEl, catEl);
    hdr.append(badge, titleWrap);

    const bodyTxt = makeEl('div', '', loc.whatItDoes);
    bodyTxt.style.fontSize = '12px';
    bodyTxt.style.color = 'var(--text-secondary)';
    bodyTxt.style.lineHeight = '1.45';

    const openBtn = makeEl('button', 'btn btn-primary', effLang === 'bn' ? 'টুল খুলুন' : 'Open Tool');
    openBtn.type = 'button';
    openBtn.style.alignSelf = 'flex-start';
    openBtn.style.marginTop = '4px';
    openBtn.addEventListener('click', () => openToolModal(tool));

    item.append(hdr, bodyTxt, openBtn);
    grid.appendChild(item);
  });
  toolsCard.appendChild(grid);
  shell.appendChild(toolsCard);
  container.appendChild(shell);
}

function setSidebarOpen(open) {
  const drawer = document.getElementById('sidebarDrawer');
  const backdrop = document.getElementById('sidebarBackdrop');
  const openBtn = document.getElementById('sidebarOpenBtn');
  if (drawer) {
    drawer.classList.toggle('is-open', open);
    drawer.setAttribute('aria-hidden', String(!open));
  }
  if (backdrop) {
    backdrop.classList.toggle('is-open', open);
  }
  if (openBtn) {
    openBtn.setAttribute('aria-expanded', String(open));
  }
}

function switchView(viewName) {
  const viewGuardMap = {
    'business-extractor': 'business-info-extractor',
    'b2b-enrichment': 'b2b-lead-enrichment',
    'email-verifier': 'email-verification-tool',
    'advanced-email-finder': 'advanced-email-finder',
    'excel-dedupe': 'advanced-excel-duplicate-remover',
    'identity-generator': 'advanced-identity-generator',
    'linkbridge-launcher': 'linkbridge-linkedin-launcher',
    'bulk-search': 'bulk-search',
  };
  const guardedToolId = viewGuardMap[viewName];
  if (guardedToolId && settings && settings.enabledTools[guardedToolId] === false) {
    const guardedTool = TOOL_DEFINITIONS.find((t) => t.id === guardedToolId);
    showToast(guardedTool ? guardedTool.whenDisabled : 'This tool is disabled in Settings.');
    setSidebarOpen(false);
    return;
  }
  if (viewName !== 'tool-page') {
    activeModalToolId = null;
  }
  currentViewName = viewName;
  savePersistedRoute(viewName, activeModalToolId);
  [
    'overview',
    'launcher',
    'workspace',
    'business-extractor',
    'b2b-enrichment',
    'email-verifier',
    'advanced-email-finder',
    'excel-dedupe',
    'identity-generator',
    'linkbridge-launcher',
    'bulk-search',
    'tool-page',
    'about',
  ].forEach((v) => {
    const el = document.getElementById(`view-${v}`);
    if (el) el.style.display = v === viewName ? 'block' : 'none';
  });
  document.querySelectorAll('.nav-btn[data-view]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === viewName);
  });
  const effLang = getEffectiveLang();
  const activeToolObj = activeModalToolId
    ? TOOL_DEFINITIONS.find((t) => t.id === activeModalToolId)
    : null;
  const locToolName = (id, fallback) => {
    const found = TOOL_DEFINITIONS.find((t) => t.id === id);
    return found ? localizeTool(found, effLang).name : fallback;
  };
  const titles = effLang === 'bn'
    ? {
        overview: 'অ্যাডভান্স টুলকিট',
        launcher: 'সব টুল',
        workspace: 'ডেটা ওয়ার্কস্পেস',
        'business-extractor': locToolName('business-info-extractor', 'বিজনেস ইনফো'),
        'b2b-enrichment': locToolName('b2b-lead-enrichment', 'B2B লিড এনরিচমেন্ট'),
        'email-verifier': locToolName('email-verification-tool', 'ইমেইল ভেরিফিকেশন টুল'),
        'advanced-email-finder': locToolName('advanced-email-finder', 'অ্যাডভান্সড ইমেইল ফাইন্ডার'),
        'excel-dedupe': locToolName('advanced-excel-duplicate-remover', 'অ্যাডভান্সড এক্সেল ডুপ্লিকেট রিমুভার'),
        'identity-generator': locToolName('advanced-identity-generator', 'ফেক নেম জেনারেটর'),
        'linkbridge-launcher': locToolName('linkbridge-linkedin-launcher', 'LinkedIn ইন Android'),
        'bulk-search': locToolName('bulk-search', 'বাল্ক সার্চ'),
        'tool-page': activeToolObj ? localizeTool(activeToolObj, effLang).name : 'টুল ওয়ার্কস্পেস',
        about: 'ব্যবহার নির্দেশিকা',
      }
    : {
        overview: 'Advance Toolkit',
        launcher: 'All Tools',
        workspace: 'Data Workspace',
        'business-extractor': 'Business info',
        'b2b-enrichment': 'B2B Lead Enrichment',
        'email-verifier': 'Email Verification Tool',
        'advanced-email-finder': 'Advanced Email Finder',
        'excel-dedupe': 'Advanced Excel Duplicate Remover',
        'identity-generator': 'Fake name Generator',
        'linkbridge-launcher': 'LinkedIn in Android',
        'bulk-search': 'Bulk Search',
        'tool-page': activeToolObj ? activeToolObj.name : 'Tool Workspace',
        about: 'About & User Manual',
      };
  document.getElementById('viewTitle').textContent = titles[viewName] || (effLang === 'bn' ? 'অ্যাডভান্স টুলকিট' : 'Advance Toolkit');
  const bcEl = document.querySelector('.topbar-breadcrumb');
  if (bcEl) bcEl.classList.toggle('is-home-view', viewName === 'overview');
  setSidebarOpen(false);
  renderBusinessResearchMenus();
  if (viewName === 'overview' && (dirtyViews.overview || dirtyViews.activity)) {
    renderOverview();
    renderActivity(latestLogs);
    dirtyViews.overview = false;
    dirtyViews.activity = false;
  } else if (viewName === 'launcher' && dirtyViews.launcher) {
    renderLauncher();
    dirtyViews.launcher = false;
  } else if (viewName === 'workspace' && dirtyViews.workspace) {
    renderWorkspace();
    dirtyViews.workspace = false;
  }
  applyDashboardLanguage();
  if (settings) {
    applyFeatureToggles(settings, getActiveScopeToolId());
  }
  if (viewName === 'business-extractor') {
    ensureBizExtractorMounted().then(() => {
      attachUniversalToolTopBar(document.getElementById('view-business-extractor'), 'business-info-extractor');
    });
  } else if (viewName === 'b2b-enrichment') {
    ensureB2BEnrichmentMounted().then(() => {
      attachUniversalToolTopBar(document.getElementById('view-b2b-enrichment'), 'b2b-lead-enrichment');
    });
  } else if (viewName === 'email-verifier') {
    ensureEmailVerifierMounted().then(() => {
      attachUniversalToolTopBar(document.getElementById('view-email-verifier'), 'email-verification-tool');
    });
  } else if (viewName === 'advanced-email-finder') {
    ensureAdvancedEmailFinderMounted().then(() => {
      attachUniversalToolTopBar(document.getElementById('view-advanced-email-finder'), 'advanced-email-finder');
    });
  } else if (viewName === 'excel-dedupe') {
    ensureExcelDedupeMounted().then(() => {
      attachUniversalToolTopBar(document.getElementById('view-excel-dedupe'), 'advanced-excel-duplicate-remover');
    });
  } else if (viewName === 'identity-generator') {
    ensureIdentityGeneratorMounted().then(() => {
      attachUniversalToolTopBar(document.getElementById('view-identity-generator'), 'advanced-identity-generator');
    });
  } else if (viewName === 'linkbridge-launcher') {
    ensureLinkBridgeMounted().then(() => {
      attachUniversalToolTopBar(document.getElementById('view-linkbridge-launcher'), 'linkbridge-linkedin-launcher');
    });
  } else if (viewName === 'bulk-search') {
    ensureBulkSearchMounted().then(() => {
      attachUniversalToolTopBar(document.getElementById('view-bulk-search'), 'bulk-search');
    });
  } else if (viewName === 'about') {
    renderAboutManual();
  }
  if (guardedToolId || viewName === 'tool-page') {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function openBusinessResearchTool(tool) {
  openToolPage(tool);
}

const ADDITIONAL_TOOL_IDS = ['advanced-email-finder', 'advanced-excel-duplicate-remover', 'advanced-identity-generator', 'linkbridge-linkedin-launcher'];
let lastBusinessMenusKey = '';

function renderBusinessResearchMenus() {
  const effLang = getEffectiveLang();
  const bizTools = TOOL_DEFINITIONS.filter(
    (t) =>
      t.category === 'Business Research' &&
      !ADDITIONAL_TOOL_IDS.includes(t.id) &&
      (!settings || settings.enabledTools[t.id] !== false)
  );
  const topAdditionalTools = getTopMostUsedTools(3, 'business-info-extractor');
  const currentActiveToolId = getActiveScopeToolId();

  const nextMenuKey = [
    effLang,
    bizTools.map((t) => t.id).join(','),
    topAdditionalTools.map((t) => t.id).join(','),
  ].join('|');

  const sideWrap = document.getElementById('sidebarBusinessResearchTools');
  const sideAdditionalWrap = document.getElementById('sidebarAdditionalTools');

  if (nextMenuKey === lastBusinessMenusKey) {
    if (sideWrap) {
      sideWrap.querySelectorAll('.nav-btn[data-tool-id]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.toolId === currentActiveToolId);
      });
    }
    if (sideAdditionalWrap) {
      sideAdditionalWrap.querySelectorAll('.nav-btn[data-tool-id]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.toolId === currentActiveToolId);
      });
    }
    return;
  }
  lastBusinessMenusKey = nextMenuKey;

  if (sideWrap) {
    sideWrap.innerHTML = '';
    bizTools.forEach((t) => {
      const loc = localizeTool(t, effLang);
      const isActive = currentActiveToolId === t.id;
      const btn = makeEl('button', `nav-btn${isActive ? ' active' : ''}`);
      btn.type = 'button';
      btn.dataset.toolId = t.id;
      const inner = makeEl('span', 'nav-btn-inner');
      inner.append(createToolSvgElement(t.id, 15), makeEl('span', '', loc.name));
      btn.appendChild(inner);
      btn.addEventListener('click', () => {
        setSidebarOpen(false);
        openToolPage(t);
      });
      sideWrap.appendChild(btn);
    });
  }

  if (sideAdditionalWrap) {
    sideAdditionalWrap.innerHTML = '';
    topAdditionalTools.forEach((t) => {
      const loc = localizeTool(t, effLang);
      const isActive = currentActiveToolId === t.id;
      const btn = makeEl('button', `nav-btn${isActive ? ' active' : ''}`);
      btn.type = 'button';
      btn.dataset.toolId = t.id;
      const inner = makeEl('span', 'nav-btn-inner');
      inner.append(createToolSvgElement(t.id, 15), makeEl('span', '', loc.name));
      btn.appendChild(inner);
      btn.addEventListener('click', () => {
        setSidebarOpen(false);
        openToolPage(t);
      });
      sideAdditionalWrap.appendChild(btn);
    });
  }
}

const HERO_BANNER_SLIDES = [
  {
    id: 'ocean-cyber-blue',
    tag: 'Ocean Cyber Blue Hub',
    description:
      'Discover business leads, extract company domains, audit redirects, and manage structured research records in one glowing command workspace.',
    gradient: 'linear-gradient(125deg, #040d21 0%, #0d3282 52%, #0284c7 100%)',
    glow: 'rgba(56, 189, 248, 0.44)',
    bgImage: '../assets/themes/banner-ocean-cyber.jpg',
    isLight: false,
  },
  {
    id: 'cosmic-violet-rocket',
    tag: 'Cosmic Violet & AI Growth',
    description:
      'Switch seamlessly between fast Basic Mode and AI Mode to enrich domains, phones, social profiles, and business contacts at rocket speed.',
    gradient: 'linear-gradient(125deg, #13062b 0%, #5b21b6 54%, #ec4899 100%)',
    glow: 'rgba(192, 132, 252, 0.46)',
    bgImage: '../assets/themes/banner-cosmic-rocket.jpg',
    isLight: false,
  },
  {
    id: 'emerald-growth-target',
    tag: 'Emerald Growth & Precision',
    description:
      'Verify bulk LinkedIn profile URLs with live avatar previews, filter active vs. Not Found links, and copy clean columns straight to Excel.',
    gradient: 'linear-gradient(125deg, #031912 0%, #065f46 54%, #10b981 100%)',
    glow: 'rgba(52, 211, 153, 0.44)',
    bgImage: '../assets/themes/banner-emerald-growth.jpg',
    isLight: false,
  },
  {
    id: 'solar-amber-gold',
    tag: 'Solar Amber Executive Suite',
    description:
      'Launch high-speed bulk Google searches, clean tracking parameters, deduplicate Excel columns, and export polished XLSX or CSV reports.',
    gradient: 'linear-gradient(125deg, #190e03 0%, #92400e 52%, #f59e0b 100%)',
    glow: 'rgba(251, 191, 36, 0.46)',
    bgImage: '../assets/themes/banner-solar-amber.jpg',
    isLight: false,
  },
  {
    id: 'frost-sky-light',
    tag: 'Frost Sky Daylight Glass',
    description:
      'Ultra-clean luminous daylight research deck engineered for marathon data verification, crisp Excel sheets, and effortless readability.',
    gradient: 'linear-gradient(125deg, #e0f2fe 0%, #f0f9ff 52%, #bae6fd 100%)',
    glow: 'rgba(14, 165, 233, 0.3)',
    bgImage: '../assets/themes/banner-frost-sky.jpg',
    isLight: true,
  },
  {
    id: 'royal-nebula-indigo',
    tag: 'Royal Nebula Global Suite',
    description:
      'Command all 31 research, extraction, and verification modules inside an exclusive deep-space indigo suite crafted for Chrome Extension users.',
    gradient: 'linear-gradient(125deg, #030318 0%, #312e81 52%, #0284c7 100%)',
    glow: 'rgba(99, 102, 241, 0.5)',
    bgImage: '../assets/themes/banner-royal-nebula.jpg',
    isLight: false,
  },
];

let heroSlideIndex = 0;
let heroLastSyncedTheme = '';

function createBannerSvgIllustration(slideIndex) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 360 120');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.width = '100%';
  svg.style.maxHeight = '104px';
  svg.style.display = 'block';

  const addShape = (tag, attrs, parent = svg) => {
    const node = document.createElementNS(ns, tag);
    Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, String(v)));
    parent.appendChild(node);
    return node;
  };

  if (slideIndex === 0) {
    // Unique 1: Holographic Laptop + Orbit Globe + Rocket
    addShape('circle', { cx: 150, cy: 60, r: 42, fill: 'rgba(56,189,248,0.22)', stroke: '#7dd3fc', 'stroke-width': 1.4 });
    addShape('ellipse', { cx: 150, cy: 60, rx: 20, ry: 42, fill: 'none', stroke: '#bae6fd', 'stroke-opacity': 0.48, 'stroke-width': 1.1 });
    addShape('ellipse', { cx: 150, cy: 60, rx: 42, ry: 14, fill: 'none', stroke: '#bae6fd', 'stroke-opacity': 0.48, 'stroke-width': 1.1 });
    addShape('rect', { x: 28, y: 28, width: 76, height: 58, rx: 9, fill: 'rgba(15,23,42,0.62)', stroke: '#38bdf8', 'stroke-opacity': 0.55 });
    [
      [40, 58, 16, '#38bdf8'],
      [54, 48, 26, '#60a5fa'],
      [68, 40, 34, '#34d399'],
      [82, 50, 24, '#22d3ee'],
    ].forEach(([x, y, h, fill]) => {
      addShape('rect', { x, y, width: 8, height: h, rx: 2, fill });
    });
    addShape('rect', { x: 176, y: 34, width: 104, height: 62, rx: 8, fill: '#0f172a', stroke: '#bae6fd', 'stroke-width': 1.6 });
    addShape('polygon', { points: '164,98 292,98 304,108 152,108', fill: 'rgba(226,232,240,0.92)' });
    const txt = addShape('text', { x: 228, y: 75, 'text-anchor': 'middle', fill: '#38bdf8', 'font-size': 26, 'font-weight': 800 });
    txt.textContent = 'A';
    const rocket = addShape('g', { transform: 'translate(304, 18) rotate(22)' });
    addShape('ellipse', { cx: 12, cy: 22, rx: 9, ry: 18, fill: '#38bdf8' }, rocket);
    addShape('circle', { cx: 12, cy: 18, r: 3.5, fill: '#0f172a', stroke: '#f8fafc', 'stroke-width': 1.5 }, rocket);
    addShape('path', { d: 'M8 40 Q12 54 16 40 Z', fill: '#fb923c' }, rocket);
  } else if (slideIndex === 1) {
    // Unique 2: Purple Galaxy Rocket & Rising Sparkline Constellation
    addShape('rect', { x: 26, y: 22, width: 136, height: 76, rx: 12, fill: 'rgba(15,23,42,0.58)', stroke: '#e879f9', 'stroke-opacity': 0.55 });
    addShape('circle', { cx: 58, cy: 48, r: 12, fill: 'rgba(168,85,247,0.45)', stroke: '#f0abfc', 'stroke-width': 1.6 });
    addShape('rect', { x: 80, y: 40, width: 66, height: 7, rx: 3.5, fill: 'rgba(248,250,252,0.88)' });
    addShape('rect', { x: 80, y: 52, width: 44, height: 5, rx: 2.5, fill: 'rgba(240,171,252,0.65)' });
    addShape('rect', { x: 44, y: 74, width: 100, height: 8, rx: 4, fill: 'rgba(52,211,153,0.85)' });
    addShape('path', { d: 'M180 86 L216 62 L248 70 L292 32 L328 24', fill: 'none', stroke: '#f472b6', 'stroke-width': 3, 'stroke-linecap': 'round' });
    addShape('circle', { cx: 292, cy: 32, r: 5, fill: '#f8fafc' });
    addShape('circle', { cx: 246, cy: 60, r: 38, fill: 'rgba(168,85,247,0.2)', stroke: '#e879f9', 'stroke-dasharray': '4 4' });
    addShape('path', { d: 'M298 44 L303 55 L314 60 L303 65 L298 76 L293 65 L282 60 L293 55 Z', fill: '#fde047' });
  } else if (slideIndex === 2) {
    // Unique 3: Emerald Bullseye Target & Ascending Bars
    addShape('circle', { cx: 110, cy: 60, r: 44, fill: 'rgba(16,185,129,0.16)', stroke: '#34d399', 'stroke-width': 2 });
    addShape('circle', { cx: 110, cy: 60, r: 30, fill: 'none', stroke: '#6ee7b7', 'stroke-width': 2 });
    addShape('circle', { cx: 110, cy: 60, r: 16, fill: '#10b981', stroke: '#ecfdf5', 'stroke-width': 2 });
    addShape('line', { x1: 145, y1: 26, x2: 112, y2: 58, stroke: '#fde047', 'stroke-width': 3, 'stroke-linecap': 'round' });
    [
      [196, 72, 30, '#10b981'],
      [224, 56, 46, '#34d399'],
      [252, 42, 60, '#2dd4bf'],
      [280, 24, 78, '#6ee7b7'],
      [308, 34, 68, '#38bdf8'],
    ].forEach(([x, y, h, fill]) => {
      addShape('rect', { x, y, width: 20, height: h, rx: 5, fill });
    });
  } else if (slideIndex === 3) {
    // Unique 4: Golden Amber Isometric Cubes & Pipeline Stack
    addShape('polygon', { points: '88,24 134,42 88,60 42,42', fill: 'rgba(251,191,36,0.88)', stroke: '#fef3c7' });
    addShape('polygon', { points: '42,42 88,60 88,96 42,78', fill: 'rgba(217,119,6,0.9)' });
    addShape('polygon', { points: '134,42 88,60 88,96 134,78', fill: 'rgba(180,83,9,0.92)' });
    addShape('polygon', { points: '164,34 196,46 164,58 132,46', fill: 'rgba(253,224,71,0.85)' });
    addShape('rect', { x: 218, y: 20, width: 116, height: 22, rx: 7, fill: 'rgba(15,23,42,0.62)', stroke: '#fbbf24', 'stroke-opacity': 0.7 });
    addShape('rect', { x: 218, y: 50, width: 116, height: 22, rx: 7, fill: 'rgba(15,23,42,0.62)', stroke: '#fb923c', 'stroke-opacity': 0.7 });
    addShape('rect', { x: 218, y: 80, width: 116, height: 22, rx: 7, fill: 'rgba(15,23,42,0.62)', stroke: '#34d399', 'stroke-opacity': 0.7 });
    addShape('rect', { x: 232, y: 28, width: 68, height: 6, rx: 3, fill: '#fde68a' });
    addShape('rect', { x: 232, y: 58, width: 84, height: 6, rx: 3, fill: '#fdba74' });
    addShape('rect', { x: 232, y: 88, width: 54, height: 6, rx: 3, fill: '#6ee7b7' });
  } else {
    // Unique 5: Ocean Wave Curves & Shield Verification Badge
    addShape('path', { d: 'M12 88 Q74 42 138 78 T268 62 T348 76', fill: 'none', stroke: '#22d3ee', 'stroke-width': 3, 'stroke-opacity': 0.75 });
    addShape('path', { d: 'M12 102 Q88 64 158 90 T286 78 T348 92', fill: 'none', stroke: '#2dd4bf', 'stroke-width': 2.5, 'stroke-opacity': 0.55 });
    addShape('rect', { x: 34, y: 22, width: 140, height: 74, rx: 12, fill: 'rgba(15,23,42,0.62)', stroke: '#22d3ee', 'stroke-opacity': 0.6 });
    addShape('circle', { cx: 64, cy: 52, r: 12, fill: '#e0f2fe' });
    addShape('rect', { x: 86, y: 42, width: 70, height: 7, rx: 3.5, fill: '#f8fafc' });
    addShape('rect', { x: 86, y: 55, width: 48, height: 6, rx: 3, fill: '#67e8f9' });
    addShape('rect', { x: 52, y: 74, width: 104, height: 9, rx: 4, fill: 'rgba(20,184,166,0.45)' });
    addShape('path', {
      d: 'M276 18 L318 32 L318 66 C318 89 298 102 276 109 C254 102 234 89 234 66 L234 32 Z',
      fill: 'rgba(6,182,212,0.38)',
      stroke: '#22d3ee',
      'stroke-width': 2,
    });
    addShape('path', {
      d: 'M261 62 L272 73 L293 50',
      fill: 'none',
      stroke: '#34d399',
      'stroke-width': 4.5,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    });
  }
  return svg;
}

function renderHeroCarousel() {
  const host = document.getElementById('heroCarouselHost');
  if (!host) return;

  const uiTheme = settings?.appearance?.uiTheme || 'neon-blue';
  const preset = resolveUiThemePreset(uiTheme);
  if (uiTheme !== heroLastSyncedTheme) {
    heroLastSyncedTheme = uiTheme;
    heroSlideIndex = preset.defaultSlideIndex % HERO_BANNER_SLIDES.length;
  }

  host.innerHTML = '';

  const effLang = getEffectiveLang();
  const customBanner = settings?.appearance?.customBanner;
  if (customBanner && customBanner.enabled) {
    const banner = makeEl('div', 'hero-carousel');
    banner.style.background = preset.previewGradient;
    banner.style.boxShadow = '0 14px 32px -12px rgba(14, 165, 233, 0.35)';

    const offlineOnly = settings?.appearance?.offlineAssetsOnly !== false;
    const rawUrl = (customBanner.imageUrl || '').trim();
    const safeUrl = rawUrl && !(offlineOnly && isRemoteBannerUrl(rawUrl)) ? rawUrl : '';
    const imgSrc = (customBanner.imageDataUrl || safeUrl).trim();
    if (imgSrc) {
      const bgImg = document.createElement('img');
      bgImg.className = 'hero-custom-bg';
      bgImg.loading = 'lazy';
      bgImg.decoding = 'async';
      bgImg.src = imgSrc;
      bgImg.alt = customBanner.headline || 'Custom Workspace Banner';
      bgImg.referrerPolicy = 'no-referrer';
      banner.appendChild(bgImg);
    } else if (customBanner.hasLocalImage) {
      loadBannerImageFromIDB().then((cached) => {
        if (!cached || !banner.isConnected || banner.querySelector('img.hero-custom-bg')) return;
        const bgImg = document.createElement('img');
        bgImg.className = 'hero-custom-bg';
        bgImg.loading = 'lazy';
        bgImg.decoding = 'async';
        bgImg.src = cached;
        bgImg.alt = customBanner.headline || 'Custom Workspace Banner';
        banner.prepend(bgImg);
      });
    }

    const scrim = makeEl('div', 'hero-custom-scrim');
    scrim.setAttribute('aria-hidden', 'true');
    banner.appendChild(scrim);

    const inner = makeEl('div', 'hero-carousel-inner');
    inner.style.gridTemplateColumns = '1fr';
    inner.style.padding = '18px 24px';
    inner.style.minHeight = '120px';

    const copyCol = makeEl('div', '');
    const kicker = makeEl('div', 'hero-carousel-kicker', customBanner.tagline || (effLang === 'bn' ? 'কাস্টম ওয়ার্কস্পেস ব্যানার' : 'Custom Workspace Banner'));
    const title = makeEl('h2', 'hero-carousel-title', customBanner.headline || (effLang === 'bn' ? 'আপনার অ্যাডভান্স টুলকিটে স্বাগতম' : 'Welcome to Your Advance Toolkit'));
    const desc = makeEl(
      'p',
      'hero-carousel-desc',
      customBanner.description ||
        (effLang === 'bn'
          ? 'বিজনেস ডেটা গবেষণা, সংগ্রহ, যাচাই ও পরিচালনার সবকিছু এক জায়গায়।'
          : 'Everything you need to research, extract, verify, and manage business data in one place.')
    );
    const ctaBtn = makeEl('button', 'hero-cta-btn', effLang === 'bn' ? 'সব টুল দেখুন →' : 'Explore All Tools →');
    ctaBtn.type = 'button';
    ctaBtn.addEventListener('click', () => switchView('launcher'));
    copyCol.append(kicker, title, desc, ctaBtn);
    inner.appendChild(copyCol);
    banner.appendChild(inner);
    host.appendChild(banner);
    return;
  }

  const slide = HERO_BANNER_SLIDES[heroSlideIndex] || HERO_BANNER_SLIDES[0];
  const bnSlide = effLang === 'bn' && heroSlideIndex < HERO_BANNER_BN.length ? HERO_BANNER_BN[heroSlideIndex] : null;
  const displayTag = bnSlide ? bnSlide.tag : slide.tag;
  const displayDesc = bnSlide ? bnSlide.description : slide.description;

  const hasHdImg = Boolean(slide.bgImage);
  const banner = makeEl(
    'div',
    `hero-carousel${hasHdImg ? ' hero-carousel-hd hero-carousel-cosmic' : ''}${slide.isLight ? ' is-light-slide' : ''}`
  );
  banner.style.background = slide.gradient;
  banner.style.boxShadow = `0 14px 34px -12px ${slide.glow}`;
  if (hasHdImg) {
    const bgLayer = document.createElement('img');
    bgLayer.src = slide.bgImage;
    bgLayer.alt = '';
    bgLayer.decoding = 'async';
    bgLayer.className = 'hero-carousel-hd-img';
    bgLayer.setAttribute('aria-hidden', 'true');
    const scrim = makeEl('div', `hero-carousel-hd-scrim${slide.isLight ? ' is-light' : ''}`);
    scrim.setAttribute('aria-hidden', 'true');
    banner.append(bgLayer, scrim);
  }

  const inner = makeEl('div', 'hero-carousel-inner');
  inner.style.position = 'relative';
  inner.style.zIndex = '1';
  if (hasHdImg) {
    inner.style.gridTemplateColumns = 'minmax(0, 1.35fr) minmax(0, 0.65fr)';
  }
  const copyCol = makeEl('div', '');

  const kicker = makeEl(
    'div',
    'hero-carousel-kicker',
    effLang === 'bn' ? `অ্যাডভান্স টুলকিট হাব · ${displayTag}` : `Advance Toolkit Hub · ${displayTag}`
  );
  const title = makeEl('h2', 'hero-carousel-title');
  title.append(document.createTextNode(effLang === 'bn' ? 'স্বাগতম আপনার ' : 'Welcome to Your '));
  title.appendChild(makeEl('span', 'hero-carousel-highlight', effLang === 'bn' ? 'অ্যাডভান্স টুলকিটে' : 'Advance Toolkit'));

  const desc = makeEl('p', 'hero-carousel-desc', displayDesc);
  const ctaBtn = makeEl('button', 'hero-cta-btn', effLang === 'bn' ? 'সব টুল দেখুন →' : 'Explore All Tools →');
  ctaBtn.type = 'button';
  ctaBtn.addEventListener('click', () => switchView('launcher'));
  copyCol.append(kicker, title, desc, ctaBtn);

  if (hasHdImg) {
    const spacer = makeEl('div', '');
    spacer.setAttribute('aria-hidden', 'true');
    inner.append(copyCol, spacer);
  } else {
    const artCol = makeEl('div', 'tk-float-slow');
    artCol.appendChild(createBannerSvgIllustration(heroSlideIndex));
    inner.append(copyCol, artCol);
  }

  const footer = makeEl('div', 'hero-carousel-footer');
  const arrows = makeEl('div', '');
  arrows.style.display = 'flex';
  arrows.style.gap = '6px';

  const prevBtn = makeEl('button', 'hero-nav-arrow', '‹');
  prevBtn.type = 'button';
  prevBtn.setAttribute('aria-label', 'Previous banner');
  prevBtn.addEventListener('click', () => {
    heroSlideIndex = (heroSlideIndex - 1 + HERO_BANNER_SLIDES.length) % HERO_BANNER_SLIDES.length;
    renderHeroCarousel();
  });

  const nextBtn = makeEl('button', 'hero-nav-arrow', '›');
  nextBtn.type = 'button';
  nextBtn.setAttribute('aria-label', 'Next banner');
  nextBtn.addEventListener('click', () => {
    heroSlideIndex = (heroSlideIndex + 1) % HERO_BANNER_SLIDES.length;
    renderHeroCarousel();
  });
  arrows.append(prevBtn, nextBtn);

  const dots = makeEl('div', 'hero-dots');
  dots.setAttribute('role', 'tablist');
  HERO_BANNER_SLIDES.forEach((b, idx) => {
    const dot = makeEl('button', `hero-dot-btn${idx === heroSlideIndex ? ' is-active' : ''}`);
    dot.type = 'button';
    dot.setAttribute('role', 'tab');
    dot.setAttribute('aria-selected', String(idx === heroSlideIndex));
    dot.setAttribute('aria-label', `Banner ${idx + 1}: ${b.tag}`);
    dot.addEventListener('click', () => {
      heroSlideIndex = idx;
      renderHeroCarousel();
    });
    dots.appendChild(dot);
  });

  footer.append(arrows, dots);
  banner.append(inner, footer);
  host.appendChild(banner);
}

function formatRelTimeIso(iso) {
  const ts = Date.parse(iso || '');
  if (!Number.isFinite(ts)) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function compute7DayActivityData(logsList, recordsList) {
  const days = [];
  const now = new Date();
  for (let d = 6; d >= 0; d--) {
    const dt = new Date(now);
    dt.setDate(now.getDate() - d);
    const key = dt.toISOString().slice(0, 10);
    const label = dt.toLocaleDateString(undefined, { weekday: 'short' });
    days.push({ key, label, count: 0, recordsSaved: 0 });
  }
  (logsList || []).forEach((l) => {
    const ts = l.timestamp || l.createdAt || '';
    const dayStr = ts ? new Date(ts).toISOString().slice(0, 10) : '';
    const slot = days.find((d) => d.key === dayStr);
    if (slot) slot.count++;
  });
  (recordsList || []).forEach((r) => {
    const dayStr = r.collectedAt ? r.collectedAt.slice(0, 10) : '';
    const slot = days.find((d) => d.key === dayStr);
    if (slot) {
      slot.count++;
      slot.recordsSaved++;
    }
  });
  const maxDay = Math.max(1, ...days.map((d) => d.count));
  return { days, maxDay };
}

async function toggleFavoriteTool(toolId) {
  if (!settings) return;
  const current = Array.isArray(settings.favoriteToolIds) ? settings.favoriteToolIds : [];
  const exists = current.includes(toolId);
  const nextFavs = exists ? current.filter((id) => id !== toolId) : [toolId, ...current];
  const nextSettings = normalizeAndMigrateSettings({
    ...settings,
    favoriteToolIds: nextFavs,
    updatedAt: new Date().toISOString(),
  });
  settings = nextSettings;
  await saveSettings(nextSettings);
  lastRenderSignature = '';
  renderOverview();
  renderLauncher();
  const tool = TOOL_DEFINITIONS.find((t) => t.id === toolId);
  if (tool) {
    showToast(exists ? `Removed ${tool.name} from Favorites.` : `Pinned ${tool.name} to Favorites.`);
  }
}

async function cycleExtensionTheme() {
  // Permanent Dark Mode only
  document.documentElement.classList.add('dark');
  document.documentElement.dataset.theme = 'dark';
}

function renderTopbarProfile() {
  const effLang = getEffectiveLang();
  const profileDropdown = document.getElementById('topbarProfileDropdown');
  if (!profileDropdown) return;
  profileDropdown.innerHTML = '';

  const jumpToLauncherCategory = (cat) => {
    switchView('launcher');
    const targetBtn = document.querySelector(`#categoryFilters button[data-category="${cat}"]`)
      || document.querySelector('#categoryFilters button[data-category="All"]');
    if (targetBtn) targetBtn.click();
    const sel = document.getElementById('categoryFilterSelect');
    if (sel) {
      sel.value = cat;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
  };

  const items = [
    {
      label: effLang === 'bn' ? 'ওয়ার্কস্পেস' : 'Workspace',
      color: '#a78bfa',
      svg: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5"/><path d="M3 12a9 3 0 0 0 18 0"/></svg>',
      action: () => switchView('workspace'),
    },
    {
      label: effLang === 'bn' ? 'বিজনেস রিসার্চ' : 'Business Research',
      color: '#34d399',
      svg: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/></svg>',
      action: () => jumpToLauncherCategory('Business Research'),
    },
    {
      label: effLang === 'bn' ? 'অতিরিক্ত টুলস' : 'Additional Tools',
      color: '#22d3ee',
      svg: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
      action: () => jumpToLauncherCategory('Link Research'),
    },
    {
      label: effLang === 'bn' ? 'রিসোর্স' : 'Resources',
      color: '#fbbf24',
      svg: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>',
      action: () => switchView('about'),
    },
    {
      label: effLang === 'bn' ? 'সেটিংস ও টুলস' : 'Settings & Tools',
      color: '#38bdf8',
      svg: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
      action: () => { window.location.href = '../settings/settings.html'; },
    },
  ];

  items.forEach((item) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'avatar-menu-item';
    const iconSpan = document.createElement('span');
    iconSpan.className = 'avatar-menu-icon';
    iconSpan.style.color = item.color;
    iconSpan.innerHTML = item.svg;
    const textSpan = document.createElement('span');
    textSpan.className = 'avatar-menu-label';
    textSpan.textContent = item.label;
    btn.append(iconSpan, textSpan);
    btn.addEventListener('click', () => {
      profileDropdown.style.display = 'none';
      const pb = document.getElementById('topbarProfileBtn');
      if (pb) pb.setAttribute('aria-expanded', 'false');
      item.action();
    });
    profileDropdown.appendChild(btn);
  });
}

function renderHomeFavoritesSection(enabledTools) {
  const host = document.getElementById('homeFavoritesHost');
  if (!host) return;
  host.innerHTML = '';

  const favIds = Array.isArray(settings?.favoriteToolIds) ? settings.favoriteToolIds : [];
  const enabledMap = new Map(enabledTools.map((t) => [t.id, t]));
  const favTools = favIds.map((id) => enabledMap.get(id)).filter(Boolean);

  const card = makeEl('section', 'home-section-card');
  card.setAttribute('aria-label', 'Favorite Tools');
  card.style.boxShadow = '0 10px 28px -12px rgba(124, 58, 237, 0.32)';

  const head = makeEl('div', 'home-section-head');
  const titleRow = makeEl('div', 'home-section-title-row');
  const iconBadge = makeEl('span', 'home-section-badge', '★');
  iconBadge.style.background = 'linear-gradient(135deg, #7C3AED 0%, #2563EB 100%)';
  iconBadge.style.boxShadow = '0 4px 14px -2px rgba(124,58,237,0.55)';
  iconBadge.style.fontSize = '15px';

  const titles = makeEl('div', '');
  const h2 = makeEl('h2', '', 'Favorite Tools');
  h2.style.fontSize = '15px';
  h2.style.fontWeight = '800';
  const sub = makeEl('p', '', 'Pin your most-used research tools for instant one-click access.');
  sub.style.fontSize = '11.5px';
  sub.style.color = 'var(--text-muted)';
  titles.append(h2, sub);
  titleRow.append(iconBadge, titles);

  const countEl = makeEl('span', '', `${favTools.length} pinned`);
  countEl.style.fontSize = '12px';
  countEl.style.fontWeight = '700';
  countEl.style.fontVariantNumeric = 'tabular-nums';
  countEl.style.color = 'var(--accent)';
  head.append(titleRow, countEl);
  card.appendChild(head);

  if (!favTools.length) {
    const empty = makeEl('div', '');
    empty.style.background = 'var(--bg-canvas)';
    empty.style.border = '1px solid var(--border-color)';
    empty.style.borderRadius = '12px';
    empty.style.padding = '16px';
    empty.style.display = 'flex';
    empty.style.flexWrap = 'wrap';
    empty.style.alignItems = 'center';
    empty.style.justifyContent = 'space-between';
    empty.style.gap = '12px';

    const left = makeEl('div', '');
    left.style.display = 'flex';
    left.style.alignItems = 'center';
    left.style.gap = '12px';
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 64 64');
    svg.setAttribute('width', '44');
    svg.setAttribute('height', '44');
    svg.setAttribute('aria-hidden', 'true');
    const c = document.createElementNS(ns, 'circle');
    c.setAttribute('cx', '32');
    c.setAttribute('cy', '32');
    c.setAttribute('r', '28');
    c.setAttribute('fill', 'rgba(139, 92, 246, 0.16)');
    c.setAttribute('stroke', '#8B5CF6');
    c.setAttribute('stroke-width', '1.6');
    const starPath = document.createElementNS(ns, 'path');
    starPath.setAttribute('d', 'M32 16 L36.4 25 L46.2 26.4 L39.1 33.3 L40.8 43 L32 38.4 L23.2 43 L24.9 33.3 L17.8 26.4 L27.6 25 Z');
    starPath.setAttribute('fill', 'rgba(56, 189, 248, 0.35)');
    starPath.setAttribute('stroke', '#38BDF8');
    starPath.setAttribute('stroke-width', '2');
    starPath.setAttribute('stroke-linejoin', 'round');
    svg.append(c, starPath);

    const copy = makeEl('div', '');
    const t1 = makeEl('div', '', 'No favorite tools pinned yet');
    t1.style.fontSize = '12.5px';
    t1.style.fontWeight = '700';
    const t2 = makeEl('div', '', 'Click the star icon on any tool card below or inside All Tools to pin it right here.');
    t2.style.fontSize = '11.5px';
    t2.style.color = 'var(--text-muted)';
    copy.append(t1, t2);
    left.append(svg, copy);

    const browseBtn = makeEl('button', 'btn btn-primary', 'Browse Tools to Star Favorites →');
    browseBtn.type = 'button';
    browseBtn.addEventListener('click', () => switchView('launcher'));
    empty.append(left, browseBtn);
    card.appendChild(empty);
  } else {
    const grid = makeEl('div', 'fav-tools-grid');
    favTools.forEach((tool) => {
      const tile = makeEl('div', 'tool-card');
      tile.style.padding = '12px';
      tile.style.flexDirection = 'row';
      tile.style.alignItems = 'center';
      tile.style.gap = '10px';
      tile.setAttribute('role', 'button');
      tile.tabIndex = 0;
      tile.addEventListener('click', () => openToolPage(tool));
      tile.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openToolPage(tool);
        }
      });

      const iconBox = makeEl('div', 'tool-icon-badge');
      applyGlowBadgeStyle(iconBox, tool.id, tool.accent || '#4f46e5');
      iconBox.style.width = '34px';
      iconBox.style.height = '34px';
      iconBox.style.flexShrink = '0';
      iconBox.appendChild(createToolSvgElement(tool.id, 16));

      const effLangFav = getEffectiveLang();
      const locFav = localizeTool(tool, effLangFav);
      const meta = makeEl('div', '');
      meta.style.minWidth = '0';
      meta.style.flex = '1';
      const cat = makeEl('div', '', localizeCategory(tool.category, effLangFav));
      cat.style.fontSize = '10px';
      cat.style.color = 'var(--text-muted)';
      const nm = makeEl('div', '', locFav.name);
      nm.style.fontSize = '12.5px';
      nm.style.fontWeight = '800';
      nm.style.overflow = 'hidden';
      nm.style.textOverflow = 'ellipsis';
      nm.style.whiteSpace = 'nowrap';
      meta.append(cat, nm);

      const unpin = makeEl('button', 'tool-fav-btn is-fav', '★');
      unpin.type = 'button';
      unpin.title = 'Remove from Favorites';
      unpin.setAttribute('aria-label', `Remove ${tool.name} from favorites`);
      unpin.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleFavoriteTool(tool.id);
      });

      tile.append(iconBox, meta, unpin);
      grid.appendChild(tile);
    });
    card.appendChild(grid);
  }

  host.appendChild(card);
}

function renderOverview() {
  renderHeroCarousel();

  const enabledTools = TOOL_DEFINITIONS.filter((t) => settings.enabledTools[t.id] !== false);
  const activeCountEl = document.getElementById('activeToolCount');
  if (activeCountEl) activeCountEl.textContent = String(enabledTools.length);
  const wsCountEl = document.getElementById('workspaceCount');
  if (wsCountEl) wsCountEl.textContent = String(records.length);

  // Compute unique used tools & URL count
  const countsMap = (stats && stats.toolUsageCounts) || {};
  const usedIds = new Set(
    Object.entries(countsMap)
      .filter(([, cnt]) => Number(cnt) > 0)
      .map(([id]) => id)
  );
  (stats?.recentlyUsed || []).forEach((id) => usedIds.add(id));
  const uniqueUrls = new Set(records.map((r) => (r.url || '').toLowerCase()).filter(Boolean)).size;
  const { days, maxDay } = compute7DayActivityData(latestLogs, records);
  const totalToolsCount = TOOL_DEFINITIONS.length;
  const activePct = totalToolsCount > 0 ? Math.round((enabledTools.length / totalToolsCount) * 100) : 0;
  const usagePct = totalToolsCount > 0 ? Math.round((usedIds.size / totalToolsCount) * 100) : 0;

  // 1. Render Compact Short 5-Tile KPI Strip (Section C)
  const kpiHost = document.getElementById('homeKpiStrip5');
  if (kpiHost) {
    kpiHost.innerHTML = '';
    const kpis = [
      {
        label: 'Total Tools',
        val: String(totalToolsCount),
        toolId: 'website-data-extractor',
        from: '#1D4ED8',
        to: '#38BDF8',
        glow: 'rgba(14,165,233,0.48)',
      },
      {
        label: 'Active Tools',
        val: String(enabledTools.length),
        toolId: 'totp-2fa-analyzer',
        from: '#059669',
        to: '#34D399',
        glow: 'rgba(16,185,129,0.48)',
      },
      {
        label: 'Records Processed',
        val: records.length.toLocaleString(),
        toolId: 'business-info-extractor',
        from: '#7C3AED',
        to: '#D946EF',
        glow: 'rgba(168,85,247,0.48)',
      },
      {
        label: `Tools Used (${uniqueUrls} URLs)`,
        val: String(usedIds.size),
        toolId: 'website-analyzer',
        from: '#D97706',
        to: '#FBBF24',
        glow: 'rgba(245,158,11,0.48)',
      },
      {
        label: `Success Rate (${stats?.completedTasks || 0} runs)`,
        val: '100%',
        id: 'kpiSuccessRateVal',
        toolId: 'data-validator',
        from: '#0891B2',
        to: '#22C55E',
        glow: 'rgba(34,197,94,0.48)',
      },
    ];
    kpis.forEach((k) => {
      const tile = makeEl('div', 'kpi-tile-card');

      const iconBox = makeEl('div', 'tool-icon-badge tool-icon-glow');
      iconBox.style.width = '36px';
      iconBox.style.height = '36px';
      iconBox.style.borderRadius = '10px';
      iconBox.style.background = `linear-gradient(145deg, ${k.from}, ${k.to})`;
      iconBox.style.boxShadow = `0 5px 14px -3px ${k.glow}, inset 0 1px 1px rgba(255,255,255,0.45)`;
      iconBox.style.color = '#ffffff';
      iconBox.style.flexShrink = '0';
      iconBox.appendChild(createToolSvgElement(k.toolId, 17));

      const txt = makeEl('div', '');
      txt.style.minWidth = '0';
      const valEl = makeEl('div', '', k.val);
      if (k.id) valEl.id = k.id;
      valEl.style.fontSize = '18px';
      valEl.style.fontWeight = '800';
      valEl.style.fontVariantNumeric = 'tabular-nums';
      valEl.style.lineHeight = '1.1';
      const lblEl = makeEl('div', '', k.label);
      lblEl.style.fontSize = '11px';
      lblEl.style.color = 'var(--text-muted)';
      lblEl.style.marginTop = '2px';
      lblEl.style.overflow = 'hidden';
      lblEl.style.textOverflow = 'ellipsis';
      lblEl.style.whiteSpace = 'nowrap';
      txt.append(valEl, lblEl);

      tile.append(iconBox, txt);
      kpiHost.appendChild(tile);
    });
  }

  // 2. Render 2-Panel Middle Row (Quick Access · All Tools)
  const midRow = document.getElementById('homeMiddleRow3');
  if (midRow) {
    midRow.innerHTML = '';

    // Panel A: Quick Access
    const qaCard = makeEl('div', 'card');
    const qaHead = makeEl('div', 'home-panel-head');
    qaHead.append(makeEl('div', 'home-panel-title', 'Quick Access'));
    const qaLink = makeEl('button', 'home-panel-link', 'View All →');
    qaLink.type = 'button';
    qaLink.addEventListener('click', () => {
      activeCategory = 'All';
      switchView('launcher');
      renderLauncher();
    });
    qaHead.appendChild(qaLink);

    const qaGrid = makeEl('div', 'quick-access-grid-4');
    [
      { label: 'B2B Research', cat: 'Business Research', toolId: 'business-info-extractor', accent: '#2563EB' },
      { label: 'Website Tools', cat: 'Website Research', toolId: 'website-analyzer', accent: '#059669' },
      { label: 'URL Tools', cat: 'Link Research', toolId: 'link-extractor', accent: '#7C3AED' },
      { label: 'Data Tools', cat: 'Data Management', toolId: 'excel-data-cleaner', accent: '#D97706' },
    ].forEach((item) => {
      const btn = makeEl('button', 'quick-access-tile');
      btn.type = 'button';
      const badge = createGlowingToolBadge(item.toolId, item.accent, 18);
      badge.style.width = '40px';
      badge.style.height = '40px';
      badge.style.borderRadius = '12px';
      badge.style.color = '#ffffff';
      btn.append(badge, makeEl('span', '', item.label));
      btn.addEventListener('click', () => {
        activeCategory = item.cat;
        document.querySelectorAll('#categoryFilters button').forEach((b) => {
          b.classList.toggle('active', b.dataset.category === item.cat);
        });
        switchView('launcher');
        renderLauncher();
      });
      qaGrid.appendChild(btn);
    });
    qaCard.append(qaHead, qaGrid);

    // Panel B: Top Tools Matrix
    const allCard = makeEl('div', 'card');
    const allHead = makeEl('div', 'home-panel-head');
    allHead.append(makeEl('div', 'home-panel-title', 'Top Tools'));
    const allLink = makeEl('button', 'home-panel-link', 'View All →');
    allLink.type = 'button';
    allLink.addEventListener('click', () => switchView('launcher'));
    allHead.appendChild(allLink);

    const miniGrid = makeEl('div', 'mini-tools-grid-4');
    const effLangTop = getEffectiveLang();
    getTopMostUsedTools(7).forEach((tool) => {
      const locTop = localizeTool(tool, effLangTop);
      const tile = makeEl('button', 'mini-tool-tile');
      tile.type = 'button';
      tile.title = locTop.name;
      const badge = createGlowingToolBadge(tool.id, tool.accent || '#2563EB', 16);
      badge.style.width = '34px';
      badge.style.height = '34px';
      badge.style.borderRadius = '10px';
      badge.style.color = '#ffffff';
      tile.append(badge, makeEl('span', 'mini-tool-name', locTop.name));
      tile.addEventListener('click', () => openToolPage(tool));
      miniGrid.appendChild(tile);
    });
    const moreTile = makeEl('button', 'mini-tool-tile');
    moreTile.type = 'button';
    const moreBadge = makeEl('div', '', '•••');
    moreBadge.style.width = '34px';
    moreBadge.style.height = '34px';
    moreBadge.style.borderRadius = '10px';
    moreBadge.style.background = 'var(--bg-subtle)';
    moreBadge.style.display = 'flex';
    moreBadge.style.alignItems = 'center';
    moreBadge.style.justifyContent = 'center';
    moreBadge.style.fontWeight = '800';
    moreTile.append(moreBadge, makeEl('span', 'mini-tool-name', 'More Tools'));
    moreTile.addEventListener('click', () => switchView('launcher'));
    miniGrid.appendChild(moreTile);
    allCard.append(allHead, miniGrid);

    midRow.append(qaCard, allCard);
  }

  // Section E: Favorites Section
  renderHomeFavoritesSection(enabledTools);

  // 3. Preserved Recent 5 Tools Strip
  const recentGrid = document.getElementById('recentToolsGrid');
  if (recentGrid) {
    recentGrid.innerHTML = '';
    const enabledMap = new Map(enabledTools.map((t) => [t.id, t]));
    const picked = [];
    const seen = new Set();
    const pushId = (id) => {
      if (picked.length >= 5 || seen.has(id)) return;
      const t = enabledMap.get(id);
      if (t) {
        seen.add(id);
        picked.push(t);
      }
    };
    (stats.recentlyUsed || []).forEach(pushId);
    [
      'business-info-extractor',
      'redirect-url-analyzer',
      'website-analyzer',
      'link-extractor',
      'social-profile-organizer',
    ].forEach(pushId);
    enabledTools.forEach((t) => pushId(t.id));

    if (!picked.length) {
      const emptyCard = makeEl('div', 'card', 'No active tools available. Visit Settings & Tools to enable modules.');
      emptyCard.style.gridColumn = '1 / -1';
      emptyCard.style.color = 'var(--text-muted)';
      recentGrid.appendChild(emptyCard);
    } else {
      for (const tool of picked.slice(0, 5)) {
        recentGrid.appendChild(createToolCard(tool));
      }
    }
  }
}

async function renderActivity(prefetchedLogs = null) {
  const logs = Array.isArray(prefetchedLogs) ? prefetchedLogs : await getActivityLogs(40);
  latestLogs = logs;

  const okCount = logs.filter((l) => l.status === 'success').length;
  const rate = logs.length > 0 ? Math.round((okCount / logs.length) * 100) : 100;
  const kpiRateEl = document.getElementById('kpiSuccessRateVal');
  if (kpiRateEl) kpiRateEl.textContent = `${rate}%`;

  renderTopbarProfile();

  const svgNode = (tag, attrs = {}) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) {
      node.setAttribute(k, String(v));
    }
    return node;
  };

  const formatRelTime = (iso) => {
    const ts = Date.parse(iso || '');
    if (!Number.isFinite(ts)) return 'Just now';
    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 60) return 'Just now';
    const mins = Math.floor(diffSec / 60);
    if (mins < 60) return `${mins} min ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs} hr ago`;
    return `${Math.floor(hrs / 24)}d ago`;
  };

  const buildHeaderSvg = (themeId) => {
    const s = svgNode('svg', {
      viewBox: '0 0 24 24',
      width: '16',
      height: '16',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '2.2',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    });
    if (themeId === 'purple-galaxy') {
      s.appendChild(svgNode('polygon', {
        points: '12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2',
        fill: 'rgba(255,255,255,0.85)',
      }));
    } else if (themeId === 'emerald-green') {
      s.appendChild(svgNode('path', { d: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8' }));
      s.appendChild(svgNode('path', { d: 'M3 3v5h5' }));
      s.appendChild(svgNode('path', { d: 'M12 7v5l3 2' }));
    } else if (themeId === 'golden-amber') {
      s.appendChild(svgNode('path', {
        d: 'M2 18h20l-2-11-5 4-3-6-3 6-5-4-2 11z',
        fill: 'rgba(254,243,199,0.85)',
      }));
    } else if (themeId === 'light-premium') {
      s.appendChild(svgNode('path', { d: 'M9 6h11' }));
      s.appendChild(svgNode('path', { d: 'M9 12h11' }));
      s.appendChild(svgNode('path', { d: 'M9 18h11' }));
      s.appendChild(svgNode('path', { d: 'M3 6l1.5 1.5L7 5' }));
      s.appendChild(svgNode('path', { d: 'M3 12l1.5 1.5L7 11' }));
      s.appendChild(svgNode('path', { d: 'M3 18l1.5 1.5L7 17' }));
    } else if (themeId === 'ocean-wave') {
      s.appendChild(svgNode('path', { d: 'M2 12c2-2 4-2 6 0s4 2 6 0 4-2 6 0' }));
      s.appendChild(svgNode('path', { d: 'M2 17c2-2 4-2 6 0s4 2 6 0 4-2 6 0' }));
      s.appendChild(svgNode('path', { d: 'M5 8c2-2 4-2 6 0s4 2 6 0' }));
    } else {
      s.appendChild(svgNode('polygon', {
        points: '13 2 3 14 12 14 11 22 21 10 12 10 13 2',
        fill: '#fde047',
        stroke: '#fef08a',
      }));
    }
    return s;
  };

  const buildClockCalendarArt = () => {
    const svg = svgNode('svg', { viewBox: '0 0 150 132', width: '112', height: '98' });
    svg.appendChild(svgNode('ellipse', {
      cx: '66', cy: '68', rx: '54', ry: '22',
      transform: 'rotate(-24 66 68)', fill: 'none', stroke: '#c084fc', 'stroke-width': '2.4', 'stroke-opacity': '0.55',
    }));
    svg.appendChild(svgNode('circle', {
      cx: '62', cy: '60', r: '39', fill: '#1e1042', stroke: '#e879f9', 'stroke-width': '4',
    }));
    svg.appendChild(svgNode('line', { x1: '62', y1: '60', x2: '62', y2: '37', stroke: '#ffffff', 'stroke-width': '3.2', 'stroke-linecap': 'round' }));
    svg.appendChild(svgNode('line', { x1: '62', y1: '60', x2: '80', y2: '49', stroke: '#f472b6', 'stroke-width': '2.8', 'stroke-linecap': 'round' }));
    svg.appendChild(svgNode('circle', { cx: '62', cy: '60', r: '4', fill: '#ffffff' }));
    const cal = svgNode('g', { transform: 'translate(82 62) rotate(-6)' });
    cal.appendChild(svgNode('rect', { x: '0', y: '4', width: '50', height: '48', rx: '9', fill: '#f8fafc', stroke: '#c084fc', 'stroke-width': '1.5' }));
    cal.appendChild(svgNode('rect', { x: '0', y: '4', width: '50', height: '14', rx: '6', fill: '#a855f7' }));
    cal.appendChild(svgNode('rect', { x: '8', y: '24', width: '8', height: '6', rx: '1.5', fill: '#9333ea' }));
    cal.appendChild(svgNode('rect', { x: '21', y: '24', width: '8', height: '6', rx: '1.5', fill: '#cbd5e1' }));
    cal.appendChild(svgNode('rect', { x: '34', y: '24', width: '8', height: '6', rx: '1.5', fill: '#ec4899' }));
    cal.appendChild(svgNode('rect', { x: '8', y: '35', width: '8', height: '6', rx: '1.5', fill: '#cbd5e1' }));
    cal.appendChild(svgNode('rect', { x: '21', y: '35', width: '8', height: '6', rx: '1.5', fill: '#a855f7' }));
    svg.appendChild(cal);
    return svg;
  };

  const buildGoldenBellArt = (count) => {
    const svg = svgNode('svg', { viewBox: '0 0 150 132', width: '112', height: '98' });
    svg.appendChild(svgNode('ellipse', { cx: '75', cy: '108', rx: '40', ry: '9', fill: '#291704', stroke: '#f59e0b', 'stroke-width': '2.4' }));
    svg.appendChild(svgNode('ellipse', { cx: '75', cy: '102', rx: '29', ry: '6', fill: '#451a03', stroke: '#fbbf24', 'stroke-width': '1.4' }));
    svg.appendChild(svgNode('circle', { cx: '75', cy: '24', r: '6', fill: '#fbbf24' }));
    svg.appendChild(svgNode('path', {
      d: 'M75 28 C55 28 45 43 45 64 C45 77 38 84 34 89 C32 91.5 34 95 38 95 H112 C116 95 118 91.5 116 89 C112 84 105 77 105 64 C105 43 95 28 75 28 Z',
      fill: '#f59e0b', stroke: '#fef3c7', 'stroke-width': '1.5',
    }));
    svg.appendChild(svgNode('circle', { cx: '75', cy: '97', r: '6.5', fill: '#d97706', stroke: '#fde68a', 'stroke-width': '1' }));
    if (count > 0) {
      const badgeText = count > 99 ? '99+' : String(count);
      const g = svgNode('g', { transform: 'translate(88 18)' });
      g.appendChild(svgNode('circle', { cx: '16', cy: '16', r: '14', fill: '#ef4444', stroke: '#fef3c7', 'stroke-width': '2' }));
      const txt = svgNode('text', {
        x: '16', y: '20.5', 'text-anchor': 'middle', fill: '#ffffff',
        'font-size': badgeText.length > 2 ? '10' : '13', 'font-weight': '800',
      });
      txt.textContent = badgeText;
      g.appendChild(txt);
      svg.appendChild(g);
    }
    return svg;
  };

  const buildChecklistArt = () => {
    const svg = svgNode('svg', { viewBox: '0 0 155 132', width: '116', height: '98' });
    const doc = svgNode('g', { transform: 'translate(22 14) rotate(-8)' });
    doc.appendChild(svgNode('rect', { x: '0', y: '6', width: '72', height: '90', rx: '12', fill: '#3b82f6', stroke: '#dbeafe', 'stroke-width': '2' }));
    doc.appendChild(svgNode('rect', { x: '20', y: '0', width: '32', height: '11', rx: '5.5', fill: '#93c5fd' }));
    doc.appendChild(svgNode('rect', { x: '13', y: '24', width: '46', height: '7', rx: '3.5', fill: '#ffffff', opacity: '0.92' }));
    doc.appendChild(svgNode('rect', { x: '13', y: '41', width: '46', height: '7', rx: '3.5', fill: '#ffffff', opacity: '0.82' }));
    doc.appendChild(svgNode('rect', { x: '13', y: '58', width: '32', height: '7', rx: '3.5', fill: '#ffffff', opacity: '0.72' }));
    svg.appendChild(doc);
    const clk = svgNode('g', { transform: 'translate(64 46)' });
    clk.appendChild(svgNode('circle', { cx: '28', cy: '28', r: '26', fill: '#ffffff', stroke: '#3b82f6', 'stroke-width': '3.5' }));
    clk.appendChild(svgNode('line', { x1: '28', y1: '28', x2: '28', y2: '14', stroke: '#1d4ed8', 'stroke-width': '2.8', 'stroke-linecap': 'round' }));
    clk.appendChild(svgNode('line', { x1: '28', y1: '28', x2: '39', y2: '33', stroke: '#2563eb', 'stroke-width': '2.5', 'stroke-linecap': 'round' }));
    svg.appendChild(clk);
    const chk = svgNode('g', { transform: 'translate(106 88)' });
    chk.appendChild(svgNode('circle', { cx: '13', cy: '13', r: '13', fill: '#16a34a', stroke: '#ffffff', 'stroke-width': '2' }));
    chk.appendChild(svgNode('path', { d: 'M8 13.5 L11.5 17 L18.5 9.5', fill: 'none', stroke: '#ffffff', 'stroke-width': '2.4', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    svg.appendChild(chk);
    return svg;
  };

  const buildEmeraldBarsWatermark = () => {
    const svg = svgNode('svg', { viewBox: '0 0 130 92', class: 'ra-watermark-bars' });
    [
      [24, 58, 34],
      [44, 46, 46],
      [64, 34, 58],
      [84, 22, 70],
      [104, 10, 82],
    ].forEach(([x, y, h]) => {
      svg.appendChild(svgNode('rect', { x, y, width: '12', height: h, rx: '2', fill: '#4ade80', opacity: '0.55' }));
    });
    svg.appendChild(svgNode('path', { d: 'M16 74 L112 16', stroke: '#86efac', 'stroke-width': '2', 'stroke-dasharray': '4 4' }));
    return svg;
  };

  const buildOceanWavesBg = () => {
    const svg = svgNode('svg', { viewBox: '0 0 460 110', preserveAspectRatio: 'none', class: 'ra-ocean-bg' });
    svg.appendChild(svgNode('path', {
      d: 'M0 78 C95 45 185 102 310 68 C375 50 420 56 460 44 V110 H0 Z',
      fill: '#06b6d4', opacity: '0.22',
    }));
    svg.appendChild(svgNode('path', {
      d: 'M0 84 C110 55 200 105 335 72 C395 57 430 62 460 52',
      fill: 'none', stroke: '#22d3ee', 'stroke-width': '2.4', opacity: '0.72',
    }));
    return svg;
  };

  const actHost = document.getElementById('recentActivityCardHost');
  if (actHost) {
    actHost.innerHTML = '';
    const raTheme = resolveRecentActivityTheme(
      settings?.appearance?.recentActivityTheme,
      settings?.appearance?.uiTheme
    );
    const isSplit =
      raTheme.layout === 'split-clock' ||
      raTheme.layout === 'split-bell' ||
      raTheme.layout === 'split-checklist' ||
      raTheme.layout === 'split-wave';

    const card = makeEl('div', 'ra-card');
    card.style.background = raTheme.cardBg;
    card.style.border = `1.5px solid ${raTheme.borderColor}`;
    card.style.boxShadow = `0 12px 28px -10px ${raTheme.glowColor}, inset 0 1px 0 rgba(255,255,255,0.14)`;

    if (raTheme.layout === 'timeline-bars') {
      card.appendChild(buildEmeraldBarsWatermark());
    }
    if (raTheme.layout === 'split-wave') {
      card.appendChild(buildOceanWavesBg());
    }

    // Header
    const hdr = makeEl('div', 'ra-header');
    const hdrLeft = makeEl('div', 'ra-header-left');
    const hdrIcon = makeEl('span', `ra-header-icon${raTheme.id === 'light-premium' ? ' is-square' : ''}`);
    hdrIcon.style.background =
      raTheme.id === 'light-premium'
        ? 'linear-gradient(135deg, #2563EB 0%, #38BDF8 100%)'
        : raTheme.buttonBg;
    hdrIcon.style.boxShadow = `0 0 14px ${raTheme.glowColor}`;
    hdrIcon.appendChild(buildHeaderSvg(raTheme.id));

    const hdrTitle = makeEl('div', 'ra-title', 'Recent Activity');
    hdrTitle.style.color = raTheme.isLight ? '#0f172a' : '#ffffff';
    hdrLeft.append(hdrIcon, hdrTitle);

    const viewBtn = makeEl('button', 'ra-view-btn', 'View All →');
    viewBtn.type = 'button';
    viewBtn.style.background = raTheme.buttonBg;
    viewBtn.style.color = raTheme.buttonText;
    viewBtn.style.boxShadow = `0 6px 14px -4px ${raTheme.glowColor}`;
    viewBtn.addEventListener('click', () => switchView('workspace'));
    hdr.append(hdrLeft, viewBtn);
    card.appendChild(hdr);

    // Body
    const body = makeEl('div', 'ra-body');
    const visibleLogs = logs.slice(0, isSplit ? 3 : 4);

    const buildRowsBlock = (circularIcons) => {
      if (!visibleLogs.length) {
        const empty = makeEl('div', 'ra-empty');
        empty.style.background = raTheme.isLight ? 'rgba(255,255,255,0.9)' : 'rgba(2,6,23,0.28)';
        empty.style.border = `1px solid ${raTheme.isLight ? 'rgba(147,197,253,0.8)' : 'rgba(255,255,255,0.16)'}`;
        empty.style.color = raTheme.isLight ? '#334155' : '#e2e8f0';
        const eTitle = makeEl('div', '', 'No tool activity yet');
        eTitle.style.fontSize = '12.5px';
        eTitle.style.fontWeight = '800';
        const eDesc = makeEl('div', '', 'Launch any tool to populate your live timeline here.');
        eDesc.style.fontSize = '11px';
        eDesc.style.opacity = '0.8';
        const eBtn = makeEl('button', 'ra-view-btn', 'Explore All Tools →');
        eBtn.type = 'button';
        eBtn.style.background = raTheme.buttonBg;
        eBtn.style.color = raTheme.buttonText;
        eBtn.addEventListener('click', () => switchView('launcher'));
        empty.append(eTitle, eDesc, eBtn);
        return empty;
      }

      const tl = makeEl('div', 'ra-timeline');
      const rail = makeEl('div', 'ra-rail');
      rail.style.background = `linear-gradient(180deg, ${raTheme.dotColor} 0%, ${raTheme.accentHex} 65%, transparent 100%)`;
      tl.appendChild(rail);

      visibleLogs.forEach((log) => {
        const row = makeEl('button', `ra-row${raTheme.isLight ? ' is-light' : ''}`);
        row.type = 'button';
        row.style.background = raTheme.rowBg;
        row.style.borderColor = raTheme.isLight
          ? 'rgba(147, 197, 253, 0.72)'
          : 'rgba(255, 255, 255, 0.14)';

        row.addEventListener('click', () => {
          const targetTool = TOOL_DEFINITIONS.find((t) => t.id === log.toolId);
          if (targetTool) openToolPage(targetTool);
          else switchView('workspace');
        });

        const dotWrap = makeEl('span', 'ra-dot-wrap');
        const dot = makeEl('span', 'ra-dot');
        dot.style.background = raTheme.dotColor;
        dot.style.boxShadow = `0 0 9px ${raTheme.dotColor}`;
        const dash = makeEl('span', 'ra-dash');
        dash.style.background = raTheme.dotColor;
        dotWrap.append(dot, dash);

        const badge = createGlowingToolBadge(log.toolId || 'link-extractor', raTheme.accentHex, 15);
        badge.style.width = '30px';
        badge.style.height = '30px';
        badge.style.borderRadius = circularIcons ? '999px' : '8px';
        badge.style.color = '#ffffff';
        badge.style.flexShrink = '0';

        const effLangAct = getEffectiveLang();
        const actToolDef = TOOL_DEFINITIONS.find((t) => t.id === log.toolId);
        const actDisplayName = actToolDef ? localizeTool(actToolDef, effLangAct).name : log.toolName;
        const meta = makeEl('div', 'ra-row-meta');
        const rTitle = makeEl('div', 'ra-row-title', actDisplayName);
        rTitle.style.color = raTheme.isLight ? '#0f172a' : '#ffffff';
        const rSub = makeEl('div', 'ra-row-sub', log.summary);
        rSub.style.color = raTheme.isLight ? '#64748b' : 'rgba(226, 232, 240, 0.84)';
        meta.append(rTitle, rSub);

        const rRight = makeEl('div', '');
        rRight.style.textAlign = 'right';
        rRight.style.flexShrink = '0';
        const rTime = makeEl('div', 'ra-row-time', formatRelTimeIso(log.timestamp));
        rTime.style.color = raTheme.isLight ? '#475569' : 'rgba(226, 232, 240, 0.9)';
        const statusLabel = log.status === 'error' ? 'Failed' : log.status === 'blocked' ? 'Blocked' : 'Success';
        const rStatus = makeEl('div', 'ra-row-status', statusLabel);
        rStatus.style.color =
          log.status === 'error'
            ? (raTheme.isLight ? '#dc2626' : '#fda4af')
            : log.status === 'blocked'
            ? (raTheme.isLight ? '#d97706' : '#fcd34d')
            : (raTheme.isLight ? '#059669' : '#6ee7b7');
        rRight.append(rTime, rStatus);

        row.append(dotWrap, badge, meta, rRight);
        tl.appendChild(row);
      });
      return tl;
    };

    if (isSplit) {
      const split = makeEl('div', 'ra-split');
      const artCol = makeEl('div', 'ra-art-col');
      if (raTheme.layout === 'split-clock') {
        artCol.appendChild(buildClockCalendarArt());
      } else if (raTheme.layout === 'split-bell') {
        artCol.appendChild(buildGoldenBellArt(logs.length));
      } else if (raTheme.layout === 'split-checklist') {
        artCol.appendChild(buildChecklistArt());
      } else if (raTheme.layout === 'split-wave') {
        const wCopy = makeEl('div', 'ra-wave-copy');
        wCopy.appendChild(makeEl('div', 'ra-wave-heading', 'Stay Updated'));
        wCopy.appendChild(makeEl('div', 'ra-wave-sub', 'Your latest actions are shown here.'));
        const arrowSvg = svgNode('svg', { viewBox: '0 0 92 44', width: '76', height: '38' });
        arrowSvg.appendChild(svgNode('path', {
          d: 'M14 38 Q32 26 52 9 M52 9 L43 10 M52 9 L51 18',
          fill: 'none', stroke: '#22d3ee', 'stroke-width': '2.2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
        }));
        arrowSvg.appendChild(svgNode('path', {
          d: 'M42 40 Q60 30 76 16 M76 16 L68 17 M76 16 L75 24',
          fill: 'none', stroke: '#67e8f9', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
        }));
        wCopy.appendChild(arrowSvg);
        artCol.appendChild(wCopy);
      }

      if (raTheme.layout === 'split-checklist') {
        split.append(artCol, buildRowsBlock(false));
      } else {
        const glassBox = makeEl('div', 'ra-glass-box');
        glassBox.appendChild(buildRowsBlock(true));
        split.append(artCol, glassBox);
      }
      body.appendChild(split);
    } else {
      body.appendChild(buildRowsBlock(false));
    }

    card.appendChild(body);
    actHost.appendChild(card);
  }

  const bottomRow = document.getElementById('homeBottomRow3');
  if (!bottomRow) return;
  bottomRow.innerHTML = '';

  // Panel 1 (Section G): 7-Day Research Activity Analytics (SVG Line + Gradient Bars)
  const chartCard = makeEl('div', 'card');
  const chartHead = makeEl('div', 'home-panel-head');
  const chartTitleWrap = makeEl('div', '');
  chartTitleWrap.appendChild(makeEl('div', 'home-panel-title', '7-Day Research Activity Analytics'));
  const { days } = compute7DayActivityData(logs, records);
  const total7DayActivity = days.reduce((s, d) => s + d.count, 0);
  const total7DayRecords = days.reduce((s, d) => s + d.recordsSaved, 0);
  const chartSub = makeEl('div', '', `${total7DayActivity} task runs · ${total7DayRecords} records saved this week`);
  chartSub.style.fontSize = '11px';
  chartSub.style.color = 'var(--text-muted)';
  chartSub.style.fontVariantNumeric = 'tabular-nums';
  chartTitleWrap.appendChild(chartSub);
  const chartLink = makeEl('button', 'home-panel-link', 'View Workspace →');
  chartLink.type = 'button';
  chartLink.addEventListener('click', () => switchView('workspace'));
  chartHead.append(chartTitleWrap, chartLink);
  chartCard.appendChild(chartHead);

  if (total7DayActivity === 0 && records.length === 0) {
    const emptyBox = makeEl('div', '');
    emptyBox.style.padding = '22px 14px';
    emptyBox.style.textAlign = 'center';
    emptyBox.style.background = 'var(--bg-canvas)';
    emptyBox.style.borderRadius = '12px';
    emptyBox.style.border = '1px solid var(--border-color)';
    const emptySvg = svgNode('svg', { viewBox: '0 0 120 48', width: '96', height: '38' });
    emptySvg.appendChild(svgNode('path', { d: 'M8 38 L34 26 L60 32 L86 16 L112 22', fill: 'none', stroke: '#38BDF8', 'stroke-width': '2.5', 'stroke-dasharray': '4 4' }));
    emptySvg.appendChild(svgNode('circle', { cx: '86', cy: '16', r: '4', fill: '#38BDF8' }));
    const e1 = makeEl('div', '', 'No research activity recorded in the last 7 days');
    e1.style.fontSize = '12px';
    e1.style.fontWeight = '700';
    e1.style.marginTop = '6px';
    const e2 = makeEl('div', '', 'Launch any tool or save records into Data Workspace to plot your live 7-day trendline.');
    e2.style.fontSize = '11px';
    e2.style.color = 'var(--text-muted)';
    e2.style.marginTop = '3px';
    emptyBox.append(emptySvg, e1, e2);
    chartCard.appendChild(emptyBox);
  } else {
    const chartWrap = makeEl('div', 'analytics-svg-wrap');
    const tooltip = makeEl('div', 'analytics-tooltip');
    tooltip.style.display = 'none';
    chartWrap.appendChild(tooltip);

    const chartW = 520;
    const chartH = 152;
    const padX = 28;
    const padTop = 18;
    const padBottom = 26;
    const innerW = chartW - padX * 2;
    const innerH = chartH - padTop - padBottom;
    const stepX = days.length > 1 ? innerW / (days.length - 1) : innerW;
    const peakCount = Math.max(1, ...days.map((d) => d.count));

    const points = days.map((d, idx) => {
      const x = days.length === 1 ? chartW / 2 : padX + idx * stepX;
      const ratio = total7DayActivity > 0 ? d.count / peakCount : 0;
      const y = padTop + innerH - ratio * (innerH - 8);
      return { x, y, ...d };
    });

    const linePath = points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const areaPath = points.length
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} Z`
      : '';

    const chartSvg = svgNode('svg', { viewBox: `0 0 ${chartW} ${chartH}`, role: 'img', 'aria-label': '7-Day Research Activity Chart' });
    chartSvg.style.width = '100%';
    chartSvg.style.height = '150px';
    chartSvg.style.overflow = 'visible';

    const defs = svgNode('defs');
    const areaG = svgNode('linearGradient', { id: 'tkExtAreaGrad', x1: '0', y1: '0', x2: '0', y2: '1' });
    areaG.appendChild(svgNode('stop', { offset: '0%', 'stop-color': '#38BDF8', 'stop-opacity': '0.34' }));
    areaG.appendChild(svgNode('stop', { offset: '100%', 'stop-color': '#38BDF8', 'stop-opacity': '0.02' }));

    const barG = svgNode('linearGradient', { id: 'tkExtBarGrad', x1: '0', y1: '1', x2: '0', y2: '0' });
    barG.appendChild(svgNode('stop', { offset: '0%', 'stop-color': '#2563EB', 'stop-opacity': '0.55' }));
    barG.appendChild(svgNode('stop', { offset: '100%', 'stop-color': '#22D3EE', 'stop-opacity': '0.95' }));

    const lineG = svgNode('linearGradient', { id: 'tkExtLineGrad', x1: '0', y1: '0', x2: '1', y2: '0' });
    lineG.appendChild(svgNode('stop', { offset: '0%', 'stop-color': '#38BDF8' }));
    lineG.appendChild(svgNode('stop', { offset: '50%', 'stop-color': '#818CF8' }));
    lineG.appendChild(svgNode('stop', { offset: '100%', 'stop-color': '#2DD4BF' }));
    defs.append(areaG, barG, lineG);
    chartSvg.appendChild(defs);

    [0, 0.5, 1].forEach((t) => {
      const gy = padTop + innerH * t;
      chartSvg.appendChild(svgNode('line', {
        x1: padX - 10, y1: gy, x2: chartW - padX + 10, y2: gy,
        stroke: 'currentColor', 'stroke-opacity': '0.1', 'stroke-dasharray': '3 4',
      }));
    });

    if (areaPath) chartSvg.appendChild(svgNode('path', { d: areaPath, fill: 'url(#tkExtAreaGrad)' }));

    points.forEach((p) => {
      const barW = 18;
      const baseLine = padTop + innerH;
      const barH = Math.max(4, baseLine - p.y);
      const grp = svgNode('g');
      grp.style.cursor = 'pointer';
      const rect = svgNode('rect', {
        x: p.x - barW / 2, y: baseLine - barH, width: barW, height: barH,
        rx: '5', fill: 'url(#tkExtBarGrad)', opacity: '0.76',
      });
      const hit = svgNode('rect', {
        x: p.x - 20, y: padTop, width: 40, height: innerH + padBottom, fill: 'transparent',
      });
      grp.addEventListener('mouseenter', () => {
        rect.setAttribute('opacity', '1');
        tooltip.textContent = `${p.key}: ${p.count} runs · ${p.recordsSaved} saved`;
        tooltip.style.display = 'block';
      });
      grp.addEventListener('mouseleave', () => {
        rect.setAttribute('opacity', '0.76');
        tooltip.style.display = 'none';
      });
      grp.append(rect, hit);
      chartSvg.appendChild(grp);
    });

    if (linePath) {
      chartSvg.appendChild(svgNode('path', {
        d: linePath, fill: 'none', stroke: 'url(#tkExtLineGrad)',
        'stroke-width': '2.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
      }));
    }

    points.forEach((p) => {
      chartSvg.appendChild(svgNode('circle', {
        cx: p.x, cy: p.y, r: '3.8', fill: '#F8FAFC', stroke: '#38BDF8', 'stroke-width': '2',
      }));
      const txt = svgNode('text', {
        x: p.x, y: chartH - 6, 'text-anchor': 'middle', fill: 'currentColor',
        'fill-opacity': '0.72', 'font-size': '10.5',
      });
      txt.textContent = p.label;
      chartSvg.appendChild(txt);
    });

    chartWrap.appendChild(chartSvg);
    chartCard.appendChild(chartWrap);
  }

  // Category Breakdown Legend
  if (records.length > 0) {
    const palette = {
      'Business Research': '#3B82F6',
      'Website Research': '#10B981',
      'Link Research': '#8B5CF6',
      'Data Management': '#F59E0B',
      'Security & Auth': '#06B6D4',
      General: '#64748B',
    };
    const catMap = new Map();
    records.forEach((r) => {
      const k = r.category || 'General';
      catMap.set(k, (catMap.get(k) || 0) + 1);
    });
    const legend = makeEl('div', '');
    legend.style.display = 'flex';
    legend.style.flexWrap = 'wrap';
    legend.style.gap = '10px';
    legend.style.paddingTop = '10px';
    legend.style.borderTop = '1px solid var(--border-color)';
    legend.style.fontSize = '11px';
    Array.from(catMap.entries()).forEach(([cat, cnt]) => {
      const item = makeEl('span', '');
      item.style.display = 'inline-flex';
      item.style.alignItems = 'center';
      item.style.gap = '5px';
      const dot = makeEl('span', '');
      dot.style.width = '7px';
      dot.style.height = '7px';
      dot.style.borderRadius = '999px';
      dot.style.background = palette[cat] || '#38BDF8';
      item.append(dot, makeEl('span', '', `${cat}: ${cnt}`));
      legend.appendChild(item);
    });
    chartCard.appendChild(legend);
  }

  // Panel 2 (Section K): Workspace & Storage Overview + Recent Backups & Exports
  const storageCard = makeEl('div', 'card');
  const storHead = makeEl('div', 'home-panel-head');
  storHead.append(makeEl('div', 'home-panel-title', 'Workspace & Storage Overview'));
  const storLink = makeEl('a', 'home-panel-link', 'Manage →');
  storLink.href = '../settings/settings.html';
  storHead.appendChild(storLink);

  const storageInfo = await compatGetStorageUsage().catch(() => ({ usedBytes: 0, quotaBytes: 5242880 }));
  const estRecordsBytes = Array.isArray(records) && records.length <= 200
    ? JSON.stringify(records).length
    : (Array.isArray(records) ? records.length * 420 : 0);
  const totalUsed = (storageInfo.usedBytes || 0) + estRecordsBytes;
  const quotaBytes = storageInfo.quotaBytes || 5242880;
  const pct = Math.min(100, Math.max(1, Math.round((totalUsed / quotaBytes) * 100)));
  const usedKb = Math.max(1, Math.round(totalUsed / 1024));
  const quotaKb = Math.round(quotaBytes / 1024);

  const storWrap = makeEl('div', 'storage-usage-wrap');
  const ringBox = makeEl('div', '');
  ringBox.style.position = 'relative';
  ringBox.style.width = '78px';
  ringBox.style.height = '78px';
  ringBox.style.flexShrink = '0';

  const ns = 'http://www.w3.org/2000/svg';
  const ringSvg = document.createElementNS(ns, 'svg');
  ringSvg.setAttribute('viewBox', '0 0 80 80');
  ringSvg.style.width = '100%';
  ringSvg.style.height = '100%';
  ringSvg.style.transform = 'rotate(-90deg)';
  const r = 32;
  const circ = 2 * Math.PI * r;
  const bgC = document.createElementNS(ns, 'circle');
  bgC.setAttribute('cx', '40');
  bgC.setAttribute('cy', '40');
  bgC.setAttribute('r', String(r));
  bgC.setAttribute('fill', 'none');
  bgC.setAttribute('stroke', 'var(--border-color)');
  bgC.setAttribute('stroke-width', '8');
  const fgC = document.createElementNS(ns, 'circle');
  fgC.setAttribute('cx', '40');
  fgC.setAttribute('cy', '40');
  fgC.setAttribute('r', String(r));
  fgC.setAttribute('fill', 'none');
  fgC.setAttribute('stroke', '#10b981');
  fgC.setAttribute('stroke-width', '8');
  fgC.setAttribute('stroke-linecap', 'round');
  fgC.setAttribute('stroke-dasharray', String(circ));
  fgC.setAttribute('stroke-dashoffset', String(circ * (1 - pct / 100)));
  ringSvg.append(bgC, fgC);

  const pctOverlay = makeEl('div', '', `${pct}%`);
  pctOverlay.style.position = 'absolute';
  pctOverlay.style.inset = '0';
  pctOverlay.style.display = 'flex';
  pctOverlay.style.alignItems = 'center';
  pctOverlay.style.justifyContent = 'center';
  pctOverlay.style.fontWeight = '800';
  pctOverlay.style.fontSize = '13px';
  pctOverlay.style.fontVariantNumeric = 'tabular-nums';
  ringBox.append(ringSvg, pctOverlay);

  const storMeta = makeEl('div', '');
  storMeta.append(
    makeEl('div', '', `${usedKb.toLocaleString()} KB / ${quotaKb.toLocaleString()} KB`),
    makeEl('div', '', `${records.length} IndexedDB records stored`),
    makeEl('div', '', settings?.general?.autoSaveResults !== false ? '✓ Auto-Save Enabled' : '○ Manual Save Mode')
  );
  storMeta.children[0].style.fontWeight = '700';
  storMeta.children[0].style.fontSize = '12.5px';
  storMeta.children[1].style.fontSize = '11.5px';
  storMeta.children[1].style.color = 'var(--text-muted)';
  storMeta.children[1].style.marginTop = '3px';
  storMeta.children[2].style.fontSize = '11.5px';
  storMeta.children[2].style.color = 'var(--success)';
  storMeta.children[2].style.fontWeight = '700';
  storMeta.children[2].style.marginTop = '4px';
  storWrap.append(ringBox, storMeta);

  const bkpBlock = makeEl('div', '');
  bkpBlock.style.marginTop = '12px';
  bkpBlock.style.paddingTop = '10px';
  bkpBlock.style.borderTop = '1px solid var(--border-color)';
  const bkpHdr = makeEl('div', '');
  bkpHdr.style.display = 'flex';
  bkpHdr.style.justifyContent = 'space-between';
  bkpHdr.style.alignItems = 'center';
  bkpHdr.style.fontSize = '11px';
  const bkpT = makeEl('span', '', 'Recent Backups & Exports');
  bkpT.style.fontWeight = '700';
  bkpT.style.color = 'var(--text-muted)';
  const bkpBtn = makeEl('button', 'home-panel-link', 'Export CSV/JSON');
  bkpBtn.type = 'button';
  bkpBtn.style.fontSize = '11px';
  bkpBtn.addEventListener('click', () => {
    const exp = TOOL_DEFINITIONS.find((t) => t.id === 'csv-exporter');
    if (exp) openToolPage(exp);
    else switchView('workspace');
  });
  bkpHdr.append(bkpT, bkpBtn);
  bkpBlock.appendChild(bkpHdr);

  if (!backups.length) {
    const noBkp = makeEl('div', '', 'No backups exported yet.');
    noBkp.style.fontSize = '11px';
    noBkp.style.color = 'var(--text-muted)';
    noBkp.style.marginTop = '6px';
    bkpBlock.appendChild(noBkp);
  } else {
    backups.slice(0, 3).forEach((b) => {
      const row = makeEl('div', '');
      row.style.display = 'flex';
      row.style.justifyContent = 'space-between';
      row.style.fontSize = '11px';
      row.style.marginTop = '5px';
      const tp = makeEl('span', '', b.type || 'Export');
      tp.style.fontWeight = '600';
      const tm = makeEl('span', '', formatRelTimeIso(b.timestamp));
      tm.style.color = 'var(--text-muted)';
      tm.style.fontVariantNumeric = 'tabular-nums';
      row.append(tp, tm);
      bkpBlock.appendChild(row);
    });
  }

  storageCard.append(storHead, storWrap, bkpBlock);
  bottomRow.append(chartCard, storageCard);
}

function createToolCard(tool) {
  const effLang = getEffectiveLang();
  const loc = localizeTool(tool, effLang);
  const card = document.createElement('div');
  card.className = 'tool-card';
  card.setAttribute('role', 'button');
  card.tabIndex = 0;

  const topRow = makeEl('div', 'tool-card-top');
  const leftGroup = makeEl('div', 'tool-card-header');
  leftGroup.style.minWidth = '0';
  leftGroup.style.flex = '1';

  const iconBox = makeEl('div', 'tool-icon-badge');
  applyGlowBadgeStyle(iconBox, tool.id, tool.accent || '#4f46e5');
  iconBox.appendChild(createToolSvgElement(tool.id, 18));

  const meta = makeEl('div');
  meta.style.minWidth = '0';
  const cat = document.createElement('div');
  cat.style.fontSize = '11px';
  cat.style.fontWeight = '600';
  cat.style.color = 'var(--text-muted)';
  cat.textContent = localizeCategory(tool.category, effLang);

  const title = document.createElement('div');
  title.style.fontWeight = '800';
  title.style.fontSize = '14px';
  title.style.color = 'var(--text-primary)';
  title.style.overflow = 'hidden';
  title.style.textOverflow = 'ellipsis';
  title.style.whiteSpace = 'nowrap';
  title.textContent = loc.name;

  meta.append(cat, title);
  leftGroup.append(iconBox, meta);

  const rightActions = makeEl('div', '');
  rightActions.style.display = 'flex';
  rightActions.style.alignItems = 'center';
  rightActions.style.gap = '4px';
  rightActions.style.flexShrink = '0';

  const isFav = Array.isArray(settings?.favoriteToolIds) && settings.favoriteToolIds.includes(tool.id);
  const favBtn = makeEl('button', `tool-fav-btn${isFav ? ' is-fav' : ''}`, isFav ? '★' : '☆');
  favBtn.type = 'button';
  favBtn.title = isFav
    ? (effLang === 'bn' ? 'প্রিয় তালিকায় পিন করা' : 'Pinned in Favorites')
    : (effLang === 'bn' ? 'প্রিয় তালিকায় যোগ করুন' : 'Pin to Favorites');
  favBtn.setAttribute('aria-label', `${isFav ? 'Remove' : 'Pin'} ${loc.name} ${isFav ? 'from' : 'to'} favorites`);
  favBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleFavoriteTool(tool.id);
  });

  const arrowWrap = makeEl('span', 'tool-card-arrow');
  const arrowSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  arrowSvg.setAttribute('width', '14');
  arrowSvg.setAttribute('height', '14');
  arrowSvg.setAttribute('viewBox', '0 0 24 24');
  arrowSvg.setAttribute('fill', 'none');
  arrowSvg.setAttribute('stroke', 'currentColor');
  arrowSvg.setAttribute('stroke-width', '2.2');
  arrowSvg.setAttribute('stroke-linecap', 'round');
  arrowSvg.setAttribute('stroke-linejoin', 'round');
  const p1 = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p1.setAttribute('d', 'M5 12h14');
  const p2 = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p2.setAttribute('d', 'm12 5 7 7-7 7');
  arrowSvg.append(p1, p2);
  arrowWrap.appendChild(arrowSvg);

  rightActions.append(favBtn, arrowWrap);
  topRow.append(leftGroup, rightActions);

  const desc = document.createElement('div');
  desc.style.fontSize = '12px';
  desc.style.lineHeight = '1.5';
  desc.style.color = 'var(--text-secondary)';
  desc.style.flex = '1';
  desc.textContent = loc.shortDesc;

  card.addEventListener('click', () => openToolModal(tool));
  card.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openToolModal(tool);
    }
  });

  card.append(topRow, desc);
  return card;
}

function renderLauncher() {
  const effLang = getEffectiveLang();
  const globalSearch = document.getElementById('globalToolSearch');
  const localSearch = document.getElementById('launcherSearchInput');
  const localClear = document.getElementById('launcherSearchClear');
  const resetBtn = document.getElementById('launcherResetFilters');
  const countBadge = document.getElementById('launcherCountBadge');

  if (localSearch && !localSearch.dataset.bound) {
    localSearch.dataset.bound = '1';
    localSearch.addEventListener('input', () => {
      if (globalSearch && globalSearch.value !== localSearch.value) {
        globalSearch.value = localSearch.value;
      }
      renderLauncher();
    });
  }
  if (localClear && !localClear.dataset.bound) {
    localClear.dataset.bound = '1';
    localClear.addEventListener('click', () => {
      if (localSearch) localSearch.value = '';
      if (globalSearch) globalSearch.value = '';
      renderLauncher();
      localSearch?.focus();
    });
  }
  if (resetBtn && !resetBtn.dataset.bound) {
    resetBtn.dataset.bound = '1';
    resetBtn.addEventListener('click', () => {
      if (localSearch) localSearch.value = '';
      if (globalSearch) globalSearch.value = '';
      activeCategory = 'All';
      document.querySelectorAll('#categoryFilters .segmented-tab-btn').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-category') === 'All');
      });
      renderLauncher();
    });
  }

  const qRaw = (localSearch && localSearch.value !== undefined && document.activeElement === localSearch)
    ? localSearch.value
    : (globalSearch?.value || localSearch?.value || '');
  if (localSearch && document.activeElement !== localSearch && localSearch.value !== qRaw) {
    localSearch.value = qRaw;
  }
  const q = (qRaw || '').trim().toLowerCase();
  if (localClear) localClear.style.display = q.length > 0 ? 'inline-flex' : 'none';
  if (resetBtn) resetBtn.style.display = (q.length > 0 || activeCategory !== 'All') ? 'inline-flex' : 'none';

  const grid = document.getElementById('launcherGrid');
  grid.innerHTML = '';

  const enabledCountAll = TOOL_DEFINITIONS.filter((t) => settings.enabledTools[t.id] !== false).length;
  const allTabBtn = document.querySelector('#categoryFilters .segmented-tab-btn[data-category="All"]');
  if (allTabBtn) {
    allTabBtn.textContent = `${localizeCategory('All', effLang)} (${enabledCountAll})`;
  }
  const launcherSub = document.getElementById('launcherHeroSub');
  if (launcherSub) {
    launcherSub.textContent = effLang === 'bn'
      ? `${enabledCountAll}টি সক্রিয় রিসার্চ, ভেরিফিকেশন ও অটোমেশন টুল এক্সপ্লোর করুন।`
      : `Explore ${enabledCountAll} active research, verification & automation tools.`;
  }

  const enabledTools = TOOL_DEFINITIONS.filter((t) => {
    if (settings.enabledTools[t.id] === false) return false;
    if (activeCategory !== 'All' && t.category !== activeCategory) return false;
    if (q) {
      const loc = localizeTool(t, 'bn');
      const hay = `${t.name} ${t.shortDesc} ${t.category} ${loc.name} ${loc.shortDesc}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (countBadge) {
    countBadge.textContent = effLang === 'bn'
      ? `মোট ${enabledCountAll}টির মধ্যে ${enabledTools.length}টি টুল দেখানো হচ্ছে`
      : `Showing ${enabledTools.length} of ${enabledCountAll} tools`;
  }

  if (!enabledTools.length) {
    const card = document.createElement('div');
    card.className = 'card tk-ext-at-empty';
    card.textContent = effLang === 'bn'
      ? 'আপনার সার্চের সাথে কোনো সক্রিয় টুল মেলেনি। সার্চ মুছে আবার চেষ্টা করুন।'
      : 'No enabled tools match your current filter. Adjust search or enable tools in Settings.';
    grid.appendChild(card);
    return;
  }

  for (const tool of enabledTools) {
    grid.appendChild(createToolCard(tool));
  }
}

function renderWorkspace() {
  const q = (document.getElementById('workspaceSearch').value || '').trim().toLowerCase();
  const cat = document.getElementById('workspaceCategoryFilter').value;
  const tbody = document.getElementById('workspaceTableBody');
  tbody.innerHTML = '';

  const filtered = records.filter((r) => {
    if (cat !== 'All' && r.category !== cat) return false;
    if (q) {
      const hay = `${r.title} ${r.url} ${r.category} ${(r.tags || []).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (!filtered.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 7;
    td.style.textAlign = 'center';
    td.style.padding = '28px';
    td.style.color = 'var(--text-muted)';
    td.textContent = 'No records found. Use enabled tools or CSV Importer to collect research records.';
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  for (const r of filtered) {
    const tr = document.createElement('tr');

    const tdCb = document.createElement('td');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = selectedIds.has(r.id);
    cb.addEventListener('change', () => {
      if (cb.checked) selectedIds.add(r.id);
      else selectedIds.delete(r.id);
    });
    tdCb.appendChild(cb);

    const tdTitle = document.createElement('td');
    tdTitle.textContent = r.title;

    const tdUrl = document.createElement('td');
    tdUrl.style.maxWidth = '280px';
    tdUrl.style.overflow = 'hidden';
    tdUrl.style.textOverflow = 'ellipsis';
    tdUrl.style.whiteSpace = 'nowrap';
    tdUrl.textContent = r.url || '—';

    const tdCat = document.createElement('td');
    tdCat.textContent = r.category;

    const tdStatus = document.createElement('td');
    tdStatus.textContent = r.verificationStatus;

    const tdDate = document.createElement('td');
    tdDate.textContent = new Date(r.collectedAt).toLocaleDateString();

    const tdAct = document.createElement('td');
    const delBtn = document.createElement('button');
    delBtn.className = 'btn';
    delBtn.type = 'button';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', async () => {
      await deleteRecords([r.id]);
      await refreshData();
      showToast('Record deleted.');
    });
    tdAct.appendChild(delBtn);

    tr.append(tdCb, tdTitle, tdUrl, tdCat, tdStatus, tdDate, tdAct);
    tbody.appendChild(tr);
  }
}

const openToolModal = (...args) => openToolPage(...args);

async function openToolPage(tool) {
  if (!tool) return;
  if (!settings) {
    settings = await loadSettings();
  }
  if (settings.general && settings.general.extensionEnabled === false) {
    showToast('Master Extension Switch is OFF in Settings. Turn it ON in General Settings to run tools.');
    return;
  }
  if (settings.enabledTools[tool.id] === false) {
    showToast(tool.whenDisabled);
    return;
  }

  if (tool.id === 'business-info-extractor') {
    activeModalToolId = null;
    switchView('business-extractor');
    return;
  }
  if (tool.id === 'b2b-lead-enrichment') {
    activeModalToolId = null;
    switchView('b2b-enrichment');
    return;
  }
  if (tool.id === 'email-verification-tool') {
    activeModalToolId = null;
    switchView('email-verifier');
    return;
  }
  if (tool.id === 'advanced-email-finder') {
    activeModalToolId = null;
    switchView('advanced-email-finder');
    return;
  }
  if (tool.id === 'advanced-excel-duplicate-remover') {
    activeModalToolId = null;
    switchView('excel-dedupe');
    return;
  }
  if (tool.id === 'advanced-identity-generator') {
    activeModalToolId = null;
    switchView('identity-generator');
    return;
  }
  if (tool.id === 'linkbridge-linkedin-launcher') {
    activeModalToolId = null;
    switchView('linkbridge-launcher');
    return;
  }
  if (tool.id === 'bulk-search') {
    activeModalToolId = null;
    switchView('bulk-search');
    return;
  }

  activeModalToolId = tool.id;
  setToolRuntimeState(tool.id, TOOL_STATES.READY);
  const topBarHost = document.getElementById('toolPageTopBarHost');
  if (topBarHost) {
    topBarHost.innerHTML = '';
    topBarHost.appendChild(createUniversalToolTopBar(tool.id));
  }
  const pageShell = document.querySelector('#view-tool-page .tool-page-shell');
  const isNativeCosmicTool =
    tool.id === 'review-finder' ||
    tool.id === 'social-profile-organizer' ||
    tool.id === 'profile-name-short-url' ||
    tool.id === 'mail-hunter';
  if (pageShell) {
    pageShell.classList.toggle('is-native-cosmic', isNativeCosmicTool);
  }
  const pageIconBox = document.getElementById('toolPageIcon');
  if (pageIconBox) {
    pageIconBox.innerHTML = '';
    applyGlowBadgeStyle(pageIconBox, tool.id, tool.accent || '#4f46e5');
    pageIconBox.appendChild(createToolSvgElement(tool.id, 18));
  }
  const effLangOpen = getEffectiveLang();
  const locOpen = localizeTool(tool, effLangOpen);
  const titleEl = document.getElementById('toolPageTitle');
  if (titleEl) {
    const rawName = String(locOpen.name || '').trim();
    const lastSp = rawName.lastIndexOf(' ');
    titleEl.innerHTML = '';
    if (lastSp > 0) {
      titleEl.appendChild(document.createTextNode(rawName.slice(0, lastSp + 1)));
      const gold = document.createElement('span');
      gold.className = 'rf-title-gold';
      gold.textContent = rawName.slice(lastSp + 1);
      titleEl.appendChild(gold);
    } else {
      titleEl.textContent = rawName;
    }
  }
  const descEl = document.getElementById('toolPageDesc');
  if (descEl) descEl.textContent = locOpen.shortDesc || localizeCategory(tool.category, effLangOpen);
  const bodyHost = document.getElementById('toolPageBody');
  if (!window.__tkToolPagePanelMap) {
    window.__tkToolPagePanelMap = new Map();
  }
  const panelMap = window.__tkToolPagePanelMap;
  for (const [tid, panelEl] of panelMap.entries()) {
    panelEl.style.display = tid === tool.id ? 'block' : 'none';
  }
  if (panelMap.has(tool.id)) {
    const existingPanel = panelMap.get(tool.id);
    if (existingPanel && existingPanel.parentElement === bodyHost) {
      existingPanel.style.display = 'block';
      switchView('tool-page');
      return;
    }
  }
  const body = document.createElement('div');
  body.className = 'tool-page-panel';
  body.dataset.toolPanelId = tool.id;
  body.style.display = 'block';
  panelMap.set(tool.id, body);
  bodyHost.appendChild(body);
  switchView('tool-page');

  const statusBanner = makeEl('div', 'ext-status-banner', 'Enter input or choose a browser tab to run.');
  const createExtProgressBar = () => {
    const wrap = makeEl('div', 'ext-progress-wrap');
    wrap.style.display = 'none';
    const head = makeEl('div', 'ext-progress-head');
    const lbl = makeEl('span', '', 'Processing...');
    const pct = makeEl('span', 'ext-progress-pct', '0%');
    head.append(lbl, pct);
    const track = makeEl('div', 'progress-track');
    const fill = makeEl('div', 'progress-fill');
    fill.style.width = '0%';
    track.appendChild(fill);
    wrap.append(head, track);
    let timer = null;
    return {
      el: wrap,
      set(visible, value = 0, text = 'Processing...') {
        if (timer) {
          clearInterval(timer);
          timer = null;
        }
        wrap.style.display = visible ? 'flex' : 'none';
        const c = Math.max(0, Math.min(100, Math.round(value)));
        lbl.textContent = text;
        pct.textContent = `${c}%`;
        fill.style.width = `${c}%`;
      },
      startTimed(text = 'Processing...', maxPct = 90) {
        if (timer) clearInterval(timer);
        let cur = 10;
        wrap.style.display = 'flex';
        lbl.textContent = text;
        pct.textContent = `${cur}%`;
        fill.style.width = `${cur}%`;
        timer = setInterval(() => {
          cur = Math.min(maxPct, cur + 8);
          pct.textContent = `${cur}%`;
          fill.style.width = `${cur}%`;
        }, 450);
      },
      stopTimed(finalPct = 100, text = 'Completed') {
        if (timer) {
          clearInterval(timer);
          timer = null;
        }
        const c = Math.max(0, Math.min(100, Math.round(finalPct)));
        lbl.textContent = text;
        pct.textContent = `${c}%`;
        fill.style.width = `${c}%`;
      },
    };
  };
  const resultsSurface = makeEl('div', '');
  resultsSurface.style.display = 'flex';
  resultsSurface.style.flexDirection = 'column';
  resultsSurface.style.gap = '10px';

  const actionsRow = document.createElement('div');
  actionsRow.style.display = 'flex';
  actionsRow.style.gap = '10px';
  actionsRow.style.flexWrap = 'wrap';

  let lastExtractedRecords = [];
  let lastRawCopyText = '';
  let lastExcelCopyText = '';

  const copyOutputBtn = document.createElement('button');
  copyOutputBtn.className = 'btn btn-indigo';
  copyOutputBtn.type = 'button';
  copyOutputBtn.textContent = 'Copy Result';
  copyOutputBtn.addEventListener('click', async () => {
    const textToCopy = lastRawCopyText || '';
    if (!textToCopy) {
      showToast('Run the tool first to copy results.');
      return;
    }
    await copyTextToClipboard(textToCopy);
    copyOutputBtn.textContent = 'Copied!';
    showToast('Result data copied to clipboard.');
    setTimeout(() => {
      copyOutputBtn.textContent = 'Copy Result';
    }, 1800);
  });

  const copyExcelBtn = document.createElement('button');
  copyExcelBtn.className = 'btn btn-teal ext-extra-excel-btn';
  copyExcelBtn.type = 'button';
  copyExcelBtn.textContent = 'Copy for Excel';
  copyExcelBtn.addEventListener('click', async () => {
    let tsv = lastExcelCopyText;
    if (!tsv && lastExtractedRecords.length) {
      tsv = toExcelTsv(
        ['Title', 'URL', 'Category', 'Verification', 'Source URL'],
        lastExtractedRecords.map((r) => [r.title || '', r.url || '', r.category || '', r.verificationStatus || '', r.sourceUrl || ''])
      );
    }
    if (!tsv) {
      showToast('Run the tool first to copy for Excel.');
      return;
    }
    await copyTextToClipboard(tsv);
    copyExcelBtn.textContent = 'Copied Excel!';
    showToast('Tab-separated data copied — paste directly into Excel.');
    setTimeout(() => {
      copyExcelBtn.textContent = 'Copy for Excel';
    }, 1800);
  });

  const saveWorkspaceBtn = document.createElement('button');
  saveWorkspaceBtn.className = 'btn btn-success ext-extra-save-btn';
  saveWorkspaceBtn.type = 'button';
  saveWorkspaceBtn.textContent = 'Save Results to Workspace';
  saveWorkspaceBtn.addEventListener('click', async () => {
    if (!lastExtractedRecords.length) {
      showToast('Run the tool first to generate records.');
      return;
    }
    await saveRecords(lastExtractedRecords);
    await refreshData();
    showToast(`Saved ${lastExtractedRecords.length} record(s) to Data Workspace.`);
  });

  const createTabPicker = () => {
    const tabSelect = document.createElement('select');
    tabSelect.className = 'select';
    const placeholderOpt = document.createElement('option');
    placeholderOpt.value = '';
    placeholderOpt.textContent = 'Select an open browser tab (or enter bulk public URLs below)...';
    tabSelect.appendChild(placeholderOpt);
    sendBgMessage({ action: 'LIST_OPEN_TABS', toolId: tool.id })
      .then((resp) => {
        if (!resp || !Array.isArray(resp.tabs)) return;
        for (const t of resp.tabs) {
          const opt = document.createElement('option');
          opt.value = String(t.id);
          opt.textContent = `${t.title.slice(0, 60)} — ${t.url}`;
          tabSelect.appendChild(opt);
        }
      })
      .catch(() => {
        // ignore outside chrome context
      });
    return tabSelect;
  };

  if (tool.id === 'social-profile-organizer') {
    const { mountSocialOrganizerExtensionUI } = await lazyImport('./social-organizer-ui.js');
    await mountSocialOrganizerExtensionUI({
      body,
      tool,
      sendBgMessage,
      executeToolWithGuard,
      recordToolExecution: async (...args) => {
        stats = await recordToolExecution(...args);
        return stats;
      },
      saveRecords,
      refreshData,
      showToast,
      copyTextToClipboard,
      downloadFile,
      getSettings: () => settings,
    });
  } else if (tool.id === 'profile-name-short-url') {
    const { mountProfileShortUrlExtensionUI } = await lazyImport('./profile-short-url-ui.js');
    await mountProfileShortUrlExtensionUI({
      body,
      tool,
      sendBgMessage,
      executeToolWithGuard,
      recordToolExecution: async (...args) => {
        stats = await recordToolExecution(...args);
        return stats;
      },
      saveRecords,
      refreshData,
      showToast,
      copyTextToClipboard,
      downloadFile,
      getSettings: () => settings,
    });
  } else if (tool.id === 'review-finder') {
    const { mountReviewFinderExtensionUI } = await lazyImport('./review-finder-ui.js');
    await mountReviewFinderExtensionUI({
      body,
      tool,
      sendBgMessage,
      executeToolWithGuard,
      recordToolExecution: async (...args) => {
        stats = await recordToolExecution(...args);
        return stats;
      },
      saveRecords,
      refreshData,
      showToast,
      copyTextToClipboard,
      downloadFile,
    });
  } else if (tool.id === 'gmaps-business-extractor') {
    const { mountGmapsExtractorExtensionUI } = await lazyImport('./gmaps-extractor-ui.js');
    await mountGmapsExtractorExtensionUI({
      body,
      tool,
      executeToolWithGuard,
      recordToolExecution: async (...args) => {
        stats = await recordToolExecution(...args);
        return stats;
      },
      saveRecords,
      refreshData,
      showToast,
      copyTextToClipboard,
      downloadFile,
      getSettings: () => settings,
    });
  } else if (tool.id === 'linkedin-mail-hunter' || tool.id === 'mail-hunter') {
    const { mountMailHunterExtensionUI } = await lazyImport('./mail-hunters-ui.js');
    await mountMailHunterExtensionUI({
      body,
      tool,
      sendBgMessage,
      executeToolWithGuard,
      recordToolExecution: async (...args) => {
        stats = await recordToolExecution(...args);
        return stats;
      },
      saveRecords,
      refreshData,
      showToast,
      copyTextToClipboard,
      downloadFile,
      getSettings: () => settings,
    });
  } else if (tool.id === 'totp-2fa-analyzer') {
    const { mountTotpAnalyzerExtensionUI } = await lazyImport('./totp-analyzer-ui.js');
    await mountTotpAnalyzerExtensionUI({
      body,
      tool,
      executeToolWithGuard,
      recordToolExecution: async (...args) => {
        stats = await recordToolExecution(...args);
        return stats;
      },
      showToast,
      copyTextToClipboard,
    });
  } else if (tool.id === 'website-analyzer') {
    // Dedicated Website Analyzer Audit Dashboard (Unified 1-Box Target + Optional Competitors)
    const targetTa = makeEl('textarea', 'textarea');
    targetTa.rows = 3;
    targetTa.placeholder =
      'Line 1: Target Website URL (e.g. https://example.com)\nLines 2–4 (optional): Add up to 3 Competitor URLs for side-by-side audit';

    const clearTopRow = makeEl('div', '');
    clearTopRow.style.display = 'flex';
    clearTopRow.style.justifyContent = 'space-between';
    clearTopRow.style.alignItems = 'center';
    const lbl = makeEl('span', '', 'Target Website URL (Line 1) & Optional Competitors (Lines 2–4)');
    lbl.style.fontSize = '12px';
    lbl.style.fontWeight = '700';
    const clearBtn = makeEl('button', 'biz-clear-top-btn', 'Clear');
    clearBtn.type = 'button';
    clearTopRow.append(lbl, clearBtn);

    const runBtn = makeEl('button', 'btn btn-scan', 'Analyze Website & Competitors');
    runBtn.type = 'button';
    const analyzerProgress = createExtProgressBar();
    const dashboardHost = makeEl('div', '');

    const parseAnalyzerLines = () => {
      const lines = targetTa.value
        .split(/[\r\n,]+/)
        .map((s) => (settings?.automation?.autoCleanUrls ? (cleanSingleUrl(s.trim()).cleaned || s.trim()) : s.trim()))
        .filter(Boolean);
      return {
        target: lines[0] || '',
        competitors: lines.slice(1, 4),
      };
    };

    clearBtn.addEventListener('click', () => {
      targetTa.value = '';
      dashboardHost.innerHTML = '';
      analyzerProgress.set(false);
      statusBanner.textContent = 'Cleared.';
    });

    runBtn.addEventListener('click', async () => {
      try {
        await executeToolWithGuard(tool.id, async () => {
          const { target, competitors } = parseAnalyzerLines();
          if (!target) throw new Error('Enter a target website URL on Line 1 to audit.');
          statusBanner.textContent = `Auditing ${target} (DNS, SSL, SEO, Performance, Security & Links)...`;
          runBtn.disabled = true;
          analyzerProgress.startTimed(`Auditing ${target}${competitors.length ? ` + ${competitors.length} competitor(s)` : ''}...`, 90);
          const resp = await sendBgMessage({
            action: 'ANALYZE_WEBSITE',
            url: target,
            competitors,
            toolId: tool.id,
          });
          analyzerProgress.stopTimed(100, `Audit complete for ${resp.report.domain}`);
          const { renderWebsiteAnalyzerDashboard } = await lazyImport('./analyzer-ui.js');
          renderWebsiteAnalyzerDashboard(dashboardHost, resp.report, {
            copyTextToClipboard,
            downloadBinaryFile,
            downloadFile,
            saveRecords,
            refreshData,
            showToast,
          });
          if (settings?.automation?.autoSaveResults || settings?.general?.autoSaveResults) {
            await saveRecords([
              {
                title: `${resp.report.domain} (Score ${resp.report.overallScore}/100)`,
                url: resp.report.url || target,
                sourceUrl: target,
                category: 'Website Research',
                verificationStatus: 'verified',
                toolId: tool.id,
                details: resp.report,
              },
            ]);
          }
          statusBanner.textContent = `Audit complete for ${resp.report.domain} — Overall Score: ${resp.report.overallScore}/100`;
          stats = await recordToolExecution(tool.id, `Audited ${resp.report.domain} (${resp.report.overallScore}/100)`);
          await refreshData();
          showToast('Website audit finished.');
        });
      } catch (err) {
        analyzerProgress.set(false);
        statusBanner.textContent = `Error: ${err.message}`;
        showToast(err.message);
      } finally {
        runBtn.disabled = false;
        setTimeout(() => analyzerProgress.set(false), 1200);
      }
    });

    const basicHost = makeEl('div', '');
    basicHost.style.display = 'flex';
    basicHost.style.flexDirection = 'column';
    basicHost.style.gap = '12px';
    basicHost.append(clearTopRow, targetTa, runBtn, analyzerProgress.el, statusBanner, dashboardHost);

    const mountDualModeSwitcher = await loadDualModeSwitcher();
    await mountDualModeSwitcher({
      host: body,
      toolId: tool.id,
      basicContainer: basicHost,
      getSettings: () => settings,
      getInitialInput: () => parseAnalyzerLines().target,
      getExtraParams: () => ({
        competitors: parseAnalyzerLines().competitors,
      }),
      executeToolWithGuard,
      recordToolExecution: async (...args) => {
        stats = await recordToolExecution(...args);
        return stats;
      },
      saveRecords,
      refreshData,
      showToast,
      copyTextToClipboard,
      downloadFile,
    });
  } else if (tool.id === 'link-extractor') {
    const tabSelect = createTabPicker();
    const urlTa = makeEl('textarea', 'textarea');
    urlTa.placeholder = 'Enter one or more public https:// URLs in bulk (one per line)...';

    const topBar = makeEl('div', '');
    topBar.style.display = 'flex';
    topBar.style.justifyContent = 'space-between';
    topBar.style.alignItems = 'center';
    topBar.style.flexWrap = 'wrap';
    topBar.style.gap = '8px';

    const dedupeWrap = makeEl('label', '');
    dedupeWrap.style.display = 'inline-flex';
    dedupeWrap.style.alignItems = 'center';
    dedupeWrap.style.gap = '6px';
    dedupeWrap.style.fontSize = '12px';
    dedupeWrap.style.fontWeight = '600';
    dedupeWrap.style.cursor = 'pointer';
    const dedupeCb = document.createElement('input');
    dedupeCb.type = 'checkbox';
    dedupeCb.checked = settings?.automation?.autoRemoveDuplicates !== false;
    dedupeWrap.append(dedupeCb, makeEl('span', '', 'Remove Duplicate Links'));

    const clearTopBtn = makeEl('button', 'biz-clear-top-btn', 'Clear');
    clearTopBtn.type = 'button';
    topBar.append(dedupeWrap, clearTopBtn);

    const linkPillsBar = makeEl('div', 'filter-pills-bar ext-extra-filter-bar');
    const searchRow = makeEl('div', 'ext-extra-filter-bar');
    searchRow.style.display = 'flex';
    searchRow.style.gap = '8px';
    searchRow.style.flexWrap = 'wrap';

    const typeFilterSelect = makeEl('select', 'select');
    typeFilterSelect.style.display = 'none';
    [
      ['all', 'All Categories'],
      ['internal', 'Internal Links'],
      ['external', 'External Links'],
      ['social', 'Social Links'],
      ['other', 'Other Links'],
    ].forEach(([v, l]) => {
      const o = makeEl('option', '', l);
      o.value = v;
      typeFilterSelect.appendChild(o);
    });

    const filterInput = makeEl('input', 'input');
    filterInput.style.flex = '1';
    filterInput.style.minWidth = '180px';
    filterInput.placeholder = 'Filter by link URL, domain, anchor text...';

    const copyFilteredLinksBtn = makeEl('button', 'btn btn-teal', 'Copy Filtered URLs (0)');
    copyFilteredLinksBtn.type = 'button';
    copyFilteredLinksBtn.addEventListener('click', async () => {
      const urls = latestFilteredLinks.map((i) => i.url).filter(Boolean);
      if (!urls.length) return showToast('No filtered links to copy.');
      await copyTextToClipboard(urls.join('\n'));
      showToast(`Copied ${urls.length} filtered URL(s).`);
    });

    const clearLinkFilterBtn = makeEl('button', 'btn', 'Clear Filter');
    clearLinkFilterBtn.type = 'button';

    searchRow.append(typeFilterSelect, filterInput, clearLinkFilterBtn);

    const summaryCardsBox = makeEl('div', 'cat-summary-grid');
    summaryCardsBox.style.display = 'none';
    const dedupeStatsBanner = makeEl('div', '');
    dedupeStatsBanner.style.fontSize = '12px';
    dedupeStatsBanner.style.color = 'var(--text-secondary)';
    const tableHost = makeEl('div', '');

    let rawPages = [];
    let latestFilteredLinks = [];

    const classifyLinkBucket = (link) => {
      if (!/^https?:/i.test(link.url)) return 'other';
      if (detectSocialPlatformColumn(link.url)) return 'social';
      if (link.type === 'internal') return 'internal';
      return 'external';
    };

    const syncLinkFilterPills = (byCat) => {
      linkPillsBar.innerHTML = '';
      [
        ['all', 'All Links', 'active-indigo', byCat.all.length],
        ['internal', 'Internal', 'active-cyan', byCat.internal.length],
        ['external', 'External', 'active-emerald', byCat.external.length],
        ['social', 'Social', 'active-pink', byCat.social.length],
        ['other', 'Other', 'active-amber', byCat.other.length],
      ].forEach(([key, lbl, activeCls, cnt]) => {
        const pb = makeEl('button', typeFilterSelect.value === key ? `filter-pill ${activeCls}` : 'filter-pill', `${lbl} (${cnt})`);
        pb.type = 'button';
        pb.addEventListener('click', () => {
          typeFilterSelect.value = key;
          renderLinkExtractor();
        });
        linkPillsBar.appendChild(pb);
      });
      copyFilteredLinksBtn.textContent = `Copy Filtered URLs (${latestFilteredLinks.length})`;
      linkPillsBar.appendChild(copyFilteredLinksBtn);
    };

    const renderLinkExtractor = () => {
      if (!rawPages.length) {
        latestFilteredLinks = [];
        summaryCardsBox.style.display = 'none';
        dedupeStatsBanner.textContent = '';
        tableHost.innerHTML = '';
        syncLinkFilterPills({ all: [], internal: [], external: [], social: [], other: [] });
        return;
      }
      const dedupeOn = dedupeCb.checked;
      const mode = typeFilterSelect.value;
      const fq = filterInput.value.trim().toLowerCase();

      const allRaw = [];
      rawPages.forEach((p) => {
        if (p.error) return;
        (p.links || []).forEach((l) => {
          allRaw.push({
            sourcePage: p.url,
            text: l.text || '(no anchor text)',
            url: l.url,
            category: classifyLinkBucket(l),
          });
        });
      });

      const seen = new Set();
      let dupesRemoved = 0;
      const workingList = dedupeOn
        ? allRaw.filter((item) => {
            const k = item.url.toLowerCase().replace(/\/+$/, '');
            if (seen.has(k)) {
              dupesRemoved++;
              return false;
            }
            seen.add(k);
            return true;
          })
        : allRaw;

      const byCat = {
        all: workingList,
        internal: workingList.filter((i) => i.category === 'internal'),
        external: workingList.filter((i) => i.category === 'external'),
        social: workingList.filter((i) => i.category === 'social'),
        other: workingList.filter((i) => i.category === 'other'),
      };

      const filtered = byCat[mode].filter((item) => {
        if (!fq) return true;
        return `${item.url} ${item.text} ${item.sourcePage} ${item.category}`.toLowerCase().includes(fq);
      });
      latestFilteredLinks = filtered;
      syncLinkFilterPills(byCat);

      dedupeStatsBanner.textContent = dedupeOn
        ? `Unique Links: ${workingList.length} (${dupesRemoved} duplicate link(s) removed from ${allRaw.length} total)`
        : `Showing all ${allRaw.length} link(s) including duplicates`;

      summaryCardsBox.style.display = 'grid';
      summaryCardsBox.innerHTML = '';
      [
        ['all', 'Total Links', byCat.all, '#4f46e5'],
        ['internal', 'Internal Links', byCat.internal, '#0284c7'],
        ['external', 'External Links', byCat.external, '#059669'],
        ['social', 'Social Links', byCat.social, '#db2777'],
        ['other', 'Other Links', byCat.other, '#d97706'],
      ].forEach(([key, lbl, list, col]) => {
        const card = makeEl('div', 'cat-summary-card');
        card.style.borderTop = `3px solid ${col}`;
        const top = makeEl('div', 'cat-summary-top');
        const lSpan = makeEl('span', 'summary-chip-label', lbl);
        const copyCatBtn = makeEl('button', 'btn', 'Copy');
        copyCatBtn.type = 'button';
        copyCatBtn.style.padding = '3px 8px';
        copyCatBtn.style.fontSize = '10px';
        copyCatBtn.addEventListener('click', async (e) => {
          e.stopPropagation();
          if (!list.length) return showToast(`No ${lbl.toLowerCase()} to copy.`);
          await copyTextToClipboard(list.map((x) => x.url).join('\n'));
          showToast(`Copied ${list.length} ${lbl.toLowerCase()}.`);
        });
        top.append(lSpan, copyCatBtn);

        const countBtn = makeEl('div', 'summary-chip-val', String(list.length));
        countBtn.style.color = col;
        countBtn.style.cursor = 'pointer';
        countBtn.addEventListener('click', () => {
          typeFilterSelect.value = key;
          renderLinkExtractor();
        });
        card.append(top, countBtn);
        summaryCardsBox.appendChild(card);
      });

      lastExtractedRecords = filtered.map((i) => ({
        title: i.text,
        url: i.url,
        sourceUrl: i.sourcePage,
        category: 'Link Research',
        verificationStatus: 'extracted',
        toolId: tool.id,
        details: { linkCategory: i.category },
      }));
      lastRawCopyText = filtered.map((i) => i.url).join('\n');
      lastExcelCopyText = toExcelTsv(
        ['Category', 'Anchor Text', 'Destination URL', 'Source Page'],
        filtered.map((i) => [i.category, i.text, i.url, i.sourcePage])
      );

      tableHost.innerHTML = '';
      tableHost.appendChild(
        buildTable(
          ['Category', 'Anchor Text', 'URL', 'Source Page'],
          filtered.map((i) => {
            const a = document.createElement('a');
            a.href = i.url;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            a.textContent = i.url;
            a.style.color = 'var(--accent)';
            return [
              makeEl('span', 'badge-pill', i.category),
              i.text.slice(0, 70),
              a,
              i.sourcePage,
            ];
          })
        )
      );
    };

    const copyColsExcelBtn = makeEl('button', 'btn btn-cyan ext-extra-excel-btn', 'Copy Columns for Excel');
    copyColsExcelBtn.type = 'button';
    copyColsExcelBtn.addEventListener('click', async () => {
      if (!rawPages.length) return showToast('Extract links first.');
      const allUrls = [];
      rawPages.forEach((p) => (p.links || []).forEach((l) => allUrls.push(l)));
      const intList = [];
      const extList = [];
      const socList = [];
      const othList = [];
      const seen = new Set();
      allUrls.forEach((l) => {
        const k = l.url.toLowerCase().replace(/\/+$/, '');
        if (dedupeCb.checked && seen.has(k)) return;
        seen.add(k);
        const cat = classifyLinkBucket(l);
        if (cat === 'internal') intList.push(l.url);
        else if (cat === 'external') extList.push(l.url);
        else if (cat === 'social') socList.push(l.url);
        else othList.push(l.url);
      });
      const maxLen = Math.max(1, intList.length, extList.length, socList.length, othList.length);
      const rows = [];
      for (let idx = 0; idx < maxLen; idx++) {
        rows.push([intList[idx] || '', extList[idx] || '', socList[idx] || '', othList[idx] || '']);
      }
      await copyTextToClipboard(toExcelTsv(['Internal Links', 'External Links', 'Social Links', 'Other Links'], rows));
      showToast('Copied categorized link columns for Excel.');
    });

    const linkProgress = createExtProgressBar();
    const runBtn = makeEl('button', 'btn btn-primary', 'Extract Links');
    runBtn.type = 'button';
    runBtn.addEventListener('click', async () => {
      try {
        await executeToolWithGuard(tool.id, async () => {
          const bulkUrls = urlTa.value
            .split(/[\r\n,]+/)
            .map((s) => (settings?.automation?.autoCleanUrls ? (cleanSingleUrl(s.trim()).cleaned || s.trim()) : s.trim()))
            .filter(Boolean);
          const pages = [];
          const totalUnits = (tabSelect.value ? 1 : 0) + bulkUrls.length;
          if (!totalUnits) throw new Error('Select an open tab or enter at least one public URL.');
          let doneUnits = 0;
          linkProgress.set(true, 0, `Extracting links (0/${totalUnits})...`);

          if (tabSelect.value) {
            const res = await sendBgMessage({ action: 'EXTRACT_FROM_TAB', tabId: Number(tabSelect.value), toolId: tool.id });
            pages.push(res.data);
            doneUnits += 1;
            linkProgress.set(true, Math.round((doneUnits / totalUnits) * 100), `Extracted ${doneUnits}/${totalUnits}...`);
          }

          if (bulkUrls.length) {
            const conc = Math.min(getEffectiveConcurrency(settings, tool.id), bulkUrls.length);
            let cursor = 0;
            const resultsArr = new Array(bulkUrls.length);
            const worker = async () => {
              while (cursor < bulkUrls.length) {
                const idx = cursor++;
                const raw = /^https?:\/\//i.test(bulkUrls[idx]) ? bulkUrls[idx] : `https://${bulkUrls[idx]}`;
                statusBanner.textContent = `Extracting links ${idx + 1} / ${bulkUrls.length}: ${raw}...`;
                try {
                  const res = await sendBgMessage({ action: 'FETCH_PUBLIC_HTML', url: raw, toolId: tool.id });
                  resultsArr[idx] = parseHtmlForResearch(res.html, res.finalUrl, res.headers);
                } catch (e) {
                  resultsArr[idx] = { url: raw, error: e.message, links: [] };
                }
                doneUnits += 1;
                linkProgress.set(true, Math.round((doneUnits / totalUnits) * 100), `Extracted ${doneUnits}/${totalUnits}...`);
              }
            };
            await Promise.all(Array.from({ length: conc }, () => worker()));
            pages.push(...resultsArr.filter(Boolean));
          }

          rawPages = pages;
          renderLinkExtractor();
          linkProgress.set(true, 100, `Extracted links from ${pages.length} page(s).`);
          if ((settings?.automation?.autoSaveResults || settings?.general?.autoSaveResults) && lastExtractedRecords.length) {
            await saveRecords(lastExtractedRecords.slice(0, 100));
          }
          statusBanner.textContent = `Extracted links across ${pages.length} page(s).`;
          stats = await recordToolExecution(tool.id, `Extracted links from ${pages.length} page(s)`);
          await refreshData();
          showToast('Link extraction completed.');
        });
      } catch (err) {
        linkProgress.set(false);
        statusBanner.textContent = `Error: ${err.message}`;
        showToast(err.message);
      }
    });

    clearTopBtn.addEventListener('click', () => {
      urlTa.value = '';
      tabSelect.value = '';
      filterInput.value = '';
      typeFilterSelect.value = 'all';
      rawPages = [];
      lastExtractedRecords = [];
      lastRawCopyText = '';
      lastExcelCopyText = '';
      linkProgress.set(false);
      statusBanner.textContent = 'Cleared.';
      renderLinkExtractor();
    });

    clearLinkFilterBtn.addEventListener('click', () => {
      filterInput.value = '';
      typeFilterSelect.value = 'all';
      renderLinkExtractor();
    });
    dedupeCb.addEventListener('change', renderLinkExtractor);
    typeFilterSelect.addEventListener('change', renderLinkExtractor);
    filterInput.addEventListener('input', renderLinkExtractor);
    syncLinkFilterPills({ all: [], internal: [], external: [], social: [], other: [] });

    const exportCsvBtn = makeEl('button', 'btn btn-cyan ext-extra-export-btn', 'CSV');
    exportCsvBtn.type = 'button';
    exportCsvBtn.addEventListener('click', () => {
      if (!latestFilteredLinks.length) return showToast('Extract links first.');
      const csv = buildCsvString(
        ['Category', 'Anchor Text', 'Destination URL', 'Source Page'],
        latestFilteredLinks.map((i) => [i.category, i.text, i.url, i.sourcePage])
      );
      downloadFile('extracted-links.csv', csv, 'text/csv;charset=utf-8');
      showToast('Exported extracted-links.csv.');
    });

    const exportTxtBtn = makeEl('button', 'btn btn-amber ext-extra-export-btn', 'TXT');
    exportTxtBtn.type = 'button';
    exportTxtBtn.addEventListener('click', () => {
      if (!latestFilteredLinks.length) return showToast('Extract links first.');
      downloadFile('extracted-links.txt', latestFilteredLinks.map((i) => i.url).join('\n'), 'text/plain;charset=utf-8');
      showToast('Exported extracted-links.txt.');
    });

    copyOutputBtn.textContent = 'Copy All Links';
    actionsRow.append(runBtn, copyOutputBtn, copyExcelBtn, copyColsExcelBtn, exportCsvBtn, exportTxtBtn, saveWorkspaceBtn);
    body.append(topBar, tabSelect, urlTa, actionsRow, linkProgress.el, linkPillsBar, searchRow, statusBanner, dedupeStatsBanner, summaryCardsBox, tableHost);
  } else if (tool.id === 'technology-detector') {
    const tabSelect = createTabPicker();
    const urlTa = makeEl('textarea', 'textarea');
    urlTa.placeholder = 'Enter one or more public https:// URLs in bulk (one per line)...';

    const clearTopRow = makeEl('div', '');
    clearTopRow.style.display = 'flex';
    clearTopRow.style.justifyContent = 'space-between';
    clearTopRow.style.alignItems = 'center';
    const lbl = makeEl('span', '', 'Website URLs or Active Tab');
    lbl.style.fontSize = '12px';
    lbl.style.fontWeight = '700';
    const clearBtn = makeEl('button', 'biz-clear-top-btn', 'Clear');
    clearBtn.type = 'button';
    clearTopRow.append(lbl, clearBtn);

    const searchRow = makeEl('div', 'ext-extra-filter-bar');
    searchRow.style.display = 'flex';
    searchRow.style.gap = '8px';
    const filterInput = makeEl('input', 'input');
    filterInput.style.flex = '1';
    filterInput.placeholder = 'Filter detected technology name, category, or confidence...';
    searchRow.appendChild(filterInput);

    let techResults = [];

    const renderTechDashboard = () => {
      resultsSurface.innerHTML = '';
      if (!techResults.length) return;
      const fq = filterInput.value.trim().toLowerCase();

      const flatRows = [];
      techResults.forEach((site) => {
        if (site.error) {
          const errCard = makeEl('div', 'ext-result-card', `${site.url} — Error: ${site.error}`);
          errCard.style.color = 'var(--danger)';
          resultsSurface.appendChild(errCard);
          return;
        }
        const techs = (site.techIndicators || []).filter((t) => {
          if (!fq) return true;
          return `${t.name} ${t.category} ${t.confidence} ${t.evidence} ${site.url}`.toLowerCase().includes(fq);
        });

        const card = makeEl('div', 'ext-result-card');
        const h = makeEl('div', 'biz-result-top');
        h.append(makeEl('strong', '', site.title || site.url), makeEl('span', 'badge-pill status-pill-ok', `${techs.length} detected`));
        card.appendChild(h);

        const byCat = new Map();
        techs.forEach((t) => {
          const cat = t.category || 'Other';
          if (!byCat.has(cat)) byCat.set(cat, []);
          byCat.get(cat).push(t);
          flatRows.push([site.url, cat, t.name, t.confidence || 'Medium', t.evidence || '']);
        });

        if (!byCat.size) {
          card.appendChild(makeEl('div', '', 'No technology signatures matched your filter.'));
        } else {
          byCat.forEach((items, cat) => {
            const catTitle = makeEl('div', '', `${cat} (${items.length})`);
            catTitle.style.fontSize = '11px';
            catTitle.style.fontWeight = '700';
            catTitle.style.color = 'var(--text-muted)';
            catTitle.style.marginTop = '6px';
            card.appendChild(catTitle);
            const grid = makeEl('div', 'tech-badge-grid');
            items.forEach((t) => {
              const tCard = makeEl('div', 'tech-item-card');
              const top = makeEl('div', 'tech-item-top');
              top.append(
                makeEl('strong', '', t.name),
                makeEl('span', `badge-pill ${t.confidence === 'High' ? 'status-pill-ok' : t.confidence === 'Medium' ? 'status-pill-warn' : ''}`, `${t.confidence || 'Medium'}`)
              );
              tCard.append(top, makeEl('div', 'tech-item-ev', t.evidence || 'DOM/Header signature'));
              grid.appendChild(tCard);
            });
            card.appendChild(grid);
          });
        }
        resultsSurface.appendChild(card);
      });

      lastExtractedRecords = techResults
        .filter((s) => !s.error)
        .map((s) => ({
          title: `${s.title || s.url} (${(s.techIndicators || []).length} techs)`,
          url: s.url,
          sourceUrl: s.url,
          category: 'Website Research',
          verificationStatus: 'verified',
          toolId: tool.id,
          details: s,
        }));
      lastExcelCopyText = toExcelTsv(['Website URL', 'Category', 'Technology', 'Confidence', 'Evidence'], flatRows);
      lastRawCopyText = flatRows.map((r) => `${r[0]} | ${r[1]} | ${r[2]} (${r[3]})`).join('\n');
    };

    const csvBtn = makeEl('button', 'btn btn-cyan ext-extra-export-btn', 'Export CSV');
    csvBtn.type = 'button';
    csvBtn.addEventListener('click', () => {
      if (!techResults.length) return showToast('Detect technologies first.');
      const esc = (v) => (/[",\n\r]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
      const lines = ['Website URL,Category,Technology,Confidence,Evidence'];
      techResults.forEach((s) => {
        (s.techIndicators || []).forEach((t) => {
          lines.push([s.url, t.category || '', t.name, t.confidence || '', t.evidence || ''].map(esc).join(','));
        });
      });
      downloadFile('detected-technologies.csv', lines.join('\n'), 'text/csv;charset=utf-8');
      showToast('Exported technologies CSV.');
    });

    const txtBtn = makeEl('button', 'btn btn-amber ext-extra-export-btn', 'Export TXT');
    txtBtn.type = 'button';
    txtBtn.addEventListener('click', () => {
      if (!lastRawCopyText) return showToast('Detect technologies first.');
      downloadFile('detected-technologies.txt', lastRawCopyText, 'text/plain;charset=utf-8');
      showToast('Exported technologies TXT.');
    });

    const techProgress = createExtProgressBar();
    const runBtn = makeEl('button', 'btn btn-primary', 'Detect Technologies');
    runBtn.type = 'button';
    runBtn.addEventListener('click', async () => {
      try {
        await executeToolWithGuard(tool.id, async () => {
          const bulkUrls = urlTa.value
            .split(/[\r\n,]+/)
            .map((s) => (settings?.automation?.autoCleanUrls ? (cleanSingleUrl(s.trim()).cleaned || s.trim()) : s.trim()))
            .filter(Boolean);
          const pages = [];
          const totalUnits = (tabSelect.value ? 1 : 0) + bulkUrls.length;
          if (!totalUnits) throw new Error('Select an open tab or enter at least one URL.');
          let doneUnits = 0;
          techProgress.set(true, 0, `Inspecting technologies (0/${totalUnits})...`);

          if (tabSelect.value) {
            const res = await sendBgMessage({ action: 'EXTRACT_FROM_TAB', tabId: Number(tabSelect.value), toolId: tool.id });
            pages.push(res.data);
            doneUnits += 1;
            techProgress.set(true, Math.round((doneUnits / totalUnits) * 100), `Inspected ${doneUnits}/${totalUnits}...`);
          }
          if (bulkUrls.length) {
            const conc = Math.min(getEffectiveConcurrency(settings, tool.id), bulkUrls.length);
            let cursor = 0;
            const resultsArr = new Array(bulkUrls.length);
            const worker = async () => {
              while (cursor < bulkUrls.length) {
                const idx = cursor++;
                const raw = /^https?:\/\//i.test(bulkUrls[idx]) ? bulkUrls[idx] : `https://${bulkUrls[idx]}`;
                statusBanner.textContent = `Inspecting ${idx + 1} / ${bulkUrls.length}: ${raw}...`;
                try {
                  const res = await sendBgMessage({ action: 'FETCH_PUBLIC_HTML', url: raw, toolId: tool.id });
                  resultsArr[idx] = parseHtmlForResearch(res.html, res.finalUrl, res.headers);
                } catch (e) {
                  resultsArr[idx] = { url: raw, error: e.message, techIndicators: [] };
                }
                doneUnits += 1;
                techProgress.set(true, Math.round((doneUnits / totalUnits) * 100), `Inspected ${doneUnits}/${totalUnits}...`);
              }
            };
            await Promise.all(Array.from({ length: conc }, () => worker()));
            pages.push(...resultsArr.filter(Boolean));
          }
          techResults = pages;
          renderTechDashboard();
          techProgress.set(true, 100, `Detected stack across ${pages.length} website(s).`);
          if ((settings?.automation?.autoSaveResults || settings?.general?.autoSaveResults) && lastExtractedRecords.length) {
            await saveRecords(lastExtractedRecords.slice(0, 100));
          }
          statusBanner.textContent = `Detected technologies for ${pages.length} website(s).`;
          stats = await recordToolExecution(tool.id, `Detected stack for ${pages.length} site(s)`);
          await refreshData();
          showToast('Technology detection complete.');
        });
      } catch (err) {
        techProgress.set(false);
        statusBanner.textContent = `Error: ${err.message}`;
        showToast(err.message);
      }
    });

    clearBtn.addEventListener('click', () => {
      urlTa.value = '';
      tabSelect.value = '';
      filterInput.value = '';
      techResults = [];
      resultsSurface.innerHTML = '';
      lastExtractedRecords = [];
      lastExcelCopyText = '';
      lastRawCopyText = '';
      techProgress.set(false);
      statusBanner.textContent = 'Cleared.';
    });
    filterInput.addEventListener('input', renderTechDashboard);

    actionsRow.append(runBtn, csvBtn, txtBtn, copyExcelBtn, saveWorkspaceBtn);
    body.append(clearTopRow, tabSelect, urlTa, actionsRow, techProgress.el, searchRow, statusBanner, resultsSurface);
  } else if (tool.id === 'website-data-extractor') {
    const tabSelect = createTabPicker();
    const urlTa = document.createElement('textarea');
    urlTa.className = 'textarea';
    urlTa.placeholder = 'Enter one or more public https:// URLs in bulk (one per line)...';

    const clearTopRow = makeEl('div', '');
    clearTopRow.style.display = 'flex';
    clearTopRow.style.justifyContent = 'space-between';
    clearTopRow.style.alignItems = 'center';
    const lbl = makeEl('span', '', 'Website URLs or Active Tab');
    lbl.style.fontSize = '12px';
    lbl.style.fontWeight = '700';
    const clearBtn = makeEl('button', 'biz-clear-top-btn', 'Clear');
    clearBtn.type = 'button';
    clearTopRow.append(lbl, clearBtn);

    const selectedExtractFields = {
      title: true,
      canonicalUrl: true,
      metaDescription: true,
      emails: true,
      phones: true,
      socialLinks: true,
      websiteLinks: true,
    };

    const fieldToggleWrap = makeEl('div', '');
    fieldToggleWrap.style.display = 'flex';
    fieldToggleWrap.style.flexWrap = 'wrap';
    fieldToggleWrap.style.gap = '10px';
    fieldToggleWrap.style.alignItems = 'center';
    fieldToggleWrap.style.padding = '8px 10px';
    fieldToggleWrap.style.borderRadius = '8px';
    fieldToggleWrap.style.border = '1px solid var(--border-color)';
    fieldToggleWrap.style.background = 'var(--bg-canvas)';
    const fTitleLbl = makeEl('span', '', 'Extract Fields:');
    fTitleLbl.style.fontSize = '11.5px';
    fTitleLbl.style.fontWeight = '700';
    fieldToggleWrap.appendChild(fTitleLbl);

    [
      ['title', 'Title'],
      ['canonicalUrl', 'Canonical URL'],
      ['metaDescription', 'Meta Description'],
      ['emails', 'Emails'],
      ['phones', 'Phones'],
      ['socialLinks', 'Social Links'],
      ['websiteLinks', 'Website Links'],
    ].forEach(([key, labelTxt]) => {
      const wrap = makeEl('label', '');
      wrap.style.display = 'inline-flex';
      wrap.style.alignItems = 'center';
      wrap.style.gap = '5px';
      wrap.style.fontSize = '12px';
      wrap.style.cursor = 'pointer';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = selectedExtractFields[key];
      cb.addEventListener('change', () => {
        selectedExtractFields[key] = cb.checked;
        if (rawPages.length) applyFilteredOutput();
      });
      wrap.append(cb, makeEl('span', '', labelTxt));
      fieldToggleWrap.appendChild(wrap);
    });

    const filterRow = document.createElement('div');
    filterRow.className = 'ext-extra-filter-bar';
    filterRow.style.display = 'flex';
    filterRow.style.gap = '8px';
    filterRow.style.flexWrap = 'wrap';

    const quickPillsBar = document.createElement('div');
    quickPillsBar.className = 'filter-pills-bar ext-extra-filter-bar';

    let currentExtractorMode = 'all';

    const pillSpecs = [
      ['all', 'All Data', 'active-indigo'],
      ['websites-contacts', 'Websites + Phone + Email (No Home/About)', 'active-teal'],
      ['emails', 'Emails Only', 'active-cyan'],
      ['phones', 'Phones Only', 'active-emerald'],
      ['social', 'Social Links', 'active-pink'],
    ];

    const pillButtons = [];
    const syncQuickPills = () => {
      pillButtons.forEach(({ val, activeClass, btn }) => {
        btn.className = val === currentExtractorMode ? `filter-pill ${activeClass}` : 'filter-pill';
      });
    };

    const filterSearchInput = document.createElement('input');
    filterSearchInput.className = 'input';
    filterSearchInput.style.flex = '1';
    filterSearchInput.style.minWidth = '180px';
    filterSearchInput.placeholder = 'Filter results (email, phone, social, URL)...';

    const filterClearBtn = document.createElement('button');
    filterClearBtn.className = 'btn btn-amber';
    filterClearBtn.type = 'button';
    filterClearBtn.textContent = 'Clear Filter';

    pillSpecs.forEach(([val, lblText, activeClass]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = lblText;
      b.className = val === currentExtractorMode ? `filter-pill ${activeClass}` : 'filter-pill';
      b.addEventListener('click', () => {
        currentExtractorMode = val;
        syncQuickPills();
        applyFilteredOutput();
      });
      pillButtons.push({ val, activeClass, btn: b });
      quickPillsBar.appendChild(b);
    });
    filterRow.append(filterSearchInput, filterClearBtn);

    const extractorSummaryStrip = document.createElement('div');
    extractorSummaryStrip.className = 'summary-strip';
    extractorSummaryStrip.style.display = 'none';

    const extractorCardsContainer = document.createElement('div');
    extractorCardsContainer.style.display = 'none';
    extractorCardsContainer.style.flexDirection = 'column';
    extractorCardsContainer.style.gap = '10px';
    extractorCardsContainer.style.maxHeight = '360px';
    extractorCardsContainer.style.overflowY = 'auto';

    let rawPages = [];
    let latestExtractorCsvHeaders = [];
    let latestExtractorCsvRows = [];
    let latestExtractorTxt = '';

    const formatPhoneList = (list) =>
      settings?.featureToggles?.stripPlusFromPhoneCopy === false
        ? (list || []).map((p) => String(p || '').trim()).filter(Boolean)
        : normalizePhonesForCopy(list || []);

    const renderExtractorVisuals = (filtered, mode, ignoredNavCount) => {
      const showEmails = selectedExtractFields.emails && (mode === 'all' || mode === 'emails' || mode === 'websites-contacts');
      const showPhones = selectedExtractFields.phones && (mode === 'all' || mode === 'phones' || mode === 'websites-contacts');
      const showSocial = selectedExtractFields.socialLinks && (mode === 'all' || mode === 'social');
      const showLinks = selectedExtractFields.websiteLinks && (mode === 'all' || mode === 'websites-contacts');
      const ignoreNav = mode === 'websites-contacts';

      const totalEmails = filtered.reduce((acc, p) => acc + (p.emails ? p.emails.length : 0), 0);
      const totalPhones = filtered.reduce((acc, p) => acc + formatPhoneList(p.phones || []).length, 0);
      const totalLinks = filtered.reduce((acc, p) => acc + (p.links ? p.links.length : 0), 0);
      const totalSocial = filtered.reduce((acc, p) => acc + (p.socialLinks ? p.socialLinks.length : 0), 0);

      extractorSummaryStrip.innerHTML = '';
      extractorSummaryStrip.style.display = 'grid';
      [
        ['Pages Filtered', `${filtered.length} / ${rawPages.length}`, '#4f46e5'],
        ['Emails Found', String(totalEmails), '#0284c7'],
        ['Phone Numbers', String(totalPhones), '#059669'],
        ['Website Links', ignoreNav && ignoredNavCount > 0 ? `${totalLinks} (-${ignoredNavCount} nav)` : String(totalLinks), '#d97706'],
        ['Social Profiles', String(totalSocial), '#db2777'],
      ].forEach(([label, val, color]) => {
        const chip = document.createElement('div');
        chip.className = 'summary-chip';
        chip.style.borderTop = `3px solid ${color}`;
        const lDiv = document.createElement('div');
        lDiv.className = 'summary-chip-label';
        lDiv.textContent = label;
        const vDiv = document.createElement('div');
        vDiv.className = 'summary-chip-val';
        vDiv.textContent = val;
        chip.append(lDiv, vDiv);
        extractorSummaryStrip.appendChild(chip);
      });

      extractorCardsContainer.innerHTML = '';
      extractorCardsContainer.style.display = 'flex';
      if (!filtered.length) {
        const empty = document.createElement('div');
        empty.className = 'ext-result-card';
        empty.style.textAlign = 'center';
        empty.style.color = 'var(--text-muted)';
        empty.textContent = 'No results matched your active filter.';
        extractorCardsContainer.appendChild(empty);
        return;
      }

      filtered.forEach((p) => {
        const card = document.createElement('div');
        card.className = 'ext-result-card';

        const hdr = document.createElement('div');
        hdr.style.display = 'flex';
        hdr.style.justifyContent = 'space-between';
        hdr.style.gap = '8px';
        hdr.style.flexWrap = 'wrap';
        const titleEl = document.createElement('div');
        titleEl.style.fontWeight = '700';
        titleEl.style.fontSize = '13px';
        titleEl.textContent = p.error ? `${p.url} — Error: ${p.error}` : (p.title || p.url);
        const urlEl = document.createElement('a');
        urlEl.href = p.url;
        urlEl.target = '_blank';
        urlEl.rel = 'noopener noreferrer';
        urlEl.textContent = p.url;
        urlEl.style.fontSize = '12px';
        urlEl.style.color = 'var(--accent)';
        urlEl.style.fontFamily = 'ui-monospace, monospace';
        hdr.append(titleEl, urlEl);
        card.appendChild(hdr);

        const makeListSection = (title, items, accentColor, isUrl = false) => {
          const sec = document.createElement('div');
          sec.style.padding = '8px 10px';
          sec.style.borderRadius = '8px';
          sec.style.background = 'var(--bg-canvas)';
          sec.style.border = '1px solid var(--border-color)';
          const st = document.createElement('div');
          st.style.fontSize = '11px';
          st.style.fontWeight = '700';
          st.style.color = accentColor;
          st.style.marginBottom = '4px';
          st.textContent = `${title} (${items.length})`;
          sec.appendChild(st);
          const listBox = document.createElement('div');
          listBox.style.maxHeight = '105px';
          listBox.style.overflowY = 'auto';
          listBox.style.fontFamily = 'ui-monospace, monospace';
          listBox.style.fontSize = '11px';
          if (!items.length) {
            const none = document.createElement('span');
            none.style.color = 'var(--text-muted)';
            none.textContent = 'None matched';
            listBox.appendChild(none);
          } else {
            items.forEach((item) => {
              const row = document.createElement('div');
              row.style.padding = '2px 0';
              if (isUrl) {
                const a = document.createElement('a');
                a.href = item;
                a.target = '_blank';
                a.rel = 'noopener noreferrer';
                a.textContent = item;
                a.style.color = 'var(--accent)';
                row.appendChild(a);
              } else {
                row.textContent = item;
              }
              listBox.appendChild(row);
            });
          }
          sec.appendChild(listBox);
          card.appendChild(sec);
        };

        if (!p.error) {
          if (showEmails) makeListSection('Emails', p.emails || [], '#0284c7', false);
          if (showPhones) makeListSection('Phone Numbers', formatPhoneList(p.phones || []), '#059669', false);
          if (showSocial) makeListSection('Social Media Links', p.socialLinks || [], '#db2777', true);
          if (showLinks) {
            makeListSection(
              ignoreNav ? 'External Website Links (Home/About Ignored)' : 'All Website Links',
              (p.links || []).map((l) => l.url),
              '#d97706',
              true
            );
          }
        }
        extractorCardsContainer.appendChild(card);
      });
    };

    const applyFilteredOutput = () => {
      if (!rawPages.length) return;
      const mode = currentExtractorMode;
      const fq = filterSearchInput.value.trim().toLowerCase();
      const ignoreNav = mode === 'websites-contacts';
      let ignoredNavCount = 0;

      const dedupeLinksByUrl = (list) => {
        const byUrl = new Map();
        for (const item of list) {
          const norm = String(item.url || '').toLowerCase().replace(/\/+$/, '');
          const prev = byUrl.get(norm);
          if (!prev || (prev.text === '(no anchor text)' && item.text !== '(no anchor text)')) {
            byUrl.set(norm, item);
          }
        }
        return Array.from(byUrl.values());
      };

      const filtered = rawPages
        .map((p) => {
          if (p.error) return p;
          const pc = p.publicContacts || { emails: [], phones: [], socialLinks: [] };
          const allHttpLinks = dedupeLinksByUrl((p.links || []).filter((l) => /^https?:/i.test(l.url)));
          const webLinks = ignoreNav
            ? allHttpLinks.filter((l) => {
                const isNav = isInternalNavigationLink(l, p.domain);
                const isSoc = Boolean(detectSocialPlatformColumn(l.url));
                if (isNav) ignoredNavCount++;
                return !isNav && !isSoc;
              })
            : allHttpLinks;

          const titleMatch = !fq || (p.url || '').toLowerCase().includes(fq) || (p.title || '').toLowerCase().includes(fq);
          const allowEmails = selectedExtractFields.emails && (mode === 'all' || mode === 'emails' || mode === 'websites-contacts');
          const allowPhones = selectedExtractFields.phones && (mode === 'all' || mode === 'phones' || mode === 'websites-contacts');
          const allowSocial = selectedExtractFields.socialLinks && (mode === 'all' || mode === 'social');
          const allowLinks = selectedExtractFields.websiteLinks && (mode === 'all' || mode === 'websites-contacts');

          const mEmails = allowEmails ? pc.emails.filter((e) => !fq || e.toLowerCase().includes(fq)) : [];
          const mPhones = allowPhones ? pc.phones.filter((ph) => !fq || ph.toLowerCase().includes(fq)) : [];
          const mSocial = allowSocial ? pc.socialLinks.filter((s) => !fq || s.toLowerCase().includes(fq)) : [];
          const mLinks = allowLinks ? webLinks.filter((l) => !fq || l.url.toLowerCase().includes(fq) || (l.text || '').toLowerCase().includes(fq)) : [];

          const anySubMatch = mEmails.length > 0 || mPhones.length > 0 || mSocial.length > 0 || mLinks.length > 0;
          if (fq && !titleMatch && !anySubMatch) return null;
          if (fq && mode !== 'all' && !anySubMatch) return null;

          const fallbackAll = fq && titleMatch && !anySubMatch && mode === 'all';
          return {
            url: p.url,
            ...(mode === 'all'
              ? {
                  ...(selectedExtractFields.title ? { title: p.title } : {}),
                  ...(selectedExtractFields.canonicalUrl ? { canonicalUrl: p.canonicalUrl } : {}),
                  ...(selectedExtractFields.metaDescription ? { metaDescription: p.metaDescription } : {}),
                }
              : {}),
            ...(allowEmails ? { emails: fallbackAll ? pc.emails : mEmails } : {}),
            ...(allowPhones ? { phones: fallbackAll ? pc.phones : mPhones } : {}),
            ...(allowSocial ? { socialLinks: fallbackAll ? pc.socialLinks : mSocial } : {}),
            ...(allowLinks ? { links: fallbackAll ? webLinks : mLinks } : {}),
          };
        })
        .filter(Boolean);

      lastExtractedRecords = filtered
        .filter((p) => !p.error)
        .map((p) => ({
          title: p.title || p.url,
          url: p.url,
          sourceUrl: p.url,
          category: 'Website Research',
          verificationStatus: 'verified',
          toolId: tool.id,
          details: p,
        }));

      const showEmails = selectedExtractFields.emails && (mode === 'all' || mode === 'emails' || mode === 'websites-contacts');
      const showPhones = selectedExtractFields.phones && (mode === 'all' || mode === 'phones' || mode === 'websites-contacts');
      const showSocial = selectedExtractFields.socialLinks && (mode === 'all' || mode === 'social');
      const showLinks = selectedExtractFields.websiteLinks && (mode === 'all' || mode === 'websites-contacts');

      const prepared = filtered.map((p) => {
        const cleanPhones = showPhones ? formatPhoneList(p.phones || []) : [];
        const socialMap = showSocial ? groupSocialUrlsByColumn(p.socialLinks || []) : {};
        const webMap = showLinks
          ? groupWebsiteUrlsByColumn((p.links || []).map((l) => l.url), showSocial || ignoreNav)
          : { directories: {}, otherLinks: [] };
        return { p, cleanPhones, socialMap, webMap };
      });

      const activeExtraSocial = showSocial
        ? EXTRA_SOCIAL_COLUMNS.filter((col) => prepared.some((item) => (item.socialMap[col] || []).length > 0))
        : [];
      const socialHeaders = showSocial ? [...CORE_SOCIAL_COLUMNS, ...activeExtraSocial] : [];

      const activeExtraDirs = showLinks
        ? EXTRA_DIRECTORY_COLUMNS.filter((col) => prepared.some((item) => (item.webMap.directories[col] || []).length > 0))
        : [];
      const dirHeaders = showLinks ? [...CORE_DIRECTORY_COLUMNS, ...activeExtraDirs] : [];

      const headers = ['Website URL'];
      if (mode === 'all') {
        if (selectedExtractFields.title) headers.push('Title');
        if (selectedExtractFields.canonicalUrl) headers.push('Canonical URL');
        if (selectedExtractFields.metaDescription) headers.push('Meta Description');
      }
      if (showEmails) headers.push('Emails');
      if (showPhones) headers.push('Phone Numbers');
      if (showSocial) headers.push(...socialHeaders);
      if (showLinks) headers.push(...dirHeaders, 'Other Website Links');

      const tsvRows = prepared.flatMap(({ p, cleanPhones, socialMap, webMap }) => {
        const emails = p.emails || [];
        const maxRows = Math.max(
          1,
          showEmails ? emails.length : 0,
          showPhones ? cleanPhones.length : 0,
          ...(showSocial ? socialHeaders.map((c) => (socialMap[c] || []).length) : [0]),
          ...(showLinks ? [...dirHeaders.map((c) => (webMap.directories[c] || []).length), webMap.otherLinks.length] : [0])
        );
        const pageRows = [];
        for (let rIdx = 0; rIdx < maxRows; rIdx++) {
          const row = [rIdx === 0 ? (p.url || '') : ''];
          if (mode === 'all') {
            if (selectedExtractFields.title) row.push(rIdx === 0 ? (p.error ? `Error: ${p.error}` : (p.title || '')) : '');
            if (selectedExtractFields.canonicalUrl) row.push(rIdx === 0 ? (p.canonicalUrl || '') : '');
            if (selectedExtractFields.metaDescription) row.push(rIdx === 0 ? (p.metaDescription || '') : '');
          }
          if (showEmails) row.push(emails[rIdx] || '');
          if (showPhones) row.push(cleanPhones[rIdx] || '');
          if (showSocial) socialHeaders.forEach((c) => row.push((socialMap[c] || [])[rIdx] || ''));
          if (showLinks) {
            dirHeaders.forEach((c) => row.push((webMap.directories[c] || [])[rIdx] || ''));
            row.push(webMap.otherLinks[rIdx] || '');
          }
          pageRows.push(row);
        }
        return pageRows;
      });

      latestExtractorCsvHeaders = headers;
      latestExtractorCsvRows = tsvRows;
      latestExtractorTxt = filtered
        .map((p) => {
          const lines = [`URL: ${p.url}`];
          if (p.title) lines.push(`Title: ${p.title}`);
          if (showEmails && (p.emails || []).length) lines.push(`Emails: ${p.emails.join(', ')}`);
          if (showPhones) {
            const ph = formatPhoneList(p.phones || []);
            if (ph.length) lines.push(`Phones: ${ph.join(', ')}`);
          }
          if (showSocial && (p.socialLinks || []).length) lines.push(`Social: ${p.socialLinks.join(', ')}`);
          if (showLinks && (p.links || []).length) lines.push(`Links (${p.links.length}):\n${p.links.map((l) => '  ' + l.url).join('\n')}`);
          return lines.join('\n');
        })
        .join('\n\n---\n\n');

      lastExcelCopyText = toExcelTsv(headers, tsvRows);
      lastRawCopyText = latestExtractorTxt || lastExcelCopyText;
      renderExtractorVisuals(filtered, mode, ignoredNavCount);
    };

    filterSearchInput.addEventListener('input', applyFilteredOutput);
    filterClearBtn.addEventListener('click', () => {
      currentExtractorMode = 'all';
      filterSearchInput.value = '';
      syncQuickPills();
      applyFilteredOutput();
    });

    const extractProgress = createExtProgressBar();
    clearBtn.addEventListener('click', () => {
      urlTa.value = '';
      tabSelect.value = '';
      currentExtractorMode = 'all';
      filterSearchInput.value = '';
      syncQuickPills();
      rawPages = [];
      latestExtractorCsvHeaders = [];
      latestExtractorCsvRows = [];
      latestExtractorTxt = '';
      lastExtractedRecords = [];
      lastRawCopyText = '';
      lastExcelCopyText = '';
      extractorSummaryStrip.style.display = 'none';
      extractorCardsContainer.style.display = 'none';
      extractProgress.set(false);
      statusBanner.textContent = 'Cleared.';
    });

    const runBtn = document.createElement('button');
    runBtn.className = 'btn btn-scan';
    runBtn.type = 'button';
    runBtn.textContent = 'Extract Website Data';
    runBtn.addEventListener('click', async () => {
      try {
        await executeToolWithGuard(tool.id, async () => {
          const bulkUrls = urlTa.value
            .split(/[\r\n,]+/)
            .map((s) => (settings?.automation?.autoCleanUrls ? (cleanSingleUrl(s.trim()).cleaned || s.trim()) : s.trim()))
            .filter(Boolean);

          const pages = [];
          const totalUnits = (tabSelect.value ? 1 : 0) + bulkUrls.length;
          if (!totalUnits) {
            throw new Error('Select an open tab or enter at least one public URL.');
          }
          let doneUnits = 0;
          extractProgress.set(true, 0, `Extracting website data (0/${totalUnits})...`);

          if (tabSelect.value) {
            const res = await sendBgMessage({ action: 'EXTRACT_FROM_TAB', tabId: Number(tabSelect.value), toolId: tool.id });
            pages.push(res.data);
            doneUnits += 1;
            extractProgress.set(true, Math.round((doneUnits / totalUnits) * 100), `Processed ${doneUnits}/${totalUnits}...`);
          }

          if (bulkUrls.length) {
            const conc = Math.min(getEffectiveConcurrency(settings, tool.id), bulkUrls.length);
            let cursor = 0;
            const resultsArr = new Array(bulkUrls.length);
            const worker = async () => {
              while (cursor < bulkUrls.length) {
                const idx = cursor++;
                const raw = /^https?:\/\//i.test(bulkUrls[idx]) ? bulkUrls[idx] : `https://${bulkUrls[idx]}`;
                statusBanner.textContent = `Fetching ${idx + 1} / ${bulkUrls.length}: ${raw}...`;
                try {
                  const res = await sendBgMessage({ action: 'FETCH_PUBLIC_HTML', url: raw, toolId: tool.id });
                  resultsArr[idx] = parseHtmlForResearch(res.html, res.finalUrl, res.headers);
                } catch (fetchErr) {
                  resultsArr[idx] = { url: raw, error: fetchErr.message, links: [], headings: [], techIndicators: [] };
                }
                doneUnits += 1;
                extractProgress.set(true, Math.round((doneUnits / totalUnits) * 100), `Processed ${doneUnits}/${totalUnits}...`);
              }
            };
            await Promise.all(Array.from({ length: conc }, () => worker()));
            pages.push(...resultsArr.filter(Boolean));
          }

          rawPages = pages;
          applyFilteredOutput();
          extractProgress.set(true, 100, `Extracted data from ${pages.length} website(s).`);
          if ((settings?.automation?.autoSaveResults || settings?.general?.autoSaveResults) && lastExtractedRecords.length) {
            await saveRecords(lastExtractedRecords.slice(0, 100));
          }
          statusBanner.textContent = `Extracted structured data from ${pages.length} website(s).`;
          stats = await recordToolExecution(tool.id, `Processed ${pages.length} page(s)`);
          await refreshData();
          showToast(`${tool.name} completed for ${pages.length} target(s).`);
        });
      } catch (err) {
        extractProgress.set(false);
        statusBanner.textContent = `Error: ${err.message}`;
        showToast(err.message);
      }
    });

    const csvExtBtn = makeEl('button', 'btn btn-cyan ext-extra-export-btn', 'Export CSV');
    csvExtBtn.type = 'button';
    csvExtBtn.addEventListener('click', () => {
      if (!latestExtractorCsvRows.length) return showToast('Extract website data first.');
      downloadFile('website-extracted-data.csv', buildCsvString(latestExtractorCsvHeaders, latestExtractorCsvRows), 'text/csv;charset=utf-8');
      showToast('Exported website-extracted-data.csv.');
    });

    const txtExtBtn = makeEl('button', 'btn btn-amber ext-extra-export-btn', 'Export TXT');
    txtExtBtn.type = 'button';
    txtExtBtn.addEventListener('click', () => {
      if (!latestExtractorTxt) return showToast('Extract website data first.');
      downloadFile('website-extracted-data.txt', latestExtractorTxt, 'text/plain;charset=utf-8');
      showToast('Exported website-extracted-data.txt.');
    });

    copyOutputBtn.textContent = 'Copy Filtered Text';
    actionsRow.append(runBtn, copyOutputBtn, copyExcelBtn, csvExtBtn, txtExtBtn, saveWorkspaceBtn);
    body.append(clearTopRow, tabSelect, urlTa, fieldToggleWrap, actionsRow, extractProgress.el, quickPillsBar, filterRow, statusBanner, extractorSummaryStrip, extractorCardsContainer);
  } else if (['url-cleaner', 'duplicate-url-remover', 'bulk-url-checker'].includes(tool.id)) {
    const clearTopRow = makeEl('div', '');
    clearTopRow.style.display = 'flex';
    clearTopRow.style.justifyContent = 'space-between';
    clearTopRow.style.alignItems = 'center';
    const lbl = makeEl('span', '', 'Bulk URLs (one per line)');
    lbl.style.fontSize = '12px';
    lbl.style.fontWeight = '700';
    const clearBtn = makeEl('button', 'biz-clear-top-btn', 'Clear');
    clearBtn.type = 'button';
    clearTopRow.append(lbl, clearBtn);

    const ta = document.createElement('textarea');
    ta.className = 'textarea';
    ta.placeholder = 'Enter bulk public URLs (one per line)...';

    const filterPills2 = makeEl('div', 'filter-pills-bar ext-extra-filter-bar');
    const filterRow2 = document.createElement('div');
    filterRow2.className = 'ext-extra-filter-bar';
    filterRow2.style.display = 'flex';
    filterRow2.style.gap = '8px';
    filterRow2.style.flexWrap = 'wrap';

    const filterSelect2 = document.createElement('select');
    filterSelect2.className = 'select';
    filterSelect2.style.display = 'none';

    const g2Opts = tool.id === 'url-cleaner'
      ? [['all', 'All URLs', 'active-indigo'], ['changed', 'Params Stripped', 'active-amber'], ['valid', 'Valid Only', 'active-emerald'], ['invalid', 'Invalid Only', 'active-rose']]
      : tool.id === 'duplicate-url-remover'
      ? [['all', 'All Results', 'active-indigo'], ['unique', 'Unique Only', 'active-emerald'], ['duplicates', 'Duplicates Only', 'active-amber']]
      : [['all', 'All URLs', 'active-indigo'], ['reachable', 'Available Only', 'active-emerald'], ['unreachable', 'Unavailable Only', 'active-rose']];
    g2Opts.forEach(([val, lblTxt]) => {
      const o = document.createElement('option');
      o.value = val;
      o.textContent = lblTxt;
      filterSelect2.appendChild(o);
    });

    const copyFiltered2Btn = makeEl('button', 'btn btn-teal', 'Copy Filtered URLs (0)');
    copyFiltered2Btn.type = 'button';
    let latestFilteredUrls2 = [];
    copyFiltered2Btn.addEventListener('click', async () => {
      if (!latestFilteredUrls2.length) return showToast('No filtered URLs to copy.');
      await copyTextToClipboard(latestFilteredUrls2.join('\n'));
      showToast(`Copied ${latestFilteredUrls2.length} filtered URL(s).`);
    });

    const filterSearch2 = document.createElement('input');
    filterSearch2.className = 'input';
    filterSearch2.style.flex = '1';
    filterSearch2.style.minWidth = '180px';
    filterSearch2.placeholder = 'Filter results...';

    const filterClearBtn2 = document.createElement('button');
    filterClearBtn2.className = 'btn';
    filterClearBtn2.type = 'button';
    filterClearBtn2.textContent = 'Clear Filter';

    filterRow2.append(filterSelect2, filterSearch2, filterClearBtn2);

    let rawGroup2Data = null;

    const syncGroup2Pills = () => {
      filterPills2.innerHTML = '';
      const mode = filterSelect2.value || 'all';
      const getCount = (id) => {
        if (!rawGroup2Data) return 0;
        if (tool.id === 'url-cleaner') {
          if (id === 'all') return rawGroup2Data.length;
          if (id === 'changed') return rawGroup2Data.filter((r) => r.valid && (r.removedParams || []).length > 0).length;
          if (id === 'valid') return rawGroup2Data.filter((r) => r.valid).length;
          return rawGroup2Data.filter((r) => !r.valid).length;
        }
        if (tool.id === 'duplicate-url-remover') {
          if (id === 'all') return rawGroup2Data.uniqueUrls.length + rawGroup2Data.duplicates.length;
          if (id === 'unique') return rawGroup2Data.uniqueUrls.length;
          return rawGroup2Data.duplicates.length;
        }
        if (id === 'all') return rawGroup2Data.length;
        if (id === 'reachable') return rawGroup2Data.filter((r) => r.reachable).length;
        return rawGroup2Data.filter((r) => !r.reachable).length;
      };
      g2Opts.forEach(([val, lblTxt, activeCls]) => {
        const b = makeEl('button', mode === val ? `filter-pill ${activeCls}` : 'filter-pill', `${lblTxt} (${getCount(val)})`);
        b.type = 'button';
        b.addEventListener('click', () => {
          filterSelect2.value = val;
          applyGroup2Filter();
        });
        filterPills2.appendChild(b);
      });
      copyFiltered2Btn.textContent = `Copy Filtered URLs (${latestFilteredUrls2.length})`;
      filterPills2.appendChild(copyFiltered2Btn);
    };

    const applyGroup2Filter = () => {
      resultsSurface.innerHTML = '';
      latestFilteredUrls2 = [];
      if (!rawGroup2Data) {
        syncGroup2Pills();
        return;
      }
      const mode = filterSelect2.value;
      const fq = filterSearch2.value.trim().toLowerCase();

      if (tool.id === 'url-cleaner') {
        const filtered = rawGroup2Data.filter((r) => {
          if (mode === 'changed' && (!r.valid || !(r.removedParams || []).length)) return false;
          if (mode === 'valid' && !r.valid) return false;
          if (mode === 'invalid' && r.valid) return false;
          if (fq) return `${r.original} ${r.cleaned}`.toLowerCase().includes(fq);
          return true;
        });
        latestFilteredUrls2 = filtered.map((r) => r.cleaned || r.original).filter(Boolean);
        lastExtractedRecords = filtered.filter((r) => r.valid).map((r) => ({
          title: r.cleaned,
          url: r.cleaned,
          sourceUrl: r.original,
          category: 'Link Research',
          verificationStatus: 'cleaned',
          toolId: tool.id,
        }));
        lastExcelCopyText = toExcelTsv(
          ['Original URL', 'Cleaned URL', 'Valid', 'Removed Params'],
          filtered.map((r) => [r.original, r.cleaned, r.valid ? 'Yes' : 'No', (r.removedParams || []).join(', ')])
        );
        lastRawCopyText = filtered.filter((r) => r.valid).map((r) => r.cleaned).join('\n');
        syncGroup2Pills();
        resultsSurface.appendChild(
          buildTable(
            ['Status', 'Cleaned URL', 'Stripped Params', 'Original Input'],
            filtered.map((r) => [
              makeEl('span', `badge-pill ${r.valid ? 'status-pill-ok' : 'status-pill-err'}`, r.valid ? 'Valid' : 'Invalid'),
              r.cleaned,
              (r.removedParams || []).join(', ') || 'None',
              r.original,
            ])
          )
        );
      } else if (tool.id === 'duplicate-url-remover') {
        const uFiltered = (mode === 'all' || mode === 'unique')
          ? rawGroup2Data.uniqueUrls.filter((u) => !fq || u.toLowerCase().includes(fq))
          : [];
        const dFiltered = (mode === 'all' || mode === 'duplicates')
          ? rawGroup2Data.duplicates.filter((d) => !fq || `${d.original} ${d.canonical}`.toLowerCase().includes(fq))
          : [];
        latestFilteredUrls2 = [...uFiltered, ...dFiltered.map((d) => d.original)].filter(Boolean);
        lastExtractedRecords = uFiltered.map((u) => ({
          title: u,
          url: u,
          sourceUrl: u,
          category: 'Link Research',
          verificationStatus: 'unique',
          toolId: tool.id,
        }));
        lastExcelCopyText = mode === 'duplicates'
          ? toExcelTsv(['Duplicate Input', 'Canonical URL'], dFiltered.map((d) => [d.original, d.canonical]))
          : toExcelTsv(['Unique URL'], uFiltered.map((u) => [u]));
        lastRawCopyText = uFiltered.join('\n');
        syncGroup2Pills();

        const kpi = makeEl('div', 'summary-strip');
        [
          ['Valid Input', String(rawGroup2Data.totalValid), '#4f46e5'],
          ['Unique Kept', String(rawGroup2Data.uniqueUrls.length), '#059669'],
          ['Duplicates Removed', String(rawGroup2Data.duplicateCount), '#d97706'],
        ].forEach(([lblK, valK, colK]) => {
          const ch = makeEl('div', 'summary-chip');
          ch.style.borderTop = `3px solid ${colK}`;
          ch.append(makeEl('div', 'summary-chip-label', lblK), makeEl('div', 'summary-chip-val', valK));
          kpi.appendChild(ch);
        });
        resultsSurface.appendChild(kpi);

        const rows = [
          ...uFiltered.map((u) => [makeEl('span', 'badge-pill status-pill-ok', 'Unique'), u, u]),
          ...dFiltered.map((d) => [makeEl('span', 'badge-pill status-pill-warn', 'Duplicate'), d.original, d.canonical]),
        ];
        resultsSurface.appendChild(buildTable(['Status', 'URL', 'Canonical Form'], rows));
      } else if (tool.id === 'bulk-url-checker') {
        const filtered = rawGroup2Data.filter((r) => {
          if (mode === 'reachable' && !r.reachable) return false;
          if (mode === 'unreachable' && r.reachable) return false;
          if (fq) return `${r.url} ${r.finalUrl || ''} ${r.error || ''}`.toLowerCase().includes(fq);
          return true;
        });
        latestFilteredUrls2 = filtered.map((r) => r.finalUrl || r.url).filter(Boolean);
        lastExtractedRecords = filtered.map((r) => ({
          title: r.url,
          url: r.url,
          sourceUrl: r.url,
          category: 'Data Management',
          verificationStatus: r.reachable ? 'verified' : 'unverified',
          toolId: tool.id,
          details: r,
        }));
        lastExcelCopyText = toExcelTsv(
          ['Input URL', 'Final URL', 'Reachable', 'Title / Error'],
          filtered.map((r) => [r.url, r.finalUrl || '', r.reachable ? 'Reachable' : 'Unreachable', r.error || ''])
        );
        lastRawCopyText = filtered.map((r) => `${r.url}\t${r.reachable ? 'Reachable' : 'Unreachable'}\t${r.finalUrl || ''}`).join('\n');
        syncGroup2Pills();
        resultsSurface.appendChild(
          buildTable(
            ['Reachability', 'HTTP Status', 'Input URL', 'Final URL', 'Notes'],
            filtered.map((r) => [
              makeEl('span', `badge-pill ${r.reachable ? 'status-pill-ok' : 'status-pill-err'}`, r.reachable ? 'Reachable' : 'Unreachable'),
              r.status ? String(r.status) : '—',
              r.url,
              r.finalUrl || '—',
              r.error || 'OK',
            ])
          )
        );
      }
    };

    filterSelect2.addEventListener('change', applyGroup2Filter);
    filterSearch2.addEventListener('input', applyGroup2Filter);
    filterClearBtn2.addEventListener('click', () => {
      filterSelect2.value = 'all';
      filterSearch2.value = '';
      applyGroup2Filter();
    });
    syncGroup2Pills();

    const g2Progress = createExtProgressBar();
    clearBtn.addEventListener('click', () => {
      ta.value = '';
      filterSelect2.value = 'all';
      filterSearch2.value = '';
      rawGroup2Data = null;
      resultsSurface.innerHTML = '';
      lastExtractedRecords = [];
      lastRawCopyText = '';
      lastExcelCopyText = '';
      g2Progress.set(false);
      syncGroup2Pills();
      statusBanner.textContent = 'Cleared.';
    });

    const runBtn = document.createElement('button');
    runBtn.className = 'btn btn-primary';
    runBtn.type = 'button';
    runBtn.textContent = `Run ${tool.name}`;
    runBtn.addEventListener('click', async () => {
      try {
        await executeToolWithGuard(tool.id, async () => {
          const lines = ta.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
          if (!lines.length) throw new Error('Enter at least one URL.');

          if (tool.id === 'url-cleaner') {
            rawGroup2Data = lines.map((l) => cleanSingleUrl(l));
            applyGroup2Filter();
            statusBanner.textContent = `Cleaned ${rawGroup2Data.length} URL(s).`;
            stats = await recordToolExecution(tool.id, `Cleaned ${rawGroup2Data.length} URL(s)`);
          } else if (tool.id === 'duplicate-url-remover') {
            rawGroup2Data = deduplicateUrls(lines);
            applyGroup2Filter();
            statusBanner.textContent = `Kept ${rawGroup2Data.uniqueUrls.length} unique URL(s), removed ${rawGroup2Data.duplicateCount} duplicate(s).`;
            stats = await recordToolExecution(tool.id, `Removed ${rawGroup2Data.duplicateCount} duplicate(s)`, rawGroup2Data.duplicateCount);
          } else if (tool.id === 'bulk-url-checker') {
            const batchLimit = Math.max(10, getEffectiveBatchSize(settings, tool.id) * 20);
            const batch = lines.slice(0, batchLimit);
            const results = new Array(batch.length);
            const conc = Math.min(getEffectiveConcurrency(settings, tool.id), batch.length);
            let cursor = 0;
            let done = 0;
            g2Progress.set(true, 0, `Checking ${batch.length} URL(s)...`);
            const worker = async () => {
              while (cursor < batch.length) {
                const idx = cursor++;
                statusBanner.textContent = `Checking ${idx + 1} / ${batch.length}: ${batch[idx]}...`;
                try {
                  const resp = await sendBgMessage({ action: 'CHECK_URL_STATUS', url: batch[idx], toolId: tool.id });
                  results[idx] = resp.data;
                } catch (err) {
                  results[idx] = { url: batch[idx], finalUrl: '', reachable: false, status: 0, error: err?.message || 'Check failed' };
                }
                done += 1;
                g2Progress.set(true, Math.round((done / batch.length) * 100), `Checked ${done}/${batch.length} URL(s)`);
              }
            };
            await Promise.all(Array.from({ length: conc }, () => worker()));
            rawGroup2Data = results.filter(Boolean);
            applyGroup2Filter();
            g2Progress.set(true, 100, `Checked ${rawGroup2Data.length} URL(s).`);
            statusBanner.textContent = `Checked ${rawGroup2Data.length} URL(s).`;
            stats = await recordToolExecution(tool.id, `Checked ${rawGroup2Data.length} URL(s)`);
          }
          if ((settings?.automation?.autoSaveResults || settings?.general?.autoSaveResults) && lastExtractedRecords.length) {
            await saveRecords(lastExtractedRecords.slice(0, 100));
          }
          await refreshData();
          showToast(`${tool.name} completed.`);
        });
      } catch (err) {
        g2Progress.set(false);
        statusBanner.textContent = `Error: ${err.message}`;
        showToast(err.message);
      }
    });

    actionsRow.append(runBtn, copyOutputBtn, copyExcelBtn);
    if (tool.id === 'bulk-url-checker') {
      const copyReachBtn = makeEl('button', 'btn btn-cyan', 'Copy Reachable URLs');
      copyReachBtn.type = 'button';
      copyReachBtn.addEventListener('click', async () => {
        if (!Array.isArray(rawGroup2Data)) return showToast('Run Bulk URL Checker first.');
        const okUrls = rawGroup2Data.filter((r) => r.reachable && r.url).map((r) => r.url);
        if (!okUrls.length) return showToast('No reachable URLs found.');
        await copyTextToClipboard(okUrls.join('\n'));
        showToast(`Copied ${okUrls.length} reachable URL(s).`);
      });
      actionsRow.appendChild(copyReachBtn);
    }

    const g2CsvBtn = makeEl('button', 'btn btn-cyan ext-extra-export-btn', 'Export CSV');
    g2CsvBtn.type = 'button';
    g2CsvBtn.addEventListener('click', () => {
      if (!rawGroup2Data) return showToast('Run the tool first.');
      if (tool.id === 'url-cleaner') {
        downloadFile(
          'cleaned-urls.csv',
          buildCsvString(['Original URL', 'Cleaned URL', 'Valid', 'Removed Params'], rawGroup2Data.map((r) => [r.original, r.cleaned, r.valid ? 'Yes' : 'No', (r.removedParams || []).join(', ')])),
          'text/csv;charset=utf-8'
        );
      } else if (tool.id === 'duplicate-url-remover') {
        downloadFile(
          'unique-urls.csv',
          buildCsvString(['Status', 'URL', 'Canonical'], [
            ...rawGroup2Data.uniqueUrls.map((u) => ['Unique', u, u]),
            ...rawGroup2Data.duplicates.map((d) => ['Duplicate', d.original, d.canonical]),
          ]),
          'text/csv;charset=utf-8'
        );
      } else {
        downloadFile(
          'bulk-url-status.csv',
          buildCsvString(['Input URL', 'Final URL', 'Reachable', 'HTTP Status', 'Error'], rawGroup2Data.map((r) => [r.url, r.finalUrl || '', r.reachable ? 'Reachable' : 'Unreachable', r.status || '', r.error || ''])),
          'text/csv;charset=utf-8'
        );
      }
      showToast(`Exported ${tool.id}.csv.`);
    });

    const g2TxtBtn = makeEl('button', 'btn btn-amber ext-extra-export-btn', 'Export TXT');
    g2TxtBtn.type = 'button';
    g2TxtBtn.addEventListener('click', () => {
      if (!lastRawCopyText) return showToast('Run the tool first.');
      downloadFile(`${tool.id}.txt`, lastRawCopyText, 'text/plain;charset=utf-8');
      showToast(`Exported ${tool.id}.txt.`);
    });

    actionsRow.append(g2CsvBtn, g2TxtBtn, saveWorkspaceBtn);
    body.append(clearTopRow, ta, actionsRow, g2Progress.el, filterPills2, filterRow2, statusBanner, resultsSurface);
  } else if (tool.id === 'redirect-url-analyzer' || tool.id === 'domain-info') {
    const isRedirectTool = tool.id === 'redirect-url-analyzer';
    const inpTa = document.createElement('textarea');
    inpTa.className = 'textarea';
    inpTa.placeholder = isRedirectTool
      ? 'Enter unlimited public URLs in bulk to trace redirects (one per line, e.g. http://github.com)...'
      : 'Enter one or more domains in bulk (one per line, e.g. example.com)...';

    const box = document.createElement('div');
    box.className = 'redirect-input-box';

    const hdr = document.createElement('div');
    hdr.style.display = 'flex';
    hdr.style.alignItems = 'center';
    hdr.style.justifyContent = 'space-between';
    hdr.style.flexWrap = 'wrap';
    hdr.style.gap = '8px';

    const lbl = document.createElement('span');
    lbl.style.fontSize = '12px';
    lbl.style.fontWeight = '700';
    lbl.textContent = isRedirectTool
      ? 'Unlimited Bulk Public URLs to Trace (one per line)'
      : 'Bulk Domain Names (one per line)';

    const hdrBtns = document.createElement('div');
    hdrBtns.style.display = 'flex';
    hdrBtns.style.gap = '8px';
    hdrBtns.style.flexWrap = 'wrap';

    if (isRedirectTool) {
      const sampleBtn = document.createElement('button');
      sampleBtn.className = 'btn btn-cyan';
      sampleBtn.type = 'button';
      sampleBtn.style.padding = '5px 10px';
      sampleBtn.style.fontSize = '11px';
      sampleBtn.textContent = 'Load Sample Batch';
      sampleBtn.addEventListener('click', () => {
        inpTa.value = 'http://github.com\nhttp://example.com\nhttps://bit.ly';
      });
      hdrBtns.appendChild(sampleBtn);
    }

    const clearTopBtn = document.createElement('button');
    clearTopBtn.className = 'biz-clear-top-btn';
    clearTopBtn.type = 'button';
    clearTopBtn.textContent = 'Clear';
    hdrBtns.appendChild(clearTopBtn);

    hdr.append(lbl, hdrBtns);
    box.append(hdr, inpTa);

    const filterRow3 = document.createElement('div');
    filterRow3.className = 'ext-extra-filter-bar';
    filterRow3.style.display = 'flex';
    filterRow3.style.gap = '8px';
    filterRow3.style.flexWrap = 'wrap';

    const filterSelect3 = document.createElement('select');
    filterSelect3.className = 'select';
    filterSelect3.style.width = '195px';
    (isRedirectTool
      ? [['all', 'Filter: All URLs'], ['redirected', 'Redirected Only'], ['direct', 'Direct (0 Hops)'], ['error', 'Errors Only']]
      : [['all', 'Filter: All Domains'], ['ok', 'Resolved Only'], ['error', 'Errors Only']]
    ).forEach(([val, lblTxt]) => {
      const o = document.createElement('option');
      o.value = val;
      o.textContent = lblTxt;
      filterSelect3.appendChild(o);
    });

    const filterSearch3 = document.createElement('input');
    filterSearch3.className = 'input';
    filterSearch3.style.flex = '1';
    filterSearch3.style.minWidth = '180px';
    filterSearch3.placeholder = isRedirectTool
      ? 'Search start URL, intermediate hop, or final URL...'
      : 'Filter domain, registrar, IP...';

    const filterClearBtn3 = document.createElement('button');
    filterClearBtn3.className = isRedirectTool ? 'btn btn-amber' : 'btn';
    filterClearBtn3.type = 'button';
    filterClearBtn3.textContent = 'Clear Filter';

    if (isRedirectTool) {
      filterRow3.append(filterSearch3, filterClearBtn3);
    } else {
      filterSelect3.style.display = 'none';
      filterRow3.append(filterSelect3, filterSearch3, filterClearBtn3);
    }

    const redirectPillsBar = document.createElement('div');
    redirectPillsBar.className = 'filter-pills-bar ext-extra-filter-bar';

    const copyFiltered3Btn = makeEl('button', 'btn btn-teal', 'Copy Filtered URLs (0)');
    copyFiltered3Btn.type = 'button';
    let latestFilteredUrls3 = [];
    copyFiltered3Btn.addEventListener('click', async () => {
      if (!latestFilteredUrls3.length) return showToast('No filtered URLs to copy.');
      await copyTextToClipboard(latestFilteredUrls3.join('\n'));
      showToast(`Copied ${latestFilteredUrls3.length} filtered URL(s).`);
    });

    const redirectSummaryStrip = document.createElement('div');
    redirectSummaryStrip.className = 'summary-strip-4';
    redirectSummaryStrip.style.display = 'none';

    const redirectCardsContainer = document.createElement('div');
    redirectCardsContainer.style.display = 'flex';
    redirectCardsContainer.style.flexDirection = 'column';
    redirectCardsContainer.style.gap = '10px';
    redirectCardsContainer.style.maxHeight = '380px';
    redirectCardsContainer.style.overflowY = 'auto';

    let rawGroup3Data = [];

    const syncGroup3Pills = () => {
      redirectPillsBar.innerHTML = '';
      if (isRedirectTool) {
        const total = rawGroup3Data.length;
        const redirectedCount = rawGroup3Data.filter((d) => !d.error && (d.redirected || Number(d.totalHops) > 0)).length;
        const directCount = rawGroup3Data.filter((d) => !d.error && !d.redirected && !(Number(d.totalHops) > 0)).length;
        const errorCount = rawGroup3Data.filter((d) => Boolean(d.error)).length;

        [
          { id: 'all', label: `All URLs (${total})`, activeCls: 'active-indigo' },
          { id: 'redirected', label: `Redirected (${redirectedCount})`, activeCls: 'active-amber' },
          { id: 'direct', label: `Direct (${directCount})`, activeCls: 'active-emerald' },
          { id: 'error', label: `Errors (${errorCount})`, activeCls: 'active-rose' },
        ].forEach((def) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = `filter-pill ${filterSelect3.value === def.id ? def.activeCls : ''}`;
          b.textContent = def.label;
          b.addEventListener('click', () => {
            filterSelect3.value = def.id;
            applyGroup3Filter();
          });
          redirectPillsBar.appendChild(b);
        });
      } else {
        const total = rawGroup3Data.length;
        const okCount = rawGroup3Data.filter((d) => !d.error).length;
        const errCount = rawGroup3Data.filter((d) => Boolean(d.error)).length;
        [
          { id: 'all', label: `All Domains (${total})`, activeCls: 'active-indigo' },
          { id: 'ok', label: `Resolved (${okCount})`, activeCls: 'active-emerald' },
          { id: 'error', label: `Errors (${errCount})`, activeCls: 'active-rose' },
        ].forEach((def) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = `filter-pill ${filterSelect3.value === def.id ? def.activeCls : ''}`;
          b.textContent = def.label;
          b.addEventListener('click', () => {
            filterSelect3.value = def.id;
            applyGroup3Filter();
          });
          redirectPillsBar.appendChild(b);
        });
      }
      copyFiltered3Btn.textContent = isRedirectTool
        ? `Copy Filtered URLs (${latestFilteredUrls3.length})`
        : `Copy Filtered Domains (${latestFilteredUrls3.length})`;
      redirectPillsBar.appendChild(copyFiltered3Btn);
    };

    syncGroup3Pills();

    const applyGroup3Filter = () => {
      resultsSurface.innerHTML = '';
      latestFilteredUrls3 = [];
      if (!rawGroup3Data.length) {
        syncGroup3Pills();
        if (isRedirectTool) {
          redirectSummaryStrip.style.display = 'none';
          redirectSummaryStrip.innerHTML = '';
          redirectCardsContainer.innerHTML = '';
        }
        return;
      }
      const mode = filterSelect3.value;
      const fq = filterSearch3.value.trim().toLowerCase();

      const filtered = rawGroup3Data.filter((d) => {
        if (isRedirectTool) {
          const isRedir = !d.error && (d.redirected || Number(d.totalHops) > 0);
          if (mode === 'redirected' && !isRedir) return false;
          if (mode === 'direct' && (d.error || isRedir)) return false;
          if (mode === 'error' && !d.error) return false;
          if (fq) {
            const chainUrls = (d.chain || []).map((h) => `${h.url || ''} ${h.location || ''} ${h.note || ''}`).join(' ');
            return `${d.startUrl || d.input || ''} ${d.finalUrl || ''} ${d.error || ''} ${chainUrls}`.toLowerCase().includes(fq);
          }
        } else {
          if (mode === 'ok' && d.error) return false;
          if (mode === 'error' && !d.error) return false;
          if (fq) {
            const hay = `${d.domain || ''} ${d.error || ''} ${(d.records?.A || []).map((x) => x.data).join(' ')}`.toLowerCase();
            if (!hay.includes(fq)) return false;
          }
        }
        return true;
      });

      latestFilteredUrls3 = isRedirectTool
        ? filtered.map((d) => d.finalUrl || d.startUrl || '').filter(Boolean)
        : filtered.map((d) => (d.domain || d.input ? `https://${String(d.domain || d.input).replace(/^https?:\/\//i, '')}` : '')).filter(Boolean);

      lastExtractedRecords = filtered
        .filter((d) => !d.error)
        .map((d) => ({
          title: tool.id === 'domain-info' ? `Domain: ${d.domain}` : (d.finalUrl || d.startUrl),
          url: tool.id === 'domain-info' ? `https://${d.domain}` : (d.finalUrl || d.startUrl),
          sourceUrl: tool.id === 'domain-info' ? `https://${d.domain}` : (d.startUrl || d.input || ''),
          category: tool.id === 'domain-info' ? 'Website Research' : 'Link Research',
          verificationStatus: d.error ? 'unverified' : 'verified',
          toolId: tool.id,
          details: d,
        }));

      syncGroup3Pills();

      if (isRedirectTool) {
        lastExcelCopyText = toExcelTsv(
          ['Start URL', 'Final URL', 'Total Hops', 'Redirected', 'Redirect Chain', 'Error'],
          filtered.map((d) => {
            const hops = Number.isFinite(d.totalHops) ? d.totalHops : Math.max(0, ((d.chain || []).length || 1) - 1);
            const chainStr = (d.chain || []).map((h) => h.url).join(' -> ');
            return [
              d.startUrl || d.input || '',
              d.finalUrl || '',
              String(hops),
              (d.redirected || hops > 0) ? 'Yes' : 'No',
              chainStr,
              d.error || '',
            ];
          })
        );
        lastRawCopyText = filtered.map((d) => `${d.startUrl || d.input} -> ${d.finalUrl || d.error || ''}`).join('\n');

        redirectSummaryStrip.style.display = 'grid';
        redirectSummaryStrip.innerHTML = '';
        const redirCount = rawGroup3Data.filter((d) => !d.error && (d.redirected || Number(d.totalHops) > 0)).length;
        const dirCount = rawGroup3Data.filter((d) => !d.error && !d.redirected && !(Number(d.totalHops) > 0)).length;
        const errCount = rawGroup3Data.filter((d) => Boolean(d.error)).length;
        [
          ['Total Traced', `${filtered.length} / ${rawGroup3Data.length}`, '#4f46e5'],
          ['Redirected', String(redirCount), '#d97706'],
          ['Direct (0 Hops)', String(dirCount), '#059669'],
          ['Errors', String(errCount), '#dc2626'],
        ].forEach(([labelText, valText, accentColor]) => {
          const chip = document.createElement('div');
          chip.className = 'summary-chip';
          chip.style.borderTop = `3px solid ${accentColor}`;
          const cLbl = document.createElement('div');
          cLbl.className = 'summary-chip-label';
          cLbl.textContent = labelText;
          const cVal = document.createElement('div');
          cVal.className = 'summary-chip-val';
          cVal.style.color = accentColor;
          cVal.textContent = valText;
          chip.append(cLbl, cVal);
          redirectSummaryStrip.appendChild(chip);
        });

        redirectCardsContainer.innerHTML = '';
        if (!filtered.length) {
          const empty = document.createElement('div');
          empty.className = 'ext-result-card';
          empty.style.textAlign = 'center';
          empty.style.color = 'var(--text-muted)';
          empty.textContent = 'No traced URLs matched your active filter.';
          redirectCardsContainer.appendChild(empty);
        } else {
          filtered.forEach((d) => {
            const card = document.createElement('div');
            card.className = 'ext-result-card';
            const hops = Number.isFinite(d.totalHops) ? d.totalHops : Math.max(0, ((d.chain || []).length || 1) - 1);
            const isRedir = !d.error && (d.redirected || hops > 0);

            const topRow = document.createElement('div');
            topRow.style.display = 'flex';
            topRow.style.alignItems = 'flex-start';
            topRow.style.justifyContent = 'space-between';
            topRow.style.gap = '12px';
            topRow.style.flexWrap = 'wrap';

            const left = document.createElement('div');
            left.style.flex = '1';
            left.style.minWidth = '220px';
            left.style.display = 'flex';
            left.style.flexDirection = 'column';
            left.style.gap = '5px';

            const metaLine = document.createElement('div');
            metaLine.style.display = 'flex';
            metaLine.style.alignItems = 'center';
            metaLine.style.gap = '8px';
            metaLine.style.flexWrap = 'wrap';

            const badge = document.createElement('span');
            badge.className = `badge-pill ${d.error ? 'status-pill-err' : isRedir ? 'status-pill-warn' : 'status-pill-ok'}`;
            badge.textContent = d.error ? 'Error' : isRedir ? `Redirected · ${hops} hop(s)` : 'Direct · 0 hops';

            const fromSpan = document.createElement('span');
            fromSpan.style.fontFamily = 'ui-monospace, SFMono-Regular, Menlo, monospace';
            fromSpan.style.fontSize = '11px';
            fromSpan.style.color = 'var(--text-muted)';
            fromSpan.style.wordBreak = 'break-all';
            fromSpan.textContent = `From: ${d.startUrl || d.input || ''}`;

            metaLine.append(badge, fromSpan);
            left.appendChild(metaLine);

            const finalRow = document.createElement('div');
            finalRow.style.display = 'flex';
            finalRow.style.alignItems = 'center';
            finalRow.style.gap = '6px';
            finalRow.style.flexWrap = 'wrap';

            const arrow = document.createElement('span');
            arrow.textContent = '→';
            arrow.style.color = '#10b981';
            arrow.style.fontWeight = '700';

            const finalLink = document.createElement('a');
            finalLink.href = d.finalUrl || d.startUrl || '#';
            finalLink.target = '_blank';
            finalLink.rel = 'noopener noreferrer';
            finalLink.style.fontFamily = 'ui-monospace, SFMono-Regular, Menlo, monospace';
            finalLink.style.fontSize = '12px';
            finalLink.style.fontWeight = '700';
            finalLink.style.color = 'var(--accent)';
            finalLink.style.wordBreak = 'break-all';
            finalLink.style.textDecoration = 'none';
            finalLink.textContent = d.finalUrl || d.startUrl || '';

            finalRow.append(arrow, finalLink);
            left.appendChild(finalRow);

            if (d.error) {
              const errDiv = document.createElement('div');
              errDiv.style.fontSize = '11px';
              errDiv.style.fontWeight = '600';
              errDiv.style.color = 'var(--danger)';
              errDiv.textContent = d.error;
              left.appendChild(errDiv);
            }

            const copyFinalBtn = document.createElement('button');
            copyFinalBtn.className = 'btn btn-cyan';
            copyFinalBtn.type = 'button';
            copyFinalBtn.style.padding = '6px 12px';
            copyFinalBtn.style.fontSize = '11px';
            copyFinalBtn.textContent = 'Copy Final';
            copyFinalBtn.addEventListener('click', async () => {
              await copyTextToClipboard(d.finalUrl || d.startUrl || '');
              copyFinalBtn.textContent = 'Copied!';
              showToast('Final URL copied to clipboard.');
              setTimeout(() => { copyFinalBtn.textContent = 'Copy Final'; }, 1600);
            });

            topRow.append(left, copyFinalBtn);
            card.appendChild(topRow);

            if (Array.isArray(d.chain) && d.chain.length > 0) {
              const timeline = document.createElement('div');
              timeline.className = 'hop-timeline';
              d.chain.forEach((hop, hIdx) => {
                const row = document.createElement('div');
                row.className = 'hop-row';

                const hLeft = document.createElement('div');
                hLeft.style.display = 'flex';
                hLeft.style.alignItems = 'center';
                hLeft.style.gap = '7px';
                hLeft.style.minWidth = '0';
                hLeft.style.flex = '1';

                const idxBadge = document.createElement('span');
                idxBadge.className = 'hop-index';
                idxBadge.textContent = `#${hIdx + 1}`;

                const hopLink = document.createElement('a');
                hopLink.href = hop.url || '#';
                hopLink.target = '_blank';
                hopLink.rel = 'noopener noreferrer';
                hopLink.style.color = 'var(--text-primary)';
                hopLink.style.textDecoration = 'none';
                hopLink.style.overflow = 'hidden';
                hopLink.style.textOverflow = 'ellipsis';
                hopLink.style.whiteSpace = 'nowrap';
                hopLink.textContent = hop.url || '';

                hLeft.append(idxBadge, hopLink);

                if (hop.note) {
                  const noteBadge = document.createElement('span');
                  noteBadge.className = 'badge-pill';
                  noteBadge.style.fontSize = '10px';
                  noteBadge.textContent = hop.note;
                  hLeft.appendChild(noteBadge);
                }

                const statusSpan = document.createElement('span');
                const sCode = Number(hop.status) || 0;
                const sCls = sCode >= 300 && sCode < 400
                  ? 'status-pill-warn'
                  : sCode >= 200 && sCode < 300
                  ? 'status-pill-ok'
                  : 'status-pill-err';
                statusSpan.className = `badge-pill ${sCls}`;
                statusSpan.textContent = sCode ? `HTTP ${sCode}` : (hop.statusText || 'Error');

                row.append(hLeft, statusSpan);
                timeline.appendChild(row);
              });
              card.appendChild(timeline);
            }
            redirectCardsContainer.appendChild(card);
          });
        }
      } else {
        // Structured table for Domain Info (No raw JSON!)
        const rows = filtered.map((d) => {
          const aRec = (d.records?.A || d.aRecords || []).map((x) => x.data || x).join(', ') || 'None';
          const nsRec = (d.records?.NS || d.nsRecords || d.rdap?.nameservers || []).map((x) => x.data || x).join(', ') || 'None';
          const mxRec = (d.records?.MX || []).map((x) => x.data || x).join(', ') || 'None';
          const regState = d.error ? d.error : ((d.rdap?.status || d.rdapStatus || []).join(', ') || 'Resolved');
          return [d.domain || d.input || '', aRec, nsRec, mxRec, regState];
        });
        lastExcelCopyText = toExcelTsv(['Domain', 'A Records', 'NS Records', 'MX Records', 'Status'], rows);
        lastRawCopyText = rows.map((r) => r.join(' | ')).join('\n');
        resultsSurface.appendChild(buildTable(['Domain', 'A Records', 'NS Records', 'MX Records', 'RDAP Status'], rows));
      }
    };

    filterSelect3.addEventListener('change', applyGroup3Filter);
    filterSearch3.addEventListener('input', applyGroup3Filter);
    filterClearBtn3.addEventListener('click', () => {
      filterSelect3.value = 'all';
      filterSearch3.value = '';
      applyGroup3Filter();
    });

    const g3Progress = createExtProgressBar();
    clearTopBtn.addEventListener('click', () => {
      inpTa.value = '';
      filterSelect3.value = 'all';
      filterSearch3.value = '';
      rawGroup3Data = [];
      resultsSurface.innerHTML = '';
      lastExtractedRecords = [];
      lastRawCopyText = '';
      lastExcelCopyText = '';
      latestFilteredUrls3 = [];
      g3Progress.set(false);
      syncGroup3Pills();
      if (isRedirectTool) {
        redirectSummaryStrip.style.display = 'none';
        redirectSummaryStrip.innerHTML = '';
        redirectCardsContainer.innerHTML = '';
      }
      statusBanner.textContent = 'Cleared.';
    });

    const copyFinalUrlsBtn = document.createElement('button');
    copyFinalUrlsBtn.className = 'btn btn-amber';
    copyFinalUrlsBtn.type = 'button';
    copyFinalUrlsBtn.textContent = 'Copy Final URLs';
    copyFinalUrlsBtn.addEventListener('click', async () => {
      const finals = lastExtractedRecords.map((r) => r.url).filter(Boolean);
      if (!finals.length) return showToast('Trace at least one URL first.');
      await copyTextToClipboard(finals.join('\n'));
      copyFinalUrlsBtn.textContent = 'Copied Finals!';
      showToast(`Copied ${finals.length} final URL(s).`);
      setTimeout(() => { copyFinalUrlsBtn.textContent = 'Copy Final URLs'; }, 1800);
    });

    const runBtn = document.createElement('button');
    runBtn.className = isRedirectTool ? 'btn btn-scan' : 'btn btn-primary';
    runBtn.type = 'button';
    runBtn.textContent = isRedirectTool ? 'Trace Redirect Chain' : 'Lookup Domains';
    runBtn.addEventListener('click', async () => {
      try {
        await executeToolWithGuard(tool.id, async () => {
          const lines = inpTa.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
          if (!lines.length) throw new Error('Enter at least one entry.');

          const action = tool.id === 'domain-info' ? 'DNS_LOOKUP' : 'TRACE_REDIRECT';
          const out = new Array(lines.length);
          const conc = Math.min(getEffectiveConcurrency(settings, tool.id), lines.length);
          let cursor = 0;
          let done = 0;
          g3Progress.set(true, 0, `${isRedirectTool ? 'Tracing' : 'Looking up'} ${lines.length} target(s)...`);

          const worker = async () => {
            while (cursor < lines.length) {
              const i = cursor++;
              statusBanner.textContent = `Analyzing ${i + 1} / ${lines.length}: ${lines[i]}...`;
              try {
                const targetUrl =
                  tool.id === 'domain-info'
                    ? lines[i]
                    : settings?.automation?.autoCleanUrls
                    ? (cleanSingleUrl(lines[i]).cleaned || (/^https?:\/\//i.test(lines[i]) ? lines[i] : `https://${lines[i]}`))
                    : (/^https?:\/\//i.test(lines[i]) ? lines[i] : `https://${lines[i]}`);
                const payload = tool.id === 'domain-info'
                  ? { action, domain: targetUrl, toolId: tool.id }
                  : { action, url: targetUrl, toolId: tool.id };
                const resp = await sendBgMessage(payload);
                out[i] = resp.data;
              } catch (e) {
                out[i] = { startUrl: lines[i], finalUrl: lines[i], totalHops: 0, redirected: false, chain: [], input: lines[i], error: e.message };
              }
              done += 1;
              g3Progress.set(true, Math.round((done / lines.length) * 100), `Completed ${done}/${lines.length}`);
            }
          };
          await Promise.all(Array.from({ length: conc }, () => worker()));

          rawGroup3Data = out.filter(Boolean);
          applyGroup3Filter();
          g3Progress.set(true, 100, `Analyzed ${lines.length} target(s).`);
          if ((settings?.automation?.autoSaveResults || settings?.general?.autoSaveResults) && lastExtractedRecords.length) {
            await saveRecords(lastExtractedRecords.slice(0, 100));
          }
          statusBanner.textContent = `Completed analysis for ${lines.length} target(s).`;
          stats = await recordToolExecution(tool.id, `Analyzed ${lines.length} target(s)`);
          await refreshData();
          showToast(`${tool.name} completed for ${lines.length} target(s).`);
        });
      } catch (err) {
        g3Progress.set(false);
        statusBanner.textContent = `Error: ${err.message}`;
        showToast(err.message);
      }
    });

    const g3CsvBtn = makeEl('button', 'btn btn-cyan ext-extra-export-btn', 'Export CSV');
    g3CsvBtn.type = 'button';
    g3CsvBtn.addEventListener('click', () => {
      if (!rawGroup3Data.length) return showToast('Run analysis first.');
      if (isRedirectTool) {
        downloadFile(
          'redirect-analysis.csv',
          buildCsvString(
            ['Start URL', 'Final URL', 'Hops', 'Redirected', 'Chain', 'Error'],
            rawGroup3Data.map((d) => {
              const hops = Number.isFinite(d.totalHops) ? d.totalHops : Math.max(0, ((d.chain || []).length || 1) - 1);
              return [d.startUrl || d.input || '', d.finalUrl || '', String(hops), (d.redirected || hops > 0) ? 'Yes' : 'No', (d.chain || []).map((h) => h.url).join(' -> '), d.error || ''];
            })
          ),
          'text/csv;charset=utf-8'
        );
      } else {
        downloadFile(
          'domain-lookup.csv',
          buildCsvString(
            ['Domain', 'A Records', 'NS Records', 'MX Records', 'Status'],
            rawGroup3Data.map((d) => [
              d.domain || d.input || '',
              (d.records?.A || d.aRecords || []).map((x) => x.data || x).join(', ') || 'None',
              (d.records?.NS || d.nsRecords || d.rdap?.nameservers || []).map((x) => x.data || x).join(', ') || 'None',
              (d.records?.MX || []).map((x) => x.data || x).join(', ') || 'None',
              d.error ? d.error : ((d.rdap?.status || d.rdapStatus || []).join(', ') || 'Resolved'),
            ])
          ),
          'text/csv;charset=utf-8'
        );
      }
      showToast('Exported CSV report.');
    });

    const g3TxtBtn = makeEl('button', 'btn btn-amber ext-extra-export-btn', 'Export TXT');
    g3TxtBtn.type = 'button';
    g3TxtBtn.addEventListener('click', () => {
      if (!lastRawCopyText) return showToast('Run analysis first.');
      downloadFile(isRedirectTool ? 'redirect-analysis.txt' : 'domain-lookup.txt', lastRawCopyText, 'text/plain;charset=utf-8');
      showToast('Exported TXT report.');
    });

    if (isRedirectTool) {
      actionsRow.append(runBtn, copyExcelBtn, copyFinalUrlsBtn, g3CsvBtn, g3TxtBtn, saveWorkspaceBtn);
      body.append(box, actionsRow, g3Progress.el, statusBanner, redirectPillsBar, filterRow3, redirectSummaryStrip, redirectCardsContainer);
    } else {
      actionsRow.append(runBtn, copyOutputBtn, copyExcelBtn, g3CsvBtn, g3TxtBtn, saveWorkspaceBtn);
      body.append(box, actionsRow, g3Progress.el, redirectPillsBar, filterRow3, statusBanner, resultsSurface);
    }
  } else if (tool.id === 'business-contact-research') {
    const { mountBusinessLinkHunterExtensionUI } = await lazyImport('./business-link-hunter-ui.js');
    await mountBusinessLinkHunterExtensionUI({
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
      getSettings: () => settings,
    });
  } else if (tool.id === 'business-info-collector') {
    const clearTopRow = makeEl('div', '');
    clearTopRow.style.display = 'flex';
    clearTopRow.style.justifyContent = 'space-between';
    clearTopRow.style.alignItems = 'center';
    const lbl = makeEl('span', '', 'Company Website or Google Maps Business URL(s) (Single or Bulk — one per line)');
    lbl.style.fontSize = '12px';
    lbl.style.fontWeight = '700';
    const clearBtn = makeEl('button', 'biz-clear-top-btn', 'Clear');
    clearBtn.type = 'button';
    clearTopRow.append(lbl, clearBtn);

    const urlInp = makeEl('textarea', 'textarea');
    urlInp.rows = 4;
    urlInp.style.minHeight = '86px';
    urlInp.placeholder = 'Paste one or multiple Company Websites / Google Maps Business URLs (one per line):\nhttps://stripe.com\nhttps://www.iana.org';

    const runBtn = makeEl('button', 'btn btn-scan spo-run-cta', '▶ Run & Collect Business Profile(s)');
    runBtn.type = 'button';
    runBtn.style.cssText = 'min-height:42px;padding:10px 20px;font-size:13.5px;font-weight:800;border-radius:999px;background:linear-gradient(90deg,#06b6d4 0%,#2563eb 52%,#d946ef 100%);color:#fff;border:1px solid rgba(255,255,255,0.45);box-shadow:0 0 22px rgba(34,211,238,0.45),0 0 22px rgba(217,70,239,0.28);display:inline-flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;';

    const fieldDefs = [
      ['firstName', 'First Name'],
      ['lastName', 'Last Name'],
      ['jobTitle', 'Job Title'],
      ['personalEmail', 'Personal Email Address'],
      ['personalLinkedIn', 'Personal LinkedIn URL'],
      ['personalPhone', 'Personal Phone Number'],
      ['companyName', 'Company Name'],
      ['officialWebsite', 'Company Website URL'],
      ['publicBusinessEmail', 'Company Email'],
      ['fullAddress', 'Company Address'],
      ['phoneNumber', 'Company Phone Number'],
      ['linkedInCompanyPage', 'Company LinkedIn URL'],
      ['facebookPage', 'Company Facebook URL'],
      ['instagramProfile', 'Company Instagram URL'],
      ['twitterXProfile', 'Company Twitter URL'],
      ['businessCategory', 'Business Category'],
      ['googleMapsLocation', 'Google Maps Location'],
      ['businessDescription', 'Business Description'],
      ['operatingHours', 'Operating Hours'],
    ];

    let lastReport = null;
    let lastBulkReports = [];

    const formatBizPhone = (val) =>
      settings?.featureToggles?.stripPlusFromPhoneCopy === false ? val : stripPlusPhone(val);
    const collectorProgress = createExtProgressBar();

    const getActiveReports = () => (lastBulkReports.length ? lastBulkReports : lastReport ? [lastReport] : []);

    const csvBtn = makeEl('button', 'btn btn-cyan ext-extra-export-btn', 'Export CSV');
    csvBtn.type = 'button';
    csvBtn.addEventListener('click', () => {
      const reps = getActiveReports();
      if (!reps.length) return showToast('Run collector first.');
      const esc = (v) => (/[",\n\r]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
      const headers = fieldDefs.map(([, l]) => l);
      const dataRows = reps.map((rep) =>
        fieldDefs.map(([k]) => {
          const raw = rep.fields?.[k] || 'Not Found';
          return (k === 'phoneNumber' || k === 'personalPhone') && raw !== 'Not Found' ? formatBizPhone(raw) : raw;
        })
      );
      downloadFile(
        `${tool.id}-report.csv`,
        [headers.map(esc).join(','), ...dataRows.map((row) => row.map(esc).join(','))].join('\n'),
        'text/csv;charset=utf-8'
      );
      showToast('Exported CSV report.');
    });

    const txtBtn = makeEl('button', 'btn btn-amber ext-extra-export-btn', 'Export TXT');
    txtBtn.type = 'button';
    txtBtn.addEventListener('click', () => {
      const reps = getActiveReports();
      if (!reps.length) return showToast('Run collector first.');
      const text = reps
        .map((rep) =>
          fieldDefs
            .map(([k, l]) => {
              const raw = rep.fields?.[k] || 'Not Found';
              const val = (k === 'phoneNumber' || k === 'personalPhone') && raw !== 'Not Found' ? formatBizPhone(raw) : raw;
              return `${l}: ${val}`;
            })
            .join('\n')
        )
        .join('\n\n----------------------------------------\n\n');
      downloadFile(`${tool.id}-report.txt`, text, 'text/plain;charset=utf-8');
      showToast('Exported TXT report.');
    });

    const renderCrawlReport = (reportsOrSingle) => {
      resultsSurface.innerHTML = '';
      const reps = Array.isArray(reportsOrSingle) ? reportsOrSingle : reportsOrSingle ? [reportsOrSingle] : [];
      if (!reps.length) return;

      const horizontalHeaders = fieldDefs.map(([, label]) => label);
      const horizontalMatrix = reps.map((rep) => {
        const f = rep.fields || {};
        return fieldDefs.map(([key]) => {
          const rawVal = f[key] || 'Not Found';
          return (key === 'phoneNumber' || key === 'personalPhone') && rawVal !== 'Not Found' ? formatBizPhone(rawVal) : rawVal;
        });
      });

      lastExcelCopyText = toExcelTsv(horizontalHeaders, horizontalMatrix);
      lastRawCopyText = reps
        .map((rep, idx) =>
          fieldDefs.map(([, label], i) => `${label}: ${horizontalMatrix[idx][i]}`).join('\n')
        )
        .join('\n\n');
      lastExtractedRecords = reps.map((rep) => {
        const f = rep.fields || {};
        return {
          title: (f.companyName && f.companyName !== 'Not Found' ? f.companyName : '') || (f.officialWebsite && f.officialWebsite !== 'Not Found' ? f.officialWebsite : '') || rep.inputUrl,
          url: (f.officialWebsite && f.officialWebsite !== 'Not Found' ? f.officialWebsite : '') || rep.inputUrl,
          sourceUrl: rep.inputUrl,
          category: 'Business Research',
          verificationStatus: 'verified',
          toolId: tool.id,
          details: rep,
        };
      });

      if (reps.length > 1) {
        const tableRows = horizontalMatrix.map((rowVals) =>
          rowVals.map((val) => {
            if (val && val !== 'Not Found' && /^https?:\/\//i.test(val)) {
              const a = makeEl('a', '', val);
              a.href = val;
              a.target = '_blank';
              a.rel = 'noopener noreferrer';
              a.style.color = 'var(--accent)';
              return a;
            }
            return val;
          })
        );
        resultsSurface.appendChild(buildTable(horizontalHeaders, tableRows));
        return;
      }

      const report = reps[0];
      const f = report.fields || {};

      if (Array.isArray(report.warnings) && report.warnings.length) {
        const wBox = makeEl('div', 'ext-result-card');
        wBox.style.borderLeft = '3px solid #d97706';
        wBox.textContent = report.warnings.join(' · ');
        resultsSurface.appendChild(wBox);
      }

      const rows = fieldDefs.map(([key, label]) => {
        const rawVal = f[key] || 'Not Found';
        const copyOne = makeEl('button', 'btn', 'Copy');
        copyOne.type = 'button';
        copyOne.style.padding = '4px 9px';
        copyOne.style.fontSize = '11px';
        copyOne.addEventListener('click', async () => {
          const valToCopy = (key === 'phoneNumber' || key === 'personalPhone') ? formatBizPhone(rawVal) : rawVal;
          await copyTextToClipboard(valToCopy);
          showToast(`${label} copied.`);
        });
        return [label, rawVal, rawVal === 'Not Found' ? makeEl('span', '', '—') : copyOne];
      });

      resultsSurface.appendChild(buildTable(['Field', 'Extracted Value', 'Action'], rows));
    };

    clearBtn.addEventListener('click', () => {
      urlInp.value = '';
      lastReport = null;
      lastBulkReports = [];
      resultsSurface.innerHTML = '';
      lastExtractedRecords = [];
      lastExcelCopyText = '';
      lastRawCopyText = '';
      collectorProgress.set(false);
      statusBanner.textContent = 'Cleared.';
    });

    runBtn.addEventListener('click', async () => {
      try {
        await executeToolWithGuard(tool.id, async () => {
          const { extractUrlFromMessyInput } = await lazyImport('../tools/advanced-crawlers.js');
          const rawLines = String(urlInp.value || '')
            .split(/[\r\n\t]+/)
            .map((s) => s.trim())
            .filter(Boolean);
          const targets = [];
          const seen = new Set();
          for (const line of rawLines) {
            const isMaps = /google\.[a-z.]+\/maps|maps\.google\.|maps\.app\.goo\.gl|goo\.gl\/maps/i.test(line);
            const parts = isMaps
              ? line.split(/\s+(?=https?:\/\/)/i)
              : /[,;\s]/.test(line)
              ? line.split(/[\s,;]+/)
              : [line];
            const splitParts =
              parts.length > 1 && parts.every((p) => /^(?:https?:\/\/)?[a-z0-9.-]+\.[a-z]{2,}/i.test(p.trim()))
                ? parts
                : [line];
            for (const p of splitParts) {
              const cleaned = extractUrlFromMessyInput(p) || p.trim();
              if (!cleaned) continue;
              const k = cleaned.toLowerCase();
              if (seen.has(k)) continue;
              seen.add(k);
              targets.push(cleaned);
            }
          }
          const limited = targets.slice(0, 45);
          if (!limited.length) throw new Error('Enter one or more public company website URLs or Google Maps Business URLs.');

          runBtn.disabled = true;
          if (limited.length === 1) {
            const target = limited[0];
            statusBanner.textContent = `Inspecting ${target} (Website / Google Maps & team pages)...`;
            collectorProgress.startTimed(`Inspecting ${target}...`, 90);
            const resp = await sendBgMessage({
              action: 'CRAWL_BUSINESS_DETAILS',
              url: target,
              mode: 'collector',
              toolId: tool.id,
            });
            lastReport = resp.report;
            lastBulkReports = [resp.report];
            collectorProgress.stopTimed(100, 'Business profile collected');
            renderCrawlReport(lastBulkReports);
            if ((settings?.automation?.autoSaveResults || settings?.general?.autoSaveResults) && lastExtractedRecords.length) {
              await saveRecords(lastExtractedRecords);
            }
            const scannedCount = (lastReport.scannedPages || []).length;
            statusBanner.textContent = scannedCount > 0
              ? `Crawled ${scannedCount} page(s) from ${lastReport.inputUrl}.`
              : `Resolved Google Maps business listing for ${lastReport.inputUrl}.`;
            stats = await recordToolExecution(tool.id, `Collected ${lastReport.inputUrl}`);
            await refreshData();
            showToast(`${tool.name} completed.`);
            return;
          }

          const collected = [];
          const failed = [];
          for (let i = 0; i < limited.length; i++) {
            const targetUrl = limited[i];
            const pct = Math.max(5, Math.round((i / limited.length) * 100));
            collectorProgress.set(true, pct, `Inspecting ${i + 1} of ${limited.length}: ${targetUrl}`);
            statusBanner.textContent = `Inspecting ${i + 1} of ${limited.length}: ${targetUrl}...`;
            try {
              const resp = await sendBgMessage({
                action: 'CRAWL_BUSINESS_DETAILS',
                url: targetUrl,
                mode: 'collector',
                toolId: tool.id,
              });
              if (resp?.report) {
                collected.push(resp.report);
                lastReport = collected[0];
                lastBulkReports = [...collected];
              }
            } catch (errItem) {
              failed.push(`${targetUrl} (${errItem?.message || 'failed'})`);
            }
          }
          if (!collected.length) {
            throw new Error('Failed to collect business profiles for any provided URL.');
          }
          collectorProgress.stopTimed(100, `Collected ${collected.length} profile(s)`);
          renderCrawlReport(collected);
          if ((settings?.automation?.autoSaveResults || settings?.general?.autoSaveResults) && lastExtractedRecords.length) {
            await saveRecords(lastExtractedRecords);
          }
          statusBanner.textContent = failed.length
            ? `Bulk collected ${collected.length} of ${limited.length} profiles (${failed.length} skipped).`
            : `Bulk collected ${collected.length} business profiles.`;
          stats = await recordToolExecution(tool.id, `Bulk collected ${collected.length} of ${limited.length} URLs`);
          await refreshData();
          showToast(`Collected ${collected.length} business profile(s).`);
        });
      } catch (err) {
        collectorProgress.set(false);
        statusBanner.textContent = `Error: ${err.message}`;
        showToast(err.message);
      } finally {
        runBtn.disabled = false;
        setTimeout(() => collectorProgress.set(false), 1200);
      }
    });

    actionsRow.append(runBtn, csvBtn, txtBtn, copyExcelBtn, saveWorkspaceBtn);
    const basicHost = makeEl('div', '');
    basicHost.style.display = 'flex';
    basicHost.style.flexDirection = 'column';
    basicHost.style.gap = '12px';
    basicHost.append(clearTopRow, urlInp, actionsRow, collectorProgress.el, statusBanner, resultsSurface);

    const mountDualModeSwitcher = await loadDualModeSwitcher();
    await mountDualModeSwitcher({
      host: body,
      toolId: tool.id,
      basicContainer: basicHost,
      getSettings: () => settings,
      getInitialInput: () => urlInp.value.trim(),
      executeToolWithGuard,
      recordToolExecution: async (...args) => {
        stats = await recordToolExecution(...args);
        return stats;
      },
      saveRecords,
      refreshData,
      showToast,
      copyTextToClipboard,
      downloadFile,
    });
  } else {
    // Website Finder & Data Management Tools (Zero Raw JSON!)
    const isFinder = tool.id === 'business-website-finder';
    const isValidator = tool.id === 'data-validator';

    const clearTopRow = makeEl('div', '');
    clearTopRow.style.display = 'flex';
    clearTopRow.style.justifyContent = 'space-between';
    clearTopRow.style.alignItems = 'center';
    const topLbl = makeEl(
      'span',
      '',
      isFinder
        ? 'Unified Search Box: Business Names, Phone Numbers ((940) 452-2004, 13253201596), or Candidate URLs'
        : isValidator
        ? 'Bulk URL List to Validate or Workspace Audit'
        : 'Input Data'
    );
    topLbl.style.fontSize = '12px';
    topLbl.style.fontWeight = '700';
    const clearBtn = makeEl('button', 'biz-clear-top-btn', 'Clear');
    clearBtn.type = 'button';
    clearTopRow.append(topLbl, clearBtn);

    const ta = document.createElement('textarea');
    ta.className = 'textarea';
    if (isFinder) {
      ta.rows = 5;
      ta.placeholder = 'Enter one per line:\nEverich Locksmith (940) 452-2004\n13253201596\n13253150001\nAcme Roofing LLC\t512-555-0199\nhttps://example.com';
    } else if (tool.id === 'csv-importer' || tool.id === 'excel-data-cleaner') {
      ta.placeholder = 'Paste bulk CSV rows or select a CSV file below...';
    } else if (isValidator) {
      ta.placeholder = 'Paste Bulk URLs (one per line) to validate syntax, protocol, duplicates & tracking params...';
    } else if (tool.id === 'csv-exporter') {
      ta.style.display = 'none';
    } else {
      ta.placeholder = 'Enter bulk line-separated values to process with ' + tool.name + '...';
    }

    let validatorSourceMode = 'bulk';
    let validatorModeRow = null;
    if (isValidator) {
      validatorModeRow = makeEl('div', 'filter-pills-bar');
      const b1 = makeEl('button', 'filter-pill active-indigo', 'Bulk URL Validator');
      b1.type = 'button';
      const b2 = makeEl('button', 'filter-pill', `Audit Workspace (${records.length})`);
      b2.type = 'button';
      b1.addEventListener('click', () => {
        validatorSourceMode = 'bulk';
        b1.className = 'filter-pill active-indigo';
        b2.className = 'filter-pill';
        ta.style.display = 'block';
      });
      b2.addEventListener('click', () => {
        validatorSourceMode = 'workspace';
        b2.className = 'filter-pill active-teal';
        b1.className = 'filter-pill';
        ta.style.display = 'none';
      });
      validatorModeRow.append(b1, b2);
    }

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.csv,.txt';
    if (!['csv-importer', 'excel-data-cleaner'].includes(tool.id)) {
      fileInput.style.display = 'none';
    }

    // Extra Data Management Parity Controls
    const csvMapState = { title: '', url: '', sourceUrl: '', tags: '' };
    const csvMapWrap = makeEl('div', '');
    csvMapWrap.style.display = 'none';
    csvMapWrap.style.gridTemplateColumns = 'repeat(auto-fit, minmax(150px, 1fr))';
    csvMapWrap.style.gap = '8px';
    csvMapWrap.style.padding = '10px';
    csvMapWrap.style.borderRadius = '8px';
    csvMapWrap.style.border = '1px solid var(--border-color)';
    csvMapWrap.style.background = 'var(--bg-canvas)';

    const refreshCsvColumnMapping = () => {
      if (tool.id !== 'csv-importer') return;
      const parsed = parseCsvText(ta.value);
      csvMapWrap.innerHTML = '';
      if (!parsed.headers.length) {
        csvMapWrap.style.display = 'none';
        return;
      }
      csvMapWrap.style.display = 'grid';
      const pick = (terms) => parsed.headers.find((h) => terms.some((t) => h.toLowerCase().includes(t))) || '';
      if (!csvMapState.title || !parsed.headers.includes(csvMapState.title)) csvMapState.title = pick(['title', 'name', 'business', 'company']) || parsed.headers[0] || '';
      if (!csvMapState.url || !parsed.headers.includes(csvMapState.url)) csvMapState.url = pick(['url', 'website', 'link', 'domain']);
      if (!csvMapState.sourceUrl || !parsed.headers.includes(csvMapState.sourceUrl)) csvMapState.sourceUrl = pick(['source']);
      if (!csvMapState.tags || !parsed.headers.includes(csvMapState.tags)) csvMapState.tags = pick(['tag', 'category']);

      [['title', 'Title Column'], ['url', 'URL Column'], ['sourceUrl', 'Source URL Column'], ['tags', 'Tags Column']].forEach(([fk, fl]) => {
        const box = makeEl('div', '');
        const lb = makeEl('label', '', fl);
        lb.style.display = 'block';
        lb.style.fontSize = '11px';
        lb.style.fontWeight = '700';
        lb.style.marginBottom = '4px';
        const sel = document.createElement('select');
        sel.className = 'select';
        const noneOpt = document.createElement('option');
        noneOpt.value = '';
        noneOpt.textContent = '(None)';
        sel.appendChild(noneOpt);
        parsed.headers.forEach((h) => {
          const o = document.createElement('option');
          o.value = h;
          o.textContent = h;
          if (csvMapState[fk] === h) o.selected = true;
          sel.appendChild(o);
        });
        sel.addEventListener('change', () => {
          csvMapState[fk] = sel.value;
        });
        box.append(lb, sel);
        csvMapWrap.appendChild(box);
      });
    };

    if (tool.id === 'csv-importer') {
      ta.addEventListener('input', refreshCsvColumnMapping);
    }

    fileInput.addEventListener('change', async () => {
      const f = fileInput.files && fileInput.files[0];
      if (!f) return;
      ta.value = await f.text();
      refreshCsvColumnMapping();
    });

    // CSV Exporter format & column selector
    let csvExportFormat = settings?.exportFormatting?.defaultFormat === 'txt' ? 'txt' : 'csv';
    const csvExportCols = new Set(['id', 'title', 'url', 'sourceUrl', 'category', 'tags', 'verificationStatus', 'collectedAt']);
    const csvExporterControls = makeEl('div', '');
    if (tool.id === 'csv-exporter') {
      csvExporterControls.style.display = 'flex';
      csvExporterControls.style.flexDirection = 'column';
      csvExporterControls.style.gap = '8px';

      const fmtRow = makeEl('div', 'filter-pills-bar');
      fmtRow.appendChild(makeEl('span', '', 'Format:'));
      const fmtBtns = [];
      ['csv', 'txt'].forEach((fmt) => {
        const b = makeEl('button', fmt === csvExportFormat ? 'filter-pill active-indigo' : 'filter-pill', fmt.toUpperCase());
        b.type = 'button';
        b.addEventListener('click', () => {
          csvExportFormat = fmt;
          fmtBtns.forEach(({ f, el }) => {
            el.className = f === csvExportFormat ? 'filter-pill active-indigo' : 'filter-pill';
          });
          if (rawGroup4Data) applyGroup4Filter();
        });
        fmtBtns.push({ f: fmt, el: b });
        fmtRow.appendChild(b);
      });

      const colWrap = makeEl('div', '');
      colWrap.style.display = 'flex';
      colWrap.style.flexWrap = 'wrap';
      colWrap.style.gap = '10px';
      ['id', 'title', 'url', 'sourceUrl', 'category', 'tags', 'verificationStatus', 'collectedAt'].forEach((col) => {
        const lblC = makeEl('label', '');
        lblC.style.display = 'inline-flex';
        lblC.style.alignItems = 'center';
        lblC.style.gap = '5px';
        lblC.style.fontSize = '12px';
        lblC.style.cursor = 'pointer';
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = csvExportCols.has(col);
        cb.addEventListener('change', () => {
          if (cb.checked) csvExportCols.add(col);
          else csvExportCols.delete(col);
          if (rawGroup4Data) applyGroup4Filter();
        });
        lblC.append(cb, makeEl('span', '', col));
        colWrap.appendChild(lblC);
      });

      csvExporterControls.append(fmtRow, colWrap);
    }

    // Excel Data Cleaner options
    const cleanOptsState = { removeBlanks: true, trimWhitespace: true, standardizeCase: 'none', dedupeByKey: '' };
    const cleanOptsWrap = makeEl('div', '');
    if (tool.id === 'excel-data-cleaner') {
      cleanOptsWrap.style.display = 'flex';
      cleanOptsWrap.style.flexWrap = 'wrap';
      cleanOptsWrap.style.gap = '10px';
      cleanOptsWrap.style.alignItems = 'center';

      const makeCheck = (key, text) => {
        const l = makeEl('label', '');
        l.style.display = 'inline-flex';
        l.style.alignItems = 'center';
        l.style.gap = '5px';
        l.style.fontSize = '12px';
        const c = document.createElement('input');
        c.type = 'checkbox';
        c.checked = cleanOptsState[key];
        c.addEventListener('change', () => {
          cleanOptsState[key] = c.checked;
        });
        l.append(c, makeEl('span', '', text));
        return l;
      };

      const caseSel = document.createElement('select');
      caseSel.className = 'select';
      caseSel.style.width = '165px';
      [['none', 'Keep Original Case'], ['title', 'Title Case Text'], ['lower', 'Lowercase Text']].forEach(([v, t]) => {
        const o = document.createElement('option');
        o.value = v;
        o.textContent = t;
        caseSel.appendChild(o);
      });
      caseSel.addEventListener('change', () => {
        cleanOptsState.standardizeCase = caseSel.value;
      });

      const dedupeInp = document.createElement('input');
      dedupeInp.className = 'input';
      dedupeInp.style.width = '200px';
      dedupeInp.placeholder = 'Dedupe column (e.g. Website)';
      dedupeInp.addEventListener('input', () => {
        cleanOptsState.dedupeByKey = dedupeInp.value.trim();
      });

      cleanOptsWrap.append(
        makeCheck('removeBlanks', 'Remove Blank Rows'),
        makeCheck('trimWhitespace', 'Trim Whitespace'),
        caseSel,
        dedupeInp
      );
    }

    // Data Formatter options
    const fmtState = { type: 'phone', rule: 'standard' };
    const formatterOptsWrap = makeEl('div', '');
    if (tool.id === 'data-formatter') {
      formatterOptsWrap.style.display = 'flex';
      formatterOptsWrap.style.flexWrap = 'wrap';
      formatterOptsWrap.style.gap = '8px';
      formatterOptsWrap.style.alignItems = 'center';

      const typeSel = document.createElement('select');
      typeSel.className = 'select';
      typeSel.style.width = '180px';
      [['phone', 'Phone Numbers'], ['url', 'URLs'], ['business', 'Business Names'], ['address', 'Street Addresses']].forEach(([v, t]) => {
        const o = document.createElement('option');
        o.value = v;
        o.textContent = t;
        typeSel.appendChild(o);
      });

      const ruleSel = document.createElement('select');
      ruleSel.className = 'select';
      ruleSel.style.width = '175px';
      [['standard', '(XXX) XXX-XXXX'], ['e164', 'E.164 (+1...)'], ['digits-only', 'Digits Only']].forEach(([v, t]) => {
        const o = document.createElement('option');
        o.value = v;
        o.textContent = t;
        ruleSel.appendChild(o);
      });

      typeSel.addEventListener('change', () => {
        fmtState.type = typeSel.value;
        ruleSel.style.display = fmtState.type === 'phone' ? '' : 'none';
      });
      ruleSel.addEventListener('change', () => {
        fmtState.rule = ruleSel.value;
      });

      const loadSampleBtn = makeEl('button', 'btn', 'Load Sample');
      loadSampleBtn.type = 'button';
      loadSampleBtn.addEventListener('click', () => {
        ta.value =
          fmtState.type === 'phone'
            ? '415-555-0192\n(212) 555 0144\n650.555.0188'
            : fmtState.type === 'business'
            ? 'acme technologies llc\nnorthwind holdings inc'
            : fmtState.type === 'address'
            ? '1200 market st\n450 park ave'
            : 'https://Example.com/path/?utm_source=x\niana.org/';
      });

      formatterOptsWrap.append(typeSel, ruleSel, loadSampleBtn);
    }

    const filterRow4 = document.createElement('div');
    filterRow4.className = 'ext-extra-filter-bar';
    filterRow4.style.display = 'flex';
    filterRow4.style.gap = '8px';
    filterRow4.style.flexWrap = 'wrap';

    const filterSelect4 = document.createElement('select');
    filterSelect4.className = 'select';
    filterSelect4.style.width = '195px';

    if (isFinder) {
      filterSelect4.style.display = 'none';
      [['all', 'All Results'], ['reachable', 'Found Websites'], ['verified', 'Verified Match'], ['unreachable', 'Failed / Not Found']].forEach(([v, l]) => {
        const o = document.createElement('option');
        o.value = v;
        o.textContent = l;
        filterSelect4.appendChild(o);
      });
    } else if (isValidator) {
      filterSelect4.style.display = 'none';
      [['all', 'All Rows'], ['flagged', 'Flagged Only'], ['valid', 'Valid Only']].forEach(([v, l]) => {
        const o = document.createElement('option');
        o.value = v;
        o.textContent = l;
        filterSelect4.appendChild(o);
      });
    } else if (tool.id === 'csv-exporter') {
      [['all', 'Filter: All Categories'], ['Link Research', 'Link Research'], ['Website Research', 'Website Research'], ['Business Research', 'Business Research'], ['Data Management', 'Data Management']].forEach(([v, l]) => {
        const o = document.createElement('option');
        o.value = v;
        o.textContent = l;
        filterSelect4.appendChild(o);
      });
    }

    const filterSearch4 = document.createElement('input');
    filterSearch4.className = 'input';
    filterSearch4.style.flex = '1';
    filterSearch4.style.minWidth = '180px';
    filterSearch4.placeholder = 'Filter results...';

    const filterClearBtn4 = document.createElement('button');
    filterClearBtn4.className = 'btn';
    filterClearBtn4.type = 'button';
    filterClearBtn4.textContent = 'Clear Filter';

    if (isFinder) {
      filterSearch4.style.display = 'none';
      filterRow4.style.display = 'none';
    } else if (['data-validator', 'csv-exporter'].includes(tool.id)) {
      filterRow4.append(filterSelect4, filterSearch4, filterClearBtn4);
    } else {
      filterRow4.append(filterSearch4, filterClearBtn4);
    }

    const isExtFinderFound = (r) => {
      if (!r || !r.url) return false;
      const conf = String(r.confidence || '').toLowerCase();
      return (
        Boolean(r.reachable) ||
        (r.status >= 200 && r.status < 400) ||
        conf.includes('verified') ||
        conf.includes('strong') ||
        conf.includes('partial') ||
        conf.includes('reachable')
      );
    };

    let rawGroup4Data = null;
    let latestGroup4Csv = null;
    let finderRetryFailedBtn = null;

    let finderFilterPillsBar = null;
    let latestFinderFilteredUrls = [];
    const syncFinderFilterPills = () => {
      if (!finderFilterPillsBar) return;
      finderFilterPillsBar.innerHTML = '';
      const rows = Array.isArray(rawGroup4Data) ? rawGroup4Data : [];
      const foundCount = rows.filter(isExtFinderFound).length;
      const verifiedCount = rows.filter((r) => {
        const c = String(r.confidence || '').toLowerCase();
        return Boolean(r.url) && (c.includes('verified') || c.includes('strong'));
      }).length;
      const failedCount = rows.filter((r) => !isExtFinderFound(r)).length;
      const mode = filterSelect4.value || 'all';
      [
        ['all', `All Results (${rows.length})`, 'active-indigo'],
        ['reachable', `Found Websites (${foundCount})`, 'active-emerald'],
        ['verified', `Verified Match (${verifiedCount})`, 'active-teal'],
        ['unreachable', `Failed / Not Found (${failedCount})`, 'active-rose'],
      ].forEach(([v, lblV, clsV]) => {
        const pb = makeEl('button', mode === v ? `filter-pill ${clsV}` : 'filter-pill', lblV);
        pb.type = 'button';
        pb.addEventListener('click', () => {
          filterSelect4.value = v;
          applyGroup4Filter();
        });
        finderFilterPillsBar.appendChild(pb);
      });

      const copyBtnLabel =
        mode === 'all'
          ? `Copy Filtered URLs (${latestFinderFilteredUrls.length} Excel Rows)`
          : `Copy Filtered URLs (${latestFinderFilteredUrls.filter(Boolean).length})`;
      const copyFilteredFinderBtn = makeEl('button', 'btn btn-teal', copyBtnLabel);
      copyFilteredFinderBtn.type = 'button';
      copyFilteredFinderBtn.addEventListener('click', async () => {
        if (!latestFinderFilteredUrls.length) return showToast('No website rows in the active filter to copy.');
        await copyTextToClipboard(latestFinderFilteredUrls.join('\n'));
        const nonEmpty = latestFinderFilteredUrls.filter(Boolean).length;
        const blanks = latestFinderFilteredUrls.length - nonEmpty;
        showToast(
          mode === 'all' && blanks > 0
            ? `Copied ${latestFinderFilteredUrls.length} Excel-aligned row(s) (${nonEmpty} URL(s), ${blanks} blank cell(s)).`
            : `Copied ${nonEmpty} filtered website URL(s).`
        );
      });
      finderFilterPillsBar.appendChild(copyFilteredFinderBtn);

      if (mode !== 'all') {
        const resetPill = makeEl('button', 'btn', 'Reset Filter');
        resetPill.type = 'button';
        resetPill.addEventListener('click', () => {
          filterSelect4.value = 'all';
          applyGroup4Filter();
        });
        finderFilterPillsBar.appendChild(resetPill);
      }
    };
    if (isFinder) {
      finderFilterPillsBar = makeEl('div', 'filter-pills-bar ext-extra-filter-bar');
      syncFinderFilterPills();
    }

    // Validator quick filter pills (All / Flagged Only / Valid Only) + Copy Filtered URLs
    let validatorFilterPillsBar = null;
    let latestValidatorFilteredUrls = [];
    const syncValidatorFilterPills = () => {
      if (!validatorFilterPillsBar) return;
      validatorFilterPillsBar.innerHTML = '';
      const items = Array.isArray(rawGroup4Data) ? rawGroup4Data : [];
      const validCnt = items.filter((r) => r.valid !== false && !(r.issues && r.issues.length)).length;
      const flaggedCnt = items.length - validCnt;
      const mode = filterSelect4.value || 'all';
      [
        ['all', `All (${items.length})`, 'active-indigo'],
        ['flagged', `Flagged Only (${flaggedCnt})`, 'active-rose'],
        ['valid', `Valid Only (${validCnt})`, 'active-emerald'],
      ].forEach(([v, lblV, clsV]) => {
        const pb = makeEl('button', mode === v ? `filter-pill ${clsV}` : 'filter-pill', lblV);
        pb.type = 'button';
        pb.addEventListener('click', () => {
          filterSelect4.value = v;
          applyGroup4Filter();
        });
        validatorFilterPillsBar.appendChild(pb);
      });
      const copyValFilteredBtn = makeEl('button', 'btn btn-teal', `Copy Filtered URLs (${latestValidatorFilteredUrls.length})`);
      copyValFilteredBtn.type = 'button';
      copyValFilteredBtn.addEventListener('click', async () => {
        if (!latestValidatorFilteredUrls.length) return showToast('No filtered URLs to copy.');
        await copyTextToClipboard(latestValidatorFilteredUrls.join('\n'));
        showToast(`Copied ${latestValidatorFilteredUrls.length} filtered URL(s).`);
      });
      validatorFilterPillsBar.appendChild(copyValFilteredBtn);
    };
    if (isValidator) {
      validatorFilterPillsBar = makeEl('div', 'filter-pills-bar ext-extra-filter-bar');
      syncValidatorFilterPills();
    }

    const syncFinderRetryButton = () => {
      if (!finderRetryFailedBtn) return;
      const rows = Array.isArray(rawGroup4Data) ? rawGroup4Data : [];
      const failedCount = rows.filter((r) => !isExtFinderFound(r)).length;
      finderRetryFailedBtn.textContent = `Retry Failed (Auto-Strip +1) (${failedCount})`;
      finderRetryFailedBtn.style.display = failedCount > 0 ? '' : 'none';
      finderRetryFailedBtn.disabled = failedCount === 0;
    };

    const applyGroup4Filter = () => {
      resultsSurface.innerHTML = '';
      latestGroup4Csv = null;
      latestFinderFilteredUrls = [];
      latestValidatorFilteredUrls = [];
      if (!rawGroup4Data) {
        if (isFinder) {
          syncFinderFilterPills();
          syncFinderRetryButton();
        }
        if (isValidator) syncValidatorFilterPills();
        return;
      }
      const mode = filterSelect4.value || 'all';
      const fq = isFinder ? '' : filterSearch4.value.trim().toLowerCase();

      if (isFinder) {
        const filtered = rawGroup4Data.filter((r) => {
          const confLower = String(r.confidence || '').toLowerCase();
          if (mode === 'verified' && (!r.url || (!confLower.includes('verified') && !confLower.includes('strong')))) return false;
          if (mode === 'reachable' && !isExtFinderFound(r)) return false;
          if (mode === 'unreachable' && isExtFinderFound(r)) return false;
          return true;
        });
        latestFinderFilteredUrls =
          mode === 'all'
            ? filtered.map((r) => (isExtFinderFound(r) ? r.url : ''))
            : filtered.map((r) => r.url).filter(Boolean);
        syncFinderFilterPills();
        syncFinderRetryButton();

        lastExtractedRecords = filtered
          .filter((r) => isExtFinderFound(r) && r.url)
          .map((r) => ({
            title: r.businessName || r.title || r.url,
            url: r.url,
            sourceUrl: r.url,
            category: 'Business Research',
            verificationStatus: r.reachable ? 'verified' : 'unverified',
            toolId: tool.id,
          }));
        const stripPlusPhoneFinder = settings?.featureToggles?.stripPlusFromPhoneCopy !== false;
        const finderHeaders = ['#', 'Input Query', 'Business Name', 'Website URL', 'Page Title', 'Confidence', 'Matched Phone', 'Matched Address', 'Source'];
        const finderRows = filtered.map((r, idx) => [
          String((r.rowIndex ?? idx) + 1),
          r.rawInput || [r.queryBusinessName, r.queryPhone].filter(Boolean).join(' · ') || r.businessName || '',
          r.businessName || '',
          isExtFinderFound(r) ? r.url : '',
          r.title || '',
          r.confidence || '',
          r.matchedPhone ? (stripPlusPhoneFinder ? stripPlusPhone(r.matchedPhone) : r.matchedPhone) : '',
          r.matchedAddress || '',
          r.source || '',
        ]);
        latestGroup4Csv = {
          filename: 'business-websites.csv',
          content: buildCsvString(finderHeaders, finderRows),
        };
        lastExcelCopyText = toExcelTsv(finderHeaders, finderRows);
        lastRawCopyText =
          mode === 'all'
            ? filtered.map((r) => `${r.rawInput || r.businessName || 'Candidate'}\t${isExtFinderFound(r) ? r.url : ''}`).join('\n')
            : filtered.filter((r) => r.url).map((r) => `${r.businessName || 'Candidate'}\t${r.url}`).join('\n');
        const finderTable = buildTable(
          ['#', 'Business Name', 'Official Website', 'Matched Phone', 'Status', 'Confidence', 'Source', 'Action'],
          filtered.map((r, idx) => {
            const nameWrap = makeEl('div', '');
            const nameTitle = makeEl('div', '', r.businessName || '—');
            nameTitle.style.fontWeight = '600';
            nameWrap.appendChild(nameTitle);
            if (r.title || r.matchedAddress) {
              const sub = makeEl('div', '', [r.title, r.matchedAddress].filter(Boolean).join(' · '));
              sub.style.fontSize = '11px';
              sub.style.color = 'var(--text-muted)';
              sub.style.marginTop = '2px';
              sub.style.maxWidth = '240px';
              sub.style.whiteSpace = 'normal';
              nameWrap.appendChild(sub);
            }
            if (r.mapsUrl || r.bbbUrl) {
              const badgeLinks = makeEl('div', '');
              badgeLinks.style.display = 'flex';
              badgeLinks.style.gap = '6px';
              badgeLinks.style.marginTop = '4px';
              badgeLinks.style.flexWrap = 'wrap';
              if (r.mapsUrl) {
                const ma = makeEl('a', 'badge-pill status-pill-ok', 'Maps Listing');
                ma.href = r.mapsUrl;
                ma.target = '_blank';
                ma.rel = 'noopener noreferrer';
                ma.style.textDecoration = 'none';
                ma.style.fontSize = '10px';
                badgeLinks.appendChild(ma);
              }
              if (r.bbbUrl) {
                const ba = makeEl('a', 'badge-pill status-pill-warn', 'BBB Profile');
                ba.href = r.bbbUrl;
                ba.target = '_blank';
                ba.rel = 'noopener noreferrer';
                ba.style.textDecoration = 'none';
                ba.style.fontSize = '10px';
                badgeLinks.appendChild(ba);
              }
              nameWrap.appendChild(badgeLinks);
            }

            let urlCell;
            if (r.url) {
              urlCell = makeEl('a', '', r.url);
              urlCell.href = r.url;
              urlCell.target = '_blank';
              urlCell.rel = 'noopener noreferrer';
              urlCell.style.color = '#2563eb';
              urlCell.style.fontWeight = '600';
              urlCell.style.fontFamily = 'ui-monospace, SFMono-Regular, Menlo, monospace';
              urlCell.style.wordBreak = 'break-all';
              urlCell.style.textDecoration = 'none';
            } else {
              urlCell = makeEl('span', '', r.mapsUrl ? 'No website listed (Maps Verified)' : 'No website found');
              urlCell.style.color = 'var(--text-muted)';
            }

            let actionCell;
            if (r.url || r.mapsUrl) {
              const copyTarget = r.url || r.mapsUrl;
              const copyBtn = makeEl('button', 'btn', r.url ? 'Copy' : 'Copy Maps');
              copyBtn.type = 'button';
              copyBtn.style.padding = '4px 10px';
              copyBtn.style.fontSize = '11px';
              copyBtn.style.whiteSpace = 'nowrap';
              copyBtn.addEventListener('click', async () => {
                await copyTextToClipboard(copyTarget);
                copyBtn.textContent = 'Copied!';
                showToast(`Copied URL: ${copyTarget}`);
                setTimeout(() => {
                  copyBtn.textContent = r.url ? 'Copy' : 'Copy Maps';
                }, 1500);
              });
              actionCell = copyBtn;
            } else {
              actionCell = makeEl('span', '', '—');
            }

            const foundFlag = isExtFinderFound(r);
            return [
              String((r.rowIndex ?? idx) + 1),
              nameWrap,
              urlCell,
              r.matchedPhone || '—',
              makeEl('span', `badge-pill ${foundFlag ? 'status-pill-ok' : r.mapsUrl ? 'status-pill-warn' : 'status-pill-err'}`, foundFlag ? 'Found' : r.mapsUrl ? 'Maps Only' : 'Failed'),
              r.confidence || '—',
              r.error || r.source || '—',
              actionCell,
            ];
          })
        );
        finderTable.style.maxHeight = '460px';
        resultsSurface.appendChild(finderTable);
      } else if (tool.id === 'csv-exporter') {
        const activeCols = Array.from(csvExportCols);
        const colsToUse = activeCols.length ? activeCols : ['title', 'url', 'category'];
        const filtered = rawGroup4Data.filter((r) => {
          if (mode !== 'all' && r.category !== mode) return false;
          if (fq) return `${r.title} ${r.url} ${r.sourceUrl} ${r.category}`.toLowerCase().includes(fq);
          return true;
        });
        const csv = exportRowsToCsv(filtered, colsToUse);
        const txt = filtered.map((r) => colsToUse.map((c) => (c === 'tags' ? (r.tags || []).join('; ') : String(r[c] ?? ''))).join('\t')).join('\n');
        latestGroup4Csv = {
          filename: `advance-toolkit-export.${csvExportFormat}`,
          content: csvExportFormat === 'csv' ? csv : txt,
        };
        lastExcelCopyText = toExcelTsv(
          colsToUse,
          filtered.map((r) => colsToUse.map((c) => (c === 'tags' ? (r.tags || []).join('; ') : String(r[c] ?? ''))))
        );
        lastRawCopyText = csvExportFormat === 'csv' ? csv : txt;
        resultsSurface.appendChild(
          buildTable(
            colsToUse,
            filtered.map((r) => colsToUse.map((c) => (c === 'tags' ? (r.tags || []).join('; ') : String(r[c] ?? ''))))
          )
        );
      } else if (isValidator) {
        const items = Array.isArray(rawGroup4Data) ? rawGroup4Data : (rawGroup4Data.items || []);
        const filtered = items.filter((r) => {
          const isValid = r.valid !== false && !(r.issues && r.issues.length);
          if (mode === 'flagged' && isValid) return false;
          if (mode === 'valid' && !isValid) return false;
          if (fq) return `${r.title || r.input || ''} ${r.normalized || ''} ${(r.issues || []).join(' ')}`.toLowerCase().includes(fq);
          return true;
        });
        latestValidatorFilteredUrls = filtered.map((r) => r.normalized || r.input || '').filter(Boolean);
        syncValidatorFilterPills();
        const vRows = filtered.map((r) => [
          r.title || r.input || '',
          r.normalized || '',
          (r.valid !== false && !(r.issues || []).length) ? 'Valid' : 'Flagged',
          (r.issues || []).join(' | ') || 'OK',
        ]);
        latestGroup4Csv = {
          filename: 'data-validation-report.csv',
          content: buildCsvString(['Input / Record', 'Normalized URL', 'Valid', 'Issues'], vRows),
        };
        lastExcelCopyText = toExcelTsv(['Input / Record', 'Normalized URL', 'Valid', 'Issues'], vRows);
        lastRawCopyText = lastExcelCopyText;
        resultsSurface.appendChild(
          buildTable(
            ['Status', 'Input / Title', 'Normalized', 'Validation Issues'],
            filtered.map((r) => {
              const ok = r.valid !== false && !(r.issues && r.issues.length);
              return [
                makeEl('span', `badge-pill ${ok ? 'status-pill-ok' : 'status-pill-err'}`, ok ? 'Valid' : 'Flagged'),
                r.title || r.input || '',
                r.normalized || '—',
                (r.issues || []).join(' · ') || 'No issues',
              ];
            })
          )
        );
      } else if (tool.id === 'excel-data-cleaner' || tool.id === 'csv-importer') {
        const filteredRows = (rawGroup4Data.cleanedRows || []).filter((row) =>
          !fq || Object.values(row).join(' ').toLowerCase().includes(fq)
        );
        lastExtractedRecords = filteredRows.map((row, idx) => {
          if (tool.id === 'csv-importer') {
            return {
              title: (csvMapState.title && row[csvMapState.title]) || row.title || row.name || Object.values(row)[0] || `Row ${idx + 1}`,
              url: (csvMapState.url && row[csvMapState.url]) || row.url || row.website || '',
              sourceUrl: (csvMapState.sourceUrl && row[csvMapState.sourceUrl]) || row.sourceUrl || 'csv-import',
              category: 'Data Management',
              tags: (csvMapState.tags && row[csvMapState.tags]) ? String(row[csvMapState.tags]).split(/[;,]/).map((s) => s.trim()).filter(Boolean) : ['csv-import'],
              verificationStatus: 'imported',
              toolId: tool.id,
              details: row,
            };
          }
          return {
            title: row.title || row.name || row.Business || Object.values(row)[0] || `Row ${idx + 1}`,
            url: row.url || row.website || '',
            sourceUrl: row.sourceUrl || 'excel-data-cleaner',
            category: 'Data Management',
            verificationStatus: 'cleaned',
            toolId: tool.id,
            details: row,
          };
        });
        const colKeys = filteredRows.length ? Object.keys(filteredRows[0]) : [];
        if (colKeys.length) {
          const tableRows = filteredRows.map((row) => colKeys.map((k) => String(row[k] ?? '')));
          latestGroup4Csv = {
            filename: `${tool.id}.csv`,
            content: buildCsvString(colKeys, tableRows),
          };
          lastExcelCopyText = toExcelTsv(colKeys, tableRows);
          lastRawCopyText = lastExcelCopyText;
          resultsSurface.appendChild(buildTable(colKeys, tableRows));
        } else {
          lastExcelCopyText = '';
          lastRawCopyText = '';
          resultsSurface.appendChild(makeEl('div', 'ext-result-card', 'No spreadsheet rows found.'));
        }
      } else if (tool.id === 'data-formatter') {
        const filtered = rawGroup4Data.filter((f) =>
          !fq || `${f.original} ${f.formatted}`.toLowerCase().includes(fq)
        );
        lastExtractedRecords = filtered.map((f) => ({
          title: f.formatted || f.original,
          url: fmtState.type === 'url' && /^https?:\/\//i.test(f.formatted) ? f.formatted : '',
          sourceUrl: 'data-formatter',
          category: 'Data Management',
          verificationStatus: 'formatted',
          toolId: tool.id,
          details: f,
        }));
        const fmtRows = filtered.map((f) => [f.original, f.formatted]);
        latestGroup4Csv = {
          filename: 'formatted-data.csv',
          content: buildCsvString(['Original', `Formatted (${fmtState.type})`], fmtRows),
        };
        lastExcelCopyText = toExcelTsv(['Original', `Formatted (${fmtState.type})`], fmtRows);
        lastRawCopyText = filtered.map((f) => f.formatted).join('\n');
        resultsSurface.appendChild(buildTable(['Original Input', `Formatted (${fmtState.type})`], fmtRows));
      }
    };

    filterSelect4.addEventListener('change', () => {
      applyGroup4Filter();
    });
    filterSearch4.addEventListener('input', applyGroup4Filter);
    filterClearBtn4.addEventListener('click', () => {
      if (filterSelect4.options.length) filterSelect4.value = 'all';
      filterSearch4.value = '';
      applyGroup4Filter();
    });

    const g4Progress = createExtProgressBar();
    clearBtn.addEventListener('click', () => {
      ta.value = '';
      if (filterSelect4.options.length) filterSelect4.value = 'all';
      filterSearch4.value = '';
      refreshCsvColumnMapping();
      rawGroup4Data = null;
      latestGroup4Csv = null;
      latestFinderFilteredUrls = [];
      latestValidatorFilteredUrls = [];
      syncFinderFilterPills();
      syncValidatorFilterPills();
      syncFinderRetryButton();
      resultsSurface.innerHTML = '';
      lastExtractedRecords = [];
      lastRawCopyText = '';
      lastExcelCopyText = '';
      g4Progress.set(false);
      statusBanner.textContent = 'Cleared.';
    });

    const runBtn = document.createElement('button');
    runBtn.className = 'btn btn-primary';
    runBtn.type = 'button';
    runBtn.textContent = tool.id === 'csv-exporter' ? 'Preview Export' : (isFinder ? 'Find Official Websites' : `Run ${tool.name}`);
    runBtn.addEventListener('click', async () => {
      try {
        await executeToolWithGuard(tool.id, async () => {
          if (tool.id === 'csv-exporter') {
            rawGroup4Data = records;
            applyGroup4Filter();
            statusBanner.textContent = `Prepared ${records.length} workspace record(s) for ${csvExportFormat.toUpperCase()} export.`;
          } else if (isValidator) {
            if (validatorSourceMode === 'bulk') {
              if (!ta.value.trim()) throw new Error('Paste at least one URL to validate.');
              const rep = validateUrlList(ta.value);
              rawGroup4Data = rep.items;
              statusBanner.textContent = `Validated ${rep.total} URL(s): ${rep.validCount} valid, ${rep.flaggedCount} flagged, ${rep.duplicateCount} duplicate(s).`;
            } else {
              rawGroup4Data = records.map((r) => ({ id: r.id, title: r.title, normalized: r.url || '', ...validateWorkspaceRecord(r) }));
              statusBanner.textContent = `Audited ${rawGroup4Data.length} workspace record(s).`;
            }
            applyGroup4Filter();
          } else if (tool.id === 'excel-data-cleaner' || tool.id === 'csv-importer') {
            const parsed = parseCsvText(ta.value);
            if (!parsed.rows.length) throw new Error('Upload a CSV file or paste CSV rows first.');
            if (tool.id === 'csv-importer') refreshCsvColumnMapping();
            rawGroup4Data = cleanSpreadsheetRows(parsed.rows, cleanOptsState);
            applyGroup4Filter();
            statusBanner.textContent = `Processed ${(rawGroup4Data.cleanedRows || []).length} row(s) (${rawGroup4Data.removedBlanks || 0} blanks, ${rawGroup4Data.removedDuplicates || 0} duplicates removed).`;
          } else if (tool.id === 'data-formatter') {
            const lines = ta.value.split(/\r?\n/).filter(Boolean);
            if (!lines.length) throw new Error('Enter at least one line to format.');
            rawGroup4Data = lines.map((l) => {
              const outVal = formatDataValue(l, fmtState.type, fmtState.rule);
              return {
                original: l,
                formatted: fmtState.type === 'phone' && fmtState.rule !== 'e164'
                  ? (normalizePhonesForCopy([outVal]).join(' | ') || outVal)
                  : outVal,
              };
            });
            applyGroup4Filter();
            statusBanner.textContent = `Formatted ${rawGroup4Data.length} value(s) as ${fmtState.type}.`;
          } else if (isFinder) {
            const rawLines = ta.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
            if (!rawLines.length) {
              throw new Error('Enter at least one business name, phone number, or URL in the search box.');
            }

            const pickBestExtFinderResult = (list, parsed, rawLine, rowIdx) => {
              const best =
                list.find((item) => isExtFinderFound(item)) ||
                list.find((item) => Boolean(item.url)) ||
                list[0];
              return {
                ...best,
                rowIndex: rowIdx,
                rawInput: rawLine,
                queryBusinessName: parsed.businessName || best.queryBusinessName || '',
                queryPhone: parsed.phone || best.queryPhone || '',
              };
            };

            const runExtFinderTask = async (businessName, phone, inlineCandidates, deepRetry, fallbackLabel, rawLine, rowIdx) => {
              try {
                const res = await sendBgMessage({
                  action: 'FIND_BUSINESS_WEBSITES',
                  businessName,
                  phone,
                  candidates: inlineCandidates,
                  deepRetry,
                  toolId: tool.id,
                });
                if (Array.isArray(res.results) && res.results.length > 0) {
                  return pickBestExtFinderResult(res.results, { businessName, phone, inlineCandidates }, rawLine, rowIdx);
                }
                return {
                  rowIndex: rowIdx,
                  rawInput: rawLine,
                  businessName: fallbackLabel,
                  queryBusinessName: businessName,
                  queryPhone: phone,
                  url: '',
                  reachable: false,
                  status: 0,
                  confidence: 'Not Found',
                  error: 'No results returned',
                };
              } catch (e) {
                return {
                  rowIndex: rowIdx,
                  rawInput: rawLine,
                  businessName: fallbackLabel,
                  queryBusinessName: businessName,
                  queryPhone: phone,
                  url: '',
                  reachable: false,
                  status: 0,
                  confidence: 'Not Found',
                  error: e.message,
                };
              }
            };

            const { parseWebsiteFinderInputLine, stripCountryCodeForRetry } = await lazyImport('../tools/advanced-crawlers.js');
            const tasks = rawLines.map((rl) => parseWebsiteFinderInputLine(rl, ''));
            const resultsByIndex = new Array(tasks.length);
            let completedCount = 0;
            let nextIdx = 0;
            const concurrency = Math.min(getEffectiveConcurrency(settings, tool.id), tasks.length);
            g4Progress.set(true, 0, `Pass 1/2: Deep-searching 0/${tasks.length}...`);

            const pass1Worker = async () => {
              while (nextIdx < tasks.length) {
                const idx = nextIdx++;
                const parsed = tasks[idx];
                const displayLabel = [parsed.businessName, parsed.phone].filter(Boolean).join(' · ') || rawLines[idx];
                resultsByIndex[idx] = await runExtFinderTask(
                  parsed.businessName,
                  parsed.phone,
                  parsed.inlineCandidates,
                  false,
                  displayLabel,
                  rawLines[idx],
                  idx
                );
                completedCount++;
                g4Progress.set(true, Math.round((completedCount / tasks.length) * 70), `Pass 1/2: ${completedCount}/${tasks.length}`);
                statusBanner.textContent = `Pass 1/2: Deep-searching ${completedCount} / ${tasks.length} (${displayLabel})...`;
              }
            };

            statusBanner.textContent = `Pass 1/2: Deep-searching Google Maps, BBB & directories for ${tasks.length} entry(s)...`;
            await Promise.all(Array.from({ length: concurrency }, () => pass1Worker()));

            rawGroup4Data = [...resultsByIndex];
            filterSelect4.value = 'all';
            applyGroup4Filter();

            // Automatic 2nd pass in-place within the SAME search run for any failed/missed entries
            const failedIndices = [];
            resultsByIndex.forEach((row, idx) => {
              if (!isExtFinderFound(row)) failedIndices.push(idx);
            });

            if (failedIndices.length > 0) {
              let retryCursor = 0;
              let retryDone = 0;
              const pass2Concurrency = Math.min(getEffectiveConcurrency(settings, tool.id), failedIndices.length);

              const pass2Worker = async () => {
                while (retryCursor < failedIndices.length) {
                  const rowIdx = failedIndices[retryCursor++];
                  const orig = resultsByIndex[rowIdx];
                  const parsed = tasks[rowIdx];
                  const rawPh = parsed.phone || orig.queryPhone || orig.matchedPhone || '';
                  const strippedPhone = stripCountryCodeForRetry(rawPh) || rawPh;
                  const resolvedEntityBiz =
                    orig.businessName &&
                    !/^[\d\s()+.-]+$/.test(orig.businessName) &&
                    !orig.businessName.includes('·')
                      ? orig.businessName
                      : '';
                  const retryBiz = parsed.businessName || resolvedEntityBiz;
                  const label = [retryBiz, strippedPhone].filter(Boolean).join(' · ') || rawLines[rowIdx];

                  const retried = await runExtFinderTask(
                    retryBiz,
                    strippedPhone,
                    parsed.inlineCandidates,
                    true,
                    label,
                    rawLines[rowIdx],
                    rowIdx
                  );
                  if (isExtFinderFound(retried) || (!orig.url && Boolean(retried.url)) || (!orig.mapsUrl && Boolean(retried.mapsUrl))) {
                    resultsByIndex[rowIdx] = {
                      ...retried,
                      rowIndex: rowIdx,
                      rawInput: rawLines[rowIdx],
                      queryBusinessName: parsed.businessName || orig.queryBusinessName || '',
                      queryPhone: parsed.phone || orig.queryPhone || '',
                    };
                  }
                  retryDone++;
                  g4Progress.set(true, 70 + Math.round((retryDone / failedIndices.length) * 30), `Pass 2/2: ${retryDone}/${failedIndices.length}`);
                  statusBanner.textContent = `Pass 2/2: Auto-retrying missed ${retryDone} / ${failedIndices.length} in-place (${label})...`;
                }
              };

              statusBanner.textContent = `Pass 2/2: Auto-retrying ${failedIndices.length} missed/failed entry(s) in-place...`;
              await Promise.all(Array.from({ length: pass2Concurrency }, () => pass2Worker()));
              rawGroup4Data = [...resultsByIndex];
              applyGroup4Filter();
            }

            const finalOut = [...resultsByIndex];
            const foundTotal = finalOut.filter((r) => isExtFinderFound(r)).length;
            g4Progress.set(true, 100, `Completed (${foundTotal}/${finalOut.length} found)`);
            statusBanner.textContent = `Completed ${finalOut.length} exact row(s): ${foundTotal} official website(s) found (${finalOut.length - foundTotal} missed).`;
          }
          if ((settings?.automation?.autoSaveResults || settings?.general?.autoSaveResults) && lastExtractedRecords.length) {
            await saveRecords(lastExtractedRecords.slice(0, 100));
          }
          stats = await recordToolExecution(tool.id, `Executed ${tool.name}`);
          await refreshData();
        });
      } catch (err) {
        g4Progress.set(false);
        statusBanner.textContent = `Error: ${err.message}`;
        showToast(err.message);
      }
    });

    if (isFinder) {
      finderRetryFailedBtn = makeEl('button', 'btn btn-amber', 'Retry Failed (Auto-Strip +1) (0)');
      finderRetryFailedBtn.type = 'button';
      finderRetryFailedBtn.style.display = 'none';
      finderRetryFailedBtn.addEventListener('click', async () => {
        const rows = Array.isArray(rawGroup4Data) ? rawGroup4Data : [];
        const failedIndices = [];
        rows.forEach((r, i) => {
          if (!isExtFinderFound(r)) failedIndices.push(i);
        });
        if (!failedIndices.length) return showToast('No failed entries to retry.');

        finderRetryFailedBtn.disabled = true;
        try {
          await executeToolWithGuard(tool.id, async () => {
            const updated = [...rows];
            let nextPtr = 0;
            let done = 0;
            const { parseWebsiteFinderInputLine, stripCountryCodeForRetry } = await lazyImport('../tools/advanced-crawlers.js');
            const worker = async () => {
              while (nextPtr < failedIndices.length) {
                const rowIdx = failedIndices[nextPtr++];
                const item = updated[rowIdx];
                const parsedOrig = item.rawInput ? parseWebsiteFinderInputLine(item.rawInput, '') : null;
                const rawQPhone = parsedOrig?.phone || item.queryPhone || item.matchedPhone || '';
                const strippedPhone = stripCountryCodeForRetry(rawQPhone) || rawQPhone;
                const qBiz =
                  parsedOrig?.businessName ||
                  item.queryBusinessName ||
                  (!/^[\d\s()+.-]+$/.test(item.businessName || '') && !(item.businessName || '').includes('·') ? item.businessName : '');
                const label = [qBiz, strippedPhone].filter(Boolean).join(' · ') || item.businessName || 'Retry';
                try {
                  const res = await sendBgMessage({
                    action: 'FIND_BUSINESS_WEBSITES',
                    businessName: qBiz,
                    phone: strippedPhone,
                    candidates: parsedOrig?.inlineCandidates || [],
                    deepRetry: true,
                    toolId: tool.id,
                  });
                  if (Array.isArray(res.results) && res.results.length > 0) {
                    const best =
                      res.results.find((x) => isExtFinderFound(x)) ||
                      res.results.find((x) => Boolean(x.url)) ||
                      res.results[0];
                    if (isExtFinderFound(best) || (!item.url && Boolean(best.url)) || (!item.mapsUrl && Boolean(best.mapsUrl))) {
                      updated[rowIdx] = {
                        ...best,
                        rowIndex: item.rowIndex ?? rowIdx,
                        rawInput: item.rawInput,
                        queryBusinessName: parsedOrig?.businessName || item.queryBusinessName || '',
                        queryPhone: parsedOrig?.phone || item.queryPhone || '',
                      };
                    }
                  }
                } catch {
                  // keep row in-place on retry failure
                } finally {
                  done++;
                  statusBanner.textContent = `Retrying row #${(item.rowIndex ?? rowIdx) + 1} (${done} / ${failedIndices.length}) in-place: ${label}...`;
                }
              }
            };
            await Promise.all(Array.from({ length: Math.min(2, failedIndices.length) }, () => worker()));
            rawGroup4Data = updated;
            applyGroup4Filter();
            const resolvedNow = updated.filter((r) => isExtFinderFound(r)).length;
            statusBanner.textContent = `Retry complete: ${resolvedNow} total website(s) found across ${updated.length} exact row(s).`;
            stats = await recordToolExecution(tool.id, `In-place retry Website Finder (${resolvedNow}/${updated.length} found)`);
            await refreshData();
            showToast(`Failed entries retried in-place (${resolvedNow} of ${updated.length} found).`);
          });
        } catch (err) {
          statusBanner.textContent = `Error: ${err.message}`;
          showToast(err.message);
        } finally {
          syncFinderRetryButton();
        }
      });
    }

    const g4ExportBtn = makeEl(
      'button',
      'btn btn-cyan ext-extra-export-btn',
      tool.id === 'csv-exporter' ? 'Download Export' : 'Export CSV'
    );
    g4ExportBtn.type = 'button';
    g4ExportBtn.addEventListener('click', () => {
      if (!latestGroup4Csv || !latestGroup4Csv.content) return showToast('Run the tool first.');
      const mime = latestGroup4Csv.filename.endsWith('.txt') ? 'text/plain;charset=utf-8' : 'text/csv;charset=utf-8';
      downloadFile(latestGroup4Csv.filename, latestGroup4Csv.content, mime);
      showToast(`Exported ${latestGroup4Csv.filename}.`);
    });

    const g4TxtBtn = makeEl('button', 'btn btn-amber ext-extra-export-btn', 'Export TXT');
    g4TxtBtn.type = 'button';
    g4TxtBtn.addEventListener('click', () => {
      if (!lastRawCopyText) return showToast('Run the tool first.');
      downloadFile(`${tool.id}.txt`, lastRawCopyText, 'text/plain;charset=utf-8');
      showToast(`Exported ${tool.id}.txt.`);
    });

    actionsRow.append(runBtn);
    if (finderRetryFailedBtn) actionsRow.appendChild(finderRetryFailedBtn);
    actionsRow.append(copyOutputBtn, copyExcelBtn, g4ExportBtn);
    if (tool.id !== 'csv-exporter') actionsRow.appendChild(g4TxtBtn);
    actionsRow.appendChild(saveWorkspaceBtn);

    const elems = [clearTopRow];
    if (validatorModeRow) elems.push(validatorModeRow);
    if (tool.id === 'csv-exporter') elems.push(csvExporterControls);
    if (['csv-importer', 'excel-data-cleaner'].includes(tool.id)) elems.push(fileInput);
    elems.push(ta);
    if (tool.id === 'csv-importer') elems.push(csvMapWrap);
    if (tool.id === 'excel-data-cleaner') elems.push(cleanOptsWrap);
    if (tool.id === 'data-formatter') elems.push(formatterOptsWrap);
    elems.push(actionsRow, g4Progress.el);
    if (finderFilterPillsBar) elems.push(finderFilterPillsBar);
    if (validatorFilterPillsBar) elems.push(validatorFilterPillsBar);
    elems.push(filterRow4, statusBanner, resultsSurface);
    if (isFinder) {
      const basicHost = document.createElement('div');
      basicHost.style.display = 'flex';
      basicHost.style.flexDirection = 'column';
      basicHost.style.gap = '12px';
      basicHost.append(...elems);
      const mountDualModeSwitcher = await loadDualModeSwitcher();
      await mountDualModeSwitcher({
        host: body,
        toolId: tool.id,
        basicContainer: basicHost,
        getSettings: () => settings,
        getInitialInput: () => ta.value.trim(),
        executeToolWithGuard,
        recordToolExecution: async (...args) => {
          stats = await recordToolExecution(...args);
          return stats;
        },
        saveRecords,
        refreshData,
        showToast,
        copyTextToClipboard,
        downloadFile,
      });
    } else {
      body.append(...elems);
    }
  }

  const effLangFoot = getEffectiveLang();
  const locFoot = localizeTool(tool, effLangFoot);
  const descFooter = document.createElement('div');
  descFooter.style.marginTop = '14px';
  descFooter.style.paddingTop = '12px';
  descFooter.style.borderTop = '1px solid var(--border-color)';
  descFooter.style.fontSize = '12px';
  descFooter.style.color = 'var(--text-muted)';
  descFooter.textContent = `${localizeCategory(tool.category, effLangFoot)} · ${locFoot.whatItDoes}`;
  body.appendChild(descFooter);

  ensureSectionLocalized(document.getElementById('view-tool-page'));
}

let refreshInFlight = false;
let refreshQueued = false;
let refreshQueuedForce = false;
let refreshDebounceTimer = null;
let lastRenderSignature = '';

function computeRenderSignature(s, st, recs, logs, bkpList = []) {
  const toolsSig = TOOL_DEFINITIONS.map((t) => `${t.id}:${s?.enabledTools?.[t.id] !== false ? 1 : 0}`).join(',');
  return [
    s?.theme || 'light',
    s?.updatedAt || '',
    JSON.stringify(s?.general || {}),
    JSON.stringify(s?.dataSaver || {}),
    JSON.stringify(s?.appearance || {}),
    (s?.favoriteToolIds || []).join(','),
    toolsSig,
    JSON.stringify(s?.featureToggles || {}),
    JSON.stringify(s?.toolFeatureOverrides || {}),
    JSON.stringify(s?.aiMode || {}),
    `${st?.completedTasks || 0}|${st?.duplicatesRemoved || 0}|${(st?.recentlyUsed || []).join(',')}`,
    `${recs.length}|${recs[0]?.id || ''}|${recs[0]?.collectedAt || ''}`,
    `${logs.length}|${logs[0]?.id || ''}|${logs[0]?.timestamp || ''}`,
    `${bkpList.length}|${bkpList[0]?.id || ''}`,
    `${currentViewName}|${activeModalToolId || ''}`,
  ].join('::');
}

function scheduleRefresh(delayMs = 30, force = false) {
  if (force) refreshQueuedForce = true;
  if (refreshDebounceTimer) clearTimeout(refreshDebounceTimer);
  refreshDebounceTimer = setTimeout(() => {
    refreshDebounceTimer = null;
    const f = refreshQueuedForce;
    refreshQueuedForce = false;
    refreshData(f);
  }, delayMs);
}

async function refreshData(force = false) {
  if (refreshInFlight) {
    refreshQueued = true;
    if (force) refreshQueuedForce = true;
    return;
  }
  refreshInFlight = true;
  try {
    const [nextSettings, nextStats, nextRecords, nextLogs, nextBackups] = await Promise.all([
      loadSettings(),
      loadStats(),
      getAllRecords(),
      getActivityLogs(40),
      loadBackupHistory().catch(() => []),
    ]);

    settings = normalizeAndMigrateSettings(nextSettings);
    stats = nextStats;
    records = nextRecords;
    latestLogs = nextLogs;
    backups = Array.isArray(nextBackups) ? nextBackups : [];

    const sig = computeRenderSignature(settings, stats, records, nextLogs, backups);
    if (!force && sig === lastRenderSignature) {
      return;
    }
    lastRenderSignature = sig;

    applyTheme(settings);

    if (
      activeModalToolId &&
      settings?.enabledTools &&
      Object.prototype.hasOwnProperty.call(settings.enabledTools, activeModalToolId) &&
      settings.enabledTools[activeModalToolId] === false
    ) {
      const disabledTool = TOOL_DEFINITIONS.find((t) => t.id === activeModalToolId);
      activeModalToolId = null;
      switchView('overview');
      if (disabledTool) showToast(disabledTool.whenDisabled);
    }
    const activeViewToolMap = {
      'business-extractor': 'business-info-extractor',
      'b2b-enrichment': 'b2b-lead-enrichment',
      'email-verifier': 'email-verification-tool',
      'advanced-email-finder': 'advanced-email-finder',
      'excel-dedupe': 'advanced-excel-duplicate-remover',
      'identity-generator': 'advanced-identity-generator',
      'linkbridge-launcher': 'linkbridge-linkedin-launcher',
      'bulk-search': 'bulk-search',
    };
    const currentViewToolId = activeViewToolMap[currentViewName];
    if (
      currentViewToolId &&
      settings?.enabledTools &&
      Object.prototype.hasOwnProperty.call(settings.enabledTools, currentViewToolId) &&
      settings.enabledTools[currentViewToolId] === false
    ) {
      const disabledViewTool = TOOL_DEFINITIONS.find((t) => t.id === currentViewToolId);
      switchView('overview');
      if (disabledViewTool) showToast(disabledViewTool.whenDisabled);
    }

    applyFeatureToggles(settings, getActiveScopeToolId());
    window.dispatchEvent(new CustomEvent('toolkit:settings-updated', { detail: settings }));
    renderBusinessResearchMenus();
    dirtyViews = { overview: true, launcher: true, workspace: true, activity: true };
    if (currentViewName === 'overview') {
      renderOverview();
      await renderActivity(nextLogs);
      dirtyViews.overview = false;
      dirtyViews.activity = false;
    } else if (currentViewName === 'launcher') {
      renderLauncher();
      dirtyViews.launcher = false;
    } else if (currentViewName === 'workspace') {
      renderWorkspace();
      dirtyViews.workspace = false;
    } else {
      renderTopbarProfile();
    }
    applyDashboardLanguage();
    const activeSec = document.getElementById(`view-${currentViewName}`);
    if (activeSec && currentViewName !== 'overview' && currentViewName !== 'launcher' && currentViewName !== 'workspace') {
      ensureSectionLocalized(activeSec);
    }
    if (currentViewName === 'about') renderAboutManual();
  } finally {
    refreshInFlight = false;
    if (refreshQueued) {
      const nextForce = refreshQueuedForce;
      refreshQueued = false;
      refreshQueuedForce = false;
      scheduleRefresh(16, nextForce);
    }
  }
}

async function init() {
  const openBtn = document.getElementById('sidebarOpenBtn');
  const closeBtn = document.getElementById('sidebarCloseBtn');
  const backdrop = document.getElementById('sidebarBackdrop');
  const drawer = document.getElementById('sidebarDrawer');

  if (openBtn) {
    openBtn.addEventListener('click', () => {
      const currentlyOpen = drawer ? drawer.classList.contains('is-open') : false;
      setSidebarOpen(!currentlyOpen);
    });
  }
  if (closeBtn) closeBtn.addEventListener('click', () => setSidebarOpen(false));
  const topbarProfileBtn = document.getElementById('topbarProfileBtn');
  const topbarProfileDropdown = document.getElementById('topbarProfileDropdown');
  const topbarProfileHost = document.getElementById('topbarProfileHost');

  if (topbarProfileBtn && topbarProfileDropdown) {
    topbarProfileBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = topbarProfileDropdown.style.display === 'none';
      topbarProfileDropdown.style.display = willOpen ? 'flex' : 'none';
      topbarProfileBtn.setAttribute('aria-expanded', String(willOpen));
    });
  }

  document.addEventListener('mousedown', (e) => {
    if (topbarProfileHost && topbarProfileDropdown && !topbarProfileHost.contains(e.target)) {
      topbarProfileDropdown.style.display = 'none';
      if (topbarProfileBtn) topbarProfileBtn.setAttribute('aria-expanded', 'false');
    }
  });

  if (backdrop) backdrop.addEventListener('click', () => setSidebarOpen(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      setSidebarOpen(false);
      if (topbarProfileDropdown) topbarProfileDropdown.style.display = 'none';
    }
  });

  document.querySelectorAll('.nav-btn[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  const goHomeFromBrand = () => switchView('overview');
  const topbarBrandLogo = document.getElementById('topbarBrandLogo');
  if (topbarBrandLogo) topbarBrandLogo.addEventListener('click', goHomeFromBrand);
  const topbarBrandCrumb = document.querySelector('.topbar-brand-crumb');
  if (topbarBrandCrumb) topbarBrandCrumb.addEventListener('click', goHomeFromBrand);
  const sidebarBrandLockup = document.querySelector('.brand-lockup-left');
  if (sidebarBrandLockup) {
    sidebarBrandLockup.style.cursor = 'pointer';
    sidebarBrandLockup.addEventListener('click', goHomeFromBrand);
  }

  const footerManual = document.getElementById('footerManualLink');
  if (footerManual) {
    footerManual.addEventListener('click', () => switchView('about'));
  }

  const quickSearchInput = document.getElementById('globalToolSearch');
  const quickSearchDropdown = document.getElementById('globalQuickSearchDropdown');
  const quickSearchHost = document.getElementById('topbarQuickSearchHost');

  function renderQuickSearchDropdown() {
    if (!quickSearchDropdown || !quickSearchInput) return;
    const effLang = getEffectiveLang();
    const q = (quickSearchInput.value || '').trim().toLowerCase();
    const enabled = TOOL_DEFINITIONS.filter((t) => !settings || settings.enabledTools[t.id] !== false);
    const matchedTools = q
      ? enabled.filter((t) => {
          const locBn = localizeTool(t, 'bn');
          return (
            t.name.toLowerCase().includes(q) ||
            t.shortDesc.toLowerCase().includes(q) ||
            t.category.toLowerCase().includes(q) ||
            t.id.toLowerCase().includes(q) ||
            locBn.name.toLowerCase().includes(q) ||
            locBn.shortDesc.toLowerCase().includes(q)
          );
        })
      : getTopMostUsedTools(5);

    const shortcuts = (effLang === 'bn'
      ? [
          { label: 'হোম', hint: 'মূল ড্যাশবোর্ড ও পরিসংখ্যান', run: () => switchView('overview') },
          { label: 'সব টুলস ডিরেক্টরি', hint: 'সব সক্রিয় টুল দেখুন', run: () => switchView('launcher') },
          { label: 'ডেটা ওয়ার্কস্পেস', hint: `${records.length}টি সংরক্ষিত রেকর্ড`, run: () => switchView('workspace') },
          { label: 'সেটিংস ও থিম স্টুডিও', hint: 'থিম, AI সেটিংস ও ১২টি ক্যাটাগরি', run: () => { window.location.href = '../settings/settings.html'; } },
          { label: 'ব্যবহার নির্দেশিকা', hint: 'সব টুলের গাইড ও বিবরণ', run: () => switchView('about') },
        ]
      : [
          { label: 'Home', hint: 'Main command dashboard & KPIs', run: () => switchView('overview') },
          { label: 'All Tools Directory', hint: 'Browse all active tools', run: () => switchView('launcher') },
          { label: 'Data Workspace', hint: `${records.length} saved records`, run: () => switchView('workspace') },
          { label: 'Settings & Theme Studio', hint: 'Themes, AI setting & 12 categories', run: () => { window.location.href = '../settings/settings.html'; } },
          { label: 'User Manual', hint: 'Complete tool guide with icons', run: () => switchView('about') },
        ]
    ).filter((s) => !q || s.label.toLowerCase().includes(q) || s.hint.toLowerCase().includes(q));

    quickSearchDropdown.innerHTML = '';
    if (!matchedTools.length && !shortcuts.length) {
      const empty = makeEl(
        'div',
        '',
        effLang === 'bn'
          ? `"${quickSearchInput.value}"-এর জন্য কোনো মিল পাওয়া যায়নি।`
          : `No matching tools or settings for "${quickSearchInput.value}".`
      );
      empty.style.padding = '14px';
      empty.style.textAlign = 'center';
      empty.style.fontSize = '12px';
      empty.style.color = 'var(--text-muted)';
      quickSearchDropdown.appendChild(empty);
      return;
    }

    matchedTools.slice(0, 7).forEach((tool) => {
      const loc = localizeTool(tool, effLang);
      const item = makeEl('button', 'quick-search-item');
      item.type = 'button';
      const left = makeEl('div', '');
      left.style.display = 'flex';
      left.style.alignItems = 'center';
      left.style.gap = '9px';
      left.style.minWidth = '0';
      const badge = createGlowingToolBadge(tool.id, tool.accent || '#2563EB', 14);
      badge.style.width = '28px';
      badge.style.height = '28px';
      badge.style.borderRadius = '8px';
      badge.style.color = '#ffffff';
      badge.style.flexShrink = '0';
      const txt = makeEl('div', '');
      txt.style.minWidth = '0';
      const nm = makeEl('div', '', loc.name);
      nm.style.fontSize = '12.5px';
      nm.style.fontWeight = '700';
      const sub = makeEl('div', '', `${localizeCategory(tool.category, effLang)} · ${loc.shortDesc}`);
      sub.style.fontSize = '11px';
      sub.style.color = 'var(--text-muted)';
      sub.style.overflow = 'hidden';
      sub.style.textOverflow = 'ellipsis';
      sub.style.whiteSpace = 'nowrap';
      txt.append(nm, sub);
      left.append(badge, txt);
      item.append(left, makeEl('span', '', '→'));
      item.addEventListener('click', () => {
        quickSearchDropdown.style.display = 'none';
        openToolPage(tool);
      });
      quickSearchDropdown.appendChild(item);
    });

    shortcuts.slice(0, 4).forEach((sc) => {
      const item = makeEl('button', 'quick-search-item');
      item.type = 'button';
      const txt = makeEl('div', '');
      const nm = makeEl('div', '', sc.label);
      nm.style.fontSize = '12px';
      nm.style.fontWeight = '600';
      const sub = makeEl('div', '', sc.hint);
      sub.style.fontSize = '10.5px';
      sub.style.color = 'var(--text-muted)';
      txt.append(nm, sub);
      item.append(txt, makeEl('span', '', '→'));
      item.addEventListener('click', () => {
        quickSearchDropdown.style.display = 'none';
        sc.run();
      });
      quickSearchDropdown.appendChild(item);
    });
  }

  if (quickSearchInput && quickSearchDropdown) {
    quickSearchInput.addEventListener('focus', () => {
      renderQuickSearchDropdown();
      quickSearchDropdown.style.display = 'flex';
    });
    quickSearchInput.addEventListener('input', () => {
      renderQuickSearchDropdown();
      quickSearchDropdown.style.display = 'flex';
      if (currentViewName === 'launcher') renderLauncher();
    });
    document.addEventListener('mousedown', (e) => {
      if (quickSearchHost && !quickSearchHost.contains(e.target)) {
        quickSearchDropdown.style.display = 'none';
      }
    });
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        quickSearchInput.focus();
        renderQuickSearchDropdown();
        quickSearchDropdown.style.display = 'flex';
      } else if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        quickSearchInput.focus();
        renderQuickSearchDropdown();
        quickSearchDropdown.style.display = 'flex';
      } else if (e.key === 'Escape') {
        quickSearchDropdown.style.display = 'none';
      }
    });
  }

  const heroViewAllToolsBtn = document.getElementById('heroViewAllToolsBtn');
  if (heroViewAllToolsBtn) {
    heroViewAllToolsBtn.addEventListener('click', () => switchView('launcher'));
  }

  document.querySelectorAll('#categoryFilters button').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCategory = btn.dataset.category;
      document.querySelectorAll('#categoryFilters button').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      renderLauncher();
    });
  });

  document.getElementById('workspaceSearch').addEventListener('input', renderWorkspace);
  document.getElementById('workspaceCategoryFilter').addEventListener('change', renderWorkspace);

  document.getElementById('wsSelectAll').addEventListener('change', (e) => {
    selectedIds.clear();
    if (e.target.checked) {
      for (const r of records) selectedIds.add(r.id);
    }
    renderWorkspace();
  });

  let deleteConfirmTimer = null;
  document.getElementById('wsDeleteSelectedBtn').addEventListener('click', async () => {
    if (!selectedIds.size) return showToast('Select at least one record.');
    const btn = document.getElementById('wsDeleteSelectedBtn');
    const needsConfirm = settings?.general?.confirmDelete !== false;
    if (needsConfirm && btn && btn.dataset.armed !== 'true') {
      btn.dataset.armed = 'true';
      const originalText = btn.textContent;
      btn.textContent = `Confirm Delete (${selectedIds.size})?`;
      clearTimeout(deleteConfirmTimer);
      deleteConfirmTimer = setTimeout(() => {
        btn.dataset.armed = 'false';
        btn.textContent = originalText;
      }, 4500);
      showToast('Click "Confirm Delete" again within 4 seconds to permanently remove selected records.');
      return;
    }
    if (btn) {
      btn.dataset.armed = 'false';
      btn.textContent = 'Delete Selected';
      clearTimeout(deleteConfirmTimer);
    }
    await deleteRecords(Array.from(selectedIds));
    selectedIds.clear();
    await refreshData();
    showToast('Selected records deleted.');
  });

  document.getElementById('wsExportCsvBtn').addEventListener('click', () => {
    const csv = exportRowsToCsv(records, ['id', 'title', 'url', 'sourceUrl', 'category', 'verificationStatus', 'collectedAt']);
    downloadFile('advance-toolkit-workspace.csv', csv, 'text/csv');
  });

  document.getElementById('wsExportJsonBtn').addEventListener('click', () => {
    downloadFile('advance-toolkit-backup.json', JSON.stringify(records, null, 2), 'application/json');
  });

  document.getElementById('wsRestoreInput').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      showToast('Backup file exceeds the 10 MB safety limit.');
      return;
    }
    try {
      const parsed = JSON.parse(await file.text());
      if (Array.isArray(parsed)) {
        await saveRecords(parsed);
        await refreshData();
        showToast(`Restored ${parsed.length} records.`);
      }
    } catch {
      showToast('Invalid JSON backup file.');
    }
  });

  document.getElementById('wsDedupeBtn').addEventListener('click', async () => {
    const seen = new Set();
    const toDelete = [];
    for (const r of records) {
      if (!r.url) continue;
      const clean = cleanSingleUrl(r.url).cleaned.toLowerCase();
      if (seen.has(clean)) {
        toDelete.push(r.id);
      } else {
        seen.add(clean);
      }
    }
    if (toDelete.length) {
      await deleteRecords(toDelete);
      stats = await recordToolExecution('duplicate-url-remover', `Removed ${toDelete.length} workspace duplicate(s)`, toDelete.length);
      await refreshData();
      showToast(`Removed ${toDelete.length} duplicate URL record(s).`);
    } else {
      showToast('No duplicate URLs found in Data Workspace.');
    }
  });

  const topbarDataSaverBtn = document.getElementById('topbarDataSaverBtn');
  if (topbarDataSaverBtn) {
    topbarDataSaverBtn.addEventListener('click', async () => {
      if (!settings) {
        try {
          settings = normalizeAndMigrateSettings(await loadSettings());
        } catch {
          settings = { general: { dataSaverMode: true }, dataSaver: { enabled: true } };
        }
      }
      if (!settings.general) settings.general = {};
      if (!settings.dataSaver) settings.dataSaver = { enabled: settings.general.dataSaverMode !== false };
      const currentEnabled = settings.dataSaver.enabled !== false;
      const nextEnabled = !currentEnabled;
      try { sessionStorage.removeItem('tk_psu_meta_cache_v1'); } catch { /* ignore */ }
      settings.dataSaver = {
        ...settings.dataSaver,
        enabled: nextEnabled,
        profile: nextEnabled ? 'balanced' : 'standard',
        maxHtmlKb: nextEnabled ? 64 : 320,
        maxFbHeadKb: nextEnabled ? 48 : 128,
        forceHttpCache: false,
        cacheTtlMinutes: 0,
        maxCacheEntries: 0,
        autoCacheSessionUrls: false,
        robotsCacheEnabled: false,
        offlineFirstMode: false,
        maxParallelRequests: nextEnabled ? 1 : 2,
      };
      settings.general.dataSaverMode = nextEnabled;
      syncDataSaverButton(settings);
      try {
        await saveSettings(settings);
      } catch { /* ignore */ }
      try {
        void sendBgMessage({ action: 'SYNC_DATA_SAVER_CONFIG', dataSaver: settings.dataSaver });
        void sendBgMessage({ action: 'CLEAR_DATA_SAVER_CACHE', resetStats: false });
      } catch { /* ignore */ }
      showToast(nextEnabled ? 'Data Saver turned On.' : 'Data Saver turned Off.');
    });
  }

  const topbarRefreshBtn = document.getElementById('topbarRefreshBtn');
  if (topbarRefreshBtn) {
    topbarRefreshBtn.addEventListener('click', async () => {
      topbarRefreshBtn.classList.add('is-syncing');
      topbarRefreshBtn.disabled = true;
      try {
        try {
          await sendBgMessage({ action: 'FORCE_SYNC_SETTINGS' });
        } catch {
          // ignore outside extension runtime
        }
        await refreshData(true);
        showToast(`Workspace synced (${TOOL_DEFINITIONS.length} tools active).`);
      } finally {
        topbarRefreshBtn.disabled = false;
        setTimeout(() => topbarRefreshBtn.classList.remove('is-syncing'), 260);
      }
    });
  }

  // Smart Idle Mode: load once and stay idle with zero automatic visibility/focus/broadcast reload loops.
  // When hidden/minimized/closed, flush pending stats and let the MV3 service worker sleep naturally.
  const applyIdleState = (isIdle) => {
    window.__tkIsIdle = Boolean(isIdle);
    if (document.documentElement) {
      document.documentElement.dataset.idleState = isIdle ? 'idle' : 'active';
    }
    try {
      window.dispatchEvent(new CustomEvent('tk:idle-change', { detail: { idle: Boolean(isIdle) } }));
    } catch { /* ignore */ }
    if (isIdle) {
      try {
        void sendBgMessage({ action: 'NOTIFY_UI_IDLE', idle: true });
      } catch { /* ignore */ }
    }
  };
  document.addEventListener('visibilitychange', () => {
    applyIdleState(document.hidden);
  });
  window.addEventListener('pagehide', () => {
    applyIdleState(true);
  });
  window.addEventListener('languagechange', () => {
    if (settings?.general?.language === 'system') {
      applyTheme(settings);
      scheduleRefresh(20, true);
    }
  });

  try {
    const [fastSettings, fastStats, fastBackups] = await Promise.all([
      loadSettings(),
      loadStats(),
      loadBackupHistory().catch(() => []),
    ]);
    settings = normalizeAndMigrateSettings(fastSettings);
    stats = fastStats;
    backups = Array.isArray(fastBackups) ? fastBackups : [];
    applyTheme(settings);
    if (settings?.general) {
      if (settings.general.soundEffects) {
        window.__advanceToolkitPlayChime = compatPlayChime;
      }
      const savedRoute = loadPersistedRoute();
      let restored = false;
      if (savedRoute && savedRoute.view) {
        if (savedRoute.view === 'tool-page' && savedRoute.toolId) {
          const targetTool = TOOL_DEFINITIONS.find((t) => t.id === savedRoute.toolId);
          if (targetTool && settings?.enabledTools?.[targetTool.id] !== false) {
            void openToolPage(targetTool);
            restored = true;
          }
        } else if (savedRoute.view !== 'overview') {
          switchView(savedRoute.view);
          restored = true;
        }
      }
      if (!restored) {
        const home = settings.general.defaultHomepage;
        if (home && home !== 'overview' && ['launcher', 'workspace'].includes(home)) {
          switchView(home);
        }
      }
    }
    applyFeatureToggles(settings, getActiveScopeToolId());
    renderBusinessResearchMenus();
    if (currentViewName === 'overview') {
      renderOverview();
      dirtyViews.overview = false;
    } else if (currentViewName === 'launcher') {
      renderLauncher();
      dirtyViews.launcher = false;
    } else {
      renderTopbarProfile();
    }
    applyDashboardLanguage();
  } catch {
    // fallback cleanly into refreshData
  }

  void refreshData(true);
}

init();
