// Local comparison server. usage: node server.mjs <repo> <port>
//   /std/gallery    the normal prerendered /player/gallery from the standard Next build
//   /legacy/gallery the same gallery through the legacy transforms (ES5-lowered bundle + transformed css)
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const repo = path.resolve(process.argv[2]);
const port = Number(process.argv[3] || 8911);
const types = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".html": "text/html; charset=utf-8" };
function file(res, p) {
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end("nf"); }
  res.writeHead(200, { "Content-Type": types[path.extname(p)] || "application/octet-stream", "Cache-Control": "no-store" });
  fs.createReadStream(p).pipe(res);
}
http.createServer((rq, res) => {
  const p = new URL(rq.url, "http://x").pathname;
  if (p === "/std/gallery") return file(res, path.join(repo, ".next/server/app/player/gallery.html"));
  if (p === "/legacy/gallery") {
    const css = fs.readFileSync(path.join(import.meta.dirname, "out", "gallery.css"), "utf8");
    const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><style>
@font-face{font-family:"Cormorant Garamond";font-weight:600;src:url("/fonts/cormorant-garamond-600.woff2") format("woff2")}
@font-face{font-family:"DM Sans";font-weight:400;src:url("/fonts/dm-sans-400.woff2") format("woff2")}
@font-face{font-family:"DM Sans";font-weight:500;src:url("/fonts/dm-sans-500.woff2") format("woff2")}
*{box-sizing:border-box}html,body{margin:0;padding:0;background:#121722;color:#f3ede2;font-family:"DM Sans",system-ui,sans-serif}
${css}</style></head><body><div id="root"></div><script src="/legacy-gallery.js"></script></body></html>`;
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    return res.end(html);
  }
  if (p === "/legacy-gallery.js") return file(res, path.join(import.meta.dirname, "out", "gallery.js"));
  if (p.startsWith("/_next/static/")) return file(res, path.join(repo, ".next/static", p.slice("/_next/static/".length)));
  if (p.startsWith("/fonts/") || p.startsWith("/fixtures/")) return file(res, path.join(repo, "public", p));
  res.writeHead(404); res.end("not found");
}).listen(port, "127.0.0.1", () => console.log("compare server on", port));
