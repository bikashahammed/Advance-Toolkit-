/**
 * Advance Toolkit — Permanent Dark Mode Pre-Paint Bootstrap (MV3 CSP-Safe)
 * All alternate themes and light/system modes are removed. Strictly Dark Mode only.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */
(function initOfflineThemeBoot() {
  'use strict';

  var CACHE_KEY = 'tk_theme_boot_v1';
  var ASSET_VERSION = '1.0.0';

  function applyCompactPrefs(prefs) {
    var root = document.documentElement;
    var p = prefs && typeof prefs === 'object' ? prefs : {};

    root.classList.add('dark');
    root.classList.toggle('compact-mode', Boolean(p.compactMode));
    root.classList.toggle('no-animations', p.animationsEnabled === false);

    root.dataset.uiTheme = 'neon-blue';
    root.dataset.theme = 'dark';
    root.dataset.activityTheme = 'neon-blue';
    root.dataset.glowIntensity = 'balanced';
    root.dataset.bgStyle = 'gradient';
    root.dataset.buttonStyle = 'rounded';
    root.dataset.surfaceTone = 'slate';
    root.dataset.themeAssetVersion = ASSET_VERSION;
    root.dataset.themeSource = 'local-bundled';

    root.style.setProperty('--accent', '#2563EB');
    root.style.setProperty('--accent-hover', '#2563EB');
    root.style.setProperty('--radius', '12px');
    root.style.setProperty('--font-size-base', '14px');
  }

  function persistCompactBootMirror(prefs) {
    try {
      var p = prefs && typeof prefs === 'object' ? prefs : {};
      var compact = {
        v: ASSET_VERSION,
        uiTheme: 'neon-blue',
        themeMode: 'dark',
        accentColor: '#2563EB',
        glowIntensity: 'balanced',
        backgroundStyle: 'gradient',
        recentActivityTheme: 'auto',
        buttonStyle: 'rounded',
        surfaceTone: 'slate',
        borderRadius: 12,
        fontSize: 'md',
        compactMode: Boolean(p.compactMode),
        animationsEnabled: p.animationsEnabled !== false,
      };
      localStorage.setItem(CACHE_KEY, JSON.stringify(compact));
    } catch (_err) {
      // ignore storage errors
    }
  }

  function dedupeThemeLinks() {
    try {
      var links = document.querySelectorAll('link[rel="stylesheet"][href*="theme.css"]');
      for (var i = 1; i < links.length; i++) {
        links[i].parentNode && links[i].parentNode.removeChild(links[i]);
      }
    } catch (_err) {
      // ignore
    }
  }

  window.__TK_THEME_BOOT__ = {
    version: ASSET_VERSION,
    saveMirror: persistCompactBootMirror,
    applyPrefs: applyCompactPrefs,
    getLocalAsset: function (name) {
      var safe = String(name || '').replace(/[^a-zA-Z0-9._-]/g, '');
      if (!safe) return '';
      if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function') {
        return chrome.runtime.getURL('assets/themes/' + safe + '?v=' + ASSET_VERSION);
      }
      return '../assets/themes/' + safe + '?v=' + ASSET_VERSION;
    },
  };

  dedupeThemeLinks();
  applyCompactPrefs({});

  try {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get(['toolkit_settings_v1'], function (res) {
        var s = res && res.toolkit_settings_v1;
        var app = s && s.appearance;
        applyCompactPrefs(app || {});
        persistCompactBootMirror(app || {});
      });
    }
  } catch (_err) {
    // ignore outside extension runtime
  }
})();
