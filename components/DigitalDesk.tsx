"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import * as THREE from "three";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Environment } from "@react-three/drei";
import {
  EffectComposer,
  Bloom,
  Vignette,
  ToneMapping,
} from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";

import DeskSetup, { type ScreenId } from "./objects/DeskSetup";
import type { ScreenFrame } from "./objects/Monitor";
import RoomLights from "./objects/RoomLights";
import CameraRig, {
  HOME_POSITION,
  HOME_TARGET,
  ORBIT_LIMITS,
  type OrbitControlsImpl,
} from "./CameraRig";

export default function DigitalDesk() {
  const [focus, setFocus] = useState<ScreenId | null>(null);
  const [screens, setScreens] = useState<
    Partial<Record<ScreenId, ScreenFrame>>
  >({});
  const controlsRef = useRef<OrbitControlsImpl>(null);

  // The sun shines from outside the window wall into the room
  const sunTarget = useMemo(() => {
    const t = new THREE.Object3D();
    t.position.set(2.2, 0.3, -3.5);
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
  const target = focus ? (screens[focus] ?? null) : null;
  const hasScreens = Object.keys(screens).length > 0;

  return (
    <div className="relative h-screen w-full overflow-hidden bg-[#05070f]">
      <Canvas
        shadows="soft"
        camera={{
          position: HOME_POSITION,
          fov: 36,
          near: 0.1,
          far: 100,
        }}
        dpr={[1, 1.25]}
        gl={{
          antialias: false,
          alpha: false,
          powerPreference: "high-performance",
          stencil: false,
          depth: true,
          toneMapping: THREE.NoToneMapping,
        }}
        performance={{ min: 0.6, max: 1, debounce: 200 }}
        // Clicking empty space while zoomed in = go back
        onPointerMissed={handleBlur}
      >
        {/* BACKGROUND */}
        <color attach="background" args={["#05070f"]} />

        {/* MIDNIGHT BLUE ROOM LIGHT */}
        <ambientLight intensity={0.3} color="#34406e" />
        <hemisphereLight args={["#46589a", "#1b1426", 0.4]} />

        {/* MOONLIGHT - ONLY THROUGH THE WINDOW
            The walls cast shadows, so the light only gets in through the window opening. */}
        <primitive object={sunTarget} />
        <directionalLight
          position={[-1.8, 5.3, -12.5]}
          target={sunTarget}
          intensity={2.8}
          color="#7f9bff"
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-near={0.5}
          shadow-camera-far={35}
          shadow-camera-left={-9}
          shadow-camera-right={9}
          shadow-camera-top={9}
          shadow-camera-bottom={-9}
          shadow-bias={-0.0002}
          shadow-normalBias={0.03}
        />

        {/* INVISIBLE ROOF: draws nothing, but stops the moonlight coming in over the top of the walls */}
        <mesh position={[-1.6, 2.95, -2.44]} castShadow>
          <boxGeometry args={[12.8, 0.05, 6.9]} />
          <meshBasicMaterial colorWrite={false} depthWrite={false} />
        </mesh>

        {/* VERY FAINT COOL FILL so shadows are not pure black */}
        <directionalLight
          position={[6, 4, -2]}
          intensity={0.12}
          color="#8FA8FF"
        />

        {/* LED STRIPS + MONITOR GLOW */}
        <RoomLights />

        {/* ENVIRONMENT (low, only for reflections) */}
        <Environment preset="night" environmentIntensity={0.25} />

        {/* DESK + ROOM + MONITOR + LAPTOP + PHONE + LAMP */}
        <Suspense fallback={null}>
          <DeskSetup
            focus={focus}
            onFocus={handleFocus}
            onBlur={handleBlur}
            onScreen={handleScreen}
          />
        </Suspense>

        {/* CAMERA */}
        <OrbitControls
          ref={controlsRef}
          makeDefault
          minDistance={ORBIT_LIMITS.minDistance}
          maxDistance={ORBIT_LIMITS.maxDistance}
          minPolarAngle={ORBIT_LIMITS.minPolarAngle}
          maxPolarAngle={ORBIT_LIMITS.maxPolarAngle}
          target={HOME_TARGET}
          enableDamping
          dampingFactor={0.08}
          rotateSpeed={0.7}
          zoomSpeed={0.8}
          panSpeed={0.7}
          enablePan
        />

        <CameraRig target={target} controlsRef={controlsRef} />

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

      {/* CINEMATIC LETTERBOX */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 bg-black"
        style={{
          height: focused ? "7vh" : 0,
          transition: "height 1.4s cubic-bezier(0.65, 0, 0.35, 1)",
        }}
      />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 bg-black"
        style={{
          height: focused ? "7vh" : 0,
          transition: "height 1.4s cubic-bezier(0.65, 0, 0.35, 1)",
        }}
      />

      {/* TITLE */}
      <div
        className="pointer-events-none absolute left-6 top-6 text-white"
        style={{ opacity: focused ? 0 : 1, transition: "opacity 0.6s" }}
      >
        <h1 className="text-2xl font-bold">Digital Desk</h1>
        <p className="text-sm text-gray-400">Interactive 3D Workspace</p>
      </div>

      {/* HINT */}
      {hasScreens && (
        <p className="pointer-events-none absolute inset-x-0 bottom-[2.2vh] text-center text-sm text-white/70">
          {focused
            ? "Click outside the screen or press Esc to go back"
            : "Click the monitor, laptop or phone to explore"}
        </p>
      )}
    </div>
  );
}
