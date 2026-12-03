import { describe, expect, it } from "vitest";
import { addressScreenKey, parsePositionParam } from "@/player/position";
import { startsSetupHold } from "@/player/kiosk";

describe("parsePositionParam", () => {
  it("accepts 0, 1, 2", () => {
    expect(parsePositionParam("0")).toEqual({ kind: "valid", position: 0 });
    expect(parsePositionParam("1")).toEqual({ kind: "valid", position: 1 });
    expect(parsePositionParam("2")).toEqual({ kind: "valid", position: 2 });
  });
  it("absent when there is no ?p=", () => {
    expect(parsePositionParam(null)).toEqual({ kind: "absent" });
  });
  it.each(["abc", "7", "", "3", "-1", "01", "1.5", " 1", "1 "])(
    "invalid for %j",
    (v) => {
      expect(parsePositionParam(v)).toEqual({ kind: "invalid" });
    },
  );
});

describe("addressScreenKey", () => {
  it("creates once and reuses", () => {
    const m = new Map<string, string>();
    const st = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    let n = 0;
    const a = addressScreenKey(st, () => `scr-${++n}`);
    const b = addressScreenKey(st, () => `scr-${++n}`);
    expect(a).toBe("scr-1");
    expect(b).toBe("scr-1");
  });
  it("still returns a key when storage throws", () => {
    const st = { getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("x"); } };
    expect(addressScreenKey(st, () => "scr-z")).toBe("scr-z");
  });
});

describe("hidden setup press", () => {
  it("starts in the corner when setup is allowed (no ?p=)", () => {
    expect(startsSetupHold(true, 10, 10)).toBe(true);
    expect(startsSetupHold(true, 200, 10)).toBe(false);
  });
  it("does nothing in address mode", () => {
    expect(startsSetupHold(false, 10, 10)).toBe(false);
  });
});
