"use client";

import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type SyntheticEvent,
} from "react";
import * as THREE from "three";
import { Html, useCursor } from "@react-three/drei";

import { LiveClock, CLOCK_LABEL } from "./ScreenClock";
import { HTML_RES, DESK_VIEW_PICTURES, useIsMobile } from "../Responsive";
import ScreenPlane, { type CardData } from "./ScreenPanel";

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
  // optional: how far you may pinch / scroll out while zoomed in (the size
  // that should still fit on screen at the furthest point)
  zoomOut?: { width: number; height: number };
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

// SHARPNESS: the page is drawn RES times bigger and scaled down, so text stays
// crisp when the camera zooms in. 2 = sharp. 1 = off (faster). Try 1.5 if slow.
const RES = HTML_RES;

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
  match: RegExp,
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
  tiltDeg: number,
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
    0,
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
    new THREE.Matrix4().makeBasis(right, up, normal),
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
// - Each project becomes one panel on the monitor.
// - Add more by copying a block.
// - Put screenshots / recordings in  public/projects/  and set  image  or  video:
//     image: "/projects/edi.png"      video: "/projects/edi.mp4"
//   With neither, the panel shows a generated cover.
// - links: buttons shown under the description (GitHub, live site...)
// =====================================

export interface ReadmeSection {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
}

export interface ProjectLink {
  label: string;
  href: string;
}

export interface Project {
  id: string;
  title: string;
  tagline: string;
  caption: string; // small text under the picture / recording
  accent: string; // 6-digit hex, glow colour of the panel
  stack: string[];
  links?: ProjectLink[];
  image?: string;
  video?: string;
  readme: ReadmeSection[];
}

