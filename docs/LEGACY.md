# Legacy player (old web engines)

For hotel TVs whose built-in web engine is too old for the standard player. **The standard player is untouched.** The legacy
player is the same player code (`src/player`, `src/lib`, `app/player/page.tsx`), built a second time for Chrome 63 and newer.

| | Address | What it is |
|---|---|---|
| Legacy player | `/legacy/player?p=0` (also `1`, `2`) | The same loop, overlays, messages and screen positions as `/player?p=N` |
| Screen check | `/legacy/check` | Plain ES5 page: engine version, screen size, a seconds counter, a colour that changes every 2 s, an ok/MISSING feature list |

`/legacy/player` needs `?p=0|1|2`, like the standard page does for a screen set up by address. Without it the standard
first-run setup screen (PIN, touch) appears, which is meant for touch screens; a TV should always use `?p=`.

## How it is built

`npm run build:legacy` runs `scripts/build-legacy.mjs` (esbuild, target `chrome63`). It bundles `src/legacy/entry.tsx`,
which mounts the standard `app/player/page.tsx`, and writes:

- `public/legacy/player.<hash>.js` (committed)
- `src/legacy/generated.ts` (committed): the bundle's address and its CSS, used by the route handler

**It is not part of `npm run build` and the Cloudflare build does not run it.** The built bundle is committed. A test
(`src/legacy/__tests__/legacy.test.ts`) rebuilds in memory and fails if the committed copy is stale, so after any change to
player source or player CSS run `npm run build:legacy` and commit the result. (`.gitattributes` keeps the committed bundle
byte-exact on Windows checkouts.)

Build transforms (the standard player source is never edited):

| Standard source | Legacy build | Why |
|---|---|---|
| CSS `inset: 0` / TSX `inset: 0,` | `top/right/bottom/left: 0` | `inset` needs Chrome 87 |
| CSS flex `gap: N` | `margin-top` (column) or `margin-left` (row) on `> * + *`, the gap itself removed | flex `gap` needs Chrome 84 |
| `100dvh` | `100%` (html/body are 100% high in the legacy page) | `dvh` needs Chrome 108 |
| `next/navigation` | `src/legacy/next-navigation-stub.ts` (reads `location.search`) | no Next router in the legacy page |
| `src/player/sw-registration.ts` | `src/legacy/sw-stub.ts` | no service worker; a new deploy is picked up by a reload at the next slide boundary |
| `process.env.BUILD_ID` | `window.__WB_BUILD_ID`, written into the page by the route at each load | the page is `no-store` |

esbuild also lowers modern syntax (optional chaining, `??`, class fields, `inset`) to the Chrome 63 target.
`src/legacy/polyfills.ts` adds, only if missing: `globalThis`, `queueMicrotask`, `AbortController`, `Object.fromEntries`,
`Array.prototype.flat/flatMap/at/findLast/findLastIndex`, `String.prototype.replaceAll`, `Object.hasOwn`,
`Promise.allSettled`, `structuredClone`.

### The gap transform and its limits

A margin on `> * + *` equals a gap while every child takes part in the flex layout. Two cases do not follow from the rule
alone and are handled in `gapToMargin`:

- A child rule that sets its own margin-top (`.revpg p{margin:0}`, `.bline{margin:14px 0}`, `.iq{margin-top:4px}`) beats the plain
  margin, but with a real gap the two add. Rules written `<gap parent> <child>` are re-stated automatically with the sum;
  bare-class children are listed in `GAP_CHILD_PAIRS` in `scripts/build-legacy.mjs`.
- `margin-top:auto` children keep their auto margin (same as with a real gap: the free space still goes there).

**After changing player CSS or markup, run the comparison below.** It is the only check for these cases.

## Checking the legacy page against the normal page

```
npm run build                                  # makes .next (the normal pages)
node scripts/legacy-compare/build-gallery.mjs .   # the design gallery through the legacy transforms
node scripts/legacy-compare/server.mjs . 8911     # (leave running) then, in another window:
node scripts/legacy-compare/diff-gallery.mjs "C:/Program Files/Google/Chrome/Application/chrome.exe" 8911 compare-out
```

It clips all 33 gallery slides from `/player/gallery` and from the legacy build of the same page, in the given Chrome at
1080x1920, and counts different pixels. `compare-player.mjs` does the same for the real pages `/player?p=N` and
`/legacy/player?p=N` with the clock frozen at several points of the loop (needs `scripts/legacy-preview.mjs` running).
Both write their screenshots to the folder you give.

## What the page does differently

- **No service worker, no cookie.** The boot script unregisters any service worker left on the device by the standard player
  (it shares the origin), so an old worker cannot answer `/legacy/*` from its cache. The screen key stays in `localStorage`.
- **A small plain-ES5 boot script runs first.** It paints "WestBrook starting" at once and shows the last JavaScript error
  in a corner for the first 60 seconds, so even a bundle that fails to parse leaves a message on screen. The text goes away when
  the player has mounted.
- **Missing photos, logo or reviews never blank the page.** This is the standard player's own behaviour (text fallbacks);
  the legacy page adds nothing that depends on them.
- **Inside Screen Shell** the boot script and the check page call `window.__sspage.ready()` / `.error(text)` (the legacy Shell
  flavor provides it; elsewhere it is absent).
- **Photos come from the network.** The standard page caches `/media/*` in its service worker; the legacy page has none, so
  each photo is fetched from the site (immutable cache headers, so the browser keeps them). WestBrook legacy APKs are built with
  `MEDIA_BRIDGE=off` so Screen Shell does not answer `/media/...` from its own disk (which would be a 404 for WestBrook).

## Trying it on this computer

```
node --no-warnings scripts/legacy-preview.mjs 8920
```

Then open `http://127.0.0.1:8920/legacy/player?p=0` (or `1`, `2`) and `/legacy/check`. Stop with Ctrl+C. Options:
`--bare` (no logo, photos or reviews), `--missing-photos` (every photo is a 404). It uses made-up content and never talks to the
real site.
