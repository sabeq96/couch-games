import {
  ACESFilmicToneMapping,
  HalfFloatType,
  PCFShadowMap,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  WebGLRenderer,
} from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ArenaCamera } from "./camera.ts";
import type { Setting } from "./conditions.ts";
import { createFx } from "./fx.ts";
import type { SumoEvent, SumoMatch } from "./match.ts";
import { createStage } from "./stage.ts";
import { SUMO } from "./sumo.ts";
import { createWrestlers } from "./wrestlers.ts";

/** Only colours above 1 glow: lanterns, embers and effects, never clay, skin or snow. */
const BLOOM = { strength: 0.32, radius: 0.45, threshold: 1, last: 0.3 };
/** m the picture jumps, at most `most`; it dies down at `calm` per second. */
const SHAKE = { hit: 0.2, drop: 0.16, blast: 0.14, last: 0.26, most: 0.26, calm: 6 };

/** Where a wrestler is on the screen, in pixels. */
export interface Spot {
  /** Just above his topknot. */
  x: number;
  y: number;
  /** Pixels per metre at him. */
  scale: number;
  shown: boolean;
}

export interface SumoRenderer {
  /** `dt` = match time of this frame, `real` = real time; the camera and its shake use that. */
  update(events: Array<SumoEvent>, dt: number, real: number): void;
  /** In the order of `match.wrestlers`; updated in place. */
  spots: ReadonlyArray<Spot>;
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

/** Draws the match into `container`, sized to it. `calm` = without shaking or flashing. */
export function createRenderer(
  container: HTMLElement,
  match: SumoMatch,
  colors: Record<string, string>,
  setting: Setting,
  calm: boolean,
): SumoRenderer {
  const canvas = document.createElement("canvas");
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  container.append(canvas);

  // The composer smooths the edges, not the canvas.
  const renderer = new WebGLRenderer({ canvas, antialias: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const scene = new Scene();
  const stage = createStage(scene, match, setting);
  const wrestlers = createWrestlers(scene, match, colors);
  const fx = createFx(scene, match, colors, setting);
  const view = new ArenaCamera();
  const { camera } = view;

  // Finer pixels need less smoothing; at both, a big screen costs a third more.
  const samples = renderer.getPixelRatio() > 1 ? 2 : 4;
  const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples });
  const composer = new EffectComposer(renderer, target);
  const bloom = new UnrealBloomPass(
    new Vector2(1, 1),
    BLOOM.strength,
    BLOOM.radius,
    BLOOM.threshold,
  );
  const passes = [new RenderPass(scene, camera), bloom, new OutputPass()];
  passes.forEach((pass) => composer.addPass(pass));

  let width = 1;
  let height = 1;
  const resize = () => {
    width = Math.max(1, container.clientWidth);
    height = Math.max(1, container.clientHeight);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(width, height);
    view.resize(width, height);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  // Everything is made ready now, as it will be drawn, so nothing stutters when first seen.
  renderer.setRenderTarget(composer.renderTarget1);
  renderer.compile(scene, camera);
  renderer.setRenderTarget(null);

  const spots = match.wrestlers.map((): Spot => ({ x: 0, y: 0, scale: 1, shown: true }));
  const head = new Vector3();
  let shake = 0;
  let clock = 0;
  let flash = 0; // 1 at the last knockout, fading

  return {
    spots,
    update(events, dt, real) {
      stage.update(events, dt);
      wrestlers.update(events, dt);
      fx.update(events, dt);
      view.update(match, real);

      camera.updateMatrixWorld();
      match.wrestlers.forEach((w, i) => {
        head.copy(wrestlers.head(w.id));
        const spot = spots[i];
        const away = -(
          camera.matrixWorldInverse.elements[2] * head.x +
          camera.matrixWorldInverse.elements[6] * head.y +
          camera.matrixWorldInverse.elements[10] * head.z +
          camera.matrixWorldInverse.elements[14]
        );
        head.project(camera);
        spot.x = ((head.x + 1) / 2) * width;
        spot.y = ((1 - head.y) / 2) * height;
        spot.scale = (camera.projectionMatrix.elements[5] * height) / 2 / away;
        spot.shown = w.height > -SUMO.radius;
      });

      if (!calm) {
        clock += real;
        for (const e of events) {
          shake = Math.min(SHAKE.most, Math.max(shake, jolt(e)));
          if (e.type === "out" && e.last) {
            flash = 1;
          }
        }
        shake *= Math.exp(-SHAKE.calm * real);
        flash *= Math.exp(-2.5 * real);
        bloom.strength = BLOOM.strength + BLOOM.last * flash;
        // Waves rather than noise: it swings the same at any frame rate.
        camera.translateX(shake * Math.sin(clock * 71));
        camera.translateY(shake * Math.sin(clock * 59 + 1));
      }
      composer.render(real);
    },
    dispose() {
      observer.disconnect();
      fx.dispose();
      wrestlers.dispose();
      stage.dispose();
      passes.forEach((pass) => pass.dispose());
      bloom.materialHighPassFilter.dispose(); // three forgets this one
      composer.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
