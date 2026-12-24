import { ToolDefinition } from '../types/toolkit';

export type EffectiveLanguage = 'en' | 'bn';

export function resolveLanguagePreference(langPref?: string): EffectiveLanguage {
  if (langPref === 'bn') return 'bn';
  if (langPref === 'en') return 'en';
  if (!langPref && typeof document !== 'undefined') {
    const uiLang = document.documentElement.dataset?.uiLang || document.documentElement.lang;
    if (uiLang === 'bn') return 'bn';
    if (uiLang === 'en') return 'en';
  }
  if (typeof navigator !== 'undefined') {
    const sysLang =
      (Array.isArray(navigator.languages) && navigator.languages[0]) ||
      navigator.language ||
      '';
    if (String(sysLang).toLowerCase().startsWith('bn')) {
      return 'bn';
    }
  }
  return 'en';
}

export const CATEGORY_BN: Record<string, string> = {
  All: 'সবগুলো',
  'All Enabled': 'সব সক্রিয় টুল',
  'Link Research': 'লিঙ্ক রিসার্চ',
  'Website Research': 'ওয়েবসাইট রিসার্চ',
  'Business Research': 'বিজনেস রিসার্চ',
  'Data Management': 'ডেটা ম্যানেজমেন্ট',
  'Security & Auth': 'নিরাপত্তা ও অথেনটিকেশন',
  General: 'সাধারণ',
};

