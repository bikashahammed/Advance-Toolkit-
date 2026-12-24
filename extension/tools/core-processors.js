/**
 * Bikash Ultimate Research Toolkit - Core Processing Engines
 * Pure, deterministic processing utilities for Link, Website, Business, and Data tools.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { detectTechnologiesFromHtmlAndHeaders } from './advanced-crawlers.js';

const TRACKING_PARAMS = new Set([
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id',
  'fbclid', 'gclid', 'dclid', 'msclkid', 'mc_cid', 'mc_eid', 'yclid', '_hsenc',
  '_hsmi', 'igshid', 'si', 'ref_src', 'ref_url', 'spm', 'vero_id',
]);

export function cleanSingleUrl(rawUrl, options = { stripAllRef: false }) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return { original: trimmed, cleaned: '', valid: false, removedParams: [] };
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { original: trimmed, cleaned: trimmed, valid: false, removedParams: [] };
    }
    const removedParams = [];
    const keptEntries = [];
    for (const [k, v] of parsed.searchParams.entries()) {
      const lower = k.toLowerCase();
      const shouldStrip =
        TRACKING_PARAMS.has(lower) ||
        lower.startsWith('utm_') ||
        (options.stripAllRef && (lower === 'ref' || lower === 'source'));
      if (shouldStrip) {
        removedParams.push(k);
      } else {
        keptEntries.push([k, v]);
      }
    }
    parsed.search = '';
    keptEntries.sort((a, b) => a[0].localeCompare(b[0]));
    for (const [k, v] of keptEntries) {
      parsed.searchParams.append(k, v);
    }
    parsed.hostname = parsed.hostname.toLowerCase();
    if (parsed.pathname !== '/' && parsed.pathname.endsWith('/')) {
      parsed.pathname = parsed.pathname.slice(0, -1);
    }
    return {
      original: trimmed,
      cleaned: parsed.toString(),
      valid: true,
      removedParams,
    };
  } catch {
    return { original: trimmed, cleaned: trimmed, valid: false, removedParams: [] };
  }
}

export function deduplicateUrls(rawLines) {
  const lines = Array.isArray(rawLines)
    ? rawLines
    : String(rawLines || '').split(/\r?\n/);
  const seen = new Map();
  const duplicates = [];
  let totalValid = 0;
  let invalidCount = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const { cleaned, valid } = cleanSingleUrl(trimmed);
    if (!valid) {
      invalidCount++;
      continue;
    }
    totalValid++;
    const normKey = cleaned.toLowerCase();
    if (seen.has(normKey)) {
      duplicates.push({ original: trimmed, canonical: cleaned });
    } else {
      seen.set(normKey, cleaned);
    }
  }

  return {
    uniqueUrls: Array.from(seen.values()),
    duplicateCount: duplicates.length,
    totalValid,
    invalidCount,
    duplicates,
  };
}

export function parseHtmlForResearch(html, baseUrl = 'https://example.com', headers = {}) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html || '', 'text/html');
  let origin = '';
  try {
    origin = new URL(baseUrl).origin;
  } catch {
    origin = '';
  }

  const getMeta = (key) => {
    const el = doc.querySelector(`meta[name="${key}"], meta[property="${key}"]`);
    return el ? (el.getAttribute('content') || '').trim() : '';
  };

  const canonicalEl = doc.querySelector('link[rel="canonical"]');
  const canonicalUrl = canonicalEl ? (canonicalEl.getAttribute('href') || '').trim() : '';

  const unwrapHref = (rawHref) => {
    let h = String(rawHref || '').trim();
    if (!h || h.startsWith('javascript:') || h.startsWith('#')) return '';
    if (/^https?:\/\/\//i.test(h)) {
      h = h.replace(/^https?:\/\/\//i, '/');
    }
    let resolved = h;
    try {
      resolved = new URL(h, baseUrl).toString();
    } catch {
      return '';
    }
    try {
      const u = new URL(resolved);
      if (/referral\.aspx$/i.test(u.pathname)) {
        const target = u.searchParams.get('URL') || u.searchParams.get('url');
        if (target) {
          const cleanTarget = /^https?:\/\//i.test(target) ? target.trim() : `https://${target.trim()}`;
          return new URL(cleanTarget).toString();
        }
      }
    } catch {
      // keep resolved
    }
    return resolved;
  };

  const links = [];
  const seen = new Set();
  doc.querySelectorAll('a[href]').forEach((a) => {
    const resolved = unwrapHref(a.getAttribute('href') || '');
    if (!resolved || !/^(https?:|mailto:|tel:)/i.test(resolved)) return;
    const text = (a.textContent || '').replace(/\s+/g, ' ').trim() || '(no anchor text)';
    let type = 'external';
    try {
      if (origin && new URL(resolved).origin === origin) type = 'internal';
    } catch {
      type = 'external';
    }
    const key = `${resolved}::${text}`;
    if (!seen.has(key)) {
      seen.add(key);
      links.push({ text, url: resolved, type });
    }
  });

  const headings = [];
  doc.querySelectorAll('h1, h2, h3').forEach((h) => {
    const text = (h.textContent || '').replace(/\s+/g, ' ').trim();
    if (text) headings.push({ tag: h.tagName.toLowerCase(), text });
  });

  const emails = [];
  const phones = [];
  const socialLinks = [];
  const socialHosts = [
    'linkedin.com', 'lnkd.in', 'facebook.com', 'fb.com', 'fb.me', 'instagram.com', 'instagr.am',
    'youtube.com', 'youtu.be', 'x.com', 'twitter.com', 'github.com', 'tiktok.com', 'pinterest.com',
    'pin.it', 'threads.net', 'wa.me', 'whatsapp.com', 't.me', 'telegram.me', 'discord.gg',
    'discord.com', 'medium.com', 'reddit.com', 'dribbble.com', 'behance.net', 'snapchat.com',
    'vimeo.com', 'twitch.tv',
  ];

  const addEmail = (raw) => {
    const email = String(raw || '').replace(/^mailto:/i, '').split('?')[0].trim();
    if (
      email &&
      /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email) &&
      !/\.(png|jpg|jpeg|gif|svg|webp|css|js)$/i.test(email) &&
      !emails.some((e) => e.toLowerCase() === email.toLowerCase())
    ) {
      emails.push(email);
    }
  };

  const seenPhoneDigits = new Set();
  const addPhone = (raw) => {
    const cleaned = String(raw || '').replace(/^tel:/i, '').replace(/\s+/g, ' ').trim();
    if (!cleaned) return;
    if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(cleaned) || /^\d+\.\d+\.\d+/.test(cleaned)) return;
    const digits = cleaned.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) return;
    if (!seenPhoneDigits.has(digits)) {
      seenPhoneDigits.add(digits);
      phones.push(cleaned);
    }
  };

  const addSocial = (rawUrl) => {
    try {
      const u = new URL(rawUrl, baseUrl);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return;
      const h = u.hostname.toLowerCase();
      if (socialHosts.some((s) => h === s || h.endsWith('.' + s))) {
        const finalStr = u.toString();
        if (!socialLinks.includes(finalStr)) socialLinks.push(finalStr);
      }
    } catch {
      // ignore
    }
  };

  const decodeCfEmail = (hex) => {
    try {
      if (!hex || hex.length < 4 || !/^[0-9a-fA-F]+$/.test(hex)) return '';
      const key = parseInt(hex.slice(0, 2), 16);
      let out = '';
      for (let i = 2; i < hex.length; i += 2) {
        out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ key);
      }
      return out;
    } catch {
      return '';
    }
  };

  doc.querySelectorAll('[data-cfemail]').forEach((el) => {
    const decoded = decodeCfEmail(el.getAttribute('data-cfemail') || '');
    if (decoded) addEmail(decoded);
  });

  for (const l of links) {
    if (l.url.startsWith('mailto:')) {
      addEmail(l.url);
    } else if (l.url.startsWith('tel:')) {
      addPhone(l.url);
    } else {
      const cfMatch = l.url.match(/cdn-cgi\/l\/email-protection#([0-9a-fA-F]+)/i);
      if (cfMatch) {
        addEmail(decodeCfEmail(cfMatch[1]));
      }
      addSocial(l.url);
    }
  }

  const directoryHosts = [
    'bbb.org', 'yelp.com', 'yelp.ca', 'yelp.co.uk', 'trustpilot.com', 'trustpilot.co.uk',
    'tripadvisor.com', 'yellowpages.com', 'yp.com', 'angi.com', 'angieslist.com',
    'homeadvisor.com', 'houzz.com', 'glassdoor.com', 'indeed.com', 'crunchbase.com',
    'g2.com', 'capterra.com', 'mapquest.com', 'foursquare.com', 'wikipedia.org',
    'nextdoor.com', 'thumbtack.com', 'porch.com', 'buildzoom.com', 'manta.com',
    'chamberofcommerce.com', 'sitejabber.com', 'trustradius.com',
  ];

  const addSameAsUrl = (rawUrl) => {
    addSocial(rawUrl);
    try {
      const u = new URL(rawUrl, baseUrl);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return;
      const h = u.hostname.toLowerCase();
      if (directoryHosts.some((d) => h === d || h.endsWith('.' + d))) {
        const finalStr = u.toString();
        if (!links.some((l) => l.url === finalStr)) {
          links.push({
            text: h.replace(/^www\./, ''),
            url: finalStr,
            type: origin && u.origin === origin ? 'internal' : 'external',
          });
        }
      }
    } catch {
      // ignore
    }
  };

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
        if (typeof cur.email === 'string') addEmail(cur.email);
        if (typeof cur.telephone === 'string') addPhone(cur.telephone);
        if (Array.isArray(cur.sameAs)) {
          cur.sameAs.forEach((u) => typeof u === 'string' && addSameAsUrl(u));
        } else if (typeof cur.sameAs === 'string') {
          addSameAsUrl(cur.sameAs);
        }
        Object.values(cur).forEach((v) => {
          if (v && typeof v === 'object') stack.push(v);
        });
      }
    } catch {
      // ignore malformed JSON-LD
    }
  });

  const bodyClone = doc.body ? doc.body.cloneNode(true) : null;
  if (bodyClone) {
    bodyClone.querySelectorAll('script, style, noscript, svg').forEach((el) => el.remove());
  }
  const bodyText = (bodyClone ? bodyClone.textContent : (doc.body && doc.body.textContent) || '').replace(/\s+/g, ' ').trim();
  const emailMatches = bodyText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
  emailMatches.forEach(addEmail);
  const phoneMatches = bodyText.match(/(?:(?:\+|00)\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{2,4})[\s.-]?\d{3,4}[\s.-]?\d{3,4}(?:[\s.-]?\d{2,4})?/g) || [];
  phoneMatches.forEach(addPhone);

  const techIndicators = detectTechnologiesFromHtmlAndHeaders(html, headers || {});

  return {
    url: baseUrl,
    domain: origin ? new URL(origin).hostname : '',
    title: doc.title || '',
    canonicalUrl,
    metaDescription: getMeta('description') || getMeta('og:description'),
    ogTitle: getMeta('og:title'),
    headings,
    links,
    publicContacts: {
      emails,
      phones,
      socialLinks,
    },
    techIndicators,
  };
}

export function classifySocialUrl(rawUrl) {
  const cleaned = cleanSingleUrl(rawUrl);
  if (!cleaned.valid) return { valid: false, platform: 'Invalid', handle: '', url: rawUrl };
  try {
    const u = new URL(cleaned.cleaned);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    const parts = u.pathname.split('/').filter(Boolean);
    let platform = 'Other';
    let handle = parts[0] || '';

    if (host.includes('linkedin.com')) {
      platform = 'LinkedIn';
      handle = parts[1] ? `${parts[0]}/${parts[1]}` : parts[0] || '';
    } else if (host.includes('facebook.com') || host === 'fb.com') {
      platform = 'Facebook';
    } else if (host.includes('instagram.com')) {
      platform = 'Instagram';
    } else if (host.includes('youtube.com') || host === 'youtu.be') {
      platform = 'YouTube';
      handle = parts[0] || '';
    } else if (host === 'x.com' || host.includes('twitter.com')) {
      platform = 'X / Twitter';
    } else if (host.includes('github.com')) {
      platform = 'GitHub';
    }

    return {
      valid: true,
      platform,
      handle,
      url: cleaned.cleaned,
    };
  } catch {
    return { valid: false, platform: 'Invalid', handle: '', url: rawUrl };
  }
}

export function parseCsvText(csvText) {
  const text = String(csvText || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field.trim());
        field = '';
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && next === '\n') i++;
        row.push(field.trim());
        if (row.some((cell) => cell !== '')) {
          rows.push(row);
        }
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }
  row.push(field.trim());
  if (row.some((cell) => cell !== '')) {
    rows.push(row);
  }

  if (rows.length === 0) return { headers: [], rows: [] };
  const headers = rows[0];
  const dataRows = rows.slice(1).map((r) => {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h || `Column_${idx + 1}`] = r[idx] !== undefined ? r[idx] : '';
    });
    return obj;
  });

  return { headers, rows: dataRows };
}

export function exportRowsToCsv(records, columns) {
  const escape = (val) => {
    const str = String(val === undefined || val === null ? '' : val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const headerLine = columns.map(escape).join(',');
  const bodyLines = records.map((rec) =>
    columns.map((col) => {
      if (col === 'tags') return escape(Array.isArray(rec.tags) ? rec.tags.join('; ') : '');
      if (col in rec) return escape(rec[col]);
      if (rec.details && col in rec.details) return escape(rec.details[col]);
      return '';
    }).join(',')
  );
  return [headerLine, ...bodyLines].join('\n');
}

export function cleanSpreadsheetRows(rows, options = { trimWhitespace: true, removeBlanks: true, standardizeCase: 'none', dedupeByKey: '' }) {
  const cleaned = [];
  const seen = new Set();
  let removedBlanks = 0;
  let removedDuplicates = 0;
  const missingFieldWarnings = [];

  rows.forEach((row, idx) => {
    const entries = Object.entries(row);
    const allBlank = entries.every(([, v]) => String(v || '').trim() === '');
    if (options.removeBlanks && allBlank) {
      removedBlanks++;
      return;
    }

    const nextRow = {};
    const missing = [];
    for (const [k, v] of entries) {
      let str = String(v ?? '');
      if (options.trimWhitespace) {
        str = str.replace(/\s+/g, ' ').trim();
      }
      if (options.standardizeCase === 'title' && str && !/^https?:\/\//i.test(str)) {
        str = str.replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
      } else if (options.standardizeCase === 'lower') {
        str = str.toLowerCase();
      }
      if (!str) missing.push(k);
      nextRow[k] = str;
    }

    if (missing.length > 0) {
      missingFieldWarnings.push({ rowIndex: idx + 1, missingFields: missing });
    }

    if (options.dedupeByKey && options.dedupeByKey in nextRow) {
      const keyVal = String(nextRow[options.dedupeByKey] || '').toLowerCase().trim();
      if (keyVal) {
        if (seen.has(keyVal)) {
          removedDuplicates++;
          return;
        }
        seen.add(keyVal);
      }
    }

    cleaned.push(nextRow);
  });

  return {
    cleanedRows: cleaned,
    removedBlanks,
    removedDuplicates,
    missingFieldWarnings,
  };
}

export function formatDataValue(value, type, rule = 'standard') {
  const str = String(value || '').trim();
  if (!str) return '';
  if (type === 'url') {
    const c = cleanSingleUrl(str);
    return c.valid ? c.cleaned : str;
  }
  if (type === 'phone') {
    const digits = str.replace(/[^\d+]/g, '');
    if (rule === 'digits-only') return digits.replace(/^\+/, '');
    if (rule === 'e164') {
      const cleanDigits = digits.replace(/^\+/, '');
      return cleanDigits ? `+${cleanDigits}` : '';
    }
    if (digits.length === 10) {
      return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
    }
    return digits;
  }
  if (type === 'business') {
    return str
      .replace(/\s+/g, ' ')
      .replace(/\b(llc|inc|ltd|corp|co)\b\.?/gi, (m) => m.toUpperCase().replace('.', '') + '.')
      .replace(/\w\S*/g, (w) => (/^(LLC|INC|LTD|CORP|CO)\.?$/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()));
  }
  if (type === 'address') {
    return str.replace(/\s+/g, ' ').replace(/\b(st|ave|rd|blvd|dr|ln|ct)\b\.?/gi, (m) => m.charAt(0).toUpperCase() + m.slice(1).toLowerCase().replace('.', '') + '.');
  }
  return str;
}

