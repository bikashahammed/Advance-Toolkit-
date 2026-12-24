/**
 * Advance Toolkit — Optional Internet Search Provider Interface
 * Only queries external public search when explicitly enabled by the user.
 * Never fabricates or simulates search results when unconfigured.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { extractEmailsFromTextBlock } from './text-extractor.js';
import { isAllowedPublicResearchUrl } from './url-detector.js';

export const SEARCH_PROVIDER_MODES = {
  DISABLED: 'disabled',
  EXTENSION_PUBLIC: 'extension_public',
  CUSTOM_ENDPOINT: 'custom_endpoint',
};

/**
 * Executes an explicit search query through configured provider and returns
 * discovered public result URLs + any snippet emails found honestly.
 */
export async function executeOptionalEmailSearch({
  query,
  mode = SEARCH_PROVIDER_MODES.DISABLED,
  customEndpointUrl = '',
  searchRunnerFn,
}) {
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery || mode === SEARCH_PROVIDER_MODES.DISABLED) {
    return {
      configured: false,
      hits: [],
      snippetEmails: [],
      note: 'Internet search integration is disabled. Only pasted text and selected URLs are processed.',
    };
  }

  if (mode === SEARCH_PROVIDER_MODES.CUSTOM_ENDPOINT) {
    const endpoint = String(customEndpointUrl || '').trim();
    if (!endpoint || !isAllowedPublicResearchUrl(endpoint)) {
      throw new Error('Custom Search Endpoint URL is missing or invalid.');
    }
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: cleanQuery }),
    });
    if (!resp.ok) {
      throw new Error(`Search endpoint returned HTTP ${resp.status}`);
    }
    const data = await resp.json();
    const hits = Array.isArray(data?.hits) ? data.hits : [];
    const snippetEmails = [];
    for (const h of hits) {
      const src = h.url && isAllowedPublicResearchUrl(h.url) ? h.url : 'Search Result';
      const found = extractEmailsFromTextBlock(`${h.title || ''} ${h.snippet || ''}`, {
        sourceUrl: src,
        extractionMethod: 'Optional Search Snippet',
        verificationStatus: 'Unverified',
      });
      snippetEmails.push(...found);
    }
    return { configured: true, hits, snippetEmails };
  }

  if (typeof searchRunnerFn !== 'function') {
    return {
      configured: false,
      hits: [],
      snippetEmails: [],
      note: 'Public search adapter unavailable in current runtime.',
    };
  }

  const hits = await searchRunnerFn(cleanQuery);
  const validHits = Array.isArray(hits)
    ? hits.filter((h) => h && h.url && isAllowedPublicResearchUrl(h.url))
    : [];
  const snippetEmails = [];
  for (const h of validHits) {
    const found = extractEmailsFromTextBlock(`${h.title || ''} ${h.snippet || ''}`, {
      sourceUrl: h.url,
      extractionMethod: 'Public Search Snippet',
      verificationStatus: 'Unverified',
    });
    snippetEmails.push(...found);
  }

  return {
    configured: true,
    hits: validHits,
    snippetEmails,
  };
}
