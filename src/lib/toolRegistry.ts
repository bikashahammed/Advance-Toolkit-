import { ToolDefinition } from '../types/toolkit';

export const OWNER_NAME = 'Bikash Ahammed';
export const COPYRIGHT_NOTICE = '© 2026 Bikash Ahammed. All Rights Reserved.';
export const OWNER_LINKEDIN_URL =
  'https://www.linkedin.com/in/bikash-ahammed-b351b7443';

export interface AiModeToolSpec {
  id: string;
  aiLabel: string;
  capabilities: string;
  placeholder: string;
}

export const AI_MODE_TOOL_SPECS: AiModeToolSpec[] = [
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

export const TOOL_DEFINITIONS: ToolDefinition[] = [
  // A. Link Research Tools
  {
    id: 'link-extractor',
    name: 'Link Extractor',
    category: 'Link Research',
    shortDesc: 'Extracts accessible hyperlinks from the selected webpage or HTML.',
    whatItDoes:
      'Collects accessible anchor text and destination URLs from public webpages or HTML input, separating internal and external links with domain filtering and CSV/TXT/JSON export.',
    whenEnabled:
      'Link Extractor is now active. You can collect links from supported webpages using the dashboard.',
    whenDisabled:
      'Link Extractor is disabled. Its extraction functionality will not be available.',
    permissions: ['activeTab', 'scripting', 'tabs'],
    accentColor: '#2563EB',
  },
  {
    id: 'url-cleaner',
    name: 'URL Cleaner',
    category: 'Link Research',
    shortDesc: 'Normalizes URLs and strips unnecessary tracking parameters.',
    whatItDoes:
      'Removes tracking parameters (utm_*, fbclid, gclid, mc_cid, igshid) while preserving meaningful query strings and showing original vs. cleaned URLs.',
    whenEnabled:
      'URL Cleaner is now active. You can clean and normalize URL lists from the dashboard.',
    whenDisabled:
      'URL Cleaner is disabled. URL normalization controls will not be available.',
    permissions: ['None (Local Processing)'],
    accentColor: '#0EA5E9',
  },
  {
    id: 'duplicate-url-remover',
    name: 'Duplicate URL Remover',
    category: 'Link Research',
    shortDesc: 'Detects and removes duplicate URLs after canonical normalization.',
    whatItDoes:
      'Normalizes casing, trailing slashes, and parameter ordering before comparing URLs, keeping one canonical entry and reporting duplicate removal stats.',
    whenEnabled:
      'Duplicate URL Remover is now active. Deduplication and statistics tracking are available.',
    whenDisabled:
      'Duplicate URL Remover is disabled. Duplicate detection cannot execute.',
    permissions: ['None (Local Processing)'],
    accentColor: '#06B6D4',
  },
  {
    id: 'redirect-url-analyzer',
    name: 'Redirect URL Analyzer',
    category: 'Link Research',
    shortDesc: 'Follows permitted HTTP redirects and reveals destination chains.',
    whatItDoes:
      'Traces publicly accessible redirect chains hop-by-hop, showing HTTP status codes and final destination URLs without bypassing authentication or access controls.',
    whenEnabled:
      'Redirect URL Analyzer is now active. You can inspect redirect hops for public URLs.',
    whenDisabled:
      'Redirect URL Analyzer is disabled. Redirect chain analysis cannot execute.',
    permissions: ['host_permissions (http/https)'],
    accentColor: '#3B82F6',
  },
  {
    id: 'linkbridge-linkedin-launcher',
    name: 'LinkedIn in Android',
    category: 'Link Research',
    shortDesc: 'Converts PC-copied LinkedIn links into clean Android app links and opens the exact profile directly.',
    whatItDoes:
      'Normalizes PC LinkedIn links (regional subdomains, Sales Navigator, overlay/details sub-paths, /comm/, /mwlite/, authwall & tracking params), auto-resolves lnkd.in shortlinks, generates Android App Links + linkedin:// deep links + Intent URIs, and opens profiles inside the official LinkedIn Android app.',
    whenEnabled:
      'LinkedIn in Android is active. Launch it from Additional Tools, Sidebar, or Tool Launcher.',
    whenDisabled:
      'LinkedIn in Android is disabled. Enable it in Settings to convert PC links or launch LinkedIn Android profiles.',
    permissions: ['storage', 'tabs', 'host_permissions (http/https)'],
    accentColor: '#0A66C2',
  },
  {
    id: 'bulk-search',
    name: 'Bulk Search',
    category: 'Link Research',
    shortDesc: 'Runs single or bulk URLs & search queries at a 5-second interval with same-tab reuse and Copy All Tab.',
    whatItDoes:
      'Accepts single or bulk URLs and keyword queries in one unified box, clears input with Data Clear, searches or opens lines sequentially every 5 seconds in either one reused tab or separate tabs, and copies all open tab links cleanly with Copy All Tab.',
    whenEnabled:
      'Bulk Search is active. Open it from Link Research or Tool Launcher to queue timed searches or copy open tabs.',
    whenDisabled:
      'Bulk Search is disabled. Enable it in Settings to run timed bulk searches or open-tab copying.',
    permissions: ['tabs', 'clipboardWrite'],
    accentColor: '#4F46E5',
  },
  {
    id: 'profile-name-short-url',
    name: 'Profile Name & Short URL Extractor',
    category: 'Link Research',
    shortDesc: 'Extracts profile/page/group/website names, handles, and clean short URLs in bulk with Excel sheet & 1-click copy.',
    whatItDoes:
      'Accepts bulk Facebook (profile/page/group), LinkedIn (profile/company/group/school), X/Twitter, Instagram, and Website URLs, strips tracking params, extracts clean names & short URLs, resolves live website names, displays an Excel-style sheet with 1-click copy, and exports XLSX/CSV/JSON/TXT.',
    whenEnabled:
      'Profile Name & Short URL Extractor is active. Open it from Link Research, All Tools, or Home Search.',
    whenDisabled:
      'Profile Name & Short URL Extractor is disabled. Enable it in Settings to extract names and short URLs.',
    permissions: ['tabs', 'clipboardWrite', 'host_permissions (http/https)'],
    accentColor: '#EC4899',
  },

  // B. Website Research Tools
  {
    id: 'website-data-extractor',
    name: 'Website Data Extractor',
    category: 'Website Research',
    shortDesc: 'Extracts page title, canonical URL, metadata, headings, and public contacts.',
    whatItDoes:
      'Collects publicly accessible page titles, canonical URLs, meta descriptions, H1-H3 headings, and visible mailto/tel links according to user-selected fields.',
    whenEnabled:
      'Website Data Extractor is now active. Selective webpage extraction is available in the launcher.',
    whenDisabled:
      'Website Data Extractor is disabled. Webpage field extraction will not run.',
    permissions: ['activeTab', 'scripting', 'host_permissions'],
    accentColor: '#10B981',
  },
  {
    id: 'website-analyzer',
    name: 'Website Analyzer',
    category: 'Website Research',
    shortDesc: 'Audits domain metadata, canonicals, and sample link reachability.',
    whatItDoes:
      'Displays domain identity, page title, metadata completeness, canonical URL, heading counts, and tests sample links on the page to flag inaccessible targets.',
    whenEnabled:
      'Website Analyzer is now active. Technical website audits can be launched from the dashboard.',
    whenDisabled:
      'Website Analyzer is disabled. Website technical inspection is unavailable.',
    permissions: ['activeTab', 'scripting', 'host_permissions'],
    accentColor: '#059669',
  },
  {
    id: 'domain-info',
    name: 'Domain Information Tool',
    category: 'Website Research',
    shortDesc: 'Displays public DNS records and RDAP domain registration data.',
    whatItDoes:
      'Queries authorized public sources (Google DNS-over-HTTPS and public RDAP) to display A, AAAA, MX, TXT, and NS records alongside registration events.',
    whenEnabled:
      'Domain Information Tool is now active. Public DNS and RDAP lookups are ready.',
    whenDisabled:
      'Domain Information Tool is disabled. DNS and registration lookups are blocked.',
    permissions: ['host_permissions (dns.google, rdap.org)'],
    accentColor: '#14B8A6',
  },
  {
    id: 'technology-detector',
    name: 'Technology Detector',
    category: 'Website Research',
    shortDesc: 'Identifies verifiable CMS, frameworks, and analytics markers.',
    whatItDoes:
      'Inspects publicly detectable DOM and script indicators (meta generator, Next.js, React, WordPress, Shopify, GTM, Cloudflare) and reports exact evidence without guessing.',
    whenEnabled:
      'Technology Detector is now active. Verifiable stack detection is enabled.',
    whenDisabled:
      'Technology Detector is disabled. Website technology detection will not execute.',
    permissions: ['activeTab', 'scripting', 'host_permissions'],
    accentColor: '#0D9488',
  },

  // C. Business Research Tools
  {
    id: 'business-info-collector',
    name: 'Business Information Collector',
    category: 'Business Research',
    shortDesc: 'Extracts 15+ leadership & company fields from any website or Google Maps URL.',
    whatItDoes:
      'Auto-cleans pasted URLs (including Google Maps Business links and company sites) and extracts First/Last Name, Job Title, Personal Email/LinkedIn/Phone, Company Name, Website, Company Email, Address, Phone, Social URLs, and Business Hours.',
    whenEnabled:
      'Business Information Collector is now active. Structured business record entry is available.',
    whenDisabled:
      'Business Information Collector is disabled. Business collection workflows are unavailable.',
    permissions: ['storage', 'unlimitedStorage'],
    accentColor: '#D97706',
  },
  {
    id: 'business-website-finder',
    name: 'Website Finder',
    category: 'Business Research',
    shortDesc: 'Evaluates candidate official business websites with confidence scoring.',
    whatItDoes:
      'Tests candidate domains for a business name, inspects reachable titles, and displays explicit match confidence without marking unverified domains as confirmed.',
    whenEnabled:
      'Website Finder is now active. Candidate domain verification can be executed.',
    whenDisabled:
      'Website Finder is disabled. Website verification tools are hidden.',
    permissions: ['host_permissions (http/https)'],
    accentColor: '#F59E0B',
  },
  {
    id: 'business-contact-research',
    name: 'Directory Profile URL Collector',
    category: 'Business Research',
    shortDesc: 'Collects verified individual business listing & profile URLs from directory websites.',
    whatItDoes:
      'Analyzes directories and category listing pages using HTML, DOM Card, Structured Data (JSON-LD), and Pagination detection while strictly excluding general pages, personal profiles, external homepages, and duplicates.',
    whenEnabled:
      'Directory Profile URL Collector is now active. Unlimited directory profile extraction is enabled.',
    whenDisabled:
      'Directory Profile URL Collector is disabled. Directory profile URL extraction cannot execute.',
    permissions: ['tabs', 'scripting', 'host_permissions (http/https)', 'storage'],
    accentColor: '#10B981',
  },
  {
    id: 'social-profile-organizer',
    name: 'Social Profile Link Organizer',
    category: 'Business Research',
    shortDesc: 'Automatically scans websites to find, deduplicate, and organize all public social media profile links.',
    whatItDoes:
      'Scans the homepage and accessible internal pages (About, Contact, Team, Header, Footer) respecting robots.txt, extracts complete profile URLs across 13+ platforms, removes duplicates without retaining internal scan history, and exports CSV, Excel CSV, JSON, and TXT.',
    whenEnabled:
      'Social Profile Link Organizer is now active. Website social profile scanning and organization are ready.',
    whenDisabled:
      'Social Profile Link Organizer is disabled. Social profile organization is unavailable.',
    permissions: ['host_permissions (http/https)', 'storage'],
    accentColor: '#E11D48',
  },
  {
    id: 'business-info-extractor',
    name: 'Business info',
    category: 'Business Research',
    shortDesc: 'Extract Business Details, Contact Information, and Social Media Profiles from Website and Google Maps URLs.',
    whatItDoes:
      'Auto-detects company websites or Google Maps URLs, safely resolves share links, extracts verified addresses, phones, emails, LinkedIn, Facebook, Instagram, and X profiles with source URL verification.',
    whenEnabled:
      'Business info is now active. Launch it from the header Tools Menu or Tool Launcher.',
    whenDisabled:
      'Business info is disabled. Structured business & social extraction will not execute.',
    permissions: ['host_permissions (http/https)', 'storage'],
    accentColor: '#6366F1',
  },
  {
    id: 'linkedin-mail-hunter',
    name: 'LinkedIn Mail Hunter',
    category: 'Business Research',
    shortDesc: 'Extracts emails, company & contact details from LinkedIn profiles or Facebook pages.',
    whatItDoes:
      'Accepts single or bulk LinkedIn profile/company URLs or Facebook page links, resolves public company websites and directories, and extracts Website, Business Email, Personal Business Email, Phone Number, Address, Location, Industry, Company Size, LinkedIn/Facebook URLs, Contact Person, Job Title, and Source URL.',
    whenEnabled:
      'LinkedIn Mail Hunter is now active. Launch it from Tool Launcher to extract LinkedIn and Facebook business contacts.',
    whenDisabled:
      'LinkedIn Mail Hunter is disabled. Social profile and company email hunting is unavailable.',
    permissions: ['host_permissions (http/https)', 'storage'],
    accentColor: '#0284C7',
  },
  {
    id: 'mail-hunter',
    name: 'Mail Hunter',
    category: 'Business Research',
    shortDesc: 'Finds niche & city-targeted personal/business emails across selected email providers.',
    whatItDoes:
      'Searches public web sources and directories using Niche Name, City/State/Country, and selected Personal Email Providers (@gmail.com, @yahoo.com, @outlook.com, @hotmail.com, @icloud.com, etc.), strictly filtering results by target niche, location, and chosen domains with 1-click Copy All Emails and 3-column Excel export (Email, City, Niche).',
    whenEnabled:
      'Mail Hunter is now active. Targeted niche email hunting is ready.',
    whenDisabled:
      'Mail Hunter is disabled. Niche email discovery is disabled.',
    permissions: ['host_permissions (http/https)', 'storage'],
    accentColor: '#7C3AED',
  },
  {
    id: 'b2b-lead-enrichment',
    name: 'B2B Lead Enrichment',
    category: 'Business Research',
    shortDesc: 'Enriches incomplete business lead records from CSV, bulk text, or single lookups with source provenance.',
    whatItDoes:
      'Accepts CSV files with auto-mapped columns, bulk lead lists, or single website/company/LinkedIn inputs; crawls official public websites and business directories; verifies domain consistency; and tracks field-level source URLs, verification states, and completeness scores without overwriting user inputs or inventing unfound contacts.',
    whenEnabled:
      'B2B Lead Enrichment is now active. Launch it from Tool Launcher or the header Tools Menu.',
    whenDisabled:
      'B2B Lead Enrichment is disabled. Enable it in Settings to enrich business lead datasets.',
    permissions: ['host_permissions (http/https)', 'storage'],
    accentColor: '#2563EB',
  },
  {
    id: 'advanced-email-finder',
    name: 'Advanced Email Finder',
    category: 'Business Research',
    shortDesc: 'Extracts, cleans, classifies, and deduplicates all email types from large texts & authorized webpages.',
    whatItDoes:
      'Processes large copied Google Search results, websites, directories, and documents in responsive chunks to extract Gmail, Outlook, Yahoo, business, corporate, educational, and departmental email addresses with bare 1-per-line copy, robots.txt-respecting web inspection, and TXT/CSV/XLSX/JSON exports.',
    whenEnabled:
      'Advanced Email Finder is now active. Launch it from Tools Menu (Additional Tools) or Tool Launcher.',
    whenDisabled:
      'Advanced Email Finder is disabled. Enable it in Settings to run email extraction.',
    permissions: ['host_permissions (http/https)', 'storage'],
    accentColor: '#0284C7',
  },
  {
    id: 'review-finder',
    name: 'Review Finder',
    category: 'Business Research',
    shortDesc: 'Find 1★ & 5★ public business reviews from Yelp & BBB with strict exact-vs-similar separation.',
    whatItDoes:
      'Searches publicly accessible Yelp and BBB business pages without mandatory paid API keys, classifies accessible reviews strictly by numeric rating (1★ & 5★), obeys BBB link-only policy, separates Exact Business matches from Similar Nearby Businesses, and exports CSV/JSON/XLSX.',
    whenEnabled:
      'Review Finder is now active. Launch it from Business Research or Tool Launcher to research Yelp & BBB reviews.',
    whenDisabled:
      'Review Finder is disabled. Enable it in Settings to search public business reviews.',
    permissions: ['tabs', 'scripting', 'host_permissions (http/https)', 'storage'],
    accentColor: '#FACC15',
  },
  {
    id: 'gmaps-business-extractor',
    name: 'Google Maps Business Data Extractor',
    category: 'Business Research',
    shortDesc: 'Extracts verified business leads into a 23-column master table with 4-platform social matching (Facebook, Instagram, LinkedIn, Twitter/X).',
    whatItDoes:
      'Supports Google Places API (New) via secure proxy and Free (No API Key) OSM/Photon/Nominatim/Wikidata extraction, integrates directly with Social Profile Link Organizer using persistent Business ID + Job ID matching (Facebook, Instagram, LinkedIn, Twitter/X only), flags conflicts, and exports CSV, Excel (.xlsx) with hyperlinks, JSON, and TSV.',
    whenEnabled:
      'Google Maps Business Data Extractor is now active. Launch it from Business Research or Tool Launcher.',
    whenDisabled:
      'Google Maps Business Data Extractor is disabled. Enable it in Settings to extract business leads.',
    permissions: ['storage', 'downloads', 'unlimitedStorage', 'host_permissions (http/https)'],
    accentColor: '#06B6D4',
  },

  // D. Data Management Tools
  {
    id: 'csv-importer',
    name: 'CSV Importer',
    category: 'Data Management',
    shortDesc: 'Imports CSV files with row preview, encoding cleanup, and mapping.',
    whatItDoes:
      'Reads CSV files with UTF-8 BOM handling, previews parsed rows, lets you map columns to workspace fields, and stores records locally in IndexedDB.',
    whenEnabled:
      'CSV Importer is now active. You can upload and map CSV files into your workspace.',
    whenDisabled:
      'CSV Importer is disabled. CSV file import actions will not be available.',
    permissions: ['unlimitedStorage'],
    accentColor: '#7C3AED',
  },
  {
    id: 'csv-exporter',
    name: 'CSV Exporter',
    category: 'Data Management',
    shortDesc: 'Exports selected workspace records as CSV, JSON, or TXT.',
    whatItDoes:
      'Provides custom column selection and exports filtered or complete Data Workspace datasets in RFC-4180 CSV, formatted JSON, or plain TXT.',
    whenEnabled:
      'CSV Exporter is now active. Custom dataset exports are available.',
    whenDisabled:
      'CSV Exporter is disabled. Custom dataset exporting is disabled.',
    permissions: ['None (Local Export)'],
    accentColor: '#6366F1',
  },
  {
    id: 'excel-data-cleaner',
    name: 'Excel Data Cleaner',
    category: 'Data Management',
    shortDesc: 'Removes blank rows, trims whitespace, and flags missing fields.',
    whatItDoes:
      'Cleans pasted or uploaded tabular records by removing blank lines, trimming extra whitespace, standardizing text casing, flagging missing fields, and deduplicating.',
    whenEnabled:
      'Excel Data Cleaner is now active. Spreadsheet cleanup pipelines are ready.',
    whenDisabled:
      'Excel Data Cleaner is disabled. Tabular data cleaning cannot execute.',
    permissions: ['None (Local Processing)'],
    accentColor: '#8B5CF6',
  },
  {
    id: 'data-formatter',
    name: 'Data Formatter',
    category: 'Data Management',
    shortDesc: 'Applies formatting rules to phones, URLs, business names, and addresses.',
    whatItDoes:
      'Formats batches of phone numbers, URLs, business names, and street addresses using configurable standardization rules.',
    whenEnabled:
      'Data Formatter is now active. Field standardization rules are enabled.',
    whenDisabled:
      'Data Formatter is disabled. Formatting transformations will not execute.',
    permissions: ['None (Local Processing)'],
    accentColor: '#EC4899',
  },
  {
    id: 'data-validator',
    name: 'Data Validator',
    category: 'Data Management',
    shortDesc: 'Validates URL syntax, required fields, and verification status.',
    whatItDoes:
      'Audits workspace records for malformed URLs, missing required attributes, and missing source tracking, flagging incomplete or unverified rows.',
    whenEnabled:
      'Data Validator is now active. Dataset integrity auditing is available.',
    whenDisabled:
      'Data Validator is disabled. Record validation checks cannot execute.',
    permissions: ['None (Local Processing)'],
    accentColor: '#16A34A',
  },
  {
    id: 'bulk-url-checker',
    name: 'Bulk URL Checker',
    category: 'Data Management',
    shortDesc: 'Checks URL reachability and HTTP statuses with controlled concurrency.',
    whatItDoes:
      'Probes lists of public URLs in rate-limited batches, displaying HTTP status codes, response latency, and separating network errors from unavailable pages.',
    whenEnabled:
      'Bulk URL Checker is now active. Batch HTTP reachability checks are enabled.',
    whenDisabled:
      'Bulk URL Checker is disabled. Bulk URL probing is blocked.',
    permissions: ['host_permissions (http/https)'],
    accentColor: '#2563EB',
  },
  {
    id: 'email-verification-tool',
    name: 'Email Verification Tool',
    category: 'Data Management',
    shortDesc: 'Runs syntax, DNS/MX, disposable, role-based, free-provider, catch-all & safe SMTP verification.',
    whatItDoes:
      'Verifies single or bulk email lists with syntax checks, DNS/MX lookup, customizable disposable domain detection, role-based and free-provider tagging, catch-all analysis, and optional read-only SMTP or server-side API mailbox probing—accurately reporting VALID, INVALID, RISKY, CATCH-ALL, UNKNOWN, or UNVERIFIABLE.',
    whenEnabled:
      'Email Verification Tool is now active. Single and bulk verification pipelines are ready.',
    whenDisabled:
      'Email Verification Tool is disabled. Switch it on in Settings to verify email lists.',
    permissions: ['host_permissions (http/https)', 'storage'],
    accentColor: '#059669',
  },
  {
    id: 'advanced-excel-duplicate-remover',
    name: 'Advanced Excel Duplicate Remover',
    category: 'Data Management',
    shortDesc: '100% local duplicate removal matching Website URL & Phone Number columns while preserving all data.',
    whatItDoes:
      'Parses pasted Excel/Google Sheets worksheets or local XLSX/CSV/TSV files 100% locally in browser memory, auto-detects Website URL & Phone Number columns (with manual column override), normalizes URLs and phone digits to remove duplicate rows while retaining first occurrences and original leading zeros, and exports clean TSV/XLSX/CSV/TXT/JSON.',
    whenEnabled:
      'Advanced Excel Duplicate Remover is now active. Launch it from Tools Menu (Additional Tools) or Tool Launcher.',
    whenDisabled:
      'Advanced Excel Duplicate Remover is disabled. Enable it in Settings to deduplicate worksheets.',
    permissions: ['None (100% Local Processing)'],
    accentColor: '#16A34A',
  },
  {
    id: 'advanced-identity-generator',
    name: 'Fake name Generator',
    category: 'Data Management',
    shortDesc: 'One-click fictional NID profile (126 studio portraits), USA Smart Card, sandbox Mastercard & matching usernames.',
    whatItDoes:
      'Generates a complete fictional National ID Card preview with 126 built-in male & female photorealistic studio portraits, father/mother names, blood group, NID number, a USA Smart Card ID preview, random Luhn-valid sandbox test Mastercard details, and matching usernames/suggested email for UI & QA testing.',
    whenEnabled:
      'Fake name Generator is now active. Launch it from Tools Menu (Additional Tools) or Tool Launcher.',
    whenDisabled:
      'Fake name Generator is disabled. Enable it in Settings to generate fictional test identities.',
    permissions: ['None (100% Local Processing)'],
    accentColor: '#8B5CF6',
  },

  // E. Security & Auth Tools
  {
    id: 'totp-2fa-analyzer',
    name: '2FA Secret Key Analyzer',
    category: 'Security & Auth',
    shortDesc: 'Local Base32 & otpauth:// key inspector, QR generator & live TOTP/HOTP generator.',
    whatItDoes:
      'Parses Base32 secrets and otpauth:// URIs locally in browser memory, detects TOTP/HOTP type, SHA1/SHA256/SHA512 algorithm, digit length, and interval, renders scannable QR codes offline, and computes live auto-refreshing OTP codes via Web Crypto without storing or transmitting keys.',
    whenEnabled:
      '2FA Secret Key Analyzer is now active. You can inspect 2FA secrets, generate QR setup codes, and compute local TOTP/HOTP codes.',
    whenDisabled:
      '2FA Secret Key Analyzer is disabled. Switch it on in Settings to inspect 2FA keys or generate OTP codes.',
    permissions: ['None (Local Memory Crypto Only)'],
    accentColor: '#06B6D4',
  },
];
