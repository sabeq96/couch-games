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

/** Which way each key walks: [right, forward]. */
const WALK = new Map<string, [number, number]>([
  ["KeyW", [0, 1]],
  ["KeyA", [-1, 0]],
  ["KeyS", [0, -1]],
  ["KeyD", [1, 0]],
]);
/** Of the distance to what is in the middle of the screen, per second. */
const WALK_SPEED = 0.8;

/**
 * A camera moved by mouse or fingers over `element`: drag to turn, scroll or pinch to zoom on the
 * middle of the screen. WASD walks it over the ground.
 */
export function createFreeCamera(
  element: HTMLElement,
  view: { from: Vector3; to?: Vector3; fov: number; nearest: number; farthest: number },
): FreeCamera {
  const camera = new PerspectiveCamera(view.fov, 1, 0.5, view.farthest * 3);
  camera.position.copy(view.from);
  const controls = new OrbitControls(camera, element);
  controls.target.copy(view.to ?? new Vector3());
  controls.enableDamping = true;
  controls.screenSpacePanning = false; // the right button slides over the ground
  controls.mouseButtons = { LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN };
  controls.minDistance = view.nearest;
  controls.maxDistance = view.farthest;
  controls.maxPolarAngle = Math.PI / 2 - 0.05; // never under the ground
  controls.update();
  const held = new Set<string>();
  const down = (event: KeyboardEvent) => {
    const typing = document.activeElement?.closest("input, textarea");
    if (WALK.has(event.code) && !typing && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault(); // or a focused list of choices would jump to the letter
      held.add(event.code);
    }
  };
  const up = (event: KeyboardEvent) => void held.delete(event.code);
  const release = () => held.clear(); // no keyup comes once the window is left
  addEventListener("keydown", down);
  addEventListener("keyup", up);
  addEventListener("blur", release);
  let last = performance.now();
  const walk = () => {
    const now = performance.now();
    const step = camera.position.distanceTo(controls.target) * WALK_SPEED;
    const far = step * Math.min((now - last) / 1000, 0.1);
    last = now;
    const right = new Vector3().setFromMatrixColumn(camera.matrix, 0);
    const forward = new Vector3().crossVectors(camera.up, right);
    for (const code of held) {
      const [x, z] = WALK.get(code)!;
      const by = right.clone().multiplyScalar(x).addScaledVector(forward, z).multiplyScalar(far);
      camera.position.add(by);
      controls.target.add(by);
    }
  };
  return {
    camera,
    move(other) {
      other.position.copy(camera.position);
      other.quaternion.copy(camera.quaternion);
    },
    update() {
      walk();
      controls.update();
    },
    dispose() {
      removeEventListener("keydown", down);
      removeEventListener("keyup", up);
      removeEventListener("blur", release);
      controls.dispose();
    },
  };
}
