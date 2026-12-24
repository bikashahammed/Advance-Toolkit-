import { ActivityLog, ToolDefinition, ToolkitSettings, ToolkitStats } from '../types/toolkit';
import { TOOL_DEFINITIONS } from './toolRegistry';

export const EXPECTED_TOOL_COUNT = 29;

export interface ConditionalFieldOption {
  value: string;
  label: string;
}

export interface ConditionalConfigField {
  key: string;
  section: string;
  type: 'boolean' | 'text' | 'select' | 'multiselect';
  label: string;
  placeholder?: string;
  options?: Array<string | ConditionalFieldOption>;
  defaultValue: boolean | string | string[];
}

interface ToolCapabilityMeta {
  family: string;
  executionTarget: string;
  modulePath: string;
  inputs: string[];
  outputs: string[];
  processingFunctions: string[];
  exports: string[];
  storageId: string;
  conditionalDomains: string[];
  usesTabs: boolean;
  usesScripting: boolean;
  usesHostNetwork: boolean;
}

const TOOL_CAPABILITY_MANIFEST: Record<string, ToolCapabilityMeta> = {
  'link-extractor': {
    family: 'url-social',
    executionTarget: 'modal',
    modulePath: 'src/components/tools/LinkAndWebsiteTools.tsx + extension/tools/core-processors.js',
    inputs: ['Open Browser Tab', 'Target Public URL', 'HTML Snippet'],
    outputs: ['Anchor Text', 'Destination URL', 'Link Type (Internal/External)'],
    processingFunctions: ['parseHtmlForResearch', 'EXTRACT_FROM_TAB', 'FETCH_PUBLIC_HTML'],
    exports: ['csv', 'txt', 'json'],
    storageId: 'tool_config_link-extractor',
    conditionalDomains: ['urlAndSocial'],
    usesTabs: true,
    usesScripting: true,
    usesHostNetwork: true,
  },
  'url-cleaner': {
    family: 'url-social',
    executionTarget: 'modal',
    modulePath: 'src/lib/processors.ts + extension/tools/core-processors.js',
    inputs: ['Bulk URL List'],
    outputs: ['Original URL', 'Cleaned URL', 'Removed Params Count'],
    processingFunctions: ['cleanSingleUrl'],
    exports: ['csv', 'txt', 'json'],
    storageId: 'tool_config_url-cleaner',
    conditionalDomains: ['urlAndSocial'],
    usesTabs: false,
    usesScripting: false,
    usesHostNetwork: false,
  },
  'duplicate-url-remover': {
    family: 'url-social',
    executionTarget: 'modal',
    modulePath: 'src/lib/processors.ts + extension/tools/core-processors.js',
    inputs: ['Bulk URL List'],
    outputs: ['Unique Canonical URLs', 'Duplicate Count'],
    processingFunctions: ['deduplicateUrls', 'cleanSingleUrl'],
    exports: ['csv', 'txt', 'json'],
    storageId: 'tool_config_duplicate-url-remover',
    conditionalDomains: ['urlAndSocial'],
    usesTabs: false,
    usesScripting: false,
    usesHostNetwork: false,
  },
  'redirect-url-analyzer': {
    family: 'url-social',
    executionTarget: 'modal',
    modulePath: 'server.ts + extension/background/service-worker.js',
    inputs: ['Public HTTP/HTTPS URL List'],
    outputs: ['Hop Chain', 'Status Codes', 'Final Destination URL'],
    processingFunctions: ['TRACE_REDIRECT', 'traceRedirectChain'],
    exports: ['csv', 'txt', 'json'],
    storageId: 'tool_config_redirect-url-analyzer',
    conditionalDomains: ['urlAndSocial', 'websiteAnalyzer'],
    usesTabs: false,
    usesScripting: false,
    usesHostNetwork: true,
  },
  'linkbridge-linkedin-launcher': {
    family: 'url-social',
    executionTarget: 'view-linkbridge-launcher',
    modulePath: 'src/components/tools/LinkBridgeView.tsx + extension/tools/linkbridge-engine.js',
    inputs: ['Single to 100+ PC LinkedIn URLs', 'TXT/CSV File'],
    outputs: ['Clean Android LinkedIn URL', 'Android Intent URI', 'Status & Type'],
    processingFunctions: ['processBulkLinkedInInputs', 'normalizeCleanLinkedInUrl', 'buildAndroidIntentUrl'],
    exports: ['csv', 'xlsx', 'txt', 'json'],
    storageId: 'tool_config_linkbridge-linkedin-launcher',
    conditionalDomains: ['urlAndSocial'],
    usesTabs: true,
    usesScripting: false,
    usesHostNetwork: true,
  },
  'bulk-search': {
    family: 'url-social',
    executionTarget: 'view-bulk-search',
    modulePath: 'src/components/tools/BulkSearchView.tsx + extension/dashboard/bulk-search-ui.js',
    inputs: ['Single or Bulk URLs & Search Queries'],
    outputs: ['Timed 5s Tab Queue', 'Open Browser Tabs List (Copy All Tab)'],
    processingFunctions: ['LIST_OPEN_TABS', 'OPEN_OR_UPDATE_BULK_SEARCH_TAB'],
    exports: ['txt', 'csv'],
    storageId: 'tool_config_bulk-search',
    conditionalDomains: ['urlAndSocial'],
    usesTabs: true,
    usesScripting: false,
    usesHostNetwork: false,
  },
  'website-data-extractor': {
    family: 'website-analyzer',
    executionTarget: 'modal',
    modulePath: 'src/components/tools/LinkAndWebsiteTools.tsx + extension/tools/core-processors.js',
    inputs: ['Open Tab', 'Public Website URL', 'Raw HTML'],
    outputs: ['Title', 'Canonical URL', 'Meta Description', 'H1-H3 Headings', 'Public Emails & Phones'],
    processingFunctions: ['parseHtmlForResearch', 'EXTRACT_FROM_TAB', 'FETCH_PUBLIC_HTML'],
    exports: ['csv', 'txt', 'json'],
    storageId: 'tool_config_website-data-extractor',
    conditionalDomains: ['websiteAnalyzer'],
    usesTabs: true,
    usesScripting: true,
    usesHostNetwork: true,
  },
  'website-analyzer': {
    family: 'website-analyzer',
    executionTarget: 'modal',
    modulePath: 'src/lib/advancedCrawlers.ts + extension/dashboard/analyzer-ui.js',
    inputs: ['Target Website URL', 'Optional Competitor URLs'],
    outputs: ['SEO Score', 'DNS/RDAP', 'SSL Metadata', 'Broken Links', 'Tech Stack', 'Speed & Mobile Score'],
    processingFunctions: ['ANALYZE_WEBSITE', 'buildWebsiteAnalysisReport'],
    exports: ['csv', 'txt', 'json', 'html'],
    storageId: 'tool_config_website-analyzer',
    conditionalDomains: ['websiteAnalyzer'],
    usesTabs: true,
    usesScripting: true,
    usesHostNetwork: true,
  },
  'domain-info': {
    family: 'website-analyzer',
    executionTarget: 'modal',
    modulePath: 'src/components/tools/LinkAndWebsiteTools.tsx + extension/background/service-worker.js',
    inputs: ['Domain Name List'],
    outputs: ['A/AAAA/MX/TXT/NS DNS Records', 'RDAP Registration Dates & Registrar'],
    processingFunctions: ['DNS_LOOKUP'],
    exports: ['csv', 'txt', 'json'],
    storageId: 'tool_config_domain-info',
    conditionalDomains: ['websiteAnalyzer'],
    usesTabs: false,
    usesScripting: false,
    usesHostNetwork: true,
  },
  'technology-detector': {
    family: 'website-analyzer',
    executionTarget: 'modal',
    modulePath: 'src/lib/processors.ts + extension/tools/core-processors.js',
    inputs: ['Open Tab', 'Public Website URL'],
    outputs: ['Detected CMS', 'Frameworks', 'Analytics & CDN Markers'],
    processingFunctions: ['EXTRACT_FROM_TAB', 'FETCH_PUBLIC_HTML', 'parseHtmlForResearch'],
    exports: ['csv', 'txt', 'json'],
    storageId: 'tool_config_technology-detector',
    conditionalDomains: ['websiteAnalyzer'],
    usesTabs: true,
    usesScripting: true,
    usesHostNetwork: true,
  },
  'business-info-collector': {
    family: 'b2b-research',
    executionTarget: 'modal',
    modulePath: 'src/lib/advancedCrawlers.ts + extension/tools/advanced-crawlers.js',
    inputs: ['Company Website URLs', 'Google Maps Business URLs'],
    outputs: ['Company Name', 'Leadership Contact', 'Job Title', 'Business/Personal Email', 'Phone', 'Address', 'LinkedIn & Socials'],
    processingFunctions: ['CRAWL_BUSINESS_DETAILS', 'parseBusinessCollectorFromPages'],
    exports: ['csv', 'txt', 'json'],
    storageId: 'tool_config_business-info-collector',
    conditionalDomains: ['b2bResearch', 'urlAndSocial'],
    usesTabs: true,
    usesScripting: true,
    usesHostNetwork: true,
  },
  'business-website-finder': {
    family: 'b2b-research',
    executionTarget: 'modal',
    modulePath: 'src/lib/advancedCrawlers.ts + extension/tools/advanced-crawlers.js',
    inputs: ['Business Name', 'Optional Phone Number', 'Candidate URLs'],
    outputs: ['Official Website URL', 'Match Confidence Score', 'Phone/Maps Verification Source'],
    processingFunctions: ['FIND_BUSINESS_WEBSITES', 'parseWebsiteFinderInputLine'],
    exports: ['csv', 'txt', 'json'],
    storageId: 'tool_config_business-website-finder',
    conditionalDomains: ['b2bResearch'],
    usesTabs: false,
    usesScripting: false,
    usesHostNetwork: true,
  },
  'business-contact-research': {
    family: 'b2b-research',
    executionTarget: 'modal',
    modulePath: 'src/lib/businessLinkHunter.ts + extension/tools/business-link-hunter.js',
    inputs: ['Directory Listing URL', 'Pagination Depth'],
    outputs: ['Individual Business Listing URLs', 'Source Page', 'Deduplicated Directory Profiles'],
    processingFunctions: ['HUNT_BUSINESS_DIRECTORY_LINKS', 'extractBusinessLinksFromHtml'],
    exports: ['csv', 'txt', 'json', 'xlsx'],
    storageId: 'tool_config_business-contact-research',
    conditionalDomains: ['b2bResearch', 'urlAndSocial'],
    usesTabs: true,
    usesScripting: true,
    usesHostNetwork: true,
  },
  'social-profile-organizer': {
    family: 'url-social',
    executionTarget: 'modal',
    modulePath: 'src/lib/socialScanner.ts + extension/tools/social-scanner.js',
    inputs: ['Website URLs (Single or Bulk)'],
    outputs: ['13+ Platform Profile URLs', 'Profile Types', 'Deduplicated Platform Columns'],
    processingFunctions: ['SCAN_WEBSITE_SOCIAL_PROFILES', 'groupSocialUrlsByColumn'],
    exports: ['csv', 'xlsx', 'json', 'txt'],
    storageId: 'tool_config_social-profile-organizer',
    conditionalDomains: ['urlAndSocial', 'b2bResearch'],
    usesTabs: true,
    usesScripting: true,
    usesHostNetwork: true,
  },
  'profile-name-short-url': {
    family: 'url-social',
    executionTarget: 'modal',
    modulePath: 'src/lib/profileShortUrl.ts + extension/tools/profile-short-url.js',
    inputs: ['Bulk Facebook / LinkedIn / X / Instagram / Website URLs'],
    outputs: ['Platform', 'Type', 'Name', 'Handle / ID', 'Short URL', 'Original URL', 'Status'],
    processingFunctions: ['parseBulkProfileUrls', 'extractSiteNameFromHtml'],
    exports: ['xlsx', 'csv', 'json', 'txt'],
    storageId: 'tool_config_profile-name-short-url',
    conditionalDomains: ['urlAndSocial'],
    usesTabs: true,
    usesScripting: false,
    usesHostNetwork: true,
  },
  'review-finder': {
    family: 'b2b-research',
    executionTarget: 'modal',
    modulePath: 'src/components/tools/ReviewFinderTool.tsx + extension/tools/review-finder/',
    inputs: ['Business Name', 'Location (Optional)', 'Category (Optional)', '1★ / 5★ Filters', 'Yelp / BBB Sources'],
    outputs: ['Exact Business Records', 'Similar Business Records', 'Source URLs', 'Collection Status'],
    processingFunctions: ['searchReviewsClient', 'classifyReviewByRating', 'matchBusinessIdentity'],
    exports: ['csv', 'json', 'xlsx'],
    storageId: 'tool_config_review-finder',
    conditionalDomains: ['b2bResearch'],
    usesTabs: true,
    usesScripting: true,
    usesHostNetwork: true,
  },
  'gmaps-business-extractor': {
    family: 'b2b-research',
    executionTarget: 'modal',
    modulePath: 'src/components/tools/GmapsExtractorTool.tsx + extension/tools/gmaps-extractor/',
    inputs: ['Search Query (e.g. Locksmith in New York City, USA)', 'Data Source Mode', 'Target Limit (125–3,000)', 'Social Scraping Toggle'],
    outputs: ['Columns A–F Business Leads', 'Business Email', 'Organized Social Profiles (FB/IG/IN/YT/X/TT)'],
    processingFunctions: ['runGmapsExtraction', 'enrichBusinessesWithSocials', 'exportGmapsToXlsx'],
    exports: ['xlsx', 'csv', 'tsv'],
    storageId: 'tool_config_gmaps-business-extractor',
    conditionalDomains: ['b2bResearch', 'urlAndSocial'],
    usesTabs: false,
    usesScripting: false,
    usesHostNetwork: true,
  },
  'business-info-extractor': {
    family: 'b2b-research',
    executionTarget: 'view-business-extractor',
    modulePath: 'src/components/BusinessInfoExtractorView.tsx + extension/tools/business-extractor.js',
    inputs: ['Company Website or Google Maps Business URL (Single/Bulk)'],
    outputs: ['Business Details', 'Public Emails', 'Phones', 'Address', 'LinkedIn & Social Profiles', 'Source URL'],
    processingFunctions: ['runBusinessInfoExtraction', 'parsePageBusinessSignals', 'detectBusinessInputType'],
    exports: ['csv', 'txt', 'json'],
    storageId: 'tool_config_business-info-extractor',
    conditionalDomains: ['b2bResearch', 'urlAndSocial'],
    usesTabs: false,
    usesScripting: false,
    usesHostNetwork: true,
  },
  'linkedin-mail-hunter': {
    family: 'b2b-research',
    executionTarget: 'modal',
    modulePath: 'src/lib/mailHunters.ts + extension/tools/mail-hunters.js',
    inputs: ['LinkedIn Profile/Company URLs', 'Facebook Page URLs'],
    outputs: ['Website', 'Business Email', 'Personal Email', 'Phone', 'Address', 'Contact Person', 'Job Title', 'Industry'],
    processingFunctions: ['HUNT_SOCIAL_EMAIL_LEADS', 'extractWebsiteContactSignals'],
    exports: ['csv', 'xlsx', 'json', 'txt'],
    storageId: 'tool_config_linkedin-mail-hunter',
    conditionalDomains: ['b2bResearch', 'urlAndSocial'],
    usesTabs: false,
    usesScripting: false,
    usesHostNetwork: true,
  },
  'mail-hunter': {
    family: 'b2b-research',
    executionTarget: 'modal',
    modulePath: 'src/lib/mailHunters.ts + extension/tools/mail-hunters.js',
    inputs: ['Niche Keyword', 'City / State / Country', 'Target Email Providers'],
    outputs: ['Filtered Niche Emails', 'City', 'Niche', 'Source Snippet URL'],
    processingFunctions: ['HUNT_SERP_NICHE_EMAILS', 'buildMailHunterSearchPlan', 'parseGoogleSerpHits'],
    exports: ['csv', 'xlsx', 'json', 'txt'],
    storageId: 'tool_config_mail-hunter',
    conditionalDomains: ['b2bResearch'],
    usesTabs: true,
    usesScripting: true,
    usesHostNetwork: true,
  },
  'b2b-lead-enrichment': {
    family: 'b2b-research',
    executionTarget: 'view-b2b-enrichment',
    modulePath: 'src/components/tools/B2BEnrichmentToolView.tsx + extension/tools/b2b-enrichment.js',
    inputs: ['CSV Dataset', 'Bulk Lead Text', 'Single Company/LinkedIn Lookup'],
    outputs: ['Enriched B2B Lead Table', 'Source URLs', 'Completeness Score'],
    processingFunctions: ['ENRICH_B2B_LEADS', 'computeCompletenessScore'],
    exports: ['csv', 'xlsx', 'json', 'txt'],
    storageId: 'tool_config_b2b-lead-enrichment',
    conditionalDomains: ['b2bResearch', 'excelTools'],
    usesTabs: false,
    usesScripting: false,
    usesHostNetwork: true,
  },
  'advanced-email-finder': {
    family: 'b2b-research',
    executionTarget: 'view-advanced-email-finder',
    modulePath: 'src/components/tools/AdvancedEmailFinderView.tsx + extension/tools/email-finder/*',
    inputs: ['Large Pasted SERP/Document Text', 'Authorized Public URLs'],
    outputs: ['Classified Emails (Personal/Business/Corporate/Edu)', 'Clean 1-per-line Copy'],
    processingFunctions: ['parseEmailsFromText', 'classifyEmailType', 'deduplicateEmails'],
    exports: ['txt', 'csv', 'xlsx', 'json'],
    storageId: 'tool_config_advanced-email-finder',
    conditionalDomains: ['b2bResearch'],
    usesTabs: false,
    usesScripting: false,
    usesHostNetwork: true,
  },
  'csv-importer': {
    family: 'excel-tools',
    executionTarget: 'modal',
    modulePath: 'src/components/tools/BusinessAndDataTools.tsx + extension/tools/core-processors.js',
    inputs: ['CSV File', 'Column Mapping'],
    outputs: ['IndexedDB Workspace Records'],
    processingFunctions: ['parseCsvText', 'saveWorkspaceRecords'],
    exports: ['csv', 'json'],
    storageId: 'tool_config_csv-importer',
    conditionalDomains: ['excelTools'],
    usesTabs: false,
    usesScripting: false,
    usesHostNetwork: false,
  },
  'csv-exporter': {
    family: 'excel-tools',
    executionTarget: 'modal',
    modulePath: 'src/components/tools/BusinessAndDataTools.tsx + extension/tools/core-processors.js',
    inputs: ['IndexedDB Workspace Records', 'Selected Columns'],
    outputs: ['RFC-4180 CSV / JSON / TXT Export'],
    processingFunctions: ['exportRowsToCsv'],
    exports: ['csv', 'json', 'txt'],
    storageId: 'tool_config_csv-exporter',
    conditionalDomains: ['excelTools'],
    usesTabs: false,
    usesScripting: false,
    usesHostNetwork: false,
  },
  'excel-data-cleaner': {
    family: 'excel-tools',
    executionTarget: 'modal',
    modulePath: 'src/lib/processors.ts + extension/tools/core-processors.js',
    inputs: ['Pasted Spreadsheet / CSV Rows'],
    outputs: ['Cleaned Rows', 'Missing Field Flags', 'Duplicate Report'],
    processingFunctions: ['cleanSpreadsheetRows'],
    exports: ['csv', 'txt', 'json'],
    storageId: 'tool_config_excel-data-cleaner',
    conditionalDomains: ['excelTools'],
    usesTabs: false,
    usesScripting: false,
    usesHostNetwork: false,
  },
  'data-formatter': {
    family: 'excel-tools',
    executionTarget: 'modal',
    modulePath: 'src/lib/processors.ts + extension/tools/core-processors.js',
    inputs: ['Phones, URLs, Business Names, Addresses'],
    outputs: ['Standardized Formatted Values'],
    processingFunctions: ['formatDataValue'],
    exports: ['csv', 'txt', 'json'],
    storageId: 'tool_config_data-formatter',
    conditionalDomains: ['excelTools'],
    usesTabs: false,
    usesScripting: false,
    usesHostNetwork: false,
  },
  'data-validator': {
    family: 'excel-tools',
    executionTarget: 'modal',
    modulePath: 'src/lib/processors.ts + extension/tools/core-processors.js',
    inputs: ['Workspace Records / URL List'],
    outputs: ['Validation Status', 'Incomplete/Malformed Flags'],
    processingFunctions: ['validateWorkspaceRecord', 'validateUrlList'],
    exports: ['csv', 'txt', 'json'],
    storageId: 'tool_config_data-validator',
    conditionalDomains: ['excelTools'],
    usesTabs: false,
    usesScripting: false,
    usesHostNetwork: false,
  },
  'bulk-url-checker': {
    family: 'website-analyzer',
    executionTarget: 'modal',
    modulePath: 'server.ts + extension/background/service-worker.js',
    inputs: ['Bulk URL List'],
    outputs: ['HTTP Status Code', 'Reachable Flag', 'Final Redirect URL', 'Latency (ms)'],
    processingFunctions: ['CHECK_URL_STATUS', 'checkSingleUrl'],
    exports: ['csv', 'txt', 'json'],
    storageId: 'tool_config_bulk-url-checker',
    conditionalDomains: ['websiteAnalyzer', 'urlAndSocial'],
    usesTabs: false,
    usesScripting: false,
    usesHostNetwork: true,
  },
  'email-verification-tool': {
    family: 'email-verifier',
    executionTarget: 'view-email-verifier',
    modulePath: 'src/components/tools/EmailVerifierToolView.tsx + extension/tools/email-verifier.js',
    inputs: ['Single Email', 'Bulk Email List / CSV'],
    outputs: ['Status (VALID/INVALID/RISKY/CATCH-ALL/UNKNOWN)', 'MX Records', 'Disposable/Role Flags'],
    processingFunctions: ['verifyEmailDnsLocally', 'VERIFY_EMAIL_ADDRESS'],
    exports: ['csv', 'txt', 'json'],
    storageId: 'tool_config_email-verification-tool',
    conditionalDomains: ['emailVerifier'],
    usesTabs: false,
    usesScripting: false,
    usesHostNetwork: true,
  },
  'advanced-excel-duplicate-remover': {
    family: 'excel-tools',
    executionTarget: 'view-excel-dedupe',
    modulePath: 'src/components/tools/ExcelDuplicateRemoverView.tsx + extension/tools/excel-dedupe/*',
    inputs: ['XLSX/CSV/TSV File', 'Pasted Worksheet Table'],
    outputs: ['Deduplicated Worksheet', 'Removed Duplicate Count', 'Preserved Leading Zeros'],
    processingFunctions: ['parseTabularInput', 'detectDuplicatesByCompositeKey', 'exportCleanSpreadsheet'],
    exports: ['xlsx', 'csv', 'txt', 'json'],
    storageId: 'tool_config_advanced-excel-duplicate-remover',
    conditionalDomains: ['excelTools'],
    usesTabs: false,
    usesScripting: false,
    usesHostNetwork: false,
  },
  'advanced-identity-generator': {
    family: 'identity-sandbox',
    executionTarget: 'view-identity-generator',
    modulePath: 'src/components/tools/IdentityGeneratorView.tsx + extension/tools/identity-generator/*',
    inputs: ['One-Click Generate Fictional Identity'],
    outputs: ['NID Card Profile', 'USA Smart Card Preview', 'Sandbox Test Mastercard', 'Matching Usernames'],
    processingFunctions: ['generateCompleteIdentity', 'pickRandomCartoonAvatar'],
    exports: ['json', 'txt'],
    storageId: 'tool_config_advanced-identity-generator',
    conditionalDomains: ['identitySandbox'],
    usesTabs: false,
    usesScripting: false,
    usesHostNetwork: false,
  },
  'totp-2fa-analyzer': {
    family: 'security-crypto',
    executionTarget: 'modal',
    modulePath: 'src/components/tools/TotpAnalyzerTool.tsx + extension/tools/totp-analyzer.js',
    inputs: ['Base32 Secret Key', 'otpauth:// URI'],
    outputs: ['Algorithm/Digits/Interval Info', 'Offline QR Code', 'Live TOTP/HOTP Code'],
    processingFunctions: ['parseTotpSecretOrUri', 'computeOtpCode', 'renderQrSvg'],
    exports: ['txt', 'json'],
    storageId: 'tool_config_totp-2fa-analyzer',
    conditionalDomains: ['securityCrypto'],
    usesTabs: false,
    usesScripting: false,
    usesHostNetwork: false,
  },
};

