"use client";

import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type SyntheticEvent,
} from "react";
import * as THREE from "three";
import { Html, useCursor } from "@react-three/drei";
import type { ScreenFrame, ScreenObjectProps } from "./Monitor";

// =====================================
// PHONE SCREEN CONFIG
// =====================================

const MATCH = /HuP8PG_display/i;
const PX_WIDTH = 400;
// Phone lies flat, so (0,1,0) is useless. Its long edge runs along X; pick the end pointing away from the viewer.
const UP_HINT = new THREE.Vector3(1, 0, 0);
const TILT_DEG = 35;
const FLIP_FACING = false;
const INSET = 0;

const DISTANCE_FACTOR = 1;
const FIT = 1;
const HIT_PADDING_X = 1.06;
const HIT_PADDING_Y = 1.12;

const stop = (e: SyntheticEvent) => e.stopPropagation();

// =====================================
// CONTENT DATA
// =====================================

const LINKS = [
  {
    label: "Email",
    href: "mailto:hello@example.com",
  },
  {
    label: "GitHub",
    href: "https://github.com/your-name",
  },
  {
    label: "LinkedIn",
    href: "https://linkedin.com/in/your-name",
  },
];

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
    console.warn("[Phone] No screen mesh matched:", match);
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

  axisA.addScaledVector(normal, -axisA.dot(normal)).normalize();

  const axisB = new THREE.Vector3().crossVectors(normal, axisA).normalize();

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

  const minor = new THREE.Vector3().crossVectors(normal, major).normalize();

  // Select screen up direction.

  const hint = upHint.clone().addScaledVector(normal, -upHint.dot(normal));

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

  const right = new THREE.Vector3().crossVectors(up, normal).normalize();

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
// PHONE SCREEN UI
// =====================================

function ContactLink({ label, href }: { label: string; href: string }) {
  return (
    <a
      href={href}
      target={href.startsWith("mailto:") ? undefined : "_blank"}
      rel="noreferrer"
      onPointerDown={(event) => {
        event.stopPropagation();
      }}
      onClick={(event) => {
        event.stopPropagation();
      }}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        width: "100%",
        boxSizing: "border-box",
        padding: "15px 18px",
        borderRadius: "14px",
        background: "#1b1c24",
        color: "#ffffff",
        textDecoration: "none",
        fontSize: "14px",
        fontWeight: 500,
        transition: "background 0.2s ease",
        cursor: "pointer",
      }}
      onMouseEnter={(event) => {
        event.currentTarget.style.background = "#2a2b36";
      }}
      onMouseLeave={(event) => {
        event.currentTarget.style.background = "#1b1c24";
      }}
    >
      <span>{label}</span>

      <span
        style={{
          color: "#6b7280",
          fontSize: "18px",
        }}
      >
        ↗
      </span>
    </a>
  );
}

function ContactScreen() {
  return (
    <div
      className="flex h-full w-full flex-col overflow-hidden bg-[#0b0c10] p-8 text-white"
      style={{
        boxSizing: "border-box",
        fontFamily: "Arial, sans-serif",
      }}
    >
      {/* TOP LABEL */}
      <p
        style={{
          fontSize: "11px",
          letterSpacing: "4px",
          color: "#60a5fa",
          fontWeight: 600,
        }}
      >
        CONTACT
      </p>

      {/* MAIN TITLE */}
      <h1
        style={{
          marginTop: "16px",
          fontSize: "32px",
          lineHeight: "1.15",
          fontWeight: 700,
          color: "#ffffff",
        }}
      >
        Lets work together
      </h1>

      {/* DESCRIPTION */}
      <p
        style={{
          marginTop: "14px",
          fontSize: "13px",
          lineHeight: "1.6",
          color: "#9ca3af",
        }}
      >
        Open to new projects and collaborations.
      </p>

      {/* CONTACT BUTTONS */}
      <div
        style={{
          marginTop: "auto",
          display: "flex",
          flexDirection: "column",
          gap: "12px",
          width: "100%",
        }}
      >
        {LINKS.map((link) => (
          <ContactLink key={link.label} label={link.label} href={link.href} />
        ))}
      </div>
    </div>
  );
}

// =====================================
// PHONE (screen tracking + click area + HTML overlay)
// =====================================

function Phone({ scene, focused, onFocus, onFrame }: ScreenObjectProps) {
  const [hovered, setHovered] = useState(false);

  const onFrameRef = useRef(onFrame);

  useEffect(() => {
    onFrameRef.current = onFrame;
  }, [onFrame]);


  // Hide the model's default display so it never shows around the edges.
  useEffect(() => {
    const mesh = findScreenMesh(scene, MATCH);
    if (!mesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((m) => {
      const mat = m as THREE.MeshStandardMaterial;
      mat.emissiveMap = null;
      mat.map = null;
      mat.emissive?.set(0x000000);
      mat.color?.set(0x000000);
      mat.needsUpdate = true;
    });
  }, [scene]);

  // Calculate screen geometry once.
  const frame = useMemo(() => {
    const mesh = findScreenMesh(scene, MATCH);
    if (!mesh) return null;

    return getScreenFrame(mesh, UP_HINT, FLIP_FACING, TILT_DEG);
  }, [scene]);

  useEffect(() => {
    if (frame) onFrameRef.current?.(frame);
  }, [frame]);

  useCursor(hovered && !focused);

  if (!frame) return null;

  const { center, quaternion, width, height } = frame;

  const pxHeight = Math.round((PX_WIDTH * height) / width);
  const uiWidth = width * (1 - 2 * INSET);
  const htmlScale = ((uiWidth * 400) / (PX_WIDTH * DISTANCE_FACTOR)) * FIT;
  const lift = width * 0.0005; // tiny offset only for the click plane

  return (
    <group position={center} quaternion={quaternion}>
      {/* SCREEN CLICK AREA */}
      <mesh
        position={[0, 0, lift * 0.25]}
        onClick={(e) => {
          e.stopPropagation();
          if (!focused) onFocus();
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={() => setHovered(false)}
      >
        <planeGeometry
          args={[width * HIT_PADDING_X, height * HIT_PADDING_Y]}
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

      {/* SCREEN UI - ALWAYS RENDERED */}
      <Html
        transform
        distanceFactor={DISTANCE_FACTOR}
        position={[0, 0, 0]}
        scale={htmlScale}
        pointerEvents={focused ? "auto" : "none"}
        zIndexRange={[100, 0]}
      >
        <div
          onClick={stop}
          onPointerDown={stop}
          onPointerUp={stop}
          style={{
            width: PX_WIDTH,
            height: pxHeight,
            borderRadius: Math.round(PX_WIDTH * 0.015),
            pointerEvents: focused ? "auto" : "none",
          }}
          className="relative overflow-hidden"
        >
          <ContactScreen />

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

export default memo(Phone);
