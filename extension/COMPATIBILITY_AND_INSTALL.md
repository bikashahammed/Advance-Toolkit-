# Advance Toolkit — Universal Cross-Browser Compatibility & Installation Guide

**Project Owner:** Bikash Ahammed  
**Profile:** https://www.linkedin.com/in/bikash-ahammed-b351b7443  
**Copyright:** © 2026 Bikash Ahammed. All Rights Reserved.  
**Manifest Version:** Chrome Extension Manifest V3 (`manifest_version: 3`)  
**Total Tools Discovered & Managed:** 28 Active Tools  

---

## 1. Architecture Overview

Advance Toolkit uses a **standards-first Chromium MV3 architecture** with runtime feature detection (`core/browser-compat.js`), automatic tool discovery (`core/tool-discovery.js`), and versioned schema v2 storage (`core/settings-store.js`):

- **No browser-name locking:** Features adapt dynamically based on whether `chrome.storage.local`, `chrome.tabs`, `chrome.scripting`, `chrome.downloads`, `chrome.permissions`, `chrome.notifications`, `BroadcastChannel`, and `IndexedDB` are actually exposed at runtime.
- **Persistent Multi-Window Storage:** Primary persistence uses `chrome.storage.local` / `browser.storage.local` with non-destructive v1 → v2 migration, `storage.onChanged` synchronization, and `BroadcastChannel` fallback.
- **Secret Isolation:** Private API keys (Google Maps Places key, Email Verifier key, Webhook bearer tokens) are stored exclusively in `toolkit_secrets_v2` inside local extension storage and automatically stripped from all exported JSON backups.
- **Responsive Settings Dashboard:** Desktop sidebar navigation automatically adapts to an Android/mobile-friendly top drawer below `960px` with touch-friendly `44px` controls.

---

## 2. Target Browser Installation Instructions

### A. Google Chrome (Windows / macOS / Linux)
1. Download and extract `bikash-ultimate-research-toolkit-v1.0.0.zip`.
2. Open `chrome://extensions` in the address bar.
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the extracted folder containing `manifest.json`.
5. Pin **Advance Toolkit** from the Chrome toolbar puzzle icon and click to open the Dashboard or Settings.

### B. Brave Browser (Desktop)
1. Extract the extension ZIP folder.
2. Navigate to `brave://extensions`.
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the extracted folder.
5. Note: If running strict Brave Shields or aggressive tracker blocking, keep **Allow access to file URLs** off unless importing local files; all core 28 tools work normally with zero external telemetry.

### C. Microsoft Edge (Desktop)
1. Extract the extension ZIP folder.
2. Navigate to `edge://extensions`.
3. Turn ON **Developer mode** in the left sidebar.
4. Click **Load unpacked** and pick the folder containing `manifest.json`.

### D. Opera & Vivaldi (Desktop Chromium)
- **Opera:** Open `opera://extensions`, toggle **Developer mode**, click **Load unpacked**, and select the extracted directory.
- **Vivaldi:** Open `vivaldi://extensions`, toggle **Developer mode**, click **Load unpacked**, and select the extracted directory.

### E. Quetta Browser (Android Mobile Extension Support)
1. Transfer and extract `bikash-ultimate-research-toolkit-v1.0.0.zip` onto your Android device storage.
2. Open **Quetta Browser** → **Menu** → **Extensions** (or `quetta://extensions`).
3. Enable **Developer mode** and tap **Load from directory / Load unpacked**.
4. Select the extracted folder (`manifest.json` root).
5. Mobile optimizations automatically adapt:
   - Default batch size & concurrency scale down when Android/mobile is detected to conserve RAM and battery.
   - If `chrome.downloads.download` is restricted on a mobile WebView build, exports transparently fall back to HTML5 Blob downloads.
   - **LinkedIn in Android** converts PC-copied LinkedIn URLs (regional subdomains, Sales Navigator, `/overlay/`, `/comm/`) into verified Android App Links, `linkedin://` deep links, and `intent://...#Intent;scheme=https;package=com.linkedin.android;...;end` URIs.

---

## 3. Compatibility & Verification Disclosure

| Capability / API | Implementation Strategy | Mobile / Quetta Android Fallback |
|---|---|---|
| `storage.local` | Primary v2 settings & workspace store | `localStorage` + `IndexedDB` fallback |
| `storage.onChanged` | Cross-tab/page live sync | `BroadcastChannel` sync |
| `tabs` & `scripting` | Active tab DOM extraction & LinkedIn in Android | Paste HTML / Direct Public URL input |
| `downloads` | File export for CSV / XLSX / JSON / TXT | HTML5 Blob anchor download |
| `notifications` | Native extension completion alerts | In-app non-blocking toast banners |
| `permissions.getAll` | Live runtime permission inspection | Static `manifest.json` inspection |
| Background Service Worker | Event-driven MV3 background worker | Foreground queue when Android suspends SW |

**Important Verification Note:** Automated checks inside this build workspace verify MV3 `manifest.json` validity, static JS/ESM module integrity, all 28 tool registrations, v1→v2 schema migration, secret stripping on export, and web build compilation. Interactive manual installation inside standalone desktop browsers (Chrome, Brave, Edge, Opera, Vivaldi) and Android Quetta Browser should be tested directly on your target device using the unpacked instructions above.
