import React, { useState } from 'react';
import { BookOpen, ArrowRight, CheckCircle2, FolderArchive, ShieldCheck, Layers } from 'lucide-react';
import { OWNER_LINKEDIN_URL, OWNER_NAME, TOOL_DEFINITIONS } from '../lib/toolRegistry';
import { ToolIcon } from './BrandLogo';

interface AboutManualViewProps {
  onOpenTool: (toolId: string) => void;
  onOpenLauncher: () => void;
}

const CATEGORY_GUIDE: Array<{
  category: 'Link Research' | 'Website Research' | 'Business Research' | 'Data Management' | 'Security & Auth';
  summary: string;
  workflowTips: string[];
}> = [
  {
    category: 'Link Research',
    summary: 'Extract, clean, deduplicate, and trace unlimited public links directly into Excel-ready columns.',
    workflowTips: [
      'Link Extractor groups Internal, External, Social, and Other links with one-click per-category copy and duplicate removal.',
      'Redirect URL Analyzer traces unlimited bulk URLs across HTTP 3xx hops and meta-refresh redirects without raw JSON clutter.',
      'Bulk Search processes 1-to-bulk URLs and search keywords at 5-second intervals, with Copy All Tab and optional single-tab reuse.',
      'URL Cleaner and Duplicate URL Remover standardize tracking parameters and normalize query strings.',
    ],
  },
  {
    category: 'Website Research',
    summary: 'Audit full technical stacks, DNS/RDAP ownership, SSL certificates, SEO signals, speed, mobile readiness, and broken links.',
    workflowTips: [
      'Website Analyzer checks hosting/IP RDAP, live TLS certificate details, security headers, broken links, and competitor comparisons, with PDF and CSV export.',
      'Technology Detector inspects both HTTP response headers and HTML markup across CMS, Frameworks, Hosting, CDN, Analytics, and Payments.',
      'Bulk Domain Information queries DNS records (A, AAAA, MX, TXT, NS, CNAME) alongside RDAP registrar status.',
    ],
  },
  {
    category: 'Business Research',
    summary: 'Discover official websites, crawl business & department contacts, inspect Google Maps listings, and organize social profiles.',
    workflowTips: [
      'Business Information Collector accepts any Company Website or Google Maps Business URL (auto-cleaning surrounding text/spaces) to extract Executive First/Last Name, Job Title, Personal Email/LinkedIn/Phone, Company Details, and Social Links with clean single-value copy.',
      'Business info extracts 11 verified company & social fields from any Company Website or Google Maps Business URL (copying phone numbers cleanly without +).',
      'LinkedIn Mail Hunter takes LinkedIn profile/company URLs or Facebook page links and extracts Website, Business & Personal Emails, Phone, Address, Location, Industry, Company Size, Contact Person, Job Title, and Source URL.',
      'Mail Hunter searches Niche + City/State/Country across your selected Personal Email Providers (@gmail.com, @yahoo.com, @outlook.com, etc.) with 1-click Copy All Emails and 3-column Excel export (Email, City, Niche).',
      'B2B Lead Enrichment enriches incomplete CSV, bulk text, or single lead records using public company websites with per-field source provenance, completeness scores, and .xlsx/CSV/JSON export.',
      'Directory Profile URL Collector extracts direct individual business listing and profile URLs from directory websites with multi-signal scoring, unlimited pagination, duplicate removal, and XLSX/CSV/TXT/JSON export.',
    ],
  },
  {
    category: 'Data Management',
    summary: 'Import, clean, format, validate, verify email deliverability & URLs in bulk, and export unified datasets from Data Workspace.',
    workflowTips: [
      'Email Verification Tool checks syntax, DNS/MX records, disposable/role/free providers, catch-all policies, and optional read-only SMTP/API checks without guessing mailbox activity.',
      'Data Validator validates direct bulk URL lists line-by-line (syntax, protocol, duplicates, tracking parameters) and audits saved Workspace records.',
      'Every tool includes Copy for Excel formatting so pasted output aligns cleanly into spreadsheet columns.',
    ],
  },
  {
    category: 'Security & Auth',
    summary: 'Inspect Base32 & otpauth:// 2FA keys, generate authenticator QR setup codes, and compute RFC 6238/4226 OTPs strictly in local memory.',
    workflowTips: [
      '2FA Secret Key Analyzer supports SHA1, SHA256, and SHA512 with 6-digit or 8-digit TOTP/HOTP codes, live countdown ring, offline QR PNG export, and zero secret persistence.',
    ],
  },
];

