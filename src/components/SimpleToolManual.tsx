import React, { useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, Search, Lightbulb } from 'lucide-react';
import { TOOL_DEFINITIONS } from '../lib/toolRegistry';
import { GlowingToolBadge } from './BrandLogo';

interface GuideItem {
  what: string;
  steps: string[];
  tip: string;
}

const SIMPLE_TOOL_GUIDES: Record<string, GuideItem> = {
  'link-extractor': {
    what: 'যেকোনো ওয়েবপেজ বা HTML কোড থেকে সব লিংক (Internal, External, Social) আলাদা করে বের করে।',
    steps: [
      'ওয়েবসাইটের URL দিন অথবা পেজের HTML পেস্ট করুন।',
      'Extract বাটনে ক্লিক করুন।',
      'Category অনুযায়ী কপি বা Excel/CSV-এ ডাউনলোড করুন।',
    ],
    tip: 'ডুপ্লিকেট লিংক বাদ দিতে চাইলে Filter অন রাখুন।',
  },
  'url-cleaner': {
    what: 'লিংকের ভেতরের অপ্রয়োজনীয় tracking কোড (যেমন utm_source, fbclid) মুছে পরিষ্কার URL বানায়।',
    steps: [
      'এক বা একাধিক URL নিচে পেস্ট করুন (প্রতি লাইনে একটি)।',
      'Clean URLs বাটনে ক্লিক করুন।',
      'পরিষ্কার লিংকগুলো Copy বা Export করুন।',
    ],
    tip: 'শেয়ার বা Excel-এ রাখার আগে লিংক পরিষ্কার করতে এটি সবচেয়ে ভালো।',
  },
  'duplicate-url-remover': {
    what: 'বড় লিস্ট থেকে একি ধরনের ডুপ্লিকেট লিংক স্বয়ংক্রিয়ভাবে খুঁজে মুছে ফেলে।',
    steps: [
      'সব লিংক পেস্ট করুন।',
      'Remove Duplicates বাটনে ক্লিক করুন।',
      'শুধু ইউনিক (Unique) লিংকগুলো কপি বা ডাউনলোড করুন।',
    ],
    tip: 'http/https এবং www আলাদা থাকলেও একি লিংক শনাক্ত করে।',
  },
  'redirect-url-analyzer': {
    what: 'একটি লিংক ক্লিক করলে কোন কোন ঠিকানায় redirect হয়ে শেষ কোথায় যাচ্ছে তা দেখায়।',
    steps: [
      'এক বা একাধিক লিংক দিন।',
      'Analyze Redirects বাটনে ক্লিক করুন।',
      'HTTP Status (301/302/200) ও Final URL টেবিলে দেখুন।',
    ],
    tip: 'ভাঙা বা শর্ট লিংকের আসল ঠিকানা বের করতে এটি কাজে লাগে।',
  },
  'linkbridge-linkedin-launcher': {
    what: 'পিসির LinkedIn লিংকগুলো একসাথে যাচাই করে Android/মোবাইলে খোলার উপযোগী ফরম্যাটে সাজায়।',
    steps: [
      'LinkedIn প্রোফাইল বা কোম্পানি লিংক পেস্ট করুন।',
      'Show Profile(s) ক্লিক করুন।',
      'প্রয়োজনমতো প্রোফাইল ওপেন বা এক কলামে Excel-এ কপি করুন।',
    ],
    tip: 'একসাথে অনেকগুলো LinkedIn লিংক চেক করতে সহজ।',
  },
  'bulk-search': {
    what: 'অনেকগুলো কীওয়ার্ড বা URL নির্দিষ্ট সময় পরপর স্বয়ংক্রিয়ভাবে সার্চ/ওপেন করে।',
    steps: [
      'প্রতি লাইনে একটি কীওয়ার্ড বা URL লিখুন।',
      'সময় (Delay) সিলেক্ট করে Start বাটনে ক্লিক করুন।',
      'ফলাফল Copy All Tab দিয়ে সাজিয়ে নিন।',
    ],
    tip: 'একই ট্যাব রিইউজ অপশন চালু রাখলে ব্রাউজার স্লো হবে না।',
  },
  'website-data-extractor': {
    what: 'যেকোনো ওয়েবসাইট থেকে শিরোনাম, ইমেইল, ফোন, সোশ্যাল লিংক ও মূল তথ্য সংগ্রহ করে।',
    steps: [
      'ওয়েবসাইটের URL পেস্ট করুন।',
      'Extract Data ক্লিক করুন।',
      'ফলাফল টেবিলে দেখুন এবং Excel/CSV-এ সেভ করুন।',
    ],
    tip: 'সঠিক ফলাফলের জন্য https:// সহ পুরো URL দিন।',
  },
  'website-analyzer': {
    what: 'ওয়েবসাইটের স্পিড, SEO, SSL সার্টিফিকেট, হোস্টিং, সিকিউরিটি ও ভাঙা লিংক পরীক্ষা করে।',
    steps: [
      'যেকোনো ওয়েবসাইট URL দিন।',
      'Analyze Website ক্লিক করুন।',
      'সম্পূর্ণ অডিট রিপোর্ট দেখুন অথবা PDF/CSV এক্সপোর্ট করুন।',
    ],
    tip: 'ক্লায়েন্ট সাইট অডিট করার জন্য দারুণ কার্যকর।',
  },
  'domain-info': {
    what: 'ডোমেইনের DNS রেকর্ড (A, MX, TXT, NS, CNAME) ও রেজিস্ট্রার তথ্য বের করে।',
    steps: [
      'এক বা একাধিক ডোমেইন নাম (যেমন example.com) লিখুন।',
      'Check Domain Info ক্লিক করুন।',
      'প্রতিটি ডোমেইনের DNS ও মালিকানা তথ্য এক্সপোর্ট করুন।',
    ],
    tip: 'বাল্ক ডোমেইন যাচাইয়ের জন্য প্রতি লাইনে একটি ডোমেইন দিন।',
  },
  'technology-detector': {
    what: 'একটি ওয়েবসাইট কোন প্রযুক্তি (WordPress, Shopify, React, CDN, Analytics) দিয়ে তৈরি তা খুঁজে বের করে।',
    steps: [
      'ওয়েবসাইট URL পেস্ট করুন।',
      'Detect Technology ক্লিক করুন।',
      'সকল শনাক্তকৃত টুল ও ফ্রেমওয়ার্কের তালিকা দেখুন।',
    ],
    tip: 'কম্পিটিটরের সাইট কী দিয়ে তৈরি তা বুঝতে সাহায্য করে।',
  },
  'business-info-collector': {
    what: 'কোম্পানি ওয়েবসাইট বা Google Maps লিংক থেকে মালিক/নির্বাহীর নাম, পদবি, ইমেইল, ফোন ও সোশ্যাল লিংক বের করে।',
    steps: [
      'কোম্পানির ওয়েবসাইট বা Google Maps URL দিন।',
      'Collect Info ক্লিক করুন।',
      'প্রতিটি ফিল্ড আলাদাভাবে কপি বা Excel-এ পাঠান।',
    ],
    tip: 'URL-এর পাশে বাড়তি টেক্সট থাকলেও টুলটি নিজেই পরিষ্কার করে নেয়।',
  },
  'business-website-finder': {
    what: 'কোম্পানির নাম ও ঠিকানা লিখে তার আসল অফিশিয়াল ওয়েবসাইট খুঁজে বের করে।',
    steps: [
      'ব্যবসার নাম (ও শহর/দেশ) লিখুন।',
      'Find Website ক্লিক করুন।',
      'সঠিক অফিশিয়াল লিংক কপি বা ওয়ার্কস্পেসে সেভ করুন।',
    ],
    tip: 'একাধিক ব্যবসার ক্ষেত্রে লাইন ধরে নাম লিখুন।',
  },
  'business-contact-research': {
    what: 'ডিরেক্টরি ওয়েবসাইট থেকে সরাসরি প্রতিটি ব্যবসার ব্যক্তিগত প্রোফাইল ও কনট্যাক্ট লিংক সংগ্রহ করে।',
    steps: [
      'ডিরেক্টরি সাইটের URL পেস্ট করুন।',
      'Hunt Links ক্লিক করুন।',
      'ডুপ্লিকেট বাদ দিয়ে Excel/CSV ফাইল ডাউনলোড করুন।',
    ],
    tip: 'একাধিক পেজের ডিরেক্টরি স্ক্যান করতে Pagination চালু রাখুন।',
  },
  'social-profile-organizer': {
    what: 'এলোমেলো সোশ্যাল প্রোফাইল লিংকগুলো প্ল্যাটফর্ম অনুযায়ী সাজায় এবং ওয়েবসাইট স্ক্যান করে প্রোফাইল খোঁজে।',
    steps: [
      'লিংকগুলো পেস্ট করুন অথবা CSV/JSON ইমপোর্ট করুন।',
      'Run Organizer ক্লিক করুন।',
      'আলাদা আলাদা প্ল্যাটফর্ম থেকে Copy বা Excel এক্সপোর্ট করুন।',
    ],
    tip: 'একই প্রোফাইল দুবার থাকলে অটো বাদ দিয়ে দেয়।',
  },
  'profile-name-short-url': {
    what: 'Facebook, LinkedIn, X/Twitter, Instagram ও Website URL থেকে নাম, হ্যান্ডেল এবং শর্ট URL বের করে Excel শিটে দেখায়।',
    steps: [
      'একটি বক্সে বাল্ক আকারে সব URL পেস্ট করুন অথবা Auto Pickup ব্যবহার করুন।',
      'Extract Names & Short URLs বাটনে ক্লিক করুন।',
      'Excel শিটে রেজাল্ট দেখুন, এক ক্লিকে Copy করুন অথবা XLSX/CSV এক্সপোর্ট করুন।',
    ],
    tip: 'Fetch Live Website / Page Names চালু রাখলে ওয়েবসাইটের আসল নাম অটো চলে আসবে।',
  },
  'business-info-extractor': {
    what: 'একটি ওয়েবসাইট বা Google Maps লিংক থেকে ১১টি যাচাইকৃত বিজনেস ও সোশ্যাল তথ্য বের করে।',
    steps: [
      'ওয়েবসাইট অথবা Google Maps URL পেস্ট করুন।',
      'Extract ক্লিক করুন।',
      'ফোন নাম্বার বা যেকোনো ফিল্ড এক ক্লিকে কপি করুন।',
    ],
    tip: 'ফোন কপি করার সময় সেটিংস থেকে "+" চিহ্ন বাদ দেওয়া যায়।',
  },
  'linkedin-mail-hunter': {
    what: 'LinkedIn বা Facebook লিংক থেকে ওয়েবসাইট, বিজনেস/পার্সোনাল ইমেইল, ফোন, পদবি ও লোকেশন বের করে।',
    steps: [
      'LinkedIn বা Facebook পেজ URL পেস্ট করুন।',
      'Hunt Mail ক্লিক করুন।',
      'ফলাফল Excel বা CSV আকারে ডাউনলোড করুন।',
    ],
    tip: 'B2B লিড কালেকশনের জন্য খুবই দ্রুত কাজ করে।',
  },
  'mail-hunter': {
    what: 'নিশ (Niche) ও শহর/দেশ লিখে @gmail.com, @yahoo.com ইত্যাদি ব্যক্তিগত ইমেইল খুঁজে বের করে।',
    steps: [
      'Niche, City/Country এবং প্রয়োজনীয় Email Provider সিলেক্ট করুন।',
      'Search Emails ক্লিক করুন।',
      'Copy All Emails বা 3-কলাম Excel ডাউনলোড করুন।',
    ],
    tip: 'ছোট নিশ ও নির্দিষ্ট শহরের নাম দিলে ফলাফল ভালো আসে।',
  },
  'b2b-lead-enrichment': {
    what: 'অসম্পূর্ণ CSV বা লিড লিস্টে অফিশিয়াল ওয়েবসাইট থেকে বাকি তথ্য (ফোন, ইমেইল, সোশ্যাল) পূরণ করে।',
    steps: [
      'লিডের CSV ফাইল আপলোড বা টেক্সট পেস্ট করুন।',
      'Enrich Leads ক্লিক করুন।',
      'সম্পূর্ণ তথ্যসহ Excel/CSV/JSON ডাউনলোড করুন।',
    ],
    tip: 'প্রতিটি তথ্যের Source URL সংরক্ষণ করে যাতে সহজে যাচাই করা যায়।',
  },
  'advanced-email-finder': {
    what: 'ব্যক্তির নাম ও কোম্পানির ডোমেইন থেকে সম্ভাব্য কাজের ইমেইল খুঁজে DNS/MX দিয়ে যাচাই করে।',
    steps: [
      'নাম এবং কোম্পানির ডোমেইন লিখুন।',
      'Find Email ক্লিক করুন।',
      'যাচাইকৃত ইমেইল কপি বা সেভ করুন।',
    ],
    tip: 'ভুল বা অকার্যকর ডোমেইন নিজেই চিহ্নিত করে দেয়।',
  },
  'review-finder': {
    what: 'Yelp ও Better Business Bureau (BBB) থেকে ব্যবসার ১★ এবং ৫★ পাবলিক রিভিউ খুঁজে আনে।',
    steps: [
      'ব্যবসার নাম বা সার্ভিসের নাম লিখুন (লোকেশন ঐচ্ছিক)।',
      '১★/৫★ এবং Yelp/BBB নির্বাচন করে Find Reviews ক্লিক করুন।',
      'পুরো রিভিউ পড়ে রিসার্চের জন্য ব্যবহার করুন।',
    ],
    tip: 'একই ক্যাটাগরির রিভিউ দেখতে সরাসরি সার্ভিসের নাম লিখে সার্চ করুন।',
  },
  'gmaps-business-extractor': {
    what: 'Google Maps URL বা বিজনেস সার্চ থেকে নাম, ফোন, ওয়েবসাইট, ঠিকানা ও ৪টি সোশ্যাল লিংক (FB, IG, LI, X) Excel Sheet-এ বের করে।',
    steps: [
      'Free Mode অথবা ai Mode বেছে নিয়ে লিংক বা সার্চ লিখুন (যেমন: Locksmith in New York)।',
      'Extract Business Data ক্লিক করুন — ডুপ্লিকেট অটো মুছে যাবে ও মিসিং ফোন/ওয়েবসাইট রিকভার হবে।',
      'সোশ্যাল আইকন ক্লিক করে 4 প্ল্যাটফর্ম স্ক্যান করুন এবং Excel/CSV/JSON এক্সপোর্ট করুন।',
    ],
    tip: 'সেটিংস থেকে থিম পরিবর্তন করলে রেজাল্ট শিটের রঙও সাথে সাথে বদলে যাবে।',
  },
  'csv-importer': {
    what: 'কম্পিউটারের CSV ফাইল আপলোড করে সহজেই ডেটা ওয়ার্কস্পেসে নিয়ে আসে।',
    steps: [
      'CSV ফাইল নির্বাচন বা ড্র্যাগ-ড্রপ করুন।',
      'কলাম প্রিভিউ দেখে নিন।',
      'Import to Workspace ক্লিক করুন।',
    ],
    tip: 'বড় ফাইলও দ্রুত প্রিভিউ ও ইমপোর্ট করা যায়।',
  },
  'csv-exporter': {
    what: 'সংরক্ষিত ওয়ার্কস্পেস ডেটা পরিষ্কার CSV ফরম্যাটে ডাউনলোড করে।',
    steps: [
      'দরকারি ক্যাটাগরি বা কলাম সিলেক্ট করুন।',
      'Export CSV বাটনে ক্লিক করুন।',
      'ফাইলটি সরাসরি Excel বা Google Sheets-এ খুলুন।',
    ],
    tip: 'সেটিংস থেকে ডিফল্ট এক্সপোর্ট ফরম্যাট বদলানো যায়।',
  },
  'excel-data-cleaner': {
    what: 'Excel/CSV ডেটার বাড়তি স্পেস, ফাঁকা সারি ও অগোছালো ফরম্যাট ঠিক করে।',
    steps: [
      'ডেটা পেস্ট করুন অথবা ফাইল আপলোড করুন।',
      'প্রয়োজনীয় Clean অপশন অন করে Clean Data ক্লিক করুন।',
      'পরিষ্কার ডেটা Excel-এ কপি বা ডাউনলোড করুন।',
    ],
    tip: 'বড় শিট পাঠানোর আগে এটি চালালে ডেটা একদম পরিপাটি হয়।',
  },
  'data-formatter': {
    what: 'টেক্সট, কেস (UPPER/lower/Title), লাইন ব্রেক ও কলাম এক ক্লিকে সাজায়।',
    steps: [
      'যেকোনো টেক্সট বা লিস্ট পেস্ট করুন।',
      'দরকারি ফরম্যাট বাটন ক্লিক করুন।',
      'ফলাফল Copy করুন।',
    ],
    tip: 'নাম, ইমেইল বা ফোন লিস্ট সাজাতে সময় বাঁচায়।',
  },
  'data-validator': {
    what: 'বাল্ক URL লিস্ট ও সেভ করা রেকর্ডের ফরম্যাট, ডুপ্লিকেট ও ত্রুটি যাচাই করে।',
    steps: [
      'URL লিস্ট পেস্ট করুন বা ওয়ার্কস্পেস স্ক্যান সিলেক্ট করুন।',
      'Validate ক্লিক করুন।',
      'ভুল ও সঠিক ডেটা আলাদাভাবে দেখুন ও এক্সপোর্ট করুন।',
    ],
    tip: 'ক্লায়েন্টকে ফাইল দেওয়ার আগে ফাইনাল চেকের জন্য ব্যবহার করুন।',
  },
  'bulk-url-checker': {
    what: 'একসাথে অনেকগুলো লিংক সচল (200 OK) না কি নষ্ট (404/Error) তা চেক করে।',
    steps: [
      'প্রতি লাইনে একটি URL পেস্ট করুন।',
      'Check URLs ক্লিক করুন।',
      'Status Code দেখে শুধু সচল লিংক এক্সপোর্ট করুন।',
    ],
    tip: 'ভাঙা ওয়েবসাইট বাদ দিয়ে লিড লিস্ট ক্লিন করতে সাহায্য করে।',
  },
  'email-verification-tool': {
    what: 'ইমেইল লিস্টের Syntax, DNS/MX, Disposable/Role ডোমেইন ও প্রোভাইডার যাচাই করে।',
    steps: [
      'ইমেইল লিস্ট পেস্ট করুন বা CSV আপলোড করুন।',
      'Verify Emails ক্লিক করুন।',
      'Valid ইমেইলগুলো আলাদা করে ডাউনলোড করুন।',
    ],
    tip: 'ক্যাম্পেইনে বাউন্স রেট কমাতে আগে ইমেইল যাচাই করে নিন।',
  },
  'advanced-excel-duplicate-remover': {
    what: 'বড় Excel/CSV ফাইল থেকে যেকোনো কলাম ধরে ডুপ্লিকেট সারি মুছে ফেলে।',
    steps: [
      'Excel/CSV ফাইল আপলোড বা টেবিল পেস্ট করুন।',
      'যে কলাম ধরে ডুপ্লিকেট বাদ দেবেন তা সিলেক্ট করুন।',
      'Remove Duplicates দিয়ে নতুন ফাইল ডাউনলোড করুন।',
    ],
    tip: 'মূল ফাইল নিরাপদ থাকে এবং নতুন ক্লিন ফাইল ডাউনলোড হয়।',
  },
  'advanced-identity-generator': {
    what: 'টেস্টিংয়ের জন্য কাল্পনিক নাম, প্রোফাইল কার্ড, স্যান্ডবক্স নাম্বার ও ইউজারনেম তৈরি করে।',
    steps: [
      'Generate বাটনে ক্লিক করুন।',
      'যেকোনো ফিল্ডের ওপর ক্লিক করলেই কপি হয়ে যাবে।',
    ],
    tip: 'এগুলো সম্পূর্ণ কাল্পনিক ও সফটওয়্যার টেস্টিংয়ের জন্য।',
  },
  'totp-2fa-analyzer': {
    what: 'Base32 বা otpauth:// 2FA কী থেকে লাইভ OTP কোড ও QR তৈরি করে (সম্পূর্ণ লোকাল মেমোরিতে)।',
    steps: [
      'আপনার 2FA Secret Key বা otpauth:// লিংক পেস্ট করুন।',
      'লাইভ ৬ বা ৮ ডিজিটের OTP কোড ও টাইমার দেখুন।',
      'দরকার হলে QR ডাউনলোড করুন।',
    ],
    tip: 'কোনো Secret Key সার্ভারে সেভ হয় না — সম্পূর্ণ নিরাপদ।',
  },
};

