/**
 * Advance Toolkit — Email Deduplicator Module
 * Deduplicates canonical email addresses while merging source URLs and extraction provenance.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

export class EmailDeduplicator {
  constructor() {
    this.map = new Map();
    this.totalRawFound = 0;
  }

  clear() {
    this.map.clear();
    this.totalRawFound = 0;
  }

  /**
   * Adds a normalized & classified record, returning whether it was a net-new unique email.
   */
  add(record) {
    if (!record || !record.email) return false;
    this.totalRawFound += 1;
    const key = record.email.toLowerCase();

    const existing = this.map.get(key);
    if (!existing) {
      this.map.set(key, {
        ...record,
        email: key,
        sourceUrls: record.sourceUrl ? [record.sourceUrl] : [],
        extractionMethods: record.extractionMethod ? [record.extractionMethod] : [],
        occurrences: 1,
      });
      return true;
    }

    existing.occurrences += 1;
    if (record.sourceUrl && !existing.sourceUrls.includes(record.sourceUrl)) {
      existing.sourceUrls.push(record.sourceUrl);
      if (!existing.sourceUrl || existing.sourceUrl === 'Pasted Text') {
        existing.sourceUrl = record.sourceUrl;
      }
    }
    if (record.extractionMethod && !existing.extractionMethods.includes(record.extractionMethod)) {
      existing.extractionMethods.push(record.extractionMethod);
      if (existing.extractionMethod === 'Text Extraction' && record.extractionMethod !== 'Text Extraction') {
        existing.extractionMethod = record.extractionMethod;
      }
    }
    if (
      existing.verificationStatus === 'Unverified' &&
      record.verificationStatus &&
      record.verificationStatus !== 'Unverified'
    ) {
      existing.verificationStatus = record.verificationStatus;
    }
    return false;
  }

  getUniqueRecords() {
    return Array.from(this.map.values());
  }

  getStats() {
    const uniqueCount = this.map.size;
    return {
      totalRawFound: this.totalRawFound,
      uniqueCount,
      duplicatesRemoved: Math.max(0, this.totalRawFound - uniqueCount),
    };
  }
}
