import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Loader2,
  Save,
  Sparkles,
} from 'lucide-react';
import { AI_MODE_TOOL_SPECS, TOOL_DEFINITIONS } from '../lib/toolRegistry';
import { isAiModeEnabledForTool, resolveAiModeEndpoint } from '../lib/storage';
import { triggerFileDownload } from '../lib/processors';
import { buildCanonicalAiExport, formatCanonicalAiCsv, formatCanonicalAiTsv } from '../lib/aiModeColumns';
import { ToolkitSettings, WorkspaceRecord } from '../types/toolkit';

export type ToolExecutionColumnMode = 'basic' | 'ai';

interface ToolModeColumnsBarProps {
  toolId: string;
  mode: ToolExecutionColumnMode;
  onModeChange: (mode: ToolExecutionColumnMode) => void;
  settings: ToolkitSettings;
}

export function ToolModeColumnsBar({
  toolId,
  mode,
  onModeChange,
  settings,
}: ToolModeColumnsBarProps) {
  const aiEnabled = isAiModeEnabledForTool(settings, toolId);

  useEffect(() => {
    if (!aiEnabled && mode === 'ai') {
      onModeChange('basic');
    }
  }, [aiEnabled, mode, onModeChange]);

  if (!aiEnabled) {
    return null;
  }

  return (
    <div className="grid grid-cols-2 gap-2.5 p-2 rounded-2xl bg-slate-300/85 dark:bg-slate-950 border border-white/80 shadow-sm">
      <button
        type="button"
        onClick={() => onModeChange('basic')}
        className={`flex items-center justify-center px-4 py-2.5 rounded-xl text-sm font-bold tracking-wide transition-all cursor-pointer border-2 border-white ${
          mode === 'basic'
            ? 'bg-emerald-600 text-white shadow-md'
            : 'bg-slate-700 dark:bg-slate-900 text-white/95 hover:bg-slate-600 dark:hover:bg-slate-800'
        }`}
      >
        Basic Mode
      </button>

      <button
        type="button"
        onClick={() => onModeChange('ai')}
        className={`flex items-center justify-center px-4 py-2.5 rounded-xl text-sm font-bold tracking-wide transition-all cursor-pointer border-2 border-white ${
          mode === 'ai'
            ? 'bg-emerald-600 text-white shadow-md'
            : 'bg-slate-700 dark:bg-slate-900 text-white/95 hover:bg-slate-600 dark:hover:bg-slate-800'
        }`}
      >
        AI Mode
      </button>
    </div>
  );
}

interface AiExecuteResult {
  ok: boolean;
  toolId: string;
  mode: 'ai';
  model: string;
  rawData?: Record<string, unknown>;
  rows: Array<Record<string, unknown>>;
  summary: string;
  sources: Array<{ title: string; url: string }>;
}

interface AiModeToolWorkspaceProps {
  toolId: string;
  settings: ToolkitSettings;
  initialQuery?: string;
  initialSecondary?: string;
  onSaveRecords: (items: Array<Partial<WorkspaceRecord> & { title: string }>) => Promise<void>;
  onRecordRun: (summary: string, duplicatesDelta?: number) => Promise<void>;
  onNotify: (msg: string) => void;
  guardRun: <T>(fn: () => Promise<T>) => Promise<T>;
  onOpenSettings?: () => void;
}

const MULTILINE_AI_TOOLS = new Set([
  'business-info-extractor',
  'business-info-collector',
  'business-website-finder',
  'business-contact-research',
  'b2b-lead-enrichment',
  'linkedin-mail-hunter',
  'social-profile-organizer',
  'advanced-email-finder',
]);

function formatCellValue(v: unknown): string {
  if (Array.isArray(v)) return v.map((x) => String(x || '').trim()).filter(Boolean).join(', ');
  if (v === null || v === undefined) return '';
  return String(v);
}

function escapeCsvCell(v: unknown): string {
  const s = formatCellValue(v).replace(/"/g, '""');
  return `"${s}"`;
}

function toReadableLabel(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (m) => m.toUpperCase());
}

