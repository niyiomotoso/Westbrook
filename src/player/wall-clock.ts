"use client";

/**
 * The shared corrected clock: boot sync (with persisted-offset offline
 * fallback), 5-minute resyncs, visibility-change resync. Large corrections
 * park in pendingSnapRef for the engine to apply at a slide boundary.
 */

import { useEffect, useRef } from "react";
import {
  CorrectedClock,
  RESYNC_MS,
  collectSamples,
  combineSamples,
  loadPersistedOffset,
  saveOffset,
} from "@/lib/clock-sync";

export interface WallClock {
  clockRef: React.RefObject<CorrectedClock | null>;
  pendingSnapRef: React.RefObject<number | null>;
  /** Corrected now, falling back to device time before first sync. */
  now: () => number;
}

export function useWallClock(): WallClock {
  const clockRef = useRef<CorrectedClock | null>(null);
  const pendingSnapRef = useRef<number | null>(null);

  useEffect(() => {
    const clock = new CorrectedClock();
    clockRef.current = clock;

    // Seed from the last saved offset immediately, so an offline (or slow)
    // boot starts the loop on the steady timer at once instead of waiting
    // out failed time calls. The first good sync then replaces it.
    const persisted = loadPersistedOffset();
    if (persisted) {
      clock.snap(persisted.dateOffset + Date.now() - performance.now());
    }

    // A seeded offset is a guess until a real sync confirms it; the first
    // good sync snaps straight to the server's time (as before), later ones
    // slew or wait for a boundary.
    let confirmed = false;

    async function sync(first: boolean) {
      try {
        const samples = await collectSamples();
        const est = combineSamples(samples);
        if (!confirmed || !clock.ready) {
          clock.snap(est.perfOffset);
          confirmed = true;
        } else if (clock.apply(est.perfOffset) === "snap-requested") {
          pendingSnapRef.current = est.perfOffset;
        }
        saveOffset(est);
      } catch {
        if (first && !clock.ready) {
          // Offline boot with nothing saved: device clock, re-anchored at
          // the first successful sync.
          clock.snap(Date.now() - performance.now());
        }
      }
    }

    void sync(true);
    const resync = setInterval(() => void sync(false), RESYNC_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void sync(false);
    };
    document.addEventListener("visibilitychange", onVisible);
    // The internet came back: resync at once so the loop rejoins the right slide.
    const onOnline = () => void sync(false);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("online", onOnline);
      clearInterval(resync);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return {
    clockRef,
    pendingSnapRef,
    now: () => clockRef.current?.now() ?? Date.now(),
  };
}
