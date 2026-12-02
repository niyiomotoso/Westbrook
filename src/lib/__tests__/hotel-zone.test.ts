import { describe, expect, it } from "vitest";
import {
  epochToZonedLocal,
  formatInZone,
  zonedLocalToEpoch,
  zoneLabel,
} from "../hotel-time";
import { parseTemplateInput } from "../template-logic";
import {
  MAX_DURATION_MS,
  MIN_DURATION_MS,
  WINDOW_GAP_MS,
  clampDurationMs,
  overlaps,
  paddedWindow,
} from "../message-logic";

describe("scheduled time uses the hotel zone, not the phone's", () => {
  it("Lagos (UTC+1, no DST): 14:30 hotel time is 13:30 UTC", () => {
    expect(zonedLocalToEpoch("2026-12-02T14:30", "Africa/Lagos")).toBe(Date.UTC(2026, 11, 2, 13, 30));
  });
  it("same typed time in another hotel zone gives a different instant (winter and summer)", () => {
    expect(zonedLocalToEpoch("2026-12-02T14:30", "America/New_York")).toBe(Date.UTC(2026, 11, 2, 19, 30));
    expect(zonedLocalToEpoch("2026-07-01T14:30", "America/New_York")).toBe(Date.UTC(2026, 6, 1, 18, 30));
  });
  it("does not depend on the machine's own zone", () => {
    const before = process.env.TZ;
    try {
      const results = ["UTC", "Asia/Tokyo", "America/Los_Angeles"].map((tz) => {
        process.env.TZ = tz;
        return zonedLocalToEpoch("2026-12-02T09:00", "Africa/Lagos");
      });
      expect(new Set(results).size).toBe(1);
      expect(results[0]).toBe(Date.UTC(2026, 11, 2, 8, 0));
    } finally {
      if (before === undefined) delete process.env.TZ;
      else process.env.TZ = before;
    }
  });
  it("round-trips through the datetime-local text", () => {
    const t = zonedLocalToEpoch("2026-03-29T01:15", "Africa/Lagos")!;
    expect(epochToZonedLocal(t, "Africa/Lagos")).toBe("2026-03-29T01:15");
  });
  it("rejects malformed text", () => {
    expect(zonedLocalToEpoch("tomorrow", "Africa/Lagos")).toBeNull();
    expect(zonedLocalToEpoch("2026-12-02 14:30", "Africa/Lagos")).toBeNull();
  });
  it("shows times and the zone name in the hotel zone", () => {
    const t = Date.UTC(2026, 11, 2, 13, 30);
    expect(formatInZone(t, "Africa/Lagos")).toContain("14:30");
    expect(zoneLabel("Africa/Lagos", t)).toContain("Africa/Lagos");
  });
});

describe("message length up to 120 seconds", () => {
  it("clamps to 8..120", () => {
    expect(clampDurationMs(120)).toBe(120_000);
    expect(clampDurationMs(121)).toBe(MAX_DURATION_MS);
    expect(clampDurationMs(500)).toBe(MAX_DURATION_MS);
    expect(clampDurationMs(45)).toBe(45_000);
    expect(clampDurationMs(3)).toBe(MIN_DURATION_MS);
    expect(MAX_DURATION_MS).toBe(120_000);
  });
  it("overlap and 45s gap rules still hold for a 120s message", () => {
    const long = { startAt: 1_000_000, durationMs: 120_000 };
    const end = long.startAt + long.durationMs;
    // 44s after the end: too close; 45s after: allowed.
    expect(overlaps(paddedWindow(end + WINDOW_GAP_MS - 1000, 12_000), long)).toBe(true);
    expect(overlaps(paddedWindow(end + WINDOW_GAP_MS, 12_000), long)).toBe(false);
    // A short message inside the long one's window is rejected.
    expect(overlaps(paddedWindow(long.startAt + 60_000, 8_000), long)).toBe(true);
    // A long candidate is also padded on both sides.
    expect(overlaps(paddedWindow(long.startAt - 120_000 - WINDOW_GAP_MS + 1000, 120_000), long)).toBe(true);
    expect(overlaps(paddedWindow(long.startAt - 120_000 - WINDOW_GAP_MS, 120_000), long)).toBe(false);
  });
});

describe("template input", () => {
  it("trims and caps", () => {
    expect(parseTemplateInput({ kicker: "  Hi  ", body: " there " })).toEqual({ kicker: "Hi", body: "there" });
    const r = parseTemplateInput({ kicker: "k".repeat(99), body: "b".repeat(999) });
    expect("error" in r).toBe(false);
    if (!("error" in r)) {
      expect(r.kicker.length).toBe(40);
      expect(r.body.length).toBe(300);
    }
  });
  it("rejects empty or non-text", () => {
    expect("error" in parseTemplateInput({ kicker: "", body: "x" })).toBe(true);
    expect("error" in parseTemplateInput({ kicker: "x", body: 5 })).toBe(true);
    expect("error" in parseTemplateInput({})).toBe(true);
  });
});
