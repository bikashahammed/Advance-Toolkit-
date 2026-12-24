/**
 * Advance Toolkit — Google Maps Business Data Extractor Core Engine
 * Supports Google Places API (New) via secure proxy + Free (No API Key) OSM/Photon/Nominatim/Wikidata engine
 * Supports both Google Maps URL mode (single/bulk) and Business Search mode.
 * Strict 4-platform social integration (Facebook, Instagram, LinkedIn, Twitter/X) via gmapsSocialBridge.ts.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { extractGoogleMapsQueryFromUrl } from './businessExtractor';
import {
  allocateBusinessId,
  extractDomainHost,
  validateFourPlatformUrl,
  type GmapsBusinessRecord,
  type SocialExtractionStatus,
  type VerificationStatus,
} from './gmapsSocialBridge';
import { buildCsvString, downloadXlsxFile } from './xlsxExporter';

export type { GmapsBusinessRecord, SocialExtractionStatus, VerificationStatus };
export type GmapsDataSource = 'free' | 'places';
export type GmapsInputMode = 'url' | 'search';

export interface GeoBounds {
  south: number;
  west: number;
  north: number;
  east: number;
}

export interface GmapsExtractionProgress {
  phase: string;
  foundCount: number;
  withPhone: number;
  withWebsite: number;
  withSocials: number;
  duplicatesRemoved: number;
  sectorsScanned: number;
  totalSectors: number;
  targetLimit: number;
  pct: number;
  records: GmapsBusinessRecord[];
}

export interface GmapsExtractorConfig {
  query: string;
  inputMode?: GmapsInputMode;
  mode: GmapsDataSource;
  targetLimit: number;
  autoEnrichContacts?: boolean;
  customApiKey?: string;
  proxyBaseUrl?: string;
  getControlState?: () => 'running' | 'paused' | 'stopped';
  onProgress?: (progress: GmapsExtractionProgress) => void;
}

export const GMAPS_PRESETS: string[] = [
  'Locksmith in New York City, USA',
  'Plumbers in Los Angeles, USA',
  'Roofing Contractors in Houston, Texas, USA',
  'Real Estate Agents in Miami, Florida, USA',
];

export const GMAPS_TARGET_LIMITS: Array<{ value: number; label: string }> = [
  { value: 125, label: '125+' },
  { value: 250, label: '250' },
  { value: 500, label: '500' },
  { value: 1000, label: '1,000' },
  { value: 1500, label: '1,500' },
  { value: 2000, label: '2,000' },
  { value: 2500, label: '2,500' },
  { value: 3000, label: '3,000' },
];

/**
 * EXACT 23-Column Master Data Table Headers (in non-negotiable order)
 */
export const GMAPS_EXPORT_HEADERS: string[] = [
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

/**
 * Clickable hyperlink column indices in the 23-column XLSX export:
 * 3: Website, 10: Google Maps URL, 13: Facebook, 14: Instagram, 15: LinkedIn,
 * 16: Twitter/X, 17: Phone Source URL, 18: Website Source URL, 19: Social Source URL
 */
export const GMAPS_HYPERLINK_COL_INDICES = [3, 10, 13, 14, 15, 16, 17, 18, 19];

export function getGridDimensionForTarget(targetLimit: number): number {
  if (targetLimit <= 125) return 2;
  if (targetLimit <= 250) return 3;
  if (targetLimit <= 500) return 4;
  if (targetLimit <= 1000) return 5;
  if (targetLimit <= 1500) return 6;
  if (targetLimit <= 2000) return 7;
  return 8;
}

export function splitBoundsIntoGrid(bounds: GeoBounds, gridDim: number): GeoBounds[] {
  const dim = Math.max(1, Math.min(8, gridDim));
  const latStep = (bounds.north - bounds.south) / dim;
  const lonStep = (bounds.east - bounds.west) / dim;
  const cells: GeoBounds[] = [];
  for (let r = 0; r < dim; r++) {
    for (let c = 0; c < dim; c++) {
      cells.push({
        south: bounds.south + r * latStep,
        north: bounds.south + (r + 1) * latStep,
        west: bounds.west + c * lonStep,
        east: bounds.west + (c + 1) * lonStep,
      });
    }
  }
  return cells;
}

export function parseNaturalQuery(rawQuery: string): {
  categoryKeyword: string;
  locationQuery: string;
  normalizedQuery: string;
} {
  const clean = String(rawQuery || '').trim().replace(/\s+/g, ' ');
  const inMatch = clean.match(/^(.+?)\s+(?:in|near|around|at)\s+(.+)$/i);
  if (inMatch) {
    return {
      categoryKeyword: inMatch[1].trim(),
      locationQuery: inMatch[2].trim(),
      normalizedQuery: clean,
    };
  }
  const commaParts = clean.split(',').map((s) => s.trim()).filter(Boolean);
  if (commaParts.length >= 2) {
    return {
      categoryKeyword: commaParts[0],
      locationQuery: commaParts.slice(1).join(', '),
      normalizedQuery: clean,
    };
  }
  return { categoryKeyword: clean, locationQuery: '', normalizedQuery: clean };
}

export function isGoogleMapsUrl(raw: string): boolean {
  const s = String(raw || '').trim();
  return /^https?:\/\/(?:www\.|maps\.)?(?:google\.[a-z.]+\/maps|goo\.gl\/maps|maps\.app\.goo\.gl)/i.test(s);
}

interface OsmTagRule {
  overpassFilters: string[];
  nominatimTerms: string[];
  label: string;
}

function mapCategoryToOsmRules(keyword: string): OsmTagRule {
  const k = keyword.toLowerCase();
  if (/locksmith/.test(k)) {
    return {
      overpassFilters: [
        '["craft"="locksmith"]',
        '["shop"="locksmith"]',
        '["name"~"locksmith|lock & key|key service",i]',
      ],
      nominatimTerms: ['locksmith', 'key shop', 'lock repair'],
      label: 'Locksmith',
    };
  }
  if (/plumb/.test(k)) {
    return {
      overpassFilters: [
        '["craft"="plumber"]',
        '["shop"="plumbing"]',
        '["name"~"plumb|drain|pipe|rooter",i]',
      ],
      nominatimTerms: ['plumber', 'plumbing', 'drain service'],
      label: 'Plumber',
    };
  }
  if (/roof/.test(k)) {
    return {
      overpassFilters: [
        '["craft"="roofer"]',
        '["name"~"roofing|roofer|roof repair",i]',
      ],
      nominatimTerms: ['roofer', 'roofing contractor', 'roof repair'],
      label: 'Roofing Contractor',
    };
  }
  if (/real\s*estate|realtor|property|broker/.test(k)) {
    return {
      overpassFilters: [
        '["office"="estate_agent"]',
        '["office"="property_management"]',
        '["name"~"real estate|realty|realtor|properties",i]',
      ],
      nominatimTerms: ['real estate', 'realtor', 'estate agent', 'property management'],
      label: 'Real Estate Agency',
    };
  }
  if (/electric/.test(k)) {
    return {
      overpassFilters: ['["craft"="electrician"]', '["name"~"electric",i]'],
      nominatimTerms: ['electrician', 'electrical contractor'],
      label: 'Electrician',
    };
  }
  if (/hvac|heating|cooling|air\s*conditioning/.test(k)) {
    return {
      overpassFilters: ['["craft"="hvac"]', '["name"~"hvac|heating|cooling|air conditioning",i]'],
      nominatimTerms: ['hvac', 'air conditioning', 'heating contractor'],
      label: 'HVAC Contractor',
    };
  }
  if (/dentist|dental/.test(k)) {
    return {
      overpassFilters: ['["amenity"="dentist"]', '["healthcare"="dentist"]'],
      nominatimTerms: ['dentist', 'dental clinic'],
      label: 'Dentist',
    };
  }
  if (/restaurant|pizza|diner|bistro|eatery/.test(k)) {
    return {
      overpassFilters: ['["amenity"="restaurant"]', '["amenity"="fast_food"]'],
      nominatimTerms: ['restaurant', 'pizza', 'diner'],
      label: 'Restaurant',
    };
  }
  if (/cafe|coffee|bakery/.test(k)) {
    return {
      overpassFilters: ['["amenity"="cafe"]', '["shop"="coffee"]', '["shop"="bakery"]'],
      nominatimTerms: ['cafe', 'coffee shop', 'bakery'],
      label: 'Cafe',
    };
  }
  if (/lawyer|attorney|law\s*firm/.test(k)) {
    return {
      overpassFilters: ['["office"="lawyer"]', '["name"~"law office|attorney|legal",i]'],
      nominatimTerms: ['lawyer', 'attorney', 'law firm'],
      label: 'Law Firm',
    };
  }
  if (/auto\s*repair|mechanic|car\s*repair/.test(k)) {
    return {
      overpassFilters: ['["shop"="car_repair"]', '["craft"="car_repair"]'],
      nominatimTerms: ['auto repair', 'car repair', 'mechanic'],
      label: 'Auto Repair',
    };
  }
  if (/salon|barber|hair|spa/.test(k)) {
    return {
      overpassFilters: ['["shop"="hairdresser"]', '["shop"="beauty"]', '["amenity"="spa"]'],
      nominatimTerms: ['hair salon', 'barber', 'beauty salon'],
      label: 'Salon / Spa',
    };
  }
  if (/clean|maid|janitor/.test(k)) {
    return {
      overpassFilters: ['["craft"="cleaning"]', '["name"~"cleaning|maid|janitorial",i]'],
      nominatimTerms: ['cleaning service', 'maid service', 'janitorial'],
      label: 'Cleaning Service',
    };
  }
  const safeToken = keyword.replace(/[^a-zA-Z0-9\s&-]/g, ' ').trim().slice(0, 40) || keyword;
  const escapedRegex = safeToken.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '.*');
  return {
    overpassFilters: [`["name"~"${escapedRegex}",i]`],
    nominatimTerms: [safeToken],
    label: keyword || 'Business',
  };
}

