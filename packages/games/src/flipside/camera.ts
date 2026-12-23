import { PerspectiveCamera } from "three";

const VIEW = { fov: 32, pitch: (60 * Math.PI) / 180, near: 5, far: 500 };
/** The island stays between these edges of the picture (−1…1); the players' cards are above it. */
const FRAME = { side: 0.98, bottom: -0.97, top: 0.8 };

/** Looks at the whole island, `size` m big, from a place that fits the picture, and never moves. */
export function createCamera(size: { width: number; height: number }) {
  const camera = new PerspectiveCamera(VIEW.fov, 1, VIEW.near, VIEW.far);
  camera.rotation.x = -VIEW.pitch;
  const cos = Math.cos(VIEW.pitch);
  const sin = Math.sin(VIEW.pitch);
  const spread = Math.tan((VIEW.fov * Math.PI) / 360);
  return {
    camera,
    resize(width: number, height: number) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      const top = FRAME.top * spread;
      const bottom = FRAME.bottom * spread;
      const side = FRAME.side * spread * camera.aspect;
      // How far up and ahead of the middle the camera sees the far edge; the near one is opposite.
      const up = (size.height / 2) * sin;
      const ahead = (size.height / 2) * cos;
      const high = up - top * ahead;
      const low = -up + bottom * ahead;
      const distance = Math.max(size.width / 2 / side + ahead * 0.6, (high - low) / (top - bottom));
      const rise = (high - top * distance + low - bottom * distance) / 2;
      camera.position.set(0, rise * cos + distance * sin, -rise * sin + distance * cos);
    },
  };
}
