"use client";

import { useEffect, useState } from "react";
import * as THREE from "three";
import { useGLTF, useCursor } from "@react-three/drei";

import Monitor from "./Monitor";
import Laptop from "./Laptop";
import Phone from "./Phone";
import Lamp, { isLampObject } from "./Lamp";
import type { ScreenFrame } from "./Monitor";

export type ScreenId = "monitor" | "laptop" | "phone";

interface DeskSetupProps {
  focus: ScreenId | null;
  onFocus: (id: ScreenId) => void;
  onBlur: () => void;
  onScreen: (id: ScreenId, frame: ScreenFrame) => void;
}

export default function DeskSetup({
  focus,
  onFocus,
  onBlur,
  onScreen,
}: DeskSetupProps) {
  const { scene } = useGLTF("/models/Complete_Desk_Setup.glb");

  // Night theme: lamp starts ON (change to false to start off)
  const [lampOn, setLampOn] = useState(true);
  const [lampHover, setLampHover] = useState(false);

  useCursor(lampHover);

  useEffect(() => {
    scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;

        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const isGlass = mats.some((m) => m.name === "Glass_Crystal");

        // Glass and the skyline picture must NOT cast shadows,
        // otherwise they would block the light coming through the window.
        mesh.castShadow = !isGlass && !mesh.name.startsWith("city_");

        // Invisible ceiling: draws nothing, but stops light coming in over the top of the walls.
        if (mesh.name === "room_ceiling") {
          mats.forEach((m) => {
            m.colorWrite = false;
            m.depthWrite = false;
          });
        }

        // Show the skyline photo with its real colours.
        if (mesh.name === "city_backdrop") {
          mats.forEach((m) => {
            m.toneMapped = false;
          });
        }

        mesh.receiveShadow = true;
        mesh.frustumCulled = true;

        mesh.updateMatrix(); // compose the matrix BEFORE freezing it
        mesh.matrixAutoUpdate = false;
      }
    });

    scene.updateMatrixWorld(true);
  }, [scene]);

  return (
    <>
      <group
        onClick={(e) => {
          // Clicking the lamp toggles the light (no camera move)
          if (isLampObject(e.object)) {
            e.stopPropagation();
            setLampOn((on) => !on);
            return;
          }

          // Clicking the desk while zoomed in = go back
          if (focus === null) return;
          e.stopPropagation();
          onBlur();
        }}
        onPointerOver={(e) => {
          if (isLampObject(e.object)) setLampHover(true);
        }}
        onPointerOut={() => setLampHover(false)}
      >
        <primitive object={scene} />
      </group>

      <Lamp scene={scene} on={lampOn} />

      <Monitor
        scene={scene}
        focused={focus === "monitor"}
        onFocus={() => onFocus("monitor")}
        onFrame={(frame) => onScreen("monitor", frame)}
      />

      <Laptop
        scene={scene}
        focused={focus === "laptop"}
        onFocus={() => onFocus("laptop")}
        onFrame={(frame) => onScreen("laptop", frame)}
      />

      <Phone
        scene={scene}
        focused={focus === "phone"}
        onFocus={() => onFocus("phone")}
        onFrame={(frame) => onScreen("phone", frame)}
      />
    </>
  );
}

useGLTF.preload("/models/Complete_Desk_Setup.glb");