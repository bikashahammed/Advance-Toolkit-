/**
 * Advance Toolkit — Review Finder BBB Public Source Module (Extension)
 * Queries official BBB Public Search API directly (zero API key required), with DDG fallback.
 * Strictly complies with BBB access policy: does NOT copy, republish, or store full BBB review bodies.
 * Returns verified public BBB business page links and permitted business metadata only.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import {
  decodeHtmlEntities,
  makeRecordId,
  matchBusinessIdentity,
  normalizeReviewUrl,
  stripHtmlTags,
} from './classifier.js';

export function isBbbBusinessUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase();
    return (host === 'bbb.org' || host === 'www.bbb.org') && /\/profile\//i.test(u.pathname);
  } catch {
    return false;
  }
}

export function extractBbbProfileUrlsFromSearchHtml(html, maxUrls = 6) {
  const urls = [];
  const seen = new Set();
  const pushUrl = (raw) => {
    const norm = normalizeReviewUrl(raw);
    if (!norm || !isBbbBusinessUrl(norm)) return;
    const clean = norm.split('?')[0].replace(/\/(customer-reviews|complaints|details)\/?$/i, '');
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
      const b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
      pushUrl(atob(b64));
    } catch { /* ignore */ }
  }
  const hrefRe = /https?:\/\/(?:www\.)?bbb\.org\/[a-z]{2}\/[a-z]{2}\/[^"'\s<>]*\/profile\/[^"'\s<>]+/gi;
  while ((m = hrefRe.exec(html)) !== null && urls.length < maxUrls) {
    pushUrl(m[0]);
  }
  return urls;
}

export function parseBbbNameFromUrl(profileUrl) {
  try {
    const u = new URL(profileUrl);
    const parts = u.pathname.split('/').filter(Boolean);
    const slug = parts[parts.length - 1] || '';
    const cleaned = slug.replace(/-\d{4}-\d+$/i, '').replace(/-\d+$/i, '');
    return cleaned
      .split('-')
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  } catch {
    return '';
  }
}

export function parseBbbLocationFromUrl(profileUrl) {
  try {
    const u = new URL(profileUrl);
    const parts = u.pathname.split('/').filter(Boolean);
    if (parts.length >= 4 && parts[0].length === 2 && parts[1].length === 2) {
      const city = parts[2].split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      const state = parts[1].toUpperCase();
      return `${city}, ${state}`;
    }
    return '';
  } catch {
    return '';
  }
}

export function extractBbbMetadataFromSearchSnippets(html, targetUrl, query) {
  let name = parseBbbNameFromUrl(targetUrl) || query.businessName;
  let loc = parseBbbLocationFromUrl(targetUrl) || query.location || '';

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (titleMatch) {
    const t = stripHtmlTags(titleMatch[1]).replace(/\s*\|\s*Better Business Bureau.*$/i, '').replace(/\s*\|\s*BBB.*$/i, '').trim();
    if (t && !/just a moment|access denied|attention required/i.test(t)) {
      name = decodeHtmlEntities(t.split('|')[0].trim()) || name;
    }
  }
  return { name, loc };
}

