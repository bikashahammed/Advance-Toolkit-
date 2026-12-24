/*
 * Advance Toolkit — Smart Versioned Caching & Offline App Shell Service Worker (v3)
 *
 * Strategy:
 *  - /api/*                              => Network-only (never cache live scraping/Places/AI APIs)
 *  - /sw.js, /version.json, *.zip        => Network-only (safe update detection & fresh ZIPs)
 *  - Production /assets/*.js|css (hashed)=> Cache-first immutable (0 B repeat! preserved across shell updates)
 *  - /themes/*, /icons/*, /manifest.*    => Cache-first (0 B repeat! preserved across shell updates)
 *  - Navigation (HTML shell):
 *      • Data Saving Mode ON  => Cache-first from SHELL_CACHE (0 B open! manual Check for Updates supported)
 *      • Data Saving Mode OFF => Conditional network-first (ETag 304 ~0.2 KB when unchanged) + offline fallback
 *  - Dev preview (/src/*, /@vite/*, /node_modules/.vite/*)
 *                                        => buildId-aware Cache-first (0 B repeat until buildId changes)
 */

const SHELL_CACHE = 'advance-toolkit-shell-v4';
const MODULE_CACHE = 'advance-toolkit-modules-v5';
const STATIC_CACHE = 'advance-toolkit-static-v3';
const KNOWN_CACHES = new Set([SHELL_CACHE, MODULE_CACHE, STATIC_CACHE]);

const DATA_SAVER_FLAG_KEY = '/__tk_data_saver__';
const BUILD_ID_FLAG_KEY = '/__tk_build_id__';
const MAX_MODULE_ENTRIES = 120;
const MAX_STATIC_ENTRIES = 140;

const PRECACHE_SHELL_URLS = [
  '/',
  '/icons/icon32.png',
  '/icons/icon128.png',
  '/manifest.webmanifest',
];

async function isDataSaverEnabled() {
  try {
    const cache = await caches.open(SHELL_CACHE);
    const flag = await cache.match(DATA_SAVER_FLAG_KEY);
    if (!flag) return false;
    return (await flag.text()) === '1';
  } catch {
    return false;
  }
}

async function setDataSaverEnabled(enabled) {
  try {
    const cache = await caches.open(SHELL_CACHE);
    await cache.put(
      DATA_SAVER_FLAG_KEY,
      new Response(enabled ? '1' : '0', {
        headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' },
      })
    );
  } catch {
    // ignore storage errors
  }
}

async function getStoredBuildId() {
  try {
    const cache = await caches.open(SHELL_CACHE);
    const flag = await cache.match(BUILD_ID_FLAG_KEY);
    return flag ? (await flag.text()).trim() : '';
  } catch {
    return '';
  }
}

async function setStoredBuildId(buildId) {
  try {
    const cache = await caches.open(SHELL_CACHE);
    await cache.put(
      BUILD_ID_FLAG_KEY,
      new Response(String(buildId || ''), {
        headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' },
      })
    );
  } catch {
    // ignore storage errors
  }
}

async function trimCacheEntries(cacheName, maxEntries) {
  try {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length <= maxEntries) return 0;
    const excess = keys.slice(0, keys.length - maxEntries);
    await Promise.all(excess.map((req) => cache.delete(req)));
    return excess.length;
  } catch {
    return 0;
  }
}

