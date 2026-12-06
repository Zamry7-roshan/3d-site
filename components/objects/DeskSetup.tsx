"use client";

import { useEffect, useState } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { useGLTF, useCursor } from "@react-three/drei";

import Monitor from "./Monitor";
import Laptop from "./Laptop";
import Phone from "./Phone";
import Lamp, { isLampObject } from "./Lamp";
import { RadioDisplay, isRadioObject, useRadioPlayer } from "./Radio";
import WallPictures from "./WallPictures";
import Hotspots from "./Hotspots";
import type { ScreenFrame } from "./Monitor";

export type ScreenId = "monitor" | "laptop" | "phone" | "radio";

interface DeskSetupProps {
  focus: ScreenId | null;
  onFocus: (id: ScreenId) => void;
  onBlur: () => void;
  onScreen: (id: ScreenId, frame: ScreenFrame) => void;
}

// Asks three.js to redraw the (frozen) shadow map once.
// Kept outside the component so the React lint rule allows it.
function refreshShadows(renderer: THREE.WebGLRenderer) {
  renderer.shadowMap.needsUpdate = true;
}

export default function DeskSetup({
  focus,
  onFocus,
  onBlur,
  onScreen,
}: DeskSetupProps) {
  const { scene } = useGLTF("/models/Complete_Desk_Setup.glb");
  const gl = useThree((s) => s.gl);

  // Night scene: lamp starts ON (change to false to start off)
  const [lampOn, setLampOn] = useState(false);
  const [hot, setHot] = useState(false); // pointer is over the lamp or the radio

  const radio = useRadioPlayer();

  useCursor(hot);

  // The screens are HTML laid on top of the 3D scene, so a screen that is
  // not the one you zoomed into would draw over it (the laptop over the
  // monitor). Only show a screen at the desk view or when it is the zoomed one.
  const showScreen = (id: ScreenId) => focus === null || focus === id;

  const toggleLamp = () => {
    setLampOn((on) => !on);
    refreshShadows(gl); // refresh shadows once for the new light state
  };

  useEffect(() => {
    scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;

        const mats = Array.isArray(mesh.material)
          ? mesh.material
          : [mesh.material];
        const isGlass = mats.some((m) => m.name === "Glass_Crystal");

        // Glass and the skyline picture must NOT cast shadows,
        // otherwise they would block the light coming through the window.
        mesh.castShadow = !isGlass && !mesh.name.startsWith("city_");

        // Show the skyline photo with its real colours.
        if (mesh.name === "city_backdrop") {
          mats.forEach((m) => {
            m.toneMapped = false;
          });
        }

        // PERF: "transmission" materials make three.js draw the WHOLE scene a second
        // time every frame (to see through them). Use plain transparency instead.
        mats.forEach((m) => {
          const p = m as THREE.MeshPhysicalMaterial;
          if (p.transmission && p.transmission > 0) {
            p.transmission = 0;
            p.transparent = true;
            p.opacity = 0.35; // tweak: lower = more see-through
            p.depthWrite = false;
            p.needsUpdate = true;
          }
        });

        mesh.receiveShadow = true;
        mesh.frustumCulled = true;

        mesh.updateMatrix(); // compose the matrix BEFORE freezing it
        mesh.matrixAutoUpdate = false;
      }
    });

    scene.updateMatrixWorld(true);

    // PERF: the shadow map is no longer redrawn every frame (see DigitalDesk.tsx),
    // so draw it once now, and again shortly after in case lights / textures
    // finished setting up a moment later.
    refreshShadows(gl);
    const t1 = window.setTimeout(() => refreshShadows(gl), 400);
    const t2 = window.setTimeout(() => refreshShadows(gl), 1500);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [scene, gl]);

  return (
    <>
      <group
        onClick={(e) => {
          // Clicking the lamp toggles the light (no camera move)
          if (isLampObject(e.object)) {
            e.stopPropagation();
            toggleLamp();
            return;
          }

          // Clicking the radio: first click zooms in, then it plays / pauses the music
          if (isRadioObject(e.object)) {
            e.stopPropagation();
            if (focus !== "radio") onFocus("radio");
            else radio.toggle();
            return;
          }

          // Clicking the desk while zoomed in = go back
          if (focus === null) return;
          e.stopPropagation();
          onBlur();
        }}
        onPointerOver={(e) => {
          if (isLampObject(e.object) || isRadioObject(e.object)) setHot(true);
        }}
        onPointerOut={() => setHot(false)}
      >
        <primitive object={scene} />
      </group>

      <Lamp scene={scene} on={lampOn} />
      <RadioDisplay
        scene={scene}
        player={radio}
        focused={focus === "radio"}
        onFocus={() => onFocus("radio")}
        onFrame={(frame) => onScreen("radio", frame)}
      />
      <WallPictures scene={scene} />

      {/* Floating diamonds: they show what can be clicked (hidden while zoomed in) */}
      {/* <Hotspots
        scene={scene}
        visible={focus === null}
        onSelect={(id) => {
          if (id === "lamp") toggleLamp();
          else onFocus(id);
        }}
      /> */}

      {showScreen("monitor") && (
        <Monitor
          scene={scene}
          focused={focus === "monitor"}
          onFocus={() => onFocus("monitor")}
          onFrame={(frame) => onScreen("monitor", frame)}
        />
      )}

      {showScreen("laptop") && (
        <Laptop
          scene={scene}
          focused={focus === "laptop"}
          onFocus={() => onFocus("laptop")}
          onFrame={(frame) => onScreen("laptop", frame)}
        />
      )}

      {showScreen("phone") && (
        <Phone
          scene={scene}
          focused={focus === "phone"}
          onFocus={() => onFocus("phone")}
          onFrame={(frame) => onScreen("phone", frame)}
        />
      )}
    </>
  );
}

useGLTF.preload("/models/Complete_Desk_Setup.glb");
