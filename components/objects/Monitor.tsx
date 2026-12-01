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

import { LiveClock, CLOCK_LABEL } from "./ScreenClock";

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

// The screen UI is designed on a canvas this many CSS pixels wide.
// (Text sizes in MonitorUI.tsx are in these pixels: 15px is easy to read.)
const PX_WIDTH = 1500;

// SHARPNESS vs SPEED: the page is drawn RES times bigger and scaled down.
// The monitor is very wide, so 1.5 keeps it smooth. 2 = sharper, 1 = fastest.
const RES = 1.5;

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
// YOUR PROJECTS  (edit this list to add your own)
// - The monitor tabs, the "all" grid and the project pages are built from it.
// - EDI uses the text from your 2D site. The others are placeholders.
// - Put screenshots / recordings in  public/projects/  and set  image  or  video:
//     image: "/projects/edi.png"      video: "/projects/edi.mp4"
// =====================================

export interface ReadmeSection {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
}

export interface Project {
  id: string; // used for the tab and the terminal path (~/projects/<id>)
  tab: string; // short name in the tab bar
  title: string; // big title on the project page
  tagline: string;
  caption: string; // small text under the picture / recording
  accent: string; // 6-digit hex, used for the glow on the card
  image?: string;
  video?: string;
  readme: ReadmeSection[];
}

export const PROJECTS: Project[] = [
  {
    id: "edi",
    tab: "edi",
    title: "EDI",
    tagline: "An AI spreadsheet that runs on your own machine.",
    caption:
      "In the recording: a sales sheet loaded, revenue charted by product, questions about the top seller and revenue by month, then a formula written from a plain English description.",
    accent: "#f1a45f",
    // video: "/projects/edi.mp4",
    readme: [
      {
        heading: "Why I built it",
        paragraphs: [
          "Two years as an analyst meant two years in Excel, the worst software known to mankind. A billion dollar company, by the way. I lost work countless times because autosave was on holiday, stared at the screen while simple macros ran, and watched big datasets lock the whole thing up.",
          "I couldn't just throw the file at an AI tool either. Company policy: you don't paste client data into a website. Fair enough. So I went all local and built something for myself. It started as EDIMA, Excel Doesn't Interest Me Anymore. The idea: my data, my model, my machine.",
          "I thought it was my magnum opus. Things have changed since, so it's open source now. Go nuts.",
        ],
      },
      {
        heading: "What it does",
        bullets: [
          "Ask a CSV or Excel file things in plain English: filter it, clean it, chart it, write formulas for it.",
          "No sign-up and no API key. Clone it, point it at a model, and the whole thing runs on localhost.",
          "You pick the model: Ollama by default, or LM Studio, vLLM, OpenRouter, Claude, OpenAI, Gemini or Groq.",
        ],
      },
      {
        heading: "How it's built",
        bullets: [
          "Two modes. A simple question compiles to one SQL query; a complex one goes to a LangChain ReAct agent that queries and refines over several turns.",
          "The FastAPI backend is stateless: every request rebuilds an in-memory SQLite database from the stored sheet, cached on a hash of the rows.",
          // add the rest of your README here
        ],
      },
    ],
  },
  {
    id: "resumewesume",
    tab: "resumewesume",
    title: "ResumeWesume",
    tagline: "Add a one-line description here.",
    caption: "Add a sentence about what the picture or recording shows.",
    accent: "#f27fa8",
    readme: [
      {
        heading: "Why I built it",
        paragraphs: ["Write why you built this project."],
      },
      {
        heading: "What it does",
        bullets: ["First feature.", "Second feature."],
      },
    ],
  },
  {
    id: "bandsy",
    tab: "bandsy",
    title: "Bandsy",
    tagline: "Add a one-line description here.",
    caption: "Add a sentence about what the picture or recording shows.",
    accent: "#6fe3b5",
    readme: [
      {
        heading: "Why I built it",
        paragraphs: ["Write why you built this project."],
      },
      {
        heading: "What it does",
        bullets: ["First feature.", "Second feature."],
      },
    ],
  },
  {
    id: "mentora",
    tab: "mentora",
    title: "Mentora",
    tagline: "The editor stays locked until your plan holds up.",
    caption: "Add a sentence about what the picture or recording shows.",
    accent: "#9b8cff",
    readme: [
      {
        heading: "Why I built it",
        paragraphs: ["Write why you built this project."],
      },
      {
        heading: "What it does",
        bullets: ["First feature.", "Second feature."],
      },
    ],
  },
  {
    id: "naqsha",
    tab: "naqsha",
    title: "Naqsha",
    tagline: "Your AI already started coding. Did anyone agree what to build?",
    caption: "Add a sentence about what the picture or recording shows.",
    accent: "#f1a45f",
    readme: [
      {
        heading: "Why I built it",
        paragraphs: ["Write why you built this project."],
      },
      {
        heading: "What it does",
        bullets: ["First feature.", "Second feature."],
      },
    ],
  },
];

