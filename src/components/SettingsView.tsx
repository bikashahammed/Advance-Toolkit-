import React, { useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronRight,
  Code2,
  Cpu,
  Crown,
  Database,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Globe,
  Image as ImageIcon,
  Info,
  LayoutGrid,
  Monitor,
  Moon,
  Palette,
  Power,
  RotateCcw,
  Save,
  Search,
  Settings,
  Shield,
  Sliders,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Wrench,
  Workflow,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  AI_MODE_TOOL_ID_SET,
  AI_MODE_TOOL_SPECS,
  COPYRIGHT_NOTICE,
  OWNER_LINKEDIN_URL,
  OWNER_NAME,
  TOOL_DEFINITIONS,
} from '../lib/toolRegistry';
import {
  buildSafeExportBundle,
  createDefaultAiModePerTool,
  createDefaultSettings,
  getLocalStorageUsageBytes,
  isAiModeEnabledForTool,
  loadBackupHistory,
  loadLocalSecrets,
  maskSecretValue,
  recordBackupHistoryEntry,
  resolveAiModeEndpoint,
  saveLocalSecrets,
  validateImportedSettingsPayload,
} from '../lib/storage';
import { resolveLanguagePreference } from '../lib/i18n';
import {
  DEFAULT_THEME_PREFS,
  isRemoteImageUrl,
  loadBannerImageFromIndexedDB,
  saveBannerImageToIndexedDB,
  THEME_ASSET_VERSION,
} from '../lib/themeCache';
import {
  CacheStorageStats,
  checkForAppUpdate,
  getCacheStorageStats,
  pruneObsoleteCaches,
  syncDataSaverToSw,
} from '../lib/moduleLoader';
import { discoverExtensionTools, ConditionalConfigField } from '../lib/toolDiscovery';
import {
  buildCrossBrowserMatrix,
  detectBrowserCapabilities,
} from '../lib/browserCompat';
import {
  ActivityLog,
  BackupHistoryEntry,
  DataSaverSettings,
  FeatureToggles,
  LocalSecrets,
  ToolCategory,
  ToolFeatureKey,
  ToolkitSettings,
  ToolkitStats,
} from '../types/toolkit';
import { GlowingToolBadge } from './BrandLogo';
import { SimpleToolManual } from './SimpleToolManual';
import {
  RECENT_ACTIVITY_THEMES,
  RecentActivityThemeId,
  UI_THEME_PRESETS,
  UiThemeId,
  resolveRecentActivityTheme,
  resolveUiThemePreset,
} from '../lib/themes';

type SettingsSectionId =
  | 'general'
  | 'data-saver'
  | 'tool-management'
  | 'tool-config'
  | 'appearance'
  | 'automation'
  | 'data-management'
  | 'export-formatting'
  | 'privacy-security'
  | 'performance'
  | 'api-integrations'
  | 'activity-logs'
  | 'developer-about'
  | 'user-manual';

