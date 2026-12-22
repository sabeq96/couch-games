import { NeutralToneMapping, PCFShadowMap, Scene, WebGLRenderer } from "three";
import type { FreeCamera } from "../freeCamera.ts";
import { createAim } from "./aim.ts";
import { createCamera } from "./camera.ts";
import { drawnAt } from "./drawn.ts";
import { createFx } from "./fx.ts";
import { createMarks } from "./marks.ts";
import type { PirateEvent, PirateMatch } from "./match.ts";
import { createRamming } from "./ramming.ts";
import type { LayoutId } from "./sea.ts";
import { createSeaSigns } from "./seaSigns.ts";
import { createShips } from "./shipModel.ts";
import { createTreasureLight } from "./treasure.ts";
import { createWave } from "./wave.ts";
import { createWorld } from "./world.ts";

/** m the picture jumps per damage of a ram; it dies down at `calm` per second. */
const SHAKE = { hit: 0.09, calm: 8 };

export interface PirateRenderer {
  /** `dt` = match time of this frame, `real` = real time; the shake uses that. */
  update(events: Array<PirateEvent>, dt: number, real: number): void;
  dispose(): void;
}

/**
 * Draws the match into `container`, sized to it. `calm` = without shaking. `free` looks from its
 * own place instead of at the whole sea.
 */
export function createRenderer(
  container: HTMLElement,
  match: PirateMatch,
  colors: Record<string, string>,
  setting: LayoutId,
  calm: boolean,
  free?: FreeCamera,
): PirateRenderer {
  const canvas = document.createElement("canvas");
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  container.append(canvas);

  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.2;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const scene = new Scene();
  const world = createWorld(scene, match, setting);
  const signs = createSeaSigns(scene, match);
  const wave = createWave(scene, match);
  const treasure = createTreasureLight(scene, match, colors);
  const ramming = createRamming(scene, match);
  const aim = createAim(scene, match, colors);
  const ships = createShips(scene, match, colors);
  const fx = createFx(scene, match, setting);
  const marks = createMarks(scene, match);
  const view = createCamera();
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

  const at = { x: 0, y: 0, heading: 0, height: 0 };
  let shake = 0;
  let clock = 0;
  return {
    update(events, dt, real) {
      world.update(dt);
      signs.update(dt);
      wave.update(dt);
      treasure.update(dt);
      ramming.update(events, dt);
      aim.update(dt);
      ships.update(events, dt);
      fx.update(events, dt);
      const { x, y, z } = camera.position;
      if (free) {
        free.move(camera);
      } else if (!calm) {
        clock += real;
        for (const e of events) {
          if (e.type === "hit" && e.kind === "ram") {
            shake = Math.max(shake, SHAKE.hit * e.damage);
          }
        }
        shake *= Math.exp(-SHAKE.calm * real);
        camera.translateX(shake * Math.sin(clock * 71));
        camera.translateY(shake * Math.sin(clock * 59 + 1));
      }
      for (const ship of match.ships) {
        drawnAt(match, ship, at);
        marks.place(ship, at, camera);
      }
      renderer.render(scene, camera);
      if (!free) {
        camera.position.set(x, y, z);
      }
    },
    dispose() {
      observer.disconnect();
      marks.dispose();
      fx.dispose();
      ships.dispose();
      aim.dispose();
      ramming.dispose();
      treasure.dispose();
      wave.dispose();
      signs.dispose();
      world.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
