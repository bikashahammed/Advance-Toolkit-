/**
 * Advance Toolkit — Identity Generator Typed Web App Bridge
 * Wraps the shared fictional identity engine and connects Web App XLSX/CSV exporters.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { buildCsvString, buildXlsxBytes } from './xlsxExporter';
// @ts-ignore — shared ES module engine
import { REGION_CATALOG as RAW_REGIONS, CORE_DATASET_VERSION, DATASET_SOURCES } from '../../extension/tools/identity-generator/name-database.js';
// @ts-ignore — shared ES module engine
import {
  buildDatasetPackTemplate as rawBuildTemplate,
  deleteCustomDatasetPack as rawDeletePack,
  getDatasetStatusReport as rawGetStatusReport,
  saveCustomDatasetPack as rawSavePack,
} from '../../extension/tools/identity-generator/dataset-manager.js';
// @ts-ignore — shared ES module engine
import { EMAIL_PROVIDER_DOMAINS as RAW_PROVIDERS, resolveEmailDomain as rawResolveEmailDomain } from '../../extension/tools/identity-generator/username-generator.js';
// @ts-ignore — shared ES module engine
import { IdentityDeduplicator } from '../../extension/tools/identity-generator/username-deduplicator.js';
// @ts-ignore — shared ES module engine
import { AVAILABILITY_STATES as RAW_AVAIL_STATES, evaluateHandleCheck as rawEvaluateHandle } from '../../extension/tools/identity-generator/availability-manager.js';
// @ts-ignore — shared ES module engine
import {
  CUSTOM_FIELD_OPTIONS as RAW_CUSTOM_FIELDS,
  GENERATION_MODES as RAW_GEN_MODES,
  generateIdentities as rawGenerateIdentities,
  regenerateIdentityField as rawRegenerateField,
} from '../../extension/tools/identity-generator/identity-generator.js';
// @ts-ignore — shared ES module engine
import {
  clearFavoriteIdentities as rawClearFavorites,
  loadFavoriteIdentities as rawLoadFavorites,
  removeFavoriteIdentity as rawRemoveFavorite,
  saveFavoriteIdentity as rawSaveFavorite,
} from '../../extension/tools/identity-generator/favorites-manager.js';
// @ts-ignore — shared ES module engine
import {
  clearIdentityHistory as rawClearHistory,
  deleteHistoryEntry as rawDeleteHistoryEntry,
  loadIdentityHistory as rawLoadHistory,
  recordIdentityBatchHistory as rawRecordHistory,
} from '../../extension/tools/identity-generator/history-manager.js';

// @ts-ignore — shared ES module engine
import {
  buildCartoonAvatarDataUrl as rawBuildAvatarDataUrl,
  getWebPortraitPhotoUrl as rawGetWebPortraitPhotoUrl,
  TOTAL_CARTOON_AVATARS as RAW_TOTAL_AVATARS,
} from '../../extension/tools/identity-generator/cartoon-avatars.js';

export type AvailabilityStatus = 'Unknown' | 'Available' | 'Unavailable';
export type GenerationModeId = 'single' | 'bulk' | 'username_only' | 'name_only' | 'custom';
export type GenderOption = 'random' | 'male' | 'female' | 'neutral';
export type NameStyleOption = 'random' | 'modern' | 'traditional' | 'professional' | 'international';
export type AgeRangeOption = 'random' | '18-25' | '26-35' | '36-45' | '46-60';
export type ExportScope = 'full' | 'names' | 'usernames' | 'emails' | 'selected';

export interface ProviderPreviewItem {
  provider: string;
  label: string;
  suggestedEmail: string;
  signupUrl: string;
}

export interface TestMastercardDetails {
  cardLabel: string;
  network: string;
  cardNumber: string;
  rawDigits: string;
  expiry: string;
  cvc: string;
  cardHolderName: string;
  billingPostalCode: string;
  billingAddress: string;
  billingCountry: string;
}

export interface UsaSmartCardDetails {
  cardLabel: string;
  issuingAuthority: string;
  stateName: string;
  stateCode: string;
  smartCardNumber: string;
  docDiscriminator: string;
  holderName: string;
  dob: string;
  sex: string;
  height: string;
  eyes: string;
  hair: string;
  cardClass: string;
  usaAddress: string;
  usaPostalCode: string;
  issueDate: string;
  expiryDate: string;
  chipSerial: string;
  signatureText: string;
}

export interface GeneratedIdentityRecord {
  id: string;
  createdAt: string;
  dataLabel: string;
  mode: GenerationModeId;
  selectedFields: string[];
  avatarId: string;
  avatarGender: string;
  avatarNumber: number;
  firstName: string;
  middleName: string;
  lastName: string;
  fullName: string;
  nativeName: string;
  gender: string;
  genderKey: string;
  nameStyle: string;
  username: string;
  usernameCandidates: string[];
  emailDomain: string;
  suggestedEmail: string;
  providerPreviews: ProviderPreviewItem[];
  availabilityStatus: AvailabilityStatus;
  syntaxValid: boolean;
  syntaxNote: string;
  localDuplicate: boolean;
  officialSignupUrl: string;
  age: number;
  dob: string;
  phone: string;
  streetAddress: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  countryCode: string;
  fullAddress: string;
  occupation: string;
  company: string;
  websitePlaceholder: string;
  nationality: string;
  language: string;
  timezone: string;
  nidLabel: string;
  nidNumber: string;
  fatherName: string;
  motherName: string;
  bloodGroup: string;
  issueDate: string;
  nidExpiryDate: string;
  signatureText: string;
  testMastercard: TestMastercardDetails;
  usaSmartCard: UsaSmartCardDetails;
  favoritedAt?: string;
}

export const TOTAL_CARTOON_AVATARS: number = RAW_TOTAL_AVATARS as number;

export function getPortraitPhotoUrl(avatarId: string, genderHint = ''): string {
  return (rawGetWebPortraitPhotoUrl as (id: string, g?: string) => string)(avatarId, genderHint);
}

export function getCartoonAvatarDataUrl(avatarId: string): string {
  return (rawBuildAvatarDataUrl as (id: string) => string)(avatarId);
}

export interface CustomDatasetPack {
  id: string;
  name: string;
  region: string;
  version: string;
  sourceAttribution: string;
  license: string;
  maleFirst: string[];
  femaleFirst: string[];
  neutralFirst: string[];
  middle: string[];
  last: string[];
  installedAt: string;
}

export interface DatasetStatusReport {
  version: string;
  coreVersion: string;
  regionCount: number;
  bundledNameRecords: number;
  customPackCount: number;
  customPackNameRecords: number;
  totalLoadedNameRecords: number;
  regionalUniqueCombinations: number;
  crossRegionalUniqueCombinations: number;
  offlineReady: boolean;
  updateStatus: string;
  customPacks: CustomDatasetPack[];
  sources: Array<{ name: string; license: string; coverage: string }>;
}

export interface IdentityHistoryBatch {
  id: string;
  createdAt: string;
  count: number;
  mode: string;
  region: string;
  gender: string;
  nameStyle: string;
  providerDomain: string;
  sampleNames: string[];
  records: GeneratedIdentityRecord[];
}

export interface RegionInfo {
  code: string;
  name: string;
}

export const REGION_OPTIONS: RegionInfo[] = (RAW_REGIONS as Array<{ code: string; name: string }>).map(
  (r) => ({ code: r.code, name: r.name })
);

export const GENERATION_MODES: Array<{ id: GenerationModeId; label: string }> =
  RAW_GEN_MODES as Array<{ id: GenerationModeId; label: string }>;

export const CUSTOM_FIELD_OPTIONS: Array<{ id: string; label: string }> =
  RAW_CUSTOM_FIELDS as Array<{ id: string; label: string }>;

export const EMAIL_PROVIDER_DOMAINS: Array<{ id: string; label: string; signupUrl: string }> =
  RAW_PROVIDERS as Array<{ id: string; label: string; signupUrl: string }>;

export const AVAILABILITY_STATES: AvailabilityStatus[] = RAW_AVAIL_STATES as AvailabilityStatus[];

export { CORE_DATASET_VERSION, DATASET_SOURCES, IdentityDeduplicator };

export async function generateIdentities(
  config: Record<string, unknown>,
  deduplicator?: IdentityDeduplicator
): Promise<{ config: Record<string, unknown>; records: GeneratedIdentityRecord[]; dedupeStats: { uniqueNamesTracked: number; uniqueUsernamesTracked: number } }> {
  return (await (rawGenerateIdentities as (c: Record<string, unknown>, d?: unknown) => Promise<unknown>)(
    config,
    deduplicator ?? null
  )) as {
    config: Record<string, unknown>;
    records: GeneratedIdentityRecord[];
    dedupeStats: { uniqueNamesTracked: number; uniqueUsernamesTracked: number };
  };
}

export async function regenerateIdentityField(
  existing: GeneratedIdentityRecord,
  fieldGroup: 'all' | 'name' | 'username' | 'details',
  config: Record<string, unknown>,
  deduplicator?: IdentityDeduplicator
): Promise<GeneratedIdentityRecord> {
  return (await (
    rawRegenerateField as (
      e: GeneratedIdentityRecord,
      f: string,
      c: Record<string, unknown>,
      d?: unknown
    ) => Promise<unknown>
  )(existing, fieldGroup, config, deduplicator ?? null)) as GeneratedIdentityRecord;
}

export function switchRecordProviderDomain(
  rec: GeneratedIdentityRecord,
  providerDomain: string,
  customDomain = ''
): GeneratedIdentityRecord {
  const resolvedDomain = rawResolveEmailDomain({ providerDomain, customDomain }) as string;
  const check = rawEvaluateHandle({
    username: rec.username,
    providerDomain: resolvedDomain,
    isLocalDuplicate: rec.localDuplicate,
  }) as { syntaxValid: boolean; syntaxNote: string; officialSignupUrl: string };
  const matching = EMAIL_PROVIDER_DOMAINS.find((p) => p.id === resolvedDomain);
  return {
    ...rec,
    emailDomain: resolvedDomain,
    suggestedEmail: `${rec.username}@${resolvedDomain}`,
    syntaxValid: check.syntaxValid,
    syntaxNote: check.syntaxNote,
    officialSignupUrl: matching ? matching.signupUrl : rec.officialSignupUrl,
    availabilityStatus: 'Unknown',
  };
}

export function applyUsernameCandidate(
  rec: GeneratedIdentityRecord,
  candidateUsername: string
): GeneratedIdentityRecord {
  const check = rawEvaluateHandle({
    username: candidateUsername,
    providerDomain: rec.emailDomain,
    isLocalDuplicate: false,
  }) as { syntaxValid: boolean; syntaxNote: string };
  return {
    ...rec,
    username: candidateUsername,
    suggestedEmail: `${candidateUsername}@${rec.emailDomain}`,
    providerPreviews: EMAIL_PROVIDER_DOMAINS.map((p) => ({
      provider: p.id,
      label: p.label,
      suggestedEmail: `${candidateUsername}@${p.id}`,
      signupUrl: p.signupUrl,
    })),
    syntaxValid: check.syntaxValid,
    syntaxNote: check.syntaxNote,
    availabilityStatus: 'Unknown',
  };
}

export async function getDatasetStatusReport(): Promise<DatasetStatusReport> {
  return (await rawGetStatusReport()) as DatasetStatusReport;
}

export async function saveCustomDatasetPack(rawJsonOrObj: string | Record<string, unknown>): Promise<CustomDatasetPack> {
  return (await rawSavePack(rawJsonOrObj)) as CustomDatasetPack;
}

export async function deleteCustomDatasetPack(packId: string): Promise<void> {
  await rawDeletePack(packId);
}

export function buildDatasetPackTemplate(regionCode: string): Record<string, unknown> {
  return rawBuildTemplate(regionCode) as Record<string, unknown>;
}

export async function loadFavoriteIdentities(): Promise<GeneratedIdentityRecord[]> {
  return (await rawLoadFavorites()) as GeneratedIdentityRecord[];
}

export async function saveFavoriteIdentity(record: GeneratedIdentityRecord): Promise<GeneratedIdentityRecord | null> {
  return (await rawSaveFavorite(record)) as GeneratedIdentityRecord | null;
}

export async function removeFavoriteIdentity(id: string): Promise<void> {
  await rawRemoveFavorite(id);
}

export async function clearFavoriteIdentities(): Promise<void> {
  await rawClearFavorites();
}

export async function loadIdentityHistory(): Promise<IdentityHistoryBatch[]> {
  return (await rawLoadHistory()) as IdentityHistoryBatch[];
}

export async function recordIdentityBatchHistory(payload: {
  config: Record<string, unknown>;
  records: GeneratedIdentityRecord[];
}): Promise<IdentityHistoryBatch | null> {
  return (await rawRecordHistory(payload)) as IdentityHistoryBatch | null;
}

export async function deleteHistoryEntry(id: string): Promise<void> {
  await rawDeleteHistoryEntry(id);
}

export async function clearIdentityHistory(): Promise<void> {
  await rawClearHistory();
}

function getExportColumnsAndRows(
  records: GeneratedIdentityRecord[],
  scope: Exclude<ExportScope, 'selected'> = 'full'
): { headers: string[]; rows: Array<Array<string | number>>; sheetName: string } {
  if (scope === 'names') {
    return {
      sheetName: 'Generated Names',
      headers: ['Data Label', 'Full Name', 'First Name', 'Middle Name', 'Last Name', 'Native Script', 'Gender', 'Country'],
      rows: records.map((r) => [
        r.dataLabel || 'FICTIONAL TEST DATA',
        r.fullName || '',
        r.firstName || '',
        r.middleName || '',
        r.lastName || '',
        r.nativeName || '',
        r.gender || '',
        r.country || '',
      ]),
    };
  }
  if (scope === 'usernames') {
    return {
      sheetName: 'Usernames',
      headers: ['Full Name', 'Username', 'Suggested Email', 'Availability Status', 'Syntax Valid', 'Candidates'],
      rows: records.map((r) => [
        r.fullName || '',
        r.username || '',
        r.suggestedEmail || '',
        r.availabilityStatus || 'Unknown',
        r.syntaxValid ? 'Valid' : 'Check Syntax',
        (r.usernameCandidates || []).join(', '),
      ]),
    };
  }
  if (scope === 'emails') {
    return {
      sheetName: 'Suggested Emails',
      headers: ['Suggested Test Email (Preview)', 'Username', 'Provider Domain', 'Availability Status', 'Full Name', 'Data Label'],
      rows: records.map((r) => [
        r.suggestedEmail || '',
        r.username || '',
        r.emailDomain || '',
        r.availabilityStatus || 'Unknown',
        r.fullName || '',
        r.dataLabel || 'FICTIONAL TEST DATA',
      ]),
    };
  }
  return {
    sheetName: 'Fictional Identities',
    headers: [
      'Data Label',
      'Full Name',
      'First Name',
      'Middle Name',
      'Last Name',
      'Native Name',
      'Gender',
      'Age',
      'Date of Birth',
      'Username',
      'Suggested Test Email',
      'Availability Status',
      'Test Phone',
      'Street Address',
      'City',
      'State / Region',
      'Postal Code',
      'Country',
      'Occupation',
      'Fictional Company',
      'Example Website',
      'Nationality',
      'Language',
      'Time Zone',
    ],
    rows: records.map((r) => [
      r.dataLabel || 'FICTIONAL TEST DATA',
      r.fullName || '',
      r.firstName || '',
      r.middleName || '',
      r.lastName || '',
      r.nativeName || '',
      r.gender || '',
      r.age ?? '',
      r.dob || '',
      r.username || '',
      r.suggestedEmail || '',
      r.availabilityStatus || 'Unknown',
      r.phone || '',
      r.streetAddress || '',
      r.city || '',
      r.state || '',
      r.postalCode || '',
      r.country || '',
      r.occupation || '',
      r.company || '',
      r.websitePlaceholder || '',
      r.nationality || '',
      r.language || '',
      r.timezone || '',
    ]),
  };
}

export function buildIdentityCsvExport(
  records: GeneratedIdentityRecord[],
  scope: Exclude<ExportScope, 'selected'> = 'full'
): string {
  const { headers, rows } = getExportColumnsAndRows(records, scope);
  return buildCsvString(headers, rows);
}

export function buildIdentityXlsxExport(
  records: GeneratedIdentityRecord[],
  scope: Exclude<ExportScope, 'selected'> = 'full'
): Uint8Array {
  const { headers, rows, sheetName } = getExportColumnsAndRows(records, scope);
  return buildXlsxBytes(sheetName, headers, rows);
}

export function buildIdentityJsonExport(
  records: GeneratedIdentityRecord[],
  scope: Exclude<ExportScope, 'selected'> = 'full'
): string {
  if (scope === 'names') {
    return JSON.stringify(
      records.map((r) => ({
        dataLabel: r.dataLabel,
        fullName: r.fullName,
        firstName: r.firstName,
        middleName: r.middleName,
        lastName: r.lastName,
        nativeName: r.nativeName,
        gender: r.gender,
        country: r.country,
      })),
      null,
      2
    );
  }
  if (scope === 'usernames') {
    return JSON.stringify(
      records.map((r) => ({
        username: r.username,
        suggestedEmail: r.suggestedEmail,
        availabilityStatus: r.availabilityStatus,
        candidates: r.usernameCandidates,
      })),
      null,
      2
    );
  }
  if (scope === 'emails') {
    return JSON.stringify(
      records.map((r) => ({
        suggestedEmail: r.suggestedEmail,
        emailDomain: r.emailDomain,
        availabilityStatus: r.availabilityStatus,
        dataLabel: r.dataLabel,
      })),
      null,
      2
    );
  }
  return JSON.stringify(records, null, 2);
}

export function buildIdentityTxtExport(
  records: GeneratedIdentityRecord[],
  scope: Exclude<ExportScope, 'selected'> = 'full'
): string {
  if (scope === 'names') {
    return records.map((r) => r.fullName).filter(Boolean).join('\n');
  }
  if (scope === 'usernames') {
    return records.map((r) => r.username).filter(Boolean).join('\n');
  }
  if (scope === 'emails') {
    return records.map((r) => r.suggestedEmail).filter(Boolean).join('\n');
  }
  return records
    .map(
      (r, idx) =>
        `[${idx + 1}] ${r.fullName} (${r.dataLabel || 'FICTIONAL TEST DATA'})\n` +
        `    Username: ${r.username} | Suggested Email: ${r.suggestedEmail} [${r.availabilityStatus}]\n` +
        `    Demographics: ${r.gender}, Age ${r.age} (${r.dob}) | ${r.country}\n` +
        `    Test Phone: ${r.phone}\n` +
        `    Test Address: ${r.fullAddress}\n` +
        `    Work: ${r.occupation} at ${r.company} (${r.websitePlaceholder})`
    )
    .join('\n\n');
}
