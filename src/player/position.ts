/**
 * Screen position from the address (?p=0|1|2). Pure, so it is unit-tested.
 * Only the exact characters 0, 1 or 2 count; anything else that is present
 * (abc, 7, empty, 01, 1.5) is "invalid" and shows the fix-the-address page.
 */
export type PositionParam =
  | { kind: "absent" }
  | { kind: "valid"; position: 0 | 1 | 2 }
  | { kind: "invalid" };

export function parsePositionParam(raw: string | null): PositionParam {
  if (raw === null) return { kind: "absent" };
  if (raw === "0" || raw === "1" || raw === "2") {
    return { kind: "valid", position: Number(raw) as 0 | 1 | 2 };
  }
  return { kind: "invalid" };
}

const KEY = "westbrook.addressScreenKey.v1";

/**
 * Screens configured by address have no setup screen, so they still need a
 * stable id for heartbeats (the reception Screens page lists by id). It is
 * created once per browser profile and kept.
 */
export function addressScreenKey(
  storage: Pick<Storage, "getItem" | "setItem"> | null,
  random: () => string = () =>
    `scr-${[...crypto.getRandomValues(new Uint8Array(6))]
      .map((b) => (b % 36).toString(36))
      .join("")}`,
): string {
  try {
    const existing = storage?.getItem(KEY);
    if (existing) return existing;
    const fresh = random();
    storage?.setItem(KEY, fresh);
    return fresh;
  } catch {
    return random();
  }
}
