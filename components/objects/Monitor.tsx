"use client";

import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type SyntheticEvent,
} from "react";
import * as THREE from "three";
import { Html, useCursor } from "@react-three/drei";

// =====================================
// TYPES (exported so DigitalDesk / DeskSetup can import from here)
// =====================================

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

// =====================================
// MONITOR SCREEN CONFIG
// =====================================

const MATCH = /ultrawide.*screen/i;
const PX_WIDTH = 1400;
const UP_HINT = new THREE.Vector3(0, 1, 0);
const TILT_DEG = 0;
const FLIP_FACING = false;
const INSET = -0.002; // tiny overscan so no seam shows at the screen edge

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
    console.warn("[Monitor] No screen mesh matched:", match);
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
// SCREEN UI PIECES
// =====================================

function AppWindow({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-[#343447] bg-[#1c1c2b] shadow-lg">
      <div className="flex h-7 shrink-0 items-center justify-between border-b border-white/5 px-3">
        <span className="text-[10px] font-semibold text-gray-300">
          {title}
        </span>
        <div className="flex gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#414157]" />
          <span className="h-2 w-2 rounded-full bg-[#414157]" />
          <span className="h-2 w-2 rounded-full bg-[#414157]" />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-hidden bg-white">
        {children}
      </div>
    </div>
  );
}

const spreadsheetRows = Array.from({ length: 9 }, (_, i) => i);

function EDI() {
  return (
    <div className="flex h-full bg-[#101014] p-2">
      <div className="flex w-[53%] flex-col justify-between rounded bg-[#191921] p-2">
        <div className="text-[8px] text-gray-400">Revenue Overview</div>

        <div className="flex h-3/4 items-end justify-around border-b border-l border-gray-700 px-2">
          {[85, 65, 43, 25, 13].map((height, i) => (
            <div
              key={i}
              style={{ height: `${height}%` }}
              className="w-[12%] rounded-t bg-white"
            />
          ))}
        </div>

        <div className="h-5 rounded bg-black text-center text-[8px] leading-5 text-white">
          View data
        </div>

        <div className="rounded bg-[#0b0b0f] p-2 text-[8px] text-gray-400">
          Ask anything about your data...
        </div>
      </div>

      <div className="flex-1 overflow-hidden bg-white p-1">
        {spreadsheetRows.map((i) => (
          <div
            key={i}
            className="flex h-[10%] border-b border-gray-200 text-[7px] text-gray-700"
          >
            <span className="w-7 border-r text-center">{i + 1}</span>
            <span className="flex-1 px-1">2025-01</span>
            <span className="flex-1 px-1">East</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Resume() {
  return (
    <div className="flex h-full gap-1 bg-[#e9e9e3] p-2">
      <div className="w-[27%] bg-white p-2">
        <div className="mb-3 h-2 w-3/4 rounded bg-gray-300" />
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="mb-2 h-1 rounded bg-gray-200" />
        ))}
      </div>

      <div className="flex-1 bg-white p-3 text-black">
        <div className="mb-2 text-center text-[10px] font-bold">
          YOUR NAME
        </div>
        <div className="mb-3 h-1 bg-gray-400" />
        {["PROFILE", "EXPERIENCE", "EDUCATION", "SKILLS"].map((section) => (
          <div key={section} className="mb-3">
            <div className="mb-1 text-[7px] font-bold">{section}</div>
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="mb-1 h-1 rounded bg-gray-200" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function Bandsy() {
  return (
    <div className="h-full bg-[#f7f7f5] p-2 text-gray-800">
      <div className="mb-3 flex justify-between border-b pb-2 text-[8px] font-bold">
        <span>BANDSY</span>
        <span>HOME　 TESTS　 PRACTICE</span>
      </div>

      <div className="mb-2 text-[9px] font-bold">Reading</div>

      {Array.from({ length: 8 }, (_, i) => (
        <div
          key={i}
          className="flex h-[9%] items-center justify-between border-b border-gray-200 px-1 text-[7px]"
        >
          <span>Reading practice question {i + 1}</span>
          <span className="text-gray-400">0:25</span>
        </div>
      ))}
    </div>
  );
}

function Terminal() {
  return (
    <div className="h-full bg-[#0d0d14] p-3 font-mono text-[10px] leading-[1.8]">
      <p className="text-emerald-300">hamza@desk ~ $ fetch</p>
      <p className="mt-2 text-pink-300">hamza@desk</p>
      <p className="text-gray-300">role AI Engineer</p>
      <p className="text-gray-300">based Karachi, Pakistan</p>
      <p className="text-gray-300">builds RAG, agents, LLM tools</p>
      <p className="text-gray-300">projects 5, click one</p>
      <div className="mt-3 flex gap-1">
        {[
          "bg-pink-400",
          "bg-orange-400",
          "bg-emerald-300",
          "bg-violet-400",
          "bg-white",
        ].map((c, i) => (
          <span key={i} className={`h-2 w-4 ${c}`} />
        ))}
      </div>
      <p className="mt-5 text-emerald-300">hamza@desk ~ $</p>
      <span className="animate-pulse text-white">_</span>
    </div>
  );
}

function Naqsha() {
  return (
    <div className="flex h-full flex-col justify-center bg-[#f4f2ed] px-6">
      <h2 className="text-3xl font-bold leading-tight tracking-tight text-[#171717]">
        Your AI already
        <br />
        started coding.
      </h2>
      <p className="mt-3 text-[10px] text-gray-500">
        Did anyone agree what to build?
      </p>
    </div>
  );
}

function Mentora() {
  return (
    <div className="h-full bg-white p-3 text-gray-900">
      <h3 className="mb-3 text-[12px] font-bold">
        The editor stays locked until your plan holds up.
      </h3>

      <div className="grid h-[75%] grid-cols-2 gap-2">
        <div className="border-r border-gray-200 pr-2">
          {Array.from({ length: 10 }, (_, i) => (
            <div key={i} className="mb-2 h-1 rounded bg-gray-200" />
          ))}
        </div>

        <div>
          <div className="mb-2 h-5 rounded bg-indigo-100" />
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="mb-2 h-1 rounded bg-gray-200" />
          ))}
        </div>
      </div>
    </div>
  );
}

function MonitorContent() {
  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#111019] p-3 text-white">
      {/* TOP BAR */}
      <header className="mb-2 flex h-8 shrink-0 items-center justify-between rounded-lg border border-white/10 bg-[#1b1925] px-3">
        <div className="flex gap-3 text-[9px] text-gray-400">
          <span className="rounded bg-orange-400 px-2 py-1 text-black">
            0 all
          </span>
          <span>1 edi</span>
          <span>2 resumewesume</span>
          <span>3 bandsy</span>
          <span>4 mentora</span>
          <span>5 naqsha</span>
        </div>

        <span className="text-[9px] font-semibold text-gray-300">
          Thu 26 Nov 13:12
        </span>

        <div className="text-[9px] text-gray-400">
          <span className="text-emerald-400">●</span> 2 here · 2,268 visitors
        </div>
      </header>

      {/* APPLICATION WINDOWS */}
      <main className="grid min-h-0 flex-1 grid-cols-3 grid-rows-2 gap-2.5">
        <AppWindow title="EDI">
          <EDI />
        </AppWindow>

        <AppWindow title="ResumeWesume">
          <Resume />
        </AppWindow>

        <AppWindow title="Bandsy">
          <Bandsy />
        </AppWindow>

        <AppWindow title="terminal · ~">
          <Terminal />
        </AppWindow>

        <AppWindow title="Naqsha">
          <Naqsha />
        </AppWindow>

        <AppWindow title="Mentora">
          <Mentora />
        </AppWindow>
      </main>
    </div>
  );
}

// =====================================
// MONITOR (screen tracking + click area + HTML overlay)
// =====================================

function Monitor({ scene, focused, onFocus, onFrame }: ScreenObjectProps) {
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
            borderRadius: 0,
            pointerEvents: focused ? "auto" : "none",
          }}
          className="relative overflow-hidden"
        >
          <MonitorContent />

          {/* Glass effect */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "linear-gradient(115deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0) 35%)",
            }}
          />
        </div>
      </Html>
    </group>
  );
}

export default memo(Monitor);