async function deleteObsoleteCaches() {
  const names = await caches.keys();
  const obsolete = names.filter((n) => n.startsWith('advance-toolkit-') && !KNOWN_CACHES.has(n));
  await Promise.all(obsolete.map((n) => caches.delete(n)));
  return obsolete.length;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const shellCache = await caches.open(SHELL_CACHE);
      const staticCache = await caches.open(STATIC_CACHE);
      // Precache only tiny essential shell assets (~25 KB total; never precache large screenshots)
      for (const u of PRECACHE_SHELL_URLS) {
        try {
          const target = u === '/' ? shellCache : staticCache;
          const existing = await target.match(u);
          if (!existing) {
            const res = await fetch(u);
            if (res && res.status === 200 && res.type === 'basic') {
              await target.put(u, res);
            }
          }
        } catch {
          // ignore individual offline install misses
        }
      }
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      await deleteObsoleteCaches();
      await Promise.all([
        trimCacheEntries(MODULE_CACHE, MAX_MODULE_ENTRIES),
        trimCacheEntries(STATIC_CACHE, MAX_STATIC_ENTRIES),
      ]);
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (data.type === 'SET_DATA_SAVER') {
    event.waitUntil(setDataSaverEnabled(Boolean(data.enabled)));
    return;
  }
  if (data.type === 'SYNC_BUILD_ID' && typeof data.buildId === 'string' && data.buildId.trim()) {
    const nextBuildId = data.buildId.trim();
    event.waitUntil(
      (async () => {
        const prevBuildId = await getStoredBuildId();
        if (prevBuildId && prevBuildId !== nextBuildId) {
          // Server updated / restarted — invalidate only module cache so fresh code loads safely
          await caches.delete(MODULE_CACHE);
        }
        if (prevBuildId !== nextBuildId) {
          await setStoredBuildId(nextBuildId);
        }
      })()
    );
    return;
  }
  if (data.type === 'EVICT_URL' && typeof data.url === 'string') {
    event.waitUntil(
      Promise.all([
        caches.open(MODULE_CACHE).then((c) => c.delete(data.url, { ignoreSearch: true })),
        caches.open(STATIC_CACHE).then((c) => c.delete(data.url, { ignoreSearch: true })),
      ])
    );
    return;
  }
  if (data.type === 'PRECACHE_URLS' && Array.isArray(data.urls)) {
    const safeUrls = data.urls.filter(
      (u) => typeof u === 'string' && u.startsWith('/') && !u.startsWith('/api/') && !u.startsWith('/assets/aistudio/')
    );
    event.waitUntil(
      caches.open(STATIC_CACHE).then(async (cache) => {
        for (const u of safeUrls) {
          const hit = await cache.match(u);
          if (!hit) {
            try {
              const res = await fetch(u);
              if (res && res.status === 200 && res.type === 'basic') {
                await cache.put(u, res);
              }
            } catch {
              // ignore offline misses
            }
          }
        }
        await trimCacheEntries(STATIC_CACHE, MAX_STATIC_ENTRIES);
      })
    );
    return;
  }
  if (data.type === 'PRUNE_OBSOLETE_CACHES') {
    event.waitUntil(
      (async () => {
        await deleteObsoleteCaches();
        await Promise.all([
          trimCacheEntries(MODULE_CACHE, MAX_MODULE_ENTRIES),
          trimCacheEntries(STATIC_CACHE, MAX_STATIC_ENTRIES),
        ]);
      })()
    );
    return;
  }
  if (data.type === 'CLEAR_SHELL_CACHE') {
    event.waitUntil(
      (async () => {
        const [saver, buildId] = await Promise.all([isDataSaverEnabled(), getStoredBuildId()]);
        await caches.delete(SHELL_CACHE);
        await setDataSaverEnabled(saver);
        if (buildId) await setStoredBuildId(buildId);
      })()
    );
    return;
  }
  if (data.type === 'CLEAR_MODULE_CACHE') {
    event.waitUntil(caches.delete(MODULE_CACHE));
    return;
  }
  if (data.type === 'CLEAR_ALL_CACHES') {
    event.waitUntil(
      caches.keys().then((names) =>
        Promise.all(names.filter((n) => n.startsWith('advance-toolkit-')).map((n) => caches.delete(n)))
      )
    );
  }
});

function isHtmlLike(response) {
  const ct = (response.headers.get('content-type') || '').toLowerCase();
  return ct.includes('text/html');
}

function isCacheableProdAsset(pathname) {
  return (
    pathname.startsWith('/assets/') &&
    !pathname.startsWith('/assets/aistudio/') &&
    /\.(js|mjs|css|woff2?|png|jpe?g|webp|svg|ico)$/i.test(pathname)
  );
}

function isDevModuleRequest(pathname) {
  return (
    pathname.startsWith('/src/') ||
    pathname.startsWith('/node_modules/.vite/deps/')
  );
}

function isStaticAsset(pathname) {
  return (
    pathname.startsWith('/themes/') ||
    pathname.startsWith('/icons/') ||
    pathname === '/manifest.webmanifest' ||
    pathname.startsWith('/assets/portraits/')
  );
}

