import {
  ActivityLog,
  BackupHistoryEntry,
  DataSaverSettings,
  FeatureToggles,
  LocalSecrets,
  ToolButtonFeatureToggles,
  ToolkitSettings,
  ToolkitStats,
  WorkspaceRecord,
} from '../types/toolkit';
import { AI_MODE_TOOL_SPECS, TOOL_DEFINITIONS } from './toolRegistry';
import {
  saveBannerImageToIndexedDB,
  saveCompactThemeMirror,
  stripOversizedThemeImage,
  THEME_ASSET_VERSION,
} from './themeCache';
import { syncDataSaverToSw } from './moduleLoader';

const DB_NAME = 'BikashResearchToolkitDB';
const DB_VERSION = 1;
const STORE_RECORDS = 'records';
const STORE_LOGS = 'activity_logs';

export const SETTINGS_SCHEMA_VERSION = 2;
const SETTINGS_STORAGE_KEY = 'bikash_toolkit_settings_v1';
const STATS_STORAGE_KEY = 'bikash_toolkit_stats_v1';
export const SECRETS_STORAGE_KEY = 'bikash_toolkit_secrets_v2';
export const BACKUP_HISTORY_KEY = 'bikash_toolkit_backup_history_v2';

export const DEFAULT_FEATURE_TOGGLES: FeatureToggles = {
  showHomeAnalytics: true,
  showSaveToWorkspaceBtn: true,
  showCopyExcelBtn: true,
  showExportFileBtns: true,
  showResultFilterBars: true,
  stripPlusFromPhoneCopy: true,
};

export function createDefaultAiModePerTool(): Record<string, boolean> {
  const map: Record<string, boolean> = {};
  for (const item of AI_MODE_TOOL_SPECS) {
    map[item.id] = true;
  }
  return map;
}

export function isAiModeEnabledForTool(settings: ToolkitSettings, toolId: string): boolean {
  const ai = settings?.aiMode;
  if (ai && ai.globalEnabled === false) return false;
  if (ai?.perToolEnabled && ai.perToolEnabled[toolId] === false) return false;
  return true;
}

