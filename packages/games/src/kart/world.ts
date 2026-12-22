import {
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  Fog,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  PlaneGeometry,
  Vector3,
} from "three";
import type { InstancedMesh, Object3D, Scene } from "three";
import { buildBackdrop } from "./backdrop.ts";
import type { Conditions, Setting } from "./conditions.ts";
import { buildGrass } from "./grass.ts";
import { GROUND_MARGIN, buildGround, groundPaint } from "./ground.ts";
import { buildJumps } from "./jump.ts";
import { lookOf } from "./look.ts";
import type { WorldMesh } from "./mesh.ts";
import { OVER_GROUND, SHADOW, Tris, side } from "./mesh.ts";
import { buildPads } from "./pads.ts";
import { PIT_DEPTH } from "./pose.ts";
import { RED, WHITE, buildLampLight, buildScenery, checkerTexture } from "./scenery.ts";
import type { Air } from "./shader.ts";
import { createAir, shade } from "./shader.ts";
import { createSurfaces } from "./surface.ts";
import { roadSlope } from "./terrain.ts";
import { JUMPS, TRACK, TRACK_BOUNDS, TRACK_LENGTH, pointAt } from "./track.ts";
import { buildWeather } from "./weather.ts";

export interface World {
  /** For the materials of what drives through this world. */
  air: Air;
  /** Call before drawing a view from `eye`; null for the overview, far above the haze and grass. */
  aim(eye: Vector3 | null): void;
  /** Animates moving scenery, wind, water and the weather. */
  update(dt: number): void;
  dispose(): void;
}

const HALF = TRACK.width / 2;
const KERB = 1; // m wide
/** Fog distances (m) that leave everything clear. */
const NO_FOG = [1e6, 2e6] as const;

/** Colours of the road and of the cliffs in the gorge. */
const ROAD: Record<Setting, { road: string; rock: string }> = {
  meadow: { road: "#454856", rock: "#8a7053" },
  desert: { road: "#4e5160", rock: "#b5653a" },
  snow: { road: "#5a6272", rock: "#8496aa" },
  city: { road: "#454a5a", rock: "#7b7c80" },
};

/** Along-track ranges with road under them: everything except the jump holes. */
const OPEN: Array<readonly [number, number]> = (() => {
  const jumps = [...JUMPS].sort((p, q) => p.along - q.along);
  return jumps.map((j, i) => {
    const next = jumps[(i + 1) % jumps.length];
    return [j.along + j.gap, next.along + (i === jumps.length - 1 ? TRACK_LENGTH : 0)] as const;
  });
})();

const kerb = (along: number) => (Math.floor(along / 2) % 2 === 0 ? RED : WHITE);

/** Quads between two lateral offsets over the open road ranges, `colorOf(along)` per 2 m piece. */
function strip(
  from: number,
  to: number,
  y: number,
  material: MeshStandardMaterial,
  colorOf: (along: number) => Color,
): WorldMesh {
  const t = new Tris();
  const normals: Array<number> = [];
  for (const [start, end] of OPEN) {
    const n = Math.ceil((end - start) / 2);
    for (let i = 0; i < n; i++) {
      const a0 = start + ((end - start) * i) / n;
      const a1 = start + ((end - start) * (i + 1)) / n;
      // Wound counter-clockwise seen from above (+y).
      t.quad(side(a0, from, y), side(a0, to, y), side(a1, to, y), side(a1, from, y), colorOf(a0), [
        [from, a0],
        [to, a0],
        [to, a1],
        [from, a1],
      ]);
      // Smooth along the lap, so the shine of a wet road has no seams between pieces.
      for (const a of [a0, a0, a1, a0, a1, a1]) {
        const slope = roadSlope(a);
        const { heading } = pointAt(a);
        const n = new Vector3(-slope * Math.cos(heading), 1, -slope * Math.sin(heading));
        normals.push(...n.normalize().toArray());
      }
    }
  }
  const mesh = t.mesh(material);
  mesh.geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  return mesh;
}

