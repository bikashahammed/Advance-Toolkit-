import React, { useMemo, useState } from 'react';
import {
  Search,
  Trash2,
  Download,
  Upload,
  CopyCheck,
  Edit3,
  ArrowUpDown,
  Tag,
  CheckCircle2,
  Database,
  X,
} from 'lucide-react';
import { ToolCategory, VerificationStatus, WorkspaceRecord } from '../types/toolkit';
import { cleanSingleUrl, exportRecordsToCsv, triggerFileDownload } from '../lib/processors';

interface DataWorkspaceViewProps {
  records: WorkspaceRecord[];
  initialCategory?: 'All' | ToolCategory | 'General';
  onUpdateRecord: (record: WorkspaceRecord) => Promise<void>;
  onDeleteRecords: (ids: string[]) => Promise<void>;
  onRestoreBackup: (records: WorkspaceRecord[]) => Promise<void>;
  onDeduplicateWorkspace: (duplicateIds: string[]) => Promise<void>;
  onOpenTool: (toolId: string) => void;
  onNotify: (msg: string) => void;
}

type SortField = 'title' | 'category' | 'verificationStatus' | 'collectedAt';

export function DataWorkspaceView({
  records,
  initialCategory = 'All',
  onUpdateRecord,
  onDeleteRecords,
  onRestoreBackup,
  onDeduplicateWorkspace,
  onOpenTool,
  onNotify,
}: DataWorkspaceViewProps) {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  React.useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 180);
    return () => window.clearTimeout(t);
  }, [search]);
  const [categoryFilter, setCategoryFilter] = useState<'All' | ToolCategory | 'General'>(initialCategory);
  React.useEffect(() => {
    setCategoryFilter(initialCategory);
    setPage(1);
  }, [initialCategory]);
  const [statusFilter, setStatusFilter] = useState<'All' | VerificationStatus>('All');
  const [sortField, setSortField] = useState<SortField>('collectedAt');
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<WorkspaceRecord | null>(null);
  const [bulkTagInput, setBulkTagInput] = useState('');

  const pageSize = 25;

  const filteredAndSorted = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const list = records.filter((r) => {
      if (categoryFilter !== 'All' && r.category !== categoryFilter) return false;
      if (statusFilter !== 'All' && r.verificationStatus !== statusFilter) return false;
      if (q) {
        const hay = `${r.title} ${r.url} ${r.sourceUrl} ${r.category} ${r.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      const av = String(a[sortField] || '').toLowerCase();
      const bv = String(b[sortField] || '').toLowerCase();
      if (av < bv) return sortAsc ? -1 : 1;
      if (av > bv) return sortAsc ? 1 : -1;
      return 0;
    });
    return list;
  }, [records, debouncedSearch, categoryFilter, statusFilter, sortField, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = filteredAndSorted.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  const toggleSelectAllPage = (checked: boolean) => {
    const next = new Set(selectedIds);
    for (const r of paged) {
      if (checked) next.add(r.id);
      else next.delete(r.id);
    }
    setSelectedIds(next);
  };

  const handleFindDuplicates = async () => {
    const seen = new Set<string>();
    const dupIds: string[] = [];
    for (const r of records) {
      if (!r.url) continue;
      const clean = cleanSingleUrl(r.url).cleaned.toLowerCase();
      if (!clean) continue;
      if (seen.has(clean)) {
        dupIds.push(r.id);
      } else {
        seen.add(clean);
      }
    }
    if (dupIds.length === 0) {
      onNotify('No duplicate URLs detected in your workspace.');
      return;
    }
    await onDeduplicateWorkspace(dupIds);
    setSelectedIds(new Set());
  };

  const handleBulkTag = async () => {
    const tag = bulkTagInput.trim();
    if (!tag || selectedIds.size === 0) return;
    for (const r of records) {
      if (selectedIds.has(r.id) && !r.tags.includes(tag)) {
        await onUpdateRecord({ ...r, tags: [...r.tags, tag] });
      }
    }
    setBulkTagInput('');
    onNotify(`Added tag "${tag}" to ${selectedIds.size} selected record(s).`);
  };

  const handleBulkVerify = async () => {
    if (selectedIds.size === 0) return;
    for (const r of records) {
      if (selectedIds.has(r.id)) {
        await onUpdateRecord({ ...r, verificationStatus: 'verified' });
      }
    }
    onNotify(`Marked ${selectedIds.size} record(s) as verified.`);
  };

  const handleExportCsv = () => {
    const target = selectedIds.size > 0
      ? records.filter((r) => selectedIds.has(r.id))
      : filteredAndSorted;
    const csv = exportRecordsToCsv(target, [
      'id',
      'title',
      'url',
      'sourceUrl',
      'category',
      'tags',
      'verificationStatus',
      'collectedAt',
    ]);
    triggerFileDownload('bikash-workspace-records.csv', csv, 'text/csv;charset=utf-8');
    onNotify(`Exported ${target.length} record(s) as CSV.`);
  };

  const handleBackupJson = () => {
    triggerFileDownload(
      `bikash-workspace-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(records, null, 2),
      'application/json'
    );
    onNotify(`Created JSON backup of ${records.length} record(s).`);
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!Array.isArray(parsed)) {
        onNotify('Backup file must contain a JSON array of records.');
        return;
      }
      await onRestoreBackup(parsed as WorkspaceRecord[]);
    } catch {
      onNotify('Could not parse JSON backup file.');
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search title, URL, source, tags..."
                className="pl-8 pr-3 py-2 w-64 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setPage(1);
                  }}
                  className="px-2.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value as 'All' | ToolCategory | 'General');
                setPage(1);
              }}
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            >
              <option value="All">All Categories</option>
              <option value="Link Research">Link Research</option>
              <option value="Website Research">Website Research</option>
              <option value="Business Research">Business Research</option>
              <option value="Data Management">Data Management</option>
              <option value="General">General</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'All' | VerificationStatus);
                setPage(1);
              }}
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            >
              <option value="All">All Statuses</option>
              <option value="verified">Verified</option>
              <option value="unverified">Unverified</option>
              <option value="extracted">Extracted</option>
              <option value="cleaned">Cleaned</option>
              <option value="unique">Unique</option>
              <option value="imported">Imported</option>
              <option value="incomplete">Incomplete</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleFindDuplicates}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <CopyCheck className="w-3.5 h-3.5" />
              Remove Duplicates
            </button>
            <button
              type="button"
              onClick={() => onOpenTool('csv-importer')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Import CSV
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={handleBackupJson}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              Backup JSON
            </button>
            <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap">
              Restore JSON
              <input type="file" accept=".json" onChange={handleRestoreFile} className="hidden" />
            </label>
          </div>
        </div>

        {/* Bulk Actions Row */}
        {selectedIds.size > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <span className="text-xs font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
              {selectedIds.size} record(s) selected
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={bulkTagInput}
                  onChange={(e) => setBulkTagInput(e.target.value)}
                  placeholder="Add custom tag..."
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
                <button
                  type="button"
                  onClick={handleBulkTag}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                  <Tag className="w-3.5 h-3.5" />
                  Apply Tag
                </button>
              </div>
              <button
                type="button"
                onClick={handleBulkVerify}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Mark Verified
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onDeleteRecords(Array.from(selectedIds));
                  setSelectedIds(new Set());
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Selected
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Data Table */}
      {records.length === 0 ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
            <Database className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Your Local Data Workspace is Empty
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Run Link Extractor, Website Data Extractor, Business Information Collector, or CSV Importer to collect and store records locally in IndexedDB.
          </p>
          <div className="flex items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => onOpenTool('link-extractor')}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-cyan-600 cursor-pointer"
            >
              Launch Link Extractor
            </button>
            <button
              type="button"
              onClick={() => onOpenTool('csv-importer')}
              className="px-4 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Import CSV File
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 w-10">
                    <input
                      type="checkbox"
                      aria-label="Select all records on page"
                      checked={paged.length > 0 && paged.every((r) => selectedIds.has(r.id))}
                      onChange={(e) => toggleSelectAllPage(e.target.checked)}
                    />
                  </th>
                  <th className="py-3 px-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('title')}
                      className="inline-flex items-center gap-1 font-semibold hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
                    >
                      Record Title <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-3 font-semibold">URL &amp; Source</th>
                  <th className="py-3 px-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('category')}
                      className="inline-flex items-center gap-1 font-semibold hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
                    >
                      Category <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('verificationStatus')}
                      className="inline-flex items-center gap-1 font-semibold hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
                    >
                      Status <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('collectedAt')}
                      className="inline-flex items-center gap-1 font-semibold hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
                    >
                      Collected <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {paged.map((r) => (
                  <tr
                    key={r.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2.5 px-4">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(r.id)}
                        onChange={(e) => {
                          const next = new Set(selectedIds);
                          if (e.target.checked) next.add(r.id);
                          else next.delete(r.id);
                          setSelectedIds(next);
                        }}
                      />
                    </td>
                    <td className="py-2.5 px-3 max-w-[230px]">
                      <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {r.title}
                      </div>
                      {r.tags.length > 0 && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          Tags: {r.tags.join(', ')}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 max-w-[260px]">
                      <div className="font-mono text-[11px] text-blue-600 dark:text-blue-400 truncate">
                        {r.url || '—'}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        Source: {r.sourceUrl || '—'}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {r.category}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`font-medium ${
                          r.verificationStatus === 'verified'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : r.verificationStatus === 'incomplete'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {r.verificationStatus}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {new Date(r.collectedAt).toLocaleDateString()}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditing(r)}
                          className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          title="Edit record"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteRecords([r.id])}
                          className="p-1.5 rounded-md text-slate-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 hover:text-rose-600 cursor-pointer"
                          title="Delete record"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            <span className="tabular-nums">
              Showing {paged.length} of {filteredAndSorted.length} matching records
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <span className="font-mono tabular-nums">
                Page {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Record Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Edit Workspace Record
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Close</span>
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Title / Name
                </label>
                <input
                  type="text"
                  value={editing.title}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Destination URL
                </label>
                <input
                  type="url"
                  value={editing.url}
                  onChange={(e) => setEditing({ ...editing, url: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Source URL
                </label>
                <input
                  type="text"
                  value={editing.sourceUrl}
                  onChange={(e) => setEditing({ ...editing, sourceUrl: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Verification Status
                  </label>
                  <select
                    value={editing.verificationStatus}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        verificationStatus: e.target.value as VerificationStatus,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  >
                    <option value="verified">verified</option>
                    <option value="unverified">unverified</option>
                    <option value="extracted">extracted</option>
                    <option value="cleaned">cleaned</option>
                    <option value="unique">unique</option>
                    <option value="imported">imported</option>
                    <option value="incomplete">incomplete</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Tags (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={editing.tags.join(', ')}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        tags: e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onUpdateRecord(editing);
                  setEditing(null);
                  onNotify('Record updated.');
                }}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
