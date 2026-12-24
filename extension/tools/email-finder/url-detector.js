/**
 * Advance Toolkit — URL Detector Module
 * Detects valid public URLs from pasted text or user input safely.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

const EXCLUDED_SEARCH_ENGINE_HOSTS = new Set([
  'www.google.com',
  'google.com',
  'accounts.google.com',
  'support.google.com',
  'policies.google.com',
  'maps.google.com',
  'www.bing.com',
  'bing.com',
  'duckduckgo.com',
  'html.duckduckgo.com',
  'search.yahoo.com',
  'www.w3.org',
  'schema.org',
  'xmlns.com',
]);

export function isAllowedPublicResearchUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    if (!host || !host.includes('.')) return false;
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    const ext = u.pathname.toLowerCase().split('.').pop() || '';
    if (
      ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'ico', 'css', 'js', 'woff', 'woff2', 'pdf', 'zip', 'mp4', 'mp3'].includes(ext)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function normalizeInputUrl(raw) {
  let s = String(raw || '').trim();
  if (!s) return '';
  s = s.replace(/^[<([{"'`]+/, '').replace(/[>)\]}"'`.,;!?]+$/, '');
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

/**
 * Extracts public candidate website URLs from large pasted text while filtering search-engine chrome.
 */
export function detectPublicUrlsInText(text, explicitUrl = '', limit = 150) {
  const seen = new Set();
  const results = [];

  const addCandidate = (raw, fromExplicit = false) => {
    const clean = normalizeInputUrl(raw);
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
        selected: fromExplicit, // explicit user URL pre-selected; pasted URLs require explicit opt-in selection
        fromExplicit,
      });
    } catch {
      // ignore invalid URL
    }
  };

  if (explicitUrl) {
    addCandidate(explicitUrl, true);
  }

  const rawText = String(text || '');
  if (!rawText) return results;

  const lines = rawText.split(/\r?\n/);
  for (const rawLine of lines) {
    if (results.length >= limit) break;
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.includes('@')) continue;
    if (
      /^(?:https?:\/\/|www\.)[^\s<>"'`)\]]+$/i.test(trimmed) ||
      /^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d+)?(?:\/[^\s<>"'`)\]]*)?$/i.test(trimmed)
    ) {
      addCandidate(trimmed, true);
    }
  }

  const urlRegex = /https?:\/\/[^\s<>"'`)\]]+/gi;
  let match;
  while ((match = urlRegex.exec(rawText)) !== null) {
    addCandidate(match[0], false);
    if (results.length >= limit) break;
  }

  // Also detect standalone www. domains mentioned without protocol
  if (results.length < limit) {
    const wwwRegex = /(?:^|[\s(>])((?:www\.)[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s<>"'`)\]]*)?)/gi;
    while ((match = wwwRegex.exec(rawText)) !== null) {
      addCandidate(match[1], false);
      if (results.length >= limit) break;
    }
  }

  return results;
}
