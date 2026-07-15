# BreakingBadRequest

BreakingBadRequest is a Manifest V3 browser extension (Chrome + Firefox) for developers to mock
API responses and rewrite outgoing requests (URL, method, query params, headers, body) directly
in the page, plus a DevTools panel to inspect what was intercepted.

This document describes how to build the add-on from source, for reviewers and contributors alike.

## Operating system and environment requirements

The build is pure Node.js/Vite and has no native/compiled dependencies, so it is
OS-independent. It has been built and tested on:

- Windows 10/11
- macOS
- Linux

You need:

- **Node.js**: `^18.0.0 || ^20.0.0 || >=22.0.0` (LTS 20.x or 22.x recommended). Download from
  https://nodejs.org/.
- **npm**: the version bundled with your Node.js install (npm 9+). This project uses
  `package-lock.json`, so `npm` (not `yarn`/`pnpm`) must be used to get a reproducible install.

No other system packages, compilers, or global CLI tools are required.

## Getting the source

The full, unmodified source is the contents of this repository/archive. Nothing is generated or
downloaded at build time other than the exact npm packages pinned in `package-lock.json`.

## Step-by-step build instructions

1. Install Node.js (see version above), which includes npm.
2. From the project root, install the exact pinned dependencies:

   ```bash
   npm ci
   ```

   (`npm ci` is used deliberately instead of `npm install` because it installs strictly from
   `package-lock.json`, guaranteeing the same dependency versions the reviewer/store sees.)

3. Build the extension for the target browser:

   ```bash
   npm run build:firefox   # outputs to dist/firefox
   npm run build:chrome    # outputs to dist/chrome
   ```

   Each command runs `vite build` with the corresponding `manifest.firefox.json` /
   `manifest.chrome.json`, TypeScript compilation, and Tailwind CSS processing, and writes a
   complete, loadable extension into `dist/<browser>/`.

4. Load the built extension to verify it:
   - **Firefox**: open `about:debugging#/runtime/this-firefox` → "Load Temporary Add-on..." →
     select `dist/firefox/manifest.json`.
   - **Chrome**: open `chrome://extensions` → enable "Developer mode" → "Load unpacked" → select
     the `dist/chrome` folder.

### One-step build script

`build.mjs` automates steps 2–3 above (dependency install + both browser builds) in one command:

```bash
node build.mjs
```

It runs `npm ci` followed by `npm run build:firefox` and `npm run build:chrome`, and fails fast
(non-zero exit code) if any step fails. It requires only Node.js/npm as described above — no
shell-specific syntax, so it runs identically on Windows, macOS, and Linux.

## Other useful commands

```bash
npm run dev:firefox    # watch build → dist/firefox, for loading as a temporary add-on while iterating
npm run type-check     # vue-tsc --noEmit, TypeScript type checking across the whole project
```

There are no lint or automated test scripts configured for this project.

## Project layout (for reference)

- `src/injected/` — script injected into the page's MAIN world to intercept `fetch`/`XHR`.
- `src/content/` — isolated-world content script relaying messages between the page and the
  extension.
- `src/background/` — MV3 service worker (message routing, per-tab log buffer, DevTools port).
- `src/popup/`, `src/options/`, `src/devtools/` — the three Vue 3 UI surfaces (popup, options
  page, DevTools panel), each its own Vite entry point.
- `src/shared/` — types, storage wrapper, pattern matching, import/export logic shared by the UI
  surfaces.
- `manifest.chrome.json` / `manifest.firefox.json` — per-browser MV3 manifests consumed by the
  Vite build.
- `vite.config.ts` — build configuration (per-browser output dir, manifest selection, extra
  non-HTML entry points, a small plugin fixing a DevTools-panel-only CORS issue).

No build step modifies, minifies-beyond-standard-Vite-output, or otherwise obscures the source in
a way that would prevent a reviewer from mapping the built `dist/` output back to the
corresponding file under `src/`; the build's `entryFileNames` configuration intentionally mirrors
each source file's path 1:1 in the output for this reason.
