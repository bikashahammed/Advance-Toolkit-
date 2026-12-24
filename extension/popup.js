import { loadGmapsConfig, saveGmapsConfig, subscribeGmapsConfig } from './config.js';
import {
  GMAPS_TARGET_LIMITS,
  buildGmapsCsv,
  buildGmapsJson,
  buildGmapsTsv,
  downloadGmapsXlsx,
  enrichMissingContactsExt,
  enrichSocialsInExtension,
  runGmapsExtractionExt,
  syncIdCounter,
} from './tools/gmaps-extractor/engine.js';

const $ = (id) => document.getElementById(id);

let mode = 'free';
let targetLimit = 125;
let autoEnrichContacts = true;
let autoEnrichSocials = true;
let controlState = 'stopped';
let socialCancelled = false;
let confirmClear = false;
let masterState = {
  records: [],
  activeJobs: {},
  completedJobIds: [],
  unmatchedResults: [],
  ignoredDuplicatesCount: 0,
  discardedPlatformCount: 0,
};

function updateKpis() {
  const recs = masterState.records || [];
  const total = recs.length;
  let phones = 0, webs = 0, fb = 0, ig = 0, li = 0, tw = 0;
  for (const r of recs) {
    if (r.phoneNumber) phones += 1;
    if (r.websiteUrl) webs += 1;
    if (r.facebook) fb += r.facebook.split(/\s*\|\s*/).filter(Boolean).length;
    if (r.instagram) ig += r.instagram.split(/\s*\|\s*/).filter(Boolean).length;
    if (r.linkedin) li += r.linkedin.split(/\s*\|\s*/).filter(Boolean).length;
    if (r.twitterX) tw += r.twitterX.split(/\s*\|\s*/).filter(Boolean).length;
  }
  const phonePct = total ? Math.round((phones / total) * 100) : 0;
  const webPct = total ? Math.round((webs / total) * 100) : 0;
  $('kPhonePct').textContent = `${phonePct}% (${phones}/${total})`;
  $('kWebPct').textContent = `${webPct}% (${webs}/${total})`;
  $('kFb').textContent = String(fb);
  $('kIg').textContent = String(ig);
  $('kLi').textContent = String(li);
  $('kTw').textContent = String(tw);
}

function applyConfig(cfg) {
  mode = cfg.defaultMode === 'places' ? 'places' : 'free';
  targetLimit = Number(cfg.defaultTarget) || 125;
  autoEnrichContacts = cfg.autoEnrichContacts !== false;
  autoEnrichSocials = cfg.autoEnrichSocials !== false;
  $('customKey').value = cfg.customApiKey || '';
  $('proxyUrl').value = cfg.proxyBaseUrl || '';
  $('chkAutoContacts').checked = autoEnrichContacts;
  $('chkAutoSocials').checked = autoEnrichSocials;
  syncModeButtons();
  renderTargets();
}

async function init() {
  const cfg = await loadGmapsConfig();
  applyConfig(cfg);
  updateKpis();
  subscribeGmapsConfig((nextCfg) => {
    applyConfig(nextCfg);
    $('phaseText').textContent = 'Synced updated extension settings.';
  });
}

function syncModeButtons() {
  $('modeFree').classList.toggle('active', mode === 'free');
  $('modePlaces').classList.toggle('active', mode === 'places');
}

function renderTargets() {
  const grid = $('targetGrid');
  grid.textContent = '';
  for (const t of GMAPS_TARGET_LIMITS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `t-btn${t.value === targetLimit ? ' active' : ''}`;
    b.textContent = t.label;
    b.addEventListener('click', async () => {
      targetLimit = t.value;
      renderTargets();
      await saveGmapsConfig({ defaultTarget: targetLimit });
    });
    grid.appendChild(b);
  }
}

