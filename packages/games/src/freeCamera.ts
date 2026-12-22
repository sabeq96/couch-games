import { MOUSE, PerspectiveCamera, Vector3 } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

export interface FreeCamera {
  readonly camera: PerspectiveCamera;
  /** Puts another camera where this one is. */
  move(other: PerspectiveCamera): void;
  /** Call before each frame. */
  update(): void;
  dispose(): void;
}

/** A camera moved by mouse or fingers over `element`: drag to turn, scroll or pinch to zoom. */
export function createFreeCamera(
  element: HTMLElement,
  view: { from: Vector3; to?: Vector3; fov: number; nearest: number; farthest: number },
): FreeCamera {
  const camera = new PerspectiveCamera(view.fov, 1, 0.5, view.farthest * 3);
  camera.position.copy(view.from);
  const controls = new OrbitControls(camera, element);
  controls.target.copy(view.to ?? new Vector3());
  controls.enableDamping = true;
  controls.zoomToCursor = true;
  controls.screenSpacePanning = false; // the right button slides over the ground
  controls.mouseButtons = { LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN };
  controls.minDistance = view.nearest;
  controls.maxDistance = view.farthest;
  controls.maxPolarAngle = Math.PI / 2 - 0.05; // never under the ground
  controls.update();
  return {
    camera,
    move(other) {
      other.position.copy(camera.position);
      other.quaternion.copy(camera.quaternion);
    },
    update: () => void controls.update(),
    dispose: () => controls.dispose(),
  };
}