export function validateWorkspaceRecord(rec) {
  const issues = [];
  if (!rec.title || !String(rec.title).trim()) {
    issues.push('Missing record title/name');
  }
  if (rec.url) {
    try {
      const u = new URL(rec.url);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') {
        issues.push('URL must start with http:// or https://');
      }
    } catch {
      issues.push('Invalid URL format');
    }
  } else {
    issues.push('Missing destination URL');
  }
  if (!rec.sourceUrl) {
    issues.push('Missing source URL attribution');
  }
  return {
    valid: issues.length === 0,
    issues,
  };
}

export function normalizePhoneForCopy(raw) {
  const str = String(raw || '').trim();
  const hadPlus = str.startsWith('+');
  let digits = str.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length === 13 && digits.startsWith('001')) {
    digits = digits.slice(2);
  }
  const keepPlus =
    hadPlus &&
    typeof document !== 'undefined' &&
    document.documentElement?.dataset?.stripPlusPhone === 'false';
  if (digits.length === 10) return keepPlus ? `+${digits}` : digits;
  if (digits.length === 11 && (digits.startsWith('1') || digits.startsWith('0'))) {
    return keepPlus ? `+${digits}` : digits;
  }
  return null;
}

export function normalizePhonesForCopy(phones) {
  const result = [];
  const seenExact = new Set();
  const coreTen = new Set();

  for (const entry of phones || []) {
    const parts = String(entry || '').split(/[|,;\r\n]+/);
    for (const part of parts) {
      const clean = normalizePhoneForCopy(part);
      if (!clean) continue;
      if (seenExact.has(clean)) continue;
      const unsigned = clean.replace(/^\+/, '');
      const tail10 = unsigned.length === 11 && unsigned.startsWith('1') ? unsigned.slice(1) : unsigned;
      if (unsigned.length === 11 && unsigned.startsWith('1') && coreTen.has(tail10)) continue;
      if (unsigned.length === 10 && coreTen.has(unsigned)) continue;
      seenExact.add(clean);
      seenExact.add(unsigned);
      coreTen.add(tail10);
      result.push(clean);
    }
  }
  return result;
}

