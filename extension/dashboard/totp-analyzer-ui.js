/**
 * Advance Toolkit — 2FA Secret Key Analyzer & TOTP Generator (Chrome Extension UI)
 * Dark-themed glassmorphism security interface built with CSP-safe DOM APIs.
 * STRICT PRIVACY: Volatile browser memory only. Zero storage, zero logging, zero network calls.
 * © 2026 Bikash Ahammed.
 */

import {
  buildOtpAuthUri,
  DEMO_TEST_OTP_URI,
  generateOtpCode,
  parse2faInput,
} from '../tools/totp-analyzer.js';
import { renderQrToCanvas } from '../tools/qr-encoder.js';
import { createToolSvgElement } from './tool-icons.js';

const AUTHOR_LINKEDIN_PROFILE = 'https://www.linkedin.com/in/bikash-ahammed-b351b7443';
const VAULT_STORAGE_KEY = 'tk_totp_local_vault_v1';
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const TEST_PRESETS = [
  { label: 'GitHub (Demo)', uri: 'otpauth://totp/GitHub:dev-demo@example.com?secret=JBSWY3DPEHPK3PXP&issuer=GitHub&algorithm=SHA1&digits=6&period=30' },
  { label: 'Google (Demo)', uri: 'otpauth://totp/Google:research@example.com?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=Google&algorithm=SHA1&digits=6&period=30' },
  { label: 'Cloudflare (Demo)', uri: 'otpauth://totp/Cloudflare:ops@example.com?secret=MFRGGZDFMZTWQ2LKNNWG23TPOBYXE43U&issuer=Cloudflare&algorithm=SHA256&digits=6&period=30' },
  { label: 'AWS (8-Digit Demo)', uri: 'otpauth://totp/AWS:admin-test@example.com?secret=KRUGS4ZANFZSAYJAON2XEZJO&issuer=AWS&algorithm=SHA1&digits=8&period=30' },
];

