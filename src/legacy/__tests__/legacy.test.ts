import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import * as acorn from "acorn";
import { buildLegacy, gapToMargin, generatedModule, TARGET, transformSource } from "../../../scripts/build-legacy.mjs";
import { LEGACY_CSS, LEGACY_JS_URL } from "../generated";
import { BOOT_SCRIPT, legacyCheckHtml, legacyPlayerHtml } from "../html";
import { GET as playerGet } from "../../../app/legacy/player/route";
import { GET as checkGet } from "../../../app/legacy/check/route";

const root = path.resolve(__dirname, "../../..");

describe("legacy build target", () => {
  it("targets Chrome 63", () => {
    expect(TARGET).toBe("chrome63");
  });

  it("build transforms: inset and dvh are rewritten, nothing else", () => {
    expect(transformSource("a.css", ".a{position:absolute;inset: 0;color:red}")).toBe(
      ".a{position:absolute;top:0;right:0;bottom:0;left:0;color:red}",
    );
    expect(transformSource("a.css", ".a{inset: 8px}")).toBe(".a{inset: 8px}");
    expect(transformSource("a.tsx", 'style={{height:"100dvh"}}')).toBe('style={{height:"100%"}}');
  });

  it("flex gap becomes margins on the following siblings (and the gap itself is dropped)", () => {
    expect(gapToMargin(".a{display:flex;flex-direction:column;gap:5px;color:red}")).toBe(
      ".a{display:flex;flex-direction:column;color:red}.a>*+*{margin-top:5px}",
    );
    expect(gapToMargin(".b{display:flex;align-items:center;gap:7px}")).toBe(
      ".b{display:flex;align-items:center;}.b>*+*{margin-left:7px}",
    );
    // direction inherited from the base class; gap:0 gives an explicit reset
    expect(gapToMargin(".c{display:flex;flex-direction:column;gap:6px}.c.d{gap:0}")).toContain(".c.d>*+*{margin-top:0px}");
    expect(() => gapToMargin(".e{gap:3px}")).toThrow(/direction/);
  });

  it("gap + a child's own margin-top are added (verified against the normal page with scripts/legacy-compare)", async () => {
    const out = await buildLegacy();
    expect(out.css).toContain(".brandpg>*+.bline{margin-top:20px}"); // gap 6 + margin 14
    expect(out.css).toContain(".info2>*+.iq{margin-top:18px}"); // gap 14 + margin 4
    expect(out.css).toContain(".revpg>*+p{margin-top:12px}"); // gap 12 beats `.revpg p{margin:0}`
  }, 60_000);

  it("inline styles: inset: 0, becomes four sides", () => {
    expect(transformSource("a.tsx", "style={{ position: \"absolute\", inset: 0, opacity }}")).toBe(
      "style={{ position: \"absolute\", top: 0, right: 0, bottom: 0, left: 0, opacity }}",
    );
  });

  it("the bundle is plain ES2018 (no optional chaining, no ??, no class fields) and the css has no inset/dvh", async () => {
    const out = await buildLegacy();
    expect(() => acorn.parse(out.js, { ecmaVersion: 2018 })).not.toThrow();
    expect(out.js).not.toMatch(/\bdvh\b|100dvh/);
    expect(out.css).not.toMatch(/\binset\s*:/);
    expect(out.css).not.toMatch(/dvh|backdrop-filter|filter\s*:|color-mix/);
    expect(out.css).toContain("top:0;right:0;bottom:0;left:0");
  }, 60_000);

  it("the bundle has no service worker and no Next router", async () => {
    const out = await buildLegacy();
    expect(out.js).not.toContain("serviceWorker.register");
    expect(out.js).not.toContain("/sw.js");
    expect(out.js).not.toMatch(/process\.env/);
  }, 60_000);

  it("the committed bundle is current (run `npm run build:legacy` after changing player source)", async () => {
    const out = await buildLegacy();
    expect(LEGACY_JS_URL).toBe("/legacy/" + out.jsName);
    expect(fs.readFileSync(path.join(root, "public", "legacy", out.jsName), "utf8")).toBe(out.js);
    expect(fs.readFileSync(path.join(root, "src", "legacy", "generated.ts"), "utf8")).toBe(generatedModule(out));
    expect(LEGACY_CSS).toBe(out.css);
    const stale = fs.readdirSync(path.join(root, "public", "legacy")).filter((f) => f !== out.jsName);
    expect(stale).toEqual([]);
  }, 60_000);
});

describe("legacy routes", () => {
  it("/legacy/player: fresh html, no cookie, no service worker, boot script first", async () => {
    const res = playerGet();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/text\/html/);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("set-cookie")).toBeNull();
    const html = await res.text();
    expect(html).toContain("WestBrook starting");
    expect(html).toContain("window.onerror");
    expect(html).toContain(LEGACY_JS_URL);
    expect(html).toContain('<div id="root">');
    expect(html).not.toMatch(/serviceWorker\.register|\/sw\.js|document\.cookie/);
    expect(html.indexOf("window.onerror")).toBeLessThan(html.indexOf(LEGACY_JS_URL));
  });

  it("the boot script and the check page script are plain ES5", () => {
    expect(() => acorn.parse(BOOT_SCRIPT, { ecmaVersion: 5 })).not.toThrow();
    const m = /<script>([\s\S]*?)<\/script>/.exec(legacyCheckHtml());
    expect(m).not.toBeNull();
    expect(() => acorn.parse(m![1], { ecmaVersion: 5 })).not.toThrow();
  });

  it("a missing photo or logo is not reported as a page error (only a script or stylesheet is)", () => {
    expect(BOOT_SCRIPT).toContain("t.tagName==='SCRIPT'||t.tagName==='LINK'");
    expect(BOOT_SCRIPT).not.toMatch(/IMG/);
  });

  it("the boot script removes any service worker left by the standard player", () => {
    expect(BOOT_SCRIPT).toContain("getRegistrations");
    expect(BOOT_SCRIPT).toContain("unregister");
  });

  it("the build id is escaped so it cannot break out of the script tag", () => {
    const html = legacyPlayerHtml({ buildId: "</script><b>", jsUrl: "/legacy/x.js", css: "" });
    expect(html).not.toContain("</script><b>");
    expect(html).toContain("\u003c/script>");
  });

  it("/legacy/check: fresh, dependency-free, shows what the brief asks for", async () => {
    const res = checkGet();
    expect(res.headers.get("cache-control")).toBe("no-store");
    const html = await res.text();
    expect(html).not.toMatch(/<script[^>]+src=/);
    for (const s of ["navigator.userAgent", "devicePixelRatio", "setInterval(paint,2000)", "JS running", "MISSING"]) {
      expect(html).toContain(s);
    }
  });
});
