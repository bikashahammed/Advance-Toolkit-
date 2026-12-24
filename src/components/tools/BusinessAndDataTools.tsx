import React, { useEffect, useMemo, useState } from 'react';
import {
  Play,
  Save,
  Download,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Eraser,
  X,
  RotateCw,
  ExternalLink,
  FileText,
  FileSpreadsheet,
  Globe,
  Layers,
  Settings2,
  ShieldCheck,
  Database,
  Link2,
} from 'lucide-react';
import {
  parseCsvText,
  exportRecordsToCsv,
  cleanSpreadsheetRows,
  formatDataValue,
  validateWorkspaceRecord,
  validateUrlList,
  BulkUrlValidationItem,
  toExcelTsv,
  triggerFileDownload,
} from '../../lib/processors';
import {
  BusinessCollectorReport,
  BusinessContactResearchReport,
  extractUrlFromMessyInput,
  parseWebsiteFinderInputLine,
  stripCountryCodeForRetry,
} from '../../lib/advancedCrawlers';
import { stripPlusPhone } from '../../lib/businessExtractor';
import { getEffectiveBatchSize, getEffectiveConcurrency, loadSettings } from '../../lib/storage';
import { WorkspaceRecord } from '../../types/toolkit';
import { ToolRunnerContextProps } from './LinkAndWebsiteTools';
import { CopyButton } from '../CopyButton';
import { ToolProgressBar } from './ToolProgressBar';
import { SocialProfileOrganizerTool } from './SocialProfileOrganizerTool';
import { MailHunterTools } from './MailHunterTools';
import { TotpAnalyzerTool } from './TotpAnalyzerTool';
import { BusinessLinkHunterTool } from './BusinessLinkHunterTool';
import { ReviewFinderTool } from './ReviewFinderTool';
import { GmapsExtractorTool } from './GmapsExtractorTool';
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

interface BusinessAndDataToolsProps extends ToolRunnerContextProps {
  workspaceRecords: WorkspaceRecord[];
}

