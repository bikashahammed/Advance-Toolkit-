import React, { useEffect, useRef, useState } from 'react';
import {
  Search,
  Copy,
  Check,
  ExternalLink,
  Download,
  Save,
  Trash2,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  Building2,
} from 'lucide-react';
import {
  BIZ_FIELD_DEFS,
  BizExtractionResult,
  parseBizBulkUrls,
  formatBizBulkCopyAllText,
  formatBizBulkEmailsCopyText,
  formatBizBulkSocialsCopyText,
  formatBizBulkCsvExport,
  formatBizBulkTxtExport,
  stripPlusPhone,
} from '../lib/businessExtractor';
import { triggerFileDownload } from '../lib/processors';
import { loadSettings } from '../lib/storage';
import { ToolkitSettings, WorkspaceRecord } from '../types/toolkit';
import {
  AiModeToolWorkspace,
  ToolExecutionColumnMode,
  ToolModeColumnsBar,
} from './AiModePanel';
import { ToolNavButtons } from './tools/ToolNavHeader';
import { ToolProgressBar } from './tools/ToolProgressBar';

const BIZ_SESSION_STORAGE_KEY = 'advance_toolkit_biz_extractor_session';

type ExtractStatus =
  | 'IDLE'
  | 'ANALYZING WEBSITE'
  | 'READING BUSINESS INFORMATION'
  | 'EXTRACTING CONTACT DETAILS'
  | 'FINDING SOCIAL PROFILES'
  | 'VERIFYING SOURCES'
  | 'COMPLETED'
  | 'ERROR';

interface PersistedBizSession {
  url: string;
  result: BizExtractionResult | null;
  bulkResults?: BizExtractionResult[];
  status: ExtractStatus;
  error: string;
}

interface BusinessInfoExtractorViewProps {
  settings?: ToolkitSettings;
  onSaveRecords: (items: Array<Partial<WorkspaceRecord> & { title: string }>) => Promise<void>;
  onRecordRun: (toolId: string, summary: string, duplicatesDelta?: number) => Promise<void>;
  onNotify: (msg: string) => void;
  onClose?: () => void;
  onBackToTools?: () => void;
  onOpenSettings?: () => void;
  guardRun: <T>(toolId: string, fn: () => Promise<T>) => Promise<T>;
}

function readStoredSession(): PersistedBizSession {
  try {
    const raw = localStorage.getItem(BIZ_SESSION_STORAGE_KEY);
    if (!raw) return { url: '', result: null, bulkResults: [], status: 'IDLE', error: '' };
    const parsed = JSON.parse(raw) as Partial<PersistedBizSession>;
    const bulkResults = Array.isArray(parsed.bulkResults) ? parsed.bulkResults : parsed.result ? [parsed.result] : [];
    return {
      url: typeof parsed.url === 'string' ? parsed.url : '',
      result: parsed.result || bulkResults[0] || null,
      bulkResults,
      status: parsed.result || bulkResults.length > 0 ? 'COMPLETED' : 'IDLE',
      error: typeof parsed.error === 'string' ? parsed.error : '',
    };
  } catch {
    return { url: '', result: null, bulkResults: [], status: 'IDLE', error: '' };
  }
}