export function AboutManualView({ onOpenTool, onOpenLauncher }: AboutManualViewProps) {
  const [selectedCat, setSelectedCat] = useState<'All' | 'Link Research' | 'Website Research' | 'Business Research' | 'Data Management' | 'Security & Auth'>('All');

  const visibleTools =
    selectedCat === 'All'
      ? TOOL_DEFINITIONS
      : TOOL_DEFINITIONS.filter((t) => t.category === selectedCat);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-blue-600 dark:text-blue-400">
              <BookOpen className="w-4 h-4" />
              Advance Toolkit · User Manual &amp; Documentation
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              How to Use Advance Toolkit
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
              Advance Toolkit combines {TOOL_DEFINITIONS.length} modular research, SEO, business extraction, and spreadsheet preparation utilities into a single workspace. Everything works both in this web interface and inside the downloadable Chrome Extension (MV3) package.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenLauncher}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 cursor-pointer shrink-0 self-start"
          >
            Open Tool Launcher
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
              <Layers className="w-4 h-4 text-blue-500" />
              1. Pick &amp; Run Any Tool
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Use Tool Launcher or the navigation menu to switch between bulk crawlers, Business info, Bulk Search, and URL processors. Enable or disable modules anytime in Settings.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              2. Copy Directly to Excel
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              All {TOOL_DEFINITIONS.length} tools format copied tables as tab-separated columns (Copy for Excel), placing names, links, and metrics in separate spreadsheet cells automatically.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
              <FolderArchive className="w-4 h-4 text-indigo-500" />
              3. Chrome Extension Installation
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Click Download Advance Toolkit ZIP, unzip the archive, open chrome://extensions, toggle Developer Mode ON, and click Load unpacked on the extracted folder.
            </p>
          </div>
        </div>
      </section>

      {/* Category Workflows */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {CATEGORY_GUIDE.map((item) => (
          <div
            key={item.category}
            className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5 space-y-2.5"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">{item.category}</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">{item.summary}</p>
            <ul className="space-y-1.5 pt-1">
              {item.workflowTips.map((tip, i) => (
                <li key={i} className="text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      {/* Complete Tool Reference */}
      <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Complete Tool Reference ({visibleTools.length} Tools)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Icon, usage instructions, and instant full-page launch for every tool.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 overflow-x-auto">
            {(['All', 'Link Research', 'Website Research', 'Business Research', 'Data Management', 'Security & Auth'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCat(cat)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                  selectedCat === cat
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {visibleTools.map((tool) => (
            <div
              key={tool.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-center gap-2.5">
                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0"
                    style={{ background: `linear-gradient(135deg, ${tool.accentColor}, #0F172A)` }}
                  >
                    <ToolIcon toolId={tool.id} className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{tool.category}</div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{tool.name}</div>
                  </div>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {tool.whatItDoes}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenTool(tool.id)}
                className="inline-flex items-center justify-between px-3 py-1.5 rounded-lg text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-500/10 hover:bg-blue-500/15 cursor-pointer"
              >
                <span>Open {tool.name}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>Advance Toolkit v1.0.0 — Local-First Privacy &amp; Unified Workspace</span>
          <a href={OWNER_LINKEDIN_URL} target="_blank" rel="noopener noreferrer" className="text-blue-600 dark:text-blue-400 hover:underline">
            Developed by {OWNER_NAME}
          </a>
        </div>
      </section>
    </div>
  );
}
