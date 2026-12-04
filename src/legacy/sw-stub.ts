/**
 * Legacy build: no service worker, ever. Same exports as src/player/sw-registration.ts
 * so the player code is unchanged. A new deploy is picked up by a plain reload at the
 * next slide boundary; the legacy page is served `no-store`, so the reload gets the new bundle.
 */
import { boundaryAtOrAfter } from "@/lib/loop-math";
import { safeReload } from "../player/reload";

export function requestPersistentStorage() {}
export function registerPlayerSw() {}

let scheduled = false;
export function scheduleUpdateReload(now: () => number, epoch: number): void {
  if (scheduled) return;
  scheduled = true;
  setTimeout(() => { scheduled = false; }, 120_000); // a failed reload must never strand the screen
  const t = now();
  const boundary = boundaryAtOrAfter(t + 500, epoch);
  setTimeout(() => void safeReload(), Math.max(0, boundary - t));
}
