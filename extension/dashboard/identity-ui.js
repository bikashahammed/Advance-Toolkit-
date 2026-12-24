/**
 * Advance Toolkit — Fake name Generator UI (Chrome Extension Integrated Module)
 * Casual one-click generator displaying a fictional NID card with 64 cartoon ID portraits,
 * random sandbox Mastercard details, and matching usernames/email previews.
 * Only one button exists: "Generate Fictional Identity".
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import { REGION_CATALOG } from '../tools/identity-generator/name-database.js';
import { IdentityDeduplicator } from '../tools/identity-generator/username-deduplicator.js';
import { generateIdentities } from '../tools/identity-generator/identity-generator.js';
import {
  buildCartoonAvatarDataUrl,
  getExtensionPortraitPhotoUrl,
  TOTAL_CARTOON_AVATARS,
} from '../tools/identity-generator/cartoon-avatars.js';

function mk(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}

function createGenderIconSvg(genderKey, size = 13) {
  const g = String(genderKey || '').toLowerCase();
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', g === 'female' ? '#ec4899' : g === 'male' ? '#0ea5e9' : '#8b5cf6');
  svg.setAttribute('stroke-width', '2.2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.flexShrink = '0';

  const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  if (g === 'female') {
    circle.setAttribute('cx', '12');
    circle.setAttribute('cy', '9');
    circle.setAttribute('r', '5');
    const p1 = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p1.setAttribute('d', 'M12 14v7M9 18h6');
    svg.append(circle, p1);
  } else if (g === 'male') {
    circle.setAttribute('cx', '10');
    circle.setAttribute('cy', '14');
    circle.setAttribute('r', '5');
    const p1 = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p1.setAttribute('d', 'M19 5l-5.4 5.4M14 5h5v5');
    svg.append(circle, p1);
  } else {
    circle.setAttribute('cx', '12');
    circle.setAttribute('cy', '12');
    circle.setAttribute('r', '4.5');
    const p1 = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p1.setAttribute('d', 'M16 8l4-4M17 4h3v3M12 16.5v5M9.5 19.5h5');
    svg.append(circle, p1);
  }
  return svg;
}

function createPortraitImgEl(rec, altLabel) {
  const img = document.createElement('img');
  img.src = getExtensionPortraitPhotoUrl(rec.avatarId, rec.avatarGender);
  img.alt = altLabel;
  img.style.width = '100%';
  img.style.height = '100%';
  img.style.objectFit = 'cover';
  img.style.objectPosition = 'top center';
  img.style.display = 'block';
  img.addEventListener('error', () => {
    if (!img.dataset.fallback) {
      img.dataset.fallback = '1';
      img.src = buildCartoonAvatarDataUrl(rec.avatarId);
    }
  });
  return img;
}

export async function mountIdentityGeneratorExtensionUI({
  container,
  executeToolWithGuard,
  recordToolExecution,
  copyTextToClipboard,
  showToast,
}) {
  container.innerHTML = '';
  const toolId = 'advanced-identity-generator';
  const deduplicator = new IdentityDeduplicator();
  await deduplicator.hydrate();

  let selectedRegion = 'RANDOM';
  let selectedGender = 'random';
  let currentIdentity = null;
  let isGenerating = false;

  const shell = mk('div', 'fng-shell');

  // Top Control Bar — ONLY ONE BUTTON: Generate Fictional Identity
  const topBar = mk('div', 'fng-top-bar');
  const titleWrap = mk('div');
  titleWrap.append(
    mk('h2', 'fng-title', 'Fake name Generator'),
    mk(
      'p',
      'fng-sub',
      `Instant fictional NID profile (${TOTAL_CARTOON_AVATARS} gender-matched photorealistic AI portraits), USA Smart Card, sandbox Mastercard & matching username. Click any value to copy.`
    )
  );

  const controls = mk('div', 'fng-controls');

  const regionSelect = mk('select', 'select');
  regionSelect.setAttribute('aria-label', 'Country or Region');
  const randRegOpt = document.createElement('option');
  randRegOpt.value = 'RANDOM';
  randRegOpt.textContent = 'Random Country';
  regionSelect.appendChild(randRegOpt);
  for (const r of REGION_CATALOG) {
    const o = document.createElement('option');
    o.value = r.code;
    o.textContent = r.name;
    regionSelect.appendChild(o);
  }
  regionSelect.addEventListener('change', () => {
    selectedRegion = regionSelect.value;
  });

  const genderSelect = mk('select', 'select');
  genderSelect.setAttribute('aria-label', 'Gender');
  [
    { v: 'random', l: 'Random Gender' },
    { v: 'male', l: 'Male' },
    { v: 'female', l: 'Female' },
    { v: 'neutral', l: 'Non-Binary / Neutral' },
  ].forEach((g) => {
    const o = document.createElement('option');
    o.value = g.v;
    o.textContent = g.l;
    genderSelect.appendChild(o);
  });
  genderSelect.addEventListener('change', () => {
    selectedGender = genderSelect.value;
  });

  const generateBtn = mk('button', 'idg-btn-generate', 'Generate Fictional Identity');
  generateBtn.type = 'button';

  controls.append(regionSelect, genderSelect, generateBtn);
  topBar.append(titleWrap, controls);

  const stage = mk('div');

  const makeCopyField = (label, value, extraClass = '', mono = false) => {
    const box = mk('div', `fng-copy-item ${extraClass}`.trim());
    box.title = 'Click to copy';
    box.setAttribute('role', 'button');
    box.tabIndex = 0;

    const lblEl = mk('div', 'fng-field-lbl', label);
    const valEl = mk('div', `fng-field-val${mono ? ' idg-mono' : ''}`, value || '—');
    box.append(lblEl, valEl);

    const doCopy = async () => {
      if (!value) return;
      await copyTextToClipboard(String(value));
      showToast(`Copied ${label}: ${value}`);
    };
    box.addEventListener('click', doCopy);
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        doCopy();
      }
    });
    return box;
  };

  function renderIdentity(rec) {
    stage.innerHTML = '';
    if (!rec) return;

    const grid = mk('div', 'fng-grid idg-animate-in');

    // LEFT COLUMN (7 cols): Fictional NID Card with compact Cartoon Portrait
    const nidWrap = mk('div', 'fng-nid-wrap');
    const nidCard = mk('div', 'fng-nid-card');

    const nidHeader = mk('div', 'fng-nid-header');
    const cTitle = mk('div', 'fng-nid-country', `${rec.country} — National ID Card (Sample)`);
    const nidTag = mk('div', 'fng-nid-stamp', 'FICTIONAL TEST NID');
    nidHeader.append(cTitle, nidTag);

    const nidBody = mk('div', 'fng-nid-body');

    const photoCol = mk('div', 'fng-photo-col');
    const photoFrame = mk('div', 'fng-photo-frame');
    photoFrame.style.borderColor = rec.avatarGender === 'female' ? 'rgba(236, 72, 153, 0.5)' : 'rgba(14, 165, 233, 0.5)';
    photoFrame.appendChild(createPortraitImgEl(rec, `${rec.fullName} ID portrait`));
    const cap = mk('div', 'fng-photo-cap');
    cap.style.display = 'inline-flex';
    cap.style.alignItems = 'center';
    cap.style.gap = '4px';
    cap.append(
      createGenderIconSvg(rec.avatarGender, 11),
      document.createTextNode(`${rec.avatarGender === 'female' ? 'F' : 'M'}-ID #${String(rec.avatarNumber || 1).padStart(2, '0')}`)
    );
    photoCol.append(photoFrame, cap);

    const genderField = makeCopyField('Gender', rec.gender);
    const genderValEl = genderField.querySelector('.fng-field-val');
    if (genderValEl) {
      genderValEl.style.display = 'inline-flex';
      genderValEl.style.alignItems = 'center';
      genderValEl.style.gap = '5px';
      genderValEl.prepend(createGenderIconSvg(rec.genderKey, 13));
    }

    const fieldsGrid = mk('div', 'fng-nid-fields');
    fieldsGrid.append(
      makeCopyField(
        'Full Name',
        rec.nativeName ? `${rec.fullName} (${rec.nativeName})` : rec.fullName,
        'fng-nid-span2'
      ),
      makeCopyField('Father Name', rec.fatherName),
      makeCopyField('Mother Name', rec.motherName),
      makeCopyField('Date of Birth', `${rec.dob} (Age ${rec.age})`, '', true),
      makeCopyField('NID Number', rec.nidNumber, '', true),
      makeCopyField('Blood Group', rec.bloodGroup),
      genderField,
      makeCopyField('Address', rec.fullAddress, 'fng-nid-span2')
    );

    nidBody.append(photoCol, fieldsGrid);

    const nidFooter = mk('div', 'fng-nid-footer');
    const sigBox = mk('div');
    sigBox.append(
      mk('div', 'fng-field-lbl', 'Holder Signature'),
      mk('div', 'fng-signature', rec.signatureText || rec.fullName)
    );
    const datesBox = mk('div');
    datesBox.style.display = 'flex';
    datesBox.style.gap = '18px';
    datesBox.append(
      makeCopyField('Issue Date', rec.issueDate, '', true),
      makeCopyField('Valid Thru', rec.nidExpiryDate, '', true),
      makeCopyField('Nationality', rec.nationality)
    );
    nidFooter.append(sigBox, datesBox);

    nidCard.append(nidHeader, nidBody, nidFooter);
    nidWrap.appendChild(nidCard);

    // RIGHT COLUMN (5 cols): USA Smart Card (above Mastercard) + Test Mastercard + Matching Info
    const sideWrap = mk('div', 'fng-side-wrap');

    // 1. Fictional USA Smart Card (Directly ABOVE Mastercard)
    const sc = rec.usaSmartCard;
    if (sc) {
      const smartCard = mk('div', 'fng-smartcard');
      smartCard.appendChild(mk('div', 'fng-sc-ribbon'));

      const scHeader = mk('div', 'fng-sc-header');
      const scAuth = mk('div', 'fng-sc-auth');
      const flagSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      flagSvg.setAttribute('width', '20');
      flagSvg.setAttribute('height', '14');
      flagSvg.setAttribute('viewBox', '0 0 20 14');
      flagSvg.setAttribute('aria-hidden', 'true');
      const rBg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rBg.setAttribute('width', '20');
      rBg.setAttribute('height', '14');
      rBg.setAttribute('rx', '2');
      rBg.setAttribute('fill', '#B91C1C');
      const rW1 = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rW1.setAttribute('y', '2.5');
      rW1.setAttribute('width', '20');
      rW1.setAttribute('height', '2');
      rW1.setAttribute('fill', '#FFFFFF');
      const rW2 = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rW2.setAttribute('y', '6.5');
      rW2.setAttribute('width', '20');
      rW2.setAttribute('height', '2');
      rW2.setAttribute('fill', '#FFFFFF');
      const rW3 = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rW3.setAttribute('y', '10.5');
      rW3.setAttribute('width', '20');
      rW3.setAttribute('height', '2');
      rW3.setAttribute('fill', '#FFFFFF');
      const rCanton = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rCanton.setAttribute('width', '9');
      rCanton.setAttribute('height', '7.5');
      rCanton.setAttribute('rx', '1');
      rCanton.setAttribute('fill', '#1E3A8A');
      flagSvg.append(rBg, rW1, rW2, rW3, rCanton);

      scAuth.append(flagSvg, mk('span', '', sc.issuingAuthority || 'USA · SMART ID CARD'));
      const scTag = mk('div', 'fng-sc-tag', 'FICTIONAL USA SMART CARD');
      scHeader.append(scAuth, scTag);

      const scBody = mk('div', 'fng-sc-body');
      const scLeft = mk('div', 'fng-sc-left');
      const scPhoto = mk('div', 'fng-sc-photo');
      scPhoto.style.borderColor = rec.avatarGender === 'female' ? 'rgba(236, 72, 153, 0.5)' : 'rgba(14, 165, 233, 0.5)';
      scPhoto.appendChild(createPortraitImgEl(rec, `${rec.fullName} smart card portrait`));
      const scChip = mk('div', 'fng-sc-chip');
      scChip.title = `Chip ID: ${sc.chipSerial}`;
      scLeft.append(scPhoto, scChip);

      const scSexField = makeCopyField('State · Sex', `${sc.stateName} · ${sc.sex}`);
      const scSexVal = scSexField.querySelector('.fng-field-val');
      if (scSexVal) {
        scSexVal.style.display = 'inline-flex';
        scSexVal.style.alignItems = 'center';
        scSexVal.style.gap = '4px';
        scSexVal.appendChild(createGenderIconSvg(sc.sex === 'F' ? 'female' : sc.sex === 'M' ? 'male' : 'neutral', 12));
      }

      const scFields = mk('div', 'fng-sc-fields');
      scFields.append(
        makeCopyField('Smart ID Number', sc.smartCardNumber, 'fng-sc-span2', true),
        makeCopyField('Card Holder', sc.holderName || rec.fullName),
        scSexField,
        makeCopyField('DOB · HGT / EYES', `${sc.dob} · ${sc.height} ${sc.eyes}`, '', true),
        makeCopyField('Valid Thru', sc.expiryDate, '', true),
        makeCopyField('USA Address', sc.usaAddress, 'fng-sc-span2')
      );

      scBody.append(scLeft, scFields);

      const scFooter = mk('div', 'fng-sc-footer');
      const chipCopy = makeCopyField('Smart Chip Serial', sc.chipSerial, '', true);
      const ddCopy = makeCopyField('Document Code', sc.docDiscriminator, '', true);
      scFooter.append(chipCopy, ddCopy, mk('span', '', sc.cardClass || 'CLASS C · TEST REAL ID'));

      smartCard.append(scHeader, scBody, scFooter);
      sideWrap.appendChild(smartCard);
    }

    // 2. Mastercard Sandbox Visual
    const mc = rec.testMastercard || {};
    const mcCard = mk('div', 'fng-mastercard');
    const mcTop = mk('div', 'fng-mc-top');
    const mcLeft = mk('div');
    mcLeft.style.display = 'flex';
    mcLeft.style.alignItems = 'center';
    mcLeft.style.gap = '10px';
    mcLeft.append(mk('div', 'fng-mc-chip'), mk('span', 'fng-mc-lbl', 'TEST SANDBOX MASTERCARD'));

    // Minimal geometric Mastercard emblem
    const mcLogo = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    mcLogo.setAttribute('width', '44');
    mcLogo.setAttribute('height', '28');
    mcLogo.setAttribute('viewBox', '0 0 44 28');
    const c1 = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    c1.setAttribute('cx', '16');
    c1.setAttribute('cy', '14');
    c1.setAttribute('r', '10');
    c1.setAttribute('fill', '#EB001B');
    const c2 = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    c2.setAttribute('cx', '28');
    c2.setAttribute('cy', '14');
    c2.setAttribute('r', '10');
    c2.setAttribute('fill', '#F79E1B');
    c2.setAttribute('fill-opacity', '0.88');
    mcLogo.append(c1, c2);

    mcTop.append(mcLeft, mcLogo);

    const mcNum = mk('div', 'fng-mc-number', mc.cardNumber || '5425 2300 0000 0000');
    mcNum.title = 'Click to copy sandbox card number';
    mcNum.addEventListener('click', async () => {
      await copyTextToClipboard(mc.cardNumber);
      showToast(`Copied Test Mastercard: ${mc.cardNumber}`);
    });

    const mcBottom = mk('div', 'fng-mc-bottom');
    const mkMcCol = (lbl, val) => {
      const d = mk('div');
      d.append(mk('div', 'fng-mc-lbl', lbl));
      const v = mk('div', 'fng-mc-val', val);
      v.title = `Click to copy ${lbl}`;
      v.addEventListener('click', async () => {
        await copyTextToClipboard(val);
        showToast(`Copied ${lbl}: ${val}`);
      });
      d.appendChild(v);
      return d;
    };
    mcBottom.append(
      mkMcCol('CARD HOLDER', mc.cardHolderName || rec.fullName.toUpperCase()),
      mkMcCol('EXPIRES', mc.expiry || '08/29'),
      mkMcCol('TEST CVC', mc.cvc || '418')
    );

    const mcNote = mk(
      'div',
      'fng-mc-lbl',
      `Billing ZIP: ${rec.postalCode} · Fictional sandbox card for UI/checkout testing`
    );

    mcCard.append(mcTop, mcNum, mcBottom, mcNote);

    // Casual Similar Name / Email / Username / Contact Summary Card
    const casualCard = mk('div', 'fng-casual-card');
    const casualHdr = mk('div', '', 'Matching Account & Contact Details');
    casualHdr.style.fontSize = '13.5px';
    casualHdr.style.fontWeight = '800';
    casualHdr.style.color = 'var(--text-primary)';

    const altHandles = (rec.usernameCandidates || []).slice(0, 4).join(' · ');
    const casualGrid = mk('div', 'fng-casual-list');
    casualGrid.append(
      makeCopyField('Primary Username', rec.username, '', true),
      makeCopyField('Suggested Test Email', rec.suggestedEmail, '', true),
      makeCopyField('Similar Usernames', altHandles, 'fng-nid-span2', true),
      makeCopyField('Test Phone', rec.phone, '', true),
      makeCopyField('Occupation & Company', `${rec.occupation} · ${rec.company}`)
    );

    const hint = mk('div', 'fng-hint', 'Tip: Click any field above to copy it immediately.');
    casualCard.append(casualHdr, casualGrid, hint);

    sideWrap.append(mcCard, casualCard);
    grid.append(nidWrap, sideWrap);
    stage.appendChild(grid);
  }

  const runSingleGenerate = async (silent = false) => {
    if (isGenerating) return;
    isGenerating = true;
    generateBtn.disabled = true;
    generateBtn.textContent = 'Generating...';
    try {
      const res = await executeToolWithGuard(toolId, async () => {
        return await generateIdentities(
          {
            mode: 'single',
            quantity: 1,
            gender: selectedGender,
            region: selectedRegion,
            ageRange: 'random',
            nameStyle: 'random',
            providerDomain: 'gmail.com',
            avoidDuplicates: true,
          },
          deduplicator
        );
      });
      currentIdentity = res.records[0] || null;
      renderIdentity(currentIdentity);
      if (!silent && currentIdentity) {
        await recordToolExecution(
          toolId,
          `Generated fictional NID & Mastercard identity: ${currentIdentity.fullName} (${currentIdentity.country})`
        );
        showToast(`Generated ${currentIdentity.fullName}`);
      }
    } catch (err) {
      if (!silent) {
        showToast(err instanceof Error ? err.message : 'Generation failed.');
      }
    } finally {
      isGenerating = false;
      generateBtn.disabled = false;
      generateBtn.textContent = 'Generate Fictional Identity';
    }
  };

  generateBtn.addEventListener('click', () => runSingleGenerate(false));

  shell.append(topBar, stage);
  container.appendChild(shell);

  // Immediately show a casual fictional NID + Mastercard on open
  await runSingleGenerate(true);
}
