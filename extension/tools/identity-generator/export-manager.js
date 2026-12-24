/**
 * Advance Toolkit — Identity Generator Export Manager (CSV UTF-8 BOM, XLSX, JSON, TXT)
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { buildCsvString, buildXlsxBytes } from '../xlsx-exporter.js';

function getColumnsAndRows(records, scope = 'full') {
  if (scope === 'names') {
    const headers = ['Data Label', 'Full Name', 'First Name', 'Middle Name', 'Last Name', 'Native Script', 'Gender', 'Country'];
    const rows = records.map((r) => [
      r.dataLabel || 'FICTIONAL TEST DATA',
      r.fullName || '',
      r.firstName || '',
      r.middleName || '',
      r.lastName || '',
      r.nativeName || '',
      r.gender || '',
      r.country || '',
    ]);
    return { headers, rows, sheetName: 'Generated Names' };
  }

  if (scope === 'usernames') {
    const headers = ['Full Name', 'Username', 'Suggested Email', 'Availability Status', 'Syntax Valid', 'Candidates'];
    const rows = records.map((r) => [
      r.fullName || '',
      r.username || '',
      r.suggestedEmail || '',
      r.availabilityStatus || 'Unknown',
      r.syntaxValid ? 'Valid' : 'Check Syntax',
      (r.usernameCandidates || []).join(', '),
    ]);
    return { headers, rows, sheetName: 'Usernames' };
  }

  if (scope === 'emails') {
    const headers = ['Suggested Test Email (Preview)', 'Username', 'Provider Domain', 'Availability Status', 'Full Name', 'Data Label'];
    const rows = records.map((r) => [
      r.suggestedEmail || '',
      r.username || '',
      r.emailDomain || '',
      r.availabilityStatus || 'Unknown',
      r.fullName || '',
      r.dataLabel || 'FICTIONAL TEST DATA',
    ]);
    return { headers, rows, sheetName: 'Suggested Emails' };
  }

  const headers = [
    'Data Label',
    'Full Name',
    'First Name',
    'Middle Name',
    'Last Name',
    'Native Name',
    'Gender',
    'Age',
    'Date of Birth',
    'Username',
    'Suggested Test Email',
    'Availability Status',
    'Test Phone',
    'Street Address',
    'City',
    'State / Region',
    'Postal Code',
    'Country',
    'Occupation',
    'Fictional Company',
    'Example Website',
    'Nationality',
    'Language',
    'Time Zone',
  ];

  const rows = records.map((r) => [
    r.dataLabel || 'FICTIONAL TEST DATA',
    r.fullName || '',
    r.firstName || '',
    r.middleName || '',
    r.lastName || '',
    r.nativeName || '',
    r.gender || '',
    r.age ?? '',
    r.dob || '',
    r.username || '',
    r.suggestedEmail || '',
    r.availabilityStatus || 'Unknown',
    r.phone || '',
    r.streetAddress || '',
    r.city || '',
    r.state || '',
    r.postalCode || '',
    r.country || '',
    r.occupation || '',
    r.company || '',
    r.websitePlaceholder || '',
    r.nationality || '',
    r.language || '',
    r.timezone || '',
  ]);

  return { headers, rows, sheetName: 'Fictional Identities' };
}

export function buildIdentityCsvExport(records, scope = 'full') {
  const { headers, rows } = getColumnsAndRows(records, scope);
  return buildCsvString(headers, rows);
}

export function buildIdentityXlsxExport(records, scope = 'full') {
  const { headers, rows, sheetName } = getColumnsAndRows(records, scope);
  return buildXlsxBytes(sheetName, headers, rows);
}

export function buildIdentityJsonExport(records, scope = 'full') {
  if (scope === 'names') {
    return JSON.stringify(
      records.map((r) => ({
        dataLabel: r.dataLabel,
        fullName: r.fullName,
        firstName: r.firstName,
        middleName: r.middleName,
        lastName: r.lastName,
        nativeName: r.nativeName,
        gender: r.gender,
        country: r.country,
      })),
      null,
      2
    );
  }
  if (scope === 'usernames') {
    return JSON.stringify(
      records.map((r) => ({
        username: r.username,
        suggestedEmail: r.suggestedEmail,
        availabilityStatus: r.availabilityStatus,
        candidates: r.usernameCandidates,
      })),
      null,
      2
    );
  }
  if (scope === 'emails') {
    return JSON.stringify(
      records.map((r) => ({
        suggestedEmail: r.suggestedEmail,
        emailDomain: r.emailDomain,
        availabilityStatus: r.availabilityStatus,
        dataLabel: r.dataLabel,
      })),
      null,
      2
    );
  }
  return JSON.stringify(records, null, 2);
}

export function buildIdentityTxtExport(records, scope = 'full') {
  if (scope === 'names') {
    return records.map((r) => r.fullName).filter(Boolean).join('\n');
  }
  if (scope === 'usernames') {
    return records.map((r) => r.username).filter(Boolean).join('\n');
  }
  if (scope === 'emails') {
    return records.map((r) => r.suggestedEmail).filter(Boolean).join('\n');
  }
  return records
    .map(
      (r, idx) =>
        `[${idx + 1}] ${r.fullName} (${r.dataLabel || 'FICTIONAL TEST DATA'})\n` +
        `    Username: ${r.username} | Suggested Email: ${r.suggestedEmail} [${r.availabilityStatus}]\n` +
        `    Demographics: ${r.gender}, Age ${r.age} (${r.dob}) | ${r.country}\n` +
        `    Test Phone: ${r.phone}\n` +
        `    Test Address: ${r.fullAddress}\n` +
        `    Work: ${r.occupation} at ${r.company} (${r.websitePlaceholder})`
    )
    .join('\n\n');
}
