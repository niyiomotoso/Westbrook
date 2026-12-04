// Builds the legacy player (Chrome 63+) from the SAME source as the standard player.
//   npm run build:legacy      -> writes public/legacy/player.<hash>.js and src/legacy/generated.ts
// It is NOT part of `npm run build` and the Cloudflare build does not depend on it: the built
// bundle is committed. A test rebuilds it in memory and fails if the committed copy is stale.
//
// Build transforms (the standard player source is never edited):
//   CSS   `inset: 0`     -> top/right/bottom/left: 0   (inset needs Chrome 87)
//   CSS   flex `gap: N`  -> margin on `> * + *`        (flex gap needs Chrome 84)
//   TSX   `inset: 0,`    -> top/right/bottom/left: 0,
//   TSX   `100dvh`       -> `100%`                     (dvh needs Chrome 108)
//   `next/navigation`    -> src/legacy/next-navigation-stub.ts
//   `sw-registration`    -> src/legacy/sw-stub.ts      (no service worker)
//   process.env.BUILD_ID -> read at run time from window.__WB_BUILD_ID (the page is served fresh each load)
import { build } from "esbuild";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = (...p) => path.join(root, "src", ...p);

export const TARGET = "chrome63";

/** [gap parent, bare-class child with its own margin-top] pairs that need gap + margin added together. */
const GAP_CHILD_PAIRS = [
  [".brandpg", ".bline"],
  [".info2", ".iq"],
];

const stripComments =(s) => s.replace(/\/\*[\s\S]*?\*\//g, "");

/** Rewrites `gap` inside flex rules to margins. Throws if a gap rule's direction cannot be decided. */
export function gapToMargin(css) {
  css = stripComments(css); // comments would end up inside selectors
  const ruleRe = /([^{}@]+)\{([^{}]*)\}/g;
  const rules = [];
  let m;
  while ((m = ruleRe.exec(css))) rules.push({ sel: m[1].trim(), body: m[2], start: m.index, end: ruleRe.lastIndex });
  const lastCompound = (s) => s.split(",")[0].trim().split(/[\s>+~]+/).pop();
  const dirOf = (body) => {
    const d = /flex-direction:\s*(column|row)/.exec(body);
    return d ? d[1] : null;
  };
  const dirByCompound = {};
  // Direction can come from a base class in another file (`.brandpg` in reference.css, `.brandpg.msgpg` in message.css).
  const all = [...rules];
  for (const f of fs.readdirSync(src("styles"))) {
    if (!/^(reference|message)\.css$/.test(f)) continue;
    const t = stripComments(fs.readFileSync(src("styles", f), "utf8").replace(/\r\n/g, "\n"));
    let mm;
    const re = /([^{}@]+)\{([^{}]*)\}/g;
    while ((mm = re.exec(t))) all.push({ sel: mm[1].trim(), body: mm[2] });
  }
  for (const r of all) {
    const d = dirOf(r.body);
    if (d) for (const s of r.sel.split(",")) dirByCompound[lastCompound(s)] = d;
  }
  let out = "";
  let pos = 0;
  let fixups = "";
  // A child rule that sets its own margin-top ("`.revpg p{margin:0}`", "`.x .y{margin-top:3px}`") beats the plain
  // `parent>*+*` margin, but with a real gap the two ADD. For `<gapParent> <child>` rules, re-state the sum at the end.
  const ownTop = (body) => {
    const t = /(?:^|;)\s*margin-top:\s*(-?[\d.]+)(?:px)?\s*(?=;|$)/.exec(body);
    if (t) return Number(t[1]);
    const s = /(?:^|;)\s*margin:\s*(-?[\d.]+)(?:px)?(?:\s|;|$)/.exec(body);
    return s ? Number(s[1]) : null;
  };
  for (const r of rules) {
    const g =/(^|;)\s*gap:\s*(\d+(?:\.\d+)?)(?:px)?\s*(?=;|$)/.exec(r.body);
    if (!g) continue;
    let dir = dirOf(r.body);
    if (!dir) {
      // Direction comes from the base class (e.g. `.fcard.big` -> `.fcard`, `.sarea .rev` -> `.rev`).
      const parts = lastCompound(r.sel).split(".").filter(Boolean);
      for (const p of parts) if (dirByCompound["." + p]) dir = dirByCompound["." + p];
      if (!dir && /display:\s*flex/.test(r.body)) dir = "row";
    }
    if (!dir) throw new Error("legacy build: cannot tell the flex direction for gap rule: " + r.sel);
    const n = g[2];
    const prop = dir === "column" ? "margin-top" : "margin-left";
    const extra = r.sel.split(",").map((s) => `${s.trim()}>*+*{${prop}:${n}px}`).join(",");
    // The gap declaration itself is dropped: a modern engine would otherwise apply gap AND the margin.
    const body = r.body.replace(/(^|;)\s*gap:\s*[^;]*/, "$1").replace(/;;+/g, ";").replace(/^;/, "");
    const bodyStart = css.indexOf("{", r.start) + 1;
    out += css.slice(pos, bodyStart) + body + "}" + extra;
    pos = r.end;
    if (dir === "column" && Number(n) > 0) {
      for (const parent of r.sel.split(",").map((s) => s.trim())) {
        for (const x of rules) {
          if (x.sel.includes(",") || !x.sel.startsWith(parent + " ")) continue;
          const child = x.sel.slice(parent.length + 1);
          if (/[\s>+~]/.test(child)) continue;
          const top = ownTop(x.body);
          if (top === null) continue;
          fixups += `${parent}>*+${child}{margin-top:${Number(n) + top}px}`;
        }
      }
    }
  }
  // Bare-class children (`.bline{margin:14px 0}`, `.iq{margin-top:4px}`) do not say which parent they sit in, so the
  // pairs are listed here. Found with scripts/legacy-compare (every slide variant, legacy vs normal, in current Chrome).
  // Sum = parent's gap + child's own margin-top. A later, same-strength rule (e.g. `.msgpg .bline` in message.css) still wins.
  for (const [parent, child] of GAP_CHILD_PAIRS) {
    const p = rules.find((x) => x.sel === parent);
    const c = rules.find((x) => x.sel === child);
    const gp = p && /(?:^|;)\s*gap:\s*(\d+(?:\.\d+)?)/.exec(p.body);
    const top = c ? ownTop(c.body) : null;
    if (gp && top !== null) fixups += `${parent}>*+${child}{margin-top:${Number(gp[1]) + top}px}`;
  }
  return out + css.slice(pos) + fixups;
}

export function transformSource(file, raw) {
  const text = raw.replace(/\r\n/g, "\n"); // same bytes whatever the checkout line endings are (this repo has mixed CRLF/LF)
  if (file.endsWith(".css")) {
    return gapToMargin(text.replace(/\binset:\s*0\s*(?=;|\})/g, "top:0;right:0;bottom:0;left:0"));
  }
  return text.replace(/100dvh/g, "100%").replace(/\binset: 0,/g, "top: 0, right: 0, bottom: 0, left: 0,");
}

