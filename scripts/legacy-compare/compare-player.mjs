// Compares the REAL pages: normal /player?p=N (from the standard Next build) against /legacy/player?p=N, in the given Chrome,
// at 1080x1920, with the clock frozen at several points of the loop so both pages show the same slide.
//   node scripts/legacy-compare/compare-player.mjs <chrome.exe> <outDir> [stdPort] [legacyPort]
// Needs: `npm run build` done (for .next), and `node scripts/legacy-preview.mjs <legacyPort>` running.
// Starts its own small server for the normal page on <stdPort> (default 8912) and stops it at the end.
import { spawn } from "node:child_process";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";

const [exe, outDir, stdPortArg = "8912", legPortArg = "8920"] = process.argv.slice(2);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const stdPort = Number(stdPortArg);
const legPort = Number(legPortArg);
fs.mkdirSync(outDir, { recursive: true });

const { sampleSnapshot } = await import(pathToFileURL(path.join(repo, "src/player/fixtures/sample-content.ts")).href);
const types = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".html": "text/html; charset=utf-8" };
const file = (res, p) => {
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end("nf"); }
  res.writeHead(200, { "Content-Type": types[path.extname(p)] || "application/octet-stream", "Cache-Control": "no-store" });
  fs.createReadStream(p).pipe(res);
};
const stdServer = http.createServer((rq, res) => {
  const p = new URL(rq.url, "http://x").pathname;
  const json = (o) => { res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(o)); };
  if (p === "/player") return file(res, path.join(repo, ".next/server/app/player.html"));
  if (p.startsWith("/_next/static/")) return file(res, path.join(repo, ".next/static", p.slice("/_next/static/".length)));
  if (p.startsWith("/fonts/") || p.startsWith("/fixtures/")) return file(res, path.join(repo, "public", p));
  if (p === "/api/time") return json({ now: Date.now() });
  if (p === "/api/content") return json({ ...JSON.parse(JSON.stringify(sampleSnapshot)), buildId: "preview", activateAt: 0, loopEpoch: 0 });
  if (p === "/api/heartbeat") return json({});
  res.writeHead(404); res.end("nf"); // includes /sw.js: no service worker, so only the page itself is compared
}).listen(stdPort, "127.0.0.1");

const dbg = 9500 + Math.floor(Math.random() * 200);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wbpl-"));
const proc = spawn(exe, ["--headless", "--disable-gpu", `--remote-debugging-port=${dbg}`, `--user-data-dir=${dir}`, "--no-first-run",
  "--no-default-browser-check", "--disable-background-networking", "--disable-extensions", "--window-size=1080,1920", "--force-device-scale-factor=1", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let targets;
for (let i = 0; i < 60; i++) { try { targets = await (await fetch(`http://127.0.0.1:${dbg}/json`)).json(); if (targets.find((t) => t.type === "page")) break; } catch {} await sleep(500); }
const ws = new WebSocket(targets.find((x) => x.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1080, height: 1920, deviceScaleFactor: 1, mobile: false });

const BASE = Date.UTC(2026, 10, 17, 18, 50, 0); // the same evening the gallery uses (no Christmas/Independence decor)
let scriptId = null;
async function shot(url, label, t) {
  if (scriptId) await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: scriptId });
  // freeze both clocks so the loop position is exactly t on both pages
  const r = await send("Page.addScriptToEvaluateOnNewDocument", { source: `(function(){var T=${t};Date.now=function(){return T};performance.now=function(){return 5000};})();` });
  scriptId = r.result.identifier;
  await send("Page.navigate", { url });
  await sleep(5000);
  await ev(`(function(){var s=document.createElement('style');s.textContent='*{animation:none!important;transition:none!important}';document.head.appendChild(s);})()`);
  await sleep(600);
  const s = await send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(path.join(outDir, `${label}.png`), Buffer.from(s.result.data, "base64"));
  return s.result.data;
}

const results = [];
for (const p of [0, 1, 2]) {
  for (const k of [0, 2, 4, 6, 8, 10]) {
    const t = BASE + k * 8000 + 3000;
    const a = await shot(`http://127.0.0.1:${stdPort}/player?p=${p}`, `std-p${p}-k${k}`, t);
    const b = await shot(`http://127.0.0.1:${legPort}/legacy/player?p=${p}`, `leg-p${p}-k${k}`, t);
    await send("Page.navigate", { url: "about:blank" });
    await sleep(200);
    const d = JSON.parse(await ev(`(async function(){
      function load(b64){return new Promise(function(ok,no){var i=new Image();i.onload=function(){ok(i)};i.onerror=no;i.src='data:image/png;base64,'+b64;});}
      function px(img){var c=document.createElement('canvas');c.width=img.width;c.height=img.height;var x=c.getContext('2d');x.drawImage(img,0,0);return {w:img.width,h:img.height,d:x.getImageData(0,0,img.width,img.height).data};}
      var A=px(await load(${JSON.stringify(a)})),B=px(await load(${JSON.stringify(b)}));
      if(A.w!==B.w||A.h!==B.h)return JSON.stringify({size:[A.w,A.h,B.w,B.h]});
      var n=0,big=0,minx=1e9,miny=1e9,maxx=-1,maxy=-1;
      for(var y=0;y<A.h;y++)for(var x=0;x<A.w;x++){var i=(y*A.w+x)*4;var m=Math.max(Math.abs(A.d[i]-B.d[i]),Math.abs(A.d[i+1]-B.d[i+1]),Math.abs(A.d[i+2]-B.d[i+2]));
        if(m>8){n++;if(m>64)big++;if(x<minx)minx=x;if(x>maxx)maxx=x;if(y<miny)miny=y;if(y>maxy)maxy=y;}}
      return JSON.stringify({diffPx:n,strongPx:big,total:A.w*A.h,bbox:n?[minx,miny,maxx,maxy]:null});
    })()`));
    results.push({ p, k, ...d });
    console.log((d.diffPx === 0 ? "same " : "DIFF ") + JSON.stringify({ p, k, ...d }));
  }
}
const ua = (await ev("navigator.userAgent")).match(/Chrome\/[\d.]+/)[0];
console.log(ua, "pages compared:", results.length, "with any difference:", results.filter((r) => r.diffPx !== 0).length);
try { ws.close(); } catch {}
proc.kill();
stdServer.close();
await sleep(500);
try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
process.exit(0);
