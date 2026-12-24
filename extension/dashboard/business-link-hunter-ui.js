/**
 * Advance Toolkit - Business Link Hunter UI (Chrome Extension)
 * Directory & Business Category Profile URL Collector with multi-signal detection,
 * live Pause/Resume/Stop controls, filtering, deduplication, and XLSX/CSV/TXT/JSON exports.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import {
  extractFromHtmlTextExtension,
  formatCsvRows,
  normalizeBusinessProfileUrl,
} from '../tools/business-link-hunter.js';
import { exportToXlsxFile } from '../tools/xlsx-exporter.js';
import { mountDualModeSwitcher } from './ai-mode-ui.js';

export async function mountBusinessLinkHunterExtensionUI({
  body,
  tool,
  sendBgMessage,
  executeToolWithGuard,
  recordToolExecution,
  saveRecords,
  refreshData,
  showToast,
  copyTextToClipboard,
  downloadFile,
  getSettings,
}) {
  let state = {
    status: 'idle', // 'idle' | 'running' | 'paused' | 'stopped' | 'completed'
    results: [],
    failedPages: [], // { pageUrl, reason }
    analyzedPages: [],
    currentPageUrl: '',
    stats: {
      totalPagesAnalyzed: 0,
      totalLinksDiscovered: 0,
      businessLinksFound: 0,
      excludedLinks: 0,
      duplicatesRemoved: 0,
      highConfidence: 0,
      mediumConfidence: 0,
      lowConfidence: 0,
      failedPages: 0,
    },
    progressText: 'Enter a Business Directory or Listing Page URL.',
    progressPercent: 0,
  };

  let activeFilter = 'all'; // all | high | medium | low | unique | current_page | all_pages
  let searchQuery = '';
  let sortMode = 'default';
  let currentPageScopeUrl = '';

  const shell = document.createElement('div');
  shell.className = 'blh-shell spo-cosmic-shell';
  shell.style.background =
    'radial-gradient(circle at 12% 8%, rgba(16,185,129,0.22), transparent 36%), radial-gradient(circle at 88% 12%, rgba(99,102,241,0.24), transparent 40%), linear-gradient(180deg, #050a26 0%, #0d1244 48%, #170e45 100%)';

  // --- 1. Header & Input Panel ---
  const inputCard = document.createElement('div');
  inputCard.className = 'blh-glass-card spo-input-box';

  const topHeader = document.createElement('div');
  topHeader.className = 'blh-top-row';
  const leftHead = document.createElement('div');
  leftHead.style.cssText = 'display:flex;align-items:center;gap:12px;min-width:0;';
  const iconBadge = document.createElement('div');
  iconBadge.style.cssText = 'width:48px;height:48px;border-radius:14px;display:flex;align-items:center;justify-content:center;flex-shrink:0;border:1px solid rgba(255,255,255,0.28);background:linear-gradient(135deg,#10b981 0%,#06b6d4 52%,#6366f1 100%);box-shadow:0 8px 24px -4px rgba(16,185,129,0.58),inset 0 1px 1px rgba(255,255,255,0.45);';
  iconBadge.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/><circle cx="11.5" cy="11.5" r="2.5"/><path d="m15.5 15.5-2.1-2.1"/></svg>';
  const titleWrap = document.createElement('div');
  titleWrap.innerHTML =
    '<div class="blh-kicker" style="color:#FACC15;font-size:15px;font-weight:900;letter-spacing:0.01em;">Directory Profile URL Collector</div>' +
    '<div class="blh-subtitle" style="color:#bae6fd;">Collects direct individual business listing URLs in unlimited mode.</div>';
  leftHead.append(iconBadge, titleWrap);
  const badgeStatus = document.createElement('span');
  badgeStatus.className = 'blh-status-tag';
  badgeStatus.textContent = 'IDLE';
  topHeader.append(leftHead, badgeStatus);

  const urlRow = document.createElement('div');
  urlRow.className = 'blh-url-row';
  urlRow.style.alignItems = 'flex-start';
  const urlInput = document.createElement('textarea');
  urlInput.rows = 3;
  urlInput.className = 'blh-url-input textarea';
  urlInput.style.minHeight = '76px';
  urlInput.placeholder = 'Enter one or multiple Business Directory / Listing URLs (one per line):\nhttps://web.rcat.net/Contractor-(Contratista)\nhttps://example.org/directory';
  const clearUrlBtn = document.createElement('button');
  clearUrlBtn.type = 'button';
  clearUrlBtn.className = 'blh-btn blh-btn-subtle';
  clearUrlBtn.textContent = 'Clear';
  clearUrlBtn.addEventListener('click', () => {
    urlInput.value = '';
    urlInput.focus();
  });
  urlRow.append(urlInput, clearUrlBtn);

  // Extraction Options Grid
  const optsGrid = document.createElement('div');
  optsGrid.className = 'blh-options-grid';

  const modeGroup = document.createElement('div');
  modeGroup.className = 'blh-field';
  const modeLbl = document.createElement('label');
  modeLbl.textContent = 'Extraction Scope';
  const modeSelect = document.createElement('select');
  modeSelect.className = 'blh-select';
  modeSelect.innerHTML =
    '<option value="single">Single Page Extraction</option>' +
    '<option value="multi">Multi-Page Extraction</option>';
  modeGroup.append(modeLbl, modeSelect);

  const maxPagesGroup = document.createElement('div');
  maxPagesGroup.className = 'blh-field';
  maxPagesGroup.style.display = 'none';
  const maxPagesInput = document.createElement('input');
  maxPagesInput.type = 'hidden';
  maxPagesInput.value = '0';
  maxPagesGroup.append(maxPagesInput);

  const maxLinksGroup = document.createElement('div');
  maxLinksGroup.className = 'blh-field';
  maxLinksGroup.style.display = 'none';
  const maxLinksInput = document.createElement('input');
  maxLinksInput.type = 'hidden';
  maxLinksInput.value = '0';
  maxLinksGroup.append(maxLinksInput);

  const checksGroup = document.createElement('div');
  checksGroup.className = 'blh-checks-col';

  const subcatLabel = document.createElement('label');
  subcatLabel.className = 'blh-check-item';
  const subcatChk = document.createElement('input');
  subcatChk.type = 'checkbox';
  subcatChk.checked = false;
  subcatLabel.append(subcatChk, document.createTextNode('Include Subcategories (optional)'));

  const extCardLabel = document.createElement('label');
  extCardLabel.className = 'blh-check-item';
  const extCardChk = document.createElement('input');
  extCardChk.type = 'checkbox';
  extCardChk.checked = false;
  extCardLabel.append(extCardChk, document.createTextNode('Include External Card Websites'));

  const dedupeLabel = document.createElement('label');
  dedupeLabel.className = 'blh-check-item';
  const dedupeChk = document.createElement('input');
  dedupeChk.type = 'checkbox';
  dedupeChk.checked = true;
  dedupeLabel.append(dedupeChk, document.createTextNode('Remove Duplicate URLs'));

  const dynamicLabel = document.createElement('label');
  dynamicLabel.className = 'blh-check-item';
  const dynamicChk = document.createElement('input');
  dynamicChk.type = 'checkbox';
  dynamicChk.checked = true;
  dynamicLabel.append(dynamicChk, document.createTextNode('Dynamic JS Rendering Support'));

  checksGroup.append(subcatLabel, extCardLabel, dedupeLabel, dynamicLabel);
  optsGrid.append(modeGroup, checksGroup);

  // Main Control Buttons
  const controlsRow = document.createElement('div');
  controlsRow.className = 'blh-controls-row';

  const extractBtn = document.createElement('button');
  extractBtn.type = 'button';
  extractBtn.className = 'blh-btn blh-btn-primary spo-run-cta';
  extractBtn.style.background = 'linear-gradient(90deg, #10b981 0%, #06b6d4 52%, #6366f1 100%)';
  extractBtn.textContent = 'Extract Profile URLs';

  const pauseBtn = document.createElement('button');
  pauseBtn.type = 'button';
  pauseBtn.className = 'blh-btn blh-btn-amber';
  pauseBtn.textContent = 'Pause Extraction';

  const resumeBtn = document.createElement('button');
  resumeBtn.type = 'button';
  resumeBtn.className = 'blh-btn blh-btn-teal';
  resumeBtn.textContent = 'Resume Extraction';

  const stopBtn = document.createElement('button');
  stopBtn.type = 'button';
  stopBtn.className = 'blh-btn blh-btn-danger';
  stopBtn.textContent = 'Stop Extraction';

  const clearDataBtn = document.createElement('button');
  clearDataBtn.type = 'button';
  clearDataBtn.className = 'blh-btn blh-btn-subtle';
  clearDataBtn.textContent = 'Clear Data';

  controlsRow.append(extractBtn, pauseBtn, resumeBtn, stopBtn, clearDataBtn);

  // Progress Bar & Status Text
  const progressBox = document.createElement('div');
  progressBox.className = 'blh-progress-box';
  const progressMeta = document.createElement('div');
  progressMeta.className = 'blh-progress-meta';
  const progressTextEl = document.createElement('span');
  progressTextEl.textContent = state.progressText;
  const progressPctEl = document.createElement('span');
  progressPctEl.textContent = '0%';
  progressMeta.append(progressTextEl, progressPctEl);
  const progressTrack = document.createElement('div');
  progressTrack.className = 'blh-progress-track';
  const progressFill = document.createElement('div');
  progressFill.className = 'blh-progress-fill';
  progressTrack.append(progressFill);
  progressBox.append(progressMeta, progressTrack);

  inputCard.append(topHeader, urlRow, optsGrid, controlsRow, progressBox);

  // --- 2. Statistics Grid (9 Metrics with Glowing Icons) ---
  const statsGrid = document.createElement('div');
  statsGrid.className = 'blh-stats-grid';
  const statBoxes = {};
  const statDefs = [
    ['totalPagesAnalyzed', 'Pages Analyzed', '#38bdf8', '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>'],
    ['totalLinksDiscovered', 'Links Discovered', '#a78bfa', '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>'],
    ['businessLinksFound', 'Business Profiles Found', '#34d399', '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/>'],
    ['excludedLinks', 'Excluded Links', '#94a3b8', '<circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/>'],
    ['duplicatesRemoved', 'Duplicates Removed', '#f472b6', '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'],
    ['highConfidence', 'High Confidence', '#22c55e', '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>'],
    ['mediumConfidence', 'Medium Confidence', '#facc15', '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>'],
    ['lowConfidence', 'Low Confidence', '#fb923c', '<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>'],
    ['failedPages', 'Failed Pages', '#f43f5e', '<circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>'],
  ];
  for (const [key, label, color, svgPath] of statDefs) {
    const box = document.createElement('div');
    box.className = 'blh-stat-card';
    box.dataset.metric = key;
    box.style.display = 'flex';
    box.style.alignItems = 'center';
    box.style.gap = '9px';
    const icoWrap = document.createElement('span');
    icoWrap.style.cssText = `width:30px;height:30px;border-radius:9px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;color:${color};background:${color}22;border:1px solid ${color}66;box-shadow:0 0 14px ${color}55;`;
    icoWrap.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${svgPath}</svg>`;
    const textWrap = document.createElement('div');
    textWrap.style.minWidth = '0';
    const lbl = document.createElement('div');
    lbl.className = 'blh-stat-lbl';
    lbl.textContent = label;
    const val = document.createElement('div');
    val.className = 'blh-stat-val';
    val.textContent = '0';
    textWrap.append(lbl, val);
    box.append(icoWrap, textWrap);
    statsGrid.appendChild(box);
    statBoxes[key] = val;
  }

  // Failed pages log banner
  const failedBox = document.createElement('div');
  failedBox.className = 'blh-failed-box';
  failedBox.style.display = 'none';

  // --- 3. Filtering & Bulk Actions Bar ---
  const filterCard = document.createElement('div');
  filterCard.className = 'blh-glass-card blh-filter-panel ext-extra-filter-bar';

  const filterPillsRow = document.createElement('div');
  filterPillsRow.className = 'blh-filter-pills';
  const filterDefs = [
    ['all', 'All Business Links'],
    ['high', 'High Confidence'],
    ['medium', 'Medium Confidence'],
    ['low', 'Low Confidence'],
    ['unique', 'Unique URLs'],
    ['current_page', 'Current Page Results'],
    ['all_pages', 'All Pages Results'],
  ];
  const filterButtons = new Map();
  for (const [id, label] of filterDefs) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `blh-pill-btn${id === 'all' ? ' active' : ''}`;
    b.textContent = label;
    b.addEventListener('click', () => {
      activeFilter = id;
      for (const [fid, fbtn] of filterButtons.entries()) {
        fbtn.classList.toggle('active', fid === id);
      }
      pageSelectWrap.style.display = id === 'current_page' ? 'inline-flex' : 'none';
      renderTable();
    });
    filterButtons.set(id, b);
    filterPillsRow.appendChild(b);
  }

  const filterControlsRow = document.createElement('div');
  filterControlsRow.className = 'blh-filter-controls';

  const searchInp = document.createElement('input');
  searchInp.type = 'search';
  searchInp.className = 'blh-search-input';
  searchInp.placeholder = 'Search business name or URL...';
  searchInp.addEventListener('input', () => {
    searchQuery = searchInp.value.trim().toLowerCase();
    renderTable();
  });

  const pageSelectWrap = document.createElement('div');
  pageSelectWrap.style.display = 'none';
  pageSelectWrap.style.alignItems = 'center';
  pageSelectWrap.style.gap = '6px';
  const pageSelect = document.createElement('select');
  pageSelect.className = 'blh-select';
  pageSelect.addEventListener('change', () => {
    currentPageScopeUrl = pageSelect.value;
    renderTable();
  });
  pageSelectWrap.appendChild(pageSelect);

  const sortSelect = document.createElement('select');
  sortSelect.className = 'blh-select';
  sortSelect.innerHTML =
    '<option value="default">Sort: Discovery Order</option>' +
    '<option value="name_asc">Business Name (A → Z)</option>' +
    '<option value="name_desc">Business Name (Z → A)</option>' +
    '<option value="url_asc">Profile URL (A → Z)</option>' +
    '<option value="conf_desc">Confidence (High → Low)</option>';
  sortSelect.addEventListener('change', () => {
    sortMode = sortSelect.value;
    renderTable();
  });

  const removeSelectedBtn = document.createElement('button');
  removeSelectedBtn.type = 'button';
  removeSelectedBtn.style.display = 'none';

  const removeDupesBtn = document.createElement('button');
  removeDupesBtn.type = 'button';
  removeDupesBtn.className = 'blh-btn blh-btn-subtle';
  removeDupesBtn.textContent = 'Remove Duplicates';
  removeDupesBtn.addEventListener('click', () => {
    const seen = new Set();
    const deduped = [];
    let removed = 0;
    for (const r of state.results) {
      if (seen.has(r.dedupeKey)) {
        removed++;
      } else {
        seen.add(r.dedupeKey);
        deduped.push(r);
      }
    }
    state.results = deduped;
    state.stats.duplicatesRemoved += removed;
    recomputeStats();
    renderTable();
    showToast(removed ? `Removed ${removed} duplicate URL(s).` : 'No duplicate URLs remain.');
  });

  filterControlsRow.append(searchInp, pageSelectWrap, sortSelect, removeDupesBtn);
  filterCard.append(filterPillsRow, filterControlsRow);

  // --- 4. Copy & Export Toolbar ---
  const exportCard = document.createElement('div');
  exportCard.className = 'blh-export-bar';

  const copyGroup = document.createElement('div');
  copyGroup.className = 'blh-btn-group';
  const copyAllBtn = document.createElement('button');
  copyAllBtn.type = 'button';
  copyAllBtn.className = 'blh-btn blh-btn-subtle';
  copyAllBtn.textContent = 'Copy All Business Links';

  const copyUniqueBtn = document.createElement('button');
  copyUniqueBtn.type = 'button';
  copyUniqueBtn.className = 'blh-btn blh-btn-subtle';
  copyUniqueBtn.textContent = 'Copy Unique Links';

  copyGroup.append(copyAllBtn, copyUniqueBtn);

  const fileGroup = document.createElement('div');
  fileGroup.className = 'blh-btn-group ext-extra-export-btn';

  const expTxtBtn = document.createElement('button');
  expTxtBtn.type = 'button';
  expTxtBtn.className = 'blh-btn blh-btn-subtle';
  expTxtBtn.textContent = 'Export TXT';

  const expCsvBtn = document.createElement('button');
  expCsvBtn.type = 'button';
  expCsvBtn.className = 'blh-btn blh-btn-subtle';
  expCsvBtn.textContent = 'Export CSV';

  const expXlsxBtn = document.createElement('button');
  expXlsxBtn.type = 'button';
  expXlsxBtn.className = 'blh-btn blh-btn-teal';
  expXlsxBtn.textContent = 'Export XLSX';

  const expJsonBtn = document.createElement('button');
  expJsonBtn.type = 'button';
  expJsonBtn.className = 'blh-btn blh-btn-subtle';
  expJsonBtn.textContent = 'Export JSON';

  const saveWsBtn = document.createElement('button');
  saveWsBtn.type = 'button';
  saveWsBtn.className = 'blh-btn blh-btn-primary ext-extra-save-btn';
  saveWsBtn.textContent = 'Save to Data Workspace';

  fileGroup.append(expTxtBtn, expCsvBtn, expXlsxBtn, expJsonBtn, saveWsBtn);
  exportCard.append(copyGroup, fileGroup);

  // --- 5. Results Table ---
  const tableWrap = document.createElement('div');
  tableWrap.className = 'blh-table-wrap spo-dark-table-wrap';
  const table = document.createElement('table');
  table.className = 'blh-table';
  const thead = document.createElement('thead');
  const headTr = document.createElement('tr');

  [
    '#',
    'Business Name',
    'Business Profile URL',
    'Source Listing Page',
    'Detection Method',
    'Confidence Level',
    'Extraction Status',
  ].forEach((h) => {
    const th = document.createElement('th');
    th.textContent = h;
    headTr.appendChild(th);
  });
  thead.appendChild(headTr);
  const tbody = document.createElement('tbody');
  table.append(thead, tbody);
  tableWrap.appendChild(table);

  shell.append(inputCard, statsGrid, failedBox, filterCard, exportCard, tableWrap);
  await mountDualModeSwitcher({
    host: body,
    toolId: tool.id,
    basicContainer: shell,
    getSettings,
    getInitialInput: () => urlInput.value.trim(),
    executeToolWithGuard,
    recordToolExecution,
    saveRecords,
    refreshData,
    showToast,
    copyTextToClipboard,
    downloadFile,
  });

  // --- Helpers & Rendering ---
  function syncButtons() {
    const running = state.status === 'running';
    const paused = state.status === 'paused';
    extractBtn.disabled = running || paused;
    pauseBtn.disabled = !running;
    resumeBtn.disabled = !paused;
    stopBtn.disabled = !running && !paused;

    badgeStatus.textContent = state.status.toUpperCase();
    badgeStatus.dataset.state = state.status;
    progressTextEl.textContent = state.progressText;
    progressPctEl.textContent = `${Math.round(state.progressPercent)}%`;
    progressFill.style.width = `${Math.max(0, Math.min(100, state.progressPercent))}%`;
  }

  function recomputeStats() {
    let hi = 0;
    let med = 0;
    let low = 0;
    for (const r of state.results) {
      if (r.confidenceLevel === 'High') hi++;
      else if (r.confidenceLevel === 'Medium') med++;
      else low++;
    }
    state.stats.businessLinksFound = state.results.length;
    state.stats.highConfidence = hi;
    state.stats.mediumConfidence = med;
    state.stats.lowConfidence = low;
    state.stats.failedPages = state.failedPages.length;

    for (const [k, el] of Object.entries(statBoxes)) {
      el.textContent = String(state.stats[k] ?? 0);
    }

    if (state.failedPages.length) {
      failedBox.style.display = 'block';
      failedBox.innerHTML = '';
      const heading = document.createElement('div');
      heading.className = 'blh-failed-title';
      heading.textContent = `Restricted or Failed Pages (${state.failedPages.length})`;
      failedBox.appendChild(heading);
      for (const fp of state.failedPages.slice(0, 6)) {
        const line = document.createElement('div');
        line.className = 'blh-failed-item';
        line.textContent = `${fp.pageUrl || 'Target URL'} — ${fp.reason}`;
        failedBox.appendChild(line);
      }
    } else {
      failedBox.style.display = 'none';
    }

    // Refresh source page dropdown
    const prev = pageSelect.value;
    pageSelect.innerHTML = '';
    const pages = Array.from(new Set(state.results.map((r) => r.sourcePageUrl)));
    if (!pages.length) {
      const o = document.createElement('option');
      o.value = '';
      o.textContent = 'No pages yet';
      pageSelect.appendChild(o);
    } else {
      pages.forEach((p, idx) => {
        const o = document.createElement('option');
        o.value = p;
        o.textContent = `Page ${idx + 1}: ${p.replace(/^https?:\/\//, '').slice(0, 48)}`;
        pageSelect.appendChild(o);
      });
      if (pages.includes(prev)) pageSelect.value = prev;
      else if (currentPageScopeUrl && pages.includes(currentPageScopeUrl)) pageSelect.value = currentPageScopeUrl;
      else currentPageScopeUrl = pages[0];
    }
  }

  function getFilteredResults() {
    let list = [...state.results];
    if (activeFilter === 'high') list = list.filter((r) => r.confidenceLevel === 'High');
    else if (activeFilter === 'medium') list = list.filter((r) => r.confidenceLevel === 'Medium');
    else if (activeFilter === 'low') list = list.filter((r) => r.confidenceLevel === 'Low');
    else if (activeFilter === 'unique') {
      const seen = new Set();
      list = list.filter((r) => {
        if (seen.has(r.dedupeKey)) return false;
        seen.add(r.dedupeKey);
        return true;
      });
    } else if (activeFilter === 'current_page') {
      const target = pageSelect.value || currentPageScopeUrl;
      if (target) list = list.filter((r) => r.sourcePageUrl === target);
    }

    if (searchQuery) {
      list = list.filter(
        (r) =>
          (r.businessName || '').toLowerCase().includes(searchQuery) ||
          r.profileUrl.toLowerCase().includes(searchQuery) ||
          r.sourcePageUrl.toLowerCase().includes(searchQuery)
      );
    }

    if (sortMode === 'name_asc') {
      list.sort((a, b) => (a.businessName || '').localeCompare(b.businessName || ''));
    } else if (sortMode === 'name_desc') {
      list.sort((a, b) => (b.businessName || '').localeCompare(a.businessName || ''));
    } else if (sortMode === 'url_asc') {
      list.sort((a, b) => a.profileUrl.localeCompare(b.profileUrl));
    } else if (sortMode === 'conf_desc') {
      const rank = { High: 3, Medium: 2, Low: 1 };
      list.sort((a, b) => (rank[b.confidenceLevel] || 0) - (rank[a.confidenceLevel] || 0));
    }
    return list;
  }

  function renderTable() {
    syncButtons();
    recomputeStats();
    const visible = getFilteredResults();
    tbody.innerHTML = '';

    if (!visible.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 7;
      td.className = 'blh-empty-cell';
      td.textContent = state.results.length
        ? 'No profile URLs match the current filter or search query.'
        : 'Enter a Directory or Listing Page URL and click "Extract Profile URLs".';
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    visible.forEach((row, idx) => {
      const tr = document.createElement('tr');
      if (row.confidenceLevel === 'Low') tr.className = 'blh-row-low';

      const tdNum = document.createElement('td');
      tdNum.textContent = String(idx + 1);
      tdNum.className = 'blh-mono';

      const tdName = document.createElement('td');
      tdName.textContent = row.businessName || 'Not Detected';
      if (row.businessName === 'Not Detected') tdName.className = 'blh-muted';
      else tdName.className = 'blh-name-cell';

      const tdUrl = document.createElement('td');
      const urlWrap = document.createElement('div');
      urlWrap.className = 'blh-url-cell';
      const a = document.createElement('a');
      a.href = row.profileUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = row.profileUrl;
      a.className = 'blh-link';
      a.addEventListener('click', () => {
        row.extractionStatus = 'Opened in Tab';
      });
      const openTabBtn = document.createElement('button');
      openTabBtn.type = 'button';
      openTabBtn.className = 'blh-open-btn';
      openTabBtn.title = 'Open profile in new tab';
      openTabBtn.textContent = '↗';
      openTabBtn.addEventListener('click', () => {
        row.extractionStatus = 'Opened in Tab';
        if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
          chrome.tabs.create({ url: row.profileUrl, active: false });
        } else {
          window.open(row.profileUrl, '_blank', 'noopener,noreferrer');
        }
        renderTable();
      });
      urlWrap.append(a, openTabBtn);
      tdUrl.appendChild(urlWrap);

      const tdSource = document.createElement('td');
      tdSource.className = 'blh-source-cell';
      tdSource.textContent = row.sourcePageUrl;

      const tdMethod = document.createElement('td');
      tdMethod.textContent = row.detectionMethod;
      tdMethod.className = 'blh-method-cell';

      const tdConf = document.createElement('td');
      const confBadge = document.createElement('span');
      confBadge.className = `blh-conf-badge blh-conf-${row.confidenceLevel.toLowerCase()}`;
      confBadge.textContent = row.confidenceLevel;
      tdConf.appendChild(confBadge);

      const tdStat = document.createElement('td');
      tdStat.textContent = row.extractionStatus;
      tdStat.className = 'blh-stat-cell';

      tr.append(tdNum, tdName, tdUrl, tdSource, tdMethod, tdConf, tdStat);
      tbody.appendChild(tr);
    });
  }

  // --- Pause / Stop Controller ---
  async function waitWhilePaused() {
    while (state.status === 'paused') {
      await new Promise((r) => setTimeout(r, 250));
    }
    return state.status !== 'stopped';
  }

  async function runExtraction() {
    const rawTokens = String(urlInput.value || '')
      .split(/[\r\n,\t]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    if (!rawTokens.length) {
      showToast('Please enter one or more Business Directory or Listing Page URLs.');
      return;
    }

    const seedSet = new Set();
    const startNorms = [];
    for (const tok of rawTokens) {
      const candidate = /^https?:\/\//i.test(tok) ? tok : `https://${tok}`;
      const norm = normalizeBusinessProfileUrl(candidate);
      if (norm && !seedSet.has(norm.dedupeKey)) {
        seedSet.add(norm.dedupeKey);
        startNorms.push(norm);
      }
    }

    if (!startNorms.length) {
      showToast('Invalid URL. Enter valid public http:// or https:// website URLs.');
      return;
    }

    const isMulti = modeSelect.value === 'multi' || subcatChk.checked;
    const maxPages = isMulti ? Number.POSITIVE_INFINITY : startNorms.length;
    const maxLinks = Number.POSITIVE_INFINITY;
    const removeDupes = dedupeChk.checked;
    const includeSubcats = subcatChk.checked;
    const includeExternalCardSites = extCardChk.checked;
    const useDynamicFallback = dynamicChk.checked;

    await executeToolWithGuard(tool.id, async () => {
      state.status = 'running';
      state.results = [];
      state.failedPages = [];
      state.analyzedPages = [];
      state.stats = {
        totalPagesAnalyzed: 0,
        totalLinksDiscovered: 0,
        businessLinksFound: 0,
        excludedLinks: 0,
        duplicatesRemoved: 0,
        highConfidence: 0,
        mediumConfidence: 0,
        lowConfidence: 0,
        failedPages: 0,
      };
      state.progressPercent = 4;
      state.progressText =
        startNorms.length > 1
          ? `Starting bulk extraction across ${startNorms.length} directory/listing URLs...`
          : `Starting extraction on ${startNorms[0].normalizedUrl}...`;
      renderTable();

      const pageQueue = startNorms.map((s) => s.normalizedUrl);
      const visitedPages = new Set();
      const seenProfileKeys = new Set();

      while (pageQueue.length > 0 && state.stats.totalPagesAnalyzed < maxPages && state.results.length < maxLinks) {
        const shouldContinue = await waitWhilePaused();
        if (!shouldContinue) break;

        const targetUrl = pageQueue.shift();
        const targetNorm = normalizeBusinessProfileUrl(targetUrl);
        if (!targetNorm || visitedPages.has(targetNorm.dedupeKey)) continue;
        visitedPages.add(targetNorm.dedupeKey);

        const stepNum = state.stats.totalPagesAnalyzed + 1;
        const pageBudgetLabel = Number.isFinite(maxPages) ? String(maxPages) : 'Unlimited';
        state.progressText = `Analyzing listing page ${stepNum} of ${pageBudgetLabel}: ${targetUrl}`;
        state.progressPercent = Number.isFinite(maxPages) ? Math.min(95, (stepNum / maxPages) * 90) : 50;
        syncButtons();

        let res = await sendBgMessage({ action: 'HUNTER_ANALYZE_DIRECTORY_PAGE', toolId: tool.id, url: targetUrl });
        let parsed = null;
        let usedDynamic = false;

        if (res && res.ok && res.html) {
          parsed = extractFromHtmlTextExtension(res.html, res.finalUrl || targetUrl, {
            includeSubcategories: includeSubcats,
            includeExternalCardSites,
          });
          if (
            useDynamicFallback &&
            parsed.items.filter((i) => i.confidenceLevel !== 'Low').length === 0 &&
            (parsed.hasDynamicShellSignals || parsed.totalDiscovered < 6)
          ) {
            state.progressText = `Waiting for dynamic JS listings on page ${stepNum}...`;
            syncButtons();
            const dynRes = await sendBgMessage({ action: 'HUNTER_CAPTURE_DYNAMIC_DOM', toolId: tool.id, url: targetUrl });
            if (dynRes && dynRes.ok && dynRes.html) {
              usedDynamic = true;
              parsed = extractFromHtmlTextExtension(dynRes.html, dynRes.finalUrl || targetUrl, {
                includeSubcategories: includeSubcats,
                includeExternalCardSites,
                dynamicTag: true,
              });
              res = dynRes;
            }
          }
        } else if (
          useDynamicFallback &&
          res &&
          !/robots\.txt|HTTP 401|HTTP 429|Invalid URL/i.test(res.reason || '')
        ) {
          state.progressText = `Loading dynamic browser tab for page ${stepNum}...`;
          syncButtons();
          const dynRes = await sendBgMessage({ action: 'HUNTER_CAPTURE_DYNAMIC_DOM', toolId: tool.id, url: targetUrl });
          if (dynRes && dynRes.ok && dynRes.html) {
            usedDynamic = true;
            parsed = extractFromHtmlTextExtension(dynRes.html, dynRes.finalUrl || targetUrl, {
              includeSubcategories: includeSubcats,
              includeExternalCardSites,
              dynamicTag: true,
            });
            res = dynRes;
          }
        }

        if (!res || !res.ok || !parsed) {
          state.failedPages.push({
            pageUrl: res?.pageUrl || targetUrl,
            reason: res?.reason || 'Page could not be accessed.',
          });
          state.stats.totalPagesAnalyzed++;
          renderTable();
          continue;
        }

        const scannedPageUrl = res.finalUrl || targetUrl;
        currentPageScopeUrl = scannedPageUrl;
        state.analyzedPages.push(scannedPageUrl);
        state.stats.totalPagesAnalyzed++;
        state.stats.totalLinksDiscovered += parsed.totalDiscovered;
        state.stats.excludedLinks += parsed.excludedCount;

        for (const item of parsed.items) {
          if (state.results.length >= maxLinks) break;
          if (removeDupes && seenProfileKeys.has(item.dedupeKey)) {
            state.stats.duplicatesRemoved++;
            continue;
          }
          seenProfileKeys.add(item.dedupeKey);
          const uniqueRowId = removeDupes ? item.id : `${item.id}_${state.results.length + 1}`;
          state.results.push({ ...item, id: uniqueRowId });
        }

        if (isMulti) {
          for (const nextUrl of parsed.paginationUrls) {
            const np = normalizeBusinessProfileUrl(nextUrl);
            if (np && !visitedPages.has(np.dedupeKey) && !pageQueue.includes(np.normalizedUrl)) {
              pageQueue.push(np.normalizedUrl);
            }
          }
          if (includeSubcats) {
            for (const subUrl of parsed.subcategoryUrls) {
              const sp = normalizeBusinessProfileUrl(subUrl);
              if (sp && !visitedPages.has(sp.dedupeKey) && !pageQueue.includes(sp.normalizedUrl)) {
                pageQueue.push(sp.normalizedUrl);
              }
            }
          }
        }

        if (usedDynamic && parsed.items.length === 0) {
          state.progressText = `Page ${stepNum} rendered — no additional business listings detected.`;
        }
        renderTable();
      }

      if (state.status === 'stopped') {
        state.progressText = `Extraction stopped. Collected ${state.results.length} business profile link(s) across ${state.stats.totalPagesAnalyzed} page(s).`;
      } else {
        state.status = 'completed';
        state.progressPercent = 100;
        state.progressText =
          state.results.length > 0
            ? `Completed: ${state.results.length} business profile link(s) from ${state.stats.totalPagesAnalyzed} page(s).`
            : `Completed scan (${state.stats.totalPagesAnalyzed} page): No individual business profile URLs found.`;
      }
      renderTable();

      const s = typeof getSettings === 'function' ? getSettings() : null;
      if ((s?.automation?.autoSaveResults || s?.general?.autoSaveResults) && state.results.length > 0 && saveRecords) {
        await saveRecords(
          state.results.slice(0, 100).map((r) => ({
            title: r.businessName || r.profileUrl,
            url: r.profileUrl,
            sourceUrl: r.sourcePageUrl,
            category: 'Business Research',
            verificationStatus: r.confidenceLevel || 'Verified',
            toolId: tool.id,
            details: r,
          }))
        );
      }

      await recordToolExecution(
        tool.id,
        `Hunted ${state.results.length} business profile link(s) across ${state.stats.totalPagesAnalyzed} page(s)`,
        state.stats.duplicatesRemoved
      );
      await refreshData();
      showToast(
        state.results.length
          ? `Found ${state.results.length} business profile link(s).`
          : 'Scan finished — 0 individual business profile links matched.'
      );
    });
  }

  extractBtn.addEventListener('click', () => {
    runExtraction().catch((err) => {
      state.status = 'idle';
      state.progressText = `Error: ${err?.message || 'Extraction failed.'}`;
      renderTable();
      showToast(state.progressText);
    });
  });

  pauseBtn.addEventListener('click', () => {
    if (state.status === 'running') {
      state.status = 'paused';
      state.progressText = 'Extraction paused. Click Resume Extraction to continue.';
      syncButtons();
    }
  });

  resumeBtn.addEventListener('click', () => {
    if (state.status === 'paused') {
      state.status = 'running';
      state.progressText = 'Resuming directory extraction...';
      syncButtons();
    }
  });

  stopBtn.addEventListener('click', () => {
    if (state.status === 'running' || state.status === 'paused') {
      state.status = 'stopped';
      state.progressText = 'Stopping extraction...';
      syncButtons();
    }
  });

  clearDataBtn.addEventListener('click', () => {
    state.status = 'idle';
    state.results = [];
    state.failedPages = [];
    state.analyzedPages = [];
    state.stats = {
      totalPagesAnalyzed: 0,
      totalLinksDiscovered: 0,
      businessLinksFound: 0,
      excludedLinks: 0,
      duplicatesRemoved: 0,
      highConfidence: 0,
      mediumConfidence: 0,
      lowConfidence: 0,
      failedPages: 0,
    };
    state.progressPercent = 0;
    state.progressText = 'Cleared all extracted data.';
    renderTable();
    showToast('Cleared Directory Profile URL Collector data.');
  });

  // --- Copy & Export Handlers ---
  const getExportTargets = () => getFilteredResults();

  copyAllBtn.addEventListener('click', async () => {
    if (!state.results.length) return showToast('No business links to copy.');
    await copyTextToClipboard(state.results.map((r) => r.profileUrl).join('\n'));
    showToast(`Copied ${state.results.length} business link(s).`);
  });

  copyUniqueBtn.addEventListener('click', async () => {
    const seen = new Set();
    const uniq = [];
    for (const r of state.results) {
      if (!seen.has(r.dedupeKey)) {
        seen.add(r.dedupeKey);
        uniq.push(r.profileUrl);
      }
    }
    if (!uniq.length) return showToast('No unique links available.');
    await copyTextToClipboard(uniq.join('\n'));
    showToast(`Copied ${uniq.length} unique business URL(s).`);
  });

  expTxtBtn.addEventListener('click', () => {
    const targets = getExportTargets();
    if (!targets.length) return showToast('No business links to export.');
    downloadFile('business-links.txt', targets.map((r) => r.profileUrl).join('\n'), 'text/plain');
    showToast(`Exported ${targets.length} link(s) to TXT.`);
  });

  expCsvBtn.addEventListener('click', () => {
    const targets = getExportTargets();
    if (!targets.length) return showToast('No business links to export.');
    downloadFile('business-links.csv', formatCsvRows(targets), 'text/csv');
    showToast(`Exported ${targets.length} record(s) to CSV.`);
  });

  expXlsxBtn.addEventListener('click', () => {
    const targets = getExportTargets();
    if (!targets.length) return showToast('No business links to export.');
    const headers = [
      'Serial Number',
      'Business Name',
      'Business Profile URL',
      'Source Listing Page',
      'Detection Method',
      'Confidence Level',
      'Extraction Status',
    ];
    const rows = targets.map((r, i) => [
      i + 1,
      r.businessName || 'Not Detected',
      r.profileUrl,
      r.sourcePageUrl,
      r.detectionMethod,
      r.confidenceLevel,
      r.extractionStatus,
    ]);
    exportToXlsxFile('directory-profile-urls.xlsx', 'Directory Profile URLs', headers, rows);
    showToast(`Exported ${targets.length} record(s) to XLSX.`);
  });

  expJsonBtn.addEventListener('click', () => {
    const targets = getExportTargets();
    if (!targets.length) return showToast('No business links to export.');
    downloadFile('business-links.json', JSON.stringify(targets, null, 2), 'application/json');
    showToast(`Exported ${targets.length} record(s) to JSON.`);
  });

  saveWsBtn.addEventListener('click', async () => {
    const targets = getExportTargets();
    if (!targets.length) return showToast('No business profile links to save.');
    await saveRecords(
      targets.map((r) => ({
        title: r.businessName && r.businessName !== 'Not Detected' ? r.businessName : r.profileUrl,
        url: r.profileUrl,
        sourceUrl: r.sourcePageUrl,
        category: 'Business Research',
        tags: ['business-link-hunter', r.confidenceLevel],
        verificationStatus: r.confidenceLevel === 'High' ? 'verified' : 'collected',
        toolId: tool.id,
        details: r,
      }))
    );
    await refreshData();
    showToast(`Saved ${targets.length} business link(s) to Data Workspace.`);
  });

  renderTable();
}
