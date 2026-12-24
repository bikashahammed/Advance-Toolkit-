import { sanitizePureAddress } from './advancedCrawlers.ts';

export interface BizFieldResult {
  value: string;
  found: boolean;
  sourceLabel: string;
  sourceUrl: string;
  verified: boolean;
}

export interface BizExtractionResult {
  inputUrl: string;
  inputType: 'website' | 'google-maps' | 'google-maps-short' | 'invalid';
  extractedAt: string;
  fields: {
    companyName: BizFieldResult;
    officialWebsite: BizFieldResult;
    businessAddress: BizFieldResult;
    phoneNumber: BizFieldResult;
    businessEmail: BizFieldResult;
    professionalEmail: BizFieldResult;
    businessLinkedIn: BizFieldResult;
    professionalLinkedIn: BizFieldResult;
    facebook: BizFieldResult;
    instagram: BizFieldResult;
    twitterX: BizFieldResult;
  };
  emailsCollected: Array<{ value: string; kind: 'business' | 'professional'; sourceLabel: string; sourceUrl: string; verified: boolean }>;
  socialLinksCollected: Array<{ platform: string; value: string; sourceLabel: string; sourceUrl: string; verified: boolean }>;
  scannedPages: string[];
  warnings: string[];
}

export type BizFieldKey = keyof BizExtractionResult['fields'];

export const BIZ_FIELD_DEFS: Array<{
  key: BizFieldKey;
  label: string;
  copyLabel: string;
  isUrl: boolean;
}> = [
  { key: 'companyName', label: 'Company Name', copyLabel: 'Company Name', isUrl: false },
  { key: 'officialWebsite', label: 'Official Website', copyLabel: 'Website', isUrl: true },
  { key: 'businessAddress', label: 'Business Address', copyLabel: 'Address', isUrl: false },
  { key: 'phoneNumber', label: 'Phone Number', copyLabel: 'Phone', isUrl: false },
  { key: 'businessEmail', label: 'Business Email', copyLabel: 'Business Email', isUrl: false },
  { key: 'professionalEmail', label: 'Public Professional Email', copyLabel: 'Public Professional Email', isUrl: false },
  { key: 'businessLinkedIn', label: 'Business LinkedIn', copyLabel: 'Business LinkedIn', isUrl: true },
  { key: 'professionalLinkedIn', label: 'Professional LinkedIn Profile', copyLabel: 'Professional LinkedIn', isUrl: true },
  { key: 'facebook', label: 'Facebook', copyLabel: 'Facebook', isUrl: true },
  { key: 'instagram', label: 'Instagram', copyLabel: 'Instagram', isUrl: true },
  { key: 'twitterX', label: 'Twitter / X', copyLabel: 'Twitter / X', isUrl: true },
];

export function decodeHtmlEntities(str: string): string {
  if (!str) return '';
  return String(str)
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&#x2F;/gi, '/')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n > 0 && n < 65536 ? String.fromCharCode(n) : '';
    });
}

