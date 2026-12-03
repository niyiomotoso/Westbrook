// E2E for job 2 (message layout + two types, templates, Screens page).
//   BASE_URL=http://localhost:8787 ADMIN_PW=<test password> node e2e/job2-flow.mjs
// Ghost screens are seeded straight into the LOCAL test database with
//   GHOST_SQL_CMD (a shell command containing {FILE}, run with the SQL file), if set.
import { chromium } from "playwright";
import { execSync } from "node:child_process";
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

// ---------- gallery geometry: every message variant ----------
{
  const c = await browser.newContext({ viewport: { width: 1700, height: 1000 } });
  const g = await c.newPage();
  await g.goto(`${BASE}/player/gallery`, { waitUntil: "networkidle" });
  await g.waitForTimeout(2500);
  const rows = await g.evaluate(() => {
    const out = {};
    for (const s of document.querySelectorAll("[data-gallery-screen]")) {
      const label = s.getAttribute("data-gallery-screen");
      if (!/^(msg-|pic-|welcome)/.test(label)) continue;
      const sr = s.getBoundingClientRect();
      const q = (sel) => {
        const el = s.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return {
          top: ((r.top - sr.top) / sr.height) * 100,
          bottom: ((r.bottom - sr.top) / sr.height) * 100,
          mid: (((r.top + r.bottom) / 2 - sr.top) / sr.height) * 100,
          left: r.left - sr.left,
          right: sr.right - r.right,
          clipped: el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2,
          text: el.textContent,
        };
      };
      out[label] = {
        logo: q(".bmono"),
        title: q(".mtitle"),
        name: q(".mname"),
        line: q(".bline"),
        body: q(".mbody"),
        ptitle: q(".ptitle"),
        pline: q(".pline"),
        pcap: !!s.querySelector(".pcap"),
        photoH: (() => {
          const p = s.querySelector(".pphoto");
          return p ? (p.getBoundingClientRect().height / sr.height) * 100 : null;
        })(),
        welcomeLogoTop: q(".bmono")?.top ?? null,
        ovtBottom: (() => {
          const o = s.querySelector(".ovt");
          return o ? ((o.getBoundingClientRect().bottom - sr.top) / sr.height) * 100 : null;
        })(),
      };
    }
    return out;
  });
  const near = (v, target, tol) => v !== null && Math.abs(v - target) <= tol;
  for (const [label, r] of Object.entries(rows)) {
    if (label.startsWith("msg-")) {
      if (!near(r.logo.mid, 25, 1.5)) fail(`${label}: logo centre ${r.logo.mid?.toFixed(1)}% (want ~25)`);
      if (r.body && (r.body.bottom > 85 || r.body.clipped)) fail(`${label}: message bottom ${r.body.bottom.toFixed(1)}% / clipped=${r.body.clipped}`);
      for (const k of ["title", "name", "body"]) if (r[k] && (r[k].left < 6 || r[k].right < 6)) fail(`${label}: ${k} too close to the edge`);
    }
  }
  const R = rows;
  if (!near(R["msg-short-title"].title.mid, 36, 3)) fail(`short title centre ${R["msg-short-title"].title.mid}`);
  if (R["msg-two-line-title"].title.bottom > 43) fail(`two-line title reaches ${R["msg-two-line-title"].title.bottom}%`);
  if (!near(R["msg-short-title"].name.mid, 47, 3)) fail(`name centre ${R["msg-short-title"].name.mid}`);
  if (!near(R["msg-short-title"].line.mid, 52, 3)) fail(`divider ${R["msg-short-title"].line.mid}`);
  if (!near(R["msg-short-title"].body.top, 57, 3)) fail(`message starts ${R["msg-short-title"].body.top}`);
  if (R["msg-no-name"].name) fail("no-name message still has a name line");
  else if (R["msg-no-name"].line.top - R["msg-no-name"].title.bottom > 3) fail("no-name message leaves a gap");
  else pass("no name: line left out, no gap");
  if (R["msg-no-title"].title) fail("no-title message has a title line");
  else if (R["msg-no-title"].name.top - R["msg-no-title"].logo.bottom > 3) fail("no-title leaves a gap");
  else pass("no title: no title line, no gap");
  if (R["msg-old-no-title"].title || R["msg-old-no-title"].name.top - R["msg-old-no-title"].logo.bottom > 3) fail("old message with no title shows wrongly");
  else pass("old message with no title shows correctly");
  if (R["msg-140-chars"].body.bottom <= 85 && !R["msg-140-chars"].body.clipped) pass(`140-char message fits (ends ${R["msg-140-chars"].body.bottom.toFixed(1)}%)`);
  if (R["msg-300-chars"].body.bottom <= 85 && !R["msg-300-chars"].body.clipped) pass(`300-char message fits (ends ${R["msg-300-chars"].body.bottom.toFixed(1)}%)`);
  if (R["msg-long-name-30"].name.bottom < 62 && !R["msg-long-name-30"].body.clipped) pass(`30-char name fits (ends ${R["msg-long-name-30"].name.bottom.toFixed(1)}%)`);
  else fail("30-char name too tall");
  if (/Guest/i.test(await g.evaluate(() => [...document.querySelectorAll(".msgpg")].map((e) => e.textContent).join(" ")))) fail("a Guest label is still there");
  else pass("no Guest label");
  for (const l of ["pic-title-and-line", "pic-title-only", "pic-long-title-and-60-line"]) {
    const r = R[l];
    if (!r.pcap || !near(r.photoH, 72, 0.5)) fail(`${l}: photo height ${r.photoH}`);
  }
  if (!near(R["pic-title-and-line"].ptitle.mid, 82, 2)) fail(`picture title centre ${R["pic-title-and-line"].ptitle.mid}`);
  if (!near(R["pic-title-and-line"].pline.mid, 91, 2)) fail(`picture line centre ${R["pic-title-and-line"].pline.mid}`);
  if (R["pic-title-only"].pline) fail("title-only shows a line");
  if (R["pic-line-only"].ptitle || !near(R["pic-line-only"].pline.mid, 91, 2)) fail("line-only wrong");
  if (R["pic-neither"].pcap || !near(R["pic-neither"].photoH, 100, 0.5)) fail("picture with neither should fill the whole screen with no caption");
  else pass("picture message: neither = photo fills the whole screen");
  for (const l of Object.keys(R).filter((x) => x.startsWith("pic-"))) {
    const r = R[l];
    for (const k of ["ptitle", "pline"]) if (r[k] && (r[k].bottom > 98 || r[k].left < 8 || r[k].right < 8)) fail(`${l}: ${k} clipped or too near the edge`);
  }
  pass("picture message caption positions checked (photo 72%, title ~82%, line ~91%)");
  // Welcome: logo ~25%, and clear of the right-screen time card
  const w = R["welcome"].logo;
  if (!near(w.mid, 25, 1.5)) fail(`Welcome logo centre ${w.mid}`); else pass(`Welcome logo centre ${w.mid.toFixed(1)}%`);
  const wr = R["welcome-right-screen"];
  if (wr.logo.top < wr.ovtBottom) fail(`Welcome logo (${wr.logo.top.toFixed(1)}%) collides with the time card (ends ${wr.ovtBottom.toFixed(1)}%)`);
  else pass("Welcome clears the right-screen time card");
  await g.screenshot({ path: "test-results/shots/gallery-job2.png", fullPage: true });
  await c.close();
}

