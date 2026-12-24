/**
 * Advance Toolkit — Email Verification Types & Client Engine (Web App)
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

export type EmailVerificationStatus =
  | 'VALID'
  | 'INVALID'
  | 'RISKY'
  | 'CATCH-ALL'
  | 'UNKNOWN'
  | 'UNVERIFIABLE';

export interface EmailVerificationResult {
  email: string;
  domain: string;
  syntaxStatus: string;
  domainStatus: string;
  mxStatus: string;
  mailServer: string;
  disposableStatus: string;
  roleBasedStatus: string;
  freeProviderStatus: string;
  catchAllStatus: string;
  smtpStatus: string;
  finalStatus: EmailVerificationStatus;
  retryable: boolean;
  reason: string;
  verifiedAt: string;
  providerUsed?: string;
}

export const DEFAULT_DISPOSABLE_DOMAINS = [
  '10minutemail.com', '10minutemail.net', '20minutemail.com', '33mail.com',
  'anonbox.net', 'burnermail.io', 'clrmail.com', 'deadaddress.com',
  'discard.email', 'dispostable.com', 'dodgeit.com', 'dodgit.com',
  'dropmail.me', 'emailondeck.com', 'fakeinbox.com', 'fakemail.net',
  'fakemailgenerator.com', 'filzmail.com', 'getairmail.com', 'getnada.com',
  'grr.la', 'guerrillamail.biz', 'guerrillamail.com', 'guerrillamail.de',
  'guerrillamail.info', 'guerrillamail.net', 'guerrillamail.org', 'harakirimail.com',
  'hidemail.de', 'inboxkitten.com', 'incognitomail.org', 'instant-mail.de',
  'jetable.org', 'kasmail.com', 'mail-temporaire.fr', 'mail.tm',
  'mailcatch.com', 'maildrop.cc', 'mailexpire.com', 'mailforspam.com',
  'mailinator.com', 'mailinator.net', 'mailinator2.com', 'mailnesia.com',
  'mailnull.com', 'mailsac.com', 'mintemail.com', 'mohmal.com',
  'mt2014.com', 'my10minutemail.com', 'mytemp.email', 'mytrashmail.com',
  'nada.email', 'neverbox.com', 'nomail.xl.cx', 'nowmymail.com',
  'ownmail.net', 'pokemail.net', 'pookmail.com', 'proxymail.eu',
  'put2.net', 'quickinbox.com', 'receiveee.com', 'rtrtr.com',
  'sharklasers.com', 'shitmail.me', 'shortmail.net', 'sibmail.com',
  'spam4.me', 'spamavert.com', 'spambox.us', 'spamcero.com',
  'spamex.com', 'spamfree24.org', 'spamgourmet.com', 'spamherelots.com',
  'spamhole.com', 'spaml.com', 'spammotel.com', 'spamspot.com',
  'temp-mail.de', 'temp-mail.io', 'temp-mail.org', 'temp-mail.ru',
  'tempail.com', 'tempalias.com', 'tempe-mail.com', 'tempemail.co.za',
  'tempemail.com', 'tempemail.net', 'tempinbox.com', 'tempmail.com',
  'tempmail.de', 'tempmail.dev', 'tempmail.net', 'tempmail.org',
  'tempmail.plus', 'tempmailaddress.com', 'tempomail.fr', 'temporaryemail.net',
  'temporaryinbox.com', 'thankyou2010.com', 'thisisnotmyrealemail.com', 'throwam.com',
  'throwawayemailaddress.com', 'throwawaymail.com', 'tmail.ws', 'tmpmail.net',
  'tmpmail.org', 'trash-mail.at', 'trash-mail.com', 'trash2009.com',
  'trashdevil.com', 'trashemail.de', 'trashmail.at', 'trashmail.com',
  'trashmail.de', 'trashmail.me', 'trashmail.net', 'trashmail.org',
  'trashmailer.com', 'trashymail.com', 'tyldd.com', 'uggsrock.com',
  'wegwerfmail.de', 'wegwerfmail.net', 'wegwerfmail.org', 'wh4f.org',
  'yopmail.com', 'yopmail.fr', 'yopmail.net', 'zippymail.info',
];

export const FREE_EMAIL_PROVIDERS = new Set([
  'gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'live.com',
  'msn.com', 'yahoo.com', 'yahoo.co.uk', 'yahoo.ca', 'yahoo.in', 'ymail.com',
  'rocketmail.com', 'icloud.com', 'me.com', 'mac.com', 'aol.com',
  'proton.me', 'protonmail.com', 'pm.me', 'zoho.com', 'zohomail.com',
  'gmx.com', 'gmx.net', 'mail.com', 'yandex.com', 'yandex.ru',
  'fastmail.com', 'tutanota.com', 'tuta.io', 'hey.com', 'rediffmail.com',
  'mail.ru', 'inbox.lv', 'web.de', 't-online.de', 'cox.net', 'comcast.net',
  'verizon.net', 'att.net', 'sbcglobal.net', 'bellsouth.net',
]);

export function parseBulkEmailInputs(text: string): {
  totalInput: number;
  uniqueEmails: string[];
  duplicateCount: number;
} {
  const lines = String(text || '')
    .split(/[\r\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const items: string[] = [];
  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  for (const line of lines) {
    const matches = line.match(emailRegex);
    if (matches && matches.length > 0 && line.includes(' ') && line.length > matches[0].length + 4) {
      for (const m of matches) items.push(m.toLowerCase());
    } else {
      items.push(line.toLowerCase());
    }
  }
  const seen = new Set<string>();
  const unique: string[] = [];
  let duplicateCount = 0;
  for (const em of items) {
    if (seen.has(em)) {
      duplicateCount++;
      continue;
    }
    seen.add(em);
    unique.push(em);
  }
  return { totalInput: items.length, uniqueEmails: unique, duplicateCount };
}

export function getEmailVerifierDemoList(): string[] {
  return [
    'info@iana.org',
    'support@cloudflare.com',
    'invalid-email-no-at.com',
    'test@mailinator.com',
    'founder@nonexistent-domain-demo-98234.invalid',
    'alex.sample@gmail.com',
  ];
}
