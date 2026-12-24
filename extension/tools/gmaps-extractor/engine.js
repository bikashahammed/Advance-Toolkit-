/**
 * Advance Toolkit — Google Maps Business Data Extractor Engine (MV3 Extension)
 * Reuses ../social-scanner.js directly (NO duplicate social extraction engine).
 * STRICT PLATFORM LIMIT: Facebook, Instagram, LinkedIn, Twitter/X ONLY.
 * Exact 23-column master schema with persistent Business ID + Job ID matching.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { buildCsvString, exportToXlsxFile } from '../xlsx-exporter.js';
import {
  detectSocialPlatformAndType,
  extractLinksAndSocialsFromHtml,
  isSameSiteDomain,
  normalizeSocialUrlForDedupe,
  validateTargetWebsiteUrl,
} from '../social-scanner.js';

export const ALLOWED_FOUR_PLATFORMS = ['Facebook', 'Instagram', 'LinkedIn', 'X (Twitter)'];
const ALLOWED_SET = new Set(ALLOWED_FOUR_PLATFORMS);

export const GMAPS_PRESETS = [
  'Locksmith in New York City, USA',
  'Plumbers in Los Angeles, USA',
  'Roofing Contractors in Houston, Texas, USA',
  'Real Estate Agents in Miami, Florida, USA',
];

export const GMAPS_TARGET_LIMITS = [
  { value: 125, label: '125+' },
  { value: 250, label: '250' },
  { value: 500, label: '500' },
  { value: 1000, label: '1,000' },
  { value: 1500, label: '1,500' },
  { value: 2000, label: '2,000' },
  { value: 2500, label: '2,500' },
  { value: 3000, label: '3,000' },
];

export const GMAPS_EXPORT_HEADERS = [
  'Business ID',
  'Business Name',
  'Phone Number',
  'Website',
  'Address',
  'City',
  'State',
  'ZIP Code',
  'Country',
  'Business Category',
  'Google Maps URL',
  'Business Rating',
  'Review Count',
  'Facebook',
  'Instagram',
  'LinkedIn',
  'Twitter/X',
  'Phone Source URL',
  'Website Source URL',
  'Social Source URL',
  'Phone Verification Status',
  'Website Verification Status',
  'Social Extraction Status',
];

export const GMAPS_HYPERLINK_COLS = [3, 10, 13, 14, 15, 16, 17, 18, 19];

const GMAPS_FIELD_MASK = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.addressComponents',
  'places.nationalPhoneNumber',
  'places.internationalPhoneNumber',
  'places.websiteUri',
  'places.googleMapsUri',
  'places.googleMapsLinks.placeUri',
  'places.primaryTypeDisplayName',
  'places.primaryType',
  'places.rating',
  'places.userRatingCount',
  'places.location',
  'nextPageToken',
].join(',');

let businessSeq = 0;
let jobSeq = 0;

export function allocateBusinessId() {
  businessSeq += 1;
  return `BUS-${String(businessSeq).padStart(6, '0')}`;
}

export function createScanJobId(businessId) {
  jobSeq += 1;
  return `JOB-${businessId}-${Date.now()}-${jobSeq}`;
}

export function syncIdCounter(records) {
  for (const r of records || []) {
    const m = /^BUS-(\d+)$/.exec(String(r.businessId || ''));
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > businessSeq) businessSeq = n;
    }
  }
}

export function getGridDim(target) {
  if (target <= 125) return 2;
  if (target <= 250) return 3;
  if (target <= 500) return 4;
  if (target <= 1000) return 5;
  if (target <= 1500) return 6;
  if (target <= 2000) return 7;
  return 8;
}

export function splitGrid(b, dim) {
  const n = Math.max(1, Math.min(8, dim));
  const dLat = (b.north - b.south) / n;
  const dLon = (b.east - b.west) / n;
  const cells = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      cells.push({
        south: b.south + r * dLat,
        north: b.south + (r + 1) * dLat,
        west: b.west + c * dLon,
        east: b.west + (c + 1) * dLon,
      });
    }
  }
  return cells;
}

function normStr(v) {
  return String(v || '').trim().replace(/\s+/g, ' ');
}

function normKey(v) {
  return normStr(v).toLowerCase().replace(/[^a-z0-9]/g, '');
}

function extractDomain(raw) {
  try {
    const s = String(raw || '').trim();
    if (!s) return '';
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.hostname.toLowerCase().replace(/^www\./, '') : '';
  } catch {
    return '';
  }
}

function cleanHttp(v) {
  const raw = String(v || '').trim();
  if (!raw) return '';
  const cand = /^https?:\/\//i.test(raw) ? raw : /^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(raw) ? `https://${raw}` : '';
  if (!cand) return '';
  try {
    const u = new URL(cand);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : '';
  } catch {
    return '';
  }
}

function mapPlatformToCol(platform) {
  const k = String(platform || '').trim().toLowerCase();
  if (k === 'facebook') return 'facebook';
  if (k === 'instagram') return 'instagram';
  if (k === 'linkedin') return 'linkedin';
  if (k === 'x (twitter)' || k === 'twitter/x' || k === 'twitter' || k === 'x') return 'twitterX';
  return null;
}

export function validateFourPlatformUrlExt(rawUrl) {
  const info = detectSocialPlatformAndType(String(rawUrl || '').trim());
  if (!info || !ALLOWED_SET.has(info.platform)) return null;
  const col = mapPlatformToCol(info.platform);
  if (!col) return null;
  return { platform: info.platform, col, profileUrl: info.profileUrl, dedupeKey: info.dedupeKey };
}

function joinUrls(list) {
  const seen = new Set();
  const out = [];
  for (const raw of list || []) {
    const s = String(raw || '').trim();
    if (!s) continue;
    const key = normalizeSocialUrlForDedupe(s) || s.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out.join(' | ');
}

function splitUrls(cell) {
  return String(cell || '').split(/\s*\|\s*/).map((s) => s.trim()).filter(Boolean);
}