export async function searchBbbSource({ query, sendBgMessage, signal }) {
  const state = {
    platform: 'bbb',
    status: 'searching',
    message: 'Searching public BBB business directory...',
    exactCount: 0,
    similarCount: 0,
    discoveredUrls: [],
    checkedOpenTab: false,
  };
  const allRecords = [];
  const discoveredBusinesses = [];
  const isServiceMode = query.resolvedMode === 'service';
  const searchTerm = isServiceMode ? (query.serviceTerm || query.businessName) : query.businessName;

  try {
    if (signal?.aborted) {
      return { state: { ...state, status: 'skipped', message: 'Cancelled before BBB check.' }, records: [], discoveredBusinesses };
    }

    // 1. Check user-opened BBB profile tabs first
    try {
      const openTabResp = await sendBgMessage({
        action: 'REVIEW_FINDER_EXTRACT_OPEN_TABS',
        platform: 'bbb',
        mode: query.resolvedMode || 'business',
        businessName: query.businessName,
      });
      if (openTabResp?.ok && Array.isArray(openTabResp.tabs) && openTabResp.tabs.length > 0) {
        state.checkedOpenTab = true;
        for (const tabData of openTabResp.tabs) {
          if (!tabData?.url || !isBbbBusinessUrl(tabData.url)) continue;
          const cleanUrl = tabData.url.split('?')[0].replace(/\/(customer-reviews|complaints|details)\/?$/i, '');
          if (state.discoveredUrls.includes(cleanUrl)) continue;
          state.discoveredUrls.push(cleanUrl);
          const name = parseBbbNameFromUrl(cleanUrl) || decodeHtmlEntities(String(tabData.title || '').split('|')[0].trim()) || query.businessName;
          const loc = parseBbbLocationFromUrl(cleanUrl) || query.location || '';
          const id = isServiceMode
            ? { matchType: 'category', matchReason: `Service category match (${searchTerm})` }
            : matchBusinessIdentity(query.businessName, query.location || '', name, loc, cleanUrl);
          discoveredBusinesses.push({ name, location: loc, category: query.category || searchTerm });
          allRecords.push({
            id: makeRecordId('bbb', cleanUrl, 'unknown', allRecords.length),
            businessName: name,
            businessLocation: loc,
            category: query.category && query.category !== 'Any Category' ? query.category : '',
            platform: 'bbb',
            rating: null,
            ratingBucket: 'unknown',
            reviewDate: '',
            reviewText: '',
            isExcerpt: false,
            matchType: id.matchType,
            matchReason: id.matchReason,
            sourceUrl: `${cleanUrl}/customer-reviews`,
            collectionStatus: 'Source Link Only (BBB Policy)',
            limitationNote: 'BBB restricts automated copying or republishing of review content. Open the official BBB Customer Reviews link to read 1★ & 5★ reviews directly.',
            topics: [],
            oneStarCount: null,
            fiveStarCount: null,
            overallRating: null,
            totalReviewCount: null,
          });
        }
      }
    } catch {
      // ignore tab errors
    }

    if (signal?.aborted) {
      return { state: { ...state, status: 'skipped', message: 'Cancelled.' }, records: allRecords, discoveredBusinesses };
    }

    // 2. Primary: Official BBB Public Search API (zero API key required)
    const seen = new Set(state.discoveredUrls.map((u) => u.toLowerCase()));
    const queryBbbApi = async (text, loc, latlng = '', country = 'USA') => {
      try {
        const params = new URLSearchParams();
        params.set('find_country', country);
        params.set('find_text', text);
        params.set('page', '1');
        params.set('touched', '1');
        if (loc) params.set('find_loc', loc);
        else if (latlng) params.set('find_latlng', latlng);
        const resp = await sendBgMessage({
          action: 'REVIEW_FINDER_FETCH',
          url: `https://www.bbb.org/api/search?${params.toString()}`,
        });
        if (!resp?.ok || !resp.html || resp.restricted) return [];
        const data = JSON.parse(resp.html);
        return Array.isArray(data?.results) ? data.results : [];
      } catch {
        return [];
      }
    };

    let apiItems = await queryBbbApi(searchTerm, query.location || '', query.location ? '' : '40.7128,-74.0060', 'USA');
    if (apiItems.length === 0 && !query.location && !signal?.aborted) {
      apiItems = await queryBbbApi(searchTerm, '', '34.0522,-118.2437', 'USA');
    }
    if (apiItems.length === 0 && !query.location && !signal?.aborted) {
      apiItems = await queryBbbApi(searchTerm, 'Toronto, ON', '', 'CAN');
    }

    for (const item of apiItems.slice(0, 12)) {
      if (signal?.aborted) break;
      const reportPath = String(item.reportUrl || '').trim();
      if (!reportPath || !/\/profile\//i.test(reportPath)) continue;
      const cleanProfileUrl = `https://www.bbb.org${reportPath.startsWith('/') ? '' : '/'}${reportPath}`
        .replace(/\/+$/, '')
        .replace(/\/(customer-reviews|complaints|details)$/i, '');
      if (seen.has(cleanProfileUrl.toLowerCase())) continue;
      seen.add(cleanProfileUrl.toLowerCase());
      state.discoveredUrls.push(cleanProfileUrl);

      const bName = stripHtmlTags(String(item.businessName || '')) || query.businessName;
      const bLoc = [item.city, item.state].filter(Boolean).join(', ') || String(item.address || query.location || '');
      const bCat = String(item.tobText || item.categories?.[0]?.name || (query.category && query.category !== 'Any Category' ? query.category : '')).trim();
      const bbbRating = String(item.rating || '').trim();
      const bbbAccredited = Boolean(item.bbbMember);

      discoveredBusinesses.push({ name: bName, location: bLoc, category: bCat });

      const matchRes = isServiceMode
        ? { matchType: 'category', matchReason: `Service category match (${bCat || searchTerm})` }
        : matchBusinessIdentity(query.businessName, query.location || '', bName, bLoc, cleanProfileUrl);

      const metaBits = [];
      if (bbbRating) metaBits.push(`BBB Grade: ${bbbRating}`);
      if (bbbAccredited) metaBits.push('BBB Accredited');
      if (bCat) metaBits.push(`Category: ${bCat}`);
      const metaPrefix = metaBits.length > 0 ? `${metaBits.join(' • ')}. ` : '';

      allRecords.push({
        id: makeRecordId('bbb', cleanProfileUrl, 'unknown', allRecords.length),
        businessName: bName,
        businessLocation: bLoc,
        category: bCat,
        platform: 'bbb',
        rating: null,
        ratingBucket: 'unknown',
        reviewDate: '',
        reviewText: '',
        isExcerpt: false,
        matchType: matchRes.matchType,
        matchReason: matchRes.matchReason,
        sourceUrl: `${cleanProfileUrl}/customer-reviews`,
        collectionStatus: 'Source Link Only (BBB Policy)',
        limitationNote: `${metaPrefix}BBB policy prohibits unauthorized copying or republishing of review text. Open the official BBB Customer Reviews link directly.`,
        topics: [],
        oneStarCount: null,
        fiveStarCount: null,
        overallRating: null,
        totalReviewCount: null,
        bbbRating: bbbRating || undefined,
        bbbAccredited,
      });
    }

    // 3. Secondary DuckDuckGo / Bing fallback if API returned nothing
    if (allRecords.length === 0 && !signal?.aborted) {
      const qParts = isServiceMode ? ['site:bbb.org', searchTerm] : ['site:bbb.org', `"${query.businessName}"`];
      if (query.location) qParts.push(query.location);
      const ddgUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(qParts.join(' '))}`;
      const searchResp = await sendBgMessage({ action: 'REVIEW_FINDER_FETCH', url: ddgUrl });
      let candidateUrls = [];
      if (searchResp?.ok && searchResp.html && !searchResp.restricted) {
        candidateUrls = extractBbbProfileUrlsFromSearchHtml(searchResp.html, 6);
      }
      if (candidateUrls.length === 0 && !signal?.aborted) {
        const bingResp = await sendBgMessage({
          action: 'REVIEW_FINDER_FETCH',
          url: `https://www.bing.com/search?q=${encodeURIComponent(qParts.join(' '))}&ensearch=1&cc=US&mkt=en-US`,
        });
        if (bingResp?.ok && bingResp.html && !bingResp.restricted) {
          candidateUrls = extractBbbProfileUrlsFromSearchHtml(bingResp.html, 6);
        }
      }
      for (const profileUrl of candidateUrls) {
        if (signal?.aborted) break;
        if (seen.has(profileUrl.toLowerCase())) continue;
        seen.add(profileUrl.toLowerCase());
        state.discoveredUrls.push(profileUrl);
        const meta = extractBbbMetadataFromSearchSnippets('', profileUrl, query);
        const matchRes = isServiceMode
          ? { matchType: 'category', matchReason: `Service category match (${searchTerm})` }
          : matchBusinessIdentity(query.businessName, query.location || '', meta.name, meta.loc, profileUrl);
        discoveredBusinesses.push({ name: meta.name, location: meta.loc, category: searchTerm });
        allRecords.push({
          id: makeRecordId('bbb', profileUrl, 'unknown', allRecords.length),
          businessName: meta.name,
          businessLocation: meta.loc,
          category: query.category && query.category !== 'Any Category' ? query.category : '',
          platform: 'bbb',
          rating: null,
          ratingBucket: 'unknown',
          reviewDate: '',
          reviewText: '',
          isExcerpt: false,
          matchType: matchRes.matchType,
          matchReason: matchRes.matchReason,
          sourceUrl: `${profileUrl}/customer-reviews`,
          collectionStatus: 'Source Link Only (BBB Policy)',
          limitationNote: 'BBB policy prohibits unauthorized copying or republishing of review text. Use the verified BBB Customer Reviews link above to view reviews directly.',
          topics: [],
          oneStarCount: null,
          fiveStarCount: null,
          overallRating: null,
          totalReviewCount: null,
        });
      }
    }

    state.exactCount = allRecords.filter((r) => r.matchType === 'exact' || r.matchType === 'category').length;
    state.similarCount = allRecords.filter((r) => r.matchType === 'similar').length;

    if (allRecords.length === 0) {
      state.status = 'not_found';
      state.message = 'No matching public BBB business profile found.';
    } else {
      state.status = 'completed';
      state.message = `Found ${state.exactCount} ${isServiceMode ? 'service-matched' : 'exact'}, ${state.similarCount} similar BBB link(s) (Source Link Only).`;
    }

    return { state, records: allRecords, discoveredBusinesses };
  } catch (err) {
    return {
      state: {
        ...state,
        status: 'error',
        message: err?.message || 'BBB search encountered an error.',
      },
      records: allRecords,
      discoveredBusinesses,
    };
  }
}