export const CORE_SOCIAL_COLUMNS = ['Facebook', 'LinkedIn', 'Instagram', 'YouTube'];
export const EXTRA_SOCIAL_COLUMNS = [
  'X / Twitter', 'TikTok', 'Pinterest', 'Threads', 'WhatsApp', 'Telegram', 'GitHub', 'Other Social',
];
export const CORE_DIRECTORY_COLUMNS = ['BBB', 'Yelp', 'Trustpilot'];
export const EXTRA_DIRECTORY_COLUMNS = [
  'Google Maps', 'TripAdvisor', 'YellowPages', 'Angi', 'Houzz', 'Glassdoor', 'Indeed',
  'Crunchbase', 'G2', 'Capterra', 'Apple Maps', 'MapQuest', 'Foursquare', 'Wikipedia',
  'Nextdoor', 'Thumbtack', 'Porch', 'BuildZoom', 'Manta', 'Chamber of Commerce', 'SiteJabber', 'TrustRadius',
];

export function detectSocialPlatformColumn(rawUrl) {
  try {
    const u = new URL(rawUrl);
    const h = u.hostname.toLowerCase().replace(/^www\./, '');
    const matchHost = (d) => h === d || h.endsWith('.' + d);
    if (matchHost('facebook.com') || matchHost('fb.com') || matchHost('fb.me')) return 'Facebook';
    if (matchHost('linkedin.com') || matchHost('lnkd.in')) return 'LinkedIn';
    if (matchHost('instagram.com') || matchHost('instagr.am')) return 'Instagram';
    if (matchHost('youtube.com') || matchHost('youtu.be')) return 'YouTube';
    if (matchHost('x.com') || matchHost('twitter.com')) return 'X / Twitter';
    if (matchHost('tiktok.com')) return 'TikTok';
    if (matchHost('pinterest.com') || matchHost('pin.it')) return 'Pinterest';
    if (matchHost('threads.net')) return 'Threads';
    if (matchHost('wa.me') || matchHost('whatsapp.com')) return 'WhatsApp';
    if (matchHost('t.me') || matchHost('telegram.me')) return 'Telegram';
    if (matchHost('github.com')) return 'GitHub';
    if (['reddit.com', 'medium.com', 'discord.gg', 'discord.com', 'snapchat.com', 'vimeo.com', 'twitch.tv', 'dribbble.com', 'behance.net'].some(matchHost)) {
      return 'Other Social';
    }
    return null;
  } catch {
    return null;
  }
}