function buildStartLine(air: Air): WorldMesh {
  const { pos, heading } = pointAt(0);
  const line = new Mesh(
    new PlaneGeometry(TRACK.width, 2),
    shade(new MeshStandardMaterial({ map: checkerTexture() }), air, "line"),
  );
  line.rotation.x = -Math.PI / 2;
  // After the X rotation the plane's width runs along Three x; turn it across the road.
  line.rotation.z = -heading + Math.PI / 2;
  line.position.set(pos.x, 0.06, pos.y);
  line.receiveShadow = true;
  return line;
}

/** Fits the sun's shadow camera around the whole ground and everything standing on it. */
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
  const m = GROUND_MARGIN;
  for (const x of [b.minX - m, b.maxX + m]) {
    for (const z of [b.minY - m, b.maxY + m]) {
      for (const y of [-PIT_DEPTH, 40]) {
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

/** Builds the terrain, road, fences, jumps, scenery and lights into `scene`. */
export function buildWorld(scene: Scene, conditions: Conditions): World {
  const { setting, time, weather } = conditions;
  const look = lookOf(conditions);
  const air = createAir(look);
  const paint = groundPaint(setting);
  const night = time === "night";
  const cx = (TRACK_BOUNDS.minX + TRACK_BOUNDS.maxX) / 2;
  const cy = (TRACK_BOUNDS.minY + TRACK_BOUNDS.maxY) / 2;

  scene.background = look.horizon;
  const fog = new Fog(look.horizon, ...look.fog);
  scene.fog = fog;
  const sky = buildWeather(conditions, look, air);

  const rain = weather === "wet" && setting !== "snow";
  const asphalt = new Color(ROAD[setting].road).multiplyScalar(rain ? 0.75 : 1);
  const surfaces = createSurfaces(conditions, air);
  const tarmac = surfaces.road({ roughness: rain ? 0.3 : 0.82, ...OVER_GROUND });
  const scenery = buildScenery(setting, night, air);
  const grass = buildGrass(conditions, paint, air);
  const meshes: Array<WorldMesh> = [
    buildGround(paint, surfaces),
    strip(-HALF, HALF, 0.03, tarmac, () => asphalt),
    strip(-HALF - KERB, -HALF, 0.04, tarmac, kerb),
    strip(HALF, HALF + KERB, 0.04, tarmac, kerb),
    buildStartLine(air),
    buildPads(),
    ...buildJumps(paint, new Color(ROAD[setting].rock), surfaces),
    ...scenery.meshes,
    ...grass.meshes,
    ...buildBackdrop(conditions, look, air),
  ];
  const instanced: Array<InstancedMesh> = [...scenery.instanced];
  const lights: Array<Object3D> = [];
  if (night) {
    const lamps = buildLampLight(scenery.heads);
    meshes.push(lamps.pools, lamps.cones);
    instanced.push(lamps.pools, lamps.cones);
    lights.push(...lamps.lights);
  }

  const hemi = new HemisphereLight(look.fill.sky, look.fill.ground, look.fill.intensity);
  const sun = new DirectionalLight(look.sun.color, look.sun.intensity);
  // Same place, no light of its own: the shadows of what moves (see `shader.ts`).
  const moving = new DirectionalLight(look.sun.color, 0);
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
  // The sun first: the shaders count on it.
  lights.push(hemi, sun, sun.target, moving, moving.target);

  scene.add(...meshes, ...lights, ...sky.objects);

  return {
    air,
    aim(eye) {
      grass.aim(eye);
      scenery.aim(eye, look.fog[1]);
      [fog.near, fog.far] = eye ? look.fog : NO_FOG;
    },
    update(dt) {
      scenery.update(dt);
      air.surfaceTime.value += dt;
    },
    dispose() {
      sky.dispose();
      air.noiseMap.value.dispose();
      const geometries = new Set(meshes.map((m) => m.geometry));
      const materials = new Set(meshes.map((m) => m.material));
      for (const g of geometries) {
        g.dispose();
      }
      for (const m of materials) {
        if ("map" in m) {
          m.map?.dispose();
        }
        if ("emissiveMap" in m) {
          m.emissiveMap?.dispose();
        }
        m.dispose();
      }
      for (const m of instanced) {
        m.dispose();
      }
      sun.shadow.dispose();
      moving.shadow.dispose();
      scene.remove(...meshes, ...lights, ...sky.objects);
      scene.background = null;
      scene.fog = null;
    },
  };
}
