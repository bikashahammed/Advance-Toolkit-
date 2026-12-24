/**
 * Advance Toolkit — Identity Generator Favorites Manager (IndexedDB)
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { idbClear, idbDelete, idbGetAll, idbPut, STORES } from './dataset-manager.js';

export async function loadFavoriteIdentities() {
  const list = await idbGetAll(STORES.FAVORITES);
  return list.sort((a, b) => (b.favoritedAt || '').localeCompare(a.favoritedAt || ''));
}

export async function saveFavoriteIdentity(record) {
  if (!record || !record.id) return null;
  const item = {
    ...record,
    favoritedAt: new Date().toISOString(),
  };
  await idbPut(STORES.FAVORITES, item);
  return item;
}

export async function removeFavoriteIdentity(id) {
  await idbDelete(STORES.FAVORITES, id);
}

export async function clearFavoriteIdentities() {
  await idbClear(STORES.FAVORITES);
}
