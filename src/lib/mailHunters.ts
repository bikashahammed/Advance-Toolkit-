import { cleanGluedEmailDomain } from './advancedEmailFinder.ts';

export const POPULAR_MAIL_NICHES: string[] = [
  'Locksmith',
  'Plumber',
  'Electrician',
  'Roofing Contractor',
  'Dentist',
  'Real Estate Agent',
  'Restaurant',
  'Beauty Salon & Spa',
  'Auto Repair',
  'Law Firm',
  'Digital Marketing Agency',
  'General Contractor',
  'HVAC Service',
  'Cleaning Service',
  'Landscaping',
  'Pest Control',
  'Moving Company',
  'Photography Studio',
  'Accounting & Tax',
  'Car Detailing',
  'Chiropractor',
  'Veterinarian',
  'Gym & Fitness',
  'Bakery & Cafe',
];

export interface EmailProviderOption {
  domain: string;
  label: string;
  group: 'Popular' | 'ISP & Regional' | 'Privacy & Business Free';
}

export const PERSONAL_EMAIL_PROVIDERS: EmailProviderOption[] = [
  { domain: 'gmail.com', label: 'Gmail (@gmail.com)', group: 'Popular' },
  { domain: 'outlook.com', label: 'Outlook (@outlook.com)', group: 'Popular' },
  { domain: 'hotmail.com', label: 'Hotmail (@hotmail.com)', group: 'Popular' },
  { domain: 'yahoo.com', label: 'Yahoo (@yahoo.com)', group: 'Popular' },
  { domain: 'icloud.com', label: 'iCloud (@icloud.com)', group: 'Popular' },
  { domain: 'live.com', label: 'Live (@live.com)', group: 'Popular' },
  { domain: 'msn.com', label: 'MSN (@msn.com)', group: 'Popular' },
  { domain: 'aol.com', label: 'AOL (@aol.com)', group: 'Popular' },
  { domain: 'me.com', label: 'Apple Me (@me.com)', group: 'Popular' },
  { domain: 'ymail.com', label: 'Ymail (@ymail.com)', group: 'Popular' },
  { domain: 'rocketmail.com', label: 'Rocketmail (@rocketmail.com)', group: 'Popular' },
  { domain: 'protonmail.com', label: 'ProtonMail (@protonmail.com)', group: 'Privacy & Business Free' },
  { domain: 'proton.me', label: 'Proton (@proton.me)', group: 'Privacy & Business Free' },
  { domain: 'zoho.com', label: 'Zoho (@zoho.com)', group: 'Privacy & Business Free' },
  { domain: 'mail.com', label: 'Mail.com (@mail.com)', group: 'Privacy & Business Free' },
  { domain: 'gmx.com', label: 'GMX (@gmx.com)', group: 'Privacy & Business Free' },
  { domain: 'yandex.com', label: 'Yandex (@yandex.com)', group: 'Privacy & Business Free' },
  { domain: 'att.net', label: 'AT&T (@att.net)', group: 'ISP & Regional' },
  { domain: 'comcast.net', label: 'Comcast (@comcast.net)', group: 'ISP & Regional' },
  { domain: 'verizon.net', label: 'Verizon (@verizon.net)', group: 'ISP & Regional' },
  { domain: 'sbcglobal.net', label: 'SBCGlobal (@sbcglobal.net)', group: 'ISP & Regional' },
  { domain: 'cox.net', label: 'Cox (@cox.net)', group: 'ISP & Regional' },
];

export const SOCIAL_SOURCE_PLATFORMS = [
  { value: 'all', label: 'All Public Web & Directories' },
  { value: 'facebook.com', label: 'Facebook (facebook.com)' },
  { value: 'linkedin.com', label: 'LinkedIn (linkedin.com)' },
  { value: 'instagram.com', label: 'Instagram (instagram.com)' },
  { value: 'twitter.com', label: 'X / Twitter (x.com / twitter.com)' },
  { value: 'youtube.com', label: 'YouTube (youtube.com)' },
] as const;

export interface LinkedInHunterProfileResult {
  inputUrl: string;
  platform: 'linkedin-profile' | 'linkedin-company' | 'facebook-page' | 'other';
  entityName: string;
  website: string;
  businessEmail: string;
  phoneNumber: string;
  address: string;
  cityStateCountry: string;
  industry: string;
  companySize: string;
  linkedInUrl: string;
  facebookUrl: string;
  contactPerson: string;
  jobTitle: string;
  personalBusinessEmail: string;
  sourceUrl: string;
  allEmails: string[];
  notes: string[];
  error?: string;
}

export interface MailHunterLeadItem {
  email: string;
  city: string;
  niche: string;
  domain: string;
  businessName: string;
  platform: string;
  sourceUrl: string;
  snippet: string;
}

export interface MailHunterResponsePayload {
  niche: string;
  cityLocation: string;
  domains: string[];
  platform: string;
  queriesUsed: string[];
  sourcesChecked: number;
  pagesScanned?: number;
  totalPlannedPages?: number;
  nextPageStart?: number | null;
  leads: MailHunterLeadItem[];
  warnings: string[];
}

export interface MailHunterSearchPlanItem {
  engine: 'google' | 'bing' | 'yahoo' | 'ddg';
  query: string;
  pageNumber: number;
  serpPage: number;
  url: string;
}

const JUNK_EMAIL_PREFIXES = new Set([
  'example', 'test', 'testing', 'user', 'username', 'yourname', 'name', 'email',
  'noreply', 'no-reply', 'donotreply', 'do-not-reply', 'mailer-daemon', 'postmaster',
  'abuse', 'spam', 'privacy', 'sentry', 'placeholder', 'sample', 'demo', 'someone',
]);

const JUNK_EMAIL_SUBSTRINGS = [
  'example.com', 'test.com', 'yourdomain', 'domain.com', 'wixpress.com',
  'sentry.io', 'schema.org', 'w3.org', '.png', '.jpg', '.jpeg', '.svg', '.webp',
];

export function decodeHtmlText(str: string): string {
  return String(str || '')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, n) => {
      const code = Number(n);
      return Number.isFinite(code) && code > 0 && code < 65536 ? String.fromCharCode(code) : '';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripAllTags(html: string): string {
  return decodeHtmlText(
    String(html || '')
      .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  );
}

export function normalizeSocialHunterUrl(raw: string): {
  valid: boolean;
  url: string;
  platform: 'linkedin-profile' | 'linkedin-company' | 'facebook-page' | 'other';
  slug: string;
  derivedName: string;
} {
  let candidate = String(raw || '').trim();
  if (!candidate) {
    return { valid: false, url: '', platform: 'other', slug: '', derivedName: '' };
  }
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }
  try {
    const u = new URL(candidate);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') {
      return { valid: false, url: '', platform: 'other', slug: '', derivedName: '' };
    }
    const host = u.hostname.toLowerCase().replace(/^(?:www\.|m\.|mbasic\.|[a-z]{2}\.)/, '');
    const segments = u.pathname.split('/').filter(Boolean);

    const slugToName = (s: string, stripLiHash: boolean) => {
      let decoded = decodeURIComponent(s || '');
      if (stripLiHash) {
        decoded = decoded.replace(/-[a-f0-9]{6,12}$/i, '').replace(/-\d{5,}$/i, '');
      }
      return decoded
        .replace(/[-_.]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/\b\w/g, (c) => c.toUpperCase());
    };

    if (host === 'linkedin.com' || host.endsWith('.linkedin.com')) {
      const kind = (segments[0] || '').toLowerCase();
      if (kind === 'in' || kind === 'pub') {
        const slug = segments[1] || '';
        return {
          valid: true,
          url: `https://www.linkedin.com/in/${slug}`,
          platform: 'linkedin-profile',
          slug,
          derivedName: slugToName(slug, true),
        };
      }
      if (kind === 'company' || kind === 'school' || kind === 'showcase') {
        const slug = segments[1] || '';
        return {
          valid: true,
          url: `https://www.linkedin.com/${kind}/${slug}`,
          platform: 'linkedin-company',
          slug,
          derivedName: slugToName(slug, false),
        };
      }
      const slug = segments[segments.length - 1] || '';
      return {
        valid: true,
        url: u.toString(),
        platform: 'linkedin-company',
        slug,
        derivedName: slugToName(slug, false),
      };
    }

    if (host === 'facebook.com' || host === 'fb.com') {
      let slug = segments[0] || '';
      if (slug.toLowerCase() === 'pages' && segments[1]) {
        slug = segments[1];
      } else if (slug.toLowerCase() === 'profile.php') {
        slug = u.searchParams.get('id') || '';
      }
      const cleanFb = u.pathname.toLowerCase().includes('profile.php')
        ? `https://www.facebook.com/profile.php?id=${encodeURIComponent(slug)}`
        : `https://www.facebook.com/${slug}`;
      return {
        valid: true,
        url: cleanFb,
        platform: 'facebook-page',
        slug,
        derivedName: /^\d+$/.test(slug) ? '' : slugToName(slug, false),
      };
    }

    return {
      valid: true,
      url: u.toString(),
      platform: 'other',
      slug: u.hostname,
      derivedName: u.hostname.replace(/^www\./, '').split('.')[0] || '',
    };
  } catch {
    return { valid: false, url: '', platform: 'other', slug: '', derivedName: '' };
  }
}

