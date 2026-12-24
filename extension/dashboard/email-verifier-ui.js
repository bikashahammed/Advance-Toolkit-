/**
 * Advance Toolkit — Advanced Email Verification Tool UI (Chrome Extension)
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { toExcelTsv } from '../tools/core-processors.js';
import { getEffectiveBatchSize, getEffectiveConcurrency } from '../tools/registry.js';
import { buildCsvString, buildXlsxBytes } from '../tools/xlsx-exporter.js';
import {
  DEFAULT_DISPOSABLE_DOMAINS,
  parseBulkEmailInputs,
  getEmailVerifierDemoList,
} from '../tools/email-verifier.js';

function mk(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}

function statusPillClass(status) {
  switch (status) {
    case 'VALID':
      return 'status-pill-ok';
    case 'INVALID':
      return 'status-pill-err';
    case 'RISKY':
    case 'CATCH-ALL':
    case 'UNKNOWN':
      return 'status-pill-warn';
    default:
      return '';
  }
}

export async function mountEmailVerifierExtensionUI({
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
  const toolId = 'email-verification-tool';

  let bulkQueue = []; // string[]
  let results = []; // verified objects
  let selectedEmails = new Set();
  let backendUrl = localStorage.getItem('atk_optional_backend_url') || '';
  let customDisposables = (() => {
    try {
      const saved = JSON.parse(localStorage.getItem('atk_custom_disposables') || '[]');
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  })();

  let duplicateSkippedCount = 0;
  let isRunning = false;
  let isPaused = false;
  let stopRequested = false;
  let startedAt = 0;
  let currentPage = 1;
  const pageSize = 25;

  // Filters & sorting
  let filterCategory = 'ALL'; // ALL | VALID | INVALID | RISKY | CATCH-ALL | UNKNOWN | UNVERIFIABLE | DISPOSABLE | ROLE | FREE | COMPANY
  let filterSearch = '';
  let sortBy = 'order';
  let exportScope = 'FILTERED';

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
  const hTitle = mk('h2', '', 'Email Verification Tool');
  hTitle.style.fontSize = '17px';
  hTitle.style.fontWeight = '800';
  const hSub = mk('p', '', 'Verify syntax, domain DNS, MX mail servers, disposable/role/free providers & SMTP mailbox status without sending emails.');
  hSub.style.fontSize = '12px';
  hSub.style.color = 'var(--text-muted)';
  hLeft.append(hTitle, hSub);

  const hRight = mk('div');
  hRight.style.display = 'flex';
  hRight.style.gap = '8px';
  hRight.style.flexWrap = 'wrap';

  const demoBtn = mk('button', 'btn', 'Load Demo Emails');
  demoBtn.type = 'button';
  demoBtn.addEventListener('click', () => {
    renderInputSection(getEmailVerifierDemoList().join('\n'));
    showToast('Loaded sample test emails. Click Verify Email(s).');
  });

  hRight.append(demoBtn);
  headerCard.append(hLeft, hRight);

  // Input Card
  const inputCard = mk('div', 'card');
  inputCard.style.display = 'flex';
  inputCard.style.flexDirection = 'column';
  inputCard.style.gap = '12px';

  const inputTitle = mk('div', '', 'Email Address(es) — Single Email or Unlimited Bulk List');
  inputTitle.style.fontSize = '12.5px';
  inputTitle.style.fontWeight = '700';

  const inputBody = mk('div');

  // Optional SMTP/API Backend Config & Disposable Domain Editor
  const configDetails = document.createElement('details');
  const cfgSummary = document.createElement('summary');
  cfgSummary.textContent = `SMTP Backend & Disposable List Settings (${DEFAULT_DISPOSABLE_DOMAINS.length + customDisposables.length} disposable domains)`;
  cfgSummary.style.fontSize = '12px';
  cfgSummary.style.fontWeight = '600';
  cfgSummary.style.cursor = 'pointer';
  configDetails.appendChild(cfgSummary);

  const cfgBody = mk('div');
  cfgBody.style.display = 'flex';
  cfgBody.style.flexDirection = 'column';
  cfgBody.style.gap = '8px';
  cfgBody.style.marginTop = '10px';

  const srvNote = mk(
    'div',
    '',
    'Browser MV3 checks DNS & MX directly via DoH without sending packets on port 25. Point Optional Backend URL to your Advance Toolkit server (e.g. https://your-app.run.app) to run safe read-only SMTP handshakes or server-side provider APIs. Without SMTP, clean MX addresses report UNVERIFIABLE rather than guessing.'
  );
  srvNote.style.fontSize = '11px';
  srvNote.style.color = 'var(--text-muted)';

  const srvInp = mk('input', 'input');
  srvInp.type = 'url';
  srvInp.value = backendUrl;
  srvInp.placeholder = 'Optional Backend URL for SMTP / API verification (leave blank for DoH DNS/MX checks)';
  srvInp.addEventListener('change', () => {
    backendUrl = srvInp.value.trim();
    localStorage.setItem('atk_optional_backend_url', backendUrl);
    showToast(backendUrl ? 'Backend verifier URL saved.' : 'Cleared backend URL (using DoH DNS/MX checks).');
  });

  const dispRow = mk('div');
  dispRow.style.display = 'flex';
  dispRow.style.gap = '8px';
  const dispInp = mk('input', 'input');
  dispInp.type = 'text';
  dispInp.style.flex = '1';
  dispInp.placeholder = 'Add custom disposable domain(s), comma-separated (e.g. throwaway.org)...';
  const addDispBtn = mk('button', 'btn', 'Update Disposable List');
  addDispBtn.type = 'button';
  addDispBtn.addEventListener('click', () => {
    const added = dispInp.value
      .split(/[\s,;]+/)
      .map((d) => d.trim().toLowerCase().replace(/^@+/, ''))
      .filter((d) => /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(d));
    if (!added.length) return showToast('Enter one or more valid domains.');
    customDisposables = Array.from(new Set([...customDisposables, ...added]));
    localStorage.setItem('atk_custom_disposables', JSON.stringify(customDisposables));
    dispInp.value = '';
    cfgSummary.textContent = `SMTP Backend & Disposable List Settings (${DEFAULT_DISPOSABLE_DOMAINS.length + customDisposables.length} disposable domains)`;
    showToast(`Added ${added.length} custom disposable domain(s).`);
  });
  dispRow.append(dispInp, addDispBtn);
  cfgBody.append(srvNote, srvInp, dispRow);
  configDetails.appendChild(cfgBody);

  inputCard.append(inputTitle, inputBody, configDetails);

  const outputHost = mk('div');
  outputHost.style.display = 'flex';
  outputHost.style.flexDirection = 'column';
  outputHost.style.gap = '12px';

  root.append(headerCard, inputCard, outputHost);
  container.appendChild(root);

  function renderInputSection(prefillBulk = '') {
    inputBody.innerHTML = '';
    const wrap = mk('div');
    wrap.style.display = 'flex';
    wrap.style.flexDirection = 'column';
    wrap.style.gap = '8px';

    const topRow = mk('div');
    topRow.style.display = 'flex';
    topRow.style.gap = '8px';
    topRow.style.alignItems = 'center';
    topRow.style.flexWrap = 'wrap';

    const fileInp = document.createElement('input');
    fileInp.type = 'file';
    fileInp.accept = '.csv,.txt';

    const bulkTa = mk('textarea', 'textarea');
    bulkTa.rows = 5;
    bulkTa.value = prefillBulk;
    bulkTa.placeholder = 'Enter 1 email (e.g. contact@cloudflare.com) or paste bulk emails / CSV text (deduplicated automatically)...';

    fileInp.addEventListener('change', async () => {
      const f = fileInp.files?.[0];
      if (!f) return;
      bulkTa.value = await f.text();
    });

    const ctrlRow = mk('div');
    ctrlRow.style.display = 'flex';
    ctrlRow.style.gap = '8px';
    ctrlRow.style.flexWrap = 'wrap';

    const startBtn = mk('button', 'btn btn-primary', isRunning ? 'Verifying...' : 'Verify Email(s)');
    startBtn.type = 'button';
    startBtn.disabled = isRunning;
    startBtn.addEventListener('click', async () => {
      const parsed = parseBulkEmailInputs(bulkTa.value);
      if (!parsed.uniqueEmails.length) return showToast('Enter or upload at least one valid email.');
      duplicateSkippedCount = parsed.duplicateCount;
      bulkQueue = parsed.uniqueEmails;
      results = [];
      selectedEmails.clear();
      currentPage = 1;
      await runBulkVerification(bulkQueue);
    });

    const pauseBtn = mk('button', 'btn', isPaused ? 'Resume' : 'Pause');
    pauseBtn.type = 'button';
    pauseBtn.disabled = !isRunning;
    pauseBtn.addEventListener('click', () => {
      isPaused = !isPaused;
      renderInputSection(bulkTa.value);
      renderOutput();
    });

    const stopBtn = mk('button', 'btn btn-danger', 'Stop');
    stopBtn.type = 'button';
    stopBtn.disabled = !isRunning;
    stopBtn.addEventListener('click', () => {
      stopRequested = true;
      isPaused = false;
      renderInputSection(bulkTa.value);
    });

    const retryBtn = mk('button', 'btn', 'Retry Temp Failures');
    retryBtn.type = 'button';
    retryBtn.disabled = isRunning || !results.some((r) => r.retryable || r.finalStatus === 'UNKNOWN');
    retryBtn.addEventListener('click', async () => {
      const toRetry = results.filter((r) => r.retryable || r.finalStatus === 'UNKNOWN').map((r) => r.email);
      if (!toRetry.length) return showToast('No temporary failures to retry.');
      results = results.filter((r) => !r.retryable && r.finalStatus !== 'UNKNOWN');
      await runBulkVerification(toRetry);
    });

    const clrBtn = mk('button', 'btn', 'Clear Results');
    clrBtn.type = 'button';
    clrBtn.disabled = isRunning;
    clrBtn.addEventListener('click', () => {
      bulkTa.value = '';
      bulkQueue = [];
      results = [];
      duplicateSkippedCount = 0;
      selectedEmails.clear();
      renderOutput();
    });

    ctrlRow.append(startBtn, pauseBtn, stopBtn, retryBtn, clrBtn);
    topRow.append(fileInp);
    wrap.append(topRow, bulkTa, ctrlRow);
    inputBody.appendChild(wrap);
  }

  async function runBulkVerification(list) {
    if (isRunning || !list.length) return;
    try {
      await executeToolWithGuard(toolId, async () => {
        isRunning = true;
        isPaused = false;
        stopRequested = false;
        startedAt = Date.now();
        renderInputSection(bulkQueue.join('\n'));
        renderOutput();

        const s = typeof getSettings === 'function' ? getSettings() : null;
        const concurrency = getEffectiveConcurrency(s, toolId);
        const batchSize = getEffectiveBatchSize(s, toolId);
        const workList = list.slice(0, batchSize * 20);
        let idx = 0;

        async function worker() {
          while (idx < workList.length) {
            if (stopRequested) break;
            while (isPaused && !stopRequested) {
              await new Promise((r) => setTimeout(r, 250));
            }
            if (stopRequested) break;
            const em = workList[idx++];
            if (!em) break;
            try {
              const resp = await sendBgMessage({
                action: 'VERIFY_EMAIL_ADDRESS',
                toolId,
                email: em,
                backendUrl,
                customDisposableDomains: customDisposables,
              });
              results.push(resp.result);
            } catch (err) {
              results.push({
                email: em,
                domain: em.split('@')[1] || '',
                syntaxStatus: 'Checked',
                domainStatus: 'Error',
                mxStatus: 'Unknown',
                mailServer: '—',
                disposableStatus: 'No',
                roleBasedStatus: 'No',
                freeProviderStatus: 'No',
                catchAllStatus: 'Unknown',
                smtpStatus: 'Failed',
                finalStatus: 'UNKNOWN',
                retryable: true,
                reason: err?.message || 'Temporary verification error',
                verifiedAt: new Date().toISOString(),
              });
            }
            renderOutput();
            await new Promise((r) => setTimeout(r, 120));
          }
        }

        await Promise.all(Array.from({ length: Math.min(concurrency, workList.length) }, () => worker()));

        isRunning = false;
        isPaused = false;
        renderInputSection(bulkQueue.join('\n'));
        renderOutput();
        if ((s?.automation?.autoSaveResults || s?.general?.autoSaveResults) && results.length > 0 && saveRecords) {
          await saveRecords(
            results.slice(0, 100).map((r) => ({
              title: r.email,
              url: r.domain ? `https://${r.domain}` : '',
              sourceUrl: 'email-verification-tool',
              category: 'Data Management',
              verificationStatus: r.finalStatus || 'verified',
              toolId,
              details: r,
            }))
          );
        }
        await recordToolExecution(toolId, `Verified ${results.length} email(s)`);
        await refreshData();
        showToast(stopRequested ? 'Bulk email verification stopped.' : `Verified ${results.length} email(s).`);
      });
    } catch (err) {
      isRunning = false;
      renderInputSection(bulkQueue.join('\n'));
      renderOutput();
      showToast(err?.message || 'Bulk verification failed.');
    }
  }

  function renderOutput() {
    outputHost.innerHTML = '';

    if (results.length === 1 && !isRunning) {
      const r = results[0];
      const card = mk('div', 'card');
      card.style.display = 'flex';
      card.style.flexDirection = 'column';
      card.style.gap = '12px';

      const top = mk('div');
      top.style.display = 'flex';
      top.style.justifyContent = 'space-between';
      top.style.alignItems = 'center';
      top.style.flexWrap = 'wrap';
      top.style.gap = '8px';

      const emEl = mk('div', '', r.email);
      emEl.style.fontFamily = 'ui-monospace, monospace';
      emEl.style.fontSize = '15px';
      emEl.style.fontWeight = '700';

      const badge = mk('span', `badge-pill ${statusPillClass(r.finalStatus)}`, r.finalStatus);
      top.append(emEl, badge);

      const grid = mk('div');
      grid.style.display = 'grid';
      grid.style.gridTemplateColumns = 'repeat(auto-fit, minmax(210px, 1fr))';
      grid.style.gap = '8px';

      [
        ['Syntax Status', r.syntaxStatus],
        ['Domain Status', r.domainStatus],
        ['MX Record Status', r.mxStatus],
        ['Primary Mail Server', r.mailServer],
        ['Disposable Email', r.disposableStatus],
        ['Role-Based Address', r.roleBasedStatus],
        ['Free Email Provider', r.freeProviderStatus],
        ['Catch-All Status', r.catchAllStatus],
        ['SMTP / API Check', r.smtpStatus],
        ['Timestamp', new Date(r.verifiedAt).toLocaleString()],
      ].forEach(([lbl, val]) => {
        const cell = mk('div', 'ext-result-card');
        cell.style.padding = '8px 10px';
        const l = mk('div', '', lbl);
        l.style.fontSize = '11px';
        l.style.color = 'var(--text-muted)';
        const v = mk('div', '', String(val || '—'));
        v.style.fontSize = '12.5px';
        v.style.fontWeight = '600';
        cell.append(l, v);
        grid.appendChild(cell);
      });

      const reasonBanner = mk('div', 'ext-status-banner', `Explanation: ${r.reason}`);
      card.append(top, grid, reasonBanner);
      outputHost.appendChild(card);
    }

    if (!results.length && !isRunning) return;

    // Bulk Summary Dashboard
    const counts = {
      VALID: results.filter((r) => r.finalStatus === 'VALID').length,
      INVALID: results.filter((r) => r.finalStatus === 'INVALID').length,
      RISKY: results.filter((r) => r.finalStatus === 'RISKY').length,
      'CATCH-ALL': results.filter((r) => r.finalStatus === 'CATCH-ALL').length,
      UNKNOWN: results.filter((r) => r.finalStatus === 'UNKNOWN').length,
      UNVERIFIABLE: results.filter((r) => r.finalStatus === 'UNVERIFIABLE').length,
    };

    const total = bulkQueue.length || results.length;
    const remaining = Math.max(0, total - results.length);
    const pct = total ? Math.round((results.length / total) * 100) : 0;
    const elapsedSec = Math.max(0.5, (Date.now() - startedAt) / 1000);
    const speed = isRunning && results.length ? (results.length / elapsedSec).toFixed(1) : '—';

    const progCard = mk('div', 'card');
    progCard.style.display = 'flex';
    progCard.style.flexDirection = 'column';
    progCard.style.gap = '6px';
    const progLbl = mk(
      'div',
      '',
      `Verified ${results.length}/${total} (${pct}%) · Remaining: ${remaining} · Duplicates Removed: ${duplicateSkippedCount} · Speed: ${speed} emails/sec`
    );
    progLbl.style.fontSize = '12px';
    progLbl.style.fontVariantNumeric = 'tabular-nums';
    const track = mk('div', 'insight-bar-track');
    const fill = mk('div', 'insight-bar-fill');
    fill.style.width = `${pct}%`;
    track.appendChild(fill);
    progCard.append(progLbl, track);
    outputHost.appendChild(progCard);

    const kpiGrid = mk('div', 'summary-strip');
    [
      ['Total Checked', results.length, '#4f46e5'],
      ['VALID', counts.VALID, '#059669'],
      ['INVALID', counts.INVALID, '#dc2626'],
      ['RISKY', counts.RISKY, '#d97706'],
      ['CATCH-ALL', counts['CATCH-ALL'], '#0891b2'],
      ['UNKNOWN', counts.UNKNOWN, '#64748b'],
      ['UNVERIFIABLE', counts.UNVERIFIABLE, '#7c3aed'],
    ].forEach(([l, v, c]) => {
      const ch = mk('div', 'summary-chip');
      ch.style.borderTop = `3px solid ${c}`;
      ch.append(mk('div', 'summary-chip-label', l), mk('div', 'summary-chip-val', String(v)));
      kpiGrid.appendChild(ch);
    });
    outputHost.appendChild(kpiGrid);

    const filtered = results.filter((r) => {
      if (filterCategory === 'DISPOSABLE' && !r.disposableStatus.startsWith('Yes')) return false;
      else if (filterCategory === 'ROLE' && !r.roleBasedStatus.startsWith('Yes')) return false;
      else if (filterCategory === 'FREE' && !r.freeProviderStatus.startsWith('Yes')) return false;
      else if (filterCategory === 'COMPANY' && r.freeProviderStatus.startsWith('Yes')) return false;
      else if (['VALID', 'INVALID', 'RISKY', 'CATCH-ALL', 'UNKNOWN', 'UNVERIFIABLE'].includes(filterCategory) && r.finalStatus !== filterCategory) {
        return false;
      }
      if (filterSearch.trim()) {
        const q = filterSearch.trim().toLowerCase();
        if (!`${r.email} ${r.domain} ${r.mailServer} ${r.reason} ${r.finalStatus}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });

    const sorted = [...filtered];
    if (sortBy === 'email') sorted.sort((a, b) => a.email.localeCompare(b.email));
    else if (sortBy === 'domain') sorted.sort((a, b) => a.domain.localeCompare(b.domain));
    else if (sortBy === 'status') sorted.sort((a, b) => a.finalStatus.localeCompare(b.finalStatus));

    // Filter Bar + Clickable Status Pills
    const fBar = mk('div', 'card ext-extra-filter-bar');
    fBar.style.display = 'flex';
    fBar.style.flexDirection = 'column';
    fBar.style.gap = '8px';

    const fPillsRow = mk('div', 'filter-pills-bar');
    [
      ['ALL', `All (${results.length})`, 'active-indigo'],
      ['VALID', `VALID (${counts.VALID})`, 'active-emerald'],
      ['INVALID', `INVALID (${counts.INVALID})`, 'active-rose'],
      ['RISKY', `RISKY (${counts.RISKY})`, 'active-amber'],
      ['CATCH-ALL', `CATCH-ALL (${counts['CATCH-ALL']})`, 'active-cyan'],
      ['UNKNOWN', `UNKNOWN (${counts.UNKNOWN})`, 'active-teal'],
      ['UNVERIFIABLE', `UNVERIFIABLE (${counts.UNVERIFIABLE})`, 'active-indigo'],
      ['DISPOSABLE', 'Disposable', 'active-rose'],
      ['ROLE', 'Role-Based', 'active-amber'],
      ['FREE', 'Free Providers', 'active-cyan'],
      ['COMPANY', 'Company Domains', 'active-teal'],
    ].forEach(([val, lbl, activeCls]) => {
      const pb = mk('button', filterCategory === val ? `filter-pill ${activeCls}` : 'filter-pill', lbl);
      pb.type = 'button';
      pb.addEventListener('click', () => {
        filterCategory = val;
        currentPage = 1;
        renderOutput();
      });
      fPillsRow.appendChild(pb);
    });

    const copyFilteredEmailsBtn = mk('button', 'btn btn-teal', `Copy Filtered Emails (${filtered.length})`);
    copyFilteredEmailsBtn.type = 'button';
    copyFilteredEmailsBtn.addEventListener('click', async () => {
      const list = filtered.map((r) => r.email).filter(Boolean);
      if (!list.length) return showToast('No filtered emails to copy.');
      await copyTextToClipboard(list.join('\n'));
      showToast(`Copied ${list.length} filtered email(s).`);
    });
    fPillsRow.appendChild(copyFilteredEmailsBtn);

    const fInputsRow = mk('div', '');
    fInputsRow.style.display = 'flex';
    fInputsRow.style.gap = '8px';
    fInputsRow.style.flexWrap = 'wrap';

    const fInp = mk('input', 'input');
    fInp.type = 'search';
    fInp.style.flex = '1';
    fInp.style.minWidth = '180px';
    fInp.value = filterSearch;
    fInp.placeholder = 'Filter emails, domains, MX hosts, or reasons...';
    fInp.addEventListener('input', () => {
      filterSearch = fInp.value;
      currentPage = 1;
      renderOutput();
    });

    const fCat = mk('select', 'select');
    fCat.style.display = 'none';
    [
      ['ALL', `All Results (${results.length})`],
      ['VALID', `Valid (${counts.VALID})`],
      ['INVALID', `Invalid (${counts.INVALID})`],
      ['RISKY', `Risky (${counts.RISKY})`],
      ['CATCH-ALL', `Catch-All (${counts['CATCH-ALL']})`],
      ['UNKNOWN', `Unknown (${counts.UNKNOWN})`],
      ['UNVERIFIABLE', `Unverifiable (${counts.UNVERIFIABLE})`],
      ['DISPOSABLE', 'Disposable Domains'],
      ['ROLE', 'Role-Based Addresses'],
      ['FREE', 'Free Email Providers'],
      ['COMPANY', 'Company Domain Emails'],
    ].forEach(([v, l]) => {
      const o = document.createElement('option');
      o.value = v;
      o.textContent = l;
      if (v === filterCategory) o.selected = true;
      fCat.appendChild(o);
    });
    fCat.addEventListener('change', () => {
      filterCategory = fCat.value;
      currentPage = 1;
      renderOutput();
    });

    const fSort = mk('select', 'select');
    fSort.style.width = '150px';
    [
      ['order', 'Sort: Default'],
      ['email', 'Sort: Email A-Z'],
      ['domain', 'Sort: Domain A-Z'],
      ['status', 'Sort: Status'],
    ].forEach(([v, l]) => {
      const o = document.createElement('option');
      o.value = v;
      o.textContent = l;
      if (v === sortBy) o.selected = true;
      fSort.appendChild(o);
    });
    fSort.addEventListener('change', () => {
      sortBy = fSort.value;
      renderOutput();
    });

    const fResetBtn = mk('button', 'btn', 'Clear Filter');
    fResetBtn.type = 'button';
    fResetBtn.addEventListener('click', () => {
      filterCategory = 'ALL';
      filterSearch = '';
      currentPage = 1;
      renderOutput();
    });

    fInputsRow.append(fInp, fCat, fSort, fResetBtn);
    fBar.append(fPillsRow, fInputsRow);
    outputHost.appendChild(fBar);

    // Export & Copy Card
    const expCard = mk('div', 'card');
    expCard.style.display = 'flex';
    expCard.style.gap = '6px';
    expCard.style.flexWrap = 'wrap';
    expCard.style.alignItems = 'center';

    const scopeSel = mk('select', 'select');
    scopeSel.style.width = '175px';
    [
      ['FILTERED', 'Export: Filtered Rows'],
      ['VALID', 'Export: VALID Only'],
      ['INVALID', 'Export: INVALID Only'],
      ['RISKY', 'Export: RISKY Only'],
      ['CATCH-ALL', 'Export: CATCH-ALL Only'],
      ['UNKNOWN', 'Export: UNKNOWN/UNVERIF'],
      ['SELECTED', `Export: Selected (${selectedEmails.size})`],
    ].forEach(([v, l]) => {
      const o = document.createElement('option');
      o.value = v;
      o.textContent = l;
      if (v === exportScope) o.selected = true;
      scopeSel.appendChild(o);
    });
    scopeSel.addEventListener('change', () => {
      exportScope = scopeSel.value;
    });

    const getExportRows = () => {
      if (exportScope === 'FILTERED') return sorted;
      if (exportScope === 'SELECTED') return sorted.filter((r) => selectedEmails.has(r.email));
      if (exportScope === 'UNKNOWN') return results.filter((r) => r.finalStatus === 'UNKNOWN' || r.finalStatus === 'UNVERIFIABLE');
      return results.filter((r) => r.finalStatus === exportScope);
    };

    const headers = ['Email', 'Final Status', 'Syntax', 'Domain', 'MX Record', 'Mail Server', 'Disposable', 'Role-Based', 'Free Provider', 'Catch-All', 'SMTP Check', 'Reason', 'Timestamp'];
    const mapRow = (r) => [r.email, r.finalStatus, r.syntaxStatus, r.domainStatus, r.mxStatus, r.mailServer, r.disposableStatus, r.roleBasedStatus, r.freeProviderStatus, r.catchAllStatus, r.smtpStatus, r.reason, r.verifiedAt];

    const copyStatusBtn = (lbl, targetSt) => {
      const b = mk('button', 'btn', lbl);
      b.type = 'button';
      b.addEventListener('click', async () => {
        const list = (targetSt === 'SELECTED'
          ? sorted.filter((r) => selectedEmails.has(r.email))
          : results.filter((r) => r.finalStatus === targetSt)
        ).map((r) => r.email);
        if (!list.length) return showToast(`No ${targetSt.toLowerCase()} emails to copy.`);
        await copyTextToClipboard(list.join('\n'));
        showToast(`Copied ${list.length} email(s).`);
      });
      return b;
    };

    const bExcel = mk('button', 'btn btn-teal ext-extra-excel-btn', 'Copy for Excel');
    bExcel.type = 'button';
    bExcel.addEventListener('click', async () => {
      const list = getExportRows();
      await copyTextToClipboard(toExcelTsv(headers, list.map(mapRow)));
      showToast(`Copied ${list.length} row(s) for Excel.`);
    });

    const bCsv = mk('button', 'btn ext-extra-export-btn', 'CSV');
    bCsv.type = 'button';
    bCsv.addEventListener('click', () => {
      const list = getExportRows();
      downloadFile('verified-emails.csv', buildCsvString(headers, list.map(mapRow)), 'text/csv');
    });

    const bXlsx = mk('button', 'btn ext-extra-export-btn', 'Excel (.xlsx)');
    bXlsx.type = 'button';
    bXlsx.addEventListener('click', () => {
      const list = getExportRows();
      const bytes = buildXlsxBytes('Email Verification', headers, list.map(mapRow));
      downloadBinaryFile('verified-emails.xlsx', bytes, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    });

    const bJson = mk('button', 'btn ext-extra-export-btn', 'JSON');
    bJson.type = 'button';
    bJson.addEventListener('click', () => {
      downloadFile('verified-emails.json', JSON.stringify(getExportRows(), null, 2), 'application/json');
    });

    const bTxt = mk('button', 'btn ext-extra-export-btn', 'TXT');
    bTxt.type = 'button';
    bTxt.addEventListener('click', () => {
      downloadFile('verified-emails.txt', getExportRows().map((r) => r.email).join('\n'), 'text/plain');
    });

    const bSave = mk('button', 'btn btn-success ext-extra-save-btn', 'Save to Workspace');
    bSave.type = 'button';
    bSave.addEventListener('click', async () => {
      const list = getExportRows();
      if (!list.length) return;
      await saveRecords(
        list.map((r) => ({
          title: `${r.email} (${r.finalStatus})`,
          url: r.domain ? `https://${r.domain}` : '',
          sourceUrl: 'email-verification-tool',
          category: 'Data Management',
          verificationStatus: r.finalStatus.toLowerCase(),
          toolId,
          details: r,
        }))
      );
      await refreshData();
      showToast(`Saved ${list.length} verified email record(s) to Data Workspace.`);
    });

    expCard.append(
      scopeSel,
      copyStatusBtn('Copy Valid', 'VALID'),
      copyStatusBtn('Copy Invalid', 'INVALID'),
      copyStatusBtn('Copy Risky', 'RISKY'),
      copyStatusBtn('Copy Catch-All', 'CATCH-ALL'),
      copyStatusBtn('Copy Unknown', 'UNKNOWN'),
      copyStatusBtn(`Copy Selected (${selectedEmails.size})`, 'SELECTED'),
      bExcel,
      bCsv,
      bXlsx,
      bJson,
      bTxt,
      bSave
    );
    outputHost.appendChild(expCard);

    // Table
    const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
    if (currentPage > totalPages) currentPage = totalPages;
    const pageItems = sorted.slice((currentPage - 1) * pageSize, currentPage * pageSize);

    const tWrap = mk('div', 'table-wrap');
    tWrap.style.maxHeight = '420px';
    tWrap.style.overflow = 'auto';
    const tbl = document.createElement('table');
    const thead = document.createElement('thead');
    const htr = document.createElement('tr');
    const thCb = document.createElement('th');
    const cbAll = document.createElement('input');
    cbAll.type = 'checkbox';
    cbAll.checked = pageItems.length > 0 && pageItems.every((r) => selectedEmails.has(r.email));
    cbAll.addEventListener('change', () => {
      pageItems.forEach((r) => {
        if (cbAll.checked) selectedEmails.add(r.email);
        else selectedEmails.delete(r.email);
      });
      renderOutput();
    });
    thCb.appendChild(cbAll);
    htr.appendChild(thCb);
    ['Email Address', 'Status', 'Syntax', 'Domain & MX', 'Mail Server', 'Flags (Disp / Role / Free)', 'Catch-All / SMTP', 'Reason'].forEach((h) =>
      htr.appendChild(mk('th', '', h))
    );
    thead.appendChild(htr);

    const tbody = document.createElement('tbody');
    pageItems.forEach((r) => {
      const tr = document.createElement('tr');
      const tdCb = document.createElement('td');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = selectedEmails.has(r.email);
      cb.addEventListener('change', () => {
        if (cb.checked) selectedEmails.add(r.email);
        else selectedEmails.delete(r.email);
        renderOutput();
      });
      tdCb.appendChild(cb);
      tr.appendChild(tdCb);

      const tdEm = mk('td', '', r.email);
      tdEm.style.fontFamily = 'ui-monospace, monospace';
      tdEm.style.fontWeight = '700';
      tr.appendChild(tdEm);

      const tdSt = mk('td');
      tdSt.appendChild(mk('span', `badge-pill ${statusPillClass(r.finalStatus)}`, r.finalStatus));
      tr.appendChild(tdSt);

      tr.appendChild(mk('td', '', r.syntaxStatus));
      tr.appendChild(mk('td', '', `${r.domainStatus} · ${r.mxStatus}`));
      tr.appendChild(mk('td', '', r.mailServer || '—'));
      tr.appendChild(mk('td', '', `D:${r.disposableStatus} · R:${r.roleBasedStatus} · F:${r.freeProviderStatus}`));
      tr.appendChild(mk('td', '', `${r.catchAllStatus} · ${r.smtpStatus}`));
      tr.appendChild(mk('td', '', r.reason || '—'));
      tbody.appendChild(tr);
    });

    tbl.append(thead, tbody);
    tWrap.appendChild(tbl);
    outputHost.appendChild(tWrap);

    if (totalPages > 1) {
      const pag = mk('div');
      pag.style.display = 'flex';
      pag.style.justifyContent = 'space-between';
      pag.style.alignItems = 'center';
      const p1 = mk('button', 'btn', '← Previous');
      p1.disabled = currentPage <= 1;
      p1.addEventListener('click', () => { currentPage--; renderOutput(); });
      const pLbl = mk('span', '', `Page ${currentPage} of ${totalPages}`);
      pLbl.style.fontSize = '12px';
      const p2 = mk('button', 'btn', 'Next →');
      p2.disabled = currentPage >= totalPages;
      p2.addEventListener('click', () => { currentPage++; renderOutput(); });
      pag.append(p1, pLbl, p2);
      outputHost.appendChild(pag);
    }
  }

  renderInputSection();
}
