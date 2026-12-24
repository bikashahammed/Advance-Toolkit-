import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Database,
  HardDrive,
  LayoutGrid,
  Power,
  Star,
  TrendingUp,
} from 'lucide-react';
import type {
  BackupHistoryEntry,
  ToolDefinition,
  WorkspaceRecord,
} from '../types/toolkit';
import { GlowingToolBadge } from './BrandLogo';
import { formatRelativeTime } from './RecentActivityCard';

/* ============================================================================
 * Section C: Compact Quick Statistics Strip (Short Horizontal Cards)
 * ============================================================================ */
export function HomeQuickStatsStrip({
  totalToolsCount,
  activeToolsCount,
  recordsCount,
  toolsUsedCount,
  uniqueUrlCount,
  successRate,
  completedTasks,
}: {
  totalToolsCount: number;
  activeToolsCount: number;
  recordsCount: number;
  toolsUsedCount: number;
  uniqueUrlCount: number;
  successRate: number;
  completedTasks: number;
}) {
  return (
    <section
      className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3"
      aria-label="Quick Statistics"
    >
      {/* 1. Total Tools — Short Compact Tile */}
      <div className="tk-glass-panel px-3.5 py-2.5 flex items-center gap-3">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0 tool-icon-glow"
          style={{
            background: 'linear-gradient(145deg, #1D4ED8, #38BDF8)',
            boxShadow: '0 5px 14px -3px rgba(56,189,248,0.48), inset 0 1px 1px rgba(255,255,255,0.4)',
          }}
        >
          <LayoutGrid className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="text-lg font-extrabold font-mono tabular-nums leading-none">
            {totalToolsCount}
          </div>
          <div className="text-[11px] font-medium text-[var(--tk-text-muted)] mt-1 truncate">
            Total Tools
          </div>
        </div>
      </div>

      {/* 2. Active Tools — Short Compact Tile */}
      <div className="tk-glass-panel px-3.5 py-2.5 flex items-center gap-3">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0 tool-icon-glow"
          style={{
            background: 'linear-gradient(145deg, #059669, #34D399)',
            boxShadow: '0 5px 14px -3px rgba(16,185,129,0.48), inset 0 1px 1px rgba(255,255,255,0.4)',
          }}
        >
          <Power className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="text-lg font-extrabold font-mono tabular-nums text-emerald-500 leading-none">
            {activeToolsCount}
          </div>
          <div className="text-[11px] font-medium text-[var(--tk-text-muted)] mt-1 truncate">
            Active Tools
          </div>
        </div>
      </div>

      {/* 3. Records Processed — Short Compact Tile */}
      <div className="tk-glass-panel px-3.5 py-2.5 flex items-center gap-3">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0 tool-icon-glow"
          style={{
            background: 'linear-gradient(145deg, #7C3AED, #D946EF)',
            boxShadow: '0 5px 14px -3px rgba(168,85,247,0.48), inset 0 1px 1px rgba(255,255,255,0.4)',
          }}
        >
          <Database className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="text-lg font-extrabold font-mono tabular-nums leading-none">
            {recordsCount.toLocaleString()}
          </div>
          <div className="text-[11px] font-medium text-[var(--tk-text-muted)] mt-1 truncate">
            Records Processed
          </div>
        </div>
      </div>

      {/* 4. Tools Used — Short Compact Tile */}
      <div className="tk-glass-panel px-3.5 py-2.5 flex items-center gap-3">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0 tool-icon-glow"
          style={{
            background: 'linear-gradient(145deg, #D97706, #FBBF24)',
            boxShadow: '0 5px 14px -3px rgba(245,158,11,0.48), inset 0 1px 1px rgba(255,255,255,0.4)',
          }}
        >
          <TrendingUp className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="text-lg font-extrabold font-mono tabular-nums leading-none">
            {toolsUsedCount}
          </div>
          <div className="text-[11px] font-medium text-[var(--tk-text-muted)] mt-1 truncate">
            Tools Used ({uniqueUrlCount} URLs)
          </div>
        </div>
      </div>

      {/* 5. Execution Health — Short Compact Tile */}
      <div className="col-span-2 sm:col-span-1 tk-glass-panel px-3.5 py-2.5 flex items-center gap-3">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0 tool-icon-glow"
          style={{
            background: 'linear-gradient(145deg, #0891B2, #22C55E)',
            boxShadow: '0 5px 14px -3px rgba(34,197,94,0.45), inset 0 1px 1px rgba(255,255,255,0.4)',
          }}
        >
          <CheckCircle2 className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="text-lg font-extrabold font-mono tabular-nums text-emerald-500 leading-none">
            {successRate}%
          </div>
          <div className="text-[11px] font-medium text-[var(--tk-text-muted)] mt-1 truncate">
            Success Rate ({completedTasks} runs)
          </div>
        </div>
      </div>
    </section>
  );
}

