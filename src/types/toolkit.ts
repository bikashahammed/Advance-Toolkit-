export type ToolCategory =
  | 'Link Research'
  | 'Website Research'
  | 'Business Research'
  | 'Data Management'
  | 'Security & Auth';

export interface ToolDefinition {
  id: string;
  name: string;
  category: ToolCategory;
  shortDesc: string;
  whatItDoes: string;
  whenEnabled: string;
  whenDisabled: string;
  permissions: string[];
  accentColor: string;
}

export type VerificationStatus =
  | 'verified'
  | 'unverified'
  | 'extracted'
  | 'cleaned'
  | 'unique'
  | 'organized'
  | 'imported'
  | 'incomplete';

export interface WorkspaceRecord {
  id: string;
  title: string;
  url: string;
  sourceUrl: string;
  category: ToolCategory | 'General';
  tags: string[];
  verificationStatus: VerificationStatus;
  collectedAt: string;
  toolId: string;
  details?: Record<string, unknown>;
}

export interface ActivityLog {
  id: string;
  toolId: string;
  toolName: string;
  activityType?: string;
  recordsProcessed?: number;
  durationMs?: number;
  error?: string;
  status: 'success' | 'blocked' | 'error';
  summary: string;
  timestamp: string;
}

export interface FeatureToggles {
  showHomeAnalytics: boolean;
  showSaveToWorkspaceBtn: boolean;
  showCopyExcelBtn: boolean;
  showExportFileBtns: boolean;
  showResultFilterBars: boolean;
  stripPlusFromPhoneCopy: boolean;
}

export type ToolFeatureKey =
  | 'showSaveToWorkspaceBtn'
  | 'showCopyExcelBtn'
  | 'showExportFileBtns'
  | 'showResultFilterBars'
  | 'stripPlusFromPhoneCopy';

export type ToolButtonFeatureToggles = Pick<FeatureToggles, ToolFeatureKey>;

export interface GeneralSettings {
  extensionEnabled: boolean;
  defaultHomepage: 'overview' | 'launcher' | 'workspace' | 'settings';
  startupBehavior: 'open_dashboard' | 'restore_last' | 'compact_launcher';
  language: 'system' | 'en' | 'bn';
  autoSaveResults: boolean;
  autoBackupEnabled: boolean;
  globalNotifications: boolean;
  soundEffects: boolean;
  compactMode: boolean;
  defaultExportFormat: 'xlsx' | 'csv' | 'json' | 'txt';
  duplicateDetection: boolean;
  confirmDelete: boolean;
}

export interface CustomBannerSettings {
  enabled: boolean;
  imageDataUrl: string;
  imageUrl: string;
  hasLocalImage?: boolean;
  headline: string;
  tagline: string;
  description: string;
}

export interface AppearanceSettings {
  themeMode: 'light' | 'dark' | 'system';
  uiTheme?: string;
  recentActivityTheme?: string;
  homeTheme?: string;
  allToolsTheme?: string;
  toolInteriorTheme?: string;
  glowIntensity?: 'off' | 'subtle' | 'balanced' | 'vivid';
  backgroundStyle?: 'gradient' | 'cosmic' | 'grid' | 'solid';
  offlineAssetsOnly?: boolean;
  customBanner?: CustomBannerSettings;
  accentColor: string;
  primaryColor: string;
  surfaceTone: 'slate' | 'neutral';
  fontSize: 'sm' | 'md' | 'lg';
  fontFamily: 'dm-sans' | 'plus-jakarta' | 'manrope' | 'system';
  sidebarDefaultOpen: boolean;
  compactMode: boolean;
  buttonStyle: 'rounded' | 'pill' | 'sharp';
  borderRadius: number;
  animationsEnabled: boolean;
}

export interface WorkflowPreset {
  id: string;
  name: string;
  description: string;
  config: Record<string, unknown>;
}

export interface AutomationSettings {
  autoSaveResults: boolean;
  autoRemoveDuplicates: boolean;
  autoCleanUrls: boolean;
  autoFormatExports: boolean;
  autoDetectInvalidRecords: boolean;
  scheduledIntervalMinutes: number;
  autoBackupFrequency: 'off' | 'daily' | 'weekly';
  workflowPresets: WorkflowPreset[];
}

