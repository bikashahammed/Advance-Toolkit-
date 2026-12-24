/**
 * Advance Toolkit — B2B Lead Enrichment Types & Helpers (Web App)
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { parseCsvText } from './processors';

export type VerificationState =
  | 'Verified'
  | 'Publicly Listed'
  | 'Partially Verified'
  | 'Unverified'
  | 'Not Found'
  | 'Conflicting Information';

export interface FieldProvenance {
  value: string;
  sourceUrl: string;
  verificationStatus: VerificationState;
  confidence: string;
  lastChecked: string;
}

export interface B2BInputLead {
  rowIndex?: number;
  companyName?: string;
  website?: string;
  businessEmail?: string;
  phoneNumber?: string;
  linkedInUrl?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  industry?: string;
  businessCategory?: string;
  contactPerson?: string;
  jobTitle?: string;
  isDemo?: boolean;
  isDuplicate?: boolean;
}

export interface EnrichedB2BRecord {
  id: string;
  isDemo?: boolean;
  isDuplicate?: boolean;
  status: 'pending' | 'processing' | 'enriched' | 'partial' | 'failed' | 'duplicate';
  overallVerificationStatus: VerificationState;
  completenessScore: number;
  newlyDiscoveredFields: string[];
  warnings: string[];
  sourcesScanned: string[];
  lastChecked: string;
  originalInput: B2BInputLead;
  fields: Record<string, string>;
  fieldMeta: Record<string, FieldProvenance>;
}

export const ENRICHMENT_FIELD_CATALOG: Array<{
  key: string;
  label: string;
  group: 'Company' | 'Social' | 'Contact' | 'Provenance';
  isUrl?: boolean;
  isPhone?: boolean;
}> = [
  { key: 'companyName', label: 'Company Name', group: 'Company' },
  { key: 'officialWebsite', label: 'Official Website', group: 'Company', isUrl: true },
  { key: 'businessEmail', label: 'Business Email', group: 'Company' },
  { key: 'phoneNumber', label: 'Business Phone', group: 'Company', isPhone: true },
  { key: 'address', label: 'Full Address', group: 'Company' },
  { key: 'city', label: 'City', group: 'Company' },
  { key: 'state', label: 'State / Province', group: 'Company' },
  { key: 'country', label: 'Country', group: 'Company' },
  { key: 'industry', label: 'Industry', group: 'Company' },
  { key: 'businessCategory', label: 'Business Category', group: 'Company' },
  { key: 'companyDescription', label: 'Company Description', group: 'Company' },
  { key: 'companySize', label: 'Company Size / Employees', group: 'Company' },
  { key: 'yearFounded', label: 'Year Founded', group: 'Company' },
  { key: 'linkedInUrl', label: 'LinkedIn Company URL', group: 'Social', isUrl: true },
  { key: 'facebookUrl', label: 'Facebook URL', group: 'Social', isUrl: true },
  { key: 'instagramUrl', label: 'Instagram URL', group: 'Social', isUrl: true },
  { key: 'twitterUrl', label: 'Twitter / X URL', group: 'Social', isUrl: true },
  { key: 'otherSocialUrls', label: 'Other Social Profiles', group: 'Social' },
  { key: 'contactPerson', label: 'Contact Person Name', group: 'Contact' },
  { key: 'jobTitle', label: 'Job Title / Role', group: 'Contact' },
  { key: 'personalBusinessEmail', label: 'Professional Email', group: 'Contact' },
  { key: 'contactLinkedInUrl', label: 'Contact LinkedIn Profile', group: 'Contact', isUrl: true },
  { key: 'sourceUrl', label: 'Primary Source URL', group: 'Provenance', isUrl: true },
];

export const MAPPABLE_INPUT_FIELDS = [
  { key: 'companyName', label: 'Company Name' },
  { key: 'website', label: 'Website / Domain' },
  { key: 'businessEmail', label: 'Business Email' },
  { key: 'phoneNumber', label: 'Phone Number' },
  { key: 'linkedInUrl', label: 'LinkedIn URL' },
  { key: 'address', label: 'Address' },
  { key: 'city', label: 'City' },
  { key: 'state', label: 'State' },
  { key: 'country', label: 'Country' },
  { key: 'industry', label: 'Industry' },
  { key: 'contactPerson', label: 'Contact Person' },
  { key: 'jobTitle', label: 'Job Title' },
];

export function normalizeDomainFromUrlOrEmail(input?: string): string {
  const s = String(input || '').trim();
  if (!s) return '';
  if (s.includes('@') && !/^https?:\/\//i.test(s)) {
    const dom = s.split('@')[1]?.toLowerCase().trim() || '';
    return dom.replace(/^www\./, '');
  }
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    return u.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function normalizeWebsiteUrl(raw?: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    if (!['http:', 'https:'].includes(u.protocol)) return '';
    return u.toString();
  } catch {
    return '';
  }
}

export function autoMapB2BColumns(headers: string[]): Record<string, string> {
  const mapping: Record<string, string> = {};
  const rules: Array<[string, RegExp]> = [
    ['companyName', /^(company|business|organization|org|account|name|company_name|business_name)$/i],
    ['website', /^(website|web|url|domain|site|company_website|homepage)$/i],
    ['businessEmail', /^(email|business_email|work_email|mail|contact_email|e-mail)$/i],
    ['phoneNumber', /^(phone|tel|telephone|mobile|phone_number|business_phone)$/i],
    ['linkedInUrl', /^(linkedin|linkedin_url|linkedin_company|company_linkedin)$/i],
    ['address', /^(address|street|full_address|location_address)$/i],
    ['city', /^(city|town)$/i],
    ['state', /^(state|province|region)$/i],
    ['country', /^(country|nation)$/i],
    ['industry', /^(industry|category|sector|niche)$/i],
    ['contactPerson', /^(contact|contact_person|person|founder|ceo|owner|full_name)$/i],
    ['jobTitle', /^(title|job_title|role|position)$/i],
  ];

  for (const [fieldKey, regex] of rules) {
    const exact = headers.find((h) => regex.test(h.trim().replace(/\s+/g, '_')));
    if (exact) {
      mapping[fieldKey] = exact;
      continue;
    }
    const partial = headers.find((h) => {
      const low = h.toLowerCase();
      if (fieldKey === 'companyName') return low.includes('company') || low.includes('business name') || low === 'name';
      if (fieldKey === 'website') return low.includes('website') || low.includes('domain') || low.includes('url');
      if (fieldKey === 'businessEmail') return low.includes('email') || low.includes('mail');
      if (fieldKey === 'phoneNumber') return low.includes('phone') || low.includes('tel');
      if (fieldKey === 'linkedInUrl') return low.includes('linkedin');
      if (fieldKey === 'address') return low.includes('address');
      if (fieldKey === 'city') return low.includes('city');
      if (fieldKey === 'state') return low.includes('state') || low.includes('province');
      if (fieldKey === 'country') return low.includes('country');
      if (fieldKey === 'industry') return low.includes('industry') || low.includes('category');
      if (fieldKey === 'contactPerson') return low.includes('contact') || low.includes('person') || low.includes('founder');
      if (fieldKey === 'jobTitle') return low.includes('title') || low.includes('role');
      return false;
    });
    mapping[fieldKey] = partial || '';
  }
  return mapping;
}

export function parseB2BCsv(text: string) {
  return parseCsvText(text);
}

export function buildInputRecordsFromCsv(
  csvRows: Array<Record<string, string>>,
  colMap: Record<string, string>
): B2BInputLead[] {
  return csvRows
    .map((row, idx) => ({
      rowIndex: idx + 1,
      companyName: colMap.companyName ? String(row[colMap.companyName] || '').trim() : '',
      website: colMap.website ? String(row[colMap.website] || '').trim() : '',
      businessEmail: colMap.businessEmail ? String(row[colMap.businessEmail] || '').trim() : '',
      phoneNumber: colMap.phoneNumber ? String(row[colMap.phoneNumber] || '').trim() : '',
      linkedInUrl: colMap.linkedInUrl ? String(row[colMap.linkedInUrl] || '').trim() : '',
      address: colMap.address ? String(row[colMap.address] || '').trim() : '',
      city: colMap.city ? String(row[colMap.city] || '').trim() : '',
      state: colMap.state ? String(row[colMap.state] || '').trim() : '',
      country: colMap.country ? String(row[colMap.country] || '').trim() : '',
      industry: colMap.industry ? String(row[colMap.industry] || '').trim() : '',
      contactPerson: colMap.contactPerson ? String(row[colMap.contactPerson] || '').trim() : '',
      jobTitle: colMap.jobTitle ? String(row[colMap.jobTitle] || '').trim() : '',
    }))
    .filter((r) => Object.values(r).some((v) => typeof v === 'string' && v.trim() !== ''));
}

export function parseB2BBulkText(rawText: string): B2BInputLead[] {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  return lines.map((line, idx) => {
    const parts = line.includes('|')
      ? line.split('|').map((s) => s.trim())
      : line.includes('\t')
      ? line.split('\t').map((s) => s.trim())
      : line.includes(',') && !/^https?:\/\//i.test(line)
      ? line.split(',').map((s) => s.trim())
      : [line];

    const rec: B2BInputLead = {
      rowIndex: idx + 1,
      companyName: '',
      website: '',
      businessEmail: '',
      phoneNumber: '',
      linkedInUrl: '',
    };

    for (const part of parts) {
      if (!part) continue;
      if (/linkedin\.com\//i.test(part) && !rec.linkedInUrl) {
        rec.linkedInUrl = normalizeWebsiteUrl(part) || part;
      } else if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(part) && !rec.businessEmail) {
        rec.businessEmail = part.toLowerCase();
      } else if (
        /^(https?:\/\/|www\.)/i.test(part) ||
        (/^[a-z0-9-]+\.[a-z]{2,}(\/.*)?$/i.test(part) && !part.includes(' '))
      ) {
        if (!rec.website) rec.website = normalizeWebsiteUrl(part) || part;
      } else if (/^\+?[\d\s().-]{7,20}$/.test(part) && (part.match(/\d/g) || []).length >= 7 && !rec.phoneNumber) {
        rec.phoneNumber = part;
      } else if (!rec.companyName) {
        rec.companyName = part;
      }
    }

    if (!rec.website && rec.businessEmail) {
      const dom = rec.businessEmail.split('@')[1];
      if (dom && !/^(gmail|yahoo|outlook|hotmail|icloud|proton|protonmail|aol|live|zoho|mail)\./i.test(dom)) {
        rec.website = `https://${dom}`;
      }
    }
    return rec;
  });
}

export function computeRecordDedupeKeys(rec: B2BInputLead & { officialWebsite?: string }): string[] {
  const keys: string[] = [];
  const dom = normalizeDomainFromUrlOrEmail(rec.website || rec.officialWebsite || rec.businessEmail);
  if (dom) keys.push(`dom:${dom}`);
  const em = String(rec.businessEmail || '').trim().toLowerCase();
  if (em) keys.push(`email:${em}`);
  const li = String(rec.linkedInUrl || '').trim().toLowerCase().replace(/\/+$/, '');
  if (li) keys.push(`li:${li}`);
  const co = String(rec.companyName || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
  if (co && !dom) keys.push(`co:${co}`);
  return keys;
}

export function detectDuplicatesInInputList(records: B2BInputLead[]): B2BInputLead[] {
  const seen = new Set<string>();
  return records.map((rec) => {
    const keys = computeRecordDedupeKeys(rec);
    const isDuplicate = keys.some((k) => seen.has(k));
    keys.forEach((k) => seen.add(k));
    return { ...rec, isDuplicate };
  });
}

export function computeCompletenessScore(fields: Record<string, string>): number {
  const trackedKeys = [
    'companyName',
    'officialWebsite',
    'businessEmail',
    'phoneNumber',
    'address',
    'city',
    'country',
    'industry',
    'companyDescription',
    'companySize',
    'linkedInUrl',
    'contactPerson',
  ];
  let filled = 0;
  for (const k of trackedKeys) {
    if (fields[k] && String(fields[k]).trim()) filled++;
  }
  return Math.round((filled / trackedKeys.length) * 100);
}

export function createInitialEnrichedRecord(input: B2BInputLead, idx = 0): EnrichedB2BRecord {
  const now = new Date().toISOString();
  const baseFields: Record<string, string> = {
    companyName: input.companyName || '',
    officialWebsite: normalizeWebsiteUrl(input.website) || input.website || '',
    businessEmail: (input.businessEmail || '').trim().toLowerCase(),
    phoneNumber: (input.phoneNumber || '').trim(),
    address: (input.address || '').trim(),
    city: (input.city || '').trim(),
    state: (input.state || '').trim(),
    country: (input.country || '').trim(),
    industry: (input.industry || '').trim(),
    businessCategory: (input.businessCategory || '').trim(),
    companyDescription: '',
    companySize: '',
    yearFounded: '',
    linkedInUrl: (input.linkedInUrl || '').trim(),
    facebookUrl: '',
    instagramUrl: '',
    twitterUrl: '',
    otherSocialUrls: '',
    contactPerson: (input.contactPerson || '').trim(),
    jobTitle: (input.jobTitle || '').trim(),
    personalBusinessEmail: '',
    contactLinkedInUrl: '',
    sourceUrl: normalizeWebsiteUrl(input.website) || input.linkedInUrl || '',
  };

  const fieldMeta: Record<string, FieldProvenance> = {};
  for (const [k, v] of Object.entries(baseFields)) {
    fieldMeta[k] = {
      value: v,
      sourceUrl: v ? 'User Input' : '',
      verificationStatus: v ? 'Unverified' : 'Not Found',
      confidence: v ? 'Provided' : 'None',
      lastChecked: now,
    };
  }

  return {
    id: `b2b_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
    isDemo: Boolean(input.isDemo),
    isDuplicate: Boolean(input.isDuplicate),
    status: input.isDuplicate ? 'duplicate' : 'pending',
    overallVerificationStatus: 'Unverified',
    completenessScore: computeCompletenessScore(baseFields),
    newlyDiscoveredFields: [],
    warnings: [],
    sourcesScanned: [],
    lastChecked: now,
    originalInput: { ...input },
    fields: baseFields,
    fieldMeta,
  };
}

export function getB2BDemoInputs(): B2BInputLead[] {
  return [
    {
      companyName: '[DEMO] Internet Assigned Numbers Authority',
      website: 'https://www.iana.org',
      businessEmail: '',
      phoneNumber: '',
      linkedInUrl: '',
      isDemo: true,
    },
    {
      companyName: '[DEMO] Example Domain Organization',
      website: 'https://example.com',
      businessEmail: '',
      phoneNumber: '',
      linkedInUrl: '',
      isDemo: true,
    },
    {
      companyName: '[DEMO] Cloudflare Inc.',
      website: 'https://www.cloudflare.com',
      businessEmail: '',
      phoneNumber: '',
      linkedInUrl: 'https://www.linkedin.com/company/cloudflare',
      isDemo: true,
    },
  ];
}
