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
import { LiveClock, CLOCK_CITY } from "./ScreenClock";
import { HTML_RES, DESK_VIEW_PICTURES, useIsMobile } from "../Responsive";
import ScreenPlane, { type CardData } from "./ScreenPanel";

// =====================================
// PHONE SCREEN CONFIG
// =====================================

const MATCH = /HuP8PG_display/i;
const PX_WIDTH = 400;

// SHARPNESS: the page is drawn RES times bigger and scaled down, so text stays
// crisp when the camera zooms in. 2 = sharp. 1 = off (faster).
const RES = HTML_RES;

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

// From your CV. A row is only shown when its value is filled in, so add
// github / linkedin (just the handle, e.g. "roshan-zamry") when you want those rows.
const PROFILE = {
  name: "Roshan Zamry",
  title: "Web developer in Dubai, UAE",
  availability: "OPEN TO PROJECTS", // the pill at the top. "" hides it
  email: "roshan.zamry7@gmail.com",
  phone: "+971 522 583 846", // "" hides the row. Remove it if you don't want it public
  github: "",
  linkedin: "",
  cv: "/cv.pdf", // your resume: public/cv.pdf (replace that file to update it)
};

// =====================================
// LOOK  (blue theme, same family as the room, hotspots, laptop and monitor)
// Change these colours to retune the whole phone.
// =====================================

const FONT_UI =
  'var(--font-ui), "Space Grotesk", ui-sans-serif, system-ui, sans-serif';
const FONT_MONO =
  'var(--font-mono), "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';

const T = {
  bg: "#060913",
  card: "#0d1324",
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
  <svg
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden
  >
    <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
  </svg>
);

const LinkedinIcon = () => (
  <svg
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden
  >
    <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
  </svg>
);

const CallIcon = () => (
  <Icon>
    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
  </Icon>
);

const ArrowIcon = () => (
  <Icon size={16}>
    <line x1="7" y1="17" x2="17" y2="7" />
    <polyline points="7 7 17 7 17 17" />
  </Icon>
);

const DownloadIcon = () => (
  <Icon size={20}>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </Icon>
);

// =====================================
// PHONE SCREEN UI
// Big headline, then three tap-able contact rows and a download button.
// =====================================

function StatusBar() {
  return (
    <div
      style={{
        height: 42,
        flexShrink: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        fontFamily: FONT_MONO,
        fontSize: 12.5,
        letterSpacing: 1,
        color: T.text,
      }}
    >
      <LiveClock variant="time" />

      <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <svg
          width="16"
          height="12"
          viewBox="0 0 16 12"
          fill="currentColor"
          aria-hidden
        >
          <rect x="0" y="8" width="3" height="4" rx="1" />
          <rect x="4.3" y="5.5" width="3" height="6.5" rx="1" />
          <rect x="8.6" y="3" width="3" height="9" rx="1" />
          <rect x="13" y="0" width="3" height="12" rx="1" opacity="0.35" />
        </svg>
        <svg width="20" height="11" viewBox="0 0 20 11" fill="none" aria-hidden>
          <rect
            x="0.5"
            y="0.5"
            width="16"
            height="10"
            rx="2.5"
            stroke="currentColor"
            opacity="0.6"
          />
          <rect
            x="2"
            y="2"
            width="11"
            height="7"
            rx="1.5"
            fill="currentColor"
          />
          <rect
            x="17.5"
            y="3.5"
            width="2"
            height="4"
            rx="1"
            fill="currentColor"
            opacity="0.6"
          />
        </svg>
      </span>
    </div>
  );
}

