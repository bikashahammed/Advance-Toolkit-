/**
 * Bulk Search (Chrome Extension Full-Page Module)
 * Single-to-Bulk URL Opener & Google Search Runner (5s interval) + Copy All Tab
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { createToolSvgElement } from './tool-icons.js';

function mk(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}

function classifyBulkSearchLine(rawLine) {
  const trimmed = String(rawLine || '').trim();
  if (!trimmed) return null;

  // Explicit protocol
  if (/^https?:\/\/\S+$/i.test(trimmed)) {
    return {
      raw: trimmed,
      mode: 'URL Open',
      targetUrl: trimmed,
    };
  }

  // Starts with www.
  if (/^www\.[^\s]+\.[a-z]{2,}(\/\S*)?$/i.test(trimmed)) {
    return {
      raw: trimmed,
      mode: 'URL Open',
      targetUrl: `https://${trimmed}`,
    };
  }

  // Domain without scheme (no whitespace, valid TLD)
  if (!/\s/.test(trimmed) && /^[a-z0-9-]+(\.[a-z0-9-]+)+\.[a-z]{2,}(:\d+)?(\/\S*)?$/i.test(trimmed)) {
    return {
      raw: trimmed,
      mode: 'URL Open',
      targetUrl: `https://${trimmed}`,
    };
  }

  // Fallback: single domain.tld (like example.com)
  if (!/\s/.test(trimmed) && /^[a-z0-9-]+\.[a-z]{2,10}(\/\S*)?$/i.test(trimmed)) {
    return {
      raw: trimmed,
      mode: 'URL Open',
      targetUrl: `https://${trimmed}`,
    };
  }

  return {
    raw: trimmed,
    mode: 'Google Search',
    targetUrl: `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`,
  };
}

function parseBulkSearchLines(rawText) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return lines.map((line, index) => {
    const classified = classifyBulkSearchLine(line);
    return {
      index: index + 1,
      ...classified,
      status: 'Queued',
      tabId: null,
      error: '',
    };
  });
}

export async function mountBulkSearchExtensionUI({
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
}) {
  if (!container) return;
  container.innerHTML = '';

  const toolId = 'bulk-search';
  let queueItems = [];
  let isRunning = false;
  let isPaused = false;
  let stopRequested = false;
  let reusedTabId = null;

  const shell = mk('div', 'bulk-search-shell');
  shell.style.display = 'flex';
  shell.style.flexDirection = 'column';
  shell.style.gap = '16px';

  // Header Card
  const headerCard = mk('div', 'card');
  headerCard.style.display = 'flex';
  headerCard.style.flexWrap = 'wrap';
  headerCard.style.alignItems = 'center';
  headerCard.style.justifyContent = 'space-between';
  headerCard.style.gap = '12px';

  const hdrLeft = mk('div', '');
  hdrLeft.style.display = 'flex';
  hdrLeft.style.alignItems = 'center';
  hdrLeft.style.gap = '12px';

  const badge = mk('div', 'tool-icon-badge');
  badge.style.background = 'linear-gradient(135deg, #2563eb, #7c3aed)';
  badge.appendChild(createToolSvgElement(toolId, 18));

  const titleWrap = mk('div', '');
  const titleEl = mk('h2', '', 'Bulk Search');
  titleEl.style.fontSize = '18px';
  titleEl.style.fontWeight = '800';
  const subEl = mk(
    'p',
    '',
    'Paste 1 or unlimited URLs and search keywords. URLs open directly, keywords search Google every 5 seconds, and Copy All Tab copies every open tab link.'
  );
  subEl.style.fontSize = '12px';
  subEl.style.color = 'var(--text-secondary)';
  titleWrap.append(titleEl, subEl);
  hdrLeft.append(badge, titleWrap);

  const countStats = mk('div', 'bulk-search-summary-pill', '0 lines queued · 5s interval');
  countStats.style.fontSize = '12px';
  countStats.style.fontWeight = '600';
  countStats.style.color = 'var(--text-muted)';
  headerCard.append(hdrLeft, countStats);

  // Main Input & Exact Ordered Control Card
  const inputCard = mk('div', 'card');
  inputCard.style.display = 'flex';
  inputCard.style.flexDirection = 'column';
  inputCard.style.gap = '12px';

  // Top Bar ABOVE Box: Data Clear button + quick info
  const topInputBar = mk('div', '');
  topInputBar.style.display = 'flex';
  topInputBar.style.alignItems = 'center';
  topInputBar.style.justifyContent = 'space-between';
  topInputBar.style.flexWrap = 'wrap';
  topInputBar.style.gap = '10px';

  const clearBtn = mk('button', 'btn btn-danger', 'Data Clear');
  clearBtn.type = 'button';

  const inputLabel = mk(
    'span',
    '',
    'Single or Bulk URLs / Search Keywords (1 per line — URL opens directly, text searches Google)'
  );
  inputLabel.style.fontSize = '12px';
  inputLabel.style.fontWeight = '600';
  inputLabel.style.color = 'var(--text-secondary)';

  topInputBar.append(clearBtn, inputLabel);

  // Unified Single or Bulk Textarea
  const textarea = mk('textarea', 'textarea');
  textarea.rows = 8;
  textarea.placeholder = [
    'https://www.linkedin.com/in/bikash-ahammed-b351b7443',
    'https://openai.com',
    'best b2b lead generation agency new york',
    'SaaS founder email lookup',
  ].join('\n');
  textarea.style.fontFamily = 'ui-monospace, SFMono-Regular, Menlo, monospace';
  textarea.style.fontSize = '12.5px';

  // Exact Ordered Stack Directly Below Box:
  // 1) Search / Open (with Pause/Resume/Stop alongside)
  // 2) Copy All Tab (colorful gradient button directly below Search / Open)
  // 3) Checkbox directly below Copy All Tab
  const actionStack = mk('div', 'bulk-search-action-stack');

  const searchBtnRow = mk('div', '');
  searchBtnRow.style.display = 'flex';
  searchBtnRow.style.alignItems = 'center';
  searchBtnRow.style.flexWrap = 'wrap';
  searchBtnRow.style.gap = '10px';

  const searchOpenBtn = mk('button', 'btn btn-primary', 'Search / Open');
  searchOpenBtn.type = 'button';
  searchOpenBtn.style.minWidth = '180px';
  searchOpenBtn.style.fontWeight = '700';

  const pauseBtn = mk('button', 'btn', 'Pause');
  pauseBtn.type = 'button';
  pauseBtn.disabled = true;

  const stopBtn = mk('button', 'btn btn-danger', 'Stop');
  stopBtn.type = 'button';
  stopBtn.disabled = true;

  searchBtnRow.append(searchOpenBtn, pauseBtn, stopBtn);

  const copyAllTabBtn = mk('button', 'btn btn-copy-all-tab', 'Copy All Tab');
  copyAllTabBtn.type = 'button';
  copyAllTabBtn.style.alignSelf = 'flex-start';

  const sameTabWrap = mk('label', 'bulk-search-checkbox-row');
  const sameTabCheckbox = document.createElement('input');
  sameTabCheckbox.type = 'checkbox';
  sameTabCheckbox.checked = false;
  const sameTabText = mk(
    'span',
    '',
    'Open / search all lines repeatedly in the same tab (unchecked = separate new tabs)'
  );
  sameTabWrap.append(sameTabCheckbox, sameTabText);

  actionStack.append(searchBtnRow, copyAllTabBtn, sameTabWrap);

  const progressWrap = mk('div', 'ext-progress-wrap');
  progressWrap.style.display = 'none';
  const progressHead = mk('div', 'ext-progress-head');
  const progressLbl = mk('span', '', 'Processing queue...');
  const progressPct = mk('span', 'ext-progress-pct', '0%');
  progressHead.append(progressLbl, progressPct);
  const progressTrack = mk('div', 'progress-track');
  const progressFill = mk('div', 'progress-fill');
  progressFill.style.width = '0%';
  progressTrack.appendChild(progressFill);
  progressWrap.append(progressHead, progressTrack);

  const statusBanner = mk('div', 'ext-status-banner', 'Paste URLs or search queries and click Search / Open.');

  inputCard.append(topInputBar, textarea, actionStack, progressWrap, statusBanner);

  // Results & Queue Card
  const resultsCard = mk('div', 'card');
  resultsCard.style.display = 'none';
  resultsCard.style.flexDirection = 'column';
  resultsCard.style.gap = '12px';

  const resultsHeader = mk('div', '');
  resultsHeader.style.display = 'flex';
  resultsHeader.style.alignItems = 'center';
  resultsHeader.style.justifyContent = 'space-between';
  resultsHeader.style.flexWrap = 'wrap';
  resultsHeader.style.gap = '10px';

  const resultsTitle = mk('h3', '', 'Queue & Processed Links');
  resultsTitle.style.fontSize = '14px';
  resultsTitle.style.fontWeight = '700';

  const resultsTools = mk('div', '');
  resultsTools.style.display = 'flex';
  resultsTools.style.gap = '8px';
  resultsTools.style.flexWrap = 'wrap';

  const copyTargetsBtn = mk('button', 'btn btn-indigo', 'Copy Target URLs');
  copyTargetsBtn.type = 'button';
  const exportCsvBtn = mk('button', 'btn ext-extra-export-btn', 'Export CSV');
  exportCsvBtn.type = 'button';
  const saveWsBtn = mk('button', 'btn ext-extra-save-btn', 'Save to Workspace');
  saveWsBtn.type = 'button';

  resultsTools.append(copyTargetsBtn, exportCsvBtn, saveWsBtn);
  resultsHeader.append(resultsTitle, resultsTools);

  const tableWrap = mk('div', 'table-wrap');
  tableWrap.style.maxHeight = '380px';
  tableWrap.style.overflow = 'auto';
  const table = document.createElement('table');
  const thead = document.createElement('thead');
  const htr = document.createElement('tr');
  ['#', 'Input Line', 'Type', 'Destination URL', 'Status'].forEach((h) => {
    htr.appendChild(mk('th', '', h));
  });
  thead.appendChild(htr);
  const tbody = document.createElement('tbody');
  table.append(thead, tbody);
  tableWrap.appendChild(table);
  resultsCard.append(resultsHeader, tableWrap);

  shell.append(headerCard, inputCard, resultsCard);
  container.appendChild(shell);

  function updateInputLineCount() {
    const parsed = parseBulkSearchLines(textarea.value);
    const urlsCount = parsed.filter((x) => x.mode === 'URL Open').length;
    const queriesCount = parsed.length - urlsCount;
    countStats.textContent = `${parsed.length} line(s) · ${urlsCount} URL(s) · ${queriesCount} Google search(es) · 5s delay`;
  }

  function renderQueueTable() {
    if (!queueItems.length) {
      resultsCard.style.display = 'none';
      tbody.innerHTML = '';
      return;
    }
    resultsCard.style.display = 'flex';
    tbody.innerHTML = '';
    for (const item of queueItems) {
      const tr = document.createElement('tr');
      tr.appendChild(mk('td', '', String(item.index)));

      const tdRaw = mk('td', '', item.raw);
      tdRaw.style.maxWidth = '220px';
      tdRaw.style.wordBreak = 'break-word';
      tr.appendChild(tdRaw);

      const tdMode = document.createElement('td');
      const modeSpan = mk(
        'span',
        'ext-badge-soft',
        item.mode
      );
      modeSpan.style.color = item.mode === 'URL Open' ? '#2563eb' : '#7c3aed';
      modeSpan.style.borderColor = item.mode === 'URL Open' ? 'rgba(37,99,235,0.35)' : 'rgba(124,58,237,0.35)';
      tdMode.appendChild(modeSpan);
      tr.appendChild(tdMode);

      const tdUrl = document.createElement('td');
      const link = document.createElement('a');
      link.href = item.targetUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = item.targetUrl;
      link.style.color = 'var(--accent)';
      link.style.wordBreak = 'break-all';
      tdUrl.appendChild(link);
      tr.appendChild(tdUrl);

      const tdStatus = document.createElement('td');
      const statusText = item.error ? `${item.status}: ${item.error}` : item.status;
      const stBadge = mk('span', 'ext-badge-soft', statusText);
      if (item.status === 'Opened') {
        stBadge.style.color = '#16a34a';
        stBadge.style.borderColor = 'rgba(22,163,74,0.4)';
      } else if (item.status === 'Failed') {
        stBadge.style.color = '#dc2626';
        stBadge.style.borderColor = 'rgba(220,38,38,0.4)';
      } else if (item.status.startsWith('Waiting')) {
        stBadge.style.color = '#d97706';
        stBadge.style.borderColor = 'rgba(217,119,6,0.4)';
      }
      tdStatus.appendChild(stBadge);
      tr.appendChild(tdStatus);

      tbody.appendChild(tr);
    }
  }

  function syncButtons() {
    searchOpenBtn.disabled = isRunning;
    clearBtn.disabled = isRunning;
    pauseBtn.disabled = !isRunning;
    pauseBtn.textContent = isPaused ? 'Resume' : 'Pause';
    stopBtn.disabled = !isRunning;
    searchOpenBtn.textContent = isRunning ? 'Running (5s/item)...' : 'Search / Open';
  }

  async function waitWithCountdown(totalMs, itemIndex, totalCount) {
    let remainingSec = Math.ceil(totalMs / 1000);
    while (remainingSec > 0 && !stopRequested) {
      if (isPaused) {
        statusBanner.textContent = `Paused before item ${itemIndex}/${totalCount}. Click Resume to continue.`;
        await new Promise((r) => setTimeout(r, 250));
        continue;
      }
      statusBanner.textContent = `Waiting ${remainingSec}s before opening item ${itemIndex} of ${totalCount}...`;
      if (queueItems[itemIndex - 1]) {
        queueItems[itemIndex - 1].status = `Waiting ${remainingSec}s`;
        renderQueueTable();
      }
      await new Promise((r) => setTimeout(r, 1000));
      remainingSec -= 1;
    }
  }

  textarea.addEventListener('input', updateInputLineCount);
  updateInputLineCount();

  clearBtn.addEventListener('click', () => {
    if (isRunning) return;
    textarea.value = '';
    queueItems = [];
    reusedTabId = null;
    updateInputLineCount();
    renderQueueTable();
    progressWrap.style.display = 'none';
    progressPct.textContent = '0%';
    progressFill.style.width = '0%';
    statusBanner.textContent = 'Cleared all lines and results.';
    if (showToast) showToast('Bulk Search data cleared.');
  });

  pauseBtn.addEventListener('click', () => {
    if (!isRunning) return;
    isPaused = !isPaused;
    syncButtons();
  });

  stopBtn.addEventListener('click', () => {
    if (!isRunning) return;
    stopRequested = true;
    isPaused = false;
    statusBanner.textContent = 'Stopping queue after current step...';
  });

  searchOpenBtn.addEventListener('click', async () => {
    if (isRunning) return;
    const parsed = parseBulkSearchLines(textarea.value);
    if (!parsed.length) {
      if (showToast) showToast('Paste at least one URL or search query first.');
      return;
    }

    queueItems = parsed;
    isRunning = true;
    isPaused = false;
    stopRequested = false;
    reusedTabId = null;
    syncButtons();
    renderQueueTable();
    progressWrap.style.display = 'flex';
    progressLbl.textContent = `Opening 0 of ${queueItems.length} link(s)...`;
    progressPct.textContent = '0%';
    progressFill.style.width = '0%';

    let openedCount = 0;

    try {
      await executeToolWithGuard(toolId, async () => {
        for (let i = 0; i < queueItems.length; i += 1) {
          if (stopRequested) break;

          if (i > 0) {
            await waitWithCountdown(5000, i + 1, queueItems.length);
          }
          if (stopRequested) break;

          while (isPaused && !stopRequested) {
            statusBanner.textContent = `Paused on item ${i + 1}/${queueItems.length}.`;
            await new Promise((r) => setTimeout(r, 250));
          }
          if (stopRequested) break;

          const item = queueItems[i];
          item.status = 'Opening...';
          statusBanner.textContent = `Opening (${i + 1}/${queueItems.length}): ${item.targetUrl}`;
          renderQueueTable();

          try {
            const reuseSameTab = Boolean(sameTabCheckbox.checked);
            const resp = await sendBgMessage({
              action: 'OPEN_OR_UPDATE_BULK_SEARCH_TAB',
              toolId,
              url: item.targetUrl,
              reuseSameTab,
              targetTabId: reuseSameTab ? reusedTabId : null,
            });
            if (resp && typeof resp.tabId === 'number') {
              item.tabId = resp.tabId;
              if (reuseSameTab) {
                reusedTabId = resp.tabId;
              }
            }
            item.status = 'Opened';
            openedCount += 1;
          } catch (err) {
            item.status = 'Failed';
            item.error = err && err.message ? err.message : 'Unable to open tab';
          }
          const pct = Math.min(100, Math.round(((i + 1) / queueItems.length) * 100));
          progressLbl.textContent = `Processed ${i + 1} of ${queueItems.length} item(s)`;
          progressPct.textContent = `${pct}%`;
          progressFill.style.width = `${pct}%`;
          renderQueueTable();
        }
      });

      if (openedCount > 0) {
        const s = typeof getSettings === 'function' ? getSettings() : null;
        if ((s?.automation?.autoSaveResults || s?.general?.autoSaveResults) && saveRecords) {
          await saveRecords(
            queueItems.slice(0, 100).map((q) => ({
              title: q.raw,
              url: q.targetUrl,
              category: 'Link Research',
              status: q.status === 'Opened' ? 'Verified' : 'Pending',
              notes: `Bulk Search (${q.mode})`,
            }))
          );
        }
        await recordToolExecution(
          toolId,
          `Bulk Search processed ${openedCount}/${queueItems.length} item(s) (${sameTabCheckbox.checked ? 'same tab' : 'new tabs'})`,
          0
        );
        if (refreshData) await refreshData();
      }
      statusBanner.textContent = stopRequested
        ? `Stopped after opening ${openedCount} of ${queueItems.length} line(s).`
        : `Completed! Opened ${openedCount} of ${queueItems.length} line(s).`;
      if (showToast) {
        showToast(stopRequested ? 'Bulk Search stopped.' : `Bulk Search finished (${openedCount} opened).`);
      }
    } catch (err) {
      statusBanner.textContent = err && err.message ? err.message : 'Unable to execute Bulk Search.';
      if (showToast) showToast(statusBanner.textContent);
    } finally {
      isRunning = false;
      isPaused = false;
      stopRequested = false;
      syncButtons();
    }
  });

  copyAllTabBtn.addEventListener('click', async () => {
    try {
      await executeToolWithGuard(toolId, async () => {
        const resp = await sendBgMessage({
          action: 'LIST_OPEN_TABS',
          toolId,
        });
        const tabs = Array.isArray(resp && resp.tabs) ? resp.tabs : [];
        const uniqueUrls = Array.from(new Set(tabs.map((t) => t.url).filter(Boolean)));
        if (!uniqueUrls.length) {
          if (showToast) showToast('No open http/https tabs found to copy.');
          return;
        }
        await copyTextToClipboard(uniqueUrls.join('\n'));
        statusBanner.textContent = `Copied ${uniqueUrls.length} open browser tab URL(s) to clipboard.`;
        if (showToast) showToast(`Copied ${uniqueUrls.length} open tab URL(s)!`);
      });
    } catch (err) {
      if (showToast) showToast(err && err.message ? err.message : 'Could not read open tabs.');
    }
  });

  copyTargetsBtn.addEventListener('click', async () => {
    const urls = queueItems.map((q) => q.targetUrl).filter(Boolean);
    if (!urls.length) return;
    await copyTextToClipboard(urls.join('\n'));
    if (showToast) showToast(`Copied ${urls.length} destination URL(s).`);
  });

  exportCsvBtn.addEventListener('click', () => {
    if (!queueItems.length) return;
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [
      ['Index', 'Input', 'Type', 'Destination URL', 'Status'].map(esc).join(','),
      ...queueItems.map((q) => [q.index, q.raw, q.mode, q.targetUrl, q.status].map(esc).join(',')),
    ];
    downloadFile(`bulk-search-${Date.now()}.csv`, rows.join('\n'), 'text/csv');
    if (showToast) showToast('Exported Bulk Search CSV.');
  });

  saveWsBtn.addEventListener('click', async () => {
    if (!queueItems.length || !saveRecords) return;
    const toSave = queueItems.map((q) => ({
      title: q.raw,
      url: q.targetUrl,
      category: 'Link Research',
      status: q.status === 'Opened' ? 'Verified' : 'Pending',
      notes: `Bulk Search (${q.mode})`,
    }));
    await saveRecords(toSave);
    if (refreshData) await refreshData();
    if (showToast) showToast(`Saved ${toSave.length} Bulk Search item(s) to Data Workspace.`);
  });
}
