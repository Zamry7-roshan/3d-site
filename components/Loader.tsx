"use client";

import { memo, useEffect, useRef, useState, type CSSProperties } from "react";
import { useProgress } from "@react-three/drei";

// =====================================
// PAGE LOADER  (components/Loader.tsx)
//
// The 3D scene loads BEHIND this loader. When the model, textures and fonts
// are ready, the two halves slide apart like curtains.
//
// SMOOTHNESS: the counter, bar and status text are updated straight in the DOM
// (no React re-render every frame), the drawing is memoised, only a few light
// animations run, and the bar uses transform only. That leaves the main thread
// free for the 3D model to load.
// =====================================

const MIN_SHOW_MS = 2200; // never flash by faster than this
const SETTLE_MS = 1200; // extra wait after the assets are ready (shadows, light, screens)
const MAX_WAIT_MS = 20000; // safety: never block the site forever
const HOLD_AT_100_MS = 350; // short pause on 100% before opening
const CURTAIN_MS = 1100; // how long the curtains take to open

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
  cyan: "#5ad1ff",
  violet: "#9b8cff",
};

const ACCENT_GRADIENT = `linear-gradient(135deg, ${T.cyan}, ${T.blue} 50%, ${T.violet})`;

const BACKDROP = `radial-gradient(900px 520px at 80% -10%, rgba(110,168,255,0.20), transparent 60%), radial-gradient(700px 460px at 0% 110%, rgba(155,140,255,0.14), transparent 60%), ${T.bg}`;

// the same accent colours as your project panels
const PANEL_COLORS = ["#5ad1ff", "#ff6b4a", "#4ade80", "#34d399", "#9b8cff"];

// steady pseudo-random stars (same on every load)
const rnd = (n: number) => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};
const r2 = (n: number) => Math.round(n * 100) / 100;

// 24 stars; on phones only the first 12 are drawn (see CSS: .ld-star-x)
const STARS = Array.from({ length: 24 }, (_, i) => ({
  left: r2(rnd(i + 1) * 100),
  top: r2(rnd(i + 101) * 100),
  size: r2(1 + rnd(i + 201) * 2),
  delay: r2(rnd(i + 301) * 4),
  dur: r2(2.5 + rnd(i + 401) * 3),
}));

const STATUS = [
  { upTo: 25, text: "Unpacking the desk" },
  { upTo: 55, text: "Hanging the moon" },
  { upTo: 85, text: "Warming up the screens" },
  { upTo: 101, text: "Almost there" },
];

const gradientText: CSSProperties = {
  background: ACCENT_GRADIENT,
  WebkitBackgroundClip: "text",
  backgroundClip: "text",
  color: "transparent",
  WebkitTextFillColor: "transparent",
};

const CSS = `
@keyframes ld-draw { to { stroke-dashoffset: 0; } }
@keyframes ld-pop {
  from { opacity: 0; transform: scaleY(0.15); }
  to   { opacity: 1; transform: scaleY(1); }
}
@keyframes ld-twinkle { 0%, 100% { opacity: 0.12; } 50% { opacity: 0.85; } }

.ld-draw {
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  animation: ld-draw 1s cubic-bezier(0.65, 0, 0.35, 1) forwards;
}
.ld-panel {
  transform-box: fill-box;
  transform-origin: 50% 100%;
  opacity: 0;
  animation: ld-pop 0.5s cubic-bezier(0.65, 0, 0.35, 1) forwards;
}
.ld-star { will-change: opacity; }

/* phones: fewer stars, shorter top line, tighter spacing */
@media (max-width: 767px) {
  .ld-star-x { display: none; }
}
@media (max-width: 520px) {
  .ld-top-right { display: none; }
  .ld-top { justify-content: center !important; }
}

@media (prefers-reduced-motion: reduce) {
  .ld-draw { animation: none; stroke-dashoffset: 0; }
  .ld-panel { animation: none; opacity: 1; }
  .ld-star { animation: none !important; }
}
`;

// ---------- static pieces (memoised: they never re-render) ----------

const Stars = memo(function Stars() {
  return (
    <div
      aria-hidden
      style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
    >
      {STARS.map((s, i) => (
        <span
          key={i}
          className={i >= 12 ? "ld-star ld-star-x" : "ld-star"}
          style={{
            position: "absolute",
            left: `${s.left}%`,
            top: `${s.top}%`,
            width: s.size,
            height: s.size,
            borderRadius: "50%",
            background: "#cfe0ff",
            opacity: 0.2,
            animation: `ld-twinkle ${s.dur}s ease-in-out ${s.delay}s infinite`,
          }}
        />
      ))}
    </div>
  );
});