export const TOOL_BN: Record<string, { name: string; shortDesc: string; whatItDoes: string }> = {
  'link-extractor': {
    name: 'লিঙ্ক এক্সট্র্যাক্টর',
    shortDesc: 'নির্বাচিত ওয়েবপেজ বা HTML থেকে সব অ্যাক্সেসযোগ্য লিঙ্ক সংগ্রহ করে।',
    whatItDoes: 'ওয়েবপেজ বা HTML স্ক্যান করে অ্যাঙ্কর টেক্সট, গন্তব্য URL এবং ইন্টারনাল/এক্সটার্নাল লিঙ্ক সংগ্রহ করে।',
  },
  'url-cleaner': {
    name: 'URL ক্লিনার',
    shortDesc: 'URL স্বাভাবিক করে এবং ট্র্যাকিং প্যারামিটার পরিষ্কার করে।',
    whatItDoes: 'utm_*, fbclid, gclid এর মতো ট্র্যাকিং প্যারামিটার সরিয়ে মূল URL সংরক্ষণ করে।',
  },
  'duplicate-url-remover': {
    name: 'ডুপ্লিকেট URL রিমুভার',
    shortDesc: 'URL তালিকা স্বাভাবিক করে ডুপ্লিকেট বাদ দেয় ও পরিসংখ্যান দেখায়।',
    whatItDoes: 'ট্রেইলিং স্ল্যাশ ও কোয়েরি অর্ডার মিলিয়ে প্রতিটি ইউনিক URL আলাদা করে।',
  },
  'redirect-url-analyzer': {
    name: 'রিডাইরেক্ট URL অ্যানালাইজার',
    shortDesc: 'HTTP রিডাইরেক্ট ধাপ ও চূড়ান্ত গন্তব্য URL পরীক্ষা করে।',
    whatItDoes: 'প্রতিটি URL-এর স্ট্যাটাস কোড, রিডাইরেক্ট হপ এবং চূড়ান্ত গন্তব্য লিঙ্ক রেকর্ড করে।',
  },
  'linkbridge-linkedin-launcher': {
    name: 'LinkedIn ইন Android',
    shortDesc: 'PC লিঙ্কডইন URL যাচাই করে অ্যান্ড্রয়েড অ্যাপ লিঙ্কে রূপান্তর ও Excel কলাম কপি করে।',
    whatItDoes: 'বাল্ক লিঙ্কডইন প্রোফাইল URL যাচাই করে সচল ও নষ্ট (Not Found) আলাদা করে, প্রোফাইল কার্ড দেখায় ও Excel কপি দেয়।',
  },
  'bulk-search': {
    name: 'বাল্ক সার্চ',
    shortDesc: 'এক বা একাধিক URL ও সার্চ কোয়েরি ৫ সেকেন্ড পরপর খোলে এবং সব ট্যাব কপি করে।',
    whatItDoes: 'বাল্ক URL ও কীওয়ার্ড ৫ সেকেন্ড পরপর ওপেন করে এবং Copy All Tab দিয়ে সব ওপেন ট্যাব কপি করে।',
  },
  'website-data-extractor': {
    name: 'ওয়েবসাইট ডেটা এক্সট্র্যাক্টর',
    shortDesc: 'পেজ টাইটেল, মেটাডাটা, হেডিং, ইমেইল, ফোন ও সোশ্যাল লিঙ্ক সংগ্রহ করে।',
    whatItDoes: 'নির্বাচিত ফিল্ড অনুযায়ী ওয়েবপেজের টাইটেল, মেটা বিবরণ, ইমেইল, ফোন ও সোশ্যাল লিঙ্ক সংগ্রহ করে।',
  },
  'website-analyzer': {
    name: 'ওয়েবসাইট অ্যানালাইজার',
    shortDesc: 'ডোমেইন মেটাডাটা, SSL, SEO, পারফরম্যান্স ও লিঙ্ক হেলথ অডিট করে।',
    whatItDoes: 'টার্গেট ওয়েবসাইট ও প্রতিযোগীদের DNS, SSL, SEO ও নিরাপত্তা স্কোর অডিট করে।',
  },
  'domain-info': {
    name: 'ডোমেইন ইনফরমেশন টুল',
    shortDesc: 'পাবলিক DNS রেকর্ড (A, MX, NS, TXT) ও RDAP রেজিস্ট্রেশন তথ্য দেখায়।',
    whatItDoes: 'Google DNS-over-HTTPS এবং RDAP থেকে ডোমেইনের প্রযুক্তিগত ও রেজিস্ট্রেশন তথ্য সংগ্রহ করে।',
  },
  'technology-detector': {
    name: 'টেকনোলজি ডিটেক্টর',
    shortDesc: 'ওয়েবসাইটের CMS, ফ্রেমওয়ার্ক এবং অ্যানালিটিক্স প্রযুক্তি শনাক্ত করে।',
    whatItDoes: 'WordPress, Shopify, React, Next.js ইত্যাদি পাবলিক টেকনোলজি সিগনেচার শনাক্ত করে।',
  },
  'business-info-collector': {
    name: 'বিজনেস ইনফরমেশন কালেক্টর',
    shortDesc: 'যেকোনো ওয়েবসাইট বা Google Maps URL থেকে ১৫+ কোম্পানির ও নেতৃত্বের তথ্য সংগ্রহ করে।',
    whatItDoes: 'কোম্পানির নাম, CEO, ইমেইল, ফোন, ঠিকানা, সোশ্যাল মিডিয়া ও কর্মঘণ্টা স্বয়ংক্রিয়ভাবে সংগ্রহ করে।',
  },
  'business-website-finder': {
    name: 'ওয়েবসাইট ফাইন্ডার',
    shortDesc: 'ব্যবসার নাম ও ফোন থেকে অফিশিয়াল ওয়েবসাইট ডোমেইন খুঁজে ও যাচাই করে।',
    whatItDoes: 'ব্যবসার নাম, ফোন নম্বর বা সম্ভাব্য URL যাচাই করে ম্যাচ কনফিডেন্স স্কোরসহ ফলাফল দেখায়।',
  },
  'business-contact-research': {
    name: 'ডিরেক্টরি প্রোফাইল URL কালেক্টর',
    shortDesc: 'ডিরেক্টরি ওয়েবসাইট থেকে যাচাইকৃত বিজনেস লিস্টিং ও প্রোফাইল URL সংগ্রহ করে।',
    whatItDoes: 'ডিরেক্টরি ওয়েবসাইট থেকে মূল বিজনেস প্রোফাইল লিঙ্ক আলাদা করে ডুপ্লিকেট বাদ দিয়ে আনলিমিটেড সংগ্রহ করে।',
  },
  'social-profile-organizer': {
    name: 'সোশ্যাল প্রোফাইল অর্গানাইজার',
    shortDesc: 'ওয়েবসাইট স্ক্যান করে সব সোশ্যাল মিডিয়া প্রোফাইল লিঙ্ক গুছিয়ে এক্সপোর্ট করে।',
    whatItDoes: 'ওয়েবসাইটের সোশ্যাল লিঙ্ক স্ক্যান করে ১৩+ প্ল্যাটফর্ম অনুযায়ী সাজিয়ে এক্সপোর্ট দেয়।',
  },
  'profile-name-short-url': {
    name: 'প্রোফাইল নাম ও শর্ট URL এক্সট্রাক্টর',
    shortDesc: 'Facebook, LinkedIn, X, Instagram ও Website URL থেকে নাম ও শর্ট URL বের করে Excel শিটে দেখায়।',
    whatItDoes: 'বাল্ক আকারে দেওয়া প্রোফাইল, পেজ, গ্রুপ ও ওয়েবসাইট লিঙ্ক থেকে নাম, হ্যান্ডেল ও ক্লিন শর্ট URL বের করে এক ক্লিকে কপি ও Excel এক্সপোর্ট দেয়।',
  },
  'business-info-extractor': {
    name: 'বিজনেস ইনফো',
    shortDesc: 'ওয়েবসাইট ও Google Maps URL থেকে কোম্পানির বিবরণ, যোগাযোগ ও সোশ্যাল প্রোফাইল বের করে।',
    whatItDoes: 'ওয়েবসাইট ও ম্যাপস লিঙ্ক থেকে কোম্পানির ইমেইল, ফোন, ঠিকানা, লিঙ্কডইন ও সোশ্যাল প্রোফাইল সংগ্রহ করে।',
  },
  'linkedin-mail-hunter': {
    name: 'লিঙ্কডইন মেইল হান্টার',
    shortDesc: 'LinkedIn প্রোফাইল বা Facebook পেজ থেকে ইমেইল ও কোম্পানির তথ্য খুঁজে দেয়।',
    whatItDoes: 'প্রোফাইল ও কোম্পানি পেজ বিশ্লেষণ করে ওয়েবসাইট, বিজনেস ইমেইল, ফোন ও ঠিকানা সংগ্রহ করে।',
  },
  'mail-hunter': {
    name: 'মেইল হান্টার',
    shortDesc: 'সার্চ ইঞ্জিনের স্নিপেট থেকে নির্দিষ্ট নিশ ও শহরের পাবলিক ইমেইল সংগ্রহ করে।',
    whatItDoes: 'কোটেড সার্চ চালিয়ে দৃশ্যমান ইমেইল সংগ্রহ ও Excel-রেডি এক্সপোর্ট দেয়।',
  },
  'b2b-lead-enrichment': {
    name: 'B2B লিড এনরিচমেন্ট',
    shortDesc: 'CSV, বাল্ক টেক্সট বা একক কোম্পানি ইনপুট থেকে B2B লিড ডেটা সমৃদ্ধ করে।',
    whatItDoes: 'কোম্পানির ইন্ডাস্ট্রি, সাইজ, ঠিকানা, CEO, ইমেইল ও লিঙ্কডইন সোর্স লিঙ্কসহ সমৃদ্ধ করে।',
  },
  'advanced-email-finder': {
    name: 'অ্যাডভান্সড ইমেইল ফাইন্ডার',
    shortDesc: 'বড় টেক্সট ও অনুমোদিত ওয়েবপেজ থেকে সব ধরনের ইমেইল বের করে শ্রেণিবদ্ধ করে।',
    whatItDoes: 'Gmail, Outlook, Yahoo এবং কর্পোরেট ইমেইল আলাদা করে ১-প্রতি-লাইনে কপি ও এক্সপোর্ট দেয়।',
  },
  'csv-importer': {
    name: 'CSV ইম্পোর্টার',
    shortDesc: 'কলাম ম্যাপিং ও এনকোডিং ক্লিনআপসহ CSV ফাইল ওয়ার্কস্পেসে ইম্পোর্ট করে।',
    whatItDoes: 'CSV ফাইল প্রিভিউ করে টাইটেল, URL ও ট্যাগ কলাম ম্যাপ করে ডেটা ওয়ার্কস্পেসে সংরক্ষণ করে।',
  },
  'csv-exporter': {
    name: 'CSV এক্সপোর্টার',
    shortDesc: 'নির্বাচিত ওয়ার্কস্পেস রেকর্ড CSV বা TXT ফাইলে এক্সপোর্ট করে।',
    whatItDoes: 'পছন্দমতো কলাম বেছে ফিল্টার করা বা সব রেকর্ড পরিষ্কার CSV ও TXT ফাইলে ডাউনলোড করতে দেয়।',
  },
  'excel-data-cleaner': {
    name: 'এক্সেল ডেটা ক্লিনার',
    shortDesc: 'ফাঁকা সারি সরায়, অতিরিক্ত স্পেস ছাঁটে এবং অসম্পূর্ণ ঘর চিহ্নিত করে।',
    whatItDoes: 'পেস্ট করা স্প্রেডশিট বা CSV ডেটা থেকে খালি সারি, স্পেস ও ডুপ্লিকেট সরিয়ে পরিষ্কার টেবিল তৈরি করে।',
  },
  'data-formatter': {
    name: 'ডেটা ফরম্যাটার',
    shortDesc: 'ফোন নম্বর, URL, ব্যবসার নাম ও ঠিকানা মানসম্মত ফরম্যাটে সাজায়।',
    whatItDoes: 'একসাথে অনেক ফোন নম্বর, URL, কোম্পানির নাম বা ঠিকানা স্ট্যান্ডার্ড অনুযায়ী ফরম্যাট করে।',
  },
  'data-validator': {
    name: 'ডেটা ভ্যালিডেটর',
    shortDesc: 'URL সিনট্যাক্স, প্রয়োজনীয় ফিল্ড ও যাচাইয়ের অবস্থা পরীক্ষা করে।',
    whatItDoes: 'বাল্ক URL বা ওয়ার্কস্পেস রেকর্ড পরীক্ষা করে ত্রুটিপূর্ণ লিঙ্ক ও অসম্পূর্ণ তথ্য আলাদা করে।',
  },
  'bulk-url-checker': {
    name: 'বাল্ক URL চেকার',
    shortDesc: 'একসাথে অনেক URL-এর HTTP স্ট্যাটাস ও সচলতা পরীক্ষা করে।',
    whatItDoes: 'URL তালিকা টেস্ট করে HTTP স্ট্যাটাস কোড এবং সচল/অচল লিঙ্ক আলাদা করে।',
  },
  'email-verification-tool': {
    name: 'ইমেইল ভেরিফিকেশন টুল',
    shortDesc: 'সিনট্যাক্স, DNS/MX, ডিসপোজেবল, রোল-ভিত্তিক ও catch-all ইমেইল যাচাই করে।',
    whatItDoes: 'একক বা বাল্ক ইমেইল যাচাই করে VALID, INVALID, RISKY ও CATCH-ALL অবস্থাসহ বিস্তারিত রিপোর্ট দেয়।',
  },
  'advanced-excel-duplicate-remover': {
    name: 'অ্যাডভান্সড এক্সেল ডুপ্লিকেট রিমুভার',
    shortDesc: '১০০% লোকালভাবে ওয়েবসাইট URL ও ফোন নম্বর মিলিয়ে এক্সেল ডুপ্লিকেট বাদ দেয়।',
    whatItDoes: 'XLSX/CSV/পেস্ট করা শীট থেকে প্রথম রেকর্ড রেখে ডুপ্লিকেট সারি সরায় ও শুরুর শূন্য (0) অক্ষুণ্ণ রাখে।',
  },
  'advanced-identity-generator': {
    name: 'ফেক নেম জেনারেটর',
    shortDesc: 'এক ক্লিকে ফিকশনাল NID কার্ড, ৬৪টি পোর্ট্রেট, USA স্মার্ট কার্ড ও টেস্ট কার্ড তৈরি করে।',
    whatItDoes: 'QA টেস্টিংয়ের জন্য দেশভিত্তিক কাল্পনিক নাম, NID প্রিভিউ, টেস্ট মাস্টারকার্ড ও ইউজারনেম তৈরি করে।',
  },
  'totp-2fa-analyzer': {
    name: '2FA সিক্রেট কী অ্যানালাইজার',
    shortDesc: 'লোকাল Base32 ও otpauth:// কী পরীক্ষক, QR জেনারেটর ও লাইভ OTP কোড।',
    whatItDoes: 'সম্পূর্ণ ব্রাউজার মেমোরিতে TOTP/HOTP সিক্রেট যাচাই করে ও লাইভ কোড দেখায়।',
  },
  'review-finder': {
    name: 'রিভিউ ফাইন্ডার',
    shortDesc: 'Yelp ও BBB থেকে পাবলিক 1★ এবং 5★ ব্যবসার রিভিউ খুঁজুন ও আলাদা করে সাজান।',
    whatItDoes: 'কোনো বাধ্যতামূলক API কী ছাড়াই Yelp ও BBB-এর পাবলিক পেজ খুঁজে মূল ব্যবসা ও কাছাকাছি সমজাতীয় ব্যবসা আলাদা করে দেখায় ও CSV/JSON/XLSX এক্সপোর্ট দেয়।',
  },
  'gmaps-business-extractor': {
    name: 'গুগল ম্যাপস বিজনেস ডাটা এক্সট্র্যাক্টর',
    shortDesc: 'বিজনেসের নাম, ফোন, ওয়েবসাইট, ম্যাপস লিংক, ঠিকানা, ক্যাটাগরি ও সোশ্যাল প্রোফাইল এক্সেলে এক্সট্র্যাক্ট করুন।',
    whatItDoes: 'Google Places API (New) ও Free (No API Key) উভয় মোডে ভেরিফায়েড বিজনেস লিড, সোশ্যাল মিডিয়া প্রোফাইল এবং বিজনেস ইমেইল সংগ্রহ করে ক্লিকেবল Excel (.xlsx), CSV ও এক্সটেনশন ZIP দেয়।',
  },
};

