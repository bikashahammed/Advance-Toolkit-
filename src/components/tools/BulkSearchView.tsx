import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  SearchCode,
  Play,
  Pause,
  Square,
  Copy,
  Trash2,
  ExternalLink,
  Download,
  BookmarkPlus,
  Clock,
} from 'lucide-react';
import { WorkspaceRecord } from '../../types/toolkit';
import { ToolNavButtons } from './ToolNavHeader';
import { ToolProgressBar } from './ToolProgressBar';

interface BulkSearchViewProps {
  onSaveRecords: (items: Array<Partial<WorkspaceRecord> & { title: string }>) => Promise<void>;
  onRecordRun: (toolId: string, summary: string, duplicatesDelta?: number) => Promise<void>;
  onNotify: (msg: string) => void;
  guardRun: <T>(toolId: string, fn: () => Promise<T>) => Promise<T>;
}

interface BulkSearchQueueItem {
  index: number;
  raw: string;
  mode: 'URL Open' | 'Google Search';
  targetUrl: string;
  status: 'Queued' | 'Waiting' | 'Processed' | 'Skipped';
  countdownSec?: number;
}

function classifyBulkLine(rawLine: string): { raw: string; mode: 'URL Open' | 'Google Search'; targetUrl: string } | null {
  const trimmed = rawLine.trim();
  if (!trimmed) return null;

  if (/^https?:\/\/\S+$/i.test(trimmed)) {
    return { raw: trimmed, mode: 'URL Open', targetUrl: trimmed };
  }
  if (/^www\.[^\s]+\.[a-z]{2,}(\/\S*)?$/i.test(trimmed)) {
    return { raw: trimmed, mode: 'URL Open', targetUrl: `https://${trimmed}` };
  }
  if (!/\s/.test(trimmed) && /^[a-z0-9-]+(\.[a-z0-9-]+)+\.[a-z]{2,}(:\d+)?(\/\S*)?$/i.test(trimmed)) {
    return { raw: trimmed, mode: 'URL Open', targetUrl: `https://${trimmed}` };
  }
  if (!/\s/.test(trimmed) && /^[a-z0-9-]+\.[a-z]{2,10}(\/\S*)?$/i.test(trimmed)) {
    return { raw: trimmed, mode: 'URL Open', targetUrl: `https://${trimmed}` };
  }
  return {
    raw: trimmed,
    mode: 'Google Search',
    targetUrl: `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`,
  };
}

