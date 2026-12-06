"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useCursor } from "@react-three/drei";
import type { ScreenFrame } from "./Monitor";
import { isMobileViewport } from "../Responsive";

// =====================================
// YOUR MUSIC
// Put your mp3 files in  public/music/  and list them here.
// Test a file by opening  http://localhost:3000/music/track-1.mp3  in the browser.
// If that page is a 404, the radio will show "ADD MP3 FILES TO /public/music".
// =====================================
export interface Track {
  title: string;
  artist: string;
  src: string;
}

export const PLAYLIST: Track[] = [
  { title: "Fireflies", artist: "Owl City", src: "/music/track-1.mp3" },
  {
    title: "Richest broke man",
    artist: "Roshan zamry",
    src: "/music/track-2.mp3",
  },
  { title: "Above You", artist: "One Twin", src: "/music/track-3.mp3" },
];

const VOLUME = 0.8;

// HOW FAR THE CAMERA STOPS WHEN YOU CLICK THE RADIO (desktop)
// The camera frames the WHOLE radio (knobs and buttons too), not just the
// small screen. 1 = radio touches the edges of the window.
// Bigger number = further away (try 1.3 close ... 1.8 far).
const ZOOM_MARGIN = 1.45;

// PHONE: the camera first goes close to the radio's SCREEN, so the song name
// is easy to read. 1 = screen touches the sides of the phone. Bigger = further.
const MOBILE_SCREEN_MARGIN = 1.2;

// PHONE: pinching out stops when the WHOLE radio fits, with this margin.
// 1 = radio touches the sides of the phone screen (try 1.05 ... 1.3).
const MOBILE_ZOOM_MARGIN = 1.2;

// The radio screen mesh in the GLB is called "Object_9.004"
// (three.js may remove the dot, so both spellings are matched)
const SCREEN_NAME = /^Object_9\.?004$/;

/** True if the object is part of the radio model (use it in click handlers). */
export function isRadioObject(obj: THREE.Object3D | null): boolean {
  for (let o = obj; o; o = o.parent) {
    if (o.name === "RADIO") return true;
  }
  return false;
}

// =====================================
// PLAYER (audio + state)
// =====================================
export interface RadioPlayer {
  playing: boolean;
  started: boolean;
  error: boolean;
  index: number;
  toggle: () => void;
  next: () => void;
  prev: () => void;
  getAudio: () => HTMLAudioElement | null;
  getAnalyser: () => AnalyserNode | null;
}

// play() rejects with AbortError when a new track is chosen while the old one is
// still loading. That is normal (not a real failure), so it must not show an error.
function isAbort(err: unknown): boolean {
  return (err as { name?: string } | null)?.name === "AbortError";
}

export function useRadioPlayer(): RadioPlayer {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const indexRef = useRef(0);
  const playTrackRef = useRef<(i: number) => void>(() => {});

  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [error, setError] = useState(false);

  // Created on the first click (browsers only allow sound after a click)
  const ensureAudio = useCallback(() => {
    if (audioRef.current) return audioRef.current;

    const audio = new Audio();
    audio.preload = "auto";
    audio.volume = VOLUME;

    audio.addEventListener("play", () => setPlaying(true));
    audio.addEventListener("pause", () => setPlaying(false));
    audio.addEventListener("ended", () =>
      playTrackRef.current(indexRef.current + 1),
    );
    audio.addEventListener("error", () => {
      setError(true);
      setPlaying(false);
    });

    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new Ctx();
      const source = ctx.createMediaElementSource(audio);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.8;
      source.connect(analyser);
      analyser.connect(ctx.destination);
      ctxRef.current = ctx;
      analyserRef.current = analyser;
    } catch {
      // no visualiser, the music still plays
    }

    audioRef.current = audio;
    return audio;
  }, []);

  const playTrack = useCallback(
    (i: number) => {
      const count = PLAYLIST.length;
      if (count === 0) {
        setError(true);
        return;
      }

      const audio = ensureAudio();
      const idx = ((i % count) + count) % count;

      indexRef.current = idx;
      setIndex(idx);
      setStarted(true);
      setError(false);

      audio.src = PLAYLIST[idx].src;
      void ctxRef.current?.resume();
      audio.play().catch((err) => {
        if (isAbort(err)) return; // skipped to another track, not an error
        setError(true);
        setPlaying(false);
      });
    },
    [ensureAudio],
  );

  useEffect(() => {
    playTrackRef.current = playTrack;
  }, [playTrack]);

  const toggle = useCallback(() => {
    const audio = audioRef.current;

    // First click, or the last attempt failed: (re)load the current track
    if (!audio || !audio.src || error) {
      playTrack(indexRef.current);
      return;
    }

    if (audio.paused) {
      void ctxRef.current?.resume();
      audio.play().catch((err) => {
        if (isAbort(err)) return;
        setError(true);
      });
    } else {
      audio.pause();
    }
  }, [playTrack, error]);

  const next = useCallback(() => playTrack(indexRef.current + 1), [playTrack]);
  const prev = useCallback(() => playTrack(indexRef.current - 1), [playTrack]);

  // Stop the music when the page is closed
  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      void ctxRef.current?.close();
    };
  }, []);

  return {
    playing,
    started,
    error,
    index,
    toggle,
    next,
    prev,
    getAudio: () => audioRef.current,
    getAnalyser: () => analyserRef.current,
  };
}

