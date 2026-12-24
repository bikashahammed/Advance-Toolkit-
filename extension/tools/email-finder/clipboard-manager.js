/**
 * Advance Toolkit — Email Finder Clipboard Manager
 * Strictly formats clipboard output with ONLY email addresses, one per line.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

export function formatBareEmailsForClipboard(records) {
  const seen = new Set();
  const out = [];
  for (const r of records || []) {
    const email = String(r && r.email ? r.email : r || '').trim().toLowerCase();
    if (!email || seen.has(email)) continue;
    seen.add(email);
    out.push(email);
  }
  return out.join('\n');
}

export function buildAllEmailsCopyText(records) {
  return formatBareEmailsForClipboard(records);
}

export function buildSelectedEmailsCopyText(records, selectedEmailsSet) {
  const filtered = (records || []).filter((r) => selectedEmailsSet && selectedEmailsSet.has(r.email));
  return formatBareEmailsForClipboard(filtered);
}

export function buildGmailCopyText(records) {
  return formatBareEmailsForClipboard((records || []).filter((r) => r.isGmail));
}

export function buildBusinessEmailsCopyText(records) {
  return formatBareEmailsForClipboard((records || []).filter((r) => r.isBusiness || r.isCustomDomain));
}

export function buildUniqueEmailsCopyText(records) {
  return formatBareEmailsForClipboard(records);
}