export function BulkSearchView({
  onSaveRecords,
  onRecordRun,
  onNotify,
  guardRun,
}: BulkSearchViewProps) {
  const [inputText, setInputText] = useState('');
  const [reuseSameTab, setReuseSameTab] = useState(false);
  const [queue, setQueue] = useState<BulkSearchQueueItem[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [statusMessage, setStatusMessage] = useState(
    'Enter 1 or bulk URLs and search keywords, then click Search / Open (5s interval).'
  );

  const pausedRef = useRef(false);
  const stopRef = useRef(false);

  useEffect(() => {
    return () => {
      stopRef.current = true;
    };
  }, []);

  const parsedPreview = useMemo(() => {
    return inputText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l, idx) => {
        const classified = classifyBulkLine(l)!;
        return {
          index: idx + 1,
          ...classified,
          status: 'Queued' as const,
        };
      });
  }, [inputText]);

  const urlCount = parsedPreview.filter((i) => i.mode === 'URL Open').length;
  const searchCount = parsedPreview.length - urlCount;

  const handleClearData = () => {
    if (isRunning) return;
    setInputText('');
    setQueue([]);
    setStatusMessage('Cleared all input lines and queue results.');
    onNotify('Bulk Search data cleared.');
  };

  const handleRunQueue = async () => {
    if (isRunning) return;
    if (!parsedPreview.length) {
      onNotify('Enter at least one URL or search keyword.');
      return;
    }

    const items: BulkSearchQueueItem[] = parsedPreview.map((item) => ({ ...item }));
    setQueue(items);
    setIsRunning(true);
    setIsPaused(false);
    setProgressPct(5);
    pausedRef.current = false;
    stopRef.current = false;

    let processedCount = 0;

    try {
      await guardRun('bulk-search', async () => {
        for (let i = 0; i < items.length; i += 1) {
          if (stopRef.current) break;

          if (i > 0) {
            for (let sec = 5; sec > 0; sec -= 1) {
              if (stopRef.current) break;
              while (pausedRef.current && !stopRef.current) {
                setStatusMessage(`Paused before line ${i + 1}/${items.length}.`);
                await new Promise((r) => setTimeout(r, 250));
              }
              if (stopRef.current) break;
              items[i].status = 'Waiting';
              items[i].countdownSec = sec;
              setQueue([...items]);
              setStatusMessage(`Waiting ${sec}s before preparing line ${i + 1} of ${items.length}...`);
              await new Promise((r) => setTimeout(r, 1000));
            }
          }

          if (stopRef.current) break;
          items[i].status = 'Processed';
          items[i].countdownSec = undefined;
          processedCount += 1;
          setProgressPct(Math.round((processedCount / items.length) * 100));
          setQueue([...items]);
          setStatusMessage(
            `Prepared (${processedCount}/${items.length}): ${items[i].targetUrl}`
          );
        }
      });

      if (processedCount > 0) {
        await onRecordRun(
          'bulk-search',
          `Prepared ${processedCount} Bulk Search link(s) (${reuseSameTab ? 'same-tab mode' : 'separate-tab mode'})`,
          0
        );
      }
      setStatusMessage(
        stopRef.current
          ? `Stopped after processing ${processedCount} of ${items.length} item(s).`
          : `Completed! ${processedCount} link(s) prepared. Use the Chrome Extension for automated multi-tab opening & Copy All Tab.`
      );
      onNotify(stopRef.current ? 'Bulk Search queue stopped.' : `Bulk Search prepared ${processedCount} item(s).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to run Bulk Search.';
      setStatusMessage(msg);
      onNotify(msg);
    } finally {
      setIsRunning(false);
      setIsPaused(false);
      setProgressPct(0);
      pausedRef.current = false;
      stopRef.current = false;
    }
  };

  const handleCopyAllTab = async () => {
    const urls = (queue.length ? queue : parsedPreview).map((item) => item.targetUrl).filter(Boolean);
    if (!urls.length) {
      onNotify('No target URLs in queue yet. Paste lines or click Search / Open first.');
      return;
    }
    await navigator.clipboard.writeText(urls.join('\n'));
    onNotify(`Copied ${urls.length} URL(s). Inside the Chrome Extension, Copy All Tab captures all open browser tabs.`);
  };

  const handleExportCsv = () => {
    if (!queue.length) return;
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      ['#', 'Input Line', 'Mode', 'Destination URL', 'Status'].map(esc).join(','),
      ...queue.map((q) => [q.index, q.raw, q.mode, q.targetUrl, q.status].map(esc).join(',')),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bulk-search-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Exported Bulk Search CSV.');
  };

  return (
    <div className="space-y-5">
      {/* Tool Header */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 text-white flex items-center justify-center shrink-0">
            <SearchCode className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
              Bulk Search
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Single-to-Bulk URL opener &amp; Google Search runner on a 5-second queue. Live multi-tab browser execution &amp; Copy All Tab reading run directly inside the Chrome Extension.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
            <Clock className="w-3.5 h-3.5 text-blue-500" />
            <span>{parsedPreview.length} line(s) · {urlCount} URL · {searchCount} Search · 5s interval</span>
          </div>
          <ToolNavButtons compact />
        </div>
      </div>

      {/* Unified Input + Exact Ordered Stack */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
        {/* Top Bar ABOVE Box: Data Clear button */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={isRunning}
            onClick={handleClearData}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800/80 bg-rose-50/70 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-900/40 disabled:opacity-50 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Data Clear
          </button>
          <span className="font-semibold text-slate-600 dark:text-slate-300">
            Single or Bulk URLs / Search Keywords (1 per line)
          </span>
        </div>

        {/* Single-to-Bulk Textarea */}
        <textarea
          rows={8}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder={[
            'https://www.linkedin.com/in/bikash-ahammed-b351b7443',
            'https://openai.com',
            'best b2b lead generation agency new york',
            'SaaS founder email lookup',
          ].join('\n')}
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />

        {/* Exact Vertical Order Below Box:
            1. Search / Open
            2. Copy All Tab (colorful gradient)
            3. Checkbox for same-tab vs separate new tabs */}
        <div className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isRunning}
              onClick={handleRunQueue}
              className="inline-flex items-center justify-center gap-2 min-w-[180px] px-5 py-2.5 rounded-xl font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 cursor-pointer shadow-xs"
            >
              <Play className="w-3.5 h-3.5" />
              {isRunning ? 'Running (5s/item)...' : 'Search / Open'}
            </button>

            <button
              type="button"
              disabled={!isRunning}
              onClick={() => {
                const next = !isPaused;
                pausedRef.current = next;
                setIsPaused(next);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl font-semibold border border-slate-200 dark:border-slate-700 disabled:opacity-50 cursor-pointer"
            >
              <Pause className="w-3.5 h-3.5" />
              {isPaused ? 'Resume' : 'Pause'}
            </button>

            <button
              type="button"
              disabled={!isRunning}
              onClick={() => {
                stopRef.current = true;
                pausedRef.current = false;
                setIsPaused(false);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl font-semibold text-rose-600 border border-rose-200 dark:border-rose-800 disabled:opacity-50 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5" />
              Stop
            </button>
          </div>

          <div>
            <button
              type="button"
              onClick={handleCopyAllTab}
              style={{
                background: 'linear-gradient(135deg, #2563eb, #7c3aed, #ec4899)',
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-white shadow-md hover:opacity-95 transition-opacity cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy All Tab
            </button>
          </div>

          <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={reuseSameTab}
              onChange={(e) => setReuseSameTab(e.target.checked)}
              className="w-4 h-4 rounded accent-blue-600 cursor-pointer"
            />
            <span>
              Open / search all lines repeatedly in the same tab (unchecked = separate new tabs)
            </span>
          </label>
        </div>

        {isRunning && (
          <ToolProgressBar
            percent={progressPct}
            label={statusMessage}
            active={isRunning}
            tone="blue"
          />
        )}

        <div className="px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
          {statusMessage}
        </div>
      </div>

      {/* Queue Results Table */}
      {queue.length > 0 && (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Queue &amp; Processed Links ({queue.length})
            </h3>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer ext-extra-export-btn"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onSaveRecords(
                    queue.map((q) => ({
                      title: q.raw,
                      url: q.targetUrl,
                      category: 'Link Research',
                      status: q.status === 'Processed' ? 'Verified' : 'Pending',
                      notes: `Bulk Search (${q.mode})`,
                    }))
                  );
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer ext-extra-save-btn"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                Save to Workspace
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-96 border border-slate-200 dark:border-slate-800 rounded-lg">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 sticky top-0">
                <tr>
                  <th className="px-3 py-2 border-b border-slate-200 dark:border-slate-800">#</th>
                  <th className="px-3 py-2 border-b border-slate-200 dark:border-slate-800">Input Line</th>
                  <th className="px-3 py-2 border-b border-slate-200 dark:border-slate-800">Type</th>
                  <th className="px-3 py-2 border-b border-slate-200 dark:border-slate-800">Destination URL</th>
                  <th className="px-3 py-2 border-b border-slate-200 dark:border-slate-800">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {queue.map((item) => (
                  <tr key={`${item.index}_${item.raw}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                    <td className="px-3 py-2 tabular-nums text-slate-500">{item.index}</td>
                    <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100 max-w-[220px] break-words">
                      {item.raw}
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md border font-semibold ${
                          item.mode === 'URL Open'
                            ? 'text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-800 bg-blue-50/60 dark:bg-blue-950/30'
                            : 'text-violet-600 dark:text-violet-400 border-violet-200 dark:border-violet-800 bg-violet-50/60 dark:bg-violet-950/30'
                        }`}
                      >
                        {item.mode}
                      </span>
                    </td>
                    <td className="px-3 py-2 break-all">
                      <a
                        href={item.targetUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        <span>{item.targetUrl}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md border font-semibold ${
                          item.status === 'Processed'
                            ? 'text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800'
                            : item.status === 'Waiting'
                            ? 'text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800'
                            : 'text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {item.status === 'Waiting' && item.countdownSec
                          ? `Waiting ${item.countdownSec}s`
                          : item.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