function normStr(val: unknown): string {
  return String(val || '').trim().replace(/\s+/g, ' ');
}

function normKey(val: unknown): string {
  return normStr(val).toLowerCase().replace(/[^a-z0-9]/g, '');
}

function cleanHttpUrl(val: unknown): string {
  const raw = String(val || '').trim();
  if (!raw) return '';
  const candidate = /^https?:\/\//i.test(raw)
    ? raw
    : /^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(raw)
    ? `https://${raw}`
    : '';
  if (!candidate) return '';
  try {
    const u = new URL(candidate);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return u.toString();
  } catch {
    return '';
  }
}

function buildGoogleMapsPinUrl(name: string, address: string, lat?: number, lon?: number): string {
  if (typeof lat === 'number' && typeof lon === 'number' && Number.isFinite(lat) && Number.isFinite(lon)) {
    return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lon.toFixed(6)}`;
  }
  const q = [name, address].filter(Boolean).join(', ').trim();
  if (!q) return '';
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

function humanizeCategory(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (m) => m.toUpperCase())
    .trim();
}

function formatOsmAddress(tags: Record<string, string | undefined>): string {
  const street = [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(' ').trim();
  const city = tags['addr:city'] || tags['addr:town'] || tags['addr:village'] || '';
  const stateZip = [tags['addr:state'], tags['addr:postcode']].filter(Boolean).join(' ').trim();
  const country = tags['addr:country'] || '';
  const parts = [street, city, stateZip, country].filter(Boolean);
  if (parts.length > 0) return parts.join(', ');
  return normStr(tags['addr:full'] || '');
}

function extractPlacesAddressParts(p: Record<string, unknown>): {
  city: string;
  state: string;
  zipCode: string;
  country: string;
} {
  const comps = Array.isArray(p.addressComponents) ? (p.addressComponents as Array<Record<string, unknown>>) : [];
  let city = '';
  let state = '';
  let zipCode = '';
  let country = '';
  for (const c of comps) {
    const types = Array.isArray(c.types) ? c.types.map(String) : [];
    const longText = normStr(c.longText || c.shortText || '');
    const shortText = normStr(c.shortText || c.longText || '');
    if (!city && (types.includes('locality') || types.includes('sublocality') || types.includes('postal_town'))) {
      city = longText;
    } else if (!state && types.includes('administrative_area_level_1')) {
      state = shortText || longText;
    } else if (!zipCode && types.includes('postal_code')) {
      zipCode = longText;
    } else if (!country && types.includes('country')) {
      country = longText;
    }
  }
  return { city, state, zipCode, country };
}

function sanitizeFourPlatformTag(raw: string | undefined, expected: 'Facebook' | 'Instagram' | 'LinkedIn' | 'X (Twitter)'): string {
  const clean = cleanHttpUrl(raw || '');
  if (!clean) return '';
  const validated = validateFourPlatformUrl(clean);
  if (!validated || validated.platform !== expected) return '';
  return validated.profileUrl;
}

function buildRecordFromOsm(
  osmId: string,
  tags: Record<string, string | undefined>,
  lat: number | undefined,
  lon: number | undefined,
  fallbackCategory: string,
  source: GmapsBusinessRecord['source']
): GmapsBusinessRecord | null {
  const name = normStr(tags.name || tags['name:en'] || tags.brand || '');
  if (!name || name.length < 2) return null;

  const phone = normStr(
    tags.phone || tags['contact:phone'] || tags['phone:mobile'] || tags['contact:mobile'] || ''
  );
  const website = cleanHttpUrl(tags.website || tags['contact:website'] || tags.url || '');
  const address = formatOsmAddress(tags);
  const city = normStr(tags['addr:city'] || tags['addr:town'] || tags['addr:village'] || '');
  const state = normStr(tags['addr:state'] || '');
  const zipCode = normStr(tags['addr:postcode'] || '');
  const country = normStr(tags['addr:country'] || '');
  const category =
    humanizeCategory(tags.craft || tags.shop || tags.office || tags.amenity || tags.healthcare || '') ||
    fallbackCategory;
  const googleMapsUrl = buildGoogleMapsPinUrl(name, address, lat, lon);

  const osmSourceUrl =
    osmId && /^(node|way|relation|n|w|r)\/\d+$/i.test(osmId)
      ? `https://www.openstreetmap.org/${
          osmId.startsWith('w') ? 'way' : osmId.startsWith('r') ? 'relation' : 'node'
        }/${osmId.split('/')[1]}`
      : googleMapsUrl;

  // Strictly validate ANY pre-tagged social URL against ONLY the 4 allowed platforms
  const fb = sanitizeFourPlatformTag(tags['contact:facebook'] || tags.facebook, 'Facebook');
  const ig = sanitizeFourPlatformTag(tags['contact:instagram'] || tags.instagram, 'Instagram');
  const li = sanitizeFourPlatformTag(tags['contact:linkedin'] || tags.linkedin, 'LinkedIn');
  const tw = sanitizeFourPlatformTag(tags['contact:twitter'] || tags.twitter, 'X (Twitter)');
  const hasInlineSocial = Boolean(fb || ig || li || tw);

  return {
    businessId: '', // Assigned monotonically on pushUnique
    businessName: name,
    phoneNumber: phone,
    websiteUrl: website,
    address,
    city,
    state,
    zipCode,
    country,
    category,
    googleMapsUrl,
    rating: '', // Never fabricate rating when source lacks it
    reviewCount: '',
    facebook: fb,
    instagram: ig,
    linkedin: li,
    twitterX: tw,
    phoneSourceUrl: phone ? osmSourceUrl : '',
    websiteSourceUrl: website ? osmSourceUrl : '',
    socialSourceUrl: hasInlineSocial ? osmSourceUrl : '',
    phoneVerificationStatus: phone ? 'Unverified' : 'Missing',
    websiteVerificationStatus: website ? 'Unverified' : 'Missing',
    socialExtractionStatus: hasInlineSocial ? 'Found' : website ? 'Pending' : 'No Website',
    websiteDomain: extractDomainHost(website),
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

function isWithinExpandedBounds(lat: number | undefined, lon: number | undefined, bounds: GeoBounds | null): boolean {
  if (!bounds || lat === undefined || lon === undefined || !Number.isFinite(lat) || !Number.isFinite(lon)) {
    return true;
  }
  const padLat = Math.max(0.08, (bounds.north - bounds.south) * 0.25);
  const padLon = Math.max(0.08, (bounds.east - bounds.west) * 0.25);
  return (
    lat >= bounds.south - padLat &&
    lat <= bounds.north + padLat &&
    lon >= bounds.west - padLon &&
    lon <= bounds.east + padLon
  );
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitWhilePaused(getControlState?: () => 'running' | 'paused' | 'stopped'): Promise<boolean> {
  while (getControlState?.() === 'paused') {
    await sleep(200);
  }
  return getControlState?.() !== 'stopped';
}

function computeStats(records: GmapsBusinessRecord[]) {
  let withPhone = 0;
  let withWebsite = 0;
  let withSocials = 0;
  for (const r of records) {
    if (r.phoneNumber) withPhone++;
    if (r.websiteUrl) withWebsite++;
    if (r.facebook || r.instagram || r.linkedin || r.twitterX) {
      withSocials++;
    }
  }
  return { withPhone, withWebsite, withSocials };
}

function dedupeKeyList(r: GmapsBusinessRecord): string[] {
  const keys: string[] = [];
  if (r.osmId) keys.push(`id:${r.osmId}`);
  const nk = normKey(r.businessName);
  if (nk && r.phoneNumber) {
    const digits = r.phoneNumber.replace(/\D/g, '').slice(-10);
    if (digits.length >= 7) keys.push(`np:${nk}|${digits}`);
  }
  if (nk && r.address) {
    keys.push(`na:${nk}|${normKey(r.address).slice(0, 32)}`);
  }
  if (nk && r.websiteDomain) {
    keys.push(`nw:${nk}|${r.websiteDomain}`);
  }
  if (keys.length === 0 && nk) {
    const latKey = r.lat !== undefined ? r.lat.toFixed(3) : '';
    const lonKey = r.lon !== undefined ? r.lon.toFixed(3) : '';
    keys.push(`nc:${nk}|${latKey}|${lonKey}`);
  }
  return keys;
}

function mergeTwoRecords(keep: GmapsBusinessRecord, dup: GmapsBusinessRecord): GmapsBusinessRecord {
  const next: GmapsBusinessRecord = { ...keep };
  if (!next.phoneNumber && dup.phoneNumber) {
    next.phoneNumber = dup.phoneNumber;
    next.phoneSourceUrl = dup.phoneSourceUrl || next.phoneSourceUrl;
    next.phoneVerificationStatus = dup.phoneVerificationStatus || next.phoneVerificationStatus;
  }
  if (!next.websiteUrl && dup.websiteUrl) {
    next.websiteUrl = dup.websiteUrl;
    next.websiteDomain = dup.websiteDomain || extractDomainHost(dup.websiteUrl);
    next.websiteSourceUrl = dup.websiteSourceUrl || next.websiteSourceUrl;
    next.websiteVerificationStatus = dup.websiteVerificationStatus || next.websiteVerificationStatus;
    if (next.socialExtractionStatus === 'No Website') next.socialExtractionStatus = 'Pending';
  }
  if (!next.address && dup.address) next.address = dup.address;
  if (!next.city && dup.city) next.city = dup.city;
  if (!next.state && dup.state) next.state = dup.state;
  if (!next.zipCode && dup.zipCode) next.zipCode = dup.zipCode;
  if (!next.country && dup.country) next.country = dup.country;
  if (!next.rating && dup.rating) next.rating = dup.rating;
  if (!next.reviewCount && dup.reviewCount) next.reviewCount = dup.reviewCount;
  if (!next.facebook && dup.facebook) next.facebook = dup.facebook;
  if (!next.instagram && dup.instagram) next.instagram = dup.instagram;
  if (!next.linkedin && dup.linkedin) next.linkedin = dup.linkedin;
  if (!next.twitterX && dup.twitterX) next.twitterX = dup.twitterX;
  if (!next.socialSourceUrl && dup.socialSourceUrl) next.socialSourceUrl = dup.socialSourceUrl;
  return next;
}

/**
 * Automatically removes duplicate business rows by ID, name+phone, name+address,
 * name+website domain, or name+coordinates while merging richer fields into the kept row.
 */
export function dedupeGmapsRecords(records: GmapsBusinessRecord[]): {
  records: GmapsBusinessRecord[];
  removedCount: number;
} {
  const unique: GmapsBusinessRecord[] = [];
  const keyToIndex = new Map<string, number>();
  let removedCount = 0;

  for (const r of records) {
    const keys = dedupeKeyList(r);
    let hitIdx: number | undefined;
    for (const k of keys) {
      const idx = keyToIndex.get(k);
      if (idx !== undefined) {
        hitIdx = idx;
        break;
      }
    }
    if (hitIdx !== undefined) {
      const merged = mergeTwoRecords(unique[hitIdx], r);
      unique[hitIdx] = merged;
      for (const mk of dedupeKeyList(merged)) keyToIndex.set(mk, hitIdx);
      removedCount += 1;
    } else {
      const newIdx = unique.length;
      unique.push({ ...r });
      for (const k of keys) keyToIndex.set(k, newIdx);
    }
  }

  return { records: unique, removedCount };
}

function apiUrl(proxyBaseUrl: string | undefined, endpoint: string): string {
  const base = String(proxyBaseUrl || '').trim().replace(/\/+$/, '');
  return base ? `${base}${endpoint}` : endpoint;
}

export async function resolveCityBounds(
  locationQuery: string,
  proxyBaseUrl?: string
): Promise<{ bounds: GeoBounds; displayName: string } | null> {
  const loc = locationQuery.trim();
  if (!loc) return null;

  try {
    const r = await fetch(apiUrl(proxyBaseUrl, '/api/gmaps/city-bounds'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ location: loc }),
    });
    if (r.ok) {
      const data = await r.json();
      if (data.ok && data.bounds) {
        return { bounds: data.bounds as GeoBounds, displayName: String(data.displayName || loc) };
      }
    }
  } catch {
    // fallback to direct Photon
  }

  try {
    const pRes = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(loc)}&osm_tag=place&limit=5`);
    if (pRes.ok) {
      const pData = (await pRes.json()) as { features?: Array<{ properties?: Record<string, unknown> }> };
      for (const f of pData.features || []) {
        const ext = Array.isArray(f.properties?.extent) ? (f.properties!.extent as unknown[]).map(Number) : [];
        if (ext.length === 4 && ext.every(Number.isFinite)) {
          const west = Math.min(ext[0], ext[2]);
          const east = Math.max(ext[0], ext[2]);
          const south = Math.min(ext[1], ext[3]);
          const north = Math.max(ext[1], ext[3]);
          if (east > west && north > south) {
            return {
              bounds: { south, west, north, east },
              displayName: String(f.properties?.name || loc),
            };
          }
        }
      }
    }
  } catch {
    // ignore
  }

  return null;
}

