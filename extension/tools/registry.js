/**
 * Bikash Ultimate Research Toolkit - Modular Tool Registry & Execution Guard
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { getStorageItem, setStorageItem, logActivity, SETTINGS_KEY, STATS_KEY } from '../data/storage.js';

export const LINKEDIN_URL = 'https://www.linkedin.com/in/bikash-ahammed-b351b7443';

export const AI_MODE_TOOL_SPECS = [
  {
    id: 'business-info-extractor',
    aiLabel: 'Google Maps & Search Grounding',
    capabilities: 'Resolves Business Name, Address, Phone, Official Website, Emails & Social Links in single or bulk batches.',
    placeholder: 'Enter single or bulk Website URLs, Google Maps URLs, or Business Name + City (one per line)',
  },
  {
    id: 'business-info-collector',
    aiLabel: 'Leadership & Company Grounding',
    capabilities: 'Finds CEO/Founder name, job title, company email, phone, address, LinkedIn, and hours in single or bulk batches.',
    placeholder: 'Enter single or bulk Website URLs, Google Maps links, or Business Name + Location (one per line)',
  },
  {
    id: 'business-website-finder',
    aiLabel: 'Official Domain AI Finder',
    capabilities: 'Resolves official business websites from Business Name & Phone lines using real Google Search Grounding.',
    placeholder: 'Enter Business Names, Phone Numbers, or Name + Phone (one per line)',
  },
  {
    id: 'business-contact-research',
    aiLabel: 'Directory Listing & Link AI',
    capabilities: 'Discovers individual verified business listing URLs & company profiles across single or bulk directories / queries.',
    placeholder: 'Enter single or bulk Directory URLs or Industry + City queries (one per line)',
  },
  {
    id: 'b2b-lead-enrichment',
    aiLabel: 'B2B Company & Contact AI',
    capabilities: 'Enriches company industry, size, address, CEO/decision-maker, email, and LinkedIn with clickable source URLs.',
    placeholder: 'Enter Company Names, Websites, or LinkedIn URLs (one per line)',
  },
  {
    id: 'linkedin-mail-hunter',
    aiLabel: 'LinkedIn / Facebook AI Resolver',
    capabilities: 'Bypasses social scraping limits using Google Search Grounding to find official site, emails, phone & decision-maker.',
    placeholder: 'Paste LinkedIn Profile/Company URLs or Facebook Page URLs (one per line)',
  },
  {
    id: 'mail-hunter',
    aiLabel: 'Niche + City Email Search AI',
    capabilities: 'Discovers publicly indexed emails matching single or bulk Niches, Cities/Countries, and email providers.',
    placeholder: 'Enter single or bulk Niches (one per line or Niche | City), Cities & Email Providers',
  },
  {
    id: 'advanced-email-finder',
    aiLabel: 'Web & Contact Intelligence AI',
    capabilities: 'Discovers & classifies public emails from single or bulk company names, domains, queries, or URLs.',
    placeholder: 'Enter single or bulk Company Names, Domains, Queries, or Website URLs (one per line)',
  },
  {
    id: 'social-profile-organizer',
    aiLabel: 'Multi-Platform Social AI',
    capabilities: 'Finds official LinkedIn, Facebook, Instagram, X, YouTube & TikTok links even when sites use bot protection.',
    placeholder: 'Enter Website URLs or Company Names (one per line)',
  },
  {
    id: 'website-analyzer',
    aiLabel: 'AI SEO & Reputation Audit',
    capabilities: 'Generates Google Search grounded SEO insights, brand authority, tech footprint & competitor takeaways.',
    placeholder: 'Enter primary Website URL (and optional competitor URLs)',
  },
  {
    id: 'review-finder',
    aiLabel: 'Review Topic & Sentiment Clustering',
    capabilities: 'Clusters ONLY collected real Yelp/BBB excerpts into 1★ and 5★ themes. Never invents reviews; falls back to local rule-based analysis when no AI API key is configured.',
    placeholder: 'Enter business name (or analyze collected real review excerpts)',
  },
];

export const AI_MODE_TOOL_ID_SET = new Set(AI_MODE_TOOL_SPECS.map((s) => s.id));

export function createDefaultAiModePerTool() {
  const map = {};
  for (const item of AI_MODE_TOOL_SPECS) {
    map[item.id] = true;
  }
  return map;
}

export function isAiModeEnabledForTool(settings, toolId) {
  const ai = settings?.aiMode;
  if (ai && ai.globalEnabled === false) return false;
  if (ai?.perToolEnabled && ai.perToolEnabled[toolId] === false) return false;
  return true;
}

export function resolveAiModeEndpoint(settings) {
  const ai = settings?.aiMode;
  const customPath = String(ai?.customApiPath || '/api/ai-mode/execute').trim() || '/api/ai-mode/execute';
  const normalizedPath = customPath.startsWith('/') ? customPath : `/${customPath}`;
  if (ai?.customApiBaseUrl && String(ai.customApiBaseUrl).trim()) {
    const base = String(ai.customApiBaseUrl).trim().replace(/\/+$/, '');
    if (/^https?:\/\//i.test(base)) {
      if (/\/api\/ai-mode\//i.test(base)) return base;
      return `${base}${normalizedPath}`;
    }
  }
  if (typeof location !== 'undefined' && /^https?:$/i.test(location.protocol)) {
    return `${location.origin}${normalizedPath}`;
  }
  return 'http://localhost:3000/api/ai-mode/execute';
}

export const TOOL_DEFINITIONS = [
  // A. Link Research Tools
  {
    id: 'link-extractor',
    name: 'Link Extractor',
    category: 'Link Research',
    shortDesc: 'Extracts accessible hyperlinks from the selected webpage or HTML.',
    whatItDoes: 'Scans a selected browser tab or fetched public HTML page to collect anchor text, destination URLs, and internal/external classifications with domain filtering.',
    whenEnabled: 'Link Extractor is now active. You can collect links from supported webpages using the dashboard.',
    whenDisabled: 'Link Extractor is disabled. Its extraction functionality will not be available.',
    permissions: ['activeTab', 'scripting', 'tabs'],
    accent: '#2563EB',
  },
  {
    id: 'url-cleaner',
    name: 'URL Cleaner',
    category: 'Link Research',
    shortDesc: 'Normalizes URLs and strips tracking parameters cleanly.',
    whatItDoes: 'Removes known tracking query parameters (utm_*, fbclid, gclid, mc_cid, ref) while preserving essential parameters like id, page, or search queries.',
    whenEnabled: 'URL Cleaner is now active. You can normalize batches of URLs and compare original vs. cleaned links.',
    whenDisabled: 'URL Cleaner is disabled. URL normalization controls are hidden from the launcher.',
    permissions: ['None (Local Processing)'],
    accent: '#0EA5E9',
  },
  {
    id: 'duplicate-url-remover',
    name: 'Duplicate URL Remover',
    category: 'Link Research',
    shortDesc: 'Normalizes and deduplicates URL lists with removal metrics.',
    whatItDoes: 'Normalizes trailing slashes, protocol casing, and query order before comparing URLs so only one canonical entry per URL remains.',
    whenEnabled: 'Duplicate URL Remover is now active. Deduplication and duplicate statistics are ready in the dashboard.',
    whenDisabled: 'Duplicate URL Remover is disabled. Duplicate URL filtering cannot execute.',
    permissions: ['None (Local Processing)'],
    accent: '#06B6D4',
  },
  {
    id: 'redirect-url-analyzer',
    name: 'Redirect URL Analyzer',
    category: 'Link Research',
    shortDesc: 'Traces permitted HTTP redirect hops and final destinations.',
    whatItDoes: 'Follows public HTTP redirects step-by-step where permitted, recording status codes, intermediate hops, and final destination URLs without bypassing access controls.',
    whenEnabled: 'Redirect URL Analyzer is now active. You can inspect redirect chains for public URLs.',
    whenDisabled: 'Redirect URL Analyzer is disabled. Redirect tracing requests are blocked.',
    permissions: ['host_permissions (http/https)'],
    accent: '#3B82F6',
  },
  {
    id: 'linkbridge-linkedin-launcher',
    name: 'LinkedIn in Android',
    category: 'Link Research',
    shortDesc: 'Converts PC-copied LinkedIn links into clean Android app links and opens the exact profile directly.',
    whatItDoes: 'Normalizes PC LinkedIn links (regional subdomains, Sales Navigator, overlay/details sub-paths, /comm/, /mwlite/, authwall & tracking params), auto-resolves lnkd.in shortlinks, generates Android App Links + linkedin:// deep links + Intent URIs, and opens profiles inside the official LinkedIn Android app.',
    whenEnabled: 'LinkedIn in Android is active. Launch it from Additional Tools, Sidebar, or Tool Launcher.',
    whenDisabled: 'LinkedIn in Android is disabled. Enable it in Settings to convert PC links or launch LinkedIn Android profiles.',
    permissions: ['storage', 'tabs', 'host_permissions (http/https)'],
    accent: '#0A66C2',
  },
  {
    id: 'bulk-search',
    name: 'Bulk Search',
    category: 'Link Research',
    shortDesc: 'Runs single or bulk URLs & search queries at a 5-second interval with same-tab reuse and Copy All Tab.',
    whatItDoes: 'Accepts single or bulk URLs and keyword queries in one unified box, clears input with Data Clear, searches or opens lines sequentially every 5 seconds in either one reused tab or separate tabs, and copies all open browser tab URLs with Copy All Tab.',
    whenEnabled: 'Bulk Search is active. Open it from Link Research or Tool Launcher to queue timed searches or copy open tabs.',
    whenDisabled: 'Bulk Search is disabled. Enable it in Settings to run timed bulk searches or open-tab copying.',
    permissions: ['tabs', 'clipboardWrite'],
    accent: '#4F46E5',
  },
  {
    id: 'profile-name-short-url',
    name: 'Profile Name & Short URL Extractor',
    category: 'Link Research',
    shortDesc: 'Extracts profile/page/group/website names, handles, and clean short URLs in bulk with Excel sheet & 1-click copy.',
    whatItDoes: 'Accepts bulk Facebook (profile/page/group), LinkedIn (profile/company/group/school), X/Twitter, Instagram, and Website URLs, strips tracking params, extracts clean names & short URLs, resolves live website names, displays an Excel-style sheet with 1-click copy, and exports XLSX/CSV/JSON/TXT.',
    whenEnabled: 'Profile Name & Short URL Extractor is active. Open it from Link Research, All Tools, or Home Search.',
    whenDisabled: 'Profile Name & Short URL Extractor is disabled. Enable it in Settings to extract names and short URLs.',
    permissions: ['tabs', 'clipboardWrite', 'host_permissions (http/https)'],
    accent: '#EC4899',
  },

  // B. Website Research Tools
  {
    id: 'website-data-extractor',
    name: 'Website Data Extractor',
    category: 'Website Research',
    shortDesc: 'Extracts page title, metadata, headings, and public contacts.',
    whatItDoes: 'Collects publicly visible page titles, canonical URLs, meta descriptions, H1-H3 headings, and mailto/tel links based on user-selected fields.',
    whenEnabled: 'Website Data Extractor is now active. Structured page extraction is available from the dashboard.',
    whenDisabled: 'Website Data Extractor is disabled. Webpage field extraction cannot run.',
    permissions: ['activeTab', 'scripting', 'host_permissions'],
    accent: '#10B981',
  },
  {
    id: 'website-analyzer',
    name: 'Website Analyzer',
    category: 'Website Research',
    shortDesc: 'Audits domain metadata, canonicals, and link health.',
    whatItDoes: 'Inspects domain identity, meta completeness, canonical tag presence, heading structure, and checks sample page links for inaccessible responses.',
    whenEnabled: 'Website Analyzer is now active. Technical page audits are ready from the launcher.',
    whenDisabled: 'Website Analyzer is disabled. Website auditing functions are unavailable.',
    permissions: ['activeTab', 'scripting', 'host_permissions'],
    accent: '#059669',
  },
  {
    id: 'domain-info',
    name: 'Domain Information Tool',
    category: 'Website Research',
    shortDesc: 'Queries public DNS records and RDAP domain registration data.',
    whatItDoes: 'Fetches public A, AAAA, MX, TXT, and NS records via Google DNS-over-HTTPS and registration metadata from public RDAP endpoints.',
    whenEnabled: 'Domain Information Tool is now active. Public DNS and RDAP lookups can be run from the dashboard.',
    whenDisabled: 'Domain Information Tool is disabled. DNS and RDAP lookups will not execute.',
    permissions: ['host_permissions (dns.google, rdap.org)'],
    accent: '#14B8A6',
  },
  {
    id: 'technology-detector',
    name: 'Technology Detector',
    category: 'Website Research',
    shortDesc: 'Identifies verifiable CMS, frameworks, and analytics markers.',
    whatItDoes: 'Detects publicly verifiable technology signatures such as meta generators, Next.js/React markers, Shopify CDN, WordPress paths, and analytics scripts.',
    whenEnabled: 'Technology Detector is now active. Verifiable stack detection is ready in the dashboard.',
    whenDisabled: 'Technology Detector is disabled. Technology inspection is inactive.',
    permissions: ['activeTab', 'scripting', 'host_permissions'],
    accent: '#0D9488',
  },

  // C. Business Research Tools
  {
    id: 'business-info-collector',
    name: 'Business Information Collector',
    category: 'Business Research',
    shortDesc: 'Extracts 15+ leadership & company fields from any website or Google Maps URL.',
    whatItDoes: 'Auto-cleans pasted URLs (including Google Maps Business links and company sites) and extracts First/Last Name, Job Title, Personal Email/LinkedIn/Phone, Company Name, Website, Company Email, Address, Phone, Social URLs, and Business Hours.',
    whenEnabled: 'Business Information Collector is now active. You can log and structure verified business records.',
    whenDisabled: 'Business Information Collector is disabled. Business record collection forms are locked.',
    permissions: ['storage', 'unlimitedStorage'],
    accent: '#D97706',
  },
  {
    id: 'business-website-finder',
    name: 'Website Finder',
    category: 'Business Research',
    shortDesc: 'Verifies official business domains and scores match confidence.',
    whatItDoes: 'Evaluates candidate URLs against a business name, inspects title/domain alignment, and reports explicit confidence indicators without marking unverified domains as confirmed.',
    whenEnabled: 'Website Finder is now active. Candidate domain verification is enabled.',
    whenDisabled: 'Website Finder is disabled. Domain verification tools are hidden.',
    permissions: ['host_permissions (http/https)'],
    accent: '#F59E0B',
  },
  {
    id: 'business-contact-research',
    name: 'Directory Profile URL Collector',
    category: 'Business Research',
    shortDesc: 'Collects verified individual business listing & profile URLs from directory websites.',
    whatItDoes: 'Analyzes directories and category listing pages using HTML, DOM Card, Structured Data (JSON-LD), Pagination, and Dynamic Tab DOM extraction while strictly excluding general pages, personal profiles, external homepages, and duplicates.',
    whenEnabled: 'Directory Profile URL Collector is now active. Unlimited directory profile extraction is ready.',
    whenDisabled: 'Directory Profile URL Collector is disabled. Directory profile URL extraction cannot execute.',
    permissions: ['tabs', 'scripting', 'host_permissions (http/https)', 'storage'],
    accent: '#10B981',
  },
  {
    id: 'social-profile-organizer',
    name: 'Social Profile Link Organizer',
    category: 'Business Research',
    shortDesc: 'Automatically scans websites to find, deduplicate, and organize all public social media profile links.',
    whatItDoes: 'Scans the homepage and relevant internal pages (About, Contact, Team, Header, Footer) while respecting robots.txt, identifies 13+ social platforms, detects profile types, removes duplicates, and exports CSV/Excel/JSON/TXT.',
    whenEnabled: 'Social Profile Link Organizer is now active. Website social profile scanning and organization are ready.',
    whenDisabled: 'Social Profile Link Organizer is disabled. Social profile scanning and organization are inactive.',
    permissions: ['activeTab', 'scripting', 'host_permissions (http/https)', 'storage'],
    accent: '#E11D48',
  },
  {
    id: 'business-info-extractor',
    name: 'Business info',
    category: 'Business Research',
    shortDesc: 'Extract Business Details, Contact Information, and Social Media Profiles from Website and Google Maps URLs.',
    whatItDoes: 'Analyzes company websites and Google Maps business links to extract company details, verified public emails, LinkedIn business and professional pages, and social profiles with source tracking and CSV/TXT/JSON export.',
    whenEnabled: 'Business info is now active in the header Tools Menu and launcher.',
    whenDisabled: 'Business info is disabled. Switch it on in Settings to use it.',
    permissions: ['host_permissions (http/https)', 'storage'],
    accent: '#7C3AED',
  },
  {
    id: 'linkedin-mail-hunter',
    name: 'LinkedIn Mail Hunter',
    category: 'Business Research',
    shortDesc: 'Extracts emails, company & contact details from LinkedIn profiles or Facebook pages.',
    whatItDoes: 'Inspects LinkedIn profile/company links and Facebook page URLs via browser fetch + public company crawlers to extract Website, Business Email, Personal Business Email, Phone, Address, City/State/Country, Industry, Company Size, Contact Person, Job Title, and Source URL.',
    whenEnabled: 'LinkedIn Mail Hunter is now active. You can extract contacts from LinkedIn & Facebook links.',
    whenDisabled: 'LinkedIn Mail Hunter is disabled. Social profile and company email hunting is blocked.',
    permissions: ['host_permissions (http/https)', 'storage'],
    accent: '#0284C7',
  },
  {
    id: 'mail-hunter',
    name: 'Mail Hunter',
    category: 'Business Research',
    shortDesc: 'Extracts top-visible SERP snippet emails using Google quoted search across 100+ pages.',
    whatItDoes: 'Runs exact quoted Google Search queries (e.g. "locksmith" "new york" "USA" "facebook.com" "gmail.com") across 100+ search pages on Google, Bing, Yahoo, and DuckDuckGo, capturing only top SERP-visible email addresses with strict filtering and Excel-ready export.',
    whenEnabled: 'Mail Hunter is now active. Targeted niche email discovery is ready.',
    whenDisabled: 'Mail Hunter is disabled. Targeted email hunting is disabled.',
    permissions: ['tabs', 'scripting', 'host_permissions (http/https)', 'storage'],
    accent: '#7C3AED',
  },
  {
    id: 'b2b-lead-enrichment',
    name: 'B2B Lead Enrichment',
    category: 'Business Research',
    shortDesc: 'Enriches incomplete business lead records from CSV, bulk text, or single lookups with source provenance.',
    whatItDoes: 'Accepts bulk CSV uploads with auto column mapping, bulk text lines, or single company/LinkedIn lookups; enriches public business, social, and contact details with field-level verification status, source URLs, completeness scores, and CSV/Excel (.xlsx)/JSON/TXT exports.',
    whenEnabled: 'B2B Lead Enrichment is now active. Open it from Tool Launcher or the header Tools Menu.',
    whenDisabled: 'B2B Lead Enrichment is disabled. Enable it in Settings to enrich business lead datasets.',
    permissions: ['host_permissions (http/https)', 'storage'],
    accent: '#2563EB',
  },
  {
    id: 'advanced-email-finder',
    name: 'Advanced Email Finder',
    category: 'Business Research',
    shortDesc: 'Extracts, cleans, classifies, and deduplicates all email types from large texts & authorized webpages.',
    whatItDoes: 'Processes large copied Google Search results, websites, directories, and documents in background-safe chunks to extract Gmail, Outlook, Yahoo, business, corporate, educational, and departmental email addresses with bare 1-per-line copy, robots.txt-respecting web inspection, and TXT/CSV/XLSX/JSON exports.',
    whenEnabled: 'Advanced Email Finder is now active. Launch it from Tools Menu (Additional Tools) or Tool Launcher.',
    whenDisabled: 'Advanced Email Finder is disabled. Enable it in Settings to run email extraction.',
    permissions: ['host_permissions (http/https)', 'storage'],
    accent: '#0284C7',
  },
  {
    id: 'review-finder',
    name: 'Review Finder',
    category: 'Business Research',
    shortDesc: 'Find 1★ & 5★ public business reviews from Yelp & BBB with strict exact-vs-similar separation.',
    whatItDoes: 'Searches publicly accessible Yelp and BBB business pages without mandatory paid API keys, classifies accessible reviews strictly by numeric rating (1★ & 5★), obeys BBB link-only policy, separates Exact Business matches from Similar Nearby Businesses, and exports CSV/JSON/XLSX.',
    whenEnabled: 'Review Finder is now active. Launch it from Business Research or Tool Launcher to research Yelp & BBB reviews.',
    whenDisabled: 'Review Finder is disabled. Enable it in Settings to search public business reviews.',
    permissions: ['tabs', 'scripting', 'host_permissions (http/https)', 'storage'],
    accent: '#FACC15',
  },
  {
    id: 'gmaps-business-extractor',
    name: 'Google Maps Business Data Extractor',
    category: 'Business Research',
    shortDesc: 'Extracts verified business leads into a 23-column master table with 4-platform social matching (Facebook, Instagram, LinkedIn, Twitter/X).',
    whatItDoes: 'Supports Google Places API (New) and Free (No API Key) OSM/Photon/Nominatim/Wikidata extraction, reuses Social Profile Link Organizer strictly for Facebook, Instagram, LinkedIn, and Twitter/X with persistent Business ID + Job ID matching, and exports CSV, Excel (.xlsx), JSON, and TSV.',
    whenEnabled: 'Google Maps Business Data Extractor is now active. Launch it from Business Research or Tool Launcher.',
    whenDisabled: 'Google Maps Business Data Extractor is disabled. Enable it in Settings to extract business leads.',
    permissions: ['storage', 'downloads', 'unlimitedStorage', 'host_permissions (http/https)'],
    accent: '#06B6D4',
  },

  // D. Data Management Tools
  {
    id: 'csv-importer',
    name: 'CSV Importer',
    category: 'Data Management',
    shortDesc: 'Imports CSV files with column mapping and encoding cleanup.',
    whatItDoes: 'Parses uploaded CSV files, previews rows, handles UTF-8 BOM and quoted fields, and lets you map columns directly into your local Data Workspace.',
    whenEnabled: 'CSV Importer is now active. You can upload and map CSV datasets into IndexedDB.',
    whenDisabled: 'CSV Importer is disabled. CSV import actions are disabled.',
    permissions: ['unlimitedStorage'],
    accent: '#7C3AED',
  },
  {
    id: 'csv-exporter',
    name: 'CSV Exporter',
    category: 'Data Management',
    shortDesc: 'Exports selected workspace records to CSV or TXT.',
    whatItDoes: 'Lets you choose specific columns and export all or filtered workspace records into clean RFC-4180 CSV or plain TXT files.',
    whenEnabled: 'CSV Exporter is now active. Custom column exports are available.',
    whenDisabled: 'CSV Exporter is disabled. Dataset export tools are unavailable.',
    permissions: ['None (Local Export)'],
    accent: '#6366F1',
  },
  {
    id: 'excel-data-cleaner',
    name: 'Excel Data Cleaner',
    category: 'Data Management',
    shortDesc: 'Removes blank rows, trims whitespace, and flags missing fields.',
    whatItDoes: 'Sanitizes pasted spreadsheet/CSV data by removing empty rows, collapsing extra whitespace, standardizing casing, flagging missing fields, and detecting duplicates.',
    whenEnabled: 'Excel Data Cleaner is now active. Spreadsheet cleanup pipelines are ready.',
    whenDisabled: 'Excel Data Cleaner is disabled. Spreadsheet sanitization cannot run.',
    permissions: ['None (Local Processing)'],
    accent: '#8B5CF6',
  },
  {
    id: 'data-formatter',
    name: 'Data Formatter',
    category: 'Data Management',
    shortDesc: 'Standardizes phone numbers, URLs, business names, and addresses.',
    whatItDoes: 'Applies configurable formatting rules to normalize URLs, title-case business names, standardize phone digit formatting, and tidy street addresses.',
    whenEnabled: 'Data Formatter is now active. Batch field formatting rules are enabled.',
    whenDisabled: 'Data Formatter is disabled. Formatting transformations are unavailable.',
    permissions: ['None (Local Processing)'],
    accent: '#EC4899',
  },
  {
    id: 'data-validator',
    name: 'Data Validator',
    category: 'Data Management',
    shortDesc: 'Validates URL syntax, required fields, and verification state.',
    whatItDoes: 'Audits dataset records for malformed URLs, missing required attributes, and marks incomplete or unverified items for manual review.',
    whenEnabled: 'Data Validator is now active. Record integrity checks are ready.',
    whenDisabled: 'Data Validator is disabled. Validation audits cannot execute.',
    permissions: ['None (Local Processing)'],
    accent: '#16A34A',
  },
  {
    id: 'bulk-url-checker',
    name: 'Bulk URL Checker',
    category: 'Data Management',
    shortDesc: 'Checks reachability and HTTP status with controlled concurrency.',
    whatItDoes: 'Tests lists of URLs in small batches with rate-conscious concurrency, showing HTTP status codes and separating network errors from unavailable pages.',
    whenEnabled: 'Bulk URL Checker is now active. Controlled batch status checks are ready.',
    whenDisabled: 'Bulk URL Checker is disabled. Batch URL status probing is blocked.',
    permissions: ['host_permissions (http/https)'],
    accent: '#2563EB',
  },
  {
    id: 'email-verification-tool',
    name: 'Email Verification Tool',
    category: 'Data Management',
    shortDesc: 'Runs syntax, DNS/MX, disposable, role-based, free-provider, catch-all & optional SMTP/API checks.',
    whatItDoes: 'Verifies single or bulk emails using RFC syntax validation, live DNS/MX resolution, customizable disposable domain detection, role/free tagging, catch-all evaluation, and optional backend SMTP/API verification—reporting VALID, INVALID, RISKY, CATCH-ALL, UNKNOWN, or UNVERIFIABLE.',
    whenEnabled: 'Email Verification Tool is now active. Single and bulk email verification pipelines are ready.',
    whenDisabled: 'Email Verification Tool is disabled. Switch it on in Settings to run email verification.',
    permissions: ['host_permissions (http/https)', 'storage'],
    accent: '#059669',
  },
  {
    id: 'advanced-excel-duplicate-remover',
    name: 'Advanced Excel Duplicate Remover',
    category: 'Data Management',
    shortDesc: '100% local duplicate removal matching Website URL & Phone Number columns while preserving all data.',
    whatItDoes: 'Parses pasted Excel/Google Sheets worksheets or local XLSX/CSV/TSV files 100% offline in browser memory, auto-detects Website URL & Phone Number columns (with manual column override), normalizes URLs and phone digits to remove duplicate rows while retaining first occurrences and original leading zeros, and exports clean TSV/XLSX/CSV/TXT/JSON.',
    whenEnabled: 'Advanced Excel Duplicate Remover is now active. Launch it from Tools Menu (Additional Tools) or Tool Launcher.',
    whenDisabled: 'Advanced Excel Duplicate Remover is disabled. Enable it in Settings to deduplicate worksheets.',
    permissions: ['None (100% Local Processing)'],
    accent: '#16A34A',
  },
  {
    id: 'advanced-identity-generator',
    name: 'Fake name Generator',
    category: 'Data Management',
    shortDesc: 'One-click fictional NID profile (64 3D ID portraits), USA Smart Card, sandbox Mastercard & matching usernames.',
    whatItDoes: 'Generates a complete fictional National ID Card preview with 64 built-in male & female 3D ID portraits, father/mother names, blood group, NID number, a USA Smart Card ID preview, random Luhn-valid sandbox test Mastercard details, and matching usernames/suggested email for UI & QA testing.',
    whenEnabled: 'Fake name Generator is now active. Launch it from Tools Menu (Additional Tools) or Tool Launcher.',
    whenDisabled: 'Fake name Generator is disabled. Enable it in Settings to generate fictional test identities.',
    permissions: ['None (100% Local Processing)'],
    accent: '#8B5CF6',
  },

  // E. Security & Auth Tools
  {
    id: 'totp-2fa-analyzer',
    name: '2FA Secret Key Analyzer',
    category: 'Security & Auth',
    shortDesc: 'Local Base32 & otpauth:// key inspector, QR generator & live TOTP/HOTP generator.',
    whatItDoes: 'Parses Base32 secrets and otpauth:// URIs locally in browser memory, detects TOTP/HOTP type, SHA1/SHA256/SHA512 algorithm, digit length, and interval, renders scannable QR codes offline, and computes live auto-refreshing OTP codes via Web Crypto without storing or transmitting keys.',
    whenEnabled: '2FA Secret Key Analyzer is now active. You can inspect 2FA secrets, generate QR setup codes, and compute local TOTP/HOTP codes.',
    whenDisabled: '2FA Secret Key Analyzer is disabled. Switch it on in Settings to inspect 2FA keys or generate OTP codes.',
    permissions: ['None (Local Memory Crypto Only)'],
    accent: '#06B6D4',
  },
];

export const DEFAULT_FEATURE_TOGGLES = {
  showHomeAnalytics: true,
  showSaveToWorkspaceBtn: true,
  showCopyExcelBtn: true,
  showExportFileBtns: true,
  showResultFilterBars: true,
  stripPlusFromPhoneCopy: true,
};

export function getDefaultSettings() {
  const enabledTools = {};
  for (const t of TOOL_DEFINITIONS) {
    enabledTools[t.id] = true;
  }
  return {
    schemaVersion: 2,
    theme: 'light',
    enabledTools,
    featureToggles: { ...DEFAULT_FEATURE_TOGGLES },
    toolFeatureOverrides: {},
    aiMode: {
      globalEnabled: true,
      providerMode: 'builtin',
      customApiBaseUrl: '',
      customApiPath: '/api/ai-mode/execute',
      perToolEnabled: createDefaultAiModePerTool(),
    },
    general: {
      extensionEnabled: true,
      defaultHomepage: 'overview',
      startupBehavior: 'open_dashboard',
      language: 'en',
      autoSaveResults: true,
      autoBackupEnabled: false,
      globalNotifications: true,
      soundEffects: false,
      compactMode: false,
      defaultExportFormat: 'xlsx',
      duplicateDetection: true,
      confirmDelete: true,
    },
    toolConfigs: {},
    orphanedConfigs: {},
    updatedAt: new Date().toISOString(),
  };
}

export async function loadSettings() {
  const defaults = getDefaultSettings();
  const saved = await getStorageItem(SETTINGS_KEY, null);
  if (!saved) return defaults;
  const rawAiMode = saved.aiMode && typeof saved.aiMode === 'object' ? saved.aiMode : undefined;
  return {
    ...defaults,
    ...saved,
    theme: saved.theme === 'dark' ? 'dark' : 'light',
    enabledTools: { ...defaults.enabledTools, ...(saved.enabledTools || {}) },
    featureToggles: { ...DEFAULT_FEATURE_TOGGLES, ...(saved.featureToggles || {}) },
    toolFeatureOverrides:
      saved.toolFeatureOverrides && typeof saved.toolFeatureOverrides === 'object'
        ? saved.toolFeatureOverrides
        : {},
    aiMode: {
      globalEnabled: rawAiMode ? rawAiMode.globalEnabled !== false : defaults.aiMode.globalEnabled,
      providerMode: rawAiMode?.providerMode === 'custom' ? 'custom' : 'builtin',
      customApiBaseUrl: String(rawAiMode?.customApiBaseUrl || ''),
      customApiPath: String(rawAiMode?.customApiPath || '/api/ai-mode/execute'),
      perToolEnabled: {
        ...defaults.aiMode.perToolEnabled,
        ...(rawAiMode?.perToolEnabled && typeof rawAiMode.perToolEnabled === 'object' ? rawAiMode.perToolEnabled : {}),
      },
    },
    general: { ...defaults.general, ...(saved.general || {}) },
    updatedAt: saved.updatedAt || defaults.updatedAt,
  };
}

export function resolveToolFeatureToggles(settings, toolId = null) {
  const base = {
    ...DEFAULT_FEATURE_TOGGLES,
    ...((settings && settings.featureToggles) || {}),
  };
  if (!toolId) return base;
  const override = settings && settings.toolFeatureOverrides && settings.toolFeatureOverrides[toolId];
  const toolCfg = settings && settings.toolConfigs && settings.toolConfigs[toolId];
  const mappedCfg = {};
  if (toolCfg) {
    for (const k of Object.keys(DEFAULT_FEATURE_TOGGLES)) {
      if (toolCfg[k] !== undefined) mappedCfg[k] = toolCfg[k];
    }
  }
  return {
    ...base,
    ...mappedCfg,
    ...(override || {}),
  };
}

export async function saveSettings(settings) {
  const next = {
    ...settings,
    toolFeatureOverrides: (settings && settings.toolFeatureOverrides) || {},
    updatedAt: new Date().toISOString(),
  };
  await setStorageItem(SETTINGS_KEY, next);
  return next;
}

export async function isToolEnabled(toolId) {
  const settings = await loadSettings();
  if (settings.general && settings.general.extensionEnabled === false) {
    return false;
  }
  return settings.enabledTools[toolId] !== false;
}

export async function loadStats() {
  const saved = await getStorageItem(STATS_KEY, {
    duplicatesRemoved: 0,
    completedTasks: 0,
    recentlyUsed: [],
    toolUsageCounts: {},
  });
  return {
    duplicatesRemoved: saved?.duplicatesRemoved || 0,
    completedTasks: saved?.completedTasks || 0,
    recentlyUsed: Array.isArray(saved?.recentlyUsed) ? saved.recentlyUsed : [],
    toolUsageCounts:
      saved?.toolUsageCounts && typeof saved.toolUsageCounts === 'object'
        ? saved.toolUsageCounts
        : {},
  };
}

export async function recordToolExecution(toolId, summary, duplicatesDelta = 0, extra = {}) {
  const tool = TOOL_DEFINITIONS.find((t) => t.id === toolId);
  const stats = await loadStats();
  const recentlyUsed = [toolId, ...(stats.recentlyUsed || []).filter((id) => id !== toolId)].slice(0, 6);
  const toolUsageCounts = {
    ...(stats.toolUsageCounts && typeof stats.toolUsageCounts === 'object' ? stats.toolUsageCounts : {}),
  };
  toolUsageCounts[toolId] = (Number(toolUsageCounts[toolId]) || 0) + 1;
  const nextStats = {
    duplicatesRemoved: (stats.duplicatesRemoved || 0) + duplicatesDelta,
    completedTasks: (stats.completedTasks || 0) + 1,
    recentlyUsed,
    toolUsageCounts,
  };
  await setStorageItem(STATS_KEY, nextStats);
  await logActivity({
    toolId,
    toolName: tool ? tool.name : toolId,
    activityType: extra.activityType || 'Tool Execution',
    recordsProcessed: Number(extra.recordsProcessed || duplicatesDelta || 0),
    durationMs: Number(extra.durationMs || 0),
    status: 'success',
    summary,
  });
  return nextStats;
}

export const OFFLINE_TOOL_IDS = new Set([
  'url-cleaner',
  'duplicate-url-remover',
  'csv-importer',
  'csv-exporter',
  'excel-data-cleaner',
  'data-formatter',
  'data-validator',
  'advanced-excel-duplicate-remover',
  'advanced-identity-generator',
  'totp-2fa-analyzer',
  'linkbridge-linkedin-launcher',
  'bulk-search',
]);

export function isNetworkTool(toolId) {
  return !OFFLINE_TOOL_IDS.has(toolId);
}

export function getEffectiveConcurrency(settings, toolId = null) {
  const cfg = toolId ? settings?.toolConfigs?.[toolId] : undefined;
  const rawCfgConc = Number(cfg?.concurrency ?? cfg?.concurrentTasks);
  const rawPerf = Number(settings?.performance?.concurrentTasks || 4);
  let val = Number.isFinite(rawCfgConc) && rawCfgConc > 0 ? rawCfgConc : rawPerf;
  if (settings?.performance?.batterySaverMode) val = Math.min(val, 2);
  if (settings?.performance?.memorySaverMode) val = Math.min(val, 2);
  return Math.max(1, Math.min(8, Math.floor(val || 3)));
}

export function getEffectiveBatchSize(settings, toolId = null) {
  const cfg = toolId ? settings?.toolConfigs?.[toolId] : undefined;
  const rawCfgBatch = Number(cfg?.batchSize);
  const rawPerf = Number(settings?.performance?.batchSize || 25);
  let val = Number.isFinite(rawCfgBatch) && rawCfgBatch > 0 ? rawCfgBatch : rawPerf;
  if (settings?.performance?.memorySaverMode) val = Math.min(val, 20);
  return Math.max(1, Math.min(200, Math.floor(val || 25)));
}

export async function executeToolWithGuard(toolId, handler) {
  const settings = await loadSettings();
  const tool = TOOL_DEFINITIONS.find((t) => t.id === toolId);
  if (settings.general && settings.general.extensionEnabled === false) {
    const msg = 'Master Extension Switch is OFF in Settings. Re-enable Advance Toolkit in General Settings to run tools.';
    try {
      await logActivity({
        toolId,
        toolName: tool ? tool.name : toolId,
        activityType: 'Execution Guard',
        status: 'blocked',
        summary: msg,
      });
    } catch {
      // ignore log errors
    }
    throw new Error(msg);
  }
  if (settings.enabledTools[toolId] === false) {
    const msg = tool
      ? tool.whenDisabled
      : `Tool "${toolId}" is disabled in Settings and cannot execute.`;
    try {
      await logActivity({
        toolId,
        toolName: tool ? tool.name : toolId,
        activityType: 'Execution Guard',
        status: 'blocked',
        summary: 'Execution blocked because tool is disabled in Settings.',
      });
    } catch {
      // ignore log errors
    }
    throw new Error(msg);
  }
  if (
    isNetworkTool(toolId) &&
    (settings.privacySecurity?.localOnlyMode || settings.privacySecurity?.externalRequestsAllowed === false)
  ) {
    const msg = `${tool ? tool.name : toolId} requires network access, which is currently blocked by Privacy & Security Settings (Local-Only Mode or External Requests OFF).`;
    try {
      await logActivity({
        toolId,
        toolName: tool ? tool.name : toolId,
        activityType: 'Blocked (Local-Only Policy)',
        status: 'blocked',
        summary: msg,
      });
    } catch {
      // ignore log errors
    }
    throw new Error(msg);
  }
  const started = Date.now();
  try {
    return await handler();
  } catch (err) {
    try {
      await logActivity({
        toolId,
        toolName: tool ? tool.name : toolId,
        activityType: 'Tool Execution',
        durationMs: Date.now() - started,
        status: 'error',
        error: err && err.message ? err.message : 'Execution error',
        summary: err && err.message ? err.message : 'Tool execution failed.',
      });
    } catch {
      // ignore log errors
    }
    throw err;
  }
}