export function stripHtmlTags(html: string): string {
  return decodeHtmlEntities(
    String(html || '')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeUrlInput(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

export function isPublicHttpUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    if (
      h === 'localhost' ||
      h === '127.0.0.1' ||
      h === '0.0.0.0' ||
      h === '::1' ||
      h.endsWith('.local') ||
      h.endsWith('.internal') ||
      h.startsWith('10.') ||
      h.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(h) ||
      h.startsWith('169.254.')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function detectBusinessInputType(rawUrl: string): {
  valid: boolean;
  type: 'website' | 'google-maps' | 'google-maps-short' | 'invalid';
  label: string;
  normalizedUrl: string;
} {
  const norm = normalizeUrlInput(rawUrl);
  if (!isPublicHttpUrl(norm)) {
    return { valid: false, type: 'invalid', label: 'Invalid URL', normalizedUrl: norm };
  }
  try {
    const u = new URL(norm);
    const h = u.hostname.toLowerCase().replace(/^www\./, '');
    const p = u.pathname.toLowerCase();
    if (h === 'maps.app.goo.gl' || (h === 'goo.gl' && p.startsWith('/maps'))) {
      return { valid: true, type: 'google-maps-short', label: 'Google Maps Share / Short URL', normalizedUrl: norm };
    }
    if (
      h === 'maps.google.com' ||
      h.startsWith('maps.google.') ||
      ((h === 'google.com' || /^google\.[a-z.]{2,6}$/.test(h)) && (p.startsWith('/maps') || u.searchParams.has('cid')))
    ) {
      return { valid: true, type: 'google-maps', label: 'Google Maps Business URL', normalizedUrl: norm };
    }
    return { valid: true, type: 'website', label: 'Company Website URL', normalizedUrl: norm };
  } catch {
    return { valid: false, type: 'invalid', label: 'Invalid URL', normalizedUrl: norm };
  }
}

export function parseBizBulkUrls(rawInput: string, maxItems = 45): Array<{
  raw: string;
  valid: boolean;
  type: 'website' | 'google-maps' | 'google-maps-short' | 'invalid';
  label: string;
  normalizedUrl: string;
}> {
  const lines = String(rawInput || '')
    .split(/[\r\n\t]+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const tokens: string[] = [];
  for (const line of lines) {
    const isMapsLine = /google\.[a-z.]+\/maps|maps\.google\.|maps\.app\.goo\.gl|goo\.gl\/maps/i.test(line);
    if (isMapsLine) {
      // Split only if multiple http(s) URLs appear on the same line, preserving lat,lng commas inside Maps URLs
      const parts = line.split(/\s+(?=https?:\/\/)/i).map((p) => p.trim()).filter(Boolean);
      tokens.push(...parts);
    } else if (/[,;\s]/.test(line)) {
      const parts = line
        .split(/[\s,;]+/)
        .map((p) => p.trim())
        .filter(Boolean);
      if (parts.length > 1 && parts.every((p) => /^(?:https?:\/\/)?[a-z0-9][a-z0-9.-]*\.[a-z]{2,}(?:\/[^\s]*)?$/i.test(p))) {
        tokens.push(...parts);
      } else {
        tokens.push(line);
      }
    } else {
      tokens.push(line);
    }
  }

  const seen = new Set<string>();
  const out: Array<{
    raw: string;
    valid: boolean;
    type: 'website' | 'google-maps' | 'google-maps-short' | 'invalid';
    label: string;
    normalizedUrl: string;
  }> = [];

  for (const t of tokens) {
    const detected = detectBusinessInputType(t);
    const key = (detected.normalizedUrl || t).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ raw: t, ...detected });
    if (out.length >= maxItems) break;
  }
  return out;
}

export function extractGoogleMapsQueryFromUrl(rawUrl: string): {
  query: string;
  coordinates: { lat: number; lng: number } | null;
  cid: string;
  ftid: string;
  placeId: string;
} {
  try {
    const u = new URL(rawUrl);
    const placeMatch = u.pathname.match(/\/maps\/place\/([^/]+)/i);
    let placeName = '';
    if (placeMatch && placeMatch[1]) {
      placeName = decodeURIComponent(placeMatch[1].replace(/\+/g, ' ')).trim();
    }
    const searchMatch = u.pathname.match(/\/maps\/search\/([^/@]+)/i);
    let searchName = '';
    if (searchMatch && searchMatch[1] && searchMatch[1].toLowerCase() !== 'api=1') {
      searchName = decodeURIComponent(searchMatch[1].replace(/\+/g, ' ')).trim();
    }
    const qParam = u.searchParams.get('q') || u.searchParams.get('query') || '';
    const cleanedQ = /^place_id:/i.test(qParam) || /^-?\d+\.\d+\s*,\s*-?\d+\.\d+$/.test(qParam.trim()) ? '' : qParam.trim();

    // Prefer exact pin coordinates (!3dlat!4dlng) over viewport center (@lat,lng)
    const pinCoordMatch = u.href.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
    const viewCoordMatch = u.href.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    const coordMatch = pinCoordMatch || viewCoordMatch;

    const cid = u.searchParams.get('cid') || '';
    const ftidMatch = u.href.match(/!1s(0x[0-9a-f]+:0x[0-9a-f]+)/i);
    const ftid = u.searchParams.get('ftid') || (ftidMatch ? ftidMatch[1] : '');
    const placeIdMatch = u.href.match(/!19s(ChIJ[A-Za-z0-9_-]+)/);
    const placeId = u.searchParams.get('query_place_id') || (placeIdMatch ? placeIdMatch[1] : '');

    return {
      query: placeName || searchName || cleanedQ || '',
      coordinates: coordMatch ? { lat: Number(coordMatch[1]), lng: Number(coordMatch[2]) } : null,
      cid,
      ftid,
      placeId,
    };
  } catch {
    return { query: '', coordinates: null, cid: '', ftid: '', placeId: '' };
  }
}

export interface ParsedMapsPlace {
  name: string;
  address: string;
  website: string;
  phone: string;
  ftid: string;
  placeId: string;
  coordinates: { lat: number; lng: number } | null;
  socialLinks: Array<{ platform: 'businessLinkedIn' | 'professionalLinkedIn' | 'facebook' | 'instagram' | 'twitterX'; url: string }>;
  emails: string[];
}

const EXCLUDED_MAPS_WEBSITE_HOSTS =
  /^(?:www\.)?(?:schema\.org|w3\.org|xmlns\.com|purl\.org|ogp\.me|apache\.org|opensource\.org|creativecommons\.org|mozilla\.org|chromium\.org|whatwg\.org|ietf\.org|unicode\.org|github\.com|goo\.gl)$/i;

export function isExcludedMapsWebsiteHost(host: string): boolean {
  const h = String(host || '').toLowerCase().replace(/^www\./, '');
  if (!h) return true;
  return (
    EXCLUDED_MAPS_WEBSITE_HOSTS.test(h) ||
    h.endsWith('.schema.org') ||
    h.endsWith('.w3.org') ||
    /(^|\.)(google|gstatic|googleapis|ggpht|googleusercontent|googletagmanager|googlesyndication|doubleclick)\./i.test(h) ||
    /(^|\.)(facebook|fb|linkedin|instagram|twitter|x|youtube|youtu|apple|android)\./i.test(h)
  );
}

export function unwrapGoogleRedirectUrl(rawUrl: string): string {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  try {
    const resolved = s.startsWith('/') ? new URL(s, 'https://www.google.com') : new URL(s);
    if (resolved.hostname.toLowerCase().includes('google.') && resolved.pathname === '/url') {
      const q = resolved.searchParams.get('q') || resolved.searchParams.get('url') || '';
      if (q) return q.trim();
    }
    if (resolved.hostname.toLowerCase() === 'consent.google.com') {
      const cont = resolved.searchParams.get('continue') || '';
      if (cont) return cont.trim();
    }
    return resolved.toString();
  } catch {
    return s;
  }
}

export function parseGoogleMapsXssiJson(rawText: string): unknown | null {
  try {
    const cleaned = String(rawText || '').replace(/^\)\]\}'\s*\n?/, '').trim();
    if (!cleaned || (!cleaned.startsWith('[') && !cleaned.startsWith('{'))) return null;
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
}

export function extractMapsPreloadUrlsFromHtml(html: string): { previewUrls: string[]; embeddedJsonPayloads: unknown[] } {
  const previewUrls: string[] = [];
  const seenPreview = new Set<string>();
  const matches = html.matchAll(/\/maps\/preview\/place\?[^"'\s<>\\]+/gi);
  for (const m of matches) {
    const decoded = decodeHtmlEntities(m[0]).replace(/\\u0026/gi, '&').replace(/\\u003d/gi, '=');
    try {
      const u = new URL(decoded, 'https://www.google.com');
      u.searchParams.set('hl', 'en');
      const full = u.toString();
      if (!seenPreview.has(full)) {
        seenPreview.add(full);
        previewUrls.push(full);
      }
    } catch {
      // ignore invalid preview URL
    }
  }

  const embeddedJsonPayloads: unknown[] = [];
  const initMatch = html.match(/window\.APP_INITIALIZATION_STATE\s*=\s*(\[[\s\S]*?\]);\s*(?:window\.|<\/script>)/i);
  if (initMatch && initMatch[1]) {
    try {
      const initArr = JSON.parse(initMatch[1]);
      embeddedJsonPayloads.push(initArr);
      const walkStr = (node: unknown, depth = 0) => {
        if (depth > 4) return;
        if (typeof node === 'string' && node.startsWith(")]}'")) {
          const parsed = parseGoogleMapsXssiJson(node);
          if (parsed) embeddedJsonPayloads.push(parsed);
        } else if (Array.isArray(node)) {
          for (const child of node) walkStr(child, depth + 1);
        }
      };
      walkStr(initArr, 0);
    } catch {
      // ignore malformed APP_INITIALIZATION_STATE
    }
  }

  return { previewUrls, embeddedJsonPayloads };
}

function extractPhoneFromMapsField(field178: unknown): string {
  let found = '';
  const walk = (node: unknown, depth = 0) => {
    if (found || depth > 5 || !node) return;
    if (typeof node === 'string') {
      const s = node.trim();
      if (/^tel:/i.test(s) || /^\+?\d[\d\s().\-]{6,18}\d$/.test(s)) {
        const norm = normalizePhoneDisplay(s);
        if (norm) found = norm;
      }
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) walk(item, depth + 1);
    }
  };
  walk(field178, 0);
  return found;
}

function collectSocialsAndEmailsFromMapsNode(node: unknown): {
  socialLinks: ParsedMapsPlace['socialLinks'];
  emails: string[];
} {
  const socialLinks: ParsedMapsPlace['socialLinks'] = [];
  const seenSocial = new Set<string>();
  const emails: string[] = [];
  const seenEmail = new Set<string>();

  const walk = (val: unknown, depth = 0) => {
    if (depth > 8 || val == null) return;
    if (typeof val === 'string') {
      if (val.includes('http://') || val.includes('https://')) {
        const urlMatches = val.match(/https?:\/\/[^\s"'<>\\]+/gi) || [];
        for (const rawU of urlMatches) {
          const unwrapped = unwrapGoogleRedirectUrl(rawU);
          const social = normalizeAndClassifySocialLink(unwrapped, 'https://www.google.com');
          if (social && !seenSocial.has(social.url)) {
            seenSocial.add(social.url);
            socialLinks.push(social);
          }
        }
      }
      if (val.includes('@') && val.length < 160 && !/google\.com|gstatic\.com|googleusercontent/i.test(val)) {
        const emMatches = val.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,12}\b/g) || [];
        for (const em of emMatches) {
          const clean = em.toLowerCase();
          if (isValidBusinessEmail(clean) && !seenEmail.has(clean)) {
            seenEmail.add(clean);
            emails.push(clean);
          }
        }
      }
      return;
    }
    if (Array.isArray(val)) {
      for (const item of val) walk(item, depth + 1);
    }
  };

  walk(node, 0);
  return { socialLinks, emails };
}

function nodeToParsedMapsPlace(node: unknown[]): ParsedMapsPlace | null {
  const name = typeof node[11] === 'string' ? node[11].trim() : '';
  if (!name) return null;

  let address = '';
  if (typeof node[39] === 'string' && node[39].trim()) {
    address = node[39].trim();
  } else if (Array.isArray(node[2])) {
    const parts = node[2].map((p) => (typeof p === 'string' ? p.trim() : '')).filter(Boolean);
    if (parts.length) address = parts.join(', ');
  }
  if (!address && typeof node[18] === 'string' && node[18].trim()) {
    const raw18 = node[18].trim();
    address = raw18.toLowerCase().startsWith(`${name.toLowerCase()},`)
      ? raw18.slice(name.length + 1).trim()
      : raw18;
  }

  let website = '';
  if (Array.isArray(node[7]) && typeof node[7][0] === 'string') {
    const cand = unwrapGoogleRedirectUrl(node[7][0]);
    if (isPublicHttpUrl(cand)) {
      try {
        const h = new URL(cand).hostname;
        if (!isExcludedMapsWebsiteHost(h)) website = cand;
      } catch {
        // ignore invalid url
      }
    }
  }

  const phone = extractPhoneFromMapsField(node[178]);
  const ftid = typeof node[10] === 'string' ? node[10] : '';
  const placeId = typeof node[78] === 'string' ? node[78] : '';

  let coordinates: { lat: number; lng: number } | null = null;
  if (Array.isArray(node[9]) && typeof node[9][2] === 'number' && typeof node[9][3] === 'number') {
    coordinates = { lat: node[9][2], lng: node[9][3] };
  }

  const { socialLinks, emails } = collectSocialsAndEmailsFromMapsNode(node);

  return {
    name,
    address,
    website,
    phone,
    ftid,
    placeId,
    coordinates,
    socialLinks,
    emails,
  };
}

export function extractPlacesFromMapsJson(data: unknown): ParsedMapsPlace[] {
  const places: ParsedMapsPlace[] = [];
  const seenKeys = new Set<string>();

  const tryPush = (node: unknown) => {
    if (!Array.isArray(node) || node.length <= 40 || typeof node[11] !== 'string') return false;
    if (
      typeof node[39] === 'string' ||
      Array.isArray(node[2]) ||
      Array.isArray(node[7]) ||
      Array.isArray(node[178]) ||
      typeof node[10] === 'string'
    ) {
      const parsed = nodeToParsedMapsPlace(node);
      if (parsed) {
        const key = `${parsed.ftid || parsed.name.toLowerCase()}|${parsed.address.toLowerCase()}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          places.push(parsed);
        }
        return true;
      }
    }
    return false;
  };

  if (Array.isArray(data) && Array.isArray(data[6])) {
    tryPush(data[6]);
  }

  const walk = (node: unknown, depth = 0) => {
    if (depth > 8 || !Array.isArray(node)) return;
    if (tryPush(node)) return;
    for (const child of node) {
      if (Array.isArray(child)) walk(child, depth + 1);
    }
  };
  walk(data, 0);
  return places;
}

export function pickBestMapsPlaceMatch(
  places: ParsedMapsPlace[],
  query = '',
  coordinates: { lat: number; lng: number } | null = null,
  ftid = ''
): ParsedMapsPlace | null {
  if (!places.length) return null;
  if (ftid) {
    const exactFtid = places.find((p) => p.ftid && p.ftid.toLowerCase() === ftid.toLowerCase());
    if (exactFtid) return exactFtid;
  }
  const qTokens = query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1);

  let best = places[0];
  let bestScore = -1;
  for (const p of places) {
    let score = 0;
    const nLow = p.name.toLowerCase();
    if (qTokens.length) {
      const hits = qTokens.filter((t) => nLow.includes(t) || p.address.toLowerCase().includes(t)).length;
      score += Math.round((hits / qTokens.length) * 100);
    }
    if (coordinates && p.coordinates) {
      const dist = Math.hypot(p.coordinates.lat - coordinates.lat, p.coordinates.lng - coordinates.lng);
      if (dist < 0.005) score += 60;
      else if (dist < 0.03) score += 35;
      else if (dist < 0.2) score += 10;
    }
    if (p.website) score += 20;
    if (p.phone) score += 15;
    if (p.address) score += 15;
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

const INVALID_EMAIL_DOMAINS = new Set([
  'example.com', 'example.org', 'example.net', 'test.com', 'domain.com',
  'yourdomain.com', 'email.com', 'sentry.io', 'sentry.wixpress.com',
  'wixpress.com', 'w3.org', 'schema.org', 'googleapis.com',
]);

const GENERAL_EMAIL_PREFIXES = new Set([
  'info', 'contact', 'hello', 'support', 'help', 'sales', 'office',
  'admin', 'general', 'enquiries', 'inquiries', 'inquiry', 'team',
  'service', 'services', 'care', 'desk', 'mail', 'press', 'media',
  'careers', 'jobs', 'hr', 'billing', 'accounts', 'marketing',
  'business', 'customerservice', 'cs', 'feedback', 'privacy', 'legal',
]);

export function isValidBusinessEmail(rawEmail: string): boolean {
  const email = String(rawEmail || '').trim().toLowerCase();
  if (!email || email.length > 120) return false;
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,12}$/i.test(email)) return false;
  const [local, domain] = email.split('@');
  if (!local || !domain) return false;
  if (INVALID_EMAIL_DOMAINS.has(domain)) return false;
  if (/\.(png|jpg|jpeg|gif|svg|webp|ico|css|js|woff|woff2|pdf)$/i.test(domain)) return false;
  if (/^(noreply|no-reply|donotreply|do-not-reply|mailer-daemon|postmaster|bounce|notifications?)$/i.test(local)) {
    return false;
  }
  return true;
}

export function classifyEmailAddress(email: string, pageUrl = ''): 'business' | 'professional' {
  const lower = email.toLowerCase();
  const local = lower.split('@')[0] || '';
  if (GENERAL_EMAIL_PREFIXES.has(local)) return 'business';
  const path = String(pageUrl || '').toLowerCase();
  if (/^[a-z]+\.[a-z]+$/i.test(local) || (/(\/team|\/about|\/people|\/leadership|\/staff|\/author)/i.test(path) && !GENERAL_EMAIL_PREFIXES.has(local))) {
    return 'professional';
  }
  return 'business';
}

export function normalizePhoneDisplay(raw: string): string | null {
  const cleaned = decodeHtmlEntities(String(raw || ''))
    .replace(/^tel:/i, '')
    .replace(/[^\d+()\-\s.]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return null;
  if (/^(\d)\1+$/.test(digits)) return null;
  return cleaned;
}

const SOCIAL_TRACKING_PARAMS = [
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
  'fbclid', 'gclid', 'igshid', 'mc_cid', 'mc_eid', 'ref', 'ref_src', 'trk', 'si', 's', 't',
];

export function normalizeAndClassifySocialLink(
  rawHref: string,
  baseUrl: string
): { platform: 'businessLinkedIn' | 'professionalLinkedIn' | 'facebook' | 'instagram' | 'twitterX'; url: string } | null {
  try {
    const resolved = new URL(decodeHtmlEntities(rawHref), baseUrl);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return null;
    const host = resolved.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
    const path = resolved.pathname.replace(/\/+$/, '');
    const lowerFull = resolved.href.toLowerCase();

    for (const p of SOCIAL_TRACKING_PARAMS) {
      resolved.searchParams.delete(p);
    }

    if (host === 'linkedin.com' || host.endsWith('.linkedin.com')) {
      if (!path || path === '/' || /\/(shareArticle|sharing|feed|jobs|learning|signup|login)/i.test(path)) {
        return null;
      }
      if (/^\/(company|school|showcase)\/[^/]+/i.test(path)) {
        return { platform: 'businessLinkedIn', url: `https://www.linkedin.com${path}` };
      }
      if (/^\/(in|pub)\/[^/]+/i.test(path)) {
        return { platform: 'professionalLinkedIn', url: `https://www.linkedin.com${path}` };
      }
      return null;
    }

    if (host === 'facebook.com' || host === 'fb.com') {
      if (
        !path ||
        /^\/(sharer|share|dialog|plugins|tr|watch|marketplace|gaming|groups\/?$|events\/?$|help|policies|privacy|legal|login)/i.test(path) ||
        lowerFull.includes('sharer.php')
      ) {
        return null;
      }
      if (path === '/profile.php') {
        const id = resolved.searchParams.get('id');
        if (!id) return null;
        return { platform: 'facebook', url: `https://www.facebook.com/profile.php?id=${encodeURIComponent(id)}` };
      }
      if (path.length > 1) {
        return { platform: 'facebook', url: `https://www.facebook.com${path}` };
      }
      return null;
    }

    if (host === 'instagram.com' || host === 'instagr.am') {
      if (!path || /^\/(p|reel|stories|explore|accounts|about|developer|legal)/i.test(path)) {
        return null;
      }
      const seg = path.split('/').filter(Boolean)[0];
      if (!seg) return null;
      return { platform: 'instagram', url: `https://www.instagram.com/${seg}/` };
    }

    if (host === 'twitter.com' || host === 'x.com') {
      if (!path || /^\/(intent|share|home|explore|search|i|hashtag|tos|privacy|login|signup)/i.test(path)) {
        return null;
      }
      const seg = path.split('/').filter(Boolean)[0];
      if (!seg || (seg.startsWith('@') && seg.length < 2)) return null;
      const handle = seg.replace(/^@/, '');
      if (/^(home|search|explore|notifications|messages|settings|compose)$/i.test(handle)) return null;
      return { platform: 'twitterX', url: `https://x.com/${handle}` };
    }

    return null;
  } catch {
    return null;
  }
}

export function extractJsonLdEntities(html: string): Array<Record<string, unknown>> {
  const entities: Array<Record<string, unknown>> = [];
  const regex = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(m[1].trim());
      const walk = (node: unknown) => {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) {
          node.forEach(walk);
          return;
        }
        const rec = node as Record<string, unknown>;
        entities.push(rec);
        if (Array.isArray(rec['@graph'])) rec['@graph'].forEach(walk);
        if (rec.mainEntity) walk(rec.mainEntity);
        if (rec.publisher) walk(rec.publisher);
        if (rec.author) walk(rec.author);
      };
      walk(parsed);
    } catch {
      // ignore malformed JSON-LD block
    }
  }
  return entities;
}

