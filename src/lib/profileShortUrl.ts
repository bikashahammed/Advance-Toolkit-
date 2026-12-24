/**
 * Bikash Ultimate Research Toolkit - Profile Name & Short URL Extractor (TypeScript Module)
 * Supports Facebook, LinkedIn, X (Twitter), Instagram, and Website URLs in bulk.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

export type ProfilePlatform = 'Facebook' | 'LinkedIn' | 'X (Twitter)' | 'Instagram' | 'Website';

export interface ProfileShortUrlItem {
  id: string;
  platform: ProfilePlatform;
  type: string;
  name: string;
  nameSource: 'url' | 'live' | 'duplicate';
  handle: string;
  shortUrl: string;
  displayShortUrl: string;
  originalUrl: string;
  rawInput: string;
  status: string;
  dedupeKey: string;
  needsLiveName: boolean;
  lastPostDate: string;
  fetchedAt: string;
  isDuplicatePlaceholder?: boolean;
}

export const SUPPORTED_PROFILE_PLATFORMS: ProfilePlatform[] = [
  'Facebook',
  'LinkedIn',
  'X (Twitter)',
  'Instagram',
  'Website',
];

const TRACKING_PARAMS = new Set([
  'fbclid',
  'gclid',
  'dclid',
  'msclkid',
  'igshid',
  'igsh',
  'mibextid',
  'ref',
  'ref_src',
  'ref_url',
  'refid',
  'paipv',
  'eav',
  'rdid',
  'share_url',
  'comment_id',
  'trk',
  'trkinfo',
  'originalsubdomain',
  'miniprofileurn',
  'lipi',
  'licu',
  'mc_cid',
  'mc_eid',
  's',
  't',
  'hl',
  'lang',
  'locale',
  '__tn__',
  'fref',
  'hc_ref',
  'pnref',
]);

const X_RESERVED_PATHS = new Set([
  'home',
  'explore',
  'search',
  'notifications',
  'messages',
  'settings',
  'i',
  'intent',
  'compose',
  'hashtag',
  'tos',
  'privacy',
  'login',
  'signup',
  'share',
]);

const IG_RESERVED_PATHS = new Set([
  'p',
  'reel',
  'reels',
  'stories',
  'explore',
  'accounts',
  'direct',
  'tv',
  'channel',
  'about',
  'legal',
  'directory',
  'tags',
  'locations',
  'share',
]);

const FB_RESERVED_PATHS = new Set([
  'home.php',
  'watch',
  'marketplace',
  'gaming',
  'events',
  'notifications',
  'messages',
  'settings',
  'login',
  'login.php',
  'recover',
  'help',
  'policies',
  'privacy',
  'dialog',
  'sharer',
  'sharer.php',
  'share.php',
  'share',
  'reel',
  'video.php',
  'photo',
  'photo.php',
  'story.php',
  'permalink.php',
  'l.php',
]);

const MULTI_PART_TLDS = new Set([
  'co.uk',
  'org.uk',
  'ac.uk',
  'gov.uk',
  'com.bd',
  'org.bd',
  'net.bd',
  'edu.bd',
  'gov.bd',
  'com.au',
  'net.au',
  'org.au',
  'co.in',
  'org.in',
  'net.in',
  'com.pk',
  'co.nz',
  'co.jp',
  'co.za',
  'com.br',
  'com.sg',
  'com.my',
  'co.id',
  'com.tr',
  'com.mx',
  'com.ar',
]);

function safeDecode(raw: string): string {
  try {
    return decodeURIComponent(String(raw || '').replace(/\+/g, ' '));
  } catch {
    return String(raw || '');
  }
}

function toTitleCaseWord(word: string): string {
  if (!word) return '';
  if (/^[A-Z0-9]{2,4}$/.test(word) && !/^[A-Z][a-z]+/.test(word)) return word;
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

export function humanizeSlug(
  slug: string,
  opts: { stripLinkedInId?: boolean; stripTrailingDigits?: boolean } = {}
): string {
  let clean = safeDecode(slug).trim();
  if (!clean) return '';
  clean = clean.replace(/^@+/, '').replace(/\/+$/, '');

  if (opts.stripLinkedInId) {
    const parts = clean.split(/[-_]+/).filter(Boolean);
    if (parts.length >= 2) {
      const last = parts[parts.length - 1];
      const looksLikeLinkedInHash =
        (/^[0-9a-f]{5,}$/i.test(last) && /\d/.test(last)) ||
        /^[0-9]{6,}$/.test(last) ||
        (/^[a-z0-9]{7,}$/i.test(last) &&
          /\d/.test(last) &&
          /[a-z]/i.test(last) &&
          (last.match(/\d/g) || []).length >= 3);
      if (looksLikeLinkedInHash) {
        parts.pop();
        clean = parts.join(' ');
      } else if (
        parts.length >= 3 &&
        /^[0-9a-z]{3}$/i.test(parts[parts.length - 1]) &&
        /^[0-9a-f]{4,}$/i.test(parts[parts.length - 2])
      ) {
        parts.pop();
        parts.pop();
        clean = parts.join(' ');
      }
    }
  }

  if (!/[\s._-]/.test(clean) && /[a-z][A-Z]/.test(clean)) {
    clean = clean.replace(/([a-z])([A-Z])/g, '$1 $2');
  }

  clean = clean.replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (opts.stripTrailingDigits) {
    clean = clean.replace(/\s+\d{4,}$/, '').trim();
  }
  if (!clean) return '';
  return clean.split(' ').filter(Boolean).map(toTitleCaseWord).join(' ');
}

export function formatDomainBrandName(hostname: string): string {
  const host = String(hostname || '')
    .toLowerCase()
    .replace(/^(www\.|m\.|mobile\.|amp\.|web\.)/, '')
    .replace(/:\d+$/, '');
  if (!host) return 'Website';
  const labels = host.split('.').filter(Boolean);
  if (labels.length === 1) return humanizeSlug(labels[0]);
  const lastTwo = labels.slice(-2).join('.');
  const brandLabel =
    MULTI_PART_TLDS.has(lastTwo) && labels.length >= 3
      ? labels[labels.length - 3]
      : labels[labels.length - 2];
  return humanizeSlug(brandLabel) || host;
}

function stripTrackingParams(urlObj: URL): URL {
  const clean = new URL(urlObj.toString());
  const keys = Array.from(clean.searchParams.keys());
  for (const k of keys) {
    const kl = k.toLowerCase();
    if (kl.startsWith('utm_') || kl.startsWith('__cft__') || kl.startsWith('ga_') || TRACKING_PARAMS.has(kl)) {
      clean.searchParams.delete(k);
    }
  }
  clean.hash = '';
  return clean;
}

function unwrapRedirectIfSocial(urlObj: URL): URL {
  const host = urlObj.hostname.toLowerCase();
  if (host.endsWith('facebook.com') && urlObj.pathname === '/l.php') {
    const target = urlObj.searchParams.get('u');
    if (target && /^https?:\/\//i.test(target)) {
      try {
        return new URL(target);
      } catch {
        return urlObj;
      }
    }
  }
  return urlObj;
}

export function extractUrlsFromBulkInput(rawText: string): string[] {
  const text = String(rawText || '');
  if (!text.trim()) return [];
  const results: string[] = [];
  const lines = text.split(/[\r\n]+/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const explicitMatches = line.match(/https?:\/\/[^\s"'<>)\],;]+/gi);
    if (explicitMatches && explicitMatches.length > 0) {
      for (const m of explicitMatches) {
        const cleaned = m.replace(/[.,;!?)]+$/, '').trim();
        if (cleaned) results.push(cleaned);
      }
      continue;
    }

    const tokens = line.split(/[,;\t]+/).map((t) => t.trim()).filter(Boolean);
    for (const token of tokens) {
      const stripped = token.replace(/^["'<(\[]+|["'>)\]]+$/g, '').replace(/[.,;!?]+$/, '').trim();
      if (!stripped || /\s/.test(stripped)) continue;
      if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/[^\s]*)?$/i.test(stripped)) {
        results.push(`https://${stripped}`);
      }
    }
  }
  return results;
}

function makeItem(params: {
  index: number;
  platform: ProfilePlatform;
  type: string;
  name: string;
  handle: string;
  shortUrl: string;
  originalUrl: string;
  rawInput: string;
  dedupeKey: string;
  needsLiveName: boolean;
}): ProfileShortUrlItem {
  return {
    id: `ps_${params.index}_${Math.random().toString(36).slice(2, 7)}`,
    platform: params.platform,
    type: params.type,
    name: params.name || params.handle || params.shortUrl,
    nameSource: 'url',
    handle: params.handle || '',
    shortUrl: params.shortUrl,
    displayShortUrl: params.shortUrl.replace(/^https?:\/\//i, ''),
    originalUrl: params.originalUrl,
    rawInput: params.rawInput,
    status: 'Parsed',
    dedupeKey: params.dedupeKey,
    needsLiveName: params.needsLiveName,
    lastPostDate: '',
    fetchedAt: '',
  };
}

function classifySingleParsedUrl(rawInput: string, index: number): ProfileShortUrlItem | null {
  const trimmed = String(rawInput || '').trim();
  const normalizedInput = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let parsedUrl: URL;
  try {
    parsedUrl = unwrapRedirectIfSocial(new URL(normalizedInput));
  } catch {
    return null;
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') return null;

  const cleanedUrlObj = stripTrackingParams(parsedUrl);
  const originalClean = cleanedUrlObj.toString().replace(/\/$/, '');
  const rawHost = cleanedUrlObj.hostname.toLowerCase();
  const baseHost = rawHost.replace(/^(www\.|m\.|mbasic\.|mobile\.|web\.|l\.|lm\.|touch\.)/, '');
  const segments = cleanedUrlObj.pathname.split('/').map((s) => s.trim()).filter(Boolean);

  // 1. Facebook
  if (
    baseHost === 'facebook.com' ||
    baseHost === 'fb.com' ||
    baseHost === 'fb.me' ||
    /^[a-z]{2}-[a-z]{2}\.facebook\.com$/.test(rawHost)
  ) {
    const first = (segments[0] || '').toLowerCase();

    if (first === 'groups' && segments[1]) {
      const groupId = safeDecode(segments[1]);
      const isNumeric = /^\d+$/.test(groupId);
      return makeItem({
        index,
        platform: 'Facebook',
        type: 'Group',
        name: isNumeric ? `Facebook Group ${groupId}` : humanizeSlug(groupId),
        handle: groupId,
        shortUrl: `https://fb.com/groups/${encodeURIComponent(groupId)}`,
        originalUrl: originalClean,
        rawInput: trimmed,
        dedupeKey: `fb:group:${groupId.toLowerCase()}`,
        needsLiveName: isNumeric,
      });
    }

    if (first === 'profile.php') {
      const id = cleanedUrlObj.searchParams.get('id') || '';
      if (id) {
        return makeItem({
          index,
          platform: 'Facebook',
          type: 'Profile',
          name: `Facebook Profile ${id}`,
          handle: id,
          shortUrl: `https://fb.com/profile.php?id=${encodeURIComponent(id)}`,
          originalUrl: originalClean,
          rawInput: trimmed,
          dedupeKey: `fb:id:${id}`,
          needsLiveName: true,
        });
      }
    }

    if (first === 'people' && segments[1]) {
      const personName = humanizeSlug(segments[1]);
      const personId = segments[2] && /^\d+$/.test(segments[2]) ? segments[2] : '';
      const handle = personId || safeDecode(segments[1]);
      return makeItem({
        index,
        platform: 'Facebook',
        type: 'Profile',
        name: personName || `Facebook Profile ${handle}`,
        handle,
        shortUrl: personId
          ? `https://fb.com/${personId}`
          : `https://fb.com/people/${encodeURIComponent(segments[1])}`,
        originalUrl: originalClean,
        rawInput: trimmed,
        dedupeKey: personId ? `fb:id:${personId}` : `fb:people:${segments[1].toLowerCase()}`,
        needsLiveName: false,
      });
    }

    if (first === 'pages' && segments[1]) {
      const categoryOrName = segments[1].toLowerCase() === 'category' ? segments[2] : segments[1];
      const pageId = segments.find((s, i) => i >= 2 && /^\d{6,}$/.test(s)) || '';
      const pageName = humanizeSlug(categoryOrName || pageId || 'Facebook Page');
      const handle = pageId || safeDecode(categoryOrName || '');
      return makeItem({
        index,
        platform: 'Facebook',
        type: 'Page',
        name: pageName,
        handle,
        shortUrl: pageId ? `https://fb.com/${pageId}` : `https://fb.com/${encodeURIComponent(categoryOrName || '')}`,
        originalUrl: originalClean,
        rawInput: trimmed,
        dedupeKey: pageId ? `fb:id:${pageId}` : `fb:page:${String(categoryOrName || '').toLowerCase()}`,
        needsLiveName: !pageName || /^\d+$/.test(pageName),
      });
    }

    if (first === 'pg' && segments[1]) {
      const slug = safeDecode(segments[1]);
      return makeItem({
        index,
        platform: 'Facebook',
        type: 'Page',
        name: humanizeSlug(slug),
        handle: slug,
        shortUrl: `https://fb.com/${encodeURIComponent(slug)}`,
        originalUrl: originalClean,
        rawInput: trimmed,
        dedupeKey: `fb:slug:${slug.toLowerCase()}`,
        needsLiveName: true,
      });
    }

    if (first === 'share' && segments[1]) {
      const shareKind = segments[1].toLowerCase() === 'g' ? 'Group' : segments[1].toLowerCase() === 'p' ? 'Post' : 'Page / Profile';
      const code = segments[2] || segments[1];
      return makeItem({
        index,
        platform: 'Facebook',
        type: shareKind,
        name: `Facebook ${shareKind}`,
        handle: safeDecode(code),
        shortUrl: `https://fb.com/share/${segments.slice(1, 3).join('/')}`,
        originalUrl: originalClean,
        rawInput: trimmed,
        dedupeKey: `fb:share:${segments.slice(1, 3).join('/').toLowerCase()}`,
        needsLiveName: true,
      });
    }

    if (segments[0] && !FB_RESERVED_PATHS.has(first)) {
      const slug = safeDecode(segments[0]);
      const isPageHint = /^(about|photos|videos|posts|reviews|community|services|shop|events|mentions)$/i.test(
        segments[1] || ''
      );
      const isNumeric = /^\d+$/.test(slug);
      return makeItem({
        index,
        platform: 'Facebook',
        type: isPageHint ? 'Page' : 'Profile / Page',
        name: isNumeric ? `Facebook Page ${slug}` : humanizeSlug(slug),
        handle: slug,
        shortUrl: `https://fb.com/${encodeURIComponent(slug)}`,
        originalUrl: originalClean,
        rawInput: trimmed,
        dedupeKey: `fb:slug:${slug.toLowerCase()}`,
        needsLiveName: true,
      });
    }

    return makeItem({
      index,
      platform: 'Facebook',
      type: 'Website',
      name: 'Facebook',
      handle: 'facebook.com',
      shortUrl: 'https://fb.com',
      originalUrl: originalClean,
      rawInput: trimmed,
      dedupeKey: `fb:root:${originalClean.toLowerCase()}`,
      needsLiveName: false,
    });
  }

  // 2. LinkedIn
  if (baseHost === 'linkedin.com' || baseHost.endsWith('.linkedin.com') || baseHost === 'lnkd.in') {
    const first = (segments[0] || '').toLowerCase();

    if (first === 'in' && segments[1]) {
      const slug = safeDecode(segments[1]);
      return makeItem({
        index,
        platform: 'LinkedIn',
        type: 'Profile',
        name: humanizeSlug(slug, { stripLinkedInId: true }) || slug,
        handle: slug,
        shortUrl: `https://linkedin.com/in/${encodeURIComponent(slug)}`,
        originalUrl: originalClean,
        rawInput: trimmed,
        dedupeKey: `li:in:${slug.toLowerCase()}`,
        needsLiveName: false,
      });
    }

    if ((first === 'company' || first === 'showcase') && segments[1]) {
      const slug = safeDecode(segments[1]);
      return makeItem({
        index,
        platform: 'LinkedIn',
        type: first === 'showcase' ? 'Page' : 'Company',
        name: humanizeSlug(slug) || slug,
        handle: slug,
        shortUrl: `https://linkedin.com/${first}/${encodeURIComponent(slug)}`,
        originalUrl: originalClean,
        rawInput: trimmed,
        dedupeKey: `li:${first}:${slug.toLowerCase()}`,
        needsLiveName: true,
      });
    }

    if (first === 'groups' && segments[1]) {
      const groupId = safeDecode(segments[1]);
      const isNumeric = /^\d+$/.test(groupId);
      return makeItem({
        index,
        platform: 'LinkedIn',
        type: 'Group',
        name: isNumeric ? `LinkedIn Group ${groupId}` : humanizeSlug(groupId, { stripLinkedInId: true }),
        handle: groupId,
        shortUrl: `https://linkedin.com/groups/${encodeURIComponent(groupId)}`,
        originalUrl: originalClean,
        rawInput: trimmed,
        dedupeKey: `li:group:${groupId.toLowerCase()}`,
        needsLiveName: isNumeric,
      });
    }

    if (first === 'school' && segments[1]) {
      const slug = safeDecode(segments[1]);
      return makeItem({
        index,
        platform: 'LinkedIn',
        type: 'School',
        name: humanizeSlug(slug) || slug,
        handle: slug,
        shortUrl: `https://linkedin.com/school/${encodeURIComponent(slug)}`,
        originalUrl: originalClean,
        rawInput: trimmed,
        dedupeKey: `li:school:${slug.toLowerCase()}`,
        needsLiveName: true,
      });
    }

    return makeItem({
      index,
      platform: 'LinkedIn',
      type: segments[0] ? 'Page' : 'Website',
      name: segments[1] ? humanizeSlug(segments[1], { stripLinkedInId: true }) : 'LinkedIn',
      handle: segments.slice(0, 2).join('/') || 'linkedin.com',
      shortUrl: segments.length ? `https://linkedin.com/${segments.slice(0, 2).join('/')}` : 'https://linkedin.com',
      originalUrl: originalClean,
      rawInput: trimmed,
      dedupeKey: `li:other:${originalClean.toLowerCase()}`,
      needsLiveName: true,
    });
  }

  // 3. X (Twitter)
  if (baseHost === 'twitter.com' || baseHost === 'x.com') {
    const first = (segments[0] || '').toLowerCase();

    if (first === 'intent' && segments[1] === 'user') {
      const screenName = (cleanedUrlObj.searchParams.get('screen_name') || '').replace(/^@+/, '');
      if (screenName) {
        return makeItem({
          index,
          platform: 'X (Twitter)',
          type: 'Profile',
          name: humanizeSlug(screenName),
          handle: `@${screenName}`,
          shortUrl: `https://x.com/${screenName}`,
          originalUrl: originalClean,
          rawInput: trimmed,
          dedupeKey: `x:${screenName.toLowerCase()}`,
          needsLiveName: true,
        });
      }
    }

    if (segments[0] && !X_RESERVED_PATHS.has(first)) {
      const handle = safeDecode(segments[0]).replace(/^@+/, '');
      const isStatus = segments[1] === 'status' && segments[2];
      return makeItem({
        index,
        platform: 'X (Twitter)',
        type: isStatus ? 'Post' : 'Profile',
        name: isStatus ? `@${handle} Post` : humanizeSlug(handle),
        handle: `@${handle}`,
        shortUrl: isStatus ? `https://x.com/${handle}/status/${segments[2]}` : `https://x.com/${handle}`,
        originalUrl: originalClean,
        rawInput: trimmed,
        dedupeKey: isStatus ? `x:status:${segments[2]}` : `x:${handle.toLowerCase()}`,
        needsLiveName: !isStatus,
      });
    }

    return makeItem({
      index,
      platform: 'X (Twitter)',
      type: 'Website',
      name: 'X (Twitter)',
      handle: 'x.com',
      shortUrl: 'https://x.com',
      originalUrl: originalClean,
      rawInput: trimmed,
      dedupeKey: `x:root:${originalClean.toLowerCase()}`,
      needsLiveName: false,
    });
  }

  // 4. Instagram
  if (baseHost === 'instagram.com' || baseHost === 'instagr.am') {
    const first = (segments[0] || '').toLowerCase();

    if ((first === 'p' || first === 'reel' || first === 'reels' || first === 'tv') && segments[1]) {
      const kind = first === 'p' ? 'Post' : 'Reel';
      const code = safeDecode(segments[1]);
      return makeItem({
        index,
        platform: 'Instagram',
        type: kind,
        name: `Instagram ${kind} (${code})`,
        handle: code,
        shortUrl: `https://instagram.com/${first === 'reels' ? 'reel' : first}/${code}`,
        originalUrl: originalClean,
        rawInput: trimmed,
        dedupeKey: `ig:${kind.toLowerCase()}:${code}`,
        needsLiveName: true,
      });
    }

    if (segments[0] && !IG_RESERVED_PATHS.has(first)) {
      const handle = safeDecode(segments[0]).replace(/^@+/, '');
      return makeItem({
        index,
        platform: 'Instagram',
        type: 'Profile',
        name: humanizeSlug(handle),
        handle: `@${handle}`,
        shortUrl: `https://instagram.com/${handle}`,
        originalUrl: originalClean,
        rawInput: trimmed,
        dedupeKey: `ig:${handle.toLowerCase()}`,
        needsLiveName: true,
      });
    }

    return makeItem({
      index,
      platform: 'Instagram',
      type: 'Website',
      name: 'Instagram',
      handle: 'instagram.com',
      shortUrl: 'https://instagram.com',
      originalUrl: originalClean,
      rawInput: trimmed,
      dedupeKey: `ig:root:${originalClean.toLowerCase()}`,
      needsLiveName: false,
    });
  }

  // 5. General Website
  const cleanDomain = rawHost.replace(/^www\./, '');
  return makeItem({
    index,
    platform: 'Website',
    type: 'Website',
    name: formatDomainBrandName(cleanDomain),
    handle: cleanDomain,
    shortUrl: `https://${cleanDomain}`,
    originalUrl: originalClean,
    rawInput: trimmed,
    dedupeKey: `web:${cleanDomain}`,
    needsLiveName: true,
  });
}

export function parseBulkProfileUrls(
  rawText: string,
  options: { deduplicate?: boolean; keepDuplicatePlaceholders?: boolean } = {}
): {
  items: ProfileShortUrlItem[];
  totalInput: number;
  duplicatesRemoved: number;
  duplicatesByPlatform: Record<ProfilePlatform, number>;
} {
  const deduplicate = options.deduplicate !== false;
  const keepDuplicatePlaceholders = options.keepDuplicatePlaceholders !== false;
  const candidates = extractUrlsFromBulkInput(rawText);
  const items: ProfileShortUrlItem[] = [];
  const seen = new Set<string>();
  const duplicatesByPlatform: Record<ProfilePlatform, number> = {
    Facebook: 0,
    LinkedIn: 0,
    'X (Twitter)': 0,
    Instagram: 0,
    Website: 0,
  };
  let duplicatesRemoved = 0;

  for (let i = 0; i < candidates.length; i++) {
    const parsed = classifySingleParsedUrl(candidates[i], i + 1);
    if (!parsed) continue;
    if (deduplicate && seen.has(parsed.dedupeKey)) {
      duplicatesRemoved++;
      duplicatesByPlatform[parsed.platform] = (duplicatesByPlatform[parsed.platform] || 0) + 1;
      if (keepDuplicatePlaceholders) {
        items.push({
          id: `ps_dup_${i + 1}_${Math.random().toString(36).slice(2, 7)}`,
          platform: parsed.platform,
          type: '-',
          name: '-',
          nameSource: 'duplicate',
          handle: '-',
          shortUrl: '-',
          displayShortUrl: '-',
          originalUrl: '-',
          rawInput: parsed.rawInput,
          status: 'Duplicate Removed',
          dedupeKey: parsed.dedupeKey,
          needsLiveName: false,
          lastPostDate: '-',
          fetchedAt: '',
          isDuplicatePlaceholder: true,
        });
      }
      continue;
    }
    seen.add(parsed.dedupeKey);
    items.push(parsed);
  }

  return { items, totalInput: candidates.length, duplicatesRemoved, duplicatesByPlatform };
}

export function isProfileOrPageType(type: string): boolean {
  return /^(profile|page|profile\s*\/\s*page|page\s*\/\s*profile)$/i.test(String(type || '').trim());
}

export const PROFILE_EXCEL_HEADERS = [
  '#',
  'Platform',
  'Type',
  'Name',
  'Handle / ID',
  'Short URL',
  'Original URL',
  'Last Post Date',
  'Status',
];

export function buildProfileExcelRows(items: ProfileShortUrlItem[]): string[][] {
  return items.map((item, idx) => {
    if (item.isDuplicatePlaceholder) {
      return [String(idx + 1), '-', '-', '-', '-', '-', '-', '-', '-'];
    }
    return [
      String(idx + 1),
      item.platform,
      item.type,
      item.name,
      item.handle,
      item.shortUrl,
      item.originalUrl,
      isProfileOrPageType(item.type) ? (item.lastPostDate || '—') : '—',
      item.status,
    ];
  });
}

function csvCell(val: unknown): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function buildProfileCsv(items: ProfileShortUrlItem[], withBom = false): string {
  const rows = [PROFILE_EXCEL_HEADERS, ...buildProfileExcelRows(items)];
  const body = rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
  return withBom ? `\uFEFF${body}` : body;
}

export function buildProfileTsv(items: ProfileShortUrlItem[]): string {
  const sanitize = (v: unknown) => String(v ?? '').replace(/[\t\r\n]+/g, ' ').trim();
  const rows = [PROFILE_EXCEL_HEADERS, ...buildProfileExcelRows(items)];
  return rows.map((r) => r.map(sanitize).join('\t')).join('\n');
}

export function buildProfileTxt(items: ProfileShortUrlItem[]): string {
  return items
    .map((item, idx) =>
      item.isDuplicatePlaceholder
        ? `${idx + 1}. - | - | -`
        : `${idx + 1}. [${item.platform} · ${item.type}] ${item.name} | ${item.handle} | ${item.shortUrl}`
    )
    .join('\n');
}

export const SAMPLE_PROFILE_URLS = [
  'https://www.facebook.com/bikashahammed.official?fbclid=IwAR3demo123',
  'https://www.facebook.com/groups/digitalmarketingbd/?mibextid=abc',
  'https://www.facebook.com/profile.php?id=100012345678901',
  'https://www.linkedin.com/in/bikash-ahammed-b351b7443?trk=public_profile',
  'https://www.linkedin.com/company/openai/?originalSubdomain=bd',
  'https://www.linkedin.com/groups/9876543/',
  'https://twitter.com/openai?s=20&t=demo',
  'https://www.instagram.com/nasa/?igsh=demo123',
  'https://stripe.com/pricing?utm_source=test',
  'https://www.github.com/features',
].join('\n');
