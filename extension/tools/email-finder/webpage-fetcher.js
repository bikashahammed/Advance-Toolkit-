/**
 * Advance Toolkit — Webpage Fetcher Module
 * Respects robots.txt, handles timeouts & retries cleanly, and detects CAPTCHA / auth / paywalls without bypassing them.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

const BLOCKED_BOT_OR_AUTH_RE =
  /captcha|g-recaptcha|hcaptcha|cf-challenge|challenge-platform|please verify you are a human|unusual traffic|access denied|403 forbidden|paywall|subscribe to read|sign in to continue|log in to view/i;

export function detectAccessRestriction(status, html, finalUrl = '') {
  if (status === 401 || status === 403 || status === 407 || status === 429 || status === 451) {
    return `Access restricted (HTTP ${status})`;
  }
  const u = String(finalUrl || '').toLowerCase();
  if (u.includes('/login') || u.includes('/signin') || u.includes('accounts.google.com') || u.includes('cf_chl')) {
    return 'Authentication or security challenge required';
  }
  const sample = String(html || '').slice(0, 12000);
  if (sample.length < 4500 && BLOCKED_BOT_OR_AUTH_RE.test(sample)) {
    return 'Blocked by CAPTCHA, paywall, or access protection';
  }
  if (/cf-browser-verification|Just a moment\.\.\./i.test(sample) && sample.length < 25000) {
    return 'Protected by anti-bot challenge';
  }
  return '';
}

export function isRobotsAllowedPath(disallowedPaths, targetUrl) {
  if (!Array.isArray(disallowedPaths) || !disallowedPaths.length) return true;
  try {
    const pathname = new URL(targetUrl).pathname || '/';
    for (const rule of disallowedPaths) {
      const cleanRule = String(rule || '').trim();
      if (!cleanRule || cleanRule === '#') continue;
      if (cleanRule === '/') return false;
      const prefix = cleanRule.replace(/\*.*$/, '');
      if (prefix && pathname.startsWith(prefix)) return false;
    }
    return true;
  } catch {
    return true;
  }
}

/**
 * Fetches a public webpage safely using an injected transport (extension worker or web API).
 */
export async function fetchPublicWebpageSafe(url, options = {}) {
  const { fetchPageFn, checkRobotsFn, robotsCache, retries = 1 } = options;
  if (typeof fetchPageFn !== 'function') {
    throw new Error('No webpage fetch adapter provided.');
  }

  let origin = '';
  try {
    origin = new URL(url).origin;
  } catch {
    return { ok: false, skipped: true, reason: 'Invalid URL' };
  }

  // Respect robots.txt
  if (typeof checkRobotsFn === 'function' && origin) {
    let disallowed = robotsCache ? robotsCache.get(origin) : undefined;
    if (disallowed === undefined) {
      try {
        disallowed = await checkRobotsFn(origin);
      } catch {
        disallowed = [];
      }
      if (robotsCache) robotsCache.set(origin, disallowed);
    }
    if (!isRobotsAllowedPath(disallowed, url)) {
      return { ok: false, skipped: true, reason: 'Disallowed by robots.txt' };
    }
  }

  let lastErr = '';
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const resp = await fetchPageFn(url);
      if (!resp || !resp.ok) {
        lastErr = (resp && resp.error) || 'Fetch failed';
        if (resp && resp.restricted) {
          return { ok: false, skipped: true, reason: lastErr };
        }
        continue;
      }
      const restriction = detectAccessRestriction(resp.status || 200, resp.html || '', resp.finalUrl || url);
      if (restriction) {
        return { ok: false, skipped: true, reason: restriction };
      }
      return {
        ok: true,
        status: resp.status || 200,
        finalUrl: resp.finalUrl || url,
        html: String(resp.html || ''),
      };
    } catch (err) {
      lastErr = err && err.message ? err.message : 'Request timed out';
    }
  }

  return { ok: false, skipped: false, reason: lastErr || 'Unable to fetch webpage' };
}