export function formatPostalAddress(addr: unknown): string {
  if (!addr) return '';
  if (typeof addr === 'string') return sanitizePureAddress(addr);
  const a = addr as Record<string, unknown>;
  const country = typeof a.addressCountry === 'string'
    ? a.addressCountry
    : (a.addressCountry as Record<string, unknown> | undefined)?.name;
  const parts = [
    a.streetAddress,
    a.addressLocality,
    [a.addressRegion, a.postalCode].filter(Boolean).join(' '),
    country,
  ]
    .map((p) => String(p || '').trim())
    .filter(Boolean);
  return sanitizePureAddress(parts.join(', '));
}

function isBusinessSchemaType(typeVal: unknown): boolean {
  const list = Array.isArray(typeVal) ? typeVal : [typeVal];
  return list.some((t) =>
    /^(Organization|LocalBusiness|Corporation|ProfessionalService|Store|Restaurant|MedicalOrganization|EducationalOrganization|LegalService|RealEstateAgent|HomeAndConstructionBusiness|AutoRepair|FinancialService)$/i.test(
      String(t || '')
    )
  );
}

export interface PageBusinessSignals {
  companyNames: Array<{ value: string; sourceLabel: string; sourceUrl: string; verified: boolean }>;
  addresses: Array<{ value: string; sourceLabel: string; sourceUrl: string; verified: boolean }>;
  phones: Array<{ value: string; sourceLabel: string; sourceUrl: string; verified: boolean }>;
  emails: Array<{ value: string; kind: 'business' | 'professional'; sourceLabel: string; sourceUrl: string; verified: boolean }>;
  socials: Record<'businessLinkedIn' | 'professionalLinkedIn' | 'facebook' | 'instagram' | 'twitterX', Array<{ value: string; sourceLabel: string; sourceUrl: string; verified: boolean }>>;
  candidateInternalPages: string[];
}

