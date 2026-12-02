// E2E for the screen-fixes job, against the production-style preview (real
// service worker; localhost counts as a secure context). Run:
//   BASE_URL=http://localhost:8787 ADMIN_PW=<test password> node e2e/fixes-flow.mjs
// Covers: ?p= protections, bad ?p=, offline cold start + reload + rejoin,
// message time (120s), template edit/delete, hotel-zone scheduling, greeting fit.
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE_URL ?? "http://localhost:8787";
const PW = process.env.ADMIN_PW ?? "dev-password";
fs.mkdirSync("test-results/shots", { recursive: true });
let failed = false;
const fail = (m) => {
  console.error("FAIL:", m);
  failed = true;
};
const pass = (m) => console.log("ok:", m);

const browser = await chromium.launch();

// ---------- admin: log in, add photos so the loop has content ----------
const admin = await browser.newContext({ viewport: { width: 390, height: 844 } });
const ap = await admin.newPage();
await ap.goto(`${BASE}/backoffice/messages`);
await ap.fill("#password", PW);
await ap.click("button.ad-btn");
await ap.waitForURL(/backoffice\/photos/);
const uploaded = await ap.evaluate(async () => {
  const out = [];
  for (const [tag, color] of [
    ["pool", "#2a7"],
    ["lobby", "#a72"],
    ["gym", "#27a"],
  ]) {
    const c = document.createElement("canvas");
    c.width = 540;
    c.height = 960;
    const g = c.getContext("2d");
    g.fillStyle = color;
    g.fillRect(0, 0, 540, 960);
    g.fillStyle = "#fff";
    g.font = "60px sans-serif";
    g.fillText(tag, 60, 480);
    const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.8));
    const res = await fetch(`/api/admin/photos?tag=${tag}`, { method: "POST", body: blob });
    out.push(res.status);
  }
  return out;
});
console.log("photo uploads:", uploaded.join(","));

// ---------- fix 2: bad position ----------
{
  const ctx = await browser.newContext({ viewport: { width: 405, height: 720 } });
  const p = await ctx.newPage();
  let navs = 0;
  p.on("framenavigated", (f) => {
    if (f === p.mainFrame()) navs++;
  });
  for (const bad of ["abc", "7", ""]) {
    navs = 0;
    await p.goto(`${BASE}/player?p=${bad}`, { waitUntil: "networkidle" });
    await p.evaluate(() => { window.__marker = 1; });
    await p.waitForTimeout(9000); // old behaviour reloaded every 4s
    const survived = await p.evaluate(() => window.__marker === 1);
    const text = await p.evaluate(() => document.body.innerText);
    if (!/missing or wrong/i.test(text) || !/\?p=0/.test(text) || !/\?p=2/.test(text))
      fail(`bad ?p=${bad}: message not shown (${text.slice(0, 80)})`);
    else if (!survived) fail(`bad ?p=${bad}: the page reloaded (reload loop)`);
    else pass(`?p=${JSON.stringify(bad)} shows the fix-the-address page, no reload`);
    if (bad === "abc") await p.screenshot({ path: "test-results/shots/bad-position.png" });
  }
  await ctx.close();
}

// ---------- fix 1: ?p=1 counts as configured ----------
const ctx = await browser.newContext({ viewport: { width: 405, height: 720 } });
const page = await ctx.newPage();
const beats = [];
page.on("request", (r) => {
  if (r.url().endsWith("/api/heartbeat") && r.method() === "POST")
    beats.push(JSON.parse(r.postData() ?? "{}"));
});
await page.goto(`${BASE}/player?p=1`, { waitUntil: "networkidle" });
await page.waitForSelector(".screen", { timeout: 30000 });
await page.waitForTimeout(3000);
if (!beats.length || beats[0].position !== 1 || !/^scr-/.test(beats[0].key ?? ""))
  fail(`heartbeat missing/wrong: ${JSON.stringify(beats)}`);
else pass(`heartbeat sent with position ${beats[0].position} and screen id ${beats[0].key}`);
const touchLocked = await page.evaluate(
  () => getComputedStyle(document.documentElement).touchAction === "none",
);
if (!touchLocked) fail("touch lock not on in ?p= mode");
else pass("touch lock on in ?p= mode");
// Hidden press: 6s in the top-left corner must not open the PIN gate or setup.
await page.mouse.move(20, 20);
await page.mouse.down();
await page.waitForTimeout(6500);
await page.mouse.up();
const gate = await page.evaluate(() => !!document.querySelector("input"));
if (gate) fail("hidden press opened setup/PIN in ?p= mode");
else pass("hidden press does nothing in ?p= mode");

// Without ?p= the setup screen still appears.
{
  const c2 = await browser.newContext({ viewport: { width: 405, height: 720 } });
  const p2 = await c2.newPage();
  await p2.goto(`${BASE}/player`, { waitUntil: "networkidle" });
  await p2.waitForTimeout(2000);
  const t = await p2.evaluate(() => document.body.innerText);
  if (!/Left/i.test(t) || !/Right/i.test(t)) fail("no-?p= setup screen missing");
  else pass("no ?p= still shows the setup screen");
  await c2.close();
}

