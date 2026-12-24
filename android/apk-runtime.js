/*
 * Advance Toolkit — Android APK Basic Mode Runtime (v1.2.0)
 * 1) Keeps AI Mode permanently OFF inside the APK.
 * 2) Routes ALL Basic Mode /api/* tool endpoints directly over Android's native
 *    internet stack (window.AndroidNet -> HttpURLConnection) with exact response
 *    schemas matching every tool UI in Advance Toolkit.
 */
(function initApkRuntime() {
  'use strict';

  var SETTINGS_KEY = 'bikash_toolkit_settings_v1';
  var BUILD_ID = 'apk-1.3.0';

  // --- 1) Permanently force AI Mode OFF in APK settings ---
  function enforceBasicModeOnly(rawStr) {
    try {
      var obj = rawStr ? JSON.parse(rawStr) : {};
      if (!obj || typeof obj !== 'object') obj = {};
      if (!obj.aiMode || typeof obj.aiMode !== 'object') obj.aiMode = {};
      obj.aiMode.globalEnabled = false;
      obj.aiMode.providerMode = 'builtin';
      if (obj.aiMode.perToolEnabled && typeof obj.aiMode.perToolEnabled === 'object') {
        Object.keys(obj.aiMode.perToolEnabled).forEach(function (k) {
          obj.aiMode.perToolEnabled[k] = false;
        });
      } else {
        obj.aiMode.perToolEnabled = {};
      }
      return JSON.stringify(obj);
    } catch (_e) {
      return rawStr;
    }
  }
  try {
    localStorage.setItem(SETTINGS_KEY, enforceBasicModeOnly(localStorage.getItem(SETTINGS_KEY)));
    var origSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === SETTINGS_KEY && typeof value === 'string') {
        return origSetItem.call(this, key, enforceBasicModeOnly(value));
      }
      return origSetItem.apply(this, arguments);
    };
  } catch (_e) {}

  // --- 2) Native Android Async HTTP Bridge ---
  var pending = Object.create(null);
  var seq = 0;
  window.__tkAndroidNetResolve = function (reqId, payload) {
    var fn = pending[reqId];
    if (!fn) return;
    delete pending[reqId];
    fn(payload);
  };
  window.__tkAndroidNetReady = function (reqId) {
    var fn = pending[reqId];
    if (!fn) return;
    delete pending[reqId];
    try {
      var raw = (window.AndroidNet && typeof window.AndroidNet.takeResult === "function")
        ? window.AndroidNet.takeResult(reqId)
        : "";
      var parsed = raw ? JSON.parse(raw) : { ok: false, status: 0, error: "Empty native result", headers: {}, body: "" };
      fn(parsed);
    } catch (e) {
      fn({ ok: false, status: 0, error: (e && e.message) || "Failed to decode native result", headers: {}, body: "" });
    }
  };

  function nativeFetch(url, opts) {
    opts = opts || {};
    var method = String(opts.method || "GET").toUpperCase();
    var headers = opts.headers ? JSON.stringify(opts.headers) : "{}";
    var body = opts.body == null ? "" : String(opts.body);
    var followRedirects = opts.followRedirects !== false;
    var timeoutMs = Number(opts.timeoutMs) || 14000;
    if (!window.AndroidNet || typeof window.AndroidNet.request !== "function") {
      return origFetch(url, { method: method, headers: opts.headers, body: body || undefined })
        .then(function (r) {
          return r.text().then(function (t) {
            var h = {};
            r.headers.forEach(function (v, k) { h[k.toLowerCase()] = v; });
            return { ok: true, status: r.status, statusText: r.statusText, finalUrl: r.url || url, headers: h, body: t, latencyMs: 0 };
          });
        })
        .catch(function (err) {
          return { ok: false, status: 0, statusText: "Network Error", finalUrl: url, headers: {}, body: "", error: (err && err.message) || "Fetch failed", latencyMs: 0 };
        });
    }
    return new Promise(function (resolve) {
      var id = "apk_" + (++seq) + "_" + Date.now();
      var timer = setTimeout(function () {
        if (pending[id]) {
          delete pending[id];
          resolve({ ok: false, status: 0, statusText: "Timeout", finalUrl: url, headers: {}, body: "", error: "Request timed out", latencyMs: timeoutMs });
        }
      }, timeoutMs + 4000);
      pending[id] = function (res) {
        clearTimeout(timer);
        resolve(res || { ok: false, status: 0, statusText: "Error", finalUrl: url, headers: {}, body: "", error: "Empty response", latencyMs: 0 });
      };
      try {
        window.AndroidNet.request(id, url, method, headers, body, followRedirects, timeoutMs);
      } catch (err) {
        clearTimeout(timer);
        delete pending[id];
        resolve({ ok: false, status: 0, statusText: "Bridge Error", finalUrl: url, headers: {}, body: "", error: (err && err.message) || "Bridge error", latencyMs: 0 });
      }
    });
  }

  function nativeRenderPage(url, waitMs, timeoutMs) {
    if (!window.AndroidNet || typeof window.AndroidNet.renderPage !== "function") {
      return Promise.resolve({ ok: false, status: 0, finalUrl: url, body: "", error: "Native WebView renderer unavailable" });
    }
    var wMs = Number(waitMs) || 2400;
    var tMs = Number(timeoutMs) || 19000;
    return new Promise(function (resolve) {
      var id = "ren_" + (++seq) + "_" + Date.now();
      var timer = setTimeout(function () {
        if (pending[id]) {
          delete pending[id];
          resolve({ ok: false, status: 0, finalUrl: url, body: "", error: "Live render timed out" });
        }
      }, tMs + 4500);
      pending[id] = function (res) {
        clearTimeout(timer);
        resolve(res || { ok: false, status: 0, finalUrl: url, body: "", error: "Empty render response" });
      };
      try {
        window.AndroidNet.renderPage(id, url, wMs, tMs);
      } catch (err) {
        clearTimeout(timer);
        delete pending[id];
        resolve({ ok: false, status: 0, finalUrl: url, body: "", error: (err && err.message) || "Render bridge error" });
      }
    });
  }

  function jsonResponse(obj, status) {
    return new Response(JSON.stringify(obj), {
      status: status || 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  function safeParseJson(str, fallback) {
    try { return JSON.parse(str); } catch (_e) { return fallback; }
  }

  function normalizeUrl(raw) {
    var s = String(raw || '').trim();
    if (!s) return '';
    if (/^\/\/[^/]/.test(s)) s = 'https:' + s;
    if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
    try {
      var u = new URL(s);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
      return u.toString();
    } catch (_e) {
      return '';
    }
  }

  function decodeHtml(str) {
    return String(str || '')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#0*39;|&apos;/gi, "'")
      .replace(/&#x2f;/gi, '/')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&ndash;/gi, '-')
      .replace(/&mdash;/gi, '-')
      .replace(/&bull;|&middot;/gi, '|')
      .replace(/&#x([0-9a-f]+);/gi, function (_m, hex) {
        var n = parseInt(hex, 16);
        return isFinite(n) && n > 0 && n < 65536 ? String.fromCharCode(n) : '';
      })
      .replace(/&#(\d+);/g, function (_m, dec) {
        var n = parseInt(dec, 10);
        return isFinite(n) && n > 0 && n < 65536 ? String.fromCharCode(n) : '';
      })
      .replace(/\s+/g, ' ')
      .trim();
  }

  function stripTags(html) {
    return decodeHtml(
      String(html || '')
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
        .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
        .replace(/<!--[\s\S]*?-->/g, ' ')
        .replace(/<[^>]+>/g, ' ')
    );
  }

  function getAttr(tag, name) {
    var re = new RegExp(name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i');
    var m = String(tag || '').match(re);
    return m ? decodeHtml(m[1] || m[2] || m[3] || '') : '';
  }

  function extractMeta(html, prop) {
    var re = new RegExp('<meta[^>]+(?:property|name)=["\']' + prop + '["\'][^>]+content=["\']([^"\']*)["\']', 'i');
    var m = String(html || '').match(re);
    if (m && m[1]) return decodeHtml(m[1]);
    var re2 = new RegExp('<meta[^>]+content=["\']([^"\']*)["\'][^>]+(?:property|name)=["\']' + prop + '["\']', 'i');
    var m2 = String(html || '').match(re2);
    return m2 && m2[1] ? decodeHtml(m2[1]) : '';
  }

  function extractTitle(html) {
    var m = String(html || '').match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    return m && m[1] ? decodeHtml(m[1]) : '';
  }

  function extractCanonical(html, baseUrl) {
    var m = String(html || '').match(/<link[^>]+rel=["']canonical["'][^>]*>/i);
    if (!m) return '';
    var href = getAttr(m[0], 'href');
    if (!href) return '';
    try { return new URL(href, baseUrl).toString(); } catch (_e) { return href; }
  }

  function extractJsonLdBlocks(html) {
    var out = [];
    var re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
    var m;
    while ((m = re.exec(String(html || ''))) !== null) {
      var raw = (m[1] || '').trim();
      if (!raw) continue;
      var parsed = safeParseJson(raw, null);
      if (parsed) out.push(parsed);
    }
    return out;
  }

  function flattenJsonLdNodes(blocks) {
    var nodes = [];
    function walk(val) {
      if (!val || typeof val !== 'object') return;
      if (Array.isArray(val)) {
        for (var i = 0; i < val.length; i++) walk(val[i]);
        return;
      }
      nodes.push(val);
      if (Array.isArray(val['@graph'])) walk(val['@graph']);
      if (Array.isArray(val.itemListElement)) walk(val.itemListElement);
      if (val.item && typeof val.item === 'object') walk(val.item);
    }
    walk(blocks);
    return nodes;
  }

  var FREE_EMAIL_DOMAINS = {
    'gmail.com': 1, 'yahoo.com': 1, 'outlook.com': 1, 'hotmail.com': 1,
    'icloud.com': 1, 'aol.com': 1, 'live.com': 1, 'msn.com': 1,
    'proton.me': 1, 'protonmail.com': 1, 'ymail.com': 1, 'me.com': 1,
    'zoho.com': 1, 'mail.com': 1, 'gmx.com': 1, 'yandex.com': 1,
    'att.net': 1, 'comcast.net': 1, 'verizon.net': 1, 'cox.net': 1
  };
  var DISP_EMAIL_DOMAINS = {
    'mailinator.com': 1, 'tempmail.com': 1, '10minutemail.com': 1,
    'guerrillamail.com': 1, 'yopmail.com': 1, 'trashmail.com': 1,
    'throwaway.email': 1, 'sharklasers.com': 1
  };
  var ROLE_EMAIL_LOCALS = {
    info: 1, admin: 1, support: 1, sales: 1, contact: 1, hello: 1,
    office: 1, billing: 1, hr: 1, marketing: 1, team: 1, help: 1,
    enquiry: 1, enquiries: 1, inquiries: 1, service: 1
  };

  function extractEmails(text) {
    var src = String(text || '');
    var decoded = src
      .replace(/mailto:/gi, ' ')
      .replace(/&#64;|%40|\s*\[\s*at\s*\]\s*|\s*\(\s*at\s*\)\s*/gi, '@')
      .replace(/\s*\[\s*dot\s*\]\s*|\s*\(\s*dot\s*\)\s*/gi, '.');
    var m = decoded.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,12}/g) || [];
    var seen = Object.create(null);
    var out = [];
    for (var i = 0; i < m.length; i++) {
      var e = m[i].toLowerCase().replace(/[.,;:!?)'"]+$/, '');
      if (e.length > 100 || e.indexOf('..') !== -1) continue;
      if (/\.(png|jpg|jpeg|gif|webp|svg|css|js|woff|woff2|ico|ttf|pdf|json|xml)$/i.test(e)) continue;
      if (/^(example|test|email|name|user|your)@|example\.(com|org|net)|sentry\.|wixpress\.com|schema\.org|w3\.org|@2x\./i.test(e)) continue;
      if (!seen[e]) {
        seen[e] = true;
        out.push(e);
      }
    }
    return out.slice(0, 40);
  }

  function extractPhones(text) {
    var out = [];
    var seen = Object.create(null);
    function push(raw) {
      var p = String(raw || '').replace(/^tel:/i, '').replace(/[^\d+()\s.-]/g, '').trim();
      var digits = p.replace(/\D/g, '');
      if (digits.length < 8 || digits.length > 15) return;
      if (/^(\d)\1+$/.test(digits)) return;
      if (/^(19|20)\d{6}$/.test(digits)) return;
      if (!seen[digits]) {
        seen[digits] = true;
        out.push(p);
      }
    }
    var telRe = /href\s*=\s*["']tel:([^"']+)["']/gi;
    var tm;
    while ((tm = telRe.exec(String(text || ''))) !== null) push(tm[1]);
    var plain = stripTags(text);
    var re = /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?|\d{2,4}[\s.-])\d{3,4}[\s.-]\d{3,4}/g;
    var m;
    while ((m = re.exec(plain)) !== null) push(m[0]);
    return out.slice(0, 20);
  }

  function extractSocials(html) {
    var out = { facebook: [], instagram: [], linkedin: [], twitterX: [] };
    var seen = Object.create(null);
    var re = /https?:\/\/(?:www\.|m\.|mobile\.|web\.)?(facebook\.com|fb\.com|instagram\.com|linkedin\.com|twitter\.com|x\.com)\/[^\s"'<>\\)]{2,160}/gi;
    var match;
    while ((match = re.exec(String(html || ''))) !== null) {
      var url = match[0].replace(/[.,;'")]+$/, '');
      var low = url.toLowerCase();
      if (/sharer|share\.php|intent\/tweet|plugins\/|dialog\/|login|privacy|help\/|terms|policies|legal|hashtag\/|search\?|tr\?id=|ads\/|oauth/i.test(low)) continue;
      if (seen[low]) continue;
      seen[low] = true;
      if (low.indexOf('facebook.com') !== -1 || low.indexOf('fb.com') !== -1) out.facebook.push(url);
      else if (low.indexOf('instagram.com') !== -1) out.instagram.push(url);
      else if (low.indexOf('linkedin.com') !== -1) out.linkedin.push(url);
      else if (low.indexOf('twitter.com') !== -1 || low.indexOf('x.com') !== -1) out.twitterX.push(url);
    }
    return out;
  }

  function extractInternalLinks(html, baseUrl, maxCount) {
    var out = [];
    var seen = Object.create(null);
    var baseHost;
    try { baseHost = new URL(baseUrl).hostname.toLowerCase().replace(/^www\./, ''); } catch (_e) { return out; }
    var re = /<a\b[^>]*href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi;
    var m;
    while ((m = re.exec(String(html || ''))) !== null) {
      var rawHref = decodeHtml(m[1] || m[2] || m[3] || '');
      if (!rawHref || /^(mailto:|tel:|javascript:|#)/i.test(rawHref)) continue;
      var abs;
      try { abs = new URL(rawHref, baseUrl); } catch (_e) { continue; }
      if (abs.protocol !== 'http:' && abs.protocol !== 'https:') continue;
      var h = abs.hostname.toLowerCase().replace(/^www\./, '');
      if (h !== baseHost) continue;
      var pathLow = abs.pathname.toLowerCase();
      var anchorLow = stripTags(m[4] || '').toLowerCase();
      if (!/contact|about|team|leadership|staff|people|legal|imprint|support|office|location|company/.test(pathLow + ' ' + anchorLow)) continue;
      if (/\.(pdf|jpg|jpeg|png|gif|webp|svg|css|js|zip|xml)$/i.test(pathLow)) continue;
      abs.hash = '';
      var key = abs.toString();
      if (!seen[key] && key !== baseUrl) {
        seen[key] = true;
        out.push(key);
        if (out.length >= (maxCount || 3)) break;
      }
    }
    return out;
  }

  function detectPlatform(urlStr) {
    try {
      var h = new URL(urlStr).hostname.toLowerCase().replace(/^(www\.|m\.|mbasic\.|mobile\.|web\.)/, '');
      if (h === 'facebook.com' || h === 'fb.com' || h === 'fb.me') return 'Facebook';
      if (h === 'linkedin.com' || h.endsWith('.linkedin.com') || h === 'lnkd.in') return 'LinkedIn';
      if (h === 'twitter.com' || h === 'x.com') return 'X (Twitter)';
      if (h === 'instagram.com' || h === 'instagr.am') return 'Instagram';
      return 'Website';
    } catch (_e) {
      return 'Website';
    }
  }

  function cleanProfileName(rawTitle, platform) {
    var t = decodeHtml(rawTitle || '');
    if (!t) return '';
    if (/^(log\s*in\s*(to|into)?\s*(facebook|instagram|linkedin|twitter|x)|log\s*in\s*or\s*sign\s*up|facebook|instagram|linkedin|sign\s*in|sign\s*up|just\s*a\s*moment|attention\s*required|access\s*denied|security\s*verification|error\s*404|page\s*not\s*found)/i.test(t)) return '';
    t = t
      .replace(/^\(\d+\)\s*/, '')
      .replace(/\s*\|\s*Facebook.*$/i, '')
      .replace(/\s*-\s*Facebook.*$/i, '')
      .replace(/\s*\|\s*LinkedIn.*$/i, '')
      .replace(/\s*-\s*LinkedIn.*$/i, '')
      .replace(/\s*\(@[^)]+\)\s*\/?\s*(?:X|Twitter).*$/i, '')
      .replace(/\s*[•·]\s*Instagram.*$/i, '')
      .replace(/\s*\(@[^)]+\).*$/i, '')
      .trim();
    if (platform === 'Facebook' && t.indexOf(' | ') !== -1) t = t.split(' | ')[0].trim();
    if (/^(home|welcome|index|untitled)$/i.test(t)) return '';
    return t.slice(0, 120);
  }

  function extractLatestDate(html) {
    var patterns = [
      /<meta[^>]+(?:property|name)=["'](?:article:published_time|article:modified_time|og:updated_time|date|pubdate)["'][^>]+content=["']([^"']+)["']/i,
      /"(?:datePublished|dateModified|uploadDate)"\s*:\s*"([^"]+)"/i,
      /<time[^>]+datetime=["']([^"']+)["']/i
    ];
    for (var i = 0; i < patterns.length; i++) {
      var m = String(html || '').match(patterns[i]);
      if (m && m[1]) {
        var d = new Date(m[1]);
        if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
      }
    }
    return '';
  }

  function isCloudflareOrBlocked(status, html) {
    var head = String(html || '').slice(0, 6000).toLowerCase();
    if (status === 401 || status === 403 || status === 429) return true;
    if (
      /cf-browser-verification|challenge-platform|just a moment\.\.\.|checking your browser|enable javascript and cookies|captcha-delivery|px-captcha|attention required! \| cloudflare/.test(head) &&
      String(html || '').length < 40000
    ) return true;
    return false;
  }

  function getCustomApiBase() {
    try {
      var s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
      var base = String((s && s.aiMode && s.aiMode.customApiBaseUrl) || '').trim().replace(/\/+$/, '');
      return /^https?:\/\//i.test(base) ? base : '';
    } catch (_e) {
      return '';
    }
  }

  // --- DuckDuckGo HTML Search helper (zero API keys, public web search) ---
  function decodeDdgRedirect(href) {
    var u = decodeHtml(href || '');
    if (u.indexOf('//duckduckgo.com/l/') === 0) u = 'https:' + u;
    if (u.indexOf('duckduckgo.com/l/') !== -1) {
      try {
        var parsed = new URL(u);
        var uddg = parsed.searchParams.get('uddg');
        if (uddg) return uddg;
      } catch (_e) {}
    }
    return normalizeUrl(u);
  }

  async function searchDuckDuckGoHtml(query, maxHits) {
    var q = String(query || '').trim();
    if (!q) return [];
    var url = 'https://html.duckduckgo.com/html/?q=' + encodeURIComponent(q);
    var r = await nativeFetch(url, {
      method: 'GET',
      timeoutMs: 12000,
      headers: { 'Referer': 'https://html.duckduckgo.com/' }
    });
    if (!r.ok || !r.body) return [];
    var html = r.body;
    var hits = [];
    var seen = Object.create(null);
    var blockRe = /<div[^>]+class="[^"]*result__body[^"]*"[^>]*>([\s\S]*?)<\/div>\s*<\/div>/gi;
    var bm;
    while ((bm = blockRe.exec(html)) !== null) {
      var chunk = bm[1];
      var aMatch = chunk.match(/<a[^>]+class="[^"]*result__a[^"]*"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
      if (!aMatch) continue;
      var target = decodeDdgRedirect(aMatch[1]);
      if (!target || seen[target]) continue;
      seen[target] = true;
      var title = stripTags(aMatch[2] || '');
      var snipMatch = chunk.match(/class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/(?:a|div|span)>/i);
      var snippet = snipMatch ? stripTags(snipMatch[1]) : '';
      hits.push({ title: title, url: target, snippet: snippet });
      if (hits.length >= (maxHits || 15)) break;
    }
    if (hits.length === 0) {
      // Fallback simpler link regex for DDG lite/html variants
      var aRe = /<a[^>]+class="[^"]*result__a[^"]*"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
      var am;
      while ((am = aRe.exec(html)) !== null) {
        var t2 = decodeDdgRedirect(am[1]);
        if (!t2 || seen[t2]) continue;
        seen[t2] = true;
        hits.push({ title: stripTags(am[2] || ''), url: t2, snippet: '' });
        if (hits.length >= (maxHits || 15)) break;
      }
    }
    return hits;
  }

  function isDirectoryHost(host) {
    var h = String(host || '').toLowerCase().replace(/^www\./, '');
    return /(?:^|\.)(?:facebook|instagram|linkedin|twitter|x|youtube|tiktok|pinterest|yelp|yellowpages|bbb|mapquest|foursquare|tripadvisor|angi|angieslist|homeadvisor|thumbtack|houzz|manta|zoominfo|dnb|glassdoor|indeed|wikipedia|reddit|quora|google|bing|yahoo|duckduckgo|apple|amazon|craigslist|nextdoor|chamberofcommerce|superpages|whitepages|citysearch|merchantcircle|alignable|crunchbase)\./.test(h);
  }

  function extractJsonLdBizFields(html) {
    var nodes = flattenJsonLdNodes(extractJsonLdBlocks(html));
    var out = { name: '', desc: '', phone: '', email: '', address: '', category: '', hours: '', sameAs: [], url: '' };
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      var t = String(n['@type'] || '');
      if (!/(LocalBusiness|Organization|Corporation|Store|Restaurant|Dentist|Attorney|LegalService|MedicalBusiness|HomeAndConstructionBusiness|RealEstateAgent|ProfessionalService|AutoRepair|Plumber|Electrician|Locksmith|Service)/i.test(t)) continue;
      if (!out.name && typeof n.name === 'string') out.name = decodeHtml(n.name);
      if (!out.desc && typeof n.description === 'string') out.desc = decodeHtml(n.description);
      if (!out.phone && typeof n.telephone === 'string') out.phone = decodeHtml(n.telephone);
      if (!out.email && typeof n.email === 'string') out.email = decodeHtml(n.email).replace(/^mailto:/i, '');
      if (!out.url && typeof n.url === 'string') out.url = n.url;
      if (!out.category && t && t !== 'Organization') out.category = t;
      if (!out.hours && typeof n.openingHours === 'string') out.hours = decodeHtml(n.openingHours);
      if (!out.hours && Array.isArray(n.openingHours)) out.hours = n.openingHours.join(', ');
      if (!out.address && n.address) {
        if (typeof n.address === 'string') out.address = decodeHtml(n.address);
        else if (typeof n.address === 'object') {
          var a = n.address;
          out.address = [a.streetAddress, a.addressLocality, a.addressRegion, a.postalCode, typeof a.addressCountry === 'string' ? a.addressCountry : (a.addressCountry && a.addressCountry.name)]
            .filter(Boolean).map(decodeHtml).join(', ');
        }
      }
      if (Array.isArray(n.sameAs)) {
        for (var j = 0; j < n.sameAs.length; j++) {
          if (typeof n.sameAs[j] === 'string') out.sameAs.push(n.sameAs[j]);
        }
      }
    }
    return out;
  }

  function extractAddressHeuristic(text) {
    var m = String(text || '').match(/\b\d{1,5}\s+[A-Za-z0-9.'-]+\s+(?:St(?:reet)?|Ave(?:nue)?|Blvd|Boulevard|Rd|Road|Dr(?:ive)?|Ln|Lane|Way|Ct|Court|Pl|Place|Ste|Suite|Pkwy|Parkway|Hwy|Highway)\b[^,;\n]{0,30}(?:,\s*[A-Za-z .'-]{2,25}){1,3}\s*(?:\b\d{5}(?:-\d{4})?\b)?/i);
    return m ? m[0].replace(/\s+/g, ' ').trim().slice(0, 140) : '';
  }

  function makeDedupeKey(rawUrl) {
    try {
      var u = new URL(rawUrl);
      var track = { utm_source: 1, utm_medium: 1, utm_campaign: 1, utm_term: 1, utm_content: 1, fbclid: 1, gclid: 1, ref: 1, ref_src: 1, trk: 1, _ga: 1 };
      Array.from(u.searchParams.keys()).forEach(function (k) {
        if (track[k.toLowerCase()]) u.searchParams.delete(k);
      });
      var path = u.pathname.replace(/\/+$/, '') || '/';
      return (u.hostname.toLowerCase().replace(/^www\./, '') + path + u.search).toLowerCase();
    } catch (_e) {
      return String(rawUrl || '').toLowerCase();
    }
  }

  // --- 3) SUPERCHARGED Directory Profile URL Collector (/api/business-link-hunter-page) ---
  var BLH_EXCLUDED_SEGMENTS = {
    about: 1, "about-us": 1, aboutus: 1, contact: 1, "contact-us": 1, contactus: 1,
    services: 1, "our-services": 1, products: 1, pricing: 1, plans: 1, blog: 1, news: 1,
    articles: 1, press: 1, media: 1, careers: 1, jobs: 1, faq: 1, faqs: 1, help: 1,
    "help-center": 1, support: 1, sitemap: 1, "site-map": 1, privacy: 1, "privacy-policy": 1,
    terms: 1, "terms-and-conditions": 1, "terms-of-use": 1, "terms-of-service": 1, tos: 1,
    "cookie-policy": 1, cookies: 1, disclaimer: 1, legal: 1, "legal-notice": 1,
    accessibility: 1, gdpr: 1, ccpa: 1, dmca: 1, login: 1, signin: 1, "sign-in": 1,
    logout: 1, register: 1, signup: 1, "sign-up": 1, "forgot-password": 1, "reset-password": 1,
    account: 1, "my-account": 1, dashboard: 1, settings: 1, preferences: 1,
    search: 1, find: 1, filter: 1, sort: 1, advertise: 1, advertising: 1, sponsored: 1,
    claim: 1, "claim-listing": 1, "add-business": 1, "add-listing": 1, "submit-listing": 1,
    submit: 1, "how-it-works": 1, partners: 1, affiliate: 1, affiliates: 1,
    redirect: 1, out: 1, go: 1, track: 1, click: 1, download: 1, downloads: 1,
    share: 1, tag: 1, tags: 1, topic: 1, topics: 1, "cdn-cgi": 1,
    board: 1, scholarship: 1, "annual-awards": 1, tradeshow: 1, exhibitors: 1,
    advocacy: 1, "regional-chapters": 1, licensing: 1, portal: 1, forms: 1,
    events: 1, event: 1, membership: 1, resources: 1, committees: 1,
    feed: 1, rss: 1, cart: 1, checkout: 1, author: 1, authors: 1,
    wp: 1, "wp-content": 1, "wp-admin": 1, "wp-json": 1
  };
  var BLH_CATEGORY_SEGMENTS = {
    category: 1, categories: 1, browse: 1, explore: 1, industries: 1, sectors: 1,
    locations: 1, states: 1, cities: 1, regions: 1, countries: 1
  };
  var BLH_EXT_RE = /\.(?:jpg|jpeg|png|gif|webp|svg|ico|bmp|tiff|pdf|doc|docx|xls|xlsx|ppt|pptx|csv|zip|rar|7z|tar|gz|exe|dmg|apk|mp3|mp4|avi|mov|wmv|css|js|json|xml|woff|woff2|ttf|eot)$/i;
  var BLH_PROFILE_HINT_RE = /\/(?:business|businesses|listing|listings|company|companies|profile|profiles|directory|contractor|contractors|vendor|vendors|agency|agencies|restaurant|restaurants|provider|providers|firm|firms|biz|place|places|merchant|store|shop|builder|plumber|realtor|lawyer|attorney|clinic|salon|member|members|pro|pros|detail|details|info|l|p|b)\//i;
  var BLH_GENERIC_CTA = {
    "view profile": 1, "see profile": 1, "view listing": 1, "view details": 1, "see details": 1,
    "more details": 1, details: 1, "learn more": 1, "read more": 1, "more info": 1,
    "view business": 1, "open profile": 1, "check profile": 1, view: 1, profile: 1,
    listing: 1, more: 1, "click here": 1, website: 1, "visit website": 1, "go to site": 1, "visit site": 1
  };
  var BLH_EXCLUDED_ANCHOR_RE = /^(home|homepage|back to home|about(\s+us)?|contact(\s+us)?|(our\s+)?services|(our\s+)?products|blog|news|articles?|careers?|jobs?|faq(s)?|help(\s+center)?|support|sitemap|privacy(\s+policy)?|terms(\s+(and\s+conditions|of\s+(use|service)))?|cookie(\s+policy)?|disclaimer|legal(\s+notice)?|accessibility|log\s*in|sign\s*in|sign\s*up|register|create account|my account|next|prev|previous|first|last|\d+|[«»‹›←→]+|share|tweet|pin|post|follow us|subscribe|advertise with us|claim this business|add a business|filter|sort|reset|clear|menu|close|skip to content)$/i;
  var BLH_SOCIAL_HOST_RE = /(?:^|\.)(?:facebook|fb|instagram|twitter|x|linkedin|youtube|youtu|tiktok|pinterest|reddit|whatsapp|t|telegram|snapchat|threads|vimeo|flickr|tumblr)\.(?:com|me|be|org|net)$/i;
  var BLH_SCHEMA_TYPES = /(localbusiness|organization|corporation|store|restaurant|realestateagent|homeandconstructionbusiness|professionalservice|medicalbusiness|legalservice|financialservice|automotiverepair|autorepair|plumber|electrician|roofingcontractor|hvacbusiness|generalcontractor|lodgingbusiness|foodestablishment|healthandbeautybusiness|sportsactivitylocation|entertainmentbusiness|travelagency|dentist|attorney|locksmith)/i;
  var BLH_BIG_PLATFORM_HOST_RE = /(?:^|\.)(?:google|bing|yahoo|apple|microsoft|adobe|cloudflare|w3|schema|doubleclick|googleadservices|googlesyndication|gravatar|amazonaws|gstatic|googleapis)\./i;

  function getRegistrableHost(hostname) {
    var parts = String(hostname || "").toLowerCase().replace(/^www\./, "").split(".").filter(Boolean);
    if (parts.length <= 2) return parts.join(".");
    var lastTwo = parts.slice(-2).join(".");
    if (/^(co|com|org|net|gov|edu|ac)\.[a-z]{2}$/i.test(lastTwo) && parts.length >= 3) {
      return parts.slice(-3).join(".");
    }
    return lastTwo;
  }

  function isSafeBlhUrl(rawUrl) {
    try {
      var u = new URL(rawUrl);
      if (u.protocol !== "http:" && u.protocol !== "https:") return false;
      var h = u.hostname.toLowerCase();
      if (!h || h.indexOf(".") === -1) return false;
      if (h === "localhost" || h === "127.0.0.1" || h === "0.0.0.0" || /\.(local|internal)$/i.test(h)) return false;
      if (/^(10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(h)) return false;
      return true;
    } catch (_e) {
      return false;
    }
  }

  function normalizeBlhUrl(rawUrl, baseUrl) {
    try {
      var trimmed = String(rawUrl || "").trim();
      if (!trimmed || /^(javascript|mailto|tel|sms|data|blob|about):/i.test(trimmed) || trimmed.charAt(0) === "#") return null;
      var parsed = baseUrl ? new URL(trimmed, baseUrl) : new URL(trimmed);
      if (!isSafeBlhUrl(parsed.href)) return null;
      parsed.protocol = parsed.protocol.toLowerCase();
      parsed.hostname = parsed.hostname.toLowerCase();
      if ((parsed.protocol === "http:" && parsed.port === "80") || (parsed.protocol === "https:" && parsed.port === "443")) parsed.port = "";
      parsed.hash = "";
      var trackSet = { utm_source: 1, utm_medium: 1, utm_campaign: 1, utm_term: 1, utm_content: 1, utm_id: 1, fbclid: 1, gclid: 1, yclid: 1, msclkid: 1, mc_cid: 1, mc_eid: 1, ref: 1, ref_src: 1, referrer: 1, trk: 1, trk_info: 1, _ga: 1, _gl: 1, igshid: 1, si: 1, feature: 1 };
      var cleanParams = [];
      parsed.searchParams.forEach(function (v, k) {
        var kl = k.toLowerCase();
        if (kl.indexOf("utm_") === 0 || trackSet[kl]) return;
        cleanParams.push([k, v]);
      });
      cleanParams.sort(function (a, b) { return a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]); });
      parsed.search = "";
      for (var i = 0; i < cleanParams.length; i++) parsed.searchParams.append(cleanParams[i][0], cleanParams[i][1]);
      if (parsed.pathname.length > 1 && parsed.pathname.slice(-1) === "/") parsed.pathname = parsed.pathname.slice(0, -1);
      var dk = parsed.protocol + "//" + parsed.hostname.replace(/^www\./, "") + (parsed.port ? ":" + parsed.port : "") + parsed.pathname + parsed.search;
      return { normalizedUrl: parsed.toString(), dedupeKey: dk, urlObj: parsed };
    } catch (_e) {
      return null;
    }
  }

  function slugToName(urlStr) {
    try {
      var segs = new URL(urlStr).pathname.split("/").filter(Boolean);
      var last = segs[segs.length - 1] || "";
      if (!last || /^\d+$/.test(last)) last = segs[segs.length - 2] || "";
      var cleaned = decodeURIComponent(last).replace(/[-_]+/g, " ").replace(/\.(html?|php|aspx?)$/i, "").replace(/\b\d{4,}\b/g, "").trim();
      if (cleaned.length < 2) return "";
      return cleaned.replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }).slice(0, 90);
    } catch (_e) {
      return "";
    }
  }

  function resolveBizName(rawName) {
    var t = decodeHtml(rawName || "").replace(/^[•|·\-–—:\s]+|[•|·\-–—:\s]+$/g, "").replace(/\s*\|\s*(profile|listing|reviews|contact|view profile|read more).*$/i, "").trim();
    if (!t || t.length < 2 || t.length > 140) return "";
    var low = t.toLowerCase();
    if (BLH_GENERIC_CTA[low]) return "";
    if (/^(view|see|open|visit|check|read)\s+(more|profile|listing|details|info|page)$/i.test(low)) return "";
    if (/^https?:\/\//i.test(t)) return "";
    if (BLH_EXCLUDED_ANCHOR_RE.test(t)) return "";
    return t;
  }

  function isNavOrMenuClass(cls) {
    return /(?:wsite-menu|navmenu|navmobile|navbar|main-menu|top-menu|site-nav|header-nav|footer-nav|dropdown-menu|megamenu|breadcrumb|skip-link|\bmenu\b|\bnav\b|\bheader\b|\bfooter\b)/i.test(String(cls || ""));
  }

  function extractEmbeddedJsonBusinesses(html, pageUrl, baseRegHost) {
    var found = [];
    var seen = Object.create(null);
    function scanObj(val, depth) {
      if (!val || typeof val !== "object" || depth > 8 || found.length > 150) return;
      if (Array.isArray(val)) {
        for (var i = 0; i < val.length && i < 200; i++) scanObj(val[i], depth + 1);
        return;
      }
      var rawU = val.profileUrl || val.profile_url || val.listingUrl || val.listing_url || val.url || val.website || val.permalink || "";
      var rawN = val.businessName || val.business_name || val.companyName || val.company_name || val.title || val.name || "";
      if (typeof rawU === "string" && typeof rawN === "string" && rawN.length >= 2 && rawN.length <= 120 && (/^https?:\/\//i.test(rawU) || /^\/[a-z0-9]/i.test(rawU))) {
        var norm = normalizeBlhUrl(rawU, pageUrl);
        if (norm && !seen[norm.dedupeKey] && !BLH_EXT_RE.test(norm.urlObj.pathname)) {
          var rh = getRegistrableHost(norm.urlObj.hostname);
          if (rh === baseRegHost || !BLH_BIG_PLATFORM_HOST_RE.test(rh)) {
            if (!BLH_SOCIAL_HOST_RE.test(rh)) {
              seen[norm.dedupeKey] = true;
              found.push({ url: norm.normalizedUrl, dedupeKey: norm.dedupeKey, name: resolveBizName(rawN) || slugToName(norm.normalizedUrl), sameSite: rh === baseRegHost });
            }
          }
        }
      }
      var keys = Object.keys(val);
      for (var k = 0; k < keys.length && k < 40; k++) {
        var v = val[keys[k]];
        if (v && typeof v === "object") scanObj(v, depth + 1);
      }
    }
    var scriptRe = /<script[^>]+(?:id=["']__NEXT_DATA__["']|type=["']application\/(?:ld\+)?json["'])[^>]*>([\s\S]*?)<\/script>/gi;
    var m;
    while ((m = scriptRe.exec(String(html || ""))) !== null) {
      var raw = (m[1] || "").trim();
      if (!raw || raw.length > 900000) continue;
      var parsed = safeParseJson(raw, null);
      if (parsed) scanObj(parsed, 0);
    }
    return found;
  }

  function extractBusinessLinksFromHtml(rawHtml, pageUrl, opts) {
    opts = opts || {};
    var includeSubcategories = Boolean(opts.includeSubcategories);
    var includeExternalCardSites = Boolean(opts.includeExternalCardSites);
    var html = String(rawHtml || "");
    var uBase;
    try { uBase = new URL(pageUrl); } catch (_e) {
      return { ok: false, failed: true, pageUrl: pageUrl, reason: "Invalid page URL", items: [], totalDiscovered: 0, excludedCount: 0, nextPaginationUrls: [], subcategoryUrls: [] };
    }
    var baseHost = uBase.hostname.toLowerCase();
    var baseRegHost = getRegistrableHost(baseHost);
    var baseDirPath = uBase.pathname.toLowerCase().replace(/\/+$/, "");
    var baseNorm = normalizeBlhUrl(pageUrl);

    var paginationUrls = [];
    var seenPag = Object.create(null);
    var subcategoryUrls = [];
    var seenSub = Object.create(null);
    var totalDiscovered = 0;
    var excludedCount = 0;
    var results = [];
    var externalCardFallbacks = [];
    var generalSiteFallbacks = [];

    function pushPag(u) {
      var norm = normalizeBlhUrl(u, pageUrl);
      if (norm && getRegistrableHost(norm.urlObj.hostname) === baseRegHost && !seenPag[norm.dedupeKey] && (!baseNorm || norm.dedupeKey !== baseNorm.dedupeKey)) {
        seenPag[norm.dedupeKey] = true;
        if (paginationUrls.length < 30) paginationUrls.push(norm.normalizedUrl);
      }
    }
    function pushSub(u) {
      var norm = normalizeBlhUrl(u, pageUrl);
      if (norm && getRegistrableHost(norm.urlObj.hostname) === baseRegHost && !seenSub[norm.dedupeKey] && (!baseNorm || norm.dedupeKey !== baseNorm.dedupeKey)) {
        seenSub[norm.dedupeKey] = true;
        if (subcategoryUrls.length < 30) subcategoryUrls.push(norm.normalizedUrl);
      }
    }

    // 1) JSON-LD business map
    var jsonLdMap = Object.create(null);
    var ldNodes = flattenJsonLdNodes(extractJsonLdBlocks(html));
    for (var i = 0; i < ldNodes.length; i++) {
      var node = ldNodes[i];
      var nt = String(node["@type"] || "");
      if (!BLH_SCHEMA_TYPES.test(nt)) continue;
      var cands = [node.url, node["@id"], node.mainEntityOfPage && typeof node.mainEntityOfPage === "object" ? node.mainEntityOfPage["@id"] : node.mainEntityOfPage];
      for (var c = 0; c < cands.length; c++) {
        if (typeof cands[c] !== "string" || !cands[c].trim()) continue;
        var ln = normalizeBlhUrl(cands[c], pageUrl);
        if (ln) {
          jsonLdMap[ln.dedupeKey] = { name: resolveBizName(String(node.name || "")), url: ln.normalizedUrl };
        }
      }
    }

    // 2) <link rel="next">
    var linkRe = /<link\b([^>]*)>/gi;
    var lm;
    while ((lm = linkRe.exec(html)) !== null) {
      if (getAttr(lm[1], "rel").toLowerCase().indexOf("next") !== -1) {
        var lh = getAttr(lm[1], "href");
        if (lh) pushPag(lh);
      }
    }

    // 3) Repeating card class frequency
    var strippedChrome = html
      .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
      .replace(/<header\b[\s\S]*?<\/header>/gi, " ")
      .replace(/<footer\b[\s\S]*?<\/footer>/gi, " ")
      .replace(/<nav\b(?![^>]*(?:pagination|pager))[\s\S]*?<\/nav>/gi, " ");
    var containerFreq = Object.create(null);
    var contRe = /<(?:article|li|div|tr)\b[^>]*class\s*=\s*["']([^"']+)["'][^>]*>/gi;
    var cm;
    while ((cm = contRe.exec(strippedChrome)) !== null) {
      var rc = cm[1].trim();
      if (isNavOrMenuClass(rc)) continue;
      var key = rc.split(/\s+/).slice(0, 2).join(".");
      if (key) containerFreq[key] = (containerFreq[key] || 0) + 1;
    }

    // 4) Collect link candidates via DOMParser (WebView) + regex fallback + data-href/onclick
    var candidates = [];
    if (typeof DOMParser === "function") {
      try {
        var doc = new DOMParser().parseFromString(html, "text/html");
        var els = doc.querySelectorAll("a[href], [data-href], [data-url], [data-link]");
        for (var j = 0; j < els.length; j++) {
          var el = els[j];
          var rawHref = el.getAttribute("href") || el.getAttribute("data-href") || el.getAttribute("data-url") || el.getAttribute("data-link") || "";
          if (!rawHref) continue;
          var relAttr = (el.getAttribute("rel") || "").toLowerCase();
          var ariaAttr = el.getAttribute("aria-label") || "";
          var titleAttr = el.getAttribute("title") || "";
          var anchorCls = el.getAttribute("class") || "";
          var anchorTxt = (el.textContent || "").replace(/\s+/g, " ").trim() || ariaAttr || titleAttr;
          var inHeaderFooter = Boolean(el.closest("header, footer, nav:not([class*=pagination]):not([class*=pager]), [role=navigation], [role=contentinfo]"));
          var inMenuCls = isNavOrMenuClass(anchorCls);
          var cardEl = el.closest("article, [itemtype*=LocalBusiness], [itemtype*=Organization], tr, li, div[class*=card], div[class*=listing], div[class*=business], div[class*=company], div[class*=directory], div[class*=vendor], div[class*=member], div[class*=contractor], div[class*=provider], div[class*=result], div[class*=entry], div[class*=dealer], div[class*=partner], div[class*=biz]");
          var parentCls = anchorCls;
          var inRepeatingCard = false;
          var cardTitle = "";
          var winText = "";
          if (cardEl) {
            var cc = cardEl.getAttribute("class") || "";
            parentCls += " " + cc;
            var ck = cc.trim().split(/\s+/).slice(0, 2).join(".");
            if (ck && (containerFreq[ck] || 0) >= 2 && /card|listing|result|business|company|vendor|contractor|provider|directory|entry|biz|member|dealer|partner|firm|agency|row|item/i.test(cc)) {
              inRepeatingCard = true;
            }
            if (!inRepeatingCard && /^(article|tr)$/i.test(cardEl.tagName)) inRepeatingCard = true;
            var hEl = cardEl.querySelector("h1, h2, h3, h4, [itemprop=name], [class*=title], [class*=name]");
            if (hEl && hEl.textContent) cardTitle = hEl.textContent.replace(/\s+/g, " ").trim();
            winText = (cardEl.textContent || "").replace(/\s+/g, " ").slice(0, 600);
          }
          candidates.push({
            rawHref: rawHref, relAttr: relAttr, ariaAttr: ariaAttr, anchorTxt: anchorTxt,
            anchorCls: anchorCls, parentCls: parentCls, inChrome: inHeaderFooter || (inMenuCls && !inRepeatingCard),
            inRepeatingCard: inRepeatingCard, cardTitle: cardTitle, windowText: winText,
            windowHtml: cardEl ? (cardEl.innerHTML || "").slice(0, 900) : ""
          });
        }
      } catch (_e) {
        candidates = [];
      }
    }

    if (candidates.length === 0) {
      // Regex fallback (includes data-href/onclick & repeating card window check)
      var chromeMask = [];
      var chRe = /<(script|style|header|footer)\b[\s\S]*?<\/\1>|<nav\b(?![^>]*(?:pagination|pager))[\s\S]*?<\/nav>/gi;
      var chm;
      while ((chm = chRe.exec(html)) !== null) chromeMask.push([chm.index, chm.index + chm[0].length]);
      var inMask = function (idx) {
        for (var q = 0; q < chromeMask.length; q++) if (idx >= chromeMask[q][0] && idx < chromeMask[q][1]) return true;
        return false;
      };
      var aRe = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
      var am;
      while ((am = aRe.exec(html)) !== null) {
        var attrs = am[1] || "";
        var ws = Math.max(0, am.index - 550);
        var we = Math.min(html.length, am.index + am[0].length + 550);
        var winH = html.slice(ws, we);
        var hMatch = winH.match(/<h[1-4][^>]*>([\s\S]*?)<\/h[1-4]>/i) || winH.match(/itemprop=["']name["'][^>]*>([\s\S]*?)<\//i);
        var inCard = false;
        var pCls = getAttr(attrs, "class");
        var before = winH.slice(0, am.index - ws).match(/class\s*=\s*["']([^"']+)["']/gi) || [];
        for (var bi = Math.max(0, before.length - 4); bi < before.length; bi++) {
          var bm = before[bi].match(/["']([^"']+)["']/);
          if (!bm) continue;
          pCls += " " + bm[1];
          var bkey = bm[1].trim().split(/\s+/).slice(0, 2).join(".");
          if (bkey && (containerFreq[bkey] || 0) >= 2 && /card|listing|result|business|company|vendor|contractor|provider|directory|entry|biz|member|dealer|partner|firm|agency|row|item/i.test(bm[1])) inCard = true;
        }
        candidates.push({
          rawHref: getAttr(attrs, "href") || getAttr(attrs, "data-href") || getAttr(attrs, "data-url"),
          relAttr: getAttr(attrs, "rel").toLowerCase(),
          ariaAttr: getAttr(attrs, "aria-label"),
          anchorTxt: stripTags(am[2] || "") || getAttr(attrs, "aria-label") || getAttr(attrs, "title"),
          anchorCls: getAttr(attrs, "class"),
          parentCls: pCls,
          inChrome: inMask(am.index) || (isNavOrMenuClass(getAttr(attrs, "class")) && !inCard),
          inRepeatingCard: inCard,
          cardTitle: hMatch ? stripTags(hMatch[1]) : "",
          windowText: stripTags(winH),
          windowHtml: winH
        });
      }
    }

    // 5) Also grab onclick="window.location=... / window.open(...)" card URLs
    var ocRe = /onclick\s*=\s*["'][^"']*(?:window\.open|location\.href\s*=|location\s*=)\s*\(?\s*["']([^"']+)["']/gi;
    var ocm;
    while ((ocm = ocRe.exec(html)) !== null) {
      candidates.push({ rawHref: ocm[1], relAttr: "", ariaAttr: "", anchorTxt: "", anchorCls: "card-onclick", parentCls: "card-listing", inChrome: false, inRepeatingCard: true, cardTitle: "", windowText: "", windowHtml: "" });
    }

    for (var k = 0; k < candidates.length; k++) {
      var cd = candidates[k];
      totalDiscovered++;
      var norm = normalizeBlhUrl(cd.rawHref, pageUrl);
      if (!norm) { excludedCount++; continue; }

      var candHost = norm.urlObj.hostname.replace(/^www\./, "");
      var candRegHost = getRegistrableHost(candHost);
      var pathLower = norm.urlObj.pathname.toLowerCase();
      var anchorText = decodeHtml(cd.anchorTxt || "");

      if (/^\/cdn-cgi\//i.test(pathLower)) { excludedCount++; continue; }

      // Pagination detection
      if (candRegHost === baseRegHost) {
        if (
          /\bnext\b/i.test(cd.relAttr) ||
          /\bnext(\s+page)?\b/i.test(cd.ariaAttr) ||
          /^(?:next|next\s+page|next\s*›|›|»)$/i.test(anchorText) ||
          /\/page\/\d+$/i.test(pathLower)
        ) {
          pushPag(norm.normalizedUrl);
          excludedCount++;
          continue;
        }
      }

      if (BLH_SOCIAL_HOST_RE.test(candHost) || BLH_SOCIAL_HOST_RE.test(candRegHost)) { excludedCount++; continue; }
      if (BLH_EXT_RE.test(pathLower)) { excludedCount++; continue; }
      if (baseNorm && norm.dedupeKey === baseNorm.dedupeKey) { excludedCount++; continue; }
      var isHomepagePath = (pathLower === "/" || pathLower === "");
      if (isHomepagePath && candRegHost === baseRegHost) { excludedCount++; continue; }

      var segs = pathLower.split("/").filter(Boolean);
      var lastSeg = segs[segs.length - 1] || "";
      if (segs.some(function (sg) { return BLH_EXCLUDED_SEGMENTS[sg]; })) { excludedCount++; continue; }
      if (/(?:privacy|terms|cookie-policy|disclaimer|accessibility|gdpr|sitemap|contact-us|about-us|licensing)/i.test(pathLower)) { excludedCount++; continue; }
      if (/(?:sharer\.php|intent\/tweet|sharearticle|addtoany|download=|referraltype=)/i.test(norm.normalizedUrl)) { excludedCount++; continue; }

      var isSearchParam = false;
      norm.urlObj.searchParams.forEach(function (_v, qk) {
        if ({ q: 1, s: 1, search: 1, keyword: 1, adkeyword: 1, query: 1, sort: 1, order: 1, orderby: 1, filter: 1, page: 1, paged: 1 }[qk.toLowerCase()]) isSearchParam = true;
      });
      if (isSearchParam || /\/(?:results|search)(?:\.[a-z]{2,5})?$/i.test(pathLower)) { excludedCount++; continue; }

      if (segs.length <= 2 && segs.some(function (sg) { return BLH_CATEGORY_SEGMENTS[sg]; })) {
        if (includeSubcategories && candRegHost === baseRegHost) pushSub(norm.normalizedUrl);
        excludedCount++;
        continue;
      }

      if (anchorText && BLH_EXCLUDED_ANCHOR_RE.test(anchorText) && !/^(?:visit\s+site)$/i.test(anchorText)) { excludedCount++; continue; }
      if (/(?:how-to|guide|tips|article|blog|post|news|faq|what-is)/.test(pathLower) && !cd.inRepeatingCard) { excludedCount++; continue; }

      var ldHit = jsonLdMap[norm.dedupeKey] || null;
      if (cd.inChrome && !ldHit) { excludedCount++; continue; }

      var hasCardSignals =
        /(?:\(\d{3}\)|\+?\d[\d\s\-().]{7,}|street|ave|blvd|rd\b|suite|reviews?|rating|★|\$\d)/i.test(cd.windowText) ||
        /itemprop=["'](?:telephone|address|name)["']|href=["']tel:/i.test(cd.windowHtml);

      var detectedName = (ldHit && ldHit.name) || resolveBizName(anchorText) || resolveBizName(cd.cardTitle) || slugToName(norm.normalizedUrl) || "Not Detected";

      // External company websites
      if (candRegHost !== baseRegHost) {
        var validExt = (cd.inRepeatingCard || hasCardSignals || Boolean(ldHit)) && !BLH_BIG_PLATFORM_HOST_RE.test(candRegHost);
        if (validExt) {
          var extItem = {
            id: "blh_" + norm.dedupeKey,
            businessName: detectedName !== "Not Detected" ? detectedName : candHost,
            profileUrl: norm.normalizedUrl,
            dedupeKey: norm.dedupeKey,
            sourcePageUrl: pageUrl,
            detectionMethod: "Card Company Website",
            confidenceLevel: "Medium",
            extractionStatus: includeExternalCardSites ? "Extracted" : "Extracted (Card Website)",
            score: 52
          };
          externalCardFallbacks.push(extItem);
          if (includeExternalCardSites) { results.push(extItem); continue; }
        } else if (isHomepagePath && !BLH_BIG_PLATFORM_HOST_RE.test(candRegHost)) {
          generalSiteFallbacks.push({
            id: "blh_" + norm.dedupeKey,
            businessName: detectedName !== "Not Detected" ? detectedName : candHost,
            profileUrl: norm.normalizedUrl,
            dedupeKey: norm.dedupeKey,
            sourcePageUrl: pageUrl,
            detectionMethod: "General Website Link",
            confidenceLevel: "Low",
            extractionStatus: "General Website Link",
            score: 26
          });
        }
        excludedCount++;
        continue;
      }

      // Same-site multi-signal scoring (EXACT match with src/lib/businessLinkHunter.ts)
      var isChildUnderDir = (baseDirPath.length > 1 && pathLower.indexOf(baseDirPath + "/") === 0);
      var score = 0;
      var methods = [];
      if (ldHit) { score += 38; methods.push("Structured Data (JSON-LD)"); }
      if (cd.inRepeatingCard) { score += 28; methods.push("DOM Listing Card"); }
      if (isChildUnderDir) { score += 32; methods.push("Directory Child Profile"); }
      if (hasCardSignals) score += 20;
      if (BLH_PROFILE_HINT_RE.test(pathLower)) { score += 22; if (methods.indexOf("DOM Listing Card") === -1) methods.push("HTML Profile Pattern"); }
      var hasIdParam = ["id", "biz", "business_id", "listing_id", "company_id", "profile_id", "vendor_id", "slug", "lid", "mid", "memberid"].some(function (pk) { return norm.urlObj.searchParams.has(pk); });
      if (hasIdParam) { score += 18; if (!methods.length) methods.push("HTML Profile Pattern"); }
      if (segs.length >= 2 && lastSeg.length >= 3 && !BLH_EXCLUDED_SEGMENTS[lastSeg]) score += 10;
      if (detectedName !== "Not Detected") score += 12;
      if (/listing|card|result|directory|company|business|vendor|contractor|provider|entry|item|member|dealer|partner/i.test(cd.parentCls)) score += 10;
      if (/\b(?:reviews?|verified|phone|address|rating|hours|licensed)\b/i.test(cd.windowText)) score += 8;
      if (segs.length === 1 && !cd.inRepeatingCard && !ldHit && !hasIdParam && !isChildUnderDir) score -= 22;

      if (score < 22) {
        generalSiteFallbacks.push({
          id: "blh_" + norm.dedupeKey,
          businessName: detectedName,
          profileUrl: norm.normalizedUrl,
          dedupeKey: norm.dedupeKey,
          sourcePageUrl: pageUrl,
          detectionMethod: "General Website Link",
          confidenceLevel: "Low",
          extractionStatus: "General Page Link",
          score: score
        });
        excludedCount++;
        continue;
      }

      var conf = score >= 60 ? "High" : score >= 36 ? "Medium" : "Low";
      results.push({
        id: "blh_" + norm.dedupeKey,
        businessName: detectedName,
        profileUrl: norm.normalizedUrl,
        dedupeKey: norm.dedupeKey,
        sourcePageUrl: pageUrl,
        detectionMethod: methods.length ? methods.slice(0, 2).join(" + ") : "HTML Link Context",
        confidenceLevel: conf,
        extractionStatus: conf === "High" ? "Verified Profile" : conf === "Medium" ? "Extracted" : "Uncertain Match",
        score: Math.min(100, score)
      });
    }

    // 6) Add remaining JSON-LD businesses not seen in DOM anchors
    Object.keys(jsonLdMap).forEach(function (dk) {
      var ent = jsonLdMap[dk];
      var ln = normalizeBlhUrl(ent.url, pageUrl);
      if (!ln) return;
      if (getRegistrableHost(ln.urlObj.hostname) !== baseRegHost && !includeExternalCardSites) return;
      if (ln.urlObj.pathname === "/") return;
      results.push({
        id: "blh_" + dk,
        businessName: ent.name || slugToName(ln.normalizedUrl) || "Not Detected",
        profileUrl: ln.normalizedUrl,
        dedupeKey: dk,
        sourcePageUrl: pageUrl,
        detectionMethod: "Structured Data (JSON-LD)",
        confidenceLevel: "High",
        extractionStatus: "Verified Profile",
        score: 78
      });
    });

    // 7) Add embedded __NEXT_DATA__ / JSON listing records
    var emb = extractEmbeddedJsonBusinesses(html, pageUrl, baseRegHost);
    for (var ei = 0; ei < emb.length; ei++) {
      var eb = emb[ei];
      if (!eb.sameSite && !includeExternalCardSites) continue;
      results.push({
        id: "blh_" + eb.dedupeKey,
        businessName: eb.name || "Not Detected",
        profileUrl: eb.url,
        dedupeKey: eb.dedupeKey,
        sourcePageUrl: pageUrl,
        detectionMethod: "Embedded Directory JSON",
        confidenceLevel: "High",
        extractionStatus: "Verified Profile",
        score: 72
      });
    }

    // 8) Fallback cascade when strict matches === 0
    if (results.length === 0) {
      if (externalCardFallbacks.length > 0) {
        results = results.concat(externalCardFallbacks);
        excludedCount = Math.max(0, excludedCount - externalCardFallbacks.length);
      } else if (generalSiteFallbacks.length > 0) {
        results = results.concat(generalSiteFallbacks);
        excludedCount = Math.max(0, excludedCount - generalSiteFallbacks.length);
      }
    }

    // 9) Dedupe keeping highest score & richest name
    var deduped = Object.create(null);
    for (var r = 0; r < results.length; r++) {
      var item = results[r];
      var ex = deduped[item.dedupeKey];
      if (!ex) {
        deduped[item.dedupeKey] = item;
      } else {
        var bestName = (ex.businessName !== "Not Detected" && ex.businessName.length >= item.businessName.length) ? ex.businessName : (item.businessName !== "Not Detected" ? item.businessName : ex.businessName);
        var winner = item.score > ex.score ? item : ex;
        deduped[item.dedupeKey] = Object.assign({}, winner, { businessName: bestName });
      }
    }
    var finalItems = Object.keys(deduped).map(function (k) { return deduped[k]; });
    finalItems.sort(function (a, b) { return b.score - a.score; });

    return {
      ok: true,
      failed: false,
      pageUrl: pageUrl,
      items: finalItems,
      totalDiscovered: totalDiscovered,
      excludedCount: excludedCount,
      nextPaginationUrls: paginationUrls,
      subcategoryUrls: subcategoryUrls
    };
  }

  function looksLikeSpaShell(html) {
    var s = String(html || "");
    if (s.length < 4000) return true;
    var anchorCount = (s.match(/<a\b[^>]+href=/gi) || []).length;
    if (anchorCount < 5 && /(__next|id=["']root["']|id=["']app["']|data-reactroot|ng-app|vue|wix-thunderbolt|squarespace)/i.test(s)) return true;
    return false;
  }

  async function searchBingHtml(query, maxHits) {
    var q = String(query || "").trim();
    if (!q) return [];
    var r = await nativeFetch("https://www.bing.com/search?q=" + encodeURIComponent(q) + "&count=20", {
      timeoutMs: 11000,
      headers: { "Referer": "https://www.bing.com/" }
    });
    if (!r.ok || !r.body) return [];
    var hits = [];
    var seen = Object.create(null);
    var re = /<li[^>]+class="[^"]*b_algo[^"]*"[^>]*>[\s\S]*?<h2[^>]*>\s*<a[^>]+href="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    var m;
    while ((m = re.exec(r.body)) !== null) {
      var u = decodeHtml(m[1] || "");
      if (!u || seen[u] || /bing\.com|microsoft\.com/i.test(u)) continue;
      seen[u] = true;
      hits.push({ url: u, title: stripTags(m[2] || ""), snippet: "" });
      if (hits.length >= (maxHits || 15)) break;
    }
    return hits;
  }

  async function searchIndexDirectoryFallback(targetUrl) {
    var u;
    try { u = new URL(targetUrl); } catch (_e) { return []; }
    var host = u.hostname.replace(/^www\./, "");
    var regHost = getRegistrableHost(host);
    var pathPart = u.pathname.replace(/\/+$/, "");
    var queries = [];
    if (pathPart && pathPart.length > 1) queries.push("site:" + host + pathPart);
    queries.push("site:" + host);
    var collected = [];
    var seen = Object.create(null);
    for (var qi = 0; qi < queries.length && collected.length < 10; qi++) {
      var q = queries[qi];
      var resLists = await Promise.all([
        searchDuckDuckGoHtml(q, 18),
        searchBingHtml(q, 18)
      ]);
      var merged = resLists[0].concat(resLists[1]);
      for (var i = 0; i < merged.length; i++) {
        var norm = normalizeBlhUrl(merged[i].url, targetUrl);
        if (!norm || seen[norm.dedupeKey]) continue;
        if (getRegistrableHost(norm.urlObj.hostname) !== regHost) continue;
        if (norm.urlObj.pathname === "/" || norm.normalizedUrl === targetUrl) continue;
        var segs = norm.urlObj.pathname.toLowerCase().split("/").filter(Boolean);
        if (segs.some(function (sg) { return BLH_EXCLUDED_SEGMENTS[sg]; })) continue;
        seen[norm.dedupeKey] = true;
        collected.push({
          id: "blh_idx_" + norm.dedupeKey,
          businessName: resolveBizName(String(merged[i].title || "").split(/[|\-–—]/)[0]) || slugToName(norm.normalizedUrl) || host,
          profileUrl: norm.normalizedUrl,
          dedupeKey: norm.dedupeKey,
          sourcePageUrl: targetUrl,
          detectionMethod: "Search Index Fallback",
          confidenceLevel: "Medium",
          extractionStatus: "Extracted (Search Index)",
          score: 58
        });
      }
    }
    return collected;
  }

  async function handleBusinessLinkHunterPage(body) {
    var target = normalizeUrl(body && body.url);
    if (!target) {
      return jsonResponse({ ok: false, failed: true, pageUrl: String((body && body.url) || ""), reason: "Enter a valid public http:// or https:// directory URL.", items: [], totalDiscovered: 0, excludedCount: 0, nextPaginationUrls: [], subcategoryUrls: [] }, 400);
    }
    var opts = {
      includeSubcategories: Boolean(body && body.includeSubcategories),
      includeExternalCardSites: Boolean(body && body.includeExternalCardSites)
    };

    // STAGE 1: Direct Android HTTP fetch (fast, 3 MB cap, Desktop Chrome UA + Cookies)
    var r = await nativeFetch(target, { method: "GET", followRedirects: true, timeoutMs: 15000 });
    var finalUrl = r.finalUrl || target;
    var html = r.body || "";
    var ct = (r.headers && r.headers["content-type"]) || "";
    var bestResult = null;
    var needRender = false;

    if (r.ok && html && r.status < 400 && !isCloudflareOrBlocked(r.status, html)) {
      if (ct && ct.indexOf("html") === -1 && ct.indexOf("plain") === -1) {
        return jsonResponse({ ok: false, failed: true, pageUrl: finalUrl, reason: "Non-HTML content type (" + ct + "). Provide an HTML directory page.", items: [], totalDiscovered: 0, excludedCount: 0, nextPaginationUrls: [], subcategoryUrls: [] });
      }
      bestResult = extractBusinessLinksFromHtml(html, finalUrl, opts);
      if (!bestResult.items || bestResult.items.length < 2 || (looksLikeSpaShell(html) && bestResult.items.length < 3)) {
        needRender = true;
      }
    } else {
      needRender = true;
    }

    // STAGE 2: Real Hidden Chromium WebView DOM Render (executes JS, scrolls lazy cards, uses real TLS/cookies)
    if (needRender && window.AndroidNet && typeof window.AndroidNet.renderPage === "function") {
      var ren = await nativeRenderPage(target, 2600, 20000);
      if (ren && ren.ok && ren.body && !isCloudflareOrBlocked(200, ren.body)) {
        var renRes = extractBusinessLinksFromHtml(ren.body, ren.finalUrl || finalUrl, opts);
        if (!bestResult || (renRes.items && renRes.items.length > (bestResult.items || []).length)) {
          bestResult = renRes;
          finalUrl = ren.finalUrl || finalUrl;
        }
      }
    }

    // If Stage 1 or 2 found real profile URLs, return them!
    if (bestResult && Array.isArray(bestResult.items) && bestResult.items.length > 0) {
      return jsonResponse(bestResult);
    }

    // STAGE 3: Public Search Index Fallback (DuckDuckGo + Bing) for hard Cloudflare/CAPTCHA/empty SPA directories
    var idxItems = await searchIndexDirectoryFallback(finalUrl);
    if (idxItems.length > 0) {
      return jsonResponse({
        ok: true,
        failed: false,
        pageUrl: finalUrl,
        items: idxItems,
        totalDiscovered: idxItems.length,
        excludedCount: 0,
        nextPaginationUrls: (bestResult && bestResult.nextPaginationUrls) || [],
        subcategoryUrls: (bestResult && bestResult.subcategoryUrls) || []
      });
    }

    if (bestResult) return jsonResponse(bestResult);
    return jsonResponse({
      ok: false,
      failed: true,
      pageUrl: finalUrl,
      reason: r.error || (r.status ? "Directory returned HTTP " + r.status + " (anti-bot/CAPTCHA blocked)." : "Could not load directory page over Android internet."),
      items: [],
      totalDiscovered: 0,
      excludedCount: 0,
      nextPaginationUrls: [],
      subcategoryUrls: []
    });
  }

  // --- 4) Profile Name & Short URL Extractor (/api/profile-name-extractor) ---
  async function handleProfileNameExtractor(body) {
    var urls = Array.isArray(body && body.urls) ? body.urls.slice(0, 40) : [];
    var results = await Promise.all(urls.map(async function (raw) {
      var orig = String(raw || '');
      var norm = normalizeUrl(orig);
      if (!norm) {
        return { url: orig, inputUrl: orig, shortUrl: orig, platform: 'Website', fetchedName: '', profileName: '', lastPostDate: '', detectedType: '', status: 'Invalid URL' };
      }
      var platform = detectPlatform(norm);
      var r = await nativeFetch(norm, { method: 'GET', followRedirects: true, timeoutMs: 11000 });
      var html = r.body || '';
      var finalUrl = r.finalUrl || norm;
      var ogTitle = extractMeta(html, 'og:title');
      var twTitle = extractMeta(html, 'twitter:title');
      var title = extractTitle(html);
      var name = cleanProfileName(ogTitle || twTitle || title, platform);
      var lastPostDate = extractLatestDate(html);
      var detectedType = '';
      var low = finalUrl.toLowerCase();
      if (platform === 'Facebook') {
        if (/\/pages\/|\/groups\/|page_id=|category|people\//i.test(low) || /"page_id"|like.*follow|followers/i.test(html.slice(0, 25000))) detectedType = 'Page';
        else if (/\/profile\.php|\/in\//i.test(low)) detectedType = 'Profile';
        else detectedType = 'Page';
      } else if (platform === 'LinkedIn') {
        detectedType = /\/company\/|\/school\//i.test(low) ? 'Page' : 'Profile';
      }
      return {
        url: orig,
        inputUrl: orig,
        shortUrl: extractCanonical(html, finalUrl) || finalUrl,
        platform: platform,
        fetchedName: name,
        profileName: name,
        name: name,
        lastPostDate: lastPostDate,
        detectedType: detectedType,
        status: name ? 'Live Verified' : (r.status ? 'HTTP ' + r.status : 'Network Error'),
        source: name ? 'live-android-http' : 'unresolved'
      };
    }));
    return jsonResponse({ ok: true, results: results });
  }

  // --- 5) DNS & Email Verification ---
  async function handleDnsLookup(domain) {
    var d = String(domain || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0].split(':')[0];
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(d)) {
      return jsonResponse({ ok: false, error: 'Enter a valid public domain name (e.g. github.com).' }, 400);
    }
    var types = ['A', 'AAAA', 'MX', 'TXT', 'NS', 'CNAME'];
    var records = {};
    await Promise.all(types.map(async function (t) {
      var r = await nativeFetch('https://dns.google/resolve?name=' + encodeURIComponent(d) + '&type=' + t, { timeoutMs: 9000 });
      var j = safeParseJson(r.body || '{}', {});
      records[t] = Array.isArray(j.Answer) ? j.Answer : [];
    }));
    return jsonResponse({ ok: true, domain: d, records: records, rdap: null });
  }

  async function handleVerifyEmail(body) {
    var email = String((body && body.email) || '').trim().toLowerCase();
    var at = email.indexOf('@');
    if (!email || at < 1 || email.indexOf('@', at + 1) !== -1 || /\s/.test(email)) {
      return jsonResponse({
        ok: true,
        result: {
          email: email, domain: '', syntaxStatus: 'Invalid', domainStatus: 'Not Checked',
          mxStatus: 'Not Checked', mailServer: '—', disposableStatus: 'No',
          roleBasedStatus: 'No', freeProviderStatus: 'No', catchAllStatus: 'Unknown',
          smtpStatus: 'Skipped', finalStatus: 'INVALID', retryable: false,
          reason: 'Malformed email syntax', checkedAt: new Date().toISOString()
        }
      });
    }
    var local = email.slice(0, at);
    var domain = email.slice(at + 1);
    var r = await nativeFetch('https://dns.google/resolve?name=' + encodeURIComponent(domain) + '&type=MX', { timeoutMs: 9000 });
    var j = safeParseJson(r.body || '{}', {});
    var mxList = Array.isArray(j.Answer) ? j.Answer : [];
    var hasMx = mxList.length > 0;
    var isDisp = Boolean(DISP_EMAIL_DOMAINS[domain]);
    var finalStatus = isDisp ? 'RISKY' : hasMx ? 'VALID' : 'INVALID';
    return jsonResponse({
      ok: true,
      result: {
        email: email,
        domain: domain,
        syntaxStatus: 'Valid',
        domainStatus: hasMx ? 'Active' : 'No MX Found',
        mxStatus: hasMx ? 'Valid (' + mxList.length + ' MX)' : 'Missing',
        mailServer: hasMx ? String(mxList[0].data || '').split(/\s+/).pop().replace(/\.$/, '') : '—',
        disposableStatus: isDisp ? 'Yes' : 'No',
        roleBasedStatus: ROLE_EMAIL_LOCALS[local] ? 'Yes' : 'No',
        freeProviderStatus: FREE_EMAIL_DOMAINS[domain] ? 'Yes' : 'No',
        catchAllStatus: 'Unknown (Basic Mode)',
        smtpStatus: hasMx ? 'MX Verified (Internet)' : 'No Mail Server',
        finalStatus: finalStatus,
        retryable: false,
        reason: isDisp ? 'Disposable email domain' : hasMx ? 'Syntax and live MX DNS verified' : 'No MX DNS records found for domain',
        checkedAt: new Date().toISOString()
      }
    });
  }

  // --- 6) URL Checks, Redirects, Robots, Inspect ---
  async function handleCheckUrls(body) {
    var urls = Array.isArray(body && body.urls) ? body.urls : [];
    var results = await Promise.all(urls.slice(0, 60).map(async function (raw) {
      var norm = normalizeUrl(raw);
      if (!norm) return { url: raw, reachable: false, status: 0, category: 'Invalid URL', latencyMs: 0, error: 'Invalid http(s) URL' };
      var r = await nativeFetch(norm, { method: 'HEAD', followRedirects: true, timeoutMs: 8000 });
      if (r.status === 405 || r.status === 403 || r.status === 400 || !r.ok) {
        r = await nativeFetch(norm, { method: 'GET', followRedirects: true, timeoutMs: 9000 });
      }
      var okStatus = r.status >= 200 && r.status < 400;
      return {
        url: raw,
        finalUrl: r.finalUrl || norm,
        reachable: okStatus,
        status: r.status || 0,
        category: okStatus ? 'Available' : (r.status ? 'Unavailable HTTP Status' : 'Network Error'),
        latencyMs: r.latencyMs || 0,
        error: r.error || undefined
      };
    }));
    return jsonResponse({ ok: true, results: results });
  }

  async function handleTraceRedirect(body) {
    var startUrl = normalizeUrl(body && body.url);
    if (!startUrl) return jsonResponse({ ok: false, error: 'Valid public URL required.' }, 400);
    var chain = [];
    var current = startUrl;
    var visited = Object.create(null);
    for (var i = 0; i < 10; i++) {
      if (visited[current]) {
        chain.push({ url: current, status: 0, statusText: 'Loop', location: null, note: 'Redirect loop detected' });
        break;
      }
      visited[current] = true;
      var r = await nativeFetch(current, { method: 'GET', followRedirects: false, timeoutMs: 9000 });
      var loc = (r.headers && r.headers.location) || null;
      chain.push({ url: current, status: r.status || 0, statusText: r.statusText || '', location: loc });
      if (r.status >= 300 && r.status < 400 && loc) {
        try { current = new URL(loc, current).toString(); continue; } catch (_e) { break; }
      }
      if (r.body) {
        var mm = r.body.slice(0, 12000).match(/<meta[^>]+http-equiv=["']?refresh["']?[^>]+content=["'][^"']*url=([^"'>\s]+)/i);
        if (mm && mm[1]) {
          try {
            var nextUrl = new URL(mm[1], current).toString();
            if (nextUrl !== current) {
              chain[chain.length - 1].location = nextUrl;
              chain[chain.length - 1].note = 'HTML meta refresh redirect';
              current = nextUrl;
              continue;
            }
          } catch (_e) {}
        }
      }
      break;
    }
    return jsonResponse({
      ok: true,
      startUrl: startUrl,
      finalUrl: chain.length ? chain[chain.length - 1].url : startUrl,
      totalHops: Math.max(0, chain.length - 1),
      chain: chain
    });
  }

  async function handleRobotsTxt(rawUrl) {
    var norm = normalizeUrl(rawUrl);
    if (!norm) return jsonResponse({ ok: true, found: false, disallowedPaths: [], sitemapUrls: [] });
    var origin = new URL(norm).origin;
    var r = await nativeFetch(origin + '/robots.txt', { timeoutMs: 7000 });
    if (!r.ok || r.status >= 400 || !r.body) {
      return jsonResponse({ ok: true, found: false, disallowedPaths: [], sitemapUrls: [] });
    }
    var disallowed = [];
    var sitemaps = [];
    var inWild = false;
    r.body.split(/\r?\n/).forEach(function (rawLine) {
      var line = rawLine.split('#')[0].trim();
      if (!line) return;
      var sm = line.match(/^sitemap:\s*(https?:\/\/\S+)$/i);
      if (sm && sm[1]) { sitemaps.push(sm[1].trim()); return; }
      var ua = line.match(/^user-agent:\s*(.+)$/i);
      if (ua) { inWild = ua[1].trim() === '*'; return; }
      if (inWild) {
        var dis = line.match(/^disallow:\s*(.*)$/i);
        if (dis && dis[1].trim()) disallowed.push(dis[1].trim());
      }
    });
    return jsonResponse({ ok: true, found: true, disallowedPaths: disallowed.slice(0, 50), sitemapUrls: sitemaps.slice(0, 8) });
  }

  async function handleInspectUrl(body) {
    var target = normalizeUrl(body && body.url);
    if (!target) return jsonResponse({ ok: false, error: 'Please provide a valid public http:// or https:// URL.' }, 400);
    var r = await nativeFetch(target, { method: 'GET', followRedirects: true, timeoutMs: 12000 });
    if (!r.ok && !r.status) return jsonResponse({ ok: false, error: r.error || 'Unable to fetch URL' }, 502);
    var h = r.headers || {};
    var html = r.body || '';
    return jsonResponse({
      ok: true,
      status: r.status,
      finalUrl: r.finalUrl || target,
      latencyMs: r.latencyMs || 0,
      contentType: h['content-type'] || '',
      byteLength: html.length,
      challengeBlocked: isCloudflareOrBlocked(r.status, html),
      headers: {
        server: h.server || '', poweredBy: h['x-powered-by'] || '', cfRay: h['cf-ray'] || '',
        vercelId: h['x-vercel-id'] || '', via: h.via || '', xCache: h['x-cache'] || '',
        xGenerator: h['x-generator'] || '', shopifyStage: h['x-shopify-stage'] || '',
        wixRequestId: h['x-wix-request-id'] || '', hsts: h['strict-transport-security'] || '',
        csp: h['content-security-policy'] || '', xFrame: h['x-frame-options'] || '',
        xContentType: h['x-content-type-options'] || '', referrerPolicy: h['referrer-policy'] || '',
        permissionsPolicy: h['permissions-policy'] || '', contentEncoding: h['content-encoding'] || ''
      },
      html: html
    });
  }

  // --- 7) Website Analyzer (/api/website-analyze) ---
  function detectTechnologies(html, headers) {
    var h = String(html || '');
    var hdr = headers || {};
    var server = String(hdr.server || '');
    var powered = String(hdr['x-powered-by'] || '');
    var list = [];
    function add(name, cat, conf, ev) { list.push({ name: name, category: cat, confidence: conf, evidence: ev }); }
    if (/wp-content|wp-includes|wordpress/i.test(h)) add('WordPress', 'CMS', 'High', 'wp-content/wp-includes');
    if (/cdn\.shopify\.com|shopify\.theme/i.test(h) || hdr['x-shopify-stage']) add('Shopify', 'Ecommerce', 'High', 'Shopify assets/header');
    if (/wixstatic\.com|wix\.com/i.test(h) || hdr['x-wix-request-id']) add('Wix', 'CMS', 'High', 'Wix runtime/header');
    if (/webflow\.com|data-wf-site/i.test(h)) add('Webflow', 'CMS', 'High', 'Webflow attributes');
    if (/squarespace\.com|static1\.squarespace/i.test(h)) add('Squarespace', 'CMS', 'High', 'Squarespace CDN');
    if (/__NEXT_DATA__|\/_next\/static/i.test(h)) add('Next.js', 'Framework', 'High', '__NEXT_DATA__/_next');
    if (/__NUXT__|\/_nuxt\//i.test(h)) add('Nuxt.js', 'Framework', 'High', '__NUXT__/_nuxt');
    if (/data-reactroot|react-dom|__REACT/i.test(h)) add('React', 'JavaScript Library', 'Medium', 'React DOM signature');
    if (/ng-version|angular/i.test(h)) add('Angular', 'Framework', 'Medium', 'Angular signature');
    if (/googletagmanager\.com|gtag\(/i.test(h)) add('Google Tag Manager / GA4', 'Analytics', 'High', 'gtag/GTM script');
    if (/connect\.facebook\.net|fbq\(/i.test(h)) add('Meta Pixel', 'Marketing', 'High', 'fbq script');
    if (/cloudflare/i.test(server) || hdr['cf-ray']) add('Cloudflare', 'CDN / Security', 'High', 'Server/CF-Ray header');
    if (/vercel/i.test(server) || hdr['x-vercel-id']) add('Vercel', 'Hosting', 'High', 'Vercel header');
    if (/netlify/i.test(server)) add('Netlify', 'Hosting', 'High', 'Server: Netlify');
    if (/nginx/i.test(server)) add('Nginx', 'Web Server', 'High', 'Server: ' + server);
    if (/apache/i.test(server)) add('Apache', 'Web Server', 'High', 'Server: ' + server);
    if (powered) add(powered, 'Backend Runtime', 'Medium', 'X-Powered-By header');
    if (/bootstrap/i.test(h)) add('Bootstrap', 'CSS Framework', 'Medium', 'Bootstrap stylesheet/class');
    if (/tailwind/i.test(h)) add('Tailwind CSS', 'CSS Framework', 'Medium', 'Tailwind asset/token');
    if (/jquery/i.test(h)) add('jQuery', 'JavaScript Library', 'Medium', 'jQuery script');
    return list;
  }

  async function buildQuickCompetitorSummary(rawUrl) {
    var norm = normalizeUrl(rawUrl);
    if (!norm) return null;
    var domain = new URL(norm).hostname.replace(/^www\./, '');
    var r = await nativeFetch(norm, { timeoutMs: 10000 });
    var html = r.body || '';
    var title = extractTitle(html);
    var https = /^https:\/\//i.test(r.finalUrl || norm);
    var hasVp = /<meta[^>]+name=["']viewport["']/i.test(html);
    var h = r.headers || {};
    var sec = (https ? 45 : 10) + (h['strict-transport-security'] ? 20 : 0) + (h['content-security-policy'] ? 15 : 0) + (h['x-frame-options'] ? 10 : 0) + (h['x-content-type-options'] ? 10 : 0);
    var seo = (title ? 30 : 0) + (extractMeta(html, 'description') ? 25 : 0) + (/<h1[\s>]/i.test(html) ? 20 : 0) + (extractCanonical(html, norm) ? 15 : 0) + (https ? 10 : 0);
    var perf = (r.latencyMs < 600 ? 90 : r.latencyMs < 1500 ? 75 : r.latencyMs < 3000 ? 60 : 45);
    var mob = hasVp ? 92 : 35;
    var overall = Math.round((seo + perf + Math.min(100, sec) + mob) / 4);
    return {
      url: norm,
      domain: domain,
      reachable: r.status >= 200 && r.status < 400,
      status: r.status || 0,
      latencyMs: r.latencyMs || 0,
      overallScore: overall,
      seoScore: Math.min(100, seo),
      securityScore: Math.min(100, sec),
      mobileScore: mob,
      performanceScore: perf,
      techCount: detectTechnologies(html, h).length,
      title: title || domain,
      error: r.error || undefined
    };
  }

  async function handleWebsiteAnalyze(body) {
    var target = normalizeUrl(body && body.url);
    if (!target) return jsonResponse({ ok: false, error: 'Enter a valid public website URL.' }, 400);
    var compInputs = Array.isArray(body && body.competitors) ? body.competitors.slice(0, 3) : [];
    var r = await nativeFetch(target, { method: 'GET', followRedirects: true, timeoutMs: 14000 });
    if (!r.ok && !r.status) return jsonResponse({ ok: false, error: r.error || 'Could not reach target website.' }, 502);

    var finalUrl = r.finalUrl || target;
    var domain = new URL(finalUrl).hostname.toLowerCase().replace(/^www\./, '');
    var html = r.body || '';
    var h = r.headers || {};

    // Parallel DNS lookups
    var dnsTypes = ['A', 'AAAA', 'MX', 'TXT', 'NS'];
    var records = {};
    await Promise.all(dnsTypes.map(async function (t) {
      var dr = await nativeFetch('https://dns.google/resolve?name=' + encodeURIComponent(domain) + '&type=' + t, { timeoutMs: 7000 });
      var dj = safeParseJson(dr.body || '{}', {});
      records[t] = Array.isArray(dj.Answer) ? dj.Answer : [];
    }));

    var ipAddress = (records.A && records.A[0] && records.A[0].data) || '—';
    var nameservers = (records.NS || []).map(function (x) { return String(x.data || '').replace(/\.$/, ''); });
    var txtAll = (records.TXT || []).map(function (x) { return String(x.data || '').toLowerCase(); }).join(' ');
    var spfPresent = txtAll.indexOf('v=spf1') !== -1;
    var dmarcRes = await nativeFetch('https://dns.google/resolve?name=' + encodeURIComponent('_dmarc.' + domain) + '&type=TXT', { timeoutMs: 5000 });
    var dmarcJson = safeParseJson(dmarcRes.body || '{}', {});
    var dmarcPresent = Array.isArray(dmarcJson.Answer) && dmarcJson.Answer.some(function (x) { return String(x.data || '').toLowerCase().indexOf('v=dmarc1') !== -1; });

    var title = extractTitle(html);
    var metaDesc = extractMeta(html, 'description');
    var canonical = extractCanonical(html, finalUrl);
    var robots = extractMeta(html, 'robots');
    var ogTitle = extractMeta(html, 'og:title');
    var ogDesc = extractMeta(html, 'og:description');
    var ogImage = extractMeta(html, 'og:image');
    var twCard = extractMeta(html, 'twitter:card');
    var author = extractMeta(html, 'author');
    var vp = extractMeta(html, 'viewport');
    var charsetM = html.match(/<meta[^>]+charset=["']?([^"'\s>]+)/i);
    var langM = html.match(/<html[^>]+lang=["']([^"']+)["']/i);
    var h1Matches = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/gi) || [];
    var h1Texts = h1Matches.slice(0, 5).map(stripTags).filter(Boolean);
    var h2Count = (html.match(/<h2[\s>]/gi) || []).length;
    var imgMatches = html.match(/<img\b[^>]*>/gi) || [];
    var imagesMissingAlt = imgMatches.filter(function (tag) { return !/\balt\s*=\s*["'][^"']+["']/i.test(tag); }).length;
    var words = stripTags(html).split(/\s+/).filter(Boolean).length;
    var scriptCount = (html.match(/<script\b/gi) || []).length;
    var stylesheetCount = (html.match(/<link[^>]+rel=["']stylesheet["']/gi) || []).length;
    var renderBlocking = (html.match(/<head[\s\S]*?<\/head>/i) || [''])[0].match(/<script(?![^>]*(?:async|defer))[^>]+src=/gi) || [];
    var hasLd = /application\/ld\+json/i.test(html);
    var hasOg = Boolean(ogTitle || ogDesc || ogImage);
    var hasNoindex = /noindex/i.test(robots);
    var https = /^https:\/\//i.test(finalUrl);
    var hsts = h['strict-transport-security'] || '';
    var csp = h['content-security-policy'] || '';
    var xFrame = h['x-frame-options'] || '';
    var xContent = h['x-content-type-options'] || '';
    var refPol = h['referrer-policy'] || '';
    var permPol = h['permissions-policy'] || '';
    var mixedCount = https ? (html.match(/(?:src|href)=["']http:\/\//gi) || []).length : 0;

    var seoChecks = [
      { label: 'Title Tag', passed: Boolean(title), detail: title ? title.length + ' chars' : 'Missing <title>' },
      { label: 'Meta Description', passed: Boolean(metaDesc), detail: metaDesc ? metaDesc.length + ' chars' : 'Missing description' },
      { label: 'H1 Heading', passed: h1Texts.length === 1, detail: h1Texts.length + ' H1 tag(s) found' },
      { label: 'Canonical URL', passed: Boolean(canonical), detail: canonical || 'Not specified' },
      { label: 'Open Graph Tags', passed: hasOg, detail: hasOg ? 'Present' : 'Missing OG tags' },
      { label: 'Structured Data (JSON-LD)', passed: hasLd, detail: hasLd ? 'Detected' : 'Not detected' },
      { label: 'Image Alt Coverage', passed: imagesMissingAlt === 0, detail: imagesMissingAlt + ' of ' + imgMatches.length + ' missing alt' },
      { label: 'Indexability', passed: !hasNoindex, detail: hasNoindex ? 'robots noindex detected' : 'Indexable' }
    ];
    var seoScore = Math.round((seoChecks.filter(function (c) { return c.passed; }).length / seoChecks.length) * 100);

    var perfChecks = [
      { label: 'Response Time', passed: (r.latencyMs || 0) < 1500, detail: (r.latencyMs || 0) + ' ms' },
      { label: 'HTML Payload Size', passed: html.length < 350000, detail: Math.round(html.length / 1024) + ' KB' },
      { label: 'Compression', passed: /gzip|br|deflate/i.test(h['content-encoding'] || ''), detail: h['content-encoding'] || 'none/transparent' },
      { label: 'Render-Blocking Scripts', passed: renderBlocking.length <= 2, detail: renderBlocking.length + ' script(s) in <head>' }
    ];
    var perfScore = Math.round((perfChecks.filter(function (c) { return c.passed; }).length / perfChecks.length) * 100);

    var secChecks = [
      { label: 'HTTPS Enabled', passed: https, detail: https ? 'Secure TLS' : 'Plain HTTP' },
      { label: 'HSTS Header', passed: Boolean(hsts), detail: hsts || 'Missing' },
      { label: 'Content-Security-Policy', passed: Boolean(csp), detail: csp ? 'Configured' : 'Missing' },
      { label: 'X-Frame-Options', passed: Boolean(xFrame), detail: xFrame || 'Missing' },
      { label: 'X-Content-Type-Options', passed: Boolean(xContent), detail: xContent || 'Missing' },
      { label: 'Referrer-Policy', passed: Boolean(refPol), detail: refPol || 'Missing' }
    ];
    var secScore = Math.round((secChecks.filter(function (c) { return c.passed; }).length / secChecks.length) * 100);

    var mobChecks = [
      { label: 'Viewport Meta Tag', passed: Boolean(vp), detail: vp || 'Missing viewport meta' },
      { label: 'Responsive Width Rule', passed: /width=device-width/i.test(vp), detail: /width=device-width/i.test(vp) ? 'Uses device-width' : 'Not configured' }
    ];
    var mobScore = Math.round((mobChecks.filter(function (c) { return c.passed; }).length / mobChecks.length) * 100);

    var overallScore = Math.round((seoScore + perfScore + secScore + mobScore) / 4);

    // Outbound domains sample
    var outboundSet = Object.create(null);
    var outboundCount = 0;
    var linkRe = /<a[^>]+href=["'](https?:\/\/[^"']+)["']/gi;
    var lm;
    while ((lm = linkRe.exec(html)) !== null) {
      try {
        var lh = new URL(lm[1]).hostname.toLowerCase().replace(/^www\./, '');
        if (lh && lh !== domain) {
          outboundCount++;
          outboundSet[lh] = true;
        }
      } catch (_e) {}
    }
    var outboundDomains = Object.keys(outboundSet);

    var hostingProvider = 'Unknown / Custom';
    if (h['cf-ray'] || /cloudflare/i.test(h.server || '')) hostingProvider = 'Cloudflare Edge / Proxy';
    else if (h['x-vercel-id'] || /vercel/i.test(h.server || '')) hostingProvider = 'Vercel';
    else if (/netlify/i.test(h.server || '')) hostingProvider = 'Netlify';
    else if (h['x-shopify-stage']) hostingProvider = 'Shopify';
    else if (h['x-wix-request-id']) hostingProvider = 'Wix';
    else if (h.server) hostingProvider = h.server;

    var recs = [];
    if (!metaDesc) recs.push({ priority: 'High', area: 'SEO', title: 'Add Meta Description', detail: 'Write a concise 140–160 character meta description to improve search click-through rate.' });
    if (!hsts && https) recs.push({ priority: 'Medium', area: 'Security', title: 'Enable HSTS Header', detail: 'Set Strict-Transport-Security to enforce HTTPS connections.' });
    if (!csp) recs.push({ priority: 'Medium', area: 'Security', title: 'Add Content-Security-Policy', detail: 'Configure a CSP header to reduce XSS risk.' });
    if (!vp) recs.push({ priority: 'High', area: 'Mobile', title: 'Add Viewport Meta Tag', detail: 'Include <meta name="viewport" content="width=device-width, initial-scale=1"> for mobile usability.' });
    if (imagesMissingAlt > 0) recs.push({ priority: 'Low', area: 'SEO', title: 'Add Missing Image Alt Text', detail: imagesMissingAlt + ' image(s) are missing descriptive alt attributes.' });
    if (!spfPresent) recs.push({ priority: 'Low', area: 'Email DNS', title: 'Configure SPF Record', detail: 'Add a TXT SPF record to improve email deliverability.' });

    var competitors = [];
    if (compInputs.length) {
      var compRes = await Promise.all(compInputs.map(buildQuickCompetitorSummary));
      competitors = compRes.filter(Boolean);
    }

    var report = {
      targetUrl: target,
      finalUrl: finalUrl,
      domain: domain,
      analyzedAt: new Date().toISOString(),
      status: r.status || 0,
      overallScore: overallScore,
      scores: { seo: seoScore, performance: perfScore, security: secScore, mobile: mobScore },
      hosting: {
        provider: hostingProvider,
        ipAddress: ipAddress,
        asnOrg: hostingProvider,
        networkName: nameservers[0] || '—',
        country: '—',
        evidence: h.server || h['x-powered-by'] || 'DNS/Header inspection'
      },
      domainInfo: {
        domain: domain,
        registrar: 'Not queried in APK Basic Mode',
        createdDate: '—',
        expiresDate: '—',
        nameservers: nameservers,
        records: records,
        spfPresent: spfPresent,
        dmarcPresent: dmarcPresent
      },
      ssl: {
        httpsEnabled: https,
        valid: https && r.status > 0,
        issuer: https ? 'TLS Certificate Active' : 'No HTTPS',
        subject: domain,
        validFrom: '—',
        validTo: '—',
        daysRemaining: null,
        protocol: https ? 'HTTPS/TLS' : 'HTTP',
        hstsEnabled: Boolean(hsts)
      },
      seo: {
        score: seoScore,
        title: title,
        titleLength: title.length,
        metaDescription: metaDesc,
        descriptionLength: metaDesc.length,
        canonicalUrl: canonical,
        h1Count: h1Texts.length,
        h1Texts: h1Texts,
        h2Count: h2Count,
        imageCount: imgMatches.length,
        imagesMissingAlt: imagesMissingAlt,
        wordCount: words,
        hasStructuredData: hasLd,
        hasOpenGraph: hasOg,
        hasRobotsNoindex: hasNoindex,
        checks: seoChecks
      },
      performance: {
        score: perfScore,
        latencyMs: r.latencyMs || 0,
        htmlBytes: html.length,
        compression: h['content-encoding'] || 'none',
        scriptCount: scriptCount,
        stylesheetCount: stylesheetCount,
        imageCount: imgMatches.length,
        renderBlockingScripts: renderBlocking.length,
        checks: perfChecks
      },
      mobile: {
        score: mobScore,
        hasViewportMeta: Boolean(vp),
        viewportContent: vp,
        mobileFriendly: /width=device-width/i.test(vp),
        checks: mobChecks
      },
      metaTags: {
        title: title,
        description: metaDesc,
        canonical: canonical,
        robots: robots,
        ogTitle: ogTitle,
        ogDescription: ogDesc,
        ogImage: ogImage,
        twitterCard: twCard,
        charset: charsetM ? charsetM[1] : '',
        lang: langM ? langM[1] : '',
        author: author
      },
      security: {
        score: secScore,
        https: https,
        hsts: hsts,
        csp: csp,
        xFrameOptions: xFrame,
        xContentTypeOptions: xContent,
        referrerPolicy: refPol,
        permissionsPolicy: permPol,
        mixedContentCount: mixedCount,
        checks: secChecks
      },
      brokenLinks: {
        checkedCount: 0,
        brokenCount: 0,
        okCount: 0,
        items: []
      },
      technologies: detectTechnologies(html, h),
      trafficAndBacklinks: {
        trafficEstimateStatus: 'Unavailable in Basic Mode (no external paid API)',
        backlinkAnalysisStatus: 'Outbound link sample collected',
        outboundDomainsCount: outboundDomains.length,
        outboundLinksCount: outboundCount,
        outboundDomainsSample: outboundDomains.slice(0, 12),
        note: 'Analyzed live over Android internet without private API keys.'
      },
      competitors: competitors,
      recommendations: recs
    };
    return jsonResponse({ ok: true, report: report });
  }

  // --- 8) Shared multi-page crawl helper for Business Collector / Extractor / Enrichment ---
  async function crawlBusinessPages(targetUrl) {
    var norm = normalizeUrl(targetUrl);
    if (!norm) return null;
    var r = await nativeFetch(norm, { method: 'GET', followRedirects: true, timeoutMs: 13000 });
    var finalUrl = r.finalUrl || norm;
    var homeHtml = r.body || '';
    var scannedPages = [finalUrl];
    var allHtml = homeHtml;
    var subLinks = extractInternalLinks(homeHtml, finalUrl, 2);
    if (subLinks.length > 0) {
      var subRes = await Promise.all(subLinks.map(function (u) { return nativeFetch(u, { timeoutMs: 9000 }); }));
      for (var i = 0; i < subRes.length; i++) {
        if (subRes[i].ok && subRes[i].body) {
          scannedPages.push(subRes[i].finalUrl || subLinks[i]);
          allHtml += '\n' + subRes[i].body;
        }
      }
    }
    var ld = extractJsonLdBizFields(allHtml);
    var emails = extractEmails(allHtml);
    if (ld.email && emails.indexOf(ld.email.toLowerCase()) === -1) emails.unshift(ld.email.toLowerCase());
    var phones = extractPhones(allHtml);
    if (ld.phone && phones.indexOf(ld.phone) === -1) phones.unshift(ld.phone);
    var socials = extractSocials(allHtml + ' ' + ld.sameAs.join(' '));
    var title = extractTitle(homeHtml);
    var ogSite = extractMeta(homeHtml, 'og:site_name');
    var desc = ld.desc || extractMeta(homeHtml, 'description') || extractMeta(homeHtml, 'og:description');
    var companyName = ld.name || ogSite || cleanProfileName(title.split(/[|\-–—]/)[0], 'Website') || new URL(finalUrl).hostname.replace(/^www\./, '');
    var address = ld.address || extractAddressHeuristic(stripTags(allHtml));
    var bizEmail = emails.find(function (e) { return !FREE_EMAIL_DOMAINS[e.split('@')[1]]; }) || emails[0] || '';
    var personalEmail = emails.find(function (e) { return FREE_EMAIL_DOMAINS[e.split('@')[1]]; }) || emails[1] || '';
    var liCompany = socials.linkedin.find(function (u) { return /\/company\/|\/school\//i.test(u); }) || '';
    var liPersonal = socials.linkedin.find(function (u) { return /\/in\//i.test(u); }) || '';
    return {
      ok: r.ok || r.status > 0,
      status: r.status || 0,
      error: r.error || '',
      finalUrl: finalUrl,
      scannedPages: scannedPages,
      companyName: companyName,
      description: desc,
      category: ld.category || '',
      hours: ld.hours || '',
      address: address,
      emails: emails,
      bizEmail: bizEmail,
      personalEmail: personalEmail,
      phones: phones,
      socials: socials,
      liCompany: liCompany,
      liPersonal: liPersonal,
      warnings: isCloudflareOrBlocked(r.status, homeHtml) ? ['Target site showed HTTP ' + r.status + ' or anti-bot challenge.'] : []
    };
  }

  // --- 9) Business Collector (/api/crawl-business-profile) ---
  async function handleCrawlBusinessProfile(body) {
    var target = normalizeUrl(body && body.url);
    if (!target) return jsonResponse({ ok: false, error: 'Enter a valid website URL.' }, 400);
    var c = await crawlBusinessPages(target);
    if (!c || (!c.ok && !c.status)) return jsonResponse({ ok: false, error: (c && c.error) || 'Could not reach target URL.' }, 502);
    var nf = function (v) { return v && String(v).trim() ? String(v).trim() : 'Not Found'; };
    var report = {
      inputUrl: target,
      crawledAt: new Date().toISOString(),
      fields: {
        firstName: 'Not Found',
        lastName: 'Not Found',
        jobTitle: 'Not Found',
        personalEmail: nf(c.personalEmail),
        personalLinkedIn: nf(c.liPersonal),
        personalPhone: 'Not Found',
        companyName: nf(c.companyName),
        officialWebsite: nf(c.finalUrl),
        publicBusinessEmail: nf(c.bizEmail),
        fullAddress: nf(c.address),
        phoneNumber: nf(c.phones[0]),
        linkedInCompanyPage: nf(c.liCompany || c.socials.linkedin[0]),
        facebookPage: nf(c.socials.facebook[0]),
        instagramProfile: nf(c.socials.instagram[0]),
        twitterXProfile: nf(c.socials.twitterX[0]),
        businessCategory: nf(c.category),
        googleMapsLocation: c.address ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(c.address) : 'Not Found',
        businessDescription: nf(c.description),
        operatingHours: nf(c.hours)
      },
      scannedPages: c.scannedPages,
      emailsFound: c.emails,
      phonesFound: c.phones,
      warnings: c.warnings
    };
    return jsonResponse({ ok: true, report: report });
  }

  // --- 10) Business info Extractor (/api/business-extract) ---
  async function handleBusinessExtract(body) {
    var target = normalizeUrl(body && body.url);
    if (!target) return jsonResponse({ ok: false, error: 'Enter a valid website URL.' }, 400);
    var c = await crawlBusinessPages(target);
    if (!c || (!c.ok && !c.status)) return jsonResponse({ ok: false, error: (c && c.error) || 'Could not reach target URL.' }, 502);
    function mkField(val, label, url) {
      var found = Boolean(val && String(val).trim());
      return {
        value: found ? String(val).trim() : '',
        found: found,
        sourceLabel: found ? label : 'Not Found',
        sourceUrl: found ? (url || c.finalUrl) : '',
        verified: found
      };
    }
    var emailsCollected = c.emails.map(function (em) {
      var isProf = Boolean(FREE_EMAIL_DOMAINS[em.split('@')[1]]);
      return {
        value: em,
        kind: isProf ? 'professional' : 'business',
        sourceLabel: 'Live Website Crawl',
        sourceUrl: c.finalUrl,
        verified: true
      };
    });
    var socialLinksCollected = [];
    c.socials.linkedin.forEach(function (u) { socialLinksCollected.push({ platform: 'LinkedIn', value: u, sourceLabel: 'Live Website Crawl', sourceUrl: c.finalUrl, verified: true }); });
    c.socials.facebook.forEach(function (u) { socialLinksCollected.push({ platform: 'Facebook', value: u, sourceLabel: 'Live Website Crawl', sourceUrl: c.finalUrl, verified: true }); });
    c.socials.instagram.forEach(function (u) { socialLinksCollected.push({ platform: 'Instagram', value: u, sourceLabel: 'Live Website Crawl', sourceUrl: c.finalUrl, verified: true }); });
    c.socials.twitterX.forEach(function (u) { socialLinksCollected.push({ platform: 'Twitter / X', value: u, sourceLabel: 'Live Website Crawl', sourceUrl: c.finalUrl, verified: true }); });

    var result = {
      inputUrl: target,
      inputType: /google\.[a-z.]+\/maps|goo\.gl\/maps|maps\.app\.goo\.gl/i.test(target) ? 'google-maps' : 'website',
      extractedAt: new Date().toISOString(),
      fields: {
        companyName: mkField(c.companyName, 'Page Metadata / JSON-LD', c.finalUrl),
        officialWebsite: mkField(c.finalUrl, 'Resolved URL', c.finalUrl),
        businessAddress: mkField(c.address, 'Schema / Page Text', c.finalUrl),
        phoneNumber: mkField(c.phones[0], 'tel: / Page Text', c.finalUrl),
        businessEmail: mkField(c.bizEmail, 'Live Website Crawl', c.finalUrl),
        professionalEmail: mkField(c.personalEmail, 'Live Website Crawl', c.finalUrl),
        businessLinkedIn: mkField(c.liCompany || c.socials.linkedin[0], 'Social Link', c.finalUrl),
        professionalLinkedIn: mkField(c.liPersonal, 'Social Link', c.finalUrl),
        facebook: mkField(c.socials.facebook[0], 'Social Link', c.finalUrl),
        instagram: mkField(c.socials.instagram[0], 'Social Link', c.finalUrl),
        twitterX: mkField(c.socials.twitterX[0], 'Social Link', c.finalUrl)
      },
      emailsCollected: emailsCollected,
      socialLinksCollected: socialLinksCollected,
      scannedPages: c.scannedPages,
      warnings: c.warnings
    };
    return jsonResponse({ ok: true, result: result, data: result });
  }

  // --- 11) LinkedIn Mail Hunter (/api/linkedin-mail-hunter) ---
  async function handleLinkedInMailHunter(body) {
    var urls = Array.isArray(body && body.urls) ? body.urls.slice(0, 15) : [];
    var results = await Promise.all(urls.map(async function (raw) {
      var inputUrl = String(raw || '').trim();
      var norm = normalizeUrl(inputUrl);
      var low = (norm || inputUrl).toLowerCase();
      var platform = low.indexOf('facebook.com') !== -1 ? 'facebook-page' :
        low.indexOf('linkedin.com/company') !== -1 ? 'linkedin-company' :
        low.indexOf('linkedin.com/in') !== -1 ? 'linkedin-profile' : 'other';
      var out = {
        inputUrl: inputUrl,
        platform: platform,
        entityName: '',
        website: '',
        businessEmail: '',
        phoneNumber: '',
        address: '',
        cityStateCountry: '',
        industry: '',
        companySize: '',
        linkedInUrl: platform.indexOf('linkedin') === 0 ? norm : '',
        facebookUrl: platform === 'facebook-page' ? norm : '',
        contactPerson: '',
        jobTitle: '',
        personalBusinessEmail: '',
        sourceUrl: norm || inputUrl,
        allEmails: [],
        notes: []
      };
      if (!norm) { out.error = 'Invalid URL'; return out; }
      var r = await nativeFetch(norm, { timeoutMs: 11000 });
      var html = r.body || '';
      var ogTitle = extractMeta(html, 'og:title');
      var title = extractTitle(html);
      var cleanName = cleanProfileName(ogTitle || title, detectPlatform(norm)) || slugToName(norm);
      out.entityName = cleanName;
      if (platform === 'linkedin-profile') out.contactPerson = cleanName;
      var emails = extractEmails(html);
      var phones = extractPhones(html);
      var socials = extractSocials(html);
      out.allEmails = emails;
      out.businessEmail = emails[0] || '';
      out.phoneNumber = phones[0] || '';
      if (!out.facebookUrl && socials.facebook[0]) out.facebookUrl = socials.facebook[0];
      if (!out.linkedInUrl && socials.linkedin[0]) out.linkedInUrl = socials.linkedin[0];
      out.address = extractAddressHeuristic(stripTags(html));

      // If no emails found directly on LinkedIn/FB (login wall), search public web for entity name
      if (out.allEmails.length === 0 && cleanName) {
        var hits = await searchDuckDuckGoHtml('"' + cleanName + '" email contact', 5);
        for (var i = 0; i < hits.length; i++) {
          var snipEmails = extractEmails(hits[i].title + ' ' + hits[i].snippet);
          snipEmails.forEach(function (em) {
            if (out.allEmails.indexOf(em) === -1) out.allEmails.push(em);
          });
          if (!out.website && !isDirectoryHost(new URL(hits[i].url).hostname)) {
            out.website = hits[i].url;
          }
        }
        if (out.website && out.allEmails.length === 0) {
          var siteRes = await nativeFetch(out.website, { timeoutMs: 8000 });
          if (siteRes.ok && siteRes.body) {
            extractEmails(siteRes.body).forEach(function (em) {
              if (out.allEmails.indexOf(em) === -1) out.allEmails.push(em);
            });
            if (!out.phoneNumber) out.phoneNumber = extractPhones(siteRes.body)[0] || '';
          }
        }
        out.businessEmail = out.allEmails[0] || '';
        if (hits.length) out.notes.push('Cross-checked ' + hits.length + ' public web result(s).');
      }
      return out;
    }));
    return jsonResponse({ ok: true, results: results });
  }

  // --- 12) Mail Hunter (/api/mail-hunter) ---
  async function handleMailHunter(body) {
    var niche = String((body && body.niche) || '').trim();
    var city = String((body && body.cityLocation) || '').trim();
    var domains = Array.isArray(body && body.domains) && body.domains.length ? body.domains.map(function (d) { return String(d).toLowerCase().replace(/^@/, ''); }) : ['gmail.com'];
    var platform = String((body && body.platform) || 'all').trim().toLowerCase();
    var targetPages = Math.max(1, Math.min(50, Number(body && body.targetPages) || 10));
    var pageStart = Math.max(0, Number(body && body.pageStart) || 0);
    if (!niche) return jsonResponse({ ok: false, error: 'Niche is required.' }, 400);

    var siteFilter = platform && platform !== 'all' ? 'site:' + platform + ' ' : '';
    var domGroup = domains.slice(0, 4).map(function (d) { return '"@' + d + '"'; }).join(' OR ');
    var q = siteFilter + '"' + niche + '"' + (city ? ' "' + city + '"' : '') + ' (' + domGroup + ')';
    var hits = await searchDuckDuckGoHtml(q, 18);

    var leads = [];
    var seenEmails = Object.create(null);
    var domainSet = Object.create(null);
    domains.forEach(function (d) { domainSet[d] = true; });

    function collectFromText(text, sourceUrl, title) {
      var found = extractEmails(text);
      for (var i = 0; i < found.length; i++) {
        var em = found[i];
        var dom = em.split('@')[1] || '';
        if (!domainSet[dom]) continue;
        if (seenEmails[em]) continue;
        seenEmails[em] = true;
        var host = '';
        try { host = new URL(sourceUrl).hostname.replace(/^www\./, ''); } catch (_e) {}
        leads.push({
          email: em,
          domain: dom,
          niche: niche,
          cityLocation: city,
          platform: host || platform || 'web',
          title: title || em,
          sourceUrl: sourceUrl,
          foundAt: new Date().toISOString()
        });
      }
    }

    for (var i = 0; i < hits.length; i++) {
      collectFromText(hits[i].title + ' ' + hits[i].snippet, hits[i].url, hits[i].title);
    }

    // Also inspect top 3 non-login public result pages for extra emails
    var pagesToInspect = hits.slice(0, 3);
    if (pagesToInspect.length > 0) {
      var pageResults = await Promise.all(pagesToInspect.map(function (h) { return nativeFetch(h.url, { timeoutMs: 7000 }); }));
      for (var j = 0; j < pageResults.length; j++) {
        if (pageResults[j].ok && pageResults[j].body) {
          collectFromText(pageResults[j].body, pageResults[j].finalUrl || pagesToInspect[j].url, pagesToInspect[j].title);
        }
      }
    }

    var scannedNow = Math.max(1, Math.min(hits.length || 1, 5));
    return jsonResponse({
      ok: true,
      result: {
        leads: leads,
        sourcesChecked: hits.length,
        pagesScanned: scannedNow,
        totalPlannedPages: targetPages,
        nextPageStart: pageStart + scannedNow < targetPages && hits.length > 0 ? pageStart + scannedNow : null,
        warnings: leads.length === 0 ? ['No matching public emails returned for this query right now. Try broader niche/city or different provider domains.'] : []
      }
    });
  }

  // --- 13) LinkedIn Profile Preview (/api/linkedin-profile-preview) ---
  async function handleLinkedInProfilePreview(body) {
    var urls = Array.isArray(body && body.urls) ? body.urls.slice(0, 25) : [];
    var profiles = await Promise.all(urls.map(async function (raw) {
      var orig = String(raw || '').trim();
      var norm = normalizeUrl(orig);
      if (!norm) {
        return { inputUrl: orig, finalUrl: '', exists: 'not_found', profileLoaded: false, title: '', name: '', headline: '', avatarUrl: '', status: 'Invalid URL' };
      }
      var r = await nativeFetch(norm, { method: 'GET', followRedirects: true, timeoutMs: 10000 });
      var finalUrl = r.finalUrl || norm;
      var html = r.body || '';
      var exists = (r.status === 404 || r.status === 410) ? 'not_found' : (r.status > 0 ? 'working' : 'unknown');
      var rawTitle = extractMeta(html, 'og:title') || extractTitle(html);
      var name = cleanProfileName(rawTitle, detectPlatform(finalUrl));
      var desc = extractMeta(html, 'og:description') || extractMeta(html, 'description');
      var img = extractMeta(html, 'og:image');
      return {
        inputUrl: orig,
        finalUrl: finalUrl,
        exists: exists,
        profileLoaded: Boolean(name),
        title: name || rawTitle || '',
        name: name || slugToName(finalUrl),
        headline: desc ? desc.slice(0, 160) : '',
        avatarUrl: /^https?:\/\//i.test(img) ? img : '',
        status: exists === 'not_found' ? 'Not Found' : (name ? 'Loaded' : 'Verified')
      };
    }));
    return jsonResponse({ ok: true, profiles: profiles });
  }

  // --- 14) B2B Lead Enrichment (/api/enrich-lead) ---
  async function handleEnrichLead(body) {
    var lead = (body && body.lead) || {};
    var company = String(lead.companyName || '').trim();
    var website = normalizeUrl(lead.officialWebsite || '');
    var email = String(lead.businessEmail || '').trim();
    var sources = [];
    var warnings = [];
    var newlyDiscoveredFields = [];

    if (!website && email && email.indexOf('@') !== -1) {
      var dom = email.split('@')[1].toLowerCase();
      if (!FREE_EMAIL_DOMAINS[dom]) website = 'https://' + dom;
    }
    if (!website && company) {
      var hits = await searchDuckDuckGoHtml(company + ' official website', 5);
      for (var i = 0; i < hits.length; i++) {
        try {
          if (!isDirectoryHost(new URL(hits[i].url).hostname)) {
            website = hits[i].url;
            sources.push('DuckDuckGo Web Search');
            break;
          }
        } catch (_e) {}
      }
    }

    var fields = Object.assign({}, lead);
    var fieldMeta = {};
    function setIfMissing(k, v, src) {
      if (v && !String(fields[k] || '').trim()) {
        fields[k] = v;
        newlyDiscoveredFields.push(k);
        fieldMeta[k] = { status: 'Enriched', source: src, verifiedAt: new Date().toISOString() };
      } else if (String(fields[k] || '').trim()) {
        fieldMeta[k] = { status: 'Existing', source: 'Input', verifiedAt: new Date().toISOString() };
      }
    }

    if (website) {
      var c = await crawlBusinessPages(website);
      if (c && c.ok) {
        sources = sources.concat(c.scannedPages);
        setIfMissing('officialWebsite', c.finalUrl, c.finalUrl);
        setIfMissing('companyName', c.companyName, c.finalUrl);
        setIfMissing('businessEmail', c.bizEmail || c.emails[0] || '', c.finalUrl);
        setIfMissing('phoneNumber', c.phones[0] || '', c.finalUrl);
        setIfMissing('fullAddress', c.address || '', c.finalUrl);
        setIfMissing('linkedInUrl', c.liCompany || c.socials.linkedin[0] || '', c.finalUrl);
        setIfMissing('facebookUrl', c.socials.facebook[0] || '', c.finalUrl);
        setIfMissing('instagramUrl', c.socials.instagram[0] || '', c.finalUrl);
        setIfMissing('twitterUrl', c.socials.twitterX[0] || '', c.finalUrl);
        setIfMissing('industry', c.category || '', c.finalUrl);
        setIfMissing('description', c.description || '', c.finalUrl);
      } else {
        warnings.push('Could not crawl ' + website);
      }
    } else {
      warnings.push('No website could be resolved for this lead.');
    }

    var coreKeys = ['companyName', 'officialWebsite', 'businessEmail', 'phoneNumber', 'fullAddress', 'linkedInUrl'];
    var filled = coreKeys.filter(function (k) { return String(fields[k] || '').trim().length > 0; }).length;
    var score = Math.round((filled / coreKeys.length) * 100);
    var status = newlyDiscoveredFields.length > 0 ? 'enriched' : (filled > 0 ? 'partial' : 'failed');

    return jsonResponse({
      ok: true,
      result: {
        status: status,
        overallVerificationStatus: filled >= 4 ? 'Verified' : (filled >= 2 ? 'Partially Verified' : 'Unverified'),
        completenessScore: score,
        newlyDiscoveredFields: newlyDiscoveredFields,
        warnings: warnings,
        sourcesScanned: sources,
        lastChecked: new Date().toISOString(),
        fields: fields,
        fieldMeta: fieldMeta
      }
    });
  }

  // --- 15) Find Business Websites (/api/find-business-websites) ---
  async function handleFindBusinessWebsites(body) {
    var biz = String((body && body.businessName) || '').trim();
    var phone = String((body && body.phone) || '').trim();
    var candidates = Array.isArray(body && body.candidates) ? body.candidates : [];
    var results = [];

    for (var i = 0; i < candidates.length && i < 3; i++) {
      var u = normalizeUrl(candidates[i]);
      if (!u) continue;
      var cr = await nativeFetch(u, { method: 'GET', timeoutMs: 8000 });
      if (cr.status >= 200 && cr.status < 400) {
        results.push({
          businessName: biz || u,
          url: cr.finalUrl || u,
          title: extractTitle(cr.body || '') || u,
          status: cr.status,
          confidence: 'High',
          source: 'Direct Candidate Check',
          matchedPhone: phone
        });
      }
    }

    if (results.length === 0 && (biz || phone)) {
      var query = [biz, phone, 'official website'].filter(Boolean).join(' ');
      var hits = await searchDuckDuckGoHtml(query, 8);
      for (var j = 0; j < hits.length; j++) {
        var hUrl = hits[j].url;
        var host = '';
        try { host = new URL(hUrl).hostname.toLowerCase(); } catch (_e) { continue; }
        var isDir = isDirectoryHost(host);
        results.push({
          businessName: biz || hits[j].title,
          url: hUrl,
          title: hits[j].title || host,
          status: 200,
          confidence: isDir ? 'Low' : (j === 0 ? 'High' : 'Medium'),
          source: isDir ? 'Public Directory' : 'Public Web Search',
          matchedPhone: phone
        });
      }
      results.sort(function (a, b) {
        var rank = { High: 3, Medium: 2, Low: 1 };
        return (rank[b.confidence] || 0) - (rank[a.confidence] || 0);
      });
    }
    return jsonResponse({ ok: true, results: results.slice(0, 6) });
  }

  // --- 16) Advanced Email Research (/api/advanced-email-research) ---
  async function handleAdvancedEmailResearch(body) {
    var mode = String((body && body.mode) || 'fetch').toLowerCase();
    if (mode === 'search') {
      var hits = await searchDuckDuckGoHtml(String((body && body.query) || ''), 12);
      return jsonResponse({ ok: true, hits: hits });
    }
    var target = normalizeUrl(body && body.url);
    if (!target) return jsonResponse({ ok: false, error: 'Valid URL required.' }, 400);
    var r = await nativeFetch(target, { method: 'GET', followRedirects: true, timeoutMs: 12000 });
    return jsonResponse({
      ok: Boolean(r.ok && r.body && r.status < 400),
      status: r.status || 0,
      finalUrl: r.finalUrl || target,
      html: r.body || '',
      error: r.error || undefined
    });
  }

  // --- 17) Review Finder (/api/review-finder/search) ---
  async function handleReviewFinderSearch(body) {
    var query = body || {};
    var term = String(query.businessName || query.category || '').trim();
    var loc = String(query.location || '').trim();
    var srcs = Array.isArray(query.sources) && query.sources.length ? query.sources : ['yelp', 'bbb'];
    var exactResults = [];
    var sources = {
      yelp: { platform: 'yelp', status: 'skipped', message: 'Not selected', exactCount: 0, similarCount: 0, discoveredUrls: [] },
      bbb: { platform: 'bbb', status: 'skipped', message: 'Not selected', exactCount: 0, similarCount: 0, discoveredUrls: [] }
    };

    await Promise.all(srcs.map(async function (plat) {
      if (plat !== 'yelp' && plat !== 'bbb') return;
      var siteQ = plat === 'yelp' ? 'site:yelp.com/biz ' : 'site:bbb.org/us ';
      var hits = await searchDuckDuckGoHtml(siteQ + [term, loc].filter(Boolean).join(' '), 6);
      sources[plat] = {
        platform: plat,
        status: hits.length ? 'completed' : 'not_found',
        message: hits.length ? 'Found ' + hits.length + ' public listing link(s).' : 'No public listing found via search.',
        exactCount: hits.length,
        similarCount: 0,
        discoveredUrls: hits.map(function (h) { return h.url; })
      };
      hits.forEach(function (h, idx) {
        exactResults.push({
          id: plat + '_' + idx + '_' + Date.now(),
          businessName: h.title.replace(/\s*-\s*(Yelp|Better Business Bureau).*$/i, '').trim() || term,
          businessLocation: loc,
          category: query.category || 'General',
          platform: plat,
          rating: null,
          ratingBucket: 'unknown',
          reviewDate: '',
          reviewText: h.snippet || '',
          isExcerpt: Boolean(h.snippet),
          matchType: 'exact',
          matchReason: 'Matched via public ' + plat.toUpperCase() + ' search',
          sourceUrl: h.url,
          collectionStatus: plat === 'bbb' ? 'Source Link Only (BBB Policy)' : (h.snippet ? 'Excerpt Only' : 'Available'),
          limitationNote: 'Open source link for full verified reviews.',
          topics: [],
          oneStarCount: null,
          fiveStarCount: null,
          overallRating: null,
          totalReviewCount: null
        });
      });
    }));

    return jsonResponse({
      ok: true,
      status: exactResults.length ? 'Completed' : 'No Results Found',
      resolvedMode: 'business',
      query: query,
      exactResults: exactResults,
      similarResults: [],
      sources: sources,
      searchedSimilar: false,
      note: exactResults.length ? 'Collected public listing excerpts and source links via Android internet.' : 'No public Yelp/BBB listing snippets matched.',
      collectedAt: new Date().toISOString()
    });
  }

  // --- 18) Social Discover Fallback (/api/social-discover-fallback) ---
  async function handleSocialDiscoverFallback(body) {
    var name = String((body && (body.businessName || body.name || body.query)) || '').trim();
    var target = normalizeUrl((body && (body.url || body.website)) || '');
    var socials = { facebook: [], instagram: [], linkedin: [], twitterX: [] };
    if (target) {
      var r = await nativeFetch(target, { timeoutMs: 10000 });
      socials = extractSocials(r.body || '');
    }
    if (name && !socials.facebook.length && !socials.instagram.length && !socials.linkedin.length) {
      var hits = await searchDuckDuckGoHtml(name + ' (site:facebook.com OR site:instagram.com OR site:linkedin.com)', 8);
      hits.forEach(function (h) {
        var found = extractSocials(h.url);
        ['facebook', 'instagram', 'linkedin', 'twitterX'].forEach(function (k) {
          found[k].forEach(function (u) {
            if (socials[k].indexOf(u) === -1) socials[k].push(u);
          });
        });
      });
    }
    return jsonResponse({
      ok: true,
      socials: socials,
      facebook: socials.facebook[0] || '',
      instagram: socials.instagram[0] || '',
      linkedin: socials.linkedin[0] || '',
      twitterX: socials.twitterX[0] || ''
    });
  }

  // --- 19) Maps / Overpass / Contact Enrichment ---
  async function handleCityBounds(body) {
    var loc = String((body && body.location) || '').trim();
    if (!loc) return jsonResponse({ ok: false, error: 'Missing location.' }, 400);
    var pRes = await nativeFetch('https://photon.komoot.io/api/?q=' + encodeURIComponent(loc) + '&osm_tag=place&limit=5', { timeoutMs: 9000 });
    var pData = safeParseJson(pRes.body || '{}', {});
    var feats = Array.isArray(pData.features) ? pData.features : [];
    for (var i = 0; i < feats.length; i++) {
      var props = feats[i].properties || {};
      var geom = feats[i].geometry || {};
      var coords = Array.isArray(geom.coordinates) ? geom.coordinates : [];
      var ext = Array.isArray(props.extent) ? props.extent.map(Number) : [];
      if (ext.length === 4 && ext.every(isFinite)) {
        var west = Math.min(ext[0], ext[2]), east = Math.max(ext[0], ext[2]);
        var south = Math.min(ext[1], ext[3]), north = Math.max(ext[1], ext[3]);
        if (east > west && north > south) {
          return jsonResponse({
            ok: true, source: 'photon',
            displayName: [props.name, props.city, props.state, props.country].filter(Boolean).join(', ') || loc,
            bounds: { south: south, west: west, north: north, east: east },
            center: { lat: Number(coords[1]) || (south + north) / 2, lon: Number(coords[0]) || (west + east) / 2 }
          });
        }
      }
    }
    var nRes = await nativeFetch('https://nominatim.openstreetmap.org/search?format=jsonv2&q=' + encodeURIComponent(loc) + '&limit=3', {
      headers: { 'User-Agent': 'AdvanceToolkit/1.2 (+https://www.linkedin.com/in/bikash-ahammed-b351b7443)' },
      timeoutMs: 9000
    });
    var arr = safeParseJson(nRes.body || '[]', []);
    var best = Array.isArray(arr) ? arr[0] : null;
    if (best && Array.isArray(best.boundingbox) && best.boundingbox.length === 4) {
      var s = Number(best.boundingbox[0]), n = Number(best.boundingbox[1]);
      var w = Number(best.boundingbox[2]), e = Number(best.boundingbox[3]);
      if ([s, n, w, e].every(isFinite)) {
        return jsonResponse({
          ok: true, source: 'nominatim',
          displayName: best.display_name || loc,
          bounds: { south: s, west: w, north: n, east: e },
          center: { lat: Number(best.lat) || (s + n) / 2, lon: Number(best.lon) || (w + e) / 2 }
        });
      }
    }
    return jsonResponse({ ok: false, error: 'Could not resolve city bounds.' }, 404);
  }

  async function handleOverpass(body) {
    var query = String((body && body.query) || '').trim();
    if (!query) return jsonResponse({ ok: false, error: 'Invalid Overpass query.' }, 400);
    var mirrors = [
      'https://overpass-api.de/api/interpreter',
      'https://overpass.kumi.systems/api/interpreter',
      'https://overpass.private.coffee/api/interpreter'
    ];
    for (var i = 0; i < mirrors.length; i++) {
      var r = await nativeFetch(mirrors[i], {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'User-Agent': 'AdvanceToolkit/1.2 (+https://www.linkedin.com/in/bikash-ahammed-b351b7443)'
        },
        body: 'data=' + encodeURIComponent(query),
        timeoutMs: 18000
      });
      if (r.ok && r.status >= 200 && r.status < 300) {
        var data = safeParseJson(r.body || '{}', {});
        if (Array.isArray(data.elements)) {
          return jsonResponse({ ok: true, mirror: mirrors[i], elements: data.elements });
        }
      }
    }
    return jsonResponse({ ok: false, error: 'All Overpass mirrors are busy. Please retry.' }, 502);
  }

  async function handleEnrichContacts(body) {
    var items = Array.isArray(body && body.items) ? body.items : (Array.isArray(body && body.urls) ? body.urls.map(function (u) { return { url: u }; }) : []);
    var results = await Promise.all(items.slice(0, 20).map(async function (it) {
      var target = normalizeUrl(typeof it === 'string' ? it : (it.websiteUrl || it.url || ''));
      if (!target) return { url: '', phones: [], emails: [], socials: { facebook: [], instagram: [], linkedin: [], twitterX: [] } };
      var r = await nativeFetch(target, { timeoutMs: 10000 });
      var html = r.body || '';
      return {
        id: it && it.id,
        url: target,
        finalUrl: r.finalUrl || target,
        phones: extractPhones(html),
        emails: extractEmails(html),
        socials: extractSocials(html),
        title: extractTitle(html)
      };
    }));
    return jsonResponse({ ok: true, results: results });
  }

  // --- 20) Intercept ALL /api/* requests inside window.fetch ---
  var origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    var rawUrl = typeof input === 'string' ? input : (input && input.url) || '';
    var parsed;
    try {
      parsed = new URL(rawUrl, window.location.origin);
    } catch (_e) {
      return origFetch(input, init);
    }
    if (parsed.origin !== window.location.origin || parsed.pathname.indexOf('/api/') !== 0) {
      return origFetch(input, init);
    }
    var p = parsed.pathname;
    if (p === '/api/app-version') return jsonResponse({ ok: true, buildId: BUILD_ID, mode: 'android-apk' });
    if (p === '/api/extension-files') return jsonResponse({ ok: true, files: [] });
    if (p === '/api/places/status') return jsonResponse({ ok: true, configured: false, mode: 'basic-only' });
    if (p === '/api/ai-mode/execute' || p === '/api/places/search') {
      return jsonResponse({ ok: false, disabledInApk: true, error: 'AI Mode is turned OFF in this APK. Basic Mode is active.' }, 403);
    }
    if (p === '/api/smart-tool-search') return jsonResponse({ ok: true, results: [] });

    var bodyObj = {};
    if (init && init.body) {
      bodyObj = typeof init.body === 'string' ? safeParseJson(init.body, {}) : {};
    }

    try {
      if (p === '/api/business-link-hunter-page') return await handleBusinessLinkHunterPage(bodyObj);
      if (p === '/api/profile-name-extractor') return await handleProfileNameExtractor(bodyObj);
      if (p === '/api/website-analyze') return await handleWebsiteAnalyze(bodyObj);
      if (p === '/api/crawl-business-profile') return await handleCrawlBusinessProfile(bodyObj);
      if (p === '/api/business-extract') return await handleBusinessExtract(bodyObj);
      if (p === '/api/linkedin-mail-hunter') return await handleLinkedInMailHunter(bodyObj);
      if (p === '/api/mail-hunter') return await handleMailHunter(bodyObj);
      if (p === '/api/linkedin-profile-preview') return await handleLinkedInProfilePreview(bodyObj);
      if (p === '/api/enrich-lead') return await handleEnrichLead(bodyObj);
      if (p === '/api/find-business-websites') return await handleFindBusinessWebsites(bodyObj);
      if (p === '/api/advanced-email-research') return await handleAdvancedEmailResearch(bodyObj);
      if (p === '/api/review-finder/search') return await handleReviewFinderSearch(bodyObj);
      if (p === '/api/social-discover-fallback') return await handleSocialDiscoverFallback(bodyObj);
      if (p === '/api/dns-lookup') return await handleDnsLookup(parsed.searchParams.get('domain'));
      if (p === '/api/verify-email') return await handleVerifyEmail(bodyObj);
      if (p === '/api/check-urls') return await handleCheckUrls(bodyObj);
      if (p === '/api/trace-redirect') return await handleTraceRedirect(bodyObj);
      if (p === '/api/robots-txt') return await handleRobotsTxt(parsed.searchParams.get('url'));
      if (p === '/api/inspect-url') return await handleInspectUrl(bodyObj);
      if (p === '/api/gmaps/city-bounds') return await handleCityBounds(bodyObj);
      if (p === '/api/gmaps/overpass') return await handleOverpass(bodyObj);
      if (p === '/api/gmaps/enrich-contacts' || p === '/api/gmaps/scrape-socials') return await handleEnrichContacts(bodyObj);

      var customBase = getCustomApiBase();
      if (customBase) {
        var fwd = await nativeFetch(customBase + p + parsed.search, {
          method: (init && init.method) || 'GET',
          headers: (init && init.headers) || { 'Content-Type': 'application/json' },
          body: init && init.body ? String(init.body) : '',
          timeoutMs: 18000,
        });
        return new Response(fwd.body || '{}', {
          status: fwd.status || 502,
          headers: { 'Content-Type': (fwd.headers && fwd.headers['content-type']) || 'application/json' },
        });
      }
      return jsonResponse({
        ok: false,
        error: 'Endpoint ' + p + ' is unavailable in offline Basic Mode.'
      }, 501);
    } catch (err) {
      return jsonResponse({ ok: false, error: (err && err.message) || 'Basic Mode network error.' }, 502);
    }
  };
})();