export interface ExportFormattingSettings {
  defaultFormat: 'xlsx' | 'csv' | 'json' | 'txt';
  preserveHeaders: boolean;
  autoColumnWidth: boolean;
  removeEmptyRows: boolean;
  removeDuplicatesOnExport: boolean;
  dateFormat: 'iso' | 'us' | 'eu';
  includeSourceUrl: boolean;
  includeStatus: boolean;
  preserveOriginalData: boolean;
  selectedColumns: string[];
}

export interface PrivacySecuritySettings {
  localOnlyMode: boolean;
  externalRequestsAllowed: boolean;
  maskSensitiveFields: boolean;
  requireExportConfirmation: boolean;
  confirmDelete: boolean;
  clearHistoryOnExit: boolean;
}

export interface PerformanceSettings {
  batchSize: number;
  concurrentTasks: number;
  cacheEnabled: boolean;
  maxCacheEntries: number;
  memorySaverMode: boolean;
  backgroundProcessingAllowed: boolean;
  batterySaverMode: boolean;
  dataSavingMode?: boolean;
  largeFileChunkSize: number;
  completionNotifications: boolean;
}

export interface IntegrationSettings {
  googleSheetsWebhookUrl: string;
  excelWebhookUrl: string;
  crmWebhookUrl: string;
  customWebhookUrl: string;
  googleSheetsEnabled: boolean;
  excelEnabled: boolean;
  crmEnabled: boolean;
  customWebhookEnabled: boolean;
}

export interface LocalSecrets {
  googleMapsApiKey: string;
  emailVerifyApiKey: string;
  customWebhookToken: string;
  updatedAt: string | null;
}

export interface BackupHistoryEntry {
  id: string;
  type: string;
  scope: string;
  timestamp: string;
  sizeBytes: number;
}

export interface AiModeSettings {
  globalEnabled: boolean;
  providerMode: 'builtin' | 'custom';
  customApiBaseUrl: string;
  customApiPath: string;
  perToolEnabled: Record<string, boolean>;
}

export interface DataSaverSettings {
  enabled: boolean;
  profile: 'ultra' | 'balanced' | 'standard' | 'offline' | 'custom';
  maxHtmlKb: number;
  maxFbHeadKb: number;
  stopAfterHead: boolean;
  stopOnLoginWall: boolean;
  blockMediaBinary: boolean;
  stripImagesFromBackgroundFetch: boolean;
  sendSaveDataHeader: boolean;
  forceHttpCache: boolean;
  cacheTtlMinutes: number;
  maxCacheEntries: number;
  singleRequestOnly: boolean;
  offlineFirstMode: boolean;
  skipDuplicateLiveChecks: boolean;
  profileShortUrlLiveFetch: boolean;
  keepToolsCached: boolean;
  maxParallelRequests: number;
  autoCacheSessionUrls: boolean;
  showKbUsageInTools: boolean;
  robotsCacheEnabled: boolean;
  maxDailyMbBudget: number;
  enforceBudgetCap: boolean;
}

export interface ToolkitSettings {
  schemaVersion?: number;
  theme: 'light' | 'dark';
  enabledTools: Record<string, boolean>;
  favoriteToolIds?: string[];
  featureToggles: FeatureToggles;
  toolFeatureOverrides?: Record<string, Partial<ToolButtonFeatureToggles>>;
  aiMode?: AiModeSettings;
  general?: GeneralSettings;
  appearance?: AppearanceSettings;
  automation?: AutomationSettings;
  exportFormatting?: ExportFormattingSettings;
  privacySecurity?: PrivacySecuritySettings;
  performance?: PerformanceSettings;
  dataSaver?: DataSaverSettings;
  integrations?: IntegrationSettings;
  toolConfigs?: Record<string, Record<string, unknown>>;
  orphanedConfigs?: Record<string, Record<string, unknown>>;
  updatedAt: string;
}

export interface ToolkitStats {
  duplicatesRemoved: number;
  completedTasks: number;
  recentlyUsed: string[];
  dailyCounts: Record<string, number>;
  toolUsageCounts?: Record<string, number>;
}
