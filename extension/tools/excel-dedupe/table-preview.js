/**
 * Advance Toolkit — Virtualized / Paginated Table Preview Renderer
 * Highlights Website URL & Phone Number comparison keys and displays duplicate match reasons.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

function mk(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}

export function renderExcelDedupeTablePreview({
  container,
  resultManager,
  onPageChange,
}) {
  container.innerHTML = '';

  const headers = resultManager.getDisplayHeaders();
  const isDuplicatesTab = resultManager.activeTab === 'duplicates';
  const filtered = resultManager.getFilteredRows();
  const mode = resultManager.comparisonMode || 'url_or_phone';

  const isKeyColumn = (colIdx) => {
    if (mode === 'first_n_cols') return colIdx < (resultManager.comparisonColumns || 2);
    if (mode === 'url_only') return colIdx === resultManager.urlColIndex;
    if (mode === 'phone_only') return colIdx === resultManager.phoneColIndex;
    return colIdx === resultManager.urlColIndex || colIdx === resultManager.phoneColIndex;
  };

  const getKeyBadgeLabel = (colIdx) => {
    if (mode === 'first_n_cols') return `Key ${colIdx + 1}`;
    const badges = [];
    if (mode !== 'phone_only' && colIdx === resultManager.urlColIndex) badges.push('URL Key');
    if (mode !== 'url_only' && colIdx === resultManager.phoneColIndex) badges.push('Phone Key');
    return badges.join(' · ');
  };

  const totalRows = filtered.length;
  const pageSize = resultManager.pageSize || 100;
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
  if (resultManager.page > totalPages) resultManager.page = totalPages;
  if (resultManager.page < 1) resultManager.page = 1;

  const startIdx = (resultManager.page - 1) * pageSize;
  const pageItems = filtered.slice(startIdx, startIdx + pageSize);

  const wrap = mk('div', 'table-wrap');
  wrap.style.maxHeight = '440px';
  wrap.style.overflow = 'auto';

  const table = document.createElement('table');
  const thead = document.createElement('thead');
  const htr = document.createElement('tr');

  if (isDuplicatesTab) {
    htr.appendChild(mk('th', '', 'Removed Row #'));
    htr.appendChild(mk('th', '', 'Matched Original #'));
    htr.appendChild(mk('th', '', 'Match Basis'));
  } else {
    htr.appendChild(mk('th', '', '#'));
  }

  headers.forEach((h, colIdx) => {
    const th = document.createElement('th');
    th.style.whiteSpace = 'nowrap';
    const wrapHead = mk('div');
    wrapHead.style.display = 'flex';
    wrapHead.style.alignItems = 'center';
    wrapHead.style.gap = '6px';
    wrapHead.appendChild(mk('span', '', h));
    const badgeLabel = getKeyBadgeLabel(colIdx);
    if (badgeLabel) {
      const tag = mk('span', 'badge-pill', badgeLabel);
      tag.style.fontSize = '10px';
      tag.style.padding = '1px 6px';
      wrapHead.appendChild(tag);
    }
    th.appendChild(wrapHead);
    htr.appendChild(th);
  });

  thead.appendChild(htr);
  const tbody = document.createElement('tbody');

  if (!pageItems.length) {
    const tr = document.createElement('tr');
    const td = mk(
      'td',
      '',
      isDuplicatesTab
        ? 'No duplicate rows were detected for Website URL or Phone Number.'
        : 'No rows match the current filter.'
    );
    td.colSpan = Math.max(1, headers.length + (isDuplicatesTab ? 3 : 1));
    td.style.textAlign = 'center';
    td.style.padding = '28px';
    td.style.color = 'var(--text-muted)';
    tr.appendChild(td);
    tbody.appendChild(tr);
  } else if (isDuplicatesTab) {
    pageItems.forEach((dupItem) => {
      const tr = document.createElement('tr');
      const tdRem = mk('td', '', `Row ${dupItem.removedRowNumber}`);
      tdRem.style.fontWeight = '700';
      tdRem.style.color = 'var(--danger)';
      tdRem.style.whiteSpace = 'nowrap';

      const tdOrig = mk('td', '', `Matches Row ${dupItem.originalRowNumber}`);
      tdOrig.style.fontWeight = '600';
      tdOrig.style.color = 'var(--accent)';
      tdOrig.style.whiteSpace = 'nowrap';

      const tdReason = mk('td', '', dupItem.matchedOn || 'Matched');
      tdReason.style.fontSize = '11.5px';
      tdReason.style.fontWeight = '600';
      tdReason.style.whiteSpace = 'nowrap';

      tr.append(tdRem, tdOrig, tdReason);

      for (let c = 0; c < headers.length; c++) {
        const td = mk('td', '', dupItem.row[c] ?? '');
        td.style.maxWidth = '240px';
        td.style.overflow = 'hidden';
        td.style.textOverflow = 'ellipsis';
        td.style.whiteSpace = 'nowrap';
        td.title = dupItem.row[c] ?? '';
        if (isKeyColumn(c)) {
          td.style.background = 'rgba(239, 68, 68, 0.06)';
        }
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    });
  } else {
    pageItems.forEach((row, idx) => {
      const tr = document.createElement('tr');
      const tdIdx = mk('td', '', String(startIdx + idx + 1));
      tdIdx.style.color = 'var(--text-muted)';
      tdIdx.style.whiteSpace = 'nowrap';
      tr.appendChild(tdIdx);

      for (let c = 0; c < headers.length; c++) {
        const val = row[c] ?? '';
        const td = mk('td', '', val);
        td.style.maxWidth = '240px';
        td.style.overflow = 'hidden';
        td.style.textOverflow = 'ellipsis';
        td.style.whiteSpace = 'nowrap';
        td.title = val;
        if (isKeyColumn(c)) {
          td.style.fontWeight = '600';
        }
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    });
  }

  table.append(thead, tbody);
  wrap.appendChild(table);
  container.appendChild(wrap);

  if (totalRows > pageSize) {
    const pager = mk('div');
    pager.style.display = 'flex';
    pager.style.justifyContent = 'space-between';
    pager.style.alignItems = 'center';
    pager.style.gap = '10px';
    pager.style.marginTop = '10px';
    pager.style.flexWrap = 'wrap';

    const info = mk(
      'span',
      '',
      `Showing ${startIdx + 1}–${Math.min(startIdx + pageSize, totalRows)} of ${totalRows} rows (Page ${resultManager.page} of ${totalPages})`
    );
    info.style.fontSize = '12px';
    info.style.color = 'var(--text-muted)';

    const btns = mk('div');
    btns.style.display = 'flex';
    btns.style.gap = '6px';

    const prevBtn = mk('button', 'btn', '← Previous');
    prevBtn.type = 'button';
    prevBtn.disabled = resultManager.page <= 1;
    prevBtn.addEventListener('click', () => {
      resultManager.page = Math.max(1, resultManager.page - 1);
      if (onPageChange) onPageChange();
    });

    const nextBtn = mk('button', 'btn', 'Next →');
    nextBtn.type = 'button';
    nextBtn.disabled = resultManager.page >= totalPages;
    nextBtn.addEventListener('click', () => {
      resultManager.page = Math.min(totalPages, resultManager.page + 1);
      if (onPageChange) onPageChange();
    });

    btns.append(prevBtn, nextBtn);
    pager.append(info, btns);
    container.appendChild(pager);
  }
}
