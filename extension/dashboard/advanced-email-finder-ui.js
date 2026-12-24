/**
 * Advance Toolkit — Advanced Email Finder UI (Chrome Extension Integrated Module)
 * Independent tool integrated into Additional Tools / Tools Menu without altering existing views.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { EmailDeduplicator } from '../tools/email-finder/email-deduplicator.js';
import { mountDualModeSwitcher } from './ai-mode-ui.js';
import { ProcessingQueue } from '../tools/email-finder/processing-queue.js';
import { extractEmailsFromTextBlock, extractEmailsInChunks } from '../tools/email-finder/text-extractor.js';
import { detectPublicUrlsInText } from '../tools/email-finder/url-detector.js';
import { runAuthorizedWebResearch } from '../tools/email-finder/web-research.js';
import { executeOptionalEmailSearch, SEARCH_PROVIDER_MODES } from '../tools/email-finder/search-provider.js';
import { EMAIL_FINDER_FILTERS, EmailResultManager } from '../tools/email-finder/result-manager.js';
import {
  buildAllEmailsCopyText,
  buildBusinessEmailsCopyText,
  buildGmailCopyText,
  buildSelectedEmailsCopyText,
  buildUniqueEmailsCopyText,
} from '../tools/email-finder/clipboard-manager.js';
import {
  buildEmailFinderCsvExport,
  buildEmailFinderJsonExport,
  buildEmailFinderTxtExport,
  buildEmailFinderXlsxExport,
} from '../tools/email-finder/export-manager.js';

function mk(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}

export async function mountAdvancedEmailFinderExtensionUI({
  container,
  executeToolWithGuard,
  recordToolExecution,
  sendBgMessage,
  saveRecords,
  refreshData,
  copyTextToClipboard,
  downloadFile,
  downloadBinaryFile,
  showToast,
  getSettings,
  onBackToTools,
}) {
  container.innerHTML = '';
  const toolId = 'advanced-email-finder';

  const deduplicator = new EmailDeduplicator();
  const resultManager = new EmailResultManager();
  const queue = new ProcessingQueue();

  let detectedUrls = [];
  let includeSelectedUrlsOnRun = true;
  let enableInternetSearch = false;
  let searchMode = SEARCH_PROVIDER_MODES.DISABLED;
  let customSearchEndpoint = '';
  let exportScope = 'ALL'; // 'ALL' | 'FILTERED'
  let progressInfo = { stage: 'Idle', processed: 0, total: 0, percent: 0 };
  let researchNote = '';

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
  const hTitle = mk('h2', '', 'Advanced Email Finder');
  hTitle.style.fontSize = '17px';
  hTitle.style.fontWeight = '800';
  const hSub = mk(
    'p',
    '',
    'Extract, clean, classify, and deduplicate Gmail, Outlook, Yahoo, business, corporate, educational, and departmental emails from large texts and authorized websites.'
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
  inputTopRow.style.gap = '10px';
  inputTopRow.style.flexWrap = 'wrap';

  const inputLbl = mk('label', '', 'Unified Input (Single or Bulk Website URLs, Domains, Pasted Text & Search Listings)');
  inputLbl.style.fontSize = '12.5px';
  inputLbl.style.fontWeight = '700';

  const clearBtn = mk('button', 'btn', 'Clear Data');
  clearBtn.type = 'button';

  inputTopRow.append(inputLbl, clearBtn);

  const textArea = mk('textarea', 'textarea');
  textArea.rows = 7;
  textArea.style.minHeight = '160px';
  textArea.placeholder =
    'Paste Google Search Results, Website Text, OR single/bulk Website URLs & domains (one per line):\nhttps://stripe.com/contact\nhttps://shopify.com\nexample.com';

  const detectUrlsBtn = mk('button', 'btn', 'Detect URLs in Text');
  detectUrlsBtn.type = 'button';

  // Detected URL authorization panel (User explicitly opts in before crawling)
  const detectedUrlsPanel = mk('div');
  detectedUrlsPanel.style.display = 'none';
  detectedUrlsPanel.style.padding = '10px 12px';
  detectedUrlsPanel.style.borderRadius = '10px';
  detectedUrlsPanel.style.border = '1px solid var(--border-color)';
  detectedUrlsPanel.style.background = 'var(--bg-canvas)';

  // Optional Internet Search Settings Panel
  const searchDetails = document.createElement('details');
  const searchSummary = document.createElement('summary');
  searchSummary.textContent = 'Optional Internet Search Integration (Disabled by Default — Off unless Enabled)';
  searchSummary.style.fontSize = '12px';
  searchSummary.style.fontWeight = '600';
  searchSummary.style.cursor = 'pointer';
  searchDetails.appendChild(searchSummary);

  const searchBody = mk('div');
  searchBody.style.display = 'flex';
  searchBody.style.flexDirection = 'column';
  searchBody.style.gap = '8px';
  searchBody.style.marginTop = '10px';

  const searchToggleLbl = mk('label');
  searchToggleLbl.style.display = 'flex';
  searchToggleLbl.style.alignItems = 'center';
  searchToggleLbl.style.gap = '8px';
  searchToggleLbl.style.fontSize = '12px';
  searchToggleLbl.style.fontWeight = '600';

  const searchEnableCb = document.createElement('input');
  searchEnableCb.type = 'checkbox';
  searchEnableCb.checked = enableInternetSearch;
  searchToggleLbl.append(searchEnableCb, mk('span', '', 'Enable optional internet search query lookup'));

  const searchControlsRow = mk('div');
  searchControlsRow.style.display = 'grid';
  searchControlsRow.style.gridTemplateColumns = '190px 1fr';
  searchControlsRow.style.gap = '8px';

  const searchModeSelect = mk('select', 'select');
  [
    [SEARCH_PROVIDER_MODES.DISABLED, 'Disabled (Text & Selected URLs Only)'],
    [SEARCH_PROVIDER_MODES.EXTENSION_PUBLIC, 'Extension Public Web Search'],
    [SEARCH_PROVIDER_MODES.CUSTOM_ENDPOINT, 'Custom Search API Endpoint'],
  ].forEach(([val, lbl]) => {
    const o = document.createElement('option');
    o.value = val;
    o.textContent = lbl;
    searchModeSelect.appendChild(o);
  });

  const searchQueryInput = mk('textarea', 'textarea');
  searchQueryInput.rows = 3;
  searchQueryInput.style.minHeight = '70px';
  searchQueryInput.style.fontFamily = 'ui-monospace, SFMono-Regular, Menlo, monospace';
  searchQueryInput.placeholder =
    'Optional single or bulk public search queries (one per line):\n"roofing contractor" "Abilene TX" "@gmail.com"\n"plumbing" "Austin TX" "@gmail.com"';

  const customEndpointInput = mk('input', 'input');
  customEndpointInput.type = 'url';
  customEndpointInput.placeholder = 'Custom Search API Endpoint URL (https://...)';
  customEndpointInput.style.display = 'none';

  searchEnableCb.addEventListener('change', () => {
    enableInternetSearch = searchEnableCb.checked;
    if (enableInternetSearch && searchModeSelect.value === SEARCH_PROVIDER_MODES.DISABLED) {
      searchModeSelect.value = SEARCH_PROVIDER_MODES.EXTENSION_PUBLIC;
      searchMode = SEARCH_PROVIDER_MODES.EXTENSION_PUBLIC;
    }
    if (!enableInternetSearch) {
      searchModeSelect.value = SEARCH_PROVIDER_MODES.DISABLED;
      searchMode = SEARCH_PROVIDER_MODES.DISABLED;
    }
    customEndpointInput.style.display = searchMode === SEARCH_PROVIDER_MODES.CUSTOM_ENDPOINT ? 'block' : 'none';
  });

  searchModeSelect.addEventListener('change', () => {
    searchMode = searchModeSelect.value;
    enableInternetSearch = searchMode !== SEARCH_PROVIDER_MODES.DISABLED;
    searchEnableCb.checked = enableInternetSearch;
    customEndpointInput.style.display = searchMode === SEARCH_PROVIDER_MODES.CUSTOM_ENDPOINT ? 'block' : 'none';
  });
  customEndpointInput.addEventListener('input', () => {
    customSearchEndpoint = customEndpointInput.value.trim();
  });

  searchControlsRow.append(searchModeSelect, searchQueryInput);
  searchBody.append(searchToggleLbl, searchControlsRow, customEndpointInput);
  searchDetails.appendChild(searchBody);

  // Main Action Buttons Bar
  const mainBtnRow = mk('div');
  mainBtnRow.style.display = 'flex';
  mainBtnRow.style.gap = '8px';
  mainBtnRow.style.flexWrap = 'wrap';
  mainBtnRow.style.alignItems = 'center';

  const findBtn = mk('button', 'btn btn-primary', 'Find Emails');
  findBtn.type = 'button';

  const researchSelectedBtn = mk('button', 'btn btn-indigo', 'Research Selected URLs');
  researchSelectedBtn.type = 'button';

  const pauseResumeBtn = mk('button', 'btn btn-warning', 'Pause');
  pauseResumeBtn.type = 'button';
  pauseResumeBtn.style.display = 'none';

  const stopBtn = mk('button', 'btn btn-danger', 'Stop');
  stopBtn.type = 'button';
  stopBtn.style.display = 'none';

  const verifyMxBtn = mk('button', 'btn btn-teal', 'Verify Domain MX');
  verifyMxBtn.type = 'button';

  mainBtnRow.append(findBtn, detectUrlsBtn, researchSelectedBtn, pauseResumeBtn, stopBtn, verifyMxBtn);

  // Progress Bar
  const progressBox = mk('div');
  progressBox.style.display = 'none';
  progressBox.style.flexDirection = 'column';
  progressBox.style.gap = '6px';
  const progressLabel = mk('div', '', '');
  progressLabel.style.fontSize = '12px';
  progressLabel.style.color = 'var(--text-secondary)';
  const progressTrack = mk('div', 'progress-track');
  const progressFill = mk('div', 'progress-fill');
  progressFill.style.width = '0%';
  progressTrack.appendChild(progressFill);
  progressBox.append(progressLabel, progressTrack);

  inputCard.append(inputTopRow, textArea, detectedUrlsPanel, searchDetails, mainBtnRow, progressBox);

  // Stats Card
  const statsStrip = mk('div', 'summary-strip-4');
  const resultsCard = mk('div', 'card');
  resultsCard.style.display = 'flex';
  resultsCard.style.flexDirection = 'column';
  resultsCard.style.gap = '12px';

  // Quick Copy Bar (Strictly bare emails 1 per line)
  const copyBar = mk('div');
  copyBar.style.display = 'flex';
  copyBar.style.gap = '8px';
  copyBar.style.flexWrap = 'wrap';
  copyBar.style.alignItems = 'center';

  const copyAllBtn = mk('button', 'btn btn-indigo', 'Copy All Emails');
  const copySelectedBtn = mk('button', 'btn btn-primary', 'Copy Selected Emails');
  const copyGmailBtn = mk('button', 'btn btn-cyan', 'Copy Gmail Addresses');
  const copyBusinessBtn = mk('button', 'btn btn-teal', 'Copy Business Emails');
  const copyUniqueBtn = mk('button', 'btn', 'Copy Unique Emails');
  [copyAllBtn, copySelectedBtn, copyGmailBtn, copyBusinessBtn, copyUniqueBtn].forEach((b) => {
    b.type = 'button';
  });
  copyBar.append(copyAllBtn, copySelectedBtn, copyGmailBtn, copyBusinessBtn, copyUniqueBtn);

  // Export Results Bar
  const exportBar = mk('div', 'ext-extra-export-btn');
  exportBar.style.display = 'flex';
  exportBar.style.gap = '8px';
  exportBar.style.flexWrap = 'wrap';
  exportBar.style.alignItems = 'center';

  const exportLbl = mk('span', '', 'Export Results:');
  exportLbl.style.fontSize = '12px';
  exportLbl.style.fontWeight = '700';

  const scopeSel = mk('select', 'select');
  scopeSel.style.width = 'auto';
  const optAll = document.createElement('option');
  optAll.value = 'ALL';
  optAll.textContent = 'All Extracted Emails';
  const optFilt = document.createElement('option');
  optFilt.value = 'FILTERED';
  optFilt.textContent = 'Currently Filtered View';
  scopeSel.append(optAll, optFilt);
  scopeSel.addEventListener('change', () => {
    exportScope = scopeSel.value;
  });

  const expTxtBtn = mk('button', 'btn', 'Export TXT');
  const expCsvBtn = mk('button', 'btn', 'Export CSV');
  const expXlsxBtn = mk('button', 'btn btn-success', 'Export XLSX');
  const expJsonBtn = mk('button', 'btn', 'Export JSON');
  const saveWsBtn = mk('button', 'btn ext-extra-save-btn', 'Save to Workspace');
  [expTxtBtn, expCsvBtn, expXlsxBtn, expJsonBtn, saveWsBtn].forEach((b) => {
    b.type = 'button';
  });
  exportBar.append(exportLbl, scopeSel, expTxtBtn, expCsvBtn, expXlsxBtn, expJsonBtn, saveWsBtn);

  // Filter Pills & Search
  const filterSection = mk('div', 'ext-extra-filter-bar');
  filterSection.style.display = 'flex';
  filterSection.style.flexDirection = 'column';
  filterSection.style.gap = '8px';

  const filterSearchRow = mk('div');
  filterSearchRow.style.display = 'flex';
  filterSearchRow.style.gap = '8px';
  filterSearchRow.style.flexWrap = 'wrap';
  filterSearchRow.style.alignItems = 'center';

  const searchFilterInp = mk('input', 'input');
  searchFilterInp.type = 'search';
  searchFilterInp.style.maxWidth = '320px';
  searchFilterInp.placeholder = 'Filter by email, domain, source URL, or type...';
  searchFilterInp.addEventListener('input', () => {
    resultManager.searchQuery = searchFilterInp.value;
    renderTable();
  });

  const noteSpan = mk('span', '', '');
  noteSpan.style.fontSize = '11.5px';
  noteSpan.style.color = 'var(--text-muted)';
  filterSearchRow.append(searchFilterInp, noteSpan);

  const filterBar = mk('div', 'filter-pills-bar');
  filterSection.append(filterSearchRow, filterBar);

  const tableHost = mk('div');

  resultsCard.append(copyBar, exportBar, filterSection, tableHost);

  const basicHost = mk('div');
  basicHost.style.display = 'flex';
  basicHost.style.flexDirection = 'column';
  basicHost.style.gap = '14px';
  basicHost.append(inputCard, statsStrip, resultsCard);

  const dualHost = mk('div');
  await mountDualModeSwitcher({
    host: dualHost,
    toolId,
    basicContainer: basicHost,
    getSettings,
    getInitialInput: () =>
      textArea.value.trim() || searchQueryInput.value.trim(),
    executeToolWithGuard,
    recordToolExecution,
    saveRecords,
    refreshData,
    showToast,
    copyTextToClipboard,
    downloadFile,
  });

  root.append(headerCard, dualHost);
  container.appendChild(root);

  function renderDetectedUrlsPanel() {
    detectedUrlsPanel.innerHTML = '';
    if (!detectedUrls.length) {
      detectedUrlsPanel.style.display = 'none';
      return;
    }
    detectedUrlsPanel.style.display = 'flex';
    detectedUrlsPanel.style.flexDirection = 'column';
    detectedUrlsPanel.style.gap = '8px';

    const topRow = mk('div');
    topRow.style.display = 'flex';
    topRow.style.justifyContent = 'space-between';
    topRow.style.alignItems = 'center';
    topRow.style.gap = '8px';
    topRow.style.flexWrap = 'wrap';

    const lbl = mk(
      'div',
      '',
      `Detected Public URLs (${detectedUrls.filter((u) => u.selected).length} / ${detectedUrls.length} selected for optional website inspection)`
    );
    lbl.style.fontSize = '12px';
    lbl.style.fontWeight = '700';

    const acts = mk('div');
    acts.style.display = 'flex';
    acts.style.gap = '6px';
    acts.style.alignItems = 'center';

    const incLbl = mk('label');
    incLbl.style.display = 'inline-flex';
    incLbl.style.alignItems = 'center';
    incLbl.style.gap = '5px';
    incLbl.style.fontSize = '11.5px';
    const incCb = document.createElement('input');
    incCb.type = 'checkbox';
    incCb.checked = includeSelectedUrlsOnRun;
    incCb.addEventListener('change', () => {
      includeSelectedUrlsOnRun = incCb.checked;
    });
    incLbl.append(incCb, mk('span', '', 'Crawl selected URLs on Find Emails'));

    const selAllBtn = mk('button', 'btn', 'Select All');
    selAllBtn.type = 'button';
    selAllBtn.style.padding = '4px 9px';
    selAllBtn.style.fontSize = '11px';
    selAllBtn.addEventListener('click', () => {
      detectedUrls.forEach((u) => { u.selected = true; });
      renderDetectedUrlsPanel();
    });

    const selNoneBtn = mk('button', 'btn', 'Unselect All');
    selNoneBtn.type = 'button';
    selNoneBtn.style.padding = '4px 9px';
    selNoneBtn.style.fontSize = '11px';
    selNoneBtn.addEventListener('click', () => {
      detectedUrls.forEach((u) => { u.selected = false; });
      renderDetectedUrlsPanel();
    });

    acts.append(incLbl, selAllBtn, selNoneBtn);
    topRow.append(lbl, acts);

    const list = mk('div');
    list.style.display = 'grid';
    list.style.gridTemplateColumns = 'repeat(auto-fill, minmax(260px, 1fr))';
    list.style.gap = '6px';
    list.style.maxHeight = '140px';
    list.style.overflowY = 'auto';

    detectedUrls.forEach((item) => {
      const row = mk('label');
      row.style.display = 'flex';
      row.style.alignItems = 'center';
      row.style.gap = '6px';
      row.style.fontSize = '11.5px';
      row.style.padding = '4px 8px';
      row.style.borderRadius = '7px';
      row.style.background = 'var(--bg-surface)';
      row.style.border = '1px solid var(--border-color)';
      row.style.cursor = 'pointer';

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = Boolean(item.selected);
      cb.addEventListener('change', () => {
        item.selected = cb.checked;
        lbl.textContent = `Detected Public URLs (${detectedUrls.filter((u) => u.selected).length} / ${detectedUrls.length} selected for optional website inspection)`;
      });
      const txt = mk('span', '', item.url);
      txt.style.overflow = 'hidden';
      txt.style.textOverflow = 'ellipsis';
      txt.style.whiteSpace = 'nowrap';
      txt.title = item.url;
      row.append(cb, txt);
      list.appendChild(row);
    });

    detectedUrlsPanel.append(topRow, list);
  }

  function refreshDetectedUrls(forceToast = false) {
    const prevSelected = new Set(detectedUrls.filter((u) => u.selected).map((u) => u.url));
    detectedUrls = detectPublicUrlsInText(textArea.value, '', 150);
    detectedUrls.forEach((u) => {
      if (u.fromExplicit || prevSelected.has(u.url)) u.selected = true;
    });
    renderDetectedUrlsPanel();
    if (forceToast) {
      showToast(
        detectedUrls.length
          ? `Detected ${detectedUrls.length} public URL(s). Standalone URL lines are pre-selected for inspection.`
          : 'No public website URLs detected in input.'
      );
    }
  }

  detectUrlsBtn.addEventListener('click', () => refreshDetectedUrls(true));

  function updateProgressUI() {
    if (!queue.isRunning && progressInfo.total === 0) {
      progressBox.style.display = 'none';
      return;
    }
    progressBox.style.display = 'flex';
    progressLabel.textContent = `${progressInfo.stage} — ${progressInfo.processed} / ${progressInfo.total} (${progressInfo.percent}%)`;
    progressFill.style.width = `${progressInfo.percent}%`;
  }

  function renderStats() {
    statsStrip.innerHTML = '';
    const counts = resultManager.getCategoryCounts();
    [
      ['Unique Emails Found', counts.uniqueCount, '#2563eb'],
      ['Business / Custom', counts.custom, '#059669'],
      ['Gmail / Free', `${counts.gmail} / ${counts.free}`, '#0284c7'],
      ['Duplicates Removed', counts.duplicatesRemoved, '#d97706'],
    ].forEach(([lbl, val, col]) => {
      const chip = mk('div', 'summary-chip');
      chip.style.borderTop = `3px solid ${col}`;
      const v = mk('div', '', String(val));
      v.style.fontSize = '20px';
      v.style.fontWeight = '800';
      const l = mk('div', '', lbl);
      l.style.fontSize = '11.5px';
      l.style.color = 'var(--text-muted)';
      chip.append(v, l);
      statsStrip.appendChild(chip);
    });
  }

  function renderFilters() {
    filterBar.innerHTML = '';
    const counts = resultManager.getCategoryCounts();
    const countMap = {
      ALL: counts.total,
      GMAIL: counts.gmail,
      BUSINESS: counts.business,
      FREE: counts.free,
      CUSTOM: counts.custom,
      DEPARTMENTAL: counts.departmental,
      UNIQUE: counts.total,
      UNVERIFIED: counts.unverified,
    };

    EMAIL_FINDER_FILTERS.forEach((f) => {
      const active = resultManager.filterKey === f.id;
      const btn = mk(
        'button',
        'filter-pill',
        `${f.label} (${countMap[f.id] ?? 0})`
      );
      btn.type = 'button';
      if (active) {
        btn.style.background = 'var(--accent)';
        btn.style.color = '#ffffff';
        btn.style.borderColor = 'var(--accent)';
      }
      btn.addEventListener('click', () => {
        resultManager.filterKey = f.id;
        renderFilters();
        renderTable();
      });
      filterBar.appendChild(btn);
    });
  }

  function renderTable() {
    tableHost.innerHTML = '';
    const filtered = resultManager.getFilteredRecords();
    noteSpan.textContent = researchNote || `${filtered.length} matching email(s) shown on single page · ${resultManager.selectedEmails.size} selected`;

    const allVisibleRows = filtered;

    const wrap = mk('div', 'table-wrap');
    wrap.style.maxHeight = '620px';
    wrap.style.overflow = 'auto';

    const table = document.createElement('table');
    const thead = document.createElement('thead');
    const htr = document.createElement('tr');

    const thCb = document.createElement('th');
    thCb.style.width = '36px';
    const selectAllCb = document.createElement('input');
    selectAllCb.type = 'checkbox';
    selectAllCb.checked =
      allVisibleRows.length > 0 && allVisibleRows.every((r) => resultManager.selectedEmails.has(r.email));
    selectAllCb.addEventListener('change', () => {
      resultManager.selectAllVisible(allVisibleRows, selectAllCb.checked);
      renderTable();
    });
    thCb.appendChild(selectAllCb);
    htr.appendChild(thCb);

    ['Email Address', 'Email Type', 'Domain', 'Source URL', 'Extraction Method', 'Verification Status'].forEach((h) => {
      htr.appendChild(mk('th', '', h));
    });
    thead.appendChild(htr);

    const tbody = document.createElement('tbody');
    if (!allVisibleRows.length) {
      const tr = document.createElement('tr');
      const td = mk(
        'td',
        '',
        resultManager.records.length
          ? 'No extracted emails match the active filter.'
          : 'Paste text or enter a public URL above and click Find Emails.'
      );
      td.colSpan = 7;
      td.style.textAlign = 'center';
      td.style.padding = '28px';
      td.style.color = 'var(--text-muted)';
      tr.appendChild(td);
      tbody.appendChild(tr);
    } else {
      allVisibleRows.forEach((rec) => {
        const tr = document.createElement('tr');

        const tdCb = document.createElement('td');
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = resultManager.selectedEmails.has(rec.email);
        cb.addEventListener('change', () => {
          resultManager.toggleSelect(rec.email, cb.checked);
          noteSpan.textContent = researchNote || `${filtered.length} matching email(s) shown · ${resultManager.selectedEmails.size} selected`;
        });
        tdCb.appendChild(cb);

        const tdEmail = mk('td', '', rec.email);
        tdEmail.style.fontWeight = '700';
        tdEmail.style.fontFamily = 'ui-monospace, SFMono-Regular, Menlo, monospace';

        const tdType = mk('td');
        tdType.appendChild(mk('span', 'badge-pill', rec.emailType));

        const tdDomain = mk('td', '', rec.domain);
        const tdSrc = mk('td', '', rec.sourceUrl || 'Pasted Text');
        tdSrc.style.maxWidth = '240px';
        tdSrc.style.overflow = 'hidden';
        tdSrc.style.textOverflow = 'ellipsis';
        tdSrc.style.whiteSpace = 'nowrap';
        tdSrc.title = (rec.sourceUrls || [rec.sourceUrl]).join('\n');

        const tdMethod = mk('td', '', rec.extractionMethod || 'Text Extraction');

        const tdVer = mk('td');
        const pillCls =
          rec.verificationStatus === 'MX Verified' || rec.verificationStatus === 'Page Verified'
            ? 'status-pill-ok'
            : rec.verificationStatus === 'Invalid Domain'
            ? 'status-pill-err'
            : 'status-pill-warn';
        tdVer.appendChild(mk('span', pillCls, rec.verificationStatus || 'Unverified'));

        tr.append(tdCb, tdEmail, tdType, tdDomain, tdSrc, tdMethod, tdVer);
        tbody.appendChild(tr);
      });
    }

    table.append(thead, tbody);
    wrap.appendChild(table);
    tableHost.appendChild(wrap);
  }

  function syncUI() {
    resultManager.setRecords(deduplicator.getUniqueRecords(), deduplicator.getStats());
    renderStats();
    renderFilters();
    renderTable();
  }

  function setRunningState(running) {
    findBtn.disabled = running;
    researchSelectedBtn.disabled = running;
    pauseResumeBtn.style.display = running ? 'inline-flex' : 'none';
    stopBtn.style.display = running ? 'inline-flex' : 'none';
    pauseResumeBtn.textContent = queue.isPaused ? 'Resume' : 'Pause';
  }

  pauseResumeBtn.addEventListener('click', () => {
    if (!queue.isRunning) return;
    if (queue.isPaused) {
      queue.resume();
      pauseResumeBtn.textContent = 'Pause';
    } else {
      queue.pause();
      pauseResumeBtn.textContent = 'Resume';
    }
  });

  stopBtn.addEventListener('click', () => {
    queue.cancel();
    setRunningState(false);
    showToast('Extraction stopped. Partial extracted emails have been preserved.');
  });

  const extFetchAdapter = async (url) => {
    return await sendBgMessage({ action: 'ADV_EMAIL_FETCH_PAGE', toolId, url });
  };
  const extRobotsAdapter = async (origin) => {
    const resp = await sendBgMessage({ action: 'ADV_EMAIL_CHECK_ROBOTS', toolId, origin });
    return Array.isArray(resp.disallowedPaths) ? resp.disallowedPaths : [];
  };
  const extSearchAdapter = async (query) => {
    const resp = await sendBgMessage({ action: 'ADV_EMAIL_PUBLIC_SEARCH', toolId, query });
    return Array.isArray(resp.hits) ? resp.hits : [];
  };

  async function executeFindEmails({ crawlSelectedOnly = false } = {}) {
    await executeToolWithGuard(toolId, async () => {
      const rawText = textArea.value;

      if (!crawlSelectedOnly) {
        refreshDetectedUrls(false);
      }

      const urlsToResearch = crawlSelectedOnly
        ? detectedUrls.filter((u) => u.selected).map((u) => u.url)
        : includeSelectedUrlsOnRun
        ? detectedUrls.filter((u) => u.selected).map((u) => u.url)
        : detectedUrls.filter((u) => u.fromExplicit).map((u) => u.url);

      const rawSearchText = enableInternetSearch
        ? searchQueryInput.value.trim() ||
          rawText
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter((l) => l && !l.includes('@') && !/^https?:\/\//i.test(l) && !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d+)?(?:\/\S*)?$/i.test(l))
            .join('\n')
        : '';
      const searchQueries = rawSearchText
        .split(/\r?\n/)
        .map((q) => q.trim())
        .filter(Boolean)
        .slice(0, 15);

      if (!rawText.trim() && !urlsToResearch.length && !searchQueries.length) {
        showToast('Paste text, public website URLs, or search queries to extract emails.');
        return;
      }

      if (!crawlSelectedOnly) {
        deduplicator.clear();
        resultManager.clear();
      }
      researchNote = '';
      queue.start();
      setRunningState(true);

      try {
        if (rawText.trim() && !crawlSelectedOnly) {
          await extractEmailsInChunks({
            text: rawText,
            deduplicator,
            queue,
            chunkSize: 350,
            sourceUrl: 'Pasted Text',
            onProgress: (p) => {
              progressInfo = p;
              updateProgressUI();
            },
            onBatch: () => {
              syncUI();
            },
          });
        }

        // Optional user-enabled search lookup (supports single or bulk query lines)
        if (!queue.isCancelled && searchQueries.length && enableInternetSearch) {
          for (let qIdx = 0; qIdx < searchQueries.length; qIdx++) {
            if (queue.isCancelled) break;
            if (queue.isPaused && typeof queue.checkpoint === 'function') {
              await queue.checkpoint();
            }
            const activeQ = searchQueries[qIdx];
            progressInfo = {
              stage: `Running public search ${qIdx + 1}/${searchQueries.length}: ${activeQ}`,
              processed: qIdx + 1,
              total: searchQueries.length,
              percent: Math.round(((qIdx + 1) / searchQueries.length) * 100),
            };
            updateProgressUI();
            const searchOut = await executeOptionalEmailSearch({
              query: activeQ,
              mode: searchMode,
              customEndpointUrl: customSearchEndpoint,
              searchRunnerFn: extSearchAdapter,
            });
            for (const item of searchOut.snippetEmails || []) {
              deduplicator.add(item);
            }
            for (const hit of searchOut.hits || []) {
              if (hit.url && !detectedUrls.some((d) => d.url === hit.url)) {
                detectedUrls.push({ url: hit.url, domain: new URL(hit.url).hostname.replace(/^www\./, ''), selected: true, fromExplicit: false });
                urlsToResearch.push(hit.url);
              }
            }
            renderDetectedUrlsPanel();
            syncUI();
          }
        }

        // Authorized public webpage inspection
        if (!queue.isCancelled && urlsToResearch.length) {
          const researchOut = await runAuthorizedWebResearch({
            urls: Array.from(new Set(urlsToResearch)),
            deduplicator,
            queue,
            fetchPageFn: extFetchAdapter,
            checkRobotsFn: extRobotsAdapter,
            maxSubPagesPerSite: 4,
            onProgress: (p) => {
              progressInfo = p;
              updateProgressUI();
            },
            onBatch: () => {
              syncUI();
            },
          });
          if (researchOut.skippedSites && researchOut.skippedSites.length) {
            researchNote = `Inspected ${researchOut.pagesScanned} page(s); skipped ${researchOut.skippedSites.length} restricted/unavailable URL(s).`;
          } else if (researchOut.pagesScanned > 0) {
            researchNote = `Inspected ${researchOut.pagesScanned} authorized public page(s).`;
          }
        }

        queue.finish();
        setRunningState(false);
        progressInfo = { stage: 'Completed', processed: 1, total: 1, percent: 100 };
        updateProgressUI();
        syncUI();

        const st = deduplicator.getStats();
        await recordToolExecution(
          toolId,
          `Extracted ${st.uniqueCount} unique email(s) (${st.duplicatesRemoved} duplicates removed)`,
          st.duplicatesRemoved
        );
        showToast(`Completed: ${st.uniqueCount} unique email address(es) extracted.`);
      } catch (err) {
        queue.finish();
        setRunningState(false);
        showToast(err && err.message ? err.message : 'Email extraction encountered an error.');
      }
    });
  }

  findBtn.addEventListener('click', () => executeFindEmails({ crawlSelectedOnly: false }));

  researchSelectedBtn.addEventListener('click', () => {
    refreshDetectedUrls(false);
    const chosen = detectedUrls.filter((u) => u.selected);
    if (!chosen.length) {
      showToast('Select at least one detected URL or enter a specific Website URL above first.');
      return;
    }
    executeFindEmails({ crawlSelectedOnly: true });
  });

  verifyMxBtn.addEventListener('click', async () => {
    const uniqueRecs = resultManager.records;
    if (!uniqueRecs.length) {
      showToast('Extract emails first before verifying domains.');
      return;
    }
    const domains = Array.from(new Set(uniqueRecs.map((r) => r.domain)));
    verifyMxBtn.disabled = true;
    const domainStatusMap = new Map();
    let checked = 0;

    try {
      for (const dom of domains) {
        try {
          const resp = await fetch(`https://dns.google/resolve?name=${encodeURIComponent(dom)}&type=MX`);
          const data = await resp.json();
          const hasMx = Array.isArray(data?.Answer) && data.Answer.length > 0;
          if (hasMx) {
            domainStatusMap.set(dom, 'MX Verified');
          } else {
            const aResp = await fetch(`https://dns.google/resolve?name=${encodeURIComponent(dom)}&type=A`);
            const aData = await aResp.json();
            domainStatusMap.set(
              dom,
              Array.isArray(aData?.Answer) && aData.Answer.length > 0 ? 'Unverified (No MX)' : 'Invalid Domain'
            );
          }
        } catch {
          domainStatusMap.set(dom, 'Unverified');
        }
        checked++;
        progressInfo = {
          stage: `Checking DNS/MX for ${dom}`,
          processed: checked,
          total: domains.length,
          percent: Math.round((checked / domains.length) * 100),
        };
        updateProgressUI();
      }

      for (const rec of deduplicator.getUniqueRecords()) {
        const status = domainStatusMap.get(rec.domain);
        if (status) rec.verificationStatus = status;
      }
      syncUI();
      showToast(`Checked DNS/MX status across ${domains.length} unique domain(s).`);
    } finally {
      verifyMxBtn.disabled = false;
    }
  });

  clearBtn.addEventListener('click', () => {
    queue.cancel();
    setRunningState(false);
    textArea.value = '';
    searchQueryInput.value = '';
    detectedUrls = [];
    researchNote = '';
    progressInfo = { stage: 'Idle', processed: 0, total: 0, percent: 0 };
    updateProgressUI();
    renderDetectedUrlsPanel();
    deduplicator.clear();
    resultManager.clear();
    syncUI();
    showToast('Cleared all input and extracted email data.');
  });

  // Strict One-Click Copy Actions (ONLY bare emails, 1 per line)
  copyAllBtn.addEventListener('click', async () => {
    const txt = buildAllEmailsCopyText(resultManager.records);
    if (!txt) {
      showToast('No emails available to copy.');
      return;
    }
    await copyTextToClipboard(txt);
    showToast(`Copied ${resultManager.records.length} email(s) (1 per line, emails only).`);
  });

  copySelectedBtn.addEventListener('click', async () => {
    const txt = buildSelectedEmailsCopyText(resultManager.records, resultManager.selectedEmails);
    if (!txt) {
      showToast('Select at least one email checkbox first.');
      return;
    }
    await copyTextToClipboard(txt);
    showToast(`Copied ${resultManager.selectedEmails.size} selected email(s).`);
  });

  copyGmailBtn.addEventListener('click', async () => {
    const txt = buildGmailCopyText(resultManager.records);
    if (!txt) {
      showToast('No Gmail addresses found in results.');
      return;
    }
    await copyTextToClipboard(txt);
    showToast('Copied Gmail addresses (1 per line).');
  });

  copyBusinessBtn.addEventListener('click', async () => {
    const txt = buildBusinessEmailsCopyText(resultManager.records);
    if (!txt) {
      showToast('No Business / Custom domain emails found in results.');
      return;
    }
    await copyTextToClipboard(txt);
    showToast('Copied Business & Custom domain emails (1 per line).');
  });

  copyUniqueBtn.addEventListener('click', async () => {
    const txt = buildUniqueEmailsCopyText(resultManager.records);
    if (!txt) {
      showToast('No unique emails available to copy.');
      return;
    }
    await copyTextToClipboard(txt);
    showToast(`Copied ${resultManager.records.length} unique email(s).`);
  });

  function getExportTargetRecords() {
    return exportScope === 'FILTERED' ? resultManager.getFilteredRecords() : resultManager.records;
  }

  expTxtBtn.addEventListener('click', () => {
    const list = getExportTargetRecords();
    if (!list.length) return showToast('No emails to export.');
    downloadFile(`advanced-emails-${Date.now()}.txt`, buildEmailFinderTxtExport(list, false), 'text/plain');
    showToast(`Exported ${list.length} email(s) to TXT.`);
  });

  expCsvBtn.addEventListener('click', () => {
    const list = getExportTargetRecords();
    if (!list.length) return showToast('No emails to export.');
    downloadFile(`advanced-emails-${Date.now()}.csv`, buildEmailFinderCsvExport(list), 'text/csv;charset=utf-8');
    showToast(`Exported ${list.length} row(s) to CSV.`);
  });

  expXlsxBtn.addEventListener('click', () => {
    const list = getExportTargetRecords();
    if (!list.length) return showToast('No emails to export.');
    downloadBinaryFile(
      `advanced-emails-${Date.now()}.xlsx`,
      buildEmailFinderXlsxExport(list),
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    showToast(`Exported ${list.length} row(s) to XLSX.`);
  });

  expJsonBtn.addEventListener('click', () => {
    const list = getExportTargetRecords();
    if (!list.length) return showToast('No emails to export.');
    downloadFile(`advanced-emails-${Date.now()}.json`, buildEmailFinderJsonExport(list), 'application/json');
    showToast(`Exported ${list.length} record(s) to JSON.`);
  });

  saveWsBtn.addEventListener('click', async () => {
    const list = getExportTargetRecords();
    if (!list.length) return showToast('No emails to save to workspace.');
    await saveRecords(
      list.slice(0, 500).map((r) => ({
        title: r.email,
        url: r.sourceUrl && r.sourceUrl.startsWith('http') ? r.sourceUrl : '',
        sourceUrl: r.sourceUrl || 'Advanced Email Finder',
        category: 'Business Research',
        tags: ['advanced-email-finder', r.emailType],
        verificationStatus: r.verificationStatus === 'MX Verified' ? 'verified' : 'extracted',
        toolId,
        details: { domain: r.domain, extractionMethod: r.extractionMethod },
      }))
    );
    await refreshData();
    showToast(`Saved ${Math.min(500, list.length)} record(s) to Data Workspace.`);
  });

  syncUI();
}