async function enrichWithWikidata(records: GmapsBusinessRecord[]): Promise<void> {
  const candidates = records.filter(
    (r) => r.wikidata && (!r.websiteUrl || !r.phoneNumber || r.googleMapsUrl.includes('query='))
  );
  if (candidates.length === 0) return;

  for (let i = 0; i < candidates.length; i += 40) {
    const chunk = candidates.slice(i, i + 40);
    const ids = Array.from(new Set(chunk.map((c) => c.wikidata!).filter((id) => /^Q\d+$/.test(id))));
    if (ids.length === 0) continue;
    try {
      const resp = await fetch(
        `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${ids.join('|')}&props=claims&format=json&origin=*`
      );
      if (!resp.ok) continue;
      const data = (await resp.json()) as {
        entities?: Record<
          string,
          { claims?: Record<string, Array<{ mainsnak?: { datavalue?: { value?: string } } }>> }
        >;
      };
      const entities = data.entities || {};
      for (const rec of chunk) {
        const claims = entities[rec.wikidata || '']?.claims;
        if (!claims) continue;
        const wikiSrc = `https://www.wikidata.org/wiki/${rec.wikidata}`;
        const p856 = claims.P856?.[0]?.mainsnak?.datavalue?.value;
        const p1329 = claims.P1329?.[0]?.mainsnak?.datavalue?.value;
        const p3749 = claims.P3749?.[0]?.mainsnak?.datavalue?.value;
        if (!rec.websiteUrl && typeof p856 === 'string') {
          const clean = cleanHttpUrl(p856);
          if (clean) {
            rec.websiteUrl = clean;
            rec.websiteDomain = extractDomainHost(clean);
            rec.websiteSourceUrl = wikiSrc;
            rec.websiteVerificationStatus = 'Verified';
            if (rec.socialExtractionStatus === 'No Website') rec.socialExtractionStatus = 'Pending';
          }
        }
        if (!rec.phoneNumber && typeof p1329 === 'string') {
          rec.phoneNumber = normStr(p1329);
          rec.phoneSourceUrl = wikiSrc;
          rec.phoneVerificationStatus = 'Verified';
        }
        if (typeof p3749 === 'string' && /^\d+$/.test(p3749)) {
          rec.googleMapsUrl = `https://www.google.com/maps?cid=${p3749}`;
        }
      }
    } catch {
      // ignore wikidata transient error
    }
  }
}