export function detectDirectoryPlatformColumn(rawUrl) {
  try {
    const u = new URL(rawUrl);
    const h = u.hostname.toLowerCase().replace(/^www\./, '');
    const full = `${h}${u.pathname.toLowerCase()}`;
    const matchHost = (d) => h === d || h.endsWith('.' + d);
    if (matchHost('bbb.org')) return 'BBB';
    if (matchHost('yelp.com') || matchHost('yelp.ca') || matchHost('yelp.co.uk') || matchHost('yelp.com.au')) return 'Yelp';
    if (matchHost('trustpilot.com') || matchHost('trustpilot.co.uk')) return 'Trustpilot';
    if (matchHost('g.page') || matchHost('maps.app.goo.gl') || full.startsWith('google.com/maps') || full.startsWith('maps.google.com') || full.startsWith('goo.gl/maps')) return 'Google Maps';
    if (h.includes('tripadvisor.')) return 'TripAdvisor';
    if (matchHost('yellowpages.com') || matchHost('yp.com')) return 'YellowPages';
    if (matchHost('angi.com') || matchHost('angieslist.com') || matchHost('homeadvisor.com')) return 'Angi';
    if (matchHost('houzz.com')) return 'Houzz';
    if (matchHost('glassdoor.com')) return 'Glassdoor';
    if (matchHost('indeed.com')) return 'Indeed';
    if (matchHost('crunchbase.com')) return 'Crunchbase';
    if (matchHost('g2.com')) return 'G2';
    if (matchHost('capterra.com')) return 'Capterra';
    if (matchHost('maps.apple.com')) return 'Apple Maps';
    if (matchHost('mapquest.com')) return 'MapQuest';
    if (matchHost('foursquare.com')) return 'Foursquare';
    if (matchHost('wikipedia.org')) return 'Wikipedia';
    if (matchHost('nextdoor.com')) return 'Nextdoor';
    if (matchHost('thumbtack.com')) return 'Thumbtack';
    if (matchHost('porch.com')) return 'Porch';
    if (matchHost('buildzoom.com')) return 'BuildZoom';
    if (matchHost('manta.com')) return 'Manta';
    if (matchHost('chamberofcommerce.com')) return 'Chamber of Commerce';
    if (matchHost('sitejabber.com')) return 'SiteJabber';
    if (matchHost('trustradius.com')) return 'TrustRadius';
    return null;
  } catch {
    return null;
  }
}

