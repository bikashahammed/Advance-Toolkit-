/**
 * Advance Toolkit — Universal Cross-Browser 12-Category Settings Controller
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import {
  AI_MODE_TOOL_ID_SET,
  AI_MODE_TOOL_SPECS,
  TOOL_DEFINITIONS,
  DEFAULT_FEATURE_TOGGLES,
  createDefaultAiModePerTool,
  isAiModeEnabledForTool,
  loadStats,
  resolveAiModeEndpoint,
} from '../tools/registry.js';
import {
  clearActivityLogs,
  clearAllRecords,
  getActivityLogs,
  getAllRecords,
  getIndexedDbUsageStats,
  logActivity,
  saveRecords,
} from '../data/storage.js';
import {
  isRemoteBannerUrl,
  loadBannerImageFromIDB,
  saveBannerImageToIDB,
} from '../core/theme-media.js';
import {
  COPYRIGHT_OWNER,
  COPYRIGHT_TEXT,
  COPYRIGHT_URL,
  buildCrossBrowserMatrix,
  compatDownloadBlob,
  compatGetStorageUsage,
  compatNotify,
  compatPlayChime,
  detectBrowserCapabilities,
  getGrantedPermissionsInfo,
} from '../core/browser-compat.js';
import { discoverExtensionTools } from '../core/tool-discovery.js';
import {
  applyAppearanceToDocument,
  buildSafeExportBundle,
  compatSubscribeStorageChanges,
  createDefaultAdvancedSettings,
  loadAdvancedSettings,
  loadBackupHistory,
  loadLocalSecrets,
  normalizeAndMigrateSettings,
  recordBackupHistoryEntry,
  saveAdvancedSettings,
  saveLocalSecrets,
  maskSecretValue,
  validateImportedSettingsPayload,
} from '../core/settings-store.js';
import { applyGlowBadgeStyle, createToolSvgElement } from '../dashboard/tool-icons.js';
import {
  RECENT_ACTIVITY_THEMES,
  UI_THEME_PRESETS,
  resolveRecentActivityTheme,
  resolveUiThemePreset,
} from '../core/themes.js';
import { exportRowsToCsv } from '../tools/core-processors.js';

import { resolveLanguagePreference, localizeDomTree } from '../core/i18n.js';

const I18N = {
  en: {
    closeMenu: '← Close',
    workspaceGroup: 'Workspace',
    universalSettings: 'Universal Settings',
    settingsCrumb: 'Settings',
    homeBtn: 'Home',
    returnToHome: 'Return to Home',
    linkedinProfileLink: 'Bikash Ahammed — LinkedIn Profile',
    confirmModalTitle: 'Confirm Action',
    cancelBtn: 'Cancel',
    confirmBtn: 'Confirm',
    backToDashboard: 'Back to Home',
    settingsMenuLabel: 'Settings Menu',
    categoriesLabel: 'Settings Categories',
    catGeneral: 'General Settings',
    catDataSaver: 'Data Saver',
    catTools: 'Tool Management Center',
    catToolConfig: 'Individual Tool Config',
    catAppearance: 'Appearance & Themes',
    catAutomation: 'Automation & Workflow',
    catData: 'Data Management',
    catExport: 'Export & Formatting',
    catPrivacy: 'Privacy & Security',
    catPerformance: 'Performance Settings',
    catIntegrations: 'Ai setting',
    catLogs: 'Activity Logs',
    catDeveloper: 'Developer Options & About',
  },
  bn: {
    closeMenu: '← Close',
    workspaceGroup: 'Workspace',
    universalSettings: 'Universal Settings',
    settingsCrumb: 'Settings',
    homeBtn: 'Home',
    returnToHome: 'Return to Home',
    linkedinProfileLink: 'Bikash Ahammed — LinkedIn Profile',
    confirmModalTitle: 'Confirm Action',
    cancelBtn: 'Cancel',
    confirmBtn: 'Confirm',
    backToDashboard: 'Back to Home',
    settingsMenuLabel: 'Settings Menu',
    categoriesLabel: 'Settings Categories',
    catGeneral: 'General Settings',
    catDataSaver: 'Data Saver',
    catTools: 'Tool Management Center',
    catToolConfig: 'Individual Tool Config',
    catAppearance: 'Appearance & Themes',
    catAutomation: 'Automation & Workflow',
    catData: 'Data Management',
    catExport: 'Export & Formatting',
    catPrivacy: 'Privacy & Security',
    catPerformance: 'Performance Settings',
    catIntegrations: 'Ai setting',
    catLogs: 'Activity Logs',
    catDeveloper: 'Developer Options & About',
  },
};

function getEffectiveLang() {
  return resolveLanguagePreference(currentSettings?.general?.language);
}

const CATEGORY_META = [
  { id: 'general', i18nKey: 'catGeneral', label: 'General Settings', desc: 'Master switches, startup preferences, language, and workflow defaults.', gradient: 'linear-gradient(135deg, #2563EB, #06B6D4)', glow: 'rgba(37,99,235,0.35)' },
  { id: 'data-saver', i18nKey: 'catDataSaver', label: 'Data Saver', desc: 'Use less mobile data by turning on automatic Data Saver protection.', gradient: 'linear-gradient(135deg, #059669, #06B6D4)', glow: 'rgba(16,185,129,0.44)' },
  { id: 'tools', i18nKey: 'catTools', label: 'Tool Management', desc: 'Enable, disable, filter, sort, and inspect all 30 detected tools.', gradient: 'linear-gradient(135deg, #059669, #10B981)', glow: 'rgba(16,185,129,0.35)' },
  { id: 'tool-config', i18nKey: 'catToolConfig', label: 'Individual Tool Configuration', desc: 'Conditional per-tool configuration tailored to each tool’s capabilities.', gradient: 'linear-gradient(135deg, #7C3AED, #6366F1)', glow: 'rgba(124,58,237,0.35)' },
  { id: 'automation', i18nKey: 'catAutomation', label: 'Automation & Workflow', desc: 'Auto-clean URLs, auto-dedupe, presets, and browser-safe schedules.', gradient: 'linear-gradient(135deg, #D97706, #F59E0B)', glow: 'rgba(245,158,11,0.35)' },
  { id: 'data', i18nKey: 'catData', label: 'Data Management', desc: 'Storage inspection, safe import/export, backups, history clearing, and resets.', gradient: 'linear-gradient(135deg, #0284C7, #38BDF8)', glow: 'rgba(2,132,199,0.35)' },
  { id: 'export', i18nKey: 'catExport', label: 'Export & Formatting', desc: 'XLSX, CSV, JSON, TXT defaults, headers, column selection, and date formatting.', gradient: 'linear-gradient(135deg, #0D9488, #2DD4BF)', glow: 'rgba(13,148,136,0.35)' },
  { id: 'performance', i18nKey: 'catPerformance', label: 'Performance Settings', desc: 'Batch limits, concurrency, memory optimization, and mobile battery saving.', gradient: 'linear-gradient(135deg, #0891B2, #3B82F6)', glow: 'rgba(8,145,178,0.35)' },
  { id: 'integrations', i18nKey: 'catIntegrations', label: 'Ai setting', desc: 'AI Mode ON/OFF switches, Custom API setup user manual, and webhooks.', gradient: 'linear-gradient(135deg, #9333EA, #EC4899)', glow: 'rgba(147,51,234,0.38)' },
  { id: 'logs', i18nKey: 'catLogs', label: 'Activity Logs', desc: 'Real tool execution timeline, status, processed counts, duration, and errors.', gradient: 'linear-gradient(135deg, #4F46E5, #06B6D4)', glow: 'rgba(79,70,229,0.35)' },
  { id: 'developer', i18nKey: 'catDeveloper', label: 'Developer Options & About', desc: 'Automatic Tool Discovery Report, Cross-Browser Compatibility Matrix, and credits.', gradient: 'linear-gradient(135deg, #16A34A, #84CC16)', glow: 'rgba(22,163,74,0.35)' },
];

function createCategoryIconSvg(catId) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  const add = (tag, attrs) => {
    const node = document.createElementNS(ns, tag);
    Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, String(v)));
    svg.appendChild(node);
  };
  switch (catId) {
    case 'general':
      add('circle', { cx: 12, cy: 12, r: 3 });
      add('path', { d: 'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z' });
      break;
    case 'data-saver':
      add('path', { d: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z' });
      add('path', { d: 'M13 7l-3 5h4l-3 5' });
      break;
    case 'tools':
      add('path', { d: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z' });
      break;
    case 'tool-config':
      add('line', { x1: 4, y1: 21, x2: 4, y2: 14 });
      add('line', { x1: 4, y1: 10, x2: 4, y2: 3 });
      add('line', { x1: 12, y1: 21, x2: 12, y2: 12 });
      add('line', { x1: 12, y1: 8, x2: 12, y2: 3 });
      add('line', { x1: 20, y1: 21, x2: 20, y2: 16 });
      add('line', { x1: 20, y1: 12, x2: 20, y2: 3 });
      add('line', { x1: 1, y1: 14, x2: 7, y2: 14 });
      add('line', { x1: 9, y1: 8, x2: 15, y2: 8 });
      add('line', { x1: 17, y1: 16, x2: 23, y2: 16 });
      break;
    case 'appearance':
      add('circle', { cx: 13.5, cy: 6.5, r: 0.8, fill: 'currentColor' });
      add('circle', { cx: 17.5, cy: 10.5, r: 0.8, fill: 'currentColor' });
      add('circle', { cx: 8.5, cy: 7.5, r: 0.8, fill: 'currentColor' });
      add('circle', { cx: 6.5, cy: 12.5, r: 0.8, fill: 'currentColor' });
      add('path', { d: 'M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z' });
      break;
    case 'automation':
      add('polygon', { points: '13 2 3 14 12 14 11 22 21 10 12 10 13 2' });
      break;
    case 'data':
      add('ellipse', { cx: 12, cy: 5, rx: 9, ry: 3 });
      add('path', { d: 'M3 5v14a9 3 0 0 0 18 0V5' });
      add('path', { d: 'M3 12a9 3 0 0 0 18 0' });
      break;
    case 'export':
      add('path', { d: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z' });
      add('path', { d: 'M14 2v6h6' });
      add('path', { d: 'M8 13h8M8 17h8M10 13v4' });
      break;
    case 'privacy':
      add('path', { d: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z' });
      add('path', { d: 'm9 12 2 2 4-4' });
      break;
    case 'performance':
      add('path', { d: 'M22 12h-4l-3 9L9 3l-3 9H2' });
      break;
    case 'integrations':
      add('path', { d: 'm12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z' });
      break;
    case 'logs':
      add('rect', { x: 4, y: 3, width: 16, height: 18, rx: 2 });
      add('line', { x1: 8, y1: 8, x2: 16, y2: 8 });
      add('line', { x1: 8, y1: 12, x2: 16, y2: 12 });
      add('line', { x1: 8, y1: 16, x2: 12, y2: 16 });
      break;
    case 'developer':
    default:
      add('polyline', { points: '16 18 22 12 16 6' });
      add('polyline', { points: '8 6 2 12 8 18' });
      break;
  }
  return svg;
}

let currentSettings = null;
let currentSecrets = null;
let currentStats = null;
let currentLogs = [];
let discoveryReport = null;
let activeCategory = null;
let selectedConfigToolId = TOOL_DEFINITIONS[0]?.id || 'link-extractor';

// Tool management filters
let toolSearchQuery = '';
let toolCatFilter = 'All';
let toolStateFilter = 'all'; // 'all' | 'enabled' | 'disabled'
let toolSortMode = 'default'; // 'default' | 'name' | 'usage' | 'recent'

// Activity log filters
let logSearchQuery = '';
let logStatusFilter = 'all';
let logToolFilter = 'all';

function el(tag, cls = '', text = null) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== null && text !== undefined) node.textContent = String(text);
  return node;
}

function showToast(msg, ms = 3500) {
  const host = document.getElementById('toastContainer');
  if (!host) return;
  const t = el('div', 'toast', msg);
  host.appendChild(t);
  if (currentSettings?.general?.soundEffects) {
    compatPlayChime('success');
  }
  setTimeout(() => t.remove(), ms);
}

function openConfirmDialog({ title, body, acceptLabel = 'Confirm', acceptDanger = true }) {
  return new Promise((resolve) => {
    const modal = document.getElementById('confirmModal');
    const titleEl = document.getElementById('confirmModalTitle');
    const bodyEl = document.getElementById('confirmModalBody');
    const cancelBtn = document.getElementById('confirmModalCancel');
    const acceptBtn = document.getElementById('confirmModalAccept');
    if (!modal || !cancelBtn || !acceptBtn) {
      resolve(true);
      return;
    }
    titleEl.textContent = title;
    bodyEl.textContent = body;
    acceptBtn.textContent = acceptLabel;
    acceptBtn.className = acceptDanger ? 'btn btn-danger' : 'btn btn-primary';
    modal.style.display = 'flex';

    const cleanup = (result) => {
      modal.style.display = 'none';
      cancelBtn.removeEventListener('click', onCancel);
      acceptBtn.removeEventListener('click', onAccept);
      resolve(result);
    };
    const onCancel = () => cleanup(false);
    const onAccept = () => cleanup(true);
    cancelBtn.addEventListener('click', onCancel);
    acceptBtn.addEventListener('click', onAccept);
  });
}

function makeToggleRow(title, desc, checked, onChange, disabledReason = '') {
  const row = el('div', 'settings-row');
  const info = el('div', 'settings-row-info');
  info.appendChild(el('div', 'settings-row-title', title));
  if (desc) info.appendChild(el('div', 'settings-row-desc', desc));
  if (disabledReason) {
    const warn = el('div', 'settings-row-desc', disabledReason);
    warn.style.color = 'var(--warning)';
    info.appendChild(warn);
  }

  const label = el('label', 'switch');
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.checked = Boolean(checked);
  input.disabled = Boolean(disabledReason);
  input.setAttribute('aria-label', title);
  input.addEventListener('change', () => onChange(input.checked));

  const slider = el('span', 'slider');
  label.append(input, slider);
  row.append(info, label);
  return row;
}

function makeSelectRow(title, desc, value, options, onChange) {
  const row = el('div', 'settings-row settings-row-stacked');
  const info = el('div', 'settings-row-info');
  info.appendChild(el('div', 'settings-row-title', title));
  if (desc) info.appendChild(el('div', 'settings-row-desc', desc));

  const select = document.createElement('select');
  select.className = 'select';
  select.style.width = '100%';
  select.setAttribute('aria-label', title);
  for (const opt of options) {
    const o = document.createElement('option');
    o.value = opt.value;
    o.textContent = opt.label;
    if (opt.value === value) o.selected = true;
    select.appendChild(o);
  }
  select.addEventListener('change', () => onChange(select.value));
  row.append(info, select);
  return row;
}

function makeInputRow(title, desc, type, value, placeholder, onCommit, extraAttrs = {}) {
  const row = el('div', 'settings-row settings-row-stacked');
  const info = el('div', 'settings-row-info');
  info.appendChild(el('div', 'settings-row-title', title));
  if (desc) info.appendChild(el('div', 'settings-row-desc', desc));

  const input = document.createElement('input');
  input.className = 'input';
  input.type = type;
  input.value = value ?? '';
  if (placeholder) input.placeholder = placeholder;
  input.style.width = '100%';
  Object.entries(extraAttrs).forEach(([k, v]) => input.setAttribute(k, String(v)));
  input.setAttribute('aria-label', title);
  input.addEventListener('change', () => onCommit(type === 'number' ? Number(input.value) : input.value));
  row.append(info, input);
  return row;
}

let isLocalizingSettings = false;
let settingsHostObserver = null;

function applyLanguageLabels() {
  const dict = I18N.en;
  document.querySelectorAll('[data-i18n]').forEach((node) => {
    const k = node.getAttribute('data-i18n');
    if (k && dict[k]) node.textContent = dict[k];
  });
  const searchInput = document.getElementById('globalSettingsSearch');
  if (searchInput) {
    searchInput.placeholder = 'Search 28 tools, settings, IDs, features...';
  }
  const host = document.getElementById('settingsPanelHost');
  if (host) {
    isLocalizingSettings = true;
    try {
      localizeDomTree(host, 'en');
    } finally {
      isLocalizingSettings = false;
    }
  }
}

function setupSettingsLocalizationObserver() {
  // Settings page stays strictly English and does not run a live DOM translation observer.
}

async function persistSettings(toastMessage = '') {
  currentSettings = await saveAdvancedSettings(currentSettings);
  applyAppearanceToDocument(currentSettings);
  applyLanguageLabels();
  discoveryReport = discoverExtensionTools(currentSettings, currentStats, currentLogs);
  const countBadge = document.getElementById('sidebarToolCount');
  if (countBadge) countBadge.textContent = String(discoveryReport.actualCount);
  if (toastMessage) {
    showToast(toastMessage);
    if (currentSettings.general?.globalNotifications && currentSettings.performance?.completionNotifications) {
      compatNotify('Advance Toolkit', toastMessage);
    }
  }
}

function openSettingsMenu() {
  activeCategory = null;
  document.querySelectorAll('.nav-btn[data-cat]').forEach((btn) => {
    btn.classList.remove('active');
  });
  const menuBtn = document.getElementById('sidebarSettingsMenuBtn');
  if (menuBtn) menuBtn.classList.add('active');

  const heading = document.getElementById('settingsPageHeading');
  const lang = getEffectiveLang();
  if (heading) {
    heading.textContent = (I18N[lang] && I18N[lang].settingsMenuLabel) || 'Settings Menu';
  }
  if (window.innerWidth < 1024) {
    setSidebarOpen(false);
  }
  renderActiveCategory();
}

function switchCategory(catId, extraToolId = null) {
  if (!CATEGORY_META.some((c) => c.id === catId)) return;
  activeCategory = catId;
  if (extraToolId) selectedConfigToolId = extraToolId;

  const menuBtn = document.getElementById('sidebarSettingsMenuBtn');
  if (menuBtn) menuBtn.classList.remove('active');
  document.querySelectorAll('.nav-btn[data-cat]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.cat === catId);
  });

  const meta = CATEGORY_META.find((c) => c.id === catId);
  const heading = document.getElementById('settingsPageHeading');
  const lang = getEffectiveLang();
  if (heading && meta) {
    heading.textContent = (I18N[lang] && I18N[lang][meta.i18nKey]) || meta.label;
  }

  // Close mobile drawer when selecting on small viewports
  if (window.innerWidth < 1024) {
    setSidebarOpen(false);
  }
  renderActiveCategory();
}

function makeSectionHeader(title, desc, rightNode = null) {
  const head = el('div', 'settings-section-head');
  const left = el('div');
  left.appendChild(el('h2', 'settings-section-title', title));
  if (desc) left.appendChild(el('p', 'settings-section-sub', desc));
  head.appendChild(left);
  if (rightNode) head.appendChild(rightNode);
  return head;
}

/* ============================================================================
 * 1. GENERAL SETTINGS
 * ============================================================================ */
