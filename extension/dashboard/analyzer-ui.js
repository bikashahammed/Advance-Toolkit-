/**
 * Advance Toolkit — Interactive Website Analyzer Audit Dashboard (Extension)
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { buildWebsiteAnalysisPdfBytes, toExcelTsv } from '../tools/core-processors.js';

function scoreColor(score) {
  if (score >= 80) return '#059669';
  if (score >= 55) return '#d97706';
  return '#dc2626';
}

function makeEl(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}

function makeKeyValueRows(pairs) {
  const box = makeEl('div', 'audit-kv-list');
  pairs.forEach(([k, v, isCode = false]) => {
    const row = makeEl('div', 'audit-kv-row');
    const lbl = makeEl('span', 'audit-kv-key', k);
    const val = makeEl('span', `audit-kv-val${isCode ? ' mono' : ''}`, v === undefined || v === null || v === '' ? 'Unavailable' : String(v));
    row.append(lbl, val);
    box.appendChild(row);
  });
  return box;
}

function makeChecksTable(checks) {
  const wrap = makeEl('div', 'table-wrap');
  const table = document.createElement('table');
  const thead = document.createElement('thead');
  const hr = document.createElement('tr');
  ['Status', 'Audit Check', 'Observed Evidence'].forEach((h) => hr.appendChild(makeEl('th', '', h)));
  thead.appendChild(hr);
  const tbody = document.createElement('tbody');

  (checks || []).forEach((chk) => {
    const tr = document.createElement('tr');
    const tdStatus = document.createElement('td');
    const badge = makeEl('span', `badge-pill ${chk.passed ? 'status-pill-ok' : 'status-pill-err'}`, chk.passed ? 'PASS' : 'ISSUE');
    tdStatus.appendChild(badge);
    const tdLabel = makeEl('td', '', chk.label);
    tdLabel.style.fontWeight = '600';
    const tdDetail = makeEl('td', '', chk.detail || '');
    tr.append(tdStatus, tdLabel, tdDetail);
    tbody.appendChild(tr);
  });

  table.append(thead, tbody);
  wrap.appendChild(table);
  return wrap;
}

export function renderWebsiteAnalyzerDashboard(
  container,
  report,
  { copyTextToClipboard, downloadBinaryFile, downloadFile, saveRecords, refreshData, showToast }
) {
  container.innerHTML = '';
  if (!report) return;

  // Top Header + Action Strip
  const topBar = makeEl('div', 'audit-top-bar');
  const idBlock = makeEl('div');
  const domTitle = makeEl('div', 'audit-domain-title', report.domain || report.finalUrl);
  const urlSub = makeEl('div', 'audit-domain-sub', `${report.finalUrl} · HTTP ${report.status} · Analyzed ${new Date(report.analyzedAt).toLocaleString()}`);
  idBlock.append(domTitle, urlSub);

  const btnBar = makeEl('div', 'audit-action-btns');
  const pdfBtn = makeEl('button', 'btn btn-danger ext-extra-export-btn', 'Download PDF');
  pdfBtn.type = 'button';
  pdfBtn.addEventListener('click', () => {
    const bytes = buildWebsiteAnalysisPdfBytes(report);
    downloadBinaryFile(`${report.domain || 'website'}-audit-report.pdf`, bytes, 'application/pdf');
    showToast('Downloaded Website Audit PDF report.');
  });

  const csvBtn = makeEl('button', 'btn btn-cyan ext-extra-export-btn', 'Download CSV');
  csvBtn.type = 'button';
  csvBtn.addEventListener('click', () => {
    const rows = [
      ['Domain', report.domain],
      ['Final URL', report.finalUrl],
      ['Overall Score', `${report.overallScore}/100`],
      ['SEO Score', `${report.scores.seo}/100`],
      ['Performance Score', `${report.scores.performance}/100`],
      ['Security Score', `${report.scores.security}/100`],
      ['Mobile Score', `${report.scores.mobile}/100`],
      ['Hosting Provider', report.hosting.provider],
      ['IP Address', report.hosting.ipAddress],
      ['Registrar', report.domainInfo.registrar],
      ['SSL Issuer', report.ssl.issuer],
      ['Page Title', report.seo.title],
      ['Meta Description', report.seo.metaDescription],
      ['Latency (ms)', String(report.performance.latencyMs)],
      ['Broken Links', `${report.brokenLinks.brokenCount} of ${report.brokenLinks.checkedCount}`],
      ['Technologies', report.technologies.map((t) => t.name).join(' | ')],
    ];
    const esc = (v) => {
      const s = String(v ?? '');
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = ['Metric,Value', ...rows.map((r) => r.map(esc).join(','))].join('\n');
    downloadFile(`${report.domain || 'website'}-audit.csv`, csv, 'text/csv;charset=utf-8');
    showToast('Downloaded Website Audit CSV.');
  });

  const excelBtn = makeEl('button', 'btn btn-teal ext-extra-excel-btn', 'Copy for Excel');
  excelBtn.type = 'button';
  excelBtn.addEventListener('click', async () => {
    const tsv = toExcelTsv(
      ['Metric', 'Value', 'Category'],
      [
        ['Domain', report.domain, 'Summary'],
        ['Final URL', report.finalUrl, 'Summary'],
        ['Overall Score', `${report.overallScore}/100`, 'Scores'],
        ['SEO Score', `${report.scores.seo}/100`, 'Scores'],
        ['Performance Score', `${report.scores.performance}/100`, 'Scores'],
        ['Security Score', `${report.scores.security}/100`, 'Scores'],
        ['Mobile Score', `${report.scores.mobile}/100`, 'Scores'],
        ['Provider', report.hosting.provider, 'Hosting'],
        ['IP / ASN Org', `${report.hosting.ipAddress} (${report.hosting.asnOrg})`, 'Hosting'],
        ['Registrar', report.domainInfo.registrar, 'Domain'],
        ['Nameservers', (report.domainInfo.nameservers || []).join(', '), 'Domain'],
        ['Issuer & Status', `${report.ssl.valid ? 'Valid' : 'Invalid'} · ${report.ssl.issuer}`, 'SSL'],
        ['Title Tag', report.seo.title || 'Missing', 'SEO'],
        ['Meta Description', report.seo.metaDescription || 'Missing', 'SEO'],
        ['Latency / Size', `${report.performance.latencyMs} ms / ${Math.round(report.performance.htmlBytes / 1024)} KB`, 'Speed'],
        ['Broken Links', `${report.brokenLinks.brokenCount} of ${report.brokenLinks.checkedCount}`, 'Links'],
        ['Detected Stack', report.technologies.map((t) => `${t.name} (${t.confidence})`).join(', '), 'Tech'],
      ]
    );
    await copyTextToClipboard(tsv);
    showToast('Copied structured Website Audit for Excel.');
  });

  const saveWsBtn = makeEl('button', 'btn btn-success ext-extra-save-btn', 'Save to Workspace');
  saveWsBtn.type = 'button';
  saveWsBtn.addEventListener('click', async () => {
    await saveRecords([
      {
        title: `Audit: ${report.domain} (${report.overallScore}/100)`,
        url: report.finalUrl,
        sourceUrl: report.targetUrl,
        category: 'Website Research',
        verificationStatus: report.overallScore >= 60 ? 'verified' : 'unverified',
        toolId: 'website-analyzer',
        details: report,
      },
    ]);
    await refreshData();
    showToast(`Saved audit for ${report.domain} to Data Workspace.`);
  });

  btnBar.append(pdfBtn, csvBtn, excelBtn, saveWsBtn);
  topBar.append(idBlock, btnBar);
  container.appendChild(topBar);

  // Score Cards Grid
  const scoreGrid = makeEl('div', 'audit-score-grid');
  [
    ['Overall Score', report.overallScore],
    ['SEO Audit', report.scores.seo],
    ['Speed & Perf', report.scores.performance],
    ['Security & SSL', report.scores.security],
    ['Mobile Ready', report.scores.mobile],
  ].forEach(([lbl, val]) => {
    const card = makeEl('div', 'audit-score-card');
    const c = scoreColor(val);
    card.style.borderTop = `3px solid ${c}`;
    const labelEl = makeEl('div', 'summary-chip-label', lbl);
    const valEl = makeEl('div', 'audit-score-num', `${val}/100`);
    valEl.style.color = c;
    const barBg = makeEl('div', 'audit-bar-bg');
    const barFill = makeEl('div', 'audit-bar-fill');
    barFill.style.width = `${Math.max(4, Math.min(100, val))}%`;
    barFill.style.background = c;
    barBg.appendChild(barFill);
    card.append(labelEl, valEl, barBg);
    scoreGrid.appendChild(card);
  });
  container.appendChild(scoreGrid);

  // Tabs Bar
  const tabs = [
    { id: 'infra', label: 'Hosting, Domain & SSL' },
    { id: 'seo', label: 'SEO & Meta Tags' },
    { id: 'perf', label: 'Speed & Mobile' },
    { id: 'sec', label: 'Security Headers' },
    { id: 'links', label: `Links (${report.brokenLinks.brokenCount} Broken)` },
    { id: 'tech', label: `Tech Stack (${report.technologies.length})` },
    { id: 'traffic', label: 'Traffic & Competitors' },
    { id: 'recs', label: `Recommendations (${report.recommendations.length})` },
  ];

  const tabsBar = makeEl('div', 'audit-tabs');
  const tabContent = makeEl('div', 'audit-tab-body');
  let activeTab = 'infra';

  const renderActiveTab = () => {
    tabContent.innerHTML = '';
    Array.from(tabsBar.children).forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === activeTab);
    });

    if (activeTab === 'infra') {
      const grid = makeEl('div', 'audit-two-col');
      const hostCard = makeEl('div', 'card');
      hostCard.appendChild(makeEl('h4', 'audit-card-title', 'Hosting Provider & IP Infrastructure'));
      hostCard.appendChild(
        makeKeyValueRows([
          ['Hosting Provider', report.hosting.provider],
          ['IP Address', report.hosting.ipAddress, true],
          ['ASN / Org', report.hosting.asnOrg],
          ['Country', report.hosting.country],
          ['Detection Basis', report.hosting.evidence],
        ])
      );

      const domCard = makeEl('div', 'card');
      domCard.appendChild(makeEl('h4', 'audit-card-title', 'Domain Registration & DNS / SSL'));
      domCard.appendChild(
        makeKeyValueRows([
          ['Registrar', report.domainInfo.registrar],
          ['Created / Expires', [report.domainInfo.createdDate, report.domainInfo.expiresDate].filter(Boolean).join(' → ') || 'Public RDAP omitted'],
          ['Nameservers', (report.domainInfo.nameservers || []).join(', ') || 'None detected', true],
          ['SPF / DMARC DNS', `SPF: ${report.domainInfo.spfPresent ? 'Yes' : 'No'} · DMARC: ${report.domainInfo.dmarcPresent ? 'Yes' : 'No'}`],
          ['SSL Certificate', `${report.ssl.valid ? 'Valid' : 'Invalid'} · ${report.ssl.issuer}`],
          ['TLS Protocol', report.ssl.protocol],
        ])
      );
      grid.append(hostCard, domCard);
      tabContent.appendChild(grid);
    } else if (activeTab === 'seo') {
      tabContent.appendChild(makeChecksTable(report.seo.checks));
      const metaCard = makeEl('div', 'card');
      metaCard.style.marginTop = '12px';
      metaCard.appendChild(makeEl('h4', 'audit-card-title', 'Extracted Meta & OpenGraph Tags'));
      metaCard.appendChild(
        makeKeyValueRows([
          ['Page Title', `${report.metaTags.title || 'Missing'} (${report.seo.titleLength} chars)`],
          ['Meta Description', `${report.metaTags.description || 'Missing'} (${report.seo.descriptionLength} chars)`],
          ['Canonical URL', report.metaTags.canonical || 'Not declared', true],
          ['Robots Directive', report.metaTags.robots || 'Default (index, follow)'],
          ['OpenGraph Title', report.metaTags.ogTitle || 'Missing'],
          ['OpenGraph Image', report.metaTags.ogImage || 'Missing', true],
          ['Language / Charset', `${report.metaTags.lang || 'Unset'} / ${report.metaTags.charset || 'Unset'}`],
        ])
      );
      tabContent.appendChild(metaCard);
    } else if (activeTab === 'perf') {
      const statsCard = makeEl('div', 'card');
      statsCard.style.marginBottom = '12px';
      statsCard.appendChild(makeEl('h4', 'audit-card-title', 'Payload & Mobile Responsiveness Metrics'));
      statsCard.appendChild(
        makeKeyValueRows([
          ['Response Latency', `${report.performance.latencyMs} ms`],
          ['HTML Payload Size', `${Math.round(report.performance.htmlBytes / 1024)} KB`],
          ['Compression', report.performance.compression],
          ['Render-Blocking Scripts', `${report.performance.renderBlockingScripts} of ${report.performance.scriptCount}`],
          ['Viewport Meta', report.mobile.viewportContent || 'Missing', true],
          ['Mobile Friendly', report.mobile.mobileFriendly ? 'Yes' : 'No'],
        ])
      );
      tabContent.appendChild(statsCard);
      tabContent.appendChild(makeChecksTable([...(report.performance.checks || []), ...(report.mobile.checks || [])]));
    } else if (activeTab === 'sec') {
      tabContent.appendChild(makeChecksTable(report.security.checks));
    } else if (activeTab === 'links') {
      const summary = makeEl('div', 'card');
      summary.style.marginBottom = '12px';
      summary.textContent = `Checked ${report.brokenLinks.checkedCount} sampled link(s): ${report.brokenLinks.okCount} reachable, ${report.brokenLinks.brokenCount} broken/errored.`;
      tabContent.appendChild(summary);
      const wrap = makeEl('div', 'table-wrap');
      const table = document.createElement('table');
      const thead = document.createElement('thead');
      const hr = document.createElement('tr');
      ['Status', 'HTTP', 'Target URL', 'Error / Note'].forEach((h) => hr.appendChild(makeEl('th', '', h)));
      thead.appendChild(hr);
      const tbody = document.createElement('tbody');
      (report.brokenLinks.items || []).forEach((item) => {
        const tr = document.createElement('tr');
        const tdSt = document.createElement('td');
        tdSt.appendChild(makeEl('span', `badge-pill ${item.ok ? 'status-pill-ok' : 'status-pill-err'}`, item.ok ? 'OK' : 'BROKEN'));
        tr.append(
          tdSt,
          makeEl('td', '', item.status ? String(item.status) : '—'),
          makeEl('td', 'mono', item.url),
          makeEl('td', '', item.error || item.note || (item.ok ? 'Reachable' : 'Unreachable'))
        );
        tbody.appendChild(tr);
      });
      if (!(report.brokenLinks.items || []).length) {
        const tr = document.createElement('tr');
        const td = makeEl('td', '', 'No sample links probed.');
        td.colSpan = 4;
        tr.appendChild(td);
        tbody.appendChild(tr);
      }
      table.append(thead, tbody);
      wrap.appendChild(table);
      tabContent.appendChild(wrap);
    } else if (activeTab === 'tech') {
      const grouped = new Map();
      (report.technologies || []).forEach((t) => {
        if (!grouped.has(t.category)) grouped.set(t.category, []);
        grouped.get(t.category).push(t);
      });
      if (!grouped.size) {
        tabContent.appendChild(makeEl('div', 'card', 'No recognizable public technology signatures matched in HTML/headers.'));
      } else {
        grouped.forEach((items, cat) => {
          const card = makeEl('div', 'card');
          card.style.marginBottom = '10px';
          card.appendChild(makeEl('h4', 'audit-card-title', `${cat} (${items.length})`));
          const list = makeEl('div', 'tech-badge-grid');
          items.forEach((t) => {
            const pill = makeEl('div', 'tech-item-card');
            const top = makeEl('div', 'tech-item-top');
            top.append(
              makeEl('strong', '', t.name),
              makeEl('span', `badge-pill ${t.confidence === 'High' ? 'status-pill-ok' : t.confidence === 'Medium' ? 'status-pill-warn' : ''}`, `${t.confidence} Confidence`)
            );
            pill.append(top, makeEl('div', 'tech-item-ev', t.evidence || 'Header/DOM signature'));
            list.appendChild(pill);
          });
          card.appendChild(list);
          tabContent.appendChild(card);
        });
      }
    } else if (activeTab === 'traffic') {
      const trCard = makeEl('div', 'card');
      trCard.style.marginBottom = '12px';
      trCard.appendChild(makeEl('h4', 'audit-card-title', 'Traffic & Backlink Integrity Notice'));
      trCard.appendChild(
        makeKeyValueRows([
          ['Traffic Estimate Status', report.trafficAndBacklinks.trafficEstimateStatus],
          ['Backlink Index Status', report.trafficAndBacklinks.backlinkAnalysisStatus],
          ['Outbound Links Detected', `${report.trafficAndBacklinks.outboundLinksCount} links across ${report.trafficAndBacklinks.outboundDomainsCount} domain(s)`],
          ['Methodology', report.trafficAndBacklinks.note],
        ])
      );
      tabContent.appendChild(trCard);

      const compCard = makeEl('div', 'card');
      compCard.appendChild(makeEl('h4', 'audit-card-title', 'Competitor Comparison'));
      if (!(report.competitors || []).length) {
        compCard.appendChild(makeEl('div', '', 'No competitor URLs supplied. Add competitor URLs above to benchmark scores side-by-side.'));
      } else {
        const wrap = makeEl('div', 'table-wrap');
        const tbl = document.createElement('table');
        const thead = document.createElement('thead');
        const hr = document.createElement('tr');
        ['Domain', 'Overall', 'SEO', 'Perf', 'Security', 'Mobile', 'Latency', 'Tech'].forEach((h) => hr.appendChild(makeEl('th', '', h)));
        thead.appendChild(hr);
        const tbody = document.createElement('tbody');
        const allSites = [
          {
            domain: `${report.domain} (Target)`,
            overallScore: report.overallScore,
            seoScore: report.scores.seo,
            performanceScore: report.scores.performance,
            securityScore: report.scores.security,
            mobileScore: report.scores.mobile,
            latencyMs: report.performance.latencyMs,
            techCount: report.technologies.length,
          },
          ...report.competitors,
        ];
        allSites.forEach((s) => {
          const tr = document.createElement('tr');
          [
            s.domain,
            `${s.overallScore}/100`,
            `${s.seoScore}`,
            `${s.performanceScore}`,
            `${s.securityScore}`,
            `${s.mobileScore}`,
            `${s.latencyMs} ms`,
            String(s.techCount),
          ].forEach((val) => tr.appendChild(makeEl('td', '', val)));
          tbody.appendChild(tr);
        });
        tbl.append(thead, tbody);
        wrap.appendChild(tbl);
        compCard.appendChild(wrap);
      }
      tabContent.appendChild(compCard);
    } else if (activeTab === 'recs') {
      if (!(report.recommendations || []).length) {
        tabContent.appendChild(makeEl('div', 'card', 'No critical issues detected — great configuration!'));
      } else {
        (report.recommendations || []).forEach((rec) => {
          const card = makeEl('div', 'ext-result-card');
          card.style.marginBottom = '8px';
          const hdr = makeEl('div', 'biz-result-top');
          hdr.append(
            makeEl('span', `badge-pill ${rec.priority === 'High' ? 'status-pill-err' : 'status-pill-warn'}`, rec.priority),
            makeEl('strong', '', `${rec.area}: ${rec.title}`)
          );
          card.append(hdr, makeEl('div', '', rec.detail));
          tabContent.appendChild(card);
        });
      }
    }
  };

  tabs.forEach((t) => {
    const b = makeEl('button', `audit-tab-btn${t.id === activeTab ? ' active' : ''}`, t.label);
    b.type = 'button';
    b.dataset.tab = t.id;
    b.addEventListener('click', () => {
      activeTab = t.id;
      renderActiveTab();
    });
    tabsBar.appendChild(b);
  });

  container.append(tabsBar, tabContent);
  renderActiveTab();
}
