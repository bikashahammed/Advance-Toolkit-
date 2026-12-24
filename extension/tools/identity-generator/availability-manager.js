/**
 * Advance Toolkit — Policy-Compliant Email & Username Availability Manager
 * STRICTLY complies with provider terms:
 *  - NEVER probes external servers, SMTP handshakes, or login pages to verify private accounts.
 *  - Defaults status to 'Unknown' and lets the user manually mark 'Available' or 'Unavailable'
 *    after checking the official provider sign-up page themselves.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { EMAIL_PROVIDER_DOMAINS } from './username-generator.js';

export const AVAILABILITY_STATES = ['Unknown', 'Available', 'Unavailable'];

export function validateUsernameSyntaxForProvider(username, providerDomain = 'gmail.com') {
  const u = String(username || '').trim().toLowerCase();
  if (!u) {
    return { valid: false, reason: 'Username is empty.' };
  }

  if (providerDomain === 'gmail.com') {
    if (u.length < 6 || u.length > 30) {
      return { valid: false, reason: 'Gmail usernames require 6–30 characters.' };
    }
    if (!/^[a-z0-9.]+$/.test(u) || u.startsWith('.') || u.endsWith('.') || u.includes('..')) {
      return {
        valid: false,
        reason: 'Gmail supports letters, numbers, and non-consecutive internal periods only.',
      };
    }
    return { valid: true, reason: 'Matches Gmail handle formatting rules.' };
  }

  if (providerDomain === 'outlook.com') {
    if (u.length < 3 || u.length > 64 || !/^[a-z][a-z0-9._-]*$/.test(u)) {
      return {
        valid: false,
        reason: 'Outlook usernames start with a letter and use a-z, 0-9, ., _, or -.',
      };
    }
    return { valid: true, reason: 'Matches Outlook handle formatting rules.' };
  }

  if (providerDomain === 'yahoo.com') {
    if (u.length < 4 || u.length > 32 || !/^[a-z][a-z0-9._]*$/.test(u)) {
      return {
        valid: false,
        reason: 'Yahoo IDs start with a letter and use 4–32 letters, numbers, ., or _.',
      };
    }
    return { valid: true, reason: 'Matches Yahoo ID formatting rules.' };
  }

  if (providerDomain === 'proton.me') {
    if (u.length < 3 || u.length > 40 || !/^[a-z0-9._-]+$/.test(u) || /^[._-]|[._-]$/.test(u)) {
      return {
        valid: false,
        reason: 'Proton handles use 3–40 letters, numbers, ., _, or - without leading/trailing punctuation.',
      };
    }
    return { valid: true, reason: 'Matches Proton Mail handle formatting rules.' };
  }

  const genericValid = /^[a-z0-9._-]{3,64}$/.test(u);
  return {
    valid: genericValid,
    reason: genericValid ? 'Matches standard RFC local-part syntax.' : 'Contains invalid local-part characters.',
  };
}

export function evaluateHandleCheck({ username, providerDomain = 'gmail.com', isLocalDuplicate = false }) {
  const syntax = validateUsernameSyntaxForProvider(username, providerDomain);
  const officialProvider = EMAIL_PROVIDER_DOMAINS.find((p) => p.id === providerDomain);

  return {
    availabilityStatus: 'Unknown', // Policy compliant default — never fabricated
    syntaxValid: syntax.valid,
    syntaxNote: syntax.reason,
    localDuplicate: Boolean(isLocalDuplicate),
    officialSignupUrl: officialProvider ? officialProvider.signupUrl : '',
    allOfficialLinks: EMAIL_PROVIDER_DOMAINS,
    complianceNote:
      'Live provider account availability cannot be verified without checking the official sign-up page. Status defaults to Unknown.',
  };
}