function renderGeneralSection(host) {
  const g = currentSettings.general;
  host.appendChild(makeSectionHeader('General Settings', 'Control extension availability, startup homepage, language, notifications, and defaults.'));

  const masterCard = el('div', 'card');
  masterCard.style.marginBottom = '16px';
  masterCard.appendChild(
    makeToggleRow(
      'Master Extension Switch (Advance Toolkit)',
      g.extensionEnabled
        ? 'Active — All enabled tools can run normally across Dashboard & background worker.'
        : 'Paused — All 28 tools are blocked from execution without losing any data.',
      g.extensionEnabled !== false,
      async (val) => {
        currentSettings.general.extensionEnabled = val;
        await persistSettings(val ? 'Advance Toolkit Master Switch: ENABLED' : 'Advance Toolkit Master Switch: PAUSED');
        renderActiveCategory();
      }
    )
  );
  const dsEnabled = currentSettings.dataSaver?.enabled ?? (g.dataSaverMode !== false);
  const openDsBtn = el('button', 'btn', 'Open Data Saver Control Center →');
  openDsBtn.type = 'button';
  openDsBtn.style.cssText = 'border-color:rgba(16,185,129,0.5);color:#6ee7b7;background:rgba(16,185,129,0.12);font-weight:700;';
  openDsBtn.addEventListener('click', () => switchCategory('data-saver'));

  masterCard.appendChild(
    makeToggleRow(
      'Data Saver Mode (Prevent MB Waste)',
      dsEnabled
        ? `Active (${currentSettings.dataSaver?.offlineFirstMode ? 'Strict Offline 0 MB' : `${currentSettings.dataSaver?.maxHtmlKb || 128} KB cap`}) — Full controls live inside the dedicated Data Saver menu.`
        : 'Off — Tools use standard fetch byte limits and shorter caches.',
      dsEnabled,
      async (val) => {
        if (!currentSettings.dataSaver) currentSettings.dataSaver = createDefaultAdvancedSettings().dataSaver;
        currentSettings.dataSaver.enabled = val;
        currentSettings.general.dataSaverMode = val;
        await persistSettings(val ? 'Data Saver Mode: ENABLED (MB protection ON)' : 'Data Saver Mode: OFF (standard limits)');
        renderActiveCategory();
      }
    )
  );
  const dsLinkRow = el('div', 'settings-row');
  dsLinkRow.style.justifyContent = 'flex-end';
  dsLinkRow.appendChild(openDsBtn);
  masterCard.appendChild(dsLinkRow);
  host.appendChild(masterCard);

  const card = el('div', 'card');
  const grid = el('div', 'settings-grid-2');

  grid.appendChild(
    makeSelectRow(
      'Default Homepage',
      'Choose which section opens first when launching Dashboard.',
      g.defaultHomepage,
      [
        { value: 'overview', label: 'Home' },
        { value: 'launcher', label: 'Tool Launcher (29 Tools)' },
        { value: 'workspace', label: 'Data Workspace' },
      ],
      async (v) => {
        currentSettings.general.defaultHomepage = v;
        await persistSettings('Default homepage preference saved.');
      }
    )
  );

  grid.appendChild(
    makeSelectRow(
      'Startup Preference',
      'Control extension behavior on browser startup.',
      g.startupBehavior,
      [
        { value: 'open_dashboard', label: 'Ready on Toolbar Click' },
        { value: 'restore_last_view', label: 'Restore Previous View' },
        { value: 'quiet_background', label: 'Quiet Background Sync' },
      ],
      async (v) => {
        currentSettings.general.startupBehavior = v;
        await persistSettings('Startup preference updated.');
      }
    )
  );

  grid.appendChild(
    makeSelectRow(
      'Interface Language',
      'Switch entire toolkit UI between System Language, English, and Bengali.',
      g.language || 'en',
      [
        { value: 'system', label: 'System Language' },
        { value: 'en', label: 'English' },
        { value: 'bn', label: 'Bengali' },
      ],
      async (v) => {
        currentSettings.general.language = v;
        const resolved = resolveLanguagePreference(v);
        const toastMsg =
          v === 'system'
            ? `Switched to System Language (${resolved === 'bn' ? 'Bengali' : 'English'}).`
            : resolved === 'bn'
              ? 'Language changed to Bengali.'
              : 'Language changed to English.';
        await persistSettings(toastMsg);
        switchCategory(activeCategory);
      }
    )
  );

  grid.appendChild(
    makeSelectRow(
      'Default Export Format',
      'Preferred file format across workspace and tool exports.',
      g.defaultExportFormat,
      [
        { value: 'xlsx', label: 'Excel (.xlsx)' },
        { value: 'csv', label: 'CSV (.csv)' },
        { value: 'json', label: 'JSON (.json)' },
        { value: 'txt', label: 'Plain Text (.txt)' },
      ],
      async (v) => {
        currentSettings.general.defaultExportFormat = v;
        currentSettings.exportFormatting.defaultFormat = v;
        await persistSettings(`Default export format set to ${v.toUpperCase()}.`);
      }
    )
  );

  grid.appendChild(
    makeToggleRow(
      'Auto Save Results',
      'Automatically persist supported tool outputs to local workspace.',
      g.autoSaveResults,
      async (v) => {
        currentSettings.general.autoSaveResults = v;
        currentSettings.automation.autoSaveResults = v;
        await persistSettings(`Auto Save Results: ${v ? 'ON' : 'OFF'}`);
      }
    )
  );

  grid.appendChild(
    makeToggleRow(
      'Auto Backup Reminder / Snapshot',
      'Track scheduled local backups safely without blocking browser sleep.',
      g.autoBackupEnabled,
      async (v) => {
        currentSettings.general.autoBackupEnabled = v;
        await persistSettings(`Auto Backup: ${v ? 'ON' : 'OFF'}`);
      }
    )
  );

  grid.appendChild(
    makeToggleRow(
      'Global Notifications',
      'Show completion feedback via browser notifications or in-app banners.',
      g.globalNotifications,
      async (v) => {
        currentSettings.general.globalNotifications = v;
        await persistSettings(`Notifications: ${v ? 'ON' : 'OFF'}`);
      }
    )
  );

  grid.appendChild(
    makeToggleRow(
      'Sound Effects',
      'Play a subtle chime on completed settings updates & actions.',
      g.soundEffects,
      async (v) => {
        currentSettings.general.soundEffects = v;
        await persistSettings(`Sound Effects: ${v ? 'ON' : 'OFF'}`);
      }
    )
  );

  grid.appendChild(
    makeToggleRow(
      'UI Animations',
      'Smooth CSS transitions (automatically honors OS reduced-motion).',
      currentSettings.appearance.animationsEnabled !== false,
      async (v) => {
        currentSettings.appearance.animationsEnabled = v;
        await persistSettings(`Animations: ${v ? 'ON' : 'OFF'}`);
      }
    )
  );

  grid.appendChild(
    makeToggleRow(
      'Compact Mode',
      'Tighter padding across cards and lists for dense workflows.',
      g.compactMode,
      async (v) => {
        currentSettings.general.compactMode = v;
        currentSettings.appearance.compactMode = v;
        await persistSettings(`Compact Mode: ${v ? 'ON' : 'OFF'}`);
      }
    )
  );

  grid.appendChild(
    makeToggleRow(
      'Duplicate Detection',
      'Enable automatic duplicate detection during cleaning & exports.',
      g.duplicateDetection,
      async (v) => {
        currentSettings.general.duplicateDetection = v;
        await persistSettings(`Duplicate Detection: ${v ? 'ON' : 'OFF'}`);
      }
    )
  );

  grid.appendChild(
    makeToggleRow(
      'Delete Confirmation Prompts',
      'Require explicit confirmation before deleting records or clearing history.',
      g.confirmDelete,
      async (v) => {
        currentSettings.general.confirmDelete = v;
        await persistSettings(`Delete Confirmation: ${v ? 'ON' : 'OFF'}`);
      }
    )
  );

  card.appendChild(grid);
  host.appendChild(card);

  // Also include Global Extra Button Controls
  const featCard = el('div', 'card');
  featCard.style.marginTop = '16px';
  featCard.appendChild(el('h3', '', 'Home & Shared Toolbar Controls'));
  const subDesc = el('p', '', 'Global defaults for optional buttons inside tools and overview analytics.');
  subDesc.style.fontSize = '12.5px';
  subDesc.style.color = 'var(--text-muted)';
  subDesc.style.margin = '2px 0 12px';
  featCard.appendChild(subDesc);

  const featGrid = el('div', 'settings-grid-2');
  const featureMeta = [
    ['showHomeAnalytics', 'Home Page Analytics & Activity', 'Show category chart, 7-day trend & recent activity on Dashboard Overview.'],
    ['showSaveToWorkspaceBtn', 'Save to Workspace Buttons', 'Display "Save to Workspace" button inside supported toolbars.'],
    ['showCopyExcelBtn', 'Copy for Excel (TSV) Buttons', 'Display one-click Excel TSV copy buttons inside tool outputs.'],
    ['showExportFileBtns', 'File Export Buttons (CSV / TXT / PDF)', 'Display CSV, TXT, and PDF download buttons in tool toolbars.'],
    ['showResultFilterBars', 'In-Tool Result Filter Bars', 'Display secondary search & filter bars inside tool output panels.'],
    ['stripPlusFromPhoneCopy', 'Strip "+" on Phone Copy', 'Automatically strip leading "+" when copying phone numbers.'],
  ];
  featureMeta.forEach(([key, title, desc]) => {
    const val = currentSettings.featureToggles[key] !== false;
    featGrid.appendChild(
      makeToggleRow(title, desc, val, async (checked) => {
        currentSettings.featureToggles[key] = checked;
        await persistSettings(`${title}: ${checked ? 'ON' : 'OFF'}`);
      })
    );
  });
  featCard.appendChild(featGrid);
  host.appendChild(featCard);
}

/* ============================================================================
 * 2. TOOL MANAGEMENT CENTER (ALL 28 DETECTED TOOLS)
 * ============================================================================ */
function renderToolsSection(host) {
  const tools = discoveryReport.tools;
  const enabledCount = tools.filter((t) => t.enabled).length;

  const actionsWrap = el('div', '');
  actionsWrap.style.display = 'flex';
  actionsWrap.style.gap = '8px';
  actionsWrap.style.flexWrap = 'wrap';

  const enableAllBtn = el('button', 'btn btn-primary', 'Enable All');
  enableAllBtn.type = 'button';
  enableAllBtn.addEventListener('click', async () => {
    for (const t of tools) currentSettings.enabledTools[t.id] = true;
    await persistSettings(`All ${tools.length} tools are now enabled.`);
    renderActiveCategory();
  });

  const disableAllBtn = el('button', 'btn btn-danger', 'Disable All');
  disableAllBtn.type = 'button';
  disableAllBtn.addEventListener('click', async () => {
    const ok = await openConfirmDialog({
      title: `Disable All ${tools.length} Tools?`,
      body: 'Disabling all tools stops their processing functions until re-enabled. Your saved data, configurations, and source modules are never deleted.',
      acceptLabel: 'Disable All Tools',
    });
    if (!ok) return;
    for (const t of tools) currentSettings.enabledTools[t.id] = false;
    await persistSettings('All tools have been disabled.');
    renderActiveCategory();
  });

  actionsWrap.append(enableAllBtn, disableAllBtn);

  host.appendChild(
    makeSectionHeader(
      'Tool Management Center',
      `${enabledCount} of ${tools.length} discovered tools active · ${discoveryReport.discrepancyNote}`,
      actionsWrap
    )
  );

  // Filter & Sort Toolbar
  const toolbarCard = el('div', 'card');
  toolbarCard.style.marginBottom = '14px';
  const tb = el('div', 'settings-tool-toolbar');

  const searchInp = document.createElement('input');
  searchInp.className = 'input';
  searchInp.type = 'search';
  searchInp.style.flex = '1';
  searchInp.style.minWidth = '220px';
  searchInp.placeholder = 'Search actual tool name, ID, or description...';
  searchInp.value = toolSearchQuery;
  searchInp.addEventListener('input', () => {
    toolSearchQuery = searchInp.value;
    renderToolsList();
  });

  const catSel = document.createElement('select');
  catSel.className = 'select';
  catSel.style.width = 'auto';
  ['All', 'Link Research', 'Website Research', 'Business Research', 'Data Management', 'Security & Auth'].forEach((c) => {
    const o = document.createElement('option');
    o.value = c;
    o.textContent = c === 'All' ? 'All Categories' : c;
    if (c === toolCatFilter) o.selected = true;
    catSel.appendChild(o);
  });
  catSel.addEventListener('change', () => {
    toolCatFilter = catSel.value;
    renderToolsList();
  });

  const stateSel = document.createElement('select');
  stateSel.className = 'select';
  stateSel.style.width = 'auto';
  [
    ['all', 'Status: All'],
    ['enabled', 'Enabled Only'],
    ['disabled', 'Disabled Only'],
  ].forEach(([val, lbl]) => {
    const o = document.createElement('option');
    o.value = val;
    o.textContent = lbl;
    if (val === toolStateFilter) o.selected = true;
    stateSel.appendChild(o);
  });
  stateSel.addEventListener('change', () => {
    toolStateFilter = stateSel.value;
    renderToolsList();
  });

  const sortSel = document.createElement('select');
  sortSel.className = 'select';
  sortSel.style.width = 'auto';
  [
    ['default', 'Sort: Default Order'],
    ['name', 'Sort: Name (A–Z)'],
    ['usage', 'Sort: Most Used'],
    ['recent', 'Sort: Recently Used'],
  ].forEach(([val, lbl]) => {
    const o = document.createElement('option');
    o.value = val;
    o.textContent = lbl;
    if (val === toolSortMode) o.selected = true;
    sortSel.appendChild(o);
  });
  sortSel.addEventListener('change', () => {
    toolSortMode = sortSel.value;
    renderToolsList();
  });

  tb.append(searchInp, catSel, stateSel, sortSel);
  toolbarCard.appendChild(tb);
  host.appendChild(toolbarCard);

  const listHost = el('div');
  listHost.style.display = 'flex';
  listHost.style.flexDirection = 'column';
  listHost.style.gap = '12px';
  host.appendChild(listHost);

  function renderToolsList() {
    listHost.innerHTML = '';
    const q = toolSearchQuery.trim().toLowerCase();
    let list = tools.filter((t) => {
      if (toolCatFilter !== 'All' && t.category !== toolCatFilter) return false;
      if (toolStateFilter === 'enabled' && !t.enabled) return false;
      if (toolStateFilter === 'disabled' && t.enabled) return false;
      if (q) {
        return (
          t.name.toLowerCase().includes(q) ||
          t.id.toLowerCase().includes(q) ||
          t.shortDesc.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q)
        );
      }
      return true;
    });

    if (toolSortMode === 'name') {
      list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    } else if (toolSortMode === 'usage') {
      list = [...list].sort((a, b) => b.usageCount - a.usageCount || a.orderIndex - b.orderIndex);
    } else if (toolSortMode === 'recent') {
      list = [...list].sort((a, b) => {
        const ta = a.lastUsedAt ? new Date(a.lastUsedAt).getTime() : 0;
        const tbVal = b.lastUsedAt ? new Date(b.lastUsedAt).getTime() : 0;
        return tbVal - ta || a.orderIndex - b.orderIndex;
      });
    }

    if (!list.length) {
      const empty = el('div', 'card', 'No tools match your search or filter criteria.');
      empty.style.textAlign = 'center';
      empty.style.color = 'var(--text-muted)';
      listHost.appendChild(empty);
      return;
    }

    for (const tool of list) {
      const card = el('div', 'settings-tool-card');
      const top = el('div', 'settings-tool-card-top');

      const left = el('div');
      left.style.display = 'flex';
      left.style.gap = '12px';
      left.style.flex = '1';
      left.style.minWidth = '240px';

      const iconWrap = el('div', 'tool-icon-badge');
      if (tool.enabled) {
        applyGlowBadgeStyle(iconWrap, tool.id, tool.accent);
      } else {
        iconWrap.style.background = '#64748b';
        iconWrap.style.opacity = '0.55';
      }
      iconWrap.style.color = '#ffffff';
      iconWrap.style.flexShrink = '0';
      iconWrap.appendChild(createToolSvgElement(tool.id, 18));

      const body = el('div');
      body.style.flex = '1';
      body.style.minWidth = '0';

      const titleEl = el('div', '', tool.name);
      titleEl.style.fontSize = '15px';
      titleEl.style.fontWeight = '700';

      const metaLine = el('div', 'settings-tool-card-meta');
      const statusTxt = el('span', '', tool.enabled ? 'Active' : 'Disabled');
      statusTxt.style.color = tool.enabled ? 'var(--success)' : 'var(--text-muted)';
      statusTxt.style.fontWeight = '700';

      const lastUsedLabel = tool.lastUsedAt ? new Date(tool.lastUsedAt).toLocaleString() : 'Never used yet';
      metaLine.append(
        el('span', '', tool.category),
        el('span', '', '·'),
        statusTxt,
        el('span', '', '·'),
        el('span', '', `Runs: ${tool.usageCount}`),
        el('span', '', '·'),
        el('span', '', `Last used: ${lastUsedLabel}`)
      );
      if (AI_MODE_TOOL_ID_SET.has(tool.id)) {
        const aiActive = isAiModeEnabledForTool(currentSettings, tool.id);
        const aiSpan = el('span', '', `AI Mode: ${aiActive ? 'ON' : 'OFF'}`);
        aiSpan.style.fontWeight = '700';
        aiSpan.style.color = aiActive ? '#4F46E5' : 'var(--text-muted)';
        metaLine.append(el('span', '', '·'), aiSpan);
      }

      const descEl = el('p', '', tool.shortDesc);
      descEl.style.fontSize = '12.5px';
      descEl.style.color = 'var(--text-secondary)';
      descEl.style.marginTop = '4px';

      const metaTech = el(
        'div',
        '',
        `ID: ${tool.id} · Exports: ${tool.exportFormats.map((x) => x.toUpperCase()).join('/')} · Permissions: ${tool.permissions.join(', ')}`
      );
      metaTech.style.fontSize = '11.5px';
      metaTech.style.color = 'var(--text-muted)';
      metaTech.style.marginTop = '4px';

      body.append(titleEl, metaLine, descEl, metaTech);
      left.append(iconWrap, body);

      const right = el('div');
      right.style.display = 'flex';
      right.style.alignItems = 'center';
      right.style.gap = '10px';
      right.style.flexWrap = 'wrap';

      const cfgBtn = el('button', 'btn', 'Configure');
      cfgBtn.type = 'button';
      cfgBtn.addEventListener('click', () => switchCategory('tool-config', tool.id));

      const resetBtn = el('button', 'btn', 'Reset');
      resetBtn.type = 'button';
      resetBtn.addEventListener('click', async () => {
        delete currentSettings.toolConfigs[tool.id];
        delete currentSettings.toolFeatureOverrides[tool.id];
        currentSettings.enabledTools[tool.id] = true;
        await persistSettings(`${tool.name}: configuration reset to defaults.`);
        renderActiveCategory();
      });

      const sw = el('label', 'switch');
      const swInp = document.createElement('input');
      swInp.type = 'checkbox';
      swInp.checked = tool.enabled;
      swInp.setAttribute('aria-label', `Enable or disable ${tool.name}`);
      swInp.addEventListener('change', async () => {
        currentSettings.enabledTools[tool.id] = swInp.checked;
        await persistSettings(swInp.checked ? tool.whenEnabled : tool.whenDisabled);
        renderActiveCategory();
      });
      sw.append(swInp, el('span', 'slider'));

      right.append(cfgBtn, resetBtn, sw);
      top.append(left, right);
      card.appendChild(top);
      listHost.appendChild(card);
    }
  }

  renderToolsList();
}

