/**
 * Advance Toolkit — Centralized Versioned Settings Store, Migration & Secret Isolation
 * Persists via chrome.storage.local / browser.storage.local with multi-window sync,
 * orphan preservation, validated import/export, and live appearance application.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import {
  compatStorageGet,
  compatStorageSet,
  compatSubscribeStorageChanges,
  detectBrowserCapabilities,
} from './browser-compat.js';
import { TOOL_DEFINITIONS, DEFAULT_FEATURE_TOGGLES, createDefaultAiModePerTool } from '../tools/registry.js';
import { SETTINGS_KEY, notifyToolkitSync } from '../data/storage.js';
import { resolveLanguagePreference } from './i18n.js';
import { MAX_INLINE_BANNER_BYTES, saveBannerImageToIDB } from './theme-media.js';

export const THEME_ASSET_VERSION = '1.0.0';

export const SETTINGS_SCHEMA_VERSION = 2;
export const SECRETS_STORAGE_KEY = 'toolkit_secrets_v2';
export const BACKUP_HISTORY_KEY = 'toolkit_backup_history_v2';

export const DATA_SAVER_PROFILES = {
  ultra: {
    id: 'ultra',
    enabled: true,
    maxHtmlKb: 48,
    maxFbHeadKb: 32,
    stopAfterHead: true,
    stopOnLoginWall: true,
    blockMediaBinary: true,
    stripImagesFromBackgroundFetch: true,
    sendSaveDataHeader: true,
    forceHttpCache: true,
    cacheTtlMinutes: 180,
    maxCacheEntries: 250,
    singleRequestOnly: true,
    offlineFirstMode: false,
    skipDuplicateLiveChecks: true,
    profileShortUrlLiveFetch: true,
    keepToolsCached: true,
    maxParallelRequests: 1,
    autoCacheSessionUrls: true,
    showKbUsageInTools: true,
    robotsCacheEnabled: true,
  },
  balanced: {
    id: 'balanced',
    enabled: true,
    maxHtmlKb: 128,
    maxFbHeadKb: 64,
    stopAfterHead: true,
    stopOnLoginWall: true,
    blockMediaBinary: true,
    stripImagesFromBackgroundFetch: true,
    sendSaveDataHeader: true,
    forceHttpCache: true,
    cacheTtlMinutes: 30,
    maxCacheEntries: 120,
    singleRequestOnly: true,
    offlineFirstMode: false,
    skipDuplicateLiveChecks: true,
    profileShortUrlLiveFetch: true,
    keepToolsCached: true,
    maxParallelRequests: 2,
    autoCacheSessionUrls: true,
    showKbUsageInTools: true,
    robotsCacheEnabled: true,
  },
  standard: {
    id: 'standard',
    enabled: true,
    maxHtmlKb: 320,
    maxFbHeadKb: 128,
    stopAfterHead: false,
    stopOnLoginWall: true,
    blockMediaBinary: true,
    stripImagesFromBackgroundFetch: false,
    sendSaveDataHeader: false,
    forceHttpCache: false,
    cacheTtlMinutes: 15,
    maxCacheEntries: 80,
    singleRequestOnly: false,
    offlineFirstMode: false,
    skipDuplicateLiveChecks: true,
    profileShortUrlLiveFetch: true,
    keepToolsCached: true,
    maxParallelRequests: 4,
    autoCacheSessionUrls: true,
    showKbUsageInTools: true,
    robotsCacheEnabled: true,
  },
  offline: {
    id: 'offline',
    enabled: true,
    maxHtmlKb: 32,
    maxFbHeadKb: 32,
    stopAfterHead: true,
    stopOnLoginWall: true,
    blockMediaBinary: true,
    stripImagesFromBackgroundFetch: true,
    sendSaveDataHeader: true,
    forceHttpCache: true,
    cacheTtlMinutes: 1440,
    maxCacheEntries: 500,
    singleRequestOnly: true,
    offlineFirstMode: true,
    skipDuplicateLiveChecks: true,
    profileShortUrlLiveFetch: false,
    keepToolsCached: true,
    maxParallelRequests: 1,
    autoCacheSessionUrls: true,
    showKbUsageInTools: true,
    robotsCacheEnabled: true,
  },
};

export function createDefaultAdvancedSettings() {
  const caps = detectBrowserCapabilities();
  const isMobile = Boolean(caps.env?.isMobile);

  const enabledTools = {};
  for (const t of TOOL_DEFINITIONS) {
    enabledTools[t.id] = true;
  }

  return {
    schemaVersion: SETTINGS_SCHEMA_VERSION,
    theme: 'dark',
    enabledTools,
    favoriteToolIds: [],
    featureToggles: { ...DEFAULT_FEATURE_TOGGLES },
    toolFeatureOverrides: {},
    aiMode: {
      globalEnabled: true,
      providerMode: 'builtin',
      customApiBaseUrl: '',
      customApiPath: '/api/ai-mode/execute',
      perToolEnabled: createDefaultAiModePerTool(),
    },
    general: {
      extensionEnabled: true,
      dataSaverMode: true,
      defaultHomepage: 'overview',
      startupBehavior: 'open_dashboard',
      language: 'en',
      autoSaveResults: true,
      autoBackupEnabled: false,
      globalNotifications: true,
      soundEffects: false,
      compactMode: false,
      defaultExportFormat: 'xlsx',
      duplicateDetection: true,
      confirmDelete: true,
    },
    appearance: {
      themeMode: 'dark', // 'light' | 'dark' | 'system'
      uiTheme: 'neon-blue',
      recentActivityTheme: 'auto',
      homeTheme: 'sapphire-command',
      allToolsTheme: 'obsidian-blue',
      toolInteriorTheme: 'azure-horizon',
      glowIntensity: 'balanced',
      backgroundStyle: 'gradient',
      offlineAssetsOnly: true,
      customBanner: {
        enabled: false,
        imageDataUrl: '',
        imageUrl: '',
        hasLocalImage: false,
        headline: 'Welcome to Your Advance Toolkit',
        tagline: 'Custom Workspace Banner',
        description: 'Everything you need to research, extract, verify, and manage business data in one place.',
      },
      accentColor: '#2563EB',
      primaryColor: '#1D4ED8',
      surfaceTone: 'slate', // 'slate' | 'neutral'
      fontSize: 'md', // 'sm' | 'md' | 'lg'
      fontFamily: 'dm-sans', // 'dm-sans' | 'plus-jakarta' | 'manrope' | 'system'
      sidebarDefaultOpen: false,
      compactMode: false,
      buttonStyle: 'rounded', // 'rounded' | 'pill' | 'sharp'
      borderRadius: 12,
      animationsEnabled: true,
    },
    automation: {
      autoSaveResults: true,
      autoRemoveDuplicates: true,
      autoCleanUrls: true,
      autoFormatExports: true,
      autoDetectInvalidRecords: true,
      scheduledIntervalMinutes: 0,
      autoBackupFrequency: 'off',
      workflowPresets: [
        {
          id: 'preset_b2b_clean',
          name: 'Clean B2B Lead Export',
          description: 'Auto-clean URLs, strip duplicates, preserve source URLs, export XLSX.',
          config: { autoCleanUrls: true, autoRemoveDuplicates: true, autoFormatExports: true, defaultExportFormat: 'xlsx' },
        },
        {
          id: 'preset_mobile_lite',
          name: 'Mobile Battery Saver Mode',
          description: 'Lowers concurrency to 2, batch size 20, compact spacing.',
          config: { batchSize: 20, concurrentTasks: 2, batterySaverMode: true, compactMode: true },
        },
      ],
    },
    exportFormatting: {
      defaultFormat: 'xlsx',
      preserveHeaders: true,
      autoColumnWidth: true,
      removeEmptyRows: true,
      removeDuplicatesOnExport: true,
      dateFormat: 'iso',
      includeSourceUrl: true,
      includeStatus: true,
      preserveOriginalData: true,
      selectedColumns: ['title', 'url', 'sourceUrl', 'category', 'verificationStatus', 'collectedAt'],
    },
    privacySecurity: {
      localOnlyMode: false,
      externalRequestsAllowed: true,
      maskSensitiveFields: false,
      requireExportConfirmation: false,
      confirmDelete: true,
      clearHistoryOnExit: false,
    },
    performance: {
      batchSize: isMobile ? 20 : 50,
      concurrentTasks: isMobile ? 2 : 4,
      cacheEnabled: true,
      maxCacheEntries: isMobile ? 200 : 500,
      memorySaverMode: isMobile,
      backgroundProcessingAllowed: true,
      batterySaverMode: isMobile,
      largeFileChunkSize: isMobile ? 500 : 2000,
      completionNotifications: true,
    },
    dataSaver: {
      enabled: true,
      profile: 'balanced',
      maxHtmlKb: 64,
      maxFbHeadKb: 48,
      stopAfterHead: true,
      stopOnLoginWall: true,
      blockMediaBinary: true,
      stripImagesFromBackgroundFetch: true,
      sendSaveDataHeader: true,
      forceHttpCache: false,
      cacheTtlMinutes: 0,
      maxCacheEntries: 0,
      singleRequestOnly: true,
      offlineFirstMode: false,
      skipDuplicateLiveChecks: true,
      profileShortUrlLiveFetch: true,
      keepToolsCached: true,
      maxParallelRequests: 1,
      autoCacheSessionUrls: false,
      showKbUsageInTools: true,
      robotsCacheEnabled: false,
      maxDailyMbBudget: 0,
      enforceBudgetCap: false,
    },
    integrations: {
      googleSheetsWebhookUrl: '',
      excelWebhookUrl: '',
      crmWebhookUrl: '',
      customWebhookUrl: '',
      googleSheetsEnabled: false,
      excelEnabled: false,
      crmEnabled: false,
      customWebhookEnabled: false,
    },
    toolConfigs: {},
    orphanedConfigs: {},
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Non-destructive migration & schema normalization from v1 settings.
 */
