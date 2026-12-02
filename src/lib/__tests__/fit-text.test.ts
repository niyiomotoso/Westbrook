import { describe, expect, it } from "vitest";
import { FIT_MARGIN, FIT_MIN_SCALE, fitFontSize } from "../fit-text";
import { greetingFor } from "../greeting";

describe("fitFontSize", () => {
  it("keeps the reference size when the text already fits", () => {
    expect(fitFontSize(40, 242, 200)).toBe(40);
    expect(fitFontSize(40, 242, 242 * FIT_MARGIN)).toBe(40);
  });
  it("shrinks proportionally so the text fits on one line", () => {
    const size = fitFontSize(40, 242, 360);
    expect(size).toBeLessThan(40);
    expect((360 * size) / 40).toBeLessThanOrEqual(242 * FIT_MARGIN + 0.01);
  });
  it("never grows, never below the floor, ignores bad measurements", () => {
    expect(fitFontSize(34, 242, 100)).toBe(34);
    expect(fitFontSize(40, 242, 100000)).toBe(40 * FIT_MIN_SCALE);
    expect(fitFontSize(40, 0, 300)).toBe(40);
    expect(fitFontSize(40, 242, 0)).toBe(40);
  });
  it("covers the longest greeting at a plausible width (~0.5em/char)", () => {
    const longest = Math.max(
      ...(["none", "xmas", "indep"] as const).flatMap((s) =>
        [8, 13, 20].map((h) => greetingFor(h, s).length),
      ),
    );
    const natural = longest * 0.5 * 34;
    const size = fitFontSize(34, 242, natural);
    expect((natural * size) / 34).toBeLessThanOrEqual(242);
  });
});