// ---------- the demo links ----------
{
  const c = await browser.newContext({ viewport: { width: 405, height: 720 } });
  const p = await c.newPage();
  await p.goto(`${BASE}/player?p=1&msg=plain`, { waitUntil: "networkidle" });
  await p.waitForSelector(".msgpg", { timeout: 30000 });
  const t = await p.evaluate(() => document.querySelector(".msgpg").innerText);
  if (!/Welcome Back/i.test(t) || !/Mrs Bello/.test(t) || /Guest/i.test(t)) fail("?msg=plain wrong: " + t); else pass("?msg=plain works");
  await p.screenshot({ path: "test-results/shots/msg-plain.png" });
  await p.goto(`${BASE}/player?p=1&msg=pic`, { waitUntil: "networkidle" });
  await p.waitForSelector(".picmsg", { timeout: 30000 });
  const hasCap = await p.evaluate(() => !!document.querySelector(".picmsg .ptitle") && !!document.querySelector(".picmsg .pline"));
  if (!hasCap) fail("?msg=pic caption missing"); else pass("?msg=pic works");
  await p.screenshot({ path: "test-results/shots/msg-pic.png" });
  await c.close();
}

// ---------- reception ----------
const admin = await browser.newContext({ viewport: { width: 390, height: 844 } });
const ap = await admin.newPage();
await ap.goto(`${BASE}/backoffice/messages`);
await ap.fill("#password", PW);
await ap.click("button.ad-btn");
await ap.waitForURL(/backoffice\/photos/);
await ap.goto(`${BASE}/backoffice/messages`);
await ap.waitForSelector("#msg-kicker");