// =====================================
// MONITOR SCREEN UI
// A "signal chain": one glowing diamond per project (the same diamond as the
// hotspots) along a line. Pick one and its page opens underneath.
// Colours come from the hotspot glow. Nothing here animates, so it stays light.
// =====================================

const FONT_UI =
  'var(--font-ui), "Space Grotesk", ui-sans-serif, system-ui, sans-serif';
const FONT_MONO =
  'var(--font-mono), "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';

const H = {
  bg: "#05070f",
  panel: "#0a1020",
  line: "rgba(127,166,255,0.22)",
  ink: "#e1ecff", // diamond outline
  soft: "#cfe0ff", // diamond centre glow
  mid: "#9bbcff", // ripple ring
  glow: "#7fa6ff", // main hotspot glow
  dim: "#6f7fa6",
};

const VISITORS = "1 here · 2,431 visitors"; // replace with your real counter later
const PAD = 28;

// the hotspot diamond, as a tiny SVG
function Diamond({
  size,
  active = false,
  fillOnly = false,
}: {
  size: number;
  active?: boolean;
  fillOnly?: boolean;
}) {
  const c = size / 2;
  const w = size * 0.34;
  const h = size * 0.5;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      aria-hidden
      style={{ display: "block", flexShrink: 0 }}
    >
      {active && <circle cx={c} cy={c} r={c} fill="rgba(127,166,255,0.2)" />}
      <polygon
        points={`${c},${c - h} ${c + w},${c} ${c},${c + h} ${c - w},${c}`}
        fill={active || fillOnly ? "rgba(165,195,255,0.38)" : "none"}
        stroke={active || fillOnly ? H.ink : H.dim}
        strokeWidth={size > 20 ? 1.8 : 1.2}
        strokeLinejoin="round"
      />
      {active && <circle cx={c} cy={c} r={size * 0.06} fill="#ffffff" />}
    </svg>
  );
}

// =====================================
// TOP BAR
// =====================================

function TopBar({ project }: { project: Project }) {
  return (
    <header
      style={{
        height: 24,
        flexShrink: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        fontFamily: FONT_MONO,
        fontSize: 13,
        letterSpacing: 1.5,
        color: H.dim,
      }}
    >
      <span>
        projects <span style={{ color: H.line }}>/</span>{" "}
        <span style={{ color: H.soft }}>{project.id}</span>
      </span>

      <LiveClock
        style={{
          color: H.ink,
          fontFamily: FONT_UI,
          fontSize: 15,
          fontWeight: 600,
          letterSpacing: 0,
        }}
      />

      <span style={{ letterSpacing: 1 }}>
        <span style={{ color: H.glow }}>◆</span> {VISITORS} · {CLOCK_LABEL}
      </span>
    </header>
  );
}

// =====================================
// DIAMOND RAIL (project picker)
// =====================================

