/**
 * Advance Toolkit - Background Service Worker (Manifest V3)
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

import {
  detectBusinessInputType,
  extractGoogleMapsQueryFromUrl,
  extractMapsPreloadUrlsFromHtml,
  extractPlacesFromMapsJson,
  parseGoogleMapsXssiJson,
  parsePageBusinessSignals,
  pickBestMapsPlaceMatch,
  classifyEmailAddress,
  classifyPageLabel,
  isDisallowedByRobots,
  isExcludedMapsWebsiteHost,
  buildEmptyStructuredResult,
  isPublicHttpUrl,
  unwrapGoogleRedirectUrl,
} from '../tools/business-extractor.js';
import {
  buildDomainGuessEntries,
  buildDomainGuessSlugs,
  buildPhoneSearchVariants,
  buildWebsiteAnalysisReport,
  computeQuickSiteMetrics,
  extractCrawlerCandidateLinks,
  extractUrlFromMessyInput,
  parseBusinessCollectorFromPages,
  parseBusinessContactResearchFromPages,
  parseWebsiteFinderInputLine,
  phonesMatchStrictly,
  sanitizePureAddress,
  stripTrackingQueryParams,
} from '../tools/advanced-crawlers.js';
import {
  normalizeSocialHunterUrl,
  normalizeSingleCleanedEmail,
  extractCleanedEmails,
  extractWebsiteContactSignals,
  decodeCloudflareEmailHex,
  decodeBingRedirectUrl,
  parseBingSerpHits,
  parseDuckDuckGoHits,
  parseGoogleSerpHits,
  parseYahooSerpHits,
  parseHotfrogListingCards,
  parseDexKnowsExternalSites,
  parseSuperpagesDetailsAndSites,
  parseSuperpagesExternalSites,
  parseYellowPagesExternalSites,
  resolveDexKnowsSearchUrls,
  resolveHotfrogSearchUrls,
  resolveOsmBatchQueries,
  resolveSuperpagesSearchUrls,
  resolveYellowPagesSearchUrls,
  tokenizeStrictTerms,
  buildMailHunterQueries,
  buildMailHunterSearchPlan,
  hasAnyNicheOrPlatformSignal,
  matchesTargetPlatform,
  matchesStrictDomainAndRelevance,
  scoreMailHunterCandidateUrl,
  decodeHtmlText,
  stripAllTags,
} from '../tools/mail-hunters.js';
import {
  computeCompletenessScore,
  normalizeWebsiteUrl,
} from '../tools/b2b-enrichment.js';
import {
  FREE_EMAIL_PROVIDERS,
  verifyEmailDnsLocally,
} from '../tools/email-verifier.js';
import {
  extractEmbeddedRedirectTarget,
  isOfficialLinkedInHost,
  isUnsafeHostOrScheme,
  processSingleLinkedInInput,
} from '../tools/linkbridge-engine.js';

const DASHBOARD_PATH = 'dashboard/dashboard.html';
const STORAGE_KEYS = {
  SETTINGS: 'toolkit_settings',
  STATS: 'toolkit_stats',
  SECRETS: 'toolkit_secrets_v2',
};

const ALL_TOOL_IDS = [
  'link-extractor',
  'url-cleaner',
  'duplicate-url-remover',
  'redirect-url-analyzer',
  'website-data-extractor',
  'website-analyzer',
  'domain-info',
  'technology-detector',
  'business-info-collector',
  'business-website-finder',
  'business-contact-research',
  'social-profile-organizer',
  'business-info-extractor',
  'linkedin-mail-hunter',
  'mail-hunter',
  'b2b-lead-enrichment',
  'email-verification-tool',
  'csv-importer',
  'csv-exporter',
  'excel-data-cleaner',
  'data-formatter',
  'data-validator',
  'bulk-url-checker',
  'totp-2fa-analyzer',
  'advanced-email-finder',
  'advanced-excel-duplicate-remover',
  'advanced-identity-generator',
  'linkbridge-linkedin-launcher',
  'bulk-search',
  'review-finder',
  'gmaps-business-extractor',
  'profile-name-short-url',
];

function createDefaultSettings() {
  const enabledTools = {};
  for (const id of ALL_TOOL_IDS) {
    enabledTools[id] = true;
  }
  return {
    theme: 'light',
    enabledTools,
    featureToggles: {
      showHomeAnalytics: true,
      showSaveToWorkspaceBtn: true,
      showCopyExcelBtn: true,
      showExportFileBtns: true,
      showResultFilterBars: true,
      stripPlusFromPhoneCopy: true,
    },
    toolFeatureOverrides: {},
    updatedAt: new Date().toISOString(),
  };
}

async function ensureSettingsAndStatsSynced() {
  const existing = await chrome.storage.local.get([
    STORAGE_KEYS.SETTINGS,
    STORAGE_KEYS.STATS,
  ]);
  const defaults = createDefaultSettings();
  const savedSettings = existing[STORAGE_KEYS.SETTINGS];
  let finalSettings = savedSettings;

  if (!savedSettings || typeof savedSettings !== 'object') {
    finalSettings = defaults;
    await chrome.storage.local.set({
      [STORAGE_KEYS.SETTINGS]: finalSettings,
    });
  } else {
    const mergedTools = { ...(savedSettings.enabledTools || {}) };
    let changed = false;
    for (const id of ALL_TOOL_IDS) {
      if (mergedTools[id] === undefined) {
        mergedTools[id] = true;
        changed = true;
      }
    }
    const mergedFeatures = { ...(savedSettings.featureToggles || {}) };
    for (const [k, v] of Object.entries(defaults.featureToggles)) {
      if (mergedFeatures[k] === undefined) {
        mergedFeatures[k] = v;
        changed = true;
      }
    }
    if (changed) {
      finalSettings = {
        ...defaults,
        ...savedSettings,
        enabledTools: mergedTools,
        featureToggles: mergedFeatures,
        updatedAt: new Date().toISOString(),
      };
      await chrome.storage.local.set({
        [STORAGE_KEYS.SETTINGS]: finalSettings,
      });
    }
  }

  let finalStats = existing[STORAGE_KEYS.STATS];
  if (!finalStats || typeof finalStats !== 'object') {
    finalStats = {
      duplicatesRemoved: 0,
      completedTasks: 0,
      recentlyUsed: [],
    };
    await chrome.storage.local.set({
      [STORAGE_KEYS.STATS]: finalStats,
    });
  }

  if (typeof applyIncomingDataSaverConfig === 'function') {
    applyIncomingDataSaverConfig(finalSettings);
  }
  return { settings: finalSettings, stats: finalStats };
}

chrome.runtime.onInstalled.addListener(async () => {
  await ensureSettingsAndStatsSynced();
});

chrome.runtime.onStartup.addListener(async () => {
  await ensureSettingsAndStatsSynced();
});

// Single toolbar button: focus existing dashboard tab or open a dedicated tab
chrome.action.onClicked.addListener(async () => {
  const dashboardUrl = chrome.runtime.getURL(DASHBOARD_PATH);
  const existingTabs = await chrome.tabs.query({ url: dashboardUrl });

  if (existingTabs.length > 0) {
    const target = existingTabs[0];
    if (typeof target.id === 'number') {
      await chrome.tabs.update(target.id, { active: true });
    }
    if (typeof target.windowId === 'number') {
      await chrome.windows.update(target.windowId, { focused: true });
    }
    return;
  }

  await chrome.tabs.create({ url: dashboardUrl, active: true });
});

async function isToolEnabled(toolId) {
  const canonicalId = toolId === 'business-link-hunter' ? 'business-contact-research' : toolId;
  const res = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
  const settings = res[STORAGE_KEYS.SETTINGS];
  if (settings && settings.general && settings.general.extensionEnabled === false) {
    return false;
  }
  if (!settings || !settings.enabledTools) return true;
  return settings.enabledTools[canonicalId] !== false;
}

const NETWORK_ACTIONS = new Set([
  'FETCH_PUBLIC_HTML',
  'CHECK_ROBOTS_TXT',
  'TRACE_REDIRECT',
  'LINKBRIDGE_RESOLVE_REDIRECT',
  'LINKBRIDGE_FETCH_PROFILE_CARD',
  'CHECK_URL_STATUS',
  'DNS_LOOKUP',
  'FIND_BUSINESS_WEBSITES',
  'ANALYZE_WEBSITE',
  'CRAWL_BUSINESS_DETAILS',
  'EXTRACT_BUSINESS_INFO',
  'HUNT_LINKEDIN_MAIL',
  'HUNT_NICHE_MAIL',
  'HUNT_MAIL_SERP',
  'ENRICH_B2B_LEAD',
  'ENRICH_B2B_LEADS',
  'VERIFY_EMAIL_ADDRESS',
  'HUNTER_ANALYZE_DIRECTORY_PAGE',
  'HUNTER_CAPTURE_DYNAMIC_DOM',
  'HUNT_BUSINESS_DIRECTORY_LINKS',
  'ADV_EMAIL_CHECK_ROBOTS',
  'ADV_EMAIL_FETCH_PAGE',
  'ADV_EMAIL_PUBLIC_SEARCH',
  'SCAN_SOCIAL_PROFILES',
  'SOCIAL_DISCOVER_FALLBACK',
  'REVIEW_FINDER_FETCH',
]);

async function isExternalNetworkPermitted() {
  return true;
}

function isSafeHttpUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.startsWith('192.168.') ||
      host.startsWith('10.')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

const EXT_ROBOTS_CACHE = new Map();
const EXT_HTML_CACHE = new Map();
const LINKBRIDGE_CARD_CACHE = new Map();

const DATA_SAVER_STATS_KEY = 'tk_data_saver_stats_v1';
const BG_DATA_SAVER_DEFAULTS = {
  enabled: true,
  profile: 'balanced',
  maxHtmlKb: 64,
  maxFbHeadKb: 48,
  stopAfterHead: true,
  stopOnLoginWall: true,
  blockMediaBinary: true,
  stripImagesFromBackgroundFetch: true,
  sendSaveDataHeader: true,
  forceHttpCache: false,
  cacheTtlMinutes: 0,
  maxCacheEntries: 0,
  singleRequestOnly: true,
  offlineFirstMode: false,
  skipDuplicateLiveChecks: true,
  profileShortUrlLiveFetch: true,
  keepToolsCached: true,
  maxParallelRequests: 1,
  autoCacheSessionUrls: false,
  showKbUsageInTools: true,
  robotsCacheEnabled: false,
  maxDailyMbBudget: 0,
  enforceBudgetCap: false,
};

let bgDataSaver = { ...BG_DATA_SAVER_DEFAULTS };
let bgDataSaverMode = true;

function getTodayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

let bgDataSaverStats = {
  date: getTodayIsoDate(),
  bytesDownloaded: 0,
  bytesSavedEstimate: 0,
  cacheHits: 0,
  requestsCapped: 0,
  requestsBlocked: 0,
  totalRequests: 0,
};

let dsFlushTimer = null;
function flushDataSaverStatsNow() {
  if (dsFlushTimer) {
    clearTimeout(dsFlushTimer);
    dsFlushTimer = null;
  }
  try {
    void chrome.storage.local.set({ [DATA_SAVER_STATS_KEY]: bgDataSaverStats });
  } catch { /* ignore */ }
}

function scheduleDataSaverStatsFlush() {
  if (dsFlushTimer) return;
  dsFlushTimer = setTimeout(() => {
    dsFlushTimer = null;
    try {
      void chrome.storage.local.set({ [DATA_SAVER_STATS_KEY]: bgDataSaverStats });
    } catch { /* ignore */ }
  }, 600);
}

function ensureStatsDateFresh() {
  const today = getTodayIsoDate();
  if (bgDataSaverStats.date !== today) {
    bgDataSaverStats = {
      date: today,
      bytesDownloaded: 0,
      bytesSavedEstimate: 0,
      cacheHits: 0,
      requestsCapped: 0,
      requestsBlocked: 0,
      totalRequests: 0,
    };
    scheduleDataSaverStatsFlush();
  }
}

function applyIncomingDataSaverConfig(settingsObj) {
  const ds = settingsObj?.dataSaver && typeof settingsObj.dataSaver === 'object' ? settingsObj.dataSaver : null;
  const enabled = ds && typeof ds.enabled === 'boolean'
    ? ds.enabled
    : settingsObj?.general?.dataSaverMode !== false;
  // Single Facebook-app-style ON/OFF switch: when ON, enforce automatic maximum MB protection
  // and never retain temporary page/tool caches (only Workspace records remain).
  EXT_HTML_CACHE.clear();
  EXT_ROBOTS_CACHE.clear();
  LINKBRIDGE_CARD_CACHE.clear();
  bgDataSaver = {
    ...BG_DATA_SAVER_DEFAULTS,
    enabled,
    profile: enabled ? 'balanced' : 'standard',
    maxHtmlKb: enabled ? 64 : 320,
    maxFbHeadKb: enabled ? 48 : 128,
    stopAfterHead: true,
    stopOnLoginWall: true,
    blockMediaBinary: true,
    stripImagesFromBackgroundFetch: true,
    sendSaveDataHeader: enabled,
    forceHttpCache: false,
    cacheTtlMinutes: 0,
    maxCacheEntries: 0,
    singleRequestOnly: true,
    offlineFirstMode: false,
    skipDuplicateLiveChecks: true,
    profileShortUrlLiveFetch: true,
    keepToolsCached: true,
    maxParallelRequests: enabled ? 1 : 2,
    autoCacheSessionUrls: false,
    showKbUsageInTools: enabled,
    robotsCacheEnabled: false,
    maxDailyMbBudget: 0,
    enforceBudgetCap: false,
  };
  bgDataSaverMode = bgDataSaver.enabled;
}

let bgDataSaverReady = false;
let bgDataSaverInitPromise = null;

async function syncBgDataSaverMode() {
  try {
    const res = await chrome.storage.local.get([STORAGE_KEYS.SETTINGS, DATA_SAVER_STATS_KEY]);
    applyIncomingDataSaverConfig(res?.[STORAGE_KEYS.SETTINGS]);
    const savedStats = res?.[DATA_SAVER_STATS_KEY];
    if (savedStats && typeof savedStats === 'object' && savedStats.date === getTodayIsoDate()) {
      bgDataSaverStats = {
        date: savedStats.date,
        bytesDownloaded: Number(savedStats.bytesDownloaded) || 0,
        bytesSavedEstimate: Number(savedStats.bytesSavedEstimate) || 0,
        cacheHits: Number(savedStats.cacheHits) || 0,
        requestsCapped: Number(savedStats.requestsCapped) || 0,
        requestsBlocked: Number(savedStats.requestsBlocked) || 0,
        totalRequests: Number(savedStats.totalRequests) || 0,
      };
    }
  } catch {
    bgDataSaver = { ...BG_DATA_SAVER_DEFAULTS };
    bgDataSaverMode = true;
  } finally {
    bgDataSaverReady = true;
  }
}

async function ensureBgDataSaverReady() {
  if (bgDataSaverReady) return;
  if (!bgDataSaverInitPromise) {
    bgDataSaverInitPromise = syncBgDataSaverMode();
  }
  await bgDataSaverInitPromise;
}

bgDataSaverInitPromise = syncBgDataSaverMode();
try {
  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[STORAGE_KEYS.SETTINGS]) {
        applyIncomingDataSaverConfig(changes[STORAGE_KEYS.SETTINGS].newValue);
        bgDataSaverReady = true;
      }
    });
  }
} catch { /* ignore */ }

function isBlockedByDataSaverPolicy() {
  ensureStatsDateFresh();
  if (!bgDataSaver.enabled) return '';
  if (bgDataSaver.offlineFirstMode) {
    bgDataSaverStats.requestsBlocked += 1;
    bgDataSaverStats.bytesSavedEstimate += 180 * 1024;
    flushDataSaverStatsNow();
    return 'Blocked by Data Saver: Strict Offline Mode is ON (0 MB).';
  }
  if (bgDataSaver.enforceBudgetCap && bgDataSaver.maxDailyMbBudget > 0) {
    const limitBytes = bgDataSaver.maxDailyMbBudget * 1024 * 1024;
    if (bgDataSaverStats.bytesDownloaded >= limitBytes) {
      bgDataSaverStats.requestsBlocked += 1;
      bgDataSaverStats.bytesSavedEstimate += 180 * 1024;
      flushDataSaverStatsNow();
      return `Blocked by Data Saver: Daily ${bgDataSaver.maxDailyMbBudget} MB budget reached.`;
    }
  }
  return '';
}

function getExtCacheTtlMs(baseMs = 600000) {
  if (!bgDataSaver.enabled) return baseMs;
  const configured = Math.max(5, Number(bgDataSaver.cacheTtlMinutes) || 30) * 60 * 1000;
  return Math.max(baseMs, configured);
}

function getExtMaxCacheEntries(fallback = 120) {
  if (!bgDataSaver.enabled) return 80;
  return Math.max(20, Math.min(500, Number(bgDataSaver.maxCacheEntries) || fallback));
}

function recordBytesDownloaded(bytes, capped = false) {
  ensureStatsDateFresh();
  const safeBytes = Math.max(0, Number(bytes) || 0);
  bgDataSaverStats.bytesDownloaded += safeBytes;
  bgDataSaverStats.totalRequests += 1;
  if (capped) {
    bgDataSaverStats.requestsCapped += 1;
    bgDataSaverStats.bytesSavedEstimate += Math.max(0, 240 * 1024 - safeBytes);
  }
  scheduleDataSaverStatsFlush();
}

function recordCacheHit(estimatedBytes = 96 * 1024) {
  ensureStatsDateFresh();
  bgDataSaverStats.cacheHits += 1;
  bgDataSaverStats.bytesSavedEstimate += estimatedBytes;
  scheduleDataSaverStatsFlush();
}

function pruneCacheMap(map, maxSize, ttlMs) {
  const now = Date.now();
  for (const [k, v] of map.entries()) {
    if (!v || now - v.ts > ttlMs) map.delete(k);
  }
  while (map.size > maxSize) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

function isBinaryOrMediaContentType(ct) {
  const low = String(ct || '').toLowerCase();
  if (!low) return false;
  return /^(?:image|video|audio|font|model)\//i.test(low)
    || /application\/(?:pdf|zip|gzip|x-gzip|x-tar|octet-stream|vnd\.ms-excel|vnd\.openxmlformats|msword)/i.test(low);
}

async function readResponseTextBounded(resp, maxBytes = 420 * 1024, opts = {}) {
  if (!resp) return '';
  const configuredMax = Math.max(32, bgDataSaver.maxHtmlKb || 128) * 1024;
  const effectiveMax =
    bgDataSaver.enabled && !opts.bypassDataSaver
      ? Math.min(maxBytes, configuredMax)
      : maxBytes;
  const rejectBinary =
    opts.rejectBinary !== undefined
      ? Boolean(opts.rejectBinary)
      : (bgDataSaver.enabled ? (bgDataSaver.blockMediaBinary || bgDataSaver.stripImagesFromBackgroundFetch) : true);
  const ct = resp.headers?.get?.('content-type') || '';
  if (rejectBinary && isBinaryOrMediaContentType(ct)) {
    try { await resp.body?.cancel?.(); } catch { /* ignore */ }
    ensureStatsDateFresh();
    bgDataSaverStats.requestsBlocked += 1;
    bgDataSaverStats.bytesSavedEstimate += 512 * 1024;
    scheduleDataSaverStatsFlush();
    return '';
  }
  const declaredLen = Number(resp.headers?.get?.('content-length') || 0);
  if (Number.isFinite(declaredLen) && declaredLen > effectiveMax * 6 && !resp.body?.getReader) {
    try { await resp.body?.cancel?.(); } catch { /* ignore */ }
    return '';
  }
  if (!resp.body || typeof resp.body.getReader !== 'function') {
    const txt = await resp.text();
    const capped = txt.length > effectiveMax;
    const outTxt = capped ? txt.slice(0, effectiveMax) : txt;
    recordBytesDownloaded(outTxt.length, capped);
    return outTxt;
  }
  const reader = resp.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: false });
  const stopAfterHead = Boolean(opts.stopAfterHead) && (!bgDataSaver.enabled || bgDataSaver.stopAfterHead !== false);
  const stopOnLogin = Boolean(opts.stopOnLoginWall ?? (bgDataSaver.enabled && bgDataSaver.stopOnLoginWall));
  const stopPattern = opts.stopPattern instanceof RegExp ? opts.stopPattern : null;
  let out = '';
  let received = 0;
  let wasCapped = false;
  try {
    while (received < effectiveMax) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value && value.byteLength) {
        const remaining = effectiveMax - received;
        const slice = value.byteLength > remaining ? value.subarray(0, remaining) : value;
        out += decoder.decode(slice, { stream: true });
        received += slice.byteLength;
        const hitHead = stopAfterHead && /<\/head>/i.test(out);
        const hitLogin =
          stopOnLogin &&
          /<title[^>]*>\s*(?:log\s*in(?:to|\s+to)?\s*facebook|facebook\s*[-|—–]\s*log\s*in)/i.test(out);
        const hitPat = stopPattern && stopPattern.test(out);
        if (received >= effectiveMax || hitHead || hitLogin || hitPat) {
          wasCapped = true;
          try { await reader.cancel(); } catch { /* ignore */ }
          break;
        }
      }
    }
    out += decoder.decode();
    recordBytesDownloaded(received, wasCapped);
    return out;
  } catch {
    recordBytesDownloaded(received, wasCapped);
    return out;
  } finally {
    try { reader.releaseLock(); } catch { /* ignore */ }
  }
}

