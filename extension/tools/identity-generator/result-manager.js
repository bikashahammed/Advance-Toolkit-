/**
 * Advance Toolkit — Identity Generator Result Store, Search, Selection & Availability Manager
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { AVAILABILITY_STATES, evaluateHandleCheck } from './availability-manager.js';
import { EMAIL_PROVIDER_DOMAINS, resolveEmailDomain } from './username-generator.js';

export class IdentityResultManager {
  constructor() {
    this.records = [];
    this.selectedIds = new Set();
    this.searchQuery = '';
    this.countryFilter = 'ALL';
    this.availabilityFilter = 'ALL';
  }

  setRecords(newRecords = []) {
    this.records = Array.isArray(newRecords) ? [...newRecords] : [];
    this.selectedIds.clear();
  }

  appendRecords(moreRecords = []) {
    if (!Array.isArray(moreRecords) || !moreRecords.length) return;
    this.records = [...moreRecords, ...this.records];
  }

  replaceRecord(updated) {
    this.records = this.records.map((r) => (r.id === updated.id ? updated : r));
  }

  deleteRecord(id) {
    this.records = this.records.filter((r) => r.id !== id);
    this.selectedIds.delete(id);
  }

  clearAll() {
    this.records = [];
    this.selectedIds.clear();
  }

  toggleSelected(id, force) {
    const next = force !== undefined ? Boolean(force) : !this.selectedIds.has(id);
    if (next) this.selectedIds.add(id);
    else this.selectedIds.delete(id);
  }

  selectAllFiltered() {
    for (const r of this.getFilteredRecords()) {
      this.selectedIds.add(r.id);
    }
  }

  clearSelection() {
    this.selectedIds.clear();
  }

  setAvailabilityStatus(id, nextStatus) {
    if (!AVAILABILITY_STATES.includes(nextStatus)) return null;
    let updated = null;
    this.records = this.records.map((r) => {
      if (r.id === id) {
        updated = { ...r, availabilityStatus: nextStatus };
        return updated;
      }
      return r;
    });
    return updated;
  }

  switchProviderPreview(id, providerDomain, customDomain = '') {
    const resolvedDomain = resolveEmailDomain({ providerDomain, customDomain });
    let updated = null;
    this.records = this.records.map((r) => {
      if (r.id !== id) return r;
      const check = evaluateHandleCheck({
        username: r.username,
        providerDomain: resolvedDomain,
        isLocalDuplicate: r.localDuplicate,
      });
      const matchingPreview = EMAIL_PROVIDER_DOMAINS.find((p) => p.id === resolvedDomain);
      updated = {
        ...r,
        emailDomain: resolvedDomain,
        suggestedEmail: `${r.username}@${resolvedDomain}`,
        syntaxValid: check.syntaxValid,
        syntaxNote: check.syntaxNote,
        officialSignupUrl: matchingPreview ? matchingPreview.signupUrl : r.officialSignupUrl,
        availabilityStatus: 'Unknown',
      };
      return updated;
    });
    return updated;
  }

  setActiveUsernameCandidate(id, newUsername) {
    let updated = null;
    this.records = this.records.map((r) => {
      if (r.id !== id) return r;
      const check = evaluateHandleCheck({
        username: newUsername,
        providerDomain: r.emailDomain,
        isLocalDuplicate: false,
      });
      const providerPreviews = EMAIL_PROVIDER_DOMAINS.map((p) => ({
        provider: p.id,
        label: p.label,
        suggestedEmail: `${newUsername}@${p.id}`,
        signupUrl: p.signupUrl,
      }));
      updated = {
        ...r,
        username: newUsername,
        suggestedEmail: `${newUsername}@${r.emailDomain}`,
        providerPreviews,
        syntaxValid: check.syntaxValid,
        syntaxNote: check.syntaxNote,
        availabilityStatus: 'Unknown',
      };
      return updated;
    });
    return updated;
  }

  getFilteredRecords() {
    const q = this.searchQuery.trim().toLowerCase();
    return this.records.filter((r) => {
      if (this.countryFilter !== 'ALL' && r.countryCode !== this.countryFilter) {
        return false;
      }
      if (this.availabilityFilter !== 'ALL' && r.availabilityStatus !== this.availabilityFilter) {
        return false;
      }
      if (q) {
        const hay = `${r.fullName} ${r.username} ${r.suggestedEmail} ${r.country} ${r.city} ${r.occupation} ${r.company}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  getSelectedRecords() {
    return this.records.filter((r) => this.selectedIds.has(r.id));
  }
}
