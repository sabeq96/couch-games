import {
  BufferGeometry,
  CircleGeometry,
  CylinderGeometry,
  DirectionalLight,
  Float32BufferAttribute,
  Fog,
  Group,
  HemisphereLight,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  Object3D,
  PlaneGeometry,
  PointLight,
  SphereGeometry,
  Vector3,
} from "three";
import type { IUniform, Material, Scene } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RINGS, drumsAt } from "./arena.ts";
import type { Drum } from "./arena.ts";
import type { Setting } from "./conditions.ts";
import type { SumoEvent, SumoMatch } from "./match.ts";
import type { IcePatch, Pickup, PickupKind } from "./pickups.ts";
import { PICKUPS, buildScenery, chunkGeometry, drumGeometry } from "./props.ts";
import { CLOUD_LEVEL, LOOKS } from "./settings.ts";
import type { Look } from "./settings.ts";
import {
  HAZE,
  BEAM_TALL,
  airMaterial,
  beamMaterial,
  cloudMaterial,
  groundMaterial,
  haloMaterial,
  iceMaterial,
  noiseTexture,
  sceneryMaterial,
  skyMaterial,
} from "./stageShaders.ts";
import type { GroundState, Shared } from "./stageShaders.ts";
import { shed, stepRing } from "./stageMotion.ts";
import type { RingLook, Shedding } from "./stageMotion.ts";
import { SUMO } from "./sumo.ts";

export interface Stage {
  sun: DirectionalLight;
  update(events: Array<SumoEvent>, dt: number): void;
  dispose(): void;
}

const CORE = RINGS.length - 1;
/** Half the thickness of the straw rope; its outer side is the exact edge of the platform. */
const ROPE = 0.17;
const NODES = 192; // corners round each circle
/** Rows and chunks per row of each breaking ring, and how deep its rock reaches. */
const CHUNKS = [
  { rows: 2, count: 24, deep: 1.7 },
  { rows: 2, count: 18, deep: 2.6 },
  { rows: 1, count: 14, deep: 3.6 },
];
const CORE_DEEP = 5.5;
const FALL_SHOWN = 1.8; // s until the clouds have swallowed a ring
const DEBRIS = { count: 28, life: 1.3 };
/** Ice whose floor has gone: s until it has faded, and m/s its rim draws back to the edge. */
const ICE_LOST = { fade: 0.3, retreat: 10 };
const DRUMS = 6; // most in any layout
const HIT = 0.45; // s a drum shakes after a hit

/** Small seeded generator: the scenery only decorates, and is the same every time. */
function seeded(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16_807) % 2_147_483_647) / 2_147_483_647;
}

export function createStage(scene: Scene, match: SumoMatch, setting: Setting): Stage {
  const look = LOOKS[setting];
  const random = seeded(20_261);
  const shared: Shared = {
    time: { value: 0 },
    noise: { value: noiseTexture(random) },
    radius: { value: match.radius },
  };
  const group = new Group();
  scene.add(group);
  const fogBefore = scene.fog;
  scene.fog = new Fog(look.sky.near, HAZE.from, HAZE.to);

  const sun = addLights(group, look);
  addSurroundings(group, look, setting, shared, random);
  const parts = [
    createPlatform(group, match, look, shared, random),
    createDrums(group, match, look, shared),
    createPickups(group, match, look, shared),
    createIce(group, match, shared),
  ];

  return {
    sun,
    update(events, dt) {
      shared.time.value += dt;
      shared.radius.value = match.radius;
      for (const part of parts) {
        part.update(events, dt);
      }
    },
    dispose() {
      for (const part of parts) {
        part.dispose?.();
      }
      scene.remove(group);
      scene.fog = fogBefore;
      group.traverse((o) => {
        if (isMesh(o)) {
          o.geometry.dispose();
          o.material.dispose();
        }
        if (isInstanced(o)) {
          o.dispose();
        }
      });
      sun.dispose();
      shared.noise.value.dispose();
    },
  };
}

const isMesh = (o: Object3D): o is Mesh<BufferGeometry, Material> => "isMesh" in o;
const isInstanced = (o: Object3D): o is InstancedMesh => "isInstancedMesh" in o;

