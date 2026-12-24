/**
 * Advance Toolkit — Row-Level Social Media Integration Bridge & Integrity Engine
 * Reuses the existing Social Profile Link Organizer engine (src/lib/socialScanner.ts).
 * STRICT PLATFORM LIMIT: Facebook, Instagram, LinkedIn, Twitter / X ONLY.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import {
  detectSocialPlatformAndType,
  isNotFoundSocialItem,
  isSameSiteDomain,
  normalizeSocialUrlForDedupe,
  runSocialWebsiteScan,
  validateTargetWebsiteUrl,
  type SocialProfileItem,
} from './socialScanner';

export type AllowedSocialPlatform = 'Facebook' | 'Instagram' | 'LinkedIn' | 'X (Twitter)';
export type SocialColumnKey = 'facebook' | 'instagram' | 'linkedin' | 'twitterX';

export const ALLOWED_FOUR_PLATFORMS: readonly AllowedSocialPlatform[] = [
  'Facebook',
  'Instagram',
  'LinkedIn',
  'X (Twitter)',
] as const;

export const ALLOWED_FOUR_PLATFORM_SET = new Set<string>(ALLOWED_FOUR_PLATFORMS);

export type SocialExtractionStatus =
  | 'Pending'
  | 'Scanning'
  | 'Found'
  | 'Not Found'
  | 'Failed'
  | 'No Website'
  | 'Conflict'
  | 'Cancelled';

export type VerificationStatus = 'Verified' | 'Unverified' | 'Missing';

export interface GmapsBusinessRecord {
  // Exact 23 Master Columns (in order)
  businessId: string; // 1. Business ID (BUS-000001)
  businessName: string; // 2. Business Name
  phoneNumber: string; // 3. Phone Number
  websiteUrl: string; // 4. Website
  address: string; // 5. Address
  city: string; // 6. City
  state: string; // 7. State
  zipCode: string; // 8. ZIP Code
  country: string; // 9. Country
  category: string; // 10. Business Category
  googleMapsUrl: string; // 11. Google Maps URL
  rating: string; // 12. Business Rating
  reviewCount: string; // 13. Review Count
  facebook: string; // 14. Facebook
  instagram: string; // 15. Instagram
  linkedin: string; // 16. LinkedIn
  twitterX: string; // 17. Twitter/X
  phoneSourceUrl: string; // 18. Phone Source URL
  websiteSourceUrl: string; // 19. Website Source URL
  socialSourceUrl: string; // 20. Social Source URL
  phoneVerificationStatus: VerificationStatus; // 21. Phone Verification Status
  websiteVerificationStatus: VerificationStatus; // 22. Website Verification Status
  socialExtractionStatus: SocialExtractionStatus; // 23. Social Extraction Status

  // Internal persistent metadata (not exported as extra columns)
  websiteDomain: string;
  activeJobId: string;
  conflictFlag: boolean;
  conflictReason: string;
  source: 'Google Places' | 'OpenStreetMap' | 'Photon' | 'Nominatim';
  lat?: number;
  lon?: number;
  osmId?: string;
  wikidata?: string;
  socialsAttempted?: boolean;
}

export interface SocialScanJob {
  jobId: string;
  businessId: string;
  businessName: string;
  googleMapsUrl: string;
  websiteUrl: string;
  websiteDomain: string;
  status: 'queued' | 'scanning' | 'completed' | 'failed' | 'cancelled';
  attempt: number;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  error?: string;
}

export interface ValidatedSocialCandidate {
  platform: AllowedSocialPlatform;
  column: SocialColumnKey;
  url: string;
  dedupeKey: string;
  sourcePageUrl: string;
}

export interface SocialScanCallbackResult {
  jobId: string;
  businessId: string;
  websiteDomain: string;
  status: 'Found' | 'Not Found' | 'Failed' | 'Cancelled';
  facebook: string[];
  instagram: string[];
  linkedin: string[];
  twitterX: string[];
  socialSourceUrls: string[];
  profileSources?: Array<{ platform: AllowedSocialPlatform; url: string; sourcePageUrl: string }>;
  error?: string;
  discardedUnsupportedCount?: number;
  rawCallbackAt?: string;
}

export interface UnmatchedSocialEntry {
  id: string;
  businessId: string;
  jobId: string;
  websiteDomain: string;
  reason: string;
  conflictingBusinessIds?: string[];
  urls: string[];
  sourcePageUrl: string;
  timestamp: string;
  type: 'unmatched' | 'stale-job' | 'domain-mismatch' | 'cross-business-conflict' | 'rejected-platform';
}

export interface MasterSocialState {
  records: GmapsBusinessRecord[];
  activeJobs: Record<string, SocialScanJob>;
  completedJobIds: string[];
  unmatchedResults: UnmatchedSocialEntry[];
  ignoredDuplicatesCount: number;
  discardedPlatformCount: number;
}

export interface IntegrityValidationReport {
  valid: boolean;
  checkedAt: string;
  uniqueBusinessIds: boolean;
  errors: string[];
  warnings: string[];
  stats: {
    totalRows: number;
    conflictRows: number;
    unmatchedEntries: number;
    invalidPlatformCells: number;
    duplicateBusinessIds: number;
    duplicateSocialCrossRow: number;
  };
}

let businessIdCounter = 0;
let jobIdCounter = 0;

export function resetIdCountersForTest(startBusiness = 0, startJob = 0): void {
  businessIdCounter = startBusiness;
  jobIdCounter = startJob;
}

export function syncBusinessIdCounterFromExisting(records: GmapsBusinessRecord[]): void {
  for (const r of records) {
    const m = /^BUS-(\d+)$/.exec(String(r.businessId || ''));
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > businessIdCounter) businessIdCounter = n;
    }
  }
}

export function allocateBusinessId(): string {
  businessIdCounter += 1;
  return `BUS-${String(businessIdCounter).padStart(6, '0')}`;
}

export function createScanJobId(businessId: string): string {
  jobIdCounter += 1;
  return `JOB-${businessId}-${Date.now()}-${jobIdCounter}`;
}

export function extractDomainHost(rawUrl: string): string {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  try {
    const candidate = /^https?:\/\//i.test(s) ? s : `https://${s}`;
    const u = new URL(candidate);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return u.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function mapPlatformToColumn(platform: string): { platform: AllowedSocialPlatform; column: SocialColumnKey } | null {
  const clean = String(platform || '').trim().toLowerCase();
  if (clean === 'facebook' || clean === 'fb') return { platform: 'Facebook', column: 'facebook' };
  if (clean === 'instagram' || clean === 'ig') return { platform: 'Instagram', column: 'instagram' };
  if (clean === 'linkedin' || clean === 'li') return { platform: 'LinkedIn', column: 'linkedin' };
  if (clean === 'x (twitter)' || clean === 'twitter/x' || clean === 'twitter / x' || clean === 'twitter' || clean === 'x') {
    return { platform: 'X (Twitter)', column: 'twitterX' };
  }
  return null;
}

export function splitCellUrls(cell: string): string[] {
  return String(cell || '')
    .split(/\s*\|\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function joinCellUrls(urls: string[]): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of urls) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) continue;
    const key = normalizeSocialUrlForDedupe(trimmed) || trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out.join(' | ');
}

/**
 * Strictly validates a URL against the 4 allowed social platforms using the shared
 * Social Profile Link Organizer detector (detectSocialPlatformAndType).
 */
