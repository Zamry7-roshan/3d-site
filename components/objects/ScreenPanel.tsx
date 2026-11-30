
"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type SyntheticEvent,
} from "react";
import * as THREE from "three";
import { Html, useCursor } from "@react-three/drei";

export interface ScreenFrame {
  center: THREE.Vector3;
  normal: THREE.Vector3;
  up: THREE.Vector3;
  quaternion: THREE.Quaternion;
  width: number;
  height: number;
  tiltDeg: number;
}

export interface ScreenObjectProps {
  scene: THREE.Object3D;
  focused: boolean;
  onFocus: () => void;
  onFrame?: (frame: ScreenFrame) => void;
}

interface ScreenPanelProps extends ScreenObjectProps {
  match: RegExp;
  pxWidth: number;
  up?: readonly [number, number, number];
  tiltDeg?: number;
  flipFacing?: boolean;
  inset?: number;
  debug?: boolean;
  children: ReactNode;
}

const DISTANCE_FACTOR = 1;
const FIT = 1;

const HIT_PADDING_X = 1.06;
const HIT_PADDING_Y = 1.12;

const stop = (e: SyntheticEvent) => e.stopPropagation();

// =====================================
// FIND SCREEN MESH
// =====================================

function findScreenMesh(
  root: THREE.Object3D,
  match: RegExp
): THREE.Mesh | null {
  let result: THREE.Mesh | null = null;

  root.traverse((obj) => {
    if (result) return;

    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;

    for (
      let current: THREE.Object3D | null = mesh;
      current && current !== root;
      current = current.parent
    ) {
      match.lastIndex = 0;

      if (match.test(current.name)) {
        result = mesh;
        return;
      }
    }

    const materials = Array.isArray(mesh.material)
      ? mesh.material
      : [mesh.material];

    for (const material of materials) {
      match.lastIndex = 0;

      if (match.test(material.name)) {
        result = mesh;
        return;
      }
    }
  });

  if (!result) {
    console.warn("[ScreenPanel] No screen mesh matched:", match);
  }

  return result;
}

// =====================================
// CALCULATE SCREEN FRAME
// =====================================

function getScreenFrame(
  mesh: THREE.Mesh,
  upHint: THREE.Vector3,
  flipFacing: boolean,
  tiltDeg: number
): ScreenFrame {
  mesh.updateWorldMatrix(true, false);

  const geometry = mesh.geometry;
  const position = geometry.getAttribute("position");
  const normalAttribute = geometry.getAttribute("normal");

  if (!position || position.count === 0) {
    throw new Error("Screen mesh has no position vertices.");
  }

  const matrixWorld = mesh.matrixWorld;
  const normalMatrix = new THREE.Matrix3().getNormalMatrix(matrixWorld);

  const vertex = new THREE.Vector3();
  const normalVertex = new THREE.Vector3();

  const center = new THREE.Vector3();
  const normal = new THREE.Vector3();

  const count = position.count;

  // Pass 1: Center and average normal.

  for (let i = 0; i < count; i++) {
    vertex.fromBufferAttribute(position, i);
    vertex.applyMatrix4(matrixWorld);

    center.add(vertex);

    if (normalAttribute) {
      normalVertex
        .fromBufferAttribute(normalAttribute, i)
        .applyNormalMatrix(normalMatrix);

      normal.add(normalVertex);
    }
  }

  center.divideScalar(count);

  if (normalAttribute) {
    normal.normalize();
  } else {
    normal.set(0, 0, 1).transformDirection(matrixWorld);
  }

  if (flipFacing) normal.negate();

  // Establish plane coordinate system.

  const axisA = new THREE.Vector3(
    Math.abs(normal.y) < 0.9 ? 0 : 1,
    Math.abs(normal.y) < 0.9 ? 1 : 0,
    0
  );

  axisA
    .addScaledVector(normal, -axisA.dot(normal))
    .normalize();

  const axisB = new THREE.Vector3()
    .crossVectors(normal, axisA)
    .normalize();

  // Pass 2: Principal axes.

  let sxx = 0;
  let sxy = 0;
  let syy = 0;

  for (let i = 0; i < count; i++) {
    vertex.fromBufferAttribute(position, i);
    vertex.applyMatrix4(matrixWorld);
    vertex.sub(center);

    const x = vertex.dot(axisA);
    const y = vertex.dot(axisB);

    sxx += x * x;
    sxy += x * y;
    syy += y * y;
  }

  const phi = 0.5 * Math.atan2(2 * sxy, sxx - syy);

  const major = axisA
    .clone()
    .multiplyScalar(Math.cos(phi))
    .addScaledVector(axisB, Math.sin(phi))
    .normalize();

  const minor = new THREE.Vector3()
    .crossVectors(normal, major)
    .normalize();

  // Select screen up direction.

  const hint = upHint
    .clone()
    .addScaledVector(normal, -upHint.dot(normal));

  let up = minor.clone();

  if (hint.lengthSq() > 1e-6) {
    const candidates = [
      major,
      major.clone().negate(),
      minor,
      minor.clone().negate(),
    ];

    let bestScore = -Infinity;

    for (const candidate of candidates) {
      const score = candidate.dot(hint);

      if (score > bestScore) {
        bestScore = score;
        up = candidate;
      }
    }
  }

  up.normalize();

  const right = new THREE.Vector3()
    .crossVectors(up, normal)
    .normalize();

  // Pass 3: Screen dimensions.

  let minR = Infinity;
  let maxR = -Infinity;
  let minU = Infinity;
  let maxU = -Infinity;

  for (let i = 0; i < count; i++) {
    vertex.fromBufferAttribute(position, i);
    vertex.applyMatrix4(matrixWorld);
    vertex.sub(center);

    const r = vertex.dot(right);
    const u = vertex.dot(up);

    minR = Math.min(minR, r);
    maxR = Math.max(maxR, r);

    minU = Math.min(minU, u);
    maxU = Math.max(maxU, u);
  }

  center
    .addScaledVector(right, (minR + maxR) * 0.5)
    .addScaledVector(up, (minU + maxU) * 0.5);

  const quaternion = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(right, up, normal)
  );

  return {
    center,
    normal,
    up,
    quaternion,
    width: maxR - minR,
    height: maxU - minU,
    tiltDeg,
  };
}