const Scene = memo(function Scene() {
  return (
    <svg
      viewBox="0 0 280 170"
      aria-hidden
      style={{
        // never taller than 40% of the screen height (phones held sideways)
        width: "min(360px, 78vw, 66vh)",
        height: "auto",
        overflow: "visible",
        flexShrink: 0,
      }}
    >
      <defs>
        <linearGradient id="ld-stroke" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={T.cyan} />
          <stop offset="55%" stopColor={T.blue} />
          <stop offset="100%" stopColor={T.violet} />
        </linearGradient>
        <radialGradient id="ld-moon" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#bcd0ff" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#7f9bff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="ld-lamp" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffd9a0" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#ffb55a" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* static glows (no animation = no repainting) */}
      <circle cx="244" cy="26" r="26" fill="url(#ld-moon)" />
      <circle cx="54" cy="104" r="30" fill="url(#ld-lamp)" />

      {/* moon */}
      <circle
        cx="244"
        cy="26"
        r="9"
        fill="none"
        stroke="url(#ld-stroke)"
        strokeWidth="1.6"
        strokeLinecap="round"
        pathLength={1}
        className="ld-draw"
        style={{ animationDelay: "0.1s" }}
      />

      {/* desk */}
      <path
        d="M8 142 H272"
        fill="none"
        stroke="url(#ld-stroke)"
        strokeWidth="1.6"
        strokeLinecap="round"
        pathLength={1}
        className="ld-draw"
      />

      {/* monitor */}
      <path
        d="M76 36 H204 A6 6 0 0 1 210 42 V96 A6 6 0 0 1 204 102 H76 A6 6 0 0 1 70 96 V42 A6 6 0 0 1 76 36 Z"
        fill="rgba(110,168,255,0.05)"
        stroke="url(#ld-stroke)"
        strokeWidth="1.6"
        strokeLinejoin="round"
        pathLength={1}
        className="ld-draw"
        style={{ animationDelay: "0.2s" }}
      />
      <path
        d="M140 102 V130 M120 130 H160"
        fill="none"
        stroke="url(#ld-stroke)"
        strokeWidth="1.6"
        strokeLinecap="round"
        pathLength={1}
        className="ld-draw"
        style={{ animationDelay: "0.45s" }}
      />

      {/* the project panels on the monitor (2 folded, 1 open, 2 folded) */}
      {[
        { x: 78, w: 9 },
        { x: 91, w: 9 },
        { x: 104, w: 54 },
        { x: 162, w: 9 },
        { x: 175, w: 9 },
      ].map((p, i) => (
        <rect
          key={i}
          x={p.x}
          y={44}
          width={p.w}
          height={50}
          rx={3}
          fill={PANEL_COLORS[i]}
          fillOpacity={0.6}
          className="ld-panel"
          style={{ animationDelay: `${0.8 + i * 0.14}s` }}
        />
      ))}

      {/* laptop */}
      <path
        d="M222 134 V108 A3 3 0 0 1 225 105 H259 A3 3 0 0 1 262 108 V134 Z"
        fill="rgba(155,140,255,0.06)"
        stroke="url(#ld-stroke)"
        strokeWidth="1.6"
        strokeLinejoin="round"
        pathLength={1}
        className="ld-draw"
        style={{ animationDelay: "0.6s" }}
      />
      <path
        d="M216 134 H268 L270 142 H214 Z"
        fill="none"
        stroke="url(#ld-stroke)"
        strokeWidth="1.6"
        strokeLinejoin="round"
        pathLength={1}
        className="ld-draw"
        style={{ animationDelay: "0.75s" }}
      />

      {/* lamp */}
      <path
        d="M24 142 H48 M36 142 L36 114 L54 98"
        fill="none"
        stroke="url(#ld-stroke)"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={1}
        className="ld-draw"
        style={{ animationDelay: "0.4s" }}
      />
      <path
        d="M47 92 L62 100 L56 110 Z"
        fill="rgba(255,217,160,0.35)"
        stroke="#ffd9a0"
        strokeWidth="1.4"
        strokeLinejoin="round"
        pathLength={1}
        className="ld-draw"
        style={{ animationDelay: "0.9s" }}
      />
    </svg>
  );
});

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
  const outlineRef = useRef<HTMLSpanElement>(null);
  const fillRef = useRef<HTMLSpanElement>(null);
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

      // number + fill: only when the whole number changes (max 100 times)
      const pct = Math.min(100, Math.round(v));
      if (pct !== lastPct) {
        lastPct = pct;
        const t = String(pct).padStart(2, "0");
        if (outlineRef.current) outlineRef.current.textContent = t;
        if (fillRef.current) {
          fillRef.current.textContent = t;
          fillRef.current.style.clipPath = `inset(${100 - pct}% 0 0 0)`;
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

  // 100% reached and everything ready: open the curtains
  useEffect(() => {
    if (phase !== "loading") return;
    if (!(complete && minTimeUp && full)) return;

    const id = window.setTimeout(() => setPhase("leaving"), HOLD_AT_100_MS);
    return () => window.clearTimeout(id);
  }, [complete, minTimeUp, full, phase]);

  // remove from the page after the curtains are open
  useEffect(() => {
    if (phase !== "leaving") return;
    const id = window.setTimeout(() => setPhase("gone"), CURTAIN_MS + 500);
    return () => window.clearTimeout(id);
  }, [phase]);

  if (phase === "gone") return null;

  const leaving = phase === "leaving";

  const curtainBase: CSSProperties = {
    position: "absolute",
    left: 0,
    right: 0,
    height: "50.2%",
    background: BACKDROP,
    backgroundSize: "100% 200%",
    transition: `transform ${CURTAIN_MS}ms cubic-bezier(0.65, 0, 0.35, 1) 300ms`,
    willChange: "transform",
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

      {/* CURTAINS */}
      <div
        style={{
          ...curtainBase,
          top: 0,
          backgroundPosition: "top",
          transform: leaving ? "translateY(-101%)" : "translateY(0)",
        }}
      />
      <div
        style={{
          ...curtainBase,
          bottom: 0,
          backgroundPosition: "bottom",
          transform: leaving ? "translateY(101%)" : "translateY(0)",
        }}
      />

      {/* CONTENT (fades out just before the curtains open) */}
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
          opacity: leaving ? 0 : 1,
          transition: "opacity 0.45s ease",
        }}
      >
        <Stars />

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
          }}
        >
          <span>
            <span style={{ color: T.blue }}>●</span> ROSHAN ZAMRY
          </span>
          <span className="ld-top-right">FRONTEND DEVELOPER</span>
        </div>

        {/* the little desk drawing itself */}
        <Scene />

        {/* big percentage: outlined, filling up from the bottom */}
        <div
          style={{
            position: "relative",
            marginTop: "clamp(10px, 3vh, 26px)",
            fontFamily: FONT_UI,
            fontSize: "clamp(52px, min(18vw, 15vh), 128px)",
            fontWeight: 800,
            lineHeight: 1,
            letterSpacing: -4,
            fontVariantNumeric: "tabular-nums",
            userSelect: "none",
          }}
        >
          <span
            ref={outlineRef}
            style={{
              color: "transparent",
              WebkitTextStroke: "1.5px rgba(110,168,255,0.5)",
            }}
          >
            00
          </span>
          <span
            ref={fillRef}
            aria-hidden
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              ...gradientText,
              clipPath: "inset(100% 0 0 0)",
            }}
          >
            00
          </span>
          <span
            style={{
              position: "absolute",
              left: "100%",
              top: "0.18em",
              marginLeft: 6,
              fontFamily: FONT_MONO,
              fontSize: 14,
              fontWeight: 400,
              letterSpacing: 1,
              color: T.dim,
            }}
          >
            %
          </span>
        </div>

        {/* progress bar (scaleX only: no layout, no repaint) */}
        <div
          style={{
            marginTop: "clamp(12px, 3vh, 22px)",
            width: "min(320px, 72vw)",
            height: 2,
            borderRadius: 2,
            background: T.line,
            overflow: "hidden",
          }}
        >
          <div
            ref={barRef}
            style={{
              width: "100%",
              height: "100%",
              background: ACCENT_GRADIENT,
              transformOrigin: "left center",
              transform: "scaleX(0)",
              willChange: "transform",
            }}
          />
        </div>

        {/* status */}
        <p
          style={{
            margin: "clamp(10px, 2.5vh, 16px) 0 0",
            fontFamily: FONT_MONO,
            fontSize: 11,
            letterSpacing: 2.5,
            textTransform: "uppercase",
            color: T.dim,
            textAlign: "center",
          }}
        >
          <span ref={statusRef}>Unpacking the desk</span> ▍
        </p>
      </div>
    </div>
  );
}