async function runOverpassQuery(query: string, proxyBaseUrl?: string): Promise<Array<Record<string, unknown>>> {
  const mirrors = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
  ];
  try {
    return await Promise.any(
      mirrors.map(async (endpoint) => {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 11000);
        try {
          const r = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
            body: `data=${encodeURIComponent(query)}`,
            signal: ctrl.signal,
          });
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          const d = (await r.json()) as { elements?: Array<Record<string, unknown>> };
          if (!Array.isArray(d.elements)) throw new Error('Invalid JSON');
          return d.elements;
        } finally {
          clearTimeout(timer);
        }
      })
    );
  } catch {
    try {
      const r = await fetch(apiUrl(proxyBaseUrl, '/api/gmaps/overpass'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query }),
      });
      if (r.ok) {
        const d = (await r.json()) as { elements?: Array<Record<string, unknown>> };
        if (Array.isArray(d.elements)) return d.elements;
      }
    } catch {
      // ignore
    }
    return [];
  }
}

function formatGooglePlace(p: Record<string, unknown>): GmapsBusinessRecord | null {
  const displayName = (p.displayName as { text?: string } | undefined)?.text || '';
  const name = normStr(displayName);
  if (!name) return null;
  const id = normStr(p.id || '') || `gp_${Math.random().toString(36).slice(2, 10)}`;
  const phone = normStr(p.nationalPhoneNumber || p.internationalPhoneNumber || '');
  const website = cleanHttpUrl(p.websiteUri || '');
  const linksObj = (p.googleMapsLinks || {}) as { placeUri?: string };
  const loc = (p.location || {}) as { latitude?: number; longitude?: number };
  const lat = typeof loc.latitude === 'number' ? loc.latitude : undefined;
  const lon = typeof loc.longitude === 'number' ? loc.longitude : undefined;
  const address = normStr(p.formattedAddress || '');
  const parts = extractPlacesAddressParts(p);
  const mapsUrl =
    cleanHttpUrl(linksObj.placeUri || p.googleMapsUri || '') || buildGoogleMapsPinUrl(name, address, lat, lon);
  const ptd = (p.primaryTypeDisplayName as { text?: string } | undefined)?.text || '';
  const category = normStr(ptd) || humanizeCategory(normStr(p.primaryType || '')) || '';
  const rating = typeof p.rating === 'number' && Number.isFinite(p.rating) ? String(p.rating.toFixed(1)) : '';
  const reviewCount =
    typeof p.userRatingCount === 'number' && Number.isFinite(p.userRatingCount) ? String(Math.round(p.userRatingCount)) : '';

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
    category,
    googleMapsUrl: mapsUrl,
    rating,
    reviewCount,
    facebook: '',
    instagram: '',
    linkedin: '',
    twitterX: '',
    phoneSourceUrl: phone ? mapsUrl : '',
    websiteSourceUrl: website ? mapsUrl : '',
    socialSourceUrl: '',
    phoneVerificationStatus: phone ? 'Verified' : 'Missing',
    websiteVerificationStatus: website ? 'Verified' : 'Missing',
    socialExtractionStatus: website ? 'Pending' : 'No Website',
    websiteDomain: extractDomainHost(website),
    activeJobId: '',
    conflictFlag: false,
    conflictReason: '',
    source: 'Google Places',
    lat,
    lon,
    osmId: `gp:${id}`,
  };
}