// =====================================
// SCREEN PANEL
// =====================================

export default function ScreenPanel({
  scene,
  match,
  pxWidth,
  focused,
  onFocus,
  onFrame,
  up = [0, 1, 0],
  tiltDeg = 0,
  flipFacing = false,
  inset = 0.025,
  debug = false,
  children,
}: ScreenPanelProps) {
  const [hovered, setHovered] = useState(false);

  const onFrameRef = useRef(onFrame);

  useEffect(() => {
    onFrameRef.current = onFrame;
  }, [onFrame]);

  const upHint = useMemo(
    () => new THREE.Vector3(...up),
    [up[0], up[1], up[2]]
  );

  // Calculate screen geometry once.

  const frame = useMemo(() => {
    const mesh = findScreenMesh(scene, match);

    if (!mesh) return null;

    return getScreenFrame(mesh, upHint, flipFacing, tiltDeg);
  }, [scene, match, upHint, flipFacing, tiltDeg]);

  useEffect(() => {
    if (frame) {
      onFrameRef.current?.(frame);
    }
  }, [frame]);

  useCursor(hovered && !focused);

  if (!frame) return null;

  const { center, quaternion, width, height } = frame;

  const pxHeight = Math.round((pxWidth * height) / width);

  const uiWidth = width * (1 - 2 * inset);

  const htmlScale =
    (uiWidth * 400) / (pxWidth * DISTANCE_FACTOR) * FIT;

  const lift = width * 0.002;

  return (
    <group position={center} quaternion={quaternion}>

      {/* =================================
          SCREEN CLICK AREA
          ================================= */}

      <mesh
        position={[0, 0, lift * 0.25]}
        onClick={(e) => {
          e.stopPropagation();

          if (!focused) {
            onFocus();
          }
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={() => setHovered(false)}
      >
        <planeGeometry
          args={[
            width * HIT_PADDING_X,
            height * HIT_PADDING_Y,
          ]}
        />

        <meshBasicMaterial
          color="#ffffff"
          transparent
          opacity={hovered && !focused ? 0.06 : 0}
          depthWrite={false}
          toneMapped={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* =================================
          DEBUG SCREEN
          ================================= */}

      {debug && (
        <mesh position={[0, 0, lift * 0.5]}>
          <planeGeometry args={[width, height]} />

          <meshBasicMaterial
            color="#00ffff"
            transparent
            opacity={0.25}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* =================================
          SCREEN UI
          ALWAYS RENDERED
          ================================= */}

      <Html
        transform
        distanceFactor={DISTANCE_FACTOR}
        position={[0, 0, lift]}
        scale={htmlScale}
        pointerEvents={focused ? "auto" : "none"}
        zIndexRange={[100, 0]}
      >
        <div
          onClick={stop}
          onPointerDown={stop}
          onPointerUp={stop}
          style={{
            width: pxWidth,
            height: pxHeight,
            borderRadius: Math.round(pxWidth * 0.015),
            pointerEvents: focused ? "auto" : "none",
          }}
          className="relative overflow-hidden"
        >
          {/* Your Monitor / Laptop / Phone UI */}

          {children}

          {/* Glass effect */}

          <div
            className="pointer-events-none absolute inset-0"
            style={{
              boxShadow: "inset 0 0 70px rgba(0, 0, 0, 0.5)",
              background:
                "linear-gradient(115deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0) 35%)",
            }}
          />
        </div>
      </Html>
    </group>
  );
}