export const PROJECTS: Project[] = [
  {
    id: "zeesh",
    title: "Zeesh",
    tagline:
      "A luxury perfume house told as a 3D story: three fragrances, one trunk.",
    caption:
      "Scroll and the trunk unlocks, the camera dives through the smoke and each bottle rises for its portrait.",
    accent: "#d9b26f",
    stack: ["Next.js", "React Three Fiber", "GSAP"],
    links: [{ label: "Live site", href: "https://zeesh-zamry.vercel.app/" }],
    readme: [
      {
        heading: "What it is",
        paragraphs: [
          "ZEESH is a fragrance brand site built around a single 3D object: an elegant trunk holding three perfumes, Blanc, Ambre and Violette. Instead of a product grid, the page is a scroll-driven story, from the closed trunk to the black-and-gold bag that carries it home.",
        ],
      },
      {
        heading: "What I did",
        bullets: [
          "Built the whole experience in Next.js with React Three Fiber and three.js.",
          "Scroll-driven camera and animation timeline with GSAP: the lid lifts, the camera descends through smoke, and each bottle rises and turns.",
          "Story overlay that follows the timeline, with chapters and the notes of each scent.",
          "Custom glass and label finish on the bottles, plus smoke and dust that shift colour with each perfume.",
          "A full shop: 3D bottle carousel, product page, slide-in cart and checkout.",
          "Real loading progress feeding the preloader, and a switchable colour theme (midnight or mono).",
        ],
      },
    ],
  },
  {
    id: "brocrypt",
    title: "Brocrypt",
    tagline:
      "Brocrypt.com: design, development and optimization for a smooth experience.",
    caption:
      "High-performance websites and web apps built for speed, SEO, analytics, and measurable growth.",
    accent: "#9b8cff",
    stack: ["Design", "Development", "Optimization"],
    links: [{ label: "Visit site", href: "https://brocrypt.com" }],
    readme: [
      {
        heading: "What it is",
        paragraphs: [
          "Brocrypt.com, where I handled the website design, development and optimization.",
        ],
      },
      {
        heading: "What I did",
        bullets: [
          "Focused on a clean UI and functional performance.",
          "Kept the experience smooth for visitors.",
        ],
      },
    ],
  },
  {
    id: "droneleaf",
    title: "DroneLeaf",
    tagline:
      "Operating system for autonomous drone missions, built in the UAE.",
    caption:
      "Showcasing AI-powered drones, autonomous flight control, mission management, and advanced UAV technologies",
    accent: "#34d399",
    stack: ["WordPress", "Elementor", "Web Design"],
    links: [{ label: "Visit site", href: "https://droneleaf.io/" }],
    readme: [
      {
        heading: "What it is",
        paragraphs: [
          "The website for DroneLeaf, covering its AI flight control software, industry solutions and services for drone manufacturers, enterprises and researchers.",
        ],
      },
      {
        heading: "What I did",
        bullets: [
          "Organized a large site into software, solutions and services.",
          "Role-based pathways for manufacturers, enterprise, academia and startups.",
          "Detailed pages for each product and industry use case.",
        ],
      },
    ],
  },
  {
    id: "freezones",
    title: "Company Name",
    tagline:
      "A business directory for UAE free zones, with verified companies and company insights.",
    caption:
      "Yes, the company is really called Company Name. No, I didn't forget to fill in the template.",
    accent: "#5ad1ff",
    stack: ["React", "Next.js", "TypeScript"],
    links: [
      {
        label: "Live site",
        href: "https://spiffy-treacle-b1736c.netlify.app/",
      },
    ],
    readme: [
      {
        heading: "What it is",
        paragraphs: [
          "A business showcase site for browsing companies by UAE free zone, including DMCC, Dubai Media City, d3, Knowledge Park, Production City and Science Park.",
          "And before you ask: Company Name is the actual name of the company. Every placeholder joke has already been made in the meetings.",
        ],
      },
      {
        heading: "What I did",
        bullets: [
          "Responsive layout that works from phone to desktop.",
          "Intuitive navigation so visitors find what they need fast.",
          "A dedicated page for each free zone.",
        ],
      },
    ],
  },
  {
    id: "evoride",
    title: "Evo Ride",
    tagline:
      "Electric mobility platform connecting EV drivers and fleet owners.",
    caption:
      "I designed this platform on Wix Studio to showcase electric vehicles.",
    accent: "#4ade80",
    stack: ["Wix", "Web Design", "Responsive"],
    links: [{ label: "Visit site", href: "https://www.evoride.us/" }],
    readme: [
      {
        heading: "What it is",
        paragraphs: [
          "The website for Evo Ride USA, an electric mobility platform with separate journeys for drivers and fleet owners.",
        ],
      },
      {
        heading: "What I did",
        bullets: [
          "Separate pages for drivers, fleet owners, about, contact and FAQ.",
          "A clear sign-up, onboarding and earning flow.",
          "Sections presenting the driver app and fleet dashboard.",
        ],
      },
    ],
  },
];

// =====================================
// MONITOR SCREEN UI
// A row of panels. Click one and it opens wide, the others fold into slim strips.
// Blue theme, same family as the laptop and phone. Change the colours in T.
// =====================================

const FONT_UI =
  'var(--font-ui), "Space Grotesk", ui-sans-serif, system-ui, sans-serif';
const FONT_MONO =
  'var(--font-mono), "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';

const T = {
  bg: "#060913",
  panel: "#0b1120",
  panelHi: "#101a33",
  line: "#1b2745",
  text: "#e8ecf8",
  dim: "#7b86a3",
  blue: "#6ea8ff",
  cyan: "#5ad1ff",
  violet: "#9b8cff",
};

const ACCENT_GRADIENT = `linear-gradient(135deg, ${T.cyan}, ${T.blue} 50%, ${T.violet})`;

const gradientText: CSSProperties = {
  background: ACCENT_GRADIENT,
  WebkitBackgroundClip: "text",
  backgroundClip: "text",
  color: "transparent",
  WebkitTextFillColor: "transparent",
};

const STRIP_WIDTH = 96; // width of a folded panel (design px)

// PANEL ROW LAYOUT (design px). The panels slide with transform + opacity only
// (no width / layout animation), so the browser never has to re-lay-out or
// repaint the big monitor page while they move. That is what keeps it smooth.
const ROW_PADDING_X = 36; // left / right padding of the monitor page
const PANEL_GAP = 10;
const ROW_WIDTH = PX_WIDTH - ROW_PADDING_X * 2;
const OPEN_WIDTH =
  ROW_WIDTH - (PROJECTS.length - 1) * (STRIP_WIDTH + PANEL_GAP);
