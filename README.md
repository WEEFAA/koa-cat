# Koa cursor for macOS

Build the menu bar app with Rust and the Xcode Command Line Tools.

```sh
./scripts/bundle.sh
open "dist/Koa cursor.app"
```

Use **On** or **Off** from the Koa cursor menu bar icon. Under **Tail**, choose
**Default** or **Plume**. Under **Mode**, choose **Energetic** (direct pointer
following), **Lazy** (eases behind the pointer at a slower pace), or
**Wonderer** (follows energetically when the pointer moves, then wanders around
the screen with Perlin noise when the pointer rests). The app remembers your
choices. Move the pointer to lead the black cat, click to make it swat, or hold
the left button and move to make it grab on. Release the button to drop it. The
overlay passes mouse input through to the app underneath. The macOS app runs
with local resources and requires neither npm nor a server.

Run `cargo test` for the native tests and `npm test` for the overlay/engine
tests.

## Browser development tools

A little black cat with personality that lives on your cursor. This is a fully local, zero-dependency rebuild of the Koa cursor single-page app: the canvas cat, 16 animation clips, synthesised Web Audio sounds, sprite-sheet studio, capture stage, and desktop easter eggs all run from files in this folder.

- **Black cat first.** Fresh storage always starts with the **Black cat** selected.
- **No third-party runtime requests.** No CDNs, Google Fonts, remote scripts, analytics, social links, or upstream domains. The server CSP sets `connect-src 'none'`.
- **No install step.** There are no npm dependencies and no `node_modules`.
- **Loopback only.** The local server binds to `127.0.0.1` and serves an allowlist of built front-end files.

## Run it

Requires Node.js 20 or newer (verified on Node 22).

```sh
npm start
# → http://127.0.0.1:4173
```

`npm start` rebuilds the generated files and starts the local server. Use another port with `PORT=4174 npm start`. Stop with `Ctrl+C`.

| Command | What it does |
| --- | --- |
| `npm run build` | Regenerates `app.js` from `src/` and copies `src/styles.css` to `styles.css`. Deterministic, no bundler. |
| `npm start` | `build` followed by the loopback static server. |
| `npm run serve` | Serves the existing built files without rebuilding. |
| `npm test` | Builds, then runs the engine, static-audit, and server tests with `node --test`. |
| `npm run check` | Alias for `npm test`. |

If you prefer another static host, deploy only `index.html`, `styles.css`, `app.js`, and `assets/`. All routes are hash routes (`#play`, `#sheet`, `#x`, …), so no rewrite rules are needed. Keep the headers from `scripts/serve.mjs` in front of it if the host supports custom headers.

## What you get

### Play (`#play`)

The cat is a procedural 2D canvas rig, not a video or GIF. It follows your pointer, settles into poses, naps when left alone, and wakes when you move or tap. Hover, click, and the action chips drive everything:

| Demo / input | Behaviour |
| --- | --- |
| Move pointer | Cat walks toward the pointer, faces it, and sits or naps after a while. |
| Left click | Cat approaches and swats with one paw. |
| Right click | Cat approaches and raises a paw / stands alert. |
| Middle click | Cat approaches and performs the double-paw reaction. |
| Drag yarn | Cat chases and pounces on the yarn; drag near the cat to grab and carry it, then release to drop. |
| Load / Scroll / Volume | Loading, scrolling, and volume-key demos (also mapped to keyboard shortcuts such as `L` for load). |
| Shake gently / Shake hard | Shake reactions; gentle purrs/hearts, hard shake tumbles and dizzies. |
| Rest | Cat goes to sleep; any pointer movement or click wakes it. |
| Coat picker | **Black cat** (default) and **Orange striped cat** are selectable. Brown dog, Pug, Dachshund, Golden hamster, and Grey rabbit are labelled *coming soon* and are not selectable, matching the live app. |
| Sound button | Toggles sound on/off. |
| Volume HUD | Simulate OS volume keys (`VolumeUp`, `VolumeDown`, `VolumeMute`) to show the vertical volume HUD; focus it and use arrow keys to adjust. |
| Desktop `meow.txt` | A simulated desktop file. Select it, right-click for a macOS-style menu (Open, Rename, Duplicate, Move to Trash, tags, …), drag it around, or open it to read the cat's to-do list. This is an in-page easter egg with no real filesystem access and resets on reload. |

### Sprite sheet (`#sheet`)