export function buildConditionalToolConfigSchema(
  toolDef: ToolDefinition,
  meta: ToolCapabilityMeta
): ConditionalConfigField[] {
  const domains = meta.conditionalDomains || [];
  const fields: ConditionalConfigField[] = [
    { key: 'showSaveToWorkspaceBtn', section: 'Interface Controls', type: 'boolean', label: 'Show "Save to Workspace" Button', defaultValue: true },
    { key: 'showCopyExcelBtn', section: 'Interface Controls', type: 'boolean', label: 'Show "Copy for Excel" Button', defaultValue: true },
    { key: 'showExportFileBtns', section: 'Interface Controls', type: 'boolean', label: 'Show File Export Buttons', defaultValue: true },
    { key: 'showResultFilterBars', section: 'Interface Controls', type: 'boolean', label: 'Show In-Tool Result Filters', defaultValue: true },
  ];

  if (domains.includes('b2bResearch')) {
    fields.push(
      { key: 'stripPlusFromPhoneCopy', section: 'B2B Extraction Fields', type: 'boolean', label: 'Strip "+" Prefix on Phone Copy', defaultValue: true },
      { key: 'extractBusinessName', section: 'B2B Extraction Fields', type: 'boolean', label: 'Extract Business / Company Name', defaultValue: true },
      { key: 'extractCompanyWebsite', section: 'B2B Extraction Fields', type: 'boolean', label: 'Extract Official Company Website', defaultValue: true },
      { key: 'extractBusinessPhone', section: 'B2B Extraction Fields', type: 'boolean', label: 'Extract Business Phone Numbers', defaultValue: true },
      { key: 'extractBusinessAddress', section: 'B2B Extraction Fields', type: 'boolean', label: 'Extract Full Business Address', defaultValue: true },
      { key: 'extractContactNames', section: 'B2B Extraction Fields', type: 'boolean', label: 'Extract Decision-Maker Contact Names', defaultValue: true },
      { key: 'extractJobTitles', section: 'B2B Extraction Fields', type: 'boolean', label: 'Extract Job Titles / Roles', defaultValue: true },
      { key: 'extractBusinessEmail', section: 'B2B Extraction Fields', type: 'boolean', label: 'Extract Business Emails', defaultValue: true },
      { key: 'extractPersonalEmail', section: 'B2B Extraction Fields', type: 'boolean', label: 'Extract Personal / Direct Emails', defaultValue: true },
      { key: 'extractLinkedInUrls', section: 'B2B Extraction Fields', type: 'boolean', label: 'Extract LinkedIn Profile & Company URLs', defaultValue: true },
      { key: 'countryFilter', section: 'Research Filters & Integrity', type: 'text', label: 'Default Country Filter', placeholder: 'e.g. USA, UK, Bangladesh (optional)', defaultValue: '' },
      { key: 'cityFilter', section: 'Research Filters & Integrity', type: 'text', label: 'Default City / Region Filter', placeholder: 'e.g. New York, London (optional)', defaultValue: '' },
      { key: 'industryFilter', section: 'Research Filters & Integrity', type: 'text', label: 'Default Industry / Niche Filter', placeholder: 'e.g. Plumbing, SaaS (optional)', defaultValue: '' },
      { key: 'deduplicateResults', section: 'Research Filters & Integrity', type: 'boolean', label: 'Auto-Detect & Remove Duplicate Leads', defaultValue: true },
      { key: 'preserveSourceUrl', section: 'Research Filters & Integrity', type: 'boolean', label: 'Preserve Original Source URL on Every Lead', defaultValue: true }
    );
  }

  if (domains.includes('websiteAnalyzer')) {
    fields.push(
      { key: 'analyzeDomain', section: 'Website Audit Scope', type: 'boolean', label: 'Domain Identity & Canonical Audit', defaultValue: true },
      { key: 'analyzeDns', section: 'Website Audit Scope', type: 'boolean', label: 'DNS Records & RDAP Lookup', defaultValue: true },
      { key: 'analyzeSsl', section: 'Website Audit Scope', type: 'boolean', label: 'HTTPS / SSL Certificate Inspection', defaultValue: true },
      { key: 'analyzeSeo', section: 'Website Audit Scope', type: 'boolean', label: 'SEO & Heading Hierarchy Checks', defaultValue: true },
      { key: 'analyzeMetaTags', section: 'Website Audit Scope', type: 'boolean', label: 'Meta Tags & OpenGraph Inspection', defaultValue: true },
      { key: 'checkBrokenLinks', section: 'Website Audit Scope', type: 'boolean', label: 'Broken Link Reachability Probe', defaultValue: true },
      { key: 'checkMobileCompat', section: 'Website Audit Scope', type: 'boolean', label: 'Mobile Viewport Compatibility Check', defaultValue: true },
      { key: 'analyzeSpeed', section: 'Website Audit Scope', type: 'boolean', label: 'Response Latency & Speed Audit', defaultValue: true },
      { key: 'detectPdfLinks', section: 'Website Audit Scope', type: 'boolean', label: 'Detect Linked PDF Documents', defaultValue: true }
    );
  }

  if (domains.includes('urlAndSocial')) {
    fields.push(
      { key: 'normalizeUrls', section: 'URL & Social Rules', type: 'boolean', label: 'Canonical URL Normalization', defaultValue: true },
      { key: 'stripTrackingParams', section: 'URL & Social Rules', type: 'boolean', label: 'Remove Tracking Parameters (utm_*, fbclid, lipi)', defaultValue: true },
      { key: 'resolveRedirects', section: 'URL & Social Rules', type: 'boolean', label: 'Resolve Redirect Wrappers Safely', defaultValue: true },
      { key: 'removeDuplicateUrls', section: 'URL & Social Rules', type: 'boolean', label: 'Remove Duplicate URLs Automatically', defaultValue: true },
      { key: 'validateProfileUrls', section: 'URL & Social Rules', type: 'boolean', label: 'Strict Profile / Listing URL Validation', defaultValue: true }
    );
    if (toolDef.id === 'social-profile-organizer' || toolDef.id === 'business-info-extractor') {
      fields.push({
        key: 'socialPlatforms',
        section: 'Social Platform Selection',
        type: 'multiselect',
        label: 'Target Social Platforms',
        options: ['LinkedIn', 'Facebook', 'Instagram', 'X (Twitter)', 'YouTube', 'TikTok', 'Pinterest', 'GitHub'],
        defaultValue: ['LinkedIn', 'Facebook', 'Instagram', 'X (Twitter)', 'YouTube', 'TikTok'],
      });
    }
  }

  if (domains.includes('excelTools')) {
    fields.push(
      { key: 'preserveHeaders', section: 'Spreadsheet & Excel Pipeline', type: 'boolean', label: 'Preserve Original Header Row', defaultValue: true },
      { key: 'removeEmptyRows', section: 'Spreadsheet & Excel Pipeline', type: 'boolean', label: 'Remove Empty / Blank Rows', defaultValue: true },
      {
        key: 'duplicateComparisonMode',
        section: 'Spreadsheet & Excel Pipeline',
        type: 'select',
        label: 'Duplicate Comparison Rule',
        options: [
          { value: 'url_or_phone', label: 'Match Website URL OR Phone Number' },
          { value: 'url_and_phone', label: 'Match Website URL AND Phone Number' },
          { value: 'url_only', label: 'Match Website URL Only' },
          { value: 'phone_only', label: 'Match Phone Number Only' },
          { value: 'exact_row', label: 'Full Row Exact Match' },
        ],
        defaultValue: 'url_or_phone',
      },
      { key: 'autoFormatColumns', section: 'Spreadsheet & Excel Pipeline', type: 'boolean', label: 'Auto-Format & Auto-Fit Column Widths', defaultValue: true },
      { key: 'preserveOriginalData', section: 'Spreadsheet & Excel Pipeline', type: 'boolean', label: 'Preserve Original Text & Leading Zeros', defaultValue: true }
    );
  }

  if (domains.includes('emailVerifier')) {
    fields.push(
      { key: 'checkSyntax', section: 'Verification Checks', type: 'boolean', label: 'RFC Syntax Validation', defaultValue: true },
      { key: 'checkDnsMx', section: 'Verification Checks', type: 'boolean', label: 'Live DNS / MX Record Resolution', defaultValue: true },
      { key: 'flagDisposable', section: 'Verification Checks', type: 'boolean', label: 'Flag Disposable Email Domains', defaultValue: true },
      { key: 'flagRoleBased', section: 'Verification Checks', type: 'boolean', label: 'Tag Role-Based Accounts (info@, support@)', defaultValue: true },
      { key: 'allowCatchAllCheck', section: 'Verification Checks', type: 'boolean', label: 'Evaluate Catch-All Domain Behavior', defaultValue: true }
    );
  }

  if (domains.includes('identitySandbox')) {
    fields.push(
      {
        key: 'defaultIdentityRegion',
        section: 'Fictional Identity Generator Options',
        type: 'select',
        label: 'Default Profile Style',
        options: [
          { value: 'random', label: 'Auto Random Mix' },
          { value: 'usa', label: 'USA Smart Profile' },
          { value: 'bd', label: 'Bangladesh NID Profile' },
          { value: 'uk', label: 'UK / International Profile' },
        ],
        defaultValue: 'random',
      },
      { key: 'includeUsaSmartCard', section: 'Fictional Identity Generator Options', type: 'boolean', label: 'Show USA Smart Card Preview', defaultValue: true },
      { key: 'includeMastercard', section: 'Fictional Identity Generator Options', type: 'boolean', label: 'Include Sandbox Test Mastercard Details', defaultValue: true }
    );
  }

  if (domains.includes('securityCrypto')) {
    fields.push(
      {
        key: 'defaultOtpDigits',
        section: 'Local 2FA Analyzer Options',
        type: 'select',
        label: 'Default OTP Digit Length',
        options: [
          { value: '6', label: '6 Digits (Standard)' },
          { value: '8', label: '8 Digits' },
        ],
        defaultValue: '6',
      },
      { key: 'autoRefreshOtp', section: 'Local 2FA Analyzer Options', type: 'boolean', label: 'Live Auto-Refresh Countdown', defaultValue: true },
      { key: 'memoryOnlySecurity', section: 'Local 2FA Analyzer Options', type: 'boolean', label: 'Never Persist 2FA Secrets to Disk', defaultValue: true }
    );
  }

  return fields;
}

