import React, { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Home,
  Wrench,
  Database,
  Settings,
  FolderArchive,
  Search,
  ArrowRight,
  ArrowLeft,
  ExternalLink,
  CheckCircle2,
  X,
  Menu,
  BookOpen,
  Lock,
  Zap,
  LayoutGrid,
  MoreHorizontal,
  Sun,
  Moon,
  Star,
  ChevronDown,
  ChevronRight,
  Crown,
  Briefcase,
  AlertTriangle,
  Link2,
  Globe,
  ShieldCheck,
  Rocket,
} from 'lucide-react';
import {
  ActivityLog,
  BackupHistoryEntry,
  FeatureToggles,
  ToolCategory,
  ToolDefinition,
  ToolFeatureKey,
  ToolkitSettings,
  ToolkitStats,
  WorkspaceRecord,
} from './types/toolkit';
import {
  COPYRIGHT_NOTICE,
  OWNER_LINKEDIN_URL,
  OWNER_NAME,
  TOOL_DEFINITIONS,
} from './lib/toolRegistry';
import {
  addActivityLog,
  applyAppearanceToDocument,
  clearActivityLogs,
  clearAllWorkspaceRecords,
  createDefaultSettings,
  DEFAULT_FEATURE_TOGGLES,
  deleteWorkspaceRecords,
  executeToolGuarded,
  getActivityLogs,
  getAllRecords,
  getLocalStorageUsageBytes,
  loadBackupHistory,
  loadSettings,
  loadStats,
  resolveToolFeatureToggles,
  saveSettings,
  saveStats,
  saveWorkspaceRecords,
  updateWorkspaceRecord,
} from './lib/storage';
import { resolveUiThemePreset, UI_THEME_PRESETS } from './lib/themes';
import {
  localizeCategory,
  localizeTool,
  localizeWebDomTree,
  resolveLanguagePreference,
  TOOL_BN,
  WEB_COPY,
} from './lib/i18n';
import { BrandLogo, GlowingToolBadge, ProfileAvatarBadge, ToolIcon } from './components/BrandLogo';
import { ToolNavButtons } from './components/tools/ToolNavHeader';
import { RecentActivityCard } from './components/RecentActivityCard';
import { HeroBannerCarousel } from './components/HeroBannerCarousel';
import { HomeAdvanceSearchBar } from './components/HomeAdvanceSearchBar';
import {
  HomeAnalyticsSection,
  HomeFavoritesSection,
  HomeQuickStatsStrip,
  HomeWorkspaceOverviewSection,
} from './components/HomeDashboardSections';
import {
  classifyError,
  loadPersistedRoute,
  recordDiagnostic,
  savePersistedRoute,
  toolLoadingManager,
} from './lib/toolStability';

import {
  canAttemptVersionReload,
  getLazyModule,
  isStaleChunkError,
  performSafeVersionReload,
  registerLazyModule,
  resetLazyModule,
} from './lib/moduleLoader';
import type { DataWorkspaceView as DataWorkspaceViewType } from './components/DataWorkspaceView';
import type { SettingsView as SettingsViewType } from './components/SettingsView';
import type { ToolRunnerModal as ToolRunnerModalType } from './components/ToolRunnerModal';
import type { ExtensionPackageModal as ExtensionPackageModalType } from './components/ExtensionPackageModal';
import type { BusinessInfoExtractorView as BusinessInfoExtractorViewType } from './components/BusinessInfoExtractorView';
import type { B2BEnrichmentToolView as B2BEnrichmentToolViewType } from './components/tools/B2BEnrichmentToolView';
import type { EmailVerifierToolView as EmailVerifierToolViewType } from './components/tools/EmailVerifierToolView';
import type { AdvancedEmailFinderView as AdvancedEmailFinderViewType } from './components/tools/AdvancedEmailFinderView';
import type { ExcelDuplicateRemoverView as ExcelDuplicateRemoverViewType } from './components/tools/ExcelDuplicateRemoverView';
import type { IdentityGeneratorView as IdentityGeneratorViewType } from './components/tools/IdentityGeneratorView';
import type { LinkBridgeView as LinkBridgeViewType } from './components/tools/LinkBridgeView';
import type { BulkSearchView as BulkSearchViewType } from './components/tools/BulkSearchView';
import type { AboutManualView as AboutManualViewType } from './components/AboutManualView';
import { ReviewFinderToolFrame } from './components/tools/ReviewFinderToolFrame';

function ToolReadyMarker({ toolId }: { toolId: string }) {
  useEffect(() => {
    if (toolId) toolLoadingManager.markReady(toolId);
  }, [toolId]);
  return null;
}

interface ViewErrorBoundaryProps {
  resetKey: string;
  toolName?: string;
  toolId?: string;
  onRetry?: () => void;
  onBackHome: () => void;
  children: React.ReactNode;
}

interface ViewErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  errorCategory: string;
  staleChunk: boolean;
}

class ViewErrorBoundary extends Component<ViewErrorBoundaryProps, ViewErrorBoundaryState> {
  state: ViewErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
    errorCategory: '',
    staleChunk: false,
  };

  static getDerivedStateFromError(error: Error): ViewErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unable to load module.',
      errorCategory: classifyError(error),
      staleChunk: isStaleChunkError(error),
    };
  }

  componentDidCatch(error: Error) {
    const tid = this.props.toolId || this.props.resetKey || 'global';
    recordDiagnostic(tid, error);
    toolLoadingManager.markFailed(tid, error);
  }

  componentDidUpdate(prevProps: ViewErrorBoundaryProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, errorMessage: '', errorCategory: '', staleChunk: false });
    }
  }

  render() {
    if (this.state.hasError) {
      const canSafeUpdate = this.state.staleChunk && canAttemptVersionReload();
      return (
        <section className="tk-card p-6 sm:p-8 text-center space-y-3 border border-rose-500/35">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30">
            {this.state.errorCategory || 'Unexpected Runtime Error'}
          </div>
          <h2 className="text-base font-bold text-[var(--tk-text)]">
            {this.props.toolName
              ? `Could not initialize ${this.props.toolName}`
              : 'Could not load this view'}
          </h2>
          <p className="text-xs text-[var(--tk-text-muted)] max-w-md mx-auto leading-relaxed break-words">
            {this.state.errorMessage}
          </p>
          <p className="text-[11px] text-[var(--tk-text-muted)]">
            {this.state.staleChunk
              ? 'This may be an interrupted mobile download or an updated app build. You stayed on this route.'
              : 'You stayed on this route — your saved data and other tools remain safe.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: '', errorCategory: '', staleChunk: false });
                this.props.onRetry?.();
              }}
              className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
            >
              Retry Tool
            </button>
            {canSafeUpdate && (
              <button
                type="button"
                onClick={() => {
                  void performSafeVersionReload();
                }}
                className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
              >
                Refresh App Version
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: '', errorCategory: '', staleChunk: false });
                this.props.onBackHome();
              }}
              className="px-3.5 py-1.5 rounded-lg border border-[var(--tk-border)] text-xs font-semibold cursor-pointer"
            >
              Back to Home
            </button>
          </div>
        </section>
      );
    }
    return this.props.children;
  }
}

registerLazyModule(
  'data-workspace',
  () => import('./components/DataWorkspaceView').then((m) => ({ default: m.DataWorkspaceView })),
  'Data Workspace'
);
registerLazyModule(
  'settings',
  () => import('./components/SettingsView').then((m) => ({ default: m.SettingsView })),
  'Settings'
);
registerLazyModule(
  'tool-runner',
  () => import('./components/ToolRunnerModal').then((m) => ({ default: m.ToolRunnerModal })),
  'Tool Workspace'
);
registerLazyModule(
  'extension-package',
  () => import('./components/ExtensionPackageModal').then((m) => ({ default: m.ExtensionPackageModal })),
  'Extension Package'
);
registerLazyModule(
  'business-extractor',
  () => import('./components/BusinessInfoExtractorView').then((m) => ({ default: m.BusinessInfoExtractorView })),
  'Business info'
);
registerLazyModule(
  'b2b-enrichment',
  () => import('./components/tools/B2BEnrichmentToolView').then((m) => ({ default: m.B2BEnrichmentToolView })),
  'B2B Lead Enrichment'
);
registerLazyModule(
  'email-verifier',
  () => import('./components/tools/EmailVerifierToolView').then((m) => ({ default: m.EmailVerifierToolView })),
  'Email Verification Tool'
);
registerLazyModule(
  'advanced-email-finder',
  () => import('./components/tools/AdvancedEmailFinderView').then((m) => ({ default: m.AdvancedEmailFinderView })),
  'Advanced Email Finder'
);
registerLazyModule(
  'excel-dedupe',
  () => import('./components/tools/ExcelDuplicateRemoverView').then((m) => ({ default: m.ExcelDuplicateRemoverView })),
  'Advanced Excel Duplicate Remover'
);
registerLazyModule(
  'identity-gen',
  () => import('./components/tools/IdentityGeneratorView').then((m) => ({ default: m.IdentityGeneratorView })),
  'Fake name Generator'
);
registerLazyModule(
  'link-bridge',
  () => import('./components/tools/LinkBridgeView').then((m) => ({ default: m.LinkBridgeView })),
  'LinkedIn in Android'
);
registerLazyModule(
  'bulk-search',
  () => import('./components/tools/BulkSearchView').then((m) => ({ default: m.BulkSearchView })),
  'Bulk Search'
);
registerLazyModule(
  'about-manual',
  () => import('./components/AboutManualView').then((m) => ({ default: m.AboutManualView })),
  'About & User Manual'
);

const VIEW_TO_MODULE_KEY: Record<string, string> = {
  workspace: 'data-workspace',
  settings: 'settings',
  'tool-page': 'tool-runner',
  'business-extractor': 'business-extractor',
  'b2b-enrichment': 'b2b-enrichment',
  'email-verifier': 'email-verifier',
  'advanced-email-finder': 'advanced-email-finder',
  'excel-dedupe': 'excel-dedupe',
  'identity-generator': 'identity-gen',
  'linkbridge-launcher': 'link-bridge',
  'bulk-search': 'bulk-search',
  about: 'about-manual',
};

type AppView =
  | 'overview'
  | 'launcher'
  | 'workspace'
  | 'about'
  | 'settings'
  | 'business-extractor'
  | 'b2b-enrichment'
  | 'email-verifier'
  | 'advanced-email-finder'
  | 'excel-dedupe'
  | 'identity-generator'
  | 'linkbridge-launcher'
  | 'bulk-search'
  | 'tool-page';

const MAX_KEEP_ALIVE_TOOLS = 32;

const STANDALONE_TOOL_VIEW_TO_ID: Partial<Record<AppView, string>> = {
  'business-extractor': 'business-info-extractor',
  'b2b-enrichment': 'b2b-lead-enrichment',
  'email-verifier': 'email-verification-tool',
  'advanced-email-finder': 'advanced-email-finder',
  'excel-dedupe': 'advanced-excel-duplicate-remover',
  'identity-generator': 'advanced-identity-generator',
  'linkbridge-launcher': 'linkbridge-linkedin-launcher',
  'bulk-search': 'bulk-search',
};

interface KeepAliveSlot {
  key: string;
  kind: 'standalone' | 'tool-page';
  viewName: AppView;
  toolId: string;
}

function makeKeepAliveSlot(viewName: AppView, tool: ToolDefinition | null): KeepAliveSlot | null {
  if (viewName === 'tool-page' && tool) {
    return {
      key: `tool-page:${tool.id}`,
      kind: 'tool-page',
      viewName: 'tool-page',
      toolId: tool.id,
    };
  }
  const standaloneId = STANDALONE_TOOL_VIEW_TO_ID[viewName];
  if (standaloneId) {
    return {
      key: `standalone:${viewName}`,
      kind: 'standalone',
      viewName,
      toolId: standaloneId,
    };
  }
  return null;
}

interface ToastMessage {
  id: string;
  text: string;
}

