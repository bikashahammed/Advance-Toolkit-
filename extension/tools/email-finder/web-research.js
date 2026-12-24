/**
 * Advance Toolkit — Authorized Website Email Research Module
 * Crawls user-selected public URLs (Homepage, Contact, About, Team, Footer/Header, JSON-LD, mailto:)
 * with robots.txt compliance and zero circumvention of restricted content.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { fetchPublicWebpageSafe } from './webpage-fetcher.js';
import { extractEmailsFromTextBlock } from './text-extractor.js';

const PRIORITY_PAGE_RE =
  /(contact|about|about-us|team|staff|leadership|people|company|profile|imprint|legal|support|reach-us|connect)/i;

function decodeEntities(str) {
  return String(str || '')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;|&#34;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&#0*64;|&#x0*40;/gi, '@')
    .replace(/&#0*46;|&#x0*2e;/gi, '.')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractRelevantInternalLinks(html, baseUrl, maxLinks = 4) {
  const seen = new Set();
  const candidates = [];
  let baseOrigin = '';
  try {
    baseOrigin = new URL(baseUrl).origin;
  } catch {
    return [];
  }

  const hrefRe = /<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = hrefRe.exec(String(html || ''))) !== null) {
    const rawHref = (m[1] || '').trim();
    const anchorText = decodeEntities(String(m[2] || '').replace(/<[^>]+>/g, ' '));
    if (!rawHref || /^(mailto:|tel:|javascript:|data:)/i.test(rawHref)) continue;
    try {
      const abs = new URL(rawHref, baseUrl);
      if (abs.origin !== baseOrigin) continue;
      abs.hash = '';
      const cleanUrl = abs.toString();
      if (cleanUrl === baseUrl) continue;
      const pathAndText = `${abs.pathname} ${anchorText}`;
      if (!PRIORITY_PAGE_RE.test(pathAndText)) continue;
      if (seen.has(cleanUrl)) continue;
      seen.add(cleanUrl);
      const score = /contact/i.test(pathAndText) ? 3 : /about|team/i.test(pathAndText) ? 2 : 1;
      candidates.push({ url: cleanUrl, score });
    } catch {
      // ignore invalid href
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates.slice(0, maxLinks).map((c) => c.url);
}

/**
 * Extracts emails from HTML separating Structured Data (JSON-LD), mailto: links, Footer/Header, and Visible Text.
 */
export function extractEmailsFromHtmlDocument(html, pageUrl) {
  const rawHtml = String(html || '');
  const collected = [];

  // 1. Structured Data (JSON-LD)
  const ldRe = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let ldMatch;
  while ((ldMatch = ldRe.exec(rawHtml)) !== null) {
    const block = ldMatch[1] || '';
    const found = extractEmailsFromTextBlock(block, {
      sourceUrl: pageUrl,
      extractionMethod: 'Structured Data (JSON-LD)',
      verificationStatus: 'Page Verified',
    });
    collected.push(...found);
  }

  // 2. Explicit mailto: links
  const mailtoRe = /href=["']mailto:([^"'?#]+)/gi;
  let mtMatch;
  while ((mtMatch = mailtoRe.exec(rawHtml)) !== null) {
    const found = extractEmailsFromTextBlock(`mailto:${mtMatch[1]}`, {
      sourceUrl: pageUrl,
      extractionMethod: 'Mailto Link',
      verificationStatus: 'Page Verified',
    });
    collected.push(...found);
  }

  // 3. Footer / Header sections
  const fhRe = /<(footer|header)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let fhMatch;
  while ((fhMatch = fhRe.exec(rawHtml)) !== null) {
    const stripped = decodeEntities(fhMatch[2].replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>/gi, ' '));
    const found = extractEmailsFromTextBlock(stripped, {
      sourceUrl: pageUrl,
      extractionMethod: fhMatch[1].toLowerCase() === 'footer' ? 'Page Footer' : 'Page Header',
      verificationStatus: 'Page Verified',
    });
    collected.push(...found);
  }

  // 4. Visible Page Body Text (strip scripts/styles/tags)
  const bodyNoScripts = rawHtml
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
  const visibleText = decodeEntities(bodyNoScripts);
  const visibleFound = extractEmailsFromTextBlock(visibleText, {
    sourceUrl: pageUrl,
    extractionMethod: 'Visible Webpage Text',
    verificationStatus: 'Page Verified',
  });
  collected.push(...visibleFound);

  return collected;
}

/**
 * Researches a list of explicitly user-selected public URLs safely.
 */
export async function runAuthorizedWebResearch({
  urls,
  deduplicator,
  queue,
  fetchPageFn,
  checkRobotsFn,
  maxSubPagesPerSite = 4,
  onProgress,
  onBatch,
}) {
  const robotsCache = new Map();
  const targetList = Array.isArray(urls) ? urls.filter(Boolean) : [];
  const report = {
    sitesAttempted: 0,
    pagesScanned: 0,
    skippedSites: [],
  };

  for (let i = 0; i < targetList.length; i++) {
    if (queue) {
      const ok = await queue.checkpoint();
      if (!ok) return { cancelled: true, ...report };
    }

    const startUrl = targetList[i];
    report.sitesAttempted += 1;

    if (onProgress) {
      onProgress({
        stage: `Researching ${startUrl}`,
        processed: i,
        total: targetList.length,
        percent: Math.round((i / Math.max(1, targetList.length)) * 100),
      });
    }

    const homeRes = await fetchPublicWebpageSafe(startUrl, {
      fetchPageFn,
      checkRobotsFn,
      robotsCache,
      retries: 1,
    });

    if (!homeRes.ok) {
      report.skippedSites.push({ url: startUrl, reason: homeRes.reason || 'Unavailable' });
      continue;
    }

    report.pagesScanned += 1;
    const homeEmails = extractEmailsFromHtmlDocument(homeRes.html, homeRes.finalUrl);
    for (const item of homeEmails) {
      deduplicator.add(item);
    }
    if (onBatch) onBatch(deduplicator.getUniqueRecords(), deduplicator.getStats());

    const subUrls = extractRelevantInternalLinks(homeRes.html, homeRes.finalUrl, maxSubPagesPerSite);
    for (const subUrl of subUrls) {
      if (queue) {
        const ok = await queue.checkpoint();
        if (!ok) return { cancelled: true, ...report };
      }
      const subRes = await fetchPublicWebpageSafe(subUrl, {
        fetchPageFn,
        checkRobotsFn,
        robotsCache,
        retries: 0,
      });
      if (!subRes.ok) continue;
      report.pagesScanned += 1;
      const subEmails = extractEmailsFromHtmlDocument(subRes.html, subRes.finalUrl);
      for (const item of subEmails) {
        deduplicator.add(item);
      }
      if (onBatch) onBatch(deduplicator.getUniqueRecords(), deduplicator.getStats());
    }

    if (onProgress) {
      onProgress({
        stage: `Completed ${i + 1} / ${targetList.length} selected sites`,
        processed: i + 1,
        total: targetList.length,
        percent: Math.round(((i + 1) / Math.max(1, targetList.length)) * 100),
      });
    }
  }

  return { cancelled: false, ...report };
}