function buildMapsUrl(name, address, lat, lon) {
  if (typeof lat === 'number' && typeof lon === 'number' && Number.isFinite(lat) && Number.isFinite(lon)) {
    return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lon.toFixed(6)}`;
  }
  const q = [name, address].filter(Boolean).join(', ').trim();
  return q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : '';
}

function humanize(s) {
  return String(s || '').replace(/_/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()).trim();
}

function parseQuery(raw) {
  const clean = normStr(raw);
  const m = clean.match(/^(.+?)\s+(?:in|near|around|at)\s+(.+)$/i);
  if (m) return { category: m[1].trim(), location: m[2].trim(), full: clean };
  const parts = clean.split(',').map((s) => s.trim()).filter(Boolean);
  if (parts.length >= 2) return { category: parts[0], location: parts.slice(1).join(', '), full: clean };
  return { category: clean, location: '', full: clean };
}

function osmRules(keyword) {
  const k = keyword.toLowerCase();
  if (/locksmith/.test(k)) return { filters: ['["craft"="locksmith"]', '["shop"="locksmith"]', '["name"~"locksmith|key",i]'], terms: ['locksmith', 'key shop'], label: 'Locksmith' };
  if (/plumb/.test(k)) return { filters: ['["craft"="plumber"]', '["shop"="plumbing"]', '["name"~"plumb|drain",i]'], terms: ['plumber', 'plumbing'], label: 'Plumber' };
  if (/roof/.test(k)) return { filters: ['["craft"="roofer"]', '["name"~"roofing|roofer",i]'], terms: ['roofer', 'roofing contractor'], label: 'Roofing Contractor' };
  if (/real\s*estate|realtor/.test(k)) return { filters: ['["office"="estate_agent"]', '["name"~"real estate|realty|realtor",i]'], terms: ['real estate', 'realtor'], label: 'Real Estate Agency' };
  if (/dentist|dental/.test(k)) return { filters: ['["amenity"="dentist"]'], terms: ['dentist', 'dental clinic'], label: 'Dentist' };
  if (/electric/.test(k)) return { filters: ['["craft"="electrician"]'], terms: ['electrician'], label: 'Electrician' };
  if (/restaurant|pizza/.test(k)) return { filters: ['["amenity"="restaurant"]'], terms: ['restaurant'], label: 'Restaurant' };
  const safe = keyword.replace(/[^a-zA-Z0-9\s&-]/g, ' ').trim().slice(0, 36) || keyword;
  const rx = safe.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '.*');
  return { filters: [`["name"~"${rx}",i]`], terms: [safe], label: keyword || 'Business' };
}

function buildOsmRec(osmId, tags, lat, lon, fallbackCat, source) {
  const name = normStr(tags.name || tags['name:en'] || tags.brand || '');
  if (!name || name.length < 2) return null;
  const phone = normStr(tags.phone || tags['contact:phone'] || tags['phone:mobile'] || '');
  const website = cleanHttp(tags.website || tags['contact:website'] || tags.url || '');
  const city = normStr(tags['addr:city'] || tags['addr:town'] || tags['addr:village'] || '');
  const state = normStr(tags['addr:state'] || '');
  const zipCode = normStr(tags['addr:postcode'] || '');
  const country = normStr(tags['addr:country'] || '');
  const street = [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(' ').trim();
  const address = [street, city, [state, zipCode].filter(Boolean).join(' '), country].filter(Boolean).join(', ') || normStr(tags['addr:full'] || '');
  const googleMapsUrl = buildMapsUrl(name, address, lat, lon);
  const osmSrc = osmId && /^(n|w|r|node|way|relation)\/\d+$/i.test(osmId)
    ? `https://www.openstreetmap.org/${osmId.startsWith('w') ? 'way' : osmId.startsWith('r') ? 'relation' : 'node'}/${osmId.split('/')[1]}`
    : googleMapsUrl;

  const fbV = validateFourPlatformUrlExt(tags['contact:facebook'] || tags.facebook || '');
  const igV = validateFourPlatformUrlExt(tags['contact:instagram'] || tags.instagram || '');
  const liV = validateFourPlatformUrlExt(tags['contact:linkedin'] || tags.linkedin || '');
  const twV = validateFourPlatformUrlExt(tags['contact:twitter'] || tags.twitter || '');
  const fb = fbV && fbV.col === 'facebook' ? fbV.profileUrl : '';
  const ig = igV && igV.col === 'instagram' ? igV.profileUrl : '';
  const li = liV && liV.col === 'linkedin' ? liV.profileUrl : '';
  const tw = twV && twV.col === 'twitterX' ? twV.profileUrl : '';
  const hasSocial = Boolean(fb || ig || li || tw);

  return {
    businessId: '',
    businessName: name,
    phoneNumber: phone,
    websiteUrl: website,
    address,
    city,
    state,
    zipCode,
    country,
    category: humanize(tags.craft || tags.shop || tags.office || tags.amenity || '') || fallbackCat,
    googleMapsUrl,
    rating: '',
    reviewCount: '',
    facebook: fb,
    instagram: ig,
    linkedin: li,
    twitterX: tw,
    phoneSourceUrl: phone ? osmSrc : '',
    websiteSourceUrl: website ? osmSrc : '',
    socialSourceUrl: hasSocial ? osmSrc : '',
    phoneVerificationStatus: phone ? 'Unverified' : 'Missing',
    websiteVerificationStatus: website ? 'Unverified' : 'Missing',
    socialExtractionStatus: hasSocial ? 'Found' : website ? 'Pending' : 'No Website',
    websiteDomain: extractDomain(website),
    activeJobId: '',
    conflictFlag: false,
    conflictReason: '',
    source,
    lat,
    lon,
    osmId,
    wikidata: normStr(tags.wikidata || ''),
  };
}

function extractPlacesAddrParts(p) {
  const comps = Array.isArray(p.addressComponents) ? p.addressComponents : [];
  let city = '';
  let state = '';
  let zipCode = '';
  let country = '';
  for (const c of comps) {
    const types = Array.isArray(c.types) ? c.types : [];
    const l = normStr(c.longText || c.shortText || '');
    const s = normStr(c.shortText || c.longText || '');
    if (!city && (types.includes('locality') || types.includes('sublocality') || types.includes('postal_town'))) city = l;
    else if (!state && types.includes('administrative_area_level_1')) state = s || l;
    else if (!zipCode && types.includes('postal_code')) zipCode = l;
    else if (!country && types.includes('country')) country = l;
  }
  return { city, state, zipCode, country };
}