/* ============================================================================
 * 3. INDIVIDUAL TOOL CONFIGURATION (AUTOMATIC CONDITIONAL SCHEMAS)
 * ============================================================================ */
function renderIndividualToolConfigSection(host) {
  const tools = discoveryReport.tools;
  let activeTool = tools.find((t) => t.id === selectedConfigToolId) || tools[0];
  if (!activeTool) return;
  selectedConfigToolId = activeTool.id;

  const picker = document.createElement('select');
  picker.className = 'select';
  picker.style.minWidth = '280px';
  tools.forEach((t) => {
    const o = document.createElement('option');
    o.value = t.id;
    o.textContent = `${t.orderIndex}. ${t.name} (${t.category})`;
    if (t.id === selectedConfigToolId) o.selected = true;
    picker.appendChild(o);
  });
  picker.addEventListener('change', () => {
    selectedConfigToolId = picker.value;
    renderActiveCategory();
  });

  host.appendChild(
    makeSectionHeader(
      'Individual Tool Configuration',
      'Options below are dynamically generated from each tool’s detected capabilities and source code.',
      picker
    )
  );

  // Selected Tool Summary Header Card
  const headCard = el('div', 'card');
  headCard.style.marginBottom = '16px';
  const topRow = el('div', 'settings-tool-card-top');

  const left = el('div');
  left.style.display = 'flex';
  left.style.gap = '12px';
  const iconBox = el('div', 'tool-icon-badge');
  applyGlowBadgeStyle(iconBox, activeTool.id, activeTool.accent);
  iconBox.style.color = '#fff';
  iconBox.appendChild(createToolSvgElement(activeTool.id, 18));

  const titleWrap = el('div');
  const h3 = el('h3', '', activeTool.name);
  h3.style.fontSize = '16px';
  h3.style.fontWeight = '800';
  const sub = el('p', '', `${activeTool.whatItDoes}`);
  sub.style.fontSize = '12.5px';
  sub.style.color = 'var(--text-secondary)';
  sub.style.marginTop = '4px';
  const infoMeta = el(
    'div',
    'settings-tool-card-meta',
    `ID: ${activeTool.id} · Storage: ${activeTool.storageIdentifier} · Module: ${activeTool.modulePath} · Runs: ${activeTool.usageCount}`
  );
  infoMeta.style.marginTop = '6px';
  titleWrap.append(h3, sub, infoMeta);
  left.append(iconBox, titleWrap);

  const btnGroup = el('div');
  btnGroup.style.display = 'flex';
  btnGroup.style.gap = '8px';
  btnGroup.style.flexWrap = 'wrap';

  const exportSingleBtn = el('button', 'btn', 'Export Tool Config');
  exportSingleBtn.type = 'button';
  exportSingleBtn.addEventListener('click', async () => {
    const bundle = buildSafeExportBundle(currentSettings, { scope: 'tool', toolId: activeTool.id });
    const json = JSON.stringify(bundle, null, 2);
    compatDownloadBlob(`${activeTool.id}-config.json`, json, 'application/json');
    await recordBackupHistoryEntry({
      type: 'Single Tool Config',
      scope: activeTool.name,
      sizeBytes: json.length,
    });
    showToast(`Exported settings for ${activeTool.name}.`);
  });

  const resetSingleBtn = el('button', 'btn btn-danger', 'Reset Tool Config');
  resetSingleBtn.type = 'button';
  resetSingleBtn.addEventListener('click', async () => {
    delete currentSettings.toolConfigs[activeTool.id];
    delete currentSettings.toolFeatureOverrides[activeTool.id];
    await persistSettings(`Reset conditional configuration for ${activeTool.name}.`);
    renderActiveCategory();
  });

  btnGroup.append(exportSingleBtn, resetSingleBtn);
  topRow.append(left, btnGroup);
  headCard.appendChild(topRow);
  host.appendChild(headCard);

  // Render Conditional Sections
  const sections = new Map();
  for (const field of activeTool.configSchema) {
    if (!sections.has(field.section)) sections.set(field.section, []);
    sections.get(field.section).push(field);
  }

  for (const [secName, fields] of sections.entries()) {
    const secCard = el('div', 'card');
    secCard.style.marginBottom = '14px';
    const secH = el('h3', '', secName);
    secH.style.fontSize = '14px';
    secH.style.fontWeight = '700';
    secH.style.marginBottom = '10px';
    secCard.appendChild(secH);

    const grid = el('div', 'settings-grid-2');
    for (const field of fields) {
      const currentVal = activeTool.currentConfig[field.key];
      if (field.type === 'boolean') {
        grid.appendChild(
          makeToggleRow(field.label, '', currentVal !== false, async (val) => {
            if (!currentSettings.toolConfigs[activeTool.id]) currentSettings.toolConfigs[activeTool.id] = {};
            currentSettings.toolConfigs[activeTool.id][field.key] = val;
            if (Object.prototype.hasOwnProperty.call(DEFAULT_FEATURE_TOGGLES, field.key)) {
              if (!currentSettings.toolFeatureOverrides[activeTool.id]) currentSettings.toolFeatureOverrides[activeTool.id] = {};
              currentSettings.toolFeatureOverrides[activeTool.id][field.key] = val;
            }
            await persistSettings(`${activeTool.name}: ${field.label} ${val ? 'ON' : 'OFF'}`);
          })
        );
      } else if (field.type === 'select') {
        grid.appendChild(
          makeSelectRow(field.label, '', currentVal, field.options, async (val) => {
            if (!currentSettings.toolConfigs[activeTool.id]) currentSettings.toolConfigs[activeTool.id] = {};
            currentSettings.toolConfigs[activeTool.id][field.key] = val;
            await persistSettings(`${activeTool.name}: ${field.label} updated.`);
          })
        );
      } else if (field.type === 'text') {
        grid.appendChild(
          makeInputRow(field.label, '', 'text', currentVal || '', field.placeholder || '', async (val) => {
            if (!currentSettings.toolConfigs[activeTool.id]) currentSettings.toolConfigs[activeTool.id] = {};
            currentSettings.toolConfigs[activeTool.id][field.key] = val;
            await persistSettings(`${activeTool.name}: ${field.label} saved.`);
          })
        );
      } else if (field.type === 'multiselect') {
        const box = el('div', 'settings-row');
        box.style.flexDirection = 'column';
        box.style.alignItems = 'flex-start';
        box.appendChild(el('div', 'settings-row-title', field.label));
        const checksWrap = el('div');
        checksWrap.style.display = 'flex';
        checksWrap.style.flexWrap = 'wrap';
        checksWrap.style.gap = '10px';
        checksWrap.style.marginTop = '6px';
        const selectedArr = Array.isArray(currentVal) ? [...currentVal] : [...(field.defaultValue || [])];
        for (const opt of field.options) {
          const lbl = el('label');
          lbl.style.display = 'inline-flex';
          lbl.style.alignItems = 'center';
          lbl.style.gap = '6px';
          lbl.style.fontSize = '12.5px';
          lbl.style.cursor = 'pointer';
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.checked = selectedArr.includes(opt);
          cb.addEventListener('change', async () => {
            const set = new Set(Array.isArray(activeTool.currentConfig[field.key]) ? activeTool.currentConfig[field.key] : field.defaultValue);
            if (cb.checked) set.add(opt);
            else set.delete(opt);
            if (!currentSettings.toolConfigs[activeTool.id]) currentSettings.toolConfigs[activeTool.id] = {};
            currentSettings.toolConfigs[activeTool.id][field.key] = Array.from(set);
            await persistSettings(`${activeTool.name}: updated ${field.label}.`);
          });
          lbl.append(cb, document.createTextNode(opt));
          checksWrap.appendChild(lbl);
        }
        box.appendChild(checksWrap);
        grid.appendChild(box);
      }
    }
    secCard.appendChild(grid);
    host.appendChild(secCard);
  }

  // Orphaned Configurations Preservation Panel (if any removed tool IDs exist)
  const orphans = discoveryReport.orphanedIds || [];
  if (orphans.length > 0) {
    const orphCard = el('div', 'card');
    orphCard.appendChild(el('h3', '', `Orphaned Tool Configurations (${orphans.length})`));
    orphCard.appendChild(el('p', 'settings-row-desc', 'Configurations from tools not currently in the active registry are preserved here until you remove them.'));
    orphans.forEach((oid) => {
      const row = el('div', 'settings-row');
      row.style.marginTop = '8px';
      row.appendChild(el('div', 'settings-row-title', oid));
      const delBtn = el('button', 'btn btn-danger', 'Purge Orphan Config');
      delBtn.type = 'button';
      delBtn.addEventListener('click', async () => {
        delete currentSettings.orphanedConfigs[oid];
        delete currentSettings.toolConfigs[oid];
        await persistSettings(`Removed orphaned config for ${oid}.`);
        renderActiveCategory();
      });
      row.appendChild(delBtn);
      orphCard.appendChild(row);
    });
    host.appendChild(orphCard);
  }
}

/* ============================================================================
 * 4. APPEARANCE, 6 UNIFIED THEMES & CUSTOM BANNER STUDIO
 * ============================================================================ */
