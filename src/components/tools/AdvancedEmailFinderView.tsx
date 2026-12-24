import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  Globe,
  MailSearch,
  Pause,
  Play,
  Save,
  Search,
  Square,
  Trash2,
} from 'lucide-react';
import { ToolNavButtons } from './ToolNavHeader';
import {
  buildEmailFinderExportPayload,
  DetectedResearchUrl,
  detectPublicUrlsInText,
  EMAIL_FINDER_FILTERS,
  EmailDeduplicator,
  EmailFinderFilterKey,
  extractEmailsFromTextBlock,
  filterFoundEmails,
  formatBareEmailsForClipboard,
  FoundEmailRecord,
} from '../../lib/advancedEmailFinder';
import { loadSettings } from '../../lib/storage';
import { ToolkitSettings, WorkspaceRecord } from '../../types/toolkit';
import {
  AiModeToolWorkspace,
  ToolExecutionColumnMode,
  ToolModeColumnsBar,
} from '../AiModePanel';

interface Props {
  settings?: ToolkitSettings;
  onSaveRecords: (items: Array<Partial<WorkspaceRecord> & { title: string }>) => Promise<void>;
  onRecordRun: (toolId: string, summary: string, duplicatesDelta?: number) => Promise<void>;
  onNotify: (msg: string) => void;
  onBackToTools: () => void;
  onOpenSettings?: () => void;
  guardRun: <T>(toolId: string, fn: () => Promise<T>) => Promise<T>;
}

function triggerDownload(filename: string, data: string | Uint8Array, mime: string) {
  const blob =
    data instanceof Uint8Array
      ? new Blob([data.buffer as ArrayBuffer], { type: mime })
      : new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

function decodeHtmlTextSafe(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ');
}

function extractInternalResearchLinks(html: string, baseUrl: string, limit = 4): string[] {
  const priorityRe = /(contact|about|team|company|profile|imprint|support|leadership)/i;
  const seen = new Set<string>();
  const scored: Array<{ url: string; score: number }> = [];
  let baseOrigin = '';
  try {
    baseOrigin = new URL(baseUrl).origin;
  } catch {
    return [];
  }
  const hrefRe = /<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = hrefRe.exec(html)) !== null) {
    const href = m[1].trim();
    const label = m[2].replace(/<[^>]+>/g, ' ').trim();
    if (!href || /^(mailto:|tel:|javascript:|data:)/i.test(href)) continue;
    try {
      const u = new URL(href, baseUrl);
      if (u.origin !== baseOrigin) continue;
      u.hash = '';
      const abs = u.toString();
      if (abs === baseUrl || seen.has(abs)) continue;
      const hay = `${u.pathname} ${label}`;
      if (!priorityRe.test(hay)) continue;
      seen.add(abs);
      scored.push({ url: abs, score: /contact/i.test(hay) ? 3 : /about|team/i.test(hay) ? 2 : 1 });
    } catch {
      // ignore invalid href
    }
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((x) => x.url);
}

