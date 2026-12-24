/**
 * Advance Toolkit — Email Finder Export Manager
 * Exports All or Filtered results to TXT, CSV, XLSX, and JSON.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { buildCsvString, buildXlsxBytes } from '../xlsx-exporter.js';

const EXPORT_HEADERS = [
  'Email Address',
  'Email Type',
  'Domain',
  'Source URL',
  'Extraction Method',
  'Verification Status',
];

function toRowValues(record) {
  return [
    String(record.email || ''),
    String(record.emailType || ''),
    String(record.domain || ''),
    String(record.sourceUrl || ''),
    String(record.extractionMethod || ''),
    String(record.verificationStatus || 'Unverified'),
  ];
}

export function buildEmailFinderTxtExport(records, detailed = false) {
  if (!detailed) {
    return (records || []).map((r) => r.email).join('\n');
  }
  const lines = [EXPORT_HEADERS.join('\t')];
  for (const r of records || []) {
    lines.push(toRowValues(r).join('\t'));
  }
  return lines.join('\n');
}

export function buildEmailFinderCsvExport(records) {
  const rows = (records || []).map(toRowValues);
  return buildCsvString(EXPORT_HEADERS, rows);
}

export function buildEmailFinderXlsxExport(records) {
  const rows = (records || []).map(toRowValues);
  return buildXlsxBytes('Extracted Emails', EXPORT_HEADERS, rows);
}

export function buildEmailFinderJsonExport(records) {
  const payload = (records || []).map((r) => ({
    email: r.email,
    emailType: r.emailType,
    domain: r.domain,
    sourceUrl: r.sourceUrl,
    extractionMethod: r.extractionMethod,
    verificationStatus: r.verificationStatus,
  }));
  return JSON.stringify(payload, null, 2);
}
