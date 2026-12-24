export const LINKEDIN_ANDROID_PACKAGE = 'com.linkedin.android';

export type PreferredLaunchMethod =
  | 'intent-fallback'
  | 'intent-primary'
  | 'deep-link'
  | 'https-universal';

export interface LinkBridgeSettings {
  preferredMethod: PreferredLaunchMethod;
  enableBrowserFallback: boolean;
  autoCleanTracking: boolean;
  removeDuplicates: boolean;
  bulkLimit: number;
}

export const DEFAULT_LINKBRIDGE_SETTINGS: LinkBridgeSettings = {
  preferredMethod: 'intent-fallback',
  enableBrowserFallback: true,
  autoCleanTracking: true,
  removeDuplicates: true,
  bulkLimit: 500,
};

export interface BrowserEnvironment {
  userAgent: string;
  browserName: string;
  isAndroid: boolean;
  isQuetta: boolean;
  supportsNativeIntent: boolean;
}

export interface UnwrapHop {
  from: string;
  to: string;
  method: string;
}

export type LinkBridgeStatusKind =
  | 'valid'
  | 'pending-redirect'
  | 'warning'
  | 'duplicate'
  | 'invalid'
  | 'unsafe';

export type VerifyExistsStatus = 'working' | 'not_found' | 'unverified';

export interface LinkBridgeParsedResult {
  original: string;
  valid: boolean;
  isLinkedInProfile: boolean;
  needsNetworkRedirectResolution: boolean;
  status: string;
  statusKind: LinkBridgeStatusKind;
  urlType: string;
  cleanUrl: string;
  deepLinkUrl: string;
  intentUrl: string;
  intentFallbackUrl: string;
  strippedParamsCount: number;
  unwrappedRedirectHops: UnwrapHop[];
  reason: string;
  displayName?: string;
  headline?: string;
  location?: string;
  avatarUrl?: string;
  handle?: string;
  profileLoaded?: boolean;
  verifyStatus?: VerifyExistsStatus;
}

export interface BulkLinkedInRow extends LinkBridgeParsedResult {
  serial: number;
  inputIndex: number;
  isDuplicate: boolean;
}

export function formatSingleColumnExcelText(rows: BulkLinkedInRow[]): string {
  return rows
    .map((r) => (r.valid && r.verifyStatus !== 'not_found' && r.cleanUrl ? r.cleanUrl : 'Not Found'))
    .join('\n');
}

export interface BulkLinkedInSummary {
  totalInputLines: number;
  processedLines: number;
  truncatedCount: number;
  outputCount: number;
  validCount: number;
  profileCount: number;
  companyCount: number;
  invalidCount: number;
  duplicateCount: number;
  pendingRedirectCount: number;
}

export interface LinkBridgeActivityEntry {
  id: string;
  timestamp: string;
  mode: string;
  summary: string;
  status: string;
  target: string;
}

export interface LinkBridgeActivityState {
  totals: {
    processed: number;
    valid: number;
    invalid: number;
    duplicatesRemoved: number;
    launchAttempts: number;
    observableSwitches: number;
  };
  recent: LinkBridgeActivityEntry[];
}

export interface SelfTestScenarioResult {
  name: string;
  input: string;
  expectedValid: boolean;
  expectedType: string;
  actualValid: boolean;
  actualType: string;
  cleanUrl: string;
  deepLinkUrl: string;
  intentUrl: string;
  status: string;
  passed: boolean;
}

const TRACKING_PARAM_NAMES = new Set([
  'trk',
  'trkinfo',
  'lipi',
  'licu',
  'originalsubdomain',
  'refid',
  'midtoken',
  'midsig',
  'eid',
  'otptoken',
  'fbclid',
  'gclid',
  'dclid',
  'msclkid',
  'yclid',
  'mc_cid',
  'mc_eid',
  'igshid',
  'si',
  's',
  'ref',
  'ref_src',
  'ref_url',
  'referer',
  'referrer',
  'trackingid',
  'upsellorderorigin',
  'rcm',
  'src',
  'veh',
  'cid',
  'miniprofileurn',
  'original_referer',
  'locale',
  'profileid',
  'auth_type',
  'auth_token',
  'csrf',
  '__tn__',
  'eav',
  'paipv',
  'control_name',
  'module',
  'target_urn',
  'entity_urn',
  'member_id',
  'ref_id',
  'openexternalbrowser',
  'dashprofileid',
  'challengesource',
  'otp',
  'goback',
  'fromemail',
]);

