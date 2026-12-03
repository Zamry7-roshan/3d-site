"use client";

import { memo, useEffect, useMemo } from "react";
import * as THREE from "three";
import type { ScreenFrame } from "./Monitor";

// =====================================
// SCREEN PLANE  (components/objects/ScreenPlane.tsx)
//
// On a phone the three screens are NOT drawn as HTML laid over the 3D scene
// (that overlay can drift away from the model in mobile Safari). Instead a
// flat picture is drawn inside the 3D scene itself, exactly on the model's
// screen, so it can never be out of place. It is also much lighter to draw.
// The full, readable page still opens when you tap (the slide-up sheet).
// =====================================

export interface CardRow {
  text: string;
  sub?: string;
  right?: string;
  color?: string;
}

export interface CardData {
  eyebrow: string; // small line, top left
  badge?: string; // small line, top right
  title: [string, string]; // second line gets the blue to violet gradient
  rows: CardRow[];
}

const T = {
  bg: "#060913",
  card: "#0d1324",
  line: "#1b2745",
  dim: "#7b86a3",
  blue: "#6ea8ff",
  cyan: "#5ad1ff",
  violet: "#9b8cff",
};

const SANS =
  '"Space Grotesk", "Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const MONO =
  '"JetBrains Mono", ui-monospace, Menlo, Consolas, "Courier New", monospace';

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

// shorten a text with ... so it fits (uses the current ctx.font)
function fit(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + "…").width > maxW) {
    t = t.slice(0, -1);
  }
  return t + "…";
}