export async function runGmapsExtraction(config: GmapsExtractorConfig): Promise<GmapsBusinessRecord[]> {
  const { query, inputMode, mode, targetLimit, customApiKey, proxyBaseUrl, getControlState, onProgress } = config;
  const rawLines = String(query || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (rawLines.length === 0) {
    throw new Error('Please enter a Google Maps URL or business search query.');
  }

  const detectUrlMode = inputMode === 'url' || rawLines.some((l) => isGoogleMapsUrl(l));
  const records: GmapsBusinessRecord[] = [];
  const seenKeys = new Set<string>();
  let duplicatesRemoved = 0;
  let sectorsScanned = 0;
  let totalSectors = 1;

  const pushUnique = (item: GmapsBusinessRecord | null, bounds: GeoBounds | null): boolean => {
    if (!item) return false;
    if (records.length >= targetLimit) return false;
    if (!isWithinExpandedBounds(item.lat, item.lon, bounds)) return false;
    const keys = dedupeKeyList(item);
    if (keys.some((k) => seenKeys.has(k))) {
      duplicatesRemoved++;
      return false;
    }
    for (const k of keys) seenKeys.add(k);
    item.businessId = allocateBusinessId();
    records.push(item);
    return true;
  };

  const emit = (phase: string, pctOverride?: number) => {
    const stats = computeStats(records);
    const pct =
      pctOverride !== undefined
        ? Math.min(100, Math.max(0, pctOverride))
        : Math.min(96, Math.round((records.length / Math.max(1, targetLimit)) * 90));
    onProgress?.({
      phase,
      foundCount: records.length,
      withPhone: stats.withPhone,
      withWebsite: stats.withWebsite,
      withSocials: stats.withSocials,
      duplicatesRemoved,
      sectorsScanned,
      totalSectors,
      targetLimit,
      pct,
      records: [...records],
    });
  };

  const callPlaces = async (textQuery: string, cell: GeoBounds | null, pageToken?: string) => {
    const resp = await fetch(apiUrl(proxyBaseUrl, '/api/places/search'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        textQuery,
        pageSize: 20,
        pageToken: pageToken || undefined,
        customApiKey: customApiKey || undefined,
        locationBias: cell
          ? {
              rectangle: {
                low: { latitude: cell.south, longitude: cell.west },
                high: { latitude: cell.north, longitude: cell.east },
              },
            }
          : undefined,
      }),
    });
    const data = await resp.json().catch(() => ({ ok: false, error: `HTTP ${resp.status}` }));
    if (!resp.ok || !data.ok) {
      if (resp.status === 429 || data.quotaExceeded) {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('gmp-quota-exceeded', {
              detail: { message: data.error || 'Google Maps Platform API quota exceeded.' },
            })
          );
        }
      }
      throw new Error(data.error || `Google Places API error (HTTP ${resp.status})`);
    }
    return data as { places?: Array<Record<string, unknown>>; nextPageToken?: string };
  };

  // =========================================================================
  // GOOGLE MAPS URL MODE (Single or Bulk pasted URLs)
  // =========================================================================
  if (detectUrlMode) {
    totalSectors = rawLines.length;
    for (let i = 0; i < rawLines.length; i++) {
      if (!(await waitWhilePaused(getControlState))) break;
      const line = rawLines[i];
      sectorsScanned = i + 1;
      const isUrl = isGoogleMapsUrl(line);
      const urlInfo = isUrl ? extractGoogleMapsQueryFromUrl(line) : null;
      const searchLabel = urlInfo?.query || (!isUrl ? line : '');
      const pinBounds: GeoBounds | null = urlInfo?.coordinates
        ? {
            south: urlInfo.coordinates.lat - 0.05,
            north: urlInfo.coordinates.lat + 0.05,
            west: urlInfo.coordinates.lng - 0.05,
            east: urlInfo.coordinates.lng + 0.05,
          }
        : null;

      emit(`Resolving Google Maps entry ${i + 1}/${rawLines.length}...`, Math.round(((i + 0.5) / rawLines.length) * 90));

      if (!searchLabel && !urlInfo?.coordinates) continue;

      if (mode === 'places') {
        const q = searchLabel || `${urlInfo!.coordinates!.lat},${urlInfo!.coordinates!.lng}`;
        const data = await callPlaces(q, pinBounds);
        const top = (data.places || [])[0];
        if (top) {
          const rec = formatGooglePlace(top);
          if (rec && isUrl && !rec.googleMapsUrl) rec.googleMapsUrl = line;
          pushUnique(rec, null);
        }
      } else {
        // Free OSM/Nominatim lookup for pasted Google Maps business link
        let matched = false;
        if (searchLabel) {
          try {
            const vb = pinBounds
              ? `&bounded=0&viewbox=${pinBounds.west.toFixed(5)},${pinBounds.north.toFixed(5)},${pinBounds.east.toFixed(5)},${pinBounds.south.toFixed(5)}`
              : '';
            const nRes = await fetch(
              `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&extratags=1&limit=3&q=${encodeURIComponent(searchLabel)}${vb}`
            );
            if (nRes.ok) {
              const arr = (await nRes.json()) as Array<Record<string, unknown>>;
              const best = arr[0];
              if (best) {
                const addr = (best.address || {}) as Record<string, string>;
                const extra = (best.extratags || {}) as Record<string, string>;
                const tags: Record<string, string | undefined> = {
                  name: String(best.name || searchLabel),
                  phone: extra.phone || extra['contact:phone'],
                  website: extra.website || extra['contact:website'] || extra.url,
                  wikidata: extra.wikidata,
                  'addr:housenumber': addr.house_number,
                  'addr:street': addr.road,
                  'addr:city': addr.city || addr.town || addr.village,
                  'addr:state': addr.state,
                  'addr:postcode': addr.postcode,
                  'addr:country': addr.country,
                };
                const osmType = String(best.osm_type || 'node').charAt(0);
                const osmId = best.osm_id ? `${osmType}/${best.osm_id}` : '';
                const rec = buildRecordFromOsm(
                  osmId,
                  tags,
                  Number(best.lat),
                  Number(best.lon),
                  humanizeCategory(String(best.type || 'Business')),
                  'Nominatim'
                );
                if (rec && isUrl) rec.googleMapsUrl = line;
                if (pushUnique(rec, null)) matched = true;
              }
            }
          } catch {
            // fallback record below
          }
        }
        if (!matched && searchLabel) {
          pushUnique(
            {
              businessId: '',
              businessName: searchLabel,
              phoneNumber: '',
              websiteUrl: '',
              address: '',
              city: '',
              state: '',
              zipCode: '',
              country: '',
              category: '',
              googleMapsUrl: isUrl ? line : buildGoogleMapsPinUrl(searchLabel, '', urlInfo?.coordinates?.lat, urlInfo?.coordinates?.lng),
              rating: '',
              reviewCount: '',
              facebook: '',
              instagram: '',
              linkedin: '',
              twitterX: '',
              phoneSourceUrl: '',
              websiteSourceUrl: '',
              socialSourceUrl: '',
              phoneVerificationStatus: 'Missing',
              websiteVerificationStatus: 'Missing',
              socialExtractionStatus: 'No Website',
              websiteDomain: '',
              activeJobId: '',
              conflictFlag: false,
              conflictReason: '',
              source: 'Nominatim',
              lat: urlInfo?.coordinates?.lat,
              lon: urlInfo?.coordinates?.lng,
            },
            null
          );
        }
      }
    }

    if (records.some((r) => r.wikidata)) {
      await enrichWithWikidata(records);
    }

    const finalStats = computeStats(records);
    onProgress?.({
      phase: `Done — Extracted ${records.length} business record(s). Click "FIND SOCIAL MEDIA ACCOUNT" to scan websites (4 platforms only).`,
      foundCount: records.length,
      withPhone: finalStats.withPhone,
      withWebsite: finalStats.withWebsite,
      withSocials: finalStats.withSocials,
      duplicatesRemoved,
      sectorsScanned,
      totalSectors,
      targetLimit,
      pct: 100,
      records: [...records],
    });
    return records;
  }

  // =========================================================================
  // BUSINESS SEARCH MODE (Query + Grid Sweep)
  // =========================================================================
  const parsed = parseNaturalQuery(rawLines[0]);
  const gridDim = getGridDimensionForTarget(targetLimit);

  if (mode === 'places') {
    emit('Resolving city viewport for Google Places API (New)...', 4);
    const boundsInfo = parsed.locationQuery ? await resolveCityBounds(parsed.locationQuery, proxyBaseUrl) : null;
    const cells = boundsInfo ? splitBoundsIntoGrid(boundsInfo.bounds, Math.min(6, gridDim)) : [null];
    totalSectors = cells.length + 1;

    let token = '';
    for (let page = 0; page < 3; page++) {
      if (!(await waitWhilePaused(getControlState))) return records;
      emit(`Google Places API — Fetching page ${page + 1}...`, 8 + page * 6);
      const data = await callPlaces(parsed.normalizedQuery, boundsInfo?.bounds || null, token);
      for (const p of data.places || []) {
        pushUnique(formatGooglePlace(p), boundsInfo?.bounds || null);
      }
      token = data.nextPageToken || '';
      if (!token || records.length >= targetLimit) break;
    }
    sectorsScanned++;

    if (records.length < targetLimit && boundsInfo && cells.length > 1) {
      for (let idx = 0; idx < cells.length; idx++) {
        if (!(await waitWhilePaused(getControlState))) break;
        if (records.length >= targetLimit) break;
        const cell = cells[idx];
        sectorsScanned++;
        emit(`Google Places API — Grid sector ${idx + 1}/${cells.length}...`);
        let cellToken = '';
        for (let page = 0; page < 2; page++) {
          const data = await callPlaces(parsed.categoryKeyword || parsed.normalizedQuery, cell, cellToken);
          for (const p of data.places || []) {
            pushUnique(formatGooglePlace(p), boundsInfo.bounds);
          }
          cellToken = data.nextPageToken || '';
          if (!cellToken || records.length >= targetLimit) break;
        }
      }
    }
  } else {
    emit('Resolving city bounding box via Photon / Nominatim...', 5);
    const boundsInfo = parsed.locationQuery ? await resolveCityBounds(parsed.locationQuery, proxyBaseUrl) : null;
    const cityBounds = boundsInfo?.bounds || null;
    const rule = mapCategoryToOsmRules(parsed.categoryKeyword || parsed.normalizedQuery);
    const cells = cityBounds ? splitBoundsIntoGrid(cityBounds, gridDim) : [];
    totalSectors = Math.max(1, cells.length + 2);

    emit(`Stage 1: Racing Overpass mirrors + Photon + Nominatim for "${rule.label}"...`, 12);
    const wavePromises: Array<Promise<void>> = [];

    if (cityBounds) {
      const bbox = `${cityBounds.south.toFixed(5)},${cityBounds.west.toFixed(5)},${cityBounds.north.toFixed(5)},${cityBounds.east.toFixed(5)}`;
      const clauses = rule.overpassFilters.map((f) => `node${f}(${bbox});way${f}(${bbox});`).join('');
      const ql = `[out:json][timeout:18];(${clauses});out center tags 1200;`;
      wavePromises.push(
        runOverpassQuery(ql, proxyBaseUrl).then((els) => {
          for (const el of els) {
            const tags = (el.tags || {}) as Record<string, string | undefined>;
            const center = (el.center || {}) as { lat?: number; lon?: number };
            const lat = typeof el.lat === 'number' ? el.lat : center.lat;
            const lon = typeof el.lon === 'number' ? el.lon : center.lon;
            const osmId = `${el.type || 'n'}/${el.id || ''}`;
            pushUnique(buildRecordFromOsm(osmId, tags, lat, lon, rule.label, 'OpenStreetMap'), cityBounds);
          }
          emit(`Overpass wave returned ${els.length} element(s).`);
        })
      );
    }

    wavePromises.push(
      fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(parsed.normalizedQuery)}&limit=50`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          const feats = (data?.features || []) as Array<Record<string, unknown>>;
          for (const f of feats) {
            const props = (f.properties || {}) as Record<string, unknown>;
            const geom = (f.geometry || {}) as { coordinates?: number[] };
            const lon = Number(geom.coordinates?.[0]);
            const lat = Number(geom.coordinates?.[1]);
            const tags: Record<string, string | undefined> = {
              name: String(props.name || ''),
              'addr:housenumber': props.housenumber ? String(props.housenumber) : undefined,
              'addr:street': props.street ? String(props.street) : undefined,
              'addr:city': props.city ? String(props.city) : undefined,
              'addr:state': props.state ? String(props.state) : undefined,
              'addr:postcode': props.postcode ? String(props.postcode) : undefined,
              'addr:country': props.country ? String(props.country) : undefined,
              shop: props.osm_key === 'shop' ? String(props.osm_value || '') : undefined,
              amenity: props.osm_key === 'amenity' ? String(props.osm_value || '') : undefined,
              office: props.osm_key === 'office' ? String(props.osm_value || '') : undefined,
              craft: props.osm_key === 'craft' ? String(props.osm_value || '') : undefined,
            };
            const osmPrefix = String(props.osm_type || 'N').toLowerCase();
            const osmId = props.osm_id ? `${osmPrefix}/${props.osm_id}` : '';
            pushUnique(
              buildRecordFromOsm(osmId, tags, Number.isFinite(lat) ? lat : undefined, Number.isFinite(lon) ? lon : undefined, rule.label, 'Photon'),
              cityBounds
            );
          }
        })
        .catch(() => {})
    );

    wavePromises.push(
      fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&extratags=1&limit=50&q=${encodeURIComponent(parsed.normalizedQuery)}`
      )
        .then((r) => (r.ok ? r.json() : null))
        .then((arr) => {
          if (!Array.isArray(arr)) return;
          for (const item of arr as Array<Record<string, unknown>>) {
            const addr = (item.address || {}) as Record<string, string>;
            const extra = (item.extratags || {}) as Record<string, string>;
            const tags: Record<string, string | undefined> = {
              name: String(item.name || String(item.display_name || '').split(',')[0] || ''),
              phone: extra.phone || extra['contact:phone'],
              website: extra.website || extra['contact:website'] || extra.url,
              wikidata: extra.wikidata,
              'addr:housenumber': addr.house_number,
              'addr:street': addr.road,
              'addr:city': addr.city || addr.town || addr.village,
              'addr:state': addr.state,
              'addr:postcode': addr.postcode,
              'addr:country': addr.country,
            };
            const osmType = String(item.osm_type || 'node').charAt(0);
            const osmId = item.osm_id ? `${osmType}/${item.osm_id}` : '';
            const lat = Number(item.lat);
            const lon = Number(item.lon);
            pushUnique(
              buildRecordFromOsm(osmId, tags, Number.isFinite(lat) ? lat : undefined, Number.isFinite(lon) ? lon : undefined, rule.label, 'Nominatim'),
              cityBounds
            );
          }
        })
        .catch(() => {})
    );

    await Promise.allSettled(wavePromises);
    sectorsScanned++;

    if (records.length < targetLimit && cells.length > 0 && (await waitWhilePaused(getControlState))) {
      const seenPlaceIds: string[] = [];
      const maxSectorsToRun = Math.min(cells.length, targetLimit <= 250 ? 6 : targetLimit <= 1000 ? 16 : 36);
      for (let idx = 0; idx < maxSectorsToRun; idx++) {
        if (!(await waitWhilePaused(getControlState))) break;
        if (records.length >= targetLimit) break;
        const c = cells[idx];
        const term = rule.nominatimTerms[idx % rule.nominatimTerms.length] || parsed.categoryKeyword;
        sectorsScanned++;
        emit(`Stage 2: Sweeping sector ${idx + 1}/${maxSectorsToRun} (${term})...`);
        const exclParam = seenPlaceIds.length ? `&exclude_place_ids=${seenPlaceIds.slice(-150).join(',')}` : '';
        try {
          const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&extratags=1&bounded=1&viewbox=${c.west.toFixed(5)},${c.north.toFixed(5)},${c.east.toFixed(5)},${c.south.toFixed(5)}&limit=40&q=${encodeURIComponent(term)}${exclParam}`;
          const r = await fetch(url);
          if (r.ok) {
            const arr = (await r.json()) as Array<Record<string, unknown>>;
            for (const item of arr) {
              if (item.place_id) seenPlaceIds.push(String(item.place_id));
              const addr = (item.address || {}) as Record<string, string>;
              const extra = (item.extratags || {}) as Record<string, string>;
              const tags: Record<string, string | undefined> = {
                name: String(item.name || String(item.display_name || '').split(',')[0] || ''),
                phone: extra.phone || extra['contact:phone'],
                website: extra.website || extra['contact:website'] || extra.url,
                wikidata: extra.wikidata,
                'addr:housenumber': addr.house_number,
                'addr:street': addr.road,
                'addr:city': addr.city || addr.town || addr.village,
                'addr:state': addr.state,
                'addr:postcode': addr.postcode,
                'addr:country': addr.country,
              };
              const osmType = String(item.osm_type || 'node').charAt(0);
              const osmId = item.osm_id ? `${osmType}/${item.osm_id}` : '';
              const lat = Number(item.lat);
              const lon = Number(item.lon);
              pushUnique(
                buildRecordFromOsm(osmId, tags, Number.isFinite(lat) ? lat : undefined, Number.isFinite(lon) ? lon : undefined, rule.label, 'Nominatim'),
                cityBounds
              );
            }
          }
        } catch {
          // continue next sector
        }
        await sleep(320);
      }
    }

    const hydrateTargets = records.filter(
      (r) => (!r.phoneNumber || !r.websiteUrl) && r.osmId && /^(n|w|r|node|way|relation)\/\d+$/i.test(r.osmId)
    );
    if (hydrateTargets.length > 0 && (await waitWhilePaused(getControlState))) {
      emit(`Stage 3: Hydrating phone/website details for ${hydrateTargets.length} records...`, 82);
      for (let i = 0; i < Math.min(hydrateTargets.length, 200); i += 50) {
        const chunk = hydrateTargets.slice(i, i + 50);
        const osmParam = chunk
          .map((r) => {
            const [t, id] = r.osmId!.split('/');
            return `${t.charAt(0).toUpperCase()}${id}`;
          })
          .join(',');
        try {
          const r = await fetch(
            `https://nominatim.openstreetmap.org/lookup?osm_ids=${osmParam}&format=jsonv2&extratags=1&addressdetails=1`
          );
          if (r.ok) {
            const arr = (await r.json()) as Array<Record<string, unknown>>;
            const byId = new Map<string, Record<string, unknown>>();
            for (const item of arr) {
              const t = String(item.osm_type || 'n').charAt(0).toUpperCase();
              byId.set(`${t}${item.osm_id}`, item);
            }
            for (const rec of chunk) {
              const [t, id] = rec.osmId!.split('/');
              const hit = byId.get(`${t.charAt(0).toUpperCase()}${id}`);
              if (!hit) continue;
              const extra = (hit.extratags || {}) as Record<string, string>;
              const addr = (hit.address || {}) as Record<string, string>;
              const osmSrc = `https://www.openstreetmap.org/${t.startsWith('w') ? 'way' : t.startsWith('r') ? 'relation' : 'node'}/${id}`;
              if (!rec.phoneNumber && (extra.phone || extra['contact:phone'])) {
                rec.phoneNumber = normStr(extra.phone || extra['contact:phone'] || '');
                rec.phoneSourceUrl = osmSrc;
                rec.phoneVerificationStatus = 'Unverified';
              }
              if (!rec.websiteUrl && (extra.website || extra['contact:website'] || extra.url)) {
                const clean = cleanHttpUrl(extra.website || extra['contact:website'] || extra.url || '');
                if (clean) {
                  rec.websiteUrl = clean;
                  rec.websiteDomain = extractDomainHost(clean);
                  rec.websiteSourceUrl = osmSrc;
                  rec.websiteVerificationStatus = 'Unverified';
                  if (rec.socialExtractionStatus === 'No Website') rec.socialExtractionStatus = 'Pending';
                }
              }
              if (!rec.city && (addr.city || addr.town || addr.village)) rec.city = normStr(addr.city || addr.town || addr.village);
              if (!rec.state && addr.state) rec.state = normStr(addr.state);
              if (!rec.zipCode && addr.postcode) rec.zipCode = normStr(addr.postcode);
              if (!rec.country && addr.country) rec.country = normStr(addr.country);
              if (!rec.wikidata && extra.wikidata) rec.wikidata = normStr(extra.wikidata);
            }
          }
        } catch {
          // ignore
        }
      }
    }

    if (records.some((r) => r.wikidata) && (await waitWhilePaused(getControlState))) {
      emit('Stage 4: Enriching official websites & CID links via Wikidata...', 92);
      await enrichWithWikidata(records);
    }
    sectorsScanned++;
  }

  // Stage 5: Deep Phone Number & Official Website Recovery for any incomplete rows
  const shouldEnrichContacts = config.autoEnrichContacts !== false;
  const incompleteCount = records.filter((r) => !r.phoneNumber || !r.websiteUrl).length;
  if (shouldEnrichContacts && incompleteCount > 0 && (await waitWhilePaused(getControlState))) {
    emit(`Recovering missing phone numbers & websites for ${Math.min(incompleteCount, 120)} row(s)...`, 90);
    const enriched = await enrichMissingPhonesAndWebsites(records, {
      usePlacesFallback: mode === 'places',
      customApiKey,
      proxyBaseUrl,
      getControlState,
      maxItems: 120,
      onBatchUpdate: (updated, done, total) => {
        const st = computeStats(updated);
        onProgress?.({
          phase: `Enriching missing phone/website (${done}/${total}) — ${st.withPhone}/${updated.length} phones • ${st.withWebsite}/${updated.length} sites`,
          foundCount: updated.length,
          withPhone: st.withPhone,
          withWebsite: st.withWebsite,
          withSocials: st.withSocials,
          duplicatesRemoved,
          sectorsScanned,
          totalSectors,
          targetLimit,
          pct: 90 + Math.round((done / Math.max(1, total)) * 9),
          records: [...updated],
        });
      },
    });
    records.length = 0;
    records.push(...enriched);
  }

  const finalStats = computeStats(records);
  onProgress?.({
    phase:
      records.length > 0
        ? `Done — ${records.length} business(es): ${finalStats.withPhone} phone(s), ${finalStats.withWebsite} website(s).`
        : 'Completed — No matching businesses found for this query.',
    foundCount: records.length,
    withPhone: finalStats.withPhone,
    withWebsite: finalStats.withWebsite,
    withSocials: finalStats.withSocials,
    duplicatesRemoved,
    sectorsScanned,
    totalSectors,
    targetLimit,
    pct: 100,
    records: [...records],
  });

  return records;
}