// ---------- fix 3: offline ----------
const swReady = await page.evaluate(async () => {
  const reg = await navigator.serviceWorker.getRegistration();
  return { active: reg?.active?.state ?? "none", controlled: !!navigator.serviceWorker.controller };
});
console.log("sw:", JSON.stringify(swReady));
if (swReady.active !== "activated") fail("service worker not active");
await page.waitForTimeout(8000); // let the cache warm
const cached = await page.evaluate(async () => ({
  media: (await (await caches.open("wall-media")).keys()).length,
  caches: await caches.keys(),
  persisted: await navigator.storage?.persisted?.(),
}));
console.log("cache:", JSON.stringify(cached));

const sig = (pg = page) =>
  pg.evaluate(() => {
    const el = document.querySelector(".prog");
    if (!el) return "none";
    return [...el.children].findIndex((c) => c.className === "on") + "/" + el.children.length;
  });
async function advancing(label, secs = 22) {
  const seen = new Set();
  for (let i = 0; i < secs / 2; i++) {
    seen.add(await sig());
    await page.waitForTimeout(2000);
  }
  if (seen.has("none") || seen.size < 2) fail(`${label}: not advancing (${[...seen]})`);
  else pass(`${label}: advancing (${[...seen].join(" ")})`);
}

await ctx.setOffline(true);
await advancing("offline mid-playback");
await page.reload({ waitUntil: "domcontentloaded" }).catch(() => {});
await page.waitForTimeout(7000);
const boot = await page.evaluate(() => ({
  screen: !!document.querySelector(".screen"),
  content: !!document.querySelector(".prog"),
  images: [...document.images].filter((i) => i.complete && i.naturalWidth > 0).length,
  error: /no internet|ERR_/i.test(document.body.innerText),
}));
console.log("offline reload:", JSON.stringify(boot));
if (!boot.screen || !boot.content || boot.error) fail("offline reload did not boot the wall");
else pass("reload while offline boots from the saved copy");
await page.screenshot({ path: "test-results/shots/offline-reload.png" });
await advancing("after offline reload");

// A brand-new tab opened offline (cold start) on the same address.
const cold = await ctx.newPage();
await cold
  .goto(`${BASE}/player?p=1`, { waitUntil: "domcontentloaded" })
  .catch((e) => fail("cold start navigation failed: " + e.message));
await cold.waitForTimeout(7000);
const coldOk = await cold.evaluate(() => !!document.querySelector(".prog"));
const coldImgs = await cold.evaluate(
  () => [...document.images].filter((i) => i.complete && i.naturalWidth > 0).length,
);
if (!coldOk) fail("cold start offline: wall did not appear");
else pass(`cold start offline (new tab) shows the wall (${coldImgs} photos drawn)`);
// An address never visited before, offline: the precached shell must answer.
const other = await ctx.newPage();
await other.goto(`${BASE}/player?p=2`, { waitUntil: "domcontentloaded" }).catch(() => {});
await other.waitForTimeout(7000);
const otherOk = await other.evaluate(() => !!document.querySelector(".screen"));
if (!otherOk) fail("never-visited ?p=2 offline: no page");
else pass("never-visited ?p=2 offline served from the precached shell");
await other.close();
await cold.close();

// Rejoin: after reconnect the slide must equal what an online screen shows.
await ctx.setOffline(false);
await page.waitForTimeout(20000);
const refCtx = await browser.newContext({ viewport: { width: 405, height: 720 } });
const ref = await refCtx.newPage();
await ref.goto(`${BASE}/player?p=1`, { waitUntil: "networkidle" });
await ref.waitForSelector(".prog");
await ref.waitForTimeout(1500);
let match = false;
for (let i = 0; i < 8 && !match; i++) {
  match = (await sig()) === (await sig(ref));
  if (!match) await page.waitForTimeout(700);
}
if (!match) fail("after reconnect the screen is on a different slide from an online screen");
else pass("after reconnect the screen shows the same slide as an online screen");

// ---------- fix 4/5/6: reception page ----------
await ap.goto(`${BASE}/backoffice/messages`);
await ap.waitForSelector("#msg-kicker");
const max = await ap.getAttribute("#msg-duration", "max");
if (max !== "120") fail(`slider max ${max}`);
else pass("duration slider goes to 120");
const label = await ap.textContent("label[for=msg-when]");
if (!/Africa\/Lagos/.test(label ?? "")) fail("zone name not shown next to schedule time: " + label);
else pass("zone name shown next to the schedule time");
const r120 = await ap.evaluate(async () => {
  const a = await fetch("/api/admin/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      kicker: "T",
      name: "N",
      body: "long one",
      durationS: 120,
      startLocal: "2099-01-01T10:00",
    }),
  });
  const j = await a.json();
  return { status: a.status, durationMs: j.durationMs, startAt: j.startAt };
});
if (r120.durationMs !== 120000) fail("120s not accepted: " + JSON.stringify(r120));
else pass("a 120-second message is accepted");
// Hotel zone: 10:00 typed -> 09:00 UTC (Lagos is UTC+1), whatever zone the phone is in.
if (r120.startAt !== Date.UTC(2099, 0, 1, 9, 0))
  fail("scheduled instant wrong: " + new Date(r120.startAt).toISOString());
