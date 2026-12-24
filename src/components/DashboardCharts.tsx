import React from 'react';
import { ToolkitStats, WorkspaceRecord } from '../types/toolkit';

interface DashboardChartsProps {
  records: WorkspaceRecord[];
  stats: ToolkitStats;
}

const CATEGORIES = [
  { name: 'Link Research', color: '#2563EB' },
  { name: 'Website Research', color: '#10B981' },
  { name: 'Business Research', color: '#D97706' },
  { name: 'Data Management', color: '#7C3AED' },
  { name: 'Security & Auth', color: '#06B6D4' },
  { name: 'General', color: '#64748B' },
];

export function DashboardCharts({ records, stats }: DashboardChartsProps) {
  const countsByCategory = CATEGORIES.map((c) => ({
    ...c,
    count: records.filter((r) => r.category === c.name).length,
  }));
  const maxCat = Math.max(1, ...countsByCategory.map((c) => c.count));

  // Build 7-day timeline
  const days: Array<{ key: string; label: string; count: number }> = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString(undefined, { weekday: 'short' });
    const recordMatches = records.filter((r) => r.collectedAt.slice(0, 10) === key).length;
    const taskCount = stats.dailyCounts?.[key] || 0;
    days.push({ key, label, count: Math.max(recordMatches, taskCount) });
  }
  const maxDay = Math.max(1, ...days.map((d) => d.count));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* Category Distribution */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Workspace Records by Category
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {records.length} total
          </span>
        </div>

        <div className="space-y-3">
          {countsByCategory.map((item) => {
            const pct = Math.round((item.count / maxCat) * 100);
            return (
              <div key={item.name} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-700 dark:text-slate-300 font-medium">{item.name}</span>
                  <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    {item.count}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${item.count > 0 ? Math.max(6, pct) : 0}%`,
                      backgroundColor: item.color,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 7-Day Research Activity */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            7-Day Research Activity
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {stats.completedTasks} tasks completed
          </span>
        </div>

        <div className="grid grid-cols-7 gap-2 items-end h-36 pt-4">
          {days.map((d) => {
            const heightPct = d.count > 0 ? Math.max(12, Math.round((d.count / maxDay) * 100)) : 4;
            return (
              <div key={d.key} className="flex flex-col items-center gap-2 h-full justify-end">
                <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {d.count}
                </span>
                <div className="w-full max-w-[32px] h-24 bg-slate-100 dark:bg-slate-800/80 rounded-md flex items-end overflow-hidden">
                  <div
                    className="w-full rounded-md bg-gradient-to-t from-blue-600 to-sky-400 transition-all duration-300"
                    style={{ height: `${heightPct}%` }}
                    title={`${d.key}: ${d.count} activity`}
                  />
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">{d.label}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