// type toggle and fields
if ((await ap.locator("#msg-name").count()) !== 1) fail("Message type should have a Name box");
if (await ap.getAttribute("#msg-kicker", "maxlength") !== "24") fail("title maxlength not 24");
await ap.click("text=Picture message");
if ((await ap.locator("#msg-name").count()) !== 0) fail("Picture message must not have a Name box"); else pass("Picture message has no Name box");
if ((await ap.locator("#msg-image").count()) !== 1) fail("Picture message needs a picture input");
if (await ap.getAttribute("#msg-body", "maxlength") !== "60") fail("picture line maxlength not 60"); else pass("picture line limited to 60");
const disabledNoPic = await ap.locator("button:has-text('Post to all screens')").isDisabled();
if (!disabledNoPic) fail("picture message can be posted without a picture"); else pass("picture message needs a picture");
await ap.click("role=radio[name='Message']");

// Post a message with a title and no name (UI, scheduled far ahead)
await ap.fill("#msg-kicker", "Good Morning");
await ap.fill("#msg-body", "Breakfast is now being served.");
await ap.fill("#msg-when", "2099-03-03T09:00");
await ap.click("text=Schedule");
await ap.waitForSelector("text=Scheduled for");
pass("a message with a title and no name can be scheduled");
// API rules
const api = await ap.evaluate(async () => {
  const post = async (b) => {
    const r = await fetch("/api/admin/messages", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ startLocal: "2099-04-04T09:00", durationS: 120, ...b }) });
    return { status: r.status, text: r.status === 201 ? "" : await r.text() };
  };
  const out = {};
  out.nameOnly = await post({ type: "message", name: "Mr Okafor" });
  out.empty = await post({ type: "message" });
  out.picNoImage = await post({ type: "picture", title: "Hi" });
  out.titleOnly = await post({ type: "message", title: "Welcome", startLocal: "2099-05-05T09:00" });
  const c = document.createElement("canvas"); c.width = 540; c.height = 960;
  c.getContext("2d").fillRect(0, 0, 540, 960);
  const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.8));
  const b64 = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(",")[1]); fr.readAsDataURL(blob); });
  out.picNeither = await post({ type: "picture", imageBase64: b64, startLocal: "2099-06-06T09:00" });
  const list = (await (await fetch("/api/admin/messages")).json()).messages;
  const t = list.find((m) => m.kicker === "Welcome" && m.startAt > Date.now());
  out.titleOnlyStored = t ? { name: t.name, body: t.body } : null;
  for (const m of list) if (m.startAt > Date.now() + 60000 && !m.canceled) await fetch(`/api/admin/messages?id=${m.id}`, { method: "DELETE" });
  return out;
});
if (api.nameOnly.status !== 400) fail("a name alone should be rejected: " + JSON.stringify(api.nameOnly)); else pass("a name alone is rejected (needs a title or message)");
if (api.empty.status !== 400) fail("empty message accepted"); else pass("empty message rejected");
if (api.picNoImage.status !== 400) fail("picture message without a picture accepted"); else pass("picture message without a picture rejected");
if (api.titleOnly.status !== 201) fail("title-only message rejected: " + JSON.stringify(api.titleOnly)); else pass("title-only message accepted");
if (api.picNeither.status !== 201) fail("picture with no title and no line rejected: " + JSON.stringify(api.picNeither)); else pass("picture message with no title and no line accepted");