const SIMPLE_TOOL_GUIDES_EN: Record<string, GuideItem> = {
  'link-extractor': {
    what: 'Extracts and separates all links (Internal, External, Social) from any webpage or HTML source.',
    steps: [
      'Enter a website URL or paste page HTML.',
      'Click Extract.',
      'Copy by category or export to Excel/CSV.',
    ],
    tip: 'Keep the filter enabled to skip duplicate links automatically.',
  },
  'url-cleaner': {
    what: 'Strips tracking parameters (such as utm_source, fbclid) to produce clean URLs.',
    steps: [
      'Paste one or more URLs (one per line).',
      'Click Clean URLs.',
      'Copy or export the cleaned links.',
    ],
    tip: 'Best for tidying links before sharing or pasting into Excel.',
  },
  'duplicate-url-remover': {
    what: 'Automatically finds and removes duplicate URLs from large lists.',
    steps: [
      'Paste all your links.',
      'Click Remove Duplicates.',
      'Copy or download only the unique URLs.',
    ],
    tip: 'Detects matching links even when http/https or www differ.',
  },
  'redirect-url-analyzer': {
    what: 'Traces redirect chains and reveals the final destination URL and HTTP status.',
    steps: [
      'Paste one or more URLs.',
      'Click Analyze Redirects.',
      'Review HTTP status codes (301/302/200) and final URLs in the table.',
    ],
    tip: 'Great for checking broken links and expanding shortened URLs.',
  },
  'linkbridge-linkedin-launcher': {
    what: 'Validates desktop LinkedIn links and formats them for quick Android/mobile opening.',
    steps: [
      'Paste LinkedIn profile or company links.',
      'Click Show Profile(s).',
      'Open profiles or copy them as a single column to Excel.',
    ],
    tip: 'Makes batch verification of LinkedIn links effortless.',
  },
  'bulk-search': {
    what: 'Opens or searches multiple keywords and URLs automatically with a configurable delay.',
    steps: [
      'Enter one keyword or URL per line.',
      'Choose a delay interval and click Start.',
      'Use Copy All Tab to organize results.',
    ],
    tip: 'Enable tab reuse to keep your browser fast and lightweight.',
  },
  'website-data-extractor': {
    what: 'Collects titles, emails, phone numbers, social links, and core metadata from any website.',
    steps: [
      'Paste the website URL.',
      'Click Extract Data.',
      'Inspect the table and save to Excel/CSV.',
    ],
    tip: 'Include https:// in the URL for the most accurate results.',
  },
  'website-analyzer': {
    what: 'Audits website speed, SEO, SSL certificate, hosting, security, and broken links.',
    steps: [
      'Enter any website URL.',
      'Click Analyze Website.',
      'Review the full report or export to PDF/CSV.',
    ],
    tip: 'Ideal for quick client site audits.',
  },
  'domain-info': {
    what: 'Looks up DNS records (A, MX, TXT, NS, CNAME) and registrar details for domains.',
    steps: [
      'Enter one or more domain names (e.g. example.com).',
      'Click Check Domain Info.',
      'Export DNS and ownership records.',
    ],
    tip: 'Put one domain per line for bulk checks.',
  },
  'technology-detector': {
    what: 'Detects the tech stack powering a site (WordPress, Shopify, React, CDN, Analytics).',
    steps: [
      'Paste the website URL.',
      'Click Detect Technology.',
      'Browse all detected frameworks and tools.',
    ],
    tip: 'Useful for researching competitor technology choices.',
  },
  'business-info-collector': {
    what: 'Extracts leadership names, job titles, emails, phones, and social links from websites or Google Maps URLs.',
    steps: [
      'Paste company website or Google Maps URL(s).',
      'Click Run & Collect Business Info.',
      'Copy individual fields or export to Excel.',
    ],
    tip: 'Extra text around URLs is automatically cleaned up.',
  },
  'business-website-finder': {
    what: 'Finds the official website for a business from its name, phone number, or location.',
    steps: [
      'Enter business names (optionally with city/phone).',
      'Click Find Business Websites.',
      'Copy verified URLs or save them to Workspace.',
    ],
    tip: 'Enter one business per line for bulk lookups.',
  },
  'business-contact-research': {
    what: 'Collects direct individual business profile URLs from directory and listing pages.',
    steps: [
      'Paste directory or listing page URL(s).',
      'Click Extract Profile URLs.',
      'Download deduplicated links as XLSX/CSV/TXT.',
    ],
    tip: 'Enable Multi-Page Extraction for paginated directories.',
  },
  'social-profile-organizer': {
    what: 'Groups messy social profile links by platform and discovers profiles by scanning websites.',
    steps: [
      'Paste links, use Auto Pickup, or import CSV/JSON.',
      'Click Run Organizer.',
      'Copy by platform or export to Excel.',
    ],
    tip: 'Duplicate profiles are automatically removed.',
  },
  'profile-name-short-url': {
    what: 'Extracts clean names, handles, short URLs, and last post dates from Facebook, LinkedIn, X, Instagram, and Websites.',
    steps: [
      'Paste bulk URLs in the box or click Auto Pickup.',
      'Click Extract Names & Short URLs.',
      'View the Excel sheet, copy in one click, or export XLSX/CSV.',
    ],
    tip: 'Live website/page name & date lookup runs automatically in the background.',
  },
  'business-info-extractor': {
    what: 'Extracts 11 verified business and social fields from any website or Google Maps URL.',
    steps: [
      'Paste a website or Google Maps URL.',
      'Click Extract.',
      'Click any field to copy it immediately.',
    ],
    tip: 'Toggle the leading "+" phone format option in Settings.',
  },
  'linkedin-mail-hunter': {
    what: 'Finds websites, business/personal emails, phones, titles, and locations from LinkedIn or Facebook URLs.',
    steps: [
      'Paste LinkedIn or Facebook URL(s).',
      'Click Hunt Mail.',
      'Export results to Excel or CSV.',
    ],
    tip: 'Optimized for fast B2B lead gathering.',
  },
  'mail-hunter': {
    what: 'Searches public @gmail.com, @yahoo.com, and other emails by niche and city/country.',
    steps: [
      'Enter niche, city/country, and select email providers.',
      'Click Search Emails.',
      'Copy all emails or download the 3-column Excel file.',
    ],
    tip: 'Specific niches and city names yield higher-quality results.',
  },
  'b2b-lead-enrichment': {
    what: 'Enriches incomplete CSV or lead lists with official website phones, emails, and social links.',
    steps: [
      'Upload a CSV file or paste lead rows.',
      'Click Enrich Leads.',
      'Download the enriched Excel/CSV/JSON report.',
    ],
    tip: 'Source URLs are preserved for easy verification.',
  },
  'advanced-email-finder': {
    what: 'Discovers likely work emails from a person name and company domain, checking DNS/MX records.',
    steps: [
      'Enter the person name and company domain.',
      'Click Find Email.',
      'Copy or save verified email results.',
    ],
    tip: 'Automatically flags invalid or non-mail domains.',
  },
  'review-finder': {
    what: 'Finds public 1★ and 5★ business reviews from Yelp and Better Business Bureau (BBB).',
    steps: [
      'Enter a business name or service (location optional).',
      'Choose 1★/5★ and Yelp/BBB, then click Find Reviews.',
      'Read full reviews for your research.',
    ],
    tip: 'Search by service category to compare local reviews.',
  },
  'gmaps-business-extractor': {
    what: 'Extracts business names, phones, websites, addresses, and 4 social links (FB, IG, LI, X) from Google Maps.',
    steps: [
      'Choose Free Mode or AI Mode and enter a URL or search query.',
      'Click Extract Business Data — duplicates are removed automatically.',
      'Scan social links and export to Excel/CSV/JSON.',
    ],
    tip: 'The results sheet automatically adapts to your selected theme.',
  },
  'csv-importer': {
    what: 'Uploads local CSV files straight into your Data Workspace.',
    steps: [
      'Select or drag-and-drop a CSV file.',
      'Preview detected columns.',
      'Click Import to Workspace.',
    ],
    tip: 'Handles large CSV sheets quickly in local memory.',
  },
  'csv-exporter': {
    what: 'Downloads saved Workspace records as a clean CSV spreadsheet.',
    steps: [
      'Select desired categories or columns.',
      'Click Export CSV.',
      'Open directly in Excel or Google Sheets.',
    ],
    tip: 'Change the default export format anytime in Settings.',
  },
  'excel-data-cleaner': {
    what: 'Cleans extra spaces, blank rows, and messy formatting from Excel/CSV data.',
    steps: [
      'Paste data or upload a spreadsheet.',
      'Enable cleanup options and click Clean Data.',
      'Copy back to Excel or download.',
    ],
    tip: 'Run before sending client spreadsheets for spotless formatting.',
  },
  'data-formatter': {
    what: 'Formats text case (UPPER/lower/Title), line breaks, and columns in one click.',
    steps: [
      'Paste any text or list.',
      'Choose the desired format action.',
      'Copy the formatted output.',
    ],
    tip: 'Saves time cleaning lists of names, emails, and phones.',
  },
  'data-validator': {
    what: 'Validates bulk URL lists and Workspace records for format errors and duplicates.',
    steps: [
      'Paste URLs or pick Workspace Audit.',
      'Click Validate.',
      'Inspect valid vs. invalid items and export.',
    ],
    tip: 'Great as a final QA check before delivering data.',
  },
  'bulk-url-checker': {
    what: 'Checks whether bulk URLs are live (200 OK) or broken (404/Error).',
    steps: [
      'Paste one URL per line.',
      'Click Check Bulk URLs.',
      'Filter by status code and export working links.',
    ],
    tip: 'Quickly removes dead sites from lead sheets.',
  },
  'email-verification-tool': {
    what: 'Checks email syntax, DNS/MX records, disposable/role domains, and provider info.',
    steps: [
      'Paste an email list or upload a CSV.',
      'Click Verify Emails.',
      'Export only valid addresses.',
    ],
    tip: 'Verify lists before outreach campaigns to cut bounce rates.',
  },
  'advanced-excel-duplicate-remover': {
    what: 'Removes duplicate rows from Excel/CSV files by Website URL, Phone, or custom column.',
    steps: [
      'Upload an Excel/CSV file or paste worksheet rows.',
      'Select columns to deduplicate against.',
      'Click Remove Duplicates and download the clean file.',
    ],
    tip: 'Preserves leading zeros and leaves your original file untouched.',
  },
  'advanced-identity-generator': {
    what: 'Generates fictional test names, gender-matched ID portraits, sandbox cards, and usernames for QA.',
    steps: [
      'Choose options and click Generate.',
      'Click any field to copy it immediately.',
    ],
    tip: 'Strictly fictional data designed for software & UI testing.',
  },
  'totp-2fa-analyzer': {
    what: 'Generates live 6/8-digit OTP codes and QR codes from Base32 or otpauth:// keys locally.',
    steps: [
      'Paste your 2FA secret key or otpauth:// URI.',
      'View the live OTP code and countdown timer.',
      'Download the QR code if needed.',
    ],
    tip: 'Secret keys stay in local browser memory and are never uploaded.',
  },
};

