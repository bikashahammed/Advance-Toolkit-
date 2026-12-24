import React, { useEffect, useState } from 'react';
import {
  Play,
  Save,
  Download,
  Loader2,
  AlertCircle,
  Eraser,
  X,
  Sparkles,
  Mail,
  Phone,
  Globe,
  Share2,
  ExternalLink,
  Layers,
  GitBranch,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Link2,
  FileText,
  Settings2,
  Crown,
  Code2,
} from 'lucide-react';
import {
  cleanSingleUrl,
  deduplicateUrls,
  parseHtmlForResearch,
  ParsedResearchPage,
  normalizePhonesForCopy,
  CORE_SOCIAL_COLUMNS,
  EXTRA_SOCIAL_COLUMNS,
  CORE_DIRECTORY_COLUMNS,
  EXTRA_DIRECTORY_COLUMNS,
  detectSocialPlatformColumn,
  detectDirectoryPlatformColumn,
  groupSocialUrlsByColumn,
  groupWebsiteUrlsByColumn,
  isInternalNavigationLink,
  toExcelTsv,
  triggerFileDownload,
} from '../../lib/processors';
import { WebsiteAnalysisReport } from '../../lib/advancedCrawlers';
import { getEffectiveBatchSize, getEffectiveConcurrency, loadSettings } from '../../lib/storage';
import { ToolkitSettings, WorkspaceRecord } from '../../types/toolkit';
import { CopyButton } from '../CopyButton';
import { WebsiteAnalyzerDashboard } from './WebsiteAnalyzerDashboard';
import { ToolProgressBar } from './ToolProgressBar';
import {
  AiModeToolWorkspace,
  ToolExecutionColumnMode,
  ToolModeColumnsBar,
} from '../AiModePanel';
import {
  CosmicActionRow,
  CosmicEmptyState,
  CosmicModePillSwitch,
  CosmicResultsShell,
  CosmicSectionCard,
  CosmicTextareaCounter,
  CosmicToolHero,
  ThemedExcelSheet,
} from './CosmicToolPrimitives';

export interface ToolRunnerContextProps {
  toolId: string;
  settings?: ToolkitSettings;
  onOpenSettings?: () => void;
  onSaveRecords: (items: Array<Partial<WorkspaceRecord> & { title: string }>) => Promise<void>;
  onRecordRun: (summary: string, duplicatesDelta?: number) => Promise<void>;
  onNotify: (msg: string) => void;
  guardRun: <T>(fn: () => Promise<T>) => Promise<T>;
}

interface BulkInspectedPage {
  page: ParsedResearchPage;
  status: number;
  latencyMs: number;
  linkHealth?: Record<string, { status: number; reachable: boolean }>;
  error?: string;
}

interface RedirectChainItem {
  startUrl: string;
  finalUrl: string;
  totalHops: number;
  chain: Array<{ url: string; status: number; statusText: string; location: string | null; note?: string }>;
  error?: string;
}

interface DomainLookupItem {
  domain: string;
  records: Record<string, Array<{ name: string; type: number; TTL: number; data: string }>>;
  rdap: {
    ldhName?: string;
    registrar?: string;
    status?: string[];
    events?: Array<{ eventAction: string; eventDate: string }>;
    nameservers?: string[];
  } | null;
  error?: string;
}

