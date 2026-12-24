# Advance Toolkit

A unified, production-ready **Chrome Extension (Manifest V3)** workspace opening inside a dedicated browser tab, integrating **Bulk Search Pro**, **Business Information Extractor**, **B2B Lead Enrichment**, **Email Verification Tool**, **Mail Hunter**, **Advanced Email Finder**, **Advanced Excel Duplicate Remover**, **Fake name Generator**, **LinkedIn in Android**, **Bulk Search**, **2FA Secret Key Analyzer**, and additional modular tools (**29 total**) across Link Research, Website Research, Business Research, Data Management, and Security & Auth.

- **Owner & Copyright**: © 2026 Bikash Ahammed. All Rights Reserved.
- **Developer Profile**: [Bikash Ahammed on LinkedIn](https://www.linkedin.com/in/bikash-ahammed-b351b7443)

## Installation (Desktop Chrome & Quetta Browser on Android)

### Desktop Google Chrome / Edge / Brave
1. Download and extract the extension ZIP archive to a local folder.
2. Open Google Chrome and navigate to `chrome://extensions`.
3. Enable **Developer mode** using the toggle in the top-right corner.
4. Click **Load unpacked** and select the extracted folder containing `manifest.json`.
5. Pin the **Advance Toolkit** icon to your toolbar and click it to launch the full-tab workspace.

### Quetta Browser (Android) — LinkedIn in Android Usage
1. Download and extract the extension ZIP archive into a permanent folder on your Android device storage.
2. Open **Quetta Browser** -> open the **Extensions** menu -> turn on **Developer mode**.
3. Choose **Load unpacked / Add from folder** and select the extracted folder containing `manifest.json`.
4. Open **Advance Toolkit** -> **Tools Menu / Additional Tools** -> **LinkedIn in Android**.
5. Paste any PC-copied profile (`/in/...`, regional `uk./bd.linkedin.com`, Sales Navigator `/sales/lead/...`, `/overlay/...`, `/details/...`, `/comm/...`), tracking link, redirect wrapper, `lnkd.in` shortlink, or bulk batch to find Android-ready links and open the profile directly in LinkedIn (`com.linkedin.android`).

## Optional Web Backend Configuration (`.env`)

When running the accompanying Express + React web app, optional environment variables enable deeper server-side checks without exposing API keys in the browser:

- `EMAIL_VERIFIER_PROVIDER` & `EMAIL_VERIFIER_API_KEY` — Optional provider (`zerobounce`, `abstract`, `hunter`) for live mailbox verification.
- `ENABLE_DIRECT_SMTP_PROBE` & `SMTP_HELO_DOMAIN` — Set `ENABLE_DIRECT_SMTP_PROBE=true` to enable read-only port-25 SMTP `VRFY`/`RCPT TO` probes (`HELO`/`EHLO` using `SMTP_HELO_DOMAIN`) where outbound port 25 is allowed.
- `LEAD_ENRICHMENT_API_KEY` — Optional external company enrichment API key; without it, B2B Lead Enrichment extracts only verified public website metadata and never fabricates missing fields.

## Folder Structure

- `manifest.json` — Manifest V3 configuration with single action button & strict CSP
- `background/service-worker.js` — Single-tab focus/launch handler, execution guard, search/crawling proxy, LinkBridge redirect tracer, Business Info, B2B Lead Enrichment, Email Verification, DNS/RDAP & redirect tracer
- `content/extractor.js` — User-triggered DOM extractor for publicly visible links, metadata, headings, and tech markers
- `dashboard/` — Full-tab Bulk Search Pro workspace and specialized UI modules (`dashboard.html`, `dashboard.js`, `linkbridge-ui.js`, `mail-hunters-ui.js`, `advanced-email-finder-ui.js`, `business-extractor-ui.js`, `business-link-hunter-ui.js`, `b2b-enrichment-ui.js`, `email-verifier-ui.js`, `excel-duplicate-remover-ui.js`, `identity-ui.js`, `totp-analyzer-ui.js`, `analyzer-ui.js`, `social-organizer-ui.js`)
- `settings/settings.html` & `settings.js` — Theme switcher (Light/Dark), feature button toggles, and per-tool ON/OFF management
- `tools/` — Modular 29-tool registry (`registry.js`), LinkedIn in Android engine (`linkbridge-engine.js`), core execution & crawler engines, `identity-generator/` engine & cartoon portraits, `excel-dedupe/` parser & chunk worker, and OOXML `.xlsx` exporter (`xlsx-exporter.js`)
- `data/storage.js` — `chrome.storage.local` + `IndexedDB` persistence layer
- `icons/` — Custom `16x16`, `32x32`, `48x48`, and `128x128` PNG icons + vector logo

## Privacy & Compliance

- Stores all datasets locally in IndexedDB and settings in `chrome.storage.local`.
- Never collects passwords, cookies, authentication tokens, or private data.
- Disabled tools are strictly blocked from execution at both UI and background worker levels.
