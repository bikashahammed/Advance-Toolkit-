/**
 * Advance Toolkit — Email Normalizer Module
 * Cleans wrappers, punctuation, mailto queries, glued SERP/web trailing text (e.g. .comread / .com.read),
 * and normalizes domain & casing cleanly.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { isValidParsedEmail } from './email-parser.js';

export const KNOWN_EXACT_EMAIL_DOMAINS = [
  'optusnet.com.au',
  'virginmedia.com',
  'yahoo.com.au',
  'protonmail.com',
  'btinternet.com',
  'googlemail.com',
  'hotmail.co.uk',
  'outlook.co.uk',
  'rediffmail.com',
  'windstream.net',
  'rocketmail.com',
  'bellsouth.net',
  'earthlink.net',
  'mailfence.com',
  'sbcglobal.net',
  'videotron.ca',
  'optonline.net',
  'yahoo.co.uk',
  'tutanota.com',
  'fastmail.com',
  'hushmail.com',
  'talktalk.net',
  'spectrum.net',
  'frontier.com',
  't-online.de',
  'freenet.de',
  'interia.pl',
  'rambler.ru',
  'virgilio.it',
  'wanadoo.fr',
  'laposte.net',
  'comcast.net',
  'verizon.net',
  'charter.net',
  'netzero.net',
  'bigpond.com',
  'hotmail.com',
  'outlook.com',
  'icloud.com',
  'yandex.com',
  'proton.me',
  'libero.it',
  'seznam.cz',
  'orange.fr',
  'yandex.ru',
  'gmail.com',
  'yahoo.com',
  'ymail.com',
  'inbox.com',
  'rogers.com',
  'runbox.com',
  'telus.net',
  'email.cz',
  'yahoo.ca',
  'yahoo.in',
  'alice.it',
  'live.com',
  'zoho.com',
  'mail.com',
  'lycos.com',
  'excite.com',
  'juno.com',
  'free.fr',
  'shaw.ca',
  'tuta.com',
  'tuta.io',
  'mail.ru',
  'web.de',
  'gmx.com',
  'gmx.de',
  'gmx.net',
  'aol.com',
  'msn.com',
  'att.net',
  'cox.net',
  'sky.com',
  'onet.pl',
  'mac.com',
  'me.com',
  'pm.me',
  'wp.pl',
].sort((a, b) => b.length - a.length);

const KNOWN_EXACT_DOMAIN_SET = new Set(KNOWN_EXACT_EMAIL_DOMAINS);

// Domains that legitimately have regional country extensions beyond their .com base
const ALLOWED_REGIONAL_PROVIDER_SUFFIX_RE =
  /^(?:yahoo|hotmail|outlook|live|msn)\.(?:com?\.[a-z]{2}|[a-z]{2})$/i;

// Common valid IANA gTLDs & ccTLDs so valid domains (e.g. @firm.company, @team.solutions, @my.info) are never truncated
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
  'fitness', 'yoga', 'studio', 'photo', 'photography', 'art', 'gallery', 'music', 'video', 'films', 'news',
  'press', 'blog', 'wiki', 'link', 'links', 'click', 'help', 'support', 'guide', 'expert', 'pro', 'vip',
  'top', 'best', 'one', 'plus', 'zone', 'space', 'works', 'ventures', 'capital', 'partners', 'holdings',
  'enterprises', 'industries', 'international', 'management', 'finance', 'financial', 'tax', 'accounting',
  'insurance', 'health', 'healthcare', 'medical', 'vet', 'pet', 'pets', 'school', 'academy', 'college',
  'university', 'training', 'courses', 'education', 'institute', 'foundation', 'charity', 'church',
  'direct', 'express', 'delivery', 'supply', 'tools', 'equipment', 'parts', 'inc', 'llc', 'ltd',
  'corp', 'gmbh', 'sarl', 'nyc', 'london', 'berlin', 'paris', 'tokyo', 'sydney', 'melbourne', 'miami',
  'vegas', 'boston', 'texas',
]);

// Trailing words glued after a dot on scraped SERP/directory cards (e.g. gmail.com.read, company.com.visit)
const SCRAPED_TRAILING_UI_LABELS_RE =
  /\.(read|more|view|visit|call|phone|tel|email|mail|contact|website|web|site|link|click|open|share|save|follow|directions|map|maps|menu|home|about|page|pages|post|reply|send|text|chat|hours|review|reviews|details|profile|listing|report|edit|verify|copy|pdf|print|next|prev|back|top|submit|search|find|get|see|show|hide|full|learn|readmore|viewmore|seeall|showmore|unknown|verified|unverified|none|null)(?:\.[a-z0-9-]+)*$/i;

// Ordered longest-first for splitting glued dotless suffixes like .comread / .co.ukread / .com.auview
const STRIPPABLE_BASE_TLDS = [
  'com.au', 'co.uk', 'org.uk', 'gov.uk', 'ac.uk', 'co.nz', 'co.in', 'com.br', 'com.mx', 'co.za',
  'com', 'net', 'org', 'edu', 'gov', 'biz', 'info', 'io', 'co', 'us', 'ca', 'uk', 'de', 'fr',
  'it', 'cz', 'pl', 'ru', 'me', 'au', 'in', 'tv', 'cc', 'ai',
];

/**
 * Cleans trailing UI/SERP words glued onto known providers or business TLDs
 * e.g. mrjimchristensen@gmail.comread -> mrjimchristensen@gmail.com
 *      westsidelocksandkeys@gmail.com.read -> westsidelocksandkeys@gmail.com
 */
