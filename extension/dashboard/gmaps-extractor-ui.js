/**
 * Advance Toolkit — Google Maps Business Data Extractor Dashboard UI (CSP-Safe Pure DOM)
 * Strictly 4 Social Platforms: Facebook, Instagram, LinkedIn, Twitter/X ONLY.
 * Exact 23-column Master Data Table in Excel Sheet View with Business ID + Job ID matching.
 * Synced live with chrome.storage.local extension options & Advance Toolkit settings.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { loadGmapsConfig, saveGmapsConfig, subscribeGmapsConfig } from '../config.js';
import {
  GMAPS_EXPORT_HEADERS,
  GMAPS_PRESETS,
  GMAPS_TARGET_LIMITS,
  buildGmapsCsv,
  buildGmapsJson,
  buildGmapsTsv,
  dedupeGmapsRecordsExt,
  downloadGmapsXlsx,
  enrichMissingContactsExt,
  enrichSocialsInExtension,
  runGmapsExtractionExt,
  syncIdCounter,
} from '../tools/gmaps-extractor/engine.js';

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
    else if (k === 'className') node.className = v;
    else if (k === 'textContent') node.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v !== false && v !== null && v !== undefined) node.setAttribute(k, String(v));
  }
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

const COLS = [
  ['businessId', 'Business ID'],
  ['businessName', 'Business Name'],
  ['phoneNumber', 'Phone Number'],
  ['websiteUrl', 'Website'],
  ['address', 'Address'],
  ['city', 'City'],
  ['state', 'State'],
  ['zipCode', 'ZIP Code'],
  ['country', 'Country'],
  ['category', 'Business Category'],
  ['googleMapsUrl', 'Google Maps URL'],
  ['rating', 'Business Rating'],
  ['reviewCount', 'Review Count'],
  ['facebook', 'Facebook'],
  ['instagram', 'Instagram'],
  ['linkedin', 'LinkedIn'],
  ['twitterX', 'Twitter/X'],
  ['phoneSourceUrl', 'Phone Source URL'],
  ['websiteSourceUrl', 'Website Source URL'],
  ['socialSourceUrl', 'Social Source URL'],
  ['phoneVerificationStatus', 'Phone Verification Status'],
  ['websiteVerificationStatus', 'Website Verification Status'],
  ['socialExtractionStatus', 'Social Extraction Status'],
];

function colLetter(idx) {
  let n = idx;
  let s = '';
  while (n >= 0) {
    s = String.fromCharCode((n % 26) + 65) + s;
    n = Math.floor(n / 26) - 1;
  }
  return s;
}

export async function mountGmapsExtractorExtensionUI({
  body,
  getSettings,
  executeToolWithGuard,
  recordToolExecution,
  saveRecords,
  showToast,
  copyTextToClipboard,
  downloadFile,
}) {
  body.textContent = '';
  let cfg = await loadGmapsConfig();

  const readToolkitOverride = () => {
    try {
      const s = typeof getSettings === 'function' ? getSettings() : null;
      return (s && s.toolConfigs && s.toolConfigs['gmaps-business-extractor']) || {};
    } catch {
      return {};
    }
  };

  const mergedInit = { ...cfg, ...readToolkitOverride() };
  let mode = mergedInit.defaultMode === 'places' ? 'places' : 'free';
  let targetLimit = Number(mergedInit.defaultTarget) || 125;
  let autoEnrichContacts = mergedInit.autoEnrichContacts !== false;
  let autoEnrichSocials = mergedInit.autoEnrichSocials !== false;
  let customApiKey = mergedInit.customApiKey || '';
  let proxyBaseUrl = mergedInit.proxyBaseUrl || '';

  let controlState = 'stopped';
  let socialCancelled = false;
  let filterText = '';
  let confirmClear = false;
  let selectedCell = { row: 0, col: 0 };
  let masterState = {
    records: [],
    activeJobs: {},
    completedJobIds: [],
    unmatchedResults: [],
    ignoredDuplicatesCount: 0,
    discardedPlatformCount: 0,
  };

  const wrap = el('div', {
    className: 'spo-cosmic-shell',
    style: {
      padding: '0',
      overflow: 'hidden',
      fontFamily: 'system-ui,-apple-system,sans-serif',
      fontSize: '12px',
      borderRadius: '20px',
      border: '1px solid rgba(34,211,238,0.42)',
      background:
        'radial-gradient(circle at 12% 8%, rgba(6,182,212,0.22), transparent 36%), radial-gradient(circle at 88% 12%, rgba(168,85,247,0.24), transparent 40%), linear-gradient(180deg, #050a26 0%, #0d1244 48%, #170e45 100%)',
      color: '#F8FAFC',
    },
  });

  // Header (no Download ZIP button, no Light Mode toggle)
  const btnOptions = el('button', {
    type: 'button',
    textContent: 'Extension Options',
    style: {
      fontSize: '11px',
      fontWeight: '700',
      color: '#67e8f9',
      background: 'rgba(15,23,42,0.85)',
      border: '1px solid rgba(56,189,248,0.45)',
      borderRadius: '8px',
      padding: '5px 10px',
      cursor: 'pointer',
    },
    onclick: () => {
      if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.openOptionsPage === 'function') {
        chrome.runtime.openOptionsPage();
      } else {
        showToast?.('Open chrome://extensions → Options to configure API Key & Proxy URL.');
      }
    },
  });

  const header = el(
    'div',
    {
      style: {
        padding: '14px 18px',
        background: 'linear-gradient(135deg,#070d28 0%,#11164a 55%,#1c0f45 100%)',
        borderBottom: '1px solid rgba(34,211,238,0.28)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '10px',
      },
    },
    [
      el('div', {}, [
        el('div', { style: { fontSize: '17px', fontWeight: '800' } }, [
          el('span', { textContent: 'Google Maps ', style: { color: '#FFFFFF' } }),
          el('span', { textContent: 'Business Data ', style: { color: '#FACC15' } }),
          el('span', { textContent: 'Extractor', style: { color: '#FFFFFF' } }),
        ]),
        el('div', {
          textContent: 'Phone, Website & Social Recovery',
          style: { fontSize: '11px', color: '#BAE6FD', marginTop: '2px' },
        }),
      ]),
      el('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } }, [
        btnOptions,
        el('span', {
          textContent: 'Pro Tool',
          style: {
            fontSize: '11px',
            fontWeight: '700',
            color: '#FDE047',
            border: '1px solid #FACC15',
            borderRadius: '999px',
            padding: '3px 10px',
          },
        }),
      ]),
    ]
  );

  const queryInput = el('input', {
    type: 'text',
    value: GMAPS_PRESETS[0],
    placeholder: 'Maps URL or business name',
    style: {
      width: '100%',
      padding: '10px 12px',
      borderRadius: '12px',
      border: '1px solid rgba(34,211,238,0.48)',
      background: '#070d2c',
      color: '#fff',
      fontSize: '12px',
      boxSizing: 'border-box',
    },
  });

  // Exact button names: Free Mode & ai Mode
  const btnFree = el('button', { type: 'button', textContent: 'Free Mode' });
  const btnPlaces = el('button', { type: 'button', textContent: 'ai Mode' });
  const syncModes = () => {
    [btnFree, btnPlaces].forEach((b, i) => {
      const active = (i === 0 && mode === 'free') || (i === 1 && mode === 'places');
      Object.assign(b.style, {
        border: active ? '1px solid #ffffff' : '1px solid rgba(255,255,255,0.4)',
        background: active ? '#16a34a' : '#0f172a',
        color: '#ffffff',
        borderRadius: '8px',
        padding: '7px 14px',
        fontSize: '12px',
        fontWeight: '800',
        cursor: 'pointer',
      });
    });
  };
  btnFree.addEventListener('click', async () => {
    mode = 'free';
    syncModes();
    await saveGmapsConfig({ defaultMode: 'free' });
  });
  btnPlaces.addEventListener('click', async () => {
    mode = 'places';
    syncModes();
    await saveGmapsConfig({ defaultMode: 'places' });
  });
  syncModes();

  const phaseEl = el('div', { textContent: 'Ready — Synced with Extension Settings.', style: { fontSize: '11px', color: '#67E8F9', fontWeight: '600' } });
  const progFill = el('div', { style: { height: '100%', width: '0%', background: 'linear-gradient(90deg,#06b6d4,#10b981,#d946ef)', transition: 'width 0.2s' } });

  const kpiPhone = el('div', { textContent: '0% (0/0)', style: { fontWeight: '800', color: '#34d399', fontSize: '14px' } });
  const kpiWeb = el('div', { textContent: '0% (0/0)', style: { fontWeight: '800', color: '#34d399', fontSize: '14px' } });
  const kpiFb = el('span', { textContent: '0', style: { fontWeight: '800', color: '#60a5fa', fontSize: '12px' } });
  const kpiIg = el('span', { textContent: '0', style: { fontWeight: '800', color: '#f472b6', fontSize: '12px' } });
  const kpiLi = el('span', { textContent: '0', style: { fontWeight: '800', color: '#38bdf8', fontSize: '12px' } });
  const kpiTw = el('span', { textContent: '0', style: { fontWeight: '800', color: '#e2e8f0', fontSize: '12px' } });

  const unmatchedEl = el('div', { style: { fontSize: '11px', color: '#fde68a', padding: '0 14px 8px' } });

  // Excel Sheet UI Containers
  const excelMetaEl = el('span', { textContent: '0 Rows • 23 Columns (A–W)', style: { fontSize: '11px', opacity: '0.92' } });
  const formulaRefEl = el('div', {
    textContent: 'A1',
    style: {
      minWidth: '58px',
      padding: '4px 8px',
      borderRight: '1px solid #d4d4d4',
      fontWeight: '700',
      fontSize: '11px',
      color: '#1e293b',
      textAlign: 'center',
      background: '#f8fafc',
    },
  });
  const formulaValEl = el('div', {
    textContent: '',
    style: {
      flex: '1',
      padding: '4px 10px',
      fontSize: '11px',
      color: '#0f172a',
      whiteSpace: 'nowrap',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      fontFamily: 'Consolas,ui-monospace,monospace',
    },
  });
  const tableWrap = el('div', {
    style: {
      overflowX: 'auto',
      overflowY: 'auto',
      maxHeight: '420px',
      background: '#ffffff',
      borderTop: '1px solid #d4d4d4',
      borderBottom: '1px solid #d4d4d4',
    },
  });
  const excelStatusEl = el('div', {
    textContent: 'Ready • 0 Rows • Phone: 0% • Website: 0%',
    style: { fontSize: '11px', color: '#334155', fontWeight: '600' },
  });

  const renderTable = () => {
    const recs = masterState.records || [];
    const total = recs.length;
    let phones = 0, webs = 0, fb = 0, ig = 0, li = 0, tw = 0;
    for (const r of recs) {
      if (r.phoneNumber) phones += 1;
      if (r.websiteUrl) webs += 1;
      if (r.facebook) fb += r.facebook.split(/\s*\|\s*/).filter(Boolean).length;
      if (r.instagram) ig += r.instagram.split(/\s*\|\s*/).filter(Boolean).length;
      if (r.linkedin) li += r.linkedin.split(/\s*\|\s*/).filter(Boolean).length;
      if (r.twitterX) tw += r.twitterX.split(/\s*\|\s*/).filter(Boolean).length;
    }
    const phonePct = total ? Math.round((phones / total) * 100) : 0;
    const webPct = total ? Math.round((webs / total) * 100) : 0;

    kpiPhone.textContent = `${phonePct}% (${phones}/${total})`;
    kpiWeb.textContent = `${webPct}% (${webs}/${total})`;
    kpiFb.textContent = `${fb}`;
    kpiIg.textContent = `${ig}`;
    kpiLi.textContent = `${li}`;
    kpiTw.textContent = `${tw}`;
    excelMetaEl.textContent = `${total} Rows • 23 Columns (A–W) • Phone ${phonePct}% • Website ${webPct}%`;
    excelStatusEl.textContent = `Ready • ${total} Rows • Phone: ${phonePct}% (${phones}/${total}) • Website: ${webPct}% (${webs}/${total})`;

    unmatchedEl.textContent = masterState.unmatchedResults.length
      ? `Unmatched / Conflict review queue: ${masterState.unmatchedResults.length} item(s) quarantined safely.`
      : '';

    const q = filterText.trim().toLowerCase();
    const filtered = q
      ? recs.filter((r) => [r.businessId, r.businessName, r.phoneNumber, r.websiteUrl, r.city, r.category].join(' ').toLowerCase().includes(q))
      : recs;

    tableWrap.textContent = '';

    // Always render Excel Sheet grid structure (column letters A–W + 23 field headers)
    const tbl = el('table', {
      style: {
        borderCollapse: 'collapse',
        fontSize: '11px',
        fontFamily: 'Calibri,Segoe UI,Arial,sans-serif',
        background: '#ffffff',
        color: '#1e293b',
        minWidth: '100%',
      },
    });

    const letterRow = el('tr', {}, [
      el('th', {
        textContent: '',
        style: {
          position: 'sticky',
          top: '0',
          zIndex: '3',
          width: '38px',
          minWidth: '38px',
          background: '#e6e6e6',
          border: '1px solid #bfbfbf',
        },
      }),
      ...COLS.map((_, cIdx) =>
        el('th', {
          textContent: colLetter(cIdx),
          style: {
            position: 'sticky',
            top: '0',
            zIndex: '3',
            background: selectedCell.col === cIdx ? '#d1fae5' : '#f3f2f1',
            color: selectedCell.col === cIdx ? '#065f46' : '#323130',
            border: '1px solid #c8c6c4',
            padding: '3px 8px',
            fontWeight: '700',
            textAlign: 'center',
            whiteSpace: 'nowrap',
            fontSize: '10px',
          },
        })
      ),
    ]);

    const headerRow = el('tr', {}, [
      el('th', {
        textContent: '1',
        style: {
          position: 'sticky',
          top: '21px',
          zIndex: '3',
          background: '#f3f2f1',
          color: '#323130',
          border: '1px solid #c8c6c4',
          textAlign: 'center',
          fontSize: '10px',
          fontWeight: '700',
          padding: '4px',
        },
      }),
      ...COLS.map(([, h]) =>
        el('th', {
          textContent: h,
          style: {
            position: 'sticky',
            top: '21px',
            zIndex: '3',
            background: '#107c41',
            color: '#ffffff',
            border: '1px solid #0e6b37',
            padding: '6px 10px',
            textAlign: 'left',
            whiteSpace: 'nowrap',
            fontWeight: '700',
            fontSize: '11px',
          },
        })
      ),
    ]);

    const thead = el('thead', {}, [letterRow, headerRow]);
    const tbody = el('tbody', {});

    if (!filtered.length) {
      tbody.appendChild(
        el('tr', {}, [
          el('td', {
            textContent: '2',
            style: { background: '#f3f2f1', border: '1px solid #d4d4d4', textAlign: 'center', color: '#64748b', fontSize: '10px', padding: '10px 4px' },
          }),
          el('td', {
            colSpan: String(COLS.length),
            textContent: 'No extracted records yet. Enter a search query and click "Extract Business Data →".',
            style: { padding: '26px', textAlign: 'center', color: '#64748b', border: '1px solid #e2e8f0', background: '#ffffff' },
          }),
        ])
      );
      formulaRefEl.textContent = 'A1';
      formulaValEl.textContent = COLS[0][1];
    } else {
      filtered.forEach((r, rIdx) => {
        const sheetRowNum = rIdx + 2;
        const isRowActive = selectedCell.row === rIdx;
        const tr = el('tr', {
          style: {
            background: r.conflictFlag ? '#fef3c7' : rIdx % 2 === 1 ? '#f8fafc' : '#ffffff',
          },
        }, [
          el('td', {
            textContent: String(sheetRowNum),
            style: {
              background: isRowActive ? '#d1fae5' : '#f3f2f1',
              color: isRowActive ? '#065f46' : '#475569',
              border: '1px solid #d4d4d4',
              textAlign: 'center',
              fontSize: '10px',
              fontWeight: isRowActive ? '800' : '600',
              padding: '4px',
            },
          }),
          ...COLS.map(([k], cIdx) => {
            const val = String(r[k] ?? '');
            const isSelected = selectedCell.row === rIdx && selectedCell.col === cIdx;
            const isMissingPhoneOrWeb = (k === 'phoneNumber' || k === 'websiteUrl') && !val;
            return el('td', {
              textContent: val,
              title: val || `${COLS[cIdx][1]} (empty)`,
              style: {
                padding: '5px 8px',
                border: isSelected ? '2px solid #107c41' : '1px solid #d4d4d4',
                background: isSelected ? '#ecfdf5' : isMissingPhoneOrWeb ? '#fff1f2' : 'transparent',
                color: isMissingPhoneOrWeb ? '#be123c' : '#0f172a',
                whiteSpace: 'nowrap',
                maxWidth: '220px',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                cursor: 'cell',
                fontWeight: k === 'businessId' ? '700' : '400',
              },
              onclick: () => {
                selectedCell = { row: rIdx, col: cIdx };
                formulaRefEl.textContent = `${colLetter(cIdx)}${sheetRowNum}`;
                formulaValEl.textContent = val;
                renderTable();
              },
            });
          }),
        ]);
        tbody.appendChild(tr);
      });

      const activeRow = filtered[Math.min(selectedCell.row, filtered.length - 1)];
      const activeColIdx = Math.min(selectedCell.col, COLS.length - 1);
      if (activeRow) {
        formulaRefEl.textContent = `${colLetter(activeColIdx)}${Math.min(selectedCell.row, filtered.length - 1) + 2}`;
        formulaValEl.textContent = String(activeRow[COLS[activeColIdx][0]] ?? '');
      }
    }

    tbl.appendChild(thead);
    tbl.appendChild(tbody);
    tableWrap.appendChild(tbl);
  };

  const targetRow = el('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: '6px' } });
  const renderTargets = () => {
    targetRow.textContent = '';
    for (const t of GMAPS_TARGET_LIMITS) {
      targetRow.appendChild(
        el('button', {
          type: 'button',
          textContent: t.label,
          style: {
            padding: '5px',
            borderRadius: '8px',
            border: t.value === targetLimit ? '1px solid #fff' : '1px solid rgba(255,255,255,0.2)',
            background: t.value === targetLimit ? '#16a34a' : '#0b1334',
            color: '#fff',
            fontWeight: '700',
            cursor: 'pointer',
          },
          onclick: async () => {
            targetLimit = t.value;
            renderTargets();
            await saveGmapsConfig({ defaultTarget: targetLimit });
          },
        })
      );
    }
  };
  renderTargets();

  const btnExtract = el('button', {
    type: 'button',
    textContent: 'Extract Business Data →',
    style: {
      flex: '1',
      padding: '10px 14px',
      borderRadius: '10px',
      border: 'none',
      background: 'linear-gradient(90deg,#06b6d4,#6366f1,#ec4899)',
      color: '#fff',
      fontWeight: '800',
      cursor: 'pointer',
    },
    onclick: () =>
      executeToolWithGuard(async () => {
        const q = queryInput.value.trim();
        if (!q) return;
        controlState = 'running';
        btnExtract.disabled = true;
        btnRecoverContacts.disabled = true;
        btnFindSocials.disabled = true;
        syncIdCounter(masterState.records);
        try {
          const recs = await runGmapsExtractionExt({
            query: q,
            mode,
            targetLimit,
            customApiKey,
            proxyBaseUrl,
            autoEnrichContacts,
            getState: () => controlState,
            onProgress: (p) => {
              masterState = { ...masterState, records: dedupeGmapsRecordsExt(p.records).records };
              phaseEl.textContent = p.phase;
              progFill.style.width = `${p.pct}%`;
              renderTable();
            },
          });
          const uniqueRecs = dedupeGmapsRecordsExt(recs).records;
          masterState = { records: uniqueRecs, activeJobs: {}, completedJobIds: [], unmatchedResults: [], ignoredDuplicatesCount: 0, discardedPlatformCount: 0 };
          renderTable();
          if (autoEnrichSocials && uniqueRecs.some((r) => r.websiteUrl)) {
            socialCancelled = false;
            masterState = await enrichSocialsInExtension(
              masterState,
              (next, done, total) => {
                masterState = next;
                phaseEl.textContent = `Auto Social Scan: ${done}/${total} (4 platforms only)`;
                progFill.style.width = `${total ? Math.round((done / total) * 100) : 100}%`;
                renderTable();
              },
              () => socialCancelled
            );
          }
          if (recs.length) {
            await recordToolExecution(`Extracted ${recs.length} businesses`, 0);
            await saveRecords?.(recs.slice(0, 80).map((r) => ({ title: `${r.businessId} — ${r.businessName}`, url: r.googleMapsUrl || r.websiteUrl })));
          }
          showToast?.(`Extracted ${recs.length} record(s).`);
        } catch (err) {
          phaseEl.textContent = err instanceof Error ? err.message : 'Extraction failed.';
        } finally {
          controlState = 'stopped';
          btnExtract.disabled = false;
          btnRecoverContacts.disabled = false;
          btnFindSocials.disabled = false;
        }
      }),
  });

  const btnRecoverContacts = el('button', {
    type: 'button',
    textContent: 'Recover Missing Phone/Site',
    style: {
      flex: '1',
      padding: '10px 12px',
      borderRadius: '10px',
      border: '1px solid rgba(16,185,129,0.55)',
      background: '#064e3b',
      color: '#d1fae5',
      fontWeight: '800',
      cursor: 'pointer',
    },
    onclick: async () => {
      const missingCount = masterState.records.filter((r) => !r.phoneNumber || !r.websiteUrl).length;
      if (!missingCount) {
        showToast?.(masterState.records.length ? 'All extracted rows already have Phone & Website!' : 'Extract businesses first.');
        return;
      }
      controlState = 'running';
      btnExtract.disabled = true;
      btnRecoverContacts.disabled = true;
      btnFindSocials.disabled = true;
      try {
        const res = await enrichMissingContactsExt(masterState.records, {
          proxyBaseUrl,
          usePlacesFallback: mode === 'places',
          customApiKey,
          getState: () => controlState,
          onBatchUpdate: (nextRecs, done, total, stats) => {
            masterState = { ...masterState, records: dedupeGmapsRecordsExt(nextRecs).records };
            phaseEl.textContent = `Contact Recovery ${done}/${total} (+${stats.phonesAdded} Phone, +${stats.websitesAdded} Site)`;
            progFill.style.width = `${total ? Math.round((done / total) * 100) : 100}%`;
            renderTable();
          },
        });
        masterState = { ...masterState, records: dedupeGmapsRecordsExt(res.records).records };
        renderTable();
        phaseEl.textContent = `Recovered +${res.phonesAdded} Phone(s) & +${res.websitesAdded} Website(s).`;
        showToast?.(`Recovered +${res.phonesAdded} phone(s) and +${res.websitesAdded} website(s).`);
      } finally {
        controlState = 'stopped';
        btnExtract.disabled = false;
        btnRecoverContacts.disabled = false;
        btnFindSocials.disabled = false;
      }
    },
  });

  const btnFindSocials = el('button', {
    type: 'button',
    title: 'Scan websites for Facebook, Instagram, LinkedIn, Twitter/X',
    'aria-label': 'Scan social media accounts',
    textContent: '⇄',
    style: {
      width: '44px',
      height: '38px',
      borderRadius: '10px',
      border: '1px solid rgba(255,255,255,0.35)',
      background: 'linear-gradient(135deg,#06b6d4,#6366f1,#d946ef)',
      color: '#fff',
      fontWeight: '900',
      fontSize: '16px',
      cursor: 'pointer',
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
    },
    onclick: async () => {
      if (!masterState.records.some((r) => r.websiteUrl)) {
        showToast?.('No business websites to scan yet.');
        return;
      }
      socialCancelled = false;
      btnFindSocials.disabled = true;
      try {
        masterState = await enrichSocialsInExtension(
          masterState,
          (next, done, total) => {
            masterState = next;
            phaseEl.textContent = `Social Scan: ${done}/${total}`;
            progFill.style.width = `${total ? Math.round((done / total) * 100) : 100}%`;
            renderTable();
          },
          () => socialCancelled
        );
        showToast?.('Social scan complete.');
      } finally {
        btnFindSocials.disabled = false;
      }
    },
  });

  const btnClear = el('button', {
    type: 'button',
    textContent: 'Clear Results',
    style: { padding: '7px 12px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.2)', background: '#1e293b', color: '#fff', fontWeight: '700', cursor: 'pointer' },
    onclick: () => {
      if (!masterState.records.length) return;
      if (!confirmClear) {
        confirmClear = true;
        btnClear.textContent = 'Confirm Clear?';
        setTimeout(() => { confirmClear = false; btnClear.textContent = 'Clear Results'; }, 3500);
        return;
      }
      confirmClear = false;
      btnClear.textContent = 'Clear Results';
      selectedCell = { row: 0, col: 0 };
      masterState = { records: [], activeJobs: {}, completedJobIds: [], unmatchedResults: [], ignoredDuplicatesCount: 0, discardedPlatformCount: 0 };
      renderTable();
    },
  });

  const main = el('div', { style: { padding: '14px', display: 'flex', flexDirection: 'column', gap: '11px' } }, [
    el('div', { style: { display: 'inline-flex', gap: '6px', background: '#050817', padding: '4px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.2)', alignSelf: 'flex-start' } }, [btnFree, btnPlaces]),
    queryInput,
    targetRow,
    el('div', { style: { display: 'flex', gap: '8px' } }, [btnExtract, btnClear]),
    phaseEl,
    el('div', { style: { height: '7px', background: '#1e293b', borderRadius: '999px', overflow: 'hidden' } }, [progFill]),
    el('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' } }, [
      btnRecoverContacts,
      el('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } }, [
        btnFindSocials,
        el('div', { title: 'Facebook', style: { display: 'inline-flex', alignItems: 'center', gap: '5px', background: '#0b1334', border: '1px solid rgba(59,130,246,0.45)', borderRadius: '10px', padding: '6px 9px' } }, [el('span', { textContent: 'f', style: { width: '20px', height: '20px', borderRadius: '6px', background: '#1877F2', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: '900', fontSize: '12px' } }), kpiFb]),
        el('div', { title: 'Instagram', style: { display: 'inline-flex', alignItems: 'center', gap: '5px', background: '#0b1334', border: '1px solid rgba(236,72,153,0.45)', borderRadius: '10px', padding: '6px 9px' } }, [el('span', { textContent: 'IG', style: { width: '20px', height: '20px', borderRadius: '6px', background: 'linear-gradient(135deg,#F58529,#DD2A7B,#8134AF)', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: '800', fontSize: '9px' } }), kpiIg]),
        el('div', { title: 'LinkedIn', style: { display: 'inline-flex', alignItems: 'center', gap: '5px', background: '#0b1334', border: '1px solid rgba(14,165,233,0.45)', borderRadius: '10px', padding: '6px 9px' } }, [el('span', { textContent: 'in', style: { width: '20px', height: '20px', borderRadius: '6px', background: '#0A66C2', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: '900', fontSize: '10px' } }), kpiLi]),
        el('div', { title: 'Twitter / X', style: { display: 'inline-flex', alignItems: 'center', gap: '5px', background: '#0b1334', border: '1px solid rgba(148,163,184,0.45)', borderRadius: '10px', padding: '6px 9px' } }, [el('span', { textContent: '𝕏', style: { width: '20px', height: '20px', borderRadius: '6px', background: '#020617', border: '1px solid #475569', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: '900', fontSize: '11px' } }), kpiTw]),
      ]),
    ]),
    el('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', textAlign: 'center' } }, [
      el('div', { style: { background: '#07221c', border: '1px solid rgba(16,185,129,0.45)', borderRadius: '10px', padding: '8px' } }, [el('div', { textContent: 'Phone Coverage', style: { fontSize: '11px', color: '#a7f3d0', fontWeight: '700' } }), kpiPhone]),
      el('div', { style: { background: '#07221c', border: '1px solid rgba(16,185,129,0.45)', borderRadius: '10px', padding: '8px' } }, [el('div', { textContent: 'Website Coverage', style: { fontSize: '11px', color: '#a7f3d0', fontWeight: '700' } }), kpiWeb]),
    ]),
    el('input', {
      type: 'text',
      placeholder: 'Search results...',
      style: { padding: '8px 11px', borderRadius: '10px', border: '1px solid rgba(34,211,238,0.35)', background: '#070d2c', color: '#fff', fontSize: '11px' },
      oninput: (e) => { filterText = e.target.value; selectedCell = { row: 0, col: 0 }; renderTable(); },
    }),
  ]);

  // Excel Workbook Container
  const excelShell = el('div', { style: { margin: '0 14px', borderRadius: '10px', overflow: 'hidden', border: '1px solid #107c41', background: '#ffffff' } }, [
    el('div', {
      style: {
        background: '#107c41',
        color: '#ffffff',
        padding: '7px 12px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        fontWeight: '700',
        fontSize: '12px',
      },
    }, [
      el('span', { textContent: 'Book1 — Master Business Data.xlsx' }),
      excelMetaEl,
    ]),
    el('div', { style: { display: 'flex', alignItems: 'center', background: '#f8fafc', borderBottom: '1px solid #d4d4d4' } }, [
      formulaRefEl,
      el('div', { textContent: 'fx', style: { padding: '4px 8px', color: '#107c41', fontStyle: 'italic', fontWeight: '800', borderRight: '1px solid #d4d4d4' } }),
      formulaValEl,
    ]),
    tableWrap,
    el('div', {
      style: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        background: '#f3f2f1',
        padding: '4px 10px',
        borderTop: '1px solid #d4d4d4',
        flexWrap: 'wrap',
        gap: '8px',
      },
    }, [
      el('div', {
        textContent: 'Sheet1 (Master Data)',
        style: {
          background: '#ffffff',
          color: '#107c41',
          borderBottom: '2px solid #107c41',
          padding: '3px 10px',
          fontWeight: '700',
          fontSize: '11px',
          borderRadius: '2px 2px 0 0',
        },
      }),
      excelStatusEl,
    ]),
  ]);

  const exportsRow = el('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: '8px', padding: '12px 14px' } }, [
    el('button', { type: 'button', textContent: 'Copy All', style: { padding: '9px', borderRadius: '10px', border: 'none', background: '#7c3aed', color: '#fff', fontWeight: '800', cursor: 'pointer' }, onclick: () => { if (masterState.records.length) copyTextToClipboard?.(buildGmapsTsv(masterState.records)); } }),
    el('button', { type: 'button', textContent: 'Export CSV', style: { padding: '9px', borderRadius: '10px', border: 'none', background: '#059669', color: '#fff', fontWeight: '800', cursor: 'pointer' }, onclick: () => { if (masterState.records.length) downloadFile?.('google-maps-master.csv', buildGmapsCsv(masterState.records), 'text/csv'); } }),
    el('button', { type: 'button', textContent: 'Export Excel', style: { padding: '9px', borderRadius: '10px', border: 'none', background: '#107c41', color: '#fff', fontWeight: '800', cursor: 'pointer' }, onclick: () => { if (masterState.records.length) downloadGmapsXlsx('google-maps-master.xlsx', masterState.records); } }),
    el('button', { type: 'button', textContent: 'Export JSON', style: { padding: '9px', borderRadius: '10px', border: 'none', background: '#0284c7', color: '#fff', fontWeight: '800', cursor: 'pointer' }, onclick: () => { if (masterState.records.length) downloadFile?.('google-maps-master.json', buildGmapsJson(masterState.records), 'application/json'); } }),
    el('button', { type: 'button', textContent: 'Export TSV', style: { padding: '9px', borderRadius: '10px', border: 'none', background: '#475569', color: '#fff', fontWeight: '800', cursor: 'pointer' }, onclick: () => { if (masterState.records.length) downloadFile?.('google-maps-master.tsv', buildGmapsTsv(masterState.records), 'text/tab-separated-values'); } }),
  ]);

  const footer = el('div', { style: { padding: '8px 14px', borderTop: '1px solid rgba(34,211,238,0.2)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px', fontSize: '11px', color: '#bae6fd' } }, [
    el('span', { textContent: `${GMAPS_EXPORT_HEADERS.length}-Column Excel Master Schema • Synced with Extension Options` }),
  ]);

  // Live subscribe to chrome.storage.onChanged so options/popup edits apply instantly
  const unsub = subscribeGmapsConfig((nextCfg) => {
    cfg = nextCfg;
    const ov = readToolkitOverride();
    const merged = { ...nextCfg, ...ov };
    mode = merged.defaultMode === 'places' ? 'places' : 'free';
    targetLimit = Number(merged.defaultTarget) || 125;
    autoEnrichContacts = merged.autoEnrichContacts !== false;
    autoEnrichSocials = merged.autoEnrichSocials !== false;
    customApiKey = merged.customApiKey || '';
    proxyBaseUrl = merged.proxyBaseUrl || '';
    syncModes();
    renderTargets();
    phaseEl.textContent = 'Synced updated settings from Chrome Extension Options.';
  });

  renderTable();
  wrap.appendChild(header);
  wrap.appendChild(main);
  wrap.appendChild(unmatchedEl);
  wrap.appendChild(excelShell);
  wrap.appendChild(exportsRow);
  wrap.appendChild(footer);
  body.appendChild(wrap);

  // Clean up listener if the container is later replaced
  if (typeof MutationObserver !== 'undefined') {
    const obs = new MutationObserver(() => {
      if (!body.contains(wrap)) {
        unsub();
        obs.disconnect();
      }
    });
    obs.observe(body, { childList: true });
  }
}
