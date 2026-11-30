"use client";

import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";

// =====================================
// CONFIG (tweak these to taste)
// =====================================

const LIGHT_COLOR = "#FFB45E";
const SPOT_INTENSITY = 3;     // light cast down onto the desk
const GLOW_INTENSITY = 0.6;   // soft light around the shade
const SPOT_ANGLE = Math.PI / 3;
const SPOT_PENUMBRA = 0.8;
const LIGHT_DROP = 0.55;      // how far below the bulb the cone reaches (target)
const TURN_ON_SPEED = 9;      // higher = faster fade

// How much the glowing parts are boosted when the lamp is on.
const EMISSIVE_BOOST: Record<string, number> = {
  lamp: 5,           // the bulb
  LampWire: 3,       // the filament
  PlafondInnter: 4,  // inside of the shade
};

// =====================================
// HELPERS
// =====================================

/** True if the object is part of the lamp model (use it in click handlers). */
export function isLampObject(obj: THREE.Object3D | null): boolean {
  for (let o = obj; o; o = o.parent) {
    if (o.name === "lamp") return true;
  }
  return false;
}

interface GlowMaterial {
  material: THREE.MeshStandardMaterial;
  boost: number;
}

/** Collect the lamp's glowing materials (bulb, filament, inside of shade). */
function collectGlowMaterials(scene: THREE.Object3D): GlowMaterial[] {
  const root = scene.getObjectByName("lamp");
  if (!root) return [];

  const glow: GlowMaterial[] = [];
  const seen = new Set<THREE.Material>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;

    const materials = Array.isArray(mesh.material)
      ? mesh.material
      : [mesh.material];

    for (const mat of materials) {
      const boost = EMISSIVE_BOOST[mat.name];
      if (boost === undefined || seen.has(mat)) continue;

      seen.add(mat);
      glow.push({ material: mat as THREE.MeshStandardMaterial, boost });
    }
  });

  return glow;
}

/** World-space center of the bulb (falls back to the whole lamp). */
function findBulbPosition(scene: THREE.Object3D): THREE.Vector3 | null {
  const root = scene.getObjectByName("lamp");

  if (!root) {
    console.warn('[Lamp] No object named "lamp" in the model.');
    return null;
  }

  root.updateWorldMatrix(true, true);

  let bulb: THREE.Object3D | null = null;

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (bulb || !mesh.isMesh) return;

    const materials = Array.isArray(mesh.material)
      ? mesh.material
      : [mesh.material];

    if (materials.some((m) => m.name === "lamp")) bulb = mesh;
  });

  return new THREE.Box3()
    .setFromObject(bulb ?? root)
    .getCenter(new THREE.Vector3());
}

// =====================================
// LAMP
// =====================================

export default function Lamp({
  scene,
  on,
}: {
  scene: THREE.Object3D;
  on: boolean;
}) {
  const spotRef = useRef<THREE.SpotLight>(null);
  const glowRef = useRef<THREE.PointLight>(null);
  const materialsRef = useRef<GlowMaterial[] | null>(null);
  const level = useRef(0); // 0 = off, 1 = on (smoothly animated)

  const target = useMemo(() => new THREE.Object3D(), []);
  const position = useMemo(() => findBulbPosition(scene), [scene]);

  useFrame((_, delta) => {
    // Find the glowing materials the first time (kept in a ref).
    if (materialsRef.current === null) {
      materialsRef.current = collectGlowMaterials(scene);
    }

    // Smoothly move toward on/off.
    const goal = on ? 1 : 0;
    level.current +=
      (goal - level.current) * (1 - Math.exp(-delta * TURN_ON_SPEED));

    if (Math.abs(goal - level.current) < 0.001) level.current = goal;

    const l = level.current;

    // Keep the light count constant (no shader recompiles): only change intensity.
    if (spotRef.current) spotRef.current.intensity = SPOT_INTENSITY * l;
    if (glowRef.current) glowRef.current.intensity = GLOW_INTENSITY * l;

    for (const { material, boost } of materialsRef.current) {
      material.emissiveIntensity = l * boost;
    }
  });

  if (!position) return null;

  const { x, y, z } = position;

  return (
    <>
      <primitive object={target} position={[x, y - LIGHT_DROP, z]} />

      <spotLight
        ref={spotRef}
        position={[x, y, z]}
        target={target}
        color={LIGHT_COLOR}
        intensity={0}
        angle={SPOT_ANGLE}
        penumbra={SPOT_PENUMBRA}
        decay={2}
        distance={0}
      />

      <pointLight
        ref={glowRef}
        position={[x, y, z]}
        color={LIGHT_COLOR}
        intensity={0}
        decay={2}
        distance={2}
      />
    </>
  );
}