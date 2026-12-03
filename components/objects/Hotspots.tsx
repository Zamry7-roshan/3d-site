"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useCursor } from "@react-three/drei";
import { useIsMobile } from "../Responsive";

export type HotspotId = "monitor" | "laptop" | "phone" | "radio" | "lamp";

const MARKERS: {
  id: HotspotId;
  object: string;
  lift: number;
}[] = [
  { id: "monitor", object: "monitor", lift: 0.2 },
  { id: "laptop", object: "laptop", lift: 0.16 },
  { id: "phone", object: "phone", lift: 0.22 },
  { id: "radio", object: "RADIO", lift: 0.18 },
  { id: "lamp", object: "lamp", lift: 0.18 },
];

// Appearance settings
const SIZE = 0.15;
const BOB_HEIGHT = 0.012;
const BOB_SPEED = 1.4;
const FADE_SPEED = 5;
const HOVER_SCALE = 1.28;

// DIAMOND SIZE ON SCREEN (in pixels, the glow around it included).
// Same behaviour on phone and computer: the diamond is kept at least this big,
// so it looks and works the same everywhere. Smaller number = smaller diamond.
const MOBILE_MIN_PX = 30; // phones
const DESKTOP_MIN_PX = 40; // computers

// GLOW SETTINGS
// GLOW_BOOST makes the colours brighter than white, which is what makes the
// bloom effect (in DigitalDesk.tsx) light them up. 1 = no extra glow.
const GLOW_BOOST = 1.2; // try 2 (soft) ... 4 (very strong)
const HOVER_GLOW = 0.7; // extra glow while the mouse is over it
const GLOW_PULSE = 0.25; // how much the glow breathes (0 = steady)

let markerTexture: THREE.CanvasTexture | null = null;
let ringTexture: THREE.CanvasTexture | null = null;

// Glowing diamond
function getMarkerTexture(): THREE.CanvasTexture {
  if (markerTexture) return markerTexture;

  const size = 256;
  const canvas = document.createElement("canvas");

  canvas.width = size;
  canvas.height = size;

  const ctx = canvas.getContext("2d")!;

  const center = size / 2;

  // Wide, soft outer halo
  const halo = ctx.createRadialGradient(center, center, 4, center, center, 126);

  halo.addColorStop(0, "rgba(150,185,255,0.55)");
  halo.addColorStop(0.25, "rgba(125,165,255,0.28)");
  halo.addColorStop(0.55, "rgba(110,150,255,0.10)");
  halo.addColorStop(1, "rgba(110,150,255,0)");

  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  // Diamond (filled a little, bright outline, strong blur = glow)
  ctx.save();

  ctx.beginPath();
  ctx.moveTo(center, center - 42);
  ctx.lineTo(center + 28, center);
  ctx.lineTo(center, center + 42);
  ctx.lineTo(center - 28, center);
  ctx.closePath();

  ctx.fillStyle = "rgba(165,195,255,0.16)";
  ctx.fill();

  ctx.shadowColor = "#7fa6ff";
  ctx.shadowBlur = 48;

  ctx.strokeStyle = "rgba(225,236,255,1)";
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // draw the outline twice so the glow is stronger
  ctx.stroke();

  ctx.restore();

  // Bright glowing centre
  ctx.save();

  ctx.beginPath();
  ctx.arc(center, center, 6.5, 0, Math.PI * 2);

  ctx.shadowColor = "#cfe0ff";
  ctx.shadowBlur = 30;
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.fill();

  ctx.restore();

  markerTexture = new THREE.CanvasTexture(canvas);
  markerTexture.colorSpace = THREE.SRGBColorSpace;

  return markerTexture;
}

// Hover ripple texture
function getRingTexture(): THREE.CanvasTexture {
  if (ringTexture) return ringTexture;

  const canvas = document.createElement("canvas");

  canvas.width = 256;
  canvas.height = 256;

  const ctx = canvas.getContext("2d")!;

  ctx.beginPath();
  ctx.arc(128, 128, 100, 0, Math.PI * 2);

  ctx.strokeStyle = "rgba(190,215,255,0.9)";
  ctx.lineWidth = 2.4;
  ctx.shadowColor = "#9bbcff";
  ctx.shadowBlur = 14;
  ctx.stroke();

  ringTexture = new THREE.CanvasTexture(canvas);
  ringTexture.colorSpace = THREE.SRGBColorSpace;

  return ringTexture;
}

// Find the top centre of each object
function findPositions(
  scene: THREE.Object3D,
): Partial<Record<HotspotId, THREE.Vector3>> {
  scene.updateMatrixWorld(true);

  const result: Partial<Record<HotspotId, THREE.Vector3>> = {};

  for (const marker of MARKERS) {
    const object = scene.getObjectByName(marker.object);

    if (!object) {
      console.warn(
        `[Hotspots] No object named "${marker.object}" in the model.`,
      );
      continue;
    }

    const box = new THREE.Box3().setFromObject(object);
    const center = box.getCenter(new THREE.Vector3());

    result[marker.id] = new THREE.Vector3(
      center.x,
      box.max.y + marker.lift,
      center.z,
    );
  }

  return result;
}

