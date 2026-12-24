import React from 'react';
import {
  ArrowRight,
  Crown,
  History,
  ListChecks,
  Star,
  Waves,
  Zap,
} from 'lucide-react';
import { ActivityLog } from '../types/toolkit';
import { resolveRecentActivityTheme } from '../lib/themes';
import { GlowingToolBadge } from './BrandLogo';

interface RecentActivityCardProps {
  logs: ActivityLog[];
  recentActivityTheme?: string;
  uiTheme?: string;
  onOpenTool: (toolId: string) => void;
  onViewAll: () => void;
  onExploreTools?: () => void;
  className?: string;
}

export function formatRelativeTime(isoTimestamp: string): string {
  const ts = Date.parse(isoTimestamp);
  if (!Number.isFinite(ts)) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function ClockCalendarIllustration() {
  return (
    <svg
      viewBox="0 0 150 132"
      className="w-[122px] h-[108px] shrink-0 drop-shadow-[0_10px_22px_rgba(168,85,247,0.45)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="raClockRim" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="50%" stopColor="#A855F7" />
          <stop offset="100%" stopColor="#EC4899" />
        </linearGradient>
        <linearGradient id="raClockFace" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1E1042" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#0D0624" stopOpacity="0.96" />
        </linearGradient>
        <linearGradient id="raCalTop" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#9333EA" />
          <stop offset="100%" stopColor="#EC4899" />
        </linearGradient>
      </defs>
      {/* Orbital swoosh */}
      <ellipse
        cx="66"
        cy="68"
        rx="56"
        ry="24"
        transform="rotate(-24 66 68)"
        fill="none"
        stroke="url(#raClockRim)"
        strokeWidth="2.5"
        strokeOpacity="0.55"
      />
      {/* Clock outer ring */}
      <circle cx="62" cy="60" r="44" fill="url(#raClockRim)" opacity="0.24" />
      <circle
        cx="62"
        cy="60"
        r="39"
        fill="url(#raClockFace)"
        stroke="url(#raClockRim)"
        strokeWidth="4"
      />
      {/* Clock ticks */}
      <circle cx="62" cy="28" r="2" fill="#E879F9" />
      <circle cx="94" cy="60" r="2" fill="#60A5FA" />
      <circle cx="62" cy="92" r="2" fill="#C084FC" />
      <circle cx="30" cy="60" r="2" fill="#F472B6" />
      {/* Hands */}
      <line
        x1="62"
        y1="60"
        x2="62"
        y2="37"
        stroke="#FFFFFF"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <line
        x1="62"
        y1="60"
        x2="80"
        y2="49"
        stroke="#F472B6"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <circle cx="62" cy="60" r="4" fill="#FFFFFF" />
      {/* Mini Calendar */}
      <g transform="translate(82 62) rotate(-6)">
        <rect
          x="0"
          y="4"
          width="52"
          height="50"
          rx="10"
          fill="#F8FAFC"
          stroke="#C084FC"
          strokeWidth="1.5"
        />
        <path
          d="M0 14 C0 8.5 4.5 4 10 4 H42 C47.5 4 52 8.5 52 14 V19 H0 Z"
          fill="url(#raCalTop)"
        />
        <rect x="11" y="0" width="5" height="9" rx="2.5" fill="#E9D5FF" />
        <rect x="23.5" y="0" width="5" height="9" rx="2.5" fill="#E9D5FF" />
        <rect x="36" y="0" width="5" height="9" rx="2.5" fill="#E9D5FF" />
        <rect x="8" y="25" width="8" height="6" rx="1.5" fill="#A855F7" />
        <rect x="22" y="25" width="8" height="6" rx="1.5" fill="#CBD5E1" />
        <rect x="36" y="25" width="8" height="6" rx="1.5" fill="#CBD5E1" />
        <rect x="8" y="36" width="8" height="6" rx="1.5" fill="#CBD5E1" />
        <rect x="22" y="36" width="8" height="6" rx="1.5" fill="#EC4899" />
        <rect x="36" y="36" width="8" height="6" rx="1.5" fill="#CBD5E1" />
      </g>
    </svg>
  );
}

function GoldenBellIllustration({ count }: { count: number }) {
  const displayCount = count > 99 ? '99+' : String(count);
  return (
    <svg
      viewBox="0 0 150 132"
      className="w-[122px] h-[108px] shrink-0 drop-shadow-[0_10px_22px_rgba(245,158,11,0.45)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="raBellGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="45%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
        <linearGradient id="raPedestal" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#78350F" />
          <stop offset="50%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#78350F" />
        </linearGradient>
      </defs>
      {/* Glowing Pedestal */}
      <ellipse cx="75" cy="112" rx="48" ry="11" fill="#F59E0B" opacity="0.22" />
      <ellipse
        cx="75"
        cy="106"
        rx="40"
        ry="9"
        fill="#291704"
        stroke="url(#raPedestal)"
        strokeWidth="2.5"
      />
      <ellipse
        cx="75"
        cy="101"
        rx="30"
        ry="6.5"
        fill="#451A03"
        stroke="#FBBF24"
        strokeWidth="1.4"
      />
      {/* Bell handle */}
      <circle cx="75" cy="24" r="6" fill="url(#raBellGold)" />
      {/* Bell body */}
      <path
        d="M75 28 C55 28 45 43 45 64 C45 77 38 84 34 89 C32 91.5 34 95 38 95 H112 C116 95 118 91.5 116 89 C112 84 105 77 105 64 C105 43 95 28 75 28 Z"
        fill="url(#raBellGold)"
        stroke="#FEF3C7"
        strokeWidth="1.2"
      />
      {/* Highlight */}
      <path
        d="M57 42 C53 50 52 63 51 74"
        stroke="#FEF9C3"
        strokeWidth="3.5"
        strokeLinecap="round"
        opacity="0.65"
        fill="none"
      />
      {/* Clapper */}
      <circle cx="75" cy="98" r="7" fill="#D97706" stroke="#FDE68A" strokeWidth="1" />
      {/* Live Badge only when logs exist */}
      {count > 0 && (
        <g transform="translate(88 18)">
          <circle
            cx="16"
            cy="16"
            r="14"
            fill="#EF4444"
            stroke="#FEF3C7"
            strokeWidth="2"
          />
          <text
            x="16"
            y="20.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize={displayCount.length > 2 ? '10' : '13'}
            fontWeight="800"
            fontFamily="ui-sans-serif, system-ui, sans-serif"
          >
            {displayCount}
          </text>
        </g>
      )}
    </svg>
  );
}

function ChecklistClockIllustration() {
  return (
    <svg
      viewBox="0 0 155 132"
      className="w-[126px] h-[108px] shrink-0 drop-shadow-[0_10px_18px_rgba(37,99,235,0.22)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="raDocBlue" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
      </defs>
      {/* Checklist clipboard */}
      <g transform="translate(22 14) rotate(-8)">
        <rect
          x="0"
          y="6"
          width="74"
          height="92"
          rx="12"
          fill="url(#raDocBlue)"
          stroke="#DBEAFE"
          strokeWidth="2"
        />
        <rect x="21" y="0" width="32" height="12" rx="6" fill="#93C5FD" />
        <rect x="13" y="25" width="48" height="7" rx="3.5" fill="#FFFFFF" opacity="0.92" />
        <rect x="13" y="42" width="48" height="7" rx="3.5" fill="#FFFFFF" opacity="0.82" />
        <rect x="13" y="59" width="34" height="7" rx="3.5" fill="#FFFFFF" opacity="0.72" />
        <rect x="13" y="76" width="24" height="7" rx="3.5" fill="#FFFFFF" opacity="0.62" />
      </g>
      {/* Top green checkmark orb */}
      <g transform="translate(88 18)">
        <circle cx="12" cy="12" r="12" fill="#22C55E" stroke="#FFFFFF" strokeWidth="2" />
        <path
          d="M7 12.5 L10.5 16 L17.5 8.5"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      {/* Foreground round clock */}
      <g transform="translate(64 46)">
        <circle
          cx="29"
          cy="29"
          r="27"
          fill="#FFFFFF"
          stroke="#3B82F6"
          strokeWidth="3.5"
        />
        <circle cx="29" cy="29" r="21" fill="#EFF6FF" />
        <line
          x1="29"
          y1="29"
          x2="29"
          y2="14"
          stroke="#1D4ED8"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <line
          x1="29"
          y1="29"
          x2="40"
          y2="34"
          stroke="#2563EB"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <circle cx="29" cy="29" r="3" fill="#1E3A8A" />
      </g>
      {/* Bottom green checkmark orb */}
      <g transform="translate(106 88)">
        <circle cx="13" cy="13" r="13" fill="#16A34A" stroke="#FFFFFF" strokeWidth="2" />
        <path
          d="M8 13.5 L11.5 17 L18.5 9.5"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

function EmeraldGrowthWatermark() {
  return (
    <svg
      viewBox="0 0 130 92"
      className="pointer-events-none absolute right-2 bottom-1 w-28 h-20 opacity-40"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="raBarGrad" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#059669" stopOpacity="0.15" />
          <stop offset="100%" stopColor="#4ADE80" stopOpacity="0.78" />
        </linearGradient>
      </defs>
      <rect x="24" y="58" width="12" height="34" rx="2" fill="url(#raBarGrad)" />
      <rect x="44" y="46" width="12" height="46" rx="2" fill="url(#raBarGrad)" />
      <rect x="64" y="34" width="12" height="58" rx="2" fill="url(#raBarGrad)" />
      <rect x="84" y="22" width="12" height="70" rx="2" fill="url(#raBarGrad)" />
      <rect x="104" y="10" width="12" height="82" rx="2" fill="url(#raBarGrad)" />
      <path
        d="M16 74 L112 16"
        stroke="#86EFAC"
        strokeWidth="2"
        strokeOpacity="0.5"
        strokeDasharray="4 4"
      />
    </svg>
  );
}

function OceanWaveBackdrop() {
  return (
    <svg
      viewBox="0 0 460 110"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-x-0 bottom-0 w-full h-24 opacity-60"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="raOceanCurve" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#06B6D4" stopOpacity="0.45" />
          <stop offset="50%" stopColor="#38BDF8" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#2DD4BF" stopOpacity="0.45" />
        </linearGradient>
      </defs>
      <path
        d="M0 78 C95 45 185 102 310 68 C375 50 420 56 460 44 V110 H0 Z"
        fill="url(#raOceanCurve)"
        opacity="0.22"
      />
      <path
        d="M0 84 C110 55 200 105 335 72 C395 57 430 62 460 52"
        fill="none"
        stroke="#22D3EE"
        strokeWidth="2.4"
        opacity="0.7"
      />
      <path
        d="M0 96 C125 70 215 108 355 82 C405 73 435 76 460 70"
        fill="none"
        stroke="#67E8F9"
        strokeWidth="1.5"
        opacity="0.55"
      />
    </svg>
  );
}

export function RecentActivityCard({
  logs,
  recentActivityTheme,
  uiTheme,
  onOpenTool,
  onViewAll,
  onExploreTools,
  className = '',
}: RecentActivityCardProps) {
  const theme = resolveRecentActivityTheme(recentActivityTheme, uiTheme);
  const isSplit =
    theme.layout === 'split-clock' ||
    theme.layout === 'split-bell' ||
    theme.layout === 'split-checklist' ||
    theme.layout === 'split-wave';

  const visibleLogs = logs.slice(0, isSplit ? 3 : 4);

  const renderHeaderIcon = () => {
    const baseStyle = {
      background: theme.buttonBg,
      boxShadow: `0 0 16px ${theme.glowColor}`,
    };
    if (theme.id === 'light-premium') {
      return (
        <span
          className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0"
          style={{
            background: 'linear-gradient(135deg, #2563EB 0%, #38BDF8 100%)',
            boxShadow: `0 4px 12px ${theme.glowColor}`,
          }}
        >
          <ListChecks className="w-4 h-4" />
        </span>
      );
    }
    if (theme.id === 'purple-galaxy') {
      return (
        <span
          className="w-8 h-8 rounded-full flex items-center justify-center text-white shrink-0"
          style={baseStyle}
        >
          <Star className="w-4 h-4 fill-white/85" />
        </span>
      );
    }
    if (theme.id === 'emerald-green') {
      return (
        <span
          className="w-8 h-8 rounded-full flex items-center justify-center text-white shrink-0"
          style={baseStyle}
        >
          <History className="w-4 h-4" />
        </span>
      );
    }
    if (theme.id === 'golden-amber') {
      return (
        <span
          className="w-8 h-8 rounded-full flex items-center justify-center text-amber-100 shrink-0"
          style={baseStyle}
        >
          <Crown className="w-4 h-4 fill-amber-200/80" />
        </span>
      );
    }
    if (theme.id === 'ocean-wave') {
      return (
        <span
          className="w-8 h-8 rounded-full flex items-center justify-center text-white shrink-0"
          style={{
            background: 'linear-gradient(135deg, #0284C7 0%, #22D3EE 100%)',
            boxShadow: `0 0 16px ${theme.glowColor}`,
          }}
        >
          <Waves className="w-4 h-4" />
        </span>
      );
    }
    return (
      <span
        className="w-8 h-8 rounded-full flex items-center justify-center text-amber-300 shrink-0"
        style={baseStyle}
      >
        <Zap className="w-4 h-4 fill-amber-300" />
      </span>
    );
  };

  const renderTimelineRows = (circularIcons: boolean) => {
    if (visibleLogs.length === 0) {
      return (
        <div
          className={`rounded-xl border px-4 py-6 text-center flex flex-col items-center justify-center gap-2.5 ${
            theme.isLight
              ? 'bg-white/90 border-blue-200 text-slate-700'
              : 'bg-black/25 border-white/15 text-slate-200'
          }`}
        >
          <div className="text-xs font-bold">No tool activity yet</div>
          <p
            className={`text-[11px] max-w-[230px] leading-relaxed ${
              theme.isLight ? 'text-slate-500' : 'text-slate-300/80'
            }`}
          >
            Run any research or cleaning tool to populate your live timeline here.
          </p>
          <button
            type="button"
            onClick={onExploreTools || onViewAll}
            style={{
              background: theme.buttonBg,
              color: theme.buttonText,
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold shadow-sm hover:brightness-110 transition-all cursor-pointer"
          >
            Explore All Tools
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      );
    }

    return (
      <div className="relative pl-5 space-y-2">
        {/* Glowing vertical timeline rail */}
        <div
          aria-hidden="true"
          className="absolute left-[6px] top-3 bottom-3 w-[2px] rounded-full opacity-75"
          style={{
            background: `linear-gradient(180deg, ${theme.dotColor} 0%, ${theme.accentHex} 60%, transparent 100%)`,
          }}
        />
        {visibleLogs.map((log) => (
          <button
            key={log.id}
            type="button"
            onClick={() => log.toolId && onOpenTool(log.toolId)}
            style={{
              background: theme.rowBg,
              borderColor: theme.isLight ? 'rgba(147, 197, 253, 0.7)' : 'rgba(255, 255, 255, 0.14)',
            }}
            className={`group relative w-full text-left rounded-xl border px-2.5 py-2 flex items-center gap-2.5 transition-all cursor-pointer ${
              theme.isLight
                ? 'hover:border-blue-400 shadow-xs'
                : 'hover:border-white/35 hover:bg-white/10'
            }`}
          >
            {/* Glowing dot node + horizontal connector */}
            <span
              aria-hidden="true"
              className="absolute -left-[18px] top-1/2 -translate-y-1/2 flex items-center"
            >
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{
                  backgroundColor: theme.dotColor,
                  boxShadow: `0 0 10px ${theme.dotColor}`,
                }}
              />
              <span
                className="w-2.5 h-[1.5px] opacity-75"
                style={{ backgroundColor: theme.dotColor }}
              />
            </span>

            <GlowingToolBadge
              toolId={log.toolId || 'link-extractor'}
              accentColor={theme.accentHex}
              size="sm"
              className={circularIcons ? '!rounded-full' : '!rounded-lg'}
            />

            <div className="min-w-0 flex-1">
              <div
                className={`text-[12px] font-bold truncate leading-tight ${
                  theme.isLight ? 'text-slate-900' : 'text-white'
                }`}
              >
                {log.toolName}
              </div>
              <div
                className={`text-[10.5px] truncate mt-0.5 ${
                  theme.isLight ? 'text-slate-500' : 'text-slate-300/85'
                }`}
              >
                {log.summary}
              </div>
            </div>

            <div className="flex flex-col items-end shrink-0 gap-0.5">
              <span
                className={`text-[10.5px] font-semibold font-mono tabular-nums ${
                  theme.isLight ? 'text-slate-600' : 'text-slate-200/90'
                }`}
              >
                {formatRelativeTime(log.timestamp)}
              </span>
              <span
                className={`text-[9.5px] font-bold uppercase tracking-wide ${
                  log.status === 'success'
                    ? theme.isLight
                      ? 'text-emerald-700'
                      : 'text-emerald-400'
                    : log.status === 'blocked'
                    ? 'text-amber-400'
                    : 'text-rose-400'
                }`}
              >
                {log.status === 'success'
                  ? 'Success'
                  : log.status === 'blocked'
                  ? 'Blocked'
                  : 'Failed'}
              </span>
            </div>
          </button>
        ))}
      </div>
    );
  };

  return (
    <div
      style={{
        background: theme.cardBg,
        border: `1.5px solid ${theme.borderColor}`,
        boxShadow: `0 12px 30px -10px ${theme.glowColor}, inset 0 1px 0 rgba(255,255,255,0.14)`,
      }}
      className={`relative overflow-hidden rounded-2xl p-4 flex flex-col justify-between gap-3.5 transition-all ${className}`}
    >
      {/* Theme decorative overlays */}
      {theme.layout === 'timeline-bars' && <EmeraldGrowthWatermark />}
      {theme.layout === 'split-wave' && <OceanWaveBackdrop />}

      {/* Card Header */}
      <div className="relative z-10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {renderHeaderIcon()}
          <h3
            className={`text-[15px] font-extrabold tracking-tight truncate ${
              theme.isLight ? 'text-slate-900' : 'text-white'
            }`}
          >
            Recent Activity
          </h3>
        </div>
        <button
          type="button"
          onClick={onViewAll}
          style={{
            background: theme.buttonBg,
            color: theme.buttonText,
            boxShadow: `0 6px 16px -4px ${theme.glowColor}`,
          }}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[11.5px] font-bold shrink-0 hover:brightness-110 transition-all cursor-pointer"
        >
          View All <ArrowRight className="w-3 h-3" />
        </button>
      </div>

      {/* Card Body */}
      <div className="relative z-10 flex-1 flex flex-col justify-center">
        {isSplit ? (
          <div className="grid grid-cols-1 sm:grid-cols-[126px_minmax(0,1fr)] gap-3 items-center">
            {/* Left artwork / copy column */}
            <div className="flex flex-col items-center justify-center text-center">
              {theme.layout === 'split-clock' && <ClockCalendarIllustration />}
              {theme.layout === 'split-bell' && (
                <GoldenBellIllustration count={logs.length} />
              )}
              {theme.layout === 'split-checklist' && <ChecklistClockIllustration />}
              {theme.layout === 'split-wave' && (
                <div className="px-1 py-2 text-left w-full space-y-1.5">
                  <div className="text-[13px] font-extrabold text-white leading-tight">
                    Stay Updated
                  </div>
                  <p className="text-[11px] text-cyan-100/80 leading-snug">
                    Your latest actions are shown here.
                  </p>
                  <svg
                    viewBox="0 0 92 46"
                    className="w-20 h-10 text-cyan-300"
                    aria-hidden="true"
                  >
                    <path
                      d="M14 40 Q32 28 52 10 M52 10 L43 11 M52 10 L51 19"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M42 42 Q60 32 76 18 M76 18 L68 19 M76 18 L75 26"
                      fill="none"
                      stroke="#67E8F9"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      opacity="0.8"
                    />
                  </svg>
                </div>
              )}
            </div>

            {/* Right inset container for split themes */}
            {theme.layout === 'split-checklist' ? (
              <div>{renderTimelineRows(false)}</div>
            ) : (
              <div
                className="rounded-xl p-2 border backdrop-blur-sm"
                style={{
                  background: 'rgba(2, 6, 23, 0.34)',
                  borderColor: theme.borderColor.replace('0.72', '0.28').replace('0.75', '0.28'),
                }}
              >
                {renderTimelineRows(true)}
              </div>
            )}
          </div>
        ) : (
          renderTimelineRows(false)
        )}
      </div>
    </div>
  );
}
