/**
 * Advance Toolkit — Review Finder Orchestrator (Extension)
 * Runs BBB (official API) & Yelp independently with error isolation, service-category detection, and AbortSignal cancellation.
 * Preserves partial results on cancel or partial failure.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { deduplicateReviewRecords, detectReviewSearchMode } from './classifier.js';
import { searchYelpSource } from './yelp-source.js';
import { searchBbbSource } from './bbb-source.js';

function emptySourceState(platform) {
  return {
    platform,
    status: 'skipped',
    message: 'Not selected',
    exactCount: 0,
    similarCount: 0,
    discoveredUrls: [],
  };
}

export async function runReviewFinderSearch({ query, sendBgMessage, signal, onProgress }) {
  const rawName = String(query?.businessName || '').trim();
  const category = String(query?.category || 'Any Category').trim();
  const businessName = rawName || (category && category !== 'Any Category' ? category : '');
  if (!businessName) {
    throw new Error('Please enter a service name, business name, or select a category.');
  }

  const searchMode = ['auto', 'service', 'business'].includes(query?.searchMode) ? query.searchMode : 'auto';
  const resolvedMode = detectReviewSearchMode(rawName, category, searchMode);
  const serviceTerm =
    category && category !== 'Any Category' && !rawName.toLowerCase().includes(category.toLowerCase())
      ? `${rawName} ${category}`.trim()
      : businessName;

  const sources = Array.isArray(query?.sources) && query.sources.length > 0 ? query.sources : ['yelp', 'bbb'];
  const ratings = Array.isArray(query?.ratings) && query.ratings.length > 0 ? query.ratings : [1, 5];
  const cleanQuery = {
    businessName,
    location: String(query?.location || '').trim(),
    category,
    searchMode,
    resolvedMode,
    serviceTerm,
    ratings,
    sources,
    includeSimilarFallback: query?.includeSimilarFallback !== false,
  };

  const sourceStates = {
    yelp: emptySourceState('yelp'),
    bbb: emptySourceState('bbb'),
  };
  let collected = [];
  let seedBusinesses = [];

  if (sources.includes('bbb') && !signal?.aborted) {
    onProgress?.({ status: 'Searching BBB', message: `Searching public BBB directory for "${serviceTerm}"...` });
    const bbbRes = await searchBbbSource({ query: cleanQuery, sendBgMessage, signal });
    sourceStates.bbb = bbbRes.state;
    seedBusinesses = bbbRes.discoveredBusinesses || [];
    collected = deduplicateReviewRecords([...collected, ...bbbRes.records]);
    onProgress?.({
      status: sources.includes('yelp') && !signal?.aborted ? 'Searching Yelp' : 'Processing',
      message: bbbRes.state.message,
      partialExact: collected.filter((r) => r.matchType === 'exact' || r.matchType === 'category'),
      partialSimilar: collected.filter((r) => r.matchType === 'similar'),
      sources: { ...sourceStates },
    });
  }

  if (sources.includes('yelp') && !signal?.aborted) {
    onProgress?.({ status: 'Searching Yelp', message: `Checking public Yelp listings & open tabs for "${serviceTerm}"...` });
    const yelpRes = await searchYelpSource({ query: cleanQuery, sendBgMessage, signal, seedBusinesses });
    sourceStates.yelp = yelpRes.state;
    collected = deduplicateReviewRecords([...collected, ...yelpRes.records]);
  }

  onProgress?.({ status: 'Processing', message: 'Organizing matched vs similar business records...' });

  const exactResults = collected.filter((r) => r.matchType === 'exact' || r.matchType === 'category');
  const similarResults = collected.filter((r) => r.matchType === 'similar');

  const activeStates = sources.map((s) => sourceStates[s]);
  const allRestricted = activeStates.length > 0 && activeStates.every((s) => s.status === 'restricted');
  const anyError = activeStates.some((s) => s.status === 'error' || s.status === 'restricted');
  const anySuccess = activeStates.some((s) => s.status === 'completed');

  let status = 'Completed';
  if (signal?.aborted) status = collected.length > 0 ? 'Partially Completed' : 'Cancelled';
  else if (allRestricted) status = 'Access Restricted';
  else if (collected.length === 0) status = anyError ? 'Error' : 'No Results Found';
  else if (anyError && anySuccess) status = 'Partially Completed';

  return {
    ok: true,
    status,
    resolvedMode,
    query: cleanQuery,
    exactResults,
    similarResults,
    sources: sourceStates,
    searchedSimilar: similarResults.length > 0,
    note: 'Only publicly accessible data and source links are shown. No fake reviews, counts, or dates are ever generated.',
    collectedAt: new Date().toISOString(),
  };
}