export function groupSocialUrlsByColumn(urls) {
  const map = {};
  for (const raw of urls || []) {
    const u = String(raw || '').trim();
    if (!u) continue;
    const col = detectSocialPlatformColumn(u) || 'Other Social';
    if (!map[col]) map[col] = [];
    if (!map[col].includes(u)) map[col].push(u);
  }
  return map;
}

export function groupWebsiteUrlsByColumn(urls, excludeSocial = true) {
  const directories = {};
  const otherLinks = [];
  for (const raw of urls || []) {
    const u = String(raw || '').trim();
    if (!u || !/^https?:/i.test(u)) continue;
    if (excludeSocial && detectSocialPlatformColumn(u)) continue;
    const dirCol = detectDirectoryPlatformColumn(u);
    if (dirCol) {
      if (!directories[dirCol]) directories[dirCol] = [];
      if (!directories[dirCol].includes(u)) directories[dirCol].push(u);
    } else {
      if (!otherLinks.includes(u)) otherLinks.push(u);
    }
  }
  return { directories, otherLinks };
}

export function toExcelTsv(headers, rows) {
  const cleanCell = (val) => String(val === undefined || val === null ? '' : val).replace(/[\t\r\n]+/g, ' ').trim();
  return [headers.map(cleanCell).join('\t'), ...rows.map((r) => r.map(cleanCell).join('\t'))].join('\n');
}