export function validateFourPlatformUrl(rawUrl: string): {
  platform: AllowedSocialPlatform;
  column: SocialColumnKey;
  profileUrl: string;
  dedupeKey: string;
} | null {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return null;
  const detected = detectSocialPlatformAndType(trimmed);
  if (!detected) return null;
  if (!ALLOWED_FOUR_PLATFORM_SET.has(detected.platform)) return null;
  const mapped = mapPlatformToColumn(detected.platform);
  if (!mapped) return null;
  return {
    platform: mapped.platform,
    column: mapped.column,
    profileUrl: detected.profileUrl,
    dedupeKey: detected.dedupeKey,
  };
}

/**
 * Filters raw SocialProfileItem[] returned by Social Profile Link Organizer down to
 * ONLY the 4 allowed platforms AND strictly verified on the business's own website domain.
 */
export function filterProfilesToFourPlatformsAndDomain(
  profiles: SocialProfileItem[],
  expectedWebsiteDomain: string
): {
  facebook: string[];
  instagram: string[];
  linkedin: string[];
  twitterX: string[];
  socialSourceUrls: string[];
  profileSources: Array<{ platform: AllowedSocialPlatform; url: string; sourcePageUrl: string }>;
  discardedUnsupportedCount: number;
  offDomainRejected: Array<{ url: string; sourcePageUrl: string }>;
} {
  const buckets: Record<SocialColumnKey, string[]> = {
    facebook: [],
    instagram: [],
    linkedin: [],
    twitterX: [],
  };
  const seenKeys = new Set<string>();
  const sourceUrlSet = new Set<string>();
  const profileSources: Array<{ platform: AllowedSocialPlatform; url: string; sourcePageUrl: string }> = [];
  const offDomainRejected: Array<{ url: string; sourcePageUrl: string }> = [];
  let discardedUnsupportedCount = 0;

  for (const item of profiles || []) {
    if (!item || isNotFoundSocialItem(item)) continue;
    const rawProfileUrl = String(item.profileUrl || '').trim();
    if (!rawProfileUrl) continue;

    // 1. Validate strictly against 4 allowed platforms using existing detector
    const validated = validateFourPlatformUrl(rawProfileUrl);
    if (!validated) {
      discardedUnsupportedCount += 1;
      continue;
    }

    // 2. Enforce strict website-domain ownership of the source page URL
    const sourcePageUrl = String(item.sourcePageUrl || '').trim();
    if (expectedWebsiteDomain && sourcePageUrl) {
      const sourceHost = extractDomainHost(sourcePageUrl);
      if (sourceHost && !isSameSiteDomain(sourceHost, expectedWebsiteDomain)) {
        offDomainRejected.push({ url: validated.profileUrl, sourcePageUrl });
        continue;
      }
    }

    if (seenKeys.has(validated.dedupeKey)) continue;
    seenKeys.add(validated.dedupeKey);

    buckets[validated.column].push(validated.profileUrl);
    if (sourcePageUrl) sourceUrlSet.add(sourcePageUrl);
    profileSources.push({
      platform: validated.platform,
      url: validated.profileUrl,
      sourcePageUrl,
    });
  }

  return {
    facebook: buckets.facebook,
    instagram: buckets.instagram,
    linkedin: buckets.linkedin,
    twitterX: buckets.twitterX,
    socialSourceUrls: Array.from(sourceUrlSet),
    profileSources,
    discardedUnsupportedCount,
    offDomainRejected,
  };
}

