"use client";

import { memo, useEffect, useRef, useState, type CSSProperties } from "react";
import { useProgress } from "@react-three/drei";

// =====================================
// PAGE LOADER  (components/Loader.tsx)
//
// The 3D scene loads BEHIND this loader. While it loads, a small wireframe of
// the room builds itself in real CSS 3D (grid floor, walls rising with the
// progress, then the desk, monitor and window light up), framed like a 3D
// editor viewport. When everything is ready the camera "enters" the room:
// the wireframe flies toward you and the real scene appears.
//
// SMOOTHNESS: the counter, bar and room are updated straight in the DOM
// (no React re-render every frame), and the bar uses transform only.
// =====================================

const MIN_SHOW_MS = 2200; // never flash by faster than this
const SETTLE_MS = 1200; // extra wait after the assets are ready (shadows, light, screens)
const MAX_WAIT_MS = 20000; // safety: never block the site forever
const HOLD_AT_100_MS = 350; // short pause on 100% before opening
const EXIT_MS = 1100; // how long the "enter the room" exit takes

const FONT_UI =
  'var(--font-ui), "Space Grotesk", ui-sans-serif, system-ui, sans-serif';
const FONT_MONO =
  'var(--font-mono), "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';

const T = {
  bg: "#05070f",
  line: "#1b2745",
  text: "#e8ecf8",
  dim: "#7b86a3",
  blue: "#6ea8ff",
  moon: "#9fb8ff",
  lamp: "#ffd9a0",
};

const BACKDROP = `radial-gradient(900px 520px at 15% -10%, rgba(110,168,255,0.14), transparent 60%), ${T.bg}`;

const STATUS = [
  { upTo: 30, text: "Loading geometry" },
  { upTo: 60, text: "Raising the walls" },
  { upTo: 88, text: "Baking moonlight" },
  { upTo: 101, text: "Entering the room" },
];

// room size: fits phones upright and sideways
const ROOM = "min(250px, 56vw, 36vh)";

