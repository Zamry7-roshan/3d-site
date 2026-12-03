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
import type { ScreenFrame, ScreenObjectProps } from "./Monitor";
import { LiveClock, CLOCK_LABEL } from "./ScreenClock";
import { HTML_RES, DESK_VIEW_PICTURES, useIsMobile } from "../Responsive";
import ScreenPlane, { type CardData } from "./ScreenPanel";

// =====================================
// LAPTOP SCREEN CONFIG
// =====================================

const MATCH = /wallpaper/i;

// The screen UI is designed on a canvas this many CSS pixels wide.
const PX_WIDTH = 1280;

// SHARPNESS: the page is drawn RES times bigger and scaled down, so text stays
// crisp when the camera zooms in. 2 = sharp. 1 = off (faster).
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
// YOUR EXPERIENCE  (edit here)
// year = the big outlined number behind the details
// =====================================

interface Job {
  company: string;
  role: string;
  period: string;
  year: string;
  location: string;
  points: string[];
  stack: string[];
}

const NAME = "ROSHAN ZAMRY";
const HEADLINE = "WEB DEVELOPER";

// From your CV (newest first). 3-4 short points per job look best.
const EXPERIENCE: Job[] = [
  {
    company: "Sura Trading",
    role: "Web Developer",
    period: "April 2026 — Present",
    year: "2026",
    location: "Dubai, UAE",
    points: [
      "Develop, maintain and update company websites with WordPress and Elementor.",
      "Customize themes, page layouts and plugins to match business requirements.",
      "Handle updates, troubleshooting, responsive layouts and site speed.",
      "Create and schedule social media content alongside the website work.",
    ],
    stack: ["WordPress", "Elementor", "PHP", "JavaScript", "React"],
  },
  {
    company: "CX Unicorn",
    role: "Web Developer",
    period: "July 2023 — March 2026",
    year: "2023",
    location: "JLT, Dubai",
    points: [
      "Built reusable React components and set up navigation with React Router.",
      "Integrated RESTful and third-party APIs for dynamic, data-driven apps.",
      "Designed and customized WordPress themes and plugins.",
      "Applied security best practices and performance optimizations.",
    ],
    stack: [
      "React",
      "TypeScript",
      "JavaScript",
      "PHP",
      "CodeIgniter",
      "WordPress",
    ],
  },
  {
    company: "Brocrypt",
    role: "Web Developer",
    period: "Sep 2021 — May 2023",
    year: "2021",
    location: "Colombo, Sri Lanka",
    points: [
      "Developed and maintained responsive websites on WordPress and other CMS platforms.",
      "Improved site speed through asset optimization and efficient code.",
      "Built custom WordPress plugins and SEO-friendly content.",
      "Built data-driven web apps with PHP, CodeIgniter and DataTables.",
    ],
    stack: ["WordPress", "PHP", "CodeIgniter", "DataTables", "Trello"],
  },
  {
    company: "GLC Europe",
    role: "Data Analyst",
    period: "Sep 2018 — Sep 2021",
    year: "2018",
    location: "Colombo, Sri Lanka",
    points: [
      "Designed marketing materials: banners, shipping labels, social posts and invoice forms.",
      "Managed and updated product websites on Shopify and WordPress.",
      "Photographed and edited product images for e-commerce.",
      "Used Excel and MySQL for data management.",
    ],
    stack: ["Shopify", "WordPress", "Excel", "MySQL"],
  },
];

const SKILLS = [
  "React.js",
  "Next.js",
  "TypeScript",
  "JavaScript",
  "Tailwind CSS",
  "WordPress",
  "PHP",
  "CodeIgniter",
];

// =====================================
// LOOK  (blue theme, same family as the room and the hotspots)
// Change these colours to retune the whole laptop.
// =====================================

const FONT_UI =
  'var(--font-ui), "Space Grotesk", ui-sans-serif, system-ui, sans-serif';
const FONT_MONO =
  'var(--font-mono), "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';

const T = {
  bg: "#060913",
  panel: "#0d1324",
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
    console.warn("[Laptop] No screen mesh matched:", match);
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
// LAPTOP SCREEN UI
// Left: list of roles (click one). Right: details of the chosen role.
// =====================================

const pad = (n: number) => String(n).padStart(2, "0");

function Header() {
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
        {NAME} <span style={{ color: T.dim }}>/ {HEADLINE}</span>
      </span>

      <span style={{ color: T.dim, letterSpacing: 1.5 }}>
        <span style={{ color: T.blue }}>●</span> <LiveClock /> · {CLOCK_LABEL}
      </span>
    </header>
  );
}