function buildPlaceRec(p) {
  const name = normStr(p.displayName?.text || '');
  if (!name) return null;
  const phone = normStr(p.nationalPhoneNumber || p.internationalPhoneNumber || '');
  const website = cleanHttp(p.websiteUri || '');
  const address = normStr(p.formattedAddress || '');
  const parts = extractPlacesAddrParts(p);
  const lat = typeof p.location?.latitude === 'number' ? p.location.latitude : undefined;
  const lon = typeof p.location?.longitude === 'number' ? p.location.longitude : undefined;
  const googleMapsUrl = cleanHttp(p.googleMapsLinks?.placeUri || p.googleMapsUri || '') || buildMapsUrl(name, address, lat, lon);
  const rating = typeof p.rating === 'number' && Number.isFinite(p.rating) ? String(p.rating.toFixed(1)) : '';
  const reviewCount = typeof p.userRatingCount === 'number' && Number.isFinite(p.userRatingCount) ? String(Math.round(p.userRatingCount)) : '';

  return {
    businessId: '',
    businessName: name,
    phoneNumber: phone,
    websiteUrl: website,
    address,
    city: parts.city,
    state: parts.state,
    zipCode: parts.zipCode,
    country: parts.country,
    category: normStr(p.primaryTypeDisplayName?.text || '') || humanize(p.primaryType || ''),
    googleMapsUrl,
    rating,
    reviewCount,
    facebook: '',
    instagram: '',
    linkedin: '',
    twitterX: '',
    phoneSourceUrl: phone ? googleMapsUrl : '',
    websiteSourceUrl: website ? googleMapsUrl : '',
    socialSourceUrl: '',
    phoneVerificationStatus: phone ? 'Verified' : 'Missing',
    websiteVerificationStatus: website ? 'Verified' : 'Missing',
    socialExtractionStatus: website ? 'Pending' : 'No Website',
    websiteDomain: extractDomain(website),
    activeJobId: '',
    conflictFlag: false,
    conflictReason: '',
    source: 'Google Places',
    lat,
    lon,
    osmId: `gp:${p.id || name}`,
  };
}

function dedupeKeys(r) {
  const keys = [];
  if (r.osmId) keys.push(`id:${r.osmId}`);
  const nk = normKey(r.businessName);
  if (nk && r.phoneNumber) {
    const digits = r.phoneNumber.replace(/\D/g, '').slice(-10);
    if (digits.length >= 7) keys.push(`np:${nk}|${digits}`);
  }
  if (nk && r.address) keys.push(`na:${nk}|${normKey(r.address).slice(0, 32)}`);
  if (nk && r.websiteDomain) keys.push(`nw:${nk}|${r.websiteDomain}`);
  if (!keys.length && nk) keys.push(`nc:${nk}|${r.lat?.toFixed(3) || ''}|${r.lon?.toFixed(3) || ''}`);
  return keys;
}

function mergeRecordsExt(base, inc) {
  const out = { ...base };
  const fill = (k) => {
    if (!out[k] && inc[k]) out[k] = inc[k];
  };
  [
    'phoneNumber', 'websiteUrl', 'address', 'city', 'state', 'zipCode', 'country',
    'category', 'googleMapsUrl', 'rating', 'reviewCount', 'phoneSourceUrl',
    'websiteSourceUrl', 'socialSourceUrl', 'websiteDomain', 'wikidata',
  ].forEach(fill);
  if (out.phoneNumber && (inc.phoneVerificationStatus === 'Verified' || out.phoneVerificationStatus === 'Missing')) {
    out.phoneVerificationStatus = inc.phoneVerificationStatus === 'Verified' ? 'Verified' : out.phoneVerificationStatus;
  }
  if (out.websiteUrl && (inc.websiteVerificationStatus === 'Verified' || out.websiteVerificationStatus === 'Missing')) {
    out.websiteVerificationStatus = inc.websiteVerificationStatus === 'Verified' ? 'Verified' : out.websiteVerificationStatus;
  }
  for (const col of ['facebook', 'instagram', 'linkedin', 'twitterX']) {
    const merged = joinUrls([...splitUrls(out[col]), ...splitUrls(inc[col])]);
    if (merged) out[col] = merged;
  }
  const hasSoc = Boolean(out.facebook || out.instagram || out.linkedin || out.twitterX);
  if (hasSoc) out.socialExtractionStatus = out.conflictFlag ? 'Conflict' : 'Found';
  else if (out.websiteUrl && out.socialExtractionStatus === 'No Website') out.socialExtractionStatus = 'Pending';
  return out;
}

export function dedupeGmapsRecordsExt(records) {
  const out = [];
  const keyToIdx = new Map();
  let removed = 0;
  for (const r of records || []) {
    if (!r) continue;
    const ks = dedupeKeys(r);
    let existingIdx = -1;
    for (const k of ks) {
      if (keyToIdx.has(k)) {
        existingIdx = keyToIdx.get(k);
        break;
      }
    }
    if (existingIdx >= 0) {
      const merged = mergeRecordsExt(out[existingIdx], r);
      out[existingIdx] = merged;
      for (const k of dedupeKeys(merged)) keyToIdx.set(k, existingIdx);
      removed += 1;
    } else {
      const idx = out.length;
      out.push({ ...r });
      for (const k of ks) keyToIdx.set(k, idx);
    }
  }
  return { records: out, removed };
}

