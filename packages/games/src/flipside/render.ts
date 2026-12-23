import { Color, Group, Mesh, PlaneGeometry, Scene, Vector3, WebGLRenderer } from "three";
import type { FreeCamera } from "../freeCamera.ts";
import { lightOf } from "../home/light.ts";
import type { Time } from "../home/conditions.ts";
import { Shapes } from "../home/shapes.ts";
import { createLights, setupRenderer, toyMaterial } from "../look.ts";
import { createCamera } from "./camera.ts";
import { createFx } from "./fx.ts";
import { CORNER, SIDE } from "./hex.ts";
import type { Vec2 } from "./hex.ts";
import { createMarks } from "./marks.ts";
import type { FlipsideEvent, FlipsideMatch } from "./match.ts";
import { createOutline } from "./outline.ts";
import { createPieces } from "./pieces.ts";
import { createTiles } from "./tiles.ts";

const SEA = { level: -0.62, far: "#2f93b0", foam: "#f0fbf6" };

export interface FlipsideRenderer {
  update(events: ReadonlyArray<FlipsideEvent>, dt: number): void;
  /** Where a place on the map is on the picture, in its width and height (0…1). */
  project(at: Vec2, high: number): { x: number; y: number };
  dispose(): void;
}

/** The sea with foam round the island. */
function createSea(scene: Scene, match: FlipsideMatch) {
  const group = new Group();
  scene.add(group);
  const water = new Mesh(
    new PlaneGeometry(600, 600).rotateX(-Math.PI / 2),
    toyMaterial({ color: SEA.far, roughness: 1 }),
  );
  water.position.y = SEA.level - 0.06;
  water.receiveShadow = true;
  group.add(water);
  /** The hexes of the shore, grown by `by` m, as one flat patch. */
  const patch = (by: number, color: string, y: number) => {
    const shapes = new Shapes();
    for (const { at, next } of match.board.tiles) {
      if (!next.includes(null)) {
        continue;
      }
      for (let i = 0; i < 6; i++) {
        const p = (n: number) => {
          const angle = (n * Math.PI) / 3 - Math.PI / 6;
          return [
            at.x + Math.cos(angle) * (CORNER + by),
            0,
            at.y + Math.sin(angle) * (CORNER + by),
          ] as const;
        };
        shapes.triangle([at.x, 0, at.y], p(i), p(i + 1), color);
      }
    }
    const mesh = new Mesh(shapes.build(), toyMaterial({ color, side: 2, roughness: 1 }));
    mesh.position.y = y;
    group.add(mesh);
    return mesh;
  };
  const shallow = patch(2.2, "#5fc7cf", SEA.level - 0.03);
  const foam = patch(0.55, SEA.foam, SEA.level);
  let clock = 0;
  return {
    update(dt: number) {
      clock += dt;
      foam.position.y = SEA.level + Math.sin(clock * 0.9) * 0.025 - 0.005;
      shallow.scale.setScalar(1 + Math.sin(clock * 0.6) * 0.004);
    },
    dispose() {
      scene.remove(group);
      for (const m of [water, shallow, foam]) {
        m.geometry.dispose();
        m.material.dispose();
      }
    },
  };
}

/** Draws the match into `container`, sized to it. `free` looks from its own place. */
export function createRenderer(
  container: HTMLElement,
  match: FlipsideMatch,
  colors: Record<string, string>,
  time: Time,
  free?: FreeCamera,
): FlipsideRenderer {
  const canvas = document.createElement("canvas");
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  container.append(canvas);
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  setupRenderer(renderer);

  const scene = new Scene();
  const light = lightOf({ time, weather: "clear" });
  scene.background = new Color(light.background);
  const { sun, sky } = createLights({ sun: light.sun, sky: light.sky });
  sun.position.set(light.sun.from[0], light.sun.from[1], light.sun.from[2]).multiplyScalar(80);
  Object.assign(sun.shadow.camera, {
    left: -38,
    right: 38,
    top: 34,
    bottom: -34,
    near: 1,
    far: 170,
  });
  sun.shadow.mapSize.set(4096, 4096);
  scene.add(sun, sky);

  const xs = match.board.tiles.map((t) => t.at.x);
  const ys = match.board.tiles.map((t) => t.at.y);
  const view = createCamera({
    width: 2 * (Math.max(...xs) + SIDE),
    height: 2 * (Math.max(...ys) + CORNER),
  });
  const { camera } = view;
  const sea = createSea(scene, match);
  const tiles = createTiles(scene, match, colors);
  const pieces = createPieces(scene, match, colors);
  const marks = createMarks(scene, match, colors);
  const fx = createFx(scene, match, colors);
  const outline = createOutline(renderer);

  const resize = () => {
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    renderer.setSize(width, height, false);
    outline.resize();
    view.resize(width, height);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();
  const spot = new Vector3();

  return {
    update(events, dt) {
      sea.update(dt);
      tiles.update(events, dt);
      pieces.update(dt);
      free?.move(camera);
      marks.update(camera);
      fx.update(events, dt);
      renderer.render(scene, camera);
      outline.render(scene, camera);
    },
    project({ x, y }, high) {
      spot.set(x, high, y).project(camera);
      return { x: (spot.x + 1) / 2, y: (1 - spot.y) / 2 };
    },
    dispose() {
      observer.disconnect();
      outline.dispose();
      fx.dispose();
      marks.dispose();
      pieces.dispose();
      tiles.dispose();
      sea.dispose();
      sun.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