export function cleanGluedEmailDomain(rawDomain, rawOriginalToken = '') {
  let domain = String(rawDomain || '').trim().toLowerCase();
  if (!domain || !domain.includes('.')) return domain;

  // Handle CamelCase glue boundary like @company.companyRead or @gmail.comRead before lowercasing
  if (rawOriginalToken && rawOriginalToken.includes('@')) {
    const origDom = rawOriginalToken.slice(rawOriginalToken.indexOf('@') + 1).trim();
    const camelSplit = origDom.match(/^([a-z0-9.-]+\.[a-z]{2,15})([A-Z][a-zA-Z0-9]*)$/);
    if (camelSplit) {
      const candidateBase = camelSplit[1].toLowerCase();
      const baseTld = candidateBase.split('.').pop();
      if (KNOWN_EXACT_DOMAIN_SET.has(candidateBase) || VALID_FINAL_TLDS.has(baseTld)) {
        domain = candidateBase;
      }
    }
  }

  // Strip multiple trailing dots or junk punctuation
  domain = domain.replace(/\.+$/, '');

  // 1. Exact known consumer/ISP domains with glued dot-words or dotless tails
  for (const known of KNOWN_EXACT_EMAIL_DOMAINS) {
    if (domain === known) return known;

    // Case A: glued with a dot -> e.g. gmail.com.read, yahoo.com.more
    if (domain.startsWith(`${known}.`)) {
      if (KNOWN_EXACT_DOMAIN_SET.has(domain)) return domain;
      if (ALLOWED_REGIONAL_PROVIDER_SUFFIX_RE.test(domain)) return domain;
      return known;
    }

    // Case B: glued without a dot -> e.g. gmail.comread, hotmail.comview
    // Guard against subdomains such as mail.company.com (which has a later dot and valid TLD)
    if (domain.startsWith(known)) {
      const remainder = domain.slice(known.length);
      if (remainder && !remainder.includes('.') && /^[a-z0-9-]+$/i.test(remainder)) {
        const finalLabel = domain.split('.').pop();
        if (!VALID_FINAL_TLDS.has(finalLabel)) {
          return known;
        }
      }
    }
  }

  // 2. General/business domains with glued UI dot-word after valid TLD -> e.g. company.com.read, firm.co.uk.visit
  const baseWithDotSuffix = domain.match(
    /^([a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com\.au|co\.uk|org\.uk|com|net|org|edu|gov|io|co|biz|info|us|ca|uk|de|fr|it|cz|pl|ru|me|au|in))(\..+)$/i
  );
  if (baseWithDotSuffix && SCRAPED_TRAILING_UI_LABELS_RE.test(baseWithDotSuffix[2])) {
    return baseWithDotSuffix[1].toLowerCase();
  }

  // 3. General/business domains with dotless glued word -> e.g. company.comread, acme.co.ukread, biz.ioread
  const labels = domain.split('.');
  const lastLabel = labels[labels.length - 1] || '';
  if (lastLabel && !VALID_FINAL_TLDS.has(lastLabel)) {
    // Check 2-part TLD like co.ukread or com.auview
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

    // Check single-label TLD prefixes like .comread -> .com, .netmore -> .net
    for (const baseTld of STRIPPABLE_BASE_TLDS) {
      if (baseTld.includes('.')) continue;
      if (lastLabel.startsWith(baseTld) && lastLabel.length > baseTld.length) {
        const gluedTail = lastLabel.slice(baseTld.length);
        // Require purely alpha/digit glued text; avoid breaking hyphenated sub-labels unless valid prefix
        if (/^[a-z0-9]+$/i.test(gluedTail)) {
          return `${labels.slice(0, -1).join('.')}.${baseTld}`;
        }
      }
    }
  }

  return domain;
}

/**
 * Cleans and normalizes a raw email token extracted from text or HTML.
 * Strips glued domain suffixes (e.g. .comread / .com.read) while preserving local-part casing cleanly.
 */
export function normalizeEmailCandidate(rawToken) {
  let s = String(rawToken ?? '').trim();
  if (!s) return null;

  // Strip mailto: prefix and trailing query params (?subject=...)
  s = s.replace(/^mailto:\s*/i, '');
  const qIdx = s.indexOf('?');
  if (qIdx !== -1) s = s.slice(0, qIdx);

  // Trim surrounding wrappers, quotes, brackets, and trailing sentence punctuation
  s = s.replace(/^[\s<([{"'`,;:]+/, '');
  s = s.replace(/[\s>)\]}"'`,;:.!?]+$/, '');

  // Decode residual encoded @ or whitespace artifacts
  s = s.replace(/%40/gi, '@').replace(/\s+/g, '');

  const rawAtIdx = s.indexOf('@');
  if (rawAtIdx <= 0 || rawAtIdx !== s.lastIndexOf('@')) return null;

  const displayLocal = s.slice(0, rawAtIdx);
  const rawDom = s.slice(rawAtIdx + 1).toLowerCase();
  const cleanDomain = cleanGluedEmailDomain(rawDom, s);
  const canonical = `${displayLocal.toLowerCase()}@${cleanDomain}`;

  if (!isValidParsedEmail(canonical)) return null;

  return {
    email: canonical,
    displayEmail: `${displayLocal}@${cleanDomain}`,
    localPart: displayLocal.toLowerCase(),
    domain: cleanDomain,
  };
}
