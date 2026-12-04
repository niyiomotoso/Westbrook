# Legacy player: merge and push plan (nothing here has been done)

Written for whoever pushes. **Pushing to `main` deploys the live WestBrook site** (Cloudflare, `.github/workflows/deploy.yml`:
`npm ci`, `npm test`, D1 migrations, `opennextjs-cloudflare build && deploy`). Nothing on branch `legacy-player` has been pushed.

## 1. What `legacy-player` is, and is not

- Branch `legacy-player`, cut from `main` at `512bbef` (the same commit as `origin/main` when it was made). It only **adds**
  files (`app/legacy/*`, `src/legacy/*`, `public/legacy/*`, `scripts/*`, `docs/LEGACY*.md`, `.gitattributes`) and changes two
  existing files: `package.json` (script `build:legacy`, devDependency `esbuild` 0.28.2, already in the lock as a dependency of
  drizzle-kit) and `package-lock.json` (one line). No standard player source, no deploy workflow, no migration, no config.
- It can be pushed alone. It does not need `legacy-webview`, and `legacy-webview` does not need it.

## 2. The unpushed `legacy-webview` work

`legacy-webview` is a different approach: it rewrites the *standard* build for Chrome 80 after the Cloudflare build
(`scripts/legacy-post.mjs`, a changed `deploy.yml`, edits to `app/layout.tsx`, `app/player/page.tsx`, `Screen.tsx`,
`SlideLayer.tsx`, `SeasonDecor.tsx`, `setup.tsx`, `package.json`, `package-lock.json`). Its three commits are:

| Commit | What | Fate suggested |
|---|---|---|
| `2e08e3c` feat(legacy): Chrome 80 WebViews | post-build rewrite of the standard player; changes `deploy.yml` | Not needed once `legacy-player` is live (floor Chrome 63, separate page). Park it; do not merge both. |
| `cdf2ec5` fix(player): square corners, no snowflakes on the live player | a visible change to the **standard** player | Decide separately. If wanted, cherry-pick it onto `main` as its own change, then run `npm run build:legacy` (the legacy bundle must follow the standard CSS). |
| `50c0b28` revert(styles): price in the font's own digits | a standard-player style change | Same as above. |

Both branches edit `package.json` / `package-lock.json`, so merging both would conflict there. They were left untouched.
The untracked report files in the original checkout (`*_REPORT.md`, `FIXES_*.md`) are not part of any branch.

## 3. Safest order

1. **Nothing is deployed by pushing a branch** (the workflow runs only for `main`). Push `legacy-player` as a branch and open a
   pull request, so the code can be read before it goes live. (This is the only push; it needs the owner's say-so.)
2. On a clean checkout of the branch run `npm ci && npm test && npm run build` (the same first steps CI runs). Expect all tests
   to pass. The "committed bundle is current" test rebuilds the bundle and compares bytes; it passes here on Windows and was
   not run on Linux, so a failure there means `npm run build:legacy` output differs by platform: run it on Linux and commit.
3. Optionally `npx opennextjs-cloudflare build` and `npx opennextjs-cloudflare preview` and open `/legacy/check` and
   `/legacy/player?p=0` on the local worker, before merging.
4. Merge into `main` (fast-forward is possible). The deploy takes a few minutes. There are no D1 migrations in this change.
5. Only after the live check below passes, install the legacy Screen Shell APKs on the TVs.

## 4. What to check on the live site afterwards

Replace `HOST` with the site address.

- `https://HOST/legacy/check` opens a page titled "WestBrook screen check" with a counter and a changing background.
- `https://HOST/legacy/player?p=0` shows "WestBrook starting" for a moment, then the loop. Try `p=1` and `p=2`.
- `https://HOST/legacy/player.<hash>.js` (the file name is in the page source) returns the script, status 200.
- The normal player is unchanged: `https://HOST/player?p=0` still plays, `/api/content` still answers 200 and 304 (with
  `If-None-Match`), the back office (`/backoffice`) still signs in, `/sw.js` still loads, a screen already running the old
  page keeps playing and reloads to the new build at its next slide boundary.
- Response headers: `/legacy/player` and `/legacy/check` carry `Cache-Control: no-store`.

## 5. Undoing it

Revert the merge commit on `main` and push. The `/legacy/*` addresses disappear; nothing else was changed, and there is no
data or migration to undo. Legacy Screen Shell APKs already installed would then show their "waiting for connection" page
until the pages return.
