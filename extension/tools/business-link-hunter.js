/**
 * Advance Toolkit - Business Link Hunter Engine (Chrome Extension MV3)
 * Identifies and extracts individual business profile URLs from directory & listing websites
 * using multi-signal HTML, DOM Card, Structured Data (JSON-LD), Pagination, and Dynamic Tab analysis.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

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

const NON_PROFILE_EXTENSIONS = /\.(?:jpg|jpeg|png|gif|webp|svg|ico|bmp|tiff|pdf|doc|docx|xls|xlsx|ppt|pptx|csv|zip|rar|7z|tar|gz|exe|dmg|apk|mp3|mp4|avi|mov|wmv|css|js|json|xml|woff|woff2|ttf|eot)$/i;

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

export function getRegistrableHost(hostname) {
  const parts = String(hostname || '').toLowerCase().replace(/^www\./, '').split('.').filter(Boolean);
  if (parts.length <= 2) return parts.join('.');
  const lastTwo = parts.slice(-2).join('.');
  if (/^(co|com|org|net|gov|edu|ac)\.[a-z]{2}$/i.test(lastTwo) && parts.length >= 3) {
    return parts.slice(-3).join('.');
  }
  return lastTwo;
}

export function isSafeHttpUrl(rawUrl) {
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

export function normalizeBusinessProfileUrl(rawUrl, baseUrl = undefined) {
  try {
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed || /^(javascript|mailto|tel|sms|data|blob|about):/i.test(trimmed) || trimmed.startsWith('#')) {
      return null;
    }
    const parsed = baseUrl ? new URL(trimmed, baseUrl) : new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!isSafeHttpUrl(parsed.href)) return null;
    if (!parsed.hostname || !parsed.hostname.includes('.') || /\.(?:local|internal)$/i.test(parsed.hostname)) return null;

    parsed.protocol = parsed.protocol.toLowerCase();
    parsed.hostname = parsed.hostname.toLowerCase();
    if ((parsed.protocol === 'http:' && parsed.port === '80') || (parsed.protocol === 'https:' && parsed.port === '443')) {
      parsed.port = '';
    }
    parsed.hash = '';

    const cleanParams = [];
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

    const dedupeKey = `${parsed.protocol}//${parsed.hostname.replace(/^www\./, '')}${parsed.port ? `:${parsed.port}` : ''}${parsed.pathname}${parsed.search}`;
    return {
      normalizedUrl: parsed.toString(),
      dedupeKey,
      urlObj: parsed,
    };
  } catch {
    return null;
  }
}

function cleanText(raw) {
  return String(raw || '')
    .replace(/\s+/g, ' ')
    .trim();
}

function looksGenericCta(text) {
  const low = cleanText(text).toLowerCase();
  if (!low || low.length < 2) return true;
  if (GENERIC_CTA_ANCHORS.has(low)) return true;
  if (/^(view|see|open|visit|check|read)\s+(more|profile|listing|details|info|page)$/i.test(low)) return true;
  return false;
}

function resolveBusinessName(rawName) {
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

export function extractJsonLdBusinessEntities(doc, pageUrl) {
  const map = new Map();
  const scripts = Array.from(doc.querySelectorAll('script[type="application/ld+json"]'));

  const registerEntity = (obj) => {
    if (!obj || typeof obj !== 'object') return;
    if (Array.isArray(obj)) {
      obj.forEach(registerEntity);
      return;
    }

    const rawType = obj['@type'];
    const types = (Array.isArray(rawType) ? rawType : [rawType])
      .filter(Boolean)
      .map((t) => String(t).toLowerCase().replace(/^https?:\/\/schema\.org\//, ''));

    const isBiz = types.some((t) => SCHEMA_BUSINESS_TYPES.has(t));
    if (isBiz) {
      const candidateUrls = [obj.url, obj['@id'], obj.mainEntityOfPage?.['@id'], obj.mainEntityOfPage]
        .filter((v) => typeof v === 'string' && v.trim());
      for (const rawU of candidateUrls) {
        const norm = normalizeBusinessProfileUrl(rawU, pageUrl);
        if (norm) {
          map.set(norm.dedupeKey, {
            name: resolveBusinessName(obj.name || ''),
            type: types[0] || 'LocalBusiness',
            hasAddress: Boolean(obj.address),
            hasPhone: Boolean(obj.telephone),
          });
        }
      }
    }

    if (Array.isArray(obj['@graph'])) obj['@graph'].forEach(registerEntity);
    if (Array.isArray(obj.itemListElement)) {
      for (const item of obj.itemListElement) {
        if (item?.item) registerEntity(item.item);
        else registerEntity(item);
      }
    }
    if (obj.mainEntity) registerEntity(obj.mainEntity);
  };

  for (const script of scripts) {
    try {
      const parsed = JSON.parse(script.textContent || '');
      registerEntity(parsed);
    } catch {
      // ignore malformed JSON-LD
    }
  }
  return map;
}

export function classifyCandidateLink({
  href,
  baseUrl,
  basePath = '/',
  anchorText,
  parentClasses,
  cardTitle,
  cardContextText,
  inNavChrome,
  inRepeatingCard,
  hasCardSignals,
  relAttr,
  jsonLdMatch,
  baseHost,
  includeExternalCardSites = false,
}) {
  const norm = normalizeBusinessProfileUrl(href, baseUrl);
  if (!norm) {
    return { decision: 'exclude', reason: 'Invalid or non-HTTP(S) technical link' };
  }

  const u = norm.urlObj;
  const hostNoWww = u.hostname.replace(/^www\./, '');
  const baseRegHost = getRegistrableHost(baseHost);
  const candRegHost = getRegistrableHost(hostNoWww);
  const pathLower = u.pathname.toLowerCase();
  const baseDirPath = String(basePath || '/').toLowerCase().replace(/\/+$/, '');

  if (/^\/cdn-cgi\//i.test(pathLower)) {
    return { decision: 'exclude', reason: 'Cloudflare email protection / utility path' };
  }

  if (SOCIAL_OR_SHORTENER_HOSTS.has(hostNoWww) || SOCIAL_OR_SHORTENER_HOSTS.has(candRegHost)) {
    return { decision: 'exclude', reason: 'Social media or tracking redirect domain' };
  }

  if (NON_PROFILE_EXTENSIONS.test(pathLower)) {
    return { decision: 'exclude', reason: 'Image, document, or binary file URL' };
  }

  const relLower = String(relAttr || '').toLowerCase();
  if (/\b(nofollow\s+sponsored|sponsored|ugc\s+nofollow)\b/.test(relLower) && candRegHost !== baseRegHost) {
    return { decision: 'exclude', reason: 'Sponsored external link' };
  }
  if (relLower === 'next' || relLower === 'prev') {
    return { decision: 'exclude', reason: 'Pagination control link' };
  }

  const baseNorm = normalizeBusinessProfileUrl(baseUrl);
  if (baseNorm && norm.dedupeKey === baseNorm.dedupeKey) {
    return { decision: 'exclude', reason: 'Self-referencing current listing page' };
  }

  const isHomepagePath = pathLower === '/' || pathLower === '';
  if (isHomepagePath && candRegHost === baseRegHost) {
    return { decision: 'exclude', reason: 'Directory homepage URL' };
  }

  const segments = pathLower.split('/').filter(Boolean);
  const lastSeg = segments[segments.length - 1] || '';

  if (segments.some((s) => EXCLUDED_PATH_SEGMENTS.has(s))) {
    return { decision: 'exclude', reason: 'General website, policy, account, search, or utility page' };
  }

  if (/(?:privacy|terms|cookie-policy|disclaimer|accessibility|gdpr|sitemap|contact-us|about-us|licensing)/i.test(pathLower)) {
    return { decision: 'exclude', reason: 'Legal, policy, or general site page' };
  }

  if (/(?:sharer\.php|intent\/tweet|sharearticle|addtoany|mailto|tel:|download=|wcpages\/referral\.aspx|referraltype=)/i.test(norm.normalizedUrl)) {
    return { decision: 'exclude', reason: 'Share or tracking utility link' };
  }

  for (const [qk] of u.searchParams.entries()) {
    const kl = qk.toLowerCase();
    if (['q', 's', 'search', 'keyword', 'query', 'sort', 'order', 'orderby', 'filter', 'page', 'paged'].includes(kl) && u.searchParams.size === 1) {
      return { decision: 'exclude', reason: 'Search, filter, sort, or pagination URL' };
    }
  }
  if (/\/page\/\d+$/i.test(pathLower) || /\/(?:results|search)(?:\.[a-z]{2,5})?$/i.test(pathLower)) {
    return { decision: 'exclude', reason: 'Pagination or search results URL' };
  }
  for (const [qk] of norm.urlObj.searchParams.entries()) {
    if (['q', 's', 'search', 'keyword', 'adkeyword', 'query', 'sort', 'order', 'orderby', 'filter', 'page', 'paged', 'newmembersearch'].includes(qk.toLowerCase())) {
      return { decision: 'exclude', reason: 'Search/filter parameter URL' };
    }
  }

  if (segments.length <= 2 && segments.some((s) => CATEGORY_INDEX_SEGMENTS.has(s))) {
    return { decision: 'category', reason: 'Directory category/location index page', norm };
  }

  const anchorClean = cleanText(anchorText);
  if (anchorClean && EXCLUDED_ANCHOR_PHRASES.some((rx) => rx.test(anchorClean)) && !/^(?:visit\s+site)$/i.test(anchorClean)) {
    return { decision: 'exclude', reason: `Excluded link label (${anchorClean})` };
  }

  if (
    /(?:how-to|guide|tips|article|blog|post|solution|solutions|consulting|news|faq|what-is)/.test(pathLower) ||
    /\/business-(?:tips|guide|news|blog|solutions|services|consulting)/.test(pathLower)
  ) {
    return { decision: 'exclude', reason: 'Informational article containing business keyword' };
  }

  if (inNavChrome && !jsonLdMatch) {
    return { decision: 'exclude', reason: 'Navigation header, menu, or footer link' };
  }

  if (
    candRegHost === baseRegHost &&
    baseDirPath.length > 1 &&
    u.hostname.toLowerCase() !== baseHost.toLowerCase() &&
    /\.html?$/i.test(pathLower) &&
    !inRepeatingCard &&
    !jsonLdMatch
  ) {
    return { decision: 'exclude', reason: 'Cross-subdomain informational nav link' };
  }

  const cardResolved = resolveBusinessName(cardTitle);
  const anchorResolved = resolveBusinessName(anchorClean);
  const detectedName =
    (jsonLdMatch && jsonLdMatch.name !== 'Not Detected' ? jsonLdMatch.name : '') ||
    (anchorResolved !== 'Not Detected' ? anchorResolved : cardResolved);

  if (candRegHost !== baseRegHost) {
    const isValidExternalCard =
      (inRepeatingCard || hasCardSignals || Boolean(jsonLdMatch)) &&
      !/\b(?:google|bing|yahoo|apple|microsoft|adobe|cloudflare|w3\.org|schema\.org)\b/i.test(candRegHost);
    const fallbackItem = {
      id: `blh_${norm.dedupeKey}`,
      businessName: detectedName !== 'Not Detected' ? detectedName : u.hostname.replace(/^www\./, ''),
      profileUrl: norm.normalizedUrl,
      dedupeKey: norm.dedupeKey,
      sourcePageUrl: baseUrl,
      detectionMethod: isValidExternalCard ? 'Card Company Website' : 'General Website Link',
      confidenceLevel: isValidExternalCard ? 'Medium' : 'Low',
      extractionStatus: isValidExternalCard ? 'Extracted (Card Website)' : 'General Website Link',
      score: isValidExternalCard ? 52 : 26,
    };
    if (includeExternalCardSites && isValidExternalCard) {
      return { decision: 'include', item: { ...fallbackItem, extractionStatus: 'Extracted' } };
    }
    if (!jsonLdMatch) {
      return {
        decision: isValidExternalCard ? 'external-card-fallback' : 'general-fallback',
        reason: 'External company website link',
        item: fallbackItem,
      };
    }
  }

  const isChildUnderDir = candRegHost === baseRegHost && baseDirPath.length > 1 && pathLower.startsWith(baseDirPath + '/');
  if (isChildUnderDir && !inRepeatingCard && !hasCardSignals && /\([a-z]+\)$/i.test(lastSeg) && !/\d+$/.test(lastSeg)) {
    return { decision: 'category', reason: 'Subcategory filter page', norm };
  }

  let score = 0;
  const methods = [];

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
    methods.push('Directory Child Profile');
  }
  if (hasCardSignals) {
    score += 20;
  }
  if (PROFILE_PATH_HINTS.test(pathLower)) {
    score += 22;
    if (!methods.includes('DOM Listing Card')) methods.push('HTML Profile Pattern');
  }

  const hasIdParam = ['id', 'biz', 'business_id', 'listing_id', 'company_id', 'profile_id', 'vendor_id', 'slug', 'lid'].some((k) =>
    u.searchParams.has(k)
  );
  if (hasIdParam) {
    score += 18;
    if (!methods.length) methods.push('HTML Profile Pattern');
  }

  if (segments.length >= 2 && lastSeg.length >= 3 && !EXCLUDED_PATH_SEGMENTS.has(lastSeg)) {
    score += 10;
  }

  if (detectedName !== 'Not Detected') {
    score += 12;
  }

  if (/listing|card|result|directory|company|business|vendor|contractor|provider|entry|item|member|dealer|partner/i.test(parentClasses)) {
    score += 10;
  }

  if (/\b(?:reviews?|verified|phone|address|rating|hours|licensed)\b/i.test(cardContextText)) {
    score += 8;
  }

  if (segments.length === 1 && !inRepeatingCard && !jsonLdMatch && !hasIdParam && !isChildUnderDir) {
    score -= 22;
  }

  if (score < 22) {
    return {
      decision: 'general-fallback',
      reason: 'Insufficient strict directory signals',
      item: {
        id: `blh_${norm.dedupeKey}`,
        businessName: detectedName || 'Not Detected',
        profileUrl: norm.normalizedUrl,
        dedupeKey: norm.dedupeKey,
        sourcePageUrl: baseUrl,
        detectionMethod: 'General Website Link',
        confidenceLevel: 'Low',
        extractionStatus: 'General Page Link',
        score,
      },
    };
  }

  const confidenceLevel = score >= 60 ? 'High' : score >= 36 ? 'Medium' : 'Low';
  const detectionMethod = methods.length ? methods.join(' + ') : 'HTML Link Context';
  const extractionStatus =
    confidenceLevel === 'High'
      ? 'Verified Profile'
      : confidenceLevel === 'Medium'
      ? 'Extracted'
      : 'Uncertain Match';

  return {
    decision: 'include',
    item: {
      id: `blh_${norm.dedupeKey}`,
      businessName: detectedName || 'Not Detected',
      profileUrl: norm.normalizedUrl,
      dedupeKey: norm.dedupeKey,
      sourcePageUrl: baseUrl,
      detectionMethod,
      confidenceLevel,
      extractionStatus,
      score,
    },
  };
}

export function extractBusinessLinksFromDocument(doc, pageUrl, options = {}) {
  const urlObj = new URL(pageUrl);
  const baseHost = urlObj.hostname.toLowerCase();
  const baseRegHost = getRegistrableHost(baseHost);
  const basePath = urlObj.pathname || '/';
  const jsonLdMap = extractJsonLdBusinessEntities(doc, pageUrl);

  const isMenuClass = (cls) =>
    /(?:wsite-menu|navmenu|navmobile|navbar|main-menu|top-menu|site-nav|header-nav|footer-nav|dropdown-menu|megamenu|breadcrumb|skip-link|\bmenu\b|\bnav\b|\bheader\b|\bfooter\b)/i.test(
      String(cls || '')
    );

  const containerCounts = new Map();
  const candidateContainers = Array.from(
    doc.querySelectorAll('article, li, tr, [class*="card"], [class*="listing"], [class*="result"], [class*="company"], [class*="business"], [class*="vendor"], [class*="contractor"], [class*="entry"], [class*="directory"] > div, [itemtype*="LocalBusiness"], [itemtype*="Organization"]')
  );

  for (const el of candidateContainers) {
    if (isMenuClass(el.className)) continue;
    const firstCls = cleanText(el.className).split(' ').filter(Boolean).slice(0, 2).join('.');
    const sig = `${el.tagName}:${firstCls}:${el.parentElement ? el.parentElement.tagName : ''}`;
    containerCounts.set(sig, (containerCounts.get(sig) || 0) + 1);
  }

  const findListingCard = (anchor) => {
    let cur = anchor.parentElement;
    let depth = 0;
    while (cur && depth < 6) {
      const tag = cur.tagName;
      if (tag === 'NAV' || tag === 'HEADER' || tag === 'FOOTER' || tag === 'BODY') break;
      const cls = cleanText(cur.className);
      if (isMenuClass(cls)) break;
      const firstCls = cls.split(' ').filter(Boolean).slice(0, 2).join('.');
      const sig = `${tag}:${firstCls}:${cur.parentElement ? cur.parentElement.tagName : ''}`;
      const isRepeated = (containerCounts.get(sig) || 0) >= 2;
      const hasSemanticClass = /card|listing|result|business|company|vendor|contractor|provider|directory|entry|biz|member|dealer|partner/i.test(cls);
      const hasSchemaAttr = /LocalBusiness|Organization|Place/i.test(cur.getAttribute('itemtype') || '');
      if (isRepeated || hasSemanticClass || hasSchemaAttr) {
        return { card: cur, isRepeated: isRepeated || hasSchemaAttr };
      }
      cur = cur.parentElement;
      depth++;
    }
    return { card: null, isRepeated: false };
  };

  const results = [];
  const externalCardFallbacks = [];
  const generalFallbacks = [];
  const excludedCountRef = { count: 0 };
  const paginationUrls = [];
  const subcategoryUrls = [];
  const seenPagination = new Set();
  const seenSubcats = new Set();

  const linkNext = doc.querySelector('link[rel="next"]');
  if (linkNext && linkNext.getAttribute('href')) {
    const normNext = normalizeBusinessProfileUrl(linkNext.getAttribute('href'), pageUrl);
    if (normNext && getRegistrableHost(normNext.urlObj.hostname) === baseRegHost && !seenPagination.has(normNext.dedupeKey)) {
      seenPagination.add(normNext.dedupeKey);
      paginationUrls.push(normNext.normalizedUrl);
    }
  }

  const anchors = Array.from(doc.querySelectorAll('a[href]'));
  const totalDiscovered = anchors.length;

  for (const a of anchors) {
    const rawHref = a.getAttribute('href') || '';
    const anchorText = cleanText(a.textContent || a.getAttribute('aria-label') || a.getAttribute('title') || '');
    const relAttr = a.getAttribute('rel') || '';
    const inNavChrome = Boolean(
      a.closest('header, nav, footer, [role="navigation"], [role="banner"], [role="contentinfo"], .menu, .navbar, .wsite-menu-default, .wsite-menu-wrap, #navmobile, [class*="nav-"], [class*="menu-"]')
    );

    const normRaw = normalizeBusinessProfileUrl(rawHref, pageUrl);
    if (normRaw && getRegistrableHost(normRaw.urlObj.hostname) === baseRegHost) {
      const aria = cleanText(a.getAttribute('aria-label') || '');
      const isPagRel = /\bnext\b/i.test(relAttr) || /\bnext(\s+page)?\b/i.test(aria) || /^(?:next|next\s+page|next\s*›|›|»)$/i.test(anchorText);
      const hasPageParam = /[?&](?:page|paged)=\d+/i.test(normRaw.normalizedUrl) || /\/page\/\d+$/i.test(normRaw.urlObj.pathname);
      if ((isPagRel || (a.closest('.pagination, .pager, nav[aria-label*="page" i]') && hasPageParam)) && !seenPagination.has(normRaw.dedupeKey)) {
        seenPagination.add(normRaw.dedupeKey);
        paginationUrls.push(normRaw.normalizedUrl);
        excludedCountRef.count++;
        continue;
      }
    }

    const { card, isRepeated } = findListingCard(a);
    let cardTitle = '';
    let cardContextText = '';
    let hasCardSignals = false;
    if (card) {
      const heading = card.querySelector('h1, h2, h3, h4, [class*="name"], [class*="title"], [itemprop="name"]');
      if (heading) cardTitle = cleanText(heading.textContent);
      cardContextText = cleanText(card.textContent).slice(0, 320);
      hasCardSignals =
        /(?:\(\d{3}\)|\+?\d[\d\s\-().]{7,}|street|ave|blvd|rd\b|suite|reviews?|rating|★|\$\d)/i.test(cardContextText) ||
        Boolean(card.querySelector('[itemprop="telephone"], [itemprop="address"], [itemprop="name"], a[href^="tel:"]'));
    }

    const parentClasses = cleanText(
      [a.className, a.parentElement?.className, card?.className].filter(Boolean).join(' ')
    );

    const jsonLdMatch = normRaw ? jsonLdMap.get(normRaw.dedupeKey) || null : null;

    const evaluated = classifyCandidateLink({
      href: rawHref,
      baseUrl: pageUrl,
      basePath,
      anchorText,
      parentClasses,
      cardTitle,
      cardContextText,
      inNavChrome,
      inRepeatingCard: isRepeated,
      hasCardSignals,
      relAttr,
      jsonLdMatch,
      baseHost,
      includeExternalCardSites: Boolean(options.includeExternalCardSites),
    });

    if (evaluated.decision === 'category') {
      if (options.includeSubcategories && evaluated.norm && !seenSubcats.has(evaluated.norm.dedupeKey)) {
        seenSubcats.add(evaluated.norm.dedupeKey);
        subcategoryUrls.push(evaluated.norm.normalizedUrl);
      }
      excludedCountRef.count++;
      continue;
    }

    if (evaluated.decision === 'external-card-fallback' && evaluated.item) {
      externalCardFallbacks.push(evaluated.item);
      excludedCountRef.count++;
      continue;
    }

    if (evaluated.decision === 'general-fallback' && evaluated.item) {
      generalFallbacks.push(evaluated.item);
      excludedCountRef.count++;
      continue;
    }

    if (evaluated.decision === 'exclude') {
      excludedCountRef.count++;
      continue;
    }

    if (options.dynamicTag && evaluated.item) {
      evaluated.item.detectionMethod = `Dynamic DOM + ${evaluated.item.detectionMethod}`;
    }

    results.push(evaluated.item);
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

  if (results.length === 0) {
    if (externalCardFallbacks.length > 0) {
      results.push(...externalCardFallbacks);
      excludedCountRef.count = Math.max(0, excludedCountRef.count - externalCardFallbacks.length);
    } else if (generalFallbacks.length > 0) {
      results.push(...generalFallbacks);
      excludedCountRef.count = Math.max(0, excludedCountRef.count - generalFallbacks.length);
    }
  }

  const dedupedByKey = new Map();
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
      dedupedByKey.set(item.dedupeKey, { ...winner, businessName: pickName });
    }
  }

  return {
    items: Array.from(dedupedByKey.values()),
    totalDiscovered,
    excludedCount: excludedCountRef.count,
    paginationUrls,
    subcategoryUrls,
    hasDynamicShellSignals: Boolean(
      doc.querySelector('#root:empty, #app:empty, #__next:empty, script#__NEXT_DATA__, [data-reactroot]')
    ),
  };
}

export function extractFromHtmlTextExtension(html, pageUrl, options = {}) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(String(html || ''), 'text/html');
  return extractBusinessLinksFromDocument(doc, pageUrl, options);
}

export function formatCsvRows(items) {
  const headers = [
    'Business Name',
    'Business Profile URL',
    'Source Listing Page',
    'Detection Method',
    'Confidence Level',
  ];
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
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
