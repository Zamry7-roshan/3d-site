"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Environment } from "@react-three/drei";
import {
  EffectComposer,
  Bloom,
  Vignette,
  ToneMapping,
} from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";

import DeskSetup, { type ScreenId } from "./objects/DeskSetup";
import { MonitorMobile, type ScreenFrame } from "./objects/Monitor";
import { LaptopMobile } from "./objects/Laptop";
import { PhoneMobile } from "./objects/Phone";
import LightShafts, { MOON_POSITION, MOON_TARGET } from "./objects/LightShafts";
import CameraRig, {
  HOME_POSITION,
  HOME_TARGET,
  getOrbitLimits,
  type OrbitLimits,
  type OrbitControlsImpl,
} from "./CameraRig";
import { useIsMobile } from "./Responsive";

// =====================================
// ZOOM SETTINGS
// =====================================

// How much of the view each screen fills when you click it (computer only).
// 1 = fills the screen edge to edge, bigger = more zoomed out.
const FOCUS_SCALE: Partial<Record<ScreenId, number>> = {
  monitor: 1.35,
  laptop: 1.35,
  phone: 1.2,
};

// PHONE: how much of the view each screen fills when you tap it.
// (A tall, narrow window fits the object differently, so it has its own numbers.)
const MOBILE_FOCUS_SCALE: Partial<Record<ScreenId, number>> = {
  monitor: 1.3,
  laptop: 1.3,
  phone: 1.15,
};

// PHONE: after the camera has flown to the object, should the full-screen page
// slide up? true = yes (the text on the monitor and laptop is too small to read
// in 3D). false = stay in the 3D view and use the screen directly (the phone
// screen is already big enough, so it works like the radio).
const MOBILE_SHEET: Partial<Record<ScreenId, boolean>> = {
  monitor: true,
  laptop: true,
  phone: true, // the phone screen is a picture in 3D on mobile, so it opens the full page
};

// How long to wait for the camera to arrive before the page slides up (ms).
const SHEET_DELAY_MS = 1250;

// How far you may turn the camera while zoomed in (degrees). Computer.
const FOCUS_TURN_LEFT_RIGHT = 12;
const FOCUS_TURN_UP_DOWN = 8;

// =====================================
// MOBILE-ONLY ROTATION LIMITS (computer is not affected by these)
// =====================================

// PHONE ONLY: left/right turn while zoomed in (degrees). Smaller = tighter.
const MOBILE_FOCUS_TURN_LEFT_RIGHT = 5;

// PHONE ONLY: left/right turn at the desk view, in degrees on each side of the
// centre of the normal limits. null = keep whatever getOrbitLimits() gives.
// Smaller = tighter. Lower it if the camera can swing outside the room.
const MOBILE_DESK_TURN_LEFT_RIGHT: number | null = 20;

// PHONE ONLY: furthest the camera may zoom out at the desk view.
// null = keep whatever getOrbitLimits() gives. If pinching out lets the camera
// leave the room, set a number here (try 7 to 10).
const MOBILE_MAX_DISTANCE: number | null = null;

// How far you may scroll OUT while zoomed in.
// 1.25 = you can zoom out until the camera is 25% further away than the
// zoomed-in view, then it stops. (1.1 = barely, 1.5 = quite a bit.)
// Scrolling out still works, it just has a limit. Going back to the desk
// (click outside / Esc) removes the limit again.
const FOCUS_ZOOM_OUT = 1.25;

// =====================================
// CAMERA FIELD OF VIEW (fits any window shape)
// On a tall, narrow window (a phone held upright) the same view would be cut
// off at the sides. So the camera widens its vertical field of view until the
// horizontal view is at least this wide.
// =====================================

const BASE_FOV = 36; // computer, wide window: unchanged
const MIN_HORIZONTAL_FOV_DESKTOP = 0; // 0 = camera stays at BASE_FOV on every window shape (as before)
const MIN_HORIZONTAL_FOV_MOBILE = 36; // narrower on phones: closer, bigger objects (try 32 to 40)
const MAX_FOV = 80;

// Kept outside the component so the React lint rule allows it.
function applyFov(camera: THREE.PerspectiveCamera, fov: number) {
  camera.fov = fov;
  camera.updateProjectionMatrix();
}