export default function App() {
  const [settings, setSettings] = useState<ToolkitSettings>(() => loadSettings());
  const [view, setView] = useState<AppView>(() => {
    const persisted = loadPersistedRoute();
    if (persisted?.view) {
      if (persisted.view === 'tool-page' && persisted.toolId) {
        const exists = TOOL_DEFINITIONS.some((t) => t.id === persisted.toolId);
        if (exists) return 'tool-page';
      } else {
        return persisted.view as AppView;
      }
    }
    const initialHome = loadSettings().general?.defaultHomepage;
    if (initialHome === 'launcher' || initialHome === 'workspace' || initialHome === 'settings') {
      return initialHome;
    }
    return 'overview';
  });
  const [stats, setStats] = useState<ToolkitStats>(() => loadStats());
  const [records, setRecords] = useState<WorkspaceRecord[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [backups, setBackups] = useState<BackupHistoryEntry[]>(() => loadBackupHistory());
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | ToolCategory>('All');
  const [workspaceCategory, setWorkspaceCategory] = useState<'All' | ToolCategory | 'General'>('All');
  const [activeTool, setActiveTool] = useState<ToolDefinition | null>(() => {
    const persisted = loadPersistedRoute();
    if (persisted?.view === 'tool-page' && persisted.toolId) {
      return TOOL_DEFINITIONS.find((t) => t.id === persisted.toolId) || null;
    }
    return null;
  });
  const [toolRetrySeed, setToolRetrySeed] = useState(0);
  const [slotRetrySeeds, setSlotRetrySeeds] = useState<Record<string, number>>({});
  const [keepAliveSlots, setKeepAliveSlots] = useState<KeepAliveSlot[]>(() => {
    const initialSlot = makeKeepAliveSlot(view, activeTool);
    if (initialSlot && settings.enabledTools[initialSlot.toolId] !== false) {
      return [initialSlot];
    }
    return [];
  });
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [packageModalOpen, setPackageModalOpen] = useState(false);

  // Resolve fresh React.lazy references whenever toolRetrySeed increments after a failed import
  const DataWorkspaceView = useMemo(() => {
    void toolRetrySeed;
    return getLazyModule<typeof DataWorkspaceViewType>('data-workspace');
  }, [toolRetrySeed]);
  const SettingsView = useMemo(() => {
    void toolRetrySeed;
    return getLazyModule<typeof SettingsViewType>('settings');
  }, [toolRetrySeed]);
  const ToolRunnerModal = useMemo(() => {
    void toolRetrySeed;
    return getLazyModule<typeof ToolRunnerModalType>('tool-runner');
  }, [toolRetrySeed]);
  const ExtensionPackageModal = useMemo(() => {
    void toolRetrySeed;
    return getLazyModule<typeof ExtensionPackageModalType>('extension-package');
  }, [toolRetrySeed]);
  const BusinessInfoExtractorView = useMemo(() => {
    void toolRetrySeed;
    return getLazyModule<typeof BusinessInfoExtractorViewType>('business-extractor');
  }, [toolRetrySeed]);
  const B2BEnrichmentToolView = useMemo(() => {
    void toolRetrySeed;
    return getLazyModule<typeof B2BEnrichmentToolViewType>('b2b-enrichment');
  }, [toolRetrySeed]);
  const EmailVerifierToolView = useMemo(() => {
    void toolRetrySeed;
    return getLazyModule<typeof EmailVerifierToolViewType>('email-verifier');
  }, [toolRetrySeed]);
  const AdvancedEmailFinderView = useMemo(() => {
    void toolRetrySeed;
    return getLazyModule<typeof AdvancedEmailFinderViewType>('advanced-email-finder');
  }, [toolRetrySeed]);
  const ExcelDuplicateRemoverView = useMemo(() => {
    void toolRetrySeed;
    return getLazyModule<typeof ExcelDuplicateRemoverViewType>('excel-dedupe');
  }, [toolRetrySeed]);
  const IdentityGeneratorView = useMemo(() => {
    void toolRetrySeed;
    return getLazyModule<typeof IdentityGeneratorViewType>('identity-gen');
  }, [toolRetrySeed]);
  const LinkBridgeView = useMemo(() => {
    void toolRetrySeed;
    return getLazyModule<typeof LinkBridgeViewType>('link-bridge');
  }, [toolRetrySeed]);
  const BulkSearchView = useMemo(() => {
    void toolRetrySeed;
    return getLazyModule<typeof BulkSearchViewType>('bulk-search');
  }, [toolRetrySeed]);
  const AboutManualView = useMemo(() => {
    void toolRetrySeed;
    return getLazyModule<typeof AboutManualViewType>('about-manual');
  }, [toolRetrySeed]);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [navGroupsOpen, setNavGroupsOpen] = useState<{
    workspace: boolean;
    business: boolean;
    additional: boolean;
    resources: boolean;
  }>({
    workspace: true,
    business: true,
    additional: true,
    resources: true,
  });
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const quickSearchRef = useRef<HTMLDivElement | null>(null);
  const profileRef = useRef<HTMLDivElement | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [sysLangTick, setSysLangTick] = useState(0);

  const effLang = useMemo(() => {
    void sysLangTick;
    return resolveLanguagePreference(settings.general?.language);
  }, [settings.general?.language, sysLangTick]);
  const copy = WEB_COPY[effLang];

  useEffect(() => {
    const onLangChange = () => setSysLangTick((n) => n + 1);
    window.addEventListener('languagechange', onLangChange);
    return () => window.removeEventListener('languagechange', onLangChange);
  }, []);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSidebarOpen(false);
        setQuickSearchOpen(false);
        setProfileOpen(false);
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (quickSearchRef.current && !quickSearchRef.current.contains(target)) {
        setQuickSearchOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('keydown', handleEsc);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleEsc);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const notify = useCallback((text: string) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const [gmpQuotaBanner, setGmpQuotaBanner] = useState<string | null>(null);
  useEffect(() => {
    const onQuota = (ev: Event) => {
      const detail = (ev as CustomEvent<{ message?: string }>).detail;
      setGmpQuotaBanner(
        detail?.message ||
          'Google Maps Platform API quota exceeded for this key. Switch to Free (No API Key) mode or use your own API key.'
      );
    };
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Sync HTML .dark class, v2 appearance tokens, and FeatureToggles utility classes
  useEffect(() => {
    const root = document.documentElement;
    applyAppearanceToDocument(settings);
    const activeScopeToolId =
      activeTool?.id ||
      (view === 'business-extractor'
        ? 'business-info-extractor'
        : view === 'b2b-enrichment'
        ? 'b2b-lead-enrichment'
        : view === 'email-verifier'
        ? 'email-verification-tool'
        : view === 'advanced-email-finder'
        ? 'advanced-email-finder'
        : view === 'excel-dedupe'
        ? 'advanced-excel-duplicate-remover'
        : view === 'identity-generator'
        ? 'advanced-identity-generator'
        : view === 'linkbridge-launcher'
        ? 'linkbridge-linkedin-launcher'
        : view === 'bulk-search'
        ? 'bulk-search'
        : null);
    const ft = resolveToolFeatureToggles(settings, activeScopeToolId);
    root.classList.toggle('hide-extra-save', ft.showSaveToWorkspaceBtn === false);
    root.classList.toggle('hide-extra-excel', ft.showCopyExcelBtn === false);
    root.classList.toggle('hide-extra-export', ft.showExportFileBtns === false);
    root.classList.toggle('hide-extra-filters', ft.showResultFilterBars === false);
    root.dataset.stripPlusPhone = ft.stripPlusFromPhoneCopy === false ? 'false' : 'true';
    savePersistedRoute(view, activeTool?.id || null);
  }, [settings, activeTool, view]);

  useEffect(() => {
    let isLocalizing = false;
    let debounceId: number | null = null;
    const targetLang = view === 'settings' ? 'en' : effLang;
    const runPass = () => {
      if (isLocalizing) return;
      isLocalizing = true;
      try {
        localizeWebDomTree(document.body, targetLang);
      } finally {
        isLocalizing = false;
      }
    };
    const t = window.setTimeout(runPass, 0);
    const observer =
      targetLang === 'bn' && typeof MutationObserver !== 'undefined'
        ? new MutationObserver(() => {
            if (isLocalizing) return;
            if (debounceId !== null) window.clearTimeout(debounceId);
            debounceId = window.setTimeout(runPass, 180);
          })
        : null;
    if (observer && document.body) {
      observer.observe(document.body, { childList: true, subtree: true });
    }
    return () => {
      window.clearTimeout(t);
      if (debounceId !== null) window.clearTimeout(debounceId);
      observer?.disconnect();
    };
  }, [effLang, view, activeTool, records.length, logs.length, searchQuery, sidebarOpen, profileOpen, packageModalOpen]);

  useEffect(() => {
    const syncFromStorage = () => {
      setSettings(loadSettings());
      setStats(loadStats());
    };
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === 'bikash_toolkit_settings_v1' || e.key === 'bikash_toolkit_stats_v1') {
        syncFromStorage();
      }
    };
    const onNavigateView = (ev: Event) => {
      const target = (ev as CustomEvent<string>).detail;
      if (target === 'overview' || target === 'launcher' || target === 'settings' || target === 'workspace') {
        setActiveTool(null);
        setView(target);
      }
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('toolkit:navigate-view', onNavigateView);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('toolkit:navigate-view', onNavigateView);
    };
  }, []);

  const refreshWorkspace = useCallback(async () => {
    const [allRecs, recentLogs] = await Promise.all([
      getAllRecords(),
      getActivityLogs(24),
    ]);
    setRecords(allRecs);
    setLogs(recentLogs);
    setBackups(loadBackupHistory());
  }, []);

  useEffect(() => {
    refreshWorkspace();
  }, [refreshWorkspace]);

  // Keyboard shortcuts: Ctrl+K / Cmd+K or '/' focuses Quick Search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickSearchOpen(true);
        document.getElementById('global-tool-search')?.focus();
        return;
      }
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        setQuickSearchOpen(true);
        document.getElementById('global-tool-search')?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const enabledTools = useMemo(
    () => TOOL_DEFINITIONS.filter((t) => settings.enabledTools[t.id] !== false),
    [settings.enabledTools]
  );

  const uniqueUrlCount = useMemo(() => {
    const set = new Set<string>();
    for (const r of records) {
      if (r.url) set.add(r.url.toLowerCase());
    }
    return set.size;
  }, [records]);

  const filteredLauncherTools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enabledTools
      .filter((t) => {
        if (categoryFilter !== 'All' && t.category !== categoryFilter) return false;
        if (q) {
          const loc = localizeTool(t, effLang);
          const locCat = localizeCategory(t.category, effLang);
          return (
            t.name.toLowerCase().includes(q) ||
            t.shortDesc.toLowerCase().includes(q) ||
            t.category.toLowerCase().includes(q) ||
            loc.name.toLowerCase().includes(q) ||
            loc.shortDesc.toLowerCase().includes(q) ||
            locCat.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .map((t) => localizeTool(t, effLang));
  }, [enabledTools, categoryFilter, searchQuery, effLang]);

  const recentHomeTools = useMemo(() => {
    const enabledMap = new Map(enabledTools.map((t) => [t.id, t]));
    const picked: ToolDefinition[] = [];
    const seen = new Set<string>();
    const pushId = (id: string) => {
      if (picked.length >= 5 || seen.has(id)) return;
      const t = enabledMap.get(id);
      if (t) {
        seen.add(id);
        picked.push(t);
      }
    };
    for (const id of stats.recentlyUsed || []) pushId(id);
    for (const id of [
      'business-info-extractor',
      'redirect-url-analyzer',
      'website-analyzer',
      'link-extractor',
      'social-profile-organizer',
    ]) {
      pushId(id);
    }
    for (const t of enabledTools) {
      if (picked.length >= 5) break;
      pushId(t.id);
    }
    return picked.slice(0, 5);
  }, [enabledTools, stats.recentlyUsed]);

  const topUsedTools = useMemo(() => {
    const fallbackOrder = [
      'business-info-extractor',
      'bulk-search',
      'linkbridge-linkedin-launcher',
      'email-verification-tool',
      'b2b-lead-enrichment',
    ];
    const counts = stats.toolUsageCounts || {};
    const recent = stats.recentlyUsed || [];
    return [...enabledTools].sort((a, b) => {
      const diff = (counts[b.id] || 0) - (counts[a.id] || 0);
      if (diff !== 0) return diff;
      const ra = recent.indexOf(a.id);
      const rb = recent.indexOf(b.id);
      if (ra !== -1 || rb !== -1) {
        if (ra === -1) return 1;
        if (rb === -1) return -1;
        return ra - rb;
      }
      const fa = fallbackOrder.indexOf(a.id);
      const fb = fallbackOrder.indexOf(b.id);
      if (fa !== -1 || fb !== -1) {
        if (fa === -1) return 1;
        if (fb === -1) return -1;
        return fa - fb;
      }
      return 0;
    });
  }, [enabledTools, stats.toolUsageCounts, stats.recentlyUsed]);

  const sidebarAdditionalTools = useMemo(
    () => topUsedTools.filter((t) => t.id !== 'business-info-extractor').slice(0, 3),
    [topUsedTools]
  );

  const activePageToolId = useMemo(() => {
    if (view === 'tool-page' && activeTool) return activeTool.id;
    return STANDALONE_TOOL_VIEW_TO_ID[view] || null;
  }, [view, activeTool]);

  const activeKeepAliveSlot = useMemo(
    () => makeKeepAliveSlot(view, activeTool),
    [view, activeTool]
  );

  // Maintain an LRU Keep-Alive pool (max 10 opened tools) so switching tools never unmounts or reloads them
  useEffect(() => {
    setKeepAliveSlots((prev) => {
      const enabledOnly = prev.filter((slot) => settings.enabledTools[slot.toolId] !== false);
      if (!activeKeepAliveSlot || settings.enabledTools[activeKeepAliveSlot.toolId] === false) {
        return enabledOnly.length === prev.length ? prev : enabledOnly;
      }
      const existingIdx = enabledOnly.findIndex((s) => s.key === activeKeepAliveSlot.key);
      if (existingIdx === enabledOnly.length - 1 && enabledOnly.length === prev.length) {
        return prev;
      }
      const withoutCurrent = enabledOnly.filter((s) => s.key !== activeKeepAliveSlot.key);
      const next = [...withoutCurrent, activeKeepAliveSlot];
      return next.length > MAX_KEEP_ALIVE_TOOLS ? next.slice(next.length - MAX_KEEP_ALIVE_TOOLS) : next;
    });
  }, [activeKeepAliveSlot, settings.enabledTools]);

  // Include active enabled slot synchronously so initial render / switch has zero flicker
  const renderedKeepAliveSlots = useMemo(() => {
    const enabledOnly = keepAliveSlots.filter((slot) => settings.enabledTools[slot.toolId] !== false);
    if (
      activeKeepAliveSlot &&
      settings.enabledTools[activeKeepAliveSlot.toolId] !== false &&
      !enabledOnly.some((s) => s.key === activeKeepAliveSlot.key)
    ) {
      const next = [...enabledOnly, activeKeepAliveSlot];
      return next.length > MAX_KEEP_ALIVE_TOOLS ? next.slice(next.length - MAX_KEEP_ALIVE_TOOLS) : next;
    }
    return enabledOnly;
  }, [keepAliveSlots, activeKeepAliveSlot, settings.enabledTools]);

  const topBarNextTool = useMemo(() => {
    if (!topUsedTools.length) return null;
    const raw = !activePageToolId
      ? topUsedTools[0]
      : topUsedTools.find((t) => t.id !== activePageToolId) || topUsedTools[0];
    return raw ? localizeTool(raw, effLang) : null;
  }, [topUsedTools, activePageToolId, effLang]);

  const activeToolDefinition = useMemo(() => {
    const found = activePageToolId
      ? TOOL_DEFINITIONS.find((t) => t.id === activePageToolId) || null
      : null;
    return found ? localizeTool(found, effLang) : null;
  }, [activePageToolId, effLang]);

  const quickSearchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const featureShortcuts = [
      {
        id: 'view-overview',
        label: copy.home,
        hint: effLang === 'bn' ? 'প্রধান ড্যাশবোর্ড ও পরিসংখ্যান' : 'Main command dashboard & KPIs',
        action: () => setView('overview'),
      },
      {
        id: 'view-launcher',
        label: effLang === 'bn' ? `সব ${enabledTools.length}টি টুল` : `All ${enabledTools.length} Tools`,
        hint: effLang === 'bn' ? 'সব টুলের ডিরেক্টরি দেখুন' : 'Browse full tool directory',
        action: () => setView('launcher'),
      },
      {
        id: 'view-workspace',
        label: copy.workspace,
        hint:
          effLang === 'bn'
            ? `${records.length}টি সংরক্ষিত রেকর্ড`
            : `${records.length} saved research records`,
        action: () => setView('workspace'),
      },
      {
        id: 'view-settings',
        label: effLang === 'bn' ? 'সেটিংস ও থিম স্টুডিও' : 'Settings & Theme Studio',
        hint:
          effLang === 'bn'
            ? 'থিম, ভাষা, AI সেটিংস ও ১২টি ক্যাটাগরি'
            : 'Themes, AI setting & 12 categories',
        action: () => setView('settings'),
      },
      {
        id: 'view-about',
        label: copy.userManual,
        hint: effLang === 'bn' ? 'সব টুলের ব্যবহার নির্দেশিকা' : 'Complete guide with all tool icons',
        action: () => setView('about'),
      },
    ];
    const matchedFeatures = q
      ? featureShortcuts.filter(
          (f) => f.label.toLowerCase().includes(q) || f.hint.toLowerCase().includes(q)
        )
      : featureShortcuts.slice(0, 3);
    const matchedTools = (q
      ? enabledTools.filter((t) => {
          const loc = localizeTool(t, effLang);
          const locCat = localizeCategory(t.category, effLang);
          return (
            t.name.toLowerCase().includes(q) ||
            t.shortDesc.toLowerCase().includes(q) ||
            t.category.toLowerCase().includes(q) ||
            t.id.toLowerCase().includes(q) ||
            loc.name.toLowerCase().includes(q) ||
            loc.shortDesc.toLowerCase().includes(q) ||
            locCat.toLowerCase().includes(q)
          );
        })
      : topUsedTools.slice(0, 5)
    ).map((t) => localizeTool(t, effLang));
    return {
      features: matchedFeatures,
      tools: matchedTools.slice(0, 8),
    };
  }, [searchQuery, enabledTools, topUsedTools, records.length, effLang, copy]);

  const homeMetrics = useMemo(() => {
    const counts = stats.toolUsageCounts || {};
    const usedIds = new Set<string>(
      Object.entries(counts)
        .filter(([, count]) => count > 0)
        .map(([id]) => id)
    );
    (stats.recentlyUsed || []).forEach((id) => usedIds.add(id));
    const toolsUsedCount = usedIds.size;

    const totalLogs = logs.length;
    const okLogs = logs.filter((l) => l.status === 'success').length;
    const successRate =
      totalLogs > 0 ? Math.round((okLogs / totalLogs) * 100) : stats.completedTasks > 0 ? 100 : 100;

    const storageInfo = getLocalStorageUsageBytes();
    const quotaBytes = 5 * 1024 * 1024;
    const storagePct = Math.min(100, Math.max(1, Math.round((storageInfo.totalBytes / quotaBytes) * 100)));
    const usedKb = Math.max(1, Math.round(storageInfo.totalBytes / 1024));

    const days: Array<{ key: string; label: string; count: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString(undefined, { weekday: 'short' });
      const recordMatches = records.filter((r) => r.collectedAt.slice(0, 10) === key).length;
      const taskCount = stats.dailyCounts?.[key] || 0;
      days.push({ key, label, count: Math.max(recordMatches, taskCount) });
    }
    const maxDay = Math.max(1, ...days.map((d) => d.count));

    return {
      toolsUsedCount,
      successRate,
      storagePct,
      usedKb,
      days,
      maxDay,
    };
  }, [stats, logs, records]);

  const favoriteToolIds = useMemo(
    () => settings.favoriteToolIds || [],
    [settings.favoriteToolIds]
  );

  const handleToggleFavorite = (toolId: string) => {
    const tool = TOOL_DEFINITIONS.find((t) => t.id === toolId);
    const cur = settings.favoriteToolIds || [];
    const exists = cur.includes(toolId);
    const nextFavs = exists ? cur.filter((id) => id !== toolId) : [...cur, toolId];
    const next = saveSettings({
      ...settings,
      favoriteToolIds: nextFavs,
    });
    setSettings(next);
    if (tool) {
      notify(exists ? `Removed ${tool.name} from Favorites.` : `Pinned ${tool.name} to Favorites.`);
    }
  };

  const handleQuickCycleTheme = () => {
    const curAp = settings.appearance || createDefaultSettings().appearance!;
    const currentId = resolveUiThemePreset(curAp.uiTheme).id;
    const idx = UI_THEME_PRESETS.findIndex((t) => t.id === currentId);
    const nextPreset = UI_THEME_PRESETS[(idx + 1) % UI_THEME_PRESETS.length];
    const next = saveSettings({
      ...settings,
      theme: nextPreset.mode,
      appearance: {
        ...curAp,
        themeMode: nextPreset.mode,
        uiTheme: nextPreset.id,
      },
    });
    setSettings(next);
    notify(`Theme switched to ${nextPreset.name}.`);
  };

  const handleUpdateSettings = (nextRaw: ToolkitSettings, message?: string) => {
    const next = saveSettings(nextRaw);
    setSettings(next);
    if (message) notify(message);
  };

  const handleToggleTheme = (theme: 'light' | 'dark') => {
    const curAp = settings.appearance || createDefaultSettings().appearance!;
    const nextUiTheme =
      theme === 'light'
        ? 'light-premium'
        : curAp.uiTheme && curAp.uiTheme !== 'light-premium'
          ? curAp.uiTheme
          : 'neon-blue';
    const next = saveSettings({
      ...settings,
      theme,
      appearance: {
        ...curAp,
        themeMode: theme,
        uiTheme: nextUiTheme,
      },
    });
    setSettings(next);
    notify(`Theme changed to ${theme === 'dark' ? 'Dark' : 'Light'} Mode.`);
  };

  const handleToggleFeature = (key: keyof FeatureToggles, value: boolean) => {
    const nextOverrides: ToolkitSettings['toolFeatureOverrides'] = {};
    if (settings.toolFeatureOverrides && key !== 'showHomeAnalytics') {
      for (const [tid, ov] of Object.entries(settings.toolFeatureOverrides)) {
        if (!ov) continue;
        const copy = { ...ov };
        delete copy[key];
        if (Object.keys(copy).length > 0) {
          nextOverrides[tid] = copy;
        }
      }
    } else if (settings.toolFeatureOverrides) {
      Object.assign(nextOverrides, settings.toolFeatureOverrides);
    }

    const next = saveSettings({
      ...settings,
      featureToggles: {
        ...DEFAULT_FEATURE_TOGGLES,
        ...(settings.featureToggles || {}),
        [key]: value,
      },
      toolFeatureOverrides: nextOverrides,
    });
    setSettings(next);
    notify(`Preference updated (${value ? 'Enabled' : 'Disabled'}).`);
  };

  const handleResetFeatureToggles = () => {
    const next = saveSettings({
      ...settings,
      featureToggles: { ...DEFAULT_FEATURE_TOGGLES },
      toolFeatureOverrides: {},
    });
    setSettings(next);
    notify('All interface and tool control toggles reset to default (ON).');
  };

  const handleToggleToolFeature = (toolId: string, key: ToolFeatureKey, value: boolean) => {
    const tool = TOOL_DEFINITIONS.find((t) => t.id === toolId);
    const currentOverrides = { ...(settings.toolFeatureOverrides || {}) };
    const nextToolOverride = { ...(currentOverrides[toolId] || {}), [key]: value };
    currentOverrides[toolId] = nextToolOverride;
    const next = saveSettings({
      ...settings,
      toolFeatureOverrides: currentOverrides,
    });
    setSettings(next);
    notify(`${tool ? tool.name : toolId}: setting updated (${value ? 'ON' : 'OFF'}).`);
  };

  const handleResetToolFeatures = (toolId: string) => {
    const tool = TOOL_DEFINITIONS.find((t) => t.id === toolId);
    const currentOverrides = { ...(settings.toolFeatureOverrides || {}) };
    delete currentOverrides[toolId];
    const next = saveSettings({
      ...settings,
      toolFeatureOverrides: currentOverrides,
    });
    setSettings(next);
    notify(`${tool ? tool.name : toolId}: restored to global button defaults.`);
  };

  const handleToggleTool = (toolId: string, enabled: boolean) => {
    const tool = TOOL_DEFINITIONS.find((t) => t.id === toolId);
    const next = saveSettings({
      ...settings,
      enabledTools: {
        ...settings.enabledTools,
        [toolId]: enabled,
      },
    });
    setSettings(next);
    if (tool) {
      notify(enabled ? tool.whenEnabled : tool.whenDisabled);
    }
  };

  const handleEnableAll = () => {
    const map: Record<string, boolean> = {};
    for (const t of TOOL_DEFINITIONS) map[t.id] = true;
    setSettings(saveSettings({ ...settings, enabledTools: map }));
    notify(`All ${TOOL_DEFINITIONS.length} research tools are now active and ready in the dashboard.`);
  };

  const handleDisableAll = () => {
    const map: Record<string, boolean> = {};
    for (const t of TOOL_DEFINITIONS) map[t.id] = false;
    setSettings(saveSettings({ ...settings, enabledTools: map }));
    notify('All tools have been disabled. Saved workspace records remain untouched.');
  };

  const handleRecordRun = async (toolId: string, summary: string, duplicatesDelta = 0) => {
    const tool = TOOL_DEFINITIONS.find((t) => t.id === toolId);
    const today = new Date().toISOString().slice(0, 10);
    const nextStats = saveStats({
      duplicatesRemoved: stats.duplicatesRemoved + duplicatesDelta,
      completedTasks: stats.completedTasks + 1,
      recentlyUsed: [toolId, ...stats.recentlyUsed.filter((id) => id !== toolId)].slice(0, 6),
      dailyCounts: {
        ...stats.dailyCounts,
        [today]: (stats.dailyCounts[today] || 0) + 1,
      },
      toolUsageCounts: {
        ...(stats.toolUsageCounts || {}),
        [toolId]: ((stats.toolUsageCounts && stats.toolUsageCounts[toolId]) || 0) + 1,
      },
    });
    setStats(nextStats);
    await addActivityLog({
      toolId,
      toolName: tool ? tool.name : toolId,
      status: 'success',
      summary,
    });
    await refreshWorkspace();
  };

  const handleSaveRecords = async (items: Array<Partial<WorkspaceRecord> & { title: string }>) => {
    const saved = await saveWorkspaceRecords(items);
    await refreshWorkspace();
    notify(`Saved ${saved.length} record(s) to Data Workspace.`);
  };

  const handleOpenToolById = (toolId: string) => {
    const tool = TOOL_DEFINITIONS.find((t) => t.id === toolId);
    if (!tool) return;
    if (settings.general?.extensionEnabled === false) {
      notify('Master Extension Switch is OFF in General Settings. Enable it to run tools.');
      return;
    }
    if (settings.enabledTools[tool.id] === false) {
      notify(tool.whenDisabled);
      return;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (tool.id === 'business-info-extractor') {
      setActiveTool(null);
      setView('business-extractor');
      return;
    }
    if (tool.id === 'b2b-lead-enrichment') {
      setActiveTool(null);
      setView('b2b-enrichment');
      return;
    }
    if (tool.id === 'email-verification-tool') {
      setActiveTool(null);
      setView('email-verifier');
      return;
    }
    if (tool.id === 'advanced-email-finder') {
      setActiveTool(null);
      setView('advanced-email-finder');
      return;
    }
    if (tool.id === 'advanced-excel-duplicate-remover') {
      setActiveTool(null);
      setView('excel-dedupe');
      return;
    }
    if (tool.id === 'advanced-identity-generator') {
      setActiveTool(null);
      setView('identity-generator');
      return;
    }
    if (tool.id === 'linkbridge-linkedin-launcher') {
      setActiveTool(null);
      setView('linkbridge-launcher');
      return;
    }
    if (tool.id === 'bulk-search') {
      setActiveTool(null);
      setView('bulk-search');
      return;
    }
    setActiveTool(tool);
    setView('tool-page');
  };

  const handleDownloadExtensionZip = () => {
    notify('Downloading Advance Toolkit Chrome Extension (.zip)...');
  };

  const toolHeading = (id: string, fallback: string) =>
    effLang === 'bn' && TOOL_BN[id]?.name ? TOOL_BN[id].name : fallback;

  const viewHeadings: Record<AppView, string> = {
    overview: effLang === 'bn' ? 'অ্যাডভান্স টুলকিট' : 'Advance Toolkit',
    launcher: copy.allTools,
    workspace: copy.workspace,
    about: effLang === 'bn' ? 'ব্যবহার নির্দেশিকা ও পরিচিতি' : 'About & User Manual',
    settings: effLang === 'bn' ? 'সেটিংস ও টুল ম্যানেজমেন্ট' : 'Settings & Tool Management',
    'business-extractor': toolHeading('business-info-extractor', 'Business info'),
    'b2b-enrichment': toolHeading('b2b-lead-enrichment', 'B2B Lead Enrichment'),
    'email-verifier': toolHeading('email-verification-tool', 'Email Verification Tool'),
    'advanced-email-finder': toolHeading('advanced-email-finder', 'Advanced Email Finder'),
    'excel-dedupe': toolHeading('advanced-excel-duplicate-remover', 'Advanced Excel Duplicate Remover'),
    'identity-generator': toolHeading('advanced-identity-generator', 'Fake name Generator'),
    'linkbridge-launcher': toolHeading('linkbridge-linkedin-launcher', 'LinkedIn in Android'),
    'bulk-search': toolHeading('bulk-search', 'Bulk Search'),
    'tool-page': activeTool
      ? localizeTool(activeTool, effLang).name
      : effLang === 'bn'
        ? 'টুল ওয়ার্কস্পেস'
        : 'Tool Workspace',
  };

  return (
    <div className="tk-shell min-h-screen flex transition-colors">
      {/* Slide-Over Popup Menu Backdrop */}
      <div
        aria-hidden={!sidebarOpen}
        onClick={() => setSidebarOpen(false)}
        className={`fixed inset-0 z-40 bg-slate-950/45 backdrop-blur-xs transition-opacity duration-200 ${
          sidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Slide-Over Glowing Cosmic Navigation Drawer */}
      {(() => {
        const isLightSidebar = settings.appearance?.uiTheme === 'light-premium';
        const rowBaseStyle = (active: boolean): React.CSSProperties =>
          active
            ? {
                background:
                  'linear-gradient(90deg, #0077ff 0%, #0095ff 55%, #06b6d4 100%)',
                border: '1.5px solid rgba(165,243,252,0.92)',
                boxShadow:
                  '0 0 20px rgba(0,153,255,0.65), inset 3px 0 0 #a5f3fc, inset 0 1px 0 rgba(255,255,255,0.4)',
                color: '#ffffff',
              }
            : isLightSidebar
            ? {
                background: 'rgba(255,255,255,0.88)',
                border: '1px solid rgba(56,189,248,0.35)',
                color: '#0f172a',
              }
            : {
                background:
                  'linear-gradient(90deg, rgba(6,15,44,0.88) 0%, rgba(9,20,54,0.72) 100%)',
                border: '1px solid rgba(56,189,248,0.32)',
                boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.06)',
                color: '#f1f5f9',
              };

        return (
          <aside
            aria-hidden={!sidebarOpen}
            className={`fixed inset-y-0 left-0 z-50 w-[308px] max-w-[88vw] flex flex-col px-3 py-3.5 overflow-hidden transition-transform duration-200 ease-out border-r ${
              sidebarOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full shadow-none'
            }`}
            style={{
              background: isLightSidebar
                ? 'radial-gradient(circle at 15% 6%, rgba(56,189,248,0.22), transparent 40%), radial-gradient(circle at 90% 90%, rgba(168,85,247,0.16), transparent 42%), linear-gradient(180deg, #f0f9ff 0%, #f8fafc 55%, #eef2ff 100%)'
                : 'radial-gradient(circle at 18% 4%, rgba(14,165,233,0.32), transparent 36%), radial-gradient(circle at 92% 10%, rgba(168,85,247,0.3), transparent 36%), radial-gradient(circle at 70% 96%, rgba(217,70,239,0.24), transparent 40%), linear-gradient(180deg, #030719 0%, #050a24 55%, #070620 100%)',
              borderColor: isLightSidebar ? 'rgba(56,189,248,0.45)' : 'rgba(56,189,248,0.5)',
              boxShadow: sidebarOpen
                ? isLightSidebar
                  ? '12px 0 40px rgba(15,23,42,0.16)'
                  : '0 0 38px rgba(14,165,233,0.35), 14px 0 44px rgba(0,0,0,0.75)'
                : 'none',
            }}
          >
            {/* Top Glowing Header Card */}
            <div
              className="relative rounded-2xl border p-2.5 mb-3 flex items-center justify-between gap-2 shrink-0 overflow-hidden"
              style={{
                background: isLightSidebar
                  ? 'linear-gradient(120deg, rgba(224,242,254,0.92), rgba(243,232,255,0.88))'
                  : 'linear-gradient(120deg, rgba(14,116,244,0.35) 0%, rgba(15,23,66,0.92) 55%, rgba(126,34,206,0.42) 100%)',
                borderColor: isLightSidebar ? 'rgba(56,189,248,0.55)' : 'rgba(56,189,248,0.72)',
                boxShadow: isLightSidebar
                  ? '0 4px 14px rgba(14,165,233,0.14)'
                  : '0 0 22px rgba(56,189,248,0.32), inset 0 1px 0 rgba(255,255,255,0.28)',
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setActiveTool(null);
                  setView('overview');
                  setSidebarOpen(false);
                }}
                aria-label="Go to Home"
                className="flex items-center gap-2.5 min-w-0 cursor-pointer bg-transparent border-0 p-0 text-left"
              >
                <div
                  className="rounded-xl p-0.5 shrink-0"
                  style={{
                    background: 'linear-gradient(135deg, rgba(56,189,248,0.6), rgba(217,70,239,0.55))',
                    boxShadow: '0 0 14px rgba(56,189,248,0.45)',
                  }}
                >
                  <BrandLogo size={40} />
                </div>
                <div className="min-w-0 leading-tight">
                  <div className="text-[16px] font-extrabold tracking-tight truncate">
                    <span className={isLightSidebar ? 'text-slate-900' : 'text-white'}>
                      {effLang === 'bn' ? 'অ্যাডভান্স ' : 'Advance '}
                    </span>
                    <span
                      style={{
                        background: 'linear-gradient(90deg, #22d3ee, #38bdf8)',
                        WebkitBackgroundClip: 'text',
                        WebkitTextFillColor: 'transparent',
                      }}
                    >
                      {effLang === 'bn' ? 'টুলকিট' : 'Toolkit'}
                    </span>
                  </div>
                  <div className={`text-[11px] font-semibold truncate ${isLightSidebar ? 'text-sky-700' : 'text-cyan-200/85'}`}>
                    {effLang === 'bn' ? 'রিসার্চ স্যুট' : 'Research Suite'}
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close navigation menu"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-bold text-white cursor-pointer shrink-0 whitespace-nowrap transition-transform hover:scale-105"
                style={{
                  background: isLightSidebar ? 'rgba(15,23,42,0.85)' : 'rgba(6,16,44,0.85)',
                  border: '1.5px solid rgba(96,165,250,0.85)',
                  boxShadow: '0 0 12px rgba(56,189,248,0.38)',
                }}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{copy.close}</span>
              </button>
            </div>

            {/* Scrollable Navigation Groups */}
            <nav className="flex-1 overflow-y-auto pr-0.5 space-y-2.5" aria-label="Main navigation">
              {/* STANDALONE HOME (Above Workspace) */}
              <button
                type="button"
                onClick={() => {
                  setActiveTool(null);
                  setView('overview');
                  setSidebarOpen(false);
                }}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-[13px] font-extrabold cursor-pointer transition-all hover:scale-[1.01]"
                style={rowBaseStyle(view === 'overview')}
              >
                <span className="flex items-center gap-2.5">
                  <Home className={`w-4 h-4 ${view === 'overview' ? 'text-white' : 'text-cyan-400'}`} />
                  <span>{copy.home}</span>
                </span>
                {view !== 'overview' && <ChevronRight className="w-4 h-4 opacity-70" />}
              </button>

              {/* GROUP 1: WORKSPACE */}
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => setNavGroupsOpen((s) => ({ ...s, workspace: !s.workspace }))}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl cursor-pointer transition-all hover:brightness-110"
                  style={{
                    background:
                      'linear-gradient(90deg, rgba(109,40,217,0.86) 0%, rgba(37,99,235,0.72) 60%, rgba(15,40,95,0.82) 100%)',
                    border: '1.5px solid rgba(167,139,250,0.85)',
                    boxShadow: '0 0 18px rgba(139,92,246,0.38), inset 0 1px 0 rgba(255,255,255,0.28)',
                  }}
                >
                  <span className="flex items-center gap-2.5 text-[13px] font-extrabold text-white">
                    <LayoutGrid className="w-4 h-4 text-white drop-shadow-[0_0_6px_rgba(255,255,255,0.6)]" />
                    <span>{effLang === 'bn' ? 'ওয়ার্কস্পেস' : 'Workspace'}</span>
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-white transition-transform duration-200 ${
                      navGroupsOpen.workspace ? 'rotate-0' : '-rotate-90'
                    }`}
                  />
                </button>

                {navGroupsOpen.workspace && (
                  <div className="space-y-1.5 pl-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setView('launcher');
                        setSidebarOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-bold cursor-pointer transition-all hover:scale-[1.01]"
                      style={rowBaseStyle(view === 'launcher')}
                    >
                      <span className="flex items-center gap-2.5">
                        <Wrench className={`w-4 h-4 ${view === 'launcher' ? 'text-white' : 'text-sky-400'}`} />
                        <span>{effLang === 'bn' ? 'টুল লঞ্চার' : 'Tool Launcher'}</span>
                      </span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        <span
                          className="min-w-[28px] px-2 py-0.5 rounded-full text-[11px] font-extrabold font-mono tabular-nums text-center text-white"
                          style={{
                            background: view === 'launcher' ? 'rgba(255,255,255,0.22)' : 'rgba(67,56,202,0.72)',
                            border: '1px solid rgba(165,180,252,0.45)',
                          }}
                        >
                          {enabledTools.length}
                        </span>
                        <ChevronRight className="w-4 h-4 opacity-80" />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setView('workspace');
                        setSidebarOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-bold cursor-pointer transition-all hover:scale-[1.01]"
                      style={rowBaseStyle(view === 'workspace')}
                    >
                      <span className="flex items-center gap-2.5">
                        <Database className={`w-4 h-4 ${view === 'workspace' ? 'text-white' : 'text-blue-400'}`} />
                        <span>{copy.workspace}</span>
                      </span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        <span
                          className="min-w-[28px] px-2 py-0.5 rounded-full text-[11px] font-extrabold font-mono tabular-nums text-center text-white"
                          style={{
                            background: view === 'workspace' ? 'rgba(255,255,255,0.22)' : 'rgba(67,56,202,0.72)',
                            border: '1px solid rgba(165,180,252,0.45)',
                          }}
                        >
                          {records.length}
                        </span>
                        <ChevronRight className="w-4 h-4 opacity-80" />
                      </span>
                    </button>
                  </div>
                )}
              </div>

              {/* GROUP 2: BUSINESS RESEARCH */}
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => setNavGroupsOpen((s) => ({ ...s, business: !s.business }))}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl cursor-pointer transition-all hover:brightness-110"
                  style={{
                    background:
                      'linear-gradient(90deg, rgba(5,150,105,0.88) 0%, rgba(16,185,129,0.68) 60%, rgba(6,78,59,0.88) 100%)',
                    border: '1.5px solid rgba(110,231,183,0.85)',
                    boxShadow: '0 0 18px rgba(16,185,129,0.38), inset 0 1px 0 rgba(255,255,255,0.28)',
                  }}
                >
                  <span className="flex items-center gap-2.5 text-[13px] font-extrabold text-white">
                    <Briefcase className="w-4 h-4 text-yellow-200 drop-shadow-[0_0_6px_rgba(253,224,71,0.6)]" />
                    <span>{copy.businessResearch}</span>
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-white transition-transform duration-200 ${
                      navGroupsOpen.business ? 'rotate-0' : '-rotate-90'
                    }`}
                  />
                </button>

                {navGroupsOpen.business && (
                  <div className="space-y-1.5 pl-0.5">
                    {enabledTools
                      .filter((t) => t.category === 'Business Research' && t.id !== 'advanced-email-finder')
                      .map((tool, tIdx) => {
                        const locTool = localizeTool(tool, effLang);
                        const isActiveTool =
                          activeTool?.id === tool.id ||
                          (tool.id === 'business-info-extractor' && view === 'business-extractor') ||
                          (tool.id === 'b2b-lead-enrichment' && view === 'b2b-enrichment');
                        const iconColors = [
                          '#22d3ee', '#38bdf8', '#4ade80', '#2dd4bf', '#34d399', '#60a5fa', '#22d3ee', '#a78bfa',
                        ];
                        return (
                          <button
                            key={tool.id}
                            type="button"
                            onClick={() => {
                              handleOpenToolById(tool.id);
                              setSidebarOpen(false);
                            }}
                            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[12.5px] font-semibold cursor-pointer transition-all hover:scale-[1.01]"
                            style={rowBaseStyle(isActiveTool)}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="shrink-0 flex items-center justify-center"
                                style={{ color: isActiveTool ? '#ffffff' : iconColors[tIdx % iconColors.length] }}
                              >
                                <ToolIcon toolId={tool.id} className="w-4 h-4" />
                              </span>
                              <span className="truncate">{locTool.name}</span>
                            </span>
                            <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-75" />
                          </button>
                        );
                      })}
                  </div>
                )}
              </div>

              {/* GROUP 3: ADDITIONAL TOOLS */}
              {sidebarAdditionalTools.length > 0 && (
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => setNavGroupsOpen((s) => ({ ...s, additional: !s.additional }))}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl cursor-pointer transition-all hover:brightness-110"
                    style={{
                      background:
                        'linear-gradient(90deg, rgba(8,145,178,0.85) 0%, rgba(14,116,144,0.7) 60%, rgba(12,74,110,0.88) 100%)',
                      border: '1.5px solid rgba(103,232,249,0.8)',
                      boxShadow: '0 0 16px rgba(6,182,212,0.34), inset 0 1px 0 rgba(255,255,255,0.24)',
                    }}
                  >
                    <span className="flex items-center gap-2.5 text-[13px] font-extrabold text-white">
                      <Zap className="w-4 h-4 text-yellow-300" />
                      <span>{copy.additionalTools}</span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-white transition-transform duration-200 ${
                        navGroupsOpen.additional ? 'rotate-0' : '-rotate-90'
                      }`}
                    />
                  </button>

                  {navGroupsOpen.additional && (
                    <div className="space-y-1.5 pl-0.5">
                      {sidebarAdditionalTools.map((tool) => {
                        const locTool = localizeTool(tool, effLang);
                        const isActiveTool = activePageToolId === tool.id;
                        return (
                          <button
                            key={tool.id}
                            type="button"
                            onClick={() => {
                              handleOpenToolById(tool.id);
                              setSidebarOpen(false);
                            }}
                            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[12.5px] font-semibold cursor-pointer transition-all hover:scale-[1.01]"
                            style={rowBaseStyle(isActiveTool)}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <span className="shrink-0" style={{ color: isActiveTool ? '#ffffff' : '#38bdf8' }}>
                                <ToolIcon toolId={tool.id} className="w-4 h-4" />
                              </span>
                              <span className="truncate">{locTool.name}</span>
                            </span>
                            <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-75" />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* GROUP 4: RESOURCES */}
              <div className="space-y-1.5 pb-1">
                <button
                  type="button"
                  onClick={() => setNavGroupsOpen((s) => ({ ...s, resources: !s.resources }))}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl cursor-pointer transition-all hover:brightness-110"
                  style={{
                    background:
                      'linear-gradient(90deg, rgba(194,65,12,0.82) 0%, rgba(168,85,247,0.68) 65%, rgba(88,28,135,0.85) 100%)',
                    border: '1.5px solid rgba(251,146,60,0.78)',
                    boxShadow: '0 0 16px rgba(249,115,22,0.28), inset 0 1px 0 rgba(255,255,255,0.22)',
                  }}
                >
                  <span className="flex items-center gap-2.5 text-[13px] font-extrabold text-white">
                    <BookOpen className="w-4 h-4 text-amber-200" />
                    <span>{effLang === 'bn' ? 'রিসোর্স' : 'Resources'}</span>
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-white transition-transform duration-200 ${
                      navGroupsOpen.resources ? 'rotate-0' : '-rotate-90'
                    }`}
                  />
                </button>

                {navGroupsOpen.resources && (
                  <div className="space-y-1.5 pl-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setView('about');
                        setSidebarOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-[12.5px] font-semibold cursor-pointer transition-all hover:scale-[1.01]"
                      style={rowBaseStyle(view === 'about')}
                    >
                      <span className="flex items-center gap-2.5">
                        <BookOpen className={`w-4 h-4 ${view === 'about' ? 'text-white' : 'text-amber-400'}`} />
                        <span>{copy.userManual}</span>
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 opacity-75" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPackageModalOpen(true);
                        setSidebarOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-[12.5px] font-semibold cursor-pointer transition-all hover:scale-[1.01]"
                      style={rowBaseStyle(false)}
                    >
                      <span className="flex items-center gap-2.5">
                        <FolderArchive className="w-4 h-4 text-fuchsia-400" />
                        <span>{effLang === 'bn' ? 'এক্সটেনশন প্যাকেজ' : 'Extension Package'}</span>
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 opacity-75" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setView('settings');
                        setSidebarOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-[12.5px] font-semibold cursor-pointer transition-all hover:scale-[1.01]"
                      style={rowBaseStyle(view === 'settings')}
                    >
                      <span className="flex items-center gap-2.5">
                        <Settings className={`w-4 h-4 ${view === 'settings' ? 'text-white' : 'text-cyan-400'}`} />
                        <span>{effLang === 'bn' ? 'সেটিংস ও টুলস' : 'Settings & Tools'}</span>
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 opacity-75" />
                    </button>
                  </div>
                )}
              </div>
            </nav>

            {/* Bottom Sticky Glowing Crown Footer Card */}
            <div
              className="mt-3 pt-0 shrink-0 rounded-2xl border px-3 py-2.5 flex items-center justify-between gap-2.5"
              style={{
                background: isLightSidebar
                  ? 'linear-gradient(120deg, rgba(224,242,254,0.92), rgba(243,232,255,0.9))'
                  : 'linear-gradient(120deg, rgba(6,16,44,0.92) 0%, rgba(18,28,74,0.88) 55%, rgba(88,28,135,0.52) 100%)',
                borderColor: isLightSidebar ? 'rgba(56,189,248,0.55)' : 'rgba(56,189,248,0.68)',
                boxShadow: isLightSidebar
                  ? '0 4px 14px rgba(14,165,233,0.12)'
                  : '0 0 20px rgba(56,189,248,0.28), inset 0 1px 0 rgba(255,255,255,0.22)',
              }}
            >
              <a
                href={OWNER_LINKEDIN_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2.5 min-w-0 flex-1 group"
              >
                <Crown className="w-6 h-6 text-amber-400 shrink-0 drop-shadow-[0_0_8px_rgba(250,204,21,0.65)]" />
                <div className="min-w-0 leading-tight">
                  <div className={`text-xs font-extrabold truncate group-hover:underline ${isLightSidebar ? 'text-slate-900' : 'text-white'}`}>
                    Advance Toolkit <span className={`font-semibold ${isLightSidebar ? 'text-slate-600' : 'text-cyan-200'}`}>v1.0.0</span>
                  </div>
                  <div className={`text-[11px] truncate ${isLightSidebar ? 'text-slate-600' : 'text-slate-200/85'}`}>
                    &copy; {OWNER_NAME}
                  </div>
                </div>
              </a>
              <span
                className="h-7 w-[1px] shrink-0"
                style={{ background: isLightSidebar ? 'rgba(56,189,248,0.4)' : 'rgba(56,189,248,0.55)' }}
              />
              <span
                aria-hidden="true"
                className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 pointer-events-none select-none"
                style={{
                  color: isLightSidebar ? '#0284c7' : '#38bdf8',
                  filter: 'drop-shadow(0 0 10px rgba(56,189,248,0.65))',
                }}
              >
                <Rocket className="w-5 h-5 -rotate-12" />
              </span>
            </div>
          </aside>
        );
      })()}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="tk-topbar h-16 backdrop-blur-md border-b px-4 lg:px-7 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen((o) => !o)}
              aria-label="Toggle navigation menu"
              aria-expanded={sidebarOpen}
              className="p-2 rounded-lg border border-[var(--tk-border)] bg-[var(--tk-surface)] text-[var(--tk-text)] hover:border-[var(--tk-border-glow)] transition-colors cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTool(null);
                setView('overview');
              }}
              aria-label="Go to Home"
              title="Advance Toolkit Home"
              className="shrink-0 cursor-pointer bg-transparent border-0 p-0 flex items-center hover:opacity-90 transition-opacity"
            >
              <BrandLogo size={28} />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              {activePageToolId || view === 'overview' ? (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTool(null);
                    setView('overview');
                  }}
                  className="text-[15px] font-extrabold text-[var(--tk-text)] whitespace-nowrap bg-transparent border-0 p-0 cursor-pointer"
                >
                  {effLang === 'bn' ? 'অ্যাডভান্স টুলকিট' : 'Advance Toolkit'}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTool(null);
                      setView('overview');
                    }}
                    className="hidden sm:inline font-semibold text-[var(--tk-text-muted)] hover:text-[var(--tk-text)] whitespace-nowrap bg-transparent border-0 p-0 cursor-pointer"
                  >
                    Advance Toolkit
                  </button>
                  <span aria-hidden="true" className="hidden sm:inline opacity-40">
                    /
                  </span>
                  <h1 className="text-[15px] font-bold truncate">
                    {viewHeadings[view]}
                  </h1>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-1 justify-end max-w-2xl">
            <div ref={quickSearchRef} className="relative flex-1 max-w-md hidden sm:block">
              <div className="tk-search-pill flex items-center gap-2 h-9 px-3.5 rounded-full">
                <Search className="w-3.5 h-3.5 text-[var(--tk-text-muted)] shrink-0" />
                <input
                  id="global-tool-search"
                  type="search"
                  value={searchQuery}
                  onFocus={() => setQuickSearchOpen(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setQuickSearchOpen(true);
                  }}
                  placeholder={copy.searchPlaceholder}
                  className="flex-1 min-w-0 bg-transparent text-xs text-[var(--tk-text)] placeholder:text-[var(--tk-text-muted)] focus:outline-none"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-semibold text-[var(--tk-text-muted)] hover:text-[var(--tk-text)] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    <span>{effLang === 'bn' ? 'পরিষ্কার' : 'Clear'}</span>
                  </button>
                ) : (
                  <kbd className="hidden lg:inline-block px-1.5 py-0.5 text-[10px] font-mono font-bold rounded border border-[var(--tk-border)] bg-[var(--tk-surface-subtle)] text-[var(--tk-text-muted)] shrink-0">
                    Ctrl + K
                  </kbd>
                )}
              </div>

              {quickSearchOpen && (
                <div className="tk-card absolute top-full left-0 right-0 mt-2 shadow-2xl p-2 z-50 max-h-96 overflow-y-auto space-y-2">
                  {quickSearchMatches.tools.length > 0 && (
                    <div>
                      <div className="px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-wider text-[var(--tk-text-muted)]">
                        {searchQuery.trim()
                          ? effLang === 'bn'
                            ? 'মিলে যাওয়া টুলস'
                            : 'Matching Tools'
                          : effLang === 'bn'
                            ? 'দ্রুত টুলস'
                            : 'Quick Tools'}
                      </div>
                      <div className="space-y-0.5">
                        {quickSearchMatches.tools.map((tool) => (
                          <button
                            key={tool.id}
                            type="button"
                            onClick={() => {
                              setQuickSearchOpen(false);
                              handleOpenToolById(tool.id);
                            }}
                            className="w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl hover:bg-[var(--tk-surface-subtle)] text-left cursor-pointer transition-colors"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <GlowingToolBadge toolId={tool.id} accentColor={tool.accentColor} size="sm" />
                              <div className="min-w-0">
                                <div className="text-xs font-bold truncate">
                                  {tool.name}
                                </div>
                                <div className="text-[11px] text-[var(--tk-text-muted)] truncate">
                                  {localizeCategory(tool.category, effLang)} · {tool.shortDesc}
                                </div>
                              </div>
                            </div>
                            <ArrowRight className="w-3.5 h-3.5 text-[var(--tk-accent)] shrink-0" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {quickSearchMatches.features.length > 0 && (
                    <div className="pt-1 border-t border-[var(--tk-border)]">
                      <div className="px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-wider text-[var(--tk-text-muted)]">
                        Features &amp; Settings
                      </div>
                      <div className="space-y-0.5">
                        {quickSearchMatches.features.map((feat) => (
                          <button
                            key={feat.id}
                            type="button"
                            onClick={() => {
                              setQuickSearchOpen(false);
                              feat.action();
                            }}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl hover:bg-[var(--tk-surface-subtle)] text-left cursor-pointer transition-colors"
                          >
                            <div>
                              <div className="text-xs font-semibold">
                                {feat.label}
                              </div>
                              <div className="text-[10.5px] text-[var(--tk-text-muted)]">
                                {feat.hint}
                              </div>
                            </div>
                            <ArrowRight className="w-3 h-3 text-[var(--tk-accent)] shrink-0" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {quickSearchMatches.tools.length === 0 && quickSearchMatches.features.length === 0 && (
                    <div className="py-6 text-center text-xs text-[var(--tk-text-muted)]">
                      No matching tools or settings found for &ldquo;{searchQuery}&rdquo;.
                    </div>
                  )}
                </div>
              )}
            </div>

            {(() => {
              const dsEnabled = settings.dataSaver ? settings.dataSaver.enabled !== false : Boolean(settings.performance?.dataSavingMode);
              const dsOffline = dsEnabled && Boolean(settings.dataSaver?.offlineFirstMode);
              return (
                <button
                  type="button"
                  onClick={() => {
                    const baseDs = settings.dataSaver || createDefaultSettings().dataSaver!;
                    const nextEnabled = !dsEnabled;
                    try { sessionStorage.removeItem('tk_web_psu_cache_v1'); } catch { /* ignore */ }
                    const nextDs = {
                      ...baseDs,
                      enabled: nextEnabled,
                      profile: (nextEnabled ? 'balanced' : 'standard') as typeof baseDs.profile,
                      maxHtmlKb: nextEnabled ? 64 : 320,
                      maxFbHeadKb: nextEnabled ? 48 : 128,
                      forceHttpCache: false,
                      autoCacheSessionUrls: false,
                      robotsCacheEnabled: false,
                      offlineFirstMode: false,
                      maxParallelRequests: nextEnabled ? 1 : 2,
                    };
                    const nextPerf = { ...(settings.performance || createDefaultSettings().performance!), dataSavingMode: nextEnabled };
                    handleUpdateSettings(
                      { ...settings, dataSaver: nextDs, performance: nextPerf },
                      nextEnabled ? 'Data Saver turned On.' : 'Data Saver turned Off.'
                    );
                  }}
                  aria-pressed={dsEnabled}
                  title={dsEnabled ? 'Data Saver: On' : 'Data Saver: Off'}
                  className={`inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-xl border text-xs font-extrabold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                    dsOffline
                      ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                      : dsEnabled
                      ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                      : 'border-[var(--tk-border)] bg-[var(--tk-surface)] text-[var(--tk-text-muted)] hover:border-[var(--tk-border-glow)]'
                  }`}
                >
                  <ShieldCheck className={`w-3.5 h-3.5 shrink-0 ${dsEnabled ? 'text-emerald-300' : 'text-slate-400'}`} />
                  <span className="hidden md:inline">
                    {dsEnabled ? 'Data Saver On' : 'Data Saver Off'}
                  </span>
                </button>
              );
            })()}

            <button
              type="button"
              onClick={handleQuickCycleTheme}
              title={`Theme: ${resolveUiThemePreset(settings.appearance?.uiTheme).name} (click to cycle)`}
              aria-label="Switch workspace theme"
              className={`${activePageToolId ? 'hidden sm:flex' : 'flex'} w-9 h-9 rounded-xl border border-[var(--tk-border)] bg-[var(--tk-surface)] text-[var(--tk-text)] hover:border-[var(--tk-border-glow)] items-center justify-center transition-colors cursor-pointer shrink-0`}
            >
              {settings.theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-blue-600" />
              )}
            </button>

            <div ref={profileRef} className={`relative ${activePageToolId ? 'hidden sm:block' : 'block'}`}>
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                aria-label="Owner menu"
                aria-expanded={profileOpen}
                className="flex items-center gap-1.5 pl-1 pr-2 py-1 rounded-full border border-[var(--tk-border)] bg-[var(--tk-surface)] hover:border-[var(--tk-border-glow)] transition-colors cursor-pointer shrink-0"
              >
                <ProfileAvatarBadge size={28} />
                <ChevronDown className="w-3.5 h-3.5 text-[var(--tk-text-muted)] hidden sm:block" />
              </button>

              {profileOpen && (
                <div className="tk-card absolute right-0 top-full mt-2 w-60 shadow-2xl p-2 z-50 space-y-1 text-[var(--tk-text)]">
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      setActiveTool(null);
                      setView('workspace');
                    }}
                    className="w-full flex items-center gap-2.5 text-left px-2.5 py-2 rounded-lg text-xs font-bold hover:bg-[var(--tk-surface-subtle)] cursor-pointer whitespace-nowrap transition-colors"
                  >
                    <Database className="w-4 h-4 text-violet-400 shrink-0" />
                    <span className="flex-1 whitespace-nowrap">{effLang === 'bn' ? 'ওয়ার্কস্পেস' : 'Workspace'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      setActiveTool(null);
                      setCategoryFilter('Business Research');
                      setView('launcher');
                    }}
                    className="w-full flex items-center gap-2.5 text-left px-2.5 py-2 rounded-lg text-xs font-bold hover:bg-[var(--tk-surface-subtle)] cursor-pointer whitespace-nowrap transition-colors"
                  >
                    <Briefcase className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="truncate">{effLang === 'bn' ? 'বিজনেস রিসার্চ' : 'Business Research'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      setActiveTool(null);
                      setCategoryFilter('Link Research');
                      setView('launcher');
                    }}
                    className="w-full flex items-center gap-2.5 text-left px-2.5 py-2 rounded-lg text-xs font-bold hover:bg-[var(--tk-surface-subtle)] cursor-pointer whitespace-nowrap transition-colors"
                  >
                    <Zap className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span className="truncate">{effLang === 'bn' ? 'অতিরিক্ত টুলস' : 'Additional Tools'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      setActiveTool(null);
                      setView('about');
                    }}
                    className="w-full flex items-center gap-2.5 text-left px-2.5 py-2 rounded-lg text-xs font-bold hover:bg-[var(--tk-surface-subtle)] cursor-pointer whitespace-nowrap transition-colors"
                  >
                    <BookOpen className="w-4 h-4 text-amber-400 shrink-0" />
                    <span className="truncate">{effLang === 'bn' ? 'রিসোর্স' : 'Resources'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      setActiveTool(null);
                      setView('settings');
                    }}
                    className="w-full flex items-center gap-2.5 text-left px-2.5 py-2 rounded-lg text-xs font-bold hover:bg-[var(--tk-surface-subtle)] cursor-pointer whitespace-nowrap transition-colors"
                  >
                    <Settings className="w-4 h-4 text-sky-400 shrink-0" />
                    <span className="truncate">{effLang === 'bn' ? 'সেটিংস ও টুলস' : 'Settings & Tools'}</span>
                  </button>
                </div>
              )}
            </div>
            {activePageToolId && (
              <button
                type="button"
                onClick={() => {
                  setActiveTool(null);
                  setView('launcher');
                }}
                aria-label={effLang === 'bn' ? 'সব টুলে ফিরে যান' : 'Back to All Tools'}
                title={effLang === 'bn' ? 'সব টুলে ফিরে যান' : 'Back to All Tools'}
                className="inline-flex items-center gap-2 px-4 py-2 sm:px-5 sm:py-2 rounded-full border border-cyan-400/75 bg-gradient-to-r from-[#062a5e] via-[#133b94] to-[#4c1d95] text-white text-sm font-extrabold tracking-wide shadow-[0_0_18px_rgba(34,211,238,0.34)] hover:brightness-115 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-cyan-200 shrink-0" />
                <span>{effLang === 'bn' ? 'ফিরুন' : 'Back'}</span>
              </button>
            )}
          </div>
        </header>

        {/* Google Maps Demo Key Quota Exceeded Banner (Case A) */}
        {gmpQuotaBanner && (
          <div className="sticky top-0 z-40 px-4 py-2.5 bg-amber-500 text-slate-950 text-xs font-semibold flex flex-wrap items-center justify-between gap-2 shadow-md border-b border-amber-600">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span className="truncate">{gmpQuotaBanner}</span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-bold hover:opacity-80"
              >
                Quota Docs
              </a>
              <button
                type="button"
                onClick={() => setGmpQuotaBanner(null)}
                className="p-0.5 rounded hover:bg-amber-600/30 cursor-pointer"
                aria-label="Dismiss quota banner"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Viewport */}
        <main className="flex-1 px-2 py-3 sm:p-5 lg:p-6 w-full max-w-none space-y-4 sm:space-y-5">
          {activePageToolId && topBarNextTool && (
            <div className="tk-card px-4 py-2.5 flex items-center justify-end gap-3 shadow-xs">
              <button
                type="button"
                onClick={() => handleOpenToolById(topBarNextTool.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border border-[var(--tk-nav-active-border)] bg-[var(--tk-nav-active-bg)] text-[var(--tk-nav-active-text)] hover:brightness-110 transition-all cursor-pointer"
              >
                <span>
                  {effLang === 'bn' ? 'সর্বাধিক ব্যবহৃত:' : 'Most Used:'} {topBarNextTool.name}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {view === 'overview' && (
            <div className="home-canvas-aura space-y-4 sm:space-y-5">
              {/* Top Advance Smart Tool Search Bar */}
              <HomeAdvanceSearchBar
                tools={TOOL_DEFINITIONS}
                onOpenTool={(id) => handleOpenToolById(id)}
                language={settings.general?.language}
              />

              {/* Section B: Futuristic Hero Banner with Explore All Tools CTA */}
              <HeroBannerCarousel
                uiTheme={settings.appearance?.uiTheme}
                customBanner={settings.appearance?.customBanner}
                offlineAssetsOnly={settings.appearance?.offlineAssetsOnly !== false}
                language={settings.general?.language}
                onExploreTools={() => {
                  setCategoryFilter('All');
                  setView('launcher');
                }}
              />

              {/* Section C: Short Compact Quick Statistics Strip */}
              <HomeQuickStatsStrip
                totalToolsCount={TOOL_DEFINITIONS.length}
                activeToolsCount={enabledTools.length}
                recordsCount={records.length}
                toolsUsedCount={homeMetrics.toolsUsedCount}
                uniqueUrlCount={uniqueUrlCount}
                successRate={homeMetrics.successRate}
                completedTasks={stats.completedTasks}
              />

              {/* 2-Panel Command Row: Quick Access · Top Tools Snapshot */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                {/* 1. Quick Access */}
                <div className="lg:col-span-4 tk-glass-panel p-4 flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold flex items-center gap-2">
                      <Zap className="w-4 h-4 text-amber-500" />
                      Quick Access
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setCategoryFilter('All');
                        setView('launcher');
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--tk-accent)] hover:underline cursor-pointer"
                    >
                      View All <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2.5">
                    {[
                      { label: 'B2B Research', cat: 'Business Research' as ToolCategory, toolId: 'business-info-extractor', accent: '#2563EB' },
                      { label: 'Website Tools', cat: 'Website Research' as ToolCategory, toolId: 'website-analyzer', accent: '#059669' },
                      { label: 'URL Tools', cat: 'Link Research' as ToolCategory, toolId: 'link-extractor', accent: '#7C3AED' },
                      { label: 'Data Tools', cat: 'Data Management' as ToolCategory, toolId: 'excel-data-cleaner', accent: '#D97706' },
                    ].map((tile) => (
                      <button
                        key={tile.cat}
                        type="button"
                        onClick={() => {
                          setCategoryFilter(tile.cat);
                          setView('launcher');
                        }}
                        className="tk-card-subtle group hover:border-[var(--tk-border-glow)] hover:-translate-y-0.5 p-3 flex flex-col items-center text-center gap-2 transition-all cursor-pointer"
                      >
                        <GlowingToolBadge toolId={tile.toolId} accentColor={tile.accent} size="md" />
                        <span className="text-[11px] font-bold leading-tight">
                          {tile.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* 2. Top Tools Matrix */}
                <div className="lg:col-span-8 tk-glass-panel p-4 flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold flex items-center gap-2">
                      <LayoutGrid className="w-4 h-4 text-[var(--tk-accent)]" />
                      Top Tools
                    </h3>
                    <button
                      type="button"
                      onClick={() => setView('launcher')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--tk-accent)] hover:underline cursor-pointer"
                    >
                      View All <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {topUsedTools.slice(0, 7).map((rawTool) => {
                      const tool = localizeTool(rawTool, effLang);
                      return (
                        <button
                          key={tool.id}
                          type="button"
                          onClick={() => handleOpenToolById(tool.id)}
                          title={tool.name}
                          className="tk-card-subtle group hover:border-[var(--tk-border-glow)] p-2.5 flex flex-col items-center gap-1.5 transition-all cursor-pointer"
                        >
                          <GlowingToolBadge toolId={tool.id} accentColor={tool.accentColor} size="sm" />
                          <span className="text-[10.5px] font-semibold truncate w-full text-center">
                            {tool.name}
                          </span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setView('launcher')}
                      className="tk-card-subtle hover:border-[var(--tk-border-glow)] p-2.5 flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer"
                    >
                      <div className="w-8 h-8 rounded-lg bg-[var(--tk-surface)] border border-[var(--tk-border)] text-[var(--tk-text-muted)] flex items-center justify-center">
                        <MoreHorizontal className="w-4 h-4" />
                      </div>
                      <span className="text-[10.5px] font-semibold text-[var(--tk-text-muted)] truncate w-full text-center">
                        {copy.moreTools}
                      </span>
                    </button>
                  </div>
                </div>
              </section>

              {/* Section E: Favorite Tools Section */}
              <HomeFavoritesSection
                tools={enabledTools}
                favoriteIds={favoriteToolIds}
                onOpenTool={handleOpenToolById}
                onToggleFavorite={handleToggleFavorite}
                onBrowseTools={() => {
                  setCategoryFilter('All');
                  setView('launcher');
                }}
              />

              {/* Preserved Recent 5 Tools Strip */}
              <section className="tk-glass-panel p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <h2 className="text-sm sm:text-base font-extrabold tracking-tight">
                      Recently Used Tools
                    </h2>
                    <p className="text-xs text-[var(--tk-text-muted)]">
                      Quick access to your 5 most recent research tools.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setView('launcher')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[var(--tk-accent)] border border-[var(--tk-border)] bg-[var(--tk-surface-subtle)] hover:border-[var(--tk-border-glow)] transition-colors cursor-pointer"
                  >
                    View All {enabledTools.length} Tools
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {recentHomeTools.length === 0 ? (
                  <div className="p-6 tk-card-subtle text-center text-xs text-[var(--tk-text-muted)]">
                    No active tools available. Enable tools inside Settings.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    {recentHomeTools.map((rawTool) => {
                      const tool = localizeTool(rawTool, effLang);
                      const isFav = favoriteToolIds.includes(tool.id);
                      return (
                        <div
                          key={tool.id}
                          className="tk-tool-card group relative p-3.5 flex flex-col justify-between gap-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenToolById(tool.id)}
                              className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <GlowingToolBadge toolId={tool.id} accentColor={tool.accentColor} size="sm" />
                              <div className="min-w-0 flex-1">
                                <div className="text-[10px] font-medium text-[var(--tk-text-muted)] truncate">
                                  {localizeCategory(tool.category, effLang)}
                                </div>
                                <div className="text-[13px] font-bold truncate group-hover:text-[var(--tk-accent)] transition-colors">
                                  {tool.name}
                                </div>
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleFavorite(tool.id)}
                              aria-label={isFav ? `Unpin ${tool.name}` : `Pin ${tool.name} to favorites`}
                              className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                                isFav ? 'text-amber-400' : 'text-[var(--tk-text-muted)] hover:text-amber-400'
                              }`}
                            >
                              <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-amber-400' : ''}`} />
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleOpenToolById(tool.id)}
                            className="text-left space-y-2 cursor-pointer"
                          >
                            <p className="text-[11px] text-[var(--tk-text-muted)] line-clamp-2 leading-relaxed">
                              {tool.shortDesc}
                            </p>

                            <div className="flex items-center justify-between pt-2 border-t border-[var(--tk-border)] text-[11px] font-semibold text-[var(--tk-accent)]">
                              <span>Open</span>
                              <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                            </div>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Lower Insights: Analytics & Workspace/Storage Overview + Recent Activity (6 Themes) */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                {settings.featureToggles?.showHomeAnalytics !== false && (
                  <div className="lg:col-span-7 flex">
                    <div className="w-full">
                      <HomeAnalyticsSection
                        days={homeMetrics.days}
                        records={records}
                        onViewDetails={() => {
                          setWorkspaceCategory('All');
                          setView('workspace');
                        }}
                      />
                    </div>
                  </div>
                )}

                <div className={`${settings.featureToggles?.showHomeAnalytics !== false ? 'lg:col-span-5' : 'lg:col-span-12'} flex`}>
                  <div className="w-full">
                    <HomeWorkspaceOverviewSection
                      storagePct={homeMetrics.storagePct}
                      usedKb={homeMetrics.usedKb}
                      recordsCount={records.length}
                      autoSaveEnabled={settings.general?.autoSaveResults !== false}
                      backups={backups}
                      onOpenSettings={() => setView('settings')}
                      onOpenWorkspace={() => {
                        setWorkspaceCategory('All');
                        setView('workspace');
                      }}
                      onOpenExporter={() => handleOpenToolById('csv-exporter')}
                    />
                  </div>
                </div>
              </section>

              {/* Section F: Recent Activity (6 Separate Selectable Themes) placed in lower section */}
              <RecentActivityCard
                logs={logs}
                recentActivityTheme={settings.appearance?.recentActivityTheme}
                uiTheme={settings.appearance?.uiTheme}
                onOpenTool={(toolId) => handleOpenToolById(toolId)}
                onViewAll={() => {
                  setWorkspaceCategory('All');
                  setView('workspace');
                }}
                onExploreTools={() => {
                  setCategoryFilter('All');
                  setView('launcher');
                }}
                className="w-full"
              />
            </div>
          )}

          {/* Keep-Alive Tool Host: keeps up to 10 recently opened tools mounted in memory (0 ms, 0 MB on switch) */}
          {renderedKeepAliveSlots.map((slot) => {
            const isSlotActive = activeKeepAliveSlot?.key === slot.key;
            const slotToolDef = TOOL_DEFINITIONS.find((t) => t.id === slot.toolId) || null;
            const slotLocalized = slotToolDef ? localizeTool(slotToolDef, effLang) : null;
            const slotRetry = slotRetrySeeds[slot.key] || 0;

            return (
              <div
                key={slot.key}
                className={isSlotActive ? 'block' : 'hidden'}
                aria-hidden={!isSlotActive}
              >
                <ViewErrorBoundary
                  resetKey={`${slot.key}:${slotRetry}`}
                  toolName={slotLocalized?.name || slot.toolId}
                  toolId={slot.toolId}
                  onRetry={() => {
                    const modKey = VIEW_TO_MODULE_KEY[slot.viewName];
                    if (modKey) resetLazyModule(modKey);
                    toolLoadingManager.setStatus(slot.toolId, 'INITIALIZING', { incrementAttempt: true });
                    setSlotRetrySeeds((prev) => ({ ...prev, [slot.key]: (prev[slot.key] || 0) + 1 }));
                    setToolRetrySeed((s) => s + 1);
                  }}
                  onBackHome={() => {
                    setActiveTool(null);
                    setView('overview');
                  }}
                >
                  <Suspense
                    fallback={
                      isSlotActive ? (
                        <div className="tk-card p-8 text-center space-y-2 border border-[var(--tk-border)]">
                          <div className="w-6 h-6 rounded-full border-2 border-cyan-400/30 border-t-cyan-400 animate-spin mx-auto" />
                          <div className="text-xs font-bold text-[var(--tk-text)]">
                            Loading {slotLocalized?.name || slot.toolId}...
                          </div>
                          <div className="text-[11px] text-[var(--tk-text-muted)]">
                            Loading once and keeping cached in memory for instant reuse.
                          </div>
                        </div>
                      ) : null
                    }
                  >
                    {isSlotActive && <ToolReadyMarker toolId={slot.toolId} />}

                    {slot.viewName === 'business-extractor' && (
                      <ReviewFinderToolFrame
                        toolId="business-info-extractor"
                        title={TOOL_DEFINITIONS.find((t) => t.id === 'business-info-extractor')?.name || 'Business info'}
                        subtitle={TOOL_DEFINITIONS.find((t) => t.id === 'business-info-extractor')?.shortDesc || 'Business Research'}
                        footerText="Business Research"
                        hideBackButton
                        language={effLang}
                      >
                        <BusinessInfoExtractorView
                          settings={settings}
                          onSaveRecords={handleSaveRecords}
                          onRecordRun={handleRecordRun}
                          onNotify={notify}
                          onClose={() => setView('overview')}
                          onBackToTools={() => setView('launcher')}
                          onOpenSettings={() => setView('settings')}
                          guardRun={(toolId, fn) => executeToolGuarded(toolId, settings, fn)}
                        />
                      </ReviewFinderToolFrame>
                    )}

                    {slot.viewName === 'b2b-enrichment' && (
                      <ReviewFinderToolFrame
                        toolId="b2b-lead-enrichment"
                        title={TOOL_DEFINITIONS.find((t) => t.id === 'b2b-lead-enrichment')?.name || 'B2B Lead Enrichment'}
                        subtitle={TOOL_DEFINITIONS.find((t) => t.id === 'b2b-lead-enrichment')?.shortDesc || 'Business Research'}
                        footerText="Business Research"
                        hideBackButton
                        language={effLang}
                      >
                        <B2BEnrichmentToolView
                          settings={settings}
                          onSaveRecords={handleSaveRecords}
                          onRecordRun={handleRecordRun}
                          onNotify={notify}
                          onBackToTools={() => setView('launcher')}
                          onOpenSettings={() => setView('settings')}
                          guardRun={(toolId, fn) => executeToolGuarded(toolId, settings, fn)}
                        />
                      </ReviewFinderToolFrame>
                    )}

                    {slot.viewName === 'email-verifier' && (
                      <ReviewFinderToolFrame
                        toolId="email-verification-tool"
                        title={TOOL_DEFINITIONS.find((t) => t.id === 'email-verification-tool')?.name || 'Email Verification Tool'}
                        subtitle={TOOL_DEFINITIONS.find((t) => t.id === 'email-verification-tool')?.shortDesc || 'Data Verification'}
                        footerText="Data Verification"
                        hideBackButton
                        language={effLang}
                      >
                        <EmailVerifierToolView
                          onSaveRecords={handleSaveRecords}
                          onRecordRun={handleRecordRun}
                          onNotify={notify}
                          onBackToTools={() => setView('launcher')}
                          guardRun={(toolId, fn) => executeToolGuarded(toolId, settings, fn)}
                        />
                      </ReviewFinderToolFrame>
                    )}

                    {slot.viewName === 'advanced-email-finder' && (
                      <ReviewFinderToolFrame
                        toolId="advanced-email-finder"
                        title={TOOL_DEFINITIONS.find((t) => t.id === 'advanced-email-finder')?.name || 'Advanced Email Finder'}
                        subtitle={TOOL_DEFINITIONS.find((t) => t.id === 'advanced-email-finder')?.shortDesc || 'Business Research'}
                        footerText="Business Research"
                        hideBackButton
                        language={effLang}
                      >
                        <AdvancedEmailFinderView
                          settings={settings}
                          onSaveRecords={handleSaveRecords}
                          onRecordRun={handleRecordRun}
                          onNotify={notify}
                          onBackToTools={() => setView('launcher')}
                          onOpenSettings={() => setView('settings')}
                          guardRun={(toolId, fn) => executeToolGuarded(toolId, settings, fn)}
                        />
                      </ReviewFinderToolFrame>
                    )}

                    {slot.viewName === 'excel-dedupe' && (
                      <ReviewFinderToolFrame
                        toolId="advanced-excel-duplicate-remover"
                        title={TOOL_DEFINITIONS.find((t) => t.id === 'advanced-excel-duplicate-remover')?.name || 'Excel Duplicate Remover'}
                        subtitle={TOOL_DEFINITIONS.find((t) => t.id === 'advanced-excel-duplicate-remover')?.shortDesc || 'Data Cleaning'}
                        footerText="Data Cleaning"
                        hideBackButton
                        language={effLang}
                      >
                        <ExcelDuplicateRemoverView
                          onRecordRun={handleRecordRun}
                          onNotify={notify}
                          onBackToTools={() => setView('launcher')}
                          guardRun={(toolId, fn) => executeToolGuarded(toolId, settings, fn)}
                        />
                      </ReviewFinderToolFrame>
                    )}

                    {slot.viewName === 'identity-generator' && (
                      <ReviewFinderToolFrame
                        toolId="advanced-identity-generator"
                        title={TOOL_DEFINITIONS.find((t) => t.id === 'advanced-identity-generator')?.name || 'Fake name Generator'}
                        subtitle={TOOL_DEFINITIONS.find((t) => t.id === 'advanced-identity-generator')?.shortDesc || 'Data Tools'}
                        footerText="Data Tools"
                        hideBackButton
                        language={effLang}
                      >
                        <IdentityGeneratorView
                          onRecordRun={handleRecordRun}
                          onNotify={notify}
                          onBackToTools={() => setView('launcher')}
                          guardRun={(toolId, fn) => executeToolGuarded(toolId, settings, fn)}
                        />
                      </ReviewFinderToolFrame>
                    )}

                    {slot.viewName === 'linkbridge-launcher' && (
                      <ReviewFinderToolFrame
                        toolId="linkbridge-linkedin-launcher"
                        title={TOOL_DEFINITIONS.find((t) => t.id === 'linkbridge-linkedin-launcher')?.name || 'LinkedIn in Android'}
                        subtitle={TOOL_DEFINITIONS.find((t) => t.id === 'linkbridge-linkedin-launcher')?.shortDesc || 'Link Utilities'}
                        footerText="Link Utilities"
                        hideBackButton
                        language={effLang}
                      >
                        <LinkBridgeView
                          onRecordRun={handleRecordRun}
                          onNotify={notify}
                          onBackToTools={() => setView('launcher')}
                          guardRun={(toolId, fn) => executeToolGuarded(toolId, settings, fn)}
                        />
                      </ReviewFinderToolFrame>
                    )}

                    {slot.viewName === 'bulk-search' && (
                      <ReviewFinderToolFrame
                        toolId="bulk-search"
                        title={TOOL_DEFINITIONS.find((t) => t.id === 'bulk-search')?.name || 'Bulk Search'}
                        subtitle={TOOL_DEFINITIONS.find((t) => t.id === 'bulk-search')?.shortDesc || 'Link Utilities'}
                        footerText="Link Utilities"
                        onBackHome={() => setView('overview')}
                        onBackToTools={() => setView('launcher')}
                        language={effLang}
                      >
                        <BulkSearchView
                          onSaveRecords={handleSaveRecords}
                          onRecordRun={handleRecordRun}
                          onNotify={notify}
                          guardRun={(toolId, fn) => executeToolGuarded(toolId, settings, fn)}
                        />
                      </ReviewFinderToolFrame>
                    )}

                    {slot.viewName === 'tool-page' && slotToolDef && (
                      <ToolRunnerModal
                        tool={slotToolDef}
                        settings={settings}
                        workspaceRecords={records}
                        onClose={() => {
                          setActiveTool(null);
                          setView('overview');
                        }}
                        onBackToTools={() => {
                          setActiveTool(null);
                          setView('launcher');
                        }}
                        onOpenSettings={() => {
                          setActiveTool(null);
                          setView('settings');
                        }}
                        onSaveRecords={handleSaveRecords}
                        onRecordRun={handleRecordRun}
                        onNotify={notify}
                        guardRun={(toolId, fn) => executeToolGuarded(toolId, settings, fn)}
                      />
                    )}
                  </Suspense>
                </ViewErrorBoundary>
              </div>
            );
          })}

          {/* Disabled notice when the currently active tool (standalone or tool-page) is turned off in Settings */}
          {activeKeepAliveSlot &&
            settings.enabledTools[activeKeepAliveSlot.toolId] === false && (
              <section className="tk-card p-10 text-center space-y-3">
                <Lock className="w-8 h-8 text-slate-400 mx-auto" />
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {activeToolDefinition?.name || 'Tool'} Disabled in Settings
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  {activeToolDefinition?.whenDisabled ||
                    'Enable this tool from Settings to restore execution.'}
                </p>
                <div className="flex items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setView('settings')}
                    className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 cursor-pointer"
                  >
                    Open Settings
                  </button>
                  <ToolNavButtons onBackHome={() => setView('overview')} onBackToTools={() => setView('launcher')} compact />
                </div>
              </section>
            )}

          {!activeKeepAliveSlot && (
            <ViewErrorBoundary
              resetKey={`${view}:${toolRetrySeed}`}
              toolName={view === 'settings' ? 'Settings' : view === 'workspace' ? 'Data Workspace' : view === 'about' ? 'About & Manual' : undefined}
              toolId={view}
              onRetry={() => {
                const modKey = VIEW_TO_MODULE_KEY[view];
                if (modKey) resetLazyModule(modKey);
                setToolRetrySeed((s) => s + 1);
              }}
              onBackHome={() => {
                setActiveTool(null);
                setView('overview');
              }}
            >
              <Suspense
                fallback={
                  <div className="tk-card p-8 text-center space-y-2 border border-[var(--tk-border)]">
                    <div className="w-6 h-6 rounded-full border-2 border-cyan-400/30 border-t-cyan-400 animate-spin mx-auto" />
                    <div className="text-xs font-bold text-[var(--tk-text)]">
                      Loading {view}...
                    </div>
                    <div className="text-[11px] text-[var(--tk-text-muted)]">
                      Preparing interface locally — you will stay on this route.
                    </div>
                  </div>
                }
              >
                <ToolReadyMarker toolId={view} />

          {view === 'launcher' && (
            <section className="space-y-3.5 sm:space-y-4 w-full max-w-full overflow-x-clip">
              {/* All Tools Directory Cosmic Header Card */}
              <div className="tk-at-hero px-4 py-4 sm:px-6 sm:py-5">
                <div className="relative z-10 flex items-center gap-3.5 sm:gap-5">
                  <div className="tk-at-logo-box w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center shrink-0">
                    <BrandLogo size={42} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-2xl sm:text-3xl font-black tracking-tight leading-tight">
                      {effLang === 'bn' ? (
                        <>
                          সব <span className="tk-at-title-accent">টুল</span>
                        </>
                      ) : (
                        <>
                          All <span className="tk-at-title-accent">Tools</span>
                        </>
                      )}
                    </h2>
                    <p
                      className="text-xs sm:text-sm mt-0.5 leading-snug"
                      style={{ color: 'var(--tk-at-hero-sub)' }}
                    >
                      {effLang === 'bn'
                        ? `${enabledTools.length}টি সক্রিয় রিসার্চ, ভেরিফিকেশন ও অটোমেশন টুল এক্সপ্লোর করুন।`
                        : `Explore ${enabledTools.length} active research, verification & automation tools.`}
                    </p>
                  </div>
                </div>
              </div>

              {/* Glowing Pill Search Bar (Real registered tool filtering) */}
              <div className="tk-at-search flex items-center gap-2.5 h-11 sm:h-12 px-4 w-full">
                <Search className="w-4 h-4 shrink-0 opacity-80" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={effLang === 'bn' ? 'টুল খুঁজুন...' : 'Search tools...'}
                  aria-label="Search tools"
                  className="flex-1 min-w-0 bg-transparent text-sm focus:outline-none"
                />
                {searchQuery.trim().length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label={effLang === 'bn' ? 'সার্চ মুছুন' : 'Clear search'}
                    title={effLang === 'bn' ? 'সার্চ মুছুন' : 'Clear search'}
                    className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Horizontally Scrollable Category Filter Tabs + Accurate Counter */}
              <div className="space-y-2.5">
                <div
                  className="tk-at-tabs-scroll"
                  role="tablist"
                  aria-label="Tool category filter"
                >
                  {(
                    [
                      { id: 'All', icon: LayoutGrid },
                      { id: 'Link Research', icon: Link2 },
                      { id: 'Website Research', icon: Globe },
                      { id: 'Business Research', icon: Briefcase },
                      { id: 'Data Management', icon: Database },
                      { id: 'Security & Auth', icon: ShieldCheck },
                    ] as const
                  ).map(({ id: cat, icon: TabIcon }) => {
                    const isActive = categoryFilter === cat;
                    const label =
                      cat === 'All'
                        ? `${localizeCategory(cat, effLang)} (${enabledTools.length})`
                        : localizeCategory(cat, effLang);
                    return (
                      <button
                        key={cat}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => setCategoryFilter(cat)}
                        className={`tk-at-tab ${isActive ? 'is-active' : ''}`}
                      >
                        <TabIcon
                          className={`w-4 h-4 shrink-0 ${
                            isActive ? 'text-white' : 'tk-at-cat-label'
                          }`}
                        />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="tk-at-counter inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11.5px] font-semibold tabular-nums">
                    {effLang === 'bn'
                      ? `মোট ${enabledTools.length}টির মধ্যে ${filteredLauncherTools.length}টি টুল দেখানো হচ্ছে`
                      : `Showing ${filteredLauncherTools.length} of ${enabledTools.length} tools`}
                  </div>
                  {(searchQuery.trim().length > 0 || categoryFilter !== 'All') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setCategoryFilter('All');
                      }}
                      className="text-[11.5px] font-semibold tk-at-cat-label hover:underline cursor-pointer"
                    >
                      {effLang === 'bn' ? 'ফিল্টার রিসেট' : 'Reset filters'}
                    </button>
                  )}
                </div>
              </div>

              {/* Tool Cards Grid (Mobile full-width 1-col, Tablet 2-col, Desktop 3-col) */}
              {filteredLauncherTools.length === 0 ? (
                <div className="tk-at-card p-8 sm:p-12 text-center space-y-3">
                  <div className="w-12 h-12 mx-auto rounded-2xl tk-at-arrow-btn flex items-center justify-center">
                    <Search className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-extrabold tk-at-card-title">
                    {effLang === 'bn'
                      ? 'আপনার সার্চ বা ফিল্টার অনুযায়ী কোনো টুল মেলেনি'
                      : 'No Tools Match Your Search'}
                  </h3>
                  <p className="text-xs tk-at-card-desc max-w-md mx-auto">
                    {effLang === 'bn'
                      ? 'অন্য নাম লিখে খুঁজুন অথবা সব টুল দেখতে ফিল্টার রিসেট করুন।'
                      : 'Try another keyword, clear your search, or check disabled tools in Settings.'}
                  </p>
                  <div className="flex items-center justify-center gap-2.5 flex-wrap pt-1">
                    {(searchQuery.trim().length > 0 || categoryFilter !== 'All') && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setCategoryFilter('All');
                        }}
                        className="tk-at-tab is-active px-4 py-2 text-xs font-bold"
                      >
                        {effLang === 'bn' ? 'সব টুল দেখান' : 'Show All Tools'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setView('settings')}
                      className="tk-at-tab px-4 py-2 text-xs font-semibold"
                    >
                      {effLang === 'bn' ? 'সেটিংস খুলুন' : 'Open Settings'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-3.5">
                  {filteredLauncherTools.map((tool) => {
                    const isFav = favoriteToolIds.includes(tool.id);
                    return (
                      <div
                        key={tool.id}
                        className="tk-at-card group px-3.5 py-3.5 sm:px-4 sm:py-4 flex items-center gap-3.5 min-w-0"
                      >
                        {/* Clickable Icon + Info Area -> Opens Existing Tool */}
                        <button
                          type="button"
                          onClick={() => handleOpenToolById(tool.id)}
                          className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <GlowingToolBadge
                            toolId={tool.id}
                            accentColor={tool.accentColor}
                            size="lg"
                            className="tk-at-icon-lg"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] font-bold tk-at-cat-label truncate leading-tight">
                              {localizeCategory(tool.category, effLang)}
                            </div>
                            <h3 className="text-[15px] sm:text-base font-extrabold tk-at-card-title leading-snug mt-0.5 truncate">
                              {tool.name}
                            </h3>
                            <p className="text-[12px] tk-at-card-desc leading-snug mt-0.5 line-clamp-2">
                              {tool.shortDesc}
                            </p>
                          </div>
                        </button>

                        {/* Favorite Star + Quick-Open Arrow */}
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleFavorite(tool.id);
                            }}
                            aria-label={isFav ? `Remove ${tool.name} from favorites` : `Pin ${tool.name} to favorites`}
                            title={isFav ? 'Pinned in Favorites' : 'Pin to Favorites'}
                            className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                              isFav
                                ? 'text-amber-400 bg-amber-500/15 hover:bg-amber-500/25'
                                : 'tk-at-fav-btn'
                            }`}
                          >
                            <Star className={`w-4.5 h-4.5 ${isFav ? 'fill-amber-400 text-amber-400' : ''}`} />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenToolById(tool.id)}
                            aria-label={`Open ${tool.name}`}
                            className="tk-at-arrow-btn w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer"
                          >
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {view === 'workspace' && (
            <DataWorkspaceView
              records={records}
              initialCategory={workspaceCategory}
              onUpdateRecord={async (rec) => {
                await updateWorkspaceRecord(rec);
                await refreshWorkspace();
              }}
              onDeleteRecords={async (ids) => {
                await deleteWorkspaceRecords(ids);
                await refreshWorkspace();
                notify(`Deleted ${ids.length} record(s).`);
              }}
              onRestoreBackup={async (restored) => {
                await saveWorkspaceRecords(restored);
                await refreshWorkspace();
                notify(`Restored ${restored.length} record(s) into IndexedDB.`);
              }}
              onDeduplicateWorkspace={async (dupIds) => {
                await deleteWorkspaceRecords(dupIds);
                await handleRecordRun(
                  'duplicate-url-remover',
                  `Removed ${dupIds.length} duplicate record(s) from Data Workspace`,
                  dupIds.length
                );
                notify(`Removed ${dupIds.length} duplicate URL record(s).`);
              }}
              onOpenTool={handleOpenToolById}
              onNotify={notify}
            />
          )}

          {view === 'about' && (
            <AboutManualView
              onOpenTool={handleOpenToolById}
              onOpenLauncher={() => setView('launcher')}
            />
          )}

          {view === 'settings' && (
            <SettingsView
              settings={settings}
              stats={stats}
              logs={logs}
              recordsCount={records.length}
              onUpdateSettings={handleUpdateSettings}
              onToggleTheme={handleToggleTheme}
              onToggleTool={handleToggleTool}
              onToggleFeature={handleToggleFeature}
              onResetFeatureToggles={handleResetFeatureToggles}
              onToggleToolFeature={handleToggleToolFeature}
              onResetToolFeatures={handleResetToolFeatures}
              onEnableAll={handleEnableAll}
              onDisableAll={handleDisableAll}
              onResetAllSettings={() => {
                const reset = saveSettings(createDefaultSettings());
                setSettings(reset);
                notify('All extension settings reset to clean defaults.');
              }}
              onClearLogs={async (toolId) => {
                await clearActivityLogs(toolId);
                await refreshWorkspace();
                notify(toolId ? `Cleared logs for ${toolId}.` : 'All activity logs cleared.');
              }}
              onClearWorkspaceRecords={async () => {
                await clearAllWorkspaceRecords();
                await refreshWorkspace();
                notify('Cleared all records from Data Workspace.');
              }}
              onNotify={notify}
            />
          )}
          </Suspense>
          </ViewErrorBoundary>
          )}
        </main>

        {/* Quiet Single-Side Copyright Footer */}
        <footer className="bg-[var(--tk-surface)] border-t border-[var(--tk-border)] px-6 py-4 flex flex-wrap items-center justify-start gap-x-3 gap-y-1 text-xs text-[var(--tk-text-muted)]">
          <a
            href={OWNER_LINKEDIN_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-[var(--tk-accent)] transition-colors"
          >
            {COPYRIGHT_NOTICE}
          </a>
          <span aria-hidden="true" className="opacity-40">·</span>
          <a
            href={OWNER_LINKEDIN_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-medium text-[var(--tk-accent)] hover:underline"
          >
            <span>Owner &amp; Developer: {OWNER_NAME}</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </footer>
      </div>

      {/* Extension Package & Install Modal */}
      {packageModalOpen && (
        <ViewErrorBoundary
          resetKey={`pkg-open:${toolRetrySeed}`}
          toolName="Extension Package"
          toolId="extension-package"
          onRetry={() => {
            resetLazyModule('extension-package');
            setToolRetrySeed((s) => s + 1);
          }}
          onBackHome={() => setPackageModalOpen(false)}
        >
          <Suspense fallback={null}>
            <ExtensionPackageModal
              open={packageModalOpen}
              onClose={() => setPackageModalOpen(false)}
              onDownloadZip={handleDownloadExtensionZip}
            />
          </Suspense>
        </ViewErrorBoundary>
      )}

      {/* Subtle Offline Cached Indicator (zero extra MB) */}
      {isOffline && (
        <div
          role="status"
          className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600/95 border border-amber-300/40 px-3 py-1.5 text-[11px] font-bold text-white shadow-lg"
        >
          <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
          Offline — Cached tools active (0 KB used)
        </div>
      )}

      {/* Toast Notifications */}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto flex items-start justify-between gap-3 bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-xs text-slate-800 dark:text-slate-100 shadow-lg"
          >
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
              <span>{t.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              aria-label="Dismiss notification"
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-semibold text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
            >
              <X className="w-3 h-3" />
              <span>{effLang === 'bn' ? 'বন্ধ' : 'Close'}</span>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