export function AdvancedEmailFinderView({
  settings,
  onSaveRecords,
  onRecordRun,
  onNotify,
  onBackToTools,
  onOpenSettings,
  guardRun,
}: Props) {
  const toolId = 'advanced-email-finder';
  const activeSettings = settings || loadSettings();
  const [execMode, setExecMode] = useState<ToolExecutionColumnMode>('basic');

  const [rawText, setRawText] = useState('');
  const [detectedUrls, setDetectedUrls] = useState<DetectedResearchUrl[]>([]);
  const [crawlSelectedOnFind, setCrawlSelectedOnFind] = useState(true);

  const [enableInternetSearch, setEnableInternetSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [records, setRecords] = useState<FoundEmailRecord[]>([]);
  const [stats, setStats] = useState({ totalRawFound: 0, uniqueCount: 0, duplicatesRemoved: 0 });
  const [selectedSet, setSelectedSet] = useState<Set<string>>(new Set());
  const [filterKey, setFilterKey] = useState<EmailFinderFilterKey>('ALL');
  const [searchFilter, setSearchFilter] = useState('');
  const [exportScope, setExportScope] = useState<'ALL' | 'FILTERED'>('ALL');

  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [progress, setProgress] = useState({ stage: 'Idle', processed: 0, total: 0, percent: 0 });
  const [researchNote, setResearchNote] = useState('');

  const pausedRef = useRef(false);
  const cancelledRef = useRef(false);
  const resumeResolversRef = useRef<Array<() => void>>([]);
  const dedupeRef = useRef(new EmailDeduplicator());

  const filteredRecords = useMemo(
    () => filterFoundEmails(records, filterKey, searchFilter),
    [records, filterKey, searchFilter]
  );

  const counts = useMemo(() => {
    let gmail = 0;
    let business = 0;
    let free = 0;
    let custom = 0;
    let departmental = 0;
    let unverified = 0;
    for (const r of records) {
      if (r.isGmail) gmail++;
      if (r.isBusiness) business++;
      if (r.isFreeProvider) free++;
      if (r.isCustomDomain) custom++;
      if (r.isDepartmental) departmental++;
      if (r.verificationStatus === 'Unverified') unverified++;
    }
    return { total: records.length, gmail, business, free, custom, departmental, unverified };
  }, [records]);

  const checkpoint = async () => {
    while (pausedRef.current && !cancelledRef.current) {
      await new Promise<void>((resolve) => {
        resumeResolversRef.current.push(resolve);
      });
    }
    if (cancelledRef.current) return false;
    await new Promise((r) => setTimeout(r, 0));
    return !cancelledRef.current;
  };

  const refreshDetectedUrls = (notifyUser = false) => {
    const prevSelected = new Set(detectedUrls.filter((u) => u.selected).map((u) => u.url));
    const next = detectPublicUrlsInText(rawText, '', 150).map((u) => ({
      ...u,
      selected: u.fromExplicit || prevSelected.has(u.url),
    }));
    setDetectedUrls(next);
    if (notifyUser) {
      onNotify(
        next.length
          ? `Detected ${next.length} public URL(s). Standalone URL lines are pre-selected for inspection.`
          : 'No public URLs detected in input text.'
      );
    }
    return next;
  };

  const processHtmlDocument = (html: string, pageUrl: string, deduper: EmailDeduplicator) => {
    const ldRe = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
    let m: RegExpExecArray | null;
    while ((m = ldRe.exec(html)) !== null) {
      extractEmailsFromTextBlock(m[1], {
        sourceUrl: pageUrl,
        extractionMethod: 'Structured Data (JSON-LD)',
        verificationStatus: 'Page Verified',
      }).forEach((e) => deduper.add(e));
    }
    const mtRe = /href=["']mailto:([^"'?#]+)/gi;
    while ((m = mtRe.exec(html)) !== null) {
      extractEmailsFromTextBlock(`mailto:${m[1]}`, {
        sourceUrl: pageUrl,
        extractionMethod: 'Mailto Link',
        verificationStatus: 'Page Verified',
      }).forEach((e) => deduper.add(e));
    }
    extractEmailsFromTextBlock(decodeHtmlTextSafe(html), {
      sourceUrl: pageUrl,
      extractionMethod: 'Visible Webpage Text',
      verificationStatus: 'Page Verified',
    }).forEach((e) => deduper.add(e));
  };

  const handleFindEmails = async (crawlSelectedOnly = false) => {
    await guardRun(toolId, async () => {
      const currentDetected = crawlSelectedOnly ? detectedUrls : refreshDetectedUrls(false);
      const urlsToResearch = crawlSelectedOnly
        ? currentDetected.filter((u) => u.selected).map((u) => u.url)
        : crawlSelectedOnFind
        ? currentDetected.filter((u) => u.selected).map((u) => u.url)
        : currentDetected.filter((u) => u.fromExplicit).map((u) => u.url);

      const searchQueries = enableInternetSearch
        ? (searchQuery.trim()
            ? searchQuery
            : rawText
                .split(/\r?\n/)
                .map((l) => l.trim())
                .filter((l) => l && !l.includes('@') && !/^https?:\/\//i.test(l) && !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d+)?(?:\/\S*)?$/i.test(l))
                .join('\n'))
            .split(/\r?\n/)
            .map((q) => q.trim())
            .filter(Boolean)
            .slice(0, 15)
        : [];

      if (!rawText.trim() && !urlsToResearch.length && !searchQueries.length) {
        onNotify('Paste text or enter single/bulk public website URLs (or search queries) first.');
        return;
      }

      if (!crawlSelectedOnly) {
        dedupeRef.current.clear();
        setSelectedSet(new Set());
      }
      const deduper = dedupeRef.current;

      cancelledRef.current = false;
      pausedRef.current = false;
      setIsPaused(false);
      setIsRunning(true);
      setResearchNote('');

      try {
        if (rawText.trim() && !crawlSelectedOnly) {
          const lines = rawText.split(/\r?\n/);
          const chunkSize = 350;
          for (let i = 0; i < lines.length; i += chunkSize) {
            if (!(await checkpoint())) break;
            const slice = lines.slice(i, i + chunkSize);
            const found = extractEmailsFromTextBlock(slice.join('\n'), {
              sourceUrl: 'Pasted Text',
              extractionMethod: 'Text Extraction',
              verificationStatus: 'Unverified',
            });
            for (const item of found) {
              const lineMatch = slice.find((ln) => ln.toLowerCase().includes(item.email));
              const urlMatch = lineMatch?.match(/https?:\/\/[^\s<>"'`)\]]+/i);
              if (urlMatch?.[0]) {
                item.sourceUrl = urlMatch[0].replace(/[.,;!?)]+$/, '');
                item.sourceUrls = [item.sourceUrl];
              }
              deduper.add(item);
            }
            setRecords(deduper.getUniqueRecords());
            setStats(deduper.getStats());
            const processed = Math.min(lines.length, i + chunkSize);
            setProgress({
              stage: 'Scanning text',
              processed,
              total: lines.length,
              percent: Math.round((processed / Math.max(1, lines.length)) * 100),
            });
          }
        }

        if (!cancelledRef.current && searchQueries.length) {
          for (let qIdx = 0; qIdx < searchQueries.length; qIdx++) {
            if (!(await checkpoint())) break;
            const activeQ = searchQueries[qIdx];
            setProgress({
              stage: `Running public search ${qIdx + 1}/${searchQueries.length}: ${activeQ}`,
              processed: qIdx,
              total: searchQueries.length,
              percent: Math.round((qIdx / searchQueries.length) * 100),
            });
            const resp = await fetch('/api/advanced-email-research', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ mode: 'search', query: activeQ }),
            });
            if (resp.ok) {
              const data = await resp.json();
              for (const h of data.hits || []) {
                const src = h.url || 'Search Result';
                extractEmailsFromTextBlock(`${h.title || ''} ${h.snippet || ''}`, {
                  sourceUrl: src,
                  extractionMethod: 'Public Search Snippet',
                  verificationStatus: 'Unverified',
                }).forEach((e) => deduper.add(e));
                if (h.url && !urlsToResearch.includes(h.url)) urlsToResearch.push(h.url);
              }
              setRecords(deduper.getUniqueRecords());
              setStats(deduper.getStats());
            }
          }
        }

        if (!cancelledRef.current && urlsToResearch.length) {
          const uniqueUrls = Array.from(new Set(urlsToResearch));
          let pagesScanned = 0;
          let skippedCount = 0;
          for (let idx = 0; idx < uniqueUrls.length; idx++) {
            if (!(await checkpoint())) break;
            const target = uniqueUrls[idx];
            setProgress({
              stage: `Inspecting ${target}`,
              processed: idx,
              total: uniqueUrls.length,
              percent: Math.round((idx / uniqueUrls.length) * 100),
            });
            try {
              const resp = await fetch('/api/advanced-email-research', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ mode: 'fetch', url: target }),
              });
              const data = await resp.json();
              if (!data.ok || !data.html) {
                skippedCount++;
                continue;
              }
              pagesScanned++;
              processHtmlDocument(data.html, data.finalUrl || target, deduper);
              setRecords(deduper.getUniqueRecords());
              setStats(deduper.getStats());

              const subLinks = extractInternalResearchLinks(data.html, data.finalUrl || target, 4);
              for (const sub of subLinks) {
                if (!(await checkpoint())) break;
                const sr = await fetch('/api/advanced-email-research', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ mode: 'fetch', url: sub }),
                });
                const sd = await sr.json();
                if (sd.ok && sd.html) {
                  pagesScanned++;
                  processHtmlDocument(sd.html, sd.finalUrl || sub, deduper);
                  setRecords(deduper.getUniqueRecords());
                  setStats(deduper.getStats());
                }
              }
            } catch {
              skippedCount++;
            }
          }
          setResearchNote(
            `Inspected ${pagesScanned} authorized public page(s)${skippedCount ? ` · skipped ${skippedCount} restricted/unavailable target(s)` : ''}.`
          );
        }

        const st = deduper.getStats();
        setRecords(deduper.getUniqueRecords());
        setStats(st);
        setProgress({ stage: 'Completed', processed: 1, total: 1, percent: 100 });
        await onRecordRun(
          toolId,
          `Extracted ${st.uniqueCount} unique email(s) (${st.duplicatesRemoved} duplicate(s) removed)`,
          st.duplicatesRemoved
        );
        onNotify(`Completed: ${st.uniqueCount} unique email address(es) extracted.`);
      } finally {
        setIsRunning(false);
        setIsPaused(false);
      }
    });
  };

  const copyBare = async (list: FoundEmailRecord[], emptyMsg: string, successLabel: string) => {
    const txt = formatBareEmailsForClipboard(list);
    if (!txt) {
      onNotify(emptyMsg);
      return;
    }
    await navigator.clipboard.writeText(txt);
    onNotify(successLabel);
  };

  const handleExport = (fmt: 'txt' | 'csv' | 'xlsx' | 'json') => {
    const list = exportScope === 'FILTERED' ? filteredRecords : records;
    if (!list.length) {
      onNotify('No extracted emails available to export.');
      return;
    }
    const payload = buildEmailFinderExportPayload(list, fmt);
    const filename = `advanced-emails-${Date.now()}.${payload.ext}`;
    if (payload.bytes) {
      triggerDownload(filename, payload.bytes, payload.mime);
    } else if (payload.data !== undefined) {
      triggerDownload(filename, payload.data, payload.mime);
    }
    onNotify(`Exported ${list.length} email record(s) to ${fmt.toUpperCase()}.`);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <MailSearch className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Advanced Email Finder
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Extract, clean, classify, and deduplicate Gmail, Outlook, Yahoo, business, educational, and departmental emails from large texts &amp; authorized websites.
            </p>
          </div>
        </div>
        <ToolNavButtons onBackToTools={onBackToTools} compact />
      </div>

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
          initialQuery={rawText || searchQuery}
          initialSecondary={rawText}
          onSaveRecords={onSaveRecords}
          onRecordRun={(summary, delta) => onRecordRun(toolId, summary, delta)}
          onNotify={onNotify}
          onOpenSettings={onOpenSettings}
          guardRun={(fn) => guardRun(toolId, fn)}
        />
      ) : (
        <>
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
              Unified Input (Single or Bulk Website URLs, Domains, Pasted Text &amp; Search Listings)
            </label>
            <button
              type="button"
              onClick={() => {
                cancelledRef.current = true;
                dedupeRef.current.clear();
                setRawText('');
                setSearchQuery('');
                setDetectedUrls([]);
                setRecords([]);
                setSelectedSet(new Set());
                setStats({ totalRawFound: 0, uniqueCount: 0, duplicatesRemoved: 0 });
                setResearchNote('');
                setProgress({ stage: 'Idle', processed: 0, total: 0, percent: 0 });
                onNotify('Cleared input and extracted email results.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Data
            </button>
          </div>
          <textarea
            rows={7}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder={'Paste Google Search Results, Website Text, OR single/bulk Website URLs & domains (one per line):\nhttps://stripe.com/contact\nhttps://shopify.com\nexample.com'}
            className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {detectedUrls.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold">
                Detected Public URLs ({detectedUrls.filter((u) => u.selected).length} / {detectedUrls.length} selected for inspection)
              </span>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={crawlSelectedOnFind}
                    onChange={(e) => setCrawlSelectedOnFind(e.target.checked)}
                  />
                  <span>Crawl selected URLs on Find Emails</span>
                </label>
                <button
                  type="button"
                  onClick={() => setDetectedUrls((prev) => prev.map((u) => ({ ...u, selected: true })))}
                  className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-semibold cursor-pointer"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setDetectedUrls((prev) => prev.map((u) => ({ ...u, selected: false })))}
                  className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-semibold cursor-pointer"
                >
                  Unselect All
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-36 overflow-y-auto">
              {detectedUrls.map((u) => (
                <label
                  key={u.url}
                  className="flex items-center gap-2 px-2 py-1 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={u.selected}
                    onChange={(e) =>
                      setDetectedUrls((prev) =>
                        prev.map((x) => (x.url === u.url ? { ...x, selected: e.target.checked } : x))
                      )
                    }
                  />
                  <span className="truncate" title={u.url}>{u.url}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        <details className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs">
          <summary className="font-semibold cursor-pointer">
            Optional Internet Search Integration (Single or Bulk Queries — Off unless Enabled)
          </summary>
          <div className="mt-3 space-y-2">
            <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={enableInternetSearch}
                onChange={(e) => setEnableInternetSearch(e.target.checked)}
              />
              <span>Enable optional internet search query lookup (auto-uses non-URL lines above if left blank)</span>
            </label>
            <textarea
              rows={3}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              disabled={!enableInternetSearch}
              placeholder={'Optional single or bulk public search queries (one per line):\n"roofing contractor" "Abilene TX" "@gmail.com"\n"plumbing" "Austin TX" "@gmail.com"'}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 disabled:opacity-50 font-mono"
            />
          </div>
        </details>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isRunning}
            onClick={() => handleFindEmails(false)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
            Find Emails
          </button>
          <button
            type="button"
            disabled={isRunning}
            onClick={() => refreshDetectedUrls(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" />
            Detect URLs in Text
          </button>
          <button
            type="button"
            disabled={isRunning}
            onClick={() => {
              const next = refreshDetectedUrls(false);
              const chosen = next.filter((u) => u.selected);
              if (!chosen.length) {
                onNotify('Paste or select at least one public website URL above first.');
                return;
              }
              handleFindEmails(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" />
            Research Selected URLs
          </button>
          {isRunning && (
            <>
              <button
                type="button"
                onClick={() => {
                  const nextPaused = !pausedRef.current;
                  pausedRef.current = nextPaused;
                  setIsPaused(nextPaused);
                  if (!nextPaused) {
                    const fns = resumeResolversRef.current.splice(0);
                    fns.forEach((f) => f());
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 cursor-pointer"
              >
                {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                {isPaused ? 'Resume' : 'Pause'}
              </button>
              <button
                type="button"
                onClick={() => {
                  cancelledRef.current = true;
                  pausedRef.current = false;
                  const fns = resumeResolversRef.current.splice(0);
                  fns.forEach((f) => f());
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" />
                Stop
              </button>
            </>
          )}
        </div>

        {(isRunning || progress.total > 0) && (
          <div className="space-y-1">
            <div className="text-[11px] text-slate-600 dark:text-slate-400">
              {progress.stage} — {progress.processed} / {progress.total} ({progress.percent}%)
            </div>
            <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-blue-600 to-cyan-500 transition-all"
                style={{ width: `${progress.percent}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Stats Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Unique Emails Found', value: stats.uniqueCount, accent: 'border-t-blue-600' },
          { label: 'Business / Custom', value: counts.custom, accent: 'border-t-emerald-600' },
          { label: 'Gmail / Free Providers', value: `${counts.gmail} / ${counts.free}`, accent: 'border-t-cyan-600' },
          { label: 'Duplicates Removed', value: stats.duplicatesRemoved, accent: 'border-t-amber-500' },
        ].map((item) => (
          <div
            key={item.label}
            className={`bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 border-t-4 ${item.accent} rounded-xl p-3.5`}
          >
            <div className="text-xl font-extrabold font-mono text-slate-900 dark:text-white">{item.value}</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{item.label}</div>
          </div>
        ))}
      </div>

      {/* Results & Export Card */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        {/* Bare Emails One-Click Copy Row */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              copyBare(records, 'No emails available to copy.', `Copied ${records.length} email(s) (1 per line).`)
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy All Emails
          </button>
          <button
            type="button"
            onClick={() =>
              copyBare(
                records.filter((r) => selectedSet.has(r.email)),
                'Select at least one email row first.',
                `Copied ${selectedSet.size} selected email(s).`
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy Selected Emails
          </button>
          <button
            type="button"
            onClick={() =>
              copyBare(
                records.filter((r) => r.isGmail),
                'No Gmail addresses found in results.',
                'Copied Gmail addresses (1 per line).'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-cyan-600 hover:bg-cyan-700 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy Gmail Addresses
          </button>
          <button
            type="button"
            onClick={() =>
              copyBare(
                records.filter((r) => r.isBusiness || r.isCustomDomain),
                'No Business or Custom domain emails found.',
                'Copied Business & Custom domain emails (1 per line).'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy Business Emails
          </button>
          <button
            type="button"
            onClick={() =>
              copyBare(records, 'No unique emails available.', `Copied ${records.length} unique email(s).`)
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy Unique Emails
          </button>
        </div>

        {/* Export Results Row */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold">Export Results:</span>
          <select
            value={exportScope}
            onChange={(e) => setExportScope(e.target.value as 'ALL' | 'FILTERED')}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
          >
            <option value="ALL">All Extracted Emails</option>
            <option value="FILTERED">Currently Filtered View</option>
          </select>
          {(['txt', 'csv', 'xlsx', 'json'] as const).map((fmt) => (
            <button
              key={fmt}
              type="button"
              onClick={() => handleExport(fmt)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export {fmt.toUpperCase()}
            </button>
          ))}
          <button
            type="button"
            onClick={async () => {
              const list = exportScope === 'FILTERED' ? filteredRecords : records;
              if (!list.length) return onNotify('No emails to save.');
              await onSaveRecords(
                list.slice(0, 500).map((r) => ({
                  title: r.email,
                  url: r.sourceUrl.startsWith('http') ? r.sourceUrl : '',
                  sourceUrl: r.sourceUrl || 'Advanced Email Finder',
                  category: 'Business Research',
                  tags: ['advanced-email-finder', r.emailType],
                  verificationStatus: r.verificationStatus === 'Page Verified' ? 'verified' : 'extracted',
                  toolId,
                }))
              );
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            Save to Workspace
          </button>
        </div>

        {/* Search & Filters */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="search"
              value={searchFilter}
              onChange={(e) => {
                setSearchFilter(e.target.value);
              }}
              placeholder="Filter by email, domain, source URL, or type..."
              className="w-full sm:w-80 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
            />
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {researchNote || `${filteredRecords.length} email(s) shown on single page · ${selectedSet.size} selected`}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {EMAIL_FINDER_FILTERS.map((f) => {
              const count =
                f.id === 'ALL' || f.id === 'UNIQUE'
                  ? counts.total
                  : f.id === 'GMAIL'
                  ? counts.gmail
                  : f.id === 'BUSINESS'
                  ? counts.business
                  : f.id === 'FREE'
                  ? counts.free
                  : f.id === 'CUSTOM'
                  ? counts.custom
                  : f.id === 'DEPARTMENTAL'
                  ? counts.departmental
                  : counts.unverified;
              const active = filterKey === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setFilterKey(f.id);
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    active
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {f.label} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {/* Results Table (All Matching Results on Single Page) */}
        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl max-h-[620px]">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900/90 sticky top-0 text-slate-600 dark:text-slate-300">
              <tr>
                <th className="p-2.5 w-9 border-b border-slate-200 dark:border-slate-800">
                  <input
                    type="checkbox"
                    checked={filteredRecords.length > 0 && filteredRecords.every((r) => selectedSet.has(r.email))}
                    onChange={(e) => {
                      const next = new Set(selectedSet);
                      filteredRecords.forEach((r) => {
                        if (e.target.checked) next.add(r.email);
                        else next.delete(r.email);
                      });
                      setSelectedSet(next);
                    }}
                  />
                </th>
                <th className="p-2.5 border-b border-slate-200 dark:border-slate-800">Email Address</th>
                <th className="p-2.5 border-b border-slate-200 dark:border-slate-800">Email Type</th>
                <th className="p-2.5 border-b border-slate-200 dark:border-slate-800">Domain</th>
                <th className="p-2.5 border-b border-slate-200 dark:border-slate-800">Source URL</th>
                <th className="p-2.5 border-b border-slate-200 dark:border-slate-800">Extraction Method</th>
                <th className="p-2.5 border-b border-slate-200 dark:border-slate-800">Verification Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-500 dark:text-slate-400">
                    {records.length
                      ? 'No extracted emails match your current filter.'
                      : 'Paste text or enter a public URL above and click Find Emails.'}
                  </td>
                </tr>
              ) : (
                filteredRecords.map((rec) => (
                  <tr key={rec.email} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                    <td className="p-2.5">
                      <input
                        type="checkbox"
                        checked={selectedSet.has(rec.email)}
                        onChange={(e) => {
                          const next = new Set(selectedSet);
                          if (e.target.checked) next.add(rec.email);
                          else next.delete(rec.email);
                          setSelectedSet(next);
                        }}
                      />
                    </td>
                    <td className="p-2.5 font-mono font-bold text-slate-900 dark:text-slate-100">{rec.email}</td>
                    <td className="p-2.5">
                      <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-semibold">
                        {rec.emailType}
                      </span>
                    </td>
                    <td className="p-2.5">{rec.domain}</td>
                    <td className="p-2.5 max-w-[220px] truncate" title={rec.sourceUrls.join('\n')}>
                      {rec.sourceUrl}
                    </td>
                    <td className="p-2.5">{rec.extractionMethod}</td>
                    <td className="p-2.5">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 dark:bg-slate-800">
                        <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                        {rec.verificationStatus}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}
    </div>
  );
}