export function localizeCategory(category: string, lang: EffectiveLanguage): string {
  if (lang !== 'bn') return category;
  return CATEGORY_BN[category] || category;
}

export function localizeTool(tool: ToolDefinition, lang: EffectiveLanguage): ToolDefinition {
  if (lang !== 'bn') return tool;
  const bn = TOOL_BN[tool.id];
  if (!bn) return tool;
  return {
    ...tool,
    name: bn.name || tool.name,
    shortDesc: bn.shortDesc || tool.shortDesc,
    whatItDoes: bn.whatItDoes || tool.whatItDoes,
  };
}

export const WEB_COPY = {
  en: {
    brandSub: '29 Tools & Research Hub',
    home: 'Home',
    allTools: 'All Tools',
    workspace: 'Data Workspace',
    userManual: 'User Manual',
    settings: 'Settings',
    businessResearch: 'Business Research',
    additionalTools: 'Additional Tools',
    downloadZip: 'Download Extension ZIP',
    inspectZip: 'Extension ZIP',
    searchPlaceholder: 'Search tools, features and settings...',
    close: 'Close',
    totalTools: 'Total Tools',
    activeTools: 'Active Tools',
    recordsProcessed: 'Records Processed',
    toolsUsed: 'Tools Used',
    successRate: 'Success Rate',
    quickAccess: 'Quick Access',
    topTools: 'Top Tools',
    moreTools: 'More Tools',
    viewAll: 'View All →',
    favoriteTools: 'Favorite Tools',
    recentlyUsedTools: 'Recently Used Tools',
    recentActivity: 'Recent Activity',
    analyticsTitle: '7-Day Research Activity Analytics',
    storageTitle: 'Workspace & Storage Overview',
    backToAllTools: 'Back to All Tools',
    exploreAllTools: 'Explore All Tools →',
    welcomePrefix: 'Welcome to Your',
    welcomeHighlight: 'Advance Toolkit',
    allToolsSubtitle: 'Explore all enabled research, extraction, enrichment, and automation tools.',
    languageLabel: 'Interface Language',
    systemLang: 'System Language (Auto)',
    englishLang: 'English',
    bengaliLang: 'বাংলা (Bengali)',
  },
  bn: {
    brandSub: '২৯টি টুল ও রিসার্চ হাব',
    home: 'হোম',
    allTools: 'সব টুল',
    workspace: 'ডেটা ওয়ার্কস্পেস',
    userManual: 'ব্যবহার নির্দেশিকা',
    settings: 'সেটিংস',
    businessResearch: 'বিজনেস রিসার্চ',
    additionalTools: 'অতিরিক্ত টুল',
    downloadZip: 'এক্সটেনশন ZIP ডাউনলোড',
    inspectZip: 'এক্সটেনশন ZIP',
    searchPlaceholder: 'টুলস, ফিচার ও সেটিংস খুঁজুন...',
    close: 'বন্ধ করুন',
    totalTools: 'মোট টুলস',
    activeTools: 'সক্রিয় টুলস',
    recordsProcessed: 'প্রসেসকৃত রেকর্ড',
    toolsUsed: 'ব্যবহৃত টুলস',
    successRate: 'সাফল্যের হার',
    quickAccess: 'দ্রুত অ্যাক্সেস',
    topTools: 'শীর্ষ টুলস',
    moreTools: 'আরও টুল',
    viewAll: 'সব দেখুন →',
    favoriteTools: 'প্রিয় টুলস',
    recentlyUsedTools: 'সাম্প্রতিক ব্যবহৃত টুলস',
    recentActivity: 'সাম্প্রতিক কার্যক্রম',
    analyticsTitle: '৭ দিনের রিসার্চ কার্যক্রমের পরিসংখ্যান',
    storageTitle: 'ওয়ার্কস্পেস ও স্টোরেজ সারাংশ',
    backToAllTools: 'সব টুলে ফিরে যান',
    exploreAllTools: 'সব টুল দেখুন →',
    welcomePrefix: 'স্বাগতম আপনার',
    welcomeHighlight: 'অ্যাডভান্স টুলকিটে',
    allToolsSubtitle: 'সব সক্রিয় রিসার্চ, এক্সট্র্যাকশন ও অটোমেশন টুল ব্যবহার করুন।',
    languageLabel: 'ইন্টারফেস ভাষা (Language)',
    systemLang: 'সিস্টেম ভাষা (অটো)',
    englishLang: 'English (ইংরেজি)',
    bengaliLang: 'বাংলা (Bengali)',
  },
} as const;

