/**
 * Advance Toolkit — Photorealistic AI Portrait Manager (Gender-Matched Real Human Headshots)
 * Uses high-resolution realistic human studio portraits for Male/Female profiles with CSP-safe SVG fallback.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

export const MALE_PHOTO_COUNT = 63;
export const FEMALE_PHOTO_COUNT = 63;
export const MALE_AVATAR_COUNT = 32;
export const FEMALE_AVATAR_COUNT = 32;
export const TOTAL_CARTOON_AVATARS = MALE_PHOTO_COUNT + FEMALE_PHOTO_COUNT; // 126 studio AI portraits (strict gender match)

const SKIN_PALETTES = [
  { lit: '#FFEAD5', base: '#F5C49E', shadow: '#D39268', blush: '#E9967A' },
  { lit: '#FCE0C3', base: '#EBB68A', shadow: '#C28255', blush: '#DE856B' },
  { lit: '#F2CA9E', base: '#DC9F6F', shadow: '#B06E41', blush: '#CE7559' },
  { lit: '#DDA77B', base: '#C17F50', shadow: '#91552E', blush: '#B75D48' },
  { lit: '#BE8156', base: '#9D6039', shadow: '#713E20', blush: '#93483A' },
  { lit: '#9B6443', base: '#7A482B', shadow: '#542D17', blush: '#73372C' },
];

const SHIRT_PALETTES = [
  { lit: '#60A5FA', base: '#2563EB', dark: '#1E3A8A' },
  { lit: '#2DD4BF', base: '#0F766E', dark: '#134E4A' },
  { lit: '#818CF8', base: '#4F46E5', dark: '#312E81' },
  { lit: '#FBBF24', base: '#B45309', dark: '#78350F' },
  { lit: '#64748B', base: '#334155', dark: '#0F172A' },
  { lit: '#38BDF8', base: '#0369A1', dark: '#0C4A6E' },
  { lit: '#A78BFA', base: '#7C3AED', dark: '#4C1D95' },
  { lit: '#34D399', base: '#047857', dark: '#064E3B' },
];

const BG_PALETTES = [
  { top: '#EFF6FF', bottom: '#BFDBFE', glow: '#FFFFFF' },
  { top: '#ECFDF5', bottom: '#A7F3D0', glow: '#FFFFFF' },
  { top: '#F5F3FF', bottom: '#DDD6FE', glow: '#FFFFFF' },
  { top: '#FFFBEB', bottom: '#FDE68A', glow: '#FFFFFF' },
  { top: '#F0F9FF', bottom: '#BAE6FD', glow: '#FFFFFF' },
  { top: '#FDF2F8', bottom: '#FBCFE8', glow: '#FFFFFF' },
  { top: '#F8FAFC', bottom: '#CBD5E1', glow: '#FFFFFF' },
  { top: '#F0FDFA', bottom: '#99F6E4', glow: '#FFFFFF' },
];

const HAIR_PALETTES = [
  { lit: '#475569', base: '#1E293B', dark: '#090D16' },
  { lit: '#6D442B', base: '#3B2314', dark: '#1E1008' },
  { lit: '#8A5A36', base: '#5C3A21', dark: '#361F10' },
  { lit: '#374151', base: '#111827', dark: '#030712' },
  { lit: '#B45309', base: '#78350F', dark: '#451A03' },
  { lit: '#94A3B8', base: '#475569', dark: '#1E293B' },
];

const EYE_COLORS = ['#1E293B', '#3E2723', '#1E3A8A', '#0F766E'];

const MALE_CONFIGS = Array.from({ length: MALE_AVATAR_COUNT }, (_, i) => ({
  id: `male_${String(i + 1).padStart(2, '0')}`,
  gender: 'male',
  skinPal: SKIN_PALETTES[i % SKIN_PALETTES.length],
  hairPal: HAIR_PALETTES[(i * 3) % HAIR_PALETTES.length],
  shirtPal: SHIRT_PALETTES[(i * 5) % SHIRT_PALETTES.length],
  bgPal: BG_PALETTES[(i * 7) % BG_PALETTES.length],
  eyeColor: EYE_COLORS[i % EYE_COLORS.length],
  hairStyle: i % 6, // 0: parted, 1: quiff, 2: curly, 3: buzz, 4: side-sweep, 5: neat-waves
  facialHair: i % 4, // 0: clean, 1: stubble, 2: neat beard, 3: mustache
  glasses: i % 5 === 0 || i % 7 === 0,
  collar: i % 3, // 0: collared shirt, 1: crew tee, 2: blazer+tie
}));

const FEMALE_CONFIGS = Array.from({ length: FEMALE_AVATAR_COUNT }, (_, i) => ({
  id: `female_${String(i + 1).padStart(2, '0')}`,
  gender: 'female',
  skinPal: SKIN_PALETTES[(i + 1) % SKIN_PALETTES.length],
  hairPal: HAIR_PALETTES[(i * 5 + 1) % HAIR_PALETTES.length],
  shirtPal: SHIRT_PALETTES[(i * 3 + 2) % SHIRT_PALETTES.length],
  bgPal: BG_PALETTES[(i * 5 + 1) % BG_PALETTES.length],
  eyeColor: EYE_COLORS[(i + 1) % EYE_COLORS.length],
  hairStyle: i % 6, // 0: shoulder bob, 1: long wavy, 2: top bun, 3: side ponytail, 4: sleek parted, 5: modest hijab
  earrings: i % 2 === 0,
  glasses: i % 4 === 1,
  collar: i % 3, // 0: v-neck blouse, 1: scoop cardigan, 2: collared blazer
  lipShade: ['#C96B6B', '#B85D6F', '#D97B72', '#A8525E'][i % 4],
}));

export function getPortraitPhotoFilename(avatarId, genderHint = '') {
  const raw = String(avatarId || '').toLowerCase();
  const isFemale = raw.startsWith('female') || (!raw.startsWith('male') && String(genderHint).toLowerCase() === 'female');
  const numMatch = raw.match(/(\d+)/);
  const num = numMatch ? Math.max(1, parseInt(numMatch[1], 10)) : 1;
  const count = isFemale ? FEMALE_PHOTO_COUNT : MALE_PHOTO_COUNT;
  const slot = ((num - 1) % count) + 1;
  return `${isFemale ? 'female' : 'male'}_${slot}.jpg`;
}

export function getWebPortraitPhotoUrl(avatarId, genderHint = '') {
  return `/assets/portraits/${getPortraitPhotoFilename(avatarId, genderHint)}`;
}

export function getExtensionPortraitPhotoUrl(avatarId, genderHint = '') {
  const rel = `assets/portraits/${getPortraitPhotoFilename(avatarId, genderHint)}`;
  if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function') {
    return chrome.runtime.getURL(rel);
  }
  return `../${rel}`;
}

export function pickRandomAvatarSpec(genderKey = 'random', rng = Math.random) {
  let g = String(genderKey || 'random').toLowerCase();
  if (g !== 'male' && g !== 'female') {
    g = rng() < 0.5 ? 'male' : 'female';
  }
  const pool = g === 'male' ? MALE_CONFIGS : FEMALE_CONFIGS;
  const photoCount = g === 'male' ? MALE_PHOTO_COUNT : FEMALE_PHOTO_COUNT;
  const photoIdx = Math.floor(rng() * photoCount);
  // Spread across styling config indices too so SVG fallback aligns well
  const cfgIdx = (photoIdx * 7 + Math.floor(rng() * 5)) % pool.length;
  return {
    ...pool[cfgIdx],
    id: `${g}_${String(photoIdx + 1).padStart(2, '0')}`,
    indexNumber: photoIdx + 1,
    photoFilename: `${g}_${photoIdx + 1}.jpg`,
  };
}

export function getAvatarSpecById(avatarId) {
  const raw = String(avatarId || '').toLowerCase();
  const numMatch = raw.match(/(\d+)/);
  const idx = numMatch ? Math.max(0, parseInt(numMatch[1], 10) - 1) : 0;
  if (raw.startsWith('female')) {
    const cfg = FEMALE_CONFIGS[idx % FEMALE_CONFIGS.length];
    return { ...cfg, id: avatarId || cfg.id, indexNumber: (idx % FEMALE_PHOTO_COUNT) + 1 };
  }
  const cfg = MALE_CONFIGS[idx % MALE_CONFIGS.length];
  return { ...cfg, id: avatarId || cfg.id, indexNumber: (idx % MALE_PHOTO_COUNT) + 1 };
}

export function buildCartoonAvatarSvgMarkup(avatarIdOrSpec) {
  const spec =
    typeof avatarIdOrSpec === 'string'
      ? getAvatarSpecById(avatarIdOrSpec)
      : avatarIdOrSpec || MALE_CONFIGS[0];

  const isMale = spec.gender === 'male';
  const skin = spec.skinPal || SKIN_PALETTES[0];
  const hair = spec.hairPal || HAIR_PALETTES[0];
  const shirt = spec.shirtPal || SHIRT_PALETTES[0];
  const bg = spec.bgPal || BG_PALETTES[0];
  const eyeHex = spec.eyeColor || '#1E293B';

  // Unique prefix prevents SVG gradient ID collisions when rendering multiple avatars in one view
  const uid = `${spec.id}_${spec.indexNumber || 1}`;

  const defs = `<defs>
    <radialGradient id="${uid}_bg" cx="42%" cy="30%" r="78%">
      <stop offset="0%" stop-color="${bg.glow}"/>
      <stop offset="48%" stop-color="${bg.top}"/>
      <stop offset="100%" stop-color="${bg.bottom}"/>
    </radialGradient>
    <radialGradient id="${uid}_skin" cx="38%" cy="32%" r="68%">
      <stop offset="0%" stop-color="${skin.lit}"/>
      <stop offset="58%" stop-color="${skin.base}"/>
      <stop offset="100%" stop-color="${skin.shadow}"/>
    </radialGradient>
    <linearGradient id="${uid}_neck" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${skin.shadow}"/>
      <stop offset="55%" stop-color="${skin.base}"/>
      <stop offset="100%" stop-color="${skin.shadow}"/>
    </linearGradient>
    <linearGradient id="${uid}_shirt" x1="15%" y1="0%" x2="85%" y2="100%">
      <stop offset="0%" stop-color="${shirt.lit}"/>
      <stop offset="50%" stop-color="${shirt.base}"/>
      <stop offset="100%" stop-color="${shirt.dark}"/>
    </linearGradient>
    <linearGradient id="${uid}_suit" x1="15%" y1="0%" x2="85%" y2="100%">
      <stop offset="0%" stop-color="#334155"/>
      <stop offset="55%" stop-color="#1E293B"/>
      <stop offset="100%" stop-color="#090D16"/>
    </linearGradient>
    <linearGradient id="${uid}_hair" x1="25%" y1="0%" x2="75%" y2="100%">
      <stop offset="0%" stop-color="${hair.lit}"/>
      <stop offset="50%" stop-color="${hair.base}"/>
      <stop offset="100%" stop-color="${hair.dark}"/>
    </linearGradient>
    <radialGradient id="${uid}_iris" cx="35%" cy="35%" r="65%">
      <stop offset="0%" stop-color="${eyeHex}"/>
      <stop offset="100%" stop-color="#090D16"/>
    </radialGradient>
    <linearGradient id="${uid}_lens" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.42"/>
      <stop offset="100%" stop-color="#93C5FD" stop-opacity="0.08"/>
    </linearGradient>
    <filter id="${uid}_shadow" x="-15%" y="-15%" width="130%" height="135%">
      <feDropShadow dx="0" dy="3" stdDeviation="2.6" flood-color="#0F172A" flood-opacity="0.22"/>
    </filter>
    <filter id="${uid}_soft" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="2.2"/>
    </filter>
  </defs>`;

  const bgBackdrop = `<rect width="120" height="128" rx="10" fill="url(#${uid}_bg)"/>
    <ellipse cx="60" cy="64" rx="44" ry="48" fill="#FFFFFF" opacity="0.34" filter="url(#${uid}_soft)"/>`;

  // 3D Torso & Shoulders with collar bevel and fabric depth
  const torso =
    spec.collar === 2
      ? `<g filter="url(#${uid}_shadow)">
           <path d="M16 122 C18 90 35 81 60 81 C85 81 102 90 104 122 Z" fill="url(#${uid}_suit)"/>
           <path d="M35 84 C43 82 52 82 60 82 C44 84 28 92 22 118" fill="none" stroke="#64748B" stroke-width="1.4" opacity="0.45"/>
           <path d="M45 81 L60 110 L75 81 Z" fill="#F8FAFC"/>
           <path d="M45 81 L54 96 L48 108 L41 87 Z" fill="#1E293B"/>
           <path d="M75 81 L66 96 L72 108 L79 87 Z" fill="#1E293B"/>
           <path d="M56.5 89 L63.5 89 L62 114 L58 114 Z" fill="url(#${uid}_shirt)"/>
         </g>`
      : spec.collar === 0
      ? `<g filter="url(#${uid}_shadow)">
           <path d="M16 122 C18 90 35 81 60 81 C85 81 102 90 104 122 Z" fill="url(#${uid}_shirt)"/>
           <path d="M22 118 C24 94 38 84 60 83" fill="none" stroke="#FFFFFF" stroke-width="1.6" opacity="0.32"/>
           <path d="M44 81 L56 97 L60 87 L64 97 L76 81 Z" fill="#FFFFFF" opacity="0.95"/>
           <path d="M44 81 L56 97 L60 87" fill="none" stroke="rgba(15,23,42,0.18)" stroke-width="1"/>
         </g>`
      : `<g filter="url(#${uid}_shadow)">
           <path d="M16 122 C18 90 35 81 60 81 C85 81 102 90 104 122 Z" fill="url(#${uid}_shirt)"/>
           <path d="M43 82 Q60 97 77 82" fill="none" stroke="#FFFFFF" stroke-width="2.6" opacity="0.72"/>
           <path d="M24 116 C28 96 40 87 56 84" fill="none" stroke="#FFFFFF" stroke-width="1.4" opacity="0.28"/>
         </g>`;

  const neck = `<rect x="49" y="66" width="22" height="22" rx="9" fill="url(#${uid}_neck)"/>
    <path d="M48 73 Q60 82 72 73 Q60 77 48 73 Z" fill="rgba(15,23,42,0.2)"/>`;

  const ears = `<g>
      <ellipse cx="33.5" cy="54" rx="5.5" ry="7.2" fill="url(#${uid}_skin)"/>
      <path d="M32 51 Q34 54 32.5 57" fill="none" stroke="${skin.shadow}" stroke-width="1.3" stroke-linecap="round"/>
      <ellipse cx="86.5" cy="54" rx="5.5" ry="7.2" fill="url(#${uid}_skin)"/>
      <path d="M88 51 Q86 54 87.5 57" fill="none" stroke="${skin.shadow}" stroke-width="1.3" stroke-linecap="round"/>
    </g>`;

  const earrings =
    !isMale && spec.earrings
      ? `<circle cx="33.5" cy="61.5" r="2.5" fill="#F59E0B"/>
         <circle cx="32.9" cy="60.9" r="0.9" fill="#FEF3C7"/>
         <circle cx="86.5" cy="61.5" r="2.5" fill="#F59E0B"/>
         <circle cx="85.9" cy="60.9" r="0.9" fill="#FEF3C7"/>`
      : '';

  // 3D Sculpted Head with specular brow glow, soft blush, and jawline depth
  const head = `<g filter="url(#${uid}_shadow)">
      <path d="M34 45 C34 27 45 22 60 22 C75 22 86 27 86 45 C86 64 76 78 60 79 C44 78 34 64 34 45 Z" fill="url(#${uid}_skin)"/>
      <ellipse cx="52" cy="34" rx="12" ry="6" fill="#FFFFFF" opacity="0.22"/>
      <ellipse cx="43" cy="59" rx="5.5" ry="3.2" fill="${skin.blush}" opacity="0.24"/>
      <ellipse cx="77" cy="59" rx="5.5" ry="3.2" fill="${skin.blush}" opacity="0.24"/>
      <path d="M37 61 C41 72 50 77.5 60 77.5 C70 77.5 79 72 83 61" fill="none" stroke="#FFFFFF" stroke-width="1.1" opacity="0.22"/>
    </g>`;

  let hairBack = '';
  let hairFront = '';

  if (isMale) {
    if (spec.hairStyle === 0) {
      hairFront = `<g filter="url(#${uid}_shadow)">
        <path d="M33 45 C32 21 48 15 64 17 C79 18 88 28 87 45 C82 32 70 29 55 31 C45 32 39 36 33 45 Z" fill="url(#${uid}_hair)"/>
        <path d="M44 21 Q60 17 74 22" fill="none" stroke="#FFFFFF" stroke-width="1.8" opacity="0.22" stroke-linecap="round"/>
      </g>`;
    } else if (spec.hairStyle === 1) {
      hairFront = `<g filter="url(#${uid}_shadow)">
        <path d="M33 44 C32 24 46 11 62 12 C78 13 89 25 87 44 C82 33 74 25 60 26 C47 27 38 34 33 44 Z" fill="url(#${uid}_hair)"/>
        <path d="M46 18 Q62 14 75 21" fill="none" stroke="#FFFFFF" stroke-width="2" opacity="0.25" stroke-linecap="round"/>
      </g>`;
    } else if (spec.hairStyle === 2) {
      hairFront = `<g filter="url(#${uid}_shadow)">
        <path d="M32 45 C29 29 37 17 48 16 C53 10 67 10 72 16 C83 17 91 29 88 45 C83 34 75 28 60 29 C45 28 37 34 32 45 Z" fill="url(#${uid}_hair)"/>
        <circle cx="49" cy="20" r="3" fill="${hair.lit}" opacity="0.32"/>
        <circle cx="67" cy="19" r="3" fill="${hair.lit}" opacity="0.28"/>
      </g>`;
    } else if (spec.hairStyle === 3) {
      hairFront = `<path d="M34 43 C35 21 47 17 60 17 C73 17 85 21 86 43 C81 31 70 27 60 27 C50 27 39 31 34 43 Z" fill="url(#${uid}_hair)" opacity="0.92"/>`;
    } else if (spec.hairStyle === 4) {
      hairFront = `<g filter="url(#${uid}_shadow)">
        <path d="M33 44 C33 19 50 14 68 17 C83 20 87 29 86 44 C78 35 62 29 33 44 Z" fill="url(#${uid}_hair)"/>
        <path d="M45 21 Q63 18 76 24" fill="none" stroke="#FFFFFF" stroke-width="1.8" opacity="0.2" stroke-linecap="round"/>
      </g>`;
    } else {
      hairFront = `<g filter="url(#${uid}_shadow)">
        <path d="M32 44 C33 19 49 15 60 15 C72 15 87 19 88 44 C80 34 72 30 60 31 C48 30 40 34 32 44 Z" fill="url(#${uid}_hair)"/>
        <path d="M43 22 Q60 18 77 22" fill="none" stroke="#FFFFFF" stroke-width="1.7" opacity="0.22" stroke-linecap="round"/>
      </g>`;
    }
  } else {
    if (spec.hairStyle === 5) {
      hairBack = `<g filter="url(#${uid}_shadow)">
        <path d="M26 56 C26 21 42 13 60 13 C78 13 94 21 94 56 L98 108 C83 98 37 98 22 108 Z" fill="url(#${uid}_shirt)"/>
      </g>`;
      hairFront = `<path d="M31 48 C32 22 45 17 60 17 C75 17 88 22 89 48 C82 31 72 26 60 26 C48 26 38 31 31 48 Z" fill="url(#${uid}_shirt)"/>
        <path d="M40 25 Q60 18 80 25" fill="none" stroke="#FFFFFF" stroke-width="1.8" opacity="0.3" stroke-linecap="round"/>`;
    } else if (spec.hairStyle === 0) {
      hairBack = `<path d="M27 46 C27 17 43 13 60 13 C77 13 93 17 93 46 L95 86 C85 88 77 82 77 75 L43 75 C43 82 35 88 25 86 Z" fill="url(#${uid}_hair)" filter="url(#${uid}_shadow)"/>`;
      hairFront = `<path d="M32 43 C34 22 48 17 60 17 C72 17 86 22 88 43 C78 30 66 28 52 30 C42 32 36 36 32 43 Z" fill="url(#${uid}_hair)"/>
        <path d="M42 23 Q60 18 76 23" fill="none" stroke="#FFFFFF" stroke-width="1.8" opacity="0.22" stroke-linecap="round"/>`;
    } else if (spec.hairStyle === 1) {
      hairBack = `<path d="M25 44 C25 15 42 12 60 12 C78 12 95 15 95 44 L97 100 L23 100 Z" fill="url(#${uid}_hair)" filter="url(#${uid}_shadow)"/>`;
      hairFront = `<path d="M32 42 C35 21 49 17 60 17 C73 17 85 21 88 42 C74 30 61 28 32 42 Z" fill="url(#${uid}_hair)"/>
        <path d="M44 22 Q62 18 77 24" fill="none" stroke="#FFFFFF" stroke-width="1.8" opacity="0.22" stroke-linecap="round"/>`;
    } else if (spec.hairStyle === 2) {
      hairBack = `<circle cx="60" cy="13" r="13.5" fill="url(#${uid}_hair)" filter="url(#${uid}_shadow)"/>`;
      hairFront = `<path d="M33 43 C34 21 47 17 60 17 C73 17 86 21 87 43 C76 31 66 29 60 29 C54 29 44 31 33 43 Z" fill="url(#${uid}_hair)"/>
        <path d="M44 21 Q60 17 75 21" fill="none" stroke="#FFFFFF" stroke-width="1.7" opacity="0.22" stroke-linecap="round"/>`;
    } else if (spec.hairStyle === 3) {
      hairBack = `<path d="M78 34 C95 38 99 63 91 90 C84 88 78 73 78 58 Z" fill="url(#${uid}_hair)" filter="url(#${uid}_shadow)"/>`;
      hairFront = `<path d="M33 43 C34 20 48 16 60 16 C73 16 86 20 87 43 C74 28 55 27 33 43 Z" fill="url(#${uid}_hair)"/>
        <path d="M44 21 Q60 18 76 22" fill="none" stroke="#FFFFFF" stroke-width="1.7" opacity="0.22" stroke-linecap="round"/>`;
    } else {
      hairBack = `<path d="M27 45 C27 17 44 13 60 13 C76 13 93 17 93 45 L92 92 L28 92 Z" fill="url(#${uid}_hair)" filter="url(#${uid}_shadow)"/>`;
      hairFront = `<path d="M33 42 C36 21 50 17 60 17 C70 17 84 21 87 42 C76 32 67 28 60 31 C53 28 44 32 33 42 Z" fill="url(#${uid}_hair)"/>
        <path d="M44 22 Q60 18 76 22" fill="none" stroke="#FFFFFF" stroke-width="1.7" opacity="0.22" stroke-linecap="round"/>`;
    }
  }

  // 3D Eyes with shaded sclera, iris gradient, and dual specular catchlights
  const eyes = `<g>
      <ellipse cx="48" cy="50.8" rx="4.4" ry="3.4" fill="#FFFFFF"/>
      <ellipse cx="72" cy="50.8" rx="4.4" ry="3.4" fill="#FFFFFF"/>
      <path d="M43.6 49.4 Q48 46.8 52.4 49.4" fill="none" stroke="${skin.shadow}" stroke-width="1.3" opacity="0.7"/>
      <path d="M67.6 49.4 Q72 46.8 76.4 49.4" fill="none" stroke="${skin.shadow}" stroke-width="1.3" opacity="0.7"/>
      <circle cx="48" cy="50.8" r="2.7" fill="url(#${uid}_iris)"/>
      <circle cx="72" cy="50.8" r="2.7" fill="url(#${uid}_iris)"/>
      <circle cx="48" cy="50.8" r="1.2" fill="#090D16"/>
      <circle cx="72" cy="50.8" r="1.2" fill="#090D16"/>
      <circle cx="49" cy="49.7" r="0.95" fill="#FFFFFF"/>
      <circle cx="73" cy="49.7" r="0.95" fill="#FFFFFF"/>
      <circle cx="47.1" cy="51.8" r="0.45" fill="#FFFFFF" opacity="0.7"/>
      <circle cx="71.1" cy="51.8" r="0.45" fill="#FFFFFF" opacity="0.7"/>
    </g>`;

  const brows = `<path d="M42 44.2 Q48 41.2 54 44" fill="none" stroke="${hair.dark}" stroke-width="2.1" stroke-linecap="round"/>
    <path d="M66 44 Q72 41.2 78 44.2" fill="none" stroke="${hair.dark}" stroke-width="2.1" stroke-linecap="round"/>`;

  const nose = `<path d="M60 49 L58.8 58.8" fill="none" stroke="#FFFFFF" stroke-width="1.2" opacity="0.4" stroke-linecap="round"/>
    <path d="M57 59.5 Q60 62.6 63 59.5" fill="none" stroke="${skin.shadow}" stroke-width="1.6" stroke-linecap="round"/>`;

  const mouth = isMale
    ? `<path d="M53.5 67 Q60 71.8 66.5 67" fill="none" stroke="#7F3A2F" stroke-width="2.2" stroke-linecap="round"/>
       <path d="M56 69.2 Q60 70.6 64 69.2" fill="none" stroke="#FFFFFF" stroke-width="0.9" opacity="0.35" stroke-linecap="round"/>`
    : `<path d="M53.5 67 Q60 72.2 66.5 67 Q60 69.8 53.5 67 Z" fill="${spec.lipShade || '#C96B6B'}" stroke="${spec.lipShade || '#C96B6B'}" stroke-width="1.2" stroke-linejoin="round"/>
       <path d="M56.5 68.5 Q60 69.8 63.5 68.5" fill="none" stroke="#FFFFFF" stroke-width="0.9" opacity="0.5" stroke-linecap="round"/>`;

  let facialHair = '';
  if (isMale) {
    if (spec.facialHair === 1) {
      facialHair = `<path d="M36.5 58 C36.5 74 47 80 60 80 C73 80 83.5 74 83.5 58 C79 67.5 70 72.5 60 72.5 C50 72.5 41 67.5 36.5 58 Z" fill="${hair.base}" opacity="0.22"/>`;
    } else if (spec.facialHair === 2) {
      facialHair = `<path d="M35.5 56 C35.5 75 46 82.5 60 82.5 C74 82.5 84.5 75 84.5 56 C80 67 72 72 60 72 C48 72 40 67 35.5 56 Z" fill="url(#${uid}_hair)" opacity="0.9"/>
        <path d="M52 65 Q60 62 68 65" fill="none" stroke="${hair.base}" stroke-width="2.6" stroke-linecap="round"/>`;
    } else if (spec.facialHair === 3) {
      facialHair = `<path d="M50.5 64 Q60 59.5 69.5 64" fill="none" stroke="${hair.base}" stroke-width="2.9" stroke-linecap="round"/>`;
    }
  }

  const glasses = spec.glasses
    ? `<g filter="url(#${uid}_shadow)">
        <rect x="39.5" y="45.2" width="17" height="12" rx="4.2" fill="url(#${uid}_lens)" stroke="#1E293B" stroke-width="2"/>
        <rect x="63.5" y="45.2" width="17" height="12" rx="4.2" fill="url(#${uid}_lens)" stroke="#1E293B" stroke-width="2"/>
        <line x1="56.5" y1="50.8" x2="63.5" y2="50.8" stroke="#1E293B" stroke-width="2"/>
      </g>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 128" width="120" height="128" aria-label="3D ID Portrait ${spec.id}">
    ${defs}
    ${bgBackdrop}
    ${hairBack}
    ${torso}
    ${neck}
    ${ears}
    ${earrings}
    ${head}
    ${facialHair}
    ${brows}
    ${eyes}
    ${nose}
    ${mouth}
    ${hairFront}
    ${glasses}
  </svg>`;
}

export function buildCartoonAvatarSvgElement(avatarIdOrSpec) {
  const markup = buildCartoonAvatarSvgMarkup(avatarIdOrSpec);
  const parser = new DOMParser();
  const doc = parser.parseFromString(markup, 'image/svg+xml');
  return doc.documentElement;
}

export function buildCartoonAvatarDataUrl(avatarIdOrSpec) {
  const markup = buildCartoonAvatarSvgMarkup(avatarIdOrSpec);
  return `data:image/svg+xml;utf8,${encodeURIComponent(markup)}`;
}
