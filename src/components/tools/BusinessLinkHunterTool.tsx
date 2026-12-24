import React, { useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Square,
  Trash2,
  Copy,
  Download,
  Save,
  ExternalLink,
  Search,
  AlertTriangle,
  Eraser,
  Building2,
  FolderSearch,
  FileText,
  Link2,
  Ban,
  CopyCheck,
  CheckCircle2,
  Clock,
  XCircle,
} from 'lucide-react';
import {
  BusinessProfileLinkResult,
  LinkConfidenceLevel,
  buildBusinessLinkHunterCsv,
  normalizeBusinessProfileUrl,
} from '../../lib/businessLinkHunter';
import { downloadXlsxFile } from '../../lib/xlsxExporter';
import { loadSettings } from '../../lib/storage';
import { ToolkitSettings, WorkspaceRecord } from '../../types/toolkit';
import {
  AiModeToolWorkspace,
  ToolExecutionColumnMode,
  ToolModeColumnsBar,
} from '../AiModePanel';

interface BusinessLinkHunterToolProps {
  toolId: string;
  settings?: ToolkitSettings;
  onOpenSettings?: () => void;
  onSaveRecords: (items: Array<Partial<WorkspaceRecord> & { title: string }>) => Promise<void>;
  onRecordRun: (summary: string, duplicatesDelta?: number) => Promise<void>;
  onNotify: (msg: string) => void;
  guardRun: <T>(fn: () => Promise<T>) => Promise<T>;
}

type RunStatus = 'idle' | 'running' | 'paused' | 'stopped' | 'completed';
type FilterMode = 'all' | 'high' | 'medium' | 'low' | 'unique' | 'current_page' | 'all_pages';
type SortMode = 'default' | 'name_asc' | 'name_desc' | 'url_asc' | 'conf_desc';

