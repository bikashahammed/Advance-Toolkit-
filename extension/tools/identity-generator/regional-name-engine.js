/**
 * Advance Toolkit — Weighted Regional Name & Naming-Convention Engine
 * Generates realistic fictional names honoring country order, style, gender & middle-name rules.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { cleanNameEntry, getRegionConfig, REGION_CATALOG } from './name-database.js';

function pickWeighted(items, rng = Math.random) {
  if (!items || !items.length) return '';
  // Slight bell-curve bias toward earlier curated frequency rows while still exploring full pool
  const roll = rng();
  const skewed = roll < 0.7 ? Math.pow(rng(), 1.35) : rng();
  const idx = Math.min(items.length - 1, Math.floor(skewed * items.length));
  return items[idx];
}

export function resolveEffectiveGender(requestedGender, rng = Math.random) {
  const g = String(requestedGender || 'random').toLowerCase();
  if (g === 'male' || g === 'female' || g === 'neutral') return g;
  const roll = rng();
  if (roll < 0.43) return 'male';
  if (roll < 0.86) return 'female';
  return 'neutral';
}

export function resolveEffectiveStyle(requestedStyle, rng = Math.random) {
  const s = String(requestedStyle || 'random').toLowerCase();
  if (s === 'modern' || s === 'traditional' || s === 'professional') return s;
  if (s === 'international') return 'international';
  const styles = ['modern', 'traditional', 'professional'];
  return styles[Math.floor(rng() * styles.length)];
}

function collectPoolForStyle(genderPool, style, customEntries = []) {
  const all = [
    ...(genderPool.modern || []),
    ...(genderPool.traditional || []),
    ...(genderPool.professional || []),
    ...customEntries,
  ];
  if (style === 'international') {
    return all;
  }
  const primary = [...(genderPool[style] || []), ...customEntries];
  return primary.length ? [...primary, ...all.slice(0, 6)] : all;
}

export function generateRegionalName({
  region = 'RANDOM',
  gender = 'random',
  style = 'random',
  includeMiddleName = 'auto', // 'always' | 'never' | 'auto'
  includeNativeScript = true,
  customPacks = [],
  rng = Math.random,
} = {}) {
  const isInternationalStyle = String(style).toLowerCase() === 'international';
  const regionObj = getRegionConfig(region);
  const effGender = resolveEffectiveGender(gender, rng);
  const effStyle = resolveEffectiveStyle(style, rng);

  const matchingPacks = (customPacks || []).filter(
    (p) => p.region === regionObj.code || isInternationalStyle
  );

  const customFirst = matchingPacks.flatMap((p) =>
    effGender === 'male'
      ? p.maleFirst || []
      : effGender === 'female'
      ? p.femaleFirst || []
      : p.neutralFirst || []
  );
  const customMiddle = matchingPacks.flatMap((p) => p.middle || []);
  const customLast = matchingPacks.flatMap((p) => p.last || []);

  // Cross-cultural pool blend when International style is selected
  let firstPool;
  let lastPool;
  let middlePool;

  if (isInternationalStyle) {
    firstPool = REGION_CATALOG.flatMap((r) => {
      const gp =
        effGender === 'male'
          ? r.maleFirst
          : effGender === 'female'
          ? r.femaleFirst
          : r.neutralFirst;
      return [...gp.modern, ...gp.traditional, ...gp.professional];
    }).concat(customFirst);

    lastPool = REGION_CATALOG.flatMap((r) => r.last).concat(customLast);
    middlePool = REGION_CATALOG.flatMap((r) => r.middle).concat(customMiddle);
  } else {
    const genderPool =
      effGender === 'male'
        ? regionObj.maleFirst
        : effGender === 'female'
        ? regionObj.femaleFirst
        : regionObj.neutralFirst;

    firstPool = collectPoolForStyle(genderPool, effStyle, customFirst);
    lastPool = [...regionObj.last, ...customLast];
    middlePool = [...regionObj.middle, ...customMiddle];
  }

  const rawFirst = pickWeighted(firstPool, rng);
  let rawLast = pickWeighted(lastPool, rng);
  // Avoid identical first and last names
  if (rawLast.toLowerCase() === rawFirst.toLowerCase() && lastPool.length > 1) {
    rawLast = lastPool.find((l) => l.toLowerCase() !== rawFirst.toLowerCase()) || rawLast;
  }

  const maleOnlyMid = new Set(['uddin', 'bin', 'hasan', 'hossain', 'ul', 'al', 'kumar', 'prasad', 'nath', 'chandra', 'rao', 'raj', 'shankar', 'mohan', 'ali', 'hussain', 'raza', 'ullah', 'din', 'nawaz', 'james', 'arthur', 'john', 'albert', 'lloyd', 'hugh', 'paul', 'jean', 'marc', 'andre', 'luc', 'scott', 'mark', 'glen', 'karl', 'otto', 'ernst', 'georg', 'hans', 'jose', 'luis', 'angel', 'henrique', 'eduardo', 'cesar', 'pietro', 'paolo', 'carlo', 'marco']);
  const femaleOnlyMid = new Set(['akter', 'binte', 'jahan', 'khatun', 'ara', 'devi', 'kumari', 'bala', 'bano', 'begum', 'rose', 'may', 'jane', 'louise', 'claire', 'anne', 'fay', 'marie', 'mae', 'ann', 'grace', 'lynn', 'luise', 'sophie', 'maria', 'rosa', 'elena', 'anna', 'carmen', 'pilar', 'isabel', 'clara', 'luiza', 'paula', 'jade', 'rae']);
  const genderSafeMiddlePool = (middlePool || []).filter((m) => {
    const low = String(m || '').trim().toLowerCase();
    if (!low) return false;
    if (effGender === 'male') return !femaleOnlyMid.has(low);
    if (effGender === 'female') return !maleOnlyMid.has(low);
    return true;
  });
  const activeMiddlePool = genderSafeMiddlePool.length ? genderSafeMiddlePool : middlePool;

  let useMiddle = false;
  if (includeMiddleName === true || includeMiddleName === 'always') {
    useMiddle = activeMiddlePool.length > 0;
  } else if (includeMiddleName === false || includeMiddleName === 'never') {
    useMiddle = false;
  } else {
    useMiddle = activeMiddlePool.length > 0 && rng() < (regionObj.nameOrder === 'eastern' ? 0.0 : 0.45);
  }

  const rawMiddle = useMiddle ? pickWeighted(activeMiddlePool, rng) : '';
  const firstName = cleanNameEntry(rawFirst);
  const middleName = rawMiddle ? cleanNameEntry(rawMiddle) : '';
  const lastName = cleanNameEntry(rawLast);

  let fullName;
  if (regionObj.nameOrder === 'eastern' && !isInternationalStyle) {
    fullName = [lastName, firstName].filter(Boolean).join(' ');
  } else {
    fullName = [firstName, middleName, lastName].filter(Boolean).join(' ');
  }

  let nativeName = '';
  if (includeNativeScript && regionObj.nativeScriptSamples?.map) {
    const map = regionObj.nativeScriptSamples.map;
    const nFirst = map[firstName] || '';
    const nLast = map[lastName] || '';
    if (nFirst && nLast) {
      nativeName =
        regionObj.nameOrder === 'eastern' ? `${nLast} ${nFirst}` : `${nFirst} ${nLast}`;
    } else if (nFirst || nLast) {
      nativeName = nFirst || nLast;
    }
  }

  const genderDisplay =
    effGender === 'male'
      ? 'Male'
      : effGender === 'female'
      ? 'Female'
      : 'Non-Binary / Gender-Neutral';

  return {
    firstName,
    middleName,
    lastName,
    fullName,
    nativeName,
    genderKey: effGender,
    gender: genderDisplay,
    styleKey: effStyle,
    style: effStyle.charAt(0).toUpperCase() + effStyle.slice(1),
    regionCode: regionObj.code,
    regionName: regionObj.name,
    nameOrder: regionObj.nameOrder,
  };
}
