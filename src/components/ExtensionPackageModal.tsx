import React, { useEffect, useState } from 'react';
import { Download, FileCode2, FolderArchive, X, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import {
  downloadExtensionZipNow,
  EXTENSION_ZIP_FILENAME,
  ZipDownloadProgress,
} from '../lib/downloadZip';

interface ExtensionPackageModalProps {
  open: boolean;
  onClose: () => void;
  onDownloadZip: () => void;
}

interface ExtFile {
  path: string;
  size: number;
}

let cachedExtensionFiles: ExtFile[] | null = null;

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ExtensionPackageModal({
  open,
  onClose,
  onDownloadZip,
}: ExtensionPackageModalProps) {
  const [files, setFiles] = useState<ExtFile[]>(() => cachedExtensionFiles || []);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<ZipDownloadProgress | null>(null);
  const [downloadMsg, setDownloadMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    setDownloadMsg(null);
    if (cachedExtensionFiles && cachedExtensionFiles.length > 0) {
      setFiles(cachedExtensionFiles);
      return;
    }
    setLoading(true);
    fetch('/api/extension-files', { credentials: 'same-origin', cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        if (data.ok && Array.isArray(data.files)) {
          cachedExtensionFiles = data.files;
          setFiles(data.files);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [open]);

  const handleDownloadClick = async () => {
    if (downloading) return;
    setDownloading(true);
    setDownloadMsg(null);
    setProgress({ loaded: 0, total: 0, percent: 0 });
    try {
      const { sizeBytes } = await downloadExtensionZipNow((p) => setProgress(p));
      setDownloadMsg({
        kind: 'ok',
        text: `Verified ZIP ready & downloaded (${formatMb(sizeBytes)} — includes Android APK).`,
      });
      try {
        onDownloadZip?.();
      } catch {
        /* ignore */
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Download failed. Please retry.';
      setDownloadMsg({ kind: 'err', text: msg });
    } finally {
      setDownloading(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <BrandLogo size={34} />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Advance Toolkit — Chrome Extension (MV3) + Android APK
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Includes Bulk Search Pro, Business info &amp; signed Android APK
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close package modal"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Close</span>
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          <div className="bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <FolderArchive className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {EXTENSION_ZIP_FILENAME}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Manifest V3 extension, 32 tools, icons, README &amp; <code className="font-mono">android-apk/advance-toolkit-v1.0.0.apk</code> (2.3 MB) — total ~5.0 MB
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleDownloadClick}
                  disabled={downloading}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 disabled:opacity-70 transition-all cursor-pointer whitespace-nowrap"
                >
                  {downloading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  {downloading
                    ? progress && progress.total > 0
                      ? `Downloading ${progress.percent}% (${formatMb(progress.loaded)} / ${formatMb(progress.total)})`
                      : progress && progress.loaded > 0
                      ? `Downloading ${formatMb(progress.loaded)}...`
                      : 'Preparing ZIP...'
                    : 'Download Extension ZIP'}
                </button>
              </div>
            </div>

            {downloading && progress && (
              <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-blue-600 to-cyan-500 transition-all duration-150"
                  style={{ width: `${Math.max(8, progress.percent || 12)}%` }}
                />
              </div>
            )}

            {downloadMsg && (
              <div
                className={`flex items-start gap-2 rounded-lg px-3 py-2 text-xs font-medium ${
                  downloadMsg.kind === 'ok'
                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20'
                    : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20'
                }`}
              >
                {downloadMsg.kind === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{downloadMsg.text}</span>
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              How to Install in Google Chrome
            </h3>
            <ol className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>Download the ZIP archive above and extract it to a permanent folder on your computer.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>Open <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono">chrome://extensions</code> in Chrome and turn on <strong>Developer mode</strong> (top right).</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>Click <strong>Load unpacked</strong> and select the extracted folder containing <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono">manifest.json</code>.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>Click the single extension icon in the Chrome toolbar to launch the full-tab dashboard.</span>
              </li>
            </ol>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Included Package Files
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {loading ? 'Loading...' : `${files.length} files`}
              </span>
            </div>
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {files.map((f) => (
                <div
                  key={f.path}
                  className="flex items-center justify-between px-3 py-2 text-xs"
                >
                  <span className="flex items-center gap-2 font-mono text-slate-700 dark:text-slate-300 truncate">
                    <FileCode2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    {f.path}
                  </span>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0 ml-3">
                    {(f.size / 1024).toFixed(1)} KB
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