function Marker({
  position,
  phase,
  visible,
  minPx,
  onClick,
}: {
  position: THREE.Vector3;
  phase: number;
  visible: boolean;
  minPx: number; // smallest size on screen in pixels (0 = no minimum)
  onClick: () => void;
}) {
  const groupRef = useRef<THREE.Group>(null);

  const spriteRef = useRef<THREE.Sprite>(null);
  const materialRef = useRef<THREE.SpriteMaterial>(null);

  const ringRef = useRef<THREE.Sprite>(null);
  const ringMaterialRef = useRef<THREE.SpriteMaterial>(null);

  const hoverProgress = useRef(0);

  const [hovered, setHovered] = useState(false);

  useCursor(hovered && visible);

  useEffect(() => {
    if (materialRef.current) {
      materialRef.current.map = getMarkerTexture();
      materialRef.current.needsUpdate = true;
    }

    if (ringMaterialRef.current) {
      ringMaterialRef.current.map = getRingTexture();
      ringMaterialRef.current.needsUpdate = true;
    }
  }, []);

  useFrame((state, delta) => {
    const group = groupRef.current;
    const sprite = spriteRef.current;
    const material = materialRef.current;

    const ring = ringRef.current;
    const ringMaterial = ringMaterialRef.current;

    if (!group || !sprite || !material || !ring || !ringMaterial) {
      return;
    }

    // If the diamond faded out while the mouse was on it, forget the hover.
    // (done here, not in an effect, so React does not re-render in a loop)
    if (!visible && hovered) setHovered(false);

    const t = state.clock.elapsedTime;

    // Slow floating motion
    group.position.y =
      position.y + Math.sin(t * BOB_SPEED + phase) * BOB_HEIGHT;

    // Smooth hover transition
    hoverProgress.current = THREE.MathUtils.damp(
      hoverProgress.current,
      hovered && visible ? 1 : 0,
      7,
      delta,
    );

    const hover = hoverProgress.current;

    // Subtle breathing effect
    const breathing = 0.85 + Math.sin(t * 1.8 + phase) * 0.1;

    const targetOpacity = visible ? breathing + hover * (1 - breathing) : 0;

    material.opacity = THREE.MathUtils.damp(
      material.opacity,
      targetOpacity,
      FADE_SPEED,
      delta,
    );

    sprite.visible = material.opacity > 0.015;

    // GLOW: colour brighter than white, pulsing, and stronger on hover
    const pulse = 1 + Math.sin(t * 2.2 + phase) * GLOW_PULSE;
    const glow = GLOW_BOOST * pulse * (1 + hover * HOVER_GLOW);

    material.color.setRGB(glow * 0.9, glow * 0.96, glow);
    ringMaterial.color.setRGB(glow * 0.8, glow * 0.9, glow);

    // Grow the diamond when it would be too small to see / tap.
    // size on screen (px) = SIZE * screen height / (2 * distance * tan(fov / 2))
    let boost = 1;
    if (minPx > 0) {
      const camera = state.camera as THREE.PerspectiveCamera;
      const distance = camera.position.distanceTo(group.position);
      const pixels =
        (SIZE * state.size.height) /
        (2 * distance * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
      boost = THREE.MathUtils.clamp(minPx / pixels, 1, 5);
    }

    // Smooth size transition
    const scale = SIZE * (1 + hover * (HOVER_SCALE - 1)) * boost;

    sprite.scale.set(scale, scale, 1);

    // Expanding hover ripple
    const ripple = (t * 0.65 + phase) % 1;

    const ringScale = SIZE * (0.65 + ripple * 0.8) * boost;

    ring.scale.set(ringScale, ringScale, 1);

    ringMaterial.opacity = hover * (1 - ripple) * 0.6 * material.opacity;

    ring.visible = ringMaterial.opacity > 0.01;
  });

  return (
    <group ref={groupRef} position={[position.x, position.y, position.z]}>
      {/* Hover ripple */}
      <sprite ref={ringRef} renderOrder={19} raycast={() => null}>
        <spriteMaterial
          ref={ringMaterialRef}
          transparent
          opacity={0}
          depthTest={true}
          depthWrite={false}
          toneMapped={false}
          blending={THREE.AdditiveBlending}
        />
      </sprite>

      {/* Main hotspot (additive blending = it adds light instead of covering) */}
      <sprite
        ref={spriteRef}
        renderOrder={20}
        onClick={(e) => {
          if (!visible) return;

          e.stopPropagation();
          onClick();
        }}
        onPointerOver={(e) => {
          if (!visible) return;

          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={() => setHovered(false)}
      >
        <spriteMaterial
          ref={materialRef}
          transparent
          opacity={0}
          depthTest={true}
          depthWrite={false}
          toneMapped={false}
          blending={THREE.AdditiveBlending}
        />
      </sprite>
    </group>
  );
}

export default function Hotspots({
  scene,
  visible,
  onSelect,
}: {
  scene: THREE.Object3D;
  visible: boolean;
  onSelect: (id: HotspotId) => void;
}) {
  const positions = useMemo(() => findPositions(scene), [scene]);
  const mobile = useIsMobile();

  return (
    <>
      {MARKERS.map((marker, i) => {
        const position = positions[marker.id];

        if (!position) return null;

        return (
          <Marker
            key={marker.id}
            position={position}
            phase={i * 1.3}
            visible={visible}
            minPx={mobile ? MOBILE_MIN_PX : DESKTOP_MIN_PX}
            onClick={() => onSelect(marker.id)}
          />
        );
      })}
    </>
  );
}
