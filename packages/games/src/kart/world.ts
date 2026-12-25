import { Fog, OrthographicCamera, Vector3 } from "three";
import type { DirectionalLight, Scene } from "three";
import type { Conditions } from "../home/conditions.ts";
import { createLights } from "../look.ts";
import { lookOf } from "./look.ts";
import { SHADOW, nearOnly } from "./mesh.ts";
import { buildPads } from "./pads.ts";
import { buildRoad } from "./road.ts";
import type { Air } from "./shader.ts";
import { createAir } from "./shader.ts";
import { buildSpecks } from "./sky.ts";
import { TRACK_BOUNDS } from "./track.ts";
import { MARGIN, buildYard } from "./yard.ts";

export interface World {
  /** For the materials of what drives through this world. */
  air: Air;
  /** Call before drawing a view from `eye`; null for the overview, far above the haze. */
  aim(eye: Vector3 | null): void;
  /** Animates the water and what falls. */
  update(dt: number): void;
  dispose(): void;
}

/** Fog distances (m) that leave everything clear. */
const NO_FOG = [1e6, 2e6] as const;

/** Fits the sun's shadow camera around the whole yard and everything standing in it. */
function fitShadow(sun: DirectionalLight): void {
  const b = TRACK_BOUNDS;
  const view = new OrthographicCamera();
  view.position.copy(sun.position);
  view.lookAt(sun.target.position);
  view.updateMatrixWorld();
  const box = {
    minX: Infinity,
    maxX: -Infinity,
    minY: Infinity,
    maxY: -Infinity,
    near: Infinity,
    far: -Infinity,
  };
  for (const x of [b.minX - MARGIN, b.maxX + MARGIN]) {
    for (const z of [b.minY - MARGIN, b.maxY + MARGIN]) {
      for (const y of [0, 30]) {
        const p = new Vector3(x, y, z).applyMatrix4(view.matrixWorldInverse);
        box.minX = Math.min(box.minX, p.x);
        box.maxX = Math.max(box.maxX, p.x);
        box.minY = Math.min(box.minY, p.y);
        box.maxY = Math.max(box.maxY, p.y);
        // The camera looks down −z.
        box.near = Math.min(box.near, -p.z);
        box.far = Math.max(box.far, -p.z);
      }
    }
  }
  const shadow = sun.shadow.camera;
  shadow.left = box.minX;
  shadow.right = box.maxX;
  shadow.bottom = box.minY;
  shadow.top = box.maxY;
  shadow.near = Math.max(0.5, box.near - 1);
  shadow.far = box.far + 1;
  shadow.updateProjectionMatrix();
}

/** Builds the yard, its road, the light and the weather into `scene`. */
export function buildWorld(scene: Scene, conditions: Conditions): World {
  const look = lookOf(conditions);
  const air = createAir(look);
  const cx = (TRACK_BOUNDS.minX + TRACK_BOUNDS.maxX) / 2;
  const cy = (TRACK_BOUNDS.minY + TRACK_BOUNDS.maxY) / 2;

  scene.background = look.horizon;
  const fog = new Fog(look.horizon, ...look.fog);
  scene.fog = fog;

  const road = buildRoad(conditions, air);
  const yard = buildYard(conditions, air);
  const pads = buildPads();
  const specks = buildSpecks(conditions, air);

  const { sun, sky } = createLights(look);
  // Same place, no light of its own: the shadows of what moves (see `shader.ts`).
  const moving = createLights({ sun: { strength: 0 } }).sun;
  for (const light of [sun, moving]) {
    // Far out, so the fitted shadow box lies wholly in front of it.
    light.position.set(cx, 0, cy).addScaledVector(look.sunDir, 580);
    light.target.position.set(cx, 0, cy);
    light.castShadow = true;
    fitShadow(light);
    light.shadow.mapSize.set(4096, 4096);
    light.shadow.bias = -0.0005;
    light.shadow.normalBias = 0.08;
  }
  sun.shadow.camera.layers.set(SHADOW.still);
  sun.shadow.autoUpdate = false;
  sun.shadow.needsUpdate = true;
  moving.shadow.camera.layers.set(SHADOW.moving);

  const objects = [
    ...road.meshes,
    ...road.instanced,
    ...yard.objects,
    pads,
    ...(specks ? [specks] : []),
    // The sun first: the shaders count on it.
    sky,
    sun,
    sun.target,
    moving,
    moving.target,
  ];
  scene.add(...objects);

  return {
    air,
    aim(eye) {
      [fog.near, fog.far] = eye ? look.fog : NO_FOG;
      nearOnly(yard.instanced, eye);
    },
    update(dt) {
      air.surfaceTime.value += dt;
    },
    dispose() {
      yard.dispose();
      for (const m of [...road.meshes, pads, ...(specks ? [specks] : [])]) {
        m.geometry.dispose();
        m.material.dispose();
      }
      for (const m of road.instanced) {
        m.geometry.dispose();
        m.dispose();
      }
      air.noiseMap.value.dispose();
      sun.shadow.dispose();
      moving.shadow.dispose();
      scene.remove(...objects);
      scene.background = null;
      scene.fog = null;
    },
  };
}
