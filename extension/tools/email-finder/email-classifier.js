/**
 * Advance Toolkit — Email Classifier Module
 * Classifies extracted emails into Gmail, Outlook, Yahoo, Free, Educational, Departmental, or Business/Corporate.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

const GMAIL_DOMAINS = new Set(['gmail.com', 'googlemail.com']);

const OUTLOOK_DOMAINS = new Set([
  'outlook.com',
  'hotmail.com',
  'live.com',
  'msn.com',
  'outlook.co.uk',
  'hotmail.co.uk',
]);

const YAHOO_DOMAINS = new Set([
  'yahoo.com',
  'ymail.com',
  'rocketmail.com',
  'yahoo.co.uk',
  'yahoo.ca',
  'yahoo.in',
  'yahoo.com.au',
]);

const OTHER_FREE_DOMAINS = new Set([
  'icloud.com',
  'me.com',
  'mac.com',
  'aol.com',
  'proton.me',
  'protonmail.com',
  'pm.me',
  'mail.com',
  'gmx.com',
  'gmx.net',
  'zoho.com',
  'yandex.com',
  'yandex.ru',
  'fastmail.com',
  'tutanota.com',
  'tuta.io',
  'inbox.com',
  'rediffmail.com',
]);

const DEPARTMENTAL_PREFIXES = new Set([
  'info',
  'sales',
  'support',
  'contact',
  'hello',
  'hi',
  'admin',
  'office',
  'billing',
  'accounts',
  'accounting',
  'finance',
  'hr',
  'careers',
  'jobs',
  'recruitment',
  'marketing',
  'press',
  'media',
  'pr',
  'team',
  'service',
  'services',
  'customerservice',
  'help',
  'helpdesk',
  'enquiries',
  'inquiries',
  'enquiry',
  'inquiry',
  'general',
  'reception',
  'orders',
  'booking',
  'bookings',
  'reservations',
  'legal',
  'privacy',
  'compliance',
  'security',
  'feedback',
  'partnerships',
  'partner',
  'webmaster',
  'mail',
  'newsletter',
  'noreply',
  'no-reply',
]);

export function classifyFoundEmail(email, localPart, domain) {
  const dom = String(domain || '').toLowerCase();
  const local = String(localPart || '').toLowerCase();
  const baseLocal = local.split('+')[0];

  const isGmail = GMAIL_DOMAINS.has(dom);
  const isOutlook = OUTLOOK_DOMAINS.has(dom);
  const isYahoo = YAHOO_DOMAINS.has(dom);
  const isFreeProvider = isGmail || isOutlook || isYahoo || OTHER_FREE_DOMAINS.has(dom);
  const isEducational =
    dom.endsWith('.edu') ||
    /\.edu\.[a-z]{2}$/i.test(dom) ||
    /\.ac\.[a-z]{2}$/i.test(dom);
  const isGovernment =
    dom.endsWith('.gov') ||
    /\.gov\.[a-z]{2}$/i.test(dom) ||
    dom.endsWith('.mil');
  const isDepartmental = DEPARTMENTAL_PREFIXES.has(baseLocal);
  const isCustomDomain = !isFreeProvider;
  const isBusiness = isCustomDomain && !isEducational && !isGovernment;

  let emailType = 'Business Email';
  if (isGmail) emailType = 'Gmail';
  else if (isOutlook) emailType = 'Outlook';
  else if (isYahoo) emailType = 'Yahoo';
  else if (isFreeProvider) emailType = 'Free Email Provider';
  else if (isEducational) emailType = 'Educational Email';
  else if (isGovernment) emailType = 'Government / Public';
  else if (isDepartmental) emailType = 'Departmental (Business)';
  else emailType = 'Business / Corporate';

  return {
    emailType,
    isGmail,
    isOutlook,
    isYahoo,
    isFreeProvider,
    isEducational,
    isGovernment,
    isDepartmental,
    isCustomDomain,
    isBusiness,
  };
}