async function resolveBounds(location) {
  if (!location) return null;
  try {
    const r = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(location)}&osm_tag=place&limit=4`);
    if (r.ok) {
      const d = await r.json();
      for (const f of d.features || []) {
        const ext = Array.isArray(f.properties?.extent) ? f.properties.extent.map(Number) : [];
        if (ext.length === 4 && ext.every(Number.isFinite)) {
          return {
            south: Math.min(ext[1], ext[3]),
            north: Math.max(ext[1], ext[3]),
            west: Math.min(ext[0], ext[2]),
            east: Math.max(ext[0], ext[2]),
          };
        }
      }
    }
  } catch { /* fallback */ }
  return null;
}

async function fetchOverpass(query) {
  const mirrors = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
  ];
  try {
    return await Promise.any(
      mirrors.map(async (ep) => {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 11000);
        try {
          const r = await fetch(ep, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
            body: `data=${encodeURIComponent(query)}`,
            signal: ctrl.signal,
          });
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          const d = await r.json();
          if (!Array.isArray(d.elements)) throw new Error('Bad JSON');
          return d.elements;
        } finally {
          clearTimeout(t);
        }
      })
    );
  } catch {
    return [];
  }
}

/**
 * Pure deterministic row-level social result reducer (Business ID + Job ID strict match)
 */
export function applySocialResultToMaster(state, result) {
  const completed = new Set(state.completedJobIds || []);
  const unmatched = [...(state.unmatchedResults || [])];
  let ignoredDupes = state.ignoredDuplicatesCount || 0;
  let discardedPlatforms = (state.discardedPlatformCount || 0) + (result.discardedUnsupportedCount || 0);

  const idx = state.records.findIndex((r) => r.businessId === result.businessId);
  if (idx < 0) {
    unmatched.push({ businessId: result.businessId, jobId: result.jobId, reason: 'Unknown Business ID', urls: [] });
    return { ...state, unmatchedResults: unmatched, discardedPlatformCount: discardedPlatforms };
  }

  const target = state.records[idx];
  const activeJob = state.activeJobs[result.businessId];

  if (result.jobId && completed.has(result.jobId)) {
    return { ...state, ignoredDuplicatesCount: ignoredDupes + 1, discardedPlatformCount: discardedPlatforms };
  }
  if (!activeJob || activeJob.jobId !== result.jobId) {
    unmatched.push({ businessId: result.businessId, jobId: result.jobId, reason: 'Stale or mismatched Job ID', urls: [] });
    return { ...state, unmatchedResults: unmatched, discardedPlatformCount: discardedPlatforms };
  }
  if (activeJob.status === 'cancelled' || result.status === 'Cancelled') {
    completed.add(result.jobId);
    return { ...state, completedJobIds: Array.from(completed), discardedPlatformCount: discardedPlatforms };
  }

  if (result.status === 'Failed') {
    completed.add(result.jobId);
    const hasExisting = Boolean(target.facebook || target.instagram || target.linkedin || target.twitterX);
    const nextRecs = [...state.records];
    nextRecs[idx] = { ...target, socialExtractionStatus: hasExisting ? 'Found' : 'Failed' };
    return {
      ...state,
      records: nextRecs,
      activeJobs: { ...state.activeJobs, [result.businessId]: { ...activeJob, status: 'failed' } },
      completedJobIds: Array.from(completed),
      discardedPlatformCount: discardedPlatforms,
    };
  }

  // Ownership index across OTHER businesses for cross-business conflict detection
  const owners = new Map();
  for (const r of state.records) {
    if (r.businessId === target.businessId) continue;
    for (const c of ['facebook', 'instagram', 'linkedin', 'twitterX']) {
      for (const u of splitUrls(r[c])) {
        const k = normalizeSocialUrlForDedupe(u) || u.toLowerCase();
        const arr = owners.get(k) || [];
        if (!arr.includes(r.businessId)) arr.push(r.businessId);
        owners.set(k, arr);
      }
    }
  }

  const accepted = { facebook: [], instagram: [], linkedin: [], twitterX: [] };
  let rowConflict = target.conflictFlag;
  const conflictNotes = target.conflictReason ? [target.conflictReason] : [];

  for (const col of ['facebook', 'instagram', 'linkedin', 'twitterX']) {
    for (const raw of result[col] || []) {
      const v = validateFourPlatformUrlExt(raw);
      if (!v || v.col !== col) {
        discardedPlatforms += 1;
        continue;
      }
      const otherIds = owners.get(v.dedupeKey) || [];
      if (otherIds.length > 0) {
        rowConflict = true;
        conflictNotes.push(`${v.platform} URL also linked by ${otherIds.join(', ')}`);
        unmatched.push({ businessId: result.businessId, jobId: result.jobId, reason: `Cross-business conflict with ${otherIds.join(', ')}`, urls: [v.profileUrl] });
        continue;
      }
      accepted[col].push(v.profileUrl);
    }
  }

  const mergedFb = joinUrls([...splitUrls(target.facebook), ...accepted.facebook]);
  const mergedIg = joinUrls([...splitUrls(target.instagram), ...accepted.instagram]);
  const mergedLi = joinUrls([...splitUrls(target.linkedin), ...accepted.linkedin]);
  const mergedTw = joinUrls([...splitUrls(target.twitterX), ...accepted.twitterX]);
  const hasAdded = Boolean(accepted.facebook.length || accepted.instagram.length || accepted.linkedin.length || accepted.twitterX.length);
  const mergedSrc = hasAdded ? joinUrls([...splitUrls(target.socialSourceUrl), ...(result.socialSourceUrls || [])]) : target.socialSourceUrl;
  const hasAny = Boolean(mergedFb || mergedIg || mergedLi || mergedTw);

  const nextRecs = [...state.records];
  nextRecs[idx] = {
    ...target,
    facebook: mergedFb,
    instagram: mergedIg,
    linkedin: mergedLi,
    twitterX: mergedTw,
    socialSourceUrl: mergedSrc,
    conflictFlag: rowConflict,
    conflictReason: Array.from(new Set(conflictNotes)).join('; '),
    socialExtractionStatus: rowConflict ? 'Conflict' : hasAny ? 'Found' : 'Not Found',
  };

  completed.add(result.jobId);
  return {
    ...state,
    records: nextRecs,
    activeJobs: { ...state.activeJobs, [result.businessId]: { ...activeJob, status: 'completed' } },
    completedJobIds: Array.from(completed),
    unmatchedResults: unmatched,
    ignoredDuplicatesCount: ignoredDupes,
    discardedPlatformCount: discardedPlatforms,
  };
}

/**
 * Reuses Social Profile Link Organizer's extractLinksAndSocialsFromHtml + detectSocialPlatformAndType
 * strictly for the 4 allowed platforms on the business's own website domain.
 */
export async function scanSingleWebsiteForFourSocialsExt(job, isCancelled) {
  const valid = validateTargetWebsiteUrl(job.websiteUrl);
  if (!valid.valid || !valid.url) {
    return { jobId: job.jobId, businessId: job.businessId, websiteDomain: job.websiteDomain, status: 'Failed', facebook: [], instagram: [], linkedin: [], twitterX: [], socialSourceUrls: [] };
  }
  const buckets = { facebook: [], instagram: [], linkedin: [], twitterX: [] };
  const sources = new Set();
  const seen = new Set();
  let discarded = 0;

  const parsePage = (html, pageUrl) => {
    const ext = extractLinksAndSocialsFromHtml(html, pageUrl, job.websiteDomain);
    for (const c of ext.socialCandidates) {
      const v = validateFourPlatformUrlExt(c.rawUrl);
      if (!v) {
        discarded += 1;
        continue;
      }
      if (seen.has(v.dedupeKey)) continue;
      seen.add(v.dedupeKey);
      buckets[v.col].push(v.profileUrl);
      sources.add(pageUrl);
    }
    return ext;
  };

  try {
    if (isCancelled?.()) {
      return { jobId: job.jobId, businessId: job.businessId, websiteDomain: job.websiteDomain, status: 'Cancelled', facebook: [], instagram: [], linkedin: [], twitterX: [], socialSourceUrls: [] };
    }
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 7000);
    const resp = await fetch(valid.url, { signal: ctrl.signal });
    clearTimeout(t);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const finalHost = extractDomain(resp.url || valid.url);
    if (finalHost && job.websiteDomain && !isSameSiteDomain(finalHost, job.websiteDomain)) {
      return { jobId: job.jobId, businessId: job.businessId, websiteDomain: job.websiteDomain, status: 'Not Found', facebook: [], instagram: [], linkedin: [], twitterX: [], socialSourceUrls: [], discardedUnsupportedCount: discarded };
    }
    const html = (await resp.text()).slice(0, 600000);
    const parsed = parsePage(html, resp.url || valid.url);

    // Quick priority internal page scan (contact/about) if fewer than 2 platforms found
    const foundPlatforms = Object.values(buckets).filter((a) => a.length > 0).length;
    if (foundPlatforms < 2 && parsed.priorityInternalLinks?.length && !isCancelled?.()) {
      for (const nextUrl of parsed.priorityInternalLinks.slice(0, 2)) {
        try {
          const nextHost = extractDomain(nextUrl);
          if (!isSameSiteDomain(nextHost, job.websiteDomain)) continue;
          const sc = new AbortController();
          const st = setTimeout(() => sc.abort(), 5000);
          const sr = await fetch(nextUrl, { signal: sc.signal });
          clearTimeout(st);
          if (sr.ok) {
            const subHtml = (await sr.text()).slice(0, 500000);
            parsePage(subHtml, sr.url || nextUrl);
          }
        } catch { /* ignore subpage */ }
      }
    }

    const hasAny = Boolean(buckets.facebook.length || buckets.instagram.length || buckets.linkedin.length || buckets.twitterX.length);
    return {
      jobId: job.jobId,
      businessId: job.businessId,
      websiteDomain: job.websiteDomain,
      status: hasAny ? 'Found' : 'Not Found',
      ...buckets,
      socialSourceUrls: Array.from(sources),
      discardedUnsupportedCount: discarded,
    };
  } catch {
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
      discardedUnsupportedCount: discarded,
    };
  }
}

export async function enrichSocialsInExtension(masterState, onUpdate, isCancelled) {
  const jobs = [];
  const activeJobs = { ...(masterState.activeJobs || {}) };
  for (const r of masterState.records || []) {
    if (!r.websiteUrl) continue;
    const valid = validateTargetWebsiteUrl(r.websiteUrl);
    if (!valid.valid) continue;
    const job = {
      jobId: createScanJobId(r.businessId),
      businessId: r.businessId,
      businessName: r.businessName,
      googleMapsUrl: r.googleMapsUrl,
      websiteUrl: valid.url,
      websiteDomain: valid.hostname.toLowerCase().replace(/^www\./, ''),
      status: 'queued',
    };
    activeJobs[r.businessId] = job;
    jobs.push(job);
  }
  let state = {
    ...masterState,
    activeJobs,
    records: masterState.records.map((r) =>
      activeJobs[r.businessId] ? { ...r, activeJobId: activeJobs[r.businessId].jobId, socialExtractionStatus: 'Scanning' } : r
    ),
  };
  onUpdate?.(state, 0, jobs.length);
  if (!jobs.length) return state;

  let cursor = 0;
  let done = 0;
  const worker = async () => {
    while (true) {
      if (isCancelled?.()) break;
      const idx = cursor++;
      if (idx >= jobs.length) break;
      const job = jobs[idx];
      const res = await scanSingleWebsiteForFourSocialsExt(job, isCancelled);
      state = applySocialResultToMaster(state, res);
      done += 1;
      onUpdate?.(state, done, jobs.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, jobs.length) }, worker));
  return state;
}

function validateRealPhoneExt(raw) {
  const s = normStr(raw).replace(/^tel:/i, '').split(/[;,#]|ext\.?/i)[0].trim();
  if (!s) return '';
  const digits = s.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return '';
  if (/^(\d)\1{6,}$/.test(digits)) return '';
  if (/55501\d{2}|5555555|1234567|0000000|9999999/.test(digits)) return '';
  if (/^(19|20)\d{2}(19|20)\d{2}$/.test(digits)) return '';
  if (/^\d{4}[-/.]\d{2}[-/.]\d{2}$/.test(s)) return '';
  if (!/[0-9]/.test(s) || !/^[\d\s()+.-]+$/.test(s)) return '';
  return s;
}

function extractPhoneFromHtmlExt(html) {
  const src = String(html || '');
  // 1) Highest confidence: explicit tel: links
  const telRegex = /href\s*=\s*["']tel:([^"'<>]+)["']/gi;
  let m;
  while ((m = telRegex.exec(src)) !== null) {
    const cleaned = validateRealPhoneExt(decodeURIComponent(m[1] || ''));
    if (cleaned) return cleaned;
  }
  // 2) JSON-LD Schema.org telephone
  const ldRegex = /"telephone"\s*:\s*"([^"]{7,32})"/gi;
  while ((m = ldRegex.exec(src)) !== null) {
    const cleaned = validateRealPhoneExt(m[1]);
    if (cleaned) return cleaned;
  }
  // 3) Visible text phone number fallback
  const textOnly = src
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');
  const textPhoneRegex = /(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/g;
  while ((m = textPhoneRegex.exec(textOnly)) !== null) {
    const cleaned = validateRealPhoneExt(m[0]);
    if (cleaned) return cleaned;
  }
  return '';
}

async function crawlWebsiteForPhoneExt(websiteUrl) {
  const valid = validateTargetWebsiteUrl(websiteUrl);
  if (!valid.valid || !valid.url) return { phoneNumber: '', phoneSourceUrl: '' };
  const host = extractDomain(valid.url);
  const checked = new Set();

  const fetchText = async (u, ms = 6500) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    try {
      const resp = await fetch(u, { signal: ctrl.signal });
      if (!resp.ok) return null;
      const finalHost = extractDomain(resp.url || u);
      if (host && finalHost && !isSameSiteDomain(finalHost, host)) return null;
      return { url: resp.url || u, html: (await resp.text()).slice(0, 600000) };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  checked.add(valid.url);
  const home = await fetchText(valid.url, 7000);
  if (!home) return { phoneNumber: '', phoneSourceUrl: '' };

  const homePhone = extractPhoneFromHtmlExt(home.html);
  if (homePhone) return { phoneNumber: homePhone, phoneSourceUrl: home.url };

  const parsed = extractLinksAndSocialsFromHtml(home.html, home.url, host);
  const subCandidates = Array.isArray(parsed.priorityInternalLinks) ? parsed.priorityInternalLinks : [];
  for (const sub of subCandidates.slice(0, 2)) {
    if (checked.has(sub)) continue;
    checked.add(sub);
    if (!isSameSiteDomain(extractDomain(sub), host)) continue;
    const page = await fetchText(sub, 5000);
    if (!page) continue;
    const p = extractPhoneFromHtmlExt(page.html);
    if (p) return { phoneNumber: p, phoneSourceUrl: page.url };
  }
  return { phoneNumber: '', phoneSourceUrl: '' };
}

/**
 * Multi-stage real contact recovery for missing Phone Numbers & Websites.
 * Uses hosted /api/gmaps/enrich-contacts proxy when configured; otherwise performs direct MV3
 * official-website crawling (tel:, JSON-LD telephone, contact/about subpages) and optional Places API lookup.
 * Never fabricates fake phone numbers or URLs and never overwrites existing values with blanks.
 */
export async function enrichMissingContactsExt(
  records,
  { proxyBaseUrl = '', usePlacesFallback = false, customApiKey = '', onBatchUpdate, getState = () => 'running' } = {}
) {
  const next = records.map((r) => ({ ...r }));
  const targetIndices = [];
  for (let i = 0; i < next.length; i++) {
    if (!next[i].phoneNumber || !next[i].websiteUrl) targetIndices.push(i);
  }
  if (!targetIndices.length) return { records: next, phonesAdded: 0, websitesAdded: 0 };

  let phonesAdded = 0;
  let websitesAdded = 0;
  let processed = 0;
  const base = String(proxyBaseUrl || '').trim().replace(/\/+$/, '');

  const applyPatch = (idx, patch) => {
    if (!patch) return;
    const cur = next[idx];
    let changed = false;
    const upd = { ...cur };
    if (!cur.phoneNumber && patch.phoneNumber) {
      const cleanP = validateRealPhoneExt(patch.phoneNumber) || normStr(patch.phoneNumber);
      if (cleanP) {
        upd.phoneNumber = cleanP;
        upd.phoneSourceUrl = patch.phoneSourceUrl || cur.googleMapsUrl || cur.websiteUrl || '';
        upd.phoneVerificationStatus = patch.phoneVerificationStatus || 'Verified';
        phonesAdded += 1;
        changed = true;
      }
    }
    if (!cur.websiteUrl && patch.websiteUrl) {
      const cleanW = cleanHttp(patch.websiteUrl);
      if (cleanW) {
        upd.websiteUrl = cleanW;
        upd.websiteDomain = extractDomain(cleanW);
        upd.websiteSourceUrl = patch.websiteSourceUrl || cur.googleMapsUrl || '';
        upd.websiteVerificationStatus = patch.websiteVerificationStatus || 'Verified';
        if (upd.socialExtractionStatus === 'No Website') upd.socialExtractionStatus = 'Pending';
        websitesAdded += 1;
        changed = true;
      }
    }
    if (!cur.rating && patch.rating) {
      upd.rating = String(patch.rating);
      changed = true;
    }
    if (!cur.reviewCount && patch.reviewCount) {
      upd.reviewCount = String(patch.reviewCount);
      changed = true;
    }
    if (changed) next[idx] = upd;
  };

  if (base) {
    const BATCH = 8;
    for (let s = 0; s < targetIndices.length && getState() === 'running'; s += BATCH) {
      const chunkIdx = targetIndices.slice(s, s + BATCH);
      const payload = chunkIdx.map((i) => ({
        businessId: next[i].businessId,
        businessName: next[i].businessName,
        address: next[i].address,
        city: next[i].city,
        state: next[i].state,
        country: next[i].country,
        phoneNumber: next[i].phoneNumber,
        websiteUrl: next[i].websiteUrl,
      }));
      try {
        const resp = await fetch(`${base}/api/gmaps/enrich-contacts`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items: payload, usePlacesFallback }),
        });
        if (resp.ok) {
          const data = await resp.json().catch(() => ({}));
          const byId = new Map((data.results || []).map((x) => [x.businessId, x]));
          for (const i of chunkIdx) {
            applyPatch(i, byId.get(next[i].businessId));
          }
        }
      } catch {
        // Fallback to direct MV3 crawl below for any still-missing phone on records with website
        for (const i of chunkIdx) {
          if (getState() !== 'running') break;
          if (!next[i].phoneNumber && next[i].websiteUrl) {
            const found = await crawlWebsiteForPhoneExt(next[i].websiteUrl);
            if (found.phoneNumber) {
              applyPatch(i, { phoneNumber: found.phoneNumber, phoneSourceUrl: found.phoneSourceUrl, phoneVerificationStatus: 'Verified' });
            }
          }
        }
      }
      processed += chunkIdx.length;
      onBatchUpdate?.([...next], processed, targetIndices.length, { phonesAdded, websitesAdded });
    }
    return { records: dedupeGmapsRecordsExt(next).records, phonesAdded, websitesAdded };
  }

  // Direct MV3 extension mode (no hosted proxy configured)
  let cursor = 0;
  const worker = async () => {
    while (getState() === 'running') {
      const pos = cursor++;
      if (pos >= targetIndices.length) break;
      const idx = targetIndices[pos];
      const rec = next[idx];

      // Optional direct Places lookup when user provided customApiKey and ai Mode is active
      if (usePlacesFallback && customApiKey && (!rec.phoneNumber || !rec.websiteUrl)) {
        try {
          const textQuery = [rec.businessName, rec.address || rec.city, rec.state].filter(Boolean).join(', ');
          const resp = await fetch('https://places.googleapis.com/v1/places:searchText', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Goog-Api-Key': customApiKey,
              'X-Goog-FieldMask': GMAPS_FIELD_MASK,
            },
            body: JSON.stringify({ textQuery, pageSize: 1 }),
          });
          if (resp.ok) {
            const data = await resp.json().catch(() => ({}));
            const p = Array.isArray(data.places) ? data.places[0] : null;
            if (p) {
              const foundPhone = normStr(p.nationalPhoneNumber || p.internationalPhoneNumber || '');
              const foundWeb = cleanHttp(p.websiteUri || '');
              const srcUrl = cleanHttp(p.googleMapsLinks?.placeUri || p.googleMapsUri || '') || rec.googleMapsUrl;
              applyPatch(idx, {
                phoneNumber: foundPhone,
                websiteUrl: foundWeb,
                phoneSourceUrl: srcUrl,
                websiteSourceUrl: srcUrl,
                phoneVerificationStatus: 'Verified',
                websiteVerificationStatus: 'Verified',
                rating: typeof p.rating === 'number' ? p.rating.toFixed(1) : '',
                reviewCount: typeof p.userRatingCount === 'number' ? String(Math.round(p.userRatingCount)) : '',
              });
            }
          }
        } catch {
          // ignore and continue to website crawl
        }
      }

      // Direct official website crawl for missing phone number (tel:, JSON-LD, contact/about pages)
      if (!next[idx].phoneNumber && next[idx].websiteUrl && getState() === 'running') {
        const found = await crawlWebsiteForPhoneExt(next[idx].websiteUrl);
        if (found.phoneNumber) {
          applyPatch(idx, {
            phoneNumber: found.phoneNumber,
            phoneSourceUrl: found.phoneSourceUrl,
            phoneVerificationStatus: 'Verified',
          });
        }
      }

      processed += 1;
      onBatchUpdate?.([...next], processed, targetIndices.length, { phonesAdded, websitesAdded });
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, targetIndices.length) }, worker));
  return { records: dedupeGmapsRecordsExt(next).records, phonesAdded, websitesAdded };
}

export async function runGmapsExtractionExt({
  query,
  mode = 'free',
  targetLimit = 125,
  customApiKey = '',
  proxyBaseUrl = '',
  autoEnrichContacts = true,
  getState = () => 'running',
  onProgress,
}) {
  const parsed = parseQuery(query);
  if (!parsed.full) throw new Error('Please enter a search query.');

  const records = [];
  const seen = new Set();
  const pushUnique = (rec) => {
    if (!rec || records.length >= targetLimit) return false;
    const ks = dedupeKeys(rec);
    if (ks.some((k) => seen.has(k))) return false;
    ks.forEach((k) => seen.add(k));
    rec.businessId = allocateBusinessId();
    records.push(rec);
    return true;
  };
  const emit = (phase, pct, overrideList) => {
    const list = overrideList || records;
    const withPhone = list.filter((r) => r.phoneNumber).length;
    const withWebsite = list.filter((r) => r.websiteUrl).length;
    const withSocials = list.filter((r) => r.facebook || r.instagram || r.linkedin || r.twitterX).length;
    onProgress?.({ phase, pct, found: list.length, withPhone, withWebsite, withSocials, records: [...list] });
  };

  if (mode === 'places') {
    const bounds = await resolveBounds(parsed.location);
    const base = String(proxyBaseUrl || '').trim().replace(/\/+$/, '');
    const callPlaces = async (textQuery, pageToken) => {
      if (customApiKey) {
        const resp = await fetch('https://places.googleapis.com/v1/places:searchText', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': customApiKey, 'X-Goog-FieldMask': GMAPS_FIELD_MASK },
          body: JSON.stringify({
            textQuery,
            pageSize: 20,
            ...(pageToken ? { pageToken } : {}),
            ...(bounds ? { locationBias: { rectangle: { low: { latitude: bounds.south, longitude: bounds.west }, high: { latitude: bounds.north, longitude: bounds.east } } } } : {}),
          }),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) throw new Error(data.error?.message || `Places API HTTP ${resp.status}`);
        return data;
      }
      if (!base) throw new Error('Enter your API key or Proxy URL in Options, or switch to Free Mode.');
      const resp = await fetch(`${base}/api/places/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ textQuery, pageSize: 20, pageToken }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok) throw new Error(data.error || `Proxy HTTP ${resp.status}`);
      return data;
    };
    let token = '';
    for (let p = 0; p < 3 && getState() === 'running'; p++) {
      emit(`ai Mode — page ${p + 1}...`, 15 + p * 18);
      const data = await callPlaces(parsed.full, token);
      for (const pl of data.places || []) pushUnique(buildPlaceRec(pl));
      token = data.nextPageToken || '';
      if (!token || records.length >= targetLimit) break;
    }
  } else {
    emit('Free Mode — resolving city bounding box...', 8);
    const bounds = await resolveBounds(parsed.location);
    const rule = osmRules(parsed.category || parsed.full);
    emit(`Scanning OpenStreetMap, Photon & Nominatim for ${rule.label}...`, 22);
    const waves = [];
    if (bounds) {
      const bbox = `${bounds.south.toFixed(5)},${bounds.west.toFixed(5)},${bounds.north.toFixed(5)},${bounds.east.toFixed(5)}`;
      const clauses = rule.filters.map((f) => `node${f}(${bbox});way${f}(${bbox});`).join('');
      waves.push(
        fetchOverpass(`[out:json][timeout:18];(${clauses});out center tags 1200;`).then((els) => {
          for (const el of els) {
            const lat = typeof el.lat === 'number' ? el.lat : el.center?.lat;
            const lon = typeof el.lon === 'number' ? el.lon : el.center?.lon;
            pushUnique(buildOsmRec(`${el.type || 'n'}/${el.id || ''}`, el.tags || {}, lat, lon, rule.label, 'OpenStreetMap'));
          }
        })
      );
    }
    waves.push(
      fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&extratags=1&limit=50&q=${encodeURIComponent(parsed.full)}`)
        .then((r) => (r.ok ? r.json() : []))
        .then((arr) => {
          for (const it of arr) {
            const addr = it.address || {};
            const ex = it.extratags || {};
            pushUnique(
              buildOsmRec(
                `${String(it.osm_type || 'n')[0]}/${it.osm_id}`,
                {
                  name: it.name || String(it.display_name || '').split(',')[0],
                  phone: ex.phone || ex['contact:phone'],
                  website: ex.website || ex['contact:website'] || ex.url,
                  'addr:housenumber': addr.house_number,
                  'addr:street': addr.road,
                  'addr:city': addr.city || addr.town || addr.village,
                  'addr:state': addr.state,
                  'addr:postcode': addr.postcode,
                  'addr:country': addr.country,
                },
                Number(it.lat),
                Number(it.lon),
                rule.label,
                'Nominatim'
              )
            );
          }
        })
        .catch(() => {})
    );
    await Promise.allSettled(waves);
  }

  let finalRecords = records;
  if (autoEnrichContacts && getState() === 'running' && records.some((r) => !r.phoneNumber || !r.websiteUrl)) {
    emit('Recovering missing Phone Numbers & Websites...', 72, finalRecords);
    const enriched = await enrichMissingContactsExt(finalRecords, {
      proxyBaseUrl,
      usePlacesFallback: mode === 'places',
      customApiKey,
      getState,
      onBatchUpdate: (nextRecs, done, total, stats) => {
        const pct = 72 + Math.round((done / Math.max(1, total)) * 26);
        emit(`Contact Recovery ${done}/${total} (+${stats.phonesAdded} Phone, +${stats.websitesAdded} Site)`, pct, nextRecs);
      },
    });
    finalRecords = enriched.records;
  }

  const dedupedFinal = dedupeGmapsRecordsExt(finalRecords).records;
  const ph = dedupedFinal.filter((r) => r.phoneNumber).length;
  const wb = dedupedFinal.filter((r) => r.websiteUrl).length;
  emit(`Done — ${dedupedFinal.length} unique row(s) • Phone: ${ph}/${dedupedFinal.length} • Website: ${wb}/${dedupedFinal.length}`, 100, dedupedFinal);
  return dedupedFinal;
}

export function recordsToRows(records) {
  return records.map((r) => [
    r.businessId,
    r.businessName,
    r.phoneNumber,
    r.websiteUrl,
    r.address,
    r.city,
    r.state,
    r.zipCode,
    r.country,
    r.category,
    r.googleMapsUrl,
    r.rating,
    r.reviewCount,
    r.facebook,
    r.instagram,
    r.linkedin,
    r.twitterX,
    r.phoneSourceUrl,
    r.websiteSourceUrl,
    r.socialSourceUrl,
    r.phoneVerificationStatus,
    r.websiteVerificationStatus,
    r.socialExtractionStatus,
  ]);
}

export function buildGmapsCsv(records) {
  return buildCsvString(GMAPS_EXPORT_HEADERS, recordsToRows(records));
}

export function buildGmapsTsv(records) {
  const clean = (s) => String(s || '').replace(/[\t\r\n]+/g, ' ').trim();
  return [GMAPS_EXPORT_HEADERS.map(clean).join('\t'), ...recordsToRows(records).map((r) => r.map(clean).join('\t'))].join('\n');
}

export function buildGmapsJson(records) {
  return JSON.stringify(
    records.map((r) => ({
      businessId: r.businessId,
      businessName: r.businessName,
      phoneNumber: r.phoneNumber,
      website: r.websiteUrl,
      address: r.address,
      city: r.city,
      state: r.state,
      zipCode: r.zipCode,
      country: r.country,
      businessCategory: r.category,
      googleMapsUrl: r.googleMapsUrl,
      businessRating: r.rating,
      reviewCount: r.reviewCount,
      facebook: r.facebook,
      instagram: r.instagram,
      linkedin: r.linkedin,
      twitterX: r.twitterX,
      phoneSourceUrl: r.phoneSourceUrl,
      websiteSourceUrl: r.websiteSourceUrl,
      socialSourceUrl: r.socialSourceUrl,
      phoneVerificationStatus: r.phoneVerificationStatus,
      websiteVerificationStatus: r.websiteVerificationStatus,
      socialExtractionStatus: r.socialExtractionStatus,
    })),
    null,
    2
  );
}

export function downloadGmapsXlsx(filename, records) {
  exportToXlsxFile(filename, 'Google Maps Master Data', GMAPS_EXPORT_HEADERS, recordsToRows(records), {
    autoWidth: true,
    styledHeader: true,
    hyperlinkColumns: GMAPS_HYPERLINK_COLS,
    minColWidth: 14,
    maxColWidth: 52,
  });
}
