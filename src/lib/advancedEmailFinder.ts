/**
 * Advance Toolkit — Advanced Email Finder & Extractor (Web App TypeScript Engine)
 * Zero pattern guessing, robots.txt-respecting web research, strict bare email copy,
 * chunked processing with Pause/Resume/Cancel, and TXT/CSV/XLSX/JSON exports.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { buildCsvString, buildXlsxBytes } from './xlsxExporter.ts';

export interface FoundEmailRecord {
  email: string;
  displayEmail: string;
  localPart: string;
  domain: string;
  emailType: string;
  isGmail: boolean;
  isOutlook: boolean;
  isYahoo: boolean;
  isFreeProvider: boolean;
  isEducational: boolean;
  isGovernment: boolean;
  isDepartmental: boolean;
  isCustomDomain: boolean;
  isBusiness: boolean;
  sourceUrl: string;
  sourceUrls: string[];
  extractionMethod: string;
  extractionMethods: string[];
  verificationStatus: string;
  occurrences: number;
}

export interface DetectedResearchUrl {
  url: string;
  domain: string;
  selected: boolean;
  fromExplicit: boolean;
}

export type EmailFinderFilterKey =
  | 'ALL'
  | 'GMAIL'
  | 'BUSINESS'
  | 'FREE'
  | 'CUSTOM'
  | 'DEPARTMENTAL'
  | 'UNIQUE'
  | 'UNVERIFIED';

export const EMAIL_FINDER_FILTERS: Array<{ id: EmailFinderFilterKey; label: string }> = [
  { id: 'ALL', label: 'All Emails' },
  { id: 'GMAIL', label: 'Gmail Only' },
  { id: 'BUSINESS', label: 'Business Emails' },
  { id: 'FREE', label: 'Free Email Providers' },
  { id: 'CUSTOM', label: 'Custom Domain Emails' },
  { id: 'DEPARTMENTAL', label: 'Departmental Emails' },
  { id: 'UNIQUE', label: 'Unique Emails' },
  { id: 'UNVERIFIED', label: 'Unverified Emails' },
];

const BLOCKED_ASSET_EXTENSIONS = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'ico', 'bmp', 'avif',
  'css', 'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'map', 'json',
  'woff', 'woff2', 'ttf', 'eot', 'otf', 'mp4', 'mp3', 'wav', 'webm',
  'zip', 'gz', 'tar', 'rar', '7z', 'pdf', 'exe', 'dmg', 'apk',
]);

const PLACEHOLDER_EMAILS = new Set([
  'user@example.com',
  'example@example.com',
  'name@example.com',
  'email@example.com',
  'yourname@example.com',
  'your.email@example.com',
  'test@example.com',
  'someone@example.com',
  'john@example.com',
  'jane@example.com',
  'noreply@example.com',
  'u003e@example.com',
]);

const GMAIL_DOMAINS = new Set(['gmail.com', 'googlemail.com']);
const OUTLOOK_DOMAINS = new Set([
  'outlook.com',
  'hotmail.com',
  'live.com',
  'msn.com',
  'outlook.co.uk',
  'hotmail.co.uk',
]);
const YAHOO_DOMAINS = new Set([
  'yahoo.com',
  'ymail.com',
  'rocketmail.com',
  'yahoo.co.uk',
  'yahoo.ca',
  'yahoo.in',
  'yahoo.com.au',
]);
const OTHER_FREE_DOMAINS = new Set([
  'icloud.com',
  'me.com',
  'mac.com',
  'aol.com',
  'proton.me',
  'protonmail.com',
  'pm.me',
  'mail.com',
  'gmx.com',
  'gmx.net',
  'zoho.com',
  'yandex.com',
  'yandex.ru',
  'fastmail.com',
  'tutanota.com',
  'tuta.io',
  'inbox.com',
  'rediffmail.com',
]);

const DEPARTMENTAL_PREFIXES = new Set([
  'info', 'sales', 'support', 'contact', 'hello', 'hi', 'admin', 'office',
  'billing', 'accounts', 'accounting', 'finance', 'hr', 'careers', 'jobs',
  'recruitment', 'marketing', 'press', 'media', 'pr', 'team', 'service',
  'services', 'customerservice', 'help', 'helpdesk', 'enquiries', 'inquiries',
  'enquiry', 'inquiry', 'general', 'reception', 'orders', 'booking', 'bookings',
  'reservations', 'legal', 'privacy', 'compliance', 'security', 'feedback',
  'partnerships', 'partner', 'webmaster', 'mail', 'newsletter', 'noreply', 'no-reply',
]);

const EXCLUDED_SEARCH_ENGINE_HOSTS = new Set([
  'www.google.com', 'google.com', 'accounts.google.com', 'support.google.com',
  'policies.google.com', 'maps.google.com', 'www.bing.com', 'bing.com',
  'duckduckgo.com', 'html.duckduckgo.com', 'search.yahoo.com',
  'www.w3.org', 'schema.org', 'xmlns.com',
]);

export function prepareEmailScanText(rawText: string): string {
  return String(rawText ?? '')
    .replace(/&#0*64;|&#x0*40;|%40/gi, '@')
    .replace(/&#0*46;|&#x0*2e;/gi, '.')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;|&#34;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/\\u0040/gi, '@')
    .replace(/\\u003c/gi, '<')
    .replace(/\\u003e/gi, '>')
    .replace(/\\x40/gi, '@');
}

export function isValidParsedEmail(candidate: string): boolean {
  const email = String(candidate || '').trim().toLowerCase();
  if (!email || email.length > 254 || PLACEHOLDER_EMAILS.has(email)) return false;
  const atIndex = email.indexOf('@');
  if (atIndex <= 0 || atIndex !== email.lastIndexOf('@')) return false;
  const local = email.slice(0, atIndex);
  const domain = email.slice(atIndex + 1);
  if (!local || local.length > 64 || local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i.test(local)) return false;
  if (!domain || domain.length > 253 || domain.startsWith('.') || domain.endsWith('.') || domain.includes('..') || !domain.includes('.')) return false;
  const labels = domain.split('.');
  if (labels.some((l) => !l || l.length > 63 || !/^[a-z0-9-]+$/i.test(l) || l.startsWith('-') || l.endsWith('-'))) return false;
  const tld = labels[labels.length - 1];
  if (tld.length < 2 || tld.length > 24 || /^\d+$/.test(tld)) return false;
  if (BLOCKED_ASSET_EXTENSIONS.has(tld)) return false;
  if (/^\d+(?:\.\d+)+$/.test(domain) || /^2x\.|^3x\./i.test(domain)) return false;
  return true;
}

const RAW_EMAIL_PATTERN =
  /(?:mailto:\s*)?([a-zA-Z0-9][a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]{0,63}@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+)/gi;

const KNOWN_EXACT_EMAIL_DOMAINS = [
  'optusnet.com.au', 'virginmedia.com', 'yahoo.com.au', 'protonmail.com', 'btinternet.com',
  'googlemail.com', 'hotmail.co.uk', 'outlook.co.uk', 'rediffmail.com', 'windstream.net',
  'rocketmail.com', 'bellsouth.net', 'earthlink.net', 'mailfence.com', 'sbcglobal.net',
  'videotron.ca', 'optonline.net', 'yahoo.co.uk', 'tutanota.com', 'fastmail.com',
  'hushmail.com', 'talktalk.net', 'spectrum.net', 'frontier.com', 't-online.de',
  'freenet.de', 'interia.pl', 'rambler.ru', 'virgilio.it', 'wanadoo.fr',
  'laposte.net', 'comcast.net', 'verizon.net', 'charter.net', 'netzero.net',
  'bigpond.com', 'hotmail.com', 'outlook.com', 'icloud.com', 'yandex.com',
  'proton.me', 'libero.it', 'seznam.cz', 'orange.fr', 'yandex.ru',
  'gmail.com', 'yahoo.com', 'ymail.com', 'inbox.com', 'rogers.com',
  'runbox.com', 'telus.net', 'email.cz', 'yahoo.ca', 'yahoo.in',
  'alice.it', 'live.com', 'zoho.com', 'mail.com', 'lycos.com',
  'excite.com', 'juno.com', 'free.fr', 'shaw.ca', 'tuta.com',
  'tuta.io', 'mail.ru', 'web.de', 'gmx.com', 'gmx.de', 'gmx.net',
  'aol.com', 'msn.com', 'att.net', 'cox.net', 'sky.com',
  'onet.pl', 'mac.com', 'me.com', 'pm.me', 'wp.pl',
].sort((a, b) => b.length - a.length);

const KNOWN_EXACT_DOMAIN_SET = new Set(KNOWN_EXACT_EMAIL_DOMAINS);

const ALLOWED_REGIONAL_PROVIDER_SUFFIX_RE =
  /^(?:yahoo|hotmail|outlook|live|msn)\.(?:com?\.[a-z]{2}|[a-z]{2})$/i;

const VALID_FINAL_TLDS = new Set([
  'com', 'net', 'org', 'edu', 'gov', 'mil', 'int', 'info', 'biz', 'name', 'pro', 'coop', 'aero', 'museum',
  'io', 'co', 'ai', 'app', 'dev', 'me', 'tv', 'cc', 'ws', 'ly', 'gl', 'to', 'in', 'us', 'ca', 'uk',
  'de', 'fr', 'it', 'es', 'nl', 'be', 'ch', 'at', 'se', 'no', 'dk', 'fi', 'pl', 'cz', 'sk', 'hu', 'ro',
  'bg', 'gr', 'pt', 'ie', 'ru', 'ua', 'by', 'kz', 'tr', 'il', 'ae', 'sa', 'eg', 'za', 'ng', 'ke', 'au',
  'nz', 'jp', 'kr', 'cn', 'hk', 'tw', 'sg', 'my', 'ph', 'th', 'vn', 'id', 'pk', 'bd', 'lk', 'br', 'mx',
  'ar', 'cl', 'pe', 've', 'ec', 'uy', 'py', 'bo', 'cr', 'pa', 'do', 'pr', 'eu', 'asia', 'mobi', 'tel',
  'jobs', 'travel', 'xxx', 'cat', 'post', 'xyz', 'online', 'site', 'store', 'shop', 'tech', 'cloud',
  'digital', 'agency', 'studio', 'design', 'media', 'marketing', 'consulting', 'services', 'solutions',
  'systems', 'network', 'company', 'community', 'computer', 'group', 'team', 'club', 'email', 'live',
  'life', 'world', 'global', 'center', 'care', 'clinic', 'dental', 'legal', 'law', 'attorney', 'realty',
  'estate', 'properties', 'homes', 'house', 'builders', 'construction', 'contractors', 'repair', 'cleaning',
  'plumbing', 'roofing', 'auto', 'cars', 'coffee', 'cafe', 'restaurant', 'pizza', 'bar', 'pub', 'spa',
  'fitness', 'yoga', 'photo', 'photography', 'art', 'gallery', 'music', 'video', 'films', 'news',
  'press', 'blog', 'wiki', 'link', 'links', 'click', 'help', 'support', 'guide', 'expert', 'vip',
  'top', 'best', 'one', 'plus', 'zone', 'space', 'works', 'ventures', 'capital', 'partners', 'holdings',
  'enterprises', 'industries', 'international', 'management', 'finance', 'financial', 'tax', 'accounting',
  'insurance', 'health', 'healthcare', 'medical', 'vet', 'pet', 'pets', 'school', 'academy', 'college',
  'university', 'training', 'courses', 'education', 'institute', 'foundation', 'charity', 'church',
  'direct', 'express', 'delivery', 'supply', 'tools', 'equipment', 'parts', 'inc', 'llc', 'ltd',
  'corp', 'gmbh', 'sarl', 'nyc', 'london', 'berlin', 'paris', 'tokyo', 'sydney', 'melbourne', 'miami',
  'vegas', 'boston', 'texas',
]);

const SCRAPED_TRAILING_UI_LABELS_RE =
  /\.(read|more|view|visit|call|phone|tel|email|mail|contact|website|web|site|link|click|open|share|save|follow|directions|map|maps|menu|home|about|page|pages|post|reply|send|text|chat|hours|review|reviews|details|profile|listing|report|edit|verify|copy|pdf|print|next|prev|back|top|submit|search|find|get|see|show|hide|full|learn|readmore|viewmore|seeall|showmore|unknown|verified|unverified|none|null)(?:\.[a-z0-9-]+)*$/i;

const STRIPPABLE_BASE_TLDS = [
  'com.au', 'co.uk', 'org.uk', 'gov.uk', 'ac.uk', 'co.nz', 'co.in', 'com.br', 'com.mx', 'co.za',
  'com', 'net', 'org', 'edu', 'gov', 'biz', 'info', 'io', 'co', 'us', 'ca', 'uk', 'de', 'fr',
  'it', 'cz', 'pl', 'ru', 'me', 'au', 'in', 'tv', 'cc', 'ai',
];

export function cleanGluedEmailDomain(rawDomain: string, rawOriginalToken = ''): string {
  let domain = String(rawDomain || '').trim().toLowerCase();
  if (!domain || !domain.includes('.')) return domain;

  if (rawOriginalToken && rawOriginalToken.includes('@')) {
    const origDom = rawOriginalToken.slice(rawOriginalToken.indexOf('@') + 1).trim();
    const camelSplit = origDom.match(/^([a-z0-9.-]+\.[a-z]{2,15})([A-Z][a-zA-Z0-9]*)$/);
    if (camelSplit) {
      const candidateBase = camelSplit[1].toLowerCase();
      const baseTld = candidateBase.split('.').pop() || '';
      if (KNOWN_EXACT_DOMAIN_SET.has(candidateBase) || VALID_FINAL_TLDS.has(baseTld)) {
        domain = candidateBase;
      }
    }
  }

  domain = domain.replace(/\.+$/, '');

  for (const known of KNOWN_EXACT_EMAIL_DOMAINS) {
    if (domain === known) return known;
    if (domain.startsWith(`${known}.`)) {
      if (KNOWN_EXACT_DOMAIN_SET.has(domain)) return domain;
      if (ALLOWED_REGIONAL_PROVIDER_SUFFIX_RE.test(domain)) return domain;
      return known;
    }
    if (domain.startsWith(known)) {
      const remainder = domain.slice(known.length);
      if (remainder && !remainder.includes('.') && /^[a-z0-9-]+$/i.test(remainder)) {
        const finalLabel = domain.split('.').pop() || '';
        if (!VALID_FINAL_TLDS.has(finalLabel)) {
          return known;
        }
      }
    }
  }

  const baseWithDotSuffix = domain.match(
    /^([a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com\.au|co\.uk|org\.uk|com|net|org|edu|gov|io|co|biz|info|us|ca|uk|de|fr|it|cz|pl|ru|me|au|in))(\..+)$/i
  );
  if (baseWithDotSuffix && SCRAPED_TRAILING_UI_LABELS_RE.test(baseWithDotSuffix[2])) {
    return baseWithDotSuffix[1].toLowerCase();
  }

  const labels = domain.split('.');
  const lastLabel = labels[labels.length - 1] || '';
  if (lastLabel && !VALID_FINAL_TLDS.has(lastLabel)) {
    if (labels.length >= 3) {
      const twoPartTail = `${labels[labels.length - 2]}.${lastLabel}`;
      for (const multiTld of ['com.au', 'co.uk', 'org.uk', 'gov.uk', 'ac.uk', 'co.nz', 'co.in', 'com.br', 'com.mx', 'co.za']) {
        if (twoPartTail.startsWith(multiTld) && twoPartTail.length > multiTld.length) {
          const gluedTail = twoPartTail.slice(multiTld.length);
          if (/^[a-z0-9]+$/i.test(gluedTail)) {
            return `${labels.slice(0, -2).join('.')}.${multiTld}`;
          }
        }
      }
    }
    for (const baseTld of STRIPPABLE_BASE_TLDS) {
      if (baseTld.includes('.')) continue;
      if (lastLabel.startsWith(baseTld) && lastLabel.length > baseTld.length) {
        const gluedTail = lastLabel.slice(baseTld.length);
        if (/^[a-z0-9]+$/i.test(gluedTail)) {
          return `${labels.slice(0, -1).join('.')}.${baseTld}`;
        }
      }
    }
  }

  return domain;
}

export function normalizeEmailCandidate(rawToken: string) {
  let s = String(rawToken ?? '').trim().replace(/^mailto:\s*/i, '');
  const qIdx = s.indexOf('?');
  if (qIdx !== -1) s = s.slice(0, qIdx);
  s = s.replace(/^[\s<([{"'`,;:]+/, '').replace(/[\s>)\]}"'`,;:.!?]+$/, '').replace(/%40/gi, '@').replace(/\s+/g, '');
  const atIdx = s.indexOf('@');
  if (atIdx <= 0 || atIdx !== s.lastIndexOf('@')) return null;
  const displayLocal = s.slice(0, atIdx);
  const cleanDomain = cleanGluedEmailDomain(s.slice(atIdx + 1).toLowerCase(), s);
  const canonical = `${displayLocal.toLowerCase()}@${cleanDomain}`;
  if (!isValidParsedEmail(canonical)) return null;
  return {
    email: canonical,
    displayEmail: `${displayLocal}@${cleanDomain}`,
    localPart: displayLocal.toLowerCase(),
    domain: cleanDomain,
  };
}

export function classifyFoundEmail(localPart: string, domain: string) {
  const dom = domain.toLowerCase();
  const baseLocal = localPart.toLowerCase().split('+')[0];
  const isGmail = GMAIL_DOMAINS.has(dom);
  const isOutlook = OUTLOOK_DOMAINS.has(dom);
  const isYahoo = YAHOO_DOMAINS.has(dom);
  const isFreeProvider = isGmail || isOutlook || isYahoo || OTHER_FREE_DOMAINS.has(dom);
  const isEducational = dom.endsWith('.edu') || /\.edu\.[a-z]{2}$/i.test(dom) || /\.ac\.[a-z]{2}$/i.test(dom);
  const isGovernment = dom.endsWith('.gov') || /\.gov\.[a-z]{2}$/i.test(dom) || dom.endsWith('.mil');
  const isDepartmental = DEPARTMENTAL_PREFIXES.has(baseLocal);
  const isCustomDomain = !isFreeProvider;
  const isBusiness = isCustomDomain && !isEducational && !isGovernment;

  let emailType = 'Business / Corporate';
  if (isGmail) emailType = 'Gmail';
  else if (isOutlook) emailType = 'Outlook';
  else if (isYahoo) emailType = 'Yahoo';
  else if (isFreeProvider) emailType = 'Free Email Provider';
  else if (isEducational) emailType = 'Educational Email';
  else if (isGovernment) emailType = 'Government / Public';
  else if (isDepartmental) emailType = 'Departmental (Business)';

  return {
    emailType,
    isGmail,
    isOutlook,
    isYahoo,
    isFreeProvider,
    isEducational,
    isGovernment,
    isDepartmental,
    isCustomDomain,
    isBusiness,
  };
}

export function extractEmailsFromTextBlock(
  rawText: string,
  options: { sourceUrl?: string; extractionMethod?: string; verificationStatus?: string } = {}
): FoundEmailRecord[] {
  const prepared = prepareEmailScanText(rawText);
  if (!prepared) return [];
  const sourceUrl = options.sourceUrl || 'Pasted Text';
  const defaultMethod = options.extractionMethod || 'Text Extraction';
  const verificationStatus = options.verificationStatus || 'Unverified';
  const out: FoundEmailRecord[] = [];
  RAW_EMAIL_PATTERN.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = RAW_EMAIL_PATTERN.exec(prepared)) !== null) {
    const norm = normalizeEmailCandidate(m[1]);
    if (!norm) continue;
    const isMailto = /^mailto:/i.test(m[0]);
    const cls = classifyFoundEmail(norm.localPart, norm.domain);
    const method = isMailto ? 'Mailto Link' : defaultMethod;
    out.push({
      ...norm,
      ...cls,
      sourceUrl,
      sourceUrls: [sourceUrl],
      extractionMethod: method,
      extractionMethods: [method],
      verificationStatus,
      occurrences: 1,
    });
  }
  return out;
}

export class EmailDeduplicator {
  private map = new Map<string, FoundEmailRecord>();
  totalRawFound = 0;

  clear() {
    this.map.clear();
    this.totalRawFound = 0;
  }

  add(rec: FoundEmailRecord): boolean {
    if (!rec.email) return false;
    this.totalRawFound += 1;
    const key = rec.email.toLowerCase();
    const existing = this.map.get(key);
    if (!existing) {
      this.map.set(key, { ...rec, email: key });
      return true;
    }
    existing.occurrences += 1;
    if (rec.sourceUrl && !existing.sourceUrls.includes(rec.sourceUrl)) {
      existing.sourceUrls.push(rec.sourceUrl);
      if (existing.sourceUrl === 'Pasted Text') existing.sourceUrl = rec.sourceUrl;
    }
    if (rec.extractionMethod && !existing.extractionMethods.includes(rec.extractionMethod)) {
      existing.extractionMethods.push(rec.extractionMethod);
      if (existing.extractionMethod === 'Text Extraction' && rec.extractionMethod !== 'Text Extraction') {
        existing.extractionMethod = rec.extractionMethod;
      }
    }
    if (existing.verificationStatus === 'Unverified' && rec.verificationStatus !== 'Unverified') {
      existing.verificationStatus = rec.verificationStatus;
    }
    return false;
  }

  getUniqueRecords(): FoundEmailRecord[] {
    return Array.from(this.map.values());
  }

  getStats() {
    const uniqueCount = this.map.size;
    return {
      totalRawFound: this.totalRawFound,
      uniqueCount,
      duplicatesRemoved: Math.max(0, this.totalRawFound - uniqueCount),
    };
  }
}

export function isAllowedPublicResearchUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    if (!host || !host.includes('.')) return false;
    if (
      host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0' || host === '::1' ||
      host.endsWith('.local') || host.endsWith('.internal') ||
      host.startsWith('10.') || host.startsWith('192.168.') || host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function normalizeResearchUrl(raw: string): string {
  let s = String(raw || '').trim().replace(/^[<([{"'`]+/, '').replace(/[>)\]}"'`.,;!?]+$/, '');
  if (!s) return '';
  if (!/^https?:\/\//i.test(s) && /^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+/i.test(s) && !s.includes('@')) {
    s = `https://${s}`;
  }
  if (!isAllowedPublicResearchUrl(s)) return '';
  try {
    const u = new URL(s);
    u.hash = '';
    return u.toString();
  } catch {
    return '';
  }
}

export function detectPublicUrlsInText(text: string, explicitUrl = '', limit = 150): DetectedResearchUrl[] {
  const seen = new Set<string>();
  const results: DetectedResearchUrl[] = [];

  const pushUrl = (raw: string, fromExplicit: boolean) => {
    const clean = normalizeResearchUrl(raw);
    if (!clean) return;
    try {
      const u = new URL(clean);
      const host = u.hostname.toLowerCase();
      if (!fromExplicit && EXCLUDED_SEARCH_ENGINE_HOSTS.has(host)) return;
      const key = `${u.origin}${u.pathname}`.replace(/\/+$/, '').toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      results.push({
        url: clean,
        domain: host.replace(/^www\./, ''),
        selected: fromExplicit,
        fromExplicit,
      });
    } catch {
      // ignore
    }
  };

  if (explicitUrl) pushUrl(explicitUrl, true);
  const rawText = String(text || '');
  const lines = rawText.split(/\r?\n/);
  for (const rawLine of lines) {
    if (results.length >= limit) break;
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.includes('@')) continue;
    if (
      /^(?:https?:\/\/|www\.)[^\s<>"'`)\]]+$/i.test(trimmed) ||
      /^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d+)?(?:\/[^\s<>"'`)\]]*)?$/i.test(trimmed)
    ) {
      pushUrl(trimmed, true);
    }
  }
  const urlRe = /https?:\/\/[^\s<>"'`)\]]+/gi;
  let m: RegExpExecArray | null;
  while ((m = urlRe.exec(rawText)) !== null && results.length < limit) {
    pushUrl(m[0], false);
  }
  const wwwRe = /(?:^|[\s(>])((?:www\.)[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s<>"'`)\]]*)?)/gi;
  while ((m = wwwRe.exec(rawText)) !== null && results.length < limit) {
    pushUrl(m[1], false);
  }
  return results;
}

export function filterFoundEmails(
  records: FoundEmailRecord[],
  filterKey: EmailFinderFilterKey,
  searchQuery: string
): FoundEmailRecord[] {
  const q = searchQuery.trim().toLowerCase();
  return records.filter((r) => {
    switch (filterKey) {
      case 'GMAIL':
        if (!r.isGmail) return false;
        break;
      case 'BUSINESS':
        if (!r.isBusiness) return false;
        break;
      case 'FREE':
        if (!r.isFreeProvider) return false;
        break;
      case 'CUSTOM':
        if (!r.isCustomDomain) return false;
        break;
      case 'DEPARTMENTAL':
        if (!r.isDepartmental) return false;
        break;
      case 'UNVERIFIED':
        if (r.verificationStatus !== 'Unverified') return false;
        break;
      case 'UNIQUE':
      case 'ALL':
      default:
        break;
    }
    if (q) {
      const hay = `${r.email} ${r.emailType} ${r.domain} ${r.sourceUrl} ${r.extractionMethod} ${r.verificationStatus}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function formatBareEmailsForClipboard(records: FoundEmailRecord[]): string {
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const r of records) {
    const em = r.email.trim().toLowerCase();
    if (!em || seen.has(em)) continue;
    seen.add(em);
    lines.push(em);
  }
  return lines.join('\n');
}

const EXPORT_HEADERS = ['Email Address', 'Email Type', 'Domain', 'Source URL', 'Extraction Method', 'Verification Status'];

export function buildEmailFinderExportPayload(records: FoundEmailRecord[], format: 'txt' | 'csv' | 'xlsx' | 'json') {
  const rows = records.map((r) => [
    r.email,
    r.emailType,
    r.domain,
    r.sourceUrl,
    r.extractionMethod,
    r.verificationStatus,
  ]);
  if (format === 'txt') {
    return { mime: 'text/plain', ext: 'txt', data: records.map((r) => r.email).join('\n') };
  }
  if (format === 'csv') {
    return { mime: 'text/csv;charset=utf-8', ext: 'csv', data: buildCsvString(EXPORT_HEADERS, rows) };
  }
  if (format === 'xlsx') {
    return {
      mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      ext: 'xlsx',
      bytes: buildXlsxBytes('Extracted Emails', EXPORT_HEADERS, rows),
    };
  }
  return {
    mime: 'application/json',
    ext: 'json',
    data: JSON.stringify(
      records.map((r) => ({
        email: r.email,
        emailType: r.emailType,
        domain: r.domain,
        sourceUrl: r.sourceUrl,
        extractionMethod: r.extractionMethod,
        verificationStatus: r.verificationStatus,
      })),
      null,
      2
    ),
  };
}
