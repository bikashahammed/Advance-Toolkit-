/**
 * Social Profile Link Scanner & Organizer Engine (Web App)
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { parseCsvText } from './processors';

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

// Exact segment prefixes to filter platform utility/share/auth endpoints without dropping real handles (e.g. /trello, /travel, /sharepoint, /toshiba)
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

export interface SocialProfileItem {
  id: string;
  sourceWebsite?: string;
  platform: string;
  profileUrl: string;
  profileType: string;
  sourcePageUrl: string;
  sourceZone: string;
  verificationStatus: string;
  dedupeKey: string;
  collectedAt: string;
  isNotFound?: boolean;
}

export function isNotFoundSocialItem(item?: Partial<SocialProfileItem> | null): boolean {
  if (!item) return false;
  return Boolean(
    item.isNotFound ||
      item.verificationStatus === 'Not Found' ||
      item.profileUrl === 'Not Found' ||
      item.platform === 'Not Found'
  );
}

export function createNotFoundSocialProfile(
  sourceWebsite: string,
  sourcePageUrl: string
): SocialProfileItem {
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

function isParkingOrRegistrarHost(host: string): boolean {
  const clean = String(host || '').toLowerCase().replace(/^www\./, '');
  if (!clean) return false;
  if (SOCIAL_PARKING_HOSTS.has(clean)) return true;
  for (const p of SOCIAL_PARKING_HOSTS) {
    if (clean.endsWith(`.${p}`)) return true;
  }
  return false;
}

export interface SocialScanProgress {
  siteIndex?: number;
  totalSites?: number;
  currentSiteDomain?: string;
  pagesScanned: number;
  maxPages: number;
  queuedCount: number;
  linksDiscovered: number;
  uniqueProfiles: number;
  duplicatesRemoved: number;
  currentPageUrl: string;
  robotsFound: boolean;
  disallowedCount: number;
  profiles: SocialProfileItem[];
  scanLogs: Array<{ url: string; status: string; found: number }>;
}

export interface SocialSiteSession {
  siteOrigin: string;
  domain: string;
  startUrl: string;
  status: 'idle' | 'scanning' | 'paused' | 'stopped' | 'completed';
  pagesScanned: number;
  linksDiscovered: number;
  duplicatesRemoved: number;
  robotsFound: boolean;
  disallowedCount: number;
  profiles: SocialProfileItem[];
  scanLogs: Array<{ url: string; status: string; found: number }>;
  scannedAt: string;
}

function extractUrlTokenFromMessyText(rawInput: string): string {
  const s = String(rawInput || '').trim();
  if (!s) return '';
  const httpMatch = s.match(/https?:\/\/[^\s"'<>|;,]+/i);
  if (httpMatch?.[0]) return httpMatch[0].replace(/[.,;:!?)'"\]]+$/, '');
  const domMatch = s.match(/\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,14}(?:\/[^\s"'<>|;,]*)?/i);
  if (domMatch?.[0]) return domMatch[0].replace(/[.,;:!?)'"\]]+$/, '');
  return s;
}

export function validateTargetWebsiteUrl(rawInput: string): {
  valid: boolean;
  error?: string;
  url?: string;
  origin?: string;
  hostname?: string;
} {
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

function stripTrackingFromSocialUrl(u: URL): URL {
  const kept: Array<[string, string]> = [];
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

function unwrapSocialRedirectOrWidgetUrl(rawInput: string): string {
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
      return u.searchParams.get('u')!;
    }
    if (host === 'google.com' && lowerPath === '/url' && (u.searchParams.get('q') || u.searchParams.get('url'))) {
      return u.searchParams.get('q') || u.searchParams.get('url')!;
    }
    if (host === 'facebook.com' && lowerPath.startsWith('/plugins/') && u.searchParams.get('href')) {
      return u.searchParams.get('href')!;
    }
    if (host === 'linkedin.com' && lowerPath.startsWith('/redir/') && u.searchParams.get('url')) {
      return u.searchParams.get('url')!;
    }
    if ((host === 'twitter.com' || host === 'x.com') && lowerPath === '/intent/follow' && u.searchParams.get('screen_name')) {
      const handle = u.searchParams.get('screen_name')!.replace(/^@/, '');
      if (handle) return `https://x.com/${handle}`;
    }
  } catch {
    // ignore wrapper parse errors
  }
  return cleaned;
}

function hasRejectedSegmentPrefix(lowerPath: string): boolean {
  return REJECT_SEGMENT_PREFIXES.some(
    (prefix) => lowerPath === prefix || lowerPath.startsWith(`${prefix}/`)
  );
}

export function detectSocialPlatformAndType(
  rawUrl: string,
  hintRel?: string
): {
  platform: string;
  profileUrl: string;
  profileType: string;
  dedupeKey: string;
  needsRedirectCheck: boolean;
} | null {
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

  let parsed: URL;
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
  const matchHost = (d: string) => host === d || host.endsWith(`.${d}`);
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

function isThirdPartyVendorNoise(profileUrl: string, targetHostname: string, sourceZone: string): boolean {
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

export function normalizeSocialUrlForDedupe(rawUrl: string): string {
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

export function deduplicateSocialProfiles(profiles: SocialProfileItem[]): {
  unique: SocialProfileItem[];
  removed: number;
} {
  const rows = profiles || [];
  const sitesWithReal = new Set<string>();
  for (const r of rows) {
    if (!isNotFoundSocialItem(r)) {
      sitesWithReal.add(deriveWebsiteHost(r).toLowerCase());
    }
  }
  const seenKeys = new Set<string>();
  const unique: SocialProfileItem[] = [];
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

export function isSameSiteDomain(candidateHost: string, targetHost: string): boolean {
  const c = String(candidateHost || '').toLowerCase().replace(/^www\./, '');
  const t = String(targetHost || '').toLowerCase().replace(/^www\./, '');
  return c === t || c.endsWith(`.${t}`);
}

export function isAllowedByRobots(urlStr: string, disallowedPaths: string[] = []): boolean {
  if (!disallowedPaths.length) return true;
  try {
    const u = new URL(urlStr);
    const fullPath = `${u.pathname}${u.search}`;
    for (const rule of disallowedPaths) {
      if (!rule) continue;
      if (rule === '/') return false;
      if (fullPath.startsWith(rule)) return false;
    }
    return true;
  } catch {
    return true;
  }
}

export function extractLinksAndSocialsFromHtml(html: string, pageUrl: string, targetHostname: string) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html || '', 'text/html');
  const socialCandidates: Array<{ rawUrl: string; sourceZone: string; hintRel?: string }> = [];
  const seenCandidates = new Set<string>();
  const internalLinks: Array<{ url: string; priority: number }> = [];
  const seenInternal = new Set<string>();

  const pushSocialCandidate = (raw: string, sourceZone: string, hintRel?: string) => {
    if (!raw) return;
    const unwrapped = unwrapSocialRedirectOrWidgetUrl(raw);
    if (!unwrapped) return;
    let abs = '';
    try {
      abs = /^whatsapp:/i.test(unwrapped) ? unwrapped : new URL(unwrapped, pageUrl).toString();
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
    let resolved: URL;
    try {
      resolved = new URL(unwrapped, pageUrl);
    } catch {
      return;
    }
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return;
    resolved.hash = '';
    const absStr = resolved.toString();

    if (detectSocialPlatformAndType(absStr, relVal.includes('me') ? 'me' : undefined)) {
      pushSocialCandidate(absStr, zone, relVal.includes('me') ? 'me' : undefined);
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
          inChrome || PRIORITY_PATH_RE.test(resolved.pathname) || PRIORITY_PATH_RE.test(anchorText);
        internalLinks.push({ url: absStr, priority: isHighPriority ? 1 : 0 });
      }
    }
  });

  // Check <link rel="me">
  doc.querySelectorAll('link[rel~="me"][href]').forEach((el) => {
    const href = (el.getAttribute('href') || '').trim();
    if (href) pushSocialCandidate(href, 'Link rel=me', 'me');
  });

  // Check data-* attributes often used by JS icon bars and cards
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

  // Check iframes (Facebook Page Plugins, YouTube/Vimeo embeds)
  doc.querySelectorAll('iframe[src]').forEach((el) => {
    const src = (el.getAttribute('src') || '').trim();
    if (src) pushSocialCandidate(src, 'Embedded Frame');
  });

  // Check JSON-LD sameAs arrays & social fields
  doc.querySelectorAll('script[type="application/ld+json"]').forEach((sc) => {
    try {
      const data = JSON.parse(sc.textContent || '');
      const stack: unknown[] = [data];
      while (stack.length) {
        const cur = stack.pop();
        if (!cur || typeof cur !== 'object') continue;
        if (Array.isArray(cur)) {
          cur.forEach((item) => stack.push(item));
          continue;
        }
        const rec = cur as Record<string, unknown>;
        if (Array.isArray(rec.sameAs)) {
          rec.sameAs.forEach((u) => typeof u === 'string' && pushSocialCandidate(u, 'JSON-LD sameAs'));
        } else if (typeof rec.sameAs === 'string') {
          pushSocialCandidate(rec.sameAs, 'JSON-LD sameAs');
        }
        Object.values(rec).forEach((v) => {
          if (v && typeof v === 'object') stack.push(v);
        });
      }
    } catch {
      // ignore malformed JSON-LD
    }
  });

  // Check meta tags (twitter:site, twitter:creator, og:see_also, article:publisher)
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

  // Deep scan raw HTML + Next/Nuxt/Shopify/Wix/Elementor hydration scripts (catches escaped URLs like https:\/\/... or https:\u002F\u002F...)
  const rawHtml = String(html || '');
  for (const m of rawHtml.matchAll(SOCIAL_ESCAPE_URL_RE)) {
    if (m[0]) pushSocialCandidate(m[0], 'Hydration / Script');
  }

  const zoneRank: Record<string, number> = {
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

export interface SocialDiscoveryFallbackResult {
  resolvedWebsite?: string;
  internalLinks?: string[];
  candidates: Array<{ rawUrl: string; sourceZone?: string; sourcePageUrl?: string }>;
}

export async function runSocialWebsiteScan(options: {
  startUrl: string;
  maxPages?: number;
  maxDepth?: number;
  concurrency?: number;
  autoRemoveDuplicates?: boolean;
  resolveRedirects?: boolean;
  respectRobots?: boolean;
  fetchDynamicHtml?: (url: string) => Promise<{ ok: boolean; html?: string; finalUrl?: string } | null>;
  discoverFallback?: (target: string) => Promise<SocialDiscoveryFallbackResult | null>;
  onProgress?: (prog: SocialScanProgress) => void;
  getControlState?: () => 'scanning' | 'paused' | 'stopped';
}): Promise<SocialSiteSession> {
  const {
    startUrl,
    maxPages = Number.POSITIVE_INFINITY,
    maxDepth = 1,
    concurrency = 3,
    autoRemoveDuplicates = true,
    resolveRedirects = true,
    respectRobots = true,
    fetchDynamicHtml,
    discoverFallback,
    onProgress,
    getControlState,
  } = options;

  const effectiveMaxPages = Number.isFinite(maxPages) && maxPages > 0 ? maxPages : (maxDepth >= 2 ? 40 : 24);
  const valid = validateTargetWebsiteUrl(startUrl);
  const isBrandQuery = !valid.valid || !valid.url || !valid.origin || !valid.hostname;
  const cleanRawTarget = String(startUrl || '').trim();

  if (isBrandQuery && !cleanRawTarget) {
    throw new Error(valid.error || 'Invalid URL or company name.');
  }

  const targetOrigin = valid.origin || '';
  const targetHostname = (valid.hostname || cleanRawTarget).replace(/^www\./i, '');
  const initialStartUrl = valid.url || cleanRawTarget;

  const visited = new Set<string>();
  const queued = new Set<string>();
  const queue: Array<{ url: string; depth: number; priority?: number }> = [];
  if (!isBrandQuery && valid.url) {
    queued.add(valid.url);
    queue.push({ url: valid.url, depth: 0, priority: 1 });
  }

  const profilesByKey = new Map<string, SocialProfileItem>();
  const rawProfilesList: SocialProfileItem[] = [];
  let duplicatesRemoved = 0;
  let pagesScanned = 0;
  let linksDiscovered = 0;
  const scanLogs: Array<{ url: string; status: string; found: number }> = [];
  let disallowedPaths: string[] = [];
  let robotsFound = false;

  const getAllProfiles = () =>
    autoRemoveDuplicates ? Array.from(profilesByKey.values()) : rawProfilesList;

  const recordCandidateProfile = async (
    rawCandUrl: string,
    sourcePageUrl: string,
    sourceZone: string,
    hintRel?: string,
    statusOverride?: string
  ): Promise<boolean> => {
    let info = detectSocialPlatformAndType(rawCandUrl, hintRel);
    if (!info) return false;
    if (isThirdPartyVendorNoise(info.profileUrl, targetHostname, sourceZone)) return false;
    let verificationStatus = statusOverride || 'Extracted (Public Link)';

    if (resolveRedirects && info.needsRedirectCheck) {
      try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 4500);
        const trResp = await fetch('/api/trace-redirect', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: rawCandUrl }),
          signal: ctrl.signal,
        });
        clearTimeout(t);
        const tr = await trResp.json();
        if (tr.ok && tr.finalUrl && tr.finalUrl !== rawCandUrl) {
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

    if (autoRemoveDuplicates && profilesByKey.has(info.dedupeKey)) {
      duplicatesRemoved++;
      return false;
    }

    const item: SocialProfileItem = {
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
      profilesByKey.set(info.dedupeKey, item);
    } else {
      rawProfilesList.push(item);
    }
    return true;
  };

  if (!isBrandQuery && respectRobots && valid.url) {
    try {
      const rCtrl = new AbortController();
      const rTimer = setTimeout(() => rCtrl.abort(), 3000);
      const r = await fetch(`/api/robots-txt?url=${encodeURIComponent(valid.url)}`, { signal: rCtrl.signal });
      clearTimeout(rTimer);
      const j = await r.json();
      robotsFound = Boolean(j.found);
      disallowedPaths = Array.isArray(j.disallowedPaths) ? j.disallowedPaths : [];
    } catch {
      disallowedPaths = [];
    }
  }

  const emitProgress = (currentPageUrl = '') => {
    onProgress?.({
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
    while (getControlState?.() === 'paused') {
      await new Promise((r) => setTimeout(r, 200));
    }
  };

  emitProgress(initialStartUrl);

  const enqueueUrl = (u: string, depth: number, priority = 0) => {
    if (!u || visited.has(u) || queued.has(u)) return;
    if (queued.size >= effectiveMaxPages * 3) return;
    queued.add(u);
    queue.push({ url: u, depth, priority });
  };

  const inspectPage = async (urlToFetch: string) => {
    const pCtrl = new AbortController();
    const pTimer = setTimeout(() => pCtrl.abort(), 14000);
    try {
      const resp = await fetch('/api/inspect-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: urlToFetch }),
        signal: pCtrl.signal,
      });
      return (await resp.json()) as {
        ok: boolean;
        status: number;
        finalUrl: string;
        html: string;
        challengeBlocked?: boolean;
        error?: string;
      };
    } finally {
      clearTimeout(pTimer);
    }
  };

  if (!isBrandQuery && queue.length > 0) {
    const workerCount = Math.max(3, Math.min(6, Number(concurrency) || 3));
    let activeWorkers = 0;

    async function worker() {
      while (true) {
        await waitWhilePaused();
        if (getControlState?.() === 'stopped') break;
        if (pagesScanned >= effectiveMaxPages) break;

        const item = queue.shift();
        if (!item) {
          if (activeWorkers === 0) break;
          await new Promise((r) => setTimeout(r, 60));
          continue;
        }
        if (visited.has(item.url)) continue;

        // Skip low-priority archive/general pages once we already found solid social profiles
        if (item.depth >= 1 && !item.priority && getAllProfiles().length >= 3 && pagesScanned >= 8) {
          continue;
        }

        if (respectRobots && !isAllowedByRobots(item.url, disallowedPaths)) {
          visited.add(item.url);
          scanLogs.push({ url: item.url, status: 'Skipped (robots.txt)', found: 0 });
          emitProgress(item.url);
          continue;
        }

        visited.add(item.url);
        pagesScanned++;
        activeWorkers++;
        emitProgress(item.url);

        try {
          let pageRes: {
            ok: boolean;
            status: number;
            finalUrl: string;
            html: string;
            challengeBlocked?: boolean;
            error?: string;
          } | null = null;

          try {
            pageRes = await inspectPage(item.url);
          } catch (err) {
            if (item.depth === 0) {
              try {
                const parsed0 = new URL(item.url);
                const altHost = parsed0.hostname.startsWith('www.')
                  ? parsed0.hostname.slice(4)
                  : `www.${parsed0.hostname}`;
                parsed0.hostname = altHost;
                const altRes = await inspectPage(parsed0.toString());
                if (altRes?.ok && altRes.status < 400) {
                  pageRes = altRes;
                }
              } catch {
                // ignore alt-host retry
              }
            }
            if (!pageRes) {
              scanLogs.push({
                url: item.url,
                status: `Error: ${err instanceof Error ? err.message : 'Fetch failed'}`,
                found: 0,
              });
              emitProgress(item.url);
              continue;
            }
          }

          let htmlToParse = pageRes?.html || '';
          let finalPageUrl = pageRes?.finalUrl || item.url;
          let statusLabel = pageRes?.status ? `Scanned (${pageRes.status})` : 'Scanned';

          if ((!pageRes || !pageRes.ok || pageRes.status >= 400 || pageRes.challengeBlocked) && fetchDynamicHtml) {
            try {
              const dyn = await fetchDynamicHtml(item.url);
              if (dyn?.ok && dyn.html) {
                htmlToParse = dyn.html;
                finalPageUrl = dyn.finalUrl || finalPageUrl;
                statusLabel = 'Scanned (Dynamic DOM)';
              }
            } catch {
              // keep original state
            }
          }

          if (!htmlToParse && (!pageRes || !pageRes.ok || pageRes.status >= 400)) {
            scanLogs.push({
              url: item.url,
              status: pageRes?.status ? `Blocked / HTTP ${pageRes.status}` : (pageRes?.error || 'Inaccessible'),
              found: 0,
            });
            if (item.depth === 0 && maxDepth >= 1 && targetOrigin) {
              for (const sub of ['/contact', '/contact-us', '/about', '/about-us', '/connect', '/social']) {
                enqueueUrl(`${targetOrigin}${sub}`, 1, 1);
              }
            }
            emitProgress(item.url);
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
            emitProgress(item.url);
            continue;
          }
          if (item.depth > 0 && finalHost && !isSameSiteDomain(finalHost, targetHostname)) {
            visited.add(finalPageUrl);
            scanLogs.push({
              url: finalPageUrl,
              status: `Ignored (Off-domain redirect: ${finalHost})`,
              found: 0,
            });
            emitProgress(item.url);
            continue;
          }

          visited.add(finalPageUrl);
          let extracted = extractLinksAndSocialsFromHtml(htmlToParse, finalPageUrl, targetHostname);

          if (
            extracted.socialCandidates.length === 0 &&
            extracted.internalLinks.length < 2 &&
            fetchDynamicHtml
          ) {
            try {
              const dyn = await fetchDynamicHtml(finalPageUrl);
              if (dyn?.ok && dyn.html && dyn.html.length > htmlToParse.length) {
                extracted = extractLinksAndSocialsFromHtml(dyn.html, dyn.finalUrl || finalPageUrl, targetHostname);
                statusLabel = 'Scanned (SPA DOM)';
              }
            } catch {
              // ignore
            }
          }

          linksDiscovered += extracted.totalDiscoveredOnPage;
          let pageAdded = 0;

          for (const cand of extracted.socialCandidates) {
            if (getControlState?.() === 'stopped') break;
            const added = await recordCandidateProfile(cand.rawUrl, finalPageUrl, cand.sourceZone, cand.hintRel);
            if (added) pageAdded++;
          }

          scanLogs.push({
            url: finalPageUrl,
            status: statusLabel,
            found: pageAdded,
          });

          if (item.depth < maxDepth) {
            const pLinks = extracted.priorityInternalLinks || extracted.internalLinks;
            for (const intUrl of pLinks.slice(0, 18)) {
              enqueueUrl(intUrl, item.depth + 1, 1);
            }
            if (getAllProfiles().length < 3) {
              const gLinks = extracted.generalInternalLinks || [];
              for (const gUrl of gLinks.slice(0, 6)) {
                enqueueUrl(gUrl, item.depth + 1, 0);
              }
            }
            if (item.depth === 0 && pLinks.length < 3 && targetOrigin) {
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

    await Promise.all(Array.from({ length: workerCount }, () => worker()));
  }

  // Fallback Discovery Engine: runs when direct site crawl returned 0 profiles OR target is a Brand Name
  const runDefaultServerDiscovery = async (target: string): Promise<SocialDiscoveryFallbackResult | null> => {
    try {
      const r = await fetch('/api/social-discover-fallback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target }),
      });
      if (!r.ok) return null;
      return (await r.json()) as SocialDiscoveryFallbackResult;
    } catch {
      return null;
    }
  };

  if (
    getControlState?.() !== 'stopped' &&
    (getAllProfiles().length === 0 || isBrandQuery)
  ) {
    emitProgress(isBrandQuery ? `Searching social profiles for "${cleanRawTarget}"...` : `${targetHostname} (Web Fallback)`);
    const discoveryFn = discoverFallback || runDefaultServerDiscovery;
    const fb = await discoveryFn(cleanRawTarget);
    if (fb && Array.isArray(fb.candidates) && fb.candidates.length > 0) {
      let fbAdded = 0;
      for (const c of fb.candidates) {
        if (getControlState?.() === 'stopped') break;
        const added = await recordCandidateProfile(
          c.rawUrl,
          c.sourcePageUrl || fb.resolvedWebsite || initialStartUrl,
          c.sourceZone || 'Web Fallback',
          undefined,
          c.sourceZone?.includes('Wikidata')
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
  }

  const finalStatus = getControlState?.() === 'stopped' ? 'stopped' : 'completed';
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

function canonicalUrlTargetKey(urlStr: string): string {
  try {
    const u = new URL(urlStr);
    const h = u.hostname.toLowerCase().replace(/^www\./, '');
    const p = u.pathname === '/' ? '' : u.pathname.replace(/\/+$/, '').toLowerCase();
    return `${h}${p}${u.search.toLowerCase()}`;
  } catch {
    return urlStr.toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, '');
  }
}

export function parseBulkWebsiteUrls(rawInput: string, maxTargets = Infinity): {
  validTargets: Array<{ url: string; origin: string; hostname: string }>;
  invalidInputs: Array<{ input: string; error: string }>;
} {
  const parts = String(rawInput || '')
    .split(/[\r\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const validTargets: Array<{ url: string; origin: string; hostname: string }> = [];
  const invalidInputs: Array<{ input: string; error: string }> = [];
  const seenUrls = new Set<string>();

  for (const raw of parts) {
    const res = validateTargetWebsiteUrl(raw);
    if (!res.valid || !res.url || !res.origin || !res.hostname) {
      invalidInputs.push({ input: raw, error: res.error || 'Invalid URL' });
      continue;
    }
    const key = canonicalUrlTargetKey(res.url);
    if (seenUrls.has(key)) continue;
    seenUrls.add(key);
    validTargets.push({ url: res.url, origin: res.origin, hostname: res.hostname });
    if (validTargets.length >= maxTargets) break;
  }

  return { validTargets, invalidInputs };
}

export function parseBulkSocialTargets(rawInput: string, maxTargets = Infinity): {
  targets: Array<{ rawInput: string; url: string; origin: string; hostname: string; isBrandQuery: boolean }>;
  blockedPrivateInputs: Array<{ input: string; error: string }>;
} {
  const parts = String(rawInput || '')
    .split(/[\r\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const targets: Array<{ rawInput: string; url: string; origin: string; hostname: string; isBrandQuery: boolean }> = [];
  const blockedPrivateInputs: Array<{ input: string; error: string }> = [];
  const seen = new Set<string>();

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
      // Plain company / brand name query
      const k = raw.replace(/\s+/g, ' ').trim().toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      targets.push({ rawInput: raw, url: raw, origin: '', hostname: raw, isBrandQuery: true });
    }
    if (targets.length >= maxTargets) break;
  }

  return { targets, blockedPrivateInputs };
}

export async function runBulkSocialWebsiteScan(options: {
  targetUrls: string[];
  maxPages?: number;
  maxDepth?: number;
  concurrency?: number;
  autoRemoveDuplicates?: boolean;
  resolveRedirects?: boolean;
  respectRobots?: boolean;
  fetchDynamicHtml?: (url: string) => Promise<{ ok: boolean; html?: string; finalUrl?: string } | null>;
  discoverFallback?: (target: string) => Promise<SocialDiscoveryFallbackResult | null>;
  onProgress?: (progress: SocialScanProgress) => void;
  getControlState?: () => 'scanning' | 'paused' | 'stopped';
}): Promise<{ combinedSession: SocialSiteSession; siteSessions: SocialSiteSession[] }> {
  const {
    targetUrls,
    maxPages = Number.POSITIVE_INFINITY,
    maxDepth = 1,
    concurrency = 3,
    autoRemoveDuplicates = true,
    resolveRedirects = true,
    respectRobots = true,
    fetchDynamicHtml,
    discoverFallback,
    onProgress,
    getControlState,
  } = options;

  const orderedSessions: Array<SocialSiteSession | null> = new Array(targetUrls.length).fill(null);
  const liveProgressByIndex = new Map<number, SocialScanProgress>();
  let completedSitesCount = 0;

  const buildCombinedSnapshot = (activeIndex: number, activeDomain: string, activeUrl: string): SocialScanProgress => {
    const snapProfiles: SocialProfileItem[] = [];
    const snapLogs: Array<{ url: string; status: string; found: number }> = [];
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
      if (getControlState?.() === 'stopped') break;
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
          fetchDynamicHtml,
          discoverFallback,
          getControlState,
          onProgress: (prog) => {
            liveProgressByIndex.set(idx, prog);
            onProgress?.(buildCombinedSnapshot(idx, currentDomain, prog.currentPageUrl));
          },
        });
        orderedSessions[idx] = siteResult;
      } catch (err) {
        const notFoundItem = createNotFoundSocialProfile(currentDomain, targetUrl);
        const errLog = {
          url: targetUrl,
          status: `Not Found (${err instanceof Error ? err.message : 'Scan failed'})`,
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
        onProgress?.(buildCombinedSnapshot(idx, currentDomain, targetUrl));
      }
    }
  }

  await Promise.all(Array.from({ length: siteWorkerCount }, () => runSiteWorker()));

  const siteSessions: SocialSiteSession[] = [];
  const combinedProfiles: SocialProfileItem[] = [];
  const combinedLogs: Array<{ url: string; status: string; found: number }> = [];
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

  const finalStatus = getControlState?.() === 'stopped' ? 'stopped' : 'completed';
  const batchDomain =
    targetUrls.length === 1 && siteSessions[0]
      ? siteSessions[0].domain
      : `Bulk Scan (${siteSessions.length || targetUrls.length} websites)`;

  const combinedSession: SocialSiteSession = {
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

export function deriveWebsiteHost(item: Pick<SocialProfileItem, 'sourceWebsite' | 'sourcePageUrl'>): string {
  const cleanHost = (val: string) => String(val || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '').replace(/^www\./i, '').toLowerCase();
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

function normalizeSocialCategoryColumnName(rawPlatform: string): string {
  const clean = String(rawPlatform || '').trim();
  if (!clean) return 'Other Social';
  if (/^(?:x\s*\(\s*twitter\s*\)|twitter\s*\/\s*x|x|twitter)$/i.test(clean)) {
    return 'Twitter';
  }
  return clean;
}

export function buildSocialColumnarMatrix(profiles: SocialProfileItem[]): {
  headers: string[];
  rows: string[][];
} {
  const rows = profiles || [];
  if (!rows.length) {
    return { headers: ['Website', ...COLUMNAR_CORE_PLATFORMS], rows: [] };
  }

  const siteOrder: string[] = [];
  const siteDisplayByKey = new Map<string, string>();
  const siteRealRows = new Map<string, SocialProfileItem[]>();

  for (const r of rows) {
    const site = deriveWebsiteHost(r);
    const siteKey = site.toLowerCase();
    if (!siteRealRows.has(siteKey)) {
      siteOrder.push(siteKey);
      siteDisplayByKey.set(siteKey, site);
      siteRealRows.set(siteKey, []);
    }
    if (!isNotFoundSocialItem(r)) {
      siteRealRows.get(siteKey)!.push(r);
    }
  }

  const allRealPlatforms = new Set<string>();
  for (const r of rows) {
    if (isNotFoundSocialItem(r)) continue;
    allRealPlatforms.add(normalizeSocialCategoryColumnName(r.platform));
  }

  const knownExtraOrder = ALL_SOCIAL_PLATFORMS.map(normalizeSocialCategoryColumnName).filter(
    (c, idx, arr) => !COLUMNAR_CORE_PLATFORMS.includes(c) && arr.indexOf(c) === idx
  );
  const extraCols: string[] = [];
  for (const k of knownExtraOrder) {
    if (allRealPlatforms.has(k) && !extraCols.includes(k)) extraCols.push(k);
  }
  for (const k of allRealPlatforms) {
    if (!COLUMNAR_CORE_PLATFORMS.includes(k) && !extraCols.includes(k)) extraCols.push(k);
  }

  const platformHeaders = [...COLUMNAR_CORE_PLATFORMS, ...extraCols];
  const headers = ['Website', ...platformHeaders];
  const matrixRows: string[][] = [];

  for (const siteKey of siteOrder) {
    const site = siteDisplayByKey.get(siteKey) || siteKey;
    const items = siteRealRows.get(siteKey) || [];
    const buckets = new Map<string, string[]>();
    const seenBucketKeys = new Map<string, Set<string>>();
    for (const h of platformHeaders) {
      buckets.set(h, []);
      seenBucketKeys.set(h, new Set<string>());
    }

    let totalValid = 0;
    for (const r of items) {
      const col = normalizeSocialCategoryColumnName(r.platform);
      if (!buckets.has(col)) {
        buckets.set(col, []);
        seenBucketKeys.set(col, new Set<string>());
      }
      const list = buckets.get(col)!;
      const seenSet = seenBucketKeys.get(col)!;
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

function escapeCsvCell(val: unknown): string {
  const str = String(val === undefined || val === null ? '' : val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportSocialProfiles(
  profiles: SocialProfileItem[],
  format: 'csv' | 'excel-csv' | 'json' | 'txt'
): string {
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

export function importSocialProfilesFromText(rawText: string): SocialProfileItem[] {
  const trimmed = String(rawText || '').trim().replace(/^\uFEFF/, '');
  if (!trimmed) return [];

  let rawItems: Array<Record<string, unknown>> = [];
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed);
    rawItems = Array.isArray(parsed) ? parsed : (parsed.profiles || [parsed]);
  } else {
    const csv = parseCsvText(trimmed);
    if (csv.rows.length > 0 && (csv.headers.includes('Profile URL') || csv.headers.includes('profileUrl') || csv.headers.includes('url'))) {
      rawItems = csv.rows;
    } else {
      rawItems = trimmed
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((url) => ({ profileUrl: url }));
    }
  }

  const out: SocialProfileItem[] = [];
  for (const item of rawItems) {
    const candidateUrl = String(item.profileUrl || item['Profile URL'] || item.url || item.URL || '');
    const info = detectSocialPlatformAndType(candidateUrl);
    if (!info) continue;
    const srcPage = String(item.sourcePageUrl || item['Source Page URL'] || item.sourceUrl || 'Imported');
    let srcHost = String(item.sourceWebsite || item.website || item['Website'] || '');
    if (!srcHost && /^https?:\/\//i.test(srcPage)) {
      try { srcHost = new URL(srcPage).hostname; } catch { srcHost = ''; }
    }
    out.push({
      id: `sp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      sourceWebsite: srcHost || 'Imported',
      platform: String(item.platform || item['Platform Name'] || info.platform),
      profileUrl: info.profileUrl,
      profileType: String(item.profileType || item['Profile Type'] || info.profileType),
      sourcePageUrl: srcPage,
      sourceZone: 'Imported',
      verificationStatus: String(item.verificationStatus || item['Verification Status'] || 'Imported Record'),
      dedupeKey: info.dedupeKey,
      collectedAt: String(item.collectedAt || new Date().toISOString()),
    });
  }
  return out;
}