/** A piece of the stage that follows the match. */
interface Part {
  update(events: Array<SumoEvent>, dt: number): void;
  /** Frees what is not in the scene at the moment. */
  dispose?(): void;
}

// --- Light and surroundings -----------------------------------------------------------------------

function addLights(group: Group, look: Look): DirectionalLight {
  const { key, fill, lamps } = look;
  const from = new Vector3(...key.from).normalize();
  const sun = new DirectionalLight(key.color, key.intensity);
  sun.position.copy(from).multiplyScalar(30);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  // Just the platform as the light sees it, plus the height of what stands on it.
  const wide = RINGS[0] + 0.5;
  const tall = wide * from.y + 3;
  Object.assign(sun.shadow.camera, {
    left: -wide,
    right: wide,
    top: tall,
    bottom: -wide * from.y - 0.5,
    near: 8,
    far: 48,
  });
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 3;
  group.add(sun, sun.target, new HemisphereLight(fill.sky, fill.ground, fill.intensity));
  for (const at of lamps.at) {
    const lamp = new PointLight(lamps.color, lamps.intensity, 30);
    lamp.position.set(...at);
    group.add(lamp);
  }
  return sun;
}

function addSurroundings(
  group: Group,
  look: Look,
  setting: Setting,
  shared: Shared,
  random: () => number,
): void {
  const sky = new Mesh(new SphereGeometry(170, 32, 20), skyMaterial(look));
  sky.renderOrder = -1;
  const clouds = new Mesh(
    new PlaneGeometry(300, 240, 200, 160).rotateX(-Math.PI / 2).translate(0, 0, -50),
    cloudMaterial(look, shared),
  );
  clouds.position.y = CLOUD_LEVEL;
  clouds.renderOrder = 2; // last of the solid things: most of it is hidden
  group.add(sky, clouds);

  const { fixed, repeats } = buildScenery(setting, random);
  const standing = new Mesh(fixed, sceneryMaterial(look, shared, { melts: true }));
  standing.renderOrder = 2.5; // over the clouds, under everything else see-through
  group.add(standing);
  const spot = new Object3D();
  for (const { geometry, spots, sway } of repeats) {
    const mesh = new InstancedMesh(geometry, sceneryMaterial(look, shared, { sway }), spots.length);
    spots.forEach(({ at, turn, size }, i) => {
      spot.position.set(...at);
      spot.rotation.y = turn;
      spot.scale.setScalar(size);
      spot.updateMatrix();
      mesh.setMatrixAt(i, spot.matrix);
    });
    group.add(mesh);
    if (sway) {
      const halos = new InstancedMesh(
        new PlaneGeometry(1, 1),
        haloMaterial(look.lamps.color),
        spots.length,
      );
      halos.instanceMatrix.copy(mesh.instanceMatrix);
      halos.frustumCulled = false;
      group.add(halos);
    }
  }

  const air = new InstancedBufferGeometry();
  const quad = new PlaneGeometry(1, 1);
  air.index = quad.index;
  air.setAttribute("position", quad.getAttribute("position"));
  air.setAttribute(
    "seed",
    new InstancedBufferAttribute(Float32Array.from({ length: look.air.count * 3 }, random), 3),
  );
  air.instanceCount = look.air.count;
  const flakes = new Mesh(air, airMaterial(look, shared));
  flakes.frustumCulled = false;
  flakes.renderOrder = 4;
  group.add(flakes);
}

// --- Platform -------------------------------------------------------------------------------------

/** Kind of ground, as the shader reads it. */
const CLAY = 0;
const STRAW = 1;
const ROCK = 2;

type Point = readonly [x: number, y: number, z: number];

/** Collects triangles that know which chunk they belong to. */
class Ground {
  private position: Array<number> = [];
  private normal: Array<number> = [];
  private pivot: Array<number> = [];
  private chunk: Array<number> = [];
  /** Chunk the next triangles belong to. */
  centre: Point = [0, 0, 0];
  seed = 0;