const CAP = 22; // rounded corner radius of a panel
const SLIDE = "0.6s cubic-bezier(0.65, 0, 0.35, 1)";

// left edge and width of every panel when panel `active` is open
function panelLayout(active: number, count: number) {
  const out: { x: number; w: number }[] = [];
  let x = 0;
  for (let i = 0; i < count; i++) {
    const w = i === active ? OPEN_WIDTH : STRIP_WIDTH;
    out.push({ x, w });
    x += w + PANEL_GAP;
  }
  return out;
}

const pad = (n: number) => String(n).padStart(2, "0");

export type MonitorMode = "preview" | "story";

function Header({ total }: { total: number }) {
  return (
    <header
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        flexShrink: 0,
        fontFamily: FONT_MONO,
        fontSize: 13,
        letterSpacing: 3,
      }}
    >
      <span style={{ color: T.text }}>
        Work I've Done <span style={{ color: T.blue }}>({pad(total)})</span>
      </span>

      <span style={{ color: T.dim, letterSpacing: 2, fontSize: 12 }}>
        {/* click a panel · ← → to browse */}
      </span>

      <span style={{ color: T.dim, letterSpacing: 1.5 }}>
        <span style={{ color: T.blue }}>●</span> <LiveClock /> · {CLOCK_LABEL}
      </span>
    </header>
  );
}

// Generated cover, used when a project has no image or video yet.
function Cover({ project, width = 470 }: { project: Project; width?: number }) {
  const label = project.title.toUpperCase();
  const size = Math.min(130, Math.floor(width / (label.length * 0.62)));

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        overflow: "hidden",
        borderRadius: 16,
        border: `1px solid ${T.line}`,
        background: `radial-gradient(520px 320px at 15% 0%, ${project.accent}40, transparent 65%), radial-gradient(480px 300px at 100% 100%, ${T.violet}33, transparent 60%), #070b17`,
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage:
            "linear-gradient(rgba(110,168,255,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(110,168,255,0.07) 1px, transparent 1px)",
          backgroundSize: "34px 34px",
        }}
      />

      <span
        style={{
          position: "absolute",
          left: 22,
          top: 18,
          fontFamily: FONT_MONO,
          fontSize: 12,
          letterSpacing: 2,
          color: T.dim,
        }}
      >
        {/* ADD image OR video IN PROJECTS */}
      </span>

      <span
        aria-hidden
        style={{
          position: "absolute",
          left: 20,
          bottom: 6,
          fontFamily: FONT_UI,
          fontSize: size,
          fontWeight: 800,
          lineHeight: 1,
          letterSpacing: -3,
          color: "transparent",
          WebkitTextStroke: `1.5px ${project.accent}88`,
          whiteSpace: "nowrap",
          userSelect: "none",
        }}
      >
        {label}
      </span>
    </div>
  );
}

function Media({ project }: { project: Project }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        minHeight: 0,
      }}
    >
      <div
        style={{
          flex: 1,
          minHeight: 0,
          borderRadius: 16,
          overflow: "hidden",
          background: "#070b17",
          border: `1px solid ${T.line}`,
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
          <Cover project={project} />
        )}
      </div>

      <p
        style={{
          margin: "12px 0 0",
          flexShrink: 0,
          fontFamily: FONT_MONO,
          fontSize: 12,
          lineHeight: 1.6,
          color: T.dim,
          display: "-webkit-box",
          WebkitLineClamp: 2,
          WebkitBoxOrient: "vertical",
          overflow: "hidden",
        }}
      >
        {project.caption}
      </p>
    </div>
  );
}

function StoryBody({ project }: { project: Project }) {
  return (
    <>
      {project.readme.map((section) => (
        <div key={section.heading}>
          <h3
            style={{
              margin: "0 0 10px",
              fontFamily: FONT_MONO,
              fontSize: 12,
              letterSpacing: 3,
              color: T.blue,
              textTransform: "uppercase",
            }}
          >
            {section.heading}
          </h3>

          {section.paragraphs?.map((text, i) => (
            <p
              key={i}
              style={{
                margin: "0 0 12px",
                fontSize: 15.5,
                lineHeight: 1.6,
                color: T.text,
              }}
            >
              {text}
            </p>
          ))}

          {section.bullets?.map((text, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                gap: 12,
                margin: "0 0 10px",
                fontSize: 15.5,
                lineHeight: 1.6,
                color: T.text,
              }}
            >
              <span style={{ color: T.cyan }}>→</span>
              <span>{text}</span>
            </div>
          ))}

          <div style={{ height: 14 }} />
        </div>
      ))}
    </>
  );
}

