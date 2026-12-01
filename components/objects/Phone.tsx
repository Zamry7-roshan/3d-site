"use client";

import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type SyntheticEvent,
} from "react";
import * as THREE from "three";
import { Html, useCursor } from "@react-three/drei";
import type { ScreenFrame, ScreenObjectProps } from "./Monitor";
import { LiveClock, useClock, CLOCK_CITY } from "./ScreenClock";

// =====================================
// PHONE SCREEN CONFIG
// =====================================

const MATCH = /HuP8PG_display/i;
const PX_WIDTH = 400;

// SHARPNESS: the page is drawn RES times bigger and scaled down, so text stays
// crisp when the camera zooms in. 2 = sharp. 1 = off (faster).
const RES = 2;

// Phone lies flat, so (0,1,0) is useless. Its long edge runs along X; pick the end pointing away from the viewer.
const UP_HINT = new THREE.Vector3(1, 0, 0);
const TILT_DEG = 35;
const FLIP_FACING = false;
const INSET = 0;
const CORNER = PX_WIDTH * 0.015; // rounded corners of the screen UI (design px)

const DISTANCE_FACTOR = 1;
const FIT = 1;
const HIT_PADDING_X = 1.06;
const HIT_PADDING_Y = 1.12;

const stop = (e: SyntheticEvent) => e.stopPropagation();

// =====================================
// YOUR CONTENT (edit here)
// =====================================

const PROFILE = {
  name: "Rao Muhammad Hamza",
  title: "AI engineer in Karachi, Pakistan",
  email: "engrmuhammadhamza2001@gmail.com",
  github: "illeniall239",
  linkedin: "rao-muhammad-hamza",
  award: "Hamza's Desk, Honorable Mention",
  awardUrl: "https://www.awwwards.com/", // put the link to your Awwwards page
  cv: "/cv.pdf", // put your resume in  public/cv.pdf
};


// =====================================
// LOOK  (colours taken from the hotspot glow, same family as laptop + monitor)
// Change these colours to retune the whole phone.
// =====================================

const FONT_UI =
  'var(--font-ui), "Space Grotesk", ui-sans-serif, system-ui, sans-serif';
const FONT_MONO =
  'var(--font-mono), "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';

const T = {
  bg: "#05070f",
  panel: "#0a1020",
  line: "rgba(127,166,255,0.22)",
  ink: "#e1ecff", // diamond outline
  soft: "#cfe0ff", // diamond centre glow
  mid: "#9bbcff", // ripple ring
  glow: "#7fa6ff", // main hotspot glow
  dim: "#6f7fa6",
};

const BUTTON_GRADIENT = `linear-gradient(135deg, ${T.soft}, ${T.glow})`;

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
// ICONS
// =====================================

function Icon({
  size = 22,
  stroke = "currentColor",
  children,
}: {
  size?: number;
  stroke?: string;
  children: ReactNode;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={stroke}
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      style={{ display: "block" }}
    >
      {children}
    </svg>
  );
}

const MailIcon = () => (
  <Icon>
    <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
    <polyline points="22,6 12,13 2,6" />
  </Icon>
);

const GithubIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
  </svg>
);

const LinkedinIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
  </svg>
);

const DownloadIcon = () => (
  <Icon size={18}>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </Icon>
);

const ArrowIcon = () => (
  <Icon size={16}>
    <line x1="7" y1="17" x2="17" y2="7" />
    <polyline points="8 7 17 7 17 16" />
  </Icon>
);



// =====================================
// DOT-MATRIX CLOCK (5x7 pixel digits)
// =====================================

const GLYPHS: Record<string, string[]> = {
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  ":": ["0", "0", "1", "0", "1", "0", "0"],
};

function PixelText({
  text,
  cell,
  gap,
  color,
}: {
  text: string;
  cell: number;
  gap: number;
  color: string;
}) {
  const pitch = cell + gap;
  const rects: ReactNode[] = [];
  let col = 0;

  for (const ch of text) {
    const glyph = GLYPHS[ch];
    if (!glyph) {
      col += 3;
      continue;
    }

    const startCol = col;
    glyph.forEach((row, r) => {
      row.split("").forEach((bit, c) => {
        if (bit !== "1") return;
        rects.push(
          <rect
            key={`${startCol + c}-${r}`}
            x={(startCol + c) * pitch}
            y={r * pitch}
            width={cell}
            height={cell}
            rx={1.5}
            fill={color}
          />
        );
      });
    });

    col += glyph[0].length + 1;
  }

  const width = Math.max(1, (col - 1) * pitch - gap);
  const height = 7 * pitch - gap;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      style={{ display: "block" }}
      aria-hidden
    >
      {rects}
    </svg>
  );
}

function PixelClock() {
  const time = useClock("time");
  return <PixelText text={time} cell={11} gap={2} color="#e1ecff" />;
}


// =====================================
// PHONE SCREEN UI
// Lock screen built around the hotspot: a glowing diamond with ripple rings
// holds your initials, links sit underneath. Static, so it stays light.
// =====================================