  /** `border` = metres from each corner to the chunk's border; flat unless normals are given. */
  triangle(
    corners: readonly [Point, Point, Point],
    kind: number,
    border: readonly [number, number, number] = [0, 0, 0],
    normals?: readonly [Point, Point, Point],
  ): void {
    const [a, b, c] = corners;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const long = Math.hypot(n[0], n[1], n[2]) || 1;
    corners.forEach((p, i) => {
      this.position.push(...p);
      this.normal.push(...(normals ? normals[i] : [n[0] / long, n[1] / long, n[2] / long]));
      this.pivot.push(...this.centre);
      this.chunk.push(this.seed, border[i], kind);
    });
  }

  quad(a: Point, b: Point, c: Point, d: Point, kind: number): void {
    this.triangle([a, b, c], kind);
    this.triangle([a, c, d], kind);
  }

  /** Straw rope on the circle of radius `outer`, between two nodes. */
  rope(outer: number, from: number, to: number): void {
    const sides = 8;
    const at = (node: number, k: number) => {
      const a = (node / NODES) * 2 * Math.PI;
      const b = (k / sides) * 2 * Math.PI;
      const n: Point = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)];
      const r = outer - ROPE + ROPE * Math.cos(b);
      // Half sunk into the clay.
      const p: Point = [Math.cos(a) * r, ROPE * Math.sin(b) - 0.05, Math.sin(a) * r];
      return { p, n };
    };
    for (let node = from; node < to; node++) {
      for (let k = 0; k < sides; k++) {
        const [a, b, c, d] = [at(node, k), at(node, k + 1), at(node + 1, k + 1), at(node + 1, k)];
        this.triangle([a.p, b.p, c.p], STRAW, [0, 0, 0], [a.n, b.n, c.n]);
        this.triangle([a.p, c.p, d.p], STRAW, [0, 0, 0], [a.n, c.n, d.n]);
      }
    }
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(this.position, 3));
    g.setAttribute("normal", new Float32BufferAttribute(this.normal, 3));
    g.setAttribute("pivot", new Float32BufferAttribute(this.pivot, 3));
    g.setAttribute("chunk", new Float32BufferAttribute(this.chunk, 3));
    return g;
  }
}

const onCircle = (node: number, radius: number, y = 0): Point => {
  const a = (node / NODES) * 2 * Math.PI;
  return [Math.cos(a) * radius, y, Math.sin(a) * radius];
};

/** A ring already cut into the chunks it will break into; whole, the cuts cannot be seen. */
function ringGeometry(ring: number, random: () => number): BufferGeometry {
  const { rows, count, deep } = CHUNKS[ring];
  const inner = RINGS[ring + 1];
  const outer = RINGS[ring] - ROPE; // the clay ends under the rope
  const wobble = Float32Array.from({ length: NODES }, () => (random() - 0.5) * 0.45);
  /** Corner on the circle between two rows; true circles at the ring's own edges. */
  const corner = (row: number, node: number): Point => {
    const n = (node + NODES) % NODES;
    const r = inner + ((outer - inner) * row) / rows;
    return onCircle(n, row === 0 || row === rows ? r : r + wobble[n]);
  };

  const ground = new Ground();
  for (let row = 0; row < rows; row++) {
    // Rows are staggered like bricks, and no two chunks are equally wide.
    const cuts = Array.from({ length: count }, (_, i) =>
      Math.round(((i + (row % 2) * 0.5 + (random() - 0.5) * 0.5) * NODES) / count),
    );
    const middles = cuts.map((cut): Array<Point> => {
      const [a, b] = [corner(row, cut), corner(row + 1, cut)];
      return [0.35, 0.7].map((t) => {
        const slide = (random() - 0.5) * 0.5;
        const long = Math.hypot(a[0], a[2]);
        return [
          a[0] + (b[0] - a[0]) * t - (a[2] / long) * slide,
          0,
          a[2] + (b[2] - a[2]) * t + (a[0] / long) * slide,
        ];
      });
    });
    for (let i = 0; i < count; i++) {
      const next = (i + 1) % count;
      const from = cuts[i];
      const to = cuts[next] + (next === 0 ? NODES : 0);
      const outline: Array<Point> = [];
      for (let node = from; node <= to; node++) {
        outline.push(corner(row, node));
      }
      outline.push(...middles[next]);
      for (let node = to; node >= from; node--) {
        outline.push(corner(row + 1, node));
      }
      outline.push(...[...middles[i]].reverse());
      ground.seed = random();
      addChunk(ground, outline, deep * (0.65 + 0.7 * random()), random);
      if (row === rows - 1) {
        ground.rope(RINGS[ring], from, to);
      }
    }
  }
  return ground.build();
}

