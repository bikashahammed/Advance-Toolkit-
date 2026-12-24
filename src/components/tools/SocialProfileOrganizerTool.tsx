import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Square,
  RotateCcw,
  Trash2,
  Download,
  Upload,
  Edit3,
  Check,
  X,
  Save,
  ExternalLink,
  ShieldCheck,
  Crown,
  Settings,
  Cpu,
  Link2,
  FileSpreadsheet,
  ChevronRight,
  Copy,
  Sparkles,
} from 'lucide-react';
import { toExcelTsv } from '../../lib/processors';
import { getEffectiveBatchSize, getEffectiveConcurrency, isAiModeEnabledForTool, loadSettings } from '../../lib/storage';
import { ToolkitSettings, WorkspaceRecord } from '../../types/toolkit';
import { AiModeToolWorkspace, ToolExecutionColumnMode } from '../AiModePanel';
import {
  ALL_SOCIAL_PLATFORMS,
  SocialProfileItem,
  SocialScanProgress,
  SocialSiteSession,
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
} from '../../lib/socialScanner';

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

function isDirectSocialInputUrl(rawLine: string): SocialProfileItem | null {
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

const createEmptySession = (): SocialSiteSession => ({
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

interface SocialProfileOrganizerToolProps {
  settings?: ToolkitSettings;
  onOpenSettings?: () => void;
  onSaveRecords: (items: Array<Partial<WorkspaceRecord> & { title: string }>) => Promise<void>;
  onRecordRun: (summary: string, duplicatesDelta?: number) => Promise<void>;
  onNotify: (msg: string) => void;
  guardRun: <T>(fn: () => Promise<T>) => Promise<T>;
}

function downloadBlob(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function ChainLogoSvg() {
  return (
    <svg width="56" height="56" viewBox="0 0 64 64" fill="none" aria-hidden="true" className="shrink-0 drop-shadow-[0_6px_18px_rgba(56,189,248,0.45)]">
      <defs>
        <linearGradient id="spoBlueLink" x1="10" y1="54" x2="38" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
        <linearGradient id="spoGoldLink" x1="26" y1="38" x2="54" y2="10" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F97316" />
          <stop offset="100%" stopColor="#FACC15" />
        </linearGradient>
      </defs>
      {/* Blue Spark Ticks */}
      <path d="M12 31L7 28M15 47L11 52M27 52L28 57" stroke="#38BDF8" strokeWidth="2.4" strokeLinecap="round" />
      {/* Gold Spark Ticks */}
      <path d="M36 11L35 6M48 15L53 11M52 29L58 30" stroke="#FACC15" strokeWidth="2.4" strokeLinecap="round" />
      {/* Gold Chain Loop */}
      <rect x="33" y="10" width="19" height="28" rx="9.5" transform="rotate(45 33 10)" stroke="url(#spoGoldLink)" strokeWidth="6" />
      {/* Blue Chain Loop */}
      <rect x="24" y="21" width="19" height="28" rx="9.5" transform="rotate(45 24 21)" stroke="url(#spoBlueLink)" strokeWidth="6" />
    </svg>
  );
}

function PlatformBrandIcon({ kind }: { kind: 'Facebook' | 'YouTube' | 'LinkedIn' | 'X (Twitter)' | 'Instagram' | 'Others' }) {
  if (kind === 'Facebook') {
    return (
      <span className="w-9 h-9 rounded-full bg-[#1877F2] flex items-center justify-center shrink-0 shadow-[0_4px_12px_rgba(24,119,242,0.4)]">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="white" aria-hidden="true">
          <path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.9.3-1.5 1.6-1.5h1.6V4.9c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.4-4 4.1V11H7.7v3h2.6v8h3.2z" />
        </svg>
      </span>
    );
  }
  if (kind === 'YouTube') {
    return (
      <span className="w-9 h-9 rounded-xl bg-[#FF0000] flex items-center justify-center shrink-0 shadow-[0_4px_12px_rgba(255,0,0,0.4)]">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="white" aria-hidden="true">
          <path d="M9.5 7.5v9l8-4.5-8-4.5z" />
        </svg>
      </span>
    );
  }
  if (kind === 'LinkedIn') {
    return (
      <span className="w-9 h-9 rounded-xl bg-[#0A66C2] flex items-center justify-center shrink-0 shadow-[0_4px_12px_rgba(10,102,194,0.4)]">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="white" aria-hidden="true">
          <path d="M6.9 8.5a1.8 1.8 0 1 1 0-3.6 1.8 1.8 0 0 1 0 3.6zM5.3 10h3.2v9H5.3v-9zm5.1 0h3v1.2h.1c.4-.8 1.5-1.6 3-1.6 3.2 0 3.8 2.1 3.8 4.8V19h-3.2v-4c0-1 0-2.2-1.4-2.2s-1.6 1.1-1.6 2.1V19h-3.2v-9z" />
        </svg>
      </span>
    );
  }
  if (kind === 'X (Twitter)') {
    return (
      <span className="w-9 h-9 rounded-full bg-[#090D16] border border-slate-500/50 flex items-center justify-center shrink-0 shadow-sm">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="white" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      </span>
    );
  }
  if (kind === 'Instagram') {
    return (
      <span className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] flex items-center justify-center shrink-0 shadow-[0_4px_12px_rgba(221,42,123,0.45)]">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
          <circle cx="12" cy="12" r="3.8" />
          <circle cx="17.2" cy="6.8" r="0.9" fill="white" stroke="none" />
        </svg>
      </span>
    );
  }
  return (
    <span className="w-9 h-9 rounded-full bg-[#818CF8]/90 flex items-center justify-center shrink-0 shadow-[0_4px_12px_rgba(129,140,248,0.4)]">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="white" aria-hidden="true">
        <circle cx="6.5" cy="12" r="1.8" />
        <circle cx="12" cy="12" r="1.8" />
        <circle cx="17.5" cy="12" r="1.8" />
      </svg>
    </span>
  );
}

export function SocialProfileOrganizerTool({
  settings,
  onOpenSettings,
  onSaveRecords,
  onRecordRun,
  onNotify,
  guardRun,
}: SocialProfileOrganizerToolProps) {
  const activeSettings = settings || loadSettings();
  const aiEnabled = isAiModeEnabledForTool(activeSettings, 'social-profile-organizer');
  const [execMode, setExecMode] = useState<ToolExecutionColumnMode>('basic');
  const [currentSession, setCurrentSession] = useState<SocialSiteSession>(() => createEmptySession());

  const [urlsInput, setUrlsInput] = useState('');
  const [maxDepth, setMaxDepth] = useState(1);
  const [resolveRedirects, setResolveRedirects] = useState(true);
  const [respectRobots, setRespectRobots] = useState(true);

  const [scanState, setScanState] = useState<'idle' | 'scanning' | 'paused' | 'stopped'>('idle');
  const controlRef = useRef<'scanning' | 'paused' | 'stopped'>('stopped');
  const [progressInfo, setProgressInfo] = useState<SocialScanProgress | null>(null);
  const [statusMessage, setStatusMessage] = useState('Paste social profile URLs or website URLs and click Run Organizer.');
  const [scanError, setScanError] = useState('');

  // Filters, View, Export & Editing
  const [platformFilter, setPlatformFilter] = useState('all');
  const [exportScope, setExportScope] = useState<'filtered' | 'all' | 'selected-platforms'>('filtered');
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<'website' | 'links'>('website');
  const [showDetailedTable, setShowDetailedTable] = useState(false);
  const [copiedKey, setCopiedKey] = useState<'all' | 'excel' | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{ platform: string; profileUrl: string; profileType: string; verificationStatus: string }>({
    platform: '',
    profileUrl: '',
    profileType: '',
    verificationStatus: '',
  });
  const tableSectionRef = useRef<HTMLDivElement | null>(null);
  const [autoPickupOpen, setAutoPickupOpen] = useState(false);
  const [autoPickupAppend, setAutoPickupAppend] = useState(true);
  const [autoPickupUrls, setAutoPickupUrls] = useState<string[]>([]);
  const [autoPickupStatus, setAutoPickupStatus] = useState('');

  const isMapsPickupUrl = (u: string) =>
    /^https?:\/\/(www\.)?(google\.[a-z.]+\/maps|maps\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(u.trim());

  const extractHttpUrlsFromText = (text: string): string[] => {
    const matches = String(text || '').match(/https?:\/\/[^\s"'<>)\]]+/gi) || [];
    return Array.from(new Set(matches.map((m) => m.replace(/[.,;]+$/, '').trim()).filter(Boolean)));
  };

  const collectDemoPickupUrls = async (readClipboard = false) => {
    const found = new Set<string>();
    if (typeof document !== 'undefined' && /^https?:\/\//i.test(document.referrer || '')) {
      if (document.referrer !== window.location.href) found.add(document.referrer);
    }
    extractHttpUrlsFromText(urlsInput).forEach((u) => found.add(u));
    try {
      const rawRecords = localStorage.getItem('bikash_toolkit_records_v1') || '';
      if (rawRecords) {
        extractHttpUrlsFromText(rawRecords).forEach((u) => {
          if (!u.includes(window.location.host)) found.add(u);
        });
      }
    } catch {
      // ignore storage errors
    }
    let clipMsg = '';
    if (readClipboard && typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
      try {
        const clip = await navigator.clipboard.readText();
        const clipUrls = extractHttpUrlsFromText(clip);
        clipUrls.forEach((u) => found.add(u));
        clipMsg = clipUrls.length ? `Added ${clipUrls.length} URL(s) from clipboard.` : 'No HTTP(S) URLs found in clipboard.';
      } catch {
        clipMsg = 'Clipboard access denied by browser.';
      }
    }
    const list = Array.from(found);
    setAutoPickupUrls(list);
    setAutoPickupStatus(
      clipMsg ||
        (list.length
          ? `Detected ${list.length} real URL(s) from current session & workspace. Use Chrome Extension ZIP to read all live open browser tabs automatically.`
          : 'No external URLs detected yet. Copy URLs & click "Scan Clipboard", or install the Chrome Extension ZIP to auto-read all live open tabs.')
    );
  };

  const autoPickupMaps = useMemo(() => autoPickupUrls.filter(isMapsPickupUrl), [autoPickupUrls]);
  const autoPickupWebsites = useMemo(() => autoPickupUrls.filter((u) => !isMapsPickupUrl(u)), [autoPickupUrls]);

  const applyAutoPickupUrls = (list: string[], label: string) => {
    if (!list.length) return;
    const prev = urlsInput.trim();
    const merged = autoPickupAppend && prev
      ? Array.from(new Set([...prev.split(/\r?\n/).map((l) => l.trim()).filter(Boolean), ...list]))
      : Array.from(new Set(list));
    setUrlsInput(merged.join('\n'));
    setAutoPickupOpen(false);
    setStatusMessage(`Loaded ${list.length} ${label}.`);
  };

  useEffect(() => {
    if (!aiEnabled && execMode === 'ai') {
      setExecMode('basic');
    }
  }, [aiEnabled, execMode]);

  useEffect(() => {
    try {
      localStorage.removeItem('bikash_social_scan_history_v1');
    } catch {
      // ignore storage access issues
    }
  }, []);

  const upsertSession = (session: SocialSiteSession) => {
    const { unique, removed } = deduplicateSocialProfiles(session.profiles || []);
    setCurrentSession({
      ...session,
      profiles: unique,
      duplicatesRemoved: (session.duplicatesRemoved || 0) + removed,
    });
  };

  const upsertManySessions = (_sessions: SocialSiteSession[], primarySession: SocialSiteSession) => {
    upsertSession(primarySession);
  };

  const startScan = async () => {
    setScanError('');
    try {
      await guardRun(async () => {
        const liveSettings = settings || loadSettings();
        const effConc = getEffectiveConcurrency(liveSettings, 'social-profile-organizer');
        const effBatchCap = getEffectiveBatchSize(liveSettings, 'social-profile-organizer');
        const autoDedupe = liveSettings.automation?.autoRemoveDuplicates !== false;
        const shouldAutoSave = Boolean(
          liveSettings.automation?.autoSaveResults || liveSettings.general?.autoSaveResults
        );

        const rawLines = String(urlsInput || '')
          .split(/[\r\n,;]+/)
          .map((s) => s.trim())
          .filter(Boolean);

        const directSocialProfiles: SocialProfileItem[] = [];
        const remainingLines: string[] = [];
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

        setShowDetailedTable(true);

        // If user only pasted direct social links, organize immediately without needing network crawl
        if (!targets.length && directSocialProfiles.length > 0) {
          const { unique, removed } = deduplicateSocialProfiles(directSocialProfiles);
          const session: SocialSiteSession = {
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
          setScanState('idle');
          setProgressInfo(null);
          upsertSession(session);
          setStatusMessage(`Organized ${unique.length} unique social profile(s) (${removed} duplicates removed).`);
          if (shouldAutoSave && unique.length) {
            await onSaveRecords(
              unique.slice(0, effBatchCap).map((p) => ({
                title: `${p.platform}: ${p.profileUrl}`,
                url: p.profileUrl,
                sourceUrl: p.sourcePageUrl,
                category: 'Website Research',
                tags: ['social-organizer', p.platform.toLowerCase()],
                verificationStatus: 'verified',
                toolId: 'social-profile-organizer',
              }))
            );
          }
          await onRecordRun(`Organized ${unique.length} direct social link(s)`, removed);
          onNotify(`Organized ${unique.length} unique social profile(s).`);
          return;
        }

        controlRef.current = 'scanning';
        setScanState('scanning');
        setStatusMessage(
          targets.length > 1
            ? `Running parallel organizer across ${targets.length} website(s)...`
            : 'Validating target & checking robots.txt...'
        );

        const pagesPerSite = Number.POSITIVE_INFINITY;
        const depthVal = Math.max(0, Math.min(2, maxDepth));

        let lastProgressUiAt = 0;
        const shouldFlushProgress = () => {
          const now = Date.now();
          if (now - lastProgressUiAt >= 180) {
            lastProgressUiAt = now;
            return true;
          }
          return false;
        };

        if (targets.length === 1) {
          const result = await runSocialWebsiteScan({
            startUrl: targets[0].url,
            maxPages: pagesPerSite,
            maxDepth: depthVal,
            concurrency: effConc,
            autoRemoveDuplicates: autoDedupe,
            resolveRedirects,
            respectRobots,
            getControlState: () => controlRef.current,
            onProgress: (prog) => {
              if (!shouldFlushProgress()) return;
              setProgressInfo(prog);
              setStatusMessage(
                controlRef.current === 'paused'
                  ? `Paused at ${prog.currentPageUrl}`
                  : `Scanning ${prog.currentPageUrl}`
              );
              setCurrentSession((prev) => ({
                ...prev,
                profiles: [...directSocialProfiles, ...prog.profiles],
                pagesScanned: prog.pagesScanned,
                linksDiscovered: prog.linksDiscovered,
                duplicatesRemoved: prog.duplicatesRemoved,
                robotsFound: prog.robotsFound,
                disallowedCount: prog.disallowedCount,
                scanLogs: prog.scanLogs,
              }));
            },
          });

          const mergedResult: SocialSiteSession = {
            ...result,
            profiles: [...directSocialProfiles, ...(result.profiles || [])],
          };
          setScanState('idle');
          upsertSession(mergedResult);
          const realSingle = (mergedResult.profiles || []).filter((p) => !isNotFoundSocialItem(p));
          setStatusMessage(
            result.status === 'stopped'
              ? `Stopped on ${result.domain} (${realSingle.length} unique profiles collected).`
              : realSingle.length === 0
              ? `Completed for ${result.domain}: Not Found (0 verified social profiles).`
              : `Completed for ${result.domain}: organized ${realSingle.length} unique social profile(s).`
          );
          if (shouldAutoSave && realSingle.length) {
            await onSaveRecords(
              realSingle.slice(0, effBatchCap).map((p) => ({
                title: `${p.platform}: ${p.profileUrl}`,
                url: p.profileUrl,
                sourceUrl: p.sourcePageUrl,
                category: 'Website Research',
                tags: ['social-organizer', p.platform.toLowerCase()],
                verificationStatus: 'verified',
                toolId: 'social-profile-organizer',
              }))
            );
          }
          await onRecordRun(
            `Scanned ${result.domain} (${result.pagesScanned} pages, ${realSingle.length} social profiles)`,
            result.duplicatesRemoved
          );
          onNotify(
            realSingle.length === 0
              ? `Not Found: 0 social profiles discovered on ${result.domain}.`
              : `Found ${realSingle.length} unique social profile(s) on ${result.domain}.`
          );
        } else {
          const { combinedSession, siteSessions } = await runBulkSocialWebsiteScan({
            targetUrls: targets.map((t) => t.url),
            maxPages: pagesPerSite,
            maxDepth: depthVal,
            concurrency: effConc,
            autoRemoveDuplicates: autoDedupe,
            resolveRedirects,
            respectRobots,
            getControlState: () => controlRef.current,
            onProgress: (prog) => {
              if (!shouldFlushProgress()) return;
              setProgressInfo(prog);
              const prefix = prog.totalSites
                ? `[Target ${prog.siteIndex}/${prog.totalSites}: ${prog.currentSiteDomain}] `
                : '';
              setStatusMessage(
                controlRef.current === 'paused'
                  ? `${prefix}Paused at ${prog.currentPageUrl}`
                  : `${prefix}Scanning ${prog.currentPageUrl}`
              );
              setCurrentSession((prev) => ({
                ...prev,
                domain: `Bulk Scan (${targets.length} targets)`,
                profiles: [...directSocialProfiles, ...prog.profiles],
                pagesScanned: prog.pagesScanned,
                linksDiscovered: prog.linksDiscovered,
                duplicatesRemoved: prog.duplicatesRemoved,
                robotsFound: prog.robotsFound,
                disallowedCount: prog.disallowedCount,
                scanLogs: prog.scanLogs,
              }));
            },
          });

          const mergedBulk: SocialSiteSession = {
            ...combinedSession,
            profiles: [...directSocialProfiles, ...(combinedSession.profiles || [])],
          };
          setScanState('idle');
          upsertManySessions([...siteSessions, mergedBulk], mergedBulk);
          const realBulk = (mergedBulk.profiles || []).filter((p) => !isNotFoundSocialItem(p));
          const nfBulkCount = (mergedBulk.profiles || []).filter((p) => isNotFoundSocialItem(p)).length;
          setStatusMessage(
            combinedSession.status === 'stopped'
              ? `Bulk scan stopped (${realBulk.length} unique profiles across ${siteSessions.length} target(s)).`
              : `Completed: ${realBulk.length} unique social profile(s) across ${siteSessions.length} target(s)${nfBulkCount > 0 ? ` (${nfBulkCount} Not Found)` : ''}.`
          );
          if (shouldAutoSave && realBulk.length) {
            await onSaveRecords(
              realBulk.slice(0, effBatchCap).map((p) => ({
                title: `${p.platform}: ${p.profileUrl}`,
                url: p.profileUrl,
                sourceUrl: p.sourcePageUrl,
                category: 'Website Research',
                tags: ['social-organizer', p.platform.toLowerCase()],
                verificationStatus: 'verified',
                toolId: 'social-profile-organizer',
              }))
            );
          }
          await onRecordRun(
            `Bulk scanned ${siteSessions.length} targets (${combinedSession.pagesScanned} pages, ${realBulk.length} profiles, ${nfBulkCount} Not Found)`,
            combinedSession.duplicatesRemoved
          );
          onNotify(
            `Bulk scan finished: ${realBulk.length} profile(s) across ${siteSessions.length} target(s)${nfBulkCount > 0 ? `, ${nfBulkCount} Not Found` : ''}.`
          );
        }
      });
    } catch (err) {
      setScanState('idle');
      const msg = err instanceof Error ? err.message : 'Scan failed';
      setScanError(msg);
      setStatusMessage(msg);
      onNotify(msg);
    }
  };

  const handlePause = () => {
    if (scanState === 'scanning') {
      controlRef.current = 'paused';
      setScanState('paused');
      setStatusMessage('Scan paused. Click Resume to continue.');
    }
  };

  const handleResume = () => {
    if (scanState === 'paused') {
      controlRef.current = 'scanning';
      setScanState('scanning');
      setStatusMessage('Resuming scan...');
    }
  };

  const handleStop = () => {
    controlRef.current = 'stopped';
    setScanState('stopped');
    setStatusMessage('Stopping scan...');
  };

  const handleClearAllData = () => {
    setUrlsInput('');
    setScanError('');
    setProgressInfo(null);
    setPlatformFilter('all');
    setSelectedPlatforms([]);
    setShowDetailedTable(false);
    upsertSession(createEmptySession());
    setStatusMessage('Cleared input & results.');
    onNotify('Cleared input and organized results.');
  };

  const matchesPlatform = (item: SocialProfileItem, filterKey: string) => {
    if (filterKey === 'all') return true;
    if (filterKey === 'Not Found') return isNotFoundSocialItem(item);
    if (isNotFoundSocialItem(item)) return false;
    if (filterKey === 'Others') {
      return !TOP_FIVE_PLATFORMS.has(item.platform) && !/^(?:twitter|x)$/i.test(item.platform);
    }
    if (item.platform === filterKey) return true;
    if (/^(?:x\s*\(\s*twitter\s*\)|twitter)$/i.test(filterKey)) {
      return /^(?:x\s*\(\s*twitter\s*\)|twitter|x)$/i.test(String(item.platform || ''));
    }
    return false;
  };

  const formatPlatformPillLabel = (plat: string) =>
    /^x\s*\(\s*twitter\s*\)$/i.test(plat) ? 'X (Twitter)' : plat;

  const realProfiles = useMemo(
    () => (currentSession.profiles || []).filter((p) => !isNotFoundSocialItem(p)),
    [currentSession.profiles]
  );

  const notFoundCount = useMemo(
    () => (currentSession.profiles || []).filter((p) => isNotFoundSocialItem(p)).length,
    [currentSession.profiles]
  );

  const platformTileCounts = useMemo(() => {
    const counts = {
      Facebook: 0,
      YouTube: 0,
      LinkedIn: 0,
      'X (Twitter)': 0,
      Instagram: 0,
      Others: 0,
    };
    for (const p of realProfiles) {
      if (p.platform === 'Facebook') counts.Facebook++;
      else if (p.platform === 'YouTube') counts.YouTube++;
      else if (p.platform === 'LinkedIn') counts.LinkedIn++;
      else if (/^(?:x\s*\(\s*twitter\s*\)|twitter|x)$/i.test(p.platform)) counts['X (Twitter)']++;
      else if (p.platform === 'Instagram') counts.Instagram++;
      else counts.Others++;
    }
    return counts;
  }, [realProfiles]);

  const filteredProfiles = useMemo(() => {
    return (currentSession.profiles || []).filter((r) => {
      if (platformFilter !== 'all' && !matchesPlatform(r, platformFilter)) return false;
      return true;
    });
  }, [currentSession.profiles, platformFilter]);

  const filteredRealUrls = useMemo(
    () =>
      filteredProfiles
        .filter((r) => !isNotFoundSocialItem(r) && /^https?:\/\//i.test(r.profileUrl))
        .map((r) => r.profileUrl),
    [filteredProfiles]
  );

  const presentPlatforms = useMemo(
    () => Array.from(new Set(realProfiles.map((p) => p.platform))),
    [realProfiles]
  );

  const websiteMatrix = useMemo(() => buildSocialColumnarMatrix(filteredProfiles), [filteredProfiles]);
  const totalUniqueWebsites = useMemo(() => {
    const sites = new Set<string>();
    for (const p of currentSession.profiles || []) {
      sites.add(deriveWebsiteHost(p).toLowerCase());
    }
    return sites.size;
  }, [currentSession.profiles]);

  const exportTargets = useMemo(() => {
    const all = currentSession.profiles || [];
    if (exportScope === 'all') return all;
    if (exportScope === 'selected-platforms') {
      return selectedPlatforms.length
        ? all.filter((r) => selectedPlatforms.includes(r.platform))
        : all;
    }
    return filteredProfiles;
  }, [currentSession.profiles, exportScope, selectedPlatforms, filteredProfiles]);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = importSocialProfilesFromText(text);
      if (!imported.length) {
        onNotify('No recognizable social profile URLs found in file.');
        return;
      }
      const existingKeys = new Set(currentSession.profiles.map((p) => p.dedupeKey));
      const nextProfiles = [...currentSession.profiles];
      let added = 0;
      let dupes = 0;
      for (const item of imported) {
        if (existingKeys.has(item.dedupeKey)) dupes++;
        else {
          existingKeys.add(item.dedupeKey);
          nextProfiles.push(item);
          added++;
        }
      }
      upsertSession({
        ...currentSession,
        profiles: nextProfiles,
        duplicatesRemoved: (currentSession.duplicatesRemoved || 0) + dupes,
      });
      setShowDetailedTable(true);
      onNotify(`Imported ${added} profile(s), removed ${dupes} duplicate(s).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      e.target.value = '';
    }
  };

  const handleExport = (fmt: 'csv' | 'excel-csv' | 'json' | 'txt') => {
    if (!exportTargets.length) {
      onNotify('No profiles available to export.');
      return;
    }
    const base = currentSession.domain || 'social-profiles';
    const content = exportSocialProfiles(exportTargets, fmt);
    if (fmt === 'csv') downloadBlob(`${base}.csv`, content, 'text/csv');
    else if (fmt === 'excel-csv') downloadBlob(`${base}-excel.csv`, content, 'text/csv;charset=utf-8');
    else if (fmt === 'json') downloadBlob(`${base}.json`, content, 'application/json');
    else downloadBlob(`${base}.txt`, content, 'text/plain');
    onNotify(`Exported ${exportTargets.length} profile(s) as ${fmt.toUpperCase()}.`);
  };

  const handleCopyAll = async () => {
    if (!filteredRealUrls.length) {
      onNotify('No profile URLs available to copy.');
      return;
    }
    await navigator.clipboard.writeText(filteredRealUrls.join('\n'));
    setCopiedKey('all');
    setTimeout(() => setCopiedKey((prev) => (prev === 'all' ? null : prev)), 1500);
    onNotify(`Copied ${filteredRealUrls.length} profile URL(s).`);
  };

  const handleCopyColumnsExcel = async () => {
    if (!exportTargets.length) {
      onNotify('No organized results available to copy.');
      return;
    }
    const { headers, rows } = buildSocialColumnarMatrix(exportTargets);
    const tsv = toExcelTsv(headers, rows);
    await navigator.clipboard.writeText(tsv);
    setCopiedKey('excel');
    setTimeout(() => setCopiedKey((prev) => (prev === 'excel' ? null : prev)), 1500);
    onNotify(`Copied Excel columns (${headers.join(', ')}).`);
  };

  const handlePlatformCardClick = (tileKey: 'Facebook' | 'YouTube' | 'LinkedIn' | 'X (Twitter)' | 'Instagram' | 'Others') => {
    setPlatformFilter((prev) => (prev === tileKey ? 'all' : tileKey));
    setShowDetailedTable(true);
    setTimeout(() => {
      tableSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 40);
  };

  const handleViewResultsToggle = () => {
    if (!showDetailedTable) {
      setShowDetailedTable(true);
      setTimeout(() => {
        tableSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 40);
    } else {
      setViewMode((prev) => (prev === 'website' ? 'links' : 'website'));
    }
  };

  const pagesDone = progressInfo ? progressInfo.pagesScanned : currentSession.pagesScanned;
  const pct =
    scanState === 'idle' && currentSession.status === 'completed'
      ? 100
      : scanState === 'scanning' || pagesDone > 0
      ? 55
      : 0;

  const platformTiles: Array<{
    key: 'Facebook' | 'YouTube' | 'LinkedIn' | 'X (Twitter)' | 'Instagram' | 'Others';
    label: string;
    count: number;
    countClass: string;
  }> = [
    { key: 'Facebook', label: 'Facebook', count: platformTileCounts.Facebook, countClass: 'text-sky-400' },
    { key: 'YouTube', label: 'YouTube', count: platformTileCounts.YouTube, countClass: 'text-rose-400' },
    { key: 'LinkedIn', label: 'LinkedIn', count: platformTileCounts.LinkedIn, countClass: 'text-cyan-400' },
    { key: 'X (Twitter)', label: 'X (Twitter)', count: platformTileCounts['X (Twitter)'], countClass: 'text-white' },
    { key: 'Instagram', label: 'Instagram', count: platformTileCounts.Instagram, countClass: 'text-fuchsia-400' },
    { key: 'Others', label: 'Others', count: platformTileCounts.Others, countClass: 'text-indigo-300' },
  ];

  return (
    <div
      className="relative overflow-hidden rounded-3xl border border-cyan-400/30 p-4 sm:p-5 text-white shadow-[0_20px_60px_rgba(4,9,38,0.65)] space-y-3.5"
      style={{
        background:
          'radial-gradient(circle at 12% 8%, rgba(56,189,248,0.22), transparent 36%), radial-gradient(circle at 88% 14%, rgba(168,85,247,0.26), transparent 40%), linear-gradient(180deg, #050a26 0%, #0d1244 48%, #170e45 100%)',
      }}
    >
      {/* 1. Cosmic Hero Header (Matches Mockup + Review Finder) */}
      <div className="relative flex items-start justify-between gap-3 flex-wrap pb-0.5">
        <div className="flex items-center gap-3 min-w-0">
          <ChainLogoSvg />
          <div className="min-w-0">
            <h2 className="text-xl sm:text-[25px] font-black tracking-tight leading-[1.08]">
              <span className="block text-white">Social Profile</span>
              <span className="block text-[#FACC15]">Link Organizer</span>
            </h2>
            <p className="text-[12px] text-cyan-100/85 font-medium tracking-wide mt-1">
              Organize &bull; Categorize &bull; Export
            </p>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-amber-400/55 bg-[#1a1345]/90 text-amber-300 text-[11px] font-bold whitespace-nowrap shrink-0 shadow-[0_0_16px_rgba(250,204,21,0.22)]">
          <Crown className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
          <span>Pro Tool</span>
        </div>
      </div>

      {/* 2. Mode Switcher (Basic Mode / AI Mode) */}
      {aiEnabled && (
        <div
          role="tablist"
          aria-label="Social Profile Link Organizer Mode"
          className="relative grid grid-cols-2 gap-1.5 p-1.5 rounded-full bg-[#070b22]/90 border border-indigo-400/30 shadow-inner"
        >
          <button
            type="button"
            role="tab"
            aria-selected={execMode === 'basic'}
            onClick={() => setExecMode('basic')}
            className={`inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-full text-sm font-bold whitespace-nowrap transition-all cursor-pointer ${
              execMode === 'basic'
                ? 'bg-gradient-to-r from-cyan-400 via-sky-500 to-blue-600 text-white shadow-[0_0_22px_rgba(34,211,238,0.45)]'
                : 'text-slate-300 hover:text-white hover:bg-white/5'
            }`}
          >
            <Settings className="w-4 h-4 shrink-0" />
            <span>Basic Mode</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={execMode === 'ai'}
            onClick={() => setExecMode('ai')}
            className={`inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-full text-sm font-bold whitespace-nowrap transition-all cursor-pointer ${
              execMode === 'ai'
                ? 'bg-gradient-to-r from-indigo-500 via-purple-600 to-fuchsia-600 text-white shadow-[0_0_22px_rgba(168,85,247,0.45)]'
                : 'bg-[#140e38]/75 text-indigo-100 hover:text-white'
            }`}
          >
            <Cpu className="w-4 h-4 shrink-0" />
            <span>AI Mode</span>
          </button>
        </div>
      )}

      {execMode === 'ai' ? (
        <div className="relative rounded-2xl bg-[#070f2e]/90 border border-indigo-400/30 p-3 sm:p-4">
          <AiModeToolWorkspace
            toolId="social-profile-organizer"
            settings={activeSettings}
            initialQuery={urlsInput}
            onSaveRecords={onSaveRecords}
            onRecordRun={onRecordRun}
            onNotify={onNotify}
            onOpenSettings={onOpenSettings}
            guardRun={guardRun}
          />
        </div>
      ) : (
        <div className="relative space-y-3.5">
          {/* 3. Clean 2-Pill Top Action Row Matching Mockup */}
          <div className="flex items-center justify-between gap-2.5 flex-wrap">
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gradient-to-r from-emerald-400 via-emerald-500 to-teal-600 hover:brightness-110 text-white text-xs sm:text-sm font-bold border border-white/25 shadow-[0_6px_20px_-4px_rgba(16,185,129,0.6)] cursor-pointer whitespace-nowrap transition-all">
              <Upload className="w-4 h-4 shrink-0" />
              <span>Import JSON/CSV</span>
              <input type="file" accept=".json,.csv,.txt" onChange={handleImportFile} className="hidden" />
            </label>

            <button
              type="button"
              onClick={handleClearAllData}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gradient-to-r from-rose-400 via-rose-500 to-pink-600 hover:brightness-110 text-white text-xs sm:text-sm font-bold border border-white/25 shadow-[0_6px_20px_-4px_rgba(244,63,94,0.6)] cursor-pointer whitespace-nowrap transition-all"
            >
              <Trash2 className="w-4 h-4 shrink-0" />
              <span>Clear Data</span>
            </button>
          </div>

          {/* 4. Dark Midnight Input Box (Glowing Cyan Border Like Review Finder) */}
          <div className="rounded-2xl bg-[#0b1342]/75 backdrop-blur-sm border border-cyan-400/45 p-3.5 sm:p-4 space-y-2.5 shadow-[0_0_22px_rgba(37,99,235,0.2)] focus-within:border-cyan-300 transition-colors">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-white">
              <Link2 className="w-4 h-4 text-cyan-300 shrink-0" />
              <span>Paste Social Profile Links Here...</span>
            </div>
            <textarea
              rows={4}
              value={urlsInput}
              onChange={(e) => setUrlsInput(e.target.value)}
              placeholder={'e.g. https://www.facebook.com/username\nhttps://www.gaf.com\nstripe.com\nOpenAI'}
              className="w-full rounded-xl bg-[#070d2c] border border-blue-400/25 px-3 py-2.5 text-white placeholder:text-slate-400/80 text-xs sm:text-[13px] font-mono resize-y focus:outline-none focus:border-cyan-300 min-h-[96px]"
            />
            <div className="flex items-center justify-between gap-2.5 flex-wrap pt-2 border-t border-blue-400/15 text-[11px] text-slate-300">
              <div className="flex items-center gap-3 flex-wrap">
                <label className="inline-flex items-center gap-1.5">
                  <span className="text-slate-400">Depth:</span>
                  <select
                    value={maxDepth}
                    onChange={(e) => setMaxDepth(Number(e.target.value))}
                    className="px-2 py-1 rounded-lg border border-blue-400/35 bg-[#070d2c] text-slate-100 text-[11px]"
                  >
                    <option value={0}>0 — Homepage Only</option>
                    <option value={1}>1 — Homepage + Key Pages</option>
                    <option value={2}>2 — Deep Crawl (2 Hops)</option>
                  </select>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={resolveRedirects}
                    onChange={(e) => setResolveRedirects(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  <span>Resolve Redirects</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={respectRobots}
                    onChange={(e) => setRespectRobots(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  <span>Respect robots.txt</span>
                </label>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() =>
                    setUrlsInput('https://www.gaf.com\nhttps://stripe.com\nhttps://openai.com')
                  }
                  className="px-2.5 py-1 rounded-lg border border-cyan-400/35 bg-[#070d2c] hover:border-cyan-300 text-cyan-300 text-[11px] font-semibold cursor-pointer whitespace-nowrap transition-colors"
                >
                  Load Sample
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAutoPickupOpen(true);
                    void collectDemoPickupUrls(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-emerald-400/55 bg-gradient-to-r from-emerald-500/20 to-cyan-500/20 hover:brightness-110 text-emerald-200 text-[11px] font-extrabold cursor-pointer whitespace-nowrap transition-all"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Auto Pickup</span>
                </button>
              </div>
            </div>
          </div>

          {autoPickupOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-slate-950/75 backdrop-blur-sm" onClick={() => setAutoPickupOpen(false)}>
              <div
                className="w-full max-w-md max-h-[80vh] overflow-auto rounded-2xl border border-cyan-400/55 bg-gradient-to-b from-[#060c2a] to-[#0c123c] p-4 text-slate-100 shadow-[0_24px_64px_rgba(2,6,23,0.85)] space-y-3"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2 text-sm font-black text-white">
                    <Sparkles className="w-4 h-4 text-cyan-300" />
                    <span>Auto Pickup URLs</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAutoPickupOpen(false)}
                    className="w-7 h-7 rounded-lg border border-slate-500/40 bg-slate-900/80 text-slate-200 inline-flex items-center justify-center cursor-pointer"
                    aria-label="Close Auto Pickup"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoPickupAppend}
                      onChange={(e) => setAutoPickupAppend(e.target.checked)}
                      className="accent-cyan-400"
                    />
                    <span>Append to existing links</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => void collectDemoPickupUrls(true)}
                    className="px-2.5 py-1 rounded-lg border border-cyan-400/45 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 text-[11px] font-bold cursor-pointer"
                  >
                    Scan Clipboard
                  </button>
                </div>

                {autoPickupStatus && (
                  <p className="text-[11px] leading-relaxed text-slate-300 bg-slate-950/60 border border-blue-400/20 rounded-xl px-2.5 py-2">
                    {autoPickupStatus}
                  </p>
                )}

                <div className="space-y-2">
                  {[
                    { label: 'Google Maps', list: autoPickupMaps, text: 'text-emerald-300', border: 'border-emerald-400/35', btn: 'bg-gradient-to-r from-emerald-600 to-teal-500' },
                    { label: 'Websites', list: autoPickupWebsites, text: 'text-sky-300', border: 'border-sky-400/35', btn: 'bg-gradient-to-r from-blue-600 to-cyan-500' },
                    { label: 'All URLs', list: autoPickupUrls, text: 'text-purple-300', border: 'border-purple-400/35', btn: 'bg-gradient-to-r from-violet-600 to-pink-500' },
                  ].map((grp) => (
                    <div key={grp.label} className={`rounded-xl border ${grp.border} bg-[#0b1436]/90 p-2.5 space-y-1.5`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-xs font-extrabold ${grp.text}`}>
                          {grp.label} ({grp.list.length})
                        </span>
                        <button
                          type="button"
                          disabled={grp.list.length === 0}
                          onClick={() => applyAutoPickupUrls(grp.list, `${grp.label} URL${grp.list.length === 1 ? '' : 's'}`)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold text-white border-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${grp.btn}`}
                        >
                          Load {grp.label}
                        </button>
                      </div>
                      {grp.list.length > 0 ? (
                        <div className="max-h-24 overflow-auto space-y-0.5 text-[10.5px] font-mono text-slate-300">
                          {grp.list.slice(0, 12).map((u) => (
                            <div key={u} className="truncate px-1.5 py-0.5 rounded bg-slate-950/65" title={u}>
                              {u}
                            </div>
                          ))}
                          {grp.list.length > 12 && (
                            <div className="text-[10px] text-slate-400 px-1.5">+ {grp.list.length - 12} more</div>
                          )}
                        </div>
                      ) : (
                        <div className="text-[10.5px] text-slate-400">No URLs in this group yet.</div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 5. Primary CTA: Run Organizer (Matches Review Finder Neon Gradient) */}
          <button
            type="button"
            disabled={scanState === 'scanning' || scanState === 'paused'}
            onClick={startScan}
            className="w-full py-3.5 px-6 rounded-2xl hover:brightness-110 active:scale-[0.99] text-white font-black text-sm sm:text-base tracking-wide border border-white/45 inline-flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60 transition-all shadow-[0_0_28px_rgba(56,189,248,0.45),0_0_32px_rgba(232,121,249,0.35)]"
            style={{
              background: 'linear-gradient(90deg, #06b6d4 0%, #2563eb 38%, #9333ea 74%, #ec4899 100%)',
            }}
          >
            <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-white shrink-0" />
            <span>{scanState === 'scanning' ? 'Scanning & Organizing...' : 'Run Organizer'}</span>
          </button>

          {/* Compact Live Controls Strip (Shown when scanning/paused or after results exist) */}
          {(scanState !== 'idle' || currentSession.profiles.length > 0 || scanError) && (
            <div className="flex items-center justify-between gap-2 flex-wrap px-1 text-xs">
              <span className={`font-semibold ${scanError ? 'text-rose-400' : 'text-cyan-200'}`}>
                {statusMessage}
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {scanState === 'scanning' && (
                  <button
                    type="button"
                    onClick={handlePause}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500 text-white text-[11px] font-bold cursor-pointer"
                  >
                    <Pause className="w-3 h-3" /> Pause
                  </button>
                )}
                {scanState === 'paused' && (
                  <button
                    type="button"
                    onClick={handleResume}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
                  >
                    <Play className="w-3 h-3" /> Resume
                  </button>
                )}
                {(scanState === 'scanning' || scanState === 'paused') && (
                  <button
                    type="button"
                    onClick={handleStop}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                  >
                    <Square className="w-3 h-3" /> Stop
                  </button>
                )}
                {scanState === 'idle' && currentSession.profiles.length > 0 && (
                  <button
                    type="button"
                    onClick={startScan}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-blue-400/40 bg-[#0b1642] text-slate-200 text-[11px] font-semibold cursor-pointer hover:border-cyan-400/60"
                  >
                    <RotateCcw className="w-3 h-3" /> Scan Again
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 6. Organized Results Card */}
          <div className="rounded-2xl bg-[#080f33]/85 border border-cyan-400/40 p-3.5 sm:p-4 space-y-3.5 shadow-[0_0_24px_rgba(37,99,235,0.18)]">
            {/* Header Row */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2.5">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
                  <rect x="3" y="13" width="4" height="8" rx="1.2" fill="#FACC15" />
                  <rect x="10" y="9" width="4" height="12" rx="1.2" fill="#4ADE80" />
                  <rect x="17" y="4" width="4" height="17" rx="1.2" fill="#38BDF8" />
                </svg>
                <span className="text-base font-extrabold text-white tracking-tight">Organized Results</span>
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="text-[11px] text-slate-400 tabular-nums font-mono">
                  Pages: {pagesDone} (Unlimited) &middot; {pct}%
                  {notFoundCount > 0 ? ` · Not Found: ${notFoundCount}` : ''}
                </span>
                <button
                  type="button"
                  onClick={handleViewResultsToggle}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-gradient-to-r from-indigo-500 to-purple-600 hover:brightness-110 text-white text-xs font-bold shadow-[0_6px_16px_-4px_rgba(124,58,237,0.6)] cursor-pointer whitespace-nowrap transition-all"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                  <span>{showDetailedTable ? (viewMode === 'website' ? 'Switch: All Links' : 'Switch: By Website') : 'View Results'}</span>
                  <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              </div>
            </div>

            {pct > 0 && (
              <div className="w-full h-1.5 rounded-full bg-[#0d1945] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-cyan-400 via-violet-500 to-pink-500 transition-all duration-200"
                  style={{ width: `${pct}%` }}
                />
              </div>
            )}

            {/* 6 Platform Summary Tiles (3x2 on desktop/tablet, 2x3 on narrow) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {platformTiles.map((tile) => {
                const isSelected = platformFilter === tile.key;
                return (
                  <button
                    key={tile.key}
                    type="button"
                    onClick={() => handlePlatformCardClick(tile.key)}
                    className={`rounded-xl px-3.5 py-2.5 flex items-center gap-3 text-left transition-all cursor-pointer border ${
                      isSelected
                        ? 'bg-[#10205c] border-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.3)]'
                        : 'bg-[#09143c] border-blue-400/25 hover:border-blue-300/50 hover:bg-[#0c1a4d]'
                    }`}
                  >
                    <PlatformBrandIcon kind={tile.key} />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-200 truncate">{tile.label}</div>
                      <div className={`text-xl font-extrabold tabular-nums leading-tight ${tile.countClass}`}>
                        {tile.count}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Bottom 3 Gradient Action Buttons Matching Reference Mockup */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleCopyAll}
                className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-gradient-to-r from-sky-400 via-blue-500 to-blue-600 hover:brightness-110 text-white text-xs sm:text-sm font-bold shadow-[0_6px_18px_-4px_rgba(37,99,235,0.55)] cursor-pointer whitespace-nowrap transition-all"
              >
                {copiedKey === 'all' ? <Check className="w-4 h-4 shrink-0" /> : <Copy className="w-4 h-4 shrink-0" />}
                <span>{copiedKey === 'all' ? 'Copied!' : `Copy All (${filteredRealUrls.length})`}</span>
              </button>

              <button
                type="button"
                onClick={() => handleExport('csv')}
                className="ext-extra-export-btn inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-gradient-to-r from-emerald-400 via-emerald-500 to-green-600 hover:brightness-110 text-white text-xs sm:text-sm font-bold shadow-[0_6px_18px_-4px_rgba(16,185,129,0.55)] cursor-pointer whitespace-nowrap transition-all"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>Export CSV</span>
              </button>

              <button
                type="button"
                onClick={() => handleExport('excel-csv')}
                className="ext-extra-export-btn inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-gradient-to-r from-emerald-400 via-teal-500 to-emerald-600 hover:brightness-110 text-white text-xs sm:text-sm font-bold shadow-[0_6px_18px_-4px_rgba(20,184,166,0.55)] cursor-pointer whitespace-nowrap transition-all"
              >
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                <span>Export Excel</span>
              </button>
            </div>
          </div>

          {/* 7. Expandable Merged Filter, Column Copy & Results Table */}
          {showDetailedTable && (
            <div ref={tableSectionRef} className="space-y-3 pt-1">
              <div className="rounded-2xl bg-[#081133]/95 border border-blue-400/25 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setPlatformFilter('all')}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                        platformFilter === 'all'
                          ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                          : 'bg-[#0b1642] border-blue-400/25 text-slate-200 hover:border-blue-300/50'
                      }`}
                    >
                      All Platforms ({realProfiles.length})
                    </button>
                    {(presentPlatforms.length > 0 ? presentPlatforms : ALL_SOCIAL_PLATFORMS.slice(0, 6)).map((p) => {
                      const cnt = realProfiles.filter((pr) => pr.platform === p).length;
                      const isSelected =
                        platformFilter !== 'all' &&
                        platformFilter !== 'Not Found' &&
                        platformFilter !== 'Others' &&
                        (p === platformFilter ||
                          (/^(?:x\s*\(\s*twitter\s*\)|twitter)$/i.test(platformFilter) &&
                            /^(?:x\s*\(\s*twitter\s*\)|twitter|x)$/i.test(p)));
                      return (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setPlatformFilter((prev) => (prev === p ? 'all' : p))}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                            isSelected
                              ? 'bg-indigo-500 text-white border-indigo-400'
                              : 'bg-[#0b1642] border-blue-400/25 text-slate-200 hover:border-blue-300/50'
                          }`}
                        >
                          {formatPlatformPillLabel(p)} ({cnt})
                        </button>
                      );
                    })}
                    {notFoundCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setPlatformFilter((prev) => (prev === 'Not Found' ? 'all' : 'Not Found'))}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                          platformFilter === 'Not Found'
                            ? 'bg-rose-600 text-white border-rose-500'
                            : 'bg-rose-950/50 border-rose-500/40 text-rose-300'
                        }`}
                      >
                        Not Found ({notFoundCount})
                      </button>
                    )}
                    {platformFilter !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setPlatformFilter('all')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-400/35 text-rose-300 text-[11px] cursor-pointer"
                      >
                        <X className="w-3 h-3" /> Clear Filter
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-semibold text-slate-300 tabular-nums">
                      {viewMode === 'website'
                        ? `${websiteMatrix.rows.length} / ${totalUniqueWebsites} Website(s) · ${filteredRealUrls.length} Link(s)`
                        : `Showing ${filteredProfiles.length} / ${currentSession.profiles.length} Link(s)`}
                    </span>
                    <div className="inline-flex rounded-lg border border-blue-400/30 overflow-hidden bg-[#060c26] p-0.5">
                      <button
                        type="button"
                        onClick={() => setViewMode('website')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                          viewMode === 'website'
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        By Website ({websiteMatrix.rows.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('links')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                          viewMode === 'links'
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        All Links ({filteredProfiles.length})
                      </button>
                    </div>
                  </div>
                </div>

                {/* Columnar Copy + Scope + TXT + Save to Workspace */}
                <div className="flex items-center gap-2 flex-wrap pt-2 border-t border-blue-400/15">
                  <button
                    type="button"
                    onClick={handleCopyColumnsExcel}
                    className="ext-extra-excel-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-indigo-500 to-violet-600 text-white text-[11px] font-bold cursor-pointer hover:brightness-110"
                  >
                    {copiedKey === 'excel' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedKey === 'excel' ? 'Columns Copied!' : 'Copy Columns (Excel)'}</span>
                  </button>

                  <select
                    value={exportScope}
                    onChange={(e) => setExportScope(e.target.value as 'filtered' | 'all' | 'selected-platforms')}
                    className="px-2.5 py-1.5 rounded-lg border border-blue-400/30 bg-[#0d1947] text-slate-100 text-[11px]"
                  >
                    <option value="filtered">Export: Current Filtered View</option>
                    <option value="all">Export: All Results ({currentSession.profiles.length})</option>
                    <option value="selected-platforms">Export: Selected Platforms Only</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => handleExport('txt')}
                    className="ext-extra-export-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-blue-400/30 bg-[#0b1642] text-slate-200 text-[11px] font-semibold cursor-pointer hover:border-cyan-400/50"
                  >
                    <Download className="w-3.5 h-3.5" /> TXT
                  </button>

                  {filteredRealUrls.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        onSaveRecords(
                          filteredProfiles
                            .filter((p) => !isNotFoundSocialItem(p))
                            .map((p) => ({
                              title: `${p.platform} (${p.profileType}) — ${deriveWebsiteHost(p)}`,
                              url: p.profileUrl,
                              sourceUrl: p.sourcePageUrl,
                              category: 'Business Research',
                              tags: [p.platform, p.profileType],
                              verificationStatus: 'organized',
                              toolId: 'social-profile-organizer',
                            }))
                        )
                      }
                      className="ext-extra-save-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer ml-auto"
                    >
                      <Save className="w-3.5 h-3.5" /> Save to Workspace
                    </button>
                  )}
                </div>

                {presentPlatforms.length > 0 && (
                  <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                    <span className="font-semibold text-slate-400">Select Platforms:</span>
                    {presentPlatforms.map((plat) => {
                      const checked = selectedPlatforms.includes(plat);
                      const cnt = currentSession.profiles.filter((p) => p.platform === plat).length;
                      return (
                        <label
                          key={plat}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-blue-400/25 bg-[#0b1642] text-slate-200 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            className="accent-cyan-400"
                            onChange={(e) => {
                              if (e.target.checked) setSelectedPlatforms([...selectedPlatforms, plat]);
                              else setSelectedPlatforms(selectedPlatforms.filter((p) => p !== plat));
                            }}
                          />
                          <span>
                            {formatPlatformPillLabel(plat)} ({cnt})
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}

                {currentSession.scanLogs.length > 0 && (
                  <details className="text-[11px] text-slate-400">
                    <summary className="cursor-pointer font-medium hover:text-slate-200">
                      Scanned Pages Log ({currentSession.scanLogs.length})
                    </summary>
                    <div className="mt-1.5 max-h-28 overflow-y-auto font-mono space-y-0.5 pl-1">
                      {currentSession.scanLogs.map((l, idx) => (
                        <div key={idx}>
                          [{l.status}] {l.url} (+{l.found} social)
                        </div>
                      ))}
                    </div>
                  </details>
                )}
              </div>

              {/* Results Table */}
              <div className="border border-blue-400/30 rounded-xl bg-[#050b22] overflow-x-auto max-h-80 overflow-y-auto">
                {viewMode === 'website' ? (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[#0b153d] text-[11px] uppercase text-slate-300 sticky top-0 z-10">
                      <tr>
                        <th className="p-2.5 w-10">#</th>
                        {websiteMatrix.headers.map((h) => (
                          <th key={h} className="p-2.5 whitespace-nowrap">
                            {h}
                          </th>
                        ))}
                        <th className="p-2.5 whitespace-nowrap">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-blue-400/15">
                      {websiteMatrix.rows.length === 0 ? (
                        <tr>
                          <td colSpan={websiteMatrix.headers.length + 2} className="p-6 text-center text-slate-400">
                            {currentSession.profiles.length > 0
                              ? 'No websites match your active filter.'
                              : 'No social links organized yet. Paste links or websites above and click Run Organizer.'}
                          </td>
                        </tr>
                      ) : (
                        websiteMatrix.rows.map((row, rowIdx) => {
                          const siteName = row[0] || 'Target';
                          const platformCells = row.slice(1);
                          const isRowNotFound = platformCells.every((c) => !c || c === 'Not Found');
                          const foundUrlsCount = platformCells.reduce((acc, c) => {
                            if (!c || c === 'Not Found') return acc;
                            return acc + c.split(' | ').filter(Boolean).length;
                          }, 0);
                          return (
                            <tr key={`${siteName}_${rowIdx}`} className="hover:bg-blue-500/10 align-top">
                              <td className="p-2.5 text-slate-400 font-mono tabular-nums">{rowIdx + 1}</td>
                              <td className="p-2.5 font-mono font-semibold text-white whitespace-nowrap">
                                {siteName}
                              </td>
                              {platformCells.map((cellVal, colIdx) => {
                                if (!cellVal || cellVal === 'Not Found') {
                                  return (
                                    <td key={colIdx} className="p-2.5 whitespace-nowrap">
                                      {isRowNotFound ? (
                                        <span className="text-rose-400 font-semibold">Not Found</span>
                                      ) : (
                                        <span className="text-slate-500">—</span>
                                      )}
                                    </td>
                                  );
                                }
                                const urls = cellVal.split(' | ').filter(Boolean);
                                return (
                                  <td key={colIdx} className="p-2.5 max-w-[230px] font-mono">
                                    <div className="flex flex-col gap-1">
                                      {urls.map((u, uIdx) => (
                                        <a
                                          key={uIdx}
                                          href={u}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          title={u}
                                          className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200 hover:underline truncate"
                                        >
                                          <span className="truncate">{u}</span>
                                          <ExternalLink className="w-3 h-3 shrink-0" />
                                        </a>
                                      ))}
                                    </div>
                                  </td>
                                );
                              })}
                              <td className="p-2.5 whitespace-nowrap">
                                {isRowNotFound ? (
                                  <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 font-semibold">
                                    Not Found
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-semibold">
                                    {foundUrlsCount} Found
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                ) : (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[#0b153d] text-[11px] uppercase text-slate-300 sticky top-0 z-10">
                      <tr>
                        <th className="p-2.5">Website</th>
                        <th className="p-2.5">Platform Name</th>
                        <th className="p-2.5">Profile URL</th>
                        <th className="p-2.5">Profile Type</th>
                        <th className="p-2.5">Source Page URL</th>
                        <th className="p-2.5">Verification Status</th>
                        <th className="p-2.5">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-blue-400/15">
                      {filteredProfiles.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="p-6 text-center text-slate-400">
                            {currentSession.profiles.length > 0
                              ? 'No social profiles match your active filter.'
                              : 'No social links organized yet. Paste links or websites above and click Run Organizer.'}
                          </td>
                        </tr>
                      ) : (
                        filteredProfiles.map((item) => (
                          <tr key={item.id} className="hover:bg-blue-500/10">
                            {editingId === item.id ? (
                              <>
                                <td className="p-2 font-mono text-slate-300 max-w-[130px] truncate">
                                  {deriveWebsiteHost(item)}
                                </td>
                                <td className="p-2">
                                  <input
                                    value={editDraft.platform}
                                    onChange={(e) => setEditDraft({ ...editDraft, platform: e.target.value })}
                                    className="w-full px-2 py-1 rounded border border-blue-400/35 bg-[#0c1742] text-white"
                                  />
                                </td>
                                <td className="p-2">
                                  <input
                                    value={editDraft.profileUrl}
                                    onChange={(e) => setEditDraft({ ...editDraft, profileUrl: e.target.value })}
                                    className="w-full px-2 py-1 rounded border border-blue-400/35 bg-[#0c1742] text-white font-mono"
                                  />
                                </td>
                                <td className="p-2">
                                  <input
                                    value={editDraft.profileType}
                                    onChange={(e) => setEditDraft({ ...editDraft, profileType: e.target.value })}
                                    className="w-full px-2 py-1 rounded border border-blue-400/35 bg-[#0c1742] text-white"
                                  />
                                </td>
                                <td className="p-2 max-w-[160px] truncate font-mono text-slate-400">{item.sourcePageUrl}</td>
                                <td className="p-2">
                                  <input
                                    value={editDraft.verificationStatus}
                                    onChange={(e) => setEditDraft({ ...editDraft, verificationStatus: e.target.value })}
                                    className="w-full px-2 py-1 rounded border border-blue-400/35 bg-[#0c1742] text-white"
                                  />
                                </td>
                                <td className="p-2 flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      upsertSession({
                                        ...currentSession,
                                        profiles: currentSession.profiles.map((p) =>
                                          p.id === item.id ? { ...p, ...editDraft } : p
                                        ),
                                      });
                                      setEditingId(null);
                                      onNotify('Updated social profile.');
                                    }}
                                    className="p-1 rounded bg-emerald-600 text-white cursor-pointer"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingId(null)}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-blue-400/30 text-[11px] font-semibold cursor-pointer"
                                  >
                                    <X className="w-3 h-3" />
                                    <span>Cancel</span>
                                  </button>
                                </td>
                              </>
                            ) : (
                              <>
                                <td className="p-2.5 max-w-[140px] truncate font-mono text-slate-200">
                                  {deriveWebsiteHost(item)}
                                </td>
                                <td className="p-2.5">
                                  {isNotFoundSocialItem(item) ? (
                                    <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 font-semibold whitespace-nowrap">
                                      Not Found
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded bg-blue-500/25 text-cyan-200 font-semibold whitespace-nowrap">
                                      {item.platform}
                                    </span>
                                  )}
                                </td>
                                <td className="p-2.5 max-w-[260px] truncate font-mono">
                                  {isNotFoundSocialItem(item) ? (
                                    <span className="text-rose-400 font-semibold">Not Found</span>
                                  ) : (
                                    <a
                                      href={item.profileUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-cyan-300 hover:underline"
                                    >
                                      <span className="truncate">{item.profileUrl}</span>
                                      <ExternalLink className="w-3 h-3 shrink-0" />
                                    </a>
                                  )}
                                </td>
                                <td className="p-2.5 text-slate-300 whitespace-nowrap">
                                  {isNotFoundSocialItem(item) ? '—' : item.profileType}
                                </td>
                                <td className="p-2.5 max-w-[200px] truncate font-mono text-slate-400">
                                  {/^https?:\/\//i.test(item.sourcePageUrl) ? (
                                    <a
                                      href={item.sourcePageUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="hover:underline"
                                    >
                                      {item.sourcePageUrl}
                                    </a>
                                  ) : (
                                    item.sourcePageUrl
                                  )}
                                </td>
                                <td className="p-2.5 whitespace-nowrap">
                                  {isNotFoundSocialItem(item) ? (
                                    <span className="inline-flex items-center gap-1 text-rose-400 font-medium">
                                      Not Found
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                                      {item.verificationStatus}
                                    </span>
                                  )}
                                </td>
                                <td className="p-2.5 flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingId(item.id);
                                      setEditDraft({
                                        platform: item.platform,
                                        profileUrl: item.profileUrl,
                                        profileType: item.profileType,
                                        verificationStatus: item.verificationStatus,
                                      });
                                    }}
                                    className="p-1 rounded border border-blue-400/30 hover:bg-blue-500/20 cursor-pointer"
                                    title="Edit"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      upsertSession({
                                        ...currentSession,
                                        profiles: currentSession.profiles.filter((p) => p.id !== item.id),
                                      })
                                    }
                                    className="p-1 rounded border border-blue-400/30 text-rose-400 hover:bg-rose-500/20 cursor-pointer"
                                    title="Delete"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </>
                            )}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Unified Cosmic Footer (Matches Review Finder) */}
      <div className="flex items-center justify-center gap-2 text-[11px] text-slate-300 mt-3 pt-2.5 border-t border-white/10 flex-wrap">
        <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
        <span>Organize, deduplicate &amp; export real social profile links</span>
        <span className="text-slate-600">&bull;</span>
        <span className="text-cyan-200/85 font-semibold">&copy; Bikash Ahammed</span>
      </div>
    </div>
  );
}
