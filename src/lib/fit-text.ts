/**
 * Auto-fit for the left-overlay greeting (fix 8). The reference sizes (40px,
 * 34px for Independence Day) stay the maximum; text only shrinks, and only as
 * much as needed to sit on one line inside the available width.
 */
export const FIT_MIN_SCALE = 0.4;
/** Small safety margin so glyph overhang is never clipped. */
export const FIT_MARGIN = 0.98;

export function fitFontSize(
  basePx: number,
  availablePx: number,
  naturalTextWidthPx: number,
): number {
  if (!(basePx > 0) || !(availablePx > 0) || !(naturalTextWidthPx > 0)) return basePx;
  if (naturalTextWidthPx <= availablePx * FIT_MARGIN) return basePx;
  const scaled = (basePx * availablePx * FIT_MARGIN) / naturalTextWidthPx;
  return Math.max(basePx * FIT_MIN_SCALE, Math.floor(scaled * 100) / 100);
}
