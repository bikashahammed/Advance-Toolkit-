/**
 * Bikash Ultimate Research Toolkit - Profile Name & Short URL Extractor Engine
 * Pure ESM parser for Facebook, LinkedIn, X (Twitter), Instagram, and Website URLs.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

export const SUPPORTED_PROFILE_PLATFORMS = [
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
  '__cft__[0]',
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

function safeDecode(raw) {
  try {
    return decodeURIComponent(String(raw || '').replace(/\+/g, ' '));
  } catch {
    return String(raw || '');
  }
}

export function decodeHtmlEntities(input) {
  const s = String(input || '');
  if (!s) return '';
  const named = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',
    mdash: '—',
    ndash: '–',
    hellip: '…',
    copy: '©',
    reg: '®',
    trade: '™',
    rsquo: '’',
    lsquo: '‘',
    rdquo: '”',
    ldquo: '“',
  };
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    })
    .replace(/&([a-z]+);/gi, (m, name) => named[name.toLowerCase()] || m)
    .replace(/\s+/g, ' ')
    .trim();
}

function toTitleCaseWord(word) {
  if (!word) return '';
  if (/^[A-Z0-9]{2,4}$/.test(word) && !/^[A-Z][a-z]+/.test(word)) return word;
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

export function humanizeSlug(slug, { stripLinkedInId = false, stripTrailingDigits = false } = {}) {
  let clean = safeDecode(slug).trim();
  if (!clean) return '';
  clean = clean.replace(/^@+/, '').replace(/\/+$/, '');

  // Strip random LinkedIn trailing ID suffix (e.g. bikash-ahammed-b351b7443 or john-doe-a1b2c3d4)
  if (stripLinkedInId) {
    const parts = clean.split(/[-_]+/).filter(Boolean);
    if (parts.length >= 2) {
      const last = parts[parts.length - 1];
      const looksLikeLinkedInHash =
        (/^[0-9a-f]{5,}$/i.test(last) && /\d/.test(last)) ||
        /^[0-9]{6,}$/.test(last) ||
        (/^[a-z0-9]{7,}$/i.test(last) && /\d/.test(last) && /[a-z]/i.test(last) && (last.match(/\d/g) || []).length >= 3);
      if (looksLikeLinkedInHash) {
        parts.pop();
        clean = parts.join(' ');
      } else if (parts.length >= 3 && /^[0-9a-z]{3}$/i.test(parts[parts.length - 1]) && /^[0-9a-f]{4,}$/i.test(parts[parts.length - 2])) {
        parts.pop();
        parts.pop();
        clean = parts.join(' ');
      }
    }
  }

  // Split camelCase lightly when no separator exists
  if (!/[\s._-]/.test(clean) && /[a-z][A-Z]/.test(clean)) {
    clean = clean.replace(/([a-z])([A-Z])/g, '$1 $2');
  }

  clean = clean.replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (stripTrailingDigits) {
    clean = clean.replace(/\s+\d{4,}$/, '').trim();
  }
  if (!clean) return '';
  return clean
    .split(' ')
    .filter(Boolean)
    .map(toTitleCaseWord)
    .join(' ');
}

export function formatDomainBrandName(hostname) {
  const host = String(hostname || '')
    .toLowerCase()
    .replace(/^(www\.|m\.|mobile\.|amp\.|web\.)/, '')
    .replace(/:\d+$/, '');
  if (!host) return 'Website';
  const labels = host.split('.').filter(Boolean);
  if (labels.length === 1) return humanizeSlug(labels[0]);
  const lastTwo = labels.slice(-2).join('.');
  const brandLabel = MULTI_PART_TLDS.has(lastTwo) && labels.length >= 3
    ? labels[labels.length - 3]
    : labels[labels.length - 2];
  return humanizeSlug(brandLabel) || host;
}

export function stripTrackingParams(urlObj) {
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

function unwrapRedirectIfSocial(urlObj) {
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

export function extractUrlsFromBulkInput(rawText) {
  const text = String(rawText || '');
  if (!text.trim()) return [];
  const results = [];
  const lines = text.split(/[\r\n]+/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // If line contains one or more explicit http(s) URLs, extract all of them
    const explicitMatches = line.match(/https?:\/\/[^\s"'<>)\],;]+/gi);
    if (explicitMatches && explicitMatches.length > 0) {
      for (const m of explicitMatches) {
        const cleaned = m.replace(/[.,;!?)]+$/, '').trim();
        if (cleaned) results.push(cleaned);
      }
      continue;
    }

    // Handle comma/semicolon/tab separated bare domains or social paths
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

function classifySingleParsedUrl(rawInput, index) {
  const trimmed = String(rawInput || '').trim();
  const normalizedInput = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let parsedUrl;
  try {
    parsedUrl = unwrapRedirectIfSocial(new URL(normalizedInput));
  } catch {
    return null;
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    return null;
  }

  const cleanedUrlObj = stripTrackingParams(parsedUrl);
  const originalClean = cleanedUrlObj.toString().replace(/\/$/, '');
  const rawHost = cleanedUrlObj.hostname.toLowerCase();
  const baseHost = rawHost.replace(/^(www\.|m\.|mbasic\.|mobile\.|web\.|l\.|lm\.|touch\.)/, '');
  const segments = cleanedUrlObj.pathname
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);

  // --- 1. FACEBOOK ---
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
      const name = isNumeric ? `Facebook Group ${groupId}` : humanizeSlug(groupId);
      return makeResult({
        index,
        platform: 'Facebook',
        type: 'Group',
        name,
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
        return makeResult({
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
      const shortUrl = personId
        ? `https://fb.com/${personId}`
        : `https://fb.com/people/${encodeURIComponent(segments[1])}`;
      return makeResult({
        index,
        platform: 'Facebook',
        type: 'Profile',
        name: personName || `Facebook Profile ${handle}`,
        handle,
        shortUrl,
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
      const shortUrl = pageId ? `https://fb.com/${pageId}` : `https://fb.com/${encodeURIComponent(categoryOrName || '')}`;
      return makeResult({
        index,
        platform: 'Facebook',
        type: 'Page',
        name: pageName,
        handle,
        shortUrl,
        originalUrl: originalClean,
        rawInput: trimmed,
        dedupeKey: pageId ? `fb:id:${pageId}` : `fb:page:${String(categoryOrName || '').toLowerCase()}`,
        needsLiveName: !pageName || /^\d+$/.test(pageName),
      });
    }

    if (first === 'pg' && segments[1]) {
      const slug = safeDecode(segments[1]);
      return makeResult({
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
      return makeResult({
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
      const isPageHint =
        /^(about|photos|videos|posts|reviews|community|services|shop|events|mentions)$/i.test(segments[1] || '');
      const inferredType = isPageHint ? 'Page' : 'Profile / Page';
      const isNumeric = /^\d+$/.test(slug);
      return makeResult({
        index,
        platform: 'Facebook',
        type: inferredType,
        name: isNumeric ? `Facebook Page ${slug}` : humanizeSlug(slug),
        handle: slug,
        shortUrl: `https://fb.com/${encodeURIComponent(slug)}`,
        originalUrl: originalClean,
        rawInput: trimmed,
        dedupeKey: `fb:slug:${slug.toLowerCase()}`,
        needsLiveName: true,
      });
    }

    return makeResult({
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

  // --- 2. LINKEDIN ---
  if (baseHost === 'linkedin.com' || baseHost.endsWith('.linkedin.com') || baseHost === 'lnkd.in') {
    const first = (segments[0] || '').toLowerCase();

    if (first === 'in' && segments[1]) {
      const slug = safeDecode(segments[1]);
      return makeResult({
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
      const type = first === 'showcase' ? 'Page' : 'Company';
      return makeResult({
        index,
        platform: 'LinkedIn',
        type,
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
      return makeResult({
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
      return makeResult({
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

    return makeResult({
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

  // --- 3. X (TWITTER) ---
  if (baseHost === 'twitter.com' || baseHost === 'x.com') {
    const first = (segments[0] || '').toLowerCase();

    if (first === 'intent' && segments[1] === 'user') {
      const screenName = (cleanedUrlObj.searchParams.get('screen_name') || '').replace(/^@+/, '');
      if (screenName) {
        return makeResult({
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
      return makeResult({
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

    return makeResult({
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

  // --- 4. INSTAGRAM ---
  if (baseHost === 'instagram.com' || baseHost === 'instagr.am') {
    const first = (segments[0] || '').toLowerCase();

    if ((first === 'p' || first === 'reel' || first === 'reels' || first === 'tv') && segments[1]) {
      const kind = first === 'p' ? 'Post' : 'Reel';
      const code = safeDecode(segments[1]);
      return makeResult({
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
      return makeResult({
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

    return makeResult({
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

  // --- 5. GENERAL WEBSITE ---
  const cleanDomain = rawHost.replace(/^www\./, '');
  return makeResult({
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

function makeResult({
  index,
  platform,
  type,
  name,
  handle,
  shortUrl,
  originalUrl,
  rawInput,
  dedupeKey,
  needsLiveName,
}) {
  return {
    id: `ps_${index}_${Math.random().toString(36).slice(2, 7)}`,
    platform,
    type,
    name: name || handle || shortUrl,
    nameSource: 'url',
    handle: handle || '',
    shortUrl,
    displayShortUrl: shortUrl.replace(/^https?:\/\//i, ''),
    originalUrl,
    rawInput,
    status: 'Parsed',
    dedupeKey,
    needsLiveName: Boolean(needsLiveName),
    lastPostDate: '',
    fetchedAt: '',
  };
}

export function parseBulkProfileUrls(rawText, { deduplicate = true, keepDuplicatePlaceholders = true } = {}) {
  const candidates = extractUrlsFromBulkInput(rawText);
  const items = [];
  const seen = new Set();
  const duplicatesByPlatform = {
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

  return {
    items,
    totalInput: candidates.length,
    duplicatesRemoved,
    duplicatesByPlatform,
  };
}

function extractFacebookPeopleSlugName(urlStr) {
  try {
    const u = new URL(String(urlStr || ''));
    const m = u.pathname.match(/^\/people\/([^/]+)\/\d+/i);
    if (!m || !m[1]) return '';
    const decoded = decodeURIComponent(m[1]).replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!decoded || decoded.length < 2 || /^\d+$/.test(decoded)) return '';
    return decoded.slice(0, 120);
  } catch {
    return '';
  }
}

function looksLikeLocationOrTagline(part) {
  const s = String(part || '').trim();
  if (!s) return false;
  if (/\b[A-Z]{2}\s*$/.test(s) && s.split(/\s+/).length <= 5) return true;
  if (/,\s*[A-Za-z][A-Za-z .'-]{1,28}$/.test(s)) return true;
  if (/^(home|about|photos|videos|posts|reels|community|shop|reviews|official|official page|page|profile|public figure|digital creator|local business|blog|personal blog)$/i.test(s)) return true;
  return false;
}

export function isLoginOrBlockTitle(raw) {
  const s = decodeHtmlEntities(String(raw || '')).trim();
  if (!s) return true;
  return (
    /\blog\s*in(?:\s*to|to)?\s*(?:facebook|instagram|linkedin|twitter|x)\b/i.test(s) ||
    /\blog\s*in\s*or\s*sign\s*up\b/i.test(s) ||
    /\bsign\s*(?:up|in)\s*(?:for|to)\s*(?:facebook|instagram|linkedin|twitter|x)\b/i.test(s) ||
    /\bsee\s+posts,?\s*photos\s+and\s+more\b/i.test(s) ||
    /\b(?:content|this\s+page)\s+isn'?t\s+available\b/i.test(s) ||
    /\b(?:page\s+not\s+found|something\s+went\s+wrong|just\s+a\s+moment|attention\s+required|security\s+check|access\s+denied|confirm\s+your\s+identity|account\s+temporarily\s+unavailable|join\s+or\s+log\s+in)\b/i.test(s) ||
    /^facebook\s*[-|—–]\s*(?:log\s*in|sign\s*up)/i.test(s) ||
    /^(?:log\s*in|login|sign\s*in|sign\s*up|error|404|403|redirecting|checkpoint|facebook|instagram|linkedin|twitter|x|cloudflare|home|welcome|untitled)$/i.test(s)
  );
}

export function isLoginWallHtml(html, platform = '', titleHint = '', ogTitleHint = '') {
  const source = String(html || '');
  if (!source) return false;
  if (isLoginOrBlockTitle(titleHint) && isLoginOrBlockTitle(ogTitleHint)) {
    if (platform !== 'Facebook') return Boolean(titleHint || ogTitleHint);
    if (/\blog\s*in(?:to|\s+to)?\s*facebook|log\s*in\s*or\s*sign\s*up|see\s+posts,?\s*photos\s+and\s+more|login_form|checkpoint/i.test(source.slice(0, 180000))) {
      return true;
    }
    if (titleHint || ogTitleHint) return true;
  }
  if (platform === 'Facebook') {
    const head = source.slice(0, 60000);
    if (/<title[^>]*>\s*(?:log\s*in(?:to|\s+to)?\s*facebook|facebook\s*[-|—–]\s*log\s*in)/i.test(head)) return true;
  }
  return false;
}

export function cleanSocialPageTitle(rawTitle, platform, hintUrl = '') {
  let title = decodeHtmlEntities(rawTitle || '').trim();
  if (!title || isLoginOrBlockTitle(title)) return '';

  if (platform === 'Facebook') {
    title = title
      .replace(/\s*\|\s*Facebook\s*$/i, '')
      .replace(/\s*-\s*Facebook\s*$/i, '')
      .replace(/\s*\|\s*Home\s*$/i, '')
      .replace(/\s*-\s*Posts\s*$/i, '')
      .replace(/^\(\d+\+?\)\s*/, '')
      .trim();

    if (isLoginOrBlockTitle(title)) return '';

    // Strip trailing location / tagline suffix e.g. "Maggie Klintworth | North Canton OH"
    const pipeParts = title.split(/\s*[|·•]\s*/).map((p) => p.trim()).filter(Boolean);
    if (pipeParts.length >= 2) {
      const first = pipeParts[0];
      const tail = pipeParts.slice(1).join(' | ');
      const slugHint = hintUrl ? extractFacebookPeopleSlugName(hintUrl).toLowerCase() : '';
      if (
        (slugHint && first.toLowerCase() === slugHint) ||
        looksLikeLocationOrTagline(tail) ||
        (first.length >= 2 && first.length <= 60 && tail.length <= 60)
      ) {
        title = first;
      }
    } else {
      const dashMatch = title.match(/^(.{2,60}?)\s+[-—–]\s+(.{2,55})$/);
      if (dashMatch && looksLikeLocationOrTagline(dashMatch[2])) {
        title = dashMatch[1].trim();
      }
    }
    const parenMatch = title.match(/^(.{2,60}?)\s*\(([^()]{2,45})\)\s*$/);
    if (parenMatch && looksLikeLocationOrTagline(parenMatch[2])) {
      title = parenMatch[1].trim();
    }
  } else if (platform === 'LinkedIn') {
    title = title
      .replace(/\s*\|\s*LinkedIn\s*$/i, '')
      .replace(/\s*-\s*LinkedIn\s*$/i, '')
      .replace(/\s*on LinkedIn.*$/i, '')
      .trim();
  } else if (platform === 'Instagram') {
    const igMatch = title.match(/^([^(•]+?)\s*\(@[a-z0-9._]+\)/i);
    if (igMatch && igMatch[1]) {
      title = igMatch[1].trim();
    } else {
      title = title
        .replace(/\s*[•|—-]\s*Instagram.*$/i, '')
        .replace(/\s*\(@[a-z0-9._]+\)\s*$/i, '')
        .trim();
    }
  } else if (platform === 'X (Twitter)') {
    const xMatch = title.match(/^([^(]+?)\s*\(@[a-z0-9_]+\)\s*(?:\/|\||on)/i);
    if (xMatch && xMatch[1]) {
      title = xMatch[1].trim();
    } else {
      title = title
        .replace(/\s*(?:\/|\||on)\s*(?:X|Twitter).*$/i, '')
        .replace(/\s*\(@[a-z0-9_]+\)\s*$/i, '')
        .trim();
    }
  } else {
    // Website: keep clean brand/site name, trim very long marketing taglines after separator
    const sepParts = title.split(/\s+[|—–]\s+|\s+-\s+/);
    if (sepParts.length >= 2) {
      const first = sepParts[0].trim();
      const last = sepParts[sepParts.length - 1].trim();
      if (/^(home|welcome|official site|official website)$/i.test(first) && last.length >= 2 && last.length <= 60) {
        title = last;
      } else if (first.length >= 2 && first.length <= 55) {
        title = first;
      }
    }
  }

  if (title.length < 2 || isLoginOrBlockTitle(title)) {
    return '';
  }

  return title.slice(0, 120).trim();
}

export function extractSiteNameFromHtml(html, platform = 'Website', hintUrl = '') {
  const source = String(html || '');
  if (!source) return '';

  const pickMeta = (attrName, attrVal) => {
    const re = new RegExp(
      `<meta[^>]+${attrName}=["']${attrVal}["'][^>]+content=["']([^"']{1,400})["'][^>]*>`,
      'i'
    );
    const reRev = new RegExp(
      `<meta[^>]+content=["']([^"']{1,400})["'][^>]+${attrName}=["']${attrVal}["'][^>]*>`,
      'i'
    );
    const m = source.match(re) || source.match(reRev);
    return m ? decodeHtmlEntities(m[1]) : '';
  };

  const ogSiteName = pickMeta('property', 'og:site_name');
  const appName = pickMeta('name', 'application-name');
  const ogTitle = pickMeta('property', 'og:title');
  const twTitle = pickMeta('name', 'twitter:title');
  const ogDesc = pickMeta('property', 'og:description');
  const metaDesc = pickMeta('name', 'description');
  const titleMatch = source.match(/<title[^>]*>([\s\S]{1,300}?)<\/title>/i);
  const rawTitle = titleMatch ? decodeHtmlEntities(titleMatch[1].replace(/<[^>]+>/g, ' ')) : '';

  const candidates =
    platform === 'Website'
      ? [ogSiteName, appName, rawTitle, ogTitle, twTitle]
      : [ogTitle, twTitle, rawTitle, ogSiteName];

  for (const c of candidates) {
    const cleaned = cleanSocialPageTitle(c, platform, hintUrl);
    if (cleaned) return cleaned;
  }
  if (platform === 'Facebook') {
    for (const d of [ogDesc, metaDesc]) {
      if (!d || isLoginOrBlockTitle(d)) continue;
      const descMatch = d.match(/^([^.,|·•]{2,70}?)(?:,\s*[A-Za-z .'-]{2,40})?\.\s+\d[\d,.kKmM]*\s+(?:followers?|likes?|members?)/i);
      if (descMatch && descMatch[1]) {
        const cleaned = cleanSocialPageTitle(descMatch[1], platform, hintUrl);
        if (cleaned) return cleaned;
      }
    }
    if (hintUrl) {
      const slugFallback = extractFacebookPeopleSlugName(hintUrl);
      if (slugFallback && !isLoginOrBlockTitle(slugFallback)) return slugFallback;
    }
  }
  return '';
}

export function isProfileOrPageType(type) {
  return /^(profile|page|profile\s*\/\s*page|page\s*\/\s*profile)$/i.test(String(type || '').trim());
}

function normalizeValidIsoDate(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const isoMatch = s.match(/^(\d{4}-\d{2}-\d{2})(?:[T\s]|$)/);
  const candidate = isoMatch ? isoMatch[1] : s;
  const parsed = Date.parse(candidate);
  if (!Number.isFinite(parsed)) return '';
  const d = new Date(parsed);
  const year = d.getUTCFullYear();
  const maxYear = new Date().getUTCFullYear() + 1;
  if (year < 2004 || year > maxYear) return '';
  if (parsed > Date.now() + 86400000) return '';
  return d.toISOString().slice(0, 10);
}

export function extractLastPostDateFromHtml(html, platform = '') {
  const source = String(html || '');
  if (!source) return '';

  const candidates = [];
  const isFacebook = platform === 'Facebook';
  const metaProps = isFacebook
    ? [['property', 'article:published_time'], ['name', 'article:published_time'], ['itemprop', 'datePublished']]
    : [
        ['property', 'article:modified_time'],
        ['property', 'article:published_time'],
        ['property', 'og:updated_time'],
        ['name', 'article:modified_time'],
        ['name', 'article:published_time'],
        ['name', 'pubdate'],
        ['name', 'publish-date'],
        ['name', 'date'],
        ['itemprop', 'dateModified'],
        ['itemprop', 'datePublished'],
      ];

  for (const [attr, val] of metaProps) {
    const esc = val.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`<meta[^>]+${attr}=["']${esc}["'][^>]+content=["']([^"']{4,64})["'][^>]*>`, 'i');
    const reRev = new RegExp(`<meta[^>]+content=["']([^"']{4,64})["'][^>]+${attr}=["']${esc}["'][^>]*>`, 'i');
    const m = source.match(re) || source.match(reRev);
    if (m && m[1]) candidates.push(m[1]);
  }

  const ldRe = isFacebook
    ? /"(?:datePublished|uploadDate)"\s*:\s*"([^"]{4,64})"/gi
    : /"(?:dateModified|datePublished|uploadDate|dateCreated|updated_time|created_time)"\s*:\s*"([^"]{4,64})"/gi;
  let ldMatch;
  while ((ldMatch = ldRe.exec(source)) !== null) {
    if (ldMatch[1]) candidates.push(ldMatch[1]);
    if (candidates.length > 40) break;
  }

  const timeRe = /<time[^>]+datetime=["']([^"']{4,64})["'][^>]*>/gi;
  let timeMatch;
  while ((timeMatch = timeRe.exec(source)) !== null) {
    if (timeMatch[1]) candidates.push(timeMatch[1]);
    if (candidates.length > 60) break;
  }

  // Strictly post-scoped Unix epoch seconds (exclude noisy generic "timestamp" / "updated_time" keys)
  const nowSec = Math.floor(Date.now() / 1000) + 86400;
  const minSec = 1072915200; // 2004-01-01T00:00:00Z
  const epochPatterns = [
    /"(?:creation_time|publish_time|published_time|last_post_time|story_time)"\s*:\s*(\d{10})\b/gi,
    /data-utime=["'](\d{10})["']/gi,
  ];
  for (const epRe of epochPatterns) {
    let epMatch;
    let count = 0;
    while ((epMatch = epRe.exec(source)) !== null && count < 40) {
      const sec = Number(epMatch[1]);
      if (Number.isFinite(sec) && sec >= minSec && sec <= nowSec) {
        candidates.push(new Date(sec * 1000).toISOString());
        count++;
      }
    }
  }

  // Fallback: public text dates in <abbr> elements (e.g. mbasic Facebook "March 15, 2025")
  const abbrRe = /<abbr[^>]*>([^<]{4,40})<\/abbr>/gi;
  let abbrMatch;
  let abbrCount = 0;
  while ((abbrMatch = abbrRe.exec(source)) !== null && abbrCount < 20) {
    const txt = String(abbrMatch[1] || '').trim();
    if (/\b20\d{2}\b/.test(txt)) {
      candidates.push(txt);
      abbrCount++;
    }
  }

  let latest = '';
  for (const raw of candidates) {
    const iso = normalizeValidIsoDate(raw);
    if (iso && (!latest || iso > latest)) {
      latest = iso;
    }
  }
  return latest;
}

