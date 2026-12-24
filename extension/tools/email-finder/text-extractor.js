/**
 * Advance Toolkit — Chunked Text Extractor Module
 * Extracts, normalizes, classifies, and deduplicates all email addresses across large texts.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { parseEmailsFromTextChunk } from './email-parser.js';
import { normalizeEmailCandidate } from './email-normalizer.js';
import { classifyFoundEmail } from './email-classifier.js';

/**
 * Extracts normalized email records from a single text block or line range.
 */
export function extractEmailsFromTextBlock(text, options = {}) {
  const sourceUrl = options.sourceUrl || 'Pasted Text';
  const defaultMethod = options.extractionMethod || 'Text Extraction';
  const verificationStatus = options.verificationStatus || 'Unverified';
  const rawMatches = parseEmailsFromTextChunk(text);
  const extracted = [];

  for (const m of rawMatches) {
    const norm = normalizeEmailCandidate(m.raw);
    if (!norm) continue;
    const cls = classifyFoundEmail(norm.email, norm.localPart, norm.domain);
    extracted.push({
      email: norm.email,
      displayEmail: norm.displayEmail,
      localPart: norm.localPart,
      domain: norm.domain,
      emailType: cls.emailType,
      isGmail: cls.isGmail,
      isOutlook: cls.isOutlook,
      isYahoo: cls.isYahoo,
      isFreeProvider: cls.isFreeProvider,
      isEducational: cls.isEducational,
      isGovernment: cls.isGovernment,
      isDepartmental: cls.isDepartmental,
      isCustomDomain: cls.isCustomDomain,
      isBusiness: cls.isBusiness,
      sourceUrl,
      extractionMethod: m.isMailto ? 'Mailto Link' : defaultMethod,
      verificationStatus,
    });
  }
  return extracted;
}

/**
 * Processes massive copied text in line chunks without freezing the UI.
 */
export async function extractEmailsInChunks({
  text,
  deduplicator,
  queue,
  chunkSize = 350,
  sourceUrl = 'Pasted Text',
  onProgress,
  onBatch,
}) {
  const lines = String(text || '').split(/\r?\n/);
  const totalLines = lines.length;
  let processedLines = 0;

  for (let i = 0; i < totalLines; i += chunkSize) {
    if (queue) {
      const ok = await queue.checkpoint();
      if (!ok) {
        return { cancelled: true, processedLines, totalLines };
      }
    }

    const slice = lines.slice(i, i + chunkSize);
    const chunkText = slice.join('\n');
    const items = extractEmailsFromTextBlock(chunkText, {
      sourceUrl,
      extractionMethod: 'Text Extraction',
      verificationStatus: 'Unverified',
    });

    let netNew = 0;
    for (const item of items) {
      // Try finding an explicit URL on the same line if email came from SERP/listing text
      if (sourceUrl === 'Pasted Text') {
        const lineWithEmail = slice.find((ln) => ln.toLowerCase().includes(item.email));
        const inlineUrlMatch = lineWithEmail && lineWithEmail.match(/https?:\/\/[^\s<>"'`)\]]+/i);
        if (inlineUrlMatch && inlineUrlMatch[0]) {
          item.sourceUrl = inlineUrlMatch[0].replace(/[.,;!?)]+$/, '');
        }
      }
      if (deduplicator.add(item)) netNew += 1;
    }

    processedLines = Math.min(totalLines, i + chunkSize);
    if (onBatch && (netNew > 0 || items.length > 0)) {
      onBatch(deduplicator.getUniqueRecords(), deduplicator.getStats());
    }
    if (onProgress) {
      const percent = totalLines ? Math.round((processedLines / totalLines) * 100) : 100;
      onProgress({
        stage: 'Scanning text',
        processed: processedLines,
        total: totalLines,
        percent,
      });
    }
  }

  return { cancelled: false, processedLines, totalLines };
}
