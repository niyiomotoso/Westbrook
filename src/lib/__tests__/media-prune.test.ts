import { describe, expect, it } from "vitest";
import { PRUNE_GRACE_MS, buildKeepSet, planPrune } from "@/player/media-prune";
import type { Snapshot } from "@/lib/snapshot-types";

const DAY = PRUNE_GRACE_MS;
function snap(room: string[], msg: string | null = null, logo: string | null = null): Snapshot {
  return {
    rooms: [{ id: "r", name: "r", priceNgn: 1, tagText: null, photoUrls: room }],
    places: [],
    settings: { logoUrl: logo },
    message: msg ? { imageUrl: msg } : null,
  } as unknown as Snapshot;
}

describe("buildKeepSet", () => {
  it("keeps current, pending, last version, message and logo photos", () => {
    const keep = buildKeepSet(snap(["/media/a"], "/media/m", "/media/logo"), snap(["/media/b"]), ["/media/old"]);
    expect([...keep].sort()).toEqual(["/media/a", "/media/b", "/media/logo", "/media/m", "/media/old"]);
  });
});

describe("planPrune: a needed photo is never removed", () => {
  const keep = new Set(["/media/a"]);
  it("never drops a kept photo, however old its record", () => {
    const r = planPrune({ cached: ["/media/a"], keep, unneededSince: { "/media/a": 0 }, now: 100 * DAY });
    expect(r.drop).toEqual([]);
    expect(r.unneededSince["/media/a"]).toBeUndefined(); // clock reset
  });
  it("does not drop an unneeded photo on first sight, only starts the clock", () => {
    const r = planPrune({ cached: ["/media/x"], keep, unneededSince: {}, now: 5 });
    expect(r.drop).toEqual([]);
    expect(r.unneededSince["/media/x"]).toBe(5);
  });
  it("does not drop before the grace period", () => {
    const r = planPrune({ cached: ["/media/x"], keep, unneededSince: { "/media/x": 0 }, now: DAY - 1 });
    expect(r.drop).toEqual([]);
  });
  it("drops after the grace period", () => {
    const r = planPrune({ cached: ["/media/x", "/media/a"], keep, unneededSince: { "/media/x": 0 }, now: DAY });
    expect(r.drop).toEqual(["/media/x"]);
  });
  it("a photo needed again before the grace ends starts over", () => {
    const first = planPrune({ cached: ["/media/x"], keep, unneededSince: { "/media/x": 0 }, now: DAY - 10 });
    const needed = planPrune({ cached: ["/media/x"], keep: new Set(["/media/a", "/media/x"]), unneededSince: first.unneededSince, now: DAY - 5 });
    const later = planPrune({ cached: ["/media/x"], keep, unneededSince: needed.unneededSince, now: DAY + 5 });
    expect(later.drop).toEqual([]);
  });
  it("drops nothing when the keep set is empty (nothing loaded yet)", () => {
    const r = planPrune({ cached: ["/media/x"], keep: new Set(), unneededSince: { "/media/x": 0 }, now: 99 * DAY });
    expect(r.drop).toEqual([]);
  });
});