function RoleRow({
  job,
  index,
  active,
  onSelect,
}: {
  job: Job;
  index: number;
  active: boolean;
  onSelect: () => void;
}) {
  const [hover, setHover] = useState(false);

  return (
    <button
      type="button"
      onClick={onSelect}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: "grid",
        gridTemplateColumns: "42px 1fr auto",
        alignItems: "center",
        gap: 6,
        width: "100%",
        textAlign: "left",
        padding: "15px 16px",
        borderRadius: 14,
        border: "none",
        cursor: "pointer",
        background: active
          ? "rgba(110,168,255,0.12)"
          : hover
            ? "rgba(110,168,255,0.06)"
            : "transparent",
        boxShadow: active ? `inset 3px 0 0 ${T.blue}` : "none",
        transition: "background 0.2s ease",
        color: T.text,
      }}
    >
      <span
        style={{
          fontFamily: FONT_MONO,
          fontSize: 13,
          color: active ? T.blue : T.dim,
        }}
      >
        {pad(index + 1)}
      </span>

      <span style={{ minWidth: 0 }}>
        <span
          style={{
            display: "block",
            fontFamily: FONT_UI,
            fontSize: 20,
            fontWeight: 600,
            color: active ? "#ffffff" : T.dim,
          }}
        >
          {job.company}
        </span>
        <span
          style={{
            display: "block",
            fontFamily: FONT_UI,
            fontSize: 14,
            color: T.dim,
            marginTop: 2,
          }}
        >
          {job.role}
        </span>
      </span>

      <span
        style={{
          fontFamily: FONT_MONO,
          fontSize: 12,
          color: active ? T.cyan : T.dim,
        }}
      >
        {job.year}
      </span>
    </button>
  );
}

function RoleDetail({ job, index }: { job: Job; index: number }) {
  return (
    <section
      style={{
        position: "relative",
        minWidth: 0,
        minHeight: 0,
        display: "flex",
        flexDirection: "column",
        padding: "6px 0 0 8px",
        overflow: "hidden",
      }}
    >
      {/* big outlined year behind everything */}
      <span
        aria-hidden
        style={{
          position: "absolute",
          right: -6,
          top: -34,
          fontFamily: FONT_UI,
          fontSize: 230,
          fontWeight: 800,
          lineHeight: 1,
          letterSpacing: -6,
          color: "transparent",
          WebkitTextStroke: "1.5px rgba(110,168,255,0.22)",
          userSelect: "none",
          pointerEvents: "none",
        }}
      >
        {job.year}
      </span>

      <div style={{ position: "relative", zIndex: 1 }}>
        <p
          style={{
            margin: 0,
            fontFamily: FONT_MONO,
            fontSize: 12,
            letterSpacing: 3,
            color: T.dim,
          }}
        >
          {pad(index + 1)} / {pad(EXPERIENCE.length)}
        </p>

        <h2
          style={{
            margin: "14px 0 0",
            fontFamily: FONT_UI,
            fontSize: 50,
            fontWeight: 700,
            lineHeight: 1.05,
            color: "#ffffff",
            maxWidth: 560,
          }}
        >
          {job.role}
        </h2>

        <p
          style={{
            margin: "12px 0 0",
            fontFamily: FONT_UI,
            fontSize: 20,
            ...gradientText,
          }}
        >
          {job.company}
          <span style={{ WebkitTextFillColor: T.dim, color: T.dim }}>
            {" "}
            · {job.location}
          </span>
        </p>

        <span
          style={{
            display: "inline-block",
            marginTop: 16,
            padding: "5px 12px",
            borderRadius: 999,
            border: `1px solid ${T.line}`,
            fontFamily: FONT_MONO,
            fontSize: 12.5,
            color: T.cyan,
            background: "rgba(90,209,255,0.06)",
          }}
        >
          {job.period}
        </span>

        <ul
          style={{
            listStyle: "none",
            margin: "26px 0 0",
            padding: 0,
            maxWidth: 600,
          }}
        >
          {job.points.map((point) => (
            <li
              key={point}
              style={{
                display: "flex",
                gap: 14,
                marginBottom: 12,
                fontFamily: FONT_UI,
                fontSize: 17,
                lineHeight: 1.5,
                color: T.text,
              }}
            >
              <span style={{ color: T.blue }}>→</span>
              <span>{point}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* tech used in this role */}
      <div
        style={{
          position: "relative",
          zIndex: 1,
          marginTop: "auto",
          display: "flex",
          flexWrap: "wrap",
          gap: 8,
          paddingBottom: 4,
        }}
      >
        {job.stack.map((item) => (
          <span
            key={item}
            style={{
              padding: "6px 12px",
              borderRadius: 9,
              background: T.panel,
              border: `1px solid ${T.line}`,
              fontFamily: FONT_MONO,
              fontSize: 12.5,
              color: T.text,
            }}
          >
            {item}
          </span>
        ))}
      </div>
    </section>
  );
}

function LaptopContent({
  index,
  setIndex,
}: {
  index: number;
  setIndex: (i: number) => void;
}) {
  const job = EXPERIENCE[index];

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        padding: "22px 40px 22px",
        background: `radial-gradient(900px 520px at 88% -5%, rgba(110,168,255,0.18), transparent 60%), radial-gradient(700px 420px at 0% 100%, rgba(155,140,255,0.10), transparent 60%), ${T.bg}`,
        color: T.text,
        fontFamily: FONT_UI,
        WebkitFontSmoothing: "antialiased",
        overflow: "hidden",
      }}
    >
      <Header />

      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: "grid",
          gridTemplateColumns: "430px 1fr",
          gap: 44,
          marginTop: 24,
        }}
      >
        {/* LEFT: title + role list */}
        <div style={{ minHeight: 0, display: "flex", flexDirection: "column" }}>
          <p
            style={{
              margin: 0,
              fontFamily: FONT_MONO,
              fontSize: 12,
              letterSpacing: 4,
              color: T.blue,
            }}
          >
            EXPERIENCE
          </p>

          <h1
            style={{
              margin: "12px 0 22px",
              fontFamily: FONT_UI,
              fontSize: 58,
              fontWeight: 700,
              lineHeight: 1.02,
              letterSpacing: -1,
              color: "#ffffff",
            }}
          >
            Where I&apos;ve
            <br />
            <span style={gradientText}>worked.</span>
          </h1>

          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {EXPERIENCE.map((j, i) => (
              <RoleRow
                key={`${j.company}-${i}`}
                job={j}
                index={i}
                active={i === index}
                onSelect={() => setIndex(i)}
              />
            ))}
          </div>
        </div>

        {/* RIGHT: details */}
        <RoleDetail job={job} index={index} />
      </div>

      {/* FOOTER: skills strip */}
      <footer
        style={{
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          gap: 14,
          marginTop: 18,
          paddingTop: 14,
          borderTop: `1px solid ${T.line}`,
          fontFamily: FONT_MONO,
          fontSize: 12.5,
          color: T.dim,
        }}
      >
        <span style={{ letterSpacing: 3 }}>STACK</span>
        <span style={{ color: T.line }}>—</span>
        <span
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "4px 18px",
            color: T.text,
          }}
        >
          {SKILLS.map((skill) => (
            <span key={skill}>{skill}</span>
          ))}
        </span>
      </footer>
    </div>
  );
}

