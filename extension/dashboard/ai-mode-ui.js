/**
 * Advance Toolkit - Dual Column (Basic Mode + Google AI Mode) UI Helper
 * Keeps Basic Mode (default) 100% intact and runs AI Mode via Google Gemini endpoint.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import {
  AI_MODE_TOOL_SPECS,
  TOOL_DEFINITIONS,
  isAiModeEnabledForTool,
  loadSettings,
  resolveAiModeEndpoint,
} from '../tools/registry.js';
import {
  buildCanonicalAiExport,
  formatCanonicalAiCsv,
  formatCanonicalAiTsv,
} from '../tools/ai-mode-columns.js';

function el(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== '') node.textContent = text;
  return node;
}

function safeExternalUrl(raw) {
  const s = String(raw || '').trim();
  if (/^https?:\/\//i.test(s)) return s;
  if (/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}(?:\/[^\s]*)?$/i.test(s)) return `https://${s}`;
  return '';
}

function formatCellValue(v) {
  if (Array.isArray(v)) return v.filter(Boolean).join(', ');
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    return Object.entries(v)
      .filter(([, val]) => val !== null && val !== undefined && String(val).trim() !== '')
      .map(([k, val]) => `${k}: ${Array.isArray(val) ? val.join(', ') : val}`)
      .join(' · ');
  }
  return String(v);
}

/**
 * Wraps a tool's Basic Mode DOM container with a 2-column mode selector bar:
 * [ Col 1: Basic Mode (Default) ] | [ Col 2: AI Mode (Google Gemini API) ]
 * Basic Mode is always active on initial mount and preserves all DOM & event listeners when switching tabs.
 */
