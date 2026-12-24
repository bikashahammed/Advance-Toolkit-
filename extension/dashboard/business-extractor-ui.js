/**
 * Advance Toolkit - Business info UI (Extension Module)
 * Integrated Module for Bulk Search Pro / Advance Toolkit
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import {
  BIZ_FIELD_DEFS,
  parseBizBulkUrls,
  formatBizBulkCopyAllText,
  formatBizBulkEmailsCopyText,
  formatBizBulkSocialsCopyText,
  formatBizBulkCsvExport,
  formatBizBulkTxtExport,
  stripPlusPhone,
} from '../tools/business-extractor.js';
import { getStorageItem, setStorageItem } from '../data/storage.js';
import { mountDualModeSwitcher } from './ai-mode-ui.js';

const BIZ_SESSION_KEY = 'advance_toolkit_biz_extractor_session';
const BIZ_MAPS_KEY_STORAGE = 'advance_toolkit_gmaps_places_key';

function createSvgIcon(paths, size = 15) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  for (const d of paths) {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
  }
  return svg;
}

export async function mountBusinessInfoExtractorExtension({
  container,
  executeToolWithGuard,
  recordToolExecution,
  sendBgMessage,
  saveRecords,
  refreshData,
  copyTextToClipboard,
  downloadFile,
  showToast,
  getSettings,
  onClose,
}) {
  if (!container) return;
  container.innerHTML = '';

  const [savedSession, savedMapsKey] = await Promise.all([
    getStorageItem(BIZ_SESSION_KEY, { url: '', result: null, bulkResults: [], status: 'IDLE', error: '' }),
    getStorageItem(BIZ_MAPS_KEY_STORAGE, ''),
  ]);
  let currentResult = savedSession?.result || null;
  let bulkResults = Array.isArray(savedSession?.bulkResults)
    ? savedSession.bulkResults
    : currentResult
    ? [currentResult]
    : [];

  const shell = document.createElement('div');
  shell.className = 'biz-extractor-shell';

  // Header strip inside module
  const topHeader = document.createElement('div');
  topHeader.className = 'biz-header-bar';

  const titleWrap = document.createElement('div');
  titleWrap.style.cssText = 'display:flex;align-items:center;gap:14px;min-width:0;';
  const bizIcon = document.createElement('div');
  bizIcon.style.cssText = 'width:52px;height:52px;border-radius:16px;display:flex;align-items:center;justify-content:center;flex-shrink:0;border:1px solid rgba(255,255,255,0.28);background:linear-gradient(135deg,#4f46e5 0%,#06b6d4 52%,#ec4899 100%);box-shadow:0 10px 28px -4px rgba(99,102,241,0.62),inset 0 1px 1px rgba(255,255,255,0.45);';
  bizIcon.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01"/></svg>';
  const titleTextCol = document.createElement('div');
  titleTextCol.style.minWidth = '0';
  const titleEl = document.createElement('h2');
  titleEl.className = 'biz-module-title';
  titleEl.textContent = 'Business info';
  const descEl = document.createElement('p');
  descEl.className = 'biz-module-desc';
  descEl.textContent =
    'Extract Business Details, Contact Information, and Social Media Profiles from Website and Google Maps URLs.';
  titleTextCol.append(titleEl, descEl);
  titleWrap.append(bizIcon, titleTextCol);

  const progressWrap = document.createElement('div');
  progressWrap.className = 'ext-progress-wrap';
  progressWrap.style.display = 'none';
  const progressHead = document.createElement('div');
  progressHead.className = 'ext-progress-head';
  const progressLabelEl = document.createElement('span');
  progressLabelEl.textContent = 'Analyzing...';
  const progressPctEl = document.createElement('span');
  progressPctEl.className = 'ext-progress-pct';
  progressPctEl.textContent = '0%';
  progressHead.append(progressLabelEl, progressPctEl);
  const progressTrack = document.createElement('div');
  progressTrack.className = 'progress-track';
  const progressFill = document.createElement('div');
  progressFill.className = 'progress-fill';
  progressFill.style.width = '0%';
  progressTrack.appendChild(progressFill);
  progressWrap.append(progressHead, progressTrack);

  const updateBizProgress = (pct, label) => {
    const safePct = Math.max(0, Math.min(100, Math.round(pct)));
    progressWrap.style.display = 'flex';
    progressLabelEl.textContent = label || 'Extracting business details...';
    progressPctEl.textContent = `${safePct}%`;
    progressFill.style.width = `${safePct}%`;
  };

  const setStatusState = (stateText) => {
    if (stateText === 'COMPLETED') {
      updateBizProgress(100, 'Extraction completed');
    } else if (stateText === 'ANALYZING WEBSITE') {
      updateBizProgress(35, 'Analyzing target website & contacts...');
    } else if (stateText === 'READING BUSINESS INFORMATION') {
      updateBizProgress(55, 'Reading business profile & social links...');
    } else if (stateText && stateText !== 'IDLE' && stateText !== 'READY' && stateText !== 'ERROR') {
      updateBizProgress(72, stateText);
    } else if (stateText === 'IDLE' || stateText === 'ERROR') {
      progressWrap.style.display = 'none';
    }
  };

  const rightHeaderWrap = document.createElement('div');
  rightHeaderWrap.style.display = 'flex';
  rightHeaderWrap.style.alignItems = 'center';
  rightHeaderWrap.style.gap = '10px';

  topHeader.append(titleWrap, rightHeaderWrap);

  // Input Container (Single Main Container Design)
  const inputCard = document.createElement('div');
  inputCard.className = 'biz-main-card';

  const labelRow = document.createElement('div');
  labelRow.style.display = 'flex';
  labelRow.style.alignItems = 'center';
  labelRow.style.justifyContent = 'space-between';
  labelRow.style.gap = '10px';
  labelRow.style.flexWrap = 'wrap';

  const urlLabel = document.createElement('label');
  urlLabel.className = 'biz-input-label';
  urlLabel.htmlFor = 'bizExtractorUrlInput';
  urlLabel.textContent = 'Website or Google Maps Business URL(s) (Single or Bulk — one per line)';

  const topRightTools = document.createElement('div');
  topRightTools.style.display = 'flex';
  topRightTools.style.alignItems = 'center';
  topRightTools.style.gap = '8px';
  topRightTools.style.flexWrap = 'wrap';

  const detectedBadge = document.createElement('span');
  detectedBadge.className = 'biz-type-indicator';
  detectedBadge.textContent = 'Auto-detects Website & Google Maps URLs';

  const clearDataBtn = document.createElement('button');
  clearDataBtn.type = 'button';
  clearDataBtn.className = 'biz-clear-top-btn';
  const clearIcon = createSvgIcon(
    ['M3 6h18', 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6', 'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'],
    12
  );
  const clearText = document.createElement('span');
  clearText.textContent = 'Clear Data';
  clearDataBtn.append(clearIcon, clearText);

  topRightTools.append(detectedBadge, clearDataBtn);
  labelRow.append(urlLabel, topRightTools);

  // Input Row: Unified single/bulk URL textarea
  const inputRow = document.createElement('div');
  inputRow.className = 'biz-input-row';

  const urlInput = document.createElement('textarea');
  urlInput.id = 'bizExtractorUrlInput';
  urlInput.rows = 4;
  urlInput.className = 'biz-url-input textarea';
  urlInput.style.minHeight = '92px';
  urlInput.placeholder = 'Paste one or multiple company websites / Google Maps links (one per line):\nhttps://example.com\nhttps://stripe.com';
  urlInput.value = savedSession?.url || '';

  inputRow.append(urlInput);

  const updateTypeBadge = () => {
    const val = urlInput.value.trim();
    if (!val) {
      detectedBadge.textContent = 'Auto-detects Website & Google Maps URLs';
      detectedBadge.dataset.kind = 'idle';
      return;
    }
    const items = parseBizBulkUrls(val, 45);
    const validCount = items.filter((i) => i.valid).length;
    if (items.length > 1) {
      detectedBadge.textContent = `Bulk Mode: ${validCount}/${items.length} valid URL(s)`;
      detectedBadge.dataset.kind = validCount > 0 ? 'valid' : 'invalid';
    } else if (items[0]) {
      detectedBadge.textContent = items[0].valid ? items[0].label : 'Invalid URL Format';
      detectedBadge.dataset.kind = items[0].valid ? 'valid' : 'invalid';
    }
  };
  updateTypeBadge();

  // Full-width Primary Button (Manual Trigger Only)
  const extractBtn = document.createElement('button');
  extractBtn.type = 'button';
  extractBtn.className = 'biz-primary-btn';
  const btnIcon = createSvgIcon(['M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z', 'm21 21-4.35-4.35'], 16);
  const btnText = document.createElement('span');
  btnText.textContent = 'EXTRACT BUSINESS INFORMATION';
  extractBtn.append(btnIcon, btnText);

  // Error & Warning Banner Box
  const alertBox = document.createElement('div');
  alertBox.className = 'biz-alert-box';
  alertBox.style.display = 'none';

  // Copy & Export Action Toolbar
  const actionToolbar = document.createElement('div');
  actionToolbar.className = 'biz-actions-bar';
  actionToolbar.style.display = currentResult ? 'flex' : 'none';

  const copyAllInfoBtn = document.createElement('button');
  copyAllInfoBtn.type = 'button';
  copyAllInfoBtn.className = 'btn btn-indigo';
  copyAllInfoBtn.textContent = 'COPY ALL INFORMATION';

  const copyAllEmailsBtn = document.createElement('button');
  copyAllEmailsBtn.type = 'button';
  copyAllEmailsBtn.className = 'btn btn-teal';
  copyAllEmailsBtn.textContent = 'COPY ALL EMAILS';

  const copyAllSocialsBtn = document.createElement('button');
  copyAllSocialsBtn.type = 'button';
  copyAllSocialsBtn.className = 'btn btn-pink';
  copyAllSocialsBtn.textContent = 'COPY ALL SOCIAL LINKS';

  const exportCsvBtn = document.createElement('button');
  exportCsvBtn.type = 'button';
  exportCsvBtn.className = 'btn btn-cyan ext-extra-export-btn';
  exportCsvBtn.textContent = 'Export as CSV';

  const exportTxtBtn = document.createElement('button');
  exportTxtBtn.type = 'button';
  exportTxtBtn.className = 'btn btn-amber ext-extra-export-btn';
  exportTxtBtn.textContent = 'Export as TXT';

  const saveWsBtn = document.createElement('button');
  saveWsBtn.type = 'button';
  saveWsBtn.className = 'btn btn-success ext-extra-save-btn';
  saveWsBtn.textContent = 'Save to Workspace';

  actionToolbar.append(
    copyAllInfoBtn,
    copyAllEmailsBtn,
    copyAllSocialsBtn,
    exportCsvBtn,
    exportTxtBtn,
    saveWsBtn
  );

  // Results Vertical List
  const resultsList = document.createElement('div');
  resultsList.className = 'biz-results-list';

  const renderResults = (resData, errMsg = '', allList = null) => {
    resultsList.innerHTML = '';
    alertBox.innerHTML = '';
    const activeList = Array.isArray(allList)
      ? allList
      : bulkResults.length > 0
      ? bulkResults
      : resData
      ? [resData]
      : [];

    if (errMsg) {
      alertBox.style.display = 'block';
      alertBox.dataset.severity = 'error';
      alertBox.textContent = errMsg;
    } else if (activeList.length === 1 && resData && Array.isArray(resData.warnings) && resData.warnings.length > 0) {
      alertBox.style.display = 'block';
      alertBox.dataset.severity = 'warn';
      resData.warnings.forEach((w) => {
        const p = document.createElement('div');
        p.textContent = `• ${w}`;
        alertBox.appendChild(p);
      });
    } else {
      alertBox.style.display = 'none';
    }

    if (activeList.length === 0) {
      actionToolbar.style.display = 'none';
      return;
    }

    actionToolbar.style.display = 'flex';

    if (activeList.length > 1) {
      const meta = document.createElement('div');
      meta.className = 'biz-scan-meta';
      meta.textContent = `Bulk Results: ${activeList.length} business profile(s) extracted (11-column Excel layout)`;
      resultsList.appendChild(meta);

      const wrap = document.createElement('div');
      wrap.className = 'table-wrap';
      wrap.style.maxHeight = '360px';
      wrap.style.overflow = 'auto';

      const table = document.createElement('table');
      const thead = document.createElement('thead');
      const htr = document.createElement('tr');
      const numTh = document.createElement('th');
      numTh.textContent = '#';
      htr.appendChild(numTh);
      BIZ_FIELD_DEFS.forEach((def) => {
        const th = document.createElement('th');
        th.textContent = def.copyLabel;
        htr.appendChild(th);
      });
      thead.appendChild(htr);

      const tbody = document.createElement('tbody');
      activeList.forEach((item, idx) => {
        const tr = document.createElement('tr');
        const idxTd = document.createElement('td');
        idxTd.textContent = String(idx + 1);
        tr.appendChild(idxTd);
        const f = item?.fields || {};
        BIZ_FIELD_DEFS.forEach((def) => {
          const td = document.createElement('td');
          const entry = f[def.key];
          const val = entry?.found ? entry.value : 'Not Found';
          if (entry?.found && def.isUrl && /^https?:\/\//i.test(val)) {
            const a = document.createElement('a');
            a.href = val;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            a.textContent = val;
            a.style.color = 'var(--accent)';
            a.style.wordBreak = 'break-all';
            td.appendChild(a);
          } else {
            td.textContent = val;
            td.style.wordBreak = 'break-word';
          }
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
      table.append(thead, tbody);
      wrap.appendChild(table);
      resultsList.appendChild(wrap);
      return;
    }

    const single = activeList[0];
    if (!single || !single.fields) {
      actionToolbar.style.display = 'none';
      return;
    }
    resData = single;

    for (const def of BIZ_FIELD_DEFS) {
      const entry = resData.fields[def.key] || { value: 'Not Found', found: false, sourceLabel: '', sourceUrl: '', verified: false };
      const row = document.createElement('div');
      row.className = 'biz-result-row';

      const left = document.createElement('div');
      left.className = 'biz-result-main';

      const topLine = document.createElement('div');
      topLine.className = 'biz-result-top';

      const lbl = document.createElement('span');
      lbl.className = 'biz-field-label';
      lbl.textContent = def.label;

      const srcBadge = document.createElement('span');
      srcBadge.className = 'biz-source-tag';
      if (!entry.found) {
        srcBadge.textContent = 'Missing';
        srcBadge.dataset.status = 'missing';
      } else if (entry.verified) {
        srcBadge.textContent = `Source: ${entry.sourceLabel || 'Official Website'}`;
        srcBadge.dataset.status = 'verified';
      } else {
        srcBadge.textContent = 'Unverified';
        srcBadge.dataset.status = 'unverified';
      }

      topLine.append(lbl, srcBadge);

      if (entry.found && entry.sourceUrl && /^https?:\/\//i.test(entry.sourceUrl)) {
        const srcLink = document.createElement('a');
        srcLink.href = entry.sourceUrl;
        srcLink.target = '_blank';
        srcLink.rel = 'noopener noreferrer';
        srcLink.className = 'biz-source-link';
        srcLink.textContent = entry.sourceUrl;
        topLine.appendChild(srcLink);
      }

      const valDiv = document.createElement('div');
      valDiv.className = `biz-field-value ${entry.found ? 'is-found' : 'is-missing'}`;
      valDiv.textContent = entry.found ? entry.value : 'Not Found';

      left.append(topLine, valDiv);

      const controls = document.createElement('div');
      controls.className = 'biz-row-actions';

      if (entry.found) {
        const copyOneBtn = document.createElement('button');
        copyOneBtn.type = 'button';
        copyOneBtn.className = 'btn';
        copyOneBtn.style.padding = '5px 10px';
        copyOneBtn.style.fontSize = '11px';
        copyOneBtn.textContent = 'Copy';
        copyOneBtn.addEventListener('click', async () => {
          const shouldStripPlus = document.documentElement.dataset.stripPlusPhone !== 'false';
          const copyVal = def.key === 'phoneNumber' && shouldStripPlus ? stripPlusPhone(entry.value) : entry.value;
          await copyTextToClipboard(`${def.copyLabel}\t${copyVal}`);
          copyOneBtn.textContent = 'Copied!';
          showToast(`${def.label} copied (Excel 2-column format).`);
          setTimeout(() => {
            copyOneBtn.textContent = 'Copy';
          }, 1500);
        });
        controls.appendChild(copyOneBtn);

        if (def.isUrl && /^https?:\/\//i.test(entry.value)) {
          const openLink = document.createElement('a');
          openLink.href = entry.value;
          openLink.target = '_blank';
          openLink.rel = 'noopener noreferrer';
          openLink.className = 'btn btn-cyan';
          openLink.style.padding = '5px 10px';
          openLink.style.fontSize = '11px';
          openLink.style.textDecoration = 'none';
          openLink.textContent = 'Open Link';
          controls.appendChild(openLink);
        }
      }

      row.append(left, controls);
      resultsList.appendChild(row);
    }

    if (Array.isArray(resData.scannedPages) && resData.scannedPages.length > 0) {
      const scanMeta = document.createElement('div');
      scanMeta.className = 'biz-scan-meta';
      scanMeta.textContent = `Pages Verified (${resData.scannedPages.length}): ${resData.scannedPages.join(' · ')}`;
      resultsList.appendChild(scanMeta);
    }
  };

  // Wire Copy & Export Buttons (2-Column Single or 11-Column Horizontal Bulk)
  copyAllInfoBtn.addEventListener('click', async () => {
    const active = bulkResults.length ? bulkResults : currentResult ? [currentResult] : [];
    if (!active.length) return;
    await copyTextToClipboard(formatBizBulkCopyAllText(active));
    showToast(
      active.length > 1
        ? `Copied ${active.length} business rows (11-column Excel format).`
        : 'All extracted business information copied (Excel 2-column format).'
    );
  });

  copyAllEmailsBtn.addEventListener('click', async () => {
    const active = bulkResults.length ? bulkResults : currentResult ? [currentResult] : [];
    if (!active.length) return;
    const text = formatBizBulkEmailsCopyText(active);
    if (!text) return showToast('No public emails were found to copy.');
    await copyTextToClipboard(text);
    showToast('All emails copied for Excel.');
  });

  copyAllSocialsBtn.addEventListener('click', async () => {
    const active = bulkResults.length ? bulkResults : currentResult ? [currentResult] : [];
    if (!active.length) return;
    const text = formatBizBulkSocialsCopyText(active);
    if (!text) return showToast('No social links were found to copy.');
    await copyTextToClipboard(text);
    showToast('All social profile links copied for Excel.');
  });

  exportCsvBtn.addEventListener('click', () => {
    const active = bulkResults.length ? bulkResults : currentResult ? [currentResult] : [];
    if (!active.length) return;
    downloadFile('business-info-report.csv', formatBizBulkCsvExport(active), 'text/csv;charset=utf-8');
    showToast('Exported CSV report.');
  });

  exportTxtBtn.addEventListener('click', () => {
    const active = bulkResults.length ? bulkResults : currentResult ? [currentResult] : [];
    if (!active.length) return;
    downloadFile('business-info-report.txt', formatBizBulkTxtExport(active), 'text/plain;charset=utf-8');
    showToast('Exported TXT report.');
  });

  saveWsBtn.addEventListener('click', async () => {
    const active = bulkResults.length ? bulkResults : currentResult ? [currentResult] : [];
    if (!active.length) return;
    await saveRecords(
      active.map((res) => {
        const f = res.fields || {};
        return {
          title: f.companyName?.found ? f.companyName.value : (f.officialWebsite?.value || res.inputUrl),
          url: f.officialWebsite?.found ? f.officialWebsite.value : res.inputUrl,
          sourceUrl: res.inputUrl,
          category: 'Business Research',
          verificationStatus: f.officialWebsite?.verified ? 'verified' : 'unverified',
          toolId: 'business-info-extractor',
          details: res,
        };
      })
    );
    await refreshData();
    showToast(`Saved ${active.length} business record(s) to Data Workspace.`);
  });

  clearDataBtn.addEventListener('click', async () => {
    urlInput.value = '';
    updateTypeBadge();
    currentResult = null;
    bulkResults = [];
    setStatusState('IDLE');
    await setStorageItem(BIZ_SESSION_KEY, { url: '', result: null, bulkResults: [], status: 'IDLE', error: '' });
    renderResults(null, '', []);
    showToast('Cleared input and extracted data.');
  });

  // Listen to background worker live progress updates
  let isBulkRunning = false;
  const statusListener = (msg) => {
    if (!isBulkRunning && msg && msg.action === 'BIZ_EXTRACT_STATUS' && msg.status) {
      setStatusState(msg.status);
    }
  };
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener(statusListener);
  }

  let isExtracting = false;

  const runExtraction = async () => {
    const rawUrl = urlInput.value.trim();
    const candidates = parseBizBulkUrls(rawUrl, 45).filter((c) => c.valid);
    if (candidates.length === 0) {
      setStatusState('ERROR');
      renderResults(null, 'Please enter one or more valid public Company Website URLs or Google Maps Business URLs (one per line).', []);
      return;
    }
    if (isExtracting) return;
    isExtracting = true;
    isBulkRunning = candidates.length > 1;

    extractBtn.disabled = true;
    btnText.textContent = 'EXTRACTING...';
    updateBizProgress(
      candidates.length === 1 ? 18 : 8,
      candidates.length > 1
        ? `Extracting 1 of ${candidates.length}: ${candidates[0].normalizedUrl}`
        : candidates[0].type === 'website'
        ? 'Analyzing target website...'
        : 'Reading business listing...'
    );
    alertBox.style.display = 'none';

    let pctTimer = null;
    if (candidates.length === 1) {
      let fakePct = 22;
      pctTimer = setInterval(() => {
        fakePct = Math.min(92, fakePct + 9);
        updateBizProgress(fakePct, progressLabelEl.textContent);
      }, 550);
    }

    try {
      const collected = [];
      const failedUrls = [];

      await executeToolWithGuard('business-info-extractor', async () => {
        for (let i = 0; i < candidates.length; i++) {
          const item = candidates[i];
          if (candidates.length > 1) {
            updateBizProgress(
              Math.round((i / candidates.length) * 100),
              `Extracting ${i + 1} of ${candidates.length}: ${item.normalizedUrl}`
            );
          }
          try {
            const resp = await sendBgMessage({
              action: 'EXTRACT_BUSINESS_INFO',
              url: item.normalizedUrl,
              googleMapsApiKey: savedMapsKey || '',
              toolId: 'business-info-extractor',
            });
            if (resp && resp.data) {
              collected.push(resp.data);
              currentResult = collected[0];
              bulkResults = [...collected];
            }
          } catch (itemErr) {
            if (candidates.length === 1) throw itemErr;
            failedUrls.push(`${item.normalizedUrl} (${itemErr?.message || 'failed'})`);
          }
        }

        if (collected.length === 0) {
          throw new Error('Extraction failed for all provided URLs.');
        }

        currentResult = collected[0];
        bulkResults = collected;
        setStatusState('COMPLETED');
        const warnErr = failedUrls.length ? `Skipped ${failedUrls.length} URL(s): ${failedUrls.slice(0, 3).join('; ')}` : '';
        await setStorageItem(BIZ_SESSION_KEY, {
          url: rawUrl,
          result: currentResult,
          bulkResults,
          status: 'COMPLETED',
          error: warnErr,
        });
        renderResults(currentResult, warnErr, bulkResults);

        const s = typeof getSettings === 'function' ? getSettings() : null;
        if (s?.automation?.autoSaveResults || s?.general?.autoSaveResults) {
          await saveRecords(
            collected.map((res) => {
              const f = res.fields || {};
              return {
                title: f.companyName?.found ? f.companyName.value : (f.officialWebsite?.value || res.inputUrl),
                url: f.officialWebsite?.found ? f.officialWebsite.value : res.inputUrl,
                sourceUrl: res.inputUrl,
                category: 'Business Research',
                verificationStatus: f.officialWebsite?.verified ? 'verified' : 'unverified',
                toolId: 'business-info-extractor',
                details: res,
              };
            })
          );
        }
        await recordToolExecution(
          'business-info-extractor',
          collected.length === 1
            ? `Extracted business details for ${currentResult.fields?.companyName?.value || candidates[0].normalizedUrl}`
            : `Bulk extracted ${collected.length} of ${candidates.length} business profiles`
        );
        await refreshData();
        showToast(
          collected.length === 1
            ? 'Business info extraction completed.'
            : `Bulk extracted ${collected.length} business profile(s).`
        );
      });
    } catch (err) {
      setStatusState('ERROR');
      const errMsg = err && err.message ? err.message : 'Extraction failed.';
      await setStorageItem(BIZ_SESSION_KEY, {
        url: rawUrl,
        result: currentResult,
        bulkResults,
        status: 'ERROR',
        error: errMsg,
      });
      renderResults(currentResult, errMsg, bulkResults);
      showToast(errMsg);
    } finally {
      if (pctTimer) clearInterval(pctTimer);
      isExtracting = false;
      isBulkRunning = false;
      extractBtn.disabled = false;
      btnText.textContent = 'EXTRACT BUSINESS INFORMATION';
    }
  };

  urlInput.addEventListener('input', updateTypeBadge);

  // Manual Extraction Click Handler
  extractBtn.addEventListener('click', runExtraction);

  // Assemble Dual-Column Container (Basic Mode Default + Google AI Mode)
  inputCard.append(labelRow, inputRow, extractBtn, progressWrap, alertBox, actionToolbar, resultsList);

  const dualHost = document.createElement('div');
  await mountDualModeSwitcher({
    host: dualHost,
    toolId: 'business-info-extractor',
    basicContainer: inputCard,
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

  const copyrightLine = document.createElement('div');
  copyrightLine.className = 'biz-copyright-foot';
  copyrightLine.textContent = 'Business info · © 2026 Bikash Ahammed';

  shell.append(topHeader, dualHost, copyrightLine);
  container.appendChild(shell);

  if (bulkResults.length > 0 || currentResult) {
    renderResults(currentResult, savedSession?.error || '', bulkResults);
  }
}
