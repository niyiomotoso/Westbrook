/**
 * Screens health rules (reception Screens page, the warning banner and the
 * screens JSON). Pure, so the rules are tested.
 *
 * Every browser or app that opens a player address makes its own screen id,
 * so test windows and replaced sticks leave "ghost" rows. Rules:
 *  - silent for more than 24 hours: hidden from the list (not deleted)
 *  - "same position" warning counts only screens seen in the last 5 minutes
 *  - "silent" warning only for screens seen in the last 24 hours
 */

export const HIDE_AFTER_MS = 24 * 60 * 60 * 1000;
export const DUPLICATE_WINDOW_MS = 5 * 60 * 1000;
/** Banner: a screen quiet for over a minute is worth a warning. */
export const SILENT_WARN_MS = 60_000;
/** Page badge: "healthy" while it reported in the last 90 seconds. */
export const HEALTHY_MS = 90_000;

export const POSITION_NAMES = ["Left", "Middle", "Right"];

export interface ScreenRow {
  key: string;
  position: number;
  lastSeen: number;
  buildId?: string | null;
}

/** Screens seen within the last 24 hours (older ones are hidden). */
export function visibleScreens<T extends ScreenRow>(rows: T[], now: number): T[] {
  return rows.filter((r) => now - r.lastSeen <= HIDE_AFTER_MS);
}

/** Positions that more than one screen claims, counting only screens seen in the last 5 minutes. */
export function duplicatePositions(rows: ScreenRow[], now: number): { position: number; count: number }[] {
  const counts = new Map<number, number>();
  for (const r of rows) {
    if (now - r.lastSeen > DUPLICATE_WINDOW_MS) continue;
    counts.set(r.position, (counts.get(r.position) ?? 0) + 1);
  }
  return [...counts.entries()]
    .filter(([, c]) => c > 1)
    .sort((a, b) => a[0] - b[0])
    .map(([position, count]) => ({ position, count }));
}

/** Screens seen in the last 24 hours that have been quiet for longer than `afterMs`. */
export function silentScreens<T extends ScreenRow>(rows: T[], now: number, afterMs = SILENT_WARN_MS): T[] {
  return visibleScreens(rows, now).filter((r) => now - r.lastSeen > afterMs);
}

const COUNT_WORDS: Record<number, string> = { 2: "Two", 3: "Three", 4: "Four", 5: "Five" };

export function duplicateWarning(position: number, count: number): string {
  const name = POSITION_NAMES[position] ?? String(position);
  const n = COUNT_WORDS[count] ?? String(count);
  const all = count === 2 ? "both" : "all";
  return (
    `${n} screens are ${all} set to ${name} (?p=${position}). ` +
    `A screen set by its web address has no setup screen, so correct the address of one of them ` +
    `so it ends in ?p=0 (left), ?p=1 (middle) or ?p=2 (right).`
  );
}

export function silentWarning(r: ScreenRow, now: number): string {
  const mins = Math.round((now - r.lastSeen) / 60_000);
  return `The ${POSITION_NAMES[r.position] ?? r.position} screen (${r.key.slice(0, 8)}…) has been silent for ${mins} min.`;
}

/** All warnings for the banner, in order: doubled positions, then silent screens. */
export function screenWarnings(rows: ScreenRow[], now: number): string[] {
  const visible = visibleScreens(rows, now);
  return [
    ...duplicatePositions(visible, now).map((d) => duplicateWarning(d.position, d.count)),
    ...silentScreens(visible, now).map((r) => silentWarning(r, now)),
  ];
}
