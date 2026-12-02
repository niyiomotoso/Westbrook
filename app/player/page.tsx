"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { loadPlayerConfig, type PlayerConfig } from "@/player/config";
import { BadPosition } from "@/player/BadPosition";
import { addressScreenKey, parsePositionParam } from "@/player/position";
import { useKiosk } from "@/player/kiosk";
import { PinGate, SetupScreen } from "@/player/setup";
import { PlayerErrorBoundary } from "@/player/PlayerErrorBoundary";
import { Screen } from "@/player/Screen";
import { SlideLayer } from "@/player/SlideLayer";
import { LeftOverlay } from "@/player/overlays/LeftOverlay";
import { SeasonDecor } from "@/player/overlays/SeasonDecor";
import { TimeCard } from "@/player/overlays/TimeCard";
import { MessageSlide } from "@/player/slides/MessageSlide";
import { usePlayerEngine } from "@/player/engine";
import { usePolledSnapshot } from "@/player/poller";
import { useWallClock } from "@/player/wall-clock";
import type { Season } from "@/lib/season";
import type { Snapshot } from "@/lib/snapshot-types";

function PlayerInner({ addressPosition }: { addressPosition: 0 | 1 | 2 | null }) {
  const params = useSearchParams();
  // Position comes from the address (?p=0|1|2) when present: that counts as
  // fully configured — watchdog, heartbeats, touch lock and the nightly
  // reload stay on, but the hidden setup press and PIN do nothing. With no
  // ?p= the first-run setup screen works as before (R15).
  const pParam = addressPosition;
  const [config, setConfig] = useState<PlayerConfig | null>(null);
  const [configLoaded, setConfigLoaded] = useState(false);
  const [showSetup, setShowSetup] = useState(false);

  useEffect(() => {
    if (addressPosition !== null) {
      setConfig({
        position: addressPosition,
        screenKey: addressScreenKey(localStorage),
        pin: "",
      });
    } else {
      setConfig(loadPlayerConfig());
    }
    setConfigLoaded(true);
  }, [addressPosition]);

  const clock = useWallClock();
  const polled = usePolledSnapshot(clock);

  const { gestureFired, resetGesture } = useKiosk(
    config,
    () => polledTimezoneRef.current,
    { allowSetupGesture: addressPosition === null },
  );

  const position = pParam !== null ? pParam : (config?.position ?? 0);
  const seasonParam = params.get("season");
  const seasonOverride =
    seasonParam === "xmas" || seasonParam === "indep" || seasonParam === "none"
      ? (seasonParam as Season)
      : undefined;

  // Nightly-reload timezone follows settings without re-binding the kiosk.
  const polledTimezoneRef = useRef("Africa/Lagos");
  useEffect(() => {
    if (polled?.settings.timezone) polledTimezoneRef.current = polled.settings.timezone;
  }, [polled?.settings.timezone]);

  // Message demo override (?msg=pic|plain) — a 12s takeover starting shortly
  // after load, for QA until the back office posts real messages (U9).
  const msgParam = params.get("msg");
  const snapshot: Snapshot | null = useMemo(() => {
    if (!polled) return null;
    if (msgParam !== "pic" && msgParam !== "plain") return polled;
    return {
      ...polled,
      message: {
        id: "demo",
        kicker: msgParam === "plain" ? "Welcome Back" : "Happy Birthday",
        name: msgParam === "plain" ? "Mrs Bello" : "",
        body:
          msgParam === "plain"
            ? "Everyone at WestBrook wishes you a wonderful day."
            : "Mr Okafor, we hope you have a lovely day.",
        imageUrl: msgParam === "pic" ? "/fixtures/suite.svg" : null,
        startAt: Date.now() + 4000,
        durationMs: 12000,
      },
    };
  }, [polled, msgParam]);

  // First run on a kiosk tablet: the setup screen (the only touch surface).
  if (configLoaded && pParam === null && (!config || showSetup)) {
    return (
      <SetupScreen
        existing={config}
        onDone={(c) => {
          setConfig(c);
          setShowSetup(false);
        }}
      />
    );
  }

  if (!snapshot || !configLoaded) {
    // Themed ground until the first snapshot (stored or live) arrives —
    // never a blank white frame (R12).
    return <Screen theme="night">{null}</Screen>;
  }

  return (
    <>
      {gestureFired && config && addressPosition === null && (
        <PinGate
          expectedPin={config.pin}
          onPass={() => {
            resetGesture();
            setShowSetup(true);
          }}
          onCancel={resetGesture}
        />
      )}
      <PlayerView
        snapshot={snapshot}
        position={position}
        clock={clock}
        seasonOverride={seasonOverride}
      />
    </>
  );
}

function PlayerView({
  snapshot,
  position,
  clock,
  seasonOverride,
}: {
  snapshot: Snapshot;
  position: number;
  clock: ReturnType<typeof useWallClock>;
  seasonOverride?: Season;
}) {
  const engine = usePlayerEngine(snapshot, position, clock, seasonOverride);
  const slides = engine.activeSlides;
  const theme = engine.season === "none" ? "night" : engine.season;

  // A live message takes over everything (R10): overlays and seasonal
  // garland/snow hide; the theme tint stays (plan decision).
  if (engine.ready && engine.message) {
    return (
      <Screen theme={theme}>
        <MessageSlide
          message={engine.message}
          hotelName={snapshot.settings.hotelName}
          logoUrl={snapshot.settings.logoUrl}
          tint={engine.season === "xmas" && engine.message.imageUrl !== null}
        />
      </Screen>
    );
  }

  const current = slides[engine.slideIndex];
  const incoming = slides[engine.incomingIndex];
  const showLeftOverlay =
    engine.ready && position === 0 && current.kind !== "welcome";
  const city = snapshot.settings.cities[engine.cityIndex];

  return (
    <Screen theme={theme}>
      {engine.ready && (
        <>
          <SlideLayer
            slide={current}
            slideIndex={engine.slideIndex}
            total={slides.length}
            reviewIndex={engine.reviewIndex}
            season={engine.season}
            snapshot={snapshot}
            opacity={1}
            clearTimeCard={position === 2}
          />
          {/* Incoming layer stays mounted at opacity 0 — no unmount/remount
              churn each slot, and the next slide's DOM is always warm
              (review finding; also strengthens R12 preloading). */}
          <SlideLayer
            slide={incoming}
            slideIndex={engine.incomingIndex}
            total={slides.length}
            reviewIndex={engine.incomingReviewIndex}
            season={engine.season}
            snapshot={snapshot}
            opacity={engine.incomingOpacity}
            clearTimeCard={position === 2}
          />
          {showLeftOverlay && (
            <LeftOverlay
              hotelName={snapshot.settings.hotelName}
              logoUrl={snapshot.settings.logoUrl}
              greeting={engine.greeting}
            />
          )}
          {position === 2 && city && <TimeCard t={engine.t} city={city} />}
          <SeasonDecor season={engine.season} />
        </>
      )}
    </Screen>
  );
}

function PlayerRoute() {
  const params = useSearchParams();
  const parsed = parsePositionParam(params.get("p"));
  // A bad ?p= shows a plain page; it must not render the player (a NaN
  // position used to crash and reload every 4 seconds forever).
  if (parsed.kind === "invalid") return <BadPosition />;
  return (
    <PlayerInner addressPosition={parsed.kind === "valid" ? parsed.position : null} />
  );
}

export default function PlayerPage() {
  return (
    <PlayerErrorBoundary>
      <Suspense fallback={null}>
        <PlayerRoute />
      </Suspense>
    </PlayerErrorBoundary>
  );
}