async function cacheFirst(request, cacheName, rejectHtmlForModule = false, maxEntries = 0) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) {
    if (rejectHtmlForModule && isHtmlLike(cached)) {
      await cache.delete(request);
    } else {
      return cached;
    }
  }
  const response = await fetch(request);
  if (response && response.status === 200 && response.type === 'basic') {
    if (rejectHtmlForModule && isHtmlLike(response)) {
      return response;
    }
    cache
      .put(request, response.clone())
      .then(() => (maxEntries > 0 ? trimCacheEntries(cacheName, maxEntries) : undefined))
      .catch(() => undefined);
  }
  return response;
}

async function networkFirst(request, cacheName, rejectHtmlForModule = false) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response && response.status === 200 && response.type === 'basic') {
      if (rejectHtmlForModule && isHtmlLike(response)) {
        return response;
      }
      cache.put(request, response.clone()).catch(() => undefined);
      return response;
    }
    if (response && response.status >= 400) {
      await cache.delete(request, { ignoreSearch: true });
    }
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached && !(rejectHtmlForModule && isHtmlLike(cached))) {
      return cached;
    }
    return Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  // Only handle same-origin GETs
  if (url.origin !== self.location.origin) return;

  const p = url.pathname;

  // Never cache live APIs, SW script, version manifest, or ZIP downloads
  if (
    p.startsWith('/api/') ||
    p === '/sw.js' ||
    p === '/version.json' ||
    p.endsWith('.zip')
  ) {
    return;
  }

  // Never cache Vite HMR/internal endpoints or live timestamped module invalidations
  if (
    p.includes('vite-hmr') ||
    p.startsWith('/@vite/') ||
    p.startsWith('/@id/') ||
    p.startsWith('/@fs/') ||
    p === '/@react-refresh' ||
    url.searchParams.has('token') ||
    url.searchParams.has('t')
  ) {
    return;
  }

  // Navigation (HTML app shell)
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const saverOn = await isDataSaverEnabled();
        const shellCache = await caches.open(SHELL_CACHE);

        // Data Saving Mode ON: serve cached shell instantly with 0 B network transfer
        if (saverOn) {
          const cached = (await shellCache.match('/')) || (await shellCache.match(req));
          if (cached) return cached;
        }

        // Standard mode (or first visit): conditional HTTP revalidation (ETag 304) with offline fallback
        try {
          const fresh = await fetch(req);
          if (fresh && fresh.status === 200 && fresh.type === 'basic') {
            const incomingBuildId = (fresh.headers.get('X-TK-Build-Id') || '').trim();
            if (incomingBuildId) {
              const prevBuildId = await getStoredBuildId();
              if (prevBuildId && prevBuildId !== incomingBuildId) {
                await caches.delete(MODULE_CACHE);
              }
              if (prevBuildId !== incomingBuildId) {
                await setStoredBuildId(incomingBuildId);
              }
            }
            shellCache.put('/', fresh.clone()).catch(() => undefined);
          }
          return fresh;
        } catch {
          return (await shellCache.match('/')) || (await shellCache.match(req)) || Response.error();
        }
      })()
    );
    return;
  }

  // Production hashed immutable JS/CSS/fonts/images — serve from local cache (0 B repeat!)
  if (isCacheableProdAsset(p)) {
    const isCode = /\.(js|mjs|css)$/i.test(p);
    event.respondWith(
      cacheFirst(
        req,
        isCode ? MODULE_CACHE : STATIC_CACHE,
        isCode,
        isCode ? MAX_MODULE_ENTRIES : MAX_STATIC_ENTRIES
      )
    );
    return;
  }

  // Static local icons, themes & manifest — serve locally forever (0 B repeat!)
  if (isStaticAsset(p)) {
    event.respondWith(cacheFirst(req, STATIC_CACHE, false, MAX_STATIC_ENTRIES));
    return;
  }

  // Dev preview modules (/src/*.tsx, /node_modules/.vite/*) use buildId-aware Cache-First:
  // load once, reuse locally with 0 B repeat on switch/refresh/reopen until buildId changes
  // (or moduleLoader evicts a failed URL via EVICT_URL and retries cleanly).
  if (isDevModuleRequest(p)) {
    event.respondWith(cacheFirst(req, MODULE_CACHE, true, MAX_MODULE_ENTRIES));
  }
});