export interface DiscoveredToolRecord extends ToolDefinition {
  orderIndex: number;
  enabled: boolean;
  version: string;
  storageIdentifier: string;
  executionTarget: string;
  modulePath: string;
  family: string;
  inputs: string[];
  outputs: string[];
  processingFunctions: string[];
  exportFormats: string[];
  capabilities: {
    usesTabs: boolean;
    usesScripting: boolean;
    usesHostNetwork: boolean;
    conditionalDomains: string[];
  };
  configSchema: ConditionalConfigField[];
  defaultConfig: Record<string, unknown>;
  currentConfig: Record<string, unknown>;
  usageCount: number;
  recordsProcessed: number;
  errorCount: number;
  lastUsedAt: string | null;
  recentRank: number;
}

export interface ToolDiscoveryReport {
  discoveredAt: string;
  expectedCount: number;
  actualCount: number;
  countMatchesExpected: boolean;
  discrepancyNote: string;
  tools: DiscoveredToolRecord[];
  orphanedIds: string[];
  categoryCounts: Record<string, number>;
}

export function discoverExtensionTools(
  settings: ToolkitSettings | null = null,
  stats: ToolkitStats | null = null,
  logs: ActivityLog[] = []
): ToolDiscoveryReport {
  const recentlyUsed = Array.isArray(stats?.recentlyUsed) ? stats.recentlyUsed : [];
  const enabledMap = settings?.enabledTools || {};
  const toolConfigs = settings?.toolConfigs || {};

  const usageByTool = new Map<
    string,
    { count: number; recordsProcessed: number; lastUsedAt: string | null; errors: number }
  >();

  for (const log of logs) {
    if (!log?.toolId) continue;
    const prev = usageByTool.get(log.toolId) || {
      count: 0,
      recordsProcessed: 0,
      lastUsedAt: null,
      errors: 0,
    };
    prev.count += 1;
    prev.recordsProcessed += Number(log.recordsProcessed || 0);
    if (log.status === 'error') prev.errors += 1;
    if (!prev.lastUsedAt || new Date(log.timestamp) > new Date(prev.lastUsedAt)) {
      prev.lastUsedAt = log.timestamp;
    }
    usageByTool.set(log.toolId, prev);
  }

  const tools: DiscoveredToolRecord[] = TOOL_DEFINITIONS.map((tool, index) => {
    const meta = TOOL_CAPABILITY_MANIFEST[tool.id] || {
      family: 'general',
      executionTarget: 'modal',
      modulePath: 'src/lib/toolRegistry.ts',
      inputs: ['User Input'],
      outputs: ['Processed Output'],
      processingFunctions: ['executeToolGuarded'],
      exports: ['csv', 'json'],
      storageId: `tool_config_${tool.id}`,
      conditionalDomains: [],
      usesTabs: false,
      usesScripting: false,
      usesHostNetwork: false,
    };

    const configSchema = buildConditionalToolConfigSchema(tool, meta);
    const defaultConfig: Record<string, unknown> = {};
    for (const f of configSchema) {
      defaultConfig[f.key] = f.defaultValue;
    }
    const usage = usageByTool.get(tool.id) || {
      count: 0,
      recordsProcessed: 0,
      lastUsedAt: null,
      errors: 0,
    };

    return {
      ...tool,
      orderIndex: index + 1,
      enabled: enabledMap[tool.id] !== false,
      version: '1.0.0',
      storageIdentifier: meta.storageId,
      executionTarget: meta.executionTarget,
      modulePath: meta.modulePath,
      family: meta.family,
      inputs: meta.inputs,
      outputs: meta.outputs,
      processingFunctions: meta.processingFunctions,
      exportFormats: meta.exports,
      capabilities: {
        usesTabs: meta.usesTabs,
        usesScripting: meta.usesScripting,
        usesHostNetwork: meta.usesHostNetwork,
        conditionalDomains: meta.conditionalDomains,
      },
      configSchema,
      defaultConfig,
      currentConfig: {
        ...defaultConfig,
        ...(toolConfigs[tool.id] || {}),
      },
      usageCount: Math.max(usage.count, Number(stats?.toolUsageCounts?.[tool.id] || 0)),
      recordsProcessed: usage.recordsProcessed,
      errorCount: usage.errors,
      lastUsedAt: usage.lastUsedAt,
      recentRank: recentlyUsed.indexOf(tool.id),
    };
  });

  const activeIds = new Set(tools.map((t) => t.id));
  const orphanedIds = Object.keys(toolConfigs).filter((id) => !activeIds.has(id));
  if (settings?.orphanedConfigs) {
    for (const id of Object.keys(settings.orphanedConfigs)) {
      if (!activeIds.has(id) && !orphanedIds.includes(id)) orphanedIds.push(id);
    }
  }

  const categoryCounts: Record<string, number> = {};
  for (const t of tools) {
    categoryCounts[t.category] = (categoryCounts[t.category] || 0) + 1;
  }

  return {
    discoveredAt: new Date().toISOString(),
    expectedCount: EXPECTED_TOOL_COUNT,
    actualCount: tools.length,
    countMatchesExpected: tools.length === EXPECTED_TOOL_COUNT,
    discrepancyNote:
      tools.length === EXPECTED_TOOL_COUNT
        ? `All ${EXPECTED_TOOL_COUNT} existing tools reconciled accurately from source code.`
        : `Discrepancy detected: expected ${EXPECTED_TOOL_COUNT} tools, found ${tools.length} tools in registry.`,
    tools,
    orphanedIds,
    categoryCounts,
  };
}
