import React, { useState } from 'react';
import {
  Download,
  Save,
  ShieldCheck,
  ShieldAlert,
  Server,
  Globe,
  Gauge,
  Smartphone,
  Search,
  Link2Off,
  Cpu,
  TrendingUp,
  Users,
  Lightbulb,
  CheckCircle2,
  XCircle,
  ExternalLink,
  FileText,
} from 'lucide-react';
import { WebsiteAnalysisReport } from '../../lib/advancedCrawlers';
import {
  buildWebsiteAnalysisPdfBytes,
  toExcelTsv,
  triggerBinaryDownload,
  triggerFileDownload,
} from '../../lib/processors';
import { WorkspaceRecord } from '../../types/toolkit';
import { CopyButton } from '../CopyButton';

interface WebsiteAnalyzerDashboardProps {
  report: WebsiteAnalysisReport;
  onSaveRecords: (items: Array<Partial<WorkspaceRecord> & { title: string }>) => Promise<void>;
  onNotify: (msg: string) => void;
}

type AuditTabId =
  | 'overview'
  | 'seo'
  | 'performance'
  | 'security'
  | 'broken-links'
  | 'tech'
  | 'traffic'
  | 'competitors'
  | 'recommendations';

function ScoreCircle({
  label,
  score,
  colorClass,
}: {
  label: string;
  score: number;
  colorClass: string;
}) {
  const pct = Math.max(0, Math.min(100, Math.round(score || 0)));
  const statusBg =
    pct >= 80
      ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30'
      : pct >= 55
      ? 'border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30'
      : 'border-rose-200 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/30';
  return (
    <div className={`p-3 rounded-xl border ${statusBg} flex flex-col justify-between gap-2`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">{label}</span>
        <span className={`text-lg font-extrabold tabular-nums ${colorClass}`}>{pct}</span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${
            pct >= 80 ? 'bg-emerald-500' : pct >= 55 ? 'bg-amber-500' : 'bg-rose-500'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function WebsiteAnalyzerDashboard({
  report,
  onSaveRecords,
  onNotify,
}: WebsiteAnalyzerDashboardProps) {
  const [activeTab, setActiveTab] = useState<AuditTabId>('overview');

  const buildCsvReport = () => {
    const rows: Array<[string, string, string]> = [
      ['Summary', 'Target URL', report.finalUrl],
      ['Summary', 'Domain', report.domain],
      ['Summary', 'HTTP Status', String(report.status)],
      ['Scores', 'Overall Score', `${report.overallScore}/100`],
      ['Scores', 'SEO Score', `${report.scores.seo}/100`],
      ['Scores', 'Performance Score', `${report.scores.performance}/100`],
      ['Scores', 'Security Score', `${report.scores.security}/100`],
      ['Scores', 'Mobile Score', `${report.scores.mobile}/100`],
      ['Infrastructure', 'Hosting Provider', report.hosting.provider],
      ['Infrastructure', 'IP Address', report.hosting.ipAddress],
      ['Infrastructure', 'ASN Organization', report.hosting.asnOrg],
      ['Infrastructure', 'Country', report.hosting.country || 'N/A'],
      ['Infrastructure', 'Domain Registrar', report.domainInfo.registrar],
      ['Infrastructure', 'Nameservers', report.domainInfo.nameservers.join('; ')],
      ['Infrastructure', 'SPF Present', report.domainInfo.spfPresent ? 'Yes' : 'No'],
      ['Infrastructure', 'DMARC Present', report.domainInfo.dmarcPresent ? 'Yes' : 'No'],
      ['SSL', 'HTTPS Enabled', report.ssl.httpsEnabled ? 'Yes' : 'No'],
      ['SSL', 'Certificate Valid', report.ssl.valid ? 'Yes' : 'No'],
      ['SSL', 'Issuer', report.ssl.issuer],
      ['SSL', 'Protocol', report.ssl.protocol],
      ['SSL', 'HSTS Enabled', report.ssl.hstsEnabled ? 'Yes' : 'No'],
      ['SEO', 'Title', report.seo.title],
      ['SEO', 'Meta Description', report.seo.metaDescription],
      ['SEO', 'Canonical URL', report.seo.canonicalUrl],
      ['SEO', 'H1 Count', String(report.seo.h1Count)],
      ['SEO', 'Word Count', String(report.seo.wordCount)],
      ['SEO', 'Images Missing Alt', `${report.seo.imagesMissingAlt} / ${report.seo.imageCount}`],
      ['Performance', 'Latency (ms)', String(report.performance.latencyMs)],
      ['Performance', 'HTML Size (KB)', String(Math.round(report.performance.htmlBytes / 1024))],
      ['Performance', 'Compression', report.performance.compression],
      ['Performance', 'Render Blocking Scripts', String(report.performance.renderBlockingScripts)],
      ['Mobile', 'Mobile Friendly', report.mobile.mobileFriendly ? 'Yes' : 'No'],
      ['Mobile', 'Viewport Meta', report.mobile.viewportContent || 'Missing'],
      ['Links', 'Checked Links', String(report.brokenLinks.checkedCount)],
      ['Links', 'Broken Links', String(report.brokenLinks.brokenCount)],
      ['Technologies', 'Detected Stack', report.technologies.map((t) => `${t.name} (${t.category})`).join('; ')],
      ['Traffic', 'Traffic Status', report.trafficAndBacklinks.trafficEstimateStatus],
      ['Traffic', 'Backlinks Status', report.trafficAndBacklinks.backlinkAnalysisStatus],
      ['Traffic', 'Outbound Domains Count', String(report.trafficAndBacklinks.outboundDomainsCount)],
    ];
    for (const rec of report.recommendations) {
      rows.push(['Recommendation', `[${rec.priority}] ${rec.area}: ${rec.title}`, rec.detail]);
    }
    const esc = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    return ['Section,Metric,Value', ...rows.map((r) => r.map(esc).join(','))].join('\n');
  };

  const buildExcelTsvReport = () => {
    const rows: Array<Array<unknown>> = [
      ['Target URL', report.finalUrl, 'Summary'],
      ['Domain', report.domain, 'Summary'],
      ['Overall Score', `${report.overallScore}/100`, 'Scores'],
      ['SEO Score', `${report.scores.seo}/100`, 'Scores'],
      ['Performance Score', `${report.scores.performance}/100`, 'Scores'],
      ['Security Score', `${report.scores.security}/100`, 'Scores'],
      ['Mobile Score', `${report.scores.mobile}/100`, 'Scores'],
      ['Hosting Provider', `${report.hosting.provider} (${report.hosting.ipAddress})`, 'Infrastructure'],
      ['Registrar', report.domainInfo.registrar, 'Infrastructure'],
      ['Nameservers', report.domainInfo.nameservers.join('; '), 'Infrastructure'],
      ['SSL Status', `${report.ssl.valid ? 'Valid' : 'Invalid'} · ${report.ssl.issuer}`, 'SSL'],
      ['SEO Title', report.seo.title || '(Missing)', 'SEO'],
      ['Meta Description', report.seo.metaDescription || '(Missing)', 'SEO'],
      ['Latency / Size', `${report.performance.latencyMs} ms · ${Math.round(report.performance.htmlBytes / 1024)} KB`, 'Performance'],
      ['Mobile Friendly', report.mobile.mobileFriendly ? 'Yes' : 'No', 'Mobile'],
      ['Broken Links', `${report.brokenLinks.brokenCount} broken of ${report.brokenLinks.checkedCount} checked`, 'Broken Links'],
      ['Technologies', report.technologies.map((t) => `${t.name} [${t.category}]`).join('; '), 'Technologies'],
      ['Recommendations', report.recommendations.map((r) => `[${r.priority}] ${r.title}`).join(' | '), 'Recommendations'],
    ];
    return toExcelTsv(['Metric', 'Value', 'Category'], rows);
  };

  const handleDownloadPdf = () => {
    try {
      const pdfBytes = buildWebsiteAnalysisPdfBytes(report);
      triggerBinaryDownload(`${report.domain || 'website'}-audit-report.pdf`, pdfBytes, 'application/pdf');
      onNotify(`Downloaded PDF audit report for ${report.domain}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'PDF generation failed');
    }
  };

  const handleDownloadCsv = () => {
    triggerFileDownload(`${report.domain || 'website'}-audit-report.csv`, buildCsvReport(), 'text/csv;charset=utf-8');
    onNotify(`Downloaded CSV audit report for ${report.domain}.`);
  };

  const tabs: Array<{ id: AuditTabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Hosting, DNS & SSL', icon: Server },
    { id: 'seo', label: 'SEO & Meta Tags', icon: Search },
    { id: 'performance', label: 'Speed & Mobile', icon: Gauge },
    { id: 'security', label: 'Security Headers', icon: ShieldCheck },
    { id: 'broken-links', label: `Broken Links (${report.brokenLinks.checkedCount})`, icon: Link2Off },
    { id: 'tech', label: `Tech Stack (${report.technologies.length})`, icon: Cpu },
    { id: 'traffic', label: 'Traffic & Backlinks', icon: TrendingUp },
    { id: 'competitors', label: `Competitors (${report.competitors.length})`, icon: Users },
    { id: 'recommendations', label: `Actions (${report.recommendations.length})`, icon: Lightbulb },
  ];

  return (
    <div className="space-y-4 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs">
      {/* Header Banner + Export Bar */}
      <div className="p-4 rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-gradient-to-br from-slate-50 via-indigo-50/40 to-cyan-50/40 dark:from-slate-900/80 dark:via-indigo-950/25 dark:to-slate-900 space-y-3">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded-md bg-indigo-600 text-white font-bold text-[11px]">
                HTTP {report.status || 200}
              </span>
              <strong className="text-sm text-slate-900 dark:text-white truncate">{report.domain}</strong>
              <span className="text-[11px] text-slate-500">
                Analyzed {new Date(report.analyzedAt).toLocaleString()}
              </span>
            </div>
            <a
              href={report.finalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-mono text-[11px] text-blue-600 dark:text-blue-400 hover:underline break-all"
            >
              {report.finalUrl}
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="ext-extra-export-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold text-white bg-gradient-to-r from-rose-600 to-pink-600 hover:opacity-95 shadow-xs cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" /> Download PDF
            </button>
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="ext-extra-export-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold text-white bg-gradient-to-r from-indigo-600 to-blue-600 hover:opacity-95 shadow-xs cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Download CSV
            </button>
            <CopyButton
              label="Copy for Excel"
              variant="emerald"
              getText={buildExcelTsvReport}
              onCopied={onNotify}
            />
            <button
              type="button"
              onClick={() =>
                onSaveRecords([
                  {
                    title: `${report.domain} — Audit (${report.overallScore}/100)`,
                    url: report.finalUrl,
                    sourceUrl: report.targetUrl,
                    category: 'Website Research',
                    tags: [
                      `Score:${report.overallScore}`,
                      report.hosting.provider,
                      ...report.technologies.slice(0, 4).map((t) => t.name),
                    ].filter(Boolean),
                    verificationStatus: 'verified',
                    toolId: 'website-analyzer',
                    details: {
                      overallScore: report.overallScore,
                      scores: report.scores,
                      hosting: report.hosting.provider,
                      ipAddress: report.hosting.ipAddress,
                      sslValid: report.ssl.valid,
                      brokenLinks: report.brokenLinks.brokenCount,
                      technologies: report.technologies.map((t) => t.name),
                    },
                  },
                ])
              }
              className="ext-extra-save-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" /> Save to Workspace
            </button>
          </div>
        </div>

        {/* 5 Score Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <ScoreCircle
            label="Overall Score"
            score={report.overallScore}
            colorClass="text-indigo-600 dark:text-indigo-400"
          />
          <ScoreCircle
            label="SEO Audit"
            score={report.scores.seo}
            colorClass="text-blue-600 dark:text-blue-400"
          />
          <ScoreCircle
            label="Performance"
            score={report.scores.performance}
            colorClass="text-cyan-600 dark:text-cyan-400"
          />
          <ScoreCircle
            label="Security & SSL"
            score={report.scores.security}
            colorClass="text-emerald-600 dark:text-emerald-400"
          />
          <ScoreCircle
            label="Mobile Friendly"
            score={report.scores.mobile}
            colorClass="text-violet-600 dark:text-violet-400"
          />
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold border transition-all cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white border-transparent shadow-xs'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-4">
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Hosting Provider */}
            <div className="p-3.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Server className="w-4 h-4 text-indigo-500" /> Hosting Provider
              </div>
              <dl className="space-y-1.5 text-[11px]">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Provider:</dt>
                  <dd className="font-semibold text-right">{report.hosting.provider}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Server IP:</dt>
                  <dd className="font-mono text-right">{report.hosting.ipAddress || 'Unknown'}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">ASN Org:</dt>
                  <dd className="text-right truncate max-w-[170px]" title={report.hosting.asnOrg}>
                    {report.hosting.asnOrg || 'Unknown'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Network / Country:</dt>
                  <dd className="text-right">
                    {[report.hosting.networkName, report.hosting.country].filter(Boolean).join(' · ') || 'N/A'}
                  </dd>
                </div>
              </dl>
              {report.hosting.evidence && (
                <div className="text-[10px] font-mono text-slate-500 pt-1 border-t border-slate-100 dark:border-slate-800">
                  {report.hosting.evidence}
                </div>
              )}
            </div>

            {/* Domain & DNS */}
            <div className="p-3.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Globe className="w-4 h-4 text-blue-500" /> Domain & DNS
              </div>
              <dl className="space-y-1.5 text-[11px]">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Registrar:</dt>
                  <dd className="font-semibold text-right truncate max-w-[170px]">
                    {report.domainInfo.registrar || 'Not disclosed'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Created / Expires:</dt>
                  <dd className="font-mono text-right">
                    {report.domainInfo.createdDate ? report.domainInfo.createdDate.slice(0, 10) : 'N/A'} →{' '}
                    {report.domainInfo.expiresDate ? report.domainInfo.expiresDate.slice(0, 10) : 'N/A'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Email Auth:</dt>
                  <dd className="text-right font-semibold">
                    SPF: {report.domainInfo.spfPresent ? 'Yes' : 'No'} · DMARC:{' '}
                    {report.domainInfo.dmarcPresent ? 'Yes' : 'No'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 mb-0.5">Nameservers:</dt>
                  <dd className="font-mono text-[10px] text-slate-600 dark:text-slate-300 break-all">
                    {report.domainInfo.nameservers.join(', ') || 'None resolved'}
                  </dd>
                </div>
              </dl>
            </div>

            {/* SSL Certificate */}
            <div className="p-3.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                {report.ssl.valid ? (
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-rose-500" />
                )}
                SSL Certificate
              </div>
              <dl className="space-y-1.5 text-[11px]">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Status:</dt>
                  <dd className={`font-bold ${report.ssl.valid ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {report.ssl.valid ? 'Valid & Encrypted' : report.ssl.httpsEnabled ? 'Unverified / Self-Signed' : 'HTTP Only'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Issuer:</dt>
                  <dd className="text-right truncate max-w-[170px]">{report.ssl.issuer || 'Unknown'}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Protocol:</dt>
                  <dd className="font-mono text-right">{report.ssl.protocol || 'N/A'}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Valid Until:</dt>
                  <dd className="font-mono text-right">
                    {report.ssl.validTo || 'N/A'}
                    {report.ssl.daysRemaining !== null ? ` (${report.ssl.daysRemaining}d left)` : ''}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">HSTS Header:</dt>
                  <dd className="font-semibold text-right">{report.ssl.hstsEnabled ? 'Enabled' : 'Not detected'}</dd>
                </div>
              </dl>
            </div>
          </div>
        )}

        {activeTab === 'seo' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-bold text-slate-900 dark:text-white">On-Page Meta Tags</div>
                <div className="space-y-1.5 text-[11px]">
                  <div>
                    <span className="text-slate-500">Title ({report.seo.titleLength} chars): </span>
                    <span className="font-semibold">{report.metaTags.title || '(Missing)'}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Meta Description ({report.seo.descriptionLength} chars): </span>
                    <span>{report.metaTags.description || '(Missing)'}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Canonical: </span>
                    <span className="font-mono break-all">{report.metaTags.canonical || '(Not declared)'}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Robots: </span>
                    <span className="font-mono">{report.metaTags.robots || 'Default (index, follow)'}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">OG Title / Twitter Card: </span>
                    <span>{report.metaTags.ogTitle || 'Missing'} / {report.metaTags.twitterCard || 'Missing'}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Lang / Charset: </span>
                    <span className="font-mono">{report.metaTags.lang || 'unset'} / {report.metaTags.charset || 'unset'}</span>
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-bold text-slate-900 dark:text-white">SEO Checks ({report.seo.score}/100)</div>
                <div className="space-y-1.5">
                  {report.seo.checks.map((chk, idx) => (
                    <div key={idx} className="flex items-start gap-2 text-[11px]">
                      {chk.passed ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <span className="font-semibold">{chk.label}: </span>
                        <span className="text-slate-500">{chk.detail}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'performance' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Gauge className="w-4 h-4 text-cyan-500" /> Performance Audit ({report.performance.score}/100)
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="p-2 rounded bg-slate-50 dark:bg-slate-900">
                  <div className="text-slate-500">TTFB / Latency</div>
                  <div className="font-bold tabular-nums">{report.performance.latencyMs} ms</div>
                </div>
                <div className="p-2 rounded bg-slate-50 dark:bg-slate-900">
                  <div className="text-slate-500">HTML Payload</div>
                  <div className="font-bold tabular-nums">{Math.round(report.performance.htmlBytes / 1024)} KB</div>
                </div>
                <div className="p-2 rounded bg-slate-50 dark:bg-slate-900">
                  <div className="text-slate-500">Compression</div>
                  <div className="font-bold uppercase">{report.performance.compression}</div>
                </div>
                <div className="p-2 rounded bg-slate-50 dark:bg-slate-900">
                  <div className="text-slate-500">Scripts / Blocking</div>
                  <div className="font-bold tabular-nums">
                    {report.performance.scriptCount} / {report.performance.renderBlockingScripts}
                  </div>
                </div>
              </div>
              <div className="space-y-1 pt-1">
                {report.performance.checks.map((chk, idx) => (
                  <div key={idx} className="flex items-start gap-2 text-[11px]">
                    {chk.passed ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                    )}
                    <span>
                      <strong>{chk.label}:</strong> {chk.detail}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-violet-500" /> Mobile-Friendly ({report.mobile.score}/100)
              </div>
              <div className="text-[11px]">
                <span className="text-slate-500">Viewport Meta Tag: </span>
                <span className="font-mono">{report.mobile.viewportContent || '(Missing)'}</span>
              </div>
              <div className="space-y-1.5">
                {report.mobile.checks.map((chk, idx) => (
                  <div key={idx} className="flex items-start gap-2 text-[11px]">
                    {chk.passed ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                    )}
                    <span>
                      <strong>{chk.label}:</strong> {chk.detail}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'security' && (
          <div className="space-y-2">
            <div className="font-bold text-slate-900 dark:text-white">
              HTTP Security Headers & Transport Audit ({report.security.score}/100)
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {report.security.checks.map((chk, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 flex items-start gap-2 text-[11px]"
                >
                  {chk.passed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="font-semibold">{chk.label}</div>
                    <div className="text-slate-500 font-mono break-all">{chk.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'broken-links' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="font-bold text-slate-900 dark:text-white">
                Probed {report.brokenLinks.checkedCount} sample links — {report.brokenLinks.okCount} OK ·{' '}
                {report.brokenLinks.brokenCount} Broken / Unreachable
              </span>
              <CopyButton
                label="Copy Broken Links"
                getText={() =>
                  report.brokenLinks.items
                    .filter((i) => !i.ok)
                    .map((i) => `${i.status || 'ERR'}\t${i.url}\t${i.note}`)
                    .join('\n') || 'No broken links found in checked sample.'
                }
                onCopied={onNotify}
              />
            </div>
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-[#111827]">
              {report.brokenLinks.items.length === 0 ? (
                <div className="p-4 text-center text-slate-500">No HTTP links found on page to probe.</div>
              ) : (
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-50 dark:bg-slate-900">
                    <tr>
                      <th className="p-2.5">Checked URL</th>
                      <th className="p-2.5">HTTP</th>
                      <th className="p-2.5">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {report.brokenLinks.items.map((item, idx) => (
                      <tr key={idx}>
                        <td className="p-2.5 font-mono max-w-[340px] truncate">{item.url}</td>
                        <td className="p-2.5 font-mono">{item.status || 'ERR'}</td>
                        <td className="p-2.5">
                          <span className={item.ok ? 'text-emerald-600 font-semibold' : 'text-rose-600 font-semibold'}>
                            {item.ok ? 'Healthy' : item.note || 'Broken'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {activeTab === 'tech' && (
          <div className="space-y-2">
            <div className="font-bold text-slate-900 dark:text-white">
              Detected Technology Stack ({report.technologies.length})
            </div>
            {report.technologies.length === 0 ? (
              <div className="p-4 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-500">
                No public technology fingerprints detected in HTML/headers.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {report.technologies.map((tech) => (
                  <div
                    key={tech.name}
                    className="p-3 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-white">{tech.name}</div>
                      <div className="text-[11px] text-slate-500">{tech.category}</div>
                      <div className="text-[10px] font-mono text-slate-400 truncate mt-1">{tech.evidence}</div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                        tech.confidence === 'High'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : tech.confidence === 'Medium'
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {tech.confidence}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'traffic' && (
          <div className="space-y-3">
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-900 dark:text-amber-200 space-y-1">
              <div className="font-bold">Transparent Live Telemetry Policy</div>
              <p>{report.trafficAndBacklinks.note}</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="text-slate-500 font-semibold">Traffic Estimation Status</div>
                <div className="font-bold text-slate-900 dark:text-white">
                  {report.trafficAndBacklinks.trafficEstimateStatus}
                </div>
                <div className="text-slate-500 font-semibold pt-2">Inbound Backlink Index Status</div>
                <div className="font-bold text-slate-900 dark:text-white">
                  {report.trafficAndBacklinks.backlinkAnalysisStatus}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="font-bold text-slate-900 dark:text-white">
                  Detected Outbound Domains ({report.trafficAndBacklinks.outboundDomainsCount} domains ·{' '}
                  {report.trafficAndBacklinks.outboundLinksCount} links)
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {report.trafficAndBacklinks.outboundDomainsSample.length ? (
                    report.trafficAndBacklinks.outboundDomainsSample.map((dom) => (
                      <span
                        key={dom}
                        className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[11px]"
                      >
                        {dom}
                      </span>
                    ))
                  ) : (
                    <span className="text-slate-400">No external domains linked on landing page.</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'competitors' && (
          <div className="space-y-2">
            <div className="font-bold text-slate-900 dark:text-white">
              Competitor Comparison ({report.competitors.length})
            </div>
            {report.competitors.length === 0 ? (
              <div className="p-4 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-500">
                Enter 1–3 competitor URLs in the Competitor URLs box above and re-run to compare live benchmarks side by side.
              </div>
            ) : (
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto bg-white dark:bg-[#111827]">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-50 dark:bg-slate-900">
                    <tr>
                      <th className="p-2.5">Website / Competitor</th>
                      <th className="p-2.5">Overall</th>
                      <th className="p-2.5">SEO</th>
                      <th className="p-2.5">Perf</th>
                      <th className="p-2.5">Security</th>
                      <th className="p-2.5">Mobile</th>
                      <th className="p-2.5">Latency</th>
                      <th className="p-2.5">Tech</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    <tr className="bg-indigo-50/50 dark:bg-indigo-950/20 font-semibold">
                      <td className="p-2.5 font-mono">{report.domain} (Primary)</td>
                      <td className="p-2.5 tabular-nums">{report.overallScore}</td>
                      <td className="p-2.5 tabular-nums">{report.scores.seo}</td>
                      <td className="p-2.5 tabular-nums">{report.scores.performance}</td>
                      <td className="p-2.5 tabular-nums">{report.scores.security}</td>
                      <td className="p-2.5 tabular-nums">{report.scores.mobile}</td>
                      <td className="p-2.5 tabular-nums">{report.performance.latencyMs} ms</td>
                      <td className="p-2.5 tabular-nums">{report.technologies.length}</td>
                    </tr>
                    {report.competitors.map((comp) => (
                      <tr key={comp.url}>
                        <td className="p-2.5 font-mono">
                          {comp.domain}
                          {comp.error ? (
                            <span className="block text-[10px] text-rose-500">{comp.error}</span>
                          ) : null}
                        </td>
                        <td className="p-2.5 tabular-nums font-bold">{comp.overallScore}</td>
                        <td className="p-2.5 tabular-nums">{comp.seoScore}</td>
                        <td className="p-2.5 tabular-nums">{comp.performanceScore}</td>
                        <td className="p-2.5 tabular-nums">{comp.securityScore}</td>
                        <td className="p-2.5 tabular-nums">{comp.mobileScore}</td>
                        <td className="p-2.5 tabular-nums">{comp.latencyMs} ms</td>
                        <td className="p-2.5 tabular-nums">{comp.techCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === 'recommendations' && (
          <div className="space-y-2">
            <div className="font-bold text-slate-900 dark:text-white">
              Prioritized Action Plan ({report.recommendations.length})
            </div>
            <div className="space-y-2">
              {report.recommendations.map((rec, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 flex items-start gap-3"
                >
                  <span
                    className={`px-2 py-0.5 rounded font-bold text-[10px] uppercase shrink-0 ${
                      rec.priority === 'High'
                        ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        : rec.priority === 'Medium'
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                    }`}
                  >
                    {rec.priority}
                  </span>
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      {rec.area}: {rec.title}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{rec.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