// =====================================
// DISPLAY (drawn on a canvas, placed over the radio screen)
// =====================================
const CANVAS_W = 1024;
const CANVAS_H = 322; // same shape as the screen (0.191 x 0.06)
const BARS = 24;

interface DisplayCanvas {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  levels: number[];
  freq: Uint8Array;
}

let display: DisplayCanvas | null = null;

function getDisplay(): DisplayCanvas {
  if (display) return display;

  const canvas = document.createElement("canvas");
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  display = {
    canvas,
    ctx: canvas.getContext("2d") as CanvasRenderingContext2D,
    texture,
    levels: new Array(BARS).fill(0),
    freq: new Uint8Array(32),
  };

  return display;
}

const FONT = '"Bebas Neue", "Arial Narrow", Impact, sans-serif';
const MONO = "ui-monospace, Menlo, Consolas, monospace";
const ACCENT = "#5ad1ff";
const WARM = "#ffb45e";

function fmt(seconds: number): string {
  if (!isFinite(seconds) || seconds < 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function triangle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  dir: 1 | -1,
) {
  ctx.beginPath();
  ctx.moveTo(cx + dir * size, cy);
  ctx.lineTo(cx - dir * size * 0.7, cy - size);
  ctx.lineTo(cx - dir * size * 0.7, cy + size);
  ctx.closePath();
  ctx.fill();
}

function drawDisplay(
  d: DisplayCanvas,
  player: RadioPlayer,
  time: number,
  activeBars: boolean,
) {
  const { ctx, levels } = d;
  const w = CANVAS_W;
  const h = CANVAS_H;
  const track = PLAYLIST[player.index];
  const audio = player.getAudio();
  const active = player.started && !player.error;

  // ---- background ----
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#08142b");
  bg.addColorStop(1, "#050a16");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // ---- equaliser levels ----
  const analyser = player.getAnalyser();
  if (analyser && activeBars) {
    analyser.getByteFrequencyData(d.freq as never);
    for (let i = 0; i < BARS; i++) {
      const v = d.freq[i + 1] / 255;
      levels[i] = Math.max(v, levels[i] * 0.86);
    }
  } else if (activeBars) {
    // no analyser: fake movement
    for (let i = 0; i < BARS; i++) {
      const v = 0.25 + 0.55 * Math.abs(Math.sin(time * 3 + i * 0.7));
      levels[i] = Math.max(v, levels[i] * 0.86);
    }
  } else {
    for (let i = 0; i < BARS; i++) levels[i] *= 0.85;
  }

  // ---- prev / next hints ----
  ctx.fillStyle = "rgba(90,209,255,0.45)";
  triangle(ctx, 52, h / 2, 22, -1);
  triangle(ctx, w - 52, h / 2, 22, 1);

  if (!active) {
    // ---- idle / error screen ----
    ctx.textAlign = "center";
    ctx.fillStyle = WARM;
    ctx.font = `bold 120px ${FONT}`;
    ctx.fillText("RADIO", w / 2, 150);

    ctx.font = `bold 34px ${MONO}`;
    if (player.error) {
      ctx.fillStyle = "#ff7a7a";
      ctx.fillText("ADD MP3 FILES TO /public/music", w / 2, 215);
    } else {
      ctx.fillStyle = Math.sin(time * 4) > 0 ? ACCENT : "rgba(90,209,255,0.35)";
      ctx.fillText("CLICK TO PLAY", w / 2, 215);
    }
    ctx.textAlign = "left";
    return;
  }

  // ---- spinning record ----
  const cx = 175;
  const cy = h / 2;
  const spin = player.playing ? time * 2.2 : 0;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(spin);
  ctx.fillStyle = "#0d1426";
  ctx.beginPath();
  ctx.arc(0, 0, 95, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(90,209,255,0.25)";
  ctx.lineWidth = 3;
  for (const r of [80, 64, 48]) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = WARM;
  ctx.beginPath();
  ctx.arc(0, 0, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#050a16";
  ctx.fillRect(-4, -30, 8, 18); // mark so you can see it rotate
  ctx.beginPath();
  ctx.arc(0, 0, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // ---- title + artist (shrinks to fit) ----
  const left = 310;
  const maxW = w - left - 110;
  let size = 64;
  ctx.fillStyle = "#ffffff";
  ctx.font = `bold ${size}px ${FONT}`;
  while (ctx.measureText(track.title).width > maxW && size > 30) {
    size -= 2;
    ctx.font = `bold ${size}px ${FONT}`;
  }
  ctx.fillText(track.title, left, 82);

  ctx.fillStyle = WARM;
  ctx.font = `bold 34px ${FONT}`;
  ctx.fillText(track.artist.toUpperCase(), left, 128);

  // state label
  ctx.textAlign = "right";
  ctx.fillStyle = player.playing ? ACCENT : "rgba(255,255,255,0.45)";
  ctx.font = `bold 26px ${MONO}`;
  ctx.fillText(player.playing ? "PLAYING" : "PAUSED", w - 110, 46);
  ctx.textAlign = "left";

  // ---- progress ----
  const cur = audio?.currentTime ?? 0;
  const dur = audio && isFinite(audio.duration) ? audio.duration : 0;
  const barX = left;
  const barW = maxW;
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.fillRect(barX, 158, barW, 8);
  ctx.fillStyle = ACCENT;
  ctx.fillRect(barX, 158, dur > 0 ? barW * Math.min(1, cur / dur) : 0, 8);

  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.font = `bold 24px ${MONO}`;
  ctx.fillText(fmt(cur), barX, 198);
  ctx.textAlign = "right";
  ctx.fillText(fmt(dur), barX + barW, 198);
  ctx.textAlign = "left";

  // ---- equaliser ----
  const gap = 8;
  const bw = (maxW - gap * (BARS - 1)) / BARS;
  for (let i = 0; i < BARS; i++) {
    const bh = 6 + levels[i] * 82;
    const x = left + i * (bw + gap);
    ctx.fillStyle = i % 3 === 0 ? WARM : ACCENT;
    ctx.fillRect(x, h - 18 - bh, bw, bh);
  }
}

interface Layout {
  position: THREE.Vector3; // where the display plane is drawn (just in front of the screen)
  quaternion: THREE.Quaternion;
  width: number;
  height: number;
  frame: ScreenFrame; // what the camera needs to zoom to the screen
}

function findScreen(scene: THREE.Object3D): THREE.Mesh | null {
  let found: THREE.Mesh | null = null;
  scene.traverse((obj) => {
    if (!found && (obj as THREE.Mesh).isMesh && SCREEN_NAME.test(obj.name)) {
      found = obj as THREE.Mesh;
    }
  });
  return found;
}

// Works out where the radio screen is (it is a flat, upright plane)
function computeLayout(scene: THREE.Object3D): Layout | null {
  const mesh = findScreen(scene);

  if (!mesh) {
    console.warn("[Radio] Screen mesh Object_9.004 not found.");
    return null;
  }

  scene.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(mesh);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());

  // facing direction from the mesh normals
  const normal = new THREE.Vector3();
  const normalAttr = mesh.geometry.getAttribute("normal");
  const tmp = new THREE.Vector3();

  if (normalAttr) {
    const nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
    for (let i = 0; i < normalAttr.count; i++) {
      normal.add(tmp.fromBufferAttribute(normalAttr, i).applyNormalMatrix(nm));
    }
    normal.normalize();
  } else {
    normal.set(-1, 0, 0);
  }

  // The radio sits against the +X wall and faces into the room (-X)
  if (normal.x > 0) normal.negate();

  const worldUp = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(worldUp, normal).normalize();
  const up = new THREE.Vector3().crossVectors(normal, right).normalize();

  const width =
    Math.abs(right.x) * size.x +
    Math.abs(right.y) * size.y +
    Math.abs(right.z) * size.z;
  const height =
    Math.abs(up.x) * size.x + Math.abs(up.y) * size.y + Math.abs(up.z) * size.z;

  const quaternion = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(right, up, normal),
  );

  // Size the camera should frame: the whole radio, on computer and phone.
  // (The display plane below still uses the real screen size.)
  const mobile = isMobileViewport();
  const margin = mobile ? MOBILE_ZOOM_MARGIN : ZOOM_MARGIN;
  let frameWidth = width * 2.6;
  let frameHeight = height * 2.6;

  const radio = scene.getObjectByName("RADIO");
  if (radio) {
    const rs = new THREE.Box3()
      .setFromObject(radio)
      .getSize(new THREE.Vector3());
    frameWidth =
      (Math.abs(right.x) * rs.x +
        Math.abs(right.y) * rs.y +
        Math.abs(right.z) * rs.z) *
      margin;
    frameHeight =
      (Math.abs(up.x) * rs.x + Math.abs(up.y) * rs.y + Math.abs(up.z) * rs.z) *
      margin;
  }

  // Desktop: the camera frames the whole radio. Phone: it starts close on the
  // screen, and pinching out is allowed up to the whole-radio view.
  const wholeRadio = { width: frameWidth, height: frameHeight };
  if (mobile) {
    frameWidth = width * MOBILE_SCREEN_MARGIN;
    frameHeight = height * MOBILE_SCREEN_MARGIN;
  }

  return {
    position: center.clone().addScaledVector(normal, 0.0015),
    quaternion,
    width,
    height,
    frame: {
      center: center.clone(),
      normal: normal.clone(),
      up: up.clone(),
      quaternion: quaternion.clone(),
      width: frameWidth,
      height: frameHeight,
      tiltDeg: 0,
      zoomOut: mobile ? wholeRadio : undefined,
    },
  };
}

export function RadioDisplay({
  scene,
  player,
  focused,
  onFocus,
  onFrame,
}: {
  scene: THREE.Object3D;
  player: RadioPlayer;
  focused: boolean;
  onFocus: () => void;
  onFrame?: (frame: ScreenFrame) => void;
}) {
  const layout = useMemo(() => computeLayout(scene), [scene]);
  const materialRef = useRef<THREE.MeshBasicMaterial>(null);
  const clock = useRef(0);
  const [hovered, setHovered] = useState(false);

  const onFrameRef = useRef(onFrame);
  useEffect(() => {
    onFrameRef.current = onFrame;
  }, [onFrame]);

  // Tell the camera where the radio screen is (same as monitor / laptop / phone)
  useEffect(() => {
    if (layout) onFrameRef.current?.(layout.frame);
  }, [layout]);

  useCursor(hovered);

  // Connect the canvas texture to the material
  useEffect(() => {
    const mat = materialRef.current;
    if (!mat) return;
    mat.map = getDisplay().texture;
    mat.needsUpdate = true;
  }, [layout]);

  // Redraw (30 times a second while playing, less when idle)
  useFrame((state, delta) => {
    clock.current += delta;
    const interval = player.playing ? 1 / 30 : 1 / 10;
    if (clock.current < interval) return;
    clock.current = 0;

    const d = getDisplay();
    drawDisplay(d, player, state.clock.elapsedTime, player.playing);
    d.texture.needsUpdate = true;
  });

  if (!layout) return null;

  return (
    <mesh
      position={layout.position}
      quaternion={layout.quaternion}
      onClick={(e) => {
        e.stopPropagation();

        // First click = zoom in to the radio screen
        if (!focused) {
          onFocus();
          return;
        }

        // Zoomed in: left edge = previous, right edge = next, middle = play / pause
        const u = e.uv?.x ?? 0.5;
        if (u < 0.14) player.prev();
        else if (u > 0.86) player.next();
        else player.toggle();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
    >
      <planeGeometry args={[layout.width, layout.height]} />
      <meshBasicMaterial ref={materialRef} toneMapped={false} />
    </mesh>
  );
}
