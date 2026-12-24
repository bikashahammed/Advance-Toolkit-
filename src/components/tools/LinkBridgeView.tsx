import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  GitFork,
  Layers,
  MapPin,
  Settings,
  Smartphone,
  Trash2,
} from 'lucide-react';
import {
  BulkLinkedInRow,
  BulkLinkedInSummary,
  DEFAULT_LINKBRIDGE_SETTINGS,
  LinkBridgeActivityState,
  LinkBridgeParsedResult,
  LinkBridgeSettings,
  PreferredLaunchMethod,
  SelfTestScenarioResult,
  buildAndroidIntentUrl,
  buildLinkedInDeepLink,
  deriveDisplayNameFromUrl,
  detectBrowserEnvironment,
  extractHandleFromUrl,
  formatSingleColumnExcelText,
  processBulkLinkedInInputs,
  processSingleLinkedInInput,
  runEngineSelfTests,
} from '../../lib/linkbridge';
import { buildCsvString, buildXlsxBytes } from '../../lib/xlsxExporter';
import { getEffectiveBatchSize, loadSettings } from '../../lib/storage';
import { ToolNavButtons } from './ToolNavHeader';
import { ToolProgressBar } from './ToolProgressBar';

const LB_SETTINGS_KEY = 'linkbridge_settings_v1';
const LB_ACTIVITY_KEY = 'linkbridge_activity_v1';

