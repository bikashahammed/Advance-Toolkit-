/**
 * Advance Toolkit — Review Finder Extension UI (CSP-Safe Cosmic Neon Dashboard)
 * Supports Specific Business AND Service/Category searches across Yelp & BBB with zero mandatory API keys.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import {
  REVIEW_CATEGORIES,
  analyzeReviewsLocally,
  buildBbbSearchUrl,
  buildYelpSearchUrl,
} from '../tools/review-finder/classifier.js';
import { runReviewFinderSearch } from '../tools/review-finder/search.js';
import {
  exportReviewsToCsv,
  exportReviewsToJson,
  exportReviewsToXlsx,
  formatReviewsTextCopy,
} from '../tools/review-finder/export.js';

function el(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== '') node.textContent = text;
  return node;
}

function safeExternalUrl(raw) {
  const s = String(raw || '').trim();
  try {
    const u = new URL(s);
    if (u.protocol === 'http:' || u.protocol === 'https:') return u.toString();
  } catch { /* ignore */ }
  return '';
}

function makeYelpEmblem(compact = false) {
  const span = el('span', compact ? 'rf-emblem-yelp is-compact' : 'rf-emblem-yelp');
  span.appendChild(document.createTextNode('yelp'));
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', compact ? '13' : '18');
  svg.setAttribute('height', compact ? '13' : '18');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'currentColor');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', 'M12 2l2.1 6.4H21l-5.4 3.9 2 6.5L12 14.9 6.4 18.8l2-6.5L3 8.4h6.9L12 2z');
  svg.appendChild(path);
  span.appendChild(svg);
  return span;
}

function makeBbbEmblem(compact = false) {
  const span = el('span', compact ? 'rf-emblem-bbb is-compact' : 'rf-emblem-bbb');
  const b = el('span', 'rf-bbb-badge', 'B');
  const txt = el('span', '', 'BBB®');
  span.append(b, txt);
  return span;
}