function StatusBar() {
  return (
    <div
      style={{
        height: 44,
        flexShrink: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        fontFamily: FONT_MONO,
        fontSize: 13,
        color: T.ink,
      }}
    >
      <LiveClock variant="time" />

      {/* camera dot */}
      <span
        style={{
          width: 11,
          height: 11,
          borderRadius: "50%",
          background: "#000",
          border: `1px solid ${T.line}`,
        }}
      />

      <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <svg width="16" height="12" viewBox="0 0 16 12" fill="currentColor" aria-hidden>
          <rect x="0" y="8" width="3" height="4" rx="1" />
          <rect x="4.3" y="5.5" width="3" height="6.5" rx="1" />
          <rect x="8.6" y="3" width="3" height="9" rx="1" />
          <rect x="13" y="0" width="3" height="12" rx="1" opacity="0.35" />
        </svg>
        <svg width="15" height="12" viewBox="0 0 16 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden>
          <path d="M1 4.3a10 10 0 0 1 14 0M3.6 7a6.3 6.3 0 0 1 8.8 0" />
          <circle cx="8" cy="10" r="1" fill="currentColor" stroke="none" />
        </svg>
        <svg width="20" height="11" viewBox="0 0 20 11" fill="none" aria-hidden>
          <rect x="0.5" y="0.5" width="16" height="10" rx="2.5" stroke="currentColor" opacity="0.6" />
          <rect x="2" y="2" width="11" height="7" rx="1.5" fill="currentColor" />
          <rect x="17.5" y="3.5" width="2" height="4" rx="1" fill="currentColor" opacity="0.6" />
        </svg>
      </span>
    </div>
  );
}

// The hotspot diamond: soft halo, ripple rings, bright outline, initials.
function Hero() {
  const words = PROFILE.name.split(" ").filter(Boolean);
  const initials =
    (words[0]?.[0] ?? "") + (words.length > 1 ? words[words.length - 1][0] : "");

  const diamond = (r: number) =>
    `120,${120 - r} ${120 + r * 0.67},120 120,${120 + r} ${120 - r * 0.67},120`;

  return (
    <svg
      viewBox="0 0 240 240"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden
      style={{ width: "100%", height: "100%", display: "block" }}
    >
      <defs>
        <radialGradient id="phone-halo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#96b9ff" stopOpacity="0.5" />
          <stop offset="45%" stopColor="#7da5ff" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#6e96ff" stopOpacity="0" />
        </radialGradient>
      </defs>

      <circle cx="120" cy="120" r="118" fill="url(#phone-halo)" />

      {[106, 82, 60].map((r, i) => (
        <polygon
          key={r}
          points={diamond(r)}
          fill="none"
          stroke={T.mid}
          strokeOpacity={0.14 + i * 0.16}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      ))}

      <polygon
        points={diamond(40)}
        fill="rgba(165,195,255,0.16)"
        stroke={T.ink}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />

      <text
        x="120"
        y="127"
        textAnchor="middle"
        fill="#ffffff"
        style={{ fontFamily: FONT_UI, fontSize: 21, fontWeight: 700, letterSpacing: 1 }}
      >
        {initials}
      </text>
    </svg>
  );
}

function Tile({
  href,
  icon,
  label,
}: {
  href: string;
  icon: ReactNode;
  label: string;
}) {
  const [hover, setHover] = useState(false);

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      onClick={stop}
      onPointerDown={stop}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 9,
        padding: "16px 0 14px",
        borderRadius: 18,
        textDecoration: "none",
        color: hover ? T.soft : T.ink,
        background: T.panel,
        border: `1px solid ${hover ? T.glow : T.line}`,
        transition: "border-color 0.2s ease, color 0.2s ease",
        cursor: "pointer",
      }}
    >
      {icon}
      <span style={{ fontFamily: FONT_MONO, fontSize: 12, letterSpacing: 1 }}>
        {label}
      </span>
    </a>
  );
}

function Pill({
  href,
  external = true,
  children,
  style,
}: {
  href: string;
  external?: boolean;
  children: ReactNode;
  style?: CSSProperties;
}) {
  const [hover, setHover] = useState(false);

  return (
    <a
      href={href}
      target={external ? "_blank" : undefined}
      rel="noreferrer"
      onClick={stop}
      onPointerDown={stop}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        boxSizing: "border-box",
        textDecoration: "none",
        color: T.ink,
        borderRadius: 999,
        border: `1px solid ${hover ? T.glow : T.line}`,
        background: T.panel,
        transition: "border-color 0.2s ease",
        cursor: "pointer",
        ...style,
      }}
    >
      {children}
    </a>
  );
}