const DEFAULT_ACTIVITY: LinkBridgeActivityState = {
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

interface LinkBridgeViewProps {
  onRecordRun: (toolId: string, summary: string, duplicatesDelta?: number) => Promise<void>;
  onNotify: (msg: string) => void;
  onBackToTools: () => void;
  guardRun: <T>(toolId: string, fn: () => Promise<T>) => Promise<T>;
}

type LbTab = 'converter' | 'redirect' | 'activity' | 'settings';

function getInitials(name?: string, fallback = 'LI'): string {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  if (parts.length === 1 && parts[0].length >= 2) return parts[0].slice(0, 2).toUpperCase();
  return fallback;
}

interface PreviewApiProfile {
  inputUrl: string;
  finalUrl: string;
  displayName?: string;
  headline?: string;
  location?: string;
  avatarUrl?: string;
  profileLoaded?: boolean;
  exists?: 'working' | 'not_found' | 'unknown';
}

export function LinkBridgeView({
  onRecordRun,
  onNotify,
  onBackToTools,
  guardRun,
}: LinkBridgeViewProps) {
  const toolId = 'linkbridge-linkedin-launcher';
  const env = useMemo(() => detectBrowserEnvironment(), []);

  const [tab, setTab] = useState<LbTab>('converter');
  const [settings, setSettings] = useState<LinkBridgeSettings>(() => {
    try {
      const raw = localStorage.getItem(LB_SETTINGS_KEY);
      return raw ? { ...DEFAULT_LINKBRIDGE_SETTINGS, ...JSON.parse(raw) } : DEFAULT_LINKBRIDGE_SETTINGS;
    } catch {
      return DEFAULT_LINKBRIDGE_SETTINGS;
    }
  });
  const [activity, setActivity] = useState<LinkBridgeActivityState>(() => {
    try {
      const raw = localStorage.getItem(LB_ACTIVITY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          totals: { ...DEFAULT_ACTIVITY.totals, ...(parsed.totals || {}) },
          recent: Array.isArray(parsed.recent) ? parsed.recent : [],
        };
      }
    } catch {
      // Ignore
    }
    return DEFAULT_ACTIVITY;
  });

  // Unified 1-to-Bulk state
  const [bulkText, setBulkText] = useState('');
  const [bulkRows, setBulkRows] = useState<BulkLinkedInRow[]>([]);
  const [bulkSummary, setBulkSummary] = useState<BulkLinkedInSummary | null>(null);
  const [bulkFilter, setBulkFilter] = useState<'all' | 'profiles' | 'companies' | 'invalid'>('all');
  const [bulkSearch, setBulkSearch] = useState('');
  const [isLoadingProfiles, setIsLoadingProfiles] = useState(false);
  const [loadPct, setLoadPct] = useState(0);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  // Redirect state
  const [redirectInput, setRedirectInput] = useState('');
  const [resolvingRedirect, setResolvingRedirect] = useState(false);
  const [redirectProfile, setRedirectProfile] = useState<LinkBridgeParsedResult | null>(null);

  // Self test state
  const [testResults, setTestResults] = useState<SelfTestScenarioResult[] | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(LB_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore
    }
  }, [settings]);

  // Live instant parsing preview before full picture fetch
  useEffect(() => {
    const raw = bulkText.trim();
    if (!raw) {
      setBulkRows([]);
      setBulkSummary(null);
      return;
    }
    const timer = setTimeout(() => {
      const res = processBulkLinkedInInputs(raw, {
        autoCleanTracking: settings.autoCleanTracking,
        removeDuplicates: settings.removeDuplicates,
        bulkLimit: settings.bulkLimit,
        includeFallbackInIntent: settings.preferredMethod !== 'intent-primary',
      });
      setBulkRows(res.rows);
      setBulkSummary(res.summary);
    }, 150);
    return () => clearTimeout(timer);
  }, [bulkText, settings.autoCleanTracking, settings.removeDuplicates, settings.bulkLimit, settings.preferredMethod]);

  const appendActivity = (entry: {
    mode: string;
    summary: string;
    status: string;
    target: string;
    delta?: Partial<LinkBridgeActivityState['totals']>;
  }) => {
    setActivity((prev) => {
      const next: LinkBridgeActivityState = {
        totals: {
          processed: prev.totals.processed + (entry.delta?.processed || 0),
          valid: prev.totals.valid + (entry.delta?.valid || 0),
          invalid: prev.totals.invalid + (entry.delta?.invalid || 0),
          duplicatesRemoved: prev.totals.duplicatesRemoved + (entry.delta?.duplicatesRemoved || 0),
          launchAttempts: prev.totals.launchAttempts + (entry.delta?.launchAttempts || 0),
          observableSwitches: prev.totals.observableSwitches + (entry.delta?.observableSwitches || 0),
        },
        recent: [
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            timestamp: new Date().toISOString(),
            mode: entry.mode,
            summary: entry.summary,
            status: entry.status,
            target: entry.target.slice(0, 140),
          },
          ...prev.recent,
        ].slice(0, 60),
      };
      try {
        localStorage.setItem(LB_ACTIVITY_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const copyText = async (text: string, label: string) => {
    if (!text) return onNotify('Nothing available to copy.');
    try {
      await navigator.clipboard.writeText(text);
      onNotify(`${label} copied.`);
    } catch {
      onNotify('Clipboard access blocked.');
    }
  };

  const triggerDownload = (filename: string, content: BlobPart, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const getPreferredHref = (row: LinkBridgeParsedResult, override?: PreferredLaunchMethod): string => {
    if (!row.cleanUrl) return '#';
    const method = override || settings.preferredMethod || 'intent-fallback';
    if (!env.isAndroid) return row.cleanUrl;
    if (method === 'https-universal') return row.cleanUrl;
    if (method === 'deep-link') return row.deepLinkUrl || buildLinkedInDeepLink(row.cleanUrl) || row.cleanUrl;
    if (method === 'intent-primary') return buildAndroidIntentUrl(row.cleanUrl, { includeFallback: false }) || row.cleanUrl;
    return buildAndroidIntentUrl(row.cleanUrl, { includeFallback: true }) || row.cleanUrl;
  };

  const logProfileClick = (row: LinkBridgeParsedResult, actionLabel: string) => {
    appendActivity({
      mode: env.isAndroid ? 'Android Profile Tap' : 'Desktop Profile Open',
      summary: `${actionLabel}: ${row.displayName || row.handle || row.cleanUrl}`,
      status: 'opened',
      target: row.cleanUrl,
      delta: { launchAttempts: 1, observableSwitches: env.isAndroid ? 1 : 0 },
    });
    void onRecordRun(toolId, `Opened LinkedIn profile ${row.displayName || row.cleanUrl}`).catch(() => {});
  };

  const enrichRowsWithProfileCards = async (rows: BulkLinkedInRow[]): Promise<BulkLinkedInRow[]> => {
    const candidates = rows.filter((r) => r.valid || r.needsNetworkRedirectResolution);
    if (!candidates.length) return rows;

    const urls = candidates.map((r) => (r.valid && r.cleanUrl ? r.cleanUrl : r.original));
    const metaMap = new Map<string, PreviewApiProfile>();
    const chunkSize = Math.max(5, Math.min(25, getEffectiveBatchSize(loadSettings(), toolId)));
    setLoadPct(12);

    for (let i = 0; i < urls.length; i += chunkSize) {
      const batch = urls.slice(i, i + chunkSize);
      try {
        const resp = await fetch('/api/linkedin-profile-preview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ urls: batch }),
        });
        const json = await resp.json();
        if (json?.ok && Array.isArray(json.profiles)) {
          for (const p of json.profiles as PreviewApiProfile[]) {
            if (p.inputUrl) metaMap.set(p.inputUrl, p);
            if (p.finalUrl) metaMap.set(p.finalUrl, p);
          }
        }
      } catch {
        // Fallback gracefully to normalized URL cards
      }
      setLoadPct(Math.min(100, Math.round(((i + batch.length) / urls.length) * 100)));
    }

    return rows.map((row) => {
      const hit = metaMap.get(row.cleanUrl) || metaMap.get(row.original);
      if (!hit) {
        return row.valid ? row : { ...row, verifyStatus: 'not_found' as const };
      }

      let nextRow = { ...row };
      if (hit.finalUrl && row.needsNetworkRedirectResolution) {
        const reParsed = processSingleLinkedInInput(hit.finalUrl, {
          autoCleanTracking: settings.autoCleanTracking,
          includeFallbackInIntent: settings.preferredMethod !== 'intent-primary',
        });
        if (reParsed.valid) {
          nextRow = {
            ...nextRow,
            ...reParsed,
            needsNetworkRedirectResolution: false,
          };
        }
      }

      if (hit.exists === 'not_found') {
        nextRow.valid = false;
        nextRow.verifyStatus = 'not_found';
        nextRow.status = 'Not Found';
        nextRow.statusKind = 'invalid';
        nextRow.cleanUrl = '';
        nextRow.profileLoaded = false;
        nextRow.avatarUrl = '';
        nextRow.reason = 'LinkedIn URL did not resolve to an active profile (Not Found).';
        return nextRow;
      }

      if (hit.profileLoaded || hit.exists === 'working') {
        nextRow.verifyStatus = 'working';
        nextRow.displayName = hit.displayName || nextRow.displayName || deriveDisplayNameFromUrl(nextRow.cleanUrl);
        nextRow.headline = hit.headline || nextRow.headline || '';
        nextRow.location = hit.location || nextRow.location || '';
        nextRow.avatarUrl = hit.avatarUrl || '';
        nextRow.profileLoaded = Boolean(hit.profileLoaded);
        nextRow.handle = extractHandleFromUrl(nextRow.cleanUrl);
      }
      return nextRow;
    });
  };

  const handleLoadProfiles = async (textOverride?: string) => {
    const source = textOverride ?? bulkText;
    if (!source.trim()) return onNotify('Paste 1 or more LinkedIn URLs first.');
    setIsLoadingProfiles(true);
    setBrokenImages({});
    try {
      await guardRun(toolId, async () => {
        const res = processBulkLinkedInInputs(source, {
          autoCleanTracking: settings.autoCleanTracking,
          removeDuplicates: settings.removeDuplicates,
          bulkLimit: settings.bulkLimit,
          includeFallbackInIntent: settings.preferredMethod !== 'intent-primary',
        });
        setBulkRows(res.rows);
        setBulkSummary(res.summary);

        const enriched = await enrichRowsWithProfileCards(res.rows);
        const validRows = enriched.filter((r) => r.valid && r.verifyStatus !== 'not_found');
        const notFoundCount = enriched.filter((r) => !r.valid || r.verifyStatus === 'not_found').length;
        const nextSummary: BulkLinkedInSummary = {
          ...res.summary,
          validCount: validRows.length,
          invalidCount: notFoundCount,
          profileCount: validRows.filter((r) => r.isLinkedInProfile).length,
          companyCount: validRows.filter((r) => r.urlType === 'Company Page').length,
        };
        setBulkRows(enriched);
        setBulkSummary(nextSummary);

        appendActivity({
          mode: enriched.length === 1 ? 'Single Profile Check' : 'Bulk Profile Check',
          summary: `Verified ${validRows.length} working, ${notFoundCount} Not Found.`,
          status: 'loaded',
          target: validRows[0]?.displayName || validRows[0]?.cleanUrl || `${enriched.length} URLs`,
          delta: {
            processed: nextSummary.processedLines,
            valid: validRows.length,
            invalid: notFoundCount,
            duplicatesRemoved: nextSummary.duplicateCount,
          },
        });
        await onRecordRun(
          toolId,
          `LinkedIn in Android verified ${validRows.length} working, ${notFoundCount} Not Found`,
          nextSummary.duplicateCount
        );
        onNotify(`Verified: ${validRows.length} working, ${notFoundCount} Not Found.`);
      });
    } finally {
      setIsLoadingProfiles(false);
      setLoadPct(0);
    }
  };

  const filteredBulkRows = useMemo(() => {
    const q = bulkSearch.trim().toLowerCase();
    return bulkRows.filter((r) => {
      const isBroken = !r.valid || r.verifyStatus === 'not_found';
      if (bulkFilter === 'profiles' && (isBroken || !r.isLinkedInProfile)) return false;
      if (bulkFilter === 'companies' && (isBroken || r.urlType !== 'Company Page')) return false;
      if (bulkFilter === 'invalid' && !isBroken) return false;
      if (
        q &&
        !`${r.displayName || ''} ${r.headline || ''} ${r.handle || ''} ${r.cleanUrl} ${r.original}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [bulkRows, bulkFilter, bulkSearch]);

  return (
    <section className="space-y-5 w-full">
      {/* Header Card (No Light/Dark toggle inside tool) */}
      <div className="bg-gradient-to-br from-[#0A66C2]/10 via-blue-500/5 to-cyan-500/10 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#0A66C2] to-blue-600 text-white flex items-center justify-center shadow-md shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
                LinkedIn in Android
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Paste any PC LinkedIn URL (1 or bulk) to show the real LinkedIn profile with profile picture and open it straight inside the LinkedIn Android app.
              </p>
            </div>
          </div>
          <ToolNavButtons onBackToTools={onBackToTools} compact />
        </div>

        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              env.isAndroid ? 'bg-emerald-500' : 'bg-amber-500'
            }`}
          />
          <span>
            {env.isAndroid
              ? `Detected ${env.browserName} — Tap any profile card or the green Open Profile button below to open directly inside LinkedIn.`
              : `Detected ${env.browserName} — Converts PC LinkedIn links into live profile cards with photo so Android devices open the exact profile without Page Not Found.`}
          </span>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800">
        {(
          [
            { id: 'converter', label: 'Profile Finder (1 – Bulk)', Icon: Layers },
            { id: 'redirect', label: 'Redirect Unwrapper', Icon: GitFork },
            { id: 'activity', label: 'Activity', Icon: Activity },
            { id: 'settings', label: 'Settings & Tests', Icon: Settings },
          ] as const
        ).map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              tab === id
                ? 'bg-gradient-to-r from-[#0A66C2] to-blue-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: PROFILE FINDER */}
      {tab === 'converter' && (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <label htmlFor="lb-web-unified" className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Paste 1 or Bulk PC LinkedIn URLs (1 to {settings.bulkLimit})
            </label>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  const sample = [
                    'https://www.linkedin.com/in/satyanadella/overlay/contact-info/?trk=public_profile',
                    'https://www.linkedin.com/in/bikash-ahammed-b351b7443/',
                    'https://in.linkedin.com/company/openai/about/?originalSubdomain=in',
                  ].join('\n');
                  setBulkText(sample);
                  handleLoadProfiles(sample);
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Load Sample Profiles
              </button>
              <button
                type="button"
                onClick={() => {
                  setBulkText('');
                  setBulkRows([]);
                  setBulkSummary(null);
                  setBrokenImages({});
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>

          <textarea
            id="lb-web-unified"
            rows={4}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            placeholder={
              'Paste 1 PC LinkedIn URL or a bulk list here...\nhttps://www.linkedin.com/in/satyanadella/\nhttps://bd.linkedin.com/in/bikash-ahammed/overlay/contact-info/\nhttps://www.linkedin.com/company/openai/about/'
            }
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono text-xs text-slate-900 dark:text-slate-100"
          />

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isLoadingProfiles}
              onClick={() => handleLoadProfiles()}
              className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-[#0A66C2] to-cyan-600 cursor-pointer disabled:opacity-60"
            >
              {isLoadingProfiles ? 'Verifying & Loading...' : 'Show Profile(s)'}
            </button>
            <button
              type="button"
              onClick={() => {
                if (!filteredBulkRows.length) return onNotify('Load profiles first.');
                const oneColText = formatSingleColumnExcelText(filteredBulkRows);
                void copyText(
                  oneColText,
                  `1-Column Excel list (${filteredBulkRows.length} row(s))`
                );
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer shadow-xs"
              title="Copies Working URL or Not Found one per line for single-column Excel paste"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy 1-Column (Excel)
            </button>
            <button
              type="button"
              onClick={() => {
                if (!filteredBulkRows.length) return onNotify('Load profiles first.');
                triggerDownload(
                  'linkedin-profiles-android.csv',
                  buildCsvString(
                    ['Serial', 'Status', 'Name', 'Headline', 'Location', 'Type', 'Result URL / Not Found'],
                    filteredBulkRows.map((r) => {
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
                  ),
                  'text/csv;charset=utf-8'
                );
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-cyan-600 text-white cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => {
                if (!filteredBulkRows.length) return onNotify('Load profiles first.');
                const bytes = buildXlsxBytes(
                  'LinkedIn_Profiles',
                  ['Serial', 'Status', 'Name', 'Headline', 'Location', 'Type', 'Result URL / Not Found'],
                  filteredBulkRows.map((r) => {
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
                triggerDownload(
                  'linkedin-profiles-android.xlsx',
                  new Uint8Array(bytes),
                  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                );
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 text-white cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Export XLSX
            </button>
          </div>

          {isLoadingProfiles && (
            <ToolProgressBar
              percent={loadPct}
              label="Loading LinkedIn profiles & verifying active links..."
              active={isLoadingProfiles}
              tone="blue"
            />
          )}

          {isLoadingProfiles && (
            <div className="p-3 rounded-xl border bg-blue-500/10 border-blue-500/30 text-xs text-blue-700 dark:text-blue-300">
              Verifying LinkedIn URLs and fetching live profile pictures...
            </div>
          )}

          {bulkSummary && (
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
              {[
                ['Total Inputs', bulkSummary.processedLines],
                ['Working', bulkRows.filter((r) => r.valid && r.verifyStatus !== 'not_found').length],
                ['People', bulkRows.filter((r) => r.valid && r.verifyStatus !== 'not_found' && r.isLinkedInProfile).length],
                ['Companies', bulkRows.filter((r) => r.valid && r.verifyStatus !== 'not_found' && r.urlType === 'Company Page').length],
                ['Dupes Removed', bulkSummary.duplicateCount],
                ['Not Found', bulkRows.filter((r) => !r.valid || r.verifyStatus === 'not_found').length],
              ].map(([k, v]) => (
                <div
                  key={String(k)}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                >
                  <div className="text-[11px] text-slate-500">{k}</div>
                  <div className="text-sm font-extrabold tabular-nums text-slate-900 dark:text-slate-100">{v}</div>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-2 items-center">
            <select
              aria-label="Filter profiles"
              value={bulkFilter}
              onChange={(e) => setBulkFilter(e.target.value as typeof bulkFilter)}
              className="px-3 py-1.5 rounded-lg text-xs border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            >
              <option value="all">All Results</option>
              <option value="profiles">Working People (/in/)</option>
              <option value="companies">Working Companies (/company/)</option>
              <option value="invalid">Not Found Only</option>
            </select>
            <input
              type="search"
              value={bulkSearch}
              onChange={(e) => setBulkSearch(e.target.value)}
              placeholder="Search profile name, handle, or company..."
              className="px-3 py-1.5 rounded-lg text-xs border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 w-64"
            />
          </div>

          {/* PROFILE CARDS VIEW */}
          {filteredBulkRows.length === 0 ? (
            <div className="p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 text-center text-xs text-slate-500">
              {bulkRows.length
                ? 'No profiles match the active filter.'
                : 'Paste 1 or more PC LinkedIn URLs above to verify live links, load profile pictures, and copy results for Excel.'}
            </div>
          ) : (
            <div
              className={`grid gap-3.5 ${
                filteredBulkRows.length === 1 ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'
              }`}
            >
              {filteredBulkRows.map((row) => {
                const isBroken = !row.valid || row.verifyStatus === 'not_found';
                if (isBroken) {
                  return (
                    <div
                      key={`${row.serial}-${row.inputIndex}`}
                      className="rounded-2xl border border-rose-500/35 bg-rose-500/5 p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-rose-600 dark:text-rose-400">
                            Not Found
                          </div>
                          <div className="text-xs font-mono text-slate-700 dark:text-slate-300 break-all mt-1">
                            {row.original || 'Empty input'}
                          </div>
                          {row.reason && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                              {row.reason}
                            </p>
                          )}
                        </div>
                        <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-rose-500/15 text-rose-600 dark:text-rose-300 shrink-0">
                          Not Found
                        </span>
                      </div>
                      <div className="flex items-center gap-2 pt-2 border-t border-rose-500/20">
                        <button
                          type="button"
                          onClick={() => copyText('Not Found', 'Status')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-500/30 text-[11px] font-semibold text-rose-600 dark:text-rose-300 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          Copy &quot;Not Found&quot;
                        </button>
                      </div>
                    </div>
                  );
                }

                const launchHref = getPreferredHref(row);
                const displayName = row.displayName || deriveDisplayNameFromUrl(row.cleanUrl);
                const handle = row.handle || extractHandleFromUrl(row.cleanUrl);
                const showImg = Boolean(row.avatarUrl && !brokenImages[row.cleanUrl]);

                return (
                  <div
                    key={`${row.serial}-${row.inputIndex}`}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 hover:border-[#0A66C2]/50 transition-all p-4 flex flex-col gap-3 shadow-xs"
                  >
                    <a
                      href={launchHref}
                      target={!env.isAndroid || settings.preferredMethod === 'https-universal' ? '_blank' : undefined}
                      rel={!env.isAndroid || settings.preferredMethod === 'https-universal' ? 'noopener noreferrer' : undefined}
                      onClick={() => logProfileClick(row, 'Profile Card Click')}
                      className="flex items-start gap-3.5 group text-left"
                    >
                      <div className="w-16 h-16 rounded-full p-0.5 bg-gradient-to-br from-[#0A66C2] to-cyan-500 shrink-0 overflow-hidden">
                        {showImg ? (
                          <img
                            src={row.avatarUrl}
                            alt={`${displayName} profile picture`}
                            referrerPolicy="no-referrer"
                            loading="lazy"
                            onError={() =>
                              setBrokenImages((prev) => ({ ...prev, [row.cleanUrl]: true }))
                            }
                            className="w-full h-full rounded-full object-cover bg-slate-200 dark:bg-slate-800"
                          />
                        ) : (
                          <div className="w-full h-full rounded-full bg-gradient-to-br from-[#0A66C2] to-blue-700 text-white flex items-center justify-center text-lg font-extrabold">
                            {getInitials(displayName)}
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-base font-extrabold text-slate-900 dark:text-slate-100 group-hover:text-[#0A66C2] group-hover:underline">
                            {displayName}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                            {row.profileLoaded ? `${row.urlType} · Verified` : row.urlType}
                          </span>
                        </div>

                        <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                          {row.headline ||
                            `linkedin.com/${row.urlType === 'Company Page' ? 'company' : 'in'}/${handle}`}
                        </p>

                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          {handle && <span>@{handle}</span>}
                          {row.location && (
                            <span className="inline-flex items-center gap-0.5">
                              <MapPin className="w-3 h-3" />
                              {row.location}
                            </span>
                          )}
                        </div>
                      </div>
                    </a>

                    <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-slate-200 dark:border-slate-800">
                      <a
                        href={launchHref}
                        target={!env.isAndroid || settings.preferredMethod === 'https-universal' ? '_blank' : undefined}
                        rel={!env.isAndroid || settings.preferredMethod === 'https-universal' ? 'noopener noreferrer' : undefined}
                        onClick={() => logProfileClick(row, 'Open Profile Button')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        {env.isAndroid ? 'Open in LinkedIn App' : 'Open Profile'}
                      </a>

                      {env.isAndroid && (
                        <a
                          href={row.cleanUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => logProfileClick(row, 'Direct Universal Link')}
                          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200"
                        >
                          Direct App Link
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() => copyText(row.cleanUrl, `${displayName} Profile Link`)}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Copy Profile URL
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: REDIRECT UNWRAPPER */}
      {tab === 'redirect' && (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Shortlink or Redirect URL Unwrapper (lnkd.in, /redir/, /authwall)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Resolves shortlinks and wrapper URLs into a clickable LinkedIn profile card with picture.
            </p>
          </div>
          <input
            type="url"
            value={redirectInput}
            onChange={(e) => setRedirectInput(e.target.value)}
            placeholder="https://lnkd.in/... or https://www.linkedin.com/redir/redirect?url=..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
          />
          <button
            type="button"
            disabled={resolvingRedirect}
            onClick={async () => {
              if (!redirectInput.trim()) return onNotify('Enter a redirect or shortlink URL.');
              setResolvingRedirect(true);
              try {
                const baseParsed = processSingleLinkedInInput(redirectInput, {
                  autoCleanTracking: settings.autoCleanTracking,
                  includeFallbackInIntent: settings.preferredMethod !== 'intent-primary',
                });
                const enriched = await enrichRowsWithProfileCards([
                  { ...baseParsed, serial: 1, inputIndex: 1, isDuplicate: false },
                ]);
                setRedirectProfile(enriched[0]);
              } finally {
                setResolvingRedirect(false);
              }
            }}
            className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-[#0A66C2] to-cyan-600 cursor-pointer"
          >
            {resolvingRedirect ? 'Resolving...' : 'Load Profile Card'}
          </button>

          {redirectProfile && (
            redirectProfile.valid ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-4 flex flex-col gap-3">
                <a
                  href={getPreferredHref(redirectProfile)}
                  target={!env.isAndroid ? '_blank' : undefined}
                  rel={!env.isAndroid ? 'noopener noreferrer' : undefined}
                  className="flex items-center gap-3.5"
                >
                  <div className="w-14 h-14 rounded-full p-0.5 bg-gradient-to-br from-[#0A66C2] to-cyan-500 shrink-0 overflow-hidden">
                    {redirectProfile.avatarUrl ? (
                      <img
                        src={redirectProfile.avatarUrl}
                        alt={redirectProfile.displayName || 'Profile'}
                        referrerPolicy="no-referrer"
                        className="w-full h-full rounded-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full rounded-full bg-blue-600 text-white flex items-center justify-center font-extrabold">
                        {getInitials(redirectProfile.displayName)}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                      {redirectProfile.displayName || redirectProfile.cleanUrl}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {redirectProfile.headline || redirectProfile.cleanUrl}
                    </div>
                  </div>
                </a>
                <div>
                  <a
                    href={getPreferredHref(redirectProfile)}
                    target={!env.isAndroid ? '_blank' : undefined}
                    rel={!env.isAndroid ? 'noopener noreferrer' : undefined}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    {env.isAndroid ? 'Open in LinkedIn App' : 'Open Profile'}
                  </a>
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-xl border bg-rose-500/10 border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">
                {redirectProfile.reason || 'Could not resolve to a valid LinkedIn destination.'}
              </div>
            )
          )}
        </div>
      )}

      {/* TAB 3: ACTIVITY */}
      {tab === 'activity' && (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              LinkedIn in Android Activity History
            </h3>
            <button
              type="button"
              onClick={() => {
                setActivity(DEFAULT_ACTIVITY);
                try {
                  localStorage.removeItem(LB_ACTIVITY_KEY);
                } catch {
                  // Ignore
                }
                onNotify('Activity history cleared.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 text-white cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear History
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              ['Total Processed', activity.totals.processed],
              ['Profiles Loaded', activity.totals.valid],
              ['Unrecognized', activity.totals.invalid],
              ['Dupes Removed', activity.totals.duplicatesRemoved],
              ['Profile Opens', activity.totals.launchAttempts],
            ].map(([lbl, val]) => (
              <div
                key={String(lbl)}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
              >
                <div className="text-lg font-extrabold text-slate-900 dark:text-slate-100">{val}</div>
                <div className="text-[11px] text-slate-500">{lbl}</div>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl max-h-72">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 dark:bg-slate-800/80">
                <tr>
                  <th className="p-2.5">Time</th>
                  <th className="p-2.5">Mode</th>
                  <th className="p-2.5">Summary</th>
                  <th className="p-2.5">Target</th>
                  <th className="p-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {activity.recent.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-5 text-center text-slate-500">
                      No local activity recorded yet.
                    </td>
                  </tr>
                ) : (
                  activity.recent.slice(0, 25).map((item) => (
                    <tr key={item.id}>
                      <td className="p-2.5 font-mono">{new Date(item.timestamp).toLocaleTimeString()}</td>
                      <td className="p-2.5">{item.mode}</td>
                      <td className="p-2.5">{item.summary}</td>
                      <td className="p-2.5 max-w-[200px] truncate">{item.target}</td>
                      <td className="p-2.5 font-mono">{item.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: SETTINGS & SELF-TESTS */}
      {tab === 'settings' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              LinkedIn in Android Settings
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="text-xs font-bold">Android Profile Open Mode</div>
                <select
                  value={settings.preferredMethod}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, preferredMethod: e.target.value as PreferredLaunchMethod }))
                  }
                  className="w-full px-2.5 py-2 rounded-lg text-xs border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="intent-fallback">Android App Intent + Safe Fallback (Recommended)</option>
                  <option value="https-universal">Direct HTTPS LinkedIn App Link (Universal)</option>
                  <option value="deep-link">Native Deep Link (linkedin://)</option>
                  <option value="intent-primary">Android Intent Direct (com.linkedin.android)</option>
                </select>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="text-xs font-bold">Batch Limit</div>
                <select
                  value={settings.bulkLimit}
                  onChange={(e) => setSettings((s) => ({ ...s, bulkLimit: Number(e.target.value) || 500 }))}
                  className="w-full px-2.5 py-2 rounded-lg text-xs border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  {[100, 250, 500, 1000, 2000].map((n) => (
                    <option key={n} value={n}>
                      {n} URLs
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Parser Self-Tests
              </h3>
              <button
                type="button"
                onClick={() => setTestResults(runEngineSelfTests())}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 text-white cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Run Self-Test Scenarios
              </button>
            </div>
            {testResults && (
              <div className="space-y-1.5 pt-2">
                {testResults.map((t) => (
                  <div
                    key={t.name}
                    className={`px-3 py-2 rounded-lg font-mono text-xs ${
                      t.passed
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {t.passed ? 'PASS' : 'FAIL'} — {t.name}: {t.cleanUrl || t.status}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <div className="text-center text-xs text-slate-500 dark:text-slate-400">
        LinkedIn in Android · © 2026 Bikash Ahammed. All Rights Reserved.
      </div>
    </section>
  );
}
