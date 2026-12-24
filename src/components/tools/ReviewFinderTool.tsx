import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Briefcase,
  Calendar,
  Check,
  ChevronRight,
  Copy,
  Crown,
  Download,
  ExternalLink,
  Filter,
  Layers,
  LayoutGrid,
  Loader2,
  MapPin,
  Quote,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import {
  analyzeReviewsLocally,
  buildBbbSearchUrl,
  buildYelpSearchUrl,
  detectReviewSearchMode,
  exportReviewsToCsv,
  exportReviewsToJson,
  formatReviewsTextCopy,
  LocalAnalysisResult,
  REVIEW_CATEGORIES,
  REVIEW_EXPORT_HEADERS,
  ReviewPlatform,
  ReviewRecord,
  reviewRecordToRow,
  ReviewSearchResponse,
  SearchMode,
  searchReviewsClient,
  SearchStatus,
  SourceSearchState,
} from '../../lib/reviewFinder';
import { downloadXlsxFile } from '../../lib/xlsxExporter';
import { triggerFileDownload } from '../../lib/processors';
import { ToolkitSettings, WorkspaceRecord } from '../../types/toolkit';

interface ReviewFinderToolProps {
  settings: ToolkitSettings;
  onOpenSettings?: (section?: string) => void;
  onSaveRecords?: (records: Omit<WorkspaceRecord, 'id' | 'createdAt'>[]) => Promise<void>;
  onRecordRun?: (summary: string, duplicatesDelta?: number, extra?: Record<string, unknown>) => Promise<void>;
  onNotify: (msg: string) => void;
  guardRun?: <T>(fn: () => Promise<T>) => Promise<T>;
}

type ResultFilter = 'all' | '1star' | '5star' | 'yelp' | 'bbb' | 'exact' | 'similar';

function YelpTextEmblem({ compact = false }: { compact?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1 font-extrabold tracking-tight text-white select-none ${compact ? 'text-[15px]' : 'text-[22px]'}`}>
      <span>yelp</span>
      <svg
        width={compact ? 14 : 20}
        height={compact ? 14 : 20}
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M12 2l2.1 6.4H21l-5.4 3.9 2 6.5L12 14.9 6.4 18.8l2-6.5L3 8.4h6.9L12 2z" />
      </svg>
    </span>
  );
}

function BbbTextEmblem({ compact = false, onLight = false }: { compact?: boolean; onLight?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1 font-extrabold tracking-tight select-none ${compact ? (onLight ? 'text-[11px] text-[#0369A1]' : 'text-[13px] text-white') : 'text-[21px] text-white'}`}>
      <span className={`inline-flex items-center justify-center rounded-md border font-black ${compact ? (onLight ? 'w-4 h-4 text-[9px] border-[#0284C7]/45 bg-[#0284C7]/10 text-[#0284C7]' : 'w-5 h-5 text-[10px] border-white/60 bg-white/15 text-white') : 'w-7 h-7 text-[12px] border-white/50 bg-white/15 text-white'}`}>
        B
      </span>
      <span>
        BBB<sup className="text-[9px] font-bold ml-0.5">®</sup>
      </span>
    </span>
  );
}

