import React from 'react';
import {
  Link2,
  Sparkles,
  CopyCheck,
  GitFork,
  FileSearch,
  Activity,
  Globe,
  Cpu,
  Building2,
  Compass,
  FolderSearch,
  Share2,
  FileSpreadsheet,
  Download,
  Eraser,
  Wand2,
  ShieldCheck,
  Radar,
  DatabaseZap,
  UserSearch,
  MailSearch,
  KeyRound,
  Briefcase,
  MailCheck,
  UserPlus,
  Smartphone,
  SearchCode,
  Star,
  MapPin,
} from 'lucide-react';
import { getToolGlowStyle } from '../lib/themes';

export function BrandLogo({ size = 36 }: { size?: number }) {
  return (
    <img
      src="/icons/icon128.png"
      alt="Advance Toolkit Logo"
      width={size}
      height={size}
      className="shrink-0 rounded-xl object-cover drop-shadow-[0_4px_14px_rgba(34,211,238,0.45)]"
      style={{ width: size, height: size }}
    />
  );
}

export function ProfileAvatarBadge({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className="shrink-0 rounded-full"
    >
      <defs>
        <linearGradient id="profRingGrad" x1="2" y1="2" x2="34" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#06B6D4" />
          <stop offset="45%" stopColor="#8B5CF6" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
        <linearGradient id="profBodyGrad" x1="8" y1="10" x2="28" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFBEB" />
          <stop offset="100%" stopColor="#E0F2FE" />
        </linearGradient>
      </defs>
      <circle cx="18" cy="18" r="17" fill="url(#profRingGrad)" />
      <circle cx="18" cy="18" r="15.2" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="1.2" />
      <circle cx="18" cy="13.5" r="5" fill="url(#profBodyGrad)" />
      <path d="M9.5 28.5C10.8 23.6 14 21.2 18 21.2C22 21.2 25.2 23.6 26.5 28.5" fill="url(#profBodyGrad)" />
      <circle cx="28" cy="8.5" r="3" fill="#34D399" stroke="#0F172A" strokeWidth="1.2" />
    </svg>
  );
}

export function ToolIcon({ toolId, className = 'w-5 h-5' }: { toolId: string; className?: string }) {
  const iconCls = `${className} drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]`;
  switch (toolId) {
    case 'link-extractor':
      return <Link2 className={iconCls} />;
    case 'url-cleaner':
      return <Sparkles className={iconCls} />;
    case 'duplicate-url-remover':
      return <CopyCheck className={iconCls} />;
    case 'redirect-url-analyzer':
      return <GitFork className={iconCls} />;
    case 'website-data-extractor':
      return <FileSearch className={iconCls} />;
    case 'website-analyzer':
      return <Activity className={iconCls} />;
    case 'domain-info':
      return <Globe className={iconCls} />;
    case 'technology-detector':
      return <Cpu className={iconCls} />;
    case 'business-info-collector':
      return <Building2 className={iconCls} />;
    case 'business-website-finder':
      return <Compass className={iconCls} />;
    case 'business-contact-research':
      return <FolderSearch className={iconCls} />;
    case 'social-profile-organizer':
      return <Share2 className={iconCls} />;
    case 'profile-name-short-url':
      return <Sparkles className={iconCls} />;
    case 'business-info-extractor':
      return <DatabaseZap className={iconCls} />;
    case 'linkedin-mail-hunter':
      return <UserSearch className={iconCls} />;
    case 'mail-hunter':
      return <MailSearch className={iconCls} />;
    case 'csv-importer':
      return <FileSpreadsheet className={iconCls} />;
    case 'csv-exporter':
      return <Download className={iconCls} />;
    case 'excel-data-cleaner':
      return <Eraser className={iconCls} />;
    case 'data-formatter':
      return <Wand2 className={iconCls} />;
    case 'data-validator':
      return <ShieldCheck className={iconCls} />;
    case 'bulk-url-checker':
      return <Radar className={iconCls} />;
    case 'totp-2fa-analyzer':
      return <KeyRound className={iconCls} />;
    case 'b2b-lead-enrichment':
      return <Briefcase className={iconCls} />;
    case 'email-verification-tool':
      return <MailCheck className={iconCls} />;
    case 'advanced-email-finder':
      return <MailSearch className={iconCls} />;
    case 'advanced-excel-duplicate-remover':
      return <FileSpreadsheet className={iconCls} />;
    case 'advanced-identity-generator':
      return <UserPlus className={iconCls} />;
    case 'linkbridge-linkedin-launcher':
      return <Smartphone className={iconCls} />;
    case 'bulk-search':
      return <SearchCode className={iconCls} />;
    case 'review-finder':
      return <Star className={iconCls} />;
    case 'gmaps-business-extractor':
      return <MapPin className={iconCls} />;
    default:
      return <Link2 className={iconCls} />;
  }
}

export function GlowingToolBadge({
  toolId,
  accentColor,
  size = 'md',
  className = '',
}: {
  toolId: string;
  accentColor?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const dim =
    size === 'sm' ? 'w-8 h-8 rounded-lg' : size === 'lg' ? 'w-11 h-11 rounded-xl' : 'w-10 h-10 rounded-xl';
  const iconSize = size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-5.5 h-5.5' : 'w-5 h-5';
  const glowStyle = getToolGlowStyle(toolId, accentColor);

  return (
    <div
      className={`tool-icon-glow ${dim} relative flex items-center justify-center text-white shrink-0 overflow-hidden ${className}`}
      style={glowStyle}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/35 to-transparent"
      />
      <ToolIcon toolId={toolId} className={`relative z-10 ${iconSize}`} />
    </div>
  );
}
