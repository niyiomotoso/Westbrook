// usage: node diff-gallery.mjs <chrome.exe> <port> <outDir>
// Opens /std/gallery and /legacy/gallery in the given Chrome at 1080x1920, clips every [data-gallery-screen]
// element from each, and compares them pixel by pixel (per-channel difference > 8 counts as different).
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const [exe, port, outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const dbg = 9700 + Math.floor(Math.random() * 200);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wbcmp-"));
const proc = spawn(exe, ["--headless", "--disable-gpu", `--remote-debugging-port=${dbg}`, `--user-data-dir=${dir}`, "--no-first-run",
  "--no-default-browser-check", "--disable-background-networking", "--disable-extensions", "--window-size=1080,1920",
  "--force-device-scale-factor=1", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let targets;
for (let i = 0; i < 60; i++) { try { targets = await (await fetch(`http://127.0.0.1:${dbg}/json`)).json(); if (targets.find((t) => t.type === "page")) break; } catch {} await sleep(500); }
const t = targets.find((x) => x.type === "page");
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1080, height: 1920, deviceScaleFactor: 1, mobile: false });

async function grab(label, url) {
  await send("Page.navigate", { url });
  await sleep(4000);
  await ev(`(function(){var s=document.createElement('style');s.textContent='*{animation:none!important;transition:none!important;caret-color:transparent!important}';document.head.appendChild(s);})()`);
  await sleep(500);
  const rects = JSON.parse(await ev(`JSON.stringify(Array.from(document.querySelectorAll('[data-gallery-screen]')).map(function(e){var r=e.getBoundingClientRect();return {label:e.getAttribute('data-gallery-screen'),x:r.left+scrollX,y:r.top+scrollY,w:r.width,h:r.height}}))`));
  const shots = {};
  for (const r of rects) {
    const shot = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { x: r.x, y: r.y, width: r.w, height: r.h, scale: 1 } });
    shots[r.label] = shot.result.data;
    fs.writeFileSync(path.join(outDir, `${label}-${r.label}.png`), Buffer.from(shot.result.data, "base64"));
  }
  return { rects, shots };
}
const std = await grab("std", `http://127.0.0.1:${port}/std/gallery`);
const leg = await grab("leg", `http://127.0.0.1:${port}/legacy/gallery`);

// Diff inside the page with canvas
await send("Page.navigate", { url: "about:blank" });
await sleep(300);
const labels = std.rects.map((r) => r.label);
const payload = JSON.stringify({ a: std.shots, b: leg.shots, labels });
const res = await ev(`(async function(){
  var d=${payload}, out=[];
  function load(b64){return new Promise(function(ok,no){var i=new Image();i.onload=function(){ok(i)};i.onerror=no;i.src='data:image/png;base64,'+b64;});}
  function px(img){var c=document.createElement('canvas');c.width=img.width;c.height=img.height;var x=c.getContext('2d');x.drawImage(img,0,0);return {w:img.width,h:img.height,d:x.getImageData(0,0,img.width,img.height).data};}
  for (var k=0;k<d.labels.length;k++){
    var l=d.labels[k]; if(!d.b[l]){out.push({label:l,missing:true});continue;}
    var A=px(await load(d.a[l])), B=px(await load(d.b[l]));
    if(A.w!==B.w||A.h!==B.h){out.push({label:l,size:[A.w,A.h,B.w,B.h]});continue;}
    var n=0,minx=1e9,miny=1e9,maxx=-1,maxy=-1, big=0;
    for(var y=0;y<A.h;y++)for(var x=0;x<A.w;x++){var i=(y*A.w+x)*4;var m=Math.max(Math.abs(A.d[i]-B.d[i]),Math.abs(A.d[i+1]-B.d[i+1]),Math.abs(A.d[i+2]-B.d[i+2]));
      if(m>8){n++;if(m>64)big++;if(x<minx)minx=x;if(x>maxx)maxx=x;if(y<miny)miny=y;if(y>maxy)maxy=y;}}
    out.push({label:l,diffPx:n,strongPx:big,total:A.w*A.h,bbox:n?[minx,miny,maxx,maxy]:null});
  }
  return JSON.stringify(out);
})()`);
const rows = JSON.parse(res);
const ua = await ev("navigator.userAgent");
console.log(ua.match(/Chrome\/[\d.]+/)[0], "screens compared:", rows.length);
let bad = 0;
for (const r of rows) { const flag = r.missing || r.size || r.diffPx > 0; if (flag) bad++; console.log((flag ? "DIFF " : "same ") + JSON.stringify(r)); }
console.log("screens with any difference:", bad, "of", rows.length);
try { ws.close(); } catch {}
proc.kill();
await sleep(500);
try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
process.exit(0);
