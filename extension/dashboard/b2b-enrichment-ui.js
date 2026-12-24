/**
 * Advance Toolkit — B2B Lead Enrichment UI (Chrome Extension)
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { toExcelTsv } from '../tools/core-processors.js';
import { stripPlusPhone } from '../tools/business-extractor.js';
import { buildCsvString, buildXlsxBytes } from '../tools/xlsx-exporter.js';
import { mountDualModeSwitcher } from './ai-mode-ui.js';
import {
  getEffectiveBatchSize,
  getEffectiveConcurrency,
  resolveToolFeatureToggles,
} from '../tools/registry.js';
import {
  ENRICHMENT_FIELD_CATALOG,
  MAPPABLE_INPUT_FIELDS,
  autoMapB2BColumns,
  parseB2BCsv,
  buildInputRecordsFromCsv,
  parseB2BBulkText,
  detectDuplicatesInInputList,
  createInitialEnrichedRecord,
  getB2BDemoInputs,
} from '../tools/b2b-enrichment.js';

function mk(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}

function safeHref(url) {
  const s = String(url || '').trim();
  return /^https?:\/\//i.test(s) ? s : '';
}

function verBadgeClass(status) {
  if (status === 'Verified' || status === 'Publicly Listed') return 'status-pill-ok';
  if (status === 'Partially Verified') return 'status-pill-warn';
  if (status === 'Conflicting Information' || status === 'Not Found') return 'status-pill-err';
  return '';
}

export async function mountB2BEnrichmentExtensionUI({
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
  const toolId = 'b2b-lead-enrichment';

  let inputMode = 'text'; // 'text' | 'csv'
  let bulkText = '';
  let lastQueuedText = '';
  let autoRemovedDupDelta = 0;
  let csvParsed = { headers: [], rows: [] };
  let csvMapping = {};
  let records = [];
  let selectedRecordIds = new Set();
  let inspectedRecordId = null;
  let exportColumns = new Set(ENRICHMENT_FIELD_CATALOG.map((f) => f.key).concat(['overallVerificationStatus', 'completenessScore']));
  let backendUrl = localStorage.getItem('atk_optional_backend_url') || '';
  let startBtnRef = null;

  const getActiveSettings = () => (typeof getSettings === 'function' ? getSettings() : null);
  const formatPhone = (val) => {
    const raw = String(val ?? '').trim();
    if (!raw) return '';
    const sNow = getActiveSettings();
    const ft = sNow ? resolveToolFeatureToggles(sNow, toolId) : null;
    const shouldStrip = ft ? ft.stripPlusFromPhoneCopy !== false : document.documentElement.dataset.stripPlusPhone !== 'false';
    return shouldStrip ? stripPlusPhone(raw) : raw;
  };

  // Run state
  let isRunning = false;
  let isPaused = false;
  let stopRequested = false;
  let currentTargetLabel = 'Idle';
  let currentPage = 1;
  const pageSize = 20;

  // Filters & sorting
  let filterSearch = '';
  let filterCountry = 'all';
  let filterIndustry = 'all';
  let filterAvail = 'all';
  let filterVerif = 'all';
  let sortBy = 'order';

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
  const hTitle = mk('h2', '', 'B2B Lead Enrichment');
  hTitle.style.fontSize = '17px';
  hTitle.style.fontWeight = '800';
  const hSub = mk('p', '', 'Enrich incomplete business leads from public company websites with source URLs, conflict checks & XLSX/CSV export.');
  hSub.style.fontSize = '12px';
  hSub.style.color = 'var(--text-muted)';
  hLeft.append(hTitle, hSub);

  const hRight = mk('div');
  hRight.style.display = 'flex';
  hRight.style.gap = '8px';
  hRight.style.flexWrap = 'wrap';
  hRight.style.alignItems = 'center';

  const demoBtn = mk('button', 'btn', 'Load Demo Leads');
  demoBtn.type = 'button';
  demoBtn.addEventListener('click', () => {
    const demoInputs = detectDuplicatesInInputList(getB2BDemoInputs());
    records = demoInputs.map((d, i) => createInitialEnrichedRecord(d, i));
    selectedRecordIds.clear();
    inspectedRecordId = null;
    currentPage = 1;
    renderDashboard();
    showToast('Loaded clearly labeled [DEMO] public test records. Click Start Enrichment to inspect.');
  });

  hRight.append(demoBtn);
  headerCard.append(hLeft, hRight);

  // Input Card
  const inputCard = mk('div', 'card');
  inputCard.style.display = 'flex';
  inputCard.style.flexDirection = 'column';
  inputCard.style.gap = '12px';

  const tabBar = mk('div', 'segmented-tabs');
  const modeBtns = {};
  [
    ['text', 'Single or Bulk Lead Input'],
    ['csv', 'CSV File Upload'],
  ].forEach(([mKey, mLbl]) => {
    const b = mk('button', `segmented-tab-btn${inputMode === mKey ? ' active' : ''}`, mLbl);
    b.type = 'button';
    b.addEventListener('click', () => {
      inputMode = mKey;
      Object.entries(modeBtns).forEach(([k, btn]) => btn.classList.toggle('active', k === inputMode));
      renderInputBody();
    });
    modeBtns[mKey] = b;
    tabBar.appendChild(b);
  });

  // Optional backend URL bar (keeps API keys strictly server-side)
  const backendRow = mk('div');
  backendRow.style.display = 'flex';
  backendRow.style.gap = '8px';
  backendRow.style.alignItems = 'center';
  backendRow.style.flexWrap = 'wrap';
  const backendLbl = mk('span', '', 'Optional Server Endpoint:');
  backendLbl.style.fontSize = '11px';
  backendLbl.style.color = 'var(--text-muted)';
  const backendInput = mk('input', 'input');
  backendInput.type = 'url';
  backendInput.style.flex = '1';
  backendInput.style.minWidth = '220px';
  backendInput.style.fontSize = '12px';
  backendInput.value = backendUrl;
  backendInput.placeholder = 'Optional (e.g. https://your-toolkit-server) — leave blank to crawl directly via Extension';
  backendInput.addEventListener('change', () => {
    backendUrl = backendInput.value.trim();
    localStorage.setItem('atk_optional_backend_url', backendUrl);
    showToast(backendUrl ? 'Optional enrichment backend URL saved.' : 'Using direct Chrome Extension crawler.');
  });
  backendRow.append(backendLbl, backendInput);

  const inputBody = mk('div');
  inputCard.append(tabBar, inputBody, backendRow);

  function loadInputLeadsIntoQueue(rawInputs) {
    const sNow = getActiveSettings();
    const autoDedupe = sNow?.automation?.autoRemoveDuplicates !== false;
    const flagged = detectDuplicatesInInputList(rawInputs);
    let finalInputs = flagged;
    let removed = 0;
    if (autoDedupe) {
      removed = flagged.filter((x) => x.isDuplicate).length;
      finalInputs = flagged.filter((x) => !x.isDuplicate);
    }
    autoRemovedDupDelta = removed;
    records = finalInputs.map((inp, idx) => createInitialEnrichedRecord(inp, idx));
    selectedRecordIds.clear();
    inspectedRecordId = null;
    currentPage = 1;
    renderDashboard();
    return { removed };
  }

  function hasPendingOrInputReady() {
    if (records.some((r) => r.status === 'pending' || r.status === 'failed')) return true;
    if (inputMode === 'text' && bulkText.trim().length > 0) return true;
    if (inputMode === 'csv' && Array.isArray(csvParsed.rows) && csvParsed.rows.length > 0) return true;
    return false;
  }

  function syncControlButtonsOnly() {
    if (startBtnRef) {
      startBtnRef.disabled = isRunning || !hasPendingOrInputReady();
    }
  }

  function renderInputBody() {
    inputBody.innerHTML = '';
    if (inputMode === 'csv') {
      const wrap = mk('div');
      wrap.style.display = 'flex';
      wrap.style.flexDirection = 'column';
      wrap.style.gap = '10px';

      const uploadRow = mk('div');
      uploadRow.style.display = 'flex';
      uploadRow.style.gap = '8px';
      uploadRow.style.alignItems = 'center';
      uploadRow.style.flexWrap = 'wrap';

      const fileInp = document.createElement('input');
      fileInp.type = 'file';
      fileInp.accept = '.csv,.txt';
      fileInp.addEventListener('change', async () => {
        const f = fileInp.files?.[0];
        if (!f) return;
        const txt = await f.text();
        csvParsed = parseB2BCsv(txt);
        csvMapping = autoMapB2BColumns(csvParsed.headers || []);
        renderInputBody();
        showToast(`Detected ${csvParsed.rows.length} CSV row(s) and ${csvParsed.headers.length} column(s).`);
      });

      const sampleCsvBtn = mk('button', 'btn', 'Load Sample CSV');
      sampleCsvBtn.type = 'button';
      sampleCsvBtn.addEventListener('click', () => {
        const sample = [
          'Company Name,Website,Business Email,Phone Number,Country',
          'IANA,https://www.iana.org,,,United States',
          'Cloudflare,https://www.cloudflare.com,,,United States',
          'IANA Duplicate,https://www.iana.org,,,United States',
        ].join('\n');
        csvParsed = parseB2BCsv(sample);
        csvMapping = autoMapB2BColumns(csvParsed.headers || []);
        renderInputBody();
      });

      uploadRow.append(fileInp, sampleCsvBtn);
      wrap.appendChild(uploadRow);

      if (csvParsed.headers.length) {
        const mapTitle = mk('div', '', `Detected ${csvParsed.rows.length} record(s). Map columns to B2B fields:`);
        mapTitle.style.fontSize = '12px';
        mapTitle.style.fontWeight = '700';

        const mapGrid = mk('div');
        mapGrid.style.display = 'grid';
        mapGrid.style.gridTemplateColumns = 'repeat(auto-fill, minmax(180px, 1fr))';
        mapGrid.style.gap = '8px';

        for (const mf of MAPPABLE_INPUT_FIELDS) {
          const box = mk('div');
          const l = mk('label', '', mf.label);
          l.style.display = 'block';
          l.style.fontSize = '11px';
          l.style.fontWeight = '600';
          l.style.marginBottom = '3px';
          const sel = mk('select', 'select');
          const noneOpt = document.createElement('option');
          noneOpt.value = '';
          noneOpt.textContent = '(Not mapped)';
          sel.appendChild(noneOpt);
          csvParsed.headers.forEach((h) => {
            const opt = document.createElement('option');
            opt.value = h;
            opt.textContent = h;
            if (csvMapping[mf.key] === h) opt.selected = true;
            sel.appendChild(opt);
          });
          sel.addEventListener('change', () => {
            csvMapping[mf.key] = sel.value;
          });
          box.append(l, sel);
          mapGrid.appendChild(box);
        }

        const queueBtn = mk('button', 'btn btn-primary', `Load ${csvParsed.rows.length} CSV Record(s) into Queue`);
        queueBtn.type = 'button';
        queueBtn.style.alignSelf = 'flex-start';
        queueBtn.addEventListener('click', () => {
          const built = buildInputRecordsFromCsv(csvParsed.rows, csvMapping);
          if (!built.length) return showToast('Map at least one non-empty column.');
          loadInputLeadsIntoQueue(built);
          showToast(`Queued ${built.length} CSV lead(s) for enrichment.`);
        });

        // CSV Preview Table (top 5 rows)
        const prevWrap = mk('div', 'table-wrap');
        prevWrap.style.maxHeight = '170px';
        prevWrap.style.overflow = 'auto';
        const tbl = document.createElement('table');
        const thead = document.createElement('thead');
        const htr = document.createElement('tr');
        csvParsed.headers.forEach((h) => htr.appendChild(mk('th', '', h)));
        thead.appendChild(htr);
        const tbody = document.createElement('tbody');
        csvParsed.rows.slice(0, 5).forEach((r) => {
          const tr = document.createElement('tr');
          csvParsed.headers.forEach((h) => tr.appendChild(mk('td', '', r[h] || '')));
          tbody.appendChild(tr);
        });
        tbl.append(thead, tbody);
        prevWrap.appendChild(tbl);

        wrap.append(mapTitle, mapGrid, prevWrap, queueBtn);
      }
      inputBody.appendChild(wrap);
    } else {
      const wrap = mk('div');
      wrap.style.display = 'flex';
      wrap.style.flexDirection = 'column';
      wrap.style.gap = '10px';

      const headRow = mk('div');
      headRow.style.display = 'flex';
      headRow.style.justifyContent = 'space-between';
      headRow.style.alignItems = 'center';
      headRow.style.gap = '8px';
      headRow.style.flexWrap = 'wrap';

      const lbl = mk('label', '', 'Enter 1 record or bulk records (Website URL, Company Name, Email, LinkedIn URL, or pipe-separated fields)');
      lbl.style.fontSize = '12px';
      lbl.style.fontWeight = '700';

      const boxClearBtn = mk('button', 'btn', 'Clear Data');
      boxClearBtn.type = 'button';
      boxClearBtn.style.padding = '5px 10px';
      boxClearBtn.style.fontSize = '11.5px';
      boxClearBtn.disabled = isRunning || (!bulkText.trim() && !records.length);

      headRow.append(lbl, boxClearBtn);

      const ta = mk('textarea', 'textarea');
      ta.rows = 5;
      ta.value = bulkText;
      ta.placeholder = 'Single or unlimited lines:\nhttps://www.iana.org\nCloudflare | https://www.cloudflare.com | https://www.linkedin.com/company/cloudflare\nexample.com';
      ta.addEventListener('input', () => {
        bulkText = ta.value;
        boxClearBtn.disabled = isRunning || (!bulkText.trim() && !records.length);
        syncControlButtonsOnly();
      });

      boxClearBtn.addEventListener('click', () => {
        if (isRunning) return;
        bulkText = '';
        lastQueuedText = '';
        ta.value = '';
        records = [];
        selectedRecordIds.clear();
        inspectedRecordId = null;
        currentTargetLabel = 'Idle';
        boxClearBtn.disabled = true;
        renderDashboard();
        showToast('Cleared input data.');
      });

      wrap.append(headRow, ta);
      inputBody.appendChild(wrap);
    }
  }

  // Controls & Metrics Dashboard Container
  const dashSection = mk('div');
  dashSection.style.display = 'flex';
  dashSection.style.flexDirection = 'column';
  dashSection.style.gap = '12px';

  const basicHost = mk('div');
  basicHost.style.display = 'flex';
  basicHost.style.flexDirection = 'column';
  basicHost.style.gap = '14px';
  basicHost.append(inputCard, dashSection);

  const dualHost = mk('div');
  await mountDualModeSwitcher({
    host: dualHost,
    toolId,
    basicContainer: basicHost,
    getSettings,
    getInitialInput: () =>
      bulkText.trim() ||
      records
        .map((r) => r.fields.officialWebsite || r.fields.companyName || r.fields.businessEmail || r.fields.linkedInUrl)
        .filter(Boolean)
        .join('\n'),
    executeToolWithGuard,
    recordToolExecution,
    saveRecords,
    refreshData,
    showToast,
    copyTextToClipboard,
    downloadFile,
  });

  window.addEventListener('toolkit:settings-updated', () => {
    if (!isRunning) {
      renderDashboard();
    }
  });

  root.append(headerCard, dualHost);
  container.appendChild(root);

  renderInputBody();
  renderDashboard();

  async function enrichOneRecord(rec) {
    rec.status = 'processing';
    currentTargetLabel = rec.fields.officialWebsite || rec.fields.companyName || rec.fields.businessEmail || 'Record';
    renderDashboard();
    try {
      const resp = await sendBgMessage({
        action: 'ENRICH_B2B_LEAD',
        toolId,
        lead: rec.originalInput,
        backendUrl,
      });
      const res = resp.result;
      rec.status = res.status || 'partial';
      rec.overallVerificationStatus = res.overallVerificationStatus || 'Unverified';
      rec.completenessScore = res.completenessScore || 0;
      rec.newlyDiscoveredFields = res.newlyDiscoveredFields || [];
      rec.warnings = res.warnings || [];
      rec.sourcesScanned = res.sourcesScanned || [];
      rec.lastChecked = res.lastChecked || new Date().toISOString();
      rec.fields = res.fields || rec.fields;
      rec.fieldMeta = res.fieldMeta || rec.fieldMeta;
    } catch (err) {
      rec.status = 'failed';
      rec.overallVerificationStatus = 'Not Found';
      rec.warnings = [err?.message || 'Enrichment request failed'];
    }
  }

  async function startEnrichmentLoop() {
    if (isRunning) return;

    const trimmed = bulkText.trim();
    if (inputMode === 'text' && trimmed.length > 0 && (records.length === 0 || trimmed !== lastQueuedText)) {
      const parsed = parseB2BBulkText(trimmed);
      if (!parsed.length) {
        return showToast('Enter at least one valid website URL, company name, email, or LinkedIn URL.');
      }
      const { removed } = loadInputLeadsIntoQueue(parsed);
      lastQueuedText = trimmed;
      if (removed > 0) {
        showToast(`Auto-removed ${removed} duplicate lead(s) per Settings.`);
      }
    } else if (inputMode === 'csv' && csvParsed.rows?.length > 0 && records.length === 0) {
      const built = buildInputRecordsFromCsv(csvParsed.rows, csvMapping);
      if (!built.length) return showToast('Map at least one non-empty CSV column.');
      loadInputLeadsIntoQueue(built);
    }

    const pendingList = records.filter((r) => r.status === 'pending' || r.status === 'failed');
    if (!pendingList.length) {
      return showToast('No pending leads in queue. Enter leads, upload CSV, or load demo leads first.');
    }

    try {
      await executeToolWithGuard(toolId, async () => {
        isRunning = true;
        isPaused = false;
        stopRequested = false;
        renderDashboard();

        const s = getActiveSettings();
        const concurrency = getEffectiveConcurrency(s, toolId);
        let idx = 0;

        async function worker() {
          while (idx < pendingList.length) {
            if (stopRequested) break;
            while (isPaused && !stopRequested) {
              await new Promise((r) => setTimeout(r, 250));
            }
            if (stopRequested) break;
            const current = pendingList[idx++];
            if (!current) break;
            await enrichOneRecord(current);
            renderDashboard();
            await new Promise((r) => setTimeout(r, 200));
          }
        }

        await Promise.all(Array.from({ length: Math.min(concurrency, pendingList.length) }, () => worker()));

        isRunning = false;
        isPaused = false;
        currentTargetLabel = stopRequested ? 'Stopped' : 'Completed';
        renderDashboard();

        const enrichedItems = records.filter((r) => r.status === 'enriched' || r.status === 'partial');
        const doneCount = enrichedItems.length;
        if ((s?.automation?.autoSaveResults || s?.general?.autoSaveResults) && enrichedItems.length > 0 && saveRecords) {
          const batchCap = getEffectiveBatchSize(s, toolId);
          await saveRecords(
            enrichedItems.slice(0, batchCap).map((r) => ({
              title: r.fields?.companyName || r.fields?.officialWebsite || r.originalInput?.companyName || 'Enriched Lead',
              url: r.fields?.officialWebsite || r.fields?.linkedInUrl || '',
              sourceUrl: r.sourcesScanned?.[0] || '',
              category: 'Business Research',
              verificationStatus: r.overallVerificationStatus || 'enriched',
              toolId,
              details: r.fields,
            }))
          );
        }
        const dupDelta = autoRemovedDupDelta;
        autoRemovedDupDelta = 0;
        await recordToolExecution(toolId, `Enriched ${doneCount} / ${records.length} B2B lead(s)`, dupDelta);
        await refreshData();
        showToast(stopRequested ? 'Enrichment stopped cleanly.' : `B2B Enrichment completed (${doneCount} enriched).`);
      });
    } catch (err) {
      isRunning = false;
      renderDashboard();
      showToast(err?.message || 'B2B enrichment blocked or failed.');
    }
  }

  function getFilteredSortedRecords() {
    const q = filterSearch.trim().toLowerCase();
    const list = records.filter((r) => {
      const f = r.fields;
      if (filterCountry !== 'all' && (f.country || '').toLowerCase() !== filterCountry.toLowerCase()) return false;
      if (filterIndustry !== 'all' && (f.industry || '').toLowerCase() !== filterIndustry.toLowerCase()) return false;
      if (filterAvail === 'email' && !f.businessEmail && !f.personalBusinessEmail) return false;
      if (filterAvail === 'phone' && !f.phoneNumber) return false;
      if (filterAvail === 'linkedin' && !f.linkedInUrl && !f.contactLinkedInUrl) return false;
      if (filterAvail === 'contact' && !f.contactPerson) return false;
      if (filterVerif !== 'all' && r.overallVerificationStatus !== filterVerif) return false;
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
  }

  function buildExportHeadersAndRows(targetList) {
    const activeCols = ENRICHMENT_FIELD_CATALOG.filter((c) => exportColumns.has(c.key));
    const headers = activeCols.map((c) => c.label);
    if (exportColumns.has('overallVerificationStatus')) headers.push('Verification Status');
    if (exportColumns.has('completenessScore')) headers.push('Completeness %');

    const rows = targetList.map((r) => {
      const vals = activeCols.map((c) => {
        const v = r.fields[c.key] || '';
        return c.isPhone ? formatPhone(v) : v;
      });
      if (exportColumns.has('overallVerificationStatus')) vals.push(r.overallVerificationStatus || '');
      if (exportColumns.has('completenessScore')) vals.push(`${r.completenessScore || 0}%`);
      return vals;
    });
    return { headers, rows };
  }

  function renderDashboard() {
    dashSection.innerHTML = '';

    // Controls + Progress Card
    const ctrlCard = mk('div', 'card');
    ctrlCard.style.display = 'flex';
    ctrlCard.style.flexDirection = 'column';
    ctrlCard.style.gap = '10px';

    const btnRow = mk('div');
    btnRow.style.display = 'flex';
    btnRow.style.gap = '8px';
    btnRow.style.flexWrap = 'wrap';
    btnRow.style.alignItems = 'center';

    const startBtn = mk('button', 'btn btn-primary', isRunning ? 'Enriching...' : 'Start Enrichment');
    startBtn.type = 'button';
    startBtn.disabled = isRunning || !hasPendingOrInputReady();
    startBtn.addEventListener('click', startEnrichmentLoop);
    startBtnRef = startBtn;

    const pauseBtn = mk('button', 'btn', isPaused ? 'Resume' : 'Pause');
    pauseBtn.type = 'button';
    pauseBtn.disabled = !isRunning;
    pauseBtn.addEventListener('click', () => {
      isPaused = !isPaused;
      renderDashboard();
    });

    const stopBtn = mk('button', 'btn btn-danger', 'Stop');
    stopBtn.type = 'button';
    stopBtn.disabled = !isRunning;
    stopBtn.addEventListener('click', () => {
      stopRequested = true;
      isPaused = false;
      renderDashboard();
    });

    const dupCount = records.filter((r) => r.isDuplicate).length;
    const dedupeBtn = mk('button', 'btn', `Remove Duplicates (${dupCount})`);
    dedupeBtn.type = 'button';
    dedupeBtn.disabled = isRunning || dupCount === 0;
    dedupeBtn.addEventListener('click', () => {
      records = records.filter((r) => !r.isDuplicate);
      renderDashboard();
      showToast(`Removed ${dupCount} duplicate record(s).`);
    });

    const clearBtn = mk('button', 'btn', 'Clear Queue');
    clearBtn.type = 'button';
    clearBtn.disabled = isRunning || (!records.length && !bulkText.trim());
    clearBtn.addEventListener('click', () => {
      bulkText = '';
      lastQueuedText = '';
      records = [];
      selectedRecordIds.clear();
      inspectedRecordId = null;
      currentTargetLabel = 'Idle';
      renderInputBody();
      renderDashboard();
    });

    btnRow.append(startBtn, pauseBtn, stopBtn, dedupeBtn, clearBtn);

    const total = records.length;
    const processed = records.filter((r) => r.status !== 'pending' && r.status !== 'processing').length;
    const pct = total ? Math.round((processed / total) * 100) : 0;

    const progInfo = mk('div', '', `Status: ${isPaused ? 'Paused' : currentTargetLabel} · Progress: ${processed}/${total} (${pct}%)`);
    progInfo.style.fontSize = '12px';
    progInfo.style.color = 'var(--text-secondary)';
    progInfo.style.fontVariantNumeric = 'tabular-nums';

    const progTrack = mk('div', 'insight-bar-track');
    const progFill = mk('div', 'insight-bar-fill');
    progFill.style.width = `${pct}%`;
    progTrack.appendChild(progFill);

    ctrlCard.append(btnRow, progInfo, progTrack);
    dashSection.appendChild(ctrlCard);

    if (!records.length) {
      const empty = mk('div', 'card', 'Queue is empty. Upload a CSV, paste business leads, look up a single business, or click Load Demo Leads above.');
      empty.style.textAlign = 'center';
      empty.style.color = 'var(--text-muted)';
      empty.style.padding = '28px';
      dashSection.appendChild(empty);
      return;
    }

    // Metrics Strip
    const statsGrid = mk('div', 'summary-strip');
    const metrics = [
      ['Total Records', total, '#4f46e5'],
      ['Enriched', records.filter((r) => r.status === 'enriched').length, '#059669'],
      ['Partial', records.filter((r) => r.status === 'partial').length, '#d97706'],
      ['Failed', records.filter((r) => r.status === 'failed').length, '#dc2626'],
      ['Duplicates', dupCount, '#64748b'],
      ['With Business Email', records.filter((r) => Boolean(r.fields.businessEmail)).length, '#0284c7'],
      ['With Contacts', records.filter((r) => Boolean(r.fields.contactPerson)).length, '#7c3aed'],
    ];
    metrics.forEach(([lblM, valM, colM]) => {
      const ch = mk('div', 'summary-chip');
      ch.style.borderTop = `3px solid ${colM}`;
      ch.append(mk('div', 'summary-chip-label', lblM), mk('div', 'summary-chip-val', String(valM)));
      statsGrid.appendChild(ch);
    });
    dashSection.appendChild(statsGrid);

    const visible = getFilteredSortedRecords();

    // Filter & Sort Bar (respects Settings filter bar toggle)
    const filterCard = mk('div', 'card ext-extra-filter-bar');
    filterCard.style.display = 'flex';
    filterCard.style.gap = '8px';
    filterCard.style.flexWrap = 'wrap';
    filterCard.style.alignItems = 'center';

    const fSearch = mk('input', 'input');
    fSearch.type = 'search';
    fSearch.style.flex = '1';
    fSearch.style.minWidth = '180px';
    fSearch.value = filterSearch;
    fSearch.placeholder = 'Filter company, website, email, industry, location...';
    fSearch.addEventListener('input', () => {
      filterSearch = fSearch.value;
      currentPage = 1;
      renderDashboard();
    });

    const makeFilterSelect = (options, current, onChange) => {
      const sel = mk('select', 'select');
      sel.style.width = '160px';
      options.forEach(([v, l]) => {
        const o = document.createElement('option');
        o.value = v;
        o.textContent = l;
        if (v === current) o.selected = true;
        sel.appendChild(o);
      });
      sel.addEventListener('change', () => onChange(sel.value));
      return sel;
    };

    const countries = Array.from(new Set(records.map((r) => r.fields.country).filter(Boolean)));
    const industries = Array.from(new Set(records.map((r) => r.fields.industry).filter(Boolean)));

    const selCountry = makeFilterSelect(
      [['all', 'All Countries'], ...countries.map((c) => [c, c])],
      filterCountry,
      (v) => { filterCountry = v; currentPage = 1; renderDashboard(); }
    );
    const selIndustry = makeFilterSelect(
      [['all', 'All Industries'], ...industries.map((c) => [c, c])],
      filterIndustry,
      (v) => { filterIndustry = v; currentPage = 1; renderDashboard(); }
    );
    const selAvail = makeFilterSelect(
      [
        ['all', 'All Availability'],
        ['email', 'Has Business Email'],
        ['phone', 'Has Phone Number'],
        ['linkedin', 'Has LinkedIn URL'],
        ['contact', 'Has Contact Person'],
      ],
      filterAvail,
      (v) => { filterAvail = v; currentPage = 1; renderDashboard(); }
    );
    const selVerif = makeFilterSelect(
      [
        ['all', 'All Verification'],
        ['Verified', 'Verified'],
        ['Publicly Listed', 'Publicly Listed'],
        ['Partially Verified', 'Partially Verified'],
        ['Conflicting Information', 'Conflicting Info'],
        ['Unverified', 'Unverified'],
        ['Not Found', 'Not Found'],
      ],
      filterVerif,
      (v) => { filterVerif = v; currentPage = 1; renderDashboard(); }
    );
    const selSort = makeFilterSelect(
      [
        ['order', 'Sort: Default Order'],
        ['company', 'Sort: Company Name'],
        ['completeness', 'Sort: Completeness %'],
        ['verification', 'Sort: Verification'],
        ['country', 'Sort: Country'],
      ],
      sortBy,
      (v) => { sortBy = v; renderDashboard(); }
    );

    filterCard.append(fSearch, selCountry, selIndustry, selAvail, selVerif, selSort);
    dashSection.appendChild(filterCard);

    // Export & Copy Toolbar
    const expCard = mk('div', 'card');
    expCard.style.display = 'flex';
    expCard.style.flexDirection = 'column';
    expCard.style.gap = '10px';

    const expRow = mk('div');
    expRow.style.display = 'flex';
    expRow.style.gap = '6px';
    expRow.style.flexWrap = 'wrap';
    expRow.style.alignItems = 'center';

    const targetForCopy = () =>
      selectedRecordIds.size > 0
        ? visible.filter((r) => selectedRecordIds.has(r.id))
        : visible;

    const btnCopyAll = mk('button', 'btn btn-indigo', `Copy All (${visible.length})`);
    btnCopyAll.type = 'button';
    btnCopyAll.addEventListener('click', async () => {
      const { headers, rows } = buildExportHeadersAndRows(visible);
      await copyTextToClipboard(toExcelTsv(headers, rows));
      showToast(`Copied ${visible.length} enriched record(s).`);
    });

    const btnCopySel = mk('button', 'btn', `Copy Selected (${selectedRecordIds.size})`);
    btnCopySel.type = 'button';
    btnCopySel.disabled = selectedRecordIds.size === 0;
    btnCopySel.addEventListener('click', async () => {
      const picked = visible.filter((r) => selectedRecordIds.has(r.id));
      const { headers, rows } = buildExportHeadersAndRows(picked);
      await copyTextToClipboard(toExcelTsv(headers, rows));
      showToast(`Copied ${picked.length} selected record(s).`);
    });

    const btnCopyEmails = mk('button', 'btn', 'Copy Business Emails');
    btnCopyEmails.type = 'button';
    btnCopyEmails.addEventListener('click', async () => {
      const list = Array.from(new Set(targetForCopy().map((r) => r.fields.businessEmail).filter(Boolean)));
      if (!list.length) return showToast('No business emails to copy.');
      await copyTextToClipboard(list.join('\n'));
      showToast(`Copied ${list.length} business email(s).`);
    });

    const btnCopyPhones = mk('button', 'btn', 'Copy Phone Numbers');
    btnCopyPhones.type = 'button';
    btnCopyPhones.addEventListener('click', async () => {
      const list = Array.from(new Set(targetForCopy().map((r) => formatPhone(r.fields.phoneNumber)).filter(Boolean)));
      if (!list.length) return showToast('No phone numbers to copy.');
      await copyTextToClipboard(list.join('\n'));
      showToast(`Copied ${list.length} phone number(s).`);
    });

    const btnCopyLi = mk('button', 'btn', 'Copy LinkedIn URLs');
    btnCopyLi.type = 'button';
    btnCopyLi.addEventListener('click', async () => {
      const list = Array.from(new Set(targetForCopy().map((r) => r.fields.linkedInUrl).filter(Boolean)));
      if (!list.length) return showToast('No LinkedIn URLs to copy.');
      await copyTextToClipboard(list.join('\n'));
      showToast(`Copied ${list.length} LinkedIn URL(s).`);
    });

    const btnCopyContacts = mk('button', 'btn', 'Copy Contacts');
    btnCopyContacts.type = 'button';
    btnCopyContacts.addEventListener('click', async () => {
      const rows = targetForCopy()
        .filter((r) => r.fields.contactPerson || r.fields.personalBusinessEmail)
        .map((r) => [r.fields.companyName, r.fields.contactPerson, r.fields.jobTitle, r.fields.personalBusinessEmail || r.fields.businessEmail, r.fields.contactLinkedInUrl]);
      if (!rows.length) return showToast('No contacts found.');
      await copyTextToClipboard(toExcelTsv(['Company', 'Contact Person', 'Job Title', 'Email', 'LinkedIn'], rows));
      showToast(`Copied ${rows.length} contact row(s).`);
    });

    const btnCopyExcel = mk('button', 'btn btn-teal ext-extra-excel-btn', 'Copy for Excel');
    btnCopyExcel.type = 'button';
    btnCopyExcel.addEventListener('click', async () => {
      const { headers, rows } = buildExportHeadersAndRows(targetForCopy());
      await copyTextToClipboard(toExcelTsv(headers, rows));
      showToast('Copied table for Excel / Google Sheets.');
    });

    const btnCsv = mk('button', 'btn ext-extra-export-btn', 'Export CSV');
    btnCsv.type = 'button';
    btnCsv.addEventListener('click', () => {
      const { headers, rows } = buildExportHeadersAndRows(targetForCopy());
      downloadFile('b2b-enriched-leads.csv', buildCsvString(headers, rows), 'text/csv');
    });

    const btnXlsx = mk('button', 'btn ext-extra-export-btn', 'Export Excel (.xlsx)');
    btnXlsx.type = 'button';
    btnXlsx.addEventListener('click', () => {
      const { headers, rows } = buildExportHeadersAndRows(targetForCopy());
      const bytes = buildXlsxBytes('B2B Enriched Leads', headers, rows);
      downloadBinaryFile('b2b-enriched-leads.xlsx', bytes, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    });

    const btnJson = mk('button', 'btn ext-extra-export-btn', 'Export JSON');
    btnJson.type = 'button';
    btnJson.addEventListener('click', () => {
      downloadFile('b2b-enriched-leads.json', JSON.stringify(targetForCopy(), null, 2), 'application/json');
    });

    const btnTxt = mk('button', 'btn ext-extra-export-btn', 'Export TXT');
    btnTxt.type = 'button';
    btnTxt.addEventListener('click', () => {
      const { headers, rows } = buildExportHeadersAndRows(targetForCopy());
      const txt = [headers.join(' | '), ...rows.map((r) => r.join(' | '))].join('\n');
      downloadFile('b2b-enriched-leads.txt', txt, 'text/plain');
    });

    const btnReport = mk('button', 'btn ext-extra-export-btn', 'Download Report');
    btnReport.type = 'button';
    btnReport.addEventListener('click', () => {
      const reportLines = [
        'B2B LEAD ENRICHMENT REPORT — ADVANCE TOOLKIT',
        `Generated: ${new Date().toISOString()}`,
        `Total Records: ${records.length} | Exported: ${targetForCopy().length}`,
        '====================================================',
        ...targetForCopy().map((r, i) => [
          `#${i + 1} ${r.fields.companyName || r.fields.officialWebsite || 'Lead'}`,
          `  Verification: ${r.overallVerificationStatus} (${r.completenessScore}% complete)`,
          `  Website: ${r.fields.officialWebsite || 'Not Found'}`,
          `  Email: ${r.fields.businessEmail || 'Not Found'} | Phone: ${r.fields.phoneNumber ? formatPhone(r.fields.phoneNumber) : 'Not Found'}`,
          `  Location: ${[r.fields.city, r.fields.state, r.fields.country].filter(Boolean).join(', ') || 'Not Found'}`,
          `  Contact: ${[r.fields.contactPerson, r.fields.jobTitle, r.fields.personalBusinessEmail].filter(Boolean).join(' · ') || 'Not Found'}`,
          `  Source: ${r.fields.sourceUrl || 'N/A'}`,
          '',
        ].join('\n')),
      ].join('\n');
      downloadFile('b2b-enrichment-report.txt', reportLines, 'text/plain');
    });

    const btnSave = mk('button', 'btn btn-success ext-extra-save-btn', 'Save to Workspace');
    btnSave.type = 'button';
    btnSave.addEventListener('click', async () => {
      const targets = targetForCopy();
      if (!targets.length) return;
      await saveRecords(
        targets.map((r) => ({
          title: r.fields.companyName || r.fields.officialWebsite || 'Enriched Lead',
          url: r.fields.officialWebsite || r.fields.linkedInUrl || '',
          sourceUrl: r.fields.sourceUrl || r.fields.officialWebsite || '',
          category: 'Business Research',
          verificationStatus: r.overallVerificationStatus.toLowerCase(),
          toolId,
          details: r.fields,
        }))
      );
      await refreshData();
      showToast(`Saved ${targets.length} lead(s) to Data Workspace.`);
    });

    expRow.append(
      btnCopyAll,
      btnCopySel,
      btnCopyEmails,
      btnCopyPhones,
      btnCopyLi,
      btnCopyContacts,
      btnCopyExcel,
      btnCsv,
      btnXlsx,
      btnJson,
      btnTxt,
      btnReport,
      btnSave
    );

    // Column Picker Details
    const colDetails = document.createElement('details');
    const colSum = document.createElement('summary');
    colSum.textContent = `Select Export Columns (${exportColumns.size} active)`;
    colSum.style.fontSize = '12px';
    colSum.style.fontWeight = '600';
    colSum.style.cursor = 'pointer';
    colDetails.appendChild(colSum);

    const colGrid = mk('div');
    colGrid.style.display = 'flex';
    colGrid.style.flexWrap = 'wrap';
    colGrid.style.gap = '6px';
    colGrid.style.marginTop = '8px';

    ENRICHMENT_FIELD_CATALOG.forEach((col) => {
      const l = document.createElement('label');
      l.style.display = 'inline-flex';
      l.style.alignItems = 'center';
      l.style.gap = '5px';
      l.style.padding = '3px 8px';
      l.style.border = '1px solid var(--border-color)';
      l.style.borderRadius = '6px';
      l.style.fontSize = '11px';
      l.style.cursor = 'pointer';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = exportColumns.has(col.key);
      cb.addEventListener('change', () => {
        if (cb.checked) exportColumns.add(col.key);
        else exportColumns.delete(col.key);
        colSum.textContent = `Select Export Columns (${exportColumns.size} active)`;
      });
      l.append(cb, mk('span', '', col.label));
      colGrid.appendChild(l);
    });
    colDetails.appendChild(colGrid);

    expCard.append(expRow, colDetails);
    dashSection.appendChild(expCard);

    // Paginated Table
    const totalPages = Math.max(1, Math.ceil(visible.length / pageSize));
    if (currentPage > totalPages) currentPage = totalPages;
    const pageRows = visible.slice((currentPage - 1) * pageSize, currentPage * pageSize);

    const tableWrap = mk('div', 'table-wrap');
    tableWrap.style.maxHeight = '420px';
    tableWrap.style.overflow = 'auto';
    const tbl = document.createElement('table');
    const thead = document.createElement('thead');
    const htr = document.createElement('tr');

    const thAll = document.createElement('th');
    const cbAll = document.createElement('input');
    cbAll.type = 'checkbox';
    cbAll.checked = pageRows.length > 0 && pageRows.every((r) => selectedRecordIds.has(r.id));
    cbAll.addEventListener('change', () => {
      pageRows.forEach((r) => {
        if (cbAll.checked) selectedRecordIds.add(r.id);
        else selectedRecordIds.delete(r.id);
      });
      renderDashboard();
    });
    thAll.appendChild(cbAll);
    htr.appendChild(thAll);

    ['Company', 'Website', 'Business Email', 'Phone', 'Contact Person', 'Verification', 'Complete', 'Inspect'].forEach((h) =>
      htr.appendChild(mk('th', '', h))
    );
    thead.appendChild(htr);

    const tbody = document.createElement('tbody');
    pageRows.forEach((rec) => {
      const tr = document.createElement('tr');
      const tdCb = document.createElement('td');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = selectedRecordIds.has(rec.id);
      cb.addEventListener('change', () => {
        if (cb.checked) selectedRecordIds.add(rec.id);
        else selectedRecordIds.delete(rec.id);
        renderDashboard();
      });
      tdCb.appendChild(cb);
      tr.appendChild(tdCb);

      const tdCo = mk('td');
      const coName = mk('div', '', rec.fields.companyName || '—');
      coName.style.fontWeight = '700';
      tdCo.appendChild(coName);
      if (rec.isDuplicate) {
        tdCo.appendChild(mk('span', 'badge-pill status-pill-warn', 'Duplicate'));
      }
      if (rec.isDemo) {
        tdCo.appendChild(mk('span', 'badge-pill', 'DEMO'));
      }
      tr.appendChild(tdCo);

      const tdWeb = mk('td');
      const hUrl = safeHref(rec.fields.officialWebsite);
      if (hUrl) {
        const a = mk('a', '', hUrl);
        a.href = hUrl;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.style.color = 'var(--accent)';
        tdWeb.appendChild(a);
      } else {
        tdWeb.textContent = rec.fields.officialWebsite || 'Not Found';
      }
      tr.appendChild(tdWeb);

      const tdEm = mk('td', '', rec.fields.businessEmail || 'Not Found');
      tdEm.style.fontFamily = 'ui-monospace, monospace';
      tr.appendChild(tdEm);

      const tdPh = mk('td', '', rec.fields.phoneNumber ? formatPhone(rec.fields.phoneNumber) : 'Not Found');
      tr.appendChild(tdPh);

      const contactText = rec.fields.contactPerson
        ? `${rec.fields.contactPerson}${rec.fields.jobTitle ? ` (${rec.fields.jobTitle})` : ''}`
        : 'Not Found';
      tr.appendChild(mk('td', '', contactText));

      const tdVer = mk('td');
      tdVer.appendChild(mk('span', `badge-pill ${verBadgeClass(rec.overallVerificationStatus)}`, rec.overallVerificationStatus));
      tr.appendChild(tdVer);

      const tdPct = mk('td', '', `${rec.completenessScore || 0}% (+${(rec.newlyDiscoveredFields || []).length} new)`);
      tdPct.style.fontVariantNumeric = 'tabular-nums';
      tr.appendChild(tdPct);

      const tdAct = mk('td');
      const inspBtn = mk('button', 'btn', inspectedRecordId === rec.id ? 'Hide' : 'Details');
      inspBtn.type = 'button';
      inspBtn.style.padding = '4px 9px';
      inspBtn.style.fontSize = '11px';
      inspBtn.addEventListener('click', () => {
        inspectedRecordId = inspectedRecordId === rec.id ? null : rec.id;
        renderDashboard();
      });
      tdAct.appendChild(inspBtn);
      tr.appendChild(tdAct);

      tbody.appendChild(tr);
    });

    tbl.append(thead, tbody);
    tableWrap.appendChild(tbl);
    dashSection.appendChild(tableWrap);

    if (totalPages > 1) {
      const pagRow = mk('div');
      pagRow.style.display = 'flex';
      pagRow.style.justifyContent = 'space-between';
      pagRow.style.alignItems = 'center';
      const pPrev = mk('button', 'btn', '← Previous');
      pPrev.disabled = currentPage <= 1;
      pPrev.addEventListener('click', () => { currentPage--; renderDashboard(); });
      const pLbl = mk('span', '', `Page ${currentPage} of ${totalPages} (${visible.length} matching records)`);
      pLbl.style.fontSize = '12px';
      const pNext = mk('button', 'btn', 'Next →');
      pNext.disabled = currentPage >= totalPages;
      pNext.addEventListener('click', () => { currentPage++; renderDashboard(); });
      pagRow.append(pPrev, pLbl, pNext);
      dashSection.appendChild(pagRow);
    }

    // Provenance Inspector Card
    if (inspectedRecordId) {
      const targetRec = records.find((r) => r.id === inspectedRecordId);
      if (targetRec) {
        const inspCard = mk('div', 'card');
        inspCard.style.display = 'flex';
        inspCard.style.flexDirection = 'column';
        inspCard.style.gap = '10px';

        const ih = mk('div');
        ih.style.display = 'flex';
        ih.style.justifyContent = 'space-between';
        ih.style.alignItems = 'center';
        ih.append(
          mk('h3', '', `Field-Level Provenance & Verification: ${targetRec.fields.companyName || targetRec.fields.officialWebsite || 'Lead'}`),
          (() => {
            const cb = mk('button', 'btn', 'Close Inspector');
            cb.type = 'button';
            cb.addEventListener('click', () => { inspectedRecordId = null; renderDashboard(); });
            return cb;
          })()
        );
        inspCard.appendChild(ih);

        if (targetRec.warnings?.length) {
          const wBox = mk('div', 'ext-status-banner', targetRec.warnings.join(' · '));
          wBox.style.color = '#d97706';
          inspCard.appendChild(wBox);
        }

        const pWrap = mk('div', 'table-wrap');
        pWrap.style.maxHeight = '320px';
        pWrap.style.overflow = 'auto';
        const ptbl = document.createElement('table');
        const pthead = document.createElement('thead');
        const phtr = document.createElement('tr');
        ['Field', 'Enriched Value', 'New?', 'Verification', 'Confidence', 'Source URL', 'Last Checked'].forEach((h) =>
          phtr.appendChild(mk('th', '', h))
        );
        pthead.appendChild(phtr);
        const ptbody = document.createElement('tbody');

        ENRICHMENT_FIELD_CATALOG.forEach((fc) => {
          const meta = targetRec.fieldMeta?.[fc.key] || {};
          const val = targetRec.fields?.[fc.key] || '';
          const isNew = (targetRec.newlyDiscoveredFields || []).includes(fc.key);
          const tr = document.createElement('tr');
          tr.appendChild(mk('td', '', fc.label));
          const tdVal = mk('td', '', val || 'Not Found');
          if (!val) tdVal.style.color = 'var(--text-muted)';
          tr.appendChild(tdVal);
          tr.appendChild(mk('td', '', isNew ? 'Discovered' : '—'));
          const tdSt = mk('td');
          tdSt.appendChild(mk('span', `badge-pill ${verBadgeClass(meta.verificationStatus)}`, meta.verificationStatus || 'Not Found'));
          tr.appendChild(tdSt);
          tr.appendChild(mk('td', '', meta.confidence || 'None'));
          const tdSrc = mk('td');
          const sHref = safeHref(meta.sourceUrl);
          if (sHref) {
            const a = mk('a', '', sHref);
            a.href = sHref;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            a.style.color = 'var(--accent)';
            tdSrc.appendChild(a);
          } else {
            tdSrc.textContent = meta.sourceUrl || '—';
          }
          tr.appendChild(tdSrc);
          tr.appendChild(mk('td', '', meta.lastChecked ? new Date(meta.lastChecked).toLocaleString() : '—'));
          ptbody.appendChild(tr);
        });

        ptbl.append(pthead, ptbody);
        pWrap.appendChild(ptbl);
        inspCard.appendChild(pWrap);
        dashSection.appendChild(inspCard);
      }
    }
  }
}
