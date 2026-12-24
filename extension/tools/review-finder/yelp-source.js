/**
 * Advance Toolkit — Review Finder Yelp Public Source Module (Extension)
 * Supports Specific Business & Service/Category modes with zero mandatory API keys.
 * Combines Open-Tab inspection (incl. rendered DOM reviews + /search tabs), Direct Yelp Search, DDG & Bing.
 * Zero CAPTCHA/login/anti-bot bypass. Stops immediately on 403/429/503/challenge.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import {
  buildYelpSearchUrl,
  classifyReviewByRating,
  decodeHtmlEntities,
  makeRecordId,
  matchBusinessIdentity,
  normalizeReviewUrl,
  normalizeTextToken,
  stripHtmlTags,
  tagReviewTopics,
} from './classifier.js';

export function isYelpBusinessUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase();
    return (host === 'yelp.com' || host.endsWith('.yelp.com')) && /^\/biz\/[^/]+/i.test(u.pathname);
  } catch {
    return false;
  }
}

export function isChallengeOrRestricted(status, html = '') {
  if (status === 403 || status === 429 || status === 503 || status === 401) return true;
  const sample = String(html || '').slice(0, 20000);
  if (!sample) return false;
  return /captcha|cf-browser-verification|challenges\.cloudflare\.com|datadome|just a moment\.\.\.|verify you are human|unusual traffic|access denied|px-captcha/i.test(sample) && sample.length < 75000;
}

export function extractYelpBizUrlsFromSearchHtml(html, maxUrls = 6) {
  const urls = [];
  const seen = new Set();
  const pushUrl = (raw) => {
    const norm = normalizeReviewUrl(raw);
    if (!norm || !isYelpBusinessUrl(norm)) return;
    const clean = norm.split('?')[0];
    if (seen.has(clean.toLowerCase())) return;
    seen.add(clean.toLowerCase());
    urls.push(clean);
  };

  const uddgRe = /uddg=([^&"'\s<>]+)/gi;
  let m;
  while ((m = uddgRe.exec(html)) !== null && urls.length < maxUrls) {
    try {
      pushUrl(decodeURIComponent(m[1]));
    } catch { /* ignore */ }
  }
  const b64Re = /(?:&amp;|&)u=a1([A-Za-z0-9_-]+)/gi;
  while ((m = b64Re.exec(html)) !== null && urls.length < maxUrls) {
    try {
      pushUrl(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')));
    } catch { /* ignore */ }
  }
  const relBizRe = /href=["'](\/biz\/[a-z0-9-]+)(?:[?"'#]|$)/gi;
  while ((m = relBizRe.exec(html)) !== null && urls.length < maxUrls) {
    pushUrl(`https://www.yelp.com${m[1]}`);
  }
  const hrefRe = /https?:\/\/(?:www\.)?yelp\.com\/biz\/[a-z0-9-]+/gi;
  while ((m = hrefRe.exec(html)) !== null && urls.length < maxUrls) {
    pushUrl(m[0]);
  }
  return urls;
}

export function parseYelpNameFromSlug(bizUrl) {
  try {
    const u = new URL(bizUrl);
    const slug = u.pathname.replace(/^\/biz\//i, '').split('/')[0] || '';
    return slug
      .split('-')
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  } catch {
    return '';
  }
}

export function parseYelpPageHtml(html, sourceUrl, query) {
  const records = [];
  let businessName = '';
  let businessLocation = '';
  let overallRating = null;
  let totalReviewCount = null;
  let oneStarCount = null;
  let fiveStarCount = null;

  const isServiceMode = query.resolvedMode === 'service';
  const serviceTerm = query.serviceTerm || query.businessName;

  const jsonLdRe = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  const extractedReviews = [];
  const seenReviewText = new Set();

  const pushExtractedReview = (ratingRaw, textRaw, dateRaw = '') => {
    const text = decodeHtmlEntities(textRaw || '');
    const key = `${classifyReviewByRating(ratingRaw).ratingBucket}:${normalizeTextToken(text).slice(0, 90)}`;
    if (seenReviewText.has(key)) return;
    seenReviewText.add(key);
    extractedReviews.push({
      ratingRaw,
      text,
      date: String(dateRaw || '').trim(),
    });
  };

  const walkNode = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(walkNode);
      return;
    }
    const type = String(node['@type'] || '').toLowerCase();
    if (type.includes('localbusiness') || type.includes('restaurant') || type.includes('organization') || node.aggregateRating || node.review) {
      if (!businessName && typeof node.name === 'string') {
        businessName = decodeHtmlEntities(node.name);
      }
      if (!businessLocation && node.address && typeof node.address === 'object') {
        const a = node.address;
        businessLocation = [a.addressLocality, a.addressRegion, a.postalCode].filter(Boolean).join(', ');
      }
      if (node.aggregateRating && typeof node.aggregateRating === 'object') {
        const rv = Number(node.aggregateRating.ratingValue);
        const rc = Number(node.aggregateRating.reviewCount);
        if (Number.isFinite(rv)) overallRating = rv;
        if (Number.isFinite(rc)) totalReviewCount = rc;
      }
      if (Array.isArray(node.review)) {
        for (const rev of node.review) {
          const ratingVal = rev?.reviewRating?.ratingValue;
          const desc = typeof rev?.description === 'string' ? rev.description : typeof rev?.reviewBody === 'string' ? rev.reviewBody : '';
          const date = typeof rev?.datePublished === 'string' ? rev.datePublished.trim() : '';
          if (desc || ratingVal !== undefined) {
            pushExtractedReview(ratingVal, desc, date);
          }
        }
      }
    }
    if (node['@graph']) walkNode(node['@graph']);
  };

  while ((match = jsonLdRe.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(match[1].trim());
      walkNode(parsed);
    } catch { /* ignore malformed JSON-LD */ }
  }

  // Also read rendered DOM review cards extracted from user-opened Yelp tabs
  const domRe = /<script[^>]+id=["']rf-dom-reviews["'][^>]*>([\s\S]*?)<\/script>/i;
  const domMatch = html.match(domRe);
  if (domMatch?.[1]) {
    try {
      const domArr = JSON.parse(domMatch[1]);
      if (Array.isArray(domArr)) {
        for (const rev of domArr) {
          if (rev && (rev.text || rev.ratingRaw !== undefined)) {
            pushExtractedReview(rev.ratingRaw, rev.text, rev.date || '');
          }
        }
      }
    } catch { /* ignore */ }
  }

  if (!businessName) {
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    if (titleMatch) {
      businessName = stripHtmlTags(titleMatch[1]).replace(/\s*-\s*Yelp.*$/i, '').replace(/\s*-\s*Updated\s+\d{4}.*$/i, '').trim();
    }
  }
  if (!businessName) {
    businessName = parseYelpNameFromSlug(sourceUrl) || query.businessName;
  }

  const identity = isServiceMode
    ? { matchType: 'category', matchReason: `Service category match (${serviceTerm})` }
    : matchBusinessIdentity(query.businessName, query.location || '', businessName, businessLocation, sourceUrl);

  const wantOne = query.ratings.includes(1);
  const wantFive = query.ratings.includes(5);

  const extOne = extractedReviews.filter((r) => classifyReviewByRating(r.ratingRaw).ratingBucket === '1').length;
  const extFive = extractedReviews.filter((r) => classifyReviewByRating(r.ratingRaw).ratingBucket === '5').length;
  if (extractedReviews.length > 0) {
    oneStarCount = extOne;
    fiveStarCount = extFive;
  }

  let idx = 0;
  for (const rev of extractedReviews) {
    const { rating, ratingBucket } = classifyReviewByRating(rev.ratingRaw);
    if (ratingBucket === '1' && !wantOne) continue;
    if (ratingBucket === '5' && !wantFive) continue;
    if (ratingBucket !== '1' && ratingBucket !== '5') continue;
    const fullText = rev.text.length > 8000 ? `${rev.text.slice(0, 7997).trim()}...` : rev.text;
    const looksTruncated = rev.text.length > 8000 || rev.text.endsWith('...');
    records.push({
      id: makeRecordId('yelp', sourceUrl, ratingBucket, idx++),
      businessName,
      businessLocation,
      category: query.category && query.category !== 'Any Category' ? query.category : isServiceMode ? serviceTerm : '',
      platform: 'yelp',
      rating,
      ratingBucket,
      reviewDate: rev.date || '',
      reviewText: fullText,
      isExcerpt: looksTruncated,
      matchType: identity.matchType,
      matchReason: identity.matchReason,
      sourceUrl,
      collectionStatus: fullText ? (looksTruncated ? 'Excerpt Only' : 'Available') : 'No Accessible Excerpt',
      limitationNote: looksTruncated
        ? 'Public Yelp excerpt only — open the original link to inspect the complete review.'
        : 'Full publicly accessible Yelp review text captured — open the original link to browse more reviews.',
      topics: tagReviewTopics(fullText),
      oneStarCount,
      fiveStarCount,
      overallRating,
      totalReviewCount,
    });
  }

  if (records.length === 0) {
    records.push({
      id: makeRecordId('yelp', sourceUrl, 'unknown', idx++),
      businessName,
      businessLocation,
      category: query.category && query.category !== 'Any Category' ? query.category : isServiceMode ? serviceTerm : '',
      platform: 'yelp',
      rating: null,
      ratingBucket: 'unknown',
      reviewDate: '',
      reviewText: '',
      isExcerpt: false,
      matchType: identity.matchType,
      matchReason: identity.matchReason,
      sourceUrl,
      collectionStatus: 'No Accessible Excerpt',
      limitationNote: 'Public Yelp business page found, but no matching 1★/5★ review excerpt was exposed on the current view. Open the original Yelp link to inspect 1★/5★ reviews directly.',
      topics: [],
      oneStarCount,
      fiveStarCount,
      overallRating,
      totalReviewCount,
    });
  }

  return { records, identity, businessName, businessLocation };
}

export async function searchYelpSource({ query, sendBgMessage, signal, seedBusinesses = [] }) {
  const state = {
    platform: 'yelp',
    status: 'searching',
    message: 'Searching public Yelp listings...',
    exactCount: 0,
    similarCount: 0,
    discoveredUrls: [],
    checkedOpenTab: false,
  };
  const allRecords = [];
  const isServiceMode = query.resolvedMode === 'service';
  const searchTerm = isServiceMode ? (query.serviceTerm || query.businessName) : query.businessName;

  try {
    const candidateUrls = [];
    const pushCandidate = (u) => {
      if (!u || !isYelpBusinessUrl(u)) return;
      const clean = u.split('?')[0];
      if (!candidateUrls.some((x) => x.toLowerCase() === clean.toLowerCase())) {
        candidateUrls.push(clean);
      }
    };

    // 1. Check user-opened Yelp /biz/ and /search tabs first (100% authorized)
    if (signal?.aborted) {
      return { state: { ...state, status: 'skipped', message: 'Cancelled before Yelp check.' }, records: [] };
    }
    try {
      const openTabResp = await sendBgMessage({
        action: 'REVIEW_FINDER_EXTRACT_OPEN_TABS',
        platform: 'yelp',
        mode: query.resolvedMode || 'business',
        businessName: query.businessName,
      });
      if (openTabResp?.ok && Array.isArray(openTabResp.tabs) && openTabResp.tabs.length > 0) {
        state.checkedOpenTab = true;
        for (const tabData of openTabResp.tabs) {
          if (signal?.aborted) break;
          if (Array.isArray(tabData?.links)) {
            for (const ln of tabData.links) pushCandidate(ln);
          }
          if (!tabData?.url || !isYelpBusinessUrl(tabData.url)) continue;
          state.discoveredUrls.push(tabData.url);
          if (tabData.html) {
            const parsed = parseYelpPageHtml(tabData.html, tabData.url, query);
            allRecords.push(...parsed.records);
          }
        }
      }
    } catch {
      // Optional enhancement; ignore tab access errors
    }

    if (signal?.aborted) {
      return { state: { ...state, status: 'skipped', message: 'Cancelled.' }, records: allRecords };
    }

    // 2. Direct Yelp search (runs in user's browser IP in Extension) + DuckDuckGo + Bing discovery
    if (candidateUrls.length < 4) {
      const yelpDirectResp = await sendBgMessage({
        action: 'REVIEW_FINDER_FETCH',
        url: buildYelpSearchUrl(searchTerm, query.location || 'New York, NY'),
      });
      if (yelpDirectResp?.ok && yelpDirectResp.html && !yelpDirectResp.restricted) {
        for (const u of extractYelpBizUrlsFromSearchHtml(yelpDirectResp.html, 6)) pushCandidate(u);
      }
    }

    if (candidateUrls.length < 4 && !signal?.aborted) {
      const qParts = isServiceMode ? ['site:yelp.com/biz', searchTerm] : ['site:yelp.com/biz', `"${query.businessName}"`];
      if (query.location) qParts.push(query.location);
      const ddgResp = await sendBgMessage({
        action: 'REVIEW_FINDER_FETCH',
        url: `https://html.duckduckgo.com/html/?q=${encodeURIComponent(qParts.join(' '))}`,
      });
      if (ddgResp?.ok && ddgResp.html && !ddgResp.restricted) {
        for (const u of extractYelpBizUrlsFromSearchHtml(ddgResp.html, 6)) pushCandidate(u);
      }
      if (candidateUrls.length === 0 && !signal?.aborted) {
        const bingResp = await sendBgMessage({
          action: 'REVIEW_FINDER_FETCH',
          url: `https://www.bing.com/search?q=${encodeURIComponent(qParts.join(' '))}&ensearch=1&cc=US&mkt=en-US`,
        });
        if (bingResp?.ok && bingResp.html && !bingResp.restricted) {
          for (const u of extractYelpBizUrlsFromSearchHtml(bingResp.html, 6)) pushCandidate(u);
        }
      }
    }

    // 3. Inspect candidate /biz/ pages cleanly (stopping on challenge/403)
    const existingUrlSet = new Set(state.discoveredUrls.map((u) => u.toLowerCase()));
    let restrictedSeen = false;
    for (const bizUrl of candidateUrls.slice(0, 6)) {
      if (signal?.aborted) break;
      if (existingUrlSet.has(bizUrl.toLowerCase())) continue;
      existingUrlSet.add(bizUrl.toLowerCase());
      state.discoveredUrls.push(bizUrl);

      const pageResp = await sendBgMessage({ action: 'REVIEW_FINDER_FETCH', url: bizUrl });
      if (!pageResp?.ok) continue;

      if (pageResp.restricted || isChallengeOrRestricted(pageResp.status, pageResp.html)) {
        restrictedSeen = true;
        const nameGuess = parseYelpNameFromSlug(bizUrl) || query.businessName;
        const id = isServiceMode
          ? { matchType: 'category', matchReason: `Service category match (${searchTerm})` }
          : matchBusinessIdentity(query.businessName, query.location || '', nameGuess, '', bizUrl);
        allRecords.push({
          id: makeRecordId('yelp', bizUrl, 'unknown', allRecords.length),
          businessName: nameGuess,
          businessLocation: query.location || '',
          category: query.category && query.category !== 'Any Category' ? query.category : '',
          platform: 'yelp',
          rating: null,
          ratingBucket: 'unknown',
          reviewDate: '',
          reviewText: '',
          isExcerpt: false,
          matchType: id.matchType,
          matchReason: id.matchReason,
          sourceUrl: bizUrl,
          collectionStatus: 'Access Restricted',
          limitationNote: 'Yelp restricted automated access to this page (no anti-bot bypass attempted). Open the Yelp link directly in a browser tab and re-run to inspect.',
          topics: [],
          oneStarCount: null,
          fiveStarCount: null,
          overallRating: null,
          totalReviewCount: null,
        });
        break;
      }

      if (pageResp.html) {
        const parsed = parseYelpPageHtml(pageResp.html, bizUrl, query);
        allRecords.push(...parsed.records);
      }
    }

    // 4. Honest Yelp Lookup Fallback when automated Yelp requests were gated
    if (allRecords.length === 0 && !signal?.aborted) {
      const searchUrl = buildYelpSearchUrl(searchTerm, query.location || '');
      state.discoveredUrls.push(searchUrl);
      allRecords.push({
        id: makeRecordId('yelp', searchUrl, 'unknown', allRecords.length),
        businessName: `Yelp ${searchTerm} Listings`,
        businessLocation: query.location || 'All Locations',
        category: query.category && query.category !== 'Any Category' ? query.category : searchTerm,
        platform: 'yelp',
        rating: null,
        ratingBucket: 'unknown',
        reviewDate: '',
        reviewText: '',
        isExcerpt: false,
        matchType: isServiceMode ? 'category' : 'similar',
        matchReason: isServiceMode ? `Yelp service directory search for "${searchTerm}"` : 'Yelp search directory link',
        sourceUrl: searchUrl,
        collectionStatus: 'Access Restricted',
        limitationNote: 'Open this Yelp search link in a Chrome tab and click Find Reviews again so Advance Toolkit can inspect open-tab reviews directly.',
        topics: [],
        oneStarCount: null,
        fiveStarCount: null,
        overallRating: null,
        totalReviewCount: null,
      });

      for (const biz of (seedBusinesses || []).slice(0, 3)) {
        const bizUrl = buildYelpSearchUrl(biz.name, biz.location || query.location || '');
        allRecords.push({
          id: makeRecordId('yelp', bizUrl, 'unknown', allRecords.length),
          businessName: biz.name,
          businessLocation: biz.location || query.location || '',
          category: biz.category || (query.category && query.category !== 'Any Category' ? query.category : ''),
          platform: 'yelp',
          rating: null,
          ratingBucket: 'unknown',
          reviewDate: '',
          reviewText: '',
          isExcerpt: false,
          matchType: isServiceMode ? 'category' : 'similar',
          matchReason: `Cross-referenced ${searchTerm} business — Yelp lookup link`,
          sourceUrl: bizUrl,
          collectionStatus: 'Access Restricted',
          limitationNote: 'Open this business on Yelp in a Chrome tab and click Find Reviews again to inspect its 1★ & 5★ reviews.',
          topics: [],
          oneStarCount: null,
          fiveStarCount: null,
          overallRating: null,
          totalReviewCount: null,
        });
      }
      restrictedSeen = true;
    }

    state.exactCount = allRecords.filter((r) => r.matchType === 'exact' || r.matchType === 'category').length;
    state.similarCount = allRecords.filter((r) => r.matchType === 'similar').length;

    if (restrictedSeen && allRecords.every((r) => r.collectionStatus === 'Access Restricted')) {
      state.status = 'restricted';
      state.message = 'Yelp access restricted — open the provided Yelp tab link and re-run to scan directly.';
    } else if (allRecords.length === 0) {
      state.status = 'not_found';
      state.message = 'No matching public Yelp business page found.';
    } else {
      state.status = 'completed';
      state.message = `Found ${state.exactCount} ${isServiceMode ? 'service-matched' : 'exact'}, ${state.similarCount} similar Yelp record(s).`;
    }

    return { state, records: allRecords };
  } catch (err) {
    return {
      state: {
        ...state,
        status: 'error',
        message: err?.message || 'Yelp search encountered an error.',
      },
      records: allRecords,
    };
  }
}