export async function mountDualModeSwitcher({
  host,
  toolId,
  basicContainer,
  getSettings,
  getInitialInput,
  getExtraParams,
  executeToolWithGuard,
  recordToolExecution,
  saveRecords,
  refreshData,
  showToast,
  copyTextToClipboard,
  downloadFile,
  hideDefaultBar = false,
}) {
  if (!host || !basicContainer) return null;

  const spec = AI_MODE_TOOL_SPECS.find((s) => s.id === toolId);
  const toolDef = TOOL_DEFINITIONS.find((t) => t.id === toolId);
  if (!spec) {
    host.appendChild(basicContainer);
    return null;
  }

  let activeColumn = 'basic';
  let currentSettings = (typeof getSettings === 'function' ? getSettings() : null) || (await loadSettings());

  const wrapper = el('div', 'ai-dual-wrapper');

  // Top 2-Column Selector Bar
  const columnsBar = el('div', 'ai-mode-columns-bar');
  columnsBar.setAttribute('role', 'tablist');
  columnsBar.setAttribute('aria-label', `${toolDef?.name || 'Tool'} Mode Selector`);

  const basicColBtn = document.createElement('button');
  basicColBtn.type = 'button';
  basicColBtn.role = 'tab';
  basicColBtn.className = 'ai-mode-col-btn is-active';
  basicColBtn.textContent = 'Basic Mode';

  const aiColBtn = document.createElement('button');
  aiColBtn.type = 'button';
  aiColBtn.role = 'tab';
  aiColBtn.className = 'ai-mode-col-btn';
  aiColBtn.textContent = 'AI Mode';

  columnsBar.append(basicColBtn, aiColBtn);

  // Containers
  const basicSlot = el('div', 'ai-mode-slot-basic');
  basicSlot.appendChild(basicContainer);

  const aiSlot = el('div', 'ai-mode-slot-ai');
  aiSlot.style.display = 'none';

  // State for AI execution
  let aiInputValue = '';
  let aiNicheValue = '';
  let aiLocationValue = '';
  let aiDomainsValue = 'gmail.com, yahoo.com, outlook.com, hotmail.com';
  let aiCompetitorsValue = '';
  let aiLoading = false;
  let aiError = '';
  let aiResponse = null;

  const updateTabVisuals = () => {
    const enabled = isAiModeEnabledForTool(currentSettings, toolId);
    if (!enabled) {
      activeColumn = 'basic';
      columnsBar.style.display = 'none';
      basicSlot.style.display = 'block';
      aiSlot.style.display = 'none';
      return;
    }

    columnsBar.style.display = hideDefaultBar ? 'none' : 'grid';
    basicColBtn.classList.toggle('is-active', activeColumn === 'basic');
    aiColBtn.classList.toggle('is-active', activeColumn === 'ai');
    basicColBtn.setAttribute('aria-selected', String(activeColumn === 'basic'));
    aiColBtn.setAttribute('aria-selected', String(activeColumn === 'ai'));

    basicSlot.style.display = activeColumn === 'basic' ? 'block' : 'none';
    aiSlot.style.display = activeColumn === 'ai' ? 'block' : 'none';
  };

  const renderAiWorkspace = () => {
    aiSlot.innerHTML = '';
    const enabled = isAiModeEnabledForTool(currentSettings, toolId);

    if (!enabled) {
      const offBox = el('div', 'ai-mode-off-box');
      const offTitle = el('div', 'ai-mode-off-title', `AI Mode is Turned OFF for ${toolDef?.name || toolId}`);
      const offDesc = el(
        'p',
        'ai-mode-off-desc',
        'Enable Global AI Mode or this tool\'s AI Mode switch inside Extension Settings whenever you want to run Google AI mode.'
      );
      const btnRow = el('div', 'ai-mode-btn-row');
      const settingsLink = document.createElement('a');
      settingsLink.className = 'btn btn-primary';
      settingsLink.href = '../settings/settings.html';
      settingsLink.target = '_blank';
      settingsLink.rel = 'noopener noreferrer';
      settingsLink.textContent = 'Open AI Mode Settings';

      const backBasicBtn = el('button', 'btn', 'Use Basic Mode (Default)');
      backBasicBtn.type = 'button';
      backBasicBtn.addEventListener('click', () => {
        activeColumn = 'basic';
        updateTabVisuals();
      });

      btnRow.append(settingsLink, backBasicBtn);
      offBox.append(offTitle, offDesc, btnRow);
      aiSlot.appendChild(offBox);
      return;
    }

    const panel = el('div', 'ai-mode-workspace');

    // Header
    const head = el('div', 'ai-mode-ws-head');
    const headLeft = el('div');
    const hTitle = el('div', 'ai-mode-ws-title', `${toolDef?.name || toolId} — AI Mode`);
    const hDesc = el('div', 'ai-mode-ws-desc', spec.capabilities);
    headLeft.append(hTitle, hDesc);

    const headRight = el('div', 'ai-mode-head-right');
    const epBadge = el(
      'span',
      'ai-mode-endpoint-pill',
      currentSettings?.aiMode?.providerMode === 'custom' && currentSettings?.aiMode?.customApiBaseUrl
        ? `Custom API`
        : 'Google AI API'
    );
    const cfgLink = document.createElement('a');
    cfgLink.className = 'btn';
    cfgLink.style.padding = '5px 10px';
    cfgLink.style.fontSize = '11.5px';
    cfgLink.href = '../settings/settings.html';
    cfgLink.target = '_blank';
    cfgLink.rel = 'noopener noreferrer';
    cfgLink.textContent = 'AI Settings';
    headRight.append(epBadge, cfgLink);
    head.append(headLeft, headRight);
    panel.appendChild(head);

    // Input area tailored cleanly by toolId
    const formBox = el('div', 'ai-mode-form-box');
    const isBulk =
      toolId === 'business-info-extractor' ||
      toolId === 'business-info-collector' ||
      toolId === 'business-website-finder' ||
      toolId === 'business-contact-research' ||
      toolId === 'b2b-lead-enrichment' ||
      toolId === 'linkedin-mail-hunter' ||
      toolId === 'social-profile-organizer' ||
      toolId === 'advanced-email-finder';

    let primaryField = null;
    let nicheField = null;
    let locationField = null;
    let domainsField = null;
    let compField = null;

    if (toolId === 'mail-hunter') {
      const grid = el('div', 'ai-mode-mail-inputs');
      const g1 = el('div');
      g1.appendChild(el('label', 'ai-mode-field-lbl', 'Niche / Industry (One per line, or Niche | City)'));
      nicheField = el('textarea', 'textarea');
      nicheField.rows = 3;
      nicheField.style.minHeight = '72px';
      nicheField.placeholder = 'Locksmith\nDentist | Austin, TX\nPlumber';
      nicheField.value = aiNicheValue;
      nicheField.addEventListener('input', () => {
        aiNicheValue = nicheField.value;
      });
      g1.appendChild(nicheField);

      const g2 = el('div');
      g2.appendChild(el('label', 'ai-mode-field-lbl', 'City / State / Country (Optional, one per line)'));
      locationField = el('textarea', 'textarea');
      locationField.rows = 3;
      locationField.style.minHeight = '72px';
      locationField.placeholder = 'Austin, Texas, USA\nDallas, Texas, USA';
      locationField.value = aiLocationValue;
      locationField.addEventListener('input', () => {
        aiLocationValue = locationField.value;
      });
      g2.appendChild(locationField);

      const g3 = el('div');
      g3.style.gridColumn = '1 / -1';
      g3.appendChild(el('label', 'ai-mode-field-lbl', 'Target Email Provider Domains (comma-separated)'));
      domainsField = el('input', 'input');
      domainsField.type = 'text';
      domainsField.placeholder = 'gmail.com, yahoo.com, outlook.com, hotmail.com';
      domainsField.value = aiDomainsValue;
      domainsField.addEventListener('input', () => {
        aiDomainsValue = domainsField.value;
      });
      g3.appendChild(domainsField);

      grid.append(g1, g2, g3);
      formBox.appendChild(grid);
    } else {
      const lblRow = el('div', 'ai-mode-lbl-row');
      lblRow.appendChild(el('label', 'ai-mode-field-lbl', spec.placeholder));
      const syncFromBasicBtn = el('button', 'btn', 'Pull Input from Basic Mode');
      syncFromBasicBtn.type = 'button';
      syncFromBasicBtn.style.padding = '3px 9px';
      syncFromBasicBtn.style.fontSize = '11px';
      syncFromBasicBtn.addEventListener('click', () => {
        const val = typeof getInitialInput === 'function' ? String(getInitialInput() || '').trim() : '';
        if (!val) {
          showToast('Basic Mode input box is currently empty.');
          return;
        }
        aiInputValue = val;
        if (primaryField) primaryField.value = val;
        showToast('Pulled input from Basic Mode.');
      });
      lblRow.appendChild(syncFromBasicBtn);
      formBox.appendChild(lblRow);

      if (isBulk) {
        primaryField = el('textarea', 'textarea');
        primaryField.rows = 4;
      } else {
        primaryField = el('input', 'input');
        primaryField.type = 'text';
      }
      primaryField.placeholder = spec.placeholder;
      primaryField.value = aiInputValue;
      primaryField.addEventListener('input', () => {
        aiInputValue = primaryField.value;
      });
      formBox.appendChild(primaryField);

      if (toolId === 'website-analyzer') {
        const compLbl = el('label', 'ai-mode-field-lbl', 'Optional Competitor URLs (one per line)');
        compField = el('textarea', 'textarea');
        compField.rows = 2;
        compField.style.minHeight = '56px';
        compField.placeholder = 'https://competitor1.com\nhttps://competitor2.com';
        compField.value = aiCompetitorsValue;
        compField.addEventListener('input', () => {
          aiCompetitorsValue = compField.value;
        });
        formBox.append(compLbl, compField);
      }
    }

    // Action Bar
    const actRow = el('div', 'ai-mode-btn-row');
    const runAiBtn = el(
      'button',
      'btn btn-scan',
      aiLoading ? 'Running Google AI Mode...' : 'Run AI Mode'
    );
    runAiBtn.type = 'button';
    runAiBtn.disabled = aiLoading;

    const clearAiBtn = el('button', 'btn', 'Clear AI Results');
    clearAiBtn.type = 'button';
    clearAiBtn.disabled = aiLoading;
    clearAiBtn.addEventListener('click', () => {
      aiInputValue = '';
      aiNicheValue = '';
      aiLocationValue = '';
      aiCompetitorsValue = '';
      aiError = '';
      aiResponse = null;
      renderAiWorkspace();
    });

    actRow.append(runAiBtn, clearAiBtn);
    formBox.appendChild(actRow);
    panel.appendChild(formBox);

    if (aiError) {
      const errBox = el('div', 'ai-mode-error-box', aiError);
      panel.appendChild(errBox);
    }

    if (aiResponse) {
      const rows = Array.isArray(aiResponse.rows) ? aiResponse.rows : [];
      const sources = Array.isArray(aiResponse.sources) ? aiResponse.sources : [];

      const resToolbar = el('div', 'ai-mode-res-toolbar');
      const resMeta = el(
        'div',
        'ai-mode-res-meta',
        aiResponse.summary || `${rows.length} AI record(s) returned (${aiResponse.model || 'Google AI'})`
      );

      const resBtns = el('div', 'ai-mode-btn-row');
      const copyExcelBtn = el('button', 'btn btn-teal ext-extra-excel-btn', 'Copy for Excel');
      copyExcelBtn.type = 'button';
      const exportCsvBtn = el('button', 'btn btn-cyan ext-extra-export-btn', 'Export CSV');
      exportCsvBtn.type = 'button';
      const exportJsonBtn = el('button', 'btn ext-extra-export-btn', 'Export JSON');
      exportJsonBtn.type = 'button';
      const saveWsBtn = el('button', 'btn btn-success ext-extra-save-btn', 'Save to Workspace');
      saveWsBtn.type = 'button';

      const canonical = buildCanonicalAiExport(toolId, rows, aiResponse.rawData || null, currentSettings);

      copyExcelBtn.addEventListener('click', async () => {
        const tsv = formatCanonicalAiTsv(canonical);
        if (!tsv) return showToast('No AI rows to copy.');
        await copyTextToClipboard(tsv);
        showToast('Copied AI results for Excel.');
      });

      exportCsvBtn.addEventListener('click', () => {
        const csv = formatCanonicalAiCsv(canonical);
        if (!csv) return showToast('No AI rows to export.');
        downloadFile(`${toolId}-ai-mode-${Date.now()}.csv`, csv, 'text/csv;charset=utf-8');
        showToast('Exported AI results CSV.');
      });

      exportJsonBtn.addEventListener('click', () => {
        downloadFile(
          `${toolId}-ai-mode-${Date.now()}.json`,
          JSON.stringify(aiResponse, null, 2),
          'application/json'
        );
        showToast('Exported AI results JSON.');
      });

      saveWsBtn.addEventListener('click', async () => {
        if (typeof saveRecords !== 'function') return;
        const firstSourceUrl = sources[0]?.url || sources[0]?.uri || '';
        const recs = rows.length
          ? rows.slice(0, 200).map((r, i) => ({
              title:
                r.companyName ||
                r.businessName ||
                r.fullNameOrCompany ||
                r.email ||
                r.profileUrl ||
                r.officialWebsite ||
                r.businessWebsite ||
                r.website ||
                r.domain ||
                `${toolDef?.name || toolId} AI #${i + 1}`,
              url: safeExternalUrl(
                r.officialWebsite ||
                  r.businessWebsite ||
                  r.website ||
                  r.profileUrl ||
                  r.profileOrListingUrl ||
                  r.linkedinUrl ||
                  r.sourceUrl ||
                  r.url ||
                  ''
              ),
              sourceUrl: r.sourceUrl || firstSourceUrl || 'Google AI Mode',
              category: toolDef?.category || 'Business Research',
              tags: ['ai-mode', toolId],
              verificationStatus: 'ai-grounded',
              toolId,
              details: r,
            }))
          : [
              {
                title:
                  aiResponse.rawData?.companyName ||
                  aiResponse.rawData?.businessName ||
                  aiResponse.rawData?.website ||
                  aiResponse.rawData?.domain ||
                  `${toolDef?.name || toolId} AI Result`,
                url: safeExternalUrl(
                  aiResponse.rawData?.officialWebsite ||
                    aiResponse.rawData?.businessWebsite ||
                    aiResponse.rawData?.website ||
                    aiResponse.rawData?.linkedinUrl ||
                    aiResponse.rawData?.domain ||
                    ''
                ),
                sourceUrl: firstSourceUrl || 'Google AI Mode',
                category: toolDef?.category || 'Business Research',
                tags: ['ai-mode', toolId],
                verificationStatus: 'ai-grounded',
                toolId,
                details: aiResponse.rawData || aiResponse,
              },
            ];
        await saveRecords(recs);
        if (typeof refreshData === 'function') await refreshData();
        showToast(`Saved ${recs.length} AI record(s) to Data Workspace.`);
      });

      resBtns.append(copyExcelBtn, exportCsvBtn, exportJsonBtn, saveWsBtn);
      resToolbar.append(resMeta, resBtns);
      panel.appendChild(resToolbar);

      // Render canonical ordered key-value cards if present (e.g., single company profile or audit)
      if (aiResponse.rawData && typeof aiResponse.rawData === 'object' && !Array.isArray(aiResponse.rawData) && canonical.cardFields.length > 0) {
        const kvGrid = el('div', 'ai-mode-fields-grid');
        canonical.cardFields.forEach((field) => {
          const formatted = field.value || '';
          const card = el('div', 'ai-mode-kv-card');
          const kEl = el('div', 'ai-mode-kv-key', field.label);
          const href = safeExternalUrl(formatted);
          if ((field.isUrl || (href && !formatted.includes(' ') && formatted.includes('.'))) && href) {
            const a = el('a', 'ai-mode-kv-link', formatted);
            a.href = href;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            card.append(kEl, a);
          } else {
            card.append(kEl, el('div', 'ai-mode-kv-val', formatted || 'Not Found'));
          }
          kvGrid.appendChild(card);
        });
        if (kvGrid.childNodes.length) {
          panel.appendChild(kvGrid);
        }
      }

      // Render canonical ordered tabular rows
      if (canonical.tableHeaders.length > 0 && canonical.tableRows.length > 0) {
        const cols = canonical.tableHeaders;
        const tableWrap = el('div', 'table-wrap');
        tableWrap.style.maxHeight = '360px';
        tableWrap.style.overflow = 'auto';

        const table = document.createElement('table');
        const thead = document.createElement('thead');
        const htr = document.createElement('tr');
        cols.forEach((c) => {
          htr.appendChild(el('th', '', c));
        });
        thead.appendChild(htr);

        const tbody = document.createElement('tbody');
        canonical.tableRows.forEach((rowVals) => {
          const tr = document.createElement('tr');
          rowVals.forEach((valStr, cIdx) => {
            const td = document.createElement('td');
            const headerName = String(cols[cIdx] || '').toLowerCase();
            const href =
              valStr &&
              !valStr.includes(' ') &&
              (/^https?:\/\//i.test(valStr) || (headerName.includes('url') && valStr.includes('.')))
                ? safeExternalUrl(valStr)
                : '';
            if (href) {
              const a = el('a', '', valStr);
              a.href = href;
              a.target = '_blank';
              a.rel = 'noopener noreferrer';
              a.style.color = 'var(--accent)';
              a.style.wordBreak = 'break-all';
              td.appendChild(a);
            } else {
              td.textContent = valStr || '—';
              td.style.wordBreak = 'break-word';
            }
            tr.appendChild(td);
          });
          tbody.appendChild(tr);
        });
        table.append(thead, tbody);
        tableWrap.appendChild(table);
        panel.appendChild(tableWrap);
      }

      // Grounding Sources
      if (sources.length > 0) {
        const srcBox = el('div', 'ai-mode-sources-box');
        srcBox.appendChild(el('div', 'ai-mode-sources-title', `Google Grounding Sources (${sources.length})`));
        const srcRow = el('div', 'ai-mode-sources-row');
        sources.forEach((s) => {
          const href = safeExternalUrl(s?.url || s?.uri || '');
          if (!href) return;
          const a = el('a', 'ai-mode-source-chip', s.title || href);
          a.href = href;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          srcRow.appendChild(a);
        });
        if (srcRow.childNodes.length) {
          srcBox.appendChild(srcRow);
          panel.appendChild(srcBox);
        }
      }
    }

    runAiBtn.addEventListener('click', async () => {
      currentSettings = await loadSettings();
      if (!isAiModeEnabledForTool(currentSettings, toolId)) {
        updateTabVisuals();
        renderAiWorkspace();
        return;
      }

      const inputPayload = {};
      if (toolId === 'mail-hunter') {
        const extra = typeof getExtraParams === 'function' ? getExtraParams() || {} : {};
        const niche = (aiNicheValue || extra.niche || '').trim();
        const loc = (aiLocationValue || extra.cityLocation || '').trim();
        if (!niche) {
          aiError = 'Enter a Niche / Industry (e.g. Locksmith, Dentist) before running AI Mode.';
          renderAiWorkspace();
          return;
        }
        aiNicheValue = niche;
        aiLocationValue = loc;
        inputPayload.niche = niche;
        inputPayload.cityLocation = loc;
        inputPayload.domains = aiDomainsValue
          .split(/[,\s]+/)
          .map((d) => d.trim().replace(/^@+/, '').toLowerCase())
          .filter(Boolean);
        inputPayload.platform = extra.platform || 'all';
      } else {
        const effectiveInput =
          aiInputValue.trim() ||
          (typeof getInitialInput === 'function' ? String(getInitialInput() || '').trim() : '');
        if (!effectiveInput) {
          aiError = `Please enter input (${spec.placeholder}) before running AI Mode.`;
          renderAiWorkspace();
          return;
        }
        aiInputValue = effectiveInput;
        switch (toolId) {
          case 'business-website-finder':
            inputPayload.lines = effectiveInput;
            break;
          case 'business-contact-research':
            inputPayload.target = effectiveInput;
            break;
          case 'b2b-lead-enrichment':
            inputPayload.leads = effectiveInput;
            break;
          case 'linkedin-mail-hunter':
            inputPayload.urls = effectiveInput;
            break;
          case 'social-profile-organizer':
            inputPayload.targets = effectiveInput;
            break;
          case 'advanced-email-finder': {
            const extra = typeof getExtraParams === 'function' ? getExtraParams() || {} : {};
            inputPayload.query = effectiveInput;
            inputPayload.urlsText = extra.urlsText ? `${effectiveInput}\n${extra.urlsText}` : effectiveInput;
            break;
          }
          case 'website-analyzer': {
            const compList = aiCompetitorsValue
              .split(/[\r\n,]+/)
              .map((s) => s.trim())
              .filter(Boolean)
              .slice(0, 3);
            const fallbackComp =
              typeof getExtraParams === 'function' ? getExtraParams()?.competitors || [] : [];
            const finalComp = compList.length ? compList : fallbackComp;
            inputPayload.url = effectiveInput;
            inputPayload.competitors = Array.isArray(finalComp) ? finalComp.join('\n') : String(finalComp || '');
            break;
          }
          default:
            inputPayload.query = effectiveInput;
            break;
        }
      }

      const payload = { toolId, input: inputPayload };
      const endpoint = resolveAiModeEndpoint(currentSettings);
      aiLoading = true;
      aiError = '';
      renderAiWorkspace();

      try {
        const runWork = async () => {
          let resp;
          try {
            resp = await fetch(endpoint, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            });
          } catch (netErr) {
            throw new Error(
              `Unable to connect to AI server (${endpoint}). Start the Toolkit server or set your server URL in Settings -> Ai setting.`
            );
          }
          const rawText = await resp.text();
          let data = {};
          try {
            data = rawText ? JSON.parse(rawText) : {};
          } catch {
            data = {};
          }
          if (!resp.ok || !data?.ok) {
            throw new Error(
              data?.error ||
                `AI Mode request failed (${resp.status}). Verify your Toolkit API server (${endpoint}) is running.`
            );
          }
          aiResponse = data;
          if (typeof recordToolExecution === 'function') {
            await recordToolExecution(
              toolId,
              `[AI Mode] ${data.summary || `${(data.rows || []).length} record(s)`}`
            );
          }
          if (typeof refreshData === 'function') {
            await refreshData();
          }
          if (typeof showToast === 'function') {
            showToast(`${toolDef?.name || toolId} AI Mode finished.`);
          }
        };

        if (typeof executeToolWithGuard === 'function') {
          await executeToolWithGuard(toolId, runWork);
        } else {
          await runWork();
        }
      } catch (err) {
        aiError = err?.message || 'Failed to execute Google AI Mode.';
        if (typeof showToast === 'function') showToast(aiError);
      } finally {
        aiLoading = false;
        renderAiWorkspace();
      }
    });

    aiSlot.appendChild(panel);
  };

  basicColBtn.addEventListener('click', () => {
    activeColumn = 'basic';
    updateTabVisuals();
  });

  aiColBtn.addEventListener('click', async () => {
    activeColumn = 'ai';
    currentSettings = await loadSettings();
    // Auto-pull initial input on first visit if AI input is still empty
    if (!aiInputValue && typeof getInitialInput === 'function') {
      const pulled = String(getInitialInput() || '').trim();
      if (pulled) aiInputValue = pulled;
    }
    if (toolId === 'mail-hunter' && typeof getExtraParams === 'function') {
      const extra = getExtraParams() || {};
      if (!aiNicheValue && extra.niche) aiNicheValue = extra.niche;
      if (!aiLocationValue && extra.cityLocation) aiLocationValue = extra.cityLocation;
      if (Array.isArray(extra.domains) && extra.domains.length) {
        aiDomainsValue = extra.domains.join(', ');
      }
    }
    if (toolId === 'website-analyzer' && typeof getExtraParams === 'function') {
      const extra = getExtraParams() || {};
      if (!aiCompetitorsValue && Array.isArray(extra.competitors) && extra.competitors.length) {
        aiCompetitorsValue = extra.competitors.join('\n');
      }
    }
    updateTabVisuals();
    renderAiWorkspace();
  });

  // React dynamically if settings are updated from Settings tab while tool is open
  const onSettingsUpdated = (ev) => {
    if (!wrapper.isConnected) {
      window.removeEventListener('toolkit:settings-updated', onSettingsUpdated);
      return;
    }
    if (ev?.detail) {
      currentSettings = ev.detail;
      updateTabVisuals();
      if (activeColumn === 'ai') renderAiWorkspace();
    }
  };
  window.addEventListener('toolkit:settings-updated', onSettingsUpdated);

  updateTabVisuals();
  wrapper.append(columnsBar, basicSlot, aiSlot);
  host.appendChild(wrapper);

  return {
    wrapper,
    columnsBar,
    basicColBtn,
    aiColBtn,
    isAiEnabled: () => isAiModeEnabledForTool(currentSettings, toolId),
    openBasic: () => basicColBtn.click(),
    openAi: () => aiColBtn.click(),
    setColumn(col) {
      activeColumn = col === 'ai' ? 'ai' : 'basic';
      updateTabVisuals();
      if (activeColumn === 'ai') renderAiWorkspace();
    },
  };
}