export function parsePageBusinessSignals(html: string, pageUrl: string, pageLabel = 'Official Website'): PageBusinessSignals {
  const out: PageBusinessSignals = {
    companyNames: [],
    addresses: [],
    phones: [],
    emails: [],
    socials: {
      businessLinkedIn: [],
      professionalLinkedIn: [],
      facebook: [],
      instagram: [],
      twitterX: [],
    },
    candidateInternalPages: [],
  };

  const jsonLd = extractJsonLdEntities(html);
  for (const ent of jsonLd) {
    if (isBusinessSchemaType(ent['@type'])) {
      if (typeof ent.name === 'string' && ent.name.trim()) {
        out.companyNames.push({ value: decodeHtmlEntities(ent.name).trim(), sourceLabel: `${pageLabel} (Schema.org)`, sourceUrl: pageUrl, verified: true });
      }
      if (ent.address) {
        const formatted = formatPostalAddress(ent.address);
        if (formatted && formatted.length > 6) {
          out.addresses.push({ value: formatted, sourceLabel: `${pageLabel} (Schema.org)`, sourceUrl: pageUrl, verified: true });
        }
      }
      if (ent.telephone) {
        const tels = Array.isArray(ent.telephone) ? ent.telephone : [ent.telephone];
        for (const t of tels) {
          const norm = normalizePhoneDisplay(String(t || ''));
          if (norm) out.phones.push({ value: norm, sourceLabel: `${pageLabel} (Schema.org)`, sourceUrl: pageUrl, verified: true });
        }
      }
      if (typeof ent.email === 'string' && isValidBusinessEmail(ent.email)) {
        const clean = ent.email.trim().toLowerCase();
        out.emails.push({ value: clean, kind: classifyEmailAddress(clean, pageUrl), sourceLabel: `${pageLabel} (Schema.org)`, sourceUrl: pageUrl, verified: true });
      }
      if (ent.contactPoint) {
        const cps = Array.isArray(ent.contactPoint) ? ent.contactPoint : [ent.contactPoint];
        for (const cp of cps) {
          const rec = cp as Record<string, unknown>;
          if (typeof rec?.telephone === 'string') {
            const norm = normalizePhoneDisplay(rec.telephone);
            if (norm) out.phones.push({ value: norm, sourceLabel: `${pageLabel} ContactPoint`, sourceUrl: pageUrl, verified: true });
          }
          if (typeof rec?.email === 'string' && isValidBusinessEmail(rec.email)) {
            const clean = rec.email.trim().toLowerCase();
            out.emails.push({ value: clean, kind: classifyEmailAddress(clean, pageUrl), sourceLabel: `${pageLabel} ContactPoint`, sourceUrl: pageUrl, verified: true });
          }
        }
      }
      if (ent.sameAs) {
        const sameList = Array.isArray(ent.sameAs) ? ent.sameAs : [ent.sameAs];
        for (const s of sameList) {
          const social = normalizeAndClassifySocialLink(String(s || ''), pageUrl);
          if (social) {
            out.socials[social.platform].push({ value: social.url, sourceLabel: `${pageLabel} Social Link`, sourceUrl: pageUrl, verified: true });
          }
        }
      }
    } else if (String(ent['@type'] || '').toLowerCase() === 'person') {
      if (typeof ent.email === 'string' && isValidBusinessEmail(ent.email)) {
        const clean = ent.email.trim().toLowerCase();
        out.emails.push({ value: clean, kind: 'professional', sourceLabel: `${pageLabel} Team / Person`, sourceUrl: pageUrl, verified: true });
      }
      if (ent.sameAs) {
        const sameList = Array.isArray(ent.sameAs) ? ent.sameAs : [ent.sameAs];
        for (const s of sameList) {
          const social = normalizeAndClassifySocialLink(String(s || ''), pageUrl);
          if (social && social.platform === 'professionalLinkedIn') {
            out.socials.professionalLinkedIn.push({ value: social.url, sourceLabel: `${pageLabel} Team Profile`, sourceUrl: pageUrl, verified: true });
          }
        }
      }
    }
  }

  const metaSite =
    html.match(/<meta[^>]+(?:property|name)=["'](?:og:site_name|application-name)["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:site_name|application-name)["']/i);
  if (metaSite && metaSite[1]) {
    const val = decodeHtmlEntities(metaSite[1]).trim();
    if (val && val.length < 120) {
      out.companyNames.push({ value: val, sourceLabel: `${pageLabel} Metadata`, sourceUrl: pageUrl, verified: true });
    }
  }

  const metaOgTitle =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i);
  if (metaOgTitle && metaOgTitle[1]) {
    const cleanedOg = decodeHtmlEntities(metaOgTitle[1]).split(/\s+[|\-–—·•:]\s+/)[0].trim();
    if (cleanedOg && cleanedOg.length >= 2 && cleanedOg.length <= 90 && !/^(home|welcome|index)$/i.test(cleanedOg)) {
      out.companyNames.push({ value: cleanedOg, sourceLabel: `${pageLabel} Metadata`, sourceUrl: pageUrl, verified: true });
    }
  }

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (titleMatch && titleMatch[1]) {
    const rawTitle = decodeHtmlEntities(titleMatch[1]).replace(/\s+/g, ' ').trim();
    const cleanedTitle = rawTitle.split(/\s+[|\-–—·•:]\s+/)[0].trim();
    if (cleanedTitle && cleanedTitle.length >= 2 && cleanedTitle.length <= 90 && !/^(home|welcome|index)$/i.test(cleanedTitle)) {
      out.companyNames.push({ value: cleanedTitle, sourceLabel: `${pageLabel} Title`, sourceUrl: pageUrl, verified: true });
    }
  }

  // Microdata itemprop support (streetAddress, telephone, email)
  const itempropAddrMatches = [...html.matchAll(/itemprop=["']streetAddress["'][^>]*>([\s\S]*?)<\/[^>]+>/gi)];
  for (const iam of itempropAddrMatches) {
    const cleanedAddr = sanitizePureAddress(iam[1]);
    if (cleanedAddr && cleanedAddr.length >= 6 && cleanedAddr.length <= 220 && /\d/.test(cleanedAddr)) {
      out.addresses.push({ value: cleanedAddr, sourceLabel: `${pageLabel} (Microdata)`, sourceUrl: pageUrl, verified: true });
    }
  }
  const itempropTelMatches = [...html.matchAll(/itemprop=["']telephone["'][^>]*>([\s\S]*?)<\/[^>]+>/gi)];
  for (const itm of itempropTelMatches) {
    const norm = normalizePhoneDisplay(stripHtmlTags(itm[1]));
    if (norm) out.phones.push({ value: norm, sourceLabel: `${pageLabel} (Microdata)`, sourceUrl: pageUrl, verified: true });
  }
  const itempropEmailMatches = [...html.matchAll(/itemprop=["']email["'][^>]*>([\s\S]*?)<\/[^>]+>/gi)];
  for (const iem of itempropEmailMatches) {
    const emRaw = stripHtmlTags(iem[1]).trim().toLowerCase();
    if (isValidBusinessEmail(emRaw)) {
      out.emails.push({ value: emRaw, kind: classifyEmailAddress(emRaw, pageUrl), sourceLabel: `${pageLabel} (Microdata)`, sourceUrl: pageUrl, verified: true });
    }
  }

  const addrMatches = [...html.matchAll(/<address[^>]*>([\s\S]*?)<\/address>/gi)];
  for (const am of addrMatches) {
    const cleanedAddr = sanitizePureAddress(am[1]);
    if (cleanedAddr && cleanedAddr.length >= 10 && cleanedAddr.length <= 220 && /\d/.test(cleanedAddr)) {
      out.addresses.push({ value: cleanedAddr, sourceLabel: pageLabel, sourceUrl: pageUrl, verified: true });
    }
  }

  let baseOrigin = '';
  try {
    baseOrigin = new URL(pageUrl).origin;
  } catch {
    baseOrigin = '';
  }

  const hrefRegex = /<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let hm: RegExpExecArray | null;
  while ((hm = hrefRegex.exec(html)) !== null) {
    const rawHref = decodeHtmlEntities(hm[1]).trim();
    const anchorText = stripHtmlTags(hm[2]).toLowerCase();
    if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('javascript:')) continue;

    if (/^mailto:/i.test(rawHref)) {
      const emailPart = rawHref.replace(/^mailto:/i, '').split('?')[0].trim().toLowerCase();
      if (isValidBusinessEmail(emailPart)) {
        out.emails.push({
          value: emailPart,
          kind: classifyEmailAddress(emailPart, pageUrl),
          sourceLabel: pageLabel,
          sourceUrl: pageUrl,
          verified: true,
        });
      }
      continue;
    }

    if (/^tel:/i.test(rawHref)) {
      const normPhone = normalizePhoneDisplay(rawHref);
      if (normPhone) {
        out.phones.push({ value: normPhone, sourceLabel: pageLabel, sourceUrl: pageUrl, verified: true });
      }
      continue;
    }

    const social = normalizeAndClassifySocialLink(rawHref, pageUrl);
    if (social) {
      out.socials[social.platform].push({
        value: social.url,
        sourceLabel: `${pageLabel} Social Link`,
        sourceUrl: pageUrl,
        verified: true,
      });
      continue;
    }

    if (baseOrigin) {
      try {
        const u = new URL(rawHref, pageUrl);
        if (u.origin === baseOrigin) {
          const pLower = u.pathname.toLowerCase();
          if (
            /\/(about|about-us|contact|contact-us|company|team|our-team|leadership|people|staff|imprint|connect)/i.test(pLower) ||
            /\b(about|contact|team|company|leadership)\b/i.test(anchorText)
          ) {
            if (!/\.(pdf|jpg|jpeg|png|svg|zip|css|js)$/i.test(pLower) && u.href !== pageUrl) {
              out.candidateInternalPages.push(u.origin + u.pathname);
            }
          }
        }
      } catch {
        // ignore invalid relative URL
      }
    }
  }

  const relMeMatches = html.matchAll(/<link\b[^>]*\brel=["'][^"']*\bme\b[^"']*["'][^>]*\bhref=["']([^"']+)["'][^>]*>/gi);
  for (const rm of relMeMatches) {
    const social = normalizeAndClassifySocialLink(decodeHtmlEntities(rm[1]), pageUrl);
    if (social) {
      out.socials[social.platform].push({
        value: social.url,
        sourceLabel: `${pageLabel} Social Link`,
        sourceUrl: pageUrl,
        verified: true,
      });
    }
  }

  const plainText = stripHtmlTags(html);
  const emailMatches = plainText.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,12}\b/g) || [];
  for (const em of emailMatches) {
    const clean = em.toLowerCase();
    if (isValidBusinessEmail(clean)) {
      out.emails.push({
        value: clean,
        kind: classifyEmailAddress(clean, pageUrl),
        sourceLabel: pageLabel,
        sourceUrl: pageUrl,
        verified: true,
      });
    }
  }

  // Also capture explicit contact emails in JSON hydration props / mailto / data-email attributes
  const structuredEmailMatches = [
    ...html.matchAll(/(?:mailto:|["'](?:contact_?email|email|publicEmail|supportEmail)["']\s*:\s*["']|data-email=["'])([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,12})/gi),
  ];
  for (const sem of structuredEmailMatches) {
    const clean = String(sem[1] || '').trim().toLowerCase();
    if (isValidBusinessEmail(clean)) {
      out.emails.push({
        value: clean,
        kind: classifyEmailAddress(clean, pageUrl),
        sourceLabel: pageLabel,
        sourceUrl: pageUrl,
        verified: true,
      });
    }
  }

  // Fallback for SPA/JSON-hydrated social URLs when not found via standard <a> tags
  const PLATFORM_NOISE_HANDLES = new Set([
    'wix', 'squarespace', 'shopify', 'wordpress', 'webflow', 'godaddy', 'elementor',
    'hubspot', 'google', 'gstatic', 'apple', 'w3c', 'cloudflare', 'yoast', 'stripe',
  ]);
  const rawSocialMatches = html.replace(/\\\//g, '/').match(/https?:\/\/(?:www\.|m\.)?(?:facebook\.com|fb\.com|instagram\.com|linkedin\.com|twitter\.com|x\.com)\/[^\s"'<>\\)]+/gi) || [];
  for (const rawSoc of rawSocialMatches) {
    const social = normalizeAndClassifySocialLink(rawSoc, pageUrl);
    if (!social) continue;
    const handleSeg = new URL(social.url).pathname.split('/').filter(Boolean).pop()?.toLowerCase() || '';
    if (PLATFORM_NOISE_HANDLES.has(handleSeg)) continue;
    if (!out.socials[social.platform].some((existing) => existing.value === social.url)) {
      out.socials[social.platform].push({
        value: social.url,
        sourceLabel: `${pageLabel} Social Link`,
        sourceUrl: pageUrl,
        verified: true,
      });
    }
  }

  const labeledPhoneMatches = [...plainText.matchAll(/(?:phone|tel\.?|telephone|call(?:\s+us)?|mobile|mob\.?|cell|ph\.?|hotline|whatsapp|fax\s*\/\s*tel)\s*[:\-]?\s*(\+?\d[\d\s().\-]{6,18}\d)/gi)];
  for (const pm of labeledPhoneMatches) {
    const norm = normalizePhoneDisplay(pm[1]);
    if (norm) {
      out.phones.push({ value: norm, sourceLabel: pageLabel, sourceUrl: pageUrl, verified: true });
    }
  }

  // Also capture formatted international / parenthesized phone numbers inside <footer> or contact pages
  if (out.phones.length === 0) {
    const footerBlocks = [...html.matchAll(/<footer\b[^>]*>([\s\S]*?)<\/footer>/gi)].map((m) => stripHtmlTags(m[1]));
    const phoneSearchZone = footerBlocks.join(' ') || (/contact|about|legal|impressum/i.test(pageUrl) ? plainText : '');
    const formattedPhoneMatches = phoneSearchZone.match(/(?:\+\d{1,3}[\s.-]?\(?\d{2,4}\)?[\s.-]?\d{3,4}[\s.-]?\d{3,4}|\(\d{3}\)\s*\d{3}[\s.-]\d{4})/g) || [];
    for (const fp of formattedPhoneMatches) {
      const norm = normalizePhoneDisplay(fp);
      if (norm) {
        out.phones.push({ value: norm, sourceLabel: pageLabel, sourceUrl: pageUrl, verified: true });
      }
    }
  }

  // Capture common obfuscated emails like "info [at] domain.com" or "hello(at)domain.com"
  const obfEmailMatches = [...plainText.matchAll(/\b([A-Za-z0-9._%+-]+)\s*(?:\[at\]|\(at\)|\s+at\s+)\s*([A-Za-z0-9.-]+\.[A-Za-z]{2,10})\b/gi)];
  for (const om of obfEmailMatches) {
    const candidate = `${om[1]}@${om[2]}`.toLowerCase();
    if (isValidBusinessEmail(candidate)) {
      out.emails.push({
        value: candidate,
        kind: classifyEmailAddress(candidate, pageUrl),
        sourceLabel: pageLabel,
        sourceUrl: pageUrl,
        verified: true,
      });
    }
  }

  return out;
}

export function classifyPageLabel(urlStr: string): string {
  const p = String(urlStr || '').toLowerCase();
  if (/contact/.test(p)) return 'Official Contact Page';
  if (/about|company/.test(p)) return 'Official About Page';
  if (/team|people|leadership|staff/.test(p)) return 'Official Team Page';
  return 'Official Website';
}

export function isDisallowedByRobots(pathStr: string, disallowedPaths: string[] = []): boolean {
  const p = String(pathStr || '/');
  for (const rule of disallowedPaths) {
    if (!rule) continue;
    if (rule === '/') return true;
    if (p.startsWith(rule)) return true;
  }
  return false;
}

export function buildEmptyStructuredResult(
  inputUrl: string,
  detectedType: 'website' | 'google-maps' | 'google-maps-short' | 'invalid'
): BizExtractionResult {
  const notFound = (): BizFieldResult => ({ value: 'Not Found', found: false, sourceLabel: '', sourceUrl: '', verified: false });
  return {
    inputUrl,
    inputType: detectedType,
    extractedAt: new Date().toISOString(),
    fields: {
      companyName: notFound(),
      officialWebsite: notFound(),
      businessAddress: notFound(),
      phoneNumber: notFound(),
      businessEmail: notFound(),
      professionalEmail: notFound(),
      businessLinkedIn: notFound(),
      professionalLinkedIn: notFound(),
      facebook: notFound(),
      instagram: notFound(),
      twitterX: notFound(),
    },
    emailsCollected: [],
    socialLinksCollected: [],
    scannedPages: [],
    warnings: [],
  };
}

export function stripPlusPhone(val: unknown): string {
  const s = String(val ?? '').trim();
  if (typeof document !== 'undefined' && document.documentElement?.dataset?.stripPlusPhone === 'false') {
    return s;
  }
  return s.replace(/\+/g, '').trim();
}

const sanitizeTsvCell = (v: unknown) =>
  String(v ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim();

export function formatBizCopyAllText(result: BizExtractionResult): string {
  return BIZ_FIELD_DEFS.map((def) => {
    const entry = result.fields[def.key];
    let val = entry && entry.found ? entry.value : 'Not Found';
    if (entry && entry.found && def.key === 'phoneNumber') {
      val = stripPlusPhone(val);
    }
    return `${def.copyLabel}\t${sanitizeTsvCell(val)}`;
  }).join('\n');
}

export function formatBizEmailsCopyText(result: BizExtractionResult): string {
  const seen = new Set<string>();
  const rows: string[] = [];
  if (result.fields.businessEmail.found) {
    const v = sanitizeTsvCell(result.fields.businessEmail.value);
    seen.add(v.toLowerCase());
    rows.push(`Business Email\t${v}`);
  }
  if (result.fields.professionalEmail.found) {
    const v = sanitizeTsvCell(result.fields.professionalEmail.value);
    if (!seen.has(v.toLowerCase())) {
      seen.add(v.toLowerCase());
      rows.push(`Public Professional Email\t${v}`);
    }
  }
  for (const em of result.emailsCollected || []) {
    const v = sanitizeTsvCell(em.value);
    if (v && !seen.has(v.toLowerCase())) {
      seen.add(v.toLowerCase());
      rows.push(`${em.kind === 'professional' ? 'Public Professional Email' : 'Business Email'}\t${v}`);
    }
  }
  return rows.join('\n');
}

export function formatBizSocialsCopyText(result: BizExtractionResult): string {
  const seen = new Set<string>();
  const rows: string[] = [];
  const socialDefs: Array<{ key: 'businessLinkedIn' | 'professionalLinkedIn' | 'facebook' | 'instagram' | 'twitterX'; label: string }> = [
    { key: 'businessLinkedIn', label: 'Business LinkedIn' },
    { key: 'professionalLinkedIn', label: 'Professional LinkedIn' },
    { key: 'facebook', label: 'Facebook' },
    { key: 'instagram', label: 'Instagram' },
    { key: 'twitterX', label: 'Twitter / X' },
  ];
  for (const s of socialDefs) {
    const f = result.fields[s.key];
    if (f?.found) {
      const v = sanitizeTsvCell(f.value);
      seen.add(v.toLowerCase());
      rows.push(`${s.label}\t${v}`);
    }
  }
  for (const item of result.socialLinksCollected || []) {
    const v = sanitizeTsvCell(item.value);
    if (v && !seen.has(v.toLowerCase())) {
      seen.add(v.toLowerCase());
      const labelMatch = socialDefs.find((d) => d.key === item.platform);
      rows.push(`${labelMatch ? labelMatch.label : item.platform}\t${v}`);
    }
  }
  return rows.join('\n');
}

export function formatBizCsvExport(result: BizExtractionResult): string {
  const escape = (v: unknown) => {
    const s = String(v ?? '');
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = ['Field', 'Value', 'Verification Status', 'Source Label', 'Source URL'].map(escape).join(',');
  const rows = BIZ_FIELD_DEFS.map((def) => {
    const entry = result.fields[def.key];
    return [
      def.label,
      entry.found ? entry.value : 'Not Found',
      entry.found ? (entry.verified ? 'Verified' : 'Unverified') : 'Missing',
      entry.sourceLabel || '',
      entry.sourceUrl || '',
    ]
      .map(escape)
      .join(',');
  });
  return [header, ...rows].join('\n');
}

export function formatBizTxtExport(result: BizExtractionResult): string {
  const lines = [
    'Business Information Extractor Report',
    `Input URL: ${result.inputUrl || ''}`,
    `Extracted At: ${result.extractedAt || ''}`,
    '----------------------------------------',
  ];
  for (const def of BIZ_FIELD_DEFS) {
    const entry = result.fields[def.key];
    const val = entry.found ? entry.value : 'Not Found';
    const src = entry.found
      ? entry.verified
        ? `Source: ${entry.sourceLabel || 'Verified'}${entry.sourceUrl ? ` (${entry.sourceUrl})` : ''}`
        : 'Unverified'
      : 'Not Found';
    lines.push(`${def.label}: ${val} [${src}]`);
  }
  lines.push('----------------------------------------');
  lines.push('© 2026 Bikash Ahammed. Advance Toolkit');
  return lines.join('\n');
}

function extractBizHorizontalRow(result: BizExtractionResult): string[] {
  return BIZ_FIELD_DEFS.map((def) => {
    const entry = result.fields[def.key];
    let val = entry && entry.found ? entry.value : 'Not Found';
    if (entry && entry.found && def.key === 'phoneNumber') {
      val = stripPlusPhone(val);
    }
    return sanitizeTsvCell(val);
  });
}

export function formatBizBulkCopyAllText(results: BizExtractionResult[]): string {
  if (!results || results.length === 0) return '';
  if (results.length === 1) return formatBizCopyAllText(results[0]);
  const headers = BIZ_FIELD_DEFS.map((d) => d.copyLabel).join('\t');
  const rows = results.map((res) => extractBizHorizontalRow(res).join('\t'));
  return [headers, ...rows].join('\n');
}

export function formatBizBulkEmailsCopyText(results: BizExtractionResult[]): string {
  if (!results || results.length === 0) return '';
  if (results.length === 1) return formatBizEmailsCopyText(results[0]);
  const seen = new Set<string>();
  const rows: string[] = [];
  for (const res of results) {
    const comp = sanitizeTsvCell(res.fields.companyName.found ? res.fields.companyName.value : res.inputUrl);
    if (res.fields.businessEmail.found) {
      const v = sanitizeTsvCell(res.fields.businessEmail.value);
      if (v && !seen.has(v.toLowerCase())) {
        seen.add(v.toLowerCase());
        rows.push(`${comp}\tBusiness Email\t${v}`);
      }
    }
    if (res.fields.professionalEmail.found) {
      const v = sanitizeTsvCell(res.fields.professionalEmail.value);
      if (v && !seen.has(v.toLowerCase())) {
        seen.add(v.toLowerCase());
        rows.push(`${comp}\tPublic Professional Email\t${v}`);
      }
    }
    for (const em of res.emailsCollected || []) {
      const v = sanitizeTsvCell(em.value);
      if (v && !seen.has(v.toLowerCase())) {
        seen.add(v.toLowerCase());
        rows.push(`${comp}\t${em.kind === 'professional' ? 'Public Professional Email' : 'Business Email'}\t${v}`);
      }
    }
  }
  return rows.join('\n');
}

export function formatBizBulkSocialsCopyText(results: BizExtractionResult[]): string {
  if (!results || results.length === 0) return '';
  if (results.length === 1) return formatBizSocialsCopyText(results[0]);
  const seen = new Set<string>();
  const rows: string[] = [];
  const socialDefs: Array<{ key: 'businessLinkedIn' | 'professionalLinkedIn' | 'facebook' | 'instagram' | 'twitterX'; label: string }> = [
    { key: 'businessLinkedIn', label: 'Business LinkedIn' },
    { key: 'professionalLinkedIn', label: 'Professional LinkedIn' },
    { key: 'facebook', label: 'Facebook' },
    { key: 'instagram', label: 'Instagram' },
    { key: 'twitterX', label: 'Twitter / X' },
  ];
  for (const res of results) {
    const comp = sanitizeTsvCell(res.fields.companyName.found ? res.fields.companyName.value : res.inputUrl);
    for (const s of socialDefs) {
      const f = res.fields[s.key];
      if (f?.found) {
        const v = sanitizeTsvCell(f.value);
        if (v && !seen.has(v.toLowerCase())) {
          seen.add(v.toLowerCase());
          rows.push(`${comp}\t${s.label}\t${v}`);
        }
      }
    }
  }
  return rows.join('\n');
}

export function formatBizBulkCsvExport(results: BizExtractionResult[]): string {
  if (!results || results.length === 0) return '';
  if (results.length === 1) return formatBizCsvExport(results[0]);
  const escape = (v: unknown) => {
    const s = String(v ?? '');
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = BIZ_FIELD_DEFS.map((d) => escape(d.copyLabel)).join(',');
  const rows = results.map((res) => extractBizHorizontalRow(res).map(escape).join(','));
  return [header, ...rows].join('\n');
}

export function formatBizBulkTxtExport(results: BizExtractionResult[]): string {
  if (!results || results.length === 0) return '';
  if (results.length === 1) return formatBizTxtExport(results[0]);
  return results.map((res) => formatBizTxtExport(res)).join('\n\n========================================\n\n');
}