export function LinkAndWebsiteTools({
  toolId,
  settings,
  onOpenSettings,
  onSaveRecords,
  onRecordRun,
  onNotify,
  guardRun,
}: ToolRunnerContextProps) {
  const activeSettings = settings || loadSettings();
  const [execMode, setExecMode] = useState<ToolExecutionColumnMode>('basic');
  useEffect(() => {
    setExecMode('basic');
  }, [toolId]);
  const [bulkUrlsInput, setBulkUrlsInput] = useState('');
  const [htmlMode, setHtmlMode] = useState(false);
  const [urlEntryMode, setUrlEntryMode] = useState<'bulk' | 'single'>('bulk');
  const [rawHtml, setRawHtml] = useState('');
  const [batchInput, setBatchInput] = useState('');
  const [stripAllRef, setStripAllRef] = useState(false);
  const [linkFilterType, setLinkFilterType] = useState<'all' | 'internal' | 'external'>('all');
  const [domainFilter, setDomainFilter] = useState('');
  const [loading, setLoading] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [error, setError] = useState('');

  // Results states (Bulk-capable)
  const [inspectedPages, setInspectedPages] = useState<BulkInspectedPage[]>([]);
  const [websiteAnalysisReport, setWebsiteAnalysisReport] = useState<WebsiteAnalysisReport | null>(null);
  const [dedupeLinks, setDedupeLinks] = useState(() => activeSettings.automation?.autoRemoveDuplicates !== false);
  const [cleanedUrls, setCleanedUrls] = useState<ReturnType<typeof cleanSingleUrl>[]>([]);
  const [dedupeResult, setDedupeResult] = useState<ReturnType<typeof deduplicateUrls> | null>(null);
  const [redirectResults, setRedirectResults] = useState<RedirectChainItem[]>([]);
  const [domainResults, setDomainResults] = useState<DomainLookupItem[]>([]);

  const [extractFields, setExtractFields] = useState({
    title: true,
    canonical: true,
    meta: true,
    headings: true,
    contacts: true,
    social: true,
    links: true,
  });
  const [resultFilterQuery, setResultFilterQuery] = useState('');
  const [extractorDataFilter, setExtractorDataFilter] = useState<
    'all' | 'websites-contacts' | 'emails' | 'phones' | 'social'
  >('all');
  const [linkPlatformFilter, setLinkPlatformFilter] = useState<'all' | 'social' | 'directory' | 'other'>('all');
  const [cleanerFilter, setCleanerFilter] = useState<'all' | 'valid' | 'stripped' | 'invalid'>('all');
  const [cleanerSearch, setCleanerSearch] = useState('');
  const [dedupeFilter, setDedupeFilter] = useState<'all' | 'unique' | 'duplicates'>('all');
  const [dedupeSearch, setDedupeSearch] = useState('');
  const [redirectFilter, setRedirectFilter] = useState<'all' | 'redirected' | 'direct' | 'error'>('all');
  const [redirectSearch, setRedirectSearch] = useState('');
  const [domainFilterMode, setDomainFilterMode] = useState<'all' | 'loaded' | 'error'>('all');
  const [domainSearch, setDomainSearch] = useState('');

  const normalizeInputUrl = (raw: string) => {
    const t = raw.trim();
    if (!t) return '';
    if (/^https?:\/\//i.test(t)) return t;
    return `https://${t}`;
  };

  const handleClearResults = () => {
    setError('');
    setProgressText('');
    setProgressPct(0);
    setResultFilterQuery('');
    setExtractorDataFilter('all');
    setLinkPlatformFilter('all');
    setCleanerFilter('all');
    setCleanerSearch('');
    setDedupeFilter('all');
    setDedupeSearch('');
    setRedirectFilter('all');
    setRedirectSearch('');
    setDomainFilterMode('all');
    setDomainSearch('');
    setInspectedPages([]);
    setWebsiteAnalysisReport(null);
    setCleanedUrls([]);
    setDedupeResult(null);
    setRedirectResults([]);
    setDomainResults([]);
  };

  const applySettingsUrlTransform = (rawList: string[]) => {
    let out = rawList.map(normalizeInputUrl).filter(Boolean);
    if (activeSettings.automation?.autoCleanUrls) {
      out = out.map((u) => cleanSingleUrl(u, { stripAllRef: false }).cleaned || u);
    }
    if (activeSettings.automation?.autoRemoveDuplicates) {
      out = Array.from(new Set(out));
    }
    return out;
  };

  const handleRun = async () => {
    setError('');
    setLoading(true);
    setProgressPct(8);
    setProgressText('Initializing task...');
    let progressTimer: number | null = null;
    try {
      await guardRun(async () => {
        const effectiveConcurrency = getEffectiveConcurrency(activeSettings, toolId);
        const autoSave = Boolean(activeSettings.automation?.autoSaveResults);

        if (toolId === 'website-analyzer' && !htmlMode) {
          const allLines = applySettingsUrlTransform(bulkUrlsInput.split(/[\r\n,]+/));
          const primaryTarget = allLines[0];
          if (!primaryTarget) throw new Error('Enter a public website URL on the first line to analyze.');
          const competitors = allLines.slice(1, Math.max(1, getEffectiveBatchSize(activeSettings, toolId)));
          setProgressPct(18);
          setProgressText(`Running full audit on ${primaryTarget}${competitors.length ? ` (+${competitors.length} competitor(s))` : ''}...`);
          let step = 0;
          progressTimer = window.setInterval(() => {
            step = Math.min(4, step + 1);
            const pcts = [28, 48, 68, 84, 92];
            setProgressPct(pcts[step] || 92);
          }, 900);
          const res = await fetch('/api/website-analyze', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: primaryTarget, competitors }),
          });
          const data = await res.json();
          if (progressTimer !== null) {
            window.clearInterval(progressTimer);
            progressTimer = null;
          }
          if (!res.ok || !data.ok || !data.report) {
            throw new Error(data.error || 'Website analysis failed');
          }
          setProgressPct(100);
          setInspectedPages([]);
          setWebsiteAnalysisReport(data.report);
          if (autoSave) {
            await onSaveRecords([{
              title: data.report.domain,
              url: data.report.finalUrl || primaryTarget,
              sourceUrl: primaryTarget,
              category: 'Website Research',
              tags: ['website-analyzer', `score-${data.report.overallScore}`],
              verificationStatus: 'verified',
              toolId,
            }]);
          }
          await onRecordRun(`Analyzed ${data.report.domain} (Score ${data.report.overallScore}/100)`);
          onNotify(`Website audit complete for ${data.report.domain} (Overall: ${data.report.overallScore}/100).`);
          return;
        }

        if (
          toolId === 'link-extractor' ||
          toolId === 'website-data-extractor' ||
          toolId === 'website-analyzer' ||
          toolId === 'technology-detector'
        ) {
          if (htmlMode) {
            if (!rawHtml.trim()) throw new Error('Paste HTML content to parse.');
            setProgressPct(45);
            setProgressText('Parsing HTML markup...');
            const firstUrl = normalizeInputUrl(bulkUrlsInput.split(/\r?\n/)[0] || '') || 'https://example.com';
            const parsed = parseHtmlForResearch(rawHtml, firstUrl);
            setWebsiteAnalysisReport(null);
            setInspectedPages([{ page: parsed, status: 200, latencyMs: 0 }]);
            setProgressPct(100);
            if (autoSave) {
              await onSaveRecords([{
                title: parsed.title || parsed.url,
                url: parsed.url,
                sourceUrl: parsed.url,
                category: toolId === 'link-extractor' ? 'Link Research' : 'Website Research',
                tags: [toolId, 'html-parse'],
                verificationStatus: 'verified',
                toolId,
              }]);
            }
            await onRecordRun(`Parsed HTML source for ${parsed.url}`);
            onNotify('HTML parsing completed.');
            return;
          }

          const targets = applySettingsUrlTransform(bulkUrlsInput.split(/[\r\n,]+/));
          if (!targets.length) throw new Error('Enter at least one public URL (one per line).');

          const collected: BulkInspectedPage[] = new Array(targets.length);
          let cursor = 0;
          let completed = 0;
          const worker = async () => {
            while (cursor < targets.length) {
              const i = cursor++;
              const target = targets[i];
              setProgressText(`Inspecting ${Math.min(completed + 1, targets.length)} / ${targets.length}: ${target}`);
              try {
                const res = await fetch('/api/inspect-url', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ url: target }),
                });
                const data = await res.json();
                if (!res.ok || !data.ok) {
                  collected[i] = {
                    page: parseHtmlForResearch('', target),
                    status: 0,
                    latencyMs: 0,
                    error: data.error || 'Failed to inspect URL',
                  };
                } else {
                  const parsed = parseHtmlForResearch(data.html, data.finalUrl, data.headers);
                  collected[i] = {
                    page: parsed,
                    status: data.status,
                    latencyMs: data.latencyMs || 0,
                  };
                }
              } catch (err) {
                collected[i] = {
                  page: parseHtmlForResearch('', target),
                  status: 0,
                  latencyMs: 0,
                  error: err instanceof Error ? err.message : 'Request failed',
                };
              } finally {
                completed++;
                setProgressPct(Math.round((completed / targets.length) * 100));
              }
            }
          };

          await Promise.all(
            Array.from({ length: Math.min(effectiveConcurrency, targets.length) }, () => worker())
          );

          setWebsiteAnalysisReport(null);
          setInspectedPages(collected);
          if (autoSave) {
            const toSave = collected
              .filter((e) => !e.error && e.page?.url)
              .slice(0, getEffectiveBatchSize(activeSettings, toolId))
              .map((e) => ({
                title: e.page.title || e.page.url,
                url: e.page.url,
                sourceUrl: e.page.url,
                category: toolId === 'link-extractor' ? ('Link Research' as const) : ('Website Research' as const),
                tags: [toolId],
                verificationStatus: 'verified' as const,
                toolId,
              }));
            if (toSave.length) await onSaveRecords(toSave);
          }
          await onRecordRun(`Processed ${collected.length} URL(s) with ${toolId}`);
          onNotify(`Completed batch run for ${collected.length} URL(s).`);
          return;
        }

        if (toolId === 'url-cleaner') {
          const lines = batchInput.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
          if (!lines.length) throw new Error('Enter at least one URL to clean.');
          setProgressPct(65);
          setProgressText(`Cleaning ${lines.length} URL(s)...`);
          const results = lines.map((l) => cleanSingleUrl(l, { stripAllRef }));
          setCleanedUrls(results);
          setProgressPct(100);
          if (autoSave) {
            const validCleaned = results.filter((r) => r.valid && r.cleaned).slice(0, getEffectiveBatchSize(activeSettings, toolId));
            if (validCleaned.length) {
              await onSaveRecords(validCleaned.map((r) => ({
                title: r.cleaned,
                url: r.cleaned,
                sourceUrl: r.original,
                category: 'Link Research',
                tags: ['url-cleaner'],
                verificationStatus: 'unverified',
                toolId,
              })));
            }
          }
          await onRecordRun(`Cleaned ${results.length} URL(s)`);
          onNotify(`Processed ${results.length} URL(s).`);
          return;
        }

        if (toolId === 'duplicate-url-remover') {
          const lines = batchInput.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
          if (!lines.length) throw new Error('Paste a list of URLs to deduplicate.');
          setProgressPct(65);
          setProgressText(`Deduplicating ${lines.length} URL(s)...`);
          const res = deduplicateUrls(lines);
          setDedupeResult(res);
          setProgressPct(100);
          await onRecordRun(
            `Removed ${res.duplicateCount} duplicate(s) from ${res.totalValid} valid URLs`,
            res.duplicateCount
          );
          onNotify(`Kept ${res.uniqueUrls.length} unique URL(s); removed ${res.duplicateCount} duplicate(s).`);
          return;
        }

        if (toolId === 'redirect-url-analyzer') {
          const targets = applySettingsUrlTransform(bulkUrlsInput.split(/\r?\n/));
          if (!targets.length) throw new Error('Enter one or more public URLs (one per line) to trace.');

          const out: RedirectChainItem[] = new Array(targets.length);
          let cursor = 0;
          let completed = 0;
          const worker = async () => {
            while (cursor < targets.length) {
              const i = cursor++;
              const target = targets[i];
              setProgressText(`Tracing ${Math.min(completed + 1, targets.length)} / ${targets.length}: ${target}`);
              try {
                const res = await fetch('/api/trace-redirect', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ url: target }),
                });
                const data = await res.json();
                if (!res.ok || !data.ok) {
                  out[i] = {
                    startUrl: target,
                    finalUrl: target,
                    totalHops: 0,
                    chain: [],
                    error: data.error || 'Redirect trace failed',
                  };
                } else {
                  out[i] = {
                    startUrl: data.startUrl,
                    finalUrl: data.finalUrl,
                    totalHops: data.totalHops ?? Math.max(0, data.chain.length - 1),
                    chain: data.chain,
                  };
                }
              } catch (err) {
                out[i] = {
                  startUrl: target,
                  finalUrl: target,
                  totalHops: 0,
                  chain: [],
                  error: err instanceof Error ? err.message : 'Network error',
                };
              } finally {
                completed++;
                setProgressPct(Math.round((completed / targets.length) * 100));
              }
            }
          };

          await Promise.all(
            Array.from({ length: Math.min(effectiveConcurrency, targets.length) }, () => worker())
          );

          setRedirectResults(out);
          await onRecordRun(`Traced redirects for ${out.length} URL(s)`);
          onNotify(`Completed redirect analysis for ${out.length} URL(s).`);
          return;
        }

        if (toolId === 'domain-info') {
          const rawDomains = bulkUrlsInput.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
          const domains = activeSettings.automation?.autoRemoveDuplicates ? Array.from(new Set(rawDomains)) : rawDomains;
          if (!domains.length) throw new Error('Enter one or more domain names (one per line).');

          const out: DomainLookupItem[] = new Array(domains.length);
          let cursor = 0;
          let completed = 0;
          const worker = async () => {
            while (cursor < domains.length) {
              const i = cursor++;
              const d = domains[i];
              setProgressText(`Querying DNS/RDAP ${Math.min(completed + 1, domains.length)} / ${domains.length}: ${d}`);
              try {
                const res = await fetch(`/api/dns-lookup?domain=${encodeURIComponent(d)}`);
                const data = await res.json();
                if (!res.ok || !data.ok) {
                  out[i] = { domain: d, records: {}, rdap: null, error: data.error || 'DNS lookup failed' };
                } else {
                  out[i] = { domain: data.domain, records: data.records, rdap: data.rdap };
                }
              } catch (err) {
                out[i] = {
                  domain: d,
                  records: {},
                  rdap: null,
                  error: err instanceof Error ? err.message : 'Lookup error',
                };
              } finally {
                completed++;
                setProgressPct(Math.round((completed / domains.length) * 100));
              }
            }
          };

          await Promise.all(
            Array.from({ length: Math.min(effectiveConcurrency, domains.length) }, () => worker())
          );

          setDomainResults(out);
          await onRecordRun(`Looked up DNS & RDAP for ${out.length} domain(s)`);
          onNotify(`Loaded DNS & RDAP records for ${out.length} domain(s).`);
        }
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Execution failed';
      setError(msg);
      onNotify(msg);
    } finally {
      if (progressTimer !== null) window.clearInterval(progressTimer);
      setLoading(false);
      setProgressText('');
      setProgressPct(0);
    }
  };

  // Aggregated links across all inspected pages (+ optional canonical deduplication)
  const rawExtractedLinks = inspectedPages.flatMap((entry) =>
    entry.error
      ? []
      : entry.page.links.map((l) => ({
          ...l,
          sourceUrl: entry.page.url,
        }))
  );

  const { allExtractedLinks, duplicateLinksRemovedCount } = (() => {
    if (!dedupeLinks) {
      return { allExtractedLinks: rawExtractedLinks, duplicateLinksRemovedCount: 0 };
    }
    const seenUrl = new Set<string>();
    const unique: typeof rawExtractedLinks = [];
    for (const item of rawExtractedLinks) {
      const normKey = item.url.toLowerCase().replace(/\/+$/, '');
      if (seenUrl.has(normKey)) continue;
      seenUrl.add(normKey);
      unique.push(item);
    }
    return {
      allExtractedLinks: unique,
      duplicateLinksRemovedCount: rawExtractedLinks.length - unique.length,
    };
  })();

  const linkCategoriesSummary = (() => {
    const internalLinks = allExtractedLinks.filter((l) => l.type === 'internal');
    const externalLinks = allExtractedLinks.filter((l) => l.type === 'external');
    const socialLinks = allExtractedLinks.filter((l) => Boolean(detectSocialPlatformColumn(l.url)));
    const otherLinks = allExtractedLinks.filter((l) => !detectSocialPlatformColumn(l.url));
    return { internalLinks, externalLinks, socialLinks, otherLinks };
  })();

  const filteredLinks = allExtractedLinks.filter((l) => {
    if (linkFilterType !== 'all' && l.type !== linkFilterType) return false;
    if (linkPlatformFilter === 'social' && !detectSocialPlatformColumn(l.url)) return false;
    if (linkPlatformFilter === 'directory' && !detectDirectoryPlatformColumn(l.url)) return false;
    if (
      linkPlatformFilter === 'other' &&
      (detectSocialPlatformColumn(l.url) || detectDirectoryPlatformColumn(l.url))
    ) {
      return false;
    }
    const q = domainFilter.trim().toLowerCase();
    if (
      q &&
      !l.domain.toLowerCase().includes(q) &&
      !l.url.toLowerCase().includes(q) &&
      !l.text.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  const supportsAiMode = toolId === 'website-analyzer';

  const heroMetaMap: Record<
    string,
    { category: string; title: string; description: string; gradientClass: string; iconBgClass: string; emptyVariant: 'link' | 'globe' | 'sheet' | 'bolt' }
  > = {
    'link-extractor': {
      category: 'Link Research',
      title: 'Link Extractor',
      description: 'Extract, classify, deduplicate, and export all hyperlinks from any public URL or HTML source.',
      gradientClass: 'from-[#06389b] via-[#1d4ed8] to-[#0284c7]',
      iconBgClass: 'from-[#06b6d4] via-[#2563eb] to-[#4f46e5]',
      emptyVariant: 'link',
    },
    'url-cleaner': {
      category: 'Link Research',
      title: 'URL Cleaner',
      description: 'Strip UTM, fbclid, gclid, and tracking parameters while keeping clean canonical links.',
      gradientClass: 'from-[#064e3b] via-[#0284c7] to-[#2563eb]',
      iconBgClass: 'from-[#10b981] via-[#06b6d4] to-[#2563eb]',
      emptyVariant: 'link',
    },
    'duplicate-url-remover': {
      category: 'Link Research',
      title: 'Duplicate URL Remover',
      description: 'Detects and removes duplicate URLs after canonicalization.',
      gradientClass: 'from-[#07379b] via-[#1c40e0] to-[#3b82f6]',
      iconBgClass: 'from-[#6366f1] via-[#7c3aed] to-[#a855f7]',
      emptyVariant: 'link',
    },
    'redirect-url-analyzer': {
      category: 'Link Research',
      title: 'Redirect URL Analyzer',
      description: 'Trace every HTTP redirect hop and uncover final destination URLs across bulk batches.',
      gradientClass: 'from-[#312e81] via-[#4f46e5] to-[#0ea5e9]',
      iconBgClass: 'from-[#8b5cf6] via-[#6366f1] to-[#06b6d4]',
      emptyVariant: 'bolt',
    },
    'website-data-extractor': {
      category: 'Website Research',
      title: 'Website Data Extractor',
      description: 'Pull titles, meta, headings, emails, phones, social links, and page links in one Excel sheet.',
      gradientClass: 'from-[#0c4a6e] via-[#1d4ed8] to-[#7c3aed]',
      iconBgClass: 'from-[#0ea5e9] via-[#6366f1] to-[#a855f7]',
      emptyVariant: 'globe',
    },
    'website-analyzer': {
      category: 'Website Research',
      title: 'Website Analyzer',
      description: 'Audit SEO signals, technical health, competitors, and structured site insights.',
      gradientClass: 'from-[#1e3a8a] via-[#4338ca] to-[#0891b2]',
      iconBgClass: 'from-[#38bdf8] via-[#4f46e5] to-[#c084fc]',
      emptyVariant: 'globe',
    },
    'domain-info': {
      category: 'Website Research',
      title: 'Domain Information Tool',
      description: 'Inspect live DNS records (A, MX, NS, TXT) and RDAP registrar data in bulk.',
      gradientClass: 'from-[#134e4a] via-[#0e7490] to-[#2563eb]',
      iconBgClass: 'from-[#14b8a6] via-[#06b6d4] to-[#3b82f6]',
      emptyVariant: 'globe',
    },
    'technology-detector': {
      category: 'Website Research',
      title: 'Technology Detector',
      description: 'Identify CMS, frameworks, analytics tags, and hosting stacks from live websites or HTML.',
      gradientClass: 'from-[#4c1d95] via-[#6d28d9] to-[#2563eb]',
      iconBgClass: 'from-[#a855f7] via-[#7c3aed] to-[#38bdf8]',
      emptyVariant: 'bolt',
    },
  };

  const heroMeta = heroMetaMap[toolId] || heroMetaMap['link-extractor'];
  const bulkLineCount = bulkUrlsInput.split(/[\r\n,]+/).map((s) => s.trim()).filter(Boolean).length;
  const batchLineCount = batchInput.split(/\r?\n/).map((s) => s.trim()).filter(Boolean).length;
  const hasAnyResults =
    (toolId === 'website-analyzer' && Boolean(websiteAnalysisReport)) ||
    ((toolId === 'link-extractor' ||
      toolId === 'website-data-extractor' ||
      toolId === 'website-analyzer' ||
      toolId === 'technology-detector') &&
      inspectedPages.length > 0) ||
    (toolId === 'url-cleaner' && cleanedUrls.length > 0) ||
    (toolId === 'duplicate-url-remover' && Boolean(dedupeResult)) ||
    (toolId === 'redirect-url-analyzer' && redirectResults.length > 0) ||
    (toolId === 'domain-info' && domainResults.length > 0);

  const handleClearAllInputs = () => {
    if (toolId === 'url-cleaner' || toolId === 'duplicate-url-remover') {
      setBatchInput('');
    } else {
      setBulkUrlsInput('');
      setRawHtml('');
    }
    handleClearResults();
  };

  return (
    <div className="space-y-4">
      <CosmicToolHero
        toolId={toolId}
        category={heroMeta.category}
        title={heroMeta.title}
        description={heroMeta.description}
        gradientClass={heroMeta.gradientClass}
        iconBgClass={heroMeta.iconBgClass}
      />

      {supportsAiMode && (
        <ToolModeColumnsBar
          toolId={toolId}
          mode={execMode}
          onModeChange={setExecMode}
          settings={activeSettings}
        />
      )}

      {supportsAiMode && execMode === 'ai' ? (
        <AiModeToolWorkspace
          toolId="website-analyzer"
          settings={activeSettings}
          initialQuery={bulkUrlsInput.split(/[\r\n,]+/).map((s) => s.trim()).filter(Boolean)[0] || ''}
          initialSecondary={bulkUrlsInput.split(/[\r\n,]+/).map((s) => s.trim()).filter(Boolean).slice(1).join('\n')}
          onSaveRecords={onSaveRecords}
          onRecordRun={onRecordRun}
          onNotify={onNotify}
          onOpenSettings={onOpenSettings}
          guardRun={guardRun}
        />
      ) : (
        <>
      {/* Bulk URL / HTML Input: Link Extractor, Website Data Extractor, Website Analyzer, Tech Detector */}
      {(toolId === 'link-extractor' ||
        toolId === 'website-data-extractor' ||
        toolId === 'website-analyzer' ||
        toolId === 'technology-detector') && (
        <div className="space-y-3">
          <CosmicModePillSwitch
            value={htmlMode ? 'html' : 'urls'}
            onChange={(m) => setHtmlMode(m === 'html')}
            options={[
              {
                id: 'urls',
                label: 'Bulk URLs (Unlimited)',
                icon: <Layers className="w-4 h-4" />,
              },
              {
                id: 'html',
                label: 'Paste HTML Source',
                icon: <Code2 className="w-4 h-4 text-amber-300" />,
              },
            ]}
          />

          <CosmicSectionCard
            icon={htmlMode ? <Code2 className="w-5 h-5" /> : <Link2 className="w-5 h-5" />}
            title={htmlMode ? 'Paste HTML Source Code' : 'Paste Your URLs'}
            rightSlot={
              <button
                type="button"
                onClick={() => {
                  setHtmlMode(false);
                  setBulkUrlsInput('https://example.com\nhttps://www.iana.org/domains/reserved');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold text-cyan-100 bg-[#0b1644]/90 border border-cyan-400/50 hover:border-cyan-200 hover:bg-cyan-500/20 transition-all cursor-pointer shadow-[0_0_12px_rgba(34,211,238,0.18)]"
              >
                <FileText className="w-3.5 h-3.5 text-cyan-300" />
                <span>Load Sample URLs</span>
              </button>
            }
          >
            {!htmlMode ? (
              <div className="relative">
                <textarea
                  value={bulkUrlsInput}
                  onChange={(e) => setBulkUrlsInput(e.target.value)}
                  rows={toolId === 'website-analyzer' ? 3 : 4}
                  placeholder={
                    toolId === 'website-analyzer'
                      ? 'Line 1: Primary Website URL (e.g. https://example.com)\nLines 2+: Optional Competitor URLs (one per line)'
                      : 'Enter one or more public URLs (one per line, e.g. https://example.com)'
                  }
                  className="w-full px-3.5 py-2.5 pb-8 text-xs sm:text-[13px] rounded-xl border border-cyan-400/45 bg-[#040924] text-white font-mono placeholder:text-slate-400/90 focus:outline-none focus:border-cyan-300 focus:ring-2 focus:ring-cyan-400/30"
                />
                <div className="absolute right-2.5 bottom-2.5">
                  <CosmicTextareaCounter count={bulkLineCount} unit="URLs" />
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-cyan-100/75">
                    HTML Markup Input (Optional base URL can be pasted in URL mode)
                  </span>
                  {rawHtml && (
                    <button
                      type="button"
                      onClick={() => setRawHtml('')}
                      className="inline-flex items-center gap-1 text-xs text-rose-300 hover:underline cursor-pointer"
                    >
                      <Eraser className="w-3 h-3" /> Clear HTML Box
                    </button>
                  )}
                </div>
                <textarea
                  value={rawHtml}
                  onChange={(e) => setRawHtml(e.target.value)}
                  rows={5}
                  placeholder="Paste webpage HTML source here..."
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-cyan-400/45 bg-[#040924] text-white font-mono placeholder:text-slate-400/90"
                />
              </div>
            )}

            {toolId === 'link-extractor' && (
              <div className="rounded-xl border border-fuchsia-400/30 bg-[#0b1038]/80 p-3 space-y-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-white">
                  <Settings2 className="w-4 h-4 text-cyan-300" />
                  <span>Options</span>
                </div>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-slate-100 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={dedupeLinks}
                      onChange={(e) => setDedupeLinks(e.target.checked)}
                      className="w-4 h-4 rounded accent-cyan-400"
                    />
                    <span>Remove Duplicate Links Automatically</span>
                  </label>
                  {dedupeLinks && duplicateLinksRemovedCount > 0 && (
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[11px] font-bold">
                      Removed {duplicateLinksRemovedCount} duplicate(s)
                    </span>
                  )}
                </div>
              </div>
            )}

            {toolId === 'website-data-extractor' && (
              <div className="rounded-xl border border-fuchsia-400/30 bg-[#0b1038]/80 p-3 space-y-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-white">
                  <Settings2 className="w-4 h-4 text-cyan-300" />
                  <span>Options</span>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  {(
                    [
                      ['title', 'Page Title'],
                      ['canonical', 'Canonical URL'],
                      ['meta', 'Meta Description'],
                      ['headings', 'Headings (H1–H3)'],
                      ['contacts', 'Emails & Phone Numbers'],
                      ['social', 'All Social Media Links'],
                      ['links', 'All Website Links'],
                    ] as const
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border cursor-pointer transition-colors ${
                        extractFields[key]
                          ? 'border-cyan-400/60 bg-cyan-500/18 text-cyan-100 font-semibold'
                          : 'border-slate-600/40 bg-[#070d2c] text-slate-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={extractFields[key]}
                        onChange={(e) =>
                          setExtractFields({ ...extractFields, [key]: e.target.checked })
                        }
                        className="accent-cyan-400"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </CosmicSectionCard>
        </div>
      )}

      {/* URL Cleaner & Duplicate URL Remover (Matches Attached Screenshot!) */}
      {(toolId === 'url-cleaner' || toolId === 'duplicate-url-remover') && (
        <div className="space-y-3">
          <CosmicModePillSwitch
            value={urlEntryMode}
            onChange={setUrlEntryMode}
            options={[
              {
                id: 'bulk',
                label: 'Bulk URL Mode',
                icon: <Layers className="w-4 h-4" />,
              },
              {
                id: 'single',
                label: 'Single URL Mode',
                icon: <Crown className="w-4 h-4 text-amber-400 fill-amber-400" />,
              },
            ]}
          />

          <CosmicSectionCard
            icon={<Link2 className="w-5 h-5" />}
            title="Paste Your URLs"
            rightSlot={
              <button
                type="button"
                onClick={() =>
                  setBatchInput(
                    [
                      'https://example.com/pricing/?utm_source=newsletter&utm_medium=email&id=42',
                      'https://EXAMPLE.com/pricing?id=42&fbclid=IwAR12345',
                      'https://docs.example.org/guide/?gclid=abc123&page=2',
                      'https://docs.example.org/guide?page=2',
                    ].join('\n')
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold text-cyan-100 bg-[#0b1644]/90 border border-cyan-400/50 hover:border-cyan-200 hover:bg-cyan-500/20 transition-all cursor-pointer shadow-[0_0_12px_rgba(34,211,238,0.18)]"
              >
                <FileText className="w-3.5 h-3.5 text-cyan-300" />
                <span>Load Sample URLs</span>
              </button>
            }
          >
            <div className="relative">
              {urlEntryMode === 'single' ? (
                <input
                  type="text"
                  value={batchInput}
                  onChange={(e) => setBatchInput(e.target.value)}
                  placeholder="https://example.com/page?utm_source=google&id=10"
                  className="w-full px-3.5 py-3 pr-24 text-xs sm:text-[13px] rounded-xl border border-cyan-400/45 bg-[#040924] text-white font-mono placeholder:text-slate-400/90 focus:outline-none focus:border-cyan-300 focus:ring-2 focus:ring-cyan-400/30"
                />
              ) : (
                <textarea
                  value={batchInput}
                  onChange={(e) => setBatchInput(e.target.value)}
                  rows={4}
                  placeholder="Enter multiple URLs (one per line)..."
                  className="w-full px-3.5 py-2.5 pb-8 text-xs sm:text-[13px] rounded-xl border border-cyan-400/45 bg-[#040924] text-white font-mono placeholder:text-slate-400/90 focus:outline-none focus:border-cyan-300 focus:ring-2 focus:ring-cyan-400/30"
                />
              )}
              <div className="absolute right-2.5 bottom-2.5">
                <CosmicTextareaCounter count={batchLineCount} unit="URLs" />
              </div>
            </div>

            <div className="rounded-xl border border-fuchsia-400/30 bg-[#0b1038]/80 p-3 space-y-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-white">
                <Settings2 className="w-4 h-4 text-cyan-300" />
                <span>Options</span>
              </div>
              {toolId === 'duplicate-url-remover' ? (
                <div className="space-y-2">
                  <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-100 select-none">
                    <input
                      type="checkbox"
                      checked
                      readOnly
                      className="w-4 h-4 rounded accent-cyan-400"
                    />
                    <span>Remove Duplicates (Keep First Occurrence)</span>
                  </label>
                  <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-200 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={stripAllRef}
                      onChange={(e) => setStripAllRef(e.target.checked)}
                      className="w-4 h-4 rounded accent-cyan-400"
                    />
                    <span>Normalize URLs (Remove Tracking Parameters)</span>
                  </label>
                </div>
              ) : (
                <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-100 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={stripAllRef}
                    onChange={(e) => setStripAllRef(e.target.checked)}
                    className="w-4 h-4 rounded accent-cyan-400"
                  />
                  <span>Also strip generic ref / source query parameters</span>
                </label>
              )}
            </div>
          </CosmicSectionCard>
        </div>
      )}

      {/* Bulk Redirect URL Analyzer & Bulk Domain Info */}
      {(toolId === 'redirect-url-analyzer' || toolId === 'domain-info') && (
        <CosmicSectionCard
          icon={toolId === 'redirect-url-analyzer' ? <GitBranch className="w-5 h-5" /> : <Globe className="w-5 h-5" />}
          title={
            toolId === 'domain-info'
              ? 'Paste Public Domains'
              : 'Paste URLs to Trace'
          }
          rightSlot={
            <button
              type="button"
              onClick={() =>
                setBulkUrlsInput(
                  toolId === 'domain-info'
                    ? 'github.com\nwikipedia.org\niana.org'
                    : 'http://github.com\nhttp://example.com\nhttps://bit.ly'
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold text-cyan-100 bg-[#0b1644]/90 border border-cyan-400/50 hover:border-cyan-200 hover:bg-cyan-500/20 transition-all cursor-pointer shadow-[0_0_12px_rgba(34,211,238,0.18)]"
            >
              <FileText className="w-3.5 h-3.5 text-cyan-300" />
              <span>Load Sample Batch</span>
            </button>
          }
        >
          <div className="relative">
            <textarea
              value={bulkUrlsInput}
              onChange={(e) => setBulkUrlsInput(e.target.value)}
              rows={4}
              placeholder={
                toolId === 'domain-info'
                  ? 'github.com\nexample.com'
                  : 'http://github.com\nhttps://example.com'
              }
              className="w-full px-3.5 py-2.5 pb-8 text-xs sm:text-[13px] rounded-xl border border-cyan-400/45 bg-[#040924] text-white font-mono placeholder:text-slate-400/90 focus:outline-none focus:border-cyan-300 focus:ring-2 focus:ring-cyan-400/30"
            />
            <div className="absolute right-2.5 bottom-2.5">
              <CosmicTextareaCounter
                count={bulkLineCount}
                unit={toolId === 'domain-info' ? 'Domains' : 'URLs'}
              />
            </div>
          </div>
        </CosmicSectionCard>
      )}

      {/* Primary Glowing Gradient CTA Row */}
      <CosmicActionRow
        loading={loading}
        loadingLabel={progressText || 'Processing...'}
        primaryLabel={
          toolId === 'duplicate-url-remover'
            ? 'Run Duplicate Removal'
            : toolId === 'url-cleaner'
            ? 'Run URL Cleaner'
            : toolId === 'link-extractor'
            ? 'Extract All Links'
            : toolId === 'website-data-extractor'
            ? 'Extract Website Data'
            : toolId === 'redirect-url-analyzer'
            ? 'Trace Redirect Chain'
            : toolId === 'domain-info'
            ? 'Lookup DNS & RDAP'
            : toolId === 'technology-detector'
            ? 'Detect Technologies'
            : 'Run Bulk Analysis'
        }
        onPrimary={handleRun}
        onClear={handleClearAllInputs}
        clearLabel="Clear All"
      />

      {loading && (
        <ToolProgressBar
          percent={progressPct}
          label={progressText || 'Processing...'}
          active={loading}
          tone="cyan"
        />
      )}

      {error && (
        <div className="flex items-start gap-2 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Glowing Empty State Card when no results yet */}
      {!loading && !hasAnyResults && (
        <CosmicResultsShell
          totalCount={0}
          unit={toolId === 'domain-info' ? 'Domains' : toolId === 'technology-detector' ? 'Sites' : 'URLs'}
        >
          <CosmicEmptyState
            variant={heroMeta.emptyVariant}
            title={
              toolId === 'duplicate-url-remover'
                ? 'No Duplicate Found'
                : toolId === 'url-cleaner'
                ? 'Ready to Clean URLs'
                : toolId === 'redirect-url-analyzer'
                ? 'No Redirect Trace Yet'
                : toolId === 'domain-info'
                ? 'No Domain Records Yet'
                : toolId === 'link-extractor'
                ? 'No Links Extracted Yet'
                : 'No Results Yet'
            }
            subtitle={
              toolId === 'duplicate-url-remover'
                ? 'Your URLs are unique! Paste URLs above and run removal.'
                : 'Paste your inputs above to view results in a themed Excel sheet.'
            }
          />
        </CosmicResultsShell>
      )}

      {/* Full Dashboard: Website Analyzer */}
      {toolId === 'website-analyzer' && websiteAnalysisReport && (
        <WebsiteAnalyzerDashboard
          report={websiteAnalysisReport}
          onSaveRecords={onSaveRecords}
          onNotify={onNotify}
        />
      )}

      {/* Results: Link Extractor (Extraction Results Categorized Summary + Dedupe + Copy) */}
      {toolId === 'link-extractor' && inspectedPages.length > 0 && (
        <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="p-3.5 rounded-2xl border border-indigo-200/80 dark:border-indigo-900/50 bg-slate-50 dark:bg-slate-900/60 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <strong className="text-slate-900 dark:text-white">
                Extraction Results
                {dedupeLinks && duplicateLinksRemovedCount > 0 && (
                  <span className="ml-2 font-normal text-[11px] text-emerald-600 dark:text-emerald-400">
                    ({duplicateLinksRemovedCount} duplicate(s) removed)
                  </span>
                )}
              </strong>
              <CopyButton
                label="Copy All Links"
                variant="indigo"
                getText={() =>
                  toExcelTsv(
                    ['Category', 'Link Text', 'Destination URL', 'Domain', 'Source Page'],
                    allExtractedLinks.map((l) => [
                      detectSocialPlatformColumn(l.url) ? 'Social' : l.type,
                      l.text,
                      l.url,
                      l.domain,
                      l.sourceUrl,
                    ])
                  )
                }
                onCopied={onNotify}
              />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {(
                [
                  { label: 'Total Links', list: allExtractedLinks, color: 'text-indigo-600 dark:text-indigo-400' },
                  { label: 'Internal Links', list: linkCategoriesSummary.internalLinks, color: 'text-blue-600 dark:text-blue-400' },
                  { label: 'External Links', list: linkCategoriesSummary.externalLinks, color: 'text-amber-600 dark:text-amber-400' },
                  { label: 'Social Links', list: linkCategoriesSummary.socialLinks, color: 'text-pink-600 dark:text-pink-400' },
                  { label: 'Other Links', list: linkCategoriesSummary.otherLinks, color: 'text-emerald-600 dark:text-emerald-400' },
                ] as const
              ).map((cat) => (
                <div
                  key={cat.label}
                  className="p-2.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-[11px] text-slate-500">{cat.label}</div>
                    <div className={`text-base font-bold tabular-nums ${cat.color}`}>{cat.list.length}</div>
                  </div>
                  <CopyButton
                    label="Copy"
                    className="!px-2 !py-1 !text-[11px]"
                    getText={() =>
                      cat.list.length
                        ? toExcelTsv(
                            ['Link Text', 'URL', 'Domain', 'Type', 'Source Page'],
                            cat.list.map((l) => [l.text, l.url, l.domain, l.type, l.sourceUrl])
                          )
                        : ''
                    }
                    onCopied={onNotify}
                  />
                </div>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="ext-extra-filter-bar flex items-center gap-1.5 flex-wrap">
              {(
                [
                  ['all', `All (${allExtractedLinks.length})`, 'bg-blue-600 text-white border-blue-600'],
                  ['internal', `Internal (${allExtractedLinks.filter((l) => l.type === 'internal').length})`, 'bg-sky-600 text-white border-sky-600'],
                  ['external', `External (${allExtractedLinks.filter((l) => l.type === 'external').length})`, 'bg-emerald-600 text-white border-emerald-600'],
                ] as const
              ).map(([id, lbl, activeCls]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setLinkFilterType(id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                    linkFilterType === id
                      ? activeCls
                      : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {lbl}
                </button>
              ))}
              {(
                [
                  ['all', 'All Platforms', 'bg-indigo-600 text-white border-indigo-600'],
                  ['social', 'Social', 'bg-pink-600 text-white border-pink-600'],
                  ['directory', 'Directories', 'bg-amber-600 text-white border-amber-600'],
                  ['other', 'Other Sites', 'bg-slate-700 text-white border-slate-700'],
                ] as const
              ).map(([id, lbl, activeCls]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setLinkPlatformFilter(id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                    linkPlatformFilter === id
                      ? activeCls
                      : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {lbl}
                </button>
              ))}
              <CopyButton
                label="Copy Filtered URLs"
                variant="emerald"
                getText={() => filteredLinks.map((l) => l.url).join('\n')}
                onCopied={onNotify}
              />
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={domainFilter}
                  onChange={(e) => setDomainFilter(e.target.value)}
                  placeholder="Filter by domain, URL, or text..."
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
                {(domainFilter || linkFilterType !== 'all' || linkPlatformFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setDomainFilter('');
                      setLinkFilterType('all');
                      setLinkPlatformFilter('all');
                    }}
                    aria-label="Clear link filters"
                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded text-xs border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 cursor-pointer"
                  >
                    <X className="w-3 h-3" /> Clear Filter
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <CopyButton
                label="Copy URLs"
                getText={() => filteredLinks.map((l) => l.url).join('\n')}
                onCopied={onNotify}
              />
              <CopyButton
                label="Copy for Excel"
                getText={() =>
                  toExcelTsv(
                    ['Link Text', 'Destination URL', 'Platform / Site', 'Domain', 'Type', 'Source Page'],
                    filteredLinks.map((l) => [
                      l.text,
                      l.url,
                      detectSocialPlatformColumn(l.url) || detectDirectoryPlatformColumn(l.url) || 'Website',
                      l.domain,
                      l.type,
                      l.sourceUrl,
                    ])
                  )
                }
                onCopied={onNotify}
              />
              <CopyButton
                label="Copy Columns for Excel"
                getText={() => {
                  const bySource = new Map<string, string[]>();
                  for (const l of filteredLinks) {
                    if (!/^https?:/i.test(l.url)) continue;
                    const arr = bySource.get(l.sourceUrl) || [];
                    arr.push(l.url);
                    bySource.set(l.sourceUrl, arr);
                  }
                  const entries = Array.from(bySource.entries()).map(([src, urls]) => ({
                    src,
                    social: groupSocialUrlsByColumn(urls),
                    web: groupWebsiteUrlsByColumn(urls, true),
                  }));
                  const extraSoc = EXTRA_SOCIAL_COLUMNS.filter((col) =>
                    entries.some((e) => (e.social[col] || []).length > 0)
                  );
                  const extraDir = EXTRA_DIRECTORY_COLUMNS.filter((col) =>
                    entries.some((e) => (e.web.directories[col] || []).length > 0)
                  );
                  const headers = [
                    'Source Website',
                    ...CORE_SOCIAL_COLUMNS,
                    ...extraSoc,
                    ...CORE_DIRECTORY_COLUMNS,
                    ...extraDir,
                    'Other Website Links',
                  ];
                  const rows = entries.map((e) => [
                    e.src,
                    ...CORE_SOCIAL_COLUMNS.map((c) => (e.social[c] || []).join(' | ')),
                    ...extraSoc.map((c) => (e.social[c] || []).join(' | ')),
                    ...CORE_DIRECTORY_COLUMNS.map((c) => (e.web.directories[c] || []).join(' | ')),
                    ...extraDir.map((c) => (e.web.directories[c] || []).join(' | ')),
                    e.web.otherLinks.join(' | '),
                  ]);
                  return toExcelTsv(headers, rows);
                }}
                onCopied={onNotify}
              />
              <button
                type="button"
                onClick={() => {
                  const csv = [
                    'Text,URL,Type,Domain,SourcePage',
                    ...filteredLinks.map(
                      (l) =>
                        `"${l.text.replace(/"/g, '""')}","${l.url}","${l.type}","${l.domain}","${l.sourceUrl}"`
                    ),
                  ].join('\n');
                  triggerFileDownload('extracted-links.csv', csv, 'text/csv');
                }}
                className="ext-extra-export-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerFileDownload(
                    'extracted-links.txt',
                    filteredLinks.map((l) => l.url).join('\n'),
                    'text/plain'
                  )
                }
                className="ext-extra-export-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                TXT
              </button>
              <button
                type="button"
                onClick={() =>
                  onSaveRecords(
                    filteredLinks.map((l) => ({
                      title: l.text,
                      url: l.url,
                      sourceUrl: l.sourceUrl,
                      category: 'Link Research',
                      tags: [l.type],
                      verificationStatus: 'extracted',
                      toolId: 'link-extractor',
                    }))
                  )
                }
                className="ext-extra-save-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" /> Save {filteredLinks.length}
              </button>
            </div>
          </div>

          <CosmicResultsShell totalCount={filteredLinks.length} unit="Links" title="Extracted Links Sheet">
            <ThemedExcelSheet
              sheetName="Extracted Links"
              columns={[
                { key: 'text', label: 'Link Text', width: '160px' },
                { key: 'url', label: 'Destination URL', mono: true, isUrl: true },
                { key: 'platform', label: 'Platform / Site', width: '120px' },
                { key: 'domain', label: 'Domain', mono: true, width: '140px' },
                {
                  key: 'type',
                  label: 'Type',
                  align: 'center',
                  width: '90px',
                  badgeTone: (v) => (v === 'internal' ? 'cyan' : 'emerald'),
                },
                { key: 'sourceUrl', label: 'Source Page', mono: true, isUrl: true },
              ]}
              rows={filteredLinks.map((l) => ({
                text: l.text || '(No text)',
                url: l.url,
                platform: detectSocialPlatformColumn(l.url) || detectDirectoryPlatformColumn(l.url) || 'Website',
                domain: l.domain,
                type: l.type,
                sourceUrl: l.sourceUrl,
              }))}
              emptyText="No accessible hyperlinks matched the selected filter."
              onNotify={onNotify}
            />
          </CosmicResultsShell>
        </div>
      )}

      {/* Results: Website Data Extractor / Website Analyzer / Technology Detector (Bulk + Filtered Copy + Excel TSV) */}
      {(toolId === 'website-data-extractor' ||
        toolId === 'website-analyzer' ||
        toolId === 'technology-detector') &&
        inspectedPages.length > 0 && (() => {
          const fq = resultFilterQuery.trim().toLowerCase();
          const ignoreInternalNav = extractorDataFilter === 'websites-contacts';

          const showField = (key: keyof typeof extractFields) => {
            if (toolId !== 'website-data-extractor') return true;
            if (!extractFields[key]) return false;
            if (extractorDataFilter === 'all') return true;
            if (extractorDataFilter === 'websites-contacts') {
              return key === 'contacts' || key === 'links';
            }
            if (extractorDataFilter === 'emails' || extractorDataFilter === 'phones') {
              return key === 'contacts';
            }
            if (extractorDataFilter === 'social') return key === 'social';
            return true;
          };

          const showEmails = showField('contacts') && extractorDataFilter !== 'phones';
          const showPhones = showField('contacts') && extractorDataFilter !== 'emails';
          const showSocial = showField('social') && extractorDataFilter !== 'websites-contacts';
          const showWebLinks = showField('links');
          const showCanonical = showField('canonical') && extractorDataFilter === 'all';
          const showMeta = showField('meta') && extractorDataFilter === 'all';
          const showHeadings = showField('headings') && extractorDataFilter === 'all';
          const showTitle = toolId !== 'website-data-extractor' || extractFields.title;

          let ignoredNavCount = 0;

          const dedupeLinksByUrl = (list: typeof inspectedPages[number]['page']['links']) => {
            const byUrl = new Map<string, typeof list[number]>();
            for (const item of list) {
              const norm = item.url.toLowerCase().replace(/\/+$/, '');
              const prev = byUrl.get(norm);
              if (!prev || (prev.text === '(no anchor text)' && item.text !== '(no anchor text)')) {
                byUrl.set(norm, item);
              }
            }
            return Array.from(byUrl.values());
          };

          const filteredPages = inspectedPages
            .map((entry) => {
              const allHttpLinks = dedupeLinksByUrl(
                entry.page.links.filter((l) => /^https?:/i.test(l.url))
              );
              const rawWebLinks = ignoreInternalNav
                ? allHttpLinks.filter((l) => {
                    const isNav = isInternalNavigationLink(l, entry.page.domain);
                    const isSoc = Boolean(detectSocialPlatformColumn(l.url));
                    if (isNav) ignoredNavCount++;
                    return !isNav && !isSoc;
                  })
                : allHttpLinks;

              const titleMatches =
                !fq ||
                entry.page.url.toLowerCase().includes(fq) ||
                entry.page.title.toLowerCase().includes(fq) ||
                (showMeta && entry.page.metaDescription.toLowerCase().includes(fq));

              const rawMatchedEmails = showEmails
                ? entry.page.publicContacts.emails.filter((e) => !fq || e.toLowerCase().includes(fq))
                : [];
              const rawMatchedPhones = showPhones
                ? entry.page.publicContacts.phones.filter((p) => !fq || p.toLowerCase().includes(fq))
                : [];
              const rawMatchedSocial = showSocial
                ? entry.page.publicContacts.socialLinks.filter((s) => !fq || s.toLowerCase().includes(fq))
                : [];
              const rawMatchedWebLinks = showWebLinks
                ? rawWebLinks.filter(
                    (l) => !fq || l.url.toLowerCase().includes(fq) || l.text.toLowerCase().includes(fq)
                  )
                : [];
              const rawMatchedHeadings = showHeadings
                ? entry.page.headings.filter((h) => !fq || h.text.toLowerCase().includes(fq))
                : [];
              const rawMatchedTech =
                toolId === 'technology-detector'
                  ? entry.page.techIndicators.filter(
                      (t) =>
                        !fq ||
                        t.name.toLowerCase().includes(fq) ||
                        t.category.toLowerCase().includes(fq) ||
                        t.evidence.toLowerCase().includes(fq)
                    )
                  : entry.page.techIndicators;

              const anyItemMatched =
                rawMatchedEmails.length > 0 ||
                rawMatchedPhones.length > 0 ||
                rawMatchedSocial.length > 0 ||
                rawMatchedWebLinks.length > 0 ||
                rawMatchedHeadings.length > 0 ||
                (toolId === 'technology-detector' && rawMatchedTech.length > 0);

              if (fq && !titleMatches && !anyItemMatched) {
                return null;
              }

              if (fq && extractorDataFilter !== 'all' && !anyItemMatched) {
                return null;
              }

              // If user searched by page title/URL (e.g. "Example Domain") and zero sub-items matched fq, keep enabled sub-items of that matched page
              const fallbackToAllOnHeaderMatch = Boolean(fq && titleMatches && !anyItemMatched && extractorDataFilter === 'all');

              return {
                entry,
                matchedEmails: fallbackToAllOnHeaderMatch
                  ? showEmails
                    ? entry.page.publicContacts.emails
                    : []
                  : rawMatchedEmails,
                matchedPhones: fallbackToAllOnHeaderMatch
                  ? showPhones
                    ? entry.page.publicContacts.phones
                    : []
                  : rawMatchedPhones,
                matchedSocial: fallbackToAllOnHeaderMatch
                  ? showSocial
                    ? entry.page.publicContacts.socialLinks
                    : []
                  : rawMatchedSocial,
                matchedWebLinks: fallbackToAllOnHeaderMatch
                  ? showWebLinks
                    ? rawWebLinks
                    : []
                  : rawMatchedWebLinks,
                matchedHeadings: fallbackToAllOnHeaderMatch
                  ? showHeadings
                    ? entry.page.headings
                    : []
                  : rawMatchedHeadings,
                matchedTech:
                  toolId === 'technology-detector' && fallbackToAllOnHeaderMatch
                    ? entry.page.techIndicators
                    : rawMatchedTech,
              };
            })
            .filter((item): item is NonNullable<typeof item> => item !== null);

          const buildFullTextReport = () =>
            filteredPages
              .map(({ entry, matchedEmails, matchedPhones, matchedSocial, matchedWebLinks, matchedHeadings, matchedTech }) => {
                if (entry.error) return `URL: ${entry.page.url}\nERROR: ${entry.error}`;
                if (toolId === 'technology-detector') {
                  return [
                    `URL: ${entry.page.url}`,
                    `Title: ${entry.page.title}`,
                    `Technologies: ${matchedTech.map((t) => `${t.name} (${t.category})`).join(', ') || 'None'}`,
                  ].join('\n');
                }
                const cleanPhones = normalizePhonesForCopy(matchedPhones);
                const socialCols = groupSocialUrlsByColumn(matchedSocial);
                const { directories, otherLinks } = groupWebsiteUrlsByColumn(
                  matchedWebLinks.map((l) => l.url),
                  showSocial
                );
                const lines: string[] = [`URL: ${entry.page.url}`];
                if (showTitle) lines.push(`Title: ${entry.page.title || '(none)'}`);
                if (showCanonical) lines.push(`Canonical: ${entry.page.canonicalUrl || '(none)'}`);
                if (showMeta) lines.push(`Meta Description: ${entry.page.metaDescription || '(none)'}`);
                if (showHeadings) {
                  lines.push(
                    `Headings (${matchedHeadings.length}): ${
                      matchedHeadings.map((h) => `${h.tag.toUpperCase()}: ${h.text}`).join(' | ') || 'None'
                    }`
                  );
                }
                if (showEmails) {
                  lines.push(`Emails (${matchedEmails.length}): ${matchedEmails.join(', ') || 'None'}`);
                }
                if (showPhones) {
                  lines.push(`Phone Numbers (${cleanPhones.length}): ${cleanPhones.join(' | ') || 'None'}`);
                }
                if (showSocial) {
                  lines.push(`Social Media Links (${matchedSocial.length}):`);
                  const orderedSoc = [...CORE_SOCIAL_COLUMNS, ...EXTRA_SOCIAL_COLUMNS].filter(
                    (c) => (socialCols[c] || []).length > 0
                  );
                  if (orderedSoc.length) {
                    orderedSoc.forEach((c) => {
                      lines.push(`  ${c}:`);
                      socialCols[c].forEach((u) => lines.push(`    ${u}`));
                    });
                  } else {
                    lines.push('  None');
                  }
                }
                if (showWebLinks) {
                  lines.push(`Directory & Website Links (${matchedWebLinks.length}):`);
                  const orderedDir = [...CORE_DIRECTORY_COLUMNS, ...EXTRA_DIRECTORY_COLUMNS].filter(
                    (c) => (directories[c] || []).length > 0
                  );
                  orderedDir.forEach((c) => {
                    lines.push(`  ${c}:`);
                    directories[c].forEach((u) => lines.push(`    ${u}`));
                  });
                  if (otherLinks.length) {
                    lines.push('  Other Website Links:');
                    otherLinks.forEach((u) => lines.push(`    ${u}`));
                  }
                  if (!orderedDir.length && !otherLinks.length) {
                    lines.push('  None');
                  }
                }
                return lines.join('\n');
              })
              .join('\n\n========================================\n\n');

          const buildPagesExcelTsv = () => {
            if (toolId === 'technology-detector') {
              return toExcelTsv(
                ['URL', 'Title', 'Technologies'],
                filteredPages.map(({ entry, matchedTech }) => [
                  entry.page.url,
                  entry.error ? `Error: ${entry.error}` : entry.page.title,
                  matchedTech.map((t) => `${t.name} (${t.category})`).join('; '),
                ])
              );
            }

            const prepared = filteredPages.map((fp) => {
              const cleanPhones = normalizePhonesForCopy(fp.matchedPhones);
              const socialMap = showSocial ? groupSocialUrlsByColumn(fp.matchedSocial) : {};
              const webMap = showWebLinks
                ? groupWebsiteUrlsByColumn(
                    fp.matchedWebLinks.map((l) => l.url),
                    showSocial
                  )
                : { directories: {}, otherLinks: [] };
              return { ...fp, cleanPhones, socialMap, webMap };
            });

            const activeExtraSocial = showSocial
              ? EXTRA_SOCIAL_COLUMNS.filter((col) => prepared.some((p) => (p.socialMap[col] || []).length > 0))
              : [];
            const socialHeaders = showSocial ? [...CORE_SOCIAL_COLUMNS, ...activeExtraSocial] : [];

            const activeExtraDirs = showWebLinks
              ? EXTRA_DIRECTORY_COLUMNS.filter((col) =>
                  prepared.some((p) => (p.webMap.directories[col] || []).length > 0)
                )
              : [];
            const dirHeaders = showWebLinks ? [...CORE_DIRECTORY_COLUMNS, ...activeExtraDirs] : [];

            const includeMetaCols = extractorDataFilter === 'all';
            const headers: string[] = ['Website URL'];
            if (showTitle && includeMetaCols) headers.push('Page Title');
            if (showEmails) headers.push('Emails');
            if (showPhones) headers.push('Phone Numbers');
            if (showSocial) headers.push(...socialHeaders);
            if (showWebLinks) headers.push(...dirHeaders, 'Other Website Links');
            if (showCanonical && includeMetaCols) headers.push('Canonical URL');
            if (showMeta && includeMetaCols) headers.push('Meta Description');
            if (showHeadings && includeMetaCols) headers.push('Headings');

            const rows: Array<Array<unknown>> = prepared.flatMap((p) => {
              const { entry, matchedEmails, cleanPhones, socialMap, webMap, matchedHeadings } = p;
              const maxRows = Math.max(
                1,
                showEmails ? matchedEmails.length : 0,
                showPhones ? cleanPhones.length : 0,
                ...(showSocial ? socialHeaders.map((col) => (socialMap[col] || []).length) : [0]),
                ...(showWebLinks
                  ? [...dirHeaders.map((col) => (webMap.directories[col] || []).length), webMap.otherLinks.length]
                  : [0]),
                showHeadings && includeMetaCols ? matchedHeadings.length : 0
              );

              const pageRows: Array<Array<unknown>> = [];
              for (let rIdx = 0; rIdx < maxRows; rIdx++) {
                const row: Array<unknown> = [rIdx === 0 ? entry.page.url : ''];
                if (showTitle && includeMetaCols) {
                  row.push(rIdx === 0 ? (entry.error ? `Error: ${entry.error}` : entry.page.title) : '');
                }
                if (showEmails) row.push(matchedEmails[rIdx] || '');
                if (showPhones) row.push(cleanPhones[rIdx] || '');
                if (showSocial) {
                  socialHeaders.forEach((col) => row.push((socialMap[col] || [])[rIdx] || ''));
                }
                if (showWebLinks) {
                  dirHeaders.forEach((col) => row.push((webMap.directories[col] || [])[rIdx] || ''));
                  row.push(webMap.otherLinks[rIdx] || '');
                }
                if (showCanonical && includeMetaCols) row.push(rIdx === 0 ? entry.page.canonicalUrl : '');
                if (showMeta && includeMetaCols) row.push(rIdx === 0 ? entry.page.metaDescription : '');
                if (showHeadings && includeMetaCols) {
                  const h = matchedHeadings[rIdx];
                  row.push(h ? `${h.tag}: ${h.text}` : '');
                }
                pageRows.push(row);
              }
              return pageRows;
            });
            return toExcelTsv(headers, rows);
          };

          const totalEmailsCount = filteredPages.reduce((sum, p) => sum + p.matchedEmails.length, 0);
          const totalPhonesCount = filteredPages.reduce(
            (sum, p) => sum + normalizePhonesForCopy(p.matchedPhones).length,
            0
          );
          const totalLinksCount = filteredPages.reduce((sum, p) => sum + p.matchedWebLinks.length, 0);
          const totalSocialCount = filteredPages.reduce((sum, p) => sum + p.matchedSocial.length, 0);

          const extractorFilterButtons = [
            {
              id: 'all',
              label: 'All Data',
              activeCls: 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white border-transparent shadow-sm',
              idleCls: 'border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 bg-indigo-50/70 dark:bg-indigo-950/30',
            },
            {
              id: 'websites-contacts',
              label: 'Websites + Phone + Email (No Home/About)',
              icon: Sparkles,
              activeCls: 'bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-600 text-white border-transparent shadow-sm',
              idleCls: 'border-teal-300 dark:border-teal-700 text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/40',
            },
            {
              id: 'emails',
              label: 'Emails Only',
              activeCls: 'bg-gradient-to-r from-cyan-500 to-sky-600 text-white border-transparent shadow-sm',
              idleCls: 'border-cyan-200 dark:border-cyan-800 text-cyan-700 dark:text-cyan-300 bg-cyan-50/70 dark:bg-cyan-950/30',
            },
            {
              id: 'phones',
              label: 'Phones Only',
              activeCls: 'bg-gradient-to-r from-green-500 to-emerald-600 text-white border-transparent shadow-sm',
              idleCls: 'border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30',
            },
            {
              id: 'social',
              label: 'Social Links',
              activeCls: 'bg-gradient-to-r from-pink-500 to-rose-600 text-white border-transparent shadow-sm',
              idleCls: 'border-pink-200 dark:border-pink-800 text-pink-700 dark:text-pink-300 bg-pink-50/70 dark:bg-pink-950/30',
            },
          ] as const;

          return (
            <div className="space-y-3.5 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs">
              {/* Advanced KPI Summary Bar */}
              {toolId === 'website-data-extractor' && (
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  <div className="p-3 rounded-xl border border-indigo-200/80 dark:border-indigo-900/50 bg-indigo-50/60 dark:bg-indigo-950/30">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                      <Layers className="w-3.5 h-3.5" /> Pages Filtered
                    </div>
                    <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                      {filteredPages.length}
                      <span className="text-[11px] font-normal text-slate-500"> / {inspectedPages.length}</span>
                    </div>
                  </div>
                  <div className="p-3 rounded-xl border border-cyan-200/80 dark:border-cyan-900/50 bg-cyan-50/60 dark:bg-cyan-950/30">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-cyan-700 dark:text-cyan-300">
                      <Mail className="w-3.5 h-3.5" /> Emails
                    </div>
                    <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                      {totalEmailsCount}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/60 dark:bg-emerald-950/30">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                      <Phone className="w-3.5 h-3.5" /> Phone Numbers
                    </div>
                    <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                      {totalPhonesCount}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/30">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                      <Globe className="w-3.5 h-3.5" /> Website Links
                    </div>
                    <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                      {totalLinksCount}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl border border-pink-200/80 dark:border-pink-900/50 bg-pink-50/60 dark:bg-pink-950/30">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-pink-700 dark:text-pink-300">
                      <Share2 className="w-3.5 h-3.5" /> Social Links
                    </div>
                    <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                      {totalSocialCount}
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                    Inspected {inspectedPages.length} page(s)
                    {(fq || extractorDataFilter !== 'all') ? ` · Filtered: ${filteredPages.length} page(s)` : ''}
                  </span>
                  {ignoreInternalNav && ignoredNavCount > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-teal-500/15 text-teal-700 dark:text-teal-300 font-semibold text-[11px]">
                      Ignored {ignoredNavCount} internal Home/About/Nav link(s)
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <CopyButton
                    label="Copy for Excel"
                    variant="emerald"
                    getText={buildPagesExcelTsv}
                    onCopied={onNotify}
                  />
                  <CopyButton
                    label="Copy Filtered Data"
                    variant="indigo"
                    getText={buildFullTextReport}
                    onCopied={onNotify}
                  />
                  {toolId === 'technology-detector' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const csvRows = [
                            'URL,Technology,Category,Confidence,Evidence',
                            ...filteredPages.flatMap(({ entry, matchedTech }) =>
                              matchedTech.map(
                                (t) =>
                                  `"${entry.page.url}","${t.name}","${t.category}","${t.confidence}","${t.evidence.replace(/"/g, '""')}"`
                              )
                            ),
                          ].join('\n');
                          triggerFileDownload('detected-technologies.csv', csvRows, 'text/csv');
                        }}
                        className="ext-extra-export-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" /> CSV
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          triggerFileDownload('detected-technologies.txt', buildFullTextReport(), 'text/plain')
                        }
                        className="ext-extra-export-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer"
                      >
                        TXT
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onSaveRecords(
                        filteredPages
                          .filter(({ entry }) => !entry.error)
                          .map(({ entry, matchedEmails, matchedPhones, matchedSocial, matchedWebLinks, matchedHeadings, matchedTech }) => ({
                            title: entry.page.title || entry.page.domain || entry.page.url,
                            url: entry.page.url,
                            sourceUrl: entry.page.url,
                            category: 'Website Research',
                            tags: matchedTech.map((t) => t.name),
                            verificationStatus: 'verified',
                            toolId,
                            details: {
                              ...(showCanonical ? { canonicalUrl: entry.page.canonicalUrl } : {}),
                              ...(showMeta ? { metaDescription: entry.page.metaDescription } : {}),
                              ...(showHeadings ? { headingsCount: matchedHeadings.length } : {}),
                              ...(showEmails ? { emails: matchedEmails } : {}),
                              ...(showPhones ? { phones: matchedPhones } : {}),
                              ...(showSocial ? { socialLinks: matchedSocial } : {}),
                              ...(showWebLinks ? { linksCount: matchedWebLinks.length } : {}),
                              ...(toolId === 'technology-detector' ? { techIndicators: matchedTech } : {}),
                            },
                          }))
                      )
                    }
                    className="ext-extra-save-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold text-white bg-gradient-to-r from-green-600 to-emerald-600 hover:opacity-95 shadow-xs cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" /> Save Filtered to Workspace
                  </button>
                </div>
              </div>

              {/* Colorful Quick Filter Buttons + Bulk Results Filter Search */}
              {toolId === 'website-data-extractor' && (
                <div className="ext-extra-filter-bar flex flex-wrap gap-1.5">
                  {extractorFilterButtons.map((btn) => {
                    const isActive = extractorDataFilter === btn.id;
                    const Icon = 'icon' in btn ? btn.icon : null;
                    return (
                      <button
                        key={btn.id}
                        type="button"
                        onClick={() => setExtractorDataFilter(btn.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                          isActive ? btn.activeCls : btn.idleCls
                        }`}
                      >
                        {Icon && <Icon className="w-3.5 h-3.5" />}
                        {btn.label}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="ext-extra-filter-bar flex items-center gap-2 flex-wrap">
                <input
                  type="text"
                  value={resultFilterQuery}
                  onChange={(e) => setResultFilterQuery(e.target.value)}
                  placeholder="Search inside bulk results (email, phone, social link, website URL, title)..."
                  className="flex-1 min-w-[200px] px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                {(resultFilterQuery || extractorDataFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setResultFilterQuery('');
                      setExtractorDataFilter('all');
                    }}
                    aria-label="Clear result filters"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-500/10 text-rose-700 dark:text-rose-300 font-semibold cursor-pointer"
                  >
                    <X className="w-3 h-3" /> Clear Filter
                  </button>
                )}
              </div>

              <div className="space-y-3 max-h-[28rem] overflow-y-auto pr-1">
                {filteredPages.length === 0 ? (
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 text-center text-slate-500">
                    No results matched your active filter. Clear or adjust the filter above.
                  </div>
                ) : (
                  filteredPages.map(
                    (
                      {
                        entry,
                        matchedEmails,
                        matchedPhones,
                        matchedSocial,
                        matchedWebLinks,
                        matchedHeadings,
                        matchedTech,
                      },
                      idx
                    ) => (
                      <div
                        key={`${entry.page.url}-${idx}`}
                        className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="min-w-0">
                            {showTitle && (
                              <strong className="text-sm block truncate">
                                {entry.page.title || entry.page.domain || entry.page.url}
                              </strong>
                            )}
                            <div className="font-mono text-[11px] text-blue-600 dark:text-blue-400 truncate">
                              {entry.page.url}
                            </div>
                          </div>
                          <span className="font-mono tabular-nums text-slate-500 shrink-0">
                            {entry.error
                              ? `Error: ${entry.error}`
                              : `HTTP ${entry.status} · ${entry.latencyMs} ms · ${matchedWebLinks.length} links`}
                          </span>
                        </div>

                        {!entry.error && toolId !== 'technology-detector' && (
                          <div className="space-y-2.5 text-slate-600 dark:text-slate-300">
                            {(showCanonical || showMeta || showHeadings) && (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                {showCanonical && (
                                  <div className="truncate">
                                    <span className="text-slate-400">Canonical: </span>
                                    <span className="font-mono">{entry.page.canonicalUrl || '(none)'}</span>
                                  </div>
                                )}
                                {showMeta && (
                                  <div className="truncate">
                                    <span className="text-slate-400">Meta: </span>
                                    {entry.page.metaDescription || '(none)'}
                                  </div>
                                )}
                                {showHeadings && (
                                  <div className="md:col-span-2">
                                    <span className="text-slate-400">Headings ({matchedHeadings.length}): </span>
                                    {matchedHeadings
                                      .slice(0, 6)
                                      .map((h) => `${h.tag.toUpperCase()}: ${h.text}`)
                                      .join(' | ') || 'None'}
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Filtered Emails & Phone Numbers */}
                            {(showEmails || showPhones) && (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                                {showEmails && (
                                  <div className="p-2.5 rounded-xl bg-white dark:bg-[#111827] border border-cyan-200/70 dark:border-cyan-900/40 space-y-1.5">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-semibold text-cyan-700 dark:text-cyan-300 flex items-center gap-1.5">
                                        <Mail className="w-3.5 h-3.5" /> Emails ({matchedEmails.length})
                                      </span>
                                      {matchedEmails.length > 0 && (
                                        <CopyButton
                                          label="Copy"
                                          variant="cyan"
                                          getText={() => matchedEmails.join('\n')}
                                          onCopied={onNotify}
                                        />
                                      )}
                                    </div>
                                    <div className="font-mono text-[11px] max-h-24 overflow-y-auto space-y-0.5 break-all">
                                      {matchedEmails.length ? (
                                        matchedEmails.map((em) => <div key={em}>{em}</div>)
                                      ) : (
                                        <span className="text-slate-400">No emails matched</span>
                                      )}
                                    </div>
                                  </div>
                                )}

                                {showPhones && (
                                  <div className="p-2.5 rounded-xl bg-white dark:bg-[#111827] border border-emerald-200/70 dark:border-emerald-900/40 space-y-1.5">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                                        <Phone className="w-3.5 h-3.5" /> Phone Numbers ({matchedPhones.length})
                                      </span>
                                      {matchedPhones.length > 0 && (
                                        <CopyButton
                                          label="Copy"
                                          variant="emerald"
                                          getText={() => normalizePhonesForCopy(matchedPhones).join('\n')}
                                          onCopied={onNotify}
                                        />
                                      )}
                                    </div>
                                    <div className="font-mono text-[11px] max-h-24 overflow-y-auto space-y-0.5 break-all">
                                      {matchedPhones.length ? (
                                        matchedPhones.map((ph) => <div key={ph}>{ph}</div>)
                                      ) : (
                                        <span className="text-slate-400">No phone numbers matched</span>
                                      )}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Filtered Social Media Account Links */}
                            {showSocial && (
                              <div className="p-2.5 rounded-xl bg-white dark:bg-[#111827] border border-pink-200/70 dark:border-pink-900/40 space-y-1.5">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <span className="font-semibold text-pink-700 dark:text-pink-300 flex items-center gap-1.5">
                                    <Share2 className="w-3.5 h-3.5" /> Social Media Account Links ({matchedSocial.length})
                                  </span>
                                  {matchedSocial.length > 0 && (
                                    <CopyButton
                                      label="Copy"
                                      variant="rose"
                                      getText={() => matchedSocial.join('\n')}
                                      onCopied={onNotify}
                                    />
                                  )}
                                </div>
                                <div className="font-mono text-[11px] max-h-36 overflow-y-auto space-y-1 break-all">
                                  {matchedSocial.length ? (
                                    matchedSocial.map((soc) => (
                                      <div key={soc}>
                                        <a
                                          href={soc}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline"
                                        >
                                          {soc}
                                          <ExternalLink className="w-3 h-3 shrink-0" />
                                        </a>
                                      </div>
                                    ))
                                  ) : (
                                    <span className="text-slate-400">No social media account links matched</span>
                                  )}
                                </div>
                              </div>
                            )}

                            {/* Filtered Website Links */}
                            {showWebLinks && (
                              <div className="p-2.5 rounded-xl bg-white dark:bg-[#111827] border border-amber-200/70 dark:border-amber-900/40 space-y-1.5">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <span className="font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                                    <Globe className="w-3.5 h-3.5" />{' '}
                                    {ignoreInternalNav
                                      ? `External Website Links — Home/About Ignored (${matchedWebLinks.length})`
                                      : `All Website Links (${matchedWebLinks.length})`}
                                  </span>
                                  {matchedWebLinks.length > 0 && (
                                    <CopyButton
                                      label="Copy"
                                      variant="amber"
                                      getText={() => matchedWebLinks.map((l) => l.url).join('\n')}
                                      onCopied={onNotify}
                                    />
                                  )}
                                </div>
                                <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                                  {matchedWebLinks.length ? (
                                    matchedWebLinks.map((l, lIdx) => (
                                      <div key={`${l.url}-${lIdx}`} className="py-1.5 flex items-center justify-between gap-2 text-[11px]">
                                        <span className="truncate max-w-[160px] text-slate-500">{l.text}</span>
                                        <a
                                          href={l.url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="font-mono text-blue-600 dark:text-blue-400 hover:underline truncate flex-1 inline-flex items-center gap-1"
                                        >
                                          <span className="truncate">{l.url}</span>
                                          <ExternalLink className="w-3 h-3 shrink-0" />
                                        </a>
                                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 shrink-0">
                                          {l.type}
                                        </span>
                                      </div>
                                    ))
                                  ) : (
                                    <span className="text-slate-400">No website links matched</span>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {!entry.error && toolId === 'website-analyzer' && entry.linkHealth && (
                          <div className="pt-1 border-t border-slate-200 dark:border-slate-800 space-y-1">
                            <div className="font-semibold text-slate-500">
                              Sample Link Health ({Object.values(entry.linkHealth).filter((v) => !v.reachable).length} broken/inaccessible)
                            </div>
                            {Object.entries(entry.linkHealth).map(([u, info]) => (
                              <div key={u} className="flex justify-between gap-2 font-mono text-[11px]">
                                <span className="truncate">{u}</span>
                                <span className={info.reachable ? 'text-emerald-600' : 'text-rose-600'}>
                                  {info.status || 'ERR'}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        {!entry.error && toolId === 'technology-detector' && (() => {
                          const byCat = new Map<string, typeof matchedTech>();
                          for (const t of matchedTech) {
                            const arr = byCat.get(t.category) || [];
                            arr.push(t);
                            byCat.set(t.category, arr);
                          }
                          return (
                            <div className="space-y-2.5">
                              {matchedTech.length === 0 ? (
                                <div className="text-slate-400">No verifiable technology signatures matched.</div>
                              ) : (
                                Array.from(byCat.entries()).map(([catName, items]) => (
                                  <div
                                    key={catName}
                                    className="p-2.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-1.5"
                                  >
                                    <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                                      {catName} ({items.length})
                                    </div>
                                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                                      {items.map((t) => (
                                        <div key={t.name} className="py-1.5 flex items-center justify-between gap-2 flex-wrap">
                                          <div className="flex items-center gap-2">
                                            <strong className="text-slate-900 dark:text-white">{t.name}</strong>
                                            <span
                                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                                t.confidence === 'High'
                                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                                  : t.confidence === 'Medium'
                                                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                                  : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                              }`}
                                            >
                                              {t.confidence}
                                            </span>
                                          </div>
                                          <span className="font-mono text-[11px] text-slate-500 truncate max-w-[300px]">
                                            {t.evidence}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                ))
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    )
                  )
                )}
              </div>
            </div>
          );
        })()}

      {/* Results: URL Cleaner (with Filter) */}
      {toolId === 'url-cleaner' && cleanedUrls.length > 0 && (() => {
        const q = cleanerSearch.trim().toLowerCase();
        const filteredCleaned = cleanedUrls.filter((c) => {
          if (cleanerFilter === 'valid' && !c.valid) return false;
          if (cleanerFilter === 'stripped' && (!c.valid || c.removedParams.length === 0)) return false;
          if (cleanerFilter === 'invalid' && c.valid) return false;
          if (q && !c.original.toLowerCase().includes(q) && !c.cleaned.toLowerCase().includes(q)) return false;
          return true;
        });
        return (
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs text-slate-500 tabular-nums">
                Cleaned {cleanedUrls.filter((c) => c.valid).length} URL(s) · Filtered: {filteredCleaned.length} · Removed{' '}
                {filteredCleaned.reduce((acc, c) => acc + c.removedParams.length, 0)} tracking param(s)
              </span>
              <div className="flex gap-2 flex-wrap">
                <CopyButton
                  label="Copy Cleaned URLs"
                  getText={() => filteredCleaned.filter((c) => c.valid).map((c) => c.cleaned).join('\n')}
                  onCopied={onNotify}
                />
                <CopyButton
                  label="Copy for Excel"
                  getText={() =>
                    toExcelTsv(
                      ['Original URL', 'Cleaned URL', 'Removed Params'],
                      filteredCleaned.map((c) => [c.original, c.valid ? c.cleaned : 'Invalid', c.removedParams.join(', ')])
                    )
                  }
                  onCopied={onNotify}
                />
                <button
                  type="button"
                  onClick={() =>
                    triggerFileDownload(
                      'cleaned-urls.txt',
                      filteredCleaned.filter((c) => c.valid).map((c) => c.cleaned).join('\n')
                    )
                  }
                  className="ext-extra-export-btn px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Export TXT
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onSaveRecords(
                      filteredCleaned
                        .filter((c) => c.valid)
                        .map((c) => ({
                          title: c.cleaned,
                          url: c.cleaned,
                          sourceUrl: c.original,
                          category: 'Link Research',
                          verificationStatus: 'cleaned',
                          toolId: 'url-cleaner',
                        }))
                    )
                  }
                  className="ext-extra-save-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-emerald-600 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" /> Save Filtered to Workspace
                </button>
              </div>
            </div>
            <div className="ext-extra-filter-bar flex items-center gap-1.5 flex-wrap">
              {(
                [
                  ['all', `All (${cleanedUrls.length})`, 'bg-blue-600 text-white border-blue-600'],
                  ['valid', `Valid (${cleanedUrls.filter((c) => c.valid).length})`, 'bg-emerald-600 text-white border-emerald-600'],
                  ['stripped', `Params Stripped (${cleanedUrls.filter((c) => c.valid && c.removedParams.length > 0).length})`, 'bg-indigo-600 text-white border-indigo-600'],
                  ['invalid', `Invalid (${cleanedUrls.filter((c) => !c.valid).length})`, 'bg-rose-600 text-white border-rose-600'],
                ] as const
              ).map(([id, lbl, activeCls]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setCleanerFilter(id)}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                    cleanerFilter === id
                      ? activeCls
                      : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {lbl}
                </button>
              ))}
              <CopyButton
                label="Copy Filtered URLs"
                variant="emerald"
                getText={() => filteredCleaned.filter((c) => c.valid).map((c) => c.cleaned).join('\n')}
                onCopied={onNotify}
              />
              <input
                type="text"
                value={cleanerSearch}
                onChange={(e) => setCleanerSearch(e.target.value)}
                placeholder="Search original or cleaned URL..."
                className="flex-1 min-w-[180px] px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
              {(cleanerSearch || cleanerFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setCleanerSearch('');
                    setCleanerFilter('all');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 cursor-pointer"
                >
                  <X className="w-3 h-3" /> Clear Filter
                </button>
              )}
            </div>
            <CosmicResultsShell totalCount={filteredCleaned.length} unit="URLs" title="Cleaned URLs Sheet">
              <ThemedExcelSheet
                sheetName="Cleaned URLs"
                columns={[
                  {
                    key: 'status',
                    label: 'Status',
                    align: 'center',
                    width: '90px',
                    badgeTone: (v) => (v === 'Valid' ? 'emerald' : 'rose'),
                  },
                  { key: 'original', label: 'Original URL', mono: true, isUrl: true },
                  { key: 'cleaned', label: 'Cleaned URL', mono: true, isUrl: true },
                  { key: 'removedParams', label: 'Removed Params', mono: true },
                ]}
                rows={filteredCleaned.map((c) => ({
                  status: c.valid ? 'Valid' : 'Invalid',
                  original: c.original,
                  cleaned: c.valid ? c.cleaned : 'Invalid URL',
                  removedParams: c.removedParams.join(', ') || 'None',
                }))}
                emptyText="No cleaned URLs matched your active filter."
                onNotify={onNotify}
              />
            </CosmicResultsShell>
          </div>
        );
      })()}

      {/* Results: Duplicate URL Remover (with Clickable Filter Buttons + Copy Filtered URLs) */}
      {toolId === 'duplicate-url-remover' && dedupeResult && (() => {
        const q = dedupeSearch.trim().toLowerCase();
        const filteredUnique =
          dedupeFilter === 'duplicates'
            ? []
            : dedupeResult.uniqueUrls.filter((u) => !q || u.toLowerCase().includes(q));
        const filteredDupes =
          dedupeFilter === 'unique'
            ? []
            : dedupeResult.duplicates.filter(
                (d) => !q || d.original.toLowerCase().includes(q) || d.canonical.toLowerCase().includes(q)
              );
        const shownUrlsForCopy =
          dedupeFilter === 'duplicates'
            ? filteredDupes.map((d) => d.original)
            : filteredUnique;
        return (
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Total Valid Input</div>
                <div className="text-lg font-bold tabular-nums">{dedupeResult.totalValid}</div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Unique Kept (Filtered: {filteredUnique.length})</div>
                <div className="text-lg font-bold text-emerald-600 tabular-nums">
                  {dedupeResult.uniqueUrls.length}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Duplicates Removed</div>
                <div className="text-lg font-bold text-amber-600 tabular-nums">
                  {dedupeResult.duplicateCount}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="ext-extra-filter-bar flex items-center gap-1.5 flex-wrap flex-1 min-w-[240px]">
                {(
                  [
                    ['all', `All (${dedupeResult.uniqueUrls.length + dedupeResult.duplicates.length})`, 'bg-blue-600 text-white border-blue-600'],
                    ['unique', `Unique (${dedupeResult.uniqueUrls.length})`, 'bg-emerald-600 text-white border-emerald-600'],
                    ['duplicates', `Duplicates (${dedupeResult.duplicates.length})`, 'bg-amber-600 text-white border-amber-600'],
                  ] as const
                ).map(([id, lbl, activeCls]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setDedupeFilter(id)}
                    className={`px-2.5 py-1.5 rounded-lg font-semibold border cursor-pointer ${
                      dedupeFilter === id
                        ? activeCls
                        : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
                <CopyButton
                  label="Copy Filtered URLs"
                  variant="emerald"
                  getText={() => shownUrlsForCopy.join('\n')}
                  onCopied={onNotify}
                />
                <input
                  type="text"
                  value={dedupeSearch}
                  onChange={(e) => setDedupeSearch(e.target.value)}
                  placeholder="Filter unique or duplicate URLs..."
                  className="flex-1 min-w-[160px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
                {(dedupeSearch || dedupeFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setDedupeSearch('');
                      setDedupeFilter('all');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 cursor-pointer"
                  >
                    <X className="w-3 h-3" /> Clear Filter
                  </button>
                )}
              </div>
              <div className="flex gap-2 flex-wrap">
                <CopyButton
                  label="Copy for Excel"
                  getText={() =>
                    toExcelTsv(
                      ['Status', 'URL'],
                      [
                        ...filteredUnique.map((u) => ['Unique', u]),
                        ...filteredDupes.map((d) => ['Duplicate', d.original]),
                      ]
                    )
                  }
                  onCopied={onNotify}
                />
                <button
                  type="button"
                  onClick={() => triggerFileDownload('unique-urls.txt', filteredUnique.join('\n'))}
                  className="ext-extra-export-btn px-3 py-1.5 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Download TXT
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onSaveRecords(
                      filteredUnique.map((u) => ({
                        title: u,
                        url: u,
                        sourceUrl: u,
                        category: 'Link Research',
                        verificationStatus: 'unique',
                        toolId: 'duplicate-url-remover',
                      }))
                    )
                  }
                  className="ext-extra-save-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold text-white bg-emerald-600 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" /> Save Unique URLs
                </button>
              </div>
            </div>

            <CosmicResultsShell
              totalCount={filteredUnique.length + filteredDupes.length}
              unit="URLs"
              title="Duplicate Removal Results Sheet"
            >
              <ThemedExcelSheet
                sheetName="Unique & Duplicates"
                columns={[
                  {
                    key: 'status',
                    label: 'Status',
                    align: 'center',
                    width: '105px',
                    badgeTone: (v) => (v === 'Unique' ? 'emerald' : 'amber'),
                  },
                  { key: 'url', label: 'URL', mono: true, isUrl: true },
                  { key: 'canonical', label: 'Canonical / Normalized', mono: true },
                ]}
                rows={[
                  ...filteredUnique.map((u) => ({
                    status: 'Unique',
                    url: u,
                    canonical: u,
                  })),
                  ...filteredDupes.map((d) => ({
                    status: 'Duplicate',
                    url: d.original,
                    canonical: d.canonical,
                  })),
                ]}
                emptyText="No URLs matched your active filter."
                onNotify={onNotify}
              />
            </CosmicResultsShell>
          </div>
        );
      })()}

      {/* Results: Bulk Redirect URL Analyzer (Advanced Timeline & Colorful Controls) */}
      {toolId === 'redirect-url-analyzer' && redirectResults.length > 0 && (() => {
        const q = redirectSearch.trim().toLowerCase();
        const filteredRedirects = redirectResults.filter((r) => {
          if (redirectFilter === 'redirected' && (r.totalHops <= 0 || r.error)) return false;
          if (redirectFilter === 'direct' && (r.totalHops > 0 || r.error)) return false;
          if (redirectFilter === 'error' && !r.error) return false;
          if (
            q &&
            !r.startUrl.toLowerCase().includes(q) &&
            !r.finalUrl.toLowerCase().includes(q) &&
            !r.chain.some((h) => h.url.toLowerCase().includes(q)) &&
            !(r.error || '').toLowerCase().includes(q)
          ) {
            return false;
          }
          return true;
        });

        const redirectedCount = redirectResults.filter((r) => r.totalHops > 0 && !r.error).length;
        const directCount = redirectResults.filter((r) => r.totalHops === 0 && !r.error).length;
        const errorCount = redirectResults.filter((r) => Boolean(r.error)).length;

        const redirectFilterTabs = [
          {
            id: 'all' as const,
            label: `All URLs (${redirectResults.length})`,
            activeCls: 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white border-transparent shadow-sm',
            idleCls: 'border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 bg-indigo-50/70 dark:bg-indigo-950/30',
          },
          {
            id: 'redirected' as const,
            label: `Redirected (${redirectedCount})`,
            activeCls: 'bg-gradient-to-r from-amber-500 to-orange-600 text-white border-transparent shadow-sm',
            idleCls: 'border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/30',
          },
          {
            id: 'direct' as const,
            label: `Direct (${directCount})`,
            activeCls: 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white border-transparent shadow-sm',
            idleCls: 'border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30',
          },
          {
            id: 'error' as const,
            label: `Errors (${errorCount})`,
            activeCls: 'bg-gradient-to-r from-rose-500 to-pink-600 text-white border-transparent shadow-sm',
            idleCls: 'border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 bg-rose-50/70 dark:bg-rose-950/30',
          },
        ];

        return (
          <div className="space-y-3.5 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs">
            {/* KPI Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-xl border border-indigo-200/80 dark:border-indigo-900/50 bg-indigo-50/60 dark:bg-indigo-950/30">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                  <Link2 className="w-3.5 h-3.5" /> Total Traced
                </div>
                <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {filteredRedirects.length}
                  <span className="text-[11px] font-normal text-slate-500"> / {redirectResults.length}</span>
                </div>
              </div>
              <div className="p-3 rounded-xl border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/30">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                  <GitBranch className="w-3.5 h-3.5" /> Redirected
                </div>
                <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {redirectedCount}
                </div>
              </div>
              <div className="p-3 rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/60 dark:bg-emerald-950/30">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Direct (0 Hops)
                </div>
                <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {directCount}
                </div>
              </div>
              <div className="p-3 rounded-xl border border-rose-200/80 dark:border-rose-900/50 bg-rose-50/60 dark:bg-rose-950/30">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                  <AlertTriangle className="w-3.5 h-3.5" /> Errors
                </div>
                <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {errorCount}
                </div>
              </div>
            </div>

            {/* Colorful Action Buttons */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                Showing {filteredRedirects.length} of {redirectResults.length} traced URL(s)
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                <CopyButton
                  label="Copy for Excel"
                  variant="emerald"
                  getText={() =>
                    toExcelTsv(
                      ['Start URL', 'Final URL', 'Total Hops', 'Redirect Chain', 'Error'],
                      filteredRedirects.map((r) => [
                        r.startUrl,
                        r.finalUrl,
                        r.totalHops,
                        r.chain.map((h) => h.url).join(' -> '),
                        r.error || '',
                      ])
                    )
                  }
                  onCopied={onNotify}
                />
                <CopyButton
                  label="Copy Final URLs"
                  variant="indigo"
                  getText={() => filteredRedirects.map((r) => r.finalUrl).join('\n')}
                  onCopied={onNotify}
                />
                <button
                  type="button"
                  onClick={() =>
                    onSaveRecords(
                      filteredRedirects.map((r) => ({
                        title: r.finalUrl,
                        url: r.finalUrl,
                        sourceUrl: r.startUrl,
                        category: 'Link Research',
                        tags: [`${r.totalHops} hops`],
                        verificationStatus: r.error ? 'unverified' : 'verified',
                        toolId: 'redirect-url-analyzer',
                        details: { chain: r.chain },
                      }))
                    )
                  }
                  className="ext-extra-save-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold text-white bg-gradient-to-r from-green-600 to-teal-600 hover:opacity-95 shadow-xs cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" /> Save Filtered to Workspace
                </button>
              </div>
            </div>

            {/* Colorful Filter Pills + Search */}
            <div className="ext-extra-filter-bar flex flex-wrap items-center gap-1.5">
              {redirectFilterTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRedirectFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                    redirectFilter === tab.id ? tab.activeCls : tab.idleCls
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="ext-extra-filter-bar flex items-center gap-2 flex-wrap">
              <input
                type="text"
                value={redirectSearch}
                onChange={(e) => setRedirectSearch(e.target.value)}
                placeholder="Search start URL, intermediate hop, or final URL..."
                className="flex-1 min-w-[200px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              {(redirectSearch || redirectFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setRedirectSearch('');
                    setRedirectFilter('all');
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-500/10 text-rose-700 dark:text-rose-300 font-semibold cursor-pointer"
                >
                  <X className="w-3 h-3" /> Clear Filter
                </button>
              )}
            </div>

            {/* Always-Visible Themed Excel Sheet Overview */}
            <CosmicResultsShell totalCount={filteredRedirects.length} unit="URLs" title="Redirect Sheet">
              <ThemedExcelSheet
                sheetName="Redirect Trace"
                columns={[
                  {
                    key: 'status',
                    label: 'Status',
                    align: 'center',
                    width: '105px',
                    badgeTone: (v) => (v === 'Error' ? 'rose' : v === 'Redirected' ? 'amber' : 'emerald'),
                  },
                  { key: 'startUrl', label: 'Start URL', mono: true, isUrl: true },
                  { key: 'finalUrl', label: 'Final URL', mono: true, isUrl: true },
                  { key: 'hops', label: 'Hops', align: 'center', width: '70px', mono: true },
                  { key: 'chain', label: 'Redirect Chain', mono: true },
                  { key: 'error', label: 'Error' },
                ]}
                rows={filteredRedirects.map((r) => ({
                  status: r.error ? 'Error' : r.totalHops > 0 ? 'Redirected' : 'Direct',
                  startUrl: r.startUrl,
                  finalUrl: r.finalUrl,
                  hops: String(r.totalHops),
                  chain: r.chain.map((h) => h.url).join(' → '),
                  error: r.error || '',
                }))}
                emptyText="No traced URLs matched your active filter."
                onNotify={onNotify}
              />
            </CosmicResultsShell>

            {/* Visual Hop Timeline Cards */}
            <div className="space-y-3 max-h-[26rem] overflow-y-auto pr-1">
              {filteredRedirects.length === 0 ? (
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 text-center text-slate-500">
                  No traced URLs matched your active filter.
                </div>
              ) : (
                filteredRedirects.map((item, idx) => {
                  const badgeCls = item.error
                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                    : item.totalHops > 0
                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                    : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
                  return (
                    <div
                      key={`${item.startUrl}-${idx}`}
                      className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-3 flex-wrap">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${badgeCls}`}>
                              {item.error
                                ? 'Error'
                                : item.totalHops > 0
                                ? `Redirected · ${item.totalHops} hop(s)`
                                : 'Direct · 0 hops'}
                            </span>
                            <span className="font-mono text-[11px] text-slate-500 truncate">
                              From: {item.startUrl}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 font-mono font-semibold text-blue-600 dark:text-blue-400">
                            <ArrowRight className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                            <a
                              href={item.finalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="hover:underline truncate inline-flex items-center gap-1"
                            >
                              <span className="truncate">{item.finalUrl}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          </div>
                          {item.error && (
                            <div className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                              {item.error}
                            </div>
                          )}
                        </div>
                        <CopyButton
                          label="Copy Final"
                          variant="cyan"
                          getText={() => item.finalUrl}
                          onCopied={onNotify}
                        />
                      </div>

                      {item.chain.length > 0 && (
                        <div className="bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800 rounded-lg p-2.5 space-y-1.5">
                          {item.chain.map((hop, hIdx) => {
                            const statusCls =
                              hop.status >= 300 && hop.status < 400
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                : hop.status >= 200 && hop.status < 300
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300';
                            return (
                              <div
                                key={hIdx}
                                className="flex items-center justify-between gap-2 font-mono text-[11px] py-0.5"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 font-semibold shrink-0">
                                    #{hIdx + 1}
                                  </span>
                                  <a
                                    href={hop.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="truncate text-slate-700 dark:text-slate-200 hover:underline"
                                  >
                                    {hop.url}
                                  </a>
                                  {hop.note && (
                                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 shrink-0">
                                      {hop.note}
                                    </span>
                                  )}
                                </div>
                                <span className={`px-2 py-0.5 rounded font-semibold shrink-0 tabular-nums ${statusCls}`}>
                                  {hop.status ? `HTTP ${hop.status}` : hop.statusText}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );
      })()}

      {/* Results: Bulk Domain Information Tool (with Filter) */}
      {toolId === 'domain-info' && domainResults.length > 0 && (() => {
        const q = domainSearch.trim().toLowerCase();
        const filteredDomains = domainResults.filter((d) => {
          if (domainFilterMode === 'loaded' && d.error) return false;
          if (domainFilterMode === 'error' && !d.error) return false;
          if (q) {
            const hay = `${d.domain} ${d.rdap?.registrar || ''} ${(d.records.A || []).map((r) => r.data).join(' ')} ${(d.records.NS || []).map((r) => r.data).join(' ')} ${(d.records.MX || []).map((r) => r.data).join(' ')} ${d.error || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });
        return (
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                Queried {domainResults.length} domain(s) · Filtered: {filteredDomains.length}
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                <CopyButton
                  label="Copy for Excel"
                  getText={() =>
                    toExcelTsv(
                      ['Domain', 'A Records', 'NS Records', 'MX Records', 'Registrar', 'Domain State', 'Error'],
                      filteredDomains.map((d) => [
                        d.domain,
                        (d.records.A || []).map((r) => r.data).join('; '),
                        (d.records.NS || []).map((r) => r.data).join('; '),
                        (d.records.MX || []).map((r) => r.data).join('; '),
                        d.rdap?.registrar || '',
                        (d.rdap?.status || []).join('; '),
                        d.error || '',
                      ])
                    )
                  }
                  onCopied={onNotify}
                />
                <CopyButton
                  label="Copy Summary"
                  getText={() =>
                    filteredDomains
                      .map((d) =>
                        d.error
                          ? `${d.domain} | ERROR: ${d.error}`
                          : `${d.domain} | A: ${(d.records.A || []).map((r) => r.data).join(', ') || 'None'} | NS: ${(d.records.NS || []).map((r) => r.data).join(', ') || 'None'} | Registrar: ${d.rdap?.registrar || 'N/A'}`
                      )
                      .join('\n')
                  }
                  onCopied={onNotify}
                />
                <button
                  type="button"
                  onClick={() =>
                    onSaveRecords(
                      filteredDomains
                        .filter((d) => !d.error)
                        .map((d) => ({
                          title: d.domain,
                          url: `https://${d.domain}`,
                          sourceUrl: `https://dns.google/resolve?name=${d.domain}`,
                          category: 'Website Research',
                          tags: d.rdap?.registrar ? [d.rdap.registrar] : ['dns'],
                          verificationStatus: 'verified',
                          toolId: 'domain-info',
                          details: { records: d.records, rdap: d.rdap },
                        }))
                    )
                  }
                  className="ext-extra-save-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold text-white bg-emerald-600 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" /> Save Filtered to Workspace
                </button>
              </div>
            </div>

            <div className="ext-extra-filter-bar flex items-center gap-1.5 flex-wrap">
              {(
                [
                  ['all', `All (${domainResults.length})`, 'bg-blue-600 text-white border-blue-600'],
                  ['loaded', `Resolved (${domainResults.filter((d) => !d.error).length})`, 'bg-emerald-600 text-white border-emerald-600'],
                  ['error', `Errors (${domainResults.filter((d) => Boolean(d.error)).length})`, 'bg-rose-600 text-white border-rose-600'],
                ] as const
              ).map(([id, lbl, activeCls]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setDomainFilterMode(id)}
                  className={`px-2.5 py-1.5 rounded-lg font-semibold border cursor-pointer ${
                    domainFilterMode === id
                      ? activeCls
                      : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {lbl}
                </button>
              ))}
              <CopyButton
                label="Copy Filtered Domains"
                variant="emerald"
                getText={() => filteredDomains.map((d) => `https://${d.domain}`).join('\n')}
                onCopied={onNotify}
              />
              <input
                type="text"
                value={domainSearch}
                onChange={(e) => setDomainSearch(e.target.value)}
                placeholder="Filter domain, registrar, or DNS record..."
                className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
              {(domainSearch || domainFilterMode !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setDomainSearch('');
                    setDomainFilterMode('all');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 cursor-pointer"
                >
                  <X className="w-3 h-3" /> Clear Filter
                </button>
              )}
            </div>

            {/* Always-Visible Themed Excel Sheet Overview */}
            <CosmicResultsShell totalCount={filteredDomains.length} unit="Domains" title="Domain DNS & RDAP Sheet">
              <ThemedExcelSheet
                sheetName="Domain Records"
                columns={[
                  { key: 'domain', label: 'Domain', mono: true, width: '160px' },
                  {
                    key: 'status',
                    label: 'Status',
                    align: 'center',
                    width: '95px',
                    badgeTone: (v) => (v === 'Resolved' ? 'emerald' : 'rose'),
                  },
                  { key: 'a', label: 'A Records', mono: true },
                  { key: 'ns', label: 'NS Records', mono: true },
                  { key: 'mx', label: 'MX Records', mono: true },
                  { key: 'registrar', label: 'Registrar' },
                  { key: 'state', label: 'RDAP State' },
                ]}
                rows={filteredDomains.map((d) => ({
                  domain: d.domain,
                  status: d.error ? 'Error' : 'Resolved',
                  a: (d.records.A || []).map((r) => r.data).join('; '),
                  ns: (d.records.NS || []).map((r) => r.data).join('; '),
                  mx: (d.records.MX || []).map((r) => r.data).join('; '),
                  registrar: d.rdap?.registrar || '',
                  state: d.error || (d.rdap?.status || []).join('; '),
                }))}
                emptyText="No domain records matched your active filter."
                onNotify={onNotify}
              />
            </CosmicResultsShell>

            <div className="space-y-3 max-h-80 overflow-y-auto">
              {filteredDomains.map((dom, idx) => (
                <div
                  key={`${dom.domain}-${idx}`}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-sm font-mono">{dom.domain}</strong>
                    {dom.rdap?.registrar && (
                      <span className="text-slate-500">Registrar: {dom.rdap.registrar}</span>
                    )}
                  </div>
                  {dom.error ? (
                    <div className="text-rose-600">{dom.error}</div>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                        {(['A', 'MX', 'NS', 'TXT', 'AAAA', 'CNAME'] as const).map((type) => {
                          const list = dom.records[type] || [];
                        return (
                          <div
                            key={type}
                            className="p-2 rounded bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800"
                          >
                            <div className="font-semibold mb-0.5">
                              {type} ({list.length})
                            </div>
                            <div className="font-mono text-[11px] text-slate-500 truncate">
                              {list.map((r) => r.data).join(', ') || 'None'}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    {dom.rdap && (
                      <div className="text-[11px] text-slate-500 flex flex-wrap gap-3">
                        <span>Status: {(dom.rdap.status || []).join(', ') || 'N/A'}</span>
                        {(dom.rdap.events || []).slice(0, 3).map((ev, i) => (
                          <span key={i}>
                            {ev.eventAction}: {new Date(ev.eventDate).toLocaleDateString()}
                          </span>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            ))}
            </div>
          </div>
        );
      })()}
        </>
      )}
    </div>
  );
}