A complete animation browser with 16 clips — Idle, Walk, Run, Sit, Loading, Lie down, Sleep, Wake up, Left paw, Right paw, Both paws, Spin and fall, Purr and turn, Stretch, Meow, Roll:

- eight facings and `0.25x` / `0.5x` / `1x` playback speeds;
- previous / play-pause / next frame buttons and a frame scrubber;
- **Show bones** overlay drawing the solved rig skeleton;
- a frame-by-frame strip for every clip (16 evenly sampled frames) with the current frame highlighted.

### Square capture stage (`#x`, `#x-sheet`, `#x-mechanism`)

A square, social-post-sized stage with **Playground**, **Sprite sheet**, and **Mechanism** tabs:

- `#x` — live playground with action chips.
- `#x-sheet` — overview of all 16 clips on a 4×4 sheet, plus click-through to a single-clip view.
- `#x-mechanism` — the selected clip played with rig bones shown, plus the full playback controls beneath.

The upstream share/social outbound link was removed. The capture stage itself still works locally.

### Preferences

Only three `localStorage` keys are used:

| Key | Values |
| --- | --- |
| `koa-cursor-coat` | `black` or `orange` |
| `koa-cursor-sound` | `on` or `off` |
| `koa-cursor-volume` | `0`–`100` |

Clear site data (or run `localStorage.clear()` in DevTools) to return to defaults: **black cat**, sound on, volume 50.

## Project layout

```text
.
├── index.html                 Hand-authored page shell, CSP meta, markup
├── styles.css                 Generated copy of src/styles.css (self-hosted Figtree + app CSS)
├── app.js                     Generated bundle (engine modules + app shell, one strict IIFE)
├── assets/
│   ├── fonts/                 Figtree latin/latin-ext WOFF2 + OFL.txt
│   └── img/                   favicon, logo mark, OG image
├── src/
│   ├── styles.css             Source stylesheet
│   ├── app.js                 App shell: embedded audio data, audio mixer, desktop sim, sheet studio, routing
│   └── engine/
│       ├── pose.js            CatPose — pose shape, defaults, interpolation, angle wrapping
│       ├── rig.js             CatRig — canvas renderer for the black and orange cats + coat/animal registry
│       ├── clips.js           CatClips — 16 keyframed clips + per-animal clip override hook
│       ├── breeds.js          Dog / pug / dachshund coat + motion pack (locked previews)
│       ├── hamster.js         Hamster coat + motion pack (locked preview)
│       ├── rabbit.js          Rabbit coat + motion pack (locked preview)
│       └── controller.js      CatController — cursor following, clicks/swats, shake, sleep, yarn physics
├── scripts/
│   ├── build.mjs              Zero-dependency build
│   └── serve.mjs              Loopback-only static server with allowlist + CSP/hardening headers
├── tests/
│   ├── engine.test.mjs        Pose/clip/rig/controller API tests and full-frame draw tests
│   ├── static.test.mjs        Built-artifact, local-asset, CSP, and forbidden-API audits
│   └── server.test.mjs        Allowlist, header, method, traversal, and binding tests
├── docs/
│   └── AUDIT.md               Provenance, security review, and browser verification notes
└── reference/
    └── original/              Upstream audit snapshot (NOT built, NOT served, NOT loaded at runtime)
```

### How the build works

`scripts/build.mjs` reads the seven `src/engine/*.js` modules in dependency order, appends `src/app.js`, and wraps everything in one strict IIFE written to `app.js`. It copies `src/styles.css` to `styles.css`. There is no transpiler, minifier, or package download.

The engine modules attach `CatPose`, `CatRig`, `CatClips`, and `CatController` to `globalThis`, and can also be imported individually in Node (the tests do this). To change behaviour, edit `src/` and run `npm run build`; do not hand-edit root `app.js` or `styles.css`.

### Embedded media

- **Audio:** `src/app.js` contains the original audio bank as base64 MP3 strings decoded into Web Audio buffers, plus rolling purr/sleep loops. Nothing is fetched at runtime, so `media-src 'none'` holds. Browsers only allow Web Audio to start after a user gesture, so sounds begin after the first click/keypress (the existing volume/sound HUD still works immediately).
- **Fonts:** Figtree 500 and 700, latin and latin-ext, are served from `assets/fonts/` with local `@font-face` rules. Figtree is licensed under the SIL Open Font License 1.1; see `assets/fonts/OFL.txt`.
- **Images:** the local logo mark, social card, and favicon live in `assets/img/`. The HTML uses an inline SVG logo for the header and a local favicon file.

