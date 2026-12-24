/**
 * Bikash Ultimate Research Toolkit - Social Profile Link Scanner & Organizer Engine
 * Manifest V3 pure ES module with robots.txt compliance, multi-page crawl, dynamic fallback, and dedupe.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

const TRACKING_PARAMS = new Set([
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id',
  'fbclid', 'gclid', 'dclid', 'msclkid', 'mc_cid', 'mc_eid', 'yclid', '_hsenc',
  '_hsmi', 'igshid', 'si', 'ref_src', 'ref_url', 'spm', 'vero_id', 'trk', 'trkinfo',
  'mibextid', 'feature', 's', 't', 'hl', 'locale', 'locale2', 'lang', 'fref', 'ref',
  'sk', 'igsh', 'ab_channel', '_rdr', '__tn__', 'eav', 'paipv', 'rdid', 'share_url',
]);

const SKIP_EXTENSIONS = /\.(pdf|jpg|jpeg|png|gif|svg|webp|ico|css|js|mjs|json|xml|rss|atom|zip|rar|7z|tar|gz|mp3|mp4|webm|avi|mov|woff|woff2|ttf|eot)$/i;

const PRIORITY_PATH_RE = /(about|contact|team|people|leadership|company|connect|social|follow|community|press|media|support|careers|imprint|footer|info|links)/i;
const LOW_SIGNAL_INTERNAL_PATH_RE = /\/(login|signin|sign-in|signup|sign-up|register|cart|checkout|account|my-account|wishlist|wp-json|wp-content|wp-includes|feed|rss|tag|tags|category|categories|author|privacy-policy|privacy|terms|terms-of-use|terms-of-service|cookie-policy|cookies|sitemap|search)(?:\/|$)/i;

const REJECT_SEGMENT_PREFIXES = [
  '/sharer', '/sharer.php', '/share', '/sharearticle', '/sharing', '/intent', '/pin/create',
  '/dialog', '/plugins', '/login', '/signin', '/signup', '/register',
  '/recover', '/policies', '/privacy', '/legal', '/terms', '/tos', '/help',
  '/embed', '/iframe_api', '/accounts', '/submit', '/oauth', '/hashtag', '/explore',
  '/ads', '/business', '/developers', '/marketplace', '/sponsors', '/learning', '/pulse',
  '/howyoutubeworks', '/creators', '/directory',
];

const VENDOR_NOISE_HANDLES = new Set([
  'wix', 'wixsite', 'shopify', 'squarespace', 'webflow', 'wordpress', 'wordpressdotcom',
  'elementor', 'elegantthemes', 'envato', 'themeforest', 'woocommerce', 'yoast',
  'cookiebot', 'onetrust', 'hubspot', 'mailchimp', 'cloudflare', 'intercom',
  'zendesk', 'tawkto', 'crispchat', 'calendly', 'typeform', 'jotform',
  'getbootstrap', 'tailwindcss', 'fontawesome', 'addthis', 'sharethis', 'gravatar',
]);

const REJECT_SOCIAL_HOSTS = new Set([
  'connect.facebook.net',
  'static.xx.fbcdn.net',
  'scontent.xx.fbcdn.net',
  'platform.twitter.com',
  'abs.twimg.com',
  'pbs.twimg.com',
  'static.cdninstagram.com',
  'static.licdn.com',
  'media.licdn.com',
  'i.ytimg.com',
  's.ytimg.com',
  'sf16-website-login.neutral.ttwstatic.com',
]);

const SOCIAL_ESCAPE_URL_RE =
  /https?(?::\/\/|:\\\/\\\/|:\\u002F\\u002F)(?:www\.|m\.|mobile\.|l\.|lm\.|open\.|chat\.|api\.)?(?:facebook\.com|fb\.com|fb\.me|linkedin\.com|lnkd\.in|instagram\.com|instagr\.am|youtube\.com|youtu\.be|tiktok\.com|x\.com|twitter\.com|pinterest\.com|pinterest\.co\.uk|pinterest\.ca|pin\.it|wa\.me|whatsapp\.com|t\.me|telegram\.me|telegram\.org|threads\.net|threads\.com|snapchat\.com|reddit\.com|github\.com|gitlab\.com|discord\.gg|discord\.com|medium\.com|twitch\.tv|vimeo\.com|behance\.net|dribbble\.com|bsky\.app|linktr\.ee|beacons\.ai|bio\.site|campsite\.bio|taplink\.cc|bio\.link|open\.spotify\.com|[a-z0-9-]+\.substack\.com)\/[^\s"'<>`\\)\]}]+/gi;

export const ALL_SOCIAL_PLATFORMS = [
  'Facebook',
  'LinkedIn',
  'Instagram',
  'YouTube',
  'TikTok',
  'X (Twitter)',
  'Pinterest',
  'WhatsApp',
  'Telegram',
  'Threads',
  'Bluesky',
  'Snapchat',
  'Reddit',
  'GitHub',
  'GitLab',
  'Discord',
  'Medium',
  'Substack',
  'Twitch',
  'Vimeo',
  'Behance',
  'Dribbble',
  'Spotify',
  'Mastodon',
  'Link in Bio',
];

export function isNotFoundSocialItem(item) {
  if (!item) return false;
  return Boolean(
    item.isNotFound ||
      item.verificationStatus === 'Not Found' ||
      item.profileUrl === 'Not Found' ||
      item.platform === 'Not Found'
  );
}

export function createNotFoundSocialProfile(sourceWebsite, sourcePageUrl) {
  const cleanHost = String(sourceWebsite || '').trim() || 'Unknown Website';
  return {
    id: `sp_nf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    sourceWebsite: cleanHost,
    platform: 'Not Found',
    profileUrl: 'Not Found',
    profileType: 'Not Found',
    sourcePageUrl: sourcePageUrl || cleanHost,
    sourceZone: 'Scan Result',
    verificationStatus: 'Not Found',
    dedupeKey: `not_found::${cleanHost.toLowerCase()}`,
    collectedAt: new Date().toISOString(),
    isNotFound: true,
  };
}

const SOCIAL_PARKING_HOSTS = new Set([
  'hugedomains.com',
  'godaddy.com',
  'sedo.com',
  'dan.com',
  'afternic.com',
  'bodis.com',
  'parkingcrew.net',
  'undeveloped.com',
  'sav.com',
  'squadhelp.com',
  'atom.com',
  'domainmarket.com',
  'buydomains.com',
  'networksolutions.com',
  'register.com',
  'namebright.com',
  'namecheap.com',
  'namesilo.com',
  'dynadot.com',
  'above.com',
  'domainnamesales.com',
]);

function isParkingOrRegistrarHost(host) {
  const clean = String(host || '').toLowerCase().replace(/^www\./, '');
  if (!clean) return false;
  if (SOCIAL_PARKING_HOSTS.has(clean)) return true;
  for (const p of SOCIAL_PARKING_HOSTS) {
    if (clean.endsWith(`.${p}`)) return true;
  }
  return false;
}

function extractUrlTokenFromMessyText(rawInput) {
  const s = String(rawInput || '').trim();
  if (!s) return '';
  const httpMatch = s.match(/https?:\/\/[^\s"'<>|;,]+/i);
  if (httpMatch && httpMatch[0]) return httpMatch[0].replace(/[.,;:!?)'"\]]+$/, '');
  const domMatch = s.match(/\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,14}(?:\/[^\s"'<>|;,]*)?/i);
  if (domMatch && domMatch[0]) return domMatch[0].replace(/[.,;:!?)'"\]]+$/, '');
  return s;
}

export function validateTargetWebsiteUrl(rawInput) {
  const trimmed = extractUrlTokenFromMessyText(rawInput);
  if (!trimmed) {
    return { valid: false, error: 'Please enter a website URL or brand name to scan.' };
  }
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const u = new URL(candidate);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') {
      return { valid: false, error: 'Only public http:// or https:// URLs are supported.' };
    }
    const host = u.hostname.toLowerCase();
    if (
      !host.includes('.') ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)
    ) {
      return { valid: false, error: 'Enter a valid public domain URL (local/private addresses are blocked).' };
    }
    u.hash = '';
    return { valid: true, url: u.toString(), origin: u.origin, hostname: host };
  } catch {
    return { valid: false, error: 'Invalid website URL format. Example: https://example.com' };
  }
}

function stripTrackingFromSocialUrl(u) {
  const kept = [];
  for (const [k, v] of u.searchParams.entries()) {
    const lower = k.toLowerCase();
    if (TRACKING_PARAMS.has(lower) || lower.startsWith('utm_') || lower.startsWith('__cft__')) continue;
    kept.push([k, v]);
  }
  u.search = '';
  kept.sort((a, b) => a[0].localeCompare(b[0]));
  for (const [k, v] of kept) {
    u.searchParams.append(k, v);
  }
  u.hash = '';
  if (u.pathname !== '/' && u.pathname.endsWith('/')) {
    u.pathname = u.pathname.slice(0, -1);
  }
  return u;
}

function unwrapSocialRedirectOrWidgetUrl(rawInput) {
  const cleaned = String(rawInput || '')
    .replace(/\\u002F/gi, '/')
    .replace(/\\\//g, '/')
    .replace(/&amp;/gi, '&')
    .replace(/[.,;:!?)'"\]]+$/, '')
    .trim();
  if (!cleaned) return '';
  try {
    const u = new URL(/^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    const lowerPath = u.pathname.toLowerCase();

    if ((host === 'l.facebook.com' || host === 'lm.facebook.com' || host === 'l.instagram.com') && u.searchParams.get('u')) {
      return u.searchParams.get('u');
    }
    if (host === 'google.com' && lowerPath === '/url' && (u.searchParams.get('q') || u.searchParams.get('url'))) {
      return u.searchParams.get('q') || u.searchParams.get('url');
    }
    if (host === 'facebook.com' && lowerPath.startsWith('/plugins/') && u.searchParams.get('href')) {
      return u.searchParams.get('href');
    }
    if (host === 'linkedin.com' && lowerPath.startsWith('/redir/') && u.searchParams.get('url')) {
      return u.searchParams.get('url');
    }
    if ((host === 'twitter.com' || host === 'x.com') && lowerPath === '/intent/follow' && u.searchParams.get('screen_name')) {
      const handle = u.searchParams.get('screen_name').replace(/^@/, '');
      if (handle) return `https://x.com/${handle}`;
    }
  } catch {
    // ignore wrapper errors
  }
  return cleaned;
}

function hasRejectedSegmentPrefix(lowerPath) {
  return REJECT_SEGMENT_PREFIXES.some(
    (prefix) => lowerPath === prefix || lowerPath.startsWith(`${prefix}/`)
  );
}

export function detectSocialPlatformAndType(rawUrl, hintRel = '') {
  const input = unwrapSocialRedirectOrWidgetUrl(rawUrl);
  if (!input) return null;

  let candidate = input;
  if (/^whatsapp:\/\/send/i.test(input)) {
    try {
      const wu = new URL(input.replace(/^whatsapp:/i, 'https:'));
      const phone = wu.searchParams.get('phone');
      if (!phone) return null;
      candidate = `https://wa.me/${phone.replace(/\D/g, '')}`;
    } catch {
      return null;
    }
  } else if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;

  stripTrackingFromSocialUrl(parsed);
  const rawHost = parsed.hostname.toLowerCase();
  if (REJECT_SOCIAL_HOSTS.has(rawHost)) return null;
  const host = rawHost.replace(/^(www|m|mobile|l|lm)\./, '');
  const matchHost = (d) => host === d || host.endsWith(`.${d}`);
  const path = parsed.pathname || '/';
  const lowerPath = path.toLowerCase();
  const segments = path.split('/').filter(Boolean);

  if (SKIP_EXTENSIONS.test(lowerPath)) return null;
  if (hasRejectedSegmentPrefix(lowerPath)) return null;
  if (matchHost('facebook.com') && (lowerPath === '/tr' || lowerPath.startsWith('/tr/'))) return null;

  let platform = '';
  let profileType = 'Profile';

  if (matchHost('facebook.com') || matchHost('fb.com') || matchHost('fb.me')) {
    platform = 'Facebook';
    if (!segments.length && !parsed.searchParams.get('id')) return null;
    if (segments.length === 1 && /^[a-z]{2}(-[a-z]{2})?$/i.test(segments[0]) && !parsed.searchParams.get('id')) return null;
    if (lowerPath === '/profile.php') {
      if (!parsed.searchParams.get('id')) return null;
      profileType = 'Profile ID';
    } else if (lowerPath.startsWith('/groups/')) {
      profileType = 'Group';
    } else if (lowerPath.startsWith('/pages/')) {
      profileType = 'Business Page';
    } else if (lowerPath.startsWith('/events/')) {
      profileType = 'Event Page';
    } else {
      profileType = 'Business / Brand Page';
    }
  } else if (matchHost('linkedin.com') || matchHost('lnkd.in')) {
    platform = 'LinkedIn';
    if (matchHost('linkedin.com') && !segments.length) return null;
    if (lowerPath.startsWith('/company/')) profileType = 'Company Page';
    else if (lowerPath.startsWith('/in/')) profileType = 'Personal Profile';
    else if (lowerPath.startsWith('/school/')) profileType = 'School Page';
    else if (lowerPath.startsWith('/showcase/')) profileType = 'Showcase Page';
    else if (lowerPath.startsWith('/pub/')) profileType = 'Public Profile';
    else if (matchHost('lnkd.in') && segments.length) profileType = 'Shortened Profile Link';
    else profileType = 'Organization / Page';
  } else if (matchHost('instagram.com') || matchHost('instagr.am')) {
    platform = 'Instagram';
    if (!segments.length) return null;
    if (lowerPath.startsWith('/p/') || lowerPath.startsWith('/reel/') || lowerPath.startsWith('/tv/')) {
      profileType = 'Post / Reel';
    } else {
      profileType = 'Account / Brand Profile';
    }
  } else if (matchHost('youtube.com') || matchHost('youtu.be')) {
    platform = 'YouTube';
    if (!segments.length && !parsed.searchParams.get('v')) return null;
    if (lowerPath.startsWith('/@')) profileType = 'Handle / Channel';
    else if (lowerPath.startsWith('/channel/')) profileType = 'Channel ID';
    else if (lowerPath.startsWith('/c/') || lowerPath.startsWith('/user/')) profileType = 'Channel';
    else if (lowerPath.startsWith('/playlist')) profileType = 'Playlist';
    else if (lowerPath.startsWith('/watch') || matchHost('youtu.be')) profileType = 'Video Link';
    else profileType = 'Channel / Page';
  } else if (matchHost('tiktok.com')) {
    platform = 'TikTok';
    if (!segments.length) return null;
    if (lowerPath.startsWith('/@')) profileType = lowerPath.includes('/video/') ? 'Video' : 'Creator / Business Profile';
    else profileType = 'Profile / Page';
  } else if (matchHost('x.com') || matchHost('twitter.com')) {
    platform = 'X (Twitter)';
    if (!segments.length) return null;
    if (['home', 'explore', 'search', 'notifications', 'messages', 'settings', 'i', 'widgets'].includes(segments[0].toLowerCase()) && segments.length === 1) {
      return null;
    }
    profileType = segments[1] && segments[1].toLowerCase() === 'status' ? 'Post' : 'Profile / Brand Account';
  } else if (matchHost('pinterest.com') || matchHost('pinterest.co.uk') || matchHost('pinterest.ca') || matchHost('pin.it')) {
    platform = 'Pinterest';
    if (!segments.length) return null;
    profileType = lowerPath.startsWith('/pin/') ? 'Pin' : 'Business / Board Profile';
  } else if (matchHost('wa.me') || matchHost('whatsapp.com')) {
    platform = 'WhatsApp';
    const hasPhone = Boolean(parsed.searchParams.get('phone'));
    if (matchHost('api.whatsapp.com') && !hasPhone) return null;
    if (matchHost('wa.me') && !segments.length) return null;
    if (!matchHost('wa.me') && !matchHost('api.whatsapp.com') && !segments.length) return null;
    if (host.startsWith('chat.whatsapp.com')) profileType = 'Group / Invite';
    else if (lowerPath.startsWith('/channel/')) profileType = 'WhatsApp Channel';
    else profileType = 'Business Chat / Contact';
  } else if (matchHost('t.me') || matchHost('telegram.me') || matchHost('telegram.org')) {
    platform = 'Telegram';
    if (!segments.length) return null;
    if (lowerPath.startsWith('/+') || lowerPath.startsWith('/joinchat/')) profileType = 'Group / Channel Invite';
    else profileType = 'Channel / Profile';
  } else if (matchHost('threads.net') || matchHost('threads.com')) {
    platform = 'Threads';
    if (!segments.length) return null;
    profileType = 'Profile (@handle)';
  } else if (matchHost('bsky.app')) {
    platform = 'Bluesky';
    if (!lowerPath.startsWith('/profile/') || segments.length < 2) return null;
    profileType = 'Handle / Profile';
  } else if (matchHost('snapchat.com')) {
    platform = 'Snapchat';
    if (!segments.length) return null;
    profileType = lowerPath.startsWith('/add/') ? 'Public Profile / Add' : 'Profile';
  } else if (matchHost('reddit.com')) {
    platform = 'Reddit';
    if (!segments.length) return null;
    if (lowerPath.startsWith('/r/')) profileType = 'Subreddit Community';
    else if (lowerPath.startsWith('/user/') || lowerPath.startsWith('/u/')) profileType = 'User Profile';
    else profileType = 'Community / Page';
  } else if (matchHost('github.com')) {
    platform = 'GitHub';
    if (!segments.length) return null;
    if (['features', 'enterprise', 'pricing', 'about', 'security', 'topics', 'collections'].includes(segments[0].toLowerCase()) && segments.length === 1) {
      return null;
    }
    profileType = segments.length >= 2 ? 'Repository / Project' : 'Organization / User';
  } else if (matchHost('gitlab.com')) {
    platform = 'GitLab';
    if (!segments.length) return null;
    profileType = segments.length >= 2 ? 'Repository / Group' : 'Organization / User';
  } else if (matchHost('discord.gg') || matchHost('discord.com')) {
    platform = 'Discord';
    if (!segments.length) return null;
    profileType = 'Community Server';
  } else if (matchHost('medium.com')) {
    platform = 'Medium';
    if (!segments.length) return null;
    profileType = 'Publication / Author';
  } else if (matchHost('substack.com')) {
    platform = 'Substack';
    if (host === 'substack.com' && !segments.length) return null;
    profileType = 'Newsletter / Publication';
  } else if (matchHost('twitch.tv')) {
    platform = 'Twitch';
    if (!segments.length) return null;
    profileType = 'Channel';
  } else if (matchHost('vimeo.com')) {
    platform = 'Vimeo';
    if (!segments.length) return null;
    profileType = 'Channel / Profile';
  } else if (matchHost('behance.net')) {
    platform = 'Behance';
    if (!segments.length) return null;
    profileType = 'Portfolio';
  } else if (matchHost('dribbble.com')) {
    platform = 'Dribbble';
    if (!segments.length) return null;
    profileType = 'Portfolio';
  } else if (matchHost('open.spotify.com')) {
    platform = 'Spotify';
    if (!segments.length) return null;
    profileType = 'Artist / Show / Profile';
  } else if (
    matchHost('linktr.ee') ||
    matchHost('beacons.ai') ||
    matchHost('bio.site') ||
    matchHost('campsite.bio') ||
    matchHost('taplink.cc') ||
    matchHost('bio.link') ||
    matchHost('carrd.co')
  ) {
    platform = 'Link in Bio';
    if (!segments.length && host === 'linktr.ee') return null;
    profileType = 'Social Bio Hub';
  } else if (
    (hintRel === 'me' && segments.some((s) => s.startsWith('@'))) ||
    matchHost('mastodon.social') ||
    matchHost('mastodon.online') ||
    matchHost('fosstodon.org') ||
    matchHost('hachyderm.io')
  ) {
    platform = 'Mastodon';
    if (!segments.length) return null;
    profileType = 'Fediverse Profile';
  } else {
    return null;
  }

  const idParam = parsed.searchParams.get('id') || parsed.searchParams.get('phone') || '';
  const vParam =
    platform === 'YouTube' && (lowerPath === '/watch' || matchHost('youtu.be'))
      ? parsed.searchParams.get('v') || (matchHost('youtu.be') ? segments[0] || '' : '')
      : '';

  if (
    segments.length >= 2 &&
    !['/p/', '/reel/', '/tv/', '/groups/', '/pages/', '/events/', '/watch', '/playlist', '/video'].some((p) =>
      lowerPath.includes(p)
    ) &&
    /^(about|posts|reels|videos|photos|reviews|community|featured|streams|shorts|media|likes|with_replies|playlists|channels)$/i.test(
      segments[segments.length - 1]
    )
  ) {
    parsed.pathname = `/${segments.slice(0, -1).join('/')}`;
  }
  const canonicalUrl = parsed.toString();
  const cleanSegments = parsed.pathname.split('/').filter(Boolean);
  const cleanLowerPath = (parsed.pathname || '/').toLowerCase();

  const canonicalDedupeHost =
    platform === 'X (Twitter)'
      ? 'x.com'
      : platform === 'Facebook'
      ? 'facebook.com'
      : platform === 'LinkedIn'
      ? 'linkedin.com'
      : platform === 'Instagram'
      ? 'instagram.com'
      : platform === 'YouTube'
      ? 'youtube.com'
      : platform === 'Threads'
      ? 'threads.net'
      : platform === 'Telegram'
      ? 't.me'
      : host;

  let dedupePath = cleanLowerPath;
  if (platform === 'YouTube' && matchHost('youtu.be') && vParam) {
    dedupePath = '/watch';
  } else if (
    platform === 'LinkedIn' &&
    (cleanLowerPath.startsWith('/company/') ||
      cleanLowerPath.startsWith('/in/') ||
      cleanLowerPath.startsWith('/school/') ||
      cleanLowerPath.startsWith('/showcase/')) &&
    cleanSegments.length >= 3
  ) {
    dedupePath = `/${cleanSegments[0]}/${cleanSegments[1]}`.toLowerCase();
  }

  const queryKey = idParam ? `?id=${idParam}` : vParam ? `?v=${vParam}` : '';
  const dedupeKey = `${platform}|${canonicalDedupeHost}|${dedupePath}${queryKey}`;

  return {
    platform,
    profileUrl: canonicalUrl,
    profileType,
    dedupeKey,
    needsRedirectCheck: matchHost('fb.me') || matchHost('lnkd.in') || matchHost('instagr.am') || matchHost('pin.it'),
  };
}

function isThirdPartyVendorNoise(profileUrl, targetHostname, sourceZone) {
  try {
    const u = new URL(profileUrl);
    const segs = u.pathname.split('/').filter(Boolean).map((s) => s.replace(/^@/, '').toLowerCase());
    const handle =
      segs[0] === 'company' || segs[0] === 'in' || segs[0] === 'channel' || segs[0] === 'user' || segs[0] === 'c'
        ? segs[1] || ''
        : segs[0] || '';
    if (!handle) return false;
    const cleanTarget = String(targetHostname || '').toLowerCase().replace(/^www\./, '');
    if (VENDOR_NOISE_HANDLES.has(handle) && !cleanTarget.includes(handle.replace(/(?:site|dotcom|inc)$/, ''))) {
      return true;
    }
    if (sourceZone === 'Hydration / Script' && (handle === 'sharer' || handle === 'intent' || handle === 'widgets')) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function normalizeSocialUrlForDedupe(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  const detected = detectSocialPlatformAndType(s);
  if (detected?.dedupeKey) return detected.dedupeKey;
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    stripTrackingFromSocialUrl(u);
    return `${u.hostname.toLowerCase().replace(/^www\./, '')}${u.pathname.toLowerCase()}${u.search.toLowerCase()}`;
  } catch {
    return s.toLowerCase().replace(/\/+$/, '');
  }
}

export function deduplicateSocialProfiles(profiles) {
  const rows = profiles || [];
  const sitesWithReal = new Set();
  for (const r of rows) {
    if (!isNotFoundSocialItem(r)) {
      sitesWithReal.add(deriveWebsiteHost(r).toLowerCase());
    }
  }
  const seenKeys = new Set();
  const unique = [];
  let removed = 0;

  for (const r of rows) {
    const siteKey = deriveWebsiteHost(r).toLowerCase();
    if (isNotFoundSocialItem(r)) {
      if (sitesWithReal.has(siteKey) || seenKeys.has(`nf::${siteKey}`)) {
        removed++;
        continue;
      }
      seenKeys.add(`nf::${siteKey}`);
      unique.push(r);
      continue;
    }
    const urlKey = r.dedupeKey || normalizeSocialUrlForDedupe(r.profileUrl);
    const fullKey = `${siteKey}::${urlKey}`;
    if (seenKeys.has(fullKey) || (urlKey && seenKeys.has(`global::${urlKey}`))) {
      removed++;
      continue;
    }
    seenKeys.add(fullKey);
    if (urlKey) seenKeys.add(`global::${urlKey}`);
    unique.push(r);
  }
  return { unique, removed };
}

export function isSameSiteDomain(candidateHost, targetHost) {
  const c = String(candidateHost || '').toLowerCase().replace(/^www\./, '');
  const t = String(targetHost || '').toLowerCase().replace(/^www\./, '');
  return c === t || c.endsWith(`.${t}`);
}

export function isAllowedByRobots(urlStr, disallowedPaths = []) {
  if (!disallowedPaths || !disallowedPaths.length) return true;
  try {
    const u = new URL(urlStr);
    const fullPath = `${u.pathname}${u.search}`;
    for (const rule of disallowedPaths) {
      if (!rule || rule === '') continue;
      if (rule === '/') return false;
      if (fullPath.startsWith(rule)) return false;
    }
    return true;
  } catch {
    return true;
  }
}

export function extractLinksAndSocialsFromHtml(html, pageUrl, targetHostname) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html || '', 'text/html');
  const socialCandidates = [];
  const seenCandidates = new Set();
  const internalLinks = [];
  const seenInternal = new Set();

  const pushSocialCandidate = (raw, sourceZone, hintRel = '') => {
    if (!raw) return;
    const unwrapped = unwrapSocialRedirectOrWidgetUrl(raw);
    if (!unwrapped) return;
    let abs = '';
    try {
      if (/^whatsapp:/i.test(unwrapped)) {
        abs = unwrapped;
      } else {
        abs = new URL(unwrapped, pageUrl).toString();
      }
    } catch {
      return;
    }
    const key = `${abs}|${sourceZone}`;
    if (!seenCandidates.has(key)) {
      seenCandidates.add(key);
      socialCandidates.push({ rawUrl: abs, sourceZone, hintRel });
    }
  };

  doc.querySelectorAll('a[href], area[href]').forEach((el) => {
    const href = (el.getAttribute('href') || '').trim();
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('javascript:')) {
      return;
    }

    const relVal = (el.getAttribute('rel') || '').toLowerCase();
    const inChrome = Boolean(el.closest('header, nav, footer'));
    const zone = el.closest('footer')
      ? 'Footer'
      : el.closest('header, nav')
      ? 'Header / Nav'
      : 'Page Content';

    if (/^whatsapp:/i.test(href)) {
      pushSocialCandidate(href, zone);
      return;
    }

    const unwrapped = unwrapSocialRedirectOrWidgetUrl(href);
    let resolved;
    try {
      resolved = new URL(unwrapped, pageUrl);
    } catch {
      return;
    }
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return;
    resolved.hash = '';
    const absStr = resolved.toString();

    const socialInfo = detectSocialPlatformAndType(absStr, relVal.includes('me') ? 'me' : '');
    if (socialInfo) {
      pushSocialCandidate(absStr, zone, relVal.includes('me') ? 'me' : '');
      return;
    }

    if (isSameSiteDomain(resolved.hostname, targetHostname)) {
      if (SKIP_EXTENSIONS.test(resolved.pathname)) return;
      if (LOW_SIGNAL_INTERNAL_PATH_RE.test(resolved.pathname)) return;
      if (/[?&](?:page|paged|sort|filter|utm_)=/i.test(resolved.search)) return;
      if (!seenInternal.has(absStr)) {
        seenInternal.add(absStr);
        const anchorText = (el.textContent || '').trim();
        const isHighPriority =
          inChrome ||
          PRIORITY_PATH_RE.test(resolved.pathname) ||
          PRIORITY_PATH_RE.test(anchorText);
        internalLinks.push({ url: absStr, priority: isHighPriority ? 1 : 0 });
      }
    }
  });

  // <link rel="me">
  doc.querySelectorAll('link[rel~="me"][href]').forEach((el) => {
    const href = (el.getAttribute('href') || '').trim();
    if (href) pushSocialCandidate(href, 'Link rel=me', 'me');
  });

  // Check data-* attributes often used by JS components
  doc.querySelectorAll('[data-href], [data-url], [data-link], [data-social], [data-target]').forEach((el) => {
    const raw = (
      el.getAttribute('data-href') ||
      el.getAttribute('data-url') ||
      el.getAttribute('data-link') ||
      el.getAttribute('data-social') ||
      el.getAttribute('data-target') ||
      ''
    ).trim();
    if (raw) pushSocialCandidate(raw, 'Attribute');
  });

  // Check iframes
  doc.querySelectorAll('iframe[src]').forEach((el) => {
    const src = (el.getAttribute('src') || '').trim();
    if (src) pushSocialCandidate(src, 'Embedded Frame');
  });

  // Check JSON-LD sameAs arrays
  doc.querySelectorAll('script[type="application/ld+json"]').forEach((sc) => {
    try {
      const data = JSON.parse(sc.textContent || '');
      const stack = [data];
      while (stack.length) {
        const cur = stack.pop();
        if (!cur || typeof cur !== 'object') continue;
        if (Array.isArray(cur)) {
          cur.forEach((item) => stack.push(item));
          continue;
        }
        if (Array.isArray(cur.sameAs)) {
          cur.sameAs.forEach((u) => typeof u === 'string' && pushSocialCandidate(u, 'JSON-LD sameAs'));
        } else if (typeof cur.sameAs === 'string') {
          pushSocialCandidate(cur.sameAs, 'JSON-LD sameAs');
        }
        Object.values(cur).forEach((v) => {
          if (v && typeof v === 'object') stack.push(v);
        });
      }
    } catch {
      // ignore malformed JSON-LD
    }
  });

  // Meta tags (twitter:site, twitter:creator, og:see_also, article:publisher)
  const twSite = doc.querySelector('meta[name="twitter:site"], meta[property="twitter:site"]')?.getAttribute('content')?.trim();
  if (twSite && /^@?[A-Za-z0-9_]{1,30}$/.test(twSite)) {
    pushSocialCandidate(`https://x.com/${twSite.replace(/^@/, '')}`, 'Meta Tag');
  }
  const twCreator = doc.querySelector('meta[name="twitter:creator"], meta[property="twitter:creator"]')?.getAttribute('content')?.trim();
  if (twCreator && /^@?[A-Za-z0-9_]{1,30}$/.test(twCreator)) {
    pushSocialCandidate(`https://x.com/${twCreator.replace(/^@/, '')}`, 'Meta Tag');
  }
  doc.querySelectorAll('meta[property="og:see_also"], meta[property="article:publisher"], meta[property="article:author"]').forEach((m) => {
    const content = (m.getAttribute('content') || '').trim();
    if (content && /^https?:\/\//i.test(content)) pushSocialCandidate(content, 'Meta Tag');
  });

  // Deep scan raw HTML + hydration scripts (catches escaped URLs like https:\/\/... or https:\u002F\u002F...)
  const rawHtml = String(html || '');
  for (const m of rawHtml.matchAll(SOCIAL_ESCAPE_URL_RE)) {
    if (m[0]) pushSocialCandidate(m[0], 'Hydration / Script');
  }

  const zoneRank = {
    'JSON-LD sameAs': 6,
    'Link rel=me': 6,
    'Footer': 5,
    'Header / Nav': 5,
    'Meta Tag': 4,
    'Page Content': 3,
    'Attribute': 2,
    'Embedded Frame': 1,
    'Hydration / Script': 0,
  };
  socialCandidates.sort((a, b) => (zoneRank[b.sourceZone] ?? 1) - (zoneRank[a.sourceZone] ?? 1));
  internalLinks.sort((a, b) => b.priority - a.priority);

  const priorityInternalLinks = internalLinks.filter((x) => x.priority > 0).map((x) => x.url);
  const generalInternalLinks = internalLinks.filter((x) => x.priority === 0).map((x) => x.url);

  return {
    socialCandidates,
    priorityInternalLinks,
    generalInternalLinks,
    internalLinks: internalLinks.map((x) => x.url),
    totalDiscoveredOnPage: socialCandidates.length + internalLinks.length,
  };
}

export async function runSocialWebsiteScan({
  startUrl,
  maxPages = Number.POSITIVE_INFINITY,
  maxDepth = 1,
  concurrency = 3,
  autoRemoveDuplicates = true,
  resolveRedirects = true,
  respectRobots = true,
  fetchRobots,
  fetchPageHtml,
  fetchDynamicHtml,
  discoverFallback,
  traceRedirect,
  onProgress,
  getControlState,
}) {
  const effectiveMaxPages = Number.isFinite(maxPages) && maxPages > 0 ? maxPages : (maxDepth >= 2 ? 40 : 24);
  const valid = validateTargetWebsiteUrl(startUrl);
  const isBrandQuery = !valid.valid || !valid.url || !valid.origin || !valid.hostname;
  const cleanRawTarget = String(startUrl || '').trim();
  if (isBrandQuery && !cleanRawTarget) {
    throw new Error(valid.error || 'Please enter a website URL or brand name to scan.');
  }

  const targetOrigin = valid.origin || '';
  const targetHostname = (valid.hostname || cleanRawTarget).replace(/^www\./i, '');
  const initialStartUrl = valid.url || cleanRawTarget;

  const visited = new Set();
  const queued = new Set();
  const queue = [];
  if (!isBrandQuery && valid.url) {
    queued.add(valid.url);
    queue.push({ url: valid.url, depth: 0, priority: 1 });
  }

  const profilesByDedupeKey = new Map();
  const rawProfilesList = [];
  let duplicatesRemoved = 0;
  let pagesScanned = 0;
  let linksDiscovered = 0;
  const scanLogs = [];
  let disallowedPaths = [];
  let robotsFound = false;

  const getAllProfiles = () =>
    autoRemoveDuplicates ? Array.from(profilesByDedupeKey.values()) : rawProfilesList;

  const recordCandidateProfile = async (
    rawCandUrl,
    sourcePageUrl,
    sourceZone,
    hintRel = '',
    statusOverride = ''
  ) => {
    let info = detectSocialPlatformAndType(rawCandUrl, hintRel);
    if (!info) return false;
    if (isThirdPartyVendorNoise(info.profileUrl, targetHostname, sourceZone)) return false;
    let verificationStatus = statusOverride || 'Extracted (Public Link)';

    if (resolveRedirects && traceRedirect && info.needsRedirectCheck) {
      try {
        const tr = await traceRedirect(rawCandUrl);
        if (tr && tr.finalUrl && tr.finalUrl !== rawCandUrl) {
          const resolvedInfo = detectSocialPlatformAndType(tr.finalUrl, hintRel);
          if (resolvedInfo && !isThirdPartyVendorNoise(resolvedInfo.profileUrl, targetHostname, sourceZone)) {
            info = resolvedInfo;
            verificationStatus = 'Redirect Resolved';
          }
        }
      } catch {
        // keep original URL gracefully
      }
    }

    if (autoRemoveDuplicates && profilesByDedupeKey.has(info.dedupeKey)) {
      duplicatesRemoved++;
      return false;
    }

    const item = {
      id: `sp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      sourceWebsite: targetHostname,
      platform: info.platform,
      profileUrl: info.profileUrl,
      profileType: info.profileType,
      sourcePageUrl,
      sourceZone,
      verificationStatus,
      dedupeKey: info.dedupeKey,
      collectedAt: new Date().toISOString(),
    };
    if (autoRemoveDuplicates) {
      profilesByDedupeKey.set(info.dedupeKey, item);
    } else {
      rawProfilesList.push(item);
    }
    return true;
  };

  if (!isBrandQuery && respectRobots && fetchRobots && valid.url) {
    try {
      const rob = await Promise.race([
        fetchRobots(valid.url),
        new Promise((r) => setTimeout(() => r(null), 3000)),
      ]);
      robotsFound = Boolean(rob && rob.found);
      disallowedPaths = Array.isArray(rob && rob.disallowedPaths) ? rob.disallowedPaths : [];
    } catch {
      disallowedPaths = [];
    }
  }

  const emitProgress = (currentPageUrl = '') => {
    if (!onProgress) return;
    onProgress({
      pagesScanned,
      maxPages,
      queuedCount: queue.length,
      linksDiscovered,
      uniqueProfiles: getAllProfiles().length,
      duplicatesRemoved,
      currentPageUrl,
      robotsFound,
      disallowedCount: disallowedPaths.length,
      profiles: [...getAllProfiles()],
      scanLogs: [...scanLogs],
    });
  };

  const waitWhilePaused = async () => {
    while (getControlState && getControlState() === 'paused') {
      await new Promise((r) => setTimeout(r, 200));
    }
  };

  emitProgress(initialStartUrl);

  const enqueueUrl = (u, depth, priority = 0) => {
    if (!u || visited.has(u) || queued.has(u)) return;
    if (queued.size >= effectiveMaxPages * 3) return;
    queued.add(u);
    queue.push({ url: u, depth, priority });
  };

  if (!isBrandQuery && queue.length > 0 && fetchPageHtml) {
    const workerCount = Math.max(3, Math.min(6, Number(concurrency) || 3));
    let activeWorkers = 0;

    async function processNext() {
      while (true) {
        await waitWhilePaused();
        if (getControlState && getControlState() === 'stopped') break;
        if (pagesScanned >= effectiveMaxPages) break;

        const nextItem = queue.shift();
        if (!nextItem) {
          if (activeWorkers === 0) break;
          await new Promise((r) => setTimeout(r, 60));
          continue;
        }
        if (visited.has(nextItem.url)) continue;

        if (nextItem.depth >= 1 && !nextItem.priority && getAllProfiles().length >= 3 && pagesScanned >= 8) {
          continue;
        }

        if (respectRobots && !isAllowedByRobots(nextItem.url, disallowedPaths)) {
          visited.add(nextItem.url);
          scanLogs.push({ url: nextItem.url, status: 'Skipped (robots.txt)', found: 0 });
          emitProgress(nextItem.url);
          continue;
        }

        visited.add(nextItem.url);
        pagesScanned++;
        activeWorkers++;
        emitProgress(nextItem.url);

        try {
          let pageRes = null;
          try {
            pageRes = await fetchPageHtml(nextItem.url);
          } catch (err) {
            if (nextItem.depth === 0) {
              try {
                const parsed0 = new URL(nextItem.url);
                parsed0.hostname = parsed0.hostname.startsWith('www.')
                  ? parsed0.hostname.slice(4)
                  : `www.${parsed0.hostname}`;
                const altRes = await fetchPageHtml(parsed0.toString());
                if (altRes && (!altRes.status || altRes.status < 400)) {
                  pageRes = altRes;
                }
              } catch {
                // ignore alt-host retry
              }
            }
            if (!pageRes) {
              scanLogs.push({
                url: nextItem.url,
                status: `Error: ${err && err.message ? err.message : 'Fetch failed'}`,
                found: 0,
              });
              emitProgress(nextItem.url);
              continue;
            }
          }

          let htmlToParse = (pageRes && pageRes.html) || '';
          let finalPageUrl = (pageRes && pageRes.finalUrl) || nextItem.url;
          let statusLabel = pageRes && pageRes.status ? `Scanned (${pageRes.status})` : 'Scanned (200)';

          const blockedOrError =
            !pageRes ||
            pageRes.ok === false ||
            (pageRes.status && pageRes.status >= 400) ||
            Boolean(pageRes.challengeBlocked);

          if (blockedOrError && fetchDynamicHtml && pagesScanned === 1) {
            try {
              const dyn = await fetchDynamicHtml(nextItem.url);
              if (dyn && dyn.ok && dyn.html) {
                htmlToParse = dyn.html;
                finalPageUrl = dyn.finalUrl || finalPageUrl;
                statusLabel = 'Scanned (Dynamic DOM)';
              }
            } catch {
              // keep original state
            }
          }

          if (!htmlToParse && blockedOrError) {
            scanLogs.push({
              url: nextItem.url,
              status: pageRes && pageRes.status ? `Blocked / HTTP ${pageRes.status}` : (pageRes?.error || 'Inaccessible'),
              found: 0,
            });
            if (nextItem.depth === 0 && maxDepth >= 1 && targetOrigin) {
              for (const sub of ['/contact', '/contact-us', '/about', '/about-us', '/connect', '/social']) {
                enqueueUrl(`${targetOrigin}${sub}`, 1, 1);
              }
            }
            emitProgress(nextItem.url);
            continue;
          }

          let finalHost = '';
          try {
            finalHost = new URL(finalPageUrl).hostname;
          } catch {
            finalHost = '';
          }
          if (isParkingOrRegistrarHost(finalHost)) {
            visited.add(finalPageUrl);
            scanLogs.push({
              url: finalPageUrl,
              status: `Ignored (Parked / Registrar domain: ${finalHost})`,
              found: 0,
            });
            emitProgress(nextItem.url);
            continue;
          }
          if (nextItem.depth > 0 && finalHost && !isSameSiteDomain(finalHost, targetHostname)) {
            visited.add(finalPageUrl);
            scanLogs.push({
              url: finalPageUrl,
              status: `Ignored (Off-domain redirect: ${finalHost})`,
              found: 0,
            });
            emitProgress(nextItem.url);
            continue;
          }

          visited.add(finalPageUrl);
          let extracted = extractLinksAndSocialsFromHtml(htmlToParse, finalPageUrl, targetHostname);

          if (
            pagesScanned === 1 &&
            htmlToParse.length < 4000 &&
            extracted.socialCandidates.length === 0 &&
            extracted.internalLinks.length === 0 &&
            fetchDynamicHtml
          ) {
            try {
              const dyn = await fetchDynamicHtml(finalPageUrl);
              if (dyn && dyn.ok && dyn.html && dyn.html.length > htmlToParse.length) {
                extracted = extractLinksAndSocialsFromHtml(dyn.html, dyn.finalUrl || finalPageUrl, targetHostname);
                statusLabel = 'Scanned (SPA DOM)';
              }
            } catch {
              // ignore
            }
          }

          linksDiscovered += extracted.totalDiscoveredOnPage;
          let pageSocialAdded = 0;

          for (const cand of extracted.socialCandidates) {
            if (getControlState && getControlState() === 'stopped') break;
            const added = await recordCandidateProfile(cand.rawUrl, finalPageUrl, cand.sourceZone, cand.hintRel);
            if (added) pageSocialAdded++;
          }

          scanLogs.push({
            url: finalPageUrl,
            status: statusLabel,
            found: pageSocialAdded,
          });

          if (nextItem.depth < maxDepth) {
            const pLinks = extracted.priorityInternalLinks || extracted.internalLinks;
            for (const intUrl of pLinks.slice(0, 18)) {
              enqueueUrl(intUrl, nextItem.depth + 1, 1);
            }
            if (getAllProfiles().length < 3) {
              const gLinks = extracted.generalInternalLinks || [];
              for (const gUrl of gLinks.slice(0, 6)) {
                enqueueUrl(gUrl, nextItem.depth + 1, 0);
              }
            }
            if (nextItem.depth === 0 && pLinks.length < 3 && targetOrigin) {
              for (const sub of ['/contact', '/contact-us', '/about', '/about-us', '/connect', '/social']) {
                enqueueUrl(`${targetOrigin}${sub}`, 1, 1);
              }
            }
          }

          emitProgress(finalPageUrl);
        } finally {
          activeWorkers--;
        }
      }
    }

    await Promise.all(Array.from({ length: workerCount }, () => processNext()));
  }

  // Fallback Discovery Engine: runs when direct crawl returned 0 profiles OR target is a Brand Name
  if (
    discoverFallback &&
    !(getControlState && getControlState() === 'stopped') &&
    (getAllProfiles().length === 0 || isBrandQuery)
  ) {
    emitProgress(isBrandQuery ? `Searching social profiles for "${cleanRawTarget}"...` : `${targetHostname} (Web Fallback)`);
    try {
      const fb = await discoverFallback(cleanRawTarget);
      if (fb && Array.isArray(fb.candidates) && fb.candidates.length > 0) {
        let fbAdded = 0;
        for (const c of fb.candidates) {
          if (getControlState && getControlState() === 'stopped') break;
          const added = await recordCandidateProfile(
            c.rawUrl,
            c.sourcePageUrl || fb.resolvedWebsite || initialStartUrl,
            c.sourceZone || 'Web Fallback',
            '',
            c.sourceZone && c.sourceZone.includes('Wikidata')
              ? 'Verified (Wikidata)'
              : 'Discovered (Web Fallback)'
          );
          if (added) fbAdded++;
        }
        if (fbAdded > 0 || isBrandQuery) {
          scanLogs.push({
            url: fb.resolvedWebsite || cleanRawTarget,
            status: 'Discovery Fallback (Search + Wikidata + Probes)',
            found: fbAdded,
          });
        }
        emitProgress(fb.resolvedWebsite || initialStartUrl);
      }
    } catch {
      // ignore fallback errors gracefully
    }
  }

  const finalStatus = getControlState && getControlState() === 'stopped' ? 'stopped' : 'completed';
  const rawFinalProfiles = getAllProfiles();
  if (rawFinalProfiles.length === 0 && finalStatus !== 'stopped') {
    scanLogs.push({
      url: initialStartUrl,
      status: 'Not Found (0 verified social profiles)',
      found: 0,
    });
  }
  const finalProfiles =
    rawFinalProfiles.length > 0
      ? [...rawFinalProfiles]
      : finalStatus !== 'stopped'
      ? [createNotFoundSocialProfile(targetHostname, initialStartUrl)]
      : [];

  return {
    siteOrigin: targetOrigin,
    domain: targetHostname,
    startUrl: initialStartUrl,
    status: finalStatus,
    pagesScanned,
    linksDiscovered,
    duplicatesRemoved,
    robotsFound,
    disallowedCount: disallowedPaths.length,
    profiles: finalProfiles,
    scanLogs,
    scannedAt: new Date().toISOString(),
  };
}

function canonicalUrlTargetKey(urlStr) {
  try {
    const u = new URL(urlStr);
    const h = u.hostname.toLowerCase().replace(/^www\./, '');
    const p = u.pathname === '/' ? '' : u.pathname.replace(/\/+$/, '').toLowerCase();
    return `${h}${p}${u.search.toLowerCase()}`;
  } catch {
    return String(urlStr || '').toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, '');
  }
}

export function parseBulkWebsiteUrls(rawInput, maxTargets = Infinity) {
  const parts = String(rawInput || '')
    .split(/[\r\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const validTargets = [];
  const invalidInputs = [];
  const seenUrls = new Set();

  for (const raw of parts) {
    const res = validateTargetWebsiteUrl(raw);
    if (!res.valid) {
      invalidInputs.push({ input: raw, error: res.error || 'Invalid URL' });
      continue;
    }
    const key = canonicalUrlTargetKey(res.url);
    if (seenUrls.has(key)) continue;
    seenUrls.add(key);
    validTargets.push(res);
    if (validTargets.length >= maxTargets) break;
  }

  return { validTargets, invalidInputs };
}

export function parseBulkSocialTargets(rawInput, maxTargets = Infinity) {
  const parts = String(rawInput || '')
    .split(/[\r\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const targets = [];
  const blockedPrivateInputs = [];
  const seen = new Set();

  for (const raw of parts) {
    const res = validateTargetWebsiteUrl(raw);
    if (res.valid && res.url && res.origin && res.hostname) {
      const k = canonicalUrlTargetKey(res.url);
      if (seen.has(k)) continue;
      seen.add(k);
      targets.push({ rawInput: raw, url: res.url, origin: res.origin, hostname: res.hostname, isBrandQuery: false });
    } else if (/local|private addresses are blocked/i.test(res.error || '')) {
      blockedPrivateInputs.push({ input: raw, error: res.error || 'Blocked URL' });
    } else {
      const k = raw.replace(/\s+/g, ' ').trim().toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      targets.push({ rawInput: raw, url: raw, origin: '', hostname: raw, isBrandQuery: true });
    }
    if (targets.length >= maxTargets) break;
  }

  return { targets, blockedPrivateInputs };
}

export async function runBulkSocialWebsiteScan(options) {
  const {
    targetUrls,
    maxPages = Number.POSITIVE_INFINITY,
    maxDepth = 1,
    concurrency = 3,
    autoRemoveDuplicates = true,
    resolveRedirects = true,
    respectRobots = true,
    fetchRobots,
    fetchPageHtml,
    fetchDynamicHtml,
    discoverFallback,
    traceRedirect,
    onProgress,
    getControlState,
  } = options;

  const orderedSessions = new Array(targetUrls.length).fill(null);
  const liveProgressByIndex = new Map();
  let completedSitesCount = 0;

  const buildCombinedSnapshot = (activeDomain, activeUrl) => {
    const snapProfiles = [];
    const snapLogs = [];
    let pages = 0;
    let links = 0;
    let dupes = 0;
    let disallowed = 0;
    let robFound = false;

    for (let idx = 0; idx < targetUrls.length; idx++) {
      const done = orderedSessions[idx];
      if (done) {
        snapProfiles.push(...done.profiles);
        snapLogs.push(...done.scanLogs);
        pages += done.pagesScanned;
        links += done.linksDiscovered;
        dupes += done.duplicatesRemoved;
        if (done.robotsFound) robFound = true;
        disallowed += done.disallowedCount;
      } else {
        const live = liveProgressByIndex.get(idx);
        if (live) {
          snapProfiles.push(...live.profiles);
          snapLogs.push(...live.scanLogs);
          pages += live.pagesScanned;
          links += live.linksDiscovered;
          dupes += live.duplicatesRemoved;
          if (live.robotsFound) robFound = true;
          disallowed += live.disallowedCount;
        }
      }
    }

    return {
      siteIndex: Math.min(targetUrls.length, completedSitesCount + 1),
      totalSites: targetUrls.length,
      currentSiteDomain: activeDomain,
      pagesScanned: pages,
      maxPages: Number.isFinite(maxPages) ? targetUrls.length * maxPages : Number.POSITIVE_INFINITY,
      queuedCount: Math.max(0, targetUrls.length - completedSitesCount),
      linksDiscovered: links,
      uniqueProfiles: snapProfiles.filter((p) => !isNotFoundSocialItem(p)).length,
      duplicatesRemoved: dupes,
      currentPageUrl: activeUrl,
      robotsFound: robFound,
      disallowedCount: disallowed,
      profiles: snapProfiles,
      scanLogs: snapLogs,
    };
  };

  let cursor = 0;
  const siteWorkerCount = Math.min(targetUrls.length, Math.max(2, Math.min(4, Number(concurrency) || 3)));

  async function runSiteWorker() {
    while (true) {
      if (getControlState && getControlState() === 'stopped') break;
      const idx = cursor++;
      if (idx >= targetUrls.length) break;

      const targetUrl = targetUrls[idx];
      const targetInfo = validateTargetWebsiteUrl(targetUrl);
      const currentDomain = targetInfo.hostname || targetUrl;

      try {
        const siteResult = await runSocialWebsiteScan({
          startUrl: targetUrl,
          maxPages,
          maxDepth,
          concurrency: Math.max(2, Math.min(4, Number(concurrency) || 3)),
          autoRemoveDuplicates,
          resolveRedirects,
          respectRobots,
          fetchRobots,
          fetchPageHtml,
          fetchDynamicHtml,
          discoverFallback,
          traceRedirect,
          getControlState,
          onProgress: (prog) => {
            liveProgressByIndex.set(idx, prog);
            onProgress?.(buildCombinedSnapshot(currentDomain, prog.currentPageUrl));
          },
        });
        orderedSessions[idx] = siteResult;
      } catch (err) {
        const notFoundItem = createNotFoundSocialProfile(currentDomain, targetUrl);
        const errLog = {
          url: targetUrl,
          status: `Not Found (${err && err.message ? err.message : 'Scan failed'})`,
          found: 0,
        };
        orderedSessions[idx] = {
          siteOrigin: targetInfo.origin || '',
          domain: currentDomain,
          startUrl: targetUrl,
          status: 'completed',
          pagesScanned: 0,
          linksDiscovered: 0,
          duplicatesRemoved: 0,
          robotsFound: false,
          disallowedCount: 0,
          profiles: [notFoundItem],
          scanLogs: [errLog],
          scannedAt: new Date().toISOString(),
        };
      } finally {
        liveProgressByIndex.delete(idx);
        completedSitesCount++;
        onProgress?.(buildCombinedSnapshot(currentDomain, targetUrl));
      }
    }
  }

  await Promise.all(Array.from({ length: siteWorkerCount }, () => runSiteWorker()));

  const siteSessions = [];
  const combinedProfiles = [];
  const combinedLogs = [];
  let totalPagesScanned = 0;
  let totalLinksDiscovered = 0;
  let totalDuplicatesRemoved = 0;
  let anyRobotsFound = false;
  let totalDisallowedCount = 0;

  for (const s of orderedSessions) {
    if (!s) continue;
    siteSessions.push(s);
    combinedProfiles.push(...s.profiles);
    combinedLogs.push(...s.scanLogs);
    totalPagesScanned += s.pagesScanned;
    totalLinksDiscovered += s.linksDiscovered;
    totalDuplicatesRemoved += s.duplicatesRemoved;
    if (s.robotsFound) anyRobotsFound = true;
    totalDisallowedCount += s.disallowedCount;
  }

  const finalStatus = getControlState && getControlState() === 'stopped' ? 'stopped' : 'completed';
  const batchDomain =
    targetUrls.length === 1 && siteSessions[0]
      ? siteSessions[0].domain
      : `Bulk Scan (${siteSessions.length || targetUrls.length} websites)`;

  const combinedSession = {
    siteOrigin: siteSessions[0]?.siteOrigin || '',
    domain: batchDomain,
    startUrl: targetUrls.join('\n'),
    status: finalStatus,
    pagesScanned: totalPagesScanned,
    linksDiscovered: totalLinksDiscovered,
    duplicatesRemoved: totalDuplicatesRemoved,
    robotsFound: anyRobotsFound,
    disallowedCount: totalDisallowedCount,
    profiles: combinedProfiles,
    scanLogs: combinedLogs,
    scannedAt: new Date().toISOString(),
  };

  return { combinedSession, siteSessions };
}

export function deriveWebsiteHost(item) {
  const cleanHost = (val) => String(val || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '').replace(/^www\./i, '').toLowerCase();
  if (item.sourceWebsite) {
    const sw = String(item.sourceWebsite).trim();
    if (/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(sw.replace(/^https?:\/\//i, '').replace(/\/.*$/, ''))) {
      return cleanHost(sw);
    }
    return sw;
  }
  try {
    if (item.sourcePageUrl && /^https?:\/\//i.test(item.sourcePageUrl)) {
      return new URL(item.sourcePageUrl).hostname.replace(/^www\./i, '').toLowerCase();
    }
  } catch {
    // ignore
  }
  return item.sourcePageUrl || 'Unknown Website';
}

const COLUMNAR_CORE_PLATFORMS = ['LinkedIn', 'Facebook', 'Instagram', 'Twitter', 'YouTube'];

function normalizeSocialCategoryColumnName(rawPlatform) {
  const clean = String(rawPlatform || '').trim();
  if (!clean) return 'Other Social';
  if (/^(?:x\s*\(\s*twitter\s*\)|twitter\s*\/\s*x|x|twitter)$/i.test(clean)) {
    return 'Twitter';
  }
  return clean;
}

export function buildSocialColumnarMatrix(profiles) {
  const rows = profiles || [];
  if (!rows.length) {
    return { headers: ['Website', ...COLUMNAR_CORE_PLATFORMS], rows: [] };
  }

  const siteOrder = [];
  const siteDisplayByKey = new Map();
  const siteRealRows = new Map();

  for (const r of rows) {
    const site = deriveWebsiteHost(r);
    const siteKey = site.toLowerCase();
    if (!siteRealRows.has(siteKey)) {
      siteOrder.push(siteKey);
      siteDisplayByKey.set(siteKey, site);
      siteRealRows.set(siteKey, []);
    }
    if (!isNotFoundSocialItem(r)) {
      siteRealRows.get(siteKey).push(r);
    }
  }

  const allRealPlatforms = new Set();
  for (const r of rows) {
    if (isNotFoundSocialItem(r)) continue;
    allRealPlatforms.add(normalizeSocialCategoryColumnName(r.platform));
  }

  const knownExtraOrder = ALL_SOCIAL_PLATFORMS.map(normalizeSocialCategoryColumnName).filter(
    (c, idx, arr) => !COLUMNAR_CORE_PLATFORMS.includes(c) && arr.indexOf(c) === idx
  );
  const extraCols = [];
  for (const k of knownExtraOrder) {
    if (allRealPlatforms.has(k) && !extraCols.includes(k)) extraCols.push(k);
  }
  for (const k of allRealPlatforms) {
    if (!COLUMNAR_CORE_PLATFORMS.includes(k) && !extraCols.includes(k)) extraCols.push(k);
  }

  const platformHeaders = [...COLUMNAR_CORE_PLATFORMS, ...extraCols];
  const headers = ['Website', ...platformHeaders];
  const matrixRows = [];

  for (const siteKey of siteOrder) {
    const site = siteDisplayByKey.get(siteKey) || siteKey;
    const items = siteRealRows.get(siteKey) || [];
    const buckets = new Map();
    const seenBucketKeys = new Map();
    for (const h of platformHeaders) {
      buckets.set(h, []);
      seenBucketKeys.set(h, new Set());
    }

    let totalValid = 0;
    for (const r of items) {
      const col = normalizeSocialCategoryColumnName(r.platform);
      if (!buckets.has(col)) {
        buckets.set(col, []);
        seenBucketKeys.set(col, new Set());
      }
      const list = buckets.get(col);
      const seenSet = seenBucketKeys.get(col);
      const url = String(r.profileUrl || '').trim();
      if (url && url !== 'Not Found') {
        const dKey = normalizeSocialUrlForDedupe(url) || url.toLowerCase();
        if (!seenSet.has(dKey)) {
          seenSet.add(dKey);
          list.push(url);
          totalValid++;
        }
      }
    }

    if (totalValid === 0) {
      matrixRows.push([site, ...platformHeaders.map(() => 'Not Found')]);
    } else {
      matrixRows.push([site, ...platformHeaders.map((h) => (buckets.get(h) || []).join(' | '))]);
    }
  }

  return { headers, rows: matrixRows };
}

function escapeCsvCell(val) {
  const str = String(val === undefined || val === null ? '' : val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportSocialProfiles(profiles, format = 'csv') {
  const rows = profiles || [];
  if (format === 'json') {
    return JSON.stringify(
      rows.map((r) => ({
        website: deriveWebsiteHost(r),
        platform: r.platform,
        profileUrl: r.profileUrl,
        profileType: r.profileType,
        sourcePageUrl: r.sourcePageUrl,
        verificationStatus: r.verificationStatus,
      })),
      null,
      2
    );
  }
  if (format === 'txt') {
    return rows
      .map((r) =>
        isNotFoundSocialItem(r)
          ? `${deriveWebsiteHost(r)} | Not Found | Source: ${r.sourcePageUrl}`
          : `${deriveWebsiteHost(r)} | ${r.platform} | ${r.profileType} | ${r.profileUrl} | Source: ${r.sourcePageUrl} | ${r.verificationStatus}`
      )
      .join('\n');
  }
  if (format === 'excel-csv') {
    const { headers, rows: matrixRows } = buildSocialColumnarMatrix(rows);
    const lines = [
      headers.map(escapeCsvCell).join(','),
      ...matrixRows.map((row) => row.map(escapeCsvCell).join(',')),
    ];
    return `\uFEFF${lines.join('\n')}`;
  }
  const headers = ['Website', 'Platform Name', 'Profile URL', 'Profile Type', 'Source Page URL', 'Verification Status'];
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) =>
      [deriveWebsiteHost(r), r.platform, r.profileUrl, r.profileType, r.sourcePageUrl, r.verificationStatus]
        .map(escapeCsvCell)
        .join(',')
    ),
  ];
  return lines.join('\n');
}

export function importSocialProfilesFromText(rawText, parseCsvFn) {
  const trimmed = String(rawText || '').trim().replace(/^\uFEFF/, '');
  if (!trimmed) return [];

  let rawItems = [];
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed);
    rawItems = Array.isArray(parsed) ? parsed : (parsed.profiles || [parsed]);
  } else if (parseCsvFn) {
    const csv = parseCsvFn(trimmed);
    rawItems = csv.rows || [];
  } else {
    rawItems = trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((url) => ({ profileUrl: url }));
  }

  const out = [];
  for (const item of rawItems) {
    const candidateUrl =
      item.profileUrl || item['Profile URL'] || item.url || item.URL || '';
    const info = detectSocialPlatformAndType(candidateUrl);
    if (!info) continue;
    const srcPage = item.sourcePageUrl || item['Source Page URL'] || item.sourceUrl || 'Imported';
    let srcHost = item.sourceWebsite || item.website || item['Website'] || '';
    if (!srcHost && /^https?:\/\//i.test(srcPage)) {
      try { srcHost = new URL(srcPage).hostname; } catch { srcHost = ''; }
    }
    out.push({
      id: `sp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      sourceWebsite: srcHost || 'Imported',
      platform: item.platform || item['Platform Name'] || info.platform,
      profileUrl: info.profileUrl,
      profileType: item.profileType || item['Profile Type'] || info.profileType,
      sourcePageUrl: srcPage,
      sourceZone: 'Imported',
      verificationStatus: item.verificationStatus || item['Verification Status'] || 'Imported Record',
      dedupeKey: info.dedupeKey,
      collectedAt: item.collectedAt || new Date().toISOString(),
    });
  }
  return out;
}