function Story({ project }: { project: Project }) {
  return (
    <div
      style={{
        height: "100%",
        overflowY: "auto",
        paddingRight: 10,
        scrollbarWidth: "thin",
        scrollbarColor: `${T.line} transparent`,
      }}
    >
      <StoryBody project={project} />
    </div>
  );
}

function ModeToggle({
  mode,
  setMode,
  accent,
}: {
  mode: MonitorMode;
  setMode: (m: MonitorMode) => void;
  accent: string;
}) {
  const options: { id: MonitorMode; label: string }[] = [
    { id: "preview", label: "Preview" },
    { id: "story", label: "Story" },
  ];

  return (
    <div
      style={{
        display: "inline-flex",
        gap: 4,
        padding: 4,
        borderRadius: 999,
        border: `1px solid ${T.line}`,
        background: "rgba(8,12,25,0.7)",
      }}
    >
      {options.map((o) => {
        const on = mode === o.id;
        return (
          <button
            key={o.id}
            type="button"
            onClick={() => setMode(o.id)}
            style={{
              padding: "6px 16px",
              borderRadius: 999,
              border: "none",
              cursor: "pointer",
              fontFamily: FONT_MONO,
              fontSize: 12,
              letterSpacing: 1.5,
              color: on ? "#06101f" : T.dim,
              background: on ? accent : "transparent",
              transition: "background 0.2s ease, color 0.2s ease",
            }}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function LinkButton({ link, accent }: { link: ProjectLink; accent: string }) {
  const [hover, setHover] = useState(false);

  return (
    <a
      href={link.href}
      target="_blank"
      rel="noreferrer"
      onClick={stop}
      onPointerDown={stop}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        padding: "9px 16px",
        borderRadius: 999,
        textDecoration: "none",
        fontFamily: FONT_MONO,
        fontSize: 12.5,
        letterSpacing: 1,
        color: hover ? "#06101f" : T.text,
        background: hover ? accent : "transparent",
        border: `1px solid ${hover ? accent : T.line}`,
        transition:
          "background 0.2s ease, color 0.2s ease, border-color 0.2s ease",
        cursor: "pointer",
      }}
    >
      {link.label} <span>↗</span>
    </a>
  );
}

function ActiveBody({
  project,
  index,
  total,
  mode,
  setMode,
}: {
  project: Project;
  index: number;
  total: number;
  mode: MonitorMode;
  setMode: (m: MonitorMode) => void;
}) {
  const why = project.readme[0]?.paragraphs?.[0];

  return (
    <div
      style={{
        position: "relative",
        width: OPEN_WIDTH, // fixed: the panel slides around it, it never re-lays-out
        height: "100%",
        boxSizing: "border-box",
        display: "grid",
        gridTemplateColumns: "400px 1fr",
        gap: 32,
        padding: "26px 30px",
      }}
    >
      {/* big outlined number behind the text */}
      <span
        aria-hidden
        style={{
          position: "absolute",
          left: 14,
          bottom: -34,
          fontFamily: FONT_UI,
          fontSize: 230,
          fontWeight: 800,
          lineHeight: 1,
          letterSpacing: -8,
          color: "transparent",
          WebkitTextStroke: `1.5px ${project.accent}33`,
          userSelect: "none",
          pointerEvents: "none",
        }}
      >
        {pad(index + 1)}
      </span>

      {/* LEFT: text */}
      <div
        style={{
          position: "relative",
          zIndex: 1,
          display: "flex",
          flexDirection: "column",
          minHeight: 0,
        }}
      >
        <p
          style={{
            margin: 0,
            fontFamily: FONT_MONO,
            fontSize: 12,
            letterSpacing: 3,
            color: T.dim,
          }}
        >
          <span style={{ color: project.accent }}>●</span> {pad(index + 1)} /{" "}
          {pad(total)}
        </p>

        <h2
          style={{
            margin: "14px 0 0",
            fontFamily: FONT_UI,
            fontSize: 54,
            fontWeight: 700,
            lineHeight: 1.02,
            letterSpacing: -1,
            color: "#ffffff",
          }}
        >
          {project.title}
        </h2>

        <p
          style={{
            margin: "12px 0 0",
            fontSize: 19,
            lineHeight: 1.35,
            ...gradientText,
          }}
        >
          {project.tagline}
        </p>

        <div
          style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 20 }}
        >
          {project.stack.map((s) => (
            <span
              key={s}
              style={{
                padding: "5px 11px",
                borderRadius: 9,
                background: T.panelHi,
                border: `1px solid ${T.line}`,
                fontFamily: FONT_MONO,
                fontSize: 12,
                color: T.text,
              }}
            >
              {s}
            </span>
          ))}
        </div>

        {why && (
          <p
            style={{
              margin: "22px 0 0",
              fontSize: 15,
              lineHeight: 1.6,
              color: T.dim,
              display: "-webkit-box",
              WebkitLineClamp: 5,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
          >
            {why}
          </p>
        )}

        {project.links && project.links.length > 0 && (
          <div
            style={{
              display: "flex",
              gap: 10,
              marginTop: "auto",
              paddingTop: 16,
            }}
          >
            {project.links.map((l) => (
              <LinkButton key={l.label} link={l} accent={project.accent} />
            ))}
          </div>
        )}
      </div>

      {/* RIGHT: preview / story */}
      <div
        style={{
          position: "relative",
          zIndex: 1,
          display: "flex",
          flexDirection: "column",
          minHeight: 0,
          minWidth: 0,
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            marginBottom: 14,
          }}
        >
          <ModeToggle mode={mode} setMode={setMode} accent={project.accent} />
        </div>

        <div style={{ flex: 1, minHeight: 0 }}>
          {mode === "preview" ? (
            <Media project={project} />
          ) : (
            <Story project={project} />
          )}
        </div>
      </div>
    </div>
  );
}

function FoldedBody({
  project,
  index,
  hover,
}: {
  project: Project;
  index: number;
  hover: boolean;
}) {
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        bottom: 0,
        width: STRIP_WIDTH,
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "22px 0",
      }}
    >
      <span
        style={{
          fontFamily: FONT_MONO,
          fontSize: 13,
          letterSpacing: 2,
          color: project.accent,
        }}
      >
        {pad(index + 1)}
      </span>

      <span
        style={{
          writingMode: "vertical-rl",
          transform: "rotate(180deg)",
          fontFamily: FONT_UI,
          fontSize: 22,
          fontWeight: 600,
          whiteSpace: "nowrap",
          color: hover ? "#ffffff" : T.dim,
          transition: "color 0.2s ease",
        }}
      >
        {project.title}
      </span>

      <span
        style={{
          width: 8,
          height: 8,
          borderRadius: "50%",
          background: project.accent,
          opacity: hover ? 1 : 0.45,
          transition: "opacity 0.2s ease",
        }}
      />
    </div>
  );
}

function Panel({
  project,
  index,
  total,
  active,
  x,
  w,
  mode,
  setMode,
  onSelect,
}: {
  project: Project;
  index: number;
  total: number;
  active: boolean;
  x: number; // left edge (design px)
  w: number; // visible width (design px)
  mode: MonitorMode;
  setMode: (m: MonitorMode) => void;
  onSelect: () => void;
}) {
  const [hover, setHover] = useState(false);

  const borderColor = active
    ? `${project.accent}66`
    : hover
      ? `${project.accent}44`
      : T.line;
  const fill = active ? T.panel : hover ? T.panelHi : T.panel;
  const edge: CSSProperties = {
    position: "absolute",
    top: 0,
    bottom: 0,
    boxSizing: "border-box",
    background: fill,
    borderStyle: "solid",
    borderColor,
    transition: `transform ${SLIDE}, background 0.3s ease, border-color 0.3s ease`,
    willChange: "transform",
  };

  // The panel is drawn from 3 pieces so its width can change with transforms
  // only: a left cap, a 1px middle stretched with scaleX, and a right cap.
  return (
    <div
      onClick={active ? undefined : onSelect}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        bottom: 0,
        width: 0,
        transform: `translate3d(${x}px, 0, 0)`,
        transition: `transform ${SLIDE}`,
        willChange: "transform",
        cursor: active ? "default" : "pointer",
      }}
    >
      {/* left cap */}
      <div
        style={{
          ...edge,
          left: 0,
          width: CAP,
          borderWidth: "1px 0 1px 1px",
          borderRadius: `${CAP}px 0 0 ${CAP}px`,
        }}
      />
      {/* middle */}
      <div
        style={{
          ...edge,
          left: CAP,
          width: 1,
          borderWidth: "1px 0",
          transformOrigin: "0 0",
          transform: `scaleX(${w - CAP * 2})`,
        }}
      />
      {/* right cap */}
      <div
        style={{
          ...edge,
          left: 0,
          width: CAP,
          borderWidth: "1px 1px 1px 0",
          borderRadius: `0 ${CAP}px ${CAP}px 0`,
          transform: `translate3d(${w - CAP}px, 0, 0)`,
        }}
      />

      {/* accent glow of the open panel (fades, never resizes) */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          top: 1,
          bottom: 1,
          left: 1,
          width: OPEN_WIDTH - 2,
          borderRadius: CAP,
          background: `radial-gradient(760px 440px at 100% 0%, ${project.accent}26, transparent 60%)`,
          opacity: active ? 1 : 0,
          transition: active
            ? "opacity 0.35s ease 0.35s"
            : "opacity 0.15s ease",
          pointerEvents: "none",
          willChange: "opacity",
        }}
      />

      {/* folded strip: number, title, dot */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          opacity: active ? 0 : 1,
          transition: active ? "opacity 0.15s ease" : "opacity 0.3s ease 0.3s",
          pointerEvents: active ? "none" : "auto",
          willChange: "opacity",
        }}
      >
        <FoldedBody project={project} index={index} hover={hover} />
      </div>

      {/* open content: fades in once the panel has slid open */}
      <div
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: 0,
          width: OPEN_WIDTH,
          opacity: active ? 1 : 0,
          visibility: active ? "visible" : "hidden",
          transition: active
            ? "opacity 0.35s ease 0.35s, visibility 0s 0s"
            : "opacity 0.15s ease, visibility 0s 0.15s",
          pointerEvents: active ? "auto" : "none",
          willChange: "opacity",
        }}
      >
        <ActiveBody
          project={project}
          index={index}
          total={total}
          mode={active ? mode : "preview"}
          setMode={setMode}
        />
      </div>
    </div>
  );
}

