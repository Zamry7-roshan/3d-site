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

// How far you may turn the camera while zoomed in (degrees).
const FOCUS_TURN_LEFT_RIGHT = 12;
const FOCUS_TURN_UP_DOWN = 8;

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
const MIN_HORIZONTAL_FOV_DESKTOP = 52; // degrees
const MIN_HORIZONTAL_FOV_MOBILE = 42; // narrower on phones: closer, bigger objects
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
}: {
  focus: ScreenId | null;
  controlsRef: RefObject<OrbitControlsImpl | null>;
  limits: OrbitLimits;
}) {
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
      const dAz = THREE.MathUtils.degToRad(FOCUS_TURN_LEFT_RIGHT);
      const dPolar = THREE.MathUtils.degToRad(FOCUS_TURN_UP_DOWN);

      controls.minAzimuthAngle = az - dAz;
      controls.maxAzimuthAngle = az + dAz;
      controls.minPolarAngle = Math.max(0.01, polar - dPolar);
      controls.maxPolarAngle = Math.min(Math.PI - 0.01, polar + dPolar);

      // zoom in: as before. zoom out: only a little beyond the zoomed view.
      controls.minDistance = Math.min(limits.minDistance, dist);
      controls.maxDistance = dist * FOCUS_ZOOM_OUT;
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
          onClick={onClose}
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

export default function DigitalDesk() {
  const mobile = useIsMobile();
  const limits = useMemo(() => getOrbitLimits(mobile), [mobile]);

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

  const handleFocus = useCallback((id: ScreenId) => setFocus(id), []);
  const handleBlur = useCallback(() => setFocus(null), []);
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
      if (e.key === "Escape") setFocus(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const focused = focus !== null;
  const hasScreens = Object.keys(screens).length > 0;

  // On a phone, the monitor / laptop / phone open as a full-screen page and the
  // 3D camera stays put. (The radio still zooms in 3D, so you can play music.)
  const sheetId: SheetId | null =
    mobile && focus && focus !== "radio" ? focus : null;
  const cameraFocus = sheetId ? null : focus;

  // Where the camera flies to. Memoised so the camera only moves when the focus changes.
  const target = useMemo(() => {
    if (!cameraFocus) return null;
    const frame = screens[cameraFocus];
    if (!frame) return null;

    // zoomed out a little on a computer; a phone goes straight to the radio screen
    const k = mobile ? 1 : (FOCUS_SCALE[cameraFocus] ?? 1);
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
        dpr={mobile ? [1, 1] : [1, 1.25]}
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
          Digital Desk
        </h1>
        <p className="text-sm text-gray-400">Interactive 3D Workspace</p>
      </div>

      {/* BACK BUTTON (when zoomed in; the full-screen page has its own Close) */}
      {focused && !sheetId && (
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

      {/* HINT */}
      {hasScreens && !sheetId && (
        <p
          className="pointer-events-none absolute inset-x-0 px-4 text-center text-sm text-white/70"
          style={{
            bottom: mobile
              ? "calc(env(safe-area-inset-bottom, 0px) + 16px)"
              : "2.2vh",
          }}
        >
          {focused
            ? mobile
              ? "Tap Back to return"
              : "Click outside the screen or press Esc to go back"
            : mobile
              ? "Tap a glowing diamond to explore"
              : "Click the monitor, laptop, phone or radio to explore"}
        </p>
      )}

      {/* FULL-SCREEN PAGE ON A PHONE */}
      {sheetId && <MobileSheet id={sheetId} onClose={handleBlur} />}
    </div>
  );
}
