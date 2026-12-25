# Audit and verification notes

Date: 2026-12-25
Scope: local rehome of the Cat Cursor single-page app into `/Users/aelfestijo/Projects/cat-cursor`

## 1. Source review

The live page was inspected as served HTML, script, and public images. Probe of common documentation endpoints (`robots.txt`, `sitemap.xml`, README, docs, `llms.txt`, source map) returned no documents; there is no published API or SDK. Everything needed to reproduce the page is in the client bundle and its images.

The audit snapshot is preserved under `reference/original/` and is **not** part of the build or the served surface:

| Snapshot file | Notes |
| --- | --- |
| `index.html` | Original page with inline CSS, markup, and remote references |
| `app.js` | Original minified bundle |
| `app.pretty.js` | Prettier-formatted bundle used as extraction source |
| `headers.txt`, `app.headers.txt` | Original response headers |
| `figtree.css` | Upstream Google Fonts declaration |
| `assetrs/cat-cursor-logo-mark.png` | 2048×2048 PNG |
| `assetrs/cat-cursor-og.png` | 1200×630 PNG |

### What the original bundle contains

- **One self-contained script.** Four public globals/classes: `CatPose`, `CatRig`, `CatClips`, and `CatController`, followed by the application shell.
- **Rig layers.**
  - `pose` — pose defaults, merge, lerp, angle wrap.
  - `rig` — procedural canvas-2D cat rendering, black and orange coats.
  - `clips` — 16 clips, 8 directions; frame counts and durations vary by clip.
  - `breeds`, `hamster`, `rabbit` — coat/motion packs for dog, pug, dachshund, hamster, and rabbit. These animals stay **locked "coming soon"** in the UI.
  - `controller` — cursor following, click/swat, shake, sleep/wake, yarn grabbing, physics, and pointer capture.
- **Audio.** Multiple base64 MP3 assets decoded into Web Audio buffers, with rolling purr/sleep loops and per-animal voice choices. There are no `<audio>`, `new Audio`, `createObjectURL`, or media fetches.
- **Original external surface.**
  - `/app.js` (same-origin script).
  - Google Fonts CSS for Figtree.
  - An X/Twitter outbound link in the header.
  - Upstream page metadata/OG URLs.

### Original bundle static audit

Searched the bundle for `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`, `eval`, `new Function`, dynamic `import(`, `postMessage`, `window.open`, `document.write`, `srcdoc`, `createObjectURL`, `new Audio`, `<audio`, `document.cookie`, `serviceWorker`, `getUserMedia` and absolute URLs. None of these appear. The only persistent browser state is three `localStorage` keys: `cat-cursor-coat`, `cat-cursor-sound`, `cat-cursor-volume`.

The live page offers 11 bottom action chips, a desktop `meow.txt` file simulation, a sprite-sheet studio, and a square capture stage reachable via `#x`, `#x-sheet`, and `#x-mechanism`.

## 2. Localisation changes

### Assets and markup

- `index.html` was rewritten with local metadata only. Removed: upstream domain/OG references, the outbound X/Twitter link, and remote Google Fonts links.
- The favicon was extracted from its inline data URI into `assets/img/favicon.svg`; logo mark and OG image are local copies under `assets/img/`.
- Figtree weights 500 and 700 (latin and latin-ext WOFF2) are self-hosted in `assets/fonts/` with local `@font-face` rules in `src/styles.css`; the SIL OFL 1.1 license is kept at `assets/fonts/OFL.txt`.
- Added a CSP `<meta>` tag matching the server's CSP (without `frame-ancestors`, which browsers ignore in meta tags). The server sends the header on every response.
- The capture stage (`#x` family) remains. Only the outbound social link was removed.

### Source organisation

`app.pretty.js` was split at the clean IIFE boundaries into readable modules; no cat animation or controller logic was rewritten:

