/**
 * Advance Toolkit — Email Parser Module
 * Standards-aware email pattern matching without pattern guessing.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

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

/**
 * Unmasks lightweight HTML / URL encodings before scanning raw text.
 */
export function prepareEmailScanText(rawText) {
  let s = String(rawText ?? '');
  if (!s) return '';
  s = s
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
  return s;
}

/**
 * Strictly validates normalized email syntax and filters asset/fragment false positives.
 */
export function isValidParsedEmail(candidate) {
  const email = String(candidate || '').trim().toLowerCase();
  if (!email || email.length > 254) return false;
  if (PLACEHOLDER_EMAILS.has(email)) return false;

  const atIndex = email.indexOf('@');
  if (atIndex <= 0 || atIndex !== email.lastIndexOf('@')) return false;

  const local = email.slice(0, atIndex);
  const domain = email.slice(atIndex + 1);

  if (!local || local.length > 64) return false;
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i.test(local)) return false;

  if (!domain || domain.length > 253) return false;
  if (domain.startsWith('.') || domain.endsWith('.') || domain.includes('..')) return false;
  if (!domain.includes('.')) return false;

  const labels = domain.split('.');
  if (labels.some((l) => !l || l.length > 63 || !/^[a-z0-9-]+$/i.test(l) || l.startsWith('-') || l.endsWith('-'))) {
    return false;
  }

  const tld = labels[labels.length - 1];
  if (tld.length < 2 || tld.length > 24 || /^\d+$/.test(tld)) return false;
  if (BLOCKED_ASSET_EXTENSIONS.has(tld)) return false;

  if (/^\d+(?:\.\d+)+$/.test(domain)) return false;
  if (/^2x\.|^3x\./i.test(domain)) return false;
  if (/^(u00[0-9a-f]{2}|x[0-9a-f]{2})/i.test(local) && domain === 'example.com') return false;

  return true;
}

const RAW_EMAIL_PATTERN =
  /(?:mailto:\s*)?([a-zA-Z0-9][a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]{0,63}@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+)/gi;

/**
 * Extracts raw email match objects from an arbitrary string.
 * Captures glued trailing tokens (e.g. @gmail.comread, @gmail.com.read) so the normalizer can strip suffixes cleanly.
 */
export function parseEmailsFromTextChunk(rawText) {
  const prepared = prepareEmailScanText(rawText);
  if (!prepared) return [];

  const matches = [];
  RAW_EMAIL_PATTERN.lastIndex = 0;
  let m;
  while ((m = RAW_EMAIL_PATTERN.exec(prepared)) !== null) {
    const full = m[0];
    const token = m[1];
    if (!token) continue;
    const isMailto = /^mailto:/i.test(full);
    matches.push({
      raw: token,
      isMailto,
      index: m.index,
    });
  }
  return matches;
}