export function BusinessInfoExtractorView({
  settings,
  onSaveRecords,
  onRecordRun,
  onNotify,
  onClose,
  onBackToTools,
  onOpenSettings,
  guardRun,
}: BusinessInfoExtractorViewProps) {
  const activeSettings = settings || loadSettings();
  const [execMode, setExecMode] = useState<ToolExecutionColumnMode>('basic');
  const initial = readStoredSession();
  const [urlInput, setUrlInput] = useState(initial.url);
  const [result, setResult] = useState<BizExtractionResult | null>(initial.result);
  const [bulkResults, setBulkResults] = useState<BizExtractionResult[]>(initial.bulkResults || []);
  const [status, setStatus] = useState<ExtractStatus>(initial.status);
  const [statusDetail, setStatusDetail] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [errorMsg, setErrorMsg] = useState(initial.error);
  const [isRunning, setIsRunning] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const runningRef = useRef<boolean>(false);

  useEffect(() => {
    try {
      const payload: PersistedBizSession = {
        url: urlInput,
        result,
        bulkResults,
        status: result || bulkResults.length > 0 ? 'COMPLETED' : status === 'ERROR' ? 'ERROR' : 'IDLE',
        error: errorMsg,
      };
      localStorage.setItem(BIZ_SESSION_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota issues
    }
  }, [urlInput, result, bulkResults, status, errorMsg]);

  const parsedInputs = urlInput.trim() ? parseBizBulkUrls(urlInput, 45) : [];
  const validInputs = parsedInputs.filter((p) => p.valid);
  const inputInfo = parsedInputs.length === 1 ? parsedInputs[0] : null;

  const copyWithFeedback = async (id: string, text: string, label: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(id);
      setTimeout(() => setCopiedKey((prev) => (prev === id ? null : prev)), 1600);
      onNotify(`${label} copied (Excel 2-column format ready).`);
    } catch {
      onNotify('Clipboard access denied by browser.');
    }
  };

  const handleExtract = async () => {
    const candidates = parseBizBulkUrls(urlInput, 45).filter((c) => c.valid);
    if (candidates.length === 0) {
      setStatus('ERROR');
      setErrorMsg('Please enter one or more valid Company Website URLs or Google Maps Business URLs (one per line).');
      return;
    }

    if (runningRef.current) return;
    runningRef.current = true;

    setIsRunning(true);
    setErrorMsg('');
    setStatusDetail('');
    setProgressPct(candidates.length === 1 ? 15 : Math.max(5, Math.round((0.5 / candidates.length) * 100)));
    setStatus(
      candidates[0].type === 'website'
        ? 'ANALYZING WEBSITE'
        : 'READING BUSINESS INFORMATION'
    );

    const stepTimers: number[] = [];
    if (candidates.length === 1) {
      stepTimers.push(
        window.setTimeout(() => { setStatus('EXTRACTING CONTACT DETAILS'); setProgressPct(45); }, 550),
        window.setTimeout(() => { setStatus('FINDING SOCIAL PROFILES'); setProgressPct(72); }, 1150),
        window.setTimeout(() => { setStatus('VERIFYING SOURCES'); setProgressPct(88); }, 1850)
      );
    }

    try {
      const collected: BizExtractionResult[] = [];
      const failedUrls: string[] = [];

      await guardRun('business-info-extractor', async () => {
        for (let i = 0; i < candidates.length; i++) {
          const item = candidates[i];
          if (candidates.length > 1) {
            setStatus('EXTRACTING CONTACT DETAILS');
            setStatusDetail(`Extracting ${i + 1} of ${candidates.length}: ${item.normalizedUrl}`);
            setProgressPct(Math.round((i / candidates.length) * 100));
          }
          try {
            const res = await fetch('/api/business-extract', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ url: item.normalizedUrl }),
            });
            const data = await res.json();
            if (!res.ok || !data.ok) {
              throw new Error(data.error || `HTTP ${res.status} while analyzing URL.`);
            }
            const extracted = (data.result || data.data) as BizExtractionResult;
            collected.push(extracted);
            setResult(collected[0]);
            setBulkResults([...collected]);
          } catch (itemErr) {
            if (candidates.length === 1) throw itemErr;
            failedUrls.push(`${item.normalizedUrl} (${itemErr instanceof Error ? itemErr.message : 'failed'})`);
          }
        }
      });

      if (collected.length === 0) {
        throw new Error('Unable to extract business information from any provided URL.');
      }

      setProgressPct(100);
      setStatusDetail('');
      setResult(collected[0]);
      setBulkResults(collected);
      setStatus('COMPLETED');
      if (failedUrls.length > 0) {
        setErrorMsg(`Skipped ${failedUrls.length} URL(s): ${failedUrls.slice(0, 3).join('; ')}`);
      }

      if (activeSettings.automation?.autoSaveResults) {
        void onSaveRecords(
          collected.map((ext) => {
            const f = ext.fields;
            return {
              title: f.companyName.found ? f.companyName.value : ext.inputUrl,
              url: f.officialWebsite.found ? f.officialWebsite.value : ext.inputUrl,
              category: 'Business Research',
              toolId: 'business-info-extractor',
              sourceUrl: ext.inputUrl,
              tags: ['business-info-extractor', 'auto-saved'],
              verificationStatus: f.officialWebsite.verified || f.companyName.verified ? 'verified' : 'unverified',
            };
          })
        ).catch(() => {});
      }

      if (collected.length === 1) {
        const foundCountSingle = BIZ_FIELD_DEFS.filter((d) => collected[0].fields[d.key]?.found).length;
        await onRecordRun(
          'business-info-extractor',
          `Extracted ${foundCountSingle}/11 fields from ${candidates[0].normalizedUrl}`
        );
        onNotify(`Completed: found ${foundCountSingle} of 11 fields.`);
      } else {
        await onRecordRun(
          'business-info-extractor',
          `Bulk extracted ${collected.length} of ${candidates.length} business URLs`
        );
        onNotify(`Bulk completed: extracted ${collected.length} business profiles.`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to extract business information.';
      setProgressPct(0);
      setStatusDetail('');
      setStatus('ERROR');
      setErrorMsg(msg);
      onNotify(msg);
    } finally {
      stepTimers.forEach((id) => window.clearTimeout(id));
      runningRef.current = false;
      setIsRunning(false);
    }
  };

  const activeResults = bulkResults.length > 0 ? bulkResults : result ? [result] : [];
  const isBulkView = activeResults.length > 1;

  const handleCopyAllInfo = () => {
    if (activeResults.length === 0) return;
    copyWithFeedback(
      'all-info',
      formatBizBulkCopyAllText(activeResults),
      isBulkView ? `All ${activeResults.length} business rows` : 'All business information'
    );
  };

  const handleCopyAllEmails = () => {
    if (activeResults.length === 0) return;
    const text = formatBizBulkEmailsCopyText(activeResults);
    if (!text) {
      onNotify('No verified public emails found to copy.');
      return;
    }
    copyWithFeedback('all-emails', text, 'All emails');
  };

  const handleCopyAllSocials = () => {
    if (activeResults.length === 0) return;
    const text = formatBizBulkSocialsCopyText(activeResults);
    if (!text) {
      onNotify('No social profile links found to copy.');
      return;
    }
    copyWithFeedback('all-socials', text, 'All social profile links');
  };

  const handleSaveToWorkspace = async () => {
    if (activeResults.length === 0) return;
    await onSaveRecords(
      activeResults.map((res) => {
        const f = res.fields;
        return {
          title: f.companyName.found ? f.companyName.value : res.inputUrl,
          url: f.officialWebsite.found ? f.officialWebsite.value : res.inputUrl,
          category: 'Business Research',
          toolId: 'business-info-extractor',
          sourceUrl: res.inputUrl,
          tags: ['business-info-extractor'],
          verificationStatus: f.officialWebsite.verified || f.companyName.verified ? 'verified' : 'unverified',
          details: {
            address: f.businessAddress.value,
            phone: f.phoneNumber.value,
            businessEmail: f.businessEmail.value,
            professionalEmail: f.professionalEmail.value,
            businessLinkedIn: f.businessLinkedIn.value,
            professionalLinkedIn: f.professionalLinkedIn.value,
            facebook: f.facebook.value,
            instagram: f.instagram.value,
            twitterX: f.twitterX.value,
          },
        };
      })
    );
  };

  const handleClearData = () => {
    setUrlInput('');
    setResult(null);
    setBulkResults([]);
    setProgressPct(0);
    setStatus('IDLE');
    setStatusDetail('');
    setErrorMsg('');
    try {
      localStorage.removeItem(BIZ_SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
    onNotify('Cleared input and extracted data.');
  };

  const foundCount = result
    ? BIZ_FIELD_DEFS.filter((d) => result.fields[d.key]?.found).length
    : 0;

  return (
    <section className="w-full">
      {/* Single Main Dark-Navy Container */}
      <div className="bg-[#0B1120] border border-slate-800 rounded-2xl p-6 sm:p-8 text-slate-100 shadow-xl space-y-6">
        {/* Module Header */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-800/90">
          <div className="flex items-start gap-3.5 min-w-0">
            <div
              className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center shrink-0 border border-white/25"
              style={{
                background: 'linear-gradient(135deg, #4f46e5 0%, #06b6d4 52%, #ec4899 100%)',
                boxShadow: '0 10px 28px -4px rgba(99, 102, 241, 0.62), inset 0 1px 1px rgba(255,255,255,0.45)',
              }}
            >
              <Building2 className="w-7 h-7 text-white drop-shadow" />
            </div>
            <div className="space-y-1 min-w-0">
              <div className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                Advance Toolkit · Integrated Module
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
                Business <span className="bg-gradient-to-r from-cyan-300 via-sky-300 to-fuchsia-300 bg-clip-text text-transparent">info</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
                Extract Business Details, Contact Information, and Social Media Profiles from Website and Google Maps URLs.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-start flex-wrap">
            <ToolNavButtons onBackHome={onClose} onBackToTools={onBackToTools} compact />
          </div>
        </div>

        <ToolModeColumnsBar
          toolId="business-info-extractor"
          mode={execMode}
          onModeChange={setExecMode}
          settings={activeSettings}
        />

        {(isRunning || progressPct > 0) && status !== 'IDLE' && (
          <ToolProgressBar
            percent={isRunning ? progressPct : status === 'COMPLETED' ? 100 : progressPct}
            label={
              status === 'COMPLETED'
                ? isBulkView
                  ? `Completed — Extracted ${activeResults.length} business profile(s)`
                  : `Completed — Found ${foundCount}/11 fields`
                : statusDetail || status
            }
            active={isRunning}
            tone={status === 'COMPLETED' ? 'emerald' : 'blue'}
          />
        )}

        {execMode === 'ai' ? (
          <AiModeToolWorkspace
            toolId="business-info-extractor"
            settings={activeSettings}
            initialQuery={urlInput}
            onSaveRecords={onSaveRecords}
            onRecordRun={(summary, delta) => onRecordRun('business-info-extractor', summary, delta)}
            onNotify={onNotify}
            onOpenSettings={onOpenSettings}
            guardRun={(fn) => guardRun('business-info-extractor', fn)}
          />
        ) : (
          <>
        {/* Input Section with Compact Clear Data Button Above Box */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-3 flex-wrap">
              <label
                htmlFor="web-biz-extractor-url"
                className="text-xs sm:text-sm font-semibold text-slate-200"
              >
                Website or Google Maps Business URL(s) (Single or Bulk — one per line)
              </label>
              <span
                className={`text-xs font-medium ${
                  parsedInputs.length === 0
                    ? 'text-slate-400'
                    : validInputs.length > 0
                    ? 'text-emerald-400'
                    : 'text-rose-400'
                }`}
              >
                {parsedInputs.length === 0
                  ? 'Auto-detects Website & Google Maps URLs'
                  : parsedInputs.length > 1
                  ? `Bulk Mode: ${validInputs.length}/${parsedInputs.length} valid URL(s)`
                  : inputInfo?.valid
                  ? inputInfo.label
                  : 'Invalid URL Format'}
              </span>
            </div>

            <button
              type="button"
              onClick={handleClearData}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-700 bg-[#0F172A] text-[11px] font-bold text-rose-400 hover:bg-rose-950/50 hover:border-rose-600/60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3 h-3" />
              Clear Data
            </button>
          </div>

          <textarea
            id="web-biz-extractor-url"
            rows={4}
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder={"Paste one or multiple company websites / Google Maps links (one per line):\nhttps://example.com\nhttps://stripe.com"}
            className="w-full px-4 py-3 rounded-xl bg-[#060A14] border border-slate-700/90 text-sm text-white font-mono placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30 transition-all"
          />

          <button
            type="button"
            disabled={isRunning}
            onClick={handleExtract}
            className="w-full py-3.5 px-5 rounded-xl text-sm font-bold tracking-wide text-white bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 hover:from-blue-500 hover:via-indigo-500 hover:to-purple-500 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2.5 shadow-lg shadow-indigo-950/50 transition-all cursor-pointer"
          >
            <Search className="w-4 h-4" />
            {isRunning ? `${statusDetail || status}...` : 'EXTRACT BUSINESS INFORMATION'}
          </button>
        </div>

        {/* Error & Warnings */}
        {(errorMsg || (!isBulkView && result && result.warnings.length > 0)) && (
          <div className="rounded-xl bg-amber-950/40 border border-amber-700/60 px-4 py-3 text-xs text-amber-200 space-y-1">
            {errorMsg && (
              <div className="flex items-start gap-2 text-rose-300 font-medium">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}
            {!isBulkView &&
              result?.warnings.map((w, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-400" />
                  <span>{w}</span>
                </div>
              ))}
          </div>
        )}

        {/* Copy & Export Toolbar */}
        {activeResults.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleCopyAllInfo}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold text-white bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 cursor-pointer"
            >
              {copiedKey === 'all-info' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              COPY ALL INFORMATION
            </button>
            <button
              type="button"
              onClick={handleCopyAllEmails}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-white bg-teal-600 hover:bg-teal-500 cursor-pointer"
            >
              {copiedKey === 'all-emails' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              COPY ALL EMAILS
            </button>
            <button
              type="button"
              onClick={handleCopyAllSocials}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 cursor-pointer"
            >
              {copiedKey === 'all-socials' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              COPY ALL SOCIAL LINKS
            </button>
            <button
              type="button"
              onClick={() => triggerFileDownload('business-info-extract.csv', formatBizBulkCsvExport(activeResults), 'text/csv;charset=utf-8')}
              className="ext-extra-export-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-cyan-700/70 bg-cyan-950/50 text-cyan-200 hover:bg-cyan-900/60 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export as CSV
            </button>
            <button
              type="button"
              onClick={() => triggerFileDownload('business-info-extract.txt', formatBizBulkTxtExport(activeResults), 'text/plain;charset=utf-8')}
              className="ext-extra-export-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-amber-700/70 bg-amber-950/50 text-amber-200 hover:bg-amber-900/60 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export as TXT
            </button>
            <button
              type="button"
              onClick={handleSaveToWorkspace}
              className="ext-extra-save-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-blue-700/70 bg-blue-950/50 text-blue-200 hover:bg-blue-900/60 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Save to Workspace
            </button>
          </div>
        )}

        {/* Single 11-Field Card View OR Bulk Horizontal 11-Column Table */}
        {isBulkView ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-[13px] text-slate-300">
              <span className="font-semibold tabular-nums">
                Bulk Results: {activeResults.length} business profile(s)
              </span>
              <span className="text-slate-400">Excel-ready 11-column sheet</span>
            </div>
            <div className="border border-slate-700/80 rounded-2xl bg-[#070C18] overflow-auto max-h-[36rem] shadow-lg shadow-slate-950/50">
              <table className="w-full text-left text-[13px] leading-relaxed border-collapse">
                <thead className="sticky top-0 z-20 bg-slate-900/95 backdrop-blur-sm text-[11.5px] font-bold uppercase tracking-wider text-cyan-200 border-b border-slate-700/90">
                  <tr>
                    <th className="sticky left-0 z-30 bg-slate-900 py-3.5 px-3.5 text-center w-12 border-r border-slate-800/90">#</th>
                    {BIZ_FIELD_DEFS.map((def) => (
                      <th
                        key={def.key}
                        className={`py-3.5 px-4 whitespace-nowrap border-r border-slate-800/60 last:border-r-0 ${
                          def.key === 'companyName' || def.key === 'businessAddress'
                            ? 'min-w-[200px]'
                            : def.isUrl || def.key === 'businessEmail' || def.key === 'professionalEmail'
                              ? 'min-w-[210px]'
                              : 'min-w-[155px]'
                        }`}
                      >
                        {def.copyLabel}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {activeResults.map((resItem, rIdx) => (
                    <tr
                      key={`${resItem.inputUrl}-${rIdx}`}
                      className="odd:bg-[#070C18] even:bg-slate-900/35 hover:bg-indigo-950/30 transition-colors align-top"
                    >
                      <td className="sticky left-0 z-10 bg-inherit py-3.5 px-3.5 text-center font-mono text-xs font-semibold text-slate-400 border-r border-slate-800/90">
                        {rIdx + 1}
                      </td>
                      {BIZ_FIELD_DEFS.map((def) => {
                        const entry = resItem.fields[def.key];
                        const val = entry?.found ? entry.value : 'Not Found';
                        const isEmailField = def.key === 'businessEmail' || def.key === 'professionalEmail';
                        return (
                          <td
                            key={def.key}
                            className={`py-3.5 px-4 max-w-[300px] border-r border-slate-800/40 last:border-r-0 ${
                              def.isUrl || isEmailField ? 'break-all' : 'break-words'
                            }`}
                          >
                            {entry?.found && def.isUrl && /^https?:\/\//i.test(val) ? (
                              <a
                                href={val}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-sky-300 hover:text-cyan-200 hover:underline inline-flex items-start gap-1.5 font-medium"
                              >
                                <span className="break-all">{val}</span>
                                <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-1 opacity-80" />
                              </a>
                            ) : (
                              <span
                                className={
                                  entry?.found
                                    ? def.key === 'companyName'
                                      ? 'text-white font-semibold text-[13.5px]'
                                      : 'text-slate-100 font-normal'
                                    : 'text-slate-500/90 italic text-xs'
                                }
                              >
                                {val}
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : result ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-[13px] text-slate-300">
              <span className="font-semibold tabular-nums">
                {foundCount} of {BIZ_FIELD_DEFS.length} fields found
              </span>
              {result.scannedPages.length > 0 && (
                <span className="text-slate-400 tabular-nums">
                  {result.scannedPages.length} public page(s) inspected
                </span>
              )}
            </div>

            <div className="divide-y divide-slate-800/80 border border-slate-700/80 rounded-2xl bg-[#070C18] overflow-hidden shadow-lg shadow-slate-950/50">
              {BIZ_FIELD_DEFS.map((def, rowIdx) => {
                const entry = result.fields[def.key];
                const isFound = Boolean(entry?.found);
                const isEmailField = def.key === 'businessEmail' || def.key === 'professionalEmail';
                return (
                  <div
                    key={def.key}
                    className={`px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors hover:bg-indigo-950/30 ${
                      rowIdx % 2 === 1 ? 'bg-slate-900/30' : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className="text-[11.5px] font-bold uppercase tracking-wider text-cyan-300/85">
                          {def.label}
                        </span>
                        {isFound && entry.verified && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Verified
                          </span>
                        )}
                        {isFound && !entry.verified && (
                          <span className="text-[11px] font-semibold text-amber-400">
                            Public Match
                          </span>
                        )}
                      </div>

                      <div
                        className={`text-[14.5px] sm:text-[15px] leading-6 ${
                          def.isUrl || isEmailField ? 'break-all' : 'break-words'
                        } ${isFound ? (def.key === 'companyName' ? 'text-white font-bold' : 'text-slate-100 font-medium') : 'text-slate-500 italic text-sm'}`}
                      >
                        {isFound ? entry.value : 'Not Found'}
                      </div>

                      {isFound && (entry.sourceLabel || entry.sourceUrl) && (
                        <div className="text-[12px] leading-5 text-slate-400 flex items-center gap-1.5 flex-wrap">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span>
                            Source: {entry.sourceLabel || 'Public Record'}
                          </span>
                          {entry.sourceUrl && (
                            <a
                              href={entry.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-sky-300 hover:underline inline-flex items-center gap-1 truncate max-w-xs sm:max-w-md"
                            >
                              {entry.sourceUrl}
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isFound && def.isUrl && (
                        <a
                          href={entry.value}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-700 text-slate-200 hover:bg-slate-800 transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Open Link
                        </a>
                      )}
                      {isFound && (
                        <button
                          type="button"
                          onClick={() => {
                            const shouldStrip = document.documentElement.dataset.stripPlusPhone !== 'false';
                            const copyVal = def.key === 'phoneNumber' && shouldStrip ? stripPlusPhone(entry.value) : entry.value;
                            copyWithFeedback(def.key, `${def.copyLabel}\t${copyVal}`, def.label);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-indigo-700/70 bg-indigo-950/60 text-indigo-200 hover:bg-indigo-900/70 transition-colors cursor-pointer"
                        >
                          {copiedKey === def.key ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          {copiedKey === def.key ? 'Copied' : 'Copy'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-800 bg-[#070C18] p-6 text-center space-y-1.5">
            <div className="text-xs font-semibold text-slate-300">
              Ready for Structured Business Extraction
            </div>
            <p className="text-xs text-slate-500 max-w-lg mx-auto">
              Paste a Company Website URL or Google Maps Business URL above and click EXTRACT BUSINESS INFORMATION to extract all 11 fields. Copying outputs Name and Value/Link in separate columns for Excel.
            </p>
          </div>
        )}
          </>
        )}

        {/* Module Attribution Footer */}
        <div className="pt-3 border-t border-slate-800/90 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>Business info · Advance Toolkit</span>
          <span>Copyright © 2026 Bikash Ahammed</span>
        </div>
      </div>
    </section>
  );
}
