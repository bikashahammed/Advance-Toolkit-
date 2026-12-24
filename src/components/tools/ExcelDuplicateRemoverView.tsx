import React, { useMemo, useState } from 'react';
import {
  Copy,
  Download,
  FileSpreadsheet,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { ToolNavButtons } from './ToolNavHeader';
import {
  buildDedupeExportFile,
  buildExcelClipboardTsv,
  DedupeComparisonMode,
  DedupeOptions,
  DedupeResult,
  DEFAULT_DEDUPE_OPTIONS,
  detectWebsiteAndPhoneColumns,
  parseSpreadsheetFile,
  parseTabularText,
  runExcelDuplicateRemovalAsync,
} from '../../lib/excelDuplicateRemover';

interface Props {
  onRecordRun: (toolId: string, summary: string, duplicatesDelta?: number) => Promise<void>;
  onNotify: (msg: string) => void;
  onBackToTools: () => void;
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

export function ExcelDuplicateRemoverView({
  onRecordRun,
  onNotify,
  onBackToTools,
  guardRun,
}: Props) {
  const toolId = 'advanced-excel-duplicate-remover';

  const [rawText, setRawText] = useState('');
  const [uploadedRows, setUploadedRows] = useState<string[][] | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [options, setOptions] = useState<DedupeOptions>({ ...DEFAULT_DEDUPE_OPTIONS });
  const [result, setResult] = useState<DedupeResult | null>(null);
  const [activeTab, setActiveTab] = useState<'cleaned' | 'duplicates'>('cleaned');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 100;
  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState({ processed: 0, total: 0, percent: 0 });

  const previewRowsForColumns = useMemo(() => {
    if (uploadedRows) return uploadedRows;
    if (!rawText.trim()) return [];
    return parseTabularText(rawText).rows;
  }, [uploadedRows, rawText]);

  const detectedPreviewCols = useMemo(() => {
    if (!previewRowsForColumns.length) {
      return { urlColIndex: 0, phoneColIndex: 1, urlHeader: 'Column 1', phoneHeader: 'Column 2', colOptions: [] as Array<{ index: number; label: string }> };
    }
    const header = options.includeHeaderRow && previewRowsForColumns.length ? previewRowsForColumns[0] : [];
    const maxCols = previewRowsForColumns.reduce((m, r) => Math.max(m, r.length), 0);
    const detected = detectWebsiteAndPhoneColumns(previewRowsForColumns, options.includeHeaderRow, -1, -1);
    const colOptions = Array.from({ length: maxCols }, (_, i) => ({
      index: i,
      label: `Col ${i + 1}: ${header[i]?.trim() || `Column ${i + 1}`}`,
    }));
    return { ...detected, colOptions };
  }, [previewRowsForColumns, options.includeHeaderRow]);

  const headers = useMemo(() => {
    if (!result) return [];
    if (result.headerRow?.length) {
      return result.headerRow.map((h, i) => (h.trim() ? h : `Column ${i + 1}`));
    }
    return Array.from({ length: result.stats.totalColumns }, (_, i) => `Column ${i + 1}`);
  }, [result]);

  const filteredUnique = useMemo(() => {
    if (!result) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return result.uniqueRows;
    return result.uniqueRows.filter((r) => r.some((c) => String(c ?? '').toLowerCase().includes(q)));
  }, [result, searchQuery]);

  const filteredDuplicates = useMemo(() => {
    if (!result) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return result.duplicateRows;
    return result.duplicateRows.filter(
      (d) =>
        d.row.some((c) => String(c ?? '').toLowerCase().includes(q)) ||
        String(d.matchedOn || '').toLowerCase().includes(q) ||
        String(d.removedRowNumber).includes(q) ||
        String(d.originalRowNumber).includes(q)
    );
  }, [result, searchQuery]);

  const activeListLength = activeTab === 'duplicates' ? filteredDuplicates.length : filteredUnique.length;
  const totalPages = Math.max(1, Math.ceil(activeListLength / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;

  const getKeyBadge = (colIdx: number) => {
    const mode = result?.stats.comparisonMode || options.comparisonMode;
    if (mode === 'first_n_cols') {
      return colIdx < (result?.stats.comparisonColumns ?? options.comparisonColumns) ? `Key ${colIdx + 1}` : '';
    }
    const urlIdx = result?.stats.urlColIndex ?? detectedPreviewCols.urlColIndex;
    const phoneIdx = result?.stats.phoneColIndex ?? detectedPreviewCols.phoneColIndex;
    const badges: string[] = [];
    if (mode !== 'phone_only' && colIdx === urlIdx) badges.push('URL Key');
    if (mode !== 'url_only' && colIdx === phoneIdx) badges.push('Phone Key');
    return badges.join(' · ');
  };

  const handleRun = async () => {
    await guardRun(toolId, async () => {
      let rows = uploadedRows;
      if (!rows) {
        if (!rawText.trim()) {
          onNotify('Paste your Excel worksheet or upload a local CSV/TSV/XLSX file first.');
          return;
        }
        rows = parseTabularText(rawText).rows;
      }
      if (!rows.length) {
        onNotify('No tabular rows found in input.');
        return;
      }

      setIsRunning(true);
      try {
        const res = await runExcelDuplicateRemovalAsync(rows, options, (p) => setProgress(p));
        setResult(res);
        setPage(1);
        setSearchQuery('');
        await onRecordRun(
          toolId,
          `Processed ${res.stats.totalInputRows} rows by Website URL & Phone Number — removed ${res.stats.duplicateRowsRemoved} duplicate(s), kept ${res.stats.uniqueRows} unique rows.`,
          res.stats.duplicateRowsRemoved
        );
        onNotify(`Done! Kept ${res.stats.uniqueRows} unique row(s) and removed ${res.stats.duplicateRowsRemoved} duplicate(s).`);
      } finally {
        setIsRunning(false);
      }
    });
  };

  const handleCopyCleaned = async () => {
    if (!result || !result.uniqueRows.length) {
      onNotify('Run Remove Duplicates first before copying.');
      return;
    }
    const allRows: string[][] = [];
    if (options.includeHeaderRow && result.headerRow) allRows.push(result.headerRow);
    allRows.push(...result.uniqueRows);
    const tsv = buildExcelClipboardTsv(allRows);
    await navigator.clipboard.writeText(tsv);
    onNotify(`Copied ${allRows.length} cleaned row(s) as Excel-ready TSV.`);
  };

  const handleExport = (fmt: 'xlsx' | 'csv' | 'tsv' | 'txt' | 'json') => {
    if (!result || !result.uniqueRows.length) {
      onNotify('No cleaned rows available to export.');
      return;
    }
    const payload = buildDedupeExportFile(result, options.includeHeaderRow, fmt);
    const baseName = uploadedFileName ? uploadedFileName.replace(/\.[^.]+$/, '') : 'cleaned-worksheet';
    const filename = `${baseName}-deduplicated.${payload.ext}`;
    if (payload.bytes) {
      triggerDownload(filename, payload.bytes, payload.mime);
    } else if (payload.data !== undefined) {
      triggerDownload(filename, payload.data, payload.mime);
    }
    onNotify(`Exported cleaned worksheet to ${fmt.toUpperCase()}.`);
  };

  const showUrlColPicker = options.comparisonMode === 'url_or_phone' || options.comparisonMode === 'url_and_phone' || options.comparisonMode === 'url_only';
  const showPhoneColPicker = options.comparisonMode === 'url_or_phone' || options.comparisonMode === 'url_and_phone' || options.comparisonMode === 'phone_only';

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-600/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Advanced Excel Duplicate Remover
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              100% Local Processing — Auto-detects Website URL &amp; Phone Number columns, removes duplicate rows matching URL or Phone, keeps the first occurrence, and preserves all columns &amp; leading zeros.
            </p>
          </div>
        </div>
        <ToolNavButtons onBackToTools={onBackToTools} compact />
      </div>

      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
            Paste Excel / Google Sheets Worksheet or Upload Local File (.xlsx / .csv / .tsv)
          </label>
          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Upload Local Spreadsheet
              <input
                type="file"
                accept=".xlsx,.csv,.tsv,.txt"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const parsed = await parseSpreadsheetFile(file);
                    setUploadedRows(parsed.rows);
                    setUploadedFileName(file.name);
                    setRawText('');
                    onNotify(`Loaded ${parsed.rows.length} rows locally from ${file.name}. Click Remove Duplicates.`);
                  } catch (err) {
                    onNotify(err instanceof Error ? err.message : 'Unable to parse uploaded spreadsheet.');
                  }
                }}
              />
            </label>
            {uploadedFileName && (
              <span className="text-xs text-blue-600 dark:text-blue-400 font-semibold">
                {uploadedFileName} ({uploadedRows?.length || 0} rows)
              </span>
            )}
          </div>
        </div>

        <textarea
          rows={8}
          value={rawText}
          onChange={(e) => {
            setRawText(e.target.value);
            if (e.target.value.trim()) {
              setUploadedRows(null);
              setUploadedFileName('');
            }
          }}
          placeholder="Paste Your Entire Excel Worksheet Here (with Website URL & Phone Number columns)..."
          className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />

        {/* Options Panel */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold">Website URL &amp; Phone Number Deduplication Options</span>
            <select
              value={options.comparisonMode}
              onChange={(e) =>
                setOptions((o) => ({ ...o, comparisonMode: e.target.value as DedupeComparisonMode }))
              }
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            >
              <option value="url_or_phone">Website URL or Phone Number (Match Either · Recommended)</option>
              <option value="url_and_phone">Website URL &amp; Phone Number (Both Must Match)</option>
              <option value="url_only">Website URL Only</option>
              <option value="phone_only">Phone Number Only</option>
              <option value="first_n_cols">First N Columns (Col A–B / Custom Columns)</option>
            </select>
          </div>

          <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs ${options.comparisonMode === 'first_n_cols' ? '' : 'hidden'}`}>
            {showUrlColPicker && (
              <div className="space-y-1 hidden" aria-hidden="true">
                <label className="block font-semibold">Website URL Column</label>
                <select
                  value={options.websiteColIndex}
                  onChange={(e) =>
                    setOptions((o) => ({ ...o, websiteColIndex: Number(e.target.value) }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value={-1}>
                    {previewRowsForColumns.length
                      ? `Auto-Detect (${detectedPreviewCols.urlHeader} · Col ${detectedPreviewCols.urlColIndex + 1})`
                      : 'Auto-Detect from Worksheet Headers / Content'}
                  </option>
                  {detectedPreviewCols.colOptions.map((c) => (
                    <option key={c.index} value={c.index}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {showPhoneColPicker && (
              <div className="space-y-1 hidden" aria-hidden="true">
                <label className="block font-semibold">Phone Number Column</label>
                <select
                  value={options.phoneColIndex}
                  onChange={(e) =>
                    setOptions((o) => ({ ...o, phoneColIndex: Number(e.target.value) }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value={-1}>
                    {previewRowsForColumns.length
                      ? `Auto-Detect (${detectedPreviewCols.phoneHeader} · Col ${detectedPreviewCols.phoneColIndex + 1})`
                      : 'Auto-Detect from Worksheet Headers / Content'}
                  </option>
                  {detectedPreviewCols.colOptions.map((c) => (
                    <option key={c.index} value={c.index}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {options.comparisonMode === 'first_n_cols' && (
              <div className="space-y-1">
                <label className="block font-semibold">Comparison Columns</label>
                <select
                  value={options.comparisonColumns}
                  onChange={(e) =>
                    setOptions((o) => ({ ...o, comparisonColumns: Number(e.target.value) || 2 }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value={2}>First 2 Columns (Col A–B)</option>
                  <option value={3}>First 3 Columns (Col A–C)</option>
                  <option value={4}>First 4 Columns (Col A–D)</option>
                  <option value={5}>First 5 Columns (Col A–E)</option>
                </select>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
            {(
              [
                ['matchRootDomain', 'Match Root Website Domain (site.com/a = site.com)'],
                ['trimWhitespace', 'Trim Whitespace'],
                ['includeHeaderRow', 'Include Header Row'],
                ['showRemovedDuplicates', 'Show Removed Duplicate Rows'],
                ['preserveRowOrder', 'Preserve Original Row Order'],
                ['caseSensitive', 'Case-Sensitive Text Match (First N Cols)'],
              ] as Array<[keyof DedupeOptions, string]>
            ).map(([k, label]) => (
              <label key={k} className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(options[k])}
                  onChange={(e) => setOptions((prev) => ({ ...prev, [k]: e.target.checked }))}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Main Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isRunning}
            onClick={handleRun}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Remove Duplicates
          </button>
          <button
            type="button"
            onClick={handleCopyCleaned}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy Cleaned Data
          </button>
          <button
            type="button"
            onClick={() => handleExport('xlsx')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download Excel File
          </button>
          <button
            type="button"
            onClick={() => {
              setRawText('');
              setUploadedRows(null);
              setUploadedFileName('');
              setResult(null);
              setSearchQuery('');
              setProgress({ processed: 0, total: 0, percent: 0 });
              onNotify('Cleared worksheet data.');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Data
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold">Export Cleaned Data:</span>
          {(['csv', 'tsv', 'txt', 'json'] as const).map((fmt) => (
            <button
              key={fmt}
              type="button"
              onClick={() => handleExport(fmt)}
              className="px-3 py-1.5 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {fmt.toUpperCase()}
            </button>
          ))}
        </div>

        {isRunning && (
          <div className="space-y-1">
            <div className="text-[11px] text-slate-500">
              Checking Website URL &amp; Phone Number duplicates — {progress.processed} / {progress.total} ({progress.percent}%)
            </div>
            <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div className="h-full bg-emerald-600" style={{ width: `${progress.percent}%` }} />
            </div>
          </div>
        )}
      </div>

      {/* Summary Statistics */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          { label: 'Total Input Rows', value: result?.stats.totalInputRows ?? 0, border: 'border-t-blue-600' },
          { label: 'Unique Rows', value: result?.stats.uniqueRows ?? 0, border: 'border-t-emerald-600' },
          { label: 'Duplicate Rows Removed', value: result?.stats.duplicateRowsRemoved ?? 0, border: 'border-t-rose-600' },
          {
            label: 'Matched Key Columns',
            value:
              result?.stats.comparisonMode === 'first_n_cols'
                ? `First ${result.stats.comparisonColumns} Cols`
                : result?.stats.urlHeader && result?.stats.phoneHeader
                ? `${result.stats.urlHeader} · ${result.stats.phoneHeader}`
                : 'URL & Phone',
            border: 'border-t-violet-600',
          },
          { label: 'Processing Status', value: result?.stats.processingStatus ?? 'Idle', border: 'border-t-cyan-600' },
        ].map((st) => (
          <div
            key={st.label}
            className={`bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 border-t-4 ${st.border} rounded-xl p-3.5`}
          >
            <div className="text-base font-extrabold font-mono tabular-nums text-slate-900 dark:text-white truncate" title={String(st.value)}>
              {st.value}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{st.label}</div>
          </div>
        ))}
      </div>

      {/* Preview Table */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800 gap-1 text-xs">
            <button
              type="button"
              onClick={() => {
                setActiveTab('cleaned');
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                activeTab === 'cleaned'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              Cleaned Worksheet ({result?.uniqueRows.length ?? 0})
            </button>
            {options.showRemovedDuplicates && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('duplicates');
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                  activeTab === 'duplicates'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                Removed Duplicate Rows Preview ({result?.duplicateRows.length ?? 0})
              </button>
            )}
          </div>

          <input
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search rows across all columns..."
            className="w-full sm:w-72 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
          />
        </div>

        <div className="overflow-auto border border-slate-200 dark:border-slate-800 rounded-xl max-h-[430px]">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900 sticky top-0 text-slate-600 dark:text-slate-300">
              <tr>
                {activeTab === 'duplicates' ? (
                  <>
                    <th className="p-2.5 border-b border-slate-200 dark:border-slate-800 whitespace-nowrap">Removed Row #</th>
                    <th className="p-2.5 border-b border-slate-200 dark:border-slate-800 whitespace-nowrap">Matched Original #</th>
                    <th className="p-2.5 border-b border-slate-200 dark:border-slate-800 whitespace-nowrap">Match Basis</th>
                  </>
                ) : (
                  <th className="p-2.5 border-b border-slate-200 dark:border-slate-800">#</th>
                )}
                {headers.map((h, colIdx) => {
                  const badge = getKeyBadge(colIdx);
                  return (
                    <th key={colIdx} className="p-2.5 border-b border-slate-200 dark:border-slate-800 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        <span>{h}</span>
                        {badge && (
                          <span className="px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-[10px]">
                            {badge}
                          </span>
                        )}
                      </span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {!result ? (
                <tr>
                  <td colSpan={Math.max(1, headers.length + 1)} className="p-8 text-center text-slate-500">
                    Paste your Excel worksheet or upload a file and click Remove Duplicates.
                  </td>
                </tr>
              ) : activeTab === 'duplicates' ? (
                filteredDuplicates.slice(startIdx, startIdx + pageSize).length === 0 ? (
                  <tr>
                    <td colSpan={Math.max(3, headers.length + 3)} className="p-8 text-center text-slate-500">
                      No duplicate rows were detected for Website URL or Phone Number.
                    </td>
                  </tr>
                ) : (
                  filteredDuplicates.slice(startIdx, startIdx + pageSize).map((d, idx) => (
                    <tr key={`${d.removedRowNumber}-${idx}`}>
                      <td className="p-2.5 font-bold text-rose-600 whitespace-nowrap">Row {d.removedRowNumber}</td>
                      <td className="p-2.5 font-semibold text-blue-600 whitespace-nowrap">Matches Row {d.originalRowNumber}</td>
                      <td className="p-2.5 font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">{d.matchedOn || 'Matched'}</td>
                      {headers.map((_, c) => (
                        <td key={c} className="p-2.5 max-w-[240px] truncate whitespace-nowrap" title={d.row[c] ?? ''}>
                          {d.row[c] ?? ''}
                        </td>
                      ))}
                    </tr>
                  ))
                )
              ) : filteredUnique.slice(startIdx, startIdx + pageSize).length === 0 ? (
                <tr>
                  <td colSpan={Math.max(1, headers.length + 1)} className="p-8 text-center text-slate-500">
                    No matching rows.
                  </td>
                </tr>
              ) : (
                filteredUnique.slice(startIdx, startIdx + pageSize).map((row, idx) => (
                  <tr key={startIdx + idx} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                    <td className="p-2.5 text-slate-400">{startIdx + idx + 1}</td>
                    {headers.map((_, c) => (
                      <td key={c} className="p-2.5 max-w-[240px] truncate whitespace-nowrap" title={row[c] ?? ''}>
                        {row[c] ?? ''}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {activeListLength > pageSize && (
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500">
              Showing {startIdx + 1}–{Math.min(startIdx + pageSize, activeListLength)} of {activeListLength} rows (Page {safePage} of {totalPages})
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
