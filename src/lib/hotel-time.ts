/**
 * Timezone-aware helpers built on Intl (available in browsers and workerd).
 * All take a corrected-epoch `t` and an IANA timezone.
 */

export interface LocalParts {
  month: number; // 1-12
  day: number; // 1-31
  hour: number; // 0-23
  minute: number;
}

const partsCache = new Map<string, Intl.DateTimeFormat>();

function formatter(timezone: string): Intl.DateTimeFormat {
  let f = partsCache.get(timezone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      hour12: false,
    });
    partsCache.set(timezone, f);
  }
  return f;
}

export function localParts(t: number, timezone: string): LocalParts {
  const parts = formatter(timezone).formatToParts(new Date(t));
  const get = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  // Intl can report hour 24 for midnight with hour12:false in some engines
  const hour = get("hour") % 24;
  return { month: get("month"), day: get("day"), hour, minute: get("minute") };
}

/** "7:50 PM" — the reference time-card format (no leading zero, AM/PM). */
export function formatCityTime(t: number, timezone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(t));
}

/** Daytime is 06:00–17:59 in that city (brief §5): gold dot vs grey. */
export function isDaytime(t: number, timezone: string): boolean {
  const { hour } = localParts(t, timezone);
  return hour >= 6 && hour < 18;
}

/** Offset (ms) of `timezone` from UTC at instant `t`: local wall time = t + offset. */
export function tzOffsetMs(t: number, timezone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    hour12: false,
  }).formatToParts(new Date(t));
  const get = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour") % 24,
    get("minute"),
    get("second"),
  );
  // Drop the sub-second part of t so the difference is a whole offset.
  return asUtc - Math.floor(t / 1000) * 1000;
}

const LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/**
 * "2026-12-02T14:30" typed as a wall-clock time in `timezone` gives epoch ms.
 * The phone's own zone plays no part. Returns null for malformed input.
 */
export function zonedLocalToEpoch(local: string, timezone: string): number | null {
  const m = LOCAL_RE.exec(local);
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  if (!Number.isFinite(wall)) return null;
  // Two passes handle zones whose offset differs at the guess and at the answer (DST).
  let t = wall - tzOffsetMs(wall, timezone);
  t = wall - tzOffsetMs(t, timezone);
  return t;
}

/** Epoch gives "2026-12-02T14:30" wall-clock in `timezone` (for datetime-local inputs). */
export function epochToZonedLocal(t: number, timezone: string): string {
  const w = new Date(t + tzOffsetMs(t, timezone));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${w.getUTCFullYear()}-${p(w.getUTCMonth() + 1)}-${p(w.getUTCDate())}T${p(w.getUTCHours())}:${p(w.getUTCMinutes())}`;
}

/** "Wed 2 Dec, 14:30" in the hotel zone, for the reception lists. */
export function formatInZone(t: number, timezone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(t));
}

/** "Africa/Lagos (GMT+1)": the zone name shown next to scheduled times. */
export function zoneLabel(timezone: string, t: number = Date.now()): string {
  const short =
    new Intl.DateTimeFormat("en-GB", { timeZone: timezone, timeZoneName: "short" })
      .formatToParts(new Date(t))
      .find((p) => p.type === "timeZoneName")?.value ?? "";
  return short ? `${timezone} (${short})` : timezone;
}