export function SimpleToolManual({
  compact = false,
  isLightTheme = false,
  lang = 'en',
}: {
  compact?: boolean;
  isLightTheme?: boolean;
  lang?: 'en' | 'bn';
}) {
  const isBn = lang === 'bn';
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<string>('All');

  const categories = ['All', 'Link Research', 'Website Research', 'Business Research', 'Data Management', 'Security & Auth'];

  const categoryStyles: Record<string, { border: string; glow: string; badge: string; text: string }> = {
    'Link Research': {
      border: 'rgba(56,189,248,0.55)',
      glow: '0 0 18px rgba(14,165,233,0.22)',
      badge: 'linear-gradient(135deg, rgba(14,165,233,0.28), rgba(37,99,235,0.25))',
      text: '#7dd3fc',
    },
    'Website Research': {
      border: 'rgba(192,132,252,0.55)',
      glow: '0 0 18px rgba(168,85,247,0.22)',
      badge: 'linear-gradient(135deg, rgba(168,85,247,0.28), rgba(124,58,237,0.25))',
      text: '#e9d5ff',
    },
    'Business Research': {
      border: 'rgba(52,211,153,0.55)',
      glow: '0 0 18px rgba(16,185,129,0.22)',
      badge: 'linear-gradient(135deg, rgba(16,185,129,0.28), rgba(5,150,105,0.25))',
      text: '#6ee7b7',
    },
    'Data Management': {
      border: 'rgba(251,191,36,0.52)',
      glow: '0 0 18px rgba(245,158,11,0.2)',
      badge: 'linear-gradient(135deg, rgba(245,158,11,0.28), rgba(234,88,12,0.22))',
      text: '#fde68a',
    },
    'Security & Auth': {
      border: 'rgba(244,114,182,0.55)',
      glow: '0 0 18px rgba(236,72,153,0.22)',
      badge: 'linear-gradient(135deg, rgba(236,72,153,0.28), rgba(190,24,93,0.24))',
      text: '#fbcfe8',
    },
  };

  const activeGuides = isBn ? SIMPLE_TOOL_GUIDES : SIMPLE_TOOL_GUIDES_EN;

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TOOL_DEFINITIONS.filter((tool) => {
      if (cat !== 'All' && tool.category !== cat) return false;
      if (!q) return true;
      const g = activeGuides[tool.id];
      return (
        tool.name.toLowerCase().includes(q) ||
        tool.category.toLowerCase().includes(q) ||
        tool.whatItDoes.toLowerCase().includes(q) ||
        (g ? g.what.toLowerCase().includes(q) : false)
      );
    });
  }, [query, cat, activeGuides]);

  return (
    <div className="space-y-4">
      {/* Glowing Header Bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4"
        style={{
          background: isLightTheme
            ? 'linear-gradient(90deg, rgba(224,242,254,0.85), rgba(209,250,229,0.75))'
            : 'linear-gradient(90deg, rgba(6,182,212,0.28) 0%, rgba(16,185,129,0.22) 55%, rgba(15,23,42,0.72) 100%)',
          borderColor: isLightTheme ? 'rgba(14,165,233,0.45)' : 'rgba(34,211,238,0.6)',
          boxShadow: isLightTheme ? 'none' : '0 0 22px rgba(6,182,212,0.24)',
        }}
      >
        <div className="flex items-center gap-3">
          <div
            className="w-11 h-11 rounded-xl text-white flex items-center justify-center shrink-0"
            style={{
              background: 'linear-gradient(135deg, #06b6d4, #10b981)',
              border: '1px solid rgba(255,255,255,0.45)',
              boxShadow: '0 0 16px rgba(6,182,212,0.5)',
            }}
          >
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h3 className={`text-sm sm:text-base font-extrabold ${isLightTheme ? 'text-slate-900' : 'text-white'}`}>
              {isBn
                ? `সব টুলের সহজ ইউজার ম্যানুয়াল (${TOOL_DEFINITIONS.length}টি টুল)`
                : `Simple User Manual for All Tools (${TOOL_DEFINITIONS.length} Tools)`}
            </h3>
            <p className={`text-xs ${isLightTheme ? 'text-slate-700' : 'text-cyan-100/85'}`}>
              {isBn
                ? 'কোন টুল কী কাজ করে এবং ১-২-৩ ধাপে কীভাবে ব্যবহার করবেন — একদম সহজ ভাষায়।'
                : 'What each tool does and how to use it in 3 quick steps.'}
            </p>
          </div>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-cyan-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isBn ? 'টুলের নাম বা কাজ লিখুন...' : 'Search tool name or purpose...'}
            className={`w-full pl-9 pr-3 py-2 text-xs rounded-xl border focus:outline-none focus:ring-2 focus:ring-cyan-400 ${
              isLightTheme
                ? 'bg-white border-sky-300 text-slate-900 placeholder:text-slate-400'
                : 'bg-slate-950/75 border-cyan-400/45 text-white placeholder:text-slate-400'
            }`}
          />
        </div>
      </div>

      {/* Glowing Category Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {categories.map((c) => {
          const active = cat === c;
          return (
            <button
              key={c}
              type="button"
              onClick={() => setCat(c)}
              className="px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer transition-all hover:scale-[1.03]"
              style={{
                background: active
                  ? 'linear-gradient(90deg, #06b6d4, #2563eb)'
                  : isLightTheme
                  ? 'rgba(255,255,255,0.9)'
                  : 'rgba(10,18,48,0.72)',
                color: active ? '#ffffff' : isLightTheme ? '#334155' : '#bae6fd',
                border: active
                  ? '1.5px solid rgba(165,243,252,0.9)'
                  : isLightTheme
                  ? '1px solid rgba(148,163,184,0.4)'
                  : '1px solid rgba(56,189,248,0.35)',
                boxShadow: active ? '0 0 16px rgba(6,182,212,0.5)' : 'none',
              }}
            >
              {c}
            </button>
          );
        })}
      </div>

      {/* Glowing Tool Guide Cards */}
      <div className={`grid grid-cols-1 ${compact ? 'md:grid-cols-2' : 'md:grid-cols-2 xl:grid-cols-3'} gap-3.5`}>
        {items.map((tool, idx) => {
          const guide = activeGuides[tool.id];
          const cs = categoryStyles[tool.category] || categoryStyles['Link Research'];
          return (
            <div
              key={tool.id}
              className="relative overflow-hidden rounded-2xl border p-4 space-y-3 transition-all duration-200 hover:scale-[1.01]"
              style={{
                background: isLightTheme
                  ? 'rgba(255,255,255,0.92)'
                  : 'linear-gradient(155deg, rgba(11,20,56,0.92) 0%, rgba(15,23,66,0.82) 100%)',
                borderColor: isLightTheme ? 'rgba(148,163,184,0.4)' : cs.border,
                boxShadow: isLightTheme ? '0 4px 14px rgba(15,23,42,0.06)' : cs.glow,
              }}
            >
              <div className="pointer-events-none absolute inset-x-4 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/45 to-transparent" />

              <div className="flex items-center gap-3">
                <GlowingToolBadge toolId={tool.id} accentColor={tool.accentColor} size="sm" />
                <div className="min-w-0 flex-1">
                  <span
                    className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold mb-0.5"
                    style={{
                      background: isLightTheme ? 'rgba(224,242,254,0.9)' : cs.badge,
                      color: isLightTheme ? '#0369a1' : cs.text,
                      border: `1px solid ${isLightTheme ? 'rgba(56,189,248,0.4)' : cs.border}`,
                    }}
                  >
                    #{idx + 1} · {tool.category}
                  </span>
                  <h4 className={`text-xs sm:text-sm font-extrabold truncate ${isLightTheme ? 'text-slate-900' : 'text-white'}`}>
                    {tool.name}
                  </h4>
                </div>
              </div>

              <p
                className={`text-xs leading-relaxed rounded-xl p-2.5 border ${
                  isLightTheme ? 'bg-slate-50 border-slate-200 text-slate-800' : 'bg-slate-950/55 border-white/10 text-slate-100'
                }`}
              >
                <strong className={isLightTheme ? 'text-sky-700' : 'text-cyan-300'}>
                  {isBn ? 'কী কাজ করে:' : 'What it does:'}
                </strong>{' '}
                {guide ? guide.what : tool.whatItDoes}
              </p>

              <ol className={`space-y-1.5 text-[11px] ${isLightTheme ? 'text-slate-700' : 'text-slate-200'}`}>
                {(guide?.steps || (isBn
                  ? [
                      'টুলটি ওপেন করে আপনার ইনপুট/লিংক দিন।',
                      'প্রধান Start / Extract বাটনে ক্লিক করুন।',
                      'ফলাফল Copy অথবা Excel/CSV-এ ডাউনলোড করুন।',
                    ]
                  : [
                      'Open the tool and enter your input or links.',
                      'Click the main Start / Extract button.',
                      'Copy results or download Excel/CSV.',
                    ])).map((step, sIdx) => (
                  <li key={sIdx} className="flex items-start gap-2">
                    <span
                      className="w-4 h-4 rounded-full text-[10px] font-extrabold flex items-center justify-center shrink-0 mt-0.5 text-white"
                      style={{
                        background: 'linear-gradient(135deg, #10b981, #06b6d4)',
                        boxShadow: '0 0 8px rgba(16,185,129,0.5)',
                      }}
                    >
                      {sIdx + 1}
                    </span>
                    <span className="leading-snug">{step}</span>
                  </li>
                ))}
              </ol>

              {guide?.tip && (
                <div
                  className={`pt-2 border-t flex items-start gap-1.5 text-[11px] font-medium ${
                    isLightTheme ? 'border-slate-200 text-amber-700' : 'border-white/10 text-amber-300'
                  }`}
                >
                  <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-400" />
                  <span>{guide.tip}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {items.length === 0 && (
        <div
          className={`rounded-2xl border p-8 text-center text-xs ${
            isLightTheme ? 'bg-white border-slate-200 text-slate-600' : 'bg-slate-950/60 border-cyan-500/30 text-cyan-200'
          }`}
        >
          <CheckCircle2 className="w-6 h-6 mx-auto mb-2 text-cyan-400 opacity-70" />
          {isBn
            ? 'কোনো টুল খুঁজে পাওয়া যায়নি। অন্য নাম লিখে চেষ্টা করুন।'
            : 'No tools found. Try searching with a different keyword.'}
        </div>
      )}
    </div>
  );
}