export function ReviewFinderTool({
  onSaveRecords,
  onRecordRun,
  onNotify,
  guardRun,
}: ReviewFinderToolProps) {
  const [businessName, setBusinessName] = useState('');
  const [location, setLocation] = useState('');
  const [category, setCategory] = useState<string>('Any Category');
  const [searchMode, setSearchMode] = useState<SearchMode>('auto');
  const [wantOneStar, setWantOneStar] = useState(true);
  const [wantFiveStar, setWantFiveStar] = useState(true);
  const [useYelp, setUseYelp] = useState(true);
  const [useBbb, setUseBbb] = useState(true);
  const [mode, setMode] = useState<'basic' | 'ai'>('basic');

  const [status, setStatus] = useState<SearchStatus>('Ready');
  const [statusMessage, setStatusMessage] = useState('Enter a service name (e.g. Plumbing, Roofing) or business name to search Yelp & BBB.');
  const [validationError, setValidationError] = useState('');
  const [isSearching, setIsSearching] = useState(false);

  const [result, setResult] = useState<ReviewSearchResponse | null>(null);
  const [sourceStates, setSourceStates] = useState<Record<ReviewPlatform, SourceSearchState> | null>(null);
  const [activeFilter, setActiveFilter] = useState<ResultFilter>('all');
  const [showAllExpanded, setShowAllExpanded] = useState(false);

  const [aiAnalysis, setAiAnalysis] = useState<LocalAnalysisResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  const effectiveSearchTerm = businessName.trim() || (category !== 'Any Category' ? category : '');
  const detectedModePreview = detectReviewSearchMode(businessName, category, searchMode);

  const exactRecords = result?.exactResults || [];
  const similarRecords = result?.similarResults || [];
  const allRecords = useMemo(() => [...exactRecords, ...similarRecords], [exactRecords, similarRecords]);

  const metrics = useMemo(() => {
    const yelp = allRecords.filter((r) => r.platform === 'yelp').length;
    const bbb = allRecords.filter((r) => r.platform === 'bbb').length;
    const oneStar = allRecords.filter((r) => r.ratingBucket === '1').length;
    const fiveStar = allRecords.filter((r) => r.ratingBucket === '5').length;
    return { total: allRecords.length, yelp, bbb, oneStar, fiveStar };
  }, [allRecords]);

  const filterRecord = (r: ReviewRecord): boolean => {
    if (activeFilter === '1star') return r.ratingBucket === '1';
    if (activeFilter === '5star') return r.ratingBucket === '5';
    if (activeFilter === 'yelp') return r.platform === 'yelp';
    if (activeFilter === 'bbb') return r.platform === 'bbb';
    if (activeFilter === 'exact') return r.matchType === 'exact' || r.matchType === 'category';
    if (activeFilter === 'similar') return r.matchType === 'similar';
    return true;
  };

  const filteredPrimary = useMemo(() => exactRecords.filter(filterRecord), [exactRecords, activeFilter]);
  const filteredExactOnly = useMemo(() => filteredPrimary.filter((r) => r.matchType === 'exact'), [filteredPrimary]);
  const filteredCategoryOnly = useMemo(() => filteredPrimary.filter((r) => r.matchType === 'category'), [filteredPrimary]);
  const filteredSimilar = useMemo(() => similarRecords.filter(filterRecord), [similarRecords, activeFilter]);
  const visibleRecords = useMemo(() => [...filteredPrimary, ...filteredSimilar], [filteredPrimary, filteredSimilar]);

  const localAnalysis = useMemo(
    () => (allRecords.length > 0 ? analyzeReviewsLocally(allRecords) : null),
    [allRecords]
  );

  const runSearch = async () => {
    const cleanName = businessName.trim() || (category !== 'Any Category' ? category : '');
    if (!cleanName) {
      setValidationError('Please enter a service name, business name, or select a category.');
      return;
    }
    const sources: ReviewPlatform[] = [];
    if (useYelp) sources.push('yelp');
    if (useBbb) sources.push('bbb');
    if (sources.length === 0) {
      setValidationError('Select at least one source (Yelp or BBB).');
      return;
    }
    const ratings: Array<1 | 5> = [];
    if (wantOneStar) ratings.push(1);
    if (wantFiveStar) ratings.push(5);
    if (ratings.length === 0) {
      setValidationError('Select at least one star filter (1★ or 5★).');
      return;
    }

    setValidationError('');
    setIsSearching(true);
    setAiAnalysis(null);
    setActiveFilter('all');
    const searchingLabel: SearchStatus = sources.includes('bbb') ? 'Searching BBB' : 'Searching Yelp';
    setStatus(searchingLabel);
    setStatusMessage(`Searching ${sources.map((s) => s.toUpperCase()).join(' & ')} (${detectedModePreview === 'service' ? 'Service Category' : 'Specific Business'}) for "${cleanName}"...`);

    const controller = new AbortController();
    abortRef.current = controller;

    const execute = async () => {
      try {
        const resp = await searchReviewsClient(
          {
            businessName: businessName.trim(),
            location: location.trim(),
            category,
            searchMode,
            ratings,
            sources,
            includeSimilarFallback: true,
          },
          controller.signal
        );
        setResult(resp);
        setSourceStates(resp.sources);
        setStatus(resp.status);
        const totalFound = resp.exactResults.length + resp.similarResults.length;
        const primaryLabel = resp.resolvedMode === 'service' ? 'service-matched' : 'exact match';
        setStatusMessage(
          totalFound > 0
            ? `${resp.status}: ${resp.exactResults.length} ${primaryLabel}, ${resp.similarResults.length} similar nearby.`
            : resp.note || 'No matching public listings found.'
        );
        if (onRecordRun) {
          await onRecordRun(`Review Finder: "${cleanName}" (${totalFound} record(s))`, 0, {
            recordsProcessed: totalFound,
          });
        }
        onNotify(`Review Finder completed (${totalFound} record${totalFound === 1 ? '' : 's'}).`);
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') {
          setStatus('Cancelled');
          setStatusMessage('Search cancelled. Any previously collected results are preserved.');
        } else {
          setStatus('Error');
          const msg = err instanceof Error ? err.message : 'Unable to complete review search.';
          setStatusMessage(msg);
          onNotify(msg);
        }
      } finally {
        setIsSearching(false);
        abortRef.current = null;
      }
    };

    if (guardRun) {
      await guardRun(execute).catch((e) => {
        setIsSearching(false);
        setStatus('Error');
        setStatusMessage(e instanceof Error ? e.message : 'Blocked by settings.');
      });
    } else {
      await execute();
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
  };

  const runAiClustering = async () => {
    if (allRecords.length === 0) {
      onNotify('Run a search first before analyzing reviews.');
      return;
    }
    setAiLoading(true);
    try {
      const resp = await fetch('/api/ai-mode/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          toolId: 'review-finder',
          input: { records: allRecords },
        }),
      });
      const data = await resp.json().catch(() => null);
      if (data?.ok) {
        const rows = Array.isArray(data.rows) ? data.rows : [];
        setAiAnalysis({
          engine: data.mode === 'ai' ? 'ai-gemini' : 'local-rule-based',
          label: String(data.model || 'Local Rule-Based Analysis (No AI API Configured)'),
          topics: rows.map((row: Record<string, unknown>) => ({
            topic: String(row.topic || 'General'),
            count: Number(row.oneStarMentions || 0) + Number(row.fiveStarMentions || 0),
            sentiment:
              String(row.sentiment || '').toLowerCase() === 'negative'
                ? 'negative'
                : String(row.sentiment || '').toLowerCase() === 'positive'
                ? 'positive'
                : 'mixed',
          })),
          oneStarThemes: rows
            .filter((r: Record<string, unknown>) => Number(r.oneStarMentions || 0) > 0)
            .map((r: Record<string, unknown>) => String(r.topic || '')),
          fiveStarThemes: rows
            .filter((r: Record<string, unknown>) => Number(r.fiveStarMentions || 0) > 0)
            .map((r: Record<string, unknown>) => String(r.topic || '')),
          summary: String(data.summary || ''),
        });
      } else {
        setAiAnalysis(localAnalysis);
      }
    } catch {
      setAiAnalysis(localAnalysis);
    } finally {
      setAiLoading(false);
    }
  };

  const handleCopy = async (text: string, label: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      onNotify(`${label} copied.`);
    } catch {
      onNotify('Clipboard access denied by browser.');
    }
  };

  const handleClear = () => {
    abortRef.current?.abort();
    setResult(null);
    setSourceStates(null);
    setAiAnalysis(null);
    setStatus('Ready');
    setStatusMessage('Results cleared. Enter a business name to search.');
    setValidationError('');
    setActiveFilter('all');
  };

  const handleSaveToWorkspace = async () => {
    if (!onSaveRecords || visibleRecords.length === 0) return;
    await onSaveRecords(
      visibleRecords.map((r) => ({
        title: `${r.businessName} (${r.platform.toUpperCase()}${r.rating ? ` ${r.rating}★` : ''})`,
        url: r.sourceUrl,
        sourceUrl: r.sourceUrl,
        category: 'Business Research',
        tags: ['review-finder', r.platform, r.matchType],
        collectedAt: result?.collectedAt || new Date().toISOString(),
        verificationStatus: r.matchType === 'exact' ? 'verified' : 'unverified',
        toolId: 'review-finder',
        details: {
          platform: r.platform,
          matchType: r.matchType,
          rating: r.rating,
          collectionStatus: r.collectionStatus,
          reviewText: r.reviewText,
          reviewDate: r.reviewDate,
        },
      }))
    );
    onNotify(`Saved ${visibleRecords.length} record(s) to Data Workspace.`);
  };

  const renderStarPill = (rec: ReviewRecord) => {
    if (rec.rating !== null && rec.rating !== undefined) {
      const clamped = Math.max(1, Math.min(5, Math.round(rec.rating)));
      const glyphs = `${'★'.repeat(clamped)}${'☆'.repeat(5 - clamped)}`;
      const isOne = rec.ratingBucket === '1';
      return (
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border ${
            isOne
              ? 'bg-rose-500/25 text-rose-200 border-rose-400/50'
              : 'bg-amber-400/25 text-amber-200 border-amber-300/55'
          }`}
        >
          <span className="tracking-tight">{glyphs}</span>
          <span>{rec.rating}★</span>
        </span>
      );
    }
    if (rec.overallRating !== null && rec.overallRating !== undefined) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-400/20 text-amber-200 border border-amber-300/50">
          <span>★ {rec.overallRating}★</span>
          {rec.totalReviewCount !== null && <span className="text-amber-100/80 font-bold">({rec.totalReviewCount})</span>}
        </span>
      );
    }
    if (rec.platform === 'bbb' && rec.bbbRating) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/20 text-sky-200 border border-sky-300/45">
          <span>★ —</span>
          <span>· BBB {rec.bbbRating}{rec.bbbAccredited ? ' ✓' : ''}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-700/60 text-slate-300 border border-slate-500/35">
        <span>★ See Link</span>
      </span>
    );
  };

  const renderCard = (rec: ReviewRecord) => {
    const isYelp = rec.platform === 'yelp';
    const isRestricted = rec.collectionStatus === 'Access Restricted';
    const isBbbPolicy = rec.collectionStatus === 'Source Link Only (BBB Policy)';

    return (
      <div
        key={rec.id}
        className={`rounded-2xl border p-3 transition-all ${
          rec.matchType === 'similar'
            ? 'bg-[#1a153a]/90 border-amber-400/45 shadow-[0_0_16px_rgba(245,158,11,0.12)]'
            : 'bg-[#0b133a]/90 border-cyan-400/35 shadow-[0_0_20px_rgba(56,189,248,0.12)]'
        }`}
      >
        <div className="flex items-start gap-2.5">
          <div
            className={`shrink-0 w-12 h-12 rounded-xl flex items-center justify-center shadow-lg ${
              isYelp
                ? 'bg-gradient-to-br from-[#ef233c] to-[#b91c1c]'
                : 'bg-white'
            }`}
          >
            {isYelp ? <YelpTextEmblem compact /> : <BbbTextEmblem compact onLight />}
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-start justify-between gap-2 flex-wrap">
              <div className="min-w-0 flex-1">
                <h4 className="text-[14px] font-bold text-white leading-snug break-words">
                  {rec.businessName}
                </h4>
                {rec.businessLocation && (
                  <p className="flex items-center gap-1 text-[11px] text-slate-300 mt-0.5">
                    <MapPin className="w-3 h-3 text-cyan-300 shrink-0" />
                    <span className="break-words">{rec.businessLocation}</span>
                  </p>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0 flex-wrap">
                {renderStarPill(rec)}
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${
                    isYelp
                      ? 'bg-violet-500/80 text-white border border-violet-300/40'
                      : 'bg-sky-500/85 text-white border border-cyan-300/45'
                  }`}
                >
                  {isYelp ? 'Yelp' : 'BBB'}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                    rec.matchType === 'exact'
                      ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
                      : rec.matchType === 'category'
                      ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40'
                      : 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                  }`}
                >
                  {rec.matchType === 'exact' ? 'Exact Match' : rec.matchType === 'category' ? 'Service Match' : 'Similar'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap text-[11px]">
              {rec.rating !== null && rec.rating !== undefined && (
                <>
                  <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    <span>{rec.rating}★ Review</span>
                  </span>
                  <span className="text-slate-600">|</span>
                </>
              )}
              <span className="inline-flex items-center gap-1 text-red-300 font-semibold">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                <span>1★</span>
                <span className="text-slate-300">
                  ({rec.oneStarCount !== null ? rec.oneStarCount : '—'})
                </span>
              </span>
              <span className="text-slate-600">|</span>
              <span className="inline-flex items-center gap-1 text-sky-300 font-semibold">
                <Star className="w-3.5 h-3.5 fill-sky-400 text-sky-400" />
                <span>5★</span>
                <span className="text-slate-300">
                  ({rec.fiveStarCount !== null ? rec.fiveStarCount : '—'})
                </span>
              </span>
              {rec.bbbRating && (
                <>
                  <span className="text-slate-600">|</span>
                  <span className="text-sky-200 font-bold">
                    BBB {rec.bbbRating}{rec.bbbAccredited ? ' ✓' : ''}
                  </span>
                </>
              )}
              {rec.category && (
                <>
                  <span className="text-slate-600">|</span>
                  <span className="text-cyan-200/90 font-medium">{rec.category}</span>
                </>
              )}
              {rec.overallRating !== null && (
                <>
                  <span className="text-slate-600">|</span>
                  <span className="text-amber-300 font-semibold">
                    Avg {rec.overallRating}★
                    {rec.totalReviewCount !== null ? ` (${rec.totalReviewCount})` : ''}
                  </span>
                </>
              )}
              <span
                className={`ml-auto px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                  isRestricted
                    ? 'bg-rose-500/20 text-rose-200 border border-rose-400/35'
                    : isBbbPolicy
                    ? 'bg-sky-500/20 text-sky-200 border border-sky-400/35'
                    : 'bg-slate-700/60 text-slate-200 border border-slate-500/30'
                }`}
              >
                {rec.collectionStatus}
              </span>
            </div>

            {rec.reviewText ? (
              <div className="rounded-xl bg-[#070d29]/95 border border-cyan-400/20 px-3 py-2.5 text-[12px] text-slate-100 leading-relaxed space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="inline-flex items-center gap-1 font-bold text-cyan-300">
                    <Quote className="w-3 h-3 shrink-0" />
                    <span>{rec.isExcerpt ? 'Public Review Excerpt' : 'Full Public Review'}</span>
                  </span>
                  <span className="text-slate-400">{rec.reviewText.length} chars</span>
                </div>
                <p className="whitespace-pre-wrap break-words text-slate-100">{rec.reviewText}</p>
                {rec.isExcerpt && (
                  <span className="text-[10px] text-cyan-300/80 block">
                    Public source shows an abbreviated excerpt — open View Review for the complete text.
                  </span>
                )}
              </div>
            ) : (
              <div className="rounded-xl bg-[#070d29]/75 border border-white/10 px-3 py-2 text-[11px] text-slate-300 leading-relaxed">
                {rec.limitationNote}
              </div>
            )}

            {rec.topics && rec.topics.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {rec.topics.map((t) => (
                  <span
                    key={t}
                    className="px-1.5 py-0.5 rounded bg-indigo-500/25 border border-indigo-400/30 text-[10px] text-indigo-200"
                  >
                    {t}
                  </span>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-1 text-[11px] flex-wrap">
              <div className="flex items-center gap-3 text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-slate-400" />
                  <span>{rec.reviewDate || 'Date not exposed'}</span>
                </span>
                <span className="text-slate-600">|</span>
                <a
                  href={rec.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-cyan-300 hover:text-cyan-200 underline underline-offset-2"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>View Review</span>
                </a>
              </div>
              {rec.reviewText && (
                <button
                  type="button"
                  onClick={() => handleCopy(rec.reviewText, 'Full review')}
                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-300 hover:text-white px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 border border-white/10"
                >
                  <Copy className="w-3 h-3" />
                  <span>Copy Full Review</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      className="w-full max-w-[560px] mx-auto rounded-3xl p-3.5 sm:p-4 text-white relative overflow-hidden border border-cyan-400/30 shadow-[0_20px_60px_rgba(4,9,38,0.65)]"
      style={{
        background:
          'radial-gradient(circle at 12% 8%, rgba(56,189,248,0.22), transparent 36%), radial-gradient(circle at 88% 14%, rgba(168,85,247,0.26), transparent 40%), linear-gradient(180deg, #050a26 0%, #0d1244 48%, #170e45 100%)',
      }}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2.5 flex-wrap mb-2.5">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-full p-[2px] bg-gradient-to-br from-cyan-300 via-blue-500 to-fuchsia-500 shadow-[0_0_20px_rgba(56,189,248,0.5)] shrink-0">
            <div className="w-full h-full rounded-full bg-[#0b123b] flex items-center justify-center relative">
              <Search className="w-5 h-5 text-cyan-300" />
              <Star className="w-3 h-3 text-amber-400 fill-amber-400 absolute top-1.5 right-1.5" />
            </div>
          </div>
          <div>
            <h2 className="text-xl sm:text-[22px] font-black tracking-tight leading-none">
              <span className="text-white">Review </span>
              <span className="text-[#FACC15]">Finder</span>
            </h2>
            <p className="text-[11px] text-cyan-100/85 mt-0.5 flex items-center gap-1">
              <span>Find</span>
              <span className="text-amber-300 font-bold">1★</span>
              <span>&amp;</span>
              <span className="text-amber-300 font-bold">5★</span>
              <span>Reviews from Yelp &amp; BBB</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#1a1345]/90 border border-amber-400/50 text-amber-300 text-[10px] font-bold shadow-[0_0_14px_rgba(250,204,21,0.2)]">
            <Crown className="w-3 h-3 fill-amber-400 text-amber-400" />
            <span>Pro Tool</span>
          </span>
        </div>
      </div>

      {/* Compact Basic / AI Mode Switcher */}
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#070d2c]/90 border border-blue-400/25 mb-2.5">
        <button
          type="button"
          onClick={() => setMode('basic')}
          className={`py-1 px-2.5 rounded-lg text-[11px] font-bold transition-all ${
            mode === 'basic'
              ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-[0_0_12px_rgba(34,211,238,0.35)]'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          Basic Mode (No API Key)
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('ai');
            if (allRecords.length > 0 && !aiAnalysis) runAiClustering();
          }}
          className={`py-1 px-2.5 rounded-lg text-[11px] font-bold transition-all flex items-center justify-center gap-1.5 ${
            mode === 'ai'
              ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-[0_0_12px_rgba(168,85,247,0.35)]'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>AI Topic Mode</span>
        </button>
      </div>

      {/* Business / Service Search Card */}
      <div className="rounded-2xl border border-cyan-400/45 bg-[#0b1342]/75 backdrop-blur-sm p-3 mb-2.5 shadow-[0_0_22px_rgba(37,99,235,0.2)] space-y-2">
        <div>
          <div className="flex items-center justify-between gap-2 flex-wrap mb-1.5">
            <label className="flex items-center gap-1.5 text-[12px] font-bold text-white">
              <Briefcase className="w-3.5 h-3.5 text-amber-400" />
              <span>Service or Business Name</span>
            </label>
            <div className="inline-flex rounded-lg bg-[#070d2c] border border-blue-400/30 p-0.5 gap-0.5">
              {(
                [
                  ['auto', 'Auto Detect'],
                  ['service', 'Service / Category'],
                  ['business', 'Specific Business'],
                ] as Array<[SearchMode, string]>
              ).map(([mId, mLbl]) => (
                <button
                  key={mId}
                  type="button"
                  onClick={() => setSearchMode(mId)}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-all ${
                    searchMode === mId
                      ? 'bg-cyan-500/30 text-cyan-200 border border-cyan-300/50'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {mLbl}
                </button>
              ))}
            </div>
          </div>
          <div className="relative">
            <Store className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={businessName}
              onChange={(e) => {
                setBusinessName(e.target.value);
                if (validationError) setValidationError('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !isSearching) runSearch();
              }}
              placeholder="e.g. Plumbing, Roofing, Locksmith, or Starbucks..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#070d2c] border border-blue-400/35 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-300 focus:ring-2 focus:ring-cyan-400/25"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-2">
          <div>
            <label className="flex items-center gap-1.5 text-[11px] font-bold text-white mb-1">
              <MapPin className="w-3.5 h-3.5 text-sky-300" />
              <span>Location</span>
              <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <div className="relative">
              <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !isSearching) runSearch();
                }}
                placeholder="City, State, ZIP Code"
                className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-[#070d2c] border border-blue-400/35 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-300"
              />
            </div>
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-[11px] font-bold text-white mb-1">
              <LayoutGrid className="w-3.5 h-3.5 text-sky-300" />
              <span>Category</span>
              <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-1.5 rounded-xl bg-[#070d2c] border border-blue-400/35 text-xs text-white focus:outline-none focus:border-cyan-300"
            >
              {REVIEW_CATEGORIES.map((c) => (
                <option key={c} value={c} className="bg-[#0b1342] text-white">
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Compact Side-by-Side Filters & Source Selection */}
      <div className="grid grid-cols-1 min-[440px]:grid-cols-2 gap-2.5 mb-2.5">
        <div className="rounded-2xl border border-violet-400/50 bg-[#121048]/75 p-2.5 shadow-[0_0_20px_rgba(139,92,246,0.2)]">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-white mb-1.5">
            <Filter className="w-3.5 h-3.5 text-cyan-300" />
            <span>Review Filters</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setWantOneStar((v) => !v)}
              className={`flex items-center gap-1.5 px-2 py-2 rounded-xl border text-left transition-all ${
                wantOneStar
                  ? 'bg-[#071036] border-cyan-400/60 text-white'
                  : 'bg-[#070d29]/50 border-white/10 text-slate-400'
              }`}
            >
              <span
                className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                  wantOneStar ? 'bg-blue-500 border-cyan-300 text-white' : 'border-slate-500 bg-transparent'
                }`}
              >
                {wantOneStar && <Check className="w-3 h-3" />}
              </span>
              <Star className="w-3.5 h-3.5 text-rose-500 fill-rose-500 shrink-0" />
              <span className="text-[11px] font-bold whitespace-nowrap">
                <span className="text-amber-300">1★</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setWantFiveStar((v) => !v)}
              className={`flex items-center gap-1.5 px-2 py-2 rounded-xl border text-left transition-all ${
                wantFiveStar
                  ? 'bg-[#071036] border-cyan-400/60 text-white'
                  : 'bg-[#070d29]/50 border-white/10 text-slate-400'
              }`}
            >
              <span
                className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                  wantFiveStar ? 'bg-blue-500 border-cyan-300 text-white' : 'border-slate-500 bg-transparent'
                }`}
              >
                {wantFiveStar && <Check className="w-3 h-3" />}
              </span>
              <Star className="w-3.5 h-3.5 text-sky-400 fill-sky-400 shrink-0" />
              <span className="text-[11px] font-bold whitespace-nowrap">
                <span className="text-amber-300">5★</span>
              </span>
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-indigo-400/50 bg-[#0d1142]/80 p-2.5 shadow-[0_0_20px_rgba(99,102,241,0.2)]">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-white mb-1.5">
            <Layers className="w-3.5 h-3.5 text-cyan-300" />
            <span>Select Source</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setUseYelp((v) => !v)}
              className={`relative rounded-xl px-2 py-1.5 flex items-center justify-center gap-1.5 border-2 transition-all ${
                useYelp
                  ? 'bg-gradient-to-r from-[#dc1c2e] to-[#f43f5e] border-white/60 shadow-[0_0_16px_rgba(244,63,94,0.4)]'
                  : 'bg-[#1a1530] border-white/15 opacity-55'
              }`}
            >
              <YelpTextEmblem compact />
              <span
                className={`w-4 h-4 rounded-full flex items-center justify-center border ml-auto shrink-0 ${
                  useYelp ? 'bg-blue-500 border-white text-white' : 'border-white/40'
                }`}
              >
                {useYelp && <Check className="w-2.5 h-2.5" />}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setUseBbb((v) => !v)}
              className={`relative rounded-xl px-2 py-1.5 flex items-center justify-center gap-1.5 border-2 transition-all ${
                useBbb
                  ? 'bg-gradient-to-r from-[#0284c7] to-[#0ea5e9] border-cyan-200/75 shadow-[0_0_16px_rgba(14,165,233,0.4)]'
                  : 'bg-[#121e38] border-white/15 opacity-55'
              }`}
            >
              <BbbTextEmblem compact />
              <span
                className={`w-4 h-4 rounded-full flex items-center justify-center border ml-auto shrink-0 ${
                  useBbb ? 'bg-blue-500 border-white text-white' : 'border-white/40'
                }`}
              >
                {useBbb && <Check className="w-2.5 h-2.5" />}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Validation error */}
      {validationError && (
        <div className="mb-2.5 rounded-xl border border-rose-400/50 bg-rose-500/20 px-3 py-2 text-xs text-rose-100 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{validationError}</span>
        </div>
      )}

      {/* Main CTA */}
      <div className="flex gap-2 mb-2.5">
        <button
          type="button"
          onClick={runSearch}
          disabled={isSearching}
          className="flex-1 py-2.5 px-4 rounded-2xl font-black text-sm tracking-wide text-white flex items-center justify-center gap-2 border border-white/45 transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-75 shadow-[0_0_24px_rgba(56,189,248,0.4),0_0_28px_rgba(232,121,249,0.3)]"
          style={{
            background: 'linear-gradient(90deg, #06b6d4 0%, #2563eb 38%, #9333ea 74%, #ec4899 100%)',
          }}
        >
          {isSearching ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{status}...</span>
            </>
          ) : (
            <>
              <Search className="w-4 h-4" />
              <span>FIND REVIEWS</span>
              <ChevronRight className="w-4 h-4 ml-0.5" />
            </>
          )}
        </button>

        {isSearching && (
          <button
            type="button"
            onClick={handleCancel}
            className="px-3.5 rounded-2xl bg-rose-600/80 hover:bg-rose-600 border border-rose-300/40 text-xs font-bold text-white flex items-center gap-1"
          >
            <X className="w-4 h-4" />
            <span>Cancel</span>
          </button>
        )}
      </div>

      {/* Live status bar */}
      <div className="rounded-xl bg-[#070d2b]/85 border border-blue-400/25 px-2.5 py-1.5 mb-2.5 space-y-1 text-[11px]">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`px-2 py-0.5 rounded-md font-bold shrink-0 ${
                status === 'Completed'
                  ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40'
                  : status === 'Access Restricted' || status === 'Error'
                  ? 'bg-rose-500/25 text-rose-200 border border-rose-400/40'
                  : status === 'Partially Completed'
                  ? 'bg-amber-500/25 text-amber-200 border border-amber-400/40'
                  : 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/35'
              }`}
            >
              {status}
            </span>
            <span className="text-slate-200 truncate">{statusMessage}</span>
          </div>
          {sourceStates && (
            <div className="flex items-center gap-2 text-[10px]">
              {useYelp && (
                <span className="text-rose-200">
                  Yelp: <strong>{sourceStates.yelp.status}</strong>
                </span>
              )}
              {useBbb && (
                <span className="text-sky-200">
                  BBB: <strong>{sourceStates.bbb.status}</strong>
                </span>
              )}
            </div>
          )}
        </div>
        {effectiveSearchTerm && (
          <div className="flex items-center gap-2 flex-wrap pt-1 border-t border-white/10 text-[10px]">
            <span className="text-slate-400">Direct Search Tabs:</span>
            {useYelp && (
              <a
                href={buildYelpSearchUrl(effectiveSearchTerm, location)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/20 border border-rose-400/35 text-rose-200 hover:text-white font-semibold"
              >
                <ExternalLink className="w-2.5 h-2.5" />
                <span>Open Yelp ({effectiveSearchTerm})</span>
              </a>
            )}
            {useBbb && (
              <a
                href={buildBbbSearchUrl(effectiveSearchTerm, location)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400/35 text-sky-200 hover:text-white font-semibold"
              >
                <ExternalLink className="w-2.5 h-2.5" />
                <span>Open BBB ({effectiveSearchTerm})</span>
              </a>
            )}
          </div>
        )}
      </div>

      {/* AI / Local Topic Clustering Panel */}
      {mode === 'ai' && (
        <div className="rounded-2xl border border-fuchsia-400/40 bg-[#140e40]/85 p-3.5 mb-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 text-xs font-bold text-fuchsia-200">
              <Sparkles className="w-4 h-4" />
              <span>{(aiAnalysis || localAnalysis)?.label || 'Topic & Sentiment Organizer'}</span>
            </div>
            <button
              type="button"
              onClick={runAiClustering}
              disabled={aiLoading || allRecords.length === 0}
              className="px-2.5 py-1 rounded-lg bg-fuchsia-600/80 hover:bg-fuchsia-600 text-[11px] font-bold text-white disabled:opacity-50"
            >
              {aiLoading ? 'Analyzing...' : 'Analyze Collected Reviews'}
            </button>
          </div>
          <p className="text-[11px] text-slate-200 leading-relaxed">
            {(aiAnalysis || localAnalysis)?.summary ||
              'Clusters ONLY real collected review excerpts (never generates fake reviews).'}
          </p>
          {(aiAnalysis || localAnalysis)?.topics?.length ? (
            <div className="flex flex-wrap gap-1.5">
              {(aiAnalysis || localAnalysis)!.topics.map((t) => (
                <span
                  key={t.topic}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold border ${
                    t.sentiment === 'negative'
                      ? 'bg-rose-500/20 text-rose-200 border-rose-400/35'
                      : t.sentiment === 'positive'
                      ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35'
                      : 'bg-amber-500/20 text-amber-200 border-amber-400/35'
                  }`}
                >
                  {t.topic} ({t.count})
                </span>
              ))}
            </div>
          ) : null}
        </div>
      )}

      {/* Results Card */}
      <div className="rounded-2xl border border-cyan-400/40 bg-[#080f33]/85 p-3.5 space-y-3 shadow-[0_0_24px_rgba(37,99,235,0.18)]">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-amber-400" />
            <h3 className="text-base font-extrabold text-white">Results</h3>
          </div>
          <button
            type="button"
            onClick={() => setShowAllExpanded((v) => !v)}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-violet-600/45 border border-violet-300/40 text-[11px] font-bold text-white hover:bg-violet-600/65"
          >
            <span>{showAllExpanded ? 'Compact' : 'View All'}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-5 gap-1.5 text-center">
          {[
            { label: 'Total', val: metrics.total, cls: 'text-white' },
            { label: 'Yelp', val: metrics.yelp, cls: 'text-rose-300' },
            { label: 'BBB', val: metrics.bbb, cls: 'text-sky-300' },
            { label: '1★', val: metrics.oneStar, cls: 'text-amber-300' },
            { label: '5★', val: metrics.fiveStar, cls: 'text-cyan-300' },
          ].map((k) => (
            <div key={k.label} className="rounded-xl bg-[#0b1544] border border-white/10 py-1.5">
              <div className={`text-sm font-black ${k.cls}`}>{k.val}</div>
              <div className="text-[10px] text-slate-400 font-semibold">{k.label}</div>
            </div>
          ))}
        </div>

        {/* Filter Chips */}
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['all', 'All'],
              ['1star', '1 Star'],
              ['5star', '5 Stars'],
              ['yelp', 'Yelp'],
              ['bbb', 'BBB'],
              ['exact', result?.resolvedMode === 'service' ? 'Service Matches' : 'Exact Business'],
              ['similar', 'Similar Businesses'],
            ] as Array<[ResultFilter, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveFilter(id)}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-all ${
                activeFilter === id
                  ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white border-cyan-200/70'
                  : 'bg-[#0b1544] text-slate-300 border-white/10 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Result Management Toolbar */}
        {allRecords.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => handleCopy(formatReviewsTextCopy(visibleRecords), 'All results')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-[10px] font-bold text-white border border-white/15"
            >
              <Copy className="w-3 h-3" />
              <span>Copy All Results</span>
            </button>
            <button
              type="button"
              onClick={() =>
                handleCopy(
                  visibleRecords.map((r) => r.reviewText || r.limitationNote).filter(Boolean).join('\n\n'),
                  'Review text'
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-[10px] font-bold text-white border border-white/15"
            >
              <Copy className="w-3 h-3" />
              <span>Copy Review Text</span>
            </button>
            <button
              type="button"
              onClick={() => triggerFileDownload('review-finder-results.csv', exportReviewsToCsv(visibleRecords), 'text/csv;charset=utf-8')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-[10px] font-bold text-cyan-100 border border-cyan-400/35"
            >
              <Download className="w-3 h-3" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={() => triggerFileDownload('review-finder-results.json', exportReviewsToJson(visibleRecords), 'application/json')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-violet-500/20 hover:bg-violet-500/30 text-[10px] font-bold text-violet-100 border border-violet-400/35"
            >
              <Download className="w-3 h-3" />
              <span>JSON</span>
            </button>
            <button
              type="button"
              onClick={() =>
                downloadXlsxFile(
                  'review-finder-results.xlsx',
                  'Reviews',
                  [...REVIEW_EXPORT_HEADERS],
                  visibleRecords.map((r) => reviewRecordToRow(r))
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-[10px] font-bold text-emerald-100 border border-emerald-400/35"
            >
              <Download className="w-3 h-3" />
              <span>XLSX</span>
            </button>
            {onSaveRecords && (
              <button
                type="button"
                onClick={handleSaveToWorkspace}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-500/25 hover:bg-blue-500/35 text-[10px] font-bold text-blue-100 border border-blue-400/35"
              >
                <span>Save Workspace</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-[10px] font-bold text-rose-200 border border-rose-400/35 ml-auto"
            >
              <Trash2 className="w-3 h-3" />
              <span>Clear Results</span>
            </button>
          </div>
        )}

        {/* Group A & B: Exact / Service Matches vs Similar */}
        {visibleRecords.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#060b26]/70 px-4 py-7 text-center text-xs text-slate-300">
            {result
              ? 'No records match the current filter. Try switching filters or opening the source links directly.'
              : 'No results yet. Enter a service name (e.g. Plumbing, Roofing) or business name above and click Find Reviews.'}
          </div>
        ) : (
          <div className={`space-y-4 ${showAllExpanded ? '' : 'max-h-[540px] overflow-y-auto pr-1'}`}>
            {filteredExactOnly.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  <span>Exact Business Matches ({filteredExactOnly.length})</span>
                </div>
                {filteredExactOnly.map(renderCard)}
              </div>
            )}

            {filteredCategoryOnly.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-cyan-300">
                  <span className="w-2 h-2 rounded-full bg-cyan-400" />
                  <span>Service Category Matches — Yelp &amp; BBB ({filteredCategoryOnly.length})</span>
                </div>
                {filteredCategoryOnly.map(renderCard)}
              </div>
            )}

            {/* Strictly Separated Similar Businesses */}
            {filteredSimilar.length > 0 && (
              <div className="space-y-2.5 pt-2 border-t border-amber-400/30">
                <div className="rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-2 flex items-center gap-2 text-[11px] font-extrabold text-amber-200">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-amber-300" />
                  <span>SIMILAR BUSINESS – NOT THE SEARCHED BUSINESS ({filteredSimilar.length})</span>
                </div>
                {filteredSimilar.map(renderCard)}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-center gap-2 text-[11px] text-slate-300 mt-4 pt-2 border-t border-white/10 flex-wrap">
        <ShieldCheck className="w-4 h-4 text-emerald-400" />
        <span>Find real customer feedback from trusted sources</span>
        <span className="text-slate-600">•</span>
        <span className="text-cyan-200/85 font-semibold">© Bikash Ahammed</span>
      </div>
    </div>
  );
}
