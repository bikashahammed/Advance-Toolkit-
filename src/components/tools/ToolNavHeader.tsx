import React from 'react';
import { ArrowLeft, LayoutGrid } from 'lucide-react';
import { resolveLanguagePreference } from '../../lib/i18n';

interface ToolNavButtonsProps {
  onBackHome?: () => void;
  onBackToTools?: () => void;
  compact?: boolean;
  language?: string;
}

export function ToolNavButtons({
  onBackHome,
  onBackToTools,
  compact = false,
  language,
}: ToolNavButtonsProps) {
  const effectiveLang = resolveLanguagePreference(language);
  const fullLabel = effectiveLang === 'bn' ? 'সব টুলে ফিরে যান' : 'Back to All Tools';
  const shortLabel = effectiveLang === 'bn' ? 'টুলস' : 'Tools';

  const handleExit = () => {
    if (onBackToTools) {
      onBackToTools();
    } else if (onBackHome) {
      onBackHome();
    } else {
      window.dispatchEvent(new CustomEvent('toolkit:navigate-view', { detail: 'launcher' }));
    }
  };

  const cls = compact
    ? 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border border-cyan-400/35 bg-[#0b1544]/90 text-slate-100 hover:border-cyan-300/75 hover:bg-cyan-500/20 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0'
    : 'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-cyan-400/35 bg-[#0b1544]/90 text-slate-100 hover:border-cyan-300/75 hover:bg-cyan-500/20 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0';

  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      <button
        type="button"
        onClick={handleExit}
        className={cls}
        title={fullLabel}
        aria-label={fullLabel}
      >
        <ArrowLeft className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
        <LayoutGrid className="w-3.5 h-3.5 text-sky-400 shrink-0" />
        <span className={compact ? 'hidden sm:inline' : 'inline'}>{shortLabel}</span>
      </button>
    </div>
  );
}