const REDIRECT_PARAM_NAMES = [
  'session_redirect',
  'url',
  'u',
  'q',
  'target',
  'dest',
  'destination',
  'redirect',
  'redirect_uri',
  'redirect_url',
  'next',
  'continue',
  'to',
  'link',
];

export function detectBrowserEnvironment(): BrowserEnvironment {
  const ua = typeof navigator !== 'undefined' ? String(navigator.userAgent || '') : '';
  const isAndroid = /Android/i.test(ua);
  const isQuetta = /Quetta/i.test(ua);
  const isKiwi = /Kiwi/i.test(ua);
  const isYandex = /YaBrowser/i.test(ua);
  const isEdge = /EdgA|Edg\//i.test(ua);
  const isBrave = /Brave/i.test(ua);
  const isChrome = /Chrome|Chromium|CriOS/i.test(ua);

  let browserName = 'Chromium Browser';
  if (isQuetta) browserName = 'Quetta Browser (Android)';
  else if (isKiwi) browserName = 'Kiwi Browser (Android)';
  else if (isYandex) browserName = 'Yandex Browser';
  else if (isEdge) browserName = isAndroid ? 'Microsoft Edge (Android)' : 'Microsoft Edge';
  else if (isBrave) browserName = isAndroid ? 'Brave Browser (Android)' : 'Brave Browser';
  else if (isChrome) browserName = isAndroid ? 'Chrome / Chromium (Android)' : 'Desktop Chrome / Chromium';

  return {
    userAgent: ua,
    browserName,
    isAndroid,
    isQuetta,
    supportsNativeIntent: isAndroid,
  };
}

export function safeDecodeUriComponentLoop(raw: string, maxPasses = 4): string {
  let current = String(raw || '').trim();
  for (let i = 0; i < maxPasses; i++) {
    if (!/%[0-9a-fA-F]{2}/.test(current)) break;
    try {
      const decoded = decodeURIComponent(current);
      if (decoded === current) break;
      current = decoded;
    } catch {
      break;
    }
  }
  return current;
}

export function isOfficialLinkedInHost(hostname: string): boolean {
  const host = String(hostname || '').trim().toLowerCase().replace(/\.$/, '');
  return host === 'linkedin.com' || host.endsWith('.linkedin.com');
}

export function isLinkedInShortHost(hostname: string): boolean {
  const host = String(hostname || '').trim().toLowerCase().replace(/\.$/, '');
  return host === 'lnkd.in' || host.endsWith('.lnkd.in');
}

