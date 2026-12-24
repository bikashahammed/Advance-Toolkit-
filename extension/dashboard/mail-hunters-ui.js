/**
 * Advance Toolkit — LinkedIn Mail Hunter & Mail Hunter UI (Chrome Extension)
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { toExcelTsv } from '../tools/core-processors.js';
import { stripPlusPhone } from '../tools/business-extractor.js';
import { buildXlsxBytes } from '../tools/xlsx-exporter.js';
import { mountDualModeSwitcher } from './ai-mode-ui.js';
import {
  POPULAR_MAIL_NICHES,
  PERSONAL_EMAIL_PROVIDERS,
  SOCIAL_SOURCE_PLATFORMS,
  buildMailHunterQueries,
} from '../tools/mail-hunters.js';

const LINKEDIN_FIELDS = [
  { key: 'website', label: 'Website', subtitle: 'Official Website', isUrl: true },
  { key: 'businessEmail', label: 'Business Email', subtitle: 'Company Email Address' },
  { key: 'phoneNumber', label: 'Phone Number', subtitle: 'Business Phone Number', isPhone: true },
  { key: 'address', label: 'Address', subtitle: 'Full Business Address' },
  { key: 'cityStateCountry', label: 'City, State, Country', subtitle: 'Business Location' },
  { key: 'industry', label: 'Industry', subtitle: 'Business Category' },
  { key: 'companySize', label: 'Company Size', subtitle: 'Number of Employees / Company Size' },
  { key: 'linkedInUrl', label: 'LinkedIn URL', subtitle: 'Official Company LinkedIn Page', isUrl: true },
  { key: 'facebookUrl', label: 'Facebook URL', subtitle: 'Official Company Facebook Page', isUrl: true },
  { key: 'contactPerson', label: 'Contact Person', subtitle: 'Name of the Responsible Person' },
  { key: 'jobTitle', label: 'Job Title', subtitle: 'CEO, Founder, Owner, Manager, etc.' },
  { key: 'personalBusinessEmail', label: 'Personal Business Email', subtitle: 'Publicly Listed Professional Email' },
  { key: 'sourceUrl', label: 'Source URL', subtitle: 'Source of the Collected Information', isUrl: true },
];

function mkEl(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}

export async function mountMailHunterExtensionUI({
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
  if (tool.id === 'linkedin-mail-hunter') {
    await mountLinkedInMailHunterUI({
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
    });
  } else {
    await mountNicheMailHunterUI({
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
    });
  }
}

async function mountLinkedInMailHunterUI({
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
  let results = [];
  let filterText = '';

  const topCard = mkEl('div', 'card');
  topCard.style.padding = '14px';
  topCard.style.display = 'flex';
  topCard.style.flexDirection = 'column';
  topCard.style.gap = '10px';
  topCard.style.background = 'linear-gradient(135deg,#060f2d 0%,#0c1a49 55%,#121041 100%)';
  topCard.style.border = '1px solid rgba(56,189,248,0.38)';

  const topRow = mkEl('div');
  topRow.style.display = 'flex';
  topRow.style.justifyContent = 'space-between';
  topRow.style.alignItems = 'center';
  topRow.style.gap = '10px';
  topRow.style.flexWrap = 'wrap';

  const leftHead = mkEl('div');
  leftHead.style.cssText = 'display:flex;align-items:center;gap:12px;min-width:0;';
  const iconBadge = mkEl('div');
  iconBadge.style.cssText = 'width:46px;height:46px;border-radius:14px;display:flex;align-items:center;justify-content:center;flex-shrink:0;border:1px solid rgba(255,255,255,0.28);background:linear-gradient(135deg,#0a66c2 0%,#06b6d4 58%,#38bdf8 100%);box-shadow:0 8px 24px -4px rgba(14,165,233,0.6),inset 0 1px 1px rgba(255,255,255,0.45);';
  iconBadge.innerHTML = '<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>';
  const labelStack = mkEl('div');
  labelStack.style.minWidth = '0';
  const kicker = mkEl('div', '', 'LINKEDIN & FACEBOOK CONTACT INTELLIGENCE');
  kicker.style.cssText = 'font-size:10px;font-weight:800;letter-spacing:0.06em;color:#67e8f9;margin-bottom:2px;';
  const lbl = mkEl('label', '', 'LinkedIn Profile / Company URL or Facebook Page URL (One per line)');
  lbl.style.fontWeight = '700';
  lbl.style.fontSize = '12px';
  lbl.style.color = '#f8fafc';
  labelStack.append(kicker, lbl);
  leftHead.append(iconBadge, labelStack);

  const btnGroup = mkEl('div');
  btnGroup.style.display = 'flex';
  btnGroup.style.gap = '6px';

  const sampleBtn = mkEl('button', 'btn', 'Load Sample');
  sampleBtn.type = 'button';
  sampleBtn.style.padding = '4px 10px';
  sampleBtn.style.fontSize = '11px';

  const clearBtn = mkEl('button', 'btn', 'Clear');
  clearBtn.type = 'button';
  clearBtn.style.padding = '4px 10px';
  clearBtn.style.fontSize = '11px';
  clearBtn.style.color = '#e11d48';

  btnGroup.append(sampleBtn, clearBtn);
  topRow.append(leftHead, btnGroup);

  const ta = mkEl('textarea', 'textarea');
  ta.rows = 4;
  ta.style.fontFamily = 'ui-monospace, SFMono-Regular, Menlo, monospace';
  ta.placeholder =
    'https://www.linkedin.com/in/example-founder\nhttps://www.linkedin.com/company/shopify\nhttps://www.facebook.com/yourpage';

  const runRow = mkEl('div');
  runRow.style.display = 'flex';
  runRow.style.gap = '8px';
  runRow.style.alignItems = 'center';

  const runBtn = mkEl('button', 'btn btn-primary', 'Hunt Email & Details');
  runBtn.type = 'button';

  const liProgressWrap = mkEl('div', 'ext-progress-wrap');
  liProgressWrap.style.display = 'none';
  const liProgressHead = mkEl('div', 'ext-progress-head');
  const liProgressLbl = mkEl('span', '', 'Hunting LinkedIn & company emails...');
  const liProgressPct = mkEl('span', 'ext-progress-pct', '0%');
  liProgressHead.append(liProgressLbl, liProgressPct);
  const liProgressTrack = mkEl('div', 'progress-track');
  const liProgressFill = mkEl('div', 'progress-fill');
  liProgressFill.style.width = '0%';
  liProgressTrack.appendChild(liProgressFill);
  liProgressWrap.append(liProgressHead, liProgressTrack);

  runRow.append(runBtn);
  topCard.append(topRow, ta, runRow, liProgressWrap);

  const statusBanner = mkEl('div', 'ext-status-banner', 'Enter one or more LinkedIn / Facebook URLs above and click Hunt Email & Details.');
  const outputWrap = mkEl('div');
  outputWrap.style.display = 'flex';
  outputWrap.style.flexDirection = 'column';
  outputWrap.style.gap = '12px';

  sampleBtn.addEventListener('click', () => {
    ta.value = 'https://www.linkedin.com/company/shopify\nhttps://www.facebook.com/hubspot';
  });

  clearBtn.addEventListener('click', () => {
    ta.value = '';
    results = [];
    filterText = '';
    outputWrap.innerHTML = '';
    liProgressWrap.style.display = 'none';
    liProgressPct.textContent = '0%';
    liProgressFill.style.width = '0%';
    statusBanner.textContent = 'Cleared. Enter LinkedIn or Facebook URLs above.';
  });

  function renderResults() {
    outputWrap.innerHTML = '';
    if (!results.length) return;

    const q = filterText.trim().toLowerCase();
    const visible = q
      ? results.filter((r) => JSON.stringify(r).toLowerCase().includes(q))
      : results;

    const allEmails = Array.from(
      new Set(
        visible.flatMap((r) => [
          r.businessEmail,
          r.personalBusinessEmail,
          ...(r.allEmails || []),
        ].filter(Boolean))
      )
    );

    const toolbar = mkEl('div', 'card');
    toolbar.style.padding = '10px 12px';
    toolbar.style.display = 'flex';
    toolbar.style.justifyContent = 'space-between';
    toolbar.style.alignItems = 'center';
    toolbar.style.gap = '8px';
    toolbar.style.flexWrap = 'wrap';

    const countEl = mkEl('div', '', `${visible.length} Profile(s) · ${allEmails.length} Email(s) Found`);
    countEl.style.fontWeight = '700';
    countEl.style.fontSize = '12px';

    const actBtns = mkEl('div');
    actBtns.style.display = 'flex';
    actBtns.style.gap = '6px';
    actBtns.style.flexWrap = 'wrap';

    const copyEmailsBtn = mkEl('button', 'btn btn-indigo', 'Copy All Emails');
    copyEmailsBtn.type = 'button';
    copyEmailsBtn.addEventListener('click', async () => {
      if (!allEmails.length) {
        showToast('No emails found for these URLs yet.');
        return;
      }
      await copyTextToClipboard(allEmails.join('\n'));
      showToast(`Copied ${allEmails.length} email(s)!`);
    });

    const copyExcelBtn = mkEl('button', 'btn btn-teal ext-extra-excel-btn', 'Copy for Excel');
    copyExcelBtn.type = 'button';
    copyExcelBtn.addEventListener('click', async () => {
      const tsv = toExcelTsv(
        [
          'Name',
          'Website',
          'Business Email',
          'Phone Number',
          'Address',
          'City, State, Country',
          'Industry',
          'Company Size',
          'LinkedIn URL',
          'Facebook URL',
          'Contact Person',
          'Job Title',
          'Personal Business Email',
          'Source URL',
        ],
        visible.map((r) => [
          r.entityName || '',
          r.website || '',
          r.businessEmail || '',
          getSettings?.()?.featureToggles?.stripPlusFromPhoneCopy !== false ? stripPlusPhone(r.phoneNumber || '') : (r.phoneNumber || ''),
          r.address || '',
          r.cityStateCountry || '',
          r.industry || '',
          r.companySize || '',
          r.linkedInUrl || '',
          r.facebookUrl || '',
          r.contactPerson || '',
          r.jobTitle || '',
          r.personalBusinessEmail || '',
          r.sourceUrl || '',
        ])
      );
      await copyTextToClipboard(tsv);
      showToast('Copied all 14 columns for Excel!');
    });

    const csvBtn = mkEl('button', 'btn ext-extra-export-btn', 'CSV');
    csvBtn.type = 'button';
    csvBtn.addEventListener('click', () => {
      const headers = [
        'Name',
        'Website',
        'Business Email',
        'Phone Number',
        'Address',
        'City, State, Country',
        'Industry',
        'Company Size',
        'LinkedIn URL',
        'Facebook URL',
        'Contact Person',
        'Job Title',
        'Personal Business Email',
        'Source URL',
      ];
      const esc = (v) => (/[",\n\r]/.test(String(v || '')) ? `"${String(v).replace(/"/g, '""')}"` : String(v || ''));
      const csv = [
        headers.join(','),
        ...visible.map((r) =>
          [
            r.entityName,
            r.website,
            r.businessEmail,
            stripPlusPhone(r.phoneNumber || ''),
            r.address,
            r.cityStateCountry,
            r.industry,
            r.companySize,
            r.linkedInUrl,
            r.facebookUrl,
            r.contactPerson,
            r.jobTitle,
            r.personalBusinessEmail,
            r.sourceUrl,
          ]
            .map(esc)
            .join(',')
        ),
      ].join('\n');
      downloadFile('linkedin-mail-hunter.csv', csv, 'text/csv');
    });

    const txtBtn = mkEl('button', 'btn btn-amber ext-extra-export-btn', 'TXT');
    txtBtn.type = 'button';
    txtBtn.addEventListener('click', () => {
      const txt = visible
        .map(
          (r) =>
            `${r.entityName || r.inputUrl}\nWebsite: ${r.website || 'Not Found'}\nBusiness Email: ${r.businessEmail || 'Not Found'}\nPhone: ${stripPlusPhone(r.phoneNumber || '') || 'Not Found'}\nLocation: ${r.cityStateCountry || 'Not Found'}\nContact: ${r.contactPerson || 'Not Found'} (${r.jobTitle || '—'})\nPersonal Email: ${r.personalBusinessEmail || 'Not Found'}\nSource: ${r.sourceUrl || r.inputUrl}\n`
        )
        .join('\n---\n\n');
      downloadFile('linkedin-mail-hunter.txt', txt, 'text/plain;charset=utf-8');
    });

    const xlsxBtn = mkEl('button', 'btn btn-cyan ext-extra-export-btn', 'Excel (.xlsx)');
    xlsxBtn.type = 'button';
    xlsxBtn.addEventListener('click', () => {
      const headers = [
        'Name', 'Website', 'Business Email', 'Phone Number', 'Address', 'City, State, Country',
        'Industry', 'Company Size', 'LinkedIn URL', 'Facebook URL', 'Contact Person', 'Job Title',
        'Personal Business Email', 'Source URL',
      ];
      const rows = visible.map((r) => [
        r.entityName || '', r.website || '', r.businessEmail || '', stripPlusPhone(r.phoneNumber || ''),
        r.address || '', r.cityStateCountry || '', r.industry || '', r.companySize || '',
        r.linkedInUrl || '', r.facebookUrl || '', r.contactPerson || '', r.jobTitle || '',
        r.personalBusinessEmail || '', r.sourceUrl || '',
      ]);
      const bytes = buildXlsxBytes('LinkedInLeads', headers, rows);
      const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const u = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = u;
      a.download = 'linkedin-mail-hunter.xlsx';
      a.click();
      setTimeout(() => URL.revokeObjectURL(u), 1000);
    });

    const saveBtn = mkEl('button', 'btn btn-success ext-extra-save-btn', 'Save to Workspace');
    saveBtn.type = 'button';
    saveBtn.addEventListener('click', async () => {
      await saveRecords(
        visible.map((r) => ({
          title: r.entityName || r.contactPerson || r.inputUrl,
          url: r.website || r.linkedInUrl || r.facebookUrl || r.inputUrl,
          sourceUrl: r.sourceUrl || r.inputUrl,
          category: 'Business Research',
          verificationStatus: r.businessEmail || r.personalBusinessEmail ? 'Verified' : 'Partial',
          tags: ['linkedin-mail-hunter', r.industry || 'social'].filter(Boolean),
          notes: [
            r.businessEmail ? `Business Email: ${r.businessEmail}` : '',
            r.personalBusinessEmail ? `Personal Email: ${r.personalBusinessEmail}` : '',
            r.phoneNumber ? `Phone: ${stripPlusPhone(r.phoneNumber)}` : '',
          ]
            .filter(Boolean)
            .join(' | '),
        }))
      );
      await refreshData();
      showToast(`Saved ${visible.length} profile(s) to Workspace!`);
    });

    actBtns.append(copyEmailsBtn, copyExcelBtn, csvBtn, xlsxBtn, txtBtn, saveBtn);
    toolbar.append(countEl, actBtns);
    outputWrap.appendChild(toolbar);

    const filterBar = mkEl('div', 'ext-extra-filter-bar');
    const filterInput = mkEl('input', 'input');
    filterInput.type = 'search';
    filterInput.value = filterText;
    filterInput.placeholder = 'Filter extracted profiles by name, email, website, or industry...';
    filterInput.addEventListener('input', () => {
      filterText = filterInput.value;
      renderResults();
    });
    filterBar.appendChild(filterInput);
    outputWrap.appendChild(filterBar);

    for (const item of visible) {
      const card = mkEl('div', 'ext-result-card');
      card.style.padding = '14px';
      card.style.display = 'flex';
      card.style.flexDirection = 'column';
      card.style.gap = '10px';

      const hdr = mkEl('div');
      hdr.style.display = 'flex';
      hdr.style.justifyContent = 'space-between';
      hdr.style.alignItems = 'center';
      hdr.style.gap = '8px';
      hdr.style.borderBottom = '1px solid var(--border)';
      hdr.style.paddingBottom = '8px';

      const titleCol = mkEl('div');
      const nameEl = mkEl('div', '', item.entityName || 'Extracted Profile');
      nameEl.style.fontWeight = '800';
      nameEl.style.fontSize = '14px';
      const urlSub = mkEl('div', '', item.inputUrl);
      urlSub.style.fontSize = '11px';
      urlSub.style.color = 'var(--text-muted)';
      urlSub.style.wordBreak = 'break-all';
      titleCol.append(nameEl, urlSub);
      hdr.appendChild(titleCol);

      if (item.allEmails?.length) {
        const cAll = mkEl('button', 'btn btn-indigo', `Copy ${item.allEmails.length} Email(s)`);
        cAll.type = 'button';
        cAll.style.fontSize = '11px';
        cAll.addEventListener('click', async () => {
          await copyTextToClipboard(item.allEmails.join('\n'));
          showToast('Copied profile emails!');
        });
        hdr.appendChild(cAll);
      }
      card.appendChild(hdr);

      if (item.error) {
        const errBox = mkEl('div', 'ext-status-banner', item.error);
        errBox.style.color = '#dc2626';
        card.appendChild(errBox);
      }

      if (item.allEmails?.length) {
        const emWrap = mkEl('div');
        emWrap.style.display = 'flex';
        emWrap.style.flexWrap = 'wrap';
        emWrap.style.gap = '6px';
        for (const em of item.allEmails) {
          const pill = mkEl('button', 'btn', em);
          pill.type = 'button';
          pill.style.fontSize = '11px';
          pill.style.fontFamily = 'ui-monospace, monospace';
          pill.style.padding = '4px 8px';
          pill.addEventListener('click', async () => {
            await copyTextToClipboard(em);
            showToast(`Copied ${em}`);
          });
          emWrap.appendChild(pill);
        }
        card.appendChild(emWrap);
      }

      const grid = mkEl('div');
      grid.style.display = 'grid';
      grid.style.gridTemplateColumns = 'repeat(auto-fit, minmax(260px, 1fr))';
      grid.style.gap = '8px';

      for (const f of LINKEDIN_FIELDS) {
        const rawVal = String(item[f.key] || '').trim();
        const formatPhone = (val) => (getSettings?.()?.featureToggles?.stripPlusFromPhoneCopy !== false ? stripPlusPhone(val) : val);
        const copyVal = f.isPhone ? formatPhone(rawVal) : rawVal;

        const row = mkEl('div');
        row.style.display = 'flex';
        row.style.justifyContent = 'space-between';
        row.style.alignItems = 'flex-start';
        row.style.gap = '8px';
        row.style.padding = '8px 10px';
        row.style.border = '1px solid var(--border)';
        row.style.borderRadius = '8px';

        const left = mkEl('div');
        left.style.minWidth = '0';
        const fLbl = mkEl('div', '', `${f.label} (${f.subtitle})`);
        fLbl.style.fontSize = '11px';
        fLbl.style.fontWeight = '700';
        fLbl.style.color = 'var(--text-secondary)';

        if (rawVal) {
          if (f.isUrl) {
            const a = mkEl('a', '', rawVal);
            a.href = rawVal;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            a.style.fontSize = '12px';
            a.style.color = 'var(--accent)';
            a.style.wordBreak = 'break-all';
            left.append(fLbl, a);
          } else {
            const valEl = mkEl('div', '', rawVal);
            valEl.style.fontSize = '12px';
            valEl.style.fontWeight = '600';
            valEl.style.wordBreak = 'break-word';
            left.append(fLbl, valEl);
          }
          const copyBtn = mkEl('button', 'btn', 'Copy');
          copyBtn.type = 'button';
          copyBtn.style.padding = '3px 8px';
          copyBtn.style.fontSize = '11px';
          copyBtn.style.flexShrink = '0';
          copyBtn.addEventListener('click', async () => {
            await copyTextToClipboard(copyVal);
            showToast(f.isPhone ? `Copied phone: ${copyVal}` : `Copied ${f.label}`);
          });
          row.append(left, copyBtn);
        } else {
          const emptyEl = mkEl('div', '', 'Not exposed publicly');
          emptyEl.style.fontSize = '11px';
          emptyEl.style.color = 'var(--text-muted)';
          left.append(fLbl, emptyEl);
          row.appendChild(left);
        }
        grid.appendChild(row);
      }

      card.appendChild(grid);

      if (item.notes?.length) {
        const noteEl = mkEl('div', '', item.notes.join(' '));
        noteEl.style.fontSize = '11px';
        noteEl.style.color = '#d97706';
        card.appendChild(noteEl);
      }

      outputWrap.appendChild(card);
    }
  }

  let stopRequestedLi = false;
  const stopLiBtn = mkEl('button', 'btn btn-danger', 'Stop');
  stopLiBtn.type = 'button';
  stopLiBtn.style.display = 'none';
  stopLiBtn.addEventListener('click', () => {
    stopRequestedLi = true;
    stopLiBtn.disabled = true;
  });
  runRow.appendChild(stopLiBtn);

  runBtn.addEventListener('click', async () => {
    const rawUrls = ta.value
      .split(/[\r\n,\t]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const urls = Array.from(new Set(rawUrls));
    if (!urls.length) {
      showToast('Enter at least one LinkedIn or Facebook URL.');
      return;
    }
    stopRequestedLi = false;
    runBtn.disabled = true;
    runBtn.textContent = 'Hunting...';
    stopLiBtn.style.display = 'inline-flex';
    stopLiBtn.disabled = false;
    statusBanner.textContent = `Scanning ${urls.length} LinkedIn/Facebook URL(s) and resolving company domains...`;
    liProgressWrap.style.display = 'flex';
    liProgressLbl.textContent = `Scanning 0 / ${urls.length} profile(s)...`;
    liProgressPct.textContent = '5%';
    liProgressFill.style.width = '5%';
    results = [];
    try {
      await executeToolWithGuard(tool.id, async () => {
        const chunkSize = 5;
        for (let i = 0; i < urls.length && !stopRequestedLi; i += chunkSize) {
          const chunk = urls.slice(i, i + chunkSize);
          const resp = await sendBgMessage({
            action: 'HUNT_LINKEDIN_MAIL',
            toolId: tool.id,
            urls: chunk,
          });
          const chunkRes = Array.isArray(resp?.results) ? resp.results : [];
          results = results.concat(chunkRes);
          const done = Math.min(i + chunk.length, urls.length);
          const pct = Math.min(99, Math.round((done / urls.length) * 100));
          liProgressPct.textContent = `${pct}%`;
          liProgressFill.style.width = `${pct}%`;
          liProgressLbl.textContent = `Scanning ${done} / ${urls.length} profile(s)...`;
          renderResults();
        }
        liProgressPct.textContent = '100%';
        liProgressFill.style.width = '100%';
        liProgressLbl.textContent = stopRequestedLi ? 'Stopped (partial results kept)' : 'Profile hunt complete';
        const totalEmails = results.reduce((sum, r) => sum + (r.allEmails?.length || 0), 0);
        const s = typeof getSettings === 'function' ? getSettings() : null;
        if ((s?.automation?.autoSaveResults || s?.general?.autoSaveResults) && results.length > 0 && saveRecords) {
          await saveRecords(
            results.slice(0, 100).map((r) => ({
              title: r.entityName || r.contactPerson || r.inputUrl,
              url: r.website || r.linkedInUrl || r.facebookUrl || r.inputUrl,
              sourceUrl: r.sourceUrl || r.inputUrl,
              category: 'Business Research',
              verificationStatus: r.businessEmail || r.personalBusinessEmail ? 'Verified' : 'Partial',
              tags: ['linkedin-mail-hunter', r.industry || 'social'].filter(Boolean),
            }))
          );
        }
        await recordToolExecution(tool.id, `Hunted ${results.length} LinkedIn/FB URL(s), ${totalEmails} email(s)`);
        await refreshData();
        statusBanner.textContent = `${stopRequestedLi ? 'Stopped — ' : 'Completed: '}${results.length} of ${urls.length} profile(s) scanned, ${totalEmails} email(s) found.`;
        renderResults();
      });
    } catch (err) {
      liProgressWrap.style.display = 'none';
      statusBanner.textContent = err?.message || 'Hunt failed.';
      showToast(err?.message || 'Hunt failed.');
    } finally {
      runBtn.disabled = false;
      runBtn.textContent = 'Hunt Email & Details';
      stopLiBtn.style.display = 'none';
      setTimeout(() => {
        liProgressWrap.style.display = 'none';
      }, 1500);
    }
  });

  const basicHost = mkEl('div');
  basicHost.style.display = 'flex';
  basicHost.style.flexDirection = 'column';
  basicHost.style.gap = '12px';
  basicHost.append(topCard, statusBanner, outputWrap);

  await mountDualModeSwitcher({
    host: body,
    toolId: tool.id,
    basicContainer: basicHost,
    getSettings,
    getInitialInput: () => ta.value.trim(),
    executeToolWithGuard,
    recordToolExecution,
    saveRecords,
    refreshData,
    showToast,
    copyTextToClipboard,
    downloadFile,
  });
}

async function mountNicheMailHunterUI({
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
  let selectedDomains = new Set(['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com']);
  let report = null;
  let filterSearch = '';
  let filterDomain = 'all';
  let filterPlatform = 'all';
  let stopRequested = false;

  // Inject scoped neon cosmic theme styles once (strictly isolated to .mh-neon-root)
  if (!document.getElementById('mh-neon-styles')) {
    const styleEl = document.createElement('style');
    styleEl.id = 'mh-neon-styles';
    styleEl.textContent = `
      .mh-neon-root {
        position: relative;
        display: flex;
        flex-direction: column;
        gap: 14px;
        padding: 16px;
        border-radius: 18px;
        color: #f0f6ff;
        background:
          radial-gradient(ellipse 75% 40% at 15% 0%, rgba(0, 210, 255, 0.16), transparent 65%),
          radial-gradient(ellipse 65% 45% at 88% 8%, rgba(168, 85, 247, 0.22), transparent 65%),
          radial-gradient(ellipse 70% 45% at 50% 100%, rgba(14, 165, 233, 0.14), transparent 70%),
          linear-gradient(180deg, #04081a 0%, #070d26 52%, #06091f 100%);
        border: 1px solid rgba(56, 189, 248, 0.28);
        box-shadow: 0 18px 42px rgba(2, 6, 23, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.06);
        overflow: hidden;
      }
      .mh-neon-header {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 2px 2px 4px;
      }
      .mh-neon-logo {
        width: 48px;
        height: 48px;
        flex-shrink: 0;
        border-radius: 14px;
        display: flex;
        align-items: center;
        justify-content: center;
        background: linear-gradient(135deg, rgba(0, 180, 255, 0.22), rgba(168, 85, 247, 0.28));
        border: 1px solid rgba(34, 211, 238, 0.45);
        box-shadow: 0 0 22px rgba(0, 210, 255, 0.32), inset 0 1px 0 rgba(255,255,255,0.2);
      }
      .mh-neon-title {
        font-size: 21px;
        font-weight: 800;
        line-height: 1.15;
        letter-spacing: -0.02em;
        color: #ffffff;
      }
      .mh-neon-title .mh-cyan {
        background: linear-gradient(90deg, #22d3ee 0%, #0ea5e9 55%, #38bdf8 100%);
        -webkit-background-clip: text;
        background-clip: text;
        color: transparent;
      }
      .mh-neon-subtitle {
        font-size: 12px;
        color: #b7d0f6;
        margin-top: 2px;
      }
      .mh-neon-root .ai-dual-wrapper {
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      .mh-neon-root .ai-mode-columns-bar {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 6px;
        padding: 5px;
        border-radius: 999px;
        background: rgba(6, 13, 38, 0.9);
        border: 1px solid rgba(99, 102, 241, 0.45);
        box-shadow: 0 0 18px rgba(59, 130, 246, 0.2), inset 0 1px 8px rgba(0,0,0,0.5);
      }
      .mh-neon-root .ai-mode-col-btn {
        border: none;
        border-radius: 999px;
        padding: 10px 14px;
        font-size: 13px;
        font-weight: 700;
        color: #cbd5e1;
        background: transparent;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 7px;
        transition: all 0.2s ease;
      }
      .mh-neon-root .ai-mode-col-btn:first-child::before {
        content: '⚡';
        font-size: 13px;
      }
      .mh-neon-root .ai-mode-col-btn:last-child::before {
        content: '🤖';
        font-size: 13px;
      }
      .mh-neon-root .ai-mode-col-btn.is-active:first-child {
        color: #ffffff;
        background: linear-gradient(90deg, #00e5ff 0%, #0ea5e9 52%, #2563eb 100%);
        box-shadow: 0 0 22px rgba(0, 210, 255, 0.52), inset 0 1px 0 rgba(255,255,255,0.4);
      }
      .mh-neon-root .ai-mode-col-btn.is-active:last-child {
        color: #ffffff;
        background: linear-gradient(90deg, #7c3aed 0%, #a855f7 52%, #ec4899 100%);
        box-shadow: 0 0 22px rgba(168, 85, 247, 0.52), inset 0 1px 0 rgba(255,255,255,0.35);
      }
      .mh-neon-border-wrap {
        padding: 1.5px;
        border-radius: 18px;
        background: linear-gradient(135deg, rgba(34, 211, 238, 0.85) 0%, rgba(59, 130, 246, 0.65) 45%, rgba(168, 85, 247, 0.85) 100%);
        box-shadow: 0 0 26px rgba(14, 165, 233, 0.16), 0 0 30px rgba(168, 85, 247, 0.12);
      }
      .mh-neon-card {
        background: linear-gradient(180deg, rgba(8, 17, 46, 0.96) 0%, rgba(5, 11, 31, 0.98) 100%);
        border-radius: 16.5px;
        padding: 16px;
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      .mh-neon-card-head {
        display: flex;
        align-items: center;
        gap: 11px;
        padding-bottom: 12px;
        position: relative;
      }
      .mh-neon-card-head::after {
        content: '';
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        height: 2px;
        border-radius: 2px;
        background: linear-gradient(90deg, #00e5ff 0%, #3b82f6 55%, #a855f7 100%);
        box-shadow: 0 0 10px rgba(34, 211, 238, 0.55);
      }
      .mh-neon-icon-badge {
        width: 38px;
        height: 38px;
        flex-shrink: 0;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        background: radial-gradient(circle at 30% 30%, rgba(168, 85, 247, 0.35), rgba(59, 130, 246, 0.18));
        border: 1px solid rgba(168, 85, 247, 0.55);
        box-shadow: 0 0 16px rgba(168, 85, 247, 0.35);
      }
      .mh-neon-icon-badge.is-blue {
        background: radial-gradient(circle at 30% 30%, rgba(14, 165, 233, 0.4), rgba(37, 99, 235, 0.2));
        border-color: rgba(56, 189, 248, 0.55);
        box-shadow: 0 0 16px rgba(14, 165, 233, 0.38);
      }
      .mh-neon-step-row {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .mh-neon-step-badge {
        width: 24px;
        height: 24px;
        flex-shrink: 0;
        border-radius: 50%;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: 12px;
        font-weight: 800;
        color: #ffffff;
        background: linear-gradient(135deg, #22d3ee 0%, #2563eb 100%);
        box-shadow: 0 0 12px rgba(34, 211, 238, 0.45);
      }
      .mh-neon-step-label {
        font-size: 12.5px;
        font-weight: 700;
        color: #f8fafc;
      }
      .mh-neon-step-hint {
        font-size: 11px;
        font-weight: 400;
        color: #93b4e8;
      }
      .mh-neon-ta-wrap {
        position: relative;
      }
      .mh-neon-root .mh-neon-textarea {
        width: 100%;
        min-height: 78px;
        padding: 10px 12px 26px;
        border-radius: 12px;
        border: 1px solid rgba(96, 165, 250, 0.42);
        background: rgba(4, 10, 29, 0.92);
        color: #f0f6ff;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 12px;
        line-height: 1.5;
        resize: vertical;
        outline: none;
        box-sizing: border-box;
        transition: border-color 0.2s ease, box-shadow 0.2s ease;
      }
      .mh-neon-root .mh-neon-textarea::placeholder {
        color: rgba(148, 179, 224, 0.55);
      }
      .mh-neon-root .mh-neon-textarea:focus {
        border-color: #22d3ee;
        box-shadow: 0 0 0 2px rgba(34, 211, 238, 0.18), 0 0 16px rgba(34, 211, 238, 0.2);
      }
      .mh-neon-counter {
        position: absolute;
        right: 10px;
        bottom: 7px;
        font-size: 10.5px;
        font-weight: 700;
        color: #bae6fd;
        pointer-events: none;
      }
      .mh-neon-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .mh-neon-chip {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 5px 10px;
        border-radius: 999px;
        font-size: 11px;
        font-weight: 600;
        color: #e2eeff;
        background: rgba(10, 22, 56, 0.85);
        border: 1px solid rgba(96, 165, 250, 0.45);
        cursor: pointer;
        transition: all 0.18s ease;
      }
      .mh-neon-chip:hover {
        border-color: #22d3ee;
        background: rgba(14, 165, 233, 0.22);
        box-shadow: 0 0 12px rgba(34, 211, 238, 0.28);
      }
      .mh-neon-chip.is-selected {
        color: #ffffff;
        background: linear-gradient(90deg, rgba(0, 210, 255, 0.32), rgba(139, 92, 246, 0.38));
        border-color: #22d3ee;
        box-shadow: 0 0 14px rgba(34, 211, 238, 0.35);
      }
      .mh-neon-root .mh-neon-select,
      .mh-neon-root .mh-neon-input {
        width: 100%;
        padding: 7px 10px;
        border-radius: 10px;
        border: 1px solid rgba(96, 165, 250, 0.38);
        background: rgba(4, 10, 29, 0.92);
        color: #f0f6ff;
        font-size: 12px;
        box-sizing: border-box;
      }
      .mh-neon-root .mh-neon-select:focus,
      .mh-neon-root .mh-neon-input:focus {
        outline: none;
        border-color: #22d3ee;
        box-shadow: 0 0 0 2px rgba(34, 211, 238, 0.18);
      }
      .mh-neon-details {
        border-radius: 12px;
        border: 1px solid rgba(99, 102, 241, 0.38);
        background: rgba(4, 10, 30, 0.72);
        padding: 9px 12px;
      }
      .mh-neon-details summary {
        list-style: none;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 12px;
        font-weight: 700;
        color: #e2eeff;
      }
      .mh-neon-details summary::-webkit-details-marker {
        display: none;
      }
      .mh-neon-details-body {
        margin-top: 10px;
        display: flex;
        flex-direction: column;
        gap: 9px;
      }
      .mh-neon-prov-label {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 5px 8px;
        border-radius: 8px;
        border: 1px solid rgba(96, 165, 250, 0.28);
        background: rgba(11, 22, 54, 0.78);
        color: #dbeafe;
        font-size: 11px;
        cursor: pointer;
      }
      .mh-neon-prov-label:hover {
        border-color: rgba(34, 211, 238, 0.65);
      }
      .mh-neon-query-box {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 10.5px;
        color: #7dd3fc;
        background: rgba(2, 6, 23, 0.75);
        border: 1px solid rgba(56, 189, 248, 0.28);
        border-radius: 9px;
        padding: 7px 10px;
        word-break: break-all;
      }
      .mh-neon-cta {
        flex: 1;
        min-height: 44px;
        border: none;
        border-radius: 999px;
        padding: 11px 22px;
        font-size: 15px;
        font-weight: 800;
        letter-spacing: 0.01em;
        color: #ffffff;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        background: linear-gradient(90deg, #00f5ff 0%, #0ea5e9 34%, #6366f1 68%, #ec4899 100%);
        box-shadow: 0 0 26px rgba(14, 165, 233, 0.42), 0 0 26px rgba(217, 70, 239, 0.34), inset 0 1px 0 rgba(255,255,255,0.45);
        transition: transform 0.16s ease, filter 0.16s ease;
      }
      .mh-neon-cta:hover:not(:disabled) {
        transform: translateY(-1px);
        filter: brightness(1.08);
      }
      .mh-neon-cta:disabled {
        opacity: 0.7;
        cursor: not-allowed;
      }
      .mh-neon-sec-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
      }
      .mh-neon-sec-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 7px;
        padding: 9px 12px;
        border-radius: 999px;
        font-size: 12.5px;
        font-weight: 700;
        color: #e2eeff;
        background: rgba(8, 17, 45, 0.9);
        border: 1px solid rgba(96, 165, 250, 0.48);
        cursor: pointer;
        transition: all 0.18s ease;
      }
      .mh-neon-sec-btn:hover {
        border-color: #38bdf8;
        background: rgba(14, 165, 233, 0.18);
        box-shadow: 0 0 14px rgba(56, 189, 248, 0.25);
      }
      .mh-neon-sec-btn.is-danger:hover {
        border-color: #f43f5e;
        background: rgba(244, 63, 94, 0.16);
        color: #fecdd3;
      }
      .mh-neon-root .ext-progress-wrap {
        background: rgba(4, 10, 30, 0.85);
        border: 1px solid rgba(56, 189, 248, 0.35);
        border-radius: 12px;
        padding: 10px 12px;
        color: #e0f2fe;
      }
      .mh-neon-root .progress-track {
        background: rgba(30, 41, 59, 0.8);
      }
      .mh-neon-root .progress-fill {
        background: linear-gradient(90deg, #00f5ff 0%, #3b82f6 50%, #c026d3 100%);
      }
      .mh-neon-status {
        font-size: 11.5px;
        color: #bae6fd;
        background: rgba(6, 14, 38, 0.8);
        border: 1px solid rgba(56, 189, 248, 0.28);
        border-radius: 10px;
        padding: 8px 12px;
      }
      .mh-neon-total-badge {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 5px 12px;
        border-radius: 999px;
        font-size: 11.5px;
        font-weight: 700;
        color: #7dd3fc;
        background: rgba(8, 22, 54, 0.95);
        border: 1px solid rgba(34, 211, 238, 0.55);
        box-shadow: 0 0 12px rgba(34, 211, 238, 0.2);
        white-space: nowrap;
      }
      .mh-neon-empty {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 18px;
        padding: 18px 14px;
        border-radius: 14px;
        border: 1px solid rgba(56, 189, 248, 0.28);
        background: linear-gradient(135deg, rgba(6, 15, 42, 0.9), rgba(11, 18, 52, 0.85));
        flex-wrap: wrap;
      }
      .mh-neon-empty-title {
        font-size: 16px;
        font-weight: 800;
        color: #ffffff;
      }
      .mh-neon-empty-sub {
        font-size: 12px;
        color: #b7d0f6;
        margin-top: 3px;
      }
      .mh-neon-root .mh-neon-toolbar {
        background: rgba(7, 15, 40, 0.92);
        border: 1px solid rgba(56, 189, 248, 0.3);
        border-radius: 12px;
        color: #e0f2fe;
      }
      .mh-neon-root .table-wrap {
        border: 1px solid rgba(56, 189, 248, 0.3);
        border-radius: 12px;
        background: rgba(4, 10, 29, 0.94);
      }
      .mh-neon-root .table-wrap table {
        color: #e2eeff;
      }
      .mh-neon-root .table-wrap th {
        background: rgba(11, 25, 62, 0.96);
        color: #7dd3fc;
        border-bottom: 1px solid rgba(56, 189, 248, 0.35);
      }
      .mh-neon-root .table-wrap td {
        border-bottom: 1px solid rgba(56, 189, 248, 0.14);
        color: #e2eeff;
      }
      .mh-neon-root .ext-extra-filter-bar .input,
      .mh-neon-root .ext-extra-filter-bar .select {
        background: rgba(4, 10, 29, 0.92);
        color: #f0f6ff;
        border: 1px solid rgba(96, 165, 250, 0.38);
      }
      .mh-neon-root .btn-ghost-neon {
        background: rgba(10, 22, 56, 0.85);
        color: #e0f2fe;
        border: 1px solid rgba(96, 165, 250, 0.4);
      }
      .mh-neon-root .btn-ghost-neon:hover {
        border-color: #22d3ee;
        background: rgba(14, 165, 233, 0.22);
      }
    `;
    document.head.appendChild(styleEl);
  }

  const countLines = (val) =>
    String(val || '')
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean).length;

  const CHIP_ICON_SVGS = {
    Locksmith: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    Plumber: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#22d3ee" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>',
    Electrician: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#facc15" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    'Roofing Contractor': '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 10v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V10"/></svg>',
    Dentist: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#7dd3fc" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5.5c-1.5-1.5-4-2-5.5-.5S4.5 9.5 6 13c.7 1.6 1 4.5 2 6.5.5 1 1.5 1 2 0l1.5-3.5h1l1.5 3.5c.5 1 1.5 1 2 0 1-2 1.3-4.9 2-6.5 1.5-3.5 1-6.5-.5-8s-4-1-5.5.5z"/></svg>',
    'Real Estate Agent': '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#60a5fa" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M9 8h2M13 8h2M9 12h2M13 12h2M9 16h6"/></svg>',
    Restaurant: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3zm0 0v7"/></svg>',
    'Beauty Salon & Spa': '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/></svg>',
  };

  const neonRoot = mkEl('div', 'mh-neon-root');

  // Neon Header Strip
  const neonHeader = mkEl('div', 'mh-neon-header');
  const neonLogo = mkEl('div', 'mh-neon-logo');
  neonLogo.innerHTML = `<svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="2.5" y="6.5" width="18" height="13" rx="3" fill="url(#mhLogoGrad)" fill-opacity="0.92" stroke="#bae6fd" stroke-width="1.2"/>
    <path d="M3.5 8.5L11.5 14L19.5 8.5" stroke="#e0f2fe" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="20" cy="17.5" r="4.8" fill="#0c1e4a" stroke="#67e8f9" stroke-width="1.8"/>
    <path d="M23.5 21L26.2 23.8" stroke="#c084fc" stroke-width="2" stroke-linecap="round"/>
    <defs><linearGradient id="mhLogoGrad" x1="2" y1="6" x2="21" y2="20" gradientUnits="userSpaceOnUse"><stop stop-color="#22d3ee"/><stop offset="1" stop-color="#2563eb"/></linearGradient></defs>
  </svg>`;
  const neonHeadTxt = mkEl('div');
  const neonTitle = mkEl('div', 'mh-neon-title');
  neonTitle.innerHTML = `Mail <span class="mh-cyan">Hunter</span>`;
  const neonSub = mkEl('div', 'mh-neon-subtitle', 'Find & Extract Email Addresses Easily');
  neonHeadTxt.append(neonTitle, neonSub);
  neonHeader.append(neonLogo, neonHeadTxt);
  neonRoot.appendChild(neonHeader);
  body.appendChild(neonRoot);

  const formOuter = mkEl('div', 'mh-neon-border-wrap');
  const formCard = mkEl('div', 'mh-neon-card');

  const topHeader = mkEl('div', 'mh-neon-card-head');
  const topIcon = mkEl('div', 'mh-neon-icon-badge');
  topIcon.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#c084fc" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><line x1="12" y1="2" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="22"/><line x1="2" y1="12" x2="5" y2="12"/><line x1="19" y1="12" x2="22" y2="12"/></svg>`;
  const topTitleWrap = mkEl('div');
  const titleEl = mkEl('div', '', 'Targeted Niche & Personal Email Hunter');
  titleEl.style.fontWeight = '800';
  titleEl.style.fontSize = '14px';
  titleEl.style.color = '#ffffff';
  const titleSubEl = mkEl('div', '', '(Deep 100+ Page Search)');
  titleSubEl.style.fontSize = '11px';
  titleSubEl.style.color = '#b7d0f6';
  topTitleWrap.append(titleEl, titleSubEl);
  topHeader.append(topIcon, topTitleWrap);

  const twoCol = mkEl('div');
  twoCol.style.display = 'flex';
  twoCol.style.flexDirection = 'column';
  twoCol.style.gap = '12px';

  // Box 1: Niche Name (Single or Bulk)
  const nicheBox = mkEl('div');
  nicheBox.style.display = 'flex';
  nicheBox.style.flexDirection = 'column';
  nicheBox.style.gap = '8px';

  const nicheHead = mkEl('div', 'mh-neon-step-row');
  nicheHead.appendChild(mkEl('span', 'mh-neon-step-badge', '1'));
  const nicheLbl = mkEl('label', 'mh-neon-step-label');
  nicheLbl.innerHTML = `Niche Name(s) <span class="mh-neon-step-hint">(Single or Bulk — one per line, or Niche | City)</span>`;
  nicheHead.appendChild(nicheLbl);

  const nicheTaWrap = mkEl('div', 'mh-neon-ta-wrap');
  const nicheInput = mkEl('textarea', 'mh-neon-textarea');
  nicheInput.rows = 3;
  nicheInput.placeholder = 'Locksmith\nPlumber | Austin, TX\nDental Clinic';
  const nicheCounter = mkEl('span', 'mh-neon-counter', '0 Items');
  nicheTaWrap.append(nicheInput, nicheCounter);

  const presetWrap = mkEl('div', 'mh-neon-chips');
  const presetChips = [];
  const syncPresetChipStyles = () => {
    const activeSet = new Set(
      nicheInput.value
        .split(/\r?\n/)
        .map((l) => l.trim().toLowerCase())
        .filter(Boolean)
    );
    presetChips.forEach(({ p, chip }) => {
      chip.classList.toggle('is-selected', activeSet.has(p.toLowerCase()));
    });
    const nc = countLines(nicheInput.value);
    nicheCounter.textContent = `${nc} ${nc === 1 ? 'Item' : 'Items'}`;
  };
  for (const p of POPULAR_MAIL_NICHES.slice(0, 8)) {
    const chip = mkEl('button', 'mh-neon-chip');
    chip.type = 'button';
    chip.innerHTML = `${CHIP_ICON_SVGS[p] || ''}<span>${p}</span>`;
    chip.addEventListener('click', () => {
      const lines = nicheInput.value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const exists = lines.some((l) => l.toLowerCase() === p.toLowerCase());
      nicheInput.value = exists
        ? lines.filter((l) => l.toLowerCase() !== p.toLowerCase()).join('\n')
        : lines.length
        ? `${lines.join('\n')}\n${p}`
        : p;
      syncPresetChipStyles();
    });
    presetChips.push({ p, chip });
    presetWrap.appendChild(chip);
  }
  nicheBox.append(nicheHead, nicheTaWrap, presetWrap);

  // Box 2: City / State, Country + Platform + Search Depth
  const locBox = mkEl('div');
  locBox.style.display = 'flex';
  locBox.style.flexDirection = 'column';
  locBox.style.gap = '8px';

  const locHead = mkEl('div', 'mh-neon-step-row');
  locHead.appendChild(mkEl('span', 'mh-neon-step-badge', '2'));
  const locLbl = mkEl('label', 'mh-neon-step-label');
  locLbl.innerHTML = `City / State, Country Name(s) <span class="mh-neon-step-hint">(Optional, one per line)</span>`;
  locHead.appendChild(locLbl);

  const cityTaWrap = mkEl('div', 'mh-neon-ta-wrap');
  const cityInput = mkEl('textarea', 'mh-neon-textarea');
  cityInput.rows = 3;
  cityInput.placeholder = 'New York, United States\nAustin, Texas, USA';
  const cityCounter = mkEl('span', 'mh-neon-counter', '0 Items');
  cityTaWrap.append(cityInput, cityCounter);
  const syncCityCounter = () => {
    const cc = countLines(cityInput.value);
    cityCounter.textContent = `${cc} ${cc === 1 ? 'Item' : 'Items'}`;
  };

  const subSelectGrid = mkEl('div');
  subSelectGrid.style.display = 'grid';
  subSelectGrid.style.gridTemplateColumns = 'repeat(auto-fit, minmax(170px, 1fr))';
  subSelectGrid.style.gap = '8px';

  const platWrap = mkEl('div');
  platWrap.style.display = 'flex';
  platWrap.style.flexDirection = 'column';
  platWrap.style.gap = '4px';
  const platLbl = mkEl('label', '', 'Source Platform Scope');
  platLbl.style.fontSize = '11px';
  platLbl.style.color = '#93b4e8';
  const platSelect = mkEl('select', 'mh-neon-select');
  for (const sp of SOCIAL_SOURCE_PLATFORMS) {
    const opt = document.createElement('option');
    opt.value = sp.value;
    opt.textContent = sp.label;
    platSelect.appendChild(opt);
  }
  platWrap.append(platLbl, platSelect);

  const depthWrap = mkEl('div');
  depthWrap.style.display = 'flex';
  depthWrap.style.flexDirection = 'column';
  depthWrap.style.gap = '4px';
  const depthLbl = mkEl('label', '', 'Search Depth (Pages)');
  depthLbl.style.fontSize = '11px';
  depthLbl.style.color = '#93b4e8';
  const depthSelect = mkEl('select', 'mh-neon-select');
  [
    [50, '50 Search Pages'],
    [100, '100 Search Pages (Default)'],
    [150, '150 Search Pages'],
    [200, '200 Search Pages'],
  ].forEach(([val, lbl]) => {
    const opt = document.createElement('option');
    opt.value = String(val);
    opt.textContent = lbl;
    if (val === 100) opt.selected = true;
    depthSelect.appendChild(opt);
  });
  depthWrap.append(depthLbl, depthSelect);

  subSelectGrid.append(platWrap, depthWrap);
  locBox.append(locHead, cityTaWrap, subSelectGrid);
  twoCol.append(nicheBox, locBox);

  // Collapsible Box 3: Email Providers + Google Search Format Preview
  const provDetails = document.createElement('details');
  provDetails.className = 'mh-neon-details';
  const provSummary = document.createElement('summary');
  const provSumLeft = mkEl('span', 'mh-neon-step-row');
  provSumLeft.appendChild(mkEl('span', 'mh-neon-step-badge', '3'));
  const provLbl = mkEl('span', '', 'Personal Email Providers (4 selected)');
  provSumLeft.appendChild(provLbl);
  const provSumCaret = mkEl('span', '', 'Manage ▾');
  provSumCaret.style.fontSize = '11px';
  provSumCaret.style.color = '#7dd3fc';
  provSummary.append(provSumLeft, provSumCaret);

  const provBody = mkEl('div', 'mh-neon-details-body');

  const provQuick = mkEl('div');
  provQuick.style.display = 'flex';
  provQuick.style.gap = '6px';
  provQuick.style.flexWrap = 'wrap';

  const qPopBtn = mkEl('button', 'btn btn-ghost-neon', 'Popular');
  qPopBtn.type = 'button';
  qPopBtn.style.padding = '3px 9px';
  qPopBtn.style.fontSize = '11px';

  const qAllBtn = mkEl('button', 'btn btn-ghost-neon', `All (${PERSONAL_EMAIL_PROVIDERS.length})`);
  qAllBtn.type = 'button';
  qAllBtn.style.padding = '3px 9px';
  qAllBtn.style.fontSize = '11px';

  const qNoneBtn = mkEl('button', 'btn btn-ghost-neon', 'Uncheck All');
  qNoneBtn.type = 'button';
  qNoneBtn.style.padding = '3px 9px';
  qNoneBtn.style.fontSize = '11px';

  provQuick.append(qPopBtn, qAllBtn, qNoneBtn);

  const provGrid = mkEl('div');
  provGrid.style.display = 'grid';
  provGrid.style.gridTemplateColumns = 'repeat(auto-fill, minmax(145px, 1fr))';
  provGrid.style.gap = '6px';

  const renderProviderCheckboxes = () => {
    provGrid.innerHTML = '';
    const known = new Set(PERSONAL_EMAIL_PROVIDERS.map((p) => p.domain));
    const allList = [
      ...PERSONAL_EMAIL_PROVIDERS.map((p) => p.domain),
      ...Array.from(selectedDomains).filter((d) => !known.has(d)),
    ];
    for (const dom of allList) {
      const label = document.createElement('label');
      label.className = 'mh-neon-prov-label';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = selectedDomains.has(dom);
      cb.addEventListener('change', () => {
        if (cb.checked) selectedDomains.add(dom);
        else selectedDomains.delete(dom);
        provLbl.textContent = `Personal Email Providers (${selectedDomains.size} selected)`;
      });
      const txt = mkEl('span', '', `@${dom}`);
      label.append(cb, txt);
      provGrid.appendChild(label);
    }
    provLbl.textContent = `Personal Email Providers (${selectedDomains.size} selected)`;
  };

  qPopBtn.addEventListener('click', () => {
    selectedDomains = new Set(['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'icloud.com']);
    renderProviderCheckboxes();
  });
  qAllBtn.addEventListener('click', () => {
    selectedDomains = new Set(PERSONAL_EMAIL_PROVIDERS.map((p) => p.domain));
    renderProviderCheckboxes();
  });
  qNoneBtn.addEventListener('click', () => {
    selectedDomains = new Set();
    renderProviderCheckboxes();
  });
  renderProviderCheckboxes();

  const customRow = mkEl('div');
  customRow.style.display = 'flex';
  customRow.style.gap = '6px';
  const customInput = mkEl('input', 'mh-neon-input');
  customInput.type = 'text';
  customInput.placeholder = 'Add custom email domain (e.g. shaw.ca)...';
  const addDomBtn = mkEl('button', 'btn btn-ghost-neon', '+ Add Domain');
  addDomBtn.type = 'button';
  addDomBtn.style.whiteSpace = 'nowrap';
  addDomBtn.addEventListener('click', () => {
    const clean = customInput.value.trim().toLowerCase().replace(/^@+/, '');
    if (!/^[a-z0-9.-]+\.[a-z]{2,10}$/i.test(clean)) {
      showToast('Enter a valid email domain.');
      return;
    }
    selectedDomains.add(clean);
    customInput.value = '';
    renderProviderCheckboxes();
  });
  customRow.append(customInput, addDomBtn);

  const queryPreviewBox = mkEl('div', 'mh-neon-query-box');
  const updateQueryPreview = () => {
    const qNiche = nicheInput.value.trim() || 'locksmith';
    const qLoc = cityInput.value.trim() || 'New York, USA';
    const qDoms = selectedDomains.size ? Array.from(selectedDomains) : ['gmail.com'];
    const sample = buildMailHunterQueries(qNiche, qLoc, [qDoms[0]], platSelect.value)[0] || '';
    queryPreviewBox.textContent = `Google Search Format: ${sample}`;
  };

  provBody.append(provQuick, provGrid, customRow, queryPreviewBox);
  provDetails.append(provSummary, provBody);

  // Primary CTA row + Secondary Clear All / Example Data row
  const actionControls = mkEl('div');
  actionControls.style.display = 'flex';
  actionControls.style.gap = '8px';
  actionControls.style.alignItems = 'center';

  const setRunBtnLabel = (label) => {
    runBtn.innerHTML = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg><span>${label}</span><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>`;
  };
  const runBtn = document.createElement('button');
  runBtn.type = 'button';
  runBtn.className = 'mh-neon-cta';
  setRunBtnLabel('Start Hunting');

  const stopBtn = mkEl('button', 'mh-neon-sec-btn is-danger', 'Stop');
  stopBtn.type = 'button';
  stopBtn.style.display = 'none';
  stopBtn.style.flexShrink = '0';
  stopBtn.addEventListener('click', () => {
    stopRequested = true;
    stopBtn.disabled = true;
    stopBtn.textContent = 'Stopping...';
  });
  actionControls.append(runBtn, stopBtn);

  const secRow = mkEl('div', 'mh-neon-sec-row');
  const clearBtn = mkEl('button', 'mh-neon-sec-btn is-danger');
  clearBtn.type = 'button';
  clearBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg><span>Clear All</span>`;

  const exampleBtn = mkEl('button', 'mh-neon-sec-btn');
  exampleBtn.type = 'button';
  exampleBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg><span>Example Data</span>`;
  exampleBtn.addEventListener('click', () => {
    nicheInput.value = 'Locksmith\nPlumber\nDental Clinic';
    cityInput.value = 'New York, United States\nAustin, Texas, USA';
    syncPresetChipStyles();
    syncCityCounter();
    updateQueryPreview();
    statusBanner.textContent = 'Example data loaded. Click Start Hunting to begin extracting emails.';
  });
  secRow.append(clearBtn, exampleBtn);

  const progressWrap = mkEl('div', 'ext-progress-wrap');
  progressWrap.style.display = 'none';
  const progressHead = mkEl('div', 'ext-progress-head');
  const progressLbl = mkEl('span', '', 'Searching niche emails...');
  const progressPct = mkEl('span', 'ext-progress-pct', '0%');
  progressHead.append(progressLbl, progressPct);
  const progressTrack = mkEl('div', 'progress-track');
  const progressFill = mkEl('div', 'progress-fill');
  progressFill.style.width = '0%';
  progressTrack.appendChild(progressFill);
  progressWrap.append(progressHead, progressTrack);

  nicheInput.addEventListener('input', () => {
    syncPresetChipStyles();
    updateQueryPreview();
  });
  cityInput.addEventListener('input', () => {
    syncCityCounter();
    updateQueryPreview();
  });
  platSelect.addEventListener('change', updateQueryPreview);
  presetWrap.addEventListener('click', updateQueryPreview);
  provGrid.addEventListener('change', updateQueryPreview);
  provQuick.addEventListener('click', updateQueryPreview);
  addDomBtn.addEventListener('click', updateQueryPreview);
  updateQueryPreview();

  formCard.append(topHeader, twoCol, provDetails, actionControls, secRow, progressWrap);
  formOuter.appendChild(formCard);

  const statusBanner = mkEl('div', 'mh-neon-status', 'Enter Niche, City/Country, and click Start Hunting to extract email addresses.');

  // Neon Results Container (always visible with empty state when no report yet)
  const resultsOuter = mkEl('div', 'mh-neon-border-wrap');
  const resultsCard = mkEl('div', 'mh-neon-card');

  const resHead = mkEl('div', 'mh-neon-card-head');
  resHead.style.justifyContent = 'space-between';
  const resHeadLeft = mkEl('div');
  resHeadLeft.style.display = 'flex';
  resHeadLeft.style.alignItems = 'center';
  resHeadLeft.style.gap = '10px';
  const resIcon = mkEl('div', 'mh-neon-icon-badge is-blue');
  resIcon.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>`;
  const resTitleEl = mkEl('div', '', 'Results');
  resTitleEl.style.fontWeight = '800';
  resTitleEl.style.fontSize = '15px';
  resTitleEl.style.color = '#ffffff';
  resHeadLeft.append(resIcon, resTitleEl);

  const totalBadge = mkEl('div', 'mh-neon-total-badge');
  totalBadge.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#22d3ee" stroke-width="2.2"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg><span>Total: 0 Records</span>`;
  const setTotalRecords = (n) => {
    const sp = totalBadge.querySelector('span');
    if (sp) sp.textContent = `Total: ${n} Records`;
  };
  resHead.append(resHeadLeft, totalBadge);

  const emptyStateEl = mkEl('div', 'mh-neon-empty');
  emptyStateEl.innerHTML = `<svg width="108" height="74" viewBox="0 0 120 82" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <ellipse cx="58" cy="63" rx="46" ry="12" stroke="#a855f7" stroke-width="2.4" stroke-opacity="0.85"/>
    <ellipse cx="58" cy="63" rx="34" ry="8" stroke="#22d3ee" stroke-width="1.6" stroke-opacity="0.65"/>
    <rect x="24" y="24" width="54" height="36" rx="7" fill="url(#mhEnvFill)" stroke="#7dd3fc" stroke-width="1.6"/>
    <path d="M26 27L51 45L76 27" stroke="#e0f2fe" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="76" cy="27" r="15" fill="#0f2559" stroke="#38bdf8" stroke-width="2"/>
    <text x="76" y="34" text-anchor="middle" fill="#e0f2fe" font-size="19" font-weight="800" font-family="system-ui, sans-serif">@</text>
    <circle cx="16" cy="30" r="2.2" fill="#38bdf8"/>
    <circle cx="99" cy="40" r="2" fill="#c084fc"/>
    <circle cx="34" cy="14" r="1.8" fill="#67e8f9"/>
    <defs><linearGradient id="mhEnvFill" x1="24" y1="24" x2="78" y2="60" gradientUnits="userSpaceOnUse"><stop stop-color="#38bdf8"/><stop offset="1" stop-color="#2563eb"/></linearGradient></defs>
  </svg>
  <div>
    <div class="mh-neon-empty-title">No Results Yet</div>
    <div class="mh-neon-empty-sub">Start hunting to find email addresses</div>
  </div>`;

  // Persistent results structure so typing inside filter input NEVER destroys focus
  const resultsWrap = mkEl('div');
  resultsWrap.style.display = 'none';
  resultsWrap.style.flexDirection = 'column';
  resultsWrap.style.gap = '10px';

  const warnBox = mkEl('div', 'mh-neon-status');
  warnBox.style.color = '#fbbf24';
  warnBox.style.borderColor = 'rgba(251, 191, 36, 0.4)';
  warnBox.style.display = 'none';

  const toolbar = mkEl('div', 'mh-neon-toolbar');
  toolbar.style.padding = '10px 12px';
  toolbar.style.display = 'flex';
  toolbar.style.justifyContent = 'space-between';
  toolbar.style.alignItems = 'center';
  toolbar.style.gap = '8px';
  toolbar.style.flexWrap = 'wrap';

  const countEl = mkEl('div', '', '');
  countEl.style.fontWeight = '700';
  countEl.style.fontSize = '12px';

  const actBtns = mkEl('div');
  actBtns.style.display = 'flex';
  actBtns.style.gap = '6px';
  actBtns.style.flexWrap = 'wrap';

  const copyEmailsBtn = mkEl('button', 'btn btn-indigo', 'Copy All Emails');
  const copyExcelBtn = mkEl('button', 'btn btn-teal ext-extra-excel-btn', 'Copy for Excel (Email · City · Niche)');
  const csvBtn = mkEl('button', 'btn ext-extra-export-btn', 'CSV');
  const xlsxBtn = mkEl('button', 'btn btn-cyan ext-extra-export-btn', 'Excel (.xlsx)');
  const txtBtn = mkEl('button', 'btn btn-amber ext-extra-export-btn', 'TXT');
  const saveBtn = mkEl('button', 'btn btn-success ext-extra-save-btn', 'Save to Workspace');
  [copyEmailsBtn, copyExcelBtn, csvBtn, xlsxBtn, txtBtn, saveBtn].forEach((b) => {
    b.type = 'button';
  });
  actBtns.append(copyEmailsBtn, copyExcelBtn, csvBtn, xlsxBtn, txtBtn, saveBtn);
  toolbar.append(countEl, actBtns);

  const filterBar = mkEl('div', 'ext-extra-filter-bar');
  filterBar.style.display = 'flex';
  filterBar.style.gap = '8px';
  filterBar.style.flexWrap = 'wrap';

  const fSearch = mkEl('input', 'input');
  fSearch.type = 'search';
  fSearch.style.flex = '1';
  fSearch.style.minWidth = '200px';
  fSearch.placeholder = 'Filter emails, businesses, city, snippet, or URLs...';

  const fSelect = mkEl('select', 'select');
  fSelect.style.width = '180px';

  const fPlatSelect = mkEl('select', 'select');
  fPlatSelect.style.width = '165px';

  const fResetBtn = mkEl('button', 'btn', 'Reset Filters');
  fResetBtn.type = 'button';
  fResetBtn.style.fontSize = '11px';

  filterBar.append(fSearch, fSelect, fPlatSelect, fResetBtn);

  const tableHost = mkEl('div');
  resultsWrap.append(warnBox, toolbar, filterBar, tableHost);

  function getVisibleLeads() {
    if (!report) return [];
    const q = filterSearch.trim().toLowerCase();
    return (report.leads || []).filter((l) => {
      if (filterDomain !== 'all' && l.domain !== filterDomain) return false;
      if (filterPlatform !== 'all' && l.platform !== filterPlatform) return false;
      if (q) {
        const hay = `${l.email} ${l.city} ${l.niche} ${l.domain} ${l.platform} ${l.businessName} ${l.sourceUrl} ${l.snippet || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function syncFilterOptions() {
    const prevDom = filterDomain;
    fSelect.innerHTML = '';
    const allOpt = document.createElement('option');
    allOpt.value = 'all';
    allOpt.textContent = 'All Email Providers';
    fSelect.appendChild(allOpt);
    const domains = Array.from(new Set((report?.leads || []).map((l) => l.domain))).sort();
    for (const d of domains) {
      const opt = document.createElement('option');
      opt.value = d;
      opt.textContent = `@${d}`;
      fSelect.appendChild(opt);
    }
    fSelect.value = domains.includes(prevDom) ? prevDom : 'all';
    filterDomain = fSelect.value;

    const prevPlat = filterPlatform;
    fPlatSelect.innerHTML = '';
    const allPlatOpt = document.createElement('option');
    allPlatOpt.value = 'all';
    allPlatOpt.textContent = 'All Sources';
    fPlatSelect.appendChild(allPlatOpt);
    const platforms = Array.from(new Set((report?.leads || []).map((l) => l.platform))).sort();
    for (const p of platforms) {
      const opt = document.createElement('option');
      opt.value = p;
      opt.textContent = p;
      fPlatSelect.appendChild(opt);
    }
    fPlatSelect.value = platforms.includes(prevPlat) ? prevPlat : 'all';
    filterPlatform = fPlatSelect.value;
  }

  function renderFilteredTableOnly() {
    tableHost.innerHTML = '';
    if (!report) {
      resultsWrap.style.display = 'none';
      emptyStateEl.style.display = 'flex';
      setTotalRecords(0);
      return;
    }
    const totalLeads = report.leads?.length || 0;
    setTotalRecords(totalLeads);
    emptyStateEl.style.display = totalLeads === 0 && !report.warnings?.length ? 'flex' : 'none';
    resultsWrap.style.display = 'flex';

    if (report.warnings?.length) {
      warnBox.style.display = '';
      warnBox.textContent = report.warnings.join(' ');
    } else {
      warnBox.style.display = 'none';
    }

    const visible = getVisibleLeads();
    const pagesTxt = report.pagesScanned ? `${report.pagesScanned}/${report.totalPlannedPages || report.pagesScanned} Search Pages · ` : '';
    countEl.textContent = `Showing ${visible.length} of ${totalLeads} Email Lead(s) · ${pagesTxt}${report.sourcesChecked || 0} Sources Checked`;

    if (visible.length) {
      const tableWrap = mkEl('div', 'table-wrap');
      tableWrap.style.maxHeight = '380px';
      tableWrap.style.overflow = 'auto';
      const table = document.createElement('table');
      const thead = document.createElement('thead');
      const htr = document.createElement('tr');
      ['#', 'Email', 'City', 'Niche', 'Business / Source', 'Action'].forEach((h) => htr.appendChild(mkEl('th', '', h)));
      thead.appendChild(htr);

      const tbody = document.createElement('tbody');
      visible.forEach((lead, idx) => {
        const tr = document.createElement('tr');
        tr.appendChild(mkEl('td', '', String(idx + 1)));

        const tdEmail = mkEl('td', '', lead.email);
        tdEmail.style.fontFamily = 'ui-monospace, monospace';
        tdEmail.style.fontWeight = '600';
        tr.appendChild(tdEmail);

        tr.appendChild(mkEl('td', '', lead.city));
        tr.appendChild(mkEl('td', '', lead.niche));

        const tdSrc = document.createElement('td');
        const bizDiv = mkEl('div', '', lead.businessName || '');
        bizDiv.style.fontWeight = '600';
        const srcA = mkEl('a', '', `${lead.platform} · ${lead.sourceUrl}`);
        srcA.href = lead.sourceUrl;
        srcA.target = '_blank';
        srcA.rel = 'noopener noreferrer';
        srcA.style.fontSize = '11px';
        srcA.style.color = 'var(--accent)';
        tdSrc.append(bizDiv, srcA);
        tr.appendChild(tdSrc);

        const tdAct = document.createElement('td');
        const cBtn = mkEl('button', 'btn', 'Copy');
        cBtn.type = 'button';
        cBtn.style.padding = '3px 8px';
        cBtn.style.fontSize = '11px';
        cBtn.addEventListener('click', async () => {
          await copyTextToClipboard(lead.email);
          showToast(`Copied ${lead.email}`);
        });
        tdAct.appendChild(cBtn);
        tr.appendChild(tdAct);

        tbody.appendChild(tr);
      });

      table.append(thead, tbody);
      tableWrap.appendChild(table);
      tableHost.appendChild(tableWrap);
    } else if (totalLeads > 0) {
      const empty = mkEl('div', 'card', 'No leads match your current filter. Click Reset Filters to see all collected leads.');
      empty.style.padding = '16px';
      empty.style.textAlign = 'center';
      empty.style.color = 'var(--text-muted)';
      tableHost.appendChild(empty);
    }
  }

  fSearch.addEventListener('input', () => {
    filterSearch = fSearch.value;
    renderFilteredTableOnly();
  });
  fSelect.addEventListener('change', () => {
    filterDomain = fSelect.value;
    renderFilteredTableOnly();
  });
  fPlatSelect.addEventListener('change', () => {
    filterPlatform = fPlatSelect.value;
    renderFilteredTableOnly();
  });
  fResetBtn.addEventListener('click', () => {
    filterSearch = '';
    filterDomain = 'all';
    filterPlatform = 'all';
    fSearch.value = '';
    fSelect.value = 'all';
    fPlatSelect.value = 'all';
    renderFilteredTableOnly();
  });

  copyEmailsBtn.addEventListener('click', async () => {
    const list = getVisibleLeads().map((l) => l.email);
    if (!list.length) return showToast('No emails to copy.');
    await copyTextToClipboard(list.join('\n'));
    showToast(`Copied ${list.length} email(s)!`);
  });

  copyExcelBtn.addEventListener('click', async () => {
    const visible = getVisibleLeads();
    if (!visible.length) return showToast('No rows to copy.');
    const tsv = toExcelTsv(['Email', 'City', 'Niche'], visible.map((l) => [l.email, l.city, l.niche]));
    await copyTextToClipboard(tsv);
    showToast('Copied Email, City & Niche columns for Excel!');
  });

  csvBtn.addEventListener('click', () => {
    const visible = getVisibleLeads();
    if (!visible.length) return showToast('No emails to export.');
    const esc = (v) => (/[",\n\r]/.test(String(v || '')) ? `"${String(v).replace(/"/g, '""')}"` : String(v || ''));
    const csv = [
      'Email,City,Niche,Domain,Business,Source URL',
      ...visible.map((l) => [l.email, l.city, l.niche, l.domain, l.businessName, l.sourceUrl].map(esc).join(',')),
    ].join('\n');
    downloadFile('mail-hunter-leads.csv', csv, 'text/csv');
  });

  txtBtn.addEventListener('click', () => {
    const visible = getVisibleLeads();
    if (!visible.length) return showToast('No emails to export.');
    const txt = visible.map((l) => `${l.email}\t${l.city}\t${l.niche}\t${l.businessName}\t${l.sourceUrl}`).join('\n');
    downloadFile('mail-hunter-leads.txt', txt, 'text/plain;charset=utf-8');
  });

  xlsxBtn.addEventListener('click', () => {
    const visible = getVisibleLeads();
    if (!visible.length) return showToast('No emails to export.');
    const bytes = buildXlsxBytes(
      'MailHunterLeads',
      ['Email', 'City', 'Niche', 'Domain', 'Business', 'Source URL'],
      visible.map((l) => [l.email || '', l.city || '', l.niche || '', l.domain || '', l.businessName || '', l.sourceUrl || ''])
    );
    const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const u = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = u;
    a.download = 'mail-hunter-leads.xlsx';
    a.click();
    setTimeout(() => URL.revokeObjectURL(u), 1000);
  });

  saveBtn.addEventListener('click', async () => {
    const visible = getVisibleLeads();
    if (!visible.length) return;
    await saveRecords(
      visible.map((l) => ({
        title: `${l.email} (${l.niche})`,
        url: l.sourceUrl,
        sourceUrl: l.sourceUrl,
        category: 'Business Research',
        verificationStatus: 'Verified',
        tags: ['mail-hunter', l.niche, l.city, l.domain],
        notes: `${l.businessName} | City: ${l.city} | Niche: ${l.niche}`,
      }))
    );
    await refreshData();
    showToast(`Saved ${visible.length} lead(s) to Workspace!`);
  });

  clearBtn.addEventListener('click', () => {
    stopRequested = true;
    nicheInput.value = '';
    cityInput.value = '';
    syncPresetChipStyles();
    syncCityCounter();
    updateQueryPreview();
    report = null;
    filterSearch = '';
    filterDomain = 'all';
    filterPlatform = 'all';
    fSearch.value = '';
    resultsWrap.style.display = 'none';
    emptyStateEl.style.display = 'flex';
    setTotalRecords(0);
    progressWrap.style.display = 'none';
    progressPct.textContent = '0%';
    progressFill.style.width = '0%';
    statusBanner.textContent = 'Cleared. Enter a niche and city to run Mail Hunter.';
  });

  runBtn.addEventListener('click', async () => {
    const nicheVal = nicheInput.value.trim();
    if (!nicheVal) {
      showToast('Enter or select at least one Niche Name.');
      return;
    }
    if (!selectedDomains.size) {
      showToast('Select at least one Personal Email Provider.');
      return;
    }

    const nicheLines = nicheVal.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    const cityLines = cityInput.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    const pairs = [];
    const seenPairs = new Set();
    for (const line of nicheLines) {
      if (line.includes('|')) {
        const [nPart, ...cRest] = line.split('|');
        const cleanN = (nPart || '').trim();
        const cleanC = cRest.join('|').trim() || cityLines[0] || '';
        if (cleanN) {
          const k = `${cleanN.toLowerCase()}||${cleanC.toLowerCase()}`;
          if (!seenPairs.has(k)) {
            seenPairs.add(k);
            pairs.push({ niche: cleanN, city: cleanC });
          }
        }
      } else if (cityLines.length > 0) {
        for (const c of cityLines) {
          const k = `${line.toLowerCase()}||${c.toLowerCase()}`;
          if (!seenPairs.has(k)) {
            seenPairs.add(k);
            pairs.push({ niche: line, city: c });
          }
        }
      } else {
        const k = `${line.toLowerCase()}||`;
        if (!seenPairs.has(k)) {
          seenPairs.add(k);
          pairs.push({ niche: line, city: '' });
        }
      }
    }
    const targetPairs = pairs.slice(0, 24);
    if (!targetPairs.length) {
      showToast('Enter at least one valid Niche Name.');
      return;
    }

    const targetPages = Math.max(50, Math.min(200, Number(depthSelect.value) || 100));
    const pageCount = 10;
    stopRequested = false;

    runBtn.disabled = true;
    setRunBtnLabel('Hunting Emails...');
    stopBtn.style.display = '';
    stopBtn.disabled = false;
    stopBtn.textContent = 'Stop';
    progressWrap.style.display = 'flex';
    const totalPlannedPagesAll = targetPages * targetPairs.length;
    progressLbl.textContent =
      targetPairs.length > 1
        ? `Bulk Mail Hunter: ${targetPairs.length} queries (${totalPlannedPagesAll} pages max)...`
        : `Scanning ${targetPages} search pages...`;
    progressPct.textContent = '0%';
    progressFill.style.width = '0%';

    const leadMap = new Map();
    let totalSourcesChecked = 0;
    let totalPagesScanned = 0;
    let finalWarnings = [];
    filterDomain = 'all';
    filterPlatform = 'all';
    filterSearch = '';
    fSearch.value = '';

    try {
      await executeToolWithGuard(tool.id, async () => {
        for (let pIdx = 0; pIdx < targetPairs.length && !stopRequested; pIdx++) {
          const pair = targetPairs[pIdx];
          const huntRunId = `hunt_${Date.now()}_${pIdx}_${Math.random().toString(36).slice(2, 6)}`;
          let nextStart = 0;
          let pairPlanned = targetPages;

          while (nextStart !== null && !stopRequested) {
            const rangeEnd = Math.min(pairPlanned, nextStart + pageCount);
            statusBanner.textContent =
              targetPairs.length > 1
                ? `[Query ${pIdx + 1}/${targetPairs.length}: ${pair.niche}] Pages ${nextStart + 1}–${rangeEnd} · ${leadMap.size} Email(s)...`
                : `Scanning Search Pages ${nextStart + 1}–${rangeEnd} of ${pairPlanned} · Collected ${leadMap.size} Email(s) (${totalSourcesChecked} Sources Checked)...`;

            const resp = await sendBgMessage({
              action: 'HUNT_NICHE_MAIL',
              toolId: tool.id,
              niche: pair.niche,
              cityLocation: pair.city,
              domains: Array.from(selectedDomains),
              platform: platSelect.value,
              targetPages,
              pageStart: nextStart,
              pageCount,
              runId: huntRunId,
            });
            const batchRes = resp?.result;
            if (!batchRes) {
              if (targetPairs.length === 1) throw new Error('Mail Hunter request failed.');
              break;
            }
            totalSourcesChecked += batchRes.sourcesChecked || 0;
            totalPagesScanned += batchRes.pagesScanned || 0;
            pairPlanned = batchRes.totalPlannedPages || targetPages;
            for (const item of batchRes.leads || []) {
              if (!leadMap.has(item.email)) leadMap.set(item.email, item);
            }
            if (batchRes.warnings?.length) {
              finalWarnings = batchRes.warnings;
            }

            const overallPlanned = targetPairs.length === 1 ? pairPlanned : totalPlannedPagesAll;
            report = {
              ...batchRes,
              sourcesChecked: totalSourcesChecked,
              pagesScanned: totalPagesScanned,
              totalPlannedPages: overallPlanned,
              leads: Array.from(leadMap.values()),
              warnings: leadMap.size ? [] : finalWarnings,
            };

            const pct = Math.min(100, Math.round((totalPagesScanned / Math.max(1, overallPlanned)) * 100));
            progressFill.style.width = `${pct}%`;
            progressPct.textContent = `${pct}%`;
            progressLbl.textContent = `Scanned ${totalPagesScanned}/${overallPlanned} page(s) · ${leadMap.size} lead(s)`;

            syncFilterOptions();
            renderFilteredTableOnly();

            nextStart = batchRes.nextPageStart ?? null;
            if (!batchRes.pagesScanned) break;
          }
        }

        const s = typeof getSettings === 'function' ? getSettings() : null;
        const collectedLeads = Array.from(leadMap.values());
        if ((s?.automation?.autoSaveResults || s?.general?.autoSaveResults) && collectedLeads.length > 0 && saveRecords) {
          await saveRecords(
            collectedLeads.slice(0, 100).map((l) => ({
              title: `${l.email} (${l.niche})`,
              url: l.sourceUrl,
              sourceUrl: l.sourceUrl,
              category: 'Business Research',
              verificationStatus: 'Verified',
              tags: ['mail-hunter', l.niche, l.city, l.domain],
              notes: `${l.businessName} | City: ${l.city} | Niche: ${l.niche}`,
            }))
          );
        }

        const nicheSummary = targetPairs.length > 1 ? `${targetPairs.length} bulk queries` : targetPairs[0].niche;
        await recordToolExecution(
          tool.id,
          `Hunted ${leadMap.size} ${nicheSummary} email(s) across ${totalPagesScanned} search pages`
        );
        await refreshData();
        statusBanner.textContent = `${stopRequested ? 'Stopped — ' : 'Completed — '}Found ${leadMap.size} matching email lead(s) across ${totalPagesScanned} Search Page(s) & ${totalSourcesChecked} source(s).`;
      });
    } catch (err) {
      statusBanner.textContent = err?.message || 'Mail Hunter failed.';
      showToast(err?.message || 'Mail Hunter failed.');
    } finally {
      runBtn.disabled = false;
      setRunBtnLabel('Start Hunting');
      stopBtn.style.display = 'none';
    }
  });

  depthSelect.addEventListener('change', () => {
    if (!runBtn.disabled) {
      setRunBtnLabel('Start Hunting');
    }
  });

  resultsCard.append(resHead, emptyStateEl, resultsWrap);
  resultsOuter.appendChild(resultsCard);

  const basicHost = mkEl('div');
  basicHost.style.display = 'flex';
  basicHost.style.flexDirection = 'column';
  basicHost.style.gap = '14px';
  basicHost.append(formOuter, statusBanner, resultsOuter);

  await mountDualModeSwitcher({
    host: neonRoot,
    toolId: tool.id,
    basicContainer: basicHost,
    getSettings,
    getExtraParams: () => ({
      niche: nicheInput.value.trim(),
      cityLocation: cityInput.value.trim(),
      domains: Array.from(selectedDomains),
      platform: platSelect.value,
    }),
    executeToolWithGuard,
    recordToolExecution,
    saveRecords,
    refreshData,
    showToast,
    copyTextToClipboard,
    downloadFile,
  });
}