// Templates: load standard, twice
await ap.goto(`${BASE}/backoffice/messages`);
await ap.waitForSelector("[data-testid^=template-]");
const t0 = await ap.locator("[data-testid^=template-]").count();
await ap.click("text=Load standard templates");
await ap.waitForSelector("text=/Added|already here/");
await ap.waitForTimeout(1500); // the list reloads right after the message appears
const t1 = await ap.locator("[data-testid^=template-]").count();
const firstMsg = await ap.locator(".ad-badge.ok").first().innerText();
const present = await ap.evaluate(() => ["Welcome","Welcome Back","Happy Birthday","Happy Anniversary","Congratulations","Event Welcome","Warm Welcome","Good Morning","Checkout Reminder","Thank You","Merry Christmas","Happy New Year","Independence Day","Happy Easter","Eid Mubarak","Valentine's Day"].filter((t) => [...document.querySelectorAll("[data-testid^=template-] b")].some((b) => b.textContent === t)).length);
if (present !== 16) fail(`only ${present} of 16 standard titles are listed`);
else if (/Added/.test(firstMsg) && t1 - t0 !== 16) fail(`loading added ${t1 - t0}, expected 16`);
else pass(`Load standard templates: all 16 standard titles listed (${t0} -> ${t1}; "${firstMsg}")`);
await ap.click("text=Load standard templates");
await ap.waitForSelector("text=already here");
await ap.waitForTimeout(500);
const t2 = await ap.locator("[data-testid^=template-]").count();
if (t2 !== t1) fail("loading twice changed the count"); else pass("loading twice adds nothing");
const rowText = await ap.locator("[data-testid^=template-]").filter({ hasText: "Event Welcome" }).innerText();
if (!/Please see reception for your event details/.test(rowText)) fail("list preview missing: " + rowText); else pass("list shows the title plus a preview of the message");
await ap.locator("[data-testid^=template-]").filter({ hasText: "Event Welcome" }).locator("button.grow").click();
if ((await ap.inputValue("#msg-kicker")) !== "Event Welcome" || !/event details/.test(await ap.inputValue("#msg-body"))) fail("picking a template did not fill title and message");
else pass("picking a template fills Title and Message (Name stays empty)");
await ap.screenshot({ path: "test-results/shots/reception-job2.png", fullPage: true });

// ---------- Screens page ----------
const beat = (key, position) =>
  ap.evaluate(async ([key, position]) => (await fetch("/api/heartbeat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key, position, buildId: "t" }) })).status, [key, position]);
await beat("live-middle-aaaa", 1);
await beat("live-middle-bbbb", 1);
await beat("live-right-cccc", 2);
if (process.env.GHOST_SQL_CMD) {
  const now = Date.now();
  const sql = `INSERT OR REPLACE INTO screens (key, position, last_seen, build_id) VALUES ('ghost-old-30h-zzz', 1, ${now - 30 * 3600e3}, 'x'), ('ghost-82min-yyyy', 1, ${now - 82 * 60e3}, 'x'), ('quiet-left-xxxx', 0, ${now - 82 * 60e3}, 'x');`;
  fs.writeFileSync("test-results/ghosts.sql", sql);
  execSync(process.env.GHOST_SQL_CMD.replace("{FILE}", "test-results/ghosts.sql"), { stdio: "ignore", shell: true });
}
await ap.goto(`${BASE}/backoffice/screens`);
await ap.waitForSelector("text=The wall");
const txt = await ap.evaluate(() => document.body.innerText);
if (/ghost-old-3/.test(txt)) fail("a screen silent for 30 hours is still listed"); else pass("screen silent for 30 hours is hidden");
if (/fix one in its setup screen/i.test(txt)) fail("old warning wording still shown");
if (!/screens are (both|all) set to Middle/.test(txt) || !/\?p=1/.test(txt)) fail("new same-position warning missing: " + txt.slice(0, 400)); else pass("same-position warning: names the position and says to correct the address");
if (process.env.GHOST_SQL_CMD) {
  if (!/ghost-82mi/.test(txt)) fail("a screen seen 82 minutes ago should still be listed");
  // (ghost-vs-live counting is covered by the unit tests; live browser contexts here also report)
  if (!/Left screen .*silent for 8\d min/.test(txt)) fail("silent warning for a recently seen screen missing"); else pass("silent warning shown for a screen seen within 24 hours");
}
// Remove with confirmation
const rowsBefore = await ap.locator("button:has-text('Remove')").count();
await ap.locator("button:has-text('Remove')").first().click();
await ap.waitForSelector("text=Remove this screen from the list?");
await ap.click("text=Keep");
if ((await ap.locator("button:has-text('Remove')").count()) !== rowsBefore) fail("Keep removed a screen");
await ap.locator("button:has-text('Remove')").first().click();
await ap.click("text=Yes, remove");
await ap.waitForTimeout(2000);
const rowsAfter = await ap.locator("button:has-text('Remove')").count();
if (rowsAfter !== rowsBefore - 1) fail(`Remove did not hide a screen (${rowsBefore} -> ${rowsAfter})`); else pass("Remove (with confirmation) hides a screen at once");
await ap.screenshot({ path: "test-results/shots/screens-job2.png", fullPage: true });

await browser.close();
console.log(failed ? "\nRESULT: FAILURES" : "\nRESULT: all job 2 browser checks passed");
process.exit(failed ? 1 : 0);