const INTERNAL_NAV_PATH_RE = /^\/?(home|index|about([-_]?(us|me|rcat|company))?|our-story|company|contact([-_]?(us))?|get-in-touch|services?|products?|solutions?|blog|news|articles?|press|media|faq|help|support|careers?|jobs?|team|our-team|staff|leadership|privacy([-_]?policy)?|terms([-_]?(of[-_]?service|and[-_]?conditions|of[-_]?use))?|legal|cookies?([-_]?policy)?|disclaimer|accessibility|sitemap|login|signin|sign-in|signup|sign-up|register|my-account|account|dashboard|portal|cart|checkout|wishlist|testimonials?|reviews?|gallery|portfolio|projects?|pricing|plans?|features?)(\.(html?|php|aspx?))?(\/|$)/i;
const INTERNAL_NAV_TEXT_RE = /^(home|homepage|main|about|about us|our story|company|contact|contact us|get in touch|services|our services|products|solutions|blog|news|faq|faqs|help|support|careers|jobs|team|our team|privacy|privacy policy|terms|terms of service|terms & conditions|legal|cookie policy|disclaimer|sitemap|login|sign in|sign up|register|cart|checkout|testimonials|reviews|gallery|portfolio|pricing|features|menu|skip to content|back to top|read more|learn more)$/i;