export function BusinessAndDataTools({
  toolId,
  settings,
  onOpenSettings,
  workspaceRecords,
  onSaveRecords,
  onRecordRun,
  onNotify,
  guardRun,
}: BusinessAndDataToolsProps) {
  const activeSettings = settings || loadSettings();
  const [execMode, setExecMode] = useState<ToolExecutionColumnMode>('basic');
  useEffect(() => {
    setExecMode('basic');
  }, [toolId]);
  const [loading, setLoading] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [error, setError] = useState('');
  const cleanPhone = (val: string) =>
    activeSettings.featureToggles?.stripPlusFromPhoneCopy !== false ? stripPlusPhone(val) : val;

  // Business Collector (Automated Crawler -> 19 structured fields, single or bulk)
  const [bizCollectorUrl, setBizCollectorUrl] = useState('');
  const [bizCollectorReport, setBizCollectorReport] = useState<BusinessCollectorReport | null>(null);
  const [bizCollectorBulkReports, setBizCollectorBulkReports] = useState<BusinessCollectorReport[]>([]);

  // Website Finder (Unified Single Search Box: Business Name, Phone/+1 Variants, or Direct URLs)
  const [finderBulkInput, setFinderBulkInput] = useState('');
  const [finderResults, setFinderResults] = useState<
    Array<{
      rowIndex?: number;
      rawInput?: string;
      queryBusinessName?: string;
      queryPhone?: string;
      businessName: string;
      url: string;
      title: string;
      status: number;
      confidence: string;
      source?: string;
      matchedPhone?: string;
      matchedAddress?: string;
      mapsUrl?: string;
      bbbUrl?: string;
    }>
  >([]);

  // Business Contact Research (Automated Crawler -> 23 structured fields)
  const [contactCrawlerUrl, setContactCrawlerUrl] = useState('');
  const [contactResearchReport, setContactResearchReport] = useState<BusinessContactResearchReport | null>(null);

  // Batch text / CSV / URLs
  const [textInput, setTextInput] = useState('');

  // CSV Importer
  const [csvParsed, setCsvParsed] = useState<{
    headers: string[];
    rows: Array<Record<string, string>>;
  } | null>(null);
  const [colMap, setColMap] = useState({
    title: '',
    url: '',
    sourceUrl: '',
    tags: '',
  });
  const [importedBatch, setImportedBatch] = useState<Array<Partial<WorkspaceRecord> & { title: string }>>([]);

  // CSV Exporter
  const [exportFormat, setExportFormat] = useState<'csv' | 'txt'>(
    activeSettings.exportFormatting?.defaultFormat === 'txt' ? 'txt' : 'csv'
  );
  const [exportCols, setExportCols] = useState<string[]>([
    'title',
    'url',
    'sourceUrl',
    'category',
    'verificationStatus',
    'collectedAt',
  ]);

  // Excel Data Cleaner
  const [cleanOptions, setCleanOptions] = useState<{
    trimWhitespace: boolean;
    removeBlanks: boolean;
    standardizeCase: 'none' | 'title' | 'lower';
    dedupeByKey: string;
  }>({
    trimWhitespace: true,
    removeBlanks: true,
    standardizeCase: 'title',
    dedupeByKey: '',
  });
  const [cleanedSheet, setCleanedSheet] = useState<ReturnType<typeof cleanSpreadsheetRows> | null>(null);

  // Data Formatter
  const [formatType, setFormatType] = useState<'phone' | 'url' | 'business' | 'address'>('phone');
  const [formatRule, setFormatRule] = useState('standard');
  const [formattedRows, setFormattedRows] = useState<Array<{ original: string; formatted: string }>>([]);

  // Data Validator (Direct Bulk URLs + Optional Workspace Audit)
  const [validatorMode, setValidatorMode] = useState<'urls' | 'workspace'>('urls');
  const [validatorUrlInput, setValidatorUrlInput] = useState('');
  const [urlValidationReport, setUrlValidationReport] = useState<{
    total: number;
    validCount: number;
    flaggedCount: number;
    duplicateCount: number;
    items: BulkUrlValidationItem[];
  } | null>(null);
  const [validatorFilter, setValidatorFilter] = useState<'all' | 'flagged'>('all');
  const [validationReport, setValidationReport] = useState<
    Array<{ id: string; title: string; valid: boolean; issues: string[]; isUnverified: boolean }>
  >([]);

  // Bulk URL Checker
  const [bulkStatusResults, setBulkStatusResults] = useState<
    Array<{
      url: string;
      finalUrl?: string;
      reachable: boolean;
      status: number;
      category: string;
      latencyMs: number;
      error?: string;
    }>
  >([]);

  // Result filters across Business & Data tools
  const [finderStatusFilter, setFinderStatusFilter] = useState<
    'all' | 'found' | 'verified' | 'failed'
  >('all');
  const [csvSearchQuery, setCsvSearchQuery] = useState('');
  const [exportCategoryFilter, setExportCategoryFilter] = useState('All');
  const [exportSearchQuery, setExportSearchQuery] = useState('');
  const [cleanerSheetSearch, setCleanerSheetSearch] = useState('');
  const [formatterSearch, setFormatterSearch] = useState('');
  const [validatorSearch, setValidatorSearch] = useState('');
  const [bulkCheckerFilter, setBulkCheckerFilter] = useState<'all' | 'reachable' | 'unreachable'>('all');
  const [bulkCheckerSearch, setBulkCheckerSearch] = useState('');

  const syncCsvState = (text: string) => {
    setTextInput(text);
    const parsed = parseCsvText(text);
    setCsvParsed(parsed);
    setColMap({
      title: parsed.headers.find((h) => /title|name|business|company/i.test(h)) || parsed.headers[0] || '',
      url: parsed.headers.find((h) => /url|website|link/i.test(h)) || parsed.headers[1] || '',
      sourceUrl: parsed.headers.find((h) => /source/i.test(h)) || '',
      tags: parsed.headers.find((h) => /tag|category|industry/i.test(h)) || '',
    });
  };

  const handleCsvFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    syncCsvState(await file.text());
    e.target.value = '';
  };

  const filteredExportRecords = useMemo(() => {
    const q = exportSearchQuery.trim().toLowerCase();
    return workspaceRecords.filter((r) => {
      if (exportCategoryFilter !== 'All' && r.category !== exportCategoryFilter) return false;
      if (q) {
        const hay = `${r.title} ${r.url} ${r.sourceUrl} ${r.category} ${r.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [workspaceRecords, exportCategoryFilter, exportSearchQuery]);

  const exportOutputText = useMemo(() => {
    if (!filteredExportRecords.length) return '';
    if (exportFormat === 'csv') {
      return exportRecordsToCsv(filteredExportRecords, exportCols);
    }
    return filteredExportRecords
      .map((r) => exportCols.map((c) => String(r[c as keyof WorkspaceRecord] ?? '')).join(' | '))
      .join('\n');
  }, [filteredExportRecords, exportFormat, exportCols]);

  const toCsvFromObjects = (rows: Array<Record<string, unknown>>) => {
    if (!rows.length) return '';
    const keys = Array.from(
      rows.reduce((acc, r) => {
        Object.keys(r).forEach((k) => acc.add(k));
        return acc;
      }, new Set<string>())
    );
    const esc = (v: unknown) => {
      const s = typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v ?? '');
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    return [keys.join(','), ...rows.map((r) => keys.map((k) => esc(r[k])).join(','))].join('\n');
  };

  const handleRun = async () => {
    setError('');
    setLoading(true);
    setProgressPct(8);
    setProgressText('Initializing...');
    let progressTimer: number | null = null;
    try {
      await guardRun(async () => {
        const effConc = getEffectiveConcurrency(activeSettings, toolId);
        const effBatch = getEffectiveBatchSize(activeSettings, toolId);
        const autoSave = Boolean(activeSettings.automation?.autoSaveResults);

        if (toolId === 'business-info-collector') {
          const rawLines = String(bizCollectorUrl || '')
            .split(/[\r\n\t]+/)
            .map((s) => s.trim())
            .filter(Boolean);
          const targets: string[] = [];
          const seenTarget = new Set<string>();
          for (const line of rawLines) {
            const isMaps = /google\.[a-z.]+\/maps|maps\.google\.|maps\.app\.goo\.gl|goo\.gl\/maps/i.test(line);
            const parts = isMaps
              ? line.split(/\s+(?=https?:\/\/)/i)
              : /[,;\s]/.test(line)
              ? line.split(/[\s,;]+/)
              : [line];
            const splitParts =
              parts.length > 1 && parts.every((p) => /^(?:https?:\/\/)?[a-z0-9.-]+\.[a-z]{2,}/i.test(p.trim()))
                ? parts
                : [line];
            for (const p of splitParts) {
              const cleaned = extractUrlFromMessyInput(p) || p.trim();
              if (!cleaned) continue;
              const k = cleaned.toLowerCase();
              if (seenTarget.has(k)) continue;
              seenTarget.add(k);
              targets.push(cleaned);
            }
          }
          const limitedTargets = targets;
          if (!limitedTargets.length) {
            throw new Error('Enter one or more public company website URLs or Google Maps Business URLs.');
          }

          if (limitedTargets.length === 1) {
            const cleaned = limitedTargets[0];
            setProgressPct(18);
            setProgressText(`Inspecting website / Google Maps & team pages for ${cleaned}...`);
            let step = 0;
            progressTimer = window.setInterval(() => {
              step = Math.min(4, step + 1);
              setProgressPct([32, 54, 72, 86, 94][step] || 94);
            }, 850);
            const res = await fetch('/api/crawl-business-profile', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ url: cleaned, mode: 'collector' }),
            });
            const data = await res.json();
            if (progressTimer !== null) {
              window.clearInterval(progressTimer);
              progressTimer = null;
            }
            if (!res.ok || !data.ok || !data.report) {
              throw new Error(data.error || 'Failed to collect business profile');
            }
            setProgressPct(100);
            const report: BusinessCollectorReport = data.report;
            setBizCollectorReport(report);
            setBizCollectorBulkReports([report]);
            if (autoSave) {
              const f = report.fields;
              await onSaveRecords([{
                title: f.companyName !== 'Not Found' ? f.companyName : report.inputUrl,
                url: f.officialWebsite !== 'Not Found' ? f.officialWebsite : report.inputUrl,
                sourceUrl: report.inputUrl,
                category: 'Business Research',
                tags: f.businessCategory && f.businessCategory !== 'Not Found' ? [f.businessCategory] : ['business-collector'],
                verificationStatus: 'verified',
                toolId,
                details: f,
              }]);
            }
            await onRecordRun(
              `Collected ${report.scannedPages.length} page(s) for ${report.fields.companyName !== 'Not Found' ? report.fields.companyName : cleaned}`
            );
            onNotify(
              report.scannedPages.length > 0
                ? `Extracted leadership & company details across ${report.scannedPages.length} crawled page(s).`
                : 'Extracted Google Maps business listing details.'
            );
            return;
          }

          const collectedReports: BusinessCollectorReport[] = [];
          const failedTargets: string[] = [];
          for (let i = 0; i < limitedTargets.length; i++) {
            const targetUrl = limitedTargets[i];
            setProgressPct(Math.max(5, Math.round((i / limitedTargets.length) * 100)));
            setProgressText(`Inspecting ${i + 1} of ${limitedTargets.length}: ${targetUrl}`);
            try {
              const res = await fetch('/api/crawl-business-profile', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ url: targetUrl, mode: 'collector' }),
              });
              const data = await res.json();
              if (!res.ok || !data.ok || !data.report) {
                throw new Error(data.error || `HTTP ${res.status}`);
              }
              collectedReports.push(data.report as BusinessCollectorReport);
              setBizCollectorReport(collectedReports[0]);
              if (i === 0 || (i + 1) % 5 === 0 || i === limitedTargets.length - 1) {
                setBizCollectorBulkReports([...collectedReports]);
              }
            } catch (itemErr) {
              failedTargets.push(`${targetUrl} (${itemErr instanceof Error ? itemErr.message : 'failed'})`);
            }
            if ((i + 1) % 15 === 0) {
              await new Promise((r) => setTimeout(r, 8));
            }
          }
          if (!collectedReports.length) {
            throw new Error('Failed to collect business profiles for any provided URL.');
          }
          setProgressPct(100);
          setProgressText(`Collected ${collectedReports.length} of ${limitedTargets.length} profile(s).`);
          if (failedTargets.length) {
            setError(`Skipped ${failedTargets.length} URL(s): ${failedTargets.slice(0, 3).join('; ')}`);
          }
          if (autoSave) {
            await onSaveRecords(
              collectedReports.map((rep) => {
                const f = rep.fields;
                return {
                  title: f.companyName !== 'Not Found' ? f.companyName : rep.inputUrl,
                  url: f.officialWebsite !== 'Not Found' ? f.officialWebsite : rep.inputUrl,
                  sourceUrl: rep.inputUrl,
                  category: 'Business Research',
                  tags: f.businessCategory && f.businessCategory !== 'Not Found' ? [f.businessCategory] : ['business-collector'],
                  verificationStatus: 'verified',
                  toolId,
                  details: f,
                };
              })
            );
          }
          await onRecordRun(
            `Bulk collected ${collectedReports.length} of ${limitedTargets.length} business profile(s)`
          );
          onNotify(`Collected ${collectedReports.length} business profile(s).`);
          return;
        }

        if (toolId === 'business-website-finder') {
          const rawLines = finderBulkInput
            .split(/\r?\n/)
            .map((s) => s.trim())
            .filter(Boolean);

          if (!rawLines.length) {
            throw new Error('Enter business name(s), phone number(s), or website URLs (one per line).');
          }

          type FinderItem = (typeof finderResults)[number];
          const isFinderFound = (r?: FinderItem | null) => {
            if (!r || !r.url) return false;
            const c = String(r.confidence || '').toLowerCase();
            return (
              (r.status >= 200 && r.status < 400) ||
              c.includes('verified') ||
              c.includes('strong') ||
              c.includes('partial') ||
              c.includes('reachable')
            );
          };
          const pickBestSingleResult = (
            list: FinderItem[],
            parsed: ReturnType<typeof parseWebsiteFinderInputLine>,
            rawLine: string,
            rowIdx: number
          ): FinderItem => {
            const best =
              list.find((item) => isFinderFound(item)) ||
              list.find((item) => Boolean(item.url)) ||
              list[0];
            return {
              ...best,
              rowIndex: rowIdx,
              rawInput: rawLine,
              queryBusinessName: parsed.businessName || best.queryBusinessName || '',
              queryPhone: parsed.phone || best.queryPhone || '',
            };
          };

          const tasks = rawLines.map((rawLine) => parseWebsiteFinderInputLine(rawLine, ''));
          const resultsByIndex: FinderItem[] = new Array(tasks.length);

          const runFinderTask = async (
            businessName: string,
            phone: string,
            inlineCandidates: string[],
            deepRetry: boolean,
            fallbackLabel: string,
            rawLine: string,
            rowIdx: number
          ): Promise<FinderItem> => {
            try {
              const res = await fetch('/api/find-business-websites', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  businessName,
                  phone,
                  candidates: inlineCandidates.length > 0 ? inlineCandidates : undefined,
                  deepRetry,
                }),
              });
              const data = await res.json();
              if (res.ok && data.ok && Array.isArray(data.results) && data.results.length > 0) {
                return pickBestSingleResult(data.results, { businessName, phone, inlineCandidates }, rawLine, rowIdx);
              }
              return {
                rowIndex: rowIdx,
                rawInput: rawLine,
                queryBusinessName: businessName,
                queryPhone: phone,
                businessName: fallbackLabel,
                url: '',
                title: data?.error || 'No website found',
                status: 0,
                confidence: 'Not Found',
                source: 'Google Maps & Directory Search',
                matchedPhone: phone,
              };
            } catch {
              return {
                rowIndex: rowIdx,
                rawInput: rawLine,
                queryBusinessName: businessName,
                queryPhone: phone,
                businessName: fallbackLabel,
                url: '',
                title: 'Network error while searching Google Maps & public directories',
                status: 0,
                confidence: 'Not Found',
                source: 'Google Maps & Directory Search',
                matchedPhone: phone,
              };
            }
          };

          // Pass 1: Search all N lines strictly 1-to-1 in exact input order
          let completedCount = 0;
          let nextIdx = 0;
          const concurrency = Math.min(effConc, tasks.length);

          const pass1Worker = async () => {
            while (nextIdx < tasks.length) {
              const idx = nextIdx++;
              const parsed = tasks[idx];
              const displayLabel = [parsed.businessName, parsed.phone].filter(Boolean).join(' · ') || rawLines[idx];
              resultsByIndex[idx] = await runFinderTask(
                parsed.businessName,
                parsed.phone,
                parsed.inlineCandidates,
                false,
                displayLabel,
                rawLines[idx],
                idx
              );
              completedCount++;
              setProgressPct(10 + Math.round((completedCount / tasks.length) * 65));
              setProgressText(`Pass 1/2: Searched ${completedCount} of ${tasks.length} (${displayLabel})...`);
            }
          };

          setProgressPct(10);
          setProgressText(`Pass 1/2: Searching Google Maps & public directories for ${tasks.length} entry(s)...`);
          await Promise.all(Array.from({ length: concurrency }, () => pass1Worker()));

          // Update UI immediately with Pass 1 rows before automatic 2nd pass
          setFinderResults([...resultsByIndex]);
          setFinderStatusFilter('all');

          // Pass 2 (Same Search Run): Auto-retry any failed/missed indices in-place without adding duplicate rows
          const failedIndices: number[] = [];
          resultsByIndex.forEach((row, idx) => {
            if (!isFinderFound(row)) failedIndices.push(idx);
          });

          if (failedIndices.length > 0) {
            let retryCursor = 0;
            let retryDone = 0;
            const pass2Concurrency = Math.min(Math.max(1, Math.min(effConc, 2)), failedIndices.length);

            const pass2Worker = async () => {
              while (retryCursor < failedIndices.length) {
                const rowIdx = failedIndices[retryCursor++];
                const orig = resultsByIndex[rowIdx];
                const parsed = tasks[rowIdx];
                const rawPh = parsed.phone || orig.queryPhone || orig.matchedPhone || '';
                const { stripped } = stripCountryCodeForRetry(rawPh);
                const retryPhone = stripped || rawPh;
                const resolvedEntityBiz =
                  orig.businessName &&
                  !/^[\d\s()+.-]+$/.test(orig.businessName) &&
                  !orig.businessName.includes('·')
                    ? orig.businessName
                    : '';
                const retryBiz = parsed.businessName || resolvedEntityBiz;
                const displayLabel = [retryBiz, retryPhone].filter(Boolean).join(' · ') || rawLines[rowIdx];

                const retried = await runFinderTask(
                  retryBiz,
                  retryPhone,
                  parsed.inlineCandidates,
                  true,
                  displayLabel,
                  rawLines[rowIdx],
                  rowIdx
                );

                // Update exact row in place if pass 2 resolved URL or richer profile info
                if (isFinderFound(retried) || (!orig.url && Boolean(retried.url)) || (!orig.mapsUrl && Boolean(retried.mapsUrl))) {
                  resultsByIndex[rowIdx] = {
                    ...retried,
                    rowIndex: rowIdx,
                    rawInput: rawLines[rowIdx],
                    queryBusinessName: parsed.businessName || orig.queryBusinessName || '',
                    queryPhone: parsed.phone || orig.queryPhone || '',
                  };
                }
                retryDone++;
                setProgressPct(75 + Math.round((retryDone / failedIndices.length) * 23));
                setProgressText(`Pass 2/2: Auto-retrying missed ${retryDone} of ${failedIndices.length} in-place (${displayLabel})...`);
              }
            };

            setProgressText(`Pass 2/2: Auto-retrying ${failedIndices.length} missed/failed entry(s) in-place...`);
            await Promise.all(Array.from({ length: pass2Concurrency }, () => pass2Worker()));
            setFinderResults([...resultsByIndex]);
          }

          setProgressPct(100);
          const finalRows = [...resultsByIndex];
          const foundRows = finalRows.filter((r) => isFinderFound(r));
          if (autoSave && foundRows.length) {
            await onSaveRecords(
              foundRows.slice(0, effBatch).map((r) => ({
                title: r.businessName || r.title || r.url,
                url: r.url,
                sourceUrl: r.url,
                category: 'Business Research',
                tags: [r.confidence],
                verificationStatus: 'unverified',
                toolId: 'business-website-finder',
              }))
            );
          }
          const foundCount = foundRows.length;
          await onRecordRun(
            `Searched ${finalRows.length} business(es) (2-pass auto-retry) — found ${foundCount} official website(s)`
          );
          onNotify(
            `Completed ${finalRows.length} exact row(s): ${foundCount} website(s) found (${finalRows.length - foundCount} missed).`
          );
          return;
        }

        if (toolId === 'business-contact-research') {
          const rawUrl = contactCrawlerUrl.trim();
          if (!rawUrl) {
            throw new Error('Enter a company website URL to crawl for public contacts.');
          }
          setProgressText(`Crawling team, contact, about & legal pages for ${rawUrl}...`);
          const res = await fetch('/api/crawl-business-profile', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: rawUrl, mode: 'contacts' }),
          });
          const data = await res.json();
          if (!res.ok || !data.ok || !data.report) {
            throw new Error(data.error || 'Failed to crawl company contacts');
          }
          const report: BusinessContactResearchReport = data.report;
          setContactResearchReport(report);
          await onRecordRun(
            `Crawled ${report.scannedPages.length} page(s) for contacts (${report.discoveredEmails.length} email(s), ${report.discoveredContacts.length} contact(s))`
          );
          onNotify(`Extracted ${report.discoveredEmails.length} public email(s) & ${report.discoveredContacts.length} team contact(s).`);
          return;
        }

        if (toolId === 'csv-importer') {
          const parsed = csvParsed || parseCsvText(textInput);
          if (!parsed.rows.length) throw new Error('Upload or paste a non-empty CSV dataset.');
          setCsvParsed(parsed);
          const toSave = parsed.rows.map((row, idx) => ({
            title: (colMap.title ? row[colMap.title] : '') || Object.values(row)[0] || `Imported Row ${idx + 1}`,
            url: colMap.url ? row[colMap.url] || '' : '',
            sourceUrl: colMap.sourceUrl ? row[colMap.sourceUrl] || 'csv-import' : 'csv-import',
            category: 'Data Management' as const,
            tags: colMap.tags && row[colMap.tags] ? [row[colMap.tags]] : ['csv-import'],
            verificationStatus: 'imported' as const,
            toolId: 'csv-importer',
            details: row,
          }));
          await onSaveRecords(toSave);
          setImportedBatch(toSave);
          await onRecordRun(`Imported ${toSave.length} row(s) from CSV`);
          return;
        }

        if (toolId === 'csv-exporter') {
          if (!workspaceRecords.length) throw new Error('Data Workspace has no records to export.');
          if (exportFormat === 'csv') {
            triggerFileDownload('bikash-custom-export.csv', exportOutputText, 'text/csv;charset=utf-8');
          } else {
            triggerFileDownload('bikash-custom-export.txt', exportOutputText, 'text/plain');
          }
          await onRecordRun(`Exported ${workspaceRecords.length} record(s) as ${exportFormat.toUpperCase()}`);
          onNotify(`Downloaded ${exportFormat.toUpperCase()} export.`);
          return;
        }

        if (toolId === 'excel-data-cleaner') {
          const parsed = parseCsvText(textInput);
          if (!parsed.rows.length) throw new Error('Paste CSV or upload a file to clean.');
          const cleaned = cleanSpreadsheetRows(parsed.rows, cleanOptions);
          setCleanedSheet(cleaned);
          await onRecordRun(
            `Cleaned ${cleaned.cleanedRows.length} rows (removed ${cleaned.removedBlanks} blank, ${cleaned.removedDuplicates} duplicate)`,
            cleaned.removedDuplicates
          );
          onNotify('Spreadsheet dataset cleaned.');
          return;
        }

        if (toolId === 'data-formatter') {
          const lines = textInput.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
          if (!lines.length) throw new Error('Enter values (one per line) to format.');
          const formatted = lines.map((l) => ({
            original: l,
            formatted: formatDataValue(l, formatType, formatRule),
          }));
          setFormattedRows(formatted);
          await onRecordRun(`Formatted ${formatted.length} ${formatType} value(s)`);
          onNotify(`Formatted ${formatted.length} value(s).`);
          return;
        }

        if (toolId === 'data-validator') {
          if (validatorMode === 'urls') {
            if (!validatorUrlInput.trim()) {
              throw new Error('Enter one or more URLs (one per line) to validate.');
            }
            const res = validateUrlList(validatorUrlInput);
            setUrlValidationReport(res);
            setValidationReport([]);
            await onRecordRun(`Validated ${res.total} URL(s); flagged ${res.flaggedCount} issue(s)`, res.duplicateCount);
            onNotify(`Validated ${res.total} URL(s): ${res.validCount} clean, ${res.flaggedCount} flagged.`);
            return;
          }
          if (!workspaceRecords.length) throw new Error('No workspace records available to validate.');
          const report = workspaceRecords.map((r) => ({
            id: r.id,
            title: r.title,
            ...validateWorkspaceRecord(r),
          }));
          setUrlValidationReport(null);
          setValidationReport(report);
          const invalidCount = report.filter((r) => !r.valid).length;
          await onRecordRun(`Validated ${report.length} record(s); flagged ${invalidCount} issue(s)`);
          onNotify(`Validation finished: ${report.length - invalidCount} valid, ${invalidCount} flagged.`);
          return;
        }

        if (toolId === 'bulk-url-checker') {
          const rawUrls = textInput
            .split(/\r?\n/)
            .map((s) => s.trim())
            .filter(Boolean);
          const urls = activeSettings.automation?.autoRemoveDuplicates ? Array.from(new Set(rawUrls)) : rawUrls;
          if (!urls.length) throw new Error('Enter one or more URLs (one per line) to check.');
          const allResults: typeof bulkStatusResults = [];
          const chunkSize = Math.max(10, Math.min(100, effBatch));
          for (let i = 0; i < urls.length; i += chunkSize) {
            const batch = urls.slice(i, i + chunkSize);
            const done = Math.min(i + chunkSize, urls.length);
            setProgressPct(Math.round((done / urls.length) * 95));
            setProgressText(`Checking ${i + 1}–${done} of ${urls.length} URL(s)...`);
            const res = await fetch('/api/check-urls', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ urls: batch }),
            });
            const data = await res.json();
            if (!res.ok || !data.ok) throw new Error(data.error || 'Bulk URL check failed');
            allResults.push(...data.results);
          }
          setProgressPct(100);
          setBulkStatusResults(allResults);
          await onRecordRun(`Checked HTTP status for ${allResults.length} URL(s)`);
          onNotify(`Checked ${allResults.length} URL(s).`);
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

  const [validatorStatusMode, setValidatorStatusMode] = useState<'all' | 'flagged' | 'valid'>('all');

  const filteredValidation = useMemo(() => {
    const q = validatorSearch.trim().toLowerCase();
    return validationReport.filter((item) => {
      if (validatorStatusMode === 'flagged' && item.valid) return false;
      if (validatorStatusMode === 'valid' && !item.valid) return false;
      if (validatorFilter === 'flagged' && item.valid) return false;
      if (
        q &&
        !item.title.toLowerCase().includes(q) &&
        !item.issues.join(' ').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [validationReport, validatorFilter, validatorStatusMode, validatorSearch]);

  if (toolId === 'social-profile-organizer') {
    return (
      <SocialProfileOrganizerTool
        settings={activeSettings}
        onOpenSettings={onOpenSettings}
        onSaveRecords={onSaveRecords}
        onRecordRun={onRecordRun}
        onNotify={onNotify}
        guardRun={guardRun}
      />
    );
  }

  if (toolId === 'review-finder') {
    return (
      <ReviewFinderTool
        settings={activeSettings}
        onOpenSettings={onOpenSettings}
        onSaveRecords={onSaveRecords}
        onRecordRun={onRecordRun}
        onNotify={onNotify}
        guardRun={guardRun}
      />
    );
  }

  if (toolId === 'gmaps-business-extractor') {
    return (
      <GmapsExtractorTool
        settings={activeSettings}
        onOpenSettings={onOpenSettings}
        onSaveRecords={onSaveRecords}
        onRecordRun={onRecordRun}
        onNotify={onNotify}
        guardRun={guardRun}
      />
    );
  }

  if (toolId === 'linkedin-mail-hunter' || toolId === 'mail-hunter') {
    return (
      <MailHunterTools
        toolId={toolId}
        settings={activeSettings}
        onOpenSettings={onOpenSettings}
        onSaveRecords={onSaveRecords}
        onRecordRun={onRecordRun}
        onNotify={onNotify}
        guardRun={guardRun}
      />
    );
  }

  if (toolId === 'totp-2fa-analyzer') {
    return (
      <TotpAnalyzerTool
        onNotify={onNotify}
        onRecordRun={onRecordRun}
        guardRun={guardRun}
      />
    );
  }

  if (toolId === 'business-contact-research') {
    return (
      <BusinessLinkHunterTool
        toolId={toolId}
        settings={activeSettings}
        onOpenSettings={onOpenSettings}
        onSaveRecords={onSaveRecords}
        onRecordRun={onRecordRun}
        onNotify={onNotify}
        guardRun={guardRun}
      />
    );
  }

  const supportsAiMode =
    toolId === 'business-info-collector' || toolId === 'business-website-finder';

  const bizHeroMetaMap: Record<
    string,
    { category: string; title: string; description: string; gradientClass: string; iconBgClass: string; emptyVariant: 'link' | 'sheet' | 'globe' | 'bolt' }
  > = {
    'business-info-collector': {
      category: 'Business Research',
      title: 'Business Information Collector',
      description: 'Crawl company websites or Google Maps URLs into 19 structured lead fields.',
      gradientClass: 'from-[#07379b] via-[#1c40e0] to-[#0284c7]',
      iconBgClass: 'from-[#38bdf8] via-[#2563eb] to-[#7c3aed]',
      emptyVariant: 'globe',
    },
    'business-website-finder': {
      category: 'Business Research',
      title: 'Website Finder',
      description: 'Locate official business websites from phone numbers, names, or direct URLs.',
      gradientClass: 'from-[#0c4a6e] via-[#1d4ed8] to-[#4f46e5]',
      iconBgClass: 'from-[#06b6d4] via-[#3b82f6] to-[#8b5cf6]',
      emptyVariant: 'globe',
    },
    'csv-importer': {
      category: 'Data Management',
      title: 'CSV Importer',
      description: 'Upload or paste CSV spreadsheets, map columns, preview in Excel sheet, and import.',
      gradientClass: 'from-[#065f46] via-[#0e7490] to-[#1d4ed8]',
      iconBgClass: 'from-[#10b981] via-[#06b6d4] to-[#2563eb]',
      emptyVariant: 'sheet',
    },
    'csv-exporter': {
      category: 'Data Management',
      title: 'CSV Exporter',
      description: 'Filter workspace records, choose columns, preview in Excel sheet, and export CSV/TXT.',
      gradientClass: 'from-[#0f766e] via-[#0284c7] to-[#2563eb]',
      iconBgClass: 'from-[#14b8a6] via-[#0ea5e9] to-[#6366f1]',
      emptyVariant: 'sheet',
    },
    'excel-data-cleaner': {
      category: 'Data Management',
      title: 'Excel Data Cleaner',
      description: 'Remove blank rows, trim whitespace, standardize text case, and deduplicate sheets.',
      gradientClass: 'from-[#064e3b] via-[#059669] to-[#0284c7]',
      iconBgClass: 'from-[#34d399] via-[#10b981] to-[#06b6d4]',
      emptyVariant: 'sheet',
    },
    'data-formatter': {
      category: 'Data Management',
      title: 'Data Formatter',
      description: 'Standardize bulk phones, URLs, business names, and street addresses in one click.',
      gradientClass: 'from-[#312e81] via-[#4f46e5] to-[#0284c7]',
      iconBgClass: 'from-[#818cf8] via-[#6366f1] to-[#06b6d4]',
      emptyVariant: 'bolt',
    },
    'data-validator': {
      category: 'Data Management',
      title: 'Data Validator',
      description: 'Audit bulk URLs or workspace records for syntax, HTTPS, duplicates, and missing fields.',
      gradientClass: 'from-[#4c1d95] via-[#6d28d9] to-[#0e7490]',
      iconBgClass: 'from-[#a855f7] via-[#7c3aed] to-[#22d3ee]',
      emptyVariant: 'sheet',
    },
    'bulk-url-checker': {
      category: 'Data Management',
      title: 'Bulk URL Checker',
      description: 'Probe unlimited public URLs for live HTTP status, reachability, and latency.',
      gradientClass: 'from-[#1e3a8a] via-[#2563eb] to-[#7c3aed]',
      iconBgClass: 'from-[#38bdf8] via-[#2563eb] to-[#c084fc]',
      emptyVariant: 'link',
    },
  };

  const bizHero = bizHeroMetaMap[toolId];
  const countLines = (s: string) => s.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).length;
  const bizHasAnyResults =
    (toolId === 'business-info-collector' && (bizCollectorBulkReports.length > 0 || Boolean(bizCollectorReport))) ||
    (toolId === 'business-website-finder' && finderResults.length > 0) ||
    (toolId === 'csv-importer' && (Boolean(csvParsed?.rows?.length) || importedBatch.length > 0)) ||
    (toolId === 'csv-exporter' && filteredExportRecords.length > 0) ||
    (toolId === 'excel-data-cleaner' && Boolean(cleanedSheet)) ||
    (toolId === 'data-formatter' && formattedRows.length > 0) ||
    (toolId === 'data-validator' && (validationReport.length > 0 || Boolean(urlValidationReport))) ||
    (toolId === 'bulk-url-checker' && bulkStatusResults.length > 0);

  const handleClearSimpleTool = () => {
    setError('');
    if (toolId === 'business-info-collector') {
      setBizCollectorUrl('');
      setBizCollectorReport(null);
      setBizCollectorBulkReports([]);
    } else if (toolId === 'business-website-finder') {
      setFinderBulkInput('');
      setFinderResults([]);
      setFinderStatusFilter('all');
    } else if (toolId === 'csv-importer') {
      setTextInput('');
      setCsvParsed(null);
      setImportedBatch([]);
    } else if (toolId === 'excel-data-cleaner') {
      setTextInput('');
      setCleanedSheet(null);
    } else if (toolId === 'data-formatter') {
      setTextInput('');
      setFormattedRows([]);
    } else if (toolId === 'data-validator') {
      setValidatorUrlInput('');
      setUrlValidationReport(null);
      setValidationReport([]);
    } else if (toolId === 'bulk-url-checker') {
      setTextInput('');
      setBulkStatusResults([]);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      {bizHero && (
        <CosmicToolHero
          toolId={toolId}
          category={bizHero.category}
          title={bizHero.title}
          description={bizHero.description}
          gradientClass={bizHero.gradientClass}
          iconBgClass={bizHero.iconBgClass}
        />
      )}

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
          toolId={toolId}
          settings={activeSettings}
          initialQuery={
            toolId === 'business-info-collector'
              ? bizCollectorUrl
              : finderBulkInput
          }
          onSaveRecords={onSaveRecords}
          onRecordRun={onRecordRun}
          onNotify={onNotify}
          onOpenSettings={onOpenSettings}
          guardRun={guardRun}
        />
      ) : (
        <>
      {/* 9. Business Info Collector (Leadership + Company Profile & Google Maps Crawler) */}
      {toolId === 'business-info-collector' && (
        <CosmicSectionCard
          icon={<Globe className="w-5 h-5" />}
          title="Company Website or Google Maps URL(s)"
          rightSlot={
            <button
              type="button"
              onClick={() => setBizCollectorUrl('https://www.iana.org\nhttps://stripe.com')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold text-cyan-100 bg-[#0b1644]/90 border border-cyan-400/50 hover:border-cyan-200 hover:bg-cyan-500/20 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-cyan-300" />
              <span>Load Sample URL(s)</span>
            </button>
          }
        >
          <div className="relative">
            <textarea
              rows={4}
              value={bizCollectorUrl}
              onChange={(e) => setBizCollectorUrl(e.target.value)}
              placeholder={"Paste one or multiple Company Website / Google Maps URLs (one per line):\nhttps://stripe.com\nhttps://www.iana.org"}
              className="w-full px-3.5 py-2.5 pb-8 rounded-xl border border-cyan-400/45 bg-[#040924] text-white font-mono placeholder:text-slate-400/90"
            />
            <div className="absolute right-2.5 bottom-2.5">
              <CosmicTextareaCounter count={countLines(bizCollectorUrl)} unit="URLs" />
            </div>
          </div>
        </CosmicSectionCard>
      )}

      {/* 10. Website Finder (Unified Single Search Box — Names, Phones, +1 Auto-Strip, or Direct URLs) */}
      {toolId === 'business-website-finder' && (
        <CosmicSectionCard
          icon={<Globe className="w-5 h-5" />}
          title="Search Box (Phones, Business Names, or URLs)"
          rightSlot={
            <button
              type="button"
              onClick={() => {
                setFinderBulkInput('(940) 452-2004\n13253201596\nBlue Bottle Coffee\nCentral Austin Dermatology +1 512-450-1001');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold text-cyan-100 bg-[#0b1644]/90 border border-cyan-400/50 hover:border-cyan-200 hover:bg-cyan-500/20 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-cyan-300" />
              <span>Load Sample Batch</span>
            </button>
          }
        >
          <div className="relative">
            <textarea
              value={finderBulkInput}
              onChange={(e) => setFinderBulkInput(e.target.value)}
              rows={5}
              placeholder={'(940) 452-2004\n13253201596\nAngelo Roofing LLC 501-271-1647\nBlue Bottle Coffee\n(Paste unlimited phones, business names, Name+Phone, or URLs — one per line)'}
              className="w-full px-3.5 py-2.5 pb-8 rounded-xl border border-cyan-400/45 bg-[#040924] text-white font-mono placeholder:text-slate-400/90"
            />
            <div className="absolute right-2.5 bottom-2.5">
              <CosmicTextareaCounter count={countLines(finderBulkInput)} unit="Items" />
            </div>
          </div>
        </CosmicSectionCard>
      )}

      {/* 11. Business Contact Research (Automated 23-Field Contact & Dept Crawler) */}
      {toolId === 'business-contact-research' && (
        <div className="space-y-2.5 p-3.5 rounded-2xl border border-indigo-200/80 dark:border-indigo-900/50 bg-slate-50 dark:bg-slate-900/60">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <label className="font-semibold text-slate-700 dark:text-slate-200">
              Company Website URL (Crawls Homepage, Team, Leadership & Contact pages)
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setContactCrawlerUrl('https://www.iana.org')}
                className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Load Sample URL
              </button>
              {contactCrawlerUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setContactCrawlerUrl('');
                    setContactResearchReport(null);
                  }}
                  className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                >
                  <Eraser className="w-3 h-3" /> Clear
                </button>
              )}
            </div>
          </div>
          <input
            type="url"
            value={contactCrawlerUrl}
            onChange={(e) => setContactCrawlerUrl(e.target.value)}
            placeholder="https://company-website.com"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
          />
        </div>
      )}

      {/* 13. CSV Importer */}
      {toolId === 'csv-importer' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3 flex-wrap">
              <input type="file" accept=".csv,.txt" onChange={handleCsvFileUpload} />
              <button
                type="button"
                onClick={() =>
                  syncCsvState(
                    'Company,Website,Source,Industry\nAcme Labs,https://example.com,https://example.com/about,Software\nNorthwind Co,https://example.org,https://example.org/contact,Logistics'
                  )
                }
                className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Load Sample CSV
              </button>
            </div>
            {textInput && (
              <button
                type="button"
                onClick={() => {
                  setTextInput('');
                  setCsvParsed(null);
                  setImportedBatch([]);
                }}
                className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
              >
                <Eraser className="w-3 h-3" /> Clear CSV Box
              </button>
            )}
          </div>
          <textarea
            value={textInput}
            onChange={(e) => syncCsvState(e.target.value)}
            rows={4}
            placeholder="Or paste bulk CSV content here..."
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono"
          />
          {csvParsed && csvParsed.headers.length > 0 && (() => {
            const q = csvSearchQuery.trim().toLowerCase();
            const filteredCsvRows = csvParsed.rows.filter((r) =>
              !q || csvParsed.headers.some((h) => String(r[h] || '').toLowerCase().includes(q))
            );
            return (
              <div className="space-y-2">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  {(['title', 'url', 'sourceUrl', 'tags'] as const).map((field) => (
                    <div key={field}>
                      <label className="block font-semibold mb-1 capitalize">{field} Column</label>
                      <select
                        value={colMap[field]}
                        onChange={(e) => setColMap({ ...colMap, [field]: e.target.value })}
                        className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                      >
                        <option value="">(None)</option>
                        {csvParsed.headers.map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
                <div className="ext-extra-filter-bar flex items-center gap-2 flex-wrap">
                  <input
                    type="text"
                    value={csvSearchQuery}
                    onChange={(e) => setCsvSearchQuery(e.target.value)}
                    placeholder="Filter CSV rows..."
                    className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  />
                  {csvSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setCsvSearchQuery('')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 cursor-pointer"
                    >
                      <X className="w-3 h-3" /> Clear Filter
                    </button>
                  )}
                </div>
                <CosmicResultsShell totalCount={filteredCsvRows.length} unit="Rows" title="CSV Preview Sheet">
                  <div className="flex items-center justify-end gap-2 flex-wrap">
                    <CopyButton
                      label="Copy for Excel"
                      getText={() =>
                        toExcelTsv(
                          csvParsed.headers,
                          filteredCsvRows.map((r) => csvParsed.headers.map((h) => r[h] || ''))
                        )
                      }
                      onCopied={onNotify}
                    />
                  </div>
                  <ThemedExcelSheet
                    sheetName="CSV Import Preview"
                    columns={csvParsed.headers.map((h) => ({ key: h, label: h, mono: /url|link|website/i.test(h), isUrl: /url|link|website/i.test(h) }))}
                    rows={filteredCsvRows.map((r) => {
                      const obj: Record<string, string> = {};
                      csvParsed.headers.forEach((h) => { obj[h] = r[h] || ''; });
                      return obj;
                    })}
                    onNotify={onNotify}
                  />
                </CosmicResultsShell>
              </div>
            );
          })()}
        </div>
      )}

      {/* 14. CSV Exporter */}
      {toolId === 'csv-exporter' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="font-semibold">Format:</span>
              {(['csv', 'txt'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setExportFormat(fmt)}
                  className={`px-3 py-1 rounded-md font-semibold uppercase cursor-pointer ${
                    exportFormat === fmt
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
            {exportOutputText && (
              <div className="flex items-center gap-2 flex-wrap">
                <CopyButton
                  label="Copy for Excel"
                  getText={() =>
                    toExcelTsv(
                      exportCols,
                      filteredExportRecords.map((r) =>
                        exportCols.map((c) => {
                          if (c === 'tags') return r.tags.join('; ');
                          return r[c as keyof WorkspaceRecord] ?? '';
                        })
                      )
                    )
                  }
                  onCopied={onNotify}
                />
                <CopyButton
                  label={`Copy ${exportFormat.toUpperCase()} Output`}
                  getText={() => exportOutputText}
                  onCopied={onNotify}
                />
              </div>
            )}
          </div>
          <div className="ext-extra-filter-bar flex items-center gap-2 flex-wrap">
            <select
              value={exportCategoryFilter}
              onChange={(e) => setExportCategoryFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            >
              <option value="All">All Categories ({workspaceRecords.length})</option>
              <option value="Link Research">Link Research</option>
              <option value="Website Research">Website Research</option>
              <option value="Business Research">Business Research</option>
              <option value="Data Management">Data Management</option>
            </select>
            <input
              type="text"
              value={exportSearchQuery}
              onChange={(e) => setExportSearchQuery(e.target.value)}
              placeholder="Filter records before export or copy..."
              className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            />
            {(exportSearchQuery || exportCategoryFilter !== 'All') && (
              <button
                type="button"
                onClick={() => {
                  setExportSearchQuery('');
                  setExportCategoryFilter('All');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 cursor-pointer"
              >
                <X className="w-3 h-3" /> Clear Filter
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-3">
            {['id', 'title', 'url', 'sourceUrl', 'category', 'tags', 'verificationStatus', 'collectedAt'].map(
              (col) => (
                <label key={col} className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={exportCols.includes(col)}
                    onChange={(e) => {
                      if (e.target.checked) setExportCols([...exportCols, col]);
                      else setExportCols(exportCols.filter((c) => c !== col));
                    }}
                  />
                  <span className="font-mono">{col}</span>
                </label>
              )
            )}
          </div>
          <div className="text-slate-500">
            Selected for export or copy: {filteredExportRecords.length} of {workspaceRecords.length} workspace record(s).
          </div>
          {filteredExportRecords.length > 0 && (
            <CosmicResultsShell totalCount={filteredExportRecords.length} unit="Records" title="Export Preview Sheet">
              <ThemedExcelSheet
                sheetName="Workspace Export"
                columns={exportCols.map((c) => ({
                  key: c,
                  label: c,
                  mono: c === 'id' || c === 'url' || c === 'sourceUrl',
                  isUrl: c === 'url' || c === 'sourceUrl',
                }))}
                rows={filteredExportRecords.map((r) => {
                  const obj: Record<string, string> = {};
                  exportCols.forEach((c) => {
                    obj[c] = c === 'tags' ? r.tags.join('; ') : String(r[c as keyof WorkspaceRecord] ?? '');
                  });
                  return obj;
                })}
                maxHeightClass="max-h-60"
                onNotify={onNotify}
              />
            </CosmicResultsShell>
          )}
        </div>
      )}

      {/* 15. Excel Data Cleaner */}
      {toolId === 'excel-data-cleaner' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3 flex-wrap">
              <input type="file" accept=".csv,.txt" onChange={handleCsvFileUpload} />
              <button
                type="button"
                onClick={() =>
                  setTextInput(
                    'Name,Website,City\n  acme   corp ,https://example.com,  new york \n,,\n  acme   corp ,https://example.com,  new york \nBeta LLC,,boston'
                  )
                }
                className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Load Messy Sample Data
              </button>
            </div>
            {textInput && (
              <button
                type="button"
                onClick={() => {
                  setTextInput('');
                  setCleanedSheet(null);
                }}
                className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
              >
                <Eraser className="w-3 h-3" /> Clear Box
              </button>
            )}
          </div>
          <textarea
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            rows={4}
            placeholder="Paste bulk CSV / tabular data..."
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono"
          />
          <div className="flex flex-wrap gap-3 items-center">
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={cleanOptions.removeBlanks}
                onChange={(e) =>
                  setCleanOptions({ ...cleanOptions, removeBlanks: e.target.checked })
                }
              />
              Remove Blank Rows
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={cleanOptions.trimWhitespace}
                onChange={(e) =>
                  setCleanOptions({ ...cleanOptions, trimWhitespace: e.target.checked })
                }
              />
              Trim Whitespace
            </label>
            <select
              value={cleanOptions.standardizeCase}
              onChange={(e) =>
                setCleanOptions({
                  ...cleanOptions,
                  standardizeCase: e.target.value as 'none' | 'title' | 'lower',
                })
              }
              className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            >
              <option value="none">Keep Original Case</option>
              <option value="title">Title Case Text</option>
              <option value="lower">Lowercase Text</option>
            </select>
            <input
              type="text"
              value={cleanOptions.dedupeByKey}
              onChange={(e) =>
                setCleanOptions({ ...cleanOptions, dedupeByKey: e.target.value })
              }
              placeholder="Dedupe column name (e.g. Website)"
              className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            />
          </div>
        </div>
      )}

      {/* 16. Data Formatter */}
      {toolId === 'data-formatter' && (
        <div className="space-y-3">
          <div className="flex flex-wrap justify-between gap-2 items-center">
            <div className="flex flex-wrap gap-2 items-center">
              <select
                value={formatType}
                onChange={(e) =>
                  setFormatType(e.target.value as 'phone' | 'url' | 'business' | 'address')
                }
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              >
                <option value="phone">Phone Numbers</option>
                <option value="url">URLs</option>
                <option value="business">Business Names</option>
                <option value="address">Street Addresses</option>
              </select>
              {formatType === 'phone' && (
                <select
                  value={formatRule}
                  onChange={(e) => setFormatRule(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                >
                  <option value="standard">(XXX) XXX-XXXX</option>
                  <option value="e164">E.164 (+1...)</option>
                  <option value="digits-only">Digits Only</option>
                </select>
              )}
              <button
                type="button"
                onClick={() =>
                  setTextInput(
                    formatType === 'phone'
                      ? '415-555-0192\n(212) 555 0144\n650.555.0188'
                      : formatType === 'business'
                      ? 'acme technologies llc\nnorthwind holdings inc'
                      : formatType === 'address'
                      ? '1200 market st\n450 park ave'
                      : 'https://Example.com/path/?utm_source=x\niana.org/'
                  )
                }
                className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Load Sample
              </button>
            </div>
            {textInput && (
              <button
                type="button"
                onClick={() => {
                  setTextInput('');
                  setFormattedRows([]);
                }}
                className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
              >
                <Eraser className="w-3 h-3" /> Clear Box
              </button>
            )}
          </div>
          <textarea
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            rows={4}
            placeholder="Enter bulk values (one per line)..."
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono"
          />
        </div>
      )}

      {/* 17. Data Validator (Direct Bulk URLs + Workspace Audit) */}
      {toolId === 'data-validator' && (
        <div className="space-y-3">
          <CosmicModePillSwitch
            value={validatorMode}
            onChange={setValidatorMode}
            options={[
              { id: 'urls', label: 'Bulk URL Validator', icon: <Layers className="w-4 h-4" /> },
              { id: 'workspace', label: `Workspace Audit (${workspaceRecords.length})`, icon: <Database className="w-4 h-4 text-amber-300" /> },
            ]}
          />

          <CosmicSectionCard
            icon={<ShieldCheck className="w-5 h-5" />}
            title={validatorMode === 'urls' ? 'Paste URLs to Validate' : 'Workspace Audit Scope'}
            rightSlot={
              validatorMode === 'urls' ? (
                <button
                  type="button"
                  onClick={() =>
                    setValidatorUrlInput(
                      'https://example.com\nhttp://iana.org\nhttps://example.com/pricing?utm_source=ads\nexample.org/invalid-no-scheme\nhttps://example.com'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold text-cyan-100 bg-[#0b1644]/90 border border-cyan-400/50 hover:border-cyan-200 hover:bg-cyan-500/20 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-cyan-300" />
                  <span>Load Sample URLs</span>
                </button>
              ) : undefined
            }
          >
            {validatorMode === 'urls' ? (
              <div className="relative">
                <textarea
                  value={validatorUrlInput}
                  onChange={(e) => setValidatorUrlInput(e.target.value)}
                  rows={5}
                  placeholder={'Paste URLs (one per line) to validate syntax, HTTPS scheme, duplicates & tracking parameters...\nhttps://example.com'}
                  className="w-full px-3.5 py-2.5 pb-8 rounded-xl border border-cyan-400/45 bg-[#040924] text-white font-mono placeholder:text-slate-400/90"
                />
                <div className="absolute right-2.5 bottom-2.5">
                  <CosmicTextareaCounter count={countLines(validatorUrlInput)} unit="URLs" />
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-[#040924] border border-cyan-400/35 text-cyan-100/90">
                Bulk-audits all <strong>{workspaceRecords.length}</strong> workspace record(s) for valid URLs, required titles, source attribution, and verification status.
              </div>
            )}
          </CosmicSectionCard>
        </div>
      )}

      {/* 18. Bulk URL Checker */}
      {toolId === 'bulk-url-checker' && (
        <CosmicSectionCard
          icon={<Link2 className="w-5 h-5" />}
          title="Paste Public URLs to Probe"
          rightSlot={
            <button
              type="button"
              onClick={() =>
                setTextInput(
                  'https://example.com\nhttps://www.iana.org\nhttps://nonexistent-domain-xyz-9991.invalid'
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold text-cyan-100 bg-[#0b1644]/90 border border-cyan-400/50 hover:border-cyan-200 hover:bg-cyan-500/20 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-cyan-300" />
              <span>Load Sample URLs</span>
            </button>
          }
        >
          <div className="relative">
            <textarea
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              rows={5}
              placeholder={'https://example.com\nhttps://www.iana.org'}
              className="w-full px-3.5 py-2.5 pb-8 rounded-xl border border-cyan-400/45 bg-[#040924] text-white font-mono placeholder:text-slate-400/90"
            />
            <div className="absolute right-2.5 bottom-2.5">
              <CosmicTextareaCounter count={countLines(textInput)} unit="URLs" />
            </div>
          </div>
        </CosmicSectionCard>
      )}

      {/* Glowing Gradient Execute CTA Row */}
      <CosmicActionRow
        loading={loading}
        loadingLabel={progressText || 'Searching...'}
        primaryLabel={
          toolId === 'business-info-collector'
            ? 'Run & Collect Business Info'
            : toolId === 'business-contact-research'
            ? 'Crawl Company Contacts'
            : toolId === 'business-website-finder'
            ? 'Find Business Websites'
            : toolId === 'csv-importer'
            ? 'Import CSV to Workspace'
            : toolId === 'csv-exporter'
            ? 'Export Selected Records'
            : toolId === 'excel-data-cleaner'
            ? 'Clean Spreadsheet Data'
            : toolId === 'data-formatter'
            ? 'Format Bulk Values'
            : toolId === 'data-validator'
            ? validatorMode === 'urls' ? 'Validate URLs' : 'Audit Workspace'
            : toolId === 'bulk-url-checker'
            ? 'Check Bulk URLs'
            : 'Execute'
        }
        onPrimary={handleRun}
        onClear={handleClearSimpleTool}
        showClear={Boolean(bizHero) && toolId !== 'csv-exporter'}
        clearLabel="Clear All"
        extraActions={
          toolId === 'business-website-finder' &&
          finderResults.some((r) => {
            if (!r.url) return true;
            const c = String(r.confidence || '').toLowerCase();
            return !((r.status >= 200 && r.status < 400) || c.includes('verified') || c.includes('strong') || c.includes('partial') || c.includes('reachable'));
          }) ? (
            <button
              type="button"
              disabled={loading}
              onClick={async () => {
                setError('');
                setLoading(true);
                try {
                  await guardRun(async () => {
                    const isFinderFound = (r?: (typeof finderResults)[number] | null) => {
                      if (!r || !r.url) return false;
                      const c = String(r.confidence || '').toLowerCase();
                      return (
                        (r.status >= 200 && r.status < 400) ||
                        c.includes('verified') ||
                        c.includes('strong') ||
                        c.includes('partial') ||
                        c.includes('reachable')
                      );
                    };

                    const failedIndices: number[] = [];
                    finderResults.forEach((r, idx) => {
                      if (!isFinderFound(r)) failedIndices.push(idx);
                    });

                    if (!failedIndices.length) {
                      onNotify('No failed entries available to retry.');
                      return;
                    }

                    const updated = [...finderResults];
                    let done = 0;
                    let cursor = 0;
                    const worker = async () => {
                      while (cursor < failedIndices.length) {
                        const rowIdx = failedIndices[cursor++];
                        const orig = updated[rowIdx];
                        const parsedOrig = orig.rawInput ? parseWebsiteFinderInputLine(orig.rawInput, '') : null;
                        const rawPh = parsedOrig?.phone || orig.queryPhone || orig.matchedPhone || (/^\+?[\d()\s.\-]{7,18}$/.test(orig.businessName) ? orig.businessName : '');
                        const { stripped, wasStripped } = stripCountryCodeForRetry(rawPh);
                        const retryPhone = stripped || rawPh;
                        const qBiz =
                          parsedOrig?.businessName ||
                          orig.queryBusinessName ||
                          (!/^[\d\s()+.-]+$/.test(orig.businessName) && !orig.businessName.includes('·') ? orig.businessName : '');

                        setProgressPct(Math.round(((done + 1) / failedIndices.length) * 100));
                        setProgressText(
                          `Retrying row #${(orig.rowIndex ?? rowIdx) + 1} (${done + 1} / ${failedIndices.length}: ${wasStripped ? `stripped +1 -> ${retryPhone}` : retryPhone || qBiz})...`
                        );
                        try {
                          const resp = await fetch('/api/find-business-websites', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              businessName: qBiz,
                              phone: retryPhone,
                              deepRetry: true,
                            }),
                          });
                          const data = await resp.json();
                          if (resp.ok && data.ok && Array.isArray(data.results) && data.results.length > 0) {
                            const best =
                              data.results.find((item: (typeof finderResults)[number]) => isFinderFound(item)) ||
                              data.results.find((item: (typeof finderResults)[number]) => Boolean(item.url)) ||
                              data.results[0];
                            if (isFinderFound(best) || (!orig.url && Boolean(best.url)) || (!orig.mapsUrl && Boolean(best.mapsUrl))) {
                              updated[rowIdx] = {
                                ...best,
                                rowIndex: orig.rowIndex ?? rowIdx,
                                rawInput: orig.rawInput,
                                queryBusinessName: parsedOrig?.businessName || orig.queryBusinessName || best.queryBusinessName || '',
                                queryPhone: parsedOrig?.phone || orig.queryPhone || best.queryPhone || '',
                              };
                            }
                          }
                        } catch {
                          // keep original row in-place on retry failure
                        } finally {
                          done++;
                        }
                      }
                    };

                    await Promise.all(Array.from({ length: Math.min(2, failedIndices.length) }, () => worker()));

                    setFinderResults(updated);
                    const nowFound = updated.filter((r) => isFinderFound(r)).length;
                    await onRecordRun(`Retried ${failedIndices.length} failed row(s) in-place — ${nowFound}/${updated.length} website(s) found`);
                    onNotify(`Retry complete (${failedIndices.length} row(s) re-searched in-place) — ${nowFound} of ${updated.length} found.`);
                  });
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Retry failed');
                } finally {
                  setLoading(false);
                  setProgressPct(0);
                  setProgressText('');
                }
              }}
              className="inline-flex items-center gap-2 px-4 py-3 rounded-full font-extrabold text-white bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 disabled:opacity-50 cursor-pointer shadow-[0_0_16px_rgba(245,158,11,0.3)]"
            >
              <RotateCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Retry Failed ({finderResults.filter((r) => {
                if (!r.url) return true;
                const c = String(r.confidence || '').toLowerCase();
                return !((r.status >= 200 && r.status < 400) || c.includes('verified') || c.includes('strong') || c.includes('partial') || c.includes('reachable'));
              }).length})
            </button>
          ) : undefined
        }
      />

      {loading && (
        <ToolProgressBar
          percent={progressPct}
          label={progressText || 'Processing...'}
          active={loading}
          tone="blue"
        />
      )}

      {error && (
        <div className="flex items-start gap-2 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Glowing Empty State Card when no results yet */}
      {bizHero && !loading && !bizHasAnyResults && (
        <CosmicResultsShell
          totalCount={0}
          unit={toolId === 'bulk-url-checker' || toolId === 'data-validator' ? 'URLs' : 'Rows'}
        >
          <CosmicEmptyState
            variant={bizHero.emptyVariant}
            title="No Results Yet"
            subtitle="Run this tool to view results in a themed Excel sheet."
          />
        </CosmicResultsShell>
      )}

      {/* Business Information Collector Report (Leadership + Company Details — Single or Bulk) */}
      {toolId === 'business-info-collector' && (bizCollectorBulkReports.length > 0 || bizCollectorReport) && (() => {
        const reportsList = bizCollectorBulkReports.length > 0
          ? bizCollectorBulkReports
          : bizCollectorReport
          ? [bizCollectorReport]
          : [];
        if (!reportsList.length) return null;

        const formatVal = (val: string, isPhone?: boolean) =>
          isPhone && val && val !== 'Not Found' ? cleanPhone(val) : val || 'Not Found';

        const buildCollectorRowsForReport = (rep: BusinessCollectorReport): Array<[string, string, boolean?]> => {
          const f = rep.fields;
          return [
            ['First Name', f.firstName],
            ['Last Name', f.lastName],
            ['Job Title', f.jobTitle],
            ['Personal Email Address', f.personalEmail],
            ['Personal LinkedIn URL', f.personalLinkedIn],
            ['Personal Phone Number', f.personalPhone, true],
            ['Company Name', f.companyName],
            ['Company Website URL', f.officialWebsite],
            ['Company Email', f.publicBusinessEmail],
            ['Company Address', f.fullAddress],
            ['Company Phone Number', f.phoneNumber, true],
            ['Company LinkedIn URL', f.linkedInCompanyPage],
            ['Company Facebook URL', f.facebookPage],
            ['Company Instagram URL', f.instagramProfile],
            ['Company Twitter URL', f.twitterXProfile],
            ['Business Category', f.businessCategory],
            ['Google Maps Location', f.googleMapsLocation],
            ['Business Description', f.businessDescription],
            ['Operating Hours', f.operatingHours],
          ];
        };

        const headerLabels = buildCollectorRowsForReport(reportsList[0]).map((r) => r[0]);
        const matrixRows = reportsList.map((rep) =>
          buildCollectorRowsForReport(rep).map(([, val, isPhone]) => formatVal(val, isPhone))
        );

        const buildCollectorTsv = () => toExcelTsv(headerLabels, matrixRows);
        const buildCollectorCsv = () =>
          toCsvFromObjects(
            reportsList.map((rep) =>
              buildCollectorRowsForReport(rep).reduce((acc, [label, val, isPhone]) => {
                acc[label] = formatVal(val, isPhone);
                return acc;
              }, {} as Record<string, string>)
            )
          );
        const buildCollectorTxt = () =>
          reportsList
            .map((rep) =>
              buildCollectorRowsForReport(rep)
                .map(([label, val, isPhone]) => `${label}: ${formatVal(val, isPhone)}`)
                .join('\n')
            )
            .join('\n\n----------------------------------------\n\n');

        const saveAllCollectorReports = () =>
          onSaveRecords(
            reportsList.map((rep) => {
              const f = rep.fields;
              return {
                title: f.companyName !== 'Not Found' ? f.companyName : rep.inputUrl,
                url: f.officialWebsite !== 'Not Found' ? f.officialWebsite : rep.inputUrl,
                sourceUrl: rep.inputUrl,
                category: 'Business Research',
                tags: f.businessCategory && f.businessCategory !== 'Not Found' ? [f.businessCategory] : ['business-collector'],
                verificationStatus: 'verified',
                toolId,
                details: f,
              };
            })
          );

        if (reportsList.length > 1) {
          return (
            <div className="space-y-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <strong className="text-sm text-slate-900 dark:text-white">
                    Bulk Collected {reportsList.length} Business Profiles
                  </strong>
                  <div className="text-[11px] text-slate-500">
                    Aligned 19-column Excel / CSV layout matching AI Mode
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <CopyButton label="Copy for Excel" variant="emerald" getText={buildCollectorTsv} onCopied={onNotify} />
                  <button
                    type="button"
                    onClick={() => triggerFileDownload('business-info-collector.csv', buildCollectorCsv(), 'text/csv')}
                    className="ext-extra-export-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerFileDownload('business-info-collector.txt', buildCollectorTxt(), 'text/plain')}
                    className="ext-extra-export-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                  >
                    TXT
                  </button>
                  <button
                    type="button"
                    onClick={saveAllCollectorReports}
                    className="ext-extra-save-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" /> Save Workspace
                  </button>
                </div>
              </div>
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto max-h-96 bg-white dark:bg-[#0B1220]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 dark:bg-slate-900 text-[11px] uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-2 px-3">#</th>
                      {headerLabels.map((h) => (
                        <th key={h} className="py-2 px-3 whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {matrixRows.map((rowVals, rIdx) => (
                      <tr key={rIdx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2 px-3 font-mono text-slate-400">{rIdx + 1}</td>
                        {rowVals.map((val, cIdx) => (
                          <td key={cIdx} className="py-2 px-3 max-w-xs break-words">
                            {val !== 'Not Found' && /^https?:\/\//i.test(val) ? (
                              <a href={val} target="_blank" rel="noopener noreferrer" className="text-blue-600 dark:text-blue-400 hover:underline">
                                {val}
                              </a>
                            ) : (
                              <span className={val !== 'Not Found' ? 'text-slate-900 dark:text-slate-100' : 'text-slate-400'}>{val}</span>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        }

        const primaryReport = reportsList[0];
        const f = primaryReport.fields;
        const rows = buildCollectorRowsForReport(primaryReport);

        return (
          <div className="space-y-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <strong className="text-sm text-slate-900 dark:text-white">
                  {f.companyName !== 'Not Found' ? f.companyName : (f.officialWebsite !== 'Not Found' ? f.officialWebsite : primaryReport.inputUrl)}
                </strong>
                <div className="text-[11px] text-slate-500">
                  {primaryReport.scannedPages.length > 0
                    ? `Scanned ${primaryReport.scannedPages.length} page(s): ${primaryReport.scannedPages.join(' · ')}`
                    : `Resolved from ${f.googleMapsLocation !== 'Not Found' ? 'Google Maps listing' : primaryReport.inputUrl}`}
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <CopyButton label="Copy for Excel" variant="emerald" getText={buildCollectorTsv} onCopied={onNotify} />
                <button
                  type="button"
                  onClick={() => triggerFileDownload('business-info-collector.csv', buildCollectorCsv(), 'text/csv')}
                  className="ext-extra-export-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> CSV
                </button>
                <button
                  type="button"
                  onClick={() => triggerFileDownload('business-info-collector.txt', buildCollectorTxt(), 'text/plain')}
                  className="ext-extra-export-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  TXT
                </button>
                <button
                  type="button"
                  onClick={saveAllCollectorReports}
                  className="ext-extra-save-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" /> Save to Workspace
                </button>
              </div>
            </div>

            {primaryReport.warnings.length > 0 && (
              <div className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 p-2 rounded-lg border border-amber-200 dark:border-amber-800">
                {primaryReport.warnings.join(' · ')}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {rows.map(([label, val, isPhone]) => (
                <div
                  key={label}
                  className="p-2.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</div>
                    <div className="text-slate-900 dark:text-slate-100 break-all mt-0.5">
                      {val && val !== 'Not Found' ? val : <span className="text-slate-400">Not Found</span>}
                    </div>
                  </div>
                  {val && val !== 'Not Found' && (
                    <CopyButton
                      label="Copy"
                      className="!px-2 !py-1 !text-[11px]"
                      getText={() => (isPhone ? cleanPhone(val) : val)}
                      onCopied={onNotify}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* Business Contact Research Report (23 Structured Fields + Discovered Team & Emails) */}
      {toolId === 'business-contact-research' && contactResearchReport && (() => {
        const f = contactResearchReport.fields;
        const rows: Array<[string, string, boolean?]> = [
          ['Public Business Email', f.publicBusinessEmail],
          ['Official Contact Email', f.officialContactEmail],
          ['Sales Department Email', f.salesDepartmentEmail],
          ['Support Department Email', f.supportDepartmentEmail],
          ['Marketing Department Email', f.marketingDepartmentEmail],
          ['Public Professional Email', f.publicProfessionalEmail],
          ['Company LinkedIn', f.companyLinkedIn],
          ['Public Professional LinkedIn', f.publicProfessionalLinkedIn],
          ['Official Website', f.officialWebsite],
          ['Business Email', f.businessEmail],
          ['Phone Number', f.phoneNumber, true],
          ['Full Address', f.fullAddress],
          ['City', f.city],
          ['State', f.state],
          ['Country', f.country],
          ['Industry', f.industry],
          ['Company Size', f.companySize],
          ['LinkedIn URL', f.linkedInUrl],
          ['Facebook URL', f.facebookUrl],
          ['Contact Person', f.contactPerson],
          ['Job Title', f.jobTitle],
          ['Personal Business Email', f.personalBusinessEmail],
          ['Source URL', f.sourceUrl],
        ];
        const buildContactsTsv = () =>
          toExcelTsv(
            rows.map((r) => r[0]),
            [rows.map(([_, val, isPhone]) => (isPhone ? stripPlusPhone(val) : val) || '')]
          );
        const buildContactsCsv = () =>
          toCsvFromObjects([
            rows.reduce((acc, [label, val, isPhone]) => {
              acc[label] = isPhone ? stripPlusPhone(val) : val;
              return acc;
            }, {} as Record<string, string>),
          ]);
        const buildContactsTxt = () =>
          rows
            .map(([label, val, isPhone]) => `${label}: ${(isPhone ? stripPlusPhone(val) : val) || 'Not found'}`)
            .join('\n');

        return (
          <div className="space-y-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <strong className="text-sm text-slate-900 dark:text-white">
                  {f.officialWebsite} — {contactResearchReport.discoveredEmails.length} email(s),{' '}
                  {contactResearchReport.discoveredContacts.length} contact(s)
                </strong>
                <div className="text-[11px] text-slate-500">
                  Scanned {contactResearchReport.scannedPages.length} page(s): {contactResearchReport.scannedPages.join(' · ')}
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <CopyButton label="Copy for Excel" variant="emerald" getText={buildContactsTsv} onCopied={onNotify} />
                <button
                  type="button"
                  onClick={() => triggerFileDownload('business-contacts-research.csv', buildContactsCsv(), 'text/csv')}
                  className="ext-extra-export-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> CSV
                </button>
                <button
                  type="button"
                  onClick={() => triggerFileDownload('business-contacts-research.txt', buildContactsTxt(), 'text/plain')}
                  className="ext-extra-export-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  TXT
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onSaveRecords([
                      {
                        title: f.contactPerson ? `${f.contactPerson} — ${f.officialWebsite}` : f.officialWebsite,
                        url: f.officialWebsite,
                        sourceUrl: f.sourceUrl,
                        category: 'Business Research',
                        tags: ['contact-research', ...(f.industry ? [f.industry] : [])],
                        verificationStatus: 'verified',
                        toolId,
                        details: f,
                      },
                    ])
                  }
                  className="ext-extra-save-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" /> Save to Workspace
                </button>
              </div>
            </div>

            {contactResearchReport.warnings.length > 0 && (
              <div className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 p-2 rounded-lg border border-amber-200 dark:border-amber-800">
                {contactResearchReport.warnings.join(' · ')}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {rows.map(([label, val, isPhone]) => (
                <div
                  key={label}
                  className="p-2.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</div>
                    <div className="text-slate-900 dark:text-slate-100 break-all mt-0.5">
                      {val || <span className="text-slate-400">Not found</span>}
                    </div>
                  </div>
                  {val && (
                    <CopyButton
                      label="Copy"
                      className="!px-2 !py-1 !text-[11px]"
                      getText={() => (isPhone ? stripPlusPhone(val) : val)}
                      onCopied={onNotify}
                    />
                  )}
                </div>
              ))}
            </div>

            {contactResearchReport.discoveredEmails.length > 0 && (
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-[#111827]">
                <div className="px-3 py-2 bg-slate-50 dark:bg-slate-900 font-semibold border-b border-slate-200 dark:border-slate-800">
                  All Discovered Public Emails ({contactResearchReport.discoveredEmails.length})
                </div>
                <table className="w-full text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800">
                      <th className="p-2">Email</th>
                      <th className="p-2">Department</th>
                      <th className="p-2">Source Page</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {contactResearchReport.discoveredEmails.map((em) => (
                      <tr key={em.email}>
                        <td className="p-2 font-mono">{em.email}</td>
                        <td className="p-2">{em.department}</td>
                        <td className="p-2 font-mono text-slate-400 truncate max-w-[220px]">{em.sourceUrl}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {contactResearchReport.discoveredContacts.length > 0 && (
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-[#111827]">
                <div className="px-3 py-2 bg-slate-50 dark:bg-slate-900 font-semibold border-b border-slate-200 dark:border-slate-800">
                  Discovered Team & Leadership Contacts ({contactResearchReport.discoveredContacts.length})
                </div>
                <table className="w-full text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800">
                      <th className="p-2">Name</th>
                      <th className="p-2">Title</th>
                      <th className="p-2">Email</th>
                      <th className="p-2">LinkedIn</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {contactResearchReport.discoveredContacts.map((c, idx) => (
                      <tr key={idx}>
                        <td className="p-2 font-semibold">{c.name}</td>
                        <td className="p-2">{c.title}</td>
                        <td className="p-2 font-mono">{c.email}</td>
                        <td className="p-2 font-mono text-blue-600 dark:text-blue-400 truncate max-w-[200px]">
                          {c.linkedIn}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })()}

      {/* CSV Importer saved confirmation + Copy */}
      {toolId === 'csv-importer' && importedBatch.length > 0 && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 flex items-center justify-between gap-2 flex-wrap">
          <span>
            Imported <strong>{importedBatch.length}</strong> row(s) into Data Workspace.
          </span>
          <div className="flex items-center gap-2">
            <CopyButton
              label="Copy for Excel"
              variant="emerald"
              getText={() =>
                toExcelTsv(
                  ['Title', 'URL', 'Source', 'Category'],
                  importedBatch.map((r) => [r.title, r.url || '', r.sourceUrl || '', r.category || ''])
                )
              }
              onCopied={onNotify}
            />
            <button
              type="button"
              onClick={() => setImportedBatch([])}
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-emerald-500/30 text-[11px] font-semibold cursor-pointer"
            >
              <X className="w-3 h-3" />
              <span>Dismiss</span>
            </button>
          </div>
        </div>
      )}

      {/* Outputs: Website Finder (Strict 1-to-1 Serial Rows + Excel Blank Alignment + Clickable Filter Buttons + Single Copy + Retry Failed) */}
      {toolId === 'business-website-finder' && finderResults.length > 0 && (() => {
        const isRowFound = (r: (typeof finderResults)[number]) => {
          if (!r.url) return false;
          const conf = String(r.confidence || '').toLowerCase();
          return (
            (r.status >= 200 && r.status < 400) ||
            conf.includes('verified') ||
            conf.includes('strong') ||
            conf.includes('partial') ||
            conf.includes('reachable')
          );
        };
        const isRowVerified = (r: (typeof finderResults)[number]) => {
          const conf = String(r.confidence || '').toLowerCase();
          return Boolean(r.url) && (conf.includes('verified') || conf.includes('strong'));
        };
        const isRowFailed = (r: (typeof finderResults)[number]) => !isRowFound(r);

        const foundCount = finderResults.filter(isRowFound).length;
        const verifiedCount = finderResults.filter(isRowVerified).length;
        const failedCount = finderResults.filter(isRowFailed).length;

        const filteredFinder = finderResults.filter((r) => {
          if (finderStatusFilter === 'found' && !isRowFound(r)) return false;
          if (finderStatusFilter === 'verified' && !isRowVerified(r)) return false;
          if (finderStatusFilter === 'failed' && !isRowFailed(r)) return false;
          return true;
        });

        const filterButtons: Array<{
          id: 'all' | 'found' | 'verified' | 'failed';
          label: string;
          count: number;
          activeCls: string;
        }> = [
          { id: 'all', label: 'All Results', count: finderResults.length, activeCls: 'bg-blue-600 text-white border-blue-600' },
          { id: 'found', label: 'Found Websites', count: foundCount, activeCls: 'bg-emerald-600 text-white border-emerald-600' },
          { id: 'verified', label: 'Verified Match', count: verifiedCount, activeCls: 'bg-indigo-600 text-white border-indigo-600' },
          { id: 'failed', label: 'Failed / Not Found', count: failedCount, activeCls: 'bg-rose-600 text-white border-rose-600' },
        ];

        return (
          <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                Found {foundCount} website(s) out of {finderResults.length} exact input row(s)
                {finderStatusFilter !== 'all' ? ` · Showing: ${filteredFinder.length}` : ''}
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                <CopyButton
                  label="Copy for Excel"
                  getText={() =>
                    toExcelTsv(
                      ['#', 'Input Query', 'Business Name', 'Website URL', 'Page Title', 'Confidence', 'Matched Phone', 'Matched Address', 'Source'],
                      filteredFinder.map((r, idx) => [
                        String((r.rowIndex ?? idx) + 1),
                        r.rawInput || [r.queryBusinessName, r.queryPhone].filter(Boolean).join(' · ') || r.businessName,
                        r.businessName,
                        isRowFound(r) ? r.url : '',
                        r.title,
                        r.confidence,
                        r.matchedPhone || '',
                        r.matchedAddress || '',
                        r.source || '',
                      ])
                    )
                  }
                  onCopied={onNotify}
                />
                {filteredFinder.some((r) => isRowFound(r)) && (
                  <button
                    type="button"
                    onClick={() =>
                      onSaveRecords(
                        filteredFinder
                          .filter((r) => isRowFound(r))
                          .map((r) => ({
                            title: r.businessName || r.title || r.url,
                            url: r.url,
                            sourceUrl: r.url,
                            category: 'Business Research',
                            tags: [r.confidence],
                            verificationStatus: 'unverified',
                            toolId: 'business-website-finder',
                          }))
                      )
                    }
                    className="ext-extra-save-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" /> Save Filtered Reachable
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {filterButtons.map((btn) => {
                const active = finderStatusFilter === btn.id;
                return (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => setFinderStatusFilter(btn.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      active
                        ? btn.activeCls
                        : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {btn.label} ({btn.count})
                  </button>
                );
              })}
              <CopyButton
                label={
                  finderStatusFilter === 'all'
                    ? `Copy Filtered URLs (${filteredFinder.length} Excel Rows)`
                    : `Copy Filtered URLs (${filteredFinder.filter((r) => Boolean(r.url)).length})`
                }
                variant="emerald"
                getText={() =>
                  finderStatusFilter === 'all'
                    ? filteredFinder.map((r) => (isRowFound(r) ? r.url : '')).join('\n')
                    : filteredFinder
                        .map((r) => r.url)
                        .filter(Boolean)
                        .join('\n')
                }
                onCopied={onNotify}
              />
              {finderStatusFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setFinderStatusFilter('all')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 text-xs font-semibold cursor-pointer"
                >
                  <X className="w-3 h-3" /> Reset Filter
                </button>
              )}
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 max-h-[520px] overflow-y-auto bg-white dark:bg-slate-950/40">
              {filteredFinder.length === 0 ? (
                <div className="p-6 text-center text-slate-500">
                  No business website candidates matched your active filter.
                </div>
              ) : (
                filteredFinder.map((r, i) => {
                  const isReachable = isRowFound(r);
                  const serialNo = (r.rowIndex ?? i) + 1;
                  return (
                    <div
                      key={`${serialNo}-${r.rawInput || r.businessName}-${r.url}`}
                      className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/80 dark:hover:bg-slate-900/50 transition-colors"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2 flex-wrap">
                          <span className="text-[11px] font-mono text-slate-400">#{serialNo}</span>
                          <span>{r.businessName || r.rawInput || 'Business Lead'}</span>
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                              isReachable
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                                : r.url
                                ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300'
                                : 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                            }`}
                          >
                            {isReachable ? 'Found' : r.url ? `HTTP ${r.status || 'ERR'}` : 'Not Found'}
                          </span>
                          {r.source && (
                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                              {r.source}
                            </span>
                          )}
                          {r.matchedPhone && (
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                              {r.matchedPhone}
                            </span>
                          )}
                          {r.mapsUrl && (
                            <a
                              href={r.mapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 hover:underline"
                            >
                              Maps <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                          {r.bbbUrl && (
                            <a
                              href={r.bbbUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 hover:underline"
                            >
                              BBB <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                        </div>
                        {r.url ? (
                          <a
                            href={r.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block font-mono text-sm font-semibold text-blue-600 dark:text-blue-400 hover:underline break-all"
                          >
                            {r.url}
                          </a>
                        ) : (
                          <div className="font-mono text-xs text-slate-400">No standalone website URL found</div>
                        )}
                        <div className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                          {r.title || '(No title)'}
                          {r.matchedAddress ? ` · ${r.matchedAddress}` : ''}
                        </div>
                      </div>
                      <div className="text-right shrink-0 flex items-center gap-2 self-end sm:self-center">
                        <div className="mr-1">
                          <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            {r.confidence}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400">
                            HTTP {r.status || 'ERR'}
                          </div>
                        </div>
                        {r.url && (
                          <CopyButton
                            label="Copy URL"
                            getText={() => r.url}
                            onCopied={onNotify}
                          />
                        )}
                        {isReachable && (
                          <button
                            type="button"
                            onClick={() =>
                              onSaveRecords([
                                {
                                  title: r.businessName || r.title || r.url,
                                  url: r.url,
                                  sourceUrl: r.url,
                                  category: 'Business Research',
                                  tags: [r.confidence],
                                  verificationStatus: 'unverified',
                                  toolId: 'business-website-finder',
                                },
                              ])
                            }
                            className="ext-extra-save-btn px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            Save
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );
      })()}

      {toolId === 'excel-data-cleaner' && cleanedSheet && (() => {
        const q = cleanerSheetSearch.trim().toLowerCase();
        const filteredRows = cleanedSheet.cleanedRows.filter((row) =>
          !q || Object.values(row).some((v) => String(v).toLowerCase().includes(q))
        );
        return (
          <div className="space-y-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span>
                Kept {cleanedSheet.cleanedRows.length} rows (Filtered: {filteredRows.length}) · Removed {cleanedSheet.removedBlanks} blank(s),{' '}
                {cleanedSheet.removedDuplicates} duplicate(s) · {cleanedSheet.missingFieldWarnings.length} missing-field warning(s)
              </span>
              <div className="flex gap-2 flex-wrap">
                <CopyButton
                  label="Copy for Excel"
                  getText={() => {
                    const headers = Object.keys(filteredRows[0] || {});
                    return toExcelTsv(
                      headers,
                      filteredRows.map((r) => headers.map((h) => r[h] || ''))
                    );
                  }}
                  onCopied={onNotify}
                />
                <CopyButton
                  label="Copy Cleaned CSV"
                  getText={() => toCsvFromObjects(filteredRows)}
                  onCopied={onNotify}
                />
                <button
                  type="button"
                  onClick={() =>
                    triggerFileDownload(
                      'cleaned-spreadsheet.csv',
                      toCsvFromObjects(filteredRows),
                      'text/csv'
                    )
                  }
                  className="ext-extra-export-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Download CSV
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onSaveRecords(
                      filteredRows.map((row, idx) => ({
                        title: Object.values(row)[0] || `Cleaned Row ${idx + 1}`,
                        url: row.Website || row.url || row.URL || '',
                        sourceUrl: 'excel-data-cleaner',
                        category: 'Data Management',
                        verificationStatus: 'cleaned',
                        toolId: 'excel-data-cleaner',
                        details: row,
                      }))
                    )
                  }
                  className="ext-extra-save-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" /> Save Filtered to Workspace
                </button>
              </div>
            </div>
            <div className="ext-extra-filter-bar flex items-center gap-2">
              <input
                type="text"
                value={cleanerSheetSearch}
                onChange={(e) => setCleanerSheetSearch(e.target.value)}
                placeholder="Filter cleaned rows..."
                className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
              {cleanerSheetSearch && (
                <button
                  type="button"
                  onClick={() => setCleanerSheetSearch('')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 cursor-pointer"
                >
                  <X className="w-3 h-3" /> Clear Filter
                </button>
              )}
            </div>
            {filteredRows.length > 0 && (() => {
              const headers = Object.keys(filteredRows[0]);
              return (
                <CosmicResultsShell totalCount={filteredRows.length} unit="Rows" title="Cleaned Excel Sheet">
                  <ThemedExcelSheet
                    sheetName="Cleaned Data"
                    columns={headers.map((h) => ({
                      key: h,
                      label: h,
                      mono: /url|website|link|phone/i.test(h),
                      isUrl: /url|website|link/i.test(h),
                    }))}
                    rows={filteredRows.map((row) => {
                      const out: Record<string, string> = {};
                      headers.forEach((h) => { out[h] = String(row[h] || ''); });
                      return out;
                    })}
                    onNotify={onNotify}
                  />
                </CosmicResultsShell>
              );
            })()}
          </div>
        );
      })()}

      {toolId === 'data-formatter' && formattedRows.length > 0 && (() => {
        const q = formatterSearch.trim().toLowerCase();
        const filteredFormatted = formattedRows.filter(
          (r) => !q || r.original.toLowerCase().includes(q) || r.formatted.toLowerCase().includes(q)
        );
        return (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="ext-extra-filter-bar flex items-center gap-2 flex-1 min-w-[180px]">
                <input
                  type="text"
                  value={formatterSearch}
                  onChange={(e) => setFormatterSearch(e.target.value)}
                  placeholder="Filter formatted values..."
                  className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
                {formatterSearch && (
                  <button
                    type="button"
                    onClick={() => setFormatterSearch('')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 cursor-pointer"
                  >
                    <X className="w-3 h-3" /> Clear Filter
                  </button>
                )}
              </div>
              <div className="flex justify-end gap-2 flex-wrap">
                <CopyButton
                  label="Copy Formatted Lines"
                  getText={() =>
                    filteredFormatted
                      .map((r) => (formatType === 'phone' ? stripPlusPhone(r.formatted) : r.formatted))
                      .join('\n')
                  }
                  onCopied={onNotify}
                />
                <CopyButton
                  label="Copy for Excel"
                  getText={() =>
                    toExcelTsv(
                      ['Original', 'Formatted'],
                      filteredFormatted.map((r) => [
                        r.original,
                        formatType === 'phone' ? stripPlusPhone(r.formatted) : r.formatted,
                      ])
                    )
                  }
                  onCopied={onNotify}
                />
                <button
                  type="button"
                  onClick={() =>
                    triggerFileDownload(
                      'formatted-values.txt',
                      filteredFormatted
                        .map((r) => (formatType === 'phone' ? stripPlusPhone(r.formatted) : r.formatted))
                        .join('\n')
                    )
                  }
                  className="ext-extra-export-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Download TXT
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onSaveRecords(
                      filteredFormatted.map((r) => ({
                        title: r.formatted,
                        url: formatType === 'url' ? r.formatted : '',
                        sourceUrl: 'data-formatter',
                        category: 'Data Management',
                        verificationStatus: 'cleaned',
                        toolId,
                        details: { original: r.original, formatted: r.formatted, formatType },
                      }))
                    )
                  }
                  className="ext-extra-save-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" /> Save Filtered to Workspace
                </button>
              </div>
            </div>
            <CosmicResultsShell totalCount={filteredFormatted.length} unit="Rows" title="Formatted Values Sheet">
              <ThemedExcelSheet
                sheetName="Formatted Output"
                columns={[
                  { key: 'original', label: 'Original Value', mono: true },
                  {
                    key: 'formatted',
                    label: 'Formatted Value',
                    mono: true,
                    isUrl: formatType === 'url',
                  },
                ]}
                rows={filteredFormatted.map((row) => ({
                  original: row.original,
                  formatted: formatType === 'phone' ? stripPlusPhone(row.formatted) : row.formatted,
                }))}
                maxHeightClass="max-h-60"
                onNotify={onNotify}
              />
            </CosmicResultsShell>
          </div>
        );
      })()}

      {toolId === 'data-validator' && validationReport.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="ext-extra-filter-bar flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  setValidatorFilter('all');
                  setValidatorStatusMode('all');
                }}
                className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                  validatorStatusMode === 'all' ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
                }`}
              >
                All ({validationReport.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setValidatorFilter('flagged');
                  setValidatorStatusMode('flagged');
                }}
                className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                  validatorStatusMode === 'flagged' ? 'bg-amber-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
                }`}
              >
                Flagged ({validationReport.filter((r) => !r.valid).length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setValidatorFilter('all');
                  setValidatorStatusMode('valid');
                }}
                className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                  validatorStatusMode === 'valid' ? 'bg-emerald-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
                }`}
              >
                Valid ({validationReport.filter((r) => r.valid).length})
              </button>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <CopyButton
                label="Copy for Excel"
                getText={() =>
                  toExcelTsv(
                    ['Record ID', 'Title', 'Validation', 'Issues'],
                    filteredValidation.map((r) => [r.id, r.title, r.valid ? 'Valid' : 'Flagged', r.issues.join('; ')])
                  )
                }
                onCopied={onNotify}
              />
              <CopyButton
                label="Copy Report CSV"
                getText={() =>
                  toCsvFromObjects(
                    filteredValidation.map((r) => ({
                      id: r.id,
                      title: r.title,
                      valid: r.valid,
                      issues: r.issues.join('; '),
                    }))
                  )
                }
                onCopied={onNotify}
              />
            </div>
          </div>
          <div className="ext-extra-filter-bar flex items-center gap-2">
            <input
              type="text"
              value={validatorSearch}
              onChange={(e) => setValidatorSearch(e.target.value)}
              placeholder="Search validated record title or issue..."
              className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            />
            {(validatorSearch || validatorStatusMode !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setValidatorSearch('');
                  setValidatorStatusMode('all');
                  setValidatorFilter('all');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 cursor-pointer"
              >
                <X className="w-3 h-3" /> Clear Filter
              </button>
            )}
          </div>
          <CosmicResultsShell totalCount={filteredValidation.length} unit="Records" title="Workspace Audit Sheet">
            <ThemedExcelSheet
              sheetName="Workspace Audit"
              columns={[
                {
                  key: 'status',
                  label: 'Status',
                  align: 'center',
                  width: '95px',
                  badgeTone: (v) => (v === 'Valid' ? 'emerald' : 'amber'),
                },
                { key: 'title', label: 'Record Title' },
                { key: 'issues', label: 'Audit Result / Issues' },
                { key: 'id', label: 'Record ID', mono: true, width: '130px' },
              ]}
              rows={filteredValidation.map((item) => ({
                status: item.valid ? 'Valid' : 'Flagged',
                title: item.title,
                issues: item.valid ? 'All required checks passed' : item.issues.join(' · '),
                id: item.id,
              }))}
              maxHeightClass="max-h-60"
              onNotify={onNotify}
            />
          </CosmicResultsShell>
        </div>
      )}

      {toolId === 'data-validator' && urlValidationReport && (() => {
        const q = validatorSearch.trim().toLowerCase();
        const filteredUrlItems = urlValidationReport.items.filter((item) => {
          const isClean = item.issues.length === 0;
          if (validatorStatusMode === 'flagged' && isClean) return false;
          if (validatorStatusMode === 'valid' && !isClean) return false;
          if (
            q &&
            !item.input.toLowerCase().includes(q) &&
            !item.normalized.toLowerCase().includes(q) &&
            !item.issues.join(' ').toLowerCase().includes(q)
          ) {
            return false;
          }
          return true;
        });
        const urlReportCsv = toCsvFromObjects(
          filteredUrlItems.map((it) => ({
            Row: it.index,
            Input_URL: it.input,
            Normalized_URL: it.normalized,
            Hostname: it.hostname,
            Status: it.issues.length === 0 ? 'Valid' : 'Flagged',
            Issues: it.issues.join('; ') || 'Clean',
          }))
        );
        return (
          <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="ext-extra-filter-bar flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setValidatorStatusMode('all')}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                    validatorStatusMode === 'all' ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
                  }`}
                >
                  All ({urlValidationReport.total})
                </button>
                <button
                  type="button"
                  onClick={() => setValidatorStatusMode('valid')}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                    validatorStatusMode === 'valid' ? 'bg-emerald-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
                  }`}
                >
                  Clean ({urlValidationReport.validCount})
                </button>
                <button
                  type="button"
                  onClick={() => setValidatorStatusMode('flagged')}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                    validatorStatusMode === 'flagged' ? 'bg-amber-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
                  }`}
                >
                  Flagged ({urlValidationReport.flaggedCount})
                </button>
                <CopyButton
                  label="Copy Filtered URLs"
                  variant="emerald"
                  getText={() => filteredUrlItems.map((it) => it.normalized || it.input).filter(Boolean).join('\n')}
                  onCopied={onNotify}
                />
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <CopyButton
                  label="Copy for Excel"
                  variant="emerald"
                  getText={() =>
                    toExcelTsv(
                      ['#', 'Input URL', 'Normalized URL', 'Hostname', 'Status', 'Issues'],
                      filteredUrlItems.map((it) => [
                        it.index,
                        it.input,
                        it.normalized,
                        it.hostname,
                        it.issues.length === 0 ? 'Valid' : 'Flagged',
                        it.issues.join('; ') || 'Clean',
                      ])
                    )
                  }
                  onCopied={onNotify}
                />
                <button
                  type="button"
                  onClick={() => triggerFileDownload('url-validation-report.csv', urlReportCsv, 'text/csv')}
                  className="ext-extra-export-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Export CSV
                </button>
              </div>
            </div>
            <input
              type="text"
              value={validatorSearch}
              onChange={(e) => setValidatorSearch(e.target.value)}
              placeholder="Search validated URLs or issues..."
              className="ext-extra-filter-bar w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            />
            <CosmicResultsShell totalCount={filteredUrlItems.length} unit="URLs" title="URL Validation Sheet">
              <ThemedExcelSheet
                sheetName="URL Validation"
                columns={[
                  {
                    key: 'status',
                    label: 'Status',
                    align: 'center',
                    width: '95px',
                    badgeTone: (v) => (v === 'Valid' ? 'emerald' : 'amber'),
                  },
                  { key: 'input', label: 'Input URL', mono: true },
                  { key: 'normalized', label: 'Normalized URL', mono: true, isUrl: true },
                  { key: 'hostname', label: 'Hostname', mono: true },
                  { key: 'issues', label: 'Issues' },
                ]}
                rows={filteredUrlItems.map((it) => ({
                  status: it.issues.length === 0 ? 'Valid' : 'Flagged',
                  input: it.input,
                  normalized: it.normalized,
                  hostname: it.hostname,
                  issues: it.issues.length === 0 ? 'Clean' : it.issues.join(' · '),
                }))}
                maxHeightClass="max-h-64"
                onNotify={onNotify}
              />
            </CosmicResultsShell>
          </div>
        );
      })()}

      {toolId === 'bulk-url-checker' && bulkStatusResults.length > 0 && (() => {
        const q = bulkCheckerSearch.trim().toLowerCase();
        const filteredStatus = bulkStatusResults.filter((r) => {
          if (bulkCheckerFilter === 'reachable' && !r.reachable) return false;
          if (bulkCheckerFilter === 'unreachable' && r.reachable) return false;
          if (
            q &&
            !r.url.toLowerCase().includes(q) &&
            !r.category.toLowerCase().includes(q) &&
            !(r.error || '').toLowerCase().includes(q)
          ) {
            return false;
          }
          return true;
        });
        return (
          <div className="space-y-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-slate-500 tabular-nums">
                Available: {bulkStatusResults.filter((r) => r.reachable).length} · Unavailable/Error:{' '}
                {bulkStatusResults.filter((r) => !r.reachable).length} · Filtered: {filteredStatus.length}
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                <CopyButton
                  label="Copy Filtered URLs"
                  getText={() => filteredStatus.map((r) => r.url).join('\n')}
                  onCopied={onNotify}
                />
                <CopyButton
                  label="Copy for Excel"
                  getText={() =>
                    toExcelTsv(
                      ['URL', 'Category', 'Latency (ms)', 'Error'],
                      filteredStatus.map((r) => [r.url, r.category, r.latencyMs, r.error || ''])
                    )
                  }
                  onCopied={onNotify}
                />
                <CopyButton
                  label="Copy Report CSV"
                  getText={() =>
                    [
                      'URL,Category,Latency_MS,Error',
                      ...filteredStatus.map(
                        (r) => `"${r.url}","${r.category}",${r.latencyMs},"${r.error || ''}"`
                      ),
                    ].join('\n')
                  }
                  onCopied={onNotify}
                />
                <button
                  type="button"
                  onClick={() => {
                    const csv = [
                      'URL,Category,Latency_MS,Error',
                      ...filteredStatus.map(
                        (r) => `"${r.url}","${r.category}",${r.latencyMs},"${r.error || ''}"`
                      ),
                    ].join('\n');
                    triggerFileDownload('bulk-url-check.csv', csv, 'text/csv');
                  }}
                  className="ext-extra-export-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Export Report CSV
                </button>
              </div>
            </div>

            <div className="ext-extra-filter-bar flex items-center gap-2 flex-wrap">
              {(
                [
                  ['all', `All URLs (${bulkStatusResults.length})`, 'bg-blue-600 text-white border-blue-600'],
                  ['reachable', `Available (${bulkStatusResults.filter((r) => r.reachable).length})`, 'bg-emerald-600 text-white border-emerald-600'],
                  ['unreachable', `Unavailable (${bulkStatusResults.filter((r) => !r.reachable).length})`, 'bg-rose-600 text-white border-rose-600'],
                ] as const
              ).map(([id, lbl, activeCls]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setBulkCheckerFilter(id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                    bulkCheckerFilter === id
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
                getText={() => filteredStatus.map((r) => r.url).filter(Boolean).join('\n')}
                onCopied={onNotify}
              />
              <input
                type="text"
                value={bulkCheckerSearch}
                onChange={(e) => setBulkCheckerSearch(e.target.value)}
                placeholder="Search checked URL or category..."
                className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
              {(bulkCheckerSearch || bulkCheckerFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setBulkCheckerSearch('');
                    setBulkCheckerFilter('all');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 cursor-pointer"
                >
                  <X className="w-3 h-3" /> Clear Filter
                </button>
              )}
            </div>

            <CosmicResultsShell totalCount={filteredStatus.length} unit="URLs" title="URL Status Check Sheet">
              <ThemedExcelSheet
                sheetName="HTTP Status Check"
                columns={[
                  {
                    key: 'category',
                    label: 'Status',
                    align: 'center',
                    width: '125px',
                    badgeTone: (_v, row) => (row._ok === '1' ? 'emerald' : 'rose'),
                  },
                  { key: 'url', label: 'URL', mono: true, isUrl: true },
                  { key: 'code', label: 'HTTP', align: 'center', width: '75px', mono: true },
                  { key: 'latency', label: 'Latency', align: 'right', width: '95px', mono: true },
                  { key: 'error', label: 'Error / Note' },
                ]}
                rows={filteredStatus.map((r) => ({
                  _ok: r.reachable ? '1' : '0',
                  category: r.category,
                  url: r.url,
                  code: String(r.status || 'ERR'),
                  latency: `${r.latencyMs} ms`,
                  error: r.error || '',
                }))}
                maxHeightClass="max-h-64"
                onNotify={onNotify}
              />
            </CosmicResultsShell>
          </div>
        );
      })()}
        </>
      )}
    </div>
  );
}
