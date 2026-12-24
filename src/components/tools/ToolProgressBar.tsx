import React from 'react';
import { Loader2 } from 'lucide-react';

interface ToolProgressBarProps {
  percent: number;
  label?: string;
  active?: boolean;
  tone?: 'blue' | 'emerald' | 'violet' | 'cyan';
}

export function ToolProgressBar({
  percent,
  label = 'Processing...',
  active = true,
  tone = 'blue',
}: ToolProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const fillGrad =
    tone === 'emerald'
      ? 'from-emerald-500 to-teal-400'
      : tone === 'violet'
      ? 'from-violet-500 to-fuchsia-400'
      : tone === 'cyan'
      ? 'from-cyan-500 to-blue-500'
      : 'from-blue-600 via-cyan-500 to-emerald-400';

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/75 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2 text-xs font-semibold">
        <span className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-200 truncate">
          {active && <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500 shrink-0" />}
          <span className="truncate">{label}</span>
        </span>
        <span className="font-mono font-extrabold text-blue-600 dark:text-cyan-400 tabular-nums shrink-0">
          {clamped}%
        </span>
      </div>
      <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
        <div
          className={`h-full rounded-full bg-gradient-to-r ${fillGrad} transition-all duration-300`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}
