/**
 * Advance Toolkit — Realistic Username & Suggested Email Preview Generator
 * Produces clean, ASCII-safe test handles without impersonating real accounts.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

export const EMAIL_PROVIDER_DOMAINS = [
  { id: 'gmail.com', label: 'Gmail (@gmail.com)', signupUrl: 'https://accounts.google.com/signup' },
  { id: 'outlook.com', label: 'Outlook (@outlook.com)', signupUrl: 'https://signup.live.com/' },
  { id: 'yahoo.com', label: 'Yahoo (@yahoo.com)', signupUrl: 'https://login.yahoo.com/account/create' },
  { id: 'proton.me', label: 'Proton Mail (@proton.me)', signupUrl: 'https://account.proton.me/signup' },
];

export function toAsciiSlug(input) {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function sanitizeCustomDomain(domainInput) {
  let d = String(domainInput || '')
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/[^a-z0-9.-]/g, '');

  if (!d || !d.includes('.')) return 'example.com';
  return d;
}

function resolveSuffix({ numberSuffixMode = 'auto', birthYear = 1995, rng = Math.random }) {
  if (numberSuffixMode === 'none') return '';
  if (numberSuffixMode === 'birth_year') {
    const yy = String(birthYear).slice(-2);
    return rng() < 0.5 ? String(birthYear) : yy;
  }
  if (numberSuffixMode === 'short_digits') {
    return String(10 + Math.floor(rng() * 890));
  }
  // auto: ~40% no suffix, ~60% clean 2-3 digits or short year
  const roll = rng();
  if (roll < 0.42) return '';
  if (roll < 0.72) return String(10 + Math.floor(rng() * 90));
  return String(birthYear).slice(-2);
}

export function buildUsernameCandidates({
  firstName,
  middleName = '',
  lastName,
  separator = 'auto', // 'dot' | 'underscore' | 'none' | 'auto'
  numberSuffixMode = 'auto',
  birthYear = 1995,
  rng = Math.random,
} = {}) {
  const f = toAsciiSlug(firstName) || 'user';
  const m = toAsciiSlug(middleName);
  const l = toAsciiSlug(lastName) || 'test';
  const fInit = f.charAt(0);
  const mInit = m ? m.charAt(0) : '';
  const fShort = f.slice(0, Math.min(3, f.length));
  const suffix = resolveSuffix({ numberSuffixMode, birthYear, rng });

  const chosenSep =
    separator === 'dot'
      ? '.'
      : separator === 'underscore'
      ? '_'
      : separator === 'none'
      ? ''
      : rng() < 0.55
      ? '.'
      : rng() < 0.8
      ? '_'
      : '';

  const basePatterns = [
    `${f}${chosenSep || '.'}${l}`,
    `${f}${l}`,
    `${fInit}${chosenSep === '_' ? '_' : ''}${l}`,
    `${fShort}${chosenSep === '_' ? '_' : '.'}${l}`,
    `${l}${chosenSep || '.'}${f}`,
    mInit ? `${f}${chosenSep || '.'}${mInit}${chosenSep || '.'}${l}` : `${f}${chosenSep || '.'}${l}${Math.floor(1 + rng() * 9)}`,
  ];

  const withSuffix = basePatterns.map((base, idx) => {
    const cleanBase = base.replace(/\.{2,}/g, '.').replace(/^\.+|\.+$/g, '');
    if (!suffix) return cleanBase;
    return idx === 0 && rng() < 0.45 ? cleanBase : `${cleanBase}${suffix}`;
  });

  return Array.from(new Set(withSuffix)).filter((u) => u.length >= 4 && u.length <= 30);
}

export function resolveEmailDomain({ providerDomain = 'gmail.com', customDomain = '' }) {
  if (providerDomain === 'custom') {
    return sanitizeCustomDomain(customDomain);
  }
  const found = EMAIL_PROVIDER_DOMAINS.find((d) => d.id === providerDomain);
  return found ? found.id : 'gmail.com';
}

export function generateUsernameAndEmail({
  firstName,
  middleName = '',
  lastName,
  separator = 'auto',
  numberSuffixMode = 'auto',
  birthYear = 1995,
  providerDomain = 'gmail.com',
  customDomain = '',
  isUsernameTakenFn = null,
  rng = Math.random,
} = {}) {
  const candidates = buildUsernameCandidates({
    firstName,
    middleName,
    lastName,
    separator,
    numberSuffixMode,
    birthYear,
    rng,
  });

  let selectedUsername = candidates[0] || `user.${Math.floor(1000 + rng() * 9000)}`;
  if (typeof isUsernameTakenFn === 'function') {
    const unused = candidates.find((c) => !isUsernameTakenFn(c));
    if (unused) {
      selectedUsername = unused;
    } else {
      let attempt = 0;
      let fallback = `${selectedUsername}${Math.floor(10 + rng() * 989)}`;
      while (isUsernameTakenFn(fallback) && attempt < 15) {
        fallback = `${selectedUsername}${Math.floor(100 + rng() * 8999)}`;
        attempt++;
      }
      selectedUsername = fallback;
      if (!candidates.includes(selectedUsername)) {
        candidates.unshift(selectedUsername);
      }
    }
  }

  const domain = resolveEmailDomain({ providerDomain, customDomain });
  const suggestedEmail = `${selectedUsername}@${domain}`;
  const providerPreviews = EMAIL_PROVIDER_DOMAINS.map((p) => ({
    provider: p.id,
    label: p.label,
    suggestedEmail: `${selectedUsername}@${p.id}`,
    signupUrl: p.signupUrl,
  }));

  if (providerDomain === 'custom') {
    providerPreviews.unshift({
      provider: domain,
      label: `Custom Domain (@${domain})`,
      suggestedEmail,
      signupUrl: '',
    });
  }

  return {
    username: selectedUsername,
    usernameCandidates: candidates,
    emailDomain: domain,
    suggestedEmail,
    providerPreviews,
    emailNotice: 'Suggested Test Email Preview (not an active registered inbox)',
  };
}
