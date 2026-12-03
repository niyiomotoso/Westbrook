"use client";

import { useLayoutEffect, useRef } from "react";
import { fitFontSize } from "@/lib/fit-text";
import { Mono } from "../slides/parts";

/**
 * The greeting always stays on one line: reference size is the maximum and
 * it shrinks only if the text would be wider than the overlay.
 */
function FitGreeting({ text }: { text: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    function fit() {
      if (!el) return;
      el.style.fontSize = ""; // back to the reference size, then measure
      const base = parseFloat(getComputedStyle(el).fontSize);
      const natural = el.scrollWidth; // nowrap: full text width
      const avail = el.clientWidth;
      const size = fitFontSize(base, avail, natural);
      if (size !== base) el.style.fontSize = `${size}px`;
    }
    fit();
    // The display font may arrive after first paint (font-display: swap).
    let cancelled = false;
    void document.fonts?.ready.then(() => {
      if (!cancelled) fit();
    });
    return () => {
      cancelled = true;
    };
  }, [text]);

  return (
    <div
      ref={ref}
      className="gbig2"
      data-fit-greeting
      style={{ whiteSpace: "nowrap" }}
    >
      {text}
    </div>
  );
}

/**
 * Left screen only: brand + big greeting over the photo (reference `.ovl`).
 * Hidden while the left screen shows the Welcome page (R3).
 */
export function LeftOverlay({
  hotelName,
  logoUrl,
  greeting,
}: {
  hotelName: string;
  logoUrl: string | null;
  greeting: string;
}) {
  const upper = hotelName.toUpperCase();
  return (
    <div className="ovl">
      <div className="lock">
        <Mono className="mono lg" logoUrl={logoUrl} letter={upper.charAt(0)} />
        <div className="lname">
          {upper}
          <small>HOTEL</small>
        </div>
      </div>
      <FitGreeting text={greeting} />
    </div>
  );
}