function ResponsiveCamera({ mobile }: { mobile: boolean }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const width = useThree((s) => s.size.width);
  const height = useThree((s) => s.size.height);

  useEffect(() => {
    const aspect = width / height;
    const minHorizontal = THREE.MathUtils.degToRad(
      mobile ? MIN_HORIZONTAL_FOV_MOBILE : MIN_HORIZONTAL_FOV_DESKTOP,
    );

    // vertical fov that gives that horizontal fov at this window shape
    const needed = THREE.MathUtils.radToDeg(
      2 * Math.atan(Math.tan(minHorizontal / 2) / aspect),
    );

    applyFov(
      camera,
      THREE.MathUtils.clamp(Math.max(BASE_FOV, needed), BASE_FOV, MAX_FOV),
    );
  }, [camera, width, height, mobile]);

  return null;
}

// =====================================
// LIMITED ROTATION + ZOOM WHILE ZOOMED IN
// Free while the camera flies in or out, then locked to a small turn and a
// small zoom-out around the zoomed view. Back at the desk, the normal limits return.
// =====================================

function FocusRotationLimit({
  focus,
  controlsRef,
  limits,
  mobile,
  zoomOut,
}: {
  focus: ScreenId | null;
  controlsRef: RefObject<OrbitControlsImpl | null>;
  limits: OrbitLimits;
  mobile: boolean;
  zoomOut?: { width: number; height: number }; // furthest view allowed (optional)
}) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const lastFocus = useRef<ScreenId | null>(null);
  const settled = useRef(true);
  const sawDisabled = useRef(false);
  const waited = useRef(0);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;

    // Focus just changed: free the camera so the fly animation is not clamped.
    if (lastFocus.current !== focus) {
      lastFocus.current = focus;
      settled.current = false;
      sawDisabled.current = false;
      waited.current = 0;

      controls.minAzimuthAngle = -Infinity;
      controls.maxAzimuthAngle = Infinity;
      controls.minPolarAngle = 0;
      controls.maxPolarAngle = Math.PI;

      // distance is free too while the camera flies
      controls.minDistance = 0;
      controls.maxDistance = Infinity;
    }

    if (settled.current) return;

    // CameraRig turns the controls off while it flies, and on again at the end.
    waited.current += delta;
    if (!controls.enabled) {
      sawDisabled.current = true;
      return;
    }
    if (!sawDisabled.current && waited.current < 0.3) return;

    settled.current = true;

    if (focus) {
      const az = controls.getAzimuthalAngle();
      const polar = controls.getPolarAngle();
      const dist = controls.getDistance();

      // phone has its own (tighter) left/right turn
      const dAz = THREE.MathUtils.degToRad(
        mobile ? MOBILE_FOCUS_TURN_LEFT_RIGHT : FOCUS_TURN_LEFT_RIGHT,
      );
      const dPolar = THREE.MathUtils.degToRad(FOCUS_TURN_UP_DOWN);

      controls.minAzimuthAngle = az - dAz;
      controls.maxAzimuthAngle = az + dAz;
      controls.minPolarAngle = Math.max(0.01, polar - dPolar);
      controls.maxPolarAngle = Math.min(Math.PI - 0.01, polar + dPolar);

      // zoom in: as before. zoom out: only a little beyond the zoomed view.
      controls.minDistance = Math.min(limits.minDistance, dist);
      controls.maxDistance = dist * FOCUS_ZOOM_OUT;

      // this object allows zooming out further: until `zoomOut` fits on screen
      if (zoomOut) {
        const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
        const fit = Math.max(
          zoomOut.height / 2 / tanHalf,
          zoomOut.width / 2 / (tanHalf * camera.aspect),
        );
        controls.maxDistance = Math.max(controls.maxDistance, fit);
      }
    } else {
      controls.minAzimuthAngle = limits.minAzimuthAngle;
      controls.maxAzimuthAngle = limits.maxAzimuthAngle;
      controls.minPolarAngle = limits.minPolarAngle;
      controls.maxPolarAngle = limits.maxPolarAngle;
      controls.minDistance = limits.minDistance;
      controls.maxDistance = limits.maxDistance;
    }
  });

  return null;
}

