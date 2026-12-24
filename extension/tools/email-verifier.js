/**
 * Advance Toolkit — Email Verification Engine (Extension Shared Module)
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

export const EMAIL_STATUSES = [
  'VALID',
  'INVALID',
  'RISKY',
  'CATCH-ALL',
  'UNKNOWN',
  'UNVERIFIABLE',
];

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

export const ROLE_BASED_PREFIXES = new Set([
  'abuse', 'accounts', 'accounting', 'admin', 'administrator', 'billing',
  'careers', 'compliance', 'contact', 'contactus', 'customerservice', 'demo',
  'dispatch', 'donations', 'editor', 'enquiries', 'enquiry', 'feedback',
  'finance', 'general', 'hello', 'help', 'helpdesk', 'hi', 'hostmaster',
  'hr', 'info', 'information', 'inquiries', 'inquiry', 'investor', 'jobs',
  'legal', 'mail', 'marketing', 'media', 'members', 'news', 'newsletter',
  'no-reply', 'noc', 'noreply', 'office', 'ops', 'orders', 'partners',
  'postmaster', 'pr', 'press', 'privacy', 'purchasing', 'reception',
  'recruit', 'recruiting', 'reservations', 'root', 'sales', 'security',
  'service', 'services', 'shipping', 'social', 'staff', 'subscribe',
  'support', 'sysadmin', 'team', 'tech', 'unsubscribe', 'webmaster',
]);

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

export function parseBulkEmailInputs(text) {
  const lines = String(text || '').split(/[\r\n,;]+/).map((s) => s.trim()).filter(Boolean);
  const items = [];
  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  for (const line of lines) {
    const matches = line.match(emailRegex);
    if (matches && matches.length > 0 && line.includes(' ') && line.length > matches[0].length + 4) {
      for (const m of matches) items.push(m.toLowerCase());
    } else {
      items.push(line.toLowerCase());
    }
  }
  const seen = new Set();
  const unique = [];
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

export function validateEmailSyntax(rawEmail) {
  const email = String(rawEmail || '').trim().toLowerCase();
  if (!email) return { valid: false, reason: 'Empty email address' };
  if (/\s/.test(email)) return { valid: false, reason: 'Contains whitespace characters' };
  const atCount = (email.match(/@/g) || []).length;
  if (atCount === 0) return { valid: false, reason: 'Missing @ symbol' };
  if (atCount > 1) return { valid: false, reason: 'Contains multiple @ symbols' };

  const [local, domain] = email.split('@');
  if (!local || local.length > 64) return { valid: false, reason: 'Local part empty or exceeds 64 chars' };
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) {
    return { valid: false, reason: 'Invalid dot placement in local part' };
  }
  if (!/^[a-z0-9!#$%&'*+/=?^_`{|}~.-]+$/i.test(local)) {
    return { valid: false, reason: 'Invalid characters in local part' };
  }
  if (!domain || domain.length > 253 || !domain.includes('.')) {
    return { valid: false, reason: 'Malformed domain name' };
  }
  if (domain.startsWith('.') || domain.endsWith('.') || domain.includes('..')) {
    return { valid: false, reason: 'Invalid dot placement in domain' };
  }
  const labels = domain.split('.');
  const tld = labels[labels.length - 1];
  if (!tld || tld.length < 2 || !/^[a-z]{2,24}$/i.test(tld)) {
    return { valid: false, reason: 'Invalid top-level domain (TLD)' };
  }
  for (const lbl of labels) {
    if (!lbl || lbl.length > 63 || !/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/i.test(lbl)) {
      return { valid: false, reason: `Invalid domain label "${lbl}"` };
    }
  }
  if (['invalid', 'example', 'test', 'localhost', 'local'].includes(tld)) {
    return { valid: false, reason: `Reserved non-routable TLD (.${tld})`, reservedTld: true };
  }
  return { valid: true, local, domain, email };
}

export function isRoleBasedLocal(local) {
  const clean = String(local || '').toLowerCase().split('+')[0];
  return ROLE_BASED_PREFIXES.has(clean);
}

export function isDisposableDomain(domain, customList = []) {
  const dom = String(domain || '').toLowerCase();
  const set = new Set([...DEFAULT_DISPOSABLE_DOMAINS, ...customList.map((d) => String(d).trim().toLowerCase()).filter(Boolean)]);
  if (set.has(dom)) return true;
  const parts = dom.split('.');
  if (parts.length > 2) {
    const root = parts.slice(-2).join('.');
    if (set.has(root)) return true;
  }
  return false;
}

export function isFreeEmailDomain(domain) {
  return FREE_EMAIL_PROVIDERS.has(String(domain || '').toLowerCase());
}

async function queryDoH(name, type, timeoutMs = 4500) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`https://dns.google/resolve?name=${encodeURIComponent(name)}&type=${type}`, {
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`DoH HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

export async function verifyEmailDnsLocally(rawEmail, customDisposableDomains = []) {
  const now = new Date().toISOString();
  const email = String(rawEmail || '').trim().toLowerCase();
  const syn = validateEmailSyntax(email);

  if (!syn.valid) {
    return {
      email,
      domain: email.split('@')[1] || '',
      syntaxStatus: 'Invalid',
      domainStatus: 'Not Checked',
      mxStatus: 'Not Checked',
      mailServer: '—',
      disposableStatus: 'No',
      roleBasedStatus: 'No',
      freeProviderStatus: 'No',
      catchAllStatus: 'Not Applicable',
      smtpStatus: 'Skipped (Syntax Error)',
      finalStatus: 'INVALID',
      retryable: false,
      reason: syn.reason,
      verifiedAt: now,
    };
  }

  const disposable = isDisposableDomain(syn.domain, customDisposableDomains);
  const roleBased = isRoleBasedLocal(syn.local);
  const freeProvider = isFreeEmailDomain(syn.domain);

  let mxRecords = [];
  let domainResolved = false;
  let tempDnsFailure = false;
  let nullMx = false;

  try {
    const [mxRes, aRes, aaaaRes] = await Promise.all([
      queryDoH(syn.domain, 'MX'),
      queryDoH(syn.domain, 'A'),
      queryDoH(syn.domain, 'AAAA'),
    ]);

    if (mxRes.Status === 3 && aRes.Status === 3) {
      return {
        email,
        domain: syn.domain,
        syntaxStatus: 'Valid',
        domainStatus: 'Nonexistent (NXDOMAIN)',
        mxStatus: 'Missing',
        mailServer: '—',
        disposableStatus: disposable ? 'Yes' : 'No',
        roleBasedStatus: roleBased ? 'Yes' : 'No',
        freeProviderStatus: freeProvider ? 'Yes' : 'No',
        catchAllStatus: 'Not Applicable',
        smtpStatus: 'Skipped (Domain NXDOMAIN)',
        finalStatus: 'INVALID',
        retryable: false,
        reason: 'Domain does not exist in public DNS (NXDOMAIN).',
        verifiedAt: now,
      };
    }

    if (mxRes.Status === 2 && aRes.Status === 2) {
      tempDnsFailure = true;
    }

    const mxAns = Array.isArray(mxRes.Answer) ? mxRes.Answer.filter((a) => a.type === 15) : [];
    for (const ans of mxAns) {
      const parts = String(ans.data || '').trim().split(/\s+/);
      const prio = Number(parts[0] || 0);
      const host = String(parts[1] || '').replace(/\.$/, '').toLowerCase();
      if (prio === 0 && (!host || host === '.')) {
        nullMx = true;
      } else if (host) {
        mxRecords.push({ priority: prio, exchange: host });
      }
    }
    mxRecords.sort((a, b) => a.priority - b.priority);

    const hasA = Array.isArray(aRes.Answer) && aRes.Answer.length > 0;
    const hasAAAA = Array.isArray(aaaaRes.Answer) && aaaaRes.Answer.length > 0;
    domainResolved = hasA || hasAAAA || mxRecords.length > 0 || mxRes.Status === 0 || aRes.Status === 0;
  } catch (err) {
    return {
      email,
      domain: syn.domain,
      syntaxStatus: 'Valid',
      domainStatus: 'Lookup Timeout / Network Error',
      mxStatus: 'Lookup Failed',
      mailServer: '—',
      disposableStatus: disposable ? 'Yes' : 'No',
      roleBasedStatus: roleBased ? 'Yes' : 'No',
      freeProviderStatus: freeProvider ? 'Yes' : 'No',
      catchAllStatus: 'Unknown',
      smtpStatus: 'Skipped (DNS Network Timeout)',
      finalStatus: 'UNKNOWN',
      retryable: true,
      reason: `Temporary DNS lookup failure (${err?.message || 'timeout'}). Retry safely.`,
      verifiedAt: now,
    };
  }

  if (tempDnsFailure && !domainResolved) {
    return {
      email,
      domain: syn.domain,
      syntaxStatus: 'Valid',
      domainStatus: 'Temporary DNS Failure (SERVFAIL)',
      mxStatus: 'Unknown',
      mailServer: '—',
      disposableStatus: disposable ? 'Yes' : 'No',
      roleBasedStatus: roleBased ? 'Yes' : 'No',
      freeProviderStatus: freeProvider ? 'Yes' : 'No',
      catchAllStatus: 'Unknown',
      smtpStatus: 'Deferred',
      finalStatus: 'UNKNOWN',
      retryable: true,
      reason: 'DNS server returned SERVFAIL. Temporary error — retry later.',
      verifiedAt: now,
    };
  }

  if (nullMx || mxRecords.length === 0) {
    return {
      email,
      domain: syn.domain,
      syntaxStatus: 'Valid',
      domainStatus: domainResolved ? 'Valid' : 'Unresolvable',
      mxStatus: nullMx ? 'Null MX (Domain Refuses Email)' : 'No MX Records Found',
      mailServer: '—',
      disposableStatus: disposable ? 'Yes' : 'No',
      roleBasedStatus: roleBased ? 'Yes' : 'No',
      freeProviderStatus: freeProvider ? 'Yes' : 'No',
      catchAllStatus: 'Not Applicable',
      smtpStatus: 'Skipped (No Receiving MX)',
      finalStatus: 'INVALID',
      retryable: false,
      reason: nullMx
        ? 'Domain explicitly publishes RFC 7505 Null MX (cannot receive mail).'
        : 'Domain has no MX mail-exchange records configured.',
      verifiedAt: now,
    };
  }

  const primaryMx = mxRecords[0].exchange;

  if (disposable) {
    return {
      email,
      domain: syn.domain,
      syntaxStatus: 'Valid',
      domainStatus: 'Valid',
      mxStatus: `Verified (${mxRecords.length} MX)`,
      mailServer: primaryMx,
      disposableStatus: 'Yes (Disposable)',
      roleBasedStatus: roleBased ? 'Yes' : 'No',
      freeProviderStatus: freeProvider ? 'Yes' : 'No',
      catchAllStatus: 'Unknown',
      smtpStatus: 'Not Checked (Disposable Flagged)',
      finalStatus: 'RISKY',
      retryable: false,
      reason: 'Disposable / temporary throwaway email domain detected.',
      verifiedAt: now,
    };
  }

  if (roleBased) {
    return {
      email,
      domain: syn.domain,
      syntaxStatus: 'Valid',
      domainStatus: 'Valid',
      mxStatus: `Verified (${mxRecords.length} MX)`,
      mailServer: primaryMx,
      disposableStatus: 'No',
      roleBasedStatus: `Yes (${syn.local.split('+')[0]}@)`,
      freeProviderStatus: freeProvider ? 'Yes' : 'No',
      catchAllStatus: 'Unknown',
      smtpStatus: 'Requires Backend SMTP / API',
      finalStatus: 'RISKY',
      retryable: false,
      reason: `Role-based inbox (${syn.local}@) identified; shared department addresses carry higher bounce/complaint risk.`,
      verifiedAt: now,
    };
  }

  return {
    email,
    domain: syn.domain,
    syntaxStatus: 'Valid',
    domainStatus: 'Valid',
    mxStatus: `Verified (${mxRecords.length} MX)`,
    mailServer: primaryMx,
    disposableStatus: 'No',
    roleBasedStatus: 'No',
    freeProviderStatus: freeProvider ? 'Yes (Free Provider)' : 'No (Company Domain)',
    catchAllStatus: 'Unknown (Needs SMTP/API)',
    smtpStatus: 'Unavailable in Browser-Only Mode',
    finalStatus: 'UNVERIFIABLE',
    retryable: false,
    reason: 'Syntax, domain DNS, and receiving MX servers verified. Configure optional Backend SMTP/API URL to probe individual mailbox existence.',
    verifiedAt: now,
  };
}

export function getEmailVerifierDemoList() {
  return [
    'info@iana.org',
    'support@cloudflare.com',
    'invalid-email-no-at.com',
    'test@mailinator.com',
    'founder@nonexistent-domain-demo-98234.invalid',
    'alex.sample@gmail.com',
  ];
}
