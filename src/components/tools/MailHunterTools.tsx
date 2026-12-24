import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Loader2,
  Eraser,
  Copy,
  Check,
  Download,
  Save,
  AlertCircle,
  ExternalLink,
  Mail,
  UserSearch,
  MailSearch,
  Square,
  Zap,
  Bot,
  Crosshair,
  Lock,
  Wrench,
  Home,
  Building2,
  Utensils,
  Scissors,
  Search,
  ArrowRight,
  Trash2,
  FileText,
  BarChart3,
  Database,
  Sparkles,
} from 'lucide-react';
import {
  POPULAR_MAIL_NICHES,
  PERSONAL_EMAIL_PROVIDERS,
  SOCIAL_SOURCE_PLATFORMS,
  buildMailHunterQueries,
  LinkedInHunterProfileResult,
  MailHunterLeadItem,
  MailHunterResponsePayload,
} from '../../lib/mailHunters';
import { stripPlusPhone } from '../../lib/businessExtractor';
import { toExcelTsv, triggerFileDownload } from '../../lib/processors';
import { loadSettings, isAiModeEnabledForTool } from '../../lib/storage';
import { ToolkitSettings, WorkspaceRecord } from '../../types/toolkit';
import { CopyButton } from '../CopyButton';
import { ToolProgressBar } from './ToolProgressBar';
import {
  AiModeToolWorkspace,
  ToolExecutionColumnMode,
  ToolModeColumnsBar,
} from '../AiModePanel';

const NICHE_CHIP_META: Record<string, { icon: React.ComponentType<{ className?: string }>; color: string }> = {
  Locksmith: { icon: Lock, color: 'text-sky-400' },
  Plumber: { icon: Wrench, color: 'text-cyan-400' },
  Electrician: { icon: Zap, color: 'text-amber-400' },
  'Roofing Contractor': { icon: Home, color: 'text-sky-400' },
  Dentist: { icon: Sparkles, color: 'text-cyan-300' },
  'Real Estate Agent': { icon: Building2, color: 'text-blue-400' },
  Restaurant: { icon: Utensils, color: 'text-cyan-400' },
  'Beauty Salon & Spa': { icon: Scissors, color: 'text-sky-300' },
};

function MailHunterNeonModeBar({
  toolId,
  mode,
  onModeChange,
  settings,
}: {
  toolId: string;
  mode: ToolExecutionColumnMode;
  onModeChange: (m: ToolExecutionColumnMode) => void;
  settings: ToolkitSettings;
}) {
  const aiEnabled = isAiModeEnabledForTool(settings, toolId);
  useEffect(() => {
    if (!aiEnabled && mode === 'ai') onModeChange('basic');
  }, [aiEnabled, mode, onModeChange]);
  if (!aiEnabled) return null;

  return (
    <div
      className="grid grid-cols-2 p-1 rounded-2xl border border-indigo-400/35"
      style={{
        background: 'linear-gradient(180deg, rgba(10,16,44,0.92) 0%, rgba(7,11,32,0.96) 100%)',
        boxShadow: '0 0 22px rgba(56,189,248,0.18), inset 0 1px 0 rgba(255,255,255,0.08)',
      }}
    >
      <button
        type="button"
        onClick={() => onModeChange('basic')}
        className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-extrabold tracking-wide transition-all cursor-pointer whitespace-nowrap ${
          mode === 'basic'
            ? 'text-white shadow-[0_0_20px_rgba(0,180,255,0.55)] border border-cyan-200/70'
            : 'text-slate-200/85 hover:text-white border border-transparent'
        }`}
        style={
          mode === 'basic'
            ? { background: 'linear-gradient(90deg, #00e5ff 0%, #0095ff 55%, #0066ff 100%)' }
            : undefined
        }
      >
        <Zap className="w-4 h-4 shrink-0" />
        <span>Basic Mode</span>
      </button>

      <button
        type="button"
        onClick={() => onModeChange('ai')}
        className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-extrabold tracking-wide transition-all cursor-pointer whitespace-nowrap ${
          mode === 'ai'
            ? 'text-white shadow-[0_0_20px_rgba(168,85,247,0.55)] border border-violet-300/75'
            : 'text-slate-200/85 hover:text-white border border-transparent'
        }`}
        style={
          mode === 'ai'
            ? { background: 'linear-gradient(90deg, #6366f1 0%, #8b5cf6 55%, #c026d3 100%)' }
            : undefined
        }
      >
        <Bot className={`w-4 h-4 shrink-0 ${mode === 'ai' ? 'text-white' : 'text-violet-400'}`} />
        <span>AI Mode</span>
      </button>
    </div>
  );
}