export const PHRASE_BN: Record<string, string> = {
  // Shell, Nav & Topbar
  'Advance Toolkit': 'অ্যাডভান্স টুলকিট',
  'Research Suite': 'রিসার্চ স্যুট',
  '29 Tools & Research Hub': '২৯টি টুল ও রিসার্চ হাব',
  'Workspace': 'ওয়ার্কস্পেস',
  'Home': 'হোম',
  'Home Dashboard': 'হোম ড্যাশবোর্ড',
  'Tool Launcher': 'টুল লঞ্চার',
  'All Tools': 'সব টুল',
  'Data Workspace': 'ডেটা ওয়ার্কস্পেস',
  'Business Research': 'বিজনেস রিসার্চ',
  'Additional Tools': 'অতিরিক্ত টুল',
  'Resources': 'রিসোর্স',
  'User Manual': 'ব্যবহার নির্দেশিকা',
  'About & User Manual': 'ব্যবহার নির্দেশিকা ও পরিচিতি',
  'Extension Package': 'এক্সটেনশন প্যাকেজ',
  'Settings & Tools': 'সেটিংস ও টুলস',
  'Settings & Tool Management': 'সেটিংস ও টুল ম্যানেজমেন্ট',
  'Settings & Theme Studio': 'সেটিংস ও থিম স্টুডিও',
  'Settings': 'সেটিংস',
  'Open Settings': 'সেটিংস খুলুন',
  'Download ZIP': 'ZIP ডাউনলোড',
  'Extension ZIP': 'এক্সটেনশন ZIP',
  'Close': 'বন্ধ করুন',
  'Cancel': 'বাতিল',
  'Dismiss': 'বন্ধ',
  'Clear': 'পরিষ্কার',
  'Back to All Tools': 'সব টুলে ফিরে যান',
  'সব টুলে ফিরে যান': 'সব টুলে ফিরে যান',
  'Matching Tools': 'মিলে যাওয়া টুলস',
  'Quick Tools': 'দ্রুত টুলস',
  'Features & Settings': 'ফিচার ও সেটিংস',
  'LinkedIn Profile': 'লিঙ্কডইন প্রোফাইল',
  'By Bikash Ahammed': 'বিকাশ আহমেদ',
  'Search tools, features and settings...': 'টুলস, ফিচার ও সেটিংস খুঁজুন...',
  'Search tools...': 'টুল খুঁজুন...',

  // Home Overview, Hero, KPIs & Analytics
  'Welcome to Your': 'স্বাগতম আপনার',
  'Explore All Tools →': 'সব টুল দেখুন →',
  'Explore All Tools': 'সব টুল দেখুন',
  'Total Tools': 'মোট টুলস',
  'Active Tools': 'সক্রিয় টুলস',
  'Records Processed': 'প্রসেসকৃত রেকর্ড',
  'Tools Used': 'ব্যবহৃত টুলস',
  'Success Rate': 'সাফল্যের হার',
  'Quick Access': 'দ্রুত অ্যাক্সেস',
  'Top Tools': 'শীর্ষ টুলস',
  'More Tools': 'আরও টুল',
  'View All': 'সব দেখুন',
  'View Workspace': 'ওয়ার্কস্পেস দেখুন',
  'Manage': 'পরিচালনা',
  'B2B Research': 'B2B রিসার্চ',
  'Website Tools': 'ওয়েবসাইট টুলস',
  'URL Tools': 'URL টুলস',
  'Data Tools': 'ডেটা টুলস',
  'Favorite Tools': 'প্রিয় টুলস',
  'Pin your most-used research tools for instant one-click access.': 'এক ক্লিকে দ্রুত ব্যবহারের জন্য প্রিয় টুলগুলো এখানে পিন করুন।',
  'No favorite tools pinned yet': 'এখনো কোনো প্রিয় টুল পিন করা হয়নি',
  'Click the star icon on any tool card below or inside All Tools to pin it right here.': 'যেকোনো টুল কার্ডের স্টার আইকনে ক্লিক করে এখানে পিন করুন।',
  'Browse Tools to Star Favorites': 'টুল খুঁজে ফেভারিটে যোগ করুন',
  'Recently Used Tools': 'সাম্প্রতিক ব্যবহৃত টুলস',
  'Quick access to your 5 most recent research tools.': 'সর্বশেষ ব্যবহৃত ৫টি টুলে দ্রুত প্রবেশ করুন।',
  'Open': 'খুলুন',
  'Recent Activity': 'সাম্প্রতিক কার্যক্রম',
  'No tool activity yet': 'এখনো কোনো টুল ব্যবহারের রেকর্ড নেই',
  'Launch any tool to populate your live timeline here.': 'লাইভ টাইমলাইন দেখতে যেকোনো একটি টুল চালু করুন।',
  'Stay Updated': 'আপডেট থাকুন',
  'Your latest actions are shown here.': 'আপনার সাম্প্রতিক কাজগুলো এখানে দেখানো হচ্ছে।',
  '7-Day Research Activity Analytics': '৭ দিনের রিসার্চ কার্যক্রমের পরিসংখ্যান',
  'No research activity recorded in the last 7 days': 'গত ৭ দিনে কোনো রিসার্চ কার্যক্রম রেকর্ড হয়নি',
  'Launch any tool or save records into Data Workspace to plot your live 7-day trendline.': '৭ দিনের গ্রাফ দেখতে টুল ব্যবহার করুন বা ওয়ার্কস্পেসে রেকর্ড সংরক্ষণ করুন।',
  'Workspace & Storage Overview': 'ওয়ার্কস্পেস ও স্টোরেজ সারাংশ',
  'Auto-Save Enabled': 'অটো-সেভ চালু আছে',
  'Manual Save Mode': 'ম্যানুয়াল সেভ মোড',
  'Recent Backups & Exports': 'সাম্প্রতিক ব্যাকআপ ও এক্সপোর্ট',
  'Export CSV/JSON': 'CSV/JSON এক্সপোর্ট',
  'No backups exported yet.': 'এখনো কোনো ব্যাকআপ এক্সপোর্ট হয়নি।',
  'Just now': 'এইমাত্র',
  'Success': 'সফল',
  'Failed': 'ব্যর্থ',
  'Blocked': 'ব্লকড',

  // Launcher & Categories
  'All': 'সবগুলো',
  'Link Research': 'লিঙ্ক রিসার্চ',
  'Website Research': 'ওয়েবসাইট রিসার্চ',
  'Data Management': 'ডেটা ম্যানেজমেন্ট',
  'Security & Auth': 'নিরাপত্তা ও অথেনটিকেশন',
  'No Enabled Tools Match Your Filter': 'আপনার ফিল্টার অনুযায়ী কোনো সক্রিয় টুল মেলেনি',
  'Adjust your search or enable tools individually inside Settings.': 'সার্চ পরিবর্তন করুন অথবা সেটিংস থেকে টুল চালু করুন।',

  // Common Inside Tools & Workspace
  'Basic Mode': 'বেসিক মোড',
  'AI Mode': 'AI মোড',
  'Data Clear': 'ডেটা পরিষ্কার',
  'Copy Result': 'ফলাফল কপি',
  'Copy for Excel': 'এক্সেলের জন্য কপি',
  'Copy Filtered URLs': 'ফিল্টারকৃত URL কপি',
  'Save Results to Workspace': 'ওয়ার্কস্পেসে সেভ করুন',
  'Save to Workspace': 'ওয়ার্কস্পেসে সেভ',
  'Clear Filter': 'ফিল্টার পরিষ্কার',
  'Reset Filter': 'ফিল্টার রিসেট',
  'Load Sample': 'নমুনা লোড করুন',
  'Input Data': 'ইনপুট ডেটা',
  'Filter results...': 'ফলাফল ফিল্টার করুন...',
  'All Results': 'সব ফলাফল',
  'Found Websites': 'পাওয়া ওয়েবসাইট',
  'Verified Match': 'যাচাইকৃত মিল',
  'Failed / Not Found': 'ব্যর্থ / পাওয়া যায়নি',
  'Not Found': 'পাওয়া যায়নি',
  'Copy All Tab': 'সব ট্যাব কপি',
  'Start Bulk Search': 'বাল্ক সার্চ শুরু করুন',
  'Stop': 'থামান',
  'Pause': 'বিরতি',
  'Resume': 'পুনরায় শুরু',
  'Export CSV': 'CSV এক্সপোর্ট',
  'Export TXT': 'TXT এক্সপোর্ট',
  'Export Excel (.xlsx)': 'এক্সেল (.xlsx) এক্সপোর্ট',
  'Export JSON': 'JSON এক্সপোর্ট',
  'Edit Workspace Record': 'ওয়ার্কস্পেস রেকর্ড সম্পাদনা',
  'Title / Name': 'শিরোনাম / নাম',
  'Actions': 'কার্যক্রম',
  'Status': 'অবস্থা',
  'Category': 'ক্যাটাগরি',
  'Delete Selected': 'নির্বাচিত মুছুন',
  'Delete': 'মুছুন',

  // Settings
  'Settings Menu': 'সেটিংস মেনু',
  'Back to Settings Menu': 'সেটিংস মেনুতে ফিরুন',
  'General Settings': 'জেনারেল সেটিংস',
  'Tool Management': 'টুল ম্যানেজমেন্ট',
  'Tool Management Center': 'টুল ম্যানেজমেন্ট সেন্টার',
  'Individual Tool Config': 'টুল কনফিগারেশন',
  'Appearance & Themes': 'অ্যাপিয়ারেন্স ও থিম',
  'Automation & Workflow': 'অটোমেশন ও ওয়ার্কফ্লো',
  'Export & Formatting': 'এক্সপোর্ট ও ফরম্যাটিং',
  'Privacy & Security': 'প্রাইভেসি ও নিরাপত্তা',
  'Performance Settings': 'পারফরম্যান্স সেটিংস',
  'Activity Logs': 'অ্যাক্টিভিটি লগস',
  'Developer Options & About': 'ডেভেলপার ও বিস্তারিত',
  'Core Extension Controls & Localization': 'মাস্টার কন্ট্রোল ও ভাষা নির্ধারণ',
  'Default Landing Page': 'ডিফল্ট হোমপেজ',
  'Startup Behavior & Default Export Format': 'স্টার্টআপ আচরণ ও ডিফল্ট এক্সপোর্ট ফরম্যাট',
  'Interface Language': 'ইন্টারফেস ভাষা (Language)',
  'System Language': 'সিস্টেম ভাষা (অটো)',
  'Save Theme Settings': 'থিম সেটিংস সেভ করুন',
  'Save Activity Theme': 'অ্যাক্টিভিটি থিম সেভ করুন',
  'Save Custom Banner': 'কাস্টম ব্যানার সেভ করুন',
  'Reset Banner': 'ব্যানার রিসেট করুন',
  'Enable All Tools': 'সব টুল চালু করুন',
  'Disable All Tools': 'সব টুল বন্ধ করুন',
  'Reset All Settings': 'সব সেটিংস রিসেট করুন',
  'Settings & Preferences': 'সেটিংস ও পছন্দসমূহ',
  'Creator Profile (LinkedIn) ↗': 'নির্মাতার প্রোফাইল (LinkedIn) ↗',
  'All Enabled': 'সব সক্রিয় টুল',
  'All Categories': 'সব ক্যাটাগরি',
  'Enabled': 'সক্রিয়',
  'Disabled': 'নিষ্ক্রিয়',
  'Return to Home': 'হোমে ফিরে যান',
  'Back to Home': 'হোমে ফিরে যান',
  'Search 28 tools, settings, IDs, features...': 'সব টুল, সেটিংস, আইডি ও ফিচার খুঁজুন...',
};

