import 'dotenv/config';
import express from 'express';
import { GoogleGenAI } from '@google/genai';
import fs from 'fs';
import path from 'path';
import tls from 'tls';
import net from 'net';
import dns from 'dns/promises';
import zlib from 'zlib';
import JSZip from 'jszip';
import { fileURLToPath } from 'url';
import {
  buildEmptyStructuredResult,
  classifyEmailAddress,
  classifyPageLabel,
  detectBusinessInputType,
  extractGoogleMapsQueryFromUrl,
  extractMapsPreloadUrlsFromHtml,
  extractPlacesFromMapsJson,
  isDisallowedByRobots,
  isExcludedMapsWebsiteHost,
  isPublicHttpUrl,
  isValidBusinessEmail,
  normalizeAndClassifySocialLink,
  normalizePhoneDisplay,
  parseGoogleMapsXssiJson,
  parsePageBusinessSignals,
  pickBestMapsPlaceMatch,
  unwrapGoogleRedirectUrl,
} from './src/lib/businessExtractor.ts';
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
} from './src/lib/advancedCrawlers.ts';
import {
  buildMailHunterQueries,
  buildMailHunterSearchPlan,
  decodeCloudflareEmailHex,
  decodeHtmlText,
  extractCleanedEmails,
  extractWebsiteContactSignals,
  hasAnyNicheOrPlatformSignal,
  type LinkedInHunterProfileResult,
  type MailHunterLeadItem,
  matchesStrictDomainAndRelevance,
  matchesTargetPlatform,
  normalizeSingleCleanedEmail,
  normalizeSocialHunterUrl,
  parseBingSerpHits,
  parseDexKnowsExternalSites,
  parseDuckDuckGoHits,
  parseGoogleSerpHits,
  parseHotfrogListingCards,
  parseSuperpagesDetailsAndSites,
  parseSuperpagesExternalSites,
  parseYahooSerpHits,
  parseYellowPagesExternalSites,
  resolveDexKnowsSearchUrls,
  resolveHotfrogSearchUrls,
  resolveOsmBatchQueries,
  resolveSuperpagesSearchUrls,
  resolveYellowPagesSearchUrls,
  scoreMailHunterCandidateUrl,
  stripAllTags,
  tokenizeStrictTerms,
} from './src/lib/mailHunters.ts';
import {
  type BusinessProfileLinkResult,
  extractBusinessLinksFromHtml,
  normalizeBusinessProfileUrl,
} from './src/lib/businessLinkHunter.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const EXTENSION_DIR = path.resolve(__dirname, 'extension');

function normalizePublicUrlInput(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

function isSafePublicUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.startsWith('169.254.')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function isPrivateOrReservedIp(ip: string): boolean {
  const clean = String(ip || '').trim().toLowerCase().replace(/^::ffff:/, '');
  if (!clean) return true;
  if (clean === '::1' || clean === '::' || clean.startsWith('fc') || clean.startsWith('fd') || clean.startsWith('fe80:')) {
    return true;
  }
  const m = clean.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
  }
  return false;
}

async function resolvePublicTargetIp(hostname: string): Promise<string | null> {
  try {
    const v4 = await dns.resolve4(hostname);
    for (const ip of v4) {
      if (!isPrivateOrReservedIp(ip)) return ip;
    }
    return null;
  } catch {
    try {
      const v6 = await dns.resolve6(hostname);
      for (const ip of v6) {
        if (!isPrivateOrReservedIp(ip)) return ip;
      }
      return null;
    } catch {
      return null;
    }
  }
}

const EXTENSION_ZIP_IGNORED = new Set(['.DS_Store', 'Thumbs.db', '.gitkeep']);

function collectFilesRecursively(dir: string, baseDir: string): Array<{ relPath: string; fullPath: string; size: number }> {
  const results: Array<{ relPath: string; fullPath: string; size: number }> = [];
  if (!fs.existsSync(dir)) return results;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (EXTENSION_ZIP_IGNORED.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursively(fullPath, baseDir));
    } else if (entry.isFile()) {
      const stat = fs.statSync(fullPath);
      results.push({
        relPath: path.relative(baseDir, fullPath).replace(/\\/g, '/'),
        fullPath,
        size: stat.size,
      });
    }
  }
  return results;
}

async function buildExtensionZipBuffer(): Promise<Buffer> {
  const zip = new JSZip();
  const files = collectFilesRecursively(EXTENSION_DIR, EXTENSION_DIR);
  if (files.length === 0) {
    throw new Error('Extension source directory not found.');
  }
  for (const file of files) {
    const data = fs.readFileSync(file.fullPath);
    zip.file(file.relPath, data);
  }
  return zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '50mb' }));
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });
  const serverBootIdForHeader = (() => {
    try {
      const vPath = path.resolve(__dirname, 'dist', 'version.json');
      if (process.env.NODE_ENV === 'production' && fs.existsSync(vPath)) {
        const parsed = JSON.parse(fs.readFileSync(vPath, 'utf8'));
        if (parsed?.buildId) return String(parsed.buildId);
      }
    } catch {
      // fallback below
    }
    return `dev-${Date.now()}`;
  })();
  let cachedDevStamp = '';
  let cachedDevStampAt = 0;
  const getLiveBuildId = (): string => {
    if (process.env.NODE_ENV === 'production') return serverBootIdForHeader;
    const now = Date.now();
    if (cachedDevStamp && now - cachedDevStampAt < 2000) return cachedDevStamp;
    let mtimeSum = 0;
    const watched = [
      path.resolve(__dirname, 'src/App.tsx'),
      path.resolve(__dirname, 'src/main.tsx'),
      path.resolve(__dirname, 'src/index.css'),
      path.resolve(__dirname, 'src/lib/moduleLoader.ts'),
      path.resolve(__dirname, 'public/sw.js'),
    ];
    for (const fp of watched) {
      try {
        mtimeSum += Math.floor(fs.statSync(fp).mtimeMs);
      } catch {
        // ignore missing file
      }
    }
    cachedDevStamp = `${serverBootIdForHeader}-${mtimeSum}`;
    cachedDevStampAt = now;
    return cachedDevStamp;
  };
  app.use((_req, res, next) => {
    res.setHeader('X-TK-Build-Id', getLiveBuildId());
    next();
  });
  // Built-in lightweight gzip compression (zero extra deps) — cuts JS/CSS/HTML/JSON transfer by ~65-75%
  app.use((req, res, next) => {
    const acceptEnc = String(req.headers['accept-encoding'] || '');
    if (!acceptEnc.includes('gzip') || req.method === 'HEAD' || req.path.endsWith('.zip')) {
      next();
      return;
    }
    const origSend = res.send.bind(res);
    res.send = ((body?: unknown) => {
      try {
        if (
          res.headersSent ||
          res.getHeader('Content-Encoding') ||
          req.path.startsWith('/api/download-') ||
          req.path.startsWith('/api/extension-zip')
        ) {
          return origSend(body);
        }
        const ct = String(res.getHeader('Content-Type') || '').toLowerCase();
        const isCompressible =
          /text\/|javascript|json|svg\+xml|manifest\+json|xml/.test(ct) ||
          (typeof body === 'string' && !ct);
        if (!isCompressible) return origSend(body);

        const buf = Buffer.isBuffer(body)
          ? body
          : typeof body === 'string'
          ? Buffer.from(body, 'utf8')
          : null;
        if (!buf || buf.length < 1024) return origSend(body);

        const gz = zlib.gzipSync(buf, { level: 6 });
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Content-Length', String(gz.length));
        return origSend(gz);
      } catch {
        return origSend(body);
      }
    }) as typeof res.send;
    next();
  });
  app.use('/api', (_req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Custom-Api-Key');
    if (_req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  const APK_FILE = path.resolve(__dirname, 'android-build', 'advance-toolkit-v1.0.0.apk');

  app.get('/api/extension-files', (_req, res) => {
    const files = collectFilesRecursively(EXTENSION_DIR, EXTENSION_DIR).map((f) => ({
      path: f.relPath,
      size: f.size,
    }));
    if (fs.existsSync(APK_FILE)) {
      const apkStat = fs.statSync(APK_FILE);
      files.unshift({
        path: 'android-apk/advance-toolkit-v1.0.0.apk',
        size: apkStat.size,
      });
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, count: files.length, files });
  });

  const STATIC_ZIP_FILE = path.resolve(__dirname, 'public', 'bikash-ultimate-research-toolkit-v1.0.0.zip');

  const sendExtensionZipResponse = async (req: express.Request, res: express.Response) => {
    try {
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="bikash-ultimate-research-toolkit-v1.0.0.zip"');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Accept-Ranges', 'bytes');
      if (fs.existsSync(STATIC_ZIP_FILE)) {
        const stat = fs.statSync(STATIC_ZIP_FILE);
        if (stat.size > 500_000) {
          res.setHeader('X-Zip-Size', String(stat.size));
          if (req.method === 'HEAD') {
            res.setHeader('Content-Length', String(stat.size));
            res.status(200).end();
            return;
          }
          res.sendFile(STATIC_ZIP_FILE);
          return;
        }
      }
      const buffer = await buildExtensionZipBuffer();
      try {
        fs.mkdirSync(path.dirname(STATIC_ZIP_FILE), { recursive: true });
        fs.writeFileSync(STATIC_ZIP_FILE, buffer);
      } catch { /* ignore read-only fs */ }
      res.setHeader('Content-Length', String(buffer.length));
      if (req.method === 'HEAD') {
        res.status(200).end();
        return;
      }
      res.send(buffer);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to build extension ZIP';
      const status = msg.includes('not found') ? 404 : 500;
      res.status(status).json({ ok: false, error: msg });
    }
  };

  app.get('/api/download-extension-zip', sendExtensionZipResponse);
  app.head('/api/download-extension-zip', sendExtensionZipResponse);
  app.get('/api/extension-zip', sendExtensionZipResponse);
  app.head('/api/extension-zip', sendExtensionZipResponse);
  app.get('/bikash-ultimate-research-toolkit-v1.0.0.zip', sendExtensionZipResponse);
  app.head('/bikash-ultimate-research-toolkit-v1.0.0.zip', sendExtensionZipResponse);

  app.post('/api/inspect-url', async (req, res) => {
    const rawUrl = normalizePublicUrlInput(String(req.body?.url || ''));
    if (!isSafePublicUrl(rawUrl)) {
      res.status(400).json({ ok: false, error: 'Please provide a valid public http:// or https:// URL.' });
      return;
    }

    const started = Date.now();
    const inspectHeaders = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
      'Cache-Control': 'no-cache',
      'Upgrade-Insecure-Requests': '1',
      'Sec-Fetch-Dest': 'document',
      'Sec-Fetch-Mode': 'navigate',
      'Sec-Fetch-Site': 'none',
    };

    try {
      let current = rawUrl;
      const seen = new Set<string>();
      let finalResponse: globalThis.Response | null = null;
      let resolvedFinalUrl = current;

      for (let hop = 0; hop < 6; hop++) {
        if (seen.has(current)) break;
        seen.add(current);
        if (!isSafePublicUrl(current)) {
          res.status(400).json({ ok: false, error: 'Redirect target blocked by public URL policy.' });
          return;
        }
        let parsed: URL;
        try {
          parsed = new URL(current);
        } catch {
          res.status(400).json({ ok: false, error: 'Invalid redirect URL.' });
          return;
        }
        const pubIp = await resolvePublicTargetIp(parsed.hostname);
        if (!pubIp) {
          res.status(502).json({ ok: false, error: `Host ${parsed.hostname} did not resolve to a public IP address.` });
          return;
        }

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12000);
        const r = await fetch(current, {
          method: 'GET',
          redirect: 'manual',
          headers: inspectHeaders,
          signal: controller.signal,
        });
        clearTimeout(timer);

        const loc = r.headers.get('location');
        if (r.status >= 300 && r.status < 400 && loc) {
          try {
            current = new URL(loc, current).toString();
            resolvedFinalUrl = current;
            continue;
          } catch {
            res.status(502).json({ ok: false, error: 'Malformed redirect location header.' });
            return;
          }
        }
        finalResponse = r;
        resolvedFinalUrl = r.url || current;
        break;
      }

      if (!finalResponse) {
        res.status(502).json({ ok: false, error: 'Too many redirects while inspecting target URL.' });
        return;
      }

      const contentType = finalResponse.headers.get('content-type') || '';
      const serverHeader = finalResponse.headers.get('server') || '';
      const poweredBy = finalResponse.headers.get('x-powered-by') || '';
      const cfRay = finalResponse.headers.get('cf-ray') || '';
      const vercelId = finalResponse.headers.get('x-vercel-id') || '';
      const via = finalResponse.headers.get('via') || '';
      const xCache = finalResponse.headers.get('x-cache') || '';
      const xGenerator = finalResponse.headers.get('x-generator') || '';
      const shopifyStage = finalResponse.headers.get('x-shopify-stage') || '';
      const wixRequestId = finalResponse.headers.get('x-wix-request-id') || '';
      const hsts = finalResponse.headers.get('strict-transport-security') || '';
      const csp = finalResponse.headers.get('content-security-policy') || '';
      const xFrame = finalResponse.headers.get('x-frame-options') || '';
      const xContentType = finalResponse.headers.get('x-content-type-options') || '';
      const referrerPolicy = finalResponse.headers.get('referrer-policy') || '';
      const permissionsPolicy = finalResponse.headers.get('permissions-policy') || '';
      const contentEncoding = finalResponse.headers.get('content-encoding') || '';
      const rawText = await finalResponse.text();

      const isChallengePage =
        finalResponse.status === 403 ||
        finalResponse.status === 429 ||
        finalResponse.status === 503 ||
        (/(?:<title>\s*Just a moment\.\.\.\s*<\/title>|cf-browser-verification|challenges\.cloudflare\.com|captcha-delivery|Attention Required!\s*\| Cloudflare)/i.test(
          rawText.slice(0, 25000)
        ) &&
          rawText.length < 60000);

      res.json({
        ok: true,
        status: finalResponse.status,
        finalUrl: resolvedFinalUrl,
        latencyMs: Date.now() - started,
        contentType,
        byteLength: Buffer.byteLength(rawText, 'utf8'),
        challengeBlocked: isChallengePage,
        headers: {
          server: serverHeader,
          poweredBy,
          cfRay,
          vercelId,
          via,
          xCache,
          xGenerator,
          shopifyStage,
          wixRequestId,
          hsts,
          csp,
          xFrame,
          xContentType,
          referrerPolicy,
          permissionsPolicy,
          contentEncoding,
        },
        html: rawText.slice(0, 8000000),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to fetch target URL';
      res.status(502).json({ ok: false, error: msg });
    }
  });

  app.get('/api/robots-txt', async (req, res) => {
    const rawUrl = normalizePublicUrlInput(String(req.query.url || ''));
    if (!isSafePublicUrl(rawUrl)) {
      res.status(400).json({ ok: false, error: 'Valid public URL required.' });
      return;
    }
    try {
      const parsed = new URL(rawUrl);
      const pubIp = await resolvePublicTargetIp(parsed.hostname);
      if (!pubIp) {
        res.json({ ok: true, found: false, disallowedPaths: [], sitemapUrls: [] });
        return;
      }
      const origin = parsed.origin;
      const resp = await fetchTimed(
        `${origin}/robots.txt`,
        {
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; BikashResearchToolkit/1.0)',
            Accept: 'text/plain,*/*;q=0.8',
          },
        },
        5500
      );
      if (!resp.ok) {
        res.json({ ok: true, found: false, disallowedPaths: [], sitemapUrls: [] });
        return;
      }
      const text = await resp.text();
      const lines = text.split(/\r?\n/);
      let inWildcard = false;
      const disallowedPaths: string[] = [];
      const sitemapUrls: string[] = [];
      for (const rawLine of lines) {
        const line = rawLine.split('#')[0].trim();
        if (!line) continue;
        const smMatch = line.match(/^sitemap:\s*(https?:\/\/\S+)$/i);
        if (smMatch && isSafePublicUrl(smMatch[1].trim())) {
          sitemapUrls.push(smMatch[1].trim());
          continue;
        }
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
      res.json({ ok: true, found: true, disallowedPaths, sitemapUrls: sitemapUrls.slice(0, 8) });
    } catch {
      res.json({ ok: true, found: false, disallowedPaths: [], sitemapUrls: [] });
    }
  });

  app.post('/api/trace-redirect', async (req, res) => {
    const startUrl = normalizePublicUrlInput(String(req.body?.url || ''));
    if (!isSafePublicUrl(startUrl)) {
      res.status(400).json({ ok: false, error: 'Please provide a valid public http:// or https:// URL.' });
      return;
    }

    const chain: Array<{ url: string; status: number; statusText: string; location: string | null; note?: string }> = [];
    let current = startUrl;
    const visited = new Set<string>();

    for (let i = 0; i < 10; i++) {
      if (visited.has(current)) {
        chain.push({ url: current, status: 0, statusText: 'Loop', location: null, note: 'Redirect loop detected' });
        break;
      }
      if (!isSafePublicUrl(current)) {
        chain.push({ url: current, status: 0, statusText: 'Blocked', location: null, note: 'Non-public URL blocked' });
        break;
      }
      let curHost = '';
      try {
        curHost = new URL(current).hostname;
      } catch {
        break;
      }
      const pubIp = await resolvePublicTargetIp(curHost);
      if (!pubIp) {
        chain.push({ url: current, status: 0, statusText: 'Blocked', location: null, note: 'Non-public IP host blocked' });
        break;
      }

      visited.add(current);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);

      try {
        const r = await fetch(current, {
          method: 'GET',
          redirect: 'manual',
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' },
          signal: controller.signal,
        });
        clearTimeout(timer);
        const location = r.headers.get('location');
        chain.push({
          url: current,
          status: r.status,
          statusText: r.statusText || '',
          location,
        });
        if (r.status >= 300 && r.status < 400 && location) {
          const nextUrl = new URL(location, current).toString();
          if (!isSafePublicUrl(nextUrl)) {
            chain.push({ url: nextUrl, status: 0, statusText: 'Blocked', location: null, note: 'Non-public redirect target blocked' });
            break;
          }
          current = nextUrl;
          continue;
        }
        // Check HTML meta refresh if 200 OK HTML
        const ct = r.headers.get('content-type') || '';
        if (r.status >= 200 && r.status < 300 && ct.includes('text/html')) {
          const body = (await r.text()).slice(0, 16000);
          const metaMatch = body.match(/<meta[^>]+http-equiv=["']?refresh["']?[^>]+content=["'][^"']*url=([^"'>\s]+)/i);
          if (metaMatch && metaMatch[1]) {
            const nextUrl = new URL(metaMatch[1], current).toString();
            if (isSafePublicUrl(nextUrl) && nextUrl !== current) {
              chain[chain.length - 1].note = 'HTML meta refresh redirect';
              chain[chain.length - 1].location = nextUrl;
              current = nextUrl;
              continue;
            }
          }
        }
        break;
      } catch (err) {
        clearTimeout(timer);
        chain.push({
          url: current,
          status: 0,
          statusText: 'Network Error',
          location: null,
          note: err instanceof Error ? err.message : 'Request failed or timed out',
        });
        break;
      }
    }

    res.json({
      ok: true,
      startUrl,
      finalUrl: chain.length > 0 ? chain[chain.length - 1].url : startUrl,
      totalHops: Math.max(0, chain.length - 1),
      chain,
    });
  });

  app.post('/api/check-urls', async (req, res) => {
    const urls: string[] = Array.isArray(req.body?.urls) ? req.body.urls : [];
    if (urls.length === 0) {
      res.status(400).json({ ok: false, error: 'Provide at least one URL to check.' });
      return;
    }

    const concurrency = 8;
    const results: Array<{
      url: string;
      finalUrl?: string;
      reachable: boolean;
      status: number;
      category: string;
      latencyMs: number;
      error?: string;
    }> = new Array(urls.length);

    let cursor = 0;
    async function worker() {
      while (cursor < urls.length) {
        const index = cursor++;
        const rawInput = String(urls[index] || '').trim();
        const normalized = normalizePublicUrlInput(rawInput);
        if (!isSafePublicUrl(normalized)) {
          results[index] = {
            url: rawInput,
            reachable: false,
            status: 0,
            category: 'Invalid URL',
            latencyMs: 0,
            error: 'Must be a valid public http(s) URL',
          };
          continue;
        }

        const started = Date.now();
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);
        try {
          let resp = await fetch(normalized, {
            method: 'HEAD',
            redirect: 'follow',
            headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BikashResearchToolkit/1.0)' },
            signal: controller.signal,
          });
          if (resp.status === 405 || resp.status === 403 || resp.status === 400) {
            resp = await fetch(normalized, {
              method: 'GET',
              redirect: 'follow',
              headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BikashResearchToolkit/1.0)' },
              signal: controller.signal,
            });
          }
          clearTimeout(timer);
          results[index] = {
            url: rawInput,
            finalUrl: resp.url,
            reachable: resp.status >= 200 && resp.status < 400,
            status: resp.status,
            category: resp.ok ? 'Available' : 'Unavailable HTTP Status',
            latencyMs: Date.now() - started,
          };
        } catch (err) {
          clearTimeout(timer);
          results[index] = {
            url: rawInput,
            reachable: false,
            status: 0,
            category: 'Network Error',
            latencyMs: Date.now() - started,
            error: err instanceof Error ? err.message : 'Timeout or DNS failure',
          };
        }
      }
    }

    await Promise.all(Array.from({ length: Math.min(concurrency, urls.length) }, () => worker()));
    res.json({ ok: true, results });
  });

  app.get('/api/dns-lookup', async (req, res) => {
    const rawDomain = String(req.query.domain || '')
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .split('/')[0]
      .split(':')[0];

    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(rawDomain)) {
      res.status(400).json({ ok: false, error: 'Enter a valid public domain name (e.g. github.com).' });
      return;
    }

    const types = ['A', 'AAAA', 'MX', 'TXT', 'NS', 'CNAME'];
    const records: Record<string, Array<{ name: string; type: number; TTL: number; data: string }>> = {};

    await Promise.all(
      types.map(async (type) => {
        try {
          const r = await fetch(`https://dns.google/resolve?name=${encodeURIComponent(rawDomain)}&type=${type}`);
          const data = (await r.json()) as { Answer?: Array<{ name: string; type: number; TTL: number; data: string }> };
          records[type] = Array.isArray(data.Answer) ? data.Answer : [];
        } catch {
          records[type] = [];
        }
      })
    );

    let rdap: {
      ldhName?: string;
      registrar?: string;
      status?: string[];
      events?: Array<{ eventAction: string; eventDate: string }>;
      nameservers?: string[];
    } | null = null;
    try {
      const rdapRes = await fetch(`https://rdap.org/domain/${encodeURIComponent(rawDomain)}`);
      if (rdapRes.ok) {
        const rawRdap = (await rdapRes.json()) as {
          ldhName?: string;
          status?: string[];
          events?: Array<{ eventAction: string; eventDate: string }>;
          nameservers?: Array<{ ldhName?: string }>;
          entities?: Array<{ roles?: string[]; vcardArray?: unknown[] }>;
        };
        let registrar = '';
        if (Array.isArray(rawRdap.entities)) {
          const regEntity = rawRdap.entities.find((e) => e.roles?.includes('registrar'));
          if (regEntity && Array.isArray(regEntity.vcardArray) && Array.isArray(regEntity.vcardArray[1])) {
            const fnField = (regEntity.vcardArray[1] as Array<unknown[]>).find((f) => f[0] === 'fn');
            if (fnField && typeof fnField[3] === 'string') registrar = fnField[3];
          }
        }
        rdap = {
          ldhName: rawRdap.ldhName || rawDomain,
          registrar: registrar || undefined,
          status: rawRdap.status || [],
          events: rawRdap.events || [],
          nameservers: (rawRdap.nameservers || []).map((n) => n.ldhName || '').filter(Boolean),
        };
      }
    } catch {
      rdap = null;
    }

    res.json({ ok: true, domain: rawDomain, records, rdap });
  });

  const DISCOVERY_UA = 'Mozilla/5.0 (compatible; BikashResearchToolkit/1.0; +https://www.linkedin.com/in/bikash-ahammed-b351b7443)';
  const STOP_WORDS = new Set([
    'inc', 'llc', 'ltd', 'corp', 'corporation', 'company', 'co', 'group',
    'services', 'service', 'solutions', 'contractors', 'contractor',
    'the', 'and', 'of', 'for', 'usa', 'us',
  ]);
  const DIRECTORY_SKIP_HOSTS = new Set([
    'facebook.com', 'linkedin.com', 'instagram.com', 'youtube.com', 'tiktok.com', 'pinterest.com',
    'twitter.com', 'x.com', 'yelp.com', 'bbb.org', 'trustpilot.com',
    'wikipedia.org', 'wikidata.org', 'yellowpages.com', 'mapquest.com',
    'bloomberg.com', 'glassdoor.com', 'indeed.com', 'dnb.com', 'zoominfo.com',
    'manta.com', 'angi.com', 'homeadvisor.com', 'thumbtack.com', 'houzz.com',
    'nextdoor.com', 'superpages.com', 'chamberofcommerce.com', 'alignable.com',
    'crunchbase.com', 'google.com', 'goo.gl', 'maps.app.goo.gl', 'w3.org', 'schema.org',
  ]);

  function tokenizeName(s: string): string[] {
    return String(s || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
  }

  function extractRootHost(rawUrl: string): string {
    try {
      const normalized = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
      return new URL(normalized).hostname.toLowerCase().replace(/^www\./, '');
    } catch {
      return '';
    }
  }

  function isDirectoryHost(host: string): boolean {
    if (!host) return true;
    if (DIRECTORY_SKIP_HOSTS.has(host)) return true;
    for (const d of DIRECTORY_SKIP_HOSTS) {
      if (host.endsWith(`.${d}`)) return true;
    }
    return false;
  }

  async function fetchTimed(url: string, init: RequestInit = {}, timeoutMs = 5000): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  function getServerGoogleGenAI(): GoogleGenAI | null {
    const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }

  async function discoverUrlsViaGoogleGrounding(
    searchPrompt: string,
    limit = 6
  ): Promise<Array<{ url: string; title: string }>> {
    const ai = getServerGoogleGenAI();
    if (!ai) return [];
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: searchPrompt,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });
      const rawItems: Array<{ url: string; title: string }> = [];
      const seenRaw = new Set<string>();
      const pushRaw = (rawUrl: string, title: string) => {
        const clean = String(rawUrl || '').trim();
        if (!clean || !isSafePublicUrl(clean) || seenRaw.has(clean)) return;
        seenRaw.add(clean);
        rawItems.push({ url: clean, title: String(title || '').trim() });
      };

      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      for (const chunk of chunks) {
        const web = (chunk as { web?: { uri?: string; title?: string } }).web;
        if (web?.uri) pushRaw(web.uri, web.title || '');
      }

      const txt = response.text || '';
      const urlMatches = txt.match(/https?:\/\/[^\s"'<>)\]]+/gi) || [];
      for (const u of urlMatches) {
        pushRaw(u.replace(/[.,;:!?)]+$/, ''), '');
      }

      const resolved: Array<{ url: string; title: string }> = [];
      const seenFinal = new Set<string>();
      await Promise.all(
        rawItems.slice(0, limit).map(async (item) => {
          let finalUrl = item.url;
          if (/vertexaisearch\.cloud\.google\.com/i.test(finalUrl)) {
            try {
              const r = await fetchTimed(finalUrl, { method: 'HEAD', redirect: 'follow' }, 3500);
              if (r.url && isSafePublicUrl(r.url)) {
                finalUrl = r.url;
              }
            } catch {
              // ignore redirect unwrap error
            }
          }
          if (!isSafePublicUrl(finalUrl) || /vertexaisearch\.cloud\.google\.com/i.test(finalUrl) || seenFinal.has(finalUrl)) {
            return;
          }
          seenFinal.add(finalUrl);
          resolved.push({ url: finalUrl, title: item.title });
        })
      );
      return resolved;
    } catch {
      return [];
    }
  }

  function extractPhonesFromHtmlContent(html: string): string[] {
    const out = new Set<string>();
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

  async function discoverRealBusinessCandidates(
    query: string,
    phoneHint = '',
    deepRetry = false,
    entityOut?: { name: string; address: string; phone: string; mapsUrl: string; bbbUrl: string }
  ): Promise<
    Array<{
      url: string;
      entityName: string;
      source: string;
      score: number;
      phoneMatched?: boolean;
      mapsVerified?: boolean;
      matchedPhone?: string;
      matchedAddress?: string;
    }>
  > {
    const parsedInput = parseWebsiteFinderInputLine(query, phoneHint);
    const cleanName = parsedInput.businessName;
    const rawPhone = parsedInput.phone;
    const qTokens = tokenizeName(cleanName);
    const phoneVariants = rawPhone ? buildPhoneSearchVariants(rawPhone) : null;
    if (!qTokens.length && !phoneVariants) return [];

    const chromeHeaders = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
    };

    type CandidateItem = {
      url: string;
      host: string;
      entityName: string;
      source: string;
      score: number;
      phoneMatched: boolean;
      mapsVerified: boolean;
      matchedPhone: string;
      matchedAddress: string;
    };

    const candidates = new Map<string, CandidateItem>();

    const addCandidate = (
      rawUrl: string,
      entityName: string,
      source: string,
      baseBonus: number,
      opts: {
        phoneMatched?: boolean;
        mapsVerified?: boolean;
        matchedPhone?: string;
        matchedAddress?: string;
        resolvedNameTokens?: string[];
      } = {}
    ) => {
      const cleanedUrl = stripTrackingQueryParams(/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`);
      if (!isSafePublicUrl(cleanedUrl)) return;
      const host = extractRootHost(cleanedUrl);
      if (isDirectoryHost(host) || isExcludedMapsWebsiteHost(host)) return;

      const eTokens = tokenizeName(entityName);
      const matchTokens = qTokens.length > 0
        ? qTokens
        : (opts.resolvedNameTokens && opts.resolvedNameTokens.length > 0
            ? opts.resolvedNameTokens
            : tokenizeName(pickedMapsPlace.value?.name || pickedBbbPlace.value?.name || ''));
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
        if (!matchTokens.length) return;
        if (hits === 0) return;
        if (matchTokens.length >= 2 && hits < matchTokens.length) {
          const allTokensInSlug = matchTokens.every((mt) => hostSlug.includes(mt));
          if (!allTokensInSlug && !opts.mapsVerified) return;
        }
      }

      let score =
        (matchTokens.length ? Math.round((hits / Math.max(1, matchTokens.length)) * 100) : 70) +
        baseBonus;
      if (isPhoneVerified) score += 260;
      if (opts.mapsVerified) score += 85;
      const cmpTargetName = cleanName || pickedMapsPlace.value?.name || pickedBbbPlace.value?.name || '';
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

    // Stage 1: Multi-Query Google Maps Places Waterfall (core10 + formatted + automatic +1 add/remove fallback)
    const pickedMapsPlace: { value: { name: string; address: string; phone: string } | null } = { value: null };
    let hasPhoneMatchedMapsWebsite = false;

    const recordMapsPlaces = (places: ReturnType<typeof extractPlacesFromMapsJson>) => {
      for (const p of places) {
        const pPhoneMatch = Boolean(rawPhone && p.phone && phonesMatchStrictly(p.phone, rawPhone));
        const pNameToks = tokenizeName(p.name || '');
        const pNameHits = qTokens.filter((qt) =>
          pNameToks.some((nt) => nt === qt || nt.startsWith(qt) || qt.startsWith(nt))
        ).length;
        const nameAligned =
          qTokens.length === 0 ||
          pNameHits >= Math.min(2, qTokens.length) ||
          (qTokens.length === 1 && pNameHits === 1);

        if (pPhoneMatch || (nameAligned && !pickedMapsPlace.value)) {
          pickedMapsPlace.value = {
            name: p.name || pickedMapsPlace.value?.name || '',
            address: p.address || pickedMapsPlace.value?.address || '',
            phone: p.phone || pickedMapsPlace.value?.phone || '',
          };
        }

        if (p.website && isSafePublicUrl(p.website)) {
          if (pPhoneMatch) {
            hasPhoneMatchedMapsWebsite = true;
            addCandidate(p.website, p.name || cleanName, 'Google Maps (Phone Verified)', 95, {
              phoneMatched: true,
              mapsVerified: true,
              matchedPhone: p.phone,
              matchedAddress: p.address,
            });
          } else if (nameAligned) {
            addCandidate(p.website, p.name || cleanName, 'Google Maps Listing', 65, {
              phoneMatched: false,
              mapsVerified: true,
              matchedPhone: p.phone,
              matchedAddress: p.address,
            });
          }
        }
      }
    };

    const primaryMapsQueries: string[] = [];
    const leadPhoneQuery = phoneVariants
      ? (phoneVariants.withoutCountry[2] || phoneVariants.withoutCountry[0] || phoneVariants.allVariants[0] || phoneVariants.original)
      : '';
    if (cleanName && phoneVariants) {
      if (phoneVariants.withoutCountry[2]) primaryMapsQueries.push(`${cleanName} ${phoneVariants.withoutCountry[2]}`);
      if (phoneVariants.withoutCountry[0]) primaryMapsQueries.push(`${cleanName} ${phoneVariants.withoutCountry[0]}`);
      if (phoneVariants.withoutCountry[2]) primaryMapsQueries.push(phoneVariants.withoutCountry[2]);
      if (phoneVariants.withoutCountry[1]) primaryMapsQueries.push(phoneVariants.withoutCountry[1]);
    } else if (cleanName) {
      primaryMapsQueries.push(cleanName);
    } else if (phoneVariants) {
      if (phoneVariants.withoutCountry[2]) primaryMapsQueries.push(phoneVariants.withoutCountry[2]);
      if (phoneVariants.withoutCountry[0]) primaryMapsQueries.push(phoneVariants.withoutCountry[0]);
      if (phoneVariants.withoutCountry[1]) primaryMapsQueries.push(phoneVariants.withoutCountry[1]);
      if (phoneVariants.original && !primaryMapsQueries.includes(phoneVariants.original)) {
        primaryMapsQueries.push(phoneVariants.original);
      }
    }

    await Promise.all(
      Array.from(new Set(primaryMapsQueries)).slice(0, 4).map(async (mq) => {
        const places = await fetchGoogleMapsPlacesViaTbm(mq, chromeHeaders, deepRetry ? 12000 : 9500);
        recordMapsPlaces(places);
      })
    );

    // Retry with +1 added AND country code removed whenever phone search didn't find a phone-matched website
    if (phoneVariants && !hasPhoneMatchedMapsWebsite) {
      const retryPhoneQueries: string[] = [];
      const plus1Pick = phoneVariants.withPlus1[0];
      const plus1Compact = phoneVariants.withPlus1[2];
      const plus1Dash = phoneVariants.withPlus1[3];
      const noCountryPick = phoneVariants.withoutCountry[0];
      const noCountryParen = phoneVariants.withoutCountry[1];
      const noCountryAlt = phoneVariants.withoutCountry[2];

      if (cleanName) {
        if (plus1Pick) retryPhoneQueries.push(`${cleanName} ${plus1Pick}`);
        if (noCountryParen) retryPhoneQueries.push(`${cleanName} ${noCountryParen}`);
        if (noCountryPick) retryPhoneQueries.push(`${cleanName} ${noCountryPick}`);
        retryPhoneQueries.push(cleanName);
      }
      for (const v of [plus1Pick, plus1Compact, plus1Dash, noCountryParen, noCountryPick, noCountryAlt].filter(Boolean) as string[]) {
        if (!primaryMapsQueries.includes(v)) {
          retryPhoneQueries.push(v);
        }
      }

      const dedupedRetries = Array.from(new Set(retryPhoneQueries)).slice(0, deepRetry ? 8 : 6);
      for (let i = 0; i < dedupedRetries.length; i += 2) {
        if (hasPhoneMatchedMapsWebsite) break;
        const pair = dedupedRetries.slice(i, i + 2);
        await Promise.all(
          pair.map(async (rq) => {
            const places = await fetchGoogleMapsPlacesViaTbm(rq, chromeHeaders, deepRetry ? 11000 : 8500);
            recordMapsPlaces(places);
          })
        );
      }
    }

    // Secondary Maps lookup by "<Name> <City> <State>" if Maps found the business listing without a website field
    if (candidates.size === 0 && pickedMapsPlace.value?.name && pickedMapsPlace.value?.address) {
      const locParts = pickedMapsPlace.value.address.split(',').slice(1, 3).join(' ').replace(/\d{5}(?:-\d{4})?/, '').trim();
      if (locParts) {
        const geoQuery = `${pickedMapsPlace.value.name} ${locParts}`.trim();
        recordMapsPlaces(await fetchGoogleMapsPlacesViaTbm(geoQuery, chromeHeaders, deepRetry ? 10500 : 8000));
      }
    }

    // Direct Google Maps HTML search preload fallback if tbm=map had 0 websites
    if (candidates.size === 0 && (cleanName || pickedMapsPlace.value?.name || leadPhoneQuery)) {
      const searchLabel = pickedMapsPlace.value?.name || cleanName || leadPhoneQuery;
      try {
        const gmRes = await fetchTimed(
          `https://www.google.com/maps/search/${encodeURIComponent(searchLabel)}?hl=en&gl=us`,
          { method: 'GET', headers: chromeHeaders },
          deepRetry ? 11500 : 9000
        );
        if (gmRes.ok) {
          const gmHtml = (await gmRes.text()).slice(0, 350000);
          const { previewUrls, embeddedJsonPayloads } = extractMapsPreloadUrlsFromHtml(gmHtml);
          for (const payload of embeddedJsonPayloads) {
            recordMapsPlaces(extractPlacesFromMapsJson(payload));
          }
          for (const pUrl of previewUrls.slice(0, deepRetry ? 4 : 3)) {
            if (hasPhoneMatchedMapsWebsite) break;
            try {
              const pr = await fetchTimed(pUrl, { method: 'GET', headers: chromeHeaders }, deepRetry ? 8500 : 6500);
              if (pr.ok) {
                const json = parseGoogleMapsXssiJson(await pr.text());
                if (json) recordMapsPlaces(extractPlacesFromMapsJson(json));
              }
            } catch {
              // ignore preview error
            }
          }
        }
      } catch {
        // ignore maps HTML fallback error
      }
    }

    // Stage 1B: Better Business Bureau (BBB) Public Registry lookup (recovers exact company name + City/State + website)
    const pickedBbbPlace: { value: { name: string; address: string; phone: string; bbbUrl: string } | null } = { value: null };
    if (!pickedMapsPlace.value?.name || !pickedMapsPlace.value?.address || candidates.size === 0) {
      const bbbLookupTerms = Array.from(
        new Set([phoneVariants?.withoutCountry[2], phoneVariants?.withoutCountry[0], phoneVariants?.withoutCountry[1], cleanName, pickedMapsPlace.value?.name].filter(Boolean) as string[])
      ).slice(0, 3);
      for (const bt of bbbLookupTerms) {
        if (pickedBbbPlace.value) break;
        try {
          const bRes = await fetchTimed(
            `https://www.bbb.org/api/search?find_text=${encodeURIComponent(bt)}&page=1&touched=1`,
            { headers: chromeHeaders },
            deepRetry ? 7000 : 5500
          );
          if (!bRes.ok) continue;
          const bJson = (await bRes.json()) as {
            results?: Array<{
              businessName?: string;
              address?: string;
              city?: string;
              state?: string;
              postalcode?: string;
              phone?: string[];
              reportUrl?: string;
            }>;
          };
          for (const item of bJson.results || []) {
            const phones = Array.isArray(item.phone) ? item.phone : [];
            const bPhoneMatch = Boolean(rawPhone && phones.some((ph) => phonesMatchStrictly(ph, rawPhone)));
            const bTokens = tokenizeName(item.businessName || '');
            const bHits = qTokens.filter((qt) => bTokens.some((btok) => btok === qt || btok.startsWith(qt))).length;
            const bNameOk = qTokens.length > 0 && bHits >= Math.min(2, qTokens.length);
            const mapNameOk = pickedMapsPlace.value?.name && tokenizeName(pickedMapsPlace.value.name).some((mt) => bTokens.includes(mt));
            if (bPhoneMatch || bNameOk || mapNameOk) {
              const fullLoc = [item.address, item.city && item.state ? `${item.city}, ${item.state}${item.postalcode ? ` ${item.postalcode}` : ''}` : '']
                .filter(Boolean)
                .join(', ');
              const bbbUrl = item.reportUrl ? `https://www.bbb.org${item.reportUrl.startsWith('/') ? '' : '/'}${item.reportUrl}` : '';
              pickedBbbPlace.value = {
                name: item.businessName || '',
                address: fullLoc,
                phone: phones[0] || '',
                bbbUrl,
              };
              break;
            }
          }
        } catch {
          // ignore BBB lookup timeout
        }
      }
    }

    // Attempt to pull external business website from BBB profile page when available
    if (candidates.size === 0 && pickedBbbPlace.value?.bbbUrl) {
      try {
        const bpRes = await fetchTimed(pickedBbbPlace.value.bbbUrl, { method: 'GET', headers: chromeHeaders }, 6500);
        if (bpRes.ok) {
          const bpHtml = (await bpRes.text()).slice(0, 220000);
          const websiteJsonMatch = bpHtml.match(/"websiteUrl"\s*:\s*"(https?:\/\/[^"]+)"/i)
            || bpHtml.match(/<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>\s*(?:Visit\s+Website|Website)\s*<\/a>/i);
          if (websiteJsonMatch?.[1]) {
            addCandidate(websiteJsonMatch[1], pickedBbbPlace.value.name, 'BBB Business Profile', 68, {
              phoneMatched: Boolean(rawPhone && pickedBbbPlace.value.phone && phonesMatchStrictly(pickedBbbPlace.value.phone, rawPhone)),
              matchedPhone: pickedBbbPlace.value.phone,
              matchedAddress: pickedBbbPlace.value.address,
            });
          }
        }
      } catch {
        // ignore BBB profile scrape failure (e.g. WAF challenge)
      }
    }

    // Stage 2: Parallel Company Directories & Public Web Search (using clean name + core10/formatted phone variants)
    const dirBaseName = cleanName || pickedMapsPlace.value?.name || pickedBbbPlace.value?.name || '';
    const resolvedLocation = pickedMapsPlace.value?.address || pickedBbbPlace.value?.address || '';
    const dirTokens = tokenizeName(dirBaseName);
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
            dirQueryWithCity && rawPhone
              ? `${dirQueryWithCity} ${phoneVariants?.withoutCountry[0] || rawPhone}`
              : dirQueryWithCity,
            dirBaseName && cityHint ? `"${dirBaseName}" ${cityHint} official website` : '',
            phoneVariants?.withoutCountry[2] || '',
            phoneVariants?.withoutCountry[0] || '',
            phoneVariants?.withoutCountry[1] || '',
            dirBaseName ? `${dirBaseName} official website` : '',
          ].filter(Boolean)
        )
      ).slice(0, deepRetry ? 5 : 4);

      const phoneProbeQueue = new Map<string, { url: string; title: string; source: string }>();
      const enqueuePhoneProbe = (rawU: string, title: string, src: string) => {
        if (!rawPhone) return;
        const cleaned = stripTrackingQueryParams(/^https?:\/\//i.test(rawU) ? rawU : `https://${rawU}`);
        if (!isSafePublicUrl(cleaned)) return;
        const h = extractRootHost(cleaned);
        if (!h || isDirectoryHost(h) || isExcludedMapsWebsiteHost(h) || candidates.has(h) || phoneProbeQueue.has(h)) return;
        phoneProbeQueue.set(h, { url: cleaned, title, source: src });
      };

      await Promise.all([
        ...Array.from(new Set(cbQueries)).map(async (cq, idx) => {
          try {
            const r = await fetchTimed(`https://autocomplete.clearbit.com/v1/companies/suggest?query=${encodeURIComponent(cq)}`, {}, 5000);
            if (!r.ok) return;
            const items = (await r.json()) as Array<{ name?: string; domain?: string }>;
            for (const it of items) {
              if (it.domain) {
                addCandidate(`https://${it.domain}`, it.name || it.domain, 'Company Directory', idx === 0 ? 18 : 10, {
                  matchedAddress: resolvedLocation,
                });
              }
            }
          } catch {
            // ignore
          }
        }),
        ...(dirBaseName
          ? [
              (async () => {
                try {
                  const r = await fetchTimed(
                    `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(dirBaseName)}&language=en&format=json&limit=5`,
                    { headers: { 'User-Agent': DISCOVERY_UA } },
                    5500
                  );
                  if (!r.ok) return;
                  const j = (await r.json()) as { search?: Array<{ id?: string }> };
                  const ids = (j.search || []).map((s) => s.id).filter(Boolean) as string[];
                  if (!ids.length) return;
                  const r2 = await fetchTimed(
                    `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${ids.join('|')}&props=claims|labels&languages=en&format=json`,
                    { headers: { 'User-Agent': DISCOVERY_UA } },
                    5500
                  );
                  if (!r2.ok) return;
                  const j2 = (await r2.json()) as {
                    entities?: Record<string, { labels?: { en?: { value?: string } }; claims?: { P856?: Array<{ mainsnak?: { datavalue?: { value?: string } } }> } }>;
                  };
                  for (const ent of Object.values(j2.entities || {})) {
                    const label = ent.labels?.en?.value || '';
                    for (const c of ent.claims?.P856 || []) {
                      const u = c.mainsnak?.datavalue?.value;
                      if (u) addCandidate(u, label, 'Wikidata Official', 45, { matchedAddress: resolvedLocation });
                    }
                  }
                } catch {
                  // ignore
                }
              })(),
              (async () => {
                try {
                  const r = await fetchTimed(
                    `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(dirBaseName)}&gsrlimit=4&prop=pageprops&ppprop=wikibase_item&format=json`,
                    { headers: { 'User-Agent': DISCOVERY_UA } },
                    5500
                  );
                  if (!r.ok) return;
                  const j = (await r.json()) as { query?: { pages?: Record<string, { pageprops?: { wikibase_item?: string } }> } };
                  const qids = Object.values(j.query?.pages || {})
                    .map((p) => p.pageprops?.wikibase_item)
                    .filter(Boolean) as string[];
                  if (!qids.length) return;
                  const r2 = await fetchTimed(
                    `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${qids.join('|')}&props=claims|labels&languages=en&format=json`,
                    { headers: { 'User-Agent': DISCOVERY_UA } },
                    5500
                  );
                  if (!r2.ok) return;
                  const j2 = (await r2.json()) as {
                    entities?: Record<string, { labels?: { en?: { value?: string } }; claims?: { P856?: Array<{ mainsnak?: { datavalue?: { value?: string } } }> } }>;
                  };
                  for (const ent of Object.values(j2.entities || {})) {
                    const label = ent.labels?.en?.value || '';
                    for (const c of ent.claims?.P856 || []) {
                      const u = c.mainsnak?.datavalue?.value;
                      if (u) addCandidate(u, label, 'Wikipedia Official', 42, { matchedAddress: resolvedLocation });
                    }
                  }
                } catch {
                  // ignore
                }
              })(),
              (async () => {
                try {
                  const r = await fetchTimed(
                    `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(dirQueryWithCity)}&format=json&extratags=1&limit=6`,
                    { headers: { 'User-Agent': DISCOVERY_UA } },
                    5500
                  );
                  if (!r.ok) return;
                  const arr = (await r.json()) as Array<{ display_name?: string; extratags?: Record<string, string> }>;
                  for (const it of arr) {
                    const w = it.extratags?.website || it.extratags?.['contact:website'] || it.extratags?.url;
                    const oPhone = it.extratags?.phone || it.extratags?.['contact:phone'] || '';
                    const oMatch = Boolean(rawPhone && oPhone && phonesMatchStrictly(oPhone, rawPhone));
                    if (w) {
                      addCandidate(w, (it.display_name || '').split(',')[0], 'Business Map Registry', 24, {
                        phoneMatched: oMatch,
                        matchedPhone: oPhone,
                        matchedAddress: it.display_name || resolvedLocation,
                      });
                    }
                  }
                } catch {
                  // ignore
                }
              })(),
            ]
          : []),
        ...webSearchQueries.map(async (wq) => {
          await Promise.all([
            (async () => {
              try {
                const r = await fetchTimed(
                  `https://html.duckduckgo.com/html/?q=${encodeURIComponent(wq)}&kl=us-en`,
                  { headers: chromeHeaders },
                  deepRetry ? 7500 : 5500
                );
                if (r.status !== 200) return;
                const html = await r.text();
                const ddgHits = parseDuckDuckGoHits(html);
                for (const h of ddgHits.slice(0, 6)) {
                  const snippetPhones = extractPhonesFromHtmlContent(h.snippet || '');
                  const snippetPhoneHit = Boolean(rawPhone && snippetPhones.some((sp) => phonesMatchStrictly(sp, rawPhone)));
                  addCandidate(h.url, h.title || dirBaseName, 'Web Search', snippetPhoneHit ? 42 : 24, {
                    phoneMatched: snippetPhoneHit,
                    matchedPhone: snippetPhoneHit ? (snippetPhones.find((sp) => phonesMatchStrictly(sp, rawPhone)) || rawPhone) : '',
                    matchedAddress: resolvedLocation,
                  });
                  if (!snippetPhoneHit && rawPhone) enqueuePhoneProbe(h.url, h.title || dirBaseName, 'Web Search');
                }
              } catch {
                // ignore
              }
            })(),
            (async () => {
              try {
                const r = await fetchTimed(
                  `https://www.bing.com/search?q=${encodeURIComponent(wq)}&mkt=en-US&setlang=en-US`,
                  { headers: chromeHeaders },
                  deepRetry ? 7500 : 5500
                );
                if (r.status !== 200) return;
                const html = await r.text();
                const bingHits = parseBingSerpHits(html);
                for (const h of bingHits.slice(0, 6)) {
                  const snippetPhones = extractPhonesFromHtmlContent(h.snippet || '');
                  const snippetPhoneHit = Boolean(rawPhone && snippetPhones.some((sp) => phonesMatchStrictly(sp, rawPhone)));
                  addCandidate(h.url, h.title || dirBaseName, 'Bing Web Search', snippetPhoneHit ? 42 : 24, {
                    phoneMatched: snippetPhoneHit,
                    matchedPhone: snippetPhoneHit ? (snippetPhones.find((sp) => phonesMatchStrictly(sp, rawPhone)) || rawPhone) : '',
                    matchedAddress: resolvedLocation,
                  });
                  if (!snippetPhoneHit && rawPhone) enqueuePhoneProbe(h.url, h.title || dirBaseName, 'Bing Web Search');
                }
              } catch {
                // ignore
              }
            })(),
            (async () => {
              try {
                const r = await fetchTimed(
                  `https://www.google.com/search?q=${encodeURIComponent(wq)}&hl=en&gl=us`,
                  { headers: chromeHeaders },
                  deepRetry ? 7500 : 5500
                );
                if (r.status !== 200) return;
                const html = await r.text();
                const seenG = new Set<string>();
                for (const m of html.matchAll(/href="(?:\/url\?q=)?(https?:\/\/[^"&]+)[^"]*"[^>]*>([\s\S]*?)<\/a>/gi)) {
                  let u = m[1];
                  try {
                    const parsedU = new URL(u);
                    if (parsedU.hostname.endsWith('google.com') && parsedU.pathname === '/url') {
                      u = parsedU.searchParams.get('q') || u;
                    }
                  } catch { /* ignore */ }
                  u = decodeHtmlText(u);
                  if (!/^https?:\/\//i.test(u) || /google\.|gstatic\.|youtube\.com\/results|accounts\.google/i.test(u) || seenG.has(u)) continue;
                  seenG.add(u);
                  const titleTxt = decodeHtmlText(m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
                  addCandidate(u, titleTxt || dirBaseName, 'Google Search', 32, {
                    matchedAddress: resolvedLocation,
                  });
                  if (rawPhone) enqueuePhoneProbe(u, titleTxt || dirBaseName, 'Google Search');
                  if (seenG.size >= 6) break;
                }
              } catch {
                // ignore
              }
            })(),
          ]);
        }),
        ...(dirBaseName || phoneVariants
          ? [
              (async () => {
                try {
                  const gPrompt = dirQueryWithCity
                    ? `Find the official company website URL for "${dirQueryWithCity}"${rawPhone ? ` (Phone: ${phoneVariants?.withoutCountry[0] || rawPhone})` : ''}. Cite the official domain.`
                    : `Find the official company website URL for business phone number ${phoneVariants?.withoutCountry[0] || rawPhone} or ${phoneVariants?.withoutCountry[2] || ''}. Cite the official domain.`;
                  const hits = await discoverUrlsViaGoogleGrounding(gPrompt, 6);
                  for (const h of hits) {
                    addCandidate(h.url, h.title || dirBaseName, 'Google Search Grounding', 38, {
                      matchedAddress: resolvedLocation,
                    });
                    if (rawPhone) enqueuePhoneProbe(h.url, h.title || dirBaseName, 'Google Search Grounding');
                  }
                } catch {
                  // ignore
                }
              })(),
            ]
          : []),
      ]);

      // On-page phone verification pass for top organic SERP URLs if snippet omitted the phone
      if (rawPhone && !hasPhoneMatchedMapsWebsite && !Array.from(candidates.values()).some((c) => c.phoneMatched) && phoneProbeQueue.size > 0) {
        const probeList = Array.from(phoneProbeQueue.values()).slice(0, deepRetry ? 8 : 5);
        await Promise.all(
          probeList.map(async (item) => {
            try {
              const host = extractRootHost(item.url);
              if (!host || candidates.has(host)) return;
              const pubIp = await resolvePublicTargetIp(host);
              if (!pubIp) return;
              const pr = await fetchTimed(item.url, { method: 'GET', redirect: 'follow', headers: chromeHeaders }, deepRetry ? 7000 : 5000);
              if (pr.status < 200 || pr.status >= 400) return;
              const pHtml = (await pr.text()).slice(0, 150000);
              const finalProbeUrl = pr.url || item.url;
              let pPhones = extractPhonesFromHtmlContent(pHtml);
              let matched = pPhones.some((pp) => phonesMatchStrictly(pp, rawPhone));
              if (!matched) {
                try {
                  const cMatch = pHtml.match(/href=["']([^"']*(?:contact|about)[^"']*)["']/i);
                  const cUrl = cMatch ? new URL(cMatch[1], finalProbeUrl).toString() : `${new URL(finalProbeUrl).origin}/contact`;
                  if (isSafePublicUrl(cUrl) && cUrl !== finalProbeUrl) {
                    const cr = await fetchTimed(cUrl, { method: 'GET', redirect: 'follow', headers: chromeHeaders }, deepRetry ? 5500 : 4000);
                    if (cr.status >= 200 && cr.status < 400) {
                      const cPhones = extractPhonesFromHtmlContent((await cr.text()).slice(0, 120000));
                      if (cPhones.some((pp) => phonesMatchStrictly(pp, rawPhone))) matched = true;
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
                  matchedPhone: pPhones.find((pp) => phonesMatchStrictly(pp, rawPhone)) || rawPhone,
                  matchedAddress: resolvedLocation,
                });
              }
            } catch { /* ignore */ }
          })
        );
      }
    }

    // Stage 3: Smart Domain + Geo/Acronym Guessing with STRICT On-Page & /contact Phone Verification
    if (!hasPhoneMatchedMapsWebsite && dirBaseName && (candidates.size === 0 || (rawPhone && !Array.from(candidates.values()).some((c) => c.phoneMatched)))) {
      const effectivePhoneTarget = rawPhone || pickedMapsPlace.value?.phone || pickedBbbPlace.value?.phone || '';
      const guessEntries = buildDomainGuessEntries(dirBaseName, resolvedLocation, deepRetry);
      await Promise.all(
        guessEntries.map(async (entry) => {
          try {
            if (entry.requirePhoneMatch && !effectivePhoneTarget) return;
            const gUrl = entry.url;
            const host = extractRootHost(gUrl);
            if (!host || candidates.has(host)) return;
            const pubIp = await resolvePublicTargetIp(host);
            if (!pubIp) return;
            const pr = await fetchTimed(gUrl, { method: 'GET', redirect: 'follow', headers: chromeHeaders }, deepRetry ? 7500 : 5500);
            if (pr.status < 200 || pr.status >= 400) return;
            const pHtml = (await pr.text()).slice(0, 140000);
            const finalGuessUrl = pr.url || gUrl;
            const tMatch = pHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
            const titleText = tMatch ? decodeHtmlText(tMatch[1]).trim() : '';
            let pagePhones = extractPhonesFromHtmlContent(pHtml);
            let phoneFoundOnSite = Boolean(
              effectivePhoneTarget && pagePhones.some((pp) => phonesMatchStrictly(pp, effectivePhoneTarget))
            );

            // Check /contact once (and /about if deepRetry) if homepage didn't expose phone yet
            if (!phoneFoundOnSite && effectivePhoneTarget) {
              const contactMatch = pHtml.match(/href=["']([^"']*(?:contact|about)[^"']*)["']/i);
              const probePaths = contactMatch
                ? [new URL(contactMatch[1], finalGuessUrl).toString()]
                : [`${new URL(finalGuessUrl).origin}/contact`, ...(deepRetry ? [`${new URL(finalGuessUrl).origin}/contact-us`] : [])];
              for (const cUrl of probePaths) {
                if (phoneFoundOnSite) break;
                try {
                  if (isSafePublicUrl(cUrl) && cUrl !== finalGuessUrl) {
                    const cr = await fetchTimed(cUrl, { method: 'GET', redirect: 'follow', headers: chromeHeaders }, deepRetry ? 5500 : 4200);
                    if (cr.status >= 200 && cr.status < 400) {
                      const cHtml = (await cr.text()).slice(0, 120000);
                      const cPhones = extractPhonesFromHtmlContent(cHtml);
                      if (cPhones.some((pp) => phonesMatchStrictly(pp, effectivePhoneTarget))) {
                        phoneFoundOnSite = true;
                      }
                      pagePhones = [...pagePhones, ...cPhones];
                    }
                  }
                } catch {
                  // ignore contact subpage error
                }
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
          } catch {
            // ignore unreachable guess slug
          }
        })
      );
    }

    if (entityOut) {
      const resolvedEntityName = pickedMapsPlace.value?.name || pickedBbbPlace.value?.name || cleanName || '';
      const resolvedEntityAddr = pickedMapsPlace.value?.address || pickedBbbPlace.value?.address || '';
      const resolvedEntityPhone = pickedMapsPlace.value?.phone || pickedBbbPlace.value?.phone || rawPhone || '';
      entityOut.name = resolvedEntityName;
      entityOut.address = resolvedEntityAddr;
      entityOut.phone = resolvedEntityPhone;
      entityOut.mapsUrl = pickedMapsPlace.value?.name
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([pickedMapsPlace.value.name, pickedMapsPlace.value.address].filter(Boolean).join(' '))}`
        : '';
      entityOut.bbbUrl = pickedBbbPlace.value?.bbbUrl || '';
    }

    const sorted = Array.from(candidates.values()).sort((a, b) => b.score - a.score);
    if (!sorted.length) return [];
    const maxScore = sorted[0].score;
    return sorted
      .filter((item) => item.phoneMatched || maxScore < 120 || item.score >= Math.max(85, maxScore - 95))
      .slice(0, 6)
      .map(({ url, entityName, source, score, phoneMatched, mapsVerified, matchedPhone, matchedAddress }) => ({
        url,
        entityName,
        source,
        score,
        phoneMatched,
        mapsVerified,
        matchedPhone,
        matchedAddress,
      }));
  }

  app.post('/api/find-business-websites', async (req, res) => {
    const rawBusinessInput = String(req.body?.businessName || '').trim();
    const rawPhoneInput = String(req.body?.phone || '').trim();
    const deepRetry = Boolean(req.body?.deepRetry);
    const parsedInput = parseWebsiteFinderInputLine(rawBusinessInput, rawPhoneInput);
    const cleanBusinessName = parsedInput.businessName;
    const targetPhone = parsedInput.phone;

    const bodyCandidates: string[] = Array.isArray(req.body?.candidates) ? req.body.candidates : [];
    const mergedRawCandidates = [...parsedInput.inlineCandidates, ...bodyCandidates];
    const customCandidates: string[] = Array.from(
      new Set(
        mergedRawCandidates
          .map((c: unknown) => stripTrackingQueryParams(normalizePublicUrlInput(String(c || ''))))
          .filter((u: string) => isSafePublicUrl(u))
      )
    );

    if (!cleanBusinessName && !targetPhone && customCandidates.length === 0) {
      res.status(400).json({ ok: false, error: 'Enter a business name, phone number, or provide candidate website URLs.' });
      return;
    }

    const discoveredEntity = { name: '', address: '', phone: '', mapsUrl: '', bbbUrl: '' };
    const targets = customCandidates.length
      ? customCandidates.map((url) => ({
          url,
          entityName: cleanBusinessName || extractRootHost(url),
          source: 'Candidate URL',
          score: 150,
          phoneMatched: false,
          mapsVerified: false,
          matchedPhone: '',
          matchedAddress: '',
        }))
      : await discoverRealBusinessCandidates(cleanBusinessName, targetPhone, deepRetry, discoveredEntity);

    const displayInputLabel = [cleanBusinessName, targetPhone].filter(Boolean).join(' · ') || cleanBusinessName || targetPhone;

    if (!targets.length) {
      const foundEntityProfile = Boolean(discoveredEntity.mapsUrl || discoveredEntity.address || discoveredEntity.bbbUrl);
      res.json({
        ok: true,
        results: [
          {
            queryBusinessName: cleanBusinessName,
            queryPhone: targetPhone,
            businessName: discoveredEntity.name || displayInputLabel,
            url: '',
            title: foundEntityProfile
              ? `Verified business profile (${discoveredEntity.mapsUrl ? 'Google Maps' : 'BBB'}) — no standalone website listed`
              : 'No official website found in Google Maps or public search directories',
            status: 0,
            confidence: foundEntityProfile ? 'Profile Found (No Website)' : 'Not Found',
            source: discoveredEntity.mapsUrl && discoveredEntity.bbbUrl
              ? 'Google Maps & BBB Profile'
              : discoveredEntity.mapsUrl
              ? 'Google Maps Profile'
              : discoveredEntity.bbbUrl
              ? 'BBB Profile'
              : 'Google Maps & Directory Search',
            matchedPhone: discoveredEntity.phone || targetPhone || '',
            matchedAddress: discoveredEntity.address || '',
            mapsUrl: discoveredEntity.mapsUrl || '',
            bbbUrl: discoveredEntity.bbbUrl || '',
          },
        ],
      });
      return;
    }

    const browserVerifyHeaders = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
      Referer: 'https://www.google.com/',
    };
    const PROTECTED_WAF_STATUSES = new Set([401, 403, 405, 406, 409, 412, 418, 429, 503, 520, 521, 522, 523, 524, 525, 526]);

    const nameTokens = tokenizeName(cleanBusinessName || discoveredEntity.name);
    const verified = await Promise.all(
      targets.map(async (target) => {
        try {
          const resp = await fetchTimed(
            target.url,
            {
              method: 'GET',
              redirect: 'follow',
              headers: browserVerifyHeaders,
            },
            deepRetry ? 14000 : 11500
          );
          const html = (await resp.text()).slice(0, 180000);
          const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
          const rawTitle = titleMatch ? decodeHtmlText(titleMatch[1]).replace(/\s+/g, ' ').trim() : '';
          const finalUrl = stripTrackingQueryParams(resp.url || target.url);
          const displayBiz = cleanBusinessName || target.entityName || discoveredEntity.name || rawTitle.split(/[|\-–—]/)[0].trim() || extractRootHost(finalUrl);
          const hay = `${rawTitle} ${finalUrl} ${target.entityName}`.toLowerCase();
          const hits = nameTokens.filter((t) => hay.includes(t)).length;
          const reachable = resp.status >= 200 && resp.status < 400;

          let pagePhones = extractPhonesFromHtmlContent(html);
          let phoneVerifiedOnPage = Boolean(
            targetPhone && pagePhones.some((pp) => phonesMatchStrictly(pp, targetPhone))
          );

          // If user supplied a phone and homepage didn't list it yet, probe up to 1 /contact link cleanly
          if (reachable && targetPhone && !phoneVerifiedOnPage && !target.phoneMatched) {
            try {
              const contactHrefMatch = html.match(/href=["']([^"']*(?:contact|about)[^"']*)["']/i);
              const contactUrl = contactHrefMatch
                ? new URL(contactHrefMatch[1], finalUrl).toString()
                : `${new URL(finalUrl).origin}/contact`;
              if (isSafePublicUrl(contactUrl) && contactUrl !== finalUrl) {
                const cr = await fetchTimed(contactUrl, { method: 'GET', redirect: 'follow', headers: browserVerifyHeaders }, deepRetry ? 7000 : 5000);
                if (cr.status >= 200 && cr.status < 400) {
                  const cHtml = (await cr.text()).slice(0, 120000);
                  const cPhones = extractPhonesFromHtmlContent(cHtml);
                  if (cPhones.some((pp) => phonesMatchStrictly(pp, targetPhone))) {
                    phoneVerifiedOnPage = true;
                  }
                  pagePhones = [...pagePhones, ...cPhones];
                }
              }
            } catch {
              // ignore secondary contact probe error
            }
          }

          const finalPhoneMatched = Boolean(target.phoneMatched) || phoneVerifiedOnPage;
          const isProtectedFirewall = PROTECTED_WAF_STATUSES.has(resp.status);
          const isRegistryOfficial = target.source.includes('Wikidata') || target.source.includes('Wikipedia');
          const strongNameHit = nameTokens.length > 0 && hits >= Math.min(2, nameTokens.length);

          const confidence = !reachable
            ? finalPhoneMatched && target.mapsVerified && isProtectedFirewall
              ? 'Verified Phone & Maps (Protected Host)'
              : finalPhoneMatched && isProtectedFirewall
              ? 'Verified Phone Match (Protected Host)'
              : finalPhoneMatched
              ? 'Verified Phone Match (Host Blocked)'
              : target.mapsVerified && (nameTokens.length === 0 || hits > 0)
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
            : target.mapsVerified && (nameTokens.length === 0 || hits > 0)
            ? 'Verified Google Maps Match'
            : nameTokens.length === 0
            ? 'Reachable Candidate'
            : hits === nameTokens.length
            ? 'Strong Name Alignment'
            : hits > 0
            ? 'Partial Alignment'
            : 'Low Alignment';

          return {
            queryBusinessName: cleanBusinessName,
            queryPhone: targetPhone,
            businessName: displayBiz,
            url: finalUrl,
            title: rawTitle || ((isProtectedFirewall || !reachable) && (target.mapsVerified || finalPhoneMatched) ? `${displayBiz} (Protected Website)` : ''),
            status: resp.status,
            confidence,
            source: target.source,
            matchedPhone: target.matchedPhone || pagePhones[0] || discoveredEntity.phone || '',
            matchedAddress: target.matchedAddress || discoveredEntity.address || '',
            mapsUrl: discoveredEntity.mapsUrl || '',
            bbbUrl: discoveredEntity.bbbUrl || '',
            _score:
              (reachable ? 600 : (isProtectedFirewall && (target.mapsVerified || finalPhoneMatched || strongNameHit)) ? 420 : 0) +
              (finalPhoneMatched ? 700 : 0) +
              (target.mapsVerified ? 400 : 0) +
              (nameTokens.length > 0 ? Math.round((hits / nameTokens.length) * 150) : 0) +
              target.score,
          };
        } catch {
          const isTimeoutVerified = Boolean(target.phoneMatched || target.mapsVerified || target.source.includes('Wikidata') || target.source.includes('Wikipedia'));
          return {
            queryBusinessName: cleanBusinessName,
            queryPhone: targetPhone,
            businessName: cleanBusinessName || target.entityName || discoveredEntity.name || extractRootHost(target.url),
            url: stripTrackingQueryParams(target.url),
            title: isTimeoutVerified ? `${target.entityName || cleanBusinessName} (Timed Out Host)` : '',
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
            matchedPhone: target.matchedPhone || discoveredEntity.phone || '',
            matchedAddress: target.matchedAddress || discoveredEntity.address || '',
            mapsUrl: discoveredEntity.mapsUrl || '',
            bbbUrl: discoveredEntity.bbbUrl || '',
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
      return nameTokens.length === 1 && conf.includes('partial');
    });

    if (!cleanedVerified.length) {
      const foundEntityProfile = Boolean(discoveredEntity.mapsUrl || discoveredEntity.address || discoveredEntity.bbbUrl);
      res.json({
        ok: true,
        results: [
          {
            queryBusinessName: cleanBusinessName,
            queryPhone: targetPhone,
            businessName: discoveredEntity.name || displayInputLabel,
            url: '',
            title: foundEntityProfile
              ? `Verified business profile (${discoveredEntity.mapsUrl ? 'Google Maps' : 'BBB'}) — no standalone website listed`
              : 'No official website found in Google Maps or public search directories',
            status: 0,
            confidence: foundEntityProfile ? 'Profile Found (No Website)' : 'Not Found',
            source: discoveredEntity.mapsUrl && discoveredEntity.bbbUrl
              ? 'Google Maps & BBB Profile'
              : discoveredEntity.mapsUrl
              ? 'Google Maps Profile'
              : discoveredEntity.bbbUrl
              ? 'BBB Profile'
              : 'Google Maps & Directory Search',
            matchedPhone: discoveredEntity.phone || targetPhone || '',
            matchedAddress: discoveredEntity.address || '',
            mapsUrl: discoveredEntity.mapsUrl || '',
            bbbUrl: discoveredEntity.bbbUrl || '',
          },
        ],
      });
      return;
    }

    cleanedVerified.sort((a, b) => b._score - a._score);

    res.json({
      ok: true,
      results: cleanedVerified.map(({ _score, ...rest }) => rest),
    });
  });

  function inspectTlsCert(hostname: string): Promise<{
    httpsEnabled: boolean;
    valid: boolean;
    issuer: string;
    subject: string;
    validFrom: string;
    validTo: string;
    daysRemaining: number | null;
    protocol: string;
  }> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        resolve({
          httpsEnabled: true,
          valid: false,
          issuer: 'TLS check timed out',
          subject: hostname,
          validFrom: '',
          validTo: '',
          daysRemaining: null,
          protocol: 'TLS',
        });
      }, 4500);
      try {
        const socket = tls.connect(
          { host: hostname, port: 443, servername: hostname, rejectUnauthorized: false },
          () => {
            clearTimeout(timer);
            const cert = socket.getPeerCertificate();
            const proto = socket.getProtocol() || 'TLS';
            const authorized = socket.authorized;
            const validToStr = cert?.valid_to || '';
            const validFromStr = cert?.valid_from || '';
            let daysRemaining: number | null = null;
            if (validToStr) {
              const exp = new Date(validToStr).getTime();
              if (!Number.isNaN(exp)) {
                daysRemaining = Math.round((exp - Date.now()) / 86400000);
              }
            }
            const issuerOrg = cert?.issuer?.O || cert?.issuer?.CN || 'Certificate Authority';
            const subj = cert?.subject?.CN || hostname;
            socket.end();
            resolve({
              httpsEnabled: true,
              valid: authorized || (daysRemaining !== null && daysRemaining > 0),
              issuer: Array.isArray(issuerOrg) ? issuerOrg.join(', ') : String(issuerOrg),
              subject: Array.isArray(subj) ? subj.join(', ') : String(subj),
              validFrom: validFromStr,
              validTo: validToStr,
              daysRemaining,
              protocol: proto,
            });
          }
        );
        socket.on('error', () => {
          clearTimeout(timer);
          resolve({
            httpsEnabled: false,
            valid: false,
            issuer: 'TLS handshake failed',
            subject: hostname,
            validFrom: '',
            validTo: '',
            daysRemaining: null,
            protocol: 'None',
          });
        });
      } catch {
        clearTimeout(timer);
        resolve({
          httpsEnabled: false,
          valid: false,
          issuer: 'Unavailable',
          subject: hostname,
          validFrom: '',
          validTo: '',
          daysRemaining: null,
          protocol: 'None',
        });
      }
    });
  }

  app.post('/api/website-analyze', async (req, res) => {
    const rawTarget = normalizePublicUrlInput(String(req.body?.url || ''));
    if (!isSafePublicUrl(rawTarget)) {
      res.status(400).json({ ok: false, error: 'Please provide a valid public http:// or https:// URL.' });
      return;
    }
    const competitorUrls: string[] = Array.isArray(req.body?.competitors)
      ? req.body.competitors
          .map((u: unknown) => normalizePublicUrlInput(String(u || '')))
          .filter((u: string) => isSafePublicUrl(u) && u !== rawTarget)
      : [];

    try {
      const started = Date.now();
      const resp = await fetchTimed(
        rawTarget,
        {
          method: 'GET',
          redirect: 'follow',
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          },
        },
        12000
      );
      const html = (await resp.text()).slice(0, 2000000);
      const latencyMs = Date.now() - started;
      const finalUrl = resp.url || rawTarget;
      const headerMap: Record<string, string> = {};
      resp.headers.forEach((v, k) => {
        headerMap[k.toLowerCase()] = v;
      });
      headerMap.poweredBy = headerMap['x-powered-by'] || '';
      headerMap.cfRay = headerMap['cf-ray'] || '';
      headerMap.vercelId = headerMap['x-vercel-id'] || '';

      const domainHost = new URL(finalUrl).hostname.toLowerCase().replace(/^www\./, '');
      const dnsTypes = ['A', 'AAAA', 'MX', 'TXT', 'NS', 'CNAME'];
      const dnsRecords: Record<string, Array<{ name: string; type: number; TTL: number; data: string }>> = {};

      await Promise.all([
        ...dnsTypes.map(async (t) => {
          try {
            const dr = await fetchTimed(`https://dns.google/resolve?name=${encodeURIComponent(domainHost)}&type=${t}`, {}, 4500);
            const dj = (await dr.json()) as { Answer?: Array<{ name: string; type: number; TTL: number; data: string }> };
            dnsRecords[t] = Array.isArray(dj.Answer) ? dj.Answer : [];
          } catch {
            dnsRecords[t] = [];
          }
        }),
      ]);

      const firstIp = dnsRecords.A?.[0]?.data || '';
      const [sslInfo, rdapDomain, ipInfo] = await Promise.all([
        finalUrl.startsWith('https://') ? inspectTlsCert(domainHost) : Promise.resolve(null),
        (async () => {
          try {
            const rr = await fetchTimed(`https://rdap.org/domain/${encodeURIComponent(domainHost)}`, {}, 4500);
            if (!rr.ok) return null;
            const j = (await rr.json()) as {
              events?: Array<{ eventAction: string; eventDate: string }>;
              nameservers?: Array<{ ldhName?: string }>;
              entities?: Array<{ roles?: string[]; vcardArray?: unknown[] }>;
            };
            let registrar = '';
            const regEnt = (j.entities || []).find((e) => e.roles?.includes('registrar'));
            if (regEnt && Array.isArray(regEnt.vcardArray) && Array.isArray(regEnt.vcardArray[1])) {
              const fn = (regEnt.vcardArray[1] as Array<unknown[]>).find((f) => f[0] === 'fn');
              if (fn && typeof fn[3] === 'string') registrar = fn[3];
            }
            const created = (j.events || []).find((e) => e.eventAction === 'registration')?.eventDate || '';
            const expires = (j.events || []).find((e) => e.eventAction === 'expiration')?.eventDate || '';
            return {
              registrar: registrar || undefined,
              createdDate: created ? new Date(created).toLocaleDateString() : '',
              expiresDate: expires ? new Date(expires).toLocaleDateString() : '',
              nameservers: (j.nameservers || []).map((n) => n.ldhName || '').filter(Boolean),
            };
          } catch {
            return null;
          }
        })(),
        (async () => {
          if (!firstIp) return null;
          try {
            const ir = await fetchTimed(`https://rdap.org/ip/${encodeURIComponent(firstIp)}`, {}, 4500);
            if (!ir.ok) return { ipAddress: firstIp, asnOrg: '', networkName: '', country: '' };
            const ij = (await ir.json()) as {
              name?: string;
              country?: string;
              entities?: Array<{ vcardArray?: unknown[] }>;
            };
            let org = '';
            for (const ent of ij.entities || []) {
              if (Array.isArray(ent.vcardArray) && Array.isArray(ent.vcardArray[1])) {
                const fn = (ent.vcardArray[1] as Array<unknown[]>).find((f) => f[0] === 'fn');
                if (fn && typeof fn[3] === 'string') {
                  org = fn[3];
                  break;
                }
              }
            }
            return {
              ipAddress: firstIp,
              asnOrg: org || ij.name || '',
              networkName: ij.name || '',
              country: ij.country || '',
            };
          } catch {
            return { ipAddress: firstIp, asnOrg: '', networkName: '', country: '' };
          }
        })(),
      ]);

      // Probe up to 15 unique links for Broken Link Detection
      const pageUrls = new Set<string>();
      for (const m of html.matchAll(/<a\b[^>]*\bhref=["']([^"'#]+)["']/gi)) {
        try {
          const abs = new URL(m[1].trim(), finalUrl).toString();
          if (isSafePublicUrl(abs) && !/\.(jpg|jpeg|png|gif|svg|webp|pdf|zip)$/i.test(abs)) {
            pageUrls.add(abs);
          }
        } catch {
          // ignore
        }
        if (pageUrls.size >= 15) break;
      }

      const brokenLinkProbes = await Promise.all(
        Array.from(pageUrls).map(async (u) => {
          try {
            let pr = await fetchTimed(u, { method: 'HEAD', redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0' } }, 5000);
            if (pr.status === 405 || pr.status === 403 || pr.status === 400) {
              pr = await fetchTimed(u, { method: 'GET', redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0' } }, 5000);
            }
            const ok = pr.status >= 200 && pr.status < 400;
            return { url: u, status: pr.status, ok, note: ok ? `HTTP ${pr.status}` : `Broken (HTTP ${pr.status})` };
          } catch {
            return { url: u, status: 0, ok: false, note: 'Unreachable / Timeout' };
          }
        })
      );

      // Competitor Comparisons
      const competitors = await Promise.all(
        competitorUrls.map(async (compUrl) => {
          const cStart = Date.now();
          try {
            const cr = await fetchTimed(
              compUrl,
              { method: 'GET', redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0' } },
              8000
            );
            const cHtml = (await cr.text()).slice(0, 600000);
            const cHeaders: Record<string, string> = {};
            cr.headers.forEach((v, k) => {
              cHeaders[k.toLowerCase()] = v;
            });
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
              domain: extractRootHost(compUrl),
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
              error: e instanceof Error ? e.message : 'Timeout',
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
        byteLength: Buffer.byteLength(html, 'utf8'),
        headers: headerMap,
        dnsRecords,
        rdapDomain,
        ipInfo,
        sslInfo,
        brokenLinkProbes,
        competitors,
      });

      res.json({ ok: true, report });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to analyze target website.',
      });
    }
  });

  function deriveBusinessNameSlugFromUrl(rawUrl: string): string {
    try {
      const u = new URL(rawUrl);
      let host = u.hostname.toLowerCase().replace(/^(?:www|web|m|app)\./, '');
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

  async function fetchGoogleMapsPlacesViaTbm(
    query: string,
    headers: Record<string, string>,
    timeoutMs = 9000
  ) {
    const urls = [
      `https://www.google.com/search?tbm=map&hl=en&gl=us&q=${encodeURIComponent(query)}&pb=!4m12!1m3!1d20000000!2d-98.5795!3d39.8283!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!7i20!10b1`,
      `https://www.google.com/search?tbm=map&hl=en&gl=us&q=${encodeURIComponent(query)}`,
    ];
    for (const u of urls) {
      try {
        const res = await fetchTimed(u, { method: 'GET', headers }, timeoutMs);
        if (!res.ok) continue;
        const json = parseGoogleMapsXssiJson(await res.text());
        if (!json) continue;
        const places = extractPlacesFromMapsJson(json);
        if (places.length > 0) return places;
      } catch {
        // try next variant
      }
    }
    return [];
  }

  async function fetchSafePublicHtmlPage(
    startUrl: string,
    headers: Record<string, string>,
    timeoutMs = 30000
  ): Promise<{ ok: true; status: number; finalUrl: string; contentType: string; html: string } | { ok: false; error: string }> {
    let current = startUrl;
    const seen = new Set<string>();
    for (let hop = 0; hop < 6; hop++) {
      if (seen.has(current)) break;
      seen.add(current);
      if (!isSafePublicUrl(current)) {
        return { ok: false, error: 'URL blocked by public network policy.' };
      }
      let parsed: URL;
      try {
        parsed = new URL(current);
      } catch {
        return { ok: false, error: 'Invalid URL format.' };
      }
      const pubIp = await resolvePublicTargetIp(parsed.hostname);
      if (!pubIp) {
        return { ok: false, error: `Host ${parsed.hostname} did not resolve to a reachable public IP address.` };
      }
      const resp = await fetchTimed(current, { method: 'GET', redirect: 'manual', headers }, timeoutMs);
      const loc = resp.headers.get('location');
      if (resp.status >= 300 && resp.status < 400 && loc) {
        try {
          current = new URL(loc, current).toString();
          continue;
        } catch {
          return { ok: false, error: 'Invalid redirect URL received.' };
        }
      }
      const contentType = resp.headers.get('content-type') || '';
      if (resp.status >= 400) {
        return { ok: true, status: resp.status, finalUrl: current, contentType, html: '' };
      }
      if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
        return { ok: true, status: resp.status, finalUrl: current, contentType, html: '' };
      }
      const html = (await resp.text()).slice(0, 6000000);
      return { ok: true, status: resp.status, finalUrl: resp.url || current, contentType, html };
    }
    return { ok: false, error: 'Too many redirects.' };
  }

  async function runBusinessExtractCore(rawUrlInput: string, userMapsKey: string) {
    const cleanedInput = extractUrlFromMessyInput(rawUrlInput) || rawUrlInput.trim();
    const detected = detectBusinessInputType(cleanedInput);
    if (!detected.valid) {
      throw Object.assign(
        new Error('Invalid URL. Please enter a valid public Company Website URL or Google Maps Business URL.'),
        { statusCode: 400 }
      );
    }

    const result = buildEmptyStructuredResult(detected.normalizedUrl, detected.type);
    const setField = (
      key: keyof typeof result.fields,
      value: string,
      sourceLabel: string,
      sourceUrl: string,
      verified = true
    ) => {
      const cleanVal = String(value || '').trim();
      if (!cleanVal) return;
      const prev = result.fields[key];
      if (!prev.found || (!prev.verified && verified)) {
        result.fields[key] = {
          value: cleanVal,
          found: true,
          sourceLabel,
          sourceUrl: sourceUrl || '',
          verified: Boolean(verified),
        };
      }
    };

    const chromeHeaders = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
      'Sec-Fetch-Dest': 'document',
      'Sec-Fetch-Mode': 'navigate',
      'Sec-Fetch-Site': 'none',
      'Upgrade-Insecure-Requests': '1',
    };

    const collectedEmails: typeof result.emailsCollected = [];
    const collectedSocials: typeof result.socialLinksCollected = [];
    const pushEmail = (value: string, kind: 'business' | 'professional', sourceLabel: string, sourceUrl: string, verified = true) => {
      if (!value) return;
      if (!collectedEmails.some((e) => e.value === value)) {
        collectedEmails.push({ value, kind, sourceLabel, sourceUrl, verified });
      }
      setField(kind === 'professional' ? 'professionalEmail' : 'businessEmail', value, sourceLabel, sourceUrl, verified);
    };
    const pushSocial = (
      platform: 'businessLinkedIn' | 'professionalLinkedIn' | 'facebook' | 'instagram' | 'twitterX',
      value: string,
      sourceLabel: string,
      sourceUrl: string,
      verified = true
    ) => {
      if (!value) return;
      if (!collectedSocials.some((s) => s.value === value)) {
        collectedSocials.push({ platform, value, sourceLabel, sourceUrl, verified });
      }
      setField(platform, value, sourceLabel, sourceUrl, verified);
    };

    const applyParsedMapsPlace = (place: NonNullable<ReturnType<typeof pickBestMapsPlaceMatch>>, sourceUrl: string) => {
      if (!place) return;
      if (place.name) {
        setField('companyName', place.name, 'Google Maps Business Listing', sourceUrl, true);
      }
      if (place.address) {
        const cleanAddr = sanitizePureAddress(place.address);
        if (cleanAddr) {
          setField('businessAddress', cleanAddr, 'Google Maps Business Listing', sourceUrl, true);
        }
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

    let websiteToScan = '';
    let resolvedMapsUrl = detected.normalizedUrl;

      if (detected.type === 'google-maps-short' || detected.type === 'google-maps') {
        if (detected.type === 'google-maps-short') {
          let current = detected.normalizedUrl;
          const visitedShort = new Set<string>();
          for (let hop = 0; hop < 8; hop++) {
            if (visitedShort.has(current)) break;
            visitedShort.add(current);
            try {
              const r = await fetchTimed(current, { method: 'GET', redirect: 'manual', headers: chromeHeaders }, 6500);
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
                const body = (await r.text()).slice(0, 60000);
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

        if (userMapsKey && (parsedMaps.query || parsedMaps.placeId)) {
          try {
            const placesBody: Record<string, unknown> = {
              textQuery: parsedMaps.query || parsedMaps.placeId,
              maxResultCount: 1,
            };
            if (parsedMaps.coordinates) {
              placesBody.locationBias = {
                circle: {
                  center: {
                    latitude: parsedMaps.coordinates.lat,
                    longitude: parsedMaps.coordinates.lng,
                  },
                  radius: 1500.0,
                },
              };
            }
            const apiResp = await fetchTimed(
              'https://places.googleapis.com/v1/places:searchText',
              {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'X-Goog-Api-Key': userMapsKey,
                  'X-Goog-FieldMask':
                    'places.id,places.displayName,places.formattedAddress,places.internationalPhoneNumber,places.nationalPhoneNumber,places.websiteUri,places.googleMapsUri',
                },
                body: JSON.stringify(placesBody),
              },
              10000
            );
            if (apiResp.ok) {
              const data = (await apiResp.json()) as {
                places?: Array<{
                  displayName?: { text?: string };
                  formattedAddress?: string;
                  internationalPhoneNumber?: string;
                  nationalPhoneNumber?: string;
                  websiteUri?: string;
                  googleMapsUri?: string;
                }>;
              };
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
                  if (cleanAddr) {
                    setField('businessAddress', cleanAddr, 'Google Maps Business Listing', gUrl, true);
                  }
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
            let mapsResp = await fetchTimed(targetMapsFetch, { method: 'GET', redirect: 'follow', headers: chromeHeaders }, 9500);
            let finalUrl = mapsResp.url || targetMapsFetch;

            if (finalUrl.includes('consent.google.com')) {
              const cont = unwrapGoogleRedirectUrl(finalUrl);
              if (cont && cont !== finalUrl && isPublicHttpUrl(cont)) {
                targetMapsFetch = cont;
                mapsResp = await fetchTimed(targetMapsFetch, { method: 'GET', redirect: 'follow', headers: chromeHeaders }, 9500);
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
              const html = (await mapsResp.text()).slice(0, 600000);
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
                    const pr = await fetchTimed(pUrl, { method: 'GET', headers: chromeHeaders }, 7500);
                    if (pr.ok) {
                      const pt = await pr.text();
                      const json = parseGoogleMapsXssiJson(pt);
                      if (json) {
                        const places = extractPlacesFromMapsJson(json);
                        const best = pickBestMapsPlaceMatch(places, parsedMaps.query, parsedMaps.coordinates, parsedMaps.ftid);
                        if (best) applyParsedMapsPlace(best, finalUrl);
                      }
                    }
                  } catch {
                    // ignore preview fetch error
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
                  if (cleanAddr) {
                    setField('businessAddress', cleanAddr, 'Google Maps Business Listing', finalUrl, true);
                  }
                }

                if (!websiteToScan) {
                  const candidateUrls: string[] = [];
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
              const revRes = await fetchTimed(
                `https://nominatim.openstreetmap.org/reverse?lat=${parsedMaps.coordinates.lat}&lon=${parsedMaps.coordinates.lng}&format=json`,
                { headers: { 'User-Agent': DISCOVERY_UA } },
                3500
              );
              if (revRes.ok) {
                const revJson = (await revRes.json()) as {
                  address?: { road?: string; city?: string; town?: string; village?: string; state?: string; postcode?: string };
                };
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
              const places = await fetchGoogleMapsPlacesViaTbm(tq, chromeHeaders, 7500);
              const best = pickBestMapsPlaceMatch(places, baseLookupName, parsedMaps.coordinates, parsedMaps.ftid);
              if (best) {
                applyParsedMapsPlace(best, resolvedMapsUrl);
                if (websiteToScan && result.fields.businessAddress.found && result.fields.phoneNumber.found) {
                  break;
                }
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
          const nameTokens = tokenizeName(lookupName);

          try {
            const nomUrls: string[] = [];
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
              const nRes = await fetchTimed(nUrl, { headers: { 'User-Agent': DISCOVERY_UA } }, 4500);
              if (!nRes.ok) continue;
              const items = (await nRes.json()) as Array<{
                display_name?: string;
                name?: string;
                extratags?: Record<string, string>;
              }>;
              const matched = items.find((it) => {
                const hay = `${it.name || ''} ${it.display_name || ''}`.toLowerCase();
                return nameTokens.length === 0 || nameTokens.some((t) => hay.includes(t));
              });
              if (matched) {
                if (matched.display_name && !result.fields.businessAddress.found) {
                  const cleanAddr = sanitizePureAddress(matched.display_name);
                  if (cleanAddr) {
                    setField('businessAddress', cleanAddr, 'OpenStreetMap Registry', nUrl, true);
                  }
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
              const discovered = await discoverRealBusinessCandidates(discoveryQuery);
              for (const cand of discovered.slice(0, 3)) {
                if (!isPublicHttpUrl(cand.url)) continue;
                try {
                  const probe = await fetchTimed(
                    cand.url,
                    {
                      method: 'GET',
                      redirect: 'follow',
                      headers: chromeHeaders,
                    },
                    6000
                  );
                  if (probe.status >= 200 && probe.status < 400) {
                    const probeHtml = (await probe.text()).slice(0, 40000);
                    const tMatch = probeHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
                    const hay = `${tMatch ? tMatch[1] : ''} ${probe.url || cand.url} ${cand.entityName}`.toLowerCase();
                    const hitCount = nameTokens.filter((t) => hay.includes(t)).length;
                    if (nameTokens.length === 0 || hitCount > 0) {
                      const finalSite = probe.url || cand.url;
                      websiteToScan = finalSite;
                      setField('officialWebsite', finalSite, cand.source || 'Verified Public Directory', finalSite, true);
                      break;
                    }
                  }
                } catch {
                  // try next candidate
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

      if (websiteToScan && isPublicHttpUrl(websiteToScan)) {
        let disallowed: string[] = [];
        try {
          const origin = new URL(websiteToScan).origin;
          const rTxt = await fetchTimed(`${origin}/robots.txt`, { headers: { 'User-Agent': DISCOVERY_UA } }, 4000);
          if (rTxt.ok) {
            const lines = (await rTxt.text()).split(/\r?\n/);
            let inWildcard = false;
            for (const rawLine of lines) {
              const line = rawLine.split('#')[0].trim();
              if (!line) continue;
              const ua = line.match(/^user-agent:\s*(.+)$/i);
              if (ua) {
                inWildcard = ua[1].trim().toLowerCase() === '*';
                continue;
              }
              if (inWildcard) {
                const dis = line.match(/^disallow:\s*(.*)$/i);
                if (dis && dis[1].trim()) disallowed.push(dis[1].trim());
              }
            }
          }
        } catch {
          disallowed = [];
        }

        const normalizeAltWebsiteUrls = (baseUrl: string): string[] => {
          const alts: string[] = [];
          try {
            const u = new URL(baseUrl);
            const hasWww = u.hostname.toLowerCase().startsWith('www.');
            const altHost = hasWww ? u.hostname.slice(4) : `www.${u.hostname}`;
            if (u.protocol === 'https:') {
              alts.push(`https://${altHost}${u.pathname}${u.search}`);
              alts.push(`http://${u.hostname}${u.pathname}${u.search}`);
              alts.push(`http://${altHost}${u.pathname}${u.search}`);
            } else {
              alts.push(`https://${u.hostname}${u.pathname}${u.search}`);
              alts.push(`https://${altHost}${u.pathname}${u.search}`);
              alts.push(`http://${altHost}${u.pathname}${u.search}`);
            }
          } catch {
            // ignore
          }
          return alts.filter((u) => u !== baseUrl && isPublicHttpUrl(u));
        };

        const isGenuineBotChallengePage = (htmlText: string): boolean => {
          const sample = htmlText.slice(0, 8000);
          const titleText = (sample.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').toLowerCase();
          if (/^(just a moment\.{0,3}|attention required!?|access denied|security check|human verification|ddos-guard|bot protection)\b/.test(titleText.trim())) {
            return true;
          }
          if (htmlText.length < 22000) {
            if (/(__cf_chl_opt|cf-chl-bypass|challenges\.cloudflare\.com\/turnstile|cf-browser-verification|please verify you are a human|complete the security check)/i.test(sample)) {
              return true;
            }
          }
          return false;
        };

        const pagesToScan = [websiteToScan];
        try {
          const uSite = new URL(websiteToScan);
          if (uSite.pathname && uSite.pathname !== '/') {
            pagesToScan.push(`${uSite.origin}/`);
          }
        } catch {
          // ignore
        }

        const visited = new Set<string>();
        const signals: ReturnType<typeof parsePageBusinessSignals>[] = [];
        let primaryOrigin = '';
        let primaryLoaded = false;

        const tryFetchHtmlPage = async (urlToLoad: string, timeoutMs: number) => {
          const resp = await fetchTimed(
            urlToLoad,
            {
              method: 'GET',
              redirect: 'follow',
              headers: chromeHeaders,
            },
            timeoutMs
          );
          const finalUrl = resp.url || urlToLoad;
          if (resp.status === 401 || resp.status === 403 || resp.status === 404 || resp.status === 410 || resp.status === 429 || resp.status >= 500) {
            return { ok: false as const, status: resp.status, finalUrl, html: '' };
          }
          const ct = (resp.headers.get('content-type') || '').toLowerCase();
          const bodyText = (await resp.text()).slice(0, 1500000);
          const looksHtml =
            ct.includes('text/html') ||
            ct.includes('application/xhtml') ||
            (!ct && /<!doctype\s+html|<html\b/i.test(bodyText.slice(0, 2000))) ||
            (ct.includes('octet-stream') && /<!doctype\s+html|<html\b/i.test(bodyText.slice(0, 2000)));
          if (!looksHtml || !bodyText.trim()) {
            return { ok: false as const, status: resp.status, finalUrl, html: '' };
          }
          return { ok: true as const, status: resp.status, finalUrl, html: bodyText };
        };

        for (let idx = 0; idx < pagesToScan.length && visited.size < 8; idx++) {
          const targetUrl = pagesToScan[idx];
          if (visited.has(targetUrl) || !isPublicHttpUrl(targetUrl)) continue;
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

          try {
            let fetched = await tryFetchHtmlPage(targetUrl, idx === 0 ? 10500 : 7500);

            // On primary page failure/403/5xx, try alternate www / http(s) variants automatically
            if (idx === 0 && !fetched.ok) {
              for (const altUrl of normalizeAltWebsiteUrls(targetUrl)) {
                try {
                  const altFetched = await tryFetchHtmlPage(altUrl, 8000);
                  if (altFetched.ok && !isGenuineBotChallengePage(altFetched.html)) {
                    fetched = altFetched;
                    break;
                  }
                } catch {
                  // try next variant
                }
              }
            }

            if (!fetched.ok) {
              if (idx === 0 && (fetched.status === 401 || fetched.status === 403 || fetched.status === 429)) {
                result.warnings.push(`Target website returned HTTP ${fetched.status}; checking public fallback sources.`);
              }
              continue;
            }

            if (idx === 0 && isGenuineBotChallengePage(fetched.html)) {
              result.warnings.push('Target website enforces bot protection; checking public fallback sources.');
              break;
            }

            const finalUrl = fetched.finalUrl;
            const html = fetched.html;

            if (idx === 0) {
              primaryLoaded = true;
              try {
                primaryOrigin = new URL(finalUrl).origin;
              } catch {
                primaryOrigin = '';
              }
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
            const sig = parsePageBusinessSignals(html, finalUrl, classifyPageLabel(finalUrl));
            signals.push(sig);

            if (idx <= 1) {
              const priorityScore = (u: string) => {
                const low = u.toLowerCase();
                if (/contact/.test(low)) return 5;
                if (/about|company/.test(low)) return 4;
                if (/team|people|leadership|staff/.test(low)) return 3;
                if (/support|help|impressum|legal|privacy/.test(low)) return 2;
                return 1;
              };
              const uniqueCandidates = Array.from(new Set(sig.candidateInternalPages))
                .filter((u) => !visited.has(u) && !pagesToScan.includes(u))
                .sort((a, b) => priorityScore(b) - priorityScore(a))
                .slice(0, 5);
              for (const cand of uniqueCandidates) {
                if (!pagesToScan.includes(cand)) pagesToScan.push(cand);
              }
            }
          } catch (err) {
            if (idx === 0) {
              // Retry alternate host/scheme variants on network/TLS error
              for (const altUrl of normalizeAltWebsiteUrls(targetUrl)) {
                try {
                  const altFetched = await tryFetchHtmlPage(altUrl, 8000);
                  if (altFetched.ok && !isGenuineBotChallengePage(altFetched.html)) {
                    primaryLoaded = true;
                    const finalUrl = altFetched.finalUrl;
                    try {
                      primaryOrigin = new URL(finalUrl).origin;
                    } catch {
                      primaryOrigin = '';
                    }
                    result.fields.officialWebsite = {
                      value: finalUrl,
                      found: true,
                      sourceLabel: 'Official Website',
                      sourceUrl: finalUrl,
                      verified: true,
                    };
                    visited.add(finalUrl);
                    result.scannedPages.push(finalUrl);
                    const sig = parsePageBusinessSignals(altFetched.html, finalUrl, classifyPageLabel(finalUrl));
                    signals.push(sig);
                    for (const cand of Array.from(new Set(sig.candidateInternalPages)).slice(0, 4)) {
                      if (!pagesToScan.includes(cand)) pagesToScan.push(cand);
                    }
                    break;
                  }
                } catch {
                  // try next alt
                }
              }
              if (!primaryLoaded) {
                result.warnings.push(`Could not load website directly: ${err instanceof Error ? err.message : 'Network error'}. Checking public fallback sources.`);
              }
            }
          }

          // After primary scan, probe common contact/about/legal paths if core info is still missing
          if (idx === 0 && primaryLoaded && primaryOrigin) {
            const hasEmail = signals.some((s) => s.emails.length > 0);
            const hasPhone = signals.some((s) => s.phones.length > 0);
            const hasAddr = signals.some((s) => s.addresses.length > 0);
            const hasSocial = signals.some((s) =>
              Object.values(s.socials).some((arr) => arr.length > 0)
            );
            if (!hasEmail || !hasPhone || !hasAddr || !hasSocial) {
              const fallbackPaths = [
                '/contact',
                '/contact-us',
                '/about',
                '/about-us',
                '/team',
                '/support',
                '/impressum',
                '/legal',
                '/privacy-policy',
              ];
              for (const fp of fallbackPaths) {
                const candidate = `${primaryOrigin}${fp}`;
                if (!visited.has(candidate) && !pagesToScan.includes(candidate)) {
                  pagesToScan.push(candidate);
                }
              }
            }
          }
        }

        const allCompanyCandidates = signals.flatMap((sig) => sig.companyNames);
        if (allCompanyCandidates.length && (!result.fields.companyName.found || !result.fields.companyName.verified)) {
          const rankName = (c: typeof allCompanyCandidates[number]) => {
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

        for (const sig of signals) {
          for (const addr of sig.addresses) {
            setField('businessAddress', addr.value, addr.sourceLabel, addr.sourceUrl, addr.verified);
          }
          for (const ph of sig.phones) {
            setField('phoneNumber', ph.value, ph.sourceLabel, ph.sourceUrl, ph.verified);
          }
          for (const em of sig.emails) {
            pushEmail(em.value, em.kind, em.sourceLabel, em.sourceUrl, em.verified);
          }
          for (const key of ['businessLinkedIn', 'professionalLinkedIn', 'facebook', 'instagram', 'twitterX'] as const) {
            for (const item of sig.socials[key]) {
              pushSocial(key, item.value, item.sourceLabel, item.sourceUrl, item.verified);
            }
          }
        }
      }

      // Smart Basic-Mode Public Enrichment Fallback: recover missing phone/address/email/socials
      const missingCoreForFallback =
        !result.fields.phoneNumber.found ||
        !result.fields.businessAddress.found ||
        !result.fields.businessEmail.found ||
        !result.fields.companyName.found ||
        !result.fields.businessLinkedIn.found ||
        !result.fields.facebook.found ||
        !result.fields.instagram.found ||
        !result.fields.twitterX.found;

      if (missingCoreForFallback) {
        let hostForSearch = '';
        try {
          if (websiteToScan && isPublicHttpUrl(websiteToScan)) {
            hostForSearch = new URL(websiteToScan).hostname.toLowerCase().replace(/^www\./, '');
          }
        } catch {
          hostForSearch = '';
        }
        const brandSlug =
          (result.fields.companyName.found ? result.fields.companyName.value : '') ||
          (hostForSearch ? deriveBusinessNameSlugFromUrl(websiteToScan) || hostForSearch.split('.')[0] : '');

        // Fallback 1: Google Maps tbm=map match strictly verified by host or exact name
        if (brandSlug && (!result.fields.phoneNumber.found || !result.fields.businessAddress.found || !result.fields.companyName.found)) {
          try {
            const qTerm = hostForSearch ? `${brandSlug} ${hostForSearch}` : brandSlug;
            const places = await fetchGoogleMapsPlacesViaTbm(qTerm, chromeHeaders, 5500);
            const matchedPlace = places.find((p) => {
              if (hostForSearch && p.website) {
                try {
                  const pHost = new URL(p.website).hostname.toLowerCase().replace(/^www\./, '');
                  if (pHost === hostForSearch || pHost.endsWith(`.${hostForSearch}`)) return true;
                } catch {
                  // ignore
                }
              }
              return false;
            });
            if (matchedPlace) {
              applyParsedMapsPlace(matchedPlace, resolvedMapsUrl || websiteToScan);
            }
          } catch {
            // ignore fallback error
          }
        }

        // Fallback 2: Live web search snippets strictly matched to the exact website host/brand
        if (
          hostForSearch &&
          (!result.fields.businessEmail.found ||
            !result.fields.phoneNumber.found ||
            !result.fields.businessLinkedIn.found ||
            !result.fields.facebook.found ||
            !result.fields.instagram.found ||
            !result.fields.twitterX.found)
        ) {
          try {
            const searchQuery = `"${hostForSearch}" contact email phone linkedin`;
            const hits = await fetchLiveWebSearchSnippets(searchQuery, 8);
            const hostEsc = hostForSearch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const domainEmailRx = new RegExp(`\\b[A-Za-z0-9._%+-]+@${hostEsc}\\b`, 'gi');
            for (const h of hits) {
              const combined = `${h.title || ''} ${h.snippet || ''}`;
              const hitUrl = String(h.url || '');
              // Match social links directly returned in search results
              const socialHit = normalizeAndClassifySocialLink(hitUrl, 'https://www.google.com');
              if (socialHit) {
                const hayLow = `${hitUrl} ${combined}`.toLowerCase();
                const brandToken = brandSlug.toLowerCase().split(/\s+/)[0] || '';
                if (hostForSearch.split('.')[0].length >= 3 && (hayLow.includes(hostForSearch.split('.')[0]) || (brandToken.length >= 3 && hayLow.includes(brandToken)))) {
                  pushSocial(socialHit.platform, socialHit.url, 'Public Search Match', hitUrl, false);
                }
              }
              // Match emails strictly on this exact domain
              if (!result.fields.businessEmail.found) {
                const emMatches = combined.match(domainEmailRx) || [];
                for (const em of emMatches) {
                  const clean = em.toLowerCase();
                  if (isValidBusinessEmail(clean)) {
                    pushEmail(clean, classifyEmailAddress(clean, hitUrl), 'Public Search Match', hitUrl, false);
                  }
                }
              }
              // Match labeled phones only on pages from the exact same domain
              if (!result.fields.phoneNumber.found && hitUrl.toLowerCase().includes(hostForSearch)) {
                const phMatch = combined.match(/(?:phone|tel\.?|call|hotline|mobile)\s*[:\-]?\s*(\+?\d[\d\s().\-]{6,18}\d)/i);
                if (phMatch && phMatch[1]) {
                  const norm = normalizePhoneDisplay(phMatch[1]);
                  if (norm) setField('phoneNumber', norm, 'Public Search Match', hitUrl, false);
                }
              }
            }
          } catch {
            // ignore search fallback error
          }
        }

        // Last-resort readable company name inferred from domain host (marked unverified)
        if (!result.fields.companyName.found && hostForSearch) {
          const basePart = hostForSearch.split('.')[0] || '';
          const prettyName = basePart
            .replace(/[-_]+/g, ' ')
            .replace(/\b\w/g, (ch) => ch.toUpperCase())
            .trim();
          if (prettyName.length >= 2) {
            setField('companyName', prettyName, 'Inferred from Domain', websiteToScan, false);
          }
        }
      }

      result.emailsCollected = collectedEmails;
      result.socialLinksCollected = collectedSocials;

      return { result, resolvedMapsUrl, websiteToScan };
  }

  app.post('/api/business-extract', async (req, res) => {
    const rawUrl = String(req.body?.url || '').trim();
    const userMapsKey = String(req.body?.googleMapsApiKey || process.env.GOOGLE_MAPS_API_KEY || '').trim();
    try {
      const { result } = await runBusinessExtractCore(rawUrl, userMapsKey);
      res.json({ ok: true, result, data: result });
    } catch (err) {
      const status = (err as { statusCode?: number })?.statusCode || 500;
      res.status(status).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Business extraction failed.',
      });
    }
  });

  app.post('/api/crawl-business-profile', async (req, res) => {
    const rawInputStr = String(req.body?.url || '');
    const extracted = extractUrlFromMessyInput(rawInputStr);
    const rawUrl = extracted || normalizePublicUrlInput(rawInputStr);
    const mode = req.body?.mode === 'contacts' ? 'contacts' : 'collector';

    if (!rawUrl || !isSafePublicUrl(rawUrl)) {
      res.status(400).json({
        ok: false,
        error: 'Please provide a valid public http:// or https:// website URL or Google Maps Business URL.',
      });
      return;
    }

    const initialHost = new URL(rawUrl).hostname;
    const initialIp = await resolvePublicTargetIp(initialHost);
    if (!initialIp) {
      res.status(403).json({
        ok: false,
        error: `Target host ${initialHost} did not resolve to a reachable public IP address.`,
      });
      return;
    }

    const warnings: string[] = [];
    const crawlHeaders = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    };

    try {
      const detected = detectBusinessInputType(rawUrl);
      const isGoogleMaps = detected.type === 'google-maps' || detected.type === 'google-maps-short';
      let websiteToCrawl = isGoogleMaps ? '' : rawUrl;
      let resolvedMapsUrl = isGoogleMaps ? detected.normalizedUrl : '';
      let mapsData: Awaited<ReturnType<typeof runBusinessExtractCore>> | null = null;

      if (isGoogleMaps) {
        try {
          const userMapsKey = String(req.body?.googleMapsApiKey || process.env.GOOGLE_MAPS_API_KEY || '').trim();
          mapsData = await runBusinessExtractCore(rawUrl, userMapsKey);
          resolvedMapsUrl = mapsData.resolvedMapsUrl || detected.normalizedUrl;
          const candidateSite = mapsData.websiteToScan || (mapsData.result.fields.officialWebsite.found ? mapsData.result.fields.officialWebsite.value : '');
          if (candidateSite && isSafePublicUrl(candidateSite)) {
            const cHost = new URL(candidateSite).hostname;
            if (await resolvePublicTargetIp(cHost)) {
              websiteToCrawl = candidateSite;
            }
          }
          if (Array.isArray(mapsData.result.warnings)) {
            warnings.push(...mapsData.result.warnings);
          }
        } catch (mErr) {
          warnings.push(`Google Maps lookup note: ${mErr instanceof Error ? mErr.message : 'partial data'}`);
        }
      }

      const pages: Array<{ url: string; html: string }> = [];
      let primaryFinalUrl = websiteToCrawl;
      let originBlockedOrEmpty = false;

      const crawlAccessibleSite = async (startUrl: string) => {
        let disallowed: string[] = [];
        let origin = '';
        try {
          const parsedSite = new URL(startUrl);
          origin = parsedSite.origin;
          const rr = await fetchTimed(`${origin}/robots.txt`, { headers: { 'User-Agent': DISCOVERY_UA } }, 3500);
          if (rr.ok) {
            const lines = (await rr.text()).split(/\r?\n/);
            let inWild = false;
            for (const rawLine of lines) {
              const line = rawLine.split('#')[0].trim();
              if (!line) continue;
              const ua = line.match(/^user-agent:\s*(.+)$/i);
              if (ua) {
                inWild = ua[1].trim().toLowerCase() === '*';
                continue;
              }
              if (inWild) {
                const dis = line.match(/^disallow:\s*(.*)$/i);
                if (dis && dis[1].trim()) disallowed.push(dis[1].trim());
              }
            }
          }
        } catch {
          disallowed = [];
        }

        const queue: string[] = [startUrl];
        try {
          const parsedSite = new URL(startUrl);
          if (parsedSite.pathname && parsedSite.pathname !== '/') {
            queue.push(`${parsedSite.origin}/`);
          }
        } catch {
          // ignore
        }
        const visited = new Set<string>();

        for (let i = 0; i < queue.length && pages.length < 7; i++) {
          const target = queue[i];
          if (visited.has(target) || !isSafePublicUrl(target)) continue;
          visited.add(target);
          try {
            const p = new URL(target).pathname;
            if (isDisallowedByRobots(p, disallowed)) {
              warnings.push(`Skipped ${target} (robots.txt disallow)`);
              continue;
            }
          } catch {
            // ignore
          }

          try {
            const pageRes = await fetchSafePublicHtmlPage(target, crawlHeaders, i === 0 ? 30000 : 15000);
            if (!pageRes.ok) {
              if (i === 0) {
                originBlockedOrEmpty = true;
                warnings.push(`Could not reach ${target}: ${pageRes.error}`);
              }
              continue;
            }
            if (pageRes.status >= 400) {
              if (i === 0) {
                originBlockedOrEmpty = true;
                warnings.push(`Target URL returned HTTP ${pageRes.status} (site firewall or restriction).`);
              }
              continue;
            }
            if (!pageRes.html) continue;
            if (
              /(?:<title>\s*Just a moment\.\.\.\s*<\/title>|cf-browser-verification|challenges\.cloudflare\.com|captcha-delivery)/i.test(
                pageRes.html
              ) &&
              pageRes.html.length < 45000
            ) {
              if (i === 0) {
                originBlockedOrEmpty = true;
                warnings.push('Target website returned a Cloudflare/anti-bot challenge; checking public business registries & linked official domain.');
              }
              continue;
            }

            const fUrl = pageRes.finalUrl || target;
            if (pages.length === 0) primaryFinalUrl = fUrl;
            pages.push({ url: fUrl, html: pageRes.html });

            if (pages.length <= 2) {
              const cands = extractCrawlerCandidateLinks(pageRes.html, fUrl);
              for (const c of cands) {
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
              warnings.push(`Could not reach ${target}: ${err instanceof Error ? err.message : 'Timeout'}`);
            }
          }
        }
      };

      if (websiteToCrawl && isSafePublicUrl(websiteToCrawl)) {
        await crawlAccessibleSite(websiteToCrawl);
      }

      // Public Google Maps / OSM Registry fallback if origin was Cloudflare/403 blocked OR core fields missing
      let fallbackMapsMatch: ReturnType<typeof pickBestMapsPlaceMatch> | null = null;
      let fallbackMapsUrl = '';
      let fallbackOsmAddress = '';
      let fallbackOsmPhone = '';

      if (!isGoogleMaps && (pages.length === 0 || originBlockedOrEmpty)) {
        const slugQuery = deriveBusinessNameSlugFromUrl(rawUrl);
        if (slugQuery) {
          const [mapsRes, osmRes] = await Promise.all([
            (async (): Promise<{ match: ReturnType<typeof pickBestMapsPlaceMatch> | null; mapsUrl: string }> => {
              try {
                const places = await fetchGoogleMapsPlacesViaTbm(slugQuery, crawlHeaders, 9000);
                const best = pickBestMapsPlaceMatch(places, slugQuery, undefined, undefined);
                if (best) {
                  return {
                    match: best,
                    mapsUrl: best.placeId
                      ? `https://www.google.com/maps/place/?q=place_id:${encodeURIComponent(best.placeId)}`
                      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(best.name || slugQuery)}`,
                  };
                }
              } catch {
                // ignore tbm=map error
              }
              return { match: null, mapsUrl: '' };
            })(),
            (async (): Promise<{ address: string; phone: string; site: string }> => {
              try {
                const nUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(slugQuery)}&format=json&addressdetails=1&extratags=1&limit=3`;
                const nRes = await fetchTimed(nUrl, { headers: { 'User-Agent': DISCOVERY_UA } }, 5000);
                if (nRes.ok) {
                  const items = (await nRes.json()) as Array<{ display_name?: string; name?: string; extratags?: Record<string, string> }>;
                  const toks = tokenizeName(slugQuery);
                  const matched = items.find((it) => {
                    const hay = `${it.name || ''} ${it.display_name || ''}`.toLowerCase();
                    return toks.length === 0 || toks.some((t) => hay.includes(t));
                  });
                  if (matched) {
                    const web = matched.extratags?.website || matched.extratags?.['contact:website'] || '';
                    return {
                      address: sanitizePureAddress(matched.display_name || ''),
                      phone: matched.extratags?.phone || matched.extratags?.['contact:phone'] || '',
                      site: web && isSafePublicUrl(web) ? web : '',
                    };
                  }
                }
              } catch {
                // ignore OSM error
              }
              return { address: '', phone: '', site: '' };
            })(),
          ]);

          fallbackMapsMatch = mapsRes.match;
          fallbackMapsUrl = mapsRes.mapsUrl;
          fallbackOsmAddress = osmRes.address;
          fallbackOsmPhone = osmRes.phone;

          const recoveredWebsite =
            (fallbackMapsMatch?.website && isSafePublicUrl(fallbackMapsMatch.website) ? fallbackMapsMatch.website : '') ||
            osmRes.site;

          if (recoveredWebsite && isSafePublicUrl(recoveredWebsite)) {
            try {
              const recHost = new URL(recoveredWebsite).hostname.toLowerCase();
              if (recHost !== initialHost.toLowerCase() && (await resolvePublicTargetIp(recHost))) {
                websiteToCrawl = recoveredWebsite;
                await crawlAccessibleSite(recoveredWebsite);
                if (pages.length > 0) {
                  warnings.push(`Resolved verified official domain (${recoveredWebsite}) via public business registry after origin firewall restriction.`);
                }
              }
            } catch {
              // ignore recovered site error
            }
          }
        }
      }

      if (mode === 'contacts') {
        const report = parseBusinessContactResearchFromPages(pages, primaryFinalUrl || rawUrl, warnings);
        if (report.fields.fullAddress) {
          report.fields.fullAddress = sanitizePureAddress(report.fields.fullAddress) || 'Not Found';
        }
        if (fallbackMapsMatch) {
          if (report.fields.phoneNumber === 'Not Found' && fallbackMapsMatch.phone) {
            report.fields.phoneNumber = fallbackMapsMatch.phone;
          }
          if (report.fields.fullAddress === 'Not Found' && fallbackMapsMatch.address) {
            report.fields.fullAddress = sanitizePureAddress(fallbackMapsMatch.address) || 'Not Found';
          }
          if (report.fields.officialWebsite === 'Not Found' && fallbackMapsMatch.website) {
            report.fields.officialWebsite = fallbackMapsMatch.website;
          }
        }
        res.json({ ok: true, report });
        return;
      }

      const report = parseBusinessCollectorFromPages(pages, primaryFinalUrl || '', warnings);
      report.inputUrl = rawUrl;

      if (isGoogleMaps) {
        if (resolvedMapsUrl) {
          report.fields.googleMapsLocation = resolvedMapsUrl;
        }
        if (mapsData?.result?.fields) {
          const mf = mapsData.result.fields;
          const pick = (cur: string, nextField?: { found: boolean; value: string; verified?: boolean }, preferVerified = false) => {
            if (!nextField?.found || !nextField.value) return cur;
            if (!cur || cur === 'Not Found') return nextField.value;
            if (preferVerified && nextField.verified && cur.length > 55) return nextField.value;
            return cur;
          };
          report.fields.companyName = pick(report.fields.companyName, mf.companyName, true);
          const cleanMapAddr = mf.businessAddress?.found ? sanitizePureAddress(mf.businessAddress.value) : '';
          if (cleanMapAddr) {
            report.fields.fullAddress = pick(
              report.fields.fullAddress,
              { ...mf.businessAddress, value: cleanMapAddr },
              true
            );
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
          if (report.fields.companyName === 'Not Found' && fallbackMapsMatch.name) {
            report.fields.companyName = fallbackMapsMatch.name;
          }
          const cleanAddr = sanitizePureAddress(fallbackMapsMatch.address || '');
          if (cleanAddr && (report.fields.fullAddress === 'Not Found' || report.fields.fullAddress.length > 65)) {
            report.fields.fullAddress = cleanAddr;
          }
          if (fallbackMapsMatch.phone && report.fields.phoneNumber === 'Not Found') {
            report.fields.phoneNumber = fallbackMapsMatch.phone;
          }
          if (fallbackMapsMatch.website && (report.fields.officialWebsite === 'Not Found' || originBlockedOrEmpty)) {
            report.fields.officialWebsite = fallbackMapsMatch.website;
          }
          if (fallbackMapsUrl && report.fields.googleMapsLocation === 'Not Found') {
            report.fields.googleMapsLocation = fallbackMapsUrl;
          }
        }
        if (report.fields.fullAddress === 'Not Found' && fallbackOsmAddress) {
          report.fields.fullAddress = fallbackOsmAddress;
        }
        if (report.fields.phoneNumber === 'Not Found' && fallbackOsmPhone) {
          report.fields.phoneNumber = fallbackOsmPhone;
        }
      }

      if (report.fields.fullAddress && report.fields.fullAddress !== 'Not Found') {
        report.fields.fullAddress = sanitizePureAddress(report.fields.fullAddress) || 'Not Found';
      }

      if (/google\.[^/]+\/maps|maps\.app\.goo\.gl|g\.page/i.test(report.fields.officialWebsite)) {
        report.fields.officialWebsite = 'Not Found';
      }

      res.json({ ok: true, report });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Website crawl failed.' });
    }
  });

  app.post('/api/linkedin-mail-hunter', async (req, res) => {
    const rawList: string[] = Array.isArray(req.body?.urls)
      ? req.body.urls.map((u: unknown) => String(u || '').trim()).filter(Boolean)
      : req.body?.url
      ? [String(req.body.url || '').trim()].filter(Boolean)
      : [];

    if (!rawList.length) {
      res.status(400).json({ ok: false, error: 'Provide at least one LinkedIn or Facebook URL.' });
      return;
    }

    const targets = rawList;
    const chromeHeaders = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
    };

    const huntSingleSocialUrl = async (rawInput: string): Promise<LinkedInHunterProfileResult> => {
      const parsed = normalizeSocialHunterUrl(rawInput);
      const out: LinkedInHunterProfileResult = {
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

      if (!parsed.valid || !isSafePublicUrl(parsed.url)) {
        return { ...out, error: 'Invalid or non-public URL.' };
      }

      const emailPool = new Set<string>();
      const addEmailCandidate = (email: string, preferredPersonal = false) => {
        const clean = email.trim().toLowerCase();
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
        const fetchTargets = parsed.platform === 'facebook-page'
          ? [parsed.url, parsed.url.replace('://www.facebook.com/', '://mbasic.facebook.com/')]
          : [parsed.url];

        for (const fUrl of fetchTargets) {
          if (!isSafePublicUrl(fUrl)) continue;
          try {
            const resp = await fetchTimed(fUrl, { method: 'GET', redirect: 'follow', headers: chromeHeaders }, 8000);
            if (!resp.ok) continue;
            const html = (await resp.text()).slice(0, 700000);
            const sig = parsePageBusinessSignals(html, fUrl, 'Social Page');

            const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
            const rawTitle = titleMatch ? decodeHtmlText(titleMatch[1]) : '';
            const cleanTitle = rawTitle
              .replace(/\s*[|\-–—]\s*(LinkedIn|Facebook).*$/i, '')
              .replace(/\s*\(\d+\)\s*$/, '')
              .trim();
            if (cleanTitle && !/^(linkedin|facebook|log in|sign up|security check)/i.test(cleanTitle)) {
              out.entityName = cleanTitle;
              if (parsed.platform === 'linkedin-profile' && !out.contactPerson) {
                out.contactPerson = cleanTitle.split(/[|\-–,]/)[0].trim();
              }
            }

            const ogDesc = html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i)?.[1] || '';
            if (parsed.platform === 'linkedin-profile' && ogDesc && !out.jobTitle) {
              const titleChunk = decodeHtmlText(ogDesc).split(/[·|]/)[0]?.trim() || '';
              if (titleChunk && titleChunk.length < 100 && !/view .* profile on linkedin/i.test(titleChunk)) {
                out.jobTitle = titleChunk;
              }
            }

            if (parsed.platform === 'linkedin-company') {
              const extractTestIdVal = (id: string): string => {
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
                if (isSafePublicUrl(cand) && !/linkedin\.com/i.test(cand) && !out.website) {
                  out.website = cand;
                }
              }
            }

            // Pick external official website from social HTML anchors
            if (!out.website) {
              const extAnchors = [...html.matchAll(/<a[^>]+href=["'](https?:\/\/[^"']+)["']/gi)].map((m) => decodeHtmlText(m[1]));
              for (const rawA of extAnchors) {
                let candidateA = rawA;
                if (/l\.facebook\.com\/l\.php\?u=/i.test(candidateA) || /linkedin\.com\/redir\/redirect\?url=/i.test(candidateA)) {
                  try {
                    const uu = new URL(candidateA);
                    candidateA = uu.searchParams.get('u') || uu.searchParams.get('url') || candidateA;
                  } catch {
                    // ignore
                  }
                }
                if (!isSafePublicUrl(candidateA)) continue;
                try {
                  const host = new URL(candidateA).hostname.toLowerCase();
                  if (/linkedin\.com|licdn\.com|facebook\.com|fb\.com|fbcdn\.net|instagram\.com|twitter\.com|x\.com|youtube\.com|apple\.com|google\.com|w3\.org/i.test(host)) {
                    continue;
                  }
                  out.website = candidateA;
                  break;
                } catch {
                  // ignore
                }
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
          } catch {
            // continue to fallback enrichment
          }
        }
      } catch {
        // ignore direct fetch failure
      }

      // 2. Public OSINT Enrichment (Bing + DDG + Wikidata + Clearbit + OSM Nominatim)
      const lookupQuery = out.entityName || parsed.derivedName || parsed.slug;
      if (lookupQuery) {
        const searchQueries = [
          parsed.platform === 'facebook-page'
            ? `"${lookupQuery}" site:facebook.com email OR "@gmail.com" OR contact`
            : `"${lookupQuery}" site:linkedin.com email OR CEO OR website`,
          `"${lookupQuery}" official website email contact`,
        ];

        await Promise.all([
          // Bing & DuckDuckGo public web hits
          ...searchQueries.map(async (q) => {
            try {
              const br = await fetchTimed(
                `https://www.bing.com/search?q=${encodeURIComponent(q)}&mkt=en-US&setlang=en`,
                { headers: chromeHeaders },
                5500
              );
              if (br.ok) {
                const bh = await br.text();
                const hits = parseBingSerpHits(bh);
                for (const h of hits.slice(0, 6)) {
                  const hay = `${h.title} ${h.snippet}`.toLowerCase();
                  const nameToks = tokenizeStrictTerms(lookupQuery);
                  if (nameToks.length && !nameToks.some((t) => hay.includes(t))) continue;
                  for (const em of h.emails) addEmailCandidate(em);
                  if (!out.website && isSafePublicUrl(h.url) && !/linkedin\.com|facebook\.com|instagram\.com|twitter\.com|x\.com|youtube\.com|wikipedia\.org/i.test(h.url)) {
                    out.website = h.url;
                  }
                  if (!out.linkedInUrl && /linkedin\.com\/(?:company|in)\//i.test(h.url)) {
                    out.linkedInUrl = h.url;
                  }
                  if (!out.facebookUrl && /facebook\.com\//i.test(h.url)) {
                    out.facebookUrl = h.url;
                  }
                }
              }
            } catch {
              // ignore
            }
          }),
          // Clearbit official website discovery
          (async () => {
            if (out.website) return;
            try {
              const cands = await discoverRealBusinessCandidates(lookupQuery);
              if (cands[0]?.url && isSafePublicUrl(cands[0].url)) {
                out.website = cands[0].url;
              }
            } catch {
              // ignore
            }
          })(),
          // Wikidata company/person metadata (Website P856, Employees P1128, Phone P1329)
          (async () => {
            try {
              const wr = await fetchTimed(
                `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(lookupQuery)}&language=en&format=json&limit=3`,
                { headers: { 'User-Agent': DISCOVERY_UA } },
                4500
              );
              if (!wr.ok) return;
              const wj = (await wr.json()) as { search?: Array<{ id?: string; description?: string }> };
              const first = wj.search?.[0];
              if (!first?.id) return;
              if (!out.industry && first.description && /company|business|platform|software|agency|retail|service/i.test(first.description)) {
                out.industry = first.description;
              }
              const er = await fetchTimed(
                `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${first.id}&props=claims|labels&languages=en&format=json`,
                { headers: { 'User-Agent': DISCOVERY_UA } },
                4500
              );
              if (!er.ok) return;
              const ej = (await er.json()) as { entities?: Record<string, { claims?: Record<string, Array<{ mainsnak?: { datavalue?: { value?: unknown } } }>> }> };
              const ent = ej.entities?.[first.id];
              const p856 = ent?.claims?.P856?.[0]?.mainsnak?.datavalue?.value;
              if (!out.website && typeof p856 === 'string' && isSafePublicUrl(p856)) {
                out.website = p856;
              }
              const p1329 = ent?.claims?.P1329?.[0]?.mainsnak?.datavalue?.value;
              if (!out.phoneNumber && typeof p1329 === 'string') {
                out.phoneNumber = p1329;
              }
              const p1128 = ent?.claims?.P1128?.[0]?.mainsnak?.datavalue?.value as { amount?: string } | undefined;
              if (!out.companySize && p1128?.amount) {
                const empNum = Number(String(p1128.amount).replace(/^\+/, ''));
                if (Number.isFinite(empNum) && empNum > 0) {
                  out.companySize = `${empNum.toLocaleString()} employees`;
                }
              }
            } catch {
              // ignore
            }
          })(),
          // OpenStreetMap Nominatim location & address fallback
          (async () => {
            try {
              const nr = await fetchTimed(
                `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(lookupQuery)}&format=json&addressdetails=1&extratags=1&limit=3`,
                { headers: { 'User-Agent': DISCOVERY_UA } },
                4500
              );
              if (!nr.ok) return;
              const items = (await nr.json()) as Array<{
                display_name?: string;
                name?: string;
                address?: { city?: string; town?: string; state?: string; country?: string };
                extratags?: Record<string, string>;
              }>;
              const toks = tokenizeStrictTerms(lookupQuery);
              const match = items.find((it) => {
                const hay = `${it.name || ''} ${it.display_name || ''}`.toLowerCase();
                return toks.length === 0 || toks.some((t) => hay.includes(t));
              });
              if (match) {
                if (!out.address && match.display_name) out.address = match.display_name;
                if (!out.cityStateCountry && match.address) {
                  const csc = [match.address.city || match.address.town, match.address.state, match.address.country]
                    .filter(Boolean)
                    .join(', ');
                  if (csc) out.cityStateCountry = csc;
                }
                const ph = match.extratags?.phone || match.extratags?.['contact:phone'];
                if (!out.phoneNumber && ph) out.phoneNumber = ph;
                const web = match.extratags?.website || match.extratags?.['contact:website'];
                if (!out.website && web && isSafePublicUrl(web)) out.website = web;
                const em = match.extratags?.email || match.extratags?.['contact:email'];
                if (em) addEmailCandidate(em);
              }
            } catch {
              // ignore
            }
          })(),
        ]);
      }

      // 3. Crawl the discovered official website (homepage + /contact, /about, /team) to populate full verified details
      if (out.website && isSafePublicUrl(out.website)) {
        try {
          const pages: Array<{ url: string; html: string }> = [];
          const queue: string[] = [out.website];
          const visited = new Set<string>();
          let primaryUrl = out.website;

          for (let i = 0; i < queue.length && pages.length < 5; i++) {
            const target = queue[i];
            if (visited.has(target) || !isSafePublicUrl(target)) continue;
            visited.add(target);
            try {
              const r = await fetchTimed(target, { method: 'GET', redirect: 'follow', headers: chromeHeaders }, 7500);
              if (!r.ok) continue;
              const ct = r.headers.get('content-type') || '';
              if (!ct.includes('text/html') && !ct.includes('application/xhtml')) continue;
              const html = (await r.text()).slice(0, 1200000);
              const fUrl = r.url || target;
              if (i === 0) primaryUrl = fUrl;
              pages.push({ url: fUrl, html });
              if (i === 0) {
                for (const cand of extractCrawlerCandidateLinks(html, fUrl).slice(0, 4)) {
                  if (!visited.has(cand) && !queue.includes(cand)) queue.push(cand);
                }
              }
            } catch {
              // ignore failed internal page
            }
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
            for (const de of contactRep.discoveredEmails) {
              addEmailCandidate(de.email, de.department === 'Leadership / Team');
            }
            if (!out.phoneNumber && cf.phoneNumber !== 'Not Found') out.phoneNumber = cf.phoneNumber;
            if (!out.address && cf.fullAddress !== 'Not Found') out.address = cf.fullAddress;

            const cscParts = [
              cf.city !== 'Not Found' ? cf.city : '',
              cf.state !== 'Not Found' ? cf.state : '',
              cf.country !== 'Not Found' ? cf.country : '',
            ].filter(Boolean);
            if (!out.cityStateCountry && cscParts.length) {
              out.cityStateCountry = cscParts.join(', ');
            }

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
      if (!out.businessEmail && out.allEmails[0]) {
        out.businessEmail = out.allEmails[0];
      }
      if (!out.personalBusinessEmail && out.allEmails.length > 0) {
        const personal = out.allEmails.find((e) => e !== out.businessEmail) || out.allEmails[0];
        out.personalBusinessEmail = personal;
      }

      if (!out.allEmails.length && !out.website) {
        out.notes.push('Public profile/page restricts anonymous scraping; try entering the company domain or using inside the downloaded Chrome Extension.');
      }

      return out;
    };

    try {
      const results: LinkedInHunterProfileResult[] = [];
      for (let i = 0; i < targets.length; i += 6) {
        const batch = targets.slice(i, i + 6);
        const batchRes = await Promise.all(batch.map((u) => huntSingleSocialUrl(u)));
        results.push(...batchRes);
      }
      res.json({ ok: true, results });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'LinkedIn Mail Hunter failed.',
      });
    }
  });

  const isAllowedAvatarHost = (hostname: string): boolean => {
    const h = String(hostname || '').trim().toLowerCase().replace(/\.$/, '');
    return (
      h === 'licdn.com' ||
      h.endsWith('.licdn.com') ||
      h === 'bing.net' ||
      h.endsWith('.bing.net') ||
      h === 'bing.com' ||
      h.endsWith('.bing.com')
    );
  };

  app.get('/api/linkedin-avatar-proxy', async (req, res) => {
    const rawImgUrl = String(req.query?.url || '').trim();
    if (!rawImgUrl) {
      res.status(400).send('Missing avatar url');
      return;
    }
    let parsed: URL;
    try {
      parsed = new URL(rawImgUrl);
    } catch {
      res.status(400).send('Invalid avatar url');
      return;
    }
    if (parsed.protocol !== 'https:' || !isAllowedAvatarHost(parsed.hostname) || !isSafePublicUrl(parsed.toString())) {
      res.status(403).send('Disallowed avatar host');
      return;
    }
    try {
      const upstream = await fetchTimed(
        parsed.toString(),
        {
          method: 'GET',
          redirect: 'follow',
          headers: {
            Accept: 'image/avif,image/webp,image/png,image/jpeg,*/*;q=0.8',
            'User-Agent': 'Mozilla/5.0 (compatible; LinkPreviewBot/1.0)',
          },
        },
        6500
      );
      if (!upstream.ok) {
        res.status(404).send('Avatar unavailable');
        return;
      }
      const ctype = (upstream.headers.get('content-type') || 'image/jpeg').split(';')[0].trim().toLowerCase();
      if (!ctype.startsWith('image/')) {
        res.status(415).send('Not an image');
        return;
      }
      const ab = await upstream.arrayBuffer();
      if (!ab || ab.byteLength === 0 || ab.byteLength > 3 * 1024 * 1024) {
        res.status(413).send('Invalid image payload');
        return;
      }
      res.setHeader('Content-Type', ctype);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      res.send(Buffer.from(ab));
    } catch {
      res.status(502).send('Avatar fetch error');
    }
  });

  app.post('/api/linkedin-profile-preview', async (req, res) => {
    const rawList: string[] = Array.isArray(req.body?.urls)
      ? req.body.urls.map((u: unknown) => String(u || '').trim()).filter(Boolean)
      : req.body?.url
      ? [String(req.body.url || '').trim()].filter(Boolean)
      : [];

    if (!rawList.length) {
      res.status(400).json({ ok: false, error: 'Provide at least one LinkedIn URL.' });
      return;
    }

    const targets = rawList.slice(0, 30);
    const previewAgents = [
      'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
      'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)',
      'Twitterbot/1.0',
    ];

    const isOfficialLi = (host: string): boolean => {
      const h = host.toLowerCase().replace(/\.$/, '');
      return h === 'linkedin.com' || h.endsWith('.linkedin.com') || h === 'lnkd.in' || h.endsWith('.lnkd.in');
    };

    const isGenericGhostAvatar = (imgUrl: string): boolean => {
      const low = String(imgUrl || '').toLowerCase();
      return (
        !low ||
        (low.includes('static.licdn.com') && (low.includes('ghost') || low.includes('aero-v1') || low.includes('sc/h/'))) ||
        low.includes('linkedin-logo') ||
        low.endsWith('.svg')
      );
    };

    const wrapProxiedAvatar = (rawImgUrl: string): string => {
      if (!rawImgUrl) return '';
      try {
        const cleaned = rawImgUrl.replace(/^http:\/\//i, 'https://').trim();
        const u = new URL(cleaned);
        if (u.protocol === 'https:' && isAllowedAvatarHost(u.hostname) && !isGenericGhostAvatar(cleaned)) {
          return `/api/linkedin-avatar-proxy?url=${encodeURIComponent(cleaned)}`;
        }
      } catch {
        // Ignore invalid avatar url
      }
      return '';
    };

    const resolveLiRedirectIfNeeded = async (urlStr: string): Promise<string> => {
      try {
        let cur = normalizePublicUrlInput(urlStr);
        for (let hop = 0; hop < 6; hop++) {
          if (!isSafePublicUrl(cur)) break;
          const pu = new URL(cur);
          if (!pu.hostname.toLowerCase().endsWith('lnkd.in') && !pu.pathname.toLowerCase().startsWith('/redir/')) {
            break;
          }
          const r = await fetchTimed(cur, { method: 'GET', redirect: 'manual', headers: { 'User-Agent': previewAgents[0] } }, 5000);
          const loc = r.headers.get('location');
          if (r.status >= 300 && r.status < 400 && loc) {
            const nxt = new URL(loc, cur).toString();
            if (!isSafePublicUrl(nxt)) break;
            cur = nxt;
            continue;
          }
          break;
        }
        return cur;
      } catch {
        return urlStr;
      }
    };

    const extractMetaAttr = (html: string, key: string): string => {
      const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]+content=["']([^"']+)["']`, 'i');
      const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${key}["']`, 'i');
      const m = html.match(re1) || html.match(re2);
      return m?.[1] ? decodeHtmlText(m[1]).trim() : '';
    };

    const extractAvatarUrl = (html: string): string => {
      const candidates = [
        extractMetaAttr(html, 'og:image'),
        extractMetaAttr(html, 'twitter:image'),
        html.match(/"image"\s*:\s*\{[^}]*"contentUrl"\s*:\s*"(https:[^"]+)"/i)?.[1] || '',
        html.match(/<img[^>]+(?:top-card-layout__entity-image|pv-top-card-profile-picture__image|artdeco-entity-image)[^>]+(?:data-delayed-url|src)=["'](https:[^"']+)["']/i)?.[1] || '',
        html.match(/https:\/\/media\.licdn\.com\/dms\/image\/[^"'\s<>)]+/i)?.[0] || '',
      ];
      for (const raw of candidates) {
        if (!raw) continue;
        const decoded = decodeHtmlText(raw).replace(/\\u002F/gi, '/');
        const wrapped = wrapProxiedAvatar(decoded);
        if (wrapped) return wrapped;
      }
      return '';
    };

    const fetchSingleProfilePreview = async (rawUrl: string) => {
      const resolvedUrl = await resolveLiRedirectIfNeeded(rawUrl);
      let parsedUrl: URL;
      try {
        parsedUrl = new URL(normalizePublicUrlInput(resolvedUrl));
      } catch {
        return { inputUrl: rawUrl, finalUrl: '', profileLoaded: false, exists: 'not_found' as const };
      }

      if (!isSafePublicUrl(parsedUrl.toString()) || !isOfficialLi(parsedUrl.hostname)) {
        return { inputUrl: rawUrl, finalUrl: '', profileLoaded: false, exists: 'not_found' as const };
      }

      const targetUrl = parsedUrl.toString();
      let html = '';
      let explicitlyNotFound = false;

      for (const ua of previewAgents) {
        try {
          const resp = await fetchTimed(
            targetUrl,
            {
              method: 'GET',
              redirect: 'follow',
              headers: {
                'User-Agent': ua,
                Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                'Accept-Language': 'en-US,en;q=0.9',
              },
            },
            7500
          );
          const finalPath = (() => {
            try {
              return new URL(resp.url || targetUrl).pathname.toLowerCase();
            } catch {
              return '';
            }
          })();
          if (resp.status === 404 || resp.status === 410 || finalPath.startsWith('/404')) {
            explicitlyNotFound = true;
            break;
          }
          if (resp.ok) {
            const candidate = (await resp.text()).slice(0, 350000);
            if (/this page doesn.?t exist|page not found|profile (?:is )?unavailable/i.test(candidate)) {
              explicitlyNotFound = true;
              break;
            }
            if (candidate.includes('og:title') || candidate.includes('<title')) {
              html = candidate;
              break;
            }
          }
        } catch {
          // Try next user agent
        }
      }

      if (explicitlyNotFound) {
        return { inputUrl: rawUrl, finalUrl: '', profileLoaded: false, exists: 'not_found' as const };
      }

      const slugMatch = targetUrl.match(/linkedin\.com\/(?:in|company|school)\/([^/?#]+)/i);
      const slug = slugMatch?.[1] ? decodeURIComponent(slugMatch[1]).toLowerCase() : '';

      if (!html) {
        // Fallback lookup via Bing/DDG public index when LinkedIn returns 999
        let foundDisplayName = '';
        let foundHeadline = '';
        let foundAvatar = '';
        try {
          const q = slug ? `site:linkedin.com "${slug}"` : targetUrl;
          const bing = await fetchTimed(
            `https://www.bing.com/search?q=${encodeURIComponent(q)}`,
            { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' } },
            5500
          );
          if (bing.ok) {
            const bHtml = (await bing.text()).slice(0, 250000);
            if (!slug || bHtml.toLowerCase().includes(slug)) {
              const titleM = bHtml.match(/<li class="b_algo"[\s\S]*?<h2[^>]*><a[^>]*>([\s\S]*?)<\/a>/i);
              const snipM = bHtml.match(/<li class="b_algo"[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i);
              const imgM = bHtml.match(/https:\/\/(?:tse\d+\.mm\.bing\.net\/th|media\.licdn\.com\/dms\/image)[^"'\s<>)]+/i);
              const tClean = titleM
                ? decodeHtmlText(titleM[1].replace(/<[^>]+>/g, ' ')).replace(/\s*[|\-–—]\s*LinkedIn.*$/i, '').trim()
                : '';
              const sClean = snipM ? decodeHtmlText(snipM[1].replace(/<[^>]+>/g, ' ')).trim() : '';
              if (tClean && !/^(linkedin|sign in|log in)/i.test(tClean)) {
                const sep = tClean.match(/^(.+?)\s+[-–—]\s+(.+)$/);
                foundDisplayName = sep ? sep[1].trim() : tClean;
                foundHeadline = sep ? sep[2].trim() : sClean.slice(0, 180);
              }
              if (imgM?.[0]) foundAvatar = wrapProxiedAvatar(decodeHtmlText(imgM[0]));
            }
          }
        } catch {
          // ignore
        }

        if (foundDisplayName) {
          return {
            inputUrl: rawUrl,
            finalUrl: targetUrl,
            displayName: foundDisplayName,
            headline: foundHeadline,
            location: '',
            avatarUrl: foundAvatar,
            profileLoaded: true,
            exists: 'working' as const,
          };
        }

        return { inputUrl: rawUrl, finalUrl: '', profileLoaded: false, exists: 'not_found' as const };
      }

      const rawOgTitle =
        extractMetaAttr(html, 'og:title') ||
        decodeHtmlText(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '');
      const cleanTitle = rawOgTitle
        .replace(/\s*[|\-–—]\s*LinkedIn.*$/i, '')
        .replace(/\s*\(\d+\)\s*$/, '')
        .trim();

      if (!cleanTitle || /^(linkedin|sign in|log in|join linkedin|authwall|security verification|page not found|profile unavailable)/i.test(cleanTitle)) {
        return { inputUrl: rawUrl, finalUrl: '', profileLoaded: false, exists: 'not_found' as const };
      }

      let displayName = cleanTitle;
      let headline = '';
      const sepMatch = cleanTitle.match(/^(.+?)\s+[-–—]\s+(.+)$/);
      if (sepMatch) {
        displayName = sepMatch[1].trim();
        headline = sepMatch[2].trim();
      }

      const ogDesc = extractMetaAttr(html, 'og:description') || extractMetaAttr(html, 'description');
      let location = '';
      if (ogDesc) {
        const locMatch = ogDesc.match(/(?:·|\|)\s*Location:\s*([^·|]+)/i);
        if (locMatch?.[1]) {
          location = locMatch[1].trim();
        }
        const bioPart = ogDesc.split(/\s*(?:·|\|)\s*(?:Experience|Education|Location|Connections):/i)[0]?.trim() || '';
        if (bioPart && !/^(view .* profile on linkedin)/i.test(bioPart)) {
          if (!headline || bioPart.length > headline.length) {
            headline = bioPart.slice(0, 180);
          }
        }
      }

      const avatarUrl = extractAvatarUrl(html);

      return {
        inputUrl: rawUrl,
        finalUrl: targetUrl,
        displayName,
        headline,
        location,
        avatarUrl,
        profileLoaded: true,
        exists: 'working' as const,
      };
    };

    try {
      const profiles = await Promise.all(targets.map((u) => fetchSingleProfilePreview(u)));
      res.json({ ok: true, profiles });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to load LinkedIn profile preview.',
      });
    }
  });

  const serverMailHunterVisitedCache = new Map<string, { visited: Set<string>; ts: number }>();
  let serverGroundingCooldownUntil = 0;
  const getServerVisitedSet = (runId: string, pageStart: number): Set<string> => {
    const key = runId || 'default';
    const now = Date.now();
    for (const [k, v] of serverMailHunterVisitedCache.entries()) {
      if (now - v.ts > 15 * 60 * 1000) serverMailHunterVisitedCache.delete(k);
    }
    if (!runId || pageStart === 0 || !serverMailHunterVisitedCache.has(key)) {
      const entry = { visited: new Set<string>(), ts: now };
      serverMailHunterVisitedCache.set(key, entry);
      return entry.visited;
    }
    const existing = serverMailHunterVisitedCache.get(key)!;
    existing.ts = now;
    return existing.visited;
  };

  app.post('/api/mail-hunter', async (req, res) => {
    const niche = String(req.body?.niche || '').trim();
    const cityLocation = String(req.body?.cityLocation || '').trim();
    const platform = String(req.body?.platform || 'all').trim().toLowerCase();
    const targetPages = Math.max(20, Math.min(250, Number(req.body?.targetPages) || 100));
    const pageStart = Math.max(0, Number(req.body?.pageStart) || 0);
    const pageCount = Math.max(1, Math.min(20, Number(req.body?.pageCount) || 10));
    const runId = String(req.body?.runId || '').trim();
    const rawDomains: string[] = Array.isArray(req.body?.domains)
      ? req.body.domains.map((d: unknown) => String(d || '').trim().toLowerCase().replace(/^@+/, '')).filter(Boolean)
      : [];

    if (!niche) {
      res.status(400).json({ ok: false, error: 'Please select or enter a Niche name.' });
      return;
    }
    const domains = rawDomains.length ? rawDomains : ['gmail.com'];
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
    const visitedSet = getServerVisitedSet(runId, pageStart);

    const chromeHeaders = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
    };

    const leadMap = new Map<string, MailHunterLeadItem>();
    const warnings: string[] = [];
    let sourcesChecked = 0;

    const candidatePagesMap = new Map<
      string,
      { url: string; title: string; contextHint: string; relaxedLoc: boolean; score: number }
    >();
    const queueCandidatePage = (
      rawUrl: string,
      title: string,
      contextHint: string,
      relaxedLoc: boolean,
      sourceTag = ''
    ) => {
      const cleanUrl = String(rawUrl || '').trim();
      if (!/^https?:\/\//i.test(cleanUrl) || !isSafePublicUrl(cleanUrl)) return;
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
        relaxedLoc,
        score: scoreMailHunterCandidateUrl(cleanUrl, sourceTag, platform),
      });
    };

    const tryAddLead = (
      email: string,
      businessName: string,
      sourceUrl: string,
      snippet: string,
      relaxedSerpLocation = false
    ): boolean => {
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
        snippet: snippet.slice(0, 180),
      });
      return true;
    };

    const fetchDirResilient = async (url: string, headers: Record<string, string>, timeoutMs = 10000): Promise<Response | null> => {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          sourcesChecked++;
          const r = await fetchTimed(url, { headers }, attempt === 0 ? timeoutMs : timeoutMs + 2000);
          if (r.ok) return r;
          if (r.status >= 400 && r.status < 429) return null;
        } catch {
          // retry once on transient network timeout
        }
      }
      return null;
    };

    const runBoundedPool = async <T,>(items: T[], concurrency: number, staggerMs: number, fn: (item: T) => Promise<void>) => {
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

    try {
      const googleQueriesNeedingGrounding = new Set<string>();

      // 1. Run SERP batch + rate-safe bounded pools for Hotfrog (6 pages/batch, concurrency=2) and Thryv YP/DK/SP (concurrency=2)
      const serpPromise = Promise.all(
        batchPlan.map(async (target) => {
          try {
            const r = await fetchTimed(target.url, { headers: chromeHeaders }, 4500);
            sourcesChecked++;
            if (!r.ok) {
              if (target.engine === 'google') googleQueriesNeedingGrounding.add(target.query);
              return;
            }
            const html = await r.text();
            let hits: ReturnType<typeof parseBingSerpHits> = [];
            if (target.engine === 'bing') hits = parseBingSerpHits(html);
            else if (target.engine === 'google') hits = parseGoogleSerpHits(html);
            else if (target.engine === 'yahoo') hits = parseYahooSerpHits(html);
            else if (target.engine === 'ddg') hits = parseDuckDuckGoHits(html);

            if (target.engine === 'google' && hits.length === 0) {
              googleQueriesNeedingGrounding.add(target.query);
            }

            const relevantHits = hits.filter((h) =>
              hasAnyNicheOrPlatformSignal(`${h.title} ${h.snippet} ${h.url}`, niche, platform)
            );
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
            if (target.engine === 'google') googleQueriesNeedingGrounding.add(target.query);
          }
        })
      );

      const ypAll = resolveYellowPagesSearchUrls(niche, cityLocation);
      const dkAll = resolveDexKnowsSearchUrls(niche, cityLocation);
      const hfAll = resolveHotfrogSearchUrls(niche, cityLocation);
      const spAll = resolveSuperpagesSearchUrls(niche, cityLocation);
      const osmQueries = resolveOsmBatchQueries(niche, cityLocation, batchIndex);

      const ypBatch = ypAll.length ? Array.from({ length: 2 }, (_, k) => ypAll[(batchIndex * 2 + k) % ypAll.length]) : [];
      const dkBatch = dkAll.length ? Array.from({ length: 2 }, (_, k) => dkAll[(batchIndex * 2 + k) % dkAll.length]) : [];
      const hfBatch = hfAll.length ? Array.from({ length: 6 }, (_, k) => hfAll[(batchIndex * 6 + k) % hfAll.length]) : [];
      const spBatch = spAll.length ? Array.from({ length: 2 }, (_, k) => spAll[(batchIndex * 2 + k) % spAll.length]) : [];

      const hotfrogPoolPromise = runBoundedPool(hfBatch, 2, 120, async (hfUrl) => {
        const r = await fetchDirResilient(hfUrl, chromeHeaders, 10000);
        if (!r) return;
        try {
          const origin = new URL(hfUrl).origin;
          const cards = parseHotfrogListingCards(await r.text(), origin);
          for (const c of cards) {
            const socialCtx = c.socialLinks?.length ? ` ${c.socialLinks.join(' ')}` : '';
            const ctx = `${c.businessName} ${c.address} ${c.description} ${niche} ${cityLocation}${socialCtx}`;
            const cardSrc =
              platform !== 'all' && c.socialLinks?.find((su) => matchesTargetPlatform(su, platform))
                ? c.socialLinks.find((su) => matchesTargetPlatform(su, platform))!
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
          // ignore parse error
        }
      });

      const thryvTasks: Array<{ kind: 'yp' | 'dk' | 'sp'; url: string }> = [
        ...ypBatch.map((url) => ({ kind: 'yp' as const, url })),
        ...dkBatch.map((url) => ({ kind: 'dk' as const, url })),
        ...spBatch.map((url) => ({ kind: 'sp' as const, url })),
      ];

      const thryvPoolPromise = runBoundedPool(thryvTasks, 2, 150, async (task) => {
        const r = await fetchDirResilient(task.url, chromeHeaders, 9000);
        if (!r) return;
        try {
          const html = await r.text();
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
          // ignore parse error
        }
      });

      const osmPromise = Promise.all(
        osmQueries.map(async (osmQ) => {
          try {
            const osmUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(osmQ)}&format=json&addressdetails=1&extratags=1&limit=40`;
            sourcesChecked++;
            const r = await fetchTimed(osmUrl, { headers: { 'User-Agent': DISCOVERY_UA } }, 5000);
            if (!r.ok) return;
            const items = (await r.json()) as Array<{
              display_name?: string;
              name?: string;
              extratags?: Record<string, string>;
            }>;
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

      await Promise.all([serpPromise, hotfrogPoolPromise, thryvPoolPromise, osmPromise]);

      // 2. Server-side Google Search Grounding (respects 429 cooldown + crawls groundingChunks URLs!)
      const ai = getServerGoogleGenAI();
      if (ai && googleQueriesNeedingGrounding.size > 0 && Date.now() > serverGroundingCooldownUntil) {
        const groundedQueries = Array.from(googleQueriesNeedingGrounding).slice(0, 2);
        await Promise.all(
          groundedQueries.map(async (gq) => {
            try {
              const gResp = await ai.models.generateContent({
                model: 'gemini-4-hydrogen',
                contents: `Search Google for: ${gq}\nList real business names, public URLs, and published email addresses matching the selected domains that appear in results. Never invent or guess an email.`,
                config: {
                  tools: [{ googleSearch: {} }],
                },
              });
              sourcesChecked++;
              const chunks = (gResp.candidates?.[0]?.groundingMetadata?.groundingChunks || []) as Array<{
                web?: { uri?: string; title?: string };
              }>;
              const firstChunkUrl = chunks[0]?.web?.uri || 'https://www.google.com/search';
              const gText = gResp.text || '';
              const chunkContext = chunks.map((c) => c.web?.title || '').join(' ');

              for (const line of gText.split(/\r?\n/)) {
                const emails = extractCleanedEmails(line);
                if (!emails.length) continue;
                const urlInLine = line.match(/https?:\/\/[^\s"'<>)\]]+/i)?.[0] || firstChunkUrl;
                const matchedChunk = chunks.find((c) => {
                  const title = c.web?.title || '';
                  return title && line.toLowerCase().includes(title.toLowerCase().slice(0, 18));
                });
                const finalSrc = matchedChunk?.web?.uri || urlInLine;
                const title = matchedChunk?.web?.title || `${niche} (${cityShort})`;
                for (const em of emails) {
                  tryAddLead(em, title, finalSrc, `${line} ${chunkContext} ${niche} ${cityLocation}`, true);
                }
              }

              // Also unwrap and queue grounded web chunks so their live pages get crawled!
              for (const c of chunks.slice(0, 12)) {
                if (c.web?.uri) {
                  const rawUri = unwrapGoogleRedirectUrl(c.web.uri);
                  queueCandidatePage(
                    rawUri,
                    c.web.title || `${niche} (${cityShort})`,
                    `${c.web.title || ''} ${niche} ${cityLocation}`,
                    true,
                    'grounding'
                  );
                }
              }
            } catch (err) {
              const msg = err instanceof Error ? err.message : String(err || '');
              if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) {
                serverGroundingCooldownUntil = Date.now() + 2 * 60 * 1000;
              }
            }
          })
        );
      }

      // 3. Priority-sort candidate queue (SERP & Hotfrog & Social & SMB builders FIRST, YP corporate sites later) and deep-crawl up to 54 pages
      const candidateList = Array.from(candidatePagesMap.values())
        .sort((a, b) => b.score - a.score)
        .slice(0, 54);

      for (let i = 0; i < candidateList.length; i += 18) {
        const chunk = candidateList.slice(i, i + 18);
        await Promise.all(
          chunk.map(async (cand) => {
            try {
              const isFb = /facebook\.com\//i.test(cand.url) && !/mbasic\.facebook\.com/i.test(cand.url);
              const fetchTarget = isFb ? cand.url.replace('://www.facebook.com/', '://mbasic.facebook.com/') : cand.url;
              let r = await fetchTimed(fetchTarget, { method: 'GET', redirect: 'follow', headers: chromeHeaders }, 3800);
              if (!r.ok && isFb) {
                r = await fetchTimed(cand.url, { method: 'GET', redirect: 'follow', headers: chromeHeaders }, 3800);
              }
              sourcesChecked++;
              if (!r.ok) return;
              const finalUrl = r.url || cand.url;
              const rawHtml = await r.text();
              const signals = extractWebsiteContactSignals(rawHtml, finalUrl);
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
                let subpages = signals.contactLinks.slice(0, 3);
                if (!subpages.length && !/yellowpages\.com|dexknows\.com|hotfrog\.|superpages\.com|facebook\.com|instagram\.com|linkedin\.com/i.test(finalUrl)) {
                  try {
                    const orig = new URL(finalUrl).origin;
                    subpages = [`${orig}/contact`, `${orig}/contact-us`, `${orig}/about`];
                  } catch {
                    subpages = [];
                  }
                }
                await Promise.all(
                  subpages.map(async (subUrl) => {
                    try {
                      const sr = await fetchTimed(subUrl, { method: 'GET', redirect: 'follow', headers: chromeHeaders }, 3000);
                      sourcesChecked++;
                      if (!sr.ok) return;
                      const subFinal = sr.url || subUrl;
                      const subSignals = extractWebsiteContactSignals(await sr.text(), subFinal);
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
      if (!leads.length && nextPageStart === null) {
        warnings.push(
          'Completed scanning all planned search result pages and business directories. For direct Chrome-session Google & Bing SERP extraction, run inside the downloaded Chrome Extension.'
        );
      }

      res.json({
        ok: true,
        result: {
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
        },
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Mail Hunter search failed.',
      });
    }
  });

  const DISPOSABLE_SET_SERVER = new Set<string>([
    '10minutemail.com', '10minutemail.net', '20minutemail.com', '33mail.com',
    'anonbox.net', 'burnermail.io', 'clrmail.com', 'deadaddress.com',
    'discard.email', 'dispostable.com', 'dodgeit.com', 'dodgit.com',
    'dropmail.me', 'emailondeck.com', 'fakeinbox.com', 'fakemail.net',
    'fakemailgenerator.com', 'filzmail.com', 'getairmail.com', 'getnada.com',
    'grr.la', 'guerrillamail.biz', 'guerrillamail.com', 'guerrillamail.de',
    'guerrillamail.info', 'guerrillamail.net', 'guerrillamail.org', 'harakirimail.com',
    'hidemail.de', 'inboxkitten.com', 'incognitomail.org', 'instant-mail.de',
    'jetable.org', 'kasmail.com', 'mail-temporaire.fr', 'mail.tm',
    'mailcatch.com', 'maildrop.cc', 'mailexpire.com', 'mailforspam.com',
    'mailinator.com', 'mailinator.net', 'mailinator2.com', 'mailnesia.com',
    'mailnull.com', 'mailsac.com', 'mintemail.com', 'mohmal.com',
    'my10minutemail.com', 'mytemp.email', 'mytrashmail.com', 'nada.email',
    'neverbox.com', 'nowmymail.com', 'pokemail.net', 'pookmail.com',
    'quickinbox.com', 'sharklasers.com', 'spam4.me', 'spambox.us',
    'spamgourmet.com', 'spamherelots.com', 'temp-mail.io', 'temp-mail.org',
    'tempail.com', 'tempemail.com', 'tempinbox.com', 'tempmail.com',
    'tempmail.dev', 'tempmail.net', 'tempmail.org', 'tempmailaddress.com',
    'throwawaymail.com', 'tmail.ws', 'tmpmail.net', 'tmpmail.org',
    'trashmail.com', 'trashmail.net', 'trashmail.org', 'yopmail.com',
    'yopmail.fr', 'yopmail.net', 'zippymail.info',
  ]);
  const ROLE_SET_SERVER = new Set<string>([
    'abuse', 'accounts', 'accounting', 'admin', 'administrator', 'billing',
    'careers', 'compliance', 'contact', 'contactus', 'customerservice', 'demo',
    'dispatch', 'donations', 'editor', 'enquiries', 'enquiry', 'feedback',
    'finance', 'general', 'hello', 'help', 'helpdesk', 'hi', 'hostmaster',
    'hr', 'info', 'information', 'inquiries', 'inquiry', 'investor', 'jobs',
    'legal', 'mail', 'marketing', 'media', 'members', 'news', 'newsletter',
    'no-reply', 'noc', 'noreply', 'office', 'ops', 'orders', 'partners',
    'postmaster', 'pr', 'press', 'privacy', 'purchasing', 'reception',
    'recruit', 'recruiting', 'reservations', 'root', 'sales', 'security',
    'service', 'services', 'shipping', 'social', 'staff', 'subscribe',
    'support', 'sysadmin', 'team', 'tech', 'unsubscribe', 'webmaster',
  ]);
  const FREE_SET_SERVER = new Set<string>([
    'gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'live.com',
    'msn.com', 'yahoo.com', 'yahoo.co.uk', 'yahoo.ca', 'yahoo.in', 'ymail.com',
    'rocketmail.com', 'icloud.com', 'me.com', 'mac.com', 'aol.com',
    'proton.me', 'protonmail.com', 'pm.me', 'zoho.com', 'zohomail.com',
    'gmx.com', 'gmx.net', 'mail.com', 'yandex.com', 'yandex.ru',
    'fastmail.com', 'tutanota.com', 'tuta.io', 'hey.com', 'rediffmail.com',
  ]);

  function probeSmtpMailboxSafe(
    mxHost: string,
    targetEmail: string,
    domain: string,
    heloDomain: string
  ): Promise<{ code: number; catchAll: boolean; detail: string; status: 'accepted' | 'rejected' | 'tempfail' | 'blocked' }> {
    return new Promise((resolve) => {
      let settled = false;
      const done = (resObj: { code: number; catchAll: boolean; detail: string; status: 'accepted' | 'rejected' | 'tempfail' | 'blocked' }) => {
        if (settled) return;
        settled = true;
        try {
          socket.destroy();
        } catch {
          // ignore
        }
        resolve(resObj);
      };

      const socket = net.createConnection({ port: 25, host: mxHost });
      socket.setTimeout(5000);

      let buffer = '';
      let stage = 0; // 0: greet, 1: EHLO, 2: MAIL FROM, 3: RCPT target, 4: RCPT random
      let targetAccepted = false;
      let targetCode = 0;
      const randomEmail = `zz_probe_${Math.random().toString(36).slice(2, 10)}@${domain}`;

      const sendCmd = (cmd: string) => {
        socket.write(`${cmd}\r\n`);
      };

      socket.on('timeout', () => {
        done({ code: 0, catchAll: false, detail: 'SMTP connection timed out (port 25 may be filtered).', status: 'blocked' });
      });
      socket.on('error', (err) => {
        done({ code: 0, catchAll: false, detail: `SMTP unavailable (${err.message}).`, status: 'blocked' });
      });

      socket.on('data', (chunk) => {
        buffer += chunk.toString('utf8');
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';
        for (const rawLine of lines) {
          const m = rawLine.match(/^(\d{3})([ -])(.*)$/);
          if (!m) continue;
          const code = Number(m[1]);
          const cont = m[2] === '-';
          const msg = m[3] || '';
          if (cont) continue; // wait for final multiline SMTP response

          if (stage === 0) {
            if (code >= 200 && code < 400) {
              stage = 1;
              sendCmd(`EHLO ${heloDomain || 'localhost'}`);
            } else {
              done({ code, catchAll: false, detail: `SMTP greeting error ${code}: ${msg}`, status: code >= 400 && code < 500 ? 'tempfail' : 'blocked' });
            }
          } else if (stage === 1) {
            if (code >= 200 && code < 400) {
              stage = 2;
              sendCmd('MAIL FROM:<>');
            } else {
              done({ code, catchAll: false, detail: `SMTP EHLO rejected (${code}): ${msg}`, status: 'blocked' });
            }
          } else if (stage === 2) {
            if (code >= 200 && code < 400) {
              stage = 3;
              sendCmd(`RCPT TO:<${targetEmail}>`);
            } else {
              done({ code, catchAll: false, detail: `SMTP MAIL FROM rejected (${code}): ${msg}`, status: code >= 400 && code < 500 ? 'tempfail' : 'blocked' });
            }
          } else if (stage === 3) {
            targetCode = code;
            if (code >= 200 && code < 300) {
              targetAccepted = true;
              stage = 4;
              sendCmd(`RCPT TO:<${randomEmail}>`);
            } else if (code >= 500 && code < 600) {
              sendCmd('QUIT');
              done({ code, catchAll: false, detail: `Mailbox rejected by MX (${code} ${msg})`, status: 'rejected' });
            } else if (code >= 400 && code < 500) {
              sendCmd('QUIT');
              done({ code, catchAll: false, detail: `Temporary/greylisted SMTP response (${code} ${msg})`, status: 'tempfail' });
            } else {
              sendCmd('QUIT');
              done({ code, catchAll: false, detail: `Unexpected SMTP code (${code} ${msg})`, status: 'blocked' });
            }
          } else if (stage === 4) {
            sendCmd('QUIT');
            const isCatchAll = code >= 200 && code < 300;
            done({
              code: targetCode,
              catchAll: isCatchAll,
              detail: isCatchAll
                ? 'MX accepts any random recipient (Catch-All domain configured).'
                : targetAccepted
                ? `MX accepted recipient (${targetCode}) and rejected random probe.`
                : msg,
              status: 'accepted',
            });
          }
        }
      });
    });
  }

  app.post('/api/verify-email', async (req, res) => {
    const now = new Date().toISOString();
    const rawEmail = String(req.body?.email || '').trim().toLowerCase();
    const customDisposables: string[] = Array.isArray(req.body?.customDisposableDomains)
      ? req.body.customDisposableDomains.map((d: unknown) => String(d || '').trim().toLowerCase()).filter(Boolean)
      : [];

    const checkSyntax = (em: string): { valid: boolean; local?: string; domain?: string; reason?: string } => {
      if (!em) return { valid: false, reason: 'Empty email address' };
      if (/\s/.test(em)) return { valid: false, reason: 'Contains whitespace characters' };
      const ats = (em.match(/@/g) || []).length;
      if (ats !== 1) return { valid: false, reason: ats === 0 ? 'Missing @ symbol' : 'Multiple @ symbols' };
      const [local, domain] = em.split('@');
      if (!local || local.length > 64 || local.startsWith('.') || local.endsWith('.') || local.includes('..')) {
        return { valid: false, reason: 'Invalid local part syntax' };
      }
      if (!/^[a-z0-9!#$%&'*+/=?^_`{|}~.-]+$/i.test(local)) {
        return { valid: false, reason: 'Invalid characters before @' };
      }
      if (!domain || domain.length > 253 || !domain.includes('.') || domain.startsWith('.') || domain.endsWith('.') || domain.includes('..')) {
        return { valid: false, reason: 'Malformed domain name' };
      }
      const labels = domain.split('.');
      const tld = labels[labels.length - 1];
      if (!tld || !/^[a-z]{2,24}$/i.test(tld)) return { valid: false, reason: 'Invalid top-level domain (TLD)' };
      for (const l of labels) {
        if (!l || l.length > 63 || !/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/i.test(l)) {
          return { valid: false, reason: `Invalid domain label "${l}"` };
        }
      }
      if (['invalid', 'example', 'test', 'localhost', 'local'].includes(tld)) {
        return { valid: false, reason: `Reserved non-routable TLD (.${tld})` };
      }
      return { valid: true, local, domain };
    };

    const syn = checkSyntax(rawEmail);
    if (!syn.valid || !syn.domain || !syn.local) {
      res.json({
        ok: true,
        result: {
          email: rawEmail,
          domain: rawEmail.split('@')[1] || '',
          syntaxStatus: 'Invalid',
          domainStatus: 'Not Checked',
          mxStatus: 'Not Checked',
          mailServer: '—',
          disposableStatus: 'No',
          roleBasedStatus: 'No',
          freeProviderStatus: 'No',
          catchAllStatus: 'Not Applicable',
          smtpStatus: 'Skipped (Syntax Error)',
          finalStatus: 'INVALID',
          retryable: false,
          reason: syn.reason || 'Malformed email syntax',
          verifiedAt: now,
        },
      });
      return;
    }

    const domain = syn.domain;
    const localBase = syn.local.split('+')[0];
    const isDisposable =
      DISPOSABLE_SET_SERVER.has(domain) ||
      customDisposables.includes(domain) ||
      DISPOSABLE_SET_SERVER.has(domain.split('.').slice(-2).join('.'));
    const isRole = ROLE_SET_SERVER.has(localBase);
    const isFree = FREE_SET_SERVER.has(domain);

    let mxList: Array<{ exchange: string; priority: number }> = [];
    let hasDomainDns = false;
    let tempDnsErr = false;
    let permNx = false;

    try {
      mxList = await dns.resolveMx(domain);
      mxList.sort((a, b) => a.priority - b.priority);
      hasDomainDns = true;
    } catch (e: unknown) {
      const code = (e as { code?: string })?.code || '';
      if (code === 'ENOTFOUND' || code === 'ENODATA') {
        try {
          const a = await dns.resolve4(domain).catch(() => []);
          const aaaa = await dns.resolve6(domain).catch(() => []);
          if (a.length || aaaa.length) {
            hasDomainDns = true;
          } else if (code === 'ENOTFOUND') {
            permNx = true;
          }
        } catch {
          permNx = true;
        }
      } else if (code === 'ETIMEOUT' || code === 'EAI_AGAIN' || code === 'ESERVFAIL') {
        tempDnsErr = true;
      }
    }

    if (permNx && !hasDomainDns) {
      res.json({
        ok: true,
        result: {
          email: rawEmail,
          domain,
          syntaxStatus: 'Valid',
          domainStatus: 'Nonexistent (NXDOMAIN)',
          mxStatus: 'Missing',
          mailServer: '—',
          disposableStatus: isDisposable ? 'Yes' : 'No',
          roleBasedStatus: isRole ? 'Yes' : 'No',
          freeProviderStatus: isFree ? 'Yes' : 'No',
          catchAllStatus: 'Not Applicable',
          smtpStatus: 'Skipped (Domain Not Found)',
          finalStatus: 'INVALID',
          retryable: false,
          reason: 'Domain does not exist in public DNS (NXDOMAIN).',
          verifiedAt: now,
        },
      });
      return;
    }

    if (tempDnsErr) {
      res.json({
        ok: true,
        result: {
          email: rawEmail,
          domain,
          syntaxStatus: 'Valid',
          domainStatus: 'Temporary DNS Failure',
          mxStatus: 'Unknown',
          mailServer: '—',
          disposableStatus: isDisposable ? 'Yes' : 'No',
          roleBasedStatus: isRole ? 'Yes' : 'No',
          freeProviderStatus: isFree ? 'Yes' : 'No',
          catchAllStatus: 'Unknown',
          smtpStatus: 'Deferred',
          finalStatus: 'UNKNOWN',
          retryable: true,
          reason: 'Temporary DNS timeout / SERVFAIL. Retry safely later.',
          verifiedAt: now,
        },
      });
      return;
    }

    const nullMx = mxList.some((m) => m.priority === 0 && (!m.exchange || m.exchange === '.'));
    if (nullMx || mxList.length === 0) {
      res.json({
        ok: true,
        result: {
          email: rawEmail,
          domain,
          syntaxStatus: 'Valid',
          domainStatus: hasDomainDns ? 'Valid' : 'Unresolvable',
          mxStatus: nullMx ? 'Null MX (Refuses Mail)' : 'No MX Records Found',
          mailServer: '—',
          disposableStatus: isDisposable ? 'Yes' : 'No',
          roleBasedStatus: isRole ? 'Yes' : 'No',
          freeProviderStatus: isFree ? 'Yes' : 'No',
          catchAllStatus: 'Not Applicable',
          smtpStatus: 'Skipped (No MX Server)',
          finalStatus: 'INVALID',
          retryable: false,
          reason: nullMx ? 'Domain publishes RFC 7505 Null MX.' : 'No receiving MX records configured.',
          verifiedAt: now,
        },
      });
      return;
    }

    const primaryMx = mxList[0].exchange.toLowerCase();

    if (isDisposable) {
      res.json({
        ok: true,
        result: {
          email: rawEmail,
          domain,
          syntaxStatus: 'Valid',
          domainStatus: 'Valid',
          mxStatus: `Verified (${mxList.length} MX)`,
          mailServer: primaryMx,
          disposableStatus: 'Yes (Disposable)',
          roleBasedStatus: isRole ? 'Yes' : 'No',
          freeProviderStatus: isFree ? 'Yes' : 'No',
          catchAllStatus: 'Unknown',
          smtpStatus: 'Skipped (Disposable Domain)',
          finalStatus: 'RISKY',
          retryable: false,
          reason: 'Disposable / temporary throwaway email provider detected.',
          verifiedAt: now,
        },
      });
      return;
    }

    // Optional configured server-side Email Verification Provider API (key never exposed to client)
    const provider = String(process.env.EMAIL_VERIFIER_PROVIDER || 'smtp').toLowerCase();
    const apiKey = String(process.env.EMAIL_VERIFIER_API_KEY || '').trim();

    if (provider === 'abstract' && apiKey) {
      try {
        const r = await fetch(
          `https://emailvalidation.abstractapi.com/v1/?api_key=${encodeURIComponent(apiKey)}&email=${encodeURIComponent(rawEmail)}`
        );
        if (r.ok) {
          const data = await r.json();
          const deliv = String(data?.deliverability || '').toUpperCase();
          const catchAll = Boolean(data?.is_catchall_email?.value);
          const finalStatus =
            deliv === 'UNDELIVERABLE'
              ? 'INVALID'
              : catchAll
              ? 'CATCH-ALL'
              : isRole
              ? 'RISKY'
              : deliv === 'DELIVERABLE'
              ? 'VALID'
              : 'UNKNOWN';
          res.json({
            ok: true,
            result: {
              email: rawEmail,
              domain,
              syntaxStatus: 'Valid',
              domainStatus: 'Valid',
              mxStatus: `Verified (${mxList.length} MX)`,
              mailServer: primaryMx,
              disposableStatus: data?.is_disposable_email?.value ? 'Yes' : 'No',
              roleBasedStatus: isRole || data?.is_role_email?.value ? 'Yes' : 'No',
              freeProviderStatus: isFree ? 'Yes' : 'No',
              catchAllStatus: catchAll ? 'Yes (Catch-All)' : 'No',
              smtpStatus: `API Verified (${deliv || 'Checked'})`,
              finalStatus,
              retryable: finalStatus === 'UNKNOWN',
              reason: `Verified via configured Abstract API (${deliv}).`,
              verifiedAt: now,
              providerUsed: 'abstract',
            },
          });
          return;
        }
      } catch {
        // fall through to SMTP/DNS fallback
      }
    }

    // SSRF guard before opening any outbound TCP socket on port 25
    const mxIp = await resolvePublicTargetIp(primaryMx);
    if (!mxIp || process.env.ENABLE_DIRECT_SMTP_PROBE === 'false') {
      res.json({
        ok: true,
        result: {
          email: rawEmail,
          domain,
          syntaxStatus: 'Valid',
          domainStatus: 'Valid',
          mxStatus: `Verified (${mxList.length} MX)`,
          mailServer: primaryMx,
          disposableStatus: 'No',
          roleBasedStatus: isRole ? `Yes (${localBase}@)` : 'No',
          freeProviderStatus: isFree ? 'Yes (Free Provider)' : 'No (Company Domain)',
          catchAllStatus: 'Unknown',
          smtpStatus: !mxIp ? 'Blocked (Non-Public MX IP)' : 'Disabled by Server Policy',
          finalStatus: isRole ? 'RISKY' : 'UNVERIFIABLE',
          retryable: false,
          reason: isRole
            ? `Role-based inbox (${localBase}@); live SMTP probing skipped.`
            : 'Syntax, DNS, and MX records passed; SMTP mailbox probe unavailable.',
          verifiedAt: now,
        },
      });
      return;
    }

    const helo = String(process.env.SMTP_HELO_DOMAIN || 'localhost').trim();
    const smtp = await probeSmtpMailboxSafe(mxIp, rawEmail, domain, helo);

    let finalStatus: 'VALID' | 'INVALID' | 'RISKY' | 'CATCH-ALL' | 'UNKNOWN' | 'UNVERIFIABLE' = 'UNVERIFIABLE';
    let retryable = false;
    if (smtp.status === 'rejected') {
      finalStatus = 'INVALID';
    } else if (smtp.status === 'tempfail') {
      finalStatus = 'UNKNOWN';
      retryable = true;
    } else if (smtp.status === 'accepted') {
      if (smtp.catchAll) {
        finalStatus = 'CATCH-ALL';
      } else if (isRole) {
        finalStatus = 'RISKY';
      } else {
        finalStatus = 'VALID';
      }
    } else {
      finalStatus = isRole ? 'RISKY' : 'UNVERIFIABLE';
    }

    res.json({
      ok: true,
      result: {
        email: rawEmail,
        domain,
        syntaxStatus: 'Valid',
        domainStatus: 'Valid',
        mxStatus: `Verified (${mxList.length} MX)`,
        mailServer: primaryMx,
        disposableStatus: 'No',
        roleBasedStatus: isRole ? `Yes (${localBase}@)` : 'No',
        freeProviderStatus: isFree ? 'Yes (Free Provider)' : 'No (Company Domain)',
        catchAllStatus:
          smtp.status === 'accepted'
            ? smtp.catchAll
              ? 'Yes (Catch-All Domain)'
              : 'No'
            : 'Unknown',
        smtpStatus:
          smtp.status === 'accepted'
            ? `Accepted (${smtp.code})`
            : smtp.status === 'rejected'
            ? `Rejected (${smtp.code})`
            : smtp.status === 'tempfail'
            ? `Temp Fail / Greylisted (${smtp.code})`
            : 'Port 25 Blocked / Unreachable',
        finalStatus,
        retryable,
        reason: smtp.detail,
        verifiedAt: now,
        providerUsed: 'smtp-handshake',
      },
    });
  });

  app.post('/api/enrich-lead', async (req, res) => {
    const now = new Date().toISOString();
    const input = (req.body?.lead || req.body || {}) as Record<string, string>;
    const cleanStr = (v: unknown) => String(v || '').trim();
    const origCompany = cleanStr(input.companyName);
    let targetWebsite = normalizePublicUrlInput(cleanStr(input.website || input.officialWebsite));
    const origEmail = cleanStr(input.businessEmail).toLowerCase();
    const origPhone = cleanStr(input.phoneNumber);
    const origLinkedIn = cleanStr(input.linkedInUrl);

    if (!targetWebsite && origEmail.includes('@')) {
      const emDom = origEmail.split('@')[1]?.toLowerCase() || '';
      if (emDom && !FREE_SET_SERVER.has(emDom)) {
        targetWebsite = `https://${emDom}`;
      }
    }

    const baseFields: Record<string, string> = {
      companyName: origCompany,
      officialWebsite: targetWebsite,
      businessEmail: origEmail,
      phoneNumber: origPhone,
      address: cleanStr(input.address),
      city: cleanStr(input.city),
      state: cleanStr(input.state),
      country: cleanStr(input.country),
      industry: cleanStr(input.industry),
      businessCategory: cleanStr(input.businessCategory),
      companyDescription: '',
      companySize: '',
      yearFounded: '',
      linkedInUrl: origLinkedIn,
      facebookUrl: '',
      instagramUrl: '',
      twitterUrl: '',
      otherSocialUrls: '',
      contactPerson: cleanStr(input.contactPerson),
      jobTitle: cleanStr(input.jobTitle),
      personalBusinessEmail: '',
      contactLinkedInUrl: '',
      sourceUrl: targetWebsite || origLinkedIn,
    };

    const fieldMeta: Record<string, { value: string; sourceUrl: string; verificationStatus: string; confidence: string; lastChecked: string }> = {};
    for (const [k, v] of Object.entries(baseFields)) {
      fieldMeta[k] = {
        value: v,
        sourceUrl: v ? 'User Input' : '',
        verificationStatus: v ? 'Unverified' : 'Not Found',
        confidence: v ? 'Provided' : 'None',
        lastChecked: now,
      };
    }

    const warnings: string[] = [];
    const scannedPages: string[] = [];
    const newlyDiscoveredFields: string[] = [];

    const normalizeCompUrl = (u: string) =>
      String(u || '')
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\/(www\.)?/, '')
        .replace(/\/+$/, '');

    const updateFieldIfFound = (
      key: string,
      val: string,
      sourceUrl: string,
      verificationStatus: string,
      confidence: string
    ) => {
      const clean = String(val || '').trim();
      if (!clean) return;
      const existing = baseFields[key];
      if (!existing) {
        baseFields[key] = clean;
        newlyDiscoveredFields.push(key);
        fieldMeta[key] = { value: clean, sourceUrl, verificationStatus, confidence, lastChecked: now };
      } else {
        const sameVal =
          key === 'officialWebsite'
            ? normalizeCompUrl(existing) === normalizeCompUrl(clean)
            : existing.toLowerCase() === clean.toLowerCase();
        if (!sameVal && (key === 'companyName' || key === 'officialWebsite' || key === 'businessEmail')) {
          // Preserve original user input, highlight discrepancy honestly
          warnings.push(`Potential conflict on ${key}: input "${existing}" vs website "${clean}".`);
          fieldMeta[key] = {
            value: existing,
            sourceUrl,
            verificationStatus: 'Conflicting Information',
            confidence: 'Low (Conflict Detected)',
            lastChecked: now,
          };
        } else if (sameVal) {
          fieldMeta[key] = { value: existing, sourceUrl, verificationStatus: 'Verified', confidence: 'High (Confirmed Match)', lastChecked: now };
        }
      }
    };

    try {
      // Resolve LinkedIn-only leads (no website provided yet) -> extract slug & search public web/Maps
      let derivedFromLinkedIn = '';
      if (!targetWebsite && origLinkedIn) {
        try {
          const liUrl = normalizePublicUrlInput(origLinkedIn);
          if (liUrl && isSafePublicUrl(liUrl)) {
            const uObj = new URL(liUrl);
            const parts = uObj.pathname.split('/').filter(Boolean);
            const slugRaw = parts[1] || parts[0] || '';
            derivedFromLinkedIn = slugRaw
              .replace(/-[a-f0-9]{6,}$/i, '')
              .replace(/[-_]+/g, ' ')
              .trim();
            const liHostIp = await resolvePublicTargetIp(uObj.hostname);
            if (liHostIp) {
              const liCtrl = new AbortController();
              const liTimer = setTimeout(() => liCtrl.abort(), 6500);
              try {
                const liResp = await fetch(liUrl, {
                  redirect: 'follow',
                  signal: liCtrl.signal,
                  headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
                    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                    'Accept-Language': 'en-US,en;q=0.9',
                  },
                });
                if (liResp.ok) {
                  const liHtml = (await liResp.text()).slice(0, 600000);
                  const titleM = liHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
                  const cleanTitle = titleM
                    ? decodeHtmlText(titleM[1]).replace(/\s*[|\-–—]\s*LinkedIn.*$/i, '').replace(/\s*\(\d+\)\s*$/, '').trim()
                    : '';
                  if (cleanTitle && !/^(linkedin|log in|sign up|security check)/i.test(cleanTitle)) {
                    if (/\/in\//i.test(liUrl)) {
                      updateFieldIfFound('contactPerson', cleanTitle.split(/[|\-–,]/)[0].trim(), liUrl, 'Publicly Listed', 'Medium (LinkedIn)');
                    } else {
                      updateFieldIfFound('companyName', cleanTitle, liUrl, 'Publicly Listed', 'Medium (LinkedIn)');
                    }
                  }
                  const liWebRaw =
                    liHtml.match(/data-test-id=["']about-us__website["'][\s\S]{0,600}?href=["']([^"']+)["']/i)?.[1] ||
                    liHtml.match(/data-tracking-control-name=["']about_website["'][^>]*href=["']([^"']+)["']/i)?.[1] ||
                    '';
                  if (liWebRaw) {
                    const dec = decodeHtmlText(liWebRaw);
                    const unwrapped = /linkedin\.com\/redir\/redirect\?url=/i.test(dec)
                      ? decodeURIComponent((dec.split('url=')[1] || '').split('&')[0])
                      : dec;
                    const normLiWeb = normalizePublicUrlInput(unwrapped);
                    if (normLiWeb && isSafePublicUrl(normLiWeb) && !/linkedin\.com/i.test(normLiWeb)) {
                      targetWebsite = normLiWeb;
                      updateFieldIfFound('officialWebsite', normLiWeb, liUrl, 'Publicly Listed', 'High (LinkedIn About)');
                    }
                  }
                }
              } finally {
                clearTimeout(liTimer);
              }
            }
          }
        } catch {
          // ignore LinkedIn direct fetch block and continue with discovery
        }
      }

      const lookupCompanyQuery = origCompany || baseFields.companyName || derivedFromLinkedIn;

      // Optional OpenStreetMap Nominatim + Google Maps/Web candidate discovery if no website yet
      if (!targetWebsite && (lookupCompanyQuery || origPhone)) {
        if (lookupCompanyQuery) {
          try {
            const nomUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(lookupCompanyQuery)}&format=json&addressdetails=1&extratags=1&limit=3`;
            const nr = await fetch(nomUrl, { headers: { 'User-Agent': 'AdvanceToolkit/1.0' } });
            if (nr.ok) {
              const arr = (await nr.json()) as Array<{ display_name?: string; name?: string; extratags?: Record<string, string>; address?: Record<string, string> }>;
              const hit = Array.isArray(arr) ? arr[0] : null;
              if (hit) {
                if (hit.name) updateFieldIfFound('companyName', hit.name, nomUrl, 'Publicly Listed', 'Medium (OSM)');
                const foundWeb = hit.extratags?.website || hit.extratags?.['contact:website'] || '';
                if (foundWeb && isSafePublicUrl(normalizePublicUrlInput(foundWeb))) {
                  targetWebsite = normalizePublicUrlInput(foundWeb);
                  updateFieldIfFound('officialWebsite', targetWebsite, nomUrl, 'Publicly Listed', 'Medium (OSM Registry)');
                }
                if (hit.display_name) updateFieldIfFound('address', hit.display_name, nomUrl, 'Publicly Listed', 'Medium (OSM)');
                if (hit.address?.city || hit.address?.town) updateFieldIfFound('city', hit.address.city || hit.address.town || '', nomUrl, 'Publicly Listed', 'Medium');
                if (hit.address?.state) updateFieldIfFound('state', hit.address.state, nomUrl, 'Publicly Listed', 'Medium');
                if (hit.address?.country) updateFieldIfFound('country', hit.address.country, nomUrl, 'Publicly Listed', 'Medium');
              }
            }
          } catch {
            // ignore Nominatim failure
          }
        }
        if (!targetWebsite) {
          try {
            const cands = await discoverRealBusinessCandidates(lookupCompanyQuery || origPhone, origPhone);
            const top = cands[0];
            if (top) {
              if (top.entityName) updateFieldIfFound('companyName', top.entityName, top.url, 'Publicly Listed', `Medium (${top.source})`);
              if (top.matchedPhone) updateFieldIfFound('phoneNumber', top.matchedPhone, top.url, 'Publicly Listed', `Medium (${top.source})`);
              if (top.matchedAddress) updateFieldIfFound('address', top.matchedAddress, top.url, 'Publicly Listed', `Medium (${top.source})`);
              if (top.url && isSafePublicUrl(top.url)) {
                targetWebsite = top.url;
                updateFieldIfFound('officialWebsite', targetWebsite, top.url, 'Publicly Listed', `Medium (${top.source})`);
              }
            }
          } catch {
            // ignore discovery failure
          }
        }
      }

      if (targetWebsite && isSafePublicUrl(targetWebsite)) {
        const host = new URL(targetWebsite).hostname;
        const pubIp = await resolvePublicTargetIp(host);
        if (!pubIp) {
          warnings.push(`Blocked target website (${host}) because it did not resolve to a public IP.`);
        } else {
          const pagesToVisit: string[] = [targetWebsite];
          const visited = new Set<string>();
          const signalsList: Array<ReturnType<typeof parsePageBusinessSignals>> = [];
          const crawledPages: Array<{ url: string; html: string }> = [];
          const extraMeta: { desc?: string; year?: string; size?: string; city?: string; state?: string; country?: string } = {};

          const origin = new URL(targetWebsite).origin;
          const disallowed = await (async () => {
            try {
              const r = await fetch(`${origin}/robots.txt`);
              if (!r.ok) return [] as string[];
              const lines = (await r.text()).split(/\r?\n/);
              const out: string[] = [];
              let inStar = false;
              for (const ln of lines) {
                const c = ln.split('#')[0].trim();
                if (/^user-agent:\s*\*/i.test(c)) inStar = true;
                else if (/^user-agent:/i.test(c)) inStar = false;
                else if (inStar && /^disallow:\s*(.+)/i.test(c)) {
                  const p = c.match(/^disallow:\s*(.+)/i)?.[1]?.trim();
                  if (p) out.push(p);
                }
              }
              return out;
            } catch {
              return [] as string[];
            }
          })();

          for (let i = 0; i < pagesToVisit.length && visited.size < 5; i++) {
            const pUrl = pagesToVisit[i];
            if (visited.has(pUrl) || !isSafePublicUrl(pUrl)) continue;
            visited.add(pUrl);
            try {
              const pPath = new URL(pUrl).pathname;
              if (isDisallowedByRobots(pPath, disallowed)) {
                warnings.push(`Skipped ${pUrl} (disallowed by robots.txt).`);
                continue;
              }
              const ctrl = new AbortController();
              const timer = setTimeout(() => ctrl.abort(), 9000);
              const pr = await fetch(pUrl, {
                redirect: 'follow',
                signal: ctrl.signal,
                headers: {
                  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
                  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                  'Accept-Language': 'en-US,en;q=0.9',
                },
              });
              clearTimeout(timer);
              if (!pr.ok || !isSafePublicUrl(pr.url || pUrl)) {
                if (i === 0) warnings.push(`Primary website returned HTTP ${pr.status}.`);
                continue;
              }
              const ct = pr.headers.get('content-type') || '';
              if (!ct.includes('text/html') && !ct.includes('application/xhtml')) continue;
              const html = (await pr.text()).slice(0, 1200000);
              const finalUrl = pr.url || pUrl;
              scannedPages.push(finalUrl);
              crawledPages.push({ url: finalUrl, html });
              const sig = parsePageBusinessSignals(html, finalUrl, classifyPageLabel(finalUrl));
              signalsList.push(sig);

              // Extract description, founding year, employee count from meta/JSON-LD/plain text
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
                const prio = (u: string) => (/contact/.test(u) ? 4 : /about|company/.test(u) ? 3 : /team|leader/.test(u) ? 2 : 1);
                const nextPages = Array.from(new Set(sig.candidateInternalPages))
                  .filter((u) => !visited.has(u) && !pagesToVisit.includes(u) && isSafePublicUrl(u))
                  .sort((a, b) => prio(b) - prio(a))
                  .slice(0, 3);
                pagesToVisit.push(...nextPages);
              }
            } catch {
              // ignore subpage error
            }
          }

          if (scannedPages.length > 0) {
            baseFields.sourceUrl = scannedPages[0];
            fieldMeta.sourceUrl = {
              value: scannedPages[0],
              sourceUrl: scannedPages[0],
              verificationStatus: 'Verified',
              confidence: 'High',
              lastChecked: now,
            };
          }

          const cleanFoundVal = (val: string | undefined): string => {
            const s = (val || '').trim();
            return !s || /^not found$/i.test(s) ? '' : s;
          };

          const primaryScanned = scannedPages[0] || targetWebsite;
          const col = parseBusinessCollectorFromPages(crawledPages, primaryScanned, []);
          const contactRes = parseBusinessContactResearchFromPages(crawledPages, primaryScanned, []);

          const foundCompanyName = cleanFoundVal(col.fields.companyName) || signalsList.flatMap((s) => s.companyNames)[0]?.value || '';
          const foundBizEmail = cleanFoundVal(col.fields.publicBusinessEmail) || cleanFoundVal(contactRes.fields.officialContactEmail) || cleanFoundVal(contactRes.fields.businessEmail) || signalsList.flatMap((s) => s.emails)[0]?.value || '';
          const foundPhone = cleanFoundVal(col.fields.phoneNumber) || cleanFoundVal(contactRes.fields.phoneNumber) || signalsList.flatMap((s) => s.phones)[0]?.value || '';
          const foundAddr = cleanFoundVal(col.fields.fullAddress) || cleanFoundVal(contactRes.fields.fullAddress) || signalsList.flatMap((s) => s.addresses)[0]?.value || '';
          const foundCat = cleanFoundVal(col.fields.businessCategory) || cleanFoundVal(contactRes.fields.industry);
          const foundDesc = cleanFoundVal(col.fields.businessDescription) || extraMeta.desc || '';
          const foundSize = cleanFoundVal(contactRes.fields.companySize) || extraMeta.size || '';

          if (foundCompanyName) updateFieldIfFound('companyName', foundCompanyName, primaryScanned, 'Verified', 'High (Website)');
          if (scannedPages[0]) updateFieldIfFound('officialWebsite', scannedPages[0], scannedPages[0], 'Verified', 'High (HTTP 200)');
          if (foundBizEmail) {
            updateFieldIfFound('businessEmail', foundBizEmail, primaryScanned, 'Verified', 'High (Published on Site)');
          }
          if (foundPhone) {
            updateFieldIfFound('phoneNumber', foundPhone, primaryScanned, 'Verified', 'High (Published on Site)');
          }
          if (foundAddr) {
            updateFieldIfFound('address', foundAddr, primaryScanned, 'Verified', 'High (Published on Site)');
            const parts = foundAddr.split(',').map((s: string) => s.trim()).filter(Boolean);
            const fCity = cleanFoundVal(contactRes.fields.city) || (parts.length >= 2 ? parts[parts.length - 3] || parts[0] : '');
            const fState = cleanFoundVal(contactRes.fields.state);
            const fCountry = cleanFoundVal(contactRes.fields.country) || (parts.length >= 3 ? parts[parts.length - 1] : '');
            if (fCity) updateFieldIfFound('city', fCity, primaryScanned, 'Partially Verified', 'Medium');
            if (fState) updateFieldIfFound('state', fState, primaryScanned, 'Partially Verified', 'Medium');
            if (fCountry) updateFieldIfFound('country', fCountry, primaryScanned, 'Partially Verified', 'Medium');
          }
          if (foundCat) {
            updateFieldIfFound('industry', foundCat, primaryScanned, 'Verified', 'Medium-High');
            updateFieldIfFound('businessCategory', foundCat, primaryScanned, 'Verified', 'Medium-High');
          }
          if (foundDesc) updateFieldIfFound('companyDescription', foundDesc, primaryScanned, 'Verified', 'High (Meta Description)');
          if (foundSize) updateFieldIfFound('companySize', foundSize, primaryScanned, 'Publicly Listed', 'Medium');
          if (extraMeta.year) updateFieldIfFound('yearFounded', extraMeta.year, primaryScanned, 'Publicly Listed', 'Medium');

          const liCo = cleanFoundVal(col.fields.linkedInCompanyPage) || cleanFoundVal(contactRes.fields.companyLinkedIn) || signalsList.flatMap((s) => s.socials.businessLinkedIn)[0]?.value || '';
          const fb = cleanFoundVal(col.fields.facebookPage) || cleanFoundVal(contactRes.fields.facebookUrl) || signalsList.flatMap((s) => s.socials.facebook)[0]?.value || '';
          const ig = cleanFoundVal(col.fields.instagramProfile) || signalsList.flatMap((s) => s.socials.instagram)[0]?.value || '';
          const tw = cleanFoundVal(col.fields.twitterXProfile) || signalsList.flatMap((s) => s.socials.twitterX)[0]?.value || '';
          const personalLi = cleanFoundVal(contactRes.fields.publicProfessionalLinkedIn) || signalsList.flatMap((s) => s.socials.professionalLinkedIn)[0]?.value || '';

          if (liCo) updateFieldIfFound('linkedInUrl', liCo, primaryScanned, 'Verified', 'High');
          if (fb) updateFieldIfFound('facebookUrl', fb, primaryScanned, 'Verified', 'High');
          if (ig) updateFieldIfFound('instagramUrl', ig, primaryScanned, 'Verified', 'High');
          if (tw) updateFieldIfFound('twitterUrl', tw, primaryScanned, 'Verified', 'High');

          const otherSocPool = new Set<string>();
          for (const page of crawledPages) {
            for (const m of page.html.matchAll(/href=["'](https?:\/\/(?:www\.)?(?:youtube\.com|youtu\.be|github\.com|tiktok\.com|pinterest\.com)\/[^"'#\s>]+)["']/gi)) {
              if (m[1]) otherSocPool.add(m[1]);
              if (otherSocPool.size >= 4) break;
            }
          }
          if (otherSocPool.size > 0) {
            updateFieldIfFound('otherSocialUrls', Array.from(otherSocPool).join(' | '), primaryScanned, 'Verified', 'Medium');
          }

          const topContact = contactRes.discoveredContacts[0];
          const contactName = cleanFoundVal(contactRes.fields.contactPerson) || cleanFoundVal(topContact?.name);
          const contactRole = cleanFoundVal(contactRes.fields.jobTitle) || cleanFoundVal(topContact?.title);
          const personalEm = cleanFoundVal(contactRes.fields.personalBusinessEmail) || cleanFoundVal(contactRes.fields.publicProfessionalEmail) || cleanFoundVal(topContact?.email);
          if (contactName) {
            updateFieldIfFound('contactPerson', contactName, topContact?.sourceUrl || primaryScanned, 'Publicly Listed', 'Medium');
          }
          if (contactRole) {
            updateFieldIfFound('jobTitle', contactRole, topContact?.sourceUrl || primaryScanned, 'Publicly Listed', 'Medium');
          }
          if (personalEm) updateFieldIfFound('personalBusinessEmail', personalEm, topContact?.sourceUrl || primaryScanned, 'Publicly Listed', 'Medium');
          if (personalLi || topContact?.linkedIn) {
            updateFieldIfFound('contactLinkedInUrl', personalLi || topContact?.linkedIn || '', topContact?.sourceUrl || primaryScanned, 'Publicly Listed', 'Medium');
          }

          // Backfill phone / address / companyName from Maps/Public discovery if site crawl was blocked or partial
          if (scannedPages.length === 0 || !baseFields.phoneNumber || !baseFields.address) {
            const fallbackQ = baseFields.companyName || host.replace(/^www\./, '').split('.')[0];
            if (fallbackQ) {
              try {
                const cands = await discoverRealBusinessCandidates(fallbackQ, origPhone || baseFields.phoneNumber);
                const top = cands[0];
                if (top) {
                  if (top.entityName) updateFieldIfFound('companyName', top.entityName, top.url, 'Publicly Listed', `Medium (${top.source})`);
                  if (top.matchedPhone) updateFieldIfFound('phoneNumber', top.matchedPhone, top.url, 'Publicly Listed', `Medium (${top.source})`);
                  if (top.matchedAddress) updateFieldIfFound('address', top.matchedAddress, top.url, 'Publicly Listed', `Medium (${top.source})`);
                }
              } catch {
                // ignore secondary fallback
              }
            }
          }
        }
      } else if (!targetWebsite) {
        warnings.push('No verifiable public website domain found for this lead.');
      }

      const tracked = ['companyName', 'officialWebsite', 'businessEmail', 'phoneNumber', 'address', 'city', 'country', 'industry', 'companyDescription', 'companySize', 'linkedInUrl', 'contactPerson'];
      const filled = tracked.filter((k) => Boolean(baseFields[k]?.trim())).length;
      const completenessScore = Math.round((filled / tracked.length) * 100);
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

      res.json({
        ok: true,
        result: {
          status: scannedPages.length > 0 && newlyDiscoveredFields.length >= 2 ? 'enriched' : scannedPages.length > 0 || newlyDiscoveredFields.length > 0 ? 'partial' : 'failed',
          overallVerificationStatus,
          completenessScore,
          newlyDiscoveredFields,
          warnings,
          sourcesScanned: scannedPages,
          lastChecked: now,
          fields: baseFields,
          fieldMeta,
        },
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'B2B enrichment failed.',
      });
    }
  });

  app.post('/api/business-link-hunter-page', async (req, res) => {
    try {
      const cleanedRaw = extractUrlFromMessyInput(String(req.body?.url || '')) || String(req.body?.url || '').trim();
      const rawInput = normalizePublicUrlInput(cleanedRaw);
      const includeSubcategories = Boolean(req.body?.includeSubcategories);
      const includeExternalCardSites = Boolean(req.body?.includeExternalCardSites);
      if (!rawInput || !isSafePublicUrl(rawInput)) {
        res.status(400).json({
          ok: false,
          failed: true,
          pageUrl: rawInput || '',
          reason: 'Invalid URL. Enter a valid public http:// or https:// Business Directory or Listing Page URL.',
        });
        return;
      }

      const parsedUrl = new URL(rawInput);
      const publicIp = await resolvePublicTargetIp(parsedUrl.hostname);
      if (!publicIp) {
        res.status(403).json({
          ok: false,
          failed: true,
          pageUrl: rawInput,
          reason: 'Target domain did not resolve to a reachable public IP address.',
        });
        return;
      }

      // Check robots.txt
      let disallowed: string[] = [];
      try {
        const rr = await fetchTimed(`${parsedUrl.origin}/robots.txt`, { headers: { 'User-Agent': DISCOVERY_UA } }, 4000);
        if (rr.ok) {
          const rText = await rr.text();
          let inWildcard = false;
          for (const line of rText.split(/\r?\n/)) {
            const clean = line.split('#')[0].trim();
            if (!clean) continue;
            if (/^User-agent:\s*\*/i.test(clean)) inWildcard = true;
            else if (/^User-agent:/i.test(clean)) inWildcard = false;
            else if (inWildcard && /^Disallow:/i.test(clean)) {
              const p = clean.replace(/^Disallow:/i, '').trim();
              if (p) disallowed.push(p);
            }
          }
        }
      } catch {
        // ignore missing robots.txt
      }

      if (isDisallowedByRobots(parsedUrl.pathname, disallowed)) {
        res.json({
          ok: false,
          failed: true,
          pageUrl: rawInput,
          reason: 'Blocked by site robots.txt policy.',
          items: [],
          totalDiscovered: 0,
          excludedCount: 0,
          nextPaginationUrls: [],
          subcategoryUrls: [],
        });
        return;
      }

      let currentUrl = rawInput;
      let resp: Response | null = null;
      const browserHeaders = {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      };

      for (let hop = 0; hop < 6; hop++) {
        if (!isSafePublicUrl(currentUrl)) {
          res.status(403).json({
            ok: false,
            failed: true,
            pageUrl: rawInput,
            reason: 'Redirect destination blocked for safety.',
          });
          return;
        }
        const hopParsed = new URL(currentUrl);
        const hopIp = await resolvePublicTargetIp(hopParsed.hostname);
        if (!hopIp) {
          res.status(403).json({
            ok: false,
            failed: true,
            pageUrl: currentUrl,
            reason: 'Redirect host did not resolve to a reachable public IP.',
          });
          return;
        }

        const r = await fetchTimed(
          currentUrl,
          {
            method: 'GET',
            redirect: 'manual',
            headers: browserHeaders,
          },
          45000
        );

        const loc = r.headers.get('location');
        if (r.status >= 300 && r.status < 400 && loc) {
          currentUrl = new URL(loc, currentUrl).toString();
          continue;
        }
        resp = r;
        break;
      }

      if (!resp) {
        res.json({
          ok: false,
          failed: true,
          pageUrl: currentUrl,
          reason: 'Too many redirects while loading directory page.',
          items: [],
          totalDiscovered: 0,
          excludedCount: 0,
          nextPaginationUrls: [],
          subcategoryUrls: [],
        });
        return;
      }

      const finalUrl = currentUrl;
      const rawHtml = resp.ok ? await resp.text() : '';
      const isCloudflareChallenge =
        resp.status === 403 ||
        resp.status === 401 ||
        (/(?:<title>\s*Just a moment\.\.\.\s*<\/title>|cf-browser-verification|challenges\.cloudflare\.com|captcha-delivery|g-recaptcha|hcaptcha|Please verify you are a human|Access Denied)/i.test(
          rawHtml
        ) &&
          rawHtml.length < 45000);

      if (isCloudflareChallenge) {
        // Verified public fallback for Cloudflare/403 sites (e.g., resolve public Google Maps website or directory hits without bypassing challenge)
        const fallbackQuery = deriveBusinessNameSlugFromUrl(finalUrl);
        if (fallbackQuery) {
          try {
            const fallbackItems: BusinessProfileLinkResult[] = [];
            const seenFallback = new Set<string>();
            const addFb = (u: string, name: string, confidence: 'High' | 'Medium' | 'Low', reason: string) => {
              if (!isSafePublicUrl(u)) return;
              const norm = normalizeBusinessProfileUrl(u);
              const dedupeKey = norm?.dedupeKey || u.toLowerCase();
              const cleanUrl = norm?.normalizedUrl || u;
              if (seenFallback.has(dedupeKey)) return;
              seenFallback.add(dedupeKey);
              let dom = '';
              try {
                dom = new URL(cleanUrl).hostname.toLowerCase();
              } catch {
                dom = '';
              }
              fallbackItems.push({
                id: `fb_${fallbackItems.length + 1}`,
                businessName: name || dom,
                profileUrl: cleanUrl,
                dedupeKey,
                sourcePageUrl: finalUrl,
                detectionMethod: reason,
                confidenceLevel: confidence,
                extractionStatus: 'Ready',
                score: confidence === 'High' ? 92 : confidence === 'Medium' ? 74 : 58,
              });
            };

            const places = await fetchGoogleMapsPlacesViaTbm(fallbackQuery, browserHeaders, 9000);
            let accessibleAltWebsite = '';
            const best = pickBestMapsPlaceMatch(places, fallbackQuery, undefined, undefined);
            if (best?.website && isSafePublicUrl(best.website)) {
              addFb(best.website, best.name || fallbackQuery, 'High', 'Official Business Website (Google Maps Registry)');
              accessibleAltWebsite = best.website;
            }
            for (const soc of best?.socialLinks || []) {
              addFb(soc.url, `${best?.name || fallbackQuery} (${soc.platform})`, 'Medium', 'Verified Business Profile');
            }
            if (best?.placeId) {
              addFb(
                `https://www.google.com/maps/place/?q=place_id:${encodeURIComponent(best.placeId)}`,
                `${best.name || fallbackQuery} — Google Maps`,
                'High',
                'Verified Google Maps Business Profile'
              );
            }

            if (accessibleAltWebsite && isSafePublicUrl(accessibleAltWebsite)) {
              try {
                const altHost = new URL(accessibleAltWebsite).hostname;
                if (altHost !== parsedUrl.hostname && (await resolvePublicTargetIp(altHost))) {
                  const altPage = await fetchSafePublicHtmlPage(accessibleAltWebsite, browserHeaders, 15000);
                  if (altPage.ok && altPage.status >= 200 && altPage.status < 400 && altPage.html) {
                    const altExt = extractBusinessLinksFromHtml(altPage.html, altPage.finalUrl, {
                      includeSubcategories,
                      includeExternalCardSites: true,
                    });
                    for (const it of altExt.items) {
                      addFb(it.profileUrl, it.businessName, it.confidenceLevel, `${it.detectionMethod} (via ${altHost})`);
                    }
                  }
                }
              } catch {
                // ignore alt site crawl error
              }
            }

            if (fallbackItems.length > 0) {
              res.json({
                ok: true,
                failed: false,
                pageUrl: finalUrl,
                reason: `Origin URL returned Cloudflare/HTTP ${resp.status} protection; resolved ${fallbackItems.length} verified public business links via Google Business Registry & accessible official domain.`,
                items: fallbackItems,
                totalDiscovered: fallbackItems.length,
                excludedCount: 0,
                nextPaginationUrls: [],
                subcategoryUrls: [],
              });
              return;
            }
          } catch {
            // fall through to standard restricted response
          }
        }

        res.json({
          ok: false,
          failed: true,
          pageUrl: finalUrl,
          reason:
            resp.status === 401 || resp.status === 403
              ? `Access restricted (HTTP ${resp.status}). Anti-bot/Cloudflare protection prevented direct fetch — try opening in the Chrome Extension which captures live browser tabs.`
              : 'Target page requires CAPTCHA or Cloudflare verification (not bypassed).',
          items: [],
          totalDiscovered: 0,
          excludedCount: 0,
          nextPaginationUrls: [],
          subcategoryUrls: [],
        });
        return;
      }

      if (resp.status === 429) {
        res.json({
          ok: false,
          failed: true,
          pageUrl: finalUrl,
          reason: 'Rate limited by target directory (HTTP 429). Retry later.',
          items: [],
          totalDiscovered: 0,
          excludedCount: 0,
          nextPaginationUrls: [],
          subcategoryUrls: [],
        });
        return;
      }

      if (!resp.ok) {
        res.json({
          ok: false,
          failed: true,
          pageUrl: finalUrl,
          reason: `Directory page returned HTTP ${resp.status}.`,
          items: [],
          totalDiscovered: 0,
          excludedCount: 0,
          nextPaginationUrls: [],
          subcategoryUrls: [],
        });
        return;
      }

      const ct = resp.headers.get('content-type') || '';
      if (ct && !ct.includes('text/html') && !ct.includes('application/xhtml')) {
        res.json({
          ok: false,
          failed: true,
          pageUrl: finalUrl,
          reason: `Non-HTML content type (${ct}). Provide an HTML directory or listing page.`,
          items: [],
          totalDiscovered: 0,
          excludedCount: 0,
          nextPaginationUrls: [],
          subcategoryUrls: [],
        });
        return;
      }

      const extracted = extractBusinessLinksFromHtml(rawHtml, finalUrl, {
        includeSubcategories,
        includeExternalCardSites,
      });
      res.json(extracted);
    } catch (err) {
      res.status(500).json({
        ok: false,
        failed: true,
        pageUrl: String(req.body?.url || ''),
        reason: err instanceof Error ? err.message : 'Network error analyzing listing page.',
      });
    }
  });

  app.post('/api/advanced-email-research', async (req, res) => {
    const mode = String(req.body?.mode || 'fetch').trim();
    if (mode === 'search') {
      const query = String(req.body?.query || '').trim();
      if (!query || query.length > 250) {
        res.status(400).json({ ok: false, error: 'Valid search query is required.' });
        return;
      }
      const hits: Array<{ title: string; url: string; snippet: string }> = [];
      const seen = new Set<string>();
      const appendHits = (list: Array<{ title: string; url: string; snippet: string }>) => {
        for (const h of list) {
          if (!h?.url || !isSafePublicUrl(h.url) || seen.has(h.url)) continue;
          seen.add(h.url);
          hits.push({ title: h.title || '', url: h.url, snippet: h.snippet || '' });
        }
      };
      try {
        const ddgResp = await fetchTimed(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {}, 8000);
        if (ddgResp.ok) appendHits(parseDuckDuckGoHits(await ddgResp.text()).slice(0, 8));
      } catch {
        // ignore search fallback error
      }
      if (hits.length < 5) {
        try {
          const bingResp = await fetchTimed(`https://www.bing.com/search?q=${encodeURIComponent(query)}&count=10`, {}, 8000);
          if (bingResp.ok) appendHits(parseBingSerpHits(await bingResp.text()).slice(0, 8));
        } catch {
          // ignore search fallback error
        }
      }
      res.json({ ok: true, hits: hits.slice(0, 10) });
      return;
    }

    const rawUrl = normalizePublicUrlInput(String(req.body?.url || ''));
    if (!isSafePublicUrl(rawUrl)) {
      res.status(400).json({ ok: false, restricted: true, error: 'Valid public http/https URL required.' });
      return;
    }

    try {
      const parsed = new URL(rawUrl);
      const resolvedIp = await resolvePublicTargetIp(parsed.hostname);
      if (!resolvedIp) {
        res.status(400).json({ ok: false, restricted: true, error: 'Target host did not resolve to a public IP address.' });
        return;
      }

      // Check robots.txt first
      let disallowedPaths: string[] = [];
      try {
        const robotsResp = await fetchTimed(`${parsed.origin}/robots.txt`, { headers: { 'User-Agent': 'BikashResearchToolkit/1.0' } }, 4000);
        if (robotsResp.ok) {
          const lines = (await robotsResp.text()).split(/\r?\n/);
          let inWildcard = false;
          for (const rawLine of lines) {
            const line = rawLine.split('#')[0].trim();
            if (!line) continue;
            const ua = line.match(/^user-agent:\s*(.+)$/i);
            if (ua) {
              inWildcard = ua[1].trim() === '*';
              continue;
            }
            if (inWildcard) {
              const dis = line.match(/^disallow:\s*(.*)$/i);
              if (dis && dis[1].trim()) disallowedPaths.push(dis[1].trim());
            }
          }
        }
      } catch {
        disallowedPaths = [];
      }

      const pathName = parsed.pathname || '/';
      const blockedByRobots = disallowedPaths.some((rule) => {
        if (rule === '/') return true;
        const prefix = rule.replace(/\*.*$/, '');
        return Boolean(prefix && pathName.startsWith(prefix));
      });
      if (blockedByRobots) {
        res.json({ ok: false, restricted: true, error: 'Disallowed by robots.txt' });
        return;
      }

      const resp = await fetchTimed(rawUrl, { method: 'GET', redirect: 'follow' }, 10000);
      const finalUrl = resp.url || rawUrl;
      if (!isSafePublicUrl(finalUrl)) {
        res.json({ ok: false, restricted: true, error: 'Redirected to unsafe target URL.' });
        return;
      }
      if (resp.status === 401 || resp.status === 403 || resp.status === 429 || resp.status === 451) {
        res.json({ ok: false, restricted: true, error: `Access restricted (HTTP ${resp.status})` });
        return;
      }
      const ct = resp.headers.get('content-type') || '';
      if (ct && !ct.includes('text/html') && !ct.includes('text/plain') && !ct.includes('application/xhtml') && !ct.includes('json')) {
        res.json({ ok: false, restricted: true, error: `Unsupported content type (${ct})` });
        return;
      }
      const html = (await resp.text()).slice(0, 600000);
      res.json({ ok: true, status: resp.status, finalUrl, html });
    } catch (err) {
      res.json({ ok: false, error: err instanceof Error ? err.message : 'Unable to fetch webpage' });
    }
  });

  const AI_MODE_MODEL = 'gemini-4-hydrogen';
  const AI_MODE_FALLBACK_MODEL = 'gemini-3.5-flash-lite';
  let aiModeGroundingCooldownUntil = 0;

  const sleepMs = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  const withTimeoutRace = <T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> =>
    Promise.race([
      promise,
      new Promise<T>((_resolve, reject) =>
        setTimeout(() => reject(new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s`)), timeoutMs)
      ),
    ]);

  const parseGeminiErrorInfo = (err: unknown): { status: number; code: string; message: string } => {
    const rawMsg = err instanceof Error ? err.message : String(err || 'Google Gemini AI execution failed.');
    const obj = err as { status?: number; code?: number | string } | null;
    let status = typeof obj?.status === 'number' && obj.status >= 400 && obj.status < 600 ? obj.status : 0;
    let code = typeof obj?.code === 'string' ? obj.code : '';
    let message = rawMsg;

    const jsonStart = rawMsg.indexOf('{');
    if (jsonStart >= 0) {
      try {
        const parsed = JSON.parse(rawMsg.slice(jsonStart)) as {
          error?: { code?: number; message?: string; status?: string };
        };
        if (parsed?.error) {
          if (!status && typeof parsed.error.code === 'number') status = parsed.error.code;
          if (!code && parsed.error.status) code = String(parsed.error.status);
          if (parsed.error.message) message = String(parsed.error.message);
        }
      } catch {
        // keep rawMsg
      }
    }

    if (status === 429 || code === 'RESOURCE_EXHAUSTED' || /quota|rate limit|resource_exhausted/i.test(rawMsg)) {
      return {
        status: 429,
        code: 'RESOURCE_EXHAUSTED',
        message:
          'Google Gemini API quota exceeded (429 RESOURCE_EXHAUSTED). Please wait a moment and try again, or verify your billing-enabled API key in Settings > Secrets.',
      };
    }
    if (status === 403 || code === 'PERMISSION_DENIED' || /permission_denied|api_key_invalid/i.test(rawMsg)) {
      return {
        status: status || 403,
        code: code || 'PERMISSION_DENIED',
        message:
          'Google Gemini API key lacks permission or is invalid. Please check GEMINI_API_KEY in Settings > Secrets.',
      };
    }
    return {
      status: status >= 400 && status < 600 ? status : 500,
      code: code || 'AI_ERROR',
      message: message.replace(/\s+/g, ' ').trim().slice(0, 420),
    };
  };

  const withGeminiRetry = async <T>(fn: () => Promise<T>): Promise<T> => {
    try {
      return await fn();
    } catch (err) {
      const info = parseGeminiErrorInfo(err);
      if (info.status === 503 || info.status === 502) {
        await sleepMs(900);
        return await fn();
      }
      throw err;
    }
  };

  const stripHtmlToReadableText = (html: string, maxLen = 2400): string =>
    decodeHtmlText(
      String(html || '')
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
        .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
    )
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxLen);

  const fetchLiveWebSearchSnippets = async (
    query: string,
    limit = 8
  ): Promise<Array<{ title: string; url: string; snippet: string }>> => {
    const cleanQ = String(query || '').trim().slice(0, 220);
    if (!cleanQ) return [];
    const hits: Array<{ title: string; url: string; snippet: string }> = [];
    const seen = new Set<string>();
    const appendHits = (list: Array<{ title: string; url: string; snippet: string }>) => {
      for (const h of list) {
        const cleanUrl = String(h?.url || '').trim();
        if (!cleanUrl || !isSafePublicUrl(cleanUrl) || seen.has(cleanUrl)) continue;
        seen.add(cleanUrl);
        hits.push({
          title: String(h.title || extractRootHost(cleanUrl) || 'Web Result').trim(),
          url: cleanUrl,
          snippet: String(h.snippet || '').trim(),
        });
      }
    };
    const uaHeaders = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    };
    try {
      const ddgResp = await fetchTimed(
        `https://html.duckduckgo.com/html/?q=${encodeURIComponent(cleanQ)}`,
        { headers: uaHeaders },
        7000
      );
      if (ddgResp.ok) {
        appendHits(parseDuckDuckGoHits(await ddgResp.text()).slice(0, limit));
      }
    } catch {
      // ignore DDG fetch issue
    }
    if (hits.length < 4) {
      try {
        const bingResp = await fetchTimed(
          `https://www.bing.com/search?q=${encodeURIComponent(cleanQ)}&count=10`,
          { headers: uaHeaders },
          7000
        );
        if (bingResp.ok) {
          appendHits(parseBingSerpHits(await bingResp.text()).slice(0, limit));
        }
      } catch {
        // ignore Bing fetch issue
      }
    }
    return hits.slice(0, limit);
  };

  const crawlPublicSitePagesForAi = async (
    startUrl: string,
    maxPages = 4
  ): Promise<{ pages: Array<{ url: string; html: string }>; primaryFinalUrl: string }> => {
    const pages: Array<{ url: string; html: string }> = [];
    let primaryFinalUrl = startUrl;
    if (!startUrl || !isSafePublicUrl(startUrl)) return { pages, primaryFinalUrl };

    const crawlHeaders = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    };

    try {
      const firstRes = await fetchSafePublicHtmlPage(startUrl, crawlHeaders, 9000);
      if (!firstRes.ok || firstRes.status >= 400 || !firstRes.html) {
        return { pages, primaryFinalUrl };
      }
      if (
        /(?:<title>\s*Just a moment\.\.\.\s*<\/title>|cf-browser-verification|challenges\.cloudflare\.com|captcha-delivery)/i.test(
          firstRes.html
        ) &&
        firstRes.html.length < 45000
      ) {
        return { pages, primaryFinalUrl };
      }
      primaryFinalUrl = firstRes.finalUrl || startUrl;
      pages.push({ url: primaryFinalUrl, html: firstRes.html });

      if (maxPages > 1) {
        const origin = new URL(primaryFinalUrl).origin;
        const candidateSubUrls = new Set<string>(extractCrawlerCandidateLinks(firstRes.html, primaryFinalUrl));
        for (const sub of ['/about', '/about-us', '/team', '/leadership', '/company', '/contact', '/contact-us']) {
          candidateSubUrls.add(`${origin}${sub}`);
        }
        const extras = Array.from(candidateSubUrls)
          .filter((u) => u !== primaryFinalUrl && isSafePublicUrl(u))
          .slice(0, 6);

        const extraResults = await Promise.allSettled(
          extras.map((u) => fetchSafePublicHtmlPage(u, crawlHeaders, 6500))
        );
        for (const resItem of extraResults) {
          if (pages.length >= maxPages) break;
          if (resItem.status !== 'fulfilled') continue;
          const r = resItem.value;
          if (!r.ok || r.status >= 400 || !r.html) continue;
          const fUrl = r.finalUrl || '';
          if (fUrl && !pages.some((p) => p.url === fUrl)) {
            pages.push({ url: fUrl, html: r.html });
          }
        }
      }
    } catch {
      // keep whatever pages were gathered
    }
    return { pages, primaryFinalUrl };
  };

  interface LiveBusinessContextResult {
    contextText: string;
    sources: Array<{ title: string; url: string }>;
    resolvedWebsite: string;
    mapsPlaceUrl: string;
    deterministic: {
      companyName: string;
      firstName: string;
      lastName: string;
      jobTitle: string;
      personalEmail: string;
      personalLinkedIn: string;
      personalPhone: string;
      industry: string;
      email: string;
      phone: string;
      website: string;
      fullAddress: string;
      linkedinUrl: string;
      facebookUrl: string;
      instagramUrl: string;
      twitterXUrl: string;
      googleMapsUrl: string;
      hours: string;
      summary: string;
    };
  }

  const gatherBusinessCollectorLiveContext = async (query: string): Promise<LiveBusinessContextResult> => {
    const cleanVal = (v: string | undefined) => {
      const s = String(v || '').trim();
      return !s || /^not found$/i.test(s) ? '' : s;
    };
    const isGoogleMapsLink = /google\.[^/]+\/maps|maps\.app\.goo\.gl|goo\.gl\/maps/i.test(query);
    const trimmedQ = String(query || '').trim();
    const isBareEmail = /^[^\s@]+@([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/i.test(trimmedQ);
    const emailDomain = isBareEmail ? trimmedQ.split('@')[1].toLowerCase() : '';
    const isGenericEmailProvider =
      /^(gmail|googlemail|yahoo|ymail|outlook|hotmail|live|msn|icloud|me|mac|aol|proton|protonmail|zoho|gmx|yandex|mail)\.[a-z.]+$/i.test(
        emailDomain
      );
    const isPhoneQuery =
      !isBareEmail &&
      !isGoogleMapsLink &&
      !/https?:\/\//i.test(trimmedQ) &&
      /^\+?\d[\d\s().\-]{6,18}\d$/.test(trimmedQ);
    const looksLikeHttpUrl = /^https?:\/\//i.test(query);
    const crawlHeaders = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    };

    const collectedSources: Array<{ title: string; url: string }> = [];
    const contextSections: string[] = [];
    let resolvedWebsite =
      looksLikeHttpUrl && !isGoogleMapsLink
        ? query
        : emailDomain && !isGenericEmailProvider
          ? `https://${emailDomain}`
          : '';
    let mapsPlaceUrl = isGoogleMapsLink ? query : '';
    const mapsBox: { value: ReturnType<typeof pickBestMapsPlaceMatch> | null } = { value: null };
    let mapsExtractData: Awaited<ReturnType<typeof runBusinessExtractCore>> | null = null;
    const osmBox: { value: { name: string; address: string; phone: string; site: string } | null } = { value: null };
    let crawledPages: Array<{ url: string; html: string }> = [];
    let primaryFinalUrl = resolvedWebsite;
    let searchHits: Array<{ title: string; url: string; snippet: string }> = [];

    const lookupSlug: string = isGoogleMapsLink
      ? extractGoogleMapsQueryFromUrl(query)?.query || ''
      : looksLikeHttpUrl
        ? deriveBusinessNameSlugFromUrl(query) || extractRootHost(query)
        : emailDomain && !isGenericEmailProvider
          ? emailDomain
          : isPhoneQuery
            ? `"${trimmedQ}"`
            : query;

    if (isGoogleMapsLink) {
      try {
        mapsExtractData = await withTimeoutRace(
          runBusinessExtractCore(query, String(process.env.GOOGLE_MAPS_API_KEY || '').trim()),
          10000,
          'maps_extract'
        );
        mapsPlaceUrl = mapsExtractData.resolvedMapsUrl || query;
        const candidateSite =
          mapsExtractData.websiteToScan ||
          (mapsExtractData.result.fields.officialWebsite.found
            ? mapsExtractData.result.fields.officialWebsite.value
            : '');
        if (candidateSite && isSafePublicUrl(candidateSite)) {
          resolvedWebsite = candidateSite;
        }
      } catch {
        // continue with slug search + OSM
      }
    }

    const searchTasks: Promise<void>[] = [];
    if (lookupSlug) {
      searchTasks.push(
        (async () => {
          try {
            const places = await fetchGoogleMapsPlacesViaTbm(lookupSlug, crawlHeaders, 6500);
            const best = pickBestMapsPlaceMatch(places, lookupSlug, undefined, undefined);
            if (best) {
              mapsBox.value = best;
              if (!mapsPlaceUrl) {
                mapsPlaceUrl = best.placeId
                  ? `https://www.google.com/maps/place/?q=place_id:${encodeURIComponent(best.placeId)}`
                  : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(best.name || lookupSlug)}`;
              }
              if (!resolvedWebsite && best.website && isSafePublicUrl(best.website)) {
                resolvedWebsite = best.website;
              }
            }
          } catch {
            // ignore
          }
        })()
      );

      searchTasks.push(
        (async () => {
          try {
            const nUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(lookupSlug)}&format=json&addressdetails=1&extratags=1&limit=3`;
            const nRes = await fetchTimed(nUrl, { headers: { 'User-Agent': DISCOVERY_UA } }, 4500);
            if (nRes.ok) {
              const items = (await nRes.json()) as Array<{
                display_name?: string;
                name?: string;
                extratags?: Record<string, string>;
              }>;
              const matched = items[0];
              if (matched) {
                const web = matched.extratags?.website || matched.extratags?.['contact:website'] || '';
                const parsedOsm = {
                  name: matched.name || '',
                  address: sanitizePureAddress(matched.display_name || ''),
                  phone: matched.extratags?.phone || matched.extratags?.['contact:phone'] || '',
                  site: web && isSafePublicUrl(web) ? web : '',
                };
                osmBox.value = parsedOsm;
                if (!resolvedWebsite && parsedOsm.site) {
                  resolvedWebsite = parsedOsm.site;
                }
              }
            }
          } catch {
            // ignore
          }
        })()
      );

      searchTasks.push(
        (async () => {
          const searchQ = looksLikeHttpUrl
            ? `"${extractRootHost(query)}" (CEO OR founder OR leadership OR linkedin OR contact)`
            : `${query} official website address phone CEO founder`;
          searchHits = await fetchLiveWebSearchSnippets(searchQ, 8);
          if (!resolvedWebsite) {
            const firstOfficial = searchHits.find(
              (h) => !isDirectoryHost(extractRootHost(h.url)) && !isExcludedMapsWebsiteHost(extractRootHost(h.url))
            );
            if (firstOfficial) {
              try {
                resolvedWebsite = new URL(firstOfficial.url).origin;
              } catch {
                resolvedWebsite = firstOfficial.url;
              }
            }
          }
        })()
      );
    }

    if (resolvedWebsite) {
      searchTasks.push(
        (async () => {
          const resPages = await crawlPublicSitePagesForAi(resolvedWebsite, 4);
          crawledPages = resPages.pages;
          primaryFinalUrl = resPages.primaryFinalUrl || resolvedWebsite;
        })()
      );
    }

    await Promise.allSettled(searchTasks);

    // If website was resolved from Maps/Search during the first parallel pass, crawl it now
    if (resolvedWebsite && crawledPages.length === 0) {
      const resPages = await crawlPublicSitePagesForAi(resolvedWebsite, 4);
      crawledPages = resPages.pages;
      primaryFinalUrl = resPages.primaryFinalUrl || resolvedWebsite;
    }

    const report = parseBusinessCollectorFromPages(crawledPages, primaryFinalUrl || resolvedWebsite || '', []);
    const rf = report.fields;

    if (mapsExtractData?.result?.fields) {
      const mf = mapsExtractData.result.fields;
      if (!cleanVal(rf.companyName) && mf.companyName?.found) rf.companyName = mf.companyName.value;
      if (!cleanVal(rf.fullAddress) && mf.businessAddress?.found) rf.fullAddress = sanitizePureAddress(mf.businessAddress.value);
      if (!cleanVal(rf.phoneNumber) && mf.phoneNumber?.found) rf.phoneNumber = mf.phoneNumber.value;
      if (!cleanVal(rf.publicBusinessEmail) && mf.businessEmail?.found) rf.publicBusinessEmail = mf.businessEmail.value;
      if (!cleanVal(rf.personalEmail) && mf.professionalEmail?.found) rf.personalEmail = mf.professionalEmail.value;
      if (!cleanVal(rf.linkedInCompanyPage) && mf.businessLinkedIn?.found) rf.linkedInCompanyPage = mf.businessLinkedIn.value;
      if (!cleanVal(rf.personalLinkedIn) && mf.professionalLinkedIn?.found) rf.personalLinkedIn = mf.professionalLinkedIn.value;
      if (!cleanVal(rf.facebookPage) && mf.facebook?.found) rf.facebookPage = mf.facebook.value;
      if (!cleanVal(rf.instagramProfile) && mf.instagram?.found) rf.instagramProfile = mf.instagram.value;
      if (!cleanVal(rf.twitterXProfile) && mf.twitterX?.found) rf.twitterXProfile = mf.twitterX.value;
    }

    const mapsBestPlace = mapsBox.value;
    if (mapsBestPlace) {
      if (!cleanVal(rf.companyName) && mapsBestPlace.name) rf.companyName = mapsBestPlace.name;
      if (!cleanVal(rf.fullAddress) && mapsBestPlace.address) rf.fullAddress = sanitizePureAddress(mapsBestPlace.address);
      if (!cleanVal(rf.phoneNumber) && mapsBestPlace.phone) rf.phoneNumber = mapsBestPlace.phone;
    }
    const osmData = osmBox.value;
    if (osmData) {
      if (!cleanVal(rf.companyName) && osmData.name) rf.companyName = osmData.name;
      if (!cleanVal(rf.fullAddress) && osmData.address) rf.fullAddress = osmData.address;
      if (!cleanVal(rf.phoneNumber) && osmData.phone) rf.phoneNumber = osmData.phone;
    }

    const detWebsite = cleanVal(rf.officialWebsite) || resolvedWebsite;
    const detMaps = cleanVal(rf.googleMapsLocation) || mapsPlaceUrl;

    const deterministic = {
      companyName: cleanVal(rf.companyName),
      firstName: cleanVal(rf.firstName),
      lastName: cleanVal(rf.lastName),
      jobTitle: cleanVal(rf.jobTitle),
      personalEmail: cleanVal(rf.personalEmail),
      personalLinkedIn: cleanVal(rf.personalLinkedIn),
      personalPhone: cleanVal(rf.personalPhone),
      industry: cleanVal(rf.businessCategory),
      email: cleanVal(rf.publicBusinessEmail),
      phone: cleanVal(rf.phoneNumber),
      website: detWebsite,
      fullAddress: sanitizePureAddress(cleanVal(rf.fullAddress)) || cleanVal(rf.fullAddress),
      linkedinUrl: cleanVal(rf.linkedInCompanyPage),
      facebookUrl: cleanVal(rf.facebookPage),
      instagramUrl: cleanVal(rf.instagramProfile),
      twitterXUrl: cleanVal(rf.twitterXProfile),
      googleMapsUrl: detMaps,
      hours: cleanVal(rf.operatingHours),
      summary: cleanVal(rf.businessDescription),
    };

    const structuredLines = Object.entries(deterministic)
      .filter(([, val]) => Boolean(val))
      .map(([k, val]) => `- ${k}: ${val}`);
    if (structuredLines.length) {
      contextSections.push(`VERIFIED EXTRACTED SIGNALS:\n${structuredLines.join('\n')}`);
    }

    for (const page of crawledPages.slice(0, 4)) {
      collectedSources.push({ title: extractRootHost(page.url) || 'Website Page', url: page.url });
      const text = stripHtmlToReadableText(page.html, 1800);
      if (text) {
        contextSections.push(`CRAWLED PAGE (${page.url}):\n${text}`);
      }
    }

    if (searchHits.length) {
      for (const h of searchHits.slice(0, 6)) {
        collectedSources.push({ title: h.title || extractRootHost(h.url) || 'Web Result', url: h.url });
      }
      contextSections.push(
        `LIVE WEB SEARCH RESULTS:\n${searchHits
          .slice(0, 6)
          .map((h, i) => `${i + 1}. ${h.title} (${h.url}) — ${h.snippet}`)
          .join('\n')}`
      );
    }

    if (detMaps && isSafePublicUrl(detMaps)) {
      collectedSources.push({ title: 'Google Maps Listing', url: detMaps });
    }

    return {
      contextText: contextSections.join('\n\n').slice(0, 7500),
      sources: collectedSources,
      resolvedWebsite: detWebsite,
      mapsPlaceUrl: detMaps,
      deterministic,
    };
  };

  const parseJsonBlockFromText = <T = unknown>(rawText: string): T | null => {
    const txt = String(rawText || '').trim();
    if (!txt) return null;
    const fenced = txt.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    const candidate = fenced ? fenced[1].trim() : txt;
    try {
      return JSON.parse(candidate) as T;
    } catch {
      const objStart = candidate.indexOf('{');
      const objEnd = candidate.lastIndexOf('}');
      if (objStart >= 0 && objEnd > objStart) {
        try {
          return JSON.parse(candidate.slice(objStart, objEnd + 1)) as T;
        } catch {
          // continue to array fallback
        }
      }
      const arrStart = candidate.indexOf('[');
      const arrEnd = candidate.lastIndexOf(']');
      if (arrStart >= 0 && arrEnd > arrStart) {
        try {
          return JSON.parse(candidate.slice(arrStart, arrEnd + 1)) as T;
        } catch {
          return null;
        }
      }
      return null;
    }
  };

  const resolveCleanGroundedSources = async (
    rawItems: Array<{ title: string; url: string }>
  ): Promise<Array<{ title: string; url: string }>> => {
    const filtered: Array<{ title: string; url: string }> = [];
    const seenRaw = new Set<string>();
    for (const item of rawItems) {
      const uri = String(item?.url || '').trim();
      const title = String(item?.title || '').trim();
      if (!uri || !isSafePublicUrl(uri) || seenRaw.has(uri)) continue;
      seenRaw.add(uri);
      filtered.push({ title, url: uri });
    }
    const resolved: Array<{ title: string; url: string }> = [];
    const seenFinal = new Set<string>();
    await Promise.all(
      filtered.slice(0, 12).map(async (item) => {
        let finalUrl = item.url;
        if (/vertexaisearch\.cloud\.google\.com/i.test(finalUrl)) {
          try {
            const r = await fetchTimed(finalUrl, { method: 'HEAD', redirect: 'follow' }, 3500);
            if (r.url && isSafePublicUrl(r.url)) {
              finalUrl = r.url;
            }
          } catch {
            // keep best safe URL if unwrap fails
          }
        }
        if (!isSafePublicUrl(finalUrl) || /vertexaisearch\.cloud\.google\.com/i.test(finalUrl) || seenFinal.has(finalUrl)) {
          return;
        }
        seenFinal.add(finalUrl);
        resolved.push({ title: item.title || extractRootHost(finalUrl) || 'Source', url: finalUrl });
      })
    );
    return resolved;
  };

  const extractSourcesFromInteractionSteps = async (
    steps: unknown[] | undefined
  ): Promise<Array<{ title: string; url: string }>> => {
    const rawItems: Array<{ title: string; url: string }> = [];
    for (const rawStep of steps ?? []) {
      const step = rawStep as {
        type?: string;
        result?: Array<{ places?: Array<{ url?: string; name?: string }> }>;
        content?: Array<{
          type?: string;
          annotations?: Array<{ type?: string; url?: string; title?: string; name?: string }>;
        }>;
      };
      if (step?.type === 'google_maps_result') {
        for (const resItem of step.result ?? []) {
          for (const place of resItem.places ?? []) {
            if (place?.url) {
              rawItems.push({ title: String(place.name || 'Google Maps Place'), url: place.url });
            }
          }
        }
      } else if (step?.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block?.type === 'text') {
            for (const ann of block.annotations ?? []) {
              if (ann?.type === 'place_citation' && ann.url) {
                rawItems.push({ title: String(ann.name || 'Google Maps Place'), url: ann.url });
              } else if (ann?.type === 'url_citation' && ann.url) {
                rawItems.push({ title: String(ann.title || ''), url: ann.url });
              }
            }
          }
        }
      }
    }
    return resolveCleanGroundedSources(rawItems);
  };

  const runGeminiMapsGrounding = async (
    ai: GoogleGenAI,
    prompt: string
  ): Promise<{ text: string; sources: Array<{ title: string; url: string }> }> => {
    if (Date.now() < aiModeGroundingCooldownUntil) {
      return { text: '', sources: [] };
    }
    try {
      const interaction = await withTimeoutRace(
        withGeminiRetry(() =>
          ai.interactions.create({
            model: AI_MODE_MODEL,
            input: prompt,
            tools: [{ type: 'google_maps' }],
            store: false,
          })
        ),
        8500,
        'Google Maps grounding'
      );
      const sources = await extractSourcesFromInteractionSteps(interaction.steps);
      return {
        text: String(interaction.output_text || '').trim(),
        sources,
      };
    } catch (err) {
      const info = parseGeminiErrorInfo(err);
      if (info.status === 403) throw err;
      if (info.status === 429 || /timed out/i.test(info.message)) {
        aiModeGroundingCooldownUntil = Date.now() + 10 * 60 * 1000;
      }
      return { text: '', sources: [] };
    }
  };

  const extractFallbackSearchQueryFromPrompt = (prompt: string): string => {
    const targetMatch = prompt.match(/(?:Target input|Target website|Target|Niche \/ Industry):\s*(.+)/i);
    if (targetMatch?.[1]) return targetMatch[1].trim().slice(0, 140);
    const urlsMatch = prompt.match(/https?:\/\/[^\s"'<>]+/i);
    if (urlsMatch?.[0]) return urlsMatch[0].trim();
    return prompt
      .split(/\r?\n/)
      .find((l) => l.trim().length > 4 && !/you are|return only|json|never invent/i.test(l))
      ?.trim()
      .slice(0, 140) || '';
  };

  const runGeminiSearchJson = async <T = Record<string, unknown>>(
    ai: GoogleGenAI,
    prompt: string,
    options?: {
      useUrlContext?: boolean;
      fallbackQuery?: string;
      preFetchedContext?: string;
      preFetchedSources?: Array<{ title: string; url: string }>;
    }
  ): Promise<{
    data: T | null;
    rawText: string;
    sources: Array<{ title: string; url: string }>;
    modelUsed: string;
  }> => {
    const mergeUnique = (
      a: Array<{ title: string; url: string }>,
      b: Array<{ title: string; url: string }>
    ) => {
      const seen = new Set<string>();
      const out: Array<{ title: string; url: string }> = [];
      for (const item of [...a, ...b]) {
        if (!item?.url || seen.has(item.url)) continue;
        seen.add(item.url);
        out.push(item);
      }
      return out;
    };

    // 1. Try native Google Search Grounding when not in 429 cooldown
    if (Date.now() > aiModeGroundingCooldownUntil) {
      try {
        const tools: Array<{ type: 'google_search' } | { type: 'url_context' }> = options?.useUrlContext
          ? [{ type: 'url_context' }, { type: 'google_search' }]
          : [{ type: 'google_search' }];
        const interaction = await withTimeoutRace(
          withGeminiRetry(() =>
            ai.interactions.create({
              model: AI_MODE_MODEL,
              input: prompt,
              tools,
              store: false,
            })
          ),
          9000,
          'Google Search grounding'
        );
        const rawText = String(interaction.output_text || '').trim();
        const sources = await extractSourcesFromInteractionSteps(interaction.steps);
        return {
          data: parseJsonBlockFromText<T>(rawText),
          rawText,
          sources: mergeUnique(sources, options?.preFetchedSources || []),
          modelUsed: AI_MODE_MODEL,
        };
      } catch (err) {
        const info = parseGeminiErrorInfo(err);
        if (info.status === 403) throw err;
        if (info.status === 429 || /timed out/i.test(info.message)) {
          aiModeGroundingCooldownUntil = Date.now() + 10 * 60 * 1000;
        }
      }
    }

    // 2. Live Web Context + Gemini Interactions Synthesis (url_context / live crawl / DuckDuckGo + Bing)
    let liveContextText = String(options?.preFetchedContext || '').trim();
    let liveSources: Array<{ title: string; url: string }> = [...(options?.preFetchedSources || [])];

    if (!liveContextText) {
      const searchQ = (options?.fallbackQuery || extractFallbackSearchQueryFromPrompt(prompt)).trim();
      const snippets = searchQ ? await fetchLiveWebSearchSnippets(searchQ, 8) : [];
      const firstUrlMatch = searchQ.match(/https?:\/\/[^\s"'<>]+/i)?.[0] || snippets[0]?.url || '';
      let crawledSnippet = '';
      if (firstUrlMatch && isSafePublicUrl(firstUrlMatch)) {
        const crawled = await crawlPublicSitePagesForAi(firstUrlMatch, 2);
        for (const p of crawled.pages) {
          liveSources.push({ title: extractRootHost(p.url) || 'Web Page', url: p.url });
          crawledSnippet += `\nPAGE (${p.url}):\n${stripHtmlToReadableText(p.html, 1800)}`;
        }
      }
      if (snippets.length) {
        for (const h of snippets) {
          liveSources.push({ title: h.title, url: h.url });
        }
        liveContextText =
          `LIVE WEB SEARCH RESULTS:\n` +
          snippets.map((h, i) => `${i + 1}. ${h.title} (${h.url}) — ${h.snippet}`).join('\n') +
          crawledSnippet;
      } else if (crawledSnippet) {
        liveContextText = crawledSnippet;
      }
    }

    const enrichedPrompt = liveContextText
      ? `${prompt}\n\nREAL-TIME VERIFIED WEB & PAGE CONTEXT (extract strictly from these observed facts and any fetched URL context; never fabricate missing details):\n${liveContextText.slice(0, 8000)}`
      : prompt;

    const invokeModel = async (modelName: string, allowUrlContext: boolean, timeoutMs: number) => {
      const tools = allowUrlContext ? [{ type: 'url_context' as const }] : undefined;
      return withTimeoutRace(
        ai.interactions.create({
          model: modelName,
          input: enrichedPrompt,
          ...(tools ? { tools } : {}),
          store: false,
        }),
        timeoutMs,
        modelName
      );
    };

    let interaction;
    let modelUsed = AI_MODE_MODEL;
    try {
      interaction = await invokeModel(AI_MODE_MODEL, false, 11000);
    } catch (primaryErr) {
      const primaryInfo = parseGeminiErrorInfo(primaryErr);
      if (primaryInfo.status === 403) throw primaryErr;
      modelUsed = AI_MODE_FALLBACK_MODEL;
      try {
        interaction = await invokeModel(AI_MODE_FALLBACK_MODEL, Boolean(options?.useUrlContext), 14000);
      } catch (fallbackErr) {
        const fbInfo = parseGeminiErrorInfo(fallbackErr);
        if (fbInfo.status === 403 || !options?.useUrlContext) throw fallbackErr;
        interaction = await invokeModel(AI_MODE_FALLBACK_MODEL, false, 12000);
      }
    }

    const rawText = String(interaction.output_text || '').trim();
    const interactionSources = await extractSourcesFromInteractionSteps(interaction.steps);
    return {
      data: parseJsonBlockFromText<T>(rawText),
      rawText,
      sources: mergeUnique(interactionSources, liveSources),
      modelUsed,
    };
  };

  const mergeUniqueSources = (
    ...lists: Array<Array<{ title: string; url: string }>>
  ): Array<{ title: string; url: string }> => {
    const seen = new Set<string>();
    const out: Array<{ title: string; url: string }> = [];
    for (const list of lists) {
      for (const item of list) {
        if (!item?.url || seen.has(item.url)) continue;
        seen.add(item.url);
        out.push(item);
      }
    }
    return out;
  };

  app.get('/api/ai-mode/status', (_req, res) => {
    const ai = getServerGoogleGenAI();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      configured: Boolean(ai),
      model: AI_MODE_MODEL,
      fallbackModel: AI_MODE_FALLBACK_MODEL,
      capabilities: ['googleSearch', 'googleMaps', 'urlContext', 'liveWebCrawl'],
      supportedTools: [
        'business-info-extractor',
        'business-info-collector',
        'business-website-finder',
        'business-contact-research',
        'b2b-lead-enrichment',
        'linkedin-mail-hunter',
        'mail-hunter',
        'advanced-email-finder',
        'social-profile-organizer',
        'website-analyzer',
      ],
    });
  });

  app.post('/api/smart-tool-search', async (req, res) => {
    try {
      const query = String(req.body?.query || '').trim().slice(0, 320);
      const rawCatalog = Array.isArray(req.body?.catalog) ? req.body.catalog : [];
      if (!query) {
        return res.json({ ok: true, toolIds: [] });
      }
      const catalog = rawCatalog
        .filter((item: unknown) => item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string')
        .slice(0, 60)
        .map((item: { id: string; name?: string; category?: string; description?: string }) => ({
          id: String(item.id).trim(),
          name: String(item.name || '').trim().slice(0, 80),
          category: String(item.category || '').trim().slice(0, 50),
          description: String(item.description || '').trim().slice(0, 140),
        }));
      const validIds = new Set(catalog.map((c: { id: string }) => c.id));

      const ai = getServerGoogleGenAI();
      if (!ai || catalog.length === 0) {
        return res.json({ ok: true, toolIds: [], source: 'fallback' });
      }

      const catalogLines = catalog
        .map((c: { id: string; name: string; category: string; description: string }) => `${c.id} | ${c.name} [${c.category}] — ${c.description}`)
        .join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'You are a tool router. Given a user query (in English, Bengali, or Banglish) describing a task or problem, return ONLY the 1 to 6 most relevant tool IDs from the provided catalog in strict JSON {"toolIds": ["..."]}. Never invent IDs. Never include prose or explanations.',
        input: `CATALOG:\n${catalogLines}\n\nUSER QUERY:\n${query}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              toolIds: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: ['toolIds'],
          },
        },
        store: false,
      });

      const outText = String(interaction.output_text || '').trim();
      let parsedIds: string[] = [];
      try {
        const parsed = JSON.parse(outText);
        if (Array.isArray(parsed?.toolIds)) {
          parsedIds = parsed.toolIds
            .map((id: unknown) => String(id || '').trim())
            .filter((id: string) => validIds.has(id))
            .slice(0, 8);
        }
      } catch {
        parsedIds = [];
      }

      return res.json({ ok: true, toolIds: Array.from(new Set(parsedIds)), source: 'ai' });
    } catch {
      return res.json({ ok: true, toolIds: [], source: 'fallback' });
    }
  });

  const SERVER_SOCIAL_URL_REGEX =
    /https?(?::\/\/|:\\\/\\\/|:\\u002F\\u002F)(?:www\.|m\.|mobile\.|l\.|lm\.|open\.|chat\.|api\.)?(?:facebook\.com|fb\.com|fb\.me|linkedin\.com|lnkd\.in|instagram\.com|instagr\.am|youtube\.com|youtu\.be|tiktok\.com|x\.com|twitter\.com|pinterest\.com|pinterest\.co\.uk|pinterest\.ca|pin\.it|wa\.me|whatsapp\.com|t\.me|telegram\.me|telegram\.org|threads\.net|threads\.com|snapchat\.com|reddit\.com|github\.com|discord\.gg|discord\.com|medium\.com|twitch\.tv|vimeo\.com|behance\.net|dribbble\.com|bsky\.app|linktr\.ee|beacons\.ai|bio\.site|campsite\.bio|taplink\.cc|bio\.link|open\.spotify\.com|[a-z0-9-]+\.substack\.com)\/[^\s"'<>`\\)\]}]+/gi;

  const normalizeRawEscapedSocialUrl = (raw: string): string =>
    String(raw || '')
      .replace(/\\u002F/gi, '/')
      .replace(/\\\//g, '/')
      .replace(/&amp;/gi, '&')
      .replace(/[.,;:!?)'"\]]+$/, '')
      .trim();

  const SERVER_VENDOR_NOISE_HANDLES = new Set([
    'wix', 'wixsite', 'shopify', 'squarespace', 'webflow', 'wordpress', 'wordpressdotcom',
    'elementor', 'elegantthemes', 'envato', 'themeforest', 'woocommerce', 'yoast',
    'cookiebot', 'onetrust', 'hubspot', 'mailchimp', 'cloudflare', 'intercom',
    'zendesk', 'tawkto', 'crispchat', 'calendly', 'typeform', 'jotform',
    'getbootstrap', 'tailwindcss', 'fontawesome', 'addthis', 'sharethis', 'gravatar',
  ]);
  const SERVER_GENERIC_SEG_RE = /^\/(?:sharer(?:\.php)?|share|sharearticle|sharing|intent|pin\/create|dialog|plugins|login|signin|signup|register|recover|policies|privacy|legal|terms|tos|help|embed|iframe_api|accounts|submit|oauth|hashtag|explore|ads|business|developers|marketplace|sponsors|learning|pulse|howyoutubeworks|creators|directory|tr)(?:\/|$)/i;

  const extractSocialCandidatesFromTextOrHtml = (
    rawContent: string,
    pageUrl: string,
    defaultZone = 'HTML / Discovery',
    targetRootHost = ''
  ): Array<{ rawUrl: string; sourceZone: string; sourcePageUrl: string }> => {
    const out: Array<{ rawUrl: string; sourceZone: string; sourcePageUrl: string }> = [];
    const seen = new Set<string>();
    const cleanRoot = String(targetRootHost || '').toLowerCase().replace(/^www\./, '');
    const pushRaw = (cand: string, zone: string) => {
      const cleaned = normalizeRawEscapedSocialUrl(cand);
      if (!cleaned || cleaned.length > 350) return;
      if (/\.(?:js|css|png|jpg|jpeg|gif|svg|webp|ico|woff|woff2|ttf|eot|json|xml)(\?|$)/i.test(cleaned)) return;
      try {
        const u = new URL(cleaned);
        if (SERVER_GENERIC_SEG_RE.test(u.pathname || '/')) return;
        const segs = u.pathname.split('/').filter(Boolean).map((s) => s.replace(/^@/, '').toLowerCase());
        const handle =
          segs[0] === 'company' || segs[0] === 'in' || segs[0] === 'channel' || segs[0] === 'user' || segs[0] === 'c'
            ? segs[1] || ''
            : segs[0] || '';
        if (handle && SERVER_VENDOR_NOISE_HANDLES.has(handle) && (!cleanRoot || !cleanRoot.includes(handle.replace(/(?:site|dotcom|inc)$/, '')))) {
          return;
        }
      } catch {
        return;
      }
      if (!seen.has(cleaned)) {
        seen.add(cleaned);
        out.push({ rawUrl: cleaned, sourceZone: zone, sourcePageUrl: pageUrl });
      }
    };

    const text = String(rawContent || '');
    const twSiteMatch = text.match(/<meta[^>]+(?:name|property)=["']twitter:(?:site|creator)["'][^>]+content=["']@([A-Za-z0-9_]{1,30})["']/i);
    if (twSiteMatch?.[1]) {
      pushRaw(`https://x.com/${twSiteMatch[1]}`, 'Meta Tag');
    }

    const intentMatch = text.matchAll(/https?:\/\/(?:www\.)?(?:twitter\.com|x\.com)\/intent\/follow\?[^"'<>\s]*screen_name=([A-Za-z0-9_]{1,30})/gi);
    for (const m of intentMatch) {
      if (m[1]) pushRaw(`https://x.com/${m[1]}`, 'Follow Intent');
    }

    const fbPluginMatch = text.matchAll(/https?:\/\/(?:www\.)?facebook\.com\/plugins\/(?:page|like)\.php\?[^"'<>\s]*href=([^&"'<>\s]+)/gi);
    for (const m of fbPluginMatch) {
      if (m[1]) {
        try {
          pushRaw(decodeURIComponent(m[1]), 'Facebook Plugin');
        } catch {
          // ignore
        }
      }
    }

    const matches = text.matchAll(SERVER_SOCIAL_URL_REGEX);
    for (const m of matches) {
      if (m[0]) pushRaw(m[0], defaultZone);
    }
    return out;
  };

  const SOCIAL_PARKING_HOSTS = new Set([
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

  const isParkingOrRegistrarHost = (host: string): boolean => {
    const clean = String(host || '').toLowerCase().replace(/^www\./, '');
    if (!clean) return false;
    if (SOCIAL_PARKING_HOSTS.has(clean)) return true;
    for (const p of SOCIAL_PARKING_HOSTS) {
      if (clean.endsWith(`.${p}`)) return true;
    }
    return false;
  };

  const textMentionsExactHost = (text: string, host: string): boolean => {
    const cleanHost = String(host || '').toLowerCase().replace(/^www\./, '').trim();
    if (!cleanHost) return false;
    const escaped = cleanHost.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?:^|[^a-z0-9.-])(?:www\\.)?${escaped}(?:[^a-z0-9.-]|$)`, 'i').test(String(text || ''));
  };

  const discoverSocialProfilesLiveForTarget = async (rawTarget: string) => {
    const trimmed = String(rawTarget || '').trim();
    const looksLikeUrlOrDomain = /^(?:https?:\/\/)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d+)?(?:\/.*)?$/i.test(trimmed);
    const initialUrl = looksLikeUrlOrDomain ? normalizePublicUrlInput(trimmed) : '';
    const candidates: Array<{ rawUrl: string; sourceZone: string; sourcePageUrl: string }> = [];
    const internalLinks = new Set<string>();
    let resolvedWebsite = isSafePublicUrl(initialUrl) ? initialUrl : '';
    const rootHost = resolvedWebsite ? extractRootHost(resolvedWebsite) : '';
    const brandSlug = rootHost
      ? rootHost.replace(/\.(?:com|org|net|io|co|ai|app|dev|biz|info|us|uk|ca|au|de|fr)(?:\.[a-z]{2})?$/i, '').replace(/[^a-z0-9]+/gi, ' ').trim()
      : trimmed;

    const crawlHeaders = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
    };

    const tasks: Promise<void>[] = [];

    // 1) Wikidata Official Entity Social Links
    if (brandSlug) {
      tasks.push(
        (async () => {
          try {
            const wUrl = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(brandSlug)}&language=en&format=json&limit=4`;
            const wRes = await fetchTimed(wUrl, { headers: { 'User-Agent': DISCOVERY_UA } }, 5000);
            if (!wRes.ok) return;
            const wJson = (await wRes.json()) as { search?: Array<{ id?: string }> };
            const ids = (wJson.search || []).map((s) => s.id).filter(Boolean) as string[];
            if (!ids.length) return;
            const eUrl = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(ids.join('|'))}&props=claims&format=json`;
            const eRes = await fetchTimed(eUrl, { headers: { 'User-Agent': DISCOVERY_UA } }, 5000);
            if (!eRes.ok) return;
            const eJson = (await eRes.json()) as { entities?: Record<string, { claims?: Record<string, Array<{ mainsnak?: { datavalue?: { value?: unknown } } }>> }> };
            const propClaim = (claims: Record<string, Array<{ mainsnak?: { datavalue?: { value?: unknown } } }>> | undefined, pid: string) =>
              String(claims?.[pid]?.[0]?.mainsnak?.datavalue?.value || '').trim();

            for (const eid of ids) {
              const claims = eJson.entities?.[eid]?.claims;
              if (!claims) continue;
              const p856 = propClaim(claims, 'P856');
              if (rootHost && (!p856 || extractRootHost(p856) !== rootHost)) continue;
              if (!looksLikeUrlOrDomain && !resolvedWebsite && p856 && isSafePublicUrl(p856)) {
                resolvedWebsite = p856;
              }
              const srcPage = `https://www.wikidata.org/wiki/${eid}`;
              const pFb = propClaim(claims, 'P2013');
              const pTw = propClaim(claims, 'P2002');
              const pIg = propClaim(claims, 'P2003');
              const pLi = propClaim(claims, 'P4264');
              const pYt = propClaim(claims, 'P2397');
              const pTt = propClaim(claims, 'P7085');
              const pPin = propClaim(claims, 'P3836');
              const pGh = propClaim(claims, 'P2037');
              const pTh = propClaim(claims, 'P11892');
              const pBsky = propClaim(claims, 'P12361');
              if (pFb) candidates.push({ rawUrl: pFb.startsWith('http') ? pFb : `https://www.facebook.com/${pFb}`, sourceZone: 'Wikidata Verified', sourcePageUrl: srcPage });
              if (pTw) candidates.push({ rawUrl: pTw.startsWith('http') ? pTw : `https://x.com/${pTw.replace(/^@/, '')}`, sourceZone: 'Wikidata Verified', sourcePageUrl: srcPage });
              if (pIg) candidates.push({ rawUrl: pIg.startsWith('http') ? pIg : `https://www.instagram.com/${pIg.replace(/^@/, '')}`, sourceZone: 'Wikidata Verified', sourcePageUrl: srcPage });
              if (pLi) candidates.push({ rawUrl: pLi.startsWith('http') ? pLi : `https://www.linkedin.com/company/${pLi}`, sourceZone: 'Wikidata Verified', sourcePageUrl: srcPage });
              if (pYt) candidates.push({ rawUrl: pYt.startsWith('http') ? pYt : `https://www.youtube.com/channel/${pYt}`, sourceZone: 'Wikidata Verified', sourcePageUrl: srcPage });
              if (pTt) candidates.push({ rawUrl: pTt.startsWith('http') ? pTt : `https://www.tiktok.com/@${pTt.replace(/^@/, '')}`, sourceZone: 'Wikidata Verified', sourcePageUrl: srcPage });
              if (pPin) candidates.push({ rawUrl: pPin.startsWith('http') ? pPin : `https://www.pinterest.com/${pPin}`, sourceZone: 'Wikidata Verified', sourcePageUrl: srcPage });
              if (pGh) candidates.push({ rawUrl: pGh.startsWith('http') ? pGh : `https://github.com/${pGh}`, sourceZone: 'Wikidata Verified', sourcePageUrl: srcPage });
              if (pTh) candidates.push({ rawUrl: pTh.startsWith('http') ? pTh : `https://www.threads.net/@${pTh.replace(/^@/, '')}`, sourceZone: 'Wikidata Verified', sourcePageUrl: srcPage });
              if (pBsky) candidates.push({ rawUrl: pBsky.startsWith('http') ? pBsky : `https://bsky.app/profile/${pBsky}`, sourceZone: 'Wikidata Verified', sourcePageUrl: srcPage });
              if (pFb || pTw || pIg || pLi || pYt) break;
            }
          } catch {
            // ignore Wikidata error
          }
        })()
      );
    }

    // 2) Public Web Search Discovery (DuckDuckGo & Bing)
    tasks.push(
      (async () => {
        try {
          const queries = rootHost
            ? [
                `"${rootHost}" (site:linkedin.com OR site:facebook.com OR site:instagram.com OR site:youtube.com OR site:x.com OR site:twitter.com OR site:tiktok.com)`,
                `site:${rootHost}`,
              ]
            : [
                `"${trimmed}" (site:linkedin.com OR site:facebook.com OR site:instagram.com OR site:youtube.com OR site:x.com OR site:twitter.com OR site:tiktok.com)`,
                `"${trimmed}" official website`,
              ];
          const searchBatches = await Promise.all(queries.map((q) => fetchLiveWebSearchSnippets(q, 10)));
          for (const hits of searchBatches) {
            for (const h of hits) {
              const hHost = h.url ? extractRootHost(h.url) : '';
              if (hHost && isParkingOrRegistrarHost(hHost)) continue;

              if (rootHost) {
                if (hHost === rootHost) {
                  const extracted = extractSocialCandidatesFromTextOrHtml(`${h.url}\n${h.snippet}`, h.url, 'Web Search Fallback', rootHost);
                  candidates.push(...extracted);
                } else if (textMentionsExactHost(`${h.title || ''}\n${h.snippet || ''}`, rootHost)) {
                  const extracted = extractSocialCandidatesFromTextOrHtml(h.url, h.url, 'Web Search Fallback', rootHost);
                  candidates.push(...extracted);
                }
              } else {
                const extracted = extractSocialCandidatesFromTextOrHtml(`${h.url}\n${h.snippet}`, h.url, 'Web Search Fallback', brandSlug);
                candidates.push(...extracted);
                if (!looksLikeUrlOrDomain && !resolvedWebsite && h.url && isSafePublicUrl(h.url)) {
                  if (hHost && !isParkingOrRegistrarHost(hHost) && !/linkedin\.com|facebook\.com|instagram\.com|youtube\.com|twitter\.com|x\.com|tiktok\.com|wikipedia\.org|wikidata\.org|pinterest\.com|reddit\.com|github\.com|medium\.com/i.test(hHost)) {
                    try {
                      resolvedWebsite = new URL(h.url).origin;
                    } catch {
                      // ignore
                    }
                  }
                }
              }
            }
          }
        } catch {
          // ignore search error
        }
      })()
    );

    // 3) Alternate Host & High-Value Subpage / Sitemap Probing when domain is known
    if (resolvedWebsite) {
      tasks.push(
        (async () => {
          try {
            const parsed = new URL(resolvedWebsite);
            const altHost = parsed.hostname.startsWith('www.') ? parsed.hostname.slice(4) : `www.${parsed.hostname}`;
            const altOrigin = `${parsed.protocol}//${altHost}`;
            const probeUrls = [
              `${parsed.origin}/contact`,
              `${parsed.origin}/contact-us`,
              `${parsed.origin}/about`,
              `${parsed.origin}/about-us`,
              `${parsed.origin}/connect`,
              `${parsed.origin}/social`,
              `${altOrigin}/`,
              `${altOrigin}/contact`,
              `${altOrigin}/about`,
            ].filter((u) => isSafePublicUrl(u));

            const probeRes = await Promise.allSettled(
              probeUrls.map((u) => fetchSafePublicHtmlPage(u, crawlHeaders, 4500))
            );
            for (const pr of probeRes) {
              if (pr.status !== 'fulfilled' || !pr.value.ok || pr.value.status >= 400 || !pr.value.html) continue;
              const fUrl = pr.value.finalUrl;
              const fHost = extractRootHost(fUrl);
              if (isParkingOrRegistrarHost(fHost)) continue;
              if (rootHost && fHost !== rootHost) continue;
              internalLinks.add(fUrl);
              candidates.push(...extractSocialCandidatesFromTextOrHtml(pr.value.html, fUrl, 'Subpage / Alt-Host Probe', rootHost));
            }
          } catch {
            // ignore probe failure
          }
        })()
      );
    }

    await Promise.allSettled(tasks);

    // If a brand query just discovered an official website, crawl its homepage + contact/about right now too
    if (!looksLikeUrlOrDomain && resolvedWebsite && isSafePublicUrl(resolvedWebsite)) {
      const resolvedRoot = extractRootHost(resolvedWebsite);
      if (!isParkingOrRegistrarHost(resolvedRoot)) {
        try {
          const crawled = await crawlPublicSitePagesForAi(resolvedWebsite, 3);
          for (const p of crawled.pages) {
            const pRoot = extractRootHost(p.url);
            if (isParkingOrRegistrarHost(pRoot) || (resolvedRoot && pRoot !== resolvedRoot)) continue;
            internalLinks.add(p.url);
            candidates.push(...extractSocialCandidatesFromTextOrHtml(p.html, p.url, 'Discovered Official Website', resolvedRoot));
          }
        } catch {
          // ignore crawl error
        }
      }
    }

    const dedupedMap = new Map<string, { rawUrl: string; sourceZone: string; sourcePageUrl: string }>();
    for (const c of candidates) {
      if (!dedupedMap.has(c.rawUrl)) dedupedMap.set(c.rawUrl, c);
    }

    return {
      resolvedWebsite,
      internalLinks: Array.from(internalLinks).slice(0, 20),
      candidates: Array.from(dedupedMap.values()).slice(0, 80),
    };
  };

  app.post('/api/social-discover-fallback', async (req, res) => {
    const rawTarget = String(req.body?.target || '').trim();
    if (!rawTarget) {
      res.status(400).json({ ok: false, error: 'Provide a website URL, domain, or brand name.' });
      return;
    }
    try {
      const data = await discoverSocialProfilesLiveForTarget(rawTarget);
      res.json({ ok: true, ...data });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Discovery fallback failed',
        candidates: [],
        internalLinks: [],
      });
    }
  });

  // Review Finder — Public, legal, zero-API-key Yelp & BBB research endpoint
  const rfDecodeEntities = (raw: string): string =>
    String(raw || '')
      .replace(/&amp;/gi, '&')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;|&#x27;/gi, "'")
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
      .replace(/\s+/g, ' ')
      .trim();

  const rfStripTags = (raw: string): string => rfDecodeEntities(String(raw || '').replace(/<[^>]+>/g, ' '));
  const rfNormTok = (raw: string): string =>
    String(raw || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const RF_STOP = new Set([
    'the', 'and', 'for', 'inc', 'llc', 'ltd', 'corp', 'company', 'co', 'of', 'in',
    'at', 'to', 'a', 'an', 'on', 'by', 'with', 'near', 'services', 'service', 'yelp', 'bbb',
  ]);
  const rfTokens = (raw: string): string[] =>
    rfNormTok(raw).split(' ').filter((t) => t.length >= 2 && !RF_STOP.has(t));

  const RF_SERVICE_RE =
    /\b(plumb\w*|roof\w*|locksmith\w*|clean\w*|maid|janitor\w*|hvac|heating|cooling|air\s*conditioning|electric\w*|handyman|auto\s*repair|mechanic\w*|automotive|towing|car\s*wash|auto\s*body|restaurant\w*|pizza|cafe|coffee|bakery|catering|dentist\w*|dental|doctor\w*|clinic\w*|chiropract\w*|medical|healthcare|real\s*estate|realtor\w*|property\s*management|pest\s*control|exterminator\w*|landscap\w*|lawn\s*care|tree\s*service|moving|movers|storage|paint\w*|flooring|carpet\w*|window\s*clean\w*|garage\s*door|appliance\s*repair|solar|pool\s*service|salon|barber\w*|spa|veterinar\w*|vet|attorney\w*|lawyer\w*|law\s*firm|legal|accountant\w*|tax|insurance|repair|contractor\w*|retail|services?)\b/i;
  const RF_BIZ_ENTITY_RE = /\b(llc|inc|ltd|corp|co\.|bros|group|enterprises|holdings)\b|[&'#\d]/i;

  const rfDetectSearchMode = (
    queryText: string,
    category: string,
    explicitMode: string
  ): 'service' | 'business' => {
    if (explicitMode === 'service') return 'service';
    if (explicitMode === 'business') return 'business';
    const clean = String(queryText || '').trim();
    const cat = String(category || '').trim();
    if (!clean && cat && cat !== 'Any Category') return 'service';
    if (RF_BIZ_ENTITY_RE.test(clean)) return 'business';
    const toks = clean.split(/\s+/).filter(Boolean);
    if (toks.length <= 4 && (RF_SERVICE_RE.test(clean) || (cat && cat !== 'Any Category' && cat.toLowerCase() === clean.toLowerCase()))) {
      return 'service';
    }
    return 'business';
  };

  const rfMatchIdentity = (
    targetName: string,
    targetLoc: string,
    candName: string,
    candLoc: string,
    candUrl = ''
  ): { matchType: 'exact' | 'similar'; matchReason: string } => {
    const tName = rfTokens(targetName);
    const cName = rfNormTok(candName);
    const cUrl = rfNormTok(candUrl.replace(/\/biz\//i, ' ').replace(/-/g, ' '));
    const tLoc = rfTokens(targetLoc);
    const cLoc = rfNormTok(`${candLoc} ${candUrl}`);
    const nameHits = tName.filter((t) => cName.includes(t) || cUrl.includes(t)).length;
    const ratio = tName.length > 0 ? nameHits / tName.length : 0;
    const phrase = rfNormTok(targetName);
    const hasPhrase = phrase.length >= 2 && (cName.includes(phrase) || cUrl.includes(phrase));
    const locOk = tLoc.length === 0 || tLoc.some((t) => cLoc.includes(t));
    if ((hasPhrase || ratio >= 0.75) && locOk) {
      return {
        matchType: 'exact',
        matchReason: hasPhrase ? (tLoc.length > 0 ? 'Exact name & location match' : 'Exact business name match') : 'Strong name token & location match',
      };
    }
    return {
      matchType: 'similar',
      matchReason: ratio > 0 ? 'Partial name match — verify separately' : 'Related/nearby business — not exact match',
    };
  };

  const rfIsAllowedHost = (rawUrl: string): boolean => {
    if (!isSafePublicUrl(rawUrl)) return false;
    try {
      const u = new URL(rawUrl);
      const h = u.hostname.toLowerCase();
      return (
        h === 'html.duckduckgo.com' ||
        h === 'yelp.com' ||
        h === 'www.yelp.com' ||
        h === 'm.yelp.com' ||
        h === 'bbb.org' ||
        h === 'www.bbb.org'
      );
    } catch {
      return false;
    }
  };

  const rfFetchBounded = async (targetUrl: string, maxBytes = 350 * 1024, timeoutMs = 8000) => {
    if (!rfIsAllowedHost(targetUrl)) {
      return { ok: false, status: 400, restricted: false, html: '' };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetch(targetUrl, {
        method: 'GET',
        redirect: 'follow',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        signal: controller.signal,
      });
      if (!rfIsAllowedHost(resp.url || targetUrl)) {
        try { await resp.body?.cancel?.(); } catch { /* ignore */ }
        return { ok: false, status: 400, restricted: false, html: '' };
      }
      const reader = resp.body?.getReader?.();
      let html = '';
      if (reader) {
        const decoder = new TextDecoder('utf-8', { fatal: false });
        let bytes = 0;
        while (bytes < maxBytes) {
          const chunk = await reader.read();
          if (chunk.done) break;
          bytes += chunk.value.byteLength;
          html += decoder.decode(chunk.value, { stream: true });
        }
        try { await reader.cancel(); } catch { /* ignore */ }
      } else {
        html = (await resp.text()).slice(0, maxBytes);
      }
      const sample = html.slice(0, 20000);
      const restricted =
        resp.status === 401 ||
        resp.status === 403 ||
        resp.status === 429 ||
        resp.status === 503 ||
        (/captcha|cf-browser-verification|challenges\.cloudflare\.com|datadome|just a moment\.\.\.|verify you are human|unusual traffic|access denied|px-captcha/i.test(sample) && html.length < 75000);
      return { ok: true, status: resp.status, restricted, html: restricted ? '' : html };
    } catch {
      return { ok: false, status: 0, restricted: false, html: '' };
    } finally {
      clearTimeout(timer);
    }
  };

  const rfExtractUrlsFromDdg = (html: string, platform: 'yelp' | 'bbb', maxUrls = 5): string[] => {
    const out: string[] = [];
    const seen = new Set<string>();
    const pushUrl = (raw: string) => {
      try {
        const u = new URL(raw);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') return;
        const h = u.hostname.toLowerCase();
        if (platform === 'yelp') {
          if (!(h === 'yelp.com' || h.endsWith('.yelp.com')) || !/^\/biz\/[^/]+/i.test(u.pathname)) return;
          const clean = `${u.origin}${u.pathname.replace(/\/+$/, '')}`;
          if (seen.has(clean.toLowerCase())) return;
          seen.add(clean.toLowerCase());
          out.push(clean);
        } else {
          if (!(h === 'bbb.org' || h === 'www.bbb.org') || !/\/profile\//i.test(u.pathname)) return;
          const clean = `${u.origin}${u.pathname.replace(/\/+$/, '').replace(/\/(customer-reviews|complaints|details)$/i, '')}`;
          if (seen.has(clean.toLowerCase())) return;
          seen.add(clean.toLowerCase());
          out.push(clean);
        }
      } catch { /* ignore */ }
    };
    const uddgRe = /uddg=([^&"'\s<>]+)/gi;
    let m: RegExpExecArray | null;
    while ((m = uddgRe.exec(html)) !== null && out.length < maxUrls) {
      try { pushUrl(decodeURIComponent(m[1])); } catch { /* ignore */ }
    }
    const directRe =
      platform === 'yelp'
        ? /https?:\/\/(?:www\.)?yelp\.com\/biz\/[a-z0-9-]+/gi
        : /https?:\/\/(?:www\.)?bbb\.org\/[a-z]{2}\/[a-z]{2}\/[^"'\s<>]*\/profile\/[^"'\s<>]+/gi;
    while ((m = directRe.exec(html)) !== null && out.length < maxUrls) {
      pushUrl(m[0]);
    }
    return out;
  };

  const RF_TOPICS: Array<{ topic: string; pattern: RegExp }> = [
    { topic: 'Customer Service', pattern: /\b(service|staff|rude|friendly|helpful|polite|attitude|manager|employee|reception)\b/i },
    { topic: 'Pricing & Billing', pattern: /\b(price|pricing|cost|expensive|cheap|overcharg|bill|billing|refund|fee|charge|quote|estimate)\b/i },
    { topic: 'Speed & Wait Time', pattern: /\b(slow|fast|quick|wait|delay|late|on time|prompt|hours|forever|minutes)\b/i },
    { topic: 'Quality & Workmanship', pattern: /\b(quality|clean|dirty|great|excellent|terrible|worst|best|broken|fix|fixed|work|product|food|coffee)\b/i },
    { topic: 'Communication', pattern: /\b(call|phone|email|response|respond|reply|communication|update|answer|ghost)\b/i },
    { topic: 'Trust & Honesty', pattern: /\b(scam|honest|trust|warranty|contract|promise|cancel|fraud|professional|reliable)\b/i },
    { topic: 'Scheduling & Arrival', pattern: /\b(appointment|schedule|book|reschedule|show up|arrive|missed|dispatch)\b/i },
  ];
  const rfTagTopics = (text: string): string[] =>
    text ? RF_TOPICS.filter((r) => r.pattern.test(text)).map((r) => r.topic).slice(0, 4) : [];

  app.post('/api/review-finder/search', async (req, res) => {
    const rawBusinessName = String(req.body?.businessName || '').trim().slice(0, 180);
    const location = String(req.body?.location || '').trim().slice(0, 140);
    const category = String(req.body?.category || 'Any Category').trim().slice(0, 80);
    const searchModeRaw = String(req.body?.searchMode || 'auto').trim().toLowerCase();
    const searchMode = (searchModeRaw === 'service' || searchModeRaw === 'business' ? searchModeRaw : 'auto') as 'auto' | 'service' | 'business';

    const businessName = rawBusinessName || (category && category !== 'Any Category' ? category : '');
    if (!businessName) {
      res.status(400).json({ ok: false, error: 'Please enter a service name, business name, or select a category.' });
      return;
    }

    const resolvedMode = rfDetectSearchMode(rawBusinessName, category, searchMode);
    const serviceTerm =
      category && category !== 'Any Category' && !rawBusinessName.toLowerCase().includes(category.toLowerCase())
        ? `${rawBusinessName} ${category}`.trim()
        : businessName;

    const rawRatings = Array.isArray(req.body?.ratings) ? req.body.ratings : [1, 5];
    const ratings: Array<1 | 5> = [];
    if (rawRatings.includes(1) || rawRatings.includes('1')) ratings.push(1);
    if (rawRatings.includes(5) || rawRatings.includes('5')) ratings.push(5);
    if (ratings.length === 0) ratings.push(1, 5);
    const rawSources = Array.isArray(req.body?.sources) ? req.body.sources : ['yelp', 'bbb'];
    const sources: Array<'yelp' | 'bbb'> = [];
    if (rawSources.includes('yelp')) sources.push('yelp');
    if (rawSources.includes('bbb')) sources.push('bbb');
    if (sources.length === 0) {
      res.status(400).json({ ok: false, error: 'Select at least one source (Yelp or BBB).' });
      return;
    }
    const includeSimilarFallback = req.body?.includeSimilarFallback !== false;

    const allRecords: Array<Record<string, unknown>> = [];
    const sourceStates: Record<'yelp' | 'bbb', Record<string, unknown>> = {
      yelp: { platform: 'yelp', status: 'skipped', message: 'Not selected', exactCount: 0, similarCount: 0, discoveredUrls: [] },
      bbb: { platform: 'bbb', status: 'skipped', message: 'Not selected', exactCount: 0, similarCount: 0, discoveredUrls: [] },
    };

    const discoveredServiceBusinesses: Array<{ name: string; location: string; category: string }> = [];

    const parseSlug = (u: string) => {
      try {
        const slug = new URL(u).pathname.replace(/^\/biz\//i, '').split('/')[0] || '';
        return slug.split('-').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
      } catch {
        return businessName;
      }
    };

    const runBbb = async () => {
      if (!sources.includes('bbb')) return;
      const discovered: string[] = [];
      const recs: Array<Record<string, unknown>> = [];
      const seen = new Set<string>();

      const queryBbbApi = async (text: string, loc: string, latlng = '', country = 'USA') => {
        try {
          const params = new URLSearchParams();
          params.set('find_country', country);
          params.set('find_text', text);
          params.set('page', '1');
          params.set('touched', '1');
          if (loc) params.set('find_loc', loc);
          else if (latlng) params.set('find_latlng', latlng);
          const apiUrl = `https://www.bbb.org/api/search?${params.toString()}`;
          const r = await rfFetchBounded(apiUrl, 300 * 1024, 7500);
          if (!r.ok || !r.html) return [];
          const parsed = JSON.parse(r.html) as {
            results?: Array<{
              businessName?: string;
              address?: string;
              city?: string;
              state?: string;
              postalcode?: string;
              tobText?: string;
              rating?: string;
              bbbMember?: boolean;
              reportUrl?: string;
              categories?: Array<{ name?: string }>;
            }>;
          };
          return Array.isArray(parsed?.results) ? parsed.results : [];
        } catch {
          return [];
        }
      };

      try {
        // Primary: Official BBB Public Search JSON API (no API key needed)
        const searchText = resolvedMode === 'service' ? serviceTerm : businessName;
        let items = await queryBbbApi(searchText, location, location ? '' : '40.7128,-74.0060', 'USA');
        if (items.length === 0 && !location) {
          items = await queryBbbApi(searchText, '', '34.0522,-118.2437', 'USA');
        }
        if (items.length === 0 && !location) {
          items = await queryBbbApi(searchText, 'Toronto, ON', '', 'CAN');
        }

        for (const item of items.slice(0, 12)) {
          const reportPath = String(item.reportUrl || '').trim();
          if (!reportPath || !/\/profile\//i.test(reportPath)) continue;
          const cleanProfileUrl = `https://www.bbb.org${reportPath.startsWith('/') ? '' : '/'}${reportPath}`
            .replace(/\/+$/, '')
            .replace(/\/(customer-reviews|complaints|details)$/i, '');
          if (seen.has(cleanProfileUrl.toLowerCase())) continue;
          seen.add(cleanProfileUrl.toLowerCase());
          discovered.push(cleanProfileUrl);

          const bName = rfStripTags(String(item.businessName || '')) || businessName;
          const bLoc = [item.city, item.state].filter(Boolean).join(', ') || String(item.address || location || '');
          const bCat = String(item.tobText || item.categories?.[0]?.name || (category !== 'Any Category' ? category : '')).trim();
          const bbbRating = String(item.rating || '').trim();
          const bbbAccredited = Boolean(item.bbbMember);

          discoveredServiceBusinesses.push({ name: bName, location: bLoc, category: bCat });

          const matchRes =
            resolvedMode === 'service'
              ? {
                  matchType: 'category' as const,
                  matchReason: `Service category match (${bCat || searchText})`,
                }
              : rfMatchIdentity(businessName, location, bName, bLoc, cleanProfileUrl);

          const metaBits: string[] = [];
          if (bbbRating) metaBits.push(`BBB Grade: ${bbbRating}`);
          if (bbbAccredited) metaBits.push('BBB Accredited');
          if (bCat) metaBits.push(`Category: ${bCat}`);
          const metaPrefix = metaBits.length > 0 ? `${metaBits.join(' • ')}. ` : '';

          recs.push({
            id: `rf_b_${recs.length}_${Date.now().toString(36)}`,
            businessName: bName,
            businessLocation: bLoc,
            category: bCat,
            platform: 'bbb',
            rating: null,
            ratingBucket: 'unknown',
            reviewDate: '',
            reviewText: '',
            isExcerpt: false,
            matchType: matchRes.matchType,
            matchReason: matchRes.matchReason,
            sourceUrl: `${cleanProfileUrl}/customer-reviews`,
            collectionStatus: 'Source Link Only (BBB Policy)',
            limitationNote: `${metaPrefix}BBB restricts automated copying or republishing of review text. Open the official BBB Customer Reviews link to read 1★ & 5★ reviews directly.`,
            topics: [],
            oneStarCount: null,
            fiveStarCount: null,
            overallRating: null,
            totalReviewCount: null,
            bbbRating: bbbRating || undefined,
            bbbAccredited,
          });
        }

        // Secondary DDG fallback if BBB API had 0 matches
        if (recs.length === 0) {
          const qParts = resolvedMode === 'service' ? ['site:bbb.org', serviceTerm] : ['site:bbb.org', `"${businessName}"`];
          if (location) qParts.push(location);
          const searchRes = await rfFetchBounded(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(qParts.join(' '))}`);
          const urls = searchRes.ok && searchRes.html ? rfExtractUrlsFromDdg(searchRes.html, 'bbb', 5) : [];
          for (const profileUrl of urls) {
            if (seen.has(profileUrl.toLowerCase())) continue;
            seen.add(profileUrl.toLowerCase());
            discovered.push(profileUrl);
            const parts = (() => {
              try { return new URL(profileUrl).pathname.split('/').filter(Boolean); } catch { return []; }
            })();
            const slug = (parts[parts.length - 1] || '').replace(/-\d{4}-\d+$/i, '').replace(/-\d+$/i, '');
            const bName = slug.split('-').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ') || businessName;
            const bLoc = parts.length >= 4 && parts[0].length === 2 && parts[1].length === 2
              ? `${parts[2].split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')}, ${parts[1].toUpperCase()}`
              : location;
            const matchRes =
              resolvedMode === 'service'
                ? { matchType: 'category' as const, matchReason: `Service category match (${serviceTerm})` }
                : rfMatchIdentity(businessName, location, bName, bLoc, profileUrl);
            recs.push({
              id: `rf_bd_${recs.length}_${Date.now().toString(36)}`,
              businessName: bName,
              businessLocation: bLoc,
              category: category !== 'Any Category' ? category : '',
              platform: 'bbb',
              rating: null,
              ratingBucket: 'unknown',
              reviewDate: '',
              reviewText: '',
              isExcerpt: false,
              matchType: matchRes.matchType,
              matchReason: matchRes.matchReason,
              sourceUrl: `${profileUrl}/customer-reviews`,
              collectionStatus: 'Source Link Only (BBB Policy)',
              limitationNote: 'BBB restricts automated copying or republishing of review text. Open the official BBB Customer Reviews link directly.',
              topics: [],
              oneStarCount: null,
              fiveStarCount: null,
              overallRating: null,
              totalReviewCount: null,
            });
          }
        }

        const matchedCount = recs.filter((r) => r.matchType === 'exact' || r.matchType === 'category').length;
        const similarCount = recs.filter((r) => r.matchType === 'similar').length;
        sourceStates.bbb = {
          platform: 'bbb',
          status: recs.length === 0 ? 'not_found' : 'completed',
          message:
            recs.length === 0
              ? 'No matching public BBB business profile found.'
              : `Found ${matchedCount} ${resolvedMode === 'service' ? 'service-matched' : 'exact'}, ${similarCount} similar BBB link(s) (Source Link Only).`,
          exactCount: matchedCount,
          similarCount,
          discoveredUrls: discovered,
        };
        allRecords.push(...recs);
      } catch (err) {
        sourceStates.bbb = {
          platform: 'bbb',
          status: 'error',
          message: err instanceof Error ? err.message : 'BBB search failed.',
          exactCount: 0,
          similarCount: 0,
          discoveredUrls: discovered,
        };
      }
    };

    const runYelp = async () => {
      if (!sources.includes('yelp')) return;
      const discovered: string[] = [];
      const recs: Array<Record<string, unknown>> = [];
      const seen = new Set<string>();
      let restrictedSeen = false;

      try {
        // 1. Direct public Yelp search probe (works on residential/self-hosted servers; stops cleanly on 403)
        const directYelpSearchUrl = `https://www.yelp.com/search?find_desc=${encodeURIComponent(
          resolvedMode === 'service' ? serviceTerm : businessName
        )}&find_loc=${encodeURIComponent(location || 'New York, NY')}`;
        const directSearchRes = await rfFetchBounded(directYelpSearchUrl, 280 * 1024, 6500);
        const candidateBizUrls: string[] = [];
        if (directSearchRes.restricted) {
          restrictedSeen = true;
        } else if (directSearchRes.ok && directSearchRes.html) {
          for (const m of directSearchRes.html.matchAll(/href=["'](\/biz\/[a-z0-9-]+)(?:[?"'#]|$)/gi)) {
            const full = `https://www.yelp.com${m[1]}`;
            if (!candidateBizUrls.includes(full) && candidateBizUrls.length < 6) candidateBizUrls.push(full);
          }
        }

        // 2. Public DuckDuckGo HTML discovery if still need URLs
        if (candidateBizUrls.length === 0) {
          const qParts =
            resolvedMode === 'service'
              ? ['site:yelp.com/biz', serviceTerm]
              : ['site:yelp.com/biz', `"${businessName}"`];
          if (location) qParts.push(location);
          const ddgRes = await rfFetchBounded(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(qParts.join(' '))}`);
          if (ddgRes.ok && ddgRes.html) {
            for (const u of rfExtractUrlsFromDdg(ddgRes.html, 'yelp', 5)) {
              if (!candidateBizUrls.includes(u)) candidateBizUrls.push(u);
            }
          }
        }

        // 3. Direct fetch of accessible Yelp /biz/ pages (never bypasses anti-bot/403)
        for (const bizUrl of candidateBizUrls.slice(0, 5)) {
          if (seen.has(bizUrl.toLowerCase())) continue;
          seen.add(bizUrl.toLowerCase());
          discovered.push(bizUrl);
          const page = await rfFetchBounded(bizUrl);
          if (page.restricted) {
            restrictedSeen = true;
            const guess = parseSlug(bizUrl) || businessName;
            const matchRes =
              resolvedMode === 'service'
                ? { matchType: 'category' as const, matchReason: `Service category match (${serviceTerm})` }
                : rfMatchIdentity(businessName, location, guess, '', bizUrl);
            recs.push({
              id: `rf_y_${recs.length}_${Date.now().toString(36)}`,
              businessName: guess,
              businessLocation: location,
              category: category !== 'Any Category' ? category : '',
              platform: 'yelp',
              rating: null,
              ratingBucket: 'unknown',
              reviewDate: '',
              reviewText: '',
              isExcerpt: false,
              matchType: matchRes.matchType,
              matchReason: matchRes.matchReason,
              sourceUrl: bizUrl,
              collectionStatus: 'Access Restricted',
              limitationNote: 'Yelp restricted automated access (no bypass attempted). Open the Yelp link in your browser to inspect reviews.',
              topics: [],
              oneStarCount: null,
              fiveStarCount: null,
              overallRating: null,
              totalReviewCount: null,
            });
            break;
          }
          let bName = '';
          let bLoc = '';
          let overallRating: number | null = null;
          let totalReviewCount: number | null = null;
          const extracted: Array<{ ratingRaw: unknown; text: string; date: string }> = [];
          if (page.ok && page.html) {
            const ldRe = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
            let m: RegExpExecArray | null;
            const walk = (node: unknown) => {
              if (!node || typeof node !== 'object') return;
              if (Array.isArray(node)) { node.forEach(walk); return; }
              const n = node as Record<string, unknown>;
              if (!bName && typeof n.name === 'string') bName = rfDecodeEntities(n.name);
              if (!bLoc && n.address && typeof n.address === 'object') {
                const a = n.address as Record<string, unknown>;
                bLoc = [a.addressLocality, a.addressRegion, a.postalCode].filter(Boolean).join(', ');
              }
              if (n.aggregateRating && typeof n.aggregateRating === 'object') {
                const ag = n.aggregateRating as Record<string, unknown>;
                const rv = Number(ag.ratingValue);
                const rc = Number(ag.reviewCount);
                if (Number.isFinite(rv)) overallRating = rv;
                if (Number.isFinite(rc)) totalReviewCount = rc;
              }
              if (Array.isArray(n.review)) {
                for (const rev of n.review) {
                  if (!rev || typeof rev !== 'object') continue;
                  const rvObj = rev as Record<string, unknown>;
                  const rRating = (rvObj.reviewRating as Record<string, unknown> | undefined)?.ratingValue;
                  const desc = typeof rvObj.description === 'string' ? rvObj.description : typeof rvObj.reviewBody === 'string' ? rvObj.reviewBody : '';
                  const dt = typeof rvObj.datePublished === 'string' ? rvObj.datePublished.trim() : '';
                  if (desc || rRating !== undefined) {
                    extracted.push({ ratingRaw: rRating, text: rfDecodeEntities(desc), date: dt });
                  }
                }
              }
              if (n['@graph']) walk(n['@graph']);
            };
            while ((m = ldRe.exec(page.html)) !== null) {
              try { walk(JSON.parse(m[1].trim())); } catch { /* ignore */ }
            }
            if (!bName) {
              const tm = page.html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
              if (tm) bName = rfStripTags(tm[1]).replace(/\s*-\s*Yelp.*$/i, '').replace(/\s*-\s*Updated\s+\d{4}.*$/i, '').trim();
            }
          }
          bName = bName || parseSlug(bizUrl) || businessName;
          const matchRes =
            resolvedMode === 'service'
              ? { matchType: 'category' as const, matchReason: `Service category match (${serviceTerm})` }
              : rfMatchIdentity(businessName, location, bName, bLoc, bizUrl);
          const oneCount = extracted.length > 0 ? extracted.filter((x) => Math.abs(Number(x.ratingRaw) - 1) < 0.01).length : null;
          const fiveCount = extracted.length > 0 ? extracted.filter((x) => Math.abs(Number(x.ratingRaw) - 5) < 0.01).length : null;
          let added = 0;
          for (const rev of extracted) {
            const num = Number(rev.ratingRaw);
            const bucket = Math.abs(num - 1) < 0.01 ? '1' : Math.abs(num - 5) < 0.01 ? '5' : 'other';
            if ((bucket === '1' && !ratings.includes(1)) || (bucket === '5' && !ratings.includes(5)) || bucket === 'other') continue;
            const fullText = rev.text.length > 8000 ? `${rev.text.slice(0, 7997).trim()}...` : rev.text;
            const looksTruncated = rev.text.length > 8000 || rev.text.endsWith('...');
            recs.push({
              id: `rf_y_${recs.length}_${Date.now().toString(36)}`,
              businessName: bName,
              businessLocation: bLoc || location,
              category: category !== 'Any Category' ? category : '',
              platform: 'yelp',
              rating: num,
              ratingBucket: bucket,
              reviewDate: rev.date,
              reviewText: fullText,
              isExcerpt: looksTruncated,
              matchType: matchRes.matchType,
              matchReason: matchRes.matchReason,
              sourceUrl: bizUrl,
              collectionStatus: fullText ? (looksTruncated ? 'Excerpt Only' : 'Available') : 'No Accessible Excerpt',
              limitationNote: looksTruncated
                ? 'Public Yelp excerpt only — open the original link to read the complete review.'
                : 'Full publicly exposed Yelp review text — open the original link to browse additional reviews.',
              topics: rfTagTopics(fullText),
              oneStarCount: oneCount,
              fiveStarCount: fiveCount,
              overallRating,
              totalReviewCount,
            });
            added += 1;
          }
          if (added === 0) {
            recs.push({
              id: `rf_y_${recs.length}_${Date.now().toString(36)}`,
              businessName: bName,
              businessLocation: bLoc || location,
              category: category !== 'Any Category' ? category : '',
              platform: 'yelp',
              rating: null,
              ratingBucket: 'unknown',
              reviewDate: '',
              reviewText: '',
              isExcerpt: false,
              matchType: matchRes.matchType,
              matchReason: matchRes.matchReason,
              sourceUrl: bizUrl,
              collectionStatus: 'No Accessible Excerpt',
              limitationNote: 'Public Yelp business page located, but no matching 1★/5★ excerpt was exposed in accessible page metadata.',
              topics: [],
              oneStarCount: oneCount,
              fiveStarCount: fiveCount,
              overallRating,
              totalReviewCount,
            });
          }
        }

        // 4. Built-in Server Google Search Grounding (NO user API key required; graceful if unavailable/rate-limited)
        const hasRealYelpExcerpts = recs.some((r) => Boolean(r.reviewText));
        if (!hasRealYelpExcerpts) {
          const ai = getServerGoogleGenAI();
          if (ai) {
            try {
              const targetRatingsDesc = ratings.map((r) => `${r}-star`).join(' and ');
              const groundingPrompt =
                resolvedMode === 'service'
                  ? `Search public Yelp (yelp.com/biz) listings for "${serviceTerm}"${location ? ` in "${location}"` : ''}. Return up to 6 real businesses found on yelp.com/biz with ONLY real indexed ${targetRatingsDesc} review excerpts/ratings actually visible in Google Search results. Never invent quotes, dates, or counts.`
                  : `Search public Yelp (yelp.com/biz) pages for "${businessName}"${location ? ` in "${location}"` : ''}. Return real yelp.com/biz URLs and ONLY real indexed ${targetRatingsDesc} review excerpts actually shown in search results. Never fabricate anything.`;

              const interaction = await ai.interactions.create({
                model: 'gemini-helium',
                input: `${groundingPrompt}\nOutput a JSON array in \`\`\`json\`\`\` with fields: [{ "businessName": string, "businessLocation": string, "sourceUrl": string, "rating": 1 | 5 | null, "reviewDate": string, "reviewText": string }]. If no quote is directly visible, leave reviewText empty.`,
                tools: [{ type: 'google_search' }],
                store: false,
              });

              const citedUrls: Array<{ url: string; title: string }> = [];
              for (const step of interaction.steps ?? []) {
                if (step.type === 'model_output') {
                  for (const block of step.content ?? []) {
                    if (block.type === 'text') {
                      for (const ann of block.annotations ?? []) {
                        if (ann.type === 'url_citation' && ann.url && /yelp\.com\/biz\//i.test(ann.url)) {
                          citedUrls.push({ url: ann.url, title: ann.title || '' });
                        }
                      }
                    }
                  }
                }
              }

              const outTxt = interaction.output_text || '';
              const jsonMatch = outTxt.match(/```json\s*([\s\S]*?)```/i) || outTxt.match(/(\[[\s\S]*\])/);
              if (jsonMatch?.[1]) {
                try {
                  const arr = JSON.parse(jsonMatch[1].trim());
                  if (Array.isArray(arr)) {
                    for (const row of arr.slice(0, 8)) {
                      if (!row || typeof row !== 'object') continue;
                      const src = String((row as Record<string, unknown>).sourceUrl || '').trim();
                      if (!/yelp\.com\/biz\//i.test(src) || !isSafePublicUrl(src)) continue;
                      const cleanSrc = src.split('?')[0];
                      const rNum = Number((row as Record<string, unknown>).rating);
                      const bucket = rNum === 1 ? '1' : rNum === 5 ? '5' : 'unknown';
                      if ((bucket === '1' && !ratings.includes(1)) || (bucket === '5' && !ratings.includes(5))) continue;
                      const bName = String((row as Record<string, unknown>).businessName || '').trim() || parseSlug(cleanSrc);
                      const bLoc = String((row as Record<string, unknown>).businessLocation || location || '').trim();
                      const rText = String((row as Record<string, unknown>).reviewText || '').trim().slice(0, 4000);
                      const rDate = String((row as Record<string, unknown>).reviewDate || '').trim();
                      const matchRes =
                        resolvedMode === 'service'
                          ? { matchType: 'category' as const, matchReason: `Service category match (${serviceTerm})` }
                          : rfMatchIdentity(businessName, location, bName, bLoc, cleanSrc);
                      discovered.push(cleanSrc);
                      recs.push({
                        id: `rf_yg_${recs.length}_${Date.now().toString(36)}`,
                        businessName: bName,
                        businessLocation: bLoc,
                        category: category !== 'Any Category' ? category : '',
                        platform: 'yelp',
                        rating: bucket === '1' ? 1 : bucket === '5' ? 5 : null,
                        ratingBucket: bucket,
                        reviewDate: rDate,
                        reviewText: rText,
                        isExcerpt: Boolean(rText),
                        matchType: matchRes.matchType,
                        matchReason: matchRes.matchReason,
                        sourceUrl: cleanSrc,
                        collectionStatus: rText ? 'Excerpt Only' : 'No Accessible Excerpt',
                        limitationNote: 'Discovered via Google Search Grounding (indexed Yelp public snippet). Open original Yelp link for complete reviews.',
                        topics: rfTagTopics(rText),
                        oneStarCount: null,
                        fiveStarCount: null,
                        overallRating: null,
                        totalReviewCount: null,
                      });
                    }
                  }
                } catch {
                  // fall back to cited URLs below
                }
              }

              for (const cu of citedUrls.slice(0, 5)) {
                const cleanSrc = cu.url.split('?')[0];
                if (seen.has(cleanSrc.toLowerCase()) || recs.some((r) => String(r.sourceUrl).toLowerCase() === cleanSrc.toLowerCase())) continue;
                seen.add(cleanSrc.toLowerCase());
                discovered.push(cleanSrc);
                const bName = cu.title.replace(/\s*-\s*Yelp.*$/i, '').trim() || parseSlug(cleanSrc);
                const matchRes =
                  resolvedMode === 'service'
                    ? { matchType: 'category' as const, matchReason: `Service category match (${serviceTerm})` }
                    : rfMatchIdentity(businessName, location, bName, location, cleanSrc);
                recs.push({
                  id: `rf_yc_${recs.length}_${Date.now().toString(36)}`,
                  businessName: bName,
                  businessLocation: location,
                  category: category !== 'Any Category' ? category : '',
                  platform: 'yelp',
                  rating: null,
                  ratingBucket: 'unknown',
                  reviewDate: '',
                  reviewText: '',
                  isExcerpt: false,
                  matchType: matchRes.matchType,
                  matchReason: matchRes.matchReason,
                  sourceUrl: cleanSrc,
                  collectionStatus: 'No Accessible Excerpt',
                  limitationNote: 'Yelp business page verified in Google Search index. Open original Yelp link to inspect 1★ & 5★ reviews.',
                  topics: [],
                  oneStarCount: null,
                  fiveStarCount: null,
                  overallRating: null,
                  totalReviewCount: null,
                });
              }
            } catch {
              // Grounding optional — gracefully continue
            }
          }
        }

        // 5. If Yelp server requests hit WAF/403 and yielded 0 records, return honest Yelp lookup links for the service & discovered businesses
        if (recs.length === 0) {
          const serviceSearchUrl = `https://www.yelp.com/search?find_desc=${encodeURIComponent(serviceTerm)}${
            location ? `&find_loc=${encodeURIComponent(location)}` : ''
          }`;
          discovered.push(serviceSearchUrl);
          recs.push({
            id: `rf_ylookup_${Date.now().toString(36)}`,
            businessName: `Yelp ${serviceTerm} Listings`,
            businessLocation: location || 'All Locations',
            category: category !== 'Any Category' ? category : serviceTerm,
            platform: 'yelp',
            rating: null,
            ratingBucket: 'unknown',
            reviewDate: '',
            reviewText: '',
            isExcerpt: false,
            matchType: resolvedMode === 'service' ? 'category' : 'similar',
            matchReason:
              resolvedMode === 'service'
                ? `Yelp service directory search for "${serviceTerm}"`
                : 'Yelp search directory link',
            sourceUrl: serviceSearchUrl,
            collectionStatus: 'Access Restricted',
            limitationNote:
              'Yelp restricts automated cloud server requests without an official Yelp API key (no anti-bot bypass attempted). Click View Review to open Yelp directly in your browser, or use the Chrome Extension open-tab scanner.',
            topics: [],
            oneStarCount: null,
            fiveStarCount: null,
            overallRating: null,
            totalReviewCount: null,
          });
          for (const biz of discoveredServiceBusinesses.slice(0, 3)) {
            const bizSearchUrl = `https://www.yelp.com/search?find_desc=${encodeURIComponent(biz.name)}${
              biz.location ? `&find_loc=${encodeURIComponent(biz.location)}` : ''
            }`;
            recs.push({
              id: `rf_ybiz_${recs.length}_${Date.now().toString(36)}`,
              businessName: biz.name,
              businessLocation: biz.location || location,
              category: biz.category || (category !== 'Any Category' ? category : ''),
              platform: 'yelp',
              rating: null,
              ratingBucket: 'unknown',
              reviewDate: '',
              reviewText: '',
              isExcerpt: false,
              matchType: resolvedMode === 'service' ? 'category' : 'similar',
              matchReason: `Cross-referenced ${serviceTerm} business — Yelp lookup link`,
              sourceUrl: bizSearchUrl,
              collectionStatus: 'Access Restricted',
              limitationNote:
                'Click View Review to open this business on Yelp directly in your browser (or scan the open tab with the Chrome Extension).',
              topics: [],
              oneStarCount: null,
              fiveStarCount: null,
              overallRating: null,
              totalReviewCount: null,
            });
          }
          restrictedSeen = true;
        }

        const matchedCount = recs.filter((r) => r.matchType === 'exact' || r.matchType === 'category').length;
        const similarCount = recs.filter((r) => r.matchType === 'similar').length;
        sourceStates.yelp = {
          platform: 'yelp',
          status: restrictedSeen && recs.every((r) => r.collectionStatus === 'Access Restricted') ? 'restricted' : recs.length === 0 ? 'not_found' : 'completed',
          message:
            restrictedSeen && recs.every((r) => r.collectionStatus === 'Access Restricted')
              ? 'Yelp server fetch restricted (no API key / no bypass) — direct Yelp browser links provided.'
              : recs.length === 0
              ? 'No matching public Yelp business page found.'
              : `Found ${matchedCount} ${resolvedMode === 'service' ? 'service-matched' : 'exact'}, ${similarCount} similar Yelp record(s).`,
          exactCount: matchedCount,
          similarCount,
          discoveredUrls: discovered,
        };
        allRecords.push(...recs);
      } catch (err) {
        sourceStates.yelp = {
          platform: 'yelp',
          status: 'error',
          message: err instanceof Error ? err.message : 'Yelp search failed.',
          exactCount: 0,
          similarCount: 0,
          discoveredUrls: discovered,
        };
      }
    };

    // Run BBB first so cross-referenced service businesses are available if Yelp server IP is gated, or in parallel when fast
    await runBbb();
    await runYelp();

    const exactResults = allRecords.filter((r) => r.matchType === 'exact' || r.matchType === 'category');
    const similarResults = allRecords.filter((r) => r.matchType === 'similar');
    const active = sources.map((s) => sourceStates[s]);
    const allRestricted = active.length > 0 && active.every((s) => s.status === 'restricted');
    const anyErr = active.some((s) => s.status === 'error' || s.status === 'restricted');
    const anyOk = active.some((s) => s.status === 'completed');

    const status = allRestricted
      ? 'Access Restricted'
      : allRecords.length === 0
      ? anyErr
        ? 'Error'
        : 'No Results Found'
      : anyErr && anyOk
      ? 'Partially Completed'
      : 'Completed';

    res.json({
      ok: true,
      status,
      resolvedMode,
      query: { businessName, location, category, searchMode, ratings, sources, includeSimilarFallback },
      exactResults,
      similarResults,
      sources: sourceStates,
      searchedSimilar: similarResults.length > 0,
      note: 'Only publicly accessible data and verified source links are returned. No fake reviews, counts, or dates are ever generated.',
      collectedAt: new Date().toISOString(),
    });
  });

  app.post('/api/ai-mode/execute', async (req, res) => {
    const toolId = String(req.body?.toolId || '').trim();
    const rawInputVal = req.body?.input;
    const topBody = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const inputObj: Record<string, unknown> =
      rawInputVal && typeof rawInputVal === 'object' && !Array.isArray(rawInputVal)
        ? { ...(rawInputVal as Record<string, unknown>) }
        : {};
    const inputStr = typeof rawInputVal === 'string' ? rawInputVal.trim() : '';
    const input: Record<string, unknown> = {
      ...topBody,
      ...inputObj,
    };
    if (inputStr) {
      if (!input.query) input.query = inputStr;
      if (!input.url) input.url = inputStr;
      if (!input.target) input.target = inputStr;
      if (!input.lines) input.lines = inputStr;
      if (!input.leads) input.leads = inputStr;
      if (!input.urls) input.urls = inputStr;
      if (!input.targets) input.targets = inputStr;
    }

    if (!toolId) {
      res.status(400).json({ ok: false, error: 'Missing required field: toolId.' });
      return;
    }

    const optionalAi = getServerGoogleGenAI();

    const toLineArray = (val: unknown, maxItems = 45): string[] => {
      if (Array.isArray(val)) {
        return val.map((x) => String(x || '').trim()).filter(Boolean).slice(0, maxItems);
      }
      return String(val || '')
        .split(/\r?\n/)
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, maxItems);
    };

    const splitBulkTargets = (val: unknown, maxItems = 40): string[] => {
      const seen = new Set<string>();
      const out: string[] = [];
      const canonicalBulkKey = (item: string): string => {
        const trimmed = item.trim();
        if (/^(?:https?:\/\/)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d+)?(?:\/.*)?$/i.test(trimmed)) {
          try {
            const u = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
            const h = u.hostname.toLowerCase().replace(/^www\./, '');
            const p = u.pathname === '/' ? '' : u.pathname.replace(/\/+$/, '').toLowerCase();
            return `url:${h}${p}${u.search.toLowerCase()}`;
          } catch {
            // fallback
          }
        }
        return trimmed.replace(/\s+/g, ' ').toLowerCase();
      };
      const pushClean = (item: string) => {
        const s = item.trim();
        if (!s) return;
        const k = canonicalBulkKey(s);
        if (seen.has(k)) return;
        seen.add(k);
        out.push(s);
      };
      const rawLines = Array.isArray(val)
        ? val.map((x) => String(x || '').trim())
        : String(val || '').split(/\r?\n/);
      for (const line of rawLines) {
        if (!line.trim()) continue;
        // Split comma/tab tokens ONLY when every token looks like a URL, domain, email, or phone number
        const commaTokens = line.split(/[,\t]+/).map((t) => t.trim()).filter(Boolean);
        if (
          commaTokens.length > 1 &&
          commaTokens.every((t) =>
            /^(?:https?:\/\/|www\.|[a-z0-9-]+(?:\.[a-z0-9-]+)+|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|\+?\d[\d\s().\-]{6,18}\d$)/i.test(t)
          )
        ) {
          for (const tok of commaTokens) {
            pushClean(extractUrlFromMessyInput(tok) || tok);
          }
        } else {
          const cleanedUrl = line.includes(' ') ? '' : extractUrlFromMessyInput(line);
          pushClean(cleanedUrl || line);
        }
        if (out.length >= maxItems) break;
      }
      return out.slice(0, maxItems);
    };

    const chunkList = <T,>(arr: T[], size: number): T[][] => {
      const chunks: T[][] = [];
      for (let i = 0; i < arr.length; i += size) {
        chunks.push(arr.slice(i, i + size));
      }
      return chunks;
    };

    try {
      if (toolId === 'social-profile-organizer') {
        const targets = splitBulkTargets(input.targets || input.lines || input.urls || input.query, 45);
        if (targets.length === 0) {
          res.status(400).json({ ok: false, error: 'Enter at least one Website URL or Company Name.' });
          return;
        }

        const bucketFromCandidates = (cands: Array<{ rawUrl: string }>) => {
          const pick = (re: RegExp, rejectRe?: RegExp) => {
            for (const c of cands) {
              const u = String(c.rawUrl || '').trim();
              if (!u || !re.test(u)) continue;
              if (rejectRe && rejectRe.test(u)) continue;
              return u;
            }
            return '';
          };
          return {
            linkedin: pick(/https?:\/\/(?:[\w-]+\.)?(?:linkedin\.com|lnkd\.in)\/(?:company|in|school|showcase)\//i, /shareArticle|\/login/i),
            facebook: pick(/https?:\/\/(?:[\w-]+\.)?(?:facebook\.com|fb\.com|fb\.me)\//i, /\/tr(?:\/|\?|$)|sharer|dialog|login|policies|privacy/i),
            instagram: pick(/https?:\/\/(?:[\w-]+\.)?(?:instagram\.com|instagr\.am)\//i, /\/explore|\/accounts\/login/i),
            twitterX: pick(/https?:\/\/(?:[\w-]+\.)?(?:x\.com|twitter\.com)\//i, /\/intent\/|\/share|\/home|\/search/i),
            youtube: pick(/https?:\/\/(?:[\w-]+\.)?(?:youtube\.com|youtu\.be)\//i, /iframe_api/i),
            tiktok: pick(/https?:\/\/(?:[\w-]+\.)?tiktok\.com\/@?/i, /\/login|\/discover/i),
          };
        };

        const isUrlTarget = (s: string) =>
          /^(?:https?:\/\/)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d+)?(?:\/.*)?$/i.test(String(s || '').trim());

        const cleanAiField = (val: unknown) => {
          const s = String(val || '').trim();
          if (!s || /^(?:not\s*found|n\/?a|none|null|undefined|-|—)$/i.test(s)) return '';
          return s;
        };

        const cleanSocialUrlField = (val: unknown) => {
          const s = cleanAiField(val);
          return /^https?:\/\//i.test(s) ? s : '';
        };

        const findMatchingAiItem = (
          arr: Array<Record<string, unknown>>,
          targetStr: string,
          idx: number,
          batchLen: number
        ): Record<string, unknown> => {
          if (!Array.isArray(arr) || !arr.length) return {};
          const tClean = targetStr.trim().toLowerCase();
          const tRoot = isUrlTarget(targetStr) ? extractRootHost(normalizePublicUrlInput(targetStr)) : '';

          if (tRoot) {
            for (const cand of arr) {
              const ct = String(cand?.target || '').trim();
              const cw = String(cand?.officialWebsite || '').trim();
              const ctRoot = ct && isUrlTarget(ct) ? extractRootHost(normalizePublicUrlInput(ct)) : '';
              const cwRoot = cw && isUrlTarget(cw) ? extractRootHost(normalizePublicUrlInput(cw)) : '';
              if (ctRoot === tRoot || cwRoot === tRoot) return cand;
            }
          }

          for (const cand of arr) {
            const ct = String(cand?.target || '').trim().toLowerCase();
            if (ct && ct === tClean) return cand;
          }

          // Only use positional slot if array length matches batch and slot doesn't belong to a different host
          if (arr.length === batchLen && arr[idx]) {
            const slot = arr[idx];
            const st = String(slot?.target || '').trim();
            const sw = String(slot?.officialWebsite || '').trim();
            if (tRoot) {
              const stRoot = st && isUrlTarget(st) ? extractRootHost(normalizePublicUrlInput(st)) : '';
              const swRoot = sw && isUrlTarget(sw) ? extractRootHost(normalizePublicUrlInput(sw)) : '';
              if ((stRoot && stRoot !== tRoot) || (swRoot && swRoot !== tRoot)) {
                return {};
              }
            }
            return slot;
          }
          return {};
        };

        const allRows: Array<Record<string, unknown>> = [];
        let allSources: Array<{ title: string; url: string }> = [];
        let fallbackNoteUsed = false;

        for (const batch of chunkList(targets, 15)) {
          let aiArr: Array<Record<string, unknown>> = [];
          if (optionalAi) {
            try {
              const prompt = [
                'Find official social media profile URLs (LinkedIn, Facebook, Instagram, X/Twitter, YouTube, TikTok) and official website for EACH target below independently using Google Search.',
                'CRITICAL RULES:',
                '1. Return EXACTLY ONE object per input target in the exact input order, copying "target" verbatim.',
                '2. NEVER copy, shift, or reuse another target\'s website or social URLs. Keep every website strictly isolated.',
                '3. If a target website has no verified social profiles, return "" for all social URL fields and set "notes": "Not Found".',
                'Targets:',
                ...batch.map((t, i) => `${i + 1}. ${t}`),
                'Return ONLY a JSON array inside a ```json``` block with fields:',
                '{"target": string, "companyName": string, "officialWebsite": string, "linkedin": string, "facebook": string, "instagram": string, "twitterX": string, "youtube": string, "tiktok": string, "notes": string}',
              ].join('\n');

              const searchRes = await runGeminiSearchJson<Array<Record<string, unknown>>>(optionalAi, prompt);
              allSources = mergeUniqueSources(allSources, searchRes.sources);
              aiArr = Array.isArray(searchRes.data) ? searchRes.data : [];
            } catch {
              fallbackNoteUsed = true;
            }
          } else {
            fallbackNoteUsed = true;
          }

          const enrichedRows = await Promise.all(
            batch.map(async (t, idx) => {
              const tIsUrl = isUrlTarget(t);
              const tNormUrl = tIsUrl ? normalizePublicUrlInput(t) : '';
              const tRoot = tIsUrl ? extractRootHost(tNormUrl) : '';

              let item = findMatchingAiItem(aiArr, t, idx, batch.length);
              const aiWebsite = cleanAiField(item.officialWebsite);
              const aiWebsiteRoot = aiWebsite && isUrlTarget(aiWebsite) ? extractRootHost(normalizePublicUrlInput(aiWebsite)) : '';

              // Reject AI item completely if Gemini returned a different domain's website for a URL target
              if (tRoot && aiWebsiteRoot && aiWebsiteRoot !== tRoot) {
                item = {};
              }

              let officialWebsite = tRoot ? tNormUrl : aiWebsite;
              let linkedin = cleanSocialUrlField(item.linkedin);
              let facebook = cleanSocialUrlField(item.facebook);
              let instagram = cleanSocialUrlField(item.instagram);
              let twitterX = cleanSocialUrlField(item.twitterX);
              let youtube = cleanSocialUrlField(item.youtube);
              let tiktok = cleanSocialUrlField(item.tiktok);

              const missingCount = [linkedin, facebook, instagram, twitterX, youtube, tiktok].filter((v) => !v).length;
              if (missingCount >= 3 || fallbackNoteUsed) {
                try {
                  const live = await discoverSocialProfilesLiveForTarget(t);
                  if (!tRoot && !officialWebsite && live.resolvedWebsite) {
                    officialWebsite = live.resolvedWebsite;
                  }
                  const liveUrls: Array<{ rawUrl: string }> = [...live.candidates];
                  if (officialWebsite && isSafePublicUrl(officialWebsite)) {
                    const expectedRoot = tRoot || extractRootHost(officialWebsite);
                    const crawled = await crawlPublicSitePagesForAi(officialWebsite, 3);
                    for (const p of crawled.pages) {
                      const pRoot = extractRootHost(p.url);
                      if (isParkingOrRegistrarHost(pRoot) || (expectedRoot && pRoot !== expectedRoot)) continue;
                      allSources = mergeUniqueSources(allSources, [{ title: pRoot || t, url: p.url }]);
                      liveUrls.unshift(...extractSocialCandidatesFromTextOrHtml(p.html, p.url, 'Official Site', expectedRoot));
                    }
                  }
                  const mapped = bucketFromCandidates(liveUrls);
                  if (!linkedin && mapped.linkedin) linkedin = mapped.linkedin;
                  if (!facebook && mapped.facebook) facebook = mapped.facebook;
                  if (!instagram && mapped.instagram) instagram = mapped.instagram;
                  if (!twitterX && mapped.twitterX) twitterX = mapped.twitterX;
                  if (!youtube && mapped.youtube) youtube = mapped.youtube;
                  if (!tiktok && mapped.tiktok) tiktok = mapped.tiktok;
                } catch {
                  // keep available values
                }
              }

              const hasAnySocial = Boolean(linkedin || facebook || instagram || twitterX || youtube || tiktok);

              return {
                target: t,
                companyName: cleanAiField(item.companyName) || tRoot || (officialWebsite ? extractRootHost(officialWebsite) : t),
                officialWebsite,
                linkedin,
                facebook,
                instagram,
                twitterX,
                youtube,
                tiktok,
                status: hasAnySocial ? 'Found' : 'Not Found',
                notes: hasAnySocial
                  ? cleanAiField(item.notes) || (fallbackNoteUsed ? 'Verified via live web & website crawl' : 'Verified')
                  : 'Not Found',
              };
            })
          );
          allRows.push(...enrichedRows);
        }

        const notFoundCount = allRows.filter((r) => r.status === 'Not Found').length;
        res.json({
          ok: true,
          toolId,
          mode: 'ai',
          model: fallbackNoteUsed ? `${AI_MODE_MODEL} + Live Crawl` : AI_MODE_MODEL,
          rows: allRows,
          summary: `Organized social profiles for ${allRows.length} target(s)${notFoundCount ? ` (${notFoundCount} Not Found)` : ''}${fallbackNoteUsed ? ' (enriched with live site & search fallback)' : ''}.`,
          sources: allSources.slice(0, 40),
        });
        return;
      }

      if (toolId === 'review-finder') {
        const rawRecords = Array.isArray(input.records) ? input.records : [];
        const usableExcerpts = rawRecords
          .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
          .filter((r) => String(r.reviewText || '').trim().length > 0 && r.collectionStatus !== 'Source Link Only (BBB Policy)')
          .slice(0, 40);

        const buildLocalFallback = () => {
          const stats = new Map<string, { pos: number; neg: number; other: number }>();
          for (const rec of usableExcerpts) {
            const text = String(rec.reviewText || '');
            const bucket = String(rec.ratingBucket || '');
            const topics = rfTagTopics(text);
            for (const t of topics) {
              const cur = stats.get(t) || { pos: 0, neg: 0, other: 0 };
              if (bucket === '5') cur.pos += 1;
              else if (bucket === '1') cur.neg += 1;
              else cur.other += 1;
              stats.set(t, cur);
            }
          }
          const rows = Array.from(stats.entries())
            .sort((a, b) => (b[1].pos + b[1].neg + b[1].other) - (a[1].pos + a[1].neg + a[1].other))
            .map(([topic, c]) => ({
              topic,
              oneStarMentions: c.neg,
              fiveStarMentions: c.pos,
              sentiment: c.neg > 0 && c.pos === 0 ? 'Negative' : c.pos > 0 && c.neg === 0 ? 'Positive' : 'Mixed',
            }));
          return {
            ok: true,
            toolId,
            mode: 'local-rule-based',
            model: 'Local Rule-Based Analysis (No AI API Configured)',
            rows,
            summary:
              usableExcerpts.length > 0
                ? `Local Rule-Based Analysis (No AI API Configured): Grouped ${usableExcerpts.length} real review excerpt(s) into ${rows.length} topic(s). No reviews were fabricated.`
                : 'Local Rule-Based Analysis (No AI API Configured): No accessible review text excerpts were supplied yet. Run a search first or open the official Yelp/BBB links directly.',
            sources: [],
          };
        };

        if (!optionalAi || usableExcerpts.length === 0) {
          res.json(buildLocalFallback());
          return;
        }

        try {
          const snippetPayload = usableExcerpts.map((r, i) => ({
            id: i + 1,
            platform: String(r.platform || ''),
            matchType: String(r.matchType || ''),
            rating: r.rating ?? null,
            text: String(r.reviewText || '').slice(0, 1500),
          }));
          const prompt = [
            'You are organizing REAL public customer review excerpts.',
            'STRICT RULES: Do NOT invent any new reviews, ratings, dates, or quotes. Only summarize and cluster themes actually present in the supplied JSON array.',
            `Input excerpts: ${JSON.stringify(snippetPayload)}`,
            'Return ONLY valid JSON inside a ```json``` block with shape:',
            '{ "summary": string, "rows": [{ "topic": string, "oneStarMentions": number, "fiveStarMentions": number, "sentiment": "Positive" | "Negative" | "Mixed" }] }',
          ].join('\n');
          const aiRes = await runGeminiSearchJson<Record<string, unknown>>(optionalAi, prompt);
          const aiData = aiRes && typeof aiRes === 'object' ? (aiRes as Record<string, unknown>) : {};
          const rawRows = Array.isArray(aiData.rows) ? aiData.rows : [];
          res.json({
            ok: true,
            toolId,
            mode: 'ai',
            model: AI_MODE_MODEL,
            rows: rawRows,
            summary: String(aiData.summary || `Organized ${usableExcerpts.length} real review excerpt(s).`),
            sources: [],
          });
        } catch {
          res.json(buildLocalFallback());
        }
        return;
      }

      if (!optionalAi) {
        res.status(503).json({
          ok: false,
          error: 'Google Gemini API is not configured on the server. Set GEMINI_API_KEY in Settings > Secrets or connect a Custom AI API URL in Settings.',
        });
        return;
      }
      const ai = optionalAi;
      if (toolId === 'business-info-extractor') {
        const rawCombined = String(
          input.queries || input.lines || input.urls || input.targets || input.query || input.url || input.target || ''
        ).trim();
        const targets = splitBulkTargets(rawCombined, 30);
        if (targets.length === 0) {
          res.status(400).json({ ok: false, error: 'Enter at least one Company Website URL, Google Maps link, Phone Number, Email, or Business Name + City.' });
          return;
        }

        const normalizeBizTarget = (rawTarget: string): string => {
          const trimmed = String(rawTarget || '').trim();
          const extracted = extractUrlFromMessyInput(trimmed);
          if (extracted) return extracted;
          if (/^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/.*)?$/i.test(trimmed) && !trimmed.includes('@')) {
            return `https://${trimmed}`;
          }
          return trimmed;
        };

        const runIsolatedBizAiTarget = async (rawTarget: string) => {
          const query = normalizeBizTarget(rawTarget);
          const isGoogleMapsLink = /google\.[^/]+\/maps|maps\.app\.goo\.gl|goo\.gl\/maps/i.test(query);
          const looksLikeHttpUrl = /^https?:\/\//i.test(query);
          const isEmailInput = /^[^\s@]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(query);
          const isPhoneInput = !isEmailInput && !looksLikeHttpUrl && /^\+?\d[\d\s().\-]{6,18}\d$/.test(query);
          const looksLikeMaps = isGoogleMapsLink || (!looksLikeHttpUrl && !isEmailInput);
          let mapsContext = '';
          let mapsSources: Array<{ title: string; url: string }> = [];

          const liveCtxPromise = gatherBusinessCollectorLiveContext(query).catch(() => null);
          if (looksLikeMaps) {
            try {
              const mapsQuery = isGoogleMapsLink
                ? extractGoogleMapsQueryFromUrl(query)?.query || query
                : query;
              const mapsRes = await runGeminiMapsGrounding(
                ai,
                `Find exact business listing details (official business name, full street address, city, state, zip, country, phone number, official website) strictly for: ${mapsQuery}`
              );
              mapsContext = mapsRes.text;
              mapsSources = mapsRes.sources;
            } catch {
              mapsContext = '';
              mapsSources = [];
            }
          }

          const liveCtx = await liveCtxPromise;
          const det = (liveCtx?.deterministic || {}) as Record<string, string>;

          const targetTypeHint = isPhoneInput
            ? 'PHONE NUMBER (find the exact business that owns this phone number)'
            : isEmailInput
              ? 'EMAIL ADDRESS (find the exact business associated with this email address)'
              : isGoogleMapsLink
                ? 'GOOGLE MAPS LINK'
                : looksLikeHttpUrl
                  ? 'OFFICIAL WEBSITE URL'
                  : 'BUSINESS NAME / QUERY';

          const searchPrompt = [
            'You are an accurate business intelligence researcher. Gather verified public contact & location information.',
            `Research ONLY this single target (${targetTypeHint}): ${query}`,
            'Never reuse, copy, or mix details from any other business. Never invent or guess any phone number, email, website, or social URL. Use empty string "" for unknown fields.',
            mapsContext ? `Google Maps context for THIS target only:\n${mapsContext}` : '',
            'Return ONLY a valid JSON object inside a ```json``` block with these exact keys:',
            '{',
            '  "businessName": string,',
            '  "email": string,',
            '  "allEmails": string[],',
            '  "phoneNumber": string,',
            '  "streetAddress": string,',
            '  "city": string,',
            '  "state": string,',
            '  "zipCode": string,',
            '  "country": string,',
            '  "businessWebsite": string,',
            '  "facebook": string,',
            '  "instagram": string,',
            '  "linkedin": string,',
            '  "personalLinkedIn": string,',
            '  "twitter": string,',
            '  "summary": string',
            '}',
          ]
            .filter(Boolean)
            .join('\n');

          const searchRes = await runGeminiSearchJson<Record<string, unknown>>(ai, searchPrompt, {
            useUrlContext: Boolean(liveCtx?.resolvedWebsite || (looksLikeHttpUrl && !isGoogleMapsLink)),
            fallbackQuery: query,
            preFetchedContext: liveCtx?.contextText || '',
            preFetchedSources: liveCtx?.sources || [],
          });

          const rawParsed = searchRes.data;
          const d = ((Array.isArray(rawParsed) ? rawParsed[0] : rawParsed) || {}) as Record<string, unknown>;

          const primaryEmail = String(
            d.email || det.email || det.personalEmail || (isEmailInput ? query : '')
          ).trim();
          const allEmails = Array.isArray(d.allEmails)
            ? Array.from(new Set([...d.allEmails.map((e: unknown) => String(e || '').trim()), primaryEmail].filter(Boolean)))
            : primaryEmail
              ? [primaryEmail]
              : [];

          const detPhone = det.phone || (isPhoneInput ? query : '');
          const resolvedWebsite = String(
            d.businessWebsite ||
              det.website ||
              (looksLikeHttpUrl && !isGoogleMapsLink ? query : '')
          ).trim();

          const record: Record<string, unknown> = {
            inputTarget: rawTarget,
            businessName: String(d.businessName || det.companyName || '').trim(),
            email: primaryEmail || allEmails[0] || '',
            allEmails,
            phoneNumber: String(d.phoneNumber || detPhone || '').trim(),
            streetAddress: String(d.streetAddress || det.fullAddress || '').trim(),
            city: String(d.city || '').trim(),
            state: String(d.state || '').trim(),
            zipCode: String(d.zipCode || '').trim(),
            country: String(d.country || '').trim(),
            businessWebsite: resolvedWebsite,
            facebook: String(d.facebook || det.facebookUrl || '').trim(),
            instagram: String(d.instagram || det.instagramUrl || '').trim(),
            linkedin: String(d.linkedin || det.linkedinUrl || '').trim(),
            personalLinkedIn: String(d.personalLinkedIn || det.personalLinkedIn || '').trim(),
            twitter: String(d.twitter || det.twitterXUrl || '').trim(),
            sourceUrl: query,
            summary: String(d.summary || det.summary || mapsContext || '').slice(0, 500),
          };

          return {
            record,
            sources: mergeUniqueSources(mapsSources, searchRes.sources, liveCtx?.sources || []),
            modelUsed: searchRes.modelUsed || AI_MODE_MODEL,
          };
        };

        if (targets.length === 1) {
          const single = await runIsolatedBizAiTarget(targets[0]);
          res.json({
            ok: true,
            toolId,
            mode: 'ai',
            model: single.modelUsed,
            rawData: single.record,
            rows: [single.record],
            summary:
              String(single.record.summary || '') ||
              `Extracted verified details for ${String(single.record.businessName || targets[0])}.`,
            sources: single.sources,
          });
          return;
        }

        // Bulk mode (>1 targets): STRICTLY isolated per-target extraction (bounded concurrency = 3)
        // Guarantees every row is researched independently and never duplicates another row's result.
        const resultsByIdx: Array<{
          record: Record<string, unknown>;
          sources: Array<{ title: string; url: string }>;
          modelUsed: string;
        }> = new Array(targets.length);

        const CONCURRENCY = Math.min(3, targets.length);
        let cursor = 0;
        const workers = Array.from({ length: CONCURRENCY }, async () => {
          while (true) {
            const idx = cursor++;
            if (idx >= targets.length) break;
            const rawTarget = targets[idx];
            try {
              resultsByIdx[idx] = await runIsolatedBizAiTarget(rawTarget);
            } catch (err) {
              const query = normalizeBizTarget(rawTarget);
              resultsByIdx[idx] = {
                record: {
                  inputTarget: rawTarget,
                  businessName: '',
                  email: /^[^\s@]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(query) ? query : '',
                  allEmails: /^[^\s@]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(query) ? [query] : [],
                  phoneNumber: /^\+?\d[\d\s().\-]{6,18}\d$/.test(query) ? query : '',
                  streetAddress: '',
                  city: '',
                  state: '',
                  zipCode: '',
                  country: '',
                  businessWebsite: /^https?:\/\//i.test(query) ? query : '',
                  facebook: '',
                  instagram: '',
                  linkedin: '',
                  personalLinkedIn: '',
                  twitter: '',
                  sourceUrl: query,
                  summary: `Lookup note: ${err instanceof Error ? err.message : 'Unable to resolve target publicly.'}`,
                },
                sources: [],
                modelUsed: AI_MODE_MODEL,
              };
            }
          }
        });
        await Promise.all(workers);

        const allRows = resultsByIdx.map((r) => r.record);
        const allSources = mergeUniqueSources(...resultsByIdx.map((r) => r.sources)).slice(0, 40);
        const lastModel = resultsByIdx.find((r) => r.modelUsed)?.modelUsed || AI_MODE_MODEL;

        res.json({
          ok: true,
          toolId,
          mode: 'ai',
          model: lastModel,
          rows: allRows,
          summary: `Extracted isolated verified details for ${allRows.length} business target(s).`,
          sources: allSources,
        });
        return;
      }

      if (toolId === 'business-info-collector') {
        const rawCombined = String(input.queries || input.query || input.url || input.target || '').trim();
        const targets = splitBulkTargets(rawCombined, 30);
        if (targets.length === 0) {
          res.status(400).json({ ok: false, error: 'Enter at least one Website URL, Google Maps link, or Business Name + City.' });
          return;
        }

        if (targets.length === 1) {
          const query = extractUrlFromMessyInput(targets[0]) || targets[0];
          const isGoogleMapsLink = /google\.[^/]+\/maps|maps\.app\.goo\.gl|goo\.gl\/maps/i.test(query);
          const looksLikeHttpUrl = /^https?:\/\//i.test(query);
          const looksLikeMaps = isGoogleMapsLink || !looksLikeHttpUrl;
          let mapsContext = '';
          let mapsSources: Array<{ title: string; url: string }> = [];

          const liveCtxPromise = gatherBusinessCollectorLiveContext(query);
          if (looksLikeMaps) {
            const mapsQuery = isGoogleMapsLink
              ? extractGoogleMapsQueryFromUrl(query)?.query || query
              : query;
            const mapsRes = await runGeminiMapsGrounding(
              ai,
              `Identify the verified business name, category, full street address, city, state, postal code, country, phone, operating hours, and official website for: ${mapsQuery}`
            );
            mapsContext = mapsRes.text;
            mapsSources = mapsRes.sources;
          }

          const liveCtx = await liveCtxPromise;
          const det = liveCtx.deterministic;

          const prompt = [
            'Research verified company profile, founder/executive leadership, official social profiles, and public contact information.',
            'Never invent or guess names, emails, phones, or URLs. Use "" if not publicly confirmed.',
            `Target input: ${query}`,
            mapsContext ? `Google Maps listing details:\n${mapsContext}` : '',
            'Return ONLY a valid JSON object inside a ```json``` block with these exact keys:',
            '{',
            '  "companyName": string,',
            '  "firstName": string,',
            '  "lastName": string,',
            '  "executiveName": string,',
            '  "jobTitle": string,',
            '  "personalEmail": string,',
            '  "personalLinkedIn": string,',
            '  "personalPhone": string,',
            '  "industry": string,',
            '  "email": string,',
            '  "phone": string,',
            '  "website": string,',
            '  "streetAddress": string,',
            '  "city": string,',
            '  "state": string,',
            '  "postalCode": string,',
            '  "country": string,',
            '  "linkedinUrl": string,',
            '  "facebookUrl": string,',
            '  "instagramUrl": string,',
            '  "twitterXUrl": string,',
            '  "googleMapsUrl": string,',
            '  "hours": string,',
            '  "summary": string',
            '}',
          ]
            .filter(Boolean)
            .join('\n');

          const searchRes = await runGeminiSearchJson<Record<string, unknown>>(ai, prompt, {
            useUrlContext: Boolean(liveCtx.resolvedWebsite || (looksLikeHttpUrl && !isGoogleMapsLink)),
            fallbackQuery: query,
            preFetchedContext: liveCtx.contextText,
            preFetchedSources: liveCtx.sources,
          });
          const d = searchRes.data || {};
          const execName = String(
            d.executiveName ||
              [d.firstName || det.firstName, d.lastName || det.lastName]
                .map((v) => String(v || '').trim())
                .filter(Boolean)
                .join(' ')
          ).trim();
          const nameParts = execName ? execName.split(/\s+/) : [];
          const firstName = String(d.firstName || det.firstName || nameParts[0] || '').trim();
          const lastName = String(
            d.lastName || det.lastName || (nameParts.length > 1 ? nameParts.slice(1).join(' ') : '')
          ).trim();
          const mapsPlaceLink =
            det.googleMapsUrl ||
            mapsSources.find((s) => /google\.[^/]+\/maps|maps\.google/i.test(s.url))?.url ||
            (isGoogleMapsLink ? query : '');
          const record = {
            companyName: String(d.companyName || det.companyName || ''),
            firstName,
            lastName,
            executiveName: execName,
            jobTitle: String(d.jobTitle || det.jobTitle || ''),
            personalEmail: String(d.personalEmail || det.personalEmail || ''),
            personalLinkedIn: String(d.personalLinkedIn || det.personalLinkedIn || ''),
            personalPhone: String(d.personalPhone || det.personalPhone || ''),
            industry: String(d.industry || det.industry || ''),
            email: String(d.email || det.email || ''),
            phone: String(d.phone || det.phone || ''),
            website: String(d.website || det.website || (looksLikeHttpUrl && !isGoogleMapsLink ? query : '')),
            streetAddress: String(d.streetAddress || det.fullAddress || ''),
            city: String(d.city || ''),
            state: String(d.state || ''),
            postalCode: String(d.postalCode || ''),
            country: String(d.country || ''),
            linkedinUrl: String(d.linkedinUrl || det.linkedinUrl || ''),
            facebookUrl: String(d.facebookUrl || det.facebookUrl || ''),
            instagramUrl: String(d.instagramUrl || det.instagramUrl || ''),
            twitterXUrl: String(d.twitterXUrl || det.twitterXUrl || ''),
            googleMapsUrl: String(d.googleMapsUrl || mapsPlaceLink || ''),
            hours: String(d.hours || det.hours || ''),
            summary: String(d.summary || det.summary || mapsContext || searchRes.rawText || '').slice(0, 600),
          };
          res.json({
            ok: true,
            toolId,
            mode: 'ai',
            model: searchRes.modelUsed || AI_MODE_MODEL,
            rawData: record,
            rows: [record],
            summary: record.summary || `Collected verified profile for ${record.companyName || query}.`,
            sources: mergeUniqueSources(mapsSources, searchRes.sources),
          });
          return;
        }

        // Bulk collector (>1 targets): chunked Google Search Grounding + deterministic live fallback
        const allRows: Array<Record<string, unknown>> = [];
        let allSources: Array<{ title: string; url: string }> = [];
        let lastModel = AI_MODE_MODEL;

        for (const batch of chunkList(targets, 6)) {
          const liveResults = await Promise.all(
            batch.map(async (target) => {
              const q = extractUrlFromMessyInput(target) || target;
              try {
                return await gatherBusinessCollectorLiveContext(q);
              } catch {
                return null;
              }
            })
          );
          const preContext = batch
            .map((t, i) => {
              const lc = liveResults[i];
              return lc?.contextText ? `=== Live Website Context for Target #${i + 1} (${t}) ===\n${lc.contextText.slice(0, 1200)}` : '';
            })
            .filter(Boolean)
            .join('\n\n');

          const bulkPrompt = [
            'Research verified company profile, founder/executive leadership, official social profiles, Google Maps link, hours, and public contact information for EVERY target below using Google Search.',
            'Keep exact 1-to-1 order with the target list. Never invent or guess values; use "" if unknown.',
            'Targets:',
            ...batch.map((t, idx) => `${idx + 1}. ${t}`),
            'Return ONLY a JSON array inside a ```json``` block where each item has these exact keys:',
            '{"companyName": string, "firstName": string, "lastName": string, "executiveName": string, "jobTitle": string, "personalEmail": string, "personalLinkedIn": string, "personalPhone": string, "industry": string, "email": string, "phone": string, "website": string, "streetAddress": string, "city": string, "state": string, "postalCode": string, "country": string, "linkedinUrl": string, "facebookUrl": string, "instagramUrl": string, "twitterXUrl": string, "googleMapsUrl": string, "hours": string, "summary": string}',
          ].join('\n');

          const searchRes = await runGeminiSearchJson<Array<Record<string, unknown>>>(ai, bulkPrompt, {
            preFetchedContext: preContext,
          });
          if (searchRes.modelUsed) lastModel = searchRes.modelUsed;
          allSources = mergeUniqueSources(
            allSources,
            searchRes.sources,
            ...liveResults.map((lr) => lr?.sources || [])
          );

          const arr = Array.isArray(searchRes.data) ? searchRes.data : [];
          batch.forEach((rawTarget, idx) => {
            const query = extractUrlFromMessyInput(rawTarget) || rawTarget;
            const looksLikeHttpUrl = /^https?:\/\//i.test(query);
            const isGoogleMapsLink = /google\.[^/]+\/maps|maps\.app\.goo\.gl|goo\.gl\/maps/i.test(query);
            const det = liveResults[idx]?.deterministic || ({} as Record<string, string>);
            const d = arr[idx] || {};
            const execName = String(
              d.executiveName ||
                [d.firstName || det.firstName, d.lastName || det.lastName]
                  .map((v) => String(v || '').trim())
                  .filter(Boolean)
                  .join(' ')
            ).trim();
            const nameParts = execName ? execName.split(/\s+/) : [];
            const firstName = String(d.firstName || det.firstName || nameParts[0] || '').trim();
            const lastName = String(
              d.lastName || det.lastName || (nameParts.length > 1 ? nameParts.slice(1).join(' ') : '')
            ).trim();
            allRows.push({
              companyName: String(d.companyName || det.companyName || ''),
              firstName,
              lastName,
              executiveName: execName,
              jobTitle: String(d.jobTitle || det.jobTitle || ''),
              personalEmail: String(d.personalEmail || det.personalEmail || ''),
              personalLinkedIn: String(d.personalLinkedIn || det.personalLinkedIn || ''),
              personalPhone: String(d.personalPhone || det.personalPhone || ''),
              industry: String(d.industry || det.industry || ''),
              email: String(d.email || det.email || ''),
              phone: String(d.phone || det.phone || ''),
              website: String(d.website || det.website || (looksLikeHttpUrl && !isGoogleMapsLink ? query : '')),
              streetAddress: String(d.streetAddress || det.fullAddress || ''),
              city: String(d.city || ''),
              state: String(d.state || ''),
              postalCode: String(d.postalCode || ''),
              country: String(d.country || ''),
              linkedinUrl: String(d.linkedinUrl || det.linkedinUrl || ''),
              facebookUrl: String(d.facebookUrl || det.facebookUrl || ''),
              instagramUrl: String(d.instagramUrl || det.instagramUrl || ''),
              twitterXUrl: String(d.twitterXUrl || det.twitterXUrl || ''),
              googleMapsUrl: String(d.googleMapsUrl || det.googleMapsUrl || (isGoogleMapsLink ? query : '')),
              hours: String(d.hours || det.hours || ''),
              summary: String(d.summary || det.summary || '').slice(0, 400),
              sourceUrl: query,
            });
          });
        }

        res.json({
          ok: true,
          toolId,
          mode: 'ai',
          model: lastModel,
          rows: allRows,
          summary: `Collected verified profiles for ${allRows.length} business target(s).`,
          sources: allSources.slice(0, 40),
        });
        return;
      }

      if (toolId === 'business-website-finder') {
        const lines = toLineArray(input.lines || input.query || input.targets, 45);
        if (lines.length === 0) {
          res.status(400).json({ ok: false, error: 'Enter at least one Business Name or Phone Number.' });
          return;
        }
        const allRows: Array<Record<string, unknown>> = [];
        let allSources: Array<{ title: string; url: string }> = [];

        for (const batch of chunkList(lines, 15)) {
          const prompt = [
            'Resolve the exact official website for each business entry below using Google Search.',
            'Do NOT return social profiles (Facebook/LinkedIn/Yelp) as officialWebsite unless no standalone official website exists; if none exists leave officialWebsite as "".',
            'Keep 1-to-1 order with the input list.',
            'Inputs:',
            ...batch.map((line, i) => `${i + 1}. ${line}`),
            'Return ONLY a JSON array inside a ```json``` block where each element has:',
            '{"inputLine": string, "businessName": string, "officialWebsite": string, "matchedPhone": string, "matchedAddress": string, "confidence": "High"|"Medium"|"Low", "notes": string}',
          ].join('\n');

          const searchRes = await runGeminiSearchJson<Array<Record<string, unknown>>>(ai, prompt);
          allSources = mergeUniqueSources(allSources, searchRes.sources);
          const arr = Array.isArray(searchRes.data) ? searchRes.data : [];
          batch.forEach((line, idx) => {
            const item = arr[idx] || {};
            allRows.push({
              inputLine: String(item.inputLine || line),
              businessName: String(item.businessName || ''),
              officialWebsite: String(item.officialWebsite || ''),
              matchedPhone: String(item.matchedPhone || ''),
              matchedAddress: String(item.matchedAddress || ''),
              confidence: String(item.confidence || (item.officialWebsite ? 'Medium' : 'Low')),
              notes: String(item.notes || ''),
            });
          });
        }
        res.json({
          ok: true,
          toolId,
          mode: 'ai',
          model: AI_MODE_MODEL,
          rows: allRows,
          summary: `Processed ${allRows.length} business website lookups via Google Search Grounding.`,
          sources: allSources.slice(0, 40),
        });
        return;
      }

      if (toolId === 'business-contact-research') {
        const targets = splitBulkTargets(input.target || input.targets || input.url || input.query, 30);
        if (targets.length === 0) {
          res.status(400).json({ ok: false, error: 'Enter at least one Directory URL or Industry + City query.' });
          return;
        }
        const collectedRows: Array<Record<string, unknown>> = [];
        const seenLinks = new Set<string>();
        let allSources: Array<{ title: string; url: string }> = [];

        for (const batch of chunkList(targets, 8)) {
          const prompt = [
            'Find real individual business profile URLs, company websites, and listing links matching ALL target directory URLs or industry/city queries below using Google Search.',
            'Prefer individual business listings/pages and official company domains rather than generic search pages.',
            'Targets:',
            ...batch.map((t, i) => `${i + 1}. ${t}`),
            'Return ONLY a JSON array (up to 35 items across the targets) inside a ```json``` block where each item has:',
            '{"businessName": string, "profileOrListingUrl": string, "officialWebsite": string, "phone": string, "location": string, "category": string, "source": string}',
          ].join('\n');

          const searchRes = await runGeminiSearchJson<Array<Record<string, unknown>>>(ai, prompt);
          allSources = mergeUniqueSources(allSources, searchRes.sources);
          for (const r of Array.isArray(searchRes.data) ? searchRes.data : []) {
            if (!r || (!r.profileOrListingUrl && !r.officialWebsite && !r.businessName)) continue;
            const profileUrl = String(r.profileOrListingUrl || '').trim();
            const website = String(r.officialWebsite || '').trim();
            const key = (profileUrl || website || String(r.businessName || '')).toLowerCase();
            if (!key || seenLinks.has(key)) continue;
            seenLinks.add(key);
            collectedRows.push({
              businessName: String(r.businessName || ''),
              profileOrListingUrl: profileUrl,
              officialWebsite: website,
              phone: String(r.phone || ''),
              location: String(r.location || ''),
              category: String(r.category || ''),
              source: String(r.source || 'Google Search Grounding'),
            });
          }
        }
        res.json({
          ok: true,
          toolId,
          mode: 'ai',
          model: AI_MODE_MODEL,
          rows: collectedRows,
          summary: `Discovered ${collectedRows.length} business link(s) across ${targets.length} target(s) via Google Search Grounding.`,
          sources: allSources.slice(0, 40),
        });
        return;
      }

      if (toolId === 'b2b-lead-enrichment') {
        const leads = toLineArray(input.leads || input.lines || input.query, 45);
        if (leads.length === 0) {
          res.status(400).json({ ok: false, error: 'Enter at least one company name, domain, or LinkedIn URL.' });
          return;
        }
        const allRows: Array<Record<string, unknown>> = [];
        let allSources: Array<{ title: string; url: string }> = [];

        for (const batch of chunkList(leads, 15)) {
          const prompt = [
            'Enrich each B2B company lead below using Google Search. Never fabricate emails or executive names; leave unknown fields as "".',
            'Leads:',
            ...batch.map((lead, i) => `${i + 1}. ${lead}`),
            'Return ONLY a JSON array inside a ```json``` block in the exact same order, with fields:',
            '{"companyInput": string, "companyName": string, "industry": string, "companySize": string, "headquarters": string, "country": string, "officialWebsite": string, "publicEmail": string, "phone": string, "decisionMaker": string, "jobTitle": string, "linkedinUrl": string, "notes": string}',
          ].join('\n');

          const searchRes = await runGeminiSearchJson<Array<Record<string, unknown>>>(ai, prompt);
          allSources = mergeUniqueSources(allSources, searchRes.sources);
          const arr = Array.isArray(searchRes.data) ? searchRes.data : [];
          batch.forEach((lead, idx) => {
            const item = arr[idx] || {};
            allRows.push({
              companyInput: String(item.companyInput || lead),
              companyName: String(item.companyName || ''),
              industry: String(item.industry || ''),
              companySize: String(item.companySize || ''),
              headquarters: String(item.headquarters || ''),
              country: String(item.country || ''),
              officialWebsite: String(item.officialWebsite || ''),
              publicEmail: String(item.publicEmail || ''),
              phone: String(item.phone || ''),
              decisionMaker: String(item.decisionMaker || ''),
              jobTitle: String(item.jobTitle || ''),
              linkedinUrl: String(item.linkedinUrl || ''),
              notes: String(item.notes || ''),
            });
          });
        }
        res.json({
          ok: true,
          toolId,
          mode: 'ai',
          model: AI_MODE_MODEL,
          rows: allRows,
          summary: `Enriched ${allRows.length} B2B company records with Google Search Grounding.`,
          sources: allSources.slice(0, 40),
        });
        return;
      }

      if (toolId === 'linkedin-mail-hunter') {
        const urls = toLineArray(input.urls || input.lines || input.query, 45);
        if (urls.length === 0) {
          res.status(400).json({ ok: false, error: 'Paste at least one LinkedIn Profile/Company URL or Facebook Page URL.' });
          return;
        }
        const allRows: Array<Record<string, unknown>> = [];
        let allSources: Array<{ title: string; url: string }> = [];

        for (const batch of chunkList(urls, 15)) {
          const prompt = [
            'Using Google Search Grounding, resolve public organization/person details, official website, public contact email(s), and phone number associated with each LinkedIn or Facebook URL below.',
            'Do not guess or fabricate email addresses; only report emails publicly indexed on official websites, press releases, or public profiles.',
            'URLs:',
            ...batch.map((u, i) => `${i + 1}. ${u}`),
            'Return ONLY a JSON array inside a ```json``` block in matching order with fields:',
            '{"inputUrl": string, "fullNameOrCompany": string, "headlineOrRole": string, "organization": string, "location": string, "officialWebsite": string, "primaryEmail": string, "allEmails": string[], "phone": string, "linkedinUrl": string, "facebookUrl": string, "notes": string}',
          ].join('\n');

          const searchRes = await runGeminiSearchJson<Array<Record<string, unknown>>>(ai, prompt);
          allSources = mergeUniqueSources(allSources, searchRes.sources);
          const arr = Array.isArray(searchRes.data) ? searchRes.data : [];
          batch.forEach((u, idx) => {
            const item = arr[idx] || {};
            const emails = Array.isArray(item.allEmails)
              ? item.allEmails.map((e) => String(e || '').trim()).filter(Boolean)
              : [];
            const primaryEmail = String(item.primaryEmail || emails[0] || '');
            allRows.push({
              inputUrl: String(item.inputUrl || u),
              fullNameOrCompany: String(item.fullNameOrCompany || ''),
              headlineOrRole: String(item.headlineOrRole || ''),
              organization: String(item.organization || ''),
              location: String(item.location || ''),
              officialWebsite: String(item.officialWebsite || ''),
              primaryEmail,
              allEmails: emails.length ? emails.join(', ') : primaryEmail,
              phone: String(item.phone || ''),
              linkedinUrl: String(item.linkedinUrl || (/linkedin\.com/i.test(u) ? u : '')),
              facebookUrl: String(item.facebookUrl || (/facebook\.com/i.test(u) ? u : '')),
              notes: String(item.notes || ''),
            });
          });
        }
        res.json({
          ok: true,
          toolId,
          mode: 'ai',
          model: AI_MODE_MODEL,
          rows: allRows,
          summary: `Resolved ${allRows.length} LinkedIn/Facebook profile lookups via Google Search Grounding.`,
          sources: allSources.slice(0, 40),
        });
        return;
      }

      if (toolId === 'mail-hunter') {
        const rawNiches = String(input.niche || input.query || '').trim();
        const rawCities = String(input.cityLocation || input.location || '').trim();
        const domains = Array.isArray(input.domains)
          ? input.domains.map((d) => String(d || '').trim().toLowerCase()).filter(Boolean)
          : [];
        const platform = String(input.platform || 'all').trim();
        if (!rawNiches) {
          res.status(400).json({ ok: false, error: 'Enter at least one Niche / Industry to run Mail Hunter AI.' });
          return;
        }

        const nicheLines = rawNiches.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
        const cityLines = rawCities.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
        const pairs: Array<{ niche: string; city: string }> = [];
        for (const nl of nicheLines) {
          if (nl.includes('|')) {
            const [np, cp] = nl.split('|').map((s) => s.trim());
            if (np) pairs.push({ niche: np, city: cp || cityLines[0] || '' });
          } else if (cityLines.length > 0) {
            for (const cl of cityLines) {
              pairs.push({ niche: nl, city: cl });
            }
          } else {
            pairs.push({ niche: nl, city: '' });
          }
        }
        const boundedPairs = pairs.slice(0, 24);
        const seenEmails = new Set<string>();
        const allRows: Array<Record<string, unknown>> = [];
        let allSources: Array<{ title: string; url: string }> = [];

        for (const batch of chunkList(boundedPairs, 6)) {
          const prompt = [
            'Find real publicly listed email leads matching these Niche + City criteria and optional email domain/platform preferences using Google Search.',
            ...batch.map((p, idx) => `Target ${idx + 1}: Niche="${p.niche}"${p.city ? ` | City/Country="${p.city}"` : ''}`),
            domains.length ? `Preferred email domains: ${domains.join(', ')}` : '',
            platform && platform !== 'all' ? `Target source focus: ${platform}` : '',
            'Strictly return only real, publicly visible emails from verified web pages/profiles. Never invent emails. Tag each lead with its matched niche and location.',
            'Return ONLY a JSON array (up to 40 items) inside a ```json``` block with fields:',
            '{"email": string, "domain": string, "emailType": "Business"|"Free Provider"|"Departmental", "ownerOrCompany": string, "niche": string, "location": string, "sourceUrl": string, "evidence": string}',
          ]
            .filter(Boolean)
            .join('\n');

          const searchRes = await runGeminiSearchJson<Array<Record<string, unknown>>>(ai, prompt);
          allSources = mergeUniqueSources(allSources, searchRes.sources);
          for (const r of Array.isArray(searchRes.data) ? searchRes.data : []) {
            if (!r || typeof r.email !== 'string' || !r.email.includes('@')) continue;
            const email = String(r.email || '').trim().toLowerCase();
            if (seenEmails.has(email)) continue;
            seenEmails.add(email);
            allRows.push({
              email,
              domain: String(r.domain || email.split('@')[1] || ''),
              emailType: String(r.emailType || ''),
              ownerOrCompany: String(r.ownerOrCompany || ''),
              niche: String(r.niche || batch[0]?.niche || rawNiches),
              location: String(r.location || batch[0]?.city || rawCities),
              sourceUrl: String(r.sourceUrl || ''),
              evidence: String(r.evidence || ''),
            });
          }
        }
        res.json({
          ok: true,
          toolId,
          mode: 'ai',
          model: AI_MODE_MODEL,
          rows: allRows,
          summary: `Discovered ${allRows.length} grounded email lead(s) across ${boundedPairs.length} niche/location query(s).`,
          sources: allSources.slice(0, 40),
        });
        return;
      }

      if (toolId === 'advanced-email-finder') {
        const queryRaw = String(input.query || '').trim();
        const urlsRaw = String(input.urlsText || input.urls || '').trim();
        const combinedTargets = splitBulkTargets([queryRaw, urlsRaw].filter(Boolean).join('\n'), 30);
        if (combinedTargets.length === 0) {
          res.status(400).json({ ok: false, error: 'Enter at least one Company Name, Domain, Query, or Website URL.' });
          return;
        }

        const seenEmails = new Set<string>();
        const allRows: Array<Record<string, unknown>> = [];
        let allSources: Array<{ title: string; url: string }> = [];

        for (const batch of chunkList(combinedTargets, 8)) {
          const prompt = [
            'Find publicly indexed emails, contact roles, and source pages for ALL companies, domains, queries, or website URLs listed below using Google Search.',
            'Targets:',
            ...batch.map((t, i) => `${i + 1}. ${t}`),
            'Return only genuine publicly published emails. Classify each email as Business, Free Provider, Departmental, or Role-Based.',
            'Return ONLY a JSON array (up to 40 items) inside a ```json``` block with fields:',
            '{"email": string, "emailType": string, "ownerOrCompany": string, "roleOrDepartment": string, "domain": string, "sourceUrl": string, "verificationHint": string}',
          ].join('\n');

          const searchRes = await runGeminiSearchJson<Array<Record<string, unknown>>>(ai, prompt);
          allSources = mergeUniqueSources(allSources, searchRes.sources);
          for (const r of Array.isArray(searchRes.data) ? searchRes.data : []) {
            if (!r || typeof r.email !== 'string' || !r.email.includes('@')) continue;
            const email = String(r.email || '').trim().toLowerCase();
            if (seenEmails.has(email)) continue;
            seenEmails.add(email);
            allRows.push({
              email,
              emailType: String(r.emailType || 'Business'),
              ownerOrCompany: String(r.ownerOrCompany || ''),
              roleOrDepartment: String(r.roleOrDepartment || ''),
              domain: String(r.domain || email.split('@')[1] || ''),
              sourceUrl: String(r.sourceUrl || ''),
              verificationHint: String(r.verificationHint || 'Public web match'),
            });
          }
        }
        res.json({
          ok: true,
          toolId,
          mode: 'ai',
          model: AI_MODE_MODEL,
          rows: allRows,
          summary: `Found ${allRows.length} grounded email contact(s) across ${combinedTargets.length} target(s).`,
          sources: allSources.slice(0, 40),
        });
        return;
      }


      if (toolId === 'website-analyzer') {
        const url = String(input.url || input.query || '').trim();
        const competitors = Array.isArray(input.competitors)
          ? input.competitors.map((c) => String(c || '').trim()).filter(Boolean).join('\n')
          : String(input.competitors || '').trim();
        if (!url) {
          res.status(400).json({ ok: false, error: 'Enter a Website URL to run AI SEO & Reputation Audit.' });
          return;
        }
        const prompt = [
          'Perform an SEO, brand visibility, technical positioning, and competitor benchmark analysis for the target website using Google Search.',
          `Target website: ${url}`,
          competitors ? `Optional competitors to compare:\n${competitors}` : '',
          'Return ONLY a JSON object inside a ```json``` block with fields:',
          '{',
          '  "url": string,',
          '  "title": string,',
          '  "industry": string,',
          '  "overallScore": number,',
          '  "seoSummary": string,',
          '  "strengths": string[],',
          '  "gaps": string[],',
          '  "techSignals": string[],',
          '  "competitorInsights": string[],',
          '  "recommendations": string[]',
          '}',
        ]
          .filter(Boolean)
          .join('\n');

        const searchRes = await runGeminiSearchJson<Record<string, unknown>>(ai, prompt);
        const d = searchRes.data || {};
        const arrStr = (v: unknown) => (Array.isArray(v) ? v.map((x) => String(x || '').trim()).filter(Boolean) : []);
        const rawData = {
          url: String(d.url || url),
          title: String(d.title || extractRootHost(url) || url),
          industry: String(d.industry || ''),
          overallScore: Number(d.overallScore) || 0,
          seoSummary: String(d.seoSummary || searchRes.rawText || '').slice(0, 800),
          strengths: arrStr(d.strengths),
          gaps: arrStr(d.gaps),
          techSignals: arrStr(d.techSignals),
          competitorInsights: arrStr(d.competitorInsights),
          recommendations: arrStr(d.recommendations),
        };
        const rows = [
          {
            url: rawData.url,
            title: rawData.title,
            industry: rawData.industry,
            overallScore: rawData.overallScore,
            seoSummary: rawData.seoSummary,
            strengths: rawData.strengths.join(' | '),
            gaps: rawData.gaps.join(' | '),
            recommendations: rawData.recommendations.join(' | '),
          },
        ];
        res.json({
          ok: true,
          toolId,
          mode: 'ai',
          model: AI_MODE_MODEL,
          rawData,
          rows,
          summary: rawData.seoSummary,
          sources: searchRes.sources,
        });
        return;
      }

      res.status(400).json({ ok: false, error: `Tool "${toolId}" does not support AI Mode.` });
    } catch (err) {
      const info = parseGeminiErrorInfo(err);
      res.status(info.status).json({ ok: false, code: info.code, error: info.message });
    }
  });

  // =========================================================================
  // Google Maps Business Data Extractor — Secure Server Proxy Routes
  // =========================================================================
  const GMAPS_FIELD_MASK = [
    'places.id',
    'places.displayName',
    'places.formattedAddress',
    'places.addressComponents',
    'places.nationalPhoneNumber',
    'places.internationalPhoneNumber',
    'places.websiteUri',
    'places.googleMapsUri',
    'places.googleMapsLinks.placeUri',
    'places.primaryTypeDisplayName',
    'places.primaryType',
    'places.types',
    'places.rating',
    'places.userRatingCount',
    'places.location',
    'places.viewport',
    'nextPageToken',
  ].join(',');

  const getServerMapsApiKey = (): string =>
    String(process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();

  app.get('/api/places/status', (_req, res) => {
    const configured = Boolean(getServerMapsApiKey());
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      configured,
      source: configured ? 'owner-env' : 'none',
    });
  });

  app.post('/api/places/search', async (req, res) => {
    try {
      const textQuery = String(req.body?.textQuery || '').trim();
      if (!textQuery) {
        res.status(400).json({ ok: false, error: 'Missing required textQuery.' });
        return;
      }

      const customKey = String(req.body?.customApiKey || req.header('X-Custom-Api-Key') || '').trim();
      const serverKey = getServerMapsApiKey();
      const apiKey = customKey || serverKey;

      if (!apiKey) {
        res.status(503).json({
          ok: false,
          code: 'API_KEY_MISSING',
          error:
            'Google Places API Key is not configured on the server yet. Switch to Free (No API Key) mode or enter your own Google Places API (New) key in Setup.',
        });
        return;
      }

      const payload: Record<string, unknown> = {
        textQuery,
        pageSize: Math.min(20, Math.max(1, Number(req.body?.pageSize) || 20)),
        languageCode: 'en',
      };

      const pageToken = String(req.body?.pageToken || '').trim();
      if (pageToken) {
        payload.pageToken = pageToken;
      }

      const bias = req.body?.locationBias;
      if (bias && typeof bias === 'object') {
        const rect = (bias as Record<string, unknown>).rectangle as Record<string, unknown> | undefined;
        if (rect && rect.low && rect.high) {
          const low = rect.low as Record<string, unknown>;
          const high = rect.high as Record<string, unknown>;
          const s = Number(low.latitude);
          const w = Number(low.longitude);
          const n = Number(high.latitude);
          const e = Number(high.longitude);
          if ([s, w, n, e].every(Number.isFinite) && n > s && e > w) {
            payload.locationBias = {
              rectangle: {
                low: { latitude: s, longitude: w },
                high: { latitude: n, longitude: e },
              },
            };
          }
        }
      }

      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 15000);
      let apiRes: Response;
      try {
        apiRes = await fetch('https://places.googleapis.com/v1/places:searchText', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': apiKey,
            'X-Goog-FieldMask': GMAPS_FIELD_MASK,
          },
          body: JSON.stringify(payload),
          signal: ctrl.signal,
        });
      } finally {
        clearTimeout(timer);
      }

      const rawText = await apiRes.text();
      let data: Record<string, unknown> = {};
      try {
        data = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
      } catch {
        data = {};
      }

      if (!apiRes.ok) {
        const errObj = (data.error as Record<string, unknown> | undefined) || {};
        const statusStr = String(errObj.status || '');
        const rawMsg = String(errObj.message || `Places API request failed (HTTP ${apiRes.status})`);
        // Never leak an API key back in error messages
        const safeMsg = apiKey ? rawMsg.split(apiKey).join('[REDACTED]') : rawMsg;
        const isQuota =
          apiRes.status === 429 ||
          statusStr === 'RESOURCE_EXHAUSTED' ||
          /quota|rate\s*limit|exceeded/i.test(safeMsg);

        res.status(apiRes.status === 429 ? 429 : apiRes.status >= 400 && apiRes.status < 600 ? apiRes.status : 502).json({
          ok: false,
          quotaExceeded: isQuota,
          code: statusStr || `HTTP_${apiRes.status}`,
          error: isQuota
            ? 'Google Maps Platform API quota exceeded for this key. You can switch to Free (No API Key) mode or use your own API key.'
            : safeMsg,
        });
        return;
      }

      const places = Array.isArray(data.places) ? data.places : [];
      res.json({
        ok: true,
        places,
        nextPageToken: typeof data.nextPageToken === 'string' ? data.nextPageToken : '',
        source: customKey ? 'custom-key' : 'owner-env',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Places proxy error';
      res.status(502).json({ ok: false, error: msg });
    }
  });

  app.post('/api/gmaps/city-bounds', async (req, res) => {
    const location = String(req.body?.location || '').trim();
    if (!location) {
      res.status(400).json({ ok: false, error: 'Missing location.' });
      return;
    }
    const headers = {
      'User-Agent': 'AdvanceToolkit/1.0 (+https://www.linkedin.com/in/bikash-ahammed-b351b7443)',
      Accept: 'application/json',
    };
    try {
      // 1) Try Photon place lookup
      const pCtrl = new AbortController();
      const pTimer = setTimeout(() => pCtrl.abort(), 7000);
      try {
        const pRes = await fetch(
          `https://photon.komoot.io/api/?q=${encodeURIComponent(location)}&osm_tag=place&limit=5`,
          { headers, signal: pCtrl.signal }
        );
        if (pRes.ok) {
          const pData = (await pRes.json()) as { features?: Array<Record<string, unknown>> };
          const feats = Array.isArray(pData.features) ? pData.features : [];
          for (const f of feats) {
            const props = (f.properties || {}) as Record<string, unknown>;
            const geom = (f.geometry || {}) as Record<string, unknown>;
            const coords = Array.isArray(geom.coordinates) ? geom.coordinates : [];
            const ext = Array.isArray(props.extent) ? props.extent.map(Number) : [];
            if (ext.length === 4 && ext.every(Number.isFinite)) {
              // Photon extent is [west, north, east, south]
              const west = Math.min(ext[0], ext[2]);
              const east = Math.max(ext[0], ext[2]);
              const south = Math.min(ext[1], ext[3]);
              const north = Math.max(ext[1], ext[3]);
              if (east > west && north > south) {
                res.json({
                  ok: true,
                  source: 'photon',
                  displayName: [props.name, props.city, props.state, props.country].filter(Boolean).join(', ') || location,
                  bounds: { south, west, north, east },
                  center: { lat: Number(coords[1]) || (south + north) / 2, lon: Number(coords[0]) || (west + east) / 2 },
                });
                return;
              }
            }
          }
        }
      } finally {
        clearTimeout(pTimer);
      }

      // 2) Fallback to Nominatim
      const nCtrl = new AbortController();
      const nTimer = setTimeout(() => nCtrl.abort(), 8000);
      try {
        const nRes = await fetch(
          `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(location)}&limit=3`,
          { headers, signal: nCtrl.signal }
        );
        if (nRes.ok) {
          const nArr = (await nRes.json()) as Array<Record<string, unknown>>;
          const best = Array.isArray(nArr) ? nArr[0] : null;
          if (best && Array.isArray(best.boundingbox) && best.boundingbox.length === 4) {
            const [s, n, w, e] = best.boundingbox.map(Number);
            if ([s, n, w, e].every(Number.isFinite) && n > s && e > w) {
              res.json({
                ok: true,
                source: 'nominatim',
                displayName: String(best.display_name || location),
                bounds: { south: s, west: w, north: n, east: e },
                center: { lat: Number(best.lat) || (s + n) / 2, lon: Number(best.lon) || (w + e) / 2 },
              });
              return;
            }
          }
        }
      } finally {
        clearTimeout(nTimer);
      }

      res.status(404).json({ ok: false, error: 'Could not resolve city bounds.' });
    } catch (err) {
      res.status(502).json({ ok: false, error: err instanceof Error ? err.message : 'Bounds lookup failed' });
    }
  });

  app.post('/api/gmaps/overpass', async (req, res) => {
    const query = String(req.body?.query || '').trim();
    if (!query || query.length > 8000) {
      res.status(400).json({ ok: false, error: 'Invalid Overpass query.' });
      return;
    }
    const mirrors = [
      'https://overpass-api.de/api/interpreter',
      'https://overpass.kumi.systems/api/interpreter',
      'https://overpass.private.coffee/api/interpreter',
    ];
    try {
      const result = await Promise.any(
        mirrors.map(async (endpoint) => {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 14000);
          try {
            const resp = await fetch(endpoint, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                'User-Agent': 'AdvanceToolkit/1.0 (+https://www.linkedin.com/in/bikash-ahammed-b351b7443)',
              },
              body: `data=${encodeURIComponent(query)}`,
              signal: ctrl.signal,
            });
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            const data = (await resp.json()) as { elements?: unknown[] };
            if (!data || !Array.isArray(data.elements)) throw new Error('Malformed JSON');
            return { mirror: endpoint, elements: data.elements };
          } finally {
            clearTimeout(timer);
          }
        })
      );
      res.json({ ok: true, mirror: result.mirror, elements: result.elements });
    } catch {
      res.status(502).json({ ok: false, error: 'All Overpass mirrors timed out or rejected the query.' });
    }
  });

  const extractFourSocialsFromHtml = (
    html: string,
    pageUrl: string
  ): {
    facebook: string[];
    instagram: string[];
    linkedin: string[];
    twitterX: string[];
    sourceUrls: string[];
  } => {
    const out = {
      facebook: [] as string[],
      instagram: [] as string[],
      linkedin: [] as string[],
      twitterX: [] as string[],
      sourceUrls: [] as string[],
    };
    const raw = String(html || '');
    const decoded = raw.replace(/\\u002F/gi, '/').replace(/\\\//g, '/').replace(/&amp;/gi, '&');
    // Strictly ONLY the 4 allowed platforms: Facebook, Instagram, LinkedIn, Twitter/X
    const urlRe =
      /https?:\/\/(?:www\.|m\.|mobile\.|l\.|lm\.)?(?:facebook\.com|fb\.com|fb\.me|instagram\.com|instagr\.am|linkedin\.com|lnkd\.in|x\.com|twitter\.com)\/[^\s"'<>`\\)\]}]+/gi;
    const rejectRe =
      /\/(sharer|sharer\.php|share|sharing|intent|plugins|dialog|login|signin|signup|privacy|terms|policies|help|embed|hashtag|tr|widgets)\b/i;
    const seen = new Set<string>();

    const normalizeFound = (rawUrl: string): string => {
      try {
        const cleaned = rawUrl.replace(/[.,;:!?)'"\]]+$/, '').trim();
        const u = new URL(cleaned);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
        const h = u.hostname.toLowerCase().replace(/^(www|m|mobile)\./, '');
        if ((h === 'l.facebook.com' || h === 'lm.facebook.com' || h === 'l.instagram.com') && u.searchParams.get('u')) {
          return normalizeFound(u.searchParams.get('u')!);
        }
        const p = u.pathname || '/';
        if (p === '/' && !u.searchParams.get('id')) return '';
        if (rejectRe.test(p.toLowerCase())) return '';
        if (/\.(js|css|png|jpg|jpeg|svg|webp|gif|ico|woff2?)$/i.test(p)) return '';
        u.hash = '';
        for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'igshid', 'ref', 's', 't', 'mibextid']) {
          u.searchParams.delete(k);
        }
        if (u.pathname.endsWith('/') && u.pathname !== '/') u.pathname = u.pathname.slice(0, -1);
        return u.toString();
      } catch {
        return '';
      }
    };

    const addUnique = (arr: string[], url: string) => {
      if (arr.length >= 4) return;
      if (!arr.includes(url)) arr.push(url);
    };

    for (const m of decoded.matchAll(urlRe)) {
      if (!m[0]) continue;
      const clean = normalizeFound(m[0]);
      if (!clean) continue;
      let host = '';
      try {
        host = new URL(clean).hostname.toLowerCase().replace(/^(www|m|mobile)\./, '');
      } catch {
        continue;
      }
      const dedupeKey = clean.toLowerCase().replace(/^https?:\/\/(?:www\.)?twitter\.com\//, 'https://x.com/');
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      if (host.endsWith('facebook.com') || host === 'fb.com' || host === 'fb.me') {
        addUnique(out.facebook, clean);
      } else if (host.endsWith('instagram.com') || host === 'instagr.am') {
        addUnique(out.instagram, clean);
      } else if (host.endsWith('linkedin.com') || host === 'lnkd.in') {
        addUnique(out.linkedin, clean);
      } else if (host === 'x.com' || host === 'twitter.com') {
        addUnique(out.twitterX, clean);
      }
    }

    if (out.facebook.length || out.instagram.length || out.linkedin.length || out.twitterX.length) {
      out.sourceUrls.push(pageUrl);
    }
    return out;
  };

  const isSameHostDomain = (candidateHost: string, targetHost: string): boolean => {
    const c = String(candidateHost || '').toLowerCase().replace(/^www\./, '');
    const t = String(targetHost || '').toLowerCase().replace(/^www\./, '');
    return Boolean(c && t && (c === t || c.endsWith(`.${t}`)));
  };

  const fetchBoundedPublicHtml = async (rawUrl: string, timeoutMs = 6000): Promise<{ ok: boolean; html: string; finalUrl: string }> => {
    if (!isSafePublicUrl(rawUrl)) return { ok: false, html: '', finalUrl: rawUrl };
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return { ok: false, html: '', finalUrl: rawUrl };
    }
    const resolvedIp = await resolvePublicTargetIp(parsed.hostname);
    if (!resolvedIp) return { ok: false, html: '', finalUrl: rawUrl };

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const resp = await fetch(parsed.toString(), {
        method: 'GET',
        redirect: 'follow',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; AdvanceToolkitBot/1.0; +https://www.linkedin.com/in/bikash-ahammed-b351b7443)',
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        signal: ctrl.signal,
      });
      if (!resp.ok || !isSafePublicUrl(resp.url || parsed.toString())) {
        return { ok: false, html: '', finalUrl: resp.url || rawUrl };
      }
      const ct = (resp.headers.get('content-type') || '').toLowerCase();
      if (ct && !ct.includes('text/html') && !ct.includes('application/xhtml')) {
        return { ok: false, html: '', finalUrl: resp.url || rawUrl };
      }
      const text = (await resp.text()).slice(0, 750_000);
      return { ok: true, html: text, finalUrl: resp.url || rawUrl };
    } catch {
      return { ok: false, html: '', finalUrl: rawUrl };
    } finally {
      clearTimeout(timer);
    }
  };

  app.post('/api/gmaps/scrape-socials', async (req, res) => {
    type FourSocialResult = {
      businessId?: string;
      jobId?: string;
      websiteDomain?: string;
      facebook: string;
      instagram: string;
      linkedin: string;
      twitterX: string;
      facebookUrls: string[];
      instagramUrls: string[];
      linkedinUrls: string[];
      twitterXUrls: string[];
      socialSourceUrl: string;
      scraped: boolean;
      status: 'Found' | 'Not Found' | 'Failed';
    };

    const rawJobs: unknown[] = Array.isArray(req.body?.jobs) ? req.body.jobs : [];
    const rawUrls: unknown[] = Array.isArray(req.body?.urls) ? req.body.urls : [];

    const scanSingleSite = async (siteUrl: string, expectedDomain?: string): Promise<FourSocialResult> => {
      const normalized = normalizePublicUrlInput(String(siteUrl || '').trim());
      if (!normalized || !isSafePublicUrl(normalized)) {
        return {
          facebook: '', instagram: '', linkedin: '', twitterX: '',
          facebookUrls: [], instagramUrls: [], linkedinUrls: [], twitterXUrls: [],
          socialSourceUrl: '', scraped: false, status: 'Failed',
        };
      }
      let targetDomain = String(expectedDomain || '').toLowerCase().replace(/^www\./, '');
      if (!targetDomain) {
        try {
          targetDomain = new URL(normalized).hostname.toLowerCase().replace(/^www\./, '');
        } catch {
          targetDomain = '';
        }
      }

      const page = await fetchBoundedPublicHtml(normalized, 6000);
      if (!page.ok || !page.html) {
        return {
          websiteDomain: targetDomain,
          facebook: '', instagram: '', linkedin: '', twitterX: '',
          facebookUrls: [], instagramUrls: [], linkedinUrls: [], twitterXUrls: [],
          socialSourceUrl: '', scraped: false, status: 'Failed',
        };
      }

      // Enforce strict same-site domain matching after redirects
      let finalHost = '';
      try {
        finalHost = new URL(page.finalUrl || normalized).hostname.toLowerCase().replace(/^www\./, '');
      } catch {
        finalHost = '';
      }
      if (targetDomain && finalHost && !isSameHostDomain(finalHost, targetDomain)) {
        return {
          websiteDomain: targetDomain,
          facebook: '', instagram: '', linkedin: '', twitterX: '',
          facebookUrls: [], instagramUrls: [], linkedinUrls: [], twitterXUrls: [],
          socialSourceUrl: '', scraped: true, status: 'Not Found',
        };
      }

      const data = extractFourSocialsFromHtml(page.html, page.finalUrl || normalized);
      const foundCount = [data.facebook.length, data.instagram.length, data.linkedin.length, data.twitterX.length].filter((n) => n > 0).length;

      if (foundCount < 2) {
        const contactMatch = page.html.match(/href=["']([^"']*?(?:contact|about)[^"']*?)["']/i);
        if (contactMatch?.[1]) {
          try {
            const nextUrl = new URL(contactMatch[1], page.finalUrl || normalized).toString();
            const nextHost = new URL(nextUrl).hostname.toLowerCase().replace(/^www\./, '');
            if (isSameHostDomain(nextHost, targetDomain || finalHost) && nextUrl !== page.finalUrl && isSafePublicUrl(nextUrl)) {
              const subPage = await fetchBoundedPublicHtml(nextUrl, 4500);
              if (subPage.ok && subPage.html) {
                const subHost = new URL(subPage.finalUrl || nextUrl).hostname.toLowerCase().replace(/^www\./, '');
                if (isSameHostDomain(subHost, targetDomain || finalHost)) {
                  const subData = extractFourSocialsFromHtml(subPage.html, subPage.finalUrl || nextUrl);
                  for (const u of subData.facebook) if (!data.facebook.includes(u) && data.facebook.length < 4) data.facebook.push(u);
                  for (const u of subData.instagram) if (!data.instagram.includes(u) && data.instagram.length < 4) data.instagram.push(u);
                  for (const u of subData.linkedin) if (!data.linkedin.includes(u) && data.linkedin.length < 4) data.linkedin.push(u);
                  for (const u of subData.twitterX) if (!data.twitterX.includes(u) && data.twitterX.length < 4) data.twitterX.push(u);
                  for (const s of subData.sourceUrls) if (!data.sourceUrls.includes(s)) data.sourceUrls.push(s);
                }
              }
            }
          } catch {
            // ignore subpage failure
          }
        }
      }

      const hasAny = Boolean(data.facebook.length || data.instagram.length || data.linkedin.length || data.twitterX.length);
      return {
        websiteDomain: targetDomain,
        facebook: data.facebook.join(' | '),
        instagram: data.instagram.join(' | '),
        linkedin: data.linkedin.join(' | '),
        twitterX: data.twitterX.join(' | '),
        facebookUrls: data.facebook,
        instagramUrls: data.instagram,
        linkedinUrls: data.linkedin,
        twitterXUrls: data.twitterX,
        socialSourceUrl: data.sourceUrls.join(' | '),
        scraped: true,
        status: hasAny ? 'Found' : 'Not Found',
      };
    };

    // Job-based API supporting strict Business ID + Job ID matching
    if (rawJobs.length > 0) {
      const jobs = rawJobs
        .map((j) => {
          const obj = (j && typeof j === 'object' ? j : {}) as Record<string, unknown>;
          return {
            businessId: String(obj.businessId || '').trim(),
            jobId: String(obj.jobId || '').trim(),
            websiteUrl: String(obj.websiteUrl || '').trim(),
            websiteDomain: String(obj.websiteDomain || '').trim(),
          };
        })
        .filter((j) => j.businessId && j.jobId && j.websiteUrl)
        .slice(0, 15);

      const jobResults: FourSocialResult[] = [];
      const concurrency = 4;
      let cursor = 0;
      await Promise.all(
        Array.from({ length: Math.min(concurrency, jobs.length) }, async () => {
          while (cursor < jobs.length) {
            const job = jobs[cursor++];
            const out = await scanSingleSite(job.websiteUrl, job.websiteDomain);
            jobResults.push({ ...out, businessId: job.businessId, jobId: job.jobId });
          }
        })
      );
      res.json({ ok: true, jobResults, platformsAllowed: ['Facebook', 'Instagram', 'LinkedIn', 'Twitter/X'] });
      return;
    }

    // Legacy URL-map API (strictly restricted to the 4 allowed platforms)
    const urls: string[] = Array.from(
      new Set<string>(
        rawUrls
          .map((u: unknown) => normalizePublicUrlInput(String(u || '').trim()))
          .filter((u: string) => Boolean(u) && isSafePublicUrl(u))
      )
    ).slice(0, 15);

    if (urls.length === 0) {
      res.json({ ok: true, results: {}, platformsAllowed: ['Facebook', 'Instagram', 'LinkedIn', 'Twitter/X'] });
      return;
    }

    const results: Record<string, FourSocialResult> = {};
    const concurrency = 4;
    let cursor = 0;
    await Promise.all(
      Array.from({ length: Math.min(concurrency, urls.length) }, async () => {
        while (cursor < urls.length) {
          const u = urls[cursor++];
          results[u] = await scanSingleSite(u);
        }
      })
    );

    res.json({ ok: true, results, platformsAllowed: ['Facebook', 'Instagram', 'LinkedIn', 'Twitter/X'] });
  });

  // =========================================================================
  // Deep Contact Enrichment (Phone Number & Official Website Recovery)
  // Zero fabricated data: every recovered field carries its real source URL.
  // =========================================================================
  const GMAPS_DIRECTORY_SKIP_HOSTS = new Set([
    'yelp.com', 'yellowpages.com', 'whitepages.com', 'mapquest.com', 'bbb.org',
    'tripadvisor.com', 'facebook.com', 'fb.com', 'instagram.com', 'linkedin.com',
    'twitter.com', 'x.com', 'youtube.com', 'tiktok.com', 'pinterest.com', 'threads.net',
    'angi.com', 'angieslist.com', 'homeadvisor.com', 'thumbtack.com', 'nextdoor.com',
    'foursquare.com', 'manta.com', 'superpages.com', 'chamberofcommerce.com',
    'wikipedia.org', 'wikidata.org', 'zoominfo.com', 'dnb.com', 'bloomberg.com',
    'glassdoor.com', 'indeed.com', 'opencorporates.com', 'buzzfile.com', 'map.yahoo.com',
    'google.com', 'bing.com', 'duckduckgo.com', 'apple.com', 'reddit.com', 'birdeye.com',
    'expertise.com', 'bark.com', 'porch.com', 'houzz.com', 'buildzoom.com', 'crunchbase.com',
    'apollo.io', 'rocketreach.co', 'kompass.com', 'hotfrog.com', 'merchantcircle.com',
    'dexknows.com', 'local.com', 'citysearch.com', 'brownbook.net', 'cybo.com', 'cylex.us.com',
    'usplaces.info', 'allbiz.com', 'showmelocal.com', 'ezlocal.com', 'n49.com', 'alignable.com',
    'trustpilot.com', 'sitejabber.com', 'consumerreports.org', 'indeed.co.uk', 'zillow.com',
    'realtor.com', 'redfin.com', 'trulia.com', 'apartments.com', 'loopnet.com', 'grubhub.com',
    'doordash.com', 'ubereats.com', 'opentable.com', 'seamless.com', 'amazon.com',
  ]);

  const isSkipDirectoryHost = (host: string): boolean => {
    const clean = String(host || '').toLowerCase().replace(/^(www|m|mobile|en)\./, '');
    if (!clean) return true;
    if (GMAPS_DIRECTORY_SKIP_HOSTS.has(clean)) return true;
    for (const d of GMAPS_DIRECTORY_SKIP_HOSTS) {
      if (clean.endsWith(`.${d}`)) return true;
    }
    return false;
  };

  const sanitizeExtractedPhone = (raw: string): string => {
    const trimmed = String(raw || '')
      .replace(/^tel:/i, '')
      .replace(/%20/g, ' ')
      .replace(/[^\d+()\-\s.]/g, '')
      .trim()
      .replace(/\s+/g, ' ');
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) return '';
    // Reject obvious placeholder/fake/year sequences
    if (/^(\d)\1{6,}$/.test(digits)) return '';
    if (digits.endsWith('0000000') || digits === '1234567890' || digits === '5555555555') return '';
    if (digits.length === 10 && digits.slice(3, 6) === '555' && Number(digits.slice(6)) >= 100 && Number(digits.slice(6)) <= 199) {
      return '';
    }
    return trimmed.slice(0, 26);
  };

  const extractPhonesFromHtmlStrict = (html: string): string[] => {
    const raw = String(html || '');
    const found: string[] = [];
    const seenDigits = new Set<string>();
    const add = (cand: string) => {
      const clean = sanitizeExtractedPhone(cand);
      if (!clean) return;
      const d = clean.replace(/\D/g, '').slice(-10);
      if (d.length < 7 || seenDigits.has(d)) return;
      seenDigits.add(d);
      found.push(clean);
    };

    // 1. tel: links (highest confidence)
    for (const m of raw.matchAll(/href=["']tel:([^"'#?]+)["']/gi)) {
      if (m[1]) add(m[1]);
    }
    // 2. JSON-LD telephone fields
    for (const m of raw.matchAll(/"telephone"\s*:\s*"([^"]{7,30})"/gi)) {
      if (m[1]) add(m[1]);
    }
    // 3. Visible text phone numbers (skip scripts/styles)
    if (found.length === 0) {
      const text = raw
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/gi, ' ');
      const rx = /(?:\+?\d{1,3}[\s.\-]?)?(?:\(\d{2,4}\)[\s.\-]?|\d{2,4}[\s.\-])\d{3,4}[\s.\-]\d{4}\b/g;
      for (const m of text.matchAll(rx)) {
        if (m[0]) {
          add(m[0]);
          if (found.length >= 3) break;
        }
      }
    }
    return found;
  };

  const unwrapSearchRedirectUrl = (rawHref: string): string => {
    const s = String(rawHref || '').replace(/&amp;/gi, '&').trim();
    if (!s) return '';
    try {
      const full = s.startsWith('//') ? `https:${s}` : s;
      const u = new URL(full);
      if (u.hostname.includes('duckduckgo.com') && u.searchParams.get('uddg')) {
        return decodeURIComponent(u.searchParams.get('uddg')!);
      }
      if (u.hostname.includes('bing.com') && u.pathname.startsWith('/ck/')) {
        const uParam = u.searchParams.get('u') || '';
        if (uParam.startsWith('a1')) {
          const decoded = Buffer.from(uParam.slice(2).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
          if (/^https?:\/\//i.test(decoded)) return decoded;
        }
      }
      return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : '';
    } catch {
      return '';
    }
  };

  const nameTokens = (name: string): string[] =>
    String(name || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3 && !['the', 'and', 'inc', 'llc', 'ltd', 'corp', 'co', 'services', 'service', 'company'].includes(t));

  const scoreWebsiteMatch = (urlStr: string, snippetText: string, bizName: string): number => {
    let host = '';
    try {
      host = new URL(urlStr).hostname.toLowerCase().replace(/^www\./, '');
    } catch {
      return -1;
    }
    if (isSkipDirectoryHost(host)) return -1;
    const tokens = nameTokens(bizName);
    if (!tokens.length) return 0;
    const compactHost = host.replace(/[^a-z0-9]/g, '');
    const lowSnippet = snippetText.toLowerCase();
    let score = 0;
    for (const t of tokens) {
      if (compactHost.includes(t)) score += 6;
      else if (lowSnippet.includes(t)) score += 2;
    }
    // Prefer homepage / shallow URLs over deep blog articles
    try {
      const pathLen = new URL(urlStr).pathname.replace(/\/+$/, '').split('/').filter(Boolean).length;
      if (pathLen === 0) score += 4;
      else if (pathLen === 1) score += 1;
      else score -= 2;
    } catch {
      // ignore
    }
    return score;
  };

  const fetchPublicSearchResults = async (
    queryText: string
  ): Promise<Array<{ url: string; text: string; searchUrl: string }>> => {
    const out: Array<{ url: string; text: string; searchUrl: string }> = [];
    const ddgUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(queryText)}&kl=us-en`;
    const bingUrl = `https://www.bing.com/search?q=${encodeURIComponent(queryText)}&mkt=en-US&count=8`;

    for (const sUrl of [ddgUrl, bingUrl]) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 7000);
      try {
        const resp = await fetch(sUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
            Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
            'Accept-Language': 'en-US,en;q=0.9',
          },
          signal: ctrl.signal,
        });
        if (!resp.ok) continue;
        const html = (await resp.text()).slice(0, 400_000);
        if (sUrl.includes('duckduckgo')) {
          const blocks = html.split(/class="result\s/i).slice(1, 10);
          for (const b of blocks) {
            const hrefM = b.match(/class="result__a"[^>]*href="([^"]+)"/i);
            const titleM = b.match(/class="result__a"[^>]*>([\s\S]*?)<\/a>/i);
            const snipM = b.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/(?:a|div)>/i);
            const cleanUrl = hrefM?.[1] ? unwrapSearchRedirectUrl(hrefM[1]) : '';
            const cleanText = `${titleM?.[1] || ''} ${snipM?.[1] || ''}`.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
            if (cleanUrl && isSafePublicUrl(cleanUrl)) {
              out.push({ url: cleanUrl, text: cleanText, searchUrl: sUrl });
            }
          }
        } else {
          const blocks = html.split(/<li class="b_algo"/i).slice(1, 10);
          for (const b of blocks) {
            const hrefM = b.match(/<h2[^>]*><a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
            const snipM = b.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
            const cleanUrl = hrefM?.[1] ? unwrapSearchRedirectUrl(hrefM[1]) : '';
            const cleanText = `${hrefM?.[2] || ''} ${snipM?.[1] || ''}`.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
            if (cleanUrl && isSafePublicUrl(cleanUrl)) {
              out.push({ url: cleanUrl, text: cleanText, searchUrl: sUrl });
            }
          }
        }
        if (out.length >= 3) break;
      } catch {
        // continue to fallback engine
      } finally {
        clearTimeout(timer);
      }
    }
    return out;
  };

  app.post('/api/gmaps/enrich-contacts', async (req, res) => {
    const rawItems: unknown[] = Array.isArray(req.body?.items) ? req.body.items : [];
    const usePlacesFallback = Boolean(req.body?.usePlacesFallback);
    const customApiKey = String(req.body?.customApiKey || req.header('X-Custom-Api-Key') || '').trim();
    const apiKey = customApiKey || getServerMapsApiKey();

    const items = rawItems
      .map((x) => {
        const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
        return {
          businessId: String(o.businessId || '').trim(),
          businessName: String(o.businessName || '').trim(),
          city: String(o.city || '').trim(),
          state: String(o.state || '').trim(),
          country: String(o.country || '').trim(),
          address: String(o.address || '').trim(),
          phoneNumber: String(o.phoneNumber || '').trim(),
          websiteUrl: String(o.websiteUrl || '').trim(),
        };
      })
      .filter((i) => i.businessId && i.businessName)
      .slice(0, 12);

    type EnrichResult = {
      businessId: string;
      phoneNumber: string;
      phoneSourceUrl: string;
      phoneVerificationStatus: 'Verified' | 'Unverified' | 'Missing';
      websiteUrl: string;
      websiteSourceUrl: string;
      websiteVerificationStatus: 'Verified' | 'Unverified' | 'Missing';
      rating: string;
      reviewCount: string;
      method: string;
    };

    const crawlWebsiteForPhone = async (siteUrl: string): Promise<{ phone: string; sourceUrl: string } | null> => {
      const normalized = normalizePublicUrlInput(siteUrl);
      if (!normalized || !isSafePublicUrl(normalized)) return null;
      const home = await fetchBoundedPublicHtml(normalized, 6000);
      if (!home.ok || !home.html) return null;
      const homePhones = extractPhonesFromHtmlStrict(home.html);
      if (homePhones.length > 0) {
        return { phone: homePhones[0], sourceUrl: home.finalUrl || normalized };
      }
      // Crawl up to 2 contact/about/location subpages on same domain
      const baseHost = (() => {
        try { return new URL(home.finalUrl || normalized).hostname; } catch { return ''; }
      })();
      const subLinks = new Set<string>();
      for (const m of home.html.matchAll(/href=["']([^"']*?(?:contact|about|location|call|reach)[^"']*?)["']/gi)) {
        if (!m[1]) continue;
        try {
          const abs = new URL(m[1], home.finalUrl || normalized).toString();
          if (abs === home.finalUrl || !isSafePublicUrl(abs)) continue;
          const h = new URL(abs).hostname;
          if (baseHost && isSameHostDomain(h, baseHost)) {
            subLinks.add(abs);
            if (subLinks.size >= 2) break;
          }
        } catch {
          // ignore
        }
      }
      for (const subUrl of subLinks) {
        const sub = await fetchBoundedPublicHtml(subUrl, 4500);
        if (!sub.ok || !sub.html) continue;
        const subPhones = extractPhonesFromHtmlStrict(sub.html);
        if (subPhones.length > 0) {
          return { phone: subPhones[0], sourceUrl: sub.finalUrl || subUrl };
        }
      }
      return null;
    };

    const enrichOne = async (item: (typeof items)[number]): Promise<EnrichResult> => {
      let phoneNumber = item.phoneNumber;
      let phoneSourceUrl = '';
      let phoneVerificationStatus: EnrichResult['phoneVerificationStatus'] = phoneNumber ? 'Verified' : 'Missing';
      let websiteUrl = item.websiteUrl;
      let websiteSourceUrl = '';
      let websiteVerificationStatus: EnrichResult['websiteVerificationStatus'] = websiteUrl ? 'Verified' : 'Missing';
      let rating = '';
      let reviewCount = '';
      const methods: string[] = [];

      // Stage 1: Crawl existing official website for phone
      if (websiteUrl && !phoneNumber) {
        const hit = await crawlWebsiteForPhone(websiteUrl);
        if (hit) {
          phoneNumber = hit.phone;
          phoneSourceUrl = hit.sourceUrl;
          phoneVerificationStatus = 'Verified';
          methods.push('Website Crawl');
        }
      }

      // Stage 2: Google Places API (New) lookup in ai Mode when still missing phone/website
      if (usePlacesFallback && apiKey && (!phoneNumber || !websiteUrl)) {
        try {
          const q = [item.businessName, item.address || [item.city, item.state, item.country].filter(Boolean).join(', ')]
            .filter(Boolean)
            .join(' ');
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 9000);
          try {
            const pResp = await fetch('https://places.googleapis.com/v1/places:searchText', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-Goog-Api-Key': apiKey,
                'X-Goog-FieldMask': 'places.displayName,places.nationalPhoneNumber,places.internationalPhoneNumber,places.websiteUri,places.googleMapsUri,places.rating,places.userRatingCount',
              },
              body: JSON.stringify({ textQuery: q, pageSize: 3, languageCode: 'en' }),
              signal: ctrl.signal,
            });
            if (pResp.ok) {
              const pData = (await pResp.json()) as { places?: Array<Record<string, unknown>> };
              const tokens = nameTokens(item.businessName);
              const match = (pData.places || []).find((pl) => {
                const pName = String((pl.displayName as { text?: string } | undefined)?.text || '').toLowerCase();
                if (!tokens.length) return true;
                return tokens.some((t) => pName.includes(t));
              });
              if (match) {
                const pUri = String(match.googleMapsUri || '');
                const pPhone = String(match.nationalPhoneNumber || match.internationalPhoneNumber || '').trim();
                const pWeb = String(match.websiteUri || '').trim();
                if (!phoneNumber && pPhone) {
                  phoneNumber = pPhone;
                  phoneSourceUrl = pUri;
                  phoneVerificationStatus = 'Verified';
                  methods.push('Google Places');
                }
                if (!websiteUrl && pWeb && isSafePublicUrl(pWeb)) {
                  websiteUrl = pWeb;
                  websiteSourceUrl = pUri;
                  websiteVerificationStatus = 'Verified';
                  methods.push('Google Places');
                }
                if (typeof match.rating === 'number' && Number.isFinite(match.rating)) {
                  rating = match.rating.toFixed(1);
                }
                if (typeof match.userRatingCount === 'number' && Number.isFinite(match.userRatingCount)) {
                  reviewCount = String(Math.round(match.userRatingCount));
                }
              }
            }
          } finally {
            clearTimeout(timer);
          }
        } catch {
          // continue to Stage 3
        }
      }

      // Stage 3: Public web search recovery for missing website or phone
      if (!phoneNumber || !websiteUrl) {
        const loc = [item.city, item.state].filter(Boolean).join(' ') || item.country;
        const searchQuery = `"${item.businessName}" ${loc}${!phoneNumber ? ' phone' : ' official website'}`.trim();
        const searchHits = await fetchPublicSearchResults(searchQuery);

        if (!websiteUrl && searchHits.length > 0) {
          let bestUrl = '';
          let bestScore = 3; // Require strong name match
          for (const h of searchHits) {
            const sc = scoreWebsiteMatch(h.url, h.text, item.businessName);
            if (sc > bestScore) {
              bestScore = sc;
              try {
                const u = new URL(h.url);
                bestUrl = `${u.protocol}//${u.hostname}`;
              } catch {
                bestUrl = h.url;
              }
            }
          }
          if (bestUrl) {
            websiteUrl = bestUrl;
            websiteSourceUrl = searchHits[0].searchUrl;
            websiteVerificationStatus = 'Unverified';
            methods.push('Web Search');
          }
        }

        // Extract phone from snippets mentioning business name tokens
        if (!phoneNumber && searchHits.length > 0) {
          const tokens = nameTokens(item.businessName);
          for (const h of searchHits) {
            const low = h.text.toLowerCase();
            if (tokens.length && !tokens.some((t) => low.includes(t))) continue;
            const phones = extractPhonesFromHtmlStrict(h.text);
            if (phones.length > 0) {
              phoneNumber = phones[0];
              phoneSourceUrl = h.url || h.searchUrl;
              phoneVerificationStatus = 'Unverified';
              methods.push('Web Snippet');
              break;
            }
          }
        }

        // Stage 4: If Stage 3 discovered a website and phone is still missing, crawl it immediately!
        if (websiteUrl && !phoneNumber) {
          const hit = await crawlWebsiteForPhone(websiteUrl);
          if (hit) {
            phoneNumber = hit.phone;
            phoneSourceUrl = hit.sourceUrl;
            phoneVerificationStatus = 'Verified';
            methods.push('Discovered Website Crawl');
          }
        }
      }

      return {
        businessId: item.businessId,
        phoneNumber,
        phoneSourceUrl,
        phoneVerificationStatus,
        websiteUrl,
        websiteSourceUrl,
        websiteVerificationStatus,
        rating,
        reviewCount,
        method: Array.from(new Set(methods)).join(' + '),
      };
    };

    const results: EnrichResult[] = [];
    const concurrency = 3;
    let cursor = 0;
    await Promise.all(
      Array.from({ length: Math.min(concurrency, items.length) }, async () => {
        while (cursor < items.length) {
          const it = items[cursor++];
          results.push(await enrichOne(it));
        }
      })
    );

    res.json({ ok: true, results });
  });

  const serverBootBuildId = (() => {
    try {
      const vPath = path.resolve(__dirname, 'dist', 'version.json');
      if (process.env.NODE_ENV === 'production' && fs.existsSync(vPath)) {
        const parsed = JSON.parse(fs.readFileSync(vPath, 'utf8'));
        if (parsed?.buildId) return String(parsed.buildId);
      }
    } catch {
      // fallback below
    }
    return `dev-${Date.now()}`;
  })();

  app.post('/api/profile-name-extractor', async (req, res) => {
    try {
      const rawUrls = Array.isArray(req.body?.urls) ? req.body.urls : [];
      const uniqueTargets = Array.from(
        new Set(
          rawUrls
            .map((u: unknown) => normalizePublicUrlInput(String(u || '')))
            .filter((u: string) => Boolean(u) && isSafePublicUrl(u))
        )
      ).slice(0, 40) as string[];

      if (uniqueTargets.length === 0) {
        return res.json({ ok: true, results: [] });
      }

      const decodeEntities = (input: string): string => {
        const named: Record<string, string> = {
          amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
          mdash: '—', ndash: '–', hellip: '…', copy: '©', reg: '®', trade: '™',
          rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“',
        };
        return String(input || '')
          .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
            const c = parseInt(hex, 16);
            return Number.isFinite(c) && c > 0 ? String.fromCodePoint(c) : '';
          })
          .replace(/&#(\d+);/g, (_m, dec) => {
            const c = parseInt(dec, 10);
            return Number.isFinite(c) && c > 0 ? String.fromCodePoint(c) : '';
          })
          .replace(/&([a-z]+);/gi, (m, name) => named[String(name).toLowerCase()] || m)
          .replace(/\s+/g, ' ')
          .trim();
      };

      const detectPlatform = (rawUrl: string): string => {
        try {
          const h = new URL(rawUrl).hostname.toLowerCase().replace(/^(www\.|m\.|mbasic\.|mobile\.|web\.)/, '');
          if (h === 'facebook.com' || h === 'fb.com' || h === 'fb.me') return 'Facebook';
          if (h === 'linkedin.com' || h.endsWith('.linkedin.com') || h === 'lnkd.in') return 'LinkedIn';
          if (h === 'twitter.com' || h === 'x.com') return 'X (Twitter)';
          if (h === 'instagram.com' || h === 'instagr.am') return 'Instagram';
          return 'Website';
        } catch {
          return 'Website';
        }
      };

      const extractFacebookPeopleSlugName = (urlStr: string): string => {
        try {
          const u = new URL(urlStr);
          const m = u.pathname.match(/^\/people\/([^/]+)\/\d+/i);
          if (!m?.[1]) return '';
          const decoded = decodeURIComponent(m[1])
            .replace(/[-_]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
          if (!decoded || decoded.length < 2 || /^\d+$/.test(decoded)) return '';
          return decoded.slice(0, 120);
        } catch {
          return '';
        }
      };

      const looksLikeLocationOrTagline = (part: string): boolean => {
        const s = String(part || '').trim();
        if (!s) return false;
        // e.g. "North Canton OH", "Dhaka, Bangladesh", "New York, NY", "London, UK", "Los Angeles CA"
        if (/\b[A-Z]{2}\s*$/.test(s) && s.split(/\s+/).length <= 5) return true;
        if (/,\s*[A-Za-z][A-Za-z .'-]{1,28}$/.test(s)) return true;
        if (/^(home|about|photos|videos|posts|reels|community|shop|reviews|official|official page|page|profile|public figure|digital creator|local business|blog|personal blog)$/i.test(s)) return true;
        return false;
      };

      const isLoginOrBlockTitle = (raw: string): boolean => {
        const s = decodeEntities(String(raw || '')).trim();
        if (!s) return true;
        return (
          /\blog\s*in(?:\s*to|to)?\s*(?:facebook|instagram|linkedin|twitter|x)\b/i.test(s) ||
          /\blog\s*in\s*or\s*sign\s*up\b/i.test(s) ||
          /\bsign\s*(?:up|in)\s*(?:for|to)\s*(?:facebook|instagram|linkedin|twitter|x)\b/i.test(s) ||
          /\bsee\s+posts,?\s*photos\s+and\s+more\b/i.test(s) ||
          /\b(?:content|this\s+page)\s+isn'?t\s+available\b/i.test(s) ||
          /\b(?:page\s+not\s+found|something\s+went\s+wrong|just\s+a\s+moment|attention\s+required|security\s+check|access\s+denied|confirm\s+your\s+identity|account\s+temporarily\s+unavailable|join\s+or\s+log\s+in)\b/i.test(s) ||
          /^facebook\s*[-|—–]\s*(?:log\s*in|sign\s*up)/i.test(s) ||
          /^(?:log\s*in|login|sign\s*in|sign\s*up|error|404|403|redirecting|checkpoint|facebook|instagram|linkedin|twitter|x|cloudflare|home|welcome|untitled)$/i.test(s)
        );
      };

      const isLoginWallHtml = (html: string, platform: string, titleHint = '', ogTitleHint = ''): boolean => {
        if (isLoginOrBlockTitle(titleHint) && isLoginOrBlockTitle(ogTitleHint)) {
          if (platform !== 'Facebook') return Boolean(titleHint || ogTitleHint);
          if (/\blog\s*in(?:to|\s+to)?\s*facebook|log\s*in\s*or\s*sign\s*up|see\s+posts,?\s*photos\s+and\s+more|login_form|checkpoint/i.test(html.slice(0, 180000))) {
            return true;
          }
          if (titleHint || ogTitleHint) return true;
        }
        if (platform === 'Facebook') {
          const head = html.slice(0, 60000);
          if (/<title[^>]*>\s*(?:log\s*in(?:to|\s+to)?\s*facebook|facebook\s*[-|—–]\s*log\s*in)/i.test(head)) return true;
        }
        return false;
      };

      const cleanExtractedTitle = (rawTitle: string, platform: string, hintUrl = ''): string => {
        let title = decodeEntities(rawTitle);
        if (!title || isLoginOrBlockTitle(title)) return '';
        if (platform === 'Facebook') {
          title = title
            .replace(/\s*\|\s*Facebook\s*$/i, '')
            .replace(/\s*-\s*Facebook\s*$/i, '')
            .replace(/\s*\|\s*Home\s*$/i, '')
            .replace(/\s*-\s*Posts\s*$/i, '')
            .replace(/^\(\d+\+?\)\s*/, '')
            .trim();
          if (isLoginOrBlockTitle(title)) return '';
          // Strip trailing location / category suffix such as "Maggie Klintworth | North Canton OH"
          const pipeParts = title.split(/\s*[|·•]\s*/).map((p) => p.trim()).filter(Boolean);
          if (pipeParts.length >= 2) {
            const first = pipeParts[0];
            const tail = pipeParts.slice(1).join(' | ');
            const slugHint = hintUrl ? extractFacebookPeopleSlugName(hintUrl).toLowerCase() : '';
            if (
              (slugHint && first.toLowerCase() === slugHint) ||
              looksLikeLocationOrTagline(tail) ||
              (first.length >= 2 && first.length <= 60 && tail.length <= 60)
            ) {
              title = first;
            }
          } else {
            const dashMatch = title.match(/^(.{2,60}?)\s+[-—–]\s+(.{2,55})$/);
            if (dashMatch && looksLikeLocationOrTagline(dashMatch[2])) {
              title = dashMatch[1].trim();
            }
          }
          // Strip trailing parenthetical city/location like "John Doe (Dhaka, Bangladesh)"
          const parenMatch = title.match(/^(.{2,60}?)\s*\(([^()]{2,45})\)\s*$/);
          if (parenMatch && looksLikeLocationOrTagline(parenMatch[2])) {
            title = parenMatch[1].trim();
          }
        } else if (platform === 'LinkedIn') {
          title = title
            .replace(/\s*\|\s*LinkedIn\s*$/i, '')
            .replace(/\s*-\s*LinkedIn\s*$/i, '')
            .replace(/\s*on LinkedIn.*$/i, '')
            .trim();
        } else if (platform === 'Instagram') {
          const m = title.match(/^([^(•]+?)\s*\(@[a-z0-9._]+\)/i);
          title = m?.[1]
            ? m[1].trim()
            : title.replace(/\s*[•|—-]\s*Instagram.*$/i, '').replace(/\s*\(@[a-z0-9._]+\)\s*$/i, '').trim();
        } else if (platform === 'X (Twitter)') {
          const m = title.match(/^([^(]+?)\s*\(@[a-z0-9_]+\)\s*(?:\/|\||on)/i);
          title = m?.[1]
            ? m[1].trim()
            : title.replace(/\s*(?:\/|\||on)\s*(?:X|Twitter).*$/i, '').replace(/\s*\(@[a-z0-9_]+\)\s*$/i, '').trim();
        } else {
          const parts = title.split(/\s+[|—–]\s+|\s+-\s+/);
          if (parts.length >= 2) {
            const first = parts[0].trim();
            const last = parts[parts.length - 1].trim();
            if (/^(home|welcome|official site|official website)$/i.test(first) && last.length >= 2 && last.length <= 60) {
              title = last;
            } else if (first.length >= 2 && first.length <= 55) {
              title = first;
            }
          }
        }
        if (title.length < 2 || isLoginOrBlockTitle(title)) {
          return '';
        }
        return title.slice(0, 120).trim();
      };

      const extractNameFromHtml = (
        html: string,
        platform: string,
        hintUrl = ''
      ): { fetchedName: string; ogTitle: string; loginBlocked: boolean } => {
        const pickMeta = (attr: string, val: string): string => {
          const re = new RegExp(`<meta[^>]+${attr}=["']${val}["'][^>]+content=["']([^"']{1,400})["'][^>]*>`, 'i');
          const reRev = new RegExp(`<meta[^>]+content=["']([^"']{1,400})["'][^>]+${attr}=["']${val}["'][^>]*>`, 'i');
          const m = html.match(re) || html.match(reRev);
          return m ? decodeEntities(m[1]) : '';
        };
        const ogSiteName = pickMeta('property', 'og:site_name');
        const appName = pickMeta('name', 'application-name');
        const ogTitle = pickMeta('property', 'og:title');
        const twTitle = pickMeta('name', 'twitter:title');
        const ogDesc = pickMeta('property', 'og:description');
        const metaDesc = pickMeta('name', 'description');
        const titleMatch = html.match(/<title[^>]*>([\s\S]{1,300}?)<\/title>/i);
        const rawTitle = titleMatch ? decodeEntities(titleMatch[1].replace(/<[^>]+>/g, ' ')) : '';
        const candidates = platform === 'Website'
          ? [ogSiteName, appName, rawTitle, ogTitle, twTitle]
          : [ogTitle, twTitle, rawTitle, ogSiteName];
        for (const c of candidates) {
          const cleaned = cleanExtractedTitle(c, platform, hintUrl);
          if (cleaned) {
            return {
              fetchedName: cleaned,
              ogTitle: cleanExtractedTitle(ogTitle || twTitle || rawTitle, platform, hintUrl),
              loginBlocked: false,
            };
          }
        }
        // Facebook fallback from og:description / meta description e.g. "Michelle Beyer. 51 followers · 1 talking about this."
        if (platform === 'Facebook') {
          for (const d of [ogDesc, metaDesc]) {
            if (!d || isLoginOrBlockTitle(d)) continue;
            const descMatch = d.match(/^([^.,|·•]{2,70}?)(?:,\s*[A-Za-z .'-]{2,40})?\.\s+\d[\d,.kKmM]*\s+(?:followers?|likes?|members?)/i);
            if (descMatch?.[1]) {
              const cleaned = cleanExtractedTitle(descMatch[1], platform, hintUrl);
              if (cleaned) return { fetchedName: cleaned, ogTitle: '', loginBlocked: false };
            }
          }
          if (hintUrl) {
            const slugFallback = extractFacebookPeopleSlugName(hintUrl);
            if (slugFallback && !isLoginOrBlockTitle(slugFallback)) {
              return { fetchedName: slugFallback, ogTitle: '', loginBlocked: false };
            }
          }
        }
        const loginBlocked = isLoginWallHtml(html, platform, rawTitle, ogTitle || twTitle);
        return { fetchedName: '', ogTitle: '', loginBlocked };
      };

      const normalizeValidIsoDate = (raw: string): string => {
        const s = String(raw || '').trim();
        if (!s) return '';
        const isoMatch = s.match(/^(\d{4}-\d{2}-\d{2})(?:[T\s]|$)/);
        const candidate = isoMatch ? isoMatch[1] : s;
        const parsed = Date.parse(candidate);
        if (!Number.isFinite(parsed)) return '';
        const d = new Date(parsed);
        const year = d.getUTCFullYear();
        const maxYear = new Date().getUTCFullYear() + 1;
        if (year < 2004 || year > maxYear) return '';
        if (parsed > Date.now() + 86400000) return '';
        return d.toISOString().slice(0, 10);
      };

      const extractLastPostDateFromHtml = (html: string, platform = ''): string => {
        const source = String(html || '');
        if (!source) return '';
        const candidates: string[] = [];
        const isFacebook = platform === 'Facebook';

        // Non-Facebook pages can trust article meta dates; on Facebook, article:modified_time / og:updated_time
        // are often server/cache timestamps rather than actual post dates, so exclude them on Facebook.
        const metaProps: Array<[string, string]> = isFacebook
          ? [['property', 'article:published_time'], ['name', 'article:published_time'], ['itemprop', 'datePublished']]
          : [
              ['property', 'article:modified_time'],
              ['property', 'article:published_time'],
              ['property', 'og:updated_time'],
              ['name', 'article:modified_time'],
              ['name', 'article:published_time'],
              ['name', 'pubdate'],
              ['name', 'publish-date'],
              ['name', 'date'],
              ['itemprop', 'dateModified'],
              ['itemprop', 'datePublished'],
            ];
        for (const [attr, val] of metaProps) {
          const esc = val.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const re = new RegExp(`<meta[^>]+${attr}=["']${esc}["'][^>]+content=["']([^"']{4,64})["'][^>]*>`, 'i');
          const reRev = new RegExp(`<meta[^>]+content=["']([^"']{4,64})["'][^>]+${attr}=["']${esc}["'][^>]*>`, 'i');
          const m = source.match(re) || source.match(reRev);
          if (m?.[1]) candidates.push(m[1]);
        }

        // JSON-LD strict publication keys (exclude noisy generic updated_time / created_time on Facebook)
        const ldRe = isFacebook
          ? /"(?:datePublished|uploadDate)"\s*:\s*"([^"]{4,64})"/gi
          : /"(?:dateModified|datePublished|uploadDate|dateCreated|updated_time|created_time)"\s*:\s*"([^"]{4,64})"/gi;
        let ldMatch: RegExpExecArray | null;
        while ((ldMatch = ldRe.exec(source)) !== null) {
          if (ldMatch[1]) candidates.push(ldMatch[1]);
          if (candidates.length > 40) break;
        }

        const timeRe = /<time[^>]+datetime=["']([^"']{4,64})["'][^>]*>/gi;
        let timeMatch: RegExpExecArray | null;
        while ((timeMatch = timeRe.exec(source)) !== null) {
          if (timeMatch[1]) candidates.push(timeMatch[1]);
          if (candidates.length > 60) break;
        }

        // Strictly post-scoped Unix epoch seconds (exclude generic "timestamp" / "updated_time" which match FB runtime/script build epochs)
        const nowSec = Math.floor(Date.now() / 1000) + 86400;
        const minSec = 1072915200; // 2004-01-01T00:00:00Z
        const epochPatterns = [
          /"(?:creation_time|publish_time|published_time|last_post_time|story_time)"\s*:\s*(\d{10})\b/gi,
          /data-utime=["'](\d{10})["']/gi,
        ];
        for (const epRe of epochPatterns) {
          let epMatch: RegExpExecArray | null;
          let count = 0;
          while ((epMatch = epRe.exec(source)) !== null && count < 40) {
            const sec = Number(epMatch[1]);
            if (Number.isFinite(sec) && sec >= minSec && sec <= nowSec) {
              candidates.push(new Date(sec * 1000).toISOString());
              count++;
            }
          }
        }

        const abbrRe = /<abbr[^>]*>([^<]{4,40})<\/abbr>/gi;
        let abbrMatch: RegExpExecArray | null;
        let abbrCount = 0;
        while ((abbrMatch = abbrRe.exec(source)) !== null && abbrCount < 20) {
          const txt = String(abbrMatch[1] || '').trim();
          if (/\b20\d{2}\b/.test(txt)) {
            candidates.push(txt);
            abbrCount++;
          }
        }
        let latest = '';
        for (const raw of candidates) {
          const iso = normalizeValidIsoDate(raw);
          if (iso && (!latest || iso > latest)) latest = iso;
        }
        return latest;
      };

      const detectFacebookEntityType = (html: string, isLoginBlocked = false): string => {
        const source = String(html || '');
        if (!source || isLoginBlocked) return '';
        if (/"(?:category_name|page_id|business_category|followers_count|is_verified_page)"/i.test(source) ||
            /\b(?:likes?\s+this|talking about this|followers|Local business|Company|Organization|Product\/service|Public figure|Digital creator|Restaurant|Shopping & retail)\b/i.test(source.slice(0, 120000))) {
          return 'Page';
        }
        if (/"(?:profile_owner|userID|ACCOUNT_ID)"/i.test(source)) {
          return 'Profile';
        }
        return '';
      };

      const fetchCandidateHtml = async (startUrl: string, platform: string) => {
        let currentUrl = startUrl;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 7500);
        try {
          for (let hop = 0; hop < 4; hop++) {
            if (!isSafePublicUrl(currentUrl)) {
              return { finalUrl: currentUrl, html: '', status: 'Blocked' };
            }
            const parsed = new URL(currentUrl);
            const publicIp = await resolvePublicTargetIp(parsed.hostname);
            if (!publicIp) {
              return { finalUrl: currentUrl, html: '', status: 'Unreachable' };
            }
            const resp = await fetch(currentUrl, {
              method: 'GET',
              redirect: 'manual',
              signal: controller.signal,
              headers: {
                'User-Agent': platform === 'Facebook'
                  ? 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)'
                  : 'Mozilla/5.0 (compatible; ResearchToolkitBot/1.0; +https://example.com)',
                Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
                'Accept-Language': 'en-US,en;q=0.9',
              },
            });
            if (resp.status >= 300 && resp.status < 400) {
              const loc = resp.headers.get('location');
              if (!loc) break;
              const nextUrl = new URL(loc, currentUrl).toString();
              if (!isSafePublicUrl(nextUrl)) {
                return { finalUrl: nextUrl, html: '', status: 'Blocked' };
              }
              currentUrl = nextUrl;
              continue;
            }
            const cType = String(resp.headers.get('content-type') || '').toLowerCase();
            if (!resp.ok || (cType && !cType.includes('text/html') && !cType.includes('xhtml'))) {
              return { finalUrl: currentUrl, html: '', status: resp.ok ? 'Parsed' : `HTTP ${resp.status}` };
            }
            const maxBytes = platform === 'Facebook' ? 327680 : 163840;
            const reader = resp.body?.getReader();
            let html = '';
            if (reader) {
              const decoder = new TextDecoder('utf-8');
              let bytes = 0;
              while (bytes < maxBytes) {
                const { done, value } = await reader.read();
                if (done || !value) break;
                bytes += value.byteLength;
                html += decoder.decode(value, { stream: true });
                if (platform !== 'Facebook' && /<\/head>/i.test(html) && extractLastPostDateFromHtml(html, platform)) break;
              }
              try { await reader.cancel(); } catch { /* ignore */ }
            } else {
              html = (await resp.text()).slice(0, maxBytes);
            }
            return { finalUrl: currentUrl, html, status: 'OK' };
          }
          return { finalUrl: currentUrl, html: '', status: 'Parsed' };
        } catch {
          return { finalUrl: currentUrl, html: '', status: 'Parsed' };
        } finally {
          clearTimeout(timer);
        }
      };

      const fetchSingleName = async (targetUrl: string) => {
        const platform = detectPlatform(targetUrl);
        const candidates = [targetUrl];
        if (platform === 'Facebook') {
          try {
            const u = new URL(targetUrl);
            const mbasic = `https://mbasic.facebook.com${u.pathname}${u.search}`;
            const mob = `https://m.facebook.com${u.pathname}${u.search}`;
            if (!candidates.includes(mbasic)) candidates.push(mbasic);
            if (!candidates.includes(mob)) candidates.push(mob);
          } catch { /* ignore */ }
        }

        let bestName = '';
        let bestOg = '';
        let bestDate = '';
        let bestType = '';
        let bestFinalUrl = targetUrl;
        let lastStatus = 'Parsed';
        let anyLoginBlocked = false;

        for (const cand of candidates) {
          let got = await fetchCandidateHtml(cand, platform);
          // Retry once for transient empty response on primary Facebook URL
          if (platform === 'Facebook' && !got.html && cand === targetUrl && got.status !== 'Blocked') {
            await new Promise((r) => setTimeout(r, 250));
            got = await fetchCandidateHtml(cand, platform);
          }
          if (got.finalUrl) bestFinalUrl = got.finalUrl;
          lastStatus = got.status;
          if (!got.html) continue;
          const { fetchedName, ogTitle, loginBlocked } = extractNameFromHtml(got.html, platform, got.finalUrl || targetUrl);
          if (loginBlocked) anyLoginBlocked = true;
          const lastPostDate = loginBlocked ? '' : extractLastPostDateFromHtml(got.html, platform);
          const detectedType = platform === 'Facebook' ? detectFacebookEntityType(got.html, loginBlocked) : '';
          if (fetchedName && !bestName) {
            bestName = fetchedName;
            bestOg = ogTitle;
          }
          if (lastPostDate && (!bestDate || lastPostDate > bestDate)) bestDate = lastPostDate;
          if (detectedType && !bestType) bestType = detectedType;
          if (bestName && bestDate) break;
        }

        if (platform === 'Facebook' && !bestName) {
          const slugName = extractFacebookPeopleSlugName(bestFinalUrl || targetUrl);
          if (slugName && !isLoginOrBlockTitle(slugName)) bestName = slugName;
        }

        const finalLoginBlocked = !bestName && anyLoginBlocked;
        return {
          url: targetUrl,
          finalUrl: bestFinalUrl,
          fetchedName: bestName,
          ogTitle: bestOg,
          lastPostDate: bestDate,
          detectedType: bestType,
          loginBlocked: finalLoginBlocked,
          status: bestName
            ? 'Live Verified'
            : finalLoginBlocked
              ? 'Login Required'
              : lastStatus === 'OK'
                ? 'Parsed'
                : lastStatus,
        };
      };

      const results: Array<{ url: string; finalUrl: string; fetchedName: string; ogTitle: string; lastPostDate: string; detectedType: string; loginBlocked: boolean; status: string }> = [];
      const concurrency = 3;
      for (let i = 0; i < uniqueTargets.length; i += concurrency) {
        const chunk = uniqueTargets.slice(i, i + concurrency);
        const settled = await Promise.all(chunk.map((u) => fetchSingleName(u)));
        results.push(...settled);
        if (i + concurrency < uniqueTargets.length) {
          await new Promise((r) => setTimeout(r, 120));
        }
      }

      return res.json({ ok: true, results });
    } catch {
      return res.status(500).json({ ok: false, error: 'Failed to inspect target URLs.' });
    }
  });

  app.get('/api/app-version', (_req, res) => {
    const liveBuildId = getLiveBuildId();
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('X-TK-Build-Id', liveBuildId);
    res.json({
      ok: true,
      buildId: liveBuildId,
      mode: process.env.NODE_ENV === 'production' ? 'production' : 'development',
    });
  });

  const isAssetOrModulePath = (reqPath: string) =>
    /^\/(?:assets|src|themes|icons|@vite|@id|@fs|node_modules)\//.test(reqPath) ||
    /\.(?:js|mjs|cjs|jsx|ts|tsx|css|map|wasm|json|png|jpe?g|webp|svg|ico|woff2?|zip)$/i.test(reqPath);

  if (process.env.NODE_ENV !== 'production') {
    const publicDir = path.resolve(__dirname, 'public');
    app.get('/sw.js', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(publicDir, 'sw.js'));
    });
    app.get('/manifest.webmanifest', (_req, res) => {
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.sendFile(path.join(publicDir, 'manifest.webmanifest'));
    });
    app.use('/assets', express.static(path.join(publicDir, 'assets'), { maxAge: '30d', immutable: true }));
    app.use('/icons', express.static(path.join(publicDir, 'icons'), { maxAge: '30d' }));
    app.use('/themes', express.static(path.join(publicDir, 'themes'), { maxAge: '30d' }));
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.get('/sw.js', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distDir, 'sw.js'));
    });
    app.get('/version.json', (_req, res) => {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distDir, 'version.json'));
    });
    app.get('/manifest.webmanifest', (_req, res) => {
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.sendFile(path.join(distDir, 'manifest.webmanifest'));
    });
    const sendGzippedStatic = (
      req: express.Request,
      res: express.Response,
      absPath: string,
      contentType: string,
      cacheControl: string
    ): boolean => {
      if (!fs.existsSync(absPath)) return false;
      const stat = fs.statSync(absPath);
      const etag = `W/"${stat.size}-${Math.floor(stat.mtimeMs)}"`;
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', cacheControl);
      res.setHeader('ETag', etag);
      res.setHeader('Last-Modified', stat.mtime.toUTCString());
      res.setHeader('Vary', 'Accept-Encoding');
      if (req.headers['if-none-match'] === etag) {
        res.status(304).end();
        return true;
      }
      const acceptEnc = String(req.headers['accept-encoding'] || '');
      if (acceptEnc.includes('gzip') && stat.size > 1024) {
        res.setHeader('Content-Encoding', 'gzip');
        fs.createReadStream(absPath).pipe(zlib.createGzip({ level: 6 })).pipe(res);
      } else {
        res.setHeader('Content-Length', String(stat.size));
        fs.createReadStream(absPath).pipe(res);
      }
      return true;
    };

    // Hashed production bundles are immutable — serve gzipped & cache for 1 year (0 B repeat!)
    app.get('/assets/*.js', (req, res, next) => {
      const target = path.join(distDir, req.path);
      if (!target.startsWith(path.join(distDir, 'assets'))) {
        next();
        return;
      }
      if (!sendGzippedStatic(req, res, target, 'application/javascript; charset=utf-8', 'public, max-age=31536000, immutable')) {
        next();
      }
    });
    app.get('/assets/*.css', (req, res, next) => {
      const target = path.join(distDir, req.path);
      if (!target.startsWith(path.join(distDir, 'assets'))) {
        next();
        return;
      }
      if (!sendGzippedStatic(req, res, target, 'text/css; charset=utf-8', 'public, max-age=31536000, immutable')) {
        next();
      }
    });
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        maxAge: '365d',
        immutable: true,
        etag: true,
        fallthrough: true,
      })
    );
    app.use('/themes', express.static(path.join(distDir, 'themes'), { maxAge: '365d', immutable: true, etag: true }));
    app.use('/icons', express.static(path.join(distDir, 'icons'), { maxAge: '30d', etag: true }));
    app.use(
      express.static(distDir, {
        index: false,
        maxAge: '1h',
        etag: true,
        lastModified: true,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('sw.js') || filePath.endsWith('version.json')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (/\.(?:html)$/i.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
          }
        },
      })
    );
    // Never return index.html (200 text/html) for missing JS/CSS/module chunks — return clean 404!
    app.get('*', (req, res) => {
      if (isAssetOrModulePath(req.path)) {
        res.status(404).setHeader('Cache-Control', 'no-store').send('Module or asset not found');
        return;
      }
      sendGzippedStatic(
        req,
        res,
        path.join(distDir, 'index.html'),
        'text/html; charset=utf-8',
        'public, max-age=0, must-revalidate'
      );
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Bikash Ultimate Research Toolkit running on http://localhost:${PORT}`);
  });
}

startServer();