function ContactRow({
  href,
  external = true,
  icon,
  label,
  value,
}: {
  href: string;
  external?: boolean;
  icon: ReactNode;
  label: string;
  value: string;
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
        flex: 1,
        minHeight: 0,
        maxHeight: 92,
        boxSizing: "border-box",
        display: "flex",
        alignItems: "center",
        gap: 14,
        padding: "0 16px",
        borderRadius: 20,
        textDecoration: "none",
        color: T.text,
        background: hover ? "rgba(110,168,255,0.10)" : T.card,
        border: `1px solid ${hover ? "rgba(110,168,255,0.45)" : T.line}`,
        transition: "background 0.2s ease, border-color 0.2s ease",
        cursor: "pointer",
      }}
    >
      <span
        style={{
          width: 44,
          height: 44,
          flexShrink: 0,
          borderRadius: 14,
          background: "rgba(110,168,255,0.12)",
          color: T.blue,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {icon}
      </span>

      <span style={{ flex: 1, minWidth: 0 }}>
        <span
          style={{
            display: "block",
            fontFamily: FONT_MONO,
            fontSize: 11,
            letterSpacing: 3,
            color: T.dim,
          }}
        >
          {label}
        </span>
        <span
          style={{
            display: "block",
            marginTop: 4,
            fontFamily: FONT_UI,
            fontSize: 14.5,
            fontWeight: 600,
            lineHeight: 1.25,
            color: "#ffffff",
            wordBreak: "break-all",
          }}
        >
          {value}
        </span>
      </span>

      <span
        style={{
          width: 34,
          height: 34,
          flexShrink: 0,
          borderRadius: "50%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: hover ? "#06101f" : T.dim,
          background: hover ? ACCENT_GRADIENT : "transparent",
          border: `1px solid ${hover ? "transparent" : T.line}`,
          transition: "background 0.2s ease, color 0.2s ease",
        }}
      >
        <ArrowIcon />
      </span>
    </a>
  );
}

function PhoneScreen({
  showStatusBar = true,
  compact = false, // full-page view on a real phone: tighter, fits one screen
}: {
  showStatusBar?: boolean;
  compact?: boolean;
}) {
  const [cvHover, setCvHover] = useState(false);

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        padding: compact
          ? "14px 20px calc(14px + env(safe-area-inset-bottom, 0px))"
          : showStatusBar
            ? "0 22px 16px"
            : "22px 22px 16px",
        background: `radial-gradient(520px 380px at 100% 0%, rgba(110,168,255,0.20), transparent 60%), radial-gradient(420px 320px at 0% 100%, rgba(155,140,255,0.14), transparent 60%), ${T.bg}`,
        color: T.text,
        fontFamily: FONT_UI,
        WebkitFontSmoothing: "antialiased",
        overflow: "hidden",
      }}
    >
      {/* big outlined @ behind the headline */}
      <span
        aria-hidden
        style={{
          position: "absolute",
          right: -34,
          top: 8,
          fontFamily: FONT_UI,
          fontSize: 300,
          fontWeight: 800,
          lineHeight: 1,
          color: "transparent",
          WebkitTextStroke: "1.5px rgba(110,168,255,0.2)",
          userSelect: "none",
          pointerEvents: "none",
        }}
      >
        @
      </span>

      <div
        style={{
          position: "relative",
          zIndex: 1,
          display: "flex",
          flexDirection: "column",
          height: "100%",
        }}
      >
        {showStatusBar && <StatusBar />}

        {/* availability pill */}
        {PROFILE.availability && (
          <span
            style={{
              alignSelf: "flex-start",
              display: "inline-flex",
              alignItems: "center",
              gap: 9,
              marginTop: compact ? 0 : 10,
              padding: "6px 12px",
              borderRadius: 999,
              border: `1px solid ${T.line}`,
              background: "rgba(90,209,255,0.06)",
              fontFamily: FONT_MONO,
              fontSize: 11,
              letterSpacing: 2.5,
              color: T.cyan,
            }}
          >
            <span className="relative flex h-2 w-2">
              <span
                className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60"
                style={{ background: T.cyan }}
              />
              <span
                className="relative inline-flex h-2 w-2 rounded-full"
                style={{ background: T.cyan }}
              />
            </span>
            {PROFILE.availability}
          </span>
        )}

        {/* headline */}
        <h1
          style={{
            margin: compact ? "12px 0 0" : "18px 0 0",
            fontSize: compact ? 40 : 50,
            fontWeight: 700,
            lineHeight: 1.04,
            letterSpacing: -1,
            color: "#ffffff",
          }}
        >
          Let&apos;s build
          <br />
          <span style={gradientText}>something.</span>
        </h1>

        <p
          style={{
            margin: compact ? "12px 0 0" : "16px 0 0",
            fontFamily: FONT_MONO,
            fontSize: 12,
            letterSpacing: 2.5,
            color: T.text,
          }}
        >
          {PROFILE.name.toUpperCase()}
        </p>
        <p style={{ margin: "5px 0 0", fontSize: 14, color: T.dim }}>
          {PROFILE.title}
        </p>
        <p
          style={{
            margin: "10px 0 0",
            fontFamily: FONT_MONO,
            fontSize: 11.5,
            letterSpacing: 2,
            color: T.dim,
          }}
        >
          {CLOCK_CITY.toUpperCase()} ·{" "}
          <LiveClock variant="time" style={{ color: T.cyan }} />
        </p>

        {/* contact rows */}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
            gap: compact ? 8 : 10,
            marginTop: compact ? 14 : 20,
          }}
        >
          {PROFILE.email && (
            <ContactRow
              href={`mailto:${PROFILE.email}`}
              external={false}
              icon={<MailIcon />}
              label="EMAIL"
              value={PROFILE.email}
            />
          )}
          {PROFILE.phone && (
            <ContactRow
              href={`tel:${PROFILE.phone.replace(/\s+/g, "")}`}
              external={false}
              icon={<CallIcon />}
              label="PHONE"
              value={PROFILE.phone}
            />
          )}
          {PROFILE.linkedin && (
            <ContactRow
              href={`https://linkedin.com/in/${PROFILE.linkedin}`}
              icon={<LinkedinIcon />}
              label="LINKEDIN"
              value={PROFILE.linkedin}
            />
          )}
          {PROFILE.github && (
            <ContactRow
              href={`https://github.com/${PROFILE.github}`}
              icon={<GithubIcon />}
              label="GITHUB"
              value={PROFILE.github}
            />
          )}
        </div>

        {/* download button */}
        <a
          href={PROFILE.cv}
          download="Roshan-Zamry-CV.pdf" // name of the saved file
          onClick={stop}
          onPointerDown={stop}
          onMouseEnter={() => setCvHover(true)}
          onMouseLeave={() => setCvHover(false)}
          style={{
            flexShrink: 0,
            height: compact ? 56 : 62,
            marginTop: compact ? 12 : 14,
            boxSizing: "border-box",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0 22px",
            borderRadius: 22,
            textDecoration: "none",
            background: ACCENT_GRADIENT,
            color: "#06101f",
            fontSize: 17,
            fontWeight: 700,
            filter: cvHover ? "brightness(1.1)" : "none",
            transition: "filter 0.2s ease",
            cursor: "pointer",
          }}
        >
          <span>Download CV</span>
          <DownloadIcon />
        </a>

        {!compact && (
          <div
            style={{
              width: 110,
              height: 4,
              borderRadius: 2,
              background: "rgba(232,236,248,0.5)",
              margin: "16px auto 0",
              flexShrink: 0,
            }}
          />
        )}
      </div>
    </div>
  );
}