function draw(canvas: HTMLCanvasElement, data: CardData) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  const landscape = w / h > 1.15;

  const pad = Math.round(Math.min(w, h) * 0.07);
  const hs = Math.max(11, Math.round(Math.min(w, h * 1.8) * 0.032));

  // background
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = T.bg;
  ctx.fillRect(0, 0, w, h);

  const glow1 = ctx.createRadialGradient(
    w * 0.9,
    -h * 0.1,
    0,
    w * 0.9,
    -h * 0.1,
    Math.max(w, h) * 0.75,
  );
  glow1.addColorStop(0, "rgba(110,168,255,0.22)");
  glow1.addColorStop(1, "rgba(110,168,255,0)");
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, w, h);

  const glow2 = ctx.createRadialGradient(
    0,
    h * 1.1,
    0,
    0,
    h * 1.1,
    Math.max(w, h) * 0.6,
  );
  glow2.addColorStop(0, "rgba(155,140,255,0.14)");
  glow2.addColorStop(1, "rgba(155,140,255,0)");
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, w, h);

  // header line
  const headY = Math.round(pad * 0.6 + hs);
  ctx.textBaseline = "alphabetic";
  ctx.font = `${hs}px ${MONO}`;
  ctx.textAlign = "left";
  ctx.fillStyle = T.dim;
  ctx.fillText(data.eyebrow, pad, headY);

  if (data.badge) {
    ctx.textAlign = "right";
    ctx.fillStyle = T.cyan;
    ctx.fillText(data.badge, w - pad, headY);
    ctx.textAlign = "left";
  }

  // title (two lines)
  const titleTop = headY + Math.round(pad * 0.9);
  const maxTitleW = landscape ? w * 0.46 - pad : w - pad * 2;

  let ts = landscape ? h * 0.17 : w * 0.125;
  ctx.font = `700 ${ts}px ${SANS}`;
  const widest = Math.max(
    ctx.measureText(data.title[0]).width,
    ctx.measureText(data.title[1]).width,
  );
  if (widest > maxTitleW) ts = ts * (maxTitleW / widest);
  ts = Math.floor(ts);
  ctx.font = `700 ${ts}px ${SANS}`;

  const blockH = ts * 1.95;
  const freeH = h - pad - titleTop;
  const y0 = landscape
    ? titleTop + Math.max(0, (freeH - blockH) / 2)
    : titleTop;

  const base1 = y0 + ts * 0.85;
  const base2 = base1 + ts * 1.05;

  ctx.fillStyle = "#ffffff";
  ctx.fillText(data.title[0], pad, base1);

  const grad = ctx.createLinearGradient(pad, 0, pad + maxTitleW, 0);
  grad.addColorStop(0, T.cyan);
  grad.addColorStop(0.55, T.blue);
  grad.addColorStop(1, T.violet);
  ctx.fillStyle = grad;
  ctx.fillText(data.title[1], pad, base2);

  // rows
  const n = data.rows.length;
  if (!n) return;

  const x0 = landscape ? Math.round(w * 0.52) : pad;
  const rowW = landscape ? w - pad - x0 : w - pad * 2;
  const rowsTop = landscape ? titleTop : base2 + Math.round(pad * 1.2);
  const rowsBottom = h - pad;

  const gap = Math.max(6, Math.round(Math.min(w, h) * 0.02));
  let rh = (rowsBottom - rowsTop - gap * (n - 1)) / n;
  rh = Math.min(rh, landscape ? h * 0.16 : w * 0.22);
  if (rh < 10) return;

  data.rows.forEach((row, i) => {
    const y = rowsTop + i * (rh + gap);

    roundRect(ctx, x0, y, rowW, rh, rh * 0.28);
    ctx.fillStyle = T.card;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = T.line;
    ctx.stroke();

    // colour dot
    ctx.beginPath();
    ctx.arc(x0 + rh * 0.45, y + rh / 2, rh * 0.11, 0, Math.PI * 2);
    ctx.fillStyle = row.color ?? T.blue;
    ctx.fill();

    const tx = x0 + rh * 0.8;

    let rightW = 0;
    if (row.right) {
      ctx.font = `${Math.round(rh * 0.22)}px ${MONO}`;
      rightW = ctx.measureText(row.right).width + rh * 0.3;
    }
    const maxW = rowW - (tx - x0) - rightW - rh * 0.3;

    const hasSub = !!row.sub && rh >= 40;

    ctx.textAlign = "left";
    ctx.fillStyle = "#ffffff";
    ctx.font = `600 ${Math.round(rh * 0.3)}px ${SANS}`;
    ctx.fillText(
      fit(ctx, row.text, maxW),
      tx,
      y + (hasSub ? rh * 0.46 : rh * 0.62),
    );

    if (hasSub && row.sub) {
      ctx.font = `${Math.round(rh * 0.2)}px ${MONO}`;
      ctx.fillStyle = T.dim;
      ctx.fillText(fit(ctx, row.sub, maxW), tx, y + rh * 0.78);
    }

    if (row.right) {
      ctx.font = `${Math.round(rh * 0.22)}px ${MONO}`;
      ctx.fillStyle = T.cyan;
      ctx.textAlign = "right";
      ctx.fillText(row.right, x0 + rowW - rh * 0.3, y + rh * 0.6);
      ctx.textAlign = "left";
    }
  });
}

function ScreenPlane({
  frame,
  data,
}: {
  frame: ScreenFrame;
  data: CardData; // keep this a constant (not created inside a component)
}) {
  const { width, height } = frame;

  const texture = useMemo(() => {
    const aspect = width / height;
    const canvas = document.createElement("canvas");
    canvas.width = aspect >= 1 ? 1024 : Math.round(1024 * aspect);
    canvas.height = aspect >= 1 ? Math.round(1024 / aspect) : 1024;

    draw(canvas, data);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }, [width, height, data]);

  useEffect(() => () => texture.dispose(), [texture]);

  // draw again once the web fonts have loaded
  useEffect(() => {
    let alive = true;
    document.fonts?.ready.then(() => {
      if (!alive) return;
      draw(texture.image as HTMLCanvasElement, data);
      texture.needsUpdate = true;
    });
    return () => {
      alive = false;
    };
  }, [texture, data]);

  // Goes inside the group that already sits on the screen (position + rotation),
  // lifted a hair so it never flickers against the hidden screen mesh.
  return (
    <mesh position={[0, 0, width * 0.0015]}>
      <planeGeometry args={[width * 1.004, height * 1.004]} />
      <meshBasicMaterial
        map={texture}
        toneMapped={false}
        polygonOffset
        polygonOffsetFactor={-1}
        polygonOffsetUnits={-1}
      />
    </mesh>
  );
}

export default memo(ScreenPlane);