| Local source | Extracted lines in `app.pretty.js` | Role |
| --- | --- | --- |
| `src/engine/pose.js` | 3–87 | Pose defaults/interpolation |
| `src/engine/rig.js` | 88–2556 | Rig renderer + coat registry |
| `src/engine/clips.js` | 2557–3712 | 16 clips + animal override hook |
| `src/engine/breeds.js` | 3713–5207 | Dog/pug/dachshund pack |
| `src/engine/hamster.js` | 5208–6133 | Hamster pack |
| `src/engine/rabbit.js` | 6134–7208 | Rabbit pack |
| `src/engine/controller.js` | 7209–9097 | Controller + physics |
| `src/app.js` | 9098–11727 | Audio bank, audio engine, desktop simulation, sheet studio, capture stage, UI wiring |

`src/styles.css` is the self-hosted font rules followed by the original stylesheet. Unused extraction output (`src/styles.raw.css`) was removed.

`scripts/build.mjs` concatenates the seven engine modules and the app shell into one strict IIFE `app.js`; the engine globals and relative order are unchanged from the original bundle. It copies `src/styles.css` to `styles.css`. There is no transpiler, minifier, or third-party build tool.

### Server

`scripts/serve.mjs` is a zero-dependency Node HTTP server:

- binds `127.0.0.1` only;
- answers `GET`/`HEAD` only (`405` otherwise);
- allowlists `/`, `/index.html`, `/styles.css`, `/app.js`, and files under `/assets/`;
- rejects paths containing `..` before any URL normalisation, plus null bytes, backslashes, and anything that resolves outside the allowlist;
- sends CSP, COOP, CORP, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and `Permissions-Policy` disabling accelerometer, camera, geolocation, gyroscope, magnetometer, microphone, payment, and USB;
- sets `no-cache` on HTML/CSS/JS and one-hour caching on `/assets/`.

The server is exported (`createStaticServer`, `startStaticServer`, `resolvePublicPath`) so tests can exercise it on an ephemeral loopback port.

## 3. Security controls mapped to checks

| Control | Implementation | Automated check |
| --- | --- | --- |
| No remote code or assets | Local `index.html`, `styles.css`, `app.js`, `assets/`; CSP `script-src 'self'` | `static.test.mjs` scans built files for URLs/upstream identifiers/APIs |
| No exfiltration channel | CSP `connect-src 'none'`, `media-src 'none'`; no network APIs in bundle | `static.test.mjs`; `server.test.mjs` asserts exact CSP |
| No inline script | External `app.js`; no inline event attributes | `static.test.mjs` |
| Local-only binding | `listen(PORT, "127.0.0.1")` | `server.test.mjs` checks address |
| No source/config/reference exposure | Allowlist in `resolvePublicPath` | `server.test.mjs` sends raw/encoded traversal, dotfiles, `src/`, `tests/`, `scripts/`, `reference/`, `package.json`, `README.md` |
| No dangerous HTTP methods | Method gate | `server.test.mjs` tests POST/PUT/PATCH/DELETE/OPTIONS → `405` |
| Font/image integrity | Magic bytes checked for WOFF2/PNG; CSS URL targets exist | `static.test.mjs` |
| Media/device permissions denied | `Permissions-Policy` + no media APIs | `server.test.mjs` / `static.test.mjs` |
| Default cat is black | Registry default + app restores only selectable coats from storage | `engine.test.mjs` + manual browser check with cleared `localStorage` |

CSP `style-src` includes `'unsafe-inline'` because the app positions dynamic elements with inline style properties and has two inline `style` attributes in markup. Scripts remain strictly self-hosted.

## 4. Manual browser verification (local build)

Tested against `http://127.0.0.1:4173` in the owned Chrome preview tab at 1280×800, with a fresh reload and `localStorage.clear()`:

