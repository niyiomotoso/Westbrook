import { describe, expect, it } from "vitest";
import { canReload, safeReload } from "@/player/reload";
import { CorrectedClock, MAX_CONSECUTIVE_FAILURES, collectSamples } from "@/lib/clock-sync";

describe("reload only if the page can come back", () => {
  it("reloads when the server answers", async () => {
    expect(await canReload({ serverReachable: async () => true, savedCopyAvailable: async () => false })).toBe(true);
  });
  it("reloads offline when the saved copy can serve the page", async () => {
    expect(await canReload({ serverReachable: async () => { throw new Error("offline"); }, savedCopyAvailable: async () => true })).toBe(true);
  });
  it("does NOT reload offline with no saved copy", async () => {
    expect(await canReload({ serverReachable: async () => false, savedCopyAvailable: async () => false })).toBe(false);
  });
  it("does NOT reload if both probes throw", async () => {
    const boom = async () => { throw new Error("x"); };
    expect(await canReload({ serverReachable: boom, savedCopyAvailable: boom })).toBe(false);
  });
  it("safeReload calls reload only when allowed", async () => {
    let n = 0;
    expect(await safeReload({ serverReachable: async () => false, savedCopyAvailable: async () => false }, () => { n++; })).toBe(false);
    expect(n).toBe(0);
    expect(await safeReload({ serverReachable: async () => true, savedCopyAvailable: async () => false }, () => { n++; })).toBe(true);
    expect(n).toBe(1);
  });
});

describe("failed time calls", () => {
  it("stops after consecutive failures instead of waiting out every sample", async () => {
    let calls = 0;
    const failing = async () => { calls++; throw new Error("offline"); };
    await expect(collectSamples(failing as never, 5)).rejects.toThrow();
    expect(calls).toBe(MAX_CONSECUTIVE_FAILURES);
  });
  it("still collects when only some calls fail", async () => {
    let i = 0;
    const flaky = async () => {
      i++;
      if (i === 1) throw new Error("blip");
      return { ok: true, json: async () => ({ now: 1000 }) } as Response;
    };
    const s = await collectSamples(flaky as never, 3);
    expect(s.length).toBe(2);
  });
});

describe("steady timer keeps running with the last offset", () => {
  it("the clock advances on the monotonic timer with no network", () => {
    let perf = 1000;
    const c = new CorrectedClock(() => perf);
    c.snap(5_000_000); // last known offset
    expect(c.now()).toBe(5_001_000);
    perf += 600_000; // ten offline minutes
    expect(c.now()).toBe(5_601_000);
  });
  it("a small correction on return slews; a big one waits for a boundary", () => {
    let perf = 0;
    const c = new CorrectedClock(() => perf);
    c.snap(1000);
    expect(c.apply(1100)).toBe("slewing");
    expect(c.apply(1000 + 5000)).toBe("snap-requested");
  });
});