function Rail({
  openId,
  onSelect,
}: {
  openId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <nav
      style={{
        position: "relative",
        flexShrink: 0,
        display: "flex",
        justifyContent: "space-between",
        padding: "0 56px",
      }}
    >
      {/* the line the diamonds sit on */}
      <span
        aria-hidden
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 21,
          height: 1,
          background: `linear-gradient(90deg, transparent, ${H.line} 12%, ${H.line} 88%, transparent)`,
        }}
      />

      {PROJECTS.map((p) => {
        const active = p.id === openId;
        return (
          <button
            key={p.id}
            type="button"
            onClick={() => onSelect(p.id)}
            style={{
              position: "relative",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 6,
              padding: 0,
              border: "none",
              background: "none",
              cursor: "pointer",
            }}
          >
            <span style={{ background: H.bg, padding: "0 16px" }}>
              <Diamond size={44} active={active} />
            </span>
            <span
              style={{
                fontFamily: FONT_MONO,
                fontSize: 13,
                letterSpacing: 1,
                color: active ? H.ink : H.dim,
              }}
            >
              {p.tab}
            </span>
          </button>
        );
      })}
    </nav>
  );
}

// =====================================
// PROJECT PAGE
// =====================================

function Media({ project }: { project: Project }) {
  return (
    <div
      style={{
        position: "relative",
        flex: 1,
        minHeight: 0,
        overflow: "hidden",
        borderRadius: 14,
        background: "#03050b",
        border: `1px solid ${H.line}`,
      }}
    >
      {project.video ? (
        <video
          src={project.video}
          autoPlay
          muted
          loop
          playsInline
          style={{ width: "100%", height: "100%", objectFit: "contain" }}
        />
      ) : project.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={project.image}
          alt={project.title}
          style={{ width: "100%", height: "100%", objectFit: "contain" }}
        />
      ) : (
        <div
          style={{
            height: "100%",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            textAlign: "center",
            color: H.dim,
          }}
        >
          <Diamond size={44} />
          <p style={{ margin: 0, fontFamily: FONT_UI, fontSize: 16 }}>
            Add a screenshot or recording
          </p>
          <p style={{ margin: 0, fontFamily: FONT_MONO, fontSize: 12 }}>
            set image or video for &quot;{project.id}&quot; in PROJECTS
          </p>
        </div>
      )}
    </div>
  );
}