export function isUnsafeHostOrScheme(rawInput: string): boolean {
  const s = String(rawInput || '').trim();
  if (!s) return true;
  if (/^(javascript|data|vbscript|file|blob|about|chrome|chrome-extension):/i.test(s)) {
    return true;
  }
  if (/^linkedin:\/\//i.test(s)) {
    return false;
  }
  try {
    const candidate = /^https?:\/\//i.test(s) ? s : `https://${s}`;
    const u = new URL(candidate);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return true;
    const h = u.hostname.toLowerCase();
    if (
      h === 'localhost' ||
      h === '127.0.0.1' ||
      h === '0.0.0.0' ||
      h === '::1' ||
      h.endsWith('.local') ||
      h.endsWith('.internal') ||
      h.startsWith('192.168.') ||
      h.startsWith('10.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(h) ||
      h.startsWith('169.254.')
    ) {
      return true;
    }
    return false;
  } catch {
    return true;
  }
}

function extractEmbeddedUrlFromNoisyLine(text: string): string {
  const s = String(text || '').trim();
  if (!s) return '';
  const urlMatch = s.match(/(?:https?:\/\/|intent:\/\/|linkedin:\/\/)[^\s<>"'`]+/i);
  if (urlMatch) {
    return urlMatch[0].replace(/[),.;!?'"\]}>]+$/, '');
  }
  const bareHostMatch = s.match(/(?:(?:[a-z0-9-]+\.)*linkedin\.com|lnkd\.in)\/[^\s<>"'`]*/i);
  if (bareHostMatch) {
    return bareHostMatch[0].replace(/[),.;!?'"\]}>]+$/, '');
  }
  return s;
}

function normalizeCandidateScheme(rawInput: string): string {
  let s = String(rawInput || '')
    .replace(/[\u200B-\u200D\uFEFF\u00A0]/g, '')
    .trim();
  if (!s) return '';
  if (/^(javascript|data|vbscript|file|blob|about|chrome|chrome-extension):/i.test(s)) {
    return s;
  }

  s = extractEmbeddedUrlFromNoisyLine(s);
  s = s.replace(/^[<"'`(\[\s]+|[>"'`,;)\]\s]+$/g, '');
  if (!s) return '';

  if (/^https?%3A%2F%2F/i.test(s)) {
    s = safeDecodeUriComponentLoop(s, 3);
  }

  if (/^intent:\/\//i.test(s)) {
    const body = s.replace(/^intent:\/\//i, '').split('#Intent')[0];
    return `https://${body}`;
  }

  if (/^linkedin:\/\//i.test(s)) {
    const body = s.replace(/^linkedin:\/\//i, '').replace(/^\/+/, '');
    if (/^profile\//i.test(body)) {
      return `https://www.linkedin.com/in/${body.slice('profile/'.length)}`;
    }
    return `https://www.linkedin.com/${body}`;
  }

  const barePathMatch = s.match(
    /^\/?(in|pub|company|school|showcase|groups|jobs\/view|sales\/lead|sales\/people|sales\/company|sales\/accounts)\/(.+)$/i
  );
  if (barePathMatch) {
    return `https://www.linkedin.com/${s.replace(/^\/+/, '')}`;
  }

  if (/^[a-z][a-z0-9+.-]*:/i.test(s)) {
    return s;
  }

  if (/^([a-z0-9-]+\.)*[a-z]{2,}(\/|$|\?)/i.test(s)) {
    return `https://${s}`;
  }

  return s;
}

export function extractEmbeddedRedirectTarget(rawUrl: string): {
  resolvedUrl: string;
  unwrapped: boolean;
  blockedUnsafeRedirect: string | null;
  hops: UnwrapHop[];
} {
  let current = normalizeCandidateScheme(rawUrl);
  const hops: UnwrapHop[] = [];

  for (let depth = 0; depth < 5; depth++) {
    let parsed: URL;
    try {
      parsed = new URL(current);
    } catch {
      break;
    }

    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();
    const isLinkedInAuthBounce =
      isOfficialLinkedInHost(host) &&
      (path.startsWith('/authwall') || path.startsWith('/uas/login') || path.startsWith('/checkpoint/')) &&
      (parsed.searchParams.has('session_redirect') || parsed.searchParams.has('url'));
    const isRedirectWrapper =
      isLinkedInAuthBounce ||
      (isOfficialLinkedInHost(host) && (path.startsWith('/redir/') || path.startsWith('/safety/go'))) ||
      host === 'l.facebook.com' ||
      host === 'lm.facebook.com' ||
      host === 'l.instagram.com' ||
      (host.endsWith('google.com') && path === '/url') ||
      parsed.searchParams.has('session_redirect') ||
      parsed.searchParams.has('url') ||
      parsed.searchParams.has('redirect') ||
      parsed.searchParams.has('redirect_uri') ||
      parsed.searchParams.has('redirect_url') ||
      parsed.searchParams.has('target') ||
      parsed.searchParams.has('dest') ||
      parsed.searchParams.has('destination');

    if (!isRedirectWrapper) break;

    let nextCandidate = '';
    for (const key of REDIRECT_PARAM_NAMES) {
      const val = parsed.searchParams.get(key);
      if (val && val.trim()) {
        nextCandidate = safeDecodeUriComponentLoop(val.trim(), 4);
        break;
      }
    }

    if (!nextCandidate) break;
    const normalizedNext = normalizeCandidateScheme(nextCandidate);
    if (isUnsafeHostOrScheme(normalizedNext)) {
      return {
        resolvedUrl: current,
        unwrapped: hops.length > 0,
        blockedUnsafeRedirect: normalizedNext,
        hops,
      };
    }

    let nextParsed: URL;
    try {
      nextParsed = new URL(normalizedNext);
    } catch {
      break;
    }

    if (normalizedNext === current) break;
    hops.push({ from: current, to: normalizedNext, method: 'query-param-decode' });
    current = nextParsed.toString();
  }

  return {
    resolvedUrl: current,
    unwrapped: hops.length > 0,
    blockedUnsafeRedirect: null,
    hops,
  };
}

export function classifyLinkedInPath(pathname: string): string {
  const path = String(pathname || '/');
  if (/^\/in\/[^/?#]+/i.test(path)) return 'Personal Profile';
  if (/^\/pub\/[^/?#]+/i.test(path)) return 'Legacy Profile';
  if (/^\/company\/[^/?#]+/i.test(path)) return 'Company Page';
  if (/^\/school\/[^/?#]+/i.test(path)) return 'School Page';
  if (/^\/showcase\/[^/?#]+/i.test(path)) return 'Showcase Page';
  if (/^\/groups\/\d+/i.test(path)) return 'Group';
  if (/^\/jobs\/view\/\d+/i.test(path)) return 'Job Listing';
  if (/^\/posts\/[^/?#]+/i.test(path) || /^\/feed\/update\//i.test(path)) return 'Post / Activity';
  if (/^\/learning\/[^/?#]+/i.test(path)) return 'LinkedIn Learning';
  if (/^\/events\/[^/?#]+/i.test(path)) return 'LinkedIn Event';
  if (/^\/newsletters\/[^/?#]+/i.test(path)) return 'Newsletter';
  if (/^\/pulse\/[^/?#]+/i.test(path)) return 'Article / Pulse';
  if (path === '/' || path === '') return 'LinkedIn Home';
  return 'LinkedIn Page';
}

function shouldKeepParam(key: string): boolean {
  const k = String(key || '').toLowerCase();
  if (!k) return false;
  if (k.startsWith('utm_')) return false;
  if (k.startsWith('trk')) return false;
  if (TRACKING_PARAM_NAMES.has(k)) return false;
  return true;
}

function encodeSafeSlugSegment(rawSeg: string): string {
  const decoded = safeDecodeUriComponentLoop(String(rawSeg || '').trim(), 2)
    .replace(/\/+$/, '')
    .replace(/\s+/g, '-');
  if (!decoded) return '';
  return encodeURIComponent(decoded).replace(/%2D/gi, '-').replace(/%5F/gi, '_').replace(/%2E/gi, '.');
}

function extractSalesLeadOrCompanyToken(rawSegment: string): string {
  const firstPart = String(rawSegment || '').split(',')[0].trim();
  return encodeSafeSlugSegment(firstPart);
}

export function normalizeCleanLinkedInUrl(
  parsedUrl: URL,
  autoCleanTracking = true
): {
  cleanUrl: string;
  urlType: string;
  convertedFrom: string;
} {
  let rawSegments = parsedUrl.pathname.split('/').filter(Boolean);
  while (
    rawSegments.length > 1 &&
    ['comm', 'mwlite', 'm', 'mobile', 'touch'].includes(rawSegments[0].toLowerCase())
  ) {
    rawSegments = rawSegments.slice(1);
  }

  let cleanHost = 'www.linkedin.com';
  const host = parsedUrl.hostname.toLowerCase();
  if (host === 'business.linkedin.com' || host === 'developer.linkedin.com' || host === 'engineering.linkedin.com') {
    cleanHost = host;
  }

  let cleanPath = rawSegments.length ? `/${rawSegments.join('/')}` : '/';
  let urlType = classifyLinkedInPath(cleanPath);
  let convertedFrom = '';

  const head = (rawSegments[0] || '').toLowerCase();
  const sub = (rawSegments[1] || '').toLowerCase();

  if (head === 'sales' && (sub === 'lead' || sub === 'people') && rawSegments[2]) {
    const memberId = extractSalesLeadOrCompanyToken(rawSegments[2]);
    if (memberId) {
      cleanPath = `/in/${memberId}`;
      urlType = 'Personal Profile';
      convertedFrom = 'Sales Navigator Lead';
    }
  } else if (head === 'sales' && (sub === 'company' || sub === 'accounts') && rawSegments[2]) {
    const compId = extractSalesLeadOrCompanyToken(rawSegments[2]);
    if (compId) {
      cleanPath = `/company/${compId}`;
      urlType = 'Company Page';
      convertedFrom = 'Sales Navigator Account';
    }
  } else if ((head === 'talent' || head === 'recruiter') && sub === 'profile' && rawSegments[2]) {
    const memberId = extractSalesLeadOrCompanyToken(rawSegments[2]);
    if (memberId) {
      cleanPath = `/in/${memberId}`;
      urlType = 'Personal Profile';
      convertedFrom = 'Talent/Recruiter Profile';
    }
  } else if (autoCleanTracking) {
    if (head === 'in' && rawSegments[1]) {
      const slug = encodeSafeSlugSegment(rawSegments[1]);
      cleanPath = `/in/${slug}`;
      urlType = 'Personal Profile';
    } else if (head === 'pub' && rawSegments[1]) {
      const pubParts = rawSegments.slice(1).map((seg) => encodeSafeSlugSegment(seg)).filter(Boolean);
      if (pubParts.length > 1 && /^[a-z]{2}(_[a-z]{2})?$/i.test(pubParts[pubParts.length - 1])) {
        pubParts.pop();
      }
      cleanPath = `/pub/${pubParts.join('/')}`;
      urlType = 'Legacy Profile';
    } else if (head === 'company' && rawSegments[1]) {
      const slug = encodeSafeSlugSegment(rawSegments[1]);
      cleanPath = `/company/${slug}`;
      urlType = 'Company Page';
    } else if (head === 'school' && rawSegments[1]) {
      const slug = encodeSafeSlugSegment(rawSegments[1]);
      cleanPath = `/school/${slug}`;
      urlType = 'School Page';
    } else if (head === 'showcase' && rawSegments[1]) {
      const slug = encodeSafeSlugSegment(rawSegments[1]);
      cleanPath = `/showcase/${slug}`;
      urlType = 'Showcase Page';
    } else if (head === 'groups' && rawSegments[1]) {
      cleanPath = `/groups/${encodeSafeSlugSegment(rawSegments[1])}`;
      urlType = 'Group';
    } else if (head === 'jobs' && sub === 'view' && rawSegments[2]) {
      cleanPath = `/jobs/view/${encodeSafeSlugSegment(rawSegments[2])}`;
      urlType = 'Job Listing';
    } else if (cleanPath.length > 1 && cleanPath.endsWith('/')) {
      cleanPath = cleanPath.replace(/\/+$/, '');
    }
  } else if (cleanPath.length > 1 && cleanPath.endsWith('/')) {
    cleanPath = cleanPath.replace(/\/+$/, '');
  }

  const out = new URL(`https://${cleanHost}${cleanPath}`);

  if (!autoCleanTracking) {
    parsedUrl.searchParams.forEach((v, k) => {
      out.searchParams.append(k, v);
    });
  } else {
    const isStandardEntity = [
      'Personal Profile',
      'Legacy Profile',
      'Company Page',
      'School Page',
      'Showcase Page',
      'Group',
      'Job Listing',
    ].includes(urlType);
    if (!isStandardEntity) {
      parsedUrl.searchParams.forEach((v, k) => {
        if (shouldKeepParam(k)) {
          out.searchParams.append(k, v);
        }
      });
    }
  }

  return {
    cleanUrl: out.toString(),
    urlType,
    convertedFrom,
  };
}

export function buildLinkedInDeepLink(cleanHttpsUrl: string): string {
  if (!cleanHttpsUrl) return '';
  let parsed: URL;
  try {
    parsed = new URL(cleanHttpsUrl);
  } catch {
    return '';
  }
  if (!isOfficialLinkedInHost(parsed.hostname)) return '';
  const segs = parsed.pathname.split('/').filter(Boolean);
  if (!segs.length) return 'linkedin://feed';
  const head = segs[0].toLowerCase();
  if (head === 'in' && segs[1]) return `linkedin://in/${segs[1]}`;
  if (head === 'company' && segs[1]) return `linkedin://company/${segs[1]}`;
  if (head === 'school' && segs[1]) return `linkedin://school/${segs[1]}`;
  if (head === 'groups' && segs[1]) return `linkedin://group/${segs[1]}`;
  if (head === 'jobs' && segs[1]?.toLowerCase() === 'view' && segs[2]) return `linkedin://jobs/view/${segs[2]}`;
  return `linkedin://${segs.join('/')}`;
}

export function extractHandleFromUrl(cleanHttpsUrl: string): string {
  try {
    const u = new URL(cleanHttpsUrl);
    const segs = u.pathname.split('/').filter(Boolean);
    if (segs.length >= 2) return segs[1];
    return segs[0] || '';
  } catch {
    return '';
  }
}

export function deriveDisplayNameFromUrl(cleanHttpsUrl: string): string {
  const handle = extractHandleFromUrl(cleanHttpsUrl);
  if (!handle) return 'LinkedIn Profile';
  if (/^(ACw|AEM|AAE)/i.test(handle)) {
    return `LinkedIn Member (${handle.slice(0, 10)}...)`;
  }
  const cleanTokens = decodeURIComponent(handle)
    .replace(/-[0-9a-f]{6,}$/i, '')
    .replace(/-\d{3,}$/i, '')
    .split(/[-_.]+/)
    .filter(Boolean);
  if (!cleanTokens.length) return handle;
  return cleanTokens.map((t) => t.charAt(0).toUpperCase() + t.slice(1)).join(' ');
}

export function buildAndroidIntentUrl(
  cleanHttpsUrl: string,
  options: { includeFallback?: boolean } = {}
): string {
  const { includeFallback = true } = options;
  if (!cleanHttpsUrl) return '';
  let parsed: URL;
  try {
    parsed = new URL(cleanHttpsUrl);
  } catch {
    return '';
  }
  if (!isOfficialLinkedInHost(parsed.hostname)) return '';

  const authorityAndPath = `${parsed.hostname}${parsed.pathname}${parsed.search}`;
  const fallbackPart = includeFallback
    ? `S.browser_fallback_url=${encodeURIComponent(parsed.toString())};`
    : '';

  return `intent://${authorityAndPath}#Intent;scheme=https;package=${LINKEDIN_ANDROID_PACKAGE};${fallbackPart}end`;
}

export function processSingleLinkedInInput(
  rawInput: string,
  options: { autoCleanTracking?: boolean; includeFallbackInIntent?: boolean } = {}
): LinkBridgeParsedResult {
  const { autoCleanTracking = true, includeFallbackInIntent = true } = options;

  const original = String(rawInput || '').trim();
  if (!original) {
    return {
      original: '',
      valid: false,
      isLinkedInProfile: false,
      needsNetworkRedirectResolution: false,
      status: 'Empty',
      statusKind: 'invalid',
      urlType: 'None',
      cleanUrl: '',
      deepLinkUrl: '',
      intentUrl: '',
      intentFallbackUrl: '',
      strippedParamsCount: 0,
      unwrappedRedirectHops: [],
      reason: 'Please enter a LinkedIn URL.',
    };
  }

  const normalizedInput = normalizeCandidateScheme(original);
  if (isUnsafeHostOrScheme(normalizedInput)) {
    return {
      original,
      valid: false,
      isLinkedInProfile: false,
      needsNetworkRedirectResolution: false,
      status: 'Invalid / Unsafe URL',
      statusKind: 'invalid',
      urlType: 'Invalid',
      cleanUrl: '',
      deepLinkUrl: '',
      intentUrl: '',
      intentFallbackUrl: '',
      strippedParamsCount: 0,
      unwrappedRedirectHops: [],
      reason: 'Unsupported scheme or private/malformed host.',
    };
  }

  const unwrap = extractEmbeddedRedirectTarget(normalizedInput);
  if (unwrap.blockedUnsafeRedirect) {
    return {
      original,
      valid: false,
      isLinkedInProfile: false,
      needsNetworkRedirectResolution: false,
      status: 'Blocked Unsafe Redirect',
      statusKind: 'unsafe',
      urlType: 'Unsafe',
      cleanUrl: '',
      deepLinkUrl: '',
      intentUrl: '',
      intentFallbackUrl: '',
      strippedParamsCount: 0,
      unwrappedRedirectHops: unwrap.hops,
      reason: `Blocked unsafe redirect target: ${unwrap.blockedUnsafeRedirect}`,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(unwrap.resolvedUrl);
  } catch {
    return {
      original,
      valid: false,
      isLinkedInProfile: false,
      needsNetworkRedirectResolution: false,
      status: 'Invalid URL',
      statusKind: 'invalid',
      urlType: 'Invalid',
      cleanUrl: '',
      deepLinkUrl: '',
      intentUrl: '',
      intentFallbackUrl: '',
      strippedParamsCount: 0,
      unwrappedRedirectHops: unwrap.hops,
      reason: 'Could not parse a valid LinkedIn URL.',
    };
  }

  if (isLinkedInShortHost(parsed.hostname)) {
    return {
      original,
      valid: false,
      isLinkedInProfile: false,
      needsNetworkRedirectResolution: true,
      status: 'Shortlink (Auto-Resolving)',
      statusKind: 'pending-redirect',
      urlType: 'LinkedIn Shortlink',
      cleanUrl: parsed.toString(),
      deepLinkUrl: '',
      intentUrl: '',
      intentFallbackUrl: '',
      strippedParamsCount: 0,
      unwrappedRedirectHops: unwrap.hops,
      reason: 'Resolving lnkd.in shortlink to final Android LinkedIn profile link...',
    };
  }

  if (!isOfficialLinkedInHost(parsed.hostname)) {
    return {
      original,
      valid: false,
      isLinkedInProfile: false,
      needsNetworkRedirectResolution: false,
      status: 'Non-LinkedIn Domain Blocked',
      statusKind: 'unsafe',
      urlType: 'Non-LinkedIn',
      cleanUrl: '',
      deepLinkUrl: '',
      intentUrl: '',
      intentFallbackUrl: '',
      strippedParamsCount: 0,
      unwrappedRedirectHops: unwrap.hops,
      reason: `Destination host "${parsed.hostname}" is not an official linkedin.com domain.`,
    };
  }

  const lowerPath = parsed.pathname.toLowerCase();
  if (lowerPath.startsWith('/redir/') || lowerPath.startsWith('/safety/go')) {
    return {
      original,
      valid: false,
      isLinkedInProfile: false,
      needsNetworkRedirectResolution: true,
      status: 'Redirect URL (Auto-Resolving)',
      statusKind: 'pending-redirect',
      urlType: 'LinkedIn Redirect',
      cleanUrl: parsed.toString(),
      deepLinkUrl: '',
      intentUrl: '',
      intentFallbackUrl: '',
      strippedParamsCount: 0,
      unwrappedRedirectHops: unwrap.hops,
      reason: 'LinkedIn redirect wrapper detected. Resolving destination URL...',
    };
  }

  const origParamCount = Array.from(parsed.searchParams.keys()).length;
  const { cleanUrl, urlType, convertedFrom } = normalizeCleanLinkedInUrl(parsed, autoCleanTracking);
  const cleanParsed = new URL(cleanUrl);
  const keptParamCount = Array.from(cleanParsed.searchParams.keys()).length;
  const strippedParamsCount = Math.max(0, origParamCount - keptParamCount);
  const deepLinkUrl = buildLinkedInDeepLink(cleanUrl);
  const primaryIntent = buildAndroidIntentUrl(cleanUrl, { includeFallback: includeFallbackInIntent });
  const fallbackIntent = buildAndroidIntentUrl(cleanUrl, { includeFallback: true });

  if (urlType === 'LinkedIn Home') {
    return {
      original,
      valid: true,
      isLinkedInProfile: false,
      needsNetworkRedirectResolution: false,
      status: 'Valid LinkedIn Root (No Profile Path)',
      statusKind: 'warning',
      urlType,
      cleanUrl,
      deepLinkUrl,
      intentUrl: primaryIntent,
      intentFallbackUrl: fallbackIntent,
      strippedParamsCount,
      unwrappedRedirectHops: unwrap.hops,
      reason: 'URL points to LinkedIn homepage rather than a specific /in/ or /company/ page.',
    };
  }

  const isProfile = urlType === 'Personal Profile' || urlType === 'Legacy Profile';

  let status = `Android Ready (${urlType})`;
  if (convertedFrom) {
    status = `${convertedFrom} -> Android (${urlType})`;
  } else if (unwrap.unwrapped && strippedParamsCount > 0) {
    status = `Unwrapped & Cleaned (${urlType})`;
  } else if (unwrap.unwrapped) {
    status = `Unwrapped (${urlType})`;
  } else if (strippedParamsCount > 0) {
    status = `PC -> Android Cleaned (${urlType})`;
  }

  return {
    original,
    valid: true,
    isLinkedInProfile: isProfile,
    needsNetworkRedirectResolution: false,
    status,
    statusKind: 'valid',
    urlType,
    cleanUrl,
    deepLinkUrl,
    intentUrl: primaryIntent,
    intentFallbackUrl: fallbackIntent,
    strippedParamsCount,
    unwrappedRedirectHops: unwrap.hops,
    reason: '',
    displayName: deriveDisplayNameFromUrl(cleanUrl),
    handle: extractHandleFromUrl(cleanUrl),
    profileLoaded: false,
  };
}

export function processBulkLinkedInInputs(
  rawText: string,
  options: {
    autoCleanTracking?: boolean;
    removeDuplicates?: boolean;
    bulkLimit?: number;
    includeFallbackInIntent?: boolean;
  } = {}
): { rows: BulkLinkedInRow[]; summary: BulkLinkedInSummary } {
  const {
    autoCleanTracking = true,
    removeDuplicates = true,
    bulkLimit = 500,
    includeFallbackInIntent = true,
  } = options;

  const rawLines = String(rawText || '')
    .split(/[\r\n,\t]+/)
    .flatMap((chunk) => {
      const trimmed = chunk.trim();
      if (!trimmed) return [];
      const parts = trimmed.split(
        /\s+(?=(?:https?:\/\/|intent:\/\/|linkedin:\/\/|(?:[a-z0-9-]+\.)*linkedin\.com\/|lnkd\.in\/))/i
      );
      return parts.map((p) => p.trim()).filter(Boolean);
    });

  const limit = Math.max(1, Number(bulkLimit) || 500);
  const truncatedCount = Math.max(0, rawLines.length - limit);
  const lines = rawLines.slice(0, limit);

  const seenClean = new Set<string>();
  const rows: BulkLinkedInRow[] = [];
  let validCount = 0;
  let profileCount = 0;
  let companyCount = 0;
  let invalidCount = 0;
  let duplicateCount = 0;
  let pendingRedirectCount = 0;

  lines.forEach((line, idx) => {
    const parsed = processSingleLinkedInInput(line, {
      autoCleanTracking,
      includeFallbackInIntent,
    });

    let isDuplicate = false;
    let finalStatus = parsed.status;
    let finalStatusKind = parsed.statusKind;

    if (parsed.valid && parsed.cleanUrl) {
      const dedupeKey = parsed.cleanUrl.toLowerCase();
      if (seenClean.has(dedupeKey)) {
        isDuplicate = true;
        duplicateCount += 1;
        if (removeDuplicates) {
          finalStatus = 'Duplicate Removed';
          finalStatusKind = 'duplicate';
        } else {
          finalStatus = `${parsed.status} (Duplicate)`;
        }
      } else {
        seenClean.add(dedupeKey);
        validCount += 1;
        if (parsed.isLinkedInProfile) profileCount += 1;
        if (parsed.urlType === 'Company Page') companyCount += 1;
      }
    } else if (parsed.needsNetworkRedirectResolution) {
      pendingRedirectCount += 1;
    } else {
      invalidCount += 1;
    }

    if (isDuplicate && removeDuplicates) {
      return;
    }

    rows.push({
      serial: rows.length + 1,
      inputIndex: idx + 1,
      ...parsed,
      isDuplicate,
      status: finalStatus,
      statusKind: finalStatusKind,
    });
  });

  return {
    rows,
    summary: {
      totalInputLines: rawLines.length,
      processedLines: lines.length,
      truncatedCount,
      outputCount: rows.length,
      validCount,
      profileCount,
      companyCount,
      invalidCount,
      duplicateCount,
      pendingRedirectCount,
    },
  };
}

export function runEngineSelfTests(): SelfTestScenarioResult[] {
  const scenarios = [
    {
      name: 'PC Overlay Sub-path Profile URL',
      input: 'https://www.linkedin.com/in/bikash-ahammed/overlay/contact-info/',
      expectedValid: true,
      expectedType: 'Personal Profile',
    },
    {
      name: 'Regional Subdomain + /comm/ Email Prefix',
      input: 'https://bd.linkedin.com/comm/in/satyanadella?trk=eml-email',
      expectedValid: true,
      expectedType: 'Personal Profile',
    },
    {
      name: 'Sales Navigator Lead -> Profile',
      input: 'https://www.linkedin.com/sales/lead/ACwAAA123456789,NAME_SEARCH,AbCd',
      expectedValid: true,
      expectedType: 'Personal Profile',
    },
    {
      name: 'LinkedIn Authwall Session Redirect',
      input: 'https://www.linkedin.com/authwall?session_redirect=https%3A%2F%2Fwww.linkedin.com%2Fin%2Freidhoffman%2F&trk=login',
      expectedValid: true,
      expectedType: 'Personal Profile',
    },
    {
      name: 'Company About Sub-path',
      input: 'https://in.linkedin.com/company/openai/about/?originalSubdomain=in',
      expectedValid: true,
      expectedType: 'Company Page',
    },
    {
      name: 'URL With Encoded Redirect Wrapper',
      input: 'https://www.linkedin.com/redir/redirect?url=https%3A%2F%2Fwww.linkedin.com%2Fin%2Fjeffweiner08%2F%3Ftrk%3Dtest',
      expectedValid: true,
      expectedType: 'Personal Profile',
    },
    {
      name: 'Invalid Non-LinkedIn Domain',
      input: 'https://example.com/in/someone',
      expectedValid: false,
      expectedType: 'Non-LinkedIn',
    },
    {
      name: 'Unsafe Javascript Scheme',
      input: 'javascript:alert(1)',
      expectedValid: false,
      expectedType: 'Invalid',
    },
  ];

  return scenarios.map((sc) => {
    const res = processSingleLinkedInInput(sc.input, { autoCleanTracking: true });
    const passed = res.valid === sc.expectedValid && res.urlType === sc.expectedType;
    return {
      ...sc,
      actualValid: res.valid,
      actualType: res.urlType,
      cleanUrl: res.cleanUrl,
      deepLinkUrl: res.deepLinkUrl,
      intentUrl: res.intentUrl,
      status: res.status,
      passed,
    };
  });
}
