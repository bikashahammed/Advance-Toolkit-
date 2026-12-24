export interface CrawledPageInput {
  url: string;
  html: string;
  headers?: Record<string, string>;
}

export interface TechDetectionItem {
  name: string;
  category: string;
  confidence: 'High' | 'Medium' | 'Low';
  evidence: string;
}

export interface BusinessCollectorReport {
  inputUrl: string;
  crawledAt: string;
  fields: {
    firstName: string;
    lastName: string;
    jobTitle: string;
    personalEmail: string;
    personalLinkedIn: string;
    personalPhone: string;
    companyName: string;
    officialWebsite: string;
    publicBusinessEmail: string;
    fullAddress: string;
    phoneNumber: string;
    linkedInCompanyPage: string;
    facebookPage: string;
    instagramProfile: string;
    twitterXProfile: string;
    businessCategory: string;
    googleMapsLocation: string;
    businessDescription: string;
    operatingHours: string;
  };
  scannedPages: string[];
  emailsFound: string[];
  phonesFound: string[];
  warnings: string[];
}

export interface DiscoveredContactPerson {
  name: string;
  title: string;
  email: string;
  linkedIn: string;
  sourceUrl: string;
}

export interface DiscoveredDeptEmail {
  email: string;
  department: string;
  sourceUrl: string;
}

export interface BusinessContactResearchReport {
  inputUrl: string;
  crawledAt: string;
  fields: {
    publicBusinessEmail: string;
    officialContactEmail: string;
    salesDepartmentEmail: string;
    supportDepartmentEmail: string;
    marketingDepartmentEmail: string;
    publicProfessionalEmail: string;
    companyLinkedIn: string;
    publicProfessionalLinkedIn: string;
    officialWebsite: string;
    businessEmail: string;
    phoneNumber: string;
    fullAddress: string;
    city: string;
    state: string;
    country: string;
    industry: string;
    companySize: string;
    linkedInUrl: string;
    facebookUrl: string;
    contactPerson: string;
    jobTitle: string;
    personalBusinessEmail: string;
    sourceUrl: string;
  };
  discoveredContacts: DiscoveredContactPerson[];
  discoveredEmails: DiscoveredDeptEmail[];
  scannedPages: string[];
  warnings: string[];
}

export interface WebsiteAuditCheck {
  label: string;
  passed: boolean;
  detail: string;
}

export interface WebsiteBrokenLinkItem {
  url: string;
  status: number;
  ok: boolean;
  note: string;
}

export interface WebsiteCompetitorSummary {
  url: string;
  domain: string;
  reachable: boolean;
  status: number;
  latencyMs: number;
  overallScore: number;
  seoScore: number;
  securityScore: number;
  mobileScore: number;
  performanceScore: number;
  techCount: number;
  title: string;
  error?: string;
}

export interface WebsiteAnalysisReport {
  targetUrl: string;
  finalUrl: string;
  domain: string;
  analyzedAt: string;
  status: number;
  overallScore: number;
  scores: {
    seo: number;
    performance: number;
    security: number;
    mobile: number;
  };
  hosting: {
    provider: string;
    ipAddress: string;
    asnOrg: string;
    networkName: string;
    country: string;
    evidence: string;
  };
  domainInfo: {
    domain: string;
    registrar: string;
    createdDate: string;
    expiresDate: string;
    nameservers: string[];
    records: Record<string, Array<{ name: string; type: number; TTL: number; data: string }>>;
    spfPresent: boolean;
    dmarcPresent: boolean;
  };
  ssl: {
    httpsEnabled: boolean;
    valid: boolean;
    issuer: string;
    subject: string;
    validFrom: string;
    validTo: string;
    daysRemaining: number | null;
    protocol: string;
    hstsEnabled: boolean;
  };
  seo: {
    score: number;
    title: string;
    titleLength: number;
    metaDescription: string;
    descriptionLength: number;
    canonicalUrl: string;
    h1Count: number;
    h1Texts: string[];
    h2Count: number;
    imageCount: number;
    imagesMissingAlt: number;
    wordCount: number;
    hasStructuredData: boolean;
    hasOpenGraph: boolean;
    hasRobotsNoindex: boolean;
    checks: WebsiteAuditCheck[];
  };
  performance: {
    score: number;
    latencyMs: number;
    htmlBytes: number;
    compression: string;
    scriptCount: number;
    stylesheetCount: number;
    imageCount: number;
    renderBlockingScripts: number;
    checks: WebsiteAuditCheck[];
  };
  mobile: {
    score: number;
    hasViewportMeta: boolean;
    viewportContent: string;
    mobileFriendly: boolean;
    checks: WebsiteAuditCheck[];
  };
  metaTags: {
    title: string;
    description: string;
    canonical: string;
    robots: string;
    ogTitle: string;
    ogDescription: string;
    ogImage: string;
    twitterCard: string;
    charset: string;
    lang: string;
    author: string;
  };
  security: {
    score: number;
    https: boolean;
    hsts: string;
    csp: string;
    xFrameOptions: string;
    xContentTypeOptions: string;
    referrerPolicy: string;
    permissionsPolicy: string;
    mixedContentCount: number;
    checks: WebsiteAuditCheck[];
  };
  brokenLinks: {
    checkedCount: number;
    brokenCount: number;
    okCount: number;
    items: WebsiteBrokenLinkItem[];
  };
  technologies: TechDetectionItem[];
  trafficAndBacklinks: {
    trafficEstimateStatus: string;
    backlinkAnalysisStatus: string;
    outboundDomainsCount: number;
    outboundLinksCount: number;
    outboundDomainsSample: string[];
    note: string;
  };
  competitors: WebsiteCompetitorSummary[];
  recommendations: Array<{
    priority: 'High' | 'Medium' | 'Low';
    area: string;
    title: string;
    detail: string;
  }>;
}

const FREE_EMAIL_DOMAINS = new Set([
  'gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'aol.com',
  'icloud.com', 'proton.me', 'protonmail.com', 'live.com', 'msn.com',
  'zoho.com', 'yandex.com', 'mail.com', 'gmx.com',
]);

const GENERIC_EMAIL_PREFIXES = new Set([
  'info', 'contact', 'hello', 'hi', 'support', 'help', 'sales', 'office',
  'admin', 'administrator', 'team', 'careers', 'jobs', 'hr', 'billing',
  'accounts', 'noreply', 'no-reply', 'donotreply', 'service', 'marketing',
  'media', 'press', 'pr', 'enquiries', 'inquiries', 'mail', 'general', 'webmaster',
]);

const FAKE_EMAIL_DOMAINS = new Set([
  'example.com', 'example.org', 'example.net', 'test.com', 'domain.com',
  'yourdomain.com', 'sentry.io', 'wixpress.com', 'w3.org', 'schema.org',
]);

function decodeEntities(str: string): string {
  return String(str || '')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#64;|&#x40;/gi, '@')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(html: string): string {
  return decodeEntities(
    String(html || '')
      .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<\/(p|div|li|h[1-6]|tr|br|section|article|header|footer|address|dd|dt)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  );
}

