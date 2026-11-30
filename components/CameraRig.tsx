"use client";

import {
  useEffect,
  useRef,
  type ElementRef,
  type RefObject,
} from "react";

import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import type { OrbitControls } from "@react-three/drei";

export type OrbitControlsImpl = ElementRef<typeof OrbitControls>;

// =====================================
// HOME CAMERA CONFIGURATION
// =====================================

// Seated front-facing desk camera.
// Assumes the desk faces positive Z.

export const HOME_POSITION: [number, number, number] = [-4.5, 2.6, -3.0];
export const HOME_TARGET: [number, number, number] = [3.2, 1.0, -3.9];

// =====================================
// ORBIT LIMITS
// =====================================

export const ORBIT_LIMITS = {
  minDistance: 5,
  maxDistance: 18,

  minPolarAngle: 0.35,
  maxPolarAngle: Math.PI / 2,
};

// =====================================
// CAMERA ANIMATION
// =====================================

const ZOOM_IN_SECONDS = 1.1;
const ZOOM_OUT_SECONDS = 0.9;

const FOCUS_MARGIN = 1.08;

// =====================================
// TYPES
// =====================================

export interface ScreenTarget {
  center: THREE.Vector3;
  normal: THREE.Vector3;
  up: THREE.Vector3;
  width: number;
  height: number;
  tiltDeg: number;
}

interface CameraRigProps {
  target: ScreenTarget | null;
  controlsRef: RefObject<OrbitControlsImpl | null>;
}

interface Tween {
  t: number;
  duration: number;
  fromPosition: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toPosition: THREE.Vector3;
  toTarget: THREE.Vector3;
}

// =====================================
// EASING
// =====================================

const easeInOutCubic = (t: number) =>
  t < 0.5
    ? 4 * t * t * t
    : 1 - Math.pow(-2 * t + 2, 3) / 2;

// =====================================
// CAMERA RIG
// =====================================

export default function CameraRig({
  target,
  controlsRef,
}: CameraRigProps) {
  const camera = useThree(
    (state) => state.camera
  ) as THREE.PerspectiveCamera;

  const tween = useRef<Tween | null>(null);

  const focusedRef = useRef(false);
  const hasFocusedBefore = useRef(false);

  // =====================================
  // HANDLE CAMERA TARGET CHANGES
  // =====================================

  useEffect(() => {
    focusedRef.current = target !== null;

    const controls = controlsRef.current;

    if (!controls) return;

    // Initial home view.
    if (!target && !hasFocusedBefore.current) {
      return;
    }

    let toPosition: THREE.Vector3;
    let toTarget: THREE.Vector3;

    if (target) {
      hasFocusedBefore.current = true;

      // Calculate distance needed to fit the screen.
      const tanHalf = Math.tan(
        THREE.MathUtils.degToRad(camera.fov) / 2
      );

      const fitHeight =
        target.height / 2 / tanHalf;

      const fitWidth =
        target.width / 2 /
        (tanHalf * camera.aspect);

      const distance =
        Math.max(fitHeight, fitWidth) *
        FOCUS_MARGIN;

      // Approach the display from its front.
      const tilt = THREE.MathUtils.degToRad(
        target.tiltDeg
      );

      const direction = target.normal
        .clone()
        .multiplyScalar(Math.cos(tilt))
        .addScaledVector(
          target.up,
          -Math.sin(tilt)
        )
        .normalize();

      toTarget = target.center.clone();

      toPosition = target.center
        .clone()
        .addScaledVector(direction, distance);

    } else {
      // Return to seated desk camera.
      toPosition = new THREE.Vector3(
        ...HOME_POSITION
      );

      toTarget = new THREE.Vector3(
        ...HOME_TARGET
      );
    }

    // Create camera animation.
    tween.current = {
      t: 0,

      duration: target
        ? ZOOM_IN_SECONDS
        : ZOOM_OUT_SECONDS,

      fromPosition: camera.position.clone(),

      fromTarget: controls.target.clone(),

      toPosition,

      toTarget,
    };

    // Temporarily disable orbit controls.
    controls.enabled = false;

    controls.minDistance = 0;
    controls.maxDistance = Infinity;

    controls.minPolarAngle = 0;
    controls.maxPolarAngle = Math.PI;

  }, [target, camera, controlsRef]);

  // =====================================
  // ANIMATE CAMERA
  // =====================================

  useFrame((_, delta) => {
    const animation = tween.current;
    const controls = controlsRef.current;

    if (!animation || !controls) return;

    animation.t = Math.min(
      1,
      animation.t +
        Math.min(delta, 0.05) /
        animation.duration
    );

    const progress = easeInOutCubic(
      animation.t
    );

    // Animate camera position.
    camera.position.lerpVectors(
      animation.fromPosition,
      animation.toPosition,
      progress
    );

    // Animate orbit target.
    controls.target.lerpVectors(
      animation.fromTarget,
      animation.toTarget,
      progress
    );

    controls.update();

    // =====================================
    // ANIMATION COMPLETE
    // =====================================

    if (animation.t >= 1) {
      tween.current = null;

      // Return to desk view.
      if (!focusedRef.current) {
        controls.minDistance =
          ORBIT_LIMITS.minDistance;

        controls.maxDistance =
          ORBIT_LIMITS.maxDistance;

        controls.minPolarAngle =
          ORBIT_LIMITS.minPolarAngle;

        controls.maxPolarAngle =
          ORBIT_LIMITS.maxPolarAngle;

        controls.enabled = true;
      }

      // Focused screen view.
      if (focusedRef.current) {
        const focusDistance =
          camera.position.distanceTo(
            controls.target
          );

        // FIX: this used to be Math.max(0.5, ...). Small screens such as the
        // radio sit closer than 0.5, so the camera was pushed back out after
        // the zoom. The floor is now tiny, so any screen size works.
        controls.minDistance = Math.max(
          0.05,
          focusDistance * 0.5
        );

        controls.maxDistance = Math.max(
          10,
          focusDistance * 2
        );

        controls.enabled = true;
      }
    }
  });

  return null;
}
