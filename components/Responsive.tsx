// =====================================
// RESPONSIVE HELPERS  (components/Responsive.tsx)
//
// Mobile behaviour is switched OFF: every device, phones included, gets the
// same desktop experience as before. The other files still import these
// helpers, so they stay (nothing else needs to change).
//
// To turn the phone layout back on later, set MOBILE_ENABLED to true.
// =====================================

const MOBILE_ENABLED = false;

const MOBILE_QUERY =
  "(max-width: 767px), (orientation: portrait) and (pointer: coarse), (max-height: 500px) and (pointer: coarse)";

/** Read once (use inside event handlers or when building things). */
export function isMobileViewport(): boolean {
  if (!MOBILE_ENABLED) return false;
  if (typeof window === "undefined") return false;
  return window.matchMedia(MOBILE_QUERY).matches;
}

/** Always false while MOBILE_ENABLED is false. */
export function useIsMobile(): boolean {
  return isMobileViewport();
}

/**
 * How much bigger than the screen the HTML screens are drawn, then scaled down.
 * 2 = sharp. Always 2 now, on every device.
 */
export const HTML_RES: number = 2;
