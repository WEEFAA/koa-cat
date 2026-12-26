import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  CONTENT_SECURITY_POLICY,
  HOST,
  createStaticServer,
  resolvePublicPath,
  startStaticServer,
} from "../scripts/serve.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let server;
let port;

before(async () => {
  const started = await startStaticServer({ port: 0 });
  server = started.server;
  port = started.port;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

function request(rawPath, { method = "GET" } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: HOST, port, path: rawPath, method, headers: { Host: `${HOST}:${port}` } },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) });
        });
      },
    );
    req.on("error", reject);
    req.end();
  });
}

test("server binds only to loopback on an ephemeral port when requested", () => {
  const address = server.address();
  assert.equal(address.address, HOST);
  assert.equal(address.address, "127.0.0.1");
  assert.ok(Number.isInteger(address.port) && address.port > 0);
  assert.notEqual(address.address, "0.0.0.0");
  assert.notEqual(address.address, "::");
});

test("GET / serves index.html with strict security headers", async () => {
  const response = await request("/");
  const expected = readFileSync(path.join(ROOT, "index.html"));
  assert.equal(response.status, 200);
  assert.equal(response.headers["content-type"], "text/html; charset=utf-8");
  assert.equal(response.headers["content-security-policy"], CONTENT_SECURITY_POLICY);
  assert.equal(response.headers["x-content-type-options"], "nosniff");
  assert.equal(response.headers["x-frame-options"], "DENY");
  assert.equal(response.headers["referrer-policy"], "no-referrer");
  assert.equal(response.headers["cross-origin-opener-policy"], "same-origin");
  assert.equal(response.headers["cross-origin-resource-policy"], "same-origin");
  assert.match(response.headers["permissions-policy"], /camera=\(\)/);
  assert.match(response.headers["permissions-policy"], /geolocation=\(\)/);
  assert.match(response.headers["permissions-policy"], /microphone=\(\)/);
  assert.equal(response.headers["access-control-allow-origin"], undefined);
  assert.equal(response.headers["cache-control"], "no-cache");
  assert.ok(response.body.equals(expected));
});

for (const [url, file, contentType, cache] of [
  ["/styles.css", "styles.css", "text/css; charset=utf-8", "no-cache"],
  ["/app.js", "app.js", "text/javascript; charset=utf-8", "no-cache"],
  ["/assets/fonts/figtree-latin.woff2", "assets/fonts/figtree-latin.woff2", "font/woff2", "public, max-age=3600"],
  ["/assets/fonts/figtree-latin-ext.woff2", "assets/fonts/figtree-latin-ext.woff2", "font/woff2", "public, max-age=3600"],
  ["/assets/img/koa-cursor-logo-mark.png", "assets/img/koa-cursor-logo-mark.png", "image/png", "public, max-age=3600"],
  ["/assets/img/koa-cursor-og.png", "assets/img/koa-cursor-og.png", "image/png", "public, max-age=3600"],
  ["/assets/img/favicon.svg", "assets/img/favicon.svg", "image/svg+xml", "public, max-age=3600"],
]) {
  test(`GET ${url} serves the local asset`, async () => {
    const response = await request(url);
    const expected = readFileSync(path.join(ROOT, file));
    assert.equal(response.status, 200);
    assert.equal(response.headers["content-type"], contentType);
    assert.equal(response.headers["cache-control"], cache);
    assert.equal(response.headers["content-length"], String(statSync(path.join(ROOT, file)).size));
    assert.equal(response.headers["content-security-policy"], CONTENT_SECURITY_POLICY);
    assert.ok(response.body.equals(expected));
  });
}

test("HEAD returns headers without a body", async () => {
  const expectedSize = statSync(path.join(ROOT, "app.js")).size;
  const response = await request("/app.js", { method: "HEAD" });
  assert.equal(response.status, 200);
  assert.equal(response.headers["content-type"], "text/javascript; charset=utf-8");
  assert.equal(response.headers["content-length"], String(expectedSize));
  assert.equal(response.body.length, 0);
});