function generateRandomBase32(byteLength = 20) {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

function cleanMessy2faInput(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const uriMatch = s.match(/otpauth:\/\/[^\s"'<>]+/i);
  if (uriMatch) return uriMatch[0].trim();
  const stripped = s
    .replace(/^(?:secret|key|2fa|totp|code)\s*[:=]\s*/i, '')
    .replace(/[\s\-_]+/g, '')
    .toUpperCase();
  const b32Only = stripped.replace(/[^A-Z2-7=]/g, '');
  return b32Only.length >= 8 ? b32Only : s;
}

function loadLocalVault() {
  try {
    const raw = localStorage.getItem(VAULT_STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((x) => x && typeof x.secret === 'string' && x.id) : [];
  } catch {
    return [];
  }
}

function persistLocalVault(entries) {
  try {
    localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // ignore storage errors
  }
}

function mk(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}

export async function mountTotpAnalyzerExtensionUI({
  body,
  tool,
  executeToolWithGuard,
  recordToolExecution,
  showToast,
  copyTextToClipboard,
  downloadFile,
}) {
  let parsed = null;
  let isDemoMode = false;
  let revealSecret = false;
  let autoCopyOnAnalyze = false;
  let currentOtpCode = '';
  let prevOtpCode = '';
  let nextOtpCode = '';
  let currentSetupUri = '';
  let currentStepCounter = 0;
  let countdownTimer = null;
  let vaultTimer = null;
  let vault = loadLocalVault();

  let cfgType = 'TOTP';
  let cfgIssuer = '';
  let cfgAccount = '';
  let cfgAlgo = 'SHA1';
  let cfgDigits = 6;
  let cfgPeriod = 30;
  let cfgCounter = 0;

  const stopTimer = () => {
    if (countdownTimer) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
  };
  const stopVaultTimer = () => {
    if (vaultTimer) {
      clearInterval(vaultTimer);
      vaultTimer = null;
    }
  };

  // Stop background intervals cleanly if modal closes or element is detached
  const observer =
    typeof MutationObserver !== 'undefined'
      ? new MutationObserver(() => {
          if (!document.body.contains(shell)) {
            stopTimer();
            stopVaultTimer();
            observer.disconnect();
          }
        })
      : null;

  const shell = mk('div', 'totp-sec-shell');

  // 1. Tool Header
  const header = mk('div', 'totp-sec-header');
  const headLeft = mk('div', 'totp-head-left');
  const iconBox = mk('div', 'totp-head-icon');
  iconBox.appendChild(createToolSvgElement('totp-2fa-analyzer', 20));
  const headTitles = mk('div', '');
  headTitles.append(
    mk('h2', 'totp-title', '2FA Secret Key Analyzer'),
    mk(
      'p',
      'totp-subtitle',
      'Standards-compliant Base32 / otpauth:// inspector, QR generator & live RFC 6238 TOTP / RFC 4226 HOTP'
    )
  );
  headLeft.append(iconBox, headTitles);

  const privBadge = mk('div', 'totp-priv-pill', '100% Local Web Crypto');
  header.append(headLeft, privBadge);

  // Security Warning Banner
  const warnBox = mk('div', 'totp-warn-banner');
  const warnStrong = mk('strong', '', 'Security Notice: ');
  const warnText = document.createTextNode(
    'Anyone possessing a valid 2FA secret key can generate authentication codes for that account. All key parsing, QR rendering, and OTP calculations happen strictly inside your browser. Secrets are never sent to any server — only accounts you explicitly save are kept in your local browser vault.'
  );
  warnBox.append(warnStrong, warnText);

  // 2. Input Card
  const inputCard = mk('div', 'totp-glass-card');
  const inputTopRow = mk('div', 'totp-row-between');
  const inputLabel = mk('label', 'totp-field-lbl', 'Enter 2FA Secret Key or otpauth:// URI');
  inputLabel.htmlFor = 'extTotpSecretInput';
  const demoIndicator = mk('span', 'totp-demo-tag', 'Test Demo Secret Active');
  demoIndicator.style.display = 'none';
  inputTopRow.append(inputLabel, demoIndicator);

  const secretTa = mk('textarea', 'totp-textarea');
  secretTa.id = 'extTotpSecretInput';
  secretTa.rows = 3;
  secretTa.spellcheck = false;
  secretTa.placeholder =
    'Paste a Base32 secret (e.g. JBSWY3DPEHPK3PXP) or full otpauth://totp/... URI...';

  const btnBar = mk('div', 'totp-btn-bar');
  const btnBarLeft = mk('div', 'totp-btn-group');
  btnBarLeft.style.flexWrap = 'wrap';
  const analyzeBtn = mk('button', 'totp-btn-primary', 'Analyze Key');
  analyzeBtn.type = 'button';
  const randomBtn = mk('button', 'totp-btn-indigo', 'Generate Random Secret');
  randomBtn.type = 'button';
  const demoBtn = mk('button', 'totp-btn-ghost', 'Demo Key');
  demoBtn.type = 'button';
  const presetSel = mk('select', 'totp-input');
  presetSel.style.cssText = 'width:auto;min-width:140px;padding:7px 9px;font-size:11.5px;';
  const defOpt = mk('option', '', 'Load Test Preset...');
  defOpt.value = '';
  presetSel.appendChild(defOpt);
  TEST_PRESETS.forEach((p) => {
    const o = mk('option', '', p.label);
    o.value = p.uri;
    presetSel.appendChild(o);
  });
  btnBarLeft.append(analyzeBtn, randomBtn, demoBtn, presetSel);

  const btnBarRight = mk('div', 'totp-btn-group');
  btnBarRight.style.cssText = 'display:inline-flex;align-items:center;gap:10px;';
  const autoCopyLbl = mk('label', '');
  autoCopyLbl.style.cssText = 'display:inline-flex;align-items:center;gap:5px;font-size:11px;color:#cbd5e1;cursor:pointer;white-space:nowrap;';
  const autoCopyCb = mk('input', '');
  autoCopyCb.type = 'checkbox';
  autoCopyCb.style.accentColor = '#34d399';
  autoCopyLbl.append(autoCopyCb, document.createTextNode('Auto-Copy OTP'));
  const clearBtn = mk('button', 'totp-btn-danger', 'Clear All');
  clearBtn.type = 'button';
  btnBarRight.append(autoCopyLbl, clearBtn);
  btnBar.append(btnBarLeft, btnBarRight);

  const errBox = mk('div', 'totp-err-banner');
  errBox.style.display = 'none';
  const cfgWarnBox = mk('div', 'totp-cfgwarn-banner');
  cfgWarnBox.style.display = 'none';

  inputCard.append(inputTopRow, secretTa, btnBar, errBox, cfgWarnBox);

  // Empty State Placeholder
  const emptyCard = mk('div', 'totp-empty-card');
  emptyCard.append(
    mk('div', 'totp-empty-title', 'Local 2FA Secret Inspector'),
    mk(
      'p',
      'totp-empty-desc',
      'Paste any Base32 secret key or otpauth:// setup URI above and click Analyze Key, or click Load Test Demo Secret to preview live TOTP rotation and QR generation.'
    )
  );

  // Results Grid (2 Columns)
  const resultsGrid = mk('div', 'totp-results-grid');
  resultsGrid.style.display = 'none';

  const leftCol = mk('div', 'totp-col-stack');
  const rightCol = mk('div', 'totp-glass-card totp-qr-panel');

  // --- Left Col 1: Live OTP + Animated Circular Countdown ---
  const otpCard = mk('div', 'totp-otp-card');
  const otpTop = mk('div', 'totp-otp-top');
  const otpMetaWrap = mk('div', '');
  const otpCaption = mk('div', 'totp-otp-caption', 'Live 6-Digit TOTP Code');
  const otpDigitsEl = mk('div', 'totp-otp-digits', '--- ---');
  const otpSubEl = mk('div', 'totp-otp-sub', '');
  otpMetaWrap.append(otpCaption, otpDigitsEl, otpSubEl);

  const ringHost = mk('div', 'totp-ring-wrap');
  const svgNs = 'http://www.w3.org/2000/svg';
  const ringSvg = document.createElementNS(svgNs, 'svg');
  ringSvg.setAttribute('viewBox', '0 0 100 100');
  ringSvg.setAttribute('class', 'totp-ring-svg');
  const rVal = 42;
  const circ = 2 * Math.PI * rVal;

  const trackCircle = document.createElementNS(svgNs, 'circle');
  trackCircle.setAttribute('cx', '50');
  trackCircle.setAttribute('cy', '50');
  trackCircle.setAttribute('r', String(rVal));
  trackCircle.setAttribute('fill', 'none');
  trackCircle.setAttribute('stroke', 'rgba(148, 163, 184, 0.18)');
  trackCircle.setAttribute('stroke-width', '7');

  const progCircle = document.createElementNS(svgNs, 'circle');
  progCircle.setAttribute('cx', '50');
  progCircle.setAttribute('cy', '50');
  progCircle.setAttribute('r', String(rVal));
  progCircle.setAttribute('fill', 'none');
  progCircle.setAttribute('stroke', '#22D3EE');
  progCircle.setAttribute('stroke-width', '7');
  progCircle.setAttribute('stroke-linecap', 'round');
  progCircle.setAttribute('stroke-dasharray', String(circ));
  progCircle.setAttribute('stroke-dashoffset', '0');

  ringSvg.append(trackCircle, progCircle);
  const ringTextWrap = mk('div', 'totp-ring-center');
  const ringSecEl = mk('span', 'totp-ring-sec', '30s');
  const ringLblEl = mk('span', 'totp-ring-lbl', 'remaining');
  ringTextWrap.append(ringSecEl, ringLblEl);
  ringHost.append(ringSvg, ringTextWrap);

  const nextCounterBtn = mk('button', 'totp-btn-ghost', 'Next Counter (+1)');
  nextCounterBtn.type = 'button';
  nextCounterBtn.style.display = 'none';

  otpTop.append(otpMetaWrap, ringHost, nextCounterBtn);

  const progressTrack = mk('div', 'totp-prog-track');
  const progressFill = mk('div', 'totp-prog-fill');
  progressTrack.appendChild(progressFill);

  const otpActions = mk('div', 'totp-btn-group');
  otpActions.style.flexWrap = 'wrap';
  const copyOtpBtn = mk('button', 'totp-btn-emerald', 'Copy Current OTP');
  copyOtpBtn.type = 'button';
  const saveVaultBtn = mk('button', 'totp-btn-indigo', 'Save to Local Vault');
  saveVaultBtn.type = 'button';
  otpActions.append(copyOtpBtn, saveVaultBtn);

  // Prev / Current / Next Drift Window
  const windowGrid = mk('div', '');
  windowGrid.style.cssText = 'display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;padding-top:8px;border-top:1px solid rgba(51,65,85,0.65);';
  const makeWinBtn = (titleTxt, highlight) => {
    const b = mk('button', '');
    b.type = 'button';
    b.style.cssText = highlight
      ? 'border-radius:10px;background:rgba(34,211,238,0.12);border:1px solid rgba(34,211,238,0.45);padding:7px 8px;text-align:center;cursor:pointer;'
      : 'border-radius:10px;background:#050811;border:1px solid rgba(30,41,59,0.95);padding:7px 8px;text-align:center;cursor:pointer;';
    const t = mk('div', '', titleTxt);
    t.style.cssText = `font-size:10px;font-weight:700;color:${highlight ? '#67e8f9' : '#94a3b8'};`;
    const c = mk('div', '', '--- ---');
    c.style.cssText = `font-size:13.5px;font-family:monospace;font-weight:800;font-variant-numeric:tabular-nums;color:${highlight ? '#ffffff' : '#e2e8f0'};`;
    b.append(t, c);
    return { b, t, c };
  };
  const winPrev = makeWinBtn('Prev (-30s)', false);
  const winCurr = makeWinBtn('Current', true);
  const winNext = makeWinBtn('Next (+30s)', false);
  windowGrid.append(winPrev.b, winCurr.b, winNext.b);

  otpCard.append(otpTop, progressTrack, otpActions, windowGrid);

  // --- Left Col 2: Extracted Secret Key ---
  const secretCard = mk('div', 'totp-glass-card');
  const secretTop = mk('div', 'totp-row-between');
  secretTop.append(mk('span', 'totp-field-lbl', 'Extracted Base32 Secret Key'));
  const strengthEl = mk('span', 'totp-strength-txt', '');
  secretTop.appendChild(strengthEl);

  const secretRow = mk('div', 'totp-secret-row');
  const secretDisplay = mk('div', 'totp-mono-box', '');
  const revealBtn = mk('button', 'totp-btn-slate', 'Reveal');
  revealBtn.type = 'button';
  const copySecretBtn = mk('button', 'totp-btn-ghost', 'Copy Secret Key');
  copySecretBtn.type = 'button';
  secretRow.append(secretDisplay, revealBtn, copySecretBtn);
  secretCard.append(secretTop, secretRow);

  // --- Left Col 3: Account Name, Issuer & Config ---
  const cfgCard = mk('div', 'totp-glass-card');
  const cfgHead = mk('div', 'totp-row-between');
  cfgHead.append(mk('span', 'totp-field-lbl', 'Account Metadata & Authentication Configuration'));
  const sourceKindEl = mk('span', 'totp-muted-small', '');
  cfgHead.appendChild(sourceKindEl);

  const metaTwoCol = mk('div', 'totp-two-col');
  const issuerWrap = mk('div', 'totp-field-col');
  issuerWrap.append(mk('label', 'totp-mini-lbl', 'Issuer Name'));
  const issuerInput = mk('input', 'totp-input');
  issuerInput.type = 'text';
  issuerInput.placeholder = 'e.g. GitHub, Cloudflare';
  issuerWrap.appendChild(issuerInput);

  const accountWrap = mk('div', 'totp-field-col');
  accountWrap.append(mk('label', 'totp-mini-lbl', 'Account Name'));
  const accountInput = mk('input', 'totp-input');
  accountInput.type = 'text';
  accountInput.placeholder = 'e.g. user@company.com';
  accountWrap.appendChild(accountInput);
  metaTwoCol.append(issuerWrap, accountWrap);

  const cfgFourCol = mk('div', 'totp-four-col');

  const typeWrap = mk('div', 'totp-field-col');
  typeWrap.append(mk('label', 'totp-mini-lbl', 'Auth Type'));
  const typeSelect = mk('select', 'totp-input');
  [
    ['TOTP', 'TOTP (RFC 6238)'],
    ['HOTP', 'HOTP (RFC 4226)'],
  ].forEach(([val, lbl]) => {
    const opt = mk('option', '', lbl);
    opt.value = val;
    typeSelect.appendChild(opt);
  });
  typeWrap.appendChild(typeSelect);

  const algoWrap = mk('div', 'totp-field-col');
  algoWrap.append(mk('label', 'totp-mini-lbl', 'Algorithm'));
  const algoSelect = mk('select', 'totp-input');
  [
    ['SHA1', 'SHA1 (Default)'],
    ['SHA256', 'SHA256'],
    ['SHA512', 'SHA512'],
  ].forEach(([val, lbl]) => {
    const opt = mk('option', '', lbl);
    opt.value = val;
    algoSelect.appendChild(opt);
  });
  algoWrap.appendChild(algoSelect);

  const digitsWrap = mk('div', 'totp-field-col');
  digitsWrap.append(mk('label', 'totp-mini-lbl', 'OTP Digits'));
  const digitsSelect = mk('select', 'totp-input');
  [
    ['6', '6 Digits'],
    ['8', '8 Digits'],
  ].forEach(([val, lbl]) => {
    const opt = mk('option', '', lbl);
    opt.value = val;
    digitsSelect.appendChild(opt);
  });
  digitsWrap.appendChild(digitsSelect);

  const intervalWrap = mk('div', 'totp-field-col');
  const intervalLbl = mk('label', 'totp-mini-lbl', 'Interval (sec)');
  const intervalInput = mk('input', 'totp-input');
  intervalInput.type = 'number';
  intervalInput.min = '5';
  intervalInput.max = '300';
  intervalInput.value = '30';
  const intervalPills = mk('div', '');
  intervalPills.style.cssText = 'display:flex;gap:4px;margin-top:4px;';
  const pillButtons = [15, 30, 60].map((sec) => {
    const pb = mk('button', '', `${sec}s`);
    pb.type = 'button';
    pb.style.cssText = 'flex:1;padding:2px 0;border-radius:6px;font-size:10px;font-family:monospace;font-weight:700;background:#050811;border:1px solid #334155;color:#94a3b8;cursor:pointer;';
    pb.addEventListener('click', async () => {
      if (cfgType !== 'TOTP') return;
      cfgPeriod = sec;
      intervalInput.value = String(sec);
      updateIntervalPillStyles();
      renderUriAndQr();
      await refreshLiveOtp();
      startCountdownLoop();
    });
    intervalPills.appendChild(pb);
    return { sec, pb };
  });
  intervalWrap.append(intervalLbl, intervalInput, intervalPills);

  cfgFourCol.append(typeWrap, algoWrap, digitsWrap, intervalWrap);
  cfgCard.append(cfgHead, metaTwoCol, cfgFourCol);

  // --- Left Col 4: Generated Setup URI ---
  const uriCard = mk('div', 'totp-glass-card');
  const uriHead = mk('div', 'totp-row-between');
  uriHead.append(mk('span', 'totp-field-lbl', 'Generated Authenticator Setup URI (otpauth://)'));
  const copyUriBtn = mk('button', 'totp-btn-indigo', 'Copy Setup URI');
  copyUriBtn.type = 'button';
  uriHead.appendChild(copyUriBtn);
  const uriDisplay = mk('div', 'totp-uri-box', '');
  uriCard.append(uriHead, uriDisplay);

  leftCol.append(otpCard, secretCard, cfgCard, uriCard);

  // --- Right Col: QR Code Preview ---
  rightCol.append(
    mk('h3', 'totp-qr-title', 'Authenticator QR Code Preview'),
    mk(
      'p',
      'totp-qr-sub',
      'Scan directly with Google Authenticator, Authy, 1Password, or Microsoft Authenticator'
    )
  );
  const qrFrame = mk('div', 'totp-qr-frame');
  const qrCanvas = document.createElement('canvas');
  qrCanvas.className = 'totp-qr-canvas';
  qrCanvas.setAttribute('aria-label', '2FA Setup QR Code');
  qrFrame.appendChild(qrCanvas);

  const qrMetaSummary = mk('div', 'totp-qr-meta');
  const qrErrEl = mk('div', 'totp-err-banner');
  qrErrEl.style.display = 'none';

  const downloadQrBtn = mk('button', 'totp-btn-download', 'Download QR Code (PNG)');
  downloadQrBtn.type = 'button';

  rightCol.append(qrFrame, qrErrEl, qrMetaSummary, downloadQrBtn);

  resultsGrid.append(leftCol, rightCol);

  // Optional Browser-Local Multi-Account Vault
  const vaultCard = mk('div', 'totp-glass-card');
  const vaultHead = mk('div', 'totp-row-between');
  vaultHead.style.flexWrap = 'wrap';
  const vaultTitleWrap = mk('div', '');
  vaultTitleWrap.style.cssText = 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;';
  const vaultTitle = mk('span', 'totp-field-lbl', `Local Multi-Account Vault (${vault.length})`);
  const vaultBadge = mk('span', '', 'Saved only in this browser');
  vaultBadge.style.cssText = 'font-size:10px;color:#fcd34d;background:rgba(245,158,11,0.12);border:1px solid rgba(245,158,11,0.28);padding:2px 7px;border-radius:6px;font-weight:600;';
  vaultTitleWrap.append(vaultTitle, vaultBadge);

  const vaultBtns = mk('div', 'totp-btn-group');
  const expVaultBtn = mk('button', 'totp-btn-slate', 'Export JSON');
  expVaultBtn.type = 'button';
  expVaultBtn.style.cssText = 'padding:5px 10px;font-size:11px;';
  const impVaultLbl = mk('label', 'totp-btn-indigo');
  impVaultLbl.style.cssText = 'padding:5px 10px;font-size:11px;cursor:pointer;display:inline-flex;align-items:center;';
  impVaultLbl.appendChild(document.createTextNode('Import JSON'));
  const impVaultInput = mk('input', '');
  impVaultInput.type = 'file';
  impVaultInput.accept = '.json';
  impVaultInput.style.display = 'none';
  impVaultLbl.appendChild(impVaultInput);
  vaultBtns.append(expVaultBtn, impVaultLbl);
  vaultHead.append(vaultTitleWrap, vaultBtns);

  const vaultGrid = mk('div', '');
  vaultGrid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:9px;margin-top:8px;';
  vaultCard.append(vaultHead, vaultGrid);

  // Copyright Footer (Required clickable link)
  const copyFooter = mk('div', 'totp-footer');
  copyFooter.append(mk('span', '', '100% Client-Side Web Crypto Processing'));
  const authorLink = mk('a', 'totp-footer-link', '© 2026 Bikash Ahammed');
  authorLink.href = AUTHOR_LINKEDIN_PROFILE;
  authorLink.target = '_blank';
  authorLink.rel = 'noopener noreferrer';
  copyFooter.appendChild(authorLink);

  shell.append(header, inputCard, emptyCard, resultsGrid, vaultCard, copyFooter, warnBox);
  body.appendChild(shell);
  observer.observe(document.body, { childList: true, subtree: true });

  const formatOtpDisplay = (code) => {
    if (!code) return '--- ---';
    if (code.length === 8) return `${code.slice(0, 4)} ${code.slice(4)}`;
    if (code.length === 6) return `${code.slice(0, 3)} ${code.slice(3)}`;
    return code;
  };

  const renderSecretMask = () => {
    if (!parsed) {
      secretDisplay.textContent = '';
      return;
    }
    if (revealSecret) {
      secretDisplay.textContent = parsed.secret;
      revealBtn.textContent = 'Mask';
      return;
    }
    revealBtn.textContent = 'Reveal';
    if (parsed.secret.length <= 8) {
      secretDisplay.textContent = '•'.repeat(parsed.secret.length);
    } else {
      secretDisplay.textContent =
        parsed.secret.slice(0, 4) +
        '•'.repeat(Math.max(4, parsed.secret.length - 8)) +
        parsed.secret.slice(-4);
    }
  };

  const renderUriAndQr = () => {
    if (!parsed) return;
    currentSetupUri = buildOtpAuthUri({
      type: cfgType,
      issuer: cfgIssuer,
      accountName: cfgAccount,
      secret: parsed.secret,
      algorithm: cfgAlgo,
      digits: cfgDigits,
      period: cfgPeriod,
      counter: cfgCounter,
    });
    uriDisplay.textContent = currentSetupUri;

    qrMetaSummary.replaceChildren();
    [
      ['Issuer', cfgIssuer || '—'],
      ['Account', cfgAccount || '—'],
      ['Profile', `${cfgType} · ${cfgAlgo} · ${cfgDigits}d${cfgType === 'TOTP' ? ` · ${cfgPeriod}s` : ''}`],
    ].forEach(([k, v]) => {
      const row = mk('div', 'totp-qr-meta-row');
      row.append(mk('span', 'totp-muted-small', k), mk('span', 'totp-qr-meta-val', v));
      qrMetaSummary.appendChild(row);
    });

    try {
      qrErrEl.style.display = 'none';
      qrFrame.style.display = 'inline-block';
      renderQrToCanvas(qrCanvas, currentSetupUri, 240, 3);
    } catch (e) {
      qrFrame.style.display = 'none';
      qrErrEl.style.display = 'block';
      qrErrEl.textContent = e.message || 'Unable to generate QR code.';
    }
  };

  function updateIntervalPillStyles() {
    intervalPills.style.display = cfgType === 'TOTP' ? 'flex' : 'none';
    pillButtons.forEach(({ sec, pb }) => {
      const active = cfgPeriod === sec;
      pb.style.background = active ? 'rgba(34,211,238,0.22)' : '#050811';
      pb.style.borderColor = active ? '#22d3ee' : '#334155';
      pb.style.color = active ? '#a5f3fc' : '#94a3b8';
    });
  }

  const refreshLiveOtp = async () => {
    if (!parsed) return;
    try {
      const nowMs = Date.now();
      const safeP = Math.max(5, Math.min(300, Math.floor(cfgPeriod || 30)));
      const res = await generateOtpCode({
        secret: parsed.secret,
        type: cfgType,
        algorithm: cfgAlgo,
        digits: cfgDigits,
        period: safeP,
        counter: cfgCounter,
        timestampMs: nowMs,
      });
      currentOtpCode = res.code;
      currentStepCounter = res.timeStepCounter;
      otpDigitsEl.textContent = formatOtpDisplay(res.code);
      winCurr.c.textContent = formatOtpDisplay(res.code);

      if (cfgType === 'TOTP') {
        const [pRes, nRes] = await Promise.all([
          generateOtpCode({ secret: parsed.secret, type: cfgType, algorithm: cfgAlgo, digits: cfgDigits, period: safeP, timestampMs: nowMs - safeP * 1000 }),
          generateOtpCode({ secret: parsed.secret, type: cfgType, algorithm: cfgAlgo, digits: cfgDigits, period: safeP, timestampMs: nowMs + safeP * 1000 }),
        ]);
        prevOtpCode = pRes.code;
        nextOtpCode = nRes.code;
        winPrev.t.textContent = `Prev (-${safeP}s)`;
        winNext.t.textContent = `Next (+${safeP}s)`;
        winPrev.c.textContent = formatOtpDisplay(prevOtpCode);
        winNext.c.textContent = formatOtpDisplay(nextOtpCode);

        otpCaption.textContent = `Live ${cfgDigits}-Digit TOTP Code (${cfgAlgo} · ${safeP}s)`;
        otpSubEl.textContent = `Interval step: ${res.timeStepCounter} · Auto-refreshes at expiry`;
        ringHost.style.display = 'flex';
        progressTrack.style.display = 'block';
        nextCounterBtn.style.display = 'none';
      } else {
        const nHotp = await generateOtpCode({ secret: parsed.secret, type: cfgType, algorithm: cfgAlgo, digits: cfgDigits, counter: cfgCounter + 1 });
        prevOtpCode = '';
        nextOtpCode = nHotp.code;
        winPrev.t.textContent = 'Prev';
        winPrev.c.textContent = '--- ---';
        winNext.t.textContent = 'Next (+1)';
        winNext.c.textContent = formatOtpDisplay(nextOtpCode);

        otpCaption.textContent = `Counter-Based ${cfgDigits}-Digit HOTP Code (${cfgAlgo} · #${cfgCounter})`;
        otpSubEl.textContent = `RFC 4226 Counter: ${cfgCounter}`;
        ringHost.style.display = 'none';
        progressTrack.style.display = 'none';
        nextCounterBtn.style.display = 'inline-flex';
      }

      const ratio = cfgType === 'TOTP' ? Math.max(0, Math.min(1, res.remainingSeconds / safeP)) : 1;
      const expiring = cfgType === 'TOTP' && res.remainingSeconds <= 5;
      progCircle.setAttribute('stroke-dashoffset', String(circ * (1 - ratio)));
      progCircle.setAttribute('stroke', expiring ? '#F59E0B' : '#22D3EE');
      ringSecEl.textContent = `${res.remainingSeconds}s`;
      ringSecEl.style.color = expiring ? '#FCD34D' : '#67E8F9';
      otpDigitsEl.style.color = expiring ? '#FCD34D' : '#FFFFFF';
      progressFill.style.width = `${Math.round(ratio * 100)}%`;
      progressFill.style.background = expiring
        ? 'linear-gradient(90deg, #F59E0B, #EF4444)'
        : 'linear-gradient(90deg, #22D3EE, #34D399)';
    } catch (e) {
      errBox.style.display = 'block';
      errBox.textContent = e.message || 'OTP generation failed.';
    }
  };

  const startCountdownLoop = () => {
    stopTimer();
    if (!parsed || cfgType !== 'TOTP' || (typeof document !== 'undefined' && document.hidden)) return;
    countdownTimer = setInterval(() => {
      if (!parsed || cfgType !== 'TOTP' || (typeof document !== 'undefined' && (document.hidden || !document.body.contains(shell)))) {
        if (typeof document !== 'undefined' && !document.body.contains(shell)) stopTimer();
        return;
      }
      const nowSec = Math.floor(Date.now() / 1000);
      const rem = cfgPeriod - (nowSec % cfgPeriod);
      const step = Math.floor(nowSec / cfgPeriod);
      const ratio = Math.max(0, Math.min(1, rem / cfgPeriod));
      const expiring = rem <= 5;
      progCircle.setAttribute('stroke-dashoffset', String(circ * (1 - ratio)));
      progCircle.setAttribute('stroke', expiring ? '#F59E0B' : '#22D3EE');
      ringSecEl.textContent = `${rem}s`;
      ringSecEl.style.color = expiring ? '#FCD34D' : '#67E8F9';
      otpDigitsEl.style.color = expiring ? '#FCD34D' : '#FFFFFF';
      progressFill.style.width = `${Math.round(ratio * 100)}%`;
      progressFill.style.background = expiring
        ? 'linear-gradient(90deg, #F59E0B, #EF4444)'
        : 'linear-gradient(90deg, #22D3EE, #34D399)';
      if (step !== currentStepCounter) {
        refreshLiveOtp();
      }
    }, 500);
  };

  const syncIntervalField = () => {
    if (cfgType === 'TOTP') {
      intervalLbl.textContent = 'Interval (sec)';
      intervalInput.min = '5';
      intervalInput.max = '300';
      intervalInput.value = String(cfgPeriod);
    } else {
      intervalLbl.textContent = 'HOTP Counter';
      intervalInput.min = '0';
      intervalInput.removeAttribute('max');
      intervalInput.value = String(cfgCounter);
    }
    updateIntervalPillStyles();
  };

  async function renderVaultList() {
    vaultTitle.textContent = `Local Multi-Account Vault (${vault.length})`;
    expVaultBtn.disabled = vault.length === 0;
    vaultGrid.textContent = '';
    if (!vault.length) {
      const p = mk('p', '', 'No accounts saved yet. Analyze any key and click Save to Local Vault to track multiple rotating 2FA codes locally and export a JSON backup when switching devices.');
      p.style.cssText = 'grid-column:1/-1;font-size:11px;color:#94a3b8;margin:0;';
      vaultGrid.appendChild(p);
      return;
    }

    for (const entry of vault) {
      let code = '------';
      try {
        const res = await generateOtpCode({
          secret: entry.secret,
          type: entry.type,
          algorithm: entry.algorithm,
          digits: entry.digits,
          period: entry.period,
          counter: entry.counter,
        });
        code = res.code;
      } catch {
        code = '------';
      }
      const card = mk('div', '');
      card.style.cssText = 'border-radius:10px;background:#050811;border:1px solid #1e293b;padding:10px;display:flex;flex-direction:column;gap:8px;';
      const top = mk('div', '');
      top.style.cssText = 'display:flex;justify-content:space-between;align-items:flex-start;gap:6px;';
      const info = mk('div', '');
      info.style.minWidth = '0';
      const iss = mk('div', '', entry.issuer);
      iss.style.cssText = 'font-size:12px;font-weight:700;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
      const acc = mk('div', '', entry.accountName);
      acc.style.cssText = 'font-size:10.5px;color:#94a3b8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
      info.append(iss, acc);
      const del = mk('button', '', '✕');
      del.type = 'button';
      del.title = 'Remove from local vault';
      del.style.cssText = 'border:none;background:transparent;color:#94a3b8;cursor:pointer;font-size:12px;padding:0 4px;';
      del.addEventListener('click', () => {
        vault = vault.filter((x) => x.id !== entry.id);
        persistLocalVault(vault);
        renderVaultList();
        showToast('Removed account from local vault.');
      });
      top.append(info, del);

      const bot = mk('div', '');
      bot.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:6px;';
      const codeBtn = mk('button', '', formatOtpDisplay(code));
      codeBtn.type = 'button';
      codeBtn.title = 'Click to copy OTP';
      codeBtn.style.cssText = 'border:none;background:transparent;padding:0;font-size:16px;font-family:monospace;font-weight:800;color:#67e8f9;cursor:pointer;font-variant-numeric:tabular-nums;';
      codeBtn.addEventListener('click', () => copyTextToClipboard(code, `${entry.issuer} OTP copied`));
      const inspBtn = mk('button', 'totp-btn-slate', 'Inspect');
      inspBtn.type = 'button';
      inspBtn.style.cssText = 'padding:3px 8px;font-size:10px;';
      inspBtn.addEventListener('click', () => {
        const uri = buildOtpAuthUri(entry);
        secretTa.value = uri;
        runAnalyze(uri, false);
      });
      bot.append(codeBtn, inspBtn);
      card.append(top, bot);
      vaultGrid.appendChild(card);
    }
  }

  const ensureVaultTicker = () => {
    stopVaultTimer();
    if (!vault.length || (typeof document !== 'undefined' && document.hidden)) return;
    vaultTimer = setInterval(() => {
      if (typeof document !== 'undefined' && !document.body.contains(shell)) {
        stopVaultTimer();
        return;
      }
      if (vault.length && !(typeof document !== 'undefined' && document.hidden)) {
        renderVaultList();
      }
    }, 5000);
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (!document.body.contains(shell)) {
        stopTimer();
        stopVaultTimer();
        return;
      }
      if (document.hidden) {
        stopTimer();
        stopVaultTimer();
      } else {
        if (parsed && cfgType === 'TOTP') {
          refreshLiveOtp();
          startCountdownLoop();
        }
        if (vault.length) {
          renderVaultList();
          ensureVaultTicker();
        }
      }
    });
  }

  renderVaultList();
  ensureVaultTicker();

  const runAnalyze = async (rawValue, demoFlag = false) => {
    await executeToolWithGuard(tool.id, async () => {
      errBox.style.display = 'none';
      cfgWarnBox.style.display = 'none';
      try {
        const cleaned = cleanMessy2faInput(rawValue);
        const cfg = parse2faInput(cleaned);
        parsed = cfg;
        isDemoMode = demoFlag;
        demoIndicator.style.display = isDemoMode ? 'inline-flex' : 'none';
        revealSecret = false;

        cfgType = cfg.type;
        cfgIssuer = cfg.issuer;
        cfgAccount = cfg.accountName;
        cfgAlgo = cfg.algorithm;
        cfgDigits = cfg.digits;
        cfgPeriod = cfg.period;
        cfgCounter = cfg.counter;

        issuerInput.value = cfgIssuer;
        accountInput.value = cfgAccount;
        typeSelect.value = cfgType;
        algoSelect.value = cfgAlgo;
        digitsSelect.value = String(cfgDigits);
        syncIntervalField();

        strengthEl.textContent = `${cfg.secretBytesLength} bytes (${cfg.secretBytesLength * 8} bits) · ${cfg.keyStrengthLabel}`;
        sourceKindEl.textContent = `Source: ${cfg.inputKind === 'uri' ? 'otpauth:// URI' : 'Raw Base32 Secret'}`;

        if (cfg.warnings.length) {
          cfgWarnBox.style.display = 'block';
          cfgWarnBox.textContent = cfg.warnings.join(' ');
        }

        emptyCard.style.display = 'none';
        resultsGrid.style.display = 'grid';

        renderSecretMask();
        renderUriAndQr();
        await refreshLiveOtp();
        startCountdownLoop();

        if (autoCopyOnAnalyze && currentOtpCode) {
          await copyTextToClipboard(currentOtpCode);
        }

        await recordToolExecution(
          tool.id,
          `Analyzed ${cfg.type} configuration (${cfg.algorithm}, ${cfg.digits}-digit) locally`
        );
        showToast(autoCopyOnAnalyze ? 'Secret analyzed & OTP auto-copied!' : 'Secret analyzed locally in browser memory.');
      } catch (err) {
        stopTimer();
        parsed = null;
        currentOtpCode = '';
        prevOtpCode = '';
        nextOtpCode = '';
        currentSetupUri = '';
        resultsGrid.style.display = 'none';
        emptyCard.style.display = 'block';
        errBox.style.display = 'block';
        errBox.textContent = err.message || 'Unable to parse 2FA secret key.';
      }
    });
  };

  analyzeBtn.addEventListener('click', () => runAnalyze(secretTa.value, false));
  randomBtn.addEventListener('click', () => {
    const rand = generateRandomBase32(20);
    const uri = `otpauth://totp/Workspace:account@example.com?secret=${rand}&issuer=Workspace&algorithm=SHA1&digits=6&period=30`;
    secretTa.value = uri;
    runAnalyze(uri, false);
  });
  demoBtn.addEventListener('click', () => {
    secretTa.value = DEMO_TEST_OTP_URI;
    runAnalyze(DEMO_TEST_OTP_URI, true);
  });
  presetSel.addEventListener('change', () => {
    const uri = presetSel.value;
    if (!uri) return;
    secretTa.value = uri;
    presetSel.value = '';
    runAnalyze(uri, true);
  });
  autoCopyCb.addEventListener('change', () => {
    autoCopyOnAnalyze = autoCopyCb.checked;
  });

  winPrev.b.addEventListener('click', () => {
    if (prevOtpCode) copyTextToClipboard(prevOtpCode, 'Previous OTP copied');
  });
  winCurr.b.addEventListener('click', () => {
    if (currentOtpCode) copyTextToClipboard(currentOtpCode, 'Current OTP copied');
  });
  winNext.b.addEventListener('click', () => {
    if (nextOtpCode) copyTextToClipboard(nextOtpCode, 'Next OTP copied');
  });

  saveVaultBtn.addEventListener('click', () => {
    if (!parsed) return;
    const entry = {
      id: `v_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      issuer: (cfgIssuer || '').trim() || '2FA Account',
      accountName: (cfgAccount || '').trim() || 'default',
      secret: parsed.secret,
      type: cfgType,
      algorithm: cfgAlgo,
      digits: cfgDigits,
      period: Math.max(5, Math.min(300, Number(cfgPeriod) || 30)),
      counter: Math.max(0, Number(cfgCounter) || 0),
      savedAt: new Date().toISOString(),
    };
    vault = [entry, ...vault.filter((x) => x.secret !== parsed.secret || x.issuer !== entry.issuer)].slice(0, 50);
    persistLocalVault(vault);
    renderVaultList();
    ensureVaultTicker();
    showToast(`Saved "${entry.issuer}" to local vault.`);
  });

  expVaultBtn.addEventListener('click', () => {
    if (!vault.length) return;
    const content = JSON.stringify({ version: 1, entries: vault }, null, 2);
    if (typeof downloadFile === 'function') {
      downloadFile(`2fa-local-vault-${Date.now()}.json`, content, 'application/json');
    } else {
      const blob = new Blob([content], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `2fa-local-vault-${Date.now()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    showToast(`Exported ${vault.length} vault account(s).`);
  });

  impVaultInput.addEventListener('change', async () => {
    const file = impVaultInput.files?.[0];
    if (!file) return;
    try {
      const json = JSON.parse(await file.text());
      const arr = Array.isArray(json?.entries) ? json.entries : Array.isArray(json) ? json : [];
      const valid = arr
        .filter((x) => x && typeof x.secret === 'string' && x.secret.length >= 8)
        .map((x) => ({
          id: x.id || `v_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          issuer: String(x.issuer || 'Imported'),
          accountName: String(x.accountName || 'account'),
          secret: String(x.secret).toUpperCase(),
          type: x.type === 'HOTP' ? 'HOTP' : 'TOTP',
          algorithm: x.algorithm === 'SHA256' || x.algorithm === 'SHA512' ? x.algorithm : 'SHA1',
          digits: Number(x.digits) === 8 ? 8 : 6,
          period: Math.max(5, Math.min(300, Number(x.period) || 30)),
          counter: Math.max(0, Number(x.counter) || 0),
          savedAt: x.savedAt || new Date().toISOString(),
        }));
      if (!valid.length) return showToast('No valid vault entries found.');
      vault = [...valid, ...vault.filter((v) => !valid.some((nv) => nv.secret === v.secret))].slice(0, 50);
      persistLocalVault(vault);
      renderVaultList();
      ensureVaultTicker();
      showToast(`Imported ${valid.length} account(s) into local vault.`);
    } catch {
      showToast('Invalid vault JSON backup file.');
    } finally {
      impVaultInput.value = '';
    }
  });

  clearBtn.addEventListener('click', () => {
    stopTimer();
    secretTa.value = '';
    parsed = null;
    isDemoMode = false;
    revealSecret = false;
    currentOtpCode = '';
    prevOtpCode = '';
    nextOtpCode = '';
    currentSetupUri = '';
    demoIndicator.style.display = 'none';
    errBox.style.display = 'none';
    cfgWarnBox.style.display = 'none';
    resultsGrid.style.display = 'none';
    emptyCard.style.display = 'block';
    const ctx = qrCanvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, qrCanvas.width, qrCanvas.height);
    showToast('Cleared all sensitive keys, QR code, and OTP output from memory.');
  });

  revealBtn.addEventListener('click', () => {
    revealSecret = !revealSecret;
    renderSecretMask();
  });

  copySecretBtn.addEventListener('click', async () => {
    if (!parsed) return;
    await copyTextToClipboard(parsed.secret);
    showToast('Secret Key copied to clipboard.');
  });

  copyOtpBtn.addEventListener('click', async () => {
    if (!currentOtpCode) return;
    await copyTextToClipboard(currentOtpCode);
    showToast('OTP Code copied to clipboard.');
  });

  copyUriBtn.addEventListener('click', async () => {
    if (!currentSetupUri) return;
    await copyTextToClipboard(currentSetupUri);
    showToast('Setup URI copied to clipboard.');
  });

  downloadQrBtn.addEventListener('click', () => {
    if (!currentSetupUri) return;
    const url = qrCanvas.toDataURL('image/png');
    const safeName = (cfgIssuer || '2fa-setup').toLowerCase().replace(/[^a-z0-9_-]+/g, '-');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}-totp-qr.png`;
    a.click();
    showToast('QR code PNG downloaded.');
  });

  issuerInput.addEventListener('input', () => {
    cfgIssuer = issuerInput.value;
    renderUriAndQr();
  });

  accountInput.addEventListener('input', () => {
    cfgAccount = accountInput.value;
    renderUriAndQr();
  });

  typeSelect.addEventListener('change', async () => {
    cfgType = typeSelect.value === 'HOTP' ? 'HOTP' : 'TOTP';
    syncIntervalField();
    renderUriAndQr();
    await refreshLiveOtp();
    startCountdownLoop();
  });

  algoSelect.addEventListener('change', async () => {
    cfgAlgo = algoSelect.value;
    renderUriAndQr();
    await refreshLiveOtp();
  });

  digitsSelect.addEventListener('change', async () => {
    cfgDigits = Number(digitsSelect.value) === 8 ? 8 : 6;
    renderUriAndQr();
    await refreshLiveOtp();
  });

  intervalInput.addEventListener('input', async () => {
    const val = Number(intervalInput.value);
    if (cfgType === 'TOTP') {
      if (Number.isFinite(val) && val >= 5 && val <= 300) {
        cfgPeriod = Math.floor(val);
        renderUriAndQr();
        await refreshLiveOtp();
        startCountdownLoop();
      }
    } else if (Number.isFinite(val) && val >= 0) {
      cfgCounter = Math.floor(val);
      renderUriAndQr();
      await refreshLiveOtp();
    }
  });

  intervalInput.addEventListener('change', async () => {
    const val = Number(intervalInput.value);
    if (cfgType === 'TOTP') {
      cfgPeriod = Number.isFinite(val) && intervalInput.value.trim() !== ''
        ? Math.max(5, Math.min(300, Math.floor(val)))
        : 30;
      intervalInput.value = String(cfgPeriod);
    } else {
      cfgCounter = Number.isFinite(val) && intervalInput.value.trim() !== ''
        ? Math.max(0, Math.floor(val))
        : 0;
      intervalInput.value = String(cfgCounter);
    }
    renderUriAndQr();
    await refreshLiveOtp();
    startCountdownLoop();
  });

  nextCounterBtn.addEventListener('click', async () => {
    cfgCounter += 1;
    intervalInput.value = String(cfgCounter);
    renderUriAndQr();
    await refreshLiveOtp();
  });
}