/** Clay lid, straight clay sides, then rock narrowing to a tip. `outline` runs so its lid faces up. */
function addChunk(ground: Ground, outline: Array<Point>, deep: number, random: () => number): void {
  let [x, z] = [0, 0];
  for (const p of outline) {
    x += p[0] / outline.length;
    z += p[2] / outline.length;
  }
  ground.centre = [x, -0.5, z];
  const lid: Point = [x, 0, z];
  const tip: Point = [x + (random() - 0.5) * 0.6, -deep, z + (random() - 0.5) * 0.6];
  const clay = outline.map((p): Point => [p[0], -0.45, p[2]]);
  const rock = outline.map((p, i): Point => {
    const k = 0.74 + 0.14 * Math.sin(i * 1.9);
    return [x + (p[0] - x) * k, -deep * 0.55, z + (p[2] - z) * k];
  });
  outline.forEach((p, i) => {
    const j = (i + 1) % outline.length;
    const q = outline[j];
    const far = Math.abs((q[0] - p[0]) * (z - p[2]) - (q[2] - p[2]) * (x - p[0]));
    // Not less than 0.5: a side seen edge-on from the middle would glow all over.
    const border = Math.max(0.5, far / (Math.hypot(q[0] - p[0], q[2] - p[2]) || 1));
    ground.triangle([lid, p, q], CLAY, [border, 0, 0]);
    ground.quad(p, clay[i], clay[j], q, ROCK);
    ground.quad(clay[i], rock[i], rock[j], clay[j], ROCK);
    ground.triangle([rock[i], tip, rock[j]], ROCK);
  });
}

/** The core never breaks: its shader pulls the rim in, so it needs circles to pull. */
function coreGeometry(random: () => number): BufferGeometry {
  const ground = new Ground();
  const outer = RINGS[CORE];
  const circles = 9;
  const step = 2;
  const lid = (node: number, k: number) => onCircle(node, ((outer - ROPE) * k) / circles);
  const levels = [
    [1, -0.02],
    [1, -0.45],
    [0.84, -CORE_DEEP * 0.4],
    [0.45, -CORE_DEEP * 0.75],
    [0.02, -CORE_DEEP],
  ];
  const rough = Array.from({ length: NODES / step }, () => 1 - 0.2 * random());
  const side = (node: number, k: number): Point => {
    const [r, y] = levels[k];
    const own = k < 2 ? 1 : rough[(node / step + k * 7) % rough.length];
    return onCircle(node, (outer - ROPE) * r * own, y);
  };
  for (let node = 0; node < NODES; node += step) {
    const next = (node + step) % NODES;
    for (let k = 0; k < circles; k++) {
      const [a, b, c, d] = [lid(node, k), lid(next, k), lid(next, k + 1), lid(node, k + 1)];
      ground.triangle([a, c, d], CLAY);
      if (k > 0) {
        ground.triangle([a, b, c], CLAY);
      }
    }
    for (let k = 0; k + 1 < levels.length; k++) {
      ground.quad(side(node, k), side(next, k), side(next, k + 1), side(node, k + 1), ROCK);
    }
  }
  ground.rope(outer, 0, NODES);
  return ground.build();
}