export async function mountReviewFinderExtensionUI({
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
}) {
  body.innerHTML = '';

  const root = el('div', 'rf-shell');

  let wantOneStar = true;
  let wantFiveStar = true;
  let useYelp = true;
  let useBbb = true;
  let searchMode = 'auto';
  let mode = 'basic';
  let activeFilter = 'all';
  let expanded = false;
  let isSearching = false;
  let currentController = null;
  let lastResult = null;

  // --- Header ---
  const header = el('div', 'rf-header');
  const headLeft = el('div', 'rf-head-left');
  const iconRing = el('div', 'rf-icon-ring');
  iconRing.appendChild(el('div', 'rf-icon-inner', '★'));
  const titleWrap = el('div', 'rf-title-wrap');
  const h2 = el('h2', 'rf-title');
  h2.append(el('span', 'rf-title-white', 'Review '), el('span', 'rf-title-gold', 'Finder'));
  const sub = el('p', 'rf-subtitle', 'Find 1★ & 5★ Reviews from Yelp & BBB');
  titleWrap.append(h2, sub);
  headLeft.append(iconRing, titleWrap);
  const proBadge = el('span', 'rf-pro-badge', '♛ Pro Tool');
  header.append(headLeft, proBadge);

  // --- Mode Switcher ---
  const modeBar = el('div', 'rf-mode-bar');
  const basicBtn = el('button', 'rf-mode-btn is-active', 'Basic Mode (No API Key)');
  basicBtn.type = 'button';
  const aiBtn = el('button', 'rf-mode-btn', 'AI Topic Mode');
  aiBtn.type = 'button';
  modeBar.append(basicBtn, aiBtn);

  // --- Search Card ---
  const searchCard = el('div', 'rf-card rf-card-blue');
  const nameTop = el('div', 'rf-label-row');
  const nameLabel = el('label', 'rf-label', 'Service or Business Name');
  const scopeGroup = el('div', 'rf-scope-group');
  const scopeBtns = {};
  for (const [sId, sLbl] of [
    ['auto', 'Auto'],
    ['service', 'Service / Category'],
    ['business', 'Specific Business'],
  ]) {
    const sb = el('button', `rf-scope-btn ${sId === 'auto' ? 'is-active' : ''}`, sLbl);
    sb.type = 'button';
    sb.addEventListener('click', () => {
      searchMode = sId;
      for (const [k, btn] of Object.entries(scopeBtns)) {
        btn.classList.toggle('is-active', k === sId);
      }
    });
    scopeBtns[sId] = sb;
    scopeGroup.appendChild(sb);
  }
  nameTop.append(nameLabel, scopeGroup);

  const nameInput = el('input', 'rf-input');
  nameInput.type = 'text';
  nameInput.placeholder = 'e.g. Plumbing, Roofing, Locksmith, or Starbucks...';
  const row2 = el('div', 'rf-grid-2');

  const locWrap = el('div', '');
  const locLabel = el('label', 'rf-label', 'Location (Optional)');
  const locInput = el('input', 'rf-input');
  locInput.type = 'text';
  locInput.placeholder = 'City, State, ZIP Code';
  locWrap.append(locLabel, locInput);

  const catWrap = el('div', '');
  const catLabel = el('label', 'rf-label', 'Category (Optional)');
  const catSelect = el('select', 'rf-select');
  for (const c of REVIEW_CATEGORIES) {
    const opt = el('option', '', c);
    opt.value = c;
    catSelect.appendChild(opt);
  }
  catWrap.append(catLabel, catSelect);
  row2.append(locWrap, catWrap);
  searchCard.append(nameTop, nameInput, row2);

  // --- Filters & Source Side-by-Side (Flatter Large-Phone Frame) ---
  const midGrid = el('div', 'rf-mid-grid');

  const filtersCard = el('div', 'rf-card rf-card-purple');
  filtersCard.appendChild(el('div', 'rf-label', 'Review Filters'));
  const fRow = el('div', 'rf-grid-2');
  const oneBtn = el('button', 'rf-check-pill is-on');
  oneBtn.type = 'button';
  const oneBox = el('span', 'rf-check-box', '✓');
  oneBtn.append(oneBox, el('span', 'rf-star-red', '★'), el('span', '', '1★'));

  const fiveBtn = el('button', 'rf-check-pill is-on');
  fiveBtn.type = 'button';
  const fiveBox = el('span', 'rf-check-box', '✓');
  fiveBtn.append(fiveBox, el('span', 'rf-star-blue', '★'), el('span', '', '5★'));
  fRow.append(oneBtn, fiveBtn);
  filtersCard.appendChild(fRow);

  const sourceCard = el('div', 'rf-card rf-card-indigo');
  sourceCard.appendChild(el('div', 'rf-label', 'Select Source'));
  const sRow = el('div', 'rf-grid-2');

  const yelpBtn = el('button', 'rf-source-btn rf-source-yelp is-on');
  yelpBtn.type = 'button';
  const yelpCheck = el('span', 'rf-source-check', '✓');
  yelpBtn.append(makeYelpEmblem(true), yelpCheck);

  const bbbBtn = el('button', 'rf-source-btn rf-source-bbb is-on');
  bbbBtn.type = 'button';
  const bbbCheck = el('span', 'rf-source-check', '✓');
  bbbBtn.append(makeBbbEmblem(true), bbbCheck);

  sRow.append(yelpBtn, bbbBtn);
  sourceCard.appendChild(sRow);

  midGrid.append(filtersCard, sourceCard);

  // --- Validation & CTA ---
  const errorBox = el('div', 'rf-error');
  errorBox.style.display = 'none';

  const ctaRow = el('div', 'rf-cta-row');
  const findBtn = el('button', 'rf-cta-btn', 'FIND REVIEWS  ›');
  findBtn.type = 'button';
  const cancelBtn = el('button', 'rf-cancel-btn', 'Cancel');
  cancelBtn.type = 'button';
  cancelBtn.style.display = 'none';
  ctaRow.append(findBtn, cancelBtn);

  // --- Status Strip + Direct Quick Links ---
  const statusBar = el('div', 'rf-status-bar');
  const statusBadge = el('span', 'rf-status-badge', 'Ready');
  const statusText = el('span', 'rf-status-text', 'Enter a service name (e.g. Plumbing, Roofing) or business name to search Yelp & BBB.');
  const quickLinksRow = el('div', 'rf-quick-links');
  quickLinksRow.style.display = 'none';
  statusBar.append(statusBadge, statusText, quickLinksRow);

  // --- Topic Analysis Panel ---
  const analysisBox = el('div', 'rf-analysis-box');
  analysisBox.style.display = 'none';

  // --- Results Card ---
  const resultsCard = el('div', 'rf-card rf-card-results');
  const resHead = el('div', 'rf-res-head');
  const resTitle = el('div', 'rf-res-title', '📊 Results');
  const viewAllBtn = el('button', 'rf-viewall-btn', 'View All ›');
  viewAllBtn.type = 'button';
  resHead.append(resTitle, viewAllBtn);

  const kpiStrip = el('div', 'rf-kpi-grid');
  const filterStrip = el('div', 'rf-filter-strip');
  const actionStrip = el('div', 'rf-action-strip');
  const listHost = el('div', 'rf-results-list');

  resultsCard.append(resHead, kpiStrip, filterStrip, actionStrip, listHost);

  // --- Footer ---
  const footer = el('div', 'rf-footer', '🛡 Find real customer feedback from trusted sources • © Bikash Ahammed');

  root.append(header, modeBar, searchCard, midGrid, errorBox, ctaRow, statusBar, analysisBox, resultsCard, footer);
  body.appendChild(root);

  const updateQuickLinks = () => {
    const term = nameInput.value.trim() || (catSelect.value !== 'Any Category' ? catSelect.value : '');
    quickLinksRow.innerHTML = '';
    if (!term || (!useYelp && !useBbb)) {
      quickLinksRow.style.display = 'none';
      return;
    }
    quickLinksRow.style.display = 'flex';
    const lbl = el('span', 'rf-ql-lbl', 'Direct Tabs:');
    quickLinksRow.appendChild(lbl);
    if (useYelp) {
      const aY = el('a', 'rf-ql-link is-yelp', `↗ Open Yelp (${term})`);
      aY.href = buildYelpSearchUrl(term, locInput.value.trim());
      aY.target = '_blank';
      aY.rel = 'noopener noreferrer';
      quickLinksRow.appendChild(aY);
    }
    if (useBbb) {
      const aB = el('a', 'rf-ql-link is-bbb', `↗ Open BBB (${term})`);
      aB.href = buildBbbSearchUrl(term, locInput.value.trim());
      aB.target = '_blank';
      aB.rel = 'noopener noreferrer';
      quickLinksRow.appendChild(aB);
    }
  };

  const getAllRecords = () => [
    ...(lastResult?.exactResults || []),
    ...(lastResult?.similarResults || []),
  ];

  const recordMatchesFilter = (r) => {
    if (activeFilter === '1star') return r.ratingBucket === '1';
    if (activeFilter === '5star') return r.ratingBucket === '5';
    if (activeFilter === 'yelp') return r.platform === 'yelp';
    if (activeFilter === 'bbb') return r.platform === 'bbb';
    if (activeFilter === 'exact') return r.matchType === 'exact' || r.matchType === 'category';
    if (activeFilter === 'similar') return r.matchType === 'similar';
    return true;
  };

  const renderAnalysis = () => {
    if (mode !== 'ai') {
      analysisBox.style.display = 'none';
      return;
    }
    const all = getAllRecords();
    const local = analyzeReviewsLocally(all);
    analysisBox.style.display = 'block';
    analysisBox.innerHTML = '';
    analysisBox.append(
      el('div', 'rf-analysis-title', local.label),
      el('p', 'rf-analysis-summary', local.summary)
    );
    if (local.topics.length > 0) {
      const wrap = el('div', 'rf-topic-wrap');
      for (const t of local.topics) {
        wrap.appendChild(el('span', `rf-topic-chip is-${t.sentiment}`, `${t.topic} (${t.count})`));
      }
      analysisBox.appendChild(wrap);
    }
  };

  const makeStarPill = (rec) => {
    if (rec.rating !== null && rec.rating !== undefined) {
      const clamped = Math.max(1, Math.min(5, Math.round(Number(rec.rating))));
      const glyphs = `${'★'.repeat(clamped)}${'☆'.repeat(5 - clamped)}`;
      const cls = rec.ratingBucket === '1' ? 'is-one' : 'is-five';
      return el('span', `rf-star-pill ${cls}`, `${glyphs} ${rec.rating}★`);
    }
    if (rec.overallRating !== null && rec.overallRating !== undefined) {
      const cnt = rec.totalReviewCount !== null && rec.totalReviewCount !== undefined ? ` (${rec.totalReviewCount})` : '';
      return el('span', 'rf-star-pill is-avg', `★ ${rec.overallRating}★${cnt}`);
    }
    if (rec.platform === 'bbb' && rec.bbbRating) {
      return el('span', 'rf-star-pill is-bbb', `★ — · BBB ${rec.bbbRating}${rec.bbbAccredited ? ' ✓' : ''}`);
    }
    return el('span', 'rf-star-pill is-muted', '★ See Link');
  };

  const renderRecordCard = (rec) => {
    const isYelp = rec.platform === 'yelp';
    const card = el('div', `rf-item-card ${rec.matchType === 'similar' ? 'is-similar' : 'is-exact'}`);
    const logoSq = el('div', `rf-item-logo ${isYelp ? 'is-yelp' : 'is-bbb'}`);
    logoSq.appendChild(isYelp ? makeYelpEmblem(true) : makeBbbEmblem(true));

    const content = el('div', 'rf-item-body');
    const top = el('div', 'rf-item-top');
    const titleDiv = el('div', '');
    titleDiv.appendChild(el('div', 'rf-item-name', rec.businessName || 'Business'));
    if (rec.businessLocation) {
      titleDiv.appendChild(el('div', 'rf-item-loc', `📍 ${rec.businessLocation}`));
    }
    const badges = el('div', 'rf-item-badges');
    badges.appendChild(makeStarPill(rec));
    badges.appendChild(el('span', `rf-plat-badge ${isYelp ? 'is-yelp' : 'is-bbb'}`, isYelp ? 'Yelp' : 'BBB'));
    const matchLabel = rec.matchType === 'exact' ? 'Exact Match' : rec.matchType === 'category' ? 'Service Match' : 'Similar';
    const matchClass = rec.matchType === 'exact' ? 'is-exact' : rec.matchType === 'category' ? 'is-category' : 'is-similar';
    badges.appendChild(el('span', `rf-match-badge ${matchClass}`, matchLabel));
    top.append(titleDiv, badges);

    const statsLine = el('div', 'rf-item-stats');
    if (rec.rating !== null && rec.rating !== undefined) {
      statsLine.append(
        el('span', 'rf-stat-rating', `★ ${rec.rating}★ Review`),
        el('span', 'rf-stat-sep', '|')
      );
    }
    statsLine.append(
      el('span', 'rf-stat-one', `1★ (${rec.oneStarCount !== null && rec.oneStarCount !== undefined ? rec.oneStarCount : '—'})`),
      el('span', 'rf-stat-sep', '|'),
      el('span', 'rf-stat-five', `5★ (${rec.fiveStarCount !== null && rec.fiveStarCount !== undefined ? rec.fiveStarCount : '—'})`)
    );
    if (rec.overallRating !== null && rec.overallRating !== undefined) {
      const cnt = rec.totalReviewCount !== null && rec.totalReviewCount !== undefined ? ` (${rec.totalReviewCount})` : '';
      statsLine.append(
        el('span', 'rf-stat-sep', '|'),
        el('span', 'rf-stat-avg', `Avg ${rec.overallRating}★${cnt}`)
      );
    }
    if (rec.bbbRating) {
      statsLine.append(
        el('span', 'rf-stat-sep', '|'),
        el('span', 'rf-stat-bbb', `BBB ${rec.bbbRating}${rec.bbbAccredited ? ' ✓' : ''}`)
      );
    }
    if (rec.category) {
      statsLine.append(
        el('span', 'rf-stat-sep', '|'),
        el('span', 'rf-stat-cat', rec.category)
      );
    }
    statsLine.appendChild(el('span', 'rf-item-status', rec.collectionStatus || ''));

    const quoteBox = el('div', 'rf-item-quote');
    if (rec.reviewText) {
      const qMeta = el('div', 'rf-quote-meta');
      qMeta.append(
        el('span', 'rf-quote-tag', rec.isExcerpt ? '❝ Public Excerpt' : '❝ Full Public Review'),
        el('span', 'rf-quote-len', `${rec.reviewText.length} chars`)
      );
      const qText = el('div', 'rf-quote-text', rec.reviewText);
      quoteBox.append(qMeta, qText);
    } else {
      quoteBox.textContent = rec.limitationNote || '';
    }
    content.append(top, statsLine, quoteBox);

    if (Array.isArray(rec.topics) && rec.topics.length > 0) {
      const tw = el('div', 'rf-topic-wrap');
      for (const t of rec.topics) tw.appendChild(el('span', 'rf-topic-chip', t));
      content.appendChild(tw);
    }

    const foot = el('div', 'rf-item-foot');
    foot.appendChild(el('span', '', rec.reviewDate || 'Date not exposed'));
    const safeUrl = safeExternalUrl(rec.sourceUrl);
    if (safeUrl) {
      const link = el('a', 'rf-view-link', '🔗 View Review');
      link.href = safeUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      foot.appendChild(link);
    }
    if (rec.reviewText) {
      const cpBtn = el('button', 'rf-mini-btn', 'Copy Full Review');
      cpBtn.type = 'button';
      cpBtn.addEventListener('click', () => copyTextToClipboard(rec.reviewText));
      foot.appendChild(cpBtn);
    }
    content.appendChild(foot);
    card.append(logoSq, content);
    return card;
  };

  const renderResults = () => {
    const all = getAllRecords();
    const kpis = [
      ['Total', all.length],
      ['Yelp', all.filter((r) => r.platform === 'yelp').length],
      ['BBB', all.filter((r) => r.platform === 'bbb').length],
      ['1★', all.filter((r) => r.ratingBucket === '1').length],
      ['5★', all.filter((r) => r.ratingBucket === '5').length],
    ];
    kpiStrip.innerHTML = '';
    for (const [label, val] of kpis) {
      const cell = el('div', 'rf-kpi-cell');
      cell.append(el('div', 'rf-kpi-val', String(val)), el('div', 'rf-kpi-lbl', label));
      kpiStrip.appendChild(cell);
    }

    filterStrip.innerHTML = '';
    const filterDefs = [
      ['all', 'All'],
      ['1star', '1 Star'],
      ['5star', '5 Stars'],
      ['yelp', 'Yelp'],
      ['bbb', 'BBB'],
      ['exact', lastResult?.resolvedMode === 'service' ? 'Service Matches' : 'Exact Business'],
      ['similar', 'Similar Businesses'],
    ];
    for (const [id, lbl] of filterDefs) {
      const b = el('button', `rf-filter-btn ${activeFilter === id ? 'is-active' : ''}`, lbl);
      b.type = 'button';
      b.addEventListener('click', () => {
        activeFilter = id;
        renderResults();
      });
      filterStrip.appendChild(b);
    }

    const filteredPrimary = (lastResult?.exactResults || []).filter(recordMatchesFilter);
    const filteredExactOnly = filteredPrimary.filter((r) => r.matchType === 'exact');
    const filteredCategoryOnly = filteredPrimary.filter((r) => r.matchType === 'category');
    const filteredSimilar = (lastResult?.similarResults || []).filter(recordMatchesFilter);
    const visible = [...filteredPrimary, ...filteredSimilar];

    actionStrip.innerHTML = '';
    if (all.length > 0) {
      const mkAct = (label, cls, onClick) => {
        const b = el('button', `rf-act-btn ${cls}`, label);
        b.type = 'button';
        b.addEventListener('click', onClick);
        return b;
      };
      actionStrip.append(
        mkAct('Copy All Results', '', () => copyTextToClipboard(formatReviewsTextCopy(visible))),
        mkAct('Copy Review Text', '', () =>
          copyTextToClipboard(visible.map((r) => r.reviewText || r.limitationNote).filter(Boolean).join('\n\n'))
        ),
        mkAct('CSV', 'is-cyan', () => downloadFile('review-finder-results.csv', exportReviewsToCsv(visible), 'text/csv;charset=utf-8')),
        mkAct('JSON', 'is-violet', () => downloadFile('review-finder-results.json', exportReviewsToJson(visible), 'application/json')),
        mkAct('XLSX', 'is-green', () => exportReviewsToXlsx('review-finder-results.xlsx', visible)),
        mkAct('Save Workspace', '', async () => {
          if (!saveRecords || visible.length === 0) return;
          await saveRecords(
            visible.map((r) => ({
              title: `${r.businessName} (${r.platform.toUpperCase()}${r.rating ? ` ${r.rating}★` : ''})`,
              url: r.sourceUrl,
              sourceUrl: r.sourceUrl,
              category: 'Business Research',
              tags: ['review-finder', r.platform, r.matchType],
              collectedAt: lastResult?.collectedAt || new Date().toISOString(),
              verificationStatus: r.matchType === 'exact' ? 'verified' : 'unverified',
              toolId: tool.id,
              details: r,
            }))
          );
          if (refreshData) await refreshData();
          showToast(`Saved ${visible.length} review record(s).`);
        }),
        mkAct('Clear Results', 'is-red', () => {
          currentController?.abort();
          lastResult = null;
          activeFilter = 'all';
          statusBadge.textContent = 'Ready';
          statusText.textContent = 'Results cleared.';
          renderResults();
          renderAnalysis();
        })
      );
    }

    listHost.className = expanded ? 'rf-results-list is-expanded' : 'rf-results-list';
    listHost.innerHTML = '';
    if (visible.length === 0) {
      listHost.appendChild(
        el(
          'div',
          'rf-empty',
          lastResult
            ? 'No records match the current filter.'
            : 'No results yet. Enter a service name (e.g. Plumbing, Roofing) or business name and click Find Reviews.'
        )
      );
      return;
    }

    if (filteredExactOnly.length > 0) {
      listHost.appendChild(el('div', 'rf-group-label is-exact', `● Exact Business Matches (${filteredExactOnly.length})`));
      for (const r of filteredExactOnly) listHost.appendChild(renderRecordCard(r));
    }

    if (filteredCategoryOnly.length > 0) {
      listHost.appendChild(
        el('div', 'rf-group-label is-category', `● Service Category Matches — Yelp & BBB (${filteredCategoryOnly.length})`)
      );
      for (const r of filteredCategoryOnly) listHost.appendChild(renderRecordCard(r));
    }

    if (filteredSimilar.length > 0) {
      listHost.appendChild(
        el('div', 'rf-group-label is-similar', `⚠ SIMILAR BUSINESS – NOT THE SEARCHED BUSINESS (${filteredSimilar.length})`)
      );
      for (const r of filteredSimilar) listHost.appendChild(renderRecordCard(r));
    }
  };

  // --- Wire Events ---
  const syncToggles = () => {
    oneBtn.classList.toggle('is-on', wantOneStar);
    oneBox.textContent = wantOneStar ? '✓' : '';
    fiveBtn.classList.toggle('is-on', wantFiveStar);
    fiveBox.textContent = wantFiveStar ? '✓' : '';
    yelpBtn.classList.toggle('is-on', useYelp);
    yelpCheck.textContent = useYelp ? '✓' : '';
    bbbBtn.classList.toggle('is-on', useBbb);
    bbbCheck.textContent = useBbb ? '✓' : '';
    updateQuickLinks();
  };

  oneBtn.addEventListener('click', () => { wantOneStar = !wantOneStar; syncToggles(); });
  fiveBtn.addEventListener('click', () => { wantFiveStar = !wantFiveStar; syncToggles(); });
  yelpBtn.addEventListener('click', () => { useYelp = !useYelp; syncToggles(); });
  bbbBtn.addEventListener('click', () => { useBbb = !useBbb; syncToggles(); });

  basicBtn.addEventListener('click', () => {
    mode = 'basic';
    basicBtn.classList.add('is-active');
    aiBtn.classList.remove('is-active');
    renderAnalysis();
  });
  aiBtn.addEventListener('click', () => {
    mode = 'ai';
    aiBtn.classList.add('is-active');
    basicBtn.classList.remove('is-active');
    renderAnalysis();
  });

  viewAllBtn.addEventListener('click', () => {
    expanded = !expanded;
    viewAllBtn.textContent = expanded ? 'Compact' : 'View All ›';
    renderResults();
  });

  const runSearch = async () => {
    const cleanName = nameInput.value.trim() || (catSelect.value !== 'Any Category' ? catSelect.value : '');
    if (!cleanName) {
      errorBox.textContent = 'Please enter a service name, business name, or select a category.';
      errorBox.style.display = 'block';
      return;
    }
    const sources = [];
    if (useYelp) sources.push('yelp');
    if (useBbb) sources.push('bbb');
    if (sources.length === 0) {
      errorBox.textContent = 'Select at least one source (Yelp or BBB).';
      errorBox.style.display = 'block';
      return;
    }
    const ratings = [];
    if (wantOneStar) ratings.push(1);
    if (wantFiveStar) ratings.push(5);
    if (ratings.length === 0) {
      errorBox.textContent = 'Select at least one star filter (1★ or 5★).';
      errorBox.style.display = 'block';
      return;
    }
    errorBox.style.display = 'none';
    updateQuickLinks();
    isSearching = true;
    findBtn.disabled = true;
    findBtn.textContent = 'Searching...';
    cancelBtn.style.display = 'inline-flex';
    currentController = new AbortController();

    try {
      await executeToolWithGuard(tool.id, async () => {
        const res = await runReviewFinderSearch({
          query: {
            businessName: nameInput.value.trim(),
            location: locInput.value.trim(),
            category: catSelect.value,
            searchMode,
            ratings,
            sources,
            includeSimilarFallback: true,
          },
          sendBgMessage,
          signal: currentController.signal,
          onProgress: (p) => {
            statusBadge.textContent = p.status || 'Searching';
            statusText.textContent = p.message || '';
            if (p.partialExact || p.partialSimilar) {
              lastResult = {
                ok: true,
                status: p.status,
                exactResults: p.partialExact || [],
                similarResults: p.partialSimilar || [],
                sources: p.sources || {},
              };
              renderResults();
            }
          },
        });
        lastResult = res;
        statusBadge.textContent = res.status;
        const total = res.exactResults.length + res.similarResults.length;
        const lbl = res.resolvedMode === 'service' ? 'service-matched' : 'exact match';
        statusText.textContent =
          total > 0
            ? `${res.status}: ${res.exactResults.length} ${lbl}, ${res.similarResults.length} similar nearby.`
            : res.note;
        renderResults();
        renderAnalysis();
        await recordToolExecution(tool.id, `Review Finder: "${cleanName}" (${total} record(s))`);
        if (refreshData) await refreshData();
        showToast(`Review Finder finished (${total} record${total === 1 ? '' : 's'}).`);
      });
    } catch (err) {
      statusBadge.textContent = 'Error';
      statusText.textContent = err?.message || 'Search failed.';
      showToast(err?.message || 'Search failed.');
    } finally {
      isSearching = false;
      findBtn.disabled = false;
      findBtn.textContent = 'FIND REVIEWS  ›';
      cancelBtn.style.display = 'none';
      currentController = null;
    }
  };

  findBtn.addEventListener('click', runSearch);
  cancelBtn.addEventListener('click', () => currentController?.abort());
  nameInput.addEventListener('input', updateQuickLinks);
  locInput.addEventListener('input', updateQuickLinks);
  catSelect.addEventListener('change', updateQuickLinks);
  nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !isSearching) runSearch(); });
  locInput.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !isSearching) runSearch(); });

  renderResults();
  renderAnalysis();
}
