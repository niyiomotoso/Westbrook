"use client";

/**
 * Design-QA gallery: every slide variant at the native 270x480 design size,
 * for side-by-side comparison against docs/westbrook-wall-full-loop.html
 * (AGENTS.md rule 0). Not part of the loop — never shown to guests.
 */

import "@/styles/reference.css";
import "@/styles/message.css";
import { SlideLayer } from "@/player/SlideLayer";
import { LeftOverlay } from "@/player/overlays/LeftOverlay";
import { SeasonDecor } from "@/player/overlays/SeasonDecor";
import { TimeCard } from "@/player/overlays/TimeCard";
import { sampleSnapshot } from "@/player/fixtures/sample-content";
import { buildActiveSlides } from "@/lib/active-slides";
import { MessageSlide } from "@/player/slides/MessageSlide";
import type { MessageContent } from "@/lib/snapshot-types";
import { greetingFor } from "@/lib/greeting";
import type { Season } from "@/lib/season";

function msg(over: Partial<MessageContent>): MessageContent {
  return { id: "g", kicker: "", name: "", body: "", imageUrl: null, startAt: 0, durationMs: 12000, ...over };
}
const B140 = "Welcome to WestBrook. We are so glad you are here with us, and we hope your stay is restful, warm and full of good moments from start to finish.".slice(0, 140);
const B300 = ("Welcome to WestBrook. We hope you enjoy every moment of your stay with us. Breakfast is served from seven until ten each morning, the pool is open all day, and reception is always ready to help with anything you need, day or night. Please do ask us for anything at all; we are glad to help you out. " + "x".repeat(300)).slice(0, 300);
const GALLERY_MESSAGES: [string, MessageContent][] = [
  ["msg-short-title", msg({ kicker: "Welcome", name: "Mr Okafor", body: "We are glad you are here." })],
  ["msg-two-line-title", msg({ kicker: "Happy Anniversary Dear", name: "Mr and Mrs Eze", body: "Congratulations from all of us at WestBrook." })],
  ["msg-24-char-title", msg({ kicker: "Happy Independence Days!", name: "Mrs Bello", body: "Enjoy the celebration with us." })],
  ["msg-long-name-30", msg({ kicker: "Welcome Back", name: "Chief Adebayo Ogunlesi-Williams", body: "It is a pleasure to have you with us again." })],
  ["msg-no-name", msg({ kicker: "Good Morning", body: "Breakfast is now being served." })],
  ["msg-no-title", msg({ name: "Mrs Bello", body: "Everyone at WestBrook wishes you a wonderful day." })],
  ["msg-140-chars", msg({ kicker: "Happy Birthday", name: "Mr Okafor", body: B140 })],
  ["msg-300-chars", msg({ kicker: "Welcome", name: "Mr Okafor", body: B300 })],
  ["msg-old-no-title", msg({ kicker: "", name: "Mr Okafor", body: "It is a pleasure to have you with us again." })],
  ["pic-title-and-line", msg({ imageUrl: "/fixtures/suite.svg", kicker: "Happy Birthday", body: "Everyone at WestBrook wishes you well." })],
  ["pic-title-only", msg({ imageUrl: "/fixtures/suite.svg", kicker: "Mr and Mrs Eze Welcome" })],
  ["pic-line-only", msg({ imageUrl: "/fixtures/suite.svg", body: "Enjoy your evening at WestBrook." })],
  ["pic-neither", msg({ imageUrl: "/fixtures/suite.svg" })],
  ["pic-long-title-and-60-line", msg({ imageUrl: "/fixtures/suite.svg", kicker: "Happy Independence Days!", body: "x".repeat(0) + "Thank you for staying with us. Safe travels home to you all." })],
];

const slides = buildActiveSlides(sampleSnapshot);
// 2026-11-17 19:50 Lagos — matches the reference's "7:50 PM" time card.
const T = Date.UTC(2026, 10, 17, 18, 50, 0);

function Box({
  label,
  season = "none",
  theme,
  overlay,
  greeting = "Good evening",
  children,
}: {
  label: string;
  season?: Season;
  theme?: string;
  overlay?: "left" | "right";
  greeting?: string;
  children: React.ReactNode;
}) {
  const cls = theme ?? (season === "none" ? "night" : season);
  return (
    <figure style={{ margin: 0 }}>
      <div
        className={`screen ${cls === "night" ? "" : cls}`.trim()}
        data-gallery-screen={label}
      >
        {children}
        {overlay === "left" && (
          <LeftOverlay
            hotelName={sampleSnapshot.settings.hotelName}
            logoUrl={null}
            greeting={greeting}
          />
        )}
        {overlay === "right" && (
          <TimeCard t={T} city={sampleSnapshot.settings.cities[0]} />
        )}
        <SeasonDecor season={season} />
      </div>
      <figcaption
        style={{ color: "#9aa5b6", fontSize: 12, padding: "6px 2px" }}
      >
        {label}
      </figcaption>
    </figure>
  );
}

export default function GalleryPage() {
  const layer = (i: number, season: Season = "none") => (
    <SlideLayer
      slide={slides[i]}
      slideIndex={i}
      total={slides.length}
      reviewIndex={1}
      season={season}
      snapshot={sampleSnapshot}
      opacity={1}
    />
  );

  return (
    <main
      style={{
        background: "#05070a",
        minHeight: "100vh",
        display: "flex",
        flexWrap: "wrap",
        gap: 20,
        padding: 20,
        alignItems: "flex-start",
      }}
    >
      <Box label="welcome">{layer(0)}</Box>
      <Box label="room-standard">{layer(1)}</Box>
      <Box label="room-deluxe-tag" overlay="right">
        {layer(2)}
      </Box>
      <Box label="room-suite">{layer(3)}</Box>
      <Box label="place-pool" overlay="left">
        {layer(4)}
      </Box>
      <Box label="place-restaurant">{layer(5)}</Box>
      <Box label="place-lobby">{layer(6)}</Box>
      <Box label="place-gym">{layer(7)}</Box>
      <Box label="place-bar">{layer(8)}</Box>
      <Box label="reviews" overlay="left">
        {layer(9)}
      </Box>
      <Box label="good-to-know" overlay="right">
        {layer(10)}
      </Box>
      <Box label="xmas-room" season="xmas">
        {layer(1, "xmas")}
      </Box>
      {/* Every greeting text on the left overlay, to check one-line fit. */}
      {(
        [
          ["greeting-morning", "none", greetingFor(8, "none")],
          ["greeting-afternoon", "none", greetingFor(13, "none")],
          ["greeting-evening", "none", greetingFor(20, "none")],
          ["greeting-xmas", "xmas", greetingFor(8, "xmas")],
          ["greeting-indep", "indep", greetingFor(8, "indep")],
        ] as const
      ).map(([label, season, text]) => (
        <Box key={label} label={label} season={season} overlay="left" greeting={text}>
          {layer(4, season)}
        </Box>
      ))}
      <Box label="welcome-right-screen" overlay="right">
        <SlideLayer slide={slides[0]} slideIndex={0} total={slides.length} reviewIndex={1} season="none" snapshot={sampleSnapshot} opacity={1} clearTimeCard />
      </Box>
      {GALLERY_MESSAGES.map(([label, m]) => (
        <Box key={label} label={label}>
          <MessageSlide message={m} hotelName={sampleSnapshot.settings.hotelName} logoUrl={null} tint={false} />
        </Box>
      ))}
      <Box label="indep-welcome" season="indep">
        {layer(0, "indep")}
      </Box>
    </main>
  );
}
