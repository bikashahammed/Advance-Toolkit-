/**
 * Advance Toolkit — Core Fake name Generator Orchestrator
 * Combines regional name synthesis, similar username/email preview generation,
 * 64-portrait cartoon NID avatar matching, NID card fields, and sandbox Test Mastercard generation.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { loadCustomDatasetPacks } from './dataset-manager.js';
import { generateRegionalName } from './regional-name-engine.js';
import { generateUsernameAndEmail } from './username-generator.js';
import { IdentityDeduplicator } from './username-deduplicator.js';
import { evaluateHandleCheck } from './availability-manager.js';
import { generateFictionalDetails } from './fictional-data-generator.js';
import { pickRandomAvatarSpec } from './cartoon-avatars.js';

export const GENERATION_MODES = [
  { id: 'single', label: 'Single Full Identity' },
  { id: 'bulk', label: 'Bulk Identity List' },
  { id: 'username_only', label: 'Username & Suggested Email' },
  { id: 'name_only', label: 'Name Only' },
  { id: 'custom', label: 'Custom Field Selection' },
];

export const CUSTOM_FIELD_OPTIONS = [
  { id: 'fullName', label: 'Full Name' },
  { id: 'username', label: 'Username & Suggested Email' },
  { id: 'gender', label: 'Gender & Style' },
  { id: 'ageDob', label: 'Age & Date of Birth' },
  { id: 'phone', label: 'Test Phone Number' },
  { id: 'address', label: 'Fictional Street Address' },
  { id: 'work', label: 'Occupation & Fictional Company' },
  { id: 'locale', label: 'Nationality, Language & Time Zone' },
];

export function normalizeConfig(raw = {}) {
  const mode = GENERATION_MODES.some((m) => m.id === raw.mode) ? raw.mode : 'single';
  const quantity = Math.max(1, Math.min(500, Number(raw.quantity) || 1));

  return {
    mode,
    quantity,
    gender: raw.gender || 'random',
    region: raw.region || 'RANDOM',
    ageRange: raw.ageRange || 'random',
    nameStyle: raw.nameStyle || 'random',
    providerDomain: raw.providerDomain || 'gmail.com',
    customDomain: raw.customDomain || '',
    separator: raw.separator || 'auto',
    numberSuffixMode: raw.numberSuffixMode || 'auto',
    includeMiddleName: raw.includeMiddleName ?? 'auto',
    includeNativeScript: raw.includeNativeScript !== false,
    avoidDuplicates: raw.avoidDuplicates !== false,
    selectedFields:
      Array.isArray(raw.selectedFields) && raw.selectedFields.length
        ? raw.selectedFields
        : CUSTOM_FIELD_OPTIONS.map((f) => f.id),
  };
}

function makeRecordId() {
  return `id_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

async function createSingleRecord({ cfg, customPacks, deduplicator }) {
  let nameObj = null;
  for (let attempt = 0; attempt < 24; attempt++) {
    const candidate = generateRegionalName({
      region: cfg.region,
      gender: cfg.gender,
      style: cfg.nameStyle,
      includeMiddleName: cfg.includeMiddleName,
      includeNativeScript: cfg.includeNativeScript,
      customPacks,
    });
    if (!cfg.avoidDuplicates || !deduplicator.isNameUsed(candidate.fullName)) {
      nameObj = candidate;
      break;
    }
    nameObj = candidate;
  }

  const avatarSpec = pickRandomAvatarSpec(nameObj.genderKey);

  const fictional = generateFictionalDetails({
    regionCode: nameObj.regionCode,
    ageRange: cfg.ageRange,
    firstName: nameObj.firstName,
    lastName: nameObj.lastName,
    fullName: nameObj.fullName,
    genderKey: nameObj.genderKey,
  });

  const userObj = generateUsernameAndEmail({
    firstName: nameObj.firstName,
    middleName: nameObj.middleName,
    lastName: nameObj.lastName,
    separator: cfg.separator,
    numberSuffixMode: cfg.numberSuffixMode,
    birthYear: fictional.birthYear,
    providerDomain: cfg.providerDomain,
    customDomain: cfg.customDomain,
    isUsernameTakenFn: cfg.avoidDuplicates
      ? (u) => deduplicator.isUsernameUsed(u)
      : null,
  });

  const handleCheck = evaluateHandleCheck({
    username: userObj.username,
    providerDomain: userObj.emailDomain,
    isLocalDuplicate: deduplicator.isUsernameUsed(userObj.username),
  });

  if (cfg.avoidDuplicates) {
    await deduplicator.registerIdentity({
      fullName: nameObj.fullName,
      username: userObj.username,
    });
  }

  return {
    id: makeRecordId(),
    createdAt: new Date().toISOString(),
    dataLabel: 'FICTIONAL TEST DATA',
    mode: cfg.mode,
    selectedFields: [...cfg.selectedFields],

    // Cartoon NID Portrait
    avatarId: avatarSpec.id,
    avatarGender: avatarSpec.gender,
    avatarNumber: avatarSpec.indexNumber,

    // Name fields
    firstName: nameObj.firstName,
    middleName: nameObj.middleName,
    lastName: nameObj.lastName,
    fullName: nameObj.fullName,
    nativeName: nameObj.nativeName,
    gender: nameObj.gender,
    genderKey: nameObj.genderKey,
    nameStyle: nameObj.style,

    // Username & Suggested Email
    username: userObj.username,
    usernameCandidates: userObj.usernameCandidates,
    emailDomain: userObj.emailDomain,
    suggestedEmail: userObj.suggestedEmail,
    providerPreviews: userObj.providerPreviews,

    // Policy-compliant Availability Status
    availabilityStatus: handleCheck.availabilityStatus,
    syntaxValid: handleCheck.syntaxValid,
    syntaxNote: handleCheck.syntaxNote,
    localDuplicate: handleCheck.localDuplicate,
    officialSignupUrl: handleCheck.officialSignupUrl,

    // Fictional Contact, NID & Test Mastercard Metadata
    age: fictional.age,
    dob: fictional.dob,
    phone: fictional.phone,
    streetAddress: fictional.streetAddress,
    city: fictional.city,
    state: fictional.state,
    postalCode: fictional.postalCode,
    country: fictional.country,
    countryCode: fictional.countryCode,
    fullAddress: fictional.fullAddress,
    occupation: fictional.occupation,
    company: fictional.company,
    websitePlaceholder: fictional.websitePlaceholder,
    nationality: fictional.nationality,
    language: fictional.language,
    timezone: fictional.timezone,

    nidLabel: fictional.nidLabel,
    nidNumber: fictional.nidNumber,
    fatherName: fictional.fatherName,
    motherName: fictional.motherName,
    bloodGroup: fictional.bloodGroup,
    issueDate: fictional.issueDate,
    nidExpiryDate: fictional.nidExpiryDate,
    signatureText: fictional.signatureText,
    testMastercard: fictional.testMastercard,
    usaSmartCard: fictional.usaSmartCard,
  };
}

export async function generateIdentities(rawConfig = {}, sharedDeduplicator = null) {
  const cfg = normalizeConfig(rawConfig);
  const customPacks = await loadCustomDatasetPacks();
  const deduplicator = sharedDeduplicator || new IdentityDeduplicator();
  await deduplicator.hydrate();

  const count = cfg.quantity;
  const records = [];

  for (let i = 0; i < count; i++) {
    const rec = await createSingleRecord({ cfg, customPacks, deduplicator });
    records.push(rec);
    if (i > 0 && i % 25 === 0) {
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  return {
    config: cfg,
    records,
    dedupeStats: deduplicator.getStats(),
  };
}

export async function regenerateIdentityField(
  existingRecord,
  fieldGroup,
  rawConfig = {},
  sharedDeduplicator = null
) {
  const cfg = normalizeConfig({ ...rawConfig, quantity: 1 });
  const customPacks = await loadCustomDatasetPacks();
  const deduplicator = sharedDeduplicator || new IdentityDeduplicator();
  await deduplicator.hydrate();

  const updated = { ...existingRecord };

  if (fieldGroup === 'all') {
    const fresh = await createSingleRecord({ cfg, customPacks, deduplicator });
    return { ...fresh, id: existingRecord.id };
  }

  if (fieldGroup === 'name') {
    const nameObj = generateRegionalName({
      region: cfg.region === 'RANDOM' ? existingRecord.countryCode : cfg.region,
      gender: cfg.gender,
      style: cfg.nameStyle,
      includeMiddleName: cfg.includeMiddleName,
      includeNativeScript: cfg.includeNativeScript,
      customPacks,
    });
    const avatarSpec = pickRandomAvatarSpec(nameObj.genderKey);
    const userObj = generateUsernameAndEmail({
      firstName: nameObj.firstName,
      middleName: nameObj.middleName,
      lastName: nameObj.lastName,
      separator: cfg.separator,
      numberSuffixMode: cfg.numberSuffixMode,
      birthYear: Number(String(existingRecord.dob || '1995').slice(0, 4)) || 1995,
      providerDomain: cfg.providerDomain,
      customDomain: cfg.customDomain,
      isUsernameTakenFn: cfg.avoidDuplicates ? (u) => deduplicator.isUsernameUsed(u) : null,
    });
    const handleCheck = evaluateHandleCheck({
      username: userObj.username,
      providerDomain: userObj.emailDomain,
      isLocalDuplicate: deduplicator.isUsernameUsed(userObj.username),
    });
    if (cfg.avoidDuplicates) {
      await deduplicator.registerIdentity({ fullName: nameObj.fullName, username: userObj.username });
    }
    return {
      ...updated,
      avatarId: avatarSpec.id,
      avatarGender: avatarSpec.gender,
      avatarNumber: avatarSpec.indexNumber,
      firstName: nameObj.firstName,
      middleName: nameObj.middleName,
      lastName: nameObj.lastName,
      fullName: nameObj.fullName,
      nativeName: nameObj.nativeName,
      gender: nameObj.gender,
      genderKey: nameObj.genderKey,
      nameStyle: nameObj.style,
      signatureText: nameObj.fullName,
      usaSmartCard: updated.usaSmartCard
        ? {
            ...updated.usaSmartCard,
            holderName: nameObj.fullName,
            signatureText: nameObj.fullName,
            sex: nameObj.genderKey === 'female' ? 'F' : nameObj.genderKey === 'male' ? 'M' : 'X',
          }
        : undefined,
      username: userObj.username,
      usernameCandidates: userObj.usernameCandidates,
      suggestedEmail: userObj.suggestedEmail,
      emailDomain: userObj.emailDomain,
      providerPreviews: userObj.providerPreviews,
      availabilityStatus: 'Unknown',
      syntaxValid: handleCheck.syntaxValid,
      syntaxNote: handleCheck.syntaxNote,
      localDuplicate: handleCheck.localDuplicate,
      officialSignupUrl: handleCheck.officialSignupUrl,
    };
  }

  return updated;
}
