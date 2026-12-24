/**
 * Advance Toolkit — Business Link Hunter Core Engine (Web App + Server)
 * Identifies and collects individual business listing/profile URLs from directory websites
 * using multi-signal HTML, DOM pattern, and JSON-LD analysis while excluding non-business pages.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

export type LinkConfidenceLevel = 'High' | 'Medium' | 'Low';

export interface BusinessProfileLinkResult {
  id: string;
  businessName: string;
  profileUrl: string;
  dedupeKey: string;
  sourcePageUrl: string;
  detectionMethod: string;
  confidenceLevel: LinkConfidenceLevel;
  extractionStatus: string;
  score: number;
}

export interface BusinessLinkHunterStats {
  totalPagesAnalyzed: number;
  totalLinksDiscovered: number;
  businessLinksFound: number;
  excludedLinks: number;
  duplicatesRemoved: number;
  highConfidence: number;
  mediumConfidence: number;
  lowConfidence: number;
  failedPages: number;
  progressText: string;
  progressPercent: number;
}

export interface BusinessLinkHunterPageOutcome {
  pageUrl: string;
  ok: boolean;
  reason?: string;
  items: BusinessProfileLinkResult[];
  totalDiscovered: number;
  excludedCount: number;
  nextPaginationUrls: string[];
  subcategoryUrls: string[];
}

const TRACKING_QUERY_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'fbclid',
  'gclid',
  'yclid',
  'msclkid',
  'mc_cid',
  'mc_eid',
  'ref',
  'ref_src',
  'referrer',
  'trk',
  'trk_info',
  '_ga',
  '_gl',
  'igshid',
  'si',
  'feature',
]);

const NON_PROFILE_EXTENSIONS =
  /\.(?:jpg|jpeg|png|gif|webp|svg|ico|bmp|tiff|pdf|doc|docx|xls|xlsx|ppt|pptx|csv|zip|rar|7z|tar|gz|exe|dmg|apk|mp3|mp4|avi|mov|wmv|css|js|json|xml|woff|woff2|ttf|eot)$/i;

const EXCLUDED_PATH_SEGMENTS = new Set([
  'about',
  'about-us',
  'aboutus',
  'contact',
  'contact-us',
  'contactus',
  'services',
  'our-services',
  'products',
  'pricing',
  'plans',
  'blog',
  'news',
  'articles',
  'press',
  'media',
  'careers',
  'jobs',
  'faq',
  'faqs',
  'help',
  'help-center',
  'support',
  'sitemap',
  'site-map',
  'privacy',
  'privacy-policy',
  'terms',
  'terms-and-conditions',
  'terms-of-use',
  'terms-of-service',
  'tos',
  'cookie-policy',
  'cookies',
  'disclaimer',
  'legal',
  'legal-notice',
  'accessibility',
  'gdpr',
  'ccpa',
  'dmca',
  'login',
  'signin',
  'sign-in',
  'logout',
  'register',
  'signup',
  'sign-up',
  'forgot-password',
  'reset-password',
  'account',
  'my-account',
  'dashboard',
  'settings',
  'preferences',
  'user',
  'users',
  'member',
  'members',
  'author',
  'authors',
  'people',
  'person',
  'u',
  'portfolio',
  'search',
  'find',
  'filter',
  'sort',
  'advertise',
  'advertising',
  'sponsored',
  'promo',
  'promotion',
  'claim',
  'claim-listing',
  'add-business',
  'add-listing',
  'submit-listing',
  'submit',
  'how-it-works',
  'partners',
  'affiliate',
  'affiliates',
  'redirect',
  'out',
  'go',
  'track',
  'click',
  'download',
  'downloads',
  'share',
  'tag',
  'tags',
  'topic',
  'topics',
  'guide',
  'guides',
  'cdn-cgi',
  'board',
  'scholarship',
  'annual-awards',
  'tradeshow',
  'exhibitors',
  'advocacy',
  'regional-chapters',
  'licensing',
  'portal',
  'forms',
  'events',
  'event',
  'membership',
  'resources',
  'committees',
]);

const CATEGORY_INDEX_SEGMENTS = new Set([
  'category',
  'categories',
  'browse',
  'explore',
  'industries',
  'sectors',
  'locations',
  'states',
  'cities',
  'regions',
  'countries',
]);

const PROFILE_PATH_HINTS =
  /\/(?:business|businesses|listing|listings|company|companies|profile|profiles|directory|contractor|contractors|vendor|vendors|agency|agencies|restaurant|restaurants|provider|providers|firm|firms|biz|place|places|merchant|store|shop|builder|plumber|realtor|lawyer|attorney|clinic|salon|l)\//i;

const GENERIC_CTA_ANCHORS = new Set([
  'view profile',
  'see profile',
  'view listing',
  'view details',
  'see details',
  'more details',
  'details',
  'learn more',
  'read more',
  'more info',
  'view business',
  'open profile',
  'check profile',
  'view',
  'profile',
  'listing',
  'more',
  'click here',
]);

const EXCLUDED_ANCHOR_PHRASES = [
  /^home$/i,
  /^homepage$/i,
  /^back to home$/i,
  /^about(\s+us)?$/i,
  /^contact(\s+us)?$/i,
  /^(our\s+)?services$/i,
  /^(our\s+)?products$/i,
  /^blog$/i,
  /^news$/i,
  /^articles?$/i,
  /^careers?$/i,
  /^jobs?$/i,
  /^faq(s)?$/i,
  /^help(\s+center)?$/i,
  /^support$/i,
  /^sitemap$/i,
  /^privacy(\s+policy)?$/i,
  /^terms(\s+(and\s+conditions|of\s+(use|service)))?$/i,
  /^cookie(\s+policy)?$/i,
  /^disclaimer$/i,
  /^legal(\s+notice)?$/i,
  /^accessibility(\s+statement)?$/i,
  /^(log\s*in|sign\s*in|sign\s*up|register|create account|my account)$/i,
  /^(visit|official|company)\s+website$/i,
  /^website$/i,
  /^(next|prev|previous|first|last)(\s+page)?$/i,
  /^\d+$/,
  /^[«»‹›←→]+$/,
  /^(share|tweet|pin|post|follow us|subscribe|advertise with us|claim this business|add a business)$/i,
];

const SOCIAL_OR_SHORTENER_HOSTS = new Set([
  'facebook.com',
  'fb.com',
  'm.facebook.com',
  'l.facebook.com',
  'linkedin.com',
  'lnkd.in',
  'twitter.com',
  'x.com',
  't.co',
  'instagram.com',
  'tiktok.com',
  'youtube.com',
  'youtu.be',
  'pinterest.com',
  'reddit.com',
  'snapchat.com',
  'whatsapp.com',
  'wa.me',
  't.me',
  'bit.ly',
  'tinyurl.com',
  'ow.ly',
  'goo.gl',
  'doubleclick.net',
  'googleadservices.com',
  'googlesyndication.com',
]);

const SCHEMA_BUSINESS_TYPES = new Set([
  'localbusiness',
  'organization',
  'corporation',
  'store',
  'restaurant',
  'realestateagent',
  'homeandconstructionbusiness',
  'professionalservice',
  'medicalbusiness',
  'legalservice',
  'financialservice',
  'automotiverepair',
  'plumber',
  'electrician',
  'roofingcontractor',
  'hvacbusiness',
  'generalcontractor',
  'lodgingbusiness',
  'foodestablishment',
  'healthandbeautybusiness',
  'sportsactivitylocation',
  'entertainmentbusiness',
  'travelagency',
]);

export function getRegistrableHost(hostname: string): string {
  const parts = String(hostname || '').toLowerCase().replace(/^www\./, '').split('.').filter(Boolean);
  if (parts.length <= 2) return parts.join('.');
  const lastTwo = parts.slice(-2).join('.');
  if (/^(co|com|org|net|gov|edu|ac)\.[a-z]{2}$/i.test(lastTwo) && parts.length >= 3) {
    return parts.slice(-3).join('.');
  }
  return lastTwo;
}

export function isSafePublicHttpUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.startsWith('169.254.')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function normalizeBusinessProfileUrl(
  rawUrl: string,
  baseUrl?: string
): { normalizedUrl: string; dedupeKey: string; urlObj: URL } | null {
  try {
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed || /^(javascript|mailto|tel|sms|data|blob|about):/i.test(trimmed) || trimmed.startsWith('#')) {
      return null;
    }
    const parsed = baseUrl ? new URL(trimmed, baseUrl) : new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!isSafePublicHttpUrl(parsed.href)) return null;
    if (!parsed.hostname || !parsed.hostname.includes('.') || /\.(?:local|internal)$/i.test(parsed.hostname)) return null;

    parsed.protocol = parsed.protocol.toLowerCase();
    parsed.hostname = parsed.hostname.toLowerCase();
    if ((parsed.protocol === 'http:' && parsed.port === '80') || (parsed.protocol === 'https:' && parsed.port === '443')) {
      parsed.port = '';
    }
    parsed.hash = '';

    const cleanParams: Array<[string, string]> = [];
    for (const [k, v] of parsed.searchParams.entries()) {
      const kl = k.toLowerCase();
      if (kl.startsWith('utm_') || TRACKING_QUERY_PARAMS.has(kl)) continue;
      cleanParams.push([k, v]);
    }
    cleanParams.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
    parsed.search = '';
    for (const [k, v] of cleanParams) {
      parsed.searchParams.append(k, v);
    }

    if (parsed.pathname.length > 1 && parsed.pathname.endsWith('/')) {
      parsed.pathname = parsed.pathname.slice(0, -1);
    }

    const dedupeKey = `${parsed.protocol}//${parsed.hostname.replace(/^www\./, '')}${
      parsed.port ? `:${parsed.port}` : ''
    }${parsed.pathname}${parsed.search}`;
    return {
      normalizedUrl: parsed.toString(),
      dedupeKey,
      urlObj: parsed,
    };
  } catch {
    return null;
  }
}

function decodeHtmlEntities(str: string): string {
  return String(str || '')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)));
}

function cleanText(raw: string): string {
  return decodeHtmlEntities(String(raw || '').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function looksGenericCta(text: string): boolean {
  const low = cleanText(text).toLowerCase();
  if (!low || low.length < 2) return true;
  if (GENERIC_CTA_ANCHORS.has(low)) return true;
  if (/^(view|see|open|visit|check|read)\s+(more|profile|listing|details|info|page)$/i.test(low)) return true;
  return false;
}

function resolveBusinessName(rawName: string): string {
  const cleaned = cleanText(rawName)
    .replace(/^[•|·\-–—:\s]+|[•|·\-–—:\s]+$/g, '')
    .replace(/\s*\|\s*(profile|listing|reviews|contact).*$/i, '')
    .trim();
  if (!cleaned || cleaned.length < 2 || cleaned.length > 140) return 'Not Detected';
  if (looksGenericCta(cleaned)) return 'Not Detected';
  if (/^https?:\/\//i.test(cleaned)) return 'Not Detected';
  if (EXCLUDED_ANCHOR_PHRASES.some((rx) => rx.test(cleaned))) return 'Not Detected';
  return cleaned;
}

function extractAttr(attrs: string, name: string): string {
  const rx = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = attrs.match(rx);
  return decodeHtmlEntities((m && (m[1] ?? m[2] ?? m[3])) || '');
}

export function extractJsonLdBusinessMapFromHtml(
  html: string,
  pageUrl: string
): Map<string, { name: string; type: string }> {
  const map = new Map<string, { name: string; type: string }>();
  const scriptRx = /<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;

  const registerEntity = (obj: unknown) => {
    if (!obj || typeof obj !== 'object') return;
    if (Array.isArray(obj)) {
      obj.forEach(registerEntity);
      return;
    }
    const rec = obj as Record<string, unknown>;
    const rawType = rec['@type'];
    const types = (Array.isArray(rawType) ? rawType : [rawType])
      .filter(Boolean)
      .map((t) => String(t).toLowerCase().replace(/^https?:\/\/schema\.org\//, ''));

    const isBiz = types.some((t) => SCHEMA_BUSINESS_TYPES.has(t));
    if (isBiz) {
      const mainEnt = rec.mainEntityOfPage as Record<string, unknown> | string | undefined;
      const candidates = [
        rec.url,
        rec['@id'],
        typeof mainEnt === 'object' && mainEnt ? mainEnt['@id'] : mainEnt,
      ].filter((v): v is string => typeof v === 'string' && v.trim().length > 0);

      for (const rawU of candidates) {
        const norm = normalizeBusinessProfileUrl(rawU, pageUrl);
        if (norm) {
          map.set(norm.dedupeKey, {
            name: resolveBusinessName(String(rec.name || '')),
            type: types[0] || 'LocalBusiness',
          });
        }
      }
    }

    if (Array.isArray(rec['@graph'])) rec['@graph'].forEach(registerEntity);
    if (Array.isArray(rec.itemListElement)) {
      for (const item of rec.itemListElement) {
        const itemObj = item as Record<string, unknown> | undefined;
        if (itemObj && itemObj.item) registerEntity(itemObj.item);
        else registerEntity(item);
      }
    }
    if (rec.mainEntity) registerEntity(rec.mainEntity);
  };

  let match: RegExpExecArray | null;
  while ((match = scriptRx.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(match[1]);
      registerEntity(parsed);
    } catch {
      // ignore malformed JSON-LD
    }
  }
  return map;
}

export function extractBusinessLinksFromHtml(
  rawHtml: string,
  pageUrl: string,
  options: { includeSubcategories?: boolean; includeExternalCardSites?: boolean } = {}
): BusinessLinkHunterPageOutcome {
  const html = String(rawHtml || '');
  const uBase = new URL(pageUrl);
  const baseHost = uBase.hostname.toLowerCase();
  const baseRegHost = getRegistrableHost(baseHost);
  const baseDirPath = uBase.pathname.toLowerCase().replace(/\/+$/, '');
  const jsonLdMap = extractJsonLdBusinessMapFromHtml(html, pageUrl);

  const isNavOrMenuClass = (cls: string) =>
    /(?:wsite-menu|navmenu|navmobile|navbar|main-menu|top-menu|site-nav|header-nav|footer-nav|dropdown-menu|megamenu|breadcrumb|skip-link|\bmenu\b|\bnav\b|\bheader\b|\bfooter\b)/i.test(
      cls
    );

  // Strip script, style, header, footer, nav chrome ranges for card frequency counting
  const strippedChrome = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<header\b[\s\S]*?<\/header>/gi, ' ')
    .replace(/<footer\b[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<nav\b(?![^>]*(?:pagination|pager))[\s\S]*?<\/nav>/gi, ' ');

  // Track <link rel="next">
  const paginationUrls: string[] = [];
  const subcategoryUrls: string[] = [];
  const seenPagination = new Set<string>();
  const seenSubcats = new Set<string>();

  const linkTagRx = /<link\b([^>]*)>/gi;
  let linkMatch: RegExpExecArray | null;
  while ((linkMatch = linkTagRx.exec(html)) !== null) {
    const attrs = linkMatch[1] || '';
    const rel = extractAttr(attrs, 'rel').toLowerCase();
    const href = extractAttr(attrs, 'href');
    if (rel === 'next' && href) {
      const norm = normalizeBusinessProfileUrl(href, pageUrl);
      if (norm && getRegistrableHost(norm.urlObj.hostname) === baseRegHost && !seenPagination.has(norm.dedupeKey)) {
        seenPagination.add(norm.dedupeKey);
        paginationUrls.push(norm.normalizedUrl);
      }
    }
  }

  // Count repeating card classes in body (excluding nav/menu classes)
  const containerClassFreq = new Map<string, number>();
  const containerRx = /<(?:article|li|div|tr)\b[^>]*class\s*=\s*["']([^"']+)["'][^>]*>/gi;
  let cm: RegExpExecArray | null;
  while ((cm = containerRx.exec(strippedChrome)) !== null) {
    const rawCls = cm[1].trim();
    if (isNavOrMenuClass(rawCls)) continue;
    const cls = rawCls.split(/\s+/).slice(0, 2).join('.');
    if (cls) containerClassFreq.set(cls, (containerClassFreq.get(cls) || 0) + 1);
  }

  const results: BusinessProfileLinkResult[] = [];
  const externalCardFallbacks: BusinessProfileLinkResult[] = [];
  const generalSiteFallbacks: BusinessProfileLinkResult[] = [];
  let totalDiscovered = 0;
  let excludedCount = 0;

  // Map positions in original HTML vs chrome/script regions
  const chromeMask: Array<[number, number]> = [];
  const chromeRx =
    /<(script|style|header|footer)\b[\s\S]*?<\/\1>|<nav\b(?![^>]*(?:pagination|pager))[\s\S]*?<\/nav>|<div\b[^>]*(?:id\s*=\s*["'][^"']*(?:navmobile|header|footer|topbar|navbar)[^"']*["']|class\s*=\s*["'][^"']*(?:wsite-menu-wrap|navmobile|navbar|site-header|site-footer)[^"']*["'])[^>]*>[\s\S]*?<\/div>/gi;
  let chm: RegExpExecArray | null;
  while ((chm = chromeRx.exec(html)) !== null) {
    chromeMask.push([chm.index, chm.index + chm[0].length]);
  }
  const isInChrome = (idx: number) => chromeMask.some(([s, e]) => idx >= s && idx < e);

  const anchorRx = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let am: RegExpExecArray | null;
  while ((am = anchorRx.exec(html)) !== null) {
    totalDiscovered++;
    const attrs = am[1] || '';
    const innerHtml = am[2] || '';
    const rawHref = extractAttr(attrs, 'href');
    const relAttr = extractAttr(attrs, 'rel');
    const ariaAttr = extractAttr(attrs, 'aria-label');
    const titleAttr = extractAttr(attrs, 'title');
    const anchorClass = extractAttr(attrs, 'class');
    const anchorText = cleanText(innerHtml) || cleanText(ariaAttr) || cleanText(titleAttr);

    const norm = normalizeBusinessProfileUrl(rawHref, pageUrl);
    if (!norm) {
      excludedCount++;
      continue;
    }

    const candHost = norm.urlObj.hostname.replace(/^www\./, '');
    const candRegHost = getRegistrableHost(candHost);
    const pathLower = norm.urlObj.pathname.toLowerCase();

    if (/^\/cdn-cgi\//i.test(pathLower)) {
      excludedCount++;
      continue;
    }

    // Pagination check
    if (candRegHost === baseRegHost) {
      const isPag =
        /\bnext\b/i.test(relAttr) ||
        /\bnext(\s+page)?\b/i.test(ariaAttr) ||
        /^(?:next|next\s+page|next\s*›|›|»)$/i.test(anchorText) ||
        /\/page\/\d+$/i.test(pathLower);
      if (isPag) {
        if (!seenPagination.has(norm.dedupeKey)) {
          seenPagination.add(norm.dedupeKey);
          paginationUrls.push(norm.normalizedUrl);
        }
        excludedCount++;
        continue;
      }
    }

    if (SOCIAL_OR_SHORTENER_HOSTS.has(candHost) || SOCIAL_OR_SHORTENER_HOSTS.has(candRegHost)) {
      excludedCount++;
      continue;
    }
    if (NON_PROFILE_EXTENSIONS.test(pathLower)) {
      excludedCount++;
      continue;
    }

    const baseNorm = normalizeBusinessProfileUrl(pageUrl);
    if (baseNorm && norm.dedupeKey === baseNorm.dedupeKey) {
      excludedCount++;
      continue;
    }

    const isHomepagePath = pathLower === '/' || pathLower === '';
    if (isHomepagePath && candRegHost === baseRegHost) {
      excludedCount++;
      continue;
    }

    const segments = pathLower.split('/').filter(Boolean);
    const lastSeg = segments[segments.length - 1] || '';

    if (segments.some((s) => EXCLUDED_PATH_SEGMENTS.has(s))) {
      excludedCount++;
      continue;
    }
    if (/(?:privacy|terms|cookie-policy|disclaimer|accessibility|gdpr|sitemap|contact-us|about-us|licensing)/i.test(pathLower)) {
      excludedCount++;
      continue;
    }
    if (/(?:sharer\.php|intent\/tweet|sharearticle|addtoany|download=|wcpages\/referral\.aspx|referraltype=)/i.test(norm.normalizedUrl)) {
      excludedCount++;
      continue;
    }

    let isFilterSortOrSearch = false;
    for (const [qk] of norm.urlObj.searchParams.entries()) {
      if (['q', 's', 'search', 'keyword', 'adkeyword', 'query', 'sort', 'order', 'orderby', 'filter', 'page', 'paged', 'newmembersearch'].includes(qk.toLowerCase())) {
        isFilterSortOrSearch = true;
      }
    }
    if (isFilterSortOrSearch || /\/(?:results|search)(?:\.[a-z]{2,5})?$/i.test(pathLower)) {
      excludedCount++;
      continue;
    }

    if (segments.length <= 2 && segments.some((s) => CATEGORY_INDEX_SEGMENTS.has(s))) {
      if (options.includeSubcategories && candRegHost === baseRegHost && !seenSubcats.has(norm.dedupeKey)) {
        seenSubcats.add(norm.dedupeKey);
        subcategoryUrls.push(norm.normalizedUrl);
      }
      excludedCount++;
      continue;
    }

    if (anchorText && EXCLUDED_ANCHOR_PHRASES.some((rx) => rx.test(anchorText)) && !/^(?:visit\s+site)$/i.test(anchorText)) {
      excludedCount++;
      continue;
    }

    if (
      /(?:how-to|guide|tips|article|blog|post|solution|solutions|consulting|news|faq|what-is)/.test(pathLower) ||
      /\/business-(?:tips|guide|news|blog|solutions|services|consulting)/.test(pathLower)
    ) {
      excludedCount++;
      continue;
    }

    const jsonLdMatch = jsonLdMap.get(norm.dedupeKey) || null;

    // Surrounding HTML window (~550 chars before & after anchor) to inspect card container signals
    const winStart = Math.max(0, am.index - 550);
    const winEnd = Math.min(html.length, am.index + am[0].length + 550);
    const windowHtml = html.slice(winStart, winEnd);
    const windowText = cleanText(windowHtml);

    let inRepeatingCard = false;
    let inMenuContainer = isNavOrMenuClass(anchorClass);
    const beforeClasses = [...windowHtml.slice(0, am.index - winStart).matchAll(/class\s*=\s*["']([^"']+)["']/gi)];
    let parentClasses = anchorClass;
    for (let i = Math.max(0, beforeClasses.length - 4); i < beforeClasses.length; i++) {
      const clsRaw = beforeClasses[i][1] || '';
      parentClasses += ' ' + clsRaw;
      if (isNavOrMenuClass(clsRaw)) {
        // Check if this menu class closely wraps the anchor (within last 220 chars)
        const relPos = beforeClasses[i].index || 0;
        if (am.index - winStart - relPos < 220) {
          inMenuContainer = true;
        }
        continue;
      }
      const key = clsRaw.trim().split(/\s+/).slice(0, 2).join('.');
      if (
        key &&
        (containerClassFreq.get(key) || 0) >= 2 &&
        /card|listing|result|business|company|vendor|contractor|provider|directory|entry|biz|member|dealer|partner|firm|agency|row|item/i.test(clsRaw)
      ) {
        inRepeatingCard = true;
      }
    }

    const inChrome = isInChrome(am.index) || (inMenuContainer && !inRepeatingCard);
    if (inChrome && !jsonLdMatch) {
      excludedCount++;
      continue;
    }

    // Cross-subdomain static .html nav links (e.g., www.rcat.net/about-rcat.html when scanning web.rcat.net/Contractor-...)
    if (
      candRegHost === baseRegHost &&
      baseDirPath.length > 1 &&
      norm.urlObj.hostname !== baseHost &&
      /\.html?$/i.test(pathLower) &&
      !inRepeatingCard &&
      !jsonLdMatch
    ) {
      excludedCount++;
      continue;
    }

    let cardTitle = '';
    const headingMatch = windowHtml.match(/<h[1-4][^>]*>([\s\S]*?)<\/h[1-4]>/i) ||
      windowHtml.match(/itemprop\s*=\s*["']name["'][^>]*>([\s\S]*?)<\/(?:span|a|div|strong)/i);
    if (headingMatch) cardTitle = cleanText(headingMatch[1]);

    const hasCardSignals =
      /(?:\(\d{3}\)|\+?\d[\d\s\-().]{7,}|street|ave|blvd|rd\b|suite|reviews?|rating|★|\$\d)/i.test(windowText) ||
      /itemprop\s*=\s*["'](?:telephone|address|name)["']|href\s*=\s*["']tel:/i.test(windowHtml);

    const detectedName =
      (jsonLdMatch && jsonLdMatch.name !== 'Not Detected' ? jsonLdMatch.name : '') ||
      (resolveBusinessName(anchorText) !== 'Not Detected'
        ? resolveBusinessName(anchorText)
        : resolveBusinessName(cardTitle));

    // Handle external company websites (e.g. "Visit Site" on directory cards or external partner links)
    if (candRegHost !== baseRegHost) {
      const isValidExternalCard = (inRepeatingCard || hasCardSignals || Boolean(jsonLdMatch)) && !/\b(?:google|bing|yahoo|apple|microsoft|adobe|cloudflare|w3\.org|schema\.org)\b/i.test(candRegHost);
      if (!jsonLdMatch && isHomepagePath) {
        if (isValidExternalCard) {
          externalCardFallbacks.push({
            id: `blh_${norm.dedupeKey}`,
            businessName: detectedName !== 'Not Detected' ? detectedName : norm.urlObj.hostname.replace(/^www\./, ''),
            profileUrl: norm.normalizedUrl,
            dedupeKey: norm.dedupeKey,
            sourcePageUrl: pageUrl,
            detectionMethod: 'Card Company Website',
            confidenceLevel: 'Medium',
            extractionStatus: options.includeExternalCardSites ? 'Extracted' : 'Extracted (Card Website)',
            score: 52,
          });
        } else {
          generalSiteFallbacks.push({
            id: `blh_${norm.dedupeKey}`,
            businessName: detectedName !== 'Not Detected' ? detectedName : norm.urlObj.hostname.replace(/^www\./, ''),
            profileUrl: norm.normalizedUrl,
            dedupeKey: norm.dedupeKey,
            sourcePageUrl: pageUrl,
            detectionMethod: 'General Website Link',
            confidenceLevel: 'Low',
            extractionStatus: 'General Website Link',
            score: 26,
          });
        }
        if (options.includeExternalCardSites && isValidExternalCard) {
          results.push(externalCardFallbacks[externalCardFallbacks.length - 1]);
          continue;
        }
        excludedCount++;
        continue;
      }
      if (!jsonLdMatch) {
        if (options.includeExternalCardSites && isValidExternalCard) {
          results.push({
            id: `blh_${norm.dedupeKey}`,
            businessName: detectedName !== 'Not Detected' ? detectedName : norm.urlObj.hostname.replace(/^www\./, ''),
            profileUrl: norm.normalizedUrl,
            dedupeKey: norm.dedupeKey,
            sourcePageUrl: pageUrl,
            detectionMethod: 'Card Company Website',
            confidenceLevel: 'Medium',
            extractionStatus: 'Extracted',
            score: 50,
          });
          continue;
        }
        excludedCount++;
        continue;
      }
    }

    // Subcategory detection inside child directory filters (e.g. /Contractor-(Contratista)/Commercial-(Comercial))
    const isChildUnderDir = candRegHost === baseRegHost && baseDirPath.length > 1 && pathLower.startsWith(baseDirPath + '/');
    if (isChildUnderDir && !inRepeatingCard && !hasCardSignals && /\([a-z]+\)$/i.test(lastSeg) && !/\d+$/.test(lastSeg)) {
      if (options.includeSubcategories && !seenSubcats.has(norm.dedupeKey)) {
        seenSubcats.add(norm.dedupeKey);
        subcategoryUrls.push(norm.normalizedUrl);
      }
      excludedCount++;
      continue;
    }

    let score = 0;
    const methods: string[] = [];

    if (jsonLdMatch) {
      score += 38;
      methods.push('Structured Data (JSON-LD)');
    }
    if (inRepeatingCard) {
      score += 28;
      methods.push('DOM Listing Card');
    }
    if (isChildUnderDir) {
      score += 32;
      if (!methods.includes('Directory Child Profile')) methods.push('Directory Child Profile');
    }
    if (hasCardSignals) score += 20;
    if (PROFILE_PATH_HINTS.test(pathLower)) {
      score += 22;
      if (!methods.includes('DOM Listing Card')) methods.push('HTML Profile Pattern');
    }
    const hasIdParam = ['id', 'biz', 'business_id', 'listing_id', 'company_id', 'profile_id', 'vendor_id', 'slug', 'lid'].some((k) =>
      norm.urlObj.searchParams.has(k)
    );
    if (hasIdParam) {
      score += 18;
      if (!methods.length) methods.push('HTML Profile Pattern');
    }
    if (segments.length >= 2 && lastSeg.length >= 3 && !EXCLUDED_PATH_SEGMENTS.has(lastSeg)) {
      score += 10;
    }

    if (detectedName !== 'Not Detected') score += 12;
    if (/listing|card|result|directory|company|business|vendor|contractor|provider|entry|item|member|dealer|partner/i.test(parentClasses)) {
      score += 10;
    }
    if (/\b(?:reviews?|verified|phone|address|rating|hours|licensed)\b/i.test(windowText)) {
      score += 8;
    }
    if (segments.length === 1 && !inRepeatingCard && !jsonLdMatch && !hasIdParam && !isChildUnderDir) {
      score -= 22;
    }

    if (score < 22) {
      generalSiteFallbacks.push({
        id: `blh_${norm.dedupeKey}`,
        businessName: detectedName || 'Not Detected',
        profileUrl: norm.normalizedUrl,
        dedupeKey: norm.dedupeKey,
        sourcePageUrl: pageUrl,
        detectionMethod: 'General Website Link',
        confidenceLevel: 'Low',
        extractionStatus: 'General Page Link',
        score,
      });
      excludedCount++;
      continue;
    }

    const confidenceLevel: LinkConfidenceLevel = score >= 60 ? 'High' : score >= 36 ? 'Medium' : 'Low';
    const detectionMethod = methods.length ? methods.join(' + ') : 'HTML Link Context';
    const extractionStatus =
      confidenceLevel === 'High'
        ? 'Verified Profile'
        : confidenceLevel === 'Medium'
        ? 'Extracted'
        : 'Uncertain Match';

    results.push({
      id: `blh_${norm.dedupeKey}`,
      businessName: detectedName || 'Not Detected',
      profileUrl: norm.normalizedUrl,
      dedupeKey: norm.dedupeKey,
      sourcePageUrl: pageUrl,
      detectionMethod,
      confidenceLevel,
      extractionStatus,
      score,
    });
  }

  for (const [dedupeKey, entity] of jsonLdMap.entries()) {
    if (results.some((r) => r.dedupeKey === dedupeKey)) continue;
    const norm = normalizeBusinessProfileUrl(dedupeKey, pageUrl);
    if (!norm) continue;
    if (getRegistrableHost(norm.urlObj.hostname) !== baseRegHost) continue;
    if (norm.urlObj.pathname === '/' || EXCLUDED_PATH_SEGMENTS.has(norm.urlObj.pathname.toLowerCase().replace(/^\/|\/$/g, ''))) continue;

    results.push({
      id: `blh_${dedupeKey}`,
      businessName: entity.name || 'Not Detected',
      profileUrl: norm.normalizedUrl,
      dedupeKey,
      sourcePageUrl: pageUrl,
      detectionMethod: 'Structured Data (JSON-LD)',
      confidenceLevel: 'High',
      extractionStatus: 'Verified Profile',
      score: 70,
    });
  }

  // Fallback for general websites or external-link-only directories where 0 strict profile links matched
  if (results.length === 0) {
    if (externalCardFallbacks.length > 0) {
      results.push(...externalCardFallbacks);
      excludedCount = Math.max(0, excludedCount - externalCardFallbacks.length);
    } else if (generalSiteFallbacks.length > 0) {
      results.push(...generalSiteFallbacks);
      excludedCount = Math.max(0, excludedCount - generalSiteFallbacks.length);
    }
  }

  const dedupedByKey = new Map<string, BusinessProfileLinkResult>();
  for (const item of results) {
    const existing = dedupedByKey.get(item.dedupeKey);
    if (!existing) {
      dedupedByKey.set(item.dedupeKey, item);
    } else {
      const pickName =
        existing.businessName !== 'Not Detected'
          ? item.businessName !== 'Not Detected' && item.businessName.length > existing.businessName.length && !/^(visit site|website|view profile)$/i.test(item.businessName)
            ? item.businessName
            : existing.businessName
          : item.businessName;
      const winner = item.score > existing.score ? item : existing;
      dedupedByKey.set(item.dedupeKey, {
        ...winner,
        businessName: pickName,
      });
    }
  }
  const uniqueResults = Array.from(dedupedByKey.values());

  return {
    pageUrl,
    ok: true,
    items: uniqueResults,
    totalDiscovered,
    excludedCount,
    nextPaginationUrls: paginationUrls,
    subcategoryUrls,
  };
}

export function buildBusinessLinkHunterCsv(items: BusinessProfileLinkResult[]): string {
  const headers = [
    'Business Name',
    'Business Profile URL',
    'Source Listing Page',
    'Detection Method',
    'Confidence Level',
  ];
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.map(esc).join(',')];
  for (const item of items) {
    lines.push(
      [
        item.businessName || 'Not Detected',
        item.profileUrl,
        item.sourcePageUrl,
        item.detectionMethod,
        item.confidenceLevel,
      ]
        .map(esc)
        .join(',')
    );
  }
  return lines.join('\r\n');
}