$('modeFree').addEventListener('click', async () => {
  mode = 'free';
  syncModeButtons();
  await saveGmapsConfig({ defaultMode: 'free' });
});
$('modePlaces').addEventListener('click', async () => {
  mode = 'places';
  syncModeButtons();
  await saveGmapsConfig({ defaultMode: 'places' });
});
$('btnSetup').addEventListener('click', () => $('setupDrawer').classList.toggle('hidden'));
$('btnOptions').addEventListener('click', () => {
  if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.openOptionsPage === 'function') {
    chrome.runtime.openOptionsPage();
  } else {
    window.location.href = 'options.html';
  }
});
$('btnSaveSetup').addEventListener('click', async () => {
  autoEnrichContacts = $('chkAutoContacts').checked;
  autoEnrichSocials = $('chkAutoSocials').checked;
  await saveGmapsConfig({
    customApiKey: $('customKey').value.trim(),
    proxyBaseUrl: $('proxyUrl').value.trim(),
    autoEnrichContacts,
    autoEnrichSocials,
    defaultMode: mode,
    defaultTarget: targetLimit,
  });
  $('setupDrawer').classList.add('hidden');
  $('phaseText').textContent = 'Settings saved & synced across extension.';
});

$('btnStop').addEventListener('click', () => {
  controlState = 'stopped';
  socialCancelled = true;
  $('btnStop').classList.add('hidden');
  $('btnStart').disabled = false;
  $('btnRecoverContacts').disabled = false;
  $('btnFindSocials').disabled = false;
  $('phaseText').textContent = 'Stopped by user.';
});

$('btnStart').addEventListener('click', async () => {
  const query = $('queryInput').value.trim();
  if (!query) return;
  controlState = 'running';
  confirmClear = false;
  $('btnClear').textContent = 'Clear';
  $('btnStart').disabled = true;
  $('btnRecoverContacts').disabled = true;
  $('btnFindSocials').disabled = true;
  $('btnStop').classList.remove('hidden');
  syncIdCounter(masterState.records);
  try {
    const recs = await runGmapsExtractionExt({
      query,
      mode,
      targetLimit,
      customApiKey: $('customKey').value.trim(),
      proxyBaseUrl: $('proxyUrl').value.trim(),
      autoEnrichContacts,
      getState: () => controlState,
      onProgress: (p) => {
        masterState = { ...masterState, records: p.records };
        $('phaseText').textContent = p.phase;
        $('pctText').textContent = `${p.pct}%`;
        $('progFill').style.width = `${p.pct}%`;
        updateKpis();
      },
    });
    masterState = { records: recs, activeJobs: {}, completedJobIds: [], unmatchedResults: [], ignoredDuplicatesCount: 0, discardedPlatformCount: 0 };
    updateKpis();
    if (autoEnrichSocials && controlState === 'running' && recs.some((r) => r.websiteUrl)) {
      socialCancelled = false;
      masterState = await enrichSocialsInExtension(
        masterState,
        (nextState, done, total) => {
          masterState = nextState;
          const pct = total ? Math.round((done / total) * 100) : 100;
          $('phaseText').textContent = `Auto Social Scan: ${done}/${total} (4 platforms only)`;
          $('pctText').textContent = `${pct}%`;
          $('progFill').style.width = `${pct}%`;
          updateKpis();
        },
        () => socialCancelled
      );
      $('phaseText').textContent = 'Done — Data, Phone/Website & 4 Socials synced.';
    }
  } catch (err) {
    $('phaseText').textContent = err instanceof Error ? err.message : 'Extraction failed.';
  } finally {
    controlState = 'stopped';
    $('btnStart').disabled = false;
    $('btnRecoverContacts').disabled = false;
    $('btnFindSocials').disabled = false;
    $('btnStop').classList.add('hidden');
  }
});

