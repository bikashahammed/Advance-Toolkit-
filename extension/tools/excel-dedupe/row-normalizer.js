/**
 * Advance Toolkit — Row Normalizer & Column Detector Module
 * Canonicalizes Website URLs & Phone Numbers strictly for duplicate comparison without mutating exported cells.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

const MULTI_TENANT_PATH_HOSTS = new Set([
  'facebook.com',
  'fb.com',
  'linkedin.com',
  'instagram.com',
  'twitter.com',
  'x.com',
  'youtube.com',
  'tiktok.com',
  'yelp.com',
  'pinterest.com',
  'plus.google.com',
  'maps.google.com',
  'google.com',
  'bbb.org',
  'yellowpages.com',
  'trustpilot.com',
  'glassdoor.com',
]);

export function normalizeCellForComparison(rawValue, options = {}) {
  const {
    trimWhitespace = true,
    caseSensitive = true,
    consistentEmptyCells = true,
  } = options;

  let val = rawValue === undefined || rawValue === null ? '' : String(rawValue);

  if (consistentEmptyCells && !val.trim()) {
    return '';
  }

  if (trimWhitespace) {
    val = val.trim();
  }

  if (!caseSensitive) {
    val = val.toLowerCase();
  }

  return val;
}

export function normalizeWebsiteUrlForDedupe(rawValue, options = {}) {
  const raw = String(rawValue ?? '').trim();
  if (!raw || /^(-|n\/?a|none|null|not\s*found)$/i.test(raw)) return '';

  const matchRootDomain = options.matchRootDomain !== false;
  let cleaned = raw.replace(/^[\s"'<(\[]+|[\s"'>)\],;]+$/g, '');
  if (!cleaned || cleaned.includes('@') && !/^https?:\/\//i.test(cleaned)) return '';

  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(cleaned) && !cleaned.startsWith('//')) {
    cleaned = 'https://' + cleaned;
  } else if (cleaned.startsWith('//')) {
    cleaned = 'https:' + cleaned;
  }

  try {
    const parsed = new URL(cleaned);
    let host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (!host || !host.includes('.')) return raw.toLowerCase();

    const isSocialOrDirectory =
      MULTI_TENANT_PATH_HOSTS.has(host) ||
      Array.from(MULTI_TENANT_PATH_HOSTS).some((d) => host.endsWith('.' + d));

    if (matchRootDomain && !isSocialOrDirectory) {
      return host;
    }

    let path = parsed.pathname.replace(/\/+$/, '');
    if (options.caseSensitive === false || true) {
      path = path.toLowerCase();
    }
    const cleanParams = new URLSearchParams();
    parsed.searchParams.forEach((v, k) => {
      if (!/^(utm_|fbclid|gclid|mc_cid|mc_eid|ref|source)$/i.test(k)) {
        cleanParams.append(k, v);
      }
    });
    const qs = cleanParams.toString();
    return `${host}${path}${qs ? '?' + qs.toLowerCase() : ''}`;
  } catch {
    return raw
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .replace(/\/+$/, '');
  }
}

export function normalizePhoneNumberForDedupe(rawValue) {
  const raw = String(rawValue ?? '').trim();
  if (!raw || /^(-|n\/?a|none|null|not\s*found)$/i.test(raw)) return '';

  let digits = raw.replace(/\D/g, '');
  if (digits.length < 7) {
    return raw.toLowerCase().replace(/\s+/g, '');
  }

  // Strip leading international 00 dialing prefix
  if (digits.startsWith('00') && digits.length > 10) {
    digits = digits.replace(/^00+/, '');
  }
  // Normalize US/Canada +1 11-digit numbers to 10-digit national form for comparison
  if (digits.length === 11 && digits.startsWith('1')) {
    digits = digits.slice(1);
  }
  // Normalize +880 13-digit Bangladesh numbers to 01... local 11-digit form
  if (digits.length === 13 && digits.startsWith('880')) {
    digits = '0' + digits.slice(3);
  }

  return digits;
}

export function detectWebsiteAndPhoneColumns(allRows, includeHeaderRow = true, options = {}) {
  const rows = Array.isArray(allRows) ? allRows : [];
  const header = includeHeaderRow && rows.length > 0 ? rows[0] : null;
  const dataSample = (header ? rows.slice(1, 30) : rows.slice(0, 30));
  const maxCols = rows.reduce((m, r) => Math.max(m, Array.isArray(r) ? r.length : 0), 0);

  let urlColIndex =
    Number.isInteger(options.websiteColIndex) && options.websiteColIndex >= 0 ? options.websiteColIndex : -1;
  let phoneColIndex =
    Number.isInteger(options.phoneColIndex) && options.phoneColIndex >= 0 ? options.phoneColIndex : -1;

  if (header) {
    if (urlColIndex < 0) {
      urlColIndex = header.findIndex((h) =>
        /^(web\s*site|website\s*url|website|site\s*url|url|domain|homepage|web)$/i.test(String(h || '').trim())
      );
      if (urlColIndex < 0) {
        urlColIndex = header.findIndex((h) => /website|web\s*url|domain|homepage|\burl\b/i.test(String(h || '')));
      }
    }
    if (phoneColIndex < 0) {
      phoneColIndex = header.findIndex(
        (h, idx) =>
          idx !== urlColIndex &&
          /^(phone|phone\s*number|tel|telephone|mobile|cell|contact\s*number|whatsapp)$/i.test(String(h || '').trim())
      );
      if (phoneColIndex < 0) {
        phoneColIndex = header.findIndex(
          (h, idx) => idx !== urlColIndex && /phone|\btel\b|mobile|cell|whatsapp/i.test(String(h || ''))
        );
      }
    }
  }

  if (urlColIndex < 0 || phoneColIndex < 0) {
    const urlScores = new Array(maxCols).fill(0);
    const phoneScores = new Array(maxCols).fill(0);

    for (const row of dataSample) {
      for (let c = 0; c < maxCols; c++) {
        const val = String((row && row[c]) || '').trim();
        if (!val) continue;
        if (
          /^https?:\/\//i.test(val) ||
          /^www\./i.test(val) ||
          (!val.includes('@') && /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(\/|$)/i.test(val))
        ) {
          urlScores[c] += 2;
        }
        const digits = val.replace(/\D/g, '');
        if (/^[\s+()\-.\dx]+$/i.test(val) && digits.length >= 7 && digits.length <= 15) {
          phoneScores[c] += 2;
        }
      }
    }

    if (urlColIndex < 0) {
      let bestUrl = -1;
      let bestScore = 0;
      for (let c = 0; c < maxCols; c++) {
        if (c === phoneColIndex) continue;
        if (urlScores[c] > bestScore) {
          bestScore = urlScores[c];
          bestUrl = c;
        }
      }
      if (bestUrl >= 0) urlColIndex = bestUrl;
    }

    if (phoneColIndex < 0) {
      let bestPhone = -1;
      let bestScore = 0;
      for (let c = 0; c < maxCols; c++) {
        if (c === urlColIndex) continue;
        if (phoneScores[c] > bestScore) {
          bestScore = phoneScores[c];
          bestPhone = c;
        }
      }
      if (bestPhone >= 0) phoneColIndex = bestPhone;
    }
  }

  if (urlColIndex < 0) urlColIndex = phoneColIndex === 0 && maxCols > 1 ? 1 : 0;
  if (phoneColIndex < 0) phoneColIndex = urlColIndex === 1 && maxCols > 1 ? 0 : Math.min(1, Math.max(0, maxCols - 1));

  return {
    urlColIndex,
    phoneColIndex,
    urlHeader: header && header[urlColIndex] ? String(header[urlColIndex]) : `Column ${urlColIndex + 1}`,
    phoneHeader: header && header[phoneColIndex] ? String(header[phoneColIndex]) : `Column ${phoneColIndex + 1}`,
  };
}