export function AiModeToolWorkspace({
  toolId,
  settings,
  initialQuery = '',
  initialSecondary = '',
  onSaveRecords,
  onRecordRun,
  onNotify,
  guardRun,
  onOpenSettings,
}: AiModeToolWorkspaceProps) {
  const aiEnabled = isAiModeEnabledForTool(settings, toolId);
  const spec = AI_MODE_TOOL_SPECS.find((s) => s.id === toolId);
  const toolDef = TOOL_DEFINITIONS.find((t) => t.id === toolId);

  const [primaryInput, setPrimaryInput] = useState(initialQuery);
  const [secondaryInput, setSecondaryInput] = useState(initialSecondary);
  const [domainsInput, setDomainsInput] = useState('gmail.com, yahoo.com, outlook.com, hotmail.com');
  const [platformInput, setPlatformInput] = useState('all');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<AiExecuteResult | null>(null);
  const [tableFilter, setTableFilter] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (initialQuery && !primaryInput.trim()) {
      setPrimaryInput(initialQuery);
    }
  }, [initialQuery]);

  useEffect(() => {
    if (initialSecondary && !secondaryInput.trim()) {
      setSecondaryInput(initialSecondary);
    }
  }, [initialSecondary]);

  const filteredRows = useMemo(() => {
    const rows = result?.rows || [];
    const q = tableFilter.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) => JSON.stringify(row).toLowerCase().includes(q));
  }, [result, tableFilter]);

  const canonicalExport = useMemo(
    () => (result ? buildCanonicalAiExport(toolId, filteredRows, result.rawData || null, settings) : null),
    [result, toolId, filteredRows, settings]
  );

  const columns = canonicalExport?.tableHeaders || [];

  const copyWithFeedback = async (id: string, text: string, label: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(id);
      setTimeout(() => setCopiedKey((prev) => (prev === id ? null : prev)), 1600);
      onNotify(`${label} copied.`);
    } catch {
      onNotify('Clipboard access denied.');
    }
  };

  if (!aiEnabled) {
    return null;
  }

  const buildRequestPayload = (): Record<string, unknown> => {
    const p = primaryInput.trim();
    const s = secondaryInput.trim();
    switch (toolId) {
      case 'business-info-extractor':
      case 'business-info-collector':
        return { query: p };
      case 'business-website-finder':
        return { lines: p };
      case 'business-contact-research':
        return { target: p };
      case 'b2b-lead-enrichment':
        return { leads: p };
      case 'linkedin-mail-hunter':
        return { urls: p };
      case 'mail-hunter':
        return {
          niche: p,
          cityLocation: s,
          domains: domainsInput
            .split(/[,\s]+/)
            .map((d) => d.trim().toLowerCase())
            .filter(Boolean),
          platform: platformInput,
        };
      case 'advanced-email-finder':
        return { query: p, urlsText: s || p };
      case 'social-profile-organizer':
        return { targets: p };
      case 'website-analyzer':
        return { url: p, competitors: s };
      default:
        return { query: p };
    }
  };

  const handleRunAi = async () => {
    setError('');
    const p = primaryInput.trim();
    const s = secondaryInput.trim();
    if (toolId === 'mail-hunter' && !p) {
      const msg = 'Enter a Niche / Industry before running AI Mode.';
      setError(msg);
      onNotify(msg);
      return;
    }
    if (toolId === 'advanced-email-finder' && !p && !s) {
      const msg = 'Enter one or more Company Names, Domains, Queries, or Website URLs (one per line).';
      setError(msg);
      onNotify(msg);
      return;
    }
    if (toolId !== 'mail-hunter' && toolId !== 'advanced-email-finder' && !p) {
      const msg = spec?.placeholder
        ? `Please provide input: ${spec.placeholder}`
        : 'Please enter input before running AI Mode.';
      setError(msg);
      onNotify(msg);
      return;
    }

    const input = buildRequestPayload();
    try {
      const data = await guardRun(async () => {
        setLoading(true);
        const endpoint = resolveAiModeEndpoint(settings);
        const resp = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ toolId, input }),
        });
        const rawText = await resp.text();
        let json: Partial<AiExecuteResult> & { error?: string } = {};
        try {
          json = rawText ? (JSON.parse(rawText) as Partial<AiExecuteResult> & { error?: string }) : {};
        } catch {
          json = {};
        }
        if (!resp.ok || !json.ok) {
          throw new Error(json.error || `AI API returned HTTP ${resp.status}.`);
        }
        return json as AiExecuteResult;
      });
      setResult(data);
      await onRecordRun(
        `AI Mode (${toolDef?.name || toolId}): ${data.rows?.length || 0} row(s) via ${data.model}`,
        0
      );
      onNotify(`AI Mode completed for ${toolDef?.name || toolId}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI Mode execution failed.';
      setError(msg);
      onNotify(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyExcel = () => {
    if (!canonicalExport || !canonicalExport.tsvRows.length) return;
    const tsv = formatCanonicalAiTsv(canonicalExport);
    if (!tsv) return;
    copyWithFeedback('excel-all', tsv, 'AI results (Excel TSV)');
  };

  const handleDownloadCsv = () => {
    if (!canonicalExport || !canonicalExport.csvRows.length) return;
    const csv = formatCanonicalAiCsv(canonicalExport);
    if (!csv) return;
    triggerFileDownload(`${toolId}-ai-results.csv`, csv, 'text/csv');
    onNotify(`Exported ${canonicalExport.csvRows.length} AI row(s) as CSV.`);
  };

  const handleDownloadJson = () => {
    if (!result) return;
    triggerFileDownload(`${toolId}-ai-results.json`, JSON.stringify(result, null, 2), 'application/json');
    onNotify('Exported AI results JSON.');
  };

  const handleSaveWorkspace = async () => {
    if (!filteredRows.length) return;
    const items: Array<Partial<WorkspaceRecord> & { title: string }> = filteredRows.map((row, idx) => {
      const titleCandidate =
        formatCellValue(row.businessName) ||
        formatCellValue(row.companyName) ||
        formatCellValue(row.fullNameOrCompany) ||
        formatCellValue(row.email) ||
        formatCellValue(row.title) ||
        formatCellValue(row.inputLine) ||
        formatCellValue(row.target) ||
        `${toolDef?.name || toolId} AI Result #${idx + 1}`;
      const urlCandidate =
        formatCellValue(row.officialWebsite) ||
        formatCellValue(row.businessWebsite) ||
        formatCellValue(row.website) ||
        formatCellValue(row.profileOrListingUrl) ||
        formatCellValue(row.sourceUrl) ||
        formatCellValue(row.linkedinUrl) ||
        formatCellValue(row.url) ||
        '';
      return {
        title: titleCandidate,
        url: urlCandidate,
        sourceUrl: formatCellValue(row.sourceUrl || row.inputUrl || primaryInput),
        category: toolDef?.category || 'Business Research',
        tags: ['ai-mode', toolId],
        verificationStatus: 'verified',
        toolId,
        details: row,
      };
    });
    await onSaveRecords(items);
  };

  const renderInputFields = () => {
    if (toolId === 'mail-hunter') {
      return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold mb-1">Niche / Industry (One or more per line, or Niche | City) *</label>
            <textarea
              rows={3}
              value={primaryInput}
              onChange={(e) => setPrimaryInput(e.target.value)}
              placeholder={"Locksmith\nRoofing Contractor | Austin, TX\nDental Clinic"}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">City / Country (Optional, one per line)</label>
            <textarea
              rows={3}
              value={secondaryInput}
              onChange={(e) => setSecondaryInput(e.target.value)}
              placeholder={"Austin, TX, USA\nDallas, TX, USA"}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">Preferred Email Domains (Comma-Separated)</label>
            <input
              type="text"
              value={domainsInput}
              onChange={(e) => setDomainsInput(e.target.value)}
              placeholder="gmail.com, yahoo.com, outlook.com"
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">Target Source Focus</label>
            <select
              value={platformInput}
              onChange={(e) => setPlatformInput(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="all">All Public Web &amp; Social Profiles</option>
              <option value="linkedin">LinkedIn Profiles &amp; Pages</option>
              <option value="facebook">Facebook Business Pages</option>
              <option value="instagram">Instagram &amp; Creator Bios</option>
              <option value="website">Company Official Websites</option>
            </select>
          </div>
        </div>
      );
    }

    if (toolId === 'website-analyzer') {
      return (
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-bold mb-1">Primary Website URL *</label>
            <input
              type="text"
              value={primaryInput}
              onChange={(e) => setPrimaryInput(e.target.value)}
              placeholder="https://example.com"
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">Competitor URLs to Benchmark (Optional, one per line)</label>
            <textarea
              rows={2}
              value={secondaryInput}
              onChange={(e) => setSecondaryInput(e.target.value)}
              placeholder="https://competitor1.com"
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
            />
          </div>
        </div>
      );
    }

    if (MULTILINE_AI_TOOLS.has(toolId)) {
      return (
        <div>
          <label className="block text-xs font-bold mb-1">Single or Bulk Input (One per line)</label>
          <textarea
            rows={5}
            value={primaryInput}
            onChange={(e) => setPrimaryInput(e.target.value)}
            placeholder={spec?.placeholder || 'Enter one or more targets (one per line)...'}
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
          />
        </div>
      );
    }

    return (
      <div>
        <label className="block text-xs font-bold mb-1">Target URL, Business Name, or Query</label>
        <input
          type="text"
          value={primaryInput}
          onChange={(e) => setPrimaryInput(e.target.value)}
          placeholder={spec?.placeholder || 'Enter target URL or search query...'}
          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
        />
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-2xl bg-gradient-to-br from-indigo-50/90 via-blue-50/70 to-white dark:from-indigo-950/35 dark:via-slate-900 dark:to-slate-900 border border-indigo-200/80 dark:border-indigo-900/60 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </span>
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                {spec?.aiLabel || 'Google Gemini AI Mode'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {spec?.capabilities}
              </div>
            </div>
          </div>
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline self-start sm:self-center cursor-pointer"
            >
              Configure API / Toggle in Settings
            </button>
          )}
        </div>

        {renderInputFields()}

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={loading}
            onClick={handleRunAi}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 disabled:opacity-60 cursor-pointer"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            {loading ? 'Running Google Gemini AI...' : 'Run AI Mode'}
          </button>
          {result && (
            <button
              type="button"
              onClick={() => {
                setResult(null);
                setError('');
              }}
              className="px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Clear Output
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-indigo-600" />
                Google Grounded AI Result ({result.model})
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">{result.summary}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyExcel}
                className="btn-extra-excel inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {copiedKey === 'excel-all' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                Copy Excel
              </button>
              <button
                type="button"
                onClick={handleDownloadCsv}
                className="btn-extra-export inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                CSV
              </button>
              <button
                type="button"
                onClick={handleDownloadJson}
                className="btn-extra-export inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                JSON
              </button>
              <button
                type="button"
                onClick={handleSaveWorkspace}
                className="btn-extra-save inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Save Workspace
              </button>
            </div>
          </div>

          {result.rawData && canonicalExport && canonicalExport.cardFields.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {canonicalExport.cardFields.map((field) => {
                const text = field.value || '';
                const isUrl = Boolean(field.isUrl || /^https?:\/\//i.test(text));
                const isEmail = !isUrl && /@/.test(text) && !/\s/.test(text);
                return (
                  <div
                    key={field.key}
                    className="p-4 rounded-xl bg-white dark:bg-[#070C18] border border-slate-200 dark:border-slate-700/80 flex items-start justify-between gap-3 shadow-sm hover:border-cyan-500/40 transition-colors"
                  >
                    <div className="min-w-0 space-y-1.5">
                      <div className="text-[11.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-cyan-300/85">
                        {field.label}
                      </div>
                      {isUrl && /^https?:\/\//i.test(text) ? (
                        <a
                          href={text}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[14px] leading-6 font-medium text-blue-600 dark:text-sky-300 hover:underline break-all inline-flex items-start gap-1.5"
                        >
                          <span>{text}</span>
                          <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-1 opacity-80" />
                        </a>
                      ) : (
                        <div
                          className={`text-[14.5px] leading-6 font-medium text-slate-800 dark:text-slate-100 ${
                            isEmail ? 'break-all' : 'break-words'
                          }`}
                        >
                          {text || <span className="text-slate-400 dark:text-slate-500 italic text-sm font-normal">Not Found</span>}
                        </div>
                      )}
                    </div>
                    {text && (
                      <button
                        type="button"
                        onClick={() => copyWithFeedback(`field-${field.key}`, text, field.label)}
                        className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
                        title={`Copy ${field.label}`}
                      >
                        {copiedKey === `field-${field.key}` ? (
                          <Check className="w-4 h-4 text-emerald-500" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-white dark:bg-[#070C18] border border-slate-200 dark:border-slate-700/80 rounded-2xl overflow-hidden shadow-lg shadow-slate-950/30">
              <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5 bg-slate-50/70 dark:bg-slate-900/60">
                <input
                  type="search"
                  value={tableFilter}
                  onChange={(e) => setTableFilter(e.target.value)}
                  placeholder="Filter AI results..."
                  className="btn-extra-filters w-full max-w-xs px-3.5 py-2 text-[13px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <span className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 font-semibold tabular-nums">
                  {filteredRows.length} / {result.rows.length} rows
                </span>
              </div>
              <div className="overflow-auto max-h-[36rem]">
                <table className="w-full text-left text-[13px] leading-relaxed border-collapse">
                  <thead className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900/95 backdrop-blur-sm text-[11.5px] font-bold uppercase tracking-wider text-slate-600 dark:text-cyan-200 border-b border-slate-200 dark:border-slate-700/90">
                    <tr>
                      <th className="sticky left-0 z-30 bg-slate-100 dark:bg-slate-900 py-3.5 px-3.5 text-center w-12 border-r border-slate-200 dark:border-slate-800">#</th>
                      {columns.map((c) => (
                        <th
                          key={c}
                          className={`py-3.5 px-4 whitespace-nowrap border-r border-slate-200/70 dark:border-slate-800/60 last:border-r-0 ${
                            /address|summary|website|email|link|url|linkedin|facebook|instagram|twitter/i.test(c)
                              ? 'min-w-[205px]'
                              : /name|company|business/i.test(c)
                                ? 'min-w-[185px]'
                                : 'min-w-[140px]'
                          }`}
                        >
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                    {!canonicalExport || canonicalExport.tableRows.length === 0 ? (
                      <tr>
                        <td colSpan={columns.length + 1} className="py-10 text-center text-slate-400 text-sm">
                          No rows matched your search.
                        </td>
                      </tr>
                    ) : (
                      canonicalExport.tableRows.map((rowVals, rIdx) => (
                        <tr
                          key={rIdx}
                          className="odd:bg-white dark:odd:bg-[#070C18] even:bg-slate-50/70 dark:even:bg-slate-900/35 hover:bg-blue-50/70 dark:hover:bg-indigo-950/30 transition-colors align-top"
                        >
                          <td className="sticky left-0 z-10 bg-inherit py-3.5 px-3.5 text-center font-mono text-xs font-semibold text-slate-400 border-r border-slate-200 dark:border-slate-800">
                            {rIdx + 1}
                          </td>
                          {rowVals.map((txt, cIdx) => {
                            const isUrl = /^https?:\/\//i.test(txt);
                            const isEmail = !isUrl && /@/.test(txt) && !/\s/.test(txt);
                            const isMissing = !txt || /^not found$/i.test(txt.trim());
                            return (
                              <td
                                key={cIdx}
                                className={`py-3.5 px-4 max-w-[300px] border-r border-slate-200/50 dark:border-slate-800/40 last:border-r-0 ${
                                  isUrl || isEmail ? 'break-all' : 'break-words'
                                }`}
                              >
                                {isUrl ? (
                                  <a
                                    href={txt}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-blue-600 dark:text-sky-300 hover:underline inline-flex items-start gap-1.5 font-medium"
                                  >
                                    <span className="break-all">{txt}</span>
                                    <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-1 opacity-80" />
                                  </a>
                                ) : isMissing ? (
                                  <span className="text-slate-400 dark:text-slate-500 italic text-xs">Not Found</span>
                                ) : (
                                  <span className="text-slate-800 dark:text-slate-100">{txt}</span>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {result.sources && result.sources.length > 0 && (
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="text-[11px] font-bold uppercase text-slate-500">
                Verified Google Grounding Sources ({result.sources.length})
              </div>
              <div className="flex flex-wrap gap-2">
                {result.sources.map((src, i) => (
                  <a
                    key={`${src.url}-${i}`}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-blue-600 dark:text-blue-400 hover:border-blue-400"
                  >
                    <span className="truncate max-w-[200px]">{src.title || src.url}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