else pass("10:00 hotel time stored as 09:00 UTC");
{
  const ny = await browser.newContext({ timezoneId: "America/New_York", viewport: { width: 390, height: 844 } });
  const np = await ny.newPage();
  await np.goto(`${BASE}/backoffice/messages`);
  await np.fill("#password", PW);
  await np.click("button.ad-btn");
  await np.waitForURL(/backoffice\/photos/);
  await np.goto(`${BASE}/backoffice/messages`);
  await np.waitForSelector("text=Upcoming");
  await np.waitForTimeout(1500);
  const listText = await np.evaluate(() => document.body.innerText);
  if (!/10:00/.test(listText) || !/Africa\/Lagos/.test(listText))
    fail("New York phone does not see 10:00 hotel time: " + listText.slice(0, 300));
  else pass("a New York phone shows the message at 10:00 hotel time");
  await np.fill("#msg-kicker", "NY test");
  await np.fill("#msg-body", "from another zone");
  await np.fill("#msg-when", "2099-02-02T15:30");
  await np.click("text=Schedule");
  await np.waitForSelector("text=Scheduled for");
  const stored = await np.evaluate(
    async () =>
      (await (await fetch("/api/admin/messages")).json()).messages.find((m) => m.kicker === "NY test")?.startAt,
  );
  if (stored !== Date.UTC(2099, 1, 2, 14, 30))
    fail("NY phone scheduling stored " + new Date(stored).toISOString());
  else pass("scheduled from a New York phone: 15:30 hotel = 14:30 UTC");
  await ny.close();
}
// clean up the far-future test messages
await ap.evaluate(async () => {
  const d = await (await fetch("/api/admin/messages")).json();
  for (const m of d.messages)
    if (m.startAt > Date.now() + 60000 && !m.canceled)
      await fetch(`/api/admin/messages?id=${m.id}`, { method: "DELETE" });
});

// Templates: edit and delete (a starter template), with confirmation.
await ap.goto(`${BASE}/backoffice/messages`);
await ap.waitForSelector("[data-testid^=template-]");
const before = await ap.locator("[data-testid^=template-]").count();
const first = ap.locator("[data-testid^=template-]").first();
await first.getByText("Edit", { exact: true }).click();
await ap.fill("[aria-label='Template heading']", "Edited heading");
await ap.click("text=Save");
await ap.waitForSelector("text=Edited heading");
pass("starter template edited");
const row = ap.locator("[data-testid^=template-]").filter({ hasText: "Edited heading" });
await row.getByText("Delete", { exact: true }).click();
await ap.waitForSelector("text=Delete this template?");
await ap.click("text=Keep it");
if ((await ap.locator("[data-testid^=template-]").count()) !== before) fail("Keep it deleted something");
await row.getByText("Delete", { exact: true }).click();
await ap.click("text=Yes, delete");
await ap.waitForTimeout(1200);
if ((await ap.locator("[data-testid^=template-]").count()) !== before - 1) fail("template not deleted");
else pass("template deleted after confirmation (Keep it cancels)");
await ap.screenshot({ path: "test-results/shots/templates-phone.png", fullPage: true });

// ---------- fix 8: greetings ----------
{
  const c = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  const g = await c.newPage();
  await g.goto(`${BASE}/player/gallery`, { waitUntil: "networkidle" });
  await g.waitForTimeout(1500);
  const res = await g.evaluate(() =>
    [...document.querySelectorAll("[data-fit-greeting]")].map((el) => {
      const cs = getComputedStyle(el);
      const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.02;
      return {
        text: el.textContent,
        size: cs.fontSize,
        lines: Math.round(el.getBoundingClientRect().height / lh),
        clipped: el.scrollWidth > el.clientWidth + 0.5,
      };
    }),
  );
  console.log("greetings:", JSON.stringify(res));
  for (const r of res) if (r.lines !== 1 || r.clipped) fail(`greeting "${r.text}" wraps or clips`);
  if (res.length >= 5) pass("every greeting is one line, unclipped");
  else fail("gallery missing greeting boxes");
  await g.screenshot({ path: "test-results/shots/gallery.png", fullPage: true });
  await c.close();
}

await browser.close();
console.log(failed ? "\nRESULT: FAILURES" : "\nRESULT: all browser checks passed");
process.exit(failed ? 1 : 0);