// =====================================
// PHONE: FULL-SCREEN PAGE
// On a phone the screens are far too small to read in 3D, so tapping the
// monitor / laptop / phone slides this page up instead.
// =====================================

type SheetId = "monitor" | "laptop" | "phone";

const SHEET_TITLES: Record<SheetId, string> = {
  monitor: "PROJECTS",
  laptop: "EXPERIENCE",
  phone: "CONTACT",
};

function MobileSheet({ id, onClose }: { id: SheetId; onClose: () => void }) {
  const [shown, setShown] = useState(false);

  // start below the screen, then slide up
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  // slide back down, then tell the parent (the camera flies back to the desk)
  const close = () => {
    setShown(false);
    window.setTimeout(onClose, 350);
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1000, // above the 3D screens (they sit at 100)
        display: "flex",
        flexDirection: "column",
        background: "#060913",
        transform: shown ? "translateY(0)" : "translateY(100%)",
        transition: "transform 0.45s cubic-bezier(0.65, 0, 0.35, 1)",
      }}
    >
      <div
        style={{
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "calc(10px + env(safe-area-inset-top, 0px)) 16px 10px",
          borderBottom: "1px solid #1b2745",
          background: "rgba(6,9,19,0.92)",
        }}
      >
        <span
          style={{
            fontFamily:
              'var(--font-mono), "JetBrains Mono", ui-monospace, Menlo, monospace',
            fontSize: 12,
            letterSpacing: 3,
            color: "#7b86a3",
          }}
        >
          {SHEET_TITLES[id]}
        </span>

        <button
          type="button"
          onClick={close}
          aria-label="Close"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            height: 40,
            padding: "0 16px",
            borderRadius: 999,
            border: "1px solid #1b2745",
            background: "#0d1324",
            color: "#e8ecf8",
            fontFamily:
              'var(--font-ui), "Space Grotesk", ui-sans-serif, system-ui, sans-serif',
            fontSize: 14,
            cursor: "pointer",
          }}
        >
          Close <span style={{ fontSize: 16 }}>✕</span>
        </button>
      </div>

      <div
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          WebkitOverflowScrolling: "touch",
          overscrollBehavior: "contain",
        }}
      >
        {id === "monitor" && <MonitorMobile />}
        {id === "laptop" && <LaptopMobile />}
        {id === "phone" && <PhoneMobile />}
      </div>
    </div>
  );
}

// =====================================
// NAV BAR (bottom of the screen)
// Each item flies the camera to its object, like clicking the object itself.
// Click the active item again to go back to the desk.
// =====================================

const NAV_ITEMS: { id: ScreenId; label: string; short: string }[] = [
  { id: "monitor", label: "Projects", short: "Projects" },
  { id: "laptop", label: "Experience", short: "Work" },
  { id: "phone", label: "Contact", short: "Contact" },
  { id: "radio", label: "Music", short: "Music" },
];

const NAV_MONO =
  'var(--font-mono), "JetBrains Mono", ui-monospace, Menlo, monospace';