const plugin = {
  name: "legacy",
  setup(b) {
    b.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: src("legacy", "next-navigation-stub.ts") }));
    b.onResolve({ filter: /sw-registration$/ }, (a) =>
      a.resolveDir.startsWith(src("player")) ? { path: src("legacy", "sw-stub.ts") } : undefined,
    );
    b.onLoad({ filter: /\.(css|tsx?)$/ }, (a) => {
      if (a.path.includes("node_modules")) return undefined;
      const text = fs.readFileSync(a.path, "utf8");
      const loader = a.path.endsWith(".css") ? "css" : a.path.endsWith(".tsx") ? "tsx" : "ts";
      return { contents: transformSource(a.path, text), loader, resolveDir: path.dirname(a.path) };
    });
  },
};

/** Builds in memory. Deterministic: same source, same bytes. `entry` lets the comparison harness build the gallery. */
export async function buildLegacy(entry = src("legacy", "entry.tsx")) {
  const r = await build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    outdir: "out",
    format: "iife",
    target: TARGET,
    minify: true,
    legalComments: "none",
    charset: "ascii",
    jsx: "automatic",
    tsconfig: path.join(root, "tsconfig.json"),
    absWorkingDir: root,
    plugins: [plugin],
    define: {
      "process.env.NODE_ENV": '"production"',
      "process.env.BUILD_ID": "window.__WB_BUILD_ID",
    },
    logLevel: "error",
  });
  const js = r.outputFiles.find((f) => f.path.endsWith(".js")).text;
  const cssFile = r.outputFiles.find((f) => f.path.endsWith(".css"));
  const css = cssFile ? cssFile.text : "";
  const hash = createHash("sha256").update(js).digest("hex").slice(0, 12);
  return { js, css, hash, jsName: `player.${hash}.js` };
}

export function generatedModule({ css, jsName }) {
  return (
    "// GENERATED by scripts/build-legacy.mjs (npm run build:legacy). Do not edit by hand.\n" +
    `export const LEGACY_JS_URL = ${JSON.stringify("/legacy/" + jsName)};\n` +
    `export const LEGACY_CSS = ${JSON.stringify(css)};\n`
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = await buildLegacy();
  const dir = path.join(root, "public", "legacy");
  fs.mkdirSync(dir, { recursive: true });
  for (const f of fs.readdirSync(dir)) if (/^player\.[0-9a-f]{12}\.js$/.test(f)) fs.rmSync(path.join(dir, f));
  fs.writeFileSync(path.join(dir, out.jsName), out.js);
  fs.writeFileSync(src("legacy", "generated.ts"), generatedModule(out));
  console.log(`legacy player: ${out.jsName} (${(out.js.length / 1024).toFixed(0)} KB js, ${(out.css.length / 1024).toFixed(1)} KB css, target ${TARGET})`);
}