export const HERO_BANNER_BN: Array<{ tag: string; description: string }> = [
  {
    tag: 'নিওন ব্লু কমান্ড হাব',
    description:
      'একটি উজ্জ্বল ওয়ার্কস্পেসেই বিজনেস লিড খুঁজুন, ডোমেইন বের করুন, রিডাইরেক্ট যাচাই করুন এবং ডেটা পরিচালনা করুন।',
  },
  {
    tag: 'পার্পল গ্যালাক্সি ও AI এনরিচমেন্ট',
    description:
      'দ্রুত বেসিক মোড এবং Google Gemini AI মোডের মধ্যে সহজেই পরিবর্তন করে ডোমেইন, ফোন, সোশ্যাল ও যোগাযোগ তথ্য বের করুন।',
  },
  {
    tag: 'এমেরাল্ড টার্গেট ও LinkedIn Android',
    description:
      'বাল্ক LinkedIn প্রোফাইল URL যাচাই করুন, প্রোফাইল প্রিভিউ দেখুন, নষ্ট লিঙ্ক আলাদা করুন এবং এক কলামে Excel-এ কপি করুন।',
  },
  {
    tag: 'গোল্ডেন অ্যাম্বার বাল্ক পাইপলাইন',
    description:
      'দ্রুত বাল্ক Google সার্চ চালান, ট্র্যাকিং প্যারামিটার পরিষ্কার করুন, ডুপ্লিকেট বাদ দিন এবং XLSX বা CSV রিপোর্ট এক্সপোর্ট করুন।',
  },
  {
    tag: 'ওশান ওয়েভ ও আইডেন্টিটি সিকিউরিটি',
    description:
      'রিজিয়ন অনুযায়ী ফিকশনাল টেস্ট আইডেন্টিটি তৈরি করুন, ইমেইল যাচাই করুন এবং অফলাইনে 2FA TOTP সিক্রেট পরীক্ষা করুন।',
  },
];

