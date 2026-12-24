import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  MailCheck,
  Pause,
  Play,
  RefreshCw,
  Save,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Copy,
  X,
} from 'lucide-react';
import {
  DEFAULT_DISPOSABLE_DOMAINS,
  EmailVerificationResult,
  EmailVerificationStatus,
  getEmailVerifierDemoList,
  parseBulkEmailInputs,
} from '../../lib/emailVerifier';
import { toExcelTsv } from '../../lib/processors';
import { buildCsvString, downloadXlsxFile } from '../../lib/xlsxExporter';
import { getEffectiveBatchSize, getEffectiveConcurrency, loadSettings } from '../../lib/storage';
import { WorkspaceRecord } from '../../types/toolkit';
import { ToolNavButtons } from './ToolNavHeader';

interface EmailVerifierToolViewProps {
  onSaveRecords: (items: Array<Partial<WorkspaceRecord> & { title: string }>) => Promise<void>;
  onRecordRun: (toolId: string, summary: string, duplicatesDelta?: number) => Promise<void>;
  onNotify: (msg: string) => void;
  onBackToTools: () => void;
  guardRun: <T>(toolId: string, fn: () => Promise<T>) => Promise<T>;
}

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function statusBadgeClass(st: EmailVerificationStatus) {
  switch (st) {
    case 'VALID':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50';
    case 'INVALID':
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/50';
    case 'RISKY':
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/50';
    case 'CATCH-ALL':
      return 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/40 dark:text-cyan-300 dark:border-cyan-800/50';
    case 'UNKNOWN':
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
    case 'UNVERIFIABLE':
    default:
      return 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800/50';
  }
}

