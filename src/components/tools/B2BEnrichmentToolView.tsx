import React, { useMemo, useRef, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  Pause,
  Play,
  Save,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { ToolNavButtons } from './ToolNavHeader';
import {
  autoMapB2BColumns,
  B2BInputLead,
  buildInputRecordsFromCsv,
  createInitialEnrichedRecord,
  detectDuplicatesInInputList,
  EnrichedB2BRecord,
  ENRICHMENT_FIELD_CATALOG,
  getB2BDemoInputs,
  MAPPABLE_INPUT_FIELDS,
  parseB2BBulkText,
  parseB2BCsv,
} from '../../lib/b2bEnrichment';
import { toExcelTsv } from '../../lib/processors';
import { buildCsvString, downloadXlsxFile } from '../../lib/xlsxExporter';
import {
  getEffectiveBatchSize,
  getEffectiveConcurrency,
  loadSettings,
  resolveToolFeatureToggles,
} from '../../lib/storage';
import { ToolkitSettings, WorkspaceRecord } from '../../types/toolkit';
import {
  AiModeToolWorkspace,
  ToolExecutionColumnMode,
  ToolModeColumnsBar,
} from '../AiModePanel';

interface B2BEnrichmentToolViewProps {
  settings?: ToolkitSettings;
  onSaveRecords: (items: Array<Partial<WorkspaceRecord> & { title: string }>) => Promise<void>;
  onRecordRun: (toolId: string, summary: string, duplicatesDelta?: number) => Promise<void>;
  onNotify: (msg: string) => void;
  onBackToTools: () => void;
  onOpenSettings?: () => void;
  guardRun: <T>(toolId: string, fn: () => Promise<T>) => Promise<T>;
}

function formatPhoneWithSettings(v: string, stripPlus: boolean): string {
  return stripPlus ? v.replace(/^\+/, '') : v;
}

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function statusPillClass(st: string) {
  if (st === 'Verified' || st === 'Publicly Listed') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50';
  }
  if (st === 'Partially Verified') {
    return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/50';
  }
  if (st === 'Conflicting Information' || st === 'Not Found') {
    return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/50';
  }
  return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
}

