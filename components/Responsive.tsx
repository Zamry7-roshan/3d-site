import { useEffect, useState } from "react";

// =====================================
// RESPONSIVE HELPERS  (put this file in  components/responsive.ts)
//
// "Mobile" here means: a narrow window (under 768px wide), a phone or tablet held
// upright, or a phone held sideways. On mobile:
//   - tapping the monitor / laptop / phone opens a full-screen page instead of
//     zooming the 3D camera (the screens are far too small to read on a phone)
//   - the camera is wider and can turn further left and right
//   - the diamonds are bigger so a finger can hit them
//   - the page is drawn at normal sharpness (saves memory)
// =====================================

const MOBILE_QUERY =
  "(max-width: 767px), (orientation: portrait) and (pointer: coarse), (max-height: 500px) and (pointer: coarse)";

/** Read once (use inside event handlers or when building things). */
export function isMobileViewport(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia(MOBILE_QUERY).matches;
}

/** Re-renders when the window changes between mobile and desktop (e.g. rotating a phone). */
export function useIsMobile(): boolean {
  const [mobile, setMobile] = useState(isMobileViewport);

  useEffect(() => {
    const query = window.matchMedia(MOBILE_QUERY);
    const onChange = () => setMobile(query.matches);

    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  return mobile;
}

/**
 * How much bigger than the screen the HTML screens are drawn, then scaled down.
 * 2 = sharp (desktop). 1 = normal (touch devices, to save memory).
 */
export const HTML_RES: number =
  typeof window !== "undefined" &&
  window.matchMedia("(pointer: coarse)").matches
    ? 1
    : 2;