function getRegistrableDomain(host) {
  const clean = String(host || '').toLowerCase().replace(/^www\./, '');
  const parts = clean.split('.').filter(Boolean);
  if (parts.length <= 2) return clean;
  const twoPartSlds = new Set(['co', 'com', 'org', 'net', 'edu', 'gov', 'ac']);
  if (parts.length >= 3 && parts[parts.length - 1].length === 2 && twoPartSlds.has(parts[parts.length - 2])) {
    return parts.slice(-3).join('.');
  }
  return parts.slice(-2).join('.');
}

export function isInternalNavigationLink(link, pageDomain = '') {
  if (!link || !link.url) return true;
  if (link.type === 'internal') return true;
  try {
    const u = new URL(link.url);
    const linkHost = u.hostname.toLowerCase().replace(/^www\./, '');
    const baseHost = String(pageDomain || '').toLowerCase().replace(/^www\./, '');
    if (
      baseHost &&
      (linkHost === baseHost ||
        linkHost.endsWith(`.${baseHost}`) ||
        baseHost.endsWith(`.${linkHost}`) ||
        getRegistrableDomain(linkHost) === getRegistrableDomain(baseHost))
    ) {
      return true;
    }
    const cleanPath = u.pathname.replace(/\/+$/, '') || '/';
    const cleanText = String(link.text || '').replace(/\s+/g, ' ').trim();
    if (INTERNAL_NAV_PATH_RE.test(cleanPath) || INTERNAL_NAV_TEXT_RE.test(cleanText)) {
      return true;
    }
  } catch {
    return true;
  }
  return false;
}

