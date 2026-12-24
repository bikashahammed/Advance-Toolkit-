/**
 * Advance Toolkit — Review Finder Export Utilities (Extension)
 * Reuses existing xlsx-exporter.js to keep extension size minimal.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { buildCsvString, exportToXlsxFile } from '../xlsx-exporter.js';

export const REVIEW_EXPORT_HEADERS = [
  'Business Name',
  'Business Location',
  'Platform',
  'Rating',
  'Review Date',
  'Review Text',
  'Match Type',
  'Source URL',
  'Collection Status',
];

function formatMatchTypeLabel(matchType) {
  if (matchType === 'exact') return 'Exact Business';
  if (matchType === 'category') return 'Service Category';
  return 'Similar Business';
}

export function reviewRecordToRow(r) {
  return [
    r.businessName || '',
    r.businessLocation || '',
    r.platform === 'yelp' ? 'Yelp' : 'BBB',
    r.rating !== null && r.rating !== undefined ? String(r.rating) : '',
    r.reviewDate || '',
    r.reviewText || '',
    formatMatchTypeLabel(r.matchType),
    r.sourceUrl || '',
    r.collectionStatus || '',
  ];
}

export function exportReviewsToCsv(records) {
  const rows = (records || []).map(reviewRecordToRow);
  return '\uFEFF' + buildCsvString(REVIEW_EXPORT_HEADERS, rows);
}

export function exportReviewsToJson(records) {
  return JSON.stringify(
    (records || []).map((r) => ({
      'Business Name': r.businessName || '',
      'Business Location': r.businessLocation || '',
      Platform: r.platform === 'yelp' ? 'Yelp' : 'BBB',
      Rating: r.rating !== null && r.rating !== undefined ? r.rating : '',
      'Review Date': r.reviewDate || '',
      'Review Text': r.reviewText || '',
      'Match Type': formatMatchTypeLabel(r.matchType),
      'Source URL': r.sourceUrl || '',
      'Collection Status': r.collectionStatus || '',
    })),
    null,
    2
  );
}

export function exportReviewsToXlsx(filename, records) {
  const rows = (records || []).map(reviewRecordToRow);
  return exportToXlsxFile(filename, 'Reviews', REVIEW_EXPORT_HEADERS, rows);
}

export function formatReviewsTextCopy(records) {
  return (records || [])
    .map((r) => {
      const matchBadge = r.matchType === 'exact' ? 'Exact Match' : r.matchType === 'category' ? 'Service Category' : 'SIMILAR BUSINESS';
      const header = `[${String(r.platform || '').toUpperCase()}] ${r.businessName}${r.rating !== null && r.rating !== undefined ? ` — ${r.rating}★` : ''}${r.reviewDate ? ` (${r.reviewDate})` : ''} [${matchBadge}]`;
      const body = r.reviewText || r.limitationNote || r.collectionStatus || '';
      return `${header}\n${body}\nSource: ${r.sourceUrl || ''}`;
    })
    .join('\n\n');
}