1. **Load / network.** Only local requests: `/`, `/styles.css`, `/assets/fonts/figtree-latin.woff2`, `/app.js` (all `200`). No console entries. Network panel showed no external hosts.
2. **Default coat.** With empty storage, header selected **Black cat**, and the loading demo played on the black cat.
3. **Pointer moves.** Hovering at `(250,230)` walked the cat toward the pointer and highlighted **Move**.
4. **Clicks.** Left click at `(480,310)` moved the cat and swatted (Left click highlight); right click at `(760,320)` raised the alert pose (Right click highlight); middle click at `(260,500)` performed the double-paw reaction (Middle click highlight).
5. **Action chips.** Load, Scroll, Drag yarn, Shake gently, Shake hard, and Rest all animated and highlighted; after Rest the cat slept and woke on the next pointer/interaction. Drag yarn ran the full loop and settled back to rest.
6. **Coat picker.** Orange striped cat selected, rendered, and stored `cat-cursor-coat=orange`; selecting Brown dog showed the "Coming soon / on its way" toast and did not change coat; Black cat restored and stored `black`; reloading with orange restored orange; removing the key returned black.
7. **Sound / volume.** Sound button toggled `aria-pressed`, changed the icon, and stored `cat-cursor-sound=off/on`. Simulated Volume Down key opened the volume HUD; ArrowDown on the focused slider stored `cat-cursor-volume=48` and announced value 48 to assistive tech.
8. **Desktop easter egg.** Double-clicking `meow.txt` selected it; right-clicking it opened the macOS-style menu (`Open`, `Open With`, `Move to Trash`, `Get Info`, `Rename`, …); clicking **Open** spawned the `meow.txt` window with the cat's to-do list. File/menu logic is otherwise untouched from the original bundle.
9. **Sprite sheet.** `#sheet` listed all 16 clips, with 8 facing buttons, speed `0.25x/0.5x/1x`, Show bones, pause/next/previous, frame scrubber, and 16 frame strips. Selecting Roll, facing up-right, speed 0.5x, Show bones, pause, next, and scrub worked; bones overlay rendered on both the player and strips.
10. **Capture stage.** `#x-sheet` showed the square 4×4 sprite sheet with Playground/Sprite sheet/Mechanism tabs and `html.post`; clicking Mechanism navigated to `#x-mechanism` with the player and controls inside the square.
11. **Server surface.** Raw `GET /assets/../index.html` returned `404` after the path-handling tightening (verified again with curl against the running server); `/src/app.js` and unknown paths return `404`.

## 5. Automated test summary

`npm test` runs the build and **31 tests**:

- `tests/engine.test.mjs` — 7 tests
- `tests/static.test.mjs` — 9 tests
- `tests/server.test.mjs` — 15 tests

Result at time of writing: **31 passed, 0 failed** (Node v22.23.1).

## 6. Known limitations and deliberate differences

- **No host-level OS cursor replacement.** Like the original, the cat lives inside the page and follows pointer events there.
- **Upstream social/share link removed.** The capture stage is still present and hash-addressable; no outbound posting is wired up.
- **Only black and orange are selectable.** Dog, pug, dachshund, hamster, and rabbit rigs exist and are render-tested, but the picker keeps them marked "coming soon", matching the live app.
- **Desktop simulation only.** `meow.txt`, its context menu, rename, duplicate, trash, and windows are page-local and reset on reload. No real filesystem is touched.
- **Audio starts after a gesture.** Browser autoplay policy keeps Web Audio suspended until the first pointer/keyboard interaction; the sound setting and volume HUD still respond immediately.
- **Asset ownership.** The character art, procedural rig, animation data, audio bank, and Figtree font are third-party creative works. Provenance is recorded above; review rights before public redistribution.
- **Reference snapshot.** `reference/original/` intentionally remains in the workspace for traceability but is not built or served. Do not copy it into a public deployment alongside the built files.

## 7. Maintenance checklist

1. Edit source files under `src/` (and `index.html` if markup changes).
2. Run `npm run build`.
3. Run `npm test` (or `npm run check`) and confirm all tests pass.
4. For UI or interaction changes, run `npm start` and re-check the browser flows in section 4.
5. If a new shipped asset is added, place it under `assets/` or update the allowlist and CSP deliberately; extend `tests/static.test.mjs` to cover it.
