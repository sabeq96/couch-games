import { Scene, WebGLRenderer } from "three";
import type { FreeCamera } from "../freeCamera.ts";
import { setupRenderer } from "../look.ts";
import { ArenaCamera } from "./camera.ts";
import type { Setting } from "./conditions.ts";
import { createFx } from "./fx.ts";
import type { SumoEvent, SumoMatch } from "./match.ts";
import { createStage } from "./stage.ts";
import { createWrestlers } from "./wrestlers.ts";

/** m the picture jumps, at most `most`; it dies down at `calm` per second. */
const SHAKE = { hit: 0.2, drop: 0.16, blast: 0.14, last: 0.26, most: 0.26, calm: 6 };

export interface SumoRenderer {
  /** `dt` = match time of this frame, `real` = real time; the camera and its shake use that. */
  update(events: Array<SumoEvent>, dt: number, real: number): void;
  dispose(): void;
}

/** How far an event shakes the picture. */
const jolt = (e: SumoEvent): number => {
  switch (e.type) {
    case "hit":
      return SHAKE.hit * e.force ** 2 * (e.blocked ? 0.7 : 1);
    case "out":
      return e.last ? SHAKE.last : 0;
    case "drop":
      return SHAKE.drop;
    case "pickup":
      return e.kind === "shockwave" ? SHAKE.blast : 0;
    default:
      return 0;
  }
};

/**
 * Draws the match into `container`, sized to it. `calm` = without shaking or flashing. `free`
 * looks from its own place instead of following the fight.
 */
export function createRenderer(
  container: HTMLElement,
  match: SumoMatch,
  colors: Record<string, string>,
  setting: Setting,
  calm: boolean,
  free?: FreeCamera,
): SumoRenderer {
  const canvas = document.createElement("canvas");
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  container.append(canvas);

  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  setupRenderer(renderer);

  const scene = new Scene();
  const stage = createStage(scene, match, setting);
  const wrestlers = createWrestlers(scene, match, colors);
  const fx = createFx(scene, match, colors, setting);
  const view = new ArenaCamera();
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

  let shake = 0;
  let clock = 0;

  return {
    update(events, dt, real) {
      stage.update(events, dt);
      wrestlers.update(events, dt);
      fx.update(events, dt);
      view.update(match, real);

      if (!calm) {
        clock += real;
        for (const e of events) {
          shake = Math.min(SHAKE.most, Math.max(shake, jolt(e)));
        }
        shake *= Math.exp(-SHAKE.calm * real);
        // Waves rather than noise: it swings the same at any frame rate.
        camera.translateX(shake * Math.sin(clock * 71));
        camera.translateY(shake * Math.sin(clock * 59 + 1));
      }
      free?.move(camera);
      renderer.render(scene, camera);
    },
    dispose() {
      observer.disconnect();
      fx.dispose();
      wrestlers.dispose();
      stage.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
