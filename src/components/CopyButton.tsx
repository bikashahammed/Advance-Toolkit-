import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface CopyButtonProps {
  getText: () => string;
  label?: string;
  onCopied?: (msg: string) => void;
  className?: string;
  variant?: 'default' | 'emerald' | 'indigo' | 'violet' | 'amber' | 'cyan' | 'rose';
}

const VARIANT_CLASSES: Record<NonNullable<CopyButtonProps['variant']>, string> = {
  default:
    'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800',
  emerald:
    'border-transparent bg-gradient-to-r from-emerald-500 to-teal-600 text-white hover:opacity-95 shadow-xs',
  indigo:
    'border-transparent bg-gradient-to-r from-indigo-500 to-blue-600 text-white hover:opacity-95 shadow-xs',
  violet:
    'border-transparent bg-gradient-to-r from-violet-500 to-fuchsia-600 text-white hover:opacity-95 shadow-xs',
  amber:
    'border-transparent bg-gradient-to-r from-amber-500 to-orange-600 text-white hover:opacity-95 shadow-xs',
  cyan:
    'border-transparent bg-gradient-to-r from-cyan-500 to-sky-600 text-white hover:opacity-95 shadow-xs',
  rose:
    'border-transparent bg-gradient-to-r from-rose-500 to-pink-600 text-white hover:opacity-95 shadow-xs',
};

export function CopyButton({
  getText,
  label = 'Copy Result',
  onCopied,
  className = '',
  variant = 'default',
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const text = getText();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(true);
    onCopied?.(`${label} copied to clipboard.`);
    setTimeout(() => setCopied(false), 1800);
  };

  const isExcelBtn = label.toLowerCase().includes('excel');

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer whitespace-nowrap ${
        isExcelBtn ? 'ext-extra-excel-btn' : ''
      } ${
        copied
          ? 'border-emerald-500 bg-emerald-600 text-white'
          : VARIANT_CLASSES[variant]
      } ${className}`}
    >
      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
      {copied ? 'Copied!' : label}
    </button>
  );
}
