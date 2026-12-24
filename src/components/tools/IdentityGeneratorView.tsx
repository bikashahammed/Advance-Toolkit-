import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import {
  GenderOption,
  GeneratedIdentityRecord,
  generateIdentities,
  getCartoonAvatarDataUrl,
  getPortraitPhotoUrl,
  IdentityDeduplicator,
  REGION_OPTIONS,
  TOTAL_CARTOON_AVATARS,
} from '../../lib/identityGenerator';
import { ToolNavButtons } from './ToolNavHeader';

function GenderGlyph({ genderKey, className = 'w-3.5 h-3.5' }: { genderKey?: string; className?: string }) {
  const g = String(genderKey || '').toLowerCase();
  if (g === 'female') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={`${className} text-pink-500`} aria-hidden="true">
        <circle cx="12" cy="9" r="5" />
        <path d="M12 14v7" />
        <path d="M9 18h6" />
      </svg>
    );
  }
  if (g === 'male') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={`${className} text-sky-500`} aria-hidden="true">
        <circle cx="10" cy="14" r="5" />
        <path d="M19 5l-5.4 5.4" />
        <path d="M14 5h5v5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" className={`${className} text-violet-500`} aria-hidden="true">
      <circle cx="12" cy="12" r="4.5" />
      <path d="M16 8l4-4M17 4h3v3M12 16.5v5M9.5 19.5h5" />
    </svg>
  );
}

interface IdentityGeneratorViewProps {
  onRecordRun: (toolId: string, summary: string, duplicatesDelta?: number) => Promise<void>;
  onNotify: (msg: string) => void;
  onBackToTools: () => void;
  guardRun: <T>(toolId: string, fn: () => Promise<T>) => Promise<T>;
}

