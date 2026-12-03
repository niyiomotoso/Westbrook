"use client";

/**
 * Reload only if the page can come back. A reload while offline with no
 * saved copy of the page leaves the browser's "no internet" page — a dead
 * screen that the watchdog (now gone with the page) can never fix.
 */

export interface ReloadProbe {
  /** True if the server answers for this page right now. */
  serverReachable: () => Promise<boolean>;
  /** True if the saved copy (service worker cache) can serve this page. */
  savedCopyAvailable: () => Promise<boolean>;
}

/** Pure decision: reload if the server answers OR a saved copy can serve it. */
export async function canReload(probe: ReloadProbe): Promise<boolean> {
  try {
    if (await probe.serverReachable()) return true;
  } catch {
    // fall through to the saved copy
  }
  try {
    return await probe.savedCopyAvailable();
  } catch {
    return false;
  }
}

/** AbortSignal.timeout is missing on older WebViews; this works everywhere. */
export function timeoutSignal(ms: number): AbortSignal {
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
}

const browserProbe: ReloadProbe = {
  serverReachable: async () => {
    const res = await fetch(window.location.href, {
      method: "HEAD",
      cache: "no-store",
      signal: timeoutSignal(4000),
    });
    return res.ok;
  },
  savedCopyAvailable: async () => {
    if (!("caches" in window)) return false;
    // The service worker answers navigations from its pages cache, or from
    // the precached /player shell (the address's ?p= is ignored there).
    const hit =
      (await caches.match(window.location.href)) ??
      (await caches.match("/player", { ignoreSearch: true }));
    return !!hit;
  },
};

let inFlight = false;

/** Reload if possible; otherwise do nothing and let the next tick retry. */
export async function safeReload(
  probe: ReloadProbe = browserProbe,
  doReload: () => void = () => window.location.reload(),
): Promise<boolean> {
  if (inFlight) return false;
  inFlight = true;
  try {
    if (await canReload(probe)) {
      doReload();
      return true;
    }
    return false;
  } finally {
    inFlight = false;
  }
}
