/**
 * Bikash Ultimate Research Toolkit - Content Extractor Script
 * Runs only on user-initiated extraction for publicly visible DOM content.
 * Never accesses passwords, cookies, tokens, or restricted form inputs.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

(() => {
  const pageUrl = window.location.href;
  const origin = window.location.origin;

  const getMeta = (nameOrProp) => {
    const el = document.querySelector(
      `meta[name="${nameOrProp}"], meta[property="${nameOrProp}"]`
    );
    return el ? (el.getAttribute('content') || '').trim() : '';
  };

  const canonicalEl = document.querySelector('link[rel="canonical"]');
  const canonicalUrl = canonicalEl ? (canonicalEl.getAttribute('href') || '').trim() : '';

  const links = [];
  const seenHref = new Set();
  document.querySelectorAll('a[href]').forEach((a) => {
    const rawHref = a.getAttribute('href') || '';
    if (!rawHref || rawHref.startsWith('javascript:') || rawHref.startsWith('#')) return;
    let resolved = rawHref;
    try {
      resolved = new URL(rawHref, pageUrl).toString();
    } catch {
      return;
    }
    if (!resolved.startsWith('http://') && !resolved.startsWith('https://') && !resolved.startsWith('mailto:') && !resolved.startsWith('tel:')) {
      return;
    }
    const text = (a.textContent || '').replace(/\s+/g, ' ').trim();
    let isInternal = false;
    try {
      isInternal = new URL(resolved).origin === origin;
    } catch {
      isInternal = false;
    }
    const key = `${resolved}::${text}`;
    if (!seenHref.has(key)) {
      seenHref.add(key);
      links.push({
        text: text || '(no anchor text)',
        url: resolved,
        type: isInternal ? 'internal' : 'external',
      });
    }
  });

  const headings = [];
  document.querySelectorAll('h1, h2, h3').forEach((h) => {
    const txt = (h.textContent || '').replace(/\s+/g, ' ').trim();
    if (txt) {
      headings.push({ tag: h.tagName.toLowerCase(), text: txt });
    }
  });

  const publicContacts = {
    emails: [],
    phones: [],
    socialLinks: [],
  };

  const socialHosts = ['linkedin.com', 'facebook.com', 'instagram.com', 'youtube.com', 'x.com', 'twitter.com', 'github.com'];
  links.forEach((l) => {
    if (l.url.startsWith('mailto:')) {
      const email = l.url.replace(/^mailto:/i, '').split('?')[0].trim();
      if (email && !publicContacts.emails.includes(email)) publicContacts.emails.push(email);
    } else if (l.url.startsWith('tel:')) {
      const phone = l.url.replace(/^tel:/i, '').trim();
      if (phone && !publicContacts.phones.includes(phone)) publicContacts.phones.push(phone);
    } else {
      try {
        const host = new URL(l.url).hostname.toLowerCase();
        if (socialHosts.some((s) => host === s || host.endsWith('.' + s))) {
          if (!publicContacts.socialLinks.includes(l.url)) {
            publicContacts.socialLinks.push(l.url);
          }
        }
      } catch {
        // ignore invalid URL
      }
    }
  });

  // Verifiable technology indicators only
  const techIndicators = [];
  const generator = getMeta('generator');
  if (generator) {
    techIndicators.push({ name: generator, category: 'CMS / Generator', evidence: `<meta name="generator" content="${generator}">` });
  }
  const scripts = Array.from(document.querySelectorAll('script[src]')).map((s) => s.getAttribute('src') || '');
  const htmlSample = document.documentElement ? document.documentElement.outerHTML.slice(0, 60000) : '';

  const checks = [
    { name: 'WordPress', category: 'CMS', test: () => /wp-content|wp-includes/i.test(htmlSample), evidence: 'wp-content/wp-includes paths detected' },
    { name: 'Shopify', category: 'E-commerce', test: () => /cdn\.shopify\.com/i.test(htmlSample), evidence: 'cdn.shopify.com asset reference' },
    { name: 'Next.js', category: 'Framework', test: () => Boolean(document.getElementById('__NEXT_DATA__')) || scripts.some((s) => s.includes('/_next/')), evidence: '__NEXT_DATA__ or /_next/ bundle' },
    { name: 'React', category: 'UI Library', test: () => Boolean(document.querySelector('[data-reactroot], [data-reactid]')) || scripts.some((s) => /react(\.production|\.min)?\.js/i.test(s)), evidence: 'React DOM root or script signature' },
    { name: 'Google Analytics / GTM', category: 'Analytics', test: () => scripts.some((s) => /googletagmanager\.com|google-analytics\.com/i.test(s)), evidence: 'googletagmanager / google-analytics script' },
    { name: 'Cloudflare', category: 'CDN / Edge', test: () => scripts.some((s) => /challenges\.cloudflare\.com|cloudflareinsights/i.test(s)), evidence: 'Cloudflare script/insights detected' },
    { name: 'Tailwind CSS', category: 'CSS Framework', test: () => /--tw-ring|--tw-translate/i.test(htmlSample), evidence: 'Tailwind CSS custom properties' },
  ];

  checks.forEach((chk) => {
    if (chk.test() && !techIndicators.some((t) => t.name === chk.name)) {
      techIndicators.push({ name: chk.name, category: chk.category, evidence: chk.evidence });
    }
  });

  return {
    url: pageUrl,
    domain: window.location.hostname,
    title: document.title || '',
    canonicalUrl,
    metaDescription: getMeta('description') || getMeta('og:description'),
    ogTitle: getMeta('og:title'),
    lang: document.documentElement.lang || '',
    headings,
    links,
    publicContacts,
    techIndicators,
    extractedAt: new Date().toISOString(),
  };
})();
