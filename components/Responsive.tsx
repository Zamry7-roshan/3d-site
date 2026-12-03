import { useEffect, useState } from "react";

// =====================================
// RESPONSIVE HELPERS  (components/Responsive.tsx)
//
// "Mobile" here means a narrow window (under 768px wide) or any touch device
// (phone or tablet, upright or sideways). On mobile:
//   - the monitor / laptop / phone screens are drawn as pictures INSIDE the 3D
//     scene, not as HTML laid over it (mobile Safari lets that HTML drift away
//     from the model, so the screens showed up in the wrong place)
//   - tapping them flies the camera in and then opens a full-screen page
//   - the diamonds are bigger so a finger can hit them
//
// Set MOBILE_ENABLED to false to give every device the computer version.
// =====================================

const MOBILE_ENABLED = true;

const MOBILE_QUERY = "(max-width: 767px), (pointer: coarse)";

/** Read once (use inside event handlers or when building things). */
export function isMobileViewport(): boolean {
  if (!MOBILE_ENABLED) return false;
  if (typeof window === "undefined") return false;
  return window.matchMedia(MOBILE_QUERY).matches;
}

/** Re-renders when the window changes between mobile and desktop (e.g. resizing). */
export function useIsMobile(): boolean {
  const [mobile, setMobile] = useState(isMobileViewport);

  useEffect(() => {
    if (!MOBILE_ENABLED) return;
    const query = window.matchMedia(MOBILE_QUERY);
    const onChange = () => setMobile(query.matches);

    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  return mobile;
}

/**
 * How much bigger than the screen the HTML screens are drawn, then scaled down.
 * 2 = sharp. (Only used on a computer: mobile draws pictures instead.)
 */
export const HTML_RES: number = 2;
