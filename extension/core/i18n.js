/**
 * Advance Toolkit — Complete Bilingual Localization Engine (System / English / বাংলা)
 * 100% local & offline (zero network usage).
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

export function resolveLanguagePreference(langPref) {
  if (langPref === 'bn') return 'bn';
  if (langPref === 'en') return 'en';
  let sysLang = '';
  try {
    if (typeof chrome !== 'undefined' && chrome.i18n && typeof chrome.i18n.getUILanguage === 'function') {
      sysLang = chrome.i18n.getUILanguage() || '';
    }
  } catch {
    // ignore
  }
  if (!sysLang && typeof navigator !== 'undefined') {
    sysLang =
      (Array.isArray(navigator.languages) && navigator.languages[0]) ||
      navigator.language ||
      '';
  }
  return String(sysLang).toLowerCase().startsWith('bn') ? 'bn' : 'en';
}

export const CATEGORY_BN = {
  All: 'সবগুলো',
  'All Enabled': 'সব সক্রিয় টুল',
  'Link Research': 'লিঙ্ক রিসার্চ',
  'Website Research': 'ওয়েবসাইট রিসার্চ',
  'Business Research': 'বিজনেস রিসার্চ',
  'Data Management': 'ডেটা ম্যানেজমেন্ট',
  'Security & Auth': 'নিরাপত্তা ও অথেনটিকেশন',
  General: 'সাধারণ',
};

export const TOOL_BN = {
  'link-extractor': {
    name: 'লিঙ্ক এক্সট্র্যাক্টর',
    shortDesc: 'নির্বাচিত ওয়েবপেজ বা HTML থেকে সব অ্যাক্সেসযোগ্য লিঙ্ক সংগ্রহ করে।',
    whatItDoes: 'ব্রাউজার ট্যাব বা পাবলিক HTML পেজ স্ক্যান করে অ্যাঙ্কর টেক্সট, গন্তব্য URL এবং ইন্টারনাল/এক্সটার্নাল লিঙ্ক ডোমেইন ফিল্টারসহ সংগ্রহ করে।',
  },
  'url-cleaner': {
    name: 'URL ক্লিনার',
    shortDesc: 'URL স্বাভাবিক করে এবং ট্র্যাকিং প্যারামিটার পরিষ্কার করে।',
    whatItDoes: 'utm_*, fbclid, gclid, ref এর মতো ট্র্যাকিং প্যারামিটার সরিয়ে মূল URL ও প্রয়োজনীয় প্যারামিটার সংরক্ষণ করে।',
  },
  'duplicate-url-remover': {
    name: 'ডুপ্লিকেট URL রিমুভার',
    shortDesc: 'URL তালিকা স্বাভাবিক করে ডুপ্লিকেট বাদ দেয় ও পরিসংখ্যান দেখায়।',
    whatItDoes: 'ট্রেইলিং স্ল্যাশ ও কোয়েরি অর্ডার মিলিয়ে ডুপ্লিকেট URL বাদ দিয়ে প্রতিটি ইউনিক লিঙ্ক আলাদা করে।',
  },
  'redirect-url-analyzer': {
    name: 'রিডাইরেক্ট URL অ্যানালাইজার',
    shortDesc: 'HTTP রিডাইরেক্ট ধাপ ও চূড়ান্ত গন্তব্য URL পরীক্ষা করে।',
    whatItDoes: 'প্রতিটি পাবলিক URL-এর স্ট্যাটাস কোড, প্রতিটি রিডাইরেক্ট হপ এবং চূড়ান্ত গন্তব্য লিঙ্ক রেকর্ড করে।',
  },
  'linkbridge-linkedin-launcher': {
    name: 'LinkedIn ইন Android',
    shortDesc: 'PC লিঙ্কডইন URL যাচাই করে অ্যান্ড্রয়েড অ্যাপ লিঙ্কে রূপান্তর ও Excel কলাম কপি করে।',
    whatItDoes: 'বাল্ক লিঙ্কডইন প্রোফাইল URL যাচাই করে সচল ও নষ্ট (Not Found) আলাদা করে, প্রোফাইল কার্ড দেখায় এবং এক কলামে Excel কপি সুবিধা দেয়।',
  },
  'bulk-search': {
    name: 'বাল্ক সার্চ',
    shortDesc: 'এক বা একাধিক URL ও সার্চ কোয়েরি ৫ সেকেন্ড পরপর খোলে এবং সব ট্যাব কপি করে।',
    whatItDoes: 'একটি বক্সে বাল্ক URL ও কীওয়ার্ড নিয়ে ৫ সেকেন্ড পরপর একই ট্যাবে বা নতুন ট্যাবে ওপেন করে এবং Copy All Tab দিয়ে সব ওপেন ট্যাব কপি করে।',
  },
  'website-data-extractor': {
    name: 'ওয়েবসাইট ডেটা এক্সট্র্যাক্টর',
    shortDesc: 'পেজ টাইটেল, মেটাডাটা, হেডিং, ইমেইল, ফোন ও সোশ্যাল লিঙ্ক সংগ্রহ করে।',
    whatItDoes: 'নির্বাচিত ফিল্ড অনুযায়ী ওয়েবপেজের টাইটেল, ক্যানোনিকাল URL, মেটা বিবরণ, ইমেইল, ফোন ও সোশ্যাল প্রোফাইল সংগ্রহ করে।',
  },
  'website-analyzer': {
    name: 'ওয়েবসাইট অ্যানালাইজার',
    shortDesc: 'ডোমেইন মেটাডাটা, SSL, SEO, পারফরম্যান্স ও লিঙ্ক হেলথ অডিট করে।',
    whatItDoes: 'টার্গেট ওয়েবসাইট এবং প্রতিযোগী সাইটের DNS, SSL, SEO ও নিরাপত্তা স্কোরসহ সম্পূর্ণ অডিট রিপোর্ট তৈরি করে।',
  },
  'domain-info': {
    name: 'ডোমেইন ইনফরমেশন টুল',
    shortDesc: 'পাবলিক DNS রেকর্ড (A, MX, NS, TXT) ও RDAP রেজিস্ট্রেশন তথ্য দেখায়।',
    whatItDoes: 'Google DNS-over-HTTPS এবং RDAP এন্ডপয়েন্টের মাধ্যমে ডোমেইনের প্রযুক্তিগত ও রেজিস্ট্রেশন তথ্য সংগ্রহ করে।',
  },
  'technology-detector': {
    name: 'টেকনোলজি ডিটেক্টর',
    shortDesc: 'ওয়েবসাইটের CMS, ফ্রেমওয়ার্ক এবং অ্যানালিটিক্স প্রযুক্তি শনাক্ত করে।',
    whatItDoes: 'WordPress, Shopify, React, Next.js ইত্যাদি পাবলিক টেকনোলজি সিগনেচার যাচাই করে তালিকা তৈরি করে।',
  },
  'business-info-collector': {
    name: 'বিজনেস ইনফরমেশন কালেক্টর',
    shortDesc: 'যেকোনো ওয়েবসাইট বা Google Maps URL থেকে ১৫+ কোম্পানির ও নেতৃত্বের তথ্য সংগ্রহ করে।',
    whatItDoes: 'কোম্পানির নাম, প্রতিষ্ঠাতা/CEO, ইমেইল, ফোন, ঠিকানা, সোশ্যাল মিডিয়া ও কর্মঘণ্টা স্বয়ংক্রিয়ভাবে সংগ্রহ করে।',
  },
  'business-website-finder': {
    name: 'ওয়েবসাইট ফাইন্ডার',
    shortDesc: 'ব্যবসার নাম ও ফোন থেকে অফিশিয়াল ওয়েবসাইট ডোমেইন খুঁজে ও যাচাই করে।',
    whatItDoes: 'ব্যবসার নাম, ফোন নম্বর বা সম্ভাব্য URL যাচাই করে ডোমেইন ম্যাচ কনফিডেন্স স্কোরসহ ফলাফল দেখায়।',
  },
  'business-contact-research': {
    name: 'ডিরেক্টরি প্রোফাইল URL কালেক্টর',
    shortDesc: 'ডিরেক্টরি ওয়েবসাইট থেকে যাচাইকৃত বিজনেস লিস্টিং ও প্রোফাইল URL সংগ্রহ করে।',
    whatItDoes: 'HTML, DOM কার্ড ও JSON-LD থেকে মূল বিজনেস প্রোফাইল লিঙ্ক আলাদা করে ডুপ্লিকেট বাদ দিয়ে আনলিমিটেড সংগ্রহ করে।',
  },
  'social-profile-organizer': {
    name: 'সোশ্যাল প্রোফাইল অর্গানাইজার',
    shortDesc: 'ওয়েবসাইট স্ক্যান করে সব সোশ্যাল মিডিয়া প্রোফাইল লিঙ্ক গুছিয়ে এক্সপোর্ট করে।',
    whatItDoes: 'হোমপেজ, About ও Contact পেজ স্ক্যান করে ১৩+ প্ল্যাটফর্মের সোশ্যাল লিঙ্ক ডুপ্লিকেটমুক্ত করে সাজায়।',
  },
  'profile-name-short-url': {
    name: 'প্রোফাইল নাম ও শর্ট URL এক্সট্রাক্টর',
    shortDesc: 'Facebook, LinkedIn, X, Instagram ও Website URL থেকে নাম ও শর্ট URL বের করে Excel শিটে দেখায়।',
    whatItDoes: 'বাল্ক আকারে দেওয়া প্রোফাইল, পেজ, গ্রুপ ও ওয়েবসাইট লিঙ্ক থেকে নাম, হ্যান্ডেল ও ক্লিন শর্ট URL বের করে এক ক্লিকে কপি ও Excel এক্সপোর্ট দেয়।',
  },
  'business-info-extractor': {
    name: 'বিজনেস ইনফো',
    shortDesc: 'ওয়েবসাইট ও Google Maps URL থেকে কোম্পানির বিবরণ, যোগাযোগ ও সোশ্যাল প্রোফাইল বের করে।',
    whatItDoes: 'ওয়েবসাইট ও ম্যাপস লিঙ্ক বিশ্লেষণ করে কোম্পানির ইমেইল, ফোন, ঠিকানা, লিঙ্কডইন ও সোশ্যাল লিঙ্ক সংগ্রহ করে।',
  },
  'linkedin-mail-hunter': {
    name: 'লিঙ্কডইন মেইল হান্টার',
    shortDesc: 'LinkedIn প্রোফাইল বা Facebook পেজ থেকে ইমেইল ও কোম্পানির তথ্য খুঁজে দেয়।',
    whatItDoes: 'প্রোফাইল ও কোম্পানি পেজ বিশ্লেষণ করে ওয়েবসাইট, বিজনেস ইমেইল, ফোন ও যোগাযোগের তথ্য সংগ্রহ করে।',
  },
  'mail-hunter': {
    name: 'মেইল হান্টার',
    shortDesc: 'সার্চ ইঞ্জিনের স্নিপেট থেকে নির্দিষ্ট নিশ ও শহরের পাবলিক ইমেইল সংগ্রহ করে।',
    whatItDoes: 'Google, Bing, Yahoo ও DuckDuckGo-তে কোটেড সার্চ চালিয়ে দৃশ্যমান ইমেইল সংগ্রহ ও Excel-রেডি এক্সপোর্ট দেয়।',
  },
  'b2b-lead-enrichment': {
    name: 'B2B লিড এনরিচমেন্ট',
    shortDesc: 'CSV, বাল্ক টেক্সট বা একক কোম্পানি ইনপুট থেকে B2B লিড ডেটা সমৃদ্ধ করে।',
    whatItDoes: 'কোম্পানির ইন্ডাস্ট্রি, সাইজ, ঠিকানা, CEO/সিদ্ধান্তগ্রহণকারী, ইমেইল ও লিঙ্কডইন সোর্স লিঙ্কসহ সমৃদ্ধ করে।',
  },
  'advanced-email-finder': {
    name: 'অ্যাডভান্সড ইমেইল ফাইন্ডার',
    shortDesc: 'বড় টেক্সট ও অনুমোদিত ওয়েবপেজ থেকে সব ধরনের ইমেইল বের করে শ্রেণিবদ্ধ করে।',
    whatItDoes: 'Gmail, Outlook, Yahoo এবং কর্পোরেট ইমেইল আলাদা করে ডুপ্লিকেট বাদ দিয়ে ১-প্রতি-লাইনে কপি ও এক্সপোর্ট দেয়।',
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
    whatItDoes: 'একসাথে অনেক ফোন নম্বর, URL, কোম্পানির নাম বা ঠিকানা নির্দিষ্ট স্ট্যান্ডার্ড অনুযায়ী ফরম্যাট করে।',
  },
  'data-validator': {
    name: 'ডেটা ভ্যালিডেটর',
    shortDesc: 'URL সিনট্যাক্স, প্রয়োজনীয় ফিল্ড ও যাচাইয়ের অবস্থা পরীক্ষা করে।',
    whatItDoes: 'বাল্ক URL বা ওয়ার্কস্পেস রেকর্ড পরীক্ষা করে ত্রুটিপূর্ণ লিঙ্ক ও অসম্পূর্ণ তথ্য আলাদা করে।',
  },
  'bulk-url-checker': {
    name: 'বাল্ক URL চেকার',
    shortDesc: 'একসাথে অনেক URL-এর HTTP স্ট্যাটাস ও সচলতা পরীক্ষা করে।',
    whatItDoes: 'নিয়ন্ত্রিত গতিতে URL তালিকা টেস্ট করে HTTP স্ট্যাটাস কোড এবং সচল/অচল লিঙ্ক আলাদা করে।',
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
    whatItDoes: 'QA ও UI টেস্টিংয়ের জন্য দেশভিত্তিক কাল্পনিক নাম, NID প্রিভিউ, টেস্ট মাস্টারকার্ড ও ইউজারনেম তৈরি করে।',
  },
  'totp-2fa-analyzer': {
    name: '2FA সিক্রেট কী অ্যানালাইজার',
    shortDesc: 'লোকাল Base32 ও otpauth:// কী পরীক্ষক, QR জেনারেটর ও লাইভ OTP কোড।',
    whatItDoes: 'ইন্টারনেট বা স্টোরেজ ছাড়াই সম্পূর্ণ ব্রাউজার মেমোরিতে TOTP/HOTP সিক্রেট যাচাই করে ও লাইভ কোড দেখায়।',
  },
  'review-finder': {
    name: 'রিভিউ ফাইন্ডার',
    shortDesc: 'Yelp ও BBB থেকে পাবলিক 1★ এবং 5★ ব্যবসার রিভিউ খুঁজুন ও আলাদা করে সাজান।',
    whatItDoes: 'কোনো বাধ্যতামূলক API কী ছাড়াই Yelp ও BBB-এর পাবলিক পেজ খুঁজে মূল ব্যবসা ও কাছাকাছি সমজাতীয় ব্যবসা আলাদা করে দেখায় ও CSV/JSON/XLSX এক্সপোর্ট দেয়।',
  },
  'gmaps-business-extractor': {
    name: 'গুগল ম্যাপস বিজনেস ডাটা এক্সট্র্যাক্টর',
    shortDesc: 'বিজনেসের নাম, ফোন, ওয়েবসাইট, ম্যাপস লিংক, ঠিকানা, ক্যাটাগরি ও সোশ্যাল প্রোফাইল এক্সেলে এক্সট্র্যাক্ট করুন।',
    whatItDoes: 'Google Places API (New) ও Free (No API Key) উভয় মোডে ভেরিফায়েড বিজনেস লিড, সোশ্যাল মিডিয়া প্রোফাইল এবং বিজনেস ইমেইল সংগ্রহ করে ক্লিকেবল Excel (.xlsx) ও CSV দেয়।',
  },
};

export function localizeCategory(category, lang = 'en') {
  if (lang !== 'bn') return category;
  return CATEGORY_BN[category] || category;
}

export function localizeTool(tool, lang = 'en') {
  if (!tool || lang !== 'bn') return tool;
  const bn = TOOL_BN[tool.id];
  if (!bn) return { ...tool, categoryLabel: localizeCategory(tool.category, lang) };
  return {
    ...tool,
    name: bn.name || tool.name,
    categoryLabel: localizeCategory(tool.category, lang),
    shortDesc: bn.shortDesc || tool.shortDesc,
    whatItDoes: bn.whatItDoes || tool.whatItDoes,
  };
}

export const HERO_BANNER_BN = [
  {
    tag: 'নিওন ব্লু কমান্ড হাব',
    description: 'একটি উজ্জ্বল ওয়ার্কস্পেসেই বিজনেস লিড খুঁজুন, ডোমেইন বের করুন, রিডাইরেক্ট যাচাই করুন এবং ডেটা পরিচালনা করুন।',
  },
  {
    tag: 'পার্পল গ্যালাক্সি ও AI এনরিচমেন্ট',
    description: 'দ্রুত বেসিক মোড এবং Google Gemini AI মোডের মধ্যে সহজেই পরিবর্তন করে ডোমেইন, ফোন, সোশ্যাল ও যোগাযোগ তথ্য বের করুন।',
  },
  {
    tag: 'এমেরাল্ড টার্গেট ও LinkedIn Android',
    description: 'বাল্ক LinkedIn প্রোফাইল URL যাচাই করুন, প্রোফাইল প্রিভিউ দেখুন, নষ্ট লিঙ্ক আলাদা করুন এবং এক কলামে Excel-এ কপি করুন।',
  },
  {
    tag: 'গোল্ডেন অ্যাম্বার বাল্ক পাইপলাইন',
    description: 'দ্রুত বাল্ক Google সার্চ চালান, ট্র্যাকিং প্যারামিটার পরিষ্কার করুন, ডুপ্লিকেট বাদ দিন এবং XLSX বা CSV রিপোর্ট এক্সপোর্ট করুন।',
  },
  {
    tag: 'ওশান ওয়েভ ও আইডেন্টিটি সিকিউরিটি',
    description: 'রিজিয়ন অনুযায়ী ফিকশনাল টেস্ট আইডেন্টিটি তৈরি করুন, ইমেইল যাচাই করুন এবং অফলাইনে 2FA TOTP সিক্রেট পরীক্ষা করুন।',
  },
];

// Exact UI phrase dictionary (English -> বাংলা) applied across Dashboard, Tools & Settings
export const PHRASE_BN = {
  // Navigation & Topbar
  'Advance Toolkit': 'অ্যাডভান্স টুলকিট',
  'Chrome Research Suite': 'ক্রোম রিসার্চ স্যুট',
  'Universal Settings': 'ইউনিভার্সাল সেটিংস',
  'Workspace': 'ওয়ার্কস্পেস',
  'Home': 'হোম',
  'Tool Launcher': 'টুল লঞ্চার',
  'All Tools': 'সব টুল',
  'Data Workspace': 'ডেটা ওয়ার্কস্পেস',
  'Business Research': 'বিজনেস রিসার্চ',
  'Additional Tools': 'অতিরিক্ত টুল',
  'Resources': 'রিসোর্স',
  'User Manual': 'ব্যবহার নির্দেশিকা',
  'Settings & Tools': 'সেটিংস ও টুলস',
  'Settings': 'সেটিংস',
  'Close': 'বন্ধ করুন',
  '← Close': '← বন্ধ করুন',
  'Close Menu': 'মেনু বন্ধ করুন',
  'Sync': 'সিঙ্ক',
  'By Bikash Ahammed': 'বিকাশ আহমেদ',
  '© 2026 Bikash Ahammed. All Rights Reserved.': '© ২০২৬ বিকাশ আহমেদ। সর্বস্বত্ব সংরক্ষিত।',
  'Bikash Ahammed — LinkedIn Profile': 'বিকাশ আহমেদ — লিঙ্কডইন প্রোফাইল',
  'Search tools, features and settings...': 'টুলস, ফিচার ও সেটিংস খুঁজুন...',
  'Search 28 tools, settings, IDs, features...': 'সব টুল, সেটিংস, আইডি ও ফিচার খুঁজুন...',
  'Settings & Preferences': 'সেটিংস ও পছন্দসমূহ',
  'Creator Profile (LinkedIn) ↗': 'নির্মাতার প্রোফাইল (LinkedIn) ↗',
  'Return to Home': 'হোমে ফিরে যান',
  'Back to Home': 'হোমে ফিরে যান',
  '← Back to Home': '← হোমে ফিরে যান',
  'Back to All Tools': 'সব টুলে ফিরে যান',
  '← Back to All Tools': '← সব টুলে ফিরে যান',

  // Home Overview
  'Welcome to Your Advance Toolkit': 'আপনার অ্যাডভান্স টুলকিটে স্বাগতম',
  'Explore All Tools →': 'সব টুল দেখুন →',
  'Total Tools': 'মোট টুলস',
  'Active Tools': 'সক্রিয় টুলস',
  'Records Processed': 'প্রসেসকৃত রেকর্ড',
  'Success Rate': 'সাফল্যের হার',
  'Quick Access': 'দ্রুত অ্যাক্সেস',
  'Top Tools': 'শীর্ষ টুলস',
  'More Tools': 'আরও টুল',
  'View All →': 'সব দেখুন →',
  'B2B Research': 'B2B রিসার্চ',
  'Website Tools': 'ওয়েবসাইট টুলস',
  'URL Tools': 'URL টুলস',
  'Data Tools': 'ডেটা টুলস',
  'Favorite Tools': 'প্রিয় টুলস',
  'Pin your most-used research tools for instant one-click access.': 'এক ক্লিকে দ্রুত ব্যবহারের জন্য প্রিয় টুলগুলো এখানে পিন করুন।',
  'No favorite tools pinned yet': 'এখনো কোনো প্রিয় টুল পিন করা হয়নি',
  'Click the star icon on any tool card below or inside All Tools to pin it right here.': 'যেকোনো টুল কার্ডের স্টার আইকনে ক্লিক করে এখানে পিন করুন।',
  'Browse Tools to Star Favorites →': 'টুল খুঁজে ফেভারিটে যোগ করুন →',
  'Recently Used Tools': 'সাম্প্রতিক ব্যবহৃত টুলস',
  'Quick access to your 5 most recent research tools.': 'সর্বশেষ ব্যবহৃত ৫টি টুলে দ্রুত প্রবেশ করুন।',
  'View All Tools →': 'সব টুল দেখুন →',
  'Recent Activity': 'সাম্প্রতিক কার্যক্রম',
  'No tool activity yet': 'এখনো কোনো টুল ব্যবহারের রেকর্ড নেই',
  'Launch any tool to populate your live timeline here.': 'লাইভ টাইমলাইন দেখতে যেকোনো একটি টুল চালু করুন।',
  'Stay Updated': 'আপডেট থাকুন',
  'Your latest actions are shown here.': 'আপনার সাম্প্রতিক কাজগুলো এখানে দেখানো হচ্ছে।',
  '7-Day Research Activity Analytics': '৭ দিনের রিসার্চ কার্যক্রমের পরিসংখ্যান',
  'View Workspace →': 'ওয়ার্কস্পেস দেখুন →',
  'No research activity recorded in the last 7 days': 'গত ৭ দিনে কোনো রিসার্চ কার্যক্রম রেকর্ড হয়নি',
  'Launch any tool or save records into Data Workspace to plot your live 7-day trendline.': '৭ দিনের গ্রাফ দেখতে টুল ব্যবহার করুন বা ওয়ার্কস্পেসে রেকর্ড সংরক্ষণ করুন।',
  'Workspace & Storage Overview': 'ওয়ার্কস্পেস ও স্টোরেজ সারাংশ',
  'Manage →': 'পরিচালনা →',
  '✓ Auto-Save Enabled': '✓ অটো-সেভ চালু আছে',
  '○ Manual Save Mode': '○ ম্যানুয়াল সেভ মোড',
  'Recent Backups & Exports': 'সাম্প্রতিক ব্যাকআপ ও এক্সপোর্ট',
  'Export CSV/JSON': 'CSV/JSON এক্সপোর্ট',
  'No backups exported yet.': 'এখনো কোনো ব্যাকআপ এক্সপোর্ট হয়নি।',
  'Just now': 'এইমাত্র',
  'Success': 'সফল',
  'Failed': 'ব্যর্থ',
  'Blocked': 'ব্লকড',

  // Launcher & Workspace
  'All Enabled': 'সব সক্রিয় টুল',
  'Link Research': 'লিঙ্ক রিসার্চ',
  'Website Research': 'ওয়েবসাইট রিসার্চ',
  'Data Management': 'ডেটা ম্যানেজমেন্ট',
  'Security & Auth': 'নিরাপত্তা ও অথেনটিকেশন',
  'All Categories': 'সব ক্যাটাগরি',
  'General': 'সাধারণ',
  'Filter records by title, URL, tag...': 'শিরোনাম, URL বা ট্যাগ দিয়ে খুঁজুন...',
  'Remove Duplicate URLs': 'ডুপ্লিকেট URL সরান',
  'Export CSV': 'CSV এক্সপোর্ট',
  'Export TXT': 'TXT এক্সপোর্ট',
  'Export Excel (.xlsx)': 'এক্সেল (.xlsx) এক্সপোর্ট',
  'Export JSON': 'JSON এক্সপোর্ট',
  'Backup JSON': 'JSON ব্যাকআপ',
  'Restore JSON': 'JSON রিস্টোর',
  'Delete Selected': 'নির্বাচিত মুছুন',
  'Delete': 'মুছুন',
  'Title / Name': 'শিরোনাম / নাম',
  'URL': 'URL',
  'Category': 'ক্যাটাগরি',
  'Status': 'অবস্থা',
  'Collected': 'সংগ্রহের সময়',
  'Actions': 'কার্যক্রম',
  'No records found. Use enabled tools or CSV Importer to collect research records.': 'কোনো রেকর্ড পাওয়া যায়নি। টুল বা CSV ইম্পোর্টার ব্যবহার করে ডেটা সংগ্রহ করুন।',
  'No enabled tools match your current filter. Adjust search or enable tools in Settings.': 'আপনার সার্চের সাথে কোনো সক্রিয় টুল মেলেনি।',
  'Open Tool': 'টুল খুলুন',

  // Common Inside-Tool Controls & Modes
  'Basic Mode': 'বেসিক মোড',
  'AI Mode': 'AI মোড',
  'Clear': 'পরিষ্কার করুন',
  'Data Clear': 'ডেটা পরিষ্কার',
  'Copy Result': 'ফলাফল কপি',
  'Copy for Excel': 'এক্সেলের জন্য কপি',
  'Copy Filtered URLs': 'ফিল্টারকৃত URL কপি',
  'Save Results to Workspace': 'ওয়ার্কস্পেসে সেভ করুন',
  'Save to Workspace': 'ওয়ার্কস্পেসে সেভ',
  'Clear Filter': 'ফিল্টার পরিষ্কার',
  'Reset Filter': 'ফিল্টার রিসেট',
  'Copied!': 'কপি হয়েছে!',
  'Copied Excel!': 'এক্সেল কপি হয়েছে!',
  'Enter input or choose a browser tab to run.': 'কাজ শুরু করতে ইনপুট দিন অথবা একটি ব্রাউজার ট্যাব নির্বাচন করুন।',
  'Select an open browser tab (or enter bulk public URLs below)...': 'একটি খোলা ব্রাউজার ট্যাব নির্বাচন করুন (অথবা নিচে বাল্ক URL দিন)...',
  'Cleared.': 'পরিষ্কার করা হয়েছে।',
  'No matching rows.': 'কোনো মিল পাওয়া যায়নি।',
  'Load Sample': 'নমুনা লোড করুন',
  'Analyze Website & Competitors': 'ওয়েবসাইট ও প্রতিযোগী অডিট করুন',
  'Extract Website Data': 'ওয়েবসাইট ডেটা সংগ্রহ করুন',
  'Collect Business Profile': 'বিজনেস প্রোফাইল সংগ্রহ করুন',
  'Input Data': 'ইনপুট ডেটা',
  'Filter results...': 'ফলাফল ফিল্টার করুন...',
  'All Results': 'সব ফলাফল',
  'Found Websites': 'পাওয়া ওয়েবসাইট',
  'Verified Match': 'যাচাইকৃত মিল',
  'Failed / Not Found': 'ব্যর্থ / পাওয়া যায়নি',
  'Bulk URL Validator': 'বাল্ক URL ভ্যালিডেটর',
  'Remove Blank Rows': 'খালি সারি সরান',
  'Trim Whitespace': 'অতিরিক্ত স্পেস ছাঁটুন',
  'Keep Original Case': 'মূল অক্ষর রাখুন',
  'Title Case Text': 'টাইটেল কেস',
  'Lowercase Text': 'ছোট হাতের অক্ষর',
  'Phone Numbers': 'ফোন নম্বর',
  'URLs': 'URL তালিকা',
  'Business Names': 'ব্যবসার নাম',
  'Street Addresses': 'রাস্তার ঠিকানা',
  'Action': 'অ্যাকশন',
  'Copy': 'কপি',
  'Not Found': 'পাওয়া যায়নি',
  'Generate Fictional Identity': 'নতুন ফিকশনাল আইডেন্টিটি তৈরি করুন',
  'Random Country': 'যেকোনো দেশ',
  'Random Gender': 'যেকোনো লিঙ্গ',
  'Male': 'পুরুষ',
  'Female': 'নারী',
  'Non-Binary / Neutral': 'নিরপেক্ষ',
  'Copy All Tab': 'সব ট্যাব কপি',
  'Start Bulk Search': 'বাল্ক সার্চ শুরু করুন',
  'Stop': 'থামান',
  'Pause': 'বিরতি',
  'Resume': 'পুনরায় শুরু',

  // Settings Navigation & Sections
  'Settings Menu': 'সেটিংস মেনু',
  'Settings Categories': 'সেটিংস ক্যাটাগরি',
  'General Settings': 'জেনারেল সেটিংস',
  'Tool Management': 'টুল ম্যানেজমেন্ট',
  'Tool Management Center': 'টুল ম্যানেজমেন্ট সেন্টার',
  'Individual Tool Config': 'টুল কনফিগারেশন',
  'Individual Tool Configuration': 'প্রতিটি টুল কনফিগারেশন',
  'Appearance & Themes': 'অ্যাপিয়ারেন্স ও থিম',
  'Automation & Workflow': 'অটোমেশন ও ওয়ার্কফ্লো',
  'Export & Formatting': 'এক্সপোর্ট ও ফরম্যাটিং',
  'Privacy & Security': 'প্রাইভেসি ও নিরাপত্তা',
  'Performance Settings': 'পারফরম্যান্স সেটিংস',
  'Activity Logs': 'অ্যাক্টিভিটি লগস',
  'Developer Options & About': 'ডেভেলপার ও বিস্তারিত',
  '← Back to Settings Menu': '← সেটিংস মেনুতে ফিরুন',
  'Back to Settings Menu': 'সেটিংস মেনুতে ফিরুন',
  'Select any category below to open it individually. Use Back to return to this menu.': 'যেকোনো সেটিংস অপশনে ক্লিক করলে আলাদাভাবে খুলবে এবং ব্যাক বাটনে মেনুতে ফিরে আসবেন।',
  'Control extension availability, startup homepage, language, notifications, and defaults.': 'এক্সটেনশন চালু/বন্ধ, স্টার্টআপ পেজ, ভাষা, নোটিফিকেশন এবং ডিফল্ট পছন্দ নিয়ন্ত্রণ করুন।',
  'Master Extension Switch (Advance Toolkit)': 'মাস্টার এক্সটেনশন সুইচ (অ্যাডভান্স টুলকিট)',
  'Default Homepage': 'ডিফল্ট হোমপেজ',
  'Startup Preference': 'স্টার্টআপ পছন্দ',
  'Interface Language': 'ইন্টারফেস ভাষা (Language)',
  'Switch entire toolkit UI between System Language, English, and বাংলা.': 'সিস্টেম ভাষা, ইংরেজি অথবা বাংলা — যেকোনো একটি নির্বাচন করুন।',
  'Theme Mode': 'থিম মোড',
  'Default Export Format': 'ডিফল্ট এক্সপোর্ট ফরম্যাট',
  'Auto Save Results': 'অটো সেভ ফলাফল',
  'Auto Backup Reminder / Snapshot': 'অটো ব্যাকআপ রিমাইন্ডার',
  'Global Notifications': 'গ্লোবাল নোটিফিকেশন',
  'Sound Effects': 'সাউন্ড ইফেক্ট',
  'Compact Workspace Density': 'কম্প্যাক্ট ডেনসিটি লেআউট',
  'Duplicate Detection': 'ডুপ্লিকেট শনাক্তকরণ',
  'Confirm Before Deleting': 'মুছে ফেলার আগে নিশ্চিতকরণ',
  'System Language': 'সিস্টেম ভাষা (অটো)',
  'English': 'English (ইংরেজি)',
  'বাংলা (Bengali)': 'বাংলা (Bengali)',
  'Light Mode': 'লাইট মোড',
  'Dark Mode': 'ডার্ক মোড',
  'System Default': 'সিস্টেম ডিফল্ট',
  'Confirm Action': 'কাজ নিশ্চিত করুন',
  'Cancel': 'বাতিল',
  'Confirm': 'নিশ্চিত করুন',
  'Save Theme Settings': 'থিম সেটিংস সেভ করুন',
  'Save Activity Theme': 'অ্যাক্টিভিটি থিম সেভ করুন',
  'Save Custom Banner': 'কাস্টম ব্যানার সেভ করুন',
  'Reset Banner': 'ব্যানার রিসেট করুন',
  'Enable All Tools': 'সব টুল চালু করুন',
  'Disable All Tools': 'সব টুল বন্ধ করুন',
  'Reset All Settings': 'সব সেটিংস রিসেট করুন',
  'Clear Activity Logs': 'অ্যাক্টিভিটি লগ মুছুন',
  'Clear All Workspace Data': 'ওয়ার্কস্পেসের সব ডেটা মুছুন',
};

const origTextMap = new WeakMap();

export function translatePhrase(str, lang) {
  if (lang !== 'bn' || typeof str !== 'string') return str;
  const trimmed = str.trim();
  if (!trimmed) return str;
  if (PHRASE_BN[trimmed]) {
    return str.replace(trimmed, PHRASE_BN[trimmed]);
  }
  // Dynamic pattern translations
  let m;
  if ((m = trimmed.match(/^Most Used:\s*(.+?)\s*→$/))) {
    const toolMatch = Object.values(TOOL_BN).find((t) => t.name === m[1]);
    return `সর্বাধিক ব্যবহৃত: ${toolMatch ? toolMatch.name : m[1]} →`;
  }
  if ((m = trimmed.match(/^Explore (\d+) active research, verification & automation tools\.$/))) {
    return `${m[1]}টি সক্রিয় রিসার্চ, ভেরিফিকেশন ও অটোমেশন টুল ব্যবহার করুন।`;
  }
  if ((m = trimmed.match(/^Tools Used \((\d+) URLs\)$/))) {
    return `ব্যবহৃত টুলস (${m[1]}টি URL)`;
  }
  if ((m = trimmed.match(/^Success Rate \((\d+) runs\)$/))) {
    return `সাফল্যের হার (${m[1]} বার)`;
  }
  if ((m = trimmed.match(/^(\d+) pinned$/))) {
    return `${m[1]}টি পিন করা`;
  }
  if ((m = trimmed.match(/^Advance Toolkit Hub · (.+)$/))) {
    return `অ্যাডভান্স টুলকিট হাব · ${m[1]}`;
  }
  if ((m = trimmed.match(/^(\d+) task runs · (\d+) records saved this week$/))) {
    return `এই সপ্তাহে ${m[1]}টি রান · ${m[2]}টি রেকর্ড সেভ`;
  }
  if ((m = trimmed.match(/^(\d+) IndexedDB records stored$/))) {
    return `${m[1]}টি রেকর্ড সংরক্ষিত আছে`;
  }
  if ((m = trimmed.match(/^Run (.+)$/)) && trimmed.length < 60) {
    return `চালান: ${m[1]}`;
  }
  if ((m = trimmed.match(/^All Results \((\d+)\)$/))) return `সব ফলাফল (${m[1]})`;
  if ((m = trimmed.match(/^Found Websites \((\d+)\)$/))) return `পাওয়া ওয়েবসাইট (${m[1]})`;
  if ((m = trimmed.match(/^Verified Match \((\d+)\)$/))) return `যাচাইকৃত (${m[1]})`;
  if ((m = trimmed.match(/^Failed \/ Not Found \((\d+)\)$/))) return `ব্যর্থ / পাওয়া যায়নি (${m[1]})`;
  if ((m = trimmed.match(/^All \((\d+)\)$/))) return `সবগুলো (${m[1]})`;
  if ((m = trimmed.match(/^Valid Only \((\d+)\)$/))) return `সঠিক (${m[1]})`;
  if ((m = trimmed.match(/^Flagged Only \((\d+)\)$/))) return `সমস্যাযুক্ত (${m[1]})`;
  if ((m = trimmed.match(/^Audit Workspace \((\d+)\)$/))) return `ওয়ার্কস্পেস অডিট (${m[1]})`;
  if ((m = trimmed.match(/^Copy Filtered URLs \((\d+)(?: Excel Rows)?\)$/))) return `ফিল্টারকৃত URL কপি (${m[1]})`;
  if ((m = trimmed.match(/^(\d+)\/(\d+) Active$/))) return `${m[1]}/${m[2]} সক্রিয়`;
  if ((m = trimmed.match(/^(\d+) Logs$/))) return `${m[1]}টি লগ`;
  return str;
}

/**
 * Lossless, reversible DOM translator for extension panels, tools, and settings.
 */
