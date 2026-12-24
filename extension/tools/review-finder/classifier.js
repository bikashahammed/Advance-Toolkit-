/**
 * Advance Toolkit — Review Finder Classifier & Local Topic Organizer (Extension)
 * Zero fabricated data. Classifies strictly by numeric star rating and separates Exact vs Similar.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

export const REVIEW_CATEGORIES = [
  'Any Category',
  'Real Estate',
  'Locksmith',
  'Restaurant',
  'Roofing',
  'Plumbing',
  'Cleaning',
  'Automotive',
  'Healthcare',
  'Retail',
  'Electrician',
  'HVAC',
  'Pest Control',
  'Moving',
  'Legal',
  'Other',
];

const SERVICE_KEYWORD_RE =
  /\b(plumb\w*|roof\w*|locksmith\w*|clean\w*|maid|janitor\w*|hvac|heating|cooling|air\s*conditioning|electric\w*|handyman|auto\s*repair|mechanic\w*|automotive|towing|car\s*wash|auto\s*body|restaurant\w*|pizza|cafe|coffee|bakery|catering|dentist\w*|dental|doctor\w*|clinic\w*|chiropract\w*|medical|healthcare|real\s*estate|realtor\w*|property\s*management|pest\s*control|exterminator\w*|landscap\w*|lawn\s*care|tree\s*service|moving|movers|storage|paint\w*|flooring|carpet\w*|window\s*clean\w*|garage\s*door|appliance\s*repair|solar|pool\s*service|salon|barber\w*|spa|veterinar\w*|vet|attorney\w*|lawyer\w*|law\s*firm|legal|accountant\w*|tax|insurance|repair|contractor\w*|retail|services?)\b/i;

const BUSINESS_ENTITY_RE = /\b(llc|inc|ltd|corp|co\.|bros|group|enterprises|holdings)\b|[&'#\d]/i;

export function detectReviewSearchMode(queryText, category, explicitMode = 'auto') {
  if (explicitMode === 'service') return 'service';
  if (explicitMode === 'business') return 'business';
  const clean = String(queryText || '').trim();
  const cat = String(category || '').trim();
  if (!clean && cat && cat !== 'Any Category') return 'service';
  if (BUSINESS_ENTITY_RE.test(clean)) return 'business';
  const tokens = clean.split(/\s+/).filter(Boolean);
  if (
    tokens.length <= 4 &&
    (SERVICE_KEYWORD_RE.test(clean) ||
      REVIEW_CATEGORIES.some((c) => c !== 'Any Category' && c.toLowerCase() === clean.toLowerCase()))
  ) {
    return 'service';
  }
  return 'business';
}

export function buildYelpSearchUrl(term, location = '') {
  const params = new URLSearchParams();
  params.set('find_desc', String(term || '').trim() || 'services');
  if (String(location || '').trim()) params.set('find_loc', String(location).trim());
  return `https://www.yelp.com/search?${params.toString()}`;
}

export function buildBbbSearchUrl(term, location = '') {
  const params = new URLSearchParams();
  params.set('find_country', 'USA');
  params.set('find_text', String(term || '').trim() || 'services');
  if (String(location || '').trim()) params.set('find_loc', String(location).trim());
  return `https://www.bbb.org/search?${params.toString()}`;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'inc', 'llc', 'ltd', 'corp', 'corporation', 'company', 'co',
  'of', 'in', 'at', 'to', 'a', 'an', 'on', 'by', 'with', 'near', 'best', 'services',
  'service', 'official', 'reviews', 'yelp', 'bbb', 'better', 'business', 'bureau',
]);

export function normalizeTextToken(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractMeaningfulTokens(raw) {
  return normalizeTextToken(raw)
    .split(' ')
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

export function normalizeReviewUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    u.hash = '';
    const dropParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid', 'osq'];
    for (const p of dropParams) u.searchParams.delete(p);
    u.pathname = (u.pathname || '/').replace(/\/+$/, '') || '/';
    return u.toString();
  } catch {
    return '';
  }
}

export function classifyReviewByRating(rawRating) {
  if (rawRating === null || rawRating === undefined || !Number.isFinite(Number(rawRating))) {
    return { rating: null, ratingBucket: 'unknown' };
  }
  const n = Number(rawRating);
  if (n < 1 || n > 5) return { rating: null, ratingBucket: 'unknown' };
  if (Math.abs(n - 1) < 0.01) return { rating: 1, ratingBucket: '1' };
  if (Math.abs(n - 5) < 0.01) return { rating: 5, ratingBucket: '5' };
  return { rating: Math.round(n * 10) / 10, ratingBucket: 'other' };
}

export function matchBusinessIdentity(targetName, targetLocation, candidateName, candidateLocation, candidateUrl = '') {
  const tNameTokens = extractMeaningfulTokens(targetName);
  const cNameNorm = normalizeTextToken(candidateName);
  const cUrlNorm = normalizeTextToken(String(candidateUrl || '').replace(/\/biz\//i, ' ').replace(/-/g, ' '));
  const tLocTokens = extractMeaningfulTokens(targetLocation);
  const cLocNorm = normalizeTextToken(`${candidateLocation || ''} ${candidateUrl || ''}`);

  const nameMatches = tNameTokens.filter((tok) => cNameNorm.includes(tok) || cUrlNorm.includes(tok));
  const nameRatio = tNameTokens.length > 0 ? nameMatches.length / tNameTokens.length : 0;

  const exactPhrase = normalizeTextToken(targetName);
  const hasExactPhrase = exactPhrase.length >= 2 && (cNameNorm.includes(exactPhrase) || cUrlNorm.includes(exactPhrase));

  const locMatches = tLocTokens.filter((tok) => cLocNorm.includes(tok));
  const locOk = tLocTokens.length === 0 || locMatches.length > 0;

  if ((hasExactPhrase || nameRatio >= 0.75) && locOk) {
    return {
      matchType: 'exact',
      matchReason: hasExactPhrase
        ? tLocTokens.length > 0
          ? 'Exact name & location match'
          : 'Exact business name match'
        : 'Strong name token & location match',
      score: hasExactPhrase ? (locMatches.length > 0 ? 100 : 90) : Math.round(nameRatio * 85),
    };
  }

  return {
    matchType: 'similar',
    matchReason: nameRatio > 0
      ? 'Partial name match — verify separately'
      : 'Related/nearby business — not exact match',
    score: Math.round(nameRatio * 55 + (locMatches.length > 0 ? 15 : 0)),
  };
}

const TOPIC_RULES = [
  { topic: 'Customer Service', pattern: /\b(service|staff|rude|friendly|helpful|polite|attitude|manager|employee|waitress|reception)\b/i },
  { topic: 'Pricing & Billing', pattern: /\b(price|pricing|cost|expensive|cheap|overcharg|bill|billing|refund|fee|charge|quote|estimate)\b/i },
  { topic: 'Speed & Wait Time', pattern: /\b(slow|fast|quick|wait|delay|late|on time|prompt|hours|forever|minutes)\b/i },
  { topic: 'Quality & Workmanship', pattern: /\b(quality|clean|dirty|great|excellent|terrible|worst|best|broken|fix|fixed|work|product|food|coffee)\b/i },
  { topic: 'Communication', pattern: /\b(call|phone|email|response|respond|reply|communication|update|answer|ghost)\b/i },
  { topic: 'Trust & Honesty', pattern: /\b(scam|honest|trust|warranty|contract|promise|cancel|fraud|professional|reliable)\b/i },
  { topic: 'Scheduling & Arrival', pattern: /\b(appointment|schedule|book|reschedule|show up|arrive|missed|dispatch)\b/i },
];

export function tagReviewTopics(text) {
  const s = String(text || '');
  if (!s) return [];
  const matched = [];
  for (const rule of TOPIC_RULES) {
    if (rule.pattern.test(s)) matched.push(rule.topic);
  }
  return matched.slice(0, 4);
}

export function analyzeReviewsLocally(records) {
  const topicStats = new Map();
  for (const rec of records || []) {
    if (!rec.reviewText || rec.collectionStatus === 'Source Link Only (BBB Policy)') continue;
    const topics = rec.topics && rec.topics.length ? rec.topics : tagReviewTopics(rec.reviewText);
    for (const t of topics) {
      const entry = topicStats.get(t) || { pos: 0, neg: 0, other: 0 };
      if (rec.ratingBucket === '5') entry.pos += 1;
      else if (rec.ratingBucket === '1') entry.neg += 1;
      else entry.other += 1;
      topicStats.set(t, entry);
    }
  }

  const topics = Array.from(topicStats.entries())
    .map(([topic, counts]) => {
      const count = counts.pos + counts.neg + counts.other;
      const sentiment = counts.neg > 0 && counts.pos === 0 ? 'negative' : counts.pos > 0 && counts.neg === 0 ? 'positive' : 'mixed';
      return { topic, count, sentiment };
    })
    .sort((a, b) => b.count - a.count);

  const oneStarThemes = topics.filter((t) => t.sentiment === 'negative' || t.sentiment === 'mixed').map((t) => t.topic).slice(0, 4);
  const fiveStarThemes = topics.filter((t) => t.sentiment === 'positive' || t.sentiment === 'mixed').map((t) => t.topic).slice(0, 4);

  const excerptCount = (records || []).filter((r) => Boolean(r.reviewText) && r.collectionStatus !== 'Source Link Only (BBB Policy)').length;
  const linkOnlyCount = (records || []).filter((r) => !r.reviewText || r.collectionStatus === 'Source Link Only (BBB Policy)').length;

  let summary = 'No accessible review text was returned to cluster. Open the original source links below to inspect public reviews directly.';
  if (excerptCount > 0) {
    const parts = [`Analyzed ${excerptCount} real review excerpt(s)`];
    if (linkOnlyCount > 0) parts.push(`${linkOnlyCount} source link-only record(s) excluded from text clustering`);
    if (topics.length > 0) parts.push(`top recurring topics: ${topics.slice(0, 3).map((t) => t.topic).join(', ')}`);
    summary = `${parts.join('; ')}.`;
  }

  return {
    engine: 'local-rule-based',
    label: 'Local Rule-Based Analysis (No AI API Configured)',
    topics,
    oneStarThemes,
    fiveStarThemes,
    summary,
  };
}

export function deduplicateReviewRecords(records) {
  const seen = new Set();
  const out = [];
  for (const r of records || []) {
    const normUrl = normalizeReviewUrl(r.sourceUrl).toLowerCase();
    const normText = normalizeTextToken(r.reviewText).slice(0, 120);
    const key = `${r.platform}|${r.matchType}|${r.ratingBucket}|${normUrl}|${normText}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(r);
  }
  return out;
}

export function decodeHtmlEntities(raw) {
  return String(raw || '')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;|&#x27;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripHtmlTags(raw) {
  return decodeHtmlEntities(String(raw || '').replace(/<[^>]+>/g, ' '));
}

export function makeRecordId(platform, sourceUrl, ratingBucket, idx) {
  const seed = `${platform}:${sourceUrl}:${ratingBucket}:${idx}`;
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `rf_${(h >>> 0).toString(36)}_${idx}`;
}
