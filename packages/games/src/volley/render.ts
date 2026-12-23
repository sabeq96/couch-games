import { Scene, WebGLRenderer } from "three";
import type { Spot } from "./court.ts";
import type { Conditions } from "../home/conditions.ts";
import type { FreeCamera } from "../freeCamera.ts";
import { setupRenderer } from "../look.ts";
import { VolleyCamera } from "./camera.ts";
import { createFx } from "./fx.ts";
import type { VolleyEvent, VolleyMatch } from "./match.ts";
import { createPlayers } from "./playersView.ts";
import { createScene } from "./scene.ts";

export interface VolleyRenderer {
  /** `dt` = seconds of the match in this frame, `real` in the room; `focus` = where to push in. */
  update(events: Array<VolleyEvent>, dt: number, focus: Spot | null, real: number): void;
  dispose(): void;
}

/**
 * Draws the match into `container`, sized to it. `colors` and `names` are by player id; without a name
 * none is written. `free` looks from its own place.
 */
export function createRenderer(
  container: HTMLElement,
  match: VolleyMatch,
  colors: Record<string, string>,
  conditions: Conditions,
  free?: FreeCamera,
  names: Record<string, string> = {},
): VolleyRenderer {
  const canvas = document.createElement("canvas");
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  container.append(canvas);

  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  setupRenderer(renderer);

  const scene = new Scene();
  const sandbox = createScene(scene, conditions);
  const players = createPlayers(
    scene,
    match,
    match.players.map(({ id }) => ({ id, color: colors[id], name: names[id] ?? "" })),
  );
  const fx = createFx(scene, match);
  const view = new VolleyCamera();
  const { camera } = view;

  const resize = () => {
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    renderer.setSize(width, height, false);
    view.resize(width, height);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  // Everything is made ready now, so nothing stutters when first seen.
  renderer.compile(scene, camera);

  return {
    update(events, dt, focus, real) {
      players.update(events, dt);
      sandbox.update(dt);
      fx.update(dt);
      view.push(focus, real);
      free?.move(camera);
      renderer.render(scene, camera);
    },
    dispose() {
      observer.disconnect();
      players.dispose();
      fx.dispose();
      sandbox.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
