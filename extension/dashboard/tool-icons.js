/**
 * Advance Toolkit — Crisp Inline SVG Tool Icons (CSP-Safe DOM Builder)
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { getToolGlowStyle } from '../core/themes.js';

const ICON_PATHS = {
  'link-extractor': [
    'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71',
    'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71',
  ],
  'url-cleaner': [
    'm12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z',
  ],
  'duplicate-url-remover': [
    'M8 2h8a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z',
    'M4 8v10a2 2 0 0 0 2 2h10',
  ],
  'redirect-url-analyzer': [
    'M9 14 4 9l5-5',
    'M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11',
  ],
  'website-data-extractor': [
    'M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Z',
    'M2 12h20',
    'M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10Z',
  ],
  'website-analyzer': [
    'M3 3v18h18',
    'M18 17V9',
    'M13 17V5',
    'M8 17v-3',
  ],
  'domain-info': [
    'M2 6h20v4H2z',
    'M2 14h20v4H2z',
    'M6 8h.01',
    'M6 16h.01',
  ],
  'technology-detector': [
    'M9 9h6v6H9z',
    'M4 9h2',
    'M4 15h2',
    'M18 9h2',
    'M18 15h2',
    'M9 4v2',
    'M15 4v2',
    'M9 18v2',
    'M15 18v2',
  ],
  'business-info-collector': [
    'M3 21h18',
    'M5 21V7l8-4v18',
    'M19 21V11l-6-4',
    'M9 9v.01',
    'M9 13v.01',
    'M9 17v.01',
  ],
  'business-website-finder': [
    'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z',
    'm21 21-4.3-4.3',
  ],
  'business-contact-research': [
    'M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z',
    'M11.5 14a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
    'm15.5 15.5-2.1-2.1',
  ],
  'social-profile-organizer': [
    'M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
    'M6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
    'M18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
    'm8.59 13.51 6.83 3.98',
    'm15.41 6.51-6.82 3.98',
  ],
  'profile-name-short-url': [
    'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71',
    'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71',
    'M12 3l1.1 2.4L15.5 6.5l-2.4 1.1L12 10l-1.1-2.4L8.5 6.5l2.4-1.1L12 3z',
  ],
  'business-info-extractor': [
    'M4 21V7a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v14',
    'M13 11h5a2 2 0 0 1 2 2v8',
    'M2 21h20',
    'M8 9h2',
    'M8 13h2',
  ],
  'linkedin-mail-hunter': [
    'M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2',
    'M8.5 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
    'M17 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
    'm22 15-2.5-2.5',
  ],
  'mail-hunter': [
    'M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2Z',
    'm22 6-10 7L2 6',
  ],
  'csv-importer': [
    'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z',
    'M14 2v6h6',
    'M12 18v-6',
    'm9 15 3-3 3 3',
  ],
  'csv-exporter': [
    'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z',
    'M14 2v6h6',
    'M12 12v6',
    'm9 15 3 3 3-3',
  ],
  'excel-data-cleaner': [
    'M3 3h18v18H3z',
    'M3 9h18',
    'M3 15h18',
    'M9 3v18',
  ],
  'data-formatter': [
    'M4 7V4h16v3',
    'M9 20h6',
    'M12 4v16',
  ],
  'data-validator': [
    'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z',
    'm9 12 2 2 4-4',
  ],
  'bulk-url-checker': [
    'M22 12h-4l-3 9L9 3l-3 9H2',
  ],
  'totp-2fa-analyzer': [
    'M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z',
    'M16.5 7.5h.01',
  ],
  'b2b-lead-enrichment': [
    'M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16',
    'M2 7a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2Z',
  ],
  'email-verification-tool': [
    'M22 13V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v12c0 1.1.9 2 2 2h8',
    'm22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7',
    'm16 19 2 2 4-4',
  ],
  'advanced-email-finder': [
    'M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2Z',
    'm22 6-10 7L2 6',
    'M16 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
    'm21 21-2.5-2.5',
  ],
  'advanced-excel-duplicate-remover': [
    'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z',
    'M14 2v6h6',
    'M8 13h8',
    'M8 17h5',
    'm15 16 2 2 4-4',
  ],
  'advanced-identity-generator': [
    'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2',
    'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
    'M19 8v6',
    'M22 11h-6',
  ],
  'linkbridge-linkedin-launcher': [
    'M7 17 17 7',
    'M7 7h10v10',
    'M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3',
  ],
  'bulk-search': [
    'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z',
    'm21 21-4.3-4.3',
    'M8 11h6',
    'M11 8v6',
  ],
  'review-finder': [
    'M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 21 12 17.77 5.82 21 7 14.14 2 9.27l6.91-1.01L12 2z',
  ],
  'gmaps-business-extractor': [
    'M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z',
    'M12 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  ],
};

export function createToolSvgElement(toolId, size = 18) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.1');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.style.filter = 'drop-shadow(0 1px 2px rgba(0, 0, 0, 0.35))';
  svg.style.position = 'relative';
  svg.style.zIndex = '2';

  const paths = ICON_PATHS[toolId] || ICON_PATHS['website-data-extractor'];
  for (const d of paths) {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
  }
  return svg;
}

export function applyGlowBadgeStyle(badgeEl, toolId, fallbackAccent = '#2563EB') {
  if (!badgeEl) return badgeEl;
  const g = getToolGlowStyle(toolId, fallbackAccent);
  badgeEl.classList.add('tool-icon-badge', 'tool-icon-glow');
  badgeEl.style.background = g.background;
  badgeEl.style.boxShadow = g.boxShadow;
  return badgeEl;
}

export function createGlowingToolBadge(toolId, fallbackAccent = '#2563EB', iconSize = 18) {
  const box = document.createElement('div');
  applyGlowBadgeStyle(box, toolId, fallbackAccent);
  box.appendChild(createToolSvgElement(toolId, iconSize));
  return box;
}

