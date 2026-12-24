import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MapPin,
  Pause,
  Square,
  Settings2,
  FileSpreadsheet,
  FileText,
  Copy,
  Trash2,
  Search,
  Globe,
  Phone,
  Share2,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Loader2,
  ChevronLeft,
  ChevronRight,
  KeyRound,
  Star,
  Pencil,
  Check,
  X,
  RotateCcw,
  ShieldCheck,
  Link2,
  Store,
  Rocket,
  Crown,
  ArrowRight,
  Braces,
  Sparkles,
} from 'lucide-react';
import { ToolkitSettings, WorkspaceRecord } from '../../types/toolkit';
import { loadLocalSecrets, saveLocalSecrets } from '../../lib/storage';
import {
  GMAPS_PRESETS,
  GMAPS_TARGET_LIMITS,
  GmapsBusinessRecord,
  GmapsDataSource,
  GmapsExtractionProgress,
  GmapsInputMode,
  dedupeGmapsRecords,
  enrichMissingPhonesAndWebsites,
  exportGmapsToTsv,
  exportGmapsToXlsx,
  getGridDimensionForTarget,
  runGmapsExtraction,
} from '../../lib/gmapsExtractor';
import {
  MasterSocialState,
  SocialExtractionStatus,
  SocialScanJob,
  applySocialResultToMaster,
  createSocialScanJobForRecord,
  extractDomainHost,
  runSocialJobsQueue,
  splitCellUrls,
  syncBusinessIdCounterFromExisting,
  validateFourPlatformUrl,
  validateMasterDataset,
} from '../../lib/gmapsSocialBridge';
import {
  buildCsvBlobChunked,
  buildJsonBlobChunked,
  deleteTaskJob,
  downloadBlobSafely,
  loadLatestJobForTool,
  recordDiagnostic,
  saveTaskJob,
} from '../../lib/toolStability';

interface GmapsExtractorToolProps {
  settings: ToolkitSettings;
  onOpenSettings?: () => void;
  onSaveRecords: (items: Array<Partial<WorkspaceRecord> & { title: string }>) => Promise<void>;
  onRecordRun: (summary: string, duplicatesDelta?: number) => Promise<void>;
  onNotify: (msg: string) => void;
  guardRun: <T>(fn: () => Promise<T>) => Promise<T>;
}

type FilterMode = 'all' | 'missing-phone' | 'missing-website' | 'missing-socials' | 'conflicts';
type SortField = 'businessId' | 'businessName' | 'city' | 'category';

const STORAGE_PROXY_KEY = 'gmaps_extractor_proxy_url_v1';
const STORAGE_CONFIG_KEY = 'gmaps_extractor_config_v1';

const COL_LETTERS = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L',
  'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W',
];

const SHEET_COLUMNS: Array<{
  key: keyof GmapsBusinessRecord;
  letter: string;
  header: string;
  width: string;
  isLink?: boolean;
  isSocial?: 'Facebook' | 'Instagram' | 'LinkedIn' | 'X (Twitter)';
  readonly?: boolean;
}> = [
  { key: 'businessId', letter: COL_LETTERS[0], header: 'Business ID', width: 'min-w-[108px]', readonly: true },
  { key: 'businessName', letter: COL_LETTERS[1], header: 'Business Name', width: 'min-w-[190px]' },
  { key: 'phoneNumber', letter: COL_LETTERS[2], header: 'Phone Number', width: 'min-w-[140px]' },
  { key: 'websiteUrl', letter: COL_LETTERS[3], header: 'Website', width: 'min-w-[195px]', isLink: true },
  { key: 'address', letter: COL_LETTERS[4], header: 'Address', width: 'min-w-[220px]' },
  { key: 'city', letter: COL_LETTERS[5], header: 'City', width: 'min-w-[115px]' },
  { key: 'state', letter: COL_LETTERS[6], header: 'State', width: 'min-w-[80px]' },
  { key: 'zipCode', letter: COL_LETTERS[7], header: 'ZIP Code', width: 'min-w-[90px]' },
  { key: 'country', letter: COL_LETTERS[8], header: 'Country', width: 'min-w-[95px]' },
  { key: 'category', letter: COL_LETTERS[9], header: 'Business Category', width: 'min-w-[140px]' },
  { key: 'googleMapsUrl', letter: COL_LETTERS[10], header: 'Google Maps URL', width: 'min-w-[185px]', isLink: true },
  { key: 'rating', letter: COL_LETTERS[11], header: 'Business Rating', width: 'min-w-[95px]' },
  { key: 'reviewCount', letter: COL_LETTERS[12], header: 'Review Count', width: 'min-w-[95px]' },
  { key: 'facebook', letter: COL_LETTERS[13], header: 'Facebook', width: 'min-w-[185px]', isLink: true, isSocial: 'Facebook' },
  { key: 'instagram', letter: COL_LETTERS[14], header: 'Instagram', width: 'min-w-[185px]', isLink: true, isSocial: 'Instagram' },
  { key: 'linkedin', letter: COL_LETTERS[15], header: 'LinkedIn', width: 'min-w-[185px]', isLink: true, isSocial: 'LinkedIn' },
  { key: 'twitterX', letter: COL_LETTERS[16], header: 'Twitter/X', width: 'min-w-[185px]', isLink: true, isSocial: 'X (Twitter)' },
  { key: 'phoneSourceUrl', letter: COL_LETTERS[17], header: 'Phone Source URL', width: 'min-w-[175px]', isLink: true },
  { key: 'websiteSourceUrl', letter: COL_LETTERS[18], header: 'Website Source URL', width: 'min-w-[175px]', isLink: true },
  { key: 'socialSourceUrl', letter: COL_LETTERS[19], header: 'Social Source URL', width: 'min-w-[175px]', isLink: true },
  { key: 'phoneVerificationStatus', letter: COL_LETTERS[20], header: 'Phone Verification Status', width: 'min-w-[140px]' },
  { key: 'websiteVerificationStatus', letter: COL_LETTERS[21], header: 'Website Verification Status', width: 'min-w-[150px]' },
  { key: 'socialExtractionStatus', letter: COL_LETTERS[22], header: 'Social Extraction Status', width: 'min-w-[145px]', readonly: true },
];

function triggerTextDownload(filename: string, text: string, mime: string) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener noreferrer';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

function excelStatusBadge(status: SocialExtractionStatus): string {
  switch (status) {
    case 'Found':
      return 'bg-emerald-100 text-emerald-800 border-emerald-300';
    case 'Scanning':
      return 'bg-sky-100 text-sky-800 border-sky-300 animate-pulse';
    case 'Failed':
      return 'bg-rose-100 text-rose-800 border-rose-300';
    case 'Conflict':
      return 'bg-amber-100 text-amber-800 border-amber-400';
    case 'Not Found':
      return 'bg-slate-100 text-slate-700 border-slate-300';
    case 'No Website':
      return 'bg-slate-100 text-slate-500 border-slate-200';
    case 'Cancelled':
      return 'bg-orange-100 text-orange-800 border-orange-300';
    default:
      return 'bg-indigo-100 text-indigo-800 border-indigo-300';
  }
}