export function resolveAiModeEndpoint(settings: ToolkitSettings): string {
  const ai = settings?.aiMode;
  const customPath = (ai?.customApiPath || '/api/ai-mode/execute').trim() || '/api/ai-mode/execute';
  const normalizedPath = customPath.startsWith('/') ? customPath : `/${customPath}`;
  if (ai?.providerMode === 'custom' && ai.customApiBaseUrl?.trim()) {
    const base = ai.customApiBaseUrl.trim().replace(/\/+$/, '');
    if (/^https?:\/\//i.test(base)) {
      if (/\/api\/ai-mode\//i.test(base)) return base;
      return `${base}${normalizedPath}`;
    }
  }
  return '/api/ai-mode/execute';
}

export function createDefaultSettings(): ToolkitSettings {
  const isMobile =
    typeof navigator !== 'undefined' && /Android|iPhone|iPad/i.test(navigator.userAgent || '');

  const enabledTools: Record<string, boolean> = {};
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
      themeMode: 'dark',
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
      surfaceTone: 'slate',
      fontSize: 'md',
      fontFamily: 'dm-sans',
      sidebarDefaultOpen: false,
      compactMode: false,
      buttonStyle: 'rounded',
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
          config: {
            autoCleanUrls: true,
            autoRemoveDuplicates: true,
            autoFormatExports: true,
            defaultExportFormat: 'xlsx',
          },
        },
        {
          id: 'preset_mobile_lite',
          name: 'Mobile Battery Saver Mode',
          description: 'Lowers concurrency to 2, batch size 20, compact spacing.',
          config: {
            batchSize: 20,
            concurrentTasks: 2,
            batterySaverMode: true,
            compactMode: true,
          },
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
      dataSavingMode: true,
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

export function normalizeAndMigrateSettings(
  rawSaved: Partial<ToolkitSettings> | null | undefined
): ToolkitSettings {
  const defaults = createDefaultSettings();
  if (!rawSaved || typeof rawSaved !== 'object') {
    return defaults;
  }

  const savedThemeMode =
    rawSaved.appearance?.themeMode || (rawSaved.theme === 'dark' ? 'dark' : 'light');

  const resolvedEffectiveTheme: 'light' | 'dark' =
    savedThemeMode === 'system'
      ? typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
      : savedThemeMode === 'dark'
      ? 'dark'
      : 'light';

  const activeToolIds = new Set(TOOL_DEFINITIONS.map((t) => t.id));
  const rawToolConfigs =
    rawSaved.toolConfigs && typeof rawSaved.toolConfigs === 'object' ? rawSaved.toolConfigs : {};
  const nextToolConfigs: Record<string, Record<string, unknown>> = {};
  const nextOrphaned: Record<string, Record<string, unknown>> =
    rawSaved.orphanedConfigs && typeof rawSaved.orphanedConfigs === 'object'
      ? { ...rawSaved.orphanedConfigs }
      : {};

  for (const [tid, cfg] of Object.entries(rawToolConfigs)) {
    if (activeToolIds.has(tid)) {
      nextToolConfigs[tid] = cfg;
    } else if (cfg && typeof cfg === 'object') {
      nextOrphaned[tid] = {
        ...cfg,
        orphanedAt: (cfg as Record<string, unknown>).orphanedAt || new Date().toISOString(),
      };
    }
  }

  for (const tid of activeToolIds) {
    if (!nextToolConfigs[tid] && nextOrphaned[tid]) {
      const restored = { ...nextOrphaned[tid] };
      delete restored.orphanedAt;
      nextToolConfigs[tid] = restored;
      delete nextOrphaned[tid];
    }
  }

  const rawOverrides =
    rawSaved.toolFeatureOverrides && typeof rawSaved.toolFeatureOverrides === 'object'
      ? (rawSaved.toolFeatureOverrides as Record<string, Partial<ToolButtonFeatureToggles>>)
      : {};

  const rawAiMode = rawSaved.aiMode && typeof rawSaved.aiMode === 'object' ? rawSaved.aiMode : undefined;

  const validUiThemes = new Set([
    'neon-blue',
    'purple-galaxy',
    'emerald-green',
    'golden-amber',
    'light-premium',
    'ocean-wave',
  ]);
  const rawUiTheme = rawSaved.appearance?.uiTheme;
  const resolvedUiTheme =
    typeof rawUiTheme === 'string' && validUiThemes.has(rawUiTheme)
      ? rawUiTheme
      : rawSaved.appearance?.themeMode === 'light' || rawSaved.theme === 'light'
      ? 'light-premium'
      : 'neon-blue';

  const effectiveThemeMode =
    resolvedUiTheme === 'light-premium'
      ? 'light'
      : savedThemeMode === 'system'
      ? 'system'
      : 'dark';
  const finalDarkOrLight: 'light' | 'dark' =
    resolvedUiTheme === 'light-premium' ? 'light' : resolvedEffectiveTheme === 'light' && rawUiTheme ? 'dark' : resolvedEffectiveTheme;

  const rawBanner = rawSaved.appearance?.customBanner;

  const rawActivityTheme = rawSaved.appearance?.recentActivityTheme;
  const resolvedActivityTheme =
    typeof rawActivityTheme === 'string' && (rawActivityTheme === 'auto' || validUiThemes.has(rawActivityTheme))
      ? rawActivityTheme
      : 'auto';

  const validToolIdSet = new Set(TOOL_DEFINITIONS.map((t) => t.id));
  const rawFavs = Array.isArray(rawSaved.favoriteToolIds) ? rawSaved.favoriteToolIds : [];
  const favoriteToolIds = Array.from(
    new Set(rawFavs.filter((id): id is string => typeof id === 'string' && validToolIdSet.has(id)))
  );

  return {
    schemaVersion: SETTINGS_SCHEMA_VERSION,
    theme: finalDarkOrLight,
    enabledTools: { ...defaults.enabledTools, ...(rawSaved.enabledTools || {}) },
    favoriteToolIds,
    featureToggles: { ...DEFAULT_FEATURE_TOGGLES, ...(rawSaved.featureToggles || {}) },
    toolFeatureOverrides: rawOverrides,
    aiMode: {
      globalEnabled: rawAiMode ? rawAiMode.globalEnabled !== false : defaults.aiMode!.globalEnabled,
      providerMode: rawAiMode?.providerMode === 'custom' ? 'custom' : 'builtin',
      customApiBaseUrl: String(rawAiMode?.customApiBaseUrl || ''),
      customApiPath: String(rawAiMode?.customApiPath || '/api/ai-mode/execute'),
      perToolEnabled: {
        ...defaults.aiMode!.perToolEnabled,
        ...(rawAiMode?.perToolEnabled && typeof rawAiMode.perToolEnabled === 'object'
          ? rawAiMode.perToolEnabled
          : {}),
      },
    },
    general: { ...defaults.general!, ...(rawSaved.general || {}) },
    appearance: {
      ...defaults.appearance!,
      ...(rawSaved.appearance || {}),
      themeMode: effectiveThemeMode,
      uiTheme: resolvedUiTheme,
      recentActivityTheme: resolvedActivityTheme,
      homeTheme: rawSaved.appearance?.homeTheme || defaults.appearance!.homeTheme || 'sapphire-command',
      allToolsTheme: rawSaved.appearance?.allToolsTheme || defaults.appearance!.allToolsTheme || 'obsidian-blue',
      toolInteriorTheme: rawSaved.appearance?.toolInteriorTheme || defaults.appearance!.toolInteriorTheme || 'azure-horizon',
      glowIntensity: ['off', 'subtle', 'balanced', 'vivid'].includes(
        String(rawSaved.appearance?.glowIntensity)
      )
        ? (rawSaved.appearance!.glowIntensity as 'off' | 'subtle' | 'balanced' | 'vivid')
        : 'balanced',
      backgroundStyle: ['gradient', 'cosmic', 'grid', 'solid'].includes(
        String(rawSaved.appearance?.backgroundStyle)
      )
        ? (rawSaved.appearance!.backgroundStyle as 'gradient' | 'cosmic' | 'grid' | 'solid')
        : 'gradient',
      offlineAssetsOnly: rawSaved.appearance?.offlineAssetsOnly !== false,
      customBanner: {
        ...defaults.appearance!.customBanner!,
        ...(rawBanner && typeof rawBanner === 'object' ? rawBanner : {}),
      },
    },
    automation: {
      ...defaults.automation!,
      ...(rawSaved.automation || {}),
      workflowPresets: Array.isArray(rawSaved.automation?.workflowPresets)
        ? rawSaved.automation.workflowPresets
        : defaults.automation!.workflowPresets,
    },
    exportFormatting: {
      ...defaults.exportFormatting!,
      ...(rawSaved.exportFormatting || {}),
      selectedColumns: Array.isArray(rawSaved.exportFormatting?.selectedColumns)
        ? rawSaved.exportFormatting.selectedColumns
        : defaults.exportFormatting!.selectedColumns,
    },
    privacySecurity: { ...defaults.privacySecurity!, ...(rawSaved.privacySecurity || {}) },
    performance: {
      ...defaults.performance!,
      ...(rawSaved.performance || {}),
      dataSavingMode: rawSaved.dataSaver
        ? rawSaved.dataSaver.enabled !== false
        : rawSaved.performance?.dataSavingMode ?? true,
    },
    dataSaver: (() => {
      const ds: Partial<DataSaverSettings> =
        rawSaved.dataSaver && typeof rawSaved.dataSaver === 'object' ? rawSaved.dataSaver : {};
      const clampNum = (v: unknown, min: number, max: number, fallback: number) => {
        const n = Number(v);
        return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fallback;
      };
      const base = defaults.dataSaver!;
      const enabled =
        typeof ds.enabled === 'boolean'
          ? ds.enabled
          : rawSaved.performance?.dataSavingMode ?? true;
      const profile = ['ultra', 'balanced', 'standard', 'offline', 'custom'].includes(String(ds.profile))
        ? (ds.profile as DataSaverSettings['profile'])
        : base.profile;
      return {
        ...base,
        ...ds,
        enabled,
        profile,
        maxHtmlKb: clampNum(ds.maxHtmlKb, 32, 512, base.maxHtmlKb),
        maxFbHeadKb: clampNum(ds.maxFbHeadKb, 32, 256, base.maxFbHeadKb),
        cacheTtlMinutes: clampNum(ds.cacheTtlMinutes, 5, 1440, base.cacheTtlMinutes),
        maxCacheEntries: clampNum(ds.maxCacheEntries, 20, 500, base.maxCacheEntries),
        maxParallelRequests: clampNum(ds.maxParallelRequests, 1, 6, base.maxParallelRequests),
        maxDailyMbBudget: clampNum(ds.maxDailyMbBudget, 0, 1000, base.maxDailyMbBudget),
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
    integrations: { ...defaults.integrations!, ...(rawSaved.integrations || {}) },
    toolConfigs: nextToolConfigs,
    orphanedConfigs: nextOrphaned,
    updatedAt: rawSaved.updatedAt || defaults.updatedAt,
  };
}

export const DATA_SAVER_PROFILES: Record<Exclude<DataSaverSettings['profile'], 'custom'>, Partial<DataSaverSettings>> = {
  ultra: {
    enabled: true,
    profile: 'ultra',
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
    enabled: true,
    profile: 'balanced',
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
    enabled: true,
    profile: 'standard',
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
    enabled: true,
    profile: 'offline',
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

export interface DataSaverUsageStats {
  date: string;
  bytesDownloaded: number;
  bytesSavedEstimate: number;
  cacheHits: number;
  requestsBlocked: number;
  requestsCapped: number;
}

const WEB_DS_STATS_KEY = 'tk_web_data_saver_stats_v1';

export function getWebDataSaverStats(): DataSaverUsageStats {
  const today = new Date().toISOString().slice(0, 10);
  try {
    const raw = localStorage.getItem(WEB_DS_STATS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DataSaverUsageStats>;
      if (parsed.date === today) {
        return {
          date: today,
          bytesDownloaded: Number(parsed.bytesDownloaded) || 0,
          bytesSavedEstimate: Number(parsed.bytesSavedEstimate) || 0,
          cacheHits: Number(parsed.cacheHits) || 0,
          requestsBlocked: Number(parsed.requestsBlocked) || 0,
          requestsCapped: Number(parsed.requestsCapped) || 0,
        };
      }
    }
  } catch { /* ignore */ }
  return {
    date: today,
    bytesDownloaded: 0,
    bytesSavedEstimate: 0,
    cacheHits: 0,
    requestsBlocked: 0,
    requestsCapped: 0,
  };
}

export function recordWebDataSaverUsage(delta: Partial<Omit<DataSaverUsageStats, 'date'>>): void {
  try {
    const cur = getWebDataSaverStats();
    const next: DataSaverUsageStats = {
      date: cur.date,
      bytesDownloaded: cur.bytesDownloaded + (Number(delta.bytesDownloaded) || 0),
      bytesSavedEstimate: cur.bytesSavedEstimate + (Number(delta.bytesSavedEstimate) || 0),
      cacheHits: cur.cacheHits + (Number(delta.cacheHits) || 0),
      requestsBlocked: cur.requestsBlocked + (Number(delta.requestsBlocked) || 0),
      requestsCapped: cur.requestsCapped + (Number(delta.requestsCapped) || 0),
    };
    localStorage.setItem(WEB_DS_STATS_KEY, JSON.stringify(next));
  } catch { /* ignore */ }
}

export function resetWebDataSaverStats(): DataSaverUsageStats {
  const fresh: DataSaverUsageStats = {
    date: new Date().toISOString().slice(0, 10),
    bytesDownloaded: 0,
    bytesSavedEstimate: 0,
    cacheHits: 0,
    requestsBlocked: 0,
    requestsCapped: 0,
  };
  try {
    localStorage.setItem(WEB_DS_STATS_KEY, JSON.stringify(fresh));
  } catch { /* ignore */ }
  return fresh;
}

export function loadSettings(): ToolkitSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return createDefaultSettings();
    const parsed = JSON.parse(raw) as Partial<ToolkitSettings>;
    return normalizeAndMigrateSettings(parsed);
  } catch {
    return createDefaultSettings();
  }
}

export function resolveToolFeatureToggles(
  settings: ToolkitSettings,
  toolId?: string | null
): FeatureToggles {
  const base: FeatureToggles = {
    ...DEFAULT_FEATURE_TOGGLES,
    ...(settings.featureToggles || {}),
  };
  if (!toolId) return base;
  const override = settings.toolFeatureOverrides?.[toolId];
  const toolCfg = settings.toolConfigs?.[toolId];
  const merged = {
    ...base,
    ...(override || {}),
  };
  if (toolCfg) {
    for (const k of [
      'showSaveToWorkspaceBtn',
      'showCopyExcelBtn',
      'showExportFileBtns',
      'showResultFilterBars',
      'stripPlusFromPhoneCopy',
    ] as const) {
      if (typeof toolCfg[k] === 'boolean') {
        merged[k] = toolCfg[k] as boolean;
      }
    }
  }
  return merged;
}

export function saveSettings(settings: ToolkitSettings): ToolkitSettings {
  const next = normalizeAndMigrateSettings(settings);
  // Keep localStorage strictly compact: move oversized Base64 banner images into IndexedDB
  if (next.appearance?.customBanner?.imageDataUrl) {
    const rawDataUrl = next.appearance.customBanner.imageDataUrl;
    const { safeValue, wasStripped } = stripOversizedThemeImage(rawDataUrl);
    if (wasStripped) {
      void saveBannerImageToIndexedDB(rawDataUrl);
      next.appearance.customBanner = {
        ...next.appearance.customBanner,
        imageDataUrl: safeValue,
        hasLocalImage: true,
      };
    }
  }
  next.updatedAt = new Date().toISOString();
  localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
  if (next.appearance) {
    saveCompactThemeMirror(next.appearance);
  }
  return next;
}

export function loadLocalSecrets(): LocalSecrets {
  try {
    const raw = localStorage.getItem(SECRETS_STORAGE_KEY);
    if (!raw) {
      return { googleMapsApiKey: '', emailVerifyApiKey: '', customWebhookToken: '', updatedAt: null };
    }
    const parsed = JSON.parse(raw) as Partial<LocalSecrets>;
    return {
      googleMapsApiKey: String(parsed.googleMapsApiKey || ''),
      emailVerifyApiKey: String(parsed.emailVerifyApiKey || ''),
      customWebhookToken: String(parsed.customWebhookToken || ''),
      updatedAt: parsed.updatedAt || null,
    };
  } catch {
    return { googleMapsApiKey: '', emailVerifyApiKey: '', customWebhookToken: '', updatedAt: null };
  }
}

export function saveLocalSecrets(secrets: Partial<LocalSecrets>): LocalSecrets {
  const next: LocalSecrets = {
    googleMapsApiKey: String(secrets.googleMapsApiKey || '').trim(),
    emailVerifyApiKey: String(secrets.emailVerifyApiKey || '').trim(),
    customWebhookToken: String(secrets.customWebhookToken || '').trim(),
    updatedAt: new Date().toISOString(),
  };
  localStorage.setItem(SECRETS_STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function maskSecretValue(val: string): string {
  const s = String(val || '').trim();
  if (!s) return 'Not configured';
  if (s.length <= 8) return '••••••••';
  return `${s.slice(0, 4)}••••••••${s.slice(-4)}`;
}

export function applyAppearanceToDocument(settings: ToolkitSettings): void {
  if (typeof document === 'undefined') return;
  const normalized = normalizeAndMigrateSettings(settings);
  const app = normalized.appearance!;
  const root = document.documentElement;

  const uiTheme = app.uiTheme || 'neon-blue';
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const isDark =
    uiTheme === 'light-premium'
      ? false
      : app.themeMode === 'system'
      ? Boolean(prefersDark)
      : true;

  root.classList.toggle('dark', isDark);
  root.classList.toggle('compact-mode', Boolean(app.compactMode || normalized.general?.compactMode));
  const dsConfig = normalized.dataSaver;
  const dataSaverOn = Boolean(dsConfig ? dsConfig.enabled : normalized.performance?.dataSavingMode);
  root.classList.toggle('no-animations', app.animationsEnabled === false || dataSaverOn);
  root.dataset.dataSaver = dataSaverOn ? 'on' : 'off';
  if (typeof window !== 'undefined') {
    (window as unknown as Record<string, unknown>).__tkDataSaverConfig = dsConfig;
    try {
      window.dispatchEvent(new CustomEvent('tk:data-saver-changed', { detail: { enabled: dataSaverOn, config: dsConfig } }));
    } catch { /* ignore */ }
  }
  syncDataSaverToSw(dataSaverOn);

  const safeAccent = /^#[0-9a-fA-F]{6}$/.test(app.accentColor || '') ? app.accentColor : '#2563EB';
  root.style.setProperty('--toolkit-accent', safeAccent);
  root.style.setProperty(
    '--toolkit-radius',
    `${Math.max(4, Math.min(20, Number(app.borderRadius) || 12))}px`
  );
  const fontScale = app.fontSize === 'sm' ? '13px' : app.fontSize === 'lg' ? '15.5px' : '14px';
  root.style.setProperty('font-size', fontScale);

  root.dataset.uiTheme = uiTheme;
  root.dataset.theme = isDark ? 'dark' : 'light';
  root.dataset.activityTheme =
    app.recentActivityTheme && app.recentActivityTheme !== 'auto' ? app.recentActivityTheme : uiTheme;
  root.dataset.homeTheme = app.homeTheme || 'sapphire-command';
  root.dataset.toolsTheme = app.allToolsTheme || 'obsidian-blue';
  root.dataset.toolTheme = app.toolInteriorTheme || 'azure-horizon';
  root.dataset.glowIntensity = app.glowIntensity || 'balanced';
  root.dataset.bgStyle = app.backgroundStyle || 'gradient';
  root.dataset.themeAssetVersion = THEME_ASSET_VERSION;
  root.dataset.themeSource = 'local-bundled';
  saveCompactThemeMirror(app);

  const langPref = normalized.general?.language;
  const sysLang =
    typeof navigator !== 'undefined'
      ? (Array.isArray(navigator.languages) && navigator.languages[0]) || navigator.language || ''
      : '';
  const effLang: 'en' | 'bn' =
    langPref === 'bn'
      ? 'bn'
      : langPref === 'en'
        ? 'en'
        : String(sysLang).toLowerCase().startsWith('bn')
          ? 'bn'
          : 'en';
  root.lang = effLang;
  root.dataset.uiLang = effLang;
}

export function buildSafeExportBundle(
  settings: ToolkitSettings,
  options: { scope: 'all' | 'tool'; toolId?: string | null } = { scope: 'all', toolId: null }
) {
  const safe = normalizeAndMigrateSettings(settings);
  const cleanIntegrations = { ...(safe.integrations || {}) } as Record<string, unknown>;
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

export type ImportedSettingsValidation =
  | {
      ok: true;
      mode: 'single-tool';
      toolId: string;
      enabled: boolean;
      toolFeatureOverride: Partial<ToolButtonFeatureToggles>;
      toolConfig: Record<string, unknown>;
    }
  | { ok: true; mode: 'full'; normalized: ToolkitSettings }
  | { ok: false; error: string };

export function validateImportedSettingsPayload(rawText: string): ImportedSettingsValidation {
  let parsed: Record<string, unknown>;
  try {
    const val = JSON.parse(rawText);
    if (!val || typeof val !== 'object' || Array.isArray(val)) {
      return { ok: false, error: 'Imported JSON must be a valid settings object.' };
    }
    parsed = val as Record<string, unknown>;
  } catch {
    return { ok: false, error: 'Invalid JSON syntax.' };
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
      toolFeatureOverride:
        parsed.toolFeatureOverride && typeof parsed.toolFeatureOverride === 'object'
          ? (parsed.toolFeatureOverride as Partial<ToolButtonFeatureToggles>)
          : {},
      toolConfig:
        parsed.toolConfig && typeof parsed.toolConfig === 'object'
          ? (parsed.toolConfig as Record<string, unknown>)
          : {},
    };
  }

  const candidate =
    parsed.settings && typeof parsed.settings === 'object'
      ? (parsed.settings as Partial<ToolkitSettings> & Record<string, unknown>)
      : (parsed as Partial<ToolkitSettings> & Record<string, unknown>);

  const hasKnownKey =
    candidate.enabledTools ||
    candidate.general ||
    candidate.appearance ||
    candidate.featureToggles ||
    candidate.toolConfigs;

  if (!hasKnownKey) {
    return { ok: false, error: 'JSON does not match Advance Toolkit settings schema.' };
  }

  if (candidate.integrations && typeof candidate.integrations === 'object') {
    const ints = candidate.integrations as unknown as Record<string, unknown>;
    delete ints.googleMapsApiKey;
    delete ints.emailVerifyApiKey;
    delete ints.customWebhookToken;
  }

  return {
    ok: true,
    mode: 'full',
    normalized: normalizeAndMigrateSettings(candidate),
  };
}

export function loadBackupHistory(): BackupHistoryEntry[] {
  try {
    const raw = localStorage.getItem(BACKUP_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as BackupHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function recordBackupHistoryEntry(
  entry: Omit<BackupHistoryEntry, 'id' | 'timestamp'>
): BackupHistoryEntry[] {
  const prev = loadBackupHistory();
  const next: BackupHistoryEntry[] = [
    {
      id: `bkp_${Date.now()}`,
      type: entry.type || 'Settings Export',
      scope: entry.scope || 'Full Configuration',
      timestamp: new Date().toISOString(),
      sizeBytes: Number(entry.sizeBytes || 0),
    },
    ...prev,
  ].slice(0, 20);
  localStorage.setItem(BACKUP_HISTORY_KEY, JSON.stringify(next));
  return next;
}

export function getLocalStorageUsageBytes(): { totalBytes: number; keyCount: number } {
  let totalBytes = 0;
  let keyCount = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      keyCount += 1;
      const v = localStorage.getItem(k) || '';
      totalBytes += (k.length + v.length) * 2;
    }
  } catch {
    // ignore storage access issues
  }
  return { totalBytes, keyCount };
}

export function loadStats(): ToolkitStats {
  const fallback: ToolkitStats = {
    duplicatesRemoved: 0,
    completedTasks: 0,
    recentlyUsed: [],
    dailyCounts: {},
    toolUsageCounts: {},
  };
  try {
    const raw = localStorage.getItem(STATS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ToolkitStats>;
    return {
      duplicatesRemoved: parsed.duplicatesRemoved ?? 0,
      completedTasks: parsed.completedTasks ?? 0,
      recentlyUsed: Array.isArray(parsed.recentlyUsed) ? parsed.recentlyUsed : [],
      dailyCounts: parsed.dailyCounts && typeof parsed.dailyCounts === 'object' ? parsed.dailyCounts : {},
      toolUsageCounts:
        parsed.toolUsageCounts && typeof parsed.toolUsageCounts === 'object'
          ? parsed.toolUsageCounts
          : {},
    };
  } catch {
    return fallback;
  }
}

export function saveStats(stats: ToolkitStats): ToolkitStats {
  localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
  return stats;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_RECORDS)) {
        const store = db.createObjectStore(STORE_RECORDS, { keyPath: 'id' });
        store.createIndex('category', 'category', { unique: false });
        store.createIndex('url', 'url', { unique: false });
        store.createIndex('collectedAt', 'collectedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_LOGS)) {
        const logStore = db.createObjectStore(STORE_LOGS, { keyPath: 'id' });
        logStore.createIndex('timestamp', 'timestamp', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getAllRecords(): Promise<WorkspaceRecord[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECORDS, 'readonly');
    const req = tx.objectStore(STORE_RECORDS).getAll();
    req.onsuccess = () => {
      const list = Array.isArray(req.result) ? (req.result as WorkspaceRecord[]) : [];
      list.sort((a, b) => new Date(b.collectedAt).getTime() - new Date(a.collectedAt).getTime());
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveWorkspaceRecords(
  items: Array<Partial<WorkspaceRecord> & { title: string }>
): Promise<WorkspaceRecord[]> {
  if (!items.length) return [];
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECORDS, 'readwrite');
    const store = tx.objectStore(STORE_RECORDS);
    const saved: WorkspaceRecord[] = [];
    for (const item of items) {
      const rec: WorkspaceRecord = {
        id: item.id || `rec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        title: item.title || 'Untitled Record',
        url: item.url || '',
        sourceUrl: item.sourceUrl || item.url || 'manual',
        category: item.category || 'General',
        tags: Array.isArray(item.tags) ? item.tags : [],
        verificationStatus: item.verificationStatus || 'unverified',
        collectedAt: item.collectedAt || new Date().toISOString(),
        toolId: item.toolId || 'manual',
        details: item.details || {},
      };
      store.put(rec);
      saved.push(rec);
    }
    tx.oncomplete = () => resolve(saved);
    tx.onerror = () => reject(tx.error);
  });
}

export async function updateWorkspaceRecord(record: WorkspaceRecord): Promise<WorkspaceRecord> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECORDS, 'readwrite');
    tx.objectStore(STORE_RECORDS).put(record);
    tx.oncomplete = () => resolve(record);
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteWorkspaceRecords(ids: string[]): Promise<void> {
  if (!ids.length) return;
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECORDS, 'readwrite');
    const store = tx.objectStore(STORE_RECORDS);
    for (const id of ids) {
      store.delete(id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllWorkspaceRecords(): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECORDS, 'readwrite');
    tx.objectStore(STORE_RECORDS).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function addActivityLog(
  entry: Omit<ActivityLog, 'id' | 'timestamp'>
): Promise<ActivityLog> {
  const db = await openDB();
  const logItem: ActivityLog = {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    toolId: entry.toolId,
    toolName: entry.toolName,
    activityType: entry.activityType || (entry.status === 'blocked' ? 'Blocked' : 'Execution'),
    recordsProcessed: Number(entry.recordsProcessed || 0),
    durationMs: Number(entry.durationMs || 0),
    error: entry.error || '',
    status: entry.status,
    summary: entry.summary,
    timestamp: new Date().toISOString(),
  };
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_LOGS, 'readwrite');
    tx.objectStore(STORE_LOGS).put(logItem);
    tx.oncomplete = () => resolve(logItem);
    tx.onerror = () => reject(tx.error);
  });
}

export async function getActivityLogs(limit = 50): Promise<ActivityLog[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_LOGS, 'readonly');
    const req = tx.objectStore(STORE_LOGS).getAll();
    req.onsuccess = () => {
      const list = Array.isArray(req.result) ? (req.result as ActivityLog[]) : [];
      list.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      resolve(list.slice(0, limit));
    };
    req.onerror = () => reject(req.error);
  });
}

export async function clearActivityLogs(toolId?: string): Promise<void> {
  const db = await openDB();
  if (!toolId) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_LOGS, 'readwrite');
      tx.objectStore(STORE_LOGS).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
  const all = await getActivityLogs(500);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_LOGS, 'readwrite');
    const store = tx.objectStore(STORE_LOGS);
    for (const item of all) {
      if (item.toolId === toolId) {
        store.delete(item.id);
      }
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

const OFFLINE_TOOL_IDS = new Set([
  'url-cleaner',
  'duplicate-url-remover',
  'csv-importer',
  'csv-exporter',
  'excel-data-cleaner',
  'data-formatter',
  'data-validator',
  'advanced-excel-duplicate-remover',
  'advanced-identity-generator',
  'totp-2fa-analyzer',
  'linkbridge-linkedin-launcher',
  'bulk-search',
]);

export function isNetworkTool(toolId: string): boolean {
  return !OFFLINE_TOOL_IDS.has(toolId);
}

export function getEffectiveConcurrency(settings: ToolkitSettings, toolId?: string): number {
  const cfg = toolId ? (settings.toolConfigs?.[toolId] as Record<string, unknown> | undefined) : undefined;
  const rawCfgConc = Number(cfg?.concurrency ?? cfg?.concurrentTasks);
  const rawPerf = Number(settings.performance?.concurrentTasks || 4);
  let val = Number.isFinite(rawCfgConc) && rawCfgConc > 0 ? rawCfgConc : rawPerf;
  if (settings.performance?.batterySaverMode) val = Math.min(val, 2);
  if (settings.performance?.memorySaverMode) val = Math.min(val, 2);
  return Math.max(1, Math.min(8, Math.floor(val || 3)));
}

export function getEffectiveBatchSize(settings: ToolkitSettings, toolId?: string): number {
  const cfg = toolId ? (settings.toolConfigs?.[toolId] as Record<string, unknown> | undefined) : undefined;
  const rawCfgBatch = Number(cfg?.batchSize);
  const rawPerf = Number(settings.performance?.batchSize || 25);
  let val = Number.isFinite(rawCfgBatch) && rawCfgBatch > 0 ? rawCfgBatch : rawPerf;
  if (settings.performance?.memorySaverMode) val = Math.min(val, 20);
  return Math.max(1, Math.min(200, Math.floor(val || 25)));
}

export async function executeToolGuarded<T>(
  toolId: string,
  settings: ToolkitSettings,
  handler: () => Promise<T>
): Promise<T> {
  const tool = TOOL_DEFINITIONS.find((t) => t.id === toolId);
  if (settings.general?.extensionEnabled === false) {
    const reason =
      'Master Extension Switch is OFF in General Settings. Enable the toolkit master switch to run tools.';
    try {
      await addActivityLog({
        toolId,
        toolName: tool ? tool.name : toolId,
        activityType: 'Blocked (Master Switch OFF)',
        status: 'blocked',
        summary: reason,
      });
    } catch {
      // ignore log error
    }
    throw new Error(reason);
  }
  if (settings.enabledTools[toolId] === false) {
    const reason = tool
      ? tool.whenDisabled
      : `Tool "${toolId}" is disabled in Settings and cannot execute.`;
    try {
      await addActivityLog({
        toolId,
        toolName: tool ? tool.name : toolId,
        activityType: 'Blocked (Disabled)',
        status: 'blocked',
        summary: 'Blocked execution attempt while tool is disabled.',
      });
    } catch {
      // ignore log error
    }
    throw new Error(reason);
  }
  if (
    isNetworkTool(toolId) &&
    (settings.privacySecurity?.localOnlyMode || settings.privacySecurity?.externalRequestsAllowed === false)
  ) {
    const reason = `${tool ? tool.name : toolId} requires network access, which is currently blocked by Privacy & Security Settings (Local-Only Mode or External Requests OFF).`;
    try {
      await addActivityLog({
        toolId,
        toolName: tool ? tool.name : toolId,
        activityType: 'Blocked (Local-Only Policy)',
        status: 'blocked',
        summary: reason,
      });
    } catch {
      // ignore log error
    }
    throw new Error(reason);
  }

  const startedAt = performance.now();
  try {
    return await handler();
  } catch (err) {
    const durationMs = Math.round(performance.now() - startedAt);
    const errMsg = err instanceof Error ? err.message : String(err);
    try {
      await addActivityLog({
        toolId,
        toolName: tool ? tool.name : toolId,
        activityType: 'Error',
        durationMs,
        error: errMsg,
        status: 'error',
        summary: `Error running ${tool ? tool.name : toolId}: ${errMsg}`,
      });
    } catch {
      // ignore log error
    }
    throw err;
  }
}

const READ_NOTIFS_KEY = 'bikash_toolkit_read_notifs_v1';

export function loadReadNotificationIds(): string[] {
  try {
    const raw = localStorage.getItem(READ_NOTIFS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function saveReadNotificationIds(ids: string[]): string[] {
  const unique = Array.from(new Set(ids)).slice(-120);
  try {
    localStorage.setItem(READ_NOTIFS_KEY, JSON.stringify(unique));
  } catch {
    // ignore storage quota errors
  }
  return unique;
}