// =====================================
// LAPTOP ON A PHONE
// Full-screen page: tap a role to open its details.
// (Used by DigitalDesk.tsx when the visitor is on a phone.)
// =====================================

function MobileJob({
  job,
  index,
  open,
  onToggle,
}: {
  job: Job;
  index: number;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <div
      style={{
        borderRadius: 20,
        overflow: "hidden",
        border: `1px solid ${open ? "rgba(110,168,255,0.45)" : T.line}`,
        background: open
          ? "radial-gradient(420px 260px at 100% 0%, rgba(110,168,255,0.16), transparent 60%), #0d1324"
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
            color: open ? T.blue : T.dim,
          }}
        >
          {pad(index + 1)}
        </span>

        <span style={{ flex: 1, minWidth: 0 }}>
          <span
            style={{
              display: "block",
              fontFamily: FONT_UI,
              fontSize: 20,
              fontWeight: 600,
              color: open ? "#ffffff" : T.text,
            }}
          >
            {job.company}
          </span>
          <span
            style={{
              display: "block",
              marginTop: 2,
              fontFamily: FONT_UI,
              fontSize: 14,
              color: T.dim,
            }}
          >
            {job.role}
          </span>
        </span>

        <span
          style={{
            fontFamily: FONT_MONO,
            fontSize: 12,
            color: open ? T.cyan : T.dim,
          }}
        >
          {job.year}
        </span>
      </button>

      {open && (
        <div style={{ padding: "0 16px 18px" }}>
          <span
            style={{
              display: "inline-block",
              padding: "5px 12px",
              borderRadius: 999,
              border: `1px solid ${T.line}`,
              background: "rgba(90,209,255,0.06)",
              fontFamily: FONT_MONO,
              fontSize: 12.5,
              color: T.cyan,
            }}
          >
            {job.period}
          </span>
          <span
            style={{
              marginLeft: 10,
              fontSize: 13.5,
              color: T.dim,
            }}
          >
            {job.location}
          </span>

          <ul style={{ listStyle: "none", margin: "18px 0 0", padding: 0 }}>
            {job.points.map((point) => (
              <li
                key={point}
                style={{
                  display: "flex",
                  gap: 12,
                  marginBottom: 10,
                  fontSize: 15.5,
                  lineHeight: 1.55,
                  color: T.text,
                }}
              >
                <span style={{ color: T.blue }}>→</span>
                <span>{point}</span>
              </li>
            ))}
          </ul>

          <div
            style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14 }}
          >
            {job.stack.map((item) => (
              <span
                key={item}
                style={{
                  padding: "5px 11px",
                  borderRadius: 9,
                  background: "#0d1324",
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
        </div>
      )}
    </div>
  );
}

export function LaptopMobile() {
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
          <span style={{ color: T.blue }}>EXPERIENCE</span>
        </span>
        <span>
          <LiveClock /> · {CLOCK_LABEL}
        </span>
      </div>

      <h1
        style={{
          margin: "20px 0 6px",
          fontSize: 42,
          fontWeight: 700,
          lineHeight: 1.04,
          letterSpacing: -1,
          color: "#ffffff",
        }}
      >
        Where I&apos;ve
        <br />
        <span style={gradientText}>worked.</span>
      </h1>
      <p
        style={{
          margin: "0 0 22px",
          fontFamily: FONT_MONO,
          fontSize: 12,
          letterSpacing: 2.5,
          color: T.dim,
        }}
      >
        {NAME} / {HEADLINE}
      </p>

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {EXPERIENCE.map((job, i) => (
          <MobileJob
            key={`${job.company}-${i}`}
            job={job}
            index={i}
            open={open === i}
            onToggle={() => setOpen(open === i ? -1 : i)}
          />
        ))}
      </div>

      <p
        style={{
          margin: "28px 0 10px",
          fontFamily: FONT_MONO,
          fontSize: 12,
          letterSpacing: 3,
          color: T.dim,
        }}
      >
        STACK
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 16px" }}>
        {SKILLS.map((skill) => (
          <span
            key={skill}
            style={{ fontFamily: FONT_MONO, fontSize: 13, color: T.text }}
          >
            {skill}
          </span>
        ))}
      </div>
    </div>
  );
}

// =====================================
// LAPTOP (screen tracking + click area + HTML overlay)
// =====================================

// PHONE: a flat picture drawn on the laptop inside the 3D scene (see ScreenPanel.tsx).
const MOBILE_CARD: CardData = {
  eyebrow: NAME,
  badge: HEADLINE,
  title: ["Where I've", "worked."],
  rows: EXPERIENCE.map((job) => ({
    text: job.company,
    sub: `${job.role} · ${job.period}`,
    right: job.year,
  })),
};

function Laptop({ scene, focused, onFocus, onFrame }: ScreenObjectProps) {
  const mobile = useIsMobile();
  // Interactive HTML screen: computer only, and (with DESK_VIEW_PICTURES)
  // only while zoomed in, so the diamonds can draw in front of the screens.
  const showHtml = !mobile && (focused || !DESK_VIEW_PICTURES);
  const [hovered, setHovered] = useState(false);
  const [index, setIndex] = useState(0);

  const onFrameRef = useRef(onFrame);

  useEffect(() => {
    onFrameRef.current = onFrame;
  }, [onFrame]);

  // Go back to the first role shortly after the camera leaves the screen.
  useEffect(() => {
    if (focused) return;

    const id = window.setTimeout(() => {
      setIndex(0);
    }, 1800);

    return () => window.clearTimeout(id);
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

  const pxHeight = Math.round((PX_WIDTH * height) / width);

  // real DOM size (RES times bigger, scaled back down below)
  const domWidth = PX_WIDTH * RES;
  const domHeight = pxHeight * RES;

  const uiWidth = width * (1 - 2 * INSET);
  const htmlScale = ((uiWidth * 400) / (domWidth * DISTANCE_FACTOR)) * FIT;
  const lift = width * 0.0005; // tiny offset only for the click plane

  return (
    <group position={center} quaternion={quaternion}>
      {/* SCREEN CLICK AREA (zooms in when you click the laptop) */}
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
            onWheel={stop}
            style={{
              width: domWidth,
              height: domHeight,
              borderRadius: 0,
              pointerEvents: focused ? "auto" : "none",
            }}
            className="relative overflow-hidden"
          >
            <div style={{ width: PX_WIDTH, height: pxHeight, zoom: RES }}>
              <LaptopContent index={index} setIndex={setIndex} />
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

export default memo(Laptop);
