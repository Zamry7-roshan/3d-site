"use client";

import { useEffect, useRef, type ElementRef, type RefObject } from "react";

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

// HOW FAR THE VISITOR CAN TURN AWAY FROM THE HOME VIEW (change these numbers)
const TURN_LEFT_RIGHT_DEG = 12; // desktop, each side
const TURN_UP_DOWN_DEG = 8; // desktop, each way

// On a phone the view is narrow, so the visitor swipes sideways to look around the desk.
const MOBILE_TURN_LEFT_RIGHT_DEG = 40; // phone, each side
const MOBILE_TURN_UP_DOWN_DEG = 12; // phone, each way

// angles and distance of the home view, worked out from HOME_POSITION and HOME_TARGET
const homeOffset = new THREE.Vector3(
  HOME_POSITION[0] - HOME_TARGET[0],
  HOME_POSITION[1] - HOME_TARGET[1],
  HOME_POSITION[2] - HOME_TARGET[2],
);
const homeDistance = homeOffset.length();
const homeAzimuth = Math.atan2(homeOffset.x, homeOffset.z);
const homePolar = Math.acos(homeOffset.y / homeDistance);
const toRad = THREE.MathUtils.degToRad;

export function getOrbitLimits(mobile: boolean) {
  const leftRight = mobile ? MOBILE_TURN_LEFT_RIGHT_DEG : TURN_LEFT_RIGHT_DEG;
  const upDown = mobile ? MOBILE_TURN_UP_DOWN_DEG : TURN_UP_DOWN_DEG;

  return {
    minDistance: 5, // zoom in: unchanged
    maxDistance: homeDistance, // zoom out stops at the starting position

    minAzimuthAngle: homeAzimuth - toRad(leftRight),
    maxAzimuthAngle: homeAzimuth + toRad(leftRight),

    minPolarAngle: homePolar - toRad(upDown),
    maxPolarAngle: homePolar + toRad(upDown),
  };
}

export type OrbitLimits = ReturnType<typeof getOrbitLimits>;

// desktop limits (kept under the old name so other files still work)
export const ORBIT_LIMITS = getOrbitLimits(false);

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
  limits?: OrbitLimits; // the limits to return to at the desk view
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
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

// =====================================
// CAMERA RIG
// =====================================

export default function CameraRig({
  target,
  controlsRef,
  limits = ORBIT_LIMITS,
}: CameraRigProps) {
  const camera = useThree((state) => state.camera) as THREE.PerspectiveCamera;

  const tween = useRef<Tween | null>(null);

  const focusedRef = useRef(false);
  const hasFocusedBefore = useRef(false);

  const limitsRef = useRef(limits);

  useEffect(() => {
    limitsRef.current = limits;
  }, [limits]);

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
      const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);

      const fitHeight = target.height / 2 / tanHalf;

      const fitWidth = target.width / 2 / (tanHalf * camera.aspect);

      const distance = Math.max(fitHeight, fitWidth) * FOCUS_MARGIN;

      // Approach the display from its front.
      const tilt = THREE.MathUtils.degToRad(target.tiltDeg);

      const direction = target.normal
        .clone()
        .multiplyScalar(Math.cos(tilt))
        .addScaledVector(target.up, -Math.sin(tilt))
        .normalize();

      toTarget = target.center.clone();

      toPosition = target.center.clone().addScaledVector(direction, distance);
    } else {
      // Return to seated desk camera.
      toPosition = new THREE.Vector3(...HOME_POSITION);

      toTarget = new THREE.Vector3(...HOME_TARGET);
    }

    // Create camera animation.
    tween.current = {
      t: 0,

      duration: target ? ZOOM_IN_SECONDS : ZOOM_OUT_SECONDS,

      fromPosition: camera.position.clone(),

      fromTarget: controls.target.clone(),

      toPosition,

      toTarget,
    };

    // Temporarily disable orbit controls and open ALL limits,
    // so the camera can fly to the screen without being stopped.
    controls.enabled = false;

    controls.minDistance = 0;
    controls.maxDistance = Infinity;

    controls.minPolarAngle = 0;
    controls.maxPolarAngle = Math.PI;

    controls.minAzimuthAngle = -Infinity;
    controls.maxAzimuthAngle = Infinity;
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
      animation.t + Math.min(delta, 0.05) / animation.duration,
    );

    const progress = easeInOutCubic(animation.t);

    // Animate camera position.
    camera.position.lerpVectors(
      animation.fromPosition,
      animation.toPosition,
      progress,
    );

    // Animate orbit target.
    controls.target.lerpVectors(
      animation.fromTarget,
      animation.toTarget,
      progress,
    );

    controls.update();

    // =====================================
    // ANIMATION COMPLETE
    // =====================================

    if (animation.t >= 1) {
      tween.current = null;

      // Return to desk view: the small turn limits come back.
      if (!focusedRef.current) {
        const home = limitsRef.current;

        controls.minDistance = home.minDistance;

        controls.maxDistance = home.maxDistance;

        controls.minPolarAngle = home.minPolarAngle;

        controls.maxPolarAngle = home.maxPolarAngle;

        controls.minAzimuthAngle = home.minAzimuthAngle;

        controls.maxAzimuthAngle = home.maxAzimuthAngle;

        controls.enabled = true;
      }

      // Focused screen view.
      if (focusedRef.current) {
        const focusDistance = camera.position.distanceTo(controls.target);

        // Small screens such as the radio sit closer than 0.5, so the floor
        // here is tiny. Any screen size works.
        controls.minDistance = Math.max(0.05, focusDistance * 0.5);

        controls.maxDistance = Math.max(10, focusDistance * 2);

        controls.enabled = true;
      }
    }
  });

  return null;
}