export function IdentityGeneratorView({
  onRecordRun,
  onNotify,
  onBackToTools,
  guardRun,
}: IdentityGeneratorViewProps) {
  const toolId = 'advanced-identity-generator';
  const deduplicatorRef = useRef<IdentityDeduplicator | null>(null);
  if (!deduplicatorRef.current) {
    deduplicatorRef.current = new IdentityDeduplicator();
  }

  const [region, setRegion] = useState<string>('RANDOM');
  const [gender, setGender] = useState<GenderOption>('random');
  const [identity, setIdentity] = useState<GeneratedIdentityRecord | null>(null);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);

  const copyField = async (label: string, val?: string) => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      onNotify(`Copied ${label}: ${val}`);
    } catch {
      onNotify('Clipboard access blocked.');
    }
  };

  const runGenerate = useCallback(
    async (silent = false) => {
      if (isGenerating) return;
      setIsGenerating(true);
      try {
        await deduplicatorRef.current?.hydrate();
        const res = await guardRun(toolId, async () => {
          return await generateIdentities(
            {
              mode: 'single',
              quantity: 1,
              gender,
              region,
              ageRange: 'random',
              nameStyle: 'random',
              providerDomain: 'gmail.com',
              avoidDuplicates: true,
            },
            deduplicatorRef.current || undefined
          );
        });
        const rec = res.records[0] || null;
        setIdentity(rec);
        if (!silent && rec) {
          await onRecordRun(
            toolId,
            `Generated fictional NID & Mastercard identity: ${rec.fullName} (${rec.country})`
          );
          onNotify(`Generated ${rec.fullName}`);
        }
      } catch (err) {
        if (!silent) {
          onNotify(err instanceof Error ? err.message : 'Generation failed.');
        }
      } finally {
        setIsGenerating(false);
      }
    },
    [gender, guardRun, isGenerating, onNotify, onRecordRun, region]
  );

  useEffect(() => {
    runGenerate(true);
    // Run once on initial mount for instant casual preview
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mc = identity?.testMastercard;
  const sc = identity?.usaSmartCard;

  return (
    <div className="w-full space-y-5">
      {/* Top Bar with ONLY ONE BUTTON: Generate Fictional Identity */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Fake name Generator
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Instant fictional NID profile ({TOTAL_CARTOON_AVATARS} gender-matched photorealistic AI portraits), USA Smart Card, sandbox Mastercard &amp; matching username. Click any value to copy.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Country or Region"
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-900 dark:text-slate-100"
          >
            <option value="RANDOM">Random Country</option>
            {REGION_OPTIONS.map((r) => (
              <option key={r.code} value={r.code}>
                {r.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Gender"
            value={gender}
            onChange={(e) => setGender(e.target.value as GenderOption)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-900 dark:text-slate-100"
          >
            <option value="random">Random Gender</option>
            <option value="male">Male</option>
            <option value="female">Female</option>
            <option value="neutral">Non-Binary / Neutral</option>
          </select>

          <button
            type="button"
            disabled={isGenerating}
            onClick={() => runGenerate(false)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-700 hover:to-sky-700 disabled:opacity-60 transition-all cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {isGenerating ? 'Generating...' : 'Generate Fictional Identity'}
          </button>
          <ToolNavButtons onBackToTools={onBackToTools} compact />
        </div>
      </section>

      {identity && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Fictional NID Card (7 cols) */}
          <section className="lg:col-span-7 rounded-2xl border border-slate-300/90 dark:border-slate-700/80 bg-gradient-to-br from-white via-slate-50 to-blue-50/70 dark:from-[#111827] dark:via-[#0F172A] dark:to-[#162033] p-5 flex flex-col justify-between gap-4 shadow-xs">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                {identity.country} — National ID Card (Sample)
              </div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-blue-600 dark:text-blue-400">
                <GenderGlyph genderKey={identity.genderKey === 'neutral' ? identity.avatarGender : identity.genderKey} className="w-3.5 h-3.5" />
                <span>FICTIONAL TEST NID</span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-5 items-start">
              {/* Realistic Gender-Matched ID Photo */}
              <div className="flex flex-col items-center gap-1.5 shrink-0">
                <div className={`w-[88px] h-[98px] rounded-xl overflow-hidden border-2 bg-slate-100 dark:bg-slate-900 shadow-sm ${
                  identity.avatarGender === 'female'
                    ? 'border-pink-400/60 dark:border-pink-500/50'
                    : 'border-sky-400/60 dark:border-sky-500/50'
                }`}>
                  <img
                    src={getPortraitPhotoUrl(identity.avatarId, identity.avatarGender)}
                    alt={`${identity.fullName} ID portrait`}
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (!img.dataset.fallback) {
                        img.dataset.fallback = '1';
                        img.src = getCartoonAvatarDataUrl(identity.avatarId);
                      }
                    }}
                    className="w-full h-full object-cover object-top"
                  />
                </div>
                <div className="inline-flex items-center gap-1 text-[10.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  <GenderGlyph genderKey={identity.avatarGender} className="w-3 h-3" />
                  <span>{identity.avatarGender === 'female' ? 'F' : 'M'}-ID #{String(identity.avatarNumber || 1).padStart(2, '0')}</span>
                </div>
              </div>

              {/* NID Fields Grid */}
              <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => copyField('Full Name', identity.fullName)}
                  onKeyDown={(e) => e.key === 'Enter' && copyField('Full Name', identity.fullName)}
                  title="Click to copy"
                  className="sm:col-span-2 p-1.5 -m-1.5 rounded-lg hover:bg-blue-500/8 cursor-pointer"
                >
                  <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">Full Name</div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    {identity.nativeName ? `${identity.fullName} (${identity.nativeName})` : identity.fullName}
                  </div>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => copyField('Father Name', identity.fatherName)}
                  onKeyDown={(e) => e.key === 'Enter' && copyField('Father Name', identity.fatherName)}
                  title="Click to copy"
                  className="p-1.5 -m-1.5 rounded-lg hover:bg-blue-500/8 cursor-pointer"
                >
                  <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">Father Name</div>
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">{identity.fatherName}</div>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => copyField('Mother Name', identity.motherName)}
                  onKeyDown={(e) => e.key === 'Enter' && copyField('Mother Name', identity.motherName)}
                  title="Click to copy"
                  className="p-1.5 -m-1.5 rounded-lg hover:bg-blue-500/8 cursor-pointer"
                >
                  <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">Mother Name</div>
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">{identity.motherName}</div>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => copyField('Date of Birth', identity.dob)}
                  onKeyDown={(e) => e.key === 'Enter' && copyField('Date of Birth', identity.dob)}
                  title="Click to copy"
                  className="p-1.5 -m-1.5 rounded-lg hover:bg-blue-500/8 cursor-pointer"
                >
                  <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">Date of Birth</div>
                  <div className="text-xs font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {identity.dob} (Age {identity.age})
                  </div>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => copyField('NID Number', identity.nidNumber)}
                  onKeyDown={(e) => e.key === 'Enter' && copyField('NID Number', identity.nidNumber)}
                  title="Click to copy"
                  className="p-1.5 -m-1.5 rounded-lg hover:bg-blue-500/8 cursor-pointer"
                >
                  <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">NID Number</div>
                  <div className="text-xs font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {identity.nidNumber}
                  </div>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => copyField('Blood Group', identity.bloodGroup)}
                  onKeyDown={(e) => e.key === 'Enter' && copyField('Blood Group', identity.bloodGroup)}
                  title="Click to copy"
                  className="p-1.5 -m-1.5 rounded-lg hover:bg-blue-500/8 cursor-pointer"
                >
                  <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">Blood Group</div>
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">{identity.bloodGroup}</div>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => copyField('Gender', identity.gender)}
                  onKeyDown={(e) => e.key === 'Enter' && copyField('Gender', identity.gender)}
                  title="Click to copy"
                  className="p-1.5 -m-1.5 rounded-lg hover:bg-blue-500/8 cursor-pointer"
                >
                  <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">Gender</div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-slate-100">
                    <GenderGlyph genderKey={identity.genderKey} className="w-3.5 h-3.5 shrink-0" />
                    <span>{identity.gender}</span>
                  </div>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => copyField('Address', identity.fullAddress)}
                  onKeyDown={(e) => e.key === 'Enter' && copyField('Address', identity.fullAddress)}
                  title="Click to copy"
                  className="sm:col-span-2 p-1.5 -m-1.5 rounded-lg hover:bg-blue-500/8 cursor-pointer"
                >
                  <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">Address</div>
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">{identity.fullAddress}</div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-end justify-between gap-4 pt-3 border-t border-dashed border-slate-200 dark:border-slate-800">
              <div>
                <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">Holder Signature</div>
                <div className="font-serif italic text-lg text-slate-900 dark:text-white leading-tight">
                  {identity.signatureText || identity.fullName}
                </div>
              </div>
              <div className="flex gap-5 text-xs">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => copyField('Issue Date', identity.issueDate)}
                  className="cursor-pointer"
                >
                  <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">Issue Date</div>
                  <div className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                    {identity.issueDate}
                  </div>
                </div>
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => copyField('Valid Thru', identity.nidExpiryDate)}
                  className="cursor-pointer"
                >
                  <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">Valid Thru</div>
                  <div className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                    {identity.nidExpiryDate}
                  </div>
                </div>
                <div>
                  <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">Nationality</div>
                  <div className="font-bold text-slate-900 dark:text-slate-100">{identity.nationality}</div>
                </div>
              </div>
            </div>
          </section>

          {/* Right Column: USA Smart Card (above Mastercard) + Sandbox Test Mastercard + Casual Info (5 cols) */}
          <div className="lg:col-span-5 flex flex-col gap-5">
            {sc && (
              <section className="relative overflow-hidden rounded-2xl border border-blue-200 dark:border-blue-900/70 bg-gradient-to-br from-[#f8fbff] via-[#ebf3ff] to-[#f1f7ff] dark:from-[#0b162c] dark:via-[#10203d] dark:to-[#162a4d] p-4 space-y-3 shadow-xs">
                <div className="-mx-4 -mt-4 h-[3px] bg-gradient-to-r from-red-700 via-white to-blue-700" />
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-blue-500/20">
                  <div className="flex items-center gap-2 text-[11.5px] font-extrabold text-blue-950 dark:text-slate-100">
                    <svg width="20" height="14" viewBox="0 0 20 14" aria-hidden="true">
                      <rect width="20" height="14" rx="2" fill="#B91C1C" />
                      <rect y="2.5" width="20" height="2" fill="#FFFFFF" />
                      <rect y="6.5" width="20" height="2" fill="#FFFFFF" />
                      <rect y="10.5" width="20" height="2" fill="#FFFFFF" />
                      <rect width="9" height="7.5" rx="1" fill="#1E3A8A" />
                    </svg>
                    <span>{sc.issuingAuthority}</span>
                  </div>
                  <span className="text-[9.5px] font-bold text-red-700 dark:text-red-300">
                    FICTIONAL USA SMART CARD
                  </span>
                </div>

                <div className="flex gap-3 items-start">
                  <div className="flex flex-col items-center gap-1.5 shrink-0">
                    <div className={`w-[58px] h-[66px] rounded-lg overflow-hidden border bg-white dark:bg-slate-900 ${
                      identity.avatarGender === 'female'
                        ? 'border-pink-400/55 dark:border-pink-500/45'
                        : 'border-sky-400/55 dark:border-sky-500/45'
                    }`}>
                      <img
                        src={getPortraitPhotoUrl(identity.avatarId, identity.avatarGender)}
                        alt={`${identity.fullName} smart card portrait`}
                        onError={(e) => {
                          const img = e.currentTarget;
                          if (!img.dataset.fallback) {
                            img.dataset.fallback = '1';
                            img.src = getCartoonAvatarDataUrl(identity.avatarId);
                          }
                        }}
                        className="w-full h-full object-cover object-top"
                      />
                    </div>
                    <div
                      title={`Chip Serial: ${sc.chipSerial}`}
                      className="w-8 h-6 rounded bg-gradient-to-br from-amber-200 to-amber-600 border border-amber-700/40"
                    />
                  </div>

                  <div className="flex-1 min-w-0 grid grid-cols-2 gap-x-3 gap-y-1.5">
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => copyField('USA Smart ID Number', sc.smartCardNumber)}
                      onKeyDown={(e) => e.key === 'Enter' && copyField('USA Smart ID Number', sc.smartCardNumber)}
                      title="Click to copy"
                      className="col-span-2 p-1 -m-1 rounded-md hover:bg-blue-500/10 cursor-pointer"
                    >
                      <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        Smart ID Number
                      </div>
                      <div className="text-xs font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                        {sc.smartCardNumber}
                      </div>
                    </div>

                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => copyField('Smart Card Holder', sc.holderName)}
                      onKeyDown={(e) => e.key === 'Enter' && copyField('Smart Card Holder', sc.holderName)}
                      title="Click to copy"
                      className="p-1 -m-1 rounded-md hover:bg-blue-500/10 cursor-pointer"
                    >
                      <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        Card Holder
                      </div>
                      <div className="text-[11.5px] font-bold text-slate-900 dark:text-slate-100 truncate">
                        {sc.holderName}
                      </div>
                    </div>

                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => copyField('State', sc.stateName)}
                      title="Click to copy"
                      className="p-1 -m-1 rounded-md hover:bg-blue-500/10 cursor-pointer"
                    >
                      <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        State · Sex
                      </div>
                      <div className="inline-flex items-center gap-1 text-[11.5px] font-bold text-slate-900 dark:text-slate-100 truncate">
                        <span>{sc.stateName} · {sc.sex}</span>
                        <GenderGlyph genderKey={sc.sex === 'F' ? 'female' : sc.sex === 'M' ? 'male' : 'neutral'} className="w-3 h-3 shrink-0" />
                      </div>
                    </div>

                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => copyField('DOB / Stats', `${sc.dob} · ${sc.height} ${sc.eyes}`)}
                      title="Click to copy"
                      className="p-1 -m-1 rounded-md hover:bg-blue-500/10 cursor-pointer"
                    >
                      <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        DOB · HGT / EYES
                      </div>
                      <div className="text-[11px] font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 truncate">
                        {sc.dob} · {sc.height} {sc.eyes}
                      </div>
                    </div>

                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => copyField('Smart Card Expiry', sc.expiryDate)}
                      title="Click to copy"
                      className="p-1 -m-1 rounded-md hover:bg-blue-500/10 cursor-pointer"
                    >
                      <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        Valid Thru
                      </div>
                      <div className="text-[11px] font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {sc.expiryDate}
                      </div>
                    </div>

                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => copyField('USA Smart Card Address', sc.usaAddress)}
                      onKeyDown={(e) => e.key === 'Enter' && copyField('USA Smart Card Address', sc.usaAddress)}
                      title="Click to copy"
                      className="col-span-2 p-1 -m-1 rounded-md hover:bg-blue-500/10 cursor-pointer"
                    >
                      <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        USA Address
                      </div>
                      <div className="text-[11.5px] font-bold text-slate-900 dark:text-slate-100">
                        {sc.usaAddress}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-dashed border-blue-500/25 text-[10.5px] text-slate-600 dark:text-slate-400">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => copyField('Smart Chip Serial', sc.chipSerial)}
                    className="cursor-pointer font-mono tabular-nums hover:text-blue-600 dark:hover:text-blue-300"
                  >
                    Chip: {sc.chipSerial}
                  </div>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => copyField('Document Code', sc.docDiscriminator)}
                    className="cursor-pointer font-mono tabular-nums hover:text-blue-600 dark:hover:text-blue-300"
                  >
                    {sc.docDiscriminator}
                  </div>
                  <span className="font-semibold">{sc.cardClass}</span>
                </div>
              </section>
            )}

            {mc && (
              <section className="rounded-2xl p-5 text-slate-50 bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 border border-slate-700/60 shadow-md space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-6 rounded bg-gradient-to-br from-amber-300 to-amber-600 border border-white/30" />
                    <span className="text-[10.5px] font-semibold text-slate-300">
                      TEST SANDBOX MASTERCARD
                    </span>
                  </div>
                  <svg width="42" height="26" viewBox="0 0 44 28" aria-hidden="true">
                    <circle cx="16" cy="14" r="10" fill="#EB001B" />
                    <circle cx="28" cy="14" r="10" fill="#F79E1B" fillOpacity="0.88" />
                  </svg>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => copyField('Test Mastercard Number', mc.cardNumber)}
                  onKeyDown={(e) => e.key === 'Enter' && copyField('Test Mastercard Number', mc.cardNumber)}
                  title="Click to copy test card number"
                  className="font-mono tabular-nums text-lg sm:text-xl font-bold tracking-wider text-white cursor-pointer hover:text-sky-200 transition-colors"
                >
                  {mc.cardNumber}
                </div>

                <div className="grid grid-cols-12 gap-2 text-xs">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => copyField('Card Holder', mc.cardHolderName)}
                    className="col-span-6 cursor-pointer"
                  >
                    <div className="text-[10px] text-slate-400">CARD HOLDER</div>
                    <div className="font-bold truncate">{mc.cardHolderName}</div>
                  </div>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => copyField('Expiry', mc.expiry)}
                    className="col-span-3 cursor-pointer"
                  >
                    <div className="text-[10px] text-slate-400">EXPIRES</div>
                    <div className="font-mono tabular-nums font-bold">{mc.expiry}</div>
                  </div>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => copyField('Test CVC', mc.cvc)}
                    className="col-span-3 cursor-pointer"
                  >
                    <div className="text-[10px] text-slate-400">TEST CVC</div>
                    <div className="font-mono tabular-nums font-bold">{mc.cvc}</div>
                  </div>
                </div>

                <div className="text-[10.5px] text-slate-400">
                  Billing ZIP: {identity.postalCode} · Fictional sandbox card for UI/checkout testing
                </div>
              </section>
            )}

            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-3 flex-1">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Matching Account &amp; Contact Details
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => copyField('Primary Username', identity.username)}
                  title="Click to copy"
                  className="p-1.5 -m-1.5 rounded-lg hover:bg-blue-500/8 cursor-pointer"
                >
                  <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                    Primary Username
                  </div>
                  <div className="text-xs font-mono font-bold text-slate-900 dark:text-slate-100 truncate">
                    {identity.username}
                  </div>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => copyField('Suggested Test Email', identity.suggestedEmail)}
                  title="Click to copy"
                  className="p-1.5 -m-1.5 rounded-lg hover:bg-blue-500/8 cursor-pointer"
                >
                  <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                    Suggested Test Email
                  </div>
                  <div className="text-xs font-mono font-bold text-slate-900 dark:text-slate-100 truncate">
                    {identity.suggestedEmail}
                  </div>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  onClick={() =>
                    copyField(
                      'Similar Usernames',
                      (identity.usernameCandidates || []).slice(0, 4).join(', ')
                    )
                  }
                  title="Click to copy"
                  className="sm:col-span-2 p-1.5 -m-1.5 rounded-lg hover:bg-blue-500/8 cursor-pointer"
                >
                  <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                    Similar Usernames
                  </div>
                  <div className="text-xs font-mono font-semibold text-slate-700 dark:text-slate-300 break-words">
                    {(identity.usernameCandidates || []).slice(0, 4).join(' · ')}
                  </div>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => copyField('Test Phone', identity.phone)}
                  title="Click to copy"
                  className="p-1.5 -m-1.5 rounded-lg hover:bg-blue-500/8 cursor-pointer"
                >
                  <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                    Test Phone
                  </div>
                  <div className="text-xs font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                    {identity.phone}
                  </div>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  onClick={() =>
                    copyField('Occupation', `${identity.occupation} · ${identity.company}`)
                  }
                  title="Click to copy"
                  className="p-1.5 -m-1.5 rounded-lg hover:bg-blue-500/8 cursor-pointer"
                >
                  <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                    Occupation &amp; Company
                  </div>
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                    {identity.occupation} · {identity.company}
                  </div>
                </div>
              </div>

              <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                Tip: Click any field above to copy it immediately.
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