export function localizeDomTree(rootEl, lang) {
  if (!rootEl || typeof document === 'undefined') return;
  const eff = lang === 'bn' ? 'bn' : 'en';

  const walk = (node) => {
    if (!node) return;
    if (node.nodeType === 3) {
      const parentTag = node.parentNode?.tagName;
      if (parentTag === 'SCRIPT' || parentTag === 'STYLE' || parentTag === 'TEXTAREA' || parentTag === 'INPUT') {
        return;
      }
      if (!origTextMap.has(node)) {
        origTextMap.set(node, node.textContent || '');
      }
      const orig = origTextMap.get(node);
      const next = eff === 'bn' ? translatePhrase(orig, 'bn') : orig;
      if (node.textContent !== next) {
        node.textContent = next;
      }
      return;
    }

    if (node.nodeType === 1) {
      if (node.placeholder !== undefined && typeof node.getAttribute === 'function') {
        if (!node.dataset.origPlaceholder && node.placeholder) {
          node.dataset.origPlaceholder = node.placeholder;
        }
        if (node.dataset.origPlaceholder) {
          node.placeholder = eff === 'bn'
            ? translatePhrase(node.dataset.origPlaceholder, 'bn')
            : node.dataset.origPlaceholder;
        }
      }
      if (node.title) {
        if (!node.dataset.origTitle) node.dataset.origTitle = node.title;
        node.title = eff === 'bn'
          ? translatePhrase(node.dataset.origTitle, 'bn')
          : node.dataset.origTitle;
      }
      for (const ch of node.childNodes || []) {
        walk(ch);
      }
    }
  };

  walk(rootEl);
}
