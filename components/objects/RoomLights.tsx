"use client";

// Decorative lights for the midnight look:
// blue LED strips under the two wall shelves, a warm strip along the wall bottom,
// and a soft blue glow in front of the monitor.
// Set a flag to false to remove a part.

const LED_STRIPS = true;
const BASEBOARD_GLOW = true;
const MONITOR_GLOW = true;

const LED_BLUE = "#2f6bff";
const LED_WARM = "#ff7a1f";

function Strip({
  position,
  size,
  color,
  intensity = 3,
}: {
  position: [number, number, number];
  size: [number, number, number];
  color: string;
  intensity?: number;
}) {
  return (
    <mesh position={position}>
      <boxGeometry args={size} />
      <meshStandardMaterial
        color="#000000"
        emissive={color}
        emissiveIntensity={intensity}
        toneMapped={false}
      />
    </mesh>
  );
}

export default function RoomLights() {
  return (
    <>
      {LED_STRIPS && (
        <>
          {/* Upper shelf (x 4.36-4.6, y 1.81-1.85, z -5.45 to -2.6) */}
          <Strip
            position={[4.39, 1.8, -4.025]}
            size={[0.04, 0.012, 2.8]}
            color={LED_BLUE}
          />
          <pointLight
            position={[4.45, 1.72, -4.025]}
            color={LED_BLUE}
            intensity={0.9}
            distance={1.8}
            decay={2}
          />

          {/* Lower shelf (x 4.36-4.6, y 1.51-1.55, z -4.95 to -3.11) */}
          <Strip
            position={[4.39, 1.5, -4.03]}
            size={[0.04, 0.012, 1.8]}
            color={LED_BLUE}
          />
          <pointLight
            position={[4.45, 1.42, -4.03]}
            color={LED_BLUE}
            intensity={0.9}
            distance={1.8}
            decay={2}
          />
        </>
      )}

      {BASEBOARD_GLOW && (
        <Strip
          position={[4.58, -0.2, -2.475]}
          size={[0.02, 0.012, 6.8]}
          color={LED_WARM}
          intensity={1.6}
        />
      )}

      {MONITOR_GLOW && (
        // The monitor faces -X, so the glow sits just in front of the screen
        <pointLight
          position={[2.7, 1.0, -4.56]}
          color="#4d7cff"
          intensity={0.8}
          distance={1.6}
          decay={2}
        />
      )}
    </>
  );
}