export function validateUrlList(rawInput) {
  const lines = String(rawInput || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const seen = new Set();
  const items = [];

  lines.forEach((raw, idx) => {
    const issues = [];
    const hasProtocol = /^https?:\/\//i.test(raw);
    if (!hasProtocol) issues.push('Missing http:// or https:// prefix');
    const cleaned = cleanSingleUrl(raw);
    let hostname = '';
    let validSyntax = false;
    if (cleaned.valid) {
      try {
        const u = new URL(cleaned.cleaned);
        hostname = u.hostname;
        if (!hostname.includes('.')) issues.push('Hostname missing public TLD');
        else if (/^(localhost|127\.0\.0\.1|0\.0\.0\.0|192\.168\.|10\.)/i.test(hostname)) issues.push('Local or private network address');
        else validSyntax = true;
      } catch {
        issues.push('Malformed URL syntax');
      }
    } else {
      issues.push('Invalid URL syntax');
    }
    const key = (cleaned.cleaned || raw).toLowerCase();
    const duplicate = seen.has(key);
    if (duplicate) issues.push('Duplicate URL entry');
    seen.add(key);
    if (cleaned.removedParams.length > 0) issues.push(`Contains ${cleaned.removedParams.length} tracking parameter(s)`);

    items.push({
      index: idx + 1,
      input: raw,
      normalized: cleaned.valid ? cleaned.cleaned : raw,
      hostname,
      valid: validSyntax && hasProtocol && !duplicate,
      duplicate,
      hasTracking: cleaned.removedParams.length > 0,
      issues,
    });
  });

  return {
    total: items.length,
    validCount: items.filter((i) => i.issues.length === 0).length,
    flaggedCount: items.filter((i) => i.issues.length > 0).length,
    duplicateCount: items.filter((i) => i.duplicate).length,
    items,
  };
}

export function buildWebsiteAnalysisPdfBytes(report) {
  const safeAscii = (s) => String(s ?? '').replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim();
  const pdfEsc = (s) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

  const rawLines = [
    { text: `Website Analysis Audit Report - ${report.domain}`, bold: true, size: 15 },
    { text: `URL: ${report.finalUrl} | Analyzed: ${new Date(report.analyzedAt).toLocaleString()}`, size: 9 },
    { text: 'Advance Toolkit © 2026 Bikash Ahammed', size: 9 },
    { text: ' ' },
    { text: `OVERALL SCORE: ${report.overallScore}/100 | SEO: ${report.scores.seo} | Perf: ${report.scores.performance} | Sec: ${report.scores.security} | Mobile: ${report.scores.mobile}`, bold: true, size: 11 },
    { text: ' ' },
    { text: '1. Hosting, Domain & SSL Infrastructure', bold: true, size: 12 },
    { text: `Hosting Provider: ${report.hosting.provider} (IP: ${report.hosting.ipAddress}, Org: ${report.hosting.asnOrg})` },
    { text: `Domain Registrar: ${report.domainInfo.registrar} | Nameservers: ${(report.domainInfo.nameservers || []).join(', ') || 'N/A'}` },
    { text: `SSL Certificate: ${report.ssl.valid ? 'Valid' : 'Invalid'} | Issuer: ${report.ssl.issuer} | Protocol: ${report.ssl.protocol}` },
    { text: ' ' },
    { text: '2. SEO & Meta Tags Summary', bold: true, size: 12 },
    { text: `Title (${report.seo.titleLength} chars): ${report.seo.title || 'Missing'}` },
    { text: `Meta Description (${report.seo.descriptionLength} chars): ${report.seo.metaDescription || 'Missing'}` },
    { text: `Canonical: ${report.seo.canonicalUrl || 'Not set'} | H1: ${report.seo.h1Count} | Words: ${report.seo.wordCount}` },
    { text: ' ' },
    { text: '3. Speed, Mobile & Security Checks', bold: true, size: 12 },
    { text: `Latency: ${report.performance.latencyMs} ms | Size: ${Math.round(report.performance.htmlBytes / 1024)} KB | Compression: ${report.performance.compression}` },
    { text: `Mobile Friendly: ${report.mobile.mobileFriendly ? 'Yes' : 'No'} | Broken Links: ${report.brokenLinks.brokenCount} of ${report.brokenLinks.checkedCount}` },
    { text: ' ' },
    { text: `4. Detected Technologies (${report.technologies.length})`, bold: true, size: 12 },
    { text: report.technologies.map((t) => `${t.name} [${t.category} - ${t.confidence}]`).join(', ') || 'None detected' },
    { text: ' ' },
    { text: `5. Actionable Recommendations (${report.recommendations.length})`, bold: true, size: 12 },
    ...report.recommendations.map((rec) => ({ text: `[${rec.priority}] ${rec.area}: ${rec.title} - ${rec.detail}` })),
  ];

  const wrapped = [];
  for (const item of rawLines) {
    const clean = safeAscii(item.text);
    const size = item.size || 10;
    const bold = Boolean(item.bold);
    if (!clean) { wrapped.push({ text: '', bold, size }); continue; }
    const maxChars = size >= 13 ? 72 : 94;
    let remaining = clean;
    while (remaining.length > maxChars) {
      let cut = remaining.lastIndexOf(' ', maxChars);
      if (cut < 25) cut = maxChars;
      wrapped.push({ text: remaining.slice(0, cut), bold, size });
      remaining = remaining.slice(cut).trim();
    }
    if (remaining) wrapped.push({ text: remaining, bold, size });
  }

  const linesPerPage = 46;
  const pages = [];
  for (let i = 0; i < wrapped.length; i += linesPerPage) pages.push(wrapped.slice(i, i + linesPerPage));
  if (!pages.length) pages.push([{ text: 'No report data', bold: false, size: 10 }]);

  const objects = [];
  const pageObjNums = [];
  for (let pIdx = 0; pIdx < pages.length; pIdx++) {
    const pageObjNum = 5 + pIdx * 2;
    const contentObjNum = pageObjNum + 1;
    pageObjNums.push(pageObjNum);
    let stream = 'BT\n';
    let y = 752;
    for (const line of pages[pIdx]) {
      stream += `${line.bold ? '/F2' : '/F1'} ${line.size} Tf\n1 0 0 1 42 ${y} Tm\n(${pdfEsc(line.text)}) Tj\n`;
      y -= line.size >= 14 ? 20 : 15;
    }
    stream += 'ET';
    objects[pageObjNum - 1] = `${pageObjNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjNum} 0 R >>\nendobj\n`;
    objects[contentObjNum - 1] = `${contentObjNum} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`;
  }
  objects[0] = '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n';
  objects[1] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageObjNums.length} >>\nendobj\n`;
  objects[2] = '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n';
  objects[3] = '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n';

  let pdfStr = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) { offsets.push(pdfStr.length); pdfStr += obj; }
  const xrefPos = pdfStr.length;
  pdfStr += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) pdfStr += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  pdfStr += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;

  const bytes = new Uint8Array(pdfStr.length);
  for (let i = 0; i < pdfStr.length; i++) bytes[i] = pdfStr.charCodeAt(i) & 0xff;
  return bytes;
}