$('btnRecoverContacts').addEventListener('click', async () => {
  const missingCount = masterState.records.filter((r) => !r.phoneNumber || !r.websiteUrl).length;
  if (!missingCount) {
    $('phaseText').textContent = masterState.records.length ? 'All rows already have Phone & Website!' : 'Extract businesses first.';
    return;
  }
  controlState = 'running';
  $('btnStart').disabled = true;
  $('btnRecoverContacts').disabled = true;
  $('btnFindSocials').disabled = true;
  $('btnStop').classList.remove('hidden');
  try {
    const res = await enrichMissingContactsExt(masterState.records, {
      proxyBaseUrl: $('proxyUrl').value.trim(),
      usePlacesFallback: mode === 'places',
      customApiKey: $('customKey').value.trim(),
      getState: () => controlState,
      onBatchUpdate: (nextRecs, done, total, stats) => {
        masterState = { ...masterState, records: nextRecs };
        const pct = total ? Math.round((done / total) * 100) : 100;
        $('phaseText').textContent = `Recovering Contacts ${done}/${total} (+${stats.phonesAdded} Phone, +${stats.websitesAdded} Site)`;
        $('pctText').textContent = `${pct}%`;
        $('progFill').style.width = `${pct}%`;
        updateKpis();
      },
    });
    masterState = { ...masterState, records: res.records };
    updateKpis();
    $('phaseText').textContent = `Recovered +${res.phonesAdded} Phone(s) & +${res.websitesAdded} Website(s).`;
  } finally {
    controlState = 'stopped';
    $('btnStart').disabled = false;
    $('btnRecoverContacts').disabled = false;
    $('btnFindSocials').disabled = false;
    $('btnStop').classList.add('hidden');
  }
});

$('btnFindSocials').addEventListener('click', async () => {
  if (!masterState.records.some((r) => r.websiteUrl)) {
    $('phaseText').textContent = 'No websites extracted yet.';
    return;
  }
  socialCancelled = false;
  $('btnFindSocials').disabled = true;
  $('btnStop').classList.remove('hidden');
  try {
    masterState = await enrichSocialsInExtension(
      masterState,
      (nextState, done, total) => {
        masterState = nextState;
        const pct = total ? Math.round((done / total) * 100) : 100;
        $('phaseText').textContent = `Social Organizer: ${done}/${total} job(s) (4 platforms only)`;
        $('pctText').textContent = `${pct}%`;
        $('progFill').style.width = `${pct}%`;
        updateKpis();
      },
      () => socialCancelled
    );
    $('phaseText').textContent = socialCancelled ? 'Social scan cancelled.' : 'Social scan completed (4 platforms only).';
  } finally {
    $('btnFindSocials').disabled = false;
    $('btnStop').classList.add('hidden');
  }
});

$('btnXlsx').addEventListener('click', () => {
  if (masterState.records.length) downloadGmapsXlsx('google-maps-master.xlsx', masterState.records);
});
$('btnCsv').addEventListener('click', () => {
  if (!masterState.records.length) return;
  const blob = new Blob([buildGmapsCsv(masterState.records)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'google-maps-master.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
$('btnJson').addEventListener('click', () => {
  if (!masterState.records.length) return;
  const blob = new Blob([buildGmapsJson(masterState.records)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'google-maps-master.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
$('btnCopy').addEventListener('click', async () => {
  if (masterState.records.length) await navigator.clipboard.writeText(buildGmapsTsv(masterState.records)).catch(() => {});
  $('phaseText').textContent = `Copied ${masterState.records.length} row(s) (23 columns).`;
});
$('btnClear').addEventListener('click', () => {
  if (!masterState.records.length) return;
  if (!confirmClear) {
    confirmClear = true;
    $('btnClear').textContent = 'Confirm?';
    setTimeout(() => {
      confirmClear = false;
      $('btnClear').textContent = 'Clear';
    }, 3500);
    return;
  }
  confirmClear = false;
  $('btnClear').textContent = 'Clear';
  masterState = { records: [], activeJobs: {}, completedJobIds: [], unmatchedResults: [], ignoredDuplicatesCount: 0, discardedPlatformCount: 0 };
  updateKpis();
  $('progFill').style.width = '0%';
  $('pctText').textContent = '0%';
  $('phaseText').textContent = 'Cleared.';
});

init();