function renderAppearanceSection(host) {
  const app = currentSettings.appearance;
  const activeUiThemeId = app.uiTheme || 'neon-blue';
  const activePreset = resolveUiThemePreset(activeUiThemeId);

  const saveThemeBtnTop = el('button', 'btn btn-primary', 'Save Theme');
  saveThemeBtnTop.type = 'button';
  saveThemeBtnTop.addEventListener('click', async () => {
    const p = resolveUiThemePreset(currentSettings.appearance.uiTheme || 'neon-blue');
    currentSettings.appearance.themeMode = p.mode;
    currentSettings.theme = p.mode;
    await persistSettings(`Saved "${p.name}" theme across all extension views!`);
    renderActiveCategory();
  });

  host.appendChild(
    makeSectionHeader(
      'Appearance, Themes & Cosmic Banners',
      'Pick from 14 unified themes (including 8 exclusive Cosmic Pro themes) or configure a Custom Hero Banner.',
      saveThemeBtnTop
    )
  );

  // 1. Unified 6 Global Themes Gallery
  const galleryCard = el('div', 'card');
  galleryCard.style.marginBottom = '16px';
  const galHead = el('div', '');
  galHead.style.display = 'flex';
  galHead.style.alignItems = 'center';
  galHead.style.justifyContent = 'space-between';
  galHead.style.gap = '10px';
  galHead.style.flexWrap = 'wrap';
  galHead.style.marginBottom = '12px';

  const galMeta = el('div', '');
  galMeta.appendChild(el('h3', '', '6 Unified Global Themes'));
  galMeta.appendChild(
    el('div', 'settings-row-desc', `Active Theme: ${activePreset.name} (${activePreset.badge})`)
  );
  const saveThemeBtnBottom = el('button', 'btn btn-primary', 'Save Theme');
  saveThemeBtnBottom.type = 'button';
  saveThemeBtnBottom.addEventListener('click', async () => {
    const p = resolveUiThemePreset(currentSettings.appearance.uiTheme || 'neon-blue');
    currentSettings.appearance.themeMode = p.mode;
    currentSettings.theme = p.mode;
    await persistSettings(`Saved "${p.name}" theme persistently.`);
    renderActiveCategory();
  });
  galHead.append(galMeta, saveThemeBtnBottom);
  galleryCard.appendChild(galHead);

  const gGrid = el('div', 'theme-gallery-grid');
  UI_THEME_PRESETS.forEach((preset) => {
    const isActive = activeUiThemeId === preset.id;
    const cardWrap = el('div', `theme-thumb-card${isActive ? ' is-selected' : ''}`);

    // Miniature dashboard thumbnail
    const mini = el('div', 'theme-mini-preview');
    mini.style.background = preset.thumbBg;

    const mSide = el('div', 'theme-mini-side');
    mSide.style.background = preset.thumbSidebar;
    const d1 = el('div', 'theme-mini-dot');
    d1.style.background = preset.accent;
    const d2 = el('div', 'theme-mini-dot');
    d2.style.background = preset.thumbBorder;
    d2.style.opacity = '0.4';
    const d3 = el('div', 'theme-mini-dot');
    d3.style.background = preset.thumbBorder;
    d3.style.opacity = '0.28';
    mSide.append(d1, d2, d3);

    const mMain = el('div', 'theme-mini-main');
    const mSearch = el('div', 'theme-mini-search');
    mSearch.style.background = preset.thumbCard;
    mSearch.style.border = `1px solid ${preset.thumbBorder}`;
    const mBanner = el('div', '');
    mBanner.style.height = '18px';
    mBanner.style.borderRadius = '5px';
    mBanner.style.background = preset.previewGradient;
    const mCards = el('div', 'theme-mini-cards');
    for (let i = 0; i < 3; i++) {
      const mc = el('div', 'theme-mini-card');
      mc.style.background = preset.thumbCard;
      mc.style.borderColor = `${preset.thumbBorder}66`;
      mCards.appendChild(mc);
    }
    mMain.append(mSearch, mBanner, mCards);
    mini.append(mSide, mMain);

    const infoWrap = el('div', '');
    const titleRow = el('div', '');
    titleRow.style.display = 'flex';
    titleRow.style.alignItems = 'center';
    titleRow.style.justifyContent = 'space-between';
    titleRow.style.gap = '6px';
    const tName = el('div', 'settings-row-title', `${preset.badge}: ${preset.name}`);
    tName.style.fontSize = '12.5px';
    titleRow.appendChild(tName);
    if (isActive) {
      const badge = el('span', 'badge-pill', 'Active');
      titleRow.appendChild(badge);
    }
    const sub = el('div', 'settings-row-desc', preset.subtitle);
    sub.style.fontSize = '11px';
    sub.style.marginTop = '3px';
    infoWrap.append(titleRow, sub);

    const applyBtn = el(
      'button',
      `btn ${isActive ? 'btn-success' : 'btn-primary'}`,
      isActive ? 'Applied' : 'Apply Theme'
    );
    applyBtn.type = 'button';
    applyBtn.style.width = '100%';
    applyBtn.addEventListener('click', async () => {
      currentSettings.appearance.uiTheme = preset.id;
      currentSettings.appearance.themeMode = preset.mode;
      currentSettings.theme = preset.mode;
      currentSettings.appearance.accentColor = preset.accent;
      currentSettings.appearance.primaryColor = preset.accent;
      await persistSettings(`Applied ${preset.name} theme across all screens.`);
      renderActiveCategory();
    });

    cardWrap.append(mini, infoWrap, applyBtn);
    gGrid.appendChild(cardWrap);
  });

  galleryCard.appendChild(gGrid);
  host.appendChild(galleryCard);

  // 1b. Recent Activity Card Themes (6 Separate Selectable Designs)
  const actThemeCfg = app.recentActivityTheme || 'auto';
  const resolvedActTheme = resolveRecentActivityTheme(actThemeCfg, activeUiThemeId);
  const raCard = el('div', 'card');
  raCard.style.marginBottom = '16px';

  const raHead = el('div', '');
  raHead.style.display = 'flex';
  raHead.style.alignItems = 'center';
  raHead.style.justifyContent = 'space-between';
  raHead.style.gap = '10px';
  raHead.style.flexWrap = 'wrap';
  raHead.style.marginBottom = '12px';

  const raMeta = el('div', '');
  raMeta.appendChild(el('h3', '', 'Recent Activity Card Themes (6 Separate Designs)'));
  raMeta.appendChild(
    el(
      'div',
      'settings-row-desc',
      actThemeCfg === 'auto'
        ? `Mode: Auto-Synced with Global Theme (${resolvedActTheme.name})`
        : `Locked Activity Theme: ${resolvedActTheme.name}`
    )
  );

  const raActions = el('div', '');
  raActions.style.display = 'flex';
  raActions.style.alignItems = 'center';
  raActions.style.gap = '8px';
  raActions.style.flexWrap = 'wrap';

  const syncBtn = el(
    'button',
    `btn ${actThemeCfg === 'auto' ? 'btn-success' : ''}`,
    actThemeCfg === 'auto' ? 'Synced with Global Theme' : 'Sync with Global Theme'
  );
  syncBtn.type = 'button';
  syncBtn.addEventListener('click', async () => {
    currentSettings.appearance.recentActivityTheme = 'auto';
    await persistSettings('Recent Activity card now syncs with your Global Theme.');
    renderActiveCategory();
  });

  const saveActBtn = el('button', 'btn btn-primary', 'Save Activity Theme');
  saveActBtn.type = 'button';
  saveActBtn.addEventListener('click', async () => {
    const mode = currentSettings.appearance.recentActivityTheme || 'auto';
    const label =
      mode === 'auto'
        ? 'Sync with Global Theme'
        : resolveRecentActivityTheme(mode, activeUiThemeId).name;
    await persistSettings(`Saved Recent Activity theme (${label}) persistently.`);
    renderActiveCategory();
  });

  raActions.append(syncBtn, saveActBtn);
  raHead.append(raMeta, raActions);
  raCard.appendChild(raHead);

  const raGrid = el('div', 'theme-gallery-grid');
  RECENT_ACTIVITY_THEMES.forEach((preset) => {
    const isLocked = actThemeCfg === preset.id;
    const isSyncedMatch = actThemeCfg === 'auto' && resolvedActTheme.id === preset.id;
    const isSplit =
      preset.layout === 'split-clock' ||
      preset.layout === 'split-bell' ||
      preset.layout === 'split-checklist' ||
      preset.layout === 'split-wave';

    const cardWrap = el('div', `theme-thumb-card${isLocked ? ' is-selected' : ''}`);

    // Miniature visual preview matching the Recent Activity card style
    const mini = el('div', '');
    mini.style.height = '86px';
    mini.style.width = '100%';
    mini.style.borderRadius = '10px';
    mini.style.padding = '8px';
    mini.style.display = 'flex';
    mini.style.flexDirection = 'column';
    mini.style.justifyContent = 'space-between';
    mini.style.background = preset.cardBg;
    mini.style.border = `1px solid ${preset.borderColor}`;
    mini.style.overflow = 'hidden';

    const mHead = el('div', '');
    mHead.style.display = 'flex';
    mHead.style.alignItems = 'center';
    mHead.style.justifyContent = 'space-between';
    const mTitle = el('span', '', 'Recent Activity');
    mTitle.style.fontSize = '9px';
    mTitle.style.fontWeight = '800';
    mTitle.style.color = preset.isLight ? '#0f172a' : '#ffffff';
    const mBtn = el('span', '', 'View All');
    mBtn.style.fontSize = '7.5px';
    mBtn.style.fontWeight = '700';
    mBtn.style.padding = '2px 6px';
    mBtn.style.borderRadius = '4px';
    mBtn.style.background = preset.buttonBg;
    mBtn.style.color = preset.buttonText;
    mHead.append(mTitle, mBtn);

    const mBody = el('div', '');
    mBody.style.display = 'flex';
    mBody.style.alignItems = 'center';
    mBody.style.gap = '6px';
    mBody.style.flex = '1';
    mBody.style.marginTop = '5px';

    if (isSplit) {
      const mArt = el(
        'div',
        '',
        preset.layout === 'split-clock'
          ? 'CLK'
          : preset.layout === 'split-bell'
            ? 'BELL'
            : preset.layout === 'split-checklist'
              ? 'CHK'
              : 'WAVE'
      );
      mArt.style.width = '36px';
      mArt.style.height = '42px';
      mArt.style.borderRadius = '7px';
      mArt.style.display = 'flex';
      mArt.style.alignItems = 'center';
      mArt.style.justifyContent = 'center';
      mArt.style.fontSize = '8px';
      mArt.style.fontWeight = '800';
      mArt.style.color = preset.accentHex;
      mArt.style.background = preset.isLight ? 'rgba(59,130,246,0.14)' : 'rgba(255,255,255,0.08)';
      mArt.style.border = `1px solid ${preset.borderColor}`;
      mArt.style.flexShrink = '0';
      mBody.appendChild(mArt);
    }

    const mRows = el('div', '');
    mRows.style.flex = '1';
    mRows.style.display = 'flex';
    mRows.style.flexDirection = 'column';
    mRows.style.gap = '4px';
    for (let i = 0; i < 3; i++) {
      const r = el('div', '');
      r.style.display = 'flex';
      r.style.alignItems = 'center';
      r.style.gap = '4px';
      const dot = el('span', '');
      dot.style.width = '5px';
      dot.style.height = '5px';
      dot.style.borderRadius = '999px';
      dot.style.background = preset.dotColor;
      const bar = el('div', '');
      bar.style.flex = '1';
      bar.style.height = '9px';
      bar.style.borderRadius = '4px';
      bar.style.background = preset.rowBg;
      bar.style.border = `1px solid ${preset.isLight ? 'rgba(147,197,253,0.75)' : 'rgba(255,255,255,0.14)'}`;
      r.append(dot, bar);
      mRows.appendChild(r);
    }
    mBody.appendChild(mRows);
    mini.append(mHead, mBody);

    const infoWrap = el('div', '');
    const titleRow = el('div', '');
    titleRow.style.display = 'flex';
    titleRow.style.alignItems = 'center';
    titleRow.style.justifyContent = 'space-between';
    titleRow.style.gap = '6px';
    const tName = el('div', 'settings-row-title', `${preset.badge}: ${preset.name}`);
    tName.style.fontSize = '12.5px';
    titleRow.appendChild(tName);
    if (isLocked) {
      titleRow.appendChild(el('span', 'badge-pill', 'Locked'));
    } else if (isSyncedMatch) {
      titleRow.appendChild(el('span', 'badge-pill', 'Synced'));
    }
    const sub = el('div', 'settings-row-desc', preset.subtitle);
    sub.style.fontSize = '11px';
    sub.style.marginTop = '3px';
    infoWrap.append(titleRow, sub);

    const applyBtn = el(
      'button',
      `btn ${isLocked ? 'btn-success' : 'btn-primary'}`,
      isLocked ? 'Applied' : 'Apply Activity Theme'
    );
    applyBtn.type = 'button';
    applyBtn.style.width = '100%';
    applyBtn.addEventListener('click', async () => {
      currentSettings.appearance.recentActivityTheme = preset.id;
      await persistSettings(`Recent Activity card set to ${preset.name}.`);
      renderActiveCategory();
    });

    cardWrap.append(mini, infoWrap, applyBtn);
    raGrid.appendChild(cardWrap);
  });

  raCard.appendChild(raGrid);
  host.appendChild(raCard);

  // 2. Custom Banner Studio
  const bannerCfg = {
    enabled: Boolean(app.customBanner?.enabled),
    imageDataUrl: app.customBanner?.imageDataUrl || '',
    imageUrl: app.customBanner?.imageUrl || '',
    headline: app.customBanner?.headline || 'Welcome to Your Advance Toolkit',
    tagline: app.customBanner?.tagline || 'Custom Workspace Banner',
    description:
      app.customBanner?.description ||
      'Everything you need to research, extract, verify, and manage business data in one place.',
  };

  const bannerCard = el('div', 'card');
  bannerCard.style.marginBottom = '16px';
  const bHead = el('div', '');
  bHead.style.display = 'flex';
  bHead.style.alignItems = 'center';
  bHead.style.justifyContent = 'space-between';
  bHead.style.gap = '12px';
  bHead.style.marginBottom = '12px';
  const bInfo = el('div', '');
  bInfo.appendChild(el('h3', '', 'Custom Hero Banner'));
  bInfo.appendChild(
    el('div', 'settings-row-desc', 'Upload your own banner image or paste an image URL to replace the Home hero slides.')
  );
  bHead.appendChild(bInfo);
  bannerCard.appendChild(bHead);

  bannerCard.appendChild(
    makeToggleRow(
      'Enable Custom Banner on Home',
      'When ON, your custom banner renders on the Home screen.',
      bannerCfg.enabled,
      async (v) => {
        currentSettings.appearance.customBanner = { ...bannerCfg, enabled: v };
        await persistSettings(`Custom Banner: ${v ? 'ON' : 'OFF'}`);
        renderActiveCategory();
      }
    )
  );

  // Live Preview Strip
  const bPrev = el('div', 'hero-carousel');
  bPrev.style.marginTop = '12px';
  bPrev.style.background = activePreset.previewGradient;
  const offlineOnly = app.offlineAssetsOnly !== false;
  const rawBannerUrl = (bannerCfg.imageUrl || '').trim();
  const safeBannerUrl = rawBannerUrl && !(offlineOnly && isRemoteBannerUrl(rawBannerUrl)) ? rawBannerUrl : '';
  const imgSrc = bannerCfg.imageDataUrl || safeBannerUrl;
  if (imgSrc) {
    const imgEl = document.createElement('img');
    imgEl.src = imgSrc;
    imgEl.alt = 'Custom Banner Preview';
    imgEl.loading = 'lazy';
    imgEl.decoding = 'async';
    imgEl.referrerPolicy = 'no-referrer';
    imgEl.className = 'hero-custom-bg';
    const scrim = el('div', 'hero-custom-scrim');
    bPrev.append(imgEl, scrim);
  } else if (bannerCfg.hasLocalImage) {
    loadBannerImageFromIDB().then((cached) => {
      if (!cached || bPrev.querySelector('img.hero-custom-bg')) return;
      const imgEl = document.createElement('img');
      imgEl.src = cached;
      imgEl.alt = 'Custom Banner Preview';
      imgEl.loading = 'lazy';
      imgEl.decoding = 'async';
      imgEl.className = 'hero-custom-bg';
      const scrim = el('div', 'hero-custom-scrim');
      bPrev.prepend(imgEl, scrim);
    });
  }
  const bPrevIn = el('div', 'hero-carousel-inner');
  const bPrevCol = el('div', '');
  bPrevCol.append(
    el('div', 'hero-carousel-kicker', bannerCfg.tagline || 'Custom Workspace Banner'),
    el('div', 'hero-carousel-title', bannerCfg.headline || 'Welcome to Your Advance Toolkit'),
    el('div', 'hero-carousel-desc', bannerCfg.description)
  );
  bPrevIn.appendChild(bPrevCol);
  bPrev.appendChild(bPrevIn);
  bannerCard.appendChild(bPrev);

  const bFields = el('div', 'settings-grid-2');
  bFields.style.marginTop = '12px';

  // File upload row
  const uploadRow = el('div', 'settings-row');
  const uploadInfo = el('div', 'settings-row-info');
  uploadInfo.appendChild(el('div', 'settings-row-title', 'Upload Banner Image'));
  uploadInfo.appendChild(el('div', 'settings-row-desc', 'Auto-resized to fit storage safely.'));
  const uploadBtns = el('div', '');
  uploadBtns.style.display = 'flex';
  uploadBtns.style.gap = '8px';
  uploadBtns.style.alignItems = 'center';

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = 'image/*';
  fileInput.style.display = 'none';
  fileInput.addEventListener('change', (ev) => {
    const file = ev.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) {
      if (file) showToast('Please pick a valid image file.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        const maxW = 1280;
        const maxH = 360;
        const scale = Math.min(1, maxW / (img.width || maxW), maxH / (img.height || maxH));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(320, Math.round((img.width || maxW) * scale));
        canvas.height = Math.max(120, Math.round((img.height || maxH) * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/webp', 0.84) || canvas.toDataURL('image/jpeg', 0.82);
          await saveBannerImageToIDB(dataUrl);
          currentSettings.appearance.customBanner = {
            ...bannerCfg,
            enabled: true,
            imageDataUrl: '',
            hasLocalImage: true,
          };
          await persistSettings('Custom Banner cached locally in IndexedDB & activated.');
          renderActiveCategory();
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });

  const pickFileBtn = el('button', 'btn', 'Choose Image');
  pickFileBtn.type = 'button';
  pickFileBtn.addEventListener('click', () => fileInput.click());
  uploadBtns.append(fileInput, pickFileBtn);
  if (bannerCfg.imageDataUrl || app.customBanner?.hasLocalImage) {
    const rmBtn = el('button', 'btn btn-danger', 'Clear File');
    rmBtn.type = 'button';
    rmBtn.addEventListener('click', async () => {
      await saveBannerImageToIDB('');
      currentSettings.appearance.customBanner = { ...bannerCfg, imageDataUrl: '', hasLocalImage: false };
      await persistSettings('Cleared uploaded banner image from local cache.');
      renderActiveCategory();
    });
    uploadBtns.appendChild(rmBtn);
  }
  uploadRow.append(uploadInfo, uploadBtns);
  bFields.appendChild(uploadRow);

  bFields.appendChild(
    makeInputRow(
      'Banner Image URL',
      'Optional external banner image link.',
      'url',
      bannerCfg.imageUrl,
      'https://example.com/banner.jpg',
      async (v) => {
        currentSettings.appearance.customBanner = { ...bannerCfg, imageUrl: v.trim() };
        await persistSettings('Banner image URL updated.');
        renderActiveCategory();
      }
    )
  );

  bFields.appendChild(
    makeInputRow(
      'Banner Headline',
      'Main title displayed over your custom banner.',
      'text',
      bannerCfg.headline,
      'Welcome to Your Advance Toolkit',
      async (v) => {
        currentSettings.appearance.customBanner = { ...bannerCfg, headline: v };
        await persistSettings('Banner headline saved.');
        renderActiveCategory();
      }
    )
  );

  bFields.appendChild(
    makeInputRow(
      'Small Tagline',
      'Short badge label above the headline.',
      'text',
      bannerCfg.tagline,
      'Custom Workspace Banner',
      async (v) => {
        currentSettings.appearance.customBanner = { ...bannerCfg, tagline: v };
        await persistSettings('Banner tagline saved.');
        renderActiveCategory();
      }
    )
  );

  bannerCard.appendChild(bFields);

  const descWrap = el('div', '');
  descWrap.style.marginTop = '10px';
  descWrap.appendChild(
    makeInputRow(
      'Short Description',
      '1-2 lines below the banner headline.',
      'text',
      bannerCfg.description,
      'Describe your toolkit workspace...',
      async (v) => {
        currentSettings.appearance.customBanner = { ...bannerCfg, description: v };
        await persistSettings('Banner description saved.');
        renderActiveCategory();
      }
    )
  );
  bannerCard.appendChild(descWrap);

  const bFoot = el('div', '');
  bFoot.style.display = 'flex';
  bFoot.style.justifyContent = 'flex-end';
  bFoot.style.gap = '8px';
  bFoot.style.marginTop = '12px';

  const resetBannerBtn = el('button', 'btn', 'Reset to Default Banners');
  resetBannerBtn.type = 'button';
  resetBannerBtn.addEventListener('click', async () => {
    currentSettings.appearance.customBanner = {
      enabled: false,
      imageDataUrl: '',
      imageUrl: '',
      headline: 'Welcome to Your Advance Toolkit',
      tagline: 'Custom Workspace Banner',
      description: 'Everything you need to research, extract, verify, and manage business data in one place.',
    };
    await persistSettings('Custom Banner reset to default rotating slides.');
    renderActiveCategory();
  });

  const saveBannerBtn = el('button', 'btn btn-primary', 'Save Custom Banner');
  saveBannerBtn.type = 'button';
  saveBannerBtn.addEventListener('click', async () => {
    currentSettings.appearance.customBanner = { ...bannerCfg };
    await persistSettings('Custom Banner saved!');
    renderActiveCategory();
  });

  bFoot.append(resetBannerBtn, saveBannerBtn);
  bannerCard.appendChild(bFoot);
  host.appendChild(bannerCard);

  // 3. Typography, Accent Color & Spacing Controls
  const card = el('div', 'card');
  const grid = el('div', 'settings-grid-2');

  grid.appendChild(
    makeSelectRow(
      'Color Theme Mode',
      'Switch between Light Premium or Dark themes.',
      app.themeMode,
      [
        { value: 'light', label: 'Light Mode (Light Premium)' },
        { value: 'dark', label: 'Dark Mode' },
        { value: 'system', label: 'System Default' },
      ],
      async (val) => {
        currentSettings.appearance.themeMode = val;
        if (val === 'light') {
          currentSettings.appearance.uiTheme = 'light-premium';
          currentSettings.theme = 'light';
        } else if (val === 'dark' && currentSettings.appearance.uiTheme === 'light-premium') {
          currentSettings.appearance.uiTheme = 'neon-blue';
          currentSettings.theme = 'dark';
        }
        await persistSettings(`Theme mode set to ${val}.`);
        renderActiveCategory();
      }
    )
  );

  // Custom Accent Color Row
  const accentRow = el('div', 'settings-row settings-row-stacked');
  const accentInfo = el('div', 'settings-row-info');
  accentInfo.appendChild(el('div', 'settings-row-title', 'Accent & Primary Color'));
  accentInfo.appendChild(el('div', 'settings-row-desc', 'Pick a preset or choose any custom hex color.'));
  const swatchWrap = el('div');
  swatchWrap.style.display = 'flex';
  swatchWrap.style.alignItems = 'center';
  swatchWrap.style.gap = '6px';
  swatchWrap.style.flexWrap = 'wrap';
  ['#2563EB', '#059669', '#7C3AED', '#EA580C', '#0891B2', '#DC2626'].forEach((hex) => {
    const sw = el('button', `settings-color-swatch${app.accentColor.toUpperCase() === hex ? ' is-active' : ''}`);
    sw.type = 'button';
    sw.style.background = hex;
    sw.setAttribute('aria-label', `Select accent ${hex}`);
    sw.addEventListener('click', async () => {
      currentSettings.appearance.accentColor = hex;
      currentSettings.appearance.primaryColor = hex;
      await persistSettings(`Accent color updated to ${hex}.`);
      renderActiveCategory();
    });
    swatchWrap.appendChild(sw);
  });
  const picker = document.createElement('input');
  picker.type = 'color';
  picker.value = app.accentColor;
  picker.style.width = '32px';
  picker.style.height = '28px';
  picker.style.border = 'none';
  picker.style.background = 'transparent';
  picker.style.cursor = 'pointer';
  picker.addEventListener('change', async () => {
    currentSettings.appearance.accentColor = picker.value.toUpperCase();
    currentSettings.appearance.primaryColor = picker.value.toUpperCase();
    await persistSettings(`Custom accent ${picker.value} saved.`);
    renderActiveCategory();
  });
  swatchWrap.appendChild(picker);
  accentRow.append(accentInfo, swatchWrap);
  grid.appendChild(accentRow);

  grid.appendChild(
    makeSelectRow(
      'Font Size',
      'Adjust base typography scale across Dashboard and Settings.',
      app.fontSize,
      [
        { value: 'sm', label: 'Small (13px)' },
        { value: 'md', label: 'Medium (14px Default)' },
        { value: 'lg', label: 'Large (15.5px)' },
      ],
      async (v) => {
        currentSettings.appearance.fontSize = v;
        await persistSettings('Font size updated.');
        renderActiveCategory();
      }
    )
  );

  grid.appendChild(
    makeSelectRow(
      'Font Family',
      'Select interface font pairing.',
      app.fontFamily,
      [
        { value: 'dm-sans', label: 'DM Sans' },
        { value: 'plus-jakarta', label: 'Plus Jakarta Sans' },
        { value: 'manrope', label: 'Manrope' },
        { value: 'system', label: 'System UI' },
      ],
      async (v) => {
        currentSettings.appearance.fontFamily = v;
        await persistSettings('Font family updated.');
        renderActiveCategory();
      }
    )
  );

  grid.appendChild(
    makeSelectRow(
      'Button Style',
      'Choose corner style for buttons and segmented tabs.',
      app.buttonStyle,
      [
        { value: 'rounded', label: 'Rounded (Standard)' },
        { value: 'pill', label: 'Soft Pill Buttons' },
        { value: 'sharp', label: 'Sharp Technical Corners' },
      ],
      async (v) => {
        currentSettings.appearance.buttonStyle = v;
        await persistSettings('Button style updated.');
        renderActiveCategory();
      }
    )
  );

  grid.appendChild(
    makeInputRow(
      'Border Radius (px)',
      'Card & panel corner radius (4–20px).',
      'number',
      app.borderRadius,
      '12',
      async (v) => {
        currentSettings.appearance.borderRadius = Math.max(4, Math.min(20, Number(v) || 12));
        await persistSettings(`Border radius set to ${currentSettings.appearance.borderRadius}px.`);
        renderActiveCategory();
      },
      { min: 4, max: 20 }
    )
  );

  grid.appendChild(
    makeToggleRow(
      'Compact Mode',
      'Reduce card padding and row gaps.',
      app.compactMode,
      async (v) => {
        currentSettings.appearance.compactMode = v;
        currentSettings.general.compactMode = v;
        await persistSettings(`Compact mode: ${v ? 'ON' : 'OFF'}`);
        renderActiveCategory();
      }
    )
  );

  grid.appendChild(
    makeToggleRow(
      'Smooth Animations',
      'Toggle transitions & motion effects.',
      app.animationsEnabled !== false,
      async (v) => {
        currentSettings.appearance.animationsEnabled = v;
        await persistSettings(`Animations: ${v ? 'ON' : 'OFF'}`);
        renderActiveCategory();
      }
    )
  );

  grid.appendChild(
    makeToggleRow(
      'Keep Sidebar Visible on Open',
      'Automatically show drawer navigation where supported.',
      app.sidebarDefaultOpen,
      async (v) => {
        currentSettings.appearance.sidebarDefaultOpen = v;
        await persistSettings(`Sidebar default visibility: ${v ? 'ON' : 'OFF'}`);
      }
    )
  );

  grid.appendChild(
    makeSelectRow(
      'Glow Intensity',
      'Adjust neon shadow intensity across cards and controls (Off saves battery on mobile).',
      app.glowIntensity || 'balanced',
      [
        { value: 'off', label: 'Off (Fastest / Battery Saver)' },
        { value: 'subtle', label: 'Subtle Glow' },
        { value: 'balanced', label: 'Balanced (Default)' },
        { value: 'vivid', label: 'Vivid Neon' },
      ],
      async (v) => {
        currentSettings.appearance.glowIntensity = v;
        await persistSettings(`Glow intensity set to ${v}.`);
        renderActiveCategory();
      }
    )
  );

  grid.appendChild(
    makeSelectRow(
      'Background Style (Local Bundled)',
      'Uses bundled local SVG patterns only — zero internet data required.',
      app.backgroundStyle || 'gradient',
      [
        { value: 'gradient', label: 'Gradient (Default)' },
        { value: 'cosmic', label: 'Cosmic Dots + Wave (Local SVG)' },
        { value: 'grid', label: 'Tech Grid (Local SVG)' },
        { value: 'solid', label: 'Solid Flat (Ultra-Light)' },
      ],
      async (v) => {
        currentSettings.appearance.backgroundStyle = v;
        await persistSettings(`Background style set to ${v}.`);
        renderActiveCategory();
      }
    )
  );

  grid.appendChild(
    makeToggleRow(
      'Offline-First Theme Assets',
      'Bundle & serve all themes locally (v1.0.0) with zero background downloads. Blocks remote banner URLs.',
      app.offlineAssetsOnly !== false,
      async (v) => {
        currentSettings.appearance.offlineAssetsOnly = v;
        await persistSettings(
          v
            ? 'Offline-only theme mode ON (zero remote theme downloads).'
            : 'Remote custom banner URLs enabled.'
        );
        renderActiveCategory();
      }
    )
  );

  card.appendChild(grid);

  const resetRow = el('div', '');
  resetRow.style.display = 'flex';
  resetRow.style.justifyContent = 'space-between';
  resetRow.style.alignItems = 'center';
  resetRow.style.flexWrap = 'wrap';
  resetRow.style.gap = '10px';
  resetRow.style.marginTop = '14px';
  resetRow.style.paddingTop = '12px';
  resetRow.style.borderTop = '1px solid var(--border)';

  const cacheNote = el(
    'span',
    'settings-row-desc',
    'Assets v1.0.0 bundled locally • Preferences stored compactly in chrome.storage.local'
  );
  const restoreBtn = el('button', 'btn btn-danger', 'Restore Default Theme');
  restoreBtn.type = 'button';
  restoreBtn.addEventListener('click', async () => {
    currentSettings.appearance.uiTheme = 'neon-blue';
    currentSettings.appearance.themeMode = 'dark';
    currentSettings.theme = 'dark';
    currentSettings.appearance.recentActivityTheme = 'auto';
    currentSettings.appearance.accentColor = '#2563EB';
    currentSettings.appearance.primaryColor = '#1D4ED8';
    currentSettings.appearance.glowIntensity = 'balanced';
    currentSettings.appearance.backgroundStyle = 'gradient';
    currentSettings.appearance.offlineAssetsOnly = true;
    currentSettings.appearance.fontSize = 'md';
    currentSettings.appearance.borderRadius = 12;
    currentSettings.appearance.compactMode = false;
    currentSettings.appearance.animationsEnabled = true;
    await persistSettings('Restored default Neon Blue Glow theme (offline-first).');
    renderActiveCategory();
  });
  resetRow.append(cacheNote, restoreBtn);
  card.appendChild(resetRow);

  host.appendChild(card);
}

/* ============================================================================
 * 5. AUTOMATION & WORKFLOW
 * ============================================================================ */
function renderAutomationSection(host) {
  const auto = currentSettings.automation;
  host.appendChild(makeSectionHeader('Automation & Workflow', 'Configure automatic cleanup pipelines, presets, and browser-suspension-safe scheduling.'));

  const card = el('div', 'card');
  card.style.marginBottom = '16px';
  const grid = el('div', 'settings-grid-2');

  const items = [
    ['autoSaveResults', 'Auto Save Results', 'Automatically save newly collected tool results to IndexedDB.'],
    ['autoRemoveDuplicates', 'Auto Remove Duplicates', 'Deduplicate URLs, emails, and rows during automated runs.'],
    ['autoCleanUrls', 'Auto Clean URLs', 'Automatically strip UTM/tracking parameters before exporting or saving.'],
    ['autoFormatExports', 'Auto Format Exports', 'Apply clean casing, whitespace trim, and leading-zero preservation.'],
    ['autoDetectInvalidRecords', 'Auto Detect Invalid Records', 'Flag malformed URLs, missing required fields, or invalid emails.'],
  ];
  items.forEach(([key, title, desc]) => {
    grid.appendChild(
      makeToggleRow(title, desc, auto[key] !== false, async (val) => {
        currentSettings.automation[key] = val;
        await persistSettings(`${title}: ${val ? 'ON' : 'OFF'}`);
      })
    );
  });

  grid.appendChild(
    makeSelectRow(
      'Browser-Safe Scheduled Check',
      'Lightweight check when Dashboard opens; respects browser suspension & mobile battery limits.',
      String(auto.scheduledIntervalMinutes || 0),
      [
        { value: '0', label: 'Off (Manual Only)' },
        { value: '60', label: 'Every 60 Minutes (Active Session)' },
        { value: '240', label: 'Every 4 Hours (Active Session)' },
      ],
      async (v) => {
        currentSettings.automation.scheduledIntervalMinutes = Number(v);
        await persistSettings('Scheduled interval saved.');
      }
    )
  );

  grid.appendChild(
    makeSelectRow(
      'Automatic Backup Reminder',
      'Prompt or record snapshot cadence when opening workspace.',
      auto.autoBackupFrequency || 'off',
      [
        { value: 'off', label: 'Off' },
        { value: 'daily', label: 'Daily Snapshot Reminder' },
        { value: 'weekly', label: 'Weekly Snapshot Reminder' },
      ],
      async (v) => {
        currentSettings.automation.autoBackupFrequency = v;
        await persistSettings('Backup cadence updated.');
      }
    )
  );

  card.appendChild(grid);
  host.appendChild(card);

  // Workflow Presets Card
  const presetCard = el('div', 'card');
  presetCard.appendChild(el('h3', '', 'Workflow Presets'));
  presetCard.appendChild(el('p', 'settings-row-desc', 'Apply curated presets or save your current setup as a reusable preset.'));

  const presetList = el('div');
  presetList.style.display = 'flex';
  presetList.style.flexDirection = 'column';
  presetList.style.gap = '10px';
  presetList.style.marginTop = '12px';

  (auto.workflowPresets || []).forEach((p) => {
    const row = el('div', 'settings-row');
    const info = el('div', 'settings-row-info');
    info.appendChild(el('div', 'settings-row-title', p.name));
    info.appendChild(el('div', 'settings-row-desc', p.description || 'Custom user preset'));

    const btns = el('div');
    btns.style.display = 'flex';
    btns.style.gap = '8px';
    const applyBtn = el('button', 'btn btn-primary', 'Apply Preset');
    applyBtn.type = 'button';
    applyBtn.addEventListener('click', async () => {
      if (p.config.autoCleanUrls !== undefined) currentSettings.automation.autoCleanUrls = p.config.autoCleanUrls;
      if (p.config.autoRemoveDuplicates !== undefined) currentSettings.automation.autoRemoveDuplicates = p.config.autoRemoveDuplicates;
      if (p.config.autoFormatExports !== undefined) currentSettings.automation.autoFormatExports = p.config.autoFormatExports;
      if (p.config.defaultExportFormat !== undefined) currentSettings.exportFormatting.defaultFormat = p.config.defaultExportFormat;
      if (p.config.batchSize !== undefined) currentSettings.performance.batchSize = p.config.batchSize;
      if (p.config.concurrentTasks !== undefined) currentSettings.performance.concurrentTasks = p.config.concurrentTasks;
      if (p.config.batterySaverMode !== undefined) currentSettings.performance.batterySaverMode = p.config.batterySaverMode;
      if (p.config.compactMode !== undefined) {
        currentSettings.general.compactMode = p.config.compactMode;
        currentSettings.appearance.compactMode = p.config.compactMode;
      }
      await persistSettings(`Applied preset: ${p.name}`);
    });
    btns.appendChild(applyBtn);
    row.append(info, btns);
    presetList.appendChild(row);
  });
  presetCard.appendChild(presetList);
  host.appendChild(presetCard);
}

/* ============================================================================
 * 6. DATA MANAGEMENT & BACKUP / RESTORE
 * ============================================================================ */
async function renderDataSection(host) {
  host.appendChild(makeSectionHeader('Data Management & Backups', 'Inspect storage footprint, export/import validated settings, back up records, and reset safely.'));

  const [storageInfo, dbInfo, backups] = await Promise.all([
    compatGetStorageUsage(null),
    getIndexedDbUsageStats(),
    loadBackupHistory(),
  ]);

  const statsCard = el('div', 'card');
  statsCard.style.marginBottom = '16px';
  const sGrid = el('div', 'settings-compat-grid');
  [
    ['Settings Storage Engine', `${storageInfo.engine}`, `${(storageInfo.bytes / 1024).toFixed(2)} KB used`],
    ['Workspace Records (IndexedDB)', `${dbInfo.recordsCount} records`, `IndexedDB ${dbInfo.indexedDbSupported ? 'Supported' : 'Unavailable'}`],
    ['Activity Logs Count', `${dbInfo.logsCount} events`, `Total DB footprint ${(dbInfo.approxBytes / 1024).toFixed(2)} KB`],
  ].forEach(([lbl, val, sub]) => {
    const box = el('div', 'settings-compat-card');
    box.appendChild(el('div', 'settings-row-desc', lbl));
    const v = el('div', 'settings-row-title tabular-nums', val);
    v.style.fontSize = '16px';
    box.append(v, el('div', 'settings-row-desc', sub));
    sGrid.appendChild(box);
  });
  statsCard.appendChild(sGrid);
  host.appendChild(statsCard);

  // Backup & Restore Actions Card
  const actionCard = el('div', 'card');
  actionCard.style.marginBottom = '16px';
  actionCard.appendChild(el('h3', '', 'Backup, Import & Export (API Secrets Never Included)'));
  actionCard.appendChild(el('p', 'settings-row-desc', 'Exported files automatically strip all API keys and private tokens.'));

  const btnRow = el('div');
  btnRow.style.display = 'flex';
  btnRow.style.flexWrap = 'wrap';
  btnRow.style.gap = '10px';
  btnRow.style.marginTop = '12px';

  const expSettingsBtn = el('button', 'btn btn-primary', 'Export All Settings (JSON)');
  expSettingsBtn.type = 'button';
  expSettingsBtn.addEventListener('click', async () => {
    const bundle = buildSafeExportBundle(currentSettings, { scope: 'all' });
    const json = JSON.stringify(bundle, null, 2);
    compatDownloadBlob(`advance-toolkit-settings-${new Date().toISOString().slice(0, 10)}.json`, json, 'application/json');
    await recordBackupHistoryEntry({ type: 'Settings Export', scope: 'All Settings', sizeBytes: json.length });
    showToast('Settings exported cleanly (private secrets excluded).');
    renderActiveCategory();
  });

  const expFullBtn = el('button', 'btn', 'Full Workspace + Settings Backup');
  expFullBtn.type = 'button';
  expFullBtn.addEventListener('click', async () => {
    const allRecs = await getAllRecords();
    const safeSettings = buildSafeExportBundle(currentSettings, { scope: 'all' });
    const full = {
      ...safeSettings,
      bundleType: 'advance-toolkit-full-backup',
      records: allRecs,
    };
    const json = JSON.stringify(full, null, 2);
    compatDownloadBlob(`advance-toolkit-full-backup-${new Date().toISOString().slice(0, 10)}.json`, json, 'application/json');
    await recordBackupHistoryEntry({ type: 'Full Backup', scope: `${allRecs.length} Records + Settings`, sizeBytes: json.length });
    showToast(`Exported full backup (${allRecs.length} records).`);
    renderActiveCategory();
  });

  const importLbl = el('label', 'btn');
  importLbl.style.cursor = 'pointer';
  importLbl.textContent = 'Import / Restore Settings JSON';
  const importInput = document.createElement('input');
  importInput.type = 'file';
  importInput.accept = '.json,application/json';
  importInput.style.display = 'none';
  importInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      showToast('Import rejected: file exceeds the 10 MB safety limit.');
      return;
    }
    const text = await file.text();
    const check = validateImportedSettingsPayload(text);
    if (!check.ok) {
      showToast(`Import rejected: ${check.error}`);
      return;
    }
    const ok = await openConfirmDialog({
      title: 'Restore Validated Settings?',
      body:
        check.mode === 'single-tool'
          ? `Apply imported configuration for tool "${check.toolId}"? Existing data records will not be touched.`
          : 'Apply imported settings JSON? This updates settings cleanly while keeping your existing records intact.',
      acceptLabel: 'Apply Imported Settings',
      acceptDanger: false,
    });
    if (!ok) return;

    if (check.mode === 'single-tool') {
      currentSettings.enabledTools[check.toolId] = check.enabled;
      currentSettings.toolFeatureOverrides[check.toolId] = check.toolFeatureOverride;
      currentSettings.toolConfigs[check.toolId] = check.toolConfig;
    } else {
      currentSettings = check.normalized;
    }
    await persistSettings('Imported configuration applied successfully.');
    await logActivity({
      toolId: 'settings-system',
      toolName: 'Settings Manager',
      activityType: 'Settings Import',
      status: 'success',
      summary: `Restored ${check.mode} settings from ${file.name}`,
    });
    renderActiveCategory();
  });
  importLbl.appendChild(importInput);

  // Also restore records if someone imports a full backup
  const importFullLbl = el('label', 'btn');
  importFullLbl.style.cursor = 'pointer';
  importFullLbl.textContent = 'Restore Full Backup (Records + Settings)';
  const importFullInput = document.createElement('input');
  importFullInput.type = 'file';
  importFullInput.accept = '.json,application/json';
  importFullInput.style.display = 'none';
  importFullInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      showToast('Import rejected: backup file exceeds the 10 MB safety limit.');
      return;
    }
    try {
      const raw = JSON.parse(await file.text());
      const check = validateImportedSettingsPayload(raw);
      const recsCount = Array.isArray(raw?.records) ? raw.records.length : 0;
      if (!check.ok && !recsCount) {
        showToast('Invalid backup file.');
        return;
      }
      const ok = await openConfirmDialog({
        title: 'Restore Backup Data?',
        body: `This will merge/restore ${recsCount} workspace record(s) and update settings from ${file.name}.`,
        acceptLabel: 'Restore Backup',
        acceptDanger: false,
      });
      if (!ok) return;
      if (recsCount > 0) await saveRecords(raw.records);
      if (check.ok && check.mode === 'full') {
        currentSettings = check.normalized;
        await persistSettings();
      }
      showToast(`Restored ${recsCount} record(s) and settings.`);
      renderActiveCategory();
    } catch {
      showToast('Failed to parse backup JSON.');
    }
  });
  importFullLbl.appendChild(importFullInput);

  btnRow.append(expSettingsBtn, expFullBtn, importLbl, importFullLbl);
  actionCard.appendChild(btnRow);
  host.appendChild(actionCard);

  // Maintenance & Reset Controls
  const dangerCard = el('div', 'card');
  dangerCard.style.marginBottom = '16px';
  dangerCard.appendChild(el('h3', '', 'History, Cache & Safe Reset Controls'));
  const dBtns = el('div');
  dBtns.style.display = 'flex';
  dBtns.style.flexWrap = 'wrap';
  dBtns.style.gap = '10px';
  dBtns.style.marginTop = '12px';

  const clearLogsBtn = el('button', 'btn', 'Clear Global History');
  clearLogsBtn.type = 'button';
  clearLogsBtn.addEventListener('click', async () => {
    const ok = await openConfirmDialog({
      title: 'Clear All Activity Logs?',
      body: 'This removes recorded execution history logs. Your saved workspace records and tool settings remain untouched.',
      acceptLabel: 'Clear Activity Logs',
    });
    if (!ok) return;
    await clearActivityLogs();
    currentLogs = await getActivityLogs(150);
    showToast('Global activity history cleared.');
    renderActiveCategory();
  });

  const clearToolHistSelect = document.createElement('select');
  clearToolHistSelect.className = 'select';
  clearToolHistSelect.style.width = 'auto';
  TOOL_DEFINITIONS.forEach((t) => {
    const o = document.createElement('option');
    o.value = t.id;
    o.textContent = t.name;
    clearToolHistSelect.appendChild(o);
  });

  const clearToolHistBtn = el('button', 'btn', 'Clear Selected Tool History');
  clearToolHistBtn.type = 'button';
  clearToolHistBtn.addEventListener('click', async () => {
    const tid = clearToolHistSelect.value;
    const tName = TOOL_DEFINITIONS.find((x) => x.id === tid)?.name || tid;
    const ok = await openConfirmDialog({
      title: `Clear History for ${tName}?`,
      body: `Remove activity logs recorded for ${tName}?`,
      acceptLabel: 'Clear Tool History',
    });
    if (!ok) return;
    await clearActivityLogs(tid);
    currentLogs = await getActivityLogs(150);
    showToast(`Cleared activity history for ${tName}.`);
    renderActiveCategory();
  });

  const resetAllSettingsBtn = el('button', 'btn btn-danger', 'Reset All Settings to Defaults');
  resetAllSettingsBtn.type = 'button';
  resetAllSettingsBtn.addEventListener('click', async () => {
    const ok = await openConfirmDialog({
      title: 'Reset All Settings to Factory Defaults?',
      body: 'All 28 tools will remain intact and re-enabled with default global settings. Workspace records and saved data will NOT be deleted.',
      acceptLabel: 'Reset All Settings',
    });
    if (!ok) return;
    currentSettings = createDefaultAdvancedSettings();
    await persistSettings('All extension settings restored to defaults.');
    renderActiveCategory();
  });

  const clearRecsBtn = el('button', 'btn btn-danger', 'Clear Workspace Records');
  clearRecsBtn.type = 'button';
  clearRecsBtn.addEventListener('click', async () => {
    const ok = await openConfirmDialog({
      title: 'Delete All Workspace Records?',
      body: 'This permanently deletes all saved Data Workspace records in IndexedDB. Export a backup first if needed.',
      acceptLabel: 'Delete All Records',
    });
    if (!ok) return;
    await clearAllRecords();
    showToast('Workspace records cleared.');
    renderActiveCategory();
  });

  dBtns.append(clearLogsBtn, clearToolHistSelect, clearToolHistBtn, resetAllSettingsBtn, clearRecsBtn);
  dangerCard.appendChild(dBtns);
  host.appendChild(dangerCard);

  // Backup History Table
  if (backups.length) {
    const histCard = el('div', 'card');
    histCard.appendChild(el('h3', '', 'Recent Backup History'));
    const ul = el('div');
    ul.style.marginTop = '10px';
    ul.style.display = 'flex';
    ul.style.flexDirection = 'column';
    ul.style.gap = '6px';
    backups.forEach((b) => {
      const r = el('div', 'settings-row');
      r.appendChild(el('div', 'settings-row-title', `${b.type} · ${b.scope}`));
      r.appendChild(el('div', 'settings-row-desc tabular-nums', `${(b.sizeBytes / 1024).toFixed(1)} KB · ${new Date(b.timestamp).toLocaleString()}`));
      ul.appendChild(r);
    });
    histCard.appendChild(ul);
    host.appendChild(histCard);
  }
}