function NeonEmptyEnvelopeGraphic() {
  return (
    <div className="relative flex items-center justify-center w-28 h-24 shrink-0 select-none" aria-hidden="true">
      <svg viewBox="0 0 120 100" className="w-full h-full overflow-visible">
        <defs>
          <linearGradient id="mhEnvBody" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="55%" stopColor="#0284c7" />
            <stop offset="100%" stopColor="#2563eb" />
          </linearGradient>
          <linearGradient id="mhEnvFlap" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#7dd3fc" />
            <stop offset="100%" stopColor="#0ea5e9" />
          </linearGradient>
          <linearGradient id="mhRing" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#06b6d4" />
            <stop offset="50%" stopColor="#6366f1" />
            <stop offset="100%" stopColor="#d946ef" />
          </linearGradient>
          <filter id="mhGlow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <ellipse cx="60" cy="80" rx="46" ry="11" fill="none" stroke="url(#mhRing)" strokeWidth="3" filter="url(#mhGlow)" opacity="0.95" />
        <ellipse cx="60" cy="80" rx="34" ry="7" fill="none" stroke="#38bdf8" strokeWidth="1.2" opacity="0.55" />
        <g transform="translate(18, 26) rotate(-7)">
          <rect x="0" y="0" width="66" height="44" rx="7" fill="url(#mhEnvBody)" filter="url(#mhGlow)" />
          <path d="M4 5 L33 27 L62 5" fill="none" stroke="#e0f2fe" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M4 5 L33 27 L62 5 Z" fill="url(#mhEnvFlap)" opacity="0.55" />
        </g>
        <g transform="translate(69, 13)">
          <circle cx="17" cy="17" r="16" fill="#0ea5e9" stroke="#a5f3fc" strokeWidth="2" filter="url(#mhGlow)" />
          <text
            x="17"
            y="23"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="20"
            fontWeight="800"
            fontFamily="ui-sans-serif, system-ui, sans-serif"
          >
            @
          </text>
        </g>
        <circle cx="18" cy="24" r="2" fill="#67e8f9" opacity="0.85" />
        <circle cx="106" cy="52" r="2" fill="#e879f9" opacity="0.85" />
        <circle cx="24" cy="68" r="1.5" fill="#93c5fd" opacity="0.7" />
      </svg>
    </div>
  );
}

interface MailHunterToolsProps {
  toolId: 'linkedin-mail-hunter' | 'mail-hunter';
  settings?: ToolkitSettings;
  onOpenSettings?: () => void;
  onSaveRecords: (items: Array<Partial<WorkspaceRecord> & { title: string }>) => Promise<void>;
  onRecordRun: (summary: string, duplicatesDelta?: number) => Promise<void>;
  onNotify: (msg: string) => void;
  guardRun: <T>(fn: () => Promise<T>) => Promise<T>;
}

const LINKEDIN_HUNTER_FIELDS: Array<{
  key: keyof LinkedInHunterProfileResult;
  label: string;
  subtitle: string;
  isUrl?: boolean;
  isPhone?: boolean;
}> = [
  { key: 'website', label: 'Website', subtitle: 'Official Website', isUrl: true },
  { key: 'businessEmail', label: 'Business Email', subtitle: 'Company Email Address' },
  { key: 'phoneNumber', label: 'Phone Number', subtitle: 'Business Phone Number', isPhone: true },
  { key: 'address', label: 'Address', subtitle: 'Full Business Address' },
  { key: 'cityStateCountry', label: 'City, State, Country', subtitle: 'Business Location' },
  { key: 'industry', label: 'Industry', subtitle: 'Business Category' },
  { key: 'companySize', label: 'Company Size', subtitle: 'Number of Employees / Company Size' },
  { key: 'linkedInUrl', label: 'LinkedIn URL', subtitle: 'Official Company LinkedIn Page', isUrl: true },
  { key: 'facebookUrl', label: 'Facebook URL', subtitle: 'Official Company Facebook Page', isUrl: true },
  { key: 'contactPerson', label: 'Contact Person', subtitle: 'Name of the Responsible Person' },
  { key: 'jobTitle', label: 'Job Title', subtitle: 'CEO, Founder, Owner, Manager, etc.' },
  { key: 'personalBusinessEmail', label: 'Personal Business Email', subtitle: 'Publicly Listed Professional Email' },
  { key: 'sourceUrl', label: 'Source URL', subtitle: 'Source of the Collected Information', isUrl: true },
];

export function MailHunterTools({
  toolId,
  settings,
  onOpenSettings,
  onSaveRecords,
  onRecordRun,
  onNotify,
  guardRun,
}: MailHunterToolsProps) {
  const activeSettings = settings || loadSettings();
  const [execMode, setExecMode] = useState<ToolExecutionColumnMode>('basic');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setExecMode('basic');
  }, [toolId]);

  // Tool 1: LinkedIn Mail Hunter state
  const [socialUrlsInput, setSocialUrlsInput] = useState('');
  const [socialResults, setSocialResults] = useState<LinkedInHunterProfileResult[]>([]);
  const [socialSearchFilter, setSocialSearchFilter] = useState('');
  const [socialPct, setSocialPct] = useState(0);
  const [copiedAllSocialEmails, setCopiedAllSocialEmails] = useState(false);
  const cleanPhone = (val: string) =>
    activeSettings.featureToggles?.stripPlusFromPhoneCopy !== false ? stripPlusPhone(val) : val;

  // Tool 2: Mail Hunter state
  const [niche, setNiche] = useState('');
  const [cityLocation, setCityLocation] = useState('');
  const [selectedDomains, setSelectedDomains] = useState<string[]>([
    'gmail.com',
    'yahoo.com',
    'outlook.com',
    'hotmail.com',
  ]);
  const [customDomainInput, setCustomDomainInput] = useState('');
  const [platform, setPlatform] = useState('all');
  const [targetPages, setTargetPages] = useState(100);
  const [huntProgress, setHuntProgress] = useState<{ scanned: number; total: number; sources: number } | null>(null);
  const stopHuntRef = useRef(false);
  const [mailReport, setMailReport] = useState<MailHunterResponsePayload | null>(null);
  const [mailSearchFilter, setMailSearchFilter] = useState('');
  const [mailDomainFilter, setMailDomainFilter] = useState('all');
  const [mailPlatformFilter, setMailPlatformFilter] = useState('all');
  const [copiedAllHunterEmails, setCopiedAllHunterEmails] = useState(false);

  const toggleDomain = (domain: string) => {
    setSelectedDomains((prev) =>
      prev.includes(domain) ? prev.filter((d) => d !== domain) : [...prev, domain]
    );
  };

  const handleAddCustomDomain = () => {
    const clean = customDomainInput.trim().toLowerCase().replace(/^@+/, '');
    if (!/^[a-z0-9.-]+\.[a-z]{2,10}$/i.test(clean)) {
      onNotify('Enter a valid email domain (e.g. aol.com or proton.me).');
      return;
    }
    if (!selectedDomains.includes(clean)) {
      setSelectedDomains((prev) => [...prev, clean]);
    }
    setCustomDomainInput('');
  };

  const filteredSocialResults = useMemo(() => {
    const q = socialSearchFilter.trim().toLowerCase();
    if (!q) return socialResults;
    return socialResults.filter((item) =>
      JSON.stringify(item).toLowerCase().includes(q)
    );
  }, [socialResults, socialSearchFilter]);

  const allSocialEmails = useMemo(() => {
    const set = new Set<string>();
    for (const item of filteredSocialResults) {
      if (item.businessEmail) set.add(item.businessEmail);
      if (item.personalBusinessEmail) set.add(item.personalBusinessEmail);
      for (const em of item.allEmails || []) set.add(em);
    }
    return Array.from(set);
  }, [filteredSocialResults]);

  const queryPreview = useMemo(() => {
    const qNiche = niche.trim() || 'locksmith';
    const qLoc = cityLocation.trim() || 'New York, USA';
    const qDom = selectedDomains[0] || 'gmail.com';
    return buildMailHunterQueries(qNiche, qLoc, [qDom], platform)[0] || '';
  }, [niche, cityLocation, selectedDomains, platform]);

  const filteredMailLeads = useMemo(() => {
    if (!mailReport) return [];
    const q = mailSearchFilter.trim().toLowerCase();
    return mailReport.leads.filter((lead) => {
      if (mailDomainFilter !== 'all' && lead.domain !== mailDomainFilter) return false;
      if (mailPlatformFilter !== 'all' && lead.platform !== mailPlatformFilter) return false;
      if (q) {
        const hay = `${lead.email} ${lead.city} ${lead.niche} ${lead.domain} ${lead.platform} ${lead.businessName} ${lead.sourceUrl} ${lead.snippet || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [mailReport, mailSearchFilter, mailDomainFilter, mailPlatformFilter]);

  const copyText = async (text: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify(msg);
    } catch {
      onNotify('Clipboard access denied.');
    }
  };

  const stopSocialRef = useRef(false);

  const handleRunLinkedInHunter = async () => {
    setError('');
    const rawUrls = socialUrlsInput
      .split(/[\r\n,\t]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const urls = activeSettings.automation?.autoRemoveDuplicates ? Array.from(new Set(rawUrls)) : rawUrls;
    if (!urls.length) {
      setError('Enter at least one LinkedIn Profile/Company URL or Facebook Page URL.');
      return;
    }
    stopSocialRef.current = false;
    setLoading(true);
    setSocialPct(5);
    setSocialResults([]);
    const accumulated: LinkedInHunterProfileResult[] = [];
    const chunkSize = 5;
    try {
      await guardRun(async () => {
        for (let i = 0; i < urls.length && !stopSocialRef.current; i += chunkSize) {
          const chunk = urls.slice(i, i + chunkSize);
          const resp = await fetch('/api/linkedin-mail-hunter', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ urls: chunk }),
          });
          const data = await resp.json();
          if (!resp.ok || !data.ok || !Array.isArray(data.results)) {
            if (urls.length <= chunkSize) {
              throw new Error(data.error || 'LinkedIn Mail Hunter failed.');
            }
            continue;
          }
          accumulated.push(...data.results);
          setSocialResults([...accumulated]);
          const pct = Math.min(99, Math.round((Math.min(i + chunk.length, urls.length) / urls.length) * 100));
          setSocialPct(pct);
        }
        setSocialPct(100);
        if (activeSettings.automation?.autoSaveResults && accumulated.length) {
          await onSaveRecords(
            accumulated.slice(0, activeSettings.performance?.batchSize || 25).map((r: LinkedInHunterProfileResult) => ({
              title: r.entityName || r.contactPerson || r.sourceUrl,
              url: r.website || r.linkedInUrl || r.sourceUrl,
              sourceUrl: r.sourceUrl,
              category: 'Business Research',
              tags: ['linkedin-mail-hunter'],
              verificationStatus: 'unverified',
              toolId: 'linkedin-mail-hunter',
            }))
          );
        }
        const totalEmails = accumulated.reduce(
          (sum: number, r: LinkedInHunterProfileResult) => sum + (r.allEmails?.length || 0),
          0
        );
        await onRecordRun(
          `Hunted ${accumulated.length} LinkedIn/Facebook link(s), found ${totalEmails} email(s)`
        );
        onNotify(
          `${stopSocialRef.current ? 'Stopped — ' : ''}Extracted details for ${accumulated.length} of ${urls.length} link(s) (${totalEmails} email(s) found).`
        );
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Execution failed.');
    } finally {
      setLoading(false);
      setSocialPct(0);
    }
  };

  const handleRunMailHunter = async () => {
    setError('');
    if (!niche.trim()) {
      setError('Box 1: Enter one or more Niches (one per line, or Niche | City).');
      return;
    }
    if (!selectedDomains.length) {
      setError('Box 3: Select at least one personal email provider domain.');
      return;
    }

    const nicheLines = niche.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    const cityLines = cityLocation.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    const pairs: Array<{ niche: string; city: string }> = [];
    const seenPairs = new Set<string>();
    for (const line of nicheLines) {
      if (line.includes('|')) {
        const [nPart, ...cRest] = line.split('|');
        const cleanN = (nPart || '').trim();
        const cleanC = cRest.join('|').trim() || cityLines[0] || '';
        if (cleanN) {
          const k = `${cleanN.toLowerCase()}||${cleanC.toLowerCase()}`;
          if (!seenPairs.has(k)) {
            seenPairs.add(k);
            pairs.push({ niche: cleanN, city: cleanC });
          }
        }
      } else if (cityLines.length > 0) {
        for (const c of cityLines) {
          const k = `${line.toLowerCase()}||${c.toLowerCase()}`;
          if (!seenPairs.has(k)) {
            seenPairs.add(k);
            pairs.push({ niche: line, city: c });
          }
        }
      } else {
        const k = `${line.toLowerCase()}||`;
        if (!seenPairs.has(k)) {
          seenPairs.add(k);
          pairs.push({ niche: line, city: '' });
        }
      }
    }
    const targetPairs = pairs.slice(0, 24);
    if (!targetPairs.length) {
      setError('Box 1: Enter at least one valid Niche Name.');
      return;
    }

    stopHuntRef.current = false;
    setLoading(true);
    setMailDomainFilter('all');
    setMailPlatformFilter('all');
    setMailSearchFilter('');

    const leadMap = new Map<string, MailHunterLeadItem>();
    let totalSourcesChecked = 0;
    let totalPagesScanned = 0;
    const totalPlannedPages = targetPages * targetPairs.length;
    const pageCount = 10;
    let finalWarnings: string[] = [];
    let latestBatch: MailHunterResponsePayload | null = null;

    setHuntProgress({ scanned: 0, total: totalPlannedPages, sources: 0 });

    try {
      await guardRun(async () => {
        for (let pIdx = 0; pIdx < targetPairs.length && !stopHuntRef.current; pIdx++) {
          const pair = targetPairs[pIdx];
          const huntRunId = `hunt_${Date.now()}_${pIdx}_${Math.random().toString(36).slice(2, 6)}`;
          let nextStart: number | null = 0;
          let pairScanned = 0;
          let pairPlanned = targetPages;

          while (nextStart !== null && !stopHuntRef.current) {
            const resp = await fetch('/api/mail-hunter', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                niche: pair.niche,
                cityLocation: pair.city,
                domains: selectedDomains,
                platform,
                targetPages,
                pageStart: nextStart,
                pageCount,
                runId: huntRunId,
              }),
            });
            const data = await resp.json();
            if (!resp.ok || !data.ok || !data.result) {
              if (targetPairs.length === 1) throw new Error(data.error || 'Mail Hunter request failed.');
              finalWarnings.push(`${pair.niche}: ${data.error || 'skipped'}`);
              break;
            }
            const batchRes: MailHunterResponsePayload = data.result;
            latestBatch = batchRes;
            totalSourcesChecked += batchRes.sourcesChecked || 0;
            const deltaPages = batchRes.pagesScanned || 0;
            pairScanned += deltaPages;
            totalPagesScanned += deltaPages;
            pairPlanned = batchRes.totalPlannedPages || targetPages;

            for (const item of batchRes.leads || []) {
              if (!leadMap.has(item.email)) leadMap.set(item.email, item);
            }
            if (batchRes.warnings?.length) {
              finalWarnings = batchRes.warnings;
            }

            const overallDenominator =
              targetPairs.length === 1 ? pairPlanned : totalPlannedPages;
            setHuntProgress({
              scanned: totalPagesScanned,
              total: overallDenominator,
              sources: totalSourcesChecked,
            });
            setMailReport({
              ...batchRes,
              sourcesChecked: totalSourcesChecked,
              pagesScanned: totalPagesScanned,
              totalPlannedPages: overallDenominator,
              leads: Array.from(leadMap.values()),
              warnings: leadMap.size > 0 ? [] : finalWarnings,
            });

            nextStart = batchRes.nextPageStart ?? null;
            if (!batchRes.pagesScanned) break;
          }
          void pairScanned;
        }

        if (latestBatch) {
          const nicheSummary = targetPairs.length > 1 ? `${targetPairs.length} bulk queries` : targetPairs[0].niche;
          await onRecordRun(
            `Hunted ${leadMap.size} ${nicheSummary} email(s) across ${totalPagesScanned} pages`
          );
          onNotify(
            `${stopHuntRef.current ? 'Stopped — ' : ''}Found ${leadMap.size} matching email lead(s) across ${totalPagesScanned} search page(s).`
          );
        }
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Mail Hunter failed.');
    } finally {
      setLoading(false);
    }
  };

  if (execMode === 'ai') {
    return (
      <div className="space-y-4 text-xs">
        {toolId === 'mail-hunter' ? (
          <MailHunterNeonModeBar
            toolId={toolId}
            mode={execMode}
            onModeChange={setExecMode}
            settings={activeSettings}
          />
        ) : (
          <ToolModeColumnsBar
            toolId={toolId}
            mode={execMode}
            onModeChange={setExecMode}
            settings={activeSettings}
          />
        )}
        <AiModeToolWorkspace
          toolId={toolId}
          settings={activeSettings}
          initialQuery={toolId === 'linkedin-mail-hunter' ? socialUrlsInput : niche}
          initialSecondary={toolId === 'mail-hunter' ? cityLocation : ''}
          onSaveRecords={onSaveRecords}
          onRecordRun={onRecordRun}
          onNotify={onNotify}
          onOpenSettings={onOpenSettings}
          guardRun={guardRun}
        />
      </div>
    );
  }

  if (toolId === 'linkedin-mail-hunter') {
    return (
      <div className="space-y-4 text-xs">
        <ToolModeColumnsBar
          toolId={toolId}
          mode={execMode}
          onModeChange={setExecMode}
          settings={activeSettings}
        />
        <div className="space-y-3 p-4 rounded-2xl border border-sky-400/35 bg-gradient-to-br from-[#060f2d] via-[#0c1a49] to-[#121041] text-slate-100 shadow-[0_14px_38px_rgba(3,10,36,0.5)]">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border border-white/25"
                style={{
                  background: 'linear-gradient(135deg, #0a66c2 0%, #06b6d4 58%, #38bdf8 100%)',
                  boxShadow: '0 8px 24px -4px rgba(14, 165, 233, 0.58), inset 0 1px 1px rgba(255,255,255,0.45)',
                }}
              >
                <UserSearch className="w-6 h-6 text-white drop-shadow" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-cyan-300">
                  LinkedIn &amp; Facebook Contact Intelligence
                </div>
                <label className="font-bold text-white text-xs sm:text-[13px] inline-flex items-center gap-1.5">
                  LinkedIn Profile / Company URL or Facebook Page URL (Single or Bulk, one per line)
                </label>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() =>
                  setSocialUrlsInput(
                    'https://www.linkedin.com/company/shopify\nhttps://www.facebook.com/hubspot'
                  )
                }
                className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Load Sample
              </button>
              {(socialUrlsInput || socialResults.length > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setSocialUrlsInput('');
                    setSocialResults([]);
                    setSocialSearchFilter('');
                    setError('');
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                >
                  <Eraser className="w-3 h-3" /> Clear
                </button>
              )}
            </div>
          </div>

          <textarea
            value={socialUrlsInput}
            onChange={(e) => setSocialUrlsInput(e.target.value)}
            rows={4}
            placeholder={
              'https://www.linkedin.com/in/example-founder\nhttps://www.linkedin.com/company/shopify\nhttps://www.facebook.com/yourpage'
            }
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-sky-500"
          />

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={loading}
              onClick={handleRunLinkedInHunter}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-semibold text-white bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-700 hover:to-blue-700 disabled:opacity-60 cursor-pointer"
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              {loading ? 'Hunting Profile & Website Contacts...' : 'Hunt Email & Details'}
            </button>
            {loading && (
              <button
                type="button"
                onClick={() => {
                  stopSocialRef.current = true;
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" />
                Stop
              </button>
            )}
          </div>

          {loading && (
            <ToolProgressBar
              percent={socialPct}
              label={`Inspecting LinkedIn / Facebook profiles (${socialResults.length} completed)...`}
              active={loading}
              tone="blue"
            />
          )}
        </div>

        {error && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {socialResults.length > 0 && (
          <div className="space-y-4">
            {/* Toolbar */}
            <div className="flex items-center justify-between gap-2 flex-wrap p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50">
              <div className="font-semibold text-slate-800 dark:text-slate-100">
                {filteredSocialResults.length} Profile(s) · {allSocialEmails.length} Email(s) Found
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={async () => {
                    if (!allSocialEmails.length) {
                      onNotify('No emails discovered for these URLs yet.');
                      return;
                    }
                    await copyText(allSocialEmails.join('\n'), `Copied ${allSocialEmails.length} email(s)!`);
                    setCopiedAllSocialEmails(true);
                    setTimeout(() => setCopiedAllSocialEmails(false), 1800);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold bg-sky-600 text-white hover:bg-sky-700 cursor-pointer"
                >
                  {copiedAllSocialEmails ? <Check className="w-3.5 h-3.5" /> : <Mail className="w-3.5 h-3.5" />}
                  {copiedAllSocialEmails ? 'Copied All Emails!' : 'Copy All Emails'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const tsv = toExcelTsv(
                      [
                        'Name',
                        'Website',
                        'Business Email',
                        'Phone Number',
                        'Address',
                        'City, State, Country',
                        'Industry',
                        'Company Size',
                        'LinkedIn URL',
                        'Facebook URL',
                        'Contact Person',
                        'Job Title',
                        'Personal Business Email',
                        'Source URL',
                      ],
                      filteredSocialResults.map((r) => [
                        r.entityName || '',
                        r.website || '',
                        r.businessEmail || '',
                        cleanPhone(r.phoneNumber || ''),
                        r.address || '',
                        r.cityStateCountry || '',
                        r.industry || '',
                        r.companySize || '',
                        r.linkedInUrl || '',
                        r.facebookUrl || '',
                        r.contactPerson || '',
                        r.jobTitle || '',
                        r.personalBusinessEmail || '',
                        r.sourceUrl || '',
                      ])
                    );
                    copyText(tsv, 'Copied all 14 columns for Excel / Google Sheets!');
                  }}
                  className="ext-extra-excel-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy for Excel
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const headers = [
                      'Name',
                      'Website',
                      'Business Email',
                      'Phone Number',
                      'Address',
                      'City, State, Country',
                      'Industry',
                      'Company Size',
                      'LinkedIn URL',
                      'Facebook URL',
                      'Contact Person',
                      'Job Title',
                      'Personal Business Email',
                      'Source URL',
                    ];
                    const esc = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
                    const lines = [
                      headers.join(','),
                      ...filteredSocialResults.map((r) =>
                        [
                          r.entityName,
                          r.website,
                          r.businessEmail,
                          stripPlusPhone(r.phoneNumber || ''),
                          r.address,
                          r.cityStateCountry,
                          r.industry,
                          r.companySize,
                          r.linkedInUrl,
                          r.facebookUrl,
                          r.contactPerson,
                          r.jobTitle,
                          r.personalBusinessEmail,
                          r.sourceUrl,
                        ]
                          .map((v) => esc(v || ''))
                          .join(',')
                      ),
                    ];
                    triggerFileDownload('linkedin-mail-hunter.csv', lines.join('\n'), 'text/csv');
                  }}
                  className="ext-extra-export-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> CSV
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    await onSaveRecords(
                      filteredSocialResults.map((r) => ({
                        title: r.entityName || r.contactPerson || r.inputUrl,
                        url: r.website || r.linkedInUrl || r.facebookUrl || r.inputUrl,
                        sourceUrl: r.sourceUrl || r.inputUrl,
                        category: 'Business Research',
                        verificationStatus: r.businessEmail || r.personalBusinessEmail ? 'verified' : 'extracted',
                        tags: ['linkedin-mail-hunter', r.industry || 'social'].filter(Boolean),
                        details: {
                          businessEmail: r.businessEmail,
                          personalBusinessEmail: r.personalBusinessEmail,
                          phoneNumber: stripPlusPhone(r.phoneNumber || ''),
                          address: r.address,
                        },
                      }))
                    );
                  }}
                  className="ext-extra-save-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" /> Save to Workspace
                </button>
              </div>
            </div>

            {/* Filter bar */}
            <div className="ext-extra-filter-bar flex items-center gap-2">
              <input
                type="search"
                value={socialSearchFilter}
                onChange={(e) => setSocialSearchFilter(e.target.value)}
                placeholder="Filter extracted profiles by name, email, website, or industry..."
                className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>

            {/* Detailed Result Cards */}
            <div className="space-y-4">
              {filteredSocialResults.map((item, idx) => (
                <div
                  key={`${item.inputUrl}-${idx}`}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3 flex-wrap pb-2.5 border-b border-slate-100 dark:border-slate-800">
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {item.entityName || 'Extracted Profile'}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono break-all">
                        {item.inputUrl}
                      </div>
                    </div>
                    {item.allEmails.length > 0 && (
                      <CopyButton
                        getText={() => item.allEmails.join('\n')}
                        label={`Copy ${item.allEmails.length} Email(s)`}
                        onCopied={() => onNotify('Copied profile emails!')}
                      />
                    )}
                  </div>

                  {item.error && (
                    <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">
                      {item.error}
                    </div>
                  )}

                  {item.allEmails.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-sky-50/70 dark:bg-sky-950/20 border border-sky-200/70 dark:border-sky-900/50 space-y-1.5">
                      <div className="text-[11px] font-semibold text-sky-900 dark:text-sky-300">
                        Discovered Public Emails ({item.allEmails.length})
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {item.allEmails.map((em) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => copyText(em, `Copied ${em}`)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white dark:bg-slate-900 border border-sky-200 dark:border-sky-800 font-mono text-[11px] text-slate-800 dark:text-slate-200 hover:border-sky-500 cursor-pointer"
                            title="Click to copy email"
                          >
                            <span>{em}</span>
                            <Copy className="w-3 h-3 text-sky-600" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {LINKEDIN_HUNTER_FIELDS.map((field) => {
                      const rawVal = String(item[field.key] || '').trim();
                      const copyVal = field.isPhone ? stripPlusPhone(rawVal) : rawVal;
                      return (
                        <div
                          key={field.key}
                          className="flex items-start justify-between gap-2 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800/90 bg-slate-50/70 dark:bg-slate-900/40"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-800 dark:text-slate-200">
                              {field.label}{' '}
                              <span className="font-normal text-[10px] text-slate-400">
                                ({field.subtitle})
                              </span>
                            </div>
                            {rawVal ? (
                              field.isUrl ? (
                                <a
                                  href={rawVal}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline break-all mt-0.5"
                                >
                                  <span>{rawVal}</span>
                                  <ExternalLink className="w-3 h-3 shrink-0" />
                                </a>
                              ) : (
                                <div className="text-slate-900 dark:text-slate-100 break-words mt-0.5 font-medium">
                                  {rawVal}
                                </div>
                              )
                            ) : (
                              <div className="text-slate-400 italic mt-0.5">Not exposed publicly</div>
                            )}
                          </div>
                          {rawVal && (
                            <CopyButton
                              getText={() => copyVal}
                              label="Copy"
                              onCopied={() =>
                                onNotify(
                                  field.isPhone
                                    ? `Copied phone: ${copyVal}`
                                    : `Copied ${field.label}`
                                )
                              }
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {item.notes.length > 0 && (
                    <div className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 rounded-lg p-2.5">
                      {item.notes.join(' ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Tool 2: Mail Hunter (Neon Cosmic Theme matching attached design — all features preserved)
  const nicheItemCount = niche
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean).length;
  const cityItemCount = cityLocation
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean).length;
  const totalLeadsCount = mailReport ? filteredMailLeads.length : 0;

  return (
    <div
      className="space-y-4 text-xs rounded-3xl p-3.5 sm:p-5 text-slate-100"
      style={{
        background:
          'radial-gradient(circle at 12% 4%, rgba(14,165,233,0.22), transparent 36%), radial-gradient(circle at 90% 10%, rgba(168,85,247,0.24), transparent 36%), radial-gradient(circle at 50% 96%, rgba(6,182,212,0.16), transparent 42%), linear-gradient(180deg, #04081a 0%, #070d26 52%, #06091f 100%)',
        border: '1px solid rgba(56,189,248,0.24)',
        boxShadow: '0 0 36px rgba(14,165,233,0.14), inset 0 1px 0 rgba(255,255,255,0.06)',
      }}
    >
      {/* Top Neon Header Strip */}
      <div className="flex items-center gap-3 pb-1">
        <div
          className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
          style={{
            background: 'linear-gradient(135deg, rgba(14,165,233,0.35), rgba(139,92,246,0.38))',
            border: '1.5px solid rgba(56,189,248,0.6)',
            boxShadow: '0 0 18px rgba(14,165,233,0.4)',
          }}
        >
          <MailSearch className="w-5 h-5 text-cyan-300" />
        </div>
        <div className="min-w-0 leading-tight">
          <div className="text-lg sm:text-xl font-extrabold tracking-tight">
            <span className="text-white">Mail </span>
            <span
              style={{
                background: 'linear-gradient(90deg, #22d3ee 0%, #38bdf8 100%)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
              }}
            >
              Hunter
            </span>
          </div>
          <div className="text-[11px] font-medium text-cyan-100/75">
            Find &amp; Extract Email Addresses Easily
          </div>
        </div>
      </div>

      {/* Mode Switcher: Basic Mode | AI Mode */}
      <MailHunterNeonModeBar
        toolId={toolId}
        mode={execMode}
        onModeChange={setExecMode}
        settings={activeSettings}
      />

      {/* Main Neon Gradient-Bordered Input Panel */}
      <div
        className="rounded-2xl p-[1.5px]"
        style={{
          background: 'linear-gradient(135deg, rgba(34,211,238,0.85) 0%, rgba(59,130,246,0.75) 45%, rgba(168,85,247,0.85) 100%)',
          boxShadow: '0 0 26px rgba(56,189,248,0.22), 0 0 40px rgba(168,85,247,0.16)',
        }}
      >
        <div
          className="rounded-[15px] p-4 sm:p-5 space-y-4"
          style={{
            background:
              'radial-gradient(circle at 8% 0%, rgba(139,92,246,0.18), transparent 34%), radial-gradient(circle at 96% 100%, rgba(6,182,212,0.15), transparent 36%), linear-gradient(180deg, rgba(6,12,36,0.96) 0%, rgba(8,14,42,0.98) 100%)',
          }}
        >
          {/* Card Header with Target Icon + Thin Neon Cyan Divider */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    background: 'radial-gradient(circle, rgba(168,85,247,0.35), rgba(59,130,246,0.18))',
                    border: '1px solid rgba(168,85,247,0.65)',
                    boxShadow: '0 0 16px rgba(168,85,247,0.45)',
                  }}
                >
                  <Crosshair className="w-5 h-5 text-violet-300" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm sm:text-base font-extrabold text-white leading-snug">
                    Targeted Niche &amp; Personal Email Hunter
                  </div>
                  <div className="text-[11px] text-cyan-200/75 font-medium">
                    (Deep 100+ Page Search)
                  </div>
                </div>
              </div>
            </div>
            <div
              className="h-[2px] w-full rounded-full"
              style={{
                background:
                  'linear-gradient(90deg, rgba(34,211,238,0.85) 0%, rgba(56,189,248,0.95) 55%, rgba(168,85,247,0.5) 100%)',
                boxShadow: '0 0 10px rgba(34,211,238,0.65)',
              }}
            />
          </div>

          {/* Step 1: Niche Name(s) */}
          <div className="space-y-2.5">
            <label className="flex items-center gap-2 text-xs sm:text-[13px] font-bold text-white">
              <span
                className="w-6 h-6 rounded-full inline-flex items-center justify-center text-xs font-extrabold text-white shrink-0"
                style={{
                  background: 'linear-gradient(135deg, #06b6d4 0%, #2563eb 100%)',
                  boxShadow: '0 0 12px rgba(6,182,212,0.6)',
                }}
              >
                1
              </span>
              <span>
                Niche Name(s){' '}
                <span className="font-normal text-slate-300 text-[11px]">
                  (Single or Bulk — one per line, or Niche | City)
                </span>
              </span>
            </label>
            <div className="relative">
              <textarea
                rows={3}
                value={niche}
                onChange={(e) => setNiche(e.target.value)}
                placeholder={'Locksmith\nPlumber | Austin, TX\nDental Clinic'}
                className="w-full px-3.5 py-2.5 pb-7 rounded-xl border border-sky-400/35 bg-[#04091e]/90 text-white placeholder:text-slate-400/80 font-mono text-xs focus:outline-none focus:border-cyan-300 focus:shadow-[0_0_16px_rgba(34,211,238,0.3)] transition"
              />
              <span className="pointer-events-none absolute right-3 bottom-2 text-[11px] font-bold text-cyan-200/80 tabular-nums">
                {nicheItemCount} Items
              </span>
            </div>

            {/* Niche Icon Chips */}
            <div className="flex flex-wrap gap-2 pt-0.5">
              {POPULAR_MAIL_NICHES.slice(0, 8).map((preset) => {
                const lines = niche.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
                const isSelected = lines.some((l) => l.toLowerCase() === preset.toLowerCase());
                const meta = NICHE_CHIP_META[preset];
                const ChipIcon = meta?.icon || Sparkles;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      if (isSelected) {
                        setNiche(lines.filter((l) => l.toLowerCase() !== preset.toLowerCase()).join('\n'));
                      } else {
                        setNiche(lines.length ? `${lines.join('\n')}\n${preset}` : preset);
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold border cursor-pointer transition-all whitespace-nowrap ${
                      isSelected
                        ? 'text-white border-cyan-300 shadow-[0_0_14px_rgba(34,211,238,0.5)]'
                        : 'bg-[#071130]/90 text-slate-100 border-sky-400/35 hover:border-cyan-300/80 hover:bg-[#0b1b49]'
                    }`}
                    style={
                      isSelected
                        ? { background: 'linear-gradient(90deg, #0284c7 0%, #6366f1 100%)' }
                        : undefined
                    }
                  >
                    <ChipIcon className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-white' : meta?.color || 'text-cyan-400'}`} />
                    <span>{preset}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: City / State, Country Name(s) */}
          <div className="space-y-2.5 pt-1">
            <label className="flex items-center gap-2 text-xs sm:text-[13px] font-bold text-white">
              <span
                className="w-6 h-6 rounded-full inline-flex items-center justify-center text-xs font-extrabold text-white shrink-0"
                style={{
                  background: 'linear-gradient(135deg, #06b6d4 0%, #2563eb 100%)',
                  boxShadow: '0 0 12px rgba(6,182,212,0.6)',
                }}
              >
                2
              </span>
              <span>
                City / State, Country Name(s){' '}
                <span className="font-normal text-slate-300 text-[11px]">
                  (Optional, one per line)
                </span>
              </span>
            </label>
            <div className="relative">
              <textarea
                rows={2}
                value={cityLocation}
                onChange={(e) => setCityLocation(e.target.value)}
                placeholder={'New York, United States\nAustin, Texas, USA'}
                className="w-full px-3.5 py-2.5 pb-7 rounded-xl border border-sky-400/35 bg-[#04091e]/90 text-white placeholder:text-slate-400/80 font-mono text-xs focus:outline-none focus:border-cyan-300 focus:shadow-[0_0_16px_rgba(34,211,238,0.3)] transition"
              />
              <span className="pointer-events-none absolute right-3 bottom-2 text-[11px] font-bold text-cyan-200/80 tabular-nums">
                {cityItemCount} Items
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
              <div>
                <label className="block text-[11px] font-semibold text-cyan-100/80 mb-1">
                  Source Platform Scope
                </label>
                <select
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-sky-400/30 bg-[#050c25] text-slate-100 text-xs focus:outline-none focus:border-cyan-300"
                >
                  {SOCIAL_SOURCE_PLATFORMS.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-cyan-100/80 mb-1">
                  Search Depth (Pages)
                </label>
                <select
                  value={targetPages}
                  onChange={(e) => setTargetPages(Number(e.target.value) || 100)}
                  className="w-full px-3 py-2 rounded-xl border border-sky-400/30 bg-[#050c25] text-slate-100 text-xs focus:outline-none focus:border-cyan-300"
                >
                  <option value={50}>50 Search Pages</option>
                  <option value={100}>100 Search Pages (Default)</option>
                  <option value={150}>150 Search Pages</option>
                  <option value={200}>200 Search Pages</option>
                </select>
              </div>
            </div>
          </div>

          {/* Step 3: Email Providers (Preserved, themed cleanly) */}
          <details className="rounded-xl border border-sky-400/25 bg-[#050b24]/75 p-3">
            <summary className="cursor-pointer list-none flex items-center justify-between gap-2 flex-wrap text-xs font-bold text-white">
              <span className="inline-flex items-center gap-2">
                <span
                  className="w-5 h-5 rounded-full inline-flex items-center justify-center text-[10px] font-extrabold text-white shrink-0"
                  style={{
                    background: 'linear-gradient(135deg, #6366f1 0%, #a855f7 100%)',
                    boxShadow: '0 0 10px rgba(139,92,246,0.55)',
                  }}
                >
                  3
                </span>
                Personal Email Providers ({selectedDomains.length} selected)
              </span>
              <span className="text-[10.5px] font-semibold text-cyan-300">Configure ▾</span>
            </summary>

            <div className="space-y-2.5 pt-3">
              <div className="flex items-center justify-end gap-3 text-[11px] flex-wrap">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedDomains(['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'icloud.com'])
                  }
                  className="text-cyan-300 hover:underline cursor-pointer font-semibold"
                >
                  Select Popular
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDomains(PERSONAL_EMAIL_PROVIDERS.map((p) => p.domain))}
                  className="text-sky-300 hover:underline cursor-pointer font-semibold"
                >
                  Select All ({PERSONAL_EMAIL_PROVIDERS.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDomains([])}
                  className="text-rose-400 hover:underline cursor-pointer font-semibold"
                >
                  Uncheck All
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5">
                {PERSONAL_EMAIL_PROVIDERS.map((opt) => {
                  const checked = selectedDomains.includes(opt.domain);
                  return (
                    <label
                      key={opt.domain}
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border cursor-pointer transition-colors ${
                        checked
                          ? 'bg-indigo-950/70 border-cyan-400/70 text-white font-semibold'
                          : 'bg-[#04081d] border-sky-400/20 text-slate-300 hover:border-sky-400/50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleDomain(opt.domain)}
                        className="rounded accent-cyan-400"
                      />
                      <span className="truncate">@{opt.domain}</span>
                    </label>
                  );
                })}
                {selectedDomains
                  .filter((d) => !PERSONAL_EMAIL_PROVIDERS.some((p) => p.domain === d))
                  .map((customDom) => (
                    <label
                      key={customDom}
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border bg-indigo-950/70 border-cyan-400/70 text-white font-semibold cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked
                        onChange={() => toggleDomain(customDom)}
                        className="rounded accent-cyan-400"
                      />
                      <span className="truncate">@{customDom}</span>
                    </label>
                  ))}
              </div>

              <div className="flex items-center gap-2 pt-0.5">
                <input
                  type="text"
                  value={customDomainInput}
                  onChange={(e) => setCustomDomainInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomDomain();
                    }
                  }}
                  placeholder="Add custom provider domain (e.g. me.com, shaw.ca)..."
                  className="flex-1 px-3 py-1.5 rounded-lg border border-sky-400/30 bg-[#04081d] text-white placeholder:text-slate-400 text-xs focus:outline-none focus:border-cyan-300"
                />
                <button
                  type="button"
                  onClick={handleAddCustomDomain}
                  className="px-3 py-1.5 rounded-lg border border-cyan-400/40 bg-[#0b1844] text-cyan-200 font-semibold hover:bg-[#10235e] cursor-pointer whitespace-nowrap"
                >
                  + Add Domain
                </button>
              </div>

              <div className="px-3 py-2 rounded-lg border border-violet-400/30 bg-[#030719] font-mono text-[11px] text-cyan-100/90 break-all">
                <span className="font-bold text-violet-300">Google Search Format:</span> {queryPreview}
              </div>
            </div>
          </details>

          {/* Primary Vibrant Gradient CTA: Start Hunting -> */}
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={handleRunMailHunter}
                className="flex-1 inline-flex items-center justify-center gap-2.5 py-3.5 px-5 rounded-2xl text-sm sm:text-base font-extrabold text-white transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-65 cursor-pointer"
                style={{
                  background: 'linear-gradient(90deg, #00f0d8 0%, #0088ff 48%, #a855f7 82%, #e845f5 100%)',
                  boxShadow: '0 0 26px rgba(0,200,255,0.45), 0 0 34px rgba(192,38,211,0.35)',
                }}
              >
                {loading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin shrink-0" />
                    <span>
                      Scanning ({huntProgress?.scanned ?? 0}/{huntProgress?.total ?? targetPages})...
                    </span>
                  </>
                ) : (
                  <>
                    <Search className="w-5 h-5 shrink-0" />
                    <span>Start Hunting</span>
                    <ArrowRight className="w-5 h-5 shrink-0" />
                  </>
                )}
              </button>
              {loading && (
                <button
                  type="button"
                  onClick={() => {
                    stopHuntRef.current = true;
                  }}
                  className="inline-flex items-center justify-center gap-1.5 py-3.5 px-4 rounded-2xl text-xs font-extrabold border border-rose-400/60 bg-rose-950/60 text-rose-200 hover:bg-rose-900/70 cursor-pointer shrink-0"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Stop</span>
                </button>
              )}
            </div>

            {/* Secondary Row: Clear All | Example Data */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  stopHuntRef.current = true;
                  setNiche('');
                  setCityLocation('');
                  setMailReport(null);
                  setHuntProgress(null);
                  setMailSearchFilter('');
                  setMailDomainFilter('all');
                  setMailPlatformFilter('all');
                  setError('');
                }}
                className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-full text-xs sm:text-[13px] font-bold text-white border border-sky-400/40 bg-[#071030]/90 hover:border-rose-400/70 hover:bg-rose-950/35 transition cursor-pointer"
              >
                <Trash2 className="w-4 h-4 text-slate-200" />
                <span>Clear All</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setNiche('Locksmith\nPlumber | Austin, TX\nDental Clinic');
                  setCityLocation('New York, United States\nAustin, Texas, USA');
                  setError('');
                  onNotify('Example data loaded — tap Start Hunting to run.');
                }}
                className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-full text-xs sm:text-[13px] font-bold text-white border border-sky-400/40 bg-[#071030]/90 hover:border-cyan-300/80 hover:bg-[#0d1c50] transition cursor-pointer"
              >
                <FileText className="w-4 h-4 text-cyan-200" />
                <span>Example Data</span>
              </button>
            </div>
          </div>

          {loading && huntProgress && (
            <ToolProgressBar
              percent={Math.round((huntProgress.scanned / Math.max(1, huntProgress.total)) * 100)}
              label={`Scanned ${huntProgress.scanned} / ${huntProgress.total} Search Pages · ${huntProgress.sources} Sources Checked · ${mailReport?.leads.length ?? 0} Emails Found`}
              active={loading}
              tone="violet"
            />
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-950/60 border border-rose-400/50 text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Results Panel (matches neon gradient-rimmed Results box) */}
      <div
        className="rounded-2xl p-[1.5px]"
        style={{
          background: 'linear-gradient(135deg, rgba(34,211,238,0.8) 0%, rgba(59,130,246,0.65) 50%, rgba(192,38,211,0.75) 100%)',
          boxShadow: '0 0 24px rgba(14,165,233,0.18), 0 0 32px rgba(168,85,247,0.14)',
        }}
      >
        <div
          className="rounded-[15px] p-4 sm:p-5 space-y-3.5"
          style={{
            background:
              'radial-gradient(circle at 12% 100%, rgba(56,189,248,0.14), transparent 36%), radial-gradient(circle at 92% 0%, rgba(168,85,247,0.16), transparent 38%), linear-gradient(180deg, rgba(6,12,36,0.96) 0%, rgba(6,10,30,0.98) 100%)',
          }}
        >
          {/* Results Header */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="inline-flex items-center gap-2.5">
              <div
                className="w-8 h-8 rounded-full inline-flex items-center justify-center shrink-0"
                style={{
                  background: 'linear-gradient(135deg, #2563eb 0%, #6366f1 100%)',
                  boxShadow: '0 0 12px rgba(59,130,246,0.5)',
                }}
              >
                <BarChart3 className="w-4 h-4 text-white" />
              </div>
              <span className="text-base font-extrabold text-white tracking-tight">Results</span>
            </div>
            <div
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-cyan-400/50 text-cyan-200 font-bold text-xs tabular-nums"
              style={{
                background: 'rgba(6,24,62,0.85)',
                boxShadow: '0 0 14px rgba(6,182,212,0.25)',
              }}
            >
              <Database className="w-3.5 h-3.5 text-cyan-300" />
              <span>Total: {totalLeadsCount} Records</span>
            </div>
          </div>

          {!mailReport || mailReport.leads.length === 0 ? (
            <div className="rounded-xl border border-sky-400/25 bg-[#050b24]/70 px-4 py-6 sm:px-6 sm:py-7 flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-7 text-center sm:text-left">
              <NeonEmptyEnvelopeGraphic />
              <div className="space-y-1">
                <div className="text-base sm:text-lg font-extrabold text-white">No Results Yet</div>
                <div className="text-xs text-cyan-100/75">
                  Start hunting to find email addresses
                </div>
                {mailReport && mailReport.warnings.length > 0 && (
                  <div className="text-[11px] text-amber-300 pt-1">
                    {mailReport.warnings.join(' ')}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {mailReport.warnings.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-950/50 border border-amber-400/40 text-amber-200">
                  {mailReport.warnings.join(' ')}
                </div>
              )}

              {/* Action Toolbar */}
              <div className="flex items-center justify-between gap-2 flex-wrap p-3 rounded-xl border border-sky-400/25 bg-[#04091e]/80">
                <div className="font-semibold text-cyan-100 tabular-nums">
                  Showing {filteredMailLeads.length} of {mailReport.leads.length} Email Lead(s) ·{' '}
                  {mailReport.pagesScanned
                    ? `${mailReport.pagesScanned}/${mailReport.totalPlannedPages || mailReport.pagesScanned} Pages · `
                    : ''}
                  {mailReport.sourcesChecked} Sources Checked
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={async () => {
                      const emails = filteredMailLeads.map((l) => l.email);
                      if (!emails.length) {
                        onNotify('No emails to copy.');
                        return;
                      }
                      await copyText(emails.join('\n'), `Copied ${emails.length} email(s)!`);
                      setCopiedAllHunterEmails(true);
                      setTimeout(() => setCopiedAllHunterEmails(false), 1800);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white hover:brightness-110 cursor-pointer"
                  >
                    {copiedAllHunterEmails ? <Check className="w-3.5 h-3.5" /> : <Mail className="w-3.5 h-3.5" />}
                    {copiedAllHunterEmails ? 'Copied All Emails!' : 'Copy All Emails'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (!filteredMailLeads.length) {
                        onNotify('No rows to copy for Excel.');
                        return;
                      }
                      const tsv = toExcelTsv(
                        ['Email', 'City', 'Niche'],
                        filteredMailLeads.map((l) => [l.email, l.city, l.niche])
                      );
                      copyText(tsv, 'Copied Email, City & Niche columns for Excel!');
                    }}
                    className="ext-extra-excel-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold bg-emerald-600 text-white hover:bg-emerald-500 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copy for Excel (Email · City · Niche)
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const esc = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
                      const csv = [
                        'Email,City,Niche,Domain,Business,Source URL',
                        ...filteredMailLeads.map((l) =>
                          [l.email, l.city, l.niche, l.domain, l.businessName, l.sourceUrl].map(esc).join(',')
                        ),
                      ].join('\n');
                      triggerFileDownload('mail-hunter-leads.csv', csv, 'text/csv');
                    }}
                    className="ext-extra-export-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-sky-400/40 bg-[#08153b] text-cyan-100 hover:border-cyan-300 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> CSV
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      if (!filteredMailLeads.length) return;
                      await onSaveRecords(
                        filteredMailLeads.map((l) => ({
                          title: `${l.email} (${l.niche})`,
                          url: l.sourceUrl,
                          sourceUrl: l.sourceUrl,
                          category: 'Business Research',
                          verificationStatus: 'verified',
                          tags: ['mail-hunter', l.niche, l.city, l.domain],
                          details: {
                            email: l.email,
                            businessName: l.businessName,
                            city: l.city,
                            niche: l.niche,
                          },
                        }))
                      );
                    }}
                    className="ext-extra-save-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold bg-gradient-to-r from-cyan-600 to-blue-600 text-white hover:brightness-110 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" /> Save to Workspace
                  </button>
                </div>
              </div>

              {/* Filter bar */}
              <div className="ext-extra-filter-bar flex flex-col sm:flex-row gap-2">
                <input
                  type="search"
                  value={mailSearchFilter}
                  onChange={(e) => setMailSearchFilter(e.target.value)}
                  placeholder="Filter emails, businesses, city, snippet, or URLs..."
                  className="flex-1 px-3 py-2 rounded-lg border border-sky-400/30 bg-[#04091e] text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-300"
                />
                <select
                  value={mailDomainFilter}
                  onChange={(e) => setMailDomainFilter(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-sky-400/30 bg-[#04091e] text-slate-100"
                >
                  <option value="all">All Email Providers</option>
                  {Array.from(new Set(mailReport.leads.map((l) => l.domain))).sort().map((d) => (
                    <option key={d} value={d}>
                      @{d}
                    </option>
                  ))}
                </select>
                <select
                  value={mailPlatformFilter}
                  onChange={(e) => setMailPlatformFilter(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-sky-400/30 bg-[#04091e] text-slate-100"
                >
                  <option value="all">All Sources</option>
                  {Array.from(new Set(mailReport.leads.map((l) => l.platform))).sort().map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                {(mailSearchFilter || mailDomainFilter !== 'all' || mailPlatformFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setMailSearchFilter('');
                      setMailDomainFilter('all');
                      setMailPlatformFilter('all');
                    }}
                    className="px-3 py-2 rounded-lg border border-sky-400/35 bg-[#08153b] text-cyan-200 hover:border-cyan-300 cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>

              {/* Results Table */}
              {filteredMailLeads.length > 0 && (
                <div className="overflow-x-auto rounded-xl border border-sky-400/25 bg-[#030719]">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#09153c] border-b border-sky-400/25 text-[11px] text-cyan-200">
                        <th className="py-2.5 px-3">#</th>
                        <th className="py-2.5 px-3">Email</th>
                        <th className="py-2.5 px-3">City</th>
                        <th className="py-2.5 px-3">Niche</th>
                        <th className="py-2.5 px-3">Business / Source</th>
                        <th className="py-2.5 px-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sky-400/15">
                      {filteredMailLeads.map((lead, idx) => (
                        <tr key={lead.email} className="hover:bg-sky-950/35">
                          <td className="py-2 px-3 text-slate-400 tabular-nums">{idx + 1}</td>
                          <td className="py-2 px-3 font-mono font-semibold text-cyan-300">
                            {lead.email}
                          </td>
                          <td className="py-2 px-3 text-slate-200">{lead.city}</td>
                          <td className="py-2 px-3 text-slate-200">{lead.niche}</td>
                          <td className="py-2 px-3 max-w-xs">
                            <div className="truncate font-medium text-white">
                              {lead.businessName}
                            </div>
                            <a
                              href={lead.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] text-sky-400 hover:underline truncate block"
                            >
                              {lead.platform} · {lead.sourceUrl}
                            </a>
                          </td>
                          <td className="py-2 px-3 text-right">
                            <CopyButton
                              getText={() => lead.email}
                              label="Copy"
                              onCopied={() => onNotify(`Copied ${lead.email}`)}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
