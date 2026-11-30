"use client";

import { useEffect } from "react";
import * as THREE from "three";

// =====================================
// YOUR PICTURES ON THE WALL
// Put your images in  public/pictures/  and set the file names here.
// Any size works (it is cropped to fit the frame), but these shapes need no cropping:
//   frame 1 and 3 -> portrait  (about 3:4, e.g. 1200 x 1600)
//   frame 2       -> landscape (about 3:2, e.g. 1800 x 1250)
// If a file is missing, the original picture stays.
// =====================================
export const WALL_PICTURES = [
  "/pictures/photo-1.jpg",
  "/pictures/photo-2.jpg",
  "/pictures/photo-3.jpg",
];

const PICTURE_GLOW = 0.35; // 0 = only lit by the room, higher = brighter picture

// Crop the image like CSS "object-fit: cover"
function coverFit(texture: THREE.Texture, frameAspect: number) {
  const image = texture.image as { width: number; height: number };
  const imageAspect = image.width / image.height;

  texture.repeat.set(1, 1);
  texture.offset.set(0, 0);

  if (imageAspect > frameAspect) {
    texture.repeat.x = frameAspect / imageAspect;
    texture.offset.x = (1 - texture.repeat.x) / 2;
  } else {
    texture.repeat.y = imageAspect / frameAspect;
    texture.offset.y = (1 - texture.repeat.y) / 2;
  }
}

export default function WallPictures({ scene }: { scene: THREE.Object3D }) {
  useEffect(() => {
    scene.updateMatrixWorld(true);

    const loader = new THREE.TextureLoader();
    const loaded: THREE.Texture[] = [];
    let cancelled = false;

    scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;

      const materials = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];

      for (const material of materials) {
        const match = /^wall_photo_(\d+)$/.exec(material.name);
        if (!match) continue;

        const url = WALL_PICTURES[Number(match[1]) - 1];
        if (!url) continue;

        // frame shape (the pictures hang on a wall facing -X, so width runs along Z)
        const box = new THREE.Box3().setFromObject(mesh);
        const size = box.getSize(new THREE.Vector3());
        const aspect = Math.max(size.x, size.z) / size.y;

        loader.load(
          url,
          (texture) => {
            if (cancelled) {
              texture.dispose();
              return;
            }

            texture.flipY = false; // glTF uses a top-left UV origin
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.anisotropy = 4;
            coverFit(texture, aspect);
            loaded.push(texture);

            const mat = material as THREE.MeshStandardMaterial;
            mat.map = texture;
            mat.color.set(0xffffff);
            mat.emissiveMap = texture;
            mat.emissive.set(0xffffff);
            mat.emissiveIntensity = PICTURE_GLOW;
            mat.needsUpdate = true;
          },
          undefined,
          () => {
            // file missing: keep the original picture
          },
        );
      }
    });

    return () => {
      cancelled = true;
      loaded.forEach((t) => t.dispose());
    };
  }, [scene]);

  return null;
}