function PhoneScreen() {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        padding: "0 20px 14px",
        background: `radial-gradient(420px 320px at 50% 38%, rgba(127,166,255,0.14), transparent 65%), ${T.bg}`,
        color: T.ink,
        fontFamily: FONT_UI,
        WebkitFontSmoothing: "antialiased",
        overflow: "hidden",
      }}
    >
      <StatusBar />

      {/* BIG DOT-MATRIX CLOCK */}
      <div style={{ display: "flex", justifyContent: "center", marginTop: 6 }}>
        <PixelClock />
      </div>

      {/* DATE */}
      <p
        style={{
          margin: "14px 0 0",
          textAlign: "center",
          fontFamily: FONT_MONO,
          fontSize: 11,
          letterSpacing: 2.5,
          color: T.dim,
        }}
      >
        <span style={{ color: T.glow }}>◆</span>{" "}
        <LiveClock variant="dateShort" /> · {CLOCK_CITY.toUpperCase()}
      </p>

      {/* HOTSPOT DIAMOND (takes whatever height is left) */}
      <div style={{ flex: 1, minHeight: 130, margin: "6px 0 0" }}>
        <Hero />
      </div>

      {/* NAME */}
      <h1
        style={{
          margin: 0,
          textAlign: "center",
          fontFamily: FONT_UI,
          fontSize: 28,
          fontWeight: 700,
          lineHeight: 1.1,
          letterSpacing: -0.5,
          color: "#ffffff",
        }}
      >
        {PROFILE.name}
      </h1>
      <p
        style={{
          margin: "8px 0 18px",
          textAlign: "center",
          fontSize: 14,
          color: T.mid,
        }}
      >
        {PROFILE.title}
      </p>

      {/* LINKS */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <Tile
          href={`https://github.com/${PROFILE.github}`}
          icon={<GithubIcon />}
          label="github"
        />
        <Tile
          href={`https://linkedin.com/in/${PROFILE.linkedin}`}
          icon={<LinkedinIcon />}
          label="linkedin"
        />
      </div>

      <Pill
        href={`mailto:${PROFILE.email}`}
        external={false}
        style={{ marginTop: 10, padding: "12px 18px" }}
      >
        <span style={{ color: T.glow, display: "flex" }}>
          <MailIcon />
        </span>
        <span
          style={{
            flex: 1,
            minWidth: 0,
            fontFamily: FONT_MONO,
            fontSize: 12,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {PROFILE.email}
        </span>
        <span style={{ color: T.dim, display: "flex" }}>
          <ArrowIcon />
        </span>
      </Pill>

      <Pill
        href={PROFILE.awardUrl}
        style={{ marginTop: 10, padding: "9px 16px 9px 10px" }}
      >
        <span
          style={{
            width: 30,
            height: 30,
            borderRadius: "50%",
            background: "#ffffff",
            color: "#000",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontWeight: 800,
            fontSize: 12,
            flexShrink: 0,
          }}
        >
          W.
        </span>
        <span style={{ flex: 1, minWidth: 0, lineHeight: 1.2 }}>
          <span style={{ display: "block", fontSize: 13.5, fontWeight: 600, color: "#ffffff" }}>
            Awwwards
          </span>
          <span style={{ display: "block", fontFamily: FONT_MONO, fontSize: 10.5, color: T.mid }}>
            {PROFILE.award}
          </span>
        </span>
        <span style={{ color: T.dim, display: "flex" }}>
          <ArrowIcon />
        </span>
      </Pill>

      {/* RESUME */}
      <a
        href={PROFILE.cv}
        download
        onClick={stop}
        onPointerDown={stop}
        style={{
          marginTop: 10,
          height: 58,
          borderRadius: 999,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 10px 0 24px",
          textDecoration: "none",
          color: T.bg,
          background: BUTTON_GRADIENT,
          cursor: "pointer",
        }}
      >
        <span style={{ fontSize: 15, fontWeight: 700 }}>Download my resume</span>
        <span
          style={{
            width: 38,
            height: 38,
            borderRadius: "50%",
            background: T.bg,
            color: T.soft,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <DownloadIcon />
        </span>
      </a>

      {/* home indicator */}
      <div
        style={{
          width: 110,
          height: 4,
          borderRadius: 2,
          background: "rgba(225,236,255,0.5)",
          margin: "14px auto 0",
          flexShrink: 0,
        }}
      />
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

  // real DOM size (RES times bigger, scaled back down below)
  const domWidth = PX_WIDTH * RES;
  const domHeight = pxHeight * RES;

  const uiWidth = width * (1 - 2 * INSET);
  const htmlScale = ((uiWidth * 400) / (domWidth * DISTANCE_FACTOR)) * FIT;
  const lift = width * 0.0005; // tiny offset only for the click plane

  return (
    <group position={center} quaternion={quaternion}>
      {/* SCREEN CLICK AREA (zooms in when you click the phone) */}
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
          onWheel={stop}
          style={{
            width: domWidth,
            height: domHeight,
            borderRadius: Math.round(CORNER * RES),
            pointerEvents: focused ? "auto" : "none",
          }}
          className="relative overflow-hidden"
        >
          <div style={{ width: PX_WIDTH, height: pxHeight, zoom: RES }}>
            <PhoneScreen />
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

export default memo(Phone);