/**
 * Bikash Ultimate Research Toolkit - Profile Name & Short URL Extractor (Web Demo UI)
 * Cosmic Midnight Design matching Social Profile Link Organizer with Excel-style result sheet & 1-click copy.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Globe,
  Link2,
  Loader2,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ToolkitSettings, WorkspaceRecord } from '../../types/toolkit';
import { downloadXlsxFile } from '../../lib/xlsxExporter';
import {
  PROFILE_EXCEL_HEADERS,
  ProfilePlatform,
  ProfileShortUrlItem,
  SAMPLE_PROFILE_URLS,
  buildProfileCsv,
  buildProfileExcelRows,
  buildProfileTsv,
  buildProfileTxt,
  isProfileOrPageType,
  parseBulkProfileUrls,
} from '../../lib/profileShortUrl';

const PAGE_SIZE = 50;

interface ProfileShortUrlToolProps {
  featureToggles?: ToolkitSettings['featureToggles'];
  onSaveRecords: (items: Array<Partial<WorkspaceRecord> & { title: string }>) => Promise<void>;
  onRecordRun: (summary: string, duplicatesDelta?: number) => Promise<void>;
  onNotify: (msg: string) => void;
  guardRun: <T>(fn: () => Promise<T>) => Promise<T>;
}

function downloadBlob(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ShortUrlLogoSvg() {
  return (
    <svg
      width="56"
      height="56"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="shrink-0 drop-shadow-[0_6px_20px_rgba(236,72,153,0.5)]"
    >
      <defs>
        <linearGradient id="psuGradA" x1="6" y1="56" x2="40" y2="10" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EC4899" />
          <stop offset="55%" stopColor="#8B5CF6" />
          <stop offset="100%" stopColor="#06B6D4" />
        </linearGradient>
        <linearGradient id="psuGradB" x1="22" y1="52" x2="58" y2="14" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#F97316" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="56" height="56" rx="16" fill="#0d1344" stroke="url(#psuGradA)" strokeWidth="2.5" />
      <path d="M16 37L25 28C28.5 24.5 34 24.5 37.5 28" stroke="#38BDF8" strokeWidth="4.2" strokeLinecap="round" />
      <path d="M48 27L39 36C35.5 39.5 30 39.5 26.5 36" stroke="#EC4899" strokeWidth="4.2" strokeLinecap="round" />
      <circle cx="46" cy="18" r="5" fill="url(#psuGradB)" />
      <path d="M16 46H34" stroke="#A78BFA" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="42" cy="46" r="2.6" fill="#22D3EE" />
    </svg>
  );
}

function PlatformIcon({ kind }: { kind: ProfilePlatform }) {
  if (kind === 'Facebook') {
    return (
      <span className="w-9 h-9 rounded-full bg-[#1877F2] flex items-center justify-center shrink-0 shadow-[0_4px_12px_rgba(24,119,242,0.45)]">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="white" aria-hidden="true">
          <path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.9.3-1.5 1.6-1.5h1.6V4.9c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.4-4 4.1V11H7.7v3h2.6v8h3.2z" />
        </svg>
      </span>
    );
  }
  if (kind === 'LinkedIn') {
    return (
      <span className="w-9 h-9 rounded-xl bg-[#0A66C2] flex items-center justify-center shrink-0 shadow-[0_4px_12px_rgba(10,102,194,0.45)]">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="white" aria-hidden="true">
          <path d="M6.9 8.5a1.8 1.8 0 1 1 0-3.6 1.8 1.8 0 0 1 0 3.6zM5.3 10h3.2v9H5.3v-9zm5.1 0h3v1.2h.1c.4-.8 1.5-1.6 3-1.6 3.2 0 3.8 2.1 3.8 4.8V19h-3.2v-4c0-1 0-2.2-1.4-2.2s-1.6 1.1-1.6 2.1V19h-3.2v-9z" />
        </svg>
      </span>
    );
  }
  if (kind === 'X (Twitter)') {
    return (
      <span className="w-9 h-9 rounded-full bg-[#090D16] border border-slate-400/50 flex items-center justify-center shrink-0">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="white" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      </span>
    );
  }
  if (kind === 'Instagram') {
    return (
      <span className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] flex items-center justify-center shrink-0 shadow-[0_4px_12px_rgba(221,42,123,0.45)]">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
          <circle cx="12" cy="12" r="3.8" />
          <circle cx="17.2" cy="6.8" r="0.9" fill="white" stroke="none" />
        </svg>
      </span>
    );
  }
  return (
    <span className="w-9 h-9 rounded-full bg-gradient-to-br from-emerald-400 to-cyan-600 flex items-center justify-center shrink-0 shadow-[0_4px_12px_rgba(16,185,129,0.45)]">
      <Globe className="w-4.5 h-4.5 text-white" />
    </span>
  );
}

function platformBadgeClasses(platform: ProfilePlatform): string {
  switch (platform) {
    case 'Facebook':
      return 'bg-[#1877F2]/20 text-sky-200 border-[#1877F2]/45';
    case 'LinkedIn':
      return 'bg-[#0A66C2]/25 text-cyan-200 border-[#0A66C2]/50';
    case 'X (Twitter)':
      return 'bg-slate-800 text-white border-slate-400/45';
    case 'Instagram':
      return 'bg-fuchsia-500/20 text-pink-200 border-pink-400/45';
    default:
      return 'bg-emerald-500/20 text-emerald-200 border-emerald-400/45';
  }
}

export function ProfileShortUrlTool({
  featureToggles,
  onSaveRecords,
  onRecordRun,
  onNotify,
  guardRun,
}: ProfileShortUrlToolProps) {
  const showSaveBtn = featureToggles?.showSaveToWorkspaceBtn !== false;
  const showCopyExcelBtn = featureToggles?.showCopyExcelBtn !== false;
  const showExportBtns = featureToggles?.showExportFileBtns !== false;
  const showFilterBar = featureToggles?.showResultFilterBars !== false;

  const [rawInput, setRawInput] = useState('');
  const [items, setItems] = useState<ProfileShortUrlItem[]>([]);
  const [duplicatesRemoved, setDuplicatesRemoved] = useState(0);
  const [duplicatesByPlatform, setDuplicatesByPlatform] = useState<Record<ProfilePlatform, number>>({
    Facebook: 0,
    LinkedIn: 0,
    'X (Twitter)': 0,
    Instagram: 0,
    Website: 0,
  });
  const fetchLiveNames = true;
  const autoDedupe = true;
  const [isBusy, setIsBusy] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [progressLabel, setProgressLabel] = useState('');
  const [platformFilter, setPlatformFilter] = useState<'all' | ProfilePlatform>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [autoPickupOpen, setAutoPickupOpen] = useState(false);
  const [autoPickupAppend, setAutoPickupAppend] = useState(true);
  const [autoPickupUrls, setAutoPickupUrls] = useState<string[]>([]);
  const [autoPickupStatus, setAutoPickupStatus] = useState('');
  const tableRef = useRef<HTMLDivElement | null>(null);

  const flashCopied = (key: string, label: string) => {
    setCopiedId(key);
    setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 1400);
    onNotify(`Copied ${label}`);
  };

  const copyText = async (text: string, key: string, label: string) => {
    if (!text) {
      onNotify(`Nothing available to copy for ${label}.`);
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      flashCopied(key, label);
    } catch {
      onNotify('Clipboard copy blocked by browser permissions.');
    }
  };

  const isSocialUrl = (u: string) =>
    /(facebook\.com|fb\.com|fb\.me|linkedin\.com|lnkd\.in|twitter\.com|x\.com|instagram\.com|instagr\.am)/i.test(u);

  const isMapsUrl = (u: string) =>
    /^https?:\/\/(www\.)?(google\.[a-z.]+\/maps|maps\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(u.trim());

  const extractHttpUrlsFromText = (text: string): string[] => {
    const matches = String(text || '').match(/https?:\/\/[^\s"'<>)\]]+/gi) || [];
    return Array.from(new Set(matches.map((m) => m.replace(/[.,;]+$/, '').trim()).filter(Boolean)));
  };

  const collectDemoPickupUrls = async (readClipboard = false) => {
    const found = new Set<string>();
    if (typeof document !== 'undefined' && /^https?:\/\//i.test(document.referrer || '')) {
      if (document.referrer !== window.location.href) found.add(document.referrer);
    }
    extractHttpUrlsFromText(rawInput).forEach((u) => found.add(u));
    try {
      const rawRecords = localStorage.getItem('bikash_toolkit_records_v1') || '';
      if (rawRecords) {
        extractHttpUrlsFromText(rawRecords).forEach((u) => {
          if (!u.includes(window.location.host)) found.add(u);
        });
      }
    } catch {
      // ignore storage errors
    }
    let clipMsg = '';
    if (readClipboard && typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
      try {
        const clip = await navigator.clipboard.readText();
        const clipUrls = extractHttpUrlsFromText(clip);
        clipUrls.forEach((u) => found.add(u));
        clipMsg = clipUrls.length ? `Added ${clipUrls.length} URL(s) from clipboard.` : 'No HTTP(S) URLs found in clipboard.';
      } catch {
        clipMsg = 'Clipboard access denied by browser.';
      }
    }
    const list = Array.from(found);
    setAutoPickupUrls(list);
    setAutoPickupStatus(
      clipMsg ||
        (list.length
          ? `Detected ${list.length} real URL(s) from session & workspace. Install Chrome Extension ZIP to auto-read all live open tabs.`
          : 'No external URLs detected yet. Copy URLs & click "Scan Clipboard", or use the Chrome Extension ZIP for live open tabs.')
    );
  };

  const applyPickupUrls = (list: string[], label: string) => {
    if (!list.length) return;
    const prev = rawInput.trim();
    const merged =
      autoPickupAppend && prev
        ? Array.from(new Set([...prev.split(/\r?\n/).map((l) => l.trim()).filter(Boolean), ...list]))
        : Array.from(new Set(list));
    setRawInput(merged.join('\n'));
    setAutoPickupOpen(false);
    setProgressLabel(`Loaded ${list.length} ${label}.`);
  };

  const handleExtract = async () => {
    await guardRun(async () => {
      const {
        items: parsed,
        duplicatesRemoved: dupes,
        duplicatesByPlatform: dupMap,
      } = parseBulkProfileUrls(rawInput, {
        deduplicate: autoDedupe,
        keepDuplicatePlaceholders: true,
      });
      if (!parsed.length) {
        onNotify('Please paste at least one valid Facebook, LinkedIn, X, Instagram, or Website URL.');
        setProgressPct(0);
        setProgressLabel('');
        return;
      }

      setDuplicatesRemoved(dupes);
      setDuplicatesByPlatform(dupMap);
      setItems(parsed);
      setPlatformFilter('all');
      setSearchTerm('');
      setCurrentPage(1);

      const dsCfg = (typeof window !== 'undefined'
        ? (window as unknown as Record<string, unknown>).__tkDataSaverConfig
        : null) as {
          enabled?: boolean;
          offlineFirstMode?: boolean;
          profileShortUrlLiveFetch?: boolean;
          showKbUsageInTools?: boolean;
          maxDailyMbBudget?: number;
          enforceBudgetCap?: boolean;
          autoCacheSessionUrls?: boolean;
          cacheTtlMinutes?: number;
        } | null;
      const allowLive =
        fetchLiveNames &&
        !(dsCfg?.enabled && dsCfg?.offlineFirstMode) &&
        !(dsCfg?.enabled && dsCfg?.profileShortUrlLiveFetch === false);
      const liveTargets = allowLive
        ? parsed.filter(
            (item) =>
              !item.isDuplicatePlaceholder &&
              (item.needsLiveName || isProfileOrPageType(item.type)) &&
              /^https?:\/\//i.test(item.originalUrl)
          )
        : [];

      if (liveTargets.length > 0) {
        setIsBusy(true);
        setProgressPct(8);
        setProgressLabel(
          dsCfg?.enabled && dsCfg?.showKbUsageInTools !== false
            ? 'Data Saver ON · Checking live names...'
            : 'Checking live names & post dates...'
        );
        try {
          const mapByUrl = new Map<string, { fetchedName: string; lastPostDate: string; detectedType: string; status: string }>();
          const batchSize = 10;
          let completedTargets = 0;
          let totalBytesUsed = 0;
          // Do not retain fetched profile data in sessionStorage; keep only saved Workspace records
          try { sessionStorage.removeItem('tk_web_psu_cache_v1'); } catch { /* ignore */ }
          const toFetch = liveTargets.map((t) => t.originalUrl);
          for (let i = 0; i < toFetch.length; i += batchSize) {
            const batch = toFetch.slice(i, i + batchSize);
            const resp = await fetch('/api/profile-name-extractor', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ urls: batch }),
            });
            if (resp.ok) {
              const rawText = await resp.text();
              totalBytesUsed += rawText.length;
              const data = JSON.parse(rawText);
              for (const r of data?.results || []) {
                if (r?.url) {
                  const val = {
                    fetchedName: String(r.fetchedName || '').trim(),
                    lastPostDate: String(r.lastPostDate || '').trim(),
                    detectedType: String(r.detectedType || '').trim(),
                    status: String(r.status || 'Parsed'),
                  };
                  mapByUrl.set(r.url, val);
                }
              }
            }
            completedTargets += batch.length;
            const pct = Math.min(98, Math.max(10, Math.round((completedTargets / liveTargets.length) * 100)));
            setProgressPct(pct);
            if (dsCfg?.enabled && dsCfg?.showKbUsageInTools !== false) {
              setProgressLabel(`Data Saver: ${completedTargets}/${liveTargets.length} · ~${Math.round(totalBytesUsed / 1024)} KB`);
            }
          }

          let verifiedCount = 0;
          const enriched = parsed.map((item) => {
            if (item.isDuplicatePlaceholder) return item;
            const hit = mapByUrl.get(item.originalUrl);
            if (!hit) return item;
            const resolvedType = (hit.detectedType === 'Page' || hit.detectedType === 'Profile') ? hit.detectedType : item.type;
            const dateVal = isProfileOrPageType(resolvedType) ? (hit.lastPostDate || '') : '';
            const hitName =
              hit.fetchedName && !/\blog\s*in(?:\s*to|to)?\s*(?:facebook|instagram|linkedin|twitter|x)\b|\blog\s*in\s*or\s*sign\s*up\b/i.test(hit.fetchedName)
                ? hit.fetchedName
                : '';
            if (hitName) {
              verifiedCount++;
              return {
                ...item,
                type: resolvedType,
                name: hitName,
                nameSource: 'live' as const,
                lastPostDate: dateVal,
                status: 'Live Verified',
                fetchedAt: new Date().toISOString(),
              };
            }
            return {
              ...item,
              type: resolvedType,
              lastPostDate: dateVal,
              status: hit.status && hit.status !== 'Parsed' ? hit.status : item.status,
            };
          });
          setItems(enriched);
          setProgressPct(100);
          setProgressLabel('Complete');
          const uniqueCount = enriched.filter((x) => !x.isDuplicatePlaceholder).length;
          await onRecordRun(`Extracted ${uniqueCount} profile/website short URLs (${verifiedCount} live names)`, dupes);
          onNotify(`Extracted ${uniqueCount} link(s) (${verifiedCount} live verified, ${dupes} duplicate(s) marked "-").`);
        } catch {
          setProgressPct(100);
          setProgressLabel('Complete');
          const uniqueCount = parsed.filter((x) => !x.isDuplicatePlaceholder).length;
          await onRecordRun(`Extracted ${uniqueCount} profile/website short URLs`, dupes);
          onNotify(`Extracted ${uniqueCount} link(s).`);
        } finally {
          setIsBusy(false);
        }
      } else {
        setProgressPct(100);
        setProgressLabel('Complete');
        const uniqueCount = parsed.filter((x) => !x.isDuplicatePlaceholder).length;
        await onRecordRun(`Extracted ${uniqueCount} profile/website short URLs`, dupes);
        onNotify(`Extracted ${uniqueCount} link(s).`);
      }

      setTimeout(() => {
        tableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const extracted = extractHttpUrlsFromText(text);
      if (!extracted.length) {
        onNotify('No URLs found inside the selected file.');
        return;
      }
      setRawInput((prev) => {
        const merged = prev.trim()
          ? Array.from(new Set([...prev.trim().split(/\r?\n/), ...extracted]))
          : extracted;
        return merged.join('\n');
      });
      onNotify(`Loaded ${extracted.length} URL(s) from ${file.name}.`);
    } catch {
      onNotify('Failed to read the selected file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleClear = () => {
    setRawInput('');
    setItems([]);
    setDuplicatesRemoved(0);
    setDuplicatesByPlatform({
      Facebook: 0,
      LinkedIn: 0,
      'X (Twitter)': 0,
      Instagram: 0,
      Website: 0,
    });
    setPlatformFilter('all');
    setSearchTerm('');
    setCurrentPage(1);
    setProgressPct(0);
    setProgressLabel('');
    onNotify('Cleared input and results.');
  };

  const uniqueCount = useMemo(() => items.filter((i) => !i.isDuplicatePlaceholder).length, [items]);

  const platformCounts = useMemo(() => {
    const counts: Record<ProfilePlatform, number> = {
      Facebook: 0,
      LinkedIn: 0,
      'X (Twitter)': 0,
      Instagram: 0,
      Website: 0,
    };
    for (const item of items) {
      if (item.isDuplicatePlaceholder) continue;
      counts[item.platform] = (counts[item.platform] || 0) + 1;
    }
    return counts;
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return items.filter((item) => {
      if (platformFilter !== 'all' && item.platform !== platformFilter) return false;
      if (!q) return true;
      if (item.isDuplicatePlaceholder) return false;
      return (
        item.name.toLowerCase().includes(q) ||
        item.handle.toLowerCase().includes(q) ||
        item.shortUrl.toLowerCase().includes(q) ||
        item.originalUrl.toLowerCase().includes(q) ||
        item.type.toLowerCase().includes(q) ||
        item.platform.toLowerCase().includes(q)
      );
    });
  }, [items, platformFilter, searchTerm]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pageStartIdx = (safePage - 1) * PAGE_SIZE;
  const pageItems = useMemo(
    () => filteredItems.slice(pageStartIdx, pageStartIdx + PAGE_SIZE),
    [filteredItems, pageStartIdx]
  );

  const handleExportExcel = () => {
    if (!filteredItems.length) {
      onNotify('No rows available to export.');
      return;
    }
    downloadXlsxFile(
      `profile-names-short-urls-${Date.now()}.xlsx`,
      'Short URL Sheet',
      PROFILE_EXCEL_HEADERS,
      buildProfileExcelRows(filteredItems),
      { autoWidth: true, styledHeader: true, hyperlinkColumns: [5, 6] }
    );
    onNotify(`Exported ${filteredItems.length} row(s) as Excel (.xlsx).`);
  };

  const handleExportCsv = () => {
    if (!filteredItems.length) return onNotify('No rows available to export.');
    downloadBlob(`profile-names-short-urls-${Date.now()}.csv`, buildProfileCsv(filteredItems, true), 'text/csv;charset=utf-8');
    onNotify(`Exported ${filteredItems.length} row(s) as CSV.`);
  };

  const handleExportJson = () => {
    if (!filteredItems.length) return onNotify('No rows available to export.');
    downloadBlob(
      `profile-names-short-urls-${Date.now()}.json`,
      JSON.stringify(filteredItems, null, 2),
      'application/json'
    );
    onNotify(`Exported ${filteredItems.length} row(s) as JSON.`);
  };

  const handleExportTxt = () => {
    if (!filteredItems.length) return onNotify('No rows available to export.');
    downloadBlob(`profile-names-short-urls-${Date.now()}.txt`, buildProfileTxt(filteredItems), 'text/plain;charset=utf-8');
    onNotify(`Exported ${filteredItems.length} row(s) as TXT.`);
  };

  const handleSaveWorkspace = async () => {
    const saveable = filteredItems.filter((i) => !i.isDuplicatePlaceholder);
    if (!saveable.length) return onNotify('No unique rows available to save.');
    await onSaveRecords(
      saveable.map((item) => ({
        title: `${item.name} (${item.platform} · ${item.type})`,
        url: item.shortUrl,
        sourceUrl: item.originalUrl,
        category: 'Link Research',
        tags: ['short-url', item.platform.toLowerCase().replace(/[^a-z0-9]+/g, '-'), item.type.toLowerCase()],
        verificationStatus: item.nameSource === 'live' ? 'verified' : 'unverified',
        toolId: 'profile-name-short-url',
      }))
    );
    onNotify(`Saved ${saveable.length} item(s) to Workspace.`);
  };

  const platformTiles: Array<{ key: ProfilePlatform; label: string; countClass: string }> = [
    { key: 'Facebook', label: 'Facebook', countClass: 'text-sky-400' },
    { key: 'LinkedIn', label: 'LinkedIn', countClass: 'text-cyan-400' },
    { key: 'X (Twitter)', label: 'X (Twitter)', countClass: 'text-white' },
    { key: 'Instagram', label: 'Instagram', countClass: 'text-fuchsia-400' },
    { key: 'Website', label: 'Website', countClass: 'text-emerald-400' },
  ];

  const pickupSocials = useMemo(() => autoPickupUrls.filter(isSocialUrl), [autoPickupUrls]);
  const pickupMaps = useMemo(() => autoPickupUrls.filter(isMapsUrl), [autoPickupUrls]);
  const pickupWebsites = useMemo(() => autoPickupUrls.filter((u) => !isSocialUrl(u) && !isMapsUrl(u)), [autoPickupUrls]);

  return (
    <div
      className="relative overflow-hidden rounded-3xl border border-fuchsia-400/35 p-4 sm:p-5 text-white shadow-[0_20px_60px_rgba(4,9,38,0.68)] space-y-3.5"
      style={{
        background:
          'radial-gradient(circle at 12% 8%, rgba(236,72,153,0.22), transparent 36%), radial-gradient(circle at 88% 12%, rgba(6,182,212,0.24), transparent 40%), linear-gradient(180deg, #050a26 0%, #0d1244 48%, #1a0d47 100%)',
      }}
    >
      {/* 1. Cosmic Hero Header */}
      <div className="relative flex items-start justify-between gap-3 flex-wrap pb-0.5">
        <div className="flex items-center gap-3 min-w-0">
          <ShortUrlLogoSvg />
          <div className="min-w-0">
            <h2 className="text-xl sm:text-[25px] font-black tracking-tight leading-[1.08]">
              <span className="block text-white">Profile Name &amp;</span>
              <span className="block text-[#FACC15]">Short URL Extractor</span>
            </h2>
            <p className="text-[12px] text-cyan-100/85 font-medium tracking-wide mt-1">
              Bulk Extract &bull; Short URL &bull; Excel Sheet &bull; 1-Click Copy
            </p>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-amber-400/55 bg-[#1a1345]/90 text-amber-300 text-[11px] font-bold whitespace-nowrap shrink-0 shadow-[0_0_16px_rgba(250,204,21,0.22)]">
          <Crown className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
          <span>Pro Tool</span>
        </div>
      </div>

      {/* 2. Top Action Row */}
      <div className="flex items-center justify-between gap-2.5 flex-wrap">
        <label className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gradient-to-r from-emerald-400 via-emerald-500 to-teal-600 hover:brightness-110 text-white text-xs sm:text-sm font-bold border border-white/25 shadow-[0_6px_20px_-4px_rgba(16,185,129,0.6)] cursor-pointer whitespace-nowrap transition-all">
          <Upload className="w-4 h-4 shrink-0" />
          <span>Import TXT/CSV/JSON</span>
          <input type="file" accept=".txt,.csv,.json" onChange={handleImportFile} className="hidden" />
        </label>

        <button
          type="button"
          onClick={handleClear}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gradient-to-r from-rose-400 via-rose-500 to-pink-600 hover:brightness-110 text-white text-xs sm:text-sm font-bold border border-white/25 shadow-[0_6px_20px_-4px_rgba(244,63,94,0.6)] cursor-pointer whitespace-nowrap transition-all"
        >
          <Trash2 className="w-4 h-4 shrink-0" />
          <span>Clear Data</span>
        </button>
      </div>

      {/* 3. Bulk URL Input Card */}
      <div className="rounded-2xl bg-[#0b1342]/75 backdrop-blur-sm border border-cyan-400/45 p-3.5 sm:p-4 space-y-2.5 shadow-[0_0_22px_rgba(37,99,235,0.2)] focus-within:border-cyan-300 transition-colors">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-white">
            <Link2 className="w-4 h-4 text-pink-400 shrink-0" />
            <span>Paste Bulk Facebook, LinkedIn, X, Instagram or Website URLs</span>
          </div>
          <span className="text-[11px] font-mono text-cyan-200/80">
            {rawInput.split(/\r?\n/).filter((l) => l.trim()).length} line(s)
          </span>
        </div>
        <textarea
          rows={5}
          value={rawInput}
          onChange={(e) => setRawInput(e.target.value)}
          placeholder={
            'https://www.facebook.com/bikashahammed.official\nhttps://www.facebook.com/groups/digitalmarketingbd\nhttps://www.linkedin.com/in/bikash-ahammed-b351b7443\nhttps://twitter.com/openai\nhttps://www.instagram.com/nasa\nhttps://stripe.com'
          }
          className="w-full rounded-xl bg-[#070d2c] border border-blue-400/25 px-3 py-2.5 text-white placeholder:text-slate-400/75 text-xs sm:text-[13px] font-mono resize-y focus:outline-none focus:border-cyan-300 min-h-[112px]"
        />
        <div className="flex items-center justify-end gap-2.5 flex-wrap pt-2 border-t border-blue-400/15 text-[11px] text-slate-300">
          <div className="hidden" aria-hidden="true">
            <input type="checkbox" checked={fetchLiveNames} readOnly />
            <input type="checkbox" checked={autoDedupe} readOnly />
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setRawInput(SAMPLE_PROFILE_URLS)}
              className="px-2.5 py-1 rounded-lg border border-cyan-400/35 bg-[#070d2c] hover:border-cyan-300 text-cyan-300 text-[11px] font-semibold cursor-pointer whitespace-nowrap transition-colors"
            >
              Load Sample
            </button>
            <button
              type="button"
              onClick={() => {
                setAutoPickupOpen(true);
                void collectDemoPickupUrls(false);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-emerald-400/55 bg-gradient-to-r from-emerald-500/20 to-cyan-500/20 hover:brightness-110 text-emerald-200 text-[11px] font-extrabold cursor-pointer whitespace-nowrap transition-all"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Auto Pickup</span>
            </button>
          </div>
        </div>
      </div>

      {/* Auto Pickup Modal */}
      {autoPickupOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-slate-950/75 backdrop-blur-sm"
          onClick={() => setAutoPickupOpen(false)}
        >
          <div
            className="w-full max-w-md max-h-[80vh] overflow-auto rounded-2xl border border-cyan-400/55 bg-gradient-to-b from-[#060c2a] to-[#0c123c] p-4 text-slate-100 shadow-[0_24px_64px_rgba(2,6,23,0.85)] space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-sm font-black text-white">
                <Sparkles className="w-4 h-4 text-cyan-300" />
                <span>Auto Pickup URLs</span>
              </div>
              <button
                type="button"
                onClick={() => setAutoPickupOpen(false)}
                className="w-7 h-7 rounded-lg border border-slate-500/40 bg-slate-900/80 text-slate-200 inline-flex items-center justify-center cursor-pointer"
                aria-label="Close Auto Pickup"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoPickupAppend}
                  onChange={(e) => setAutoPickupAppend(e.target.checked)}
                  className="accent-cyan-400"
                />
                <span>Append to existing URLs</span>
              </label>
              <button
                type="button"
                onClick={() => void collectDemoPickupUrls(true)}
                className="px-2.5 py-1 rounded-lg border border-cyan-400/45 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 text-[11px] font-bold cursor-pointer"
              >
                Scan Clipboard
              </button>
            </div>
            {autoPickupStatus && (
              <p className="text-[11px] leading-relaxed text-slate-300 bg-slate-950/60 border border-blue-400/20 rounded-xl px-2.5 py-2">
                {autoPickupStatus}
              </p>
            )}
            <div className="space-y-2">
              {[
                { label: 'Social Profiles', list: pickupSocials, text: 'text-pink-300', border: 'border-pink-400/35', btn: 'bg-gradient-to-r from-pink-600 to-purple-600' },
                { label: 'Websites', list: pickupWebsites, text: 'text-sky-300', border: 'border-sky-400/35', btn: 'bg-gradient-to-r from-blue-600 to-cyan-500' },
                { label: 'Google Maps', list: pickupMaps, text: 'text-emerald-300', border: 'border-emerald-400/35', btn: 'bg-gradient-to-r from-emerald-600 to-teal-500' },
                { label: 'All URLs', list: autoPickupUrls, text: 'text-purple-300', border: 'border-purple-400/35', btn: 'bg-gradient-to-r from-violet-600 to-pink-500' },
              ].map((grp) => (
                <div key={grp.label} className={`rounded-xl border ${grp.border} bg-[#0b1436]/90 p-2.5 space-y-1.5`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-extrabold ${grp.text}`}>
                      {grp.label} ({grp.list.length})
                    </span>
                    <button
                      type="button"
                      disabled={grp.list.length === 0}
                      onClick={() => applyPickupUrls(grp.list, `${grp.label} URL(s)`)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold text-white border-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${grp.btn}`}
                    >
                      Load {grp.label}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 4. Full-Width Neon CTA Button */}
      <button
        type="button"
        disabled={isBusy}
        onClick={() => void handleExtract()}
        className="w-full inline-flex items-center justify-center gap-2.5 py-3.5 px-5 rounded-full text-sm sm:text-base font-black text-white bg-gradient-to-r from-[#EC4899] via-[#8B5CF6] to-[#06B6D4] hover:brightness-110 shadow-[0_12px_32px_-8px_rgba(168,85,247,0.75)] border border-white/25 cursor-pointer disabled:opacity-65 disabled:cursor-wait transition-all"
      >
        {isBusy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Sparkles className="w-5 h-5" />}
        <span>{isBusy ? 'Extracting Names & Short URLs...' : 'Extract Names & Short URLs'}</span>
      </button>

      {/* Progress % Bar directly beneath Extract button */}
      {(isBusy || progressPct > 0) && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] font-mono font-bold text-cyan-200 px-1">
            <span>{isBusy ? 'Processing...' : progressLabel || 'Ready'}</span>
            <span className="tabular-nums">{progressPct}%</span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-[#060c26] border border-cyan-400/35 overflow-hidden p-[1px]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#EC4899] via-[#8B5CF6] to-[#06B6D4] shadow-[0_0_12px_rgba(34,211,238,0.65)] transition-all duration-300"
              style={{ width: `${Math.max(2, Math.min(100, progressPct))}%` }}
            />
          </div>
        </div>
      )}

      {/* 5. Organized Platform KPI Cards */}
      <div className="rounded-2xl bg-[#070d2c]/85 border border-indigo-400/35 p-3.5 sm:p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="inline-flex items-center gap-2 text-sm sm:text-[15.5px] font-extrabold text-white">
            <FileSpreadsheet className="w-5 h-5 text-emerald-400" />
            <span>Extracted Results Sheet</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-mono text-slate-300 tabular-nums">
              Unique: {uniqueCount} &middot; Total Lines: {items.length}
            </span>
            <span
              title={`${duplicatesRemoved} duplicate row(s) removed and replaced with "-"`}
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold tabular-nums border ${
                duplicatesRemoved > 0
                  ? 'bg-rose-500/25 text-rose-200 border-rose-400/55 shadow-[0_0_12px_rgba(244,63,94,0.35)]'
                  : 'bg-slate-800/80 text-slate-300 border-slate-600/45'
              }`}
            >
              <Trash2 className="w-3 h-3 shrink-0" />
              <span>Dupes Removed: {duplicatesRemoved}</span>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {platformTiles.map((tile) => {
            const active = platformFilter === tile.key;
            const dupCount = duplicatesByPlatform[tile.key] || 0;
            return (
              <button
                key={tile.key}
                type="button"
                onClick={() => {
                  setPlatformFilter((prev) => (prev === tile.key ? 'all' : tile.key));
                  setCurrentPage(1);
                }}
                className={`flex items-center gap-2.5 p-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                  active
                    ? 'bg-gradient-to-br from-indigo-500/35 to-fuchsia-500/25 border-cyan-300 shadow-[0_0_18px_rgba(34,211,238,0.3)]'
                    : 'bg-[#0b1342]/80 border-blue-400/25 hover:border-cyan-300/60'
                }`}
              >
                <PlatformIcon kind={tile.key} />
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-semibold text-slate-200 truncate">{tile.label}</div>
                  <div className="flex items-center justify-between gap-1.5 mt-0.5">
                    <span className={`text-xl font-black tabular-nums leading-tight ${tile.countClass}`}>
                      {platformCounts[tile.key]}
                    </span>
                    <span
                      title={`${dupCount} duplicate(s) removed from ${tile.label}`}
                      className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9.5px] font-bold tabular-nums border shrink-0 ${
                        dupCount > 0
                          ? 'bg-rose-500/25 text-rose-200 border-rose-400/55 shadow-[0_0_10px_rgba(244,63,94,0.35)]'
                          : 'bg-slate-800/75 text-slate-400 border-slate-600/40'
                      }`}
                    >
                      <Trash2 className="w-2.5 h-2.5 shrink-0" />
                      <span>{dupCount}</span>
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* 6. One-Click Copy Strip (Copies ALL pages together with '-' placeholders) */}
        {showCopyExcelBtn && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 pt-1">
            <button
              type="button"
              disabled={!filteredItems.length}
              onClick={() => void copyText(buildProfileTsv(filteredItems), 'tsv', `${filteredItems.length} row(s) across all pages`)}
              className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-extrabold text-white bg-gradient-to-r from-indigo-500 to-purple-600 hover:brightness-110 disabled:opacity-45 cursor-pointer"
            >
              {copiedId === 'tsv' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>Copy Excel Sheet</span>
            </button>
            <button
              type="button"
              disabled={!filteredItems.length}
              onClick={() =>
                void copyText(
                  filteredItems.map((i) => (i.isDuplicatePlaceholder ? '-' : i.name)).join('\n'),
                  'names',
                  `${filteredItems.length} name(s) (all pages)`
                )
              }
              className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-extrabold text-white bg-gradient-to-r from-pink-500 to-rose-500 hover:brightness-110 disabled:opacity-45 cursor-pointer"
            >
              {copiedId === 'names' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>Copy Names</span>
            </button>
            <button
              type="button"
              disabled={!filteredItems.length}
              onClick={() =>
                void copyText(
                  filteredItems.map((i) => (i.isDuplicatePlaceholder ? '-' : i.shortUrl)).join('\n'),
                  'shorturls',
                  `${filteredItems.length} short URL(s) (all pages)`
                )
              }
              className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-extrabold text-white bg-gradient-to-r from-cyan-500 to-blue-600 hover:brightness-110 disabled:opacity-45 cursor-pointer"
            >
              {copiedId === 'shorturls' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>Copy Short URLs</span>
            </button>
            <button
              type="button"
              disabled={!filteredItems.length}
              onClick={() =>
                void copyText(
                  filteredItems.map((i) => (i.isDuplicatePlaceholder ? '-' : i.handle)).join('\n'),
                  'handles',
                  `${filteredItems.length} handle(s) (all pages)`
                )
              }
              className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-extrabold text-white bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 disabled:opacity-45 cursor-pointer"
            >
              {copiedId === 'handles' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>Copy Handles</span>
            </button>
            <button
              type="button"
              disabled={!filteredItems.length}
              onClick={() =>
                void copyText(
                  filteredItems.map((i) => (i.isDuplicatePlaceholder ? '-' : i.originalUrl)).join('\n'),
                  'origurls',
                  `${filteredItems.length} original URL(s) (all pages)`
                )
              }
              className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-extrabold text-white bg-slate-700 hover:bg-slate-600 disabled:opacity-45 cursor-pointer col-span-2 sm:col-span-1"
            >
              {copiedId === 'origurls' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>Copy Original</span>
            </button>
          </div>
        )}
      </div>

      {/* 7. Search, Filter & Export Toolbar + Excel-Style Table */}
      <div ref={tableRef} className="space-y-2.5">
        {(showFilterBar || showExportBtns || showSaveBtn) && (
          <div className="flex items-center justify-between gap-2 flex-wrap rounded-2xl bg-[#0b1342]/80 border border-blue-400/30 p-3">
            {showFilterBar && (
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-cyan-300 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Search name, handle, short URL..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-[#060c26] border border-blue-400/30 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-300"
                />
              </div>
            )}

            <div className="flex items-center gap-1.5 flex-wrap ml-auto">
              {showFilterBar && platformFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => {
                    setPlatformFilter('all');
                    setCurrentPage(1);
                  }}
                  className="px-2.5 py-1.5 rounded-xl border border-rose-400/45 bg-rose-500/15 text-rose-200 text-[11px] font-bold cursor-pointer"
                >
                  Show All ({items.length})
                </button>
              )}
              {showExportBtns && (
                <>
                  <button
                    type="button"
                    disabled={!filteredItems.length}
                    onClick={handleExportExcel}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-green-600 text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-45"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Export Excel</span>
                  </button>
                  <button
                    type="button"
                    disabled={!filteredItems.length}
                    onClick={handleExportCsv}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-blue-600/80 hover:bg-blue-500 text-white text-[11px] font-bold cursor-pointer disabled:opacity-45"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>CSV</span>
                  </button>
                  <button
                    type="button"
                    disabled={!filteredItems.length}
                    onClick={handleExportJson}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-800 border border-slate-500/40 text-slate-100 text-[11px] font-bold cursor-pointer disabled:opacity-45"
                  >
                    JSON
                  </button>
                  <button
                    type="button"
                    disabled={!filteredItems.length}
                    onClick={handleExportTxt}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-800 border border-slate-500/40 text-slate-100 text-[11px] font-bold cursor-pointer disabled:opacity-45"
                  >
                    TXT
                  </button>
                </>
              )}
              {showSaveBtn && (
                <button
                  type="button"
                  disabled={!filteredItems.length}
                  onClick={() => void handleSaveWorkspace()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-45"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save</span>
                </button>
              )}
            </div>
          </div>
        )}

        <div className="overflow-x-auto rounded-2xl border border-cyan-400/35 bg-[#060b24]/95 shadow-inner">
          <table className="w-full min-w-[820px] border-collapse text-left text-xs">
            <thead>
              <tr
                className="text-white font-extrabold tracking-wide text-[11.5px]"
                style={{
                  background: 'linear-gradient(90deg, #1d4ed8 0%, #7c3aed 55%, #db2777 100%)',
                }}
              >
                <th className="px-3 py-2.5 border-r border-white/15 w-10 text-center">#</th>
                <th className="px-3 py-2.5 border-r border-white/15">Platform</th>
                <th className="px-3 py-2.5 border-r border-white/15">Type</th>
                <th className="px-3 py-2.5 border-r border-white/15">Name</th>
                <th className="px-3 py-2.5 border-r border-white/15">Handle / ID</th>
                <th className="px-3 py-2.5 border-r border-white/15">Short URL</th>
                <th className="px-3 py-2.5 border-r border-white/15">Original URL</th>
                <th className="px-3 py-2.5 border-r border-white/15 whitespace-nowrap">Last Post Date</th>
                <th className="px-3 py-2.5 border-r border-white/15">Status</th>
                <th className="px-3 py-2.5 text-center">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-slate-400">
                    {items.length === 0
                      ? 'Paste URLs above and click "Extract Names & Short URLs" to generate the Excel-style result sheet.'
                      : 'No rows match the current filter or search query.'}
                  </td>
                </tr>
              ) : (
                pageItems.map((item, idx) => {
                  const rowNum = pageStartIdx + idx + 1;
                  if (item.isDuplicatePlaceholder) {
                    return (
                      <tr
                        key={item.id}
                        className="border-t border-rose-400/15 bg-rose-950/20 text-slate-500 italic"
                      >
                        <td className="px-3 py-2 border-r border-blue-400/10 text-center font-mono text-rose-300/75 tabular-nums">
                          {rowNum}
                        </td>
                        <td className="px-3 py-2 border-r border-blue-400/10 text-center">-</td>
                        <td className="px-3 py-2 border-r border-blue-400/10 text-center">-</td>
                        <td className="px-3 py-2 border-r border-blue-400/10 text-center">-</td>
                        <td className="px-3 py-2 border-r border-blue-400/10 text-center">-</td>
                        <td className="px-3 py-2 border-r border-blue-400/10 text-center">-</td>
                        <td className="px-3 py-2 border-r border-blue-400/10 text-center">-</td>
                        <td className="px-3 py-2 border-r border-blue-400/10 text-center">-</td>
                        <td className="px-3 py-2 border-r border-blue-400/10 whitespace-nowrap">
                          <span className="inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold border bg-rose-500/15 text-rose-300 border-rose-400/35">
                            Duplicate Removed
                          </span>
                        </td>
                        <td className="px-2.5 py-2 text-center text-slate-600">-</td>
                      </tr>
                    );
                  }
                  return (
                    <tr
                      key={item.id}
                      className={`border-t border-blue-400/15 hover:bg-indigo-500/15 transition-colors ${
                        idx % 2 === 0 ? 'bg-[#080f30]/80' : 'bg-[#0d1642]/70'
                      }`}
                    >
                      <td className="px-3 py-2.5 border-r border-blue-400/10 text-center font-mono text-slate-400 tabular-nums">
                        {rowNum}
                      </td>
                      <td className="px-3 py-2.5 border-r border-blue-400/10 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${platformBadgeClasses(
                            item.platform
                          )}`}
                        >
                          {item.platform}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 border-r border-blue-400/10 whitespace-nowrap text-slate-200 font-semibold">
                        {item.type}
                      </td>
                      <td className="px-3 py-2.5 border-r border-blue-400/10 font-bold text-amber-200 max-w-[200px]">
                        <div className="truncate" title={item.name}>
                          {item.name}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 border-r border-blue-400/10 font-mono text-cyan-200 max-w-[160px]">
                        <div className="truncate" title={item.handle}>
                          {item.handle}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 border-r border-blue-400/10 max-w-[220px]">
                        <a
                          href={item.shortUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sky-300 hover:text-cyan-200 hover:underline font-mono font-semibold truncate block"
                          title={item.shortUrl}
                        >
                          {item.displayShortUrl}
                        </a>
                      </td>
                      <td className="px-3 py-2.5 border-r border-blue-400/10 max-w-[200px]">
                        <a
                          href={item.originalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-slate-400 hover:text-slate-200 hover:underline font-mono truncate block"
                          title={item.originalUrl}
                        >
                          {item.originalUrl.replace(/^https?:\/\//i, '')}
                        </a>
                      </td>
                      <td className="px-3 py-2.5 border-r border-blue-400/10 whitespace-nowrap font-mono text-[11px] text-center">
                        {isProfileOrPageType(item.type) && item.lastPostDate ? (
                          <span className="inline-flex px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-200 border border-amber-400/40 font-semibold">
                            {item.lastPostDate}
                          </span>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 border-r border-blue-400/10 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                            item.nameSource === 'live'
                              ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
                              : item.status === 'Login Required'
                                ? 'bg-amber-500/20 text-amber-200 border-amber-400/45'
                                : 'bg-sky-500/15 text-sky-200 border-sky-400/35'
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="px-2.5 py-2 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void copyText(item.name, `n_${item.id}`, 'name')}
                            className="px-2 py-1 rounded-md bg-pink-500/20 hover:bg-pink-500/35 border border-pink-400/35 text-pink-200 text-[10px] font-bold cursor-pointer"
                            title="Copy Name"
                          >
                            {copiedId === `n_${item.id}` ? 'Copied' : 'Name'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void copyText(item.shortUrl, `s_${item.id}`, 'short URL')}
                            className="px-2 py-1 rounded-md bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/35 text-cyan-200 text-[10px] font-bold cursor-pointer"
                            title="Copy Short URL"
                          >
                            {copiedId === `s_${item.id}` ? 'Copied' : 'URL'}
                          </button>
                          <a
                            href={item.shortUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1 rounded-md bg-indigo-500/25 hover:bg-indigo-500/40 border border-indigo-400/35 text-indigo-100"
                            title="Open Short URL"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {filteredItems.length > PAGE_SIZE && (
          <div className="flex items-center justify-between gap-2 flex-wrap rounded-xl bg-[#0b1342]/80 border border-cyan-400/30 px-3 py-2 text-xs">
            <span className="font-mono text-slate-300 tabular-nums">
              Showing {pageStartIdx + 1}–{Math.min(pageStartIdx + PAGE_SIZE, filteredItems.length)} of {filteredItems.length} rows (Copy exports all pages)
            </span>
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded-lg border border-cyan-400/40 bg-[#060c26] text-cyan-200 font-bold disabled:opacity-40 cursor-pointer"
              >
                Prev
              </button>
              <span className="px-2 font-mono font-bold text-white tabular-nums">
                Page {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1 rounded-lg border border-cyan-400/40 bg-[#060c26] text-cyan-200 font-bold disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 8. Footer with Owner Copyright */}
      <div className="text-center text-[11px] font-semibold text-indigo-200/80 pt-1 border-t border-blue-400/15">
        &copy; 2026 Bikash Ahammed. All Rights Reserved.
      </div>
    </div>
  );
}