export function EmailVerifierToolView({
  onSaveRecords,
  onRecordRun,
  onNotify,
  onBackToTools,
  guardRun,
}: EmailVerifierToolViewProps) {
  const toolId = 'email-verification-tool';

  const [bulkText, setBulkText] = useState('');
  const [customDisposables, setCustomDisposables] = useState<string[]>(() => {
    try {
      const s = JSON.parse(localStorage.getItem('atk_custom_disposables') || '[]');
      return Array.isArray(s) ? s : [];
    } catch {
      return [];
    }
  });
  const [newDispInput, setNewDispInput] = useState('');

  const [results, setResults] = useState<EmailVerificationResult[]>([]);
  const [totalQueued, setTotalQueued] = useState(0);
  const [dupCount, setDupCount] = useState(0);
  const [selectedEmails, setSelectedEmails] = useState<Set<string>>(new Set());

  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [startedAt, setStartedAt] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 25;

  const pausedRef = useRef(false);
  const stopRef = useRef(false);

  const [filterCategory, setFilterCategory] = useState('ALL');
  const [filterSearch, setFilterSearch] = useState('');
  const [sortBy, setSortBy] = useState('order');
  const [exportScope, setExportScope] = useState('FILTERED');

  const verifySingleApi = async (email: string): Promise<EmailVerificationResult> => {
    const resp = await fetch('/api/verify-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, customDisposableDomains: customDisposables }),
    });
    const json = await resp.json();
    if (!resp.ok || !json.ok || !json.result) {
      throw new Error(json.error || `Verification HTTP ${resp.status}`);
    }
    return json.result as EmailVerificationResult;
  };

  const runBulkList = async (emails: string[], existingResults: EmailVerificationResult[] = []) => {
    if (!emails.length) return;
    try {
      await guardRun(toolId, async () => {
        setIsRunning(true);
        setIsPaused(false);
        pausedRef.current = false;
        stopRef.current = false;
        setStartedAt(Date.now());
        setTotalQueued(existingResults.length + emails.length);

        const acc = [...existingResults];
        let cursor = 0;

        const worker = async () => {
          while (cursor < emails.length) {
            if (stopRef.current) break;
            while (pausedRef.current && !stopRef.current) {
              await new Promise((r) => setTimeout(r, 250));
            }
            if (stopRef.current) break;
            const em = emails[cursor++];
            if (!em) break;
            try {
              const r = await verifySingleApi(em);
              acc.push(r);
            } catch (err) {
              acc.push({
                email: em,
                domain: em.split('@')[1] || '',
                syntaxStatus: 'Checked',
                domainStatus: 'Error',
                mxStatus: 'Unknown',
                mailServer: '—',
                disposableStatus: 'No',
                roleBasedStatus: 'No',
                freeProviderStatus: 'No',
                catchAllStatus: 'Unknown',
                smtpStatus: 'Failed',
                finalStatus: 'UNKNOWN',
                retryable: true,
                reason: err instanceof Error ? err.message : 'Temporary error',
                verifiedAt: new Date().toISOString(),
              });
            }
            setResults([...acc]);
            await new Promise((r) => setTimeout(r, 120));
          }
        };

        const liveSettings = loadSettings();
        const effConc = getEffectiveConcurrency(liveSettings, toolId);
        await Promise.all(
          Array.from({ length: Math.min(effConc, emails.length) }, () => worker())
        );

        setIsRunning(false);
        setIsPaused(false);
        pausedRef.current = false;
        if (liveSettings.automation?.autoSaveResults && acc.length) {
          const validVerified = acc.filter((r) => r.finalStatus === 'VALID').slice(0, getEffectiveBatchSize(liveSettings, toolId));
          if (validVerified.length) {
            await onSaveRecords(
              validVerified.map((r) => ({
                title: r.email,
                url: r.domain ? `https://${r.domain}` : '',
                sourceUrl: r.email,
                category: 'Business Research',
                tags: ['email-verifier', r.finalStatus.toLowerCase()],
                verificationStatus: 'verified',
                toolId,
              }))
            );
          }
        }
        await onRecordRun(toolId, `Bulk verified ${acc.length} email(s)`);
        onNotify(stopRef.current ? 'Verification stopped.' : `Completed verification for ${acc.length} email(s).`);
      });
    } catch (err) {
      setIsRunning(false);
      onNotify(err instanceof Error ? err.message : 'Bulk verification failed.');
    }
  };

  const counts = useMemo(
    () => ({
      VALID: results.filter((r) => r.finalStatus === 'VALID').length,
      INVALID: results.filter((r) => r.finalStatus === 'INVALID').length,
      RISKY: results.filter((r) => r.finalStatus === 'RISKY').length,
      'CATCH-ALL': results.filter((r) => r.finalStatus === 'CATCH-ALL').length,
      UNKNOWN: results.filter((r) => r.finalStatus === 'UNKNOWN').length,
      UNVERIFIABLE: results.filter((r) => r.finalStatus === 'UNVERIFIABLE').length,
    }),
    [results]
  );

  const filteredSorted = useMemo(() => {
    const list = results.filter((r) => {
      if (filterCategory === 'DISPOSABLE' && !r.disposableStatus.startsWith('Yes')) return false;
      else if (filterCategory === 'ROLE' && !r.roleBasedStatus.startsWith('Yes')) return false;
      else if (filterCategory === 'FREE' && !r.freeProviderStatus.startsWith('Yes')) return false;
      else if (filterCategory === 'COMPANY' && r.freeProviderStatus.startsWith('Yes')) return false;
      else if (
        ['VALID', 'INVALID', 'RISKY', 'CATCH-ALL', 'UNKNOWN', 'UNVERIFIABLE'].includes(filterCategory) &&
        r.finalStatus !== filterCategory
      ) {
        return false;
      }
      if (filterSearch.trim()) {
        const q = filterSearch.trim().toLowerCase();
        if (!`${r.email} ${r.domain} ${r.mailServer} ${r.reason} ${r.finalStatus}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === 'email') sorted.sort((a, b) => a.email.localeCompare(b.email));
    else if (sortBy === 'domain') sorted.sort((a, b) => a.domain.localeCompare(b.domain));
    else if (sortBy === 'status') sorted.sort((a, b) => a.finalStatus.localeCompare(b.finalStatus));
    return sorted;
  }, [results, filterCategory, filterSearch, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredSorted.length / pageSize));
  const pageItems = filteredSorted.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const exportRowsList = useMemo(() => {
    if (exportScope === 'FILTERED') return filteredSorted;
    if (exportScope === 'SELECTED') return filteredSorted.filter((r) => selectedEmails.has(r.email));
    if (exportScope === 'UNKNOWN') return results.filter((r) => r.finalStatus === 'UNKNOWN' || r.finalStatus === 'UNVERIFIABLE');
    return results.filter((r) => r.finalStatus === exportScope);
  }, [exportScope, filteredSorted, results, selectedEmails]);

  const exportHeaders = ['Email', 'Final Status', 'Syntax', 'Domain', 'MX Record', 'Mail Server', 'Disposable', 'Role-Based', 'Free Provider', 'Catch-All', 'SMTP Check', 'Reason', 'Timestamp'];
  const mapRow = (r: EmailVerificationResult) => [
    r.email,
    r.finalStatus,
    r.syntaxStatus,
    r.domainStatus,
    r.mxStatus,
    r.mailServer,
    r.disposableStatus,
    r.roleBasedStatus,
    r.freeProviderStatus,
    r.catchAllStatus,
    r.smtpStatus,
    r.reason,
    r.verifiedAt,
  ];

  const copyEmailsByStatus = async (status: string) => {
    const list = (status === 'SELECTED'
      ? filteredSorted.filter((r) => selectedEmails.has(r.email))
      : results.filter((r) => r.finalStatus === status)
    ).map((r) => r.email);
    if (!list.length) return onNotify(`No ${status.toLowerCase()} emails to copy.`);
    await navigator.clipboard.writeText(list.join('\n'));
    onNotify(`Copied ${list.length} email(s).`);
  };

  const progressPct = totalQueued ? Math.round((results.length / totalQueued) * 100) : 0;
  const elapsedSec = Math.max(0.5, (Date.now() - startedAt) / 1000);
  const speed = isRunning && results.length ? (results.length / elapsedSec).toFixed(1) : '—';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white flex items-center justify-center shrink-0">
            <MailCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
              Email Verification Tool
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Syntax, DNS, MX records, disposable/role/free detection, and safe read-only SMTP handshake without sending emails.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => {
              setBulkText(getEmailVerifierDemoList().join('\n'));
              onNotify('Loaded sample test emails. Click Verify Email(s).');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            Load Demo Emails
          </button>
          <ToolNavButtons onBackToTools={onBackToTools} compact />
        </div>
      </div>

      {/* Unified Single-to-Bulk Input Card */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-slate-700 dark:text-slate-200">
              Email Address(es) — Single Email or Unlimited Bulk List
            </span>
            <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-semibold cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-blue-500" />
              Upload CSV / TXT File
              <input
                type="file"
                accept=".csv,.txt"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) setBulkText(await f.text());
                }}
                className="hidden"
              />
            </label>
          </div>
          <textarea
            rows={5}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            placeholder={'Enter 1 email (e.g. info@iana.org) or paste unlimited emails / CSV text (deduplicated automatically)...'}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isRunning}
              onClick={async () => {
                const parsed = parseBulkEmailInputs(bulkText);
                if (!parsed.uniqueEmails.length) return onNotify('Enter or upload at least one valid email.');
                setDupCount(parsed.duplicateCount);
                setResults([]);
                setSelectedEmails(new Set());
                setCurrentPage(1);
                await runBulkList(parsed.uniqueEmails, []);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              {isRunning ? 'Verifying...' : 'Verify Email(s)'}
            </button>
              <button
                type="button"
                disabled={!isRunning}
                onClick={() => {
                  const next = !isPaused;
                  setIsPaused(next);
                  pausedRef.current = next;
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 disabled:opacity-50 cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" /> {isPaused ? 'Resume' : 'Pause'}
              </button>
              <button
                type="button"
                disabled={!isRunning}
                onClick={() => {
                  stopRef.current = true;
                  pausedRef.current = false;
                  setIsPaused(false);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold text-rose-600 border border-rose-200 dark:border-rose-800 disabled:opacity-50 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" /> Stop
              </button>
              <button
                type="button"
                disabled={isRunning || !results.some((r) => r.retryable || r.finalStatus === 'UNKNOWN')}
                onClick={async () => {
                  const retryEmails = results.filter((r) => r.retryable || r.finalStatus === 'UNKNOWN').map((r) => r.email);
                  const kept = results.filter((r) => !r.retryable && r.finalStatus !== 'UNKNOWN');
                  setResults(kept);
                  await runBulkList(retryEmails, kept);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Retry Temp Failures
              </button>
              <button
                type="button"
                disabled={isRunning}
                onClick={() => {
                  setBulkText('');
                  setResults([]);
                  setTotalQueued(0);
                  setDupCount(0);
                  setSelectedEmails(new Set());
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 disabled:opacity-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Clear Results
              </button>
            </div>
          </div>

        <details>
          <summary className="cursor-pointer font-semibold text-slate-600 dark:text-slate-300">
            Custom Disposable Domain List ({DEFAULT_DISPOSABLE_DOMAINS.length + customDisposables.length} domains)
          </summary>
          <div className="flex gap-2 mt-2 flex-wrap">
            <input
              type="text"
              value={newDispInput}
              onChange={(e) => setNewDispInput(e.target.value)}
              placeholder="Add comma-separated disposable domains (e.g. throwaway.org)..."
              className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            />
            <button
              type="button"
              onClick={() => {
                const added = newDispInput
                  .split(/[\s,;]+/)
                  .map((d) => d.trim().toLowerCase().replace(/^@+/, ''))
                  .filter((d) => /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(d));
                if (!added.length) return onNotify('Enter valid domain(s).');
                const merged = Array.from(new Set([...customDisposables, ...added]));
                setCustomDisposables(merged);
                localStorage.setItem('atk_custom_disposables', JSON.stringify(merged));
                setNewDispInput('');
                onNotify(`Added ${added.length} custom disposable domain(s).`);
              }}
              className="px-3 py-1.5 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              Add Domains
            </button>
          </div>
        </details>
      </div>

      {/* Single Email Detailed Card (shown automatically when 1 result is present) */}
      {results.length === 1 && !isRunning && (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="font-mono text-base font-bold text-slate-900 dark:text-white">{results[0].email}</div>
            <span className={`px-3 py-1 rounded-md border text-xs font-bold ${statusBadgeClass(results[0].finalStatus)}`}>
              {results[0].finalStatus}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
            {[
              ['Syntax Status', results[0].syntaxStatus],
              ['Domain DNS', results[0].domainStatus],
              ['MX Records', results[0].mxStatus],
              ['Mail Server', results[0].mailServer],
              ['Disposable', results[0].disposableStatus],
              ['Role-Based', results[0].roleBasedStatus],
              ['Free Provider', results[0].freeProviderStatus],
              ['Catch-All', results[0].catchAllStatus],
              ['SMTP / API Check', results[0].smtpStatus],
              ['Checked At', new Date(results[0].verifiedAt).toLocaleString()],
            ].map(([l, v]) => (
              <div key={String(l)} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">{l}</div>
                <div className="font-semibold mt-0.5 text-slate-900 dark:text-slate-100 break-words">{v}</div>
              </div>
            ))}
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300">
            <strong>Explanation:</strong> {results[0].reason}
          </div>
        </div>
      )}

      {/* Results Summary & Table */}
      {(results.length > 0 || isRunning) && (
        <>
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2 text-xs">
            <div className="flex flex-wrap justify-between gap-2 text-slate-600 dark:text-slate-400 tabular-nums">
              <span>Verified {results.length} / {totalQueued} ({progressPct}%) · Remaining: {Math.max(0, totalQueued - results.length)}</span>
              <span>Duplicates Removed: {dupCount} · Speed: {speed} emails/sec</span>
            </div>
            <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div className="h-full bg-emerald-600 transition-all" style={{ width: `${progressPct}%` }} />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {[
              ['Total Checked', results.length, 'text-slate-900 dark:text-white'],
              ['VALID', counts.VALID, 'text-emerald-600 dark:text-emerald-400'],
              ['INVALID', counts.INVALID, 'text-rose-600 dark:text-rose-400'],
              ['RISKY', counts.RISKY, 'text-amber-600 dark:text-amber-400'],
              ['CATCH-ALL', counts['CATCH-ALL'], 'text-cyan-600 dark:text-cyan-400'],
              ['UNKNOWN', counts.UNKNOWN, 'text-slate-500'],
              ['UNVERIFIABLE', counts.UNVERIFIABLE, 'text-indigo-600 dark:text-indigo-400'],
            ].map(([l, v, c]) => (
              <div key={String(l)} className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-3">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">{l}</div>
                <div className={`text-lg font-extrabold tabular-nums mt-0.5 ${c}`}>{v}</div>
              </div>
            ))}
          </div>

          <div className="ext-extra-filter-bar bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['ALL', `All (${results.length})`, 'bg-blue-600 text-white border-blue-600'],
                  ['VALID', `VALID (${counts.VALID})`, 'bg-emerald-600 text-white border-emerald-600'],
                  ['INVALID', `INVALID (${counts.INVALID})`, 'bg-rose-600 text-white border-rose-600'],
                  ['RISKY', `RISKY (${counts.RISKY})`, 'bg-amber-600 text-white border-amber-600'],
                  ['CATCH-ALL', `CATCH-ALL (${counts['CATCH-ALL']})`, 'bg-cyan-600 text-white border-cyan-600'],
                  ['UNKNOWN', `UNKNOWN (${counts.UNKNOWN})`, 'bg-slate-600 text-white border-slate-600'],
                  ['UNVERIFIABLE', `UNVERIFIABLE (${counts.UNVERIFIABLE})`, 'bg-indigo-600 text-white border-indigo-600'],
                  ['DISPOSABLE', 'Disposable', 'bg-rose-700 text-white border-rose-700'],
                  ['ROLE', 'Role-Based', 'bg-amber-700 text-white border-amber-700'],
                  ['FREE', 'Free Providers', 'bg-sky-600 text-white border-sky-600'],
                  ['COMPANY', 'Company Domains', 'bg-teal-600 text-white border-teal-600'],
                ] as const
              ).map(([cat, lbl, activeCls]) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setFilterCategory(cat);
                    setCurrentPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-lg font-semibold border cursor-pointer transition-colors ${
                    filterCategory === cat
                      ? activeCls
                      : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700'
                  }`}
                >
                  {lbl}
                </button>
              ))}
              <button
                type="button"
                onClick={async () => {
                  const list = filteredSorted.map((r) => r.email).filter(Boolean);
                  if (!list.length) return onNotify('No filtered emails to copy.');
                  await navigator.clipboard.writeText(list.join('\n'));
                  onNotify(`Copied ${list.length} filtered email(s).`);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer whitespace-nowrap"
              >
                <Copy className="w-3 h-3" /> Copy Filtered Emails ({filteredSorted.length})
              </button>
            </div>
            <div className="flex flex-wrap gap-2 items-center">
              <input
                type="search"
                value={filterSearch}
                onChange={(e) => { setFilterSearch(e.target.value); setCurrentPage(1); }}
                placeholder="Filter emails, domains, mail server, reason..."
                className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              >
                <option value="order">Sort: Queue Order</option>
                <option value="email">Sort: Email A-Z</option>
                <option value="domain">Sort: Domain A-Z</option>
                <option value="status">Sort: Status</option>
              </select>
              {(filterCategory !== 'ALL' || filterSearch) && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterCategory('ALL');
                    setFilterSearch('');
                    setCurrentPage(1);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 cursor-pointer"
                >
                  <X className="w-3 h-3" /> Clear Filter
                </button>
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-wrap gap-2 items-center text-xs">
            <select
              value={exportScope}
              onChange={(e) => setExportScope(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            >
              <option value="FILTERED">Export: Filtered Rows</option>
              <option value="VALID">Export: VALID Only</option>
              <option value="INVALID">Export: INVALID Only</option>
              <option value="RISKY">Export: RISKY Only</option>
              <option value="CATCH-ALL">Export: CATCH-ALL Only</option>
              <option value="UNKNOWN">Export: UNKNOWN / UNVERIF</option>
              <option value="SELECTED">Export: Selected ({selectedEmails.size})</option>
            </select>
            {(['VALID', 'INVALID', 'RISKY', 'CATCH-ALL', 'UNKNOWN', 'SELECTED'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => copyEmailsByStatus(st)}
                className="px-2.5 py-1.5 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer whitespace-nowrap shrink-0"
              >
                Copy {st === 'SELECTED' ? `Selected (${selectedEmails.size})` : st}
              </button>
            ))}
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(toExcelTsv(exportHeaders, exportRowsList.map(mapRow)));
                onNotify(`Copied ${exportRowsList.length} row(s) for Excel.`);
              }}
              className="ext-extra-excel-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-semibold text-white bg-teal-600 hover:bg-teal-700 cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Copy for Excel
            </button>
            <button
              type="button"
              onClick={() => triggerDownload('verified-emails.csv', buildCsvString(exportHeaders, exportRowsList.map(mapRow)), 'text/csv')}
              className="ext-extra-export-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </button>
            <button
              type="button"
              onClick={() => downloadXlsxFile('verified-emails.xlsx', 'Email Verification', exportHeaders, exportRowsList.map(mapRow))}
              className="ext-extra-export-btn px-2.5 py-1.5 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer whitespace-nowrap shrink-0"
            >
              Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={() => triggerDownload('verified-emails.json', JSON.stringify(exportRowsList, null, 2), 'application/json')}
              className="ext-extra-export-btn px-2.5 py-1.5 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer whitespace-nowrap shrink-0"
            >
              JSON
            </button>
            <button
              type="button"
              onClick={() => triggerDownload('verified-emails.txt', exportRowsList.map((r) => r.email).join('\n'), 'text/plain')}
              className="ext-extra-export-btn px-2.5 py-1.5 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer whitespace-nowrap shrink-0"
            >
              TXT
            </button>
            <button
              type="button"
              onClick={async () => {
                await onSaveRecords(
                  exportRowsList.map((r) => ({
                    title: `${r.email} (${r.finalStatus})`,
                    url: r.domain ? `https://${r.domain}` : '',
                    sourceUrl: 'email-verification-tool',
                    category: 'Data Management',
                    verificationStatus: r.finalStatus === 'VALID' ? 'verified' : 'unverified',
                    toolId,
                    details: { ...r },
                  }))
                );
              }}
              className="ext-extra-save-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-semibold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Save className="w-3.5 h-3.5" /> Save to Workspace
            </button>
          </div>

          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="p-2.5 w-8">
                    <input
                      type="checkbox"
                      checked={pageItems.length > 0 && pageItems.every((r) => selectedEmails.has(r.email))}
                      onChange={(e) => {
                        const next = new Set(selectedEmails);
                        pageItems.forEach((r) => (e.target.checked ? next.add(r.email) : next.delete(r.email)));
                        setSelectedEmails(next);
                      }}
                    />
                  </th>
                  <th className="p-2.5">Email Address</th>
                  <th className="p-2.5">Status</th>
                  <th className="p-2.5">Syntax</th>
                  <th className="p-2.5">Domain &amp; MX</th>
                  <th className="p-2.5">Mail Server</th>
                  <th className="p-2.5">Flags (Disp / Role / Free)</th>
                  <th className="p-2.5">Catch-All / SMTP</th>
                  <th className="p-2.5">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {pageItems.map((r) => (
                  <tr key={r.email} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                    <td className="p-2.5">
                      <input
                        type="checkbox"
                        checked={selectedEmails.has(r.email)}
                        onChange={(e) => {
                          const next = new Set(selectedEmails);
                          if (e.target.checked) next.add(r.email);
                          else next.delete(r.email);
                          setSelectedEmails(next);
                        }}
                      />
                    </td>
                    <td className="p-2.5 font-mono font-semibold text-slate-900 dark:text-slate-100">{r.email}</td>
                    <td className="p-2.5">
                      <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${statusBadgeClass(r.finalStatus)}`}>
                        {r.finalStatus}
                      </span>
                    </td>
                    <td className="p-2.5">{r.syntaxStatus}</td>
                    <td className="p-2.5">{r.domainStatus} · {r.mxStatus}</td>
                    <td className="p-2.5 font-mono">{r.mailServer}</td>
                    <td className="p-2.5">D:{r.disposableStatus} · R:{r.roleBasedStatus} · F:{r.freeProviderStatus}</td>
                    <td className="p-2.5">{r.catchAllStatus} · {r.smtpStatus}</td>
                    <td className="p-2.5">{r.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {totalPages > 1 && (
              <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => p - 1)}
                  className="px-3 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-50 cursor-pointer"
                >
                  Previous
                </button>
                <span className="tabular-nums">Page {currentPage} of {totalPages}</span>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => p + 1)}
                  className="px-3 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-50 cursor-pointer"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