/* ============================================================================
 * 7. EXPORT & FORMATTING
 * ============================================================================ */
function renderExportSection(host) {
  const exp = currentSettings.exportFormatting;
  host.appendChild(makeSectionHeader('Export & Formatting', 'Configure spreadsheet defaults across XLSX, CSV, JSON, and TXT exports.'));

  const card = el('div', 'card');
  const grid = el('div', 'settings-grid-2');

  grid.appendChild(
    makeSelectRow(
      'Default Export Format',
      'Used as primary download option across supported tools.',
      exp.defaultFormat,
      [
        { value: 'xlsx', label: 'Excel Workbook (.xlsx)' },
        { value: 'csv', label: 'RFC-4180 CSV (.csv)' },
        { value: 'json', label: 'JSON (.json)' },
        { value: 'txt', label: 'Plain Text (.txt)' },
      ],
      async (v) => {
        currentSettings.exportFormatting.defaultFormat = v;
        currentSettings.general.defaultExportFormat = v;
        await persistSettings(`Default export format: ${v.toUpperCase()}`);
      }
    )
  );

  grid.appendChild(
    makeSelectRow(
      'Date Formatting',
      'Timestamp format used inside exported sheets.',
      exp.dateFormat,
      [
        { value: 'iso', label: 'ISO-8601 (2026-12-10T...)' },
        { value: 'ymd', label: 'YYYY-MM-DD' },
        { value: 'locale', label: 'Local Browser Date/Time' },
      ],
      async (v) => {
        currentSettings.exportFormatting.dateFormat = v;
        await persistSettings('Export date format updated.');
      }
    )
  );

  [
    ['preserveHeaders', 'Preserve Header Row', 'Keep column headers intact on CSV & XLSX exports.'],
    ['autoColumnWidth', 'Automatic Column Widths', 'Auto-fit column widths when generating .xlsx spreadsheets.'],
    ['removeEmptyRows', 'Remove Empty Rows on Export', 'Filter blank rows automatically before building output files.'],
    ['removeDuplicatesOnExport', 'Deduplicate on Export', 'Prevent duplicate URLs or rows in exported deliverables.'],
    ['includeSourceUrl', 'Include Source URL Column', 'Keep provenance source URLs attached to every lead record.'],
    ['includeStatus', 'Include Processing Status Column', 'Export verification or reachability status alongside records.'],
    ['preserveOriginalData', 'Preserve Original Values & Leading Zeros', 'Prevent numeric stripping on ZIP codes and phone numbers.'],
  ].forEach(([key, title, desc]) => {
    grid.appendChild(
      makeToggleRow(title, desc, exp[key] !== false, async (val) => {
        currentSettings.exportFormatting[key] = val;
        await persistSettings(`${title}: ${val ? 'ON' : 'OFF'}`);
      })
    );
  });

  card.appendChild(grid);
  host.appendChild(card);

  // Column Selection
  const colCard = el('div', 'card');
  colCard.style.marginTop = '16px';
  colCard.appendChild(el('h3', '', 'Default Export Column Selection'));
  const colWrap = el('div');
  colWrap.style.display = 'flex';
  colWrap.style.flexWrap = 'wrap';
  colWrap.style.gap = '14px';
  colWrap.style.marginTop = '10px';
  const allCols = [
    ['title', 'Title / Name'],
    ['url', 'Primary URL'],
    ['sourceUrl', 'Source URL'],
    ['category', 'Category'],
    ['verificationStatus', 'Verification Status'],
    ['collectedAt', 'Collected Timestamp'],
  ];
  allCols.forEach(([colKey, colLabel]) => {
    const lbl = el('label');
    lbl.style.display = 'inline-flex';
    lbl.style.alignItems = 'center';
    lbl.style.gap = '6px';
    lbl.style.fontSize = '13px';
    lbl.style.cursor = 'pointer';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = exp.selectedColumns.includes(colKey);
    cb.addEventListener('change', async () => {
      const set = new Set(currentSettings.exportFormatting.selectedColumns || []);
      if (cb.checked) set.add(colKey);
      else set.delete(colKey);
      currentSettings.exportFormatting.selectedColumns = Array.from(set);
      await persistSettings('Default export columns updated.');
    });
    lbl.append(cb, document.createTextNode(colLabel));
    colWrap.appendChild(lbl);
  });
  colCard.appendChild(colWrap);
  host.appendChild(colCard);
}