export function normalizeSingleCleanedEmail(rawToken: string): string {
  const s = String(rawToken || '')
    .trim()
    .replace(/^mailto:\s*/i, '')
    .split('?')[0]
    .replace(/^[\s<([{"'`,;:]+/, '')
    .replace(/[\s>)\]}"'`,;:.!?]+$/, '');
  const parts = s.split('@');
  if (parts.length !== 2) return '';
  const local = parts[0].toLowerCase();
  const cleanDom = cleanGluedEmailDomain(parts[1].toLowerCase(), s);
  const email = `${local}@${cleanDom}`;
  if (!local || local.length < 2 || local.length > 64) return '';
  if (JUNK_EMAIL_PREFIXES.has(local)) return '';
  if (JUNK_EMAIL_SUBSTRINGS.some((sub) => email.includes(sub))) return '';
  if (!/^[a-z0-9.-]+\.[a-z]{2,24}$/.test(cleanDom)) return '';
  return email;
}

export function decodeCloudflareEmailHex(hex: string): string {
  const clean = String(hex || '').trim().replace(/[^a-f0-9]/gi, '');
  if (clean.length < 4 || clean.length % 2 !== 0) return '';
  const key = parseInt(clean.slice(0, 2), 16);
  if (!Number.isFinite(key)) return '';
  let out = '';
  for (let i = 2; i < clean.length; i += 2) {
    const byte = parseInt(clean.slice(i, i + 2), 16);
    if (!Number.isFinite(byte)) return '';
    out += String.fromCharCode(byte ^ key);
  }
  return out;
}

export function extractCleanedEmails(text: string): string[] {
  const prepared = String(text || '')
    .replace(/&#0*64;|&#x0*40;|%40|\\u0040/gi, '@')
    .replace(/&#0*46;|&#x0*2e;/gi, '.')
    .replace(/\s*(?:\[at\]|\(at\)|\{at\})\s*/gi, '@')
    .replace(/\s*(?:\[dot\]|\(dot\)|\{dot\})\s*/gi, '.');
  const rawMatches = prepared.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,32}/g) || [];
  const out = new Set<string>();
  for (const m of rawMatches) {
    const email = normalizeSingleCleanedEmail(m);
    if (email) out.add(email);
  }
  return Array.from(out);
}

export function decodeBingRedirectUrl(href: string): string {
  try {
    const cleanHref = decodeHtmlText(href);
    const u = new URL(cleanHref, 'https://www.bing.com');
    if (u.hostname.endsWith('bing.com') && u.pathname.startsWith('/ck/')) {
      const encoded = u.searchParams.get('u') || '';
      if (encoded.startsWith('a1')) {
        const b64 = encoded.slice(2).replace(/-/g, '+').replace(/_/g, '/');
        const decoded =
          typeof Buffer !== 'undefined'
            ? Buffer.from(b64, 'base64').toString('utf8')
            : atob(b64);
        if (/^https?:\/\//i.test(decoded)) return decoded;
      }
    }
    return /^https?:\/\//i.test(u.toString()) ? u.toString() : '';
  } catch {
    return '';
  }
}

export interface ParsedSearchHit {
  title: string;
  url: string;
  snippet: string;
  emails: string[];
}

export function parseBingSerpHits(html: string): ParsedSearchHit[] {
  const hits: ParsedSearchHit[] = [];
  const blocks = String(html || '').split(/<li[^>]*class=["'][^"']*\bb_algo\b[^"']*["'][^>]*>/i).slice(1);
  for (const block of blocks) {
    const endIdx = block.indexOf('</li>');
    const chunk = endIdx > -1 ? block.slice(0, endIdx + 2000) : block.slice(0, 6000);
    const hrefMatch = chunk.match(/<h2[^>]*>[\s\S]*?<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i)
      || chunk.match(/<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
    if (!hrefMatch) continue;
    const rawHref = hrefMatch[1];
    const resolved = decodeBingRedirectUrl(rawHref);
    if (!resolved || /bing\.com|microsoft\.com|zhihu\.com|google\.com\/chrome|support\.google/i.test(resolved)) {
      continue;
    }
    const title = stripAllTags(hrefMatch[2]);
    const snippetMatch = chunk.match(/<div[^>]+class=["'][^"']*b_caption[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)
      || chunk.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
    const snippet = stripAllTags(snippetMatch ? snippetMatch[1] : chunk);
    const emails = extractCleanedEmails(`${title} ${snippet}`);
    hits.push({ title, url: resolved, snippet, emails });
  }
  return hits;
}

export function parseDuckDuckGoHits(html: string): ParsedSearchHit[] {
  const hits: ParsedSearchHit[] = [];
  const blocks = String(html || '').split(/class="result__body"/i).slice(1);
  for (const b of blocks) {
    const aMatch = b.match(/class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!aMatch) continue;
    let resolved = decodeHtmlText(aMatch[1]);
    try {
      const u = new URL(resolved, 'https://duckduckgo.com');
      const uddg = u.searchParams.get('uddg');
      if (uddg) resolved = decodeURIComponent(uddg);
    } catch {
      // ignore
    }
    if (!/^https?:\/\//i.test(resolved)) continue;
    const title = stripAllTags(aMatch[2]);
    const snipMatch = b.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/(?:a|div)>/i);
    const snippet = stripAllTags(snipMatch ? snipMatch[1] : b.slice(0, 800));
    const emails = extractCleanedEmails(`${title} ${snippet}`);
    hits.push({ title, url: resolved, snippet, emails });
  }
  return hits;
}

export function parseGoogleSerpHits(html: string): ParsedSearchHit[] {
  const hits: ParsedSearchHit[] = [];
  const seenUrls = new Set<string>();
  const src = String(html || '')
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ');

  const unwrapGoogleHref = (rawHref: string): string => {
    const clean = decodeHtmlText(rawHref);
    if (clean.startsWith('/url?')) {
      try {
        const u = new URL(clean, 'https://www.google.com');
        const q = u.searchParams.get('q') || u.searchParams.get('url') || '';
        return /^https?:\/\//i.test(q) ? q : '';
      } catch {
        return '';
      }
    }
    return /^https?:\/\//i.test(clean) ? clean : '';
  };

  const cardBlocks = src.split(/<div[^>]+class="[^"]*\b(?:MjjYud|tF2Cxc|Gx5Zad|ZINbbc)\b[^"]*"[^>]*>/i).slice(1);
  for (const rawBlock of cardBlocks) {
    const block = rawBlock.slice(0, 8000);
    const aMatch = block.match(/<a[^>]+href=["'](\/url\?[^"']+|https?:\/\/[^"']+)["'][^>]*>([\s\S]{3,500}?)<\/a>/i);
    if (!aMatch) continue;
    const resolved = unwrapGoogleHref(aMatch[1]);
    if (!resolved || /google\.com|gstatic\.com|googleapis\.com|schema\.org|w3\.org|accounts\.google|support\.google/i.test(resolved)) {
      continue;
    }
    const h3 = block.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i);
    const title = stripAllTags(h3 ? h3[1] : aMatch[2]);
    if (!title || title.length < 3) continue;
    const snippet = stripAllTags(block);
    const emails = extractCleanedEmails(`${title} ${snippet}`);
    if (!seenUrls.has(resolved)) {
      seenUrls.add(resolved);
      hits.push({ title, url: resolved, snippet, emails });
    }
  }

  if (hits.length === 0) {
    const blockRe = /<a[^>]+href=["'](\/url\?[^"']+|https?:\/\/[^"']+)["'][^>]*>([\s\S]{3,350}?)<\/a>/gi;
    let m: RegExpExecArray | null;
    while ((m = blockRe.exec(src)) !== null) {
      const resolved = unwrapGoogleHref(m[1]);
      if (!resolved || /google\.com|gstatic\.com|googleapis\.com|schema\.org|w3\.org/i.test(resolved)) continue;
      const inner = m[2];
      const h3 = inner.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i);
      const title = stripAllTags(h3 ? h3[1] : inner);
      if (!title || title.length < 3) continue;
      const contextWindow = src.slice(Math.max(0, m.index - 80), Math.min(src.length, m.index + 750));
      const snippet = stripAllTags(contextWindow);
      const emails = extractCleanedEmails(`${title} ${snippet}`);
      if (!seenUrls.has(resolved)) {
        seenUrls.add(resolved);
        hits.push({ title, url: resolved, snippet, emails });
      }
    }
  }

  return hits;
}

export function parseYahooSerpHits(html: string): ParsedSearchHit[] {
  const hits: ParsedSearchHit[] = [];
  const seen = new Set<string>();
  const blocks = String(html || '').split(/class="[^"]*\b(?:algo|dd algo)\b[^"]*"/i).slice(1);
  for (const chunk of blocks) {
    const block = chunk.slice(0, 6000);
    const aMatch = block.match(/<h3[^>]*>[\s\S]*?<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i)
      || block.match(/<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
    if (!aMatch) continue;
    let resolved = decodeHtmlText(aMatch[1]);
    const ruMatch = resolved.match(/\/RU=([^/]+)\//i);
    if (ruMatch && ruMatch[1]) {
      try {
        resolved = decodeURIComponent(ruMatch[1]);
      } catch {
        // ignore
      }
    }
    if (!/^https?:\/\//i.test(resolved) || /yahoo\.com|oath\.com|bing\.com/i.test(resolved)) continue;
    if (seen.has(resolved)) continue;
    seen.add(resolved);
    const title = stripAllTags(aMatch[2]);
    const pMatch = block.match(/<div[^>]*class="[^"]*compText[^"]*"[^>]*>([\s\S]*?)<\/div>/i)
      || block.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
    const snippet = stripAllTags(pMatch ? pMatch[1] : block);
    const emails = extractCleanedEmails(`${title} ${snippet}`);
    hits.push({ title, url: resolved, snippet, emails });
  }
  return hits;
}

const LOCATION_STOP = new Set([
  'the', 'and', 'of', 'in', 'at', 'for', 'near', 'city', 'state', 'country',
  'united', 'states', 'usa', 'uk', 'area', 'metro', 'county',
]);

const GENERIC_NICHE_FILLER = new Set([
  'contractor', 'contractors', 'service', 'services', 'company', 'companies',
  'agency', 'firm', 'studio', 'shop', 'store', 'center', 'specialist',
  'specialists', 'agent', 'agents', 'group', 'llc', 'inc', 'co', 'business',
]);

const NICHE_SYNONYMS: Record<string, string[]> = {
  locksmith: ['locksmith', 'locksmiths', 'locks', 'lock', 'keys'],
  plumber: ['plumber', 'plumbing', 'plumb'],
  plumbing: ['plumber', 'plumbing', 'plumb'],
  electrician: ['electrician', 'electrical', 'electric'],
  electrical: ['electrician', 'electrical', 'electric'],
  roofing: ['roofing', 'roofer', 'roofers', 'roof'],
  roofer: ['roofing', 'roofer', 'roofers', 'roof'],
  dentist: ['dentist', 'dental', 'dentistry'],
  dental: ['dentist', 'dental', 'dentistry'],
  real: ['realty', 'realtor', 'real estate', 'property'],
  estate: ['estate', 'realty', 'realtor', 'properties'],
  realtor: ['realtor', 'realty', 'real estate'],
  law: ['law', 'lawyer', 'attorney', 'legal'],
  lawyer: ['law', 'lawyer', 'attorney', 'legal'],
  attorney: ['attorney', 'lawyer', 'law', 'legal'],
  hvac: ['hvac', 'heating', 'cooling', 'air conditioning'],
  cleaning: ['cleaning', 'cleaner', 'cleaners', 'janitorial', 'maid'],
  landscaping: ['landscaping', 'landscape', 'lawn'],
  moving: ['moving', 'mover', 'movers'],
  chiropractor: ['chiropractor', 'chiropractic'],
  veterinarian: ['veterinarian', 'veterinary', 'vet'],
  accounting: ['accounting', 'accountant', 'cpa', 'tax', 'bookkeeping'],
  tax: ['tax', 'taxes', 'cpa', 'accounting'],
  beauty: ['beauty', 'salon', 'spa', 'hair', 'cosmetic'],
  salon: ['salon', 'beauty', 'hair', 'spa'],
  marketing: ['marketing', 'digital', 'seo', 'advertising'],
  auto: ['auto', 'automotive', 'car', 'mechanic'],
  detailing: ['detailing', 'detail', 'car wash'],
  fitness: ['fitness', 'gym', 'training', 'workout'],
  gym: ['gym', 'fitness', 'training'],
  bakery: ['bakery', 'cafe', 'coffee', 'bakeshop', 'pastry'],
  cafe: ['cafe', 'coffee', 'bakery'],
  photography: ['photography', 'photographer', 'photo'],
};

const STATE_NAME_TO_ABBR: Record<string, string> = {
  alabama: 'al', alaska: 'ak', arizona: 'az', arkansas: 'ar', california: 'ca',
  colorado: 'co', connecticut: 'ct', delaware: 'de', florida: 'fl', georgia: 'ga',
  hawaii: 'hi', idaho: 'id', illinois: 'il', indiana: 'in', iowa: 'ia',
  kansas: 'ks', kentucky: 'ky', louisiana: 'la', maine: 'me', maryland: 'md',
  massachusetts: 'ma', michigan: 'mi', minnesota: 'mn', mississippi: 'ms', missouri: 'mo',
  montana: 'mt', nebraska: 'ne', nevada: 'nv', 'new hampshire': 'nh', 'new jersey': 'nj',
  'new mexico': 'nm', 'new york': 'ny', 'north carolina': 'nc', 'north dakota': 'nd',
  ohio: 'oh', oklahoma: 'ok', oregon: 'or', pennsylvania: 'pa', 'rhode island': 'ri',
  'south carolina': 'sc', 'south dakota': 'sd', tennessee: 'tn', texas: 'tx', utah: 'ut',
  vermont: 'vt', virginia: 'va', washington: 'wa', 'west virginia': 'wv', wisconsin: 'wi',
  wyoming: 'wy', ontario: 'on', quebec: 'qc', 'british columbia': 'bc', alberta: 'ab',
};

const ABBR_TO_STATE_NAME: Record<string, string> = Object.fromEntries(
  Object.entries(STATE_NAME_TO_ABBR).map(([name, abbr]) => [abbr, name])
);

const METRO_SUB_AREAS: Array<{ pattern: RegExp; areas: string[]; aliases: string[] }> = [
  {
    pattern: /\b(new york|nyc|manhattan)\b/i,
    areas: [
      'Brooklyn, NY', 'Queens, NY', 'Bronx, NY', 'Manhattan, NY', 'Staten Island, NY',
      'Jersey City, NJ', 'Hoboken, NJ', 'Yonkers, NY', 'Newark, NJ', 'White Plains, NY',
    ],
    aliases: [
      'new york', 'nyc', 'manhattan', 'brooklyn', 'queens', 'bronx', 'staten island',
      'jersey city', 'hoboken', 'yonkers', 'newark', 'long island', 'flushing', 'astoria', 'ny', 'nj',
    ],
  },
  {
    pattern: /\b(los angeles|la)\b/i,
    areas: ['Hollywood, CA', 'Santa Monica, CA', 'Pasadena, CA', 'Burbank, CA', 'Glendale, CA', 'Long Beach, CA', 'Inglewood, CA'],
    aliases: ['los angeles', 'hollywood', 'santa monica', 'pasadena', 'burbank', 'glendale', 'long beach', 'ca'],
  },
  {
    pattern: /\b(chicago)\b/i,
    areas: ['Evanston, IL', 'Oak Park, IL', 'Skokie, IL', 'Cicero, IL', 'Naperville, IL', 'Schaumburg, IL', 'Aurora, IL'],
    aliases: ['chicago', 'evanston', 'oak park', 'skokie', 'cicero', 'naperville', 'schaumburg', 'il'],
  },
  {
    pattern: /\b(houston)\b/i,
    areas: ['Katy, TX', 'Pasadena, TX', 'Sugar Land, TX', 'Pearland, TX', 'Spring, TX', 'The Woodlands, TX'],
    aliases: ['houston', 'katy', 'pasadena', 'sugar land', 'pearland', 'spring', 'tx'],
  },
  {
    pattern: /\b(miami)\b/i,
    areas: ['Miami Beach, FL', 'Coral Gables, FL', 'Hialeah, FL', 'Doral, FL', 'Kendall, FL', 'Fort Lauderdale, FL', 'Hollywood, FL'],
    aliases: ['miami', 'miami beach', 'coral gables', 'hialeah', 'doral', 'kendall', 'fort lauderdale', 'fl'],
  },
  {
    pattern: /\b(dallas)\b/i,
    areas: ['Fort Worth, TX', 'Arlington, TX', 'Plano, TX', 'Irving, TX', 'Garland, TX', 'Frisco, TX'],
    aliases: ['dallas', 'fort worth', 'arlington', 'plano', 'irving', 'garland', 'tx'],
  },
  {
    pattern: /\b(atlanta)\b/i,
    areas: ['Marietta, GA', 'Decatur, GA', 'Sandy Springs, GA', 'Roswell, GA', 'Alpharetta, GA'],
    aliases: ['atlanta', 'marietta', 'decatur', 'sandy springs', 'roswell', 'ga'],
  },
  {
    pattern: /\b(phoenix)\b/i,
    areas: ['Scottsdale, AZ', 'Mesa, AZ', 'Tempe, AZ', 'Chandler, AZ', 'Glendale, AZ'],
    aliases: ['phoenix', 'scottsdale', 'mesa', 'tempe', 'chandler', 'az'],
  },
  {
    pattern: /\b(austin)\b/i,
    areas: ['Round Rock, TX', 'Cedar Park, TX', 'Pflugerville, TX', 'Georgetown, TX', 'San Marcos, TX'],
    aliases: ['austin', 'round rock', 'cedar park', 'tx'],
  },
  {
    pattern: /\b(london)\b/i,
    areas: ['Westminster, London', 'Camden, London', 'Croydon, London', 'Greenwich, London', 'Hackney, London', 'Islington, London', 'Bromley, London'],
    aliases: ['london', 'westminster', 'camden', 'croydon', 'greenwich', 'hackney', 'islington', 'uk'],
  },
  {
    pattern: /\b(toronto)\b/i,
    areas: ['North York, ON', 'Scarborough, ON', 'Etobicoke, ON', 'Mississauga, ON', 'Markham, ON', 'Brampton, ON'],
    aliases: ['toronto', 'north york', 'scarborough', 'etobicoke', 'mississauga', 'markham', 'brampton', 'on'],
  },
  {
    pattern: /\b(sydney)\b/i,
    areas: ['Parramatta, NSW', 'Bondi, NSW', 'North Sydney, NSW', 'Chatswood, NSW', 'Liverpool, NSW', 'Penrith, NSW'],
    aliases: ['sydney', 'parramatta', 'bondi', 'north sydney', 'chatswood', 'penrith', 'nsw'],
  },
];

export function tokenizeStrictTerms(input: string): string[] {
  return String(input || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !LOCATION_STOP.has(t));
}

export function expandMailHunterNicheVariants(niche: string): string[] {
  const cleanNiche = String(niche || '').trim();
  if (!cleanNiche) return [];
  const lower = cleanNiche.toLowerCase();
  const variants = new Set<string>([cleanNiche]);

  const tokens = tokenizeStrictTerms(cleanNiche);
  for (const tok of tokens) {
    const syns = NICHE_SYNONYMS[tok];
    if (syns) {
      for (const s of syns.slice(0, 4)) {
        if (s !== lower) variants.add(s);
      }
    }
  }

  for (const mod of ['emergency', 'commercial', 'residential', 'mobile', '24 hour', 'local', 'licensed', 'best']) {
    if (!lower.includes(mod)) {
      variants.add(`${mod} ${cleanNiche}`);
    }
  }
  return Array.from(variants);
}

export function expandMailHunterLocationVariants(cityLocation: string): {
  primaryGeo: string;
  subGeos: string[];
  aliases: string[];
  stateAbbr: string;
} {
  const cleanLoc = String(cityLocation || '').trim();
  const parts = cleanLoc
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p && !/^(united states|usa|us|uk|united kingdom|canada|australia|india|nz|new zealand|ireland|singapore)$/i.test(p));

  const primaryCity = parts[0] || '';
  const stateOrRegion = parts[1] || '';
  const stateAbbr = STATE_NAME_TO_ABBR[primaryCity.toLowerCase()] || STATE_NAME_TO_ABBR[stateOrRegion.toLowerCase()] || '';
  const primaryGeo =
    stateOrRegion
      ? `${primaryCity}, ${stateOrRegion}`
      : stateAbbr && primaryCity
        ? `${primaryCity}, ${stateAbbr.toUpperCase()}`
        : primaryCity || 'United States';

  const subGeos = new Set<string>();
  const aliases = new Set<string>();

  for (const m of METRO_SUB_AREAS) {
    if (m.pattern.test(cleanLoc)) {
      for (const a of m.areas) subGeos.add(a);
      for (const al of m.aliases) aliases.add(al);
    }
  }

  if (primaryCity) {
    const suffix = stateOrRegion || (stateAbbr ? stateAbbr.toUpperCase() : '');
    const withSuffix = (cityLabel: string) => (suffix ? `${cityLabel}, ${suffix}` : cityLabel);
    for (const dir of ['Downtown', 'North', 'South', 'East', 'West']) {
      subGeos.add(withSuffix(`${dir} ${primaryCity}`));
      aliases.add(dir.toLowerCase());
    }
  }

  return {
    primaryGeo,
    subGeos: Array.from(subGeos),
    aliases: Array.from(aliases),
    stateAbbr,
  };
}

export function buildMailHunterQueries(
  niche: string,
  cityLocation: string,
  domains: string[],
  platform: string
): string[] {
  const cleanNiche = niche.trim();
  const parts = cityLocation
    .split(',')
    .map((s) => s.trim())
    .filter((p) => p && !/^(united states|usa|us|uk|united kingdom|canada|australia|india)$/i.test(p));
  const cityOnlyQuote = parts[0] ? `"${parts[0]}"` : '';
  const stateToken = parts[1] ? `"${parts[1]}"` : '';
  const cleanPlatform = platform && platform !== 'all' ? platform.trim().toLowerCase() : '';

  const allDomains = domains.length ? domains : ['gmail.com'];
  const locExp = expandMailHunterLocationVariants(cityLocation);
  const nicheExp = expandMailHunterNicheVariants(cleanNiche);
  const stAbbr = locExp.stateAbbr ? `"${locExp.stateAbbr.toUpperCase()}"` : stateToken;
  const highYieldLoc = cityOnlyQuote || stAbbr;

  const orAtGroups: string[] = [];
  const orBareGroups: string[] = [];
  for (let i = 0; i < allDomains.length; i += 5) {
    const chunk = allDomains.slice(i, i + 5);
    orAtGroups.push(chunk.length > 1 ? `(${chunk.map((d) => `"@${d}"`).join(' OR ')})` : `"@${chunk[0]}"`);
    orBareGroups.push(chunk.length > 1 ? `(${chunk.map((d) => `"${d}"`).join(' OR ')})` : `"${chunk[0]}"`);
  }
  const topAt = orAtGroups[0] || `"@${allDomains[0]}"`;
  const topBare = orBareGroups[0] || `"${allDomains[0]}"`;
  const altDomExpr =
    allDomains.length > 1
      ? `("@${allDomains[0]}" OR "@${allDomains[1]}")`
      : `"@${allDomains[0]}"`;

  const queries: string[] = [];

  // 1. Highest-yield direct search formats first (no restrictive literal "USA" killing 80% of local pages!)
  if (cleanPlatform) {
    queries.push(`site:${cleanPlatform} "${cleanNiche}" ${highYieldLoc} ${topAt}`.replace(/\s+/g, ' ').trim());
    queries.push(`"${cleanNiche}" ${highYieldLoc} "${cleanPlatform}" ${topBare}`.replace(/\s+/g, ' ').trim());
    queries.push(`site:${cleanPlatform} "${cleanNiche}" ${highYieldLoc} ${topBare}`.replace(/\s+/g, ' ').trim());
    queries.push(`site:${cleanPlatform} "${cleanNiche}" ${cityOnlyQuote} ${stAbbr} "@${allDomains[0]}"`.replace(/\s+/g, ' ').trim());
  } else {
    queries.push(`"${cleanNiche}" ${highYieldLoc} ${topAt}`.replace(/\s+/g, ' ').trim());
    queries.push(`"${cleanNiche}" ${highYieldLoc} ${topBare}`.replace(/\s+/g, ' ').trim());
    queries.push(`"${cleanNiche}" ${cityOnlyQuote} ${stAbbr} "@${allDomains[0]}"`.replace(/\s+/g, ' ').trim());
    queries.push(`site:facebook.com "${cleanNiche}" ${highYieldLoc} ${topAt}`.replace(/\s+/g, ' ').trim());
  }

  // 2. Additional domain batches + contact signals
  for (let gi = 1; gi < orAtGroups.length; gi++) {
    if (cleanPlatform) {
      queries.push(`site:${cleanPlatform} "${cleanNiche}" ${highYieldLoc} ${orAtGroups[gi]}`.replace(/\s+/g, ' ').trim());
    } else {
      queries.push(`"${cleanNiche}" ${highYieldLoc} ${orAtGroups[gi]}`.replace(/\s+/g, ' ').trim());
    }
  }

  if (cleanPlatform) {
    queries.push(`site:${cleanPlatform} "${cleanNiche}" ${highYieldLoc} "email"`.replace(/\s+/g, ' ').trim());
    queries.push(`"${cleanNiche}" ${highYieldLoc} "${cleanPlatform}" "email" ${topAt}`.replace(/\s+/g, ' ').trim());
    queries.push(`site:${cleanPlatform} "${cleanNiche}" ${topAt}`.replace(/\s+/g, ' ').trim());
  } else {
    queries.push(`"${cleanNiche}" ${highYieldLoc} "email" ${topAt}`.replace(/\s+/g, ' ').trim());
    queries.push(`intext:"@${allDomains[0]}" "${cleanNiche}" ${highYieldLoc}`.replace(/\s+/g, ' ').trim());
    queries.push(`site:facebook.com "${cleanNiche}" ${highYieldLoc} ${topBare}`.replace(/\s+/g, ' ').trim());
    queries.push(`site:instagram.com "${cleanNiche}" ${highYieldLoc} ${topAt}`.replace(/\s+/g, ' ').trim());
    queries.push(`site:linktr.ee "${cleanNiche}" ${highYieldLoc}`.replace(/\s+/g, ' ').trim());
    queries.push(`site:linkedin.com "${cleanNiche}" ${highYieldLoc} ${topAt}`.replace(/\s+/g, ' ').trim());
    queries.push(`site:youtube.com "${cleanNiche}" ${highYieldLoc} ${topAt}`.replace(/\s+/g, ' ').trim());
  }

  // 3. Deeper sub-area / borough / nearby hub queries so Pages 21..100+ pull completely fresh local leads
  for (const subGeo of locExp.subGeos.slice(0, 8)) {
    const subCity = subGeo.split(',')[0].trim();
    if (!subCity) continue;
    if (cleanPlatform) {
      queries.push(`site:${cleanPlatform} "${cleanNiche}" "${subCity}" ${topAt}`.replace(/\s+/g, ' ').trim());
    } else {
      queries.push(`"${cleanNiche}" "${subCity}" ${topAt}`.replace(/\s+/g, ' ').trim());
    }
  }

  // 4. Niche synonym & service modifier queries
  for (const nVar of nicheExp.slice(1, 6)) {
    if (cleanPlatform) {
      queries.push(`site:${cleanPlatform} "${nVar}" ${highYieldLoc} ${altDomExpr}`.replace(/\s+/g, ' ').trim());
    } else {
      queries.push(`"${nVar}" ${highYieldLoc} ${topAt}`.replace(/\s+/g, ' ').trim());
    }
  }

  return Array.from(new Set(queries.filter(Boolean))).slice(0, 24);
}

export function buildMailHunterSearchPlan(params: {
  niche: string;
  cityLocation: string;
  domains: string[];
  platform: string;
  targetPages?: number;
}): { queries: string[]; plan: MailHunterSearchPlanItem[] } {
  const totalTarget = Math.max(20, Math.min(250, Number(params.targetPages) || 100));
  const queries = buildMailHunterQueries(params.niche, params.cityLocation, params.domains, params.platform);
  const plan: MailHunterSearchPlanItem[] = [];
  const seenKeys = new Set<string>();

  const pushUnique = (item: Omit<MailHunterSearchPlanItem, 'pageNumber'>, key: string) => {
    if (plan.length >= totalTarget || seenKeys.has(key)) return;
    seenKeys.add(key);
    plan.push({ ...item, pageNumber: plan.length + 1 });
  };

  // Interleave fresh Page-1..6 Google (70%) & Bing (30%) across all 24 diverse queries
  // so every 10-page batch across Pages 1..100+ scans high-yield SERP cards cleanly
  for (let serpDepth = 0; serpDepth < 10 && plan.length < totalTarget; serpDepth++) {
    for (let qi = 0; qi < queries.length && plan.length < totalTarget; qi++) {
      const q = queries[qi];
      const gStart = serpDepth * 10;
      pushUnique(
        {
          engine: 'google',
          query: q,
          serpPage: serpDepth + 1,
          url: `https://www.google.com/search?q=${encodeURIComponent(q)}&start=${gStart}&num=10&hl=en${serpDepth >= 2 ? '&filter=0' : ''}`,
        },
        `google|${q}|${gStart}`
      );

      if (qi % 2 === 0 && plan.length < totalTarget) {
        const bQuery = queries[(qi + serpDepth) % queries.length];
        const bFirst = Math.floor(serpDepth / 2) * 15 + 1;
        pushUnique(
          {
            engine: 'bing',
            query: bQuery,
            serpPage: Math.floor(serpDepth / 2) + 1,
            url: `https://www.bing.com/search?q=${encodeURIComponent(bQuery)}&first=${bFirst}&count=20&mkt=en-US&setlang=en`,
          },
          `bing|${bQuery}|${bFirst}`
        );
      }
    }
  }

  let extraDepth = 10;
  while (plan.length < totalTarget && queries.length > 0 && extraDepth < 35) {
    for (const q of queries) {
      if (plan.length >= totalTarget) break;
      pushUnique(
        {
          engine: 'google',
          query: q,
          serpPage: extraDepth + 1,
          url: `https://www.google.com/search?q=${encodeURIComponent(q)}&start=${extraDepth * 10}&num=10&hl=en&filter=0`,
        },
        `google|${q}|${extraDepth * 10}`
      );
    }
    extraDepth++;
  }

  return { queries, plan: plan.slice(0, totalTarget) };
}

export function matchesTargetPlatform(sourceUrl: string, platform: string): boolean {
  if (!platform || platform === 'all') return true;
  const u = String(sourceUrl || '').toLowerCase();
  if (!u) return false;
  if (platform === 'facebook.com') return u.includes('facebook.com') || u.includes('fb.com');
  if (platform === 'twitter.com') return u.includes('twitter.com') || u.includes('x.com');
  return u.includes(platform);
}

const NYC_ALIASES = ['new york', 'nyc', 'manhattan', 'brooklyn', 'queens', 'bronx', 'staten island', 'ny'];

export function matchesStrictDomainAndRelevance(
  email: string,
  allowedDomains: Set<string>,
  niche: string,
  cityLocation: string,
  contextText: string,
  sourceUrl = '',
  platform = 'all',
  options?: { relaxedSerpLocation?: boolean }
): boolean {
  const cleanEmail = normalizeSingleCleanedEmail(email);
  if (!cleanEmail) return false;

  const dom = (cleanEmail.split('@')[1] || '').toLowerCase();
  if (!allowedDomains.has(dom)) return false;

  const hay = `${contextText || ''} ${sourceUrl || ''} ${cleanEmail}`.toLowerCase();

  if (platform && platform !== 'all' && sourceUrl) {
    const platLower = platform.toLowerCase();
    if (!matchesTargetPlatform(sourceUrl, platLower) && !hay.includes(platLower)) {
      return false;
    }
  }

  const rawTokens = tokenizeStrictTerms(niche);
  const coreTokens = rawTokens.filter((t) => !GENERIC_NICHE_FILLER.has(t));
  const targetTokens = coreTokens.length > 0 ? coreTokens : rawTokens;

  const tokenMatches = (tok: string) => {
    const syns = NICHE_SYNONYMS[tok] || [tok];
    return syns.some((s) => {
      if (s.includes(' ')) return hay.includes(s);
      const escaped = s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`\\b${escaped}`, 'i').test(hay);
    });
  };

  const nicheOk =
    targetTokens.length === 0 ||
    hay.includes(niche.trim().toLowerCase()) ||
    (targetTokens.length <= 1
      ? targetTokens.every((t) => tokenMatches(t))
      : targetTokens.filter((t) => tokenMatches(t)).length >= Math.max(1, Math.ceil(targetTokens.length / 2)));

  const locParts = cityLocation
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p && !/^(united states|usa|us|uk|united kingdom|canada|australia|india)$/i.test(p));
  const primaryCity = locParts[0] || '';
  const cityTokens = tokenizeStrictTerms(primaryCity);

  let locOk = true;
  if (cityTokens.length > 0) {
    locOk = cityTokens.every((t) => {
      const escaped = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`\\b${escaped}\\b`, 'i').test(hay)) return true;
      const abbr = STATE_NAME_TO_ABBR[t];
      if (abbr && new RegExp(`\\b${abbr}\\b`, 'i').test(hay)) return true;
      const fullName = ABBR_TO_STATE_NAME[t];
      if (fullName && new RegExp(`\\b${fullName}\\b`, 'i').test(hay)) return true;
      return false;
    });
    if (!locOk && /\bnew york\b/i.test(cityLocation)) {
      locOk = NYC_ALIASES.some((alias) => new RegExp(`\\b${alias}\\b`, 'i').test(hay));
    }
    if (!locOk) {
      const metroAliases = expandMailHunterLocationVariants(cityLocation).aliases;
      if (metroAliases.some((alias) => new RegExp(`\\b${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(hay))) {
        locOk = true;
      }
    }
    if (!locOk && options?.relaxedSerpLocation) {
      locOk = true;
    }
  }

  return nicheOk && locOk;
}

export function hasAnyNicheOrPlatformSignal(text: string, niche: string, platform = 'all'): boolean {
  const hay = String(text || '').toLowerCase();
  if (platform && platform !== 'all' && hay.includes(platform.toLowerCase())) {
    // Platform URL alone in SERP hit can still be unrelated if niche doesn't appear, so require niche OR synonym match below
  }
  const rawTokens = tokenizeStrictTerms(niche);
  const coreTokens = rawTokens.filter((t) => !GENERIC_NICHE_FILLER.has(t));
  const targetTokens = coreTokens.length > 0 ? coreTokens : rawTokens;
  if (!targetTokens.length) return true;
  if (hay.includes(niche.trim().toLowerCase())) return true;
  return targetTokens.some((tok) => {
    const syns = NICHE_SYNONYMS[tok] || [tok];
    return syns.some((s) => hay.includes(s));
  });
}

export function scoreMailHunterCandidateUrl(rawUrl: string, sourceTag = '', platform = 'all'): number {
  const u = String(rawUrl || '').toLowerCase();
  let score = 35;
  if (/serp|google|bing|grounding/i.test(sourceTag)) score = 100;
  else if (/hotfrog/i.test(sourceTag)) score = 95;
  if (/\.(wixsite|weebly|wordpress|blogspot|godaddysites|square\.site)|sites\.google\.com|linktr\.ee|beacons\.ai|localsearch\.com/i.test(u)) {
    score = Math.max(score, 92);
  }
  if (/facebook\.com|fb\.com|instagram\.com|linkedin\.com|youtube\.com|twitter\.com|x\.com/i.test(u)) {
    score = platform && platform !== 'all' && matchesTargetPlatform(u, platform) ? 105 : Math.max(score, 84);
  }
  if (/\/(?:mip|bp|company)\//i.test(u)) {
    score = Math.max(score, 62);
  }
  return score;
}

export function resolveHotfrogSearchUrls(niche: string, cityLocation: string): string[] {
  const cleanLoc = cityLocation.trim();
  const slugify = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, ' ')
      .trim()
      .replace(/\s+/g, '-');

  let origin = 'https://www.hotfrog.com';
  if (/\b(uk|united kingdom|england|london|manchester|birmingham)\b/i.test(cleanLoc)) {
    origin = 'https://www.hotfrog.co.uk';
  } else if (/\b(australia|sydney|melbourne|brisbane|perth)\b/i.test(cleanLoc)) {
    origin = 'https://www.hotfrog.com.au';
  } else if (/\b(canada|toronto|vancouver|montreal|calgary|ottawa)\b/i.test(cleanLoc)) {
    origin = 'https://www.hotfrog.ca';
  } else if (/\b(india|mumbai|delhi|bangalore|bengaluru|hyderabad|chennai)\b/i.test(cleanLoc)) {
    origin = 'https://www.hotfrog.in';
  } else if (/\b(new zealand|auckland|wellington)\b/i.test(cleanLoc)) {
    origin = 'https://www.hotfrog.co.nz';
  } else if (/\b(ireland|dublin|cork)\b/i.test(cleanLoc)) {
    origin = 'https://www.hotfrog.ie';
  } else if (/\b(singapore)\b/i.test(cleanLoc)) {
    origin = 'https://www.hotfrog.sg';
  } else if (/\b(south africa|johannesburg|cape town)\b/i.test(cleanLoc)) {
    origin = 'https://www.hotfrog.co.za';
  }

  const parts = cleanLoc
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p && !/^(united states|usa|us|uk|united kingdom|canada|australia|india|new zealand|ireland|singapore|south africa)$/i.test(p));

  const citySlug = slugify(parts[0] || 'us');
  const nicheSlug = slugify(niche);
  if (!nicheSlug) return [];

  const urls: string[] = [];
  const locExp = expandMailHunterLocationVariants(cleanLoc);
  const nicheExp = expandMailHunterNicheVariants(niche);

  // Interleave high-yield Pages 1..3 of main city + metro sub-areas + state BEFORE deep pages so every batch hits fresh emails!
  urls.push(`${origin}/search/${citySlug}/${nicheSlug}`);
  if (parts[1]) {
    const combo = slugify(`${parts[0]} ${parts[1]}`);
    urls.push(`${origin}/search/${combo}/${nicheSlug}`);
  }
  if (locExp.stateAbbr) {
    urls.push(`${origin}/search/${locExp.stateAbbr}/${nicheSlug}`);
  }

  for (const sub of locExp.subGeos.slice(0, 10)) {
    const subCity = slugify(sub.split(',')[0] || '');
    if (subCity) urls.push(`${origin}/search/${subCity}/${nicheSlug}`);
  }

  for (let pg = 2; pg <= 10; pg++) {
    urls.push(`${origin}/search/${citySlug}/${nicheSlug}/${pg}`);
    for (const sub of locExp.subGeos.slice(0, 6)) {
      const subCity = slugify(sub.split(',')[0] || '');
      if (subCity && pg <= 4) {
        urls.push(`${origin}/search/${subCity}/${nicheSlug}/${pg}`);
      }
    }
    if (locExp.stateAbbr && pg <= 5) {
      urls.push(`${origin}/search/${locExp.stateAbbr}/${nicheSlug}/${pg}`);
    }
  }

  for (const nVar of nicheExp.slice(1, 8)) {
    const modSlug = slugify(nVar);
    if (!modSlug) continue;
    urls.push(`${origin}/search/${citySlug}/${modSlug}`);
    urls.push(`${origin}/search/${citySlug}/${modSlug}/2`);
    for (const sub of locExp.subGeos.slice(0, 4)) {
      const subCity = slugify(sub.split(',')[0] || '');
      if (subCity) urls.push(`${origin}/search/${subCity}/${modSlug}`);
    }
  }

  return Array.from(new Set(urls)).slice(0, 65);
}

const DIRECTORY_BOILERPLATE_SOCIAL_RE = /hotfrog|yellowpages|dexknows|superpages|thryv|yp\.com|sharer|share\.php|intent\/tweet|wix\.com\/wix|squarespace\.com|wordpress\.com\/|godaddy\.com/i;

export interface HotfrogCardHit {
  businessName: string;
  address: string;
  description: string;
  emails: string[];
  website: string;
  detailUrl: string;
  socialLinks: string[];
}

export function parseHotfrogListingCards(html: string, origin: string): HotfrogCardHit[] {
  const cards: HotfrogCardHit[] = [];
  const chunks = String(html || '').split(/<h3[^>]*class="[^"]*entity-title[^"]*"[^>]*>/i).slice(1);
  for (const chunk of chunks) {
    const endIdx = chunk.search(/<div\s+class="surface\s+entity/i);
    const body = endIdx > -1 ? chunk.slice(0, endIdx) : chunk.slice(0, 9000);
    const linkMatch = body.match(/<a[^>]+href=["'](\/company\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
    const businessName = linkMatch ? stripAllTags(linkMatch[2]) : '';
    const detailUrl = linkMatch ? new URL(linkMatch[1], origin).toString() : origin;

    const addrMatch = body.match(/class="[^"]*entity-address[^"]*"[^>]*>([\s\S]*?)<\/p>/i);
    const address = addrMatch ? stripAllTags(addrMatch[1]) : '';

    const catMatch = body.match(/<div\s+class="entity-categories"[^>]*>([\s\S]*?)<\/div>/i);
    const descMatch = body.match(/<div\s+class="entity-desc"[^>]*>([\s\S]*?)<\/div>/i);
    const tagsMatch = body.match(/<section\s+class="entity-tags[\s\S]*?<\/section>/i);
    const description = `${catMatch ? stripAllTags(catMatch[1]) : ''} ${descMatch ? stripAllTags(descMatch[1]) : ''} ${tagsMatch ? stripAllTags(tagsMatch[0]) : ''}`.trim();

    const mailtos = [...body.matchAll(/href=["']mailto:([^"'\s<>?]+)["']/gi)]
      .map((m) => normalizeSingleCleanedEmail(decodeHtmlText(m[1])))
      .filter(Boolean);
    const cfEmails = [...body.matchAll(/data-cfemail=["']([a-f0-9]+)["']/gi)]
      .map((m) => normalizeSingleCleanedEmail(decodeCloudflareEmailHex(m[1])))
      .filter(Boolean);
    const emails = Array.from(new Set([...mailtos, ...cfEmails, ...extractCleanedEmails(stripAllTags(body))]));

    const webMatch =
      body.match(/data-entity-metric=["']website["'][^>]*href=["'](https?:\/\/[^"']+)["']/i) ||
      body.match(/href=["'](https?:\/\/[^"']+)["'][^>]*data-entity-metric=["']website["']/i);
    const website = webMatch ? decodeHtmlText(webMatch[1]) : '';

    const socialSet = new Set<string>();
    for (const sm of body.matchAll(/href=["'](https?:\/\/(?:www\.|m\.|mbasic\.)?(?:facebook\.com|fb\.com|instagram\.com|linkedin\.com|twitter\.com|x\.com|youtube\.com)\/[^"'\s<>]+)["']/gi)) {
      const su = decodeHtmlText(sm[1]);
      if (!DIRECTORY_BOILERPLATE_SOCIAL_RE.test(su)) {
        socialSet.add(su);
      }
    }

    if (businessName || emails.length || website || socialSet.size) {
      cards.push({ businessName, address, description, emails, website, detailUrl, socialLinks: Array.from(socialSet) });
    }
  }
  return cards;
}

const SKIP_EXTERNAL_HOST_RE =
  /superpages|yp\.com|ypcdn|yext\.com|citygridmedia|intelius|dexknows|google\.|gstatic|googleapis|googletagmanager|apple\.com|bing\.com|microsoft|cloudflare|doubleclick|thryv|yellowpages|w3\.org|schema\.org|hotfrog|homeyou\.com|key\.me\/kiosks|facebook\.com\/sharer|twitter\.com\/intent|linkedin\.com\/share/i;
const SKIP_ASSET_EXT_RE = /\.(?:css|js|png|jpg|jpeg|gif|webp|svg|ico|woff2?|ttf|eot|pdf|xml|json)(?:\?|$)/i;

function extractPrioritizedOrganicExternalSites(
  html: string,
  originBase: string,
  detailPathPattern: RegExp
): { websites: string[]; detailPages: string[] } {
  const websites = new Set<string>();
  const detailPages = new Set<string>();
  const src = String(html || '');

  const orgMarker = src.search(/class=["'][^"']*search-results\s+organic/i);
  const sections = orgMarker > -1 ? [src.slice(orgMarker), src.slice(0, orgMarker)] : [src];

  for (const part of sections) {
    for (const m of part.matchAll(/href=["'](https?:\/\/[^"'\s<>]+)["']/gi)) {
      const u = decodeHtmlText(m[1]);
      if (SKIP_ASSET_EXT_RE.test(u)) continue;
      if (!SKIP_EXTERNAL_HOST_RE.test(u) && !/facebook\.com|twitter\.com|x\.com|instagram\.com|youtube\.com|linkedin\.com/i.test(u)) {
        websites.add(u);
      }
    }
    for (const m of part.matchAll(/href=["'](\/[^"'\s<>]+)["']/gi)) {
      const path = decodeHtmlText(m[1]).split('#')[0];
      if (path && detailPathPattern.test(path)) {
        detailPages.add(`${originBase}${path}`);
      }
    }
  }

  return {
    websites: Array.from(websites),
    detailPages: Array.from(detailPages),
  };
}

export function resolveSuperpagesSearchUrls(niche: string, cityLocation: string): string[] {
  const cleanNiche = niche.trim();
  if (!cleanNiche) return [];
  const locExp = expandMailHunterLocationVariants(cityLocation);
  const nicheExp = expandMailHunterNicheVariants(cleanNiche);
  const urls: string[] = [];

  for (let pg = 1; pg <= 10; pg++) {
    urls.push(
      `https://www.superpages.com/search?search_terms=${encodeURIComponent(cleanNiche)}&geo_location_terms=${encodeURIComponent(locExp.primaryGeo)}${pg > 1 ? `&page=${pg}` : ''}`
    );
  }
  for (const subGeo of locExp.subGeos.slice(0, 8)) {
    for (const pg of [1, 2]) {
      urls.push(
        `https://www.superpages.com/search?search_terms=${encodeURIComponent(cleanNiche)}&geo_location_terms=${encodeURIComponent(subGeo)}${pg > 1 ? `&page=${pg}` : ''}`
      );
    }
  }
  for (const nVar of nicheExp.slice(1, 6)) {
    urls.push(
      `https://www.superpages.com/search?search_terms=${encodeURIComponent(nVar)}&geo_location_terms=${encodeURIComponent(locExp.primaryGeo)}`
    );
  }
  return Array.from(new Set(urls)).slice(0, 40);
}

export function parseSuperpagesExternalSites(html: string): string[] {
  return extractPrioritizedOrganicExternalSites(html, 'https://www.superpages.com', /\/bp\//i).websites;
}

export function parseSuperpagesDetailsAndSites(html: string): { websites: string[]; detailPages: string[] } {
  return extractPrioritizedOrganicExternalSites(html, 'https://www.superpages.com', /\/bp\//i);
}

export function resolveDexKnowsSearchUrls(niche: string, cityLocation: string): string[] {
  const cleanNiche = niche.trim();
  if (!cleanNiche) return [];
  const locExp = expandMailHunterLocationVariants(cityLocation);
  const nicheExp = expandMailHunterNicheVariants(cleanNiche);
  const urls: string[] = [];

  for (let pg = 1; pg <= 10; pg++) {
    urls.push(
      `https://www.dexknows.com/search?search_terms=${encodeURIComponent(cleanNiche)}&geo_location_terms=${encodeURIComponent(locExp.primaryGeo)}${pg > 1 ? `&page=${pg}` : ''}`
    );
  }
  for (const subGeo of locExp.subGeos.slice(0, 8)) {
    for (const pg of [1, 2]) {
      urls.push(
        `https://www.dexknows.com/search?search_terms=${encodeURIComponent(cleanNiche)}&geo_location_terms=${encodeURIComponent(subGeo)}${pg > 1 ? `&page=${pg}` : ''}`
      );
    }
  }
  for (const nVar of nicheExp.slice(1, 6)) {
    urls.push(
      `https://www.dexknows.com/search?search_terms=${encodeURIComponent(nVar)}&geo_location_terms=${encodeURIComponent(locExp.primaryGeo)}`
    );
  }
  return Array.from(new Set(urls)).slice(0, 40);
}

export function parseDexKnowsExternalSites(html: string): { websites: string[]; detailPages: string[] } {
  return extractPrioritizedOrganicExternalSites(html, 'https://www.dexknows.com', /\/bp\//i);
}

export function resolveYellowPagesSearchUrls(niche: string, cityLocation: string): string[] {
  const cleanNiche = niche.trim();
  if (!cleanNiche) return [];
  const locExp = expandMailHunterLocationVariants(cityLocation);
  const nicheExp = expandMailHunterNicheVariants(cleanNiche);
  const urls: string[] = [];

  for (let pg = 1; pg <= 12; pg++) {
    urls.push(
      `https://www.yellowpages.com/search?search_terms=${encodeURIComponent(cleanNiche)}&geo_location_terms=${encodeURIComponent(locExp.primaryGeo)}${pg > 1 ? `&page=${pg}` : ''}`
    );
  }
  for (const subGeo of locExp.subGeos.slice(0, 8)) {
    for (const pg of [1, 2]) {
      urls.push(
        `https://www.yellowpages.com/search?search_terms=${encodeURIComponent(cleanNiche)}&geo_location_terms=${encodeURIComponent(subGeo)}${pg > 1 ? `&page=${pg}` : ''}`
      );
    }
  }
  for (const nVar of nicheExp.slice(1, 9)) {
    urls.push(
      `https://www.yellowpages.com/search?search_terms=${encodeURIComponent(nVar)}&geo_location_terms=${encodeURIComponent(locExp.primaryGeo)}`
    );
  }
  return Array.from(new Set(urls)).slice(0, 45);
}

export function parseYellowPagesExternalSites(html: string): { websites: string[]; detailPages: string[] } {
  return extractPrioritizedOrganicExternalSites(html, 'https://www.yellowpages.com', /\/mip\//i);
}

export function resolveOsmBatchQueries(niche: string, cityLocation: string, batchIndex: number): string[] {
  const cleanNiche = niche.trim();
  if (!cleanNiche) return [];
  const locExp = expandMailHunterLocationVariants(cityLocation);
  const nicheExp = expandMailHunterNicheVariants(cleanNiche);
  const cityMain = locExp.primaryGeo.split(',')[0] || cityLocation.trim();
  const pool: string[] = [
    `${cleanNiche} ${cityLocation}`.trim(),
    ...locExp.subGeos.map((sg) => `${cleanNiche} ${sg.split(',')[0]}`.trim()),
    ...nicheExp.slice(1).map((nv) => `${nv} ${cityMain}`.trim()),
  ];
  const uniquePool = Array.from(new Set(pool.filter(Boolean)));
  if (!uniquePool.length) return [];
  return [uniquePool[batchIndex % uniquePool.length]];
}

export interface WebsiteContactSignals {
  title: string;
  plainSummary: string;
  emails: string[];
  socialLinks: string[];
  contactLinks: string[];
}

export function extractWebsiteContactSignals(html: string, pageUrl: string): WebsiteContactSignals {
  const src = String(html || '');
  const titleMatch = src.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? stripAllTags(titleMatch[1]).slice(0, 140) : '';

  const mailtos = [...src.matchAll(/href=["']mailto:([^"'\s<>?]+)["']/gi)]
    .map((m) => normalizeSingleCleanedEmail(decodeHtmlText(m[1])))
    .filter(Boolean);

  const cfEmails = [...src.matchAll(/data-cfemail=["']([a-f0-9]+)["']/gi)]
    .map((m) => normalizeSingleCleanedEmail(decodeCloudflareEmailHex(m[1])))
    .filter(Boolean);

  // Extract JSON-LD emails BEFORE stripping <script> tags
  const jsonLdEmails: string[] = [];
  for (const m of src.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    for (const em of extractCleanedEmails(m[1] || '')) {
      jsonLdEmails.push(em);
    }
  }

  const plain = stripAllTags(
    src
      .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
      .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ')
  );
  const textEmails = extractCleanedEmails(plain);
  const emails = Array.from(new Set([...mailtos, ...cfEmails, ...jsonLdEmails, ...textEmails]));

  const socialLinks = new Set<string>();
  const contactLinks = new Set<string>();
  let baseOrigin = '';
  try {
    baseOrigin = new URL(pageUrl).origin;
  } catch {
    baseOrigin = '';
  }

  const SOCIAL_NOISE_RE = /sharer|share\.php|intent\/tweet|plugins\/|\/tr\?|developers\.facebook|policies|l\.facebook\.com|2008\/fbml|fbcdn|widgets\.pinterest|hotfrog|yellowpages|dexknows|superpages|thryv|yp\.com|wix\.com\/wix|squarespace\.com|wordpress\.com\/|godaddy\.com/i;

  for (const m of src.matchAll(/href=["']([^"'\s<>]+)["']/gi)) {
    const rawHref = decodeHtmlText(m[1]);
    if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('javascript:') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:')) {
      continue;
    }
    try {
      const resolved = new URL(rawHref, pageUrl).toString();
      if (SKIP_ASSET_EXT_RE.test(resolved)) continue;
      if (/facebook\.com|fb\.com|instagram\.com|linkedin\.com|twitter\.com|x\.com|youtube\.com/i.test(resolved)) {
        if (!DIRECTORY_BOILERPLATE_SOCIAL_RE.test(resolved) && !SOCIAL_NOISE_RE.test(resolved)) {
          socialLinks.add(resolved);
        }
      } else if (baseOrigin && resolved.startsWith(baseOrigin)) {
        if (/\/(?:contact|contact-us|contactus|about|about-us|reach-us|get-in-touch|support|quote|estimate|request-quote|team|staff|locations|privacy|terms|info)(?:[/?#]|$)/i.test(resolved)) {
          contactLinks.add(resolved.split('#')[0]);
        }
      }
    } catch {
      // ignore malformed href
    }
  }

  for (const sm of src.matchAll(/https?:\/\/(?:www\.|m\.)?(?:facebook\.com|fb\.com|instagram\.com|linkedin\.com|twitter\.com|x\.com|youtube\.com)\/[a-zA-Z0-9._~:/?#[\]@!$&'()*+,;=%-]+/gi)) {
    const cleanSoc = decodeHtmlText(sm[0]).replace(/["'\\<>),;]+$/, '');
    if (!SKIP_ASSET_EXT_RE.test(cleanSoc) && !SOCIAL_NOISE_RE.test(cleanSoc) && cleanSoc.length > 22) {
      socialLinks.add(cleanSoc);
    }
  }

  return {
    title,
    plainSummary: plain.slice(0, 2600),
    emails,
    socialLinks: Array.from(socialLinks).slice(0, 12),
    contactLinks: Array.from(contactLinks).slice(0, 4),
  };
}