const ENGLISH_TOOL_NAMES: Record<string, string> = {
  'Link Extractor': TOOL_BN['link-extractor'].name,
  'URL Cleaner': TOOL_BN['url-cleaner'].name,
  'Duplicate URL Remover': TOOL_BN['duplicate-url-remover'].name,
  'Redirect URL Analyzer': TOOL_BN['redirect-url-analyzer'].name,
  'LinkedIn in Android': TOOL_BN['linkbridge-linkedin-launcher'].name,
  'Bulk Search': TOOL_BN['bulk-search'].name,
  'Website Data Extractor': TOOL_BN['website-data-extractor'].name,
  'Website Analyzer': TOOL_BN['website-analyzer'].name,
  'Domain Information Tool': TOOL_BN['domain-info'].name,
  'Technology Detector': TOOL_BN['technology-detector'].name,
  'Business Information Collector': TOOL_BN['business-info-collector'].name,
  'Website Finder': TOOL_BN['business-website-finder'].name,
  'Directory Profile URL Collector': TOOL_BN['business-contact-research'].name,
  'Social Profile Organizer': TOOL_BN['social-profile-organizer'].name,
  'Profile Name & Short URL Extractor': TOOL_BN['profile-name-short-url'].name,
  'Business info': TOOL_BN['business-info-extractor'].name,
  'LinkedIn Mail Hunter': TOOL_BN['linkedin-mail-hunter'].name,
  'Mail Hunter': TOOL_BN['mail-hunter'].name,
  'B2B Lead Enrichment': TOOL_BN['b2b-lead-enrichment'].name,
  'Advanced Email Finder': TOOL_BN['advanced-email-finder'].name,
  'CSV Importer': TOOL_BN['csv-importer'].name,
  'CSV Exporter': TOOL_BN['csv-exporter'].name,
  'Excel Data Cleaner': TOOL_BN['excel-data-cleaner'].name,
  'Data Formatter': TOOL_BN['data-formatter'].name,
  'Data Validator': TOOL_BN['data-validator'].name,
  'Bulk URL Checker': TOOL_BN['bulk-url-checker'].name,
  'Email Verification Tool': TOOL_BN['email-verification-tool'].name,
  'Advanced Excel Duplicate Remover': TOOL_BN['advanced-excel-duplicate-remover'].name,
  'Fake name Generator': TOOL_BN['advanced-identity-generator'].name,
  '2FA Secret Key Analyzer': TOOL_BN['totp-2fa-analyzer'].name,
};

