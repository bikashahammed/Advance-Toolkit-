/**
 * Advance Toolkit — Advanced Excel Duplicate Remover UI (Chrome Extension Integrated Module)
 * 100% Local Processing — Removes duplicate rows based on Website URL & Phone Number, keeping first occurrence & formatting.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { parseTabularFileUpload, parseTabularTextInput } from '../tools/excel-dedupe/tabular-data-parser.js';
import { runDuplicateRemovalAsync } from '../tools/excel-dedupe/processing-worker.js';
import { detectWebsiteAndPhoneColumns } from '../tools/excel-dedupe/row-normalizer.js';
import { ExcelDedupeResultManager } from '../tools/excel-dedupe/result-manager.js';
import { renderExcelDedupeTablePreview } from '../tools/excel-dedupe/table-preview.js';
import { buildClipboardTsvFromRows } from '../tools/excel-dedupe/clipboard-export.js';
import {
  buildDedupeCsvExport,
  buildDedupeJsonExport,
  buildDedupeTsvExport,
  buildDedupeTxtExport,
  buildDedupeXlsxExport,
} from '../tools/excel-dedupe/spreadsheet-export.js';
import {
  clearDedupeHistory,
  loadDedupeHistory,
  saveDedupeHistoryEntry,
} from '../tools/excel-dedupe/history-manager.js';

function mk(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}

export async function mountExcelDuplicateRemoverExtensionUI({
  container,
  executeToolWithGuard,
  recordToolExecution,
  copyTextToClipboard,
  downloadFile,
  downloadBinaryFile,
  showToast,
  onBackToTools,
}) {
  container.innerHTML = '';
  const toolId = 'advanced-excel-duplicate-remover';
  const resultManager = new ExcelDedupeResultManager();

  let loadedFileRows = null;
  let loadedFileName = '';
  let isProcessing = false;
  let cancelRequested = false;

  const options = {
    comparisonMode: 'url_or_phone',
    websiteColIndex: -1, // -1 = Auto-Detect
    phoneColIndex: -1,   // -1 = Auto-Detect
    comparisonColumns: 2,
    matchRootDomain: true,
    caseSensitive: false,
    trimWhitespace: true,
    consistentEmptyCells: true,
    showRemovedDuplicates: true,
    preserveRowOrder: true,
    includeHeaderRow: true,
  };

  const root = mk('div');
  root.style.display = 'flex';
  root.style.flexDirection = 'column';
  root.style.gap = '14px';

  // Header Card
  const headerCard = mk('div', 'card');
  headerCard.style.display = 'flex';
  headerCard.style.justifyContent = 'space-between';
  headerCard.style.alignItems = 'center';
  headerCard.style.gap = '12px';
  headerCard.style.flexWrap = 'wrap';

  const hLeft = mk('div');
  const hTitle = mk('h2', '', 'Advanced Excel Duplicate Remover');
  hTitle.style.fontSize = '17px';
  hTitle.style.fontWeight = '800';
  const hSub = mk(
    'p',
    '',
    '100% Local Processing — Automatically detects Website URL & Phone Number columns, removes duplicate rows matching URL or Phone, keeps the first occurrence, and preserves all columns & leading zeros.'
  );
  hSub.style.fontSize = '12px';
  hSub.style.color = 'var(--text-muted)';
  hLeft.append(hTitle, hSub);

  headerCard.append(hLeft);

  // Input Card
  const inputCard = mk('div', 'card');
  inputCard.style.display = 'flex';
  inputCard.style.flexDirection = 'column';
  inputCard.style.gap = '12px';

  const inputTopRow = mk('div');
  inputTopRow.style.display = 'flex';
  inputTopRow.style.justifyContent = 'space-between';
  inputTopRow.style.alignItems = 'center';
  inputTopRow.style.flexWrap = 'wrap';
  inputTopRow.style.gap = '8px';

  const inputLbl = mk('label', '', 'Paste Excel / Google Sheets Worksheet or Upload Local File (.xlsx / .csv / .tsv)');
  inputLbl.style.fontSize = '12.5px';
  inputLbl.style.fontWeight = '700';

  const fileLabel = mk('label', 'btn');
  fileLabel.style.cursor = 'pointer';
  fileLabel.textContent = 'Upload Local Spreadsheet';
  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = '.xlsx,.csv,.tsv,.txt';
  fileInput.style.display = 'none';
  fileLabel.appendChild(fileInput);

  const fileStatus = mk('span', '', '');
  fileStatus.style.fontSize = '11.5px';
  fileStatus.style.color = 'var(--accent)';

  const fileWrap = mk('div');
  fileWrap.style.display = 'flex';
  fileWrap.style.alignItems = 'center';
  fileWrap.style.gap = '8px';
  fileWrap.append(fileLabel, fileStatus);

  inputTopRow.append(inputLbl, fileWrap);

  const textArea = mk('textarea', 'textarea');
  textArea.rows = 8;
  textArea.style.minHeight = '175px';
  textArea.placeholder = 'Paste Your Entire Excel Worksheet Here (with Website URL & Phone Number columns)...';

  // Options / Settings Panel
  const optBox = mk('div');
  optBox.style.padding = '12px';
  optBox.style.borderRadius = '10px';
  optBox.style.border = '1px solid var(--border-color)';
  optBox.style.background = 'var(--bg-canvas)';
  optBox.style.display = 'flex';
  optBox.style.flexDirection = 'column';
  optBox.style.gap = '10px';

  const optHead = mk('div');
  optHead.style.display = 'flex';
  optHead.style.justifyContent = 'space-between';
  optHead.style.alignItems = 'center';
  optHead.style.flexWrap = 'wrap';
  optHead.style.gap = '8px';

  const optTitle = mk('div', '', 'Website URL & Phone Number Deduplication Options');
  optTitle.style.fontSize = '12px';
  optTitle.style.fontWeight = '700';

  const modeSelect = mk('select', 'select');
  modeSelect.style.width = 'auto';
  [
    ['url_or_phone', 'Website URL or Phone Number (Match Either · Recommended)'],
    ['url_and_phone', 'Website URL & Phone Number (Both Must Match)'],
    ['url_only', 'Website URL Only'],
    ['phone_only', 'Phone Number Only'],
    ['first_n_cols', 'First N Columns (Col A–B / Custom Columns)'],
  ].forEach(([val, lbl]) => {
    const o = document.createElement('option');
    o.value = val;
    o.textContent = lbl;
    modeSelect.appendChild(o);
  });

  const colSelectorsRow = mk('div');
  colSelectorsRow.style.display = 'grid';
  colSelectorsRow.style.gridTemplateColumns = 'repeat(auto-fit, minmax(220px, 1fr))';
  colSelectorsRow.style.gap = '10px';

  const urlColWrap = mk('div');
  urlColWrap.style.display = 'flex';
  urlColWrap.style.flexDirection = 'column';
  urlColWrap.style.gap = '4px';
  const urlColLbl = mk('label', '', 'Website URL Column');
  urlColLbl.style.fontSize = '11.5px';
  urlColLbl.style.fontWeight = '600';
  const urlColSelect = mk('select', 'select');
  urlColWrap.append(urlColLbl, urlColSelect);

  const phoneColWrap = mk('div');
  phoneColWrap.style.display = 'flex';
  phoneColWrap.style.flexDirection = 'column';
  phoneColWrap.style.gap = '4px';
  const phoneColLbl = mk('label', '', 'Phone Number Column');
  phoneColLbl.style.fontSize = '11.5px';
  phoneColLbl.style.fontWeight = '600';
  const phoneColSelect = mk('select', 'select');
  phoneColWrap.append(phoneColLbl, phoneColSelect);

  const nColsWrap = mk('div');
  nColsWrap.style.display = 'none';
  nColsWrap.style.flexDirection = 'column';
  nColsWrap.style.gap = '4px';
  const nColsLbl = mk('label', '', 'Comparison Columns');
  nColsLbl.style.fontSize = '11.5px';
  nColsLbl.style.fontWeight = '600';
  const compSelect = mk('select', 'select');
  [
    [2, 'First 2 Columns (Col A–B)'],
    [3, 'First 3 Columns (Col A–C)'],
    [4, 'First 4 Columns (Col A–D)'],
    [5, 'First 5 Columns (Col A–E)'],
  ].forEach(([val, lbl]) => {
    const o = document.createElement('option');
    o.value = String(val);
    o.textContent = lbl;
    compSelect.appendChild(o);
  });
  compSelect.addEventListener('change', () => {
    options.comparisonColumns = Number(compSelect.value) || 2;
  });
  nColsWrap.append(nColsLbl, compSelect);

  colSelectorsRow.append(urlColWrap, phoneColWrap, nColsWrap);

  function refreshColumnDropdowns(rowsOverride = null) {
    const sampleRows = rowsOverride || loadedFileRows || (textArea.value.trim() ? parseTabularTextInput(textArea.value).rows : []);
    const header = options.includeHeaderRow && sampleRows.length ? sampleRows[0] : [];
    const maxCols = sampleRows.reduce((m, r) => Math.max(m, r.length), 0);
    const detected = sampleRows.length
      ? detectWebsiteAndPhoneColumns(sampleRows, options.includeHeaderRow, {
          websiteColIndex: -1,
          phoneColIndex: -1,
        })
      : { urlColIndex: 0, phoneColIndex: 1, urlHeader: 'Column 1', phoneHeader: 'Column 2' };

    const rebuildSelect = (sel, autoIdx, autoName, currentVal) => {
      sel.innerHTML = '';
      const autoOpt = document.createElement('option');
      autoOpt.value = '-1';
      autoOpt.textContent = sampleRows.length
        ? `Auto-Detect (${autoName} · Col ${autoIdx + 1})`
        : 'Auto-Detect from Worksheet Headers / Content';
      sel.appendChild(autoOpt);
      const count = Math.max(maxCols, header.length, 6);
      for (let c = 0; c < count; c++) {
        const opt = document.createElement('option');
        opt.value = String(c);
        const hName = header[c] && String(header[c]).trim() ? String(header[c]).trim() : `Column ${c + 1}`;
        opt.textContent = `Col ${c + 1}: ${hName}`;
        sel.appendChild(opt);
      }
      sel.value = String(currentVal);
    };

    rebuildSelect(urlColSelect, detected.urlColIndex, detected.urlHeader, options.websiteColIndex);
    rebuildSelect(phoneColSelect, detected.phoneColIndex, detected.phoneHeader, options.phoneColIndex);
  }

  function syncModeVisibility() {
    const m = options.comparisonMode;
    // Website URL Column & Phone Number Column stay auto-selected (-1) while hidden from UI
    urlColWrap.style.display = 'none';
    phoneColWrap.style.display = 'none';
    nColsWrap.style.display = m === 'first_n_cols' ? 'flex' : 'none';
    colSelectorsRow.style.display = m === 'first_n_cols' ? 'grid' : 'none';
  }

  modeSelect.addEventListener('change', () => {
    options.comparisonMode = modeSelect.value;
    syncModeVisibility();
  });
  urlColSelect.addEventListener('change', () => {
    options.websiteColIndex = Number(urlColSelect.value);
  });
  phoneColSelect.addEventListener('change', () => {
    options.phoneColIndex = Number(phoneColSelect.value);
  });

  optHead.append(optTitle, modeSelect);

  fileInput.addEventListener('change', async () => {
    const f = fileInput.files && fileInput.files[0];
    if (!f) return;
    try {
      const parsed = await parseTabularFileUpload(f);
      loadedFileRows = parsed.rows;
      loadedFileName = f.name;
      fileStatus.textContent = `Loaded "${f.name}" (${parsed.rows.length} rows × ${parsed.columnCount} columns)`;
      textArea.value = '';
      refreshColumnDropdowns(parsed.rows);
      showToast(`Loaded ${parsed.rows.length} rows locally from ${f.name}. Click Remove Duplicates.`);
    } catch (err) {
      loadedFileRows = null;
      loadedFileName = '';
      fileStatus.textContent = '';
      showToast(err && err.message ? err.message : 'Unable to read spreadsheet file.');
    }
  });

  textArea.addEventListener('input', () => {
    if (textArea.value.trim()) {
      loadedFileRows = null;
      loadedFileName = '';
      fileStatus.textContent = '';
      refreshColumnDropdowns();
    }
  });

  const optGrid = mk('div');
  optGrid.style.display = 'grid';
  optGrid.style.gridTemplateColumns = 'repeat(auto-fill, minmax(230px, 1fr))';
  optGrid.style.gap = '8px';

  const checkboxConfigs = [
    ['matchRootDomain', 'Match Root Website Domain (site.com/a = site.com)'],
    ['trimWhitespace', 'Trim Whitespace'],
    ['includeHeaderRow', 'Include Header Row'],
    ['showRemovedDuplicates', 'Show Removed Duplicate Rows'],
    ['preserveRowOrder', 'Preserve Original Row Order'],
    ['caseSensitive', 'Case-Sensitive Text Match (First N Cols)'],
  ];

  checkboxConfigs.forEach(([key, label]) => {
    const lbl = mk('label');
    lbl.style.display = 'flex';
    lbl.style.alignItems = 'center';
    lbl.style.gap = '7px';
    lbl.style.fontSize = '12px';
    lbl.style.cursor = 'pointer';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = Boolean(options[key]);
    cb.addEventListener('change', () => {
      options[key] = cb.checked;
      if (key === 'includeHeaderRow') refreshColumnDropdowns();
      if (key === 'showRemovedDuplicates') renderPreviewSection();
    });
    lbl.append(cb, mk('span', '', label));
    optGrid.appendChild(lbl);
  });

  optBox.append(optHead, colSelectorsRow, optGrid);
  refreshColumnDropdowns();
  syncModeVisibility();

  // Main Action Buttons
  const actionRow = mk('div');
  actionRow.style.display = 'flex';
  actionRow.style.gap = '8px';
  actionRow.style.flexWrap = 'wrap';
  actionRow.style.alignItems = 'center';

  const runBtn = mk('button', 'btn btn-primary', 'Remove Duplicates');
  const clearBtn = mk('button', 'btn', 'Clear Data');
  const copyCleanBtn = mk('button', 'btn btn-indigo', 'Copy Cleaned Data');
  const dlXlsxBtn = mk('button', 'btn btn-success', 'Download Excel File');
  [runBtn, clearBtn, copyCleanBtn, dlXlsxBtn].forEach((b) => {
    b.type = 'button';
  });

  actionRow.append(runBtn, copyCleanBtn, dlXlsxBtn, clearBtn);

  // Export format row
  const exportRow = mk('div', 'ext-extra-export-btn');
  exportRow.style.display = 'flex';
  exportRow.style.gap = '8px';
  exportRow.style.flexWrap = 'wrap';
  exportRow.style.alignItems = 'center';

  const exportLbl = mk('span', '', 'Export Cleaned Data:');
  exportLbl.style.fontSize = '12px';
  exportLbl.style.fontWeight = '700';

  const expCsvBtn = mk('button', 'btn', 'CSV');
  const expTsvBtn = mk('button', 'btn', 'TSV');
  const expTxtBtn = mk('button', 'btn', 'TXT');
  const expJsonBtn = mk('button', 'btn', 'JSON');
  [expCsvBtn, expTsvBtn, expTxtBtn, expJsonBtn].forEach((b) => {
    b.type = 'button';
  });
  exportRow.append(exportLbl, expCsvBtn, expTsvBtn, expTxtBtn, expJsonBtn);

  // Progress bar
  const progressBox = mk('div');
  progressBox.style.display = 'none';
  progressBox.style.flexDirection = 'column';
  progressBox.style.gap = '6px';
  const progressText = mk('div', '', '');
  progressText.style.fontSize = '12px';
  progressText.style.color = 'var(--text-secondary)';
  const progressTrack = mk('div', 'progress-track');
  const progressFill = mk('div', 'progress-fill');
  progressFill.style.width = '0%';
  progressTrack.appendChild(progressFill);
  progressBox.append(progressText, progressTrack);

  inputCard.append(inputTopRow, textArea, optBox, actionRow, exportRow, progressBox);

  // Summary Stats Card
  const statsStrip = mk('div');
  statsStrip.style.display = 'grid';
  statsStrip.style.gridTemplateColumns = 'repeat(auto-fit, minmax(170px, 1fr))';
  statsStrip.style.gap = '10px';

  // Preview Card
  const previewCard = mk('div', 'card');
  previewCard.style.display = 'flex';
  previewCard.style.flexDirection = 'column';
  previewCard.style.gap = '12px';

  const previewToolbar = mk('div');
  previewToolbar.style.display = 'flex';
  previewToolbar.style.justifyContent = 'space-between';
  previewToolbar.style.alignItems = 'center';
  previewToolbar.style.gap = '10px';
  previewToolbar.style.flexWrap = 'wrap';

  const viewTabs = mk('div', 'segmented-tabs');
  const tabCleanedBtn = mk('button', 'segmented-tab-btn active', 'Cleaned Worksheet (0)');
  const tabDupesBtn = mk('button', 'segmented-tab-btn', 'Removed Duplicate Rows Preview (0)');
  tabCleanedBtn.type = 'button';
  tabDupesBtn.type = 'button';
  viewTabs.append(tabCleanedBtn, tabDupesBtn);

  const previewSearch = mk('input', 'input');
  previewSearch.type = 'search';
  previewSearch.style.maxWidth = '280px';
  previewSearch.placeholder = 'Search rows across all columns...';
  previewSearch.addEventListener('input', () => {
    resultManager.searchQuery = previewSearch.value;
    resultManager.page = 1;
    renderPreviewTable();
  });

  previewToolbar.append(viewTabs, previewSearch);

  const tableHost = mk('div');
  previewCard.append(previewToolbar, tableHost);

  // Local History Footer Card
  const historyDetails = document.createElement('details');
  historyDetails.className = 'card';
  const histSummary = document.createElement('summary');
  histSummary.textContent = 'Local Run History (Metadata Only — No Data Uploaded)';
  histSummary.style.fontSize = '12px';
  histSummary.style.fontWeight = '700';
  histSummary.style.cursor = 'pointer';
  const histBody = mk('div');
  histBody.style.marginTop = '10px';
  historyDetails.append(histSummary, histBody);

  root.append(headerCard, inputCard, statsStrip, previewCard, historyDetails);
  container.appendChild(root);

  function renderStats() {
    statsStrip.innerHTML = '';
    const s = resultManager.stats;
    const keyInfo =
      s.comparisonMode === 'first_n_cols'
        ? `First ${s.comparisonColumns} Cols`
        : s.urlHeader && s.phoneHeader
        ? `${s.urlHeader} · ${s.phoneHeader}`
        : 'URL & Phone';
    [
      ['Total Input Rows', s.totalInputRows, '#3b82f6'],
      ['Unique Rows', s.uniqueRows, '#059669'],
      ['Duplicate Rows Removed', s.duplicateRowsRemoved, '#e11d48'],
      ['Matched Key Columns', keyInfo, '#7c3aed'],
      ['Processing Status', s.processingStatus === 'Ready' || !s.processingStatus ? 'Idle' : s.processingStatus, '#0284c7'],
    ].forEach(([lbl, val, col]) => {
      const chip = mk('div', 'summary-chip');
      chip.style.borderTop = `3px solid ${col}`;
      const v = mk('div', '', String(val));
      v.style.fontSize = typeof val === 'string' && val.length > 14 ? '13.5px' : '19px';
      v.style.fontWeight = '800';
      v.style.overflow = 'hidden';
      v.style.textOverflow = 'ellipsis';
      v.style.whiteSpace = 'nowrap';
      const l = mk('div', '', lbl);
      l.style.fontSize = '11.5px';
      l.style.color = 'var(--text-muted)';
      chip.append(v, l);
      statsStrip.appendChild(chip);
    });
  }

  function renderPreviewTable() {
    renderExcelDedupeTablePreview({
      container: tableHost,
      resultManager,
      onPageChange: () => renderPreviewTable(),
    });
  }

  function renderPreviewSection() {
    tabCleanedBtn.textContent = `Cleaned Worksheet (${resultManager.uniqueRows.length})`;
    tabDupesBtn.textContent = `Removed Duplicate Rows Preview (${resultManager.duplicateRows.length})`;
    tabDupesBtn.style.display = options.showRemovedDuplicates ? '' : 'none';
    if (!options.showRemovedDuplicates && resultManager.activeTab === 'duplicates') {
      resultManager.activeTab = 'cleaned';
    }
    tabCleanedBtn.classList.toggle('active', resultManager.activeTab === 'cleaned');
    tabDupesBtn.classList.toggle('active', resultManager.activeTab === 'duplicates');
    renderPreviewTable();
  }

  function renderHistory() {
    histBody.innerHTML = '';
    const entries = loadDedupeHistory();
    if (!entries.length) {
      const empty = mk('div', '', 'No local duplicate removal runs recorded yet.');
      empty.style.fontSize = '12px';
      empty.style.color = 'var(--text-muted)';
      histBody.appendChild(empty);
      return;
    }
    const clrHistBtn = mk('button', 'btn', 'Clear Local History');
    clrHistBtn.type = 'button';
    clrHistBtn.style.marginBottom = '8px';
    clrHistBtn.addEventListener('click', () => {
      clearDedupeHistory();
      renderHistory();
      showToast('Cleared local run history.');
    });
    histBody.appendChild(clrHistBtn);

    const list = mk('div');
    list.style.display = 'flex';
    list.style.flexDirection = 'column';
    list.style.gap = '6px';
    entries.forEach((e) => {
      const row = mk(
        'div',
        '',
        `${new Date(e.timestamp).toLocaleString()} — Input: ${e.totalInputRows} rows · Unique: ${e.uniqueRows} · Removed: ${e.duplicateRowsRemoved} · Columns: ${e.totalColumns} (${e.processingMs}ms)`
      );
      row.style.fontSize = '11.5px';
      row.style.color = 'var(--text-secondary)';
      list.appendChild(row);
    });
    histBody.appendChild(list);
  }

  tabCleanedBtn.addEventListener('click', () => {
    resultManager.activeTab = 'cleaned';
    resultManager.page = 1;
    renderPreviewSection();
  });

  tabDupesBtn.addEventListener('click', () => {
    resultManager.activeTab = 'duplicates';
    resultManager.page = 1;
    renderPreviewSection();
  });

  runBtn.addEventListener('click', async () => {
    if (isProcessing) return;
    await executeToolWithGuard(toolId, async () => {
      let parsedRows = loadedFileRows;
      if (!parsedRows) {
        const raw = textArea.value;
        if (!raw.trim()) {
          showToast('Paste your Excel worksheet or upload a local CSV/TSV/XLSX file first.');
          return;
        }
        const parsed = parseTabularTextInput(raw);
        parsedRows = parsed.rows;
      }

      if (!parsedRows.length) {
        showToast('No tabular rows found in the provided input.');
        return;
      }

      isProcessing = true;
      cancelRequested = false;
      runBtn.disabled = true;
      progressBox.style.display = 'flex';
      resultManager.stats.processingStatus = 'Processing...';
      renderStats();

      try {
        const out = await runDuplicateRemovalAsync(parsedRows, options, {
          shouldCancel: () => cancelRequested,
          onProgress: (p) => {
            progressText.textContent = `Checking Website URL & Phone Number duplicates — ${p.processed} / ${p.total} rows (${p.percent}%)`;
            progressFill.style.width = `${p.percent}%`;
          },
        });

        if (out.cancelled) return;

        resultManager.setResult(out, options);
        saveDedupeHistoryEntry(out.stats);
        renderStats();
        renderPreviewSection();
        renderHistory();

        await recordToolExecution(
          toolId,
          `Processed ${out.stats.totalInputRows} rows by Website URL & Phone Number — removed ${out.stats.duplicateRowsRemoved} duplicate(s), kept ${out.stats.uniqueRows} unique rows.`,
          out.stats.duplicateRowsRemoved
        );
        showToast(
          `Done! Kept ${out.stats.uniqueRows} unique row(s) and removed ${out.stats.duplicateRowsRemoved} duplicate(s).`
        );
      } finally {
        isProcessing = false;
        runBtn.disabled = false;
      }
    });
  });

  copyCleanBtn.addEventListener('click', async () => {
    const rows = resultManager.getAllCleanedRowsWithHeader();
    if (!rows.length) {
      showToast('Run Remove Duplicates first before copying.');
      return;
    }
    const tsv = buildClipboardTsvFromRows(rows);
    await copyTextToClipboard(tsv);
    showToast(`Copied ${rows.length} cleaned row(s) as Excel-ready TSV.`);
  });

  dlXlsxBtn.addEventListener('click', () => {
    if (!resultManager.uniqueRows.length) {
      showToast('No cleaned rows available to download.');
      return;
    }
    const bytes = buildDedupeXlsxExport(
      resultManager.headerRow,
      resultManager.uniqueRows,
      options.includeHeaderRow
    );
    const baseName = loadedFileName ? loadedFileName.replace(/\.[^.]+$/, '') : 'cleaned-worksheet';
    downloadBinaryFile(
      `${baseName}-deduplicated.xlsx`,
      bytes,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    showToast(`Downloaded Excel file (${resultManager.uniqueRows.length} data rows, leading zeros preserved).`);
  });

  expCsvBtn.addEventListener('click', () => {
    if (!resultManager.uniqueRows.length) return showToast('No cleaned rows to export.');
    downloadFile(
      `cleaned-worksheet-${Date.now()}.csv`,
      buildDedupeCsvExport(resultManager.headerRow, resultManager.uniqueRows, options.includeHeaderRow),
      'text/csv;charset=utf-8'
    );
    showToast('Exported CSV file.');
  });

  expTsvBtn.addEventListener('click', () => {
    const rows = resultManager.getAllCleanedRowsWithHeader();
    if (!rows.length) return showToast('No cleaned rows to export.');
    downloadFile(`cleaned-worksheet-${Date.now()}.tsv`, buildDedupeTsvExport(rows), 'text/tab-separated-values');
    showToast('Exported TSV file.');
  });

  expTxtBtn.addEventListener('click', () => {
    const rows = resultManager.getAllCleanedRowsWithHeader();
    if (!rows.length) return showToast('No cleaned rows to export.');
    downloadFile(`cleaned-worksheet-${Date.now()}.txt`, buildDedupeTxtExport(rows), 'text/plain');
    showToast('Exported TXT file.');
  });

  expJsonBtn.addEventListener('click', () => {
    if (!resultManager.uniqueRows.length) return showToast('No cleaned rows to export.');
    downloadFile(
      `cleaned-worksheet-${Date.now()}.json`,
      buildDedupeJsonExport(resultManager.headerRow, resultManager.uniqueRows, options.includeHeaderRow),
      'application/json'
    );
    showToast('Exported JSON file.');
  });

  clearBtn.addEventListener('click', () => {
    cancelRequested = true;
    isProcessing = false;
    runBtn.disabled = false;
    textArea.value = '';
    fileInput.value = '';
    loadedFileRows = null;
    loadedFileName = '';
    fileStatus.textContent = '';
    previewSearch.value = '';
    progressBox.style.display = 'none';
    resultManager.reset();
    refreshColumnDropdowns();
    renderStats();
    renderPreviewSection();
    showToast('Cleared worksheet input and results.');
  });

  renderStats();
  renderPreviewSection();
  renderHistory();
}