export function normalizeAndMigrateSettings(rawSaved) {
  const defaults = createDefaultAdvancedSettings();
  if (!rawSaved || typeof rawSaved !== 'object') {
    return defaults;
  }

  const savedThemeMode =
    rawSaved.appearance?.themeMode ||
    (rawSaved.theme === 'dark' ? 'dark' : 'light');

  const resolvedEffectiveTheme =
    savedThemeMode === 'system'
      ? (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
      : (savedThemeMode === 'dark' ? 'dark' : 'light');

  // Preserve enabled states + identify any orphaned toolConfigs
  const activeToolIds = new Set(TOOL_DEFINITIONS.map((t) => t.id));
  const mergedEnabledTools = { ...defaults.enabledTools, ...(rawSaved.enabledTools || {}) };
  const rawToolConfigs = rawSaved.toolConfigs && typeof rawSaved.toolConfigs === 'object' ? rawSaved.toolConfigs : {};
  const nextToolConfigs = {};
  const nextOrphaned = { ...(rawSaved.orphanedConfigs && typeof rawSaved.orphanedConfigs === 'object' ? rawSaved.orphanedConfigs : {}) };

  for (const [tid, cfg] of Object.entries(rawToolConfigs)) {
    if (activeToolIds.has(tid)) {
      nextToolConfigs[tid] = cfg;
    } else if (cfg && typeof cfg === 'object') {
      nextOrphaned[tid] = { ...cfg, orphanedAt: cfg.orphanedAt || new Date().toISOString() };
    }
  }

  // Re-attach if a previously orphaned tool ID was re-added in TOOL_DEFINITIONS
  for (const tid of activeToolIds) {
    if (!nextToolConfigs[tid] && nextOrphaned[tid]) {
      const restored = { ...nextOrphaned[tid] };
      delete restored.orphanedAt;
      nextToolConfigs[tid] = restored;
      delete nextOrphaned[tid];
    }
  }

  const rawAiMode = rawSaved.aiMode && typeof rawSaved.aiMode === 'object' ? rawSaved.aiMode : undefined;

  const validUiThemes = new Set([
    'neon-blue',
    'purple-galaxy',
    'emerald-green',
    'golden-amber',
    'light-premium',
    'ocean-wave',
  ]);
  const resolvedUiTheme = 'neon-blue';
  const effectiveThemeMode = 'dark';
  const finalDarkOrLight = 'dark';

  const rawBanner = rawSaved.appearance?.customBanner;

  const resolvedActivityTheme = 'auto';

  const validToolIdSet = new Set(TOOL_DEFINITIONS.map((t) => t.id));
  const rawFavs = Array.isArray(rawSaved.favoriteToolIds) ? rawSaved.favoriteToolIds : [];
  const favoriteToolIds = Array.from(
    new Set(rawFavs.filter((id) => typeof id === 'string' && validToolIdSet.has(id)))
  );

  return {
    schemaVersion: SETTINGS_SCHEMA_VERSION,
    theme: finalDarkOrLight,
    enabledTools: mergedEnabledTools,
    favoriteToolIds,
    featureToggles: { ...defaults.featureToggles, ...(rawSaved.featureToggles || {}) },
    toolFeatureOverrides:
      rawSaved.toolFeatureOverrides && typeof rawSaved.toolFeatureOverrides === 'object'
        ? rawSaved.toolFeatureOverrides
        : {},
    aiMode: {
      globalEnabled: rawAiMode ? rawAiMode.globalEnabled !== false : defaults.aiMode.globalEnabled,
      providerMode: rawAiMode?.providerMode === 'custom' ? 'custom' : 'builtin',
      customApiBaseUrl: String(rawAiMode?.customApiBaseUrl || ''),
      customApiPath: String(rawAiMode?.customApiPath || '/api/ai-mode/execute'),
      perToolEnabled: {
        ...defaults.aiMode.perToolEnabled,
        ...(rawAiMode?.perToolEnabled && typeof rawAiMode.perToolEnabled === 'object' ? rawAiMode.perToolEnabled : {}),
      },
    },
    general: {
      ...defaults.general,
      ...(rawSaved.general || {}),
      dataSaverMode: rawSaved.dataSaver
        ? rawSaved.dataSaver.enabled !== false
        : rawSaved.general?.dataSaverMode !== false,
      language: ['system', 'en', 'bn'].includes(rawSaved.general?.language)
        ? rawSaved.general.language
        : defaults.general.language,
    },
    appearance: {
      ...defaults.appearance,
      ...(rawSaved.appearance || {}),
      themeMode: effectiveThemeMode,
      uiTheme: resolvedUiTheme,
      recentActivityTheme: resolvedActivityTheme,
      homeTheme: rawSaved.appearance?.homeTheme || defaults.appearance.homeTheme || 'sapphire-command',
      allToolsTheme: rawSaved.appearance?.allToolsTheme || defaults.appearance.allToolsTheme || 'obsidian-blue',
      toolInteriorTheme: rawSaved.appearance?.toolInteriorTheme || defaults.appearance.toolInteriorTheme || 'azure-horizon',
      glowIntensity: ['off', 'subtle', 'balanced', 'vivid'].includes(String(rawSaved.appearance?.glowIntensity))
        ? rawSaved.appearance.glowIntensity
        : 'balanced',
      backgroundStyle: ['gradient', 'cosmic', 'grid', 'solid'].includes(String(rawSaved.appearance?.backgroundStyle))
        ? rawSaved.appearance.backgroundStyle
        : 'gradient',
      offlineAssetsOnly: rawSaved.appearance?.offlineAssetsOnly !== false,
      customBanner: {
        ...defaults.appearance.customBanner,
        ...(rawBanner && typeof rawBanner === 'object' ? rawBanner : {}),
      },
    },
    automation: {
      ...defaults.automation,
      ...(rawSaved.automation || {}),
      workflowPresets: Array.isArray(rawSaved.automation?.workflowPresets)
        ? rawSaved.automation.workflowPresets
        : defaults.automation.workflowPresets,
    },
    exportFormatting: {
      ...defaults.exportFormatting,
      ...(rawSaved.exportFormatting || {}),
      selectedColumns: Array.isArray(rawSaved.exportFormatting?.selectedColumns)
        ? rawSaved.exportFormatting.selectedColumns
        : defaults.exportFormatting.selectedColumns,
    },
    privacySecurity: {
      localOnlyMode: false,
      externalRequestsAllowed: true,
      maskSensitiveFields: false,
      requireExportConfirmation: false,
      confirmDelete: rawSaved.general?.confirmDelete !== false,
      clearHistoryOnExit: false,
    },
    performance: { ...defaults.performance, ...(rawSaved.performance || {}) },
    dataSaver: (() => {
      const ds = rawSaved.dataSaver && typeof rawSaved.dataSaver === 'object' ? rawSaved.dataSaver : {};
      const clampNum = (v, min, max, fallback) => {
        const n = Number(v);
        return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fallback;
      };
      const enabled =
        typeof ds.enabled === 'boolean'
          ? ds.enabled
          : rawSaved.general?.dataSaverMode !== false;
      const profile = ['ultra', 'balanced', 'standard', 'offline', 'custom'].includes(ds.profile)
        ? ds.profile
        : defaults.dataSaver.profile;
      return {
        ...defaults.dataSaver,
        ...ds,
        enabled,
        profile,
        maxHtmlKb: clampNum(ds.maxHtmlKb, 32, 512, defaults.dataSaver.maxHtmlKb),
        maxFbHeadKb: clampNum(ds.maxFbHeadKb, 32, 256, defaults.dataSaver.maxFbHeadKb),
        cacheTtlMinutes: clampNum(ds.cacheTtlMinutes, 5, 1440, defaults.dataSaver.cacheTtlMinutes),
        maxCacheEntries: clampNum(ds.maxCacheEntries, 20, 500, defaults.dataSaver.maxCacheEntries),
        maxParallelRequests: clampNum(ds.maxParallelRequests, 1, 6, defaults.dataSaver.maxParallelRequests),
        maxDailyMbBudget: clampNum(ds.maxDailyMbBudget, 0, 1000, defaults.dataSaver.maxDailyMbBudget),
        stopAfterHead: ds.stopAfterHead !== false,
        stopOnLoginWall: ds.stopOnLoginWall !== false,
        blockMediaBinary: ds.blockMediaBinary !== false,
        stripImagesFromBackgroundFetch: ds.stripImagesFromBackgroundFetch !== false,
        sendSaveDataHeader: ds.sendSaveDataHeader !== false,
        forceHttpCache: ds.forceHttpCache !== false,
        singleRequestOnly: ds.singleRequestOnly !== false,
        offlineFirstMode: Boolean(ds.offlineFirstMode),
        skipDuplicateLiveChecks: ds.skipDuplicateLiveChecks !== false,
        profileShortUrlLiveFetch: ds.profileShortUrlLiveFetch !== false,
        keepToolsCached: ds.keepToolsCached !== false,
        autoCacheSessionUrls: ds.autoCacheSessionUrls !== false,
        showKbUsageInTools: ds.showKbUsageInTools !== false,
        robotsCacheEnabled: ds.robotsCacheEnabled !== false,
        enforceBudgetCap: Boolean(ds.enforceBudgetCap),
      };
    })(),
    integrations: { ...defaults.integrations, ...(rawSaved.integrations || {}) },
    toolConfigs: nextToolConfigs,
    orphanedConfigs: nextOrphaned,
    updatedAt: rawSaved.updatedAt || defaults.updatedAt,
  };
}

export async function loadAdvancedSettings() {
  const res = await compatStorageGet([SETTINGS_KEY]);
  return normalizeAndMigrateSettings(res[SETTINGS_KEY]);
}

export async function saveAdvancedSettings(nextSettings) {
  const normalized = normalizeAndMigrateSettings(nextSettings);
  // Keep chrome.storage.local strictly compact (no large Base64 images)
  const rawImg = normalized.appearance?.customBanner?.imageDataUrl || '';
  if (rawImg.startsWith('data:image/') && rawImg.length > MAX_INLINE_BANNER_BYTES) {
    await saveBannerImageToIDB(rawImg);
    normalized.appearance.customBanner = {
      ...normalized.appearance.customBanner,
      imageDataUrl: '',
      hasLocalImage: true,
    };
  }
  normalized.updatedAt = new Date().toISOString();
  await compatStorageSet({ [SETTINGS_KEY]: normalized });
  if (typeof window !== 'undefined' && window.__TK_THEME_BOOT__?.saveMirror) {
    window.__TK_THEME_BOOT__.saveMirror(normalized.appearance);
  }
  notifyToolkitSync(`storage:${SETTINGS_KEY}`);
  return normalized;
}

/**
 * Secrets are stored separately in local extension storage and NEVER exported in backups.
 */
export async function loadLocalSecrets() {
  const res = await compatStorageGet([SECRETS_STORAGE_KEY]);
  const raw = res[SECRETS_STORAGE_KEY];
  if (!raw || typeof raw !== 'object') {
    return {
      googleMapsApiKey: '',
      emailVerifyApiKey: '',
      customWebhookToken: '',
      updatedAt: null,
    };
  }
  return {
    googleMapsApiKey: String(raw.googleMapsApiKey || ''),
    emailVerifyApiKey: String(raw.emailVerifyApiKey || ''),
    customWebhookToken: String(raw.customWebhookToken || ''),
    updatedAt: raw.updatedAt || null,
  };
}

export async function saveLocalSecrets(secrets) {
  const payload = {
    googleMapsApiKey: String(secrets?.googleMapsApiKey || '').trim(),
    emailVerifyApiKey: String(secrets?.emailVerifyApiKey || '').trim(),
    customWebhookToken: String(secrets?.customWebhookToken || '').trim(),
    updatedAt: new Date().toISOString(),
  };
  await compatStorageSet({ [SECRETS_STORAGE_KEY]: payload });
  return payload;
}

export function maskSecretValue(val) {
  const s = String(val || '').trim();
  if (!s) return 'Not configured';
  if (s.length <= 8) return '••••••••';
  return `${s.slice(0, 4)}••••••••${s.slice(-4)}`;
}

/**
 * Get effective tool configuration combining conditional schema defaults + saved per-tool config + global overrides.
 */
export function getToolEffectiveConfig(settings, toolId) {
  const found = TOOL_DEFINITIONS.find((t) => t.id === toolId);
  if (!found) return {};
  const perTool = settings?.toolConfigs && typeof settings.toolConfigs === 'object' ? settings.toolConfigs[toolId] : null;
  return { ...(perTool || {}) };
}

/**
 * Apply Appearance & Theme settings live onto documentElement for zero-latency preview & persistence.
 */
export function applyAppearanceToDocument(settings) {
  if (typeof document === 'undefined') return;
  const normalized = normalizeAndMigrateSettings(settings);
  const app = normalized.appearance;
  const root = document.documentElement;

  // Permanent Dark Mode only — all alternate themes removed
  const uiTheme = 'neon-blue';
  const isDark = true;

  root.classList.add('dark');
  root.classList.toggle('compact-mode', Boolean(app.compactMode || normalized.general.compactMode));
  root.classList.toggle('no-animations', app.animationsEnabled === false);

  root.style.setProperty('--accent', '#2563EB');
  root.style.setProperty('--accent-hover', '#2563EB');
  root.style.setProperty('--radius', '12px');
  root.style.setProperty('--font-size-base', '14px');

  root.dataset.uiTheme = uiTheme;
  root.dataset.theme = 'dark';
  root.dataset.activityTheme = uiTheme;
  root.dataset.buttonStyle = 'rounded';
  root.dataset.surfaceTone = 'slate';
  root.dataset.homeTheme = 'sapphire-command';
  root.dataset.toolsTheme = 'obsidian-blue';
  root.dataset.toolTheme = 'azure-horizon';
  root.dataset.glowIntensity = 'balanced';
  root.dataset.bgStyle = 'gradient';
  root.dataset.themeAssetVersion = THEME_ASSET_VERSION;
  root.dataset.themeSource = 'local-bundled';
  if (typeof window !== 'undefined' && window.__TK_THEME_BOOT__?.saveMirror) {
    window.__TK_THEME_BOOT__.saveMirror(app);
  }
  const effLang = resolveLanguagePreference(normalized.general?.language);
  root.lang = effLang;
  root.dataset.uiLang = effLang;
}

/**
 * Export settings bundle with ALL private credentials & tokens stripped automatically.
 */
export function buildSafeExportBundle(settings, options = { scope: 'all', toolId: null }) {
  const safe = normalizeAndMigrateSettings(settings);
  // Strip any secret-like keys defensively
  const cleanIntegrations = {
    ...safe.integrations,
  };
  delete cleanIntegrations.googleMapsApiKey;
  delete cleanIntegrations.emailVerifyApiKey;
  delete cleanIntegrations.customWebhookToken;

  if (options.scope === 'tool' && options.toolId) {
    return {
      bundleType: 'advance-toolkit-single-tool-config',
      schemaVersion: SETTINGS_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      secretsIncluded: false,
      toolId: options.toolId,
      enabled: safe.enabledTools[options.toolId] !== false,
      toolFeatureOverride: safe.toolFeatureOverrides?.[options.toolId] || {},
      toolConfig: safe.toolConfigs?.[options.toolId] || {},
    };
  }

  return {
    bundleType: 'advance-toolkit-full-settings',
    schemaVersion: SETTINGS_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    secretsIncluded: false,
    settings: {
      ...safe,
      integrations: cleanIntegrations,
    },
  };
}

/**
 * Validate imported settings JSON before applying. Rejects malformed or unsafe payloads.
 */
export function validateImportedSettingsPayload(rawText) {
  let parsed;
  try {
    parsed = typeof rawText === 'string' ? JSON.parse(rawText) : rawText;
  } catch {
    return { ok: false, error: 'Invalid JSON syntax.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Imported file must be a valid settings JSON object.' };
  }

  if (parsed.bundleType === 'advance-toolkit-single-tool-config') {
    if (!parsed.toolId || typeof parsed.toolId !== 'string') {
      return { ok: false, error: 'Single-tool backup is missing a valid toolId.' };
    }
    return {
      ok: true,
      mode: 'single-tool',
      toolId: parsed.toolId,
      enabled: parsed.enabled !== false,
      toolFeatureOverride: parsed.toolFeatureOverride && typeof parsed.toolFeatureOverride === 'object' ? parsed.toolFeatureOverride : {},
      toolConfig: parsed.toolConfig && typeof parsed.toolConfig === 'object' ? parsed.toolConfig : {},
    };
  }

  const candidate = parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : parsed;
  const hasKnownKey =
    candidate.enabledTools ||
    candidate.general ||
    candidate.appearance ||
    candidate.featureToggles ||
    candidate.toolConfigs;

  if (!hasKnownKey) {
    return { ok: false, error: 'JSON does not match Advance Toolkit settings schema.' };
  }

  // Strip any unexpected private tokens from import candidate defensively
  if (candidate.integrations && typeof candidate.integrations === 'object') {
    delete candidate.integrations.googleMapsApiKey;
    delete candidate.integrations.emailVerifyApiKey;
    delete candidate.integrations.customWebhookToken;
  }

  return {
    ok: true,
    mode: 'full',
    normalized: normalizeAndMigrateSettings(candidate),
  };
}

export async function recordBackupHistoryEntry(entry) {
  const res = await compatStorageGet([BACKUP_HISTORY_KEY]);
  const prev = Array.isArray(res[BACKUP_HISTORY_KEY]) ? res[BACKUP_HISTORY_KEY] : [];
  const next = [
    {
      id: `bkp_${Date.now()}`,
      type: entry.type || 'Settings Export',
      scope: entry.scope || 'Full Configuration',
      timestamp: new Date().toISOString(),
      sizeBytes: Number(entry.sizeBytes || 0),
    },
    ...prev,
  ].slice(0, 20);
  await compatStorageSet({ [BACKUP_HISTORY_KEY]: next });
  return next;
}

export async function loadBackupHistory() {
  const res = await compatStorageGet([BACKUP_HISTORY_KEY]);
  return Array.isArray(res[BACKUP_HISTORY_KEY]) ? res[BACKUP_HISTORY_KEY] : [];
}

const READ_NOTIFS_KEY = 'bikash_toolkit_read_notifs_v1';

export async function loadReadNotificationIds() {
  const res = await compatStorageGet([READ_NOTIFS_KEY]);
  return Array.isArray(res[READ_NOTIFS_KEY])
    ? res[READ_NOTIFS_KEY].filter((id) => typeof id === 'string')
    : [];
}

export async function saveReadNotificationIds(ids) {
  const unique = Array.from(new Set(ids)).slice(-120);
  await compatStorageSet({ [READ_NOTIFS_KEY]: unique });
  return unique;
}

export { compatSubscribeStorageChanges };