/* ============================================================================
 * 8. PRIVACY & SECURITY
 * ============================================================================ */
async function renderPrivacySection(host) {
  const priv = currentSettings.privacySecurity;
  const perms = await getGrantedPermissionsInfo();
  host.appendChild(makeSectionHeader('Privacy & Security', 'Control external network requests, credential protection, permissions inspection, and local data safety.'));

  const card = el('div', 'card');
  card.style.marginBottom = '16px';
  const grid = el('div', 'settings-grid-2');

  grid.appendChild(
    makeToggleRow(
      'Strict Local-Only Mode',
      'Blocks all outbound external network fetches inside Background Service Worker; local tools stay active.',
      priv.localOnlyMode,
      async (v) => {
        currentSettings.privacySecurity.localOnlyMode = v;
        if (v) currentSettings.privacySecurity.externalRequestsAllowed = false;
        await persistSettings(v ? 'Local-Only Mode ENABLED: outbound requests paused.' : 'Local-Only Mode OFF.');
        renderActiveCategory();
      }
    )
  );

  grid.appendChild(
    makeToggleRow(
      'Allow External Research Requests',
      'Permit tools to inspect public websites, DNS/RDAP, redirects, and LinkedIn wrappers.',
      priv.externalRequestsAllowed !== false && !priv.localOnlyMode,
      async (v) => {
        currentSettings.privacySecurity.externalRequestsAllowed = v;
        if (v) currentSettings.privacySecurity.localOnlyMode = false;
        await persistSettings(`External Requests: ${v ? 'ALLOWED' : 'BLOCKED'}`);
        renderActiveCategory();
      }
    )
  );

  grid.appendChild(
    makeToggleRow(
      'Mask Sensitive Fields in Preview',
      'Mask API tokens and personal identifiers inside settings previews.',
      priv.maskSensitiveFields,
      async (v) => {
        currentSettings.privacySecurity.maskSensitiveFields = v;
        await persistSettings(`Sensitive Data Masking: ${v ? 'ON' : 'OFF'}`);
      }
    )
  );

  grid.appendChild(
    makeToggleRow(
      'Delete Confirmation Prompts',
      'Ask for confirmation before clearing history or workspace records.',
      priv.confirmDelete !== false,
      async (v) => {
        currentSettings.privacySecurity.confirmDelete = v;
        currentSettings.general.confirmDelete = v;
        await persistSettings(`Delete Confirmation: ${v ? 'ON' : 'OFF'}`);
      }
    )
  );

  grid.appendChild(
    makeToggleRow(
      'Export Confirmation Prompt',
      'Prompt before exporting bulk files when enabled.',
      priv.requireExportConfirmation,
      async (v) => {
        currentSettings.privacySecurity.requireExportConfirmation = v;
        await persistSettings(`Export Confirmation: ${v ? 'ON' : 'OFF'}`);
      }
    )
  );

  card.appendChild(grid);
  host.appendChild(card);

  // Live Granted Permissions Audit
  const permCard = el('div', 'card');
  permCard.appendChild(el('h3', '', `Active Browser Permissions (${perms.source})`));
  permCard.appendChild(
    el('p', 'settings-row-desc', `Declared / Granted Permissions: ${perms.permissions.join(', ') || 'None'} · Data is stored locally on your device; no unauthorized server receives your workspace data.`)
  );
  host.appendChild(permCard);
}

/* ============================================================================
 * 9. PERFORMANCE SETTINGS
 * ============================================================================ */
function renderPerformanceSection(host) {
  const perf = currentSettings.performance;
  const caps = detectBrowserCapabilities();
  host.appendChild(
    makeSectionHeader(
      'Performance Settings',
      `Tuned automatically for ${caps.env.browserName} on ${caps.env.os} (${caps.env.isMobile ? 'Mobile Safe Defaults' : 'Desktop Defaults'}).`
    )
  );

  const card = el('div', 'card');
  const grid = el('div', 'settings-grid-2');

  grid.appendChild(
    makeInputRow(
      'Batch Processing Limit',
      'URLs or leads processed per batch cycle (10–500).',
      'number',
      perf.batchSize,
      '50',
      async (v) => {
        currentSettings.performance.batchSize = Math.max(5, Math.min(500, Number(v) || 50));
        await persistSettings(`Batch size updated to ${currentSettings.performance.batchSize}.`);
      },
      { min: 5, max: 500 }
    )
  );

  grid.appendChild(
    makeInputRow(
      'Concurrent Task Limit',
      'Simultaneous network/crawler workers (Desktop 1–10, Mobile 1–4 recommended).',
      'number',
      perf.concurrentTasks,
      '4',
      async (v) => {
        currentSettings.performance.concurrentTasks = Math.max(1, Math.min(10, Number(v) || 4));
        await persistSettings(`Concurrency limit set to ${currentSettings.performance.concurrentTasks}.`);
      },
      { min: 1, max: 10 }
    )
  );

  grid.appendChild(
    makeInputRow(
      'Large File Chunk Size',
      'Rows parsed per non-blocking UI chunk (200–5000).',
      'number',
      perf.largeFileChunkSize,
      '2000',
      async (v) => {
        currentSettings.performance.largeFileChunkSize = Math.max(200, Math.min(5000, Number(v) || 2000));
        await persistSettings('Large file chunk size updated.');
      },
      { min: 200, max: 5000 }
    )
  );

  [
    ['cacheEnabled', 'Local Lookup Cache', 'Cache repeatable static lookups to speed up large batches.'],
    ['memorySaverMode', 'Memory Saver Mode', 'Release intermediate HTML buffers quickly after field extraction.'],
    ['backgroundProcessingAllowed', 'Background Processing', 'Allow Service Worker tasks when supported by browser power rules.'],
    ['batterySaverMode', 'Battery Saving Mode (Mobile & Laptop)', 'Throttles worker concurrency during heavy crawls to protect battery.'],
    ['completionNotifications', 'Processing Notifications', 'Notify when long batch jobs finish.'],
  ].forEach(([key, title, desc]) => {
    grid.appendChild(
      makeToggleRow(title, desc, perf[key] !== false, async (val) => {
        currentSettings.performance[key] = val;
        await persistSettings(`${title}: ${val ? 'ON' : 'OFF'}`);
      })
    );
  });

  card.appendChild(grid);
  host.appendChild(card);
}

/* ============================================================================
 * 10. API & INTEGRATIONS (AI MODE + CUSTOM API + WEBHOOKS)
 * ============================================================================ */