function createPlatform(
  group: Group,
  match: SumoMatch,
  look: Look,
  shared: Shared,
  random: () => number,
): Part {
  const rings = RINGS.map((outer, i) => {
    const moving: RingLook = { crack: 0, fall: 0 };
    const state: GroundState = { crack: { value: 0 }, fall: { value: 0 } };
    const core = i === CORE;
    const material = groundMaterial(look, shared, state, {
      inner: core ? -1 : RINGS[i + 1],
      outer,
      rope: ROPE,
      core,
    });
    const mesh = new Mesh(core ? coreGeometry(random) : ringGeometry(i, random), material);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false; // the shader moves it
    group.add(mesh);
    return { mesh, state, look: moving };
  });
  const debris = createDebris(group, look, shared, random);

  return {
    update(events, dt) {
      let fresh = false;
      for (const e of events) {
        fresh ||= e.type === "round";
      }
      for (let i = 0; i < CORE; i++) {
        const { mesh, state, look } = rings[i];
        stepRing(look, i, match, fresh, dt);
        state.crack.value = look.crack;
        state.fall.value = look.fall;
        mesh.visible = look.fall < FALL_SHOWN;
      }
      const { mesh, state } = rings[CORE];
      const { crack } = state;
      mesh.visible = match.radius > 0.05;
      crack.value = match.radius < RINGS[CORE] ? Math.min(1, crack.value + dt * 2) : 0;
      debris.update(match.radius, dt);
    },
  };
}

