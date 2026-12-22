import { PerspectiveCamera } from "three";
import { SEA } from "./sea.ts";

const VIEW = { fov: 32, pitch: (60 * Math.PI) / 180, near: 5, far: 400 };
/** The sea stays between these edges of the picture (−1…1); the players' cards are above it. */
const FRAME = { side: 0.97, bottom: -0.95, top: 0.8 };

/** Looks at the whole sea from a place that fits the picture, and never moves otherwise. */
export function createCamera() {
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
      const up = (SEA.height / 2) * sin;
      const ahead = (SEA.height / 2) * cos;
      const high = up - top * ahead;
      const low = -up + bottom * ahead;
      const distance = Math.max(SEA.width / 2 / side + ahead, (high - low) / (top - bottom));
      const rise = (high - top * distance + low - bottom * distance) / 2;
      camera.position.set(0, rise * cos + distance * sin, -rise * sin + distance * cos);
    },
  };
}
