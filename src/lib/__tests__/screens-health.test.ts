import { describe, expect, it } from "vitest";
import {
  DUPLICATE_WINDOW_MS,
  HIDE_AFTER_MS,
  SILENT_WARN_MS,
  duplicatePositions,
  duplicateWarning,
  screenWarnings,
  silentScreens,
  visibleScreens,
} from "../screens-health";

const NOW = 1_000_000_000_000;
const row = (key: string, position: number, agoMs: number) => ({ key, position, lastSeen: NOW - agoMs });
const MIN = 60_000;

describe("hiding ghost screens", () => {
  it("hides screens silent for more than 24 hours, keeps the rest", () => {
    const rows = [row("a", 1, 0), row("b", 1, HIDE_AFTER_MS), row("c", 1, HIDE_AFTER_MS + 1)];
    expect(visibleScreens(rows, NOW).map((r) => r.key)).toEqual(["a", "b"]);
  });
});

describe("same position warning", () => {
  it("counts only screens seen in the last 5 minutes", () => {
    const rows = [row("a", 1, MIN), row("b", 1, 4 * MIN), row("ghost1", 1, 82 * MIN), row("ghost2", 1, 3 * 60 * MIN)];
    expect(duplicatePositions(rows, NOW)).toEqual([{ position: 1, count: 2 }]);
  });
  it("a live screen plus ghosts is not doubled", () => {
    const rows = [row("live", 1, 10_000), row("g1", 1, 6 * MIN), row("g2", 1, 20 * MIN)];
    expect(duplicatePositions(rows, NOW)).toEqual([]);
    expect(DUPLICATE_WINDOW_MS).toBe(5 * MIN);
  });
  it("the wording says which position and tells you to fix the address, not a setup screen", () => {
    const text = duplicateWarning(1, 2);
    expect(text).toMatch(/Two screens are both set to Middle/);
    expect(text).toMatch(/\?p=1/);
    expect(text).toMatch(/correct the address/);
    expect(text).not.toMatch(/fix one in its setup screen/);
    expect(duplicateWarning(0, 3)).toMatch(/Three screens are all set to Left/);
  });
});

describe("silent warning", () => {
  it("only for screens seen in the last 24 hours", () => {
    const rows = [row("fresh", 0, 10_000), row("quiet", 2, 82 * MIN), row("ghost", 2, 30 * 60 * MIN)];
    expect(silentScreens(rows, NOW).map((r) => r.key)).toEqual(["quiet"]);
    expect(SILENT_WARN_MS).toBe(MIN);
  });
  it("screenWarnings combines them and mentions the silent minutes", () => {
    const rows = [row("a1234567x", 1, 10_000), row("b1234567x", 1, 2 * MIN), row("quiet123", 2, 82 * MIN), row("ghost999", 0, 40 * 60 * MIN)];
    const w = screenWarnings(rows, NOW);
    expect(w.some((x) => /both set to Middle/.test(x))).toBe(true);
    expect(w.some((x) => /Right screen/.test(x) && /82 min/.test(x))).toBe(true);
    expect(w.some((x) => /Left screen/.test(x))).toBe(false); // ghost hidden
  });
  it("no warnings when all is well", () => {
    expect(screenWarnings([row("a", 0, 5000), row("b", 1, 5000), row("c", 2, 5000)], NOW)).toEqual([]);
  });
});