/** Lumps breaking off the core's rim while it crumbles. */
function createDebris(group: Group, look: Look, shared: Shared, random: () => number) {
  const mesh = new InstancedMesh(
    chunkGeometry(look.clay),
    sceneryMaterial(look, shared),
    DEBRIS.count,
  );
  mesh.frustumCulled = false;
  group.add(mesh);
  const lumps = Array.from({ length: DEBRIS.count }, () => ({
    x: 0,
    z: 0,
    age: DEBRIS.life,
    size: 0,
    spin: 0,
  }));
  const spot = new Object3D();
  const shedding: Shedding = { before: RINGS[0], due: 0 };
  let next = 0;
  mesh.visible = false;
  return {
    update(radius: number, dt: number) {
      const fresh = shed(shedding, radius);
      if (fresh === 0 && !mesh.visible) {
        return;
      }
      for (let i = 0; i < fresh; i++) {
        const a = random() * 2 * Math.PI;
        const lump = lumps[next];
        next = (next + 1) % lumps.length;
        lump.x = Math.cos(a) * (radius + 0.1);
        lump.z = Math.sin(a) * (radius + 0.1);
        lump.age = 0;
        lump.size = 0.6 + random();
        lump.spin = 2 + 5 * random();
      }
      mesh.visible = false;
      for (let i = 0; i < lumps.length; i++) {
        const lump = lumps[i];
        lump.age = Math.min(DEBRIS.life, lump.age + dt);
        const { age } = lump;
        const alive = age < DEBRIS.life;
        mesh.visible ||= alive;
        const out = 1 + (0.8 * age) / Math.max(1, radius);
        spot.position.set(lump.x * out, -0.25 - 10 * age * age, lump.z * out);
        spot.rotation.set(lump.spin * age, lump.spin, 0);
        spot.scale.setScalar(alive ? lump.size : 0);
        spot.updateMatrix();
        mesh.setMatrixAt(i, spot.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

// --- Drums ----------------------------------------------------------------------------------------

function createDrums(group: Group, match: SumoMatch, look: Look, shared: Shared): Part {
  const mesh = new InstancedMesh(drumGeometry(), sceneryMaterial(look, shared), DRUMS);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  group.add(mesh);
  // The match forgets a drum once its floor is gone; here it still has to fall.
  const slots = Array.from({ length: DRUMS }, () => ({
    x: 0,
    z: 0,
    fall: -1,
    hit: HIT,
    used: false,
  }));
  const spot = new Object3D();
  const gone = new Matrix4().makeScale(0, 0, 0);

  const place = () => {
    slots.forEach((slot, i) => {
      const drum: Drum | undefined = match.drums[i];
      slot.used = drum !== undefined;
      slot.fall = -1;
      slot.hit = HIT;
      if (drum) {
        slot.x = drum.pos.x;
        slot.z = drum.pos.y;
      }
    });
  };
  place();

  return {
    update(events, dt) {
      for (const e of events) {
        if (e.type === "round") {
          place();
        } else if (e.type === "drum") {
          // By place: the event's index counts the drums that stood at that moment.
          let nearest = slots[0];
          let least = Infinity;
          for (const slot of slots) {
            const d = Math.hypot(slot.x - e.pos.x, slot.z - e.pos.y);
            if (slot.used && d < least) {
              least = d;
              nearest = slot;
            }
          }
          nearest.hit = 0;
        }
      }
      // Slots keep the order of the layout. Only the carousel moves.
      const drawn = match.layout === "carousel" ? drumsAt("carousel", match.drawnTime) : null;
      for (let i = 0; i < slots.length; i++) {
        const slot = slots[i];
        if (!slot.used || slot.fall > FALL_SHOWN) {
          mesh.setMatrixAt(i, gone);
          continue;
        }
        if (slot.fall < 0) {
          // Drums stand well over a metre apart and move a few centimetres a frame.
          let stands = false;
          for (const { pos } of match.drums) {
            if (Math.hypot(pos.x - slot.x, pos.y - slot.z) < 0.8) {
              if (drawn) {
                slot.x = drawn[i].pos.x;
                slot.z = drawn[i].pos.y;
              }
              stands = true;
              break;
            }
          }
          if (!stands) {
            slot.fall = 0;
          }
        } else {
          slot.fall += dt;
        }
        slot.hit = Math.min(HIT, slot.hit + dt);
        const fall = Math.max(0, slot.fall);
        const beat = Math.sin(slot.hit * 32) * (1 - slot.hit / HIT) * 0.2;
        const lean = fall * 1.4;
        const away = Math.atan2(slot.z, slot.x);
        spot.position.set(slot.x, -10 * fall * fall, slot.z);
        spot.rotation.set(Math.sin(away) * lean, 0, -Math.cos(away) * lean);
        spot.scale.set(1 + beat * 0.5, 1 - beat, 1 + beat * 0.5);
        spot.updateMatrix();
        mesh.setMatrixAt(i, spot.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

// --- Pickups and ice ------------------------------------------------------------------------------

const ITEM_SIZE = 1.3;

function createPickups(group: Group, match: SumoMatch, look: Look, shared: Shared): Part {
  const itemMaterial = sceneryMaterial(look, shared);
  const reach = SUMO.pickup.radius;
  const beam = mergeGeometries([
    new CylinderGeometry(reach * 0.8, reach * 0.8, BEAM_TALL, 24, 1, true).translate(
      0,
      BEAM_TALL / 2,
      0,
    ),
    new CircleGeometry(0.75, 32)
      .rotateX(Math.PI / 2)
      // The material shows back sides, so this one faces down.
      .translate(0, 0.03, 0),
  ]);
  const make = (kind: PickupKind) => ({
    item: PICKUPS[kind].build(),
    light: beamMaterial(shared, PICKUPS[kind].beam),
  });
  const kinds: Record<PickupKind, { item: BufferGeometry; light: Material }> = {
    giant: make("giant"),
    shockwave: make("shockwave"),
    spikes: make("spikes"),
    ice: make("ice"),
  };
  /** At most two are out, plus those just taken and shrinking away. */
  const slots = Array.from({ length: SUMO.pickup.max * 2 }, () => {
    const holder = new Group();
    const item = new Mesh<BufferGeometry, Material>(kinds.giant.item, itemMaterial);
    item.castShadow = true;
    const light = new Mesh<BufferGeometry, Material>(beam, kinds.giant.light);
    light.renderOrder = 3;
    holder.add(item, light);
    holder.visible = false;
    group.add(holder);
    return { holder, item, light, id: -1, shown: 0, age: 0 };
  });
  const isOut = (id: number): boolean => {
    for (const p of match.pickups) {
      if (p.id === id) {
        return true;
      }
    }
    return false;
  };

  const show = (p: Pickup) => {
    let slot: (typeof slots)[number] | null = null;
    for (const s of slots) {
      if (s.id === p.id) {
        return;
      }
      // A free one if there is, else one that is only shrinking away.
      if (s.shown === 0 || (!slot && !isOut(s.id))) {
        slot = s;
      }
    }
    if (!slot) {
      return;
    }
    slot.id = p.id;
    slot.shown = 0;
    slot.age = 0;
    slot.holder.position.set(p.pos.x, 0, p.pos.y);
    slot.item.geometry = kinds[p.kind].item;
    slot.light.material = kinds[p.kind].light;
  };

  return {
    update(events, dt) {
      for (const e of events) {
        if (e.type === "round") {
          for (const slot of slots) {
            slot.shown = 0;
            slot.id = -1;
          }
        }
      }
      for (const p of match.pickups) {
        show(p);
      }
      for (const slot of slots) {
        slot.age += dt;
        slot.shown = isOut(slot.id)
          ? Math.min(1, slot.shown + dt * 3)
          : Math.max(0, slot.shown - dt * 7);
        slot.holder.visible = slot.shown > 0;
        if (!slot.holder.visible) {
          slot.id = -1;
          continue;
        }
        // Pops up a little too big, then settles.
        const s = slot.shown * (1 + 0.7 * Math.sin(Math.PI * slot.shown));
        slot.item.scale.setScalar(s * ITEM_SIZE);
        slot.item.position.y = 1.45 + 0.14 * Math.sin(slot.age * 2.4);
        // Leans back to face the camera; turning right round would hide the outline.
        slot.item.rotation.set(
          -0.75,
          0.45 * Math.sin(slot.age * 1.5),
          0.1 * Math.sin(slot.age * 2),
        );
        slot.light.scale.set(slot.shown, slot.shown, slot.shown);
      }
    },
    dispose() {
      beam.dispose();
      itemMaterial.dispose();
      for (const { item, light } of Object.values(kinds)) {
        item.dispose();
        light.dispose();
      }
    },
  };
}

interface IceSlot {
  mesh: Mesh;
  left: IUniform<number>;
  /** How far from the centre of the platform the ice reaches. */
  edge: IUniform<number>;
  patch: IcePatch | null;
  /** Seconds since its floor fell. */
  lost: number;
}

function createIce(group: Group, match: SumoMatch, shared: Shared): Part {
  const disc = new CircleGeometry(1, 64).rotateX(-Math.PI / 2);
  // All that were out may be taken together, and one more appears before that ice melts.
  const slots = Array.from({ length: SUMO.pickup.max + 1 }, (): IceSlot => {
    const left: IUniform<number> = { value: 0 };
    const edge: IUniform<number> = { value: RINGS[0] };
    const mesh = new Mesh(disc, iceMaterial(shared, left, edge));
    mesh.receiveShadow = true;
    mesh.visible = false;
    group.add(mesh);
    const patch: IcePatch | null = null;
    return { mesh, left, edge, patch, lost: 0 };
  });

  const show = (patch: IcePatch) => {
    let free: IceSlot | null = null;
    for (const slot of slots) {
      if (slot.patch === patch) {
        return;
      }
      if (!slot.patch) {
        free = slot;
      }
    }
    if (free) {
      free.patch = patch;
      free.lost = 0;
      free.edge.value = match.radius;
    }
  };

  return {
    update(events, dt) {
      for (const e of events) {
        if (e.type === "round") {
          for (const slot of slots) {
            slot.patch = null;
          }
        }
      }
      for (const patch of match.ice) {
        show(patch);
      }
      for (const slot of slots) {
        const { mesh, patch, left, edge } = slot;
        if (patch && !match.ice.includes(patch)) {
          slot.lost += dt;
        }
        // Melted, or its floor fell and it has faded since.
        if (!patch || patch.left <= 0 || slot.lost >= ICE_LOST.fade) {
          slot.patch = null;
          mesh.visible = false;
          continue;
        }
        mesh.visible = true;
        left.value = Math.min(1, patch.left) * (1 - slot.lost / ICE_LOST.fade);
        if (slot.lost === 0) {
          edge.value = Math.max(match.radius, edge.value - ICE_LOST.retreat * dt);
        }
        // What lost its floor sinks with the last of its chunks, so none covers it.
        const sunk = 10 * Math.max(0, slot.lost - 0.12) ** 2;
        mesh.position.set(patch.pos.x, 0.025 - sunk, patch.pos.y);
        // Spreads out from the spot in a quarter of a second.
        mesh.scale.setScalar(patch.radius * Math.min(1, 0.2 + (SUMO.ice.time - patch.left) * 3.2));
      }
    },
  };
}