const CSS = `
.ld-stage { perspective: 1100px; }
.ld-room {
  --s: ${ROOM};
  --p: 0.04;
  position: relative;
  width: var(--s);
  height: var(--s);
  transform-style: preserve-3d;
  animation: ld-orbit 7s ease-in-out infinite alternate;
}
@keyframes ld-orbit {
  from { transform: translateY(calc(var(--s) * -0.12)) rotateX(-24deg) rotateY(-28deg); }
  to   { transform: translateY(calc(var(--s) * -0.12)) rotateX(-18deg) rotateY(-52deg); }
}
.ld-face {
  position: absolute;
  left: 50%;
  top: 50%;
  box-sizing: border-box;
  border: 1px solid rgba(110,168,255,0.55);
  background: rgba(110,168,255,0.035);
  backface-visibility: visible;
}
.ld-floor {
  width: var(--s);
  height: var(--s);
  transform: translate(-50%, -50%) translateY(calc(var(--s) * 0.35)) rotateX(90deg);
  background-color: rgba(110,168,255,0.03);
  background-image:
    linear-gradient(rgba(110,168,255,0.22) 1px, transparent 1px),
    linear-gradient(90deg, rgba(110,168,255,0.22) 1px, transparent 1px);
  background-size: calc(var(--s) / 8) calc(var(--s) / 8);
}
.ld-wall {
  width: var(--s);
  height: calc(var(--s) * 0.7);
  transform-origin: 50% 100%;
  transition: transform 0.25s linear;
}
.ld-back {
  transform: translate(-50%, -50%) translateZ(calc(var(--s) * -0.5)) scaleY(var(--p));
}
.ld-left {
  transform: translate(-50%, -50%) translateX(calc(var(--s) * -0.5)) rotateY(90deg) scaleY(var(--p));
}
.ld-window {
  position: absolute;
  left: 22%;
  right: 22%;
  top: 14%;
  bottom: 30%;
  border: 1px solid rgba(159,184,255,0.7);
  background-image:
    linear-gradient(90deg, transparent calc(50% - 0.5px), rgba(159,184,255,0.7) calc(50% - 0.5px), rgba(159,184,255,0.7) calc(50% + 0.5px), transparent calc(50% + 0.5px)),
    linear-gradient(transparent calc(50% - 0.5px), rgba(159,184,255,0.7) calc(50% - 0.5px), rgba(159,184,255,0.7) calc(50% + 0.5px), transparent calc(50% + 0.5px));
  transition: background-color 0.8s ease, box-shadow 0.8s ease;
}
.ld-room[data-stage="3"] .ld-window {
  background-color: rgba(159,184,255,0.22);
  box-shadow: 0 0 28px rgba(127,155,255,0.55);
}
.ld-frame { left: 8%; right: 8%; top: 12%; height: 34%; border: 1px solid rgba(110,168,255,0.45); }

/* furniture: hidden until its stage */
.ld-item { opacity: 0; transition: opacity 0.6s ease; }
.ld-room[data-stage="1"] .ld-s1,
.ld-room[data-stage="2"] .ld-s1, .ld-room[data-stage="2"] .ld-s2,
.ld-room[data-stage="3"] .ld-s1, .ld-room[data-stage="3"] .ld-s2,
.ld-room[data-stage="3"] .ld-s3 { opacity: 1; }

.ld-desk-top {
  width: calc(var(--s) * 0.52);
  height: calc(var(--s) * 0.2);
  transform: translate(-50%, -50%) translate3d(calc(var(--s) * 0.04), calc(var(--s) * 0.13), calc(var(--s) * -0.39)) rotateX(90deg);
}
.ld-desk-front {
  width: calc(var(--s) * 0.52);
  height: calc(var(--s) * 0.22);
  transform: translate(-50%, -50%) translate3d(calc(var(--s) * 0.04), calc(var(--s) * 0.24), calc(var(--s) * -0.29));
}
.ld-monitor {
  width: calc(var(--s) * 0.24);
  height: calc(var(--s) * 0.13);
  transform: translate(-50%, -50%) translate3d(calc(var(--s) * -0.02), calc(var(--s) * 0.04), calc(var(--s) * -0.44));
  background: rgba(110,168,255,0.12);
}
.ld-room[data-stage="3"] .ld-monitor {
  background: rgba(110,168,255,0.35);
  box-shadow: 0 0 22px rgba(110,168,255,0.6);
}
.ld-laptop {
  width: calc(var(--s) * 0.11);
  height: calc(var(--s) * 0.07);
  transform: translate(-50%, -50%) translate3d(calc(var(--s) * 0.18), calc(var(--s) * 0.095), calc(var(--s) * -0.38)) rotateX(-12deg);
  background: rgba(110,168,255,0.14);
}
.ld-lamp {
  width: calc(var(--s) * 0.05);
  height: calc(var(--s) * 0.05);
  border-radius: 50%;
  border-color: rgba(255,217,160,0.8);
  background: rgba(255,217,160,0.5);
  box-shadow: 0 0 18px rgba(255,190,110,0.7);
  transform: translate(-50%, -50%) translate3d(calc(var(--s) * 0.27), calc(var(--s) * 0.0), calc(var(--s) * -0.42));
}

/* viewport frame corners */
.ld-corner { position: absolute; width: 14px; height: 14px; border-color: rgba(110,168,255,0.5); border-style: solid; border-width: 0; }

@media (max-width: 520px) {
  .ld-top-right { display: none; }
  .ld-top { justify-content: center !important; }
  .ld-hud-side { display: none; }
}

@media (prefers-reduced-motion: reduce) {
  .ld-room { animation: none; transform: translateY(calc(var(--s) * -0.12)) rotateX(-22deg) rotateY(-40deg); }
}
`;

const Room = memo(function Room({
  roomRef,
}: {
  roomRef: React.RefObject<HTMLDivElement | null>;
}) {
  return (
    <div ref={roomRef} className="ld-room" data-stage="0">
      <div className="ld-face ld-floor" />
      <div className="ld-face ld-wall ld-back">
        <div
          className="ld-face ld-frame ld-item ld-s2"
          style={{
            left: "30%",
            right: "30%",
            top: "8%",
            height: "24%",
            transform: "none",
          }}
        />
      </div>
      <div className="ld-face ld-wall ld-left">
        <div className="ld-window ld-item ld-s1" />
      </div>
      <div className="ld-face ld-item ld-s1 ld-desk-top" />
      <div className="ld-face ld-item ld-s1 ld-desk-front" />
      <div className="ld-face ld-item ld-s2 ld-monitor" />
      <div className="ld-face ld-item ld-s2 ld-laptop" />
      <div className="ld-face ld-item ld-s3 ld-lamp" />
    </div>
  );
});

const corner = (pos: CSSProperties): CSSProperties => pos;