async function traceRedirectChain(rawUrl, maxHops = 10) {
  const startUrl = /^https?:\/\//i.test(String(rawUrl || '').trim())
    ? String(rawUrl || '').trim()
    : `https://${String(rawUrl || '').trim()}`;

  if (!isSafeHttpUrl(startUrl)) {
    throw new Error('Only public http:// or https:// URLs are supported.');
  }
  const chain = [];
  let current = startUrl;
  const visited = new Set();
  let errorMsg = '';

  for (let hop = 0; hop < maxHops; hop++) {
    if (visited.has(current)) {
      chain.push({ url: current, status: 0, statusText: 'Loop', location: null, note: 'Redirect loop detected' });
      errorMsg = 'Redirect loop detected';
      break;
    }
    visited.add(current);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const resp = await fetch(current, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
      });
      clearTimeout(timer);

      // Chrome Extension Service Workers return type === 'opaqueredirect' (status 0, no Location header)
      // when hitting a 3xx redirect under redirect: 'manual'. Fall back cleanly to redirect: 'follow'.
      if (resp.type === 'opaqueredirect' || resp.status === 0) {
        const followController = new AbortController();
        const followTimer = setTimeout(() => followController.abort(), 12000);
        try {
          const followResp = await fetch(current, {
            method: 'GET',
            redirect: 'follow',
            signal: followController.signal,
          });
          clearTimeout(followTimer);
          const resolvedFinal = followResp.url || current;
          chain.push({
            url: current,
            status: 302,
            statusText: 'Redirected',
            location: resolvedFinal,
            note: 'HTTP 3xx Redirect (followed by browser)',
          });
          if (resolvedFinal !== current && isSafeHttpUrl(resolvedFinal)) {
            chain.push({
              url: resolvedFinal,
              status: followResp.status,
              statusText: followResp.statusText || 'OK',
              location: null,
            });
            // Also check meta refresh on resolved final page
            const fct = followResp.headers.get('content-type') || '';
            if (followResp.status >= 200 && followResp.status < 300 && fct.includes('text/html')) {
              const fbody = await readResponseTextBounded(followResp, 32 * 1024);
              const metaMatch = fbody.match(/<meta[^>]+http-equiv=["']?refresh["']?[^>]+content=["'][^"']*url=([^"'>\s]+)/i);
              if (metaMatch && metaMatch[1]) {
                const nextUrl = new URL(metaMatch[1], resolvedFinal).toString();
                if (isSafeHttpUrl(nextUrl) && nextUrl !== resolvedFinal) {
                  chain[chain.length - 1].note = 'HTML meta refresh redirect';
                  chain[chain.length - 1].location = nextUrl;
                  current = nextUrl;
                  continue;
                }
              }
            }
          }
          break;
        } catch (followErr) {
          clearTimeout(followTimer);
          const fMsg = followErr && followErr.message ? followErr.message : 'Redirect resolution failed';
          chain.push({ url: current, status: 0, statusText: 'Redirect Error', location: null, error: fMsg });
          errorMsg = fMsg;
          break;
        }
      }

      const location = resp.headers.get('location');
      const entry = {
        url: current,
        status: resp.status,
        statusText: resp.statusText || '',
        location: location || null,
      };
      chain.push(entry);

      if (resp.status >= 300 && resp.status < 400 && location) {
        const nextUrl = new URL(location, current).toString();
        if (!isSafeHttpUrl(nextUrl)) {
          chain.push({ url: nextUrl, status: 0, statusText: 'Blocked', location: null, note: 'Blocked non-public redirect target' });
          errorMsg = 'Blocked non-public redirect target';
          break;
        }
        entry.location = nextUrl;
        current = nextUrl;
        continue;
      }

      const ct = resp.headers.get('content-type') || '';
      if (resp.status >= 200 && resp.status < 300 && ct.includes('text/html')) {
        const body = await readResponseTextBounded(resp, 32 * 1024);
        const metaMatch = body.match(/<meta[^>]+http-equiv=["']?refresh["']?[^>]+content=["'][^"']*url=([^"'>\s]+)/i);
        if (metaMatch && metaMatch[1]) {
          const nextUrl = new URL(metaMatch[1], current).toString();
          if (isSafeHttpUrl(nextUrl) && nextUrl !== current) {
            entry.note = 'HTML meta refresh redirect';
            entry.location = nextUrl;
            current = nextUrl;
            continue;
          }
        }
      }
      break;
    } catch (err) {
      clearTimeout(timer);
      const msg = err && err.message ? err.message : 'Network error or inaccessible';
      chain.push({
        url: current,
        status: 0,
        statusText: 'Network Error',
        location: null,
        error: msg,
      });
      errorMsg = msg;
      break;
    }
  }

  const finalUrl = chain.length ? chain[chain.length - 1].url : startUrl;
  const totalHops = Math.max(0, chain.length - 1);
  return {
    startUrl,
    finalUrl,
    totalHops,
    redirected: totalHops > 0 || finalUrl !== startUrl,
    ...(errorMsg ? { error: errorMsg } : {}),
    chain,
  };
}

async function checkSingleUrl(targetUrl) {
  if (!isSafeHttpUrl(targetUrl)) {
    return {
      url: targetUrl,
      reachable: false,
      status: 0,
      category: 'Invalid URL',
      error: 'Only public http/https URLs are permitted.',
      latencyMs: 0,
    };
  }
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(targetUrl, {
      method: 'HEAD',
      redirect: 'follow',
      signal: controller.signal,
    });
    clearTimeout(timer);
    return {
      url: targetUrl,
      finalUrl: resp.url,
      reachable: resp.status >= 200 && resp.status < 400,
      status: resp.status,
      category: resp.ok ? 'Available' : 'HTTP Error',
      latencyMs: Date.now() - started,
    };
  } catch (err) {
    clearTimeout(timer);
    return {
      url: targetUrl,
      reachable: false,
      status: 0,
      category: 'Network Error',
      error: err && err.message ? err.message : 'Request failed or timed out',
      latencyMs: Date.now() - started,
    };
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    try {
      await ensureBgDataSaverReady();
      if (!message || !message.action) {
        sendResponse({ ok: false, error: 'Missing action' });
        return;
      }

      if (message.action === 'SYNC_DATA_SAVER_CONFIG') {
        if (message.dataSaver && typeof message.dataSaver === 'object') {
          applyIncomingDataSaverConfig({ dataSaver: message.dataSaver, general: { dataSaverMode: message.dataSaver.enabled !== false } });
          bgDataSaverReady = true;
        } else {
          await syncBgDataSaverMode();
        }
        sendResponse({ ok: true, config: bgDataSaver, stats: { ...bgDataSaverStats } });
        return;
      }

      if (message.toolId && !(await isToolEnabled(message.toolId))) {
        sendResponse({
          ok: false,
          disabled: true,
          error: `Tool "${message.toolId}" or Master Extension is disabled in Settings and cannot execute.`,
        });
        return;
      }

      if (NETWORK_ACTIONS.has(message.action) && !(await isExternalNetworkPermitted())) {
        sendResponse({
          ok: false,
          blockedByPrivacy: true,
          error: 'External network requests are disabled in Privacy & Security Settings (Local-Only Mode active).',
        });
        return;
      }

      // Enforce Data Saver offline / daily budget policy on ALL network actions except cache-aware handlers that check cache first
      if (
        NETWORK_ACTIONS.has(message.action) &&
        message.action !== 'FETCH_PUBLIC_HTML' &&
        message.action !== 'CHECK_ROBOTS_TXT'
      ) {
        const policyBlock = isBlockedByDataSaverPolicy();
        if (policyBlock) {
          sendResponse({
            ok: false,
            blockedByDataSaver: true,
            error: policyBlock,
          });
          return;
        }
      }

      if (message.action === 'LIST_OPEN_TABS') {
        const tabs = await chrome.tabs.query({});
        const publicTabs = tabs
          .filter((t) => t.url && (t.url.startsWith('http://') || t.url.startsWith('https://')))
          .map((t) => ({
            id: t.id,
            title: t.title || t.url,
            url: t.url,
            active: t.active,
          }));
        sendResponse({ ok: true, tabs: publicTabs });
        return;
      }

      if (message.action === 'OPEN_OR_UPDATE_BULK_SEARCH_TAB') {
        if (!isSafeHttpUrl(message.url)) {
          sendResponse({ ok: false, error: 'Only public http:// or https:// URLs are supported.' });
          return;
        }
        const reuseSameTab = Boolean(message.reuseSameTab);
        const targetTabId = typeof message.targetTabId === 'number' ? message.targetTabId : null;
        if (reuseSameTab && targetTabId !== null) {
          try {
            const updatedTab = await chrome.tabs.update(targetTabId, { url: message.url });
            sendResponse({ ok: true, tabId: updatedTab?.id || targetTabId, reused: true });
            return;
          } catch {
            // Original tab closed; fall through to create a fresh tab and track its ID
          }
        }
        const createdTab = await chrome.tabs.create({
          url: message.url,
          active: false,
        });
        sendResponse({ ok: true, tabId: createdTab?.id || null, reused: false });
        return;
      }

      if (message.action === 'EXTRACT_FROM_TAB') {
        const tabId = message.tabId;
        if (typeof tabId !== 'number') {
          sendResponse({ ok: false, error: 'Invalid tab ID' });
          return;
        }
        const results = await chrome.scripting.executeScript({
          target: { tabId },
          files: ['content/extractor.js'],
        });
        const payload = results && results[0] ? results[0].result : null;
        sendResponse({ ok: true, data: payload });
        return;
      }

      if (message.action === 'FETCH_PUBLIC_HTML') {
        if (!isSafeHttpUrl(message.url)) {
          sendResponse({ ok: false, error: 'Only public http/https URLs are supported.' });
          return;
        }
        const parsedTarget = new URL(message.url);
        const isFbTarget = /(?:^|\.)facebook\.com$/i.test(parsedTarget.hostname);
        const allowFbCookies = Boolean(message.includeCookies) && isFbTarget;
        const htmlCacheTtl = getExtCacheTtlMs(600000);
        const cacheHit = !message.noCache && !allowFbCookies && EXT_HTML_CACHE.get(message.url);
        if (cacheHit && Date.now() - cacheHit.ts < htmlCacheTtl) {
          recordCacheHit(cacheHit.payload?.byteLength || 96 * 1024);
          sendResponse({ ...cacheHit.payload, fromCache: true });
          return;
        }
        const policyBlock = isBlockedByDataSaverPolicy();
        if (policyBlock) {
          sendResponse({ ok: false, blockedByDataSaver: true, error: policyBlock, byteLength: 0, html: '' });
          return;
        }
        const started = Date.now();
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 9000);
        try {
          const headers = {
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9',
            'Upgrade-Insecure-Requests': '1',
          };
          if (bgDataSaver.enabled && bgDataSaver.sendSaveDataHeader) headers['Save-Data'] = 'on';
          const resp = await fetch(message.url, {
            method: 'GET',
            redirect: 'follow',
            cache: bgDataSaver.enabled && bgDataSaver.forceHttpCache ? 'force-cache' : 'default',
            credentials: allowFbCookies ? 'include' : 'omit',
            headers,
            signal: controller.signal,
          });
          const saverCeiling = bgDataSaver.enabled
            ? Math.max(32, isFbTarget && message.stopAfterHead ? bgDataSaver.maxFbHeadKb : bgDataSaver.maxHtmlKb) * 1024
            : 320 * 1024;
          const requestedMax = Number(message.maxBytes);
          const boundedMax = Number.isFinite(requestedMax) && requestedMax > 0
            ? Math.max(16 * 1024, Math.min(saverCeiling, Math.round(requestedMax)))
            : saverCeiling;
          const text = await readResponseTextBounded(resp, boundedMax, {
            stopAfterHead: Boolean(message.stopAfterHead),
            stopOnLoginWall: bgDataSaver.enabled && bgDataSaver.stopOnLoginWall && isFbTarget,
          });
          const challengeBlocked =
            resp.status === 403 ||
            resp.status === 429 ||
            resp.status === 503 ||
            (/(?:<title>\s*Just a moment\.\.\.\s*<\/title>|cf-browser-verification|challenges\.cloudflare\.com|captcha-delivery|Attention Required!\s*\| Cloudflare)/i.test(
              text.slice(0, 25000)
            ) &&
              text.length < 60000);
          const payload = {
            ok: true,
            status: resp.status,
            finalUrl: resp.url,
            latencyMs: Date.now() - started,
            byteLength: new TextEncoder().encode(text).length,
            dataSaverActive: bgDataSaver.enabled,
            challengeBlocked,
            contentType: resp.headers.get('content-type') || '',
            headers: {
              server: resp.headers.get('server') || '',
              poweredBy: resp.headers.get('x-powered-by') || '',
              cfRay: resp.headers.get('cf-ray') || '',
              vercelId: resp.headers.get('x-vercel-id') || '',
              via: resp.headers.get('via') || '',
              xCache: resp.headers.get('x-cache') || '',
              xGenerator: resp.headers.get('x-generator') || '',
              shopifyStage: resp.headers.get('x-shopify-stage') || '',
              wixRequestId: resp.headers.get('x-wix-request-id') || '',
              hsts: resp.headers.get('strict-transport-security') || '',
              csp: resp.headers.get('content-security-policy') || '',
              xFrame: resp.headers.get('x-frame-options') || '',
              xContentType: resp.headers.get('x-content-type-options') || '',
              referrerPolicy: resp.headers.get('referrer-policy') || '',
              permissionsPolicy: resp.headers.get('permissions-policy') || '',
              contentEncoding: resp.headers.get('content-encoding') || '',
            },
            html: text,
          };
          // Do not retain fetched HTML in memory cache (only Workspace records remain).
          sendResponse(payload);
        } finally {
          clearTimeout(timer);
        }
        return;
      }

      if (message.action === 'CHECK_ROBOTS_TXT') {
        if (!isSafeHttpUrl(message.url)) {
          sendResponse({ ok: true, found: false, disallowedPaths: [] });
          return;
        }
        try {
          const origin = new URL(message.url).origin;
          const robotsTtl = getExtCacheTtlMs(600000);
          if (bgDataSaver.robotsCacheEnabled !== false) {
            const cachedRobots = EXT_ROBOTS_CACHE.get(origin);
            if (cachedRobots && Date.now() - cachedRobots.ts < robotsTtl) {
              recordCacheHit(12 * 1024);
              sendResponse({ ok: true, found: cachedRobots.found, disallowedPaths: cachedRobots.disallowed, fromCache: true });
              return;
            }
          }
          if (isBlockedByDataSaverPolicy()) {
            sendResponse({ ok: true, found: false, disallowedPaths: [], blockedByDataSaver: true });
            return;
          }
          const resp = await extFetchTimed(`${origin}/robots.txt`, {}, 4500);
          if (!resp.ok) {
            try { await resp.body?.cancel?.(); } catch { /* ignore */ }
            sendResponse({ ok: true, found: false, disallowedPaths: [] });
            return;
          }
          const text = await readResponseTextBounded(resp, 64 * 1024);
          const lines = text.split(/\r?\n/);
          let inWildcard = false;
          const disallowedPaths = [];
          for (const rawLine of lines) {
            const line = rawLine.split('#')[0].trim();
            if (!line) continue;
            const uaMatch = line.match(/^user-agent:\s*(.+)$/i);
            if (uaMatch) {
              const agent = uaMatch[1].trim().toLowerCase();
              inWildcard = agent === '*' || agent.includes('bikash');
              continue;
            }
            if (inWildcard) {
              const disMatch = line.match(/^disallow:\s*(.*)$/i);
              if (disMatch) {
                const p = disMatch[1].trim();
                if (p) disallowedPaths.push(p);
              }
            }
          }
          sendResponse({ ok: true, found: true, disallowedPaths });
        } catch {
          sendResponse({ ok: true, found: false, disallowedPaths: [] });
        }
        return;
      }

      if (message.action === 'REVIEW_FINDER_FETCH') {
        const rawUrl = String(message.url || '').trim();
        if (!isSafeHttpUrl(rawUrl)) {
          sendResponse({ ok: false, error: 'Only public http/https URLs are supported.' });
          return;
        }
        let allowed = false;
        try {
          const h = new URL(rawUrl).hostname.toLowerCase();
          allowed =
            h === 'html.duckduckgo.com' ||
            h === 'www.bing.com' ||
            h === 'yelp.com' ||
            h.endsWith('.yelp.com') ||
            h === 'bbb.org' ||
            h === 'www.bbb.org';
        } catch {
          allowed = false;
        }
        if (!allowed) {
          sendResponse({ ok: false, error: 'Host not permitted for Review Finder.' });
          return;
        }
        const policyBlock = isBlockedByDataSaverPolicy();
        if (policyBlock) {
          sendResponse({ ok: false, blockedByDataSaver: true, error: policyBlock });
          return;
        }
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8500);
        try {
          const headers = {
            Accept: 'application/json,text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9',
          };
          if (bgDataSaver.enabled && bgDataSaver.sendSaveDataHeader) headers['Save-Data'] = 'on';
          const resp = await fetch(rawUrl, {
            method: 'GET',
            redirect: 'follow',
            headers,
            signal: controller.signal,
          });
          const reviewMaxBytes = bgDataSaver.enabled ? Math.max(48, bgDataSaver.maxHtmlKb) * 1024 : 240 * 1024;
          const text = await readResponseTextBounded(resp, reviewMaxBytes);
          const sample = text.slice(0, 20000);
          const restricted =
            resp.status === 401 ||
            resp.status === 403 ||
            resp.status === 429 ||
            resp.status === 503 ||
            (/captcha|cf-browser-verification|challenges\.cloudflare\.com|datadome|just a moment\.\.\.|verify you are human|unusual traffic|access denied|px-captcha/i.test(sample) &&
              text.length < 75000);
          sendResponse({
            ok: true,
            status: resp.status,
            finalUrl: resp.url || rawUrl,
            restricted,
            html: restricted ? '' : text,
          });
        } catch (err) {
          sendResponse({
            ok: false,
            status: 0,
            restricted: false,
            html: '',
            error: err?.message || 'Request timed out or failed.',
          });
        } finally {
          clearTimeout(timer);
        }
        return;
      }

      if (message.action === 'REVIEW_FINDER_EXTRACT_OPEN_TABS') {
        const platform = message.platform === 'bbb' ? 'bbb' : 'yelp';
        const isServiceMode = message.mode === 'service';
        const needle = String(message.businessName || '').toLowerCase().trim().split(/\s+/)[0] || '';
        try {
          const allTabs = await chrome.tabs.query({});
          const matched = allTabs
            .filter((t) => {
              if (typeof t.id !== 'number' || !t.url || !/^https?:\/\//i.test(t.url)) return false;
              const u = t.url.toLowerCase();
              const isPlat =
                platform === 'yelp'
                  ? u.includes('yelp.com/biz/') || u.includes('yelp.com/search')
                  : u.includes('bbb.org/') && (u.includes('/profile/') || u.includes('/search'));
              if (!isPlat) return false;
              if (isServiceMode || !needle || needle.length < 3) return true;
              return u.includes(needle) || String(t.title || '').toLowerCase().includes(needle);
            })
            .slice(0, 4);
          const tabs = [];
          for (const t of matched) {
            if (platform === 'bbb') {
              // BBB policy: do NOT extract review text body from tab DOM; keep link & title only
              tabs.push({ url: t.url, title: t.title || '', html: '', links: [] });
            } else {
              try {
                const injected = await chrome.scripting.executeScript({
                  target: { tabId: t.id },
                  func: () => {
                    const urlStr = String(location.href || '');
                    const scripts = Array.from(document.querySelectorAll('script[type="application/ld+json"]'))
                      .map((el) => `<script type="application/ld+json">${el.textContent || ''}</script>`)
                      .join('\n');

                    const bizLinks = Array.from(document.querySelectorAll('a[href*="/biz/"]'))
                      .map((a) => {
                        try {
                          const u = new URL(a.getAttribute('href') || '', 'https://www.yelp.com');
                          return /^\/biz\/[a-z0-9-]+/i.test(u.pathname) ? `https://www.yelp.com${u.pathname.split('/').slice(0, 3).join('/')}` : '';
                        } catch {
                          return '';
                        }
                      })
                      .filter(Boolean);

                    const domReviews = [];
                    if (urlStr.includes('/biz/')) {
                      const starEls = Array.from(document.querySelectorAll('[aria-label*="star rating"]')).slice(0, 40);
                      for (const st of starEls) {
                        const aria = st.getAttribute('aria-label') || '';
                        const rm = aria.match(/^(\d+(?:\.\d+)?)\s*star/i);
                        if (!rm) continue;
                        const rVal = Number(rm[1]);
                        if (!Number.isFinite(rVal)) continue;
                        let container = st.closest('li, [data-review-id], section > div, div[class*="review"]');
                        if (!container) container = st.parentElement?.parentElement?.parentElement || null;
                        if (!container) continue;
                        const textNodes = Array.from(container.querySelectorAll('p[class*="comment"], span[lang], p'));
                        const bestNode = textNodes.sort((a, b) => (b.textContent || '').trim().length - (a.textContent || '').trim().length)[0];
                        const text = bestNode ? (bestNode.textContent || '').trim() : '';
                        if (text.length < 15 || text.length > 10000) continue;
                        const dateMatch = (container.textContent || '').match(/\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2},\s+\d{4}\b/);
                        domReviews.push({
                          ratingRaw: rVal,
                          text,
                          date: dateMatch ? dateMatch[0] : '',
                        });
                      }
                    }

                    const domScript = domReviews.length
                      ? `<script id="rf-dom-reviews" type="application/json">${JSON.stringify(domReviews)}</script>`
                      : '';
                    return {
                      html: `<title>${document.title || ''}</title>\n${scripts}\n${domScript}`.slice(0, 450000),
                      links: Array.from(new Set(bizLinks)).slice(0, 8),
                    };
                  },
                });
                const payload = injected && injected[0] && injected[0].result ? injected[0].result : { html: '', links: [] };
                tabs.push({
                  url: t.url,
                  title: t.title || '',
                  html: typeof payload.html === 'string' ? payload.html : '',
                  links: Array.isArray(payload.links) ? payload.links : [],
                });
              } catch {
                tabs.push({ url: t.url, title: t.title || '', html: '', links: [] });
              }
            }
          }
          sendResponse({ ok: true, tabs });
        } catch (err) {
          sendResponse({ ok: false, tabs: [], error: err?.message || 'Unable to inspect open tabs.' });
        }
        return;
      }

      if (message.action === 'TRACE_REDIRECT') {
        const result = await traceRedirectChain(message.url);
        sendResponse({ ok: true, data: result });
        return;
      }

      if (message.action === 'LINKBRIDGE_RESOLVE_REDIRECT') {
        const rawUrl = String(message.url || '').trim();
        if (!rawUrl || isUnsafeHostOrScheme(rawUrl)) {
          sendResponse({ ok: false, error: 'Blocked unsafe or malformed URL.' });
          return;
        }
        const pre = extractEmbeddedRedirectTarget(rawUrl);
        if (pre.blockedUnsafeRedirect) {
          sendResponse({ ok: false, error: `Blocked unsafe redirect target: ${pre.blockedUnsafeRedirect}` });
          return;
        }
        const startTarget = pre.resolvedUrl || rawUrl;
        const trace = await traceRedirectChain(startTarget, 8);
        let finalUrl = trace.finalUrl || startTarget;
        const post = extractEmbeddedRedirectTarget(finalUrl);
        if (post.blockedUnsafeRedirect) {
          sendResponse({ ok: false, error: `Blocked unsafe redirect target: ${post.blockedUnsafeRedirect}` });
          return;
        }
        if (post.unwrapped && post.resolvedUrl) {
          finalUrl = post.resolvedUrl;
        }
        let parsedFinal;
        try {
          parsedFinal = new URL(finalUrl);
        } catch {
          sendResponse({ ok: false, error: 'Resolved redirect did not produce a valid URL.' });
          return;
        }
        if (!isOfficialLinkedInHost(parsedFinal.hostname)) {
          sendResponse({
            ok: false,
            error: `Blocked non-LinkedIn destination host: ${parsedFinal.hostname}`,
            data: { ...trace, finalUrl },
          });
          return;
        }
        sendResponse({
          ok: true,
          data: {
            ...trace,
            startUrl: rawUrl,
            finalUrl: parsedFinal.toString(),
          },
        });
        return;
      }

      if (message.action === 'LINKBRIDGE_FETCH_PROFILE_CARD') {
        const rawList = Array.isArray(message.urls)
          ? message.urls.map((u) => String(u || '').trim()).filter(Boolean)
          : message.url
          ? [String(message.url || '').trim()].filter(Boolean)
          : [];
        if (!rawList.length) {
          sendResponse({ ok: false, error: 'No LinkedIn URLs provided.' });
          return;
        }
        const targets = rawList.slice(0, 25);
        const extractMeta = (html, key) => {
          const r1 = new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]+content=["']([^"']+)["']`, 'i');
          const r2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${key}["']`, 'i');
          const m = html.match(r1) || html.match(r2);
          return m && m[1] ? decodeHtmlText(m[1]).trim() : '';
        };
        const isGenericGhostImg = (url) => {
          const l = String(url || '').toLowerCase();
          return (
            !l ||
            (l.includes('static.licdn.com') &&
              (l.includes('ghost') || l.includes('aero-v1') || l.includes('sc/h/'))) ||
            l.includes('linkedin-logo') ||
            l.endsWith('.svg')
          );
        };
        const extractAvatarFromHtml = (html) => {
          const candidates = [
            extractMeta(html, 'og:image'),
            extractMeta(html, 'twitter:image'),
            (html.match(/"image"\s*:\s*\{[^}]*"contentUrl"\s*:\s*"(https:[^"]+)"/i) || [])[1] || '',
            (html.match(/<img[^>]+(?:top-card-layout__entity-image|pv-top-card-profile-picture__image|artdeco-entity-image)[^>]+(?:data-delayed-url|src)=["'](https:[^"']+)["']/i) || [])[1] || '',
            (html.match(/https:\/\/media\.licdn\.com\/dms\/image\/[^"'\s<>)]+/i) || [])[0] || '',
          ];
          for (const raw of candidates) {
            if (!raw) continue;
            const decoded = decodeHtmlText(raw).replace(/\\u002F/gi, '/').replace(/^http:\/\//i, 'https://').trim();
            if (/^https:\/\//i.test(decoded) && !isGenericGhostImg(decoded)) {
              return decoded;
            }
          }
          return '';
        };
        const fetchAvatarAsDataUrl = async (imgUrl) => {
          if (!imgUrl || !/^https:\/\//i.test(imgUrl) || isUnsafeHostOrScheme(imgUrl)) return '';
          try {
            const u = new URL(imgUrl);
            const h = u.hostname.toLowerCase();
            const allowed =
              h === 'licdn.com' ||
              h.endsWith('.licdn.com') ||
              h === 'bing.net' ||
              h.endsWith('.bing.net') ||
              h === 'bing.com' ||
              h.endsWith('.bing.com') ||
              h === 'duckduckgo.com' ||
              h.endsWith('.duckduckgo.com');
            if (!allowed) return '';
            const res = await extFetchTimed(imgUrl, { method: 'GET', headers: { Accept: 'image/*,*/*;q=0.8' } }, 5500);
            if (!res.ok) {
              try { await res.body?.cancel?.(); } catch { /* ignore */ }
              return '';
            }
            const ctype = (res.headers.get('content-type') || 'image/jpeg').split(';')[0].trim().toLowerCase();
            if (!ctype.startsWith('image/')) {
              try { await res.body?.cancel?.(); } catch { /* ignore */ }
              return '';
            }
            const maxAvatarBytes = 180 * 1024;
            const declared = Number(res.headers.get('content-length') || 0);
            if (Number.isFinite(declared) && declared > maxAvatarBytes) {
              try { await res.body?.cancel?.(); } catch { /* ignore */ }
              return '';
            }
            let bytes = null;
            if (res.body?.getReader) {
              const reader = res.body.getReader();
              const chunks = [];
              let total = 0;
              try {
                while (true) {
                  const { value, done } = await reader.read();
                  if (done) break;
                  if (value && value.byteLength) {
                    total += value.byteLength;
                    if (total > maxAvatarBytes) {
                      try { await reader.cancel(); } catch { /* ignore */ }
                      return '';
                    }
                    chunks.push(value);
                  }
                }
                bytes = new Uint8Array(total);
                let offset = 0;
                for (const c of chunks) {
                  bytes.set(c, offset);
                  offset += c.byteLength;
                }
              } finally {
                try { reader.releaseLock(); } catch { /* ignore */ }
              }
            } else {
              const ab = await res.arrayBuffer();
              if (!ab || ab.byteLength === 0 || ab.byteLength > maxAvatarBytes) return '';
              bytes = new Uint8Array(ab);
            }
            if (!bytes || bytes.byteLength === 0 || bytes.byteLength > maxAvatarBytes) return '';
            let bin = '';
            const chunk = 0x8000;
            for (let i = 0; i < bytes.length; i += chunk) {
              bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
            }
            return `data:${ctype};base64,${btoa(bin)}`;
          } catch {
            return '';
          }
        };

        const fetchOneCard = async (rawTarget) => {
          const cachedCard = LINKBRIDGE_CARD_CACHE.get(rawTarget);
          if (cachedCard && Date.now() - cachedCard.ts < 300000) {
            return cachedCard.data;
          }
          let resolved = rawTarget;
          const initialParsed = processSingleLinkedInInput(rawTarget);
          if (initialParsed.needsNetworkRedirectResolution && !isUnsafeHostOrScheme(rawTarget)) {
            try {
              const tr = await traceRedirectChain(rawTarget, 6);
              if (tr?.finalUrl) resolved = tr.finalUrl;
            } catch {
              // ignore
            }
          }
          const canonical = processSingleLinkedInInput(resolved);
          const targetUrl = canonical.valid && canonical.cleanUrl ? canonical.cleanUrl : resolved;
          if (!canonical.valid || !targetUrl || isUnsafeHostOrScheme(targetUrl) || canonical.urlType === 'LinkedIn Home') {
            return { inputUrl: rawTarget, finalUrl: '', profileLoaded: false, exists: 'not_found' };
          }
          const cachedTargetCard = LINKBRIDGE_CARD_CACHE.get(targetUrl);
          if (cachedTargetCard && Date.now() - cachedTargetCard.ts < 300000) {
            return { ...cachedTargetCard.data, inputUrl: rawTarget };
          }

          let html = '';
          let explicitlyNotFound = false;
          try {
            const r = await extFetchTimed(
              targetUrl,
              {
                method: 'GET',
                redirect: 'follow',
                credentials: 'include',
                headers: { Accept: 'text/html,application/xhtml+xml,*/*;q=0.8', 'Accept-Language': 'en-US,en;q=0.9' },
              },
              7000
            );
            const finalPath = (() => {
              try {
                return new URL(r.url || targetUrl).pathname.toLowerCase();
              } catch {
                return '';
              }
            })();
            if (r.status === 404 || r.status === 410 || finalPath.startsWith('/404')) {
              explicitlyNotFound = true;
              try { await r.body?.cancel?.(); } catch { /* ignore */ }
            } else if (r.ok) {
              const txt = await readResponseTextBounded(r, 260 * 1024);
              if (/this page doesn.?t exist|page not found|profile (?:is )?unavailable|status 404/i.test(txt)) {
                explicitlyNotFound = true;
              } else if (txt.includes('og:title') || txt.includes('<title')) {
                html = txt;
              }
            } else {
              try { await r.body?.cancel?.(); } catch { /* ignore */ }
            }
          } catch {
            // ignore
          }

          if (explicitlyNotFound) {
            return { inputUrl: rawTarget, finalUrl: '', profileLoaded: false, exists: 'not_found' };
          }

          const handleMatch = targetUrl.match(/linkedin\.com\/(?:in|company|school)\/([^/?#]+)/i);
          const slug = handleMatch ? decodeURIComponent(handleMatch[1]).toLowerCase() : '';

          if (!html) {
            let foundDisplayName = '';
            let foundHeadline = '';
            let foundImg = '';

            try {
              const q = slug ? `site:linkedin.com "${slug}"` : targetUrl;
              const bing = await extFetchTimed(`https://www.bing.com/search?q=${encodeURIComponent(q)}`, {}, 5500);
              if (bing.ok) {
                const bHtml = await readResponseTextBounded(bing, 180 * 1024);
                if (!slug || bHtml.toLowerCase().includes(slug.toLowerCase())) {
                  const titleM = bHtml.match(/<li class="b_algo"[\s\S]*?<h2[^>]*><a[^>]*>([\s\S]*?)<\/a>/i);
                  const snipM = bHtml.match(/<li class="b_algo"[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i);
                  const imgM = bHtml.match(/https:\/\/(?:tse\d+\.mm\.bing\.net\/th|media\.licdn\.com\/dms\/image)[^"'\s<>)]+/i);
                  const tClean = titleM ? stripAllTags(decodeHtmlText(titleM[1])).replace(/\s*[|\-–—]\s*LinkedIn.*$/i, '').trim() : '';
                  const sClean = snipM ? stripAllTags(decodeHtmlText(snipM[1])).trim() : '';
                  if (tClean && !/^(linkedin|sign in|log in)/i.test(tClean)) {
                    const sep = tClean.match(/^(.+?)\s+[-–—]\s+(.+)$/);
                    foundDisplayName = sep ? sep[1].trim() : tClean;
                    foundHeadline = sep ? sep[2].trim() : sClean.slice(0, 180);
                  }
                  if (imgM?.[0]) foundImg = decodeHtmlText(imgM[0]);
                }
              }
            } catch {
              // ignore
            }

            if (!foundDisplayName) {
              try {
                const q = slug ? `"linkedin.com/in/${slug}" OR "${targetUrl}"` : targetUrl;
                const ddg = await extFetchTimed(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`, {}, 5500);
                if (ddg.ok) {
                  const ddgHtml = await readResponseTextBounded(ddg, 160 * 1024);
                  if (!slug || ddgHtml.toLowerCase().includes(slug.toLowerCase())) {
                    const titleM = ddgHtml.match(/class="result__a"[^>]*>([\s\S]*?)<\/a>/i);
                    const snipM = ddgHtml.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/a>/i);
                    const tClean = titleM ? stripAllTags(decodeHtmlText(titleM[1])).replace(/\s*[|\-–—]\s*LinkedIn.*$/i, '').trim() : '';
                    const sClean = snipM ? stripAllTags(decodeHtmlText(snipM[1])).trim() : '';
                    if (tClean && !/^(linkedin|sign in|log in)/i.test(tClean)) {
                      const sep = tClean.match(/^(.+?)\s+[-–—]\s+(.+)$/);
                      foundDisplayName = sep ? sep[1].trim() : tClean;
                      foundHeadline = sep ? sep[2].trim() : sClean.slice(0, 180);
                    }
                  }
                }
              } catch {
                // ignore
              }
            }

            if (foundDisplayName) {
              const dataUri = foundImg ? await fetchAvatarAsDataUrl(foundImg) : '';
              const cardData = {
                inputUrl: rawTarget,
                finalUrl: targetUrl,
                displayName: foundDisplayName,
                headline: foundHeadline,
                location: '',
                avatarUrl: dataUri || foundImg,
                profileLoaded: true,
                exists: 'working',
              };
              return cardData;
            }

            return { inputUrl: rawTarget, finalUrl: '', profileLoaded: false, exists: 'not_found' };
          }

          const rawOgTitle =
            extractMeta(html, 'og:title') ||
            decodeHtmlText((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '');
          const cleanTitle = rawOgTitle
            .replace(/\s*[|\-–—]\s*LinkedIn.*$/i, '')
            .replace(/\s*\(\d+\)\s*$/, '')
            .trim();
          if (!cleanTitle || /^(linkedin|sign in|log in|join linkedin|authwall|security|page not found|profile unavailable)/i.test(cleanTitle)) {
            return { inputUrl: rawTarget, finalUrl: '', profileLoaded: false, exists: 'not_found' };
          }
          let displayName = cleanTitle;
          let headline = '';
          const sepMatch = cleanTitle.match(/^(.+?)\s+[-–—]\s+(.+)$/);
          if (sepMatch) {
            displayName = sepMatch[1].trim();
            headline = sepMatch[2].trim();
          }
          const ogDesc = extractMeta(html, 'og:description') || extractMeta(html, 'description');
          let location = '';
          if (ogDesc) {
            const locMatch = ogDesc.match(/(?:·|\|)\s*Location:\s*([^·|]+)/i);
            if (locMatch && locMatch[1]) location = locMatch[1].trim();
            const bioPart = ogDesc.split(/\s*(?:·|\|)\s*(?:Experience|Education|Location|Connections):/i)[0]?.trim() || '';
            if (bioPart && !/^(view .* profile on linkedin)/i.test(bioPart) && (!headline || bioPart.length > headline.length)) {
              headline = bioPart.slice(0, 180);
            }
          }
          const rawAvatarUrl = extractAvatarFromHtml(html);
          const dataAvatar = rawAvatarUrl ? await fetchAvatarAsDataUrl(rawAvatarUrl) : '';
          const cardData = {
            inputUrl: rawTarget,
            finalUrl: targetUrl,
            displayName,
            headline,
            location,
            avatarUrl: dataAvatar || rawAvatarUrl,
            profileLoaded: true,
            exists: 'working',
          };
          return cardData;
        };
        const profiles = await Promise.all(targets.map((u) => fetchOneCard(u)));
        sendResponse({ ok: true, profiles });
        return;
      }

      if (message.action === 'CHECK_URL_STATUS') {
        const result = await checkSingleUrl(message.url);
        sendResponse({ ok: true, data: result });
        return;
      }

      if (message.action === 'DNS_LOOKUP') {
        const domain = String(message.domain || '').trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
        if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain)) {
          sendResponse({ ok: false, error: 'Please enter a valid domain name (e.g., example.com).' });
          return;
        }
        const types = ['A', 'AAAA', 'MX', 'TXT', 'NS'];
        const records = {};
        await Promise.all(
          types.map(async (type) => {
            try {
              const r = await fetch(`https://dns.google/resolve?name=${encodeURIComponent(domain)}&type=${type}`);
              const j = await r.json();
              records[type] = Array.isArray(j.Answer) ? j.Answer : [];
            } catch {
              records[type] = [];
            }
          })
        );
        let rdap = null;
        try {
          const rdapRes = await fetch(`https://rdap.org/domain/${encodeURIComponent(domain)}`);
          if (rdapRes.ok) {
            const rawRdap = await rdapRes.json();
            rdap = {
              ldhName: rawRdap.ldhName || domain,
              status: rawRdap.status || [],
              events: rawRdap.events || [],
              nameservers: (rawRdap.nameservers || []).map((n) => n.ldhName).filter(Boolean),
            };
          }
        } catch {
          rdap = null;
        }
        sendResponse({ ok: true, data: { domain, records, rdap } });
        return;
      }

      if (message.action === 'FIND_BUSINESS_WEBSITES') {
        const businessName = String(message.businessName || '').trim();
        const phone = String(message.phone || '').trim();
        const cands = Array.isArray(message.candidates) ? message.candidates : [];
        const deepRetry = Boolean(message.deepRetry);
        if (!businessName && !phone && cands.length === 0) {
          sendResponse({ ok: false, error: 'Enter a business name, phone number, or provide candidate website URLs.' });
          return;
        }
        const results = await findRealBusinessWebsites(businessName, cands, phone, deepRetry);
        sendResponse({ ok: true, results });
        return;
      }

      if (message.action === 'ANALYZE_WEBSITE') {
        const rawTarget = /^https?:\/\//i.test(String(message.url || '').trim())
          ? String(message.url || '').trim()
          : `https://${String(message.url || '').trim()}`;
        if (!isSafeHttpUrl(rawTarget)) {
          sendResponse({ ok: false, error: 'Please provide a valid public http:// or https:// URL.' });
          return;
        }
        const competitorUrls = Array.isArray(message.competitors)
          ? message.competitors
              .map((u) => (/^https?:\/\//i.test(String(u || '').trim()) ? String(u || '').trim() : `https://${String(u || '').trim()}`))
              .filter((u) => isSafeHttpUrl(u) && u !== rawTarget)
              .slice(0, 3)
          : [];

        const started = Date.now();
        const resp = await extFetchTimed(rawTarget, { method: 'GET', redirect: 'follow' }, 12000);
        const html = await readResponseTextBounded(resp, 700 * 1024);
        const latencyMs = Date.now() - started;
        const finalUrl = resp.url || rawTarget;
        const headerMap = {};
        resp.headers.forEach((v, k) => { headerMap[k.toLowerCase()] = v; });
        headerMap.poweredBy = headerMap['x-powered-by'] || '';
        headerMap.cfRay = headerMap['cf-ray'] || '';
        headerMap.vercelId = headerMap['x-vercel-id'] || '';

        const domainHost = new URL(finalUrl).hostname.toLowerCase().replace(/^www\./, '');
        const dnsTypes = ['A', 'AAAA', 'MX', 'TXT', 'NS', 'CNAME'];
        const dnsRecords = {};
        await Promise.all(
          dnsTypes.map(async (t) => {
            try {
              const dr = await extFetchTimed(`https://dns.google/resolve?name=${encodeURIComponent(domainHost)}&type=${t}`, {}, 4500);
              const dj = await dr.json();
              dnsRecords[t] = Array.isArray(dj.Answer) ? dj.Answer : [];
            } catch {
              dnsRecords[t] = [];
            }
          })
        );

        const firstIp = dnsRecords.A?.[0]?.data || '';
        const [rdapDomain, ipInfo] = await Promise.all([
          (async () => {
            try {
              const rr = await extFetchTimed(`https://rdap.org/domain/${encodeURIComponent(domainHost)}`, {}, 4500);
              if (!rr.ok) return null;
              const j = await rr.json();
              let registrar = '';
              const regEnt = (j.entities || []).find((e) => e.roles?.includes('registrar'));
              if (regEnt && Array.isArray(regEnt.vcardArray) && Array.isArray(regEnt.vcardArray[1])) {
                const fn = regEnt.vcardArray[1].find((f) => f[0] === 'fn');
                if (fn && typeof fn[3] === 'string') registrar = fn[3];
              }
              const created = (j.events || []).find((e) => e.eventAction === 'registration')?.eventDate || '';
              const expires = (j.events || []).find((e) => e.eventAction === 'expiration')?.eventDate || '';
              return {
                registrar: registrar || undefined,
                createdDate: created ? new Date(created).toLocaleDateString() : '',
                expiresDate: expires ? new Date(expires).toLocaleDateString() : '',
                nameservers: (j.nameservers || []).map((n) => n.ldhName).filter(Boolean),
              };
            } catch {
              return null;
            }
          })(),
          (async () => {
            if (!firstIp) return null;
            try {
              const ir = await extFetchTimed(`https://rdap.org/ip/${encodeURIComponent(firstIp)}`, {}, 4500);
              if (!ir.ok) return { ipAddress: firstIp, asnOrg: '', networkName: '', country: '' };
              const ij = await ir.json();
              let org = '';
              for (const ent of ij.entities || []) {
                if (Array.isArray(ent.vcardArray) && Array.isArray(ent.vcardArray[1])) {
                  const fn = ent.vcardArray[1].find((f) => f[0] === 'fn');
                  if (fn && typeof fn[3] === 'string') { org = fn[3]; break; }
                }
              }
              return { ipAddress: firstIp, asnOrg: org || ij.name || '', networkName: ij.name || '', country: ij.country || '' };
            } catch {
              return { ipAddress: firstIp, asnOrg: '', networkName: '', country: '' };
            }
          })(),
        ]);

        const pageUrls = new Set();
        for (const m of html.matchAll(/<a\b[^>]*\bhref=["']([^"'#]+)["']/gi)) {
          try {
            const abs = new URL(m[1].trim(), finalUrl).toString();
            if (isSafeHttpUrl(abs) && !/\.(jpg|jpeg|png|gif|svg|webp|pdf|zip)$/i.test(abs)) pageUrls.add(abs);
          } catch { /* ignore */ }
          if (pageUrls.size >= 15) break;
        }
        const brokenLinkProbes = await Promise.all(
          Array.from(pageUrls).map(async (u) => {
            try {
              let pr = await extFetchTimed(u, { method: 'HEAD', redirect: 'follow' }, 5000);
              if (pr.status === 405 || pr.status === 403 || pr.status === 400) {
                pr = await extFetchTimed(u, { method: 'GET', redirect: 'follow' }, 5000);
                try { await pr.body?.cancel?.(); } catch { /* ignore */ }
              }
              const ok = pr.status >= 200 && pr.status < 400;
              return { url: u, status: pr.status, ok, note: ok ? `HTTP ${pr.status}` : `Broken (HTTP ${pr.status})` };
            } catch {
              return { url: u, status: 0, ok: false, note: 'Unreachable / Timeout' };
            }
          })
        );

        const competitors = await Promise.all(
          competitorUrls.map(async (compUrl) => {
            const cStart = Date.now();
            try {
              const cr = await extFetchTimed(compUrl, { method: 'GET', redirect: 'follow' }, 8000);
              const cHtml = await readResponseTextBounded(cr, 380 * 1024);
              const cHeaders = {};
              cr.headers.forEach((v, k) => { cHeaders[k.toLowerCase()] = v; });
              return computeQuickSiteMetrics({
                url: compUrl,
                finalUrl: cr.url || compUrl,
                status: cr.status,
                latencyMs: Date.now() - cStart,
                html: cHtml,
                headers: cHeaders,
              });
            } catch (e) {
              return {
                url: compUrl,
                domain: extRootHost(compUrl),
                reachable: false,
                status: 0,
                latencyMs: Date.now() - cStart,
                overallScore: 0,
                seoScore: 0,
                securityScore: 0,
                mobileScore: 0,
                performanceScore: 0,
                techCount: 0,
                title: 'Unreachable',
                error: e?.message || 'Timeout',
              };
            }
          })
        );

        const report = buildWebsiteAnalysisReport({
          targetUrl: rawTarget,
          finalUrl,
          status: resp.status,
          latencyMs,
          html,
          byteLength: new TextEncoder().encode(html).length,
          headers: headerMap,
          dnsRecords,
          rdapDomain,
          ipInfo,
          sslInfo: finalUrl.startsWith('https://')
            ? { httpsEnabled: true, valid: resp.status > 0, issuer: 'Verified via Extension HTTPS Fetch', subject: domainHost, validFrom: '', validTo: '', daysRemaining: null, protocol: 'HTTPS/TLS' }
            : null,
          brokenLinkProbes,
          competitors,
        });
        sendResponse({ ok: true, report });
        return;
      }

      if (message.action === 'CRAWL_BUSINESS_DETAILS') {
        const rawInputStr = String(message.url || '');
        const extractedUrl = extractUrlFromMessyInput(rawInputStr);
        const fallbackTrim = rawInputStr.trim();
        const rawUrl = extractedUrl || (/^https?:\/\//i.test(fallbackTrim) ? fallbackTrim : (fallbackTrim ? `https://${fallbackTrim}` : ''));
        const mode = message.mode === 'contacts' ? 'contacts' : 'collector';
        if (!rawUrl || !isSafeHttpUrl(rawUrl)) {
          sendResponse({ ok: false, error: 'Please provide a valid public http:// or https:// website URL or Google Maps Business URL.' });
          return;
        }

        const warnings = [];
        const detected = detectBusinessInputType(rawUrl);
        const isGoogleMaps = detected.type === 'google-maps' || detected.type === 'google-maps-short';
        let websiteToCrawl = isGoogleMaps ? '' : rawUrl;
        let resolvedMapsUrl = isGoogleMaps ? detected.normalizedUrl : '';
        let mapsData = null;

        if (isGoogleMaps) {
          try {
            const st = await chrome.storage.local.get([STORAGE_KEYS.SETTINGS, STORAGE_KEYS.SECRETS]);
            const googleMapsApiKey = String(
              st?.[STORAGE_KEYS.SECRETS]?.googleMapsApiKey || st?.[STORAGE_KEYS.SETTINGS]?.googleMapsApiKey || ''
            ).trim();
            mapsData = await runBusinessInfoExtraction(rawUrl, googleMapsApiKey);
            resolvedMapsUrl = mapsData?.inputUrl || detected.normalizedUrl;
            const candidateSite = mapsData?.fields?.officialWebsite?.found ? mapsData.fields.officialWebsite.value : '';
            if (candidateSite && isSafeHttpUrl(candidateSite)) {
              websiteToCrawl = candidateSite;
            }
            if (Array.isArray(mapsData?.warnings) && mapsData.warnings.length) {
              warnings.push(...mapsData.warnings);
            }
          } catch (mErr) {
            warnings.push(`Google Maps lookup note: ${mErr?.message || 'partial data'}`);
          }
        }

        const pages = [];
        let primaryFinalUrl = websiteToCrawl;
        let originBlockedOrEmpty = false;
        let resolvedDisallowed = [];

        const crawlSiteExt = async (startUrl) => {
          let origin = '';
          try {
            origin = new URL(startUrl).origin;
          } catch {
            origin = '';
          }
          const disallowed = origin ? await fetchRobotsDisallow(origin) : [];
          if (pages.length === 0) resolvedDisallowed = disallowed;
          const queue = [startUrl];
          try {
            const uSite = new URL(startUrl);
            if (uSite.pathname && uSite.pathname !== '/') {
              queue.push(`${uSite.origin}/`);
            }
          } catch { /* ignore */ }
          const visited = new Set();

          for (let i = 0; i < queue.length && pages.length < 7; i++) {
            const target = queue[i];
            if (visited.has(target) || !isSafeHttpUrl(target)) continue;
            visited.add(target);
            try {
              if (isDisallowedByRobots(new URL(target).pathname, disallowed)) {
                warnings.push(`Skipped ${target} (robots.txt disallow)`);
                continue;
              }
            } catch { /* ignore */ }
            try {
              const resp = await extFetchTimed(target, { method: 'GET', redirect: 'follow' }, i === 0 ? 30000 : 15000);
              const fUrl = resp.url || target;
              if (!isSafeHttpUrl(fUrl)) continue;
              if (resp.status >= 400) {
                if (i === 0) {
                  originBlockedOrEmpty = true;
                  warnings.push(`Target URL returned HTTP ${resp.status}.`);
                }
                continue;
              }
              const ct = resp.headers.get('content-type') || '';
              if (!ct.includes('text/html') && !ct.includes('application/xhtml')) {
                try { await resp.body?.cancel?.(); } catch { /* ignore */ }
                continue;
              }
              const html = await readResponseTextBounded(resp, 520 * 1024);
              if (
                /(?:<title>\s*Just a moment\.\.\.\s*<\/title>|cf-browser-verification|challenges\.cloudflare\.com|captcha-delivery)/i.test(html) &&
                html.length < 45000
              ) {
                if (i === 0) {
                  originBlockedOrEmpty = true;
                  warnings.push('Target URL showed anti-bot challenge; switching to live browser tab & public registry.');
                }
                continue;
              }
              if (pages.length === 0) primaryFinalUrl = fUrl;
              pages.push({ url: fUrl, html });
              if (pages.length <= 2) {
                for (const c of extractCrawlerCandidateLinks(html, fUrl)) {
                  if (!visited.has(c) && !queue.includes(c)) queue.push(c);
                }
                if (origin) {
                  for (const sub of ['/contact', '/about', '/team', '/leadership', '/contact-us', '/about-us']) {
                    const candSub = `${origin}${sub}`;
                    if (!visited.has(candSub) && !queue.includes(candSub)) queue.push(candSub);
                  }
                }
              }
            } catch (err) {
              if (i === 0) {
                originBlockedOrEmpty = true;
                warnings.push(`Could not reach ${target}: ${err?.message || 'Timeout'}`);
              }
            }
          }
        };

        if (websiteToCrawl && isSafeHttpUrl(websiteToCrawl)) {
          await crawlSiteExt(websiteToCrawl);

          // Live Chrome Tab DOM fallback if static fetch got Cloudflare/403/empty SPA shell and robots.txt allows
          const firstPlainLen = pages[0]
            ? pages[0].html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>/gi, ' ').trim().length
            : 0;
          if ((pages.length === 0 || originBlockedOrEmpty || firstPlainLen < 80) && !isDisallowedByRobots(new URL(websiteToCrawl).pathname, resolvedDisallowed)) {
            let tempTabId = null;
            try {
              const tab = await chrome.tabs.create({ url: websiteToCrawl, active: false });
              tempTabId = tab.id;
              await new Promise((resolve) => {
                let done = false;
                const timer = setTimeout(() => {
                  if (done) return;
                  done = true;
                  chrome.tabs.onUpdated.removeListener(listener);
                  resolve();
                }, 10000);
                const listener = (tid, info) => {
                  if (tid === tempTabId && info.status === 'complete') {
                    if (done) return;
                    done = true;
                    clearTimeout(timer);
                    chrome.tabs.onUpdated.removeListener(listener);
                    resolve();
                  }
                };
                chrome.tabs.onUpdated.addListener(listener);
              });

              const pollDeadline = Date.now() + 12000;
              let captured = null;
              while (Date.now() < pollDeadline) {
                const execRes = await chrome.scripting.executeScript({
                  target: { tabId: tempTabId },
                  func: () => {
                    const titleText = document.title || '';
                    const bodyLen = (document.body?.innerText || '').trim().length;
                    const htmlLen = document.documentElement ? document.documentElement.outerHTML.length : 0;
                    const isChallenge = /Just a moment|cf-browser-verification|Attention Required|Verify you are human/i.test(titleText) || (bodyLen < 120 && /challenges\.cloudflare\.com/i.test(document.documentElement?.innerHTML || ''));
                    return {
                      html: document.documentElement ? document.documentElement.outerHTML.slice(0, 6000000) : '',
                      finalUrl: location.href,
                      bodyLen,
                      htmlLen,
                      isChallenge,
                    };
                  },
                });
                const snap = execRes?.[0]?.result;
                if (snap && snap.html && !snap.isChallenge && snap.bodyLen > 100) {
                  captured = snap;
                  break;
                }
                await new Promise((r) => setTimeout(r, 750));
              }

              if (captured?.html && isSafeHttpUrl(captured.finalUrl)) {
                primaryFinalUrl = captured.finalUrl;
                pages.unshift({ url: captured.finalUrl, html: captured.html });
                originBlockedOrEmpty = false;
                // Also queue discovered internal links from rendered DOM if we had 0 pages
                const extraCands = extractCrawlerCandidateLinks(captured.html, captured.finalUrl).slice(0, 4);
                for (const ec of extraCands) {
                  try {
                    const r = await extFetchTimed(ec, { method: 'GET', redirect: 'follow' }, 10000);
                    if (r.ok) {
                      const eh = await readResponseTextBounded(r, 420 * 1024);
                      if (eh && !/Just a moment/i.test(eh)) pages.push({ url: r.url || ec, html: eh });
                    } else {
                      try { await r.body?.cancel?.(); } catch { /* ignore */ }
                    }
                  } catch { /* ignore */ }
                }
              }
            } catch {
              // ignore tab fallback failure
            } finally {
              if (tempTabId !== null) {
                try { await chrome.tabs.remove(tempTabId); } catch { /* ignore */ }
              }
            }
          }
        }

        // Public Google Maps / OSM Registry fallback if origin still blocked or sparse
        let fallbackMapsMatch = null;
        let fallbackMapsUrl = '';
        let fallbackOsmAddress = '';
        let fallbackOsmPhone = '';
        let fallbackDiscoveredSite = '';

        if (!isGoogleMaps && (pages.length === 0 || originBlockedOrEmpty)) {
          const slugQuery = deriveExtBusinessNameSlugFromUrl(rawUrl);
          if (slugQuery) {
            await Promise.all([
              (async () => {
                try {
                  const tbmUrls = [
                    `https://www.google.com/search?tbm=map&hl=en&gl=us&q=${encodeURIComponent(slugQuery)}&pb=!4m12!1m3!1d20000000!2d-98.5795!3d39.8283!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!7i20!10b1`,
                    `https://www.google.com/search?tbm=map&hl=en&gl=us&q=${encodeURIComponent(slugQuery)}`,
                  ];
                  for (const tbmUrl of tbmUrls) {
                    const tbmRes = await extFetchTimed(tbmUrl, { method: 'GET' }, 9000);
                    if (!tbmRes.ok) continue;
                    const tbmJson = parseGoogleMapsXssiJson(await readResponseTextBounded(tbmRes, 360 * 1024));
                    const places = tbmJson ? extractPlacesFromMapsJson(tbmJson) : [];
                    if (!places.length) continue;
                    const best = pickBestMapsPlaceMatch(places, slugQuery, undefined, undefined);
                    if (best) {
                      fallbackMapsMatch = best;
                      fallbackMapsUrl = best.placeId
                        ? `https://www.google.com/maps/place/?q=place_id:${encodeURIComponent(best.placeId)}`
                        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(best.name || slugQuery)}`;
                      break;
                    }
                  }
                } catch { /* ignore */ }
              })(),
              (async () => {
                try {
                  const nUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(slugQuery)}&format=json&addressdetails=1&extratags=1&limit=3`;
                  const nRes = await extFetchTimed(nUrl, { headers: { 'User-Agent': EXT_DISCOVERY_UA } }, 5000);
                  if (nRes.ok) {
                    const items = await nRes.json();
                    const toks = extTokenize(slugQuery);
                    const matched = Array.isArray(items)
                      ? items.find((it) => {
                          const hay = `${it.name || ''} ${it.display_name || ''}`.toLowerCase();
                          return toks.length === 0 || toks.some((t) => hay.includes(t));
                        })
                      : null;
                    if (matched) {
                      fallbackOsmAddress = sanitizePureAddress(matched.display_name || '');
                      fallbackOsmPhone = matched.extratags?.phone || matched.extratags?.['contact:phone'] || '';
                      const web = matched.extratags?.website || matched.extratags?.['contact:website'] || '';
                      if (web && isSafeHttpUrl(web)) fallbackDiscoveredSite = web;
                    }
                  }
                } catch { /* ignore */ }
              })(),
            ]);

            const recoveredWebsite = (fallbackMapsMatch?.website && isSafeHttpUrl(fallbackMapsMatch.website) ? fallbackMapsMatch.website : '') || fallbackDiscoveredSite;
            if (recoveredWebsite && isSafeHttpUrl(recoveredWebsite)) {
              try {
                if (new URL(recoveredWebsite).hostname !== new URL(rawUrl).hostname) {
                  websiteToCrawl = recoveredWebsite;
                  await crawlSiteExt(recoveredWebsite);
                }
              } catch { /* ignore */ }
            }
          }
        }

        if (mode === 'contacts') {
          const report = parseBusinessContactResearchFromPages(pages, primaryFinalUrl || rawUrl, warnings);
          if (report.fields.fullAddress) {
            report.fields.fullAddress = sanitizePureAddress(report.fields.fullAddress) || 'Not Found';
          }
          if (fallbackMapsMatch) {
            if (report.fields.companyName === 'Not Found' && fallbackMapsMatch.name) report.fields.companyName = fallbackMapsMatch.name;
            if (report.fields.phoneNumber === 'Not Found' && fallbackMapsMatch.phone) report.fields.phoneNumber = fallbackMapsMatch.phone;
            if (report.fields.fullAddress === 'Not Found' && fallbackMapsMatch.address) report.fields.fullAddress = sanitizePureAddress(fallbackMapsMatch.address) || 'Not Found';
            if (report.fields.officialWebsite === 'Not Found' && fallbackMapsMatch.website) report.fields.officialWebsite = fallbackMapsMatch.website;
          }
          sendResponse({ ok: true, report });
          return;
        }

        const report = parseBusinessCollectorFromPages(pages, primaryFinalUrl || '', warnings);
        report.inputUrl = rawUrl;

        if (isGoogleMaps) {
          if (resolvedMapsUrl) {
            report.fields.googleMapsLocation = resolvedMapsUrl;
          }
          if (mapsData?.fields) {
            const mf = mapsData.fields;
            const pick = (cur, nextField, preferVerified = false) => {
              if (!nextField?.found || !nextField.value) return cur;
              if (!cur || cur === 'Not Found') return nextField.value;
              if (preferVerified && nextField.verified && cur.length > 55) return nextField.value;
              return cur;
            };
            report.fields.companyName = pick(report.fields.companyName, mf.companyName, true);
            const cleanAddr = mf.businessAddress?.found ? sanitizePureAddress(mf.businessAddress.value) : '';
            if (cleanAddr) {
              report.fields.fullAddress = pick(report.fields.fullAddress, { ...mf.businessAddress, value: cleanAddr }, true);
            }
            report.fields.phoneNumber = pick(report.fields.phoneNumber, mf.phoneNumber, true);
            report.fields.publicBusinessEmail = pick(report.fields.publicBusinessEmail, mf.businessEmail);
            report.fields.personalEmail = pick(report.fields.personalEmail, mf.professionalEmail);
            report.fields.linkedInCompanyPage = pick(report.fields.linkedInCompanyPage, mf.businessLinkedIn);
            report.fields.personalLinkedIn = pick(report.fields.personalLinkedIn, mf.professionalLinkedIn);
            report.fields.facebookPage = pick(report.fields.facebookPage, mf.facebook);
            report.fields.instagramProfile = pick(report.fields.instagramProfile, mf.instagram);
            report.fields.twitterXProfile = pick(report.fields.twitterXProfile, mf.twitterX);
          }
          if (!websiteToCrawl) {
            report.fields.officialWebsite = 'Not Found';
          }
        } else if (fallbackMapsMatch || fallbackOsmAddress || fallbackOsmPhone) {
          if (fallbackMapsMatch) {
            if (report.fields.companyName === 'Not Found' && fallbackMapsMatch.name) report.fields.companyName = fallbackMapsMatch.name;
            const cleanAddr = sanitizePureAddress(fallbackMapsMatch.address || '');
            if (cleanAddr && (report.fields.fullAddress === 'Not Found' || report.fields.fullAddress.length > 65)) {
              report.fields.fullAddress = cleanAddr;
            }
            if (fallbackMapsMatch.phone && report.fields.phoneNumber === 'Not Found') report.fields.phoneNumber = fallbackMapsMatch.phone;
            if (fallbackMapsMatch.website && (report.fields.officialWebsite === 'Not Found' || originBlockedOrEmpty)) {
              report.fields.officialWebsite = fallbackMapsMatch.website;
            }
            if (fallbackMapsUrl && report.fields.googleMapsLocation === 'Not Found') {
              report.fields.googleMapsLocation = fallbackMapsUrl;
            }
          }
          if (report.fields.fullAddress === 'Not Found' && fallbackOsmAddress) report.fields.fullAddress = fallbackOsmAddress;
          if (report.fields.phoneNumber === 'Not Found' && fallbackOsmPhone) report.fields.phoneNumber = fallbackOsmPhone;
        }

        if (report.fields.fullAddress && report.fields.fullAddress !== 'Not Found') {
          report.fields.fullAddress = sanitizePureAddress(report.fields.fullAddress) || 'Not Found';
        }

        if (/google\.[^/]+\/maps|maps\.app\.goo\.gl|g\.page/i.test(report.fields.officialWebsite || '')) {
          report.fields.officialWebsite = 'Not Found';
        }

        sendResponse({ ok: true, report });
        return;
      }

      if (message.action === 'HUNTER_ANALYZE_DIRECTORY_PAGE') {
        const extractedIn = extractUrlFromMessyInput(String(message.url || '')) || String(message.url || '').trim();
        const rawUrl = /^https?:\/\//i.test(extractedIn) ? extractedIn : `https://${extractedIn}`;
        if (!isSafeHttpUrl(rawUrl)) {
          sendResponse({ ok: false, failed: true, pageUrl: rawUrl, reason: 'Invalid URL. Enter a valid public http:// or https:// Business Directory URL.' });
          return;
        }
        try {
          const parsedU = new URL(rawUrl);
          const disallowed = await fetchRobotsDisallow(parsedU.origin);
          if (isDisallowedByRobots(parsedU.pathname, disallowed)) {
            sendResponse({ ok: false, failed: true, pageUrl: rawUrl, reason: 'Blocked by site robots.txt policy.' });
            return;
          }
          const resp = await extFetchTimed(rawUrl, { method: 'GET', redirect: 'follow' }, 45000);
          const finalUrl = resp.url || rawUrl;
          if (!isSafeHttpUrl(finalUrl)) {
            sendResponse({ ok: false, failed: true, pageUrl: rawUrl, reason: 'Redirect target blocked for safety.' });
            return;
          }
          if (resp.status === 401 || resp.status === 403) {
            sendResponse({
              ok: false,
              failed: true,
              pageUrl: finalUrl,
              reason: `Access restricted (HTTP ${resp.status}). Switching to live browser tab capture.`,
            });
            return;
          }
          if (resp.status === 429) {
            sendResponse({ ok: false, failed: true, pageUrl: finalUrl, reason: 'Rate limited (HTTP 429). Retry later.' });
            return;
          }
          if (!resp.ok) {
            sendResponse({ ok: false, failed: true, pageUrl: finalUrl, reason: `Directory returned HTTP ${resp.status}.` });
            return;
          }
          const ct = resp.headers.get('content-type') || '';
          if (ct && !ct.includes('text/html') && !ct.includes('application/xhtml')) {
            sendResponse({ ok: false, failed: true, pageUrl: finalUrl, reason: `Non-HTML content (${ct}).` });
            return;
          }
          const html = await readResponseTextBounded(resp, 450 * 1024);
          if (/(?:cf-browser-verification|captcha-delivery|g-recaptcha|hcaptcha|Please verify you are a human|Access Denied|<title>\s*Just a moment\.\.\.\s*<\/title>)/i.test(html) && html.length < 45000) {
            sendResponse({
              ok: false,
              failed: true,
              pageUrl: finalUrl,
              reason: 'Anti-bot challenge detected; switching to live browser tab capture.',
            });
            return;
          }
          sendResponse({ ok: true, html, finalUrl });
        } catch (err) {
          sendResponse({ ok: false, failed: true, pageUrl: rawUrl, reason: err?.message || 'Network request failed.' });
        }
        return;
      }

      if (message.action === 'HUNTER_CAPTURE_DYNAMIC_DOM') {
        const extractedIn = extractUrlFromMessyInput(String(message.url || '')) || String(message.url || '').trim();
        const rawUrl = /^https?:\/\//i.test(extractedIn) ? extractedIn : `https://${extractedIn}`;
        if (!isSafeHttpUrl(rawUrl)) {
          sendResponse({ ok: false, failed: true, pageUrl: rawUrl, reason: 'Invalid URL for dynamic DOM extraction.' });
          return;
        }
        let tempTabId = null;
        try {
          const parsedU = new URL(rawUrl);
          const disallowed = await fetchRobotsDisallow(parsedU.origin);
          if (isDisallowedByRobots(parsedU.pathname, disallowed)) {
            sendResponse({ ok: false, failed: true, pageUrl: rawUrl, reason: 'Blocked by site robots.txt policy.' });
            return;
          }
          const tab = await chrome.tabs.create({ url: rawUrl, active: false });
          tempTabId = tab.id;
          await new Promise((resolve) => {
            let done = false;
            const timer = setTimeout(() => {
              if (done) return;
              done = true;
              chrome.tabs.onUpdated.removeListener(listener);
              resolve();
            }, 11000);
            const listener = (tid, info) => {
              if (tid === tempTabId && info.status === 'complete') {
                if (done) return;
                done = true;
                clearTimeout(timer);
                chrome.tabs.onUpdated.removeListener(listener);
                resolve();
              }
            };
            chrome.tabs.onUpdated.addListener(listener);
          });

          // Poll DOM up to 14s so Cloudflare JS check / SPA hydration settles cleanly
          const deadline = Date.now() + 14000;
          let payload = null;
          while (Date.now() < deadline) {
            const execRes = await chrome.scripting.executeScript({
              target: { tabId: tempTabId },
              func: () => {
                const titleText = document.title || '';
                const bodyLen = (document.body?.innerText || '').trim().length;
                const docHtml = document.documentElement ? document.documentElement.outerHTML : '';
                const hasChallenge =
                  /(?:cf-browser-verification|captcha-delivery|g-recaptcha|hcaptcha|Please verify you are a human|challenges\.cloudflare\.com)/i.test(
                    docHtml.slice(0, 20000)
                  ) && bodyLen < 500;
                const isJustMoment = /Just a moment|Attention Required/i.test(titleText);
                return {
                  html: docHtml,
                  finalUrl: window.location.href,
                  hasCaptcha: hasChallenge || isJustMoment,
                  bodyLen,
                  titleText,
                };
              },
            });
            const snap = execRes && execRes[0] && execRes[0].result;
            if (snap) {
              payload = snap;
              if (!snap.hasCaptcha && snap.bodyLen > 120) break;
            }
            await new Promise((r) => setTimeout(r, 800));
          }

          if (!payload || !payload.html) {
            sendResponse({ ok: false, failed: true, pageUrl: rawUrl, reason: 'Dynamic page returned empty DOM.' });
            return;
          }
          if (payload.hasCaptcha) {
            sendResponse({
              ok: false,
              failed: true,
              pageUrl: payload.finalUrl || rawUrl,
              reason: 'CAPTCHA or access gate remained active in background tab.',
            });
            return;
          }
          sendResponse({ ok: true, html: payload.html, finalUrl: payload.finalUrl || rawUrl });
        } catch (err) {
          sendResponse({
            ok: false,
            failed: true,
            pageUrl: rawUrl,
            reason: err?.message || 'Dynamic tab DOM capture unavailable or restricted.',
          });
        } finally {
          if (tempTabId !== null) {
            try { await chrome.tabs.remove(tempTabId); } catch { /* ignore */ }
          }
        }
        return;
      }

      if (message.action === 'EXTRACT_BUSINESS_INFO') {
        const stSec = await chrome.storage.local.get([STORAGE_KEYS.SECRETS]);
        const fallbackKey = String(stSec?.[STORAGE_KEYS.SECRETS]?.googleMapsApiKey || '').trim();
        const result = await runBusinessInfoExtraction(
          String(message.url || ''),
          String(message.googleMapsApiKey || fallbackKey || '').trim()
        );
        sendResponse({ ok: true, data: result });
        return;
      }

      if (message.action === 'HUNT_LINKEDIN_MAIL') {
        const rawList = Array.isArray(message.urls)
          ? message.urls.map((u) => String(u || '').trim()).filter(Boolean)
          : message.url
          ? [String(message.url || '').trim()].filter(Boolean)
          : [];
        if (!rawList.length) {
          sendResponse({ ok: false, error: 'Provide at least one LinkedIn or Facebook URL.' });
          return;
        }
        const results = [];
        for (let i = 0; i < rawList.length; i += 5) {
          const batch = rawList.slice(i, i + 5);
          const batchRes = await Promise.all(batch.map((u) => huntSingleSocialUrlExt(u)));
          results.push(...batchRes);
        }
        sendResponse({ ok: true, results });
        return;
      }

      if (message.action === 'HUNT_NICHE_MAIL') {
        const niche = String(message.niche || '').trim();
        const cityLocation = String(message.cityLocation || '').trim();
        const platform = String(message.platform || 'all').trim().toLowerCase();
        const targetPages = Math.max(20, Math.min(250, Number(message.targetPages) || 100));
        const pageStart = Math.max(0, Number(message.pageStart) || 0);
        const pageCount = Math.max(1, Math.min(20, Number(message.pageCount) || 10));
        const runId = String(message.runId || '').trim();
        const rawDomains = Array.isArray(message.domains)
          ? message.domains.map((d) => String(d || '').trim().toLowerCase().replace(/^@+/, '')).filter(Boolean)
          : [];
        if (!niche) {
          sendResponse({ ok: false, error: 'Please select or enter a Niche name.' });
          return;
        }
        const result = await huntNicheMailsExt({
          niche,
          cityLocation,
          domains: rawDomains.length ? rawDomains : ['gmail.com'],
          platform,
          targetPages,
          pageStart,
          pageCount,
          runId,
        });
        sendResponse({ ok: true, result });
        return;
      }

      if (message.action === 'ENRICH_B2B_LEAD') {
        const result = await enrichB2BLeadExt(
          message.lead || {},
          String(message.backendUrl || '').trim()
        );
        sendResponse({ ok: true, result });
        return;
      }

      if (message.action === 'VERIFY_EMAIL_ADDRESS') {
        const email = String(message.email || '').trim().toLowerCase();
        const backendUrl = String(message.backendUrl || '').trim().replace(/\/+$/, '');
        const customDisposables = Array.isArray(message.customDisposableDomains)
          ? message.customDisposableDomains
          : [];

        if (backendUrl && isPublicHttpUrl(backendUrl)) {
          try {
            const resp = await extFetchTimed(
              `${backendUrl}/api/verify-email`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, customDisposableDomains: customDisposables }),
              },
              10000
            );
            if (resp.ok) {
              const j = await resp.json();
              if (j && j.ok && j.result) {
                sendResponse({ ok: true, result: j.result });
                return;
              }
            }
          } catch {
            // Fall through to local DoH verification cleanly
          }
        }

        const result = await verifyEmailDnsLocally(email, customDisposables);
        sendResponse({ ok: true, result });
        return;
      }

      if (message.action === 'ADV_EMAIL_CHECK_ROBOTS') {
        const origin = String(message.origin || '').trim().replace(/\/+$/, '');
        if (!origin || !isPublicHttpUrl(origin)) {
          sendResponse({ ok: true, disallowedPaths: [] });
          return;
        }
        const disallowedPaths = await fetchRobotsDisallow(origin);
        sendResponse({ ok: true, disallowedPaths });
        return;
      }

      if (message.action === 'ADV_EMAIL_FETCH_PAGE') {
        const rawUrl = String(message.url || '').trim();
        if (!rawUrl || !isPublicHttpUrl(rawUrl)) {
          sendResponse({ ok: false, restricted: true, error: 'Invalid or non-public URL.' });
          return;
        }
        try {
          const resp = await extFetchTimed(
            rawUrl,
            {
              method: 'GET',
              redirect: 'follow',
              headers: {
                Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                'Accept-Language': 'en-US,en;q=0.9',
              },
            },
            10000
          );
          const finalUrl = resp.url || rawUrl;
          if (!isPublicHttpUrl(finalUrl)) {
            sendResponse({ ok: false, restricted: true, error: 'Redirected to non-public target.' });
            return;
          }
          if (resp.status === 401 || resp.status === 403 || resp.status === 429 || resp.status === 451) {
            sendResponse({ ok: false, restricted: true, error: `Access restricted (HTTP ${resp.status})` });
            return;
          }
          const ct = resp.headers.get('content-type') || '';
          if (ct && !ct.includes('text/html') && !ct.includes('text/plain') && !ct.includes('application/xhtml') && !ct.includes('json')) {
            sendResponse({ ok: false, restricted: true, error: `Unsupported content type (${ct})` });
            return;
          }
          const html = await readResponseTextBounded(resp, 380 * 1024);
          sendResponse({ ok: true, status: resp.status, finalUrl, html });
        } catch (err) {
          sendResponse({ ok: false, error: err && err.message ? err.message : 'Unable to fetch webpage' });
        }
        return;
      }

      if (message.action === 'ADV_EMAIL_PUBLIC_SEARCH') {
        const query = String(message.query || '').trim();
        if (!query) {
          sendResponse({ ok: true, hits: [] });
          return;
        }
        const hits = [];
        const seenUrls = new Set();
        const pushHits = (list) => {
          for (const h of list || []) {
            if (!h || !h.url || !isPublicHttpUrl(h.url) || seenUrls.has(h.url)) continue;
            seenUrls.add(h.url);
            hits.push({ title: h.title || '', url: h.url, snippet: h.snippet || '' });
          }
        };
        try {
          const ddgResp = await extFetchTimed(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {}, 8000);
          if (ddgResp.ok) {
            pushHits(parseDuckDuckGoHits(await readResponseTextBounded(ddgResp, 220 * 1024)).slice(0, 8));
          }
        } catch {
          // continue cleanly
        }
        if (hits.length < 5) {
          try {
            const bingResp = await extFetchTimed(`https://www.bing.com/search?q=${encodeURIComponent(query)}&count=10`, {}, 8000);
            if (bingResp.ok) {
              pushHits(parseBingSerpHits(await readResponseTextBounded(bingResp, 220 * 1024)).slice(0, 8));
            }
          } catch {
            // continue cleanly
          }
        }
        sendResponse({ ok: true, hits: hits.slice(0, 10) });
        return;
      }

      if (message.action === 'SOCIAL_DISCOVER_FALLBACK') {
        const rawTarget = String(message.target || '').trim();
        if (!rawTarget) {
          sendResponse({ ok: false, error: 'Provide a website URL, domain, or brand name.', candidates: [] });
          return;
        }

        const PARKING_HOSTS = new Set([
          'hugedomains.com',
          'godaddy.com',
          'sedo.com',
          'dan.com',
          'afternic.com',
          'bodis.com',
          'parkingcrew.net',
          'undeveloped.com',
          'sav.com',
          'squadhelp.com',
          'atom.com',
          'domainmarket.com',
          'buydomains.com',
          'networksolutions.com',
          'register.com',
          'namebright.com',
          'namecheap.com',
          'namesilo.com',
          'dynadot.com',
          'above.com',
          'domainnamesales.com',
        ]);
        const isExtParkingHost = (h) => {
          const clean = String(h || '').toLowerCase().replace(/^www\./, '');
          if (!clean) return false;
          if (PARKING_HOSTS.has(clean)) return true;
          for (const p of PARKING_HOSTS) {
            if (clean.endsWith(`.${p}`)) return true;
          }
          return false;
        };
        const mentionsExactHost = (text, host) => {
          const cleanHost = String(host || '').toLowerCase().replace(/^www\./, '').trim();
          if (!cleanHost) return false;
          const escaped = cleanHost.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          return new RegExp(`(?:^|[^a-z0-9.-])(?:www\\.)?${escaped}(?:[^a-z0-9.-]|$)`, 'i').test(String(text || ''));
        };

        const SOCIAL_RE =
          /https?(?::\/\/|:\\\/\\\/|:\\u002F\\u002F)(?:www\.|m\.|mobile\.|l\.|lm\.|open\.|chat\.|api\.)?(?:facebook\.com|fb\.com|fb\.me|linkedin\.com|lnkd\.in|instagram\.com|instagr\.am|youtube\.com|youtu\.be|tiktok\.com|x\.com|twitter\.com|pinterest\.com|pinterest\.co\.uk|pinterest\.ca|pin\.it|wa\.me|whatsapp\.com|t\.me|telegram\.me|telegram\.org|threads\.net|threads\.com|snapchat\.com|reddit\.com|github\.com|gitlab\.com|discord\.gg|discord\.com|medium\.com|twitch\.tv|vimeo\.com|behance\.net|dribbble\.com|bsky\.app|linktr\.ee|beacons\.ai|bio\.site|campsite\.bio|taplink\.cc|bio\.link|open\.spotify\.com|[a-z0-9-]+\.substack\.com)\/[^\s"'<>`\\)\]}]+/gi;

        const cleanSocialMatch = (u) =>
          String(u || '')
            .replace(/\\u002F/gi, '/')
            .replace(/\\\//g, '/')
            .replace(/&amp;/gi, '&')
            .replace(/[.,;:!?)'"\]]+$/, '')
            .trim();

        const looksUrl = /^(?:https?:\/\/)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d+)?(?:\/.*)?$/i.test(rawTarget);
        let resolvedWebsite = looksUrl
          ? (/^https?:\/\//i.test(rawTarget) ? rawTarget : `https://${rawTarget}`)
          : '';
        if (resolvedWebsite && !isSafeHttpUrl(resolvedWebsite)) resolvedWebsite = '';
        const rootHost = resolvedWebsite ? extRootHost(resolvedWebsite) : '';
        const brandSlug = rootHost
          ? rootHost.replace(/\.(?:com|org|net|io|co|ai|app|dev|biz|info|us|uk|ca|au|de|fr)(?:\.[a-z]{2})?$/i, '').replace(/[^a-z0-9]+/gi, ' ').trim()
          : rawTarget;

        const candidates = [];
        const seenCand = new Set();
        const pushCand = (rawUrl, sourceZone, sourcePageUrl) => {
          const c = cleanSocialMatch(rawUrl);
          if (!c || c.length > 350) return;
          if (/\.(?:js|css|png|jpg|jpeg|gif|svg|webp|ico|woff|woff2|ttf|eot|json|xml)(\?|$)/i.test(c)) return;
          if (!seenCand.has(c)) {
            seenCand.add(c);
            candidates.push({ rawUrl: c, sourceZone, sourcePageUrl });
          }
        };

        const extractFromText = (txt, srcPage, zone) => {
          const s = String(txt || '');
          const tw = s.match(/<meta[^>]+(?:name|property)=["']twitter:(?:site|creator)["'][^>]+content=["']@([A-Za-z0-9_]{1,30})["']/i);
          if (tw && tw[1]) pushCand(`https://x.com/${tw[1]}`, 'Meta Tag', srcPage);
          for (const m of s.matchAll(/https?:\/\/(?:www\.)?(?:twitter\.com|x\.com)\/intent\/follow\?[^"'<>\s]*screen_name=([A-Za-z0-9_]{1,30})/gi)) {
            if (m[1]) pushCand(`https://x.com/${m[1]}`, 'Follow Intent', srcPage);
          }
          for (const m of s.matchAll(/https?:\/\/(?:www\.)?facebook\.com\/plugins\/(?:page|like)\.php\?[^"'<>\s]*href=([^&"'<>\s]+)/gi)) {
            try { if (m[1]) pushCand(decodeURIComponent(m[1]), 'Facebook Plugin', srcPage); } catch { /* ignore */ }
          }
          for (const m of s.matchAll(SOCIAL_RE)) {
            if (m[0]) pushCand(m[0], zone, srcPage);
          }
        };

        const fbTasks = [];

        // 1. Wikidata verified social profiles (strict P856 match required when target is a domain/URL)
        if (brandSlug) {
          fbTasks.push((async () => {
            try {
              const wr = await extFetchTimed(
                `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(brandSlug)}&language=en&format=json&limit=4`,
                {},
                5000
              );
              if (!wr.ok) return;
              const wj = await wr.json();
              const ids = (wj.search || []).map((x) => x.id).filter(Boolean);
              if (!ids.length) return;
              const er = await extFetchTimed(
                `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(ids.join('|'))}&props=claims&format=json`,
                {},
                5000
              );
              if (!er.ok) return;
              const ej = await er.json();
              const prop = (claims, pid) => String(claims?.[pid]?.[0]?.mainsnak?.datavalue?.value || '').trim();
              for (const eid of ids) {
                const claims = ej.entities?.[eid]?.claims;
                if (!claims) continue;
                const p856 = prop(claims, 'P856');
                if (rootHost && (!p856 || extRootHost(p856) !== rootHost)) continue;
                if (!looksUrl && !resolvedWebsite && p856 && isSafeHttpUrl(p856)) resolvedWebsite = p856;
                const srcP = `https://www.wikidata.org/wiki/${eid}`;
                const mapProp = (pid, prefix) => {
                  const v = prop(claims, pid);
                  if (v) pushCand(v.startsWith('http') ? v : `${prefix}${v.replace(/^@/, '')}`, 'Wikidata Verified', srcP);
                };
                mapProp('P2013', 'https://www.facebook.com/');
                mapProp('P2002', 'https://x.com/');
                mapProp('P2003', 'https://www.instagram.com/');
                mapProp('P4264', 'https://www.linkedin.com/company/');
                mapProp('P2397', 'https://www.youtube.com/channel/');
                mapProp('P7085', 'https://www.tiktok.com/@');
                mapProp('P3836', 'https://www.pinterest.com/');
                mapProp('P2037', 'https://github.com/');
                mapProp('P11892', 'https://www.threads.net/@');
                mapProp('P12361', 'https://bsky.app/profile/');
                if (prop(claims, 'P2013') || prop(claims, 'P2002') || prop(claims, 'P2003') || prop(claims, 'P4264')) break;
              }
            } catch {
              // ignore Wikidata error
            }
          })());
        }

        // 2. Public Search Discovery (DDG + Bing) with strict target isolation
        fbTasks.push((async () => {
          const queries = rootHost
            ? [
                `"${rootHost}" (site:linkedin.com OR site:facebook.com OR site:instagram.com OR site:youtube.com OR site:x.com OR site:twitter.com OR site:tiktok.com)`,
                `site:${rootHost}`,
              ]
            : [
                `"${rawTarget}" (site:linkedin.com OR site:facebook.com OR site:instagram.com OR site:youtube.com OR site:x.com OR site:twitter.com OR site:tiktok.com)`,
                `"${rawTarget}" official website`,
              ];
          const handleHit = (h) => {
            const hHost = h.url ? extRootHost(h.url) : '';
            if (isExtParkingHost(hHost)) return;
            if (rootHost) {
              if (hHost === rootHost) {
                extractFromText(`${h.url}\n${h.snippet || ''}`, h.url, 'Web Search Fallback');
              } else if (mentionsExactHost(`${h.title || ''}\n${h.snippet || ''}`, rootHost)) {
                extractFromText(h.url, h.url, 'Web Search Fallback');
              }
              return;
            }
            extractFromText(`${h.url}\n${h.snippet || ''}`, h.url, 'Web Search Fallback');
            if (!looksUrl && !resolvedWebsite && h.url && isPublicHttpUrl(h.url) && !extShouldSkipHost(hHost)) {
              try { resolvedWebsite = new URL(h.url).origin; } catch { /* ignore */ }
            }
          };

          for (const q of queries) {
            try {
              const ddg = await extFetchTimed(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`, {}, 6500);
              if (ddg.ok) {
                for (const h of parseDuckDuckGoHits(await readResponseTextBounded(ddg, 220 * 1024)).slice(0, 10)) {
                  handleHit(h);
                }
              }
            } catch {
              // continue
            }
            try {
              const bing = await extFetchTimed(`https://www.bing.com/search?q=${encodeURIComponent(q)}&count=10`, {}, 6500);
              if (bing.ok) {
                for (const h of parseBingSerpHits(await readResponseTextBounded(bing, 220 * 1024)).slice(0, 10)) {
                  handleHit(h);
                }
              }
            } catch {
              // continue
            }
          }
        })());

        // 3. Alt-Host & Common Subpages Probe (never follow off-domain/parking redirects)
        if (resolvedWebsite && isSafeHttpUrl(resolvedWebsite)) {
          fbTasks.push((async () => {
            try {
              const pu = new URL(resolvedWebsite);
              const altHost = pu.hostname.startsWith('www.') ? pu.hostname.slice(4) : `www.${pu.hostname}`;
              const altOrig = `${pu.protocol}//${altHost}`;
              const probes = [
                `${pu.origin}/contact`,
                `${pu.origin}/about`,
                `${pu.origin}/connect`,
                `${altOrig}/`,
              ].filter((u) => isSafeHttpUrl(u));
              await Promise.allSettled(
                probes.map(async (u) => {
                  const r = await extFetchTimed(u, {}, 5500);
                  if (r.ok) {
                    const finalUrl = r.url || u;
                    const finalHost = extRootHost(finalUrl);
                    if (isExtParkingHost(finalHost) || (rootHost && finalHost !== rootHost)) {
                      try { await r.body?.cancel?.(); } catch { /* ignore */ }
                      return;
                    }
                    extractFromText(await readResponseTextBounded(r, 240 * 1024), finalUrl, 'Subpage / Alt-Host Probe');
                  } else {
                    try { await r.body?.cancel?.(); } catch { /* ignore */ }
                  }
                })
              );
            } catch {
              // ignore probe error
            }
          })());
        }

        await Promise.allSettled(fbTasks);
        sendResponse({ ok: true, resolvedWebsite, candidates: candidates.slice(0, 80) });
        return;
      }

      if (message.action === 'PING_KEEPALIVE') {
        sendResponse({ ok: true, ts: Date.now() });
        return;
      }

      if (message.action === 'NOTIFY_UI_IDLE') {
        // Release stale non-critical cached state and flush pending stats cleanly so SW sleeps naturally.
        EXT_HTML_CACHE.clear();
        EXT_ROBOTS_CACHE.clear();
        LINKBRIDGE_CARD_CACHE.clear();
        flushDataSaverStatsNow();
        sendResponse({ ok: true, idle: Boolean(message.idle) });
        return;
      }

      if (message.action === 'FORCE_SYNC_SETTINGS') {
        const synced = await ensureSettingsAndStatsSynced();
        sendResponse({ ok: true, ...synced, ts: Date.now() });
        return;
      }

      if (message.action === 'GET_DATA_SAVER_STATS') {
        ensureStatsDateFresh();
        sendResponse({
          ok: true,
          config: bgDataSaver,
          stats: { ...bgDataSaverStats },
          caches: {
            htmlEntries: EXT_HTML_CACHE.size,
            robotsEntries: EXT_ROBOTS_CACHE.size,
            cardEntries: LINKBRIDGE_CARD_CACHE.size,
          },
          ts: Date.now(),
        });
        return;
      }

      if (message.action === 'CLEAR_DATA_SAVER_CACHE') {
        const cleared = {
          htmlEntries: EXT_HTML_CACHE.size,
          robotsEntries: EXT_ROBOTS_CACHE.size,
          cardEntries: LINKBRIDGE_CARD_CACHE.size,
        };
        EXT_HTML_CACHE.clear();
        EXT_ROBOTS_CACHE.clear();
        LINKBRIDGE_CARD_CACHE.clear();
        if (message.resetStats) {
          bgDataSaverStats = {
            date: getTodayIsoDate(),
            bytesDownloaded: 0,
            bytesSavedEstimate: 0,
            cacheHits: 0,
            requestsCapped: 0,
            requestsBlocked: 0,
            totalRequests: 0,
          };
          try {
            await chrome.storage.local.set({ [DATA_SAVER_STATS_KEY]: bgDataSaverStats });
          } catch { /* ignore */ }
        }
        sendResponse({ ok: true, cleared, stats: { ...bgDataSaverStats } });
        return;
      }

      sendResponse({ ok: false, error: `Unknown action: ${message.action}` });
    } catch (err) {
      sendResponse({ ok: false, error: err && err.message ? err.message : 'Unexpected worker error' });
    }
  })();

  return true; // Keep message channel open for async response
});

function emitBizStatus(status) {
  try {
    chrome.runtime.sendMessage({ action: 'BIZ_EXTRACT_STATUS', status }, () => {
      void chrome.runtime.lastError;
    });
  } catch {
    // ignore if no active listener
  }
}

async function fetchRobotsDisallow(origin) {
  try {
    const robotsTtl = getExtCacheTtlMs(600000);
    if (bgDataSaver.robotsCacheEnabled !== false) {
      const cached = EXT_ROBOTS_CACHE.get(origin);
      if (cached && Date.now() - cached.ts < robotsTtl) {
        recordCacheHit(12 * 1024);
        return cached.disallowed || [];
      }
    }
    if (isBlockedByDataSaverPolicy()) return [];
    const resp = await extFetchTimed(`${origin}/robots.txt`, {}, 4000);
    if (!resp.ok) {
      try { await resp.body?.cancel?.(); } catch { /* ignore */ }
      return [];
    }
    const text = await readResponseTextBounded(resp, 64 * 1024);
    const lines = text.split(/\r?\n/);
    let inWildcard = false;
    const disallowed = [];
    for (const rawLine of lines) {
      const line = rawLine.split('#')[0].trim();
      if (!line) continue;
      const uaMatch = line.match(/^user-agent:\s*(.+)$/i);
      if (uaMatch) {
        const agent = uaMatch[1].trim().toLowerCase();
        inWildcard = agent === '*';
        continue;
      }
      if (inWildcard) {
        const disMatch = line.match(/^disallow:\s*(.*)$/i);
        if (disMatch && disMatch[1].trim()) {
          disallowed.push(disMatch[1].trim());
        }
      }
    }
    return disallowed;
  } catch {
    return [];
  }
}

async function runBusinessInfoExtraction(rawInputUrl, googleMapsApiKey = '') {
  const detected = detectBusinessInputType(rawInputUrl);
  if (!detected.valid) {
    throw new Error('Invalid URL. Please enter a valid public website URL or Google Maps Business URL.');
  }

  const result = buildEmptyStructuredResult(detected.normalizedUrl, detected.type);
  const setField = (key, value, sourceLabel, sourceUrl, verified = true) => {
    const cleanVal = String(value || '').trim();
    if (!cleanVal) return;
    const prev = result.fields[key];
    if (!prev || !prev.found || (!prev.verified && verified)) {
      result.fields[key] = {
        value: cleanVal,
        found: true,
        sourceLabel,
        sourceUrl: sourceUrl || '',
        verified: Boolean(verified),
      };
    }
  };

  const collectedEmails = [];
  const collectedSocials = [];
  const pushEmail = (value, kind, sourceLabel, sourceUrl, verified = true) => {
    if (!value) return;
    if (!collectedEmails.some((e) => e.value === value)) {
      collectedEmails.push({ value, kind, sourceLabel, sourceUrl, verified });
    }
    setField(kind === 'professional' ? 'professionalEmail' : 'businessEmail', value, sourceLabel, sourceUrl, verified);
  };
  const pushSocial = (platform, value, sourceLabel, sourceUrl, verified = true) => {
    if (!value) return;
    if (!collectedSocials.some((s) => s.value === value)) {
      collectedSocials.push({ platform, value, sourceLabel, sourceUrl, verified });
    }
    setField(platform, value, sourceLabel, sourceUrl, verified);
  };

  let websiteToScan = '';
  let resolvedMapsUrl = detected.normalizedUrl;

  const applyParsedMapsPlace = (place, sourceUrl) => {
    if (!place) return;
    if (place.name) {
      setField('companyName', place.name, 'Google Maps Business Listing', sourceUrl, true);
    }
    if (place.address) {
      const cleanAddr = sanitizePureAddress(place.address);
      if (cleanAddr) setField('businessAddress', cleanAddr, 'Google Maps Business Listing', sourceUrl, true);
    }
    if (place.phone) {
      setField('phoneNumber', place.phone, 'Google Maps Business Listing', sourceUrl, true);
    }
    if (place.website && isPublicHttpUrl(place.website) && !websiteToScan) {
      websiteToScan = place.website;
      setField('officialWebsite', place.website, 'Google Maps Business Listing', sourceUrl, true);
    }
    for (const soc of place.socialLinks || []) {
      pushSocial(soc.platform, soc.url, 'Google Maps Business Listing', sourceUrl, true);
    }
    for (const em of place.emails || []) {
      pushEmail(em, classifyEmailAddress(em, sourceUrl), 'Google Maps Business Listing', sourceUrl, true);
    }
  };

  if (detected.type === 'google-maps-short' || detected.type === 'google-maps') {
    emitBizStatus('READING BUSINESS INFORMATION');
    if (detected.type === 'google-maps-short') {
      let current = detected.normalizedUrl;
      const visitedShort = new Set();
      for (let hop = 0; hop < 8; hop++) {
        if (visitedShort.has(current)) break;
        visitedShort.add(current);
        try {
          const r = await extFetchTimed(current, { method: 'GET', redirect: 'manual' }, 6500);
          const loc = r.headers.get('location');
          if (r.status >= 300 && r.status < 400 && loc) {
            const rawNext = new URL(loc, current).toString();
            const unwrappedNext = unwrapGoogleRedirectUrl(rawNext);
            const nextUrl = isPublicHttpUrl(unwrappedNext) ? unwrappedNext : rawNext;
            if (isPublicHttpUrl(nextUrl)) {
              current = nextUrl;
              if (/google\.[^/]+\/maps\/place\//i.test(current)) break;
              continue;
            }
          }
          const ct = r.headers.get('content-type') || '';
          if (r.status >= 200 && r.status < 300 && ct.includes('text/html')) {
            const body = await readResponseTextBounded(r, 60 * 1024);
            const metaRefresh = body.match(/<meta[^>]+http-equiv=["']?refresh["']?[^>]+content=["'][^"']*url=([^"'>\s]+)/i);
            const ogUrl = body.match(/<meta[^>]+property=["']og:url["'][^>]+content=["']([^"']+)["']/i)
              || body.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i);
            const embeddedPlace = body.match(/https:\/\/(?:www\.)?google\.[^/]+\/maps\/(?:place|search)\/[^\s"'<>\\]+/i);
            const cand = metaRefresh?.[1] || ogUrl?.[1] || embeddedPlace?.[0] || '';
            if (cand) {
              const resolvedCand = unwrapGoogleRedirectUrl(new URL(cand, current).toString());
              if (isPublicHttpUrl(resolvedCand) && resolvedCand !== current && !/maps\.app\.goo\.gl/i.test(resolvedCand)) {
                current = resolvedCand;
                if (/google\.[^/]+\/maps\/place\//i.test(current)) break;
                continue;
              }
            }
          }
          break;
        } catch {
          break;
        }
      }
      resolvedMapsUrl = unwrapGoogleRedirectUrl(current);
    }

    const parsedMaps = extractGoogleMapsQueryFromUrl(resolvedMapsUrl);
    if (parsedMaps.query) {
      setField('companyName', parsedMaps.query, 'Google Maps Business URL', resolvedMapsUrl, false);
    }

    if (googleMapsApiKey && (parsedMaps.query || parsedMaps.placeId)) {
      try {
        const placesBody = {
          textQuery: parsedMaps.query || parsedMaps.placeId,
          maxResultCount: 1,
          ...(parsedMaps.coordinates
            ? {
                locationBias: {
                  circle: {
                    center: {
                      latitude: parsedMaps.coordinates.lat,
                      longitude: parsedMaps.coordinates.lng,
                    },
                    radius: 1500.0,
                  },
                },
              }
            : {}),
        };
        const apiResp = await extFetchTimed(
          'https://places.googleapis.com/v1/places:searchText',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Goog-Api-Key': googleMapsApiKey,
              'X-Goog-FieldMask':
                'places.id,places.displayName,places.formattedAddress,places.internationalPhoneNumber,places.nationalPhoneNumber,places.websiteUri,places.googleMapsUri',
            },
            body: JSON.stringify(placesBody),
          },
          10000
        );
        if (apiResp.ok) {
          const data = await apiResp.json();
          const place = Array.isArray(data.places) ? data.places[0] : null;
          if (place) {
            const gUrl = place.googleMapsUri || resolvedMapsUrl;
            if (place.displayName?.text) {
              result.fields.companyName = {
                value: place.displayName.text,
                found: true,
                sourceLabel: 'Google Maps Places API',
                sourceUrl: gUrl,
                verified: true,
              };
            }
            if (place.formattedAddress) {
              const cleanAddr = sanitizePureAddress(place.formattedAddress);
              if (cleanAddr) setField('businessAddress', cleanAddr, 'Google Maps Business Listing', gUrl, true);
            }
            const phone = place.internationalPhoneNumber || place.nationalPhoneNumber;
            if (phone) {
              setField('phoneNumber', phone, 'Google Maps Business Listing', gUrl, true);
            }
            if (place.websiteUri && isPublicHttpUrl(place.websiteUri)) {
              websiteToScan = place.websiteUri;
              setField('officialWebsite', place.websiteUri, 'Google Maps Business Listing', gUrl, true);
            }
          }
        }
      } catch {
        // Fall through cleanly to public Maps extraction
      }
    }

    // Step A: Public Google Maps HTML + /maps/preview/place + APP_INITIALIZATION_STATE extraction
    if (!websiteToScan || !result.fields.businessAddress.found || !result.fields.phoneNumber.found || !result.fields.companyName.verified) {
      try {
        let targetMapsFetch = resolvedMapsUrl;
        let mapsResp = await extFetchTimed(targetMapsFetch, { method: 'GET', redirect: 'follow' }, 9500);
        let finalUrl = mapsResp.url || targetMapsFetch;

        if (finalUrl.includes('consent.google.com')) {
          const cont = unwrapGoogleRedirectUrl(finalUrl);
          if (cont && cont !== finalUrl && isPublicHttpUrl(cont)) {
            targetMapsFetch = cont;
            mapsResp = await extFetchTimed(targetMapsFetch, { method: 'GET', redirect: 'follow' }, 9500);
            finalUrl = mapsResp.url || targetMapsFetch;
          }
        }

        if (
          !finalUrl.includes('consent.google.com') &&
          !finalUrl.includes('accounts.google.com') &&
          mapsResp.status !== 429 &&
          mapsResp.status !== 403 &&
          mapsResp.ok
        ) {
          const html = await readResponseTextBounded(mapsResp, 420 * 1024);
          if (!/captcha|unusual traffic|before you continue to google/i.test(html)) {
            const { previewUrls, embeddedJsonPayloads } = extractMapsPreloadUrlsFromHtml(html);

            for (const payload of embeddedJsonPayloads) {
              const places = extractPlacesFromMapsJson(payload);
              const best = pickBestMapsPlaceMatch(places, parsedMaps.query, parsedMaps.coordinates, parsedMaps.ftid);
              if (best) applyParsedMapsPlace(best, finalUrl);
            }

            for (const pUrl of previewUrls.slice(0, 2)) {
              if (websiteToScan && result.fields.businessAddress.found && result.fields.phoneNumber.found && result.fields.companyName.verified) {
                break;
              }
              try {
                const pr = await extFetchTimed(pUrl, { method: 'GET' }, 7500);
                if (pr.ok) {
                  const pt = await readResponseTextBounded(pr, 360 * 1024);
                  const json = parseGoogleMapsXssiJson(pt);
                  if (json) {
                    const places = extractPlacesFromMapsJson(json);
                    const best = pickBestMapsPlaceMatch(places, parsedMaps.query, parsedMaps.coordinates, parsedMaps.ftid);
                    if (best) applyParsedMapsPlace(best, finalUrl);
                  }
                }
              } catch {
                // ignore preview error
              }
            }

            const ogTitleMatch = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
            const cleanOgTitle = ogTitleMatch && ogTitleMatch[1] ? ogTitleMatch[1].split('·')[0].trim() : '';
            if (
              cleanOgTitle &&
              !/^(google maps|maps|place|directions|search)$/i.test(cleanOgTitle) &&
              !/google maps/i.test(cleanOgTitle)
            ) {
              setField('companyName', cleanOgTitle, 'Google Maps Business Listing', finalUrl, true);
            }
            const ogDescMatch = html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i);
            if (ogDescMatch && ogDescMatch[1] && /\d/.test(ogDescMatch[1]) && !/find local businesses/i.test(ogDescMatch[1])) {
              const cleanAddr = sanitizePureAddress(ogDescMatch[1].trim());
              if (cleanAddr) setField('businessAddress', cleanAddr, 'Google Maps Business Listing', finalUrl, true);
            }

            if (!websiteToScan) {
              const candidateUrls = [];
              const qRedirectMatches = [...html.matchAll(/\/url\?q=(https?%3A%2F%2F[^&"'<>\\]+)/gi)];
              for (const qm of qRedirectMatches) {
                try {
                  candidateUrls.push(decodeURIComponent(qm[1]));
                } catch {
                  // ignore
                }
              }
              const anchorMatches = [...html.matchAll(/<a\b[^>]*\bhref=["'](https?:\/\/[^"']+)["']/gi)];
              for (const am of anchorMatches) {
                candidateUrls.push(am[1]);
              }

              for (const cand of candidateUrls) {
                if (!isPublicHttpUrl(cand)) continue;
                try {
                  const h = new URL(cand).hostname.toLowerCase().replace(/^www\./, '');
                  if (isExcludedMapsWebsiteHost(h)) continue;
                  websiteToScan = cand;
                  setField('officialWebsite', cand, 'Google Maps Business Listing', finalUrl, true);
                  break;
                } catch {
                  // ignore invalid url
                }
              }
            }
          }
        }
      } catch {
        // Fall through to Google tbm=map & public registry
      }
    }

    // Step B: Pin-accurate Google Maps tbm=map query when any core field is still missing
    const baseLookupName =
      parsedMaps.query ||
      (result.fields.companyName.found ? result.fields.companyName.value : '');

    if (
      baseLookupName &&
      (!websiteToScan || !result.fields.businessAddress.found || !result.fields.phoneNumber.found || !result.fields.companyName.verified)
    ) {
      let cityHint = '';
      if (parsedMaps.coordinates && !result.fields.businessAddress.found) {
        try {
          const revRes = await extFetchTimed(
            `https://nominatim.openstreetmap.org/reverse?lat=${parsedMaps.coordinates.lat}&lon=${parsedMaps.coordinates.lng}&format=json`,
            { headers: { 'User-Agent': EXT_DISCOVERY_UA } },
            3500
          );
          if (revRes.ok) {
            const revJson = await revRes.json();
            if (revJson?.address) {
              cityHint = [
                revJson.address.road,
                revJson.address.city || revJson.address.town || revJson.address.village,
                revJson.address.state,
              ]
                .filter(Boolean)
                .join(' ');
            }
          }
        } catch {
          // ignore reverse geocode error
        }
      }

      const tbmQueries = Array.from(
        new Set(
          [
            result.fields.businessAddress.found
              ? `${baseLookupName} ${result.fields.businessAddress.value}`
              : cityHint
              ? `${baseLookupName} ${cityHint}`
              : '',
            baseLookupName,
          ].filter(Boolean)
        )
      );

      for (const tq of tbmQueries) {
        if (websiteToScan && result.fields.businessAddress.found && result.fields.phoneNumber.found && result.fields.companyName.verified) {
          break;
        }
        try {
          const tbmUrls = [
            `https://www.google.com/search?tbm=map&hl=en&gl=us&q=${encodeURIComponent(tq)}&pb=!4m12!1m3!1d20000000!2d-98.5795!3d39.8283!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!7i20!10b1`,
            `https://www.google.com/search?tbm=map&hl=en&gl=us&q=${encodeURIComponent(tq)}`,
          ];
          for (const tbmUrl of tbmUrls) {
            const tbmRes = await extFetchTimed(tbmUrl, { method: 'GET' }, 7500);
            if (!tbmRes.ok) continue;
            const tbmText = await readResponseTextBounded(tbmRes, 360 * 1024);
            const tbmJson = parseGoogleMapsXssiJson(tbmText);
            if (!tbmJson) continue;
            const places = extractPlacesFromMapsJson(tbmJson);
            if (!places.length) continue;
            const best = pickBestMapsPlaceMatch(places, baseLookupName, parsedMaps.coordinates, parsedMaps.ftid);
            if (best) {
              applyParsedMapsPlace(best, resolvedMapsUrl);
              break;
            }
          }
          if (websiteToScan && result.fields.businessAddress.found && result.fields.phoneNumber.found) {
            break;
          }
        } catch {
          // ignore tbm=map error
        }
      }
    }

    // Step C: OpenStreetMap Nominatim + Public official website discovery fallback
    const lookupName =
      parsedMaps.query ||
      (result.fields.companyName.found ? result.fields.companyName.value : '');

    if (lookupName && (!websiteToScan || !result.fields.businessAddress.found || !result.fields.phoneNumber.found)) {
      const nameTokens = extTokenize(lookupName);

      try {
        const nomUrls = [];
        if (parsedMaps.coordinates) {
          const { lat, lng } = parsedMaps.coordinates;
          const vb = `${(lng - 0.08).toFixed(4)},${(lat + 0.08).toFixed(4)},${(lng + 0.08).toFixed(4)},${(lat - 0.08).toFixed(4)}`;
          nomUrls.push(
            `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(lookupName)}&viewbox=${vb}&bounded=1&format=json&addressdetails=1&extratags=1&limit=3`
          );
        }
        nomUrls.push(
          `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(lookupName)}&format=json&addressdetails=1&extratags=1&limit=3`
        );

        for (const nUrl of nomUrls) {
          const nRes = await extFetchTimed(nUrl, { headers: { 'User-Agent': EXT_DISCOVERY_UA } }, 4500);
          if (!nRes.ok) continue;
          const items = await nRes.json();
          const matched = Array.isArray(items)
            ? items.find((it) => {
                const hay = `${it.name || ''} ${it.display_name || ''}`.toLowerCase();
                return nameTokens.length === 0 || nameTokens.some((t) => hay.includes(t));
              })
            : null;
          if (matched) {
            if (matched.display_name && !result.fields.businessAddress.found) {
              const cleanAddr = sanitizePureAddress(matched.display_name);
              if (cleanAddr) setField('businessAddress', cleanAddr, 'OpenStreetMap Registry', nUrl, true);
            }
            const phone = matched.extratags?.phone || matched.extratags?.['contact:phone'];
            if (phone && !result.fields.phoneNumber.found) {
              setField('phoneNumber', phone, 'OpenStreetMap Registry', nUrl, true);
            }
            const web = matched.extratags?.website || matched.extratags?.['contact:website'] || matched.extratags?.url;
            if (web && isPublicHttpUrl(web) && !websiteToScan) {
              websiteToScan = web;
              setField('officialWebsite', web, 'OpenStreetMap Registry', web, true);
            }
            break;
          }
        }
      } catch {
        // ignore Nominatim error
      }

      if (!websiteToScan) {
        try {
          const addrTokens = result.fields.businessAddress.found
            ? result.fields.businessAddress.value
                .split(',')
                .slice(1, 3)
                .join(' ')
                .trim()
            : '';
          const discoveryQuery = addrTokens ? `${lookupName} ${addrTokens}` : lookupName;
          const discovered = await findRealBusinessWebsites(discoveryQuery, []);
          for (const cand of (discovered || []).slice(0, 3)) {
            if (cand && cand.url && isPublicHttpUrl(cand.url) && cand.status >= 200 && cand.status < 400 && !/Low Alignment|Not Found|Unreachable/i.test(cand.confidence || '')) {
              websiteToScan = cand.url;
              setField('officialWebsite', cand.url, cand.source || 'Verified Public Directory', cand.url, true);
              break;
            }
          }
        } catch {
          // ignore discovery error
        }
      }
    }

    if (!websiteToScan && !result.fields.businessAddress.found && !result.fields.phoneNumber.found) {
      result.warnings.push(
        'Public Maps listing details could not be automatically resolved for this link. Try pasting the business official website URL directly if known.'
      );
    }
  } else {
    websiteToScan = detected.normalizedUrl;
    setField('officialWebsite', detected.normalizedUrl, 'Official Website', detected.normalizedUrl, true);
  }

  // Website Analysis Engine (if we have a website URL)
  if (websiteToScan && isPublicHttpUrl(websiteToScan)) {
    emitBizStatus('ANALYZING WEBSITE');
    let startOrigin = '';
    try {
      startOrigin = new URL(websiteToScan).origin;
    } catch {
      startOrigin = '';
    }

    const disallowed = startOrigin ? await fetchRobotsDisallow(startOrigin) : [];
    const pagesToScan = [websiteToScan];
    try {
      const uSite = new URL(websiteToScan);
      if (uSite.pathname && uSite.pathname !== '/') {
        pagesToScan.push(`${uSite.origin}/`);
      }
    } catch {
      // ignore
    }

    const visited = new Set();
    const collectedSignals = [];

    for (let idx = 0; idx < pagesToScan.length && visited.size < 6; idx++) {
      const targetUrl = pagesToScan[idx];
      if (visited.has(targetUrl)) continue;
      visited.add(targetUrl);

      let targetPath = '/';
      try {
        targetPath = new URL(targetUrl).pathname;
      } catch {
        targetPath = '/';
      }
      if (isDisallowedByRobots(targetPath, disallowed)) {
        result.warnings.push(`Skipped ${targetUrl} (disallowed by robots.txt).`);
        continue;
      }

      if (idx === 1) emitBizStatus('EXTRACTING CONTACT DETAILS');

      try {
        const resp = await extFetchTimed(
          targetUrl,
          {
            method: 'GET',
            redirect: 'follow',
            headers: { Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' },
          },
          10000
        );
        const finalUrl = resp.url || targetUrl;
        if (resp.status === 401 || resp.status === 403 || resp.status === 429) {
          if (idx === 0) {
            result.warnings.push(`Target website returned HTTP ${resp.status} and restricted automated access.`);
          }
          continue;
        }
        const ct = resp.headers.get('content-type') || '';
        if (!ct.includes('text/html') && !ct.includes('application/xhtml')) {
          try { await resp.body?.cancel?.(); } catch { /* ignore */ }
          continue;
        }
        const html = await readResponseTextBounded(resp, 500 * 1024);

        if (idx === 0 && /captcha|cloudflare.*attention required|access denied|enable cookies/i.test(html.slice(0, 6000))) {
          result.warnings.push('Target website appears to enforce bot protection or CAPTCHA. Stopping extraction cleanly.');
          break;
        }

            if (idx === 0) {
              result.fields.officialWebsite = {
                value: finalUrl,
                found: true,
                sourceLabel: 'Official Website',
                sourceUrl: finalUrl,
                verified: true,
              };
            }

            if (finalUrl !== targetUrl && visited.has(finalUrl)) continue;
            visited.add(finalUrl);
            result.scannedPages.push(finalUrl);
        const pageLabel = classifyPageLabel(finalUrl);
        const sig = parsePageBusinessSignals(html, finalUrl, pageLabel);
        collectedSignals.push(sig);

        // Queue up to 4 priority internal pages (About, Contact, Company, Team) from homepage/landing page
        if (idx <= 1) {
          const priorityScore = (u) => {
            const low = u.toLowerCase();
            if (/contact/.test(low)) return 4;
            if (/about|company/.test(low)) return 3;
            if (/team|people|leadership/.test(low)) return 2;
            return 1;
          };
          const uniqueCandidates = Array.from(new Set(sig.candidateInternalPages))
            .filter((u) => !visited.has(u) && !pagesToScan.includes(u))
            .sort((a, b) => priorityScore(b) - priorityScore(a))
            .slice(0, 4);
          for (const cand of uniqueCandidates) {
            if (!pagesToScan.includes(cand)) pagesToScan.push(cand);
          }
        }
      } catch (fetchErr) {
        if (idx === 0) {
          result.warnings.push(`Could not load website: ${fetchErr.message}`);
        }
      }
    }

    emitBizStatus('FINDING SOCIAL PROFILES');

    const allCompanyCandidates = collectedSignals.flatMap((sig) => sig.companyNames);
    if (allCompanyCandidates.length && (!result.fields.companyName.found || !result.fields.companyName.verified)) {
      const rankName = (c) => {
        if (/Schema\.org/i.test(c.sourceLabel)) return 4;
        if (/Metadata/i.test(c.sourceLabel)) return 3;
        try {
          if (new URL(c.sourceUrl).pathname === '/') return 2;
        } catch {
          // ignore
        }
        return 1;
      };
      const bestName = [...allCompanyCandidates].sort((a, b) => rankName(b) - rankName(a))[0];
      if (bestName && (rankName(bestName) >= 2 || !result.fields.companyName.found)) {
        result.fields.companyName = { ...bestName, found: true };
      }
    }

    for (const sig of collectedSignals) {

      for (const addr of sig.addresses) {
        setField('businessAddress', addr.value, addr.sourceLabel, addr.sourceUrl, addr.verified);
      }

      for (const ph of sig.phones) {
        setField('phoneNumber', ph.value, ph.sourceLabel, ph.sourceUrl, ph.verified);
      }

      for (const em of sig.emails) {
        pushEmail(em.value, em.kind, em.sourceLabel, em.sourceUrl, em.verified);
      }

      for (const key of ['businessLinkedIn', 'professionalLinkedIn', 'facebook', 'instagram', 'twitterX']) {
        for (const item of sig.socials[key] || []) {
          pushSocial(key, item.value, item.sourceLabel, item.sourceUrl, item.verified);
        }
      }
    }
  }

  result.emailsCollected = collectedEmails;
  result.socialLinksCollected = collectedSocials;

  emitBizStatus('VERIFYING SOURCES');
  return result;
}

const EXT_DISCOVERY_UA = 'Mozilla/5.0 (compatible; BikashResearchToolkit/1.0)';
const EXT_STOP_WORDS = new Set([
  'inc', 'llc', 'ltd', 'corp', 'corporation', 'company', 'co', 'group',
  'services', 'service', 'solutions', 'contractors', 'contractor',
  'the', 'and', 'of', 'for', 'usa', 'us',
]);
const EXT_SKIP_HOSTS = new Set([
  'facebook.com', 'linkedin.com', 'instagram.com', 'youtube.com', 'tiktok.com', 'pinterest.com',
  'twitter.com', 'x.com', 'yelp.com', 'bbb.org', 'trustpilot.com',
  'wikipedia.org', 'wikidata.org', 'yellowpages.com', 'mapquest.com',
  'bloomberg.com', 'glassdoor.com', 'indeed.com', 'dnb.com', 'zoominfo.com',
  'duckduckgo.com', 'manta.com', 'angi.com', 'homeadvisor.com', 'thumbtack.com',
  'houzz.com', 'nextdoor.com', 'superpages.com', 'chamberofcommerce.com',
  'alignable.com', 'crunchbase.com', 'google.com', 'goo.gl', 'maps.app.goo.gl',
  'w3.org', 'schema.org',
]);

function extTokenize(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !EXT_STOP_WORDS.has(t));
}

function extRootHost(rawUrl) {
  try {
    const norm = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    return new URL(norm).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

function extShouldSkipHost(host) {
  if (!host) return true;
  if (EXT_SKIP_HOSTS.has(host)) return true;
  for (const d of EXT_SKIP_HOSTS) {
    if (host.endsWith(`.${d}`)) return true;
  }
  return false;
}

function deriveExtBusinessNameSlugFromUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    let host = u.hostname.toLowerCase().replace(/^www\./, '');
    const platformSuffixes = [
      '.edan.io', '.business.site', '.wixsite.com', '.squarespace.com',
      '.weebly.com', '.godaddysites.com', '.wordpress.com', '.blogspot.com',
      '.netlify.app', '.vercel.app', '.herokuapp.com', '.github.io',
      '.carrd.co', '.webflow.io', '.shopify.com', '.myshopify.com',
    ];
    for (const suf of platformSuffixes) {
      if (host.endsWith(suf)) {
        host = host.slice(0, -suf.length);
        break;
      }
    }
    const parts = host.split('.').filter(Boolean);
    const baseLabel = parts.length > 1 ? parts[0] : (parts[0] || '');
    const pathHint = u.pathname
      .split('/')
      .filter((seg) => seg && !/^(index|home|about|contact|contractor|directory|listing|listings)$/i.test(seg))
      .slice(0, 1)
      .join(' ')
      .replace(/[-_()]+/g, ' ')
      .trim();
    const cleaned = [baseLabel.replace(/[-_]+/g, ' ').trim(), pathHint]
      .filter((s) => s.length >= 2)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned || cleaned.length < 3) return '';
    return cleaned.replace(/\b([a-z])/g, (m) => m.toUpperCase());
  } catch {
    return '';
  }
}

const IN_FLIGHT_GET_REQUESTS = new Map();

async function extFetchTimed(url, init = {}, timeoutMs = 5000) {
  await ensureBgDataSaverReady();
  const policyBlock = isBlockedByDataSaverPolicy();
  if (policyBlock) {
    throw new Error(policyBlock);
  }
  const method = String(init?.method || 'GET').toUpperCase();
  const canDedupe = method === 'GET' && !init?.signal && (!init?.credentials || init.credentials === 'omit');
  const dedupeKey = canDedupe ? String(url) : '';
  if (canDedupe && IN_FLIGHT_GET_REQUESTS.has(dedupeKey)) {
    try {
      const shared = await IN_FLIGHT_GET_REQUESTS.get(dedupeKey);
      return shared.clone();
    } catch {
      // Fall through only once if shared request rejected
    }
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const runFetch = (async () => {
    try {
      const mergedHeaders = { ...(init?.headers || {}) };
      if (bgDataSaver.enabled && bgDataSaver.sendSaveDataHeader && !mergedHeaders['Save-Data']) {
        mergedHeaders['Save-Data'] = 'on';
      }
      const fetchOpts = {
        ...init,
        headers: mergedHeaders,
        signal: controller.signal,
      };
      if (bgDataSaver.enabled && bgDataSaver.forceHttpCache && method === 'GET' && !fetchOpts.cache) {
        fetchOpts.cache = 'force-cache';
      }
      return await fetch(url, fetchOpts);
    } finally {
      clearTimeout(timer);
      if (canDedupe) IN_FLIGHT_GET_REQUESTS.delete(dedupeKey);
    }
  })();
  if (canDedupe) {
    IN_FLIGHT_GET_REQUESTS.set(dedupeKey, runFetch);
  }
  const resp = await runFetch;
  return canDedupe ? resp.clone() : resp;
}

function extractExtPhonesFromHtml(html) {
  const out = new Set();
  for (const m of html.matchAll(/tel:([^"'\s>]+)/gi)) {
    const clean = String(m[1] || '').replace(/[^\d+]/g, '');
    if (clean.replace(/\D/g, '').length >= 7) out.add(clean);
  }
  for (const m of html.matchAll(/"(?:telephone|phone|phoneNumber)"\s*:\s*"([^"]{7,32})"/gi)) {
    const clean = String(m[1] || '').trim();
    if (clean.replace(/\D/g, '').length >= 7) out.add(clean);
  }
  const plain = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
  for (const m of plain.matchAll(/(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?\d{3,4}[\s.-]?\d{3,4}|\d{3}[\s.-]\d{3}[\s.-]\d{4})/g)) {
    if (m[0].replace(/\D/g, '').length >= 7) out.add(m[0].trim());
  }
  return Array.from(out);
}

async function fetchExtTbmPlaces(query, timeoutMs = 8500) {
  const urls = [
    `https://www.google.com/search?tbm=map&hl=en&gl=us&q=${encodeURIComponent(query)}&pb=!4m12!1m3!1d20000000!2d-98.5795!3d39.8283!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!7i20!10b1`,
    `https://www.google.com/search?tbm=map&hl=en&gl=us&q=${encodeURIComponent(query)}`,
  ];
  for (const u of urls) {
    try {
      const r = await extFetchTimed(u, { method: 'GET' }, timeoutMs);
      if (!r.ok) continue;
      const json = parseGoogleMapsXssiJson(await readResponseTextBounded(r, 360 * 1024));
      if (!json) continue;
      const places = extractPlacesFromMapsJson(json);
      if (places.length > 0) return places;
    } catch {
      // try next variant
    }
  }
  return [];
}

async function findRealBusinessWebsites(businessName, customCandidates = [], explicitPhone = '', deepRetry = false) {
  const parsedInput = parseWebsiteFinderInputLine(businessName, explicitPhone);
  const cleanBusinessName = parsedInput.businessName;
  const targetPhone = parsedInput.phone;
  const qTokens = extTokenize(cleanBusinessName);
  const phoneVariants = targetPhone ? buildPhoneSearchVariants(targetPhone) : null;

  const cleanCustom = Array.from(
    new Set(
      [...parsedInput.inlineCandidates, ...(Array.isArray(customCandidates) ? customCandidates : [])]
        .map((c) => {
          const s = String(c || '').trim();
          const withProto = /^https?:\/\//i.test(s) ? s : (s ? `https://${s}` : '');
          return withProto ? stripTrackingQueryParams(withProto) : '';
        })
        .filter((u) => isSafeHttpUrl(u))
    )
  );

  let bestMapsPlace = null;
  let bestBbbPlace = null;
  let targets = [];
  if (cleanCustom.length) {
    targets = cleanCustom.map((url) => ({
      url,
      entityName: cleanBusinessName || extRootHost(url),
      source: 'Candidate URL',
      score: 150,
      phoneMatched: false,
      mapsVerified: false,
      matchedPhone: '',
      matchedAddress: '',
    }));
  } else if (qTokens.length || phoneVariants) {
    const candidates = new Map();
    const addCandidate = (rawUrl, entityName, source, baseBonus, opts = {}) => {
      const cleanedUrl = stripTrackingQueryParams(/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`);
      if (!isSafeHttpUrl(cleanedUrl)) return;
      const host = extRootHost(cleanedUrl);
      if (extShouldSkipHost(host) || isExcludedMapsWebsiteHost(host)) return;

      const eTokens = extTokenize(entityName);
      const matchTokens = qTokens.length > 0
        ? qTokens
        : extTokenize(bestMapsPlace?.name || bestBbbPlace?.name || '');
      const hostSlug = host.split('.')[0];
      let hits = 0;
      let hostBrandHit = false;
      for (const qt of matchTokens) {
        const inEntity = eTokens.some((et) => et === qt || et.startsWith(qt) || qt.startsWith(et));
        const inHost = hostSlug.includes(qt);
        if (inEntity || inHost) hits++;
        if (inHost && qt === matchTokens[0]) hostBrandHit = true;
      }

      const isPhoneVerified = Boolean(opts.phoneMatched);
      if (!isPhoneVerified) {
        if (!matchTokens.length || hits === 0) return;
        if (matchTokens.length >= 2 && hits < matchTokens.length) {
          const allTokensInSlug = matchTokens.every((mt) => hostSlug.includes(mt));
          if (!allTokensInSlug && !opts.mapsVerified) return;
        }
      }

      let score = (matchTokens.length ? Math.round((hits / Math.max(1, matchTokens.length)) * 100) : 70) + baseBonus;
      if (isPhoneVerified) score += 260;
      if (opts.mapsVerified) score += 85;
      const cmpTargetName = cleanBusinessName || bestMapsPlace?.name || bestBbbPlace?.name || '';
      if (cmpTargetName && entityName.toLowerCase().trim() === cmpTargetName.toLowerCase().trim()) score += 35;
      if (hostBrandHit) score += 28;
      if (host.endsWith('.com')) score += 18;
      else if (host.endsWith('.org') || host.endsWith('.net') || host.endsWith('.io')) score += 8;
      if (/\.(?:edan\.io|business\.site|wixsite\.com|weebly\.com|squarespace\.com|godaddysites\.com|carrd\.co)$/i.test(host)) {
        score -= 22;
      }
      try {
        const p = new URL(cleanedUrl).pathname;
        if (p === '/' || p === '') score += 8;
      } catch {
        // ignore
      }

      const prev = candidates.get(host);
      if (!prev || score > prev.score) {
        candidates.set(host, {
          url: cleanedUrl,
          host,
          entityName: entityName || prev?.entityName || cmpTargetName || host,
          source,
          score,
          phoneMatched: isPhoneVerified || Boolean(prev?.phoneMatched),
          mapsVerified: Boolean(opts.mapsVerified) || Boolean(prev?.mapsVerified),
          matchedPhone: opts.matchedPhone || prev?.matchedPhone || '',
          matchedAddress: opts.matchedAddress || prev?.matchedAddress || '',
        });
      }
    };

    // Stage 1: Google Maps Places Waterfall (core10 + formatted + automatic +1 add/remove phone retry)
    let hasPhoneMatchedMapsWebsite = false;

    const recordMapsPlaces = (places) => {
      for (const p of places) {
        const pPhoneMatch = Boolean(targetPhone && p.phone && phonesMatchStrictly(p.phone, targetPhone));
        const pNameToks = extTokenize(p.name || '');
        const pNameHits = qTokens.filter((qt) =>
          pNameToks.some((nt) => nt === qt || nt.startsWith(qt) || qt.startsWith(nt))
        ).length;
        const nameAligned =
          qTokens.length === 0 ||
          pNameHits >= Math.min(2, qTokens.length) ||
          (qTokens.length === 1 && pNameHits === 1);

        if (pPhoneMatch || (nameAligned && !bestMapsPlace)) {
          bestMapsPlace = {
            name: p.name || bestMapsPlace?.name || '',
            address: p.address || bestMapsPlace?.address || '',
            phone: p.phone || bestMapsPlace?.phone || '',
          };
        }

        if (p.website && isSafeHttpUrl(p.website)) {
          if (pPhoneMatch) {
            hasPhoneMatchedMapsWebsite = true;
            addCandidate(p.website, p.name || cleanBusinessName, 'Google Maps (Phone Verified)', 95, {
              phoneMatched: true,
              mapsVerified: true,
              matchedPhone: p.phone,
              matchedAddress: p.address,
            });
          } else if (nameAligned) {
            addCandidate(p.website, p.name || cleanBusinessName, 'Google Maps Listing', 65, {
              phoneMatched: false,
              mapsVerified: true,
              matchedPhone: p.phone,
              matchedAddress: p.address,
            });
          }
        }
      }
    };

    const primaryQueries = [];
    const leadPhoneQuery = phoneVariants
      ? (phoneVariants.withoutCountry[2] || phoneVariants.withoutCountry[0] || phoneVariants.allVariants[0] || phoneVariants.original)
      : '';
    if (cleanBusinessName && phoneVariants) {
      if (phoneVariants.withoutCountry[2]) primaryQueries.push(`${cleanBusinessName} ${phoneVariants.withoutCountry[2]}`);
      if (phoneVariants.withoutCountry[0]) primaryQueries.push(`${cleanBusinessName} ${phoneVariants.withoutCountry[0]}`);
      if (phoneVariants.withoutCountry[2]) primaryQueries.push(phoneVariants.withoutCountry[2]);
      if (phoneVariants.withoutCountry[1]) primaryQueries.push(phoneVariants.withoutCountry[1]);
    } else if (cleanBusinessName) {
      primaryQueries.push(cleanBusinessName);
    } else if (phoneVariants) {
      if (phoneVariants.withoutCountry[2]) primaryQueries.push(phoneVariants.withoutCountry[2]);
      if (phoneVariants.withoutCountry[0]) primaryQueries.push(phoneVariants.withoutCountry[0]);
      if (phoneVariants.withoutCountry[1]) primaryQueries.push(phoneVariants.withoutCountry[1]);
      if (phoneVariants.original && !primaryQueries.includes(phoneVariants.original)) primaryQueries.push(phoneVariants.original);
    }

    await Promise.all(
      Array.from(new Set(primaryQueries)).slice(0, 4).map(async (mq) => {
        recordMapsPlaces(await fetchExtTbmPlaces(mq, deepRetry ? 12000 : 9500));
      })
    );

    if (phoneVariants && !hasPhoneMatchedMapsWebsite) {
      const retryPhoneQueries = [];
      const plus1Pick = phoneVariants.withPlus1[0];
      const plus1Compact = phoneVariants.withPlus1[2];
      const plus1Dash = phoneVariants.withPlus1[3];
      const noCountryPick = phoneVariants.withoutCountry[0];
      const noCountryParen = phoneVariants.withoutCountry[1];
      const noCountryAlt = phoneVariants.withoutCountry[2];
      if (cleanBusinessName) {
        if (plus1Pick) retryPhoneQueries.push(`${cleanBusinessName} ${plus1Pick}`);
        if (noCountryParen) retryPhoneQueries.push(`${cleanBusinessName} ${noCountryParen}`);
        if (noCountryPick) retryPhoneQueries.push(`${cleanBusinessName} ${noCountryPick}`);
        retryPhoneQueries.push(cleanBusinessName);
      }
      for (const v of [plus1Pick, plus1Compact, plus1Dash, noCountryParen, noCountryPick, noCountryAlt].filter(Boolean)) {
        if (!primaryQueries.includes(v)) retryPhoneQueries.push(v);
      }

      const dedupedRetries = Array.from(new Set(retryPhoneQueries)).slice(0, deepRetry ? 8 : 6);
      for (let i = 0; i < dedupedRetries.length; i += 2) {
        if (hasPhoneMatchedMapsWebsite) break;
        const pair = dedupedRetries.slice(i, i + 2);
        await Promise.all(
          pair.map(async (rq) => {
            recordMapsPlaces(await fetchExtTbmPlaces(rq, deepRetry ? 11000 : 8500));
          })
        );
      }
    }

    if (candidates.size === 0 && bestMapsPlace?.name && bestMapsPlace?.address) {
      const locParts = bestMapsPlace.address.split(',').slice(1, 3).join(' ').replace(/\d{5}(?:-\d{4})?/, '').trim();
      if (locParts) {
        recordMapsPlaces(await fetchExtTbmPlaces(`${bestMapsPlace.name} ${locParts}`.trim(), deepRetry ? 10500 : 8000));
      }
    }

    if (candidates.size === 0 && (cleanBusinessName || bestMapsPlace?.name || leadPhoneQuery)) {
      const searchLabel = bestMapsPlace?.name || cleanBusinessName || leadPhoneQuery;
      try {
        const gmRes = await extFetchTimed(`https://www.google.com/maps/search/${encodeURIComponent(searchLabel)}?hl=en&gl=us`, { method: 'GET' }, deepRetry ? 11500 : 9000);
        if (gmRes.ok) {
          const gmHtml = await readResponseTextBounded(gmRes, 300 * 1024);
          const { previewUrls, embeddedJsonPayloads } = extractMapsPreloadUrlsFromHtml(gmHtml);
          for (const payload of embeddedJsonPayloads) recordMapsPlaces(extractPlacesFromMapsJson(payload));
          for (const pUrl of previewUrls.slice(0, deepRetry ? 4 : 3)) {
            if (hasPhoneMatchedMapsWebsite) break;
            try {
              const pr = await extFetchTimed(pUrl, { method: 'GET' }, deepRetry ? 8500 : 6500);
              if (pr.ok) {
                const json = parseGoogleMapsXssiJson(await readResponseTextBounded(pr, 240 * 1024));
                if (json) recordMapsPlaces(extractPlacesFromMapsJson(json));
              }
            } catch { /* ignore */ }
          }
        }
      } catch { /* ignore */ }
    }

    // Stage 1B: Better Business Bureau (BBB) Public Registry lookup + outbound website scrape
    if (!bestMapsPlace?.name || !bestMapsPlace?.address || candidates.size === 0) {
      const bbbLookupTerms = Array.from(
        new Set([phoneVariants?.withoutCountry[2], phoneVariants?.withoutCountry[0], phoneVariants?.withoutCountry[1], cleanBusinessName, bestMapsPlace?.name].filter(Boolean))
      ).slice(0, 3);
      for (const bt of bbbLookupTerms) {
        if (bestBbbPlace) break;
        try {
          const bRes = await extFetchTimed(
            `https://www.bbb.org/api/search?find_text=${encodeURIComponent(bt)}&page=1&touched=1`,
            {},
            deepRetry ? 7000 : 5500
          );
          if (!bRes.ok) continue;
          const bJson = await bRes.json();
          for (const item of bJson.results || []) {
            const phones = Array.isArray(item.phone) ? item.phone : [];
            const bPhoneMatch = Boolean(targetPhone && phones.some((ph) => phonesMatchStrictly(ph, targetPhone)));
            const bTokens = extTokenize(item.businessName || '');
            const bHits = qTokens.filter((qt) => bTokens.some((btok) => btok === qt || btok.startsWith(qt))).length;
            const bNameOk = qTokens.length > 0 && bHits >= Math.min(2, qTokens.length);
            const mapNameOk = bestMapsPlace?.name && extTokenize(bestMapsPlace.name).some((mt) => bTokens.includes(mt));
            if (bPhoneMatch || bNameOk || mapNameOk) {
              const fullLoc = [item.address, item.city && item.state ? `${item.city}, ${item.state}${item.postalcode ? ` ${item.postalcode}` : ''}` : '']
                .filter(Boolean)
                .join(', ');
              const bbbUrl = item.reportUrl ? `https://www.bbb.org${item.reportUrl.startsWith('/') ? '' : '/'}${item.reportUrl}` : '';
              bestBbbPlace = {
                name: item.businessName || '',
                address: fullLoc,
                phone: phones[0] || '',
                bbbUrl,
              };
              break;
            }
          }
        } catch { /* ignore */ }
      }
    }

    if (candidates.size === 0 && bestBbbPlace?.bbbUrl) {
      try {
        const bpRes = await extFetchTimed(bestBbbPlace.bbbUrl, { method: 'GET' }, 7000);
        if (bpRes.ok) {
          const bpHtml = await readResponseTextBounded(bpRes, 180 * 1024);
          const websiteJsonMatch = bpHtml.match(/"websiteUrl"\s*:\s*"(https?:\/\/[^"]+)"/i)
            || bpHtml.match(/<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>\s*(?:Visit\s+Website|Website)\s*<\/a>/i);
          if (websiteJsonMatch?.[1]) {
            addCandidate(websiteJsonMatch[1], bestBbbPlace.name, 'BBB Business Profile', 68, {
              phoneMatched: Boolean(targetPhone && bestBbbPlace.phone && phonesMatchStrictly(bestBbbPlace.phone, targetPhone)),
              matchedPhone: bestBbbPlace.phone,
              matchedAddress: bestBbbPlace.address,
            });
          }
        }
      } catch { /* ignore */ }
    }

    // Stage 2: Public Directories & Search
    const dirBaseName = cleanBusinessName || bestMapsPlace?.name || bestBbbPlace?.name || '';
    const resolvedLocation = bestMapsPlace?.address || bestBbbPlace?.address || '';
    const dirTokens = extTokenize(dirBaseName);
    const cityHint = resolvedLocation
      ? resolvedLocation.split(',').slice(1, 3).join(' ').replace(/\b\d{5}(?:-\d{4})?\b/g, '').trim()
      : '';
    const dirQueryWithCity = cityHint && dirBaseName ? `${dirBaseName} ${cityHint}` : dirBaseName;

    if ((dirBaseName || phoneVariants) && (!hasPhoneMatchedMapsWebsite || candidates.size < 2)) {
      const cbQueries = dirBaseName ? [dirBaseName] : [];
      if (dirTokens.length >= 2) {
        cbQueries.push(dirTokens.join(' '));
      }

      const webSearchQueries = Array.from(
        new Set(
          [
            dirQueryWithCity && targetPhone
              ? `${dirQueryWithCity} ${phoneVariants?.withoutCountry[0] || targetPhone}`
              : dirQueryWithCity,
            dirBaseName && cityHint ? `"${dirBaseName}" ${cityHint} official website` : '',
            phoneVariants?.withoutCountry[2] || '',
            phoneVariants?.withoutCountry[0] || '',
            phoneVariants?.withoutCountry[1] || '',
            dirBaseName ? `${dirBaseName} official website` : '',
          ].filter(Boolean)
        )
      ).slice(0, deepRetry ? 5 : 4);

      const phoneProbeQueue = new Map();
      const enqueuePhoneProbe = (rawU, title, src) => {
        if (!targetPhone) return;
        const cleaned = stripTrackingQueryParams(/^https?:\/\//i.test(rawU) ? rawU : `https://${rawU}`);
        if (!isSafeHttpUrl(cleaned)) return;
        const h = extRootHost(cleaned);
        if (!h || extShouldSkipHost(h) || isExcludedMapsWebsiteHost(h) || candidates.has(h) || phoneProbeQueue.has(h)) return;
        phoneProbeQueue.set(h, { url: cleaned, title, source: src });
      };

      await Promise.all([
        ...Array.from(new Set(cbQueries)).map(async (cq, idx) => {
          try {
            const r = await extFetchTimed(`https://autocomplete.clearbit.com/v1/companies/suggest?query=${encodeURIComponent(cq)}`, {}, 5000);
            if (!r.ok) return;
            const items = await r.json();
            for (const it of items) {
              if (it.domain) {
                addCandidate(`https://${it.domain}`, it.name || it.domain, 'Company Directory', idx === 0 ? 18 : 10, {
                  matchedAddress: resolvedLocation,
                });
              }
            }
          } catch { /* ignore */ }
        }),
        ...(dirBaseName
          ? [
              (async () => {
                try {
                  const r = await extFetchTimed(`https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(dirBaseName)}&language=en&format=json&limit=5`, {}, 5500);
                  if (!r.ok) return;
                  const j = await r.json();
                  const ids = (j.search || []).map((s) => s.id).filter(Boolean);
                  if (!ids.length) return;
                  const r2 = await extFetchTimed(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${ids.join('|')}&props=claims|labels&languages=en&format=json`, {}, 5500);
                  if (!r2.ok) return;
                  const j2 = await r2.json();
                  for (const ent of Object.values(j2.entities || {})) {
                    const label = ent.labels?.en?.value || '';
                    for (const c of ent.claims?.P856 || []) {
                      const u = c.mainsnak?.datavalue?.value;
                      if (u) addCandidate(u, label, 'Wikidata Official', 45, { matchedAddress: resolvedLocation });
                    }
                  }
                } catch { /* ignore */ }
              })(),
              (async () => {
                try {
                  const r = await extFetchTimed(`https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(dirBaseName)}&gsrlimit=4&prop=pageprops&ppprop=wikibase_item&format=json`, {}, 5500);
                  if (!r.ok) return;
                  const j = await r.json();
                  const qids = Object.values(j.query?.pages || {}).map((p) => p.pageprops?.wikibase_item).filter(Boolean);
                  if (!qids.length) return;
                  const r2 = await extFetchTimed(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${qids.join('|')}&props=claims|labels&languages=en&format=json`, {}, 5500);
                  if (!r2.ok) return;
                  const j2 = await r2.json();
                  for (const ent of Object.values(j2.entities || {})) {
                    const label = ent.labels?.en?.value || '';
                    for (const c of ent.claims?.P856 || []) {
                      const u = c.mainsnak?.datavalue?.value;
                      if (u) addCandidate(u, label, 'Wikipedia Official', 42, { matchedAddress: resolvedLocation });
                    }
                  }
                } catch { /* ignore */ }
              })(),
              (async () => {
                try {
                  const r = await extFetchTimed(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(dirQueryWithCity)}&format=json&extratags=1&limit=6`, { headers: { 'User-Agent': EXT_DISCOVERY_UA } }, 5500);
                  if (!r.ok) return;
                  const arr = await r.json();
                  for (const it of arr) {
                    const w = it.extratags?.website || it.extratags?.['contact:website'] || it.extratags?.url;
                    const oPhone = it.extratags?.phone || it.extratags?.['contact:phone'] || '';
                    const oMatch = Boolean(targetPhone && oPhone && phonesMatchStrictly(oPhone, targetPhone));
                    if (w) {
                      addCandidate(w, (it.display_name || '').split(',')[0], 'Business Map Registry', 24, {
                        phoneMatched: oMatch,
                        matchedPhone: oPhone,
                        matchedAddress: it.display_name || resolvedLocation,
                      });
                    }
                  }
                } catch { /* ignore */ }
              })(),
            ]
          : []),
        ...webSearchQueries.map(async (wq) => {
          await Promise.all([
            (async () => {
              try {
                const r = await extFetchTimed(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(wq)}&kl=us-en`, {}, deepRetry ? 7500 : 5500);
                if (r.status !== 200) return;
                const html = await readResponseTextBounded(r, 180 * 1024);
                for (const h of parseDuckDuckGoHits(html).slice(0, 6)) {
                  const snippetPhones = extractExtPhonesFromHtml(h.snippet || '');
                  const snippetPhoneHit = Boolean(targetPhone && snippetPhones.some((sp) => phonesMatchStrictly(sp, targetPhone)));
                  addCandidate(h.url, h.title || dirBaseName, 'Web Search', snippetPhoneHit ? 42 : 25, {
                    phoneMatched: snippetPhoneHit,
                    matchedPhone: snippetPhoneHit ? (snippetPhones.find((sp) => phonesMatchStrictly(sp, targetPhone)) || targetPhone) : '',
                    matchedAddress: resolvedLocation,
                  });
                  if (!snippetPhoneHit && targetPhone) enqueuePhoneProbe(h.url, h.title || dirBaseName, 'Web Search');
                }
              } catch { /* ignore */ }
            })(),
            (async () => {
              try {
                const r = await extFetchTimed(`https://www.bing.com/search?q=${encodeURIComponent(wq)}&mkt=en-US&setlang=en-US`, {}, deepRetry ? 7500 : 5500);
                if (r.status !== 200) return;
                const html = await readResponseTextBounded(r, 180 * 1024);
                for (const h of parseBingSerpHits(html).slice(0, 6)) {
                  const snippetPhones = extractExtPhonesFromHtml(h.snippet || '');
                  const snippetPhoneHit = Boolean(targetPhone && snippetPhones.some((sp) => phonesMatchStrictly(sp, targetPhone)));
                  addCandidate(h.url, h.title || dirBaseName, 'Bing Web Search', snippetPhoneHit ? 42 : 25, {
                    phoneMatched: snippetPhoneHit,
                    matchedPhone: snippetPhoneHit ? (snippetPhones.find((sp) => phonesMatchStrictly(sp, targetPhone)) || targetPhone) : '',
                    matchedAddress: resolvedLocation,
                  });
                  if (!snippetPhoneHit && targetPhone) enqueuePhoneProbe(h.url, h.title || dirBaseName, 'Bing Web Search');
                }
              } catch { /* ignore */ }
            })(),
            (async () => {
              try {
                const r = await extFetchTimed(`https://www.google.com/search?q=${encodeURIComponent(wq)}&hl=en&gl=us`, {}, deepRetry ? 7500 : 5500);
                if (r.status !== 200) return;
                const html = await readResponseTextBounded(r, 200 * 1024);
                const seenG = new Set();
                for (const m of html.matchAll(/href="(?:\/url\?q=)?(https?:\/\/[^"&]+)[^"]*"[^>]*>([\s\S]*?)<\/a>/gi)) {
                  const u = unwrapGoogleRedirectUrl(m[1]);
                  if (!u || /google\.|gstatic\.|youtube\.com\/results|accounts\.google/i.test(u) || seenG.has(u)) continue;
                  seenG.add(u);
                  const titleTxt = stripAllTags(m[2]) || dirBaseName;
                  addCandidate(u, titleTxt, 'Google Search', 32, {
                    matchedAddress: resolvedLocation,
                  });
                  if (targetPhone) enqueuePhoneProbe(u, titleTxt, 'Google Search');
                  if (seenG.size >= 6) break;
                }
              } catch { /* ignore */ }
            })(),
          ]);
        }),
      ]);

      if (targetPhone && !hasPhoneMatchedMapsWebsite && !Array.from(candidates.values()).some((c) => c.phoneMatched) && phoneProbeQueue.size > 0) {
        const probeList = Array.from(phoneProbeQueue.values()).slice(0, deepRetry ? 8 : 5);
        await Promise.all(
          probeList.map(async (item) => {
            try {
              const host = extRootHost(item.url);
              if (!host || candidates.has(host)) return;
              const pr = await extFetchTimed(item.url, { method: 'GET', redirect: 'follow' }, deepRetry ? 7000 : 5000);
              if (pr.status < 200 || pr.status >= 400) {
                try { await pr.body?.cancel?.(); } catch { /* ignore */ }
                return;
              }
              const pHtml = await readResponseTextBounded(pr, 150 * 1024);
              const finalProbeUrl = pr.url || item.url;
              let pPhones = extractExtPhonesFromHtml(pHtml);
              let matched = pPhones.some((pp) => phonesMatchStrictly(pp, targetPhone));
              if (!matched) {
                try {
                  const cMatch = pHtml.match(/href=["']([^"']*(?:contact|about)[^"']*)["']/i);
                  const cUrl = cMatch ? new URL(cMatch[1], finalProbeUrl).toString() : `${new URL(finalProbeUrl).origin}/contact`;
                  if (isSafeHttpUrl(cUrl) && cUrl !== finalProbeUrl) {
                    const cr = await extFetchTimed(cUrl, { method: 'GET', redirect: 'follow' }, deepRetry ? 5500 : 4000);
                    if (cr.status >= 200 && cr.status < 400) {
                      const cPhones = extractExtPhonesFromHtml(await readResponseTextBounded(cr, 110 * 1024));
                      if (cPhones.some((pp) => phonesMatchStrictly(pp, targetPhone))) matched = true;
                      pPhones = [...pPhones, ...cPhones];
                    }
                  }
                } catch { /* ignore */ }
              }
              if (matched) {
                const tMatch = pHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
                const pageTitle = tMatch ? decodeHtmlText(tMatch[1]).split(/[|\-–—]/)[0].trim() : '';
                addCandidate(finalProbeUrl, pageTitle || item.title || dirBaseName, `${item.source} (Phone Verified)`, 92, {
                  phoneMatched: true,
                  matchedPhone: pPhones.find((pp) => phonesMatchStrictly(pp, targetPhone)) || targetPhone,
                  matchedAddress: resolvedLocation,
                });
              }
            } catch { /* ignore */ }
          })
        );
      }
    }

    // Stage 3: Smart Domain + Geo/Acronym Guessing with STRICT On-Page & /contact Phone Verification
    if (!hasPhoneMatchedMapsWebsite && dirBaseName && (candidates.size === 0 || (targetPhone && !Array.from(candidates.values()).some((c) => c.phoneMatched)))) {
      const effectivePhoneTarget = targetPhone || bestMapsPlace?.phone || bestBbbPlace?.phone || '';
      const guessEntries = buildDomainGuessEntries(dirBaseName, resolvedLocation, deepRetry);
      await Promise.all(
        guessEntries.map(async (entry) => {
          try {
            if (entry.requirePhoneMatch && !effectivePhoneTarget) return;
            const gUrl = entry.url;
            const host = extRootHost(gUrl);
            if (!host || candidates.has(host)) return;
            const pr = await extFetchTimed(gUrl, { method: 'GET', redirect: 'follow' }, deepRetry ? 7500 : 5500);
            if (pr.status < 200 || pr.status >= 400) {
              try { await pr.body?.cancel?.(); } catch { /* ignore */ }
              return;
            }
            const pHtml = await readResponseTextBounded(pr, 140 * 1024);
            const finalGuessUrl = pr.url || gUrl;
            const tMatch = pHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
            const titleText = tMatch ? decodeHtmlText(tMatch[1]).trim() : '';
            let pagePhones = extractExtPhonesFromHtml(pHtml);
            let phoneFoundOnSite = Boolean(
              effectivePhoneTarget && pagePhones.some((pp) => phonesMatchStrictly(pp, effectivePhoneTarget))
            );

            if (!phoneFoundOnSite && effectivePhoneTarget) {
              const contactMatch = pHtml.match(/href=["']([^"']*(?:contact|about)[^"']*)["']/i);
              const probePaths = contactMatch
                ? [new URL(contactMatch[1], finalGuessUrl).toString()]
                : [`${new URL(finalGuessUrl).origin}/contact`, ...(deepRetry ? [`${new URL(finalGuessUrl).origin}/contact-us`] : [])];
              for (const cUrl of probePaths) {
                if (phoneFoundOnSite) break;
                try {
                  if (isSafeHttpUrl(cUrl) && cUrl !== finalGuessUrl) {
                    const cr = await extFetchTimed(cUrl, { method: 'GET', redirect: 'follow' }, deepRetry ? 5500 : 4200);
                    if (cr.status >= 200 && cr.status < 400) {
                      const cHtml = await readResponseTextBounded(cr, 110 * 1024);
                      const cPhones = extractExtPhonesFromHtml(cHtml);
                      if (cPhones.some((pp) => phonesMatchStrictly(pp, effectivePhoneTarget))) phoneFoundOnSite = true;
                      pagePhones = [...pagePhones, ...cPhones];
                    }
                  }
                } catch { /* ignore */ }
              }
            }

            const titleHay = `${titleText} ${finalGuessUrl}`.toLowerCase();
            const titleHits = dirTokens.filter((t) => titleHay.includes(t)).length;
            const strongTitleMatch = !entry.requirePhoneMatch && dirTokens.length > 0 && titleHits >= Math.min(2, dirTokens.length);
            if (phoneFoundOnSite || strongTitleMatch) {
              addCandidate(
                finalGuessUrl,
                titleText.split(/[|\-–—]/)[0].trim() || dirBaseName,
                phoneFoundOnSite ? 'Direct Domain Probe (Phone Verified)' : 'Direct Domain Probe',
                phoneFoundOnSite ? 95 : 35,
                {
                  phoneMatched: phoneFoundOnSite,
                  matchedPhone: phoneFoundOnSite ? (pagePhones.find((pp) => phonesMatchStrictly(pp, effectivePhoneTarget)) || effectivePhoneTarget) : '',
                  matchedAddress: resolvedLocation,
                }
              );
            }
          } catch { /* ignore */ }
        })
      );
    }

    const sorted = Array.from(candidates.values()).sort((a, b) => b.score - a.score);
    if (sorted.length) {
      const maxScore = sorted[0].score;
      targets = sorted
        .filter((item) => item.phoneMatched || maxScore < 120 || item.score >= Math.max(85, maxScore - 95))
        .slice(0, 6);
    }
  }

  const resolvedMapsUrl = bestMapsPlace?.name
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([bestMapsPlace.name, bestMapsPlace.address].filter(Boolean).join(' '))}`
    : '';
  const resolvedBbbUrl = bestBbbPlace?.bbbUrl || '';
  const resolvedEntityName = bestMapsPlace?.name || bestBbbPlace?.name || cleanBusinessName || '';
  const resolvedEntityAddress = bestMapsPlace?.address || bestBbbPlace?.address || '';
  const resolvedEntityPhone = bestMapsPlace?.phone || bestBbbPlace?.phone || targetPhone || '';

  const displayInputLabel = [cleanBusinessName, targetPhone].filter(Boolean).join(' · ') || businessName;

  if (!targets.length) {
    const foundEntityProfile = Boolean(resolvedMapsUrl || resolvedEntityAddress || resolvedBbbUrl);
    return [
      {
        queryBusinessName: cleanBusinessName,
        queryPhone: targetPhone,
        businessName: resolvedEntityName || displayInputLabel,
        url: '',
        finalUrl: '',
        title: foundEntityProfile
          ? `Verified business profile (${resolvedMapsUrl ? 'Google Maps' : 'BBB'}) — no standalone website listed`
          : 'No official website found in Google Maps or public search directories',
        reachable: false,
        status: 0,
        confidence: foundEntityProfile ? 'Profile Found (No Website)' : 'Not Found',
        source: resolvedMapsUrl && resolvedBbbUrl
          ? 'Google Maps & BBB Profile'
          : resolvedMapsUrl
          ? 'Google Maps Profile'
          : resolvedBbbUrl
          ? 'BBB Profile'
          : 'Google Maps & Directory Search',
        matchedPhone: resolvedEntityPhone,
        matchedAddress: resolvedEntityAddress,
        mapsUrl: resolvedMapsUrl,
        bbbUrl: resolvedBbbUrl,
      },
    ];
  }

  const PROTECTED_WAF_STATUSES = new Set([401, 403, 405, 406, 409, 412, 418, 429, 503, 520, 521, 522, 523, 524, 525, 526]);
  const verifyTokens = extTokenize(cleanBusinessName || resolvedEntityName);
  const verified = await Promise.all(
    targets.map(async (target) => {
      try {
        const resp = await extFetchTimed(target.url, { method: 'GET', redirect: 'follow' }, deepRetry ? 14000 : 11500);
        const html = await readResponseTextBounded(resp, 180 * 1024);
        const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        const rawTitle = titleMatch ? decodeHtmlText(titleMatch[1]).replace(/\s+/g, ' ').trim() : '';
        const finalUrl = stripTrackingQueryParams(resp.url || target.url);
        const displayBiz = cleanBusinessName || target.entityName || resolvedEntityName || rawTitle.split(/[|\-–—]/)[0].trim() || extRootHost(finalUrl);
        const reachable = resp.status >= 200 && resp.status < 400;
        const hay = `${rawTitle} ${finalUrl} ${target.entityName}`.toLowerCase();
        const hits = verifyTokens.filter((t) => hay.includes(t)).length;

        let pagePhones = extractExtPhonesFromHtml(html);
        let phoneVerifiedOnPage = Boolean(
          targetPhone && pagePhones.some((pp) => phonesMatchStrictly(pp, targetPhone))
        );

        if (reachable && targetPhone && !phoneVerifiedOnPage && !target.phoneMatched) {
          try {
            const contactHrefMatch = html.match(/href=["']([^"']*(?:contact|about)[^"']*)["']/i);
            const contactUrl = contactHrefMatch
              ? new URL(contactHrefMatch[1], finalUrl).toString()
              : `${new URL(finalUrl).origin}/contact`;
            if (isSafeHttpUrl(contactUrl) && contactUrl !== finalUrl) {
              const cr = await extFetchTimed(contactUrl, { method: 'GET', redirect: 'follow' }, deepRetry ? 7000 : 5000);
              if (cr.status >= 200 && cr.status < 400) {
                const cHtml = await readResponseTextBounded(cr, 110 * 1024);
                const cPhones = extractExtPhonesFromHtml(cHtml);
                if (cPhones.some((pp) => phonesMatchStrictly(pp, targetPhone))) phoneVerifiedOnPage = true;
                pagePhones = [...pagePhones, ...cPhones];
              }
            }
          } catch { /* ignore */ }
        }

        const finalPhoneMatched = Boolean(target.phoneMatched) || phoneVerifiedOnPage;
        const isProtectedFirewall = PROTECTED_WAF_STATUSES.has(resp.status);
        const isRegistryOfficial = target.source.includes('Wikidata') || target.source.includes('Wikipedia');
        const strongNameHit = verifyTokens.length > 0 && hits >= Math.min(2, verifyTokens.length);
        const isTrustedBlocked = Boolean(finalPhoneMatched || target.mapsVerified || (isProtectedFirewall && (strongNameHit || isRegistryOfficial)));

        const confidence = !reachable
          ? finalPhoneMatched && target.mapsVerified && isProtectedFirewall
            ? 'Verified Phone & Maps (Protected Host)'
            : finalPhoneMatched && isProtectedFirewall
            ? 'Verified Phone Match (Protected Host)'
            : finalPhoneMatched
            ? 'Verified Phone Match (Host Blocked)'
            : target.mapsVerified && (verifyTokens.length === 0 || hits > 0)
            ? 'Verified Google Maps (Protected Host)'
            : isProtectedFirewall && strongNameHit
            ? 'Verified Name Match (Protected Host)'
            : isRegistryOfficial && isProtectedFirewall
            ? 'Verified Registry Match (Protected Host)'
            : 'Unreachable / Protected'
          : finalPhoneMatched && target.mapsVerified
          ? 'Verified Phone & Maps Match'
          : finalPhoneMatched
          ? 'Verified Phone Match'
          : target.mapsVerified && (verifyTokens.length === 0 || hits > 0)
          ? 'Verified Google Maps Match'
          : verifyTokens.length === 0
          ? 'Reachable Candidate'
          : hits === verifyTokens.length
          ? 'Strong Name Alignment'
          : hits > 0
          ? 'Partial Alignment'
          : 'Low Alignment';

        return {
          queryBusinessName: cleanBusinessName,
          queryPhone: targetPhone,
          businessName: displayBiz,
          url: finalUrl,
          finalUrl,
          title: rawTitle || ((isProtectedFirewall || !reachable) && isTrustedBlocked ? `${displayBiz} (Protected Website)` : ''),
          reachable: reachable || isTrustedBlocked,
          status: resp.status,
          confidence,
          source: target.source,
          matchedPhone: target.matchedPhone || pagePhones[0] || resolvedEntityPhone || '',
          matchedAddress: target.matchedAddress || resolvedEntityAddress || '',
          mapsUrl: resolvedMapsUrl,
          bbbUrl: resolvedBbbUrl,
          _score:
            (reachable ? 600 : (isProtectedFirewall && isTrustedBlocked) ? 420 : 0) +
            (finalPhoneMatched ? 700 : 0) +
            (target.mapsVerified ? 400 : 0) +
            (verifyTokens.length > 0 ? Math.round((hits / verifyTokens.length) * 150) : 0) +
            target.score,
        };
      } catch (e) {
        const isTimeoutVerified = Boolean(target.phoneMatched || target.mapsVerified || target.source.includes('Wikidata') || target.source.includes('Wikipedia'));
        return {
          queryBusinessName: cleanBusinessName,
          queryPhone: targetPhone,
          businessName: cleanBusinessName || target.entityName || resolvedEntityName || extRootHost(target.url),
          url: stripTrackingQueryParams(target.url),
          finalUrl: '',
          title: isTimeoutVerified ? `${target.entityName || cleanBusinessName} (Timed Out Host)` : '',
          reachable: isTimeoutVerified,
          status: 0,
          confidence: target.phoneMatched && target.mapsVerified
            ? 'Verified Phone & Maps (Timeout)'
            : target.phoneMatched
            ? 'Verified Phone Match (Timeout)'
            : target.mapsVerified
            ? 'Verified Google Maps (Timeout)'
            : isTimeoutVerified
            ? 'Verified Registry Match (Timeout)'
            : 'Unreachable / Timeout',
          source: target.source,
          matchedPhone: target.matchedPhone || resolvedEntityPhone || '',
          matchedAddress: target.matchedAddress || resolvedEntityAddress || '',
          mapsUrl: resolvedMapsUrl,
          bbbUrl: resolvedBbbUrl,
          error: isTimeoutVerified ? '' : (e && e.message ? e.message : 'Request failed'),
          _score:
            (target.phoneMatched ? 650 : 0) +
            (target.mapsVerified ? 350 : 0) +
            (isTimeoutVerified ? 250 : 0) +
            target.score,
        };
      }
    })
  );

  const cleanedVerified = verified.filter((item) => {
    if (!targetPhone) return true;
    const conf = String(item.confidence || '').toLowerCase();
    if (conf.includes('verified') || conf.includes('strong')) return true;
    return verifyTokens.length === 1 && conf.includes('partial');
  });

  if (!cleanedVerified.length) {
    const foundEntityProfile = Boolean(resolvedMapsUrl || resolvedEntityAddress || resolvedBbbUrl);
    return [
      {
        queryBusinessName: cleanBusinessName,
        queryPhone: targetPhone,
        businessName: resolvedEntityName || displayInputLabel,
        url: '',
        finalUrl: '',
        title: foundEntityProfile
          ? `Verified business profile (${resolvedMapsUrl ? 'Google Maps' : 'BBB'}) — no standalone website listed`
          : 'No official website found in Google Maps or public search directories',
        reachable: false,
        status: 0,
        confidence: foundEntityProfile ? 'Profile Found (No Website)' : 'Not Found',
        source: resolvedMapsUrl && resolvedBbbUrl
          ? 'Google Maps & BBB Profile'
          : resolvedMapsUrl
          ? 'Google Maps Profile'
          : resolvedBbbUrl
          ? 'BBB Profile'
          : 'Google Maps & Directory Search',
        matchedPhone: resolvedEntityPhone,
        matchedAddress: resolvedEntityAddress,
        mapsUrl: resolvedMapsUrl,
        bbbUrl: resolvedBbbUrl,
      },
    ];
  }

  cleanedVerified.sort((a, b) => b._score - a._score);
  return cleanedVerified.map(({ _score, ...rest }) => rest);
}

async function huntSingleSocialUrlExt(rawInput) {
  const parsed = normalizeSocialHunterUrl(rawInput);
  const out = {
    inputUrl: parsed.url || rawInput,
    platform: parsed.platform,
    entityName: parsed.derivedName || '',
    website: '',
    businessEmail: '',
    phoneNumber: '',
    address: '',
    cityStateCountry: '',
    industry: '',
    companySize: '',
    linkedInUrl: parsed.platform.startsWith('linkedin') ? parsed.url : '',
    facebookUrl: parsed.platform === 'facebook-page' ? parsed.url : '',
    contactPerson: parsed.platform === 'linkedin-profile' ? parsed.derivedName : '',
    jobTitle: '',
    personalBusinessEmail: '',
    sourceUrl: parsed.url || rawInput,
    allEmails: [],
    notes: [],
  };

  if (!parsed.valid || !isSafeHttpUrl(parsed.url)) {
    return { ...out, error: 'Invalid or non-public URL.' };
  }

  const emailPool = new Set();
  const addEmailCandidate = (email, preferredPersonal = false) => {
    const clean = String(email || '').trim().toLowerCase();
    if (!clean) return;
    emailPool.add(clean);
    const isFree = /@(gmail|outlook|hotmail|yahoo|icloud|live|msn|aol|proton|me\.com|ymail|mail\.com|gmx)/i.test(clean);
    if (preferredPersonal || isFree) {
      if (!out.personalBusinessEmail) out.personalBusinessEmail = clean;
    } else if (!out.businessEmail) {
      out.businessEmail = clean;
    }
  };

  // 1. Direct fetch on LinkedIn / Facebook public page (plus mbasic for Facebook)
  try {
    const fetchTargets = parsed.platform === 'facebook-page' && !(bgDataSaver.enabled && bgDataSaver.singleRequestOnly)
      ? [parsed.url, parsed.url.replace('://www.facebook.com/', '://mbasic.facebook.com/')]
      : [parsed.url];

    for (const fUrl of fetchTargets) {
      if (!isSafeHttpUrl(fUrl)) continue;
      try {
        const resp = await extFetchTimed(fUrl, { method: 'GET', redirect: 'follow' }, 8000);
        if (!resp.ok) {
          try { await resp.body?.cancel?.(); } catch { /* ignore */ }
          continue;
        }
        const html = await readResponseTextBounded(resp, 180 * 1024, { stopAfterHead: false });
        const sig = parsePageBusinessSignals(html, fUrl, 'Social Page');

        const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        const rawTitle = titleMatch ? decodeHtmlText(titleMatch[1]) : '';
        const cleanTitle = rawTitle
          .replace(/\s*[|\-–—]\s*(LinkedIn|Facebook).*$/i, '')
          .replace(/\s*\(\d+\)\s*$/, '')
          .trim();
        if (cleanTitle && !/^(linkedin|facebook|log\s*in|sign\s*up|security\s*check)/i.test(cleanTitle)) {
          out.entityName = cleanTitle;
          if (parsed.platform === 'linkedin-profile' && !out.contactPerson) {
            out.contactPerson = cleanTitle.split(/[|\-–,]/)[0].trim();
          }
        }

        const ogDescMatch = html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i);
        if (parsed.platform === 'linkedin-profile' && ogDescMatch?.[1] && !out.jobTitle) {
          const titleChunk = decodeHtmlText(ogDescMatch[1]).split(/[·|]/)[0]?.trim() || '';
          if (titleChunk && titleChunk.length < 100 && !/view .* profile on linkedin/i.test(titleChunk)) {
            out.jobTitle = titleChunk;
          }
        }

        if (parsed.platform === 'linkedin-company') {
          const extractTestIdVal = (id) => {
            const re = new RegExp(`data-test-id=["']about-us__${id}["'][\\s\\S]{0,700}?<dd[^>]*>([\\s\\S]*?)<\\/dd>`, 'i');
            const m = html.match(re);
            return m ? stripAllTags(m[1]) : '';
          };
          const ind = extractTestIdVal('industry');
          const sz = extractTestIdVal('size');
          const hq = extractTestIdVal('headquarters');
          const liWeb = html.match(/data-test-id=["']about-us__website["'][\s\S]{0,600}?href=["']([^"']+)["']/i)?.[1]
            || html.match(/data-tracking-control-name=["']about_website["'][^>]*href=["']([^"']+)["']/i)?.[1]
            || '';
          if (ind && !out.industry) out.industry = ind;
          if (sz && !out.companySize) out.companySize = sz;
          if (hq && !out.cityStateCountry) out.cityStateCountry = hq;
          if (liWeb) {
            const unwrapped = unwrapGoogleRedirectUrl(decodeHtmlText(liWeb));
            const cand = /linkedin\.com\/redir\/redirect\?url=/i.test(unwrapped)
              ? decodeURIComponent((unwrapped.split('url=')[1] || '').split('&')[0])
              : unwrapped;
            if (isSafeHttpUrl(cand) && !/linkedin\.com/i.test(cand) && !out.website) {
              out.website = cand;
            }
          }
        }

        if (!out.website) {
          const extAnchors = [...html.matchAll(/<a[^>]+href=["'](https?:\/\/[^"']+)["']/gi)].map((m) => decodeHtmlText(m[1]));
          for (const rawA of extAnchors) {
            let candidateA = rawA;
            if (/l\.facebook\.com\/l\.php\?u=/i.test(candidateA) || /linkedin\.com\/redir\/redirect\?url=/i.test(candidateA)) {
              try {
                const uu = new URL(candidateA);
                candidateA = uu.searchParams.get('u') || uu.searchParams.get('url') || candidateA;
              } catch { /* ignore */ }
            }
            if (!isSafeHttpUrl(candidateA)) continue;
            try {
              const host = new URL(candidateA).hostname.toLowerCase();
              if (/linkedin\.com|licdn\.com|facebook\.com|fb\.com|fbcdn\.net|instagram\.com|twitter\.com|x\.com|youtube\.com|apple\.com|google\.com|w3\.org/i.test(host)) {
                continue;
              }
              out.website = candidateA;
              break;
            } catch { /* ignore */ }
          }
        }

        for (const em of [...sig.emails.map((e) => e.value), ...extractCleanedEmails(stripAllTags(html))]) {
          addEmailCandidate(em, parsed.platform === 'linkedin-profile');
        }
        for (const ph of sig.phones) {
          if (!out.phoneNumber) out.phoneNumber = ph.value;
        }
        for (const addr of sig.addresses) {
          if (!out.address) out.address = addr.value;
        }
        for (const sc of sig.socials.facebook) {
          if (!out.facebookUrl) out.facebookUrl = sc.value;
        }
        for (const sc of sig.socials.businessLinkedIn) {
          if (!out.linkedInUrl) out.linkedInUrl = sc.value;
        }
      } catch { /* ignore direct page fail */ }
    }
  } catch { /* ignore */ }

  // 2. Public OSINT Enrichment (Bing + Clearbit + Wikidata + OSM Nominatim)
  const lookupQuery = out.entityName || parsed.derivedName || parsed.slug;
  if (lookupQuery) {
    const searchQueries = [
      parsed.platform === 'facebook-page'
        ? `"${lookupQuery}" site:facebook.com email OR "@gmail.com" OR contact`
        : `"${lookupQuery}" site:linkedin.com email OR CEO OR website`,
      `"${lookupQuery}" official website email contact`,
    ];

    await Promise.all([
      ...searchQueries.map(async (q) => {
        try {
          const br = await extFetchTimed(`https://www.bing.com/search?q=${encodeURIComponent(q)}&mkt=en-US&setlang=en`, {}, 5500);
          if (!br.ok) return;
          const hits = parseBingSerpHits(await readResponseTextBounded(br, 220 * 1024));
          const nameToks = tokenizeStrictTerms(lookupQuery);
          for (const h of hits.slice(0, 6)) {
            const hay = `${h.title} ${h.snippet}`.toLowerCase();
            if (nameToks.length && !nameToks.some((t) => hay.includes(t))) continue;
            for (const em of h.emails) addEmailCandidate(em);
            if (!out.website && isSafeHttpUrl(h.url) && !/linkedin\.com|facebook\.com|instagram\.com|twitter\.com|x\.com|youtube\.com|wikipedia\.org/i.test(h.url)) {
              out.website = h.url;
            }
            if (!out.linkedInUrl && /linkedin\.com\/(?:company|in)\//i.test(h.url)) out.linkedInUrl = h.url;
            if (!out.facebookUrl && /facebook\.com\//i.test(h.url)) out.facebookUrl = h.url;
          }
        } catch { /* ignore */ }
      }),
      (async () => {
        if (out.website) return;
        try {
          const cands = await findRealBusinessWebsites(lookupQuery, []);
          const first = cands?.find((c) => c && c.url && c.reachable && isSafeHttpUrl(c.url));
          if (first) out.website = first.url;
        } catch { /* ignore */ }
      })(),
      (async () => {
        try {
          const wr = await extFetchTimed(`https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(lookupQuery)}&language=en&format=json&limit=3`, {}, 4500);
          if (!wr.ok) return;
          const wj = await wr.json();
          const first = wj.search?.[0];
          if (!first?.id) return;
          if (!out.industry && first.description && /company|business|platform|software|agency|retail|service/i.test(first.description)) {
            out.industry = first.description;
          }
          const er = await extFetchTimed(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${first.id}&props=claims|labels&languages=en&format=json`, {}, 4500);
          if (!er.ok) return;
          const ej = await er.json();
          const ent = ej.entities?.[first.id];
          const p856 = ent?.claims?.P856?.[0]?.mainsnak?.datavalue?.value;
          if (!out.website && typeof p856 === 'string' && isSafeHttpUrl(p856)) out.website = p856;
          const p1329 = ent?.claims?.P1329?.[0]?.mainsnak?.datavalue?.value;
          if (!out.phoneNumber && typeof p1329 === 'string') out.phoneNumber = p1329;
          const p1128 = ent?.claims?.P1128?.[0]?.mainsnak?.datavalue?.value;
          if (!out.companySize && p1128?.amount) {
            const empNum = Number(String(p1128.amount).replace(/^\+/, ''));
            if (Number.isFinite(empNum) && empNum > 0) out.companySize = `${empNum.toLocaleString()} employees`;
          }
        } catch { /* ignore */ }
      })(),
      (async () => {
        try {
          const nr = await extFetchTimed(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(lookupQuery)}&format=json&addressdetails=1&extratags=1&limit=3`, { headers: { 'User-Agent': EXT_DISCOVERY_UA } }, 4500);
          if (!nr.ok) return;
          const items = await nr.json();
          const toks = tokenizeStrictTerms(lookupQuery);
          const match = (items || []).find((it) => {
            const hay = `${it.name || ''} ${it.display_name || ''}`.toLowerCase();
            return toks.length === 0 || toks.some((t) => hay.includes(t));
          });
          if (match) {
            if (!out.address && match.display_name) out.address = match.display_name;
            if (!out.cityStateCountry && match.address) {
              const csc = [match.address.city || match.address.town, match.address.state, match.address.country].filter(Boolean).join(', ');
              if (csc) out.cityStateCountry = csc;
            }
            const ph = match.extratags?.phone || match.extratags?.['contact:phone'];
            if (!out.phoneNumber && ph) out.phoneNumber = ph;
            const web = match.extratags?.website || match.extratags?.['contact:website'];
            if (!out.website && web && isSafeHttpUrl(web)) out.website = web;
            const em = match.extratags?.email || match.extratags?.['contact:email'];
            if (em) addEmailCandidate(em);
          }
        } catch { /* ignore */ }
      })(),
    ]);
  }

  // 3. Crawl the discovered official website (homepage + /contact, /about, /team)
  if (out.website && isSafeHttpUrl(out.website)) {
    try {
      const pages = [];
      const queue = [out.website];
      const visited = new Set();
      let primaryUrl = out.website;

      for (let i = 0; i < queue.length && pages.length < 5; i++) {
        const target = queue[i];
        if (visited.has(target) || !isSafeHttpUrl(target)) continue;
        visited.add(target);
        try {
          const r = await extFetchTimed(target, { method: 'GET', redirect: 'follow' }, 7500);
          if (!r.ok) {
            try { await r.body?.cancel?.(); } catch { /* ignore */ }
            continue;
          }
          const ct = r.headers.get('content-type') || '';
          if (!ct.includes('text/html') && !ct.includes('application/xhtml')) {
            try { await r.body?.cancel?.(); } catch { /* ignore */ }
            continue;
          }
          const html = await readResponseTextBounded(r, 420 * 1024);
          const fUrl = r.url || target;
          if (i === 0) primaryUrl = fUrl;
          pages.push({ url: fUrl, html });
          if (i === 0) {
            for (const cand of extractCrawlerCandidateLinks(html, fUrl).slice(0, 4)) {
              if (!visited.has(cand) && !queue.includes(cand)) queue.push(cand);
            }
          }
        } catch { /* ignore */ }
      }

      if (pages.length) {
        const contactRep = parseBusinessContactResearchFromPages(pages, primaryUrl, []);
        const collectorRep = parseBusinessCollectorFromPages(pages, primaryUrl, []);
        const cf = contactRep.fields;
        const colF = collectorRep.fields;

        if ((!out.entityName || parsed.platform !== 'linkedin-profile') && colF.companyName !== 'Not Found') {
          out.entityName = colF.companyName;
        }
        if (cf.officialWebsite !== 'Not Found') out.website = cf.officialWebsite;
        if (cf.businessEmail !== 'Not Found') addEmailCandidate(cf.businessEmail, false);
        if (cf.publicBusinessEmail !== 'Not Found') addEmailCandidate(cf.publicBusinessEmail, false);
        if (cf.officialContactEmail !== 'Not Found') addEmailCandidate(cf.officialContactEmail, false);
        if (cf.personalBusinessEmail !== 'Not Found') addEmailCandidate(cf.personalBusinessEmail, true);
        if (cf.publicProfessionalEmail !== 'Not Found') addEmailCandidate(cf.publicProfessionalEmail, true);
        for (const de of contactRep.discoveredEmails || []) {
          addEmailCandidate(de.email, de.department === 'Leadership / Team');
        }
        if (!out.phoneNumber && cf.phoneNumber !== 'Not Found') out.phoneNumber = cf.phoneNumber;
        if (!out.address && cf.fullAddress !== 'Not Found') out.address = cf.fullAddress;

        const cscParts = [
          cf.city !== 'Not Found' ? cf.city : '',
          cf.state !== 'Not Found' ? cf.state : '',
          cf.country !== 'Not Found' ? cf.country : '',
        ].filter(Boolean);
        if (!out.cityStateCountry && cscParts.length) out.cityStateCountry = cscParts.join(', ');

        if (!out.industry && cf.industry !== 'Not Found') out.industry = cf.industry;
        if (!out.industry && colF.businessCategory !== 'Not Found') out.industry = colF.businessCategory;
        if (!out.companySize && cf.companySize !== 'Not Found') out.companySize = cf.companySize;
        if (!out.linkedInUrl && cf.linkedInUrl !== 'Not Found') out.linkedInUrl = cf.linkedInUrl;
        if (!out.linkedInUrl && cf.companyLinkedIn !== 'Not Found') out.linkedInUrl = cf.companyLinkedIn;
        if (!out.facebookUrl && cf.facebookUrl !== 'Not Found') out.facebookUrl = cf.facebookUrl;
        if (!out.facebookUrl && colF.facebookPage !== 'Not Found') out.facebookUrl = colF.facebookPage;
        if (!out.contactPerson && cf.contactPerson !== 'Not Found') out.contactPerson = cf.contactPerson;
        if (!out.jobTitle && cf.jobTitle !== 'Not Found') out.jobTitle = cf.jobTitle;
        if (cf.sourceUrl !== 'Not Found') out.sourceUrl = cf.sourceUrl;
      }
    } catch {
      out.notes.push('Official website crawl timed out partially.');
    }
  }

  out.allEmails = Array.from(emailPool);
  if (!out.businessEmail && out.allEmails[0]) out.businessEmail = out.allEmails[0];
  if (!out.personalBusinessEmail && out.allEmails.length > 0) {
    out.personalBusinessEmail = out.allEmails.find((e) => e !== out.businessEmail) || out.allEmails[0];
  }
  if (!out.allEmails.length && !out.website) {
    out.notes.push('Public page restricts anonymous access; make sure you are signed into LinkedIn/Facebook in Chrome or supply a company page.');
  }
  return out;
}

const extMailHunterVisitedCache = new Map();
function getExtVisitedSet(runId, pageStart) {
  const key = runId || 'default';
  const now = Date.now();
  for (const [k, v] of extMailHunterVisitedCache.entries()) {
    if (now - v.ts > 15 * 60 * 1000) extMailHunterVisitedCache.delete(k);
  }
  if (!runId || pageStart === 0 || !extMailHunterVisitedCache.has(key)) {
    const entry = { visited: new Set(), ts: now };
    extMailHunterVisitedCache.set(key, entry);
    return entry.visited;
  }
  const existing = extMailHunterVisitedCache.get(key);
  existing.ts = now;
  return existing.visited;
}

async function navigateAndExtractGoogleSerpTab(tabState, targetUrl) {
  const isBlockedCaptcha = (text, href) =>
    /\/sorry\/|consent\.google\.com/i.test(href || '') ||
    /unusual traffic|about this page|before you continue to google|verify you are human/i.test(text || '');

  const navToken = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  if (tabState.tabId) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tabState.tabId },
        func: (tok) => {
          window.__mhNavToken = tok;
        },
        args: [navToken],
      });
    } catch {
      // ignore if previous tab was discarded
    }
  }

  let sawLoading = !tabState.tabId;
  let settleNav;
  const navPromise = new Promise((resolve) => {
    settleNav = resolve;
  });

  const onUpd = (tid, info) => {
    if (tid !== tabState.tabId) return;
    if (info.status === 'loading') sawLoading = true;
    if (info.status === 'complete' && sawLoading) {
      cleanupNav();
    }
  };
  const cleanupNav = () => {
    chrome.tabs.onUpdated.removeListener(onUpd);
    clearTimeout(navTimer);
    if (settleNav) settleNav();
  };
  const navTimer = setTimeout(cleanupNav, 8500);
  chrome.tabs.onUpdated.addListener(onUpd);

  if (!tabState.tabId) {
    const created = await chrome.tabs.create({ url: targetUrl, active: false });
    tabState.tabId = created.id;
  } else {
    await chrome.tabs.update(tabState.tabId, { url: targetUrl });
  }

  await navPromise;

  const execRes = await chrome.scripting.executeScript({
    target: { tabId: tabState.tabId },
    args: [navToken],
    func: async (expectedStaleToken) => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const unwrapHref = (raw) => {
        let u = raw || '';
        if (u.startsWith('/url?')) {
          try {
            u = new URL(u, 'https://www.google.com').searchParams.get('q') || new URL(u, 'https://www.google.com').searchParams.get('url') || '';
          } catch {
            u = '';
          }
        }
        return u;
      };

      for (let attempt = 0; attempt < 9; attempt++) {
        if (window.__mhNavToken !== expectedStaleToken) {
          const txt = document.body?.innerText || '';
          const hrefNow = location.href || '';
          if (
            /\/sorry\/|consent\.google\.com/i.test(hrefNow) ||
            /unusual traffic|about this page|before you continue to google|verify you are human|did not match any documents|no results containing all your search terms/i.test(txt) ||
            document.querySelectorAll('#search a h3, #rso a h3, div.MjjYud, div.N54PNb, div.tF2Cxc, div.Gx5Zad, div.g, div.ZINbbc').length > 0
          ) {
            break;
          }
        }
        await wait(300);
      }

      const href = location.href || '';
      const rawBodyText = document.body?.innerText || '';
      const noResults = /did not match any documents|no results containing all your search terms/i.test(rawBodyText);
      const cards = [];
      const seen = new Set();

      const cardNodes = Array.from(
        document.querySelectorAll('#search div.tF2Cxc, #search div.Gx5Zad, #search div.g, #main div.ZINbbc, #search div.MjjYud, #search div.N54PNb, #rso > div')
      );
      for (const node of cardNodes) {
        const headingLink =
          node.querySelector('a:has(h3)') ||
          node.querySelector('h3')?.closest('a') ||
          node.querySelector('a[href^="http"]') ||
          node.querySelector('a[href^="/url?"]');
        if (!headingLink) continue;
        const url = unwrapHref(headingLink.getAttribute('href') || '');
        if (!/^https?:\/\//i.test(url) || /google\.com|gstatic\.com|googleapis\.com|accounts\.google|support\.google/i.test(url)) {
          continue;
        }
        if (seen.has(url)) continue;
        seen.add(url);

        const h3 = node.querySelector('h3');
        const title = (h3?.textContent || headingLink.textContent || '').replace(/\s+/g, ' ').trim();
        if (!title) continue;
        const mailtoEmails = Array.from(node.querySelectorAll('a[href^="mailto:"]'))
          .map((a) => (a.getAttribute('href') || '').replace(/^mailto:/i, '').split('?')[0])
          .filter(Boolean);
        const cfHexes = Array.from(node.querySelectorAll('[data-cfemail]'))
          .map((el) => el.getAttribute('data-cfemail') || '')
          .filter(Boolean);
        const innerTxt = (node.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 1500);
        const contentTxt = (node.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 1500);
        const snippet = `${innerTxt} ${contentTxt !== innerTxt ? contentTxt : ''} ${mailtoEmails.join(' ')}`.trim();
        cards.push({ title, url, snippet, cfHexes });
      }

      const searchRoot = document.querySelector('#rso') || document.querySelector('#search') || document.querySelector('#main') || document.body;
      const rootMailtos = Array.from((searchRoot || document).querySelectorAll('a[href^="mailto:"]'))
        .map((a) => (a.getAttribute('href') || '').replace(/^mailto:/i, '').split('?')[0])
        .filter(Boolean)
        .join(' ');
      const rootCfHexes = Array.from((searchRoot || document).querySelectorAll('[data-cfemail]'))
        .map((el) => el.getAttribute('data-cfemail') || '')
        .filter(Boolean);
      const rootInner = (searchRoot?.innerText || rawBodyText || '').slice(0, 32000);
      const rootContent = (searchRoot?.textContent || '').replace(/\s+/g, ' ').slice(0, 32000);
      const visibleSearchText = `${rootInner} ${rootContent} ${rootMailtos}`;

      return {
        href,
        bodyText: rawBodyText.slice(0, 2000),
        visibleSearchText,
        rootCfHexes,
        noResults,
        cards,
      };
    },
  });

  const snap = execRes?.[0]?.result;
  if (!snap) return { captcha: false, noResults: false, hits: [], pageEmails: [] };
  if (isBlockedCaptcha(snap.bodyText, snap.href)) {
    return { captcha: true, noResults: false, hits: [], pageEmails: [] };
  }
  const hits = (snap.cards || []).map((c) => {
    const cfDecoded = (c.cfHexes || []).map((hx) => decodeCloudflareEmailHex(hx)).filter(Boolean);
    return {
      title: c.title,
      url: c.url,
      snippet: c.snippet,
      emails: Array.from(new Set([...extractCleanedEmails(`${c.title} ${c.snippet}`), ...cfDecoded.flatMap((x) => extractCleanedEmails(x))])),
    };
  });
  const cardEmailSet = new Set(hits.flatMap((h) => h.emails));
  const fullText = snap.visibleSearchText || '';
  const extraCfEmails = (snap.rootCfHexes || []).map((hx) => decodeCloudflareEmailHex(hx)).filter(Boolean).flatMap((x) => extractCleanedEmails(x));
  const pageEmails = Array.from(new Set([...extractCleanedEmails(fullText), ...extraCfEmails]))
    .filter((e) => !cardEmailSet.has(e))
    .map((email) => {
      const idx = fullText.toLowerCase().indexOf(email.toLowerCase());
      const ctxWin = idx > -1
        ? fullText.slice(Math.max(0, idx - 450), Math.min(fullText.length, idx + 450))
        : fullText.slice(0, 1500);
      return { email, context: ctxWin };
    });
  return {
    captcha: false,
    noResults: Boolean(snap.noResults),
    hits,
    pageEmails,
  };
}

async function navigateAndExtractBingSerpTab(tabState, targetUrl) {
  const isBlockedCaptcha = (text, href) =>
    /turnstile|verify you are human|one last step|unusual traffic/i.test(text || '') ||
    /\/ck\/captcha|challenges\.cloudflare\.com/i.test(href || '');

  const navToken = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  if (tabState.tabId) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tabState.tabId },
        func: (tok) => {
          window.__mhBingToken = tok;
        },
        args: [navToken],
      });
    } catch {
      // ignore discarded tab
    }
  }

  let sawLoading = !tabState.tabId;
  let settleNav;
  const navPromise = new Promise((resolve) => {
    settleNav = resolve;
  });

  const onUpd = (tid, info) => {
    if (tid !== tabState.tabId) return;
    if (info.status === 'loading') sawLoading = true;
    if (info.status === 'complete' && sawLoading) {
      cleanupNav();
    }
  };
  const cleanupNav = () => {
    chrome.tabs.onUpdated.removeListener(onUpd);
    clearTimeout(navTimer);
    if (settleNav) settleNav();
  };
  const navTimer = setTimeout(cleanupNav, 8500);
  chrome.tabs.onUpdated.addListener(onUpd);

  if (!tabState.tabId) {
    const created = await chrome.tabs.create({ url: targetUrl, active: false });
    tabState.tabId = created.id;
  } else {
    await chrome.tabs.update(tabState.tabId, { url: targetUrl });
  }

  await navPromise;

  const execRes = await chrome.scripting.executeScript({
    target: { tabId: tabState.tabId },
    args: [navToken],
    func: async (expectedStaleToken) => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      for (let attempt = 0; attempt < 9; attempt++) {
        if (window.__mhBingToken !== expectedStaleToken) {
          const txt = document.body?.innerText || '';
          const hrefNow = location.href || '';
          if (
            /turnstile|verify you are human|one last step|there are no results for/i.test(txt) ||
            /captcha/i.test(hrefNow) ||
            document.querySelectorAll('ol#b_results li.b_algo').length > 0
          ) {
            break;
          }
        }
        await wait(300);
      }

      const href = location.href || '';
      const rawBodyText = document.body?.innerText || '';
      const noResults = /there are no results for/i.test(rawBodyText);
      const cards = [];
      const seen = new Set();

      const cardNodes = Array.from(document.querySelectorAll('ol#b_results li.b_algo'));
      for (const node of cardNodes) {
        const headingLink = node.querySelector('h2 a[href]') || node.querySelector('a[href^="http"]');
        if (!headingLink) continue;
        const rawHref = headingLink.getAttribute('href') || '';
        const title = (headingLink.textContent || '').replace(/\s+/g, ' ').trim();
        if (!rawHref || !title || seen.has(rawHref)) continue;
        seen.add(rawHref);

        const mailtoEmails = Array.from(node.querySelectorAll('a[href^="mailto:"]'))
          .map((a) => (a.getAttribute('href') || '').replace(/^mailto:/i, '').split('?')[0])
          .filter(Boolean);
        const cfHexes = Array.from(node.querySelectorAll('[data-cfemail]'))
          .map((el) => el.getAttribute('data-cfemail') || '')
          .filter(Boolean);
        const capNode = node.querySelector('.b_caption') || node;
        const innerTxt = (capNode.innerText || node.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 1500);
        const contentTxt = (capNode.textContent || node.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 1500);
        const citeTxt = (node.querySelector('cite')?.textContent || '').trim();
        const snippet = `${citeTxt} ${innerTxt} ${contentTxt !== innerTxt ? contentTxt : ''} ${mailtoEmails.join(' ')}`.trim();
        cards.push({ title, url: rawHref, snippet, cfHexes });
      }

      const rootEl = document.querySelector('#b_results') || document.body;
      const rootMailtos = Array.from((rootEl || document).querySelectorAll('a[href^="mailto:"]'))
        .map((a) => (a.getAttribute('href') || '').replace(/^mailto:/i, '').split('?')[0])
        .filter(Boolean)
        .join(' ');
      const rootCfHexes = Array.from((rootEl || document).querySelectorAll('[data-cfemail]'))
        .map((el) => el.getAttribute('data-cfemail') || '')
        .filter(Boolean);
      const visibleSearchText = `${(rootEl?.innerText || rawBodyText || '').slice(0, 32000)} ${(rootEl?.textContent || '').replace(/\s+/g, ' ').slice(0, 32000)} ${rootMailtos}`;

      return {
        href,
        bodyText: rawBodyText.slice(0, 2000),
        visibleSearchText,
        rootCfHexes,
        noResults,
        cards,
      };
    },
  });

  const snap = execRes?.[0]?.result;
  if (!snap) return { captcha: false, noResults: false, hits: [], pageEmails: [] };
  if (isBlockedCaptcha(snap.bodyText, snap.href)) {
    return { captcha: true, noResults: false, hits: [], pageEmails: [] };
  }
  const hits = (snap.cards || [])
    .map((c) => {
      const resolvedUrl = decodeBingRedirectUrl(c.url);
      if (!/^https?:\/\//i.test(resolvedUrl) || /(?:bing|microsoft|msn)\.com/i.test(resolvedUrl)) return null;
      const cfDecoded = (c.cfHexes || []).map((hx) => decodeCloudflareEmailHex(hx)).filter(Boolean);
      return {
        title: c.title,
        url: resolvedUrl,
        snippet: c.snippet,
        emails: Array.from(new Set([...extractCleanedEmails(`${c.title} ${c.snippet}`), ...cfDecoded.flatMap((x) => extractCleanedEmails(x))])),
      };
    })
    .filter(Boolean);

  const cardEmailSet = new Set(hits.flatMap((h) => h.emails));
  const fullText = snap.visibleSearchText || '';
  const extraCfEmails = (snap.rootCfHexes || []).map((hx) => decodeCloudflareEmailHex(hx)).filter(Boolean).flatMap((x) => extractCleanedEmails(x));
  const pageEmails = Array.from(new Set([...extractCleanedEmails(fullText), ...extraCfEmails]))
    .filter((e) => !cardEmailSet.has(e))
    .map((email) => {
      const idx = fullText.toLowerCase().indexOf(email.toLowerCase());
      const ctxWin = idx > -1
        ? fullText.slice(Math.max(0, idx - 450), Math.min(fullText.length, idx + 450))
        : fullText.slice(0, 1500);
      return { email, context: ctxWin };
    });

  return {
    captcha: false,
    noResults: Boolean(snap.noResults),
    hits,
    pageEmails,
  };
}

async function huntNicheMailsExt({
  niche,
  cityLocation,
  domains,
  platform,
  targetPages = 100,
  pageStart = 0,
  pageCount = 10,
  runId = '',
}) {
  const allowedDomains = new Set(domains);
  const cityShort = cityLocation
    ? cityLocation.split(',').map((s) => s.trim()).filter(Boolean)[0] || cityLocation
    : 'Global';

  const { queries, plan } = buildMailHunterSearchPlan({
    niche,
    cityLocation,
    domains,
    platform,
    targetPages,
  });
  const batchPlan = plan.slice(pageStart, pageStart + pageCount);
  const batchIndex = Math.floor(pageStart / Math.max(1, pageCount));
  const visitedSet = getExtVisitedSet(runId, pageStart);

  const leadMap = new Map();
  const warnings = [];
  let sourcesChecked = 0;

  const candidatePagesMap = new Map();
  const queueCandidatePage = (rawUrl, title, contextHint, relaxedLoc, sourceTag = '') => {
    const cleanUrl = String(rawUrl || '').trim();
    if (!/^https?:\/\//i.test(cleanUrl)) return;
    if (
      /google\.com\/|bing\.com|yahoo\.com|duckduckgo\.com|sharer|share\.php|intent\/tweet|accounts\.google|support\.google|maps\.google|play\.google/i.test(
        cleanUrl
      )
    ) {
      return;
    }
    let normKey = cleanUrl;
    try {
      const u = new URL(cleanUrl);
      normKey = `${u.origin}${u.pathname.replace(/\/+$/, '')}`;
    } catch {
      normKey = cleanUrl;
    }
    if (visitedSet.has(normKey) || candidatePagesMap.has(cleanUrl)) return;
    visitedSet.add(normKey);
    candidatePagesMap.set(cleanUrl, {
      url: cleanUrl,
      title: String(title || '').slice(0, 140),
      contextHint: String(contextHint || '').slice(0, 600),
      relaxedLoc: Boolean(relaxedLoc),
      score: scoreMailHunterCandidateUrl(cleanUrl, sourceTag, platform),
    });
  };

  const tryAddLead = (email, businessName, sourceUrl, snippet, relaxedSerpLocation = false) => {
    const clean = normalizeSingleCleanedEmail(email);
    if (!clean || leadMap.has(clean)) return false;
    if (
      !matchesStrictDomainAndRelevance(
        clean,
        allowedDomains,
        niche,
        cityLocation,
        `${businessName} ${snippet}`,
        sourceUrl,
        platform,
        { relaxedSerpLocation }
      )
    ) {
      return false;
    }
    const dom = clean.split('@')[1] || '';
    let detectedPlatform = 'Web';
    if (/facebook\.com|fb\.com/i.test(sourceUrl)) detectedPlatform = 'Facebook';
    else if (/linkedin\.com/i.test(sourceUrl)) detectedPlatform = 'LinkedIn';
    else if (/instagram\.com/i.test(sourceUrl)) detectedPlatform = 'Instagram';
    else if (/twitter\.com|x\.com/i.test(sourceUrl)) detectedPlatform = 'X / Twitter';
    else if (/youtube\.com|youtu\.be/i.test(sourceUrl)) detectedPlatform = 'YouTube';
    else if (/yellowpages\.com/i.test(sourceUrl)) detectedPlatform = 'YellowPages';
    else if (/dexknows\.com/i.test(sourceUrl)) detectedPlatform = 'DexKnows';
    else if (/superpages\.com/i.test(sourceUrl)) detectedPlatform = 'Superpages';
    else if (/hotfrog\./i.test(sourceUrl)) detectedPlatform = 'Hotfrog';
    else if (/openstreetmap|komoot\.io/i.test(sourceUrl)) detectedPlatform = 'OpenStreetMap';

    leadMap.set(clean, {
      email: clean,
      city: cityShort,
      niche,
      domain: dom,
      businessName: businessName || clean.split('@')[0],
      platform: detectedPlatform,
      sourceUrl,
      snippet: String(snippet || '').slice(0, 180),
    });
    return true;
  };

  const fetchExtDirResilient = async (url, timeoutMs = 10000) => {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        sourcesChecked++;
        const r = await extFetchTimed(url, {}, attempt === 0 ? timeoutMs : timeoutMs + 2000);
        if (r.ok) return r;
        if (r.status >= 400 && r.status < 429) return null;
      } catch {
        // retry once on transient directory timeout
      }
    }
    return null;
  };

  const runExtBoundedPool = async (items, concurrency, staggerMs, fn) => {
    let idx = 0;
    const workers = Array.from({ length: Math.min(concurrency, items.length) }, async (_, wIdx) => {
      if (wIdx > 0 && staggerMs > 0) {
        await new Promise((r) => setTimeout(r, wIdx * staggerMs));
      }
      while (idx < items.length) {
        const current = items[idx++];
        await fn(current);
        if (staggerMs > 0 && idx < items.length) {
          await new Promise((r) => setTimeout(r, staggerMs));
        }
      }
    });
    await Promise.all(workers);
  };

  const googleTargets = batchPlan.filter((t) => t.engine === 'google');
  const otherTargets = batchPlan.filter((t) => t.engine !== 'google');
  const bingTabQueue = [];

  // 1. Scan Bing / other SERP snippets via fast fetch, queueing Bing live-tab fallback if bot-decoy/empty
  const otherSerpPromise = Promise.all(
    otherTargets.map(async (target) => {
      try {
        const r = await extFetchTimed(target.url, {}, 4500);
        sourcesChecked++;
        if (!r.ok) {
          if (target.engine === 'bing') bingTabQueue.push(target);
          return;
        }
        const html = await readResponseTextBounded(r, 240 * 1024);
        let hits = [];
        if (target.engine === 'bing') hits = parseBingSerpHits(html);
        else if (target.engine === 'yahoo') hits = parseYahooSerpHits(html);
        else if (target.engine === 'ddg') hits = parseDuckDuckGoHits(html);

        const relevantHits = hits.filter((h) =>
          hasAnyNicheOrPlatformSignal(`${h.title} ${h.snippet} ${h.url}`, niche, platform)
        );
        if (target.engine === 'bing' && relevantHits.length === 0) {
          bingTabQueue.push(target);
          return;
        }

        for (const h of relevantHits) {
          let added = false;
          for (const em of h.emails) {
            if (tryAddLead(em, h.title, h.url, `${h.title} ${h.snippet}`, true)) added = true;
          }
          if (!added) {
            queueCandidatePage(h.url, h.title, `${niche} ${cityLocation} ${h.snippet}`, true, `serp_${target.engine}`);
          }
        }
      } catch {
        if (target.engine === 'bing') bingTabQueue.push(target);
      }
    })
  );

  // 2. Scan Google SERP via live Chrome background tab; if Google prompts CAPTCHA, seamlessly convert remaining Google queries into live Bing tab scrapes
  const googleAndBingTabPromise = (async () => {
    const googleTabState = { tabId: null };
    const bingTabState = { tabId: null };
    let googleCaptchaHit = false;
    const exhaustedQueries = new Set();

    const ingestSerpResult = (tabRes, target, engineTag) => {
      const hits = (tabRes?.hits || []).filter((h) =>
        hasAnyNicheOrPlatformSignal(`${h.title} ${h.snippet} ${h.url}`, niche, platform)
      );
      const pageEmails = tabRes?.pageEmails || [];
      for (const h of hits) {
        let added = false;
        for (const em of h.emails) {
          if (tryAddLead(em, h.title, h.url, `${h.title} ${h.snippet}`, true)) added = true;
        }
        if (!added) {
          queueCandidatePage(h.url, h.title, `${niche} ${cityLocation} ${h.snippet}`, true, `serp_${engineTag}`);
        }
      }
      for (const item of pageEmails) {
        tryAddLead(item.email, `${niche} (${cityShort})`, target.url, `${niche} ${cityLocation} ${item.context}`, true);
      }
      return hits.length;
    };

    try {
      for (let gIdx = 0; gIdx < googleTargets.length; gIdx++) {
        const target = googleTargets[gIdx];
        if (exhaustedQueries.has(target.query)) continue;
        if (googleCaptchaHit) {
          const offset = Math.max(0, (target.serpPage - 1) * 10);
          bingTabQueue.push({
            engine: 'bing',
            query: target.query,
            serpPage: target.serpPage,
            url: `https://www.bing.com/search?q=${encodeURIComponent(target.query)}&first=${offset + 1}&count=20&mkt=en-US&setlang=en`,
          });
          continue;
        }
        if (gIdx > 0) await new Promise((r) => setTimeout(r, 220));

        try {
          const tabRes = await navigateAndExtractGoogleSerpTab(googleTabState, target.url);
          sourcesChecked++;
          if (tabRes.captcha) {
            googleCaptchaHit = true;
            warnings.push('Google Search requested human verification on a page; seamlessly switching remaining SERP queries to live Bing browser tabs & directories.');
            const offset = Math.max(0, (target.serpPage - 1) * 10);
            bingTabQueue.push({
              engine: 'bing',
              query: target.query,
              serpPage: target.serpPage,
              url: `https://www.bing.com/search?q=${encodeURIComponent(target.query)}&first=${offset + 1}&count=20&mkt=en-US&setlang=en`,
            });
          } else {
            const kept = ingestSerpResult(tabRes, target, 'google');
            if (tabRes.noResults || (target.serpPage >= 3 && kept === 0 && !tabRes.hits?.length)) {
              exhaustedQueries.add(target.query);
            }
          }
        } catch {
          // ignore background tab hiccup
        }
      }

      // Wait for fast Bing fetch checks so we know which Bing queries need live Chrome tab rendering
      await otherSerpPromise;

      const bingSeenUrls = new Set();
      let bingCaptchaHit = false;
      let bingRendered = 0;
      for (const bTarget of bingTabQueue) {
        if (bingCaptchaHit || bingRendered >= 8) break;
        if (!bTarget?.url || bingSeenUrls.has(bTarget.url)) continue;
        bingSeenUrls.add(bTarget.url);
        bingRendered++;
        try {
          if (bingRendered > 1) await new Promise((r) => setTimeout(r, 200));
          const tabRes = await navigateAndExtractBingSerpTab(bingTabState, bTarget.url);
          sourcesChecked++;
          if (tabRes.captcha) {
            bingCaptchaHit = true;
          } else {
            ingestSerpResult(tabRes, bTarget, 'bing');
          }
        } catch {
          // ignore Bing tab hiccup
        }
      }
    } finally {
      if (googleTabState.tabId !== null) {
        try {
          await chrome.tabs.remove(googleTabState.tabId);
        } catch {
          // ignore
        }
      }
      if (bingTabState.tabId !== null) {
        try {
          await chrome.tabs.remove(bingTabState.tabId);
        } catch {
          // ignore
        }
      }
    }
  })();

  // 3. Expanded paginated business directory discovery with rate-safe bounded pools (Hotfrog concurrency=2 + Thryv YP/DK/SP concurrency=2 + OSM)
  const directoryDiscoveryPromise = (async () => {
    const ypAll = resolveYellowPagesSearchUrls(niche, cityLocation);
    const dkAll = resolveDexKnowsSearchUrls(niche, cityLocation);
    const hfAll = resolveHotfrogSearchUrls(niche, cityLocation);
    const spAll = resolveSuperpagesSearchUrls(niche, cityLocation);
    const osmQueries = resolveOsmBatchQueries(niche, cityLocation, batchIndex);

    const ypBatch = ypAll.length ? Array.from({ length: 2 }, (_, k) => ypAll[(batchIndex * 2 + k) % ypAll.length]) : [];
    const dkBatch = dkAll.length ? Array.from({ length: 2 }, (_, k) => dkAll[(batchIndex * 2 + k) % dkAll.length]) : [];
    const hfBatch = hfAll.length ? Array.from({ length: 6 }, (_, k) => hfAll[(batchIndex * 6 + k) % hfAll.length]) : [];
    const spBatch = spAll.length ? Array.from({ length: 2 }, (_, k) => spAll[(batchIndex * 2 + k) % spAll.length]) : [];

    const hotfrogPool = runExtBoundedPool(hfBatch, 2, 120, async (hfUrl) => {
      const r = await fetchExtDirResilient(hfUrl, 10000);
      if (!r) return;
      try {
        const origin = new URL(hfUrl).origin;
        const cards = parseHotfrogListingCards(await readResponseTextBounded(r, 260 * 1024), origin);
        for (const c of cards) {
          const socialCtx = c.socialLinks?.length ? ` ${c.socialLinks.join(' ')}` : '';
          const ctx = `${c.businessName} ${c.address} ${c.description} ${niche} ${cityLocation}${socialCtx}`;
          const cardSrc =
            platform !== 'all' && c.socialLinks?.find((su) => matchesTargetPlatform(su, platform))
              ? c.socialLinks.find((su) => matchesTargetPlatform(su, platform))
              : c.website || c.detailUrl;
          let added = false;
          for (const em of c.emails) {
            if (tryAddLead(em, c.businessName, cardSrc, ctx, true)) added = true;
          }
          if (!added) {
            for (const su of c.socialLinks || []) {
              queueCandidatePage(su, c.businessName, ctx, true, 'hotfrog_social');
            }
            if (c.website) queueCandidatePage(c.website, c.businessName, ctx, true, 'hotfrog_site');
            if (c.detailUrl && c.detailUrl !== origin) queueCandidatePage(c.detailUrl, c.businessName, ctx, true, 'hotfrog_detail');
          }
        }
      } catch {
        // ignore
      }
    });

    const thryvTasks = [
      ...ypBatch.map((url) => ({ kind: 'yp', url })),
      ...dkBatch.map((url) => ({ kind: 'dk', url })),
      ...spBatch.map((url) => ({ kind: 'sp', url })),
    ];

    const thryvPool = runExtBoundedPool(thryvTasks, 2, 150, async (task) => {
      const r = await fetchExtDirResilient(task.url, 9000);
      if (!r) return;
      try {
        const html = await readResponseTextBounded(r, 260 * 1024);
        if (task.kind === 'yp') {
          const parsed = parseYellowPagesExternalSites(html);
          for (const mip of parsed.detailPages.slice(0, 14)) {
            queueCandidatePage(mip, `${niche} (${cityShort})`, `${niche} ${cityLocation} yellowpages.com`, true, 'yp_mip');
          }
          for (const site of parsed.websites.slice(0, 26)) {
            queueCandidatePage(site, `${niche} (${cityShort})`, `${niche} ${cityLocation} yellowpages.com`, true, 'yp_site');
          }
        } else if (task.kind === 'dk') {
          const parsed = parseDexKnowsExternalSites(html);
          for (const bp of parsed.detailPages.slice(0, 10)) {
            queueCandidatePage(bp, `${niche} (${cityShort})`, `${niche} ${cityLocation} dexknows.com`, true, 'dk_bp');
          }
          for (const site of parsed.websites.slice(0, 22)) {
            queueCandidatePage(site, `${niche} (${cityShort})`, `${niche} ${cityLocation} dexknows.com`, true, 'dk_site');
          }
        } else {
          const parsed = parseSuperpagesDetailsAndSites(html);
          for (const bp of parsed.detailPages.slice(0, 10)) {
            queueCandidatePage(bp, `${niche} (${cityShort})`, `${niche} ${cityLocation} superpages.com`, true, 'sp_bp');
          }
          for (const site of parsed.websites.slice(0, 22)) {
            queueCandidatePage(site, `${niche} (${cityShort})`, `${niche} ${cityLocation} superpages.com`, true, 'sp_site');
          }
        }
      } catch {
        // ignore
      }
    });

    const osmPromise = Promise.all(
      osmQueries.map(async (osmQ) => {
        try {
          const osmUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(osmQ)}&format=json&addressdetails=1&extratags=1&limit=40`;
          sourcesChecked++;
          const r = await extFetchTimed(osmUrl, { headers: { 'User-Agent': EXT_DISCOVERY_UA } }, 5000);
          if (!r.ok) return;
          const items = await r.json();
          if (!Array.isArray(items)) return;
          for (const item of items) {
            const name = String(item?.display_name || item?.name || '').split(',')[0].trim();
            const extratags = item?.extratags || {};
            const rawEmail = extratags.email || extratags['contact:email'] || '';
            const website = extratags.website || extratags['contact:website'] || extratags.url || '';
            const ctx = `${item?.display_name || ''} ${niche} ${cityLocation}`;
            let added = false;
            if (rawEmail) {
              for (const em of extractCleanedEmails(rawEmail)) {
                if (tryAddLead(em, name, website || 'https://www.openstreetmap.org', ctx, true)) added = true;
              }
            }
            if (!added && website) {
              queueCandidatePage(website, name || `${niche} (${cityShort})`, ctx, true, 'osm_site');
            }
          }
        } catch {
          // ignore
        }
      })
    );

    await Promise.all([hotfrogPool, thryvPool, osmPromise]);
  })();

  await Promise.all([otherSerpPromise, googleAndBingTabPromise, directoryDiscoveryPromise]);

  // 4. Priority-sort candidate queue (SERP, Hotfrog, Social & SMB builders FIRST) and deep-crawl up to 36 pages
  const candidateList = Array.from(candidatePagesMap.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 36);
  for (let i = 0; i < candidateList.length; i += 12) {
    const chunk = candidateList.slice(i, i + 12);
    await Promise.all(
      chunk.map(async (cand) => {
        try {
          const isFb = /facebook\.com\//i.test(cand.url) && !/mbasic\.facebook\.com/i.test(cand.url);
          const fetchTarget = isFb ? cand.url.replace('://www.facebook.com/', '://mbasic.facebook.com/') : cand.url;
          let r = await extFetchTimed(fetchTarget, { method: 'GET', redirect: 'follow' }, 3800);
          if (!r.ok && isFb) {
            r = await extFetchTimed(cand.url, { method: 'GET', redirect: 'follow' }, 3800);
          }
          sourcesChecked++;
          if (!r.ok) {
            try { await r.body?.cancel?.(); } catch { /* ignore */ }
            return;
          }
          const ct = r.headers.get('content-type') || '';
          if (ct && !ct.includes('text/html') && !ct.includes('text/plain') && !ct.includes('application/xhtml')) {
            try { await r.body?.cancel?.(); } catch { /* ignore */ }
            return;
          }
          const finalUrl = r.url || cand.url;
          const html = await readResponseTextBounded(r, 260 * 1024);
          const signals = extractWebsiteContactSignals(html, finalUrl);
          const ctx = `${cand.title} ${cand.contextHint} ${signals.title} ${signals.plainSummary} ${signals.socialLinks.join(' ')}`;

          const preferredSource =
            platform !== 'all' && !matchesTargetPlatform(finalUrl, platform)
              ? signals.socialLinks.find((su) => matchesTargetPlatform(su, platform)) || finalUrl
              : finalUrl;

          let foundMatching = false;
          for (const em of signals.emails) {
            if (tryAddLead(em, signals.title || cand.title, preferredSource, ctx, cand.relaxedLoc)) {
              foundMatching = true;
            }
          }

          if (!foundMatching) {
            let subpages = signals.contactLinks.slice(0, 2);
            if (!subpages.length && !/yellowpages\.com|dexknows\.com|hotfrog\.|superpages\.com|facebook\.com|instagram\.com|linkedin\.com/i.test(finalUrl)) {
              try {
                const orig = new URL(finalUrl).origin;
                subpages = [`${orig}/contact`, `${orig}/about`];
              } catch {
                subpages = [];
              }
            }
            await Promise.all(
              subpages.map(async (subUrl) => {
                try {
                  const sr = await extFetchTimed(subUrl, { method: 'GET', redirect: 'follow' }, 3000);
                  sourcesChecked++;
                  if (!sr.ok) {
                    try { await sr.body?.cancel?.(); } catch { /* ignore */ }
                    return;
                  }
                  const sct = sr.headers.get('content-type') || '';
                  if (sct && !sct.includes('text/html') && !sct.includes('application/xhtml')) {
                    try { await sr.body?.cancel?.(); } catch { /* ignore */ }
                    return;
                  }
                  const subFinal = sr.url || subUrl;
                  const subSignals = extractWebsiteContactSignals(await readResponseTextBounded(sr, 220 * 1024), subFinal);
                  const subCtx = `${cand.title} ${cand.contextHint} ${subSignals.title} ${subSignals.plainSummary} ${signals.socialLinks.join(' ')} ${subSignals.socialLinks.join(' ')}`;
                  const subPreferred =
                    platform !== 'all' && !matchesTargetPlatform(subFinal, platform)
                      ? [...signals.socialLinks, ...subSignals.socialLinks].find((su) => matchesTargetPlatform(su, platform)) || subFinal
                      : subFinal;
                  for (const em of subSignals.emails) {
                    tryAddLead(em, cand.title || subSignals.title, subPreferred, subCtx, cand.relaxedLoc);
                  }
                } catch {
                  // ignore subpage error
                }
              })
            );
          }
        } catch {
          // ignore site crawl timeout
        }
      })
    );
  }

  const leads = Array.from(leadMap.values());
  const nextPageStart = pageStart + batchPlan.length < plan.length ? pageStart + batchPlan.length : null;
  if (!leads.length && nextPageStart === null && !warnings.length) {
    warnings.push(
      'Completed scanning all planned search result pages and business directories. Try adding more email providers or switching platform to "All Public Web & Directories".'
    );
  }

  return {
    niche,
    cityLocation,
    domains,
    platform,
    queriesUsed: queries,
    sourcesChecked,
    pagesScanned: batchPlan.length,
    totalPlannedPages: plan.length,
    nextPageStart,
    leads,
    warnings,
  };
}

async function enrichB2BLeadExt(inputLead, backendUrl = '') {
  const cleanBackend = String(backendUrl || '').trim().replace(/\/+$/, '');
  if (cleanBackend && isPublicHttpUrl(cleanBackend)) {
    try {
      const r = await extFetchTimed(
        `${cleanBackend}/api/enrich-lead`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lead: inputLead }),
        },
        14000
      );
      if (r.ok) {
        const j = await r.json();
        if (j && j.ok && j.result && j.result.status !== 'failed') return j.result;
      }
    } catch {
      // fall through to local extension crawler
    }
  }

  const now = new Date().toISOString();
  const s = (v) => String(v || '').trim();
  const cleanFoundVal = (val) => {
    const str = String(val || '').trim();
    return !str || /^not found$/i.test(str) ? '' : str;
  };
  const origCompany = s(inputLead.companyName);
  let targetWebsite = normalizeWebsiteUrl(s(inputLead.website || inputLead.officialWebsite));
  const origEmail = s(inputLead.businessEmail).toLowerCase();
  const origPhone = s(inputLead.phoneNumber);
  const origLinkedIn = s(inputLead.linkedInUrl);

  if (!targetWebsite && origEmail.includes('@')) {
    const dom = origEmail.split('@')[1]?.toLowerCase() || '';
    if (dom && !FREE_EMAIL_PROVIDERS.has(dom)) {
      targetWebsite = `https://${dom}`;
    }
  }

  const fields = {
    companyName: origCompany,
    officialWebsite: targetWebsite,
    businessEmail: origEmail,
    phoneNumber: origPhone,
    address: s(inputLead.address),
    city: s(inputLead.city),
    state: s(inputLead.state),
    country: s(inputLead.country),
    industry: s(inputLead.industry),
    businessCategory: s(inputLead.businessCategory),
    companyDescription: '',
    companySize: '',
    yearFounded: '',
    linkedInUrl: origLinkedIn,
    facebookUrl: '',
    instagramUrl: '',
    twitterUrl: '',
    otherSocialUrls: '',
    contactPerson: s(inputLead.contactPerson),
    jobTitle: s(inputLead.jobTitle),
    personalBusinessEmail: '',
    contactLinkedInUrl: '',
    sourceUrl: targetWebsite || origLinkedIn,
  };

  const fieldMeta = {};
  for (const [k, v] of Object.entries(fields)) {
    fieldMeta[k] = {
      value: v,
      sourceUrl: v ? 'User Input' : '',
      verificationStatus: v ? 'Unverified' : 'Not Found',
      confidence: v ? 'Provided' : 'None',
      lastChecked: now,
    };
  }

  const warnings = [];
  const scannedPages = [];
  const newlyDiscoveredFields = [];

  const updateField = (key, val, sourceUrl, verificationStatus, confidence) => {
    const clean = cleanFoundVal(val);
    if (!clean) return;
    const prev = fields[key];
    if (!prev) {
      fields[key] = clean;
      if (!newlyDiscoveredFields.includes(key)) newlyDiscoveredFields.push(key);
      fieldMeta[key] = { value: clean, sourceUrl, verificationStatus, confidence, lastChecked: now };
    } else if (prev.toLowerCase() !== clean.toLowerCase() && ['companyName', 'officialWebsite', 'businessEmail'].includes(key)) {
      const normUrl = (u) => String(u || '').trim().toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, '');
      if (key === 'officialWebsite' && normUrl(prev) === normUrl(clean)) {
        fieldMeta[key] = { value: prev, sourceUrl, verificationStatus: 'Verified', confidence: 'High (Matched)', lastChecked: now };
        return;
      }
      warnings.push(`Potential conflict on ${key}: input "${prev}" vs public source "${clean}".`);
      fieldMeta[key] = {
        value: prev,
        sourceUrl,
        verificationStatus: 'Conflicting Information',
        confidence: 'Low (Conflict Detected)',
        lastChecked: now,
      };
    } else if (prev.toLowerCase() === clean.toLowerCase()) {
      fieldMeta[key] = { value: prev, sourceUrl, verificationStatus: 'Verified', confidence: 'High (Matched)', lastChecked: now };
    }
  };

  // Stage 1: If LinkedIn URL provided without website, resolve via huntSingleSocialUrlExt
  let derivedQueryFromSocial = '';
  if (!targetWebsite && origLinkedIn) {
    try {
      const liRes = await huntSingleSocialUrlExt(origLinkedIn);
      if (liRes && !liRes.error) {
        const liSrc = liRes.sourceUrl || origLinkedIn;
        if (liRes.entityName) {
          derivedQueryFromSocial = liRes.entityName;
          updateField('companyName', liRes.entityName, liSrc, 'Publicly Listed', 'Medium (LinkedIn)');
        }
        if (liRes.website && isSafeHttpUrl(normalizeWebsiteUrl(liRes.website))) {
          targetWebsite = normalizeWebsiteUrl(liRes.website);
          updateField('officialWebsite', targetWebsite, liSrc, 'Publicly Listed', 'High (LinkedIn)');
        }
        if (liRes.businessEmail) updateField('businessEmail', liRes.businessEmail, liSrc, 'Publicly Listed', 'Medium (LinkedIn)');
        if (liRes.phoneNumber) updateField('phoneNumber', liRes.phoneNumber, liSrc, 'Publicly Listed', 'Medium (LinkedIn)');
        if (liRes.address) updateField('address', liRes.address, liSrc, 'Publicly Listed', 'Medium (LinkedIn)');
        if (liRes.industry) {
          updateField('industry', liRes.industry, liSrc, 'Publicly Listed', 'Medium (LinkedIn)');
          updateField('businessCategory', liRes.industry, liSrc, 'Publicly Listed', 'Medium (LinkedIn)');
        }
        if (liRes.companySize) updateField('companySize', liRes.companySize, liSrc, 'Publicly Listed', 'Medium (LinkedIn)');
        if (liRes.facebookUrl) updateField('facebookUrl', liRes.facebookUrl, liSrc, 'Publicly Listed', 'Medium (LinkedIn)');
        if (liRes.contactPerson) updateField('contactPerson', liRes.contactPerson, liSrc, 'Publicly Listed', 'Medium (LinkedIn)');
        if (liRes.jobTitle) updateField('jobTitle', liRes.jobTitle, liSrc, 'Publicly Listed', 'Medium (LinkedIn)');
        if (liRes.personalBusinessEmail) updateField('personalBusinessEmail', liRes.personalBusinessEmail, liSrc, 'Publicly Listed', 'Medium (LinkedIn)');
        if (liRes.cityStateCountry && !fields.city) {
          const pts = liRes.cityStateCountry.split(',').map((pt) => pt.trim()).filter(Boolean);
          if (pts[0]) updateField('city', pts[0], liSrc, 'Partially Verified', 'Medium');
          if (pts[1] && pts.length >= 3) updateField('state', pts[1], liSrc, 'Partially Verified', 'Medium');
          if (pts[pts.length - 1] && pts.length >= 2) updateField('country', pts[pts.length - 1], liSrc, 'Partially Verified', 'Medium');
        }
      }
    } catch {
      // ignore LinkedIn resolution error
    }
  }

  const companyQuery = origCompany || fields.companyName || derivedQueryFromSocial;

  // Stage 2: Resolve website via OpenStreetMap Nominatim + real Maps/Web discovery if still missing
  if (!targetWebsite && (companyQuery || origPhone)) {
    if (companyQuery) {
      try {
        const nomUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(companyQuery)}&format=json&addressdetails=1&extratags=1&limit=3`;
        const nr = await extFetchTimed(nomUrl, { headers: { 'User-Agent': EXT_DISCOVERY_UA } }, 5000);
        if (nr.ok) {
          const arr = await nr.json();
          const hit = Array.isArray(arr) ? arr[0] : null;
          if (hit) {
            if (hit.name) updateField('companyName', hit.name, nomUrl, 'Publicly Listed', 'Medium (OSM)');
            const foundWeb = hit.extratags?.website || hit.extratags?.['contact:website'] || '';
            const normWeb = normalizeWebsiteUrl(foundWeb);
            if (normWeb && isSafeHttpUrl(normWeb)) {
              targetWebsite = normWeb;
              updateField('officialWebsite', normWeb, nomUrl, 'Publicly Listed', 'Medium (OSM Registry)');
            }
            if (hit.display_name) updateField('address', hit.display_name, nomUrl, 'Publicly Listed', 'Medium (OSM)');
            if (hit.address?.city || hit.address?.town) updateField('city', hit.address.city || hit.address.town, nomUrl, 'Publicly Listed', 'Medium');
            if (hit.address?.state) updateField('state', hit.address.state, nomUrl, 'Publicly Listed', 'Medium');
            if (hit.address?.country) updateField('country', hit.address.country, nomUrl, 'Publicly Listed', 'Medium');
          }
        }
      } catch {
        // ignore OSM error
      }
    }

    if (!targetWebsite) {
      try {
        const cands = await findRealBusinessWebsites(companyQuery || origPhone, [], origPhone);
        const top = cands[0];
        if (top) {
          const topName = top.businessName || top.matchedName || top.entityName || '';
          const topUrl = normalizeWebsiteUrl(top.finalUrl || top.url || top.website || '');
          const refSrc = topUrl || top.mapsUrl || origCompany;
          if (topName) updateField('companyName', topName, refSrc, 'Publicly Listed', 'Medium (Web/Maps Discovery)');
          if (top.matchedPhone) updateField('phoneNumber', top.matchedPhone, refSrc, 'Publicly Listed', 'Medium (Web/Maps Discovery)');
          if (top.matchedAddress) updateField('address', top.matchedAddress, refSrc, 'Publicly Listed', 'Medium (Web/Maps Discovery)');
          if (topUrl && isSafeHttpUrl(topUrl)) {
            targetWebsite = topUrl;
            updateField('officialWebsite', topUrl, topUrl, 'Publicly Listed', 'Medium (Web/Maps Discovery)');
          }
        }
      } catch {
        // ignore web discovery error
      }
    }
  }

  // Stage 3: Crawl public website pages (with automatic background tab DOM fallback if static fetch is blocked)
  if (targetWebsite && isSafeHttpUrl(targetWebsite)) {
    let origin = '';
    try { origin = new URL(targetWebsite).origin; } catch { origin = ''; }
    const disallowed = origin ? await fetchRobotsDisallow(origin) : [];
    const pagesToVisit = [targetWebsite];
    const visited = new Set();
    const crawledPages = [];
    const signalsList = [];
    const extraMeta = {};
    let primaryBlockedByRobots = false;

    for (let i = 0; i < pagesToVisit.length && visited.size < 5; i++) {
      const pUrl = pagesToVisit[i];
      if (visited.has(pUrl) || !isSafeHttpUrl(pUrl)) continue;
      visited.add(pUrl);
      try {
        const pPath = new URL(pUrl).pathname;
        if (isDisallowedByRobots(pPath, disallowed)) {
          if (i === 0) primaryBlockedByRobots = true;
          warnings.push(`Skipped ${pUrl} (disallowed by robots.txt).`);
          continue;
        }
        const pr = await extFetchTimed(
          pUrl,
          {
            method: 'GET',
            redirect: 'follow',
            headers: {
              Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
              'Accept-Language': 'en-US,en;q=0.9',
            },
          },
          9000
        );
        if (!pr.ok || !isSafeHttpUrl(pr.url || pUrl)) {
          if (i === 0) warnings.push(`Primary website returned HTTP ${pr.status}.`);
          continue;
        }
        const ct = pr.headers.get('content-type') || '';
        if (!ct.includes('text/html') && !ct.includes('application/xhtml')) {
          try { await pr.body?.cancel?.(); } catch { /* ignore */ }
          continue;
        }
        const html = await readResponseTextBounded(pr, 450 * 1024);
        const finalUrl = pr.url || pUrl;
        scannedPages.push(finalUrl);
        crawledPages.push({ url: finalUrl, html });
        const sig = parsePageBusinessSignals(html, finalUrl, classifyPageLabel(finalUrl));
        signalsList.push(sig);

        if (!extraMeta.desc) {
          const md =
            html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']{15,400})["']/i)?.[1] ||
            html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']{15,400})["']/i)?.[1];
          if (md) extraMeta.desc = decodeHtmlText(md);
        }
        const plain = stripAllTags(html);
        if (!extraMeta.year) {
          const ym = plain.match(/(?:founded|established|since)\s+(?:in\s+)?(18\d{2}|19\d{2}|20[0-2]\d)\b/i);
          if (ym) extraMeta.year = ym[1];
        }
        if (!extraMeta.size) {
          const sm = plain.match(/\b(\d{1,3}(?:,\d{3})?\+?|\d+\s*-\s*\d+)\s+(?:employees|team members|staff)\b/i);
          if (sm) extraMeta.size = `${sm[1]} employees`;
        }

        if (i === 0) {
          const prio = (u) => (/contact/.test(u) ? 4 : /about|company/.test(u) ? 3 : /team|leader/.test(u) ? 2 : 1);
          const nextPages = Array.from(new Set(sig.candidateInternalPages))
            .filter((u) => !visited.has(u) && !pagesToVisit.includes(u) && isSafeHttpUrl(u))
            .sort((a, b) => prio(b) - prio(a))
            .slice(0, 3);
          pagesToVisit.push(...nextPages);
        }
      } catch {
        // ignore subpage error
      }
    }

    // Background tab fallback if static fetch failed/blocked by JS/Cloudflare or returned near-empty shell
    if (crawledPages.length === 0 && !primaryBlockedByRobots) {
      let tempTabId = null;
      try {
        const created = await chrome.tabs.create({ url: targetWebsite, active: false });
        tempTabId = created.id;
        let tabSnapshot = null;
        for (let attempt = 0; attempt < 8; attempt++) {
          await new Promise((r) => setTimeout(r, 800));
          const exec = await chrome.scripting.executeScript({
            target: { tabId: tempTabId },
            func: () => {
              const txt = (document.body?.innerText || '').trim();
              const hasGate = /just a moment|checking your browser|cf-browser-verification|attention required/i.test(document.title || txt.slice(0, 400));
              return {
                hasGate,
                finalUrl: location.href,
                bodyLen: txt.length,
                html: document.documentElement ? document.documentElement.outerHTML.slice(0, 1200000) : '',
              };
            },
          });
          tabSnapshot = exec?.[0]?.result || null;
          if (tabSnapshot && !tabSnapshot.hasGate && tabSnapshot.bodyLen > 100) break;
        }
        if (tabSnapshot && !tabSnapshot.hasGate && tabSnapshot.html && isSafeHttpUrl(tabSnapshot.finalUrl || targetWebsite)) {
          const fUrl = tabSnapshot.finalUrl || targetWebsite;
          scannedPages.push(fUrl);
          crawledPages.push({ url: fUrl, html: tabSnapshot.html });
          signalsList.push(parsePageBusinessSignals(tabSnapshot.html, fUrl, classifyPageLabel(fUrl)));
          if (!extraMeta.desc) {
            const md = tabSnapshot.html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']{15,400})["']/i)?.[1];
            if (md) extraMeta.desc = decodeHtmlText(md);
          }
        }
      } catch {
        // ignore background tab restriction
      } finally {
        if (tempTabId !== null) {
          try { await chrome.tabs.remove(tempTabId); } catch { /* ignore */ }
        }
      }
    }

    if (scannedPages.length > 0) {
      fields.sourceUrl = scannedPages[0];
      fieldMeta.sourceUrl = {
        value: scannedPages[0],
        sourceUrl: scannedPages[0],
        verificationStatus: 'Verified',
        confidence: 'High',
        lastChecked: now,
      };
    }

    const primaryScanned = scannedPages[0] || targetWebsite;
    const col = parseBusinessCollectorFromPages(crawledPages, primaryScanned, []);
    const contactRes = parseBusinessContactResearchFromPages(crawledPages, primaryScanned, []);

    const foundCompanyName = cleanFoundVal(col.fields?.companyName) || signalsList.flatMap((sg) => sg.companyNames || [])[0]?.value || '';
    const foundBizEmail =
      cleanFoundVal(col.fields?.publicBusinessEmail) ||
      cleanFoundVal(contactRes.fields?.officialContactEmail) ||
      cleanFoundVal(contactRes.fields?.businessEmail) ||
      signalsList.flatMap((sg) => sg.emails || [])[0]?.value ||
      '';
    const foundPhone =
      cleanFoundVal(col.fields?.phoneNumber) ||
      cleanFoundVal(contactRes.fields?.phoneNumber) ||
      signalsList.flatMap((sg) => sg.phones || [])[0]?.value ||
      '';
    const foundAddr =
      cleanFoundVal(col.fields?.fullAddress) ||
      cleanFoundVal(contactRes.fields?.fullAddress) ||
      signalsList.flatMap((sg) => sg.addresses || [])[0]?.value ||
      '';
    const foundCat = cleanFoundVal(col.fields?.businessCategory) || cleanFoundVal(contactRes.fields?.industry);
    const foundDesc = cleanFoundVal(col.fields?.businessDescription) || extraMeta.desc || '';
    const foundSize = cleanFoundVal(contactRes.fields?.companySize) || extraMeta.size || '';

    if (foundCompanyName) updateField('companyName', foundCompanyName, primaryScanned, 'Verified', 'High (Website)');
    if (scannedPages[0]) updateField('officialWebsite', scannedPages[0], scannedPages[0], 'Verified', 'High (HTTP 200)');
    if (foundBizEmail) updateField('businessEmail', foundBizEmail, primaryScanned, 'Verified', 'High (Published on Site)');
    if (foundPhone) updateField('phoneNumber', foundPhone, primaryScanned, 'Verified', 'High (Published on Site)');
    if (foundAddr) {
      updateField('address', foundAddr, primaryScanned, 'Verified', 'High (Published on Site)');
      const parts = foundAddr.split(',').map((pt) => pt.trim()).filter(Boolean);
      const fCity = cleanFoundVal(contactRes.fields?.city) || (parts.length >= 2 ? parts[parts.length - 3] || parts[0] : '');
      const fState = cleanFoundVal(contactRes.fields?.state);
      const fCountry = cleanFoundVal(contactRes.fields?.country) || (parts.length >= 3 ? parts[parts.length - 1] : '');
      if (fCity) updateField('city', fCity, primaryScanned, 'Partially Verified', 'Medium');
      if (fState) updateField('state', fState, primaryScanned, 'Partially Verified', 'Medium');
      if (fCountry) updateField('country', fCountry, primaryScanned, 'Partially Verified', 'Medium');
    }
    if (foundCat) {
      updateField('industry', foundCat, primaryScanned, 'Verified', 'Medium-High');
      updateField('businessCategory', foundCat, primaryScanned, 'Verified', 'Medium-High');
    }
    if (foundDesc) updateField('companyDescription', foundDesc, primaryScanned, 'Verified', 'High (Meta)');
    if (foundSize) updateField('companySize', foundSize, primaryScanned, 'Publicly Listed', 'Medium');
    if (extraMeta.year) updateField('yearFounded', extraMeta.year, primaryScanned, 'Publicly Listed', 'Medium');

    const liCo =
      cleanFoundVal(col.fields?.linkedInCompanyPage) ||
      cleanFoundVal(contactRes.fields?.companyLinkedIn) ||
      signalsList.flatMap((sg) => sg.socials?.businessLinkedIn || [])[0]?.value ||
      '';
    const fb =
      cleanFoundVal(col.fields?.facebookPage) ||
      cleanFoundVal(contactRes.fields?.facebookUrl) ||
      signalsList.flatMap((sg) => sg.socials?.facebook || [])[0]?.value ||
      '';
    const ig =
      cleanFoundVal(col.fields?.instagramProfile) ||
      signalsList.flatMap((sg) => sg.socials?.instagram || [])[0]?.value ||
      '';
    const tw =
      cleanFoundVal(col.fields?.twitterXProfile) ||
      signalsList.flatMap((sg) => sg.socials?.twitterX || [])[0]?.value ||
      '';
    const personalLi =
      cleanFoundVal(contactRes.fields?.publicProfessionalLinkedIn) ||
      signalsList.flatMap((sg) => sg.socials?.professionalLinkedIn || [])[0]?.value ||
      '';

    if (liCo) updateField('linkedInUrl', liCo, primaryScanned, 'Verified', 'High');
    if (fb) updateField('facebookUrl', fb, primaryScanned, 'Verified', 'High');
    if (ig) updateField('instagramUrl', ig, primaryScanned, 'Verified', 'High');
    if (tw) updateField('twitterUrl', tw, primaryScanned, 'Verified', 'High');

    const otherSocPool = new Set();
    for (const pg of crawledPages) {
      for (const m of (pg.html || '').matchAll(/href=["'](https?:\/\/(?:www\.)?(?:youtube\.com|youtu\.be|github\.com|tiktok\.com|pinterest\.com)\/[^"'#\s>]+)["']/gi)) {
        if (m[1]) otherSocPool.add(m[1]);
        if (otherSocPool.size >= 4) break;
      }
    }
    if (otherSocPool.size > 0) {
      updateField('otherSocialUrls', Array.from(otherSocPool).join(' | '), primaryScanned, 'Verified', 'Medium');
    }

    const topContact = contactRes.discoveredContacts?.[0];
    const contactName = cleanFoundVal(contactRes.fields?.contactPerson) || cleanFoundVal(topContact?.name);
    const contactRole = cleanFoundVal(contactRes.fields?.jobTitle) || cleanFoundVal(topContact?.title);
    const personalEm =
      cleanFoundVal(contactRes.fields?.personalBusinessEmail) ||
      cleanFoundVal(contactRes.fields?.publicProfessionalEmail) ||
      cleanFoundVal(topContact?.email);

    if (contactName) updateField('contactPerson', contactName, topContact?.sourceUrl || primaryScanned, 'Publicly Listed', 'Medium');
    if (contactRole) updateField('jobTitle', contactRole, topContact?.sourceUrl || primaryScanned, 'Publicly Listed', 'Medium');
    if (personalEm) updateField('personalBusinessEmail', personalEm, topContact?.sourceUrl || primaryScanned, 'Publicly Listed', 'Medium');
    if (personalLi || topContact?.linkedIn) {
      updateField('contactLinkedInUrl', personalLi || topContact?.linkedIn || '', topContact?.sourceUrl || primaryScanned, 'Publicly Listed', 'Medium');
    }

    // Secondary public listing enrichment if site blocked crawl or missed phone/address
    if (scannedPages.length === 0 || !fields.phoneNumber || !fields.address) {
      let hostSlug = '';
      try { hostSlug = new URL(targetWebsite).hostname.replace(/^www\./, '').split('.')[0]; } catch { hostSlug = ''; }
      const secondaryQ = fields.companyName || hostSlug;
      if (secondaryQ) {
        try {
          const cands = await findRealBusinessWebsites(secondaryQ, [], origPhone || fields.phoneNumber);
          const top = cands[0];
          if (top) {
            const topName = top.businessName || top.matchedName || top.entityName || '';
            const refUrl = top.finalUrl || top.url || top.mapsUrl || targetWebsite;
            if (topName) updateField('companyName', topName, refUrl, 'Publicly Listed', 'Medium (Maps/Web)');
            if (top.matchedPhone) updateField('phoneNumber', top.matchedPhone, refUrl, 'Publicly Listed', 'Medium (Maps/Web)');
            if (top.matchedAddress) updateField('address', top.matchedAddress, refUrl, 'Publicly Listed', 'Medium (Maps/Web)');
          }
        } catch {
          // ignore secondary fallback
        }
      }
    }
  } else if (!targetWebsite) {
    warnings.push('No verifiable public website domain resolved for this record.');
  }

  const completenessScore = computeCompletenessScore(fields);
  const hasConflict = Object.values(fieldMeta).some((m) => m.verificationStatus === 'Conflicting Information');
  const overallVerificationStatus = hasConflict
    ? 'Conflicting Information'
    : scannedPages.length > 0 && newlyDiscoveredFields.length >= 2
    ? 'Verified'
    : scannedPages.length > 0 || newlyDiscoveredFields.length > 0
    ? 'Partially Verified'
    : targetWebsite
    ? 'Unverified'
    : 'Not Found';

  return {
    status: scannedPages.length > 0 && newlyDiscoveredFields.length >= 2 ? 'enriched' : scannedPages.length > 0 || newlyDiscoveredFields.length > 0 ? 'partial' : 'failed',
    overallVerificationStatus,
    completenessScore,
    newlyDiscoveredFields,
    warnings,
    sourcesScanned: scannedPages,
    lastChecked: now,
    fields,
    fieldMeta,
  };
}

