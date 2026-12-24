/**
 * Advance Toolkit — Fictional Test Metadata Generator (NID & Test Mastercard Sandbox Edition)
 * Strictly generates RFC-2606 / reserved drama & QA test phone numbers, synthetic addresses,
 * NID card fields, and Luhn-valid SANDBOX TEST Mastercard fixtures labeled FICTIONAL TEST DATA.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { cleanNameEntry, getRegionConfig } from './name-database.js';
import { toAsciiSlug } from './username-generator.js';

const TEST_STREET_NAMES = [
  'Example Avenue',
  'Sample Street',
  'Testwood Lane',
  'Fixture Boulevard',
  'Northwind Way',
  'Oakridge Test Road',
  'Placeholder Court',
  'Sandbox Drive',
  'Harborview Example St',
  'Westbrook Sample Way',
];

const OCCUPATIONS = [
  'QA Automation Engineer',
  'Frontend UI Designer',
  'Software Test Analyst',
  'Database Administrator',
  'Product Operations Coordinator',
  'Technical Writer',
  'Systems Integration Specialist',
  'UX Research Associate',
  'Cloud Solutions Architect',
  'Business Intelligence Analyst',
  'Release Engineering Lead',
  'Full-Stack Developer',
  'Data Governance Specialist',
  'Customer Onboarding Manager',
];

const FICTIONAL_COMPANIES = [
  'Northwind Test Systems',
  'BlueRidge QA Labs',
  'Apex Sandbox Technologies',
  'Oakwood Synthetic Group',
  'Summit Fixture Solutions',
  'Clearview Demo Works',
  'Harborline Software Studio',
  'Riverstone Sample Corp',
  'Crestwood Analytics LLC',
  'Brightpath Educational Systems',
];

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];

// Standard sandbox / test Mastercard prefixes used cleanly for QA forms (never real issued PANs)
const SANDBOX_MASTERCARD_PREFIXES = ['555555', '542523', '510510', '520082'];

const US_STATE_NAMES = {
  NY: 'New York',
  CA: 'California',
  IL: 'Illinois',
  TX: 'Texas',
  AZ: 'Arizona',
  PA: 'Pennsylvania',
  FL: 'Florida',
  WA: 'Washington',
  CO: 'Colorado',
  MA: 'Massachusetts',
  GA: 'Georgia',
  NV: 'Nevada',
};

const EYE_COLORS = ['BRN', 'BLU', 'HZL', 'GRN'];
const HAIR_SHADES = ['BLK', 'BRN', 'BLN', 'SDY'];

function randInt(min, max, rng = Math.random) {
  return Math.floor(rng() * (max - min + 1)) + min;
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function pad4(n) {
  return String(n).padStart(4, '0');
}

function computeLuhnCheckDigit(partialDigits) {
  let sum = 0;
  let shouldDouble = true;
  for (let i = partialDigits.length - 1; i >= 0; i--) {
    let digit = Number(partialDigits[i]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return String((10 - (sum % 10)) % 10);
}

export function generateTestMastercard({
  cardHolderName = 'TEST USER',
  billingAddress = '',
  postalCode = '10001',
  country = 'United States',
  rng = Math.random,
} = {}) {
  const prefix =
    SANDBOX_MASTERCARD_PREFIXES[randInt(0, SANDBOX_MASTERCARD_PREFIXES.length - 1, rng)];
  let body = prefix;
  while (body.length < 15) {
    body += String(randInt(0, 9, rng));
  }
  const full16 = body + computeLuhnCheckDigit(body);
  const formattedNumber = `${full16.slice(0, 4)} ${full16.slice(4, 8)} ${full16.slice(8, 12)} ${full16.slice(12, 16)}`;

  const nowYear = new Date().getFullYear();
  const expMonth = pad2(randInt(1, 12, rng));
  const expYear = String(nowYear + randInt(2, 5, rng)).slice(-2);
  const cvc = String(randInt(100, 999, rng));

  return {
    cardLabel: 'TEST SANDBOX MASTERCARD',
    network: 'Mastercard',
    cardNumber: formattedNumber,
    rawDigits: full16,
    expiry: `${expMonth}/${expYear}`,
    cvc,
    cardHolderName: String(cardHolderName || 'TEST USER').toUpperCase(),
    billingPostalCode: postalCode,
    billingAddress,
    billingCountry: country,
  };
}

export function generateUsaSmartCard({
  fullName = 'Daniel Morgan',
  dob = '1994-05-12',
  birthYear = 1994,
  genderKey = 'male',
  regionCode = 'US',
  streetAddress = '',
  city = '',
  state = '',
  postalCode = '',
  issueDate = '',
  expiryDate = '',
  rng = Math.random,
} = {}) {
  const usConfig = getRegionConfig('US');
  const usCities = usConfig.cities || [];
  const chosenUsLoc =
    regionCode === 'US' && city && state
      ? { city, state, postal: postalCode || '10001' }
      : usCities[randInt(0, Math.max(0, usCities.length - 1), rng)] || {
          city: 'New York',
          state: 'NY',
          postal: '10001',
        };

  const stateCode = String(chosenUsLoc.state || 'NY').toUpperCase();
  const stateName = US_STATE_NAMES[stateCode] || 'United States';
  const street =
    regionCode === 'US' && streetAddress
      ? streetAddress
      : `${randInt(100, 998, rng)} ${TEST_STREET_NAMES[randInt(0, TEST_STREET_NAMES.length - 1, rng)]}`;

  const usaAddress = `${street}, ${chosenUsLoc.city}, ${stateCode} ${chosenUsLoc.postal}, USA`;
  const smartCardNumber = `US-${stateCode}-${pad4(randInt(1000, 9999, rng))}-${pad4(randInt(1000, 9999, rng))}`;
  const docDiscriminator = `DD${birthYear}${stateCode}${randInt(100000, 999999, rng)}`;
  const sexChar = genderKey === 'female' ? 'F' : genderKey === 'male' ? 'M' : 'X';
  const feet = sexChar === 'F' ? 5 : randInt(5, 6, rng);
  const inches = feet === 6 ? randInt(0, 2, rng) : sexChar === 'F' ? randInt(2, 8, rng) : randInt(6, 11, rng);
  const eyeColor = EYE_COLORS[randInt(0, EYE_COLORS.length - 1, rng)];
  const hairShade = HAIR_SHADES[randInt(0, HAIR_SHADES.length - 1, rng)];
  const nowYear = new Date().getFullYear();
  const smartIssue = issueDate || `${Math.max(birthYear + 18, nowYear - randInt(0, 3, rng))}-04-15`;
  const smartExp = expiryDate || `${Number(smartIssue.slice(0, 4)) + 8}-${smartIssue.slice(5)}`;
  const chipSerial = `SC-${pad4(randInt(1000, 9999, rng))}${pad4(randInt(1000, 9999, rng))}`;

  return {
    cardLabel: 'FICTIONAL USA SMART CARD',
    issuingAuthority: `USA · ${stateName.toUpperCase()} SMART ID`,
    stateName,
    stateCode,
    smartCardNumber,
    docDiscriminator,
    holderName: fullName,
    dob,
    sex: sexChar,
    height: `${feet}'${pad2(inches)}"`,
    eyes: eyeColor,
    hair: hairShade,
    cardClass: 'CLASS C · TEST REAL ID',
    usaAddress,
    usaPostalCode: chosenUsLoc.postal,
    issueDate: smartIssue,
    expiryDate: smartExp,
    chipSerial,
    signatureText: fullName,
  };
}

export function generateBirthAndAge(ageRange = 'random', rng = Math.random) {
  let minAge = 18;
  let maxAge = 60;
  if (ageRange === '18-25') {
    minAge = 18;
    maxAge = 25;
  } else if (ageRange === '26-35') {
    minAge = 26;
    maxAge = 35;
  } else if (ageRange === '36-45') {
    minAge = 36;
    maxAge = 45;
  } else if (ageRange === '46-60') {
    minAge = 46;
    maxAge = 60;
  }

  const age = randInt(minAge, maxAge, rng);
  const now = new Date();
  const currentYear = now.getFullYear();
  const birthYear = currentYear - age;
  const month = randInt(1, 12, rng);
  const maxDay = month === 2 ? 28 : [4, 6, 9, 11].includes(month) ? 30 : 31;
  const day = randInt(1, maxDay, rng);

  return {
    age,
    birthYear,
    dob: `${birthYear}-${pad2(month)}-${pad2(day)}`,
  };
}

export function generateReservedTestPhone(regionObj, rng = Math.random) {
  const suffix4 = pad4(randInt(0, 9999, rng));
  const areaReserved = pad2(randInt(10, 99, rng));
  switch (regionObj.phoneFormat) {
    case 'reserved-nanp':
      return `+1 (555) 01${pad2(randInt(0, 99, rng))}-${suffix4}`;
    case 'reserved-uk':
      return `+44 1632 960${String(randInt(0, 999, rng)).padStart(3, '0')}`;
    case 'reserved-au':
      return `+61 491 570 ${String(randInt(0, 999, rng)).padStart(3, '0')}`;
    case 'reserved-bd':
      return `+880 1000-00${suffix4}`;
    case 'reserved-in':
      return `+91 0000-55${suffix4}`;
    case 'reserved-pk':
      return `+92 300-000${suffix4}`;
    case 'reserved-jp':
      return `+81 00-5550-${suffix4}`;
    case 'reserved-kr':
      return `+82 02-000-${suffix4}`;
    case 'reserved-br':
      return `+55 (11) 0000-${suffix4}`;
    default:
      return `${regionObj.phonePrefix} (000) 5${areaReserved}-${suffix4}`;
  }
}

export function generateParentNames(regionObj, lastName, firstName, rng = Math.random) {
  const fatherPool = [
    ...(regionObj.maleFirst?.traditional || []),
    ...(regionObj.maleFirst?.professional || []),
    ...(regionObj.maleFirst?.modern || []),
  ].filter((n) => n.toLowerCase() !== String(firstName || '').toLowerCase());

  const motherPool = [
    ...(regionObj.femaleFirst?.traditional || []),
    ...(regionObj.femaleFirst?.professional || []),
    ...(regionObj.femaleFirst?.modern || []),
  ].filter((n) => n.toLowerCase() !== String(firstName || '').toLowerCase());

  const fFirst = cleanNameEntry(
    fatherPool[randInt(0, Math.max(0, fatherPool.length - 1), rng)] || 'Arthur'
  );
  const mFirst = cleanNameEntry(
    motherPool[randInt(0, Math.max(0, motherPool.length - 1), rng)] || 'Eleanor'
  );

  const cleanLast = cleanNameEntry(lastName || 'Morgan');
  if (regionObj.nameOrder === 'eastern') {
    return {
      fatherName: `${cleanLast} ${fFirst}`,
      motherName: `${cleanLast} ${mFirst}`,
    };
  }
  return {
    fatherName: `${fFirst} ${cleanLast}`,
    motherName: `${mFirst} ${cleanLast}`,
  };
}

export function generateNidMetadata({
  regionObj,
  birthYear,
  firstName,
  lastName,
  fullName,
  rng = Math.random,
}) {
  const { fatherName, motherName } = generateParentNames(regionObj, lastName, firstName, rng);
  const bloodGroup = BLOOD_GROUPS[randInt(0, BLOOD_GROUPS.length - 1, rng)];
  const seq6 = String(randInt(100000, 999999, rng));
  const seq4 = pad4(randInt(1000, 9999, rng));
  const nidNumber = `TEST-${regionObj.code}-${birthYear}-${seq6}${seq4.slice(0, 2)}`;

  const now = new Date();
  const issueYear = Math.max(birthYear + 18, now.getFullYear() - randInt(0, 4, rng));
  const issueMonth = pad2(randInt(1, 12, rng));
  const issueDay = pad2(randInt(1, 28, rng));
  const issueDate = `${issueYear}-${issueMonth}-${issueDay}`;
  const expiryDate = `${issueYear + 10}-${issueMonth}-${issueDay}`;

  return {
    nidLabel: 'SAMPLE FICTIONAL NID CARD',
    nidNumber,
    fatherName,
    motherName,
    bloodGroup,
    issueDate,
    nidExpiryDate: expiryDate,
    signatureText: fullName || `${firstName} ${lastName}`,
  };
}

export function generateFictionalDetails({
  regionCode = 'US',
  ageRange = 'random',
  firstName = 'Daniel',
  lastName = 'Morgan',
  fullName = 'Daniel Morgan',
  genderKey = 'male',
  rng = Math.random,
} = {}) {
  const regionObj = getRegionConfig(regionCode);
  const { age, birthYear, dob } = generateBirthAndAge(ageRange, rng);
  const loc =
    regionObj.cities && regionObj.cities.length
      ? regionObj.cities[randInt(0, regionObj.cities.length - 1, rng)]
      : { city: 'Example City', state: 'EX', postal: '00000', tz: regionObj.timezone };

  const houseNum = randInt(100, 998, rng);
  const street = TEST_STREET_NAMES[randInt(0, TEST_STREET_NAMES.length - 1, rng)];
  const apt = rng() < 0.35 ? `, Suite ${randInt(1, 40, rng)}B` : '';
  const streetAddress = `${houseNum} ${street}${apt}`;
  const fullAddress = `${streetAddress}, ${loc.city}, ${loc.state} ${loc.postal}, ${regionObj.name}`;

  const phone = generateReservedTestPhone(regionObj, rng);
  const occupation = OCCUPATIONS[randInt(0, OCCUPATIONS.length - 1, rng)];
  const company = FICTIONAL_COMPANIES[randInt(0, FICTIONAL_COMPANIES.length - 1, rng)];
  const companySlug = toAsciiSlug(company).slice(0, 22) || 'northwindqa';
  const websitePlaceholder = `https://www.${companySlug}.example.com`;

  const nid = generateNidMetadata({
    regionObj,
    birthYear,
    firstName,
    lastName,
    fullName,
    rng,
  });

  const testMastercard = generateTestMastercard({
    cardHolderName: fullName,
    billingAddress: fullAddress,
    postalCode: loc.postal,
    country: regionObj.name,
    rng,
  });

  const usaSmartCard = generateUsaSmartCard({
    fullName,
    dob,
    birthYear,
    genderKey,
    regionCode: regionObj.code,
    streetAddress,
    city: loc.city,
    state: loc.state,
    postalCode: loc.postal,
    issueDate: nid.issueDate,
    expiryDate: nid.nidExpiryDate,
    rng,
  });

  return {
    dataLabel: 'FICTIONAL TEST DATA',
    age,
    birthYear,
    dob,
    phone,
    streetAddress,
    city: loc.city,
    state: loc.state,
    postalCode: loc.postal,
    country: regionObj.name,
    countryCode: regionObj.code,
    fullAddress,
    occupation,
    company,
    websitePlaceholder,
    nationality: regionObj.nationality,
    language: regionObj.language,
    timezone: loc.tz || regionObj.timezone,
    ...nid,
    testMastercard,
    usaSmartCard,
  };
}