function readSharedExtConfig(): {
  defaultMode?: GmapsDataSource;
  defaultTarget?: number;
  autoEnrichContacts?: boolean;
  autoEnrichSocials?: boolean;
  proxyBaseUrl?: string;
} {
  try {
    const raw = localStorage.getItem(STORAGE_CONFIG_KEY);
    return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function writeSharedExtConfig(patch: Record<string, unknown>) {
  try {
    const cur = readSharedExtConfig();
    localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify({ ...cur, ...patch }));
  } catch {
    // ignore
  }
}

export function GmapsExtractorTool({
  settings,
  onOpenSettings,
  onSaveRecords,
  onRecordRun,
  onNotify,
  guardRun,
}: GmapsExtractorToolProps) {
  const toolCfg = (settings.toolConfigs?.['gmaps-business-extractor'] || {}) as Record<string, unknown>;
  const savedExtCfg = useMemo(() => readSharedExtConfig(), []);

  const [inputMode, setInputMode] = useState<GmapsInputMode>('url');
  const [mode, setMode] = useState<GmapsDataSource>(() => {
    const m = toolCfg.defaultMode ?? savedExtCfg.defaultMode;
    return m === 'places' ? 'places' : 'free';
  });
  const [query, setQuery] = useState<string>('');
  const [targetLimit, setTargetLimit] = useState<number>(() => {
    const n = Number(toolCfg.defaultTarget ?? savedExtCfg.defaultTarget);
    return GMAPS_TARGET_LIMITS.some((t) => t.value === n) ? n : 125;
  });
  const [autoEnrichContacts, setAutoEnrichContacts] = useState<boolean>(() => {
    const v = toolCfg.autoEnrichContacts ?? savedExtCfg.autoEnrichContacts;
    return v !== undefined ? Boolean(v) : true;
  });
  const [autoEnrichSocials, setAutoEnrichSocials] = useState<boolean>(() => {
    const v = toolCfg.autoEnrichSocials ?? savedExtCfg.autoEnrichSocials;
    return v !== undefined ? Boolean(v) : true;
  });

  // Setup Drawer state (linked to local Chrome Extension config)
  const [setupOpen, setSetupOpen] = useState(false);
  const [serverKeyConfigured, setServerKeyConfigured] = useState(false);
  const [customApiKey, setCustomApiKey] = useState('');
  const [proxyBaseUrl, setProxyBaseUrl] = useState(() => {
    try {
      return savedExtCfg.proxyBaseUrl || localStorage.getItem(STORAGE_PROXY_KEY) || '';
    } catch {
      return '';
    }
  });

  // Sync whenever global extension settings change
  useEffect(() => {
    if (toolCfg.defaultMode === 'places' || toolCfg.defaultMode === 'free') {
      setMode(toolCfg.defaultMode);
    }
    if (toolCfg.defaultTarget) {
      const n = Number(toolCfg.defaultTarget);
      if (GMAPS_TARGET_LIMITS.some((t) => t.value === n)) setTargetLimit(n);
    }
    if (toolCfg.autoEnrichContacts !== undefined) {
      setAutoEnrichContacts(Boolean(toolCfg.autoEnrichContacts));
    }
    if (toolCfg.autoEnrichSocials !== undefined) {
      setAutoEnrichSocials(Boolean(toolCfg.autoEnrichSocials));
    }
  }, [toolCfg.defaultMode, toolCfg.defaultTarget, toolCfg.autoEnrichContacts, toolCfg.autoEnrichSocials]);

  // Extraction state
  const [runState, setRunState] = useState<'idle' | 'running' | 'paused' | 'stopped'>('idle');
  const controlRef = useRef<'running' | 'paused' | 'stopped'>('running');
  const [progress, setProgress] = useState<GmapsExtractionProgress | null>(null);
  const [enrichingContacts, setEnrichingContacts] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [previewIdx, setPreviewIdx] = useState(0);

  // Master Social State
  const [masterState, setMasterState] = useState<MasterSocialState>({
    records: [],
    activeJobs: {},
    completedJobIds: [],
    unmatchedResults: [],
    ignoredDuplicatesCount: 0,
    discardedPlatformCount: 0,
  });
  const masterStateRef = useRef(masterState);
  useEffect(() => {
    masterStateRef.current = masterState;
  }, [masterState]);

  const [socialScanning, setSocialScanning] = useState(false);
  const [socialProgress, setSocialProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 });
  const socialCancelRef = useRef(false);
  const socialGenRef = useRef(0);
  const [showUnmatched, setShowUnmatched] = useState(false);

  // Excel Sheet Table state (paginated & debounced for 3,000+ rows)
  const [tableSearch, setTableSearch] = useState('');
  const [debouncedTableSearch, setDebouncedTableSearch] = useState('');
  const [sheetPage, setSheetPage] = useState(1);
  const [sheetPageSize, setSheetPageSize] = useState(50);
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | SocialExtractionStatus>('all');
  const [sortField, setSortField] = useState<SortField>('businessId');
  const [sortAsc, setSortAsc] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [activeCell, setActiveCell] = useState<{ rowIdx: number; colIdx: number } | null>(null);
  const [formulaDraft, setFormulaDraft] = useState('');
  const [editingCell, setEditingCell] = useState<{
    businessId: string;
    field: keyof GmapsBusinessRecord;
    value: string;
  } | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [exportBusy, setExportBusy] = useState<string>('');
  const activeJobIdRef = useRef<string>(`GMAPS-JOB-${Date.now()}`);
  const checkpointHydratedRef = useRef(false);

  const records = masterState.records;

  // Debounce table search so 3K-5K row sheets never lag on keystroke
  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedTableSearch(tableSearch);
      setSheetPage(1);
    }, 180);
    return () => window.clearTimeout(t);
  }, [tableSearch]);

  // Restore last saved IndexedDB checkpoint on mount (survives refresh)
  useEffect(() => {
    let active = true;
    loadLatestJobForTool<GmapsBusinessRecord>('gmaps-business-extractor').then((job) => {
      checkpointHydratedRef.current = true;
      if (!active || !job || !Array.isArray(job.results) || job.results.length === 0) return;
      activeJobIdRef.current = job.jobId;
      syncBusinessIdCounterFromExisting(job.results);
      setMasterState((prev) => {
        if (prev.records.length > 0) return prev;
        return {
          ...prev,
          records: job.results,
        };
      });
    });
    return () => {
      active = false;
    };
  }, []);

  // Debounced IndexedDB checkpoint save whenever extracted records change
  useEffect(() => {
    if (!checkpointHydratedRef.current || records.length === 0) return;
    const t = window.setTimeout(() => {
      void saveTaskJob<GmapsBusinessRecord>({
        jobId: activeJobIdRef.current,
        toolId: 'gmaps-business-extractor',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        status: runState === 'running' ? 'RUNNING' : runState === 'paused' ? 'PAUSED' : 'COMPLETED',
        totalCount: records.length,
        completedCount: records.length,
        failedCount: 0,
        pendingCount: 0,
        currentBatch: 1,
        totalBatches: 1,
        lastCheckpointIndex: records.length - 1,
        query,
        results: records,
      });
    }, 650);
    return () => window.clearTimeout(t);
  }, [records, runState, query]);

  useEffect(() => {
    const local = loadLocalSecrets();
    if (local.googleMapsApiKey) {
      setCustomApiKey(local.googleMapsApiKey);
    }
    const base = proxyBaseUrl.trim().replace(/\/+$/, '');
    fetch(`${base}/api/places/status`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.ok) setServerKeyConfigured(Boolean(d.configured));
      })
      .catch(() => {});
  }, [proxyBaseUrl]);

  const handleChangeMode = (nextMode: GmapsDataSource) => {
    setMode(nextMode);
    writeSharedExtConfig({ defaultMode: nextMode });
  };

  const handleChangeTarget = (val: number) => {
    setTargetLimit(val);
    writeSharedExtConfig({ defaultTarget: val });
  };

  const handleSaveSetup = () => {
    const local = loadLocalSecrets();
    saveLocalSecrets({
      ...local,
      googleMapsApiKey: customApiKey.trim(),
    });
    const cleanProxy = proxyBaseUrl.trim();
    try {
      localStorage.setItem(STORAGE_PROXY_KEY, cleanProxy);
    } catch {
      // ignore
    }
    writeSharedExtConfig({
      proxyBaseUrl: cleanProxy,
      defaultMode: mode,
      defaultTarget: targetLimit,
      autoEnrichContacts,
      autoEnrichSocials,
    });
    setSetupOpen(false);
    onNotify('Settings synced with Chrome Extension config (API key saved locally only).');
  };

  const handleSelectInputMode = (next: GmapsInputMode) => {
    setInputMode(next);
    if (next === 'search' && !query.trim()) {
      setQuery(GMAPS_PRESETS[0]);
    }
  };

  const handleStartExtraction = async () => {
    const effectiveQuery = query.trim() || (inputMode === 'search' ? GMAPS_PRESETS[0] : '');
    if (!effectiveQuery) {
      setErrorMsg(
        inputMode === 'url'
          ? 'Please paste one or more Google Maps URLs (or switch to Business Search).'
          : 'Please enter a business search query (e.g., Locksmith in New York City, USA).'
      );
      return;
    }

    setErrorMsg('');
    setConfirmClearOpen(false);
    controlRef.current = 'running';
    setRunState('running');
    setSelectedIds(new Set());
    setPreviewIdx(0);
    setActiveCell(null);
    syncBusinessIdCounterFromExisting(masterStateRef.current.records);

    await guardRun(async () => {
      try {
        const extracted = await runGmapsExtraction({
          query: effectiveQuery,
          inputMode,
          mode,
          targetLimit,
          autoEnrichContacts,
          customApiKey: customApiKey.trim() || undefined,
          proxyBaseUrl: proxyBaseUrl.trim() || undefined,
          getControlState: () => controlRef.current,
          onProgress: (prog) => {
            const deduped = dedupeGmapsRecords(prog.records);
            setProgress({
              ...prog,
              records: deduped.records,
              duplicatesRemoved: prog.duplicatesRemoved + deduped.removedCount,
            });
            setMasterState((prev) => ({
              ...prev,
              records: deduped.records,
            }));
          },
        });

        const dedupedFinal = dedupeGmapsRecords(extracted);
        const finalRecords = dedupedFinal.records;

        setMasterState({
          records: finalRecords,
          activeJobs: {},
          unmatchedResults: [],
          completedJobIds: [],
          ignoredDuplicatesCount: dedupedFinal.removedCount,
          discardedPlatformCount: 0,
        });

        const withPhone = finalRecords.filter((r) => r.phoneNumber).length;
        const withWebsite = finalRecords.filter((r) => r.websiteUrl).length;

        await onRecordRun(
          `${mode === 'places' ? 'ai Mode' : 'Free Mode'} extracted ${finalRecords.length} business(es) (${withPhone} phone, ${withWebsite} site)`,
          (progress?.duplicatesRemoved || 0) + dedupedFinal.removedCount
        );
        if (finalRecords.length > 0) {
          await onSaveRecords(
            finalRecords.slice(0, 100).map((r) => ({
              title: `${r.businessId} — ${r.businessName}`,
              url: r.googleMapsUrl || r.websiteUrl,
              category: 'Business Research',
              notes: [r.category, r.phoneNumber, r.websiteUrl, r.address].filter(Boolean).join(' | '),
            }))
          );
          onNotify(
            `Extracted ${finalRecords.length} unique business(es): ${withPhone} phones, ${withWebsite} websites${dedupedFinal.removedCount ? ` (${dedupedFinal.removedCount} duplicate removed)` : ''}.`
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Extraction failed.';
        setErrorMsg(msg);
        onNotify(msg);
      } finally {
        setRunState('idle');
      }
    });
  };

  const handleEnrichMissingContacts = async () => {
    const missing = masterStateRef.current.records.filter((r) => !r.phoneNumber || !r.websiteUrl);
    if (missing.length === 0) {
      onNotify('100% complete — every row already has a phone number and website!');
      return;
    }
    setEnrichingContacts(true);
    controlRef.current = 'running';
    try {
      const updated = await enrichMissingPhonesAndWebsites(masterStateRef.current.records, {
        usePlacesFallback: mode === 'places',
        customApiKey: customApiKey.trim() || undefined,
        proxyBaseUrl: proxyBaseUrl.trim() || undefined,
        maxItems: 120,
        getControlState: () => controlRef.current,
        onBatchUpdate: (recs, done, total) => {
          const dedupedBatch = dedupeGmapsRecords(recs);
          const wp = dedupedBatch.records.filter((r) => r.phoneNumber).length;
          const ww = dedupedBatch.records.filter((r) => r.websiteUrl).length;
          setMasterState((prev) => ({ ...prev, records: dedupedBatch.records }));
          setProgress({
            phase: `Recovering phone & website (${done}/${total}) — ${wp}/${dedupedBatch.records.length} phones • ${ww}/${dedupedBatch.records.length} sites`,
            foundCount: dedupedBatch.records.length,
            withPhone: wp,
            withWebsite: ww,
            withSocials: dedupedBatch.records.filter((r) => r.facebook || r.instagram || r.linkedin || r.twitterX).length,
            duplicatesRemoved: dedupedBatch.removedCount,
            sectorsScanned: done,
            totalSectors: total,
            targetLimit: dedupedBatch.records.length,
            pct: Math.round((done / Math.max(1, total)) * 100),
            records: dedupedBatch.records,
          });
        },
      });
      const dedupedFinal = dedupeGmapsRecords(updated);
      const wp = dedupedFinal.records.filter((r) => r.phoneNumber).length;
      const ww = dedupedFinal.records.filter((r) => r.websiteUrl).length;
      setMasterState((prev) => ({ ...prev, records: dedupedFinal.records }));
      onNotify(`Contact recovery done: ${wp}/${dedupedFinal.records.length} phones • ${ww}/${dedupedFinal.records.length} websites.`);
    } finally {
      setEnrichingContacts(false);
    }
  };

  const handleTogglePause = () => {
    if (runState === 'running') {
      controlRef.current = 'paused';
      setRunState('paused');
    } else if (runState === 'paused') {
      controlRef.current = 'running';
      setRunState('running');
    }
  };

  const handleStop = () => {
    controlRef.current = 'stopped';
    setRunState('stopped');
  };

  // =========================================================================
  // DIRECT INTEGRATION: FIND SOCIAL MEDIA ACCOUNT (4 Platforms ONLY!)
  // =========================================================================
  const startSocialJobs = async (targetRecords: GmapsBusinessRecord[]) => {
    if (socialScanning) return;
    const jobsToRun: SocialScanJob[] = [];
    const nextActiveJobs: Record<string, SocialScanJob> = { ...masterStateRef.current.activeJobs };
    const nextJobByBizId = new Map<string, string>();

    for (const r of targetRecords) {
      if (!r.websiteUrl) continue;
      const prevAttempt = nextActiveJobs[r.businessId]?.attempt || 0;
      const job = createSocialScanJobForRecord(r, prevAttempt);
      if (!job) continue;
      nextActiveJobs[r.businessId] = job;
      nextJobByBizId.set(r.businessId, job.jobId);
      jobsToRun.push(job);
    }

    if (jobsToRun.length === 0) {
      onNotify('No valid business website URLs available to scan for social profiles.');
      return;
    }

    socialCancelRef.current = false;
    const myGen = ++socialGenRef.current;
    setSocialScanning(true);
    setSocialProgress({ done: 0, total: jobsToRun.length });

    setMasterState((prev) => ({
      ...prev,
      activeJobs: nextActiveJobs,
      records: prev.records.map((rec) => {
        const assignedJob = nextJobByBizId.get(rec.businessId);
        if (!assignedJob) return rec;
        return {
          ...rec,
          activeJobId: assignedJob,
          websiteDomain: nextActiveJobs[rec.businessId]?.websiteDomain || rec.websiteDomain,
          socialExtractionStatus: 'Scanning',
        };
      }),
    }));

    try {
      await runSocialJobsQueue(jobsToRun, {
        concurrency: 3,
        proxyBaseUrl: proxyBaseUrl.trim() || undefined,
        isCancelled: () => socialCancelRef.current || socialGenRef.current !== myGen,
        onJobStart: (startedJob) => {
          setMasterState((prev) => ({
            ...prev,
            activeJobs: { ...prev.activeJobs, [startedJob.businessId]: startedJob },
          }));
        },
        onJobResult: (result, done, total) => {
          if (socialGenRef.current !== myGen) return;
          setSocialProgress({ done, total });
          setMasterState((prev) => applySocialResultToMaster(prev, result));
        },
      });
      if (!socialCancelRef.current) {
        onNotify(
          `Social scan complete (${jobsToRun.length} job(s)) — Facebook, Instagram, LinkedIn, Twitter/X only.`
        );
      } else {
        onNotify('Social media scan cancelled. Existing verified data preserved.');
      }
    } finally {
      if (socialGenRef.current === myGen) {
        setSocialScanning(false);
      }
    }
  };

  const handleFindAllSocials = () => {
    const withSites = masterStateRef.current.records.filter((r) => Boolean(r.websiteUrl));
    void startSocialJobs(withSites);
  };

  const handleRetryFailedSocials = () => {
    const failed = masterStateRef.current.records.filter(
      (r) =>
        Boolean(r.websiteUrl) &&
        (r.socialExtractionStatus === 'Failed' || r.socialExtractionStatus === 'Cancelled' || r.socialExtractionStatus === 'Pending')
    );
    if (failed.length === 0) {
      onNotify('No failed or pending social jobs to retry.');
      return;
    }
    void startSocialJobs(failed);
  };

  const handleRetrySingleRow = (rec: GmapsBusinessRecord) => {
    if (!rec.websiteUrl) {
      onNotify(`${rec.businessId} has no official website URL to scan.`);
      return;
    }
    void startSocialJobs([rec]);
  };

  const handleCancelSocials = () => {
    socialCancelRef.current = true;
    setSocialScanning(false);
    setMasterState((prev) => {
      const nextJobs = { ...prev.activeJobs };
      const nextRecords = prev.records.map((rec) => {
        if (rec.socialExtractionStatus === 'Scanning') {
          if (nextJobs[rec.businessId]) {
            nextJobs[rec.businessId] = { ...nextJobs[rec.businessId], status: 'cancelled' };
          }
          const hasExisting = Boolean(rec.facebook || rec.instagram || rec.linkedin || rec.twitterX);
          return { ...rec, socialExtractionStatus: (hasExisting ? 'Found' : 'Cancelled') as SocialExtractionStatus };
        }
        return rec;
      });
      return { ...prev, activeJobs: nextJobs, records: nextRecords };
    });
    onNotify('Social scan cancelled safely.');
  };

  // Strict 4-platform counts + phone/website coverage
  const stats = useMemo(() => {
    let withPhone = 0;
    let withWebsite = 0;
    let fb = 0;
    let ig = 0;
    let li = 0;
    let tw = 0;
    let failed = 0;
    let conflicts = 0;
    for (const r of records) {
      if (r.phoneNumber) withPhone++;
      if (r.websiteUrl) withWebsite++;
      if (r.facebook) fb += splitCellUrls(r.facebook).length;
      if (r.instagram) ig += splitCellUrls(r.instagram).length;
      if (r.linkedin) li += splitCellUrls(r.linkedin).length;
      if (r.twitterX) tw += splitCellUrls(r.twitterX).length;
      if (r.socialExtractionStatus === 'Failed' || r.socialExtractionStatus === 'Cancelled') failed++;
      if (r.conflictFlag || r.socialExtractionStatus === 'Conflict') conflicts++;
    }
    const total = records.length;
    const phonePct = total ? Math.round((withPhone / total) * 100) : 0;
    const websitePct = total ? Math.round((withWebsite / total) * 100) : 0;
    return { withPhone, withWebsite, phonePct, websitePct, fb, ig, li, tw, failed, conflicts };
  }, [records]);

  const integrity = useMemo(
    () => validateMasterDataset(masterState.records, masterState.activeJobs, masterState.unmatchedResults),
    [masterState]
  );

  // Highlight summary record
  const activePreview = records.length > 0 ? records[Math.min(previewIdx, records.length - 1)] : null;
  const previewCompletePct = useMemo(() => {
    if (!activePreview) return 0;
    const checks = [
      activePreview.businessName,
      activePreview.phoneNumber,
      activePreview.websiteUrl,
      activePreview.address,
      activePreview.category,
      activePreview.googleMapsUrl,
    ];
    return Math.round((checks.filter(Boolean).length / checks.length) * 100);
  }, [activePreview]);

  // Filtered + Sorted Master Excel Sheet rows (debounced for 3K+ rows)
  const filteredRecords = useMemo(() => {
    const q = debouncedTableSearch.trim().toLowerCase();
    const list = records.filter((r) => {
      if (filterMode === 'missing-phone' && r.phoneNumber) return false;
      if (filterMode === 'missing-website' && r.websiteUrl) return false;
      if (filterMode === 'missing-socials' && (r.facebook || r.instagram || r.linkedin || r.twitterX)) return false;
      if (filterMode === 'conflicts' && !r.conflictFlag && r.socialExtractionStatus !== 'Conflict') return false;
      if (statusFilter !== 'all' && r.socialExtractionStatus !== statusFilter) return false;
      if (q) {
        const hay = [
          r.businessId,
          r.businessName,
          r.phoneNumber,
          r.websiteUrl,
          r.address,
          r.city,
          r.state,
          r.country,
          r.category,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      const av = String(a[sortField] || '').toLowerCase();
      const bv = String(b[sortField] || '').toLowerCase();
      if (av < bv) return sortAsc ? -1 : 1;
      if (av > bv) return sortAsc ? 1 : -1;
      return 0;
    });
    return list;
  }, [records, debouncedTableSearch, filterMode, statusFilter, sortField, sortAsc]);

  const totalSheetPages = Math.max(1, Math.ceil(filteredRecords.length / sheetPageSize));
  const safeSheetPage = Math.min(Math.max(1, sheetPage), totalSheetPages);
  const sheetStartIdx = (safeSheetPage - 1) * sheetPageSize;
  const pagedRecords = useMemo(
    () => filteredRecords.slice(sheetStartIdx, sheetStartIdx + sheetPageSize),
    [filteredRecords, sheetStartIdx, sheetPageSize]
  );

  // Sync Excel formula bar when active cell changes
  useEffect(() => {
    if (!activeCell) {
      setFormulaDraft('');
      return;
    }
    const rec = filteredRecords[activeCell.rowIdx];
    const col = SHEET_COLUMNS[activeCell.colIdx];
    if (!rec || !col) {
      setFormulaDraft('');
      return;
    }
    setFormulaDraft(String(rec[col.key] ?? ''));
  }, [activeCell, filteredRecords]);

  // Selection helpers
  const allFilteredSelected =
    filteredRecords.length > 0 && filteredRecords.every((r) => selectedIds.has(r.businessId));

  const toggleSelectAllFiltered = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        filteredRecords.forEach((r) => next.delete(r.businessId));
      } else {
        filteredRecords.forEach((r) => next.add(r.businessId));
      }
      return next;
    });
  };

  const toggleRowSelect = (businessId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(businessId)) next.delete(businessId);
      else next.add(businessId);
      return next;
    });
  };

  const handleRemoveSelectedRows = () => {
    if (selectedIds.size === 0) return;
    const count = selectedIds.size;
    setMasterState((prev) => {
      const nextJobs = { ...prev.activeJobs };
      for (const id of selectedIds) delete nextJobs[id];
      return {
        ...prev,
        activeJobs: nextJobs,
        records: prev.records.filter((r) => !selectedIds.has(r.businessId)),
      };
    });
    setSelectedIds(new Set());
    setActiveCell(null);
    onNotify(`Removed ${count} selected row(s). Remaining Business IDs stay unchanged.`);
  };

  const handleConfirmClearResults = () => {
    socialCancelRef.current = true;
    setSocialScanning(false);
    setMasterState({
      records: [],
      activeJobs: {},
      completedJobIds: [],
      unmatchedResults: [],
      ignoredDuplicatesCount: 0,
      discardedPlatformCount: 0,
    });
    setSelectedIds(new Set());
    setActiveCell(null);
    setProgress(null);
    setPreviewIdx(0);
    setSheetPage(1);
    setConfirmClearOpen(false);
    void deleteTaskJob(activeJobIdRef.current);
    activeJobIdRef.current = `GMAPS-JOB-${Date.now()}`;
    onNotify('All extracted results cleared.');
  };

  const commitCellUpdate = (businessId: string, field: keyof GmapsBusinessRecord, rawValue: string) => {
    const spec = SHEET_COLUMNS.find((k) => k.key === field);
    if (spec?.readonly) return false;
    let finalValue = rawValue.trim();

    if (spec?.isSocial && finalValue) {
      const parts = splitCellUrls(finalValue);
      const validParts: string[] = [];
      for (const p of parts) {
        const v = validateFourPlatformUrl(p);
        if (!v || v.platform !== spec.isSocial) {
          onNotify(`Only valid ${spec.isSocial} URLs are allowed in this column.`);
          return false;
        }
        validParts.push(v.profileUrl);
      }
      finalValue = Array.from(new Set(validParts)).join(' | ');
    }

    setMasterState((prev) => ({
      ...prev,
      records: prev.records.map((r) => {
        if (r.businessId !== businessId) return r;
        const next: GmapsBusinessRecord = { ...r, [field]: finalValue };
        if (field === 'websiteUrl') {
          next.websiteDomain = extractDomainHost(finalValue);
          next.websiteVerificationStatus = finalValue ? 'Unverified' : 'Missing';
          if (finalValue && next.socialExtractionStatus === 'No Website') next.socialExtractionStatus = 'Pending';
          if (!finalValue) next.socialExtractionStatus = 'No Website';
        }
        if (field === 'phoneNumber') {
          next.phoneVerificationStatus = finalValue ? 'Unverified' : 'Missing';
        }
        return next;
      }),
    }));
    onNotify(`Updated ${spec?.header || String(field)} for ${businessId}.`);
    return true;
  };

  const handleSaveCellEdit = () => {
    if (!editingCell) return;
    if (commitCellUpdate(editingCell.businessId, editingCell.field, editingCell.value)) {
      setEditingCell(null);
    }
  };

  const handleFormulaCommit = () => {
    if (!activeCell) return;
    const rec = filteredRecords[activeCell.rowIdx];
    const col = SHEET_COLUMNS[activeCell.colIdx];
    if (!rec || !col || col.readonly) return;
    commitCellUpdate(rec.businessId, col.key, formulaDraft);
  };

  const handleGridKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (editingCell || !activeCell || filteredRecords.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveCell({ rowIdx: Math.min(filteredRecords.length - 1, activeCell.rowIdx + 1), colIdx: activeCell.colIdx });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveCell({ rowIdx: Math.max(0, activeCell.rowIdx - 1), colIdx: activeCell.colIdx });
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setActiveCell({ rowIdx: activeCell.rowIdx, colIdx: Math.min(SHEET_COLUMNS.length - 1, activeCell.colIdx + 1) });
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setActiveCell({ rowIdx: activeCell.rowIdx, colIdx: Math.max(0, activeCell.colIdx - 1) });
    } else if (e.key === 'Enter') {
      const rec = filteredRecords[activeCell.rowIdx];
      const col = SHEET_COLUMNS[activeCell.colIdx];
      if (rec && col && !col.readonly) {
        e.preventDefault();
        setEditingCell({ businessId: rec.businessId, field: col.key, value: String(rec[col.key] ?? '') });
      }
    }
  };

  const handleCopyCell = async (text: string, label: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      onNotify(`Copied ${label}`);
    } catch {
      onNotify('Clipboard copy failed.');
    }
  };

  // Exports (ALL strictly 23 columns in exact order)
  const ensureExportable = (): boolean => {
    if (records.length === 0) {
      onNotify('No business records to export.');
      return false;
    }
    if (!integrity.valid) {
      onNotify(`Validation alert: ${integrity.errors[0]}`);
      return false;
    }
    return true;
  };

  const handleCopyAll = async () => {
    if (!ensureExportable()) return;
    await navigator.clipboard.writeText(exportGmapsToTsv(records));
    onNotify(`Copied all ${records.length} row(s) (23 columns TSV) to clipboard.`);
  };

  const handleCopySelected = async () => {
    const selected = records.filter((r) => selectedIds.has(r.businessId));
    if (selected.length === 0) {
      onNotify('Select one or more rows first.');
      return;
    }
    await navigator.clipboard.writeText(exportGmapsToTsv(selected));
    onNotify(`Copied ${selected.length} selected row(s) (23 columns TSV).`);
  };

  const handleExportCsv = async () => {
    if (!ensureExportable() || exportBusy) return;
    setExportBusy('CSV');
    try {
      const headers = SHEET_COLUMNS.map((c) => c.header);
      const rows = records.map((rec) => SHEET_COLUMNS.map((c) => rec[c.key] ?? ''));
      const { blob, exportedCount } = await buildCsvBlobChunked(headers, rows, {
        chunkSize: 500,
      });
      downloadBlobSafely(`google-maps-master-${Date.now()}.csv`, blob);
      onNotify(`Exported ${exportedCount} row(s) to 23-column CSV (chunked, leading zeros preserved).`);
    } catch (err) {
      recordDiagnostic('gmaps-business-extractor', err, { category: 'Export Error' });
      onNotify(`CSV export failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setExportBusy('');
    }
  };

  const handleExportXlsx = () => {
    if (!ensureExportable() || exportBusy) return;
    setExportBusy('XLSX');
    try {
      exportGmapsToXlsx(`google-maps-master-${Date.now()}.xlsx`, records);
      onNotify(`Exported ${records.length} row(s) to 23-column Excel (.xlsx) with hyperlinks.`);
    } catch (err) {
      recordDiagnostic('gmaps-business-extractor', err, { category: 'Export Error' });
      onNotify(`XLSX export failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setExportBusy('');
    }
  };

  const handleExportJson = async () => {
    if (!ensureExportable() || exportBusy) return;
    setExportBusy('JSON');
    try {
      const payload = records.map((r) => ({
        businessId: r.businessId,
        businessName: r.businessName,
        phoneNumber: r.phoneNumber,
        websiteUrl: r.websiteUrl,
        address: r.address,
        city: r.city,
        state: r.state,
        zipCode: r.zipCode,
        country: r.country,
        category: r.category,
        googleMapsUrl: r.googleMapsUrl,
        rating: r.rating,
        reviewCount: r.reviewCount,
        facebook: r.facebook,
        instagram: r.instagram,
        linkedin: r.linkedin,
        twitterX: r.twitterX,
        phoneSourceUrl: r.phoneSourceUrl,
        websiteSourceUrl: r.websiteSourceUrl,
        socialSourceUrl: r.socialSourceUrl,
        phoneVerificationStatus: r.phoneVerificationStatus,
        websiteVerificationStatus: r.websiteVerificationStatus,
        socialExtractionStatus: r.socialExtractionStatus,
      }));
      const { blob, exportedCount } = await buildJsonBlobChunked(payload, { chunkSize: 500 });
      downloadBlobSafely(`google-maps-master-${Date.now()}.json`, blob);
      onNotify(`Exported ${exportedCount} row(s) to JSON (chunked, 4 social properties).`);
    } catch (err) {
      recordDiagnostic('gmaps-business-extractor', err, { category: 'Export Error' });
      onNotify(`JSON export failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setExportBusy('');
    }
  };

  const handleExportTsv = () => {
    if (!ensureExportable()) return;
    triggerTextDownload(
      `google-maps-master-${Date.now()}.tsv`,
      exportGmapsToTsv(records),
      'text/tab-separated-values;charset=utf-8'
    );
    onNotify(`Exported ${records.length} row(s) to 23-column TSV.`);
  };

  const activeGridDim = getGridDimensionForTarget(targetLimit);
  const activeColSpec = activeCell ? SHEET_COLUMNS[activeCell.colIdx] : null;
  const activeRowRec = activeCell ? filteredRecords[activeCell.rowIdx] : null;
  const activeCellRef = activeCell && activeColSpec ? `${activeColSpec.letter}${activeCell.rowIdx + 2}` : '—';

  return (
    <div
      className="min-h-[680px] rounded-3xl overflow-hidden border border-cyan-400/40 text-white shadow-[0_20px_60px_rgba(4,9,38,0.68)] transition-colors"
      style={{
        background:
          'radial-gradient(circle at 12% 8%, rgba(6,182,212,0.22), transparent 36%), radial-gradient(circle at 88% 12%, rgba(168,85,247,0.24), transparent 40%), linear-gradient(180deg, #050a26 0%, #0d1244 48%, #170e45 100%)',
      }}
    >
      {/* Cosmic Midnight Header matching Social Profile Link Organizer */}
      <div className="relative px-4 sm:px-5 pt-4 pb-3 border-b border-cyan-400/25 overflow-hidden bg-[#050a26]/45 backdrop-blur-sm">
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-400 via-emerald-400 to-amber-400 p-[2px] shadow-[0_0_20px_rgba(34,211,238,0.45)] shrink-0">
              <div className="w-full h-full rounded-[14px] bg-slate-950/90 flex items-center justify-center">
                <MapPin className="w-7 h-7 text-amber-300" />
              </div>
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold tracking-tight leading-tight">
                Google Maps <span className="text-[#FACC15]">Business Data</span> Extractor
              </h2>
              <p className="text-[11px] sm:text-xs font-medium opacity-90 flex items-center gap-1.5 mt-0.5">
                Get 100% Phone Number &amp; Website
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-950/75 border border-amber-400/75 text-amber-300 text-[11px] font-bold">
              <Crown className="w-3 h-3" /> Pro Tool
            </span>
            <button
              type="button"
              onClick={() => setSetupOpen((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-semibold transition cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" /> Settings
            </button>
          </div>
        </div>
      </div>

      {/* Inline Setup Drawer (synced with Chrome Extension config) */}
      {setupOpen && (
        <div
          className="mx-4 mt-3 p-4 rounded-xl border space-y-3"
          style={{
            backgroundColor: 'var(--tk-tool-subpanel)',
            borderColor: 'var(--tk-tool-border)',
            color: 'var(--tk-tool-text)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-cyan-200">
              <KeyRound className="w-4 h-4 text-amber-300" />
              Chrome Extension &amp; ai Mode Configuration
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                  serverKeyConfigured
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                    : 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                }`}
              >
                {serverKeyConfigured ? 'ai Mode Server Key Connected' : 'Free Mode Active'}
              </span>
              {onOpenSettings && (
                <button
                  type="button"
                  onClick={() => {
                    setSetupOpen(false);
                    onOpenSettings();
                  }}
                  className="text-[10px] font-bold text-cyan-300 hover:underline cursor-pointer"
                >
                  Open Full Settings →
                </button>
              )}
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Custom Google Places API Key (optional, saved locally)
              </label>
              <input
                type="password"
                value={customApiKey}
                onChange={(e) => setCustomApiKey(e.target.value)}
                placeholder="API Key"
                className="w-full px-3 py-1.5 rounded-lg bg-[#070d2c] border border-cyan-400/35 text-xs text-white focus:border-cyan-300 outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Backend Proxy URL (optional)
              </label>
              <input
                type="text"
                value={proxyBaseUrl}
                onChange={(e) => setProxyBaseUrl(e.target.value)}
                placeholder="Proxy URL"
                className="w-full px-3 py-1.5 rounded-lg bg-[#070d2c] border border-cyan-400/35 text-xs text-white focus:border-cyan-300 outline-none"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-4 text-xs text-slate-200">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={autoEnrichContacts}
                onChange={(e) => setAutoEnrichContacts(e.target.checked)}
              />
              <span>Auto-recover missing Phone Numbers &amp; Websites (website crawl + web search)</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={autoEnrichSocials}
                onChange={(e) => setAutoEnrichSocials(e.target.checked)}
              />
              <span>Sync with Social Profile Link Organizer defaults</span>
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSetupOpen(false)}
              className="px-3 py-1.5 rounded-lg bg-white/10 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveSetup}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold cursor-pointer"
            >
              Save &amp; Sync Settings
            </button>
          </div>
        </div>
      )}

      {/* Direct Extractor Content (No tab wrapper / no "Live Extractor" text) */}
      <div className="p-4 space-y-4">
        {/* Search Business Panel */}
        <div className="rounded-2xl p-4 bg-[#0b1342]/75 backdrop-blur-sm border border-cyan-400/45 shadow-[0_0_22px_rgba(37,99,235,0.22)] focus-within:border-cyan-300 transition-colors">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 text-sm font-extrabold">
                <Search className="w-4 h-4 text-[var(--tk-accent)]" />
                <span>Search Business</span>
              </div>

              {/* Dual Mode Switcher: Free Mode & ai Mode */}
              <div className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-[#060a1c] border border-white/20">
                <button
                  type="button"
                  onClick={() => handleChangeMode('free')}
                  style={{
                    border: '1px solid #ffffff',
                    backgroundColor: mode === 'free' ? '#16a34a' : '#0f172a',
                    color: '#ffffff',
                  }}
                  className="px-3 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer"
                >
                  Free Mode
                </button>
                <button
                  type="button"
                  onClick={() => handleChangeMode('places')}
                  style={{
                    border: '1px solid #ffffff',
                    backgroundColor: mode === 'places' ? '#16a34a' : '#0f172a',
                    color: '#ffffff',
                  }}
                  className="px-3 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer inline-flex items-center gap-1"
                >
                  <Sparkles className="w-3 h-3" /> ai Mode
                </button>
              </div>
            </div>

            {/* Mode Tabs: Google Maps URL vs Business Search */}
            <div className="grid grid-cols-2 gap-2 mb-3">
              <button
                type="button"
                onClick={() => handleSelectInputMode('url')}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-extrabold transition cursor-pointer border ${
                  inputMode === 'url'
                    ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white border-cyan-300 shadow-[0_0_16px_rgba(34,211,238,0.4)]'
                    : 'bg-[#09102c] text-slate-300 border-white/15 hover:border-cyan-400/50'
                }`}
              >
                <MapPin className="w-4 h-4" /> Google Maps URL
              </button>
              <button
                type="button"
                onClick={() => handleSelectInputMode('search')}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-extrabold transition cursor-pointer border ${
                  inputMode === 'search'
                    ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white border-cyan-300 shadow-[0_0_16px_rgba(34,211,238,0.4)]'
                    : 'bg-[#09102c] text-slate-300 border-white/15 hover:border-cyan-400/50'
                }`}
              >
                <Store className="w-4 h-4" /> Business Search
              </button>
            </div>

            {/* Input Box */}
            {inputMode === 'url' ? (
              <div className="relative">
                <Link2 className="w-4 h-4 text-cyan-400 absolute left-3 top-3" />
                <textarea
                  rows={2}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Maps URL or business name"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl text-xs border outline-none transition resize-y bg-[#070d2c] border-cyan-400/40 text-white placeholder:text-slate-400/80 focus:border-cyan-300"
                />
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-cyan-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="e.g. Plumber, Austin TX"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl text-xs border outline-none transition bg-[#070d2c] border-cyan-400/40 text-white placeholder:text-slate-400/80 focus:border-cyan-300"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {GMAPS_PRESETS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setQuery(p)}
                      className="px-2.5 py-1 rounded-lg text-[10px] font-semibold border transition cursor-pointer bg-[#10193f] border-cyan-400/25 text-cyan-200 hover:border-cyan-300"
                    >
                      {p}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                  {GMAPS_TARGET_LIMITS.map((t) => {
                    const active = targetLimit === t.value;
                    return (
                      <button
                        key={t.value}
                        type="button"
                        onClick={() => handleChangeTarget(t.value)}
                        className={`py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                          active
                            ? 'bg-emerald-600 border-white text-white shadow-[0_0_10px_rgba(22,163,74,0.45)]'
                            : 'bg-[#080f2a] border-white/15 text-slate-300 hover:border-cyan-400/40'
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[10.5px] text-cyan-100/75">
                  Grid: {activeGridDim}×{activeGridDim} • {mode === 'places' ? 'ai Mode (Google Places + Crawl)' : 'Free Mode (OSM + Crawl)'}
                </p>
              </div>
            )}

            {/* Primary CTA Button */}
            <div className="flex flex-wrap items-center gap-2 mt-3">
              <button
                type="button"
                onClick={handleStartExtraction}
                disabled={runState === 'running' || runState === 'paused' || enrichingContacts}
                className="flex-1 min-w-[220px] py-3 px-4 rounded-xl font-extrabold text-sm text-white flex items-center justify-center gap-2 shadow-[0_0_24px_rgba(168,85,247,0.5)] hover:brightness-110 transition cursor-pointer disabled:opacity-60"
                style={{
                  background: 'linear-gradient(90deg, #06b6d4 0%, #6366f1 50%, #ec4899 100%)',
                }}
              >
                {runState === 'running' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Extracting &amp; Recovering Contacts...
                  </>
                ) : (
                  <>
                    <Rocket className="w-4 h-4" /> Extract Business Data <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              {(runState === 'running' || runState === 'paused') && (
                <>
                  <button
                    type="button"
                    onClick={handleTogglePause}
                    className="px-3.5 py-3 rounded-xl bg-amber-500/20 border border-amber-400/60 text-amber-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Pause className="w-4 h-4" /> {runState === 'paused' ? 'Resume' : 'Pause'}
                  </button>
                  <button
                    type="button"
                    onClick={handleStop}
                    className="px-3.5 py-3 rounded-xl bg-rose-500/20 border border-rose-400/60 text-rose-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Square className="w-4 h-4" /> Stop
                  </button>
                </>
              )}
            </div>

            {progress && (
              <div className="mt-3 space-y-1">
                <div className="flex justify-between text-[11px] font-semibold text-cyan-200">
                  <span>{progress.phase}</span>
                  <span>{progress.pct}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-400 via-emerald-400 to-fuchsia-500 transition-all"
                    style={{ width: `${progress.pct}%` }}
                  />
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="mt-3 p-2.5 rounded-lg bg-rose-500/15 border border-rose-400/50 text-rose-200 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
          </div>

          {/* Highlight Result Summary Card */}
          {activePreview && (
            <div
              className="rounded-2xl p-4 border border-purple-400/50 shadow-[0_0_24px_rgba(168,85,247,0.2)]"
              style={{
                background: 'linear-gradient(135deg, #0b1438 0%, #15144a 60%, #190d42 100%)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-3 border-b border-white/10">
                <div className="flex items-center gap-2 text-emerald-400 font-extrabold text-sm">
                  <CheckCircle2 className="w-5 h-5" />
                  <span>Data Extracted Successfully!</span>
                </div>
                <div className="flex items-center gap-2">
                  {records.length > 1 && (
                    <div className="flex items-center gap-1 text-[11px] text-slate-300">
                      <button
                        type="button"
                        onClick={() => setPreviewIdx((i) => Math.max(0, i - 1))}
                        className="p-1 rounded bg-white/10 hover:bg-white/20 cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <span>
                        {Math.min(previewIdx + 1, records.length)}/{records.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPreviewIdx((i) => Math.min(records.length - 1, i + 1))}
                        className="p-1 rounded bg-white/10 hover:bg-white/20 cursor-pointer"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400 text-emerald-300 text-[11px] font-bold">
                    {previewCompletePct}% Complete
                  </span>
                </div>
              </div>

              <div className="grid sm:grid-cols-[1fr_auto] gap-3 items-center">
                <div className="space-y-1.5 text-white">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/50 text-cyan-200 font-mono text-[10px] font-bold">
                      {activePreview.businessId}
                    </span>
                    <h3 className="text-base font-extrabold">{activePreview.businessName}</h3>
                  </div>

                  <div className="flex items-center gap-1.5 text-xs text-amber-300">
                    <Star className="w-3.5 h-3.5 fill-amber-300" />
                    {activePreview.rating ? (
                      <span>
                        {activePreview.rating}
                        {activePreview.reviewCount ? ` (${activePreview.reviewCount} reviews)` : ''}
                      </span>
                    ) : (
                      <span className="text-slate-400">Rating not provided by source</span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Phone className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    <span>{activePreview.phoneNumber || '—'}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        activePreview.phoneNumber ? 'bg-emerald-600 text-white' : 'bg-slate-600 text-slate-200'
                      }`}
                    >
                      {activePreview.phoneNumber ? 'Found' : 'Missing'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Globe className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    <span className="truncate max-w-[280px]">{activePreview.websiteUrl || '—'}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        activePreview.websiteUrl ? 'bg-emerald-600 text-white' : 'bg-slate-600 text-slate-200'
                      }`}
                    >
                      {activePreview.websiteUrl ? 'Found' : 'Missing'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <MapPin className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    <span className="truncate max-w-[320px]">
                      {[activePreview.city, activePreview.state, activePreview.zipCode].filter(Boolean).join(', ') ||
                        activePreview.address ||
                        '—'}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-blue-600 text-white text-[10px] font-bold">
                      Location
                    </span>
                  </div>
                </div>

                <div className="px-5 py-4 rounded-2xl bg-gradient-to-br from-emerald-400 to-green-600 text-white text-center shadow-[0_0_24px_rgba(34,197,94,0.45)] min-w-[140px]">
                  <CheckCircle2 className="w-8 h-8 mx-auto mb-1" />
                  <div className="text-xs font-extrabold leading-tight">Business Info Found!</div>
                  <div className="text-[10px] text-emerald-50 mt-1 font-bold">
                    Phone {stats.phonePct}% • Site {stats.websitePct}%
                  </div>
                  {(stats.withPhone < records.length || stats.withWebsite < records.length) && (
                    <button
                      type="button"
                      onClick={handleEnrichMissingContacts}
                      disabled={enrichingContacts || runState === 'running'}
                      className="mt-2 px-2.5 py-1 rounded-lg bg-slate-950/75 hover:bg-slate-950 text-white text-[10px] font-bold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
                    >
                      {enrichingContacts ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3 text-amber-300" />}
                      Recover Missing
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Icon-Only 4-Platform Social Media Scanner Dock (Facebook, Instagram, LinkedIn, X ONLY) */}
          <div
            className="rounded-2xl p-3.5 space-y-2.5 border transition-colors"
            style={{
              backgroundColor: 'var(--tk-tool-subpanel)',
              borderColor: 'var(--tk-tool-border)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={handleFindAllSocials}
                disabled={socialScanning || stats.withWebsite === 0}
                title="Scan 4 social platforms from extracted websites"
                aria-label="Scan social media accounts"
                className="w-14 h-14 rounded-2xl text-white flex items-center justify-center shadow-lg hover:brightness-110 transition cursor-pointer disabled:opacity-45 shrink-0"
                style={{ background: 'var(--tk-btn-primary)' }}
              >
                {socialScanning ? <Loader2 className="w-6 h-6 animate-spin" /> : <Share2 className="w-6 h-6" />}
              </button>

              <div className="flex-1 grid grid-cols-4 gap-2.5 min-w-[220px]">
                {[
                  { key: 'Facebook', short: 'f', bg: 'bg-[#1877F2]', count: stats.fb },
                  {
                    key: 'Instagram',
                    short: 'IG',
                    bg: 'bg-gradient-to-tr from-[#feda75] via-[#d62976] to-[#4f5bd5]',
                    count: stats.ig,
                  },
                  { key: 'LinkedIn', short: 'in', bg: 'bg-[#0A66C2]', count: stats.li },
                  { key: 'X (Twitter)', short: '𝕏', bg: 'bg-black border border-white/40', count: stats.tw },
                ].map((plat) => (
                  <button
                    key={plat.key}
                    type="button"
                    onClick={handleFindAllSocials}
                    disabled={socialScanning || stats.withWebsite === 0}
                    title={`${plat.key}: ${plat.count}`}
                    aria-label={`${plat.key} (${plat.count})`}
                    className="flex items-center justify-center gap-2 py-2.5 px-2 rounded-xl border transition hover:brightness-110 cursor-pointer disabled:opacity-60"
                    style={{
                      backgroundColor: 'var(--tk-tool-panel)',
                      borderColor: 'var(--tk-tool-border)',
                    }}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl ${plat.bg} text-white font-black text-sm flex items-center justify-center shadow shrink-0`}
                    >
                      {plat.short}
                    </div>
                    <span className={`text-sm font-extrabold tabular-nums ${plat.count > 0 ? 'text-emerald-400' : 'opacity-65'}`}>
                      {plat.count}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {socialScanning && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex-1 min-w-[180px] space-y-1">
                  <div className="flex justify-between text-[11px] font-semibold" style={{ color: 'var(--tk-accent)' }}>
                    <span>
                      {socialProgress.done}/{socialProgress.total}
                    </span>
                    <span>
                      {Math.round((socialProgress.done / Math.max(1, socialProgress.total)) * 100)}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800/60 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-cyan-400 to-fuchsia-500 transition-all"
                      style={{
                        width: `${Math.round((socialProgress.done / Math.max(1, socialProgress.total)) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCancelSocials}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}

            {stats.failed > 0 && !socialScanning && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-400/40 text-xs">
                <span className="text-amber-200 font-semibold">
                  {stats.failed} social scan job(s) failed or were cancelled. Retry keeps original Business IDs intact.
                </span>
                <button
                  type="button"
                  onClick={handleRetryFailedSocials}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Retry Failed
                </button>
              </div>
            )}
          </div>

          {/* Data Integrity Validation Bar + Unmatched/Conflict Review Section */}
          {records.length > 0 && (
            <div className="rounded-xl p-3 border bg-[#0a1230] border-white/15">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 font-bold">
                  <ShieldCheck className={`w-4 h-4 ${integrity.valid ? 'text-emerald-400' : 'text-rose-400'}`} />
                  <span>
                    Integrity Check: {integrity.valid ? 'PASSED' : 'ERRORS DETECTED'} • Unique IDs:{' '}
                    {integrity.uniqueBusinessIds ? 'Yes' : 'NO'} • Phones: {stats.withPhone}/{records.length} ({stats.phonePct}%) • Websites: {stats.withWebsite}/{records.length} ({stats.websitePct}%)
                    {masterState.discardedPlatformCount > 0 && (
                      <span className="text-cyan-300 font-normal ml-2">
                        ({masterState.discardedPlatformCount} non-allowed platform link(s) filtered out)
                      </span>
                    )}
                  </span>
                </div>

                {(masterState.unmatchedResults.length > 0 || stats.conflicts > 0) && (
                  <button
                    type="button"
                    onClick={() => setShowUnmatched((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[11px] font-bold cursor-pointer"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Unmatched / Conflict Review ({masterState.unmatchedResults.length})
                  </button>
                )}
              </div>

              {integrity.errors.length > 0 && (
                <div className="mt-2 p-2 rounded-lg bg-rose-500/15 border border-rose-400/40 text-rose-200 text-[11px] space-y-1">
                  {integrity.errors.slice(0, 5).map((e, i) => (
                    <div key={i}>• {e}</div>
                  ))}
                </div>
              )}

              {showUnmatched && masterState.unmatchedResults.length > 0 && (
                <div className="mt-3 pt-2 border-t border-white/10 space-y-2 max-h-52 overflow-y-auto">
                  {masterState.unmatchedResults.map((u) => (
                    <div
                      key={u.id}
                      className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-400/35 text-[11px] space-y-0.5"
                    >
                      <div className="flex flex-wrap items-center gap-2 font-bold text-amber-200">
                        <span className="font-mono">{u.businessId}</span>
                        <span className="px-1.5 py-0.5 rounded bg-black/30 uppercase text-[9px]">{u.type}</span>
                        <span className="font-mono text-[10px] text-slate-300">Job: {u.jobId}</span>
                      </div>
                      <div className="text-slate-200">{u.reason}</div>
                      {u.urls.length > 0 && (
                        <div className="text-cyan-300 break-all">{u.urls.join(' | ')}</div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* =============================================================== */}
          {/* THEME-SYNCED EXCEL SHEET VIEW — MASTER 23-COLUMN DATA TABLE     */}
          {/* =============================================================== */}
          <div
            className="rounded-xl overflow-hidden border shadow-lg focus:outline-none transition-colors"
            style={{
              backgroundColor: 'var(--tk-sheet-bg)',
              color: 'var(--tk-sheet-text)',
              borderColor: 'var(--tk-sheet-border)',
            }}
            tabIndex={0}
            onKeyDown={handleGridKeyDown}
          >
            {/* Theme-Synced Sheet Title Ribbon */}
            <div
              className="px-3 py-2 flex flex-wrap items-center justify-between gap-2"
              style={{
                background: 'var(--tk-sheet-header)',
                color: 'var(--tk-sheet-header-text)',
              }}
            >
              <div className="flex items-center gap-2 text-xs font-extrabold">
                <FileSpreadsheet className="w-4 h-4" />
                <span>Master Business Data Table — Excel Sheet View</span>
                <span className="px-1.5 py-0.5 rounded bg-white/20 text-[10px] font-bold">
                  A–W • 23 Columns
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {records.length > 0 && (stats.withPhone < records.length || stats.withWebsite < records.length) && (
                  <button
                    type="button"
                    onClick={handleEnrichMissingContacts}
                    disabled={enrichingContacts || runState === 'running'}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    {enrichingContacts ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                    Recover Missing Phone/Site
                  </button>
                )}
                {selectedIds.size > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={handleCopySelected}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/20 hover:bg-white/30 text-white text-[11px] font-bold cursor-pointer"
                    >
                      <Copy className="w-3 h-3" /> Copy Selected ({selectedIds.size})
                    </button>
                    <button
                      type="button"
                      onClick={handleRemoveSelectedRows}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" /> Remove
                    </button>
                  </>
                )}
                {records.length > 0 && !confirmClearOpen && (
                  <button
                    type="button"
                    onClick={() => setConfirmClearOpen(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/15 hover:bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" /> Clear Results
                  </button>
                )}
                {confirmClearOpen && (
                  <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-rose-900 border border-rose-300">
                    <span className="text-[11px] font-bold text-white">Clear {records.length} rows?</span>
                    <button
                      type="button"
                      onClick={handleConfirmClearResults}
                      className="px-2 py-0.5 rounded bg-rose-500 text-white text-[10px] font-extrabold cursor-pointer"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearOpen(false)}
                      className="px-2 py-0.5 rounded bg-white/20 text-white text-[10px] font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Excel Toolbar (Search, Filters, Sort) */}
            <div
              className="border-b px-2.5 py-2 flex flex-wrap items-center gap-2"
              style={{ backgroundColor: 'var(--tk-sheet-gutter)', borderColor: 'var(--tk-sheet-border)' }}
            >
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--tk-sheet-muted)' }} />
                <input
                  type="text"
                  value={tableSearch}
                  onChange={(e) => setTableSearch(e.target.value)}
                  placeholder="Search results..."
                  className="w-full pl-8 pr-3 py-1 rounded border text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--tk-sheet-bg)',
                    color: 'var(--tk-sheet-text)',
                    borderColor: 'var(--tk-sheet-border)',
                  }}
                />
              </div>

              <select
                value={filterMode}
                onChange={(e) => setFilterMode(e.target.value as FilterMode)}
                className="px-2 py-1 rounded border text-xs outline-none"
                style={{ backgroundColor: 'var(--tk-sheet-bg)', color: 'var(--tk-sheet-text)', borderColor: 'var(--tk-sheet-border)' }}
              >
                <option value="all">Filter: All Rows</option>
                <option value="missing-phone">Missing Phone</option>
                <option value="missing-website">Missing Website</option>
                <option value="missing-socials">Missing Social Profiles</option>
                <option value="conflicts">Conflicts / Review</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | SocialExtractionStatus)}
                className="px-2 py-1 rounded border text-xs outline-none"
                style={{ backgroundColor: 'var(--tk-sheet-bg)', color: 'var(--tk-sheet-text)', borderColor: 'var(--tk-sheet-border)' }}
              >
                <option value="all">Status: All</option>
                <option value="Pending">Pending</option>
                <option value="Scanning">Scanning</option>
                <option value="Found">Found</option>
                <option value="Not Found">Not Found</option>
                <option value="Failed">Failed</option>
                <option value="No Website">No Website</option>
                <option value="Conflict">Conflict</option>
                <option value="Cancelled">Cancelled</option>
              </select>

              <select
                value={sortField}
                onChange={(e) => setSortField(e.target.value as SortField)}
                className="px-2 py-1 rounded border text-xs outline-none"
                style={{ backgroundColor: 'var(--tk-sheet-bg)', color: 'var(--tk-sheet-text)', borderColor: 'var(--tk-sheet-border)' }}
              >
                <option value="businessId">Sort: Business ID</option>
                <option value="businessName">Sort: Business Name</option>
                <option value="city">Sort: City</option>
                <option value="category">Sort: Category</option>
              </select>

              <button
                type="button"
                onClick={() => setSortAsc((v) => !v)}
                className="px-2 py-1 rounded border text-xs font-bold cursor-pointer"
                style={{ backgroundColor: 'var(--tk-sheet-bg)', color: 'var(--tk-sheet-text)', borderColor: 'var(--tk-sheet-border)' }}
              >
                {sortAsc ? '↑ Asc' : '↓ Desc'}
              </button>
            </div>

            {/* Excel Formula Bar */}
            <div
              className="border-b px-2 py-1 flex items-center gap-2 text-xs"
              style={{ backgroundColor: 'var(--tk-sheet-bg)', borderColor: 'var(--tk-sheet-border)' }}
            >
              <div
                className="w-12 text-center font-mono font-bold text-[11px] border rounded px-1 py-0.5 shrink-0"
                style={{ backgroundColor: 'var(--tk-sheet-gutter)', color: 'var(--tk-sheet-text)', borderColor: 'var(--tk-sheet-border)' }}
              >
                {activeCellRef}
              </div>
              <span className="font-serif italic font-bold px-1 border-r" style={{ color: 'var(--tk-sheet-muted)', borderColor: 'var(--tk-sheet-border)' }}>fx</span>
              <input
                type="text"
                disabled={!activeColSpec || activeColSpec.readonly || !activeRowRec}
                value={formulaDraft}
                onChange={(e) => setFormulaDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleFormulaCommit();
                }}
                placeholder={
                  activeColSpec
                    ? `${activeColSpec.header}${activeColSpec.readonly ? ' (read-only)' : ''}`
                    : 'Edit cell...'
                }
                className="flex-1 text-xs bg-transparent outline-none disabled:opacity-50"
                style={{ color: 'var(--tk-sheet-text)' }}
              />
              {activeColSpec && !activeColSpec.readonly && activeRowRec && (
                <button
                  type="button"
                  onClick={handleFormulaCommit}
                  className="px-2 py-0.5 rounded text-white text-[10px] font-bold cursor-pointer"
                  style={{ backgroundColor: 'var(--tk-sheet-header)' }}
                >
                  Apply
                </button>
              )}
            </div>

            {/* Excel Grid */}
            {filteredRecords.length === 0 ? (
              <div
                className="py-14 px-4 text-center text-xs"
                style={{ backgroundColor: 'var(--tk-sheet-bg)', color: 'var(--tk-sheet-muted)' }}
              >
                {records.length === 0
                  ? 'Sheet1 is empty. Paste a Google Maps URL or run a Business Search above to populate Excel rows.'
                  : 'No rows match your active search/filter criteria.'}
              </div>
            ) : (
              <div className="overflow-x-auto overflow-y-auto max-h-[500px]" style={{ backgroundColor: 'var(--tk-sheet-bg)' }}>
                <table className="w-full text-[11px] border-collapse table-auto">
                  <thead className="sticky top-0 z-20">
                    {/* Row 0: Excel Column Letters (A .. W) */}
                    <tr className="text-[10px] font-bold" style={{ backgroundColor: 'var(--tk-sheet-gutter)', color: 'var(--tk-sheet-text)' }}>
                      <th className="w-9 border p-0.5 text-center" style={{ borderColor: 'var(--tk-sheet-border)' }}>
                        ◢
                      </th>
                      <th className="w-8 border p-0.5 text-center" style={{ borderColor: 'var(--tk-sheet-border)' }}>
                        <input
                          type="checkbox"
                          checked={allFilteredSelected}
                          onChange={toggleSelectAllFiltered}
                          className="cursor-pointer"
                        />
                      </th>
                      {SHEET_COLUMNS.map((col, cIdx) => (
                        <th
                          key={`let_${col.letter}`}
                          className="border py-0.5 text-center font-mono select-none"
                          style={{
                            borderColor: 'var(--tk-sheet-border)',
                            backgroundColor: activeCell?.colIdx === cIdx ? 'var(--tk-sheet-active-bg)' : 'var(--tk-sheet-gutter)',
                            color: 'var(--tk-sheet-text)',
                          }}
                        >
                          {col.letter}
                        </th>
                      ))}
                      <th className="border py-0.5 px-2 text-center" style={{ borderColor: 'var(--tk-sheet-border)' }}>↻</th>
                    </tr>

                    {/* Row 1: Column Headers — Business ID is NOT frozen */}
                    <tr className="font-bold" style={{ backgroundColor: 'var(--tk-sheet-gutter)', color: 'var(--tk-sheet-text)' }}>
                      <th className="border px-1 py-1.5 text-center text-[10px]" style={{ borderColor: 'var(--tk-sheet-border)', color: 'var(--tk-sheet-muted)' }}>
                        1
                      </th>
                      <th className="border px-1 py-1.5 text-center text-[10px]" style={{ borderColor: 'var(--tk-sheet-border)' }}>
                        ✓
                      </th>
                      {SHEET_COLUMNS.map((col) => (
                        <th
                          key={`hdr_${String(col.key)}`}
                          className={`border px-2 py-1.5 text-left whitespace-nowrap ${col.width}`}
                          style={{
                            borderColor: 'var(--tk-sheet-border)',
                            backgroundColor: 'var(--tk-sheet-header)',
                            color: 'var(--tk-sheet-header-text)',
                          }}
                        >
                          {col.header}
                        </th>
                      ))}
                      <th
                        className="border px-2 py-1.5 text-left whitespace-nowrap"
                        style={{
                          borderColor: 'var(--tk-sheet-border)',
                          backgroundColor: 'var(--tk-sheet-header)',
                          color: 'var(--tk-sheet-header-text)',
                        }}
                      >
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedRecords.map((rec, pageIdx) => {
                      const rIdx = sheetStartIdx + pageIdx;
                      const isChecked = selectedIds.has(rec.businessId);
                      const excelRowNum = rIdx + 2;
                      const rowBg = rec.conflictFlag
                        ? 'rgba(245, 158, 11, 0.16)'
                        : isChecked
                        ? 'var(--tk-sheet-active-bg)'
                        : rIdx % 2 === 1
                        ? 'var(--tk-sheet-alt)'
                        : 'var(--tk-sheet-bg)';
                      return (
                        <tr key={rec.businessId} style={{ backgroundColor: rowBg }}>
                          {/* Row number gutter (not sticky horizontally so Business ID scrolls freely) */}
                          <td
                            className="border px-1 py-1 text-center font-mono text-[10px] select-none"
                            style={{
                              borderColor: 'var(--tk-sheet-border)',
                              backgroundColor: activeCell?.rowIdx === rIdx ? 'var(--tk-sheet-active-bg)' : 'var(--tk-sheet-gutter)',
                              color: 'var(--tk-sheet-text)',
                              fontWeight: activeCell?.rowIdx === rIdx ? 700 : 400,
                            }}
                          >
                            {excelRowNum}
                          </td>

                          {/* Checkbox gutter */}
                          <td
                            className="border px-1 py-1 text-center"
                            style={{ borderColor: 'var(--tk-sheet-border)', backgroundColor: 'var(--tk-sheet-gutter)' }}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleRowSelect(rec.businessId)}
                              className="cursor-pointer"
                            />
                          </td>

                          {SHEET_COLUMNS.map((col, cIdx) => {
                            const rawVal = String(rec[col.key] ?? '');
                            const isSelected = activeCell?.rowIdx === rIdx && activeCell?.colIdx === cIdx;
                            const isEditing =
                              editingCell?.businessId === rec.businessId && editingCell?.field === col.key;

                            if (isEditing) {
                              return (
                                <td
                                  key={String(col.key)}
                                  className="border border-[#16a34a] ring-2 ring-inset ring-[#16a34a] p-0.5 bg-white min-w-[200px]"
                                >
                                  <div className="flex items-center gap-0.5">
                                    <input
                                      type="text"
                                      autoFocus
                                      value={editingCell.value}
                                      onChange={(e) => setEditingCell({ ...editingCell, value: e.target.value })}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') handleSaveCellEdit();
                                        if (e.key === 'Escape') setEditingCell(null);
                                      }}
                                      className="flex-1 px-1.5 py-0.5 bg-white text-slate-900 text-[11px] outline-none"
                                    />
                                    <button
                                      type="button"
                                      onClick={handleSaveCellEdit}
                                      className="p-0.5 rounded bg-[#16a34a] text-white cursor-pointer"
                                      title="Save"
                                    >
                                      <Check className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingCell(null)}
                                      className="p-0.5 rounded bg-slate-500 text-white cursor-pointer"
                                      title="Cancel"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </div>
                                </td>
                              );
                            }

                            const urls = col.isLink ? splitCellUrls(rawVal) : [];

                            return (
                              <td
                                key={String(col.key)}
                                onClick={() => setActiveCell({ rowIdx: rIdx, colIdx: cIdx })}
                                onDoubleClick={() => {
                                  if (!col.readonly) {
                                    setEditingCell({ businessId: rec.businessId, field: col.key, value: rawVal });
                                  }
                                }}
                                className={`border px-2 py-1 align-middle group cursor-cell ${
                                  col.key === 'businessId' ? 'font-mono font-bold' : ''
                                }`}
                                style={{
                                  borderColor: isSelected ? 'var(--tk-sheet-active-ring)' : 'var(--tk-sheet-border)',
                                  boxShadow: isSelected ? 'inset 0 0 0 1.5px var(--tk-sheet-active-ring)' : undefined,
                                  backgroundColor: isSelected ? 'var(--tk-sheet-active-bg)' : undefined,
                                  color: 'var(--tk-sheet-text)',
                                }}
                              >
                                <div className="flex items-center justify-between gap-1 min-w-0">
                                  <div className="min-w-0 flex-1 truncate">
                                    {col.key === 'socialExtractionStatus' ? (
                                      <span
                                        title={rec.conflictReason || undefined}
                                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-bold ${excelStatusBadge(
                                          rec.socialExtractionStatus
                                        )}`}
                                      >
                                        {rec.conflictFlag && <AlertTriangle className="w-2.5 h-2.5" />}
                                        {rec.socialExtractionStatus}
                                      </span>
                                    ) : col.isLink && urls.length > 0 ? (
                                      <a
                                        href={urls[0]}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        onClick={(e) => e.stopPropagation()}
                                        className="inline-flex items-center gap-1 hover:underline truncate max-w-[175px]"
                                        style={{ color: 'var(--tk-sheet-link)' }}
                                        title={urls.join(' | ')}
                                      >
                                        <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                                        <span className="truncate">{urls.join(' | ')}</span>
                                      </a>
                                    ) : (
                                      <span
                                        title={rawVal}
                                        style={{ color: rawVal ? 'var(--tk-sheet-text)' : 'var(--tk-sheet-muted)' }}
                                      >
                                        {rawVal}
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 shrink-0">
                                    {rawVal && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          void handleCopyCell(rawVal, col.header);
                                        }}
                                        className="p-0.5 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                                        title={`Copy ${col.header}`}
                                      >
                                        <Copy className="w-2.5 h-2.5" />
                                      </button>
                                    )}
                                    {!col.readonly && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setEditingCell({ businessId: rec.businessId, field: col.key, value: rawVal });
                                        }}
                                        className="p-0.5 rounded hover:bg-emerald-100 text-[#107c41] cursor-pointer"
                                        title={`Edit ${col.header}`}
                                      >
                                        <Pencil className="w-2.5 h-2.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </td>
                            );
                          })}

                          <td className="border border-[#d1d5db] px-2 py-1 whitespace-nowrap text-center">
                            {rec.websiteUrl && (
                              <button
                                type="button"
                                onClick={() => handleRetrySingleRow(rec)}
                                disabled={socialScanning}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#107c41] hover:bg-[#0b5c30] text-white text-[10px] font-bold cursor-pointer disabled:opacity-40"
                                title="Rescan social profiles for this Business ID only"
                              >
                                <RotateCcw className="w-2.5 h-2.5" /> Retry
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Excel Bottom Sheet Tab & Status Bar (Theme-Synced) */}
            <div
              className="border-t px-2.5 py-1 flex flex-wrap items-center justify-between gap-2 text-[10px]"
              style={{
                backgroundColor: 'var(--tk-sheet-gutter)',
                borderColor: 'var(--tk-sheet-border)',
                color: 'var(--tk-sheet-text)',
              }}
            >
              <div className="flex items-center gap-2">
                <span
                  className="px-2.5 py-0.5 font-bold rounded-t border border-b-0"
                  style={{
                    backgroundColor: 'var(--tk-sheet-bg)',
                    borderColor: 'var(--tk-sheet-header)',
                    color: 'var(--tk-sheet-header)',
                  }}
                >
                  Sheet1 (Master Data)
                </span>
                <span>
                  Rows: <strong>{filteredRecords.length}</strong> / {records.length}
                  {filteredRecords.length > sheetPageSize && (
                    <span className="ml-1.5 opacity-80">
                      (Showing {sheetStartIdx + 1}–{Math.min(sheetStartIdx + sheetPageSize, filteredRecords.length)})
                    </span>
                  )}
                </span>
                <span>
                  Selected: <strong>{selectedIds.size}</strong>
                </span>
                {filteredRecords.length > 0 && (
                  <div className="inline-flex items-center gap-1 ml-1">
                    <button
                      type="button"
                      disabled={safeSheetPage <= 1}
                      onClick={() => setSheetPage((p) => Math.max(1, p - 1))}
                      className="px-1.5 py-0.5 rounded border disabled:opacity-40 cursor-pointer"
                      style={{ borderColor: 'var(--tk-sheet-border)' }}
                      aria-label="Previous sheet page"
                    >
                      <ChevronLeft className="w-3 h-3" />
                    </button>
                    <span className="font-mono px-1">
                      {safeSheetPage}/{totalSheetPages}
                    </span>
                    <button
                      type="button"
                      disabled={safeSheetPage >= totalSheetPages}
                      onClick={() => setSheetPage((p) => Math.min(totalSheetPages, p + 1))}
                      className="px-1.5 py-0.5 rounded border disabled:opacity-40 cursor-pointer"
                      style={{ borderColor: 'var(--tk-sheet-border)' }}
                      aria-label="Next sheet page"
                    >
                      <ChevronRight className="w-3 h-3" />
                    </button>
                    <select
                      value={sheetPageSize}
                      onChange={(e) => {
                        setSheetPageSize(Number(e.target.value) || 50);
                        setSheetPage(1);
                      }}
                      className="ml-1 rounded border px-1 py-0.5 text-[10px] bg-transparent cursor-pointer"
                      style={{ borderColor: 'var(--tk-sheet-border)', color: 'var(--tk-sheet-text)' }}
                      aria-label="Rows per page"
                    >
                      <option value={25}>25/pg</option>
                      <option value={50}>50/pg</option>
                      <option value={100}>100/pg</option>
                      <option value={250}>250/pg</option>
                    </select>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3 font-semibold">
                <span className={stats.phonePct >= 90 ? 'text-emerald-500' : 'text-amber-500'}>
                  Phone Coverage: {stats.withPhone}/{records.length} ({stats.phonePct}%)
                </span>
                <span className={stats.websitePct >= 90 ? 'text-emerald-500' : 'text-amber-500'}>
                  Website Coverage: {stats.withWebsite}/{records.length} ({stats.websitePct}%)
                </span>
                <span style={{ color: 'var(--tk-sheet-muted)' }}>Tip: Double-click any cell or use fx bar to edit</span>
              </div>
            </div>
          </div>

          {/* Vibrant Export Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <button
              type="button"
              onClick={handleCopyAll}
              className="py-3 px-3 rounded-2xl text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-[0_0_18px_rgba(168,85,247,0.4)] hover:brightness-110 transition cursor-pointer"
              style={{ background: 'linear-gradient(135deg, #9333ea 0%, #6366f1 100%)' }}
            >
              <Copy className="w-4 h-4" /> Copy All Data
            </button>
            <button
              type="button"
              disabled={exportBusy !== null}
              onClick={handleExportCsv}
              className="py-3 px-3 rounded-2xl text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-[0_0_18px_rgba(16,185,129,0.4)] hover:brightness-110 disabled:opacity-60 disabled:cursor-wait transition cursor-pointer"
              style={{ background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)' }}
            >
              {exportBusy === 'csv' ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}{' '}
              {exportBusy === 'csv' ? 'Exporting…' : 'Export CSV'}
            </button>
            <button
              type="button"
              disabled={exportBusy !== null}
              onClick={handleExportXlsx}
              className="py-3 px-3 rounded-2xl text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-[0_0_18px_rgba(245,158,11,0.4)] hover:brightness-110 disabled:opacity-60 disabled:cursor-wait transition cursor-pointer"
              style={{ background: 'linear-gradient(135deg, #facc15 0%, #f59e0b 100%)' }}
            >
              {exportBusy === 'xlsx' ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}{' '}
              {exportBusy === 'xlsx' ? 'Exporting…' : 'Export Excel'}
            </button>
            <button
              type="button"
              disabled={exportBusy !== null}
              onClick={handleExportJson}
              className="py-3 px-3 rounded-2xl text-white font-extrabold text-xs flex items-center justify-center gap-1.5 bg-gradient-to-r from-cyan-600 to-blue-600 hover:brightness-110 disabled:opacity-60 disabled:cursor-wait transition cursor-pointer"
            >
              {exportBusy === 'json' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Braces className="w-4 h-4" />}{' '}
              {exportBusy === 'json' ? 'Exporting…' : 'Export JSON'}
            </button>
            <button
              type="button"
              disabled={exportBusy !== null}
              onClick={handleExportTsv}
              className="py-3 px-3 rounded-2xl text-white font-extrabold text-xs flex items-center justify-center gap-1.5 bg-slate-700 hover:bg-slate-600 disabled:opacity-60 transition cursor-pointer col-span-2 sm:col-span-1"
            >
              <FileText className="w-4 h-4" /> Export TSV
            </button>
          </div>
      </div>
    </div>
  );
}
