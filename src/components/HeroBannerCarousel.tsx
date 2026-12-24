import React, { useEffect, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import type { CustomBannerSettings } from '../types/toolkit';
import { resolveUiThemePreset } from '../lib/themes';
import { HERO_BANNER_BN, resolveLanguagePreference } from '../lib/i18n';
import { isRemoteImageUrl, loadBannerImageFromIndexedDB } from '../lib/themeCache';

interface BannerSlide {
  id: string;
  tag: string;
  description: string;
  gradient: string;
  accentGlow: string;
  highlightGradient: string;
}

const BANNER_SLIDES: BannerSlide[] = [
  {
    id: 'neon-blue-command',
    tag: 'Neon Blue Command Hub',
    description:
      'Discover business leads, extract company domains, audit redirects, and manage structured research records in one glowing workspace.',
    gradient: 'linear-gradient(125deg, #040d21 0%, #0d3282 52%, #0284c7 100%)',
    accentGlow: 'rgba(56, 189, 248, 0.36)',
    highlightGradient: 'from-cyan-300 via-sky-200 to-blue-200',
  },
  {
    id: 'purple-galaxy-ai',
    tag: 'Purple Galaxy & AI Enrichment',
    description:
      'Switch seamlessly between fast Basic Mode and Google Gemini AI Mode to enrich domains, phones, social profiles, and business contacts.',
    gradient: 'linear-gradient(125deg, #13062b 0%, #5b21b6 54%, #ec4899 100%)',
    accentGlow: 'rgba(217, 70, 239, 0.36)',
    highlightGradient: 'from-fuchsia-200 via-purple-200 to-cyan-200',
  },
  {
    id: 'emerald-analytics-target',
    tag: 'Emerald Target & LinkedIn Android',
    description:
      'Verify bulk LinkedIn profile URLs with live avatar previews, filter active vs. Not Found links, and copy single columns straight to Excel.',
    gradient: 'linear-gradient(125deg, #031912 0%, #065f46 54%, #10b981 100%)',
    accentGlow: 'rgba(52, 211, 153, 0.36)',
    highlightGradient: 'from-emerald-200 via-teal-200 to-lime-200',
  },
  {
    id: 'golden-amber-blocks',
    tag: 'Golden Amber Bulk Pipelines',
    description:
      'Launch high-speed bulk Google searches, clean tracking parameters, deduplicate Excel columns, and export clean XLSX or CSV reports.',
    gradient: 'linear-gradient(125deg, #190e03 0%, #92400e 52%, #f59e0b 100%)',
    accentGlow: 'rgba(251, 191, 36, 0.36)',
    highlightGradient: 'from-amber-200 via-yellow-100 to-orange-200',
  },
  {
    id: 'ocean-wave-security',
    tag: 'Ocean Wave & Identity Security',
    description:
      'Generate photorealistic region-matched test identities, verify emails, and inspect offline 2FA TOTP secrets with zero cloud tracking.',
    gradient: 'linear-gradient(125deg, #031526 0%, #0e7490 54%, #14b8a6 100%)',
    accentGlow: 'rgba(34, 211, 238, 0.36)',
    highlightGradient: 'from-cyan-200 via-teal-200 to-sky-100',
  },
];

function BannerArtwork({ slideIndex }: { slideIndex: number }) {
  if (slideIndex === 0) {
    // Unique 1: Holographic Laptop + Orbit Globe + Rocket
    return (
      <svg viewBox="0 0 360 120" className="w-full h-full max-h-[104px]" aria-hidden="true">
        <defs>
          <radialGradient id="sb1Globe" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#7DD3FC" stopOpacity="0.9" />
            <stop offset="70%" stopColor="#0284C7" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="150" cy="60" r="44" fill="url(#sb1Globe)" />
        <circle cx="150" cy="60" r="40" stroke="#7DD3FC" strokeOpacity="0.55" strokeWidth="1.4" fill="none" />
        <ellipse cx="150" cy="60" rx="20" ry="40" stroke="#BAE6FD" strokeOpacity="0.45" strokeWidth="1.1" fill="none" />
        <ellipse cx="150" cy="60" rx="40" ry="14" stroke="#BAE6FD" strokeOpacity="0.45" strokeWidth="1.1" fill="none" />
        <rect x="28" y="28" width="76" height="58" rx="9" fill="rgba(15,23,42,0.62)" stroke="#38BDF8" strokeOpacity="0.55" />
        <rect x="40" y="58" width="8" height="16" rx="2" fill="#38BDF8" />
        <rect x="54" y="48" width="8" height="26" rx="2" fill="#60A5FA" />
        <rect x="68" y="40" width="8" height="34" rx="2" fill="#34D399" />
        <rect x="82" y="50" width="8" height="24" rx="2" fill="#22D3EE" />
        <rect x="176" y="34" width="104" height="62" rx="8" fill="#0F172A" stroke="#BAE6FD" strokeWidth="1.6" />
        <polygon points="164,98 292,98 304,108 152,108" fill="#E2E8F0" fillOpacity="0.92" />
        <text x="228" y="75" textAnchor="middle" fill="#38BDF8" fontSize="26" fontWeight="800">
          A
        </text>
        <g transform="translate(304, 18) rotate(22)">
          <ellipse cx="12" cy="22" rx="9" ry="18" fill="#38BDF8" />
          <circle cx="12" cy="18" r="3.5" fill="#0F172A" stroke="#F8FAFC" strokeWidth="1.5" />
          <path d="M8 40 Q12 54 16 40 Z" fill="#FB923C" />
        </g>
      </svg>
    );
  }
  if (slideIndex === 1) {
    // Unique 2: Purple Galaxy Rocket & Rising Sparkline Constellation
    return (
      <svg viewBox="0 0 360 120" className="w-full h-full max-h-[104px]" aria-hidden="true">
        <rect x="26" y="22" width="136" height="76" rx="12" fill="rgba(15,23,42,0.58)" stroke="#E879F9" strokeOpacity="0.55" />
        <circle cx="58" cy="48" r="12" fill="#A855F7" fillOpacity="0.45" stroke="#F0ABFC" strokeWidth="1.6" />
        <rect x="80" y="40" width="66" height="7" rx="3.5" fill="#F8FAFC" fillOpacity="0.88" />
        <rect x="80" y="52" width="44" height="5" rx="2.5" fill="#F0ABFC" fillOpacity="0.65" />
        <rect x="44" y="74" width="100" height="8" rx="4" fill="#34D399" fillOpacity="0.85" />
        <path d="M180 86 L216 62 L248 70 L292 32 L328 24" fill="none" stroke="#F472B6" strokeWidth="3" strokeLinecap="round" />
        <circle cx="292" cy="32" r="5" fill="#F8FAFC" />
        <circle cx="246" cy="60" r="38" fill="rgba(168,85,247,0.2)" stroke="#E879F9" strokeDasharray="4 4" />
        <path d="M298 44 L303 55 L314 60 L303 65 L298 76 L293 65 L282 60 L293 55 Z" fill="#FDE047" />
      </svg>
    );
  }
  if (slideIndex === 2) {
    // Unique 3: Emerald Bullseye Target & Ascending Bars
    return (
      <svg viewBox="0 0 360 120" className="w-full h-full max-h-[104px]" aria-hidden="true">
        <circle cx="110" cy="60" r="44" fill="rgba(16,185,129,0.16)" stroke="#34D399" strokeWidth="2" />
        <circle cx="110" cy="60" r="30" fill="none" stroke="#6EE7B7" strokeWidth="2" />
        <circle cx="110" cy="60" r="16" fill="#10B981" stroke="#ECFDF5" strokeWidth="2" />
        <line x1="145" y1="26" x2="112" y2="58" stroke="#FDE047" strokeWidth="3" strokeLinecap="round" />
        <rect x="196" y="72" width="20" height="30" rx="5" fill="#10B981" />
        <rect x="224" y="56" width="20" height="46" rx="5" fill="#34D399" />
        <rect x="252" y="42" width="20" height="60" rx="5" fill="#2DD4BF" />
        <rect x="280" y="24" width="20" height="78" rx="5" fill="#6EE7B7" />
        <rect x="308" y="34" width="20" height="68" rx="5" fill="#38BDF8" />
      </svg>
    );
  }
  if (slideIndex === 3) {
    // Unique 4: Golden Amber Isometric Cubes & Pipeline Stack
    return (
      <svg viewBox="0 0 360 120" className="w-full h-full max-h-[104px]" aria-hidden="true">
        <polygon points="88,24 134,42 88,60 42,42" fill="#FBBF24" fillOpacity="0.88" stroke="#FEF3C7" />
        <polygon points="42,42 88,60 88,96 42,78" fill="#D97706" fillOpacity="0.9" />
        <polygon points="134,42 88,60 88,96 134,78" fill="#B45309" fillOpacity="0.92" />
        <polygon points="164,34 196,46 164,58 132,46" fill="#FDE047" fillOpacity="0.85" />
        <rect x="218" y="20" width="116" height="22" rx="7" fill="rgba(15,23,42,0.62)" stroke="#FBBF24" strokeOpacity="0.7" />
        <rect x="218" y="50" width="116" height="22" rx="7" fill="rgba(15,23,42,0.62)" stroke="#FB923C" strokeOpacity="0.7" />
        <rect x="218" y="80" width="116" height="22" rx="7" fill="rgba(15,23,42,0.62)" stroke="#34D399" strokeOpacity="0.7" />
        <rect x="232" y="28" width="68" height="6" rx="3" fill="#FDE68A" />
        <rect x="232" y="58" width="84" height="6" rx="3" fill="#FDBA74" />
        <rect x="232" y="88" width="54" height="6" rx="3" fill="#6EE7B7" />
      </svg>
    );
  }
  // Unique 5: Ocean Wave Curves & Shield Verification Badge
  return (
    <svg viewBox="0 0 360 120" className="w-full h-full max-h-[104px]" aria-hidden="true">
      <path d="M12 88 Q74 42 138 78 T268 62 T348 76" fill="none" stroke="#22D3EE" strokeWidth="3" strokeOpacity="0.75" />
      <path d="M12 102 Q88 64 158 90 T286 78 T348 92" fill="none" stroke="#2DD4BF" strokeWidth="2.5" strokeOpacity="0.55" />
      <rect x="34" y="22" width="140" height="74" rx="12" fill="rgba(15,23,42,0.62)" stroke="#22D3EE" strokeOpacity="0.6" />
      <circle cx="64" cy="52" r="12" fill="#E0F2FE" />
      <rect x="86" y="42" width="70" height="7" rx="3.5" fill="#F8FAFC" />
      <rect x="86" y="55" width="48" height="6" rx="3" fill="#67E8F9" />
      <rect x="52" y="74" width="104" height="9" rx="4" fill="#14B8A6" fillOpacity="0.45" />
      <path
        d="M276 18 L318 32 L318 66 C318 89 298 102 276 109 C254 102 234 89 234 66 L234 32 Z"
        fill="rgba(6,182,212,0.38)"
        stroke="#22D3EE"
        strokeWidth="2"
      />
      <path d="M261 62 L272 73 L293 50" stroke="#34D399" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

export function HeroBannerCarousel({
  uiTheme,
  customBanner,
  offlineAssetsOnly = true,
  onExploreTools,
  language,
}: {
  uiTheme?: string;
  customBanner?: CustomBannerSettings;
  offlineAssetsOnly?: boolean;
  onExploreTools?: () => void;
  language?: string;
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [idbBannerSrc, setIdbBannerSrc] = useState('');

  const effLang = resolveLanguagePreference(language);
  const isBn = effLang === 'bn';
  const preset = resolveUiThemePreset(uiTheme);

  useEffect(() => {
    setActiveIndex(preset.defaultSlideIndex % BANNER_SLIDES.length);
  }, [preset.defaultSlideIndex]);

  useEffect(() => {
    let active = true;
    if (customBanner?.enabled && customBanner?.hasLocalImage && !customBanner?.imageDataUrl) {
      loadBannerImageFromIndexedDB().then((data) => {
        if (active) setIdbBannerSrc(data || '');
      });
    } else {
      setIdbBannerSrc('');
    }
    return () => {
      active = false;
    };
  }, [customBanner?.enabled, customBanner?.hasLocalImage, customBanner?.imageDataUrl]);

  const hasCustomBanner = Boolean(customBanner?.enabled);
  const rawExternalUrl = (customBanner?.imageUrl || '').trim();
  const safeExternalUrl =
    rawExternalUrl && !(offlineAssetsOnly && isRemoteImageUrl(rawExternalUrl))
      ? rawExternalUrl
      : '';
  const customImageSrc = (customBanner?.imageDataUrl || idbBannerSrc || safeExternalUrl).trim();

  const slide = BANNER_SLIDES[activeIndex];
  const bnSlide = HERO_BANNER_BN[activeIndex];
  const displayTag = isBn && bnSlide ? bnSlide.tag : slide.tag;
  const displayDesc = isBn && bnSlide ? bnSlide.description : slide.description;

  if (hasCustomBanner) {
    return (
      <section
        className="relative overflow-hidden rounded-2xl border border-white/20 shadow-lg transition-all duration-300"
        style={{
          background: preset.previewGradient,
          boxShadow: `0 14px 32px -12px ${preset.glow}`,
        }}
      >
        {customImageSrc && (
          <img
            src={customImageSrc}
            alt={customBanner?.headline || 'Custom Workspace Banner'}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover z-0"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 z-[1] bg-gradient-to-r from-slate-950/90 via-slate-950/65 to-slate-950/25"
        />
        <div className="relative z-10 px-6 py-4 sm:px-8 sm:py-5 flex flex-wrap items-center justify-between gap-4 min-h-[124px]">
          <div className="space-y-1">
            <div className="text-[11px] font-semibold text-cyan-300">
              {customBanner?.tagline || (isBn ? 'কাস্টম ওয়ার্কস্পেস ব্যানার' : 'Custom Workspace Banner')}
            </div>
            <h2 className="text-xl sm:text-2xl lg:text-[28px] font-extrabold tracking-tight leading-tight text-white text-balance">
              {customBanner?.headline || (isBn ? 'স্বাগতম আপনার অ্যাডভান্স টুলকিটে' : 'Welcome to Your Advance Toolkit')}
            </h2>
            <p className="text-xs sm:text-[13px] text-slate-100/90 leading-snug max-w-2xl">
              {customBanner?.description ||
                (isBn
                  ? 'বিজনেস রিসার্চ, ডেটা সংগ্রহ, যাচাইকরণ এবং ম্যানেজমেন্টের সবকিছু এক জায়গায়।'
                  : 'Everything you need to research, extract, verify, and manage business data in one place.')}
            </p>
          </div>
          {onExploreTools && (
            <button
              type="button"
              onClick={onExploreTools}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-slate-950 bg-gradient-to-r from-cyan-300 via-sky-200 to-white shadow-[0_8px_22px_-4px_rgba(56,189,248,0.65)] hover:brightness-105 transition-all cursor-pointer shrink-0"
            >
              <span>{isBn ? 'সব টুল দেখুন' : 'Explore All Tools'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="relative overflow-hidden rounded-2xl border border-white/20 shadow-lg transition-all duration-300"
      style={{
        background: slide.gradient,
        boxShadow: `0 14px 32px -12px ${slide.accentGlow}`,
      }}
    >
      <div
        aria-hidden="true"
        className="hero-grid-bg pointer-events-none absolute inset-0 opacity-25"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -right-14 w-64 h-64 rounded-full blur-3xl opacity-35"
        style={{ background: slide.accentGlow }}
      />

      <div className="relative z-10 px-6 py-4 sm:px-8 sm:py-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        <div className="lg:col-span-8 space-y-2">
          <div className="inline-flex items-center gap-2 text-[11px] font-semibold text-cyan-200/95">
            <span>{isBn ? 'অ্যাডভান্স টুলকিট হাব' : 'Advance Toolkit Hub'}</span>
            <span aria-hidden="true" className="opacity-60">·</span>
            <span>{displayTag}</span>
          </div>

          <h2 className="text-xl sm:text-2xl lg:text-[28px] font-extrabold tracking-tight leading-[1.15] text-white text-balance">
            {isBn ? 'স্বাগতম আপনার ' : 'Welcome to Your '}
            <span className={`bg-gradient-to-r ${slide.highlightGradient} bg-clip-text text-transparent`}>
              {isBn ? 'অ্যাডভান্স টুলকিটে' : 'Advance Toolkit'}
            </span>
          </h2>

          <p className="text-xs sm:text-[13px] text-slate-100/90 leading-snug max-w-2xl">
            {displayDesc}
          </p>

          {onExploreTools && (
            <div className="pt-0.5">
              <button
                type="button"
                onClick={onExploreTools}
                className="inline-flex items-center gap-2 px-4 py-1.5 rounded-xl text-xs font-bold text-slate-950 bg-gradient-to-r from-cyan-300 via-sky-200 to-white shadow-[0_8px_20px_-4px_rgba(56,189,248,0.6)] hover:brightness-105 transition-all cursor-pointer"
              >
                <span>{isBn ? 'সব টুল দেখুন' : 'Explore All Tools'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="hidden sm:flex lg:col-span-4 items-center justify-center tk-float-slow">
          <BannerArtwork slideIndex={activeIndex} />
        </div>
      </div>

      {/* Slim Bottom Controls */}
      <div className="relative z-10 px-6 pb-3 sm:px-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveIndex((prev) => (prev - 1 + BANNER_SLIDES.length) % BANNER_SLIDES.length)}
            aria-label="Previous banner"
            className="w-6 h-6 rounded-md bg-white/10 hover:bg-white/20 text-white border border-white/20 flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setActiveIndex((prev) => (prev + 1) % BANNER_SLIDES.length)}
            aria-label="Next banner"
            className="w-6 h-6 rounded-md bg-white/10 hover:bg-white/20 text-white border border-white/20 flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5" role="tablist" aria-label="Banner slides">
          {BANNER_SLIDES.map((b, i) => (
            <button
              key={b.id}
              type="button"
              role="tab"
              aria-selected={i === activeIndex}
              aria-label={`Banner ${i + 1}: ${b.tag}`}
              onClick={() => setActiveIndex(i)}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                i === activeIndex ? 'w-6 bg-white shadow-[0_0_8px_rgba(255,255,255,0.8)]' : 'w-1.5 bg-white/40 hover:bg-white/70'
              }`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