export function BusinessLinkHunterTool({
  toolId,
  settings,
  onOpenSettings,
  onSaveRecords,
  onRecordRun,
  onNotify,
  guardRun,
}: BusinessLinkHunterToolProps) {
  const activeSettings = settings || loadSettings();
  const [execMode, setExecMode] = useState<ToolExecutionColumnMode>('basic');
  const [urlInput, setUrlInput] = useState('');
  const [scopeMode, setScopeMode] = useState<'single' | 'multi'>('single');
  const maxPages = 0;
  const maxLinks = 0;
  const [includeSubcategories, setIncludeSubcategories] = useState(false);
  const [includeExternalCardSites, setIncludeExternalCardSites] = useState(false);
  const [removeDuplicates, setRemoveDuplicates] = useState(
    () => activeSettings.automation?.autoRemoveDuplicates !== false
  );

  const [status, setStatus] = useState<RunStatus>('idle');
  const [results, setResults] = useState<BusinessProfileLinkResult[]>([]);
  const [failedPages, setFailedPages] = useState<Array<{ pageUrl: string; reason: string }>>([]);
  const [progressText, setProgressText] = useState('Enter a Business Directory or Listing Page URL.');
  const [progressPercent, setProgressPercent] = useState(0);

  const [pagesAnalyzed, setPagesAnalyzed] = useState(0);
  const [linksDiscovered, setLinksDiscovered] = useState(0);
  const [excludedLinks, setExcludedLinks] = useState(0);
  const [duplicatesRemoved, setDuplicatesRemoved] = useState(0);

  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [currentPageScope, setCurrentPageScope] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('default');

  const controlRef = useRef<{ paused: boolean; stopped: boolean }>({ paused: false, stopped: false });

  const stats = useMemo(() => {
    let hi = 0;
    let med = 0;
    let low = 0;
    for (const r of results) {
      if (r.confidenceLevel === 'High') hi++;
      else if (r.confidenceLevel === 'Medium') med++;
      else low++;
    }
    return { hi, med, low };
  }, [results]);

  const sourcePages = useMemo(
    () => Array.from(new Set(results.map((r) => r.sourcePageUrl))),
    [results]
  );

  const filteredResults = useMemo(() => {
    let list = [...results];
    if (filterMode === 'high') list = list.filter((r) => r.confidenceLevel === 'High');
    else if (filterMode === 'medium') list = list.filter((r) => r.confidenceLevel === 'Medium');
    else if (filterMode === 'low') list = list.filter((r) => r.confidenceLevel === 'Low');
    else if (filterMode === 'unique') {
      const seen = new Set<string>();
      list = list.filter((r) => {
        if (seen.has(r.dedupeKey)) return false;
        seen.add(r.dedupeKey);
        return true;
      });
    } else if (filterMode === 'current_page') {
      const target = currentPageScope || sourcePages[0] || '';
      if (target) list = list.filter((r) => r.sourcePageUrl === target);
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (r) =>
          r.businessName.toLowerCase().includes(q) ||
          r.profileUrl.toLowerCase().includes(q) ||
          r.sourcePageUrl.toLowerCase().includes(q)
      );
    }

    if (sortMode === 'name_asc') {
      list.sort((a, b) => a.businessName.localeCompare(b.businessName));
    } else if (sortMode === 'name_desc') {
      list.sort((a, b) => b.businessName.localeCompare(a.businessName));
    } else if (sortMode === 'url_asc') {
      list.sort((a, b) => a.profileUrl.localeCompare(b.profileUrl));
    } else if (sortMode === 'conf_desc') {
      const rank: Record<LinkConfidenceLevel, number> = { High: 3, Medium: 2, Low: 1 };
      list.sort((a, b) => rank[b.confidenceLevel] - rank[a.confidenceLevel]);
    }
    return list;
  }, [results, filterMode, currentPageScope, sourcePages, searchQuery, sortMode]);

  const waitWhilePaused = async () => {
    while (controlRef.current.paused && !controlRef.current.stopped) {
      await new Promise((r) => setTimeout(r, 250));
    }
    return !controlRef.current.stopped;
  };

  const handleExtract = async () => {
    const rawTokens = String(urlInput || '')
      .split(/[\r\n,\t]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    if (!rawTokens.length) {
      onNotify('Enter one or more Business Directory or Listing Page URLs.');
      return;
    }

    const seedSet = new Set<string>();
    const startNorms: Array<NonNullable<ReturnType<typeof normalizeBusinessProfileUrl>>> = [];
    for (const tok of rawTokens) {
      const candidate = /^https?:\/\//i.test(tok) ? tok : `https://${tok}`;
      const norm = normalizeBusinessProfileUrl(candidate);
      if (norm && !seedSet.has(norm.dedupeKey)) {
        seedSet.add(norm.dedupeKey);
        startNorms.push(norm);
      }
    }

    if (!startNorms.length) {
      onNotify('Invalid URL. Enter valid public http:// or https:// website URLs.');
      return;
    }

    await guardRun(async () => {
      controlRef.current = { paused: false, stopped: false };
      setStatus('running');
      setResults([]);
      setFailedPages([]);
      setPagesAnalyzed(0);
      setLinksDiscovered(0);
      setExcludedLinks(0);
      setDuplicatesRemoved(0);
      setProgressPercent(4);
      setProgressText(
        startNorms.length > 1
          ? `Starting bulk extraction across ${startNorms.length} directory/listing URLs...`
          : `Starting extraction on ${startNorms[0].normalizedUrl}...`
      );

      const isMulti = scopeMode === 'multi' || includeSubcategories;
      const limitPages = isMulti
        ? maxPages > 0
          ? maxPages
          : Number.POSITIVE_INFINITY
        : startNorms.length;
      const limitLinks = maxLinks > 0 ? maxLinks : Number.POSITIVE_INFINITY;

      const queue: string[] = startNorms.map((s) => s.normalizedUrl);
      const visitedPages = new Set<string>();
      const seenProfiles = new Set<string>();
      const collected: BusinessProfileLinkResult[] = [];
      const failures: Array<{ pageUrl: string; reason: string }> = [];

      let analyzedCount = 0;
      let discoveredTotal = 0;
      let excludedTotal = 0;
      let dupesTotal = 0;

      while (queue.length > 0 && analyzedCount < limitPages && collected.length < limitLinks) {
        const cont = await waitWhilePaused();
        if (!cont) break;

        const targetUrl = queue.shift()!;
        const targetNorm = normalizeBusinessProfileUrl(targetUrl);
        if (!targetNorm || visitedPages.has(targetNorm.dedupeKey)) continue;
        visitedPages.add(targetNorm.dedupeKey);

        const stepNum = analyzedCount + 1;
        const pageBudgetLabel = Number.isFinite(limitPages) ? String(limitPages) : 'Unlimited';
        setProgressText(`Analyzing page ${stepNum} of ${pageBudgetLabel}: ${targetUrl}`);
        setProgressPercent(Number.isFinite(limitPages) ? Math.min(95, Math.round((stepNum / limitPages) * 90)) : 50);

        try {
          const resp = await fetch('/api/business-link-hunter-page', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: targetUrl, includeSubcategories, includeExternalCardSites }),
          });
          const data = await resp.json();
          analyzedCount++;
          setPagesAnalyzed(analyzedCount);

          if (!resp.ok || !data.ok) {
            failures.push({
              pageUrl: data.pageUrl || targetUrl,
              reason: data.reason || `HTTP ${resp.status} analyzing listing page.`,
            });
            setFailedPages([...failures]);
            continue;
          }

          setCurrentPageScope(data.pageUrl || targetUrl);
          discoveredTotal += Number(data.totalDiscovered || 0);
          excludedTotal += Number(data.excludedCount || 0);
          setLinksDiscovered(discoveredTotal);
          setExcludedLinks(excludedTotal);

          for (const item of (data.items || []) as BusinessProfileLinkResult[]) {
            if (collected.length >= limitLinks) break;
            if (removeDuplicates && seenProfiles.has(item.dedupeKey)) {
              dupesTotal++;
              continue;
            }
            seenProfiles.add(item.dedupeKey);
            const rowId = removeDuplicates ? item.id : `${item.id}_${collected.length + 1}`;
            collected.push({ ...item, id: rowId });
          }
          setDuplicatesRemoved(dupesTotal);
          setResults([...collected]);

          if (isMulti) {
            for (const nextU of (data.nextPaginationUrls || []) as string[]) {
              const np = normalizeBusinessProfileUrl(nextU);
              if (np && !visitedPages.has(np.dedupeKey) && !queue.includes(np.normalizedUrl)) {
                queue.push(np.normalizedUrl);
              }
            }
            if (includeSubcategories) {
              for (const subU of (data.subcategoryUrls || []) as string[]) {
                const sp = normalizeBusinessProfileUrl(subU);
                if (sp && !visitedPages.has(sp.dedupeKey) && !queue.includes(sp.normalizedUrl)) {
                  queue.push(sp.normalizedUrl);
                }
              }
            }
          }
        } catch (err) {
          analyzedCount++;
          setPagesAnalyzed(analyzedCount);
          failures.push({
            pageUrl: targetUrl,
            reason: err instanceof Error ? err.message : 'Network error loading page.',
          });
          setFailedPages([...failures]);
        }
      }

      if (controlRef.current.stopped) {
        setStatus('stopped');
        setProgressText(`Extraction stopped. Collected ${collected.length} business link(s).`);
      } else {
        setStatus('completed');
        setProgressPercent(100);
        setProgressText(
          collected.length
            ? `Completed: Collected ${collected.length} business profile link(s) across ${analyzedCount} page(s).`
            : `Completed scan (${analyzedCount} page): No individual business profile URLs matched.`
        );
      }

      if (activeSettings.automation?.autoSaveResults && collected.length) {
        const cap = activeSettings.performance?.batchSize || 25;
        await onSaveRecords(
          collected.slice(0, cap).map((r) => ({
            title: r.businessName || r.profileUrl,
            url: r.profileUrl,
            sourceUrl: r.sourcePageUrl,
            category: 'Business Research',
            tags: ['business-link-hunter', r.confidenceLevel.toLowerCase()],
            verificationStatus: 'unverified',
            toolId,
          }))
        );
      }

      await onRecordRun(
        `Hunted ${collected.length} business profile link(s) across ${analyzedCount} page(s)`,
        dupesTotal
      );
      onNotify(
        collected.length
          ? `Found ${collected.length} individual business profile link(s).`
          : 'Scan completed with 0 individual business profile matches.'
      );
    });
  };

  const getExportTargets = () => filteredResults;

  const triggerDownload = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const u = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = u;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(u);
  };

  const copyText = async (txt: string, msg: string) => {
    if (!txt) {
      onNotify('Nothing available to copy.');
      return;
    }
    await navigator.clipboard.writeText(txt);
    onNotify(msg);
  };

  const isRunning = status === 'running';
  const isPaused = status === 'paused';

  return (
    <div className="space-y-4 text-xs">
      <ToolModeColumnsBar
        toolId={toolId}
        mode={execMode}
        onModeChange={setExecMode}
        settings={activeSettings}
      />

      {execMode === 'ai' ? (
        <AiModeToolWorkspace
          toolId={toolId}
          settings={activeSettings}
          initialQuery={urlInput}
          onSaveRecords={onSaveRecords}
          onRecordRun={onRecordRun}
          onNotify={onNotify}
          onOpenSettings={onOpenSettings}
          guardRun={guardRun}
        />
      ) : (
        <>
      {/* Cosmic Midnight Input & Controls Panel */}
      <div
        className="p-4 sm:p-5 rounded-3xl text-white border border-cyan-400/40 shadow-[0_20px_60px_rgba(4,9,38,0.68)] space-y-3.5"
        style={{
          background:
            'radial-gradient(circle at 12% 8%, rgba(16,185,129,0.22), transparent 36%), radial-gradient(circle at 88% 12%, rgba(99,102,241,0.24), transparent 40%), linear-gradient(180deg, #050a26 0%, #0d1244 48%, #170e45 100%)',
        }}
      >
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border border-white/25"
              style={{
                background: 'linear-gradient(135deg, #10b981 0%, #06b6d4 52%, #6366f1 100%)',
                boxShadow: '0 8px 24px -4px rgba(16, 185, 129, 0.58), inset 0 1px 1px rgba(255,255,255,0.45)',
              }}
            >
              <FolderSearch className="w-6 h-6 text-white drop-shadow" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black tracking-tight text-white flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Directory Profile <span className="text-[#FACC15]">URL Collector</span></span>
              </h2>
              <p className="text-cyan-100/80 text-[11.5px] mt-0.5">
                Collects direct individual business listing URLs in unlimited mode.
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-[#070d2c]/90 border border-cyan-400/40 font-mono text-[10.5px] font-bold uppercase text-cyan-200">
            {status}
          </span>
        </div>

        <div className="rounded-2xl bg-[#0b1342]/75 backdrop-blur-sm border border-cyan-400/45 p-3 space-y-2.5 shadow-[0_0_22px_rgba(37,99,235,0.2)]">
          <div className="flex gap-2 items-start">
            <textarea
              rows={3}
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder={"Directory or listing URLs (one per line)"}
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#070d2c] border border-cyan-400/35 text-white placeholder-slate-400/80 font-mono text-xs focus:outline-none focus:border-cyan-300"
            />
            <button
              type="button"
              onClick={() => setUrlInput('')}
              className="px-3 py-2 rounded-xl bg-[#070d2c] border border-rose-400/40 text-rose-200 hover:bg-rose-500/20 inline-flex items-center gap-1 cursor-pointer shrink-0 font-bold"
            >
              <Eraser className="w-3.5 h-3.5" /> Clear
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center pt-1">
            <div className="space-y-1">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-cyan-200/85">
                Extraction Scope
              </label>
              <select
                value={scopeMode}
                onChange={(e) => setScopeMode(e.target.value as 'single' | 'multi')}
                className="w-full px-2.5 py-2 rounded-lg bg-[#070d2c] border border-cyan-400/35 text-slate-100 focus:outline-none focus:border-cyan-300"
              >
                <option value="single">Single Page Extraction</option>
                <option value="multi">Multi-Page Extraction (Unlimited)</option>
              </select>
            </div>

          <div className="space-y-1.5">
            <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={includeSubcategories}
                onChange={(e) => setIncludeSubcategories(e.target.checked)}
              />
              <span>Include Subcategories</span>
            </label>
            <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={includeExternalCardSites}
                onChange={(e) => setIncludeExternalCardSites(e.target.checked)}
              />
              <span>Include External Card Websites</span>
            </label>
            <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={removeDuplicates}
                onChange={(e) => setRemoveDuplicates(e.target.checked)}
              />
              <span>Remove Duplicate URLs</span>
            </label>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={isRunning || isPaused}
            onClick={handleExtract}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-white font-extrabold disabled:opacity-40 cursor-pointer shadow-[0_8px_24px_-6px_rgba(16,185,129,0.65)] hover:brightness-110 transition-all"
            style={{ background: 'linear-gradient(90deg, #10b981 0%, #06b6d4 52%, #6366f1 100%)' }}
          >
            <Play className="w-3.5 h-3.5" /> Extract Profile URLs
          </button>
          <button
            type="button"
            disabled={!isRunning}
            onClick={() => {
              controlRef.current.paused = true;
              setStatus('paused');
              setProgressText('Extraction paused. Click Resume Extraction to continue.');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/40 font-semibold disabled:opacity-40 cursor-pointer"
          >
            <Pause className="w-3.5 h-3.5" /> Pause Extraction
          </button>
          <button
            type="button"
            disabled={!isPaused}
            onClick={() => {
              controlRef.current.paused = false;
              setStatus('running');
              setProgressText('Resuming directory extraction...');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-teal-600 text-white font-semibold disabled:opacity-40 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Resume Extraction
          </button>
          <button
            type="button"
            disabled={!isRunning && !isPaused}
            onClick={() => {
              controlRef.current.stopped = true;
              controlRef.current.paused = false;
              setStatus('stopped');
              setProgressText('Stopping extraction...');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-500/20 text-rose-300 border border-rose-500/40 font-semibold disabled:opacity-40 cursor-pointer"
          >
            <Square className="w-3.5 h-3.5" /> Stop Extraction
          </button>
          <button
            type="button"
            onClick={() => {
              controlRef.current = { paused: false, stopped: false };
              setStatus('idle');
              setResults([]);
              setFailedPages([]);
              setPagesAnalyzed(0);
              setLinksDiscovered(0);
              setExcludedLinks(0);
              setDuplicatesRemoved(0);
              setProgressPercent(0);
              setProgressText('Cleared all extracted data.');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 hover:text-white font-semibold cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear Data
          </button>
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px] text-slate-300">
            <span>{progressText}</span>
            <span className="font-mono">{progressPercent}%</span>
          </div>
          <div className="h-2 rounded-full bg-slate-900 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-orange-500 to-teal-400 transition-all"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* 9 Extraction Statistics with Glowing Icons */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-2">
        {[
          { label: 'Pages Analyzed', val: pagesAnalyzed, color: '#38bdf8', Icon: FileText },
          { label: 'Links Discovered', val: linksDiscovered, color: '#a78bfa', Icon: Link2 },
          { label: 'Business Links', val: results.length, color: '#34d399', Icon: Building2 },
          { label: 'Excluded Links', val: excludedLinks, color: '#94a3b8', Icon: Ban },
          { label: 'Dupes Removed', val: duplicatesRemoved, color: '#f472b6', Icon: CopyCheck },
          { label: 'High Conf.', val: stats.hi, color: '#22c55e', Icon: CheckCircle2 },
          { label: 'Medium Conf.', val: stats.med, color: '#facc15', Icon: Clock },
          { label: 'Low Conf.', val: stats.low, color: '#fb923c', Icon: AlertTriangle },
          { label: 'Failed Pages', val: failedPages.length, color: '#f43f5e', Icon: XCircle },
        ].map(({ label, val, color, Icon }) => (
          <div key={label} className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 flex items-center gap-2 min-w-0">
            <span
              className="w-7 h-7 rounded-lg inline-flex items-center justify-center shrink-0"
              style={{
                color,
                backgroundColor: `${color}22`,
                border: `1px solid ${color}66`,
                boxShadow: `0 0 12px ${color}55`,
              }}
            >
              <Icon className="w-3.5 h-3.5" />
            </span>
            <div className="min-w-0">
              <div className="text-[10px] text-slate-400 font-semibold truncate">{label}</div>
              <div className="text-base font-extrabold tabular-nums leading-tight">{val}</div>
            </div>
          </div>
        ))}
      </div>

      {failedPages.length > 0 && (
        <div className="p-3 rounded-xl bg-rose-950/30 border border-rose-500/40 text-rose-200 space-y-1">
          <div className="font-bold flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" /> Restricted or Failed Pages ({failedPages.length})
          </div>
          {failedPages.slice(0, 5).map((fp, idx) => (
            <div key={idx} className="text-[11px] text-rose-300">
              {fp.pageUrl} — {fp.reason}
            </div>
          ))}
        </div>
      )}

      {/* Filtering & Management Toolbar */}
      <div className="ext-extra-filter-bar p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5 text-slate-100">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['all', 'All Business Links'],
              ['high', 'High Confidence'],
              ['medium', 'Medium Confidence'],
              ['low', 'Low Confidence'],
              ['unique', 'Unique URLs'],
              ['current_page', 'Current Page Results'],
              ['all_pages', 'All Pages Results'],
            ] as Array<[FilterMode, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilterMode(id)}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                filterMode === id
                  ? 'bg-orange-500/20 border-orange-400 text-orange-200'
                  : 'bg-slate-900 border-slate-700 text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2 items-center">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search business name or URL..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100"
            />
          </div>

          {filterMode === 'current_page' && sourcePages.length > 0 && (
            <select
              value={currentPageScope || sourcePages[0]}
              onChange={(e) => setCurrentPageScope(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 max-w-[240px]"
            >
              {sourcePages.map((p, i) => (
                <option key={p} value={p}>
                  Page {i + 1}: {p.replace(/^https?:\/\//, '').slice(0, 42)}
                </option>
              ))}
            </select>
          )}

          <select
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100"
          >
            <option value="default">Sort: Discovery Order</option>
            <option value="name_asc">Business Name (A → Z)</option>
            <option value="name_desc">Business Name (Z → A)</option>
            <option value="url_asc">Profile URL (A → Z)</option>
            <option value="conf_desc">Confidence (High → Low)</option>
          </select>

          <button
            type="button"
            onClick={() => {
              const seen = new Set<string>();
              let removed = 0;
              setResults((prev) =>
                prev.filter((r) => {
                  if (seen.has(r.dedupeKey)) {
                    removed++;
                    return false;
                  }
                  seen.add(r.dedupeKey);
                  return true;
                })
              );
              setDuplicatesRemoved((d) => d + removed);
              onNotify(removed ? `Removed ${removed} duplicate URL(s).` : 'No duplicate URLs remain.');
            }}
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 cursor-pointer"
          >
            Remove Duplicates
          </button>
        </div>
      </div>

      {/* Copy & Export Toolbar */}
      <div className="flex flex-wrap gap-2 justify-between items-center p-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-100">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => copyText(results.map((r) => r.profileUrl).join('\n'), `Copied ${results.length} business link(s).`)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 cursor-pointer"
          >
            <Copy className="w-3 h-3" /> Copy All Business Links
          </button>
          <button
            type="button"
            onClick={() => {
              const uniq = Array.from(new Map(results.map((r) => [r.dedupeKey, r.profileUrl])).values());
              copyText(uniq.join('\n'), `Copied ${uniq.length} unique URL(s).`);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 cursor-pointer"
          >
            Copy Unique Links
          </button>
        </div>

        <div className="ext-extra-export-btn flex flex-wrap gap-1.5 items-center">
          <button
            type="button"
            onClick={() => {
              const targets = getExportTargets();
              if (!targets.length) return onNotify('No business links to export.');
              triggerDownload('business-links.txt', targets.map((r) => r.profileUrl).join('\n'), 'text/plain');
              onNotify(`Exported ${targets.length} link(s) to TXT.`);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 cursor-pointer"
          >
            <Download className="w-3 h-3" /> Export TXT
          </button>
          <button
            type="button"
            onClick={() => {
              const targets = getExportTargets();
              if (!targets.length) return onNotify('No business links to export.');
              triggerDownload('business-links.csv', buildBusinessLinkHunterCsv(targets), 'text/csv');
              onNotify(`Exported ${targets.length} record(s) to CSV.`);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 cursor-pointer"
          >
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => {
              const targets = getExportTargets();
              if (!targets.length) return onNotify('No business links to export.');
              downloadXlsxFile(
                'directory-profile-urls.xlsx',
                'Directory Profile URLs',
                ['Serial Number', 'Business Name', 'Business Profile URL', 'Source Listing Page', 'Detection Method', 'Confidence Level', 'Extraction Status'],
                targets.map((r, i) => [
                  String(i + 1),
                  r.businessName || 'Not Detected',
                  r.profileUrl,
                  r.sourcePageUrl,
                  r.detectionMethod,
                  r.confidenceLevel,
                  r.extractionStatus,
                ])
              );
              onNotify(`Exported ${targets.length} record(s) to XLSX.`);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
          >
            Export XLSX
          </button>
          <button
            type="button"
            onClick={() => {
              const targets = getExportTargets();
              if (!targets.length) return onNotify('No business links to export.');
              triggerDownload('business-links.json', JSON.stringify(targets, null, 2), 'application/json');
              onNotify(`Exported ${targets.length} record(s) to JSON.`);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 cursor-pointer"
          >
            Export JSON
          </button>
          <button
            type="button"
            onClick={async () => {
              const targets = getExportTargets();
              if (!targets.length) return onNotify('No business links to save.');
              await onSaveRecords(
                targets.map((r) => ({
                  title: r.businessName && r.businessName !== 'Not Detected' ? r.businessName : r.profileUrl,
                  url: r.profileUrl,
                  sourceUrl: r.sourcePageUrl,
                  category: 'Business Research',
                  tags: ['business-link-hunter', r.confidenceLevel],
                  verificationStatus: r.confidenceLevel === 'High' ? 'verified' : 'extracted',
                  toolId,
                  details: { ...r } as Record<string, unknown>,
                }))
              );
              onNotify(`Saved ${targets.length} business link(s) to Data Workspace.`);
            }}
            className="ext-extra-save-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-orange-600 text-white font-semibold cursor-pointer"
          >
            <Save className="w-3 h-3" /> Save to Workspace
          </button>
        </div>
      </div>

      {/* Results Table (7 Columns + Checkbox + Open Tab) */}
      <div className="max-h-[420px] overflow-auto rounded-xl border border-slate-800 bg-slate-950 text-slate-100">
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 bg-[#0d1440] text-cyan-200 text-[11px] uppercase">
            <tr>
              <th className="p-2.5">#</th>
              <th className="p-2.5">Business Name</th>
              <th className="p-2.5">Business Profile URL</th>
              <th className="p-2.5">Source Listing Page</th>
              <th className="p-2.5">Detection Method</th>
              <th className="p-2.5">Confidence Level</th>
              <th className="p-2.5">Extraction Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {filteredResults.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-6 text-center text-slate-400">
                  {results.length
                    ? 'No profile URLs match the current filter.'
                    : 'Enter a Directory or Listing Page URL and click "Extract Profile URLs".'}
                </td>
              </tr>
            ) : (
              filteredResults.map((row, idx) => (
                <tr key={row.id} className={row.confidenceLevel === 'Low' ? 'bg-rose-950/15' : 'hover:bg-slate-900/50'}>
                  <td className="p-2.5 font-mono text-slate-400">{idx + 1}</td>
                  <td className={`p-2.5 font-semibold ${row.businessName === 'Not Detected' ? 'text-slate-400 italic font-normal' : 'text-white'}`}>
                    {row.businessName || 'Not Detected'}
                  </td>
                  <td className="p-2.5 max-w-[280px]">
                    <div className="flex items-center gap-1.5">
                      <a
                        href={row.profileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sky-400 hover:underline truncate"
                      >
                        {row.profileUrl}
                      </a>
                      <a
                        href={row.profileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Open in new tab"
                        className="p-1 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:text-white shrink-0"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </td>
                  <td className="p-2.5 max-w-[200px] truncate text-slate-400" title={row.sourcePageUrl}>
                    {row.sourcePageUrl}
                  </td>
                  <td className="p-2.5 text-slate-300">{row.detectionMethod}</td>
                  <td className="p-2.5">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                        row.confidenceLevel === 'High'
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                          : row.confidenceLevel === 'Medium'
                          ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                          : 'bg-rose-500/15 text-rose-300 border-rose-500/40'
                      }`}
                    >
                      {row.confidenceLevel}
                    </span>
                  </td>
                  <td className="p-2.5 text-slate-300">{row.extractionStatus}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
        </>
      )}
    </div>
  );
}