export function createSocialScanJobForRecord(record: GmapsBusinessRecord, previousAttempt = 0): SocialScanJob | null {
  const valid = validateTargetWebsiteUrl(record.websiteUrl || '');
  if (!valid.valid || !valid.url || !valid.hostname) {
    return null;
  }
  const domain = valid.hostname.toLowerCase().replace(/^www\./, '');
  return {
    jobId: createScanJobId(record.businessId),
    businessId: record.businessId,
    businessName: record.businessName,
    googleMapsUrl: record.googleMapsUrl,
    websiteUrl: valid.url,
    websiteDomain: domain,
    status: 'queued',
    attempt: previousAttempt + 1,
    createdAt: new Date().toISOString(),
  };
}

function makeUnmatchedEntry(
  partial: Omit<UnmatchedSocialEntry, 'id' | 'timestamp'>
): UnmatchedSocialEntry {
  return {
    ...partial,
    id: `unm_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    timestamp: new Date().toISOString(),
  };
}

function buildSocialOwnershipIndex(
  records: GmapsBusinessRecord[],
  excludeBusinessId?: string
): Map<string, string[]> {
  const map = new Map<string, string[]>();
  const cols: SocialColumnKey[] = ['facebook', 'instagram', 'linkedin', 'twitterX'];
  for (const rec of records) {
    if (excludeBusinessId && rec.businessId === excludeBusinessId) continue;
    for (const col of cols) {
      for (const u of splitCellUrls(rec[col])) {
        const key = normalizeSocialUrlForDedupe(u) || u.toLowerCase();
        if (!key) continue;
        const owners = map.get(key) || [];
        if (!owners.includes(rec.businessId)) owners.push(rec.businessId);
        map.set(key, owners);
      }
    }
  }
  return map;
}

/**
 * PURE, DETERMINISTIC reducer that matches an async social scan result strictly
 * by Business ID + active Job ID (NEVER by business name or array index).
 * Isolates stale jobs, duplicates, cancelled jobs, domain mismatches, non-4-platform URLs,
 * and cross-business duplicate social URL conflicts.
 */
export function applySocialResultToMaster(
  state: MasterSocialState,
  result: SocialScanCallbackResult
): MasterSocialState {
  const completedSet = new Set(state.completedJobIds);
  const nextUnmatched = [...state.unmatchedResults];
  let ignoredDuplicatesCount = state.ignoredDuplicatesCount;
  let discardedPlatformCount = state.discardedPlatformCount + (result.discardedUnsupportedCount || 0);

  const rowIdx = state.records.findIndex((r) => r.businessId === result.businessId);
  if (rowIdx < 0) {
    nextUnmatched.push(
      makeUnmatchedEntry({
        businessId: result.businessId || 'UNKNOWN',
        jobId: result.jobId || 'UNKNOWN',
        websiteDomain: result.websiteDomain || '',
        reason: `Unknown Business ID "${result.businessId}". Result quarantined without guessing.`,
        urls: [...result.facebook, ...result.instagram, ...result.linkedin, ...result.twitterX],
        sourcePageUrl: result.socialSourceUrls.join(' | '),
        type: 'unmatched',
      })
    );
    return { ...state, unmatchedResults: nextUnmatched, discardedPlatformCount };
  }

  const target = state.records[rowIdx];
  const activeJob = state.activeJobs[result.businessId];

  // Duplicate callback protection (same jobId already processed)
  if (result.jobId && completedSet.has(result.jobId)) {
    ignoredDuplicatesCount += 1;
    return { ...state, ignoredDuplicatesCount, discardedPlatformCount };
  }

  // Cancelled job protection: never mutate row once cancelled
  if (activeJob && activeJob.status === 'cancelled' && activeJob.jobId === result.jobId) {
    completedSet.add(result.jobId);
    return {
      ...state,
      completedJobIds: Array.from(completedSet),
      discardedPlatformCount,
    };
  }

  // Delayed/stale Job ID protection
  if (!activeJob || activeJob.jobId !== result.jobId) {
    nextUnmatched.push(
      makeUnmatchedEntry({
        businessId: result.businessId,
        jobId: result.jobId || 'MISSING',
        websiteDomain: result.websiteDomain || target.websiteDomain,
        reason: `Stale or mismatched Job ID (expected ${activeJob?.jobId || 'none'}, received ${result.jobId || 'none'}). Ignored safely.`,
        urls: [...result.facebook, ...result.instagram, ...result.linkedin, ...result.twitterX],
        sourcePageUrl: result.socialSourceUrls.join(' | '),
        type: 'stale-job',
      })
    );
    return { ...state, unmatchedResults: nextUnmatched, discardedPlatformCount };
  }

  // Cancelled callback status
  if (result.status === 'Cancelled') {
    completedSet.add(result.jobId);
    const nextRecords = [...state.records];
    nextRecords[rowIdx] = {
      ...target,
      socialExtractionStatus:
        target.facebook || target.instagram || target.linkedin || target.twitterX
          ? 'Found'
          : 'Cancelled',
    };
    return {
      ...state,
      records: nextRecords,
      activeJobs: {
        ...state.activeJobs,
        [result.businessId]: { ...activeJob, status: 'cancelled', completedAt: new Date().toISOString() },
      },
      completedJobIds: Array.from(completedSet),
      discardedPlatformCount,
    };
  }

  // Domain mismatch check
  const expectedDomain = target.websiteDomain || extractDomainHost(target.websiteUrl);
  const returnedDomain = result.websiteDomain ? extractDomainHost(result.websiteDomain) : expectedDomain;
  if (expectedDomain && returnedDomain && !isSameSiteDomain(returnedDomain, expectedDomain)) {
    completedSet.add(result.jobId);
    nextUnmatched.push(
      makeUnmatchedEntry({
        businessId: result.businessId,
        jobId: result.jobId,
        websiteDomain: returnedDomain,
        reason: `Domain mismatch: business owns "${expectedDomain}" but result came from "${returnedDomain}".`,
        urls: [...result.facebook, ...result.instagram, ...result.linkedin, ...result.twitterX],
        sourcePageUrl: result.socialSourceUrls.join(' | '),
        type: 'domain-mismatch',
      })
    );
    const nextRecords = [...state.records];
    nextRecords[rowIdx] = {
      ...target,
      socialsAttempted: true,
      conflictFlag: true,
      conflictReason: `Domain mismatch (${returnedDomain} ≠ ${expectedDomain})`,
      socialExtractionStatus: 'Conflict',
    };
    return {
      ...state,
      records: nextRecords,
      activeJobs: {
        ...state.activeJobs,
        [result.businessId]: { ...activeJob, status: 'failed', error: 'Domain mismatch', completedAt: new Date().toISOString() },
      },
      completedJobIds: Array.from(completedSet),
      unmatchedResults: nextUnmatched,
      discardedPlatformCount,
    };
  }

  // Failed scan: preserve all existing verified data!
  if (result.status === 'Failed') {
    completedSet.add(result.jobId);
    const hasExisting = Boolean(target.facebook || target.instagram || target.linkedin || target.twitterX);
    const nextRecords = [...state.records];
    nextRecords[rowIdx] = {
      ...target,
      socialsAttempted: true,
      socialExtractionStatus: hasExisting ? 'Found' : 'Failed',
    };
    return {
      ...state,
      records: nextRecords,
      activeJobs: {
        ...state.activeJobs,
        [result.businessId]: {
          ...activeJob,
          status: 'failed',
          error: result.error || 'Website scan failed',
          completedAt: new Date().toISOString(),
        },
      },
      completedJobIds: Array.from(completedSet),
      discardedPlatformCount,
    };
  }

  // Validate every incoming URL strictly against the 4 allowed platforms & domain sources
  const rawByCol: Record<SocialColumnKey, string[]> = {
    facebook: result.facebook || [],
    instagram: result.instagram || [],
    linkedin: result.linkedin || [],
    twitterX: result.twitterX || [],
  };

  const acceptedByCol: Record<SocialColumnKey, string[]> = {
    facebook: [],
    instagram: [],
    linkedin: [],
    twitterX: [],
  };

  const sourceCheckMap = new Map<string, string>();
  for (const ps of result.profileSources || []) {
    sourceCheckMap.set(normalizeSocialUrlForDedupe(ps.url), ps.sourcePageUrl);
  }

  const ownershipIndex = buildSocialOwnershipIndex(state.records, target.businessId);
  const conflictedUrls: Array<{ url: string; owners: string[] }> = [];
  let rowConflict = target.conflictFlag;
  const conflictNotes: string[] = target.conflictReason ? [target.conflictReason] : [];

  const cols: SocialColumnKey[] = ['facebook', 'instagram', 'linkedin', 'twitterX'];
  for (const expectedCol of cols) {
    for (const rawUrl of rawByCol[expectedCol]) {
      const validated = validateFourPlatformUrl(rawUrl);
      if (!validated || validated.column !== expectedCol) {
        discardedPlatformCount += 1;
        continue;
      }
      // Check source page domain if provided per-profile
      const srcPage = sourceCheckMap.get(validated.dedupeKey) || '';
      if (srcPage && expectedDomain) {
        const srcHost = extractDomainHost(srcPage);
        if (srcHost && !isSameSiteDomain(srcHost, expectedDomain)) {
          nextUnmatched.push(
            makeUnmatchedEntry({
              businessId: result.businessId,
              jobId: result.jobId,
              websiteDomain: expectedDomain,
              reason: `Off-domain source page "${srcHost}" rejected for "${expectedDomain}".`,
              urls: [validated.profileUrl],
              sourcePageUrl: srcPage,
              type: 'domain-mismatch',
            })
          );
          continue;
        }
      }

      // Cross-business duplicate social URL conflict check
      const otherOwners = ownershipIndex.get(validated.dedupeKey) || [];
      if (otherOwners.length > 0) {
        rowConflict = true;
        conflictedUrls.push({ url: validated.profileUrl, owners: otherOwners });
        conflictNotes.push(`${validated.platform} URL also linked by ${otherOwners.join(', ')}`);
        nextUnmatched.push(
          makeUnmatchedEntry({
            businessId: result.businessId,
            jobId: result.jobId,
            websiteDomain: expectedDomain,
            reason: `Cross-business conflict: ${validated.platform} profile is already linked to ${otherOwners.join(', ')}. Flagged for manual review.`,
            conflictingBusinessIds: [target.businessId, ...otherOwners],
            urls: [validated.profileUrl],
            sourcePageUrl: srcPage || result.socialSourceUrls.join(' | '),
            type: 'cross-business-conflict',
          })
        );
        // DO NOT silently attach disputed URL to a second business
        continue;
      }

      acceptedByCol[expectedCol].push(validated.profileUrl);
    }
  }

  // Merge without ever overwriting existing verified values with blanks!
  const mergedFb = joinCellUrls([...splitCellUrls(target.facebook), ...acceptedByCol.facebook]);
  const mergedIg = joinCellUrls([...splitCellUrls(target.instagram), ...acceptedByCol.instagram]);
  const mergedLi = joinCellUrls([...splitCellUrls(target.linkedin), ...acceptedByCol.linkedin]);
  const mergedTw = joinCellUrls([...splitCellUrls(target.twitterX), ...acceptedByCol.twitterX]);
  const mergedSources = joinCellUrls([
    ...splitCellUrls(target.socialSourceUrl),
    ...(acceptedByCol.facebook.length ||
    acceptedByCol.instagram.length ||
    acceptedByCol.linkedin.length ||
    acceptedByCol.twitterX.length
      ? result.socialSourceUrls
      : []),
  ]);

  const hasAnyValid = Boolean(mergedFb || mergedIg || mergedLi || mergedTw);
  let nextStatus: SocialExtractionStatus = 'Not Found';
  if (conflictedUrls.length > 0) {
    nextStatus = 'Conflict';
  } else if (hasAnyValid) {
    nextStatus = 'Found';
  }

  const nextRecords = [...state.records];
  nextRecords[rowIdx] = {
    ...target,
    facebook: mergedFb,
    instagram: mergedIg,
    linkedin: mergedLi,
    twitterX: mergedTw,
    socialSourceUrl: mergedSources,
    conflictFlag: rowConflict,
    conflictReason: Array.from(new Set(conflictNotes)).join('; '),
    socialExtractionStatus: nextStatus,
    socialsAttempted: true,
  };

  // Mark conflicting existing rows for manual review as well (without erasing their data)
  if (conflictedUrls.length > 0) {
    const affectedOwnerIds = new Set(conflictedUrls.flatMap((c) => c.owners));
    for (let i = 0; i < nextRecords.length; i++) {
      if (affectedOwnerIds.has(nextRecords[i].businessId)) {
        const prev = nextRecords[i];
        const note = `Shared social URL conflict with ${target.businessId}`;
        const combinedNote = prev.conflictReason ? `${prev.conflictReason}; ${note}` : note;
        nextRecords[i] = {
          ...prev,
          conflictFlag: true,
          conflictReason: Array.from(new Set(combinedNote.split('; ').filter(Boolean))).join('; '),
        };
      }
    }
  }

  completedSet.add(result.jobId);
  return {
    ...state,
    records: nextRecords,
    activeJobs: {
      ...state.activeJobs,
      [result.businessId]: {
        ...activeJob,
        status: 'completed',
        completedAt: new Date().toISOString(),
      },
    },
    completedJobIds: Array.from(completedSet),
    unmatchedResults: nextUnmatched,
    ignoredDuplicatesCount,
    discardedPlatformCount,
  };
}

/**
 * Validates the entire master table before display or export.
 */
export function validateMasterDataset(
  records: GmapsBusinessRecord[],
  activeJobs: Record<string, SocialScanJob>,
  unmatchedResults: UnmatchedSocialEntry[]
): IntegrityValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const idSeen = new Set<string>();
  let duplicateBusinessIds = 0;
  let invalidPlatformCells = 0;
  let conflictRows = 0;
  const crossRowSocialOwners = new Map<string, string[]>();

  const colDefs: Array<{ col: SocialColumnKey; expected: AllowedSocialPlatform; label: string }> = [
    { col: 'facebook', expected: 'Facebook', label: 'Facebook' },
    { col: 'instagram', expected: 'Instagram', label: 'Instagram' },
    { col: 'linkedin', expected: 'LinkedIn', label: 'LinkedIn' },
    { col: 'twitterX', expected: 'X (Twitter)', label: 'Twitter/X' },
  ];

  for (const r of records) {
    if (!r.businessId) {
      errors.push(`Row "${r.businessName || 'Unnamed'}" is missing a persistent Business ID.`);
    } else if (idSeen.has(r.businessId)) {
      duplicateBusinessIds += 1;
      errors.push(`Duplicate Business ID detected: ${r.businessId}`);
    } else {
      idSeen.add(r.businessId);
    }

    if (r.conflictFlag) conflictRows += 1;

    if (r.activeJobId && activeJobs[r.businessId] && activeJobs[r.businessId].jobId !== r.activeJobId) {
      warnings.push(`Business ${r.businessId} has a newer active job (${activeJobs[r.businessId].jobId}).`);
    }

    for (const def of colDefs) {
      const urls = splitCellUrls(r[def.col]);
      for (const u of urls) {
        const validated = validateFourPlatformUrl(u);
        if (!validated || validated.platform !== def.expected) {
          invalidPlatformCells += 1;
          errors.push(`Business ${r.businessId} has invalid/misplaced URL in ${def.label} column: ${u}`);
          continue;
        }
        const owners = crossRowSocialOwners.get(validated.dedupeKey) || [];
        if (!owners.includes(r.businessId)) owners.push(r.businessId);
        crossRowSocialOwners.set(validated.dedupeKey, owners);
      }
    }
  }

  let duplicateSocialCrossRow = 0;
  for (const [key, owners] of crossRowSocialOwners.entries()) {
    if (owners.length > 1) {
      duplicateSocialCrossRow += 1;
      warnings.push(`Social profile ${key} appears on multiple rows (${owners.join(', ')}) — review recommended.`);
    }
  }

  if (unmatchedResults.length > 0) {
    warnings.push(`${unmatchedResults.length} unmatched or conflicted social item(s) held in review queue.`);
  }

  return {
    valid: errors.length === 0,
    checkedAt: new Date().toISOString(),
    uniqueBusinessIds: duplicateBusinessIds === 0,
    errors,
    warnings,
    stats: {
      totalRows: records.length,
      conflictRows,
      unmatchedEntries: unmatchedResults.length,
      invalidPlatformCells,
      duplicateBusinessIds,
      duplicateSocialCrossRow,
    },
  };
}

/**
 * Direct integration runner using Social Profile Link Organizer's `runSocialWebsiteScan`
 * (NO duplicate scraping engine!). Processes separate per-business jobs concurrently and
 * invokes `onJobResult` asynchronously as each job completes (even out-of-order).
 */
export async function executeSocialJobViaOrganizer(
  job: SocialScanJob,
  options: {
    proxyBaseUrl?: string;
    isCancelled?: () => boolean;
  }
): Promise<SocialScanCallbackResult> {
  const { proxyBaseUrl, isCancelled } = options;

  if (isCancelled?.()) {
    return {
      jobId: job.jobId,
      businessId: job.businessId,
      websiteDomain: job.websiteDomain,
      status: 'Cancelled',
      facebook: [],
      instagram: [],
      linkedin: [],
      twitterX: [],
      socialSourceUrls: [],
    };
  }

  // Primary: Reuse the existing Social Profile Link Organizer scanner directly
  // Disable off-domain web fallback so competitor/guessed links are NEVER attached!
  try {
    const session = await runSocialWebsiteScan({
      startUrl: job.websiteUrl,
      maxPages: 5,
      maxDepth: 1,
      concurrency: 2,
      autoRemoveDuplicates: true,
      resolveRedirects: true,
      respectRobots: true,
      discoverFallback: async () => null,
      getControlState: () => (isCancelled?.() ? 'stopped' : 'scanning'),
    });

    if (isCancelled?.() || session.status === 'stopped') {
      return {
        jobId: job.jobId,
        businessId: job.businessId,
        websiteDomain: job.websiteDomain,
        status: 'Cancelled',
        facebook: [],
        instagram: [],
        linkedin: [],
        twitterX: [],
        socialSourceUrls: [],
      };
    }

    const filtered = filterProfilesToFourPlatformsAndDomain(session.profiles, job.websiteDomain);
    const hasFound = Boolean(
      filtered.facebook.length ||
        filtered.instagram.length ||
        filtered.linkedin.length ||
        filtered.twitterX.length
    );

    if (hasFound) {
      return {
        jobId: job.jobId,
        businessId: job.businessId,
        websiteDomain: job.websiteDomain,
        status: 'Found',
        facebook: filtered.facebook,
        instagram: filtered.instagram,
        linkedin: filtered.linkedin,
        twitterX: filtered.twitterX,
        socialSourceUrls: filtered.socialSourceUrls,
        profileSources: filtered.profileSources,
        discardedUnsupportedCount: filtered.discardedUnsupportedCount,
      };
    }

    // Check whether the website was completely inaccessible vs scanned with 0 social links
    const allLogsErrored =
      session.scanLogs.length > 0 &&
      session.scanLogs.every((l) => /^(Error:|Blocked \/ HTTP|Inaccessible)/i.test(l.status));

    if (!allLogsErrored) {
      return {
        jobId: job.jobId,
        businessId: job.businessId,
        websiteDomain: job.websiteDomain,
        status: 'Not Found',
        facebook: [],
        instagram: [],
        linkedin: [],
        twitterX: [],
        socialSourceUrls: [],
        discardedUnsupportedCount: filtered.discardedUnsupportedCount,
      };
    }
  } catch {
    // Fallback below if browser proxy call failed
  }

  // Secondary fallback: Job-tagged backend endpoint (strictly 4 platforms, same-domain verified)
  if (isCancelled?.()) {
    return {
      jobId: job.jobId,
      businessId: job.businessId,
      websiteDomain: job.websiteDomain,
      status: 'Cancelled',
      facebook: [],
      instagram: [],
      linkedin: [],
      twitterX: [],
      socialSourceUrls: [],
    };
  }

  try {
    const base = String(proxyBaseUrl || '').trim().replace(/\/+$/, '');
    const endpoint = base ? `${base}/api/gmaps/scrape-socials` : '/api/gmaps/scrape-socials';
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jobs: [
          {
            businessId: job.businessId,
            jobId: job.jobId,
            websiteUrl: job.websiteUrl,
            websiteDomain: job.websiteDomain,
          },
        ],
      }),
    });
    if (!resp.ok) {
      return {
        jobId: job.jobId,
        businessId: job.businessId,
        websiteDomain: job.websiteDomain,
        status: 'Failed',
        facebook: [],
        instagram: [],
        linkedin: [],
        twitterX: [],
        socialSourceUrls: [],
        error: `HTTP ${resp.status}`,
      };
    }
    const data = (await resp.json()) as {
      ok?: boolean;
      jobResults?: Array<{
        businessId?: string;
        jobId?: string;
        websiteDomain?: string;
        facebookUrls?: string[];
        instagramUrls?: string[];
        linkedinUrls?: string[];
        twitterXUrls?: string[];
        socialSourceUrl?: string;
        status?: 'Found' | 'Not Found' | 'Failed';
      }>;
    };
    const hit = (data.jobResults || []).find((r) => r.businessId === job.businessId && r.jobId === job.jobId);
    if (!hit) {
      return {
        jobId: job.jobId,
        businessId: job.businessId,
        websiteDomain: job.websiteDomain,
        status: 'Failed',
        facebook: [],
        instagram: [],
        linkedin: [],
        twitterX: [],
        socialSourceUrls: [],
        error: 'Job ID mismatch in server response',
      };
    }
    return {
      jobId: hit.jobId || job.jobId,
      businessId: hit.businessId || job.businessId,
      websiteDomain: hit.websiteDomain || job.websiteDomain,
      status: hit.status || 'Not Found',
      facebook: hit.facebookUrls || [],
      instagram: hit.instagramUrls || [],
      linkedin: hit.linkedinUrls || [],
      twitterX: hit.twitterXUrls || [],
      socialSourceUrls: splitCellUrls(hit.socialSourceUrl || ''),
    };
  } catch (err) {
    return {
      jobId: job.jobId,
      businessId: job.businessId,
      websiteDomain: job.websiteDomain,
      status: 'Failed',
      facebook: [],
      instagram: [],
      linkedin: [],
      twitterX: [],
      socialSourceUrls: [],
      error: err instanceof Error ? err.message : 'Scan failed',
    };
  }
}

export async function runSocialJobsQueue(
  jobs: SocialScanJob[],
  options: {
    concurrency?: number;
    proxyBaseUrl?: string;
    isCancelled?: () => boolean;
    executor?: (job: SocialScanJob) => Promise<SocialScanCallbackResult>;
    onJobStart?: (job: SocialScanJob) => void;
    onJobResult?: (result: SocialScanCallbackResult, completedCount: number, totalCount: number) => void;
  }
): Promise<void> {
  const concurrency = Math.max(1, Math.min(5, options.concurrency ?? 3));
  let cursor = 0;
  let completed = 0;
  const total = jobs.length;

  const exec =
    options.executor ||
    ((job: SocialScanJob) =>
      executeSocialJobViaOrganizer(job, {
        proxyBaseUrl: options.proxyBaseUrl,
        isCancelled: options.isCancelled,
      }));

  await Promise.all(
    Array.from({ length: Math.min(concurrency, total) }, async () => {
      while (true) {
        if (options.isCancelled?.()) break;
        const idx = cursor++;
        if (idx >= total) break;
        const job = jobs[idx];
        options.onJobStart?.({ ...job, status: 'scanning', startedAt: new Date().toISOString() });
        let result: SocialScanCallbackResult;
        try {
          result = await exec(job);
        } catch (err) {
          result = {
            jobId: job.jobId,
            businessId: job.businessId,
            websiteDomain: job.websiteDomain,
            status: 'Failed',
            facebook: [],
            instagram: [],
            linkedin: [],
            twitterX: [],
            socialSourceUrls: [],
            error: err instanceof Error ? err.message : 'Unexpected job error',
          };
        }
        completed += 1;
        options.onJobResult?.(result, completed, total);
      }
    })
  );
}
