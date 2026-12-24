import { loadGmapsConfig, saveGmapsConfig, subscribeGmapsConfig } from './config.js';

const $ = (id) => document.getElementById(id);

function applyConfig(cfg) {
  if ($('geminiApiKey')) $('geminiApiKey').value = cfg.geminiApiKey || '';
  if ($('apiKey')) $('apiKey').value = cfg.customApiKey || '';
  if ($('proxyUrl')) $('proxyUrl').value = cfg.proxyBaseUrl || '';
  if ($('defaultMode')) $('defaultMode').value = cfg.defaultMode === 'places' ? 'places' : 'free';
  if ($('defaultTarget')) $('defaultTarget').value = String(cfg.defaultTarget || 125);
  if ($('autoContacts')) $('autoContacts').checked = cfg.autoEnrichContacts !== false;
  if ($('autoSocials')) $('autoSocials').checked = cfg.autoEnrichSocials !== false;
}

async function init() {
  const cfg = await loadGmapsConfig();
  applyConfig(cfg);
  subscribeGmapsConfig((nextCfg) => {
    applyConfig(nextCfg);
  });
}

$('saveBtn').addEventListener('click', async () => {
  await saveGmapsConfig({
    geminiApiKey: $('geminiApiKey') ? $('geminiApiKey').value.trim() : '',
    customApiKey: $('apiKey').value.trim(),
    proxyBaseUrl: $('proxyUrl').value.trim(),
    defaultMode: $('defaultMode').value,
    defaultTarget: Number($('defaultTarget').value) || 125,
    autoEnrichContacts: $('autoContacts').checked,
    autoEnrichSocials: $('autoSocials').checked,
  });
  $('status').textContent = 'Saved locally in chrome.storage.local — synced across popup & dashboard!';
  setTimeout(() => { $('status').textContent = ''; }, 3500);
});

init();
