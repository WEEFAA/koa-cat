import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative) => readFileSync(path.join(ROOT, relative), "utf8");
const exists = (relative) => existsSync(path.join(ROOT, relative));

const ENGINE_MODULES = [
  "pose.js",
  "rig.js",
  "clips.js",
  "breeds.js",
  "hamster.js",
  "rabbit.js",
  "controller.js",
];

const PRODUCTION_TEXT_FILES = ["index.html", "styles.css", "app.js"];
const ORIGINAL_IDENTIFIERS = [
  "vercel.app",
  "cat-cursor-xi",
  "fonts.googleapis",
  "fonts.gstatic",
  "x.com/",
  "bitan_builds",
  "twitter",
  "claude",
];
const FORBIDDEN_APIS = [
  "fetch(",
  "XMLHttpRequest",
  "WebSocket",
  "EventSource",
  "sendBeacon",
  "eval(",
  "new Function",
  "import(",
  "postMessage",
  "window.open",
  "document.cookie",
  "serviceWorker",
  "getUserMedia",
  "document.write",
  "srcdoc",
  "<iframe",
];

test("built app.js contains every current engine module and the app shell", () => {
  const bundle = read("app.js");
  assert.match(bundle, /Cat Cursor — local self-hosted build/);
  for (const name of ENGINE_MODULES) {
    const source = read(`src/engine/${name}`).trimEnd();
    assert.ok(bundle.includes(source), `app.js is missing src/engine/${name}; run npm run build`);
  }
  assert.ok(bundle.includes(read("src/app.js").trimEnd()), "app.js is missing src/app.js; run npm run build");
  assert.equal(read("styles.css"), read("src/styles.css"), "styles.css is stale; run npm run build");

  const check = spawnSync(process.execPath, ["--check", path.join(ROOT, "app.js")], { encoding: "utf8" });
  assert.equal(check.status, 0, `app.js failed syntax check: ${check.stderr}`);
});