/* ============================================================================
 * Section E: Favorites Section (Violet + Blue Accent + SVG Empty State)
 * ============================================================================ */
export function HomeFavoritesSection({
  tools,
  favoriteIds,
  onOpenTool,
  onToggleFavorite,
  onBrowseTools,
}: {
  tools: ToolDefinition[];
  favoriteIds: string[];
  onOpenTool: (toolId: string) => void;
  onToggleFavorite: (toolId: string) => void;
  onBrowseTools: () => void;
}) {
  const favoriteTools = useMemo(() => {
    const map = new Map(tools.map((t) => [t.id, t]));
    return favoriteIds.map((id) => map.get(id)).filter((t): t is ToolDefinition => Boolean(t));
  }, [tools, favoriteIds]);

  return (
    <section
      className="tk-glass-panel p-4 sm:p-5 space-y-3.5"
      style={{
        boxShadow: '0 10px 28px -12px rgba(124, 58, 237, 0.35)',
      }}
      aria-label="Favorite Tools"
    >
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <span
            className="w-8 h-8 rounded-xl flex items-center justify-center text-white shrink-0"
            style={{
              background: 'linear-gradient(135deg, #7C3AED 0%, #2563EB 100%)',
              boxShadow: '0 4px 14px -2px rgba(124,58,237,0.55)',
            }}
          >
            <Star className="w-4 h-4 fill-amber-300 text-amber-200" />
          </span>
          <div>
            <h2 className="text-sm sm:text-base font-extrabold tracking-tight">
              Favorite Tools
            </h2>
            <p className="text-xs text-[var(--tk-text-muted)]">
              Pin your most-used research tools for instant one-click access.
            </p>
          </div>
        </div>
        <span className="font-mono tabular-nums text-xs font-semibold text-[var(--tk-accent)]">
          {favoriteTools.length} pinned
        </span>
      </div>

      {favoriteTools.length === 0 ? (
        <div className="tk-card-subtle p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <svg viewBox="0 0 64 64" className="w-11 h-11 shrink-0" aria-hidden="true">
              <defs>
                <linearGradient id="favEmptyGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#8B5CF6" />
                  <stop offset="100%" stopColor="#38BDF8" />
                </linearGradient>
              </defs>
              <circle cx="32" cy="32" r="28" fill="url(#favEmptyGrad)" fillOpacity="0.16" stroke="url(#favEmptyGrad)" strokeWidth="1.5" />
              <path
                d="M32 16 L36.4 25 L46.2 26.4 L39.1 33.3 L40.8 43 L32 38.4 L23.2 43 L24.9 33.3 L17.8 26.4 L27.6 25 Z"
                fill="url(#favEmptyGrad)"
                fillOpacity="0.4"
                stroke="url(#favEmptyGrad)"
                strokeWidth="2"
                strokeLinejoin="round"
              />
            </svg>
            <div>
              <div className="text-xs font-bold">No favorite tools pinned yet</div>
              <p className="text-[11.5px] text-[var(--tk-text-muted)] mt-0.5 max-w-md">
                Click the star icon on any tool card below or inside All Tools to pin it right here.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onBrowseTools}
            className="tk-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer shrink-0"
          >
            <span>Browse Tools to Star Favorites</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {favoriteTools.map((tool) => (
            <div
              key={tool.id}
              className="tk-tool-card group relative p-3.5 flex items-center gap-3"
            >
              <button
                type="button"
                onClick={() => onOpenTool(tool.id)}
                className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
              >
                <GlowingToolBadge toolId={tool.id} accentColor={tool.accentColor} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-medium text-[var(--tk-text-muted)] truncate">
                    {tool.category}
                  </div>
                  <div className="text-xs font-extrabold truncate group-hover:text-[var(--tk-accent)] transition-colors">
                    {tool.name}
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => onToggleFavorite(tool.id)}
                aria-label={`Remove ${tool.name} from favorites`}
                title="Remove from Favorites"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-amber-400 hover:bg-amber-500/15 transition-colors cursor-pointer shrink-0"
              >
                <Star className="w-4 h-4 fill-amber-400" />
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/* ============================================================================
 * Section G: 7-Day Research Activity Analytics (SVG Line + Gradient Bar Chart)
 * ============================================================================ */
export function HomeAnalyticsSection({
  days,
  records,
  onViewDetails,
}: {
  days: Array<{ key: string; label: string; count: number }>;
  records: WorkspaceRecord[];
  onViewDetails: () => void;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const enrichedDays = useMemo(() => {
    return days.map((d) => {
      const recCount = records.filter((r) => r.collectedAt.slice(0, 10) === d.key).length;
      return {
        ...d,
        recordsSaved: recCount,
      };
    });
  }, [days, records]);

  const total7DayActivity = enrichedDays.reduce((sum, d) => sum + d.count, 0);
  const total7DayRecords = enrichedDays.reduce((sum, d) => sum + d.recordsSaved, 0);
  const peakCount = Math.max(1, ...enrichedDays.map((d) => d.count));

  const categoryBreakdown = useMemo(() => {
    const palette: Record<string, string> = {
      'Business Research': '#3B82F6',
      'Website Research': '#10B981',
      'Link Research': '#8B5CF6',
      'Data Management': '#F59E0B',
      'Security & Auth': '#06B6D4',
      General: '#64748B',
    };
    const counts = new Map<string, number>();
    for (const r of records) {
      counts.set(r.category || 'General', (counts.get(r.category || 'General') || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([cat, count]) => ({
        cat,
        count,
        color: palette[cat] || '#38BDF8',
      }))
      .sort((a, b) => b.count - a.count);
  }, [records]);

  const chartW = 520;
  const chartH = 152;
  const padX = 28;
  const padTop = 18;
  const padBottom = 26;
  const innerW = chartW - padX * 2;
  const innerH = chartH - padTop - padBottom;
  const stepX = enrichedDays.length > 1 ? innerW / (enrichedDays.length - 1) : innerW;

  const points = enrichedDays.map((d, idx) => {
    const x = enrichedDays.length === 1 ? chartW / 2 : padX + idx * stepX;
    const ratio = total7DayActivity > 0 ? d.count / peakCount : 0;
    const y = padTop + innerH - ratio * (innerH - 8);
    return { x, y, ...d };
  });

  const linePath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} Z`
      : '';

  const hovered = hoveredIdx !== null ? points[hoveredIdx] : null;

  return (
    <div className="tk-glass-panel p-4 sm:p-5 flex flex-col justify-between gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            className="w-8 h-8 rounded-xl flex items-center justify-center text-white shrink-0"
            style={{
              background: 'linear-gradient(135deg, #0284C7 0%, #6366F1 100%)',
              boxShadow: '0 4px 14px -2px rgba(56,189,248,0.48)',
            }}
          >
            <Activity className="w-4 h-4" />
          </span>
          <div>
            <h3 className="text-sm sm:text-base font-extrabold tracking-tight">
              7-Day Research Activity Analytics
            </h3>
            <p className="text-[11px] text-[var(--tk-text-muted)] font-mono tabular-nums">
              {total7DayActivity} task runs · {total7DayRecords} records saved this week
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onViewDetails}
          className="inline-flex items-center gap-1 text-xs font-bold text-[var(--tk-accent)] hover:underline cursor-pointer"
        >
          View Workspace <ArrowRight className="w-3 h-3" />
        </button>
      </div>

      {total7DayActivity === 0 && records.length === 0 ? (
        <div className="tk-card-subtle p-6 flex flex-col items-center justify-center text-center gap-2">
          <svg viewBox="0 0 120 48" className="w-28 h-12 opacity-70" aria-hidden="true">
            <path d="M8 38 L34 26 L60 32 L86 16 L112 22" fill="none" stroke="#38BDF8" strokeWidth="2.5" strokeDasharray="4 4" />
            <circle cx="86" cy="16" r="4" fill="#38BDF8" />
          </svg>
          <div className="text-xs font-bold">No research activity recorded in the last 7 days</div>
          <p className="text-[11px] text-[var(--tk-text-muted)] max-w-sm">
            Launch any tool or save records into Data Workspace to plot your live 7-day trendline and bar chart.
          </p>
        </div>
      ) : (
        <div className="relative">
          {hovered && (
            <div className="absolute right-2 top-0 z-10 px-2.5 py-1.5 rounded-lg border border-[var(--tk-border-glow)] bg-[var(--tk-surface)] shadow-lg text-[11px] font-mono tabular-nums pointer-events-none">
              <div className="font-bold text-[var(--tk-accent)]">{hovered.key}</div>
              <div>{hovered.count} activity run(s) · {hovered.recordsSaved} saved</div>
            </div>
          )}

          <svg
            viewBox={`0 0 ${chartW} ${chartH}`}
            className="w-full h-40 overflow-visible"
            role="img"
            aria-label="7-Day Research Activity Chart"
          >
            <defs>
              <linearGradient id="tkAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.02" />
              </linearGradient>
              <linearGradient id="tkBarGrad" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor="#2563EB" stopOpacity="0.55" />
                <stop offset="100%" stopColor="#22D3EE" stopOpacity="0.95" />
              </linearGradient>
              <linearGradient id="tkLineStroke" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#38BDF8" />
                <stop offset="50%" stopColor="#818CF8" />
                <stop offset="100%" stopColor="#2DD4BF" />
              </linearGradient>
            </defs>

            {[0, 0.5, 1].map((t) => {
              const gy = padTop + innerH * t;
              return (
                <line
                  key={t}
                  x1={padX - 10}
                  y1={gy}
                  x2={chartW - padX + 10}
                  y2={gy}
                  stroke="currentColor"
                  strokeOpacity="0.1"
                  strokeDasharray="3 4"
                />
              );
            })}

            {areaPath && <path d={areaPath} fill="url(#tkAreaGrad)" />}

            {points.map((p, idx) => {
              const barW = 18;
              const baseLine = padTop + innerH;
              const barH = Math.max(4, baseLine - p.y);
              return (
                <g
                  key={p.key}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className="cursor-pointer"
                >
                  <rect
                    x={p.x - barW / 2}
                    y={baseLine - barH}
                    width={barW}
                    height={barH}
                    rx="5"
                    fill="url(#tkBarGrad)"
                    opacity={hoveredIdx === idx ? 1 : 0.72}
                  />
                  <rect
                    x={p.x - 20}
                    y={padTop}
                    width={40}
                    height={innerH + padBottom}
                    fill="transparent"
                  />
                </g>
              );
            })}

            {linePath && (
              <path
                d={linePath}
                fill="none"
                stroke="url(#tkLineStroke)"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {points.map((p, idx) => (
              <g key={`${p.key}_lbl`}>
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={hoveredIdx === idx ? 5 : 3.5}
                  fill="#F8FAFC"
                  stroke="#38BDF8"
                  strokeWidth="2"
                />
                <text
                  x={p.x}
                  y={chartH - 6}
                  textAnchor="middle"
                  fill="currentColor"
                  fillOpacity="0.7"
                  fontSize="10.5"
                  fontFamily="var(--font-mono)"
                >
                  {p.label}
                </text>
              </g>
            ))}
          </svg>
        </div>
      )}

      {categoryBreakdown.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2 border-t border-[var(--tk-border)] text-[11px]">
          {categoryBreakdown.map((item) => (
            <span key={item.cat} className="inline-flex items-center gap-1.5 font-mono tabular-nums">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: item.color }}
              />
              <span className="text-[var(--tk-text-muted)]">{item.cat}:</span>
              <span className="font-bold">{item.count}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * Section K: Workspace & Storage Overview + Recent Exports
 * ============================================================================ */
export function HomeWorkspaceOverviewSection({
  storagePct,
  usedKb,
  recordsCount,
  autoSaveEnabled,
  backups,
  onOpenSettings,
  onOpenWorkspace,
  onOpenExporter,
}: {
  storagePct: number;
  usedKb: number;
  recordsCount: number;
  autoSaveEnabled: boolean;
  backups: BackupHistoryEntry[];
  onOpenSettings: () => void;
  onOpenWorkspace: () => void;
  onOpenExporter: () => void;
}) {
  return (
    <div className="tk-glass-panel p-4 sm:p-5 flex flex-col justify-between gap-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            className="w-8 h-8 rounded-xl flex items-center justify-center text-white shrink-0"
            style={{
              background: 'linear-gradient(135deg, #10B981 0%, #0284C7 100%)',
              boxShadow: '0 4px 14px -2px rgba(16,185,129,0.45)',
            }}
          >
            <HardDrive className="w-4 h-4" />
          </span>
          <div>
            <h3 className="text-sm sm:text-base font-extrabold tracking-tight">
              Workspace &amp; Storage Overview
            </h3>
            <p className="text-[11px] text-[var(--tk-text-muted)]">
              Local browser storage capacity, IndexedDB status &amp; recent exports.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex items-center gap-1 text-xs font-bold text-[var(--tk-accent)] hover:underline cursor-pointer"
        >
          Manage <ArrowRight className="w-3 h-3" />
        </button>
      </div>

      <div className="flex items-center gap-4">
        <div className="relative w-20 h-20 shrink-0">
          <svg viewBox="0 0 80 80" className="w-full h-full -rotate-90" aria-hidden="true">
            <circle
              cx="40"
              cy="40"
              r="32"
              fill="none"
              stroke="currentColor"
              className="opacity-20"
              strokeWidth="8"
            />
            <circle
              cx="40"
              cy="40"
              r="32"
              fill="none"
              stroke="#10B981"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={2 * Math.PI * 32}
              strokeDashoffset={2 * Math.PI * 32 * (1 - storagePct / 100)}
            />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center text-sm font-extrabold font-mono tabular-nums">
            {storagePct}%
          </div>
        </div>

        <div className="min-w-0 space-y-1 flex-1">
          <div className="text-xs font-extrabold font-mono tabular-nums">
            {usedKb.toLocaleString()} KB / 5,120 KB
          </div>
          <div className="text-[11px] text-[var(--tk-text-muted)] font-mono tabular-nums">
            {recordsCount.toLocaleString()} IndexedDB records stored locally
          </div>
          <div className="text-[11px] font-bold text-emerald-500">
            {autoSaveEnabled ? 'Auto-Save Enabled' : 'Manual Save Mode'}
          </div>
        </div>
      </div>

      <div className="pt-2 border-t border-[var(--tk-border)] space-y-2">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-bold text-[var(--tk-text-muted)]">Recent Backups &amp; Exports</span>
          <button
            type="button"
            onClick={onOpenExporter}
            className="font-bold text-[var(--tk-accent)] hover:underline cursor-pointer"
          >
            Export CSV/JSON
          </button>
        </div>

        {backups.length === 0 ? (
          <div className="text-[11px] text-[var(--tk-text-muted)] flex items-center justify-between gap-2">
            <span>No backups exported yet.</span>
            <button
              type="button"
              onClick={onOpenWorkspace}
              className="font-semibold text-[var(--tk-accent)] hover:underline cursor-pointer"
            >
              Open Data Workspace
            </button>
          </div>
        ) : (
          <div className="space-y-1.5">
            {backups.slice(0, 3).map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums"
              >
                <span className="truncate font-sans font-semibold">{b.type}</span>
                <span className="text-[var(--tk-text-muted)] shrink-0">
                  {formatRelativeTime(b.timestamp)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
