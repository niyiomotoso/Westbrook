// Serves the legacy pages on this computer, with made-up content, so they can be opened in a browser.
//   node scripts/legacy-preview.mjs [port] [--bare | --missing-photos]
// Needs only Node 22.6+ (it reads the TypeScript files directly). No install, no internet, no Cloudflare.
// Stop it with Ctrl+C in the window where it runs.
//   http://127.0.0.1:8920/legacy/player?p=0   (also p=1, p=2)
//   http://127.0.0.1:8920/legacy/check
// --bare            no logo, no photos, no reviews: the player must still show something
// --missing-photos  every photo address answers 404: the player must still show something
// Nothing here talks to the real site. /api/content is the fixture hotel from src/player/fixtures/sample-content.ts.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "..");
const args = process.argv.slice(2);
const port = Number(args.find((a) => /^\d+$/.test(a)) || 8920);
const bare = args.includes("--bare");
const missing = args.includes("--missing-photos");

const { legacyPlayerHtml, legacyCheckHtml } = await import(pathToFileURL(path.join(repo, "src/legacy/html.ts")).href);
const { LEGACY_JS_URL, LEGACY_CSS } = await import(pathToFileURL(path.join(repo, "src/legacy/generated.ts")).href);
const { sampleSnapshot } = await import(pathToFileURL(path.join(repo, "src/player/fixtures/sample-content.ts")).href);

function snapshot() {
  const s = JSON.parse(JSON.stringify(sampleSnapshot));
  s.buildId = "preview";
  s.activateAt = 0;
  s.loopEpoch = 0;
  if (bare) {
    for (const r of s.rooms) r.photoUrls = [];
    for (const p of s.places) p.photoUrls = [];
    s.reviews = [];
    s.settings.logoUrl = null;
  } else if (missing) {
    for (const r of s.rooms) r.photoUrls = r.photoUrls.map((_, i) => `/media/missing${i}.jpg`);
    for (const p of s.places) p.photoUrls = p.photoUrls.map((_, i) => `/media/missing${i}.jpg`);
    s.settings.logoUrl = "/media/missing-logo.png";
  }
  return s;
}

const types = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png" };
function file(res, p) {
  if (!p.startsWith(path.join(repo, "public")) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) {
    res.writeHead(404);
    return res.end("not found");
  }
  res.writeHead(200, { "Content-Type": types[path.extname(p)] || "application/octet-stream", "Cache-Control": "no-store" });
  fs.createReadStream(p).pipe(res);
}

http
  .createServer((rq, res) => {
    const p = new URL(rq.url, "http://x").pathname;
    const send = (code, body, type, extra = {}) => {
      res.writeHead(code, { "Content-Type": type, "Cache-Control": "no-store", ...extra });
      res.end(body);
    };
    if (p === "/legacy/player") {
      return send(200, legacyPlayerHtml({ buildId: "preview", jsUrl: LEGACY_JS_URL, css: LEGACY_CSS }), "text/html; charset=utf-8");
    }
    if (p === "/legacy/check") return send(200, legacyCheckHtml(), "text/html; charset=utf-8");
    if (p === "/legacy/broken") {
      // test page: a script this engine cannot parse, to see what the boot script shows
      return send(200, legacyPlayerHtml({ buildId: "preview", jsUrl: "/broken.js", css: LEGACY_CSS }), "text/html; charset=utf-8");
    }
    if (p === "/broken.js") return send(200, "var a = {}; a?.b ??= 1; class X { y = 1 ) }", "text/javascript");
    if (p.startsWith("/legacy/") || p.startsWith("/fonts/") || p.startsWith("/fixtures/")) {
      return file(res, path.join(repo, "public", p));
    }
    if (p === "/api/time") return send(200, JSON.stringify({ now: Date.now() }), "application/json");
    if (p === "/api/content") {
      const body = JSON.stringify(snapshot());
      const etag = '"' + crypto.createHash("sha1").update(body).digest("hex").slice(0, 16) + '"';
      if (rq.headers["if-none-match"] === etag) return send(304, "", "application/json", { ETag: etag });
      return send(200, body, "application/json", { ETag: etag });
    }
    if (p === "/api/heartbeat") return send(200, "{}", "application/json");
    if (p.startsWith("/media/")) return send(404, "no such photo", "text/plain");
    send(404, "not found", "text/plain");
  })
  .listen(port, "127.0.0.1", () => {
    console.log(`WestBrook legacy preview on http://127.0.0.1:${port}/legacy/player?p=0   (Ctrl+C to stop)`);
    if (bare) console.log("mode: --bare (no logo, photos or reviews)");
    if (missing) console.log("mode: --missing-photos (every photo is a 404)");
  });