// "ready" is optional. Without it the loader works out by itself when the page
// and the 3D assets (model, textures) have finished loading.
export default function Loader({ ready }: { ready?: boolean }) {
  // real asset progress (model, textures...) from three.js loaders, 0 to 100
  const { progress, active } = useProgress();

  // --- automatic "everything is loaded" check (used when no `ready` prop) ---
  const [pageLoaded, setPageLoaded] = useState(false);
  const [started, setStarted] = useState(false); // the 3D loaders began working
  const [noLoad, setNoLoad] = useState(false); // nothing ever started (all cached)

  useEffect(() => {
    if (document.readyState === "complete") {
      setPageLoaded(true);
      return;
    }
    const onLoad = () => setPageLoaded(true);
    window.addEventListener("load", onLoad, { once: true });
    return () => window.removeEventListener("load", onLoad);
  }, []);

  useEffect(() => {
    if (active) setStarted(true);
  }, [active]);

  useEffect(() => {
    const id = window.setTimeout(() => setNoLoad(true), 3000);
    return () => window.clearTimeout(id);
  }, []);

  const finished = started && !active && progress >= 100;
  const autoReady = pageLoaded && (finished || (!started && noLoad));
  const isReady = ready ?? autoReady;

  const [full, setFull] = useState(false); // the counter reached 100
  const [phase, setPhase] = useState<"loading" | "leaving" | "gone">("loading");
  const [fontsReady, setFontsReady] = useState(false);
  const [minTimeUp, setMinTimeUp] = useState(false);
  const [settled, setSettled] = useState(false);
  const [forced, setForced] = useState(false);

  const complete = forced || (isReady && settled && fontsReady);

  // live values for the animation loop
  const progressRef = useRef(progress);
  const completeRef = useRef(complete);
  const shownRef = useRef(0);

  // elements updated directly (no React re-render per frame)
  const roomRef = useRef<HTMLDivElement>(null);
  const pctRef = useRef<HTMLSpanElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const statusRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    progressRef.current = progress;
    completeRef.current = complete;
  });

  // fonts
  useEffect(() => {
    if (typeof document === "undefined" || !document.fonts) {
      setFontsReady(true);
      return;
    }
    let alive = true;
    document.fonts.ready.then(() => alive && setFontsReady(true));
    return () => {
      alive = false;
    };
  }, []);

  // minimum show time + safety timeout
  useEffect(() => {
    const a = window.setTimeout(() => setMinTimeUp(true), MIN_SHOW_MS);
    const b = window.setTimeout(() => setForced(true), MAX_WAIT_MS);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, []);

  // after the assets are ready, give shadows / lights / screens a moment
  useEffect(() => {
    if (!isReady) return;
    const id = window.setTimeout(() => setSettled(true), SETTLE_MS);
    return () => window.clearTimeout(id);
  }, [isReady]);

  // ease the number toward its target, painting straight into the DOM
  useEffect(() => {
    let raf = 0;
    let lastPct = -1;
    let lastStatus = -1;
    const start = performance.now();

    const paint = (v: number) => {
      // bar: transform only (cheap, no layout)
      if (barRef.current) {
        barRef.current.style.transform = `scaleX(${v / 100})`;
      }

      // number + room build: only when the whole number changes (max 100 times)
      const pct = Math.min(100, Math.round(v));
      if (pct !== lastPct) {
        lastPct = pct;
        if (pctRef.current) {
          pctRef.current.textContent = String(pct).padStart(3, "0");
        }
        const room = roomRef.current;
        if (room) {
          // walls rise with the progress, then the furniture appears
          room.style.setProperty("--p", String(Math.max(0.04, pct / 100)));
          room.dataset.stage = String(
            pct >= 90 ? 3 : pct >= 65 ? 2 : pct >= 35 ? 1 : 0,
          );
        }
      }

      // status text: only when the step changes
      const found = STATUS.findIndex((s) => v < s.upTo);
      const idx = found === -1 ? STATUS.length - 1 : found;
      if (idx !== lastStatus) {
        lastStatus = idx;
        if (statusRef.current) statusRef.current.textContent = STATUS[idx].text;
      }
    };

    const tick = () => {
      const elapsed = performance.now() - start;

      // slow creep so it never looks frozen if assets load in one jump
      const creep = Math.min(85, (elapsed / 6000) * 85);
      const target = completeRef.current
        ? 100
        : Math.max(Math.min(progressRef.current, 92), creep);

      const prev = shownRef.current;
      let next = prev + (target - prev) * 0.07;
      if (Math.abs(target - next) < 0.05) next = target;
      next = Math.max(prev, next);

      if (next !== prev) {
        shownRef.current = next;
        paint(next);
      }

      if (next < 100) {
        raf = requestAnimationFrame(tick);
      } else {
        setFull(true);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // 100% reached and everything ready: enter the room
  useEffect(() => {
    if (phase !== "loading") return;
    if (!(complete && minTimeUp && full)) return;

    const id = window.setTimeout(() => setPhase("leaving"), HOLD_AT_100_MS);
    return () => window.clearTimeout(id);
  }, [complete, minTimeUp, full, phase]);

  // remove from the page after the exit animation
  useEffect(() => {
    if (phase !== "leaving") return;
    const id = window.setTimeout(() => setPhase("gone"), EXIT_MS + 500);
    return () => window.clearTimeout(id);
  }, [phase]);

  if (phase === "gone") return null;

  const leaving = phase === "leaving";

  const hud: CSSProperties = {
    position: "absolute",
    fontFamily: FONT_MONO,
    fontSize: 10,
    letterSpacing: 2,
    color: T.dim,
    textTransform: "uppercase",
    whiteSpace: "nowrap",
  };

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 2000, // above the 3D screens (100) and the phone page (1000)
        overflow: "hidden",
        pointerEvents: leaving ? "none" : "auto",
        fontFamily: FONT_UI,
        color: T.text,
        touchAction: "none",
      }}
    >
      <style>{CSS}</style>

      {/* BACKGROUND (fades away as the camera enters the room) */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: BACKDROP,
          opacity: leaving ? 0 : 1,
          transition: `opacity ${EXIT_MS}ms cubic-bezier(0.65, 0, 0.35, 1) 200ms`,
        }}
      />

      {/* top line */}
      <div
        className="ld-top"
        style={{
          position: "absolute",
          top: "calc(18px + env(safe-area-inset-top, 0px))",
          left: 20,
          right: 20,
          display: "flex",
          justifyContent: "space-between",
          fontFamily: FONT_MONO,
          fontSize: 11,
          letterSpacing: 3,
          color: T.dim,
          opacity: leaving ? 0 : 1,
          transition: "opacity 0.4s ease",
        }}
      >
        <span>
          <span style={{ color: T.blue }}>●</span> ROSHAN ZAMRY
        </span>
        <span className="ld-top-right">SOFTWARE ENGINEER</span>
      </div>

      {/* CENTRE: viewport with the room, then the progress line */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding:
            "calc(44px + env(safe-area-inset-top, 0px)) 20px calc(20px + env(safe-area-inset-bottom, 0px))",
        }}
      >
        {/* viewport frame */}
        <div
          style={{
            position: "relative",
            width: "min(420px, 86vw)",
            height: "min(340px, 52vh)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            opacity: leaving ? 0 : 1,
            transition: "opacity 0.6s ease 0.35s",
          }}
        >
          <span
            className="ld-corner"
            style={corner({
              left: 0,
              top: 0,
              borderLeftWidth: 1,
              borderTopWidth: 1,
            })}
          />
          <span
            className="ld-corner"
            style={corner({
              right: 0,
              top: 0,
              borderRightWidth: 1,
              borderTopWidth: 1,
            })}
          />
          <span
            className="ld-corner"
            style={corner({
              left: 0,
              bottom: 0,
              borderLeftWidth: 1,
              borderBottomWidth: 1,
            })}
          />
          <span
            className="ld-corner"
            style={corner({
              right: 0,
              bottom: 0,
              borderRightWidth: 1,
              borderBottomWidth: 1,
            })}
          />

          <span style={{ ...hud, left: 22, top: 10 }}>Perspective</span>
          <span className="ld-hud-side" style={{ ...hud, right: 22, top: 10 }}>
            FOV 36°
          </span>
          <span
            className="ld-hud-side"
            style={{ ...hud, left: 22, bottom: 10 }}
          >
            cam −4.50 · 2.60 · −3.00
          </span>
          <span style={{ ...hud, right: 22, bottom: 10, color: T.moon }}>
            ● Night
          </span>

          {/* the room: on exit it flies toward you (you "enter" it) */}
          <div
            className="ld-stage"
            style={{
              transform: leaving ? "scale(3.2)" : "scale(1)",
              opacity: leaving ? 0 : 1,
              transition: `transform ${EXIT_MS}ms cubic-bezier(0.7, 0, 0.3, 1), opacity ${EXIT_MS * 0.7}ms ease ${EXIT_MS * 0.3}ms`,
              willChange: "transform",
            }}
          >
            <Room roomRef={roomRef} />
          </div>
        </div>

        {/* progress line */}
        <div
          style={{
            marginTop: "clamp(14px, 3.5vh, 28px)",
            width: "min(420px, 86vw)",
            opacity: leaving ? 0 : 1,
            transition: "opacity 0.4s ease",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "baseline",
              fontFamily: FONT_MONO,
              fontSize: 11,
              letterSpacing: 2.5,
              textTransform: "uppercase",
              color: T.dim,
            }}
          >
            <span ref={statusRef}>{STATUS[0].text}</span>
            <span style={{ color: T.text, fontVariantNumeric: "tabular-nums" }}>
              <span ref={pctRef}>000</span>
              <span style={{ color: T.dim }}> %</span>
            </span>
          </div>
          <div
            style={{
              marginTop: 10,
              height: 1,
              background: T.line,
              overflow: "hidden",
            }}
          >
            <div
              ref={barRef}
              style={{
                width: "100%",
                height: "100%",
                background: T.blue,
                transformOrigin: "left center",
                transform: "scaleX(0)",
                willChange: "transform",
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