function MonitorContent({
  active,
  select,
  mode,
  setMode,
}: {
  active: number;
  select: (i: number) => void;
  mode: MonitorMode;
  setMode: (m: MonitorMode) => void;
}) {
  const layout = panelLayout(active, PROJECTS.length);

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        padding: `22px ${ROW_PADDING_X}px 26px`,
        background: `radial-gradient(1000px 520px at 85% -10%, rgba(110,168,255,0.16), transparent 60%), radial-gradient(800px 460px at 0% 110%, rgba(155,140,255,0.10), transparent 60%), ${T.bg}`,
        color: T.text,
        fontFamily: FONT_UI,
        WebkitFontSmoothing: "antialiased",
        overflow: "hidden",
      }}
    >
      <Header total={PROJECTS.length} />

      <div
        style={{
          position: "relative",
          flex: 1,
          minHeight: 0,
          marginTop: 20,
          overflow: "hidden",
        }}
      >
        {PROJECTS.map((p, i) => (
          <Panel
            key={p.id}
            project={p}
            index={i}
            total={PROJECTS.length}
            active={i === active}
            x={layout[i].x}
            w={layout[i].w}
            mode={mode}
            setMode={setMode}
            onSelect={() => select(i)}
          />
        ))}
      </div>
    </div>
  );
}