/**
 * Multi-stage contact recovery engine: calls SSRF-safe /api/gmaps/enrich-contacts
 * to recover missing Phone Numbers and Official Websites via website contact-page crawl,
 * Google Places API (in ai Mode), and public web search snippets.
 * Never overwrites existing verified phone/website values with blanks.
 */
export async function enrichMissingPhonesAndWebsites(
  records: GmapsBusinessRecord[],
  options?: {
    usePlacesFallback?: boolean;
    customApiKey?: string;
    proxyBaseUrl?: string;
    maxItems?: number;
    getControlState?: () => 'running' | 'paused' | 'stopped';
    onBatchUpdate?: (updated: GmapsBusinessRecord[], done: number, total: number) => void;
  }
): Promise<GmapsBusinessRecord[]> {
  const maxItems = options?.maxItems ?? 120;
  const working = records.map((r) => ({ ...r }));
  const targets = working.filter((r) => !r.phoneNumber || !r.websiteUrl).slice(0, maxItems);
  if (targets.length === 0) return working;

  const batchSize = 8;
  let processed = 0;
  const endpoint = apiUrl(options?.proxyBaseUrl, '/api/gmaps/enrich-contacts');

  for (let i = 0; i < targets.length; i += batchSize) {
    if (!(await waitWhilePaused(options?.getControlState))) break;
    const batch = targets.slice(i, i + batchSize);
    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          usePlacesFallback: Boolean(options?.usePlacesFallback),
          customApiKey: options?.customApiKey || undefined,
          items: batch.map((b) => ({
            businessId: b.businessId,
            businessName: b.businessName,
            city: b.city,
            state: b.state,
            country: b.country,
            address: b.address,
            phoneNumber: b.phoneNumber,
            websiteUrl: b.websiteUrl,
          })),
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as {
          ok?: boolean;
          results?: Array<{
            businessId: string;
            phoneNumber?: string;
            phoneSourceUrl?: string;
            phoneVerificationStatus?: VerificationStatus;
            websiteUrl?: string;
            websiteSourceUrl?: string;
            websiteVerificationStatus?: VerificationStatus;
            rating?: string;
            reviewCount?: string;
          }>;
        };
        const byId = new Map((data.results || []).map((r) => [r.businessId, r]));
        for (const rec of working) {
          const hit = byId.get(rec.businessId);
          if (!hit) continue;
          if (!rec.phoneNumber && hit.phoneNumber) {
            rec.phoneNumber = hit.phoneNumber;
            rec.phoneSourceUrl = hit.phoneSourceUrl || rec.phoneSourceUrl;
            rec.phoneVerificationStatus = hit.phoneVerificationStatus || 'Unverified';
          }
          if (!rec.websiteUrl && hit.websiteUrl) {
            const clean = cleanHttpUrl(hit.websiteUrl);
            if (clean) {
              rec.websiteUrl = clean;
              rec.websiteDomain = extractDomainHost(clean);
              rec.websiteSourceUrl = hit.websiteSourceUrl || rec.websiteSourceUrl;
              rec.websiteVerificationStatus = hit.websiteVerificationStatus || 'Unverified';
              if (rec.socialExtractionStatus === 'No Website') rec.socialExtractionStatus = 'Pending';
            }
          }
          if (!rec.rating && hit.rating) rec.rating = hit.rating;
          if (!rec.reviewCount && hit.reviewCount) rec.reviewCount = hit.reviewCount;
        }
      }
    } catch {
      // keep existing records safely and continue next batch
    }
    processed = Math.min(targets.length, i + batch.length);
    options?.onBatchUpdate?.(dedupeGmapsRecords(working).records, processed, targets.length);
  }

  return dedupeGmapsRecords(working).records;
}