function Readme({ project }: { project: Project }) {
  return (
    <div
      style={{
        height: "100%",
        boxSizing: "border-box",
        overflowY: "auto",
        padding: "24px 28px",
        scrollbarWidth: "thin",
        scrollbarColor: `${H.line} transparent`,
      }}
    >
      {project.readme.map((section, i) => (
        <div key={section.heading} style={{ marginTop: i === 0 ? 0 : 22 }}>
          <h3
            style={{
              margin: "0 0 10px",
              display: "flex",
              alignItems: "center",
              gap: 10,
              fontFamily: FONT_MONO,
              fontSize: 12.5,
              fontWeight: 500,
              letterSpacing: 1.5,
              color: H.mid,
            }}
          >
            <Diamond size={14} fillOnly />
            {section.heading}
          </h3>

          {section.paragraphs?.map((text, j) => (
            <p
              key={j}
              style={{
                margin: "0 0 12px",
                fontFamily: FONT_UI,
                fontSize: 15,
                lineHeight: 1.65,
                color: H.ink,
              }}
            >
              {text}
            </p>
          ))}

          {section.bullets?.map((text, j) => (
            <div
              key={j}
              style={{
                display: "flex",
                gap: 12,
                margin: "0 0 9px",
                fontFamily: FONT_UI,
                fontSize: 15,
                lineHeight: 1.65,
                color: H.ink,
              }}
            >
              <span
                style={{
                  width: 6,
                  height: 6,
                  marginTop: 10,
                  flexShrink: 0,
                  background: H.glow,
                  transform: "rotate(45deg)",
                }}
              />
              <span>{text}</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function ProjectPage({ project }: { project: Project }) {
  return (
    <div
      style={{
        flex: 1,
        minHeight: 0,
        display: "grid",
        gridTemplateColumns: "1.2fr 1fr",
        gap: 14,
      }}
    >
      <div
        style={{
          minWidth: 0,
          minHeight: 0,
          display: "flex",
          flexDirection: "column",
          gap: 10,
        }}
      >
        <h1
          style={{
            margin: 0,
            flexShrink: 0,
            fontFamily: FONT_UI,
            fontSize: 48,
            fontWeight: 700,
            lineHeight: 1,
            letterSpacing: -1,
            color: "#ffffff",
          }}
        >
          {project.title}
        </h1>

        <p
          style={{
            margin: 0,
            flexShrink: 0,
            fontFamily: FONT_UI,
            fontSize: 18,
            color: H.mid,
          }}
        >
          {project.tagline}
        </p>

        <Media project={project} />

        <p
          style={{
            margin: 0,
            flexShrink: 0,
            fontFamily: FONT_MONO,
            fontSize: 12,
            lineHeight: 1.6,
            color: H.dim,
          }}
        >
          {project.caption}
        </p>
      </div>

      <div
        style={{
          position: "relative",
          minHeight: 0,
          overflow: "hidden",
          borderRadius: 16,
          background: H.panel,
          border: `1px solid ${H.line}`,
        }}
      >
        {/* big faint diamond behind the text */}
        <span
          aria-hidden
          style={{
            position: "absolute",
            right: -30,
            bottom: -50,
            opacity: 0.1,
            pointerEvents: "none",
          }}
        >
          <Diamond size={300} />
        </span>

        <div style={{ position: "relative", height: "100%" }}>
          <Readme project={project} />
        </div>
      </div>
    </div>
  );
}

// =====================================
// MONITOR DESKTOP
// =====================================

function MonitorContent() {
  const [openId, setOpenId] = useState<string>(PROJECTS[0].id);
  const active = PROJECTS.find((p) => p.id === openId) ?? PROJECTS[0];

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        gap: 10,
        padding: `14px ${PAD}px 18px`,
        background: `radial-gradient(900px 420px at 85% -15%, rgba(127,166,255,0.18), transparent 60%), ${H.bg}`,
        color: H.ink,
        fontFamily: FONT_UI,
        WebkitFontSmoothing: "antialiased",
        overflow: "hidden",
      }}
    >
      <TopBar project={active} />
      <Rail openId={openId} onSelect={setOpenId} />
      <ProjectPage project={active} />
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

  // size of the screen UI in design pixels
  const pxHeight = Math.round((PX_WIDTH * height) / width);

  // real DOM size (RES times bigger, scaled back down below)
  const domWidth = PX_WIDTH * RES;
  const domHeight = pxHeight * RES;

  const uiWidth = width * (1 - 2 * INSET);
  const htmlScale = ((uiWidth * 400) / (domWidth * DISTANCE_FACTOR)) * FIT;
  const lift = width * 0.0005; // tiny offset only for the click plane

  return (
    <group position={center} quaternion={quaternion}>
      {/* SCREEN CLICK AREA (zooms in when you click the monitor) */}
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

      {/* SCREEN UI - ALWAYS RENDERED, CLICKABLE WHEN ZOOMED IN */}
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
          onWheel={stop} // scrolling the README must not zoom the 3D camera
          style={{
            width: domWidth,
            height: domHeight,
            borderRadius: 0,
            pointerEvents: focused ? "auto" : "none",
          }}
          className="relative overflow-hidden"
        >
          <div style={{ width: PX_WIDTH, height: pxHeight, zoom: RES }}>
            <MonitorContent />
          </div>

          {/* Glass effect */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "linear-gradient(115deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0) 35%)",
            }}
          />
        </div>
      </Html>
    </group>
  );
}

export default memo(Monitor);