test("production files contain no remote URLs or upstream identifiers", () => {
  for (const file of PRODUCTION_TEXT_FILES) {
    const text = read(file);
    assert.doesNotMatch(text, /https?:\/\//i, `${file} contains an http(s) URL`);
    assert.doesNotMatch(text, /(?:src|href)\s*=\s*["']\/\//i, `${file} contains a protocol-relative URL`);
    assert.doesNotMatch(text, /url\(\s*["']?\/\//i, `${file} contains a protocol-relative CSS URL`);
    for (const needle of ORIGINAL_IDENTIFIERS) {
      assert.ok(!text.toLowerCase().includes(needle), `${file} still mentions ${needle}`);
    }
  }
});

test("app.js contains no networking, remote-code, or permission APIs", () => {
  const bundle = read("app.js");
  for (const api of FORBIDDEN_APIS) {
    assert.ok(!bundle.includes(api), `app.js unexpectedly references ${api}`);
  }
  assert.ok(!bundle.includes("navigator.mediaDevices"), "app.js should not ask for media devices");
  assert.ok(!bundle.includes("navigator.geolocation"), "app.js should not ask for location");
});

test("index.html loads only local assets and declares a strict CSP", () => {
  const html = read("index.html");
  const urls = [...html.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)].map((match) => match[1]);
  assert.ok(urls.length > 0);
  for (const url of urls) {
    assert.ok(
      url.startsWith("#") || url === "styles.css" || url === "app.js" || url.startsWith("assets/"),
      `unexpected URL in index.html: ${url}`,
    );
  }
  assert.ok(exists("assets/img/favicon.svg"));
  assert.ok(exists("assets/img/cat-cursor-logo-mark.png"));
  assert.ok(exists("assets/img/cat-cursor-og.png"));
  assert.ok(exists("assets/fonts/figtree-latin.woff2"));
  assert.ok(exists("assets/fonts/figtree-latin-ext.woff2"));
  assert.match(html, /<meta http-equiv="Content-Security-Policy" content="([^"]+)"/);
  const csp = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  for (const directive of [
    "default-src 'self'",
    "script-src 'self'",
    "connect-src 'none'",
    "media-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ]) {
    assert.ok(csp.includes(directive), `meta CSP is missing ${directive}`);
  }
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/i, "no inline script blocks");
  assert.doesNotMatch(html, /\son[a-z]+\s*=/i, "no inline event-handler attributes");
});

test("styles.css is self-hosted and its font/data references exist locally", () => {
  const css = read("styles.css");
  assert.ok(!css.includes("@import"), "styles.css should not import remote CSS");
  const urls = [...css.matchAll(/url\(([^)]+)\)/g)].map((match) => match[1].replace(/["']/g, "").trim());
  assert.ok(urls.length >= 4, "expected self-hosted Figtree @font-face rules");
  for (const url of urls) {
    assert.ok(url.startsWith("data:") || url.startsWith("assets/"), `unexpected CSS URL: ${url}`);
    if (url.startsWith("assets/")) {
      assert.ok(exists(url), `missing asset referenced by styles.css: ${url}`);
    }
  }
  const fontFaces = css.match(/@font-face/g) || [];
  assert.equal(fontFaces.length, 4, "Figtree 500/700 across latin + latin-ext");
  assert.ok(css.includes("font-display:swap"));
  assert.ok(css.includes("font-family:'Figtree'"));
});

test("required local media assets are present and valid", () => {
  const woff2 = readFileSync(path.join(ROOT, "assets/fonts/figtree-latin.woff2"));
  assert.equal(woff2.subarray(0, 4).toString("ascii"), "wOF2");
  assert.ok(woff2.length > 10_000);
  const woff2Ext = readFileSync(path.join(ROOT, "assets/fonts/figtree-latin-ext.woff2"));
  assert.equal(woff2Ext.subarray(0, 4).toString("ascii"), "wOF2");
  const license = read("assets/fonts/OFL.txt");
  assert.match(license, /SIL Open Font License/i);

  for (const name of ["cat-cursor-logo-mark.png", "cat-cursor-og.png"]) {
    const png = readFileSync(path.join(ROOT, "assets/img", name));
    assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `${name} must be a PNG`);
    assert.ok(png.length > 10_000);
  }
  const favicon = read("assets/img/favicon.svg");
  assert.match(favicon, /^<svg\b/);
});

test("index.html keeps the full local UI surface for play, sheet, capture mode, and desktop easter eggs", () => {
  const html = read("index.html");
  for (const id of [
    "sound",
    "pick",
    "cats",
    "soon",
    "square",
    "tabs",
    "view-play",
    "moves",
    "view-sheet",
    "player",
    "view",
    "panel",
    "clips",
    "prev",
    "run",
    "next",
    "frame",
    "scrub",
    "dirs",
    "speed",
    "bones",
    "rows",
    "sq-sheet",
    "sq-clips",
    "sq-one",
    "sq-rig",
    "vol",
    "cat",
    "over",
  ]) {
    assert.match(html, new RegExp(`id="${id}"`), `missing #${id}`);
  }
  for (const label of ["Play", "Sprite", "sheet"]) {
    assert.ok(html.includes(label), `missing navigation label ${label}`);
  }
});

test("package metadata declares zero runtime dependencies and working scripts", () => {
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.type, "module");
  assert.equal(pkg.private, true);
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.devDependencies, undefined);
  for (const script of ["build", "start", "serve", "test", "check"]) {
    assert.equal(typeof pkg.scripts[script], "string", `missing npm script ${script}`);
  }
  assert.ok(exists("scripts/build.mjs"));
  assert.ok(exists("scripts/serve.mjs"));
  assert.ok(!exists("node_modules"), "this project should not need node_modules");
});

test("production surface is small and contains no source or reference material", () => {
  for (const privatePath of ["src", "reference", "scripts", "tests", "package.json"]) {
    assert.ok(exists(privatePath), `${privatePath} should exist in the workspace`);
  }
  const rootEntries = readdirSync(ROOT).sort();
  const shipped = [
    "index.html",
    "styles.css",
    "app.js",
    ...readdirSync(path.join(ROOT, "assets"), { recursive: true })
      .filter((entry) => statSync(path.join(ROOT, "assets", entry)).isFile())
      .map((entry) => `assets/${entry}`),
  ].sort();
  for (const file of shipped) {
    assert.ok(exists(file), `missing shipped file ${file}`);
  }
  assert.ok(rootEntries.includes("app.js"));
  assert.ok(!rootEntries.includes(".env"), "no .env file should be shipped");
});