/**
 * Exact 23-column row serializer (One Business = One Row).
 */
export function recordsToExportRows(records: GmapsBusinessRecord[]): Array<Array<string>> {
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

export function exportGmapsToXlsx(filename: string, records: GmapsBusinessRecord[]): void {
  const rows = recordsToExportRows(records);
  downloadXlsxFile(filename, 'Google Maps Master Data', GMAPS_EXPORT_HEADERS, rows, {
    autoWidth: true,
    styledHeader: true,
    hyperlinkColumns: GMAPS_HYPERLINK_COL_INDICES,
    minColWidth: 14,
    maxColWidth: 52,
  });
}

export function exportGmapsToCsv(records: GmapsBusinessRecord[]): string {
  return buildCsvString(GMAPS_EXPORT_HEADERS, recordsToExportRows(records));
}

export function exportGmapsToTsv(records: GmapsBusinessRecord[]): string {
  const clean = (s: string) => String(s || '').replace(/[\t\r\n]+/g, ' ').trim();
  const lines = [GMAPS_EXPORT_HEADERS.map(clean).join('\t')];
  for (const row of recordsToExportRows(records)) {
    lines.push(row.map(clean).join('\t'));
  }
  return lines.join('\n');
}

/**
 * JSON Export: One object per business with exact 23 fields & 4 separate social properties ONLY.
 */
export function exportGmapsToJson(records: GmapsBusinessRecord[]): string {
  const payload = records.map((r) => ({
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
  }));
  return JSON.stringify(payload, null, 2);
}