export function detectFacebookEntityTypeFromHtml(html, isLoginBlocked = false) {
  const source = String(html || '');
  if (!source || isLoginBlocked) return '';
  if (/"(?:category_name|page_id|business_category|followers_count|is_verified_page)"/i.test(source) ||
      /\b(?:likes?\s+this|talking about this|followers|Local business|Company|Organization|Product\/service|Public figure|Digital creator|Restaurant|Shopping & retail)\b/i.test(source.slice(0, 120000))) {
    return 'Page';
  }
  if (/"(?:profile_owner|userID|ACCOUNT_ID)"/i.test(source)) {
    return 'Profile';
  }
  return '';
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

export function buildProfileExcelRows(items) {
  return (items || []).map((item, idx) => {
    if (item.isDuplicatePlaceholder) {
      return [String(idx + 1), '-', '-', '-', '-', '-', '-', '-', '-'];
    }
    return [
      String(idx + 1),
      item.platform || '',
      item.type || '',
      item.name || '',
      item.handle || '',
      item.shortUrl || '',
      item.originalUrl || '',
      isProfileOrPageType(item.type) ? (item.lastPostDate || '—') : '—',
      item.status || '',
    ];
  });
}

function csvCell(val) {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildProfileCsv(items, withBom = false) {
  const rows = [PROFILE_EXCEL_HEADERS, ...buildProfileExcelRows(items)];
  const body = rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
  return withBom ? `\uFEFF${body}` : body;
}

export function buildProfileTsv(items) {
  const sanitize = (v) => String(v ?? '').replace(/[\t\r\n]+/g, ' ').trim();
  const rows = [PROFILE_EXCEL_HEADERS, ...buildProfileExcelRows(items)];
  return rows.map((r) => r.map(sanitize).join('\t')).join('\n');
}

export function buildProfileTxt(items) {
  return (items || [])
    .map((item, idx) =>
      item.isDuplicatePlaceholder
        ? `${idx + 1}. - | - | -`
        : `${idx + 1}. [${item.platform} · ${item.type}] ${item.name} | ${item.handle} | ${item.shortUrl}`
    )
    .join('\n');
}