function NavBar({
  focus,
  mobile,
  onSelect,
}: {
  focus: ScreenId | null;
  mobile: boolean;
  onSelect: (id: ScreenId) => void;
}) {
  return (
    <nav
      aria-label="Explore the desk"
      style={{
        position: "absolute",
        left: "50%",
        bottom: mobile ? "calc(env(safe-area-inset-bottom, 0px) + 14px)" : 22,
        transform: "translateX(-50%)",
        zIndex: 50, // above the letterbox and the 3D screens' click areas
        display: "flex",
        gap: 4,
        padding: 4,
        maxWidth: "calc(100vw - 24px)",
        borderRadius: 999,
        border: "1px solid rgba(110,168,255,0.22)",
        background: "rgba(5,7,15,0.62)",
        backdropFilter: "blur(10px)",
        WebkitBackdropFilter: "blur(10px)",
        boxShadow: "0 10px 40px rgba(0,0,0,0.45)",
      }}
    >
      {NAV_ITEMS.map((item, i) => {
        const active = focus === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            aria-pressed={active}
            style={{
              display: "flex",
              alignItems: "baseline",
              gap: 6,
              height: mobile ? 38 : 40,
              padding: mobile ? "0 clamp(7px, 2.6vw, 12px)" : "0 18px",
              alignSelf: "center",
              lineHeight: mobile ? "38px" : "40px",
              borderRadius: 999,
              border: "none",
              cursor: "pointer",
              whiteSpace: "nowrap",
              background: active ? "rgba(110,168,255,0.18)" : "transparent",
              color: active ? "#ffffff" : "rgba(232,236,248,0.72)",
              fontFamily: NAV_MONO,
              fontSize: mobile ? "clamp(10px, 2.9vw, 11px)" : 12,
              letterSpacing: mobile ? "clamp(0.5px, 0.3vw, 1.2px)" : 2,
              textTransform: "uppercase",
              transition: "background 0.25s ease, color 0.25s ease",
            }}
          >
            {!mobile && (
              <span
                style={{ color: active ? "#5ad1ff" : "#6ea8ff", fontSize: 10 }}
              >
                {String(i + 1).padStart(2, "0")}
              </span>
            )}
            {mobile ? item.short : item.label}
          </button>
        );
      })}
    </nav>
  );
}