function renderIntegrationsSection(host) {
  const integ = currentSettings.integrations;
  if (!currentSettings.aiMode) {
    currentSettings.aiMode = {
      globalEnabled: true,
      providerMode: 'builtin',
      customApiBaseUrl: '',
      customApiPath: '/api/ai-mode/execute',
      perToolEnabled: createDefaultAiModePerTool(),
    };
  }
  const aiMode = currentSettings.aiMode;
  if (!aiMode.perToolEnabled) {
    aiMode.perToolEnabled = createDefaultAiModePerTool();
  }

  host.appendChild(
    makeSectionHeader(
      'Ai setting',
      'Configure Google Gemini AI Mode, Custom API Server Endpoint, Per-Tool AI Mode ON/OFF switches, and API setup guide. Basic Mode always remains default inside tools.'
    )
  );

  // Card 1: AI Mode Engine & Custom API Configuration
  const aiCard = el('div', 'card');
  aiCard.style.marginBottom = '16px';
  const aiCardTop = el('div');
  aiCardTop.style.display = 'flex';
  aiCardTop.style.justifyContent = 'space-between';
  aiCardTop.style.alignItems = 'center';
  aiCardTop.style.flexWrap = 'wrap';
  aiCardTop.style.gap = '10px';
  aiCardTop.appendChild(el('h3', '', 'Google AI Mode Engine & Custom API Endpoint'));

  const manualOpenBtn = el('button', 'btn', 'API Key Setup User Manual');
  manualOpenBtn.type = 'button';
  manualOpenBtn.style.borderColor = '#4f46e5';
  manualOpenBtn.style.color = '#4f46e5';
  manualOpenBtn.style.fontWeight = '700';
  manualOpenBtn.addEventListener('click', () => {
    const existing = document.getElementById('atkApiSetupManualOverlay');
    if (existing) existing.remove();
    const overlay = el('div');
    overlay.id = 'atkApiSetupManualOverlay';
    overlay.style.position = 'fixed';
    overlay.style.inset = '0';
    overlay.style.zIndex = '9999';
    overlay.style.background = 'rgba(15, 23, 42, 0.72)';
    overlay.style.display = 'flex';
    overlay.style.alignItems = 'center';
    overlay.style.justifyContent = 'center';
    overlay.style.padding = '16px';

    const modal = el('div', 'card');
    modal.style.maxWidth = '720px';
    modal.style.width = '100%';
    modal.style.maxHeight = '86vh';
    modal.style.overflowY = 'auto';
    modal.style.display = 'flex';
    modal.style.flexDirection = 'column';
    modal.style.gap = '12px';

    const mHead = el('div');
    mHead.style.display = 'flex';
    mHead.style.justifyContent = 'space-between';
    mHead.style.alignItems = 'center';
    mHead.appendChild(el('h3', '', 'API Key Setup User Manual (Custom Server & Built-in AI Mode)'));
    const closeM = el('button', 'btn', 'Close');
    closeM.type = 'button';
    closeM.addEventListener('click', () => overlay.remove());
    mHead.appendChild(closeM);

    const intro = el(
      'p',
      'settings-row-desc',
      'To protect your API keys, keys are never pasted inside browser extension pages. Configure them inside your backend server .env file and connect your server URL under Custom API Server Endpoint.'
    );

    const steps = [
      [
        'Step 1 — GEMINI_API_KEY (Primary AI Mode Key)',
        'Where to put it: Server .env -> GEMINI_API_KEY=AIza...\nWhich tools use it: All 10 AI Mode tools (Business info, Website Analyzer, B2B Lead Enrichment, Mail Hunter, LinkedIn Mail Hunter, Social Profile Link Organizer, Business Information Collector, Website Finder, Directory Profile URL Collector, Advanced Email Finder).\nPowers AI extraction + live Google Search Grounding + Google Maps Grounding with one key.',
      ],
      [
        'Step 2 — GOOGLE_MAPS_API_KEY (Optional Places Fallback)',
        'Where to put it: Server .env -> GOOGLE_MAPS_API_KEY=AIza...\nUsed only as an optional Basic Mode Places fallback on your custom server. AI Mode already handles Maps Grounding using GEMINI_API_KEY.',
      ],
      [
        'Step 3 — EMAIL_VERIFIER_API_KEY & EMAIL_VERIFIER_PROVIDER (Optional)',
        'Where to put it: Server .env -> EMAIL_VERIFIER_API_KEY=... and EMAIL_VERIFIER_PROVIDER=...\nOnly needed if you connect a custom third-party email verifier service on your backend server.',
      ],
      [
        'Step 4 — Connect Custom API Endpoint in Ai setting',
        '1. Set "AI API Provider Mode" to "Custom API Server Endpoint".\n2. Paste your server base URL (e.g. https://your-toolkit-server.run.app or http://localhost:3000) and keep Execute Path as /api/ai-mode/execute.\n3. Click "Test AI API Connection" to verify the server responds ready.',
      ],
    ];

    modal.append(mHead, intro);
    steps.forEach(([title, bodyTxt]) => {
      const box = el('div');
      box.style.padding = '10px 12px';
      box.style.borderRadius = '10px';
      box.style.border = '1px solid var(--border-color)';
      box.style.background = 'var(--bg-canvas)';
      const t = el('div', '', title);
      t.style.fontWeight = '700';
      t.style.fontSize = '12.5px';
      t.style.marginBottom = '4px';
      const p = el('div', 'settings-row-desc', bodyTxt);
      p.style.whiteSpace = 'pre-line';
      p.style.lineHeight = '1.5';
      box.append(t, p);
      modal.appendChild(box);
    });

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.remove();
    });
    overlay.appendChild(modal);
    document.body.appendChild(overlay);
  });
  aiCardTop.appendChild(manualOpenBtn);
  aiCard.appendChild(aiCardTop);
  aiCard.appendChild(
    el(
      'p',
      'settings-row-desc',
      'Basic Mode stays default inside all tools. Enable or customize the AI Mode server endpoint used when users switch to the AI Mode column.'
    )
  );

  // Separate API Keys Guide directly above Custom API Endpoint controls
  const keysGuide = el('div', 'settings-callout');
  keysGuide.style.marginTop = '12px';
  keysGuide.style.padding = '12px 14px';
  keysGuide.style.borderRadius = '12px';
  keysGuide.style.border = '1px solid var(--border-color)';
  keysGuide.style.background = 'var(--bg-canvas)';
  keysGuide.style.display = 'flex';
  keysGuide.style.flexDirection = 'column';
  keysGuide.style.gap = '8px';

  const kgTitle = el('div', '', 'Required API Keys for Custom API / Server Backend (Set in Server Environment)');
  kgTitle.style.fontSize = '12.5px';
  kgTitle.style.fontWeight = '800';
  keysGuide.appendChild(kgTitle);

  const kgGrid = el('div', 'settings-grid-2');
  kgGrid.style.gap = '8px';
  [
    [
      '1. Google Gemini API Key (GEMINI_API_KEY)',
      'Required for all 10 AI Mode tools. Powers AI extraction, Google Search Grounding, and Google Maps Grounding with one key.',
    ],
    [
      '2. Google Maps / Places API Key (GOOGLE_MAPS_API_KEY)',
      'Optional fallback for Basic Mode Google Maps URLs on your custom server (AI Mode already includes Maps Grounding via GEMINI_API_KEY).',
    ],
    [
      '3. Email Verifier Key (EMAIL_VERIFIER_API_KEY)',
      'Optional external verifier API key + EMAIL_VERIFIER_PROVIDER if your custom server replaces built-in DNS/SMTP checks.',
    ],
  ].forEach(([title, desc]) => {
    const item = el('div');
    item.style.padding = '8px 10px';
    item.style.borderRadius = '9px';
    item.style.border = '1px solid var(--border-color)';
    item.style.background = 'var(--bg-surface)';
    const tEl = el('div', '', title);
    tEl.style.fontSize = '11.5px';
    tEl.style.fontWeight = '700';
    const dEl = el('div', 'settings-row-desc', desc);
    dEl.style.marginTop = '2px';
    item.append(tEl, dEl);
    kgGrid.appendChild(item);
  });
  keysGuide.appendChild(kgGrid);
  aiCard.appendChild(keysGuide);

  const aiGrid = el('div', 'settings-grid-2');
  aiGrid.style.marginTop = '12px';

  aiGrid.appendChild(
    makeToggleRow(
      'Global AI Mode Master Switch',
      'Turn AI Mode ON or OFF across all 10 AI-capable tools (Basic Mode always stays active).',
      aiMode.globalEnabled !== false,
      async (val) => {
        aiMode.globalEnabled = val;
        await persistSettings(`Global AI Mode turned ${val ? 'ON' : 'OFF'}.`);
        renderActiveCategory();
      }
    )
  );

  aiGrid.appendChild(
    makeSelectRow(
      'AI API Provider Mode',
      'Use Built-in Google Gemini server endpoint or connect your own Custom API server URL.',
      aiMode.providerMode || 'builtin',
      [
        { value: 'builtin', label: 'Built-in Google Gemini Server API' },
        { value: 'custom', label: 'Custom API Server Endpoint' },
      ],
      async (v) => {
        aiMode.providerMode = v === 'custom' ? 'custom' : 'builtin';
        await persistSettings(`AI API mode switched to ${aiMode.providerMode}.`);
        renderActiveCategory();
      }
    )
  );

  const baseUrlRow = makeInputRow(
    'Custom API Server Base URL',
    'Server host running /api/ai-mode/execute (e.g. https://your-app.run.app or http://localhost:3000).',
    'url',
    aiMode.customApiBaseUrl || '',
    'http://localhost:3000',
    async (v) => {
      aiMode.customApiBaseUrl = v.trim();
      await persistSettings('Custom AI API Server URL saved.');
      renderActiveCategory();
    }
  );
  aiGrid.appendChild(baseUrlRow);

  const pathRow = makeInputRow(
    'Custom API Execute Path',
    'Endpoint path appended to the Custom API Server URL.',
    'text',
    aiMode.customApiPath || '/api/ai-mode/execute',
    '/api/ai-mode/execute',
    async (v) => {
      aiMode.customApiPath = v.trim() || '/api/ai-mode/execute';
      await persistSettings('Custom AI API path saved.');
      renderActiveCategory();
    }
  );
  aiGrid.appendChild(pathRow);

  aiCard.appendChild(aiGrid);

  const aiStatusBar = el('div');
  aiStatusBar.style.display = 'flex';
  aiStatusBar.style.flexWrap = 'wrap';
  aiStatusBar.style.alignItems = 'center';
  aiStatusBar.style.gap = '10px';
  aiStatusBar.style.marginTop = '12px';

  const resolvedEndpoint = resolveAiModeEndpoint(currentSettings);
  const epLabel = el('code', '', `Active Endpoint: ${resolvedEndpoint}`);
  epLabel.style.fontSize = '11.5px';
  epLabel.style.padding = '5px 9px';
  epLabel.style.borderRadius = '8px';
  epLabel.style.background = 'var(--surface-muted)';

  const testAiBtn = el('button', 'btn btn-primary', 'Test AI API Connection');
  testAiBtn.type = 'button';
  const testAiOut = el('span', 'settings-row-desc', '');
  testAiBtn.addEventListener('click', async () => {
    testAiOut.textContent = 'Checking endpoint...';
    const ep = resolveAiModeEndpoint(currentSettings);
    const statusUrl = ep.endsWith('/execute') ? ep.replace(/\/execute$/, '/status') : `${ep.replace(/\/+$/, '')}/status`;
    try {
      const resp = await fetch(statusUrl);
      const data = await resp.json();
      if (resp.ok && data?.ok) {
        testAiOut.textContent = data.configured
          ? `Connected (${data.model || 'Google Gemini'} ready)`
          : 'Endpoint reachable, server GEMINI_API_KEY not configured yet.';
        testAiOut.style.color = data.configured ? 'var(--success)' : 'var(--warning)';
      } else {
        testAiOut.textContent = data?.error || `HTTP ${resp.status}`;
        testAiOut.style.color = 'var(--danger)';
      }
    } catch (err) {
      testAiOut.textContent = err?.message || 'Unable to reach server endpoint.';
      testAiOut.style.color = 'var(--danger)';
    }
  });

  aiStatusBar.append(epLabel, testAiBtn, testAiOut);
  aiCard.appendChild(aiStatusBar);
  host.appendChild(aiCard);

  // Card 2: Per-Tool AI Mode ON / OFF Switches
  const perToolCard = el('div', 'card');
  perToolCard.style.marginBottom = '16px';
  const perHead = el('div');
  perHead.style.display = 'flex';
  perHead.style.justifyContent = 'space-between';
  perHead.style.alignItems = 'center';
  perHead.style.flexWrap = 'wrap';
  perHead.style.gap = '10px';

  const perText = el('div');
  perText.appendChild(el('h3', '', `Per-Tool AI Mode ON / OFF Switches (${AI_MODE_TOOL_SPECS.length} Tools)`));
  perText.appendChild(el('p', 'settings-row-desc', 'Enable or disable the AI Mode column individually for each supported tool.'));

  const perActions = el('div');
  perActions.style.display = 'flex';
  perActions.style.gap = '8px';
  const allOnBtn = el('button', 'btn btn-primary', 'Turn All AI ON');
  allOnBtn.type = 'button';
  allOnBtn.addEventListener('click', async () => {
    AI_MODE_TOOL_SPECS.forEach((s) => {
      aiMode.perToolEnabled[s.id] = true;
    });
    await persistSettings('All 10 AI Mode switches turned ON.');
    renderActiveCategory();
  });
  const allOffBtn = el('button', 'btn', 'Turn All AI OFF');
  allOffBtn.type = 'button';
  allOffBtn.addEventListener('click', async () => {
    AI_MODE_TOOL_SPECS.forEach((s) => {
      aiMode.perToolEnabled[s.id] = false;
    });
    await persistSettings('All 10 AI Mode switches turned OFF.');
    renderActiveCategory();
  });
  perActions.append(allOnBtn, allOffBtn);
  perHead.append(perText, perActions);
  perToolCard.appendChild(perHead);

  const perGrid = el('div', 'settings-grid-2');
  perGrid.style.marginTop = '12px';
  AI_MODE_TOOL_SPECS.forEach((spec) => {
    const def = TOOL_DEFINITIONS.find((t) => t.id === spec.id);
    const checked = aiMode.perToolEnabled[spec.id] !== false;
    perGrid.appendChild(
      makeToggleRow(
        `${def ? def.name : spec.id} — ${spec.aiLabel}`,
        spec.capabilities,
        checked,
        async (val) => {
          aiMode.perToolEnabled[spec.id] = val;
          await persistSettings(`AI Mode ${val ? 'ON' : 'OFF'} for ${def ? def.name : spec.id}.`);
        }
      )
    );
  });
  perToolCard.appendChild(perGrid);
  host.appendChild(perToolCard);

  // Card 3: Webhook Token & Connected Services
  const secCard = el('div', 'card');
  secCard.style.marginBottom = '16px';
  secCard.appendChild(el('h3', '', 'Private Webhook Bearer Token (Never Included in Exports)'));
  secCard.appendChild(
    el(
      'p',
      'settings-row-desc',
      `Stored Token: ${maskSecretValue(currentSecrets.customWebhookToken)}`
    )
  );

  const secGrid = el('div', 'settings-grid-2');
  secGrid.style.marginTop = '12px';
  secGrid.appendChild(
    makeInputRow(
      'Webhook Bearer Token (Optional)',
      'Sent only to your configured webhook endpoints when explicitly triggered.',
      'password',
      currentSecrets.customWebhookToken,
      'Bearer secret',
      async (v) => {
        currentSecrets = await saveLocalSecrets({ ...currentSecrets, customWebhookToken: v });
        showToast('Webhook token saved locally.');
        renderActiveCategory();
      }
    )
  );

  const clearSecBtn = el('button', 'btn btn-danger', 'Clear Stored Token');
  clearSecBtn.type = 'button';
  clearSecBtn.style.alignSelf = 'center';
  clearSecBtn.addEventListener('click', async () => {
    const ok = await openConfirmDialog({
      title: 'Remove Saved Webhook Token?',
      body: 'Clears locally stored webhook token immediately.',
      acceptLabel: 'Clear Token',
    });
    if (!ok) return;
    currentSecrets = await saveLocalSecrets({ googleMapsApiKey: '', emailVerifyApiKey: '', customWebhookToken: '' });
    showToast('Local token cleared.');
    renderActiveCategory();
  });
  secGrid.appendChild(clearSecBtn);
  secCard.appendChild(secGrid);
  host.appendChild(secCard);

  // Card 4: Connected Endpoints
  const hookCard = el('div', 'card');
  hookCard.appendChild(el('h3', '', 'Webhooks & Connected Services'));
  const hookGrid = el('div', 'settings-grid-2');
  hookGrid.style.marginTop = '12px';

  [
    ['googleSheetsEnabled', 'googleSheetsWebhookUrl', 'Google Sheets Apps Script Webhook'],
    ['excelEnabled', 'excelWebhookUrl', 'Excel / Power Automate Webhook'],
    ['crmEnabled', 'crmWebhookUrl', 'CRM Lead Sync Webhook'],
    ['customWebhookEnabled', 'customWebhookUrl', 'Custom JSON Webhook URL'],
  ].forEach(([flagKey, urlKey, label]) => {
    const box = el('div', 'settings-row');
    box.style.flexDirection = 'column';
    box.style.alignItems = 'stretch';

    const top = el('div');
    top.style.display = 'flex';
    top.style.justifyContent = 'space-between';
    top.style.alignItems = 'center';
    top.appendChild(el('div', 'settings-row-title', label));

    const sw = el('label', 'switch');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = Boolean(integ[flagKey]);
    cb.addEventListener('change', async () => {
      currentSettings.integrations[flagKey] = cb.checked;
      await persistSettings(`${label}: ${cb.checked ? 'Connected' : 'Disconnected'}`);
    });
    sw.append(cb, el('span', 'slider'));
    top.appendChild(sw);

    const urlInp = document.createElement('input');
    urlInp.className = 'input';
    urlInp.type = 'url';
    urlInp.placeholder = 'https://...';
    urlInp.value = integ[urlKey] || '';
    urlInp.addEventListener('change', async () => {
      currentSettings.integrations[urlKey] = urlInp.value.trim();
      await persistSettings(`${label} endpoint saved.`);
    });

    const actRow = el('div');
    actRow.style.display = 'flex';
    actRow.style.gap = '8px';
    const testBtn = el('button', 'btn', 'Test Connection');
    testBtn.type = 'button';
    testBtn.addEventListener('click', async () => {
      const target = (currentSettings.integrations[urlKey] || '').trim();
      if (!/^https:\/\//i.test(target)) {
        showToast('Enter a valid https:// webhook URL first.');
        return;
      }
      try {
        const resp = await fetch(target, { method: 'HEAD' });
        showToast(`${label} reachable (HTTP ${resp.status}).`);
      } catch (err) {
        showToast(`${label} test note: ${err?.message || 'CORS or unreachable endpoint'}.`);
      }
    });

    const discBtn = el('button', 'btn', 'Disconnect');
    discBtn.type = 'button';
    discBtn.addEventListener('click', async () => {
      currentSettings.integrations[flagKey] = false;
      currentSettings.integrations[urlKey] = '';
      await persistSettings(`${label} disconnected.`);
      renderActiveCategory();
    });

    actRow.append(testBtn, discBtn);
    box.append(top, urlInp, actRow);
    hookGrid.appendChild(box);
  });

  hookCard.appendChild(hookGrid);
  host.appendChild(hookCard);
}

/* ============================================================================
 * 11. ACTIVITY LOGS (REAL DATA ONLY)
 * ============================================================================ */