## Verification

`npm test` runs 34 tests and currently passes all of them:

- **Engine (7 tests):** pose defaults/merge/angle interpolation; the exact 16 clip names and metadata; finite poses for every clip across all eight directions; default/locked coat registry; drawing every frame of every clip for black and orange cats (892 drawn frames) and a smoke draw of all 16 clips for every registered coat rig; controller API shape.
- **Overlay (3 tests):** desktop drag-grab/drop and click/swat gestures plus the plume tail flag; Lazy mode eases toward the cursor with a bounded speed and settles when caught up; Wonderer follows moving input directly, wanders smoothly within screen bounds after the idle delay, and resumes direct following on the next mouse move.
- **Static audit (9 tests):** built bundle contains current source modules; no `http(s)://`, protocol-relative URLs, upstream domains, or upstream identifiers in shipped files; no networking, remote-code-loading, cookie, service-worker, iframe, or permission APIs in `app.js`; local-only script/style/asset references; local `@font-face` rules exist; fonts/images are valid; full UI surface IDs present; no dependencies; no `.env`.
- **Server (15 tests):** loopback-only ephemeral bind; strict CSP and hardening headers; correct MIME types and cache headers; HEAD; blocks source, tests, scripts, references, dotfiles, config, and encoded/raw traversal paths; rejects non-GET/HEAD with `405`; meta CSP matches header CSP; unit checks for path resolution; exported server factory.

Manual browser verification on the local build (Chrome via preview, 1280×800) covered:

- fresh storage starts with **Black cat** selected and the loading demo playing; only local resources load (`index.html`, `styles.css`, `app.js`, Figtree WOFF2); zero console errors;
- pointer hover, left click, right click, and middle click move the cat and highlight the matching action chip; Load, Scroll, Drag yarn, Shake gently, Shake hard, and Rest demos animate and settle;
- coat picker switches to Orange striped cat, persists in `koa-cursor-coat`, shows the "coming soon" toast for locked animals, and clears back to black;
- sound button toggles and persists `off`/`on`; volume HUD opens with simulated volume keys and arrow keys update `koa-cursor-volume`;
- desktop `meow.txt`: right-click opens the macOS-style menu; **Open** shows the cat's text window;
- `#sheet`: all 16 clips listed, facing buttons, speed, **Show bones**, pause/next/scrub, and frame strips update;
- `#x-sheet` and `#x-mechanism`: capture overlay and tabs work, including the Mechanism layout with the shared player;
- server checks: `/src/app.js`, `/package.json`, `/reference/...`, `/assets/../index.html` return `404`.

## Security, privacy, and scope

- **CSP:** both the meta tag and the HTTP header use `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'none'; media-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'` (header also sets `frame-ancestors 'none'`). `'unsafe-inline'` for styles is required by the app's dynamic inline style positioning; scripts are never inline.
- **Server:** binds `127.0.0.1` only; GET/HEAD only; serves only `/`, `/index.html`, `/styles.css`, `/app.js`, and `/assets/*` (no dotfiles, no directory listing, no `..`, no backslashes or null bytes); sends `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`, and a restrictive `Permissions-Policy`; sends no CORS allow header.
- **No network code:** the bundle has no `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`, `eval`, `new Function`, dynamic `import`, `postMessage`, `window.open`, cookies, service worker, or media-device/geolocation calls.
- **No host access:** the desktop file manager is drawn inside the page; it never touches the real filesystem. The cat is a page companion, not a replacement for the operating-system cursor.

## Provenance and licensing

This is a local rehome built from the publicly served Koa cursor single-page client. The original minified bundle, pretty-printed reference, HTML, upstream font CSS, and downloaded images are kept under `reference/original/` for audit/provenance only; they are not included in the build and the server returns `404` for them.

The underlying character design, illustration, animation, audio, and Figtree typeface remain the work of their respective creators. The Figtree fonts are used under the SIL Open Font License 1.1 (`assets/fonts/OFL.txt`). If you plan to redistribute or publish this build, confirm that you have the rights to reuse the original artwork and audio; replacing `assets/img/` and the embedded audio in `src/app.js` is sufficient to swap those assets out.

See [docs/AUDIT.md](docs/AUDIT.md) for the original bundle audit and the localisation checklist.
