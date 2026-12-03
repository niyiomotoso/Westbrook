"use client";

/**
 * Photo cache clean-up (fix 7). The "wall-media" cache used to keep every
 * photo forever. Now a photo is dropped only when ALL of these hold:
 *  - it is not used by the current content, the staged (pending) content,
 *    the last content version, or the live/scheduled message, and
 *  - it has been unneeded for at least PRUNE_GRACE_MS (24 hours).
 * With an empty keep set (nothing loaded yet) nothing is ever dropped.
 */

import { snapshotImageUrls } from "@/lib/active-slides";
import type { Snapshot } from "@/lib/snapshot-types";

export const PRUNE_GRACE_MS = 24 * 60 * 60 * 1000;
export const PRUNE_EVERY_MS = 60 * 60 * 1000;
const STATE_KEY = "westbrook.mediaUnneeded.v1";
const PREV_KEY = "westbrook.prevVersionUrls.v1";
const MEDIA_CACHE = "wall-media";

export type UnneededMap = Record<string, number>;

/** Everything that must stay: current, pending, previous version, message. */
export function buildKeepSet(
  current: Snapshot | null,
  pending: Snapshot | null,
  previousVersionUrls: string[],
): Set<string> {
  const keep = new Set<string>(previousVersionUrls);
  for (const s of [current, pending]) {
    if (s) for (const u of snapshotImageUrls(s)) keep.add(u);
  }
  return keep;
}

/** Pure planner: which cached photos to drop now, and the updated bookkeeping. */
export function planPrune(args: {
  cached: string[];
  keep: Set<string>;
  unneededSince: UnneededMap;
  now: number;
  graceMs?: number;
}): { drop: string[]; unneededSince: UnneededMap } {
  const { cached, keep, unneededSince, now } = args;
  const graceMs = args.graceMs ?? PRUNE_GRACE_MS;
  // Safety: no idea what is needed → touch nothing.
  if (keep.size === 0) return { drop: [], unneededSince };
  const next: UnneededMap = {};
  const drop: string[] = [];
  for (const url of cached) {
    if (keep.has(url)) continue; // needed: clock resets
    const since = unneededSince[url] ?? now;
    if (now - since >= graceMs) drop.push(url);
    else next[url] = since;
  }
  return { drop, unneededSince: next };
}

export function loadPreviousVersionUrls(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(PREV_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((u) => typeof u === "string") : [];
  } catch {
    return [];
  }
}

/** Remember the version being replaced so its photos stay as "the last version". */
export function rememberPreviousVersion(old: Snapshot) {
  try {
    localStorage.setItem(PREV_KEY, JSON.stringify(snapshotImageUrls(old)));
  } catch {
    // best-effort
  }
}

function pathOf(u: string): string {
  try {
    return new URL(u, "http://x").pathname;
  } catch {
    return u;
  }
}

/** Run one clean-up pass over the real cache. Never throws. */
export async function pruneMediaCache(
  current: Snapshot | null,
  pending: Snapshot | null,
  now = Date.now(),
): Promise<string[]> {
  try {
    if (typeof caches === "undefined" || !current) return [];
    const cache = await caches.open(MEDIA_CACHE);
    const requests = await cache.keys();
    const byPath = new Map(requests.map((r) => [pathOf(r.url), r]));
    let state: UnneededMap = {};
    try {
      state = JSON.parse(localStorage.getItem(STATE_KEY) ?? "{}");
    } catch {
      state = {};
    }
    const keep = new Set(
      [...buildKeepSet(current, pending, loadPreviousVersionUrls())].map(pathOf),
    );
    const plan = planPrune({
      cached: [...byPath.keys()],
      keep,
      unneededSince: state,
      now,
    });
    for (const p of plan.drop) {
      const req = byPath.get(p);
      if (req) await cache.delete(req);
    }
    localStorage.setItem(STATE_KEY, JSON.stringify(plan.unneededSince));
    return plan.drop;
  } catch {
    return [];
  }
}