test("the allowlist blocks source, tests, references, config, traversal, and dotfiles", async () => {
  const blocked = [
    "/src/app.js",
    "/src/engine/pose.js",
    "/scripts/serve.mjs",
    "/scripts/build.mjs",
    "/tests/static.test.mjs",
    "/reference/original/app.js",
    "/reference/original/index.html",
    "/package.json",
    "/package-lock.json",
    "/README.md",
    "/docs/README.md",
    "/.git/config",
    "/.gitignore",
    "/.env",
    "/assets/../package.json",
    "/assets/../index.html",
    "/assets/%2e%2e/package.json",
    "/assets/..%2fpackage.json",
    "/assets/%2e%2e%2fpackage.json",
    "/assets/..%5cpackage.json",
    "/assets/%00x",
    "/assets/fonts/../../app.js",
    "/assetsX/anything",
    "/assets",
    "/assets/",
    "/assets/missing.png",
    "//etc/passwd",
  ];
  for (const url of blocked) {
    const response = await request(url);
    assert.equal(response.status, 404, `${url} should not be served (got ${response.status})`);
    assert.equal(response.headers["x-content-type-options"], "nosniff");
    assert.equal(response.headers["content-security-policy"], CONTENT_SECURITY_POLICY);
  }
});

test("only GET and HEAD are allowed", async () => {
  for (const method of ["POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) {
    const response = await request("/", { method });
    assert.equal(response.status, 405, `${method} /`);
    assert.equal(response.headers.allow, "GET, HEAD");
    assert.equal(response.headers["content-security-policy"], CONTENT_SECURITY_POLICY);
  }
});

test("the HTML meta CSP matches the server CSP minus frame-ancestors", () => {
  const html = readFileSync(path.join(ROOT, "index.html"), "utf8");
  const meta = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/);
  assert.ok(meta, "index.html must carry a CSP meta tag");
  assert.equal(meta[1], CONTENT_SECURITY_POLICY.replace("; frame-ancestors 'none'", ""));
  assert.ok(CONTENT_SECURITY_POLICY.includes("frame-ancestors 'none'"));
  assert.ok(CONTENT_SECURITY_POLICY.includes("connect-src 'none'"));
  assert.ok(CONTENT_SECURITY_POLICY.includes("script-src 'self'"));
});

test("resolvePublicPath accepts only the built front-end surface", () => {
  assert.equal(resolvePublicPath("/"), path.join(ROOT, "index.html"));
  assert.equal(resolvePublicPath("/index.html"), path.join(ROOT, "index.html"));
  assert.equal(resolvePublicPath("/styles.css"), path.join(ROOT, "styles.css"));
  assert.equal(resolvePublicPath("/app.js"), path.join(ROOT, "app.js"));
  assert.equal(
    resolvePublicPath("/assets/fonts/figtree-latin.woff2"),
    path.join(ROOT, "assets/fonts/figtree-latin.woff2"),
  );

  for (const bad of [
    "/src/app.js",
    "/package.json",
    "/assets/../app.js",
    "/assets/%2e%2e/app.js",
    "/assets\\..\\app.js",
    "/assets/%00.png",
    "/assets/%E0%A4%A",
    "/assets/x.js%00.css",
    "/assetsX/app.js",
    "relative.css",
  ]) {
    assert.equal(resolvePublicPath(bad), null, `${bad} should be rejected`);
  }
});

test("createStaticServer is exported and can be closed immediately", async () => {
  const custom = createStaticServer();
  await new Promise((resolve) => custom.listen(0, HOST, resolve));
  const customPort = custom.address().port;
  const response = await new Promise((resolve, reject) => {
    http
      .get({ host: HOST, port: customPort, path: "/index.html" }, (res) => {
        res.resume();
        res.on("end", () => resolve(res));
      })
      .on("error", reject);
  });
  assert.equal(response.statusCode, 200);
  await new Promise((resolve) => custom.close(resolve));
});