export default function DigitalDesk() {
  const mobile = useIsMobile();

  // Orbit limits. On a phone the left/right turn (and optionally the zoom-out
  // distance) at the desk view can be made tighter. Computer is unchanged.
  const limits = useMemo<OrbitLimits>(() => {
    const base = getOrbitLimits(mobile);
    if (!mobile) return base;

    let result: OrbitLimits = base;

    if (MOBILE_DESK_TURN_LEFT_RIGHT !== null) {
      const lo = base.minAzimuthAngle;
      const hi = base.maxAzimuthAngle;

      if (Number.isFinite(lo) && Number.isFinite(hi)) {
        const half = THREE.MathUtils.degToRad(MOBILE_DESK_TURN_LEFT_RIGHT);
        const mid = (lo + hi) / 2;

        result = {
          ...result,
          minAzimuthAngle: Math.max(lo, mid - half),
          maxAzimuthAngle: Math.min(hi, mid + half),
        };
      }
    }

    if (MOBILE_MAX_DISTANCE !== null) {
      result = {
        ...result,
        maxDistance: Math.min(base.maxDistance, MOBILE_MAX_DISTANCE),
      };
    }

    return result;
  }, [mobile]);

  const [focus, setFocus] = useState<ScreenId | null>(null);
  const [screens, setScreens] = useState<
    Partial<Record<ScreenId, ScreenFrame>>
  >({});
  const controlsRef = useRef<OrbitControlsImpl>(null);

  // The moon shines from outside the window wall into the room
  const sunTarget = useMemo(() => {
    const t = new THREE.Object3D();
    t.position.set(...MOON_TARGET);
    return t;
  }, []);

  // which full-screen page is ready to show (set after the camera has arrived)
  const [readyFor, setReadyFor] = useState<SheetId | null>(null);

  const handleFocus = useCallback((id: ScreenId) => setFocus(id), []);
  const handleBlur = useCallback(() => {
    setFocus(null);
    setReadyFor(null);
  }, []);
  const handleScreen = useCallback(
    (id: ScreenId, frame: ScreenFrame) =>
      setScreens((prev) =>
        prev[id] === frame ? prev : { ...prev, [id]: frame },
      ),
    [],
  );

  // Esc also goes back
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleBlur();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleBlur]);

  const focused = focus !== null;
  const hasScreens = Object.keys(screens).length > 0;

  // On a phone the camera flies to the object, like on a computer. For the
  // monitor and laptop a full-screen page then slides up (see MOBILE_SHEET).
  const cameraFocus = focus;
  const sheetId: SheetId | null =
    mobile && focus && focus !== "radio" && MOBILE_SHEET[focus] ? focus : null;

  // wait for the camera to arrive, then show the page
  useEffect(() => {
    if (!sheetId) return;

    const id = window.setTimeout(() => setReadyFor(sheetId), SHEET_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [sheetId]);

  const showSheet = sheetId !== null && readyFor === sheetId;

  // Where the camera flies to. Memoised so the camera only moves when the focus changes.
  const target = useMemo(() => {
    if (!cameraFocus) return null;
    const frame = screens[cameraFocus];
    if (!frame) return null;

    // how far back the camera stops (own numbers for a phone)
    const k = (mobile ? MOBILE_FOCUS_SCALE : FOCUS_SCALE)[cameraFocus] ?? 1;
    if (k === 1) return frame;

    // pretend the screen is bigger, so the camera stops further away
    return { ...frame, width: frame.width * k, height: frame.height * k };
  }, [cameraFocus, screens, mobile]);

  const shadowSize = mobile ? 1024 : 2048;

  return (
    <div
      className="fixed inset-0 overflow-hidden bg-[#05070f]"
      style={{ overscrollBehavior: "none" }}
      // no right-click menu
      onContextMenu={(e) => e.preventDefault()}
    >
      <Canvas
        shadows="soft"
        camera={{
          position: HOME_POSITION,
          fov: BASE_FOV,
          near: 0.05, // small, so the camera can get close to the radio screen
          far: 100,
        }}
        dpr={mobile ? [1, 1.5] : [1, 1.25]}
        gl={{
          antialias: false,
          alpha: false,
          powerPreference: "high-performance",
          stencil: false,
          depth: true,
          toneMapping: THREE.NoToneMapping,
        }}
        performance={{ min: 0.6, max: 1, debounce: 200 }}
        // PERF: nothing in the scene moves, so the shadow map is drawn only when
        // asked (DeskSetup requests it once after load and when the lamp toggles).
        onCreated={({ gl }) => {
          gl.shadowMap.autoUpdate = false;
        }}
        // Clicking empty space while zoomed in = go back
        onPointerMissed={handleBlur}
      >
        {/* BACKGROUND */}
        <color attach="background" args={["#05070f"]} />

        {/* FIT ANY WINDOW SHAPE (phone upright, tablet, narrow window) */}
        <ResponsiveCamera mobile={mobile} />

        {/* MIDNIGHT BLUE ROOM LIGHT */}
        <ambientLight intensity={0.3} color="#34406e" />
        <hemisphereLight args={["#46589a", "#1b1426", 1]} />

        {/* MOONLIGHT - ONLY THROUGH THE WINDOW
            The walls cast shadows, so the light only gets in through the window opening
            (and the window bars draw shadow stripes on the floor and wall). */}
        <primitive object={sunTarget} />
        <directionalLight
          position={MOON_POSITION}
          target={sunTarget}
          intensity={3.2}
          color="#7f9bff"
          castShadow
          shadow-mapSize-width={shadowSize}
          shadow-mapSize-height={shadowSize}
          shadow-camera-near={0.5}
          shadow-camera-far={35}
          shadow-camera-left={-9}
          shadow-camera-right={9}
          shadow-camera-top={9}
          shadow-camera-bottom={-9}
          shadow-bias={-0.0002}
          shadow-normalBias={0.03}
        />

        {/* INVISIBLE LIGHT BLOCKERS: they draw nothing, they only stop moonlight
            from sneaking in over the top of the walls or around the end of the window wall. */}
        <mesh position={[0.6, 5.07, -2.4]} castShadow>
          <boxGeometry args={[8.4, 0.1, 7.1]} />
          <meshBasicMaterial colorWrite={false} depthWrite={false} />
        </mesh>
        <mesh position={[-8.8, 2.8, -5.975]} castShadow>
          <boxGeometry args={[10.4, 6.4, 0.15]} />
          <meshBasicMaterial colorWrite={false} depthWrite={false} />
        </mesh>

        {/* VISIBLE MOON BEAMS + DUST */}
        <LightShafts />

        {/* VERY FAINT COOL FILL so shadows are not pure black */}
        <directionalLight
          position={[6, 4, -2]}
          intensity={0.12}
          color="#8FA8FF"
        />

        {/* ENVIRONMENT (low, only for reflections) */}
        <Environment preset="night" environmentIntensity={0.15} />

        {/* DESK + ROOM + MONITOR + LAPTOP + PHONE + LAMP */}
        <Suspense fallback={null}>
          <DeskSetup
            focus={focus}
            onFocus={handleFocus}
            onBlur={handleBlur}
            onScreen={handleScreen}
          />
        </Suspense>

        {/* CAMERA: small turn at the desk (wider on a phone), no right-click panning.
            Touch: one finger turns, two fingers pinch to zoom. */}
        <OrbitControls
          ref={controlsRef}
          makeDefault
          minDistance={limits.minDistance}
          maxDistance={limits.maxDistance}
          minAzimuthAngle={limits.minAzimuthAngle}
          maxAzimuthAngle={limits.maxAzimuthAngle}
          minPolarAngle={limits.minPolarAngle}
          maxPolarAngle={limits.maxPolarAngle}
          target={HOME_TARGET}
          enableDamping
          dampingFactor={0.08}
          rotateSpeed={mobile ? 0.5 : 0.7}
          zoomSpeed={0.8}
          enablePan={false}
        />

        {/* must come before CameraRig so it frees the limits before the camera flies */}
        <FocusRotationLimit
          focus={cameraFocus}
          controlsRef={controlsRef}
          limits={limits}
          mobile={mobile}
          zoomOut={cameraFocus ? screens[cameraFocus]?.zoomOut : undefined}
        />
        <CameraRig target={target} controlsRef={controlsRef} limits={limits} />

        {/* LOOK: glow on bright lights, dark edges, filmic colours */}
        <EffectComposer multisampling={0}>
          <Bloom
            intensity={0.9}
            luminanceThreshold={0.9}
            luminanceSmoothing={0.25}
            mipmapBlur
          />
          <Vignette eskil={false} offset={0.25} darkness={0.75} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        </EffectComposer>
      </Canvas>

      {/* CINEMATIC LETTERBOX (computer only: a phone needs every pixel) */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 bg-black"
        style={{
          height: focused && !mobile ? "7vh" : 0,
          transition: "height 1.4s cubic-bezier(0.65, 0, 0.35, 1)",
        }}
      />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 bg-black"
        style={{
          height: focused && !mobile ? "7vh" : 0,
          transition: "height 1.4s cubic-bezier(0.65, 0, 0.35, 1)",
        }}
      />

      {/* TITLE */}
      <div
        className="pointer-events-none absolute text-white"
        style={{
          left: mobile ? 16 : 24,
          top: mobile ? "calc(env(safe-area-inset-top, 0px) + 14px)" : 24,
          opacity: focused ? 0 : 1,
          transition: "opacity 0.6s",
        }}
      >
        <h1 className={mobile ? "text-xl font-bold" : "text-2xl font-bold"}>
          Roshan Zamry
        </h1>
        <p className="text-sm text-gray-400">Software Engineer</p>
      </div>

      {/* BACK BUTTON (when zoomed in; the full-screen page has its own Close) */}
      {focused && !showSheet && (
        <button
          type="button"
          onClick={handleBlur}
          style={{
            position: "absolute",
            left: mobile ? 16 : 24,
            top: mobile
              ? "calc(env(safe-area-inset-top, 0px) + 14px)"
              : "calc(7vh + 16px)",
            zIndex: 40,
            display: "flex",
            alignItems: "center",
            gap: 8,
            height: 40,
            padding: "0 16px",
            borderRadius: 999,
            border: "1px solid rgba(255,255,255,0.2)",
            background: "rgba(5,7,15,0.6)",
            backdropFilter: "blur(8px)",
            WebkitBackdropFilter: "blur(8px)",
            color: "#ffffff",
            fontSize: 14,
            cursor: "pointer",
          }}
        >
          <span style={{ fontSize: 16 }}>←</span> Back
        </button>
      )}

      {/* NAV BAR: jumps the camera straight to an object (computer and phone) */}
      {hasScreens && !showSheet && (
        <NavBar
          focus={focus}
          mobile={mobile}
          onSelect={(id) => (id === focus ? handleBlur() : handleFocus(id))}
        />
      )}

      {/* FULL-SCREEN PAGE ON A PHONE */}
      {showSheet && sheetId && (
        <MobileSheet id={sheetId} onClose={handleBlur} />
      )}
    </div>
  );
}
