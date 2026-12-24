/**
 * Advance Toolkit — Email Finder Result Manager
 * Manages extracted email records, row selection, category filtering, search, and summary counts.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

export const EMAIL_FINDER_FILTERS = [
  { id: 'ALL', label: 'All Emails' },
  { id: 'GMAIL', label: 'Gmail Only' },
  { id: 'BUSINESS', label: 'Business Emails' },
  { id: 'FREE', label: 'Free Email Providers' },
  { id: 'CUSTOM', label: 'Custom Domain Emails' },
  { id: 'DEPARTMENTAL', label: 'Departmental Emails' },
  { id: 'UNIQUE', label: 'Unique Emails' },
  { id: 'UNVERIFIED', label: 'Unverified Emails' },
];

export class EmailResultManager {
  constructor() {
    this.records = [];
    this.selectedEmails = new Set();
    this.filterKey = 'ALL';
    this.searchQuery = '';
    this.stats = {
      totalRawFound: 0,
      uniqueCount: 0,
      duplicatesRemoved: 0,
    };
  }

  setRecords(records, stats) {
    this.records = Array.isArray(records) ? records : [];
    if (stats) {
      this.stats = { ...stats };
    } else {
      this.stats.uniqueCount = this.records.length;
    }
    const validKeys = new Set(this.records.map((r) => r.email));
    for (const k of Array.from(this.selectedEmails)) {
      if (!validKeys.has(k)) this.selectedEmails.delete(k);
    }
  }

  clear() {
    this.records = [];
    this.selectedEmails.clear();
    this.stats = { totalRawFound: 0, uniqueCount: 0, duplicatesRemoved: 0 };
  }

  toggleSelect(email, checked) {
    const key = String(email || '').toLowerCase();
    if (!key) return;
    if (checked) this.selectedEmails.add(key);
    else this.selectedEmails.delete(key);
  }

  selectAllVisible(visibleRecords, checked) {
    for (const r of visibleRecords) {
      if (checked) this.selectedEmails.add(r.email);
      else this.selectedEmails.delete(r.email);
    }
  }

  getFilteredRecords() {
    const q = String(this.searchQuery || '').trim().toLowerCase();
    return this.records.filter((r) => {
      switch (this.filterKey) {
        case 'GMAIL':
          if (!r.isGmail) return false;
          break;
        case 'BUSINESS':
          if (!r.isBusiness) return false;
          break;
        case 'FREE':
          if (!r.isFreeProvider) return false;
          break;
        case 'CUSTOM':
          if (!r.isCustomDomain) return false;
          break;
        case 'DEPARTMENTAL':
          if (!r.isDepartmental) return false;
          break;
        case 'UNVERIFIED':
          if (r.verificationStatus !== 'Unverified') return false;
          break;
        case 'UNIQUE':
        case 'ALL':
        default:
          break;
      }
      if (q) {
        const hay = `${r.email} ${r.emailType} ${r.domain} ${r.sourceUrl} ${r.extractionMethod} ${r.verificationStatus}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  getSelectedRecords() {
    return this.records.filter((r) => this.selectedEmails.has(r.email));
  }

  getCategoryCounts() {
    let gmail = 0;
    let business = 0;
    let free = 0;
    let custom = 0;
    let departmental = 0;
    let unverified = 0;
    for (const r of this.records) {
      if (r.isGmail) gmail++;
      if (r.isBusiness) business++;
      if (r.isFreeProvider) free++;
      if (r.isCustomDomain) custom++;
      if (r.isDepartmental) departmental++;
      if (r.verificationStatus === 'Unverified') unverified++;
    }
    return {
      total: this.records.length,
      gmail,
      business,
      free,
      custom,
      departmental,
      unverified,
      selected: this.selectedEmails.size,
      ...this.stats,
    };
  }
}