// =====================================
// PHONE ON A PHONE
// The same screen, full size, without the fake status bar.
// (Used by DigitalDesk.tsx when the visitor is on a phone.)
// =====================================

export function PhoneMobile() {
  return (
    <div
      style={{
        width: "100%",
        maxWidth: 460,
        margin: "0 auto",
        height: "100%", // fits the screen: no scrolling to reach Download CV
      }}
    >
      <PhoneScreen showStatusBar={false} compact />
    </div>
  );
}

// =====================================
// PHONE (screen tracking + click area + HTML overlay)
// =====================================

// PHONE: a flat picture drawn on the phone inside the 3D scene (see ScreenPanel.tsx).
const MOBILE_CARD: CardData = {
  eyebrow: "CONTACT",
  badge: PROFILE.availability || undefined,
  title: ["Let's", "talk."],
  rows: [
    { text: PROFILE.name, sub: PROFILE.title },
    ...(PROFILE.email ? [{ text: "Email", sub: PROFILE.email }] : []),
    ...(PROFILE.phone ? [{ text: "Phone", sub: PROFILE.phone }] : []),
  ],
};

function Phone({ scene, focused, onFocus, onFrame }: ScreenObjectProps) {
  const mobile = useIsMobile();
  // Interactive HTML screen: computer only, and (with DESK_VIEW_PICTURES)
  // only while zoomed in, so the diamonds can draw in front of the screens.
  const showHtml = !mobile && (focused || !DESK_VIEW_PICTURES);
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
      )}
    </group>
  );
}

export default memo(Phone);