async function renderActivityLogsSection(host) {
  currentLogs = await getActivityLogs(300);

  const actBtns = el('div');
  actBtns.style.display = 'flex';
  actBtns.style.gap = '8px';
  actBtns.style.flexWrap = 'wrap';

  const expCsvBtn = el('button', 'btn', 'Export Logs CSV');
  expCsvBtn.type = 'button';
  expCsvBtn.addEventListener('click', () => {
    const csv = exportRowsToCsv(currentLogs, ['timestamp', 'toolName', 'activityType', 'recordsProcessed', 'status', 'durationMs', 'summary', 'error']);
    compatDownloadBlob('advance-toolkit-activity-logs.csv', csv, 'text/csv');
    showToast('Exported activity logs as CSV.');
  });

  const expJsonBtn = el('button', 'btn', 'Export Logs JSON');
  expJsonBtn.type = 'button';
  expJsonBtn.addEventListener('click', () => {
    compatDownloadBlob('advance-toolkit-activity-logs.json', JSON.stringify(currentLogs, null, 2), 'application/json');
    showToast('Exported activity logs as JSON.');
  });

  const clearBtn = el('button', 'btn btn-danger', 'Clear Logs');
  clearBtn.type = 'button';
  clearBtn.addEventListener('click', async () => {
    const ok = await openConfirmDialog({
      title: 'Clear Activity Logs?',
      body: 'Removes all recorded activity logs from IndexedDB.',
      acceptLabel: 'Clear Logs',
    });
    if (!ok) return;
    await clearActivityLogs();
    currentLogs = [];
    showToast('Activity logs cleared.');
    renderActiveCategory();
  });

  actBtns.append(expCsvBtn, expJsonBtn, clearBtn);
  host.appendChild(makeSectionHeader('Activity Logs', `${currentLogs.length} real recorded activity event(s). Usage metrics are derived strictly from actual runs.`, actBtns));

  const filterCard = el('div', 'card');
  filterCard.style.marginBottom = '14px';
  const tb = el('div', 'settings-tool-toolbar');

  const sInp = document.createElement('input');
  sInp.className = 'input';
  sInp.type = 'search';
  sInp.style.flex = '1';
  sInp.placeholder = 'Filter logs by tool name, summary, or error...';
  sInp.value = logSearchQuery;
  sInp.addEventListener('input', () => {
    logSearchQuery = sInp.value;
    drawLogRows();
  });

  const statusSel = document.createElement('select');
  statusSel.className = 'select';
  statusSel.style.width = 'auto';
  [['all', 'All Statuses'], ['success', 'Success'], ['blocked', 'Blocked'], ['error', 'Error']].forEach(([v, l]) => {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = l;
    if (v === logStatusFilter) o.selected = true;
    statusSel.appendChild(o);
  });
  statusSel.addEventListener('change', () => {
    logStatusFilter = statusSel.value;
    drawLogRows();
  });

  const toolSel = document.createElement('select');
  toolSel.className = 'select';
  toolSel.style.width = 'auto';
  const allOpt = document.createElement('option');
  allOpt.value = 'all';
  allOpt.textContent = 'All Tools';
  toolSel.appendChild(allOpt);
  TOOL_DEFINITIONS.forEach((t) => {
    const o = document.createElement('option');
    o.value = t.id;
    o.textContent = t.name;
    if (t.id === logToolFilter) o.selected = true;
    toolSel.appendChild(o);
  });
  toolSel.addEventListener('change', () => {
    logToolFilter = toolSel.value;
    drawLogRows();
  });

  tb.append(sInp, statusSel, toolSel);
  filterCard.appendChild(tb);
  host.appendChild(filterCard);

  const tableWrap = el('div', 'table-wrap');
  const table = document.createElement('table');
  const thead = document.createElement('thead');
  const hr = document.createElement('tr');
  ['Tool Name', 'Activity Type', 'Date & Time', 'Records', 'Status', 'Duration', 'Summary / Error'].forEach((h) => hr.appendChild(el('th', '', h)));
  thead.appendChild(hr);
  const tbody = document.createElement('tbody');
  table.append(thead, tbody);
  tableWrap.appendChild(table);
  host.appendChild(tableWrap);

  function drawLogRows() {
    tbody.innerHTML = '';
    const q = logSearchQuery.trim().toLowerCase();
    const filtered = currentLogs.filter((l) => {
      if (logStatusFilter !== 'all' && l.status !== logStatusFilter) return false;
      if (logToolFilter !== 'all' && l.toolId !== logToolFilter) return false;
      if (q) {
        return `${l.toolName} ${l.activityType || ''} ${l.summary || ''} ${l.error || ''}`.toLowerCase().includes(q);
      }
      return true;
    });

    if (!filtered.length) {
      const tr = document.createElement('tr');
      const td = el('td', '', 'No activity logs match this filter yet. Run any enabled tool to record real activity.');
      td.colSpan = 7;
      td.style.textAlign = 'center';
      td.style.color = 'var(--text-muted)';
      td.style.padding = '22px';
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    filtered.forEach((l) => {
      const tr = document.createElement('tr');
      const statusCell = el('td', '', String(l.status || 'success').toUpperCase());
      statusCell.style.fontWeight = '700';
      statusCell.style.color = l.status === 'error' ? 'var(--danger)' : l.status === 'blocked' ? 'var(--warning)' : 'var(--success)';

      tr.append(
        el('td', '', l.toolName || l.toolId),
        el('td', '', l.activityType || 'Tool Execution'),
        el('td', 'tabular-nums', new Date(l.timestamp).toLocaleString()),
        el('td', 'tabular-nums', String(l.recordsProcessed || 0)),
        statusCell,
        el('td', 'tabular-nums', l.durationMs ? `${l.durationMs} ms` : '—'),
        el('td', '', l.error ? `${l.summary} (${l.error})` : (l.summary || '—'))
      );
      tbody.appendChild(tr);
    });
  }

  drawLogRows();
}

/* ============================================================================
 * 12. DEVELOPER OPTIONS, DISCOVERY REPORT & CROSS-BROWSER MATRIX & ABOUT
 * ============================================================================ */
function renderDeveloperSection(host) {
  const matrix = buildCrossBrowserMatrix();
  const caps = matrix.detectedCapabilities;

  const dlReportBtn = el('button', 'btn btn-primary', 'Download Compatibility & Discovery Report (JSON)');
  dlReportBtn.type = 'button';
  dlReportBtn.addEventListener('click', () => {
    const payload = {
      generatedAt: new Date().toISOString(),
      extension: 'Advance Toolkit MV3',
      copyright: COPYRIGHT_TEXT,
      copyrightUrl: COPYRIGHT_URL,
      compatibility: matrix,
      discovery: discoveryReport,
    };
    compatDownloadBlob('advance-toolkit-compatibility-discovery-report.json', JSON.stringify(payload, null, 2), 'application/json');
    showToast('Downloaded Compatibility & Tool Discovery Report.');
  });

  host.appendChild(makeSectionHeader('Developer Options & About', `${matrix.currentRuntimeLabel} · ${discoveryReport.discrepancyNote}`, dlReportBtn));

  // Live Feature-Detected Browser APIs
  const apiCard = el('div', 'card');
  apiCard.style.marginBottom = '16px';
  apiCard.appendChild(el('h3', '', 'Live Feature-Detected Browser Capabilities'));
  const apiGrid = el('div', 'settings-compat-grid');
  apiGrid.style.marginTop = '12px';

  Object.entries(caps.apis).forEach(([apiKey, info]) => {
    const box = el('div', 'settings-compat-card');
    const title = el('div', 'settings-row-title', apiKey);
    const status = el('div', '', info.label);
    status.style.fontSize = '12px';
    status.style.fontWeight = '700';
    status.style.color = info.supported ? 'var(--success)' : 'var(--warning)';
    const fb = el('div', 'settings-row-desc', `Fallback: ${info.fallback}`);
    box.append(title, status, fb);
    apiGrid.appendChild(box);
  });
  apiCard.appendChild(apiGrid);
  host.appendChild(apiCard);

  // Target Browsers Matrix
  const targetCard = el('div', 'card');
  targetCard.style.marginBottom = '16px';
  targetCard.appendChild(el('h3', '', 'Cross-Browser Target Compatibility Matrix'));
  targetCard.appendChild(el('p', 'settings-row-desc', 'Verified capabilities in the current runtime vs. supported Chromium browser targets.'));
  const tWrap = el('div', 'table-wrap');
  tWrap.style.marginTop = '12px';
  const tbl = document.createElement('table');
  const th = document.createElement('thead');
  const thr = document.createElement('tr');
  ['Browser', 'Platforms', 'Verification Status', 'Storage & UI', 'Notes'].forEach((h) => thr.appendChild(el('th', '', h)));
  th.appendChild(thr);
  const tb = document.createElement('tbody');
  matrix.targets.forEach((row) => {
    const tr = document.createElement('tr');
    tr.append(
      el('td', '', row.browser),
      el('td', '', row.platforms),
      el('td', '', row.status),
      el('td', '', `${row.features.storageLocal} · ${row.features.uiLayout}`),
      el('td', '', row.limitations)
    );
    tb.appendChild(tr);
  });
  tbl.append(th, tb);
  tWrap.appendChild(tbl);
  targetCard.appendChild(tWrap);
  host.appendChild(targetCard);

  // Tool Discovery Report (29 Tools Reconciled)
  const discCard = el('div', 'card');
  discCard.style.marginBottom = '16px';
  discCard.appendChild(el('h3', '', `Automatic Tool Discovery Report (${discoveryReport.actualCount} / ${discoveryReport.expectedCount} Tools)`));
  discCard.appendChild(el('p', 'settings-row-desc', discoveryReport.discrepancyNote));

  const dWrap = el('div', 'table-wrap');
  dWrap.style.marginTop = '12px';
  dWrap.style.maxHeight = '360px';
  const dTbl = document.createElement('table');
  const dTh = document.createElement('thead');
  const dThr = document.createElement('tr');
  ['#', 'Actual Tool Name', 'Internal ID', 'Category', 'Inputs / Outputs', 'Exports'].forEach((h) => dThr.appendChild(el('th', '', h)));
  dTh.appendChild(dThr);
  const dTb = document.createElement('tbody');
  discoveryReport.tools.forEach((t) => {
    const tr = document.createElement('tr');
    tr.append(
      el('td', 'tabular-nums', String(t.orderIndex)),
      el('td', '', t.name),
      el('td', '', t.id),
      el('td', '', t.category),
      el('td', '', `${t.inputs.join(', ')} → ${t.outputs.slice(0, 2).join(', ')}`),
      el('td', '', t.exportFormats.map((x) => x.toUpperCase()).join('/'))
    );
    dTb.appendChild(tr);
  });
  dTbl.append(dTh, dTb);
  dWrap.appendChild(dTbl);
  discCard.appendChild(dWrap);
  host.appendChild(discCard);

  // About & Copyright Card
  const aboutCard = el('div', 'card');
  aboutCard.appendChild(el('h3', '', 'About Advance Toolkit'));
  const crP = el('p', '');
  crP.style.fontSize = '13px';
  crP.style.color = 'var(--text-secondary)';
  crP.style.marginTop = '6px';
  const link = document.createElement('a');
  link.href = COPYRIGHT_URL;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = COPYRIGHT_OWNER;
  link.style.color = 'var(--accent)';
  link.style.fontWeight = '700';
  crP.append(
    document.createTextNode('Copyright: © 2026 '),
    link,
    document.createTextNode(`. All Rights Reserved. Schema v${currentSettings.schemaVersion} · MV3 Standard Extension.`)
  );
  aboutCard.appendChild(crP);
  host.appendChild(aboutCard);
}

/* ============================================================================
 * GLOBAL SETTINGS SEARCH ENGINE
 * ============================================================================ */
function buildSearchIndex() {
  const index = [];
  CATEGORY_META.forEach((cat) => {
    index.push({
      title: cat.label,
      meta: `Category · ${cat.desc}`,
      keywords: `${cat.id} ${cat.label} ${cat.desc}`.toLowerCase(),
      category: cat.id,
      toolId: null,
    });
  });

  discoveryReport.tools.forEach((t) => {
    index.push({
      title: t.name,
      meta: `Tool Config · ${t.id} · ${t.category}`,
      keywords: `${t.name} ${t.id} ${t.category} ${t.shortDesc} ${t.inputs.join(' ')} ${t.outputs.join(' ')}`.toLowerCase(),
      category: 'tool-config',
      toolId: t.id,
    });
  });

  const extraKeywords = [
    ['Master Extension Switch', 'general', 'general extension enable disable master off on'],
    ['Data Saver', 'data-saver', 'data saver mb bandwidth mobile data save-data'],
    ['Export Format (XLSX / CSV / JSON / TXT)', 'export', 'export xlsx csv json txt headers column width duplicate'],
    ['Backup & Restore JSON', 'data', 'backup restore export import json reset history storage'],
    ['Local API Keys & Webhooks', 'integrations', 'api key google maps webhook sheets crm secret'],
    ['Cross-Browser Compatibility Matrix', 'developer', 'chrome brave edge opera vivaldi quetta android mv3 discovery'],
    ['Activity Logs & Error History', 'logs', 'activity logs duration records errors history'],
    ['Performance & Battery Saver', 'performance', 'batch concurrency cache memory battery mobile'],
  ];
  extraKeywords.forEach(([title, category, kw]) => {
    index.push({ title, meta: `Setting · ${category}`, keywords: kw, category, toolId: null });
  });

  return index;
}

function setupGlobalSettingsSearch() {
  const input = document.getElementById('globalSettingsSearch');
  const dropdown = document.getElementById('globalSearchResults');
  if (!input || !dropdown) return;

  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    dropdown.innerHTML = '';
    if (!q) {
      dropdown.style.display = 'none';
      return;
    }
    const matches = buildSearchIndex().filter((item) => item.keywords.includes(q)).slice(0, 12);
    if (!matches.length) {
      const empty = el('div', 'settings-search-item-meta', 'No matching tools or settings found.');
      empty.style.padding = '8px 10px';
      dropdown.appendChild(empty);
      dropdown.style.display = 'flex';
      return;
    }
    matches.forEach((m) => {
      const btn = el('button', 'settings-search-item');
      btn.type = 'button';
      btn.appendChild(el('div', 'settings-search-item-title', m.title));
      btn.appendChild(el('div', 'settings-search-item-meta', m.meta));
      btn.addEventListener('click', () => {
        dropdown.style.display = 'none';
        input.value = '';
        switchCategory(m.category, m.toolId);
      });
      dropdown.appendChild(btn);
    });
    dropdown.style.display = 'flex';
  });

  document.addEventListener('click', (e) => {
    if (!dropdown.contains(e.target) && !input.contains(e.target)) {
      dropdown.style.display = 'none';
    }
  });
}

function renderSettingsMenu(host) {
  const enabledCount = discoveryReport.tools.filter((t) => t.enabled).length;
  host.appendChild(
    makeSectionHeader(
      'Settings Menu',
      'Select any category below to open it individually. Use Back to return to this menu.'
    )
  );

  const list = el('div', 'settings-menu-list');
  CATEGORY_META.forEach((cat) => {
    const item = el('button', 'settings-menu-item');
    item.type = 'button';

    const left = el('div', 'settings-menu-item-left');
    const iconBadge = el('div', 'settings-menu-num');
    iconBadge.style.background = cat.gradient || 'linear-gradient(135deg, #2563EB, #06B6D4)';
    iconBadge.style.color = '#ffffff';
    iconBadge.style.border = 'none';
    iconBadge.style.boxShadow = `0 4px 12px ${cat.glow || 'rgba(37,99,235,0.35)'}`;
    iconBadge.appendChild(createCategoryIconSvg(cat.id));
    left.appendChild(iconBadge);

    const textWrap = el('div');
    textWrap.style.minWidth = '0';
    const title = (I18N.en && I18N.en[cat.i18nKey]) || cat.label;
    textWrap.appendChild(el('div', 'settings-menu-item-title', title));
    textWrap.appendChild(el('div', 'settings-menu-item-desc', cat.desc));
    left.appendChild(textWrap);

    const right = el('div', 'settings-menu-item-right');
    if (cat.id === 'tools') {
      right.appendChild(el('span', 'tabular-nums', `${enabledCount}/${discoveryReport.actualCount} Active`));
    } else if (cat.id === 'logs') {
      right.appendChild(el('span', 'tabular-nums', `${currentLogs.length} Logs`));
    }
    const chevron = el('span', '', '›');
    chevron.style.fontSize = '20px';
    chevron.style.lineHeight = '1';
    right.appendChild(chevron);

    item.append(left, right);
    item.addEventListener('click', () => switchCategory(cat.id));
    list.appendChild(item);
  });
  host.appendChild(list);
}

function renderActiveCategory() {
  const host = document.getElementById('settingsPanelHost');
  if (!host) return;
  host.innerHTML = '';

  if (!activeCategory) {
    renderSettingsMenu(host);
    isLocalizingSettings = true;
    try {
      localizeDomTree(host, 'en');
    } finally {
      isLocalizingSettings = false;
    }
    return;
  }

  const meta = CATEGORY_META.find((c) => c.id === activeCategory);
  const backBar = el('div', 'settings-back-bar');
  const backBtn = el('button', 'btn settings-back-btn', '← Back to Settings Menu');
  backBtn.type = 'button';
  backBtn.addEventListener('click', () => openSettingsMenu());

  const activeTitle = el('div', 'settings-row-title', (I18N.en && meta && I18N.en[meta.i18nKey]) || meta?.label || '');
  backBar.append(backBtn, activeTitle);
  host.appendChild(backBar);

  if (activeCategory === 'general') renderGeneralSection(host);
  else if (activeCategory === 'data-saver') void renderDataSaverSection(host);
  else if (activeCategory === 'tools') renderToolsSection(host);
  else if (activeCategory === 'tool-config') renderIndividualToolConfigSection(host);
  else if (activeCategory === 'automation') renderAutomationSection(host);
  else if (activeCategory === 'data') void renderDataSection(host);
  else if (activeCategory === 'export') renderExportSection(host);
  else if (activeCategory === 'performance') renderPerformanceSection(host);
  else if (activeCategory === 'integrations') renderIntegrationsSection(host);
  else if (activeCategory === 'logs') void renderActivityLogsSection(host);
  else if (activeCategory === 'developer') renderDeveloperSection(host);
  else {
    openSettingsMenu();
    return;
  }

  isLocalizingSettings = true;
  try {
    localizeDomTree(host, 'en');
  } finally {
    isLocalizingSettings = false;
  }
}

/* ============================================================================
 * 1B. DATA SAVER (Single Facebook-app-style ON/OFF switch)
 * ============================================================================ */
function sendBgSaverMessage(payload) {
  return new Promise((resolve) => {
    try {
      if (typeof chrome !== "undefined" && chrome.runtime?.sendMessage) {
        chrome.runtime.sendMessage(payload, (resp) => {
          if (chrome.runtime.lastError) {
            resolve(null);
            return;
          }
          resolve(resp || null);
        });
      } else {
        resolve(null);
      }
    } catch {
      resolve(null);
    }
  });
}

async function renderDataSaverSection(host) {
  if (!currentSettings.dataSaver) {
    currentSettings.dataSaver = createDefaultAdvancedSettings().dataSaver;
  }
  const ds = currentSettings.dataSaver;
  const isOn = ds.enabled !== false;

  host.appendChild(
    makeSectionHeader(
      "Data Saver",
      "Use less mobile data across the extension with a single switch."
    )
  );

  const card = el("div", "card");
  card.style.cssText = isOn
    ? "border:1px solid rgba(16,185,129,0.5);background:linear-gradient(135deg, rgba(6,78,59,0.28), rgba(15,23,42,0.82));padding:20px;"
    : "border:1px solid rgba(148,163,184,0.3);background:rgba(15,23,42,0.65);padding:20px;";

  const statusText = el("div", "", isOn ? "On" : "Off");
  statusText.style.cssText = isOn
    ? "font-size:12px;font-weight:800;color:#34d399;margin-bottom:8px;"
    : "font-size:12px;font-weight:800;color:#94a3b8;margin-bottom:8px;";
  card.appendChild(statusText);

  card.appendChild(
    makeToggleRow(
      "Data Saver",
      "Uses less mobile data by loading once, capping page reads, blocking background reloads, and clearing temporary tool data automatically. Saved Workspace records stay safe.",
      isOn,
      async (val) => {
        try { sessionStorage.removeItem("tk_psu_meta_cache_v1"); } catch { /* ignore */ }
        currentSettings.dataSaver = {
          ...ds,
          enabled: val,
          profile: val ? "balanced" : "standard",
          maxHtmlKb: val ? 64 : 320,
          maxFbHeadKb: val ? 48 : 128,
          stopAfterHead: true,
          stopOnLoginWall: true,
          blockMediaBinary: true,
          stripImagesFromBackgroundFetch: true,
          sendSaveDataHeader: val,
          forceHttpCache: false,
          cacheTtlMinutes: 0,
          maxCacheEntries: 0,
          singleRequestOnly: true,
          offlineFirstMode: false,
          skipDuplicateLiveChecks: true,
          profileShortUrlLiveFetch: true,
          keepToolsCached: true,
          maxParallelRequests: val ? 1 : 2,
          autoCacheSessionUrls: false,
          showKbUsageInTools: val,
          robotsCacheEnabled: false,
          maxDailyMbBudget: 0,
          enforceBudgetCap: false,
        };
        currentSettings.general.dataSaverMode = val;
        await persistSettings(val ? "Data Saver turned On." : "Data Saver turned Off.");
        void sendBgSaverMessage({ action: "SYNC_DATA_SAVER_CONFIG", dataSaver: { ...currentSettings.dataSaver } });
        void sendBgSaverMessage({ action: "CLEAR_DATA_SAVER_CACHE", resetStats: false });
        renderActiveCategory();
      }
    )
  );

  host.appendChild(card);
}

function setSidebarOpen(open) {
  const drawer = document.getElementById('sidebarDrawer');
  const backdrop = document.getElementById('sidebarBackdrop');
  const openBtn = document.getElementById('sidebarOpenBtn');
  if (drawer) {
    drawer.classList.toggle('is-open', open);
    drawer.setAttribute('aria-hidden', String(!open));
  }
  if (backdrop) backdrop.classList.toggle('is-open', open);
  if (openBtn) openBtn.setAttribute('aria-expanded', String(open));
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
  if (backdrop) backdrop.addEventListener('click', () => setSidebarOpen(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setSidebarOpen(false);
  });

  const sidebarMenuBtn = document.getElementById('sidebarSettingsMenuBtn');
  if (sidebarMenuBtn) sidebarMenuBtn.addEventListener('click', () => openSettingsMenu());

  document.querySelectorAll('.nav-btn[data-cat]').forEach((btn) => {
    btn.addEventListener('click', () => switchCategory(btn.dataset.cat));
  });

  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
    try {
      await new Promise((resolve) => {
        chrome.runtime.sendMessage({ action: 'FORCE_SYNC_SETTINGS' }, () => {
          void chrome.runtime.lastError;
          resolve();
        });
      });
    } catch {
      // ignore outside extension runtime
    }
  }

  [currentSettings, currentSecrets, currentStats, currentLogs] = await Promise.all([
    loadAdvancedSettings(),
    loadLocalSecrets(),
    loadStats(),
    getActivityLogs(200),
  ]);
  currentSettings = normalizeAndMigrateSettings(currentSettings);
  discoveryReport = discoverExtensionTools(currentSettings, currentStats, currentLogs);

  applyAppearanceToDocument(currentSettings);
  applyLanguageLabels();
  const countBadge = document.getElementById('sidebarToolCount');
  if (countBadge) countBadge.textContent = String(discoveryReport.actualCount);

  setupGlobalSettingsSearch();
  setupSettingsLocalizationObserver();

  // Respect optional URL hash (?cat=tools or #tools)
  const params = new URLSearchParams(window.location.search);
  const reqCat = params.get('cat');
  const reqTool = params.get('tool');
  if (reqCat && CATEGORY_META.some((c) => c.id === reqCat)) {
    switchCategory(reqCat, reqTool);
  } else {
    renderActiveCategory();
  }

  // React to OS/browser languagechange when Interface Language is set to System Language
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('languagechange', () => {
      if (currentSettings?.general?.language === 'system') {
        applyAppearanceToDocument(currentSettings);
        applyLanguageLabels();
        renderActiveCategory();
      }
    });
  }

  // Real-time multi-window settings synchronization
  compatSubscribeStorageChanges(async () => {
    const next = await loadAdvancedSettings();
    if (next.updatedAt !== currentSettings.updatedAt) {
      currentSettings = next;
      currentLogs = await getActivityLogs(200);
      discoveryReport = discoverExtensionTools(currentSettings, currentStats, currentLogs);
      applyAppearanceToDocument(currentSettings);
      applyLanguageLabels();
      renderActiveCategory();
    }
  });
}

init();