const translatedTextMap = new WeakMap<Text, { orig: string; translated: string }>();

export function translatePhrase(str: string, lang: EffectiveLanguage): string {
  if (lang !== 'bn' || typeof str !== 'string') return str;
  const trimmed = str.trim();
  if (!trimmed) return str;
  // Skip URLs or emails
  if (/^https?:\/\//i.test(trimmed) || /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(trimmed)) {
    return str;
  }
  if (PHRASE_BN[trimmed]) {
    return str.replace(trimmed, PHRASE_BN[trimmed]);
  }
  if (ENGLISH_TOOL_NAMES[trimmed]) {
    return str.replace(trimmed, ENGLISH_TOOL_NAMES[trimmed]);
  }
  let m: RegExpMatchArray | null;
  if ((m = trimmed.match(/^Most Used:\s*(.+?)$/))) {
    const mapped = ENGLISH_TOOL_NAMES[m[1]] || m[1];
    return `সর্বাধিক ব্যবহৃত: ${mapped}`;
  }
  if ((m = trimmed.match(/^All (\d+) Tools$/))) {
    return `সব ${m[1]}টি টুল`;
  }
  if ((m = trimmed.match(/^View All (\d+) Tools$/))) {
    return `সব ${m[1]}টি টুল দেখুন`;
  }
  if ((m = trimmed.match(/^Data Workspace \((\d+)\)$/))) {
    return `ডেটা ওয়ার্কস্পেস (${m[1]})`;
  }
  if ((m = trimmed.match(/^Tools Used \((\d+) URLs\)$/))) {
    return `ব্যবহৃত টুলস (${m[1]}টি URL)`;
  }
  if ((m = trimmed.match(/^Success Rate \((\d+) runs\)$/))) {
    return `সাফল্যের হার (${m[1]} বার)`;
  }
  if ((m = trimmed.match(/^Explore (\d+) active research, verification & automation tools\.$/))) {
    return `${m[1]}টি সক্রিয় রিসার্চ, ভেরিফিকেশন ও অটোমেশন টুল ব্যবহার করুন।`;
  }
  if ((m = trimmed.match(/^Showing (\d+) of (\d+) tools$/))) {
    return `মোট ${m[2]}টির মধ্যে ${m[1]}টি টুল দেখানো হচ্ছে`;
  }
  if ((m = trimmed.match(/^(\d+) pinned$/))) {
    return `${m[1]}টি পিন করা`;
  }
  if ((m = trimmed.match(/^(\d+) task runs · (\d+) records saved this week$/))) {
    return `এই সপ্তাহে ${m[1]}টি রান · ${m[2]}টি রেকর্ড সেভ`;
  }
  if ((m = trimmed.match(/^(\d+) min ago$/))) return `${m[1]} মিনিট আগে`;
  if ((m = trimmed.match(/^(\d+) hr ago$/))) return `${m[1]} ঘণ্টা আগে`;
  if ((m = trimmed.match(/^(\d+)d ago$/))) return `${m[1]} দিন আগে`;
  if ((m = trimmed.match(/^All Results \((\d+)\)$/))) return `সব ফলাফল (${m[1]})`;
  if ((m = trimmed.match(/^Found Websites \((\d+)\)$/))) return `পাওয়া ওয়েবসাইট (${m[1]})`;
  if ((m = trimmed.match(/^Verified Match \((\d+)\)$/))) return `যাচাইকৃত (${m[1]})`;
  if ((m = trimmed.match(/^Failed \/ Not Found \((\d+)\)$/))) return `ব্যর্থ / পাওয়া যায়নি (${m[1]})`;
  if ((m = trimmed.match(/^All \((\d+)\)$/))) return `সবগুলো (${m[1]})`;
  if ((m = trimmed.match(/^Valid Only \((\d+)\)$/))) return `সঠিক (${m[1]})`;
  if ((m = trimmed.match(/^Flagged Only \((\d+)\)$/))) return `সমস্যাযুক্ত (${m[1]})`;
  if ((m = trimmed.match(/^(\d+)\/(\d+) Active$/))) return `${m[1]}/${m[2]} সক্রিয়`;
  if ((m = trimmed.match(/^(\d+) Logs$/))) return `${m[1]}টি লগ`;
  return str;
}

