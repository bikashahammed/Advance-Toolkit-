/**
 * Advance Toolkit — Username & Full Name Session/IndexedDB Deduplicator
 * Prevents repetitive generated identities and repeated usernames across batches.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { idbClear, idbGetAll, idbPut, STORES } from './dataset-manager.js';

export class IdentityDeduplicator {
  constructor() {
    this.usedFullNames = new Set();
    this.usedUsernames = new Set();
    this.hydrated = false;
  }

  async hydrate() {
    if (this.hydrated) return;
    const rows = await idbGetAll(STORES.USED_IDS);
    for (const row of rows) {
      if (row.type === 'name' && row.value) this.usedFullNames.add(row.value);
      if (row.type === 'username' && row.value) this.usedUsernames.add(row.value);
    }
    this.hydrated = true;
  }

  isNameUsed(fullName) {
    return this.usedFullNames.has(String(fullName || '').trim().toLowerCase());
  }

  isUsernameUsed(username) {
    return this.usedUsernames.has(String(username || '').trim().toLowerCase());
  }

  async registerIdentity({ fullName, username }) {
    const cleanName = String(fullName || '').trim().toLowerCase();
    const cleanUser = String(username || '').trim().toLowerCase();
    const writes = [];
    if (cleanName && !this.usedFullNames.has(cleanName)) {
      this.usedFullNames.add(cleanName);
      writes.push(
        idbPut(STORES.USED_IDS, {
          key: `name:${cleanName}`,
          type: 'name',
          value: cleanName,
          createdAt: new Date().toISOString(),
        })
      );
    }
    if (cleanUser && !this.usedUsernames.has(cleanUser)) {
      this.usedUsernames.add(cleanUser);
      writes.push(
        idbPut(STORES.USED_IDS, {
          key: `user:${cleanUser}`,
          type: 'username',
          value: cleanUser,
          createdAt: new Date().toISOString(),
        })
      );
    }
    if (writes.length) {
      await Promise.all(writes);
    }
  }

  getStats() {
    return {
      uniqueNamesTracked: this.usedFullNames.size,
      uniqueUsernamesTracked: this.usedUsernames.size,
    };
  }

  async clearAll() {
    this.usedFullNames.clear();
    this.usedUsernames.clear();
    await idbClear(STORES.USED_IDS);
  }
}