export function B2BEnrichmentToolView({
  settings,
  onSaveRecords,
  onRecordRun,
  onNotify,
  onBackToTools,
  onOpenSettings,
  guardRun,
}: B2BEnrichmentToolViewProps) {
  const toolId = 'b2b-lead-enrichment';
  const activeSettings = settings || loadSettings();
  const [execMode, setExecMode] = useState<ToolExecutionColumnMode>('basic');

  const [inputMode, setInputMode] = useState<'csv' | 'text'>('text');
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvRows, setCsvRows] = useState<Array<Record<string, string>>>([]);
  const [colMap, setColMap] = useState<Record<string, string>>({});
  const [bulkText, setBulkText] = useState('');

  const [records, setRecords] = useState<EnrichedB2BRecord[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const [exportCols, setExportCols] = useState<Set<string>>(
    () => new Set(ENRICHMENT_FIELD_CATALOG.map((f) => f.key).concat(['overallVerificationStatus', 'completenessScore']))
  );

  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [statusLabel, setStatusLabel] = useState('Idle');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 20;

  const toolToggles = resolveToolFeatureToggles(activeSettings, toolId);
  const shouldStripPlus = toolToggles.stripPlusFromPhoneCopy !== false;
  const stripPhone = (v: string) => formatPhoneWithSettings(v, shouldStripPlus);
  const autoDedupeEnabled = activeSettings.automation?.autoRemoveDuplicates !== false;
  const lastQueuedTextRef = useRef('');
  const autoRemovedDupCountRef = useRef(0);

  const pausedRef = useRef(false);
  const stopRef = useRef(false);

  // Filters & Sort
  const [searchQuery, setSearchQuery] = useState('');
  const [countryFilter, setCountryFilter] = useState('all');
  const [industryFilter, setIndustryFilter] = useState('all');
  const [availFilter, setAvailFilter] = useState('all');
  const [verifFilter, setVerifFilter] = useState('all');
  const [sortBy, setSortBy] = useState('order');

  const buildQueuedRecords = (inputs: B2BInputLead[]) => {
    const dedupFlagged = detectDuplicatesInInputList(inputs);
    let filtered = dedupFlagged;
    let removed = 0;
    if (autoDedupeEnabled) {
      removed = dedupFlagged.filter((x) => x.isDuplicate).length;
      filtered = dedupFlagged.filter((x) => !x.isDuplicate);
    }
    autoRemovedDupCountRef.current = removed;
    const init = filtered.map((inp, idx) => createInitialEnrichedRecord(inp, idx));
    return { init, removed };
  };

  const queueInputs = (inputs: B2BInputLead[]) => {
    const { init, removed } = buildQueuedRecords(inputs);
    setRecords(init);
    setSelectedIds(new Set());
    setInspectedId(null);
    setCurrentPage(1);
    setStatusLabel('Queued');
    return { init, removed };
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseB2BCsv(text);
    setCsvHeaders(parsed.headers);
    setCsvRows(parsed.rows);
    setColMap(autoMapB2BColumns(parsed.headers));
    onNotify(`Parsed ${parsed.rows.length} CSV row(s) with ${parsed.headers.length} column(s).`);
  };

  const runEnrichmentQueue = async (initialRecords?: EnrichedB2BRecord[]) => {
    let working = initialRecords ? [...initialRecords] : [...records];
    const textTrimmed = bulkText.trim();
    const needsAutoParseText =
      !initialRecords &&
      inputMode === 'text' &&
      textTrimmed.length > 0 &&
      (working.length === 0 || textTrimmed !== lastQueuedTextRef.current);
    const needsAutoParseCsv =
      !initialRecords &&
      inputMode === 'csv' &&
      csvRows.length > 0 &&
      working.length === 0;

    if (needsAutoParseText) {
      const parsed = parseB2BBulkText(textTrimmed);
      if (!parsed.length) {
        onNotify('Enter at least one valid business website, name, email, or LinkedIn URL.');
        return;
      }
      const { init, removed } = queueInputs(parsed);
      lastQueuedTextRef.current = textTrimmed;
      working = init;
      if (removed > 0) {
        onNotify(`Auto-removed ${removed} duplicate lead(s) per Settings.`);
      }
    } else if (needsAutoParseCsv) {
      const built = buildInputRecordsFromCsv(csvRows, colMap);
      if (!built.length) {
        onNotify('Map at least one non-empty CSV column.');
        return;
      }
      const { init } = queueInputs(built);
      working = init;
    }

    const pendingIndexes = working
      .map((r, i) => (r.status === 'pending' || r.status === 'failed' ? i : -1))
      .filter((i) => i >= 0);

    if (!pendingIndexes.length) {
      onNotify('No pending leads in queue. Enter leads, upload CSV, or load demo leads first.');
      return;
    }

    try {
      await guardRun(toolId, async () => {
        setIsRunning(true);
        setIsPaused(false);
        pausedRef.current = false;
        stopRef.current = false;

        let cursor = 0;
        const worker = async () => {
          while (cursor < pendingIndexes.length) {
            if (stopRef.current) break;
            while (pausedRef.current && !stopRef.current) {
              await new Promise((r) => setTimeout(r, 250));
            }
            if (stopRef.current) break;
            const rIdx = pendingIndexes[cursor++];
            if (rIdx === undefined) break;

            const rec = working[rIdx];
            setStatusLabel(rec.fields.officialWebsite || rec.fields.companyName || rec.fields.businessEmail || `Record #${rIdx + 1}`);
            working[rIdx] = { ...rec, status: 'processing' };
            setRecords([...working]);

            try {
              const resp = await fetch('/api/enrich-lead', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ lead: rec.originalInput }),
              });
              const json = await resp.json();
              if (!resp.ok || !json.ok) {
                throw new Error(json.error || `HTTP ${resp.status}`);
              }
              const res = json.result;
              working[rIdx] = {
                ...rec,
                status: res.status || 'partial',
                overallVerificationStatus: res.overallVerificationStatus || 'Unverified',
                completenessScore: res.completenessScore || 0,
                newlyDiscoveredFields: res.newlyDiscoveredFields || [],
                warnings: res.warnings || [],
                sourcesScanned: res.sourcesScanned || [],
                lastChecked: res.lastChecked || new Date().toISOString(),
                fields: res.fields || rec.fields,
                fieldMeta: res.fieldMeta || rec.fieldMeta,
              };
            } catch (err) {
              working[rIdx] = {
                ...rec,
                status: 'failed',
                overallVerificationStatus: 'Not Found',
                warnings: [err instanceof Error ? err.message : 'Enrichment failed'],
              };
            }
            setRecords([...working]);
            await new Promise((r) => setTimeout(r, 200));
          }
        };

        const effConc = getEffectiveConcurrency(activeSettings, toolId);
        await Promise.all(
          Array.from({ length: Math.min(effConc, pendingIndexes.length) }, () => worker())
        );

        setIsRunning(false);
        setIsPaused(false);
        pausedRef.current = false;
        setStatusLabel(stopRef.current ? 'Stopped' : 'Completed');

        const doneRows = working.filter((r) => r.status === 'enriched' || r.status === 'partial');
        const shouldAutoSave = Boolean(activeSettings.automation?.autoSaveResults || activeSettings.general?.autoSaveResults);
        if (shouldAutoSave && doneRows.length) {
          const batchCap = getEffectiveBatchSize(activeSettings, toolId);
          await onSaveRecords(
            doneRows.slice(0, batchCap).map((r) => ({
              title: r.fields.companyName || r.fields.officialWebsite || r.fields.businessEmail || 'Enriched Lead',
              url: r.fields.officialWebsite || '',
              sourceUrl: r.fields.officialWebsite || '',
              category: 'Business Research',
              tags: ['b2b-lead-enrichment'],
              verificationStatus: 'verified',
              toolId,
              details: r.fields,
            }))
          );
        }
        const doneCount = doneRows.length;
        const dupDelta = autoRemovedDupCountRef.current;
        autoRemovedDupCountRef.current = 0;
        await onRecordRun(toolId, `Enriched ${doneCount} / ${working.length} B2B lead(s)`, dupDelta);
        onNotify(stopRef.current ? 'Enrichment stopped cleanly.' : `Completed B2B enrichment for ${doneCount} lead(s).`);
      });
    } catch (err) {
      setIsRunning(false);
      onNotify(err instanceof Error ? err.message : 'B2B enrichment failed.');
    }
  };

  const countries = useMemo(
    () => Array.from(new Set(records.map((r) => r.fields.country).filter(Boolean))),
    [records]
  );
  const industries = useMemo(
    () => Array.from(new Set(records.map((r) => r.fields.industry).filter(Boolean))),
    [records]
  );

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = records.filter((r) => {
      const f = r.fields;
      if (countryFilter !== 'all' && (f.country || '').toLowerCase() !== countryFilter.toLowerCase()) return false;
      if (industryFilter !== 'all' && (f.industry || '').toLowerCase() !== industryFilter.toLowerCase()) return false;
      if (availFilter === 'email' && !f.businessEmail && !f.personalBusinessEmail) return false;
      if (availFilter === 'phone' && !f.phoneNumber) return false;
      if (availFilter === 'linkedin' && !f.linkedInUrl && !f.contactLinkedInUrl) return false;
      if (availFilter === 'contact' && !f.contactPerson) return false;
      if (verifFilter !== 'all' && r.overallVerificationStatus !== verifFilter) return false;
      if (q) {
        const hay = `${Object.values(f).join(' ')} ${r.overallVerificationStatus}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === 'company') {
      sorted.sort((a, b) => (a.fields.companyName || '').localeCompare(b.fields.companyName || ''));
    } else if (sortBy === 'completeness') {
      sorted.sort((a, b) => (b.completenessScore || 0) - (a.completenessScore || 0));
    } else if (sortBy === 'verification') {
      sorted.sort((a, b) => (a.overallVerificationStatus || '').localeCompare(b.overallVerificationStatus || ''));
    } else if (sortBy === 'country') {
      sorted.sort((a, b) => (a.fields.country || '').localeCompare(b.fields.country || ''));
    }
    return sorted;
  }, [records, searchQuery, countryFilter, industryFilter, availFilter, verifFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const pageItems = filteredRecords.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const duplicateCount = useMemo(() => records.filter((r) => r.isDuplicate).length, [records]);
  const processedCount = useMemo(
    () => records.filter((r) => r.status !== 'pending' && r.status !== 'processing').length,
    [records]
  );
  const progressPct = records.length ? Math.round((processedCount / records.length) * 100) : 0;

  const targetExportList = useMemo(
    () => (selectedIds.size > 0 ? filteredRecords.filter((r) => selectedIds.has(r.id)) : filteredRecords),
    [filteredRecords, selectedIds]
  );

  const buildExportData = (list: EnrichedB2BRecord[]) => {
    const activeCols = ENRICHMENT_FIELD_CATALOG.filter((c) => exportCols.has(c.key));
    const headers = activeCols.map((c) => c.label);
    if (exportCols.has('overallVerificationStatus')) headers.push('Verification Status');
    if (exportCols.has('completenessScore')) headers.push('Completeness %');
    const rows = list.map((r) => {
      const vals = activeCols.map((c) => (c.isPhone ? stripPhone(r.fields[c.key] || '') : r.fields[c.key] || ''));
      if (exportCols.has('overallVerificationStatus')) vals.push(r.overallVerificationStatus || '');
      if (exportCols.has('completenessScore')) vals.push(`${r.completenessScore || 0}%`);
      return vals;
    });
    return { headers, rows };
  };

  const copyText = async (txt: string, msg: string) => {
    if (!txt) {
      onNotify('Nothing to copy.');
      return;
    }
    await navigator.clipboard.writeText(txt);
    onNotify(msg);
  };

  const inspectedRecord = inspectedId ? records.find((r) => r.id === inspectedId) || null : null;

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
              B2B Lead Enrichment
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Enrich incomplete business leads from public websites with per-field source URLs, conflict flags, and XLSX/CSV/JSON export.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => {
              queueInputs(getB2BDemoInputs());
              onNotify('Loaded clearly labeled [DEMO] test leads. Click Start Enrichment to run.');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            Load Demo Leads
          </button>
          <ToolNavButtons onBackToTools={onBackToTools} language={activeSettings.general?.language} compact />
        </div>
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
          initialQuery={bulkText || ''}
          onSaveRecords={onSaveRecords}
          onRecordRun={(summary, delta) => onRecordRun(toolId, summary, delta)}
          onNotify={onNotify}
          onOpenSettings={onOpenSettings}
          guardRun={(fn) => guardRun(toolId, fn)}
        />
      ) : (
        <>
      {/* Unified Single-to-Bulk Input + CSV Upload Card */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800 gap-1 flex-wrap">
          {(
            [
              ['text', 'Single or Bulk Lead Input'],
              ['csv', 'CSV File Upload'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setInputMode(key)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                inputMode === key
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {inputMode === 'csv' && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center gap-3 flex-wrap">
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-semibold cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-blue-500" />
                Upload CSV File
                <input type="file" accept=".csv,.txt" onChange={handleCsvUpload} className="hidden" />
              </label>
              <button
                type="button"
                onClick={() => {
                  const sample = [
                    'Company Name,Website,Business Email,Phone Number,Country',
                    'IANA,https://www.iana.org,,,United States',
                    'Cloudflare,https://www.cloudflare.com,,,United States',
                    'IANA Duplicate,https://www.iana.org,,,United States',
                  ].join('\n');
                  const p = parseB2BCsv(sample);
                  setCsvHeaders(p.headers);
                  setCsvRows(p.rows);
                  setColMap(autoMapB2BColumns(p.headers));
                }}
                className="text-blue-600 dark:text-blue-400 font-semibold hover:underline cursor-pointer"
              >
                Load Sample CSV
              </button>
            </div>

            {csvHeaders.length > 0 && (
              <div className="space-y-3">
                <div className="font-semibold text-slate-700 dark:text-slate-200">
                  Detected {csvRows.length} CSV row(s) — Map Columns:
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  {MAPPABLE_INPUT_FIELDS.map((mf) => (
                    <div key={mf.key}>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        {mf.label}
                      </label>
                      <select
                        value={colMap[mf.key] || ''}
                        onChange={(e) => setColMap({ ...colMap, [mf.key]: e.target.value })}
                        className="w-full px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                      >
                        <option value="">(Not mapped)</option>
                        {csvHeaders.map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>

                <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto max-h-40">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        {csvHeaders.map((h) => (
                          <th key={h} className="p-2 font-semibold">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {csvRows.slice(0, 5).map((r, i) => (
                        <tr key={i}>
                          {csvHeaders.map((h) => (
                            <td key={h} className="p-2 truncate max-w-[160px]">{r[h]}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const built = buildInputRecordsFromCsv(csvRows, colMap);
                    if (!built.length) return onNotify('Map at least one non-empty column.');
                    queueInputs(built);
                    onNotify(`Queued ${built.length} CSV record(s) for enrichment.`);
                  }}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 cursor-pointer"
                >
                  Load {csvRows.length} CSV Record(s) into Queue
                </button>
              </div>
            )}
          </div>
        )}

        {inputMode === 'text' && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Enter 1 record or bulk records (Company | Website | Email | Phone | LinkedIn, or 1 website/company/LinkedIn per line)
              </span>
              <button
                type="button"
                disabled={isRunning || (!bulkText.trim() && records.length === 0)}
                onClick={() => {
                  setBulkText('');
                  lastQueuedTextRef.current = '';
                  setRecords([]);
                  setSelectedIds(new Set());
                  setInspectedId(null);
                  setStatusLabel('Idle');
                  onNotify('Cleared input data.');
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear Data
              </button>
            </div>
            <textarea
              rows={4}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={'Single or unlimited lines:\nhttps://www.iana.org\nCloudflare | https://www.cloudflare.com | https://www.linkedin.com/company/cloudflare'}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono text-xs"
            />
          </div>
        )}
      </div>

      {/* Controls & Progress */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={
              isRunning ||
              (!(inputMode === 'text' && bulkText.trim().length > 0) &&
                !(inputMode === 'csv' && csvRows.length > 0) &&
                !records.some((r) => r.status === 'pending' || r.status === 'failed'))
            }
            onClick={() => runEnrichmentQueue()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5" />
            {isRunning ? 'Enriching...' : 'Start Enrichment'}
          </button>
          <button
            type="button"
            disabled={!isRunning}
            onClick={() => {
              const next = !isPaused;
              setIsPaused(next);
              pausedRef.current = next;
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Pause className="w-3.5 h-3.5" />
            {isPaused ? 'Resume' : 'Pause'}
          </button>
          <button
            type="button"
            disabled={!isRunning}
            onClick={() => {
              stopRef.current = true;
              pausedRef.current = false;
              setIsPaused(false);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Square className="w-3.5 h-3.5" />
            Stop
          </button>
          <button
            type="button"
            disabled={isRunning || duplicateCount === 0}
            onClick={() => {
              setRecords((prev) => prev.filter((r) => !r.isDuplicate));
              onNotify(`Removed ${duplicateCount} duplicate record(s).`);
            }}
            className="px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            Remove Duplicates ({duplicateCount})
          </button>
          <button
            type="button"
            disabled={isRunning || (records.length === 0 && !bulkText.trim())}
            onClick={() => {
              setBulkText('');
              lastQueuedTextRef.current = '';
              setRecords([]);
              setSelectedIds(new Set());
              setInspectedId(null);
              setStatusLabel('Idle');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Queue
          </button>
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            <span>Status: {isPaused ? 'Paused' : statusLabel}</span>
            <span>{processedCount} / {records.length} ({progressPct}%)</span>
          </div>
          <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div className="h-full bg-blue-600 transition-all" style={{ width: `${progressPct}%` }} />
          </div>
        </div>
      </div>

      {records.length > 0 && (
        <>
          {/* Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {[
              ['Total Leads', records.length, 'text-slate-900 dark:text-white'],
              ['Enriched', records.filter((r) => r.status === 'enriched').length, 'text-emerald-600 dark:text-emerald-400'],
              ['Partial', records.filter((r) => r.status === 'partial').length, 'text-amber-600 dark:text-amber-400'],
              ['Failed', records.filter((r) => r.status === 'failed').length, 'text-rose-600 dark:text-rose-400'],
              ['Duplicates', duplicateCount, 'text-slate-500'],
              ['With Email', records.filter((r) => Boolean(r.fields.businessEmail)).length, 'text-blue-600 dark:text-blue-400'],
              ['With Contact', records.filter((r) => Boolean(r.fields.contactPerson)).length, 'text-indigo-600 dark:text-indigo-400'],
            ].map(([label, val, cls]) => (
              <div
                key={String(label)}
                className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-3"
              >
                <div className="text-[11px] text-slate-500 dark:text-slate-400">{label}</div>
                <div className={`text-lg font-extrabold tabular-nums mt-0.5 ${cls}`}>{val}</div>
              </div>
            ))}
          </div>

          {/* Filter Bar */}
          <div className="ext-extra-filter-bar bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-wrap gap-2 items-center">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Filter company, website, email, contact, industry..."
              className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
            />
            <select
              value={countryFilter}
              onChange={(e) => { setCountryFilter(e.target.value); setCurrentPage(1); }}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
            >
              <option value="all">All Countries</option>
              {countries.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select
              value={industryFilter}
              onChange={(e) => { setIndustryFilter(e.target.value); setCurrentPage(1); }}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
            >
              <option value="all">All Industries</option>
              {industries.map((ind) => <option key={ind} value={ind}>{ind}</option>)}
            </select>
            <select
              value={availFilter}
              onChange={(e) => { setAvailFilter(e.target.value); setCurrentPage(1); }}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
            >
              <option value="all">All Availability</option>
              <option value="email">Has Business Email</option>
              <option value="phone">Has Phone Number</option>
              <option value="linkedin">Has LinkedIn URL</option>
              <option value="contact">Has Contact Person</option>
            </select>
            <select
              value={verifFilter}
              onChange={(e) => { setVerifFilter(e.target.value); setCurrentPage(1); }}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
            >
              <option value="all">All Verification</option>
              <option value="Verified">Verified</option>
              <option value="Publicly Listed">Publicly Listed</option>
              <option value="Partially Verified">Partially Verified</option>
              <option value="Conflicting Information">Conflicting Info</option>
              <option value="Unverified">Unverified</option>
              <option value="Not Found">Not Found</option>
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
            >
              <option value="order">Sort: Queue Order</option>
              <option value="company">Sort: Company Name</option>
              <option value="completeness">Sort: Completeness %</option>
              <option value="verification">Sort: Verification</option>
              <option value="country">Sort: Country</option>
            </select>
          </div>

          {/* Export & Copy Toolbar */}
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 text-xs">
            <div className="flex flex-wrap gap-2 items-center">
              <button
                type="button"
                onClick={() => {
                  const { headers, rows } = buildExportData(filteredRecords);
                  copyText(toExcelTsv(headers, rows), `Copied ${filteredRecords.length} record(s).`);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-semibold bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Copy className="w-3.5 h-3.5" /> Copy All ({filteredRecords.length})
              </button>
              <button
                type="button"
                disabled={selectedIds.size === 0}
                onClick={() => {
                  const picked = filteredRecords.filter((r) => selectedIds.has(r.id));
                  const { headers, rows } = buildExportData(picked);
                  copyText(toExcelTsv(headers, rows), `Copied ${picked.length} selected record(s).`);
                }}
                className="px-2.5 py-1.5 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                Copy Selected ({selectedIds.size})
              </button>
              <button
                type="button"
                onClick={() => {
                  const list = Array.from(new Set(targetExportList.map((r) => r.fields.businessEmail).filter(Boolean)));
                  copyText(list.join('\n'), `Copied ${list.length} business email(s).`);
                }}
                className="px-2.5 py-1.5 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer whitespace-nowrap shrink-0"
              >
                Copy Business Emails
              </button>
              <button
                type="button"
                onClick={() => {
                  const list = Array.from(new Set(targetExportList.map((r) => stripPhone(r.fields.phoneNumber || '')).filter(Boolean)));
                  copyText(list.join('\n'), `Copied ${list.length} phone number(s).`);
                }}
                className="px-2.5 py-1.5 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer whitespace-nowrap shrink-0"
              >
                Copy Phones
              </button>
              <button
                type="button"
                onClick={() => {
                  const list = Array.from(new Set(targetExportList.map((r) => r.fields.linkedInUrl).filter(Boolean)));
                  copyText(list.join('\n'), `Copied ${list.length} LinkedIn URL(s).`);
                }}
                className="px-2.5 py-1.5 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer whitespace-nowrap shrink-0"
              >
                Copy LinkedIn URLs
              </button>
              <button
                type="button"
                onClick={() => {
                  const { headers, rows } = buildExportData(targetExportList);
                  copyText(toExcelTsv(headers, rows), 'Copied table for Excel / Google Sheets.');
                }}
                className="ext-extra-excel-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-semibold bg-teal-600 text-white hover:bg-teal-700 cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> Copy for Excel
              </button>
              <button
                type="button"
                onClick={() => {
                  const { headers, rows } = buildExportData(targetExportList);
                  triggerDownload('b2b-enriched-leads.csv', buildCsvString(headers, rows), 'text/csv');
                }}
                className="ext-extra-export-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  const { headers, rows } = buildExportData(targetExportList);
                  downloadXlsxFile('b2b-enriched-leads.xlsx', 'B2B Enriched Leads', headers, rows);
                }}
                className="ext-extra-export-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer whitespace-nowrap shrink-0"
              >
                Excel (.xlsx)
              </button>
              <button
                type="button"
                onClick={() => triggerDownload('b2b-enriched-leads.json', JSON.stringify(targetExportList, null, 2), 'application/json')}
                className="ext-extra-export-btn px-2.5 py-1.5 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer whitespace-nowrap shrink-0"
              >
                JSON
              </button>
              <button
                type="button"
                onClick={() => {
                  const { headers, rows } = buildExportData(targetExportList);
                  triggerDownload('b2b-enriched-leads.txt', [headers.join(' | '), ...rows.map((r) => r.join(' | '))].join('\n'), 'text/plain');
                }}
                className="ext-extra-export-btn px-2.5 py-1.5 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer whitespace-nowrap shrink-0"
              >
                TXT
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onSaveRecords(
                    targetExportList.map((r) => ({
                      title: r.fields.companyName || r.fields.officialWebsite || 'Enriched Lead',
                      url: r.fields.officialWebsite || r.fields.linkedInUrl || '',
                      sourceUrl: r.fields.sourceUrl || r.fields.officialWebsite || '',
                      category: 'Business Research',
                      verificationStatus:
                        r.overallVerificationStatus === 'Verified'
                          ? 'verified'
                          : r.overallVerificationStatus === 'Partially Verified'
                          ? 'incomplete'
                          : 'unverified',
                      toolId,
                      details: { ...r.fields, enrichmentStatus: r.overallVerificationStatus },
                    }))
                  );
                }}
                className="ext-extra-save-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-semibold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Save className="w-3.5 h-3.5" /> Save to Workspace
              </button>
            </div>

            <details>
              <summary className="cursor-pointer font-semibold text-slate-600 dark:text-slate-300">
                Select Export Columns ({exportCols.size} active)
              </summary>
              <div className="flex flex-wrap gap-2 mt-2">
                {ENRICHMENT_FIELD_CATALOG.map((col) => (
                  <label
                    key={col.key}
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={exportCols.has(col.key)}
                      onChange={(e) => {
                        const next = new Set(exportCols);
                        if (e.target.checked) next.add(col.key);
                        else next.delete(col.key);
                        setExportCols(next);
                      }}
                    />
                    <span>{col.label}</span>
                  </label>
                ))}
              </div>
            </details>
          </div>

          {/* Results Table */}
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="p-2.5 w-8">
                    <input
                      type="checkbox"
                      checked={pageItems.length > 0 && pageItems.every((r) => selectedIds.has(r.id))}
                      onChange={(e) => {
                        const next = new Set(selectedIds);
                        pageItems.forEach((r) => (e.target.checked ? next.add(r.id) : next.delete(r.id)));
                        setSelectedIds(next);
                      }}
                    />
                  </th>
                  <th className="p-2.5">Company</th>
                  <th className="p-2.5">Website</th>
                  <th className="p-2.5">Business Email</th>
                  <th className="p-2.5">Phone</th>
                  <th className="p-2.5">Contact</th>
                  <th className="p-2.5">Verification</th>
                  <th className="p-2.5">Completeness</th>
                  <th className="p-2.5">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {pageItems.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                    <td className="p-2.5">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(rec.id)}
                        onChange={(e) => {
                          const next = new Set(selectedIds);
                          if (e.target.checked) next.add(rec.id);
                          else next.delete(rec.id);
                          setSelectedIds(next);
                        }}
                      />
                    </td>
                    <td className="p-2.5 font-semibold text-slate-900 dark:text-slate-100">
                      {rec.fields.companyName || '—'}
                      {rec.isDuplicate && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded text-[10px] bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          Duplicate
                        </span>
                      )}
                    </td>
                    <td className="p-2.5 max-w-[180px] truncate">
                      {/^https?:\/\//i.test(rec.fields.officialWebsite || '') ? (
                        <a
                          href={rec.fields.officialWebsite}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          {rec.fields.officialWebsite}
                        </a>
                      ) : (
                        rec.fields.officialWebsite || 'Not Found'
                      )}
                    </td>
                    <td className="p-2.5 font-mono">{rec.fields.businessEmail || 'Not Found'}</td>
                    <td className="p-2.5">{rec.fields.phoneNumber ? stripPhone(rec.fields.phoneNumber) : 'Not Found'}</td>
                    <td className="p-2.5">
                      {rec.fields.contactPerson
                        ? `${rec.fields.contactPerson}${rec.fields.jobTitle ? ` (${rec.fields.jobTitle})` : ''}`
                        : 'Not Found'}
                    </td>
                    <td className="p-2.5">
                      <span className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-semibold ${statusPillClass(rec.overallVerificationStatus)}`}>
                        {rec.overallVerificationStatus}
                      </span>
                    </td>
                    <td className="p-2.5 tabular-nums">
                      {rec.completenessScore}% (+{rec.newlyDiscoveredFields.length} new)
                    </td>
                    <td className="p-2.5">
                      <button
                        type="button"
                        onClick={() => setInspectedId(inspectedId === rec.id ? null : rec.id)}
                        className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {inspectedId === rec.id ? 'Hide' : 'Inspect'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {totalPages > 1 && (
              <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => p - 1)}
                  className="px-3 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-50 cursor-pointer"
                >
                  Previous
                </button>
                <span className="tabular-nums">Page {currentPage} of {totalPages}</span>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => p + 1)}
                  className="px-3 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-50 cursor-pointer"
                >
                  Next
                </button>
              </div>
            )}
          </div>

          {/* Field Provenance Inspector */}
          {inspectedRecord && (
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Field Provenance &amp; Verification: {inspectedRecord.fields.companyName || inspectedRecord.fields.officialWebsite}
                </h3>
                <button
                  type="button"
                  onClick={() => setInspectedId(null)}
                  className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Close
                </button>
              </div>
              {inspectedRecord.warnings.length > 0 && (
                <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800">
                  {inspectedRecord.warnings.join(' · ')}
                </div>
              )}
              <div className="overflow-x-auto max-h-80 border border-slate-200 dark:border-slate-800 rounded-lg">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="p-2">Field</th>
                      <th className="p-2">Value</th>
                      <th className="p-2">New?</th>
                      <th className="p-2">Status</th>
                      <th className="p-2">Confidence</th>
                      <th className="p-2">Source URL</th>
                      <th className="p-2">Last Checked</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {ENRICHMENT_FIELD_CATALOG.map((fc) => {
                      const meta = inspectedRecord.fieldMeta[fc.key];
                      const val = inspectedRecord.fields[fc.key];
                      const isNew = inspectedRecord.newlyDiscoveredFields.includes(fc.key);
                      return (
                        <tr key={fc.key}>
                          <td className="p-2 font-semibold">{fc.label}</td>
                          <td className="p-2">{val || <span className="text-slate-400">Not Found</span>}</td>
                          <td className="p-2">
                            {isNew && (
                              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                                <CheckCircle2 className="w-3 h-3" /> New
                              </span>
                            )}
                          </td>
                          <td className="p-2">
                            <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${statusPillClass(meta?.verificationStatus || 'Not Found')}`}>
                              {meta?.verificationStatus || 'Not Found'}
                            </span>
                          </td>
                          <td className="p-2">{meta?.confidence || 'None'}</td>
                          <td className="p-2 max-w-[180px] truncate">
                            {/^https?:\/\//i.test(meta?.sourceUrl || '') ? (
                              <a href={meta.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 dark:text-blue-400 hover:underline">
                                {meta.sourceUrl}
                              </a>
                            ) : (
                              meta?.sourceUrl || '—'
                            )}
                          </td>
                          <td className="p-2 whitespace-nowrap">
                            {meta?.lastChecked ? new Date(meta.lastChecked).toLocaleString() : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
        </>
      )}
    </div>
  );
}