interface SettingsViewProps {
  settings: ToolkitSettings;
  stats: ToolkitStats;
  logs: ActivityLog[];
  recordsCount: number;
  onUpdateSettings: (next: ToolkitSettings, message?: string) => void;
  onToggleTheme: (theme: 'light' | 'dark') => void;
  onToggleTool: (toolId: string, enabled: boolean) => void;
  onToggleFeature: (key: keyof FeatureToggles, value: boolean) => void;
  onResetFeatureToggles: () => void;
  onToggleToolFeature: (toolId: string, key: ToolFeatureKey, value: boolean) => void;
  onResetToolFeatures: (toolId: string) => void;
  onEnableAll: () => void;
  onDisableAll: () => void;
  onResetAllSettings: () => void;
  onClearLogs: (toolId?: string) => Promise<void>;
  onClearWorkspaceRecords: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const SECTIONS: Array<{
  id: SettingsSectionId;
  en: string;
  bn: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  gradient: string;
  glow: string;
}> = [
  { id: 'general', en: 'General Settings', bn: 'General Settings', desc: 'Master switch, homepage, language, notifications, and in-tool buttons.', icon: Settings, gradient: 'linear-gradient(135deg, #2563EB, #06B6D4)', glow: 'rgba(37,99,235,0.35)' },
  { id: 'data-saver', en: 'Data Saver', bn: 'Data Saver', desc: 'Use less mobile data by turning on automatic Data Saver protection.', icon: Shield, gradient: 'linear-gradient(135deg, #059669, #06B6D4)', glow: 'rgba(16,185,129,0.45)' },
  { id: 'tool-management', en: 'Tool Management Center', bn: 'Tool Management Center', desc: 'Enable, disable, filter, sort, and inspect all 30 discovered tools.', icon: Wrench, gradient: 'linear-gradient(135deg, #059669, #10B981)', glow: 'rgba(16,185,129,0.35)' },
  { id: 'tool-config', en: 'Individual Tool Config', bn: 'Individual Tool Config', desc: 'Conditional per-tool configuration tailored to each tool’s domain.', icon: Sliders, gradient: 'linear-gradient(135deg, #7C3AED, #6366F1)', glow: 'rgba(124,58,237,0.35)' },
  { id: 'appearance', en: 'Appearance & Themes', bn: 'Appearance & Themes', desc: 'Light, Dark, System modes, accent color, typography, and border radius.', icon: Palette, gradient: 'linear-gradient(135deg, #EC4899, #F43F5E)', glow: 'rgba(236,72,153,0.35)' },
  { id: 'automation', en: 'Manual Automation & Workflow', bn: 'Manual Automation & Workflow', desc: 'Automate tasks, presets, and beginner-friendly guide for all tools.', icon: Zap, gradient: 'linear-gradient(135deg, #06B6D4, #0EA5E9)', glow: 'rgba(6,182,212,0.4)' },
  { id: 'data-management', en: 'Storage Management', bn: 'Storage Management', desc: 'Safe JSON export/import, backup history, storage stats, and clear data.', icon: Database, gradient: 'linear-gradient(135deg, #A855F7, #EC4899)', glow: 'rgba(168,85,247,0.4)' },
  { id: 'export-formatting', en: 'Export & Formatting', bn: 'Export & Formatting', desc: 'XLSX, CSV, JSON, TXT defaults, headers, and timestamp formats.', icon: FileSpreadsheet, gradient: 'linear-gradient(135deg, #0D9488, #2DD4BF)', glow: 'rgba(13,148,136,0.35)' },
  { id: 'privacy-security', en: 'Privacy & Security', bn: 'Privacy & Security', desc: 'Local-only guardrails, external request rules, and delete confirmations.', icon: Shield, gradient: 'linear-gradient(135deg, #14B8A6, #10B981)', glow: 'rgba(20,184,166,0.38)' },
  { id: 'performance', en: 'Performance Settings', bn: 'Performance Settings', desc: 'Batch sizes, concurrency limits, memory saver, and mobile optimization.', icon: Cpu, gradient: 'linear-gradient(135deg, #0891B2, #3B82F6)', glow: 'rgba(8,145,178,0.35)' },
  { id: 'api-integrations', en: 'Ai setting', bn: 'Ai setting', desc: 'Global & per-tool AI Mode ON/OFF switches, Custom API setup & user manual.', icon: Sparkles, gradient: 'linear-gradient(135deg, #9333EA, #EC4899)', glow: 'rgba(147,51,234,0.38)' },
  { id: 'activity-logs', en: 'Activity Logs', bn: 'Activity Logs', desc: 'Searchable IndexedDB execution timeline, guards, and error history.', icon: Activity, gradient: 'linear-gradient(135deg, #4F46E5, #06B6D4)', glow: 'rgba(79,70,229,0.35)' },
  { id: 'developer-about', en: 'About Advance Toolkit', bn: 'About Advance Toolkit', desc: 'Version, license, cross-browser matrix, and developer information.', icon: Info, gradient: 'linear-gradient(135deg, #2563EB, #3B82F6)', glow: 'rgba(37,99,235,0.4)' },
  { id: 'user-manual', en: 'All Tools User Manual', bn: 'All Tools User Manual', desc: 'Easy 1-2-3 step guide for every single tool inside Advance Toolkit.', icon: BookOpen, gradient: 'linear-gradient(135deg, #059669, #06B6D4)', glow: 'rgba(5,150,105,0.38)' },
];

const FEATURE_TOGGLE_ITEMS: Array<{ key: keyof FeatureToggles; title: string; desc: string }> = [
  {
    key: 'showHomeAnalytics',
    title: 'Home Page Workspace Analytics & Activity',
    desc: 'Display charts and recent execution logs on the main Overview page.',
  },
  {
    key: 'showSaveToWorkspaceBtn',
    title: 'Save to Workspace Button (Inside Tools)',
    desc: 'Show the Save to Workspace button in tool result toolbars.',
  },
  {
    key: 'showCopyExcelBtn',
    title: 'Copy for Excel (TSV) Button',
    desc: 'Enable one-click tab-separated Excel clipboard copy inside tools.',
  },
  {
    key: 'showExportFileBtns',
    title: 'File Export Buttons (CSV / XLSX / JSON / TXT)',
    desc: 'Show downloadable file export actions inside tool panels.',
  },
  {
    key: 'showResultFilterBars',
    title: 'In-Tool Search & Result Filter Bars',
    desc: 'Show interactive search and filter controls inside tool results.',
  },
  {
    key: 'stripPlusFromPhoneCopy',
    title: 'Remove "+" Prefix When Copying Phones',
    desc: 'Automatically strip leading "+" from phone numbers on clipboard copy.',
  },
];

function Switch({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
        checked ? 'bg-gradient-to-r from-blue-600 to-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

function downloadJsonFile(filename: string, obj: unknown) {
  const json = JSON.stringify(obj, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return json.length;
}

export function SettingsView({
  settings,
  stats,
  logs,
  recordsCount,
  onUpdateSettings,
  onToggleTheme,
  onToggleTool,
  onToggleFeature,
  onResetFeatureToggles,
  onResetToolFeatures,
  onEnableAll,
  onDisableAll,
  onResetAllSettings,
  onClearLogs,
  onClearWorkspaceRecords,
  onNotify,
}: SettingsViewProps) {
  const [activeSection, setActiveSection] = useState<SettingsSectionId | null>(null);
  const [cacheStats, setCacheStats] = useState<CacheStorageStats | null>(null);
  const [globalSearch, setGlobalSearch] = useState('');
  const [toolSearch, setToolSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | ToolCategory>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'enabled' | 'disabled'>('all');
  const [sortBy, setSortBy] = useState<'order' | 'name' | 'usage' | 'recent'>('order');
  const [selectedConfigToolId, setSelectedConfigToolId] = useState<string>(TOOL_DEFINITIONS[0].id);
  const [confirmDisableOpen, setConfirmDisableOpen] = useState(false);
  const [confirmResetAllOpen, setConfirmResetAllOpen] = useState(false);
  const [confirmClearRecordsOpen, setConfirmClearRecordsOpen] = useState(false);
  const [secrets, setSecrets] = useState<LocalSecrets>(() => loadLocalSecrets());
  const [backupHistory, setBackupHistory] = useState<BackupHistoryEntry[]>(() => loadBackupHistory());
  const [logStatusFilter, setLogStatusFilter] = useState<'all' | 'success' | 'blocked' | 'error'>('all');
  const [logSearch, setLogSearch] = useState('');
  const [webhookTestMsg, setWebhookTestMsg] = useState('');
  const [aiTestStatus, setAiTestStatus] = useState<{ state: 'idle' | 'testing' | 'ok' | 'error'; msg: string }>({
    state: 'idle',
    msg: '',
  });
  const [showApiManualModal, setShowApiManualModal] = useState(false);
  const [selectedUiTheme, setSelectedUiTheme] = useState<UiThemeId>(
    () => (settings.appearance?.uiTheme as UiThemeId) || 'neon-blue'
  );
  const [themeSavedMsg, setThemeSavedMsg] = useState('');
  const [selectedActivityTheme, setSelectedActivityTheme] = useState<RecentActivityThemeId>(
    () => (settings.appearance?.recentActivityTheme as RecentActivityThemeId) || 'auto'
  );
  const [activityThemeSavedMsg, setActivityThemeSavedMsg] = useState('');
  const [bannerDraft, setBannerDraft] = useState(() => ({
    enabled: Boolean(settings.appearance?.customBanner?.enabled),
    imageDataUrl: settings.appearance?.customBanner?.imageDataUrl || '',
    imageUrl: settings.appearance?.customBanner?.imageUrl || '',
    headline: settings.appearance?.customBanner?.headline || 'Welcome to Your Advance Toolkit',
    tagline: settings.appearance?.customBanner?.tagline || 'Custom Workspace Banner',
    description:
      settings.appearance?.customBanner?.description ||
      'Everything you need to research, extract, verify, and manage business data in one place.',
  }));
  const [bannerUploading, setBannerUploading] = useState(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const bannerFileInputRef = useRef<HTMLInputElement | null>(null);

  const lang = resolveLanguagePreference(settings.general?.language);
  const discovery = useMemo(
    () => discoverExtensionTools(settings, stats, logs),
    [settings, stats, logs]
  );
  const caps = useMemo(() => detectBrowserCapabilities(), []);
  const compatMatrix = useMemo(() => buildCrossBrowserMatrix(caps), [caps]);
  const storageStats = useMemo(() => getLocalStorageUsageBytes(), [settings, backupHistory]);

  const general = settings.general || createDefaultSettings().general!;
  const appearance = settings.appearance || createDefaultSettings().appearance!;
  const automation = settings.automation || createDefaultSettings().automation!;
  const exportFmt = settings.exportFormatting || createDefaultSettings().exportFormatting!;
  const privacy = settings.privacySecurity || createDefaultSettings().privacySecurity!;
  const perf = settings.performance || createDefaultSettings().performance!;
  const integrations = settings.integrations || createDefaultSettings().integrations!;
  const aiMode = settings.aiMode || createDefaultSettings().aiMode!;

  const enabledCount = discovery.tools.filter((t) => t.enabled).length;

  const filteredTools = useMemo(() => {
    const q = toolSearch.trim().toLowerCase();
    const list = discovery.tools.filter((t) => {
      if (categoryFilter !== 'All' && t.category !== categoryFilter) return false;
      if (statusFilter === 'enabled' && !t.enabled) return false;
      if (statusFilter === 'disabled' && t.enabled) return false;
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
    if (sortBy === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
    else if (sortBy === 'usage') list.sort((a, b) => b.usageCount - a.usageCount);
    else if (sortBy === 'recent') {
      list.sort((a, b) => {
        const ra = a.recentRank === -1 ? 999 : a.recentRank;
        const rb = b.recentRank === -1 ? 999 : b.recentRank;
        return ra - rb;
      });
    }
    return list;
  }, [discovery.tools, categoryFilter, statusFilter, toolSearch, sortBy]);

  const selectedConfigTool =
    discovery.tools.find((t) => t.id === selectedConfigToolId) || discovery.tools[0];

  const matchingSearchSections = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return null;
    return {
      sections: SECTIONS.filter(
        (s) => s.en.toLowerCase().includes(q) || s.bn.toLowerCase().includes(q)
      ),
      tools: discovery.tools.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          t.id.toLowerCase().includes(q) ||
          t.shortDesc.toLowerCase().includes(q)
      ),
    };
  }, [globalSearch, discovery.tools]);

  const patchSection = <K extends keyof ToolkitSettings>(
    sectionKey: K,
    patch: Record<string, unknown>,
    message?: string
  ) => {
    const current = (settings[sectionKey] as Record<string, unknown>) || {};
    onUpdateSettings(
      {
        ...settings,
        [sectionKey]: {
          ...current,
          ...patch,
        },
      },
      message
    );
  };

  const patchAiMode = (patch: Partial<typeof aiMode>, message?: string) => {
    onUpdateSettings(
      {
        ...settings,
        aiMode: {
          ...aiMode,
          ...patch,
        },
      },
      message
    );
  };

  const setToolAiEnabled = (toolId: string, enabled: boolean) => {
    patchAiMode(
      {
        perToolEnabled: {
          ...(aiMode.perToolEnabled || createDefaultAiModePerTool()),
          [toolId]: enabled,
        },
      },
      `AI Mode ${enabled ? 'enabled' : 'disabled'} for ${toolId}.`
    );
  };

  const setAllToolsAiEnabled = (enabled: boolean) => {
    const nextMap: Record<string, boolean> = {};
    for (const spec of AI_MODE_TOOL_SPECS) {
      nextMap[spec.id] = enabled;
    }
    patchAiMode(
      { perToolEnabled: nextMap },
      enabled ? 'Enabled AI Mode for all 10 supported tools.' : 'Disabled AI Mode for all 10 supported tools.'
    );
  };

  const handleTestAiConnection = async () => {
    setAiTestStatus({ state: 'testing', msg: 'Checking AI API endpoint status...' });
    try {
      const execUrl = resolveAiModeEndpoint(settings);
      const statusUrl = execUrl.endsWith('/execute')
        ? execUrl.replace(/\/execute$/, '/status')
        : `${execUrl.replace(/\/+$/, '')}/status`;
      const resp = await fetch(statusUrl);
      const data = await resp.json();
      if (resp.ok && data?.ok) {
        setAiTestStatus({
          state: 'ok',
          msg: data.configured
            ? `Connected (${data.model || 'Google Gemini'} ready)`
            : 'Endpoint reachable, but server Gemini environment key is not configured yet.',
        });
      } else {
        setAiTestStatus({ state: 'error', msg: data?.error || `HTTP ${resp.status}` });
      }
    } catch (err) {
      setAiTestStatus({
        state: 'error',
        msg: err instanceof Error ? err.message : 'Unable to reach AI API endpoint.',
      });
    }
  };

  const updateToolConfigField = (toolId: string, key: string, value: unknown) => {
    const nextToolConfigs = { ...(settings.toolConfigs || {}) };
    nextToolConfigs[toolId] = {
      ...(nextToolConfigs[toolId] || {}),
      [key]: value,
    };
    onUpdateSettings({ ...settings, toolConfigs: nextToolConfigs });
  };

  const handleResetToolConfig = (toolId: string) => {
    const nextToolConfigs = { ...(settings.toolConfigs || {}) };
    delete nextToolConfigs[toolId];
    onResetToolFeatures(toolId);
    onUpdateSettings({ ...settings, toolConfigs: nextToolConfigs }, `Reset ${toolId} configuration.`);
  };

  const applyAndSaveUiTheme = (themeId: UiThemeId, announce: string) => {
    const preset = resolveUiThemePreset(themeId);
    setSelectedUiTheme(preset.id);
    const nextMode = preset.mode === 'light' ? 'light' : 'dark';
    onUpdateSettings(
      {
        ...settings,
        theme: nextMode,
        appearance: {
          ...appearance,
          uiTheme: preset.id,
          themeMode: nextMode,
          accentColor: preset.accent,
          primaryColor: preset.accent,
        },
      },
      announce
    );
    setThemeSavedMsg(`Saved: ${preset.name}`);
    window.setTimeout(() => setThemeSavedMsg(''), 2500);
  };

  const applyAndSaveActivityTheme = (themeId: RecentActivityThemeId, announce: string) => {
    setSelectedActivityTheme(themeId);
    onUpdateSettings(
      {
        ...settings,
        appearance: {
          ...appearance,
          recentActivityTheme: themeId,
        },
      },
      announce
    );
    const label =
      themeId === 'auto'
        ? 'Sync with Global Theme'
        : resolveRecentActivityTheme(themeId, appearance.uiTheme).name;
    setActivityThemeSavedMsg(`Saved: ${label}`);
    window.setTimeout(() => setActivityThemeSavedMsg(''), 2500);
  };

  const handleUploadCustomBannerFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      onNotify('Please select a valid PNG, JPG, or WebP image.');
      return;
    }
    setBannerUploading(true);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 1280;
        const maxH = 360;
        const scale = Math.min(1, maxW / (img.width || maxW), maxH / (img.height || maxH));
        const w = Math.max(320, Math.round((img.width || maxW) * scale));
        const h = Math.max(120, Math.round((img.height || maxH) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/webp', 0.84) || canvas.toDataURL('image/jpeg', 0.82);
          setBannerDraft((prev) => ({
            ...prev,
            enabled: true,
            imageDataUrl: dataUrl,
            hasLocalImage: true,
          }));
          void saveBannerImageToIndexedDB(dataUrl);
          onNotify('Banner image cached locally in IndexedDB. Click "Save Custom Banner" to publish.');
        }
        setBannerUploading(false);
      };
      img.onerror = () => {
        setBannerUploading(false);
        onNotify('Could not decode selected image.');
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleSaveCustomBanner = () => {
    const blockedRemote =
      appearance.offlineAssetsOnly !== false && isRemoteImageUrl(bannerDraft.imageUrl);
    patchSection(
      'appearance',
      { customBanner: { ...bannerDraft } },
      blockedRemote
        ? 'Saved. Remote banner URL is paused while Offline-Only Theme Assets is ON.'
        : bannerDraft.enabled
        ? 'Custom Banner saved (cached locally) and activated on Home!'
        : 'Custom Banner preferences saved (currently OFF).'
    );
  };

  const handleResetCustomBanner = () => {
    const resetVal = {
      enabled: false,
      imageDataUrl: '',
      imageUrl: '',
      hasLocalImage: false,
      headline: 'Welcome to Your Advance Toolkit',
      tagline: 'Custom Workspace Banner',
      description:
        'Everything you need to research, extract, verify, and manage business data in one place.',
    };
    void saveBannerImageToIndexedDB('');
    setBannerDraft(resetVal);
    patchSection('appearance', { customBanner: resetVal }, 'Custom Banner reset to default 5 rotating banners.');
  };

  const handleRestoreDefaultTheme = () => {
    onToggleTheme('dark');
    patchSection(
      'appearance',
      { ...DEFAULT_THEME_PREFS },
      'Restored default Neon Blue Glow theme (local bundled assets).'
    );
    setSelectedUiTheme('neon-blue');
    setSelectedActivityTheme('auto');
    setThemeSavedMsg('Restored default theme!');
    setTimeout(() => setThemeSavedMsg(''), 2800);
  };

  const handleExportFullBundle = () => {
    const bundle = buildSafeExportBundle(settings, { scope: 'all' });
    const bytes = downloadJsonFile(
      `advance-toolkit-settings-v2-${new Date().toISOString().slice(0, 10)}.json`,
      bundle
    );
    setBackupHistory(
      recordBackupHistoryEntry({
        type: 'Full Settings Export (Secrets Stripped)',
        scope: 'All 12 Categories + 29 Tools',
        sizeBytes: bytes,
      })
    );
    onNotify('Exported full settings JSON safely (API secrets excluded).');
  };

  const handleExportSingleToolBundle = (toolId: string) => {
    const bundle = buildSafeExportBundle(settings, { scope: 'tool', toolId });
    const bytes = downloadJsonFile(`advance-toolkit-${toolId}-config.json`, bundle);
    setBackupHistory(
      recordBackupHistoryEntry({
        type: 'Single-Tool Export',
        scope: toolId,
        sizeBytes: bytes,
      })
    );
    onNotify(`Exported configuration for ${toolId}.`);
  };

  const handleImportSettingsFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      onNotify('Import rejected: file exceeds the 10 MB safety limit.');
      return;
    }
    try {
      const text = await file.text();
      const validation = validateImportedSettingsPayload(text);
      if (validation.ok === false) {
        onNotify(`Import rejected: ${validation.error}`);
        return;
      }
      if (validation.mode === 'single-tool') {
        const nextToolConfigs = { ...(settings.toolConfigs || {}), [validation.toolId]: validation.toolConfig };
        const nextOverrides = {
          ...(settings.toolFeatureOverrides || {}),
          [validation.toolId]: validation.toolFeatureOverride,
        };
        onUpdateSettings(
          {
            ...settings,
            enabledTools: { ...settings.enabledTools, [validation.toolId]: validation.enabled },
            toolConfigs: nextToolConfigs,
            toolFeatureOverrides: nextOverrides,
          },
          `Imported configuration for ${validation.toolId}.`
        );
      } else {
        onUpdateSettings(validation.normalized, 'Imported and migrated full settings configuration.');
      }
    } catch {
      onNotify('Failed to read imported settings JSON file.');
    }
  };

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return logs.filter((l) => {
      if (logStatusFilter !== 'all' && l.status !== logStatusFilter) return false;
      if (q) {
        return (
          l.toolName.toLowerCase().includes(q) ||
          l.summary.toLowerCase().includes(q) ||
          (l.activityType || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [logs, logStatusFilter, logSearch]);

  const groupedSchemaSections = useMemo(() => {
    const map = new Map<string, ConditionalConfigField[]>();
    for (const f of selectedConfigTool.configSchema) {
      const arr = map.get(f.section) || [];
      arr.push(f);
      map.set(f.section, arr);
    }
    return Array.from(map.entries());
  }, [selectedConfigTool]);

  const isLightTheme = selectedUiTheme === 'light-premium';
  const swatchThemes: Array<{ id: UiThemeId; label: string; bg: string; border: string; glow: string }> = [
    {
      id: 'neon-blue',
      label: 'Neon Blue',
      bg: 'linear-gradient(135deg, #0284c7 0%, #1d4ed8 55%, #06b6d4 100%)',
      border: '#38bdf8',
      glow: '0 0 14px rgba(56,189,248,0.75)',
    },
    {
      id: 'purple-galaxy',
      label: 'Purple Galaxy',
      bg: 'linear-gradient(135deg, #7c3aed 0%, #c026d3 55%, #ec4899 100%)',
      border: '#e879f9',
      glow: '0 0 14px rgba(217,70,239,0.7)',
    },
    {
      id: 'emerald-green',
      label: 'Emerald Green',
      bg: 'linear-gradient(135deg, #059669 0%, #10b981 55%, #22c55e 100%)',
      border: '#4ade80',
      glow: '0 0 14px rgba(34,197,94,0.7)',
    },
    {
      id: 'golden-amber',
      label: 'Golden Amber',
      bg: 'linear-gradient(135deg, #b45309 0%, #ea580c 55%, #f59e0b 100%)',
      border: '#fbbf24',
      glow: '0 0 14px rgba(251,191,36,0.75)',
    },
  ];

  const heroCards: Array<{
    id: SettingsSectionId;
    title: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
    borderColor: string;
    bg: string;
    glow: string;
    iconBoxBg: string;
    rightType: 'chevron' | 'pill' | 'swatches' | 'clear';
    pillText?: string;
    pillBorder?: string;
    pillBg?: string;
  }> = [
    {
      id: 'general',
      title: 'General Settings',
      subtitle: 'Configure extension behavior and default options',
      icon: Settings,
      borderColor: 'rgba(56,189,248,0.85)',
      bg: 'linear-gradient(90deg, rgba(14,116,244,0.58) 0%, rgba(12,74,178,0.52) 55%, rgba(8,47,120,0.68) 100%)',
      glow: '0 0 22px rgba(14,165,233,0.38), inset 0 1px 0 rgba(255,255,255,0.28)',
      iconBoxBg: 'linear-gradient(135deg, #38bdf8, #2563eb)',
      rightType: 'chevron',
    },
    {
      id: 'data-saver',
      title: 'Data Saver',
      subtitle: settings.dataSaver?.enabled !== false
        ? 'On — Uses less mobile data and stops background reloads automatically'
        : 'Off — Standard loading mode',
      icon: Shield,
      borderColor: 'rgba(16,185,129,0.9)',
      bg: 'linear-gradient(90deg, rgba(5,150,105,0.62) 0%, rgba(8,145,178,0.55) 55%, rgba(6,78,59,0.72) 100%)',
      glow: '0 0 24px rgba(16,185,129,0.44), inset 0 1px 0 rgba(255,255,255,0.28)',
      iconBoxBg: 'linear-gradient(135deg, #10b981, #06b6d4)',
      rightType: 'pill',
      pillText: settings.dataSaver?.enabled !== false ? 'On →' : 'Off →',
      pillBorder: 'rgba(110,231,183,0.9)',
      pillBg: 'linear-gradient(135deg, rgba(16,185,129,0.88), rgba(6,182,212,0.88))',
    },
    {
      id: 'tool-management',
      title: 'Tool Management Center',
      subtitle: `Enable, disable and manage all ${discovery.actualCount} tools (${enabledCount} active)`,
      icon: LayoutGrid,
      borderColor: 'rgba(52,211,153,0.9)',
      bg: 'linear-gradient(90deg, rgba(5,150,105,0.62) 0%, rgba(4,120,87,0.55) 55%, rgba(6,78,59,0.7) 100%)',
      glow: '0 0 22px rgba(16,185,129,0.4), inset 0 1px 0 rgba(255,255,255,0.26)',
      iconBoxBg: 'linear-gradient(135deg, #34d399, #059669)',
      rightType: 'pill',
      pillText: 'Manage Tools →',
      pillBorder: 'rgba(134,239,172,0.9)',
      pillBg: 'linear-gradient(135deg, rgba(16,185,129,0.85), rgba(5,150,105,0.9))',
    },
    {
      id: 'tool-config',
      title: 'Individual Tool Configuration',
      subtitle: "Customize each tool's settings",
      icon: Wrench,
      borderColor: 'rgba(192,132,252,0.9)',
      bg: 'linear-gradient(90deg, rgba(124,58,237,0.6) 0%, rgba(109,40,217,0.54) 55%, rgba(76,29,149,0.7) 100%)',
      glow: '0 0 22px rgba(168,85,247,0.42), inset 0 1px 0 rgba(255,255,255,0.26)',
      iconBoxBg: 'linear-gradient(135deg, #c084fc, #7c3aed)',
      rightType: 'chevron',
    },
    {
      id: 'appearance',
      title: 'Appearance & Themes',
      subtitle: 'Change theme, colors and visual style',
      icon: Palette,
      borderColor: 'rgba(251,146,60,0.92)',
      bg: 'linear-gradient(90deg, rgba(234,88,12,0.62) 0%, rgba(194,65,12,0.56) 55%, rgba(124,45,18,0.72) 100%)',
      glow: '0 0 22px rgba(249,115,22,0.42), inset 0 1px 0 rgba(255,255,255,0.28)',
      iconBoxBg: 'linear-gradient(135deg, #fb923c, #ea580c)',
      rightType: 'swatches',
    },
    {
      id: 'automation',
      title: 'Manual Automation & Workflow',
      subtitle: 'Automate tasks, presets & simple user manual',
      icon: Zap,
      borderColor: 'rgba(34,211,238,0.9)',
      bg: 'linear-gradient(90deg, rgba(8,145,178,0.62) 0%, rgba(14,116,144,0.54) 55%, rgba(12,74,110,0.72) 100%)',
      glow: '0 0 22px rgba(34,211,238,0.4), inset 0 1px 0 rgba(255,255,255,0.26)',
      iconBoxBg: 'linear-gradient(135deg, #facc15, #06b6d4)',
      rightType: 'chevron',
    },
    {
      id: 'privacy-security',
      title: 'Privacy & Security',
      subtitle: 'Keep your data safe and secure',
      icon: Shield,
      borderColor: 'rgba(45,212,191,0.9)',
      bg: 'linear-gradient(90deg, rgba(13,148,136,0.62) 0%, rgba(15,118,110,0.55) 55%, rgba(17,94,89,0.72) 100%)',
      glow: '0 0 22px rgba(20,184,166,0.4), inset 0 1px 0 rgba(255,255,255,0.26)',
      iconBoxBg: 'linear-gradient(135deg, #2dd4bf, #0d9488)',
      rightType: 'chevron',
    },
    {
      id: 'data-management',
      title: 'Storage Management',
      subtitle: `Clear data and manage storage (${recordsCount} records)`,
      icon: Database,
      borderColor: 'rgba(232,121,249,0.92)',
      bg: 'linear-gradient(90deg, rgba(147,51,234,0.62) 0%, rgba(192,38,211,0.52) 55%, rgba(88,28,135,0.72) 100%)',
      glow: '0 0 22px rgba(217,70,239,0.42), inset 0 1px 0 rgba(255,255,255,0.28)',
      iconBoxBg: 'linear-gradient(135deg, #e879f9, #9333ea)',
      rightType: 'clear',
    },
    {
      id: 'developer-about',
      title: 'About Advance Toolkit',
      subtitle: 'Version, license and developer information',
      icon: Info,
      borderColor: 'rgba(96,165,250,0.9)',
      bg: 'linear-gradient(90deg, rgba(37,99,235,0.62) 0%, rgba(29,78,216,0.54) 55%, rgba(30,58,138,0.72) 100%)',
      glow: '0 0 22px rgba(59,130,246,0.42), inset 0 1px 0 rgba(255,255,255,0.26)',
      iconBoxBg: 'linear-gradient(135deg, #60a5fa, #2563eb)',
      rightType: 'pill',
      pillText: 'View Details →',
      pillBorder: 'rgba(147,197,253,0.9)',
      pillBg: 'linear-gradient(135deg, rgba(37,99,235,0.85), rgba(29,78,216,0.9))',
    },
    {
      id: 'export-formatting',
      title: 'Export & Formatting',
      subtitle: 'XLSX, CSV, JSON, TXT defaults, headers & column rules',
      icon: FileSpreadsheet,
      borderColor: 'rgba(45,212,191,0.9)',
      bg: 'linear-gradient(90deg, rgba(13,148,136,0.64) 0%, rgba(5,150,105,0.54) 55%, rgba(6,78,59,0.74) 100%)',
      glow: '0 0 22px rgba(20,184,166,0.42), inset 0 1px 0 rgba(255,255,255,0.28)',
      iconBoxBg: 'linear-gradient(135deg, #2dd4bf, #059669)',
      rightType: 'chevron',
    },
    {
      id: 'performance',
      title: 'Performance',
      subtitle: 'Batch size, concurrency limits & mobile battery saver',
      icon: Cpu,
      borderColor: 'rgba(56,189,248,0.92)',
      bg: 'linear-gradient(90deg, rgba(8,145,178,0.64) 0%, rgba(2,132,199,0.54) 55%, rgba(12,74,110,0.74) 100%)',
      glow: '0 0 22px rgba(14,165,233,0.42), inset 0 1px 0 rgba(255,255,255,0.28)',
      iconBoxBg: 'linear-gradient(135deg, #22d3ee, #0284c7)',
      rightType: 'chevron',
    },
    {
      id: 'api-integrations',
      title: 'Ai setting',
      subtitle: 'Global & per-tool AI Mode, API provider & webhooks',
      icon: Sparkles,
      borderColor: 'rgba(217,70,239,0.92)',
      bg: 'linear-gradient(90deg, rgba(147,51,234,0.66) 0%, rgba(192,38,211,0.54) 55%, rgba(88,28,135,0.75) 100%)',
      glow: '0 0 24px rgba(217,70,239,0.45), inset 0 1px 0 rgba(255,255,255,0.3)',
      iconBoxBg: 'linear-gradient(135deg, #f472b6, #9333ea)',
      rightType: 'pill',
      pillText: aiMode.globalEnabled ? 'AI ON →' : 'Configure →',
      pillBorder: 'rgba(245,208,254,0.9)',
      pillBg: 'linear-gradient(135deg, rgba(192,38,211,0.9), rgba(124,58,237,0.92))',
    },
    {
      id: 'activity-logs',
      title: `Activity Logs (${logs.length})`,
      subtitle: 'Searchable IndexedDB execution timeline, guards & errors',
      icon: Activity,
      borderColor: 'rgba(129,140,248,0.92)',
      bg: 'linear-gradient(90deg, rgba(79,70,229,0.66) 0%, rgba(37,99,235,0.54) 55%, rgba(30,27,75,0.78) 100%)',
      glow: '0 0 22px rgba(99,102,241,0.45), inset 0 1px 0 rgba(255,255,255,0.28)',
      iconBoxBg: 'linear-gradient(135deg, #818cf8, #4f46e5)',
      rightType: 'pill',
      pillText: `${logs.length} Logs →`,
      pillBorder: 'rgba(199,210,254,0.9)',
      pillBg: 'linear-gradient(135deg, rgba(79,70,229,0.9), rgba(37,99,235,0.9))',
    },
    {
      id: 'user-manual',
      title: 'All Tools User Manual',
      subtitle: `Easy 1-2-3 step guide for all ${TOOL_DEFINITIONS.length} tools`,
      icon: BookOpen,
      borderColor: 'rgba(52,211,153,0.92)',
      bg: 'linear-gradient(90deg, rgba(5,150,105,0.64) 0%, rgba(6,182,212,0.52) 55%, rgba(12,74,110,0.74) 100%)',
      glow: '0 0 22px rgba(6,182,212,0.42), inset 0 1px 0 rgba(255,255,255,0.28)',
      iconBoxBg: 'linear-gradient(135deg, #34d399, #06b6d4)',
      rightType: 'pill',
      pillText: 'Open Guide →',
      pillBorder: 'rgba(165,243,252,0.9)',
      pillBg: 'linear-gradient(135deg, rgba(16,185,129,0.9), rgba(6,182,212,0.9))',
    },
  ];

  return (
    <div className="space-y-5 w-full">
      {/* Search Results Strip (when searching) */}
      {matchingSearchSections && (
        <div
          className="rounded-2xl p-4 space-y-3 border"
          style={{
            background: 'var(--tk-tool-subpanel)',
            borderColor: 'var(--tk-accent)',
          }}
        >
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold" style={{ color: 'var(--tk-tool-text)' }}>
              Search Results for &ldquo;{globalSearch}&rdquo; ({matchingSearchSections.sections.length} categories, {matchingSearchSections.tools.length} tools)
            </div>
            <button
              type="button"
              onClick={() => setGlobalSearch('')}
              className="text-xs font-semibold hover:underline cursor-pointer"
              style={{ color: 'var(--tk-accent)' }}
            >
              Clear Search
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {matchingSearchSections.sections.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setActiveSection(s.id);
                  setGlobalSearch('');
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                style={{
                  background: 'var(--tk-surface)',
                  borderColor: 'var(--tk-border)',
                  color: 'var(--tk-text)',
                }}
              >
                {lang === 'bn' ? s.bn : s.en}
              </button>
            ))}
            {matchingSearchSections.tools.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSelectedConfigToolId(t.id);
                  setActiveSection('tool-config');
                  setGlobalSearch('');
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                style={{
                  background: 'var(--tk-surface)',
                  borderColor: 'var(--tk-accent)',
                  color: 'var(--tk-accent)',
                }}
              >
                Configure: {t.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Glowing Settings Landing Dashboard OR Active Sub-Panel */}
      {activeSection === null ? (
        <div
          className="relative w-full overflow-hidden rounded-3xl border px-4 py-6 sm:px-7 sm:py-8 space-y-5"
          style={{
            background: isLightTheme
              ? 'radial-gradient(circle at 12% 8%, rgba(56,189,248,0.18), transparent 45%), radial-gradient(circle at 88% 12%, rgba(168,85,247,0.16), transparent 42%), radial-gradient(circle at 80% 92%, rgba(236,72,153,0.14), transparent 45%), linear-gradient(165deg, #f0f9ff 0%, #f8fafc 48%, #eef2ff 100%)'
              : 'radial-gradient(circle at 14% 8%, rgba(14,165,233,0.34), transparent 42%), radial-gradient(circle at 88% 12%, rgba(168,85,247,0.34), transparent 40%), radial-gradient(circle at 75% 92%, rgba(217,70,239,0.28), transparent 44%), radial-gradient(circle at 18% 92%, rgba(14,165,233,0.24), transparent 44%), linear-gradient(180deg, #04091e 0%, #070d2b 52%, #090826 100%)',
            borderColor: isLightTheme ? 'rgba(56,189,248,0.45)' : 'rgba(56,189,248,0.38)',
            boxShadow: isLightTheme
              ? '0 20px 50px rgba(15,23,42,0.1)'
              : '0 24px 64px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.12)',
          }}
        >
          {/* Decorative Ambient Light Waves */}
          <div
            className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full blur-3xl opacity-35"
            style={{ background: 'linear-gradient(135deg, #06b6d4, #a855f7, #ec4899)' }}
          />
          <div
            className="pointer-events-none absolute -bottom-24 -left-20 h-64 w-64 rounded-full blur-3xl opacity-30"
            style={{ background: 'linear-gradient(135deg, #2563eb, #06b6d4)' }}
          />

          {/* Top Hero Branding Row */}
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              {/* Glowing 3D Gear + Wrench Badge */}
              <div className="relative shrink-0">
                <div
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl flex items-center justify-center relative"
                  style={{
                    background: 'linear-gradient(145deg, #0284c7 0%, #1d4ed8 55%, #7c3aed 100%)',
                    border: '2px solid rgba(103,232,249,0.85)',
                    boxShadow: '0 0 30px rgba(56,189,248,0.55), 0 10px 24px rgba(2,132,199,0.45)',
                  }}
                >
                  <Settings className="w-9 h-9 sm:w-11 sm:h-11 text-cyan-200 drop-shadow-[0_0_8px_rgba(103,232,249,0.9)]" />
                  <Wrench className="w-5 h-5 sm:w-6 sm:h-6 text-white absolute drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]" />
                </div>
                <div
                  className="mx-auto mt-1 h-1.5 w-14 rounded-full"
                  style={{
                    background: 'linear-gradient(90deg, #06b6d4, #e879f9)',
                    boxShadow: '0 0 14px rgba(232,121,249,0.85)',
                  }}
                />
              </div>

              <div className="min-w-0 flex-1 text-center sm:text-left">
                <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">
                  <span className={isLightTheme ? 'text-slate-900' : 'text-white'}>Advance </span>
                  <span
                    style={{
                      background: 'linear-gradient(90deg, #22d3ee, #38bdf8, #67e8f9)',
                      WebkitBackgroundClip: 'text',
                      WebkitTextFillColor: 'transparent',
                    }}
                  >
                    Toolkit
                  </span>
                </h1>
                <div className="flex items-center justify-center sm:justify-start gap-2 mt-1">
                  <span className="h-[2px] w-7 sm:w-10 rounded-full bg-gradient-to-r from-transparent to-cyan-400" />
                  <span className={`text-xs sm:text-base font-bold tracking-wide ${isLightTheme ? 'text-slate-700' : 'text-slate-100'}`}>
                    Settings &amp; Preferences
                  </span>
                  <span className="h-[2px] w-7 sm:w-10 rounded-full bg-gradient-to-l from-transparent to-cyan-400" />
                </div>
                <p className={`text-xs sm:text-sm italic font-medium mt-0.5 ${isLightTheme ? 'text-sky-700' : 'text-cyan-200/90'}`}>
                  Customize &bull; Manage &bull; Optimize
                </p>
              </div>
            </div>

            <div className="flex items-center justify-center sm:justify-end gap-2.5 shrink-0">
              <div
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs sm:text-sm font-extrabold"
                style={{
                  background: isLightTheme ? 'rgba(254,243,199,0.95)' : 'rgba(20,16,38,0.85)',
                  border: '1.5px solid #facc15',
                  color: isLightTheme ? '#b45309' : '#fde047',
                  boxShadow: '0 0 18px rgba(250,204,21,0.45)',
                }}
              >
                <Crown className="w-4 h-4 text-amber-400" />
                <span>Pro Tool</span>
              </div>
            </div>
          </div>

          {/* Sleek Search & Master Switch Bar */}
          <div
            className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 backdrop-blur-md"
            style={{
              background: isLightTheme ? 'rgba(255,255,255,0.82)' : 'rgba(10,18,48,0.68)',
              borderColor: isLightTheme ? 'rgba(148,163,184,0.35)' : 'rgba(56,189,248,0.28)',
            }}
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-cyan-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder={`Search settings or all ${discovery.actualCount} tools...`}
                className={`pl-9 pr-3 py-1.5 w-full text-xs rounded-xl border focus:outline-none focus:ring-2 focus:ring-cyan-400 ${
                  isLightTheme
                    ? 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400'
                    : 'bg-slate-950/70 border-cyan-500/30 text-white placeholder:text-slate-400'
                }`}
              />
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
              {themeSavedMsg && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {themeSavedMsg}
                </span>
              )}
              <div className="flex items-center gap-2">
                <Power className={`w-3.5 h-3.5 ${general.extensionEnabled !== false ? 'text-emerald-400' : 'text-rose-400'}`} />
                <span className={`text-xs font-bold ${isLightTheme ? 'text-slate-700' : 'text-slate-100'}`}>
                  Master Switch
                </span>
                <Switch
                  checked={general.extensionEnabled !== false}
                  label="Master Extension Switch"
                  onChange={(val) =>
                    patchSection(
                      'general',
                      { extensionEnabled: val },
                      val
                        ? 'Master Extension Switch turned ON. All enabled tools are ready.'
                        : 'Master Extension Switch turned OFF. Tool execution paused.'
                    )
                  }
                />
              </div>
            </div>
          </div>

          {/* 8 Glowing Horizontal Neon Settings Cards */}
          <div className="relative z-10 space-y-3">
            {heroCards.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setActiveSection(card.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveSection(card.id);
                    }
                  }}
                  className="group relative flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl px-4 py-3 sm:px-5 sm:py-3.5 transition-all duration-200 hover:scale-[1.008] cursor-pointer select-none"
                  style={{
                    background: card.bg,
                    border: `1.5px solid ${card.borderColor}`,
                    boxShadow: card.glow,
                    backdropFilter: 'blur(10px)',
                  }}
                >
                  {/* Glossy top sheen */}
                  <div className="pointer-events-none absolute inset-x-4 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/60 to-transparent" />

                  <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                    <div
                      className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105"
                      style={{
                        background: card.iconBoxBg,
                        border: '1px solid rgba(255,255,255,0.45)',
                        boxShadow: 'inset 0 2px 6px rgba(255,255,255,0.35), 0 4px 14px rgba(0,0,0,0.28)',
                      }}
                    >
                      <Icon className="w-6 h-6 text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.35)]" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm sm:text-base font-extrabold text-white tracking-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
                        {card.title}
                      </div>
                      <div className="text-xs text-white/85 truncate">
                        {card.subtitle}
                      </div>
                    </div>
                  </div>

                  {/* Right Action Control */}
                  <div className="flex items-center justify-end gap-2 shrink-0">
                    {card.rightType === 'swatches' && (
                      <div
                        className="flex items-center gap-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {swatchThemes.map((sw) => {
                          const isActive = selectedUiTheme === sw.id;
                          return (
                            <button
                              key={sw.id}
                              type="button"
                              title={`Apply ${sw.label} theme across all tools`}
                              aria-label={`Apply ${sw.label} theme`}
                              onClick={(e) => {
                                e.stopPropagation();
                                applyAndSaveUiTheme(sw.id, `Switched globally to ${sw.label} theme!`);
                              }}
                              className={`relative w-9 h-9 sm:w-10 sm:h-10 rounded-xl transition-transform hover:scale-110 cursor-pointer flex items-center justify-center ${
                                isActive ? 'ring-2 ring-white scale-105' : 'opacity-90 hover:opacity-100'
                              }`}
                              style={{
                                background: sw.bg,
                                border: `1.5px solid ${isActive ? '#ffffff' : sw.border}`,
                                boxShadow: isActive ? `${sw.glow}, 0 0 0 2px rgba(255,255,255,0.45)` : sw.glow,
                              }}
                            >
                              {isActive && (
                                <span className="w-4 h-4 rounded-full bg-white text-slate-900 flex items-center justify-center shadow">
                                  <Check className="w-3 h-3 stroke-[3]" />
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {card.rightType === 'pill' && (
                      <span
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-extrabold text-white transition-transform group-hover:translate-x-0.5"
                        style={{
                          background: card.pillBg,
                          border: `1.5px solid ${card.pillBorder}`,
                          boxShadow: '0 4px 14px rgba(0,0,0,0.28)',
                        }}
                      >
                        {card.pillText}
                      </span>
                    )}

                    {card.rightType === 'clear' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmClearRecordsOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-extrabold text-white transition-all hover:scale-105 cursor-pointer"
                        style={{
                          background: 'linear-gradient(135deg, rgba(168,85,247,0.9), rgba(217,70,239,0.9))',
                          border: '1.5px solid rgba(245,208,254,0.9)',
                          boxShadow: '0 0 16px rgba(217,70,239,0.55)',
                        }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Clear Data</span>
                      </button>
                    )}

                    {card.rightType === 'chevron' && (
                      <span
                        className="w-9 h-9 rounded-full flex items-center justify-center text-white transition-transform group-hover:translate-x-0.5"
                        style={{
                          background: 'rgba(255,255,255,0.12)',
                          border: '1.5px solid rgba(255,255,255,0.45)',
                        }}
                      >
                        <ChevronRight className="w-5 h-5" />
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Reference Footer */}
          <div className="relative z-10 pt-3 flex items-center justify-center gap-3">
            <span className="h-[1px] flex-1 max-w-[140px] bg-gradient-to-r from-transparent to-cyan-400/50" />
            <a
              href={OWNER_LINKEDIN_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-2 text-xs font-semibold hover:underline ${
                isLightTheme ? 'text-slate-700' : 'text-slate-100'
              }`}
            >
              <Crown className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Advance Toolkit v1.0.0 &nbsp;|&nbsp; Developed by {OWNER_NAME}</span>
            </a>
            <span className="h-[1px] flex-1 max-w-[140px] bg-gradient-to-l from-transparent to-cyan-400/50" />
          </div>
        </div>
      ) : (
        <div
          className="relative w-full overflow-hidden rounded-3xl border px-4 py-5 sm:px-6 sm:py-6 space-y-5"
          style={{
            background: isLightTheme
              ? 'radial-gradient(circle at 12% 8%, rgba(56,189,248,0.14), transparent 45%), radial-gradient(circle at 88% 12%, rgba(168,85,247,0.12), transparent 42%), linear-gradient(165deg, #f0f9ff 0%, #f8fafc 48%, #eef2ff 100%)'
              : 'radial-gradient(circle at 12% 6%, rgba(14,165,233,0.28), transparent 42%), radial-gradient(circle at 88% 10%, rgba(168,85,247,0.28), transparent 40%), radial-gradient(circle at 80% 92%, rgba(217,70,239,0.22), transparent 44%), linear-gradient(180deg, #04091e 0%, #070d2b 55%, #090826 100%)',
            borderColor: isLightTheme ? 'rgba(56,189,248,0.4)' : 'rgba(56,189,248,0.38)',
            boxShadow: isLightTheme
              ? '0 16px 40px rgba(15,23,42,0.08)'
              : '0 22px 60px rgba(0,0,0,0.52), inset 0 1px 0 rgba(255,255,255,0.12)',
          }}
        >
          {/* Glowing Back Bar to Settings Menu */}
          <div
            className="relative z-10 px-4 py-3 rounded-2xl border flex items-center justify-between gap-3 flex-wrap backdrop-blur-md"
            style={{
              background: isLightTheme ? 'rgba(255,255,255,0.88)' : 'rgba(10,18,48,0.75)',
              borderColor: isLightTheme ? 'rgba(56,189,248,0.4)' : 'rgba(56,189,248,0.45)',
              boxShadow: isLightTheme ? 'none' : '0 0 18px rgba(14,165,233,0.22)',
            }}
          >
            <button
              type="button"
              onClick={() => setActiveSection(null)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-extrabold text-white cursor-pointer transition-all hover:scale-[1.03]"
              style={{
                background: 'linear-gradient(90deg, #0284c7, #2563eb)',
                border: '1.5px solid rgba(125,211,252,0.9)',
                boxShadow: '0 0 14px rgba(14,165,233,0.45)',
              }}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Settings Menu
            </button>
            <div className="flex items-center gap-2.5">
              {(() => {
                const m = SECTIONS.find((s) => s.id === activeSection);
                if (!m) return null;
                const MIcon = m.icon;
                return (
                  <>
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0"
                      style={{ background: m.gradient, boxShadow: `0 0 12px ${m.glow}` }}
                    >
                      <MIcon className="w-4 h-4" />
                    </div>
                    <span className={`text-sm font-extrabold ${isLightTheme ? 'text-slate-900' : 'text-white'}`}>
                      {m.en}
                    </span>
                  </>
                );
              })()}
            </div>
          </div>

          <div className="relative z-10 space-y-5">
          {/* 1B. DATA SAVER (Single Facebook-app-style ON/OFF switch) */}
          {activeSection === 'data-saver' && (() => {
            const ds: DataSaverSettings = settings.dataSaver || createDefaultSettings().dataSaver!;
            const isOn = ds.enabled !== false;
            const toggleDataSaver = (val: boolean) => {
              try { sessionStorage.removeItem('tk_web_psu_cache_v1'); } catch { /* ignore */ }
              const nextDs: DataSaverSettings = {
                ...ds,
                enabled: val,
                profile: val ? 'balanced' : 'standard',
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
              const nextPerf = { ...perf, dataSavingMode: val };
              syncDataSaverToSw(val);
              onUpdateSettings(
                { ...settings, dataSaver: nextDs, performance: nextPerf },
                val ? 'Data Saver turned On.' : 'Data Saver turned Off.'
              );
            };

            return (
              <div
                className="tk-card p-6 border"
                style={{
                  borderColor: isOn ? 'rgba(16,185,129,0.55)' : 'rgba(148,163,184,0.35)',
                  background: isLightTheme
                    ? 'linear-gradient(135deg, rgba(236,253,245,0.96), rgba(240,249,255,0.96))'
                    : 'linear-gradient(135deg, rgba(6,78,59,0.28), rgba(15,23,42,0.86))',
                }}
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <div
                      className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shrink-0"
                      style={{
                        background: isOn
                          ? 'linear-gradient(135deg, #10b981, #06b6d4)'
                          : 'linear-gradient(135deg, #64748b, #475569)',
                        boxShadow: isOn ? '0 0 18px rgba(16,185,129,0.4)' : 'none',
                      }}
                    >
                      <Shield className="w-6 h-6" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className={`text-base font-extrabold ${isLightTheme ? 'text-slate-900' : 'text-white'}`}>
                          Data Saver
                        </h3>
                        <span
                          className={`text-[11px] font-bold ${
                            isOn ? 'text-emerald-400' : isLightTheme ? 'text-slate-500' : 'text-slate-400'
                          }`}
                        >
                          {isOn ? 'On' : 'Off'}
                        </span>
                      </div>
                      <p className={`text-xs mt-1 leading-relaxed ${isLightTheme ? 'text-slate-600' : 'text-slate-300'}`}>
                        Uses less mobile data by loading once, capping page reads, blocking background reloads, and clearing temporary tool data automatically. Saved Workspace records stay safe.
                      </p>
                    </div>
                  </div>
                  <Switch checked={isOn} label="Data Saver" onChange={toggleDataSaver} />
                </div>
              </div>
            );
          })()}

          {/* 1. GENERAL SETTINGS */}
          {activeSection === 'general' && (
            <div className="space-y-5">
              <div className="tk-card p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Core Extension Controls &amp; Localization
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Switch the entire toolkit UI between System Language, English, and Bengali.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Interface Language"
                      value={general.language || 'en'}
                      onChange={(e) => {
                        const nextPref = e.target.value as 'system' | 'en' | 'bn';
                        const resolved = resolveLanguagePreference(nextPref);
                        const msg =
                          nextPref === 'system'
                            ? `Switched to System Language (${resolved === 'bn' ? 'Bengali' : 'English'}).`
                            : resolved === 'bn'
                              ? 'Language changed to Bengali.'
                              : 'Language changed to English.';
                        patchSection('general', { language: nextPref }, msg);
                      }}
                      className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                    >
                      <option value="system">System Language</option>
                      <option value="en">English</option>
                      <option value="bn">Bengali</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-1.5">
                    <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                      Default Landing Page
                    </label>
                    <select
                      value={general.defaultHomepage}
                      onChange={(e) =>
                        patchSection('general', { defaultHomepage: e.target.value }, 'Default homepage updated.')
                      }
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option value="overview">Home</option>
                      <option value="launcher">All 30 Tools Launcher</option>
                      <option value="workspace">Saved Data Workspace</option>
                      <option value="settings">Advanced Settings</option>
                    </select>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-1.5">
                    <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                      Startup Behavior &amp; Default Export Format
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={general.startupBehavior}
                        onChange={(e) => patchSection('general', { startupBehavior: e.target.value })}
                        className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      >
                        <option value="open_dashboard">Open Dashboard</option>
                        <option value="restore_last">Restore Last View</option>
                        <option value="compact_launcher">Compact Launcher</option>
                      </select>
                      <select
                        value={general.defaultExportFormat}
                        onChange={(e) =>
                          patchSection('general', { defaultExportFormat: e.target.value }, 'Default export format updated.')
                        }
                        className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      >
                        <option value="xlsx">Excel (.xlsx)</option>
                        <option value="csv">CSV (.csv)</option>
                        <option value="json">JSON (.json)</option>
                        <option value="txt">Plain Text (.txt)</option>
                      </select>
                    </div>
                  </div>

                  {[
                    { key: 'autoSaveResults', label: 'Auto-Save Tool Outputs to IndexedDB' },
                    { key: 'autoBackupEnabled', label: 'Enable Backup Reminders' },
                    { key: 'globalNotifications', label: 'Show Task Completion Notifications' },
                    { key: 'soundEffects', label: 'Audio Chime on Completion' },
                    { key: 'compactMode', label: 'Compact Density Layout' },
                    { key: 'duplicateDetection', label: 'Global Duplicate Record Detection' },
                    { key: 'confirmDelete', label: 'Confirm Before Deleting Records' },
                  ].map((item) => {
                    const checked = Boolean((general as unknown as Record<string, unknown>)[item.key] !== false);
                    return (
                      <div
                        key={item.key}
                        className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800"
                      >
                        <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                          {item.label}
                        </span>
                        <Switch
                          checked={checked}
                          label={item.label}
                          onChange={(val) => patchSection('general', { [item.key]: val })}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Global Tool Toolbar Controls */}
              <div className="tk-card p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      In-Tool Action Buttons &amp; Toolbar Switches
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Control extra Save, Copy for Excel, Export, and Filter bars across tools.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onResetFeatureToggles}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Reset Defaults
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {FEATURE_TOGGLE_ITEMS.map((item) => {
                    const checked = settings.featureToggles?.[item.key] !== false;
                    return (
                      <div
                        key={item.key}
                        className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {item.desc}
                          </div>
                        </div>
                        <Switch
                          checked={checked}
                          label={item.title}
                          onChange={(val) => onToggleFeature(item.key, val)}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* 2. TOOL MANAGEMENT CENTER */}
          {activeSection === 'tool-management' && (
            <div className="space-y-4">
              <div className="tk-card p-5 space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      All {discovery.actualCount} Discovered Tools ({enabledCount} Enabled)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Automatically reconciled from the live tool registry without modifying tool names.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={onEnableAll}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-emerald-600 cursor-pointer"
                    >
                      <CheckSquare className="w-3.5 h-3.5" />
                      Enable All ({discovery.actualCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDisableOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Disable All
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <input
                    type="search"
                    value={toolSearch}
                    onChange={(e) => setToolSearch(e.target.value)}
                    placeholder="Filter tools by name or ID..."
                    className="sm:col-span-2 px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  />
                  <select
                    aria-label="Filter by category"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value as 'All' | ToolCategory)}
                    className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  >
                    <option value="All">All Categories ({discovery.actualCount})</option>
                    <option value="Link Research">Link Research</option>
                    <option value="Website Research">Website Research</option>
                    <option value="Business Research">Business Research</option>
                    <option value="Data Management">Data Management</option>
                    <option value="Security & Auth">Security &amp; Auth</option>
                  </select>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      aria-label="Filter by status"
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value as 'all' | 'enabled' | 'disabled')}
                      className="px-2 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                    >
                      <option value="all">All</option>
                      <option value="enabled">Enabled</option>
                      <option value="disabled">Disabled</option>
                    </select>
                    <select
                      aria-label="Sort tools"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as 'order' | 'name' | 'usage' | 'recent')}
                      className="px-2 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                    >
                      <option value="order">Default</option>
                      <option value="name">A–Z</option>
                      <option value="usage">Most Used</option>
                      <option value="recent">Recent</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                {filteredTools.map((tool) => (
                  <div
                    key={tool.id}
                    className="tk-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                      <div className={tool.enabled ? '' : 'opacity-45 grayscale'}>
                        <GlowingToolBadge toolId={tool.id} accentColor={tool.accentColor} />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-[11px] text-slate-400">#{tool.orderIndex}</span>
                          <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            {tool.name}
                          </h4>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {tool.category} · {tool.usageCount} runs
                          </span>
                          {AI_MODE_TOOL_ID_SET.has(tool.id) && (
                            <span
                              className={`text-[11px] font-semibold ${
                                isAiModeEnabledForTool(settings, tool.id)
                                  ? 'text-indigo-600 dark:text-indigo-400'
                                  : 'text-slate-400'
                              }`}
                            >
                              · AI Mode {isAiModeEnabledForTool(settings, tool.id) ? 'ON' : 'OFF'}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400">{tool.shortDesc}</p>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          ID: <code className="font-mono">{tool.id}</code> · Exports: {tool.exportFormats.join(', ').toUpperCase()}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedConfigToolId(tool.id);
                          setActiveSection('tool-config');
                        }}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Configure
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResetToolConfig(tool.id)}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                        title="Reset tool settings"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                      <Switch
                        checked={tool.enabled}
                        label={`Enable ${tool.name}`}
                        onChange={(val) => onToggleTool(tool.id, val)}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 3. INDIVIDUAL TOOL CONFIGURATION */}
          {activeSection === 'tool-config' && (
            <div className="space-y-4">
              <div className="tk-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wide mb-1">
                    Select Tool to Configure ({discovery.tools.length} Discovered)
                  </label>
                  <select
                    value={selectedConfigTool.id}
                    onChange={(e) => setSelectedConfigToolId(e.target.value)}
                    className="w-full sm:max-w-md px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  >
                    {discovery.tools.map((t) => (
                      <option key={t.id} value={t.id}>
                        #{t.orderIndex} {t.name} ({t.category})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleExportSingleToolBundle(selectedConfigTool.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export Tool JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => handleResetToolConfig(selectedConfigTool.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Defaults
                  </button>
                </div>
              </div>

              {/* Tool Capability Summary */}
              <div className="tk-card p-5 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div>
                  <div className="font-bold text-slate-800 dark:text-slate-200 mb-1">Detected Inputs</div>
                  <div className="text-slate-600 dark:text-slate-400">{selectedConfigTool.inputs.join(' · ')}</div>
                </div>
                <div>
                  <div className="font-bold text-slate-800 dark:text-slate-200 mb-1">Outputs &amp; Exports</div>
                  <div className="text-slate-600 dark:text-slate-400">
                    {selectedConfigTool.outputs.join(' · ')} ({selectedConfigTool.exportFormats.join(', ').toUpperCase()})
                  </div>
                </div>
                <div>
                  <div className="font-bold text-slate-800 dark:text-slate-200 mb-1">Permissions &amp; Storage</div>
                  <div className="text-slate-600 dark:text-slate-400">
                    {selectedConfigTool.permissions.join(', ')} · Key: <code className="font-mono">{selectedConfigTool.storageIdentifier}</code>
                  </div>
                </div>
              </div>

              {/* Conditional Sections */}
              {groupedSchemaSections.map(([sectionTitle, fields]) => (
                <div
                  key={sectionTitle}
                  className="tk-card p-5 space-y-3"
                >
                  <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {sectionTitle}
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {fields.map((field) => {
                      const val = selectedConfigTool.currentConfig[field.key];
                      if (field.type === 'boolean') {
                        return (
                          <div
                            key={field.key}
                            className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800"
                          >
                            <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                              {field.label}
                            </span>
                            <Switch
                              checked={val !== false}
                              label={field.label}
                              onChange={(next) =>
                                updateToolConfigField(selectedConfigTool.id, field.key, next)
                              }
                            />
                          </div>
                        );
                      }
                      if (field.type === 'select') {
                        return (
                          <div
                            key={field.key}
                            className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-1.5"
                          >
                            <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                              {field.label}
                            </label>
                            <select
                              value={String(val ?? field.defaultValue)}
                              onChange={(e) =>
                                updateToolConfigField(selectedConfigTool.id, field.key, e.target.value)
                              }
                              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                            >
                              {(field.options || []).map((opt) => {
                                const oVal = typeof opt === 'string' ? opt : opt.value;
                                const oLbl = typeof opt === 'string' ? opt : opt.label;
                                return (
                                  <option key={oVal} value={oVal}>
                                    {oLbl}
                                  </option>
                                );
                              })}
                            </select>
                          </div>
                        );
                      }
                      if (field.type === 'multiselect') {
                        const selectedArr = Array.isArray(val)
                          ? (val as string[])
                          : (field.defaultValue as string[]);
                        return (
                          <div
                            key={field.key}
                            className="md:col-span-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2"
                          >
                            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                              {field.label}
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {(field.options || []).map((opt) => {
                                const name = typeof opt === 'string' ? opt : opt.value;
                                const active = selectedArr.includes(name);
                                return (
                                  <button
                                    key={name}
                                    type="button"
                                    onClick={() => {
                                      const next = active
                                        ? selectedArr.filter((x) => x !== name)
                                        : [...selectedArr, name];
                                      updateToolConfigField(selectedConfigTool.id, field.key, next);
                                    }}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                                      active
                                        ? 'bg-blue-600 text-white border-blue-600'
                                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                    }`}
                                  >
                                    {name}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      }
                      return (
                        <div
                          key={field.key}
                          className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-1.5"
                        >
                          <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                            {field.label}
                          </label>
                          <input
                            type="text"
                            value={String(val ?? '')}
                            placeholder={field.placeholder || ''}
                            onChange={(e) =>
                              updateToolConfigField(selectedConfigTool.id, field.key, e.target.value)
                            }
                            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 4. APPEARANCE & THEMES */}
          {activeSection === 'appearance' && (
            <div className="space-y-5">
              {/* Unified 6 Global Themes Panel */}
              <div className="tk-card p-5 space-y-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--tk-border)]">
                  <div>
                    <h3 className="text-sm font-bold flex items-center gap-2">
                      <Palette className="w-4 h-4 text-[var(--tk-accent)]" />
                      Theme Studio — 6 Unified Global Themes
                    </h3>
                    <p className="text-xs text-[var(--tk-text-muted)] mt-0.5">
                      Applies globally across Home, All Tools, individual Tool workspaces, Sidebar, Search bar &amp; Settings.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {themeSavedMsg && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-500">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {themeSavedMsg}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        applyAndSaveUiTheme(
                          selectedUiTheme,
                          `Theme "${resolveUiThemePreset(selectedUiTheme).name}" saved across all views!`
                        )
                      }
                      className="tk-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Save Theme
                    </button>
                  </div>
                </div>

                {/* Quick Light / Dark Sync Strip */}
                <div className="flex flex-wrap items-center gap-2">
                  {(['light', 'dark', 'system'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        if (mode === 'light') {
                          applyAndSaveUiTheme('light-premium', 'Switched to Light Premium theme.');
                        } else if (mode === 'dark') {
                          const target =
                            selectedUiTheme === 'light-premium' ? 'neon-blue' : selectedUiTheme;
                          applyAndSaveUiTheme(
                            target,
                            `Switched to ${resolveUiThemePreset(target).name} (Dark).`
                          );
                        } else {
                          onToggleTheme(
                            window.matchMedia?.('(prefers-color-scheme: dark)').matches
                              ? 'dark'
                              : 'light'
                          );
                          patchSection('appearance', { themeMode: 'system' }, 'Theme mode set to system.');
                        }
                      }}
                      className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                        appearance.themeMode === mode
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'tk-card-subtle text-[var(--tk-text)] hover:border-[var(--tk-accent)]'
                      }`}
                    >
                      {mode === 'light' && <Sun className="w-3.5 h-3.5" />}
                      {mode === 'dark' && <Moon className="w-3.5 h-3.5" />}
                      {mode === 'system' && <Monitor className="w-3.5 h-3.5" />}
                      {mode.charAt(0).toUpperCase() + mode.slice(1)} Mode
                    </button>
                  ))}
                </div>

                {/* 6 Theme Cards with Miniature Previews & Apply Theme Button */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {UI_THEME_PRESETS.map((preset) => {
                    const isActive = (appearance.uiTheme || 'neon-blue') === preset.id;
                    const isPicked = selectedUiTheme === preset.id;
                    return (
                      <div
                        key={preset.id}
                        className={`rounded-2xl p-3.5 border transition-all flex flex-col justify-between gap-3 ${
                          isPicked || isActive
                            ? 'border-2 border-[var(--tk-accent)] bg-[var(--tk-surface-subtle)] shadow-md'
                            : 'border-[var(--tk-border)] bg-[var(--tk-surface)] hover:border-[var(--tk-border-glow)]'
                        }`}
                      >
                        {/* Live Miniature Dashboard Thumbnail */}
                        <div
                          className="h-24 w-full rounded-xl p-2 grid grid-cols-[30px_1fr] gap-2 border border-white/15 overflow-hidden relative"
                          style={{ background: preset.thumbBg }}
                        >
                          <div
                            className="rounded-lg p-1 flex flex-col gap-1.5"
                            style={{ background: preset.thumbSidebar }}
                          >
                            <div
                              className="h-2 w-full rounded-sm"
                              style={{ background: preset.accent }}
                            />
                            <div
                              className="h-1.5 w-full rounded-sm opacity-45"
                              style={{ background: preset.thumbBorder }}
                            />
                            <div
                              className="h-1.5 w-full rounded-sm opacity-35"
                              style={{ background: preset.thumbBorder }}
                            />
                          </div>
                          <div className="flex flex-col gap-1.5 min-w-0">
                            <div className="flex items-center justify-between gap-1">
                              <div
                                className="h-3 flex-1 rounded-full opacity-75"
                                style={{
                                  background: preset.thumbCard,
                                  border: `1px solid ${preset.thumbBorder}`,
                                }}
                              />
                              <span
                                className="text-[9px] font-bold px-1.5 py-0.5 rounded"
                                style={{
                                  background: preset.previewGradient,
                                  color: preset.mode === 'light' ? '#0f172a' : '#ffffff',
                                }}
                              >
                                {preset.badge}
                              </span>
                            </div>
                            <div
                              className="h-4 w-full rounded-md"
                              style={{ background: preset.previewGradient }}
                            />
                            <div className="grid grid-cols-3 gap-1 flex-1">
                              {[0, 1, 2].map((idx) => (
                                <div
                                  key={idx}
                                  className="rounded-md"
                                  style={{
                                    background: preset.thumbCard,
                                    border: `1px solid ${preset.thumbBorder}55`,
                                  }}
                                />
                              ))}
                            </div>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold truncate">{preset.name}</span>
                            {isActive && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 shrink-0">
                                Active
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[var(--tk-text-muted)] leading-snug line-clamp-2">
                            {preset.subtitle}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              applyAndSaveUiTheme(
                                preset.id,
                                `Applied ${preset.name} theme across all screens.`
                              )
                            }
                            className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                              isActive
                                ? 'bg-emerald-600 text-white'
                                : 'tk-btn-primary'
                            }`}
                          >
                            {isActive ? 'Applied' : 'Apply Theme'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Explicit Save Theme Footer Bar */}
                <div className="pt-3 border-t border-[var(--tk-border)] flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-[var(--tk-text-muted)]">
                    Current Active Theme:{' '}
                    <strong className="text-[var(--tk-text)]">
                      {resolveUiThemePreset(appearance.uiTheme).name}
                    </strong>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      applyAndSaveUiTheme(
                        selectedUiTheme,
                        `Saved ${resolveUiThemePreset(selectedUiTheme).name} theme persistently.`
                      )
                    }
                    className="tk-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save Theme
                  </button>
                </div>
              </div>

              {/* Recent Activity Card Themes (6 Separate Designs) */}
              <div className="tk-card p-5 space-y-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold flex items-center gap-2">
                      <Activity className="w-4 h-4 text-[var(--tk-accent)]" />
                      Recent Activity Card Themes (6 Separate Designs)
                    </h3>
                    <p className="text-xs text-[var(--tk-text-muted)]">
                      Customize the Home Recent Activity widget independently from your global theme, or sync automatically.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {activityThemeSavedMsg && (
                      <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
                        {activityThemeSavedMsg}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        applyAndSaveActivityTheme(
                          'auto',
                          'Recent Activity card now syncs automatically with Global Theme.'
                        )
                      }
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-all border ${
                        (appearance.recentActivityTheme || 'auto') === 'auto'
                          ? 'bg-emerald-600 text-white border-emerald-500'
                          : 'border-[var(--tk-border)] bg-[var(--tk-subtle)] text-[var(--tk-text)] hover:border-[var(--tk-accent)]'
                      }`}
                    >
                      {(appearance.recentActivityTheme || 'auto') === 'auto'
                        ? 'Synced with Global Theme'
                        : 'Sync with Global Theme'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {RECENT_ACTIVITY_THEMES.map((preset) => {
                    const currentConfigured = appearance.recentActivityTheme || 'auto';
                    const isExplicitActive = currentConfigured === preset.id;
                    const isEffective =
                      resolveRecentActivityTheme(currentConfigured, appearance.uiTheme).id === preset.id;
                    const isSplit =
                      preset.layout === 'split-clock' ||
                      preset.layout === 'split-bell' ||
                      preset.layout === 'split-checklist' ||
                      preset.layout === 'split-wave';

                    return (
                      <div
                        key={preset.id}
                        className={`rounded-2xl p-3 border transition-all flex flex-col justify-between gap-2.5 ${
                          isExplicitActive
                            ? 'border-[var(--tk-accent)] ring-2 ring-[var(--tk-accent)]/25 bg-[var(--tk-subtle)]'
                            : 'border-[var(--tk-border)] bg-[var(--tk-surface)] hover:border-[var(--tk-accent)]/60'
                        }`}
                      >
                        {/* Miniature Recent Activity Visual Preview */}
                        <div
                          className="h-24 w-full rounded-xl p-2 flex flex-col justify-between relative overflow-hidden border"
                          style={{
                            background: preset.cardBg,
                            borderColor: preset.borderColor,
                          }}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1.5">
                              <span
                                className="w-3.5 h-3.5 rounded-full inline-block"
                                style={{ background: preset.buttonBg }}
                              />
                              <span
                                className={`text-[9px] font-extrabold ${
                                  preset.isLight ? 'text-slate-900' : 'text-white'
                                }`}
                              >
                                Recent Activity
                              </span>
                            </div>
                            <span
                              className="px-1.5 py-0.5 rounded text-[7.5px] font-bold"
                              style={{ background: preset.buttonBg, color: preset.buttonText }}
                            >
                              View All
                            </span>
                          </div>

                          <div
                            className={`flex-1 mt-1.5 flex gap-2 items-center ${
                              isSplit ? 'justify-between' : 'justify-start'
                            }`}
                          >
                            {isSplit && (
                              <div
                                className="w-10 h-11 rounded-lg border flex items-center justify-center shrink-0 text-[8px] font-bold"
                                style={{
                                  background: preset.isLight
                                    ? 'rgba(59,130,246,0.14)'
                                    : 'rgba(255,255,255,0.08)',
                                  borderColor: preset.borderColor,
                                  color: preset.accentHex,
                                }}
                              >
                                {preset.layout === 'split-clock'
                                  ? 'CLK'
                                  : preset.layout === 'split-bell'
                                    ? 'BELL'
                                    : preset.layout === 'split-checklist'
                                      ? 'CHK'
                                      : 'WAVE'}
                              </div>
                            )}
                            <div className="flex-1 space-y-1">
                              {[0, 1, 2].map((idx) => (
                                <div key={idx} className="flex items-center gap-1.5">
                                  <span
                                    className="w-1.5 h-1.5 rounded-full shrink-0"
                                    style={{ backgroundColor: preset.dotColor }}
                                  />
                                  <div
                                    className="h-2.5 flex-1 rounded border"
                                    style={{
                                      background: preset.rowBg,
                                      borderColor: preset.isLight
                                        ? 'rgba(147,197,253,0.7)'
                                        : 'rgba(255,255,255,0.14)',
                                    }}
                                  />
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-xs font-extrabold">
                              {preset.badge}: {preset.name}
                            </span>
                            {isExplicitActive ? (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-500">
                                Locked
                              </span>
                            ) : isEffective ? (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-500/15 text-blue-500">
                                Synced
                              </span>
                            ) : null}
                          </div>
                          <p className="text-[11px] text-[var(--tk-text-muted)] leading-snug line-clamp-2">
                            {preset.subtitle}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            applyAndSaveActivityTheme(
                              preset.id,
                              `Recent Activity card set to ${preset.name}.`
                            )
                          }
                          className={`w-full py-1.5 px-3 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                            isExplicitActive
                              ? 'bg-emerald-600 text-white'
                              : 'tk-btn-primary'
                          }`}
                        >
                          {isExplicitActive ? 'Applied' : 'Apply Activity Theme'}
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div className="pt-3 border-t border-[var(--tk-border)] flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-[var(--tk-text-muted)]">
                    Recent Activity Theme:{' '}
                    <strong className="text-[var(--tk-text)]">
                      {(appearance.recentActivityTheme || 'auto') === 'auto'
                        ? `Auto-Synced (${resolveRecentActivityTheme('auto', appearance.uiTheme).name})`
                        : resolveRecentActivityTheme(appearance.recentActivityTheme, appearance.uiTheme).name}
                    </strong>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      applyAndSaveActivityTheme(
                        selectedActivityTheme,
                        `Saved Recent Activity theme (${
                          selectedActivityTheme === 'auto'
                            ? 'Sync with Global Theme'
                            : resolveRecentActivityTheme(selectedActivityTheme, appearance.uiTheme).name
                        }).`
                      )
                    }
                    className="tk-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save Activity Theme
                  </button>
                </div>
              </div>

              {/* Custom Banner Studio */}
              <div className="tk-card p-5 space-y-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold flex items-center gap-2">
                      <ImageIcon className="w-4 h-4 text-[var(--tk-accent)]" />
                      Custom Hero Banner
                    </h3>
                    <p className="text-xs text-[var(--tk-text-muted)]">
                      Upload a custom banner image or paste an image URL to display your own slim banner on Home.
                    </p>
                  </div>
                  <Switch
                    checked={bannerDraft.enabled}
                    label="Enable Custom Banner"
                    onChange={(checked) => {
                      const next = { ...bannerDraft, enabled: checked };
                      setBannerDraft(next);
                      patchSection(
                        'appearance',
                        { customBanner: next },
                        checked ? 'Custom Banner turned ON.' : 'Custom Banner turned OFF.'
                      );
                    }}
                  />
                </div>

                {/* Live Slim Banner Preview */}
                <div
                  className="relative overflow-hidden rounded-2xl border border-[var(--tk-border)] px-5 py-4 min-h-[116px] flex items-center justify-between gap-4"
                  style={{
                    background:
                      resolveUiThemePreset(appearance.uiTheme).previewGradient,
                  }}
                >
                  {(bannerDraft.imageDataUrl ||
                    (bannerDraft.imageUrl &&
                      !(appearance.offlineAssetsOnly !== false && isRemoteImageUrl(bannerDraft.imageUrl)))) && (
                    <img
                      src={bannerDraft.imageDataUrl || bannerDraft.imageUrl}
                      alt="Custom Banner Preview"
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-r from-slate-950/85 via-slate-950/60 to-slate-950/25" />
                  <div className="relative z-10 space-y-1 max-w-xl text-white">
                    <div className="text-[11px] font-semibold text-cyan-300">
                      {bannerDraft.tagline || 'Custom Workspace Banner'}
                    </div>
                    <div className="text-lg sm:text-xl font-extrabold leading-tight">
                      {bannerDraft.headline || 'Welcome to Your Advance Toolkit'}
                    </div>
                    <p className="text-xs text-slate-200/90 line-clamp-2">
                      {bannerDraft.description}
                    </p>
                  </div>
                  <span className="relative z-10 text-[10px] font-bold px-2.5 py-1 rounded-lg bg-white/15 text-white border border-white/25 shrink-0">
                    {bannerDraft.enabled ? 'Active on Home' : 'Preview Only'}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold">Upload Banner Image</label>
                    <div className="flex items-center gap-2">
                      <input
                        ref={bannerFileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleUploadCustomBannerFile(file);
                          e.target.value = '';
                        }}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={bannerUploading}
                        onClick={() => bannerFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-[var(--tk-border)] bg-[var(--tk-surface-subtle)] hover:border-[var(--tk-accent)] cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        {bannerUploading ? 'Processing...' : 'Choose Image File'}
                      </button>
                      {bannerDraft.imageDataUrl && (
                        <button
                          type="button"
                          onClick={() => setBannerDraft((p) => ({ ...p, imageDataUrl: '' }))}
                          className="px-3 py-2 rounded-xl text-xs font-semibold text-rose-500 border border-rose-500/30 hover:bg-rose-500/10 cursor-pointer"
                        >
                          Remove File
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold">Or Banner Image URL</label>
                    <input
                      type="url"
                      value={bannerDraft.imageUrl}
                      onChange={(e) => setBannerDraft((p) => ({ ...p, imageUrl: e.target.value }))}
                      placeholder="https://example.com/banner.jpg"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-[var(--tk-border)] bg-[var(--tk-bg)]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold">Banner Headline</label>
                    <input
                      type="text"
                      value={bannerDraft.headline}
                      onChange={(e) => setBannerDraft((p) => ({ ...p, headline: e.target.value }))}
                      placeholder="Welcome to Your Advance Toolkit"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-[var(--tk-border)] bg-[var(--tk-bg)]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold">Small Kicker Tagline</label>
                    <input
                      type="text"
                      value={bannerDraft.tagline}
                      onChange={(e) => setBannerDraft((p) => ({ ...p, tagline: e.target.value }))}
                      placeholder="Custom Workspace Banner"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-[var(--tk-border)] bg-[var(--tk-bg)]"
                    />
                  </div>

                  <div className="md:col-span-2 space-y-1.5">
                    <label className="block text-xs font-bold">Short Description</label>
                    <input
                      type="text"
                      value={bannerDraft.description}
                      onChange={(e) => setBannerDraft((p) => ({ ...p, description: e.target.value }))}
                      placeholder="One or two lines describing your research workflow..."
                      className="w-full px-3 py-2 text-xs rounded-xl border border-[var(--tk-border)] bg-[var(--tk-bg)]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[var(--tk-border)]">
                  <button
                    type="button"
                    onClick={handleResetCustomBanner}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-[var(--tk-border)] hover:bg-[var(--tk-surface-subtle)] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset to Default Banners
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveCustomBanner}
                    className="tk-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save Custom Banner
                  </button>
                </div>
              </div>

              {/* Typography, Radius & Layout Controls */}
              <div className="tk-card p-5 space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wide text-[var(--tk-text-muted)]">
                  Typography, Radius &amp; Motion Controls
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="tk-card-subtle p-3.5 space-y-2">
                    <label className="block text-xs font-bold">Accent Color</label>
                    <div className="flex items-center gap-2">
                      {['#2563EB', '#0EA5E9', '#059669', '#7C3AED', '#DC2626', '#D97706'].map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => patchSection('appearance', { accentColor: hex })}
                          aria-label={`Select color ${hex}`}
                          className={`w-7 h-7 rounded-lg cursor-pointer border-2 ${
                            appearance.accentColor === hex ? 'border-slate-900 dark:border-white scale-110' : 'border-transparent'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="tk-card-subtle p-3.5 space-y-2">
                    <label className="block text-xs font-bold">Font Size &amp; Border Radius ({appearance.borderRadius}px)</label>
                    <div className="flex items-center gap-3">
                      <select
                        value={appearance.fontSize}
                        onChange={(e) => patchSection('appearance', { fontSize: e.target.value })}
                        className="px-3 py-1.5 text-xs rounded-lg border border-[var(--tk-border)] bg-[var(--tk-surface)]"
                      >
                        <option value="sm">Compact Text</option>
                        <option value="md">Standard Text</option>
                        <option value="lg">Large Accessible</option>
                      </select>
                      <input
                        type="range"
                        min={4}
                        max={20}
                        value={appearance.borderRadius}
                        onChange={(e) => patchSection('appearance', { borderRadius: Number(e.target.value) })}
                        className="flex-1"
                      />
                    </div>
                  </div>

                  <div className="tk-card-subtle flex items-center justify-between p-3.5">
                    <span className="text-xs font-semibold">Smooth Animations &amp; Transitions</span>
                    <Switch
                      checked={appearance.animationsEnabled !== false}
                      label="Animations Enabled"
                      onChange={(val) => patchSection('appearance', { animationsEnabled: val })}
                    />
                  </div>

                  <div className="tk-card-subtle flex items-center justify-between p-3.5">
                    <span className="text-xs font-semibold">Compact Dashboard Spacing</span>
                    <Switch
                      checked={Boolean(appearance.compactMode)}
                      label="Compact Spacing"
                      onChange={(val) => patchSection('appearance', { compactMode: val })}
                    />
                  </div>

                  {/* Glow Intensity */}
                  <div className="tk-card-subtle p-3.5 space-y-2">
                    <label className="block text-xs font-bold">Glow Intensity</label>
                    <div className="grid grid-cols-4 gap-1.5">
                      {(['off', 'subtle', 'balanced', 'vivid'] as const).map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() =>
                            patchSection('appearance', { glowIntensity: lvl }, `Glow intensity set to ${lvl}.`)
                          }
                          className={`py-1.5 rounded-lg text-[11px] font-bold capitalize border cursor-pointer transition-colors ${
                            (appearance.glowIntensity || 'balanced') === lvl
                              ? 'bg-blue-600 text-white border-blue-500'
                              : 'border-[var(--tk-border)] bg-[var(--tk-surface)] text-[var(--tk-text)] hover:border-[var(--tk-accent)]'
                          }`}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Background Style (100% Local Bundled SVGs) */}
                  <div className="tk-card-subtle p-3.5 space-y-2">
                    <label className="block text-xs font-bold">Background Style (Local Bundled)</label>
                    <div className="grid grid-cols-4 gap-1.5">
                      {(['gradient', 'cosmic', 'grid', 'solid'] as const).map((bg) => (
                        <button
                          key={bg}
                          type="button"
                          onClick={() =>
                            patchSection('appearance', { backgroundStyle: bg }, `Background style set to ${bg}.`)
                          }
                          className={`py-1.5 rounded-lg text-[11px] font-bold capitalize border cursor-pointer transition-colors ${
                            (appearance.backgroundStyle || 'gradient') === bg
                              ? 'bg-blue-600 text-white border-blue-500'
                              : 'border-[var(--tk-border)] bg-[var(--tk-surface)] text-[var(--tk-text)] hover:border-[var(--tk-accent)]'
                          }`}
                        >
                          {bg}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Offline-Only Theme Assets Switch */}
                  <div className="tk-card-subtle flex items-center justify-between gap-3 p-3.5 md:col-span-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold">Offline-First Theme Assets (Save Mobile Data)</div>
                      <div className="text-[11px] text-[var(--tk-text-muted)]">
                        Serve all themes, icons &amp; patterns locally (v{THEME_ASSET_VERSION}) with zero background downloads. Uploaded banners use IndexedDB.
                      </div>
                    </div>
                    <Switch
                      checked={appearance.offlineAssetsOnly !== false}
                      label="Offline-Only Theme Assets"
                      onChange={(val) =>
                        patchSection(
                          'appearance',
                          { offlineAssetsOnly: val },
                          val
                            ? 'Offline-only theme mode ON (zero remote theme downloads).'
                            : 'Remote custom banner URLs allowed.'
                        )
                      }
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-[var(--tk-border)] flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void loadBannerImageFromIndexedDB().then((img) => {
                        if (img) {
                          setBannerDraft((p) => ({ ...p, imageDataUrl: img, hasLocalImage: true }));
                          onNotify('Loaded cached banner image from IndexedDB.');
                        } else {
                          onNotify('No cached custom banner image found.');
                        }
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold border border-[var(--tk-border)] hover:border-[var(--tk-accent)] cursor-pointer"
                  >
                    <Database className="w-3.5 h-3.5" />
                    Load Cached Banner
                  </button>
                  <button
                    type="button"
                    onClick={handleRestoreDefaultTheme}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border border-rose-500/40 text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restore Default Theme
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 5. MANUAL AUTOMATION, WORKFLOW & SIMPLE USER MANUAL */}
          {activeSection === 'automation' && (
            <div className="space-y-5">
              <SimpleToolManual compact isLightTheme={isLightTheme} lang={settings.general?.language === 'bn' ? 'bn' : 'en'} />
              <div className="tk-card p-5 space-y-5">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Automation Pipelines &amp; Workflow Presets
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Configure post-extraction cleanup rules and one-click optimization presets.
                  </p>
                </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {[
                  { key: 'autoSaveResults', label: 'Auto-Save Tool Outputs to Workspace' },
                  { key: 'autoRemoveDuplicates', label: 'Auto-Deduplicate Extracted URLs & Leads' },
                  { key: 'autoCleanUrls', label: 'Auto-Strip Tracking Parameters (utm_*, fbclid)' },
                  { key: 'autoFormatExports', label: 'Auto-Format Spreadsheet Exports' },
                  { key: 'autoDetectInvalidRecords', label: 'Flag Incomplete / Invalid Rows Automatically' },
                ].map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800"
                  >
                    <span className="text-xs font-semibold">{item.label}</span>
                    <Switch
                      checked={Boolean((automation as unknown as Record<string, unknown>)[item.key] !== false)}
                      label={item.label}
                      onChange={(val) => patchSection('automation', { [item.key]: val })}
                    />
                  </div>
                ))}
              </div>
              <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="text-xs font-bold">Saved Automation Presets</div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {automation.workflowPresets.map((preset) => (
                    <div
                      key={preset.id}
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 flex items-start justify-between gap-3"
                    >
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-slate-100">{preset.name}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">{preset.description}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (preset.id === 'preset_b2b_clean') {
                            patchSection(
                              'automation',
                              { autoCleanUrls: true, autoRemoveDuplicates: true, autoFormatExports: true },
                              `Applied preset: ${preset.name}`
                            );
                          } else {
                            patchSection(
                              'performance',
                              { batchSize: 20, concurrentTasks: 2, batterySaverMode: true },
                              `Applied preset: ${preset.name}`
                            );
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 cursor-pointer shrink-0"
                      >
                        Apply
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            </div>
          )}

          {/* DEDICATED ALL TOOLS USER MANUAL */}
          {activeSection === 'user-manual' && (
            <SimpleToolManual isLightTheme={isLightTheme} lang={settings.general?.language === 'bn' ? 'bn' : 'en'} />
          )}

          {/* 6. DATA MANAGEMENT */}
          {activeSection === 'data-management' && (
            <div className="space-y-4">
              <div className="tk-card p-5 space-y-4">
                <h3 className="text-sm font-bold">Backup, Restore &amp; Storage Footprint</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                    <div className="text-slate-500">Workspace Records (IndexedDB)</div>
                    <div className="text-lg font-extrabold font-mono">{recordsCount}</div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                    <div className="text-slate-500">Settings LocalStorage Footprint</div>
                    <div className="text-lg font-extrabold font-mono">
                      {(storageStats.totalBytes / 1024).toFixed(1)} KB ({storageStats.keyCount} keys)
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                    <div className="text-slate-500">Activity Log Entries</div>
                    <div className="text-lg font-extrabold font-mono">{logs.length}</div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleExportFullBundle}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export Full Settings JSON (No Secrets)
                  </button>
                  <button
                    type="button"
                    onClick={() => importInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Import Settings JSON
                  </button>
                  <input
                    ref={importInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleImportSettingsFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => setConfirmResetAllOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-rose-600 border border-rose-200 dark:border-rose-800 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset All Settings
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearRecordsOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-rose-600 border border-rose-200 dark:border-rose-800 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear All Workspace Records
                  </button>
                </div>

                {backupHistory.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <div className="text-xs font-bold">Recent Export History</div>
                    <div className="space-y-1.5">
                      {backupHistory.slice(0, 5).map((b) => (
                        <div key={b.id} className="text-xs flex items-center justify-between text-slate-600 dark:text-slate-400">
                          <span>{b.type} — {b.scope}</span>
                          <span className="font-mono text-[11px]">{new Date(b.timestamp).toLocaleString()}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 7. EXPORT & FORMATTING */}
          {activeSection === 'export-formatting' && (
            <div
              className="rounded-2xl border p-5 space-y-4"
              style={{
                background: isLightTheme
                  ? 'rgba(255,255,255,0.92)'
                  : 'linear-gradient(155deg, rgba(6,78,59,0.34) 0%, rgba(10,18,48,0.88) 65%)',
                borderColor: isLightTheme ? 'rgba(13,148,136,0.4)' : 'rgba(45,212,191,0.75)',
                boxShadow: isLightTheme ? 'none' : '0 0 24px rgba(20,184,166,0.28)',
              }}
            >
              <div className="flex items-center gap-3 pb-3 border-b border-white/10">
                <div
                  className="w-11 h-11 rounded-xl flex items-center justify-center text-white shrink-0"
                  style={{
                    background: 'linear-gradient(135deg, #2dd4bf, #059669)',
                    border: '1px solid rgba(255,255,255,0.45)',
                    boxShadow: '0 0 16px rgba(45,212,191,0.5)',
                  }}
                >
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className={`text-base font-extrabold ${isLightTheme ? 'text-slate-900' : 'text-white'}`}>
                    Export Formats &amp; Column Rules
                  </h3>
                  <p className={`text-xs ${isLightTheme ? 'text-slate-600' : 'text-teal-100/80'}`}>
                    Customize default spreadsheet formats, timestamps, headers &amp; clean-export switches.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div
                  className="p-4 rounded-2xl border space-y-2"
                  style={{
                    background: isLightTheme ? '#f8fafc' : 'rgba(6,24,42,0.78)',
                    borderColor: isLightTheme ? '#cbd5e1' : 'rgba(45,212,191,0.42)',
                    boxShadow: isLightTheme ? 'none' : '0 0 12px rgba(20,184,166,0.14)',
                  }}
                >
                  <label className={`block text-xs font-extrabold ${isLightTheme ? 'text-slate-900' : 'text-teal-200'}`}>
                    Default Output Format
                  </label>
                  <select
                    value={exportFmt.defaultFormat}
                    onChange={(e) => patchSection('exportFormatting', { defaultFormat: e.target.value })}
                    className={`w-full px-3 py-2.5 text-xs font-semibold rounded-xl border focus:outline-none focus:ring-2 focus:ring-teal-400 ${
                      isLightTheme
                        ? 'bg-white border-teal-300 text-slate-900'
                        : 'bg-slate-950/80 border-teal-400/45 text-white'
                    }`}
                  >
                    <option value="xlsx">Excel Workbook (.xlsx)</option>
                    <option value="csv">RFC-4180 CSV (.csv)</option>
                    <option value="json">Structured JSON (.json)</option>
                    <option value="txt">Plain Text (.txt)</option>
                  </select>
                </div>
                <div
                  className="p-4 rounded-2xl border space-y-2"
                  style={{
                    background: isLightTheme ? '#f8fafc' : 'rgba(6,24,42,0.78)',
                    borderColor: isLightTheme ? '#cbd5e1' : 'rgba(45,212,191,0.42)',
                    boxShadow: isLightTheme ? 'none' : '0 0 12px rgba(20,184,166,0.14)',
                  }}
                >
                  <label className={`block text-xs font-extrabold ${isLightTheme ? 'text-slate-900' : 'text-teal-200'}`}>
                    Timestamp Format
                  </label>
                  <select
                    value={exportFmt.dateFormat}
                    onChange={(e) => patchSection('exportFormatting', { dateFormat: e.target.value })}
                    className={`w-full px-3 py-2.5 text-xs font-semibold rounded-xl border focus:outline-none focus:ring-2 focus:ring-teal-400 ${
                      isLightTheme
                        ? 'bg-white border-teal-300 text-slate-900'
                        : 'bg-slate-950/80 border-teal-400/45 text-white'
                    }`}
                  >
                    <option value="iso">ISO-8601 (YYYY-MM-DDTHH:mm:ssZ)</option>
                    <option value="us">US Locale (MM/DD/YYYY)</option>
                    <option value="eu">EU / BD Locale (DD/MM/YYYY)</option>
                  </select>
                </div>

                {[
                  { key: 'preserveHeaders', label: 'Preserve Original Table Headers' },
                  { key: 'autoColumnWidth', label: 'Auto-Fit Column Widths in XLSX' },
                  { key: 'removeEmptyRows', label: 'Strip Empty Rows Before Export' },
                  { key: 'removeDuplicatesOnExport', label: 'Deduplicate Records on Export' },
                  { key: 'includeSourceUrl', label: 'Include Source URL Column' },
                  { key: 'preserveOriginalData', label: 'Preserve Leading Zeros & Raw Text' },
                ].map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-3 p-4 rounded-2xl border transition-all hover:scale-[1.01]"
                    style={{
                      background: isLightTheme ? '#f8fafc' : 'rgba(6,24,42,0.78)',
                      borderColor: isLightTheme ? '#cbd5e1' : 'rgba(45,212,191,0.38)',
                      boxShadow: isLightTheme ? 'none' : '0 0 12px rgba(20,184,166,0.12)',
                    }}
                  >
                    <span className={`text-xs font-bold ${isLightTheme ? 'text-slate-900' : 'text-white'}`}>
                      {item.label}
                    </span>
                    <Switch
                      checked={Boolean((exportFmt as unknown as Record<string, unknown>)[item.key] !== false)}
                      label={item.label}
                      onChange={(val) => patchSection('exportFormatting', { [item.key]: val })}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 8. PRIVACY & SECURITY */}
          {activeSection === 'privacy-security' && (
            <div className="tk-card p-5 space-y-4">
              <h3 className="text-sm font-bold">Privacy, Network Guard &amp; Security Controls</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {[
                  { key: 'localOnlyMode', label: 'Strict Local-Only Mode (Blocks Outbound Fetches)' },
                  { key: 'externalRequestsAllowed', label: 'Allow Public HTTP/HTTPS Research Requests' },
                  { key: 'maskSensitiveFields', label: 'Mask Private Tokens & Credentials in UI' },
                  { key: 'requireExportConfirmation', label: 'Require Confirmation Before Large Exports' },
                  { key: 'confirmDelete', label: 'Require Two-Click Confirm Before Deletes' },
                  { key: 'clearHistoryOnExit', label: 'Clear Session Activity Prompt on Exit' },
                ].map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800"
                  >
                    <span className="text-xs font-semibold">{item.label}</span>
                    <Switch
                      checked={Boolean((privacy as unknown as Record<string, unknown>)[item.key])}
                      label={item.label}
                      onChange={(val) => patchSection('privacySecurity', { [item.key]: val })}
                    />
                  </div>
                ))}
              </div>
              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 text-xs text-emerald-900 dark:text-emerald-200">
                Zero external analytics or telemetry scripts are present. All API keys stored in Integrations live exclusively in isolated local storage and are stripped automatically from JSON exports.
              </div>
            </div>
          )}

          {/* 9. PERFORMANCE SETTINGS */}
          {activeSection === 'performance' && (
            <div
              className="rounded-2xl border p-5 space-y-4"
              style={{
                background: isLightTheme
                  ? 'rgba(255,255,255,0.92)'
                  : 'linear-gradient(155deg, rgba(12,74,110,0.4) 0%, rgba(10,18,48,0.88) 65%)',
                borderColor: isLightTheme ? 'rgba(14,165,233,0.4)' : 'rgba(56,189,248,0.75)',
                boxShadow: isLightTheme ? 'none' : '0 0 24px rgba(14,165,233,0.28)',
              }}
            >
              <div className="flex items-center gap-3 pb-3 border-b border-white/10">
                <div
                  className="w-11 h-11 rounded-xl flex items-center justify-center text-white shrink-0"
                  style={{
                    background: 'linear-gradient(135deg, #22d3ee, #0284c7)',
                    border: '1px solid rgba(255,255,255,0.45)',
                    boxShadow: '0 0 16px rgba(34,211,238,0.5)',
                  }}
                >
                  <Cpu className="w-5 h-5" />
                </div>
                <div>
                  <h3 className={`text-base font-extrabold ${isLightTheme ? 'text-slate-900' : 'text-white'}`}>
                    Concurrency, Batching &amp; Mobile Battery Saver
                  </h3>
                  <p className={`text-xs ${isLightTheme ? 'text-slate-600' : 'text-cyan-100/80'}`}>
                    Tune speed, batch sizes, memory throttling, and caching across desktop &amp; mobile browsers.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                <div
                  className="p-4 rounded-2xl border space-y-2"
                  style={{
                    background: isLightTheme ? '#f8fafc' : 'rgba(8,22,52,0.78)',
                    borderColor: isLightTheme ? '#cbd5e1' : 'rgba(56,189,248,0.42)',
                    boxShadow: isLightTheme ? 'none' : '0 0 12px rgba(14,165,233,0.14)',
                  }}
                >
                  <label className={`block text-xs font-extrabold ${isLightTheme ? 'text-slate-900' : 'text-cyan-200'}`}>
                    Batch Processing Size
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={500}
                    value={perf.batchSize}
                    onChange={(e) => patchSection('performance', { batchSize: Math.max(5, Number(e.target.value) || 25) })}
                    className={`w-full px-3 py-2.5 text-xs font-mono font-bold rounded-xl border focus:outline-none focus:ring-2 focus:ring-cyan-400 ${
                      isLightTheme ? 'bg-white border-sky-300 text-slate-900' : 'bg-slate-950/80 border-cyan-400/45 text-white'
                    }`}
                  />
                </div>
                <div
                  className="p-4 rounded-2xl border space-y-2"
                  style={{
                    background: isLightTheme ? '#f8fafc' : 'rgba(8,22,52,0.78)',
                    borderColor: isLightTheme ? '#cbd5e1' : 'rgba(56,189,248,0.42)',
                    boxShadow: isLightTheme ? 'none' : '0 0 12px rgba(14,165,233,0.14)',
                  }}
                >
                  <label className={`block text-xs font-extrabold ${isLightTheme ? 'text-slate-900' : 'text-cyan-200'}`}>
                    Max Concurrent Tasks
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={perf.concurrentTasks}
                    onChange={(e) => patchSection('performance', { concurrentTasks: Math.max(1, Math.min(12, Number(e.target.value) || 2)) })}
                    className={`w-full px-3 py-2.5 text-xs font-mono font-bold rounded-xl border focus:outline-none focus:ring-2 focus:ring-cyan-400 ${
                      isLightTheme ? 'bg-white border-sky-300 text-slate-900' : 'bg-slate-950/80 border-cyan-400/45 text-white'
                    }`}
                  />
                </div>
                <div
                  className="p-4 rounded-2xl border space-y-2"
                  style={{
                    background: isLightTheme ? '#f8fafc' : 'rgba(8,22,52,0.78)',
                    borderColor: isLightTheme ? '#cbd5e1' : 'rgba(56,189,248,0.42)',
                    boxShadow: isLightTheme ? 'none' : '0 0 12px rgba(14,165,233,0.14)',
                  }}
                >
                  <label className={`block text-xs font-extrabold ${isLightTheme ? 'text-slate-900' : 'text-cyan-200'}`}>
                    Excel Chunk Size (Rows)
                  </label>
                  <input
                    type="number"
                    min={100}
                    max={25000}
                    value={perf.largeFileChunkSize}
                    onChange={(e) => patchSection('performance', { largeFileChunkSize: Math.max(100, Number(e.target.value) || 1000) })}
                    className={`w-full px-3 py-2.5 text-xs font-mono font-bold rounded-xl border focus:outline-none focus:ring-2 focus:ring-cyan-400 ${
                      isLightTheme ? 'bg-white border-sky-300 text-slate-900' : 'bg-slate-950/80 border-cyan-400/45 text-white'
                    }`}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {[
                  {
                    key: 'dataSavingMode',
                    label: 'Data Saving Mode (0 KB Cached Opens · Skip Auto Updates)',
                  },
                  { key: 'memorySaverMode', label: 'Memory Saver Mode (Throttle Large Datasets)' },
                  { key: 'batterySaverMode', label: 'Android / Mobile Battery Saver Concurrency' },
                  { key: 'cacheEnabled', label: 'Enable Temporary Domain & DNS Cache' },
                  { key: 'completionNotifications', label: 'Show Background Completion Alerts' },
                ].map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-3 p-4 rounded-2xl border transition-all hover:scale-[1.01]"
                    style={{
                      background: isLightTheme ? '#f8fafc' : 'rgba(8,22,52,0.78)',
                      borderColor: isLightTheme ? '#cbd5e1' : 'rgba(56,189,248,0.38)',
                      boxShadow: isLightTheme ? 'none' : '0 0 12px rgba(14,165,233,0.12)',
                    }}
                  >
                    <span className={`text-xs font-bold ${isLightTheme ? 'text-slate-900' : 'text-white'}`}>
                      {item.label}
                    </span>
                    <Switch
                      checked={Boolean((perf as unknown as Record<string, unknown>)[item.key])}
                      label={item.label}
                      onChange={(val) => {
                        if (item.key === 'dataSavingMode') {
                          const baseDs = settings.dataSaver || createDefaultSettings().dataSaver!;
                          syncDataSaverToSw(val);
                          onUpdateSettings(
                            {
                              ...settings,
                              performance: { ...perf, dataSavingMode: val },
                              dataSaver: { ...baseDs, enabled: val },
                            },
                            val
                              ? 'Data Saving Mode ON — app shell & cached tools reuse local storage with minimal MB usage.'
                              : 'Data Saving Mode OFF — conditional ETag update checks enabled.'
                          );
                          return;
                        }
                        patchSection('performance', { [item.key]: val });
                      }}
                    />
                  </div>
                ))}
              </div>

              <div
                className="p-4 rounded-2xl border space-y-3"
                style={{
                  background: isLightTheme ? '#f0f9ff' : 'rgba(6,18,46,0.84)',
                  borderColor: isLightTheme ? '#7dd3fc' : 'rgba(34,211,238,0.45)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className={`text-xs font-extrabold ${isLightTheme ? 'text-slate-900' : 'text-cyan-200'}`}>
                      Offline App Shell &amp; Smart Cache (v3)
                    </div>
                    <p className={`text-[11px] mt-0.5 ${isLightTheme ? 'text-slate-600' : 'text-slate-300'}`}>
                      Themes, icons, logos, and visited tool modules are cached locally. User data is never deleted when updating caches.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={async () => {
                        const s = await getCacheStorageStats();
                        setCacheStats(s);
                        onNotify(`Cache inspected: ${s.totalEntries} item(s), ~${s.estimatedKb} KB used.`);
                      }}
                      className="px-3 py-1.5 rounded-lg text-[11px] font-bold border border-cyan-400/50 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25 cursor-pointer"
                    >
                      Refresh Stats
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const removed = await pruneObsoleteCaches();
                        const s = await getCacheStorageStats();
                        setCacheStats(s);
                        onNotify(
                          removed > 0
                            ? `Cleaned ${removed} obsolete cache bucket(s). Current cache & user data preserved.`
                            : 'No obsolete caches found. Everything is clean.'
                        );
                      }}
                      className="px-3 py-1.5 rounded-lg text-[11px] font-bold border border-emerald-400/50 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25 cursor-pointer"
                    >
                      Clean Old Cache
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const status = await checkForAppUpdate();
                        if (status === 'updated') {
                          onNotify('New version detected! Reload the page when ready to load updated files.');
                        } else if (status === 'up-to-date') {
                          onNotify('App is already up to date — no extra download needed.');
                        } else {
                          onNotify('Offline right now — continuing from local cached app shell.');
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg text-[11px] font-bold border border-indigo-400/50 bg-indigo-500/20 text-indigo-100 hover:bg-indigo-500/30 cursor-pointer"
                    >
                      Check for Updates
                    </button>
                  </div>
                </div>
                {cacheStats && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[11px] tabular-nums">
                    <div className={`px-3 py-2 rounded-xl border ${isLightTheme ? 'bg-white border-sky-200 text-slate-800' : 'bg-slate-950/60 border-cyan-500/25 text-slate-100'}`}>
                      <div className="opacity-70">App Shell</div>
                      <div className="font-extrabold">{cacheStats.shellEntries} cached</div>
                    </div>
                    <div className={`px-3 py-2 rounded-xl border ${isLightTheme ? 'bg-white border-sky-200 text-slate-800' : 'bg-slate-950/60 border-cyan-500/25 text-slate-100'}`}>
                      <div className="opacity-70">Tool Modules</div>
                      <div className="font-extrabold">{cacheStats.moduleEntries} cached</div>
                    </div>
                    <div className={`px-3 py-2 rounded-xl border ${isLightTheme ? 'bg-white border-sky-200 text-slate-800' : 'bg-slate-950/60 border-cyan-500/25 text-slate-100'}`}>
                      <div className="opacity-70">Static Assets</div>
                      <div className="font-extrabold">{cacheStats.staticEntries} cached</div>
                    </div>
                    <div className={`px-3 py-2 rounded-xl border ${isLightTheme ? 'bg-white border-sky-200 text-slate-800' : 'bg-slate-950/60 border-cyan-500/25 text-slate-100'}`}>
                      <div className="opacity-70">Est. Origin Storage</div>
                      <div className="font-extrabold">{cacheStats.estimatedKb >= 1024 ? `${(cacheStats.estimatedKb / 1024).toFixed(2)} MB` : `${cacheStats.estimatedKb} KB`}</div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 10. AI SETTING (AI MODE + CUSTOM API + SETUP USER MANUAL) */}
          {activeSection === 'api-integrations' && (
            <div className="space-y-4">
              {/* AI Mode Engine & Custom API Card */}
              <div
                className="rounded-2xl border p-5 space-y-4"
                style={{
                  background: isLightTheme
                    ? 'rgba(255,255,255,0.92)'
                    : 'linear-gradient(155deg, rgba(126,34,206,0.36) 0%, rgba(192,38,211,0.18) 45%, rgba(10,18,48,0.9) 100%)',
                  borderColor: isLightTheme ? 'rgba(168,85,247,0.42)' : 'rgba(217,70,239,0.78)',
                  boxShadow: isLightTheme ? 'none' : '0 0 26px rgba(217,70,239,0.3)',
                }}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/10">
                  <div className="flex items-start gap-3">
                    <div
                      className="w-11 h-11 rounded-xl text-white flex items-center justify-center shrink-0"
                      style={{
                        background: 'linear-gradient(135deg, #f472b6, #9333ea)',
                        border: '1px solid rgba(255,255,255,0.45)',
                        boxShadow: '0 0 18px rgba(217,70,239,0.55)',
                      }}
                    >
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className={`text-base font-extrabold ${isLightTheme ? 'text-slate-900' : 'text-white'}`}>
                        Ai setting — Google AI Mode &amp; Custom API Configuration
                      </h3>
                      <p className={`text-xs ${isLightTheme ? 'text-slate-600' : 'text-fuchsia-100/80'}`}>
                        Basic Mode always stays the default in every tool. AI Mode powers the optional second column using Google Gemini API or your Custom API server URL.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 flex-wrap shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowApiManualModal(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold text-white cursor-pointer transition-all hover:scale-[1.03]"
                      style={{
                        background: 'linear-gradient(135deg, rgba(168,85,247,0.85), rgba(79,70,229,0.9))',
                        border: '1.5px solid rgba(233,213,255,0.85)',
                        boxShadow: '0 0 14px rgba(168,85,247,0.45)',
                      }}
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      API Key Setup User Manual
                    </button>
                    <span className={`text-xs font-extrabold ${isLightTheme ? 'text-slate-800' : 'text-fuchsia-200'}`}>
                      Global AI Mode {aiMode.globalEnabled ? 'ON' : 'OFF'}
                    </span>
                    <Switch
                      checked={aiMode.globalEnabled !== false}
                      label="Toggle Global AI Mode"
                      onChange={(val) =>
                        patchAiMode({ globalEnabled: val }, `Global AI Mode turned ${val ? 'ON' : 'OFF'}.`)
                      }
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div
                    className="p-4 rounded-2xl border space-y-2"
                    style={{
                      background: isLightTheme ? '#f8fafc' : 'rgba(18,12,48,0.8)',
                      borderColor: isLightTheme ? '#cbd5e1' : 'rgba(217,70,239,0.42)',
                    }}
                  >
                    <label className={`block text-xs font-extrabold ${isLightTheme ? 'text-slate-900' : 'text-fuchsia-200'}`}>
                      API Provider Mode
                    </label>
                    <select
                      value={aiMode.providerMode || 'builtin'}
                      onChange={(e) =>
                        patchAiMode(
                          { providerMode: e.target.value === 'custom' ? 'custom' : 'builtin' },
                          `AI API provider switched to ${e.target.value === 'custom' ? 'Custom API Endpoint' : 'Built-in Google Gemini API'}.`
                        )
                      }
                      className={`w-full px-3 py-2.5 text-xs font-semibold rounded-xl border focus:outline-none focus:ring-2 focus:ring-fuchsia-400 ${
                        isLightTheme ? 'bg-white border-purple-300 text-slate-900' : 'bg-slate-950/85 border-fuchsia-400/45 text-white'
                      }`}
                    >
                      <option value="builtin">Built-in Google Gemini Server API (Recommended)</option>
                      <option value="custom">Custom API Server Endpoint</option>
                    </select>
                    <p className={`text-[11px] ${isLightTheme ? 'text-slate-600' : 'text-slate-300'}`}>
                      Built-in mode routes AI Mode requests directly through the app&apos;s Google Gemini backend.
                    </p>
                  </div>

                  <div
                    className="p-4 rounded-2xl border space-y-2"
                    style={{
                      background: isLightTheme ? '#f8fafc' : 'rgba(18,12,48,0.8)',
                      borderColor: isLightTheme ? '#cbd5e1' : 'rgba(217,70,239,0.42)',
                    }}
                  >
                    <label className={`block text-xs font-extrabold ${isLightTheme ? 'text-slate-900' : 'text-fuchsia-200'}`}>
                      Active Resolved Endpoint
                    </label>
                    <div
                      className={`px-3 py-2 text-[11px] font-mono rounded-xl border break-all ${
                        isLightTheme
                          ? 'bg-white border-slate-200 text-slate-700'
                          : 'bg-slate-950/85 border-fuchsia-500/35 text-cyan-200'
                      }`}
                    >
                      {resolveAiModeEndpoint(settings)}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleTestAiConnection}
                        disabled={aiTestStatus.state === 'testing'}
                        className="px-4 py-1.5 rounded-full text-xs font-extrabold text-white disabled:opacity-60 cursor-pointer transition-all hover:scale-[1.03]"
                        style={{
                          background: 'linear-gradient(90deg, #9333ea, #ec4899)',
                          border: '1px solid rgba(255,255,255,0.45)',
                          boxShadow: '0 0 14px rgba(217,70,239,0.45)',
                        }}
                      >
                        {aiTestStatus.state === 'testing' ? 'Testing...' : 'Test AI API Connection'}
                      </button>
                      {aiTestStatus.msg && (
                        <span
                          className={`text-xs font-semibold ${
                            aiTestStatus.state === 'ok'
                              ? 'text-emerald-400'
                              : aiTestStatus.state === 'error'
                              ? 'text-rose-400'
                              : 'text-slate-300'
                          }`}
                        >
                          {aiTestStatus.msg}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Required Server API Keys Breakdown */}
                <div
                  className="p-4 rounded-2xl border space-y-2.5"
                  style={{
                    background: isLightTheme ? 'rgba(254,243,199,0.75)' : 'rgba(120,53,15,0.28)',
                    borderColor: isLightTheme ? 'rgba(245,158,11,0.5)' : 'rgba(251,191,36,0.55)',
                    boxShadow: isLightTheme ? 'none' : '0 0 16px rgba(245,158,11,0.16)',
                  }}
                >
                  <div className={`text-xs font-extrabold ${isLightTheme ? 'text-amber-900' : 'text-amber-200'}`}>
                    Required API Keys for Custom API / Server Backend (Configure in Server Environment)
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11px]">
                    <div
                      className={`p-3 rounded-xl border space-y-1 ${
                        isLightTheme ? 'bg-white border-amber-200 text-slate-700' : 'bg-slate-950/65 border-amber-400/35 text-slate-200'
                      }`}
                    >
                      <div className={`font-extrabold ${isLightTheme ? 'text-slate-900' : 'text-amber-200'}`}>
                        1. Google Gemini API Key (GEMINI_API_KEY)
                      </div>
                      <p>
                        Required for all 10 AI Mode tools. Powers AI extraction, Google Search Grounding, and Google Maps Grounding in one key.
                      </p>
                    </div>
                    <div
                      className={`p-3 rounded-xl border space-y-1 ${
                        isLightTheme ? 'bg-white border-amber-200 text-slate-700' : 'bg-slate-950/65 border-amber-400/35 text-slate-200'
                      }`}
                    >
                      <div className={`font-extrabold ${isLightTheme ? 'text-slate-900' : 'text-amber-200'}`}>
                        2. Google Maps / Places API Key (GOOGLE_MAPS_API_KEY)
                      </div>
                      <p>
                        Optional fallback for Basic Mode Google Maps URLs on a custom server (AI Mode already includes Maps Grounding via GEMINI_API_KEY).
                      </p>
                    </div>
                    <div
                      className={`p-3 rounded-xl border space-y-1 ${
                        isLightTheme ? 'bg-white border-amber-200 text-slate-700' : 'bg-slate-950/65 border-amber-400/35 text-slate-200'
                      }`}
                    >
                      <div className={`font-extrabold ${isLightTheme ? 'text-slate-900' : 'text-amber-200'}`}>
                        3. Email Verifier Key (EMAIL_VERIFIER_API_KEY)
                      </div>
                      <p>
                        Optional external verifier API key + EMAIL_VERIFIER_PROVIDER if your custom server replaces built-in DNS/SMTP checks.
                      </p>
                    </div>
                  </div>
                </div>

                {aiMode.providerMode === 'custom' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1">
                    <div
                      className="p-4 rounded-2xl border space-y-1.5"
                      style={{
                        background: isLightTheme ? '#f8fafc' : 'rgba(18,12,48,0.8)',
                        borderColor: isLightTheme ? '#cbd5e1' : 'rgba(217,70,239,0.42)',
                      }}
                    >
                      <label className={`block text-xs font-extrabold ${isLightTheme ? 'text-slate-900' : 'text-fuchsia-200'}`}>
                        Custom API Server Base URL
                      </label>
                      <input
                        type="url"
                        value={aiMode.customApiBaseUrl || ''}
                        onChange={(e) => patchAiMode({ customApiBaseUrl: e.target.value })}
                        placeholder="https://your-api-server.example.com"
                        className={`w-full px-3 py-2.5 text-xs rounded-xl border focus:outline-none focus:ring-2 focus:ring-fuchsia-400 ${
                          isLightTheme ? 'bg-white border-purple-300 text-slate-900' : 'bg-slate-950/85 border-fuchsia-400/45 text-white'
                        }`}
                      />
                    </div>
                    <div
                      className="p-4 rounded-2xl border space-y-1.5"
                      style={{
                        background: isLightTheme ? '#f8fafc' : 'rgba(18,12,48,0.8)',
                        borderColor: isLightTheme ? '#cbd5e1' : 'rgba(217,70,239,0.42)',
                      }}
                    >
                      <label className={`block text-xs font-extrabold ${isLightTheme ? 'text-slate-900' : 'text-fuchsia-200'}`}>
                        Custom API Execute Path
                      </label>
                      <input
                        type="text"
                        value={aiMode.customApiPath || '/api/ai-mode/execute'}
                        onChange={(e) => patchAiMode({ customApiPath: e.target.value })}
                        placeholder="/api/ai-mode/execute"
                        className={`w-full px-3 py-2.5 text-xs font-mono rounded-xl border focus:outline-none focus:ring-2 focus:ring-fuchsia-400 ${
                          isLightTheme ? 'bg-white border-purple-300 text-slate-900' : 'bg-slate-950/85 border-fuchsia-400/45 text-white'
                        }`}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Per-Tool AI Mode ON/OFF Switches */}
              <div
                className="rounded-2xl border p-5 space-y-4"
                style={{
                  background: isLightTheme
                    ? 'rgba(255,255,255,0.92)'
                    : 'linear-gradient(155deg, rgba(76,29,149,0.34) 0%, rgba(10,18,48,0.9) 70%)',
                  borderColor: isLightTheme ? 'rgba(139,92,246,0.4)' : 'rgba(192,132,252,0.65)',
                  boxShadow: isLightTheme ? 'none' : '0 0 22px rgba(168,85,247,0.25)',
                }}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className={`text-sm font-extrabold ${isLightTheme ? 'text-slate-900' : 'text-white'}`}>
                      Per-Tool AI Mode ON / OFF Switches ({AI_MODE_TOOL_SPECS.length} AI-Capable Tools)
                    </h3>
                    <p className={`text-xs ${isLightTheme ? 'text-slate-600' : 'text-purple-100/80'}`}>
                      Turn the AI Mode column ON or OFF per tool at any time. Basic Mode always stays active and unaffected.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    <button
                      type="button"
                      onClick={() => setAllToolsAiEnabled(true)}
                      className="px-3.5 py-1.5 rounded-full text-xs font-extrabold text-white cursor-pointer transition-all hover:scale-[1.03]"
                      style={{
                        background: 'linear-gradient(90deg, #7c3aed, #ec4899)',
                        border: '1px solid rgba(255,255,255,0.45)',
                        boxShadow: '0 0 12px rgba(168,85,247,0.45)',
                      }}
                    >
                      Turn All AI ON
                    </button>
                    <button
                      type="button"
                      onClick={() => setAllToolsAiEnabled(false)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer transition-all ${
                        isLightTheme
                          ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                          : 'bg-slate-900/80 border-purple-400/40 text-purple-100 hover:bg-slate-800'
                      }`}
                    >
                      Turn All AI OFF
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {AI_MODE_TOOL_SPECS.map((spec) => {
                    const toolDef = TOOL_DEFINITIONS.find((t) => t.id === spec.id);
                    const toolAiOn = aiMode.perToolEnabled?.[spec.id] !== false;
                    return (
                      <div
                        key={spec.id}
                        className="flex items-start justify-between gap-3 p-3.5 rounded-2xl border transition-all hover:scale-[1.01]"
                        style={{
                          background: isLightTheme ? '#f8fafc' : 'rgba(15,15,48,0.82)',
                          borderColor: isLightTheme
                            ? '#cbd5e1'
                            : toolAiOn
                            ? 'rgba(192,132,252,0.5)'
                            : 'rgba(148,163,184,0.28)',
                          boxShadow: !isLightTheme && toolAiOn ? '0 0 12px rgba(168,85,247,0.18)' : 'none',
                        }}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div className="mt-0.5 shrink-0">
                            <GlowingToolBadge toolId={spec.id} accentColor={toolDef?.accentColor} size="sm" />
                          </div>
                          <div className="min-w-0 space-y-0.5">
                            <div className={`text-xs font-extrabold ${isLightTheme ? 'text-slate-900' : 'text-white'}`}>
                              {toolDef?.name || spec.id}
                            </div>
                            <div className={`text-[11px] font-bold ${isLightTheme ? 'text-indigo-600' : 'text-fuchsia-300'}`}>
                              {spec.aiLabel}
                            </div>
                            <div className={`text-[11px] leading-snug ${isLightTheme ? 'text-slate-600' : 'text-slate-300'}`}>
                              {spec.capabilities}
                            </div>
                          </div>
                        </div>
                        <Switch
                          checked={toolAiOn}
                          label={`Toggle AI Mode for ${toolDef?.name || spec.id}`}
                          onChange={(val) => setToolAiEnabled(spec.id, val)}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Webhooks & Local Bearer Token */}
              <div
                className="rounded-2xl border p-5 space-y-4"
                style={{
                  background: isLightTheme
                    ? 'rgba(255,255,255,0.92)'
                    : 'linear-gradient(155deg, rgba(30,58,138,0.34) 0%, rgba(10,18,48,0.9) 70%)',
                  borderColor: isLightTheme ? 'rgba(59,130,246,0.4)' : 'rgba(96,165,250,0.6)',
                  boxShadow: isLightTheme ? 'none' : '0 0 22px rgba(59,130,246,0.22)',
                }}
              >
                <div>
                  <h3 className={`text-sm font-extrabold ${isLightTheme ? 'text-slate-900' : 'text-white'}`}>
                    Outbound Webhooks &amp; Private Bearer Token
                  </h3>
                  <p className={`text-xs ${isLightTheme ? 'text-slate-600' : 'text-sky-100/80'}`}>
                    Webhook tokens stay privately in local browser storage and are excluded from exported config JSON files.
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div
                    className="p-4 rounded-2xl border space-y-1.5"
                    style={{
                      background: isLightTheme ? '#f8fafc' : 'rgba(8,20,50,0.8)',
                      borderColor: isLightTheme ? '#cbd5e1' : 'rgba(96,165,250,0.42)',
                    }}
                  >
                    <label className={`block text-xs font-extrabold ${isLightTheme ? 'text-slate-900' : 'text-sky-200'}`}>
                      Custom Webhook Endpoint
                    </label>
                    <input
                      type="url"
                      value={integrations.customWebhookUrl}
                      onChange={(e) => patchSection('integrations', { customWebhookUrl: e.target.value })}
                      placeholder="https://hooks.example.com/toolkit"
                      className={`w-full px-3 py-2.5 text-xs rounded-xl border focus:outline-none focus:ring-2 focus:ring-sky-400 ${
                        isLightTheme ? 'bg-white border-sky-300 text-slate-900' : 'bg-slate-950/85 border-sky-400/45 text-white'
                      }`}
                    />
                  </div>
                  <div
                    className="p-4 rounded-2xl border space-y-1.5"
                    style={{
                      background: isLightTheme ? '#f8fafc' : 'rgba(8,20,50,0.8)',
                      borderColor: isLightTheme ? '#cbd5e1' : 'rgba(96,165,250,0.42)',
                    }}
                  >
                    <label className={`block text-xs font-extrabold ${isLightTheme ? 'text-slate-900' : 'text-sky-200'}`}>
                      Webhook Bearer Token <span className="font-mono text-[11px] opacity-75">({maskSecretValue(secrets.customWebhookToken)})</span>
                    </label>
                    <input
                      type="password"
                      value={secrets.customWebhookToken}
                      onChange={(e) => setSecrets({ ...secrets, customWebhookToken: e.target.value })}
                      placeholder="Optional Authorization Bearer token"
                      className={`w-full px-3 py-2.5 text-xs rounded-xl border focus:outline-none focus:ring-2 focus:ring-sky-400 ${
                        isLightTheme ? 'bg-white border-sky-300 text-slate-900' : 'bg-slate-950/85 border-sky-400/45 text-white'
                      }`}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      const saved = saveLocalSecrets(secrets);
                      setSecrets(saved);
                      onNotify('Webhook token saved locally (excluded from config backups).');
                    }}
                    className="px-4 py-2 rounded-full text-xs font-extrabold text-white cursor-pointer transition-all hover:scale-[1.03]"
                    style={{
                      background: 'linear-gradient(90deg, #0284c7, #2563eb)',
                      border: '1px solid rgba(186,230,253,0.85)',
                      boxShadow: '0 0 14px rgba(14,165,233,0.42)',
                    }}
                  >
                    Save Credentials Locally
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!integrations.customWebhookUrl.trim()) {
                        setWebhookTestMsg('Enter a valid HTTPS webhook URL first.');
                        return;
                      }
                      try {
                        const u = new URL(integrations.customWebhookUrl.trim());
                        setWebhookTestMsg(`URL validated (${u.protocol}//${u.hostname}). Ready for outbound POST.`);
                      } catch {
                        setWebhookTestMsg('Invalid webhook URL syntax.');
                      }
                    }}
                    className={`px-4 py-2 rounded-full text-xs font-bold border cursor-pointer transition-all ${
                      isLightTheme
                        ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                        : 'bg-slate-900/80 border-sky-400/45 text-sky-100 hover:bg-slate-800'
                    }`}
                  >
                    Validate Webhook Format
                  </button>
                  {webhookTestMsg && <span className={`text-xs ${isLightTheme ? 'text-slate-600' : 'text-cyan-200'}`}>{webhookTestMsg}</span>}
                </div>
              </div>
            </div>
          )}

          {/* 11. ACTIVITY LOGS */}
          {activeSection === 'activity-logs' && (
            <div
              className="rounded-2xl border p-5 space-y-4"
              style={{
                background: isLightTheme
                  ? 'rgba(255,255,255,0.92)'
                  : 'linear-gradient(155deg, rgba(49,46,129,0.44) 0%, rgba(10,18,48,0.9) 68%)',
                borderColor: isLightTheme ? 'rgba(99,102,241,0.4)' : 'rgba(129,140,248,0.75)',
                boxShadow: isLightTheme ? 'none' : '0 0 24px rgba(99,102,241,0.3)',
              }}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/10">
                <div className="flex items-center gap-3">
                  <div
                    className="w-11 h-11 rounded-xl flex items-center justify-center text-white shrink-0"
                    style={{
                      background: 'linear-gradient(135deg, #818cf8, #4f46e5)',
                      border: '1px solid rgba(255,255,255,0.45)',
                      boxShadow: '0 0 16px rgba(129,140,248,0.5)',
                    }}
                  >
                    <Activity className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className={`text-base font-extrabold ${isLightTheme ? 'text-slate-900' : 'text-white'}`}>
                      IndexedDB Execution Activity Logs ({filteredLogs.length})
                    </h3>
                    <p className={`text-xs ${isLightTheme ? 'text-slate-600' : 'text-indigo-100/80'}`}>
                      Real recorded runs, blocked guards, and error events.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => downloadJsonFile('advance-toolkit-activity-logs.json', logs)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold text-white cursor-pointer transition-all hover:scale-[1.03]"
                    style={{
                      background: 'linear-gradient(90deg, #4f46e5, #2563eb)',
                      border: '1px solid rgba(199,210,254,0.85)',
                      boxShadow: '0 0 12px rgba(99,102,241,0.4)',
                    }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export Logs
                  </button>
                  <button
                    type="button"
                    onClick={() => onClearLogs()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold text-white cursor-pointer transition-all hover:scale-[1.03]"
                    style={{
                      background: 'linear-gradient(90deg, #e11d48, #be123c)',
                      border: '1px solid rgba(254,205,211,0.85)',
                      boxShadow: '0 0 12px rgba(244,63,94,0.4)',
                    }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear All Logs
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-indigo-300 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                    placeholder="Search logs..."
                    className={`w-full pl-9 pr-3 py-2 text-xs rounded-xl border focus:outline-none focus:ring-2 focus:ring-indigo-400 ${
                      isLightTheme
                        ? 'bg-white border-indigo-200 text-slate-900 placeholder:text-slate-400'
                        : 'bg-slate-950/80 border-indigo-400/45 text-white placeholder:text-slate-400'
                    }`}
                  />
                </div>
                <select
                  value={logStatusFilter}
                  onChange={(e) => setLogStatusFilter(e.target.value as 'all' | 'success' | 'blocked' | 'error')}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-xl border focus:outline-none focus:ring-2 focus:ring-indigo-400 ${
                    isLightTheme
                      ? 'bg-white border-indigo-200 text-slate-900'
                      : 'bg-slate-950/80 border-indigo-400/45 text-white'
                  }`}
                >
                  <option value="all">All Statuses</option>
                  <option value="success">Success</option>
                  <option value="blocked">Blocked</option>
                  <option value="error">Error</option>
                </select>
              </div>

              {filteredLogs.length === 0 ? (
                <div
                  className={`py-10 rounded-2xl border text-center text-xs ${
                    isLightTheme
                      ? 'bg-slate-50 border-slate-200 text-slate-500'
                      : 'bg-slate-950/55 border-indigo-400/30 text-indigo-200/80'
                  }`}
                >
                  No matching activity logs recorded yet. Run any tool to populate execution logs.
                </div>
              ) : (
                <div
                  className="overflow-x-auto rounded-2xl border"
                  style={{
                    background: isLightTheme ? '#ffffff' : 'rgba(6,12,34,0.82)',
                    borderColor: isLightTheme ? '#cbd5e1' : 'rgba(129,140,248,0.35)',
                  }}
                >
                  <table className="w-full text-left text-xs">
                    <thead
                      className={`text-[11px] uppercase border-b ${
                        isLightTheme
                          ? 'bg-indigo-50 text-indigo-900 border-indigo-100'
                          : 'bg-indigo-950/75 text-indigo-200 border-indigo-500/30'
                      }`}
                    >
                      <tr>
                        <th className="py-2.5 px-3">Tool</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3">Summary</th>
                        <th className="py-2.5 px-3">Time</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${isLightTheme ? 'divide-slate-100' : 'divide-white/10'}`}>
                      {filteredLogs.map((l) => (
                        <tr
                          key={l.id}
                          className={isLightTheme ? 'hover:bg-slate-50' : 'hover:bg-indigo-900/25'}
                        >
                          <td className={`py-2.5 px-3 font-bold ${isLightTheme ? 'text-slate-900' : 'text-white'}`}>
                            {l.toolName}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase border ${
                                l.status === 'success'
                                  ? isLightTheme
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-emerald-500/20 text-emerald-300 border-emerald-400/45'
                                  : l.status === 'blocked'
                                  ? isLightTheme
                                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                                    : 'bg-amber-500/20 text-amber-300 border-amber-400/45'
                                  : isLightTheme
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : 'bg-rose-500/20 text-rose-300 border-rose-400/45'
                              }`}
                            >
                              {l.status}
                            </span>
                          </td>
                          <td className={`py-2.5 px-3 ${isLightTheme ? 'text-slate-600' : 'text-slate-200'}`}>
                            {l.summary}
                          </td>
                          <td className={`py-2.5 px-3 font-mono text-[11px] whitespace-nowrap ${isLightTheme ? 'text-slate-500' : 'text-indigo-200/75'}`}>
                            {new Date(l.timestamp).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* 12. DEVELOPER OPTIONS & ABOUT */}
          {activeSection === 'developer-about' && (
            <div className="space-y-4">
              <div className="tk-card p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold">Automatic Tool Discovery &amp; Reconciliation Report</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{discovery.discrepancyNote}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      downloadJsonFile('advance-toolkit-diagnostics-report.json', {
                        discovery,
                        compatibility: caps,
                        matrix: compatMatrix,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Diagnostics Report
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                    <div className="text-slate-500">Discovered Tools</div>
                    <div className="text-lg font-extrabold font-mono text-emerald-600">
                      {discovery.actualCount} / {discovery.expectedCount}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                    <div className="text-slate-500">Orphaned Tool Configs</div>
                    <div className="text-lg font-extrabold font-mono">{discovery.orphanedIds.length}</div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                    <div className="text-slate-500">Settings Schema Version</div>
                    <div className="text-lg font-extrabold font-mono">v{settings.schemaVersion || 2}</div>
                  </div>
                </div>
              </div>

              {/* Cross-Browser Compatibility Matrix */}
              <div className="tk-card p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-blue-600" />
                  <h4 className="text-sm font-bold">Cross-Browser Architecture &amp; Target Matrix</h4>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="text-[11px] uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="py-2 pr-3">Browser</th>
                        <th className="py-2 pr-3">Platform</th>
                        <th className="py-2 pr-3">Storage</th>
                        <th className="py-2 pr-3">Tab / Script API</th>
                        <th className="py-2">Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {compatMatrix.map((row) => (
                        <tr key={row.browser}>
                          <td className="py-2.5 pr-3 font-bold">{row.browser}</td>
                          <td className="py-2.5 pr-3 text-slate-500">{row.platform}</td>
                          <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300">{row.storage}</td>
                          <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300">{row.activeTab}</td>
                          <td className="py-2.5 text-slate-500 dark:text-slate-400">{row.notes}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Copyright Verification Box */}
              <div className="tk-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {COPYRIGHT_NOTICE}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Click the project owner link to open {OWNER_NAME}&apos;s LinkedIn profile directly.
                  </div>
                </div>
                <a
                  href={OWNER_LINKEDIN_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 shrink-0"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {OWNER_NAME} (LinkedIn)
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          )}
          </div>
        </div>
      )}

      {/* Confirmation Modals */}
      {confirmDisableOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="tk-card max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center gap-3">
              <AlertTriangle className="w-6 h-6 text-rose-600" />
              <h3 className="text-base font-bold">Disable All {discovery.actualCount} Tools?</h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              All tools will be hidden from launchers and execution will be blocked until re-enabled. Saved workspace data stays safe.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDisableOpen(false)}
                className="px-4 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDisableOpen(false);
                  onDisableAll();
                }}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 cursor-pointer"
              >
                Confirm Disable All
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmResetAllOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="tk-card max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center gap-3">
              <AlertTriangle className="w-6 h-6 text-amber-500" />
              <h3 className="text-base font-bold">Reset All Extension Settings?</h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Restores all 12 categories and per-tool settings to clean factory defaults without deleting saved Workspace records.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmResetAllOpen(false)}
                className="px-4 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmResetAllOpen(false);
                  onResetAllSettings();
                }}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 cursor-pointer"
              >
                Reset Settings
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmClearRecordsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="tk-card max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center gap-3">
              <AlertTriangle className="w-6 h-6 text-rose-600" />
              <h3 className="text-base font-bold">Clear All Saved Workspace Records?</h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Permanently removes all {recordsCount} record(s) from IndexedDB Data Workspace. Export first if you need a backup.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearRecordsOpen(false)}
                className="px-4 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  setConfirmClearRecordsOpen(false);
                  await onClearWorkspaceRecords();
                }}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 cursor-pointer"
              >
                Delete All Records
              </button>
            </div>
          </div>
        </div>
      )}

      {showApiManualModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
          onClick={() => setShowApiManualModal(false)}
        >
          <div
            className="tk-card max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <BookOpen className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  API Key Setup User Manual (Custom API &amp; AI Mode)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowApiManualModal(false)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Close
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              For security, private API keys are never typed directly into client extension inputs. Configure API keys in your backend server <code className="font-mono px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800">.env</code> environment and point <strong>Custom API Server Base URL</strong> to your running server.
            </p>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="font-bold text-slate-900 dark:text-white">
                  1. GEMINI_API_KEY (Primary AI Mode Key — Required for AI Mode)
                </div>
                <p className="text-slate-600 dark:text-slate-300">
                  <strong>Where to place:</strong> Server <code className="font-mono">GEMINI_API_KEY=AIza...</code> environment variable.
                </p>
                <p className="text-slate-600 dark:text-slate-400">
                  <strong>Powers:</strong> All 10 AI Mode tools (Business info, Website Analyzer, B2B Lead Enrichment, Mail Hunter, LinkedIn Mail Hunter, Social Profile Link Organizer, Business Information Collector, Website Finder, Directory Profile URL Collector, Advanced Email Finder), including Google Search Grounding and Google Maps Grounding.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="font-bold text-slate-900 dark:text-white">
                  2. GOOGLE_MAPS_API_KEY (Optional Places Fallback for Basic Mode)
                </div>
                <p className="text-slate-600 dark:text-slate-300">
                  <strong>Where to place:</strong> Server <code className="font-mono">GOOGLE_MAPS_API_KEY=AIza...</code> environment variable.
                </p>
                <p className="text-slate-600 dark:text-slate-400">
                  <strong>Powers:</strong> Optional Places API fallback on custom servers when resolving Basic Mode Google Maps URLs (AI Mode uses Maps Grounding from GEMINI_API_KEY).
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="font-bold text-slate-900 dark:text-white">
                  3. EMAIL_VERIFIER_API_KEY &amp; EMAIL_VERIFIER_PROVIDER (Optional Email API)
                </div>
                <p className="text-slate-600 dark:text-slate-300">
                  <strong>Where to place:</strong> Server <code className="font-mono">EMAIL_VERIFIER_API_KEY</code> and <code className="font-mono">EMAIL_VERIFIER_PROVIDER</code>.
                </p>
                <p className="text-slate-600 dark:text-slate-400">
                  <strong>Powers:</strong> Optional third-party mailbox verification provider when overriding built-in DNS/MX/SMTP checks.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 space-y-1">
                <div className="font-bold text-indigo-900 dark:text-indigo-200">
                  4. Connecting Custom API Server URL in Ai setting
                </div>
                <ol className="list-decimal list-inside space-y-1 text-slate-700 dark:text-slate-300">
                  <li>Switch <strong>API Provider Mode</strong> to <strong>Custom API Server Endpoint</strong>.</li>
                  <li>Enter your server base URL (e.g. <code className="font-mono">https://your-server.run.app</code>) and keep Execute Path as <code className="font-mono">/api/ai-mode/execute</code>.</li>
                  <li>Click <strong>Test AI API Connection</strong> to verify live readiness.</li>
                </ol>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