export function localizeWebDomTree(rootEl: HTMLElement | null, lang: EffectiveLanguage): void {
  if (!rootEl || typeof document === 'undefined') return;
  const eff = lang === 'bn' ? 'bn' : 'en';

  const walk = (node: Node) => {
    if (!node) return;
    if (node.nodeType === 3) {
      const textNode = node as Text;
      const parentTag = textNode.parentElement?.tagName;
      if (
        parentTag === 'SCRIPT' ||
        parentTag === 'STYLE' ||
        parentTag === 'TEXTAREA' ||
        parentTag === 'INPUT' ||
        parentTag === 'PRE' ||
        parentTag === 'CODE'
      ) {
        return;
      }
      if (textNode.parentElement?.closest('[data-no-i18n]')) return;
      const currentVal = textNode.textContent || '';
      const existing = translatedTextMap.get(textNode);
      let orig = currentVal;
      if (existing) {
        if (currentVal === existing.translated || currentVal === existing.orig) {
          orig = existing.orig;
        } else {
          // React re-rendered fresh content into this text node
          orig = currentVal;
        }
      }
      const next = eff === 'bn' ? translatePhrase(orig, 'bn') : orig;
      translatedTextMap.set(textNode, { orig, translated: next });
      if (currentVal !== next) {
        textNode.textContent = next;
      }
      return;
    }

    if (node.nodeType === 1) {
      const elNode = node as HTMLElement;
      if (elNode.dataset?.noI18n !== undefined) return;
      if (elNode instanceof HTMLInputElement || elNode instanceof HTMLTextAreaElement) {
        if (!elNode.dataset.origPlaceholder && elNode.placeholder) {
          elNode.dataset.origPlaceholder = elNode.placeholder;
        }
        if (elNode.dataset.origPlaceholder) {
          const nextPh =
            eff === 'bn'
              ? translatePhrase(elNode.dataset.origPlaceholder, 'bn')
              : elNode.dataset.origPlaceholder;
          if (elNode.placeholder !== nextPh) elNode.placeholder = nextPh;
        }
      }
      if (elNode.title) {
        if (!elNode.dataset.origTitle) elNode.dataset.origTitle = elNode.title;
        const nextTitle =
          eff === 'bn' ? translatePhrase(elNode.dataset.origTitle, 'bn') : elNode.dataset.origTitle;
        if (elNode.title !== nextTitle) elNode.title = nextTitle;
      }
      const children = Array.from(node.childNodes);
      for (const ch of children) {
        walk(ch);
      }
    }
  };

  walk(rootEl);
}