// =====================================
// MONITOR ON A PHONE
// Full-screen page with the same projects, one tap-to-open card each.
// (Used by DigitalDesk.tsx when the visitor is on a phone.)
// =====================================

function MobileProject({
  project,
  index,
  open,
  onToggle,
}: {
  project: Project;
  index: number;
  open: boolean;
  onToggle: () => void;
}) {
  const [mode, setMode] = useState<MonitorMode>("preview");
  const why = project.readme[0]?.paragraphs?.[0];

  return (
    <div
      style={{
        borderRadius: 20,
        overflow: "hidden",
        border: `1px solid ${open ? `${project.accent}66` : T.line}`,
        background: open
          ? `radial-gradient(420px 260px at 100% 0%, ${project.accent}26, transparent 60%), ${T.panel}`
          : T.panel,
        transition: "border-color 0.3s ease",
      }}
    >
      <button
        type="button"
        onClick={onToggle}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          gap: 14,
          padding: "16px",
          background: "transparent",
          border: "none",
          textAlign: "left",
          color: T.text,
          cursor: "pointer",
        }}
      >
        <span
          style={{
            fontFamily: FONT_MONO,
            fontSize: 13,
            letterSpacing: 2,
            color: project.accent,
          }}
        >
          {pad(index + 1)}
        </span>

        <span style={{ flex: 1, minWidth: 0 }}>
          <span
            style={{
              display: "block",
              fontFamily: FONT_UI,
              fontSize: 21,
              fontWeight: 600,
              color: "#ffffff",
            }}
          >
            {project.title}
          </span>
          {!open && (
            <span
              style={{
                display: "block",
                marginTop: 3,
                fontSize: 13.5,
                lineHeight: 1.4,
                color: T.dim,
              }}
            >
              {project.tagline}
            </span>
          )}
        </span>

        <span
          style={{
            fontSize: 24,
            lineHeight: 1,
            color: T.dim,
            transform: open ? "rotate(45deg)" : "none",
            transition: "transform 0.25s ease",
          }}
        >
          +
        </span>
      </button>

      {open && (
        <div style={{ padding: "0 16px 18px" }}>
          <p
            style={{
              margin: 0,
              fontSize: 17,
              lineHeight: 1.4,
              ...gradientText,
            }}
          >
            {project.tagline}
          </p>

          <div
            style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14 }}
          >
            {project.stack.map((item) => (
              <span
                key={item}
                style={{
                  padding: "5px 11px",
                  borderRadius: 9,
                  background: T.panelHi,
                  border: `1px solid ${T.line}`,
                  fontFamily: FONT_MONO,
                  fontSize: 12,
                  color: T.text,
                }}
              >
                {item}
              </span>
            ))}
          </div>

          <div style={{ margin: "18px 0 14px" }}>
            <ModeToggle mode={mode} setMode={setMode} accent={project.accent} />
          </div>

          {mode === "preview" ? (
            <>
              <div
                style={{
                  aspectRatio: "16 / 10",
                  borderRadius: 14,
                  overflow: "hidden",
                  background: "#070b17",
                  border: `1px solid ${T.line}`,
                }}
              >
                {project.video ? (
                  <video
                    src={project.video}
                    autoPlay
                    muted
                    loop
                    playsInline
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "contain",
                    }}
                  />
                ) : project.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={project.image}
                    alt={project.title}
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "contain",
                    }}
                  />
                ) : (
                  <Cover project={project} width={300} />
                )}
              </div>

              <p
                style={{
                  margin: "10px 0 0",
                  fontFamily: FONT_MONO,
                  fontSize: 12,
                  lineHeight: 1.6,
                  color: T.dim,
                }}
              >
                {project.caption}
              </p>

              {why && (
                <p
                  style={{
                    margin: "16px 0 0",
                    fontSize: 15,
                    lineHeight: 1.6,
                    color: T.text,
                  }}
                >
                  {why}
                </p>
              )}
            </>
          ) : (
            <StoryBody project={project} />
          )}

          {project.links && project.links.length > 0 && (
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 10,
                marginTop: 16,
              }}
            >
              {project.links.map((l) => (
                <LinkButton key={l.label} link={l} accent={project.accent} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function MonitorMobile() {
  const [open, setOpen] = useState(0);

  return (
    <div
      style={{
        minHeight: "100%",
        boxSizing: "border-box",
        padding: "20px 18px calc(40px + env(safe-area-inset-bottom, 0px))",
        background: `radial-gradient(520px 360px at 100% 0%, rgba(110,168,255,0.18), transparent 60%), radial-gradient(420px 320px at 0% 100%, rgba(155,140,255,0.12), transparent 60%), ${T.bg}`,
        color: T.text,
        fontFamily: FONT_UI,
        WebkitFontSmoothing: "antialiased",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          fontFamily: FONT_MONO,
          fontSize: 12,
          letterSpacing: 2.5,
          color: T.dim,
        }}
      >
        <span>
          Work I've Done{" "}
          <span style={{ color: T.blue }}>({pad(PROJECTS.length)})</span>
        </span>
        <span>
          <LiveClock /> · {CLOCK_LABEL}
        </span>
      </div>

      <h1
        style={{
          margin: "20px 0 8px",
          fontSize: 42,
          fontWeight: 700,
          lineHeight: 1.04,
          letterSpacing: -1,
          color: "#ffffff",
        }}
      >
        Things I&apos;ve
        <br />
        <span style={gradientText}>built.</span>
      </h1>
      <p style={{ margin: "0 0 22px", fontSize: 14.5, color: T.dim }}>
        Tap a project to open it.
      </p>

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {PROJECTS.map((p, i) => (
          <MobileProject
            key={p.id}
            project={p}
            index={i}
            open={open === i}
            onToggle={() => setOpen(open === i ? -1 : i)}
          />
        ))}
      </div>
    </div>
  );
}

// =====================================
// MONITOR (screen tracking + click area + HTML overlay)
// =====================================

// PHONE: a flat picture drawn on the monitor inside the 3D scene (see ScreenPanel.tsx).
const MOBILE_CARD: CardData = {
  eyebrow: "Work I've Done",
  badge: `(${String(PROJECTS.length).padStart(2, "0")})`,
  title: ["Selected", "Projects."],
  rows: PROJECTS.map((p) => ({
    text: p.title,
    sub: p.tagline,
    right: p.stack[0],
    color: p.accent,
  })),
};

function Monitor({ scene, focused, onFocus, onFrame }: ScreenObjectProps) {
  const mobile = useIsMobile();
  // Interactive HTML screen: computer only, and (with DESK_VIEW_PICTURES)
  // only while zoomed in, so the diamonds can draw in front of the screens.
  const showHtml = !mobile && (focused || !DESK_VIEW_PICTURES);
  const [hovered, setHovered] = useState(false);

  const onFrameRef = useRef(onFrame);

  useEffect(() => {
    onFrameRef.current = onFrame;
  }, [onFrame]);

  // which project panel is open, and whether it shows the preview or the story
  const [active, setActive] = useState(0);
  const [mode, setMode] = useState<MonitorMode>("preview");

  const select = (i: number) => {
    setActive(i);
    setMode("preview");
  };

  // Go back to the first project shortly after the camera leaves the screen.
  useEffect(() => {
    if (focused) return;

    const id = window.setTimeout(() => {
      setActive(0);
      setMode("preview");
    }, 1800);

    return () => window.clearTimeout(id);
  }, [focused]);

  // Left / right arrow keys browse the projects while zoomed in.
  useEffect(() => {
    if (!focused) return;

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") {
        setActive((i) => Math.min(PROJECTS.length - 1, i + 1));
        setMode("preview");
      }
      if (e.key === "ArrowLeft") {
        setActive((i) => Math.max(0, i - 1));
        setMode("preview");
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focused]);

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
        <planeGeometry args={[width * HIT_PADDING_X, height * HIT_PADDING_Y]} />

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
      {/* At the desk view (and always on a phone) a picture is drawn inside the
          3D scene, so the diamonds show in front of it and it never drifts.
          Zoomed in on a computer, the interactive HTML screen takes over. */}
      {!showHtml ? (
        <ScreenPlane frame={frame} data={MOBILE_CARD} />
      ) : (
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
              <MonitorContent
                active={active}
                select={select}
                mode={mode}
                setMode={setMode}
              />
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
      )}
    </group>
  );
}

export default memo(Monitor);
