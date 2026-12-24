import React from 'react';
import { ShieldCheck } from 'lucide-react';

interface ReviewFinderToolFrameProps {
  toolId: string;
  title?: string;
  subtitle?: string;
  footerText?: string;
  nativeDesign?: boolean;
  hideFooter?: boolean;
  hideBackButton?: boolean;
  onBackHome?: () => void;
  onBackToTools?: () => void;
  language?: string;
  children: React.ReactNode;
}

export function ReviewFinderToolFrame({
  toolId,
  footerText,
  nativeDesign = false,
  hideFooter = false,
  children,
}: ReviewFinderToolFrameProps) {
  if (nativeDesign) {
    return (
      <section className="w-full max-w-full min-w-0 overflow-x-clip">
        <div className="rf-native-shell w-full max-w-full min-w-0">{children}</div>
      </section>
    );
  }

  return (
    <section
      className="rf-tool-shell w-full max-w-full min-w-0 rounded-2xl sm:rounded-3xl p-2.5 sm:p-5 text-white relative overflow-x-clip overflow-y-visible border border-cyan-400/35 shadow-[0_20px_60px_rgba(4,9,38,0.65)] transition-colors duration-200"
      data-rf-tool-id={toolId}
    >
      {/* Tool Body (keeps each tool's single native/cosmic hero header intact with zero duplicate headers above) */}
      <div className="rf-tool-body w-full max-w-full min-w-0 space-y-3.5 sm:space-y-4">{children}</div>

      {/* Review Finder Cosmic Footer (icon-led, minimal text) */}
      {!hideFooter && (
        <div
          className="rf-shell-footer flex items-center justify-center gap-2 text-[11px] text-slate-300/90 mt-5 pt-3 border-t border-white/10 flex-wrap text-center"
          title={footerText || 'Advance Toolkit — Secure Client-Side Research Workspace'}
        >
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="text-cyan-200/85 font-semibold">© Bikash Ahammed</span>
          {footerText && (
            <>
              <span className="text-slate-600" aria-hidden="true">•</span>
              <span className="text-slate-300/80 text-[10.5px]">{footerText}</span>
            </>
          )}
        </div>
      )}
    </section>
  );
}