export function extractUrlFromMessyInput(rawInput: string): string {
  const raw = String(rawInput || '').trim();
  if (!raw) return '';

  const stripTrailingPunct = (u: string) => {
    let out = u.replace(/[.,;:!?'">}]+$/g, '');
    while (out.endsWith(')')) {
      const opens = (out.match(/\(/g) || []).length;
      const closes = (out.match(/\)/g) || []).length;
      if (closes > opens) out = out.slice(0, -1).replace(/[.,;:!?'">}]+$/g, '');
      else break;
    }
    while (out.endsWith(']')) {
      const opens = (out.match(/\[/g) || []).length;
      const closes = (out.match(/\]/g) || []).length;
      if (closes > opens) out = out.slice(0, -1).replace(/[.,;:!?'">}]+$/g, '');
      else break;
    }
    return out;
  };

  // 1. Direct full http(s) URL anywhere inside noisy text/spaces
  const fullMatches = raw.match(/https?:\/\/[^\s<>"'`]+/gi);
  if (fullMatches && fullMatches.length > 0) {
    for (const m of fullMatches) {
      const cleaned = stripTrailingPunct(m);
      try {
        const u = new URL(cleaned);
        if (u.protocol === 'http:' || u.protocol === 'https:') {
          return u.toString();
        }
      } catch {
        // try next token
      }
    }
  }

  // 2. Domain / shortlink token surrounded by extra words/spaces (ignore emails)
  const tokens = raw.split(/[\s,;|<>"']+/).filter(Boolean);
  for (const tok of tokens) {
    if (tok.includes('@')) continue;
    const candidate = stripTrailingPunct(tok.replace(/^[(\[]+/, ''));
    if (/^(?:www\.)?[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z]{2,})+(?:\/[^\s]*)?$/i.test(candidate)) {
      try {
        const withProto = /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
        const u = new URL(withProto);
        if (u.hostname.includes('.')) return u.toString();
      } catch {
        // continue
      }
    }
  }

  return '';
}

function extractMeta(html: string, nameOrProp: string): string {
  const esc = nameOrProp.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re1 = new RegExp(`<meta[^>]+(?:name|property)=["']${esc}["'][^>]+content=["']([^"']*)["']`, 'i');
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:name|property)=["']${esc}["']`, 'i');
  const m = html.match(re1) || html.match(re2);
  return m && m[1] ? decodeEntities(m[1]) : '';
}

function extractLinkRel(html: string, rel: string): string {
  const esc = rel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re1 = new RegExp(`<link[^>]+rel=["'][^"']*\\b${esc}\\b[^"']*["'][^>]+href=["']([^"']+)["']`, 'i');
  const re2 = new RegExp(`<link[^>]+href=["']([^"']+)["'][^>]+rel=["'][^"']*\\b${esc}\\b[^"']*["']`, 'i');
  const m = html.match(re1) || html.match(re2);
  return m && m[1] ? m[1].trim() : '';
}

function extractJsonLdList(html: string): Array<Record<string, unknown>> {
  const results: Array<Record<string, unknown>> = [];
  const matches = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  const collect = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(collect);
      return;
    }
    const obj = node as Record<string, unknown>;
    if (obj['@type'] || obj.name || obj.address || obj.telephone || obj.email) {
      results.push(obj);
    }
    if (Array.isArray(obj['@graph'])) collect(obj['@graph']);
    if (obj.mainEntity) collect(obj.mainEntity);
    if (obj.publisher) collect(obj.publisher);
    if (obj.author) collect(obj.author);
    if (Array.isArray(obj.employee)) collect(obj.employee);
    if (Array.isArray(obj.founder)) collect(obj.founder);
  };
  for (const m of matches) {
    try {
      const parsed = JSON.parse(m[1].trim());
      collect(parsed);
    } catch {
      // ignore invalid json-ld
    }
  }
  return results;
}

export function cleanEmail(raw: string): string {
  let e = String(raw || '').trim();
  try {
    if (/%[0-9a-f]{2}/i.test(e)) {
      e = decodeURIComponent(e);
    }
  } catch {
    // keep raw if malformed percent encoding
  }
  e = e
    .replace(/^mailto:/i, '')
    .split(/[?#]/)[0]
    .replace(/^[<>"'()\[\],\s;:]+|[<>"'()\[\],\s;:]+$/g, '')
    .replace(/^(?:e-?mail|mail)\s*[:\-]+\s*/i, '');

  // Strip capitalized UI word glued onto a common lowercase TLD before lowercasing (e.g. .comPhone -> .com)
  e = e.replace(
    /\.(com|net|org|io|co|biz|info|us|uk|ca|au|de|fr|ai|app|dev|tech|store|shop|online|edu|gov|agency|studio)(?:[A-Z][a-zA-Z]*)$/,
    '.$1'
  );
  // Also strip glued lowercase UI suffixes like .comphone, .comcall, .comvisit, .comemail
  e = e.replace(
    /\.(com|net|org|edu|gov|info|biz|io|co)(?:phone|call|visit|fax|e?mail|hours|contact|address|follow|copyright|read|more|view|click|website)$/i,
    '.$1'
  );
  e = e.trim().toLowerCase();

  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,8}$/i.test(e)) return '';
  if (/\.(png|jpg|jpeg|gif|svg|webp|css|js|woff2?)$/i.test(e)) return '';
  const [local, dom = ''] = e.split('@');
  if (!local || !dom || local.length > 64) return '';
  if (FAKE_EMAIL_DOMAINS.has(dom)) return '';
  return e;
}

function cleanPhone(raw: string): string {
  const str = String(raw || '').replace(/^tel:/i, '').trim();
  const digits = str.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return '';
  if (/^0+$/.test(digits) || /^(\d)\1+$/.test(digits)) return '';
  if (/^(19|20)\d{2}(19|20)\d{2}$/.test(digits)) return '';
  return str.replace(/\s+/g, ' ');
}

function resolveAbsUrl(href: string, baseUrl: string): string {
  try {
    return new URL(href, baseUrl).toString();
  } catch {
    return '';
  }
}

function classifySocialUrlStrict(rawUrl: string): { platform: 'facebook' | 'instagram' | 'linkedinCompany' | 'linkedinPerson' | 'twitterX'; url: string } | null {
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    const h = u.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
    const p = u.pathname.replace(/\/+$/, '');
    const low = p.toLowerCase();
    if (['/sharer.php', '/share', '/intent/tweet', '/intent/user', '/dialog/share', '/plugins'].some((s) => low.startsWith(s))) {
      return null;
    }
    const clean = `${u.origin}${p || '/'}`;
    if (h === 'facebook.com' || h === 'fb.com') {
      if (!p || p === '/' || low.startsWith('/tr') || low.startsWith('/groups/discover')) return null;
      return { platform: 'facebook', url: clean };
    }
    if (h === 'instagram.com') {
      if (!p || p === '/' || ['/explore', '/accounts', '/reel', '/p'].some((s) => low.startsWith(s))) return null;
      return { platform: 'instagram', url: clean };
    }
    if (h === 'linkedin.com') {
      if (low.startsWith('/in/') || low.startsWith('/pub/')) {
        return { platform: 'linkedinPerson', url: clean };
      }
      if (low.startsWith('/company/') || low.startsWith('/school/')) {
        return { platform: 'linkedinCompany', url: clean };
      }
      return null;
    }
    if (h === 'twitter.com' || h === 'x.com') {
      if (!p || p === '/' || ['/home', '/explore', '/search', '/i', '/hashtag'].some((s) => low.startsWith(s))) return null;
      return { platform: 'twitterX', url: clean };
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizePureAddress(raw: string): string {
  let s = decodeEntities(
    String(raw || '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(?:p|div|li|tr|span|address)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  );
  if (!s) return '';

  // Remove leading label like "Address:" or "Location:"
  s = s.replace(/^(?:mailing\s+address|street\s+address|business\s+address|office\s+address|headquarters|hq|address|location|office)\s*[:\-–]+\s*/i, '');

  // Keep only clauses/lines before Phone / Tel / Fax / Email / Website / Hours markers
  const cutMarkerRx = /(?:^|[\n|•·,;\s])(?:phone(?:\s*(?:number|#|no\.?))?|tel(?:ephone|\.?)|call(?:\s+us)?|fax|mobile|mob\.?|cell(?:\s+phone)?|ph\.?|hotline|whatsapp|e-?mail(?:\s+address)?|mail\s*us|website|web|url|hours|opening\s+hours|business\s+hours|open\s*:\s*|mon(?:day)?[\s\-–]+(?:fri|sat|sun)|monday\s*[:\-]|follow\s+us)\b\s*[:\-–]?/i;
  const rawLines = s.split(/[\r\n|•·]+/);
  const keptLines: string[] = [];
  for (const rawLine of rawLines) {
    let line = rawLine.replace(/\s+/g, ' ').trim();
    if (!line) continue;

    // Strip out inline emails, URLs, mailto:, tel:, and phone numbers
    line = line
      .replace(/\b(?:mailto|tel):[^\s,;]+/gi, '')
      .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,12}/g, '')
      .replace(/(?:https?:\/\/|www\.)[^\s,;]+/gi, '')
      .replace(/(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/g, '')
      .replace(/\+\d[\d\s().\-]{6,18}\d/g, '')
      .trim();

    const markerMatch = cutMarkerRx.exec(line);
    if (markerMatch) {
      line = line.slice(0, markerMatch.index).trim();
    }

    line = line.replace(/^[,;:\-–\s]+|[,;:\-–\s]+$/g, '').trim();
    if (!line) continue;
    // Skip lines that are purely symbols/digits without street words (e.g. stray phone fragment)
    if (!/[A-Za-zÀ-ÖØ-öø-ÿ]{2,}/.test(line) && line.replace(/\D/g, '').length >= 7) continue;
    keptLines.push(line);
  }

  let joined = keptLines
    .join(', ')
    .replace(/\s*,\s*,+/g, ', ')
    .replace(/\s+/g, ' ')
    .replace(/^[,;:\-–|•·\s]+|[,;:\-–|•·\s]+$/g, '')
    .trim();

  // Final trailing cut if single-line address still contains glued phone/email label
  const finalCut = cutMarkerRx.exec(joined);
  if (finalCut) {
    joined = joined.slice(0, finalCut.index).replace(/^[,;:\-–\s]+|[,;:\-–\s]+$/g, '').trim();
  }

  if (joined.length < 6 || !/[A-Za-zÀ-ÖØ-öø-ÿ]{2,}/.test(joined)) return '';
  if (!/\d/.test(joined) && !/,/.test(joined)) return '';
  return joined;
}

function formatSchemaAddress(addr: unknown): { full: string; city: string; state: string; country: string } {
  if (!addr) return { full: '', city: '', state: '', country: '' };
  if (typeof addr === 'string') return { full: sanitizePureAddress(addr), city: '', state: '', country: '' };
  if (typeof addr === 'object') {
    const a = addr as Record<string, unknown>;
    const street = typeof a.streetAddress === 'string' ? a.streetAddress.trim() : '';
    const city = typeof a.addressLocality === 'string' ? a.addressLocality.trim() : '';
    const state = typeof a.addressRegion === 'string' ? a.addressRegion.trim() : '';
    const zip = typeof a.postalCode === 'string' ? a.postalCode.trim() : '';
    const countryObj = a.addressCountry;
    const country =
      typeof countryObj === 'string'
        ? countryObj.trim()
        : countryObj && typeof countryObj === 'object' && typeof (countryObj as Record<string, unknown>).name === 'string'
        ? String((countryObj as Record<string, unknown>).name).trim()
        : '';
    const full = sanitizePureAddress([street, city, [state, zip].filter(Boolean).join(' '), country].filter(Boolean).join(', '));
    return { full, city, state, country };
  }
  return { full: '', city: '', state: '', country: '' };
}

function parseAddressPartsFromString(addr: string): { city: string; state: string; country: string } {
  const parts = String(addr || '').split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 3) {
    const last = parts[parts.length - 1];
    const prev = parts[parts.length - 2];
    const cityCandidate = parts.length >= 4 ? parts[parts.length - 3] : parts[0];
    return {
      city: cityCandidate.replace(/\d+/g, '').trim(),
      state: prev.replace(/\d+/g, '').trim(),
      country: last.replace(/\d+/g, '').trim(),
    };
  }
  if (parts.length === 2) {
    return { city: parts[0], state: '', country: parts[1] };
  }
  return { city: '', state: '', country: '' };
}

export function extractCrawlerCandidateLinks(html: string, baseUrl: string): string[] {
  const out: string[] = [];
  let baseHost = '';
  try {
    baseHost = new URL(baseUrl).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return out;
  }
  const anchors = [...html.matchAll(/<a\b[^>]*\bhref=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)];
  const keywords = /contact|about|company|team|leadership|people|staff|location|locations|imprint|support|sales|reach/i;
  for (const m of anchors) {
    const abs = resolveAbsUrl(m[1], baseUrl);
    if (!abs || !/^https?:\/\//i.test(abs)) continue;
    try {
      const u = new URL(abs);
      const h = u.hostname.toLowerCase().replace(/^www\./, '');
      if (h !== baseHost) continue;
      if (/\.(pdf|jpg|jpeg|png|gif|svg|zip|mp4|css|js)$/i.test(u.pathname)) continue;
      const text = stripTags(m[2] || '');
      if (keywords.test(u.pathname) || keywords.test(text)) {
        const norm = `${u.origin}${u.pathname}`;
        if (!out.includes(norm)) out.push(norm);
      }
    } catch {
      // ignore
    }
  }
  const priority = (u: string) => {
    const low = u.toLowerCase();
    if (/contact/.test(low)) return 5;
    if (/team|leadership|people|staff/.test(low)) return 4;
    if (/about|company/.test(low)) return 3;
    if (/location/.test(low)) return 2;
    return 1;
  };
  return out.sort((a, b) => priority(b) - priority(a)).slice(0, 6);
}

export function detectTechnologiesFromHtmlAndHeaders(
  html: string,
  headers: Record<string, string | undefined> = {}
): TechDetectionItem[] {
  const items: TechDetectionItem[] = [];
  const add = (name: string, category: string, confidence: 'High' | 'Medium' | 'Low', evidence: string) => {
    if (!items.some((x) => x.name.toLowerCase() === name.toLowerCase() && x.category === category)) {
      items.push({ name, category, confidence, evidence });
    }
  };

  const server = (headers.server || '').trim();
  const poweredBy = (headers.poweredBy || headers['x-powered-by'] || '').trim();
  const cfRay = (headers.cfRay || headers['cf-ray'] || '').trim();
  const vercelId = (headers.vercelId || headers['x-vercel-id'] || '').trim();
  const via = (headers.via || '').trim();
  const xGenerator = (headers.xGenerator || headers['x-generator'] || '').trim();
  const shopifyStage = (headers.shopifyStage || headers['x-shopify-stage'] || '').trim();
  const wixReqId = (headers.wixRequestId || headers['x-wix-request-id'] || '').trim();

  if (server) {
    if (/cloudflare/i.test(server)) add('Cloudflare Edge', 'Web Server / CDN', 'High', `Server header: ${server}`);
    else if (/nginx/i.test(server)) add('Nginx', 'Web Server', 'High', `Server header: ${server}`);
    else if (/apache/i.test(server)) add('Apache HTTP Server', 'Web Server', 'High', `Server header: ${server}`);
    else if (/litespeed/i.test(server)) add('LiteSpeed', 'Web Server', 'High', `Server header: ${server}`);
    else if (/microsoft-iis/i.test(server)) add('Microsoft IIS', 'Web Server', 'High', `Server header: ${server}`);
    else if (/caddy/i.test(server)) add('Caddy', 'Web Server', 'High', `Server header: ${server}`);
    else if (/github\.com/i.test(server)) add('GitHub Pages', 'Hosting', 'High', `Server header: ${server}`);
    else if (/netlify/i.test(server)) add('Netlify', 'Hosting', 'High', `Server header: ${server}`);
    else add(server, 'Web Server', 'High', `HTTP Server header: ${server}`);
  }
  if (poweredBy) {
    if (/express/i.test(poweredBy)) add('Express.js (Node.js)', 'Backend Framework', 'High', `X-Powered-By: ${poweredBy}`);
    else if (/next\.js/i.test(poweredBy)) add('Next.js', 'Framework', 'High', `X-Powered-By: ${poweredBy}`);
    else if (/php/i.test(poweredBy)) add(`PHP (${poweredBy})`, 'Runtime', 'High', `X-Powered-By: ${poweredBy}`);
    else if (/asp\.net/i.test(poweredBy)) add('ASP.NET', 'Framework', 'High', `X-Powered-By: ${poweredBy}`);
    else if (/wp engine/i.test(poweredBy)) add('WP Engine', 'Hosting', 'High', `X-Powered-By: ${poweredBy}`);
    else add(poweredBy, 'Runtime / Platform', 'High', `X-Powered-By: ${poweredBy}`);
  }
  if (cfRay) add('Cloudflare', 'CDN / Security', 'High', `CF-Ray header (${cfRay})`);
  if (vercelId) add('Vercel', 'Hosting', 'High', `X-Vercel-Id header detected`);
  if (/cloudfront/i.test(via)) add('Amazon CloudFront', 'CDN / Hosting', 'High', `Via header: ${via}`);
  if (/varnish|fastly/i.test(via)) add('Fastly / Varnish', 'CDN / Cache', 'High', `Via header: ${via}`);
  if (shopifyStage) add('Shopify', 'E-commerce', 'High', `X-Shopify-Stage header detected`);
  if (wixReqId) add('Wix', 'CMS / Hosting', 'High', `X-Wix-Request-Id header detected`);
  if (xGenerator) add(xGenerator, 'CMS / Generator', 'High', `X-Generator header: ${xGenerator}`);

  const generator = extractMeta(html, 'generator');
  if (generator) {
    add(generator, 'CMS / Generator', 'High', `<meta name="generator" content="${generator}">`);
  }

  const scriptSrcs = [...html.matchAll(/<script[^>]+src=["']([^"']+)["']/gi)].map((m) => m[1]);
  const styleHrefs = [...html.matchAll(/<link[^>]+rel=["'][^"']*stylesheet[^"']*["'][^>]+href=["']([^"']+)["']/gi)].map((m) => m[1]);
  const joinedAssets = [...scriptSrcs, ...styleHrefs].join('\n');

  const rules: Array<{
    name: string;
    category: string;
    confidence: 'High' | 'Medium' | 'Low';
    test: () => boolean;
    evidence: string;
  }> = [
    { name: 'WordPress', category: 'CMS', confidence: 'High', test: () => /wp-content|wp-includes/i.test(html), evidence: 'wp-content / wp-includes asset paths' },
    { name: 'WooCommerce', category: 'E-commerce', confidence: 'High', test: () => /woocommerce/i.test(html), evidence: 'WooCommerce scripts or markup classes' },
    { name: 'Shopify', category: 'E-commerce', confidence: 'High', test: () => /cdn\.shopify\.com|Shopify\.theme/i.test(html), evidence: 'cdn.shopify.com or Shopify.theme object' },
    { name: 'Webflow', category: 'CMS / Builder', confidence: 'High', test: () => /data-wf-site|website-files\.com/i.test(html), evidence: 'data-wf-site attribute or website-files.com CDN' },
    { name: 'Wix', category: 'CMS / Builder', confidence: 'High', test: () => /static\.wixstatic\.com/i.test(html), evidence: 'static.wixstatic.com assets' },
    { name: 'Squarespace', category: 'CMS / Builder', confidence: 'High', test: () => /static1\.squarespace\.com/i.test(html), evidence: 'static1.squarespace.com assets' },
    { name: 'Drupal', category: 'CMS', confidence: 'High', test: () => /Drupal\.settings|\/sites\/default\/files/i.test(html), evidence: 'Drupal.settings or /sites/default/files' },
    { name: 'Ghost', category: 'CMS', confidence: 'High', test: () => /ghost\/|content=["']Ghost/i.test(html), evidence: 'Ghost CMS generator or assets' },
    { name: 'Framer', category: 'CMS / Builder', confidence: 'High', test: () => /framerusercontent\.com/i.test(html), evidence: 'framerusercontent.com CDN' },
    { name: 'HubSpot CMS', category: 'CMS / Marketing', confidence: 'High', test: () => /js\.hs-scripts\.com|hsforms\.net|hubspot/i.test(joinedAssets), evidence: 'HubSpot tracking / CMS scripts' },
    { name: 'Magento', category: 'E-commerce', confidence: 'High', test: () => /Mage\.Cookies|mage\/requirejs/i.test(html), evidence: 'Magento frontend JS signatures' },
    { name: 'Next.js', category: 'Framework', confidence: 'High', test: () => /__NEXT_DATA__|\/_next\//i.test(html), evidence: '__NEXT_DATA__ payload or /_next/ chunks' },
    { name: 'Nuxt.js', category: 'Framework', confidence: 'High', test: () => /__NUXT__|\/_nuxt\//i.test(html), evidence: '__NUXT__ state or /_nuxt/ bundles' },
    { name: 'Astro', category: 'Framework', confidence: 'High', test: () => /<astro-island|data-astro-cid/i.test(html), evidence: 'astro-island / data-astro-cid attributes' },
    { name: 'Gatsby', category: 'Framework', confidence: 'High', test: () => /___gatsby/i.test(html), evidence: '___gatsby root container' },
    { name: 'SvelteKit', category: 'Framework', confidence: 'High', test: () => /__sveltekit/i.test(html), evidence: '__sveltekit runtime script' },
    { name: 'Angular', category: 'Framework', confidence: 'High', test: () => /\bng-version=|\bng-app=/i.test(html), evidence: 'ng-version / ng-app DOM attributes' },
    { name: 'React', category: 'UI Library', confidence: 'High', test: () => /data-reactroot|data-reactid|react(\.production|\.min)?\.js/i.test(html), evidence: 'React DOM root or react bundle' },
    { name: 'Vue.js', category: 'UI Library', confidence: 'High', test: () => /data-v-[a-f0-9]+|vue(\.runtime)?(\.min)?\.js/i.test(html), evidence: 'Vue scoped data-v-* attributes or script' },
    { name: 'Alpine.js', category: 'UI Library', confidence: 'Medium', test: () => /\bx-data=["']|alpinejs/i.test(html), evidence: 'Alpine x-data directive or script' },
    { name: 'jQuery', category: 'JavaScript Library', confidence: 'High', test: () => /jquery([.-]\d|\.(min\.)?js)/i.test(joinedAssets), evidence: 'jQuery script asset' },
    { name: 'Tailwind CSS', category: 'CSS Framework', confidence: 'High', test: () => /--tw-ring|--tw-translate|tailwindcss/i.test(html), evidence: 'Tailwind CSS variables or stylesheet' },
    { name: 'Bootstrap', category: 'CSS Framework', confidence: 'High', test: () => /bootstrap(\.min)?\.(css|js)/i.test(joinedAssets), evidence: 'Bootstrap CSS/JS bundle' },
    { name: 'Font Awesome', category: 'UI / Icons', confidence: 'Medium', test: () => /fontawesome|use\.fontawesome\.com/i.test(joinedAssets), evidence: 'Font Awesome stylesheet or kit' },
    { name: 'Google Tag Manager / GA4', category: 'Analytics', confidence: 'High', test: () => /googletagmanager\.com|google-analytics\.com|gtag\(/i.test(html), evidence: 'googletagmanager.com / gtag() snippet' },
    { name: 'Meta Pixel', category: 'Analytics', confidence: 'High', test: () => /connect\.facebook\.net\/.*fbevents\.js|fbq\(/i.test(html), evidence: 'fbevents.js / fbq() call' },
    { name: 'Microsoft Clarity', category: 'Analytics', confidence: 'High', test: () => /clarity\.ms\/tag/i.test(html), evidence: 'clarity.ms telemetry script' },
    { name: 'Hotjar', category: 'Analytics', confidence: 'High', test: () => /static\.hotjar\.com/i.test(html), evidence: 'static.hotjar.com script' },
    { name: 'LinkedIn Insight Tag', category: 'Analytics', confidence: 'High', test: () => /snap\.licdn\.com\/li\.lms-analytics/i.test(html), evidence: 'snap.licdn.com insight tag' },
    { name: 'TikTok Pixel', category: 'Analytics', confidence: 'High', test: () => /analytics\.tiktok\.com/i.test(html), evidence: 'analytics.tiktok.com pixel' },
    { name: 'Plausible Analytics', category: 'Analytics', confidence: 'High', test: () => /plausible\.io\/js/i.test(html), evidence: 'plausible.io script' },
    { name: 'Stripe', category: 'Payments', confidence: 'High', test: () => /js\.stripe\.com/i.test(joinedAssets), evidence: 'js.stripe.com script' },
    { name: 'PayPal SDK', category: 'Payments', confidence: 'High', test: () => /paypal\.com\/sdk\/js/i.test(joinedAssets), evidence: 'paypal.com/sdk/js' },
    { name: 'Intercom / Support Chat', category: 'Customer Support', confidence: 'Medium', test: () => /widget\.intercom\.io|crisp\.chat|zendesk\.com|embed\.tawk\.to/i.test(joinedAssets + html), evidence: 'Intercom / Crisp / Zendesk / Tawk widget' },
    { name: 'Cloudflare Turnstile / Bot Guard', category: 'Security', confidence: 'High', test: () => /challenges\.cloudflare\.com\/turnstile/i.test(html), evidence: 'Cloudflare Turnstile challenge script' },
    { name: 'Google reCAPTCHA', category: 'Security', confidence: 'High', test: () => /google\.com\/recaptcha|gstatic\.com\/recaptcha/i.test(html), evidence: 'reCAPTCHA script asset' },
    { name: 'hCaptcha', category: 'Security', confidence: 'High', test: () => /hcaptcha\.com\/1\/api\.js/i.test(html), evidence: 'hCaptcha challenge script' },
    { name: 'JSON-LD Structured Data', category: 'SEO / Schema', confidence: 'High', test: () => /application\/ld\+json/i.test(html), evidence: 'Schema.org JSON-LD block' },
  ];

  for (const r of rules) {
    if (r.test()) {
      add(r.name, r.category, r.confidence, r.evidence);
    }
  }
  return items;
}

function splitLeaderFullName(rawName: string): { firstName: string; lastName: string } {
  const cleaned = decodeEntities(String(rawName || ''))
    .replace(/^(?:dr|mr|mrs|ms|miss|prof|sir)\.?\s+/i, '')
    .replace(/,\s*(?:phd|md|cpa|esq|mba|jr|sr|ii|iii)\.?$/i, '')
    .replace(/[^A-Za-zÀ-ÖØ-öø-ÿ.'\-\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || cleaned.length < 3 || cleaned.length > 60) return { firstName: '', lastName: '' };
  if (/\b(?:llc|inc|ltd|corp|company|services|plumbing|roofing|agency|group|solutions|team|contact|about|home|privacy|terms|chapters|regional|membership|directory|program|programs|events|committee|committees|resources|education|news|blog|board|chapter|association|council|benefits|insurance|training|certification|contractor|contractors|residential|commercial|spanish|english|texas|members|overview|welcome|mission|vision|history|careers|partners|sponsors|support|search|login|register|portal|account|officers|related|categories|category|links|licensing|results)\b/i.test(cleaned)) {
    return { firstName: '', lastName: '' };
  }
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return { firstName: parts[0], lastName: '' };
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
}

function scoreLeadershipTitle(title: string): number {
  const t = String(title || '').toLowerCase();
  if (/\b(?:owner|founder|co-founder|cofounder|proprietor)\b/.test(t)) return 100;
  if (/\b(?:ceo|chief executive)\b/.test(t)) return 95;
  if (/\b(?:president|managing director|managing partner|principal)\b/.test(t)) return 85;
  if (/\b(?:cto|cfo|coo|cmo|vp|vice president|director|partner)\b/.test(t)) return 75;
  if (/\b(?:head of|general manager|manager|lead)\b/.test(t)) return 60;
  return 10;
}

export function parseBusinessCollectorFromPages(
  pages: CrawledPageInput[],
  officialUrl: string,
  warnings: string[] = []
): BusinessCollectorReport {
  let companyName = '';
  let businessCategory = '';
  let fullAddress = '';
  let phoneNumber = '';
  let publicBusinessEmail = '';
  let googleMapsLocation = '';
  let facebookPage = '';
  let instagramProfile = '';
  let linkedInCompanyPage = '';
  let twitterXProfile = '';
  let businessDescription = '';
  let operatingHours = '';

  let firstName = '';
  let lastName = '';
  let jobTitle = '';
  let personalEmail = '';
  let personalLinkedIn = '';
  let personalPhone = '';

  const emailsFound: string[] = [];
  const phonesFound: string[] = [];
  const scannedPages: string[] = [];
  const leaderCandidates: Array<{
    firstName: string;
    lastName: string;
    jobTitle: string;
    email: string;
    linkedIn: string;
    phone: string;
    score: number;
  }> = [];

  for (const page of pages) {
    scannedPages.push(page.url);
    const html = page.html || '';
    const plain = stripTags(html);

    // 1. Metadata & Title
    const siteName = extractMeta(html, 'og:site_name');
    const titleTag = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').trim();
    if (!companyName && siteName) companyName = decodeEntities(siteName);
    if (!companyName && titleTag) {
      companyName = decodeEntities(titleTag.split(/[|\-–—]/)[0].trim());
    }

    const metaDesc = extractMeta(html, 'description') || extractMeta(html, 'og:description');
    if (!businessDescription && metaDesc) businessDescription = metaDesc;
    if (metaDesc) {
      for (const rm of metaDesc.matchAll(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,8})/g)) {
        const em = cleanEmail(rm[1]);
        if (em && !emailsFound.includes(em)) emailsFound.push(em);
        if (!publicBusinessEmail && em) publicBusinessEmail = em;
      }
      if (!fullAddress) {
        const metaAddrMatch = metaDesc.match(/\b(\d{1,6}\s+[A-Za-z0-9.'#\s-]{3,60}\s(?:St\.?|Street|Ave\.?|Avenue|Blvd\.?|Boulevard|Rd\.?|Road|Dr\.?|Drive|Ln\.?|Lane|Way|Pkwy|Parkway|Hwy|Highway|Suite|Ste\.?)[^|;\n]{0,60},\s*[A-Za-z.\s]{2,35},\s*[A-Z]{2}\s*,?\s*\d{5}(?:-\d{4})?)/i);
        if (metaAddrMatch && metaAddrMatch[1]) {
          const cleanM = sanitizePureAddress(metaAddrMatch[1]);
          if (cleanM) fullAddress = cleanM;
        }
      }
    }

    const metaCat = extractMeta(html, 'category') || extractMeta(html, 'classification');
    if (!businessCategory && metaCat) businessCategory = metaCat;

    // 2. JSON-LD (Organization + Person)
    const schemas = extractJsonLdList(html);
    for (const sc of schemas) {
      const types = Array.isArray(sc['@type']) ? sc['@type'].map(String) : sc['@type'] ? [String(sc['@type'])] : [];
      const orgLike = types.some((t) => /Organization|LocalBusiness|Corporation|Store|Restaurant|Medical|Legal|ProfessionalService|Agency|Company|Hotel/i.test(t));
      if (orgLike && typeof sc.name === 'string' && sc.name.trim()) {
        companyName = sc.name.trim();
      }
      if (types.some((t) => /^Person$/i.test(t)) && typeof sc.name === 'string' && sc.name.trim()) {
        const split = splitLeaderFullName(sc.name);
        if (split.firstName) {
          const jt = typeof sc.jobTitle === 'string' ? sc.jobTitle.trim() : '';
          const pEmail = typeof sc.email === 'string' ? cleanEmail(sc.email) : '';
          const pPhone = typeof sc.telephone === 'string' ? cleanPhone(sc.telephone) : '';
          const pLi = Array.isArray(sc.sameAs)
            ? String(sc.sameAs.find((u) => typeof u === 'string' && /linkedin\.com\/in\//i.test(u)) || '')
            : typeof sc.sameAs === 'string' && /linkedin\.com\/in\//i.test(sc.sameAs)
            ? sc.sameAs
            : '';
          if (pEmail && !emailsFound.includes(pEmail)) emailsFound.push(pEmail);
          leaderCandidates.push({
            firstName: split.firstName,
            lastName: split.lastName,
            jobTitle: jt,
            email: pEmail,
            linkedIn: pLi ? classifySocialUrlStrict(pLi)?.url || pLi : '',
            phone: pPhone,
            score: scoreLeadershipTitle(jt) + 20,
          });
        }
      }
      const specificCat = types.find((t) => !/^(WebSite|WebPage|BreadcrumbList|ImageObject|SearchAction|ListItem|Organization|Thing|Person)$/i.test(t));
      if (!businessCategory && specificCat) {
        businessCategory = specificCat.replace(/([a-z])([A-Z])/g, '$1 $2');
      }
      if (!businessDescription && typeof sc.description === 'string' && sc.description.trim()) {
        businessDescription = sc.description.trim();
      }
      if (!fullAddress && sc.address) {
        const parsedAddr = formatSchemaAddress(sc.address);
        if (parsedAddr.full) fullAddress = parsedAddr.full;
      }
      if (typeof sc.telephone === 'string' && orgLike) {
        const p = cleanPhone(sc.telephone);
        if (p && !phonesFound.includes(p)) phonesFound.push(p);
        if (!phoneNumber && p) phoneNumber = p;
      } else if (typeof sc.telephone === 'string' && !types.some((t) => /^Person$/i.test(t))) {
        const p = cleanPhone(sc.telephone);
        if (p && !phonesFound.includes(p)) phonesFound.push(p);
        if (!phoneNumber && p) phoneNumber = p;
      }
      if (typeof sc.email === 'string' && !types.some((t) => /^Person$/i.test(t))) {
        const e = cleanEmail(sc.email);
        if (e && !emailsFound.includes(e)) emailsFound.push(e);
        if (!publicBusinessEmail && e) publicBusinessEmail = e;
      }
      if (!googleMapsLocation && typeof sc.hasMap === 'string' && sc.hasMap.includes('google')) {
        googleMapsLocation = sc.hasMap.trim();
      }
      if (!operatingHours) {
        if (typeof sc.openingHours === 'string') {
          operatingHours = sc.openingHours;
        } else if (Array.isArray(sc.openingHours)) {
          operatingHours = sc.openingHours.join('; ');
        } else if (Array.isArray(sc.openingHoursSpecification)) {
          const specs = (sc.openingHoursSpecification as Array<Record<string, unknown>>)
            .map((s) => `${Array.isArray(s.dayOfWeek) ? s.dayOfWeek.join(', ') : s.dayOfWeek || ''} ${s.opens || ''}-${s.closes || ''}`.trim())
            .filter(Boolean);
          if (specs.length) operatingHours = specs.join(' | ');
        }
      }
      if (Array.isArray(sc.sameAs)) {
        for (const sUrl of sc.sameAs) {
          if (typeof sUrl !== 'string') continue;
          const cls = classifySocialUrlStrict(sUrl);
          if (!cls) continue;
          if (cls.platform === 'facebook' && !facebookPage) facebookPage = cls.url;
          if (cls.platform === 'instagram' && !instagramProfile) instagramProfile = cls.url;
          if (cls.platform === 'linkedinCompany' && !linkedInCompanyPage) linkedInCompanyPage = cls.url;
          if (cls.platform === 'linkedinPerson' && !personalLinkedIn) personalLinkedIn = cls.url;
          if (cls.platform === 'twitterX' && !twitterXProfile) twitterXProfile = cls.url;
        }
      }
    }

    // 3. Links, iframes, mailto, tel, maps
    const hrefMatches = [...html.matchAll(/(?:href|src)=["']([^"']+)["']/gi)];
    for (const hm of hrefMatches) {
      const val = hm[1].trim();
      if (/^mailto:/i.test(val)) {
        const em = cleanEmail(val);
        if (em && !emailsFound.includes(em)) emailsFound.push(em);
        if (!publicBusinessEmail && em) publicBusinessEmail = em;
      } else if (/^tel:/i.test(val)) {
        const ph = cleanPhone(val);
        if (ph && !phonesFound.includes(ph)) phonesFound.push(ph);
        if (!phoneNumber && ph) phoneNumber = ph;
      } else if (/google\.[a-z.]+\/maps|maps\.google\.com|g\.page|maps\.app\.goo\.gl/i.test(val)) {
        if (!googleMapsLocation && /^https?:\/\//i.test(val)) {
          googleMapsLocation = decodeEntities(val);
        }
      } else if (/^https?:\/\//i.test(val)) {
        const cls = classifySocialUrlStrict(val);
        if (cls) {
          if (cls.platform === 'facebook' && !facebookPage) facebookPage = cls.url;
          if (cls.platform === 'instagram' && !instagramProfile) instagramProfile = cls.url;
          if (cls.platform === 'linkedinCompany' && !linkedInCompanyPage) linkedInCompanyPage = cls.url;
          if (cls.platform === 'linkedinPerson' && !personalLinkedIn) personalLinkedIn = cls.url;
          if (cls.platform === 'twitterX' && !twitterXProfile) twitterXProfile = cls.url;
        }
      }
    }

    // 4. Clean Plain Text Emails (never capturing glued UI text)
    const emailMatches = [...plain.matchAll(/(?:^|[\s:;,<("'\[\]|])([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,8})(?=$|[\s.,;:)>\]"'!?\-|])/g)];
    for (const rm of emailMatches) {
      const em = cleanEmail(rm[1]);
      if (em && !emailsFound.includes(em)) emailsFound.push(em);
      if (!publicBusinessEmail && em) publicBusinessEmail = em;
    }

    const phoneLabeled = [...plain.matchAll(/(?:phone|tel\.?|telephone|call\s+us|hotline|office|toll[\s-]*free|main)\s*[:\-]?\s*(\+?\d[\d\s().\-]{6,18}\d)/gi)];
    for (const pm of phoneLabeled) {
      const ph = cleanPhone(pm[1]);
      if (ph && !phonesFound.includes(ph)) phonesFound.push(ph);
      if (!phoneNumber && ph) phoneNumber = ph;
    }

    // Direct / Mobile / Owner labeled phone -> Personal Phone candidate
    const personalPhoneMatch = plain.match(/(?:direct(?:\s+line)?|mobile|cell|owner\s+phone|personal\s+phone)\s*[:\-]\s*(\+?\d[\d\s().\-]{6,18}\d)/i);
    if (personalPhoneMatch && !personalPhone) {
      personalPhone = cleanPhone(personalPhoneMatch[1]);
    }

    // 5. Executive / Owner / Leadership HTML Card & Text Detection
    const roleTerms = 'Founder|Co-Founder|Cofounder|Owner|Proprietor|CEO|Chief Executive Officer|President|Managing Director|Managing Partner|Principal|CTO|CFO|COO|VP|Vice President|Director|Partner|General Manager|Head of [A-Za-z &]{2,24}';
    const cardPatternA = new RegExp(
      `<(?:h[2-5]|strong|b|p|div|span)[^>]*>\\s*([A-Z][a-zA-Z.'-]+(?:\\s+[A-Z][a-zA-Z.'-]+){1,2})\\s*<\\/(?:h[2-5]|strong|b|p|div|span)>\\s*(?:<[^>]+>\\s*)*([^<]{0,55}(?:${roleTerms})[^<]{0,35})`,
      'gi'
    );
    const cardPatternB = new RegExp(
      `<(?:p|span|div|small|strong)[^>]*>\\s*([^<]{0,50}(?:${roleTerms})[^<]{0,25})\\s*<\\/(?:p|span|div|small|strong)>\\s*(?:<[^>]+>\\s*)*<(?:h[2-5]|strong|p|div)[^>]*>\\s*([A-Z][a-zA-Z.'-]+(?:\\s+[A-Z][a-zA-Z.'-]+){1,2})\\s*<\\/(?:h[2-5]|strong|p|div)>`,
      'gi'
    );

    const inspectLeaderMatch = (rawName: string, rawTitle: string, matchIdx: number) => {
      const split = splitLeaderFullName(rawName);
      if (!split.firstName) return;
      const jt = decodeEntities(rawTitle).slice(0, 75);
      const fwdSlice = html.slice(matchIdx, Math.min(html.length, matchIdx + 550));
      const backSlice = html.slice(Math.max(0, matchIdx - 120), matchIdx);
      const pickEmails = (s: string) =>
        [...s.matchAll(/mailto:([^"'?#\s>]+)/gi)]
          .map((m) => cleanEmail(m[1]))
          .filter((e) => e && !GENERIC_EMAIL_PREFIXES.has(e.split('@')[0]));
      const ctxEmail = pickEmails(fwdSlice)[0] || pickEmails(backSlice)[0] || '';
      const liRe = /https?:\/\/(?:[a-z]+\.)?linkedin\.com\/in\/[a-zA-Z0-9_%-]+\/?/i;
      const ctxLiRaw = (fwdSlice.match(liRe) || backSlice.match(liRe))?.[0] || '';
      const ctxLi = ctxLiRaw ? classifySocialUrlStrict(ctxLiRaw)?.url || '' : '';
      const pickPhone = (s: string) => {
        const plainCtx = stripTags(s);
        const m =
          s.match(/tel:([^"'\s>]+)/i) ||
          plainCtx.match(/(?:direct|mobile|cell)\s*[:\-]?\s*([+(]?\d[\d\s().\-]{6,18}\d)/i) ||
          plainCtx.match(/(?:phone)\s*[:\-]?\s*([+(]?\d[\d\s().\-]{6,18}\d)/i);
        return m ? cleanPhone(m[1]) : '';
      };
      const ctxPhone = pickPhone(fwdSlice) || pickPhone(backSlice) || '';

      leaderCandidates.push({
        firstName: split.firstName,
        lastName: split.lastName,
        jobTitle: jt,
        email: ctxEmail,
        linkedIn: ctxLi,
        phone: ctxPhone,
        score: scoreLeadershipTitle(jt) + (ctxEmail ? 15 : 0) + (ctxLi ? 15 : 0),
      });
    };

    let lm: RegExpExecArray | null;
    while ((lm = cardPatternA.exec(html)) !== null && leaderCandidates.length < 20) {
      inspectLeaderMatch(lm[1], lm[2], lm.index);
    }
    while ((lm = cardPatternB.exec(html)) !== null && leaderCandidates.length < 20) {
      inspectLeaderMatch(lm[2], lm[1], lm.index);
    }

    const inlineLeaderRe = /(?:founded by|founder[:\-\s]+|owner[:\-\s]+|ceo[:\-\s]+)([A-Z][a-zA-Z.'-]+(?:\s+[A-Z][a-zA-Z.'-]+){1,2})/gi;
    while ((lm = inlineLeaderRe.exec(plain)) !== null && leaderCandidates.length < 20) {
      const split = splitLeaderFullName(lm[1]);
      if (split.firstName) {
        const prefix = lm[0].toLowerCase().includes('ceo')
          ? 'CEO'
          : lm[0].toLowerCase().includes('owner')
          ? 'Owner'
          : 'Founder';
        leaderCandidates.push({
          firstName: split.firstName,
          lastName: split.lastName,
          jobTitle: prefix,
          email: '',
          linkedIn: '',
          phone: '',
          score: scoreLeadershipTitle(prefix) - 5,
        });
      }
    }

    if (!fullAddress) {
      const addrTag = html.match(/<address[^>]*>([\s\S]*?)<\/address>/i);
      if (addrTag) {
        const cleanedAddr = sanitizePureAddress(addrTag[1]);
        if (cleanedAddr && cleanedAddr.length <= 220 && /\d/.test(cleanedAddr)) fullAddress = cleanedAddr;
      }
    }
    if (!fullAddress) {
      const addrRe = plain.match(/(?:address|location|headquarters|office)\s*[:\-]\s*([^\n]{10,160})/i);
      if (addrRe && addrRe[1]) {
        const cleanedAddr = sanitizePureAddress(addrRe[1]);
        if (cleanedAddr) fullAddress = cleanedAddr;
      }
    }

    if (!fullAddress) {
      const streetRe = plain.match(/\b(\d{1,6}\s+[A-Za-z0-9.'#\s-]{3,55}\s(?:St\.?|Street|Ave\.?|Avenue|Blvd\.?|Boulevard|Rd\.?|Road|Dr\.?|Drive|Ln\.?|Lane|Way|Pkwy|Parkway|Hwy|Highway)(?:\s+(?:Suite|Ste\.?|PMB|Unit|#)\s*[A-Za-z0-9-]+)*[^|;\n]{0,45}[,|]\s*[A-Za-z.\s]{2,35},?\s*[A-Z]{2}\s*,?\s*\d{5}(?:-\d{4})?)/);
      if (streetRe && streetRe[1]) {
        const cleanedAddr = sanitizePureAddress(streetRe[1].replace(/\s*\|\s*/g, ', '));
        if (cleanedAddr && /\d/.test(cleanedAddr)) fullAddress = cleanedAddr;
      }
    }

    if (!operatingHours) {
      const hrsRe = plain.match(/(?:hours|opening\s+hours|business\s+hours|open)\s*[:\-]\s*([^\n]{8,120}(?:am|pm|24\/7|mon|tue|wed|thu|fri|sat|sun)[^\n]{0,80})/i);
      if (hrsRe && hrsRe[1]) {
        operatingHours = hrsRe[1]
          .replace(/\s+(?:get a free|click here|learn more|request|schedule|call us|book now|contact us).*$/i, '')
          .trim();
      }
    }
  }

  // Rank & select top executive / owner contact
  if (leaderCandidates.length > 0) {
    leaderCandidates.sort((a, b) => b.score - a.score);
    const best = leaderCandidates[0];
    firstName = best.firstName;
    lastName = best.lastName;
    jobTitle = best.jobTitle;
    if (best.email) personalEmail = best.email;
    if (best.linkedIn) personalLinkedIn = best.linkedIn;
    if (best.phone && !personalPhone) personalPhone = best.phone;
  }

  // Separate Company Email vs Personal Email cleanly
  let hostDomain = '';
  let apexDomain = '';
  try {
    hostDomain = new URL(officialUrl).hostname.toLowerCase().replace(/^www\./, '');
    const dParts = hostDomain.split('.').filter(Boolean);
    apexDomain = dParts.length >= 2 ? dParts.slice(-2).join('.') : hostDomain;
  } catch {
    // ignore
  }
  const matchesCompanyHost = (e: string) =>
    Boolean(hostDomain && (e.endsWith(`@${hostDomain}`) || e.endsWith(`.@${hostDomain}`) || (apexDomain && e.endsWith(`@${apexDomain}`))));
  const genericCompanyEmail = emailsFound.find(
    (e) =>
      GENERIC_EMAIL_PREFIXES.has(e.split('@')[0]) &&
      (!hostDomain || matchesCompanyHost(e))
  );
  const domainMatchEmail = emailsFound.find((e) => matchesCompanyHost(e));
  if (genericCompanyEmail) publicBusinessEmail = genericCompanyEmail;
  else if (domainMatchEmail) publicBusinessEmail = domainMatchEmail;
  else if (!publicBusinessEmail && emailsFound.length > 0) {
    const anyGeneric = emailsFound.find((e) => GENERIC_EMAIL_PREFIXES.has(e.split('@')[0]));
    if (anyGeneric) publicBusinessEmail = anyGeneric;
  }

  if (!personalEmail) {
    const fnLow = firstName.toLowerCase();
    const lnLow = lastName.toLowerCase();
    const matchedByName = firstName
      ? emailsFound.find((e) => {
          const loc = e.split('@')[0];
          return (
            !GENERIC_EMAIL_PREFIXES.has(loc) &&
            (loc.includes(fnLow) || (lnLow && loc.includes(lnLow)))
          );
        })
      : '';
    const nonGeneric = emailsFound.find((e) => !GENERIC_EMAIL_PREFIXES.has(e.split('@')[0]));
    personalEmail = matchedByName || nonGeneric || '';
  }

  const orNotFound = (v: string) => (v && v.trim() ? v.trim() : 'Not Found');

  return {
    inputUrl: officialUrl,
    crawledAt: new Date().toISOString(),
    fields: {
      firstName: orNotFound(firstName),
      lastName: orNotFound(lastName),
      jobTitle: orNotFound(jobTitle),
      personalEmail: orNotFound(personalEmail),
      personalLinkedIn: orNotFound(personalLinkedIn),
      personalPhone: orNotFound(personalPhone),
      companyName: orNotFound(companyName),
      officialWebsite: officialUrl,
      publicBusinessEmail: orNotFound(publicBusinessEmail),
      fullAddress: orNotFound(sanitizePureAddress(fullAddress)),
      phoneNumber: orNotFound(phoneNumber),
      linkedInCompanyPage: orNotFound(linkedInCompanyPage),
      facebookPage: orNotFound(facebookPage),
      instagramProfile: orNotFound(instagramProfile),
      twitterXProfile: orNotFound(twitterXProfile),
      businessCategory: orNotFound(businessCategory),
      googleMapsLocation: orNotFound(googleMapsLocation),
      businessDescription: orNotFound(businessDescription),
      operatingHours: orNotFound(operatingHours),
    },
    scannedPages,
    emailsFound,
    phonesFound,
    warnings,
  };
}

export function parseBusinessContactResearchFromPages(
  pages: CrawledPageInput[],
  officialUrl: string,
  warnings: string[] = []
): BusinessContactResearchReport {
  const collector = parseBusinessCollectorFromPages(pages, officialUrl, warnings);
  const discoveredEmails: DiscoveredDeptEmail[] = [];
  const discoveredContacts: DiscoveredContactPerson[] = [];

  let officialContactEmail = '';
  let salesDepartmentEmail = '';
  let supportDepartmentEmail = '';
  let marketingDepartmentEmail = '';
  let publicProfessionalEmail = '';
  let publicProfessionalLinkedIn = '';
  let city = '';
  let state = '';
  let country = '';
  let industry = collector.fields.businessCategory !== 'Not Found' ? collector.fields.businessCategory : '';
  let companySize = '';

  const seenEmails = new Set<string>();
  const addDiscoveredEmail = (email: string, pageUrl: string, contextText = '') => {
    const clean = cleanEmail(email);
    if (!clean) return;
    const local = clean.split('@')[0];
    const dom = clean.split('@')[1] || '';

    let dept = 'General';
    if (/^(sales|bizdev|business|partners|partnerships)/i.test(local) || /sales/i.test(contextText)) {
      dept = 'Sales';
      if (!salesDepartmentEmail) salesDepartmentEmail = clean;
    } else if (/^(support|help|care|service|cs|helpdesk)/i.test(local) || /support|customer service/i.test(contextText)) {
      dept = 'Support';
      if (!supportDepartmentEmail) supportDepartmentEmail = clean;
    } else if (/^(marketing|media|press|pr|comms|communications|growth)/i.test(local) || /marketing|press/i.test(contextText)) {
      dept = 'Marketing';
      if (!marketingDepartmentEmail) marketingDepartmentEmail = clean;
    } else if (/^(contact|hello|info|office|enquiries|inquiries)/i.test(local)) {
      dept = 'Official Contact';
      if (!officialContactEmail) officialContactEmail = clean;
    } else if (!GENERIC_EMAIL_PREFIXES.has(local) && !FREE_EMAIL_DOMAINS.has(dom)) {
      dept = 'Public Professional';
      if (!publicProfessionalEmail) publicProfessionalEmail = clean;
    }

    if (!seenEmails.has(clean)) {
      seenEmails.add(clean);
      discoveredEmails.push({ email: clean, department: dept, sourceUrl: pageUrl });
    }
  };

  for (const page of pages) {
    const html = page.html || '';
    const plain = stripTags(html);

    // Check emails
    const mailtos = [...html.matchAll(/mailto:([^"'?#\s>]+)/gi)];
    for (const m of mailtos) addDiscoveredEmail(m[1], page.url);
    const plainEmails = plain.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,12}/g) || [];
    for (const e of plainEmails) addDiscoveredEmail(e, page.url);

    // Check LinkedIn person links & company size & address parts
    const hrefs = [...html.matchAll(/href=["'](https?:\/\/[^"']+)["']/gi)];
    for (const hm of hrefs) {
      const cls = classifySocialUrlStrict(hm[1]);
      if (cls && cls.platform === 'linkedinPerson' && !publicProfessionalLinkedIn) {
        publicProfessionalLinkedIn = cls.url;
      }
    }

    // Schema.org Person & Organization details
    const schemas = extractJsonLdList(html);
    for (const sc of schemas) {
      const types = Array.isArray(sc['@type']) ? sc['@type'].map(String) : sc['@type'] ? [String(sc['@type'])] : [];
      if (types.some((t) => /^Person$/i.test(t)) && typeof sc.name === 'string' && sc.name.trim()) {
        const name = sc.name.trim();
        const title = typeof sc.jobTitle === 'string' ? sc.jobTitle.trim() : '';
        const email = typeof sc.email === 'string' ? cleanEmail(sc.email) : '';
        const li = Array.isArray(sc.sameAs)
          ? String(sc.sameAs.find((u) => typeof u === 'string' && u.includes('linkedin.com/in/')) || '')
          : '';
        if (!discoveredContacts.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
          discoveredContacts.push({ name, title, email, linkedIn: li, sourceUrl: page.url });
        }
        if (email) addDiscoveredEmail(email, page.url);
      }
      if (sc.address) {
        const a = formatSchemaAddress(sc.address);
        if (!city && a.city) city = a.city;
        if (!state && a.state) state = a.state;
        if (!country && a.country) country = a.country;
      }
      if (!companySize && sc.numberOfEmployees) {
        const ne = sc.numberOfEmployees as Record<string, unknown>;
        if (typeof ne === 'number' || typeof ne === 'string') {
          companySize = `${ne} employees`;
        } else if (ne && typeof ne === 'object' && (ne.value || ne.minValue)) {
          companySize = `${ne.value || `${ne.minValue}-${ne.maxValue || ''}`} employees`;
        }
      }
    }

    // Plain text company size & industry
    if (!companySize) {
      const sizeM = plain.match(/\b(\d{1,3}(?:,\d{3})?\+?|\d+\s*[-–]\s*\d+)\s+employees\b/i);
      if (sizeM) companySize = `${sizeM[1]} employees`;
    }
    if (!industry) {
      const indM = plain.match(/(?:industry|sector)\s*[:\-]\s*([A-Za-z0-9 &\/,-]{3,50})/i);
      if (indM && indM[1]) industry = indM[1].trim();
    }

    // Team/leadership card heuristic on team/about pages
    if (/team|about|leadership|people|company/i.test(page.url)) {
      const teamPattern = /<(?:h[2-5]|strong|p|div)[^>]*>([A-Z][a-z]+(?:\s+[A-Z][a-z.'-]+){1,2})<\/(?:h[2-5]|strong|p|div)>\s*<(?:p|span|div|small)[^>]*>\s*([^<]{3,60}(?:CEO|CTO|CFO|COO|Founder|Co-Founder|Director|President|VP|Vice President|Manager|Head of|Lead|Partner|Principal)[^<]{0,40})\s*<\/(?:p|span|div|small)>/gi;
      let tm: RegExpExecArray | null;
      while ((tm = teamPattern.exec(html)) !== null && discoveredContacts.length < 15) {
        const name = decodeEntities(tm[1]);
        const title = decodeEntities(tm[2]);
        if (name && title && !discoveredContacts.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
          discoveredContacts.push({
            name,
            title,
            email: '',
            linkedIn: publicProfessionalLinkedIn || '',
            sourceUrl: page.url,
          });
        }
      }
    }
  }

  if ((!city || !country) && collector.fields.fullAddress !== 'Not Found') {
    const parts = parseAddressPartsFromString(collector.fields.fullAddress);
    if (!city) city = parts.city;
    if (!state) state = parts.state;
    if (!country) country = parts.country;
  }

  const bestContact = discoveredContacts[0];
  const publicBusinessEmail = collector.fields.publicBusinessEmail;
  if (!officialContactEmail && publicBusinessEmail !== 'Not Found') {
    officialContactEmail = publicBusinessEmail;
  }
  const personalBusinessEmail = bestContact?.email || publicProfessionalEmail || '';
  const orNotFound = (v: string) => (v && v.trim() ? v.trim() : 'Not Found');

  return {
    inputUrl: officialUrl,
    crawledAt: new Date().toISOString(),
    fields: {
      publicBusinessEmail,
      officialContactEmail: orNotFound(officialContactEmail),
      salesDepartmentEmail: orNotFound(salesDepartmentEmail),
      supportDepartmentEmail: orNotFound(supportDepartmentEmail),
      marketingDepartmentEmail: orNotFound(marketingDepartmentEmail),
      publicProfessionalEmail: orNotFound(publicProfessionalEmail),
      companyLinkedIn: collector.fields.linkedInCompanyPage,
      publicProfessionalLinkedIn: orNotFound(publicProfessionalLinkedIn),
      officialWebsite: officialUrl,
      businessEmail: publicBusinessEmail,
      phoneNumber: collector.fields.phoneNumber,
      fullAddress: collector.fields.fullAddress,
      city: orNotFound(city),
      state: orNotFound(state),
      country: orNotFound(country),
      industry: orNotFound(industry),
      companySize: orNotFound(companySize),
      linkedInUrl: collector.fields.linkedInCompanyPage,
      facebookUrl: collector.fields.facebookPage,
      contactPerson: orNotFound(bestContact?.name || ''),
      jobTitle: orNotFound(bestContact?.title || ''),
      personalBusinessEmail: orNotFound(personalBusinessEmail),
      sourceUrl: bestContact?.sourceUrl || officialUrl,
    },
    discoveredContacts,
    discoveredEmails,
    scannedPages: collector.scannedPages,
    warnings,
  };
}

export interface AnalyzeWebsiteParams {
  targetUrl: string;
  finalUrl: string;
  status: number;
  latencyMs: number;
  html: string;
  byteLength: number;
  headers: Record<string, string>;
  dnsRecords: Record<string, Array<{ name: string; type: number; TTL: number; data: string }>>;
  rdapDomain?: { registrar?: string; createdDate?: string; expiresDate?: string; nameservers?: string[] } | null;
  ipInfo?: { ipAddress: string; asnOrg: string; networkName: string; country: string } | null;
  sslInfo?: {
    httpsEnabled: boolean;
    valid: boolean;
    issuer: string;
    subject: string;
    validFrom: string;
    validTo: string;
    daysRemaining: number | null;
    protocol: string;
  } | null;
  brokenLinkProbes: WebsiteBrokenLinkItem[];
  competitors?: WebsiteCompetitorSummary[];
}

export function computeQuickSiteMetrics(params: {
  url: string;
  finalUrl: string;
  status: number;
  latencyMs: number;
  html: string;
  headers: Record<string, string>;
}): WebsiteCompetitorSummary {
  const html = params.html || '';
  const headers = params.headers || {};
  let domain = params.finalUrl;
  try {
    domain = new URL(params.finalUrl || params.url).hostname.replace(/^www\./, '');
  } catch {
    // ignore
  }
  const title = decodeEntities((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || ''));
  const desc = extractMeta(html, 'description');
  const h1Count = (html.match(/<h1\b/gi) || []).length;
  const canonical = extractLinkRel(html, 'canonical');
  const viewport = extractMeta(html, 'viewport');
  const https = (params.finalUrl || params.url).startsWith('https://');

  let seoScore = 30;
  if (title.length >= 10 && title.length <= 70) seoScore += 20;
  else if (title.length > 0) seoScore += 10;
  if (desc.length >= 40 && desc.length <= 170) seoScore += 20;
  else if (desc.length > 0) seoScore += 10;
  if (h1Count === 1) seoScore += 15;
  else if (h1Count > 1) seoScore += 8;
  if (canonical) seoScore += 15;

  let securityScore = https ? 45 : 0;
  if (headers['strict-transport-security']) securityScore += 15;
  if (headers['content-security-policy']) securityScore += 15;
  if (headers['x-frame-options']) securityScore += 10;
  if (headers['x-content-type-options']) securityScore += 10;
  if (headers['referrer-policy']) securityScore += 5;

  const mobileScore = viewport ? 90 : 35;
  const perfScore = Math.max(
    25,
    Math.min(100, 100 - Math.round(Math.max(0, params.latencyMs - 250) / 35) - (BufferSizeKb(html) > 250 ? 10 : 0))
  );
  const overallScore = Math.round((seoScore + securityScore + mobileScore + perfScore) / 4);
  const techs = detectTechnologiesFromHtmlAndHeaders(html, headers);

  return {
    url: params.finalUrl || params.url,
    domain,
    reachable: params.status >= 200 && params.status < 400,
    status: params.status,
    latencyMs: params.latencyMs,
    overallScore,
    seoScore: Math.min(100, seoScore),
    securityScore: Math.min(100, securityScore),
    mobileScore,
    performanceScore: perfScore,
    techCount: techs.length,
    title: title || domain,
  };
}

function BufferSizeKb(str: string): number {
  return Math.round((str || '').length / 1024);
}

export function buildWebsiteAnalysisReport(p: AnalyzeWebsiteParams): WebsiteAnalysisReport {
  const html = p.html || '';
  const headers = p.headers || {};
  let domain = p.finalUrl;
  try {
    domain = new URL(p.finalUrl).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    // ignore
  }

  // Hosting inference
  const nsList = (p.dnsRecords.NS || []).map((r) => r.data.toLowerCase());
  const aList = (p.dnsRecords.A || []).map((r) => r.data);
  const txtList = (p.dnsRecords.TXT || []).map((r) => r.data);

  let hostingProvider = p.ipInfo?.asnOrg || p.ipInfo?.networkName || '';
  const hostingEvidence: string[] = [];
  if (headers['cf-ray']) {
    hostingProvider = hostingProvider || 'Cloudflare CDN / Edge';
    hostingEvidence.push('CF-Ray header');
  }
  if (headers['x-vercel-id']) {
    hostingProvider = 'Vercel Inc.';
    hostingEvidence.push('X-Vercel-Id header');
  }
  if (/netlify/i.test(headers.server || '')) {
    hostingProvider = 'Netlify';
    hostingEvidence.push(`Server: ${headers.server}`);
  }
  if (nsList.some((n) => n.includes('cloudflare'))) hostingEvidence.push('Cloudflare Nameservers');
  if (nsList.some((n) => n.includes('awsdns'))) hostingEvidence.push('Amazon Route 53 DNS');
  if (!hostingProvider) {
    if (headers.server) hostingProvider = headers.server;
    else if (nsList.length) hostingProvider = nsList[0];
    else hostingProvider = 'Unknown / Unexposed';
  }
  if (p.ipInfo?.asnOrg) hostingEvidence.push(`IP RDAP Org: ${p.ipInfo.asnOrg}`);

  // Meta tags & SEO
  const title = decodeEntities((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || ''));
  const metaDescription = extractMeta(html, 'description');
  const canonicalUrl = extractLinkRel(html, 'canonical');
  const robots = extractMeta(html, 'robots');
  const ogTitle = extractMeta(html, 'og:title');
  const ogDescription = extractMeta(html, 'og:description');
  const ogImage = extractMeta(html, 'og:image');
  const twitterCard = extractMeta(html, 'twitter:card');
  const charsetMatch = html.match(/<meta[^>]+charset=["']?([^"'\s>]+)/i);
  const langMatch = html.match(/<html[^>]+lang=["']([^"']+)["']/i);
  const author = extractMeta(html, 'author');
  const viewportContent = extractMeta(html, 'viewport');

  const h1Matches = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => stripTags(m[1])).filter(Boolean);
  const h2Count = (html.match(/<h2\b/gi) || []).length;
  const imgTags = [...html.matchAll(/<img\b([^>]*)>/gi)];
  const imagesMissingAlt = imgTags.filter((m) => !/\balt=["'][^"']+["']/i.test(m[1])).length;
  const wordCount = stripTags(html).split(/\s+/).filter(Boolean).length;
  const hasStructuredData = /application\/ld\+json/i.test(html);
  const hasOpenGraph = Boolean(ogTitle || ogDescription || ogImage);
  const hasRobotsNoindex = /noindex/i.test(robots);

  const seoChecks: WebsiteAuditCheck[] = [
    {
      label: 'Title Tag Present & Optimal Length (15-65 chars)',
      passed: title.length >= 15 && title.length <= 65,
      detail: title ? `${title.length} chars: "${title.slice(0, 70)}"` : 'Missing <title> tag',
    },
    {
      label: 'Meta Description Present (50-160 chars)',
      passed: metaDescription.length >= 50 && metaDescription.length <= 165,
      detail: metaDescription ? `${metaDescription.length} chars` : 'Missing meta description',
    },
    {
      label: 'Single Primary H1 Heading',
      passed: h1Matches.length === 1,
      detail: `${h1Matches.length} H1 tag(s) detected`,
    },
    {
      label: 'Canonical URL Declared',
      passed: Boolean(canonicalUrl),
      detail: canonicalUrl || 'No rel="canonical" link tag found',
    },
    {
      label: 'Image Alt Attributes Coverage',
      passed: imgTags.length === 0 || imagesMissingAlt <= Math.floor(imgTags.length * 0.2),
      detail: `${imagesMissingAlt} of ${imgTags.length} image(s) missing alt text`,
    },
    {
      label: 'OpenGraph & Social Metadata',
      passed: hasOpenGraph,
      detail: hasOpenGraph ? 'OpenGraph tags configured' : 'Missing og:title / og:description',
    },
    {
      label: 'Schema.org Structured Data (JSON-LD)',
      passed: hasStructuredData,
      detail: hasStructuredData ? 'JSON-LD structured data found' : 'No application/ld+json found',
    },
    {
      label: 'Indexable (No noindex directive)',
      passed: !hasRobotsNoindex,
      detail: hasRobotsNoindex ? `Blocked by robots meta: ${robots}` : 'Indexable by search engines',
    },
  ];
  const seoScore = Math.round((seoChecks.filter((c) => c.passed).length / seoChecks.length) * 100);

  // Performance
  const scriptTags = [...html.matchAll(/<script\b([^>]*)>/gi)];
  const scriptSrcCount = scriptTags.filter((m) => /\bsrc=/i.test(m[1])).length;
  const renderBlockingScripts = scriptTags.filter(
    (m) => /\bsrc=/i.test(m[1]) && !/\b(async|defer|type=["']module["'])/i.test(m[1])
  ).length;
  const stylesheetCount = (html.match(/<link[^>]+rel=["'][^"']*stylesheet/gi) || []).length;
  const compression = headers['content-encoding'] || 'None / Unreported';

  const perfChecks: WebsiteAuditCheck[] = [
    {
      label: 'Server Response Latency (< 800 ms)',
      passed: p.latencyMs > 0 && p.latencyMs < 800,
      detail: `${p.latencyMs} ms response time`,
    },
    {
      label: 'Lightweight HTML Payload (< 250 KB)',
      passed: p.byteLength < 250 * 1024,
      detail: `${Math.round(p.byteLength / 1024)} KB transferred`,
    },
    {
      label: 'HTTP Compression Enabled (gzip/br)',
      passed: /gzip|br|deflate|zstd/i.test(compression),
      detail: `Content-Encoding: ${compression}`,
    },
    {
      label: 'Minimal Render-Blocking Scripts (<= 4)',
      passed: renderBlockingScripts <= 4,
      detail: `${renderBlockingScripts} blocking script(s) of ${scriptSrcCount} total`,
    },
  ];
  let perfScore = Math.round((perfChecks.filter((c) => c.passed).length / perfChecks.length) * 100);
  if (p.latencyMs > 2000) perfScore = Math.max(20, perfScore - 20);

  // Mobile Friendly
  const hasViewportMeta = /width=device-width/i.test(viewportContent);
  const hasSmallTapDisabler = /user-scalable=no|maximum-scale=1(\.0)?\b/i.test(viewportContent);
  const mobileChecks: WebsiteAuditCheck[] = [
    {
      label: 'Responsive Viewport Meta Tag Configured',
      passed: hasViewportMeta,
      detail: viewportContent || 'Missing <meta name="viewport">',
    },
    {
      label: 'Pinch-to-Zoom Accessibility Allowed',
      passed: !hasSmallTapDisabler,
      detail: hasSmallTapDisabler ? 'Zoom restricted in viewport meta' : 'User scaling permitted',
    },
    {
      label: 'No Unreasonable Blocking Preload Latency (< 1500 ms)',
      passed: p.latencyMs < 1500,
      detail: `${p.latencyMs} ms`,
    },
  ];
  const mobileScore = Math.round((mobileChecks.filter((c) => c.passed).length / mobileChecks.length) * 100);

  // Security & SSL
  const https = p.finalUrl.startsWith('https://');
  const hsts = headers['strict-transport-security'] || '';
  const csp = headers['content-security-policy'] || '';
  const xFrameOptions = headers['x-frame-options'] || '';
  const xContentTypeOptions = headers['x-content-type-options'] || '';
  const referrerPolicy = headers['referrer-policy'] || '';
  const permissionsPolicy = headers['permissions-policy'] || '';
  const mixedContentMatches = https
    ? [...html.matchAll(/(?:src|href)=["'](http:\/\/[^"']+\.(?:js|css|png|jpg|jpeg|svg|woff2?))["']/gi)]
    : [];

  const securityChecks: WebsiteAuditCheck[] = [
    { label: 'HTTPS Enforced', passed: https, detail: https ? 'Served securely via HTTPS' : 'Insecure HTTP protocol' },
    {
      label: 'SSL Certificate Valid',
      passed: p.sslInfo ? p.sslInfo.valid : https,
      detail: p.sslInfo?.issuer ? `Issued by ${p.sslInfo.issuer}` : (https ? 'HTTPS active' : 'No TLS certificate'),
    },
    { label: 'Strict-Transport-Security (HSTS)', passed: Boolean(hsts), detail: hsts || 'Header not set' },
    { label: 'Content-Security-Policy (CSP)', passed: Boolean(csp), detail: csp ? 'CSP policy active' : 'Header not set' },
    { label: 'X-Frame-Options Clickjacking Guard', passed: Boolean(xFrameOptions), detail: xFrameOptions || 'Header not set' },
    { label: 'X-Content-Type-Options: nosniff', passed: /nosniff/i.test(xContentTypeOptions), detail: xContentTypeOptions || 'Header not set' },
    { label: 'No Mixed HTTP Subresources', passed: mixedContentMatches.length === 0, detail: `${mixedContentMatches.length} insecure subresource link(s)` },
  ];
  const securityScore = Math.round((securityChecks.filter((c) => c.passed).length / securityChecks.length) * 100);

  // Outbound domain analysis
  const outboundDomains = new Set<string>();
  let outboundLinksCount = 0;
  for (const m of html.matchAll(/<a\b[^>]*\bhref=["'](https?:\/\/[^"']+)["']/gi)) {
    try {
      const h = new URL(m[1]).hostname.toLowerCase().replace(/^www\./, '');
      if (h && h !== domain) {
        outboundLinksCount++;
        outboundDomains.add(h);
      }
    } catch {
      // ignore
    }
  }

  const brokenCount = p.brokenLinkProbes.filter((x) => !x.ok).length;
  const okCount = p.brokenLinkProbes.filter((x) => x.ok).length;
  const technologies = detectTechnologiesFromHtmlAndHeaders(html, headers);

  const overallScore = Math.round((seoScore + perfScore + securityScore + mobileScore) / 4);

  // Recommendations
  const recommendations: WebsiteAnalysisReport['recommendations'] = [];
  if (!title || title.length < 15 || title.length > 65) {
    recommendations.push({
      priority: 'High',
      area: 'SEO',
      title: 'Optimize Page Title Tag',
      detail: 'Keep <title> between 15 and 65 characters with primary target keywords.',
    });
  }
  if (!metaDescription) {
    recommendations.push({
      priority: 'High',
      area: 'SEO',
      title: 'Add Meta Description',
      detail: 'Include a compelling 50–160 character <meta name="description"> to improve search CTR.',
    });
  }
  if (h1Matches.length !== 1) {
    recommendations.push({
      priority: 'Medium',
      area: 'SEO',
      title: h1Matches.length === 0 ? 'Add a Single H1 Heading' : 'Consolidate Multiple H1 Headings',
      detail: 'Use one clear <h1> heading per page for clean semantic document hierarchy.',
    });
  }
  if (imagesMissingAlt > 0) {
    recommendations.push({
      priority: 'Medium',
      area: 'Accessibility & SEO',
      title: `Add Alt Text to ${imagesMissingAlt} Image(s)`,
      detail: 'Descriptive alt attributes improve screen reader accessibility and image search indexing.',
    });
  }
  if (!hasViewportMeta) {
    recommendations.push({
      priority: 'High',
      area: 'Mobile',
      title: 'Add Responsive Viewport Meta Tag',
      detail: 'Add <meta name="viewport" content="width=device-width, initial-scale=1"> for proper mobile scaling.',
    });
  }
  if (!hsts || !csp || !xFrameOptions) {
    recommendations.push({
      priority: 'High',
      area: 'Security',
      title: 'Harden HTTP Security Headers',
      detail: 'Configure Strict-Transport-Security, Content-Security-Policy, X-Frame-Options, and X-Content-Type-Options.',
    });
  }
  if (renderBlockingScripts > 4) {
    recommendations.push({
      priority: 'Medium',
      area: 'Performance',
      title: 'Defer Render-Blocking JavaScript',
      detail: `${renderBlockingScripts} synchronous <script> tags block initial rendering; add defer or async.`,
    });
  }
  if (brokenCount > 0) {
    recommendations.push({
      priority: 'High',
      area: 'Links & Crawlability',
      title: `Fix ${brokenCount} Broken Outbound/Internal Link(s)`,
      detail: 'Update or remove dead URLs returning 4xx/5xx or connection errors.',
    });
  }

  const spfPresent = txtList.some((t) => /v=spf1/i.test(t));
  const dmarcPresent = txtList.some((t) => /v=DMARC1/i.test(t));

  return {
    targetUrl: p.targetUrl,
    finalUrl: p.finalUrl,
    domain,
    analyzedAt: new Date().toISOString(),
    status: p.status,
    overallScore,
    scores: {
      seo: seoScore,
      performance: perfScore,
      security: securityScore,
      mobile: mobileScore,
    },
    hosting: {
      provider: hostingProvider,
      ipAddress: p.ipInfo?.ipAddress || aList[0] || 'Unavailable',
      asnOrg: p.ipInfo?.asnOrg || 'Unavailable',
      networkName: p.ipInfo?.networkName || 'Unavailable',
      country: p.ipInfo?.country || 'Unknown',
      evidence: hostingEvidence.join(' · ') || 'Inferred from DNS & HTTP headers',
    },
    domainInfo: {
      domain,
      registrar: p.rdapDomain?.registrar || 'Unlisted in public RDAP',
      createdDate: p.rdapDomain?.createdDate || '',
      expiresDate: p.rdapDomain?.expiresDate || '',
      nameservers: (p.rdapDomain?.nameservers?.length ? p.rdapDomain.nameservers : nsList),
      records: p.dnsRecords,
      spfPresent,
      dmarcPresent,
    },
    ssl: {
      httpsEnabled: https,
      valid: p.sslInfo ? p.sslInfo.valid : https,
      issuer: p.sslInfo?.issuer || (https ? 'TLS Certificate Verified via Browser HTTPS' : 'Not Encrypted'),
      subject: p.sslInfo?.subject || domain,
      validFrom: p.sslInfo?.validFrom || '',
      validTo: p.sslInfo?.validTo || '',
      daysRemaining: p.sslInfo?.daysRemaining ?? null,
      protocol: p.sslInfo?.protocol || (https ? 'TLS / HTTPS' : 'HTTP (Plaintext)'),
      hstsEnabled: Boolean(hsts),
    },
    seo: {
      score: seoScore,
      title,
      titleLength: title.length,
      metaDescription,
      descriptionLength: metaDescription.length,
      canonicalUrl,
      h1Count: h1Matches.length,
      h1Texts: h1Matches.slice(0, 5),
      h2Count,
      imageCount: imgTags.length,
      imagesMissingAlt,
      wordCount,
      hasStructuredData,
      hasOpenGraph,
      hasRobotsNoindex,
      checks: seoChecks,
    },
    performance: {
      score: perfScore,
      latencyMs: p.latencyMs,
      htmlBytes: p.byteLength,
      compression,
      scriptCount: scriptSrcCount,
      stylesheetCount,
      imageCount: imgTags.length,
      renderBlockingScripts,
      checks: perfChecks,
    },
    mobile: {
      score: mobileScore,
      hasViewportMeta,
      viewportContent,
      mobileFriendly: hasViewportMeta && !hasSmallTapDisabler,
      checks: mobileChecks,
    },
    metaTags: {
      title,
      description: metaDescription,
      canonical: canonicalUrl,
      robots,
      ogTitle,
      ogDescription,
      ogImage,
      twitterCard,
      charset: charsetMatch ? charsetMatch[1] : '',
      lang: langMatch ? langMatch[1] : '',
      author,
    },
    security: {
      score: securityScore,
      https,
      hsts,
      csp,
      xFrameOptions,
      xContentTypeOptions,
      referrerPolicy,
      permissionsPolicy,
      mixedContentCount: mixedContentMatches.length,
      checks: securityChecks,
    },
    brokenLinks: {
      checkedCount: p.brokenLinkProbes.length,
      brokenCount,
      okCount,
      items: p.brokenLinkProbes,
    },
    technologies,
    trafficAndBacklinks: {
      trafficEstimateStatus: 'Requires Analytics / Traffic Provider API',
      backlinkAnalysisStatus: 'Requires External Backlink Index API',
      outboundDomainsCount: outboundDomains.size,
      outboundLinksCount,
      outboundDomainsSample: Array.from(outboundDomains).slice(0, 20),
      note: 'Estimated monthly visits and incoming domain backlinks are never fabricated; outbound reference domains detected directly from page markup are listed below.',
    },
    competitors: p.competitors || [],
    recommendations,
  };
}

export function normalizePhoneCompareDigits(raw: string): {
  allDigits: string;
  core10: string;
  hasPlus1: boolean;
  hasCountryCode: boolean;
} {
  let str = String(raw || '').trim();
  // Strip international exit prefixes like 001... or 011-1-...
  str = str.replace(/^\s*(?:00|011)[\s.-]*/, '');
  const allDigits = str.replace(/\D/g, '');
  const hasPlus1 =
    /^\s*(?:\+1\b|1[\s.(/-])/.test(str) ||
    (allDigits.length === 11 && allDigits.startsWith('1'));
  const hasIntlPlus = /^\s*\+/.test(String(raw || '').trim());
  let core10 = allDigits;
  if (allDigits.length === 11 && allDigits.startsWith('1')) {
    core10 = allDigits.slice(1);
  } else if (allDigits.length > 10) {
    const strippedIntl = allDigits.replace(/^(?:1|44|61|64|91|49|33|34|39|81|86|880|971)/, '');
    core10 = strippedIntl.length >= 7 && strippedIntl.length <= 11 ? strippedIntl : allDigits.slice(-10);
  }
  const hasCountryCode = hasPlus1 || hasIntlPlus || (allDigits.length > 10 && core10 !== allDigits);
  return { allDigits, core10, hasPlus1, hasCountryCode };
}

export function phonesMatchStrictly(a: string, b: string): boolean {
  const da = normalizePhoneCompareDigits(a);
  const db = normalizePhoneCompareDigits(b);
  if (da.allDigits.length < 7 || db.allDigits.length < 7) return false;
  if (
    /^0+$/.test(da.allDigits) ||
    /^(\d)\1+$/.test(da.allDigits) ||
    /^0+$/.test(db.allDigits) ||
    /^(\d)\1+$/.test(db.allDigits)
  ) {
    return false;
  }
  if (da.allDigits === db.allDigits) return true;
  if (da.core10.length >= 7 && da.core10 === db.core10) {
    return true;
  }
  const shorter = da.allDigits.length <= db.allDigits.length ? da.allDigits : db.allDigits;
  const longer = da.allDigits.length > db.allDigits.length ? da.allDigits : db.allDigits;
  return shorter.length >= 8 && longer.endsWith(shorter);
}

export function buildPhoneSearchVariants(rawPhone: string): {
  original: string;
  withPlus1: string[];
  withoutCountry: string[];
  allVariants: string[];
} {
  const original = String(rawPhone || '').trim();
  const { allDigits, core10, hasPlus1, hasCountryCode } = normalizePhoneCompareDigits(original);
  if (allDigits.length < 7) {
    return { original, withPlus1: [], withoutCountry: [], allVariants: original ? [original] : [] };
  }

  const withPlus1: string[] = [];
  const withoutCountry: string[] = [];

  if (core10.length === 10 && (allDigits.length === 10 || (allDigits.length === 11 && allDigits.startsWith('1')))) {
    const area = core10.slice(0, 3);
    const mid = core10.slice(3, 6);
    const tail = core10.slice(6);
    withoutCountry.push(
      `${area}-${mid}-${tail}`,
      `(${area}) ${mid}-${tail}`,
      core10,
      `${area}.${mid}.${tail}`,
      `${area} ${mid} ${tail}`
    );
    withPlus1.push(
      `+1 ${area}-${mid}-${tail}`,
      `+1 (${area}) ${mid}-${tail}`,
      `+1${core10}`,
      `1-${area}-${mid}-${tail}`
    );
  } else if (hasCountryCode || original.startsWith('+') || allDigits.length > 10) {
    const stripped = allDigits.replace(/^(?:00|011)?(?:1|44|61|64|91|49|33|34|39|81|86|880|971)/, '');
    if (stripped.length >= 7) {
      withoutCountry.push(stripped, `0${stripped}`);
      if (stripped.length === 10) {
        withoutCountry.push(`${stripped.slice(0, 3)}-${stripped.slice(3, 6)}-${stripped.slice(6)}`);
      }
    }
    withoutCountry.push(allDigits);
    withPlus1.push(original.startsWith('+') ? original : `+${allDigits}`, `+1 ${stripped || allDigits}`, `+1${stripped || allDigits}`);
  } else {
    withoutCountry.push(original, allDigits);
    withPlus1.push(`+${allDigits}`, `+1 ${original}`, `+1${allDigits}`);
  }

  const ordered = hasPlus1 || hasCountryCode
    ? [...withoutCountry, ...withPlus1, original]
    : [original, ...withPlus1, ...withoutCountry];

  const allVariants: string[] = [];
  const seen = new Set<string>();
  for (const v of ordered) {
    const clean = v.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      allVariants.push(clean);
    }
  }

  return {
    original,
    withPlus1: Array.from(new Set(withPlus1)),
    withoutCountry: Array.from(new Set(withoutCountry)),
    allVariants,
  };
}

export function stripCountryCodeForRetry(rawPhone: string): {
  stripped: string;
  wasStripped: boolean;
} {
  const original = String(rawPhone || '').trim();
  if (!original) return { stripped: '', wasStripped: false };
  const digits = original.replace(/\D/g, '');
  if (!digits) return { stripped: original, wasStripped: false };

  // Strip 0111 / 001 / +1 / leading 1 on 11-digit NANP phone numbers (e.g. 13253201596 -> 3253201596)
  if (/^(?:0111|001|1)\d{10}$/.test(digits)) {
    const core = digits.slice(-10);
    return { stripped: core, wasStripped: core !== original };
  }

  // Strip other common country prefixes if total > 10 digits or starts with + / 00
  if (digits.length > 10 || original.startsWith('+') || digits.startsWith('00')) {
    const noPrefix = digits.replace(/^(?:011|00)?(?:1|44|61|64|91|49|33|34|39|81|86|880|971)/, '');
    if (noPrefix.length >= 7 && noPrefix.length < digits.length) {
      return { stripped: noPrefix, wasStripped: true };
    }
  }

  // Already a 10-digit or local phone number: normalize formatting cleanly
  if (digits.length === 10) {
    return { stripped: digits, wasStripped: digits !== original };
  }

  return { stripped: original, wasStripped: false };
}

export function stripTrackingQueryParams(rawUrl: string): string {
  try {
    const u = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`);
    const dropKeys = new Set([
      'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id',
      'y_source', 'gclid', 'fbclid', 'yclid', 'msclkid', 'mc_cid', 'mc_eid',
      'scid', 'ref', 'referrer', 'source', '_ga', '_gl', 'igshid', 'si',
    ]);
    const kept: Array<[string, string]> = [];
    for (const [k, v] of u.searchParams.entries()) {
      const kl = k.toLowerCase();
      if (kl.startsWith('utm_') || dropKeys.has(kl)) continue;
      kept.push([k, v]);
    }
    u.search = '';
    for (const [k, v] of kept) {
      u.searchParams.append(k, v);
    }
    return u.toString();
  } catch {
    return rawUrl;
  }
}

export function parseWebsiteFinderInputLine(
  rawLine: string,
  explicitPhone = ''
): { businessName: string; phone: string; inlineCandidates: string[] } {
  const line = String(rawLine || '').trim();
  const extPhone = String(explicitPhone || '').trim();
  if (!line && !extPhone) {
    return { businessName: '', phone: '', inlineCandidates: [] };
  }

  const inlineCandidates: string[] = [];
  let detectedPhone = '';

  const isLikelyPhoneSegment = (seg: string): boolean => {
    const clean = seg.trim();
    if (!clean || /[a-z]{3,}/i.test(clean.replace(/^(?:tel|ph|phone|mob|cell|call)\s*[:\-]?/i, ''))) {
      return false;
    }
    const digits = clean.replace(/\D/g, '');
    return digits.length >= 7 && digits.length <= 15;
  };

  const isLikelyUrlSegment = (seg: string): boolean => {
    const clean = seg.trim();
    if (!clean || isLikelyPhoneSegment(clean)) return false;
    return /^(?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z]{2,})+(?:\/[^\s]*)?$/i.test(clean);
  };

  const pipeParts = line.split('|').map((s) => s.trim()).filter(Boolean);
  let primarySegment = pipeParts[0] || '';

  for (let i = 1; i < pipeParts.length; i++) {
    const part = pipeParts[i];
    if (isLikelyPhoneSegment(part)) {
      if (!detectedPhone) detectedPhone = part.replace(/^(?:tel|ph|phone|mob|cell|call)\s*[:\-]?\s*/i, '').trim();
      continue;
    }
    const subTokens = part.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
    for (const tok of subTokens) {
      if (isLikelyPhoneSegment(tok)) {
        if (!detectedPhone) detectedPhone = tok;
      } else if (isLikelyUrlSegment(tok) || /^https?:\/\//i.test(tok)) {
        inlineCandidates.push(tok);
      }
    }
  }

  // Handle tab-separated spreadsheets ("Business Name\t+1 501-271-1647" or "+1 501-271-1647\tBusiness Name")
  if (primarySegment.includes('\t')) {
    const cols = primarySegment.split(/\t+/).map((c) => c.trim()).filter(Boolean);
    const nonPhoneCols: string[] = [];
    for (const c of cols) {
      if (isLikelyPhoneSegment(c) && !detectedPhone) {
        detectedPhone = c.replace(/^(?:tel|ph|phone|mob|cell|call)\s*[:\-]?\s*/i, '').trim();
      } else if (isLikelyUrlSegment(c)) {
        inlineCandidates.push(c);
      } else {
        nonPhoneCols.push(c);
      }
    }
    primarySegment = nonPhoneCols.join(' ').trim();
  }

  // Extract inline URLs from a single search box line (e.g. "https://icsatx.com" or "ICS https://icsatx.com")
  if (primarySegment && /https?:\/\/|[a-z0-9-]+\.[a-z]{2,}/i.test(primarySegment)) {
    const toks = primarySegment.split(/\s+/).filter(Boolean);
    const keptToks: string[] = [];
    for (const tok of toks) {
      if (isLikelyUrlSegment(tok) || /^https?:\/\//i.test(tok)) {
        inlineCandidates.push(tok.replace(/[.,;]+$/, ''));
      } else {
        keptToks.push(tok);
      }
    }
    if (inlineCandidates.length > 0) {
      primarySegment = keptToks.join(' ').trim();
    }
  }

  // Extract inline phone number from business name string safely (never stripping 4-digit years like "1836")
  if (!detectedPhone && primarySegment) {
    const phoneRegex =
      /(?:^|[\s,;:|/])((?:(?:\+\d{1,3}|1)[\s.-]?(?=\()|\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?\d{3,4}[\s.-]?\d{3,4}|\d{1,3}[\s.-]\d{3}[\s.-]\d{3}[\s.-]\d{4}|\d{3}[\s.-]\d{3}[\s.-]\d{4}|\+?\d{10,15}))(?=$|[\s,;:|])/g;
    const matches = [...primarySegment.matchAll(phoneRegex)];
    for (let i = matches.length - 1; i >= 0; i--) {
      const m = matches[i];
      const cand = (m[1] || '').trim();
      const digits = cand.replace(/\D/g, '');
      const hasFormatting = /[+\-().\s]/.test(cand);
      if (digits.length >= 10 && digits.length <= 15) {
        detectedPhone = cand;
        const startIdx = (m.index ?? 0) + m[0].indexOf(cand);
        primarySegment = (primarySegment.slice(0, startIdx) + ' ' + primarySegment.slice(startIdx + cand.length))
          .replace(/^[\s,;\-:]+|[\s,;\-:]+$/g, '')
          .replace(/\s+/g, ' ')
          .trim();
        break;
      } else if (hasFormatting && digits.length >= 7 && digits.length <= 15 && !/^\d{4}\s*[-–]\s*\d{4}$/.test(cand)) {
        detectedPhone = cand;
        const startIdx = (m.index ?? 0) + m[0].indexOf(cand);
        primarySegment = (primarySegment.slice(0, startIdx) + ' ' + primarySegment.slice(startIdx + cand.length))
          .replace(/^[\s,;\-:]+|[\s,;\-:]+$/g, '')
          .replace(/\s+/g, ' ')
          .trim();
        break;
      }
    }
  }

  // Clean trailing phone labels like "Phone:" or "Tel:" if left behind
  primarySegment = primarySegment
    .replace(/\b(?:phone|tel|telephone|mobile|cell|call)\s*[:\-]?\s*$/i, '')
    .replace(/^[\s,;\-|]+|[\s,;\-|]+$/g, '')
    .trim();

  const finalPhone = extPhone || detectedPhone;
  return {
    businessName: primarySegment,
    phone: finalPhone,
    inlineCandidates,
  };
}

export function buildDomainGuessEntries(
  businessName: string,
  locationHint = '',
  deepMode = false
): Array<{ url: string; requirePhoneMatch: boolean }> {
  const clean = String(businessName || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return [];

  const legalRe = /^(?:llc|inc|ltd|corp|corporation|co|company|lp|llp|pllc|pc|pa|pl|group|services)$/i;
  const words = clean.split(/[\s-]+/).filter(Boolean);
  const coreWords = words.filter((w) => !legalRe.test(w));
  if (!coreWords.length) return [];

  const joinedCore = coreWords.join('');
  const joinedAll = words.join('');
  const hyphenCore = coreWords.join('-');
  const entries = new Map<string, boolean>();
  const addEntry = (url: string, requirePhoneMatch: boolean) => {
    if (!entries.has(url)) entries.set(url, requirePhoneMatch);
  };

  if (joinedCore.length >= 4 && joinedCore.length <= 40) {
    addEntry(`https://${joinedCore}.com`, false);
    addEntry(`https://www.${joinedCore}.com`, false);
    addEntry(`https://${joinedCore}.net`, false);
    addEntry(`https://${joinedCore}.org`, false);
    addEntry(`https://${joinedCore}.co`, true);
    addEntry(`https://${joinedCore}.us`, true);
    addEntry(`https://${joinedCore}.biz`, true);
  }
  if (joinedAll !== joinedCore && joinedAll.length >= 4 && joinedAll.length <= 42) {
    addEntry(`https://${joinedAll}.com`, false);
  }
  if (hyphenCore !== joinedCore && coreWords.length >= 2 && coreWords.length <= 4) {
    addEntry(`https://${hyphenCore}.com`, false);
    addEntry(`https://www.${hyphenCore}.com`, false);
  }
  if (coreWords.length >= 3) {
    const firstTwo = coreWords.slice(0, 2).join('');
    if (firstTwo.length >= 5) addEntry(`https://${firstTwo}.com`, false);
  }

  // Geo + Acronym slugs (STRICTLY phone-verified only — catches real local SMB domains like icsatx.com)
  const loc = String(locationHint || '').trim();
  if (loc) {
    let cityRaw = '';
    let stateCode = '';
    const stateMatch = loc.match(/,\s*([^,]+?)\s*,\s*([A-Z]{2})(?:\s+\d{4,6})?(?:\s*,\s*(?:USA|United States|US|Canada|CA))?$/i)
      || loc.match(/^([A-Za-z\s.-]+?),\s*([A-Z]{2})(?:\s+\d{4,6})?$/i);
    if (stateMatch) {
      cityRaw = stateMatch[1].trim().toLowerCase().replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim();
      stateCode = stateMatch[2].toLowerCase();
    }

    const cityWords = cityRaw ? cityRaw.split(' ').filter(Boolean) : [];
    const citySlug = cityWords.join('');
    const cityInit = cityWords.map((w) => w[0]).join('');
    const bizInit = coreWords.map((w) => w[0]).join('');
    const firstWord = coreWords[0];
    const restInit = coreWords.slice(1).map((w) => w[0]).join('');

    if (stateCode && joinedCore.length >= 4) {
      addEntry(`https://${joinedCore}${stateCode}.com`, true);
      addEntry(`https://${hyphenCore}${stateCode}.com`, true);
    }
    if (citySlug && joinedCore.length >= 4) {
      addEntry(`https://${joinedCore}${citySlug}.com`, true);
      addEntry(`https://${citySlug}${joinedCore}.com`, true);
    }
    if (citySlug && stateCode && joinedCore.length >= 4) {
      addEntry(`https://${joinedCore}${citySlug}${stateCode}.com`, true);
    }
    if (bizInit.length >= 2 && cityInit.length >= 1 && stateCode) {
      addEntry(`https://${bizInit}${cityInit}${stateCode}.com`, true);
    }
    if (bizInit.length >= 2 && stateCode) {
      addEntry(`https://${bizInit}${stateCode}.com`, true);
    }
    if (bizInit.length >= 2 && citySlug) {
      addEntry(`https://${bizInit}${citySlug}.com`, true);
    }
    if (firstWord && firstWord.length >= 4 && stateCode) {
      addEntry(`https://${firstWord}${restInit}${cityInit}${stateCode}.com`, true);
      addEntry(`https://${firstWord}${restInit}${stateCode}.com`, true);
      addEntry(`https://${firstWord}${stateCode}.com`, true);
    }
    if (firstWord && firstWord.length >= 4 && citySlug) {
      addEntry(`https://${firstWord}${citySlug}.com`, true);
    }
    if (coreWords.length >= 2 && citySlug) {
      addEntry(`https://${citySlug}${coreWords[coreWords.length - 1]}.com`, true);
    }
  }

  return Array.from(entries.entries())
    .slice(0, deepMode ? 32 : 22)
    .map(([url, requirePhoneMatch]) => ({ url, requirePhoneMatch }));
}

export function buildDomainGuessSlugs(businessName: string, locationHint = ''): string[] {
  return buildDomainGuessEntries(businessName, locationHint).map((e) => e.url);
}


