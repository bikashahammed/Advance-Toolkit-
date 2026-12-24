import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Database,
  FileSpreadsheet,
  Loader2,
  Play,
  Trash2,
  ExternalLink,
  Copy,
  Check,
} from 'lucide-react';
import { ToolIcon } from '../BrandLogo';

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function indexToExcelCol(idx: number): string {
  let n = idx;
  let out = '';
  do {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return out;
}

/* -------------------------------------------------------------------------- */
/* Cosmic Tool Hero Banner (Duplicate URL Remover reference design)           */
/* -------------------------------------------------------------------------- */

export interface CosmicToolHeroProps {
  toolId: string;
  category: string;
  title: string;
  description: string;
  gradientClass?: string;
  iconBgClass?: string;
  rightSlot?: React.ReactNode;
}

export function CosmicToolHero({
  toolId,
  category,
  title,
  description,
  gradientClass = 'from-[#07379b] via-[#1c40e0] to-[#3b82f6]',
  iconBgClass = 'from-[#6366f1] via-[#7c3aed] to-[#a855f7]',
  rightSlot,
}: CosmicToolHeroProps) {
  return (
    <div
      className={`cosmic-hero-banner relative overflow-hidden rounded-2xl border border-cyan-300/60 bg-gradient-to-r ${gradientClass} p-3.5 sm:p-4 shadow-[0_0_28px_rgba(56,189,248,0.38),inset_0_1px_0_rgba(255,255,255,0.28)]`}
    >
      {/* Decorative soft radial sheen (pure CSS, zero network cost) */}
      <div
        className="pointer-events-none absolute -top-10 -right-10 h-32 w-32 rounded-full bg-cyan-300/25 blur-2xl"
        aria-hidden="true"
      />
      <div className="relative flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3.5 min-w-0">
          <div
            className={`cosmic-glow-icon w-14 h-14 sm:w-[60px] sm:h-[60px] rounded-2xl bg-gradient-to-br ${iconBgClass} p-[2px] shadow-[0_0_24px_rgba(168,85,247,0.6),0_0_12px_rgba(56,189,248,0.45)] shrink-0`}
          >
            <div className="w-full h-full rounded-[14px] bg-white/10 backdrop-blur-xs flex items-center justify-center text-white drop-shadow-[0_2px_10px_rgba(255,255,255,0.55)]">
              <ToolIcon toolId={toolId} className="w-7 h-7 sm:w-8 sm:h-8" />
            </div>
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-bold tracking-wide text-cyan-100/90 uppercase leading-none mb-1">
              {category}
            </div>
            <h3 className="text-lg sm:text-[21px] font-black tracking-tight text-white leading-tight truncate drop-shadow-[0_2px_8px_rgba(4,9,38,0.4)]">
              {title}
            </h3>
            <p className="text-[11.5px] sm:text-xs text-sky-100/90 mt-0.5 line-clamp-2">
              {description}
            </p>
          </div>
        </div>
        {rightSlot && <div className="shrink-0">{rightSlot}</div>}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Cosmic Glowing Pill Mode Switcher                                          */
/* -------------------------------------------------------------------------- */

export interface CosmicModeOption<T extends string> {
  id: T;
  label: string;
  icon: React.ReactNode;
  activeClass?: string;
}

export function CosmicModePillSwitch<T extends string>({
  options,
  value,
  onChange,
}: {
  options: CosmicModeOption<T>[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <div
      className="grid gap-1 p-1 rounded-full border border-cyan-400/45 bg-[#060d2d]/90 shadow-[0_0_20px_rgba(37,99,235,0.22),inset_0_0_12px_rgba(6,182,212,0.12)]"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={`inline-flex items-center justify-center gap-2 px-3 py-2 sm:py-2.5 rounded-full text-xs sm:text-[13px] font-extrabold transition-all cursor-pointer whitespace-nowrap ${
              active
                ? opt.activeClass ||
                  'bg-gradient-to-r from-[#06b6d4] via-[#0ea5e9] to-[#2563eb] text-white shadow-[0_0_22px_rgba(34,211,238,0.58),inset_0_1px_0_rgba(255,255,255,0.45)] border border-cyan-200/70'
                : 'text-slate-200/90 hover:text-white hover:bg-white/5 border border-transparent'
            }`}
          >
            <span className={`shrink-0 ${active ? 'drop-shadow-[0_0_8px_rgba(255,255,255,0.75)]' : ''}`}>
              {opt.icon}
            </span>
            <span className="truncate">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Cosmic Neon Section Card                                                   */
/* -------------------------------------------------------------------------- */

export function CosmicSectionCard({
  icon,
  title,
  rightSlot,
  children,
  className = '',
}: {
  icon?: React.ReactNode;
  title?: React.ReactNode;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-cyan-400/45 bg-gradient-to-b from-[#081542]/92 via-[#071036]/95 to-[#0d103c]/95 p-3.5 sm:p-4 shadow-[0_0_24px_rgba(34,211,238,0.16),inset_0_1px_0_rgba(255,255,255,0.08)] space-y-3 ${className}`}
    >
      {(title || icon || rightSlot) && (
        <div className="flex items-center justify-between gap-2.5 flex-wrap">
          <div className="flex items-center gap-2.5 min-w-0">
            {icon && (
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-500/25 via-blue-500/25 to-violet-500/25 border border-cyan-300/45 text-cyan-200 shadow-[0_0_14px_rgba(56,189,248,0.36)] shrink-0">
                {icon}
              </span>
            )}
            {title && (
              <div className="text-sm sm:text-[15px] font-extrabold text-white tracking-tight truncate">
                {title}
              </div>
            )}
          </div>
          {rightSlot && <div className="flex items-center gap-2 flex-wrap shrink-0">{rightSlot}</div>}
        </div>
      )}
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Cosmic Input Box with Live Counter                                         */
/* -------------------------------------------------------------------------- */

export function CosmicTextareaCounter({
  count,
  unit = 'URLs',
}: {
  count: number;
  unit?: string;
}) {
  return (
    <span className="pointer-events-none select-none inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#0b184a]/90 border border-cyan-400/35 text-[11px] font-bold text-cyan-200 tabular-nums shadow-[0_0_10px_rgba(34,211,238,0.18)]">
      {count.toLocaleString()} {unit}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Cosmic Primary CTA + Clear Row                                             */
/* -------------------------------------------------------------------------- */

export function CosmicActionRow({
  loading,
  primaryLabel,
  loadingLabel,
  onPrimary,
  onClear,
  clearLabel = 'Clear All',
  showClear = true,
  extraActions,
  primaryIcon,
}: {
  loading: boolean;
  primaryLabel: string;
  loadingLabel?: string;
  onPrimary: () => void;
  onClear?: () => void;
  clearLabel?: string;
  showClear?: boolean;
  extraActions?: React.ReactNode;
  primaryIcon?: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2.5 sm:gap-3 flex-wrap">
      <button
        type="button"
        disabled={loading}
        onClick={onPrimary}
        className="cosmic-pill-cta flex-1 min-w-[200px] inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-full text-sm sm:text-[15px] font-black text-white bg-gradient-to-r from-[#06b6d4] via-[#2563eb] via-55% to-[#d946ef] border border-white/50 shadow-[0_0_26px_rgba(34,211,238,0.48),0_0_28px_rgba(217,70,239,0.34),inset_0_1px_0_rgba(255,255,255,0.45)] hover:brightness-110 active:scale-[0.99] transition-all disabled:opacity-55 cursor-pointer"
      >
        {loading ? (
          <Loader2 className="w-5 h-5 animate-spin shrink-0" />
        ) : (
          primaryIcon || <Play className="w-5 h-5 fill-white/25 shrink-0 drop-shadow-[0_0_8px_rgba(255,255,255,0.6)]" />
        )}
        <span className="truncate">{loading ? loadingLabel || 'Processing...' : primaryLabel}</span>
      </button>

      {showClear && onClear && (
        <button
          type="button"
          onClick={onClear}
          className="inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-3 rounded-full text-xs sm:text-sm font-extrabold text-white bg-[#09123a]/92 border border-fuchsia-400/55 shadow-[0_0_16px_rgba(192,132,252,0.22)] hover:border-rose-400 hover:bg-rose-500/20 hover:text-rose-100 transition-all cursor-pointer whitespace-nowrap shrink-0"
          title={clearLabel}
        >
          <Trash2 className="w-4 h-4 text-rose-300 shrink-0" />
          <span>{clearLabel}</span>
        </button>
      )}
      {extraActions}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Cosmic Results Shell + Orbital Empty State (Zero Remote Images = 0 KB)     */
/* -------------------------------------------------------------------------- */

export function CosmicResultsShell({
  totalCount,
  unit = 'Records',
  title = 'Results',
  rightSlot,
  children,
}: {
  totalCount: number;
  unit?: string;
  title?: string;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-cyan-400/50 bg-gradient-to-b from-[#07123b]/95 via-[#060d2e]/96 to-[#0c0d39]/96 p-3.5 sm:p-4 shadow-[0_0_26px_rgba(34,211,238,0.18),0_0_32px_rgba(168,85,247,0.14)] space-y-3">
      <div className="flex items-center justify-between gap-2.5 flex-wrap">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500/25 via-cyan-500/25 to-blue-500/25 border border-cyan-300/45 text-cyan-200 shadow-[0_0_14px_rgba(34,211,238,0.38)]">
            <BarChart3 className="w-5 h-5" />
          </span>
          <span className="text-sm sm:text-base font-black text-white tracking-tight">{title}</span>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {rightSlot}
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#041f2d]/90 border border-emerald-400/55 text-emerald-300 text-xs font-extrabold tabular-nums shadow-[0_0_14px_rgba(52,211,153,0.24)]">
            <Database className="w-3.5 h-3.5 shrink-0" />
            <span>
              Total: {totalCount.toLocaleString()} {unit}
            </span>
          </span>
        </div>
      </div>
      {children}
    </div>
  );
}

export function CosmicEmptyState({
  title,
  subtitle,
  variant = 'link',
}: {
  title: string;
  subtitle: string;
  variant?: 'link' | 'sheet' | 'globe' | 'check' | 'bolt';
}) {
  return (
    <div className="cosmic-empty-orbit rounded-2xl border border-cyan-400/35 bg-gradient-to-r from-[#071138]/90 via-[#081342]/88 to-[#130d40]/90 px-4 py-5 sm:py-6 flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-6 text-center sm:text-left shadow-[inset_0_0_28px_rgba(34,211,238,0.1)]">
      {/* Pure inline SVG orbital emblem — zero network downloads, instant local render */}
      <svg
        width="108"
        height="88"
        viewBox="0 0 120 96"
        fill="none"
        aria-hidden="true"
        className="shrink-0 drop-shadow-[0_0_18px_rgba(56,189,248,0.45)]"
      >
        <defs>
          <linearGradient id="ceRingA" x1="12" y1="68" x2="108" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#22d3ee" />
            <stop offset="50%" stopColor="#3b82f6" />
            <stop offset="100%" stopColor="#d946ef" />
          </linearGradient>
          <linearGradient id="ceDoc" x1="36" y1="14" x2="80" y2="68" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#e0f2fe" />
            <stop offset="55%" stopColor="#93c5fd" />
            <stop offset="100%" stopColor="#60a5fa" />
          </linearGradient>
          <linearGradient id="ceCheck" x1="66" y1="46" x2="94" y2="74" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#4ade80" />
            <stop offset="100%" stopColor="#16a34a" />
          </linearGradient>
        </defs>
        {/* Glowing Orbit Rings */}
        <ellipse cx="60" cy="68" rx="48" ry="16" stroke="url(#ceRingA)" strokeWidth="2.5" opacity="0.85" />
        <ellipse cx="60" cy="68" rx="34" ry="10.5" stroke="#38bdf8" strokeWidth="1.5" opacity="0.55" />
        {/* Sparkles */}
        <path d="M22 30l2 5 5 2-5 2-2 5-2-5-5-2 5-2 2-5z" fill="#67e8f9" />
        <path d="M96 24l1.6 4 4 1.6-4 1.6-1.6 4-1.6-4-4-1.6 4-1.6 1.6-4z" fill="#f0abfc" />
        <circle cx="88" cy="40" r="2.2" fill="#fde047" />
        <circle cx="30" cy="48" r="1.8" fill="#a78bfa" />
        {/* Document card */}
        <g transform="rotate(-10 56 44)">
          <rect x="34" y="14" width="44" height="54" rx="8" fill="url(#ceDoc)" stroke="#ffffff" strokeWidth="1.4" />
          <path d="M64 14l14 14h-10a4 4 0 01-4-4V14z" fill="#bfdbfe" />
          {variant === 'sheet' ? (
            <g stroke="#1d4ed8" strokeWidth="2.2" opacity="0.88">
              <rect x="42" y="28" width="28" height="26" rx="3" fill="#dbeafe" />
              <line x1="42" y1="36" x2="70" y2="36" />
              <line x1="42" y1="45" x2="70" y2="45" />
              <line x1="56" y1="28" x2="56" y2="54" />
            </g>
          ) : variant === 'globe' ? (
            <g stroke="#1d4ed8" strokeWidth="2.4" fill="none">
              <circle cx="56" cy="43" r="12" />
              <ellipse cx="56" cy="43" rx="5.5" ry="12" />
              <line x1="44" y1="43" x2="68" y2="43" />
            </g>
          ) : variant === 'bolt' ? (
            <path d="M59 27L46 45h9l-2 13 13-18h-9l2-13z" fill="#1d4ed8" />
          ) : (
            <g stroke="#1d4ed8" strokeWidth="3.6" strokeLinecap="round" fill="none">
              <path d="M47 47l5-5a6.5 6.5 0 019.2 0" />
              <path d="M65 39l-5 5a6.5 6.5 0 01-9.2 0" />
            </g>
          )}
        </g>
        {/* Check badge */}
        <circle cx="80" cy="60" r="14" fill="url(#ceCheck)" stroke="#ffffff" strokeWidth="2.2" />
        <path d="M73.5 60l4.5 4.5 8.5-9" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>

      <div className="space-y-1">
        <div className="text-base sm:text-lg font-black text-white tracking-tight">{title}</div>
        <div className="text-xs sm:text-[13px] font-semibold text-emerald-300">{subtitle}</div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Themed Excel Sheet Viewer (100% synced with --tk-sheet-* theme colors!)    */
/* -------------------------------------------------------------------------- */

export interface ExcelSheetColumn {
  key: string;
  label: string;
  width?: string;
  align?: 'left' | 'center' | 'right';
  mono?: boolean;
  isUrl?: boolean;
  badgeTone?: (value: string, row: Record<string, string>) => 'emerald' | 'amber' | 'rose' | 'cyan' | 'purple' | 'neutral';
}

export interface ThemedExcelSheetProps {
  sheetName: string;
  columns: ExcelSheetColumn[];
  rows: Array<Record<string, string>>;
  maxHeightClass?: string;
  emptyText?: string;
  onNotify?: (msg: string) => void;
  showColumnLetters?: boolean;
}

export function ThemedExcelSheet({
  sheetName,
  columns,
  rows,
  maxHeightClass = 'max-h-[24rem]',
  emptyText = 'No rows match the active filter.',
  onNotify,
  showColumnLetters = true,
}: ThemedExcelSheetProps) {
  const [selectedCell, setSelectedCell] = useState<{ r: number; c: number } | null>(null);
  const [copiedCell, setCopiedCell] = useState(false);

  const activeValue = useMemo(() => {
    if (!selectedCell) return '';
    const row = rows[selectedCell.r];
    const col = columns[selectedCell.c];
    if (!row || !col) return '';
    return String(row[col.key] ?? '');
  }, [selectedCell, rows, columns]);

  const activeCoord = selectedCell
    ? `${indexToExcelCol(selectedCell.c)}${selectedCell.r + 1}`
    : 'A1';

  const handleCopyActiveCell = async () => {
    if (!activeValue) return;
    try {
      await navigator.clipboard.writeText(activeValue);
      setCopiedCell(true);
      onNotify?.(`Copied cell ${activeCoord}`);
      window.setTimeout(() => setCopiedCell(false), 1200);
    } catch {
      // ignore clipboard errors
    }
  };

  const badgeClassFor = (tone: ReturnType<NonNullable<ExcelSheetColumn['badgeTone']>>) => {
    switch (tone) {
      case 'emerald':
        return 'bg-emerald-500/18 text-emerald-600 dark:text-emerald-300 border-emerald-500/40';
      case 'amber':
        return 'bg-amber-500/18 text-amber-700 dark:text-amber-300 border-amber-500/45';
      case 'rose':
        return 'bg-rose-500/18 text-rose-700 dark:text-rose-300 border-rose-500/45';
      case 'cyan':
        return 'bg-cyan-500/18 text-cyan-700 dark:text-cyan-300 border-cyan-500/40';
      case 'purple':
        return 'bg-purple-500/18 text-purple-700 dark:text-purple-300 border-purple-500/40';
      default:
        return 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-400/30';
    }
  };

  return (
    <div
      className="tk-excel-sheet rounded-xl border overflow-hidden shadow-[0_8px_28px_rgba(4,9,38,0.28)]"
      style={{
        borderColor: 'var(--tk-sheet-border)',
        backgroundColor: 'var(--tk-sheet-bg)',
        color: 'var(--tk-sheet-text)',
      }}
    >
      {/* Excel Formula Bar (Theme-colored) */}
      <div
        className="flex items-center gap-2 px-2.5 py-1.5 border-b text-[11px]"
        style={{
          backgroundColor: 'var(--tk-sheet-gutter)',
          borderColor: 'var(--tk-sheet-border)',
          color: 'var(--tk-sheet-text)',
        }}
      >
        <FileSpreadsheet className="w-4 h-4 shrink-0" style={{ color: 'var(--tk-sheet-header)' }} />
        <span
          className="px-2 py-0.5 rounded font-mono font-extrabold tabular-nums border shrink-0"
          style={{
            backgroundColor: 'var(--tk-sheet-bg)',
            borderColor: 'var(--tk-sheet-border)',
            color: 'var(--tk-sheet-text)',
          }}
        >
          {activeCoord}
        </span>
        <span className="font-serif italic font-bold opacity-70 shrink-0">fx</span>
        <div
          className="flex-1 min-w-0 truncate font-mono px-2 py-0.5 rounded border"
          style={{
            backgroundColor: 'var(--tk-sheet-bg)',
            borderColor: 'var(--tk-sheet-border)',
            color: activeValue ? 'var(--tk-sheet-text)' : 'var(--tk-sheet-muted)',
          }}
          title={activeValue}
        >
          {activeValue || `${sheetName} — Click any cell to inspect or copy`}
        </div>
        {activeValue && (
          <button
            type="button"
            onClick={handleCopyActiveCell}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-bold border cursor-pointer shrink-0 transition-opacity hover:opacity-90"
            style={{
              backgroundColor: 'var(--tk-sheet-header)',
              borderColor: 'var(--tk-sheet-header)',
              color: 'var(--tk-sheet-header-text)',
            }}
            title={`Copy ${activeCoord}`}
          >
            {copiedCell ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            <span className="hidden sm:inline">{copiedCell ? 'Copied' : 'Copy'}</span>
          </button>
        )}
      </div>

      {/* Spreadsheet Grid */}
      {rows.length === 0 ? (
        <div
          className="p-6 text-center text-xs font-medium"
          style={{ color: 'var(--tk-sheet-muted)', backgroundColor: 'var(--tk-sheet-bg)' }}
        >
          {emptyText}
        </div>
      ) : (
        <div className={`overflow-auto ${maxHeightClass}`}>
          <table className="tk-excel-sheet-table w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10">
              {showColumnLetters && (
                <tr>
                  <th
                    className="w-10 px-1.5 py-1 text-center text-[10px] font-bold border-r border-b select-none"
                    style={{
                      backgroundColor: 'var(--tk-sheet-gutter)',
                      borderColor: 'var(--tk-sheet-border)',
                      color: 'var(--tk-sheet-muted)',
                    }}
                  >
                    ◢
                  </th>
                  {columns.map((col, cIdx) => (
                    <th
                      key={`col-letter-${col.key}`}
                      className="px-2 py-0.5 text-center text-[10px] font-extrabold border-r border-b tracking-wider select-none"
                      style={{
                        backgroundColor: 'var(--tk-sheet-gutter)',
                        borderColor: 'var(--tk-sheet-border)',
                        color:
                          selectedCell?.c === cIdx
                            ? 'var(--tk-sheet-active-ring)'
                            : 'var(--tk-sheet-muted)',
                        width: col.width,
                      }}
                    >
                      {indexToExcelCol(cIdx)}
                    </th>
                  ))}
                </tr>
              )}
              <tr>
                <th
                  className="w-10 px-1.5 py-2 text-center font-mono text-[11px] font-extrabold border-r border-b"
                  style={{
                    backgroundColor: 'var(--tk-sheet-header)',
                    borderColor: 'var(--tk-sheet-border)',
                    color: 'var(--tk-sheet-header-text)',
                  }}
                >
                  #
                </th>
                {columns.map((col) => (
                  <th
                    key={col.key}
                    className={`px-2.5 py-2 font-extrabold whitespace-nowrap border-r border-b ${
                      col.align === 'right'
                        ? 'text-right'
                        : col.align === 'center'
                        ? 'text-center'
                        : 'text-left'
                    }`}
                    style={{
                      backgroundColor: 'var(--tk-sheet-header)',
                      borderColor: 'var(--tk-sheet-border)',
                      color: 'var(--tk-sheet-header-text)',
                      width: col.width,
                    }}
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rIdx) => {
                const isRowActive = selectedCell?.r === rIdx;
                const rowBg = isRowActive
                  ? 'var(--tk-sheet-active-bg)'
                  : rIdx % 2 === 1
                  ? 'var(--tk-sheet-alt)'
                  : 'var(--tk-sheet-bg)';
                return (
                  <tr
                    key={`row-${rIdx}`}
                    style={{ backgroundColor: rowBg }}
                    className="transition-colors"
                  >
                    <td
                      className="w-10 px-1.5 py-1.5 text-center font-mono text-[11px] font-bold border-r border-b tabular-nums select-none"
                      style={{
                        backgroundColor: isRowActive
                          ? 'var(--tk-sheet-active-bg)'
                          : 'var(--tk-sheet-gutter)',
                        borderColor: 'var(--tk-sheet-border)',
                        color: isRowActive ? 'var(--tk-sheet-active-ring)' : 'var(--tk-sheet-muted)',
                      }}
                    >
                      {rIdx + 1}
                    </td>
                    {columns.map((col, cIdx) => {
                      const val = String(row[col.key] ?? '');
                      const isCellSelected = selectedCell?.r === rIdx && selectedCell?.c === cIdx;
                      const isHttp = col.isUrl && /^https?:\/\//i.test(val.trim());
                      const tone = col.badgeTone ? col.badgeTone(val, row) : null;
                      return (
                        <td
                          key={`${rIdx}-${col.key}`}
                          onClick={() => setSelectedCell({ r: rIdx, c: cIdx })}
                          className={`px-2.5 py-1.5 border-r border-b max-w-[280px] truncate cursor-cell ${
                            col.mono ? 'font-mono text-[11.5px]' : ''
                          } ${
                            col.align === 'right'
                              ? 'text-right tabular-nums'
                              : col.align === 'center'
                              ? 'text-center'
                              : 'text-left'
                          }`}
                          style={{
                            borderColor: isCellSelected
                              ? 'var(--tk-sheet-active-ring)'
                              : 'var(--tk-sheet-border)',
                            boxShadow: isCellSelected
                              ? 'inset 0 0 0 1.5px var(--tk-sheet-active-ring)'
                              : undefined,
                            color: val ? 'var(--tk-sheet-text)' : 'var(--tk-sheet-muted)',
                          }}
                          title={val}
                        >
                          {tone ? (
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-extrabold border ${badgeClassFor(tone)}`}
                            >
                              {val || '—'}
                            </span>
                          ) : isHttp ? (
                            <a
                              href={val.trim()}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1 hover:underline max-w-full"
                              style={{ color: 'var(--tk-sheet-link)' }}
                            >
                              <span className="truncate">{val}</span>
                              <ExternalLink className="w-3 h-3 shrink-0 opacity-75" />
                            </a>
                          ) : (
                            <span>{val || '—'}</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Bottom Sheet Tab Bar (Excel-like) */}
      <div
        className="flex items-center justify-between gap-2 px-2.5 py-1 border-t text-[10.5px] font-bold"
        style={{
          backgroundColor: 'var(--tk-sheet-gutter)',
          borderColor: 'var(--tk-sheet-border)',
          color: 'var(--tk-sheet-muted)',
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-t border-b-2 truncate"
            style={{
              backgroundColor: 'var(--tk-sheet-bg)',
              borderColor: 'var(--tk-sheet-header)',
              color: 'var(--tk-sheet-header)',
            }}
          >
            <FileSpreadsheet className="w-3 h-3 shrink-0" />
            <span className="truncate">{sheetName}</span>
          </span>
        </div>
        <span className="tabular-nums shrink-0">
          {rows.length.toLocaleString()} row{rows.length === 1 ? '' : 's'} × {columns.length} col{columns.length === 1 ? '' : 's'}
        </span>
      </div>
    </div>
  );
}
