"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { Sparkles } from "@react-three/drei";

// =====================================
// MOONLIGHT THROUGH THE WINDOW
// - the shadow-casting moon light (DigitalDesk) makes the bright patches on the floor
// - this file draws the visible light beams in the air + floating dust
// =====================================

// The moon sits outside the window wall and shines into the room.
export const MOON_POSITION: [number, number, number] = [-1.8, 5.3, -12.5];
export const MOON_TARGET: [number, number, number] = [2.2, 0.3, -3.5];

// Window opening (glass area) on the wall at z = -5.9
const WINDOW = { x0: 0.72, x1: 2.88, y0: 0.56, y1: 2.7, z: -5.95 };
const COLS = 2; // panes across
const ROWS = 3; // panes up
const MULLION = 0.05; // gap between panes (bars of the window frame)
const FLOOR_Y = -0.33;

// ---- tweak the look here ----
const BEAM_COLOR = "#8fa8ff";
const BEAM_OPACITY = 0.04; // 0 = invisible, higher = stronger beams
const DUST_COUNT = 70;

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// u = across the beam, v = along the beam (0 at the window, 1 at the floor)
const FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    float along = pow(1.0 - vUv.y, 1.5) * smoothstep(0.0, 0.06, vUv.y);
    float across = smoothstep(0.0, 0.35, vUv.x) * smoothstep(1.0, 0.65, vUv.x);
    float a = uOpacity * along * (0.35 + 0.65 * across);
    gl_FragColor = vec4(uColor, a);
  }
`;

function buildBeams(): THREE.BufferGeometry[] {
  const dir = new THREE.Vector3(
    MOON_TARGET[0] - MOON_POSITION[0],
    MOON_TARGET[1] - MOON_POSITION[1],
    MOON_TARGET[2] - MOON_POSITION[2],
  ).normalize();

  const paneW = (WINDOW.x1 - WINDOW.x0 - MULLION * (COLS - 1)) / COLS;
  const paneH = (WINDOW.y1 - WINDOW.y0 - MULLION * (ROWS - 1)) / ROWS;

  const geometries: THREE.BufferGeometry[] = [];

  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      const x0 = WINDOW.x0 + c * (paneW + MULLION);
      const y0 = WINDOW.y0 + r * (paneH + MULLION);

      // front rectangle (the pane) - corners in order
      const front = [
        new THREE.Vector3(x0, y0, WINDOW.z),
        new THREE.Vector3(x0 + paneW, y0, WINDOW.z),
        new THREE.Vector3(x0 + paneW, y0 + paneH, WINDOW.z),
        new THREE.Vector3(x0, y0 + paneH, WINDOW.z),
      ];

      // back rectangle = where each corner's ray reaches the floor
      const back = front.map((p) => {
        const t = (p.y - FLOOR_Y) / -dir.y;
        return p.clone().addScaledVector(dir, t);
      });

      const positions: number[] = [];
      const uvs: number[] = [];

      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        const quad = [front[i], front[j], back[j], back[i]];
        const quadUv = [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ];
        for (const k of [0, 1, 2, 0, 2, 3]) {
          positions.push(quad[k].x, quad[k].y, quad[k].z);
          uvs.push(quadUv[k][0], quadUv[k][1]);
        }
      }

      const g = new THREE.BufferGeometry();
      g.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(positions, 3),
      );
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
      geometries.push(g);
    }
  }

  return geometries;
}

export default function LightShafts() {
  const beams = useMemo(() => buildBeams(), []);
  const uniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color(BEAM_COLOR) },
      uOpacity: { value: BEAM_OPACITY },
    }),
    [],
  );

  return (
    <>
      {beams.map((geometry, i) => (
        <mesh key={i} geometry={geometry} renderOrder={5} frustumCulled={false}>
          <shaderMaterial
            vertexShader={VERTEX}
            fragmentShader={FRAGMENT}
            uniforms={uniforms}
            transparent
            depthWrite={false}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      ))}

      {/* dust floating in the moonlight */}
      <Sparkles
        count={DUST_COUNT}
        size={1.8}
        speed={0.12}
        opacity={0.55}
        color="#bcd0ff"
        scale={[3, 3.2, 5.5]}
        position={[2.3, 1.2, -3.2]}
      />
    </>
  );
}
