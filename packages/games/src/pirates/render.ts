import {
  ACESFilmicToneMapping,
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PCFShadowMap,
  PlaneGeometry,
  Scene,
  SphereGeometry,
  WebGLRenderer,
} from "three";
import type { BufferGeometry, Material } from "three";
import type { FreeCamera } from "../freeCamera.ts";
import { createCamera } from "./camera.ts";
import { CHEST_HEIGHT, chestAt, drawnAt } from "./drawn.ts";
import { createMarks } from "./marks.ts";
import type { PirateEvent, PirateMatch } from "./match.ts";
import { LAYOUTS, SEA } from "./sea.ts";
import type { LayoutId } from "./sea.ts";
import { createSeaSigns } from "./seaSigns.ts";
import { PIRATES } from "./ship.ts";

export interface PirateRenderer {
  /** `dt` = match time of this frame, `real` = real time. */
  update(events: Array<PirateEvent>, dt: number, real: number): void;
  dispose(): void;
}

/** Draws the match into `container`, sized to it. `calm` = without shaking or flashing. */
export function createRenderer(
  container: HTMLElement,
  match: PirateMatch,
  colors: Record<string, string>,
  setting: LayoutId,
  _calm: boolean,
  free?: FreeCamera,
): PirateRenderer {
  const canvas = document.createElement("canvas");
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  container.append(canvas);

  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const scene = new Scene();
  const geometries: Array<BufferGeometry> = [];
  const materials: Array<Material> = [];
  const shape = (geometry: BufferGeometry, color: string) => {
    const material = new MeshStandardMaterial({ color, roughness: 0.7 });
    geometries.push(geometry);
    materials.push(material);
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };
  scene.add(new HemisphereLight("#ffffff", "#5a7a99", 2));
  const sun = new DirectionalLight("#ffffff", 3);
  sun.position.set(-15, 35, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 22, bottom: -22, far: 90 });
  scene.add(sun);
  const around = shape(new PlaneGeometry(400, 400).rotateX(-Math.PI / 2), "#1f5f86");
  around.position.y = -0.05;
  const water = shape(new PlaneGeometry(SEA.width, SEA.height).rotateX(-Math.PI / 2), "#2f8fb5");
  scene.add(around, water);
  for (const { pos, radius } of LAYOUTS[setting].islands) {
    const island = shape(new CylinderGeometry(radius, radius, 1.2, 32), "#d8c08a");
    island.position.set(pos.x, 0.6, pos.y);
    scene.add(island);
  }

  const ships = match.ships.map(({ id }) => {
    const group = new Group();
    const hull = shape(new BoxGeometry(1.7, 0.9, 1.3), colors[id]);
    hull.position.set(-0.3, 0.45, 0);
    const bow = shape(new ConeGeometry(0.65, 1, 4, 1).rotateZ(-Math.PI / 2), colors[id]);
    bow.position.set(1.05, 0.5, 0);
    const mast = shape(new CylinderGeometry(0.08, 0.08, 2), "#7a4a28");
    mast.position.y = 1.6;
    group.add(hull, bow, mast);
    scene.add(group);
    return group;
  });
  const chests = match.chests.map(({ kind }) => {
    const size = CHEST_HEIGHT[kind];
    const chest = shape(
      new BoxGeometry(size, size, size * 1.4).translate(0, size / 2, 0),
      "#d9a520",
    );
    scene.add(chest);
    return chest;
  });
  const ball = shape(new SphereGeometry(PIRATES.shot.radius, 16, 12), "#c79a62");
  const balls: Array<Mesh> = [];
  const marks = createMarks(scene, match);
  const signs = createSeaSigns(scene, match);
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
  return {
    update(_events, dt) {
      signs.update(dt);
      free?.move(camera);
      match.ships.forEach((ship, i) => {
        drawnAt(match, ship, at);
        ships[i].visible = ship.sunk === 0;
        ships[i].position.set(at.x, at.height, at.y);
        ships[i].rotation.y = -at.heading;
        marks.place(ship, at, camera);
      });
      match.chests.forEach((chest, i) => {
        chestAt(match, chest, at);
        chests[i].position.set(at.x, at.height, at.y);
        chests[i].rotation.y = -at.heading;
      });
      while (balls.length < match.shots.length) {
        const mesh = ball.clone();
        balls.push(mesh);
        scene.add(mesh);
      }
      const late = (1 - match.fraction) * PIRATES.step;
      balls.forEach((mesh, i) => {
        const shot = match.shots.at(i);
        mesh.visible = shot !== undefined;
        if (shot) {
          mesh.position.set(shot.pos.x - shot.vel.x * late, 0.7, shot.pos.y - shot.vel.y * late);
        }
      });
      renderer.render(scene, camera);
    },
    dispose() {
      observer.disconnect();
      marks.dispose();
      signs.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      sun.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
