#!/usr/bin/env node
/**
 * Zero-dependency local static server for the built app.
 *
 * Security posture:
 *   - binds to loopback only (127.0.0.1), never the LAN
 *   - serves an allowlist of built front-end files (no src/, reference/, tests/, dotfiles, etc.)
 *   - sends a strict Content-Security-Policy plus hardening headers
 *   - answers GET/HEAD only
 */
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

export const HOST = "127.0.0.1";
export const DEFAULT_PORT = 4173;
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'none'",
  "media-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join("; ");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

/**
 * Map a URL pathname to a file inside the allowlisted production surface:
 *   /, /index.html, /styles.css, /app.js, /assets/<file>
 *
 * Returns null for anything outside that surface. Callers must still ensure
 * the resolved target exists and is a regular file.
 */
export function resolvePublicPath(pathname, root = ROOT) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes("\0") || decoded.includes("\\") || decoded.includes("..")) {
    return null;
  }

  const relative = decoded === "/" ? "/index.html" : decoded;
  const isAllowlisted =
    relative === "/index.html" ||
    relative === "/styles.css" ||
    relative === "/app.js" ||
    relative.startsWith("/assets/");
  if (!isAllowlisted) return null;

  const resolved = path.resolve(root, `.${relative}`);
  const assetsRoot = path.join(root, "assets") + path.sep;
  if (
    resolved !== path.join(root, "index.html") &&
    resolved !== path.join(root, "styles.css") &&
    resolved !== path.join(root, "app.js") &&
    !resolved.startsWith(assetsRoot)
  ) {
    return null;
  }
  return resolved;
}

function baseHeaders(filePath, root = ROOT) {
  return {
    "Content-Security-Policy": CONTENT_SECURITY_POLICY,
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Permissions-Policy":
      "accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Cache-Control":
      filePath && filePath.startsWith(path.join(root, "assets"))
        ? "public, max-age=3600"
        : "no-cache",
  };
}

/** Create the static file server without starting it. */
export function createStaticServer({ root = ROOT } = {}) {
  return createServer(async (req, res) => {
    const method = req.method || "GET";
    if (method !== "GET" && method !== "HEAD") {
      res.writeHead(405, { Allow: "GET, HEAD", ...baseHeaders(null, root) });
      res.end("Method Not Allowed");
      return;
    }

    // Work from the raw origin-form path so `..` segments are rejected before
    // any URL parser can normalize them onto an allowlisted file.
    const rawPath = (req.url || "/").split(/[?#]/, 1)[0];
    if (!rawPath.startsWith("/")) {
      res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8", ...baseHeaders(null, root) });
      res.end("Bad Request");
      return;
    }

    const filePath = resolvePublicPath(rawPath, root);
    if (!filePath) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8", ...baseHeaders(null, root) });
      res.end("Not Found");
      return;
    }

    try {
      const info = await stat(filePath);
      if (!info.isFile()) throw new Error("not a file");
      const ext = path.extname(filePath).toLowerCase();
      const body = method === "HEAD" ? null : await readFile(filePath);
      res.writeHead(200, {
        "Content-Type": MIME[ext] || "application/octet-stream",
        "Content-Length": info.size,
        ...baseHeaders(filePath, root),
      });
      res.end(body);
    } catch {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8", ...baseHeaders(null, root) });
      res.end("Not Found");
    }
  });
}

/** Start the server on loopback and resolve with the actual bound port. */
export function startStaticServer({ port = DEFAULT_PORT, root = ROOT } = {}) {
  return new Promise((resolve, reject) => {
    const server = createStaticServer({ root });
    server.once("error", reject);
    server.listen(port, HOST, () => {
      server.off("error", reject);
      resolve({ server, port: server.address().port, url: `http://${HOST}:${server.address().port}` });
    });
  });
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  const port = process.env.PORT === undefined ? DEFAULT_PORT : Number(process.env.PORT);
  startStaticServer({ port })
    .then(({ server, port: bound }) => {
      console.log(`\n  Koa cursor is running at http://${HOST}:${bound}\n  Local only. Press Ctrl+C to stop.\n`);
      for (const signal of ["SIGINT", "SIGTERM"]) {
        process.on(signal, () => server.close(() => process.exit(0)));
      }
    })
    .catch((error) => {
      if (error.code === "EADDRINUSE") {
        console.error(`Port ${port} is already in use. Try: PORT=${port + 1} npm start`);
      } else {
        console.error(error.message);
      }
      process.exitCode = 1;
    });
